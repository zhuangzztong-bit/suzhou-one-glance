import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, isAbsolute, relative, resolve } from 'node:path';
import { chromium } from 'playwright';

const root = process.cwd();
const contentType = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
};
const server = createServer(async (request, response) => {
  try {
    const route = decodeURIComponent(new URL(request.url, 'http://127.0.0.1').pathname);
    if (route === '/favicon.ico') {
      response.writeHead(204).end();
      return;
    }
    const file = resolve(root, '.' + route);
    const local = relative(root, file);
    if (local.startsWith('..') || isAbsolute(local)) {
      response.writeHead(403).end();
      return;
    }
    const contents = await readFile(file);
    response.writeHead(200, { 'Content-Type': contentType[extname(file)] ?? 'application/octet-stream' });
    response.end(contents);
  } catch {
    response.writeHead(404).end();
  }
});

await new Promise((ready, reject) => {
  server.once('error', reject);
  server.listen(0, '127.0.0.1', ready);
});

let browser;
try {
  const executablePath = process.env.CHROMIUM_EXECUTABLE_PATH;
  const options = {
    ...(executablePath ? { executablePath } : {}),
    ...(process.env.WEBGL_SOFTWARE === '1'
      ? { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }
      : {}),
  };
  browser = await chromium.launch(options);
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  const problems = [];
  page.on('pageerror', error => problems.push(error.message));
  page.on('response', response => {
    if (response.status() >= 400) problems.push(String(response.status()) + ' ' + response.url());
  });
  await page.goto('http://127.0.0.1:' + server.address().port + '/scramble_night.html?scale=.25');
  try {
    await page.waitForFunction(() => (
      window.READY && typeof window.renderMany === 'function' &&
      typeof window.render === 'function' && typeof window.probe === 'function' &&
      typeof window.setJitter === 'function'
    ), undefined, { timeout: 45000 });
  } catch (error) {
    if (problems.length) throw new Error(problems.join('\n'));
    throw error;
  }
  const result = await page.evaluate(async () => {
    await window.READY;
    const probe = window.probe(1800);
    if (probe.length < 1 || !probe.flat().every(Number.isFinite)) throw new Error('Invalid probe');
    window.render(1800);
    window.renderMany([[1798, -0.25, 0.25], [1802, 0.25, -0.25]]);
    const canvas = document.querySelector('#frame canvas');
    const gl = canvas.getContext('webgl2');
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    return {
      width: canvas.width, height: canvas.height, probePoints: probe.length,
      webgl: gl.getParameter(gl.VERSION),
      renderer: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
    };
  });
  if (problems.length) throw new Error(problems.join('\n'));
  await page.locator('#frame').screenshot({ path: 'smoke-upstream.png' });
  console.log(JSON.stringify(result));
} finally {
  try {
    await browser?.close();
  } finally {
    server.close();
  }
}
