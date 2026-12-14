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
    const prm = l.match(/\[PROP:\s*([^\]]+)\]/i); if (prm) prop = prm[1].trim().toLowerCase();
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
