import argparse, json, os, pathlib, re, subprocess, sys

def extract_catalog_props():
    js = pathlib.Path("master-base/js/props.js").read_text(encoding="utf-8")
    return re.findall(r'"([a-z0-9_]+)"', js.split("const SLOTS")[0])

def render_audit_sheets(props_list, out_dir: pathlib.Path):
    out_dir.mkdir(parents=True, exist_ok=True)
    node_js = out_dir / "_render_audit.js"
    node_js.write_text("""
const fs = require("fs"), path = require("path");
const { chromium } = require("playwright");
(async () => {
  const props = JSON.parse(process.argv[2]), outDir = process.argv[3];
  const reg = JSON.parse(fs.readFileSync("master-base/assets_library.json", "utf8"));
  const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
  const page = await browser.newPage({ viewport: { width: 540, height: 960 } });
  await page.route("**://fonts.gstatic.com/**", r => r.abort());
  await page.goto("file://" + path.resolve("master-base/prototype.html"), { waitUntil: "load" });
  const report = [], cases = [...props.map(p => ({ mode: "single", spec: p })), { mode: "double", spec: props.slice(0, 2).join(" + ") }, { mode: "triple", spec: props.slice(0, 3).join(" + ") }];
  for (let i = 0; i < cases.length; i++) {
    const c = cases[i], frames = [];
    for (const fIdx of [12, 48, 84]) {
      const buf = await page.evaluate(({ spec, fIdx, reg }) => {
        window.initEpisode({ episodeNum: "AUDIT", episodeTitle: "Vision", voDurationSec: 5.0, script: `[POSE: bungkuk_lelah] [SHOT: medium_follow] [PROP: ${spec}] [BG: warm_cream]\\n"audit prop"`, srt: "1\\n00:00:00,000 --> 00:00:05,000\\naudit prop\\n", assetsRegistry: reg });
        window.renderFrameAt(fIdx, 30);
        return document.getElementById("stage").toDataURL("image/png");
      }, { spec: c.spec, fIdx, reg });
      const pngPath = path.join(outDir, `case_${i}_${c.mode}_f${fIdx}.png`);
      fs.writeFileSync(pngPath, Buffer.from(buf.split(",")[1], "base64"));
      frames.push(pngPath);
    }
    report.push({ mode: c.mode, spec: c.spec, frames, animDelta: !fs.readFileSync(frames[0]).equals(fs.readFileSync(frames[2])) });
  }
  await browser.close();
  fs.writeFileSync(path.join(outDir, "pixel_gate.json"), JSON.stringify(report, null, 2));
})();
""", encoding="utf-8")
    subprocess.run(["node", str(node_js), json.dumps(props_list), str(out_dir)], check=True)
    return json.loads((out_dir / "pixel_gate.json").read_text(encoding="utf-8"))

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--sample", type=int, default=8)
    ap.add_argument("--all", action="store_true")
    args = ap.parse_args()
    all_p = extract_catalog_props()
    target = all_p if args.all else all_p[:max(3, args.sample)]
    out_dir = pathlib.Path("workspace/vision_audit")
    cases = render_audit_sheets(target, out_dir)
    failed = [c for c in cases if not c["animDelta"]]
    summary = {"checked": len(cases), "failed_animation": len(failed)}
    (out_dir / "vision_report.json").write_text(json.dumps(summary, indent=2))
    print(json.dumps(summary, indent=2))
    if failed: sys.exit(1)

if __name__ == "__main__": main()
