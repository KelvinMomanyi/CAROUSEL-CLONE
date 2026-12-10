import { randomUUID } from "node:crypto";
import prisma from "../db.server.js";
import { components, templates } from "./component-library.js";
import { getThemeId, normalizePreviewPath } from "./theme-editor.js";
import { archiveCounts, summarizeOnboarding } from "./onboarding-summary.js";
import { logServerError } from "./server-errors.server.js";

export class OnboardingError extends Error {}

export async function optionalOnboarding(operation, callback, { allowWorkflowFailure = false } = {}) {
  try {
    return await callback();
  } catch (error) {
    if (error instanceof Response || (error instanceof OnboardingError && !allowWorkflowFailure)) throw error;
    logServerError(`onboarding.${operation}`, error);
    return null;
  }
}

function requireOnboardingClient(db) {
  if (!db.onboardingProgress || !db.onboardingEvent) {
    const error = new Error("Prisma Client does not include the onboarding models.");
    error.code = "ONBOARDING_CLIENT_OUTDATED";
    throw error;
  }
}

export function validateOnboardingChoice(fields, isPro) {
  const component = components.find((item) => item.handle === fields.layout);
  const themeId = getThemeId(String(fields.themeId || ""));
  if (!component || !templates.some((item) => item.value === fields.template) ||
      !component.templates.includes(fields.template) || !themeId) {
    throw new OnboardingError("Choose a layout, page type, and valid theme editor link or ID.");
  }
  if (component.access === "Pro" && !isPro) throw new OnboardingError("Choose a free layout or upgrade to Pro to use this layout.");
  return { layout: component.handle, template: fields.template, themeId };
}

export async function milestone(db, progress, eventType, now = new Date()) {
  await db.onboardingEvent.upsert({
    where: { installationId_eventType: { installationId: progress.installationId, eventType } },
    create: {
      shop: progress.shop, installationId: progress.installationId, eventType,
      layout: progress.layout, template: progress.template, themeId: progress.themeId, createdAt: now,
    },
    update: {},
  });
}

export async function ensureOnboarding(shop, installedAt, db = prisma) {
  requireOnboardingClient(db);
  return db.onboardingProgress.upsert({
    where: { shop }, create: { shop, ...(installedAt ? { installedAt } : {}) }, update: {},
  });
}

export async function recordOnboardingInstall(shop, installedAt, db = prisma) {
  requireOnboardingClient(db);
  return db.$transaction(async (tx) => {
    let progress = await ensureOnboarding(shop, installedAt, tx);
    await tx.$queryRaw`SELECT "shop" FROM "OnboardingProgress" WHERE "shop" = ${shop} FOR UPDATE`;
    progress = await tx.onboardingProgress.findUnique({ where: { shop } });
    if (progress.uninstalledAt) {
      progress = await tx.onboardingProgress.update({
        where: { shop },
        data: {
          installationId: randomUUID(), installedAt: new Date(), layout: "carousel_slider",
          template: "index", themeId: "current", previewPath: "/", chosenAt: null,
          editorOpenedAt: null, contentConfirmedAt: null, savedAt: null, previewOpenedAt: null,
          completedAt: null, firstStorefrontAt: null, dismissedAt: null, uninstalledAt: null,
        },
      });
    }
    await milestone(tx, progress, "installed", progress.installedAt);
    return progress;
  });
}

export async function loadOnboarding(shop, installedAt, db = prisma) {
  requireOnboardingClient(db);
  return db.$transaction(async (tx) => {
    const progress = await ensureOnboarding(shop, installedAt, tx);
    await milestone(tx, progress, "guide_viewed");
    return progress;
  });
}

export function transitionOnboarding(progress, intent, fields, isPro, now = new Date()) {
  if (progress.uninstalledAt) throw new OnboardingError("Reopen the app from Shopify before continuing setup.");
  if (intent === "dismiss") return { data: { dismissedAt: now }, eventType: "guide_dismissed" };
  if (intent === "restore") return { data: { dismissedAt: null }, eventType: "guide_restored" };
  if (intent === "choose" || intent === "open_editor") {
    const choice = validateOnboardingChoice(fields, isPro);
    const { layout, themeId } = choice;
    const changed = progress.layout !== layout || progress.template !== fields.template || progress.themeId !== themeId;
    return {
      data: {
        ...choice, chosenAt: changed ? now : progress.chosenAt || now,
        dismissedAt: null,
        ...(changed ? { editorOpenedAt: null, contentConfirmedAt: null, savedAt: null, previewOpenedAt: null, completedAt: null, previewPath: fields.template === "index" ? "/" : "" } : {}),
        ...(intent === "open_editor" ? { editorOpenedAt: changed ? now : progress.editorOpenedAt || now } : {}),
      },
      eventType: intent === "open_editor" ? "editor_opened" : "layout_selected",
    };
  }
  if (intent === "confirm_content") {
    if (!progress.editorOpenedAt) throw new OnboardingError("Open the theme editor before confirming your content.");
    return { data: { contentConfirmedAt: progress.contentConfirmedAt || now }, eventType: "content_confirmed" };
  }
  if (intent === "confirm_saved") {
    if (!progress.contentConfirmedAt) throw new OnboardingError("Confirm your content before marking the section as saved.");
    return { data: { savedAt: progress.savedAt || now }, eventType: "save_confirmed" };
  }
  if (intent === "open_preview") {
    if (!progress.savedAt) throw new OnboardingError("Save the section in Shopify before checking your storefront.");
    const previewPath = normalizePreviewPath(fields.previewPath, progress.template);
    if (!previewPath) throw new OnboardingError("Enter a page path matching your selected page type, such as /products/your-product.");
    return { data: { previewPath, previewOpenedAt: progress.previewOpenedAt || now }, eventType: "preview_opened" };
  }
  if (intent === "confirm_setup") {
    if (!progress.savedAt || !progress.previewOpenedAt || fields.confirmed !== "yes") {
      throw new OnboardingError("Open your storefront preview and confirm you checked the section before completing setup.");
    }
    return { data: { completedAt: progress.completedAt || now }, eventType: "setup_confirmed" };
  }
  throw new OnboardingError("Choose a valid setup action.");
}

export async function updateOnboarding(shop, intent, fields, isPro, db = prisma) {
  requireOnboardingClient(db);
  return db.$transaction(async (tx) => {
    // A row lock serializes step changes and parallel requests from multiple tabs.
    await tx.$queryRaw`SELECT "shop" FROM "OnboardingProgress" WHERE "shop" = ${shop} FOR UPDATE`;
    const current = await tx.onboardingProgress.findUnique({ where: { shop } });
    if (!current) throw new OnboardingError("Reload the app to start setup.");
    const change = transitionOnboarding(current, intent, fields, isPro);
    const progress = await tx.onboardingProgress.update({ where: { shop }, data: change.data });
    if (intent === "open_editor") await milestone(tx, progress, "layout_selected");
    await milestone(tx, progress, change.eventType);
    return progress;
  });
}

export async function recordOnboardingUninstall(shop, db = prisma) {
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "shop" FROM "OnboardingProgress" WHERE "shop" = ${shop} FOR UPDATE`;
    const progress = await tx.onboardingProgress.findUnique({ where: { shop } });
    if (!progress) return;
    const now = new Date();
    await tx.onboardingProgress.updateMany({ where: { shop, uninstalledAt: null }, data: { uninstalledAt: now } });
    await milestone(tx, progress, "uninstalled", now);
  });
}

export async function recordFirstStorefrontImpression(shop, events, db = prisma) {
  if (!events.some((event) => event.eventType === "impression" && event.surface === "live")) return;
  return db.$transaction(async (tx) => {
    const now = new Date();
    const updated = await tx.onboardingProgress.updateMany({
      where: { shop, firstStorefrontAt: null, uninstalledAt: null }, data: { firstStorefrontAt: now },
    });
    if (updated.count) {
      const progress = await tx.onboardingProgress.findUnique({ where: { shop } });
      await milestone(tx, progress, "first_storefront_impression", now);
    }
  });
}

export async function redactOnboarding(shop, tx) {
  await tx.$queryRaw`SELECT "shop" FROM "OnboardingProgress" WHERE "shop" = ${shop} FOR UPDATE`;
  const events = await tx.onboardingEvent.findMany({ where: { shop } });
  const cohorts = new Map();
  for (const event of events.filter((item) => item.eventType === "installed")) {
    const day = event.createdAt.toISOString().slice(0, 10);
    if (!cohorts.has(day)) cohorts.set(day, new Set());
    cohorts.get(day).add(event.installationId);
  }
  // Anonymous daily totals prevent shop deletion from biasing the uninstall funnel.
  for (const [day, installations] of [...cohorts.entries()].sort()) {
    const date = new Date(day);
    const counts = archiveCounts(summarizeOnboarding(events.filter((event) => installations.has(event.installationId)), date));
    await tx.onboardingCohortSummary.upsert({ where: { date }, create: { date, counts: {} }, update: {} });
    await tx.$queryRaw`SELECT "date" FROM "OnboardingCohortSummary" WHERE "date" = ${date}::date FOR UPDATE`;
    const current = await tx.onboardingCohortSummary.findUnique({ where: { date } });
    for (const key of Object.keys(counts)) counts[key] += Number(current.counts[key]) || 0;
    await tx.onboardingCohortSummary.update({ where: { date }, data: { counts } });
  }
  await tx.onboardingEvent.deleteMany({ where: { shop } });
  await tx.onboardingProgress.deleteMany({ where: { shop } });
}
