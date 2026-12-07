/**
 * Validates req.body (when given a Zod schema directly) or { body, query, params }
 * against Zod schemas. Forwards ZodError to the central error handler (400 VALIDATION_ERROR).
 */
function validate(schemaOrParts) {
  const parts =
    typeof schemaOrParts.safeParse === 'function' ? { body: schemaOrParts } : schemaOrParts;

  return (req, _res, next) => {
    for (const key of ['params', 'query', 'body']) {
      const schema = parts[key];
      if (!schema) continue;

      const parsed = schema.safeParse(req[key]);
      if (!parsed.success) {
        return next(parsed.error);
      }
      req[key] = parsed.data;
    }

    return next();
  };
}

module.exports = validate;
