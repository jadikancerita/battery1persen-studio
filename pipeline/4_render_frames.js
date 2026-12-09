const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i += 2) {
    args[argv[i].replace(/^--/, '')] = argv[i + 1];
  }
  return args;
}

(async () => {
  const args = parseArgs(process.argv);
  const htmlPath = path.resolve(args.html || 'master-base/index.html');
  const outDir = path.resolve(args.outdir);
  const framesDir = path.join(outDir, 'frames');
  const highlightMode = args.submode || 'clean_srt';

  fs.mkdirSync(framesDir, { recursive: true });

  const meta = JSON.parse(fs.readFileSync(path.join(outDir, 'meta.json'), 'utf8'));
  const scriptMd = fs.readFileSync(path.join(outDir, 'script.md'), 'utf8');
  const subtitlesSrt = fs.readFileSync(path.join(outDir, 'subtitles.srt'), 'utf8');
  const wordsJson = JSON.parse(fs.readFileSync(path.join(outDir, 'words.json'), 'utf8'));
  const audioEnvelope = JSON.parse(fs.readFileSync(path.join(outDir, 'audio_envelope.json'), 'utf8'));

  const fps = Number(meta.fps || 30);
  const voDurationSec = Number(meta.voDurationSec);
  const totalFrames = Math.round(voDurationSec * fps);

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

  // Wajib tunggu font lokal Patrick Hand siap sebelum frame pertama
  await page.evaluate(async () => {
    await document.fonts.ready;
    const overlay = document.getElementById('safeOverlay');
    if (overlay) overlay.remove();
  });

  const gate = await page.evaluate((bundle) => {
    return window.initEpisode(bundle);
  }, {
    episodeNum: meta.episodeNum,
    episodeTitle: meta.episodeTitle,
    scriptMd,
    subtitlesSrt,
    wordsJson,
    audioEnvelope,
    voDurationSec,
    fps,
    highlightMode
  });

  if (!gate || !gate.valid) {
    console.error('[FATAL] Render dibatalkan karena Sync Gate gagal:', gate && gate.errors);
    await browser.close();
    process.exit(1);
  }

  for (let i = 0; i < totalFrames; i++) {
    const dataUrl = await page.evaluate(({ idx, rate }) => {
      window.renderFrameAt(idx, rate);
      const canvas = document.getElementById('stage');
      return canvas.toDataURL('image/png');
    }, { idx: i, rate: fps });

    const base64Data = dataUrl.replace(/^data:image\/png;base64,/, '');
    const frameFile = path.join(framesDir, `frame_${String(i).padStart(6, '0')}.png`);
    fs.writeFileSync(frameFile, Buffer.from(base64Data, 'base64'));
  }

  await browser.close();
  console.log(`[OK] Render deterministik 540x960 selesai: ${totalFrames} PNG frames`);
})();
