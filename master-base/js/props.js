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
  const SLOTS = { kiri: { x: 106, y: 356 }, tengah: { x: 240, y: 344 }, kanan: { x: 374, y: 356 } };
  const SLOT_ORDER = ["kiri", "tengah", "kanan"];
  const TRAVERSE_SET = new Set(["burung_terbang","awan_hujan","nyamuk_nakal","kecoa_terbang","motor_mogok","kereta_komuter","sandal_jepit","uang_receh","daun_gugur"]);

  MB.PROP_CATALOG = { CORE_50, EXTRA_50, ALL_100 };

  MB.pickEpisodeProps = (count = 3, usedHistory = []) => {
    const used = new Set((usedHistory || []).map(x => String(x).toLowerCase()));
    let poolCore = CORE_50.filter(x => !used.has(x));
    let poolExtra = EXTRA_50.filter(x => !used.has(x));
    if (poolCore.length < count) poolCore = [...CORE_50];
    if (poolExtra.length < count) poolExtra = [...EXTRA_50];
    const picked = [];
    while (picked.length < count) {
      const useCore = (Math.random() < 0.90 && poolCore.length > 0) || poolExtra.length === 0;
      const src = useCore ? poolCore : poolExtra;
      const idx = Math.floor(Math.random() * src.length);
      const item = src.splice(idx, 1)[0];
      if (item && !picked.includes(item)) picked.push(item);
    }
    return picked;
  };

  MB.parsePropSpec = raw => {
    const str = String(raw || "none").trim().toLowerCase();
    if (!str || str === "none") return [];
    return str.split(/[,+|]+/).map(s => s.trim()).filter(Boolean).slice(0, 3).map((tok, i) => {
      const [name, slotRaw] = tok.split("@").map(x => x.trim());
      const slot = SLOTS[slotRaw] ? slotRaw : SLOT_ORDER[i % 3];
      return { name, slot, explicitSlot: Boolean(SLOTS[slotRaw]) };
    }).filter(x => x.name && x.name !== "none");
  };

  function drawSinglePropArt(ctx, name, cx, cy, localT, ph, boil) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = "#1d1b19";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    if (name === "battery_meletus") {
      const boomAt = 1.45;
      if (localT < boomAt) {
        const p = localT / boomAt;
        const shake = Math.sin(localT * 46) * (2 + p * 7);
        const sc = 1 + p * 0.24;
        ctx.translate(shake, 0); ctx.scale(sc, sc);
        MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(-24, -36, 48, 72, 9, 501 + boil, 0.9), { width: 3.4, fill: "#fffdf6", overshoot: 2 });
        MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(-10, -44, 20, 8, 3, 502, 0.6), { width: 2.8, fill: "#d5d8dc", overshoot: 1 });
        ctx.fillStyle = `rgba(222,72,62,${0.65 + 0.35 * Math.sin(localT * 24)})`;
        ctx.beginPath(); ctx.roundRect(-18, 12, 36, 18, 4); ctx.fill();
        ctx.font = 'bold 16px "Patrick Hand",cursive'; ctx.fillStyle = "#b92a23"; ctx.textAlign = "center"; ctx.fillText("99°C!", 0, 8);
      } else {
        const bt = Math.min(1, (localT - boomAt) / 1.1);
        const rBlast = 22 + bt * 38;
        ctx.fillStyle = `rgba(247,220,111,${Math.max(0, 0.85 - bt * 0.85)})`;
        ctx.beginPath(); ctx.arc(0, 0, rBlast, 0, Math.PI * 2); ctx.fill();
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2 + 0.3;
          const dist = 12 + bt * 48;
          const sx = Math.cos(ang) * dist, sy = Math.sin(ang) * dist + bt * bt * 18;
          MB.drawCleanInkLine(ctx, sx * 0.5, sy * 0.5, sx, sy, { width: 3, color: i % 2 ? "#de483e" : "#1d1b19", amp: 0.5, overshoot: 1, seed: 510 + i });
          ctx.fillStyle = `rgba(120,115,110,${Math.max(0, 0.65 - bt * 0.6)})`;
          ctx.beginPath(); ctx.arc(sx * 0.85, sy * 0.85 - bt * 14, 10 * (1 - bt * 0.4), 0, Math.PI * 2); ctx.fill();
        }
        ctx.font = 'bold 20px "Patrick Hand",cursive'; ctx.fillStyle = `rgba(185,42,35,${Math.max(0, 1 - bt * 0.7)})`;
        ctx.textAlign = "center"; ctx.fillText("DUAR! 0%", 0, -18 - bt * 12);
      }
      ctx.restore(); return true;
    }
    if (name === "jam_dinding") {
      ctx.fillStyle = "#fffdf6"; ctx.beginPath(); ctx.arc(0, 0, 34, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = 3.2; ctx.stroke();
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        ctx.beginPath(); ctx.moveTo(Math.cos(a) * 26, Math.sin(a) * 26); ctx.lineTo(Math.cos(a) * 30, Math.sin(a) * 30); ctx.stroke();
      }
      const aMin = localT * 0.6 - Math.PI / 2, aSec = localT * 6.283 - Math.PI / 2;
      ctx.lineWidth = 2.8; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(aMin) * 18, Math.sin(aMin) * 18); ctx.stroke();
      ctx.strokeStyle = "#de483e"; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(aSec) * 25, Math.sin(aSec) * 25); ctx.stroke();
      ctx.restore(); return true;
    }

    if (name === "awan_hujan") {
      const bob = Math.sin(ph * 1.4) * 4;
      ctx.fillStyle = "#ecf0f1"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(-16, -6 + bob, 15, 0, Math.PI * 2); ctx.arc(2, -12 + bob, 18, 0, Math.PI * 2); ctx.arc(20, -5 + bob, 14, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = "#3498db"; ctx.lineWidth = 2.2;
      for (let i = 0; i < 5; i++) {
        const dp = (localT * 1.6 + i * 0.21) % 1, rx = -18 + i * 9 - dp * 6, ry = 10 + bob + dp * 26;
        ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 3, ry + 8); ctx.stroke();
      }
      ctx.restore(); return true;
    }

    if (name === "burung_terbang") {
      const flap = Math.sin(localT * 13) * 15, glide = Math.cos(localT * 6) * 4;
      ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.moveTo(-26, flap + glide); ctx.quadraticCurveTo(-12, -12 + glide, 0, glide); ctx.quadraticCurveTo(12, -12 + glide, 26, flap + glide); ctx.stroke();
      ctx.restore(); return true;
    }

    if (name === "komen_melayang") {
      const txt = ["eh seriusan?", "kok bisa gitu", "malu banget"][boil % 3];
      MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(-56, -18, 112, 36, 11, 520 + boil, 0.8), { width: 2.8, fill: "rgba(255,253,246,0.92)", overshoot: 2 });
      ctx.font = 'bold 15px "Patrick Hand",cursive'; ctx.fillStyle = "#1d1b19"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(txt, 0, 1);
      ctx.restore(); return true;
    }

    const idx = Math.max(0, ALL_100.indexOf(name));
    const palettes = ["#fffdf6", "#d6eaf8", "#fdebd0", "#e8daef", "#d5f5e3"];
    const fill = palettes[idx % palettes.length];
    const pulse = 1 + Math.sin(ph * 2.2 + idx) * 0.05;
    const tilt = Math.sin(ph * 1.8 + idx) * 0.08;
    ctx.rotate(tilt); ctx.scale(pulse, pulse);
    MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(-42, -26, 84, 52, 13, 600 + (idx % 20) + boil, 0.85), { width: 3.0, fill, overshoot: 2.2 });
    const sparkX = Math.cos(ph * 2 + idx) * 32, sparkY = -30 - Math.abs(Math.sin(ph * 2.5)) * 7;
    ctx.fillStyle = "#f7dc6f"; ctx.beginPath(); ctx.arc(sparkX, sparkY, 4.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    const label = name.replace(/_/g, " ");
    ctx.font = 'bold 14px "Patrick Hand",cursive'; ctx.fillStyle = "#1d1b19"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const parts = label.split(" ");
    if (parts.length > 1) { ctx.fillText(parts[0], 0, -7); ctx.fillText(parts.slice(1).join(" "), 0, 9); }
    else ctx.fillText(label, 0, 1);
    ctx.restore();
    return true;
  }

  MB.renderPropStage = (ctx, registry, propSpec, anchors = {}) => {
    const items = MB.parsePropSpec(propSpec);
    if (!items.length) return false;
    const t = Number(anchors.time || 0);
    const cueStart = Number(anchors.cueStart || 0);
    const segT = Math.max(0, t - cueStart);
    const MAX_LIFE = 5.0;
    const isSingle = items.length === 1;

    items.forEach((item, idx) => {
      const delay = isSingle ? 0 : idx * 0.65;
      const localT = segT - delay;
      if (localT < 0 || localT > MAX_LIFE) return;

      const fadeIn = Math.min(1, localT / 0.28);
      const fadeOut = localT > (MAX_LIFE - 0.35) ? Math.max(0, (MAX_LIFE - localT) / 0.35) : 1;
      const alpha = fadeIn * fadeOut;

      let pos = { ...SLOTS[item.slot] };
      if (isSingle && !item.explicitSlot) {
        const p = Math.min(1, localT / MAX_LIFE);
        const ease = 1 - Math.pow(1 - p, 3);
        if (TRAVERSE_SET.has(item.name)) {
          pos.x = 88 + p * 304;
          pos.y = 338 + Math.sin(p * Math.PI * 2) * 18;
        } else {
          pos.x = 96 + ease * 144;
          pos.y = 358 - ease * 14 + Math.sin(localT * 2.4) * 5;
        }
      } else {
        pos.y += Math.sin(t * 2.1 + idx * 1.4) * 5;
      }

      const cx = Math.max(58, Math.min(410, pos.x));
      const cy = Math.max(296, Math.min(448, pos.y));
      ctx.save();
      ctx.globalAlpha = alpha;
      drawSinglePropArt(ctx, item.name, cx, cy, localT, t * 2.05, Math.floor(t * 8) % 3);
      ctx.restore();
    });
    return true;
  };
})();
