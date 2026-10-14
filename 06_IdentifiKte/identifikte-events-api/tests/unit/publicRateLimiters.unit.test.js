import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';

const childProgram = String.raw`
const express = require('express');
const request = require('supertest');
const { checkEmailRateLimiter, couponValidationRateLimiter } = require('./src/middleware/rateLimiters');
const app = express();
app.get('/check-email', checkEmailRateLimiter, (_req, res) => res.sendStatus(200));
app.post('/coupon', couponValidationRateLimiter, (_req, res) => res.sendStatus(200));
(async () => {
  const email = [];
  for (let index = 0; index < 11; index += 1) email.push((await request(app).get('/check-email')).status);
  const coupon = [];
  for (let index = 0; index < 21; index += 1) coupon.push((await request(app).post('/coupon')).status);
  process.stdout.write(JSON.stringify({ emailLast: email.at(-1), emailSuccesses: email.filter((status) => status === 200).length, couponLast: coupon.at(-1), couponSuccesses: coupon.filter((status) => status === 200).length }));
})().catch((error) => { process.stderr.write(error.message); process.exitCode = 1; });
`;

describe('public lookup rate limiters', () => {
  it('enforces dedicated in-memory limits without Redis', () => {
    const result = spawnSync(process.execPath, ['-e', childProgram], {
      cwd: process.cwd(),
      env: { ...process.env, NODE_ENV: 'development', USE_REDIS: 'false' },
      encoding: 'utf8',
    });
    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual({
      emailLast: 429, emailSuccesses: 10, couponLast: 429, couponSuccesses: 20,
    });
  });
});
