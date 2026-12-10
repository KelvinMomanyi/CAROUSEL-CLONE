const namespace = "merchandising";
const key = "designs";
const colors = /^#[0-9a-f]{6}$/i;
const designCode = /^[a-z0-9][a-z0-9-]{0,31}$/;

async function adminData(admin, query, variables) {
  const response = await admin.graphql(query, { variables });
  const payload = await response.json();
  if (!response.ok || payload.errors?.length || !payload.data) throw new Error("Shopify could not load merchandising settings.");
  return payload.data;
}

export async function loadDesigns(admin) {
  const { currentAppInstallation: installation } = await adminData(admin, `#graphql
    query CarouselDesigns {
      currentAppInstallation {
        id
        metafield(namespace: "merchandising", key: "designs") { jsonValue compareDigest }
      }
    }
  `);
  return { ownerId: installation.id, designs: installation.metafield?.jsonValue || {}, digest: installation.metafield?.compareDigest || null };
}

export function designFromForm(form) {
  const name = String(form.get("name") || "").trim();
  const background = form.get("background");
  const text = form.get("text");
  const gap = Number(form.get("gap") ?? NaN);
  const radius = Number(form.get("radius") ?? NaN);
  if (!name || name.length > 48 || !colors.test(background) ||
      !colors.test(text) || !Number.isInteger(gap) || gap < 8 || gap > 32 ||
      !Number.isInteger(radius) || radius < 0 || radius > 24) return null;
  return { name, background, text, gap, radius };
}

export async function updateDesigns(admin, form) {
  const state = await loadDesigns(admin);
  if (String(form.get("digest") || "") !== (state.digest || "")) {
    return { error: "Designs changed since you opened this page. Reload and try again." };
  }
  const intent = form.get("intent");
  const existing = String(form.get("code") || "");
  if (!["save", "remove"].includes(intent) || (existing && (!designCode.test(existing) || !Object.hasOwn(state.designs, existing)))) {
    return { error: "Choose an existing design." };
  }
  let savedCode;
  if (intent === "remove") {
    if (!existing) return { error: "Choose a design to remove." };
    delete state.designs[existing];
  } else {
    const design = designFromForm(form);
    if (!design) return { error: "Enter a name and valid layout settings." };
    if (!existing && Object.keys(state.designs).length >= 20) return { error: "You can save up to 20 designs." };
    savedCode = existing || `design-${crypto.randomUUID().slice(0, 8)}`;
    state.designs[savedCode] = design;
  }
  const { metafieldsSet } = await adminData(admin, `#graphql
    mutation SaveCarouselDesigns($fields: [MetafieldsSetInput!]!) {
      metafieldsSet(metafields: $fields) { userErrors { code } }
    }
  `, { fields: [{ ownerId: state.ownerId, namespace, key, type: "json", value: JSON.stringify(state.designs), compareDigest: state.digest }] });
  return metafieldsSet.userErrors.length
    ? { error: "Shopify couldn't save the design. Reload and try again." }
    : { ok: true, code: savedCode };
}

export async function getStarterProducts(admin) {
  const { products } = await adminData(admin, `#graphql
    query CarouselStarterProducts {
      products(first: 4, query: "status:active AND published_status:published") {
        nodes { id title featuredMedia { preview { image { url } } } }
      }
    }
  `);
  return products.nodes.map(({ id, title, featuredMedia }) => ({ id, title, featuredImage: featuredMedia?.preview?.image }));
}
