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

const windows = {
  published24h: ["first_storefront_impression", 86400000],
  uninstalled7d: ["uninstalled", 7 * 86400000],
};

function percentage(count, eligible) {
  return eligible ? Math.round(count * 1000 / eligible) / 10 : null;
}

export function summarizeOnboarding(events, since, now = new Date()) {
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
  const outcomes = Object.fromEntries(Object.entries(windows).map(([key, [event, duration]]) => {
    const eligible = cohort.filter(items => now - items.get("installed") >= duration);
    const qualifies = items => {
      const elapsed = items.get(event) - items.get("installed");
      return elapsed >= 0 && elapsed <= duration;
    };
    const count = eligible.filter(qualifies).length;
    return [key, { count, eligible: eligible.length, percent: percentage(count, eligible.length), observed: cohort.filter(qualifies).length }];
  }));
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
  return { since: since.toISOString(), installations: cohort.length, funnel, uninstalls, outcomes };
}

export function mergeArchivedSummaries(report, archives, now = new Date()) {
  for (const { counts } of archives) {
    for (const row of report.funnel) row.count += counts[row.eventType] || 0;
    for (const key of Object.keys(report.uninstalls)) report.uninstalls[key] += counts[`uninstall_${key}`] || 0;
  }
  for (const { date, counts } of archives) {
    for (const [key, [, duration]] of Object.entries(windows)) {
      if (!("outcome_" + key in counts)) continue;
      const outcome = report.outcomes[key];
      outcome.observed += counts[`outcome_${key}`];
      if (now - new Date(date) < duration + 86400000) continue;
      outcome.count += counts[`outcome_${key}`];
      outcome.eligible += counts.installed || 0;
      outcome.percent = percentage(outcome.count, outcome.eligible);
    }
  }
  report.installations = report.funnel.find((row) => row.eventType === "installed").count;
  for (const row of report.funnel) row.percent = report.installations ? Math.round(row.count / report.installations * 1000) / 10 : 0;
  return report;
}

export function archiveCounts(report) {
  return Object.fromEntries([
    ...report.funnel.map((row) => [row.eventType, row.count]),
    ...Object.entries(report.uninstalls).map(([key, count]) => [`uninstall_${key}`, count]),
    ...Object.entries(report.outcomes).map(([key, result]) => [`outcome_${key}`, result.observed]),
  ]);
}
