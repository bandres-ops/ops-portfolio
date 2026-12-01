import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
const { z } = require('zod');
const { validateRequest } = require('../../src/middleware/validateRequest');

describe('Express 5 validated query values', () => {
  const app = express();
  app.get('/', validateRequest({ query: z.object({ page: z.coerce.number().int().min(1).default(1) }).strict() }),
    (req, res) => res.json({ page: req.query.page, numeric: typeof req.query.page === 'number' }));
  app.use((error, req, res, next) => { res.status(error.statusCode || 500).json({ code: error.code }); });
  it('retains defaults and coercions through the Express query getter', async () => {
    expect((await request(app).get('/')).body).toEqual({ page: 1, numeric: true });
    expect((await request(app).get('/?page=2')).body).toEqual({ page: 2, numeric: true });
  });
  it('still rejects invalid values and unknown query keys', async () => {
    expect((await request(app).get('/?page=0')).status).toBe(400);
    expect((await request(app).get('/?unexpected=1')).status).toBe(400);
  });
});
