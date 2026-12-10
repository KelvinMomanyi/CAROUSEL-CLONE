import { PrismaClient } from "@prisma/client";
import { mergeArchivedSummaries, summarizeOnboarding } from "../app/utils/onboarding-summary.js";

const daysArg = process.argv.slice(2).find((arg) => arg.startsWith("--days="));
const days = daysArg ? Number(daysArg.slice(7)) : 30;
if (!Number.isInteger(days) || days < 1 || days > 365) throw new Error("Use --days=1 through --days=365.");
const since = new Date();
since.setUTCHours(0, 0, 0, 0);
since.setUTCDate(since.getUTCDate() - days + 1);
const prisma = new PrismaClient();
try {
  const cohort = await prisma.onboardingEvent.findMany({
    where: { eventType: "installed", createdAt: { gte: since } }, select: { installationId: true },
  });
  const events = [];
  for (let i = 0; i < cohort.length; i += 500) {
    events.push(...await prisma.onboardingEvent.findMany({
      where: { installationId: { in: cohort.slice(i, i + 500).map((item) => item.installationId) } },
      select: { installationId: true, eventType: true, createdAt: true },
    }));
  }
  const archives = await prisma.onboardingCohortSummary.findMany({ where: { date: { gte: since } } });
  const report = mergeArchivedSummaries(summarizeOnboarding(events, since), archives);
  if (process.argv.includes("--json")) console.log(JSON.stringify(report, null, 2));
  else {
    console.log(`Onboarding: recorded install cohort since ${since.toISOString()}`);
    console.table(report.funnel.map(({ label, count, percent }) => ({ Stage: label, Installations: count, "Percent of installs": percent })));
    console.log("Uninstalls (exclusive time buckets since installation):", report.uninstalls);
    console.table([
      { outcome: "Published storefront impression within 24 hours", ...report.outcomes.published24h },
      { outcome: "Uninstalled within 7 days", ...report.outcomes.uninstalled7d },
    ].map(({ outcome, count, eligible, percent }) => ({ outcome, count, eligible, percent })));
    console.log("Setup confirmation is reported by the merchant. Live impressions depend on analytics consent and traffic; they are not a required setup step.");
  }
} finally {
  await prisma.$disconnect();
}
