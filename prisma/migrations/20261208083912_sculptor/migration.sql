-- CreateEnum
CREATE TYPE "Role" AS ENUM ('admin', 'user');

-- CreateEnum
CREATE TYPE "AccountStatus" AS ENUM ('active', 'deactivated');

-- CreateEnum
CREATE TYPE "AvatarMaterial" AS ENUM ('raw_clay', 'carrara_marble', 'antique_bronze', 'polished_gold');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "googleId" TEXT,
    "email" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "passwordHash" TEXT,
    "role" "Role" NOT NULL DEFAULT 'user',
    "accountStatus" "AccountStatus" NOT NULL DEFAULT 'active',
    "avatarMaterial" "AvatarMaterial" NOT NULL DEFAULT 'antique_bronze',
    "heightCm" DOUBLE PRECISION,
    "streakCount" INTEGER NOT NULL DEFAULT 0,
    "lastWorkoutAt" TIMESTAMP(3),
    "lastWorkoutLocalDate" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "last_login" TIMESTAMP(3),
    "tokenVersion" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Measurement" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "chest" DOUBLE PRECISION NOT NULL,
    "waist" DOUBLE PRECISION NOT NULL,
    "arms" DOUBLE PRECISION NOT NULL,
    "thighs" DOUBLE PRECISION NOT NULL,
    "calves" DOUBLE PRECISION NOT NULL,
    "bodyFatPercentage" DOUBLE PRECISION,
    "morphWeights" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Measurement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Progression" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "region" TEXT NOT NULL,
    "subLadder" TEXT NOT NULL DEFAULT 'primary',
    "currentStage" INTEGER NOT NULL,
    "stageName" TEXT NOT NULL,
    "bestVolume" INTEGER NOT NULL DEFAULT 0,
    "bestHoldSeconds" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "consecutiveMet" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "Progression_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Exercise" (
    "id" TEXT NOT NULL,
    "region" TEXT NOT NULL,
    "subLadder" TEXT NOT NULL DEFAULT 'primary',
    "stage" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "mediaType" TEXT NOT NULL DEFAULT 'images',
    "videoPublicId" TEXT,
    "imagePublicIds" TEXT[],
    "targetSets" INTEGER NOT NULL DEFAULT 3,
    "targetRepsMin" INTEGER,
    "targetRepsMax" INTEGER,
    "targetHoldSeconds" INTEGER,
    "defaultRestSeconds" INTEGER NOT NULL DEFAULT 60,
    "nextStage" INTEGER,

    CONSTRAINT "Exercise_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkoutSession" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "localDate" TEXT NOT NULL,
    "region" TEXT NOT NULL,
    "subLadder" TEXT NOT NULL,
    "stage" INTEGER NOT NULL,
    "exerciseName" TEXT NOT NULL,
    "sets" JSONB NOT NULL,
    "totalVolumeReps" INTEGER NOT NULL,
    "durationSeconds" INTEGER NOT NULL,
    "warmupStatus" TEXT NOT NULL,
    "targetMet" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorkoutSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CommitmentPlan" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "planType" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'active',
    "startLocalDate" TEXT NOT NULL,
    "daysCompleted" INTEGER[],
    "notificationsEnabled" BOOLEAN NOT NULL DEFAULT false,
    "notificationTime" TEXT NOT NULL DEFAULT '07:00',
    "timezone" TEXT,
    "pushSubscription" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CommitmentPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdminAction" (
    "id" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "target" TEXT,
    "details" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdminAction_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_googleId_key" ON "User"("googleId");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "User_username_key" ON "User"("username");

-- CreateIndex
CREATE INDEX "Measurement_userId_createdAt_idx" ON "Measurement"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "Progression_region_subLadder_currentStage_idx" ON "Progression"("region", "subLadder", "currentStage");

-- CreateIndex
CREATE UNIQUE INDEX "Progression_userId_region_subLadder_key" ON "Progression"("userId", "region", "subLadder");

-- CreateIndex
CREATE UNIQUE INDEX "Exercise_region_subLadder_stage_key" ON "Exercise"("region", "subLadder", "stage");

-- CreateIndex
CREATE INDEX "WorkoutSession_userId_createdAt_idx" ON "WorkoutSession"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "CommitmentPlan_userId_status_idx" ON "CommitmentPlan"("userId", "status");

-- CreateIndex
CREATE INDEX "AdminAction_createdAt_idx" ON "AdminAction"("createdAt");

-- AddForeignKey
ALTER TABLE "Measurement" ADD CONSTRAINT "Measurement_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Progression" ADD CONSTRAINT "Progression_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkoutSession" ADD CONSTRAINT "WorkoutSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommitmentPlan" ADD CONSTRAINT "CommitmentPlan_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
