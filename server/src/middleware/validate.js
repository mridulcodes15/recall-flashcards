/**
 * validate({ body, query, params }) parses each part with a zod schema and puts
 * the cleaned values on req.valid. (Express 5 makes req.query read-only, so we
 * never assign back onto req.)
 */
module.exports = (schemas) => (req, res, next) => {
  try {
    req.valid = {};
    for (const part of ['params', 'query', 'body']) {
      if (schemas[part]) req.valid[part] = schemas[part].parse(req[part] ?? {});
    }
    next();
  } catch (err) {
    next(err); // ZodError is converted to a 400 by the error handler
  }
};
