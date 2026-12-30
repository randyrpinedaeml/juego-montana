// Empaqueta todo en un solo HTML que se abre con doble clic y funciona sin internet.
import { build, context } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';
const servir = process.argv.includes('--servir');
const opciones = { entryPoints: ['src/main.js'], outfile: 'app.js', bundle: true, minify: !servir, format: 'iife', write: false, loader: { '.jpg': 'dataurl' }, target: 'es2022', logLevel: 'warning' };
const armar = async (js) => {
  const html = await readFile('src/pagina.html', 'utf8');
  await writeFile('estacion-05.html', html.replace('/*CODIGO*/', () => js.replaceAll('</script', '<\\/script')));
  console.log(`estacion-05.html · ${(js.length / 1024).toFixed(0)} KB`);
};
const plugin = { name: 'html', setup(b) { b.onEnd((r) => r.outputFiles?.length && armar(r.outputFiles[0].text)); } };
if (servir) {
  const c = await context({ ...opciones, plugins: [plugin] });
  await c.watch();
  const { port } = await c.serve({ servedir: '.', port: 5205 });
  console.log(`http://localhost:${port}/estacion-05.html`);
} else await build({ ...opciones, plugins: [plugin] });
