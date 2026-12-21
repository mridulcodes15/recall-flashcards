const express = require('express');
const Card = require('../models/Card');
const ReviewLog = require('../models/ReviewLog');
const validate = require('../middleware/validate');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const { z, objectId, cardFields } = require('../utils/schemas');

const router = express.Router();
const idParams = z.object({ id: objectId });
const patchBody = z
  .object({
    front: cardFields.front.optional(),
    back: cardFields.back.optional(),
    tags: cardFields.tags,
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'Provide at least one field to update' });

router.patch(
  '/:id',
  validate({ params: idParams, body: patchBody }),
  asyncHandler(async (req, res) => {
    const card = await Card.findOne({ _id: req.valid.params.id, owner: req.user.id });
    if (!card) throw new AppError(404, 'Card not found');
    Object.assign(card, req.valid.body);
    await card.save();
    res.json({ card });
  })
);

router.delete(
  '/:id',
  validate({ params: idParams }),
  asyncHandler(async (req, res) => {
    const card = await Card.findOneAndDelete({ _id: req.valid.params.id, owner: req.user.id });
    if (!card) throw new AppError(404, 'Card not found');
    await ReviewLog.deleteMany({ card: card._id, owner: req.user.id });
    res.status(204).end();
  })
);

module.exports = router;
