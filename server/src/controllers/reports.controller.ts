import type { Request, RequestHandler } from 'express';
import * as reportsService from '../services/reports.service.js';
import { AppError } from '../utils/AppError.js';
import { reportQuerySchema, trendsQuerySchema } from '../validators/reports.validators.js';
import { todayInAppTimezone } from '../validators/readings.validators.js';

// The only source of identity is the verified session, never the request.
function currentUserId(req: Request): string {
  if (!req.user) throw AppError.unauthorized();
  return req.user.id;
}

function reportHandler(
  getReport: (userId: string, selectedDate: string) => Promise<object>,
): RequestHandler {
  return async (req, res) => {
    const { date = todayInAppTimezone() } = reportQuerySchema.parse(req.query);
    res.json({ success: true, data: await getReport(currentUserId(req), date) });
  };
}

export const dailyReport = reportHandler(reportsService.getDailyReport);
export const monthToDateReport = reportHandler(reportsService.getMonthToDateReport);
export const previousMonthReport = reportHandler(reportsService.getPreviousMonthReport);

export const trends: RequestHandler = async (req, res) => {
  const { date = todayInAppTimezone(), period } = trendsQuerySchema.parse(req.query);
  res.json({
    success: true,
    data: await reportsService.getTrends(currentUserId(req), period, date),
  });
};
