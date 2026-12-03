export const stages = [
  ["installed", "Recorded installs"],
  ["guide_viewed", "Opened the setup guide"],
  ["layout_selected", "Chose a layout"],
  ["editor_opened", "Opened the theme editor"],
  ["content_confirmed", "Confirmed content"],
  ["save_confirmed", "Confirmed saving"],
  ["preview_opened", "Opened the storefront preview"],
  ["setup_confirmed", "Confirmed a working section"],
  ["first_storefront_impression", "Observed a published storefront impression"],
];

export function summarizeOnboarding(events, since) {
  const installations = new Map();
  for (const event of events) {
    if (!installations.has(event.installationId)) installations.set(event.installationId, new Map());
    const milestones = installations.get(event.installationId);
    const date = new Date(event.createdAt);
    if (!milestones.has(event.eventType) || date < milestones.get(event.eventType)) milestones.set(event.eventType, date);
  }
  const cohort = [...installations.values()].filter((items) => items.get("installed") >= since);
  const funnel = stages.map(([eventType, label]) => {
    const count = cohort.filter((items) => items.has(eventType)).length;
    return { eventType, label, count, percent: cohort.length ? Math.round(count / cohort.length * 1000) / 10 : 0 };
  });
  const uninstalls = { total: 0, beforeSetup: 0, afterSetup: 0, withinHour: 0, withinDay: 0, withinWeek: 0, later: 0 };
  for (const items of cohort) {
    const removed = items.get("uninstalled");
    if (!removed) continue;
    uninstalls.total++;
    if (items.get("setup_confirmed") && items.get("setup_confirmed") <= removed) uninstalls.afterSetup++;
    else uninstalls.beforeSetup++;
    const elapsed = removed - items.get("installed");
    if (elapsed <= 3600000) uninstalls.withinHour++;
    else if (elapsed <= 86400000) uninstalls.withinDay++;
    else if (elapsed <= 604800000) uninstalls.withinWeek++;
    else uninstalls.later++;
  }
  return { since: since.toISOString(), installations: cohort.length, funnel, uninstalls };
}

export function mergeArchivedSummaries(report, archives) {
  for (const { counts } of archives) {
    for (const row of report.funnel) row.count += counts[row.eventType] || 0;
    for (const key of Object.keys(report.uninstalls)) report.uninstalls[key] += counts[`uninstall_${key}`] || 0;
  }
  report.installations = report.funnel.find((row) => row.eventType === "installed").count;
  for (const row of report.funnel) row.percent = report.installations ? Math.round(row.count / report.installations * 1000) / 10 : 0;
  return report;
}

export function archiveCounts(report) {
  return Object.fromEntries([
    ...report.funnel.map((row) => [row.eventType, row.count]),
    ...Object.entries(report.uninstalls).map(([key, count]) => [`uninstall_${key}`, count]),
  ]);
}
