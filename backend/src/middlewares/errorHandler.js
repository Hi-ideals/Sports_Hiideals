import env from '../config/env.js';
import ApiError from '../utils/ApiError.js';

// Map common PostgreSQL error codes to HTTP responses.
const PG_ERRORS = {
  23505: { status: 409, message: 'A record with the same unique value already exists' },
  23503: { status: 409, message: 'This record is referenced by, or references, another record' },
  23514: { status: 400, message: 'A value failed a database check constraint' },
  '22P02': { status: 400, message: 'Invalid value format' },
};

export const notFound = (req, _res, next) => {
  next(ApiError.notFound(`Route not found: ${req.method} ${req.originalUrl}`));
};

// eslint-disable-next-line no-unused-vars
export const errorHandler = (err, req, res, _next) => {
  let status = err.statusCode || 500;
  let message = err.message || 'Internal server error';
  let details = err.details;

  if (err.code && PG_ERRORS[err.code]) {
    status = PG_ERRORS[err.code].status;
    message = PG_ERRORS[err.code].message;
    details = err.constraint ? { constraint: err.constraint } : undefined;
  } else if (err.type === 'entity.parse.failed') {
    status = 400;
    message = 'Malformed JSON body';
  }

  if (status >= 500) {
    console.error(`[error] ${req.id ?? "-"} ${req.method} ${req.originalUrl}`, err);
    if (env.isProduction) message = 'Internal server error';
  }

  res.status(status).json({
    success: false,
    message,
    ...(req.id && status >= 500 && { request_id: req.id }),
    ...(details && { details }),
    ...(!env.isProduction && status >= 500 && { stack: err.stack }),
  });
};
