import { Prisma } from '@prisma/client';
import { prisma, lockUser } from '../config/dbConnect.js';
import asyncHandler from '../utils/asyncHandler.js';
import { HttpError } from '../utils/httpError.js';
import { assert, assertLocalDate, pick } from '../utils/validate.js';
import { presentPlan } from '../utils/present.js';
import { PLAN_TYPES, PLAN_LENGTH_DAYS, planDayNumber, scheduleForDay, weeklyFocus } from '../utils/plan.js';

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

// Web Push services only. The server will eventually POST to this endpoint, so an open-ended URL
// would be an SSRF vector (internal hosts, cloud metadata, ...).
const PUSH_HOSTS = [
  'fcm.googleapis.com',              // Chrome / Android
  'push.services.mozilla.com',       // Firefox
  'notify.windows.com',              // Edge
  'push.apple.com',                  // Safari
];

function assertPushEndpoint(endpoint) {
  assert(typeof endpoint === 'string' && endpoint.length <= 2048, 'pushSubscription.endpoint is required');
  let url;
  try { url = new URL(endpoint); } catch { assert(false, 'pushSubscription.endpoint must be a valid URL'); }
  assert(url.protocol === 'https:', 'pushSubscription.endpoint must use https');
  const host = url.hostname.toLowerCase();
  assert(
    PUSH_HOSTS.some((h) => host === h || host.endsWith(`.${h}`)),
    'pushSubscription.endpoint is not a recognised push service',
  );
}

function validateNotificationFields(b) {
  if (b.notificationTime !== undefined) assert(TIME_RE.test(b.notificationTime), 'notificationTime must be HH:MM (24h)');
  if (b.notificationsEnabled !== undefined) assert(typeof b.notificationsEnabled === 'boolean', 'notificationsEnabled must be a boolean');
  if (b.timezone !== undefined && b.timezone !== null) {
    assert(typeof b.timezone === 'string' && b.timezone.length <= 64, 'timezone must be an IANA timezone string');
    try { Intl.DateTimeFormat(undefined, { timeZone: b.timezone }); } catch { assert(false, 'Unknown timezone'); }
  }
  if (b.pushSubscription !== undefined && b.pushSubscription !== null) {
    assert(typeof b.pushSubscription === 'object' && !Array.isArray(b.pushSubscription), 'pushSubscription must be an object');
    assert(JSON.stringify(b.pushSubscription).length <= 4096, 'pushSubscription is too large');
    assertPushEndpoint(b.pushSubscription.endpoint);
  }
}

const findActive = (userId) =>
  prisma.commitmentPlan.findFirst({ where: { userId, status: 'active' }, orderBy: { createdAt: 'desc' } });

// POST /commitment-plans { planType, localDate, notificationsEnabled?, notificationTime?, timezone?, pushSubscription? }
// One active plan at a time: any existing active plan is marked abandoned (user row locked, so two
// simultaneous starts can't leave two active).
const startPlan = asyncHandler(async (req, res) => {
  const { planType, localDate } = req.body;
  assert(PLAN_TYPES.includes(planType), `planType must be one of: ${PLAN_TYPES.join(', ')}`);
  assertLocalDate(localDate);
  validateNotificationFields(req.body);

  const plan = await prisma.$transaction(async (tx) => {
    await lockUser(tx, req.uid);
    await tx.commitmentPlan.updateMany({ where: { userId: req.uid, status: 'active' }, data: { status: 'abandoned' } });
    return tx.commitmentPlan.create({
      data: {
        userId: req.uid,
        planType,
        startLocalDate: localDate,
        notificationsEnabled: req.body.notificationsEnabled ?? false,
        notificationTime: req.body.notificationTime ?? '07:00',
        timezone: req.body.timezone ?? null,
        pushSubscription: req.body.pushSubscription ?? undefined,
      },
    });
  });
  return res.status(201).json({ planId: plan.id });
});

// GET /commitment-plans/active?localDate=YYYY-MM-DD
const getActivePlan = asyncHandler(async (req, res) => {
  const localDate = assertLocalDate(req.query.localDate);
  const plan = await findActive(req.uid);
  if (!plan) return res.status(200).json({ plan: null });

  const day = planDayNumber(plan.startLocalDate, localDate);
  if (day > PLAN_LENGTH_DAYS) {
    await prisma.commitmentPlan.update({ where: { id: plan.id }, data: { status: 'completed' } });
    return res.status(200).json({ plan: null, completedPlanId: plan.id });
  }
  const currentDay = Math.max(day, 1);
  return res.status(200).json({
    planId: plan.id,
    plan: presentPlan(plan, currentDay),
    today: scheduleForDay(plan.planType, currentDay),
  });
});

// PATCH /commitment-plans/:planId/notifications { notificationsEnabled?, notificationTime?, timezone?, pushSubscription? }
const updateNotificationPrefs = asyncHandler(async (req, res) => {
  validateNotificationFields(req.body);
  const updates = pick(req.body, ['notificationsEnabled', 'notificationTime', 'timezone', 'pushSubscription']);
  assert(Object.keys(updates).length > 0, 'Nothing to update');

  const plan = await prisma.commitmentPlan.findFirst({ where: { id: req.params.planId, userId: req.uid } });
  if (!plan) throw new HttpError(404, 'Plan not found');

  const data = { ...updates };
  if (data.pushSubscription === null) data.pushSubscription = Prisma.DbNull; // unsubscribing clears it
  await prisma.commitmentPlan.update({ where: { id: plan.id }, data });
  return res.status(200).json({ success: true });
});

// POST /commitment-plans/:planId/abandon
const abandonPlan = asyncHandler(async (req, res) => {
  const plan = await prisma.commitmentPlan.findFirst({ where: { id: req.params.planId, userId: req.uid } });
  if (!plan) throw new HttpError(404, 'Plan not found');
  if (plan.status !== 'active') throw new HttpError(409, 'Plan is not active');
  await prisma.commitmentPlan.update({ where: { id: plan.id }, data: { status: 'abandoned', notificationsEnabled: false } });
  return res.status(200).json({ success: true });
});

// GET /focus/today?localDate=... — Dashboard "Today's Focus": active plan wins over the weekly split
const getTodaysFocus = asyncHandler(async (req, res) => {
  const localDate = assertLocalDate(req.query.localDate);
  const plan = await findActive(req.uid);
  if (plan) {
    const day = planDayNumber(plan.startLocalDate, localDate);
    if (day >= 1 && day <= PLAN_LENGTH_DAYS) {
      return res.status(200).json({ source: 'plan', planType: plan.planType, day, focus: scheduleForDay(plan.planType, day) });
    }
  }
  return res.status(200).json({ source: 'weekly', focus: weeklyFocus(localDate) });
});

export default { startPlan, getActivePlan, updateNotificationPrefs, abandonPlan, getTodaysFocus };