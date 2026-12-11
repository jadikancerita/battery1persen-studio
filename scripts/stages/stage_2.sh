#!/usr/bin/env bash
set -Eeuo pipefail

# 2A. Tambahkan kamus preset 'exprs' ke master-base/assets_library.json (tanpa mengubah poses lama)
python3 - << 'PY_2A'
import json, pathlib

reg_path = pathlib.Path("master-base/assets_library.json")
reg = json.loads(reg_path.read_text(encoding="utf-8"))

expr_presets = {
    "neutral": {},
    "confident": {"lidDrop": 0.42, "pupilR": 4.8, "eyeLookX": 1.0, "eyeLookY": 0.5, "earDroop": 0.05, "smile": 0.72, "browMode": "raised"},
    "embarrassed": {"lidDrop": 0.68, "pupilR": 5.2, "eyeLookX": -3.2, "eyeLookY": 3.4, "earDroop": 0.58, "smile": 0.18, "browMode": "sad_tilt"},
    "shocked": {"lidDrop": 0.22, "pupilR": 5.5, "eyeLookX": 0.0, "eyeLookY": 0.0, "earDroop": 0.0, "smile": 0.05, "browMode": "raised"},
    "deadpan": {"lidDrop": 0.78, "pupilR": 4.3, "eyeLookX": 0.0, "eyeLookY": 2.2, "earDroop": 0.35, "smile": 0.12, "browMode": "flat"},
    "smug": {"lidDrop": 0.52, "pupilR": 4.6, "eyeLookX": 2.0, "eyeLookY": 1.0, "earDroop": 0.10, "smile": 0.68, "browMode": "curious"},
    "sad": {"lidDrop": 0.82, "pupilR": 4.5, "eyeLookX": 0.0, "eyeLookY": 3.5, "earDroop": 0.62, "smile": 0.10, "browMode": "sad_tilt"},
    "panic": {"lidDrop": 0.28, "pupilR": 5.4, "eyeLookX": -2.0, "eyeLookY": 1.5, "earDroop": 0.12, "smile": 0.05, "browMode": "furrowed"},
    "sleepy_heavy": {"lidDrop": 0.88, "pupilR": 4.2, "eyeLookX": 0.0, "eyeLookY": 3.8, "earDroop": 0.55, "smile": 0.20, "browMode": "sleepy"},
}

reg.setdefault("exprs", {})
for k, v in expr_presets.items():
    reg["exprs"].setdefault(k, v)

reg_path.write_text(json.dumps(reg, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
print("[OK] assets_library.json: kamus preset 'exprs' siap.")
PY_2A

# 2B. Perbarui master-base/js/parser.js (parse EXPR/EMOTION + alignCuesToDirs berbasis waktu & teks dialog)
cat << 'PARSER_EOF' > master-base/js/parser.js
window.MB = window.MB || {};

MB.BG_PALETTES = {
  warm_cream: [245, 224, 152],
  warm_gold: [247, 220, 111],
  lavender_night: [212, 198, 228],
  soft_mint: [186, 224, 202],
  peach_afternoon: [242, 204, 165],
  sage_morning: [212, 228, 188]
};

MB.DEFAULT_REGISTRY = {
  poses: {
    bungkuk_lelah: { yOffset: 13, tilt: 0.075, slouchH: 20, sitBlend: 0, sprawlBlend: 0, flyHeight: 0, wingAngle: 0.08, wingDroop: 0.44, lidDrop: 0.80, pupilR: 4.4, eyeLookX: 0, eyeLookY: 3.0, earDroop: 0.48, smile: 0.28, browMode: "empathetic", armPose: "heavy_droop", legPose: "stand", tailPose: "drag_ground", nodAmp: 1.35 },
    berdiri: { yOffset: 0, tilt: 0.0, slouchH: 0, sitBlend: 0, sprawlBlend: 0, flyHeight: 0, wingAngle: 0.22, wingDroop: 0.0, lidDrop: 0.72, pupilR: 4.6, eyeLookX: 0, eyeLookY: 2.0, earDroop: 0.15, smile: 0.45, browMode: "sleepy", armPose: "droop", legPose: "stand", tailPose: "lazy", nodAmp: 1.0 }
  },
  exprs: {},
  shots: { medium_follow: { zoom: 1.04, anchor: "body", panX: 0, panY: 0, tiltAmp: 0.006, dolly: 0.02 } },
  props: { none: [] },
  bgPalettes: { ...MB.BG_PALETTES }
};

MB.cleanText = r => String(r || "").toLowerCase().replace(/[-–—]/g, " ").replace(/[^a-z0-9\s]/g, "").replace(/\s+/g, " ").trim();

MB.parseTs = ts => {
  const m = String(ts || "").trim().match(/^(\d{2}):(\d{2}):(\d{2})[,.](\d{3})$/);
  return m ? (+m[1] * 3600 + +m[2] * 60 + +m[3] + +m[4] / 1000) : 0;
};

MB.parseSrt = srtText => {
  return String(srtText || "").trim().split(/\r?\n\s*\r?\n/).map((b, idx) => {
    const lines = b.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const tm = lines[1] && lines[1].match(/^(\d{2}:\d{2}:\d{2}[,.]\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2}[,.]\d{3})/);
    if (!tm) return null;
    return Object.freeze({
      index: idx + 1,
      start: +MB.parseTs(tm[1]).toFixed(3),
      end: +MB.parseTs(tm[2]).toFixed(3),
      text: MB.cleanText(lines.slice(2).join(" "))
    });
  }).filter(Boolean);
};

MB.parseDirs = (mdText, customPalettes = {}) => {
  const palettes = { ...MB.BG_PALETTES, ...(customPalettes || {}) };
  let pose = "bungkuk_lelah", expr = "", shot = "medium_follow", prop = "none", bg = palettes.warm_cream;
  const out = [];
  for (const raw of String(mdText || "").split(/\r?\n/)) {
    const l = raw.trim();
    if (!l) continue;
    const pm = l.match(/\[POSE:\s*([a-z0-9_]+)\]/i); if (pm) pose = pm[1].toLowerCase();
    const exm = l.match(/\[(?:EXPR|EMOTION):\s*([a-z0-9_]+)(?:[^\]]*)\]/i); if (exm) expr = exm[1].toLowerCase();
    const sm = l.match(/\[SHOT:\s*([a-z0-9_]+)\]/i); if (sm) shot = sm[1].toLowerCase();
    const prm = l.match(/\[PROP:\s*([a-z0-9_]+)\]/i); if (prm) prop = prm[1].toLowerCase();
    const bm = l.match(/\[BG:\s*([a-z0-9_]+)\]/i); if (bm && palettes[bm[1].toLowerCase()]) bg = palettes[bm[1].toLowerCase()];
    const noTags = l.replace(/\[[^\]]+\]/g, " ");
    for (const qm of noTags.matchAll(/"([^"]+)"/g)) {
      if (qm[1].trim()) out.push({ pose, expr, shot, prop, bg, text: MB.cleanText(qm[1]) });
    }
  }
  return out.length ? out : [{ pose, expr, shot, prop, bg, text: "" }];
};

MB.alignCuesToDirs = (rawCues, dirs) => {
  if (!dirs || !dirs.length) return rawCues.map(c => Object.freeze({ ...c }));
  if (dirs.length === 1) return rawCues.map(c => Object.freeze({ ...c, ...dirs[0] }));

  const dirTokens = dirs.map(d => (d.text || "").split(" ").filter(Boolean));
  const dirWeights = dirTokens.map(toks => Math.max(1, toks.length));
  const totalDirW = dirWeights.reduce((a, b) => a + b, 0);
  const cumDir = [];
  let accD = 0;
  for (const w of dirWeights) {
    cumDir.push(accD / totalDirW);
    accD += w;
  }

  const cueTokens = rawCues.map(c => (c.text || "").split(" ").filter(Boolean));
  const cueWeights = cueTokens.map(toks => Math.max(1, toks.length));
  const totalCueW = cueWeights.reduce((a, b) => a + b, 0);

  let curIdx = 0;
  let accC = 0;
  return rawCues.map((c, i) => {
    const midProg = (accC + cueWeights[i] * 0.5) / Math.max(1, totalCueW);
    accC += cueWeights[i];

    let baseIdx = 0;
    for (let j = 0; j < cumDir.length; j++) {
      if (midProg >= cumDir[j]) baseIdx = j;
    }

    const cToks = cueTokens[i];
    const winStart = curIdx;
    const winEnd = Math.min(dirs.length - 1, Math.max(curIdx + 2, baseIdx + 1));
    let bestIdx = Math.max(curIdx, baseIdx);
    let bestScore = 0;

    if (cToks.length) {
      for (let j = winStart; j <= winEnd; j++) {
        const dSet = new Set(dirTokens[j]);
        if (!dSet.size) continue;
        let hits = 0;
        for (const t of cToks) if (dSet.has(t)) hits++;
        const score = hits / cToks.length;
        if (score >= 0.34 && score > bestScore) {
          bestScore = score;
          bestIdx = j;
        }
      }
    }

    curIdx = bestIdx;
    const { text: _dirText, ...dirProps } = dirs[bestIdx];
    return Object.freeze({ ...c, ...dirProps });
  });
};
PARSER_EOF

# 2C. Perluas browMode di master-base/js/character.js dengan verifikasi baris target
python3 - << 'PY_2C'
import pathlib, sys

p = pathlib.Path("master-base/js/character.js")
txt = p.read_text(encoding="utf-8")
old = 'const browDy = p.browMode === "curious" ? (side === 1 ? -5 : -2) : (p.browMode === "empathetic" ? -3 * side : (p.browMode === "warm" ? -2 : 0));'
new = 'const browDy = p.browMode === "curious" ? (side === 1 ? -5 : -2) : (p.browMode === "empathetic" || p.browMode === "sad_tilt" ? -3 * side : (p.browMode === "warm" ? -2 : (p.browMode === "raised" ? -5 : (p.browMode === "furrowed" ? 3 * side : (p.browMode === "flat" ? 1.5 : 0)))));'
if old not in txt:
    print("[ERR] Target browDy tidak ditemukan di master-base/js/character.js", file=sys.stderr)
    sys.exit(1)
p.write_text(txt.replace(old, new, 1), encoding="utf-8")
print("[OK] character.js: browMode ekspresi terhubung.")
PY_2C

# 2D. Perbarui master-base/js/core.js (pakai MB.alignCuesToDirs + ekspresi refCue.expr)
cat << 'CORE_EOF' > master-base/js/core.js
(() => {
  const canvas = document.getElementById("stage");
  const ctx = canvas.getContext("2d");
  const W = 540, H = 960;

  if (window.__MASTERBASE_HEADLESS__) {
    const pc = document.getElementById("previewControls");
    if (pc) pc.style.display = "none";
  }

  let REGISTRY = { ...MB.DEFAULT_REGISTRY };
  const state = { voDurationSec: 10, cues: [], dirs: [], words: [], env: [], subtitleMode: "clean_srt" };
  const sp = {
    x: new MB.Spring(254), y: new MB.Spring(542), tilt: new MB.Spring(0.02), slouch: new MB.Spring(8),
    sit: new MB.Spring(0), sprawl: new MB.Spring(0), fly: new MB.Spring(0),
    wingAng: new MB.Spring(0.22), wingDroop: new MB.Spring(0.1),
    lid: new MB.Spring(0.75), pupil: new MB.Spring(4.5), lx: new MB.Spring(0), ly: new MB.Spring(2.4),
    ear: new MB.Spring(0.2), smile: new MB.Spring(0.35)
  };
  let curBg = [245, 224, 152], cam = { zoom: 1, panX: 0, panY: 0, tilt: 0 };

  window.getTotalFrames = (fps = 30) => Math.round(Number(state.voDurationSec || 10) * fps);

  window.validateSyncIntegrity = () => {
    const errors = [];
    if (!(state.voDurationSec > 0)) errors.push("voDurationSec invalid");
    if (!state.cues.length) errors.push("SRT kosong");
    state.cues.forEach((c, i) => {
      if (c.end <= c.start) errors.push(`Cue #${c.index} durasi <= 0`);
      if (i > 0 && c.start + 0.001 < state.cues[i - 1].end) errors.push(`Cue #${c.index} overlap`);
      if (/[A-Z.,?!:;]/.test(c.text)) errors.push(`Cue #${c.index} ada huruf besar/tanda baca`);
    });
    if (state.cues.length && state.cues[state.cues.length - 1].end > state.voDurationSec + 0.05) errors.push("Cue akhir lewat VO");
    return { ok: errors.length === 0, errors };
  };

  window.initEpisode = bundle => {
    if (bundle.assetsRegistry) {
      REGISTRY = {
        poses: { ...MB.DEFAULT_REGISTRY.poses, ...(bundle.assetsRegistry.poses || {}) },
        exprs: { ...MB.DEFAULT_REGISTRY.exprs, ...(bundle.assetsRegistry.exprs || {}) },
        shots: { ...MB.DEFAULT_REGISTRY.shots, ...(bundle.assetsRegistry.shots || {}) },
        props: { ...MB.DEFAULT_REGISTRY.props, ...(bundle.assetsRegistry.props || {}) },
        bgPalettes: { ...MB.BG_PALETTES, ...(bundle.assetsRegistry.bgPalettes || {}) }
      };
    }
    state.voDurationSec = Number(bundle.voDurationSec || 10);
    state.dirs = MB.parseDirs(bundle.script, REGISTRY.bgPalettes);
    state.words = (bundle.words || []).map(w => Object.freeze({ word: MB.cleanText(w.word), start: +w.start, end: +w.end }));
    state.env = bundle.audioEnvelope || [];
    state.subtitleMode = bundle.subtitleMode || "clean_srt";

    const hdr = document.getElementById("headerTitle");
    if (hdr && bundle.episodeNum) hdr.textContent = `battery1persen · #${bundle.episodeNum} ${bundle.episodeTitle || ""}`.trim();

    const rawCues = MB.parseSrt(bundle.srt);
    state.cues = MB.alignCuesToDirs(rawCues, state.dirs);
    return window.validateSyncIntegrity();
  };

  window.renderFrameAt = (frameIdx, fps = 30) => {
    const dt = 1 / fps, tAudio = frameIdx * dt;
    const activeCue = state.cues.find(c => tAudio >= c.start && tAudio <= c.end) || null;
    const refCue = activeCue || [...state.cues].reverse().find(c => tAudio >= c.start) || state.cues[0] || { pose: "bungkuk_lelah", expr: "", shot: "medium_follow", prop: "none", bg: [245, 224, 152] };

    for (let c = 0; c < 3; c++) curBg[c] = MB.lerp(curBg[c], refCue.bg[c], 0.08);
    ctx.fillStyle = `rgb(${Math.round(curBg[0])},${Math.round(curBg[1])},${Math.round(curBg[2])})`;
    ctx.fillRect(0, 0, W, H);

    const p = REGISTRY.poses[refCue.pose] || Object.values(REGISTRY.poses)[0];
    const exObj = (refCue.expr && REGISTRY.exprs && REGISTRY.exprs[refCue.expr]) ? REGISTRY.exprs[refCue.expr] : null;
    const env = state.env[frameIdx] || { open: 0, shape: "closed" };
    const nod = MB.computeMicroSleepNod(tAudio, p.nodAmp ?? 1.0, Boolean(activeCue) && env.open >= 0.14);

    const ph = tAudio * 2.05, br = Math.sin(ph);
    const ex = p.motion === "waddle" ? Math.sin(ph * 2.1) * 14 : (p.motion === "sway" ? Math.sin(ph * 1.7) * 8 : 0);
    const ey = p.motion === "waddle" ? -Math.abs(Math.cos(ph * 2.1)) * 5 : (p.motion === "hover" ? Math.sin(ph * 1.45) * 5 : br * 2.2);

    const cx = sp.x.step(254 + ex, dt);
    const cy = sp.y.step(542 + (p.yOffset || 0) + ey + nod.droop * 6.5 - nod.snap * 2.5, dt);
    const tilt = sp.tilt.step((p.tilt || 0) + br * 0.012 + nod.droop * 0.075 - nod.snap * 0.03, dt);
    const slouch = sp.slouch.step((p.slouchH || 8) + nod.droop * 5, dt);
    const sit = sp.sit.step(p.sitBlend || 0, dt), sprawl = sp.sprawl.step(p.sprawlBlend || 0, dt), fly = sp.fly.step(p.flyHeight || 0, dt);
    const wingAng = sp.wingAng.step((p.wingAngle ?? 0.22) + br * 0.04, dt), wingDroop = sp.wingDroop.step(p.wingDroop ?? 0.1, dt);

    const tLid = exObj?.lidDrop ?? p.lidDrop ?? 0.74;
    const tPupil = exObj?.pupilR ?? p.pupilR ?? 4.5;
    const tLookX = exObj?.eyeLookX ?? p.eyeLookX ?? 0;
    const tLookY = exObj?.eyeLookY ?? p.eyeLookY ?? 2.4;
    const tEar = exObj?.earDroop ?? p.earDroop ?? 0.2;
    const tSmile = exObj?.smile ?? p.smile ?? 0.35;
    const activeBrow = exObj?.browMode || p.browMode || "sleepy";

    const lid = sp.lid.step(tLid, dt), pupilR = sp.pupil.step(tPupil, dt);
    const lookX = sp.lx.step(tLookX, dt), lookY = sp.ly.step(tLookY, dt);
    const ear = sp.ear.step(tEar + nod.droop * 0.14, dt), smile = sp.smile.step(tSmile, dt);

    const s = REGISTRY.shots[refCue.shot] || REGISTRY.shots.medium_follow;
    const headY = cy - (230 - slouch) * 0.16;
    const ax = (s.anchor === "head" || s.anchor === "floor" || s.anchor === "body") ? cx : 254;
    const ay = s.anchor === "head" ? headY : (s.anchor === "floor" ? 640 : (s.anchor === "body" ? cy : 540));
    const prog = activeCue ? Math.max(0, Math.min(1, (tAudio - activeCue.start) / Math.max(0.2, activeCue.end - activeCue.start))) : 0;

    cam.zoom = MB.lerp(cam.zoom, (s.zoom || 1) + (s.dolly || 0) * prog, 0.08);
    cam.panX = MB.lerp(cam.panX, (s.panX || 0) + (254 - ax) * (s.anchor === "head" ? 0.5 : 0), 0.08);
    cam.panY = MB.lerp(cam.panY, s.anchor === "head" ? Math.max(s.panY || 0, 560 - headY) : (s.panY || 0), 0.08);
    cam.tilt = MB.lerp(cam.tilt, Math.sin(ph * 0.6) * (s.tiltAmp || 0), 0.06);

    ctx.save();
    ctx.translate(ax + cam.panX, ay + cam.panY); ctx.rotate(cam.tilt); ctx.scale(cam.zoom, cam.zoom); ctx.translate(-ax, -ay);

    const groundY = 708, shadowScale = Math.max(0.55, 1 - fly / 160);
    ctx.fillStyle = `rgba(29,27,25,${(0.14 * shadowScale).toFixed(3)})`;
    ctx.beginPath(); ctx.ellipse(cx, groundY, 96 * (1 + sprawl * 0.3) * shadowScale, 15 * shadowScale, 0, 0, Math.PI * 2); ctx.fill();
    MB.drawCleanInkLine(ctx, cx - 98 * shadowScale, groundY + 1, cx + 104 * shadowScale, groundY, { width: 3.3, color: `rgba(29,27,25,${(0.52 * shadowScale).toFixed(3)})`, amp: 1.15, overshoot: 4.0, seed: 91 });

    ctx.font = '15px "Patrick Hand", cursive'; ctx.fillStyle = "rgba(29,27,25,0.42)"; ctx.textAlign = "center"; ctx.fillText("@jadikancerita", 254, 754);

    const bw = 152 + sprawl * 10, bh = 230 - slouch, bx = -bw / 2, by = -bh / 2;
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(tilt);

    MB.drawWings(ctx, bx, bw, by + bh * 0.43, wingAng, wingDroop, refCue.pose === "ngambang_pasrah");
    MB.drawTail(ctx, bx + bw - 8, by + bh * 0.78, p.tailPose || "lazy", ph);
    MB.drawEarsAndCap(ctx, by, ear);

    MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(bx, by, bw, bh, 26, 14, 1.05), { width: 5.4, fill: "#fffdf6", overshoot: 4.5 });
    MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(bx + 1.6, by + 1.6, bw - 3.2, bh - 3.2, 25, 29, 1.55), { width: 1.85, color: "rgba(29,27,25,0.36)", overshoot: 3.2 });

    const barX = bx + 14, barY = by + bh - 35, barW = bw - 28, pulse = 0.56 + 0.30 * Math.sin(ph * 1.2);
    ctx.fillStyle = `rgba(222,72,62,${pulse.toFixed(2)})`; ctx.beginPath(); ctx.roundRect(barX, barY, barW, 22, 8); ctx.fill();
    MB.drawCleanInkLine(ctx, barX + 2, barY - 4, barX + barW - 2, barY - 4, { width: 2.1, color: "rgba(29,27,25,0.42)", amp: 0.6, overshoot: 1.6, seed: 48 });
    ctx.font = 'bold 24px "Patrick Hand", cursive'; ctx.fillStyle = `rgba(185,42,35,${pulse.toFixed(2)})`; ctx.textAlign = "center"; ctx.textBaseline = "bottom"; ctx.fillText("1%", 0, barY - 5);

    MB.drawFace(ctx, by + bh * 0.36, { lidDrop: lid, pupilR, eyeLookX: lookX, eyeLookY: lookY, browMode: activeBrow, smile, mouthOpen: env.open, mouthShape: env.shape, phase: ph, nodDroop: nod.droop });
    MB.drawLimbs(ctx, bx, bw, bh, sit, sprawl, p.armPose || "droop", p.legPose || "stand", ph);
    ctx.restore();

    MB.drawProps(ctx, REGISTRY, refCue.prop || "none", { stage: { x: 0, y: 0 }, ground: { x: cx, y: groundY }, body: { x: cx, y: cy }, head: { x: cx, y: headY } });
    ctx.restore();

    MB.drawSubtitle(ctx, activeCue, state.words, tAudio, state.subtitleMode);
  };

  if (!window.__MASTERBASE_HEADLESS__) {
    window.initEpisode({
      episodeNum: "014", episodeTitle: "Pratinjau Modular", voDurationSec: 6.0,
      script: '[POSE: bungkuk_lelah] [SHOT: medium_follow] [PROP: none] [BG: warm_cream]\n"daya tinggal satu persen"',
      srt: "1\n00:00:00,200 --> 00:00:03,800\ndaya tinggal satu persen\n"
    });
    let simFrame = 0, playing = false, timer = null;
    window.renderFrameAt(0, 30);
    document.getElementById("btnSim")?.addEventListener("click", () => {
      playing = !playing;
      document.getElementById("btnSim").textContent = playing ? "⏸ Pause" : "▶ Test Simulasi";
      if (playing) timer = setInterval(() => { simFrame = (simFrame + 1) % 180; window.renderFrameAt(simFrame, 30); }, 1000 / 30);
      else clearInterval(timer);
    });
    document.getElementById("btnReset")?.addEventListener("click", () => { simFrame = 0; window.renderFrameAt(0, 30); });
  }
})();
CORE_EOF

# 2E. Selaraskan pemetaan directive & mode word_pill di pipeline & workflow
python3 - << 'PY_2E'
import pathlib, sys

ad_path = pathlib.Path("pipeline/5_5_audio_designer.py")
ad_src = ad_path.read_text(encoding="utf-8")
old_ad = 'dir_lines = [l.strip() for l in script_md.splitlines() if l.strip().startswith("[")]'
new_ad = '''dir_lines = []
_cur_tag = ""
for _raw in script_md.splitlines():
    _s = _raw.strip()
    if _s.startswith("[POSE:"):
        _cur_tag = _s
    elif _s.startswith('"') and _s.endswith('"') and len(_s) > 2:
        dir_lines.append(_cur_tag)'''
if old_ad not in ad_src:
    print("[ERR] Target dir_lines tidak ditemukan di pipeline/5_5_audio_designer.py", file=sys.stderr)
    sys.exit(1)
ad_path.write_text(ad_src.replace(old_ad, new_ad, 1), encoding="utf-8")

rf_path = pathlib.Path("pipeline/4_render_frames.js")
rf_src = rf_path.read_text(encoding="utf-8")
if 'const subtitleMode = args.submode || "clean_srt";' not in rf_src:
    print("[ERR] Target subtitleMode tidak ditemukan di pipeline/4_render_frames.js", file=sys.stderr)
    sys.exit(1)
rf_path.write_text(rf_src.replace('const subtitleMode = args.submode || "clean_srt";', 'const subtitleMode = args.submode || "word_pill";', 1), encoding="utf-8")

wf_path = pathlib.Path(".github/workflows/produce-episode.yml")
wf_src = wf_path.read_text(encoding="utf-8")
if '--submode "clean_srt"' not in wf_src:
    print("[ERR] Target --submode clean_srt tidak ditemukan di produce-episode.yml", file=sys.stderr)
    sys.exit(1)
wf_path.write_text(wf_src.replace('--submode "clean_srt"', '--submode "word_pill"', 1), encoding="utf-8")

print("[OK] 5_5_audio_designer.py, 4_render_frames.js, & produce-episode.yml diselaraskan (word_pill aktif).")
PY_2E
