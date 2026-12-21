const { z } = require('zod');

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');

const tags = z
  .array(z.string().trim().toLowerCase().min(1).max(30))
  .max(10)
  .transform((arr) => [...new Set(arr)]);

const cardFields = {
  front: z.string().trim().min(1, 'Front is required').max(2000),
  back: z.string().trim().min(1, 'Back is required').max(2000),
  tags: tags.optional(),
};

module.exports = { z, objectId, tags, cardFields };
