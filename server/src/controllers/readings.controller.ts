import type { Request, RequestHandler } from 'express';
import * as readingsService from '../services/readings.service.js';
import { AppError } from '../utils/AppError.js';
import {
  listReadingsQuerySchema,
  readingIdParamsSchema,
  readingInputSchema,
} from '../validators/readings.validators.js';

// The only source of identity is the verified session, never the request body or URL.
function currentUserId(req: Request): string {
  if (!req.user) throw AppError.unauthorized();
  return req.user.id;
}

export const createReading: RequestHandler = async (req, res) => {
  const input = readingInputSchema.parse(req.body);
  const reading = await readingsService.createReading(currentUserId(req), input);
  res
    .status(201)
    .json({ success: true, message: 'Reading added successfully.', data: { reading } });
};

export const listReadings: RequestHandler = async (req, res) => {
  const query = listReadingsQuerySchema.parse(req.query);
  const data = await readingsService.listReadings(currentUserId(req), query);
  res.json({ success: true, data });
};

export const getReading: RequestHandler = async (req, res) => {
  const { id } = readingIdParamsSchema.parse(req.params);
  const reading = await readingsService.getReading(currentUserId(req), id);
  res.json({ success: true, data: { reading } });
};

export const updateReading: RequestHandler = async (req, res) => {
  const { id } = readingIdParamsSchema.parse(req.params);
  const input = readingInputSchema.parse(req.body);
  const reading = await readingsService.updateReading(currentUserId(req), id, input);
  res.json({ success: true, message: 'Reading updated successfully.', data: { reading } });
};

export const deleteReading: RequestHandler = async (req, res) => {
  const { id } = readingIdParamsSchema.parse(req.params);
  await readingsService.deleteReading(currentUserId(req), id);
  res.json({ success: true, message: 'Reading deleted successfully.' });
};
