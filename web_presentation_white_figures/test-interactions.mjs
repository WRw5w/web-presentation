import assert from 'node:assert/strict';
import { preview } from 'astro';
import { chromium } from 'playwright-core';
import { slideOrder } from '../src/slides/order.js';

const host = '127.0.0.1';
const previewServer = await preview({ server: { host, port: 0 } });
let browser;

try {
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
  browser = await chromium.launch(executablePath ? { executablePath } : { channel: 'chrome' });
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const base = `http://${host}:${previewServer.port}/web-presentation/`;
  const path = new URL('web_presentation_white_figures/', base);
  const activeSlide = page.locator('.slide.active');
  const badge = activeSlide.locator('.camera-badge');
  const runtimeErrors = [];
  page.on('pageerror', error => runtimeErrors.push(error.message));

  async function ready() {
    await page.waitForSelector('html[data-ready="true"]', { state: 'attached' });
  }

  async function open(query) {
    await page.goto(new URL(query, path).href);
    await ready();
  }

  async function isAt(slide, camera) {
    const url = new URL(page.url());
    assert.equal(url.searchParams.get('slide'), String(slide));
    assert.equal(url.searchParams.get('camera'), camera ? String(camera) : null);
    assert.equal(await page.locator('#deck').getAttribute('data-current-slide'), String(slide));
    assert.equal(await activeSlide.count(), 1);
  }

  await page.goto(base);
  await page.waitForURL(`${path.href}?slide=1`);
  await ready();
  assert.equal(await page.locator('.slide').count(), slideOrder.length);
  assert.equal(await activeSlide.getAttribute('data-title'), '西南石油大学组会汇报');

  const missingImages = await page.locator('.slide img').evaluateAll(async images => {
    await Promise.allSettled(images.map(image => image.decode()));
    return images.filter(image => !image.naturalWidth).map(image => image.getAttribute('src'));
  });
  assert.deepEqual(missingImages, [], 'All slide images must load from the deployed subpath');

  await open('?slide=6&camera=2&reducedMotion=1');
  await isAt(6, 2);
  assert.match(await badge.textContent(), /^镜头 2\/2/);
  const diagram = activeSlide.locator('.diagram-world');
  const initialTransform = await diagram.evaluate(node => node.style.transform);
  const surface = await activeSlide.locator('[data-zoomable]').boundingBox();
  const x = surface.x + surface.width / 2;
  const y = surface.y + surface.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.wheel(0, -180);
  await page.waitForFunction(() => document.querySelector('.slide.active .camera-badge').textContent.startsWith('自由镜头'));
  const zoomed = await diagram.evaluate(node => node.style.transform);
  assert.notEqual(zoomed, initialTransform);
  await page.mouse.down();
  await page.mouse.move(x + 65, y + 30, { steps: 4 });
  await page.mouse.up();
  assert.notEqual(await diagram.evaluate(node => node.style.transform), zoomed);
  await isAt(6, 2);

  await page.keyboard.press('r');
  assert.equal(await diagram.evaluate(node => node.style.transform), initialTransform);
  await page.keyboard.press('Escape');
  await isAt(6, 1);
  await page.keyboard.press('Space');
  await isAt(6, 2);
  await page.keyboard.press('ArrowRight');
  await isAt(7, 1);
  await page.keyboard.press('ArrowLeft');
  await isAt(6, 1);

  await open('?slide=18');
  assert.equal(await activeSlide.getAttribute('data-title'), '现场手推 Pairwise 排序');
  await open('?slide=6&camera=1&reducedMotion=1');

  await page.keyboard.press('o');
  assert.equal(await page.locator('#overview').isVisible(), true);
  const whiteboard = slideOrder.indexOf('aide-whiteboard');
  await page.locator(`.overview-item[data-slide="${whiteboard}"]`).click();
  await isAt(whiteboard + 1);
  assert.equal(await page.locator('#overview').isVisible(), false);
  assert.equal(await page.locator('#review-tools').isVisible(), true);

  const canvas = activeSlide.locator('.review-canvas');
  const ink = () => canvas.evaluate(node => node.getContext('2d').getImageData(220, 300, 1, 1).data[3]);
  const draw = async () => {
    await page.mouse.move(200, 300);
    await page.mouse.down();
    await page.mouse.move(240, 300, { steps: 4 });
    await page.mouse.up();
  };
  await draw();
  assert.ok(await ink());
  await page.keyboard.press('ArrowRight');
  assert.equal(await ink(), 0, 'Each slide has its own canvas');
  await page.keyboard.press('ArrowLeft');
  assert.ok(await ink(), 'Ink survives an in-page round trip');
  await page.keyboard.press('Control+z');
  assert.equal(await ink(), 0);
  await draw();
  await page.reload();
  await ready();
  assert.equal(await ink(), 0, 'Ink is scoped to the current page load');

  await page.keyboard.press('End');
  await isAt(slideOrder.length);
  await page.keyboard.press('Home');
  await isAt(1);

  await page.setViewportSize({ width: 390, height: 844 });
  await open('?slide=6&camera=2&audit=1&reducedMotion=1');
  await isAt(6, 2);
  const bounds = await page.locator('#deck').boundingBox();
  assert.ok(Math.abs(bounds.width - 390) < 1);
  assert.ok(Math.abs(bounds.height / bounds.width - 9 / 16) < 0.002);
  const audit = JSON.parse(await page.locator('#qa-report').textContent());
  assert.equal(audit.slideCount, slideOrder.length);
  assert.equal(audit.status, 'pass', JSON.stringify(audit.issues));

  await open('?slide=6.5&camera=1.8');
  await isAt(6, 1);
  assert.deepEqual(runtimeErrors, []);
  console.log(`Verified ${slideOrder.length} slides, assets, deep links, navigation, camera, whiteboard, and narrow-screen layout.`);
} finally {
  await browser?.close();
  await previewServer.stop();
}
