# Carousel Slider live audit

December 10, 2026. Tested the live Render preview library and the Shopify-hosted extension on `newsliderapp.myshopify.com`. The installed tests used a dedicated alternate homepage on unpublished Dawn, with real products and media. Chrome ran at 1,440 px and 390 px.

All 36 Render preview checks passed. Every installed layout passed its primary interaction on both widths, including a focused mobile recheck for Product Slideshow. No extension asset failed on Dawn and neither viewport had horizontal overflow.

| Layout | Verified on installed Dawn |
| --- | --- |
| Carousel Slider | Next arrow on desktop and mobile. Horizontal swipe advanced the slide on mobile. |
| Product Slideshow | Next arrow and two-second autoplay. Mobile quick-add added the selected variant. |
| 3D Product Coverflow / Helix Spiral | Desktop keyboard navigation and mobile swipe rotated the spiral. |
| Carousel: Aerphone | Next control advanced the slide. |
| Carousel Swift Layout | Next control changed the active product. |
| Carousel: Orbit Ring | Selecting a ring item opened its product detail panel. |
| Carousel Elegance | Next control changed the active product. |
| Carousel Vanish | Next control changed the front slide. |
| Carousel: Coverflow | Next control changed the first product in the track. |
| Carousel: Card Stack | Next control advanced the active card. |
| Carousel: Modern | Next control advanced the product slide. |
| Split Reveal Hero | Campaign image loaded and a pointer click or tap reached the product link. |
| Infinite Product Marquee | Product links appeared and the track animated with motion enabled. |
| Horizontal Product Story | Desktop keyboard navigation and mobile swiping changed the active card. |
| Shoppable Gallery | Three configured hotspots rendered and a click or tap reached a product link. |
| Shoppable Video | Shopify-hosted video played and the tag reached its product card. Mobile quick-add added the selected variant. |
| Testimonial Spotlight | Selecting a dot changed the active testimonial. |
| Hover Accordion | Selecting a panel changed the expanded panel. |

One initial Product Slideshow tap did not advance within the audit’s observation window. On a fresh mobile page, all three consecutive trusted taps advanced the active index. Autoplay advanced on both widths.

Shopify returned HTTP 200 for quick-add from Product Slideshow and Shoppable Video. Each added the selected variant and increased the cart by one. Both isolated test carts were cleared. Automatic, merchant-selected, and Best Sellers each displayed four products. The Related Products placement loaded four recommendations.

Installed behavior was checked on Dawn. Coverage was limited to Chrome, the tested viewport sizes and settings, and the storefront. The signed-in Add to theme and Save steps, other themes, other browsers, and page-speed scores were outside this run.

[Installed audit page](https://newsliderapp.myshopify.com/?preview_theme_id=177238245679&view=carousel-audit) · [Render results](render-preview-results.json) · [Installed results](installed-dawn-results.json) · [Mobile recheck and cart results](focused-mobile-results.json)
