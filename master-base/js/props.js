window.MB = window.MB || {};
(() => {
  const CORE_50 = [
    "battery_meletus","jam_dinding","awan_hujan","burung_terbang","komen_melayang",
    "hp_scroll","notif_hp","charger_colokan","kopi_panas","mie_instan",
    "dompet_kosong","saldo_tipis","galon_kosong","kipas_angin","bantal_selimut",
    "alarm_pagi","kunci_motor","helm_motor","payung_lipat","tas_ransel",
    "laptop_kerja","deadline_merah","kalender_tanggal","struk_belanja","paket_cod",
    "sinyal_hilang","wifi_putus","powerbank_low","earphone_kusut","gelas_es_teh",
    "piring_kosong","uang_receh","kartu_atm","motor_mogok","lampu_merah",
    "macet_klakson","kacamata_melorot","buku_catatan","pulpen_macet","kursi_plastik",
    "lampu_bohlam","stopkontak","sandal_jepit","botol_minum","tisu_kotak",
    "camilan_bungkus","tanda_tanya","hati_retak","api_semangat","bintang_pusing"
  ];
  const EXTRA_50 = [
    "parkiran_lambaian","parkiran_salah_alamat","parkiran_helm","hujan_jendela","papan_tulis",
    "meja_kelas","wastafel_toilet","mikrofon_panggung","tas_sekolah","kereta_komuter",
    "halte_bus","kasir_minimarket","antrian_panjang","timbangan_badan","cermin_retak",
    "sapu_lidi","ember_air","jemuran_baju","setrika_panas","kompor_gas",
    "wajan_gosong","kulkas_kosong","kasur_lantai","guling_lusuh","jendela_malam",
    "bulan_sabit","matahari_terik","petir_sambar","daun_gugur","kucing_tetangga",
    "nyamuk_nakal","kecoa_terbang","cicak_dinding","piala_debu","medali_kertas",
    "amplop_coklat","surat_tagihan","tiket_bioskop","popcorn_tumpah","kamera_hp",
    "ring_light","mic_podcast","gitar_tua","bola_kempes","raket_nyamuk",
    "obat_pusing","termometer_demam","masker_kain","hand_sanitizer","koper_liburan"
  ];
  const ALL_100 = [...CORE_50, ...EXTRA_50];
  const SLOTS = { kiri: { x: 100, y: 374 }, tengah: { x: 242, y: 332 }, kanan: { x: 382, y: 374 } };
  const PAIR_SLOTS = [{ x: 102, y: 372 }, { x: 380, y: 372 }];
  const SLOT_ORDER = ["kiri", "tengah", "kanan"];
  const TRAVERSE_SET = new Set(["burung_terbang","awan_hujan","nyamuk_nakal","kecoa_terbang","motor_mogok","kereta_komuter","sandal_jepit","uang_receh","daun_gugur"]);
  MB.PROP_CATALOG = { CORE_50, EXTRA_50, ALL_100 };
  MB.pickEpisodeProps = (count = 3, usedHistory = [], extraCatalog = []) => {
    const used = new Set((usedHistory || []).map(x => String(x).toLowerCase()));
    const legacyExtra = (extraCatalog || []).map(x => String(x).toLowerCase()).filter(x => x && x !== "none" && !ALL_100.includes(x));
    const allExtra = [...EXTRA_50, ...legacyExtra];
    let poolCore = CORE_50.filter(x => !used.has(x)), poolExtra = allExtra.filter(x => !used.has(x));
    if (poolCore.length < count) poolCore = [...CORE_50];
    if (poolExtra.length < count) poolExtra = [...allExtra];
    const picked = [];
    while (picked.length < count) {
      const src = ((Math.random() < 0.90 && poolCore.length > 0) || poolExtra.length === 0) ? poolCore : poolExtra;
      const item = src.splice(Math.floor(Math.random() * src.length), 1)[0];
      if (item && !picked.includes(item)) picked.push(item);
    }
    return picked;
  };
  MB.parsePropSpec = raw => {
    const str = String(raw || "none").trim().toLowerCase();
    if (!str || str === "none") return [];
    return str.split(/[,+|]+/).map(s => s.trim()).filter(Boolean).slice(0, 3).map((tok, i) => {
      const [name, slotRaw] = tok.split("@").map(x => x.trim());
      return { name, slot: SLOTS[slotRaw] ? slotRaw : SLOT_ORDER[i % 3], explicitSlot: Boolean(SLOTS[slotRaw]) };
    }).filter(x => x.name && x.name !== "none");
  };
  function drawWindowCard(ctx, w, h, fill, seed, boil) {
    MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(-w / 2, -h / 2, w, h, 14, seed + boil, 0.85), { width: 3.4, fill, overshoot: 2.2 });
    MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(-w / 2 + 4, -h / 2 + 4, w - 8, h - 8, 11, seed + 7, 0.6), { width: 1.4, color: "rgba(29,27,25,0.22)", overshoot: 1.5 });
  }
  function drawSinglePropArt(ctx, name, cx, cy, localT, ph, boil, scale = 1.0) {
    ctx.save(); ctx.translate(cx, cy); ctx.scale(scale, scale);
    ctx.strokeStyle = "#1d1b19"; ctx.lineCap = "round"; ctx.lineJoin = "round";
    const bob = Math.sin(ph * 1.9) * 3.5;
    if (name === "lampu_bohlam") {
      ctx.translate(0, bob);
      const glow = 0.75 + 0.25 * Math.sin(ph * 3);
      ctx.fillStyle = `rgba(255,224,90,${0.35 * glow})`; ctx.beginPath(); ctx.arc(0, -14, 56, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = 3.4; ctx.fillStyle = "#ffe36e";
      ctx.beginPath(); ctx.moveTo(-17, 24); ctx.bezierCurveTo(-19, 9, -40, 4, -40, -18); ctx.arc(0, -18, 40, Math.PI, 0); ctx.bezierCurveTo(40, 4, 19, 9, 17, 24); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(-8, 24); ctx.lineTo(-13, -8); ctx.lineTo(-6, -1); ctx.lineTo(0, -9); ctx.lineTo(6, -1); ctx.lineTo(13, -8); ctx.lineTo(8, 24); ctx.stroke();
      ctx.lineWidth = 3; ctx.fillStyle = "#c9ced3"; ctx.beginPath(); ctx.roundRect(-18, 24, 36, 27, 5); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-18, 33); ctx.lineTo(18, 33); ctx.moveTo(-18, 42); ctx.lineTo(18, 42); ctx.stroke();
      ctx.fillStyle = "#1d1b19"; ctx.beginPath(); ctx.arc(0, 52, 8, 0, Math.PI); ctx.fill();
      ctx.restore(); return true;
    }
    if (name === "mie_instan") {
      ctx.translate(0, bob * 0.5);
      ctx.lineWidth = 2.6;
      for (let s = 0; s < 3; s++) { const sp = (localT * 0.9 + s * 0.33) % 1, sx = -26 + s * 20, sy = -16 - sp * 30; ctx.strokeStyle = `rgba(29,27,25,${0.6 * (1 - sp)})`; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.bezierCurveTo(sx + 8, sy - 7, sx - 8, sy - 14, sx, sy - 22); ctx.stroke(); }
      ctx.strokeStyle = "#1d1b19";
      ctx.lineWidth = 3.4; ctx.fillStyle = "#f6dcae"; ctx.beginPath(); ctx.ellipse(0, 4, 54, 15, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = "#d99a1e"; ctx.lineWidth = 3;
      for (let i = 0; i < 4; i++) { const y = -4 + i * 5; ctx.beginPath(); ctx.moveTo(-34, y + 2); for (let x = -34; x < 34; x += 14) ctx.quadraticCurveTo(x + 7, y + (((x + 34) / 14) % 2 ? 9 : -5), x + 14, y + 2); ctx.stroke(); }
      ctx.strokeStyle = "#1d1b19"; ctx.lineWidth = 3.4; ctx.fillStyle = "#e4574c";
      ctx.beginPath(); ctx.moveTo(-54, 6); ctx.bezierCurveTo(-48, 34, -32, 50, -18, 52); ctx.lineTo(18, 52); ctx.bezierCurveTo(32, 50, 48, 34, 54, 6); ctx.bezierCurveTo(34, 24, -34, 24, -54, 6); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#fffdf6"; ctx.beginPath(); ctx.roundRect(-18, 52, 36, 9, 3); ctx.fill(); ctx.stroke();
      ctx.lineWidth = 3.6; ctx.beginPath(); ctx.moveTo(12, 6); ctx.lineTo(52, -42); ctx.moveTo(23, 9); ctx.lineTo(62, -34); ctx.stroke();
      ctx.restore(); return true;
    }
    if (name === "hp_scroll") {
      ctx.translate(0, bob * 0.5);
      drawWindowCard(ctx, 84, 134, "#2c3e50", 530, boil);
      ctx.save(); ctx.beginPath(); ctx.roundRect(-34, -54, 68, 106, 8); ctx.fillStyle = "#d6eaf8"; ctx.fill(); ctx.clip();
      const off = (localT * 48) % 62;
      ctx.lineWidth = 2;
      for (let r = -1; r < 3; r++) {
        const y = -50 + r * 62 + 62 - off;
        ctx.fillStyle = "#fffdf6"; ctx.beginPath(); ctx.roundRect(-29, y, 58, 54, 6); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#f4a7a0"; ctx.beginPath(); ctx.arc(-18, y + 11, 6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#a9cce3"; ctx.fillRect(-23, y + 22, 46, 20);
        ctx.beginPath(); ctx.moveTo(-7, y + 11); ctx.lineTo(20, y + 11); ctx.moveTo(-22, y + 48); ctx.lineTo(10, y + 48); ctx.stroke();
      }
      ctx.restore();
      ctx.fillStyle = "#1d1b19"; ctx.beginPath(); ctx.roundRect(-13, -61, 26, 6, 3); ctx.fill();
      const swipe = (localT * 48 / 62) % 1;
      ctx.lineWidth = 3; ctx.fillStyle = "#fffdf6"; ctx.save(); ctx.translate(34, 42 - swipe * 30); ctx.rotate(-0.75);
      ctx.beginPath(); ctx.roundRect(-10, -26, 20, 56, 10); ctx.fill(); ctx.stroke(); ctx.restore();
      ctx.restore(); return true;
    }
    if (name === "hujan_jendela" || name === "jendela_kaca" || name === "jendela_malam") {
      const isNight = name === "jendela_malam";
      drawWindowCard(ctx, 112, 134, isNight ? "#2c3e50" : "rgba(214,234,248,0.52)", 401, boil);
      MB.drawCleanInkLine(ctx, 0, -67, 0, 67, { width: 2.8, color: "rgba(29,27,25,0.68)", amp: 0.6, overshoot: 1, seed: 402 });
      MB.drawCleanInkLine(ctx, -56, 4, 56, 4, { width: 2.8, color: "rgba(29,27,25,0.68)", amp: 0.6, overshoot: 1, seed: 403 });
      if (isNight) {
        ctx.fillStyle = "#f7dc6f"; ctx.beginPath(); ctx.arc(-24, -30, 12, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#2c3e50"; ctx.beginPath(); ctx.arc(-19, -33, 10, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.strokeStyle = "rgba(29,27,25,0.48)"; ctx.lineWidth = 2.2;
        for (let i = 0; i < 8; i++) { const dp = (ph * 1.1 + i * 0.17) % 1, dx = -38 + (i % 4) * 24 - dp * 9, dy = -52 + dp * 102; ctx.beginPath(); ctx.moveTo(dx, dy); ctx.lineTo(dx - 6, dy + 14); ctx.stroke(); }
      }
      ctx.restore(); return true;
    }
    if (name === "battery_meletus" || name === "powerbank_low") {
      const boomAt = name === "battery_meletus" ? 1.55 : 999;
      if (localT < boomAt) {
        const p = Math.min(1, localT / 1.55);
        ctx.translate(name === "battery_meletus" ? Math.sin(localT * 42) * (2 + p * 6) : 0, bob * 0.5);
        drawWindowCard(ctx, 84, 124, "#fffdf6", 501, boil);
        MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(-18, -72, 36, 12, 4, 502, 0.6), { width: 3.0, fill: "#d5d8dc", overshoot: 1 });
        ctx.fillStyle = `rgba(222,72,62,${0.55 + 0.45 * Math.sin(localT * 18)})`; ctx.beginPath(); ctx.roundRect(-30, 26, 60, 24, 6); ctx.fill();
        ctx.font = 'bold 21px "Patrick Hand",cursive'; ctx.fillStyle = "#b92a23"; ctx.textAlign = "center"; ctx.fillText(name === "battery_meletus" ? "99°C!" : "LOW 1%", 0, 14);
      } else {
        const bt = Math.min(1, (localT - boomAt) / 1.1);
        ctx.fillStyle = `rgba(247,220,111,${Math.max(0, 0.9 - bt * 0.85)})`; ctx.beginPath(); ctx.arc(0, 0, 32 + bt * 48, 0, Math.PI * 2); ctx.fill();
        for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.3, d = 18 + bt * 56, sx = Math.cos(a) * d, sy = Math.sin(a) * d + bt * bt * 20; MB.drawCleanInkLine(ctx, sx * 0.4, sy * 0.4, sx, sy, { width: 3.2, color: i % 2 ? "#de483e" : "#1d1b19", amp: 0.5, overshoot: 1, seed: 510 + i }); }
        ctx.font = 'bold 24px "Patrick Hand",cursive'; ctx.fillStyle = `rgba(185,42,35,${Math.max(0, 1 - bt * 0.6)})`; ctx.textAlign = "center"; ctx.fillText("DUAR! 0%", 0, -14 - bt * 14);
      }
      ctx.restore(); return true;
    }
    if (name === "jam_dinding" || name === "alarm_pagi") {
      ctx.translate(name === "alarm_pagi" ? Math.sin(localT * 36) * 3.5 : 0, bob * 0.4);
      ctx.fillStyle = "#fffdf6"; ctx.beginPath(); ctx.arc(0, 4, 52, 0, Math.PI * 2); ctx.fill(); ctx.lineWidth = 3.6; ctx.stroke();
      const aMin = localT * 0.7 - Math.PI / 2, aSec = localT * 6.283 - Math.PI / 2;
      ctx.lineWidth = 3.2; ctx.beginPath(); ctx.moveTo(0, 4); ctx.lineTo(Math.cos(aMin) * 28, 4 + Math.sin(aMin) * 28); ctx.stroke();
      ctx.strokeStyle = "#de483e"; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(0, 4); ctx.lineTo(Math.cos(aSec) * 38, 4 + Math.sin(aSec) * 38); ctx.stroke();
      ctx.restore(); return true;
    }
    if (name === "hp_scroll" || name === "notif_hp" || name === "kamera_hp" || name === "sinyal_hilang" || name === "wifi_putus") {
      drawWindowCard(ctx, 84, 130, "#2c3e50", 530, boil);
      MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(-34, -52, 68, 102, 8, 531, 0.5), { width: 2.4, fill: "#d6eaf8", overshoot: 1 });
      const scr = (localT * 26) % 24;
      for (let r = 0; r < 3; r++) MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(-26, -38 + r * 28 + scr * 0.4, 52, 18, 5, 533 + r, 0.5), { width: 2.0, fill: "#fffdf6", overshoot: 1 });
      ctx.restore(); return true;
    }
    if (name === "kopi_panas" || name === "gelas_es_teh" || name === "gelas_kosong" || name === "botol_minum" || name === "mie_instan") {
      if (name === "mie_instan") MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(-52, -4, 104, 54, 22, 540, 0.8), { width: 3.4, fill: "#fdebd0", overshoot: 2 });
      else drawWindowCard(ctx, 76, 102, name === "kopi_panas" ? "#fffdf6" : "#d6eaf8", 542, boil);
      for (let s = 0; s < 3; s++) { const sp = (localT * 1.3 + s * 0.33) % 1, sx = -18 + s * 18 + Math.sin(ph * 2 + s) * 5, sy = -22 - sp * 36; ctx.strokeStyle = `rgba(29,27,25,${0.55 * (1 - sp)})`; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo(sx + 6, sy - 8, sx, sy - 16); ctx.stroke(); }
      ctx.restore(); return true;
    }
    if (name === "komen_melayang" || name === "parkiran_lambaian" || name === "parkiran_salah_alamat" || name === "parkiran_helm") {
      ctx.translate(0, bob);
      const msgs = { komen_melayang: ["eh salah orang?", "malu banget woy", "pura2 benerin helm"], parkiran_lambaian: ["~ hai! sini!", "dadah pede...", "eh lihat sini!"], parkiran_salah_alamat: ["eh salah... →", "bukan kamu!", "malu tembus atap"], parkiran_helm: ["benerin helm dulu", "klik! aman...", "gaya cool 1%"] };
      drawWindowCard(ctx, 118, 66, "rgba(255,253,246,0.94)", 550, boil);
      ctx.font = 'bold 17px "Patrick Hand",cursive'; ctx.fillStyle = "#1d1b19"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText((msgs[name] || ["hai!"])[Math.floor(localT / 1.6) % 3], 0, 0);
      ctx.restore(); return true;
    }
    const idx = Math.max(0, ALL_100.indexOf(name)), palettes = ["#fffdf6", "#d6eaf8", "#fdebd0", "#e8daef", "#d5f5e3"];
    ctx.translate(0, bob);
    drawWindowCard(ctx, 110, 128, palettes[idx % palettes.length], 600 + (idx % 30), boil);
    ctx.save(); ctx.translate(0, -16); ctx.rotate(Math.sin(ph * 1.6 + idx) * 0.14);
    ctx.fillStyle = "#f7dc6f"; ctx.beginPath(); ctx.arc(0, 0, 22, 0, Math.PI * 2); ctx.fill(); ctx.lineWidth = 3.0; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(10, 0); ctx.moveTo(0, -10); ctx.lineTo(0, 10); ctx.stroke();
    ctx.restore();
    const parts = name.replace(/_/g, " ").split(" ");
    ctx.font = 'bold 16px "Patrick Hand",cursive'; ctx.fillStyle = "#1d1b19"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    if (parts.length > 1) { ctx.fillText(parts[0], 0, 26); ctx.fillText(parts.slice(1).join(" "), 0, 44); } else ctx.fillText(parts[0], 0, 34);
    ctx.restore(); return true;
  }
  MB.renderPropStage = (ctx, registry, propSpec, anchors = {}) => {
    const items = MB.parsePropSpec(propSpec);
    if (!items.length) return false;
    const t = Number(anchors.time || 0), localT = Math.max(0, t - Number(anchors.cueStart || 0)), MAX_LIFE = 5.0;
    if (localT > MAX_LIFE) return true;
    const alpha = Math.min(1, localT / 0.25) * (localT > (MAX_LIFE - 0.35) ? Math.max(0, (MAX_LIFE - localT) / 0.35) : 1);
    const count = items.length, scale = count === 1 ? 1.0 : (count === 2 ? 0.90 : 0.86);
    items.forEach((item, idx) => {
      let pos = count === 2 && !item.explicitSlot ? { ...PAIR_SLOTS[idx] } : { ...SLOTS[item.slot] };
      if (count === 1 && !item.explicitSlot) pos = TRAVERSE_SET.has(item.name) ? { x: 92 + Math.min(1, localT / MAX_LIFE) * 296, y: 336 + Math.sin(Math.min(1, localT / MAX_LIFE) * Math.PI * 2) * 14 } : { ...SLOTS.kiri };
      ctx.save(); ctx.globalAlpha = alpha;
      drawSinglePropArt(ctx, item.name, Math.max(66, Math.min(392, pos.x)), Math.max(304, Math.min(436, pos.y)), localT, t * 2.05, Math.floor(t * 8) % 3, scale);
      ctx.restore();
    });
    return true;
  };
})();
