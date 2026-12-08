const fs = require('fs'), path = require('path'), { spawn } = require('child_process'), { chromium } = require('playwright');
const args = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, arr) => i % 2 === 0 ? [...a, [v.replace(/^--/, ''), arr[i+1]]] : a, []));

(async () => {
  const outDir = path.resolve(args.outdir);
  const meta = JSON.parse(fs.readFileSync(path.join(outDir, 'meta.json'), 'utf8'));
  const fps = meta.fps || 30, totalFrames = Math.round(Number(meta.voDurationSec) * fps);
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const page = await (await browser.newContext({ viewport: { width: 540, height: 960 }, deviceScaleFactor: 2 })).newPage();
  await page.goto('file://' + path.resolve(args.html), { waitUntil: 'networkidle' });
  await page.evaluate(() => {
    const s = document.getElementById('stage');
    Object.assign(s.style, { position: 'fixed', inset: '0', width: '540px', height: '960px', zIndex: '99999' });
  });
  const ok = await page.evaluate(b => window.initEpisode(b), {
    script: fs.readFileSync(path.join(outDir, 'script.md'), 'utf8'),
    srt: fs.readFileSync(path.join(outDir, 'subtitles.srt'), 'utf8'),
    audioEnvelope: JSON.parse(fs.readFileSync(path.join(outDir, 'audio_envelope.json'), 'utf8')),
    assetsRegistry: JSON.parse(fs.readFileSync(path.resolve(args.registry), 'utf8')),
    voDurationSec: meta.voDurationSec
  });
  if (!ok.ok) { console.error(ok.errors); process.exit(1); }

  const ff = spawn('ffmpeg', ['-y','-f','image2pipe','-vcodec','png','-r',String(fps),'-i','-','-c:v','libx264','-preset','fast','-crf','16','-pix_fmt','yuv420p', path.join(outDir, 'visual_raw.mp4')], { stdio: ['pipe','inherit','inherit'] });
  const stage = await page.$('#stage');
  for (let f = 0; f < totalFrames; f++) {
    await page.evaluate(({ i, r }) => window.renderFrameAt(i, r), { i: f, r: fps });
    if (!ff.stdin.write(await stage.screenshot({ type: 'png' }))) await new Promise(r => ff.stdin.once('drain', r));
  }
  ff.stdin.end();
  await new Promise((res, rej) => ff.on('close', c => c === 0 ? res() : rej(new Error(c))));
  await browser.close();
})();
