import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const extension = fileURLToPath(new URL('../extensions/carousel-sliders/', import.meta.url));
const files = readdirSync(extension, { recursive: true });
const locales = join(extension, 'locales');
const localeFiles = readdirSync(locales).filter(file => file.endsWith('.json'));

test('the carousel theme extension fits the Shopify Liquid size limit', () => {
  const bytes = files
    .filter(file => file.endsWith('.liquid'))
    .reduce((sum, file) => sum + statSync(join(extension, file)).size, 0);

  assert.ok(bytes <= 100_000, `Theme app extension contains ${bytes} bytes of Liquid (limit 100 KB).`);
});

function translations(messages, prefix = '') {
  return Object.entries(messages).flatMap(([key, value]) => {
    const path = `${prefix}${key}`;
    return typeof value === 'string' ? [[path, value]] : translations(value, `${path}.`);
  });
}

function readLocale(file) {
  return new Map(translations(JSON.parse(readFileSync(join(locales, file), 'utf8'))));
}

test('the carousel locale files fit Shopify extension limits', () => {
  assert.ok(localeFiles.length <= 100, `Extension contains ${localeFiles.length} locale files (limit 100).`);
  for (const file of localeFiles) {
    const bytes = statSync(join(locales, file)).size;
    assert.ok(bytes <= 15_000, `${file} contains ${bytes} bytes (limit 15 KB).`);
    if (file.endsWith('.schema.json')) {
      const keys = readLocale(file).size;
      assert.ok(keys <= 250, `${file} contains ${keys} schema translations (limit 250).`);
    }
  }
});

test('storefront and editor locales have complete keys and preserve placeholders', () => {
  assert.ok(localeFiles.length > 2, 'The extension needs a non-English locale pair.');
  const expected = {
    storefront: readLocale('en.default.json'),
    schema: readLocale('en.default.schema.json'),
  };
  const placeholders = value => (value.match(/{{\s*\w+\s*}}|__[A-Z_]+__/g) || []).sort();
  for (const file of localeFiles) {
    if (file.startsWith('en.default.')) continue;
    const isSchema = file.endsWith('.schema.json');
    const matchingFile = isSchema ? file.replace('.schema.json', '.json') : file.replace('.json', '.schema.json');
    assert.ok(localeFiles.includes(matchingFile), `${file} needs a matching storefront or theme editor file.`);
    const source = expected[isSchema ? 'schema' : 'storefront'];
    const localized = readLocale(file);
    assert.deepEqual([...localized.keys()].sort(), [...source.keys()].sort(), file);
    for (const [key, template] of source) {
      const translation = localized.get(key);
      assert.ok(translation.trim(), `${file}: ${key} is empty.`);
      assert.doesNotMatch(translation, /\uFFFD/u, `${file}: ${key} contains a damaged Unicode character.`);
      assert.deepEqual(placeholders(translation), placeholders(template), `${file}: ${key} lost a placeholder.`);
    }
  }
});

test('merchant-facing block schema labels use the default schema locale', () => {
  const source = readLocale('en.default.schema.json');
  const blocks = join(extension, 'blocks');
  for (const file of readdirSync(blocks).filter(file => file.endsWith('.liquid'))) {
    const liquid = readFileSync(join(blocks, file), 'utf8');
    const schema = JSON.parse(liquid.match(/{%\s*schema\s*%}([\s\S]*?){%\s*endschema\s*%}/)[1]);
    const labels = [schema.name, ...schema.settings.flatMap(setting => [
      setting.label, setting.info, setting.content, ...(setting.options || []).map(option => option.label),
    ])];
    for (const label of labels) {
      if (typeof label !== 'string' || !/\p{L}/u.test(label)) continue;
      assert.ok(label.startsWith('t:') && source.has(label.slice(2)), `${file}: ${label} needs a schema translation.`);
    }
  }
});
