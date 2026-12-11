/* eslint-disable react/prop-types */
import { useEffect, useState } from "react";
import { useFetcher } from "react-router";
import { components, templates } from "../utils/component-library";
import { createStorefrontLink, getThemeId } from "../utils/theme-editor";
import ThemeEditorHandoff from "./ThemeEditorHandoff";

function Fields({ intent, children = null }) {
  return <><input type="hidden" name="intent" value={intent} />{children}</>;
}

function contentInstructions(component) {
  if (component?.handle === "shoppable_video") return "Choose a video from Shopify Files and tag products. Preview playback and check the product links.";
  if (component?.handle === "image_reveal") return "Choose up to five products for the accordion. Use their product images or choose campaign images for each panel.";
  if (component?.handle === "shoppable_gallery") return "Select up to three products and sort them in the order you want. Each product supplies an image and a hotspot link. You can choose a campaign image for each position.";
  if (component?.handle === "testimonials") return "Replace the example quotes, names, and ratings with your own customer testimonials.";
  if (component?.handle === "carousel_slider") return "Automatic finds a collection for you. Use Selected collection to override it, Best sellers for a collection sorted by Best selling, or Related products on a product page.";
  if (component?.content.startsWith("Collection")) return "Choose an Online Store collection or keep the automatic product source. Check that the product images appear.";
  return "Select your images and add the headings, text, and links for this section. Check that the images appear in the editor preview.";
}

export default function SetupGuide({ progress: initialProgress, shop, isPro, onPreview }) {
  const fetcher = useFetcher();
  const returned = fetcher.data?.progress;
  const progress = returned && new Date(returned.updatedAt) > new Date(initialProgress.updatedAt) ? returned : initialProgress;
  const [layout, setLayout] = useState(progress.layout);
  const [template, setTemplate] = useState(progress.template);
  const [themeInput, setThemeInput] = useState(progress.themeId === "current" ? "" : progress.themeId);
  const [previewPath, setPreviewPath] = useState(progress.previewPath);
  const [review, setReview] = useState(false);
  const busy = fetcher.state !== "idle";
  const component = components.find((item) => item.handle === progress.layout);
  const changed = layout !== progress.layout || template !== progress.template || getThemeId(themeInput) !== progress.themeId;
  const count = [progress.chosenAt, progress.contentConfirmedAt, progress.savedAt, progress.completedAt].filter(Boolean).length;
  const storefrontUrl = createStorefrontLink({ shop, template: progress.template, themeId: progress.themeId, previewPath });
  const submit = (intent, values = {}) => fetcher.submit({ intent, ...values }, { method: "post", action: "/app/onboarding" });

  useEffect(() => {
    setLayout(progress.layout);
    setTemplate(progress.template);
    setThemeInput(progress.themeId === "current" ? "" : progress.themeId);
    setPreviewPath(progress.previewPath);
  }, [progress.layout, progress.template, progress.themeId, progress.previewPath]);

  return (
    <section className="setup-guide" aria-labelledby="setup-guide-title" aria-busy={busy}>
      <div className="setup-guide__header">
        <div>
          <p className="setup-guide__eyebrow">{progress.completedAt ? "Setup confirmed" : "Start here"}</p>
          <h2 id="setup-guide-title">{progress.completedAt ? "Your first section is ready" : "Set up your first slider"}</h2>
          <p>{progress.completedAt ? "You confirmed that you checked your section on the storefront. You can keep exploring the library below." : "Start with a free layout, connect your store content, and check the result. Your progress is saved for this store."}</p>
        </div>
        <div className="setup-guide__tools">
          {progress.dismissedAt ? (
            <button type="button" disabled={busy} onClick={() => submit("restore")}>Resume setup</button>
          ) : progress.completedAt ? (
            <button type="button" onClick={() => setReview(!review)} aria-expanded={review}>{review ? "Close checklist" : "Review checklist"}</button>
          ) : (
            <button type="button" disabled={busy} onClick={() => submit("dismiss")}>Do this later</button>
          )}
          <a href="/app/additional">Setup help</a>
        </div>
      </div>
      <div className="setup-guide__progress" aria-live="polite">
        <span>{count} of 4 steps complete</span>
        <progress value={count} max="4" aria-label="Setup progress" />
      </div>
      {fetcher.data?.error && <p className="setup-guide__error" role="alert">{fetcher.data.error}</p>}
      {!progress.dismissedAt && (!progress.completedAt || review) && (
        <ol className="setup-guide__steps">
          <li>
            <details open={!progress.chosenAt || changed}>
              <summary><span aria-hidden="true">{progress.chosenAt ? "✓" : "1"}</span>Choose a layout and page</summary>
              <div className="setup-guide__step-body">
                <p>Recommended: <strong>Carousel Slider</strong>. It works with your product collection and stays available on the Free plan.</p>
                <fetcher.Form method="post" action="/app/onboarding">
                  <Fields intent="choose" />
                  <fieldset disabled={busy}>
                    <div className="setup-guide__fields">
                      <label>Layout<select name="layout" value={layout} onChange={(event) => setLayout(event.target.value)}>
                        {components.map((item) => <option key={item.handle} value={item.handle} disabled={item.access === "Pro" && !isPro}>{item.name} · {item.access}{item.handle === "carousel_slider" ? " · Recommended" : ""}</option>)}
                      </select></label>
                      <label>Page type<select name="template" value={template} onChange={(event) => setTemplate(event.target.value)}>
                        {templates.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
                      </select></label>
                      <label className="setup-guide__wide">Draft theme editor link or ID (optional)
                        <input name="themeId" value={themeInput} onChange={(event) => setThemeInput(event.target.value)} aria-describedby="setup-theme-help" />
                      </label>
                    </div>
                    <p id="setup-theme-help">Leave blank to use your published theme. To work on a draft, copy its editor link from <a href={`https://${shop}/admin/themes`} target="_blank" rel="noreferrer">Online Store → Themes</a>. Changing these choices restarts the checklist for this section.</p>
                    <div className="setup-guide__actions">
                      <s-button type="submit" variant="primary" disabled={busy || !getThemeId(themeInput)}>Use this layout</s-button>
                      <s-button type="button" variant="secondary" onClick={() => onPreview(layout)}>Preview layout</s-button>
                    </div>
                  </fieldset>
                </fetcher.Form>
              </div>
            </details>
          </li>
          <li>
            <details open={Boolean(progress.chosenAt && !progress.contentConfirmedAt)}>
              <summary><span aria-hidden="true">{progress.contentConfirmedAt ? "✓" : "2"}</span>Connect your content in Shopify</summary>
              <div className="setup-guide__step-body">
                <p>Open the editor, then select <strong>{component?.name}</strong> inside the Apps section in the left sidebar. {contentInstructions(component)}</p>
                <p>Use an Online Store 2.0 theme. If Shopify cannot add the section, see <a href="/app/additional">theme compatibility and setup help</a>.</p>
                <fetcher.Form method="post" action="/app/onboarding">
                  <Fields intent="open_editor">
                    <input type="hidden" name="layout" value={progress.layout} />
                    <input type="hidden" name="template" value={progress.template} />
                    <input type="hidden" name="themeId" value={progress.themeId} />
                  </Fields>
                  <div className="setup-guide__actions">
                    <s-button type="submit" variant="primary" disabled={busy || !progress.chosenAt || changed}>Open theme editor</s-button>
                    <s-button type="button" variant="secondary" disabled={busy || !progress.editorOpenedAt || changed} onClick={() => submit("confirm_content")}>My content appears in the editor</s-button>
                  </div>
                </fetcher.Form>
                <ThemeEditorHandoff fetcher={fetcher} />
                <p>After editing, reopen Carousel Slider from Apps in Shopify Admin to continue this checklist. Opening the editor does not complete this step.</p>
              </div>
            </details>
          </li>
          <li>
            <details open={Boolean(progress.contentConfirmedAt && !progress.savedAt)}>
              <summary><span aria-hidden="true">{progress.savedAt ? "✓" : "3"}</span>Position the section and save</summary>
              <div className="setup-guide__step-body">
                <p>Drag the Apps section into place. Check the desktop and mobile previews, then click <strong>Save</strong> at the top of Shopify&apos;s editor.</p>
                <p><strong>Published theme:</strong> saving changes the live storefront. <strong>Draft theme:</strong> saving updates the draft only; publish it from Online Store → Themes when you are ready.</p>
                <s-button disabled={busy || !progress.contentConfirmedAt || changed} onClick={() => submit("confirm_saved")}>I saved the section in Shopify</s-button>
              </div>
            </details>
          </li>
          <li>
            <details open={Boolean(progress.savedAt && !progress.completedAt)}>
              <summary><span aria-hidden="true">{progress.completedAt ? "✓" : "4"}</span>Check it on your storefront</summary>
              <div className="setup-guide__step-body">
                {progress.template !== "index" && <label>Storefront page path
                  <input value={previewPath} onChange={(event) => setPreviewPath(event.target.value)} placeholder={{ product: "/products/your-product", collection: "/collections/your-collection", page: "/pages/your-page" }[progress.template]} />
                  <span>Use a page assigned to the template you edited. Enter the path starting with /.</span>
                </label>}
                {storefrontUrl && progress.savedAt && !changed ? (
                  <a className="setup-guide__preview-link" href={storefrontUrl} target="_blank" rel="noreferrer" onClick={() => { if (!busy) submit("open_preview", { previewPath }); }}>Open storefront {progress.themeId === "current" ? "in a new tab" : "draft preview"}</a>
                ) : <p>Save your section{progress.template !== "index" ? " and enter the matching storefront page path" : ""} to open the preview.</p>}
                <p>Check that your products or images load, try the arrows or product links, and check the layout on mobile. A draft preview lets you test before publishing.</p>
                <fetcher.Form method="post" action="/app/onboarding">
                  <Fields intent="confirm_setup" />
                  <label className="setup-guide__confirmation"><input type="checkbox" name="confirmed" value="yes" required disabled={busy || !progress.previewOpenedAt || changed} />I checked this section on my storefront or draft preview and it works.</label>
                  <s-button type="submit" variant="primary" disabled={busy || !progress.previewOpenedAt || changed}>Complete setup</s-button>
                </fetcher.Form>
              </div>
            </details>
          </li>
        </ol>
      )}
      {progress.firstStorefrontAt && <p className="setup-guide__observed">A section impression has also been recorded on your published storefront. This is separate from your setup confirmation.</p>}
    </section>
  );
}
