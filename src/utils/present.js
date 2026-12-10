import { rowsToState } from "./progression.js";

// Shape of a user in API responses (stable contract for the web app).
export function presentUser(u) {
  const latest = (u.measurements && u.measurements[0]) || null;
  return {
    uid: u.id,
    username: u.username,
    email: u.email,
    role: u.role,
    accountStatus: u.accountStatus,
    avatarMaterial: u.avatarMaterial,
    heightCm: u.heightCm,
    streakCount: u.streakCount,
    lastWorkoutDate: u.lastWorkoutAt,
    lastWorkoutLocalDate: u.lastWorkoutLocalDate,
    lastLogin: u.lastLogin,
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
    currentMeasurements: latest
      ? {
        chest: latest.chest, waist: latest.waist, arms: latest.arms, thighs: latest.thighs,
        calves: latest.calves, bodyFatPercentage: latest.bodyFatPercentage,
      }
      : null,
    morphWeights: latest ? latest.morphWeights : null,
    progressionState: rowsToState(u.progressions || []),
  };
}

export const presentUserSummary = (u) => ({
  uid: u.id,
  username: u.username,
  email: u.email,
  role: u.role,
  accountStatus: u.accountStatus,
  avatarMaterial: u.avatarMaterial,
  streakCount: u.streakCount,
  lastWorkoutLocalDate: u.lastWorkoutLocalDate,
  createdAt: u.createdAt,
});

export function presentPlan(p, currentDay) {
  return {
    id: p.id,
    planType: p.planType,
    status: p.status,
    startLocalDate: p.startLocalDate,
    currentDay,
    daysCompleted: p.daysCompleted,
    notificationsEnabled: p.notificationsEnabled,
    notificationTime: p.notificationTime,
    timezone: p.timezone,
    // The stored subscription holds the push keys — the client only needs to know whether one exists.
    pushSubscribed: p.pushSubscription != null,
    createdAt: p.createdAt,
  };
}