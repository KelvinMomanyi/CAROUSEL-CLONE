import { readFile } from 'node:fs/promises';
const themes = JSON.parse(await readFile(new URL('./theme-baselines.json', import.meta.url), 'utf8'));
for (const theme of themes.filter(theme => ['Dawn','Tinker'].includes(theme.name))) {
  const file = theme.files.find(file => file.filename === 'templates/index.json');
  const index = JSON.parse(file.content.replace(/^\s*\/\*[\s\S]*?\*\//, ''));
  const group = index.sections.carousel_audit_20261129;
  if (!group) continue;
  console.log(JSON.stringify({ theme: theme.name, id: theme.id, blocks: Object.entries(group.blocks).map(([id, block]) => ({ id, handle: block.type.split('/').at(-2), settings: block.settings })) }));
}
