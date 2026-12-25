// Draws the web game's home-screen icons (web/icons/) from the game's own art. Run after changing the first ship.
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { ROOT, freeze, launch, openGame, serve } from './capture-lib.mjs';

const OUT = resolve(ROOT, 'web/icons');
await mkdir(OUT, { recursive: true });
const server = await serve(), browser = await launch();
try {
  // `room`: how much of the picture the ship may fill. Phones cut maskable icons to any shape, so the rim has to be spare.
  for (const [name, size, room] of [['icon-192.png', 192, 0.86], ['icon-512.png', 512, 0.86], ['maskable-512.png', 512, 0.66], ['touch-180.png', 180, 0.78]]) {
    const page = await openGame(browser, server.base, '?fx=0', { viewport: { width: 600, height: 600 }, deviceScaleFactor: 1 }, { winter: 'never' });
    await freeze(page);
    const png = await page.evaluate(({ size, room }) => {
      const S = 1024, fx = window.shardstorm.renderer.fx;
      const big = document.createElement('canvas'); big.width = big.height = S;
      const ctx = big.getContext('2d'), mid = S / 2;
      const sky = ctx.createRadialGradient(mid, S * 0.42, 0, mid, mid, S * 0.75);
      sky.addColorStop(0, '#2b2a7a'); sky.addColorStop(0.55, '#130f3d'); sky.addColorStop(1, '#05040f');
      ctx.fillStyle = sky; ctx.fillRect(0, 0, S, S);
      // Shards flying apart in front of the ship.
      const u = S * room;
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 9; i++) {
        const a = -Math.PI / 2 + (i - 4) * 0.27, far = u * (0.43 + 0.04 * ((i * 7) % 3)), len = u * (0.09 + 0.025 * ((i * 5) % 4));
        const x = mid + Math.cos(a) * far, y = mid + u * 0.08 + Math.sin(a) * far, hue = i % 2 ? '#ff5fa2' : '#ffc93c';
        ctx.save(); ctx.translate(x, y); ctx.rotate(a);
        ctx.shadowColor = hue; ctx.shadowBlur = 46;
        ctx.fillStyle = hue;
        ctx.beginPath(); ctx.moveTo(len, 0); ctx.lineTo(0, len * 0.36); ctx.lineTo(-len * 0.55, 0); ctx.lineTo(0, -len * 0.36); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      const glow = ctx.createRadialGradient(mid, mid + u * 0.12, 0, mid, mid + u * 0.12, u * 0.42);
      glow.addColorStop(0, 'rgba(127,249,255,.55)'); glow.addColorStop(1, 'rgba(127,249,255,0)');
      ctx.fillStyle = glow; ctx.fillRect(0, 0, S, S);
      ctx.globalCompositeOperation = 'source-over';
      fx.begin({ k: 1, ox: 0, oy: 0, minX: 0, minY: 0, maxX: S, maxY: S }, 0, 0);
      const scale = u / 58;
      fx.art.clear(); fx.art.res = scale * 1.5;
      fx.drawVessel(ctx, 'spark', mid, mid + u * 0.1, -Math.PI / 2, { scale, thrust: 0.9 });
      const c = document.createElement('canvas'); c.width = c.height = size;
      const small = c.getContext('2d'); small.imageSmoothingQuality = 'high'; small.drawImage(big, 0, 0, size, size);
      return c.toDataURL('image/png').split(',')[1];
    }, { size, room });
    await writeFile(resolve(OUT, name), Buffer.from(png, 'base64'));
    console.log(name, `${Math.round(png.length * 0.75 / 1024)} KB`);
    await page.close();
  }
} finally { await browser.close(); await server.close(); }
