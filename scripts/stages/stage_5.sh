#!/usr/bin/env bash
set -Eeuo pipefail

# 5A. Tulis Naskah Final Episode 020 (Dadah Salah Alamat) ke episodes/ep020/script.md
mkdir -p episodes/ep020
cat << 'SCRIPT_EOF' > episodes/ep020/script.md
EPISODE: 020
TITLE: Dadah Salah Alamat
TARGET DURATION: 18-28s
VOICE CHARACTER: Riko — pria Indonesia awal 20-an, santai, deadpan ringan, sempat panik malu lalu pasrah total.

## Segmen 1 — Lambaian Maut & Kejutan Salah Alamat
[POSE: melambai_pede] [EXPR: confident] [SHOT: medium] [PROP: parkiran_lambaian] [BG: parkiran_sore]
"lihat orang melambai di parkiran langsung ku balas penuh percaya diri"

[POSE: freeze_kaget] [EXPR: shocked] [SHOT: closeup_face] [PROP: parkiran_salah_alamat] [BG: parkiran_sore]
"ternyata dia dadah ke orang di belakangku"

## Segmen 2 — Upaya Penyelamatan
[POSE: pegang_helm_malu] [EXPR: embarrassed] [SHOT: medium] [PROP: parkiran_helm] [BG: parkiran_sore]
"tangan sudah terlanjur di atas mau turun rasanya kaku banget"

[POSE: pegang_helm_malu] [EXPR: embarrassed] [SHOT: closeup_face] [PROP: parkiran_helm] [BG: parkiran_sore]
"akhirnya ku belokkan ke kepala pura pura benerin helm padahal pas"

## Segmen 3 — Sidang Tengah Malam
[POSE: duduk_overthink] [EXPR: overthinking] [SHOT: dolly_tilt] [PROP: komen_melayang] [BG: lavender_night]
"pulangnya dikira sudah selesai ternyata malah kepikiran sampai tengah malam"

[POSE: duduk_overthink] [EXPR: overthinking] [SHOT: closeup_face] [PROP: komen_melayang] [BG: lavender_night]
"otakku mutar ulang kejadian tadi kayak sidang tanpa pengacara"

## Segmen 4 — Pasrah Total
[POSE: jatuh_kasur_pasrah] [EXPR: resigned] [SHOT: low_floor] [PROP: none] [BG: warm_cream]
"baterai sosial langsung habis total padahal cuma salah dadah doang"

[POSE: jatuh_kasur_pasrah] [EXPR: deadpan] [SHOT: medium] [PROP: none] [BG: warm_cream]
"besok kalau ada yang melambai mending ku anggap lagi ngusir nyamuk"
SCRIPT_EOF
echo "[OK] episodes/ep020/script.md ditulis (4 segmen, 8 dialog, target 18-28 detik)."

# 5B. Aktifkan renderer properti vektor kustom (custom_assets.json) di master-base/js/stage.js
python3 - << 'PY_5B'
import pathlib, sys

stage_path = pathlib.Path("master-base/js/stage.js")
src = stage_path.read_text(encoding="utf-8")
anchor = "    return origDrawProps(ctx, registry, propName, anchors);"
if anchor not in src:
    print("[ERR] Anchor origDrawProps tidak ditemukan di master-base/js/stage.js", file=sys.stderr)
    sys.exit(1)

vector_renderer = '''    const customShapes = registry?.props?.[propName];
    if (Array.isArray(customShapes) && customShapes.length > 0) {
      ctx.save();
      customShapes.forEach((sh, idx) => {
        const ref = anchors?.[sh.anchor || "body"] || body;
        const bobY = sh.floatAmp ? Math.sin(t * (sh.floatFreq || 2.2) + idx) * sh.floatAmp : 0;
        const cw = Math.min(Number(sh.w || 40), 420), ch = Math.min(Number(sh.h || 30), 456);
        const ox = Math.max(24, Math.min(446 - cw, ref.x + Number(sh.dx || 0)));
        const oy = Math.max(282, Math.min(740 - ch, ref.y + Number(sh.dy || 0) + bobY));
        ctx.save();
        if (sh.fill) ctx.fillStyle = sh.fill;
        if (sh.stroke) {
          ctx.strokeStyle = sh.stroke;
          ctx.lineWidth = Number(sh.lineWidth || 2.8);
        }
        const kind = sh.type || "rect";
        if (kind === "rect") {
          ctx.beginPath();
          ctx.roundRect(ox, oy, Number(sh.w || 40), Number(sh.h || 30), Number(sh.r || 8));
          if (sh.fill) ctx.fill();
          if (sh.stroke) ctx.stroke();
        } else if (kind === "circle") {
          ctx.beginPath();
          ctx.arc(ox, oy, Number(sh.r || 16), 0, Math.PI * 2);
          if (sh.fill) ctx.fill();
          if (sh.stroke) ctx.stroke();
        } else if (kind === "line") {
          MB.drawCleanInkLine(ctx, ox, oy, ref.x + Number(sh.dx2 ?? (Number(sh.dx || 0) + 30)), ref.y + Number(sh.dy2 ?? sh.dy ?? 0) + bobY, {
            width: Number(sh.lineWidth || 3.0),
            color: sh.stroke || "#1d1b19",
            amp: 0.75,
            overshoot: 2.0,
            seed: 200 + idx
          });
        } else if (kind === "text" && sh.text) {
          ctx.font = sh.font || 'bold 16px "Patrick Hand", cursive';
          ctx.fillStyle = sh.fill || "#1d1b19";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(String(sh.text), ox, oy);
        }
        ctx.restore();
      });
      ctx.restore();
      return;
    }
'''

if "const customShapes = registry?.props?.[propName];" not in src:
    src = src.replace(anchor, vector_renderer + anchor, 1)
    stage_path.write_text(src, encoding="utf-8")
print("[OK] stage.js: renderer properti vektor kustom (custom_assets.json) aktif.")
PY_5B

# 5C. Verifikasi dukungan --custom-registry & merge custom_assets.json di pipeline/4_render_frames.js
node - << 'JS_5C'
const fs = require("fs");
const p = "pipeline/4_render_frames.js";
let src = fs.readFileSync(p, "utf8");

if (src.includes("loadMergedRegistry")) {
  console.log("[OK] 4_render_frames.js: loadMergedRegistry & --custom-registry sudah aktif.");
  process.exit(0);
}

const targetLine = 'const assetsRegistry = fs.existsSync(registryPath) ? JSON.parse(fs.readFileSync(registryPath, "utf8")) : null;';
if (!src.includes(targetLine)) {
  console.error("[ERR] Pola registry tidak ditemukan di pipeline/4_render_frames.js");
  process.exit(1);
}

const replacement = `let assetsRegistry = fs.existsSync(registryPath) ? JSON.parse(fs.readFileSync(registryPath, "utf8")) : null;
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
  }`;

src = src.replace(targetLine, replacement);
fs.writeFileSync(p, src, "utf8");
console.log("[OK] 4_render_frames.js: dukungan --custom-registry & merge custom_assets.json aktif.");
JS_5C

# 5D. Aktifkan Smart Reusable & Extensible Assets + fallback script episode di pipeline/1_generate_script_vo.py
python3 - << 'PY_5D'
import pathlib, re, sys

p = pathlib.Path("pipeline/1_generate_script_vo.py")
src = p.read_text(encoding="utf-8")

if "VALID_BGS" not in src or 'ap.add_argument("--outdir"' not in src or "args = ap.parse_args()" not in src:
    print("[ERR] Pola VALID_BGS, ap.add_argument('--outdir'), atau ap.parse_args() tidak ditemukan di pipeline/1_generate_script_vo.py", file=sys.stderr)
    sys.exit(1)

if "--custom-registry" not in src:
    src = src.replace(
        'ap.add_argument("--outdir"',
        'ap.add_argument("--custom-registry", default="", help="Path ke custom_assets.json reusable")\n    ap.add_argument("--outdir"',
        1
    )

helper_code = '''
import pathlib as _pathlib

def _resolve_custom_assets_path(custom_arg: str = "", outdir: str = "") -> _pathlib.Path:
    if custom_arg:
        return _pathlib.Path(custom_arg)
    if outdir:
        cand = _pathlib.Path(outdir).resolve().parents[1] / "custom_assets.json"
        if cand.parent.exists():
            return cand
    return _pathlib.Path("workspace/custom_assets.json")


def load_reusable_custom_assets(custom_arg: str = "", outdir: str = "") -> dict:
    cpath = _resolve_custom_assets_path(custom_arg, outdir)
    if not cpath.is_file():
        return {"poses": {}, "exprs": {}, "shots": {}, "bgPalettes": {}, "props": {}}
    try:
        data = json.loads(cpath.read_text(encoding="utf-8"))
    except Exception:
        return {"poses": {}, "exprs": {}, "shots": {}, "bgPalettes": {}, "props": {}}
    for key, target in (("poses", "VALID_POSES"), ("exprs", "VALID_EXPRS"), ("shots", "VALID_SHOTS"), ("props", "VALID_PROPS"), ("bgPalettes", "VALID_BGS")):
        seq = globals().get(target)
        items = data.get(key) or {}
        if isinstance(items, dict) and seq is not None:
            for name in items:
                if name not in seq:
                    if isinstance(seq, set):
                        seq.add(name)
                    elif isinstance(seq, list):
                        seq.append(name)
                    elif isinstance(seq, tuple):
                        globals()[target] = seq + (name,)
                        seq = globals()[target]
    return data


def sync_extensible_tags_to_custom_assets(script_text: str, custom_arg: str = "", outdir: str = "", raw_llm_text: str = "") -> None:
    cpath = _resolve_custom_assets_path(custom_arg, outdir)
    data = load_reusable_custom_assets(custom_arg, outdir)
    changed = False

    m_block = re.search(r"CUSTOM_ASSETS_JSON:\\s*(\\{[\\s\\S]+?\\})\\s*(?:\\n\\n|$)", raw_llm_text or "")
    if m_block:
        try:
            ext = json.loads(m_block.group(1))
            for sec in ("poses", "exprs", "shots", "bgPalettes", "props"):
                if isinstance(ext.get(sec), dict):
                    data.setdefault(sec, {})
                    for k, v in ext[sec].items():
                        if k not in data[sec]:
                            data[sec][k] = v
                            changed = True
        except Exception:
            pass

    base_reg = {}
    base_path = _pathlib.Path("master-base/assets_library.json")
    if base_path.is_file():
        base_reg = json.loads(base_path.read_text(encoding="utf-8"))

    tag_specs = [
        ("poses", r"\\[POSE:\\s*([a-z0-9_]+)\\]", {"yOffset": 4, "tilt": 0.02, "slouchH": 10, "sitBlend": 0, "sprawlBlend": 0, "flyHeight": 0, "wingAngle": 0.2, "wingDroop": 0.15, "lidDrop": 0.72, "pupilR": 4.5, "eyeLookX": 0, "eyeLookY": 2.2, "earDroop": 0.25, "smile": 0.35, "browMode": "sleepy", "armPose": "droop", "legPose": "stand", "tailPose": "lazy", "nodAmp": 1.0}),
        ("exprs", r"\\[(?:EXPR|EMOTION):\\s*([a-z0-9_]+)\\]", {"lidDrop": 0.65, "pupilR": 4.5, "eyeLookX": 0.0, "eyeLookY": 1.8, "earDroop": 0.25, "smile": 0.30, "browMode": "sleepy"}),
        ("shots", r"\\[SHOT:\\s*([a-z0-9_]+)\\]", {"zoom": 1.06, "anchor": "body", "panX": 0, "panY": 0, "tiltAmp": 0.006, "dolly": 0.02}),
        ("bgPalettes", r"\\[BG:\\s*([a-z0-9_]+)\\]", [240, 224, 178]),
        ("props", r"\\[PROP:\\s*([a-z0-9_]+)\\]", [{"type": "rect", "anchor": "body", "dx": 95, "dy": -40, "w": 46, "h": 34, "r": 8, "fill": "rgba(255,253,246,0.92)", "stroke": "#1d1b19"}]),
    ]
    for sec, pat, default_def in tag_specs:
        base_keys = set((base_reg.get(sec) or {}).keys())
        data.setdefault(sec, {})
        for found in re.findall(pat, script_text or "", flags=re.I):
            key = found.lower()
            if key not in base_keys and key not in data[sec]:
                data[sec][key] = default_def
                changed = True

    if changed:
        cpath.parent.mkdir(parents=True, exist_ok=True)
        cpath.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\\n", encoding="utf-8")
        print(f"[INFO] custom_assets.json diperbarui (reusable & extensible): {cpath}")
    load_reusable_custom_assets(custom_arg, outdir)
'''

if "load_reusable_custom_assets" not in src:
    m_bgs = re.search(r"^VALID_BGS\s*=\s*[\{\[\(]", src, flags=re.M)
    if not m_bgs:
        print("[ERR] Pembuka blok VALID_BGS tidak ditemukan", file=sys.stderr)
        sys.exit(1)
    open_ch = src[m_bgs.end() - 1]
    close_ch = {"{": "}", "[": "]", "(": ")"}[open_ch]
    depth = 0
    end_idx = -1
    for idx in range(m_bgs.end() - 1, len(src)):
        ch = src[idx]
        if ch == open_ch:
            depth += 1
        elif ch == close_ch:
            depth -= 1
            if depth == 0:
                end_idx = idx + 1
                break
    if end_idx == -1:
        print("[ERR] Penutup blok VALID_BGS tidak seimbang", file=sys.stderr)
        sys.exit(1)
    src = src[:end_idx] + "\n" + helper_code + src[end_idx:]

hook_after_parse = '''args = ap.parse_args()
    load_reusable_custom_assets(getattr(args, "custom_registry", ""), args.outdir)
    if not getattr(args, "script_file", ""):
        _repo_script = _pathlib.Path(f"episodes/ep{str(args.episode).zfill(3)}/script.md")
        if _repo_script.is_file():
            args.script_file = str(_repo_script)'''

if "load_reusable_custom_assets(getattr(args" not in src:
    src = src.replace("args = ap.parse_args()", hook_after_parse, 1)

norm_target = "script_text = normalize_external_script(raw_script)"
if norm_target in src and "sync_extensible_tags_to_custom_assets(raw_script" not in src:
    src = src.replace(
        norm_target,
        'sync_extensible_tags_to_custom_assets(raw_script, getattr(args, "custom_registry", ""), args.outdir)\n            ' + norm_target,
        1
    )

p.write_text(src, encoding="utf-8")
print("[OK] 1_generate_script_vo.py: mesin reusable/extensible custom_assets.json & fallback script.md aktif.")
PY_5D

# 5E. Hubungkan custom_assets.json pada branch state di .github/workflows/produce-episode.yml
python3 - << 'PY_5E'
import pathlib, sys

wf_path = pathlib.Path(".github/workflows/produce-episode.yml")
src = wf_path.read_text(encoding="utf-8")

fetch_old = '          git archive origin/state "episodes/ep$EP" 2>/dev/null | tar -x -C workspace || true'
fetch_new = '''          git archive origin/state "episodes/ep$EP" 2>/dev/null | tar -x -C workspace || true
          git show origin/state:custom_assets.json > workspace/custom_assets.json 2>/dev/null || true'''

step1_old = '          run_step "1_generate_script_vo" python pipeline/1_generate_script_vo.py --episode "$EP" --topic "$TOPIC" --script-file "$MD_IN" --vo-file "$VO_IN" --outdir "$OUTDIR"'
step1_new = '          run_step "1_generate_script_vo" python pipeline/1_generate_script_vo.py --episode "$EP" --topic "$TOPIC" --script-file "$MD_IN" --vo-file "$VO_IN" --custom-registry "workspace/custom_assets.json" --outdir "$OUTDIR"'

step4_old = '          run_step "4_render_frames" node pipeline/4_render_frames.js --html "master-base/index.html" --registry "master-base/assets_library.json" --outdir "$OUTDIR" --submode "word_pill" --mode "$MODE"'
step4_new = '          run_step "4_render_frames" node pipeline/4_render_frames.js --html "master-base/index.html" --registry "master-base/assets_library.json" --custom-registry "workspace/custom_assets.json" --outdir "$OUTDIR" --submode "word_pill" --mode "$MODE"'

save_old = '          cp workspace/episodes/ep$EP/*.{md,srt,json} "/tmp/state-tree/episodes/ep$EP/" 2>/dev/null || true'
save_new = '''          cp workspace/episodes/ep$EP/*.{md,srt,json} "/tmp/state-tree/episodes/ep$EP/" 2>/dev/null || true
          [ -f workspace/custom_assets.json ] && cp workspace/custom_assets.json /tmp/state-tree/custom_assets.json || true'''

for old, new, label in (
    (fetch_old, fetch_new, "fetch custom_assets.json"),
    (step1_old, step1_new, "step 1 --custom-registry"),
    (step4_old, step4_new, "step 4 --custom-registry"),
    (save_old, save_new, "save custom_assets.json"),
):
    if old not in src and new not in src:
        print(f"[ERR] Pola '{label}' tidak ditemukan di produce-episode.yml", file=sys.stderr)
        sys.exit(1)
    if new not in src:
        src = src.replace(old, new, 1)

wf_path.write_text(src, encoding="utf-8")
print("[OK] produce-episode.yml: sinkronisasi custom_assets.json pada branch state terhubung.")
PY_5E

# 5F. Validasi preflight lokal di main, lalu daftarkan Ep. 020 ke branch state (--no-verify agar pre-push main tidak jalan di worktree state)
bash scripts/preflight.sh

TMP_STATE=$(mktemp -d)
cleanup_state() {
  git worktree remove -f "$TMP_STATE" 2>/dev/null || rm -rf "$TMP_STATE"
}
trap cleanup_state EXIT

git fetch origin state
git worktree add "$TMP_STATE" origin/state
mkdir -p "$TMP_STATE/episodes/ep020"
cp episodes/ep020/script.md "$TMP_STATE/episodes/ep020/input_script.md"
printf '{"episode":"020","stage":"waiting_vo","mode":"preview"}\n' > "$TMP_STATE/episodes/ep020/status.json"
printf '{"ep":"020","stage":"waiting_vo"}\n' > "$TMP_STATE/episodes/_active.json"
[ -f "$TMP_STATE/custom_assets.json" ] || printf '{"poses":{},"exprs":{},"shots":{},"bgPalettes":{},"props":{}}\n' > "$TMP_STATE/custom_assets.json"

(
  cd "$TMP_STATE"
  git config user.name "battery1persen-bot"
  git config user.email "bot@users.noreply.github.com"
  git add episodes/ep020 episodes/_active.json custom_assets.json
  git diff --cached --quiet || (git commit -m "chore(state): stage ep020 script waiting_vo & init custom_assets" && git push --no-verify origin HEAD:state)
)
echo "[OK] Branch state: Ep. #020 terdaftar (waiting_vo) & custom_assets.json siap."
