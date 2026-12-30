// Makes the pictures the pages use, from the game itself. Usage: npm run assets
import { readFileSync, writeFileSync } from 'node:fs';
import { openGame } from './browser.mjs';

const { page, problems, context, close } = await openGame({ width: 1600, height: 900 });
await page.click('#play');
await page.waitForTimeout(500);
await page.evaluate(() => {
  const { run } = window.lastSwerve.game;
  Object.assign(run, { lights: 9, lastHitAt: 60, state: 'won', ship: null, missile: null });
  run.events.push({ type: 'won' });
});
await page.waitForSelector('#naming:not([hidden])', { timeout: 30000 });
await page.waitForTimeout(3000);

const save = (file, dataUrl) =>
  writeFileSync(`public/${file}`, Buffer.from(dataUrl.split(',')[1], 'base64'));

save(
  'nine-jets.jpg',
  await page.evaluate(() =>
    window.lastSwerve.game.photograph(1600, 900).toDataURL('image/jpeg', 0.86),
  ),
);

// the same sky with nobody in it, for the big screen
save(
  'evening.jpg',
  await page.evaluate(() => {
    const { stage, game } = window.lastSwerve;
    // the formation shows its jets again for every picture, so what they are made of is hidden
    for (const { model } of [stage.jet, ...stage.wingmen])
      model.traverse((part) => part !== model && (part.visible = false));
    return game.photograph(1000, 1200).toDataURL('image/jpeg', 0.84);
  }),
);
await page.waitForTimeout(200);

save(
  'og.jpg',
  await page.evaluate(async () => {
    const scene = window.lastSwerve.game.photograph(1200, 630);
    const canvas = Object.assign(document.createElement('canvas'), { width: 1200, height: 630 });
    const ink = canvas.getContext('2d');
    ink.drawImage(scene, 0, 0, 1200, 630);
    const shade = ink.createLinearGradient(0, 630, 0, 300);
    shade.addColorStop(0.1, 'rgb(22 33 43 / 94%)');
    shade.addColorStop(1, 'rgb(22 33 43 / 0%)');
    ink.fillStyle = shade;
    ink.fillRect(0, 0, 1200, 630);
    ink.fillStyle = '#f3efe9';
    ink.font = '700 88px B612';
    ink.fillText('Last Swerve', 62, 536);
    ink.font = '400 32px B612';
    ink.fillText('Three levels. Make their missile miss you and hit them.', 66, 588);
    return canvas.toDataURL('image/jpeg', 0.86);
  }),
);

const mark = readFileSync('public/mark.svg', 'utf8');
const icons = await context.newPage();
for (const size of [180, 192, 512]) {
  await icons.setViewportSize({ width: size, height: size });
  await icons.setContent(
    `<style>body{margin:0;background:#16212b}svg{display:block;width:${size}px}</style>${mark}`,
  );
  await icons.screenshot({ path: `public/icon-${size}.png` });
}
console.log(problems.filter((p) => !p.includes('Service Worker')).join('\n') || 'no errors');
await close();
