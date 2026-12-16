import { Router } from 'express';
import authRoutes from './auth.routes.js';
import healthRoutes from './health.routes.js';
import readingsRoutes from './readings.routes.js';
import reportsRoutes from './reports.routes.js';

const router = Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/readings', readingsRoutes);
router.use('/reports', reportsRoutes);

export default router;
