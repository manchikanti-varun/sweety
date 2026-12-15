import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { errorHandler, notFoundHandler } from '../../src/middleware/errorHandler.js';
import { AppError } from '../../src/utils/AppError.js';

function buildApp() {
  const app = express();
  app.use(express.json({ limit: '1kb' }));
  app.post('/echo', (req, res) => {
    res.json(z.object({ name: z.string().min(1) }).parse(req.body));
  });
  app.get('/app-error', () => {
    throw AppError.forbidden();
  });
  app.get('/conflict', () => {
    throw AppError.conflict('Email already registered', { field: 'email' });
  });
  app.get('/async-boom', async () => {
    throw new Error('secret internal detail');
  });
  app.get('/pg-unique', () => {
    throw Object.assign(new Error('duplicate key value violates unique constraint "x"'), {
      code: '23505',
    });
  });
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

describe('centralized error handling', () => {
  const app = buildApp();

  it('returns 404 in the standard shape for unknown routes', async () => {
    const res = await request(app).get('/nope');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      success: false,
      error: { code: 'NOT_FOUND', message: 'Route GET /nope not found' },
    });
  });

  it('serializes AppError with its status, code and details', async () => {
    const forbidden = await request(app).get('/app-error');
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.error.code).toBe('FORBIDDEN');

    const conflict = await request(app).get('/conflict');
    expect(conflict.status).toBe(409);
    expect(conflict.body.error.details).toEqual({ field: 'email' });
  });

  it('maps Zod failures to 400 with per-field issues', async () => {
    const res = await request(app).post('/echo').send({ name: '' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.issues[0].path).toBe('name');
  });

  it('maps malformed JSON to 400', async () => {
    const res = await request(app)
      .post('/echo')
      .set('Content-Type', 'application/json')
      .send('{"name":');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
  });

  it('maps oversized bodies to 413', async () => {
    const res = await request(app)
      .post('/echo')
      .send({ name: 'x'.repeat(5000) });
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('maps unhandled PostgreSQL unique violations to 409', async () => {
    const res = await request(app).get('/pg-unique');
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CONFLICT');
    expect(JSON.stringify(res.body)).not.toContain('violates');
  });

  it('turns unexpected errors, including async ones, into a 500 response', async () => {
    const res = await request(app).get('/async-boom');
    expect(res.status).toBe(500);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('INTERNAL_SERVER_ERROR');
  });
});
