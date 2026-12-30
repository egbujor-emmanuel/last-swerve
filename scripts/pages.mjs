// Pictures of the big screen, phone page and staff panel. Usage: node scripts/pages.mjs <folder>
import { openGame } from './browser.mjs';
const [, , out = 'shots'] = process.argv;
const { page, base, context, problems, listen, close } = await openGame({
  width: 1366,
  height: 768,
});
const shot = (target, name) =>
  target.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 88 });
const names = [
  'Ada',
  'Marguerite',
  'Bo',
  'Zoë',
  'Kwame',
  'Li',
  'Tomasz',
  'Priya',
  'Sam',
  'Noor',
  'Eva',
];
await page.evaluate(
  (list) =>
    localStorage.setItem(
      'last-swerve.scores',
      JSON.stringify(
        list.map((name, i) => ({
          id: `s${i}`,
          name,
          level: i % 3 === 2 ? 1 : 0,
          lights: i < 4 ? 9 : 9 - (i - 2),
          seconds: 58.31 + i * 4.37,
          reactionMs: 190 + i * 21,
          at: Date.now() - i * 1000,
        })),
      ),
    ),
  names,
);
const board = await context.newPage();
listen(board);
await board.setViewportSize({ width: 1920, height: 1080 });
await board.goto(`${base}board.html`);
await board.waitForTimeout(1200);
await shot(board, 'p-board');
await page.reload();
await page.waitForTimeout(1500);
await shot(page, 'p-title');
await page.keyboard.press('F2');
await page.waitForTimeout(400);
await shot(page, 'p-staff');
const phone = await context.newPage();
listen(phone);
await phone.setViewportSize({ width: 390, height: 844 });
await phone.goto(`${base}moment.html#n=Ada&t=61.23&d=2027-01-12&l=3`);
await phone.waitForSelector('#picture:not([hidden])');
await shot(phone, 'p-phone');
console.log(problems.filter((p) => !p.includes('Service Worker')).join('\n') || 'no errors');
await close();
