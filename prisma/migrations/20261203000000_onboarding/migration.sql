ALTER TABLE "CarouselEvent" ADD COLUMN "surface" TEXT NOT NULL DEFAULT 'unknown';

CREATE TABLE "OnboardingProgress" (
  "shop" TEXT NOT NULL,
  "installationId" TEXT NOT NULL,
  "installedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "layout" TEXT NOT NULL DEFAULT 'carousel_slider',
  "template" TEXT NOT NULL DEFAULT 'index',
  "themeId" TEXT NOT NULL DEFAULT 'current',
  "previewPath" TEXT NOT NULL DEFAULT '/',
  "chosenAt" TIMESTAMP(3),
  "editorOpenedAt" TIMESTAMP(3),
  "contentConfirmedAt" TIMESTAMP(3),
  "savedAt" TIMESTAMP(3),
  "previewOpenedAt" TIMESTAMP(3),
  "completedAt" TIMESTAMP(3),
  "firstStorefrontAt" TIMESTAMP(3),
  "dismissedAt" TIMESTAMP(3),
  "uninstalledAt" TIMESTAMP(3),
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "OnboardingProgress_pkey" PRIMARY KEY ("shop")
);
CREATE UNIQUE INDEX "OnboardingProgress_installationId_key" ON "OnboardingProgress"("installationId");

CREATE TABLE "OnboardingEvent" (
  "id" TEXT NOT NULL,
  "shop" TEXT NOT NULL,
  "installationId" TEXT NOT NULL,
  "eventType" TEXT NOT NULL,
  "layout" TEXT,
  "template" TEXT,
  "themeId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "OnboardingEvent_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "OnboardingEvent_installationId_eventType_key" ON "OnboardingEvent"("installationId", "eventType");
CREATE INDEX "OnboardingEvent_shop_createdAt_idx" ON "OnboardingEvent"("shop", "createdAt");
CREATE INDEX "OnboardingEvent_eventType_createdAt_idx" ON "OnboardingEvent"("eventType", "createdAt");

CREATE TABLE "OnboardingCohortSummary" (
  "date" DATE NOT NULL,
  "counts" JSONB NOT NULL,
  CONSTRAINT "OnboardingCohortSummary_pkey" PRIMARY KEY ("date")
);
