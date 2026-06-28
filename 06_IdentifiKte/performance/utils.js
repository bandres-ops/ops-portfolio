import http from 'k6/http';
import { check } from 'k6';
import { BASE_URL } from './config.js';

/**
 * Autentica un usuario (Admin/Staff/Attendee) contra la API
 * y devuelve el Access Token. Lanza excepción si falla.
 */
export function login(email, password) {
  const url = `${BASE_URL}/api/public/login`;
  const payload = JSON.stringify({ email, password });
  const params = {
    headers: { 'Content-Type': 'application/json' },
  };

  const res = http.post(url, payload, params);

  const success = check(res, {
    'login status is 200': (r) => r.status === 200,
    'has access token': (r) => r.json('data.accessToken') !== undefined,
  });

  if (!success) {
    throw new Error(`Fallo de login. Código: ${res.status}. Response: ${res.body}`);
  }

  return res.json('data.accessToken');
}

/**
 * Genera cabeceras HTTP comunes, inyectando JWT si existe.
 */
export function getHeaders(token = null) {
  const headers = {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

/**
 * Generador random seguro (Math.random está disponible en k6)
 */
export function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1) + min);
}

export function randomString(length = 8) {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let result = '';
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}
