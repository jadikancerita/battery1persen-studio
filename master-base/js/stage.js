window.MB = window.MB || {};

MB.computeMicroSleepNod = (tAudio, nodAmp = 1.0, isSpeaking = false) => {
  const period = 5.2, local = tAudio % period, scale = (isSpeaking ? 0.35 : 1.0) * nodAmp;
  if (local < 3.6) return { droop: 0, snap: 0 };
  if (local < 4.25) { const u = (local - 3.6) / 0.65; return { droop: u * u * (3 - 2 * u) * scale, snap: 0 }; }
  if (local < 4.48) { const u = (local - 4.25) / 0.23; return { droop: (1 - u) * scale, snap: Math.sin(u * Math.PI) * 0.35 * scale }; }
  return { droop: 0, snap: 0 };
};

MB.drawProps = (ctx, registry, propKey, anchors) => {
  const items = registry.props[propKey];
  if (!Array.isArray(items)) return;
  ctx.save(); ctx.strokeStyle = "#1d1b19"; ctx.lineCap = "round"; ctx.lineJoin = "round";
  items.forEach((it, idx) => {
    const o = anchors[it.anchor || "stage"] || { x: 0, y: 0 }, w = it.width || 2.8;
    if (it.type === "rect") {
      MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(o.x + (it.x || 0), o.y + (it.y || 0), it.w || 20, it.h || 20, it.r || 4, 300 + idx, 0.9), { width: w, fill: it.fill || null, overshoot: 2.8 });
    } else if (it.type === "circle") {
      ctx.lineWidth = w; ctx.beginPath(); ctx.arc(o.x + (it.x || 0), o.y + (it.y || 0), it.r || 12, 0, Math.PI * 2);
      if (it.fill) { ctx.fillStyle = it.fill; ctx.fill(); } ctx.stroke();
    } else if (it.type === "arc") {
      ctx.lineWidth = w; ctx.beginPath(); ctx.arc(o.x + (it.x || 0), o.y + (it.y || 0), it.r || 30, it.a0 ?? Math.PI, it.a1 ?? 0);
      if (it.fill) { ctx.fillStyle = it.fill; ctx.fill(); } ctx.stroke();
    } else if (it.type === "line") {
      MB.drawCleanInkLine(ctx, o.x + (it.x1 || 0), o.y + (it.y1 || 0), o.x + (it.x2 || 0), o.y + (it.y2 || 0), { width: w, amp: 0.9, overshoot: 3.0, seed: 340 + idx });
    }
  });
  ctx.restore();
};

MB.drawSubtitle = (ctx, activeCue, words, tAudio, subtitleMode) => {
  if (!activeCue?.text) return;
  ctx.save();
  ctx.font = 'bold 38px "Patrick Hand", cursive';
  ctx.textBaseline = "middle";
  const tokens = activeCue.text.split(" ");
  const lines = [];
  let cur = [];
  for (const tok of tokens) {
    const cand = [...cur, tok].join(" ");
    if (ctx.measureText(cand).width > 400 && cur.length) { lines.push(cur); cur = [tok]; }
    else cur.push(tok);
  }
  if (cur.length) lines.push(cur);

  const activeWord = subtitleMode === "word_pill"
    ? words.find(w => tAudio >= w.start - 0.01 && tAudio <= w.end + 0.02)?.word
    : null;

  const startY = 188 - ((lines.length - 1) * 44) / 2;
  lines.forEach((lineTokens, row) => {
    const lineStr = lineTokens.join(" ");
    let cursorX = 250 - ctx.measureText(lineStr).width / 2;
    const y = startY + row * 44;
    lineTokens.forEach((tok, i) => {
      const wWidth = ctx.measureText(tok).width;
      if (activeWord && tok === activeWord) {
        ctx.fillStyle = "#ffe600";
        ctx.beginPath();
        ctx.roundRect(cursorX - 6, y - 20, wWidth + 12, 38, 9);
        ctx.fill();
      }
      ctx.fillStyle = "#1d1b19";
      ctx.textAlign = "left";
      ctx.fillText(tok, cursorX, y);
      cursorX += wWidth + (i < lineTokens.length - 1 ? ctx.measureText(" ").width : 0);
    });
  });
  ctx.restore();
};

(() => {
  const origDrawProps = MB.drawProps;
  const ink = (w = 3.2, seed = 11, color = "#1d1b19") => ({ width: w, color, amp: 0.85, overshoot: 2.4, seed });

  function drawParkingEnv(ctx, groundY, t) {
    ctx.save();
    // Aspal / lantai parkiran
    ctx.fillStyle = "rgba(86, 90, 102, 0.16)";
    ctx.fillRect(0, groundY - 28, 540, 280);
    MB.drawCleanInkLine(ctx, 18, groundY - 28, 522, groundY - 28, ink(2.6, 101, "rgba(29,27,25,0.45)"));

    // Garis marka parkir perspektif
    ctx.strokeStyle = "rgba(255, 253, 246, 0.78)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(78, groundY - 24); ctx.lineTo(36, groundY + 76);
    ctx.moveTo(452, groundY - 24); ctx.lineTo(498, groundY + 76);
    ctx.stroke();

    // Tiang lampu parkiran & atap kanopi
    MB.drawCleanInkLine(ctx, 64, 210, 64, groundY - 28, ink(4.0, 103, "rgba(29,27,25,0.52)"));
    MB.drawCleanInkLine(ctx, 64, 214, 134, 206, ink(3.4, 107, "rgba(29,27,25,0.52)"));
    ctx.fillStyle = "rgba(255, 236, 153, 0.45)";
    ctx.beginPath(); ctx.ellipse(126, 214, 18, 7, 0, 0, Math.PI * 2); ctx.fill();

    // Siluet motor terparkir di kiri latar
    ctx.fillStyle = "rgba(44, 48, 58, 0.22)";
    ctx.beginPath(); ctx.roundRect(84, groundY - 82, 74, 34, 10); ctx.fill();
    ctx.beginPath(); ctx.arc(98, groundY - 42, 14, 0, Math.PI * 2); ctx.arc(146, groundY - 42, 14, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawSilhouettePerson(ctx, x, y, scale, wavePhase, lookDir, highlight) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = highlight ? "rgba(38, 42, 54, 0.58)" : "rgba(46, 50, 62, 0.34)";
    // Kepala & badan
    ctx.beginPath(); ctx.arc(0, -64, 17, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.roundRect(-20, -44, 40, 68, 14); ctx.fill();
    // Kaki
    ctx.fillRect(-13, 22, 9, 28);
    ctx.fillRect(4, 22, 9, 28);
    // Lengan melambai
    const swing = Math.sin(wavePhase) * 14;
    ctx.strokeStyle = highlight ? "rgba(38, 42, 54, 0.68)" : "rgba(46, 50, 62, 0.42)";
    ctx.lineWidth = 7;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(lookDir * 16, -34);
    ctx.lineTo(lookDir * 34, -56);
    ctx.lineTo(lookDir * 38 + swing, -84);
    ctx.stroke();
    ctx.restore();
  }

  function drawHelmetOnHead(ctx, head, t) {
    const hx = head.x;
    const hy = head.y - 62;
    const tilt = Math.sin(t * 3.4) * 0.04;
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(tilt);

    // Kubah helm
    ctx.fillStyle = "#4a6fa5";
    ctx.strokeStyle = "#1d1b19";
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.arc(0, 4, 66, Math.PI * 0.96, Math.PI * 2.04);
    ctx.quadraticCurveTo(68, 30, 52, 34);
    ctx.lineTo(-52, 34);
    ctx.quadraticCurveTo(-68, 30, -66, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Kaca visor helm bening
    ctx.fillStyle = "rgba(216, 243, 255, 0.72)";
    ctx.beginPath();
    ctx.roundRect(-48, 6, 96, 24, 9);
    ctx.fill();
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // Kilau garis visor
    MB.drawCleanInkLine(ctx, -34, 12, -14, 22, ink(2.2, 131, "rgba(255,255,255,0.85)"));
    // Tali helm
    MB.drawCleanInkLine(ctx, -36, 34, -22, 62, ink(3.0, 137));
    MB.drawCleanInkLine(ctx, 36, 34, 22, 62, ink(3.0, 139));
    ctx.restore();
  }

  function drawFloatingComments(ctx, body, t) {
    const bubbles = [
      { dx: -158, dy: -165, w: 158, h: 42, txt: "eh salah orang ya?", phase: 0.0 },
      { dx: 148, dy: -115, w: 164, h: 42, txt: "malunya tembus atap", phase: 1.7 },
      { dx: -146, dy: -28, w: 154, h: 42, txt: "pura2 benerin helm", phase: 3.1 }
    ];
    ctx.save();
    ctx.font = 'bold 16px "Patrick Hand", cursive';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    bubbles.forEach((b, idx) => {
      const floatY = Math.sin(t * 2.5 + b.phase) * 8;
      const floatX = Math.cos(t * 1.6 + b.phase) * 4;
      const bx = body.x + b.dx + floatX - b.w / 2;
      const by = body.y + b.dy + floatY - b.h / 2;
      ctx.fillStyle = "rgba(255, 253, 246, 0.94)";
      ctx.strokeStyle = "#1d1b19";
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.roundRect(bx, by, b.w, b.h, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#1d1b19";
      ctx.fillText(b.txt, bx + b.w / 2, by + b.h / 2 + 1);
    });
    ctx.restore();
  }

  MB.drawProps = (ctx, registry, propName, anchors) => {
    const t = Number(anchors?.time || 0);
    const groundY = anchors?.ground?.y || 708;
    const body = anchors?.body || { x: 254, y: 542 };
    const head = anchors?.head || { x: 254, y: 505 };

    if (propName === "parkiran_lambaian") {
      drawParkingEnv(ctx, groundY, t);
      drawSilhouettePerson(ctx, 418, groundY - 46, 0.92, t * 6.0, -1, true);
      return;
    }
    if (propName === "parkiran_salah_alamat") {
      drawParkingEnv(ctx, groundY, t);
      // Orang kedua di kanan melambai ke arah orang ketiga di belakang Riko (kiri)
      drawSilhouettePerson(ctx, 424, groundY - 48, 0.90, t * 6.2, -1, true);
      drawSilhouettePerson(ctx, 112, groundY - 44, 0.86, t * 6.2 + 0.8, 1, true);
      // Garis fokus bahwa lambaiannya melewati Riko menuju orang di belakang
      MB.drawCleanInkLine(ctx, 386, groundY - 104, 152, groundY - 98, ink(2.2, 151, "rgba(222,72,62,0.72)"));
      return;
    }
    if (propName === "parkiran_helm") {
      drawParkingEnv(ctx, groundY, t);
      drawSilhouettePerson(ctx, 434, groundY - 50, 0.84, t * 4.5, -1, false);
      drawHelmetOnHead(ctx, head, t);
      return;
    }
    if (propName === "komen_melayang") {
      drawFloatingComments(ctx, body, t);
      return;
    }
    const customShapes = registry?.props?.[propName];
    if (Array.isArray(customShapes) && customShapes.length > 0) {
      ctx.save();
      customShapes.forEach((sh, idx) => {
        const ref = anchors?.[sh.anchor || "body"] || body;
        const bobY = sh.floatAmp ? Math.sin(t * (sh.floatFreq || 2.2) + idx) * sh.floatAmp : 0;
        const ox = ref.x + Number(sh.dx || 0);
        const oy = ref.y + Number(sh.dy || 0) + bobY;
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
    return origDrawProps(ctx, registry, propName, anchors);
  };
})();
