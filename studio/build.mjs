import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { policies } from './policies.mjs';

await mkdir('dist/server', { recursive: true });
const page = (await readFile('index.html', 'utf8'))
  .replace('/* motion */', await readFile('motion.css','utf8'))
  .replace('/* motion-js */', await readFile('motion.js','utf8'));
const worker = await readFile('worker.mjs', 'utf8');
const demo = await readFile('demo.html', 'utf8');
const logoBytes = await readFile('brand-mark.png');
const willowBytes = await readFile('willow.webp');
const roadBytes = await readFile('road.webp');
const mealsBytes = await readFile('meals.webp');
const studioBytes = await readFile('studio.webp');
const fonts = Object.fromEntries(await Promise.all(['display','body','body-bold'].map(async name => [name, (await readFile(name + '.woff')).toString('base64')])));
const policyPages = Object.fromEntries(Object.entries(policies).map(([path, policy]) => {
  const html = page
    .replace(/<meta name="description"[^>]*>/, '')
    .replace(/<title>.*?<\/title>/, `<title>${policy.title} | Arvista Web Studio</title>`)
    .replaceAll('href="#', 'href="/#')
    .replace(/<main>[\s\S]*?<\/main>/, `<main class="section policy"><h1>${policy.title}</h1>${policy.body}</main>`)
    .replace(/<script>[\s\S]*?<\/script>/, '');
  return [path, html];
}));
policyPages['/demo'] = page
  .replace(/<meta name="description"[^>]*>/, '<meta name="robots" content="noindex">')
  .replace(/<title>.*?<\/title>/, '<title>Interactive quote demo | Arvista Web Studio</title>')
  .replaceAll('href="#package"', 'href="/#package"')
  .replaceAll('href="#contact"', 'href="/#contact"')
  .replace(/<script>[\s\S]*?<\/script>/, '')
  .replace(/<main>[\s\S]*?<\/main>/, () => demo);
const source = worker.replace("import { page, policyPages, logo, willow, studio, meals, road, fonts } from './page.mjs';\n", '');
await writeFile('dist/server/index.js', `const page = ${JSON.stringify(page)};\nconst policyPages = ${JSON.stringify(policyPages)};\nconst logo = Uint8Array.from(atob('${logoBytes.toString('base64')}'), char => char.charCodeAt(0));\nconst willow = Uint8Array.from(atob('${willowBytes.toString('base64')}'), char => char.charCodeAt(0));\nconst road = Uint8Array.from(atob('${roadBytes.toString('base64')}'), char => char.charCodeAt(0));\nconst meals = Uint8Array.from(atob('${mealsBytes.toString('base64')}'), char => char.charCodeAt(0));\nconst studio = Uint8Array.from(atob('${studioBytes.toString('base64')}'), char => char.charCodeAt(0));\nconst fonts = Object.fromEntries(Object.entries(${JSON.stringify(fonts)}).map(([key,value]) => [key, Uint8Array.from(atob(value), char => char.charCodeAt(0))]));\n${source}`);
await writeFile('dist/server/package.json', '{"type":"module"}\n');

if (process.argv.includes('--vercel')) {
  await mkdir('public/brand', { recursive: true });
  await writeFile('public/index.html', page);
  for (const [path, html] of Object.entries(policyPages)) {
    await writeFile('public' + path + '.html', html);
  }
  await writeFile('public/brand/mark.png', logoBytes);
  await writeFile('public/brand/willow.webp', willowBytes);
  await writeFile('public/brand/road.webp', roadBytes);
  await writeFile('public/brand/meals.webp', mealsBytes);
  await writeFile('public/brand/studio.webp', studioBytes);
  for (const [name, data] of Object.entries(fonts)) {
    await writeFile('public/brand/' + name + '.woff', Buffer.from(data, 'base64'));
  }
}
