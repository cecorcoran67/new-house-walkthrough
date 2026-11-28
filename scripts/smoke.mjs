// Serves the production build and fails if the page or its module script does not load.
import { preview } from 'vite';

const server = await preview({
  preview: { host: '127.0.0.1', port: 4173, strictPort: false },
});

try {
  const base = server.resolvedUrls?.local?.[0];
  if (!base) throw new Error('preview did not report a local URL');
  const page = await fetch(base);
  const html = await page.text();
  if (!page.ok) throw new Error(`index returned ${page.status}`);
  const src = html.match(/<script[^>]*type="module"[^>]*src="([^"]+)"/)?.[1];
  if (!src) throw new Error('index.html has no module script');
  const asset = await fetch(new URL(src, base));
  if (!asset.ok) throw new Error(`${src} returned ${asset.status}`);
  const js = await asset.text();
  if (js.length < 1000) throw new Error(`bundle looks empty (${js.length} bytes)`);
  console.log(`smoke ok ${base} ${src} (${js.length} bytes)`);
} finally {
  await server.close();
}
