import ApiError from '../utils/ApiError.js';

/**
 * Validate req[source] against a zod schema and replace it with the parsed value.
 * Usage: validate(createSchema) or validate(listSchema, 'query')
 */
const validate =
  (schema, source = 'body') =>
  (req, _res, next) => {
    const result = schema.safeParse(req[source] ?? {});
    if (!result.success) {
      const details = result.error.issues.map((i) => ({
        field: i.path.join('.'),
        message: i.message,
      }));
      throw ApiError.badRequest('Validation failed', details);
    }
    // req.query is a getter in Express 5, so store parsed query separately.
    if (source === 'query') req.validatedQuery = result.data;
    else req[source] = result.data;
    next();
  };

export default validate;
