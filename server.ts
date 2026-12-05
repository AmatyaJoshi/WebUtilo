import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'url';
import { getSafeAppUrl } from './src/server/controllers/apiController.ts';
import { createApiApp } from './src/server/createApp.ts';
import { injectRouteSeo } from './src/server/seoRenderer.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const COMPRESSIBLE_MIME_RE = /^(text\/|application\/(javascript|json|xml|svg\+xml|wasm)|image\/svg\+xml)/i;

/**
 * Zero-dependency Brotli / Gzip response compression middleware for fast production delivery.
 */
function createCompressionMiddleware(): express.RequestHandler {
  return (req, res, next) => {
    if (req.method === 'HEAD') return next();
    const acceptEncoding = String(req.headers['accept-encoding'] || '');
    const useBr = acceptEncoding.includes('br');
    const useGzip = !useBr && acceptEncoding.includes('gzip');
    if (!useBr && !useGzip) return next();

    const origSend = res.send.bind(res);
    res.send = ((body?: unknown) => {
      if (res.headersSent || res.getHeader('Content-Encoding')) {
        return origSend(body);
      }
      const contentType = String(res.getHeader('Content-Type') || '');
      const buf = Buffer.isBuffer(body)
        ? body
        : typeof body === 'string'
          ? Buffer.from(body, 'utf8')
          : null;

      if (!buf || buf.length < 1024 || (contentType && !COMPRESSIBLE_MIME_RE.test(contentType))) {
        return origSend(body);
      }

      try {
        const compressed = useBr
          ? zlib.brotliCompressSync(buf, {
              params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 },
            })
          : zlib.gzipSync(buf, { level: 6 });

        res.setHeader('Content-Encoding', useBr ? 'br' : 'gzip');
        res.setHeader('Vary', 'Accept-Encoding');
        res.setHeader('Content-Length', String(compressed.length));
        return origSend(compressed);
      } catch {
        return origSend(body);
      }
    }) as express.Response['send'];

    next();
  };
}

async function startServer() {
  const PORT = Number(process.env.PORT) || 3000;
  const isProduction = process.env.NODE_ENV === 'production';

  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  if (isProduction) {
    app.use(createCompressionMiddleware());
  }

  // Mount shared API, Dodo Payments webhooks, and SEO endpoints
  app.use(createApiApp());

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'custom',
    });

    // When HMR is disabled in middlewareMode, Vite's default /@vite/client still attempts
    // a WebSocket connection to port 24678 (which fails behind Cloud Run / reverse proxies).
    // Serve the exact CSS/HMR helper exports without opening a doomed WebSocket.
    app.get('/@vite/client', (_req, res) => {
      res
        .status(200)
        .setHeader('Content-Type', 'application/javascript; charset=utf-8')
        .setHeader('Cache-Control', 'no-cache')
        .send(`const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  const noop = () => {};
  return {
    data: {},
    accept: noop,
    acceptExports: noop,
    dispose: noop,
    prune: noop,
    decline: noop,
    invalidate: noop,
    on: noop,
    off: noop,
    send: noop,
  };
}
export function injectQuery(url, queryToInject) {
  if (!url || (!url.startsWith('.') && !url.startsWith('/'))) return url;
  const sep = url.includes('?') ? '&' : '?';
  return url + sep + queryToInject;
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    // Serve Web App Manifest cleanly in dev mode (when devOptions.enabled is false)
    app.get('/manifest.webmanifest', (_req, res) => {
      res
        .status(200)
        .setHeader('Content-Type', 'application/manifest+json; charset=utf-8')
        .setHeader('Cache-Control', 'no-cache')
        .json({
          id: '/',
          name: 'WebUtilo | Free Local AI & File Utilities',
          short_name: 'WebUtilo',
          description:
            '53 free local browser AI, PDF, video, audio, image, text & developer utilities with zero uploads and $0 cost.',
          theme_color: '#070A12',
          background_color: '#070A12',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          icons: [
            { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        });
    });

    app.use(vite.middlewares);

    // Server-injected per-route SEO & JSON-LD even in dev mode (supports GET & HEAD)
    app.use('*', async (req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') return next();
      try {
        const templatePath = path.resolve(__dirname, 'index.html');
        const rawTemplate = fs.readFileSync(templatePath, 'utf-8');
        const baseUrl = getSafeAppUrl(req);
        const seoHtml = injectRouteSeo(rawTemplate, req.originalUrl, baseUrl);
        const transformed = await vite.transformIndexHtml(req.originalUrl, seoHtml);
        res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8');
        if (req.method === 'HEAD') return res.end();
        res.send(transformed);
      } catch (err) {
        vite.ssrFixStacktrace(err as Error);
        next(err);
      }
    });
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const indexPath = path.join(distDir, 'index.html');
    const cachedTemplate = fs.existsSync(indexPath) ? fs.readFileSync(indexPath, 'utf-8') : null;

    // Serve hashed Vite bundles with 1-year immutable caching and Brotli/Gzip compression
    app.use(
      '/assets',
      express.static(path.join(distDir, 'assets'), {
        index: false,
        maxAge: '1y',
        immutable: true,
        etag: true,
        setHeaders: (res, filePath) => {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          if (
            filePath.endsWith('.js') ||
            filePath.endsWith('.mjs') ||
            filePath.endsWith('.css') ||
            filePath.endsWith('.wasm')
          ) {
            res.setHeader('Vary', 'Accept-Encoding');
          }
        },
      })
    );

    app.use(
      express.static(distDir, {
        index: false,
        maxAge: '1h',
        etag: true,
        setHeaders: (res, filePath) => {
          const base = path.basename(filePath);
          if (base === 'sw.js' || base === 'registerSW.js' || /^workbox-.*\.js$/.test(base)) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            res.setHeader('Service-Worker-Allowed', '/');
          } else if (base === 'manifest.webmanifest') {
            res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
            res.setHeader('Cache-Control', 'public, max-age=3600');
          }
        },
      })
    );

    app.get('*', (req, res) => {
      const template = cachedTemplate ?? (fs.existsSync(indexPath) ? fs.readFileSync(indexPath, 'utf-8') : null);
      if (!template) {
        return res.status(503).send('Build output missing. Run npm run build first.');
      }
      const baseUrl = getSafeAppUrl(req);
      const html = injectRouteSeo(template, req.originalUrl, baseUrl);
      res
        .status(200)
        .setHeader('Content-Type', 'text/html; charset=utf-8')
        .setHeader('Cache-Control', 'no-cache')
        .send(html);
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`WebUtilo server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start WebUtilo server:', err);
  process.exit(1);
});
