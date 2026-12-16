import { Router } from 'express';
import {
  dailyReport,
  monthToDateReport,
  previousMonthReport,
  trends,
} from '../controllers/reports.controller.js';
import { requireAuth } from '../middleware/requireAuth.js';

const router = Router();

// Health data must never be stored by browsers or shared caches.
router.use((_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
router.use(requireAuth);

router.get('/daily', dailyReport);
router.get('/mtd', monthToDateReport);
router.get('/monthly', previousMonthReport);
router.get('/trends', trends);

export default router;
