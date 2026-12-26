// Drives the production build in Edge or Chrome. Usage: node tests/browser.mjs [folder for screenshots]
import assert from 'node:assert/strict';
import { preview } from 'vite';
import { chromium } from 'playwright-core';

const shots = process.argv[2], only = process.argv[3];
const server = await preview({ preview: { port: 0, host: '127.0.0.1' }, logLevel: 'error' });
const url = server.resolvedUrls.local[0];
const browser = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch({ channel: 'chrome' }));
const results = [];

async function check(name, options, run) {
  if (only && only !== name) return;
  const ctx = await browser.newContext(options), page = await ctx.newPage(), errors = [];
  page.setDefaultTimeout(8000);
  page.on('requestfailed', (r) => errors.push('failed ' + r.url()));
  page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  try {
    await page.goto(url); await page.waitForSelector('.count');
    await run(page, ctx, (n) => shots && page.screenshot({ path: `${shots}/${name}-${n}.png` }));
    assert.deepEqual(errors, []); results.push(['ok', name]);
  } catch (e) { results.push(['FAIL', name, e.message, ...errors.slice(0, 5)]); }
  await ctx.close();
}
const wide = (page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const desktop = { viewport: { width: 1280, height: 860 } }, phone = { viewport: { width: 375, height: 760 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };

await Promise.all([
  check('desktop', desktop, async (page, _c, shot) => {
    await shot('home');
    await page.keyboard.type('zivo');                                            // the search box has focus on load
    await page.waitForSelector('#list li b'); await shot('suggest');
    await page.keyboard.press('ArrowDown');
    const chosen = await page.locator('#list [aria-selected=true] b').innerText();
    assert.ok(await page.getAttribute('#q', 'aria-activedescendant'));
    await page.keyboard.press('Enter');
    await page.waitForFunction((w) => document.querySelector('h1')?.textContent === w, chosen);
    await page.fill('#q', 'китоб'); await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelector('h1')?.textContent === 'kitob');
    const text = await page.innerText('.tr'); for (const w of ['kitap', 'kitab', 'книга']) assert.ok(text.includes(w), w);
    assert.equal(await page.locator('.tr [lang=fa]').evaluate((e) => getComputedStyle(e).direction), 'rtl');
    assert.equal(await wide(page), 0); await shot('word');
    await page.goto(url + '#/' + encodeURIComponent('kəşkəşon')); await page.waitForSelector('.dialect.attested');
    assert.match(await page.innerText('.verdict'), /Central.*Asalem/); await shot('attested');
    await page.goto(url + '#/about'); await page.waitForSelector('.about'); await shot('about');
  }),
  check('phone', phone, async (page, _c, shot) => {
    await page.locator('#q').tap(); await page.locator('#q').pressSequentially('kard'); await page.waitForSelector('#list li b'); await shot('suggest');
    assert.equal(await wide(page), 0);
    await page.locator('#list li', { has: page.locator('b', { hasText: /^kardey$/ }) }).first().tap();
    await page.waitForFunction(() => document.querySelector('h1')?.textContent === 'kardey'); await shot('word');
    assert.equal(await wide(page), 0);
    await page.fill('#q', ''); await page.locator('.keys button').first().tap(); assert.equal(await page.inputValue('#q'), 'ə');
    await page.locator('.keys .swap').tap(); assert.equal(await page.locator('.keys button').nth(1).innerText(), 'ғ');
  }),
  check('dark-unknown', { ...desktop, colorScheme: 'dark' }, async (page, _c, shot) => {
    await page.fill('#q', 'dəqıntıstey'); await page.keyboard.press('Enter'); await page.waitForSelector('.missing');
    assert.ok(await page.locator('.dialect.estimated').count()); await shot('missing');
    await page.fill('#q', 'зывон'); await page.keyboard.press('Enter'); await page.waitForSelector('.tr'); await shot('word');
    await page.fill('#q', '<img src=x onerror=alert(1)>'); await page.keyboard.press('Enter'); await page.waitForSelector('.missing');
    assert.equal(await page.locator('main img').count(), 0);
  }),
  check('offline', desktop, async (page, ctx) => {
    await page.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 45000 });
    await ctx.setOffline(true); await page.goto(url + '#/sef'); await page.reload();
    await page.waitForFunction(() => document.querySelector('h1')?.textContent === 'sef');
    assert.ok((await page.innerText('.tr')).includes('яблоко'));
    await page.fill('#q', 'zıvon'); await page.keyboard.press('Enter'); await page.waitForFunction(() => document.querySelector('h1')?.textContent === 'zıvon');
  }),
]);
await browser.close(); await server.close();
for (const r of results) console.log(...r);
process.exit(results.some((r) => r[0] !== 'ok') ? 1 : 0);
