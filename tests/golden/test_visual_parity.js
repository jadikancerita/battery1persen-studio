const fs = require('fs');
const path = require('path');
const { PNG } = require('pngjs');
const _pm = require('pixelmatch');
const pixelmatch = _pm.default || _pm;
const { chromium } = require('playwright');

const GOLDEN_TIMESTAMPS = [0.5, 3.0, 7.5, 10.5, 13.0, 16.0, 18.0];
const FPS = 30;
const TARGET_FRAMES = new Map(GOLDEN_TIMESTAMPS.map(t => [Math.round(t * FPS), t]));
const MAX_FRAME = Math.max(...TARGET_FRAMES.keys());
const MAX_DIFF_PERCENT = 0.5;

(async () => {
  const htmlPath = path.resolve('master-base/index.html');
  const goldenDir = path.resolve('tests/golden');
  const diffDir = path.join(goldenDir, 'diffs');
  fs.mkdirSync(diffDir, { recursive: true });

  const browser = await chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage']
  });
  const context = await browser.newContext({
    viewport: { width: 540, height: 960 },
    deviceScaleFactor: 1
  });
  const page = await context.newPage();

  await page.goto('file://' + htmlPath, { waitUntil: 'load' });
  const fontLoaded = await page.evaluate(async () => {
    await document.fonts.ready;
    window.initEpisode({ fps: 30, voDurationSec: 18.60 });
    return document.fonts.check('bold 38px "Patrick Hand"');
  });
  console.log(`[INFO] Patrick Hand font loaded: ${fontLoaded}`);

  let allPassed = true;

  for (let i = 0; i <= MAX_FRAME; i++) {
    const dataUrl = await page.evaluate(({ idx, rate, capture }) => {
      window.renderFrameAt(idx, rate);
      if (!capture) return null;
      return document.getElementById('stage').toDataURL('image/png');
    }, { idx: i, rate: FPS, capture: TARGET_FRAMES.has(i) });

    if (!dataUrl) continue;

    const t = TARGET_FRAMES.get(i);
    const tag = `t${t.toFixed(1).replace('.', '_')}`;
    const goldenPath = path.join(goldenDir, `golden_${tag}.png`);
    if (!fs.existsSync(goldenPath)) {
      throw new Error(`Golden PNG tidak ditemukan: ${goldenPath}`);
    }

    const imgGolden = PNG.sync.read(fs.readFileSync(goldenPath));
    const imgActual = PNG.sync.read(Buffer.from(dataUrl.replace(/^data:image\/png;base64,/, ''), 'base64'));
    const { width, height } = imgGolden;
    const diffPng = new PNG({ width, height });

    const diffPixels = pixelmatch(imgGolden.data, imgActual.data, diffPng.data, width, height, {
      threshold: 0.1
    });
    const totalPixels = width * height;
    const diffPercent = (diffPixels / totalPixels) * 100;
    const pass = diffPercent < MAX_DIFF_PERCENT;

    console.log(
      `[${pass ? 'PASS' : 'FAIL'}] t=${t.toFixed(1)}s (frame ${i}): diff=${diffPercent.toFixed(4)}% (${diffPixels}/${totalPixels} px)`
    );

    if (!pass) {
      allPassed = false;
      fs.writeFileSync(path.join(diffDir, `diff_${tag}.png`), PNG.sync.write(diffPng));
    }
  }

  await browser.close();
  if (!allPassed) {
    console.error(`[FATAL] Golden Test GAGAL: selisih piksel melebihi batas ${MAX_DIFF_PERCENT}%`);
    process.exit(1);
  }
  console.log('[OK] Semua 7 frame Golden Test LULUS (< 0.5% selisih piksel).');
})();
