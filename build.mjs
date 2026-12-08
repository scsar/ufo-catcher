import * as esbuild from 'esbuild';
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { watch } from 'node:fs';

const dev = process.argv.includes('--dev');
const out = dev ? '.dev' : 'dist';
await mkdir(out, { recursive: true });

const html = async () => {
  if (!dev) return cp('src/index.html', `${out}/index.html`);
  const reload = "<script>new EventSource('/esbuild').addEventListener('change',()=>location.reload())</script>";
  await writeFile(`${out}/index.html`, (await readFile('src/index.html', 'utf8')).replace('</body>', reload + '</body>'));
};
await html();

const options = {
  entryPoints: ['src/main.js'],
  bundle: true,
  loader: { '.glb': 'binary', '.webp': 'dataurl' },
  format: 'iife',
  charset: 'utf8',
  outfile: `${out}/app.js`,
  minify: !dev,
  sourcemap: dev,
};
if (dev) {
  const ctx = await esbuild.context(options);
  await ctx.watch();
  watch('src/index.html', () => html().catch(() => {}));
  await ctx.serve({ servedir: out, host: '127.0.0.1', port: 5173 });
  console.log('http://localhost:5173  (끄기: Ctrl+C)');
} else {
  await esbuild.build(options);
  console.log('dist/ 생성 완료');
}
