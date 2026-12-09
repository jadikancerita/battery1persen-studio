const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const GOLDEN_TIMESTAMPS = [0.5, 3.0, 7.5, 10.5, 13.0, 16.0, 18.0];
const FPS = 30;
const TARGET_FRAMES = new Map(GOLDEN_TIMESTAMPS.map(t => [Math.round(t * FPS), t]));
const MAX_FRAME = Math.max(...TARGET_FRAMES.keys());

(async () => {
  const refHtmlPath = path.resolve('reference/battery1persen_Master_Base_Studio_v6.html');
  const fontPath = path.resolve('master-base/fonts/PatrickHand-Regular.ttf');
  const outDir = path.resolve('tests/golden');
  fs.mkdirSync(outDir, { recursive: true });

  const fontBase64 = fs.readFileSync(fontPath).toString('base64');
  const localFontCss = `
    @font-face {
      font-family: 'Patrick Hand';
      src: url('data:font/ttf;base64,${fontBase64}') format('truetype');
      font-weight: 100 900;
      font-style: normal;
      font-display: block;
    }
  `;

  const browser = await chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage']
  });
  const context = await browser.newContext({
    viewport: { width: 540, height: 960 },
    deviceScaleFactor: 1
  });
  const page = await context.newPage();

  // Arahkan permintaan Google Fonts di HTML referensi ke font lokal agar deterministik 100%
  await page.route('**://[fonts.googleapis.com/](https://fonts.googleapis.com/)**', route => {
    route.fulfill({ status: 200, contentType: 'text/css', body: localFontCss });
  });
  await page.route('**://[fonts.gstatic.com/](https://fonts.gstatic.com/)**', route => route.abort());

  await page.goto('file://' + refHtmlPath, { waitUntil: 'load' });
  await page.evaluate(async () => {
    await document.fonts.ready;
    window.initEpisode({ fps: 30, voDurationSec: 18.60 });
  });

  for (let i = 0; i <= MAX_FRAME; i++) {
    const dataUrl = await page.evaluate(({ idx, rate, capture }) => {
      window.renderFrameAt(idx, rate);
      if (!capture) return null;
      return document.getElementById('stage').toDataURL('image/png');
    }, { idx: i, rate: FPS, capture: TARGET_FRAMES.has(i) });

    if (dataUrl) {
      const t = TARGET_FRAMES.get(i);
      const fname = `golden_t${t.toFixed(1).replace('.', '_')}.png`;
      fs.writeFileSync(
        path.join(outDir, fname),
        Buffer.from(dataUrl.replace(/^data:image\/png;base64,/, ''), 'base64')
      );
      console.log(`[GOLDEN] Tersimpan ${fname} (frame ${i}, t=${t.toFixed(1)}s)`);
    }
  }

  await browser.close();
})();
