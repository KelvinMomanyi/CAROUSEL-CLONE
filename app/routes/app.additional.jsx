import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";

export const loader = async ({ request }) => {
  await authenticate.admin(request);
  return null;
};

export default function ThemeSetupPage() {
  return (
    <s-page heading="Theme setup">
      <s-button slot="primary-action" href="/app">Browse components</s-button>

      <s-section heading="From library to live store">
        <s-stack direction="block" gap="base">
          <s-paragraph>
            Motion Sections uses Shopify theme app extensions. Your components stay native to the
            theme editor, so you keep Shopify&apos;s storefront preview, responsive controls, draft
            changes and publishing workflow.
          </s-paragraph>
          <s-grid gridTemplateColumns="repeat(auto-fit, minmax(180px, 1fr))" gap="base">
            <s-box padding="base" border="base" borderRadius="base">
              <s-stack direction="block" gap="small-200">
                <s-badge tone="info">Step 1</s-badge>
                <s-heading>Choose a component</s-heading>
                <s-paragraph>Browse the library and preview a motion style.</s-paragraph>
              </s-stack>
            </s-box>
            <s-box padding="base" border="base" borderRadius="base">
              <s-stack direction="block" gap="small-200">
                <s-badge tone="info">Step 2</s-badge>
              <s-heading>Connect your content</s-heading>
                <s-paragraph>Open the section in the editor sidebar. Select your collection, products, or images and check that they appear.</s-paragraph>
              </s-stack>
            </s-box>
            <s-box padding="base" border="base" borderRadius="base">
              <s-stack direction="block" gap="small-200">
                <s-badge tone="info">Step 3</s-badge>
                <s-heading>Position and save</s-heading>
                <s-paragraph>Drag the section into place, check the mobile preview, and click Save in Shopify.</s-paragraph>
              </s-stack>
            </s-box>
            <s-box padding="base" border="base" borderRadius="base">
              <s-stack direction="block" gap="small-200">
                <s-badge tone="success">Step 4</s-badge>
                <s-heading>Check your storefront</s-heading>
                <s-paragraph>Open the storefront or draft preview. Test the images, navigation, and product links, then return to the app to confirm setup.</s-paragraph>
              </s-stack>
            </s-box>
          </s-grid>
        </s-stack>
      </s-section>

      <s-section heading="If your section is empty">
        <s-unordered-list>
          <s-list-item>For a product slider, choose All products or select a collection with products available to the Online Store sales channel.</s-list-item>
          <s-list-item>For Shoppable Gallery, choose a product in each of its three product fields. For image sections, select the required images.</s-list-item>
          <s-list-item>For product, collection, and custom pages, check that the storefront page uses the template you edited.</s-list-item>
          <s-list-item>For a Pro section, check your trial or subscription status on the Pricing page. You can start with the free Carousel Slider.</s-list-item>
        </s-unordered-list>
      </s-section>

      <s-section heading="What you edit in Shopify">
        <s-unordered-list>
          <s-list-item>Products, collections, images, headings and links</s-list-item>
          <s-list-item>Colours, spacing, alignment and mobile layout</s-list-item>
          <s-list-item>Animation preset, speed, direction and intensity</s-list-item>
          <s-list-item>Section order and page-template placement</s-list-item>
        </s-unordered-list>
      </s-section>

      <s-section heading="Theme compatibility">
        <s-banner tone="info" heading="Online Store 2.0 required">
          Add a carousel to a JSON page template through Shopify&apos;s Apps section. For a vintage
          theme such as Debut, add the block to an Online Store 2.0 draft theme, preview it, and
          publish the draft when it&apos;s ready.
        </s-banner>
      </s-section>

      <s-section slot="aside" heading="Good to know">
        <s-paragraph>
          Clicking Add to theme prepares the block in the editor. Saving a published theme changes
          your live storefront. Saving a draft changes the draft only; publish it from Online Store
          → Themes when you are ready. The checklist on the library page saves your setup progress.
        </s-paragraph>
      </s-section>
    </s-page>
  );
}

export const headers = (headersArgs) => boundary.headers(headersArgs);
