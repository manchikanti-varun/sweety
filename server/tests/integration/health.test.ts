import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import app from '../../src/app.js';
import * as database from '../../src/config/database.js';

describe('GET /', () => {
  it('returns the initialization response', async () => {
    const res = await request(app).get('/');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      success: true,
      message: 'Sweety API initialized successfully',
    });
  });
});

describe('health endpoints', () => {
  it('GET /api/health reports liveness without touching the database', async () => {
    const spy = vi.spyOn(database, 'isDatabaseReachable');
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('ok');
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it('GET /api/health/ready returns 200 when the database is reachable', async () => {
    const spy = vi.spyOn(database, 'isDatabaseReachable').mockResolvedValue(true);
    const res = await request(app).get('/api/health/ready');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, data: { status: 'ready', database: 'up' } });
    spy.mockRestore();
  });

  it('GET /api/health/ready returns 503 when the database is down', async () => {
    const spy = vi.spyOn(database, 'isDatabaseReachable').mockResolvedValue(false);
    const res = await request(app).get('/api/health/ready');
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ success: false, data: { status: 'unavailable', database: 'down' } });
    spy.mockRestore();
  });
});
