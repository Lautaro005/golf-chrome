// TEMPORAL: un navegador en otra red entra por el link de invitación a una sala que ya existe.
import puppeteer from 'puppeteer-core';
const code = process.argv[2];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, protocolTimeout: 180000, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let bad = 0;
for (const mode of ['normal', 'sin camino directo']) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: 480, height: 320 });
  page.on('pageerror', (e) => console.log('  error de página:', e.message));
  await page.evaluateOnNewDocument((blocked) => {
    localStorage.setItem('golf-chrome:profile', JSON.stringify({ name: blocked ? 'OtraRed2' : 'OtraRed1', ball: 'disco' }));
    localStorage.setItem('golf-chrome:prefs', JSON.stringify({ quality: 'low', lang: 'es' }));
    if (blocked) {
      const R = window.RTCPeerConnection;
      window.RTCPeerConnection = class extends R {
        constructor(c) { super({ ...c, iceTransportPolicy: 'relay' }); }
      };
    }
  }, mode !== 'normal');
  await page.goto(`http://localhost:4173/?debug#join=${code}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.golf && [...document.querySelectorAll('button')].some((b) => /^(Unirse|Entrar)$/.test(b.textContent.trim())), { timeout: 60000 });
  await page.waitForFunction(() => document.getElementById('splash').hidden, { timeout: 120000 });
  await page.evaluate(() => {
    golf.three.setFrameloop('never');
    window.tareas = 0;
    new PerformanceObserver((l) => l.getEntries().forEach((e) => (window.tareas += e.duration))).observe({ entryTypes: ['longtask'] });
  });
  await sleep(1500);
  const t0 = Date.now();
  await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => /^(Unirse|Entrar)$/.test(b.textContent.trim())).click());
  await page.waitForFunction(() => golf.session()?.client.me || golf.store.getState().error, { timeout: 60000, polling: 50 }).catch(() => {});
  const ms = Date.now() - t0;
  await sleep(2500);
  const state = () => page.evaluate(() => {
    const s = golf.session();
    const r = golf.store.getState().room;
    return s && r ? { jugadores: r.players.map((p) => p.name), fase: r.phase, camino: s.transport.linkOf?.(r.players.find((p) => p.isHost).id), golpes: r.cur[s.client.me?.id]?.strokes } : { error: golf.store.getState().error };
  });
  console.log(`${mode}: ${ms} ms (ocupado ${Math.round(await page.evaluate(() => window.tareas))} ms)`, JSON.stringify(await state()));
  if ((await state()).error) { bad++; continue; }
  await page.waitForFunction(() => golf.store.getState().room?.phase === 'play', { timeout: 60000, polling: 50 });
  await sleep(1500);
  const shot = await page.evaluate(async () => {
    const s = golf.session();
    const c = s.client;
    const at = () => { const b = c.ballAt(c.me.slot, c.renderTime()); return b && [b.x, b.y, b.z]; };
    const a = at();
    const t = performance.now();
    c.swing(0, -1, 0.4);
    while (performance.now() - t < 10000) {
      const b = at();
      if (a && b && Math.hypot(b[0] - a[0], b[2] - a[2]) > 0.05) return { seMovioA: Math.round(performance.now() - t) };
      await new Promise((r) => setTimeout(r, 10));
    }
    return { seMovioA: null };
  });
  await sleep(3000);
  console.log('  tiro:', JSON.stringify(shot), JSON.stringify(await state()));
  if (shot.seMovioA === null) bad++;
  await ctx.close();
  await sleep(3000);
}
await browser.close();
process.exit(bad ? 1 : 0);
