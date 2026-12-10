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
