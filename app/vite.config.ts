import { defineConfig } from 'vitest/config';
import { loadEnv, type Connect, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { createNodeHandler } from './server/ossParcel.js';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
/**
 * The ownership file of every project, by project slug (the same files as PROJECT_FILES in server/publish.ts).
 * UPU_OWNERSHIP_FILE and UPU_OWNERSHIP_FILE_TROGIR let automated tests use throwaway copies instead of the real data.
 */
const OWNERSHIP_FILES: Record<string, string> = {
  precko: process.env.UPU_OWNERSHIP_FILE ? path.resolve(process.env.UPU_OWNERSHIP_FILE) : path.join(root, 'data', 'ownership.json'),
  trogir: process.env.UPU_OWNERSHIP_FILE_TROGIR ? path.resolve(process.env.UPU_OWNERSHIP_FILE_TROGIR) : path.join(root, 'data', 'ownership.trogir.json'),
};
const EMPTY_DOC = { version: 1, savedAt: null, plots: {}, reviews: {}, edits: {} };

/**
 * Tiny local API so edits made in the browser are written to the project's ownership file in the repo:
 * /api/ownership is data/ownership.json (Prečko), /api/ownership?project=trogir is data/ownership.trogir.json.
 * GET returns the file, PUT replaces it. The previous version is kept next to it as *.backup.json.
 * Only active under `vite` / `vite preview`.
 */
function ownershipFileApi(): Plugin {
  const handler: Connect.NextHandleFunction = (req, res, next) => {
    if (!req.url || !req.url.startsWith('/api/ownership')) return next();
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname !== '/api/ownership') return next();
    const slug = url.searchParams.get('project') ?? 'precko';
    const known = Object.prototype.hasOwnProperty.call(OWNERSHIP_FILES, slug);
    const OWNERSHIP_FILE = known ? OWNERSHIP_FILES[slug] : '';
    const send = (code: number, body: string) => {
      res.statusCode = code;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.end(body);
    };
    (async () => {
      if (!known) return send(404, '{"error":"unknown project"}');
      if (req.method === 'GET') {
        const txt = await fs.readFile(OWNERSHIP_FILE, 'utf8').catch(() => null);
        return send(200, txt ?? JSON.stringify(EMPTY_DOC));
      }
      if (req.method === 'PUT') {
        const chunks: Buffer[] = [];
        for await (const c of req) chunks.push(c as Buffer);
        let doc: unknown;
        try {
          doc = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        } catch {
          return send(400, '{"error":"invalid JSON"}');
        }
        const d = doc as { version?: unknown; plots?: unknown; reviews?: unknown };
        if (d.version !== 1 || typeof d.plots !== 'object' || typeof d.reviews !== 'object') {
          return send(400, '{"error":"not an ownership document"}');
        }
        // Refuse to overwrite a file that changed since this client loaded it
        // (another tab, an import or a script) – the client must reload first.
        const base = req.headers['x-base-saved-at'];
        if (typeof base === 'string') {
          const current = await fs.readFile(OWNERSHIP_FILE, 'utf8').then((t) => JSON.parse(t).savedAt ?? null).catch(() => null);
          if ((current ?? '') !== base) return send(409, JSON.stringify({ error: 'conflict', fileSavedAt: current }));
        }
        await fs.mkdir(path.dirname(OWNERSHIP_FILE), { recursive: true });
        await fs.copyFile(OWNERSHIP_FILE, OWNERSHIP_FILE.replace(/\.json$/, '.backup.json')).catch(() => undefined);
        const tmp = OWNERSHIP_FILE + '.tmp';
        await fs.writeFile(tmp, JSON.stringify(doc, null, 2) + '\n', 'utf8');
        await fs.rename(tmp, OWNERSHIP_FILE);
        return send(200, '{"ok":true}');
      }
      return send(405, '{"error":"method not allowed"}');
    })().catch((e) => send(500, JSON.stringify({ error: String(e) })));
  };
  return {
    name: 'ownership-file-api',
    configureServer(server) {
      server.middlewares.use(handler);
    },
    configurePreviewServer(server) {
      server.middlewares.use(handler);
    },
  };
}

/**
 * /api/oss-parcel under `vite` / `vite preview`: the same handler the Vercel function uses
 * (server/ossParcel.ts). REFRESH_TOKEN comes from the environment or from .env.local.
 */
function ossParcelApi(getToken: () => string | undefined): Plugin {
  const handler = createNodeHandler(getToken);
  const mount = (server: { middlewares: Connect.Server }) => {
    server.middlewares.use('/api/oss-parcel', (req, res) => void handler(req, res));
  };
  return { name: 'oss-parcel-api', configureServer: mount, configurePreviewServer: mount };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, root, 'REFRESH_');
  return {
    plugins: [react(), ownershipFileApi(), ossParcelApi(() => process.env.REFRESH_TOKEN || env.REFRESH_TOKEN || undefined)],
    test: { environment: 'node' },
  };
});
