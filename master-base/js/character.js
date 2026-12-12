window.MB = window.MB || {};

MB.lerp = (a, b, t) => a + (b - a) * t;
const hash = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const jitVal = (seed, amp) => (hash(seed) - 0.5) * 2 * amp;

MB.Spring = class {
  constructor(v) { this.v = v; this.vel = 0; }
  step(t, dt) {
    this.vel = (this.vel + (t - this.v) * 95 * dt) * Math.exp(-13 * dt);
    this.v += this.vel * dt;
    return this.v;
  }
};

MB.drawCleanInkLine = (ctx, x1, y1, x2, y2, opts = {}) => {
  const { width = 5, color = "#1d1b19", amp = 1.0, overshoot = 3.5, seed = 1 } = opts;
  const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1;
  const ux = dx / len, uy = dy / len;
  const sx = x1 - ux * overshoot * 0.45, sy = y1 - uy * overshoot * 0.45;
  const ex = x2 + ux * overshoot * 0.75, ey = y2 + uy * overshoot * 0.75;
  const steps = Math.max(3, Math.round(len / 20));
  ctx.save();
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = "round"; ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(sx + jitVal(seed + 1, amp), sy + jitVal(seed + 2, amp));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    ctx.lineTo(sx + (ex - sx) * t + jitVal(seed + i * 5, amp), sy + (ey - sy) * t + jitVal(seed + i * 9, amp));
  }
  ctx.stroke();
  ctx.restore();
};

MB.getCleanRoundedPts = (x, y, w, h, r, seed = 1, amp = 1.05) => {
  const pts = [], safeR = Math.min(r, w / 2, h / 2);
  const corners = [
    { cx: x + w - safeR, cy: y + safeR, a0: -Math.PI / 2 },
    { cx: x + w - safeR, cy: y + h - safeR, a0: 0 },
    { cx: x + safeR, cy: y + h - safeR, a0: Math.PI / 2 },
    { cx: x + safeR, cy: y + safeR, a0: Math.PI }
  ];
  let idx = 0;
  for (const c of corners) {
    for (let k = 0; k <= 4; k++) {
      const a = c.a0 + (k / 4) * (Math.PI / 2);
      pts.push([c.cx + Math.cos(a) * safeR + jitVal(seed + idx * 3, amp), c.cy + Math.sin(a) * safeR + jitVal(seed + idx * 5, amp)]);
      idx++;
    }
  }
  return pts;
};

MB.strokeCleanPoly = (ctx, pts, opts = {}) => {
  const { width = 5, color = "#1d1b19", fill = null, overshoot = 4.0 } = opts;
  if (pts.length < 2) return;
  ctx.save();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath(); ctx.fill();
  }
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = "round"; ctx.lineJoin = "round";
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    const prev = pts[i - 1], curr = pts[i];
    ctx.quadraticCurveTo(prev[0], prev[1], (prev[0] + curr[0]) / 2, (prev[1] + curr[1]) / 2);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last[0], last[1]); ctx.lineTo(pts[0][0], pts[0][1]);
  const dx = pts[1][0] - pts[0][0], dy = pts[1][1] - pts[0][1], d = Math.hypot(dx, dy) || 1;
  ctx.lineTo(pts[0][0] + (dx / d) * overshoot, pts[0][1] + (dy / d) * overshoot);
  ctx.stroke();
  ctx.restore();
};

MB.drawWings = (ctx, bx, bw, attachY, wingAngle, wingDroop, isAsym) => {
  [-1, 1].forEach((side, idx) => {
    ctx.save();
    ctx.translate(side === -1 ? bx + 4 : bx + bw - 4, attachY + wingDroop * 14);
    ctx.rotate(side * (-wingAngle * ((isAsym && side === 1) ? 0.35 : 1.0) + wingDroop * 0.85));
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.bezierCurveTo(side * 22, -28, side * 44, -18, side * 42, 0);
    ctx.quadraticCurveTo(side * 37, 13, side * 28, 11);
    ctx.quadraticCurveTo(side * 23, 24, side * 11, 19);
    ctx.quadraticCurveTo(side * 4, 17, 0, 12);
    ctx.closePath();
    ctx.fillStyle = "#fffdf6"; ctx.fill();
    ctx.strokeStyle = "#1d1b19"; ctx.lineWidth = 4.4; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.stroke();
    MB.drawCleanInkLine(ctx, side * 9, 1, side * 25, 3, { width: 2.1, color: "rgba(29,27,25,0.45)", amp: 0.45, overshoot: 1.5, seed: 170 + idx });
    ctx.restore();
  });
};

MB.drawEarsAndCap = (ctx, by, earDroop) => {
  MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(-21, by - 15, 42, 17, 5, 51, 0.85), { width: 4.5, fill: "#e8e1d3", overshoot: 3.2 });
  MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(-19.8, by - 13.8, 39.6, 14.6, 4.5, 53, 1.1), { width: 1.5, color: "rgba(29,27,25,0.34)", overshoot: 2.0 });
  [-1, 1].forEach((side, idx) => {
    ctx.save();
    ctx.translate(side * 46, by + 5); ctx.rotate(side * earDroop * 0.58);
    const inX = -side * 16, inY = -3, tipX = side * 12, tipY = -32, outX = side * 20, outY = 3;
    ctx.fillStyle = "#fffdf6";
    ctx.beginPath(); ctx.moveTo(inX, inY); ctx.quadraticCurveTo(tipX * 0.3, tipY * 0.85, tipX, tipY); ctx.quadraticCurveTo(outX * 0.85, tipY * 0.5, outX, outY); ctx.closePath(); ctx.fill();
    MB.drawCleanInkLine(ctx, inX, inY, tipX, tipY, { width: 4.8, amp: 0.9, overshoot: 3.2, seed: 60 + idx });
    MB.drawCleanInkLine(ctx, tipX, tipY, outX, outY, { width: 4.8, amp: 0.9, overshoot: 3.2, seed: 65 + idx });
    ctx.restore();
  });
};

MB.drawTail = (ctx, startX, startY, pose, phase) => {
  let c1x = startX + 28, c1y = startY - 6, c2x = startX + 50, c2y = startY + 24, tipX = startX + 38, tipY = startY + 54;
  if (pose === "flick") { const w = Math.sin(phase * 3.2) * 15; c1y = startY - 20; c2x = startX + 44 + w * 0.4; c2y = startY - 38; tipX = startX + 32 + w; tipY = startY - 60; }
  else if (pose === "metronome") { const s = Math.sin(phase * 2.3) * 24; c1x = startX + 26; c1y = startY - 18; c2x = startX + 36 + s * 0.5; c2y = startY - 40; tipX = startX + 30 + s; tipY = startY - 64; }
  else if (pose === "drag_ground") { c1x = startX + 28; c1y = startY + 28; c2x = startX + 56; c2y = startY + 48; tipX = startX + 82; tipY = startY + 50; }
  else if (pose === "curl_front") { c1x = startX + 28; c1y = startY + 26; c2x = startX + 8; c2y = startY + 52; tipX = startX - 36; tipY = startY + 50; }
  else if (pose === "ready_front") { const s = Math.sin(phase * 1.3) * 6; c1x = startX + 26; c1y = startY + 20; c2x = startX + 18 + s; c2y = startY + 48; tipX = startX - 18 + s; tipY = startY + 50; }
  else { const s = Math.sin(phase * 1.4) * 10; c2x = startX + 48 + s * 0.4; tipX = startX + 36 + s; }
  ctx.save(); ctx.strokeStyle = "#1d1b19"; ctx.lineWidth = 4.8; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(startX, startY); ctx.bezierCurveTo(c1x, c1y, c2x, c2y, tipX, tipY); ctx.stroke();
  ctx.translate(tipX, tipY); ctx.rotate(Math.atan2(tipY - c2y, tipX - c2x));
  MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(0, -7, 14, 14, 3, 70, 0.7), { width: 3.2, fill: "#fffdf6", overshoot: 2.0 });
  MB.drawCleanInkLine(ctx, 14, -3.5, 22, -3.5, { width: 2.6, amp: 0.3, overshoot: 0.8, seed: 71 });
  MB.drawCleanInkLine(ctx, 14, 3.5, 22, 3.5, { width: 2.6, amp: 0.3, overshoot: 0.8, seed: 72 });
  ctx.restore();
};

MB.drawFace = (ctx, eyeY, p) => {
  const isBlinking = (p.phase % 7.6) > 7.25;
  const effLid = Math.min(0.96, isBlinking ? 0.96 : p.lidDrop + p.nodDroop * 0.16);
  [-1, 1].forEach((side, idx) => {
    const ex = side * 33, r = 17;
    ctx.save(); ctx.beginPath(); ctx.arc(ex, eyeY, r, 0, Math.PI * 2); ctx.fillStyle = "#fffdf6"; ctx.fill(); ctx.clip();
    if (effLid < 0.90) { ctx.fillStyle = "#1d1b19"; ctx.beginPath(); ctx.arc(ex + p.eyeLookX, eyeY + p.eyeLookY + 1.5, p.pupilR, 0, Math.PI * 2); ctx.fill(); }
    const lidY = eyeY - r + r * 2 * effLid;
    ctx.fillStyle = "#ece5d5"; ctx.fillRect(ex - r - 2, eyeY - r - 2, r * 2 + 4, (lidY - (eyeY - r - 2)) + 2);
    ctx.restore();
    MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(ex - r, eyeY - r, r * 2, r * 2, r, 80 + idx, 0.85), { width: 3.8, overshoot: 2.2 });
    MB.drawCleanInkLine(ctx, ex - r - 1, lidY, ex + r + 1, lidY + side * 1.2, { width: 3.8, amp: 0.7, overshoot: 2.2, seed: 85 + idx });
    MB.drawCleanInkLine(ctx, ex - 11, eyeY + r + 4, ex + 11, eyeY + r + 4.3, { width: 1.85, color: "rgba(29,27,25,0.44)", amp: 0.55, overshoot: 1.4, seed: 88 + idx });
    MB.drawCleanInkLine(ctx, ex - 8, eyeY + r + 8.5, ex + 8, eyeY + r + 8.2, { width: 1.35, color: "rgba(29,27,25,0.28)", amp: 0.5, overshoot: 1.1, seed: 90 + idx });
    const browDy = p.browMode === "curious" ? (side === 1 ? -5 : -2) : (p.browMode === "empathetic" || p.browMode === "sad_tilt" ? -3 * side : (p.browMode === "warm" ? -2 : (p.browMode === "raised" ? -5 : (p.browMode === "furrowed" ? 3 * side : (p.browMode === "flat" ? 1.5 : 0)))));
    MB.drawCleanInkLine(ctx, ex - 13, eyeY - r - 9 + browDy, ex + 13, eyeY - r - 10 - browDy * 0.5, { width: 3.8, amp: 0.8, overshoot: 1.8, seed: 92 + idx });
    const wx0 = side * 54;
    MB.drawCleanInkLine(ctx, wx0, eyeY + 18, wx0 + side * 16, eyeY + 15, { width: 2.0, color: "rgba(29,27,25,0.55)", amp: 0.5, overshoot: 1.2, seed: 95 + idx });
    MB.drawCleanInkLine(ctx, wx0 - side * 2, eyeY + 25, wx0 + side * 15, eyeY + 26, { width: 2.0, color: "rgba(29,27,25,0.55)", amp: 0.5, overshoot: 1.2, seed: 98 + idx });
  });
  const ny = eyeY + 20, my = ny + 11, openAmt = p.mouthOpen;
  ctx.fillStyle = "#1d1b19"; ctx.beginPath(); ctx.moveTo(-4.5, ny - 2); ctx.lineTo(4.5, ny - 2); ctx.lineTo(0, ny + 3.5); ctx.closePath(); ctx.fill();
  ctx.save(); ctx.strokeStyle = "#1d1b19"; ctx.lineCap = "round";
  if (openAmt < 0.14 || p.mouthShape === "closed") {
    const lift = 3.8 + p.smile * 5; ctx.lineWidth = 3.8;
    ctx.beginPath(); ctx.moveTo(0, ny + 3.5); ctx.lineTo(0, my - 1);
    ctx.moveTo(-13, my - 1); ctx.quadraticCurveTo(-6.5, my + lift, 0, my - 1); ctx.quadraticCurveTo(6.5, my + lift, 13, my - 1); ctx.stroke();
  } else if (p.mouthShape === "midEI") {
    ctx.fillStyle = "#3b2422"; ctx.lineWidth = 3.6; ctx.beginPath(); ctx.ellipse(0, my + 4, 13 + openAmt * 3, 6 + openAmt * 3.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  } else {
    const rx = 10.5 + openAmt * 3.5, ry = 7.5 + openAmt * 7.5;
    ctx.fillStyle = "#3b2422"; ctx.lineWidth = 3.8; ctx.beginPath(); ctx.ellipse(0, my + 5, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    if (ry > 9) { ctx.fillStyle = "#e87a72"; ctx.beginPath(); ctx.ellipse(0, my + 5 + ry * 0.45, rx * 0.55, ry * 0.35, 0, 0, Math.PI); ctx.fill(); }
  }
  ctx.restore();
};

MB.drawLimbs = (ctx, bx, bw, bh, sit, sprawl, armPose, legPose, phase) => {
  const ph = Number(phase) || 0;
  const by = -(Number(bh) || 230) / 2;
  const baseTop = bh / 2 - 4, blend = Math.max(sit, sprawl);
  [-1, 1].forEach((side, idx) => {
    const lx = side * 36, dangleY = legPose === "fly_dangle" ? Math.sin(phase * 3.8 + idx * Math.PI) * 5 : 0;
    const endX = MB.lerp(lx + side * 3, side * (52 + sprawl * 14), blend);
    const endY = MB.lerp(baseTop + 44 + dangleY, baseTop + (14 - sprawl * 4), blend);
    if (blend > 0.25) {
      ctx.save(); ctx.strokeStyle = "#1d1b19"; ctx.lineWidth = 5.4; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(lx, baseTop); ctx.quadraticCurveTo(lx + side * 12, endY + 2, endX, endY); ctx.stroke(); ctx.restore();
    } else {
      MB.drawCleanInkLine(ctx, lx, baseTop, endX, endY, { width: 5.4, amp: 1.0, overshoot: 2.8, seed: 20 + idx });
    }
    MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(endX - 13, endY - 5, 26, 13, 6, 30 + idx, 0.85), { width: 4.2, fill: "#fffdf6", overshoot: 2.2 });
  });
  const shY = -bh / 2 + bh * 0.50, wave = Math.sin(phase * 1.2) * 4.2;
  let lx1 = bx - 22, ly1 = shY + 44 + wave, rx1 = bx + bw + 22, ry1 = shY + 44 - wave;
  if (["wave_hand", "freeze_up", "touch_helmet", "hold_phone", "sprawl_limp"].includes(armPose)) {
    const shY = by + bh * 0.48;
    const ink = { width: 5, color: "#1d1b19", amp: 1.0, overshoot: 2.2, seed: 31 };
    const paw = (hx, hy, seed) => {
      MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(hx - 7, hy - 7, 14, 14, 7, seed, 0.9), { width: 3.8, fill: "#fffdf6", overshoot: 1.8 });
    };
    if (armPose === "wave_hand") {
      const wave = Math.sin(ph * 5.2) * 18;
      const lx = bx - 16, ly = by + bh * 0.74;
      const rx = bx + bw + 34 + wave, ry = by - bh * 0.08;
      MB.drawCleanInkLine(ctx, bx + 6, shY, lx, ly, ink);
      paw(lx, ly, 32);
      MB.drawCleanInkLine(ctx, bx + bw - 6, shY - 2, bx + bw + 26, by + bh * 0.18, { ...ink, seed: 35 });
      MB.drawCleanInkLine(ctx, bx + bw + 26, by + bh * 0.18, rx, ry, { ...ink, seed: 37 });
      paw(rx, ry, 38);
      MB.drawCleanInkLine(ctx, bx + bw + 44 + wave * 0.7, by - bh * 0.12, bx + bw + 52 + wave * 0.7, by - bh * 0.03, { width: 2.2, color: "rgba(29,27,25,0.55)", amp: 0.4, overshoot: 1, seed: 41 });
    } else if (armPose === "freeze_up") {
      const lx = bx - 22, ly = by + bh * 0.34;
      const rx = bx + bw + 28, ry = by + bh * 0.02;
      MB.drawCleanInkLine(ctx, bx + 6, shY, lx, ly, { ...ink, seed: 43 });
      paw(lx, ly, 44);
      MB.drawCleanInkLine(ctx, bx + bw - 6, shY - 2, bx + bw + 24, by + bh * 0.22, { ...ink, seed: 45 });
      MB.drawCleanInkLine(ctx, bx + bw + 24, by + bh * 0.22, rx, ry, { ...ink, seed: 47 });
      paw(rx, ry, 48);
    } else if (armPose === "touch_helmet") {
      const rub = Math.sin(ph * 3.6) * 3.5;
      const lx = bx - 14, ly = by + bh * 0.76;
      const rx = bx + bw * 0.64 + rub, ry = by + 6;
      MB.drawCleanInkLine(ctx, bx + 6, shY + 2, lx, ly, { ...ink, seed: 49 });
      paw(lx, ly, 50);
      MB.drawCleanInkLine(ctx, bx + bw - 6, shY - 2, bx + bw + 24, by + bh * 0.14, { ...ink, seed: 51 });
      MB.drawCleanInkLine(ctx, bx + bw + 24, by + bh * 0.14, rx, ry, { ...ink, seed: 53 });
      paw(rx, ry, 54);
    } else if (armPose === "hold_phone") {
      MB.drawCleanInkLine(ctx, bx + 8, shY + 4, -14, by + bh * 0.56, { ...ink, seed: 55 });
      MB.drawCleanInkLine(ctx, bx + bw - 8, shY + 4, 14, by + bh * 0.56, { ...ink, seed: 59 });
      MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(-13, by + bh * 0.45, 26, 38, 5, 57, 0.8), { width: 3.2, fill: "#2b2d38", overshoot: 1.8 });
      MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(-10, by + bh * 0.47, 20, 31, 3, 58, 0.6), { width: 2.0, fill: "rgba(218, 240, 255, 0.92)", overshoot: 1.2 });
      paw(-14, by + bh * 0.56, 56);
      paw(14, by + bh * 0.56, 60);
    } else if (armPose === "sprawl_limp") {
      const lx = bx - 36, ly = by + bh * 0.78;
      const rx = bx + bw + 36, ry = by + bh * 0.78;
      MB.drawCleanInkLine(ctx, bx + 6, shY + 6, lx, ly, { ...ink, seed: 61 });
      paw(lx, ly, 62);
      MB.drawCleanInkLine(ctx, bx + bw - 6, shY + 6, rx, ry, { ...ink, seed: 63 });
      paw(rx, ry, 64);
    }
    return;
  }

  if (armPose === "prop_chin") { lx1 = -14; ly1 = shY - 16; }
  else if (armPose === "fly_gentle") { lx1 = bx - 24; ly1 = shY + 26 + wave; rx1 = bx + bw + 24; ry1 = shY + 26 - wave; }
  else if (armPose === "heavy_droop") { lx1 = bx - 18; ly1 = shY + 56; rx1 = bx + bw + 18; ry1 = shY + 56; }
  else if (armPose === "salute_weak") { lx1 = bx - 10; ly1 = shY - 18; }
  MB.drawCleanInkLine(ctx, bx + 3, shY, lx1, ly1, { width: 5, amp: 1.1, overshoot: 2.2, seed: 130 });
  MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(lx1 - 7, ly1 - 5, 14, 14, 7, 131, 0.9), { width: 3.8, fill: "#fffdf6", overshoot: 1.8 });
  MB.drawCleanInkLine(ctx, bx + bw - 3, shY, rx1, ry1, { width: 5, amp: 1.1, overshoot: 2.2, seed: 140 });
  MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(rx1 - 7, ry1 - 5, 14, 14, 7, 141, 0.9), { width: 3.8, fill: "#fffdf6", overshoot: 1.8 });
};
