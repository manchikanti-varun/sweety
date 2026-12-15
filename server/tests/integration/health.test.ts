import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../../src/app.js';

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
