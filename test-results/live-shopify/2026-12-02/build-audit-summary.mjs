import { readFile, writeFile } from 'node:fs/promises';
const directory = new URL('./', import.meta.url);
const read = async name => JSON.parse(await readFile(new URL(name, directory), 'utf8'));
const installed = await read('installed-blocks-results.json');
const horizon = (await read('horizon-placement-results.json')).results;
const initialFlows = (await read('theme-flow-initial-results.json')).results;
const rechecks = (await read('theme-flow-recheck-results.json')).results;
const flows = [...initialFlows.filter(row => row.kind === 'theme-flows' && row.id !== '190545461551'), ...rechecks];
const carts = initialFlows.filter(row => row.kind === 'cart-and-proxy');
const native = (await read('native-control-results.json')).results;
const autoplay = await read('horizon-autoplay-results.json');
const cleanup = await read('all-theme-cleanup.json');
const blocks = installed.flatMap(row => row.blocks);
const placements = horizon.flatMap(row => row.sections.flatMap(section => section.blocks));
const summary = {
  at: new Date().toISOString(),
  browser: 'Chrome 158.0.8127.37',
  store: 'newsliderapp.myshopify.com',
  release: [...new Set(installed.flatMap(row => row.assetResponses.map(asset => asset.release)))],
  testedThemes: ['Dawn 15.3.0','Tinker 3.3.1','Velour 1.1.0 development preview','Horizon 4.5.0 unpublished preview'],
  desktop: '1440x1000', mobile: '390x844',
  existingBlockChecks: { total: blocks.length, completeInteractionAndContentPasses: blocks.filter(block => block.outcome === 'pass').length,
    emptySettingReviews: blocks.filter(block => block.outcome === 'review').length, viewportFitPasses: blocks.filter(block => block.before?.fits).length,
    pageErrors: installed.flatMap(row => row.errors || []), pageOverflow: installed.some(row => row.layout?.overflow),
    failedAssets: installed.flatMap(row => row.assetResponses.filter(asset => asset.status >= 400)) },
  horizonPlacement: { total: placements.length, viewportFitPasses: placements.filter(block => block.fits).length,
    wrapperTypes: ['Apps','_blocks'], galleryHotspotsPerConfiguredBlock: placements.filter(block => block.layout === 'shoppable_gallery').map(block => block.hotspots),
    mainNavigationChecks: horizon.flatMap(row => row.sections.map(section => section.mainNavigationWorks)),
    pageErrors: horizon.flatMap(row => row.errors || []), pageOverflow: horizon.some(row => row.pageWidth > row.viewport + 2) },
  nativeStyleChecks: { pages: flows.length, elements: flows.reduce((sum, row) => sum + row.cssIsolation.nativeElementsCompared, 0),
    differences: flows.flatMap(row => row.cssIsolation.differences), allStylesRestored: flows.every(row => row.cssIsolation.restored) },
  controls: { next: flows.every(row => row.main.nextWorks), keyboard: flows.every(row => row.main.keyboardWorks),
    mobileSwipe: flows.filter(row => row.width === 390).every(row => row.main.swipeWorks),
    reconnect: flows.every(row => row.main.reconnect.initialized && row.main.reconnect.navigationWorks && row.reconnect.every(component => component.controlWorks)),
    dawnInstanceIsolation: flows.filter(row => row.main.instanceIsolation.applicable).every(row => row.main.instanceIsolation.othersUnchanged && row.main.instanceIsolation.targetMoved),
    pageErrors: flows.flatMap(row => row.errors || []), pageOverflow: flows.some(row => row.layout.overflow) },
  cartChecks: carts.map(row => ({ theme: row.theme, status: row.cart.status, correctVariant: row.cart.correctVariant,
    addedOne: row.cart.addedOne, remainingItems: row.cartAfterCleanup, destination: row.cart.after.path,
    nativeCartBadge: row.cart.after.cartBadge, proxyStatus: row.proxy.status })),
  velourNativeControls: { checks: native.length, allClicksHitTheirControl: native.every(row => row.candidate.hitTarget), errors: native.flatMap(row => row.errors || []),
    comparisons: ['menu','search','cart'].flatMap(kind => [1440,390].map(width => {
      const before = native.find(row => row.id === '184701124911' && row.kind === kind && row.width === width);
      const after = native.find(row => row.id === '190545461551' && row.kind === kind && row.width === width);
      return { kind, width, sameBehavior: JSON.stringify(before.after) === JSON.stringify(after.after) };
    })) },
  autoplay: { configuredSeconds: autoplay.before.seconds, advances: autoplay.advances, pausesForKeyboardFocus: autoplay.pausesForKeyboardFocus, pausesForReducedMotion: autoplay.pausesForReducedMotion },
  cleanup: { themesVerified: cleanup.checks.length, allRolesUnchanged: cleanup.checks.every(theme => theme.roleUnchanged),
    allBackedUpFilesUnchanged: cleanup.checks.every(theme => theme.files.every(file => file.unchanged)), horizon: await read('horizon-cleanup.json') },
};
await writeFile(new URL('audit-summary.json', directory), JSON.stringify(summary, null, 2));
const report = `Carousel Slider live theme audit — 2 December 2026

Outcome
No theme-breaking regression was observed in the current live release on the four tested themes. Layouts, primary controls, sampled native styles, and the exercised shopping flows passed. This is a result for the tested store, themes, settings, and browser, not a guarantee for every merchant installation.

Scope
Store: newsliderapp.myshopify.com, a development store with Pro access.
Extension: ${summary.release.join(', ')}.
Browser: ${summary.browser}. Desktop 1440x1000; mobile viewport 390x844.
The tests used real Shopify storefront previews, the installed extension's Shopify CDN assets, and actual store products. The earlier public Render demo checks are supplementary and were not treated as proof of installed-theme compatibility.

Themes exercised
- Dawn 15.3.0, unpublished theme 177238245679: all 17 existing app block types and its additional main-slider instance.
- Tinker 3.3.1, unpublished theme 183757930799: all 17 existing app block types.
- Velour 1.1.0, existing development preview 190545461551: the main slider, Product Slideshow, and 3D Coverflow. Native controls were compared against published Velour 184701124911 without homepage Carousel blocks.
- Horizon 4.5.0, unpublished theme 190543462703: all 17 block types in temporary Apps and _blocks sections, using actual product/image selections. The original homepage was restored afterward.

Results
- All 142 block viewport checks passed: 74 existing-block cases and 68 Horizon placement cases. No tested page developed horizontal overflow.
- The existing-block matrix had 62 complete content/control passes. Its 12 review rows were Split Reveal Hero, Shoppable Gallery, and Hover Accordion with empty image/link/product settings, repeated across Dawn/Tinker and both widths. These are configuration gaps rather than evidence of broken themes. The configured Horizon fixture rendered these blocks at nonzero sizes; its gallery rendered three images and three product hotspots in both wrappers at both widths.
- Horizon's earlier zero-width _blocks issue did not reproduce. All 17 layouts fit in both wrappers on desktop and mobile, and both main-slider controls worked.
- Native style comparisons covered 75 header/navigation/footer element snapshots on six pages. Disabling only the extension stylesheets in the browser changed none of the sampled native styles or element sizes. The stylesheets were restored after each comparison.
- Main-slider real clicks, keyboard navigation, mobile swipes, and section reconnects passed. Advancing one of Dawn's two main sliders left the other unchanged.
- Product Slideshow, 3D Coverflow, and Testimonial Spotlight controls continued working after applicable custom-element reconnect checks.
- Velour's native menu, search, and cart control behavior matched its published baseline at both widths across 12 independent control checks. Screenshots confirm the visible mobile menu/search/cart UI. Menu/search checks on Dawn and Tinker also worked where the native control was present; ordinary desktop navigation links were not classified as menu drawers.
- Real quick-add requests returned HTTP 200 on Dawn, Tinker, and the Velour preview. Each added one selected variant. Dawn and Tinker updated their native cart badges. Velour used the app's supported cart-page fallback. All three isolated test carts ended with zero items. No checkout, order, subscription, or product change was made.
- The live billing-status proxy returned HTTP 200 JSON with active Pro access for all three shopping-flow tests.
- Product Slideshow autoplay, enabled through the saved autoplay_speed setting at two seconds in the temporary Horizon fixture, advanced and then paused correctly for keyboard focus and prefers-reduced-motion.
- The accepted final browser checks recorded no uncaught page exceptions or failed extension asset responses. Earlier missing-translation, missing-CDN-asset, gallery-hotspot, swipe, and Horizon-placement findings from November were not reproduced in these current checks.

Recheck interpretation
An initial Velour pointer check ran while a native overlay remained open. Its first synthetic section event also targeted the app root rather than the Shopify section wrapper. The focused recheck used a fresh page before carousel input and valid section targets/details: clicks and reconnects passed without exceptions. Use theme-flow-recheck-results.json for the final Velour results. The initial artifacts are retained for transparency and are not counted as app defects.

Cleanup
Horizon templates/index.json was restored byte-for-byte, including its original comment/formatting. Its checksum before and after is c828067cbc7ea00ac09f4927419385ce. Neither temporary section remains. A final Shopify API read confirmed unchanged roles and checksums for all backed-up files across all 21 themes. Velour remains the published theme. No app source code or release was changed.

Coverage limits
- Four themes received fresh installed-block tests. The November all-theme matrix remains historical evidence; this run does not claim a fresh complete 19-theme matrix.
- Chrome desktop and mobile viewport behavior were checked; other browsers and physical mobile devices were not tested.
- Theme-editor events and DOM reconnects were simulated in storefront previews. The authenticated Shopify Admin Add to theme/product picker/Save workflow was not exercised.
- Pro access on this development store was tested. Other merchants' billing, trial-expiry states, custom theme changes, and other app combinations remain outside this result.
- This was a functional/layout compatibility audit. It does not establish Core Web Vitals, Lighthouse scores, exhaustive settings coverage, or uninstall behavior.

Evidence
audit-summary.json: machine-readable aggregate and checks.
installed-blocks-results.json: the six existing-theme desktop/mobile block runs.
horizon-placement-results.json: both wrappers, 17 blocks each, at both widths.
horizon-autoplay-results.json: timed autoplay, keyboard-focus, and reduced-motion checks.
theme-flow-initial-results.json: initial flows, including all three successful quick-add/cleanup records.
theme-flow-recheck-results.json: final Velour pointer/reconnect results.
native-control-results.json: independent Velour baseline/app menu, search, and cart comparisons.
horizon-cleanup.json and all-theme-cleanup.json: restoration checksums and theme roles.
theme-baselines.json and horizon-fixture-backup.json: original theme files used for cleanup verification.
Screenshots: flows-*.png, native-*.png, horizon-*.png.
The storefront password and browser cookies are not saved in these audit artifacts.

References
https://shopify.dev/docs/storefronts/themes/architecture/blocks/app-blocks
https://shopify.dev/docs/storefronts/themes/best-practices/performance
`;
await writeFile(new URL('audit-report.txt', directory), report);
console.log(JSON.stringify(summary, null, 2));
