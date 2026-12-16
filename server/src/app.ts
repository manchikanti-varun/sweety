import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { requireTrustedOrigin } from './middleware/trustedOrigin.js';
import apiRoutes from './routes/index.js';

const app = express();

app.disable('x-powered-by');
app.use(pinoHttp({ logger }));
app.use(helmet());
app.use(cors({ origin: env.CLIENT_URL, credentials: true }));
app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());

app.get('/', (_req, res) => {
  res.json({ success: true, message: 'Sweety API initialized successfully' });
});

app.use('/api', requireTrustedOrigin, apiRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
