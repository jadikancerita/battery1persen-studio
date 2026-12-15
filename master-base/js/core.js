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
    const isFreeze = p.motion === "freeze";
    const nod = isFreeze ? { droop: 0, snap: 0 } : MB.computeMicroSleepNod(tAudio, p.nodAmp ?? 1.0, Boolean(activeCue) && env.open >= 0.14);

    const ph = tAudio * 2.05, br = isFreeze ? 0 : Math.sin(ph);
    const ex = isFreeze ? 5 : (p.motion === "waddle" ? Math.sin(ph * 2.1) * 14 : (p.motion === "sway" ? Math.sin(ph * 1.7) * 8 : 0));
    const ey = isFreeze ? -3 : (p.motion === "waddle" ? -Math.abs(Math.cos(ph * 2.1)) * 5 : (p.motion === "hover" ? Math.sin(ph * 1.45) * 5 : (p.motion === "nod_resign" ? Math.sin(ph * 0.85) * 3.4 : br * 2.2)));
    const resignTilt = p.motion === "nod_resign" ? Math.sin(ph * 0.85) * 0.032 : (p.motion === "look_glance" ? Math.sin(ph * 1.15) * 0.018 : 0);

    const cx = sp.x.step(254 + ex, dt);
    const cy = sp.y.step(542 + (p.yOffset || 0) + ey + nod.droop * 6.5 - nod.snap * 2.5, dt);
    const tilt = sp.tilt.step((p.tilt || 0) + br * 0.012 + resignTilt + nod.droop * 0.075 - nod.snap * 0.03, dt);
    const slouch = sp.slouch.step((p.slouchH || 8) + nod.droop * 5, dt);
    const sit = sp.sit.step(p.sitBlend || 0, dt), sprawl = sp.sprawl.step(p.sprawlBlend || 0, dt), fly = sp.fly.step(p.flyHeight || 0, dt);
    const wingAng = sp.wingAng.step((p.wingAngle ?? 0.22) + br * 0.04, dt), wingDroop = sp.wingDroop.step(p.wingDroop ?? 0.1, dt);

    const tLid = exObj?.lidDrop ?? p.lidDrop ?? 0.74;
    const tPupil = exObj?.pupilR ?? p.pupilR ?? 4.5;
    const glanceX = p.motion === "look_glance" ? Math.sin(ph * 1.35) * 1.8 : 0;
    const tLookX = (exObj?.eyeLookX ?? p.eyeLookX ?? 0) + glanceX;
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

    MB.drawProps(ctx, REGISTRY, refCue.prop || "none", { stage: { x: 0, y: 0 }, ground: { x: cx, y: groundY }, body: { x: cx, y: cy }, head: { x: cx, y: headY }, time: tAudio, frame: frameIdx, cueStart: Number(refCue.start || 0) });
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
