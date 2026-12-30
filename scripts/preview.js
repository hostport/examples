import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { build } from 'esbuild';

await mkdir('preview', { recursive: true });
const read = (file) => readFile('public/' + file, 'utf8');
const mark = 'data:image/png;base64,' + (await readFile('public/hostport-mark.png')).toString('base64');
for (const app of ['quote', 'charge', 'returns']) {
  const bundle = await build({
    entryPoints: ['public/' + app + '/app.js'],
    write: false,
    bundle: true,
    format: 'iife',
    target: 'es2022',
  });
  const icon =
    app === 'returns'
      ? 'data:image/svg+xml;base64,' + Buffer.from(await read('returns/shell.svg')).toString('base64')
      : '';
  const js = bundle.outputFiles[0].text
    .replace('../hostport-mark.png', mark)
    .replace('shell.svg', icon)
    .replaceAll('</script>', '<\\/script>');
  const styles = (await read('common.css')) + (await read(app + '/style.css'));
  const html = (await read(app + '/index.html'))
    .replace('<html lang="en">', '<html lang="en" data-preview>')
    .replace(/  <link rel="stylesheet".*?\n/g, '')
    .replace('../hostport-mark.png', mark)
    .replace(/<script.*?<\/script>/, () => '<style>' + styles + '</style>')
    .replace('</body>', () => '<script>' + js + '</script></body>');
  await writeFile('preview/' + app + '.html', html);
}
const home = (await read('index.html'))
  .replace('<link rel="stylesheet" href="common.css">', '<style>' + (await read('common.css')) + '</style>')
  .replaceAll('hostport-mark.png', mark)
  .replace(
    '<h1>Try the apps</h1>',
    '<h1>Try the apps</h1><p>Offline preview · Sample prices and orders stored in this tab.</p>'
  )
  .replace(/href="(quote|charge|returns)\//g, 'href="$1.html');
await writeFile('preview/index.html', home);
