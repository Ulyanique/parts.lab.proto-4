import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdirSync, openSync, closeSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve, join, sep } from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import chromium, { inflate, setupLambdaEnvironment } from '@sparticuz/chromium';
import { chromium as playwright } from 'playwright-core';
import { runBoltRoundtrip } from './browser/bolt-roundtrip.mjs';
import { sha256, verifyBrowserSource } from './browser/source-guard.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const json = path => JSON.parse(readFileSync(path, 'utf8'));
const manifestPath = 'standards/conformance/bolt-pair-v1/browser-source.json';
const profilePath = 'standards/conformance/bolt-pair-v1/profile.json';
const manifest = json(join(root, manifestPath)), profile = json(join(root, profilePath));
const servers = [];
let browser;

async function serve(directory) {
  // Serve production files without executing a foreign Vite config a second time.
  const server = createServer((req, res) => {
    try {
      const pathname = decodeURIComponent(new URL(req.url, 'http://preview.invalid').pathname);
      const path = resolve(directory, `.${pathname === '/' ? '/index.html' : pathname}`);
      if (!path.startsWith(directory + sep)) { res.writeHead(403).end(); return; }
      const content = readFileSync(path);
      const type = path.endsWith('.html') ? 'text/html' : path.endsWith('.js') ? 'text/javascript' : path.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream';
      res.setHeader('Content-Type', type); res.end(content);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '0.0.0.0', resolve); });
  servers.push(server);
  return `http://127.0.0.1:${server.address().port}`; // Sandbox Playwright only; never emitted as a user-facing application URL.
}
function build(cwd, log) {
  const fd = openSync(log, 'w');
  try { execFileSync('npm', ['run', 'build'], { cwd, stdio: ['ignore', fd, fd], timeout: 120000 }); }
  finally { closeSync(fd); }
}
async function main() {
  const { values } = parseArgs({ options: { 'peer-dir': { type: 'string' } } });
  assert.ok(values['peer-dir'], 'Explicit --peer-dir is required; this command executes reviewed pinned foreign build code. No automatic download/install.');
  const peer = resolve(root, values['peer-dir']);
  verifyBrowserSource(peer, manifest);
  const out = join(root, 'out/labs-bolt/browser-replay'); mkdirSync(out, { recursive: true });
  // The original pinned package/lock/config were checked above. Install via npm ci --ignore-scripts first.
  build(peer, join(out, 'peer-build.log'));
  verifyBrowserSource(peer, manifest); // The build must not mutate its pinned input sources.
  build(root, join(out, 'local-build.log'));
  const localUrl = await serve(join(root, 'dist')), peerUrl = await serve(join(peer, 'dist'));
  if (process.platform === 'linux') {
    const libs = await inflate(fileURLToPath(new URL('../bin/al2023.tar.br', import.meta.resolve('@sparticuz/chromium'))));
    setupLambdaEnvironment(join(libs, 'lib'));
  }
  browser = await playwright.launch({ executablePath: await chromium.executablePath(), args: chromium.args, headless: true });
  const peerHash = `#${profile.partId}?${new URLSearchParams(Object.entries(profile.peer.params).map(([k, v]) => [k, String(v)]))}`;
  const result = await runBoltRoundtrip(browser, { localUrl, peerUrl, profile, peerHash, out });
  const paths = [profilePath, manifestPath, 'scripts/test-bolt-roundtrip.mjs', 'scripts/browser/bolt-roundtrip.mjs',
    'scripts/browser/source-guard.mjs', 'scripts/browser/bolt-evidence.mjs', 'package.json', 'package-lock.json', 'vite.config.ts', 'index.html'];
  function walk(dir) {
    for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
      const path = `${dir}/${entry.name}`;
      if (entry.isDirectory()) walk(path); else paths.push(path);
    }
  }
  walk('src');
  const report = { schema: 'labs.bolt-browser-report/1', profile: profile.id,
    source: { peerRevision: manifest.revision, peerSourceFiles: Object.keys(manifest.files).length,
      localInputs: Object.fromEntries(paths.sort().map(p => [p, sha256(join(root, p))])),
      peerBundleSha256: sha256(join(peer, 'dist/index.html')), localBundleSha256: sha256(join(root, 'dist/index.html')) },
    environment: { browser: browser.version(), renderer: 'Sparticuz Chromium, headless SwiftShader',
      peerInstalledLockSha256: sha256(join(peer, 'node_modules/.package-lock.json')) },
    ...result,
    limitations: ['Both applications ran here, not independent peer adoption.',
      'One desktop preset scenario only; not the full peer test suite, WCAG or screenshot/pixel parity.',
      'Measurements are runtime observations with each implementation own quality policy, not accuracy certification.'] };
  writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report, null, 2));
}
try { await main(); }
catch (error) { console.error(error); process.exitCode = 1; }
finally {
  await browser?.close();
  await Promise.all(servers.map(server => new Promise(resolve => server.close(resolve))));
}
