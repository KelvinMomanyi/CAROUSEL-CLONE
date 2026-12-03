export function getThemeId(value) {
  const input = value.trim();
  if (!input || input === "current") return "current";
  if (/^\d+$/.test(input)) return input;

  try {
    const url = new URL(input);
    if (url.protocol !== "https:") return null;
    const adminPath = url.hostname === "admin.shopify.com"
      ? /^\/store\/[^/]+\/themes\/(\d+)\/editor\/?$/
      : /^\/admin\/themes\/(\d+)\/editor\/?$/;
    if (url.hostname !== "admin.shopify.com" && !url.hostname.endsWith(".myshopify.com")) return null;
    return url.pathname.match(adminPath)?.[1] || null;
  } catch {
    return null;
  }
}

export function createThemeEditorLink({ shop, apiKey, blockHandle, template, themeId }) {
  const params = new URLSearchParams({
    template,
    addAppBlockId: `${apiKey}/${blockHandle}`,
    target: "newAppsSection",
  });

  return `https://${shop}/admin/themes/${themeId}/editor?${params.toString()}`;
}

export function normalizePreviewPath(value, template) {
  if (template === "index") return "/";
  const prefix = { product: "/products/", collection: "/collections/", page: "/pages/" }[template];
  if (!prefix || typeof value !== "string" || value.length > 512) return null;
  const path = value.trim();
  if (!path.startsWith(prefix) || !/^\/[a-z]+\/[a-zA-Z0-9][a-zA-Z0-9%_-]*\/?$/.test(path)) return null;
  return path;
}

export function createStorefrontLink({ shop, template, themeId, previewPath }) {
  const path = normalizePreviewPath(previewPath, template);
  if (!path || !/^[a-zA-Z0-9][a-zA-Z0-9-]*\.myshopify\.com$/.test(shop) || !/^(current|\d+)$/.test(themeId)) return null;
  const url = new URL(path, `https://${shop}`);
  if (themeId !== "current") url.searchParams.set("preview_theme_id", themeId);
  return url.toString();
}

