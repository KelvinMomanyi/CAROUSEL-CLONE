import { requireBilling } from "../utils/billing.server";
import { liveBlockHandles } from "../utils/component-library";
import { createThemeEditorLink } from "../utils/theme-editor";
import { OnboardingError, optionalOnboarding, updateOnboarding, validateOnboardingChoice } from "../utils/onboarding.server";
import { logServerError } from "../utils/server-errors.server";

export const action = async ({ request }) => {
  if (request.method !== "POST") return Response.json({ error: "Use POST" }, { status: 405 });
  const { session, billing } = await requireBilling(request);
  const form = await request.formData();
  const intent = form.get("intent");
  try {
    const fields = Object.fromEntries(form);
    if (intent === "open_editor") {
      const choice = validateOnboardingChoice(fields, billing.hasProAccess);
      await optionalOnboarding("editor_handoff", () => updateOnboarding(session.shop, intent, fields, billing.hasProAccess), { allowWorkflowFailure: true });
      const editorUrl = createThemeEditorLink({
        shop: session.shop,
        // eslint-disable-next-line no-undef
        apiKey: process.env.SHOPIFY_API_KEY,
        blockHandle: liveBlockHandles[choice.layout] || choice.layout,
        template: choice.template, themeId: choice.themeId,
      });
      return Response.json({ editorUrl });
    }
    const progress = await updateOnboarding(session.shop, intent, fields, billing.hasProAccess);
    return Response.json({ ok: true, progress });
  } catch (error) {
    if (error instanceof OnboardingError) return Response.json({ error: error.message }, { status: 400 });
    if (error instanceof Response) throw error;
    logServerError("onboarding.save", error, request);
    return Response.json({ error: "We couldn't save your setup progress. Please try again." }, { status: 503 });
  }
};

export const loader = () => Response.json({ error: "Use POST" }, { status: 405 });
