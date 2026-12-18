import { Router } from 'express';
import {
  createReading,
  deleteReading,
  getReading,
  listReadings,
  updateReading,
} from '../controllers/readings.controller.js';
import { requireAuth } from '../middleware/requireAuth.js';

const router = Router();

router.use(requireAuth);

router.post('/', createReading);
router.get('/', listReadings);
router.get('/:id', getReading);
router.put('/:id', updateReading);
router.delete('/:id', deleteReading);

export default router;
