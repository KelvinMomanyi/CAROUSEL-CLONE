import { readFile, writeFile } from 'node:fs/promises';

const directory = new URL('./', import.meta.url);
let source = await readFile(new URL('../all-themes/check-all-live-blocks.mjs', directory), 'utf8');
source = source.replace("const password = process.env.CAROUSEL_STOREFRONT_PASSWORD;\nif (!password) throw new Error('Set CAROUSEL_STOREFRONT_PASSWORD.');", "const password = await readAuditPassword();");
source = source.replace("const origin =", "import { readAuditPassword } from './audit-browser.mjs';\n\nconst origin =");
source = source.replace('./expanded-audit-original-templates.json', './theme-baselines.json');
source = source.replace("const selectedThemes = process.env.CAROUSEL_THEME_IDS?.split(',');", "const selectedThemes = process.env.CAROUSEL_THEME_IDS?.split(',') || ['177238245679', '183757930799', '184701124911'];");
source = source.replace("id: theme.id,\n  previewId:", "id: theme.id.split('/').at(-1),\n  previewId:");
source = source.replace("theme.role === 'MAIN' ? dev.id : theme.id", "(theme.role === 'MAIN' ? dev.id : theme.id).split('/').at(-1)");
source = source.replace("selectedThemes.includes(theme.id)", "selectedThemes.includes(theme.id.split('/').at(-1))");
source = source.replace("theme.files[0].filename.endsWith('.liquid')", "theme.files.some(file => file.filename === 'templates/index.liquid')");
source = source.replace("return { theme, width, blocks };", "return { theme, width, blocks: theme.name === 'velour' ? blocks.filter(handle => ['slider', 'product-slideshow', 'product_coverflow'].includes(handle)) : blocks };");
source = source.replace("const output = process.env.CAROUSEL_REPORT_SUFFIX || 'expanded-live';", "const output = process.env.CAROUSEL_REPORT_SUFFIX || 'installed-blocks';");
const selectorStart = source.indexOf('function blockSelector(handle) {');
const selectorEnd = source.indexOf('\nasync function preparePage', selectorStart);
source = source.slice(0, selectorStart) + `function blockSelector(handle) {
  const order = ['slider','slide9','animated_hero','infinite_marquee','testimonials','product-slideshow','product_coverflow','slide2','slide4','slide5','slide7','slide8','slide11','slide12','product_story','shoppable_gallery','image_reveal'];
  const suite = {slider:'main','product-slideshow':'slideshow',product_coverflow:'3d'}[handle];
  return '[data-carousel-root][data-carousel-block-id$="audit_' + order.indexOf(handle) + '"]' +
    (suite ? ',[data-carousel-root][data-carousel-block-id$="carousel_suite_' + suite + '"]' : '');
}
` + source.slice(selectorEnd);
source = source.replace("/carousel/.test(url.pathname)", "/carousel|slide-extension/.test(url.pathname)");
source = source.replace("Boolean(document.querySelector('[data-carousel-block-id*=\"audit_\"]'))", "Boolean(document.querySelector('[data-carousel-root]'))");
source = source.replace("error.message.slice(0, 300)", "(error.stack || error.message).slice(0, 900)");
source = source.replace("for (const handle of blocks) result.blocks.push(await runBlock(page, width, handle, result.assetResponses));", `for (const handle of blocks) result.blocks.push(await runBlock(page, width, handle, result.assetResponses));
      result.layout = await page.evaluate(() => ({ viewport: innerWidth, pageWidth: document.documentElement.scrollWidth,
        overflow: document.documentElement.scrollWidth > innerWidth + 2,
        headerVisible: Boolean(document.querySelector('header')?.getBoundingClientRect().height),
        footerVisible: Boolean(document.querySelector('footer')?.getBoundingClientRect().height),
        gallery: [...document.querySelectorAll('[data-carousel-layout="shoppable_gallery"]')].map(root => ({images: root.querySelectorAll('img').length, hotspots: root.querySelectorAll('.ms-hotspot').length})),
      }));`);
await writeFile(new URL('audit-installed-blocks.mjs', directory), source);
console.log('Prepared installed-block browser audit; no storefront files were changed.');
