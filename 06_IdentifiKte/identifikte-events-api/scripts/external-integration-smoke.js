'use strict';

/*
 * Destructive-by-default external smoke test.
 * It only runs after an explicit staging confirmation and uses provider-specific
 * test resources. Missing credentials are reported as BLOCKED, never guessed.
 */
const crypto = require('node:crypto');
const { createClient } = require('redis');
const {
  S3Client, PutObjectCommand, HeadObjectCommand, GetObjectCommand, DeleteObjectCommand,
} = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
const EmailProviderFactory = require('../src/services/email/providers/EmailProviderFactory');

const results = [];
const record = (name, status, detail) => {
  results.push({ name, status, detail });
  console.log(`${status.padEnd(8)} ${name}${detail ? ` — ${detail}` : ''}`);
};
const configured = (...keys) => keys.every((key) => String(process.env[key] || '').trim());
const isPlaceholder = (value) => /replace-with|example\.com|example\.invalid|your-/i.test(String(value || ''));

const assertSafeGate = () => {
  const appEnv = String(process.env.APP_ENV || process.env.NODE_ENV || '').toLowerCase();
  if (!['staging', 'test'].includes(appEnv)) {
    throw new Error('APP_ENV debe ser staging o test; se bloquea cualquier ejecución productiva.');
  }
  if (process.env.EXTERNAL_SMOKE_CONFIRM !== 'YES_STAGING_EXTERNAL_SMOKE') {
    throw new Error('Falta EXTERNAL_SMOKE_CONFIRM=YES_STAGING_EXTERNAL_SMOKE.');
  }
};

const smokeMercadoPago = async () => {
  const token = process.env.MERCADOPAGO_ACCESS_TOKEN;
  if (!token || isPlaceholder(token) || /^(APP_USR-|LIVE)/i.test(token)) {
    record('Mercado Pago sandbox', 'BLOCKED', 'MERCADOPAGO_ACCESS_TOKEN TEST no verificado');
    return;
  }
  const base = process.env.MERCADOPAGO_API_BASE_URL || 'https://api.mercadopago.com';
  const response = await fetch(`${base.replace(/\/$/, '')}/users/me`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(Number(process.env.EXTERNAL_SMOKE_TIMEOUT_MS) || 10000),
  });
  if (!response.ok) throw new Error(`API respondió HTTP ${response.status}`);
  record('Mercado Pago sandbox', 'PASS', 'credencial aceptada por API; checkout/webhook/refund requieren corrida funcional con datos de prueba');
};

const smokeRedis = async () => {
  const url = process.env.REDIS_URL;
  if (!url || !/^rediss?:\/\//i.test(url) || /localhost|127\.0\.0\.1/i.test(url)) {
    record('Redis / Upstash', 'BLOCKED', 'REDIS_URL staging TLS/remota no configurada');
    return;
  }
  const redis = createClient({ url, socket: { connectTimeout: 10000, reconnectStrategy: false } });
  const key = `identifikte:external-smoke:${crypto.randomUUID()}`;
  try {
    await redis.connect();
    if (await redis.ping() !== 'PONG') throw new Error('PING no devolvió PONG');
    await redis.set(key, 'ok', 'EX', 30);
    if (await redis.get(key) !== 'ok') throw new Error('SET/GET no coincidió');
    if ((await redis.ttl(key)) < 1) throw new Error('TTL no aplicado');
    await redis.del(key);
    record('Redis / Upstash', 'PASS', 'TLS, AUTH, PING, SET/GET, TTL y DELETE');
  } finally {
    await redis.quit().catch(() => redis.disconnect());
  }
};

const smokeStorage = async () => {
  const provider = String(process.env.STORAGE_PROVIDER || '').toLowerCase();
  const endpoint = process.env.STORAGE_ENDPOINT;
  if (!['r2', 's3'].includes(provider) || !configured('STORAGE_BUCKET', 'STORAGE_ACCESS_KEY', 'STORAGE_SECRET_KEY') || (provider === 'r2' && !endpoint) || isPlaceholder(process.env.STORAGE_BUCKET) || isPlaceholder(endpoint)) {
    record('R2 / S3 storage', 'BLOCKED', 'bucket/endpoint/credenciales staging no verificadas');
    return;
  }
  const client = new S3Client({
    region: process.env.STORAGE_REGION || (provider === 'r2' ? 'auto' : 'us-east-1'),
    endpoint: provider === 'r2' ? endpoint : undefined,
    forcePathStyle: provider === 'r2',
    credentials: { accessKeyId: process.env.STORAGE_ACCESS_KEY, secretAccessKey: process.env.STORAGE_SECRET_KEY },
  });
  const key = `production-readiness/external-smoke/${crypto.randomUUID()}.txt`;
  const body = Buffer.from('IdentifiKTE external smoke test');
  try {
    await client.send(new PutObjectCommand({ Bucket: process.env.STORAGE_BUCKET, Key: key, Body: body, ContentType: 'text/plain' }));
    await client.send(new HeadObjectCommand({ Bucket: process.env.STORAGE_BUCKET, Key: key }));
    const object = await client.send(new GetObjectCommand({ Bucket: process.env.STORAGE_BUCKET, Key: key }));
    const chunks = [];
    for await (const chunk of object.Body) chunks.push(chunk);
    if (!Buffer.concat(chunks).equals(body)) throw new Error('GET no devolvió el contenido esperado');
    const signed = await getSignedUrl(client, new GetObjectCommand({ Bucket: process.env.STORAGE_BUCKET, Key: key }), { expiresIn: 120 });
    if (!signed.startsWith('http')) throw new Error('signed URL inválida');
    await client.send(new DeleteObjectCommand({ Bucket: process.env.STORAGE_BUCKET, Key: key }));
    record('R2 / S3 storage', 'PASS', 'PUT, HEAD, GET, signed URL privada y DELETE');
  } catch (error) {
    await client.send(new DeleteObjectCommand({ Bucket: process.env.STORAGE_BUCKET, Key: key })).catch(() => {});
    throw error;
  }
};

const smokeFirebase = async () => {
  if (!configured('FIREBASE_PROJECT_ID', 'FIREBASE_CLIENT_EMAIL', 'FIREBASE_PRIVATE_KEY', 'FCM_SMOKE_DEVICE_TOKEN') || isPlaceholder(process.env.FIREBASE_CLIENT_EMAIL) || isPlaceholder(process.env.FCM_SMOKE_DEVICE_TOKEN)) {
    record('Firebase / FCM', 'BLOCKED', 'credenciales y token de dispositivo staging no verificados');
    return;
  }
  const admin = require('firebase-admin');
  const app = admin.apps[0] || admin.initializeApp({ credential: admin.credential.cert({ projectId: process.env.FIREBASE_PROJECT_ID, clientEmail: process.env.FIREBASE_CLIENT_EMAIL, privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n') }) });
  const response = await app.messaging().send({ token: process.env.FCM_SMOKE_DEVICE_TOKEN, notification: { title: 'IdentifiKTE staging smoke', body: 'Prueba operativa de FCM' }, data: { smoke: 'true' } });
  record('Firebase / FCM', 'PASS', `backend aceptó el mensaje (${response}); entrega visible en dispositivo debe confirmarse aparte`);
};

const smokeEmail = async () => {
  const recipient = String(process.env.STAGING_EMAIL_SMOKE_TO || '').trim().toLowerCase();
  const allowlist = String(process.env.STAGING_EMAIL_ALLOWLIST || '').split(',').map((v) => v.trim().toLowerCase()).filter(Boolean);
  if (process.env.EXTERNAL_EMAIL_SMOKE !== 'true' || !recipient || !allowlist.includes(recipient)) {
    record('Email staging', 'BLOCKED', 'requiere EXTERNAL_EMAIL_SMOKE=true y destinatario incluido en STAGING_EMAIL_ALLOWLIST');
    return;
  }
  let config;
  if (process.env.RESEND_API_KEY && !isPlaceholder(process.env.RESEND_API_KEY)) config = { provider: 'resend', from_email: process.env.SMTP_FROM || 'staging@identifikte.app', credentials: { api_key: process.env.RESEND_API_KEY } };
  else if (configured('SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS', 'SMTP_FROM')) config = { provider: 'smtp', from_email: process.env.SMTP_FROM, credentials: { host: process.env.SMTP_HOST, port: process.env.SMTP_PORT, user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } };
  else { record('Email staging', 'BLOCKED', 'provider sandbox no configurado'); return; }
  const id = await EmailProviderFactory.create(config).send({ to: recipient, subject: 'IdentifiKTE staging smoke', text: 'Prueba controlada de email staging.', html: '<p>Prueba controlada de email staging.</p>' });
  record('Email staging', 'PASS', `provider aceptó el mensaje (${id}); entrega debe confirmarse en buzón/sink`);
};

const main = async () => {
  assertSafeGate();
  console.log('External integration smoke — staging/test only');
  for (const check of [smokeMercadoPago, smokeRedis, smokeStorage, smokeFirebase, smokeEmail]) {
    try { await check(); } catch (error) { record(check.name || 'external check', 'FAIL', error.message); }
  }
  const blocked = results.filter((item) => item.status === 'BLOCKED').length;
  const failed = results.filter((item) => item.status === 'FAIL').length;
  if (process.env.REQUIRE_EXTERNAL_SMOKE === 'true' && (blocked || failed)) process.exitCode = 1;
  console.log(`Resumen: ${results.filter((item) => item.status === 'PASS').length} PASS, ${blocked} BLOCKED, ${failed} FAIL`);
};

main().catch((error) => { console.error(`SMOKE BLOCKED: ${error.message}`); process.exitCode = 2; });
