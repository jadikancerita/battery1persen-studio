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
  MB.drawProps = (ctx, registry, propName, anchors = {}) => {
    if (typeof MB.renderPropStage === "function" && MB.renderPropStage(ctx, registry, propName, anchors)) return;
    const t = Number(anchors.time || 0), ph = t * 2.05, boil = Math.floor(t * 8) % 3;
    const clampBox = (x, y, w, h) => {
      const cw = Math.min(w, 420), ch = Math.min(h, 456);
      return { x: Math.max(24, Math.min(446 - cw, x)), y: Math.max(282, Math.min(740 - ch, y)), w: cw, h: ch };
    };
    const bubble = (bx, by, bw, bh, txt, alpha = 0.90) => {
      const b = clampBox(bx, by, bw, bh);
      MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(b.x, b.y, b.w, b.h, 11, 420 + boil, 0.8), { width: 2.8, fill: `rgba(255,253,246,${alpha})`, overshoot: 2 });
      ctx.save(); ctx.font = 'bold 16px "Patrick Hand", cursive'; ctx.fillStyle = "#1d1b19";
      ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(txt, b.x + b.w / 2, b.y + b.h / 2 + 1); ctx.restore();
    };
    const body = anchors.body || { x: 254, y: 542 }, head = anchors.head || { x: 254, y: 506 }, gY = (anchors.ground && anchors.ground.y) || 708;
    if (propName === "hujan_jendela") {
      const w = clampBox(body.x - 210, body.y - 180, 110, 142);
      MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(w.x, w.y, w.w, w.h, 10, 401, 0.8), { width: 3.2, color: "rgba(29,27,25,0.68)", fill: "rgba(255,253,246,0.45)", overshoot: 2.2 });
      MB.drawCleanInkLine(ctx, w.x + w.w / 2, w.y, w.x + w.w / 2, w.y + w.h, { width: 2.4, color: "rgba(29,27,25,0.55)", amp: 0.6, overshoot: 1, seed: 402 });
      MB.drawCleanInkLine(ctx, w.x, w.y + w.h * 0.55, w.x + w.w, w.y + w.h * 0.55, { width: 2.4, color: "rgba(29,27,25,0.55)", amp: 0.6, overshoot: 1, seed: 403 });
      ctx.save(); ctx.strokeStyle = "rgba(29,27,25,0.45)"; ctx.lineWidth = 2; ctx.lineCap = "round";
      for (let i = 0; i < 6; i++) { const dp = (ph * 0.95 + i * 0.19) % 1, dx = w.x + w.w * (0.18 + (i % 3) * 0.3) - dp * 8, dy = w.y + 12 + dp * (w.h - 26); ctx.beginPath(); ctx.moveTo(dx, dy); ctx.lineTo(dx - 5, dy + 12); ctx.stroke(); }
      ctx.restore(); return;
    }
    if (propName === "komen_melayang") {
      [["eh salah orang ya?", -196, -182, 138], ["malunya tembus atap", 86, -138, 142], ["pura2 benerin helm", -192, -46, 138]].forEach(([txt, dx, dy, bw], i) => {
        bubble(body.x + dx + Math.cos(ph * 0.8 + i) * 3, body.y + dy + Math.sin(ph * 1.1 + i * 1.7) * 5, bw, 36, txt);
      }); return;
    }
    if (propName === "parkiran_lambaian" || propName === "parkiran_salah_alamat" || propName === "parkiran_helm") {
      MB.drawCleanInkLine(ctx, 42, gY + 3, 434, gY + 3, { width: 3.0, color: "rgba(255,253,246,0.75)", amp: 0.8, overshoot: 2, seed: 430 });
      const sign = clampBox(46, 392, 44, 44);
      MB.drawCleanInkLine(ctx, sign.x + 22, sign.y + 44, sign.x + 22, gY, { width: 3.2, color: "rgba(29,27,25,0.65)", amp: 0.7, overshoot: 1, seed: 431 });
      MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(sign.x, sign.y, 44, 44, 9, 432, 0.8), { width: 3.2, fill: "#d6eaf8", overshoot: 2 });
      ctx.save(); ctx.font = 'bold 22px "Patrick Hand", cursive'; ctx.fillStyle = "#1d1b19"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("P", sign.x + 22, sign.y + 23); ctx.restore();
      if (propName === "parkiran_lambaian") bubble(324, 352 + Math.sin(ph * 1.3) * 5, 98, 36, "~ hai!");
      if (propName === "parkiran_salah_alamat") bubble(316, 352 + Math.sin(ph * 1.3) * 5, 118, 36, "eh salah... →");
      if (propName === "parkiran_helm") {
        const hm = clampBox(head.x - 62, head.y - 86, 124, 58);
        MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(hm.x, hm.y, hm.w, hm.h, 26, 440 + boil, 0.85), { width: 4.0, fill: "#fffdf6", overshoot: 2.2 });
        MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(hm.x + 14, hm.y + 26, hm.w - 28, 20, 8, 442, 0.65), { width: 2.6, fill: "rgba(214,234,248,0.82)", overshoot: 1.6 });
        MB.drawCleanInkLine(ctx, hm.x + 24, hm.y + 32, hm.x + 42, hm.y + 40, { width: 2.0, color: "rgba(255,255,255,0.85)", amp: 0.4, overshoot: 1.0, seed: 445 });
      }
      return;
    }
    const customShapes = registry?.props?.[propName];
    if (Array.isArray(customShapes) && customShapes.length > 0) {
      ctx.save();
      customShapes.forEach((sh, idx) => {
        const ref = anchors?.[sh.anchor || "body"] || body;
        const bobY = sh.floatAmp ? Math.sin(t * (sh.floatFreq || 2.2) + idx) * sh.floatAmp : 0;
        const offX = Number(sh.x ?? sh.dx ?? 0);
        const offY = Number(sh.y ?? sh.dy ?? 0);
        const rawX = ref.x + offX;
        const rawY = ref.y + offY + bobY;
        const kind = sh.type || "rect";
        ctx.save();
        if (kind === "rect") {
          const b = clampBox(rawX, rawY, Number(sh.w || 40), Number(sh.h || 30));
          MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(b.x, b.y, b.w, b.h, Number(sh.r || 8), 210 + idx + boil, 0.85), {
            width: Number(sh.width || sh.lineWidth || 2.8),
            color: sh.stroke || "#1d1b19",
            fill: sh.fill || null,
            overshoot: 2.2
          });
        } else if (kind === "circle") {
          const r = Number(sh.r || 14);
          const cx0 = Math.max(24 + r, Math.min(446 - r, rawX));
          const cy0 = Math.max(282 + r, Math.min(740 - r, rawY));
          ctx.beginPath();
          ctx.arc(cx0, cy0, r, 0, Math.PI * 2);
          if (sh.fill) { ctx.fillStyle = sh.fill; ctx.fill(); }
          ctx.strokeStyle = sh.stroke || "#1d1b19";
          ctx.lineWidth = Number(sh.width || sh.lineWidth || 2.6);
          ctx.stroke();
        } else if (kind === "line") {
          const clampX = v => Math.max(24, Math.min(446, v));
          const clampY = v => Math.max(282, Math.min(740, v));
          const x1 = clampX(ref.x + Number(sh.x1 ?? offX));
          const y1 = clampY(ref.y + Number(sh.y1 ?? offY) + bobY);
          const x2 = clampX(ref.x + Number(sh.x2 ?? sh.dx2 ?? (offX + 30)));
          const y2 = clampY(ref.y + Number(sh.y2 ?? sh.dy2 ?? offY) + bobY);
          MB.drawCleanInkLine(ctx, x1, y1, x2, y2, {
            width: Number(sh.width || sh.lineWidth || 3.0),
            color: sh.stroke || "#1d1b19",
            amp: 0.75,
            overshoot: 2.0,
            seed: 200 + idx
          });
        } else if (kind === "text" && sh.text) {
          const tx = Math.max(48, Math.min(422, rawX));
          const ty = Math.max(296, Math.min(726, rawY));
          ctx.font = sh.font || 'bold 16px "Patrick Hand", cursive';
          ctx.fillStyle = sh.fill || "#1d1b19";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(String(sh.text), tx, ty);
        }
        ctx.restore();
      });
      ctx.restore();
      return;
    }
    return origDrawProps(ctx, registry, propName, anchors);
  };
})();
