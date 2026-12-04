/**
 * Starts the REAL production server (server.mjs) for HTTP tests.
 *
 * Nothing is mocked or imported in-process: the server is spawned exactly as
 * `npm start` runs it, on a free port, against the real ./dist build output.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(__dirname, '../../..');
export const DIST = path.join(ROOT, 'dist');

export interface RawResponse {
  status: number;
  headers: http.IncomingHttpHeaders;
  body: string;
}

export interface RunningServer {
  port: number;
  base: string;
  /** Sends the request target and headers verbatim (no URL normalisation). */
  request: (
    rawPath: string,
    options?: { method?: string; headers?: Record<string, string> }
  ) => Promise<RawResponse>;
  stop: () => Promise<void>;
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.unref();
    probe.on('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const address = probe.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      probe.close(() => resolve(port));
    });
  });
}

function rawRequest(
  port: number,
  rawPath: string,
  { method = 'GET', headers = {} }: { method?: string; headers?: Record<string, string> } = {}
): Promise<RawResponse> {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path: rawPath,
        method,
        headers: { accept: 'text/html,application/xhtml+xml', ...headers },
      },
      (res) => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          body += chunk;
        });
        res.on('end', () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body }));
      }
    );
    req.on('error', reject);
    req.end();
  });
}

export async function startProductionServer(): Promise<RunningServer> {
  if (!fs.existsSync(path.join(DIST, 'index.html')) || !fs.existsSync(path.join(DIST, 'routes.json'))) {
    throw new Error(
      'dist/ is missing. HTTP tests exercise the real production build: run `npm run build` first ' +
        '(the `npm run test:security` and `npm run test:http` scripts do this for you).'
    );
  }
  const port = await freePort();
  const child: ChildProcess = spawn(process.execPath, [path.join(ROOT, 'server.mjs')], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port), HOST: '127.0.0.1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  child.stdout?.on('data', (chunk) => {
    log += chunk;
  });
  child.stderr?.on('data', (chunk) => {
    log += chunk;
  });

  const deadline = Date.now() + 15_000;
  let up = false;
  while (Date.now() < deadline && !up) {
    if (child.exitCode !== null) break;
    try {
      const res = await rawRequest(port, '/', { method: 'HEAD' });
      up = res.status > 0;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  if (!up) {
    child.kill('SIGTERM');
    throw new Error(`server.mjs did not start on port ${port}\n${log}`);
  }

  return {
    port,
    base: `http://127.0.0.1:${port}`,
    request: (rawPath, options) => rawRequest(port, rawPath, options),
    stop: () =>
      new Promise((resolve) => {
        if (child.exitCode !== null) return resolve();
        child.once('exit', () => resolve());
        child.kill('SIGTERM');
      }),
  };
}

/** Strings that must never appear in a rejected response. */
export const LEAK_MARKERS = {
  packageJson: '"react-vite-tailwind"',
  passwd: /root:[x*]?:0:0:/,
  serverSource: 'A24 master copy — production static server',
  appShell: 'id="root"',
};
