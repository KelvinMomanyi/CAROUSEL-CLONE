import { requireBilling } from "../utils/billing.server";
import { liveBlockHandles } from "../utils/component-library";
import { createThemeEditorLink } from "../utils/theme-editor";
import { OnboardingError, updateOnboarding } from "../utils/onboarding.server";

export const action = async ({ request }) => {
  if (request.method !== "POST") return Response.json({ error: "Use POST" }, { status: 405 });
  const { session, billing, redirect } = await requireBilling(request);
  const form = await request.formData();
  const intent = form.get("intent");
  try {
    const progress = await updateOnboarding(session.shop, intent, Object.fromEntries(form), billing.hasProAccess);
    if (intent === "open_editor") {
      return redirect(createThemeEditorLink({
        shop: session.shop,
        // eslint-disable-next-line no-undef
        apiKey: process.env.SHOPIFY_API_KEY,
        blockHandle: liveBlockHandles[progress.layout] || progress.layout,
        template: progress.template, themeId: progress.themeId,
      }), { target: "_top" });
    }
    return Response.json({ ok: true, progress });
  } catch (error) {
    if (error instanceof OnboardingError) return Response.json({ error: error.message }, { status: 400 });
    if (error instanceof Response) throw error;
    console.error("[Onboarding] Could not save setup progress:", error);
    return Response.json({ error: "We couldn't save your setup progress. Please try again." }, { status: 503 });
  }
};

export const loader = () => Response.json({ error: "Use POST" }, { status: 405 });
