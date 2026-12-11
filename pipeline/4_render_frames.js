const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");
const { chromium } = require("playwright");

function parseArgs() {
  const args = {};
  for (let i = 2; i < process.argv.length; i += 2) {
    args[process.argv[i].replace(/^--/, "")] = process.argv[i + 1];
  }
  return args;
}

(async () => {
  const args = parseArgs();
  const htmlPath = path.resolve(args.html || "master-base/index.html");
  const registryPath = path.resolve(args.registry || "master-base/assets_library.json");
  const outDir = path.resolve(args.outdir);
  const subtitleMode = args.submode || "word_pill";
  const mode = (args.mode || "full").toLowerCase();
  const isPreview = mode === "preview";

  const meta = JSON.parse(fs.readFileSync(path.join(outDir, "meta.json"), "utf8"));
  const scriptMd = fs.readFileSync(path.join(outDir, "script.md"), "utf8");
  const srtText = fs.readFileSync(path.join(outDir, "subtitles.srt"), "utf8");
  const wordsJson = JSON.parse(fs.readFileSync(path.join(outDir, "words.json"), "utf8"));
  const audioEnvelope = JSON.parse(fs.readFileSync(path.join(outDir, "audio_envelope.json"), "utf8"));
  let assetsRegistry = fs.existsSync(registryPath) ? JSON.parse(fs.readFileSync(registryPath, "utf8")) : null;
  {
    const customArg = args["custom-registry"] || "";
    const candidates = [
      customArg ? path.resolve(customArg) : "",
      path.resolve(outDir, "../../custom_assets.json"),
      path.resolve("workspace/custom_assets.json")
    ].filter(Boolean);
    const foundCustom = candidates.find(fp => fs.existsSync(fp));
    if (foundCustom) {
      const customReg = JSON.parse(fs.readFileSync(foundCustom, "utf8"));
      assetsRegistry = assetsRegistry || {};
      for (const sec of ["poses", "exprs", "shots", "bgPalettes", "props"]) {
        if (customReg[sec] && typeof customReg[sec] === "object") {
          assetsRegistry[sec] = { ...(assetsRegistry[sec] || {}), ...customReg[sec] };
        }
      }
      console.log("[INFO] Merged custom_assets.json:", foundCustom);
    }
  }

  const fps = meta.fps || 30;
  const frameStep = isPreview ? 2 : 1;
  const outFps = fps / frameStep;
  const voDurationSec = Number(meta.voDurationSec);
  const totalFrames = Math.round(voDurationSec * fps);
  const rawVideoPath = path.join(outDir, "visual_raw.mp4");

  const browser = await chromium.launch({ headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const context = await browser.newContext({ viewport: { width: 540, height: 960 }, deviceScaleFactor: isPreview ? 1 : 2 });
  const page = await context.newPage();
  await page.addInitScript(() => { window.__MASTERBASE_HEADLESS__ = true; });
  await page.goto("file://" + htmlPath, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);

  await page.evaluate(() => {
    document.body.style.margin = "0";
    document.body.style.overflow = "hidden";
    const stage = document.getElementById("stage");
    Object.assign(stage.style, { position: "fixed", top: "0", left: "0", width: "540px", height: "960px", zIndex: "99999" });
  });

  const validation = await page.evaluate(bundle => {
    window.initEpisode(bundle);
    return window.validateSyncIntegrity();
  }, {
    episodeNum: meta.episodeNum, episodeTitle: meta.episodeTitle,
    script: scriptMd, srt: srtText, words: wordsJson,
    audioEnvelope, voDurationSec, subtitleMode, assetsRegistry
  });

  if (!validation.ok) {
    console.error("[FATAL] Sync Integrity Gate GAGAL:", validation.errors);
    await browser.close();
    process.exit(1);
  }

  const ffmpeg = spawn("ffmpeg", [
    "-y", "-f", "image2pipe", "-vcodec", "png", "-r", String(outFps), "-i", "-",
    "-c:v", "libx264", "-preset", isPreview ? "ultrafast" : "fast",
    "-crf", isPreview ? "28" : "16", "-pix_fmt", "yuv420p", rawVideoPath
  ], { stdio: ["pipe", "inherit", "inherit"] });

  const stageHandle = await page.$("#stage");
  for (let frameIdx = 0; frameIdx < totalFrames; frameIdx += frameStep) {
    await page.evaluate(({ f, rate }) => window.renderFrameAt(f, rate), { f: frameIdx, rate: fps });
    const pngBuf = await stageHandle.screenshot({ type: "png" });
    if (!ffmpeg.stdin.write(pngBuf)) await new Promise(r => ffmpeg.stdin.once("drain", r));
  }

  ffmpeg.stdin.end();
  await new Promise((resolve, reject) => ffmpeg.on("close", c => c === 0 ? resolve() : reject(new Error(`FFmpeg exit ${c}`))));
  await browser.close();
  console.log(`[OK] Render (${mode}) selesai: ${Math.ceil(totalFrames / frameStep)} frame -> ${rawVideoPath}`);
})();
