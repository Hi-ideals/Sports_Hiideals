import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import env from './config/env.js';
import { query } from './config/db.js';
import apiRoutes from './routes.js';
import { notFound, errorHandler } from './middlewares/errorHandler.js';
import { requestId, forceHttps } from './middlewares/security.js';

const app = express();

app.set('trust proxy', 1);
app.use(requestId);
app.use(forceHttps);
app.use(helmet());
app.use(cors({ origin: env.corsOrigin.split(',').map((o) => o.trim()), credentials: true }));
app.use(express.json({ limit: '1mb' }));

// Structured (JSON) access logs in production; short coloured lines in development.
morgan.token('id', (req) => req.id);
morgan.token('user', (req) => (req.user ? String(req.user.id) : '-'));
const jsonFormat = (tokens, req, res) =>
  JSON.stringify({
    time: new Date().toISOString(),
    level: res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info',
    request_id: tokens.id(req, res),
    method: tokens.method(req, res),
    url: tokens.url(req, res),
    status: Number(tokens.status(req, res)),
    ms: Number(tokens['response-time'](req, res)),
    user_id: tokens.user(req, res),
    ip: req.ip,
  });
app.use(
  morgan(env.isProduction ? jsonFormat : ':method :url :status :response-time ms - :id', {
    skip: (req) => env.nodeEnv === 'test' || req.path === '/api/health', // tests / load-balancer probes
  }),
);

/** Public liveness probe (for the reverse proxy / uptime monitor). Details: GET /api/system/health (staff). */
app.get('/api/health', async (_req, res) => {
  let database = 'up';
  try {
    await query('SELECT 1');
  } catch {
    database = 'down';
  }
  res.status(database === 'up' ? 200 : 503).json({ status: database === 'up' ? 'ok' : 'degraded', database });
});

app.use('/api', apiRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;
