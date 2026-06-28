import http from 'k6/http';
import { check, sleep } from 'k6';
import { BASE_URL } from './config.js';

/**
 * Autentica un usuario (Admin/Staff/Attendee) contra la API
 * y devuelve el Access Token. Implementa reintentos con backoff exponencial
 * para evitar fallos masivos por Rate Limiting (429).
 */
export function login(email, password, maxRetries = 3) {
  const url = `${BASE_URL}/api/auth/login`;
  const payload = JSON.stringify({ email, password });
  const params = {
    headers: { 'Content-Type': 'application/json' },
  };

  let res;
  let retries = 0;
  let delay = 500; // ms

  while (retries < maxRetries) {
    res = http.post(url, payload, params);

    if (res.status === 200) {
      const success = check(res, {
        'login status is 200': (r) => r.status === 200,
        'has access token': (r) => r.json('data.accessToken') !== undefined,
      });
      if (success) {
        return res.json('data.accessToken');
      }
    } else if (res.status === 429) {
      // Si nos pasamos de rate limit, hacemos backoff
      retries++;
      if (retries >= maxRetries) break;
      sleep(delay / 1000);
      delay *= 2; // exponential backoff (500ms, 1000ms, 2000ms)
    } else {
      // Otros errores (401, 500), no reintentar
      break;
    }
  }

  // Si falló después de los reintentos, registramos pero no rompemos k6
  console.error(`Fallo de login tras ${retries} intentos. Código: ${res.status}. Response: ${res.body}`);
  return null;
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
