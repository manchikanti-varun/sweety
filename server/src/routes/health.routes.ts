import { Router } from 'express';
import { isDatabaseReachable } from '../config/database.js';

const router = Router();

/** Liveness: the process is up. Does not touch the database. */
router.get('/', (_req, res) => {
  res.json({
    success: true,
    data: {
      status: 'ok',
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    },
  });
});

/** Readiness: the process can serve traffic, which requires a working database. */
router.get('/ready', async (_req, res) => {
  const database = (await isDatabaseReachable()) ? 'up' : 'down';
  const ready = database === 'up';
  res.status(ready ? 200 : 503).json({
    success: ready,
    data: { status: ready ? 'ready' : 'unavailable', database },
  });
});

export default router;
