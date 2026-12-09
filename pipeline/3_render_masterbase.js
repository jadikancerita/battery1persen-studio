const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { chromium } = require('playwright');

function parseArgs(argv) {
  const args = {};
  const positional = [];
  for (let i = 2; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith('--')) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith('--')) {
        args[key] = next;
        i++;
      } else {
        args[key] = true;
      }
    } else {
      positional.push(token);
    }
  }
  return { args, positional };
}

function buildLipSyncEnvelope(words, totalFrames, fps) {
  const env = new Array(totalFrames);
  let wIdx = 0;
  for (let f = 0; f < totalFrames; f++) {
    const t = f / fps;
    while (wIdx < words.length && words[wIdx].end < t) wIdx++;
    const w = words[wIdx];
    if (w && t >= w.start && t <= w.end) {
      const dur = Math.max(0.06, w.end - w.start);
      const prog = (t - w.start) / dur;
      const syllables = Math.max(1, (String(w.word || '').match(/[aiueo]+/gi) || []).length);
      const pulse = Math.abs(Math.sin(prog * Math.PI * syllables));
      const open = Number((0.28 + 0.62 * pulse).toFixed(3));
      const shape = pulse > 0.65 ? 'wideAO' : 'midEI';
      env[f] = { open, shape };
    } else {
      env[f] = { open: 0, shape: 'closed' };
    }
  }
  return env;
}

(async () => {
  const { args, positional } = parseArgs(process.argv);
  const htmlPath = path.resolve(args.html || positional[0] || 'master-base/index.html');
  const registryPath = path.resolve(args.registry || 'master-base/assets_library.json');
  const outDir = path.resolve(args.outdir || positional[1] || '');
  const subtitleMode = args.submode || 'clean_srt';

  if (!outDir || !fs.existsSync(outDir)) {
    throw new Error(`--outdir tidak valid atau tidak ditemukan: ${outDir}`);
  }

  const meta = JSON.parse(fs.readFileSync(path.join(outDir, 'meta.json'), 'utf8'));
  const scriptMd = fs.readFileSync(path.join(outDir, 'script.md'), 'utf8');
  const srtText = fs.readFileSync(path.join(outDir, 'subtitles.srt'), 'utf8');
  const wordsJson = JSON.parse(fs.readFileSync(path.join(outDir, 'words.json'), 'utf8'));
  const assetsRegistry = fs.existsSync(registryPath)
    ? JSON.parse(fs.readFileSync(registryPath, 'utf8'))
    : null;

  const fps = Number(meta.fps || 30);
  const voDurationSec = Number(meta.voDurationSec);
  const totalFrames = Math.round(voDurationSec * fps);
  const rawVideoPath = path.join(outDir, 'visual_raw.mp4');

  const envFile = path.join(outDir, 'audio_envelope.json');
  const audioEnvelope = fs.existsSync(envFile)
    ? JSON.parse(fs.readFileSync(envFile, 'utf8'))
    : buildLipSyncEnvelope(wordsJson, totalFrames, fps);

  const browser = await chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage']
  });

  const context = await browser.newContext({
    viewport: { width: 540, height: 960 },
    deviceScaleFactor: 2
  });

  const page = await context.newPage();
  await page.addInitScript(() => {
    window.__MASTERBASE_HEADLESS__ = true;
  });

  await page.goto('file://' + htmlPath, { waitUntil: 'networkidle' });

  await page.evaluate(() => {
    document.body.style.margin = '0';
    document.body.style.padding = '0';
    document.body.style.overflow = 'hidden';
    const stage = document.getElementById('stage');
    if (stage) {
      stage.style.position = 'fixed';
      stage.style.top = '0';
      stage.style.left = '0';
      stage.style.width = '540px';
      stage.style.height = '960px';
      stage.style.zIndex = '99999';
    }
  });

  const validation = await page.evaluate((bundle) => {
    if (typeof window.initEpisode === 'function') {
      window.initEpisode(bundle);
    }
    if (typeof window.validateSyncIntegrity === 'function') {
      return window.validateSyncIntegrity();
    }
    return { ok: true, errors: [] };
  }, {
    episodeNum: meta.episodeNum,
    episodeTitle: meta.episodeTitle,
    script: scriptMd,
    srt: srtText,
    words: wordsJson,
    audioEnvelope,
    assetsRegistry,
    voDurationSec,
    subtitleMode
  });

  if (!validation.ok) {
    console.error('[FATAL] Master Base Sync Integrity Gate GAGAL:', validation.errors);
    await browser.close();
    process.exit(1);
  }

  const ffmpeg = spawn('ffmpeg', [
    '-y',
    '-f', 'image2pipe',
    '-vcodec', 'png',
    '-r', String(fps),
    '-i', '-',
    '-c:v', 'libx264',
    '-preset', 'fast',
    '-crf', '16',
    '-pix_fmt', 'yuv420p',
    rawVideoPath
  ], { stdio: ['pipe', 'inherit', 'inherit'] });

  const stageHandle = await page.$('#stage');
  for (let frameIdx = 0; frameIdx < totalFrames; frameIdx++) {
    await page.evaluate(({ f, rate }) => {
      window.renderFrameAt(f, rate);
    }, { f: frameIdx, rate: fps });

    const pngBuf = await stageHandle.screenshot({ type: 'png' });
    if (!ffmpeg.stdin.write(pngBuf)) {
      await new Promise((resolve) => ffmpeg.stdin.once('drain', resolve));
    }
  }

  ffmpeg.stdin.end();
  await new Promise((resolve, reject) => {
    ffmpeg.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`FFmpeg pipe exited with code ${code}`));
    });
  });

  await browser.close();
  console.log(`[OK] Render deterministik selesai: ${totalFrames} frame -> ${rawVideoPath}`);
})();
