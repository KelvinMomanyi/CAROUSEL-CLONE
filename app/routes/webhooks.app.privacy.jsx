import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { redactOnboarding } from "../utils/onboarding.server";

const SHOP_REDACT_TOPICS = new Set(["SHOP_REDACT", "shop/redact"]);

export const action = async ({ request }) => {
  const { topic, shop } = await authenticate.webhook(request);

  if (SHOP_REDACT_TOPICS.has(topic)) {
    await prisma.$transaction(async (tx) => {
      await redactOnboarding(shop, tx);
      await tx.carouselEvent.deleteMany({ where: { shop } });
      await tx.carouselDailySummary.deleteMany({ where: { shop } });
      await tx.affiliateReferral.deleteMany({
        where: { OR: [{ shop }, { pendingShop: shop }] },
      });
      await tx.session.deleteMany({ where: { shop } });
      await tx.shop.deleteMany({ where: { shop } });
    });
  }

  return new Response(null, { status: 200 });
};
