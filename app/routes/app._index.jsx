/* eslint-disable react/prop-types */
import { useEffect, useMemo, useRef, useState } from "react";
import { useFetcher, useLoaderData } from "react-router";
import {
  getBillingConfig,
  hasPremiumFeatureAccess,
  requireBilling,
} from "../utils/billing.server";
import libraryStyles from "../styles/motion-library.css?url";
import { categories, components, componentGuidance, merchandisingPresets, templates } from "../utils/component-library";
import { getThemeId } from "../utils/theme-editor";
import { loadOnboarding, optionalOnboarding } from "../utils/onboarding.server";
import SetupGuide from "../components/SetupGuide";
import ThemeEditorHandoff from "../components/ThemeEditorHandoff";
import { getStarterProducts } from "../utils/merchandising.server";

export const links = () => [{ rel: "stylesheet", href: libraryStyles }];

export const loader = async ({ request }) => {
  const { admin, session, billing, shop: storedShop } = await requireBilling(request);
  const onboarding = await optionalOnboarding("load", () => loadOnboarding(session.shop, storedShop.installDate));
  const starterProducts = onboarding && !onboarding.completedAt && !onboarding.dismissedAt
    ? await optionalOnboarding("starter_products", () => getStarterProducts(admin)) || []
    : [];

  return {
    // @ts-ignore -- process is provided by the Node server runtime.
    // eslint-disable-next-line no-undef
    apiKey: process.env.SHOPIFY_API_KEY || "",
    shop: session.shop,
    billing,
    billingConfig: getBillingConfig(),
    isPro: hasPremiumFeatureAccess(billing),
    onboarding,
    starterProducts,
  };
};

function AddMerchandising({ preset, themeId = "current", isPro, primary = false }) {
  const fetcher = useFetcher();
  const component = components.find(item => item.handle === preset.handle);
  if (component.access === "Pro" && !isPro) return <s-link href="/app/pricing">See Pro plan</s-link>;
  return <fetcher.Form method="post" action="/app/onboarding">
    <input type="hidden" name="intent" value="open_editor" />
    <input type="hidden" name="layout" value={preset.handle} />
    <input type="hidden" name="template" value={preset.template} />
    <input type="hidden" name="themeId" value={themeId || ""} />
    <s-button variant={primary ? "primary" : "secondary"} type="submit" disabled={!themeId || fetcher.state !== "idle"}>
      {primary ? "Add a featured collection" : "Open theme editor"}
    </s-button>
    {fetcher.data?.error && <p role="alert">{fetcher.data.error}</p>}
    <ThemeEditorHandoff fetcher={fetcher} />
  </fetcher.Form>;
}

function ComponentPreview({ component }) {
  const guidance = componentGuidance[component.handle];
  const container = useRef(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!window.IntersectionObserver) {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setVisible(true);
        observer.disconnect();
      }
    }, { rootMargin: "300px" });
    if (container.current) observer.observe(container.current);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="component-card__media">
      <div className="component-card__preview-toolbar" aria-hidden="true">
        <span className="component-card__live-label">
          <span className="component-card__live-dot" /> Live preview
        </span>
        <span>{guidance?.interaction || "Interactive"}</span>
      </div>
      <div className="motion-card-preview" ref={container}>
        {visible && (
        <iframe
          src={`/preview/${component.handle}?surface=library`}
          title={`${component.name} interactive preview`}
          className="motion-card-preview__frame"
          loading="lazy"
          sandbox="allow-scripts allow-same-origin"
        />
        )}
      </div>
    </div>
  );
}

function PreviewModal({ component, onAfterHide }) {
  return (
    <s-modal
      id="component-preview-modal"
      heading={component ? `${component.name} preview` : "Component preview"}
      accessibilityLabel={component ? `${component.name} full-size preview` : "Component preview"}
      size="large-100"
      padding="none"
      onAfterHide={onAfterHide}
    >
      {component && (
        <div className="motion-modal-preview">
          <iframe
            key={component.handle}
            src={`/preview/${component.handle}?surface=library`}
            title={`${component.name} full-size interactive preview`}
            className="motion-modal-preview__frame"
            loading="eager"
            sandbox="allow-scripts allow-same-origin"
          />
        </div>
      )}
      <s-button
        slot="secondary-actions"
        command="--hide"
        commandFor="component-preview-modal"
      >
        Close
      </s-button>
    </s-modal>
  );
}

function ComponentCard({ component, template, themeId, apiKey, isPro, onPreview }) {
  const fetcher = useFetcher();
  const supported = component.templates.includes(template);
  const locked = component.access === "Pro" && !isPro;
  const guidance = componentGuidance[component.handle];

  return (
    <article className="component-card">
      <ComponentPreview component={component} />
      <div className="component-card__body">
        <div className="component-card__title-row">
          <div>
            <p className="component-card__eyebrow">{component.eyebrow}</p>
            <h2>{component.name}</h2>
          </div>
          <s-badge tone={component.access === "Free" ? "success" : "info"}>
            {component.access}
          </s-badge>
        </div>
        <p className="component-card__description">{component.description}</p>
        <dl className="component-card__facts">
          <div>
            <dt>Best for</dt>
            <dd>{guidance?.bestFor || component.content}</dd>
          </div>
          <div>
            <dt>Motion profile</dt>
            <dd>{component.performance}</dd>
          </div>
        </dl>
        {!supported && (
          <div className="component-card__notice" role="status">
            Choose a supported page to add this component.
          </div>
        )}
        {locked && (
          <div className="component-card__notice component-card__notice--locked" role="status">
            Upgrade to Pro to add this component to your theme.
          </div>
        )}
        <div className="component-card__actions">
          <s-button
            variant="secondary"
            command="--show"
            commandFor="component-preview-modal"
            onClick={() => onPreview(component.handle)}
          >
            Full preview
          </s-button>
          {locked ? <s-button variant="primary" href="/app/pricing">Upgrade to Pro</s-button> : (
            <fetcher.Form method="post" action="/app/onboarding">
              <input type="hidden" name="intent" value="open_editor" />
              <input type="hidden" name="layout" value={component.handle} />
              <input type="hidden" name="template" value={template} />
              <input type="hidden" name="themeId" value={themeId || ""} />
              <s-button variant="primary" type="submit" disabled={!supported || !apiKey || !themeId || fetcher.state !== "idle"}>Add to theme</s-button>
            </fetcher.Form>
          )}
        </div>
        {fetcher.data?.error && <p role="alert" className="component-card__notice">{fetcher.data.error}</p>}
        <ThemeEditorHandoff fetcher={fetcher} />
      </div>
    </article>
  );
}

export default function Index() {
  const { apiKey, shop, billing, billingConfig, isPro, onboarding, starterProducts = [] } = useLoaderData();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [template, setTemplate] = useState("index");
  const [themeInput, setThemeInput] = useState("");
  const [preview, setPreview] = useState(null);
  const themeId = getThemeId(themeInput);

  const visibleComponents = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    return components.filter((component) => {
      const matchesCategory = category === "All" || component.category === category;
      const matchesQuery =
        !normalizedQuery ||
        [
          component.name,
          component.description,
          component.category,
          component.content,
          componentGuidance[component.handle]?.bestFor,
        ]
          .join(" ")
          .toLowerCase()
          .includes(normalizedQuery);

      return matchesCategory && matchesQuery;
    });
  }, [category, query]);

  const selectedTemplate = templates.find((item) => item.value === template)?.label;

  const previewComponent = components.find((component) => component.handle === preview) || null;

  return (
    <s-page heading="Section library">
      <s-button slot="primary-action" href="/app/additional">
        Theme setup
      </s-button>
      <s-button slot="secondary-actions" href="/app/pricing">
        Pricing
      </s-button>

      <PreviewModal component={previewComponent} onAfterHide={() => setPreview(null)} />

      <div className="library-shell">
        {!onboarding?.editorOpenedAt && !onboarding?.dismissedAt && (
          <s-section heading="Show products on your homepage">
            <s-paragraph>The free carousel finds a collection automatically. Change the collection in Shopify, then save and check the mobile storefront.</s-paragraph>
            {starterProducts.length > 0 && <ul className="starter-products" aria-label="Products from your store">
              {starterProducts.map(product => <li key={product.id}>
                {product.featuredImage && <img src={product.featuredImage.url} alt="" width="64" height="64" />}
                <span>{product.title}</span>
              </li>)}
            </ul>}
            <AddMerchandising preset={merchandisingPresets[0]} isPro={isPro} primary />
          </s-section>
        )}
        {onboarding ? (
          <SetupGuide progress={onboarding} shop={shop} isPro={isPro} onPreview={setPreview} />
        ) : (
          <s-banner heading="Setup progress is temporarily unavailable" tone="warning">
            You can still preview layouts and add them to your theme. <s-link href="/app/additional">View setup instructions</s-link>.
          </s-banner>
        )}
        {billing.isDevStore ? (
          <s-banner heading="Development store" tone="info">
            All Pro components are unlocked while this store is on a Shopify development plan.
          </s-banner>
        ) : billing.hasActiveSubscription ? (
          <s-banner heading="Pro Plan active" tone="success">
            All motion sections are unlocked for this store.
          </s-banner>
        ) : billing.isTrialActive ? (
          <s-banner heading={`Pro trial: ${billing.trialDaysRemaining} days remaining`} tone="info">
            All Pro components are unlocked during your {billingConfig.trialDays}-day trial. <s-link href="/app/pricing">View pricing</s-link>
          </s-banner>
        ) : (
          <s-banner heading="Free Plan" tone="info">
            Free components remain available. <s-link href="/app/pricing">Upgrade to Pro</s-link> to unlock the complete library.
          </s-banner>
        )}

        <section className="library-hero" aria-labelledby="library-title">
          <div className="library-hero__content">
            <span className="library-hero__kicker">Interactive Shopify sections</span>
            <h1 id="library-title">Find the right movement for your storefront.</h1>
            <p>
              Compare each layout with real product imagery and working controls, then add your
              choice directly to the Shopify theme editor.
            </p>
          </div>
          <dl className="library-hero__summary" aria-label="Library highlights">
            <div>
              <dt>{components.length}</dt>
              <dd>Live layouts</dd>
            </div>
            <div>
              <dt>4</dt>
              <dd>Page types</dd>
            </div>
            <div>
              <dt>1 click</dt>
              <dd>To theme editor</dd>
            </div>
          </dl>
        </section>

        <section className="library-toolbar" aria-label="Component filters">
          <div className="library-toolbar__search">
            <s-search-field
              label="Search components"
              labelAccessibilityVisibility="exclusive"
              placeholder="Search by layout, style or use case"
              value={query}
              onInput={(event) => setQuery(event.currentTarget.value)}
            />
          </div>
          <div className="library-toolbar__template">
            <s-select
              label="Add to"
              value={template}
              onChange={(event) => {
                setTemplate(event.currentTarget.value);
              }}
            >
              {templates.map((item) => (
                <s-option key={item.value} value={item.value}>
                  {item.label}
                </s-option>
              ))}
            </s-select>
          </div>
          <div className="library-toolbar__theme">
            <s-text-field
              label="Theme editor link or ID"
              details="Leave blank for the published theme. For a draft theme, paste its editor link or theme ID."
              value={themeInput}
              error={themeId ? undefined : "Enter a Shopify theme editor link or a numeric theme ID."}
              onInput={(event) => setThemeInput(event.currentTarget.value)}
            />
          </div>
        </section>

        <s-section heading="Merchandise your store">
          <div className="merchandising-presets">
            {merchandisingPresets.map(preset => <article key={preset.name}>
              <h3>{preset.name}</h3><p>{preset.description}</p>
              <AddMerchandising preset={preset} themeId={themeId} isPro={isPro} />
            </article>)}
          </div>
          <s-paragraph><s-link href="/app/designs">Reuse a saved design</s-link></s-paragraph>
        </s-section>

        <div className="category-list" aria-label="Component categories">
          {categories.map((item) => (
            <button
              key={item}
              className={`category-chip ${category === item ? "is-active" : ""}`}
              type="button"
              aria-pressed={category === item}
              onClick={() => {
                setCategory(item);
              }}
            >
              {item}
            </button>
          ))}
        </div>

        <div className="library-results-heading">
          <div>
            <p className="library-results-heading__eyebrow">Choose a section</p>
            <h2>{category === "All" ? "All layouts" : category}</h2>
          </div>
          <span>
            {visibleComponents.length} {visibleComponents.length === 1 ? "layout" : "layouts"} · {selectedTemplate}
          </span>
        </div>

        {visibleComponents.length > 0 ? (
          <div className="component-grid">
            {visibleComponents.map((component) => (
              <ComponentCard
                key={component.handle}
                component={component}
                template={template}
                themeId={themeId}
                shop={shop}
                apiKey={apiKey}
                isPro={isPro}
                onPreview={setPreview}
              />
            ))}
          </div>
        ) : (
          <div className="library-empty">
            <span aria-hidden="true">✦</span>
            <h2>No layouts found</h2>
            <p>Try another search or category.</p>
            <s-button
              onClick={() => {
                setQuery("");
                setCategory("All");
              }}
            >
              Clear filters
            </s-button>
          </div>
        )}

        <aside className="editor-handoff">
          <div className="editor-handoff__icon" aria-hidden="true">↗</div>
          <div>
            <h2>Designed here. Finished in Shopify.</h2>
            <p>
              Add a component, then use the native editor to drag it into position, connect store
              content, tune the motion, preview every breakpoint and publish.
            </p>
          </div>
          <s-button href="/app/additional" variant="secondary">How it works</s-button>
        </aside>
      </div>
    </s-page>
  );
}

