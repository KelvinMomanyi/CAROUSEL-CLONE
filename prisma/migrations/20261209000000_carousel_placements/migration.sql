ALTER TABLE "CarouselEvent" ADD COLUMN "placementId" TEXT;
CREATE INDEX "CarouselEvent_shop_surface_createdAt_idx" ON "CarouselEvent"("shop", "surface", "createdAt");
