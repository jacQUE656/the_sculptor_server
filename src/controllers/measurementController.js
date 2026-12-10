import prisma from '../config/dbConnect.js';
import asyncHandler from '../utils/asyncHandler.js';
import { assertNumberInRange } from '../utils/validate.js';
import { calculateMorphWeights, validateMeasurements } from '../utils/morphMath.js';

// POST /measurements { chest, waist, arms, thighs, calves, bodyFatPercentage?, heightCm? }
// The user comes from the verified token. heightCm falls back to the stored value.
const logMeasurements = asyncHandler(async (req, res) => {
  const { chest, waist, arms, thighs, calves, bodyFatPercentage } = req.body;
  const heightCm = req.body.heightCm ?? req.user.heightCm;
  validateMeasurements({ chest, waist, arms, thighs, calves, heightCm });
  if (bodyFatPercentage !== undefined) assertNumberInRange(bodyFatPercentage, 2, 70, 'bodyFatPercentage');

  const morphWeights = calculateMorphWeights({ chest, waist, arms, thighs, calves, heightCm });

  await prisma.$transaction([
    prisma.measurement.create({
      data: { userId: req.uid, chest, waist, arms, thighs, calves, bodyFatPercentage, morphWeights },
    }),
    prisma.user.update({ where: { id: req.uid }, data: { heightCm } }),
  ]);

  return res.status(201).json({ success: true, morphWeights });
});

// GET /measurements?limit=365 — oldest -> newest, for the progression slider
const listMeasurements = asyncHandler(async (req, res) => {
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 365, 1), 1000);
  const rows = await prisma.measurement.findMany({
    where: { userId: req.uid }, orderBy: { createdAt: 'desc' }, take: limit,
  });
  const entries = rows.reverse().map((m) => ({
    id: m.id,
    timestamp: m.createdAt,
    measurements: {
      chest: m.chest, waist: m.waist, arms: m.arms, thighs: m.thighs, calves: m.calves,
      bodyFatPercentage: m.bodyFatPercentage,
    },
    morphWeights: m.morphWeights,
  }));
  return res.status(200).json({ entries });
});

export default { logMeasurements, listMeasurements };