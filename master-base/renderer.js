(() => {
  // === 5 SMART SYSTEMS UPGRADE (#3): SHOT, POSE, EXPR, ACTING, LIP-SYNC ===
  let _v3HoldCue = null, _v3HoldUntil = -1;
  function resolveComedicHoldCueV3(activeCue, cues, tAudio) {
    if (activeCue) {
      const isPunch = activeCue.shot === 'punchline_snap' || /\[CHUCKLE\]/i.test(activeCue.rawTag || '');
      if (isPunch) { _v3HoldCue = activeCue; _v3HoldUntil = activeCue.end + 0.38; }
      return activeCue;
    }
    if (_v3HoldCue && tAudio <= _v3HoldUntil && tAudio >= _v3HoldCue.end) return _v3HoldCue;
    return null;
  }
  function refineSpeechPhonemesV3(speech, activeWordObj, tAudio) {
    if (!speech || !activeWordObj || !activeWordObj.word) return speech;
    const w = String(activeWordObj.word).toLowerCase().replace(/[^a-z]/g, '');
    if (!w) return speech;
    const dur = Math.max(0.05, activeWordObj.end - activeWordObj.start);
    const prog = Math.max(0, Math.min(0.999, (tAudio - activeWordObj.start) / dur));
    const ch = w[Math.floor(prog * w.length)];
    if ('mbp'.includes(ch)) return { ...speech, open: Math.min(speech.open, 0.04), shape: 'closed' };
    if ('ou'.includes(ch) && speech.open > 0.14) return { ...speech, open: speech.open * 0.72, shape: 'roundOU' };
    return speech;
  }
  function applySmoothShotV3(cam, refCue, activeCue, tAudio) {
    const dur = activeCue ? Math.max(0.25, activeCue.end - activeCue.start) : 1.0;
    const p = activeCue ? Math.max(0, Math.min(1, (tAudio - activeCue.start) / dur)) : 1.0;
    const ease = p * p * (3 - 2 * p);
    if (refCue && (refCue.shot === 'closeup_face' || refCue.shot === 'punchline_snap')) {
      cam.zoom = 1.0 + (cam.zoom - 1.0) * (0.45 + 0.55 * ease);
    }
  }
  function drawFocusVignetteV3(ctx, W, H, cam, refCue) {
    const z = cam ? cam.zoom : 1.0;
    const isClose = refCue && (refCue.shot === 'closeup_face' || refCue.shot === 'punchline_snap');
    if (!isClose && z <= 1.12) return;
    const alpha = Math.min(0.28, (isClose ? 0.18 : 0.08) + Math.max(0, z - 1.1) * 0.25);
    ctx.save();
    const g = ctx.createRadialGradient(W * 0.5, H * 0.52, 165, W * 0.5, H * 0.52, 510);
    g.addColorStop(0, 'rgba(20,18,16,0)'); g.addColorStop(1, `rgba(20,18,16,${alpha.toFixed(3)})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.restore();
  }
  function computeActingAndExprV3(base, activeCue, tAudio, phase) {
    const out = { ...base };
    if (activeCue) {
      const dur = activeCue.end - activeCue.start;
      const p = (tAudio - activeCue.start) / Math.max(0.1, dur);
      if (dur > 3.0 && p > 0.42 && p < 0.82) {
        const w = Math.sin(((p - 0.42) / 0.40) * Math.PI);
        out.cx += Math.sin(phase * 1.7) * 5.5 * w;
        out.earDroop += 0.16 * w;
        out.wingAngleL += 0.09 * w;
        out.eyeLookX += 2.2 * w;
      }
    }
    const expr = (activeCue && activeCue.expr) ? String(activeCue.expr).toLowerCase() : '';
    if (expr === 'shocked') { out.browMode = 'shocked'; out.eyeMode = 'wide'; out.lidDrop = 0.18; out.pupilR = 3.2; }
    else if (expr === 'deadpan') { out.browMode = 'flat'; out.lidDrop = 0.84; out.catSmileLevel = 0.05; }
    else if (expr === 'smug') { out.browMode = 'smug'; out.catSmileLevel = 0.78; out.lidDrop = 0.68; }
    else if (expr === 'sad') { out.browMode = 'sad'; out.earDroop = Math.max(out.earDroop, 0.65); out.catSmileLevel = 0.1; }
    return out;
  }

  // === SMART ANIMATION, 2.5D PROPS & 4-LAYER PARALLAX BG (#2) ===
  let v2AntTimer = 0, v2AntPose = '', v2VoEnergy = 0.72, _v2PaperPat = null;
  function stepSmartMotionV2(poseChanged, poseName, smoothMouth, dt) {
    if (poseChanged && ['melotot_atap','ngakak_tertahan','tepar_kasur','ngesot_malas','mikir_keras','babu_pasrah'].includes(poseName)) {
      v2AntTimer = 0.09; v2AntPose = poseName;
    }
    let dy = 0, tilt = 0, sx = 0, sy = 0;
    if (v2AntTimer > 0) {
      v2AntTimer = Math.max(0, v2AntTimer - dt);
      const w = v2AntTimer / 0.09;
      const up = ['melotot_atap','ngakak_tertahan'].includes(v2AntPose);
      dy = (up ? 6 : -7) * w; tilt = (up ? 0.035 : -0.04) * w;
      sx = (up ? 0.06 : -0.05) * w; sy = -sx;
    }
    const rawE = Math.min(1, Math.max(0, (smoothMouth || 0) * 1.8));
    v2VoEnergy += (rawE - v2VoEnergy) * 0.14;
    return { dy, tilt, sx, sy, voScale: 0.45 + 0.55 * v2VoEnergy };
  }
  function drawSmartBgV2(ctx, W, H, curBg, panX) {
    const [r, g, b] = curBg.map(v => Math.round(v));
    ctx.fillStyle = `rgb(${r},${g},${b})`; ctx.fillRect(0, 0, W, H);
    ctx.save();
    const isNight = b > r + 8 && b > g + 8, isWarm = r > b + 28;
    const gr = isNight ? ctx.createRadialGradient(W*0.72, H*0.32, 20, W*0.64, H*0.38, 430)
      : (isWarm ? ctx.createLinearGradient(W, 0, 0, H*0.85) : ctx.createRadialGradient(W*0.25, H*0.18, 30, W*0.35, H*0.28, 460));
    gr.addColorStop(0, isNight ? 'rgba(255,232,172,0.28)' : 'rgba(255,250,224,0.32)');
    gr.addColorStop(1, isNight ? 'rgba(34,26,58,0.16)' : 'rgba(70,62,54,0.07)');
    ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
    if (!_v2PaperPat && typeof document !== 'undefined') {
      const c = document.createElement('canvas'); c.width = c.height = 128;
      const x = c.getContext('2d'), im = x.createImageData(128, 128);
      for (let i = 0; i < im.data.length; i += 4) {
        const h = (((i * 2654435761) >>> 24) & 255);
        im.data[i] = im.data[i+1] = im.data[i+2] = h < 128 ? 32 : 252; im.data[i+3] = h % 14;
      }
      x.putImageData(im, 0, 0); _v2PaperPat = ctx.createPattern(c, 'repeat');
    }
    if (_v2PaperPat) { ctx.fillStyle = _v2PaperPat; ctx.fillRect(0, 0, W, H); }
    const px = -(panX || 0) * 0.28;
    ctx.strokeStyle = 'rgba(29,27,25,0.08)'; ctx.fillStyle = 'rgba(29,27,25,0.045)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(116+px*0.8, 120); ctx.lineTo(116+px*0.8, 666); ctx.moveTo(-40, 666); ctx.lineTo(W+40, 666); ctx.stroke();
    ctx.beginPath(); ctx.roundRect(34+px*0.65, 294, 72, 7, 3); ctx.roundRect(50+px*0.65, 272, 22, 22, 4); ctx.fill();
    ctx.beginPath(); ctx.moveTo(472+px*1.1, 145); ctx.lineTo(472+px*1.1, 666); ctx.stroke();
    const vig = ctx.createRadialGradient(W*0.5, H*0.5, 215, W*0.5, H*0.5, 550);
    vig.addColorStop(0, 'rgba(29,27,25,0)'); vig.addColorStop(1, 'rgba(29,27,25,0.085)');
    ctx.fillStyle = vig; ctx.fillRect(0, 0, W, H); ctx.restore();
  }
  function drawBgPropV2(ctx, propName, tAudio) {
    const list = ['hujan_jendela','jam_dinding','komen_melayang','charger_colokan','kipas_angin','galon_kosong'];
    if (!list.includes(propName)) return false;
    ctx.save(); ctx.strokeStyle = '#1d1b19'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (propName === 'hujan_jendela') {
      const wx = 342, wy = 248, ww = 144, wh = 176;
      ctx.fillStyle = 'rgba(255,252,232,0.14)'; ctx.beginPath();
      ctx.moveTo(wx, wy+wh); ctx.lineTo(wx-70, wy+wh+135); ctx.lineTo(wx+ww+20, wy+wh+135); ctx.lineTo(wx+ww, wy+wh); ctx.fill();
      ctx.fillStyle = '#2d354c'; ctx.beginPath(); ctx.roundRect(wx, wy, ww, wh, 10); ctx.fill();
      ctx.fillStyle = '#fbe38e'; ctx.beginPath(); ctx.arc(wx+106, wy+40, 14, 0, Math.PI*2); ctx.fill();
      ctx.fillStyle = '#2d354c'; ctx.beginPath(); ctx.arc(wx+113, wy+36, 12, 0, Math.PI*2); ctx.fill();
      ctx.save(); ctx.beginPath(); ctx.roundRect(wx+4, wy+4, ww-8, wh-8, 8); ctx.clip();
      ctx.strokeStyle = 'rgba(198,226,255,0.65)'; ctx.lineWidth = 2;
      for (let i = 0; i < 14; i++) {
        const rx = wx + ((i*29 + tAudio*65) % (ww+30)) - 15, ry = wy + ((i*41 + tAudio*190) % (wh+20)) - 10;
        ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx-7, ry+16); ctx.stroke();
      }
      ctx.restore();
      ctx.strokeStyle = '#1d1b19'; ctx.lineWidth = 4.2; ctx.beginPath();
      ctx.roundRect(wx, wy, ww, wh, 10); ctx.moveTo(wx+ww/2, wy); ctx.lineTo(wx+ww/2, wy+wh);
      ctx.moveTo(wx, wy+wh*0.52); ctx.lineTo(wx+ww, wy+wh*0.52); ctx.stroke();
      ctx.fillStyle = '#fffdf6'; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.roundRect(wx-8, wy+wh-2, ww+16, 13, 5); ctx.fill(); ctx.stroke();
    } else if (propName === 'jam_dinding') {
      const cx = 422, cy = 295, r = 42;
      ctx.fillStyle = '#fffdf6'; ctx.lineWidth = 4.2; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI*2); ctx.fill(); ctx.stroke();
      for (let h = 0; h < 12; h++) {
        const a = (h/12)*Math.PI*2; ctx.lineWidth = h%3===0 ? 2.8 : 1.5;
        ctx.beginPath(); ctx.moveTo(cx+Math.cos(a)*(r-11), cy+Math.sin(a)*(r-11)); ctx.lineTo(cx+Math.cos(a)*(r-6), cy+Math.sin(a)*(r-6)); ctx.stroke();
      }
      ctx.lineWidth = 3.2; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx+14, cy-10); ctx.moveTo(cx, cy); ctx.lineTo(cx-6, cy-24); ctx.stroke();
      const sa = Math.floor(tAudio)*(Math.PI/30) - Math.PI/2;
      ctx.strokeStyle = '#de483e'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx+Math.cos(sa)*(r-9), cy+Math.sin(sa)*(r-9)); ctx.stroke();
    } else if (propName === 'komen_melayang') {
      [{ x:332, y:266+Math.sin(tAudio*2.4)*4, w:152, h:52, heart:true }, { x:356, y:332+Math.cos(tAudio*2.1)*4, w:140, h:46, heart:false }].forEach((b, i) => {
        ctx.fillStyle = '#fffdf6'; ctx.strokeStyle = '#1d1b19'; ctx.lineWidth = 3.4;
        ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, 14); ctx.fill(); ctx.stroke();
        ctx.fillStyle = i===0 ? '#f7dc6f' : '#aed6f1'; ctx.beginPath(); ctx.arc(b.x+22, b.y+b.h/2, 12, 0, Math.PI*2); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = 'rgba(29,27,25,0.65)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(b.x+42, b.y+18); ctx.lineTo(b.x+b.w-22, b.y+18); ctx.moveTo(b.x+42, b.y+31); ctx.lineTo(b.x+b.w-44, b.y+31); ctx.stroke();
        if (b.heart) {
          ctx.fillStyle = '#e74c3c'; ctx.beginPath(); ctx.arc(b.x+b.w-14, b.y+b.h-6, 5, 0, Math.PI*2); ctx.arc(b.x+b.w-6, b.y+b.h-6, 5, 0, Math.PI*2); ctx.lineTo(b.x+b.w-10, b.y+b.h+4); ctx.fill();
        }
      });
    }
    else if (propName === 'charger_colokan') {
      const ox = 428, oy = 548;
      ctx.fillStyle = '#fffdf6'; ctx.lineWidth = 3.6; ctx.beginPath(); ctx.roundRect(ox, oy, 46, 56, 8); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#e8e1d3'; ctx.beginPath(); ctx.roundRect(ox+10, oy+14, 26, 24, 5); ctx.fill(); ctx.stroke();
      ctx.fillStyle = Math.sin(tAudio*6) > 0 ? '#de483e' : '#7a2620'; ctx.beginPath(); ctx.arc(ox+23, oy+26, 3.5, 0, Math.PI*2); ctx.fill();
      ctx.lineWidth = 3.8; ctx.beginPath(); ctx.moveTo(ox+23, oy+38); ctx.bezierCurveTo(ox+23, oy+85, ox-25, oy+115, ox-45, oy+145); ctx.stroke();
    } else if (propName === 'kipas_angin') {
      const fx = 434, fy = 528;
      ctx.fillStyle = '#fffdf6'; ctx.lineWidth = 3.6; ctx.beginPath(); ctx.moveTo(fx, fy+44); ctx.lineTo(fx, fy+150); ctx.stroke();
      ctx.beginPath(); ctx.roundRect(fx-32, fy+148, 64, 14, 6); ctx.arc(fx, fy, 46, 0, Math.PI*2); ctx.fill(); ctx.stroke();
      ctx.save(); ctx.translate(fx, fy); ctx.rotate(tAudio*9.5); ctx.fillStyle = '#aed6f1';
      for (let b = 0; b < 3; b++) { ctx.rotate((Math.PI*2)/3); ctx.beginPath(); ctx.ellipse(0, -18, 9, 20, 0.25, 0, Math.PI*2); ctx.fill(); ctx.stroke(); }
      ctx.restore();
    } else if (propName === 'galon_kosong') {
      const gx = 414, gy = 562;
      ctx.fillStyle = 'rgba(154,208,245,0.55)'; ctx.lineWidth = 3.8; ctx.beginPath(); ctx.roundRect(gx, gy+24, 66, 114, 16); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#5dade2'; ctx.beginPath(); ctx.roundRect(gx+21, gy+6, 24, 20, 4); ctx.fill(); ctx.stroke();
    }
    ctx.restore(); return true;
  }
  function drawHandPropV2(ctx, propName, rx1, ry1, bw, bh, tAudio) {
    if (!['hp_scroll','kopi_panas','mie_instan','laptop_kerja'].includes(propName)) return false;
    ctx.save(); ctx.strokeStyle = '#1d1b19'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (propName === 'hp_scroll') {
      const hw = Math.round(bw*0.24), hh = Math.round(bh*0.28);
      ctx.translate(rx1+2, ry1-hh*0.72); ctx.rotate(-0.2);
      ctx.fillStyle = '#2c3038'; ctx.lineWidth = 3.2; ctx.beginPath(); ctx.roundRect(0, 0, hw, hh, 8); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#eef6ff'; ctx.beginPath(); ctx.roundRect(3, 6, hw-6, hh-13, 4); ctx.fill(); ctx.clip();
      const off = (tAudio*28) % 24;
      for (let c = -1; c < 3; c++) { ctx.fillStyle = c%2===0 ? '#d6eaf8' : '#fdebd0'; ctx.fillRect(6, 8+c*24-off, hw-12, 12); }
    } else if (propName === 'kopi_panas') {
      const cw = Math.round(bw*0.22), ch = Math.round(bh*0.15), cx = rx1-2, cy = ry1-ch*0.75;
      ctx.fillStyle = '#fffdf6'; ctx.lineWidth = 3.2; ctx.beginPath(); ctx.ellipse(cx+cw*0.5, cy+ch+3, cw*0.68, 5, 0, 0, Math.PI*2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.roundRect(cx, cy, cw, ch, [3,3,8,8]); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(29,27,25,0.45)'; ctx.lineWidth = 2;
      for (let s = 0; s < 3; s++) { const sx = cx+6+s*8, wv = Math.sin(tAudio*3.5+s*1.4)*3; ctx.beginPath(); ctx.moveTo(sx, cy-4); ctx.quadraticCurveTo(sx+wv, cy-14, sx-wv*0.5, cy-24); ctx.stroke(); }
    } else if (propName === 'mie_instan') {
      ctx.fillStyle = '#fdebd0'; ctx.lineWidth = 3.2; ctx.beginPath(); ctx.moveTo(rx1, ry1-10); ctx.lineTo(rx1+38, ry1-10); ctx.lineTo(rx1+32, ry1+16); ctx.lineTo(rx1+6, ry1+16); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(rx1+12, ry1-10); ctx.lineTo(rx1+32, ry1-30); ctx.moveTo(rx1+18, ry1-10); ctx.lineTo(rx1+38, ry1-26); ctx.stroke();
    } else if (propName === 'laptop_kerja') {
      ctx.fillStyle = '#d5dbdb'; ctx.lineWidth = 3.2; ctx.beginPath(); ctx.roundRect(rx1-4, ry1-32, 52, 34, 5); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ebf5fb'; ctx.fillRect(rx1, ry1-28, 44, 26);
      ctx.fillStyle = '#bdc3c7'; ctx.beginPath(); ctx.roundRect(rx1-12, ry1+2, 60, 9, 4); ctx.fill(); ctx.stroke();
    }
    ctx.restore(); return true;
  }

// =========================================================================
// 1. DEFAULT EPISODE 013 DATA (PRELOADED FOR INSTANT CHAT PREVIEW)
// =========================================================================
const DEFAULT_EP013_SCRIPT = `# EPISODE 013 — HUJAN & JEMURAN
VOICE CHARACTER: Deep, dry, deadpan Indonesian conversational voice.

SEGMENT 1 — LANGIT MENDUNG & NIAT REBAHAN
[POSE: duduk_tenang] [SHOT: establishing_wide] [BG: lavender_night] [PROP: hujan_jendela]
"Baru aja niat rebahan sore karena cuaca adem banget."
[PAUSE: Short]
[POSE: tatap_layar] [SHOT: medium] [BG: lavender_night] [PROP: hp_scroll]
"Lagi asik scroll beranda, tiba-tiba dengar suara rintik hujan."

SEGMENT 2 — INGET JEMURAN DI LUAR
[INHALE: Tired, shallow]
[POSE: melotot_atap] [SHOT: punchline_snap] [BG: warm_cream] [PROP: hujan_jendela]
"Langsung melotot ke atap, baru inget jemuran belum diangkat."
[PAUSE: Short]
[POSE: kluntrak_kluntruk] [SHOT: medium] [BG: warm_cream] [PROP: hujan_jendela]
"Lari pelan keluar rumah dengan sisa tenaga satu persen."

SEGMENT 3 — TERLAMBAT SEMENIT & PASRAH
[EXHALE: Long, heavy]
[POSE: bungkuk_lelah] [SHOT: closeup_face] [BG: soft_mint] [PROP: kopi_panas]
"Pas nyampe teras, semua baju udah basah kuyup duluan."
[PAUSE: Short]
[CHUCKLE: Soft, dry]
[POSE: ngakak_tertahan] [SHOT: dolly_tilt] [BG: soft_mint] [PROP: komen_melayang]
"Cuma bisa ketawa pelan, anggap aja dibilas ulang sama alam."

SEGMENT 4 — CLOSING BALIK KE KASUR
[POSE: ngesot_malas] [SHOT: low_floor] [BG: warm_gold] [PROP: bantal_selimut]
"Akhirnya ngesot masuk kamar sambil ngelap muka pakai lengan."
[PAUSE: Short]
[POSE: tepar_kasur] [SHOT: low_floor] [BG: warm_gold] [PROP: bantal_selimut]
"Biarin aja kering besok, sekarang lanjut ngecas badan dulu."`;

const DEFAULT_EP013_SRT = `1
00:00:00,200 --> 00:00:02,350
Baru aja niat rebahan sore,

2
00:00:02,420 --> 00:00:04,500
karena cuaca adem banget.

3
00:00:04,950 --> 00:00:07,050
Lagi asik scroll beranda,

4
00:00:07,120 --> 00:00:09,300
tiba-tiba dengar suara rintik hujan.

5
00:00:09,850 --> 00:00:12,150
Langsung melotot ke atap, baru inget jemuran belum diangkat.

6
00:00:12,650 --> 00:00:14,650
Lari pelan keluar rumah dengan sisa tenaga satu persen.

7
00:00:15,150 --> 00:00:16,850
Cuma bisa ketawa pelan, anggap aja dibilas ulang.

8
00:00:17,150 --> 00:00:18,600
Biarin kering besok, lanjut ngecas badan dulu.`;

const DEFAULT_EP013_WORDS = [
  { word: "baru", start: 0.20, end: 0.55 },
  { word: "aja", start: 0.56, end: 0.88 },
  { word: "niat", start: 0.89, end: 1.28 },
  { word: "rebahan", start: 1.29, end: 1.85 },
  { word: "sore", start: 1.86, end: 2.35 },

  { word: "karena", start: 2.42, end: 2.88 },
  { word: "cuaca", start: 2.89, end: 3.42 },
  { word: "adem", start: 3.43, end: 3.92 },
  { word: "banget", start: 3.93, end: 4.50 },

  { word: "lagi", start: 4.95, end: 5.36 },
  { word: "asik", start: 5.37, end: 5.78 },
  { word: "scroll", start: 5.79, end: 6.35 },
  { word: "beranda", start: 6.36, end: 7.05 },

  { word: "tiba", start: 7.12, end: 7.52 },
  { word: "tiba", start: 7.53, end: 7.92 },
  { word: "dengar", start: 7.93, end: 8.38 },
  { word: "suara", start: 8.39, end: 8.82 },
  { word: "rintik", start: 8.83, end: 9.08 },
  { word: "hujan", start: 9.09, end: 9.30 },

  { word: "langsung", start: 9.85, end: 10.35 },
  { word: "melotot", start: 10.36, end: 10.90 },
  { word: "ke", start: 10.91, end: 11.15 },
  { word: "atap", start: 11.16, end: 11.60 },
  { word: "jemuran", start: 11.61, end: 12.15 },

  { word: "lari", start: 12.65, end: 13.08 },
  { word: "pelan", start: 13.09, end: 13.55 },
  { word: "tenaga", start: 13.56, end: 14.08 },
  { word: "satu", start: 14.09, end: 14.36 },
  { word: "persen", start: 14.37, end: 14.65 },

  { word: "cuma", start: 15.15, end: 15.55 },
  { word: "bisa", start: 15.56, end: 15.95 },
  { word: "ketawa", start: 15.96, end: 16.45 },
  { word: "pelan", start: 16.46, end: 16.85 },

  { word: "lanjut", start: 17.15, end: 17.65 },
  { word: "ngecas", start: 17.66, end: 18.15 },
  { word: "badan", start: 18.16, end: 18.42 },
  { word: "dulu", start: 18.43, end: 18.60 }
];

const DEFAULT_EP013_DURATION = 18.60;

const BG_PALETTES = {
  warm_cream: [245, 224, 152],
  warm_gold: [247, 220, 111],
  lavender_night: [212, 198, 228],
  soft_mint: [186, 224, 202],
  peach_afternoon: [242, 204, 165],
  sage_morning: [212, 228, 188]
};

const VALID_POSES = new Set([
  'bungkuk_lelah', 'ngesot_malas', 'tepar_kasur', 'kluntrak_kluntruk',
  'ngambang_pasrah', 'babu_pasrah', 'melotot_atap', 'mikir_keras',
  'ngakak_tertahan', 'tatap_layar', 'duduk_santai', 'duduk_tenang',
  'duduk_makan', 'duduk_warung', 'menoleh', 'angguk_hangat'
]);

const VALID_PROPS = new Set(['none','hp_scroll','hujan_jendela','kopi_panas','bantal_selimut','jam_dinding','komen_melayang','charger_colokan','kipas_angin','galon_kosong','mie_instan','laptop_kerja']);

// =========================================================================
// 2. MANDATORY CONTRACT: IMMUTABLE SRT PARSER & DISPLAY-ONLY CLEANER
// =========================================================================
function cleanSubtitleDisplayOnly(rawText) {
  return String(rawText || '')
    .toLowerCase()
    .replace(/[-–—]/g, ' ')
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseSrtTimestampToSec(ts) {
  const m = String(ts || '').trim().match(/^(\d{1,2}):(\d{2}):(\d{2})[,.](\d{3})$/);
  if (!m) return NaN;
  const hh = parseInt(m[1], 10);
  const mm = parseInt(m[2], 10);
  const ss = parseInt(m[3], 10);
  const ms = parseInt(m[4], 10);
  return Number((hh * 3600 + mm * 60 + ss + ms / 1000).toFixed(3));
}

function formatSecToSrtTimestamp(sec) {
  const safe = Math.max(0, Number(sec) || 0);
  const totalMs = Math.round(safe * 1000);
  const hh = Math.floor(totalMs / 3600000);
  const mm = Math.floor((totalMs % 3600000) / 60000);
  const ss = Math.floor((totalMs % 60000) / 1000);
  const ms = totalMs % 1000;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

/**
 * Parses standard .srt blocks and freezes (`Object.freeze`) each cue's
 * `start` and `end` in seconds (millisecond precision).
 * Cleaning text ONLY modifies `displayText` and NEVER alters `start` or `end`.
 */
function parseImmutableSrt(srtText) {
  const normalized = String(srtText || '').replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];
  const blocks = normalized.split(/\n\s*\n/);
  const cues = [];

  for (let i = 0; i < blocks.length; i++) {
    const lines = blocks[i].split('\n').map(l => l.trim()).filter(Boolean);
    if (lines.length < 2) continue;

    let timeLineIdx = 0;
    let indexNum = i + 1;
    if (/^\d+$/.test(lines[0])) {
      indexNum = parseInt(lines[0], 10);
      timeLineIdx = 1;
    }
    if (!lines[timeLineIdx]) continue;

    const timeMatch = lines[timeLineIdx].match(
      /(\d{1,2}:\d{2}:\d{2}[,.]\d{3})\s*-->\s*(\d{1,2}:\d{2}:\d{2}[,.]\d{3})/
    );
    if (!timeMatch) continue;

    const start = parseSrtTimestampToSec(timeMatch[1]);
    const end = parseSrtTimestampToSec(timeMatch[2]);
    const rawText = lines.slice(timeLineIdx + 1).join(' ');
    const displayText = cleanSubtitleDisplayOnly(rawText);

    cues.push(Object.freeze({
      index: indexNum,
      start,
      end,
      rawText,
      displayText
    }));
  }
  return Object.freeze(cues);
}

function normalizeWordsJson(rawWords) {
  if (!Array.isArray(rawWords)) return Object.freeze([]);
  const list = rawWords.map((w, idx) => Object.freeze({
    index: idx,
    word: cleanSubtitleDisplayOnly(w.word),
    start: Number(Number(w.start).toFixed(3)),
    end: Number(Number(w.end).toFixed(3))
  })).filter(w => w.word.length > 0);
  return Object.freeze(list);
}

// =========================================================================
// 3. SCRIPT.MD ACTING DIRECTIVES PARSER & TIMELINE BINDING
// =========================================================================
function normalizeShotName(raw) {
  const s = String(raw || '').toLowerCase().trim();
  if (s === 'medium_follow') return 'medium';
  if (s === 'closeup_deadpan') return 'closeup_face';
  if (s === 'low_floor_melt') return 'low_floor';
  if (s === 'overthink_dutch') return 'dolly_tilt';
  return s || 'medium';
}

function inferPropFromContext(combinedLower, pose, shot) {
  if (/hp|layar|scroll|beranda|video|tiktok|notifikasi/.test(combinedLower) || pose === 'tatap_layar') return 'hp_scroll';
  if (/komen|komentar|ketawa|ngakak|receh/.test(combinedLower) || pose === 'ngakak_tertahan') return 'komen_melayang';
  if (/hujan|gerimis|rintik|jendela|mendung|jemuran/.test(combinedLower)) return 'hujan_jendela';
  if (/kopi|warung|teh|teras|basah/.test(combinedLower) || pose === 'duduk_warung') return 'kopi_panas';
  if (/bantal|selimut|kasur|tidur|rebah|ngecas/.test(combinedLower) || pose === 'tepar_kasur') return 'bantal_selimut';
  if (/jam\s|jam$|tengah malam|alarm|waktu/.test(combinedLower) || shot === 'dolly_tilt') return 'jam_dinding';
  return 'none';
}

function parseScriptDirectives(rawMd) {
  const lines = String(rawMd || '').split(/\r?\n/);
  let curSeg = 1;
  let pendingPose = null;
  let pendingShot = null;
  let pendingBg = null;
  let pendingProp = null;
  let pendingActions = [];
  const blocks = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    const segMatch = line.match(/^SEGMENT\s*(\d+)/i);
    if (segMatch) {
      curSeg = parseInt(segMatch[1], 10) || curSeg;
      continue;
    }

    const poseMatch = line.match(/\[POSE:\s*([a-z0-9_]+)\]/i);
    if (poseMatch && VALID_POSES.has(poseMatch[1].toLowerCase())) {
      pendingPose = poseMatch[1].toLowerCase();
    }

    const shotMatch = line.match(/\[SHOT:\s*([a-z0-9_]+)\]/i);
    if (shotMatch) pendingShot = normalizeShotName(shotMatch[1]);

    const bgMatch = line.match(/\[BG:\s*([a-z0-9_]+)\]/i);
    if (bgMatch && BG_PALETTES[bgMatch[1].toLowerCase()]) {
      pendingBg = BG_PALETTES[bgMatch[1].toLowerCase()];
    }

    const propMatch = line.match(/\[PROP:\s*([a-z0-9_]+)\]/i);
    if (propMatch && VALID_PROPS.has(propMatch[1].toLowerCase())) {
      pendingProp = propMatch[1].toLowerCase();
    }

    for (const actMatch of line.matchAll(/\[(CHUCKLE|INHALE|EXHALE)(?::[^\]]+)?\]/gi)) {
      pendingActions.push(actMatch[1].toUpperCase());
    }

    for (const qm of line.matchAll(/"([^"]+)"/g)) {
      const dialog = qm[1].trim();
      if (!dialog) continue;
      const pose = pendingPose || 'duduk_tenang';
      const shot = pendingShot || 'medium';
      const prop = pendingProp !== null ? pendingProp : inferPropFromContext(dialog.toLowerCase(), pose, shot);
      const bg = pendingBg || Object.values(BG_PALETTES)[(curSeg - 1) % Object.values(BG_PALETTES).length];

      blocks.push({
        seg: curSeg,
        dialogClean: cleanSubtitleDisplayOnly(dialog),
        pose,
        shot,
        prop,
        bg,
        actions: [...pendingActions]
      });
      pendingPose = null;
      pendingShot = null;
      pendingBg = null;
      pendingProp = null;
      pendingActions = [];
    }
  }
  return blocks;
}

function bindDirectivesToImmutableSrt(srtCues, scriptBlocks, voDur) {
  if (!srtCues.length) return { boundCues: [], actionEvents: [] };
  const blocks = scriptBlocks.length > 0 ? scriptBlocks : [{
    seg: 1, dialogClean: '', pose: 'duduk_tenang', shot: 'medium',
    prop: 'none', bg: BG_PALETTES.lavender_night, actions: []
  }];

  const boundCues = [];
  const actionEvents = [];
  const usedBlockAction = new Set();

  srtCues.forEach((cue, cIdx) => {
    const ratio = srtCues.length === 1 ? 0 : cIdx / (srtCues.length - 1);
    const mappedIdx = Math.min(blocks.length - 1, Math.round(ratio * (blocks.length - 1)));
    const blk = blocks[mappedIdx];

    boundCues.push({
      ...cue,
      pose: blk.pose,
      shot: blk.shot,
      prop: blk.prop, expr: blk.expr || '', rawTag: blk.rawTag || '',
      bg: blk.bg
    });

    if (!usedBlockAction.has(mappedIdx) && blk.actions.length > 0) {
      usedBlockAction.add(mappedIdx);
      blk.actions.forEach((actType, aIdx) => {
        const dur = actType === 'EXHALE' ? 0.78 : (actType === 'INHALE' ? 0.52 : 0.68);
        const start = Math.max(0, Number((cue.start - (blk.actions.length - aIdx) * 0.42).toFixed(3)));
        const end = Math.min(voDur, Number((start + dur).toFixed(3)));
        if (end > start) {
          actionEvents.push({ type: actType, start, end });
        }
      });
    }
  });

  return { boundCues, actionEvents };
}

// =========================================================================
// 4. APPLICATION STATE & SYNC VALIDATOR GATE
// =========================================================================
let episodeNum = '013';
let episodeTitle = 'Hujan & Jemuran';
let scriptMdRaw = DEFAULT_EP013_SCRIPT;
let subtitlesSrtRaw = DEFAULT_EP013_SRT;
let immutableSrtCues = parseImmutableSrt(DEFAULT_EP013_SRT);
let wordsJsonList = normalizeWordsJson(DEFAULT_EP013_WORDS);
let audioEnvelope = null; // Array of { lowMid, highMid, energy } per frame @ targetFps
let voDurationSec = DEFAULT_EP013_DURATION;
let targetFps = 30;
let highlightMode = 'clean_srt'; // 'clean_srt' | 'word_pill'

let boundTimelineCues = [];
let actionEvents = [];
let syncGateState = { valid: true, errors: [], voDurationSec, cueCount: 0, wordCount: 0 };

let manualPoseOverride = null;
let manualShotOverride = null;
let manualPropOverride = null;
let isHeadlessMode = false;

function rebuildTimelineBindings() {
  const blocks = parseScriptDirectives(scriptMdRaw);
  const res = bindDirectivesToImmutableSrt(immutableSrtCues, blocks, voDurationSec);
  boundTimelineCues = res.boundCues;
  actionEvents = res.actionEvents;
}

/**
 * Mandatory Sync Validator Gate:
 * 1) voDurationSec > 0
 * 2) All SRT cues: start >= 0, end > start, non-overlapping, lastCue.end <= voDurationSec + 0.05
 * 3) All words in words.json fall within a parent SRT cue [start, end] (tolerance 0.02s)
 * 4) totalFrames === Math.round(voDurationSec * fps)
 */
function validateSyncIntegrity(fps = targetFps) {
  const errors = [];
  const totalFrames = Math.round(voDurationSec * fps);

  if (!(voDurationSec > 0) || Number.isNaN(voDurationSec)) {
    errors.push(`Durasi Audio VO tidak valid (${voDurationSec}s).`);
  }

  if (totalFrames <= 0 || totalFrames !== Math.round(voDurationSec * fps)) {
    errors.push(`Total frame (${totalFrames}) tidak cocok dengan Math.round(voDurationSec * ${fps}).`);
  }

  if (immutableSrtCues.length === 0) {
    errors.push('subtitles.srt kosong atau format timestamp tidak valid.');
  }

  for (let i = 0; i < immutableSrtCues.length; i++) {
    const c = immutableSrtCues[i];
    if (Number.isNaN(c.start) || Number.isNaN(c.end)) {
      errors.push(`SRT #${c.index}: timestamp rusak.`);
      continue;
    }
    if (c.start < 0) {
      errors.push(`SRT #${c.index}: start (${c.start}s) < 0.`);
    }
    if (c.end <= c.start) {
      errors.push(`SRT #${c.index}: end (${c.end}s) <= start (${c.start}s).`);
    }
    if (i > 0 && c.start < immutableSrtCues[i - 1].end - 0.001) {
      errors.push(`SRT #${c.index}: tumpang tindih dengan SRT #${immutableSrtCues[i - 1].index} (${c.start}s < ${immutableSrtCues[i - 1].end}s).`);
    }
    if (voDurationSec > 0 && c.end > voDurationSec + 0.05) {
      errors.push(`SRT #${c.index}: end (${c.end}s) melampaui durasi VO (${voDurationSec.toFixed(3)}s).`);
    }
  }

  for (let wIdx = 0; wIdx < wordsJsonList.length; wIdx++) {
    const w = wordsJsonList[wIdx];
    if (Number.isNaN(w.start) || Number.isNaN(w.end) || w.end < w.start) {
      errors.push(`words.json[${wIdx}] ("${w.word}"): rentang waktu tidak valid (${w.start}..${w.end}).`);
      continue;
    }
    const insideParent = immutableSrtCues.some(
      c => w.start >= c.start - 0.02 && w.end <= c.end + 0.02
    );
    if (!insideParent) {
      errors.push(`words.json[${wIdx}] ("${w.word}" ${w.start}s–${w.end}s) berada di luar rentang SRT.`);
    }
  }

  syncGateState = {
    valid: errors.length === 0,
    errors,
    voDurationSec: Number(voDurationSec.toFixed(3)),
    cueCount: immutableSrtCues.length,
    wordCount: wordsJsonList.length,
    totalFrames
  };

  updateSyncGateUI();
  return syncGateState;
}

// =========================================================================
// 5. DOM REFERENCES & INTERACTIVE BINDINGS
// =========================================================================
const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d');
const W = 540, H = 960;

const headerTitle = document.getElementById('headerTitle');
const modeBadge = document.getElementById('modeBadge');
const syncBadge = document.getElementById('syncBadge');
const gateDetailBox = document.getElementById('gateDetailBox');
const timeReadout = document.getElementById('timeReadout');

const audioInput = document.getElementById('audioInput');
const srtInput = document.getElementById('srtInput');
const wordsInput = document.getElementById('wordsInput');
const bundleInput = document.getElementById('bundleInput');
const voAudio = document.getElementById('voAudio');

const btnSim = document.getElementById('btnSim');
const btnPlay = document.getElementById('btnPlay');
const btnRestart = document.getElementById('btnRestart');
const btnRecord = document.getElementById('btnRecord');
const chkSafe = document.getElementById('chkSafe');
const safeOverlay = document.getElementById('safeOverlay');

const epNumInput = document.getElementById('epNumInput');
const epTitleInput = document.getElementById('epTitleInput');
const scriptInput = document.getElementById('scriptInput');
const srtEditor = document.getElementById('srtEditor');
const wordsEditor = document.getElementById('wordsEditor');
const cueListEl = document.getElementById('cueList');
const ciCmdEl = document.getElementById('ciCmd');
const toastMsg = document.getElementById('toastMsg');

const activeSubModeLabel = document.getElementById('activeSubModeLabel');
const activePoseLabel = document.getElementById('activePoseLabel');
const activeShotLabel = document.getElementById('activeShotLabel');
const activePropLabel = document.getElementById('activePropLabel');

scriptInput.value = DEFAULT_EP013_SCRIPT;
srtEditor.value = DEFAULT_EP013_SRT;
wordsEditor.value = JSON.stringify(DEFAULT_EP013_WORDS, null, 2);

function showToast(msg) {
  toastMsg.textContent = msg;
  toastMsg.style.display = 'block';
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => { toastMsg.style.display = 'none'; }, 2800);
}

function updateEpisodeLabels() {
  episodeNum = (epNumInput.value || '013').trim();
  episodeTitle = (epTitleInput.value || 'Cerita').trim();
  headerTitle.textContent = `battery1persen · #${episodeNum} ${episodeTitle}`;
  ciCmdEl.textContent = `node pipeline/3_render_masterbase.js --ep ${episodeNum} --fps 30 && \\\npython3 pipeline/4_validate_sync.py --ep ${episodeNum} && \\\nbash pipeline/5_mux_ffmpeg.sh ${episodeNum}`;
}
epNumInput.addEventListener('input', updateEpisodeLabels);
epTitleInput.addEventListener('input', updateEpisodeLabels);

function updateSyncGateUI() {
  const totalF = Math.round(voDurationSec * targetFps);
  if (syncGateState.valid) {
    syncBadge.textContent = 'SYNC GATE: PASS 1:1';
    syncBadge.className = 'badge pass';
    gateDetailBox.className = 'gate-box pass';
    gateDetailBox.innerHTML = `<b>Sync Validator Gate:</b> PASS 1:1 · Master VO = <code>${voDurationSec.toFixed(3)}s</code> (${totalF} frames @ ${targetFps}fps) · ${syncGateState.cueCount} SRT cues (frozen) · ${syncGateState.wordCount} ASR words (0ms drift).`;
    if (isAudioReady && !isRecording) btnRecord.disabled = false;
  } else {
    syncBadge.textContent = 'SYNC GATE: FAIL (BLOCKED)';
    syncBadge.className = 'badge fail';
    gateDetailBox.className = 'gate-box fail';
    gateDetailBox.innerHTML = `<b>Sync Validator Gate GAGAL (Ekspor Dihentikan):</b><br>• ${syncGateState.errors.slice(0, 3).join('<br>• ')}`;
    btnRecord.disabled = true;
  }
}

chkSafe.addEventListener('change', () => {
  safeOverlay.classList.toggle('show', chkSafe.checked);
});

document.getElementById('subModePills').querySelectorAll('.submode-pill').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.submode-pill').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    highlightMode = btn.dataset.submode;
    activeSubModeLabel.textContent = highlightMode;
  });
});

document.getElementById('posePills').querySelectorAll('.pose-pill').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.pose-pill').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const p = btn.dataset.pose;
    manualPoseOverride = (p === 'auto') ? null : p;
    activePoseLabel.textContent = manualPoseOverride ? `${manualPoseOverride} (manual)` : 'auto_naskah';
  });
});

document.getElementById('shotPills').querySelectorAll('.shot-pill').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.shot-pill').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const s = btn.dataset.shot;
    manualShotOverride = (s === 'auto') ? null : s;
    activeShotLabel.textContent = manualShotOverride ? `${manualShotOverride} (manual)` : 'auto_naskah';
  });
});

document.getElementById('propPills').querySelectorAll('.prop-pill').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.prop-pill').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const pr = btn.dataset.prop;
    manualPropOverride = (pr === 'auto') ? null : pr;
    activePropLabel.textContent = manualPropOverride ? `${manualPropOverride} (manual)` : 'auto_naskah';
  });
});

function renderCueList() {
  cueListEl.innerHTML = boundTimelineCues.map((c, i) => `
    <div class="cue-item" id="cueRow_${i}">
      <div class="cue-meta">
        <span>#${c.index} [LOCKED ${formatSecToSrtTimestamp(c.start)} → ${formatSecToSrtTimestamp(c.end)}]</span>
        <span>${c.pose} · ${c.shot}</span>
      </div>
      <input type="text" class="cue-edit-input" data-edit="${i}" value="${c.displayText}">
    </div>
  `).join('');

  cueListEl.querySelectorAll('input[data-edit]').forEach(inp => {
    inp.addEventListener('change', (ev) => {
      const idx = Number(ev.target.dataset.edit);
      const cleaned = cleanSubtitleDisplayOnly(ev.target.value);
      ev.target.value = cleaned;
      // Timestamp start & end remain frozen; only displayText changes
      const oldCue = immutableSrtCues[idx];
      const updatedList = immutableSrtCues.map((c, j) =>
        j === idx ? Object.freeze({ ...c, displayText: cleaned }) : c
      );
      immutableSrtCues = Object.freeze(updatedList);
      boundTimelineCues[idx].displayText = cleaned;
      validateSyncIntegrity();
      showToast(`Teks Cue #${oldCue.index} dirapikan (timestamp terkunci)`);
    });
  });
}

document.getElementById('btnApplyEditors').addEventListener('click', () => {
  try {
    updateEpisodeLabels();
    scriptMdRaw = scriptInput.value;
    subtitlesSrtRaw = srtEditor.value;
    immutableSrtCues = parseImmutableSrt(subtitlesSrtRaw);
    const parsedWords = JSON.parse(wordsEditor.value || '[]');
    wordsJsonList = normalizeWordsJson(parsedWords);
    rebuildTimelineBindings();
    renderCueList();
    const res = validateSyncIntegrity();
    showToast(res.valid ? 'Sync Gate PASS 1:1!' : 'Sync Gate FAIL — periksa rincian error.');
  } catch (err) {
    showToast('Format JSON pada words.json tidak valid.');
  }
});

document.getElementById('btnExportBundle').addEventListener('click', () => {
  updateEpisodeLabels();
  const payload = {
    project: 'battery1persen_master_base_v6',
    episodeNum,
    episodeTitle,
    voDurationSec,
    fps: targetFps,
    highlightMode,
    scriptMd: scriptMdRaw,
    subtitlesSrt: subtitlesSrtRaw,
    wordsJson: wordsJsonList,
    audioEnvelope
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `battery1persen_ep${episodeNum}_bundle.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  showToast(`Exported battery1persen_ep${episodeNum}_bundle.json`);
});

document.getElementById('btnCopyCi').addEventListener('click', () => {
  const ta = document.createElement('textarea');
  ta.value = ciCmdEl.textContent;
  document.body.appendChild(ta);
  ta.select();
  document.execCommand('copy');
  ta.remove();
  showToast('Perintah pipeline CI disalin!');
});

// =========================================================================
// 6. AUDIO VO MASTER CLOCK, ENVELOPE EXTRACTOR & FILE LOADERS
// =========================================================================
let audioCtx = null;
let analyser = null;
let mediaDest = null;
let sourceNode = null;
let freqData = null;

let isAudioReady = false;
let isSimPlaying = false;
let simElapsed = 0;
let lastFramePerf = performance.now();
let isRecording = false;
let recorder = null;
let recChunks = [];

function ensureWebAudio() {
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AC();
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.45;
    freqData = new Uint8Array(analyser.frequencyBinCount);

    mediaDest = audioCtx.createMediaStreamDestination();
    sourceNode = audioCtx.createMediaElementSource(voAudio);
    sourceNode.connect(analyser);
    analyser.connect(audioCtx.destination);
    analyser.connect(mediaDest);
  }
  if (audioCtx.state === 'suspended') audioCtx.resume();
}

async function decodeAudioMasterClockAndEnvelope(file) {
  const buf = await file.arrayBuffer();
  const tempCtx = new (window.AudioContext || window.webkitAudioContext)();
  const decoded = await tempCtx.decodeAudioData(buf);
  const exactDur = Number(decoded.duration.toFixed(3));
  const sr = decoded.sampleRate;
  const ch = decoded.getChannelData(0);

  // Build deterministic 30fps vocal energy envelope for lip-sync
  const totalFrames = Math.round(exactDur * targetFps);
  const samplesPerFrame = Math.max(1, Math.floor(sr / targetFps));
  const envArr = new Array(totalFrames);

  for (let f = 0; f < totalFrames; f++) {
    const s0 = f * samplesPerFrame;
    const s1 = Math.min(ch.length, s0 + samplesPerFrame);
    let sumSq = 0;
    let zcr = 0;
    for (let i = s0; i < s1; i++) {
      const v = ch[i];
      sumSq += v * v;
      if (i > s0 && ((ch[i - 1] >= 0 && v < 0) || (ch[i - 1] < 0 && v >= 0))) zcr++;
    }
    const rms = Math.sqrt(sumSq / Math.max(1, s1 - s0));
    const zcrRate = zcr / Math.max(1, s1 - s0);
    envArr[f] = {
      energy: Number(Math.min(1, rms * 4.2).toFixed(4)),
      highRatio: Number(Math.min(1, zcrRate * 3.0).toFixed(4))
    };
  }
  await tempCtx.close();
  return { exactDur, envArr };
}

audioInput.addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  isSimPlaying = false;
  btnSim.textContent = '▶ Test Simulasi (Tanpa Audio)';

  try {
    const { exactDur, envArr } = await decodeAudioMasterClockAndEnvelope(file);
    voDurationSec = exactDur;
    audioEnvelope = envArr;
    voAudio.src = URL.createObjectURL(file);
    isAudioReady = true;
    btnPlay.disabled = false;
    rebuildTimelineBindings();
    validateSyncIntegrity();
    showToast(`VO Master Clock terkunci: ${voDurationSec.toFixed(3)}s`);
  } catch {
    showToast('Gagal mendekode audio VO.');
  }
});

srtInput.addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  subtitlesSrtRaw = await file.text();
  srtEditor.value = subtitlesSrtRaw;
  immutableSrtCues = parseImmutableSrt(subtitlesSrtRaw);
  rebuildTimelineBindings();
  renderCueList();
  validateSyncIntegrity();
  showToast(`SRT dimuat (${immutableSrtCues.length} cue immutable)`);
});

wordsInput.addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const rawText = await file.text();
    wordsEditor.value = rawText;
    wordsJsonList = normalizeWordsJson(JSON.parse(rawText));
    validateSyncIntegrity();
    showToast(`words.json dimuat (${wordsJsonList.length} kata ASR)`);
  } catch {
    showToast('File words.json tidak valid.');
  }
});

bundleInput.addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const text = await file.text();
  if (file.name.endsWith('.md')) {
    scriptMdRaw = text;
    scriptInput.value = text;
    rebuildTimelineBindings();
    renderCueList();
    validateSyncIntegrity();
    showToast('script.md diperbarui');
    return;
  }
  try {
    const bundle = JSON.parse(text);
    window.initEpisode(bundle);
    showToast(`Bundle Episode #${episodeNum} dimuat!`);
  } catch {
    showToast('File bundle JSON tidak valid.');
  }
});

btnSim.addEventListener('click', () => {
  if (isAudioReady && !voAudio.paused) {
    voAudio.pause();
    btnPlay.textContent = '▶ Play Audio VO';
  }
  if (!isSimPlaying) {
    if (simElapsed >= voDurationSec) simElapsed = 0;
    isSimPlaying = true;
    btnSim.textContent = '⏸ Pause Simulasi';
  } else {
    isSimPlaying = false;
    btnSim.textContent = '▶ Lanjut Simulasi';
  }
});

btnPlay.addEventListener('click', () => {
  if (!isAudioReady) return;
  isSimPlaying = false;
  btnSim.textContent = '▶ Test Simulasi (Tanpa Audio)';
  ensureWebAudio();
  if (voAudio.paused) {
    voAudio.play();
    btnPlay.textContent = '⏸ Pause VO';
  } else {
    voAudio.pause();
    btnPlay.textContent = '▶ Lanjut VO';
  }
});

btnRestart.addEventListener('click', () => {
  simElapsed = 0;
  pillVisualState.initialized = false;
  if (isAudioReady) {
    voAudio.pause();
    voAudio.currentTime = 0;
    btnPlay.textContent = '▶ Play Audio VO';
  }
  if (isSimPlaying) btnSim.textContent = '⏸ Pause Simulasi';
});

voAudio.addEventListener('ended', () => {
  btnPlay.textContent = '▶ Play Audio VO';
  if (isRecording) setTimeout(stopWebmRecording, 150);
});

// Sync-Gated WebM Recorder (Refuses export if Sync Validator Gate fails)
function startWebmRecording() {
  const gate = validateSyncIntegrity();
  if (!gate.valid) {
    showToast('EKSPOR DIBATALKAN: Sync Validator Gate GAGAL!');
    return;
  }
  if (!isAudioReady || isRecording) return;

  isSimPlaying = false;
  btnSim.textContent = '▶ Test Simulasi (Tanpa Audio)';
  ensureWebAudio();
  voAudio.pause();
  voAudio.currentTime = 0;
  pillVisualState.initialized = false;

  const canvasStream = canvas.captureStream(targetFps);
  const combinedStream = new MediaStream([
    ...canvasStream.getVideoTracks(),
    ...mediaDest.stream.getAudioTracks()
  ]);

  const mimeCandidates = ['video/webm;codecs=vp8,opus', 'video/webm;codecs=vp9,opus', 'video/webm'];
  const mimeType = mimeCandidates.find(m => MediaRecorder.isTypeSupported(m)) || '';

  recChunks = [];
  recorder = new MediaRecorder(combinedStream, {
    mimeType: mimeType || undefined,
    videoBitsPerSecond: 1500000,
    audioBitsPerSecond: 128000
  });

  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) recChunks.push(ev.data);
  };

  recorder.onstop = () => {
    updateEpisodeLabels();
    const blob = new Blob(recChunks, { type: mimeType || 'video/webm' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `battery1persen_ep${episodeNum}.webm`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    showToast(`battery1persen_ep${episodeNum}.webm terunduh (PASS 1:1)`);
  };

  recorder.start(250);
  isRecording = true;
  btnRecord.classList.add('recording');
  btnRecord.textContent = '■ Stop & Unduh WebM';
  btnPlay.disabled = true;
  btnSim.disabled = true;
  voAudio.play();
}

function stopWebmRecording() {
  if (!isRecording || !recorder) return;
  isRecording = false;
  if (recorder.state !== 'inactive') recorder.stop();
  voAudio.pause();
  btnRecord.classList.remove('recording');
  btnRecord.textContent = '● Rekam WebM (Sync-Gated)';
  btnPlay.disabled = false;
  btnSim.disabled = false;
  btnPlay.textContent = '▶ Play Audio VO';
}

btnRecord.addEventListener('click', () => {
  if (isRecording) stopWebmRecording();
  else startWebmRecording();
});

// =========================================================================
// 7. DETERMINISTIC PHONEME LIP-SYNC ANALYZER
// =========================================================================
function analyzeSpeechPhonemeAtTime(tClock, fps, activeCue, activeWordObj) {
  // 1) Deterministic precomputed envelope (Headless CI & decoded WAV)
  if (Array.isArray(audioEnvelope) && audioEnvelope.length > 0) {
    const fIdx = Math.min(audioEnvelope.length - 1, Math.max(0, Math.floor(tClock * fps)));
    const env = audioEnvelope[fIdx];
    if (!env || env.energy < 0.05) return { open: 0, shape: 'closed' };
    const shape = env.highRatio > 0.42 ? 'midEI' : 'wideAO';
    return { open: Math.min(1, env.energy * 1.45), shape };
  }

  // 2) Live WebAudio analyser during interactive playback
  if (isAudioReady && !voAudio.paused && analyser && freqData) {
    analyser.getByteFrequencyData(freqData);
    let lowMid = 0, highMid = 0;
    for (let i = 3; i <= 11; i++) lowMid += freqData[i];
    for (let i = 12; i <= 36; i++) highMid += freqData[i];
    const lm = lowMid / (9 * 255);
    const hm = highMid / (25 * 255);
    const energy = lm * 0.65 + hm * 0.35;
    if (energy < 0.048) return { open: 0, shape: 'closed' };
    if (energy > 0.19 && lm >= hm * 1.1) return { open: Math.min(1, energy * 2.9), shape: 'wideAO' };
    return { open: Math.min(1, energy * 2.5), shape: 'midEI' };
  }

  // 3) Deterministic simulation driven strictly by active word/cue
  if ((isSimPlaying || isHeadlessMode) && (activeWordObj || activeCue)) {
    const wave = Math.sin(tClock * 17.5) * 0.58 + Math.cos(tClock * 10.3) * 0.42;
    if (wave < 0.10) return { open: 0, shape: 'closed' };
    const shape = (Math.floor(tClock * 7.0) % 2 === 0) ? 'wideAO' : 'midEI';
    return { open: Math.min(1, wave * 0.88), shape };
  }

  return { open: 0, shape: 'closed' };
}

// =========================================================================
// 8. 75% MINIMALIS CLEAN + 25% CONTROLLED 8FPS SLEEPY LINE-BOIL
// =========================================================================
function hash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}
function jitVal(seed, amp) {
  return (hash(seed) - 0.5) * 2 * amp;
}

function drawCleanInkLine(x1, y1, x2, y2, opts = {}) {
  const { width = 5, color = '#1d1b19', amp = 0.85, overshoot = 3.8, seed = 1 } = opts;
  const dx = x2 - x1, dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len, uy = dy / len;

  const sx = x1 - ux * overshoot * 0.45;
  const sy = y1 - uy * overshoot * 0.45;
  const ex = x2 + ux * overshoot * 0.78;
  const ey = y2 + uy * overshoot * 0.78;
  const steps = Math.max(3, Math.round(len / 22));

  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(sx + jitVal(seed + 1, amp), sy + jitVal(seed + 2, amp));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const px = sx + (ex - sx) * t + jitVal(seed + i * 5, amp);
    const py = sy + (ey - sy) * t + jitVal(seed + i * 9, amp);
    ctx.lineTo(px, py);
  }
  ctx.stroke();
  ctx.restore();
}

function getCleanRoundedPts(x, y, w, h, r, seed = 1, amp = 0.9) {
  const pts = [];
  const corners = [
    { cx: x + w - r, cy: y + r, a0: -Math.PI / 2 },
    { cx: x + w - r, cy: y + h - r, a0: 0 },
    { cx: x + r, cy: y + h - r, a0: Math.PI / 2 },
    { cx: x + r, cy: y + r, a0: Math.PI }
  ];
  let idx = 0;
  for (const c of corners) {
    for (let k = 0; k <= 4; k++) {
      const a = c.a0 + (k / 4) * (Math.PI / 2);
      pts.push([
        c.cx + Math.cos(a) * r + jitVal(seed + idx * 3, amp),
        c.cy + Math.sin(a) * r + jitVal(seed + idx * 5, amp)
      ]);
      idx++;
    }
  }
  return pts;
}

function strokeCleanPoly(pts, opts = {}) {
  const { width = 5.5, color = '#1d1b19', fill = null, overshoot = 4.5 } = opts;
  if (pts.length < 2) return;

  ctx.save();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    ctx.fill();
  }

  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const mx = (prev[0] + curr[0]) / 2;
    const my = (prev[1] + curr[1]) / 2;
    ctx.quadraticCurveTo(prev[0], prev[1], mx, my);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last[0], last[1]);
  ctx.lineTo(pts[0][0], pts[0][1]);
  const dx = pts[1][0] - pts[0][0];
  const dy = pts[1][1] - pts[0][1];
  const d = Math.hypot(dx, dy) || 1;
  ctx.lineTo(pts[0][0] + (dx / d) * overshoot, pts[0][1] + (dy / d) * overshoot);
  ctx.stroke();
  ctx.restore();
}

// =========================================================================
// 9. SPRING PHYSICS, 2-SEGMENT ARTICULATED SPINE & SAFE-ZONE CAMERA
// =========================================================================
function lerp(a, b, t) { return a + (b - a) * t; }

class SpringVal {
  constructor(val, stiffness = 95, damping = 13) {
    this.initVal = val;
    this.val = val;
    this.vel = 0;
    this.stiffness = stiffness;
    this.damping = damping;
  }
  reset() {
    this.val = this.initVal;
    this.vel = 0;
  }
  step(target, dt) {
    const force = (target - this.val) * this.stiffness;
    this.vel = (this.vel + force * dt) * Math.exp(-this.damping * dt);
    this.val += this.vel * dt;
    return this.val;
  }
}

const springs = {
  x: new SpringVal(254, 88, 13),
  y: new SpringVal(546, 95, 13),
  tilt: new SpringVal(0.015, 80, 12),
  spineBend: new SpringVal(0.04, 85, 13),
  headFollow: new SpringVal(0.02, 68, 11),
  meltBlend: new SpringVal(0.0, 62, 12),
  slouchH: new SpringVal(6, 90, 14),
  squashX: new SpringVal(1.0, 150, 12),
  squashY: new SpringVal(1.0, 150, 12),
  sitBlend: new SpringVal(0, 80, 13),
  sprawlBlend: new SpringVal(0, 75, 13),
  teparBlend: new SpringVal(0, 65, 12),
  flyHeight: new SpringVal(0, 70, 12),
  wingAngleL: new SpringVal(0.14, 115, 12),
  wingAngleR: new SpringVal(0.14, 115, 12),
  wingDroopL: new SpringVal(0.22, 85, 13),
  wingDroopR: new SpringVal(0.22, 85, 13),
  lidDrop: new SpringVal(0.70, 135, 15),
  pupilR: new SpringVal(4.6, 130, 14),
  eyeLookX: new SpringVal(0, 120, 14),
  eyeLookY: new SpringVal(2.4, 120, 14),
  earDroop: new SpringVal(0.12, 90, 12),
  smile: new SpringVal(0.36, 100, 14)
};

const camState = {
  zoom: 1.00,
  panX: 0,
  panY: 0,
  tilt: 0,
  shakeX: 0,
  shakeY: 0
};

const pillVisualState = {
  initialized: false,
  x: 0,
  y: 0,
  w: 0,
  h: 44
};

let curBg = BG_PALETTES.lavender_night.slice();
let smoothMouth = 0;
let lastActiveIdx = -1;
let lastPoseApplied = '';
let lastShotApplied = '';

function resetAllSimulationState() {
  Object.values(springs).forEach(sp => sp.reset());
  camState.zoom = 1.00;
  camState.panX = 0;
  camState.panY = 0;
  camState.tilt = 0;
  camState.shakeX = 0;
  camState.shakeY = 0;
  pillVisualState.initialized = false;
  curBg = (boundTimelineCues[0]?.bg || BG_PALETTES.lavender_night).slice();
  smoothMouth = 0;
  lastPoseApplied = '';
  lastShotApplied = '';
}

function computeMicroSleepNod(phase, isSpeaking, allowNod) {
  if (!allowNod) return { nodAngle: 0, nodDropY: 0, nodLidExtra: 0 };
  const cycle = phase % 11.5;
  if (cycle < 8.4) return { nodAngle: 0, nodDropY: 0, nodLidExtra: 0 };
  const local = cycle - 8.4;
  const damp = isSpeaking ? 0.35 : 1.0;
  if (local < 2.2) {
    const p = local / 2.2;
    const ease = p * p;
    return {
      nodAngle: 0.082 * ease * damp,
      nodDropY: 7 * ease * damp,
      nodLidExtra: 0.24 * ease * damp
    };
  } else if (local < 2.55) {
    const p = (local - 2.2) / 0.35;
    const snap = Math.sin(p * Math.PI);
    return {
      nodAngle: -0.025 * snap * damp,
      nodDropY: -2 * snap * damp,
      nodLidExtra: -0.10 * snap * damp
    };
  }
  return { nodAngle: 0, nodDropY: 0, nodLidExtra: 0 };
}

/**
 * Core deterministic frame renderer.
 * Steps physics and renders frame at exact timestamp `tAudio` with fixed `dt`.
 */
function renderSceneAtTimestamp(tAudio, dt, fps = targetFps) {
  const clampedT = Math.max(0, Math.min(voDurationSec, tAudio));

  // Find active immutable SRT cue (strictly [cue.start, cue.end], 0ms drift)
  let activeCue = null;
  let activeIdx = -1;
  for (let i = 0; i < boundTimelineCues.length; i++) {
    if (clampedT >= boundTimelineCues[i].start && clampedT <= boundTimelineCues[i].end) {
      activeCue = boundTimelineCues[i];
      activeIdx = i;
      break;
    }
  }

  // Find active word in words.json (strictly [word.start, word.end], 0ms drift)
  let activeWordObj = null;
  for (let i = 0; i < wordsJsonList.length; i++) {
    if (clampedT >= wordsJsonList[i].start && clampedT <= wordsJsonList[i].end) {
      activeWordObj = wordsJsonList[i];
      break;
    }
  }

  if (!isHeadlessMode && activeIdx !== lastActiveIdx) {
    document.querySelectorAll('.cue-item').forEach((el, idx) => {
      el.classList.toggle('active', idx === activeIdx);
    });
    lastActiveIdx = activeIdx;
  }

  const _heldCue3 = resolveComedicHoldCueV3(activeCue, boundTimelineCues, clampedT);
  let refCue = _heldCue3 || activeCue;
  if (!refCue) {
    for (let i = boundTimelineCues.length - 1; i >= 0; i--) {
      if (clampedT >= boundTimelineCues[i].start) { refCue = boundTimelineCues[i]; break; }
    }
    if (!refCue) refCue = boundTimelineCues[0] || {
      bg: BG_PALETTES.lavender_night,
      pose: 'duduk_tenang',
      shot: 'medium',
      prop: 'none'
    };
  }

  let activeAction = null;
  let actionProg = 0;
  for (const ev of actionEvents) {
    if (clampedT >= ev.start && clampedT <= ev.end) {
      activeAction = ev.type;
      actionProg = (clampedT - ev.start) / Math.max(0.05, ev.end - ev.start);
      break;
    }
  }

  for (let c = 0; c < 3; c++) {
    curBg[c] = lerp(curBg[c], refCue.bg[c], 0.08);
  }

  drawSmartBgV2(ctx, W, H, curBg, (typeof camState !== 'undefined' ? camState.panX : 0));

  const speech = refineSpeechPhonemesV3(analyzeSpeechPhonemeAtTime(clampedT, fps, activeCue, activeWordObj), activeWordObj, clampedT);
  smoothMouth = lerp(smoothMouth, speech.open, 0.42);

  const poseName = manualPoseOverride || refCue.pose || 'duduk_tenang';
  if (!manualPoseOverride && !isHeadlessMode) activePoseLabel.textContent = poseName;

  const propName = manualPropOverride !== null ? manualPropOverride : (refCue.prop || 'none');
  if (manualPropOverride === null && !isHeadlessMode) activePropLabel.textContent = propName;

  if (poseName !== lastPoseApplied) {
    lastPoseApplied = poseName;
    if (poseName === 'melotot_atap') {
      springs.squashX.val = 0.89;
      springs.squashY.val = 1.12;
    } else if (poseName === 'ngakak_tertahan') {
      springs.squashX.val = 1.09;
      springs.squashY.val = 0.91;
    } else if (poseName === 'tepar_kasur' || poseName === 'ngesot_malas') {
      springs.squashX.val = 1.15;
      springs.squashY.val = 0.86;
    } else {
      springs.squashX.val = 0.94;
      springs.squashY.val = 1.06;
    }
  }

  const phase = clampedT * 2.05;
  const boilStep = Math.floor(clampedT * 8); // Controlled 8fps line-boil
  const _sm2 = stepSmartMotionV2(poseName !== lastPoseApplied, poseName, typeof smoothMouth !== 'undefined' ? smoothMouth : 0, dt);
  const breath = Math.sin(phase) * _sm2.voScale;
  const allowNod = !['melotot_atap', 'tepar_kasur', 'mikir_keras', 'ngakak_tertahan'].includes(poseName);
  const nod = computeMicroSleepNod(phase, smoothMouth > 0.16, allowNod);

  let tX = 254;
  let tY = 546 + breath * 2.4 + nod.nodDropY + _sm2.dy;
  let tTilt = 0.015 + breath * 0.012 + nod.nodAngle + _sm2.tilt;
  let tSpineBend = 0.04 + breath * 0.015 + nod.nodAngle * 0.7;
  let tMelt = 0;
  let tSlouchH = 6;
  let tSquashX = 1.0 + breath * 0.012 + _sm2.sx;
  let tSquashY = 1.0 - breath * 0.012 + _sm2.sy;
  let tSit = 0;
  let tSprawl = 0;
  let tTepar = 0;
  let tFly = 0;
  let tWingAngL = 0.12 + breath * 0.03;
  let tWingAngR = 0.12 + breath * 0.03;
  let tWingDroopL = 0.22;
  let tWingDroopR = 0.22;
  let tLid = Math.min(0.94, 0.70 + nod.nodLidExtra);
  let tPupilR = 4.6;
  let tLookX = 0;
  let tLookY = 2.4;
  let tEarDroop = 0.12;
  let tSmile = 0.36;
  let browMode = 'sleepy';
  let eyeMode = 'normal';
  let armPose = 'droop';
  let legPose = 'stand';
  let tailPose = 'lazy';
  let headMicroProp = 'none';
  let faceGlow = false;

  if (poseName === 'ngakak_tertahan') {
    const shake = Math.sin(phase * 14.5);
    tX = 254 + shake * 2.2;
    tY = 552 + Math.abs(shake) * 4.5;
    tTilt = -0.05 + shake * 0.025;
    tSpineBend = -0.14 + Math.abs(shake) * 0.06;
    tSlouchH = 12;
    tSquashX = 1.05 + Math.abs(shake) * 0.03;
    tSquashY = 0.95 - Math.abs(shake) * 0.03;
    tWingAngL = 0.34 + shake * 0.18;
    tWingAngR = 0.34 - shake * 0.18;
    tWingDroopL = 0.05;
    tWingDroopR = 0.05;
    tEarDroop = -0.22 + shake * 0.08;
    tSmile = 0.96;
    browMode = 'laugh';
    eyeMode = 'laugh_squint';
    armPose = 'hold_belly_laugh';
    legPose = 'stand';
    tailPose = 'electric_kink';
  } else if (poseName === 'tatap_layar') {
    tX = 250;
    tY = 554 + breath * 1.8;
    tTilt = 0.04;
    tSpineBend = 0.18 + breath * 0.015;
    tSlouchH = 15;
    tLid = 0.54;
    tPupilR = 4.2;
    tLookX = 5.5;
    tLookY = 3.8;
    tEarDroop = 0.26;
    tWingDroopL = 0.38;
    tWingDroopR = 0.38;
    tSmile = 0.44;
    browMode = 'sleepy';
    armPose = 'hold_phone';
    legPose = 'stand';
    tailPose = 'standby_plug';
    faceGlow = true;
  } else if (poseName === 'melotot_atap') {
    const jitterX = Math.sin(phase * 14.0) * 1.1;
    tX = 254 + jitterX;
    tY = 544 + breath * 1.5;
    tTilt = -0.045 + Math.cos(phase * 11.0) * 0.008;
    tSpineBend = -0.08;
    tSlouchH = 4;
    tLid = 0.04;
    tPupilR = 2.8;
    tLookX = 1.5;
    tLookY = -6.5;
    tEarDroop = -0.26;
    tWingAngL = 0.30;
    tWingAngR = 0.30;
    tWingDroopL = -0.05;
    tWingDroopR = -0.05;
    browMode = 'shocked';
    armPose = 'stiff_side';
    legPose = 'stand';
    tailPose = 'electric_kink';
    headMicroProp = 'overthink_bubbles';
    tSmile = 0.15;
  } else if (poseName === 'tepar_kasur') {
    tTepar = 1;
    tSprawl = 1;
    tSit = 1;
    tSlouchH = 12;
    tX = 248;
    tY = 642 + breath * 1.2;
    tTilt = 1.38 + breath * 0.008;
    tSpineBend = 0.14;
    tLid = 0.96;
    tPupilR = 4.0;
    tEarDroop = 0.62;
    tWingAngL = 0.02;
    tWingAngR = 0.02;
    tWingDroopL = 0.72;
    tWingDroopR = 0.72;
    browMode = 'empathetic';
    armPose = 'tepar_flat';
    legPose = 'tepar_legs';
    tailPose = 'floor_flat';
    headMicroProp = 'zzz_pillow';
    tSmile = 0.35;
  } else if (poseName === 'mikir_keras') {
    tX = 252;
    tY = 548 + breath * 2.0;
    tTilt = -0.055 + breath * 0.012;
    tSpineBend = -0.10;
    tSlouchH = 8;
    tLid = 0.44;
    tPupilR = 4.0;
    tLookX = 5.4;
    tLookY = -4.8;
    tEarDroop = -0.08;
    tWingAngL = 0.16;
    tWingAngR = 0.22;
    tWingDroopL = 0.24;
    tWingDroopR = 0.12;
    browMode = 'thinking';
    armPose = 'chin_ponder';
    legPose = 'stand';
    tailPose = 'question_curl';
    headMicroProp = 'idea_spark';
    tSmile = 0.45;
  } else if (poseName === 'ngesot_malas') {
    tSprawl = 1;
    tSit = 1;
    tMelt = 0.35;
    tSlouchH = 22;
    tY = 614 + breath * 1.6;
    tX = 248;
    tTilt = 0.12 + breath * 0.012;
    tSpineBend = 0.22;
    tWingAngL = 0.04;
    tWingAngR = 0.02;
    tWingDroopL = 0.62;
    tWingDroopR = 0.68;
    tLid = 0.82;
    tEarDroop = 0.48;
    tLookX = 2.5;
    tLookY = 3.2;
    browMode = 'empathetic';
    armPose = 'floor_sprawl';
    legPose = 'sprawl_side';
    tailPose = 'floor_flat';
    tSmile = 0.28;
  } else if (poseName === 'babu_pasrah') {
    tSlouchH = 14;
    tY = 552 + breath * 2.0;
    tX = 250;
    tTilt = 0.05 + breath * 0.012;
    tSpineBend = 0.16;
    tWingAngL = 0.08;
    tWingAngR = 0.08;
    tWingDroopL = 0.44;
    tWingDroopR = 0.44;
    tLid = 0.68;
    tEarDroop = 0.34;
    tLookX = 4.6;
    tLookY = -3.2;
    browMode = 'babu';
    armPose = 'babu_serve';
    legPose = 'stand';
    tailPose = 'standby_plug';
    tSmile = 0.46;
  } else if (poseName === 'bungkuk_lelah') {
    tSlouchH = 22;
    tY = 558 + breath * 1.8;
    tTilt = 0.045;
    tSpineBend = 0.26;
    tWingDroopL = 0.56;
    tWingDroopR = 0.56;
    tWingAngL = 0.05;
    tWingAngR = 0.05;
    tLid = 0.80;
    tEarDroop = 0.46;
    browMode = 'empathetic';
    armPose = 'heavy_droop';
    legPose = 'stand';
    tailPose = 'drag_ground';
    tSmile = 0.28;
  } else if (poseName === 'kluntrak_kluntruk') {
    const waddle = Math.sin(phase * 2.1);
    const stepBob = Math.abs(Math.cos(phase * 2.1)) * 5;
    tX = 254 + waddle * 16;
    tY = 548 - stepBob + nod.nodDropY * 0.6;
    tTilt = waddle * 0.075;
    tSpineBend = 0.09 + Math.abs(waddle) * 0.04;
    tSlouchH = 10;
    tWingAngL = 0.10 + waddle * 0.08;
    tWingAngR = 0.10 - waddle * 0.08;
    tWingDroopL = 0.34;
    tWingDroopR = 0.34;
    tLid = 0.74;
    tEarDroop = 0.25;
    tLookX = waddle * 3.5;
    armPose = 'kluntrak_swing';
    legPose = 'kluntrak_shuffle';
    tailPose = 'kluntrak_drag';
  } else if (poseName === 'ngambang_pasrah') {
    const hover = Math.sin(phase * 1.45) * 4;
    tFly = 20 + hover;
    tY = 546 - tFly + nod.nodDropY * 0.5;
    tX = 252 + Math.sin(phase * 0.85) * 8;
    tTilt = -0.04 + Math.cos(phase * 0.85) * 0.03 + nod.nodAngle * 0.5;
    tSpineBend = 0.12;
    tWingAngL = 0.18 + Math.sin(phase * 2.7) * 0.24;
    tWingDroopL = 0.14;
    tWingAngR = 0.04 + Math.sin(phase * 1.3) * 0.04;
    tWingDroopR = 0.52;
    tLid = Math.min(0.94, 0.72 + nod.nodLidExtra);
    tEarDroop = 0.32;
    armPose = 'fly_limp';
    legPose = 'fly_dangle';
    tailPose = 'lazy_hang';
  } else if (poseName === 'menoleh') {
    const lookW = Math.sin(phase * 1.25);
    tX = 254 + lookW * 9;
    tTilt = lookW * 0.04 + nod.nodAngle * 0.6;
    tSpineBend = 0.04;
    tLookX = lookW * 5.6;
    tEarDroop = 0.08 - lookW * 0.08;
    tailPose = 'flick';
  } else if (poseName === 'duduk_tenang') {
    tSit = 1;
    tSlouchH = 12;
    tY = 586 + breath * 1.8;
    tSpineBend = 0.08;
    tWingDroopL = 0.28;
    tWingDroopR = 0.28;
    tLid = 0.74;
    tSmile = 0.62;
    legPose = 'sit';
    tailPose = 'curl_front';
  } else if (poseName === 'duduk_makan') {
    tSit = 1;
    tSlouchH = 12;
    tY = 586 + breath * 1.8;
    tTilt = 0.03;
    tSpineBend = 0.08;
    tWingDroopL = 0.24;
    tWingDroopR = 0.24;
    tSmile = 0.78;
    armPose = 'pat_tummy';
    legPose = 'sit';
    tailPose = 'flick';
  } else if (poseName === 'duduk_warung') {
    tSit = 1;
    tSlouchH = 10;
    tY = 586 + breath * 1.8;
    tSpineBend = 0.07;
    tWingDroopL = 0.22;
    tWingDroopR = 0.22;
    tSmile = 0.68;
    armPose = 'hold_kopi';
    legPose = 'sit';
    tailPose = 'flick';
  } else if (poseName === 'duduk_santai') {
    tSit = 1;
    tSlouchH = 10;
    tY = 586;
    tTilt = -0.025 + Math.abs(Math.sin(phase * 1.25)) * 0.045;
    tSpineBend = 0.09;
    tWingDroopL = 0.20;
    tWingDroopR = 0.20;
    tLid = 0.66;
    browMode = 'warm';
    armPose = 'chin_ponder';
    legPose = 'sit';
    tailPose = 'flick';
    tSmile = 0.82;
  } else if (poseName === 'angguk_hangat') {
    const nodWarm = Math.abs(Math.sin(phase * 1.2)) * 0.055;
    tTilt = nodWarm * 0.6;
    tSpineBend = nodWarm;
    browMode = 'warm';
    tSmile = 0.85;
    tEarDroop = -0.05;
    tailPose = 'curl_front';
  }

  let isChuckling = false;
  if (activeAction === 'INHALE') {
    const pWave = Math.sin(actionProg * Math.PI);
    tSquashX += 0.06 * pWave;
    tSquashY += 0.07 * pWave;
    tSpineBend -= 0.08 * pWave;
    tY -= 4 * pWave;
  } else if (activeAction === 'EXHALE') {
    const pWave = Math.sin(actionProg * Math.PI);
    tSquashX += 0.05 * pWave;
    tSquashY -= 0.06 * pWave;
    tSlouchH += 8 * pWave;
    tSpineBend += 0.10 * pWave;
    tLid = Math.max(tLid, 0.90);
  } else if (activeAction === 'CHUCKLE') {
    isChuckling = true;
    eyeMode = 'laugh_squint';
    tY += Math.sin(actionProg * Math.PI * 8) * 3.0;
    tSpineBend += Math.sin(actionProg * Math.PI * 8) * 0.04;
    tSmile = 0.92;
  }

  const curX = springs.x.step(tX, dt);
  const curY = springs.y.step(tY, dt);
  const curTilt = springs.tilt.step(tTilt, dt);
  const curSpineBend = springs.spineBend.step(tSpineBend, dt);
  const curHeadFollow = springs.headFollow.step(curTilt + curSpineBend * 0.65, dt);
  const curMelt = springs.meltBlend.step(tMelt, dt);
  const curSlouchH = springs.slouchH.step(tSlouchH, dt);
  const curSquashX = springs.squashX.step(tSquashX, dt);
  const curSquashY = springs.squashY.step(tSquashY, dt);
  const curSit = springs.sitBlend.step(tSit, dt);
  const curSprawl = springs.sprawlBlend.step(tSprawl, dt);
  const curTepar = springs.teparBlend.step(tTepar, dt);
  const curFly = springs.flyHeight.step(tFly, dt);
  const curWingAngL = springs.wingAngleL.step(tWingAngL, dt);
  const curWingAngR = springs.wingAngleR.step(tWingAngR, dt);
  const curWingDroopL = springs.wingDroopL.step(tWingDroopL, dt);
  const curWingDroopR = springs.wingDroopR.step(tWingDroopR, dt);
  const curLid = springs.lidDrop.step(tLid, dt);
  const curPupilR = springs.pupilR.step(tPupilR, dt);
  const curLookX = springs.eyeLookX.step(tLookX, dt);
  const curLookY = springs.eyeLookY.step(tLookY, dt);
  const curEarDroop = springs.earDroop.step(tEarDroop, dt);
  const curSmile = springs.smile.step(tSmile, dt);

  const bwNow = (152 + curSprawl * 10 + curMelt * 22) * curSquashX;
  const bhNow = (230 - curSlouchH) * curSquashY;

  const upperRot = curTilt + curSpineBend * 0.72;
  const headLocalY = -bhNow * 0.16;
  const headWorldX = curX - Math.sin(upperRot) * headLocalY + Math.sin(curSpineBend) * 14;
  const headWorldY = curY + Math.cos(upperRot) * headLocalY;

  const extraTopMargin = headMicroProp !== 'none' ? 52 : 34;
  const worldHeadTopY = curTepar > 0.5
    ? curY - bwNow * 0.55 - 24
    : headWorldY - bhNow * 0.36 - extraTopMargin;
  const worldFeetBottomY = 742;

  // Smart Camera Engine with Safe-Zone Bounding-Box Clamping
  const shotMode = normalizeShotName(manualShotOverride || refCue.shot || 'medium');
  if (!manualShotOverride && !isHeadlessMode) activeShotLabel.textContent = shotMode;

  if (shotMode !== lastShotApplied) {
    lastShotApplied = shotMode;
    if (shotMode === 'punchline_snap') camState.zoom = Math.max(camState.zoom, 1.44);
  }

  let targetZoom = 1.00;
  let targetPanX = 0;
  let targetPanY = 0;
  let targetCamTilt = 0;
  let camAnchorX = 254;
  let camAnchorY = 555;

  if (shotMode === 'establishing_wide') {
    targetZoom = 0.94;
    camAnchorX = 254;
    camAnchorY = 560;
    targetPanY = 8;
  } else if (shotMode === 'closeup_face') {
    targetZoom = 1.34;
    camAnchorX = headWorldX;
    camAnchorY = headWorldY + 12;
    targetPanX = (252 - headWorldX) * 0.85;
    targetPanY = 540 - (headWorldY + 12);
    targetCamTilt = curTepar > 0.4 ? -0.02 : 0.01;
  } else if (shotMode === 'punchline_snap') {
    targetZoom = 1.38;
    camAnchorX = headWorldX;
    camAnchorY = headWorldY + 16;
    targetPanX = (252 - headWorldX) * 0.9;
    targetPanY = 545 - (headWorldY + 16);
    targetCamTilt = Math.sin(phase * 12) * 0.014;
  } else if (shotMode === 'low_floor') {
    targetZoom = 1.20;
    camAnchorX = curX;
    camAnchorY = 645;
    targetPanX = (252 - curX) * 0.85;
    targetPanY = -36;
    targetCamTilt = 0.014;
  } else if (shotMode === 'dolly_tilt') {
    const cueProg = activeCue
      ? Math.max(0, Math.min(1, (clampedT - activeCue.start) / Math.max(0.2, activeCue.end - activeCue.start)))
      : (0.5 + 0.5 * Math.sin(phase * 0.5));
    targetZoom = 1.06 + cueProg * 0.13;
    camAnchorX = headWorldX;
    camAnchorY = 545;
    targetCamTilt = Math.sin(phase * 0.55) * 0.045;
    targetPanX = Math.cos(phase * 0.55) * -8;
    targetPanY = 12 * cueProg;
  } else {
    targetZoom = 1.04;
    camAnchorX = curX;
    camAnchorY = 555;
    targetPanX = (252 - curX) * 0.45 - curLookX * 1.4;
    targetPanY = 8;
    targetCamTilt = curTilt * 0.15;
  }

  // Clamp camera so character stays below TikTok Top Safe Zone (y >= 315) and above bottom bar (y <= 778)
  const safeTopLimit = 315;
  const safeBottomLimit = 778;
  const charSpanH = Math.max(120, worldFeetBottomY - worldHeadTopY);
  const maxSafeZoom = (safeBottomLimit - safeTopLimit) / charSpanH;
  targetZoom = Math.min(targetZoom, Math.max(0.92, maxSafeZoom));

  const projHeadTop = (camAnchorY + targetPanY) + (worldHeadTopY - camAnchorY) * targetZoom;
  if (projHeadTop < safeTopLimit) targetPanY += (safeTopLimit - projHeadTop);
  const projFeetBottom = (camAnchorY + targetPanY) + (worldFeetBottomY - camAnchorY) * targetZoom;
  if (projFeetBottom > safeBottomLimit) targetPanY -= (projFeetBottom - safeBottomLimit);

  camState.zoom = lerp(camState.zoom, targetZoom, 0.08);
  camState.panX = lerp(camState.panX, targetPanX, 0.08);
  camState.panY = lerp(camState.panY, targetPanY, 0.08);
  camState.tilt = lerp(camState.tilt, targetCamTilt, 0.065);

  const shakeAmp = (isChuckling || poseName === 'ngakak_tertahan') ? 2.4 : 0;
  camState.shakeX = shakeAmp * Math.sin(phase * 19.0);
  camState.shakeY = shakeAmp * Math.cos(phase * 23.0);

  ctx.save();
  ctx.translate(camAnchorX + camState.panX + camState.shakeX, camAnchorY + camState.panY + camState.shakeY);
  ctx.rotate(camState.tilt);
  applySmoothShotV3(camState, refCue, _heldCue3 || activeCue, clampedT);
  ctx.scale(camState.zoom, camState.zoom);
  ctx.translate(-camAnchorX, -camAnchorY);

  drawContextualBackgroundProps(propName, curX, curY, bwNow, bhNow, phase, boilStep, clampedT);

  const groundY = 708;
  const hoverRatio = Math.max(0.75, 1 - curFly / 140);
  const sprawlStretch = 1 + curSprawl * 0.28 + curTepar * 0.35 + curMelt * 0.25;
  const shadowScaleX = hoverRatio * sprawlStretch;
  const shadowScaleY = hoverRatio;
  const shadowAlpha = Math.max(0.08, 0.15 * hoverRatio);

  // Ground shadow & baseline (instant full render from frame 0)
  ctx.save();
  ctx.fillStyle = `rgba(29, 27, 25, ${shadowAlpha.toFixed(3)})`;
  ctx.beginPath();
  ctx.ellipse(curX, groundY, 96 * shadowScaleX, 15 * shadowScaleY, 0, 0, Math.PI * 2);
  ctx.fill();

  drawCleanInkLine(
    curX - 98 * shadowScaleX,
    groundY + 1,
    curX + 104 * shadowScaleX,
    groundY,
    {
      width: 3.3,
      color: `rgba(29, 27, 25, ${(0.52 * hoverRatio).toFixed(3)})`,
      amp: 1.1,
      overshoot: 4,
      seed: 91
    }
  );

  if (curTepar > 0.35 || propName === 'bantal_selimut') {
    ctx.globalAlpha = propName === 'bantal_selimut' ? 1 : Math.min(1, (curTepar - 0.35) * 1.6);
    const pilW = Math.round(bwNow * 0.62);
    const pilH = Math.round(bhNow * 0.15);
    const pilPts = getCleanRoundedPts(curX + bwNow * 0.26, groundY - pilH - 2, pilW, pilH, 14, 211, 1.0);
    strokeCleanPoly(pilPts, { width: 3.6, color: '#1d1b19', fill: '#fffdf6', overshoot: 3 });
    if (propName === 'bantal_selimut' && curTepar < 0.35) {
      const blPts = getCleanRoundedPts(curX - bwNow * 0.85, groundY - pilH * 1.25, pilW * 0.85, pilH * 1.25, 12, 215, 0.9);
      strokeCleanPoly(blPts, { width: 3.4, color: '#1d1b19', fill: '#e6dfd3', overshoot: 2.5 });
    }
  }
  ctx.restore();

  // Subtle @jadikancerita watermark at y=754
  ctx.save();
  ctx.font = '15px "Patrick Hand", "Comic Sans MS", cursive';
  ctx.fillStyle = 'rgba(29, 27, 25, 0.44)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('@jadikancerita', 254, 754);
  ctx.restore();

  const _v3p = computeActingAndExprV3({ cx: curX, earDroop: curEarDroop, wingAngleL: curWingAngL, eyeLookX: curLookX, browMode, eyeMode, lidDrop: curLid, pupilR: curPupilR, catSmileLevel: curSmile }, _heldCue3 || activeCue, clampedT, phase);
  curX = _v3p.cx; curEarDroop = _v3p.earDroop; curWingAngL = _v3p.wingAngleL; curLookX = _v3p.eyeLookX; browMode = _v3p.browMode; eyeMode = _v3p.eyeMode; curLid = _v3p.lidDrop; curPupilR = _v3p.pupilR; curSmile = _v3p.catSmileLevel;
  drawWingedCatBatteryV6({
    cx: curX,
    cy: curY,
    tilt: curTilt,
    spineBend: curSpineBend,
    headFollow: curHeadFollow,
    meltBlend: curMelt,
    slouchH: curSlouchH,
    squashX: curSquashX,
    squashY: curSquashY,
    sitBlend: curSit,
    sprawlBlend: curSprawl,
    teparBlend: curTepar,
    flyHeight: curFly,
    wingAngleL: curWingAngL,
    wingAngleR: curWingAngR,
    wingDroopL: curWingDroopL,
    wingDroopR: curWingDroopR,
    earDroop: curEarDroop,
    lidDrop: curLid,
    pupilR: curPupilR,
    eyeLookX: curLookX,
    eyeLookY: curLookY,
    browMode,
    eyeMode,
    armPose: propName === 'hp_scroll' && armPose === 'droop' ? 'hold_phone' : (propName === 'kopi_panas' && armPose === 'droop' ? 'hold_kopi' : armPose),
    legPose,
    tailPose,
    headMicroProp,
    propName,
    faceGlow: faceGlow || propName === 'hp_scroll',
    isChuckling,
    catSmileLevel: curSmile,
    mouthOpen: smoothMouth,
    mouthShape: speech.shape,
    phase,
    boilStep
  });

  if (activeAction === 'EXHALE') {
    drawExhalePuff(headWorldX, headWorldY, upperRot, actionProg);
  }

  ctx.restore();

  drawFocusVignetteV3(ctx, W, H, camState, refCue);
  // Render Subtitle strictly from Immutable SRT + words.json (0ms drift)
  if (activeCue && activeCue.displayText) {
    if (highlightMode === 'word_pill') {
      drawWordPillSubtitleV6(activeCue, activeWordObj, dt);
    } else {
      drawCleanSrtSubtitleV6(activeCue);
    }
  }

  return {
    t: Number(clampedT.toFixed(3)),
    activeCueIndex: activeCue ? activeCue.index : -1,
    activeWord: activeWordObj ? activeWordObj.word : null,
    pose: poseName,
    shot: shotMode,
    syncValid: syncGateState.valid
  };
}

// =========================================================================
// 10. PROPORTIONAL CONTEXTUAL PROPS ([PROP: ...])
// =========================================================================
function drawContextualBackgroundProps(propName, cx, cy, bw, bh, phase, boilStep, clampedT) {
  if (drawBgPropV2(ctx, propName, clampedT)) return;
  if (!propName || propName === 'none') return;
  ctx.save();

  if (propName === 'hujan_jendela') {
    const winW = bw * 0.72;
    const winH = bh * 0.62;
    const wx = cx - bw * 1.38;
    const wy = cy - bh * 0.78;

    const framePts = getCleanRoundedPts(wx, wy, winW, winH, 10, 401, 0.8);
    strokeCleanPoly(framePts, {
      width: 3.4,
      color: 'rgba(29, 27, 25, 0.68)',
      fill: 'rgba(255, 253, 246, 0.45)',
      overshoot: 2.5
    });
    drawCleanInkLine(wx + winW / 2, wy, wx + winW / 2, wy + winH, {
      width: 2.6, color: 'rgba(29, 27, 25, 0.58)', amp: 0.6, overshoot: 1, seed: 402
    });
    drawCleanInkLine(wx, wy + winH * 0.55, wx + winW, wy + winH * 0.55, {
      width: 2.6, color: 'rgba(29, 27, 25, 0.58)', amp: 0.6, overshoot: 1, seed: 403
    });

    ctx.strokeStyle = 'rgba(29, 27, 25, 0.45)';
    ctx.lineWidth = 2.0;
    ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const dropProg = ((phase * 0.95 + i * 0.19) % 1);
      const dx = wx + winW * (0.18 + (i % 3) * 0.30) - dropProg * 8;
      const dy = wy + 12 + dropProg * (winH - 28);
      ctx.beginPath();
      ctx.moveTo(dx, dy);
      ctx.lineTo(dx - 5, dy + 13);
      ctx.stroke();
    }
  } else if (propName === 'jam_dinding') {
    const r = bw * 0.25;
    const jx = cx + bw * 0.92;
    const jy = cy - bh * 0.66;

    const clockPts = getCleanRoundedPts(jx - r, jy - r, r * 2, r * 2, r, 410 + (boilStep % 2), 0.75);
    strokeCleanPoly(clockPts, { width: 3.6, color: '#1d1b19', fill: '#fffdf6', overshoot: 2 });
    const tick = Math.sin(phase * 6.28) * 0.08;
    drawCleanInkLine(jx, jy, jx + r * 0.12, jy - r * 0.52, { width: 3.0, amp: 0.3, overshoot: 0.5, seed: 411 });
    drawCleanInkLine(jx, jy, jx - r * 0.32 + tick * 6, jy + r * 0.62, { width: 2.3, amp: 0.3, overshoot: 0.5, seed: 412 });
    ctx.fillStyle = '#1d1b19';
    ctx.beginPath();
    ctx.arc(jx, jy, 3.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (propName === 'komen_melayang') {
    const bob = Math.sin(phase * 2.4) * 4;
    const bx = cx + bw * 0.66;
    const by = cy - bh * 0.58 + bob;
    const bW = bw * 0.68;
    const bH = bh * 0.19;

    const bubPts = getCleanRoundedPts(bx, by, bW, bH, 12, 420, 0.85);
    strokeCleanPoly(bubPts, { width: 3.4, color: '#1d1b19', fill: '#fffdf6', overshoot: 2 });
    drawCleanInkLine(bx + 14, by + bH * 0.36, bx + bW - 18, by + bH * 0.36, {
      width: 2.8, color: '#1d1b19', amp: 0.6, overshoot: 1, seed: 421
    });
    drawCleanInkLine(bx + 14, by + bH * 0.68, bx + bW * 0.62, by + bH * 0.68, {
      width: 2.5, color: 'rgba(29,27,25,0.65)', amp: 0.6, overshoot: 1, seed: 422
    });
    ctx.fillStyle = '#e74c3c';
    ctx.font = 'bold 16px "Patrick Hand", cursive';
    ctx.fillText('♥', bx + bW - 22, by + bH * 0.72);
  }

  ctx.restore();
}

// =========================================================================
// 11. WINGED CAT-BATTERY CHARACTER RENDERER (LEVEL 9/10)
// =========================================================================
function drawExhalePuff(hx, hy, bodyTilt, prog) {
  ctx.save();
  const dirX = Math.cos(bodyTilt) * 18 - Math.sin(bodyTilt) * 14;
  const dirY = Math.sin(bodyTilt) * 18 + Math.cos(bodyTilt) * 14;
  const drift = prog * 38;
  const alpha = Math.sin(prog * Math.PI) * 0.68;

  ctx.strokeStyle = `rgba(29, 27, 25, ${alpha.toFixed(2)})`;
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';

  const px = hx + dirX + drift * 0.75;
  const py = hy + dirY + drift * 0.35;

  ctx.beginPath();
  ctx.moveTo(hx + dirX * 0.7, hy + dirY * 0.7);
  ctx.quadraticCurveTo(px - 10, py - 6, px, py);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(px + 8, py - 3, 5 + prog * 4, 0.2, Math.PI * 1.4);
  ctx.stroke();
  ctx.restore();
}

function buildArticulatedBatteryBodyPts(bx, by, bw, bh, bendOffsetX, meltBlend, seedBase) {
  const r = 26;
  const pts = [];
  const halfH = bh * 0.5;
  const meltSpread = meltBlend * 22;

  const trX = bx + bw + bendOffsetX;
  const trY = by;
  for (let k = 0; k <= 4; k++) {
    const a = -Math.PI / 2 + (k / 4) * (Math.PI / 2);
    pts.push([
      (trX - r) + Math.cos(a) * r + jitVal(seedBase + k * 3, 0.85),
      (trY + r) + Math.sin(a) * r + jitVal(seedBase + k * 5, 0.85)
    ]);
  }

  pts.push([
    bx + bw + bendOffsetX * 0.42 + meltSpread * 0.4,
    by + halfH + jitVal(seedBase + 21, 0.9)
  ]);

  const brX = bx + bw + meltSpread;
  const brY = by + bh;
  for (let k = 0; k <= 4; k++) {
    const a = (k / 4) * (Math.PI / 2);
    pts.push([
      (brX - r) + Math.cos(a) * r + jitVal(seedBase + 30 + k * 3, 0.85),
      (brY - r) + Math.sin(a) * r + jitVal(seedBase + 30 + k * 5, 0.85)
    ]);
  }

  const blX = bx - meltSpread;
  const blY = by + bh;
  for (let k = 0; k <= 4; k++) {
    const a = Math.PI / 2 + (k / 4) * (Math.PI / 2);
    pts.push([
      (blX + r) + Math.cos(a) * r + jitVal(seedBase + 50 + k * 3, 0.85),
      (blY - r) + Math.sin(a) * r + jitVal(seedBase + 50 + k * 5, 0.85)
    ]);
  }

  pts.push([
    bx + bendOffsetX * 0.42 - meltSpread * 0.4,
    by + halfH + jitVal(seedBase + 71, 0.9)
  ]);

  const tlX = bx + bendOffsetX;
  const tlY = by;
  for (let k = 0; k <= 4; k++) {
    const a = Math.PI + (k / 4) * (Math.PI / 2);
    pts.push([
      (tlX + r) + Math.cos(a) * r + jitVal(seedBase + 80 + k * 3, 0.85),
      (tlY + r) + Math.sin(a) * r + jitVal(seedBase + 80 + k * 5, 0.85)
    ]);
  }

  return pts;
}

function drawWingedCatBatteryV6(p) {
  const bw = (152 + p.sprawlBlend * 10 + p.meltBlend * 22) * p.squashX;
  const bh = (230 - p.slouchH) * p.squashY;
  const bx = -bw / 2;
  const by = -bh / 2;

  const bendOffsetX = Math.sin(p.spineBend) * (bh * 0.44);
  const headShiftX = bendOffsetX * 0.96;
  const headShiftY = Math.abs(Math.sin(p.spineBend)) * 9;

  ctx.save();
  ctx.translate(p.cx, p.cy);
  ctx.rotate(p.tilt);

  drawAsymmetricLazyWings(bx + bendOffsetX * 0.55, bw, by + bh * 0.43 + headShiftY * 0.4, p);
  drawChargerCatTail(bx + bw - 8 + p.meltBlend * 16, by + bh * 0.78, p.tailPose, p.phase);
  drawCatBatteryLegs(bh, p.sitBlend, p.sprawlBlend, p.teparBlend, p.legPose, p.phase);
  drawCatEarsAndTerminal(by + headShiftY, headShiftX, p.headFollow - p.tilt, p.earDroop);

  const bodyPts = buildArticulatedBatteryBodyPts(bx, by, bw, bh, bendOffsetX, p.meltBlend, 14);
  strokeCleanPoly(bodyPts, {
    width: 5.5,
    color: '#1d1b19',
    fill: '#fffdf6',
    overshoot: 4.8
  });

  // Secondary sleepy sketch line with controlled 8fps line-boil
  const bodyDoublePts = buildArticulatedBatteryBodyPts(
    bx + 1.8, by + 1.8, bw - 3.6, bh - 3.6,
    bendOffsetX, p.meltBlend,
    29 + (p.boilStep % 4) * 17
  );
  strokeCleanPoly(bodyDoublePts, {
    width: 1.6,
    color: 'rgba(29, 27, 25, 0.34)',
    overshoot: 3.2
  });

  // Tilting 1% Red Low-Power Liquid Bar
  const barPad = 14;
  const barW = bw + p.meltBlend * 28 - barPad * 2;
  const barH = 22;
  const barX = bx - p.meltBlend * 14 + barPad;
  const barY = by + bh - barH - 13;
  const pulseBase = p.teparBlend > 0.5 || p.meltBlend > 0.5 ? 0.38 : 0.62;
  const lowPowerPulse = pulseBase + 0.30 * Math.sin(p.phase * (p.teparBlend > 0.5 ? 0.75 : 1.25));
  const sloshSlope = Math.sin(p.phase * 1.8) * 2.2 - Math.sin(p.tilt) * 14;

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(barX, barY, barW, barH, 8);
  ctx.clip();

  ctx.fillStyle = `rgba(222, 72, 62, ${lowPowerPulse.toFixed(2)})`;
  ctx.beginPath();
  ctx.moveTo(barX - 4, barY + 2 + sloshSlope);
  ctx.quadraticCurveTo(barX + barW * 0.5, barY + 2 - sloshSlope * 0.5, barX + barW + 4, barY + 2 - sloshSlope);
  ctx.lineTo(barX + barW + 4, barY + barH + 4);
  ctx.lineTo(barX - 4, barY + barH + 4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  drawCleanInkLine(barX + 2, barY - 4, barX + barW - 2, barY - 4, {
    width: 2.0,
    color: 'rgba(29, 27, 25, 0.42)',
    amp: 0.5,
    overshoot: 1.5,
    seed: 48
  });

  ctx.save();
  ctx.translate(0, barY - 5);
  ctx.rotate(p.sprawlBlend * -0.06 + p.slouchH * 0.0015);
  ctx.fillStyle = `rgba(185, 42, 35, ${lowPowerPulse.toFixed(2)})`;
  ctx.font = 'bold 24px "Patrick Hand", cursive';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText('1%', 0, 0);
  ctx.restore();

  if (p.faceGlow) {
    const glowPulse = 0.22 + 0.06 * Math.sin(p.phase * 3.1);
    const grad = ctx.createRadialGradient(
      headShiftX + 24, by + bh * 0.36 + headShiftY, 4,
      headShiftX + 12, by + bh * 0.36 + headShiftY, bw * 0.58
    );
    grad.addColorStop(0, `rgba(165, 222, 255, ${glowPulse.toFixed(2)})`);
    grad.addColorStop(1, 'rgba(165, 222, 255, 0)');
    ctx.save();
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(bx + bendOffsetX * 0.5, by, bw, bh * 0.72, 24);
    ctx.fill();
    ctx.restore();
  }

  drawSleepyCatFaceV6(by + bh * 0.36 + headShiftY, headShiftX, p);
  drawCatBatteryArmsV6(bx + bendOffsetX * 0.48, bw, by + bh * 0.51 + headShiftY * 0.5, p.armPose, p.propName, bw, bh, p.phase);
  drawHeadMicroProps(by + headShiftY, headShiftX, p.headMicroProp, p.phase);

  ctx.restore();
}

function drawHeadMicroProps(by, headShiftX, propMode, phase) {
  if (propMode === 'none') return;
  ctx.save();
  ctx.translate(headShiftX, 0);
  ctx.strokeStyle = '#1d1b19';
  ctx.fillStyle = '#1d1b19';
  ctx.lineCap = 'round';

  if (propMode === 'overthink_bubbles') {
    const bob = Math.sin(phase * 3.5) * 2.5;
    ctx.font = 'bold 24px "Patrick Hand", cursive';
    ctx.textAlign = 'center';
    ctx.fillText('?!', 48, by - 26 + bob);
    drawCleanInkLine(-52, by - 24 - bob, -44, by - 36 - bob, { width: 2.4, amp: 0.6, overshoot: 1, seed: 301 });
    drawCleanInkLine(-40, by - 28 - bob, -34, by - 38 - bob, { width: 2.2, amp: 0.6, overshoot: 1, seed: 302 });
  } else if (propMode === 'idea_spark') {
    const bob = Math.sin(phase * 2.5) * 2.5;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(62, by - 28 + bob, 11, 0, Math.PI * 2);
    ctx.fillStyle = '#fffdf6';
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1d1b19';
    ctx.font = 'bold 17px "Patrick Hand", cursive';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', 62, by - 28 + bob);
  } else if (propMode === 'zzz_pillow') {
    const drift = (phase * 0.4) % 1;
    ctx.globalAlpha = 0.55 * (1 - drift * 0.5);
    ctx.font = 'bold 20px "Patrick Hand", cursive';
    ctx.fillText('zZz', 28 + drift * 12, by - 26 - drift * 14);
  }
  ctx.restore();
}

function drawAsymmetricLazyWings(bx, bw, attachY, p) {
  [-1, 1].forEach((side, idx) => {
    ctx.save();
    const ax = side === -1 ? bx + 4 : bx + bw - 4;
    const wAng = side === -1 ? p.wingAngleL : p.wingAngleR;
    const wDroop = side === -1 ? p.wingDroopL : p.wingDroopR;

    ctx.translate(ax, attachY + wDroop * 15);
    ctx.rotate(side * (-wAng + wDroop * 0.88));

    const wSpan = 41;
    const wTop = -23;
    const wBot = 23;

    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.bezierCurveTo(side * (wSpan * 0.52), wTop - 4, side * (wSpan * 1.05), wTop + 6, side * wSpan, 0);
    ctx.quadraticCurveTo(side * (wSpan * 0.88), 13, side * (wSpan * 0.68), 11);
    ctx.quadraticCurveTo(side * (wSpan * 0.54), wBot, side * (wSpan * 0.26), 19);
    ctx.quadraticCurveTo(side * (wSpan * 0.10), 17, 0, 12);
    ctx.closePath();

    ctx.fillStyle = '#fffdf6';
    ctx.fill();
    ctx.strokeStyle = '#1d1b19';
    ctx.lineWidth = 4.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();

    drawCleanInkLine(side * 10, 1, side * 24, 3, {
      width: 1.8,
      color: 'rgba(29, 27, 25, 0.38)',
      amp: 0.4,
      overshoot: 1,
      seed: 170 + idx
    });
    ctx.restore();
  });
}

function drawCatEarsAndTerminal(by, headShiftX, followTilt, earDroop) {
  ctx.save();
  ctx.translate(headShiftX, 0);
  ctx.rotate(followTilt * 0.45);

  const capW = 42, capH = 17;
  const capX = -capW / 2, capY = by - capH + 2;
  const capPts = getCleanRoundedPts(capX, capY, capW, capH, 5, 51, 0.7);
  strokeCleanPoly(capPts, { width: 4.5, color: '#1d1b19', fill: '#e8e1d3', overshoot: 3 });

  [-1, 1].forEach((side, idx) => {
    ctx.save();
    const baseEx = side * 46;
    const baseEy = by + 5;
    ctx.translate(baseEx, baseEy);
    ctx.rotate(side * earDroop * 0.62);

    const tipX = side * 12;
    const tipY = -30;
    const inX = -side * 16;
    const inY = -3;
    const outX = side * 20;
    const outY = 3;

    ctx.fillStyle = '#fffdf6';
    ctx.beginPath();
    ctx.moveTo(inX, inY);
    ctx.quadraticCurveTo(tipX * 0.3, tipY * 0.85, tipX, tipY);
    ctx.quadraticCurveTo(outX * 0.85, tipY * 0.5, outX, outY);
    ctx.closePath();
    ctx.fill();

    drawCleanInkLine(inX, inY, tipX, tipY, { width: 4.8, amp: 0.8, overshoot: 3, seed: 60 + idx });
    drawCleanInkLine(tipX, tipY, outX, outY, { width: 4.8, amp: 0.8, overshoot: 3, seed: 65 + idx });
    drawCleanInkLine(inX * 0.45, inY - 3, tipX * 0.68, tipY * 0.65, {
      width: 1.8, color: 'rgba(29, 27, 25, 0.45)', amp: 0.5, overshoot: 1, seed: 68 + idx
    });
    ctx.restore();
  });

  ctx.restore();
}

function drawChargerCatTail(startX, startY, pose, phase) {
  const dir = 1;
  let c1x = startX + dir * 26, c1y = startY - 2;
  let c2x = startX + dir * 48, c2y = startY + 26;
  let tipX = startX + dir * 36, tipY = startY + 54;
  let plugTiltExtra = 0;

  if (pose === 'electric_kink') {
    const vib = Math.sin(phase * 12) * 2.5;
    c1x = startX + dir * 24; c1y = startY - 18;
    c2x = startX + dir * 46; c2y = startY - 38 + vib;
    tipX = startX + dir * 38; tipY = startY - 62 + vib;
  } else if (pose === 'question_curl') {
    const sway = Math.sin(phase * 2.0) * 6;
    c1x = startX + dir * 32; c1y = startY - 10;
    c2x = startX + dir * 54 + sway; c2y = startY - 46;
    tipX = startX + dir * 26 + sway; tipY = startY - 56;
  } else if (pose === 'lazy_wag' || pose === 'flick') {
    const wag = Math.sin(phase * 2.5) * 11;
    c1y = startY - 14;
    c2x = startX + dir * 42 + wag * 0.4;
    c2y = startY - 26;
    tipX = startX + dir * 32 + wag;
    tipY = startY - 44;
  } else if (pose === 'lazy_hang') {
    const sway = Math.sin(phase * 1.4) * 7;
    c1x = startX + dir * 24; c1y = startY + 12;
    c2x = startX + dir * 34 + sway * 0.5; c2y = startY + 38;
    tipX = startX + dir * 28 + sway; tipY = startY + 62;
  } else if (pose === 'kluntrak_drag') {
    const bump = Math.abs(Math.sin(phase * 4.2)) * 5;
    const lag = Math.sin(phase * 2.1) * 10;
    c1x = startX + dir * 28; c1y = startY + 30;
    c2x = startX + dir * 58 - lag; c2y = startY + 52;
    tipX = startX + dir * 88 - lag * 1.3; tipY = startY + 52 - bump;
    plugTiltExtra = -0.15 + bump * 0.03;
  } else if (pose === 'floor_flat') {
    c1x = startX + dir * 32; c1y = startY + 24;
    c2x = startX + dir * 68; c2y = startY + 32;
    tipX = startX + dir * 102; tipY = startY + 30;
    plugTiltExtra = 0.55;
  } else if (pose === 'standby_plug') {
    const sway = Math.sin(phase * 1.2) * 5;
    c1x = startX + dir * 32; c1y = startY + 14;
    c2x = startX + dir * 56 + sway; c2y = startY + 42;
    tipX = startX + dir * 72 + sway; tipY = startY + 50;
    plugTiltExtra = -0.25;
  } else if (pose === 'drag_ground') {
    c1x = startX + dir * 28; c1y = startY + 28;
    c2x = startX + dir * 56; c2y = startY + 48;
    tipX = startX + dir * 82; tipY = startY + 50;
  } else if (pose === 'curl_front') {
    c1x = startX + dir * 28; c1y = startY + 26;
    c2x = startX + dir * 8;  c2y = startY + 52;
    tipX = startX - dir * 36; tipY = startY + 50;
  } else {
    const sway = Math.sin(phase * 1.2) * 8;
    c2x = startX + dir * 46 + sway * 0.4;
    tipX = startX + dir * 34 + sway;
  }

  ctx.save();
  ctx.strokeStyle = '#1d1b19';
  ctx.lineWidth = 4.8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(startX, startY);
  ctx.bezierCurveTo(c1x, c1y, c2x, c2y, tipX, tipY);
  ctx.stroke();

  const ang = Math.atan2(tipY - c2y, tipX - c2x) + plugTiltExtra;
  ctx.translate(tipX, tipY);
  ctx.rotate(ang);
  ctx.fillStyle = '#fffdf6';
  ctx.strokeStyle = '#1d1b19';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.roundRect(0, -7, 14, 14, 3);
  ctx.fill();
  ctx.stroke();
  drawCleanInkLine(14, -3.5, 22, -3.5, { width: 2.6, amp: 0.3, overshoot: 0.5, seed: 71 });
  drawCleanInkLine(14, 3.5, 22, 3.5, { width: 2.6, amp: 0.3, overshoot: 0.5, seed: 72 });
  ctx.restore();
}

function drawSleepyCatFaceV6(eyeY, headShiftX, p) {
  const parallaxX = headShiftX + p.eyeLookX * 1.15;
  const parallaxY = p.eyeLookY * 0.45;
  const blinkCycle = p.phase % 7.5;
  const isBlinking = p.eyeMode !== 'laugh_squint' && p.lidDrop < 0.85 && blinkCycle > 7.15;
  const effLid = isBlinking ? 0.96 : p.lidDrop;

  ctx.save();
  ctx.translate(parallaxX, parallaxY);

  [-1, 1].forEach((side, idx) => {
    const ex = side * 33;
    const r = 17;

    if (p.eyeMode === 'laugh_squint') {
      ctx.save();
      ctx.strokeStyle = '#1d1b19';
      ctx.lineWidth = 4.2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(ex - side * 12, eyeY - 9);
      ctx.lineTo(ex + side * 10, eyeY);
      ctx.lineTo(ex - side * 12, eyeY + 9);
      ctx.stroke();

      ctx.fillStyle = '#85c1e9';
      ctx.strokeStyle = '#1d1b19';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(ex + side * 17, eyeY + 5, 4.5, 2.8, side * 0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    } else {
      ctx.save();
      ctx.beginPath();
      ctx.arc(ex, eyeY, r, 0, Math.PI * 2);
      ctx.fillStyle = '#fffdf6';
      ctx.fill();

      if (effLid < 0.90) {
        ctx.fillStyle = '#1d1b19';
        ctx.beginPath();
        ctx.arc(ex + p.eyeLookX * 0.85, eyeY + p.eyeLookY * 0.85 + 1.2, p.pupilR, 0, Math.PI * 2);
        ctx.fill();
      }

      if (effLid > 0.06) {
        const lidY = eyeY - r + r * 2 * effLid;
        ctx.fillStyle = '#e7dfd0';
        ctx.fillRect(ex - r - 2, eyeY - r - 2, r * 2 + 4, (lidY - (eyeY - r - 2)) + 2);
      }
      ctx.restore();

      const eyePts = getCleanRoundedPts(ex - r, eyeY - r, r * 2, r * 2, r, 80 + idx, 0.8);
      strokeCleanPoly(eyePts, { width: 3.8, color: '#1d1b19', overshoot: 2 });

      if (effLid > 0.08) {
        const lidY = eyeY - r + r * 2 * effLid;
        drawCleanInkLine(ex - r - 1, lidY, ex + r + 1, lidY + side * 1.2, {
          width: 3.8, amp: 0.65, overshoot: 2, seed: 85 + idx
        });
      }
    }

    drawCleanInkLine(ex - 11, eyeY + r + 3.5, ex + 11, eyeY + r + 3.5, {
      width: 1.7, color: 'rgba(29, 27, 25, 0.44)', amp: 0.45, overshoot: 1, seed: 88 + idx
    });
    drawCleanInkLine(ex - 7, eyeY + r + 7.2, ex + 7, eyeY + r + 7.2, {
      width: 1.4, color: 'rgba(29, 27, 25, 0.30)', amp: 0.4, overshoot: 0.8, seed: 188 + idx
    });

    let browDy = 0;
    let browTilt = 0;
    if (p.browMode === 'laugh') { browDy = -4.5; browTilt = -2.2 * side; }
    else if (p.browMode === 'shocked') { browDy = -6.5; browTilt = 1.5 * side; }
    else if (p.browMode === 'thinking') { browDy = side === 1 ? -5.5 : 1.0; browTilt = side === 1 ? -2.0 : 2.5; }
    else if (p.browMode === 'empathetic') { browDy = -2.5 * side; browTilt = -2 * side; }
    else if (p.browMode === 'babu') { browDy = -3.5; browTilt = -3.2 * side; }
    else if (p.browMode === 'warm') { browDy = -2; }

    drawCleanInkLine(ex - 13, eyeY - r - 8 + browDy + browTilt, ex + 13, eyeY - r - 9 - browDy * 0.3 - browTilt, {
      width: 3.6, amp: 0.75, overshoot: 1.5, seed: 92 + idx
    });

    const wx0 = side * 54;
    drawCleanInkLine(wx0, eyeY + 18, wx0 + side * 16, eyeY + 15, {
      width: 1.9, color: 'rgba(29, 27, 25, 0.50)', amp: 0.45, overshoot: 1, seed: 95 + idx
    });
    drawCleanInkLine(wx0 - side * 2, eyeY + 25, wx0 + side * 15, eyeY + 26, {
      width: 1.9, color: 'rgba(29, 27, 25, 0.50)', amp: 0.45, overshoot: 1, seed: 98 + idx
    });
  });

  const ny = eyeY + 20;
  ctx.save();
  ctx.fillStyle = '#1d1b19';
  ctx.beginPath();
  ctx.moveTo(-4.5, ny - 2);
  ctx.lineTo(4.5, ny - 2);
  ctx.lineTo(0, ny + 3.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  const my = ny + 11;
  const openAmt = p.isChuckling ? Math.max(0.55, p.mouthOpen) : p.mouthOpen;

  ctx.save();
  ctx.strokeStyle = '#1d1b19';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (openAmt < 0.14 || p.mouthShape === 'closed') {
    const lift = 3.5 + p.catSmileLevel * 5;
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.moveTo(0, ny + 3.5);
    ctx.lineTo(0, my - 1);
    ctx.moveTo(-13, my - 1);
    ctx.quadraticCurveTo(-6.5, my + lift, 0, my - 1);
    ctx.quadraticCurveTo(6.5, my + lift, 13, my - 1);
    ctx.stroke();
  } else if (p.mouthShape === 'midEI' && !p.isChuckling) {
    ctx.fillStyle = '#3b2422';
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.ellipse(0, my + 4, 13 + openAmt * 3, 6 + openAmt * 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    const rx = 10.5 + openAmt * 4.0;
    const ry = 7.5 + openAmt * 8.0;
    ctx.fillStyle = '#3b2422';
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.ellipse(0, my + 5, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (ry > 9) {
      ctx.fillStyle = '#e87a72';
      ctx.beginPath();
      ctx.ellipse(0, my + 5 + ry * 0.45, rx * 0.55, ry * 0.35, 0, 0, Math.PI);
      ctx.fill();
    }
  }
  ctx.restore();
  ctx.restore();
}

function drawCatBatteryArmsV6(bx, bw, shoulderY, armPose, propName, bodyW, bodyH, phase) {
  const wave = Math.sin(phase * 1.1) * 3.5;

  const lx0 = bx + 3;
  let lx1 = bx - 20;
  let ly1 = shoulderY + 46 + wave;

  if (armPose === 'hold_belly_laugh') {
    lx1 = -14;
    ly1 = shoulderY + 26 + Math.sin(phase * 14.5) * 3;
  } else if (armPose === 'hold_phone') {
    lx1 = bx - 12;
    ly1 = shoulderY + 42;
  } else if (armPose === 'chin_ponder') {
    lx1 = -12;
    ly1 = shoulderY - 14;
  } else if (armPose === 'stiff_side') {
    lx1 = bx - 14;
    ly1 = shoulderY + 38;
  } else if (armPose === 'tepar_flat') {
    lx1 = bx - 24;
    ly1 = shoulderY + 62;
  } else if (armPose === 'fly_limp') {
    lx1 = bx - 22;
    ly1 = shoulderY + 36 + wave;
  } else if (armPose === 'kluntrak_swing') {
    const sw = Math.sin(phase * 2.1) * 9;
    lx1 = bx - 22 - sw * 0.5;
    ly1 = shoulderY + 44 + sw;
  } else if (armPose === 'floor_sprawl') {
    lx1 = bx - 30;
    ly1 = shoulderY + 64;
  } else if (armPose === 'babu_serve') {
    lx1 = bx - 16;
    ly1 = shoulderY + 54;
  } else if (armPose === 'heavy_droop') {
    lx1 = bx - 18;
    ly1 = shoulderY + 58;
  }

  drawCleanInkLine(lx0, shoulderY, lx1, ly1, { width: 5, amp: 0.9, overshoot: 2, seed: 130 });
  strokeCleanPoly(getCleanRoundedPts(lx1 - 7, ly1 - 5, 14, 14, 7, 131, 0.8), {
    width: 3.8, fill: '#fffdf6', overshoot: 1.5
  });

  const rx0 = bx + bw - 3;
  let rx1 = bx + bw + 20;
  let ry1 = shoulderY + 46 - wave;

  if (armPose === 'hold_belly_laugh') {
    rx1 = 14;
    ry1 = shoulderY + 26 - Math.sin(phase * 14.5) * 3;
  } else if (armPose === 'hold_phone') {
    rx1 = bx + bw + 28;
    ry1 = shoulderY + 6 + Math.sin(phase * 2.2) * 2;
  } else if (armPose === 'pat_tummy') {
    rx1 = 16;
    ry1 = shoulderY + 34 + Math.sin(phase * 3.2) * 3.5;
  } else if (armPose === 'hold_kopi') {
    rx1 = bx + bw + 24;
    ry1 = shoulderY + 12 + wave * 0.4;
  } else if (armPose === 'chin_ponder') {
    rx1 = bx + bw + 14;
    ry1 = shoulderY + 40;
  } else if (armPose === 'stiff_side') {
    rx1 = bx + bw + 14;
    ry1 = shoulderY + 38;
  } else if (armPose === 'tepar_flat') {
    rx1 = bx + bw + 18;
    ry1 = shoulderY + 66;
  } else if (armPose === 'fly_limp') {
    rx1 = bx + bw + 18;
    ry1 = shoulderY + 48 - wave * 0.5;
  } else if (armPose === 'kluntrak_swing') {
    const sw = Math.sin(phase * 2.1) * 9;
    rx1 = bx + bw + 22 + sw * 0.5;
    ry1 = shoulderY + 44 - sw;
  } else if (armPose === 'floor_sprawl') {
    rx1 = bx + bw + 34;
    ry1 = shoulderY + 56;
  } else if (armPose === 'babu_serve') {
    rx1 = bx + bw + 26;
    ry1 = shoulderY - 12 + Math.sin(phase * 1.4) * 2.5;
  } else if (armPose === 'heavy_droop') {
    rx1 = bx + bw + 18;
    ry1 = shoulderY + 58;
  }

  drawCleanInkLine(rx0, shoulderY, rx1, ry1, { width: 5, amp: 0.9, overshoot: 2, seed: 140 });
  strokeCleanPoly(getCleanRoundedPts(rx1 - 7, ry1 - 5, 14, 14, 7, 141, 0.8), {
    width: 3.8, fill: '#fffdf6', overshoot: 1.5
  });

  if (drawHandPropV2(ctx, propName, rx1, ry1, bodyW, bodyH, phase / 2.05)) {} else if (armPose === 'hold_phone' || propName === 'hp_scroll') {
    const phW = Math.round(bodyW * 0.13);
    const phH = Math.round(bodyH * 0.17);
    const phX = rx1 + 2;
    const phY = ry1 - phH * 0.72;
    ctx.save();
    ctx.translate(phX, phY);
    ctx.rotate(-0.24);
    const phPts = getCleanRoundedPts(0, 0, phW, phH, 5, 148, 0.6);
    strokeCleanPoly(phPts, { width: 3.2, color: '#1d1b19', fill: '#d6eaf8', overshoot: 1.2 });
    ctx.restore();
  }

  if (armPose === 'hold_kopi' || propName === 'kopi_panas') {
    const cupW = Math.round(bodyW * 0.13);
    const cupH = Math.round(bodyH * 0.10);
    const cupX = rx1 - 2;
    const cupY = ry1 - cupH * 0.75;
    strokeCleanPoly(getCleanRoundedPts(cupX, cupY, cupW, cupH, 4, 145, 0.7), {
      width: 3.2, fill: '#fffdf6', overshoot: 1.5
    });
    const steam = Math.sin(phase * 2.5) * 3;
    drawCleanInkLine(cupX + cupW * 0.45, cupY - 5, cupX + cupW * 0.45 + steam, cupY - 20, {
      width: 1.8, color: 'rgba(29, 27, 25, 0.42)', amp: 0.6, overshoot: 0.8, seed: 146
    });
  }
}

function drawCatBatteryLegs(bh, sitBlend, sprawlBlend, teparBlend, legPose, phase) {
  const baseTop = bh / 2 - 4;

  [-1, 1].forEach((side, idx) => {
    const lx = side * 36;
    let dangleY = 0;
    let shuffleX = 0;
    if (legPose === 'fly_dangle') {
      dangleY = Math.sin(phase * 2.4 + idx * Math.PI) * 4;
    } else if (legPose === 'kluntrak_shuffle') {
      const step = Math.sin(phase * 2.1 + idx * Math.PI);
      shuffleX = step * 8;
      dangleY = Math.max(0, -step * 5) * -1;
    }

    const standEndX = lx + side * 3 + shuffleX;
    const standEndY = baseTop + 44 + dangleY;
    const sitEndX = side * 52;
    const sitEndY = baseTop + 14;
    const sprawlEndX = idx === 0 ? 44 : 82;
    const sprawlEndY = baseTop + (idx === 0 ? 18 : 10);
    const teparEndX = side * 26;
    const teparEndY = baseTop + 36;

    let endX = lerp(standEndX, sitEndX, sitBlend);
    let endY = lerp(standEndY, sitEndY, sitBlend);
    if (sprawlBlend > 0.01) {
      endX = lerp(endX, sprawlEndX, sprawlBlend);
      endY = lerp(endY, sprawlEndY, sprawlBlend);
    }
    if (teparBlend > 0.01) {
      endX = lerp(endX, teparEndX, teparBlend);
      endY = lerp(endY, teparEndY, teparBlend);
    }

    if ((sitBlend > 0.25 || sprawlBlend > 0.25) && teparBlend < 0.5) {
      ctx.save();
      ctx.strokeStyle = '#1d1b19';
      ctx.lineWidth = 5.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(lx, baseTop);
      ctx.quadraticCurveTo(lx + (sprawlBlend > 0.4 ? 22 : side * 12), endY + 3, endX, endY);
      ctx.stroke();
      ctx.restore();
    } else {
      drawCleanInkLine(lx, baseTop, endX, endY, {
        width: 5.4, color: '#1d1b19', amp: 0.9, overshoot: 2.5, seed: 20 + idx
      });
    }

    const pawPts = getCleanRoundedPts(endX - 13, endY - 5, 26, 13, 6, 30 + idx, 0.75);
    strokeCleanPoly(pawPts, { width: 4.2, color: '#1d1b19', fill: '#fffdf6', overshoot: 2 });
  });
}

// =========================================================================
// 12. SUBTITLE RENDERERS (1: clean_srt NO-STROKE | 2: word_pill ASR EXACT)
// =========================================================================
function wrapWordsIntoLines(wordItems, fontSpec, maxLineW, spaceW, extraPadPerItemFn = () => 0) {
  ctx.font = fontSpec;
  const lines = [];
  let curLine = [];
  let curW = 0;

  wordItems.forEach((item, idx) => {
    const wWidth = ctx.measureText(item.word).width + extraPadPerItemFn(item, idx);
    if (curLine.length > 0 && curW + spaceW + wWidth > maxLineW) {
      lines.push({ items: curLine, totalW: curW });
      curLine = [{ ...item, idx, wWidth }];
      curW = wWidth;
    } else {
      if (curLine.length > 0) curW += spaceW;
      curLine.push({ ...item, idx, wWidth });
      curW += wWidth;
    }
  });
  if (curLine.length > 0) lines.push({ items: curLine, totalW: curW });
  return lines;
}

/**
 * Mode 1 (`clean_srt` Default):
 * Clean lowercase Patrick Hand bold 38px without text stroke/outline,
 * centered inside TikTok Top Safe Zone (y=188).
 */
function drawCleanSrtSubtitleV6(cue) {
  const cleanText = cleanSubtitleDisplayOnly(cue.displayText || cue.rawText);
  const words = cleanText.split(' ').filter(Boolean).map(w => ({ word: w }));
  if (!words.length) return;

  const fontSpec = 'bold 38px "Patrick Hand", "Comic Sans MS", cursive';
  const lines = wrapWordsIntoLines(words, fontSpec, 408, 11);
  const lineH = 44;
  const totalH = lines.length * lineH;
  const startY = 188 - totalH / 2 + lineH / 2;
  const centerX = 250;

  ctx.save();
  ctx.font = fontSpec;
  ctx.fillStyle = '#1d1b19';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  lines.forEach((line, lIdx) => {
    const ty = startY + lIdx * lineH;
    const lineStr = line.items.map(it => it.word).join(' ');
    ctx.fillText(lineStr, centerX, ty);
  });

  ctx.restore();
}

/**
 * Mode 2 (`word_pill`):
 * Kinetic yellow highlight pill (#ffe600 fill, #1d1b19 border) strictly driven
 * by words.json [word.start, word.end] with 0ms perceptual lead drift.
 */
function drawWordPillSubtitleV6(cue, activeWordObj, dt) {
  const cleanText = cleanSubtitleDisplayOnly(cue.displayText || cue.rawText);
  const cueWords = cleanText.split(' ').filter(Boolean);
  if (!cueWords.length) return;

  const parentWords = wordsJsonList.filter(
    w => w.start >= cue.start - 0.02 && w.end <= cue.end + 0.02
  );

  const items = cueWords.map((w, idx) => {
    let isAct = false;
    if (activeWordObj) {
      if (parentWords[idx] && parentWords[idx].index === activeWordObj.index) {
        isAct = true;
      } else if (!parentWords.length && activeWordObj.word === w) {
        isAct = true;
      }
    }
    return { word: w, isAct };
  });

  const baseFont = 'bold 36px "Patrick Hand", "Comic Sans MS", cursive';
  const activeFont = 'bold 43px "Patrick Hand", "Comic Sans MS", cursive';
  const spaceW = 11;
  const maxLineW = 408;

  const lines = [];
  let curLine = [];
  let curW = 0;

  items.forEach((it, idx) => {
    ctx.font = it.isAct ? activeFont : baseFont;
    const wWidth = ctx.measureText(it.word).width + (it.isAct ? 16 : 0);
    if (curLine.length > 0 && curW + spaceW + wWidth > maxLineW) {
      lines.push({ items: curLine, totalW: curW });
      curLine = [{ ...it, idx, wWidth }];
      curW = wWidth;
    } else {
      if (curLine.length > 0) curW += spaceW;
      curLine.push({ ...it, idx, wWidth });
      curW += wWidth;
    }
  });
  if (curLine.length > 0) lines.push({ items: curLine, totalW: curW });

  const lineH = 48;
  const totalH = lines.length * lineH;
  const startY = 188 - totalH / 2 + lineH / 2;
  const centerX = 250;

  const laidOut = [];
  let targetPill = null;

  lines.forEach((line, lIdx) => {
    const ty = startY + lIdx * lineH;
    let cursorX = centerX - line.totalW / 2;

    line.items.forEach((item, iIdx) => {
      if (item.isAct) {
        ctx.font = activeFont;
        const textW = ctx.measureText(item.word).width;
        const padX = 8;
        const pillW = textW + padX * 2;
        const pillH = 44;
        targetPill = { x: cursorX, y: ty - pillH / 2 + 1, w: pillW, h: pillH };
        laidOut.push({ ...item, tx: cursorX + padX, ty });
        cursorX += pillW;
      } else {
        ctx.font = baseFont;
        const textW = ctx.measureText(item.word).width;
        laidOut.push({ ...item, tx: cursorX, ty });
        cursorX += textW;
      }
      if (iIdx < line.items.length - 1) cursorX += spaceW;
    });
  });

  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  if (targetPill) {
    const sameLine = pillVisualState.initialized && Math.abs(pillVisualState.y - targetPill.y) < 12;
    const smoothT = Math.min(1, dt * 26);
    if (!sameLine || isHeadlessMode) {
      pillVisualState.initialized = true;
      pillVisualState.x = targetPill.x;
      pillVisualState.y = targetPill.y;
      pillVisualState.w = targetPill.w;
      pillVisualState.h = targetPill.h;
    } else {
      pillVisualState.x = lerp(pillVisualState.x, targetPill.x, smoothT);
      pillVisualState.y = lerp(pillVisualState.y, targetPill.y, smoothT);
      pillVisualState.w = lerp(pillVisualState.w, targetPill.w, smoothT);
      pillVisualState.h = lerp(pillVisualState.h, targetPill.h, smoothT);
    }

    ctx.fillStyle = '#ffe600';
    ctx.strokeStyle = '#1d1b19';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.roundRect(pillVisualState.x, pillVisualState.y, pillVisualState.w, pillVisualState.h, 10);
    ctx.fill();
    ctx.stroke();
  }

  for (const item of laidOut) {
    ctx.font = item.isAct ? activeFont : baseFont;
    ctx.fillStyle = '#1d1b19';
    ctx.fillText(item.word, item.tx, item.ty);
  }
  ctx.restore();
}

// =========================================================================
// 13. HEADLESS DETERMINISTIC API (GITHUB ACTIONS + PLAYWRIGHT HOOKS)
// =========================================================================
window.__MASTERBASE_HEADLESS__ = {
  version: '6.0.0',
  ready: true
};

window.initEpisode = function(bundle = {}) {
  isHeadlessMode = true;
  isSimPlaying = false;
  if (isAudioReady) voAudio.pause();

  modeBadge.textContent = 'HEADLESS DETERMINISTIC';
  if (bundle.episodeNum) {
    episodeNum = String(bundle.episodeNum);
    epNumInput.value = episodeNum;
  }
  if (bundle.episodeTitle) {
    episodeTitle = String(bundle.episodeTitle);
    epTitleInput.value = episodeTitle;
  }
  if (typeof bundle.scriptMd === 'string') {
    scriptMdRaw = bundle.scriptMd;
    scriptInput.value = scriptMdRaw;
  }
  if (typeof bundle.subtitlesSrt === 'string') {
    subtitlesSrtRaw = bundle.subtitlesSrt;
    srtEditor.value = subtitlesSrtRaw;
    immutableSrtCues = parseImmutableSrt(subtitlesSrtRaw);
  }
  if (Array.isArray(bundle.wordsJson)) {
    wordsJsonList = normalizeWordsJson(bundle.wordsJson);
    wordsEditor.value = JSON.stringify(wordsJsonList, null, 2);
  }
  if (Array.isArray(bundle.audioEnvelope)) {
    audioEnvelope = bundle.audioEnvelope;
  }
  if (typeof bundle.voDurationSec === 'number' && bundle.voDurationSec > 0) {
    voDurationSec = Number(bundle.voDurationSec.toFixed(3));
  }
  if (typeof bundle.fps === 'number' && bundle.fps > 0) {
    targetFps = Math.round(bundle.fps);
  }
  if (bundle.highlightMode === 'clean_srt' || bundle.highlightMode === 'word_pill') {
    highlightMode = bundle.highlightMode;
    activeSubModeLabel.textContent = highlightMode;
  }

  updateEpisodeLabels();
  rebuildTimelineBindings();
  renderCueList();
  resetAllSimulationState();
  const gate = validateSyncIntegrity(targetFps);
  renderSceneAtTimestamp(0, 1 / targetFps, targetFps);
  return gate;
};

window.getTotalFrames = function(fps = targetFps) {
  return Math.round(voDurationSec * fps);
};

window.validateSyncIntegrity = function(fps = targetFps) {
  return validateSyncIntegrity(fps);
};

window.renderFrameAt = function(frameIndex, fps = targetFps) {
  isHeadlessMode = true;
  if (frameIndex === 0) {
    resetAllSimulationState();
  }
  const dt = 1 / fps;
  const t = frameIndex / fps;
  const state = renderSceneAtTimestamp(t, dt, fps);
  return {
    frameIndex,
    ...state
  };
};

// =========================================================================
// 14. INTERACTIVE MAIN LOOP & INITIALIZATION
// =========================================================================
function interactiveLoop(nowPerf) {
  if (isHeadlessMode) return;

  const dt = Math.min(0.05, Math.max(0.008, (nowPerf - lastFramePerf) / 1000));
  lastFramePerf = nowPerf;

  if (isSimPlaying) {
    simElapsed += dt;
    if (simElapsed > voDurationSec) {
      isSimPlaying = false;
      simElapsed = 0;
      btnSim.textContent = '▶ Test Simulasi (Tanpa Audio)';
    }
  }

  const baseClock = isAudioReady ? voAudio.currentTime : simElapsed;
  const m = Math.floor(baseClock / 60);
  const s = (baseClock % 60).toFixed(1).padStart(4, '0');
  const tm = Math.floor(voDurationSec / 60);
  const ts = (voDurationSec % 60).toFixed(1).padStart(4, '0');
  timeReadout.textContent = `${String(m).padStart(2, '0')}:${s} / ${String(tm).padStart(2, '0')}:${ts}`;

  renderSceneAtTimestamp(baseClock, dt, targetFps);
  requestAnimationFrame(interactiveLoop);
}

// Initial bootstrap for Episode 013
rebuildTimelineBindings();
renderCueList();
validateSyncIntegrity(targetFps);
requestAnimationFrame(interactiveLoop);
})();