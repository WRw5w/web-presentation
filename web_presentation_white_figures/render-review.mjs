import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { preview } from 'astro';
import { chromium } from 'playwright-core';

const { values } = parseArgs({ options: {
  width: { type: 'string', default: '1600' },
  height: { type: 'string', default: '900' },
  output: { type: 'string', default: 'tmp/screenshots/web_presentation_white_figures_review' },
  'include-cameras': { type: 'boolean' },
} });

const viewport = { width: Number(values.width), height: Number(values.height) };
if (Object.values(viewport).some(size => !Number.isSafeInteger(size) || size <= 0)) {
  throw new Error('Screenshot width and height must be positive integers.');
}

const host = '127.0.0.1';
const server = await preview({ server: { host, port: 0 } });
let browser;

try {
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
  browser = await chromium.launch(executablePath ? { executablePath } : { channel: 'chrome' });
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
  const path = `http://${host}:${server.port}/web-presentation/web_presentation_white_figures/`;
  await page.goto(`${path}?reducedMotion=1&export=1&noHistory=1`);
  await page.waitForSelector('html[data-ready="true"]', { state: 'attached' });
  await page.locator('.slide img').evaluateAll(images => Promise.all(images.map(image => image.decode())));

  const cameras = await page.locator('.slide').evaluateAll(slides => slides.map(slide => {
    const presetData = slide.querySelector('[data-zoomable]')?.dataset.cameras;
    return presetData ? JSON.parse(presetData).length : 0;
  }));
  const output = resolve(values.output);
  await mkdir(output, { recursive: true });

  let cameraCount = 0;
  for (const [index, count] of cameras.entries()) {
    const name = `slide-${String(index + 1).padStart(2, '0')}`;
    await page.evaluate(index => window.deckController.showSlide(index, { resetCamera: true }), index);
    await page.screenshot({ path: resolve(output, `${name}.png`), animations: 'disabled' });

    if (!values['include-cameras'] || count === 0) continue;
    const cameraDirectory = resolve(output, 'cameras');
    await mkdir(cameraDirectory, { recursive: true });
    for (let camera = 0; camera < count; camera++) {
      await page.evaluate(index => window.deckController.applyCamera(document.querySelector('.slide.active [data-zoomable]'), index, false), camera);
      const suffix = String(camera + 1).padStart(2, '0');
      await page.screenshot({ path: resolve(cameraDirectory, `${name}-camera-${suffix}.png`), animations: 'disabled' });
      cameraCount++;
    }
  }

  console.log(`Rendered ${cameras.length} slides and ${cameraCount} camera states to ${output}`);
} finally {
  await browser?.close();
  await server.stop();
}
