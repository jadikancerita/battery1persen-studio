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
    const ICONS = {
      kopi_panas:"R -34 -18 62 62 10 w;Q 28 -6 58 8 28 28;E 0 -13 28 6 c;S;L -40 50 36 50",
      gelas_es_teh:"P o -30 -30 30 -30 22 48 -22 48;R -16 -16 16 16 3 w;R 3 2 15 15 3 w;L 8 -30 24 -56",
      botol_minum:"R -10 -54 20 14 3 r;P b -10 -40 10 -40 26 -18 26 48 -26 48 -26 -18;R -26 -2 52 24 2 w",
      charger_colokan:"R -26 -34 52 46 8 w;L -12 -34 -12 -50;L 12 -34 12 -50;Q 0 12 0 58 40 30",
      dompet_kosong:"R -44 -24 88 58 9 c;R 8 -8 38 24 6 n;C 20 4 4 w;Q -26 -36 -12 -52 2 -38",
      saldo_tipis:"R -46 -30 92 60 8 g;T 0 -2 18 Rp 12;R -32 12 64 9 3 w;R -32 12 8 9 2 r",
      galon_kosong:"R -13 -56 26 14 3 b;R -34 -42 68 96 18 b;L -34 -14 34 -14;L -34 22 34 22;T 0 6 16 kosong",
      kipas_angin:"C 0 -12 40 w;E 0 -30 10 18 b;E -16 -2 18 10 b;E 16 -2 18 10 b;C 0 -12 7 k;L 0 28 0 48;E 0 52 28 7 s",
      bantal_selimut:"R -46 -36 92 36 16 w;P u -52 4 52 -6 52 46 -52 46;L -52 18 52 8",
      kunci_motor:"C -24 0 22 k;C -30 0 6 w;P s -4 -6 50 -6 50 6 40 6 40 16 30 16 30 6 -4 6",
      helm_motor:"P r -46 22 -46 -8 -24 -38 14 -40 44 -16 48 22;P b -2 -20 42 -16 46 6 -2 6;R -46 22 94 12 5 k",
      payung_lipat:"P u -52 -4 -36 -34 0 -48 36 -34 52 -4;L 0 -4 0 40;Q 0 40 0 56 -16 44",
      tas_ransel:"Q -18 -34 0 -60 18 -34;R -34 -36 68 86 24 o;R -23 6 46 34 8 y;L -23 18 23 18",
      laptop_kerja:"R -40 -38 80 54 6 k;R -33 -31 66 40 3 b;P s -40 16 40 16 56 34 -56 34",
      deadline_merah:"C 0 4 44 r;C 0 4 33 w;L 0 4 0 -20;L 0 4 18 12;T 0 -50 16 DEADLINE",
      kalender_tanggal:"R -42 -34 84 80 8 w;R -42 -34 84 22 6 r;L -22 -44 -22 -26;L 22 -44 22 -26;T 0 18 34 17",
      struk_belanja:"P w -30 -50 30 -50 30 46 20 38 10 46 0 38 -10 46 -20 38 -30 46;L -18 -32 18 -32;L -18 -16 18 -16;L -18 0 8 0;T 0 20 14 TOTAL",
      paket_cod:"R -42 -28 84 68 6 c;R -9 -28 18 68 0 n;R 8 8 28 18 3 w;T 22 17 12 COD",
      earphone_kusut:"C -30 -36 11 w;C 30 -36 11 w;Q -30 -26 60 20 -20 10;Q -20 10 -60 50 20 30;Q 30 -26 -50 0 20 10;Q 20 10 50 30 0 52",
      piring_kosong:"E 0 10 52 24 w;E 0 8 32 13 s;L -62 -22 -62 36;L 62 -22 62 36",
      uang_receh:"E -16 26 28 11 y;E -16 14 28 11 y;E -16 2 28 11 y;C 24 16 24 y;T 24 16 18 500",
      kartu_atm:"R -50 -32 100 64 9 b;R -50 -18 100 14 0 k;R -38 6 20 15 3 y;L -6 16 34 16",
      motor_mogok:"C -34 26 18 k;C 34 26 18 k;C -34 26 6 s;C 34 26 6 s;P r -34 14 -16 -10 18 -10 34 26 0 26;L 18 -10 28 -30 40 -30;C -48 -10 8 s;C -56 -26 6 s",
      lampu_merah:"R -24 -56 48 96 10 k;C 0 -36 13 r;C 0 -8 13 s;C 0 20 13 s;L 0 40 0 58",
      macet_klakson:"R -50 2 56 30 8 b;R -40 -18 34 20 6 b;C -36 34 9 k;C -8 34 9 k;P y 14 -14 26 -14 46 -32 46 24 26 6 14 6;L 52 -18 60 -24;L 54 -4 64 -4",
      kacamata_melorot:"C -26 8 22 b;C 26 8 22 b;Q -5 4 0 -6 5 4;L -48 6 -56 -20;L 48 6 56 -20",
      buku_catatan:"R -32 -46 66 92 6 g;L -20 -46 -20 46;L -6 -24 22 -24;L -6 -8 22 -8;L -6 8 12 8",
      pulpen_macet:"P b -34 26 20 -40 34 -28 -20 38;P s -34 26 -20 38 -42 48;Q -42 48 -20 58 0 44;T 34 30 22 ?!",
      kursi_plastik:"R -28 -50 56 46 10 b;R -34 -4 68 14 5 b;L -28 10 -38 52;L 28 10 38 52;L -10 10 -12 40;L 10 10 12 40",
      stopkontak:"R -40 -40 80 80 14 w;C 0 0 29 s;C -12 0 6 k;C 12 0 6 k",
      sandal_jepit:"E -22 4 19 44 g;E 24 4 19 44 g;L -36 -6 -22 -24 -8 -6;L 10 -6 24 -24 38 -6",
      tisu_kotak:"P w -16 -12 -22 -48 0 -34 16 -52 18 -12;R -46 -14 92 56 9 b;E 0 -12 24 6 k",
      camilan_bungkus:"P o -30 -46 -20 -38 -10 -46 0 -38 10 -46 20 -38 30 -46 36 46 -36 46;C 0 6 20 y;T 0 6 15 krip",
      tanda_tanya:"C 0 0 46 y;T 0 4 64 ?",
      hati_retak:"P r 0 44 -46 0 -42 -30 -18 -40 0 -22 18 -40 42 -30 46 0;L 0 -22 -10 -4 8 10 -4 24 0 44",
      api_semangat:"P o 0 -54 18 -24 34 -30 40 16 22 46 -22 46 -40 16 -28 -20 -16 -6;P y 0 -10 18 22 8 44 -10 44 -18 22",
      bintang_pusing:"P y 0 -34 9 -12 33 -10 15 6 21 30 0 17 -21 30 -15 6 -33 -10 -9 -12;Q -52 10 0 60 52 10;C -46 -26 5 o;C 46 -30 5 o",
      papan_tulis:"R -54 -40 108 70 4 c;R -46 -32 92 54 2 k;L -34 30 -44 54;L 34 30 44 54;R 10 24 24 6 2 w",
      meja_kelas:"R -52 -10 104 14 3 c;L -40 4 -40 48;L 40 4 40 48;R -30 4 60 16 2 n;R -16 -24 34 14 2 b",
      wastafel_toilet:"P w -46 0 46 0 30 30 -30 30;R -12 30 24 24 3 w;L -4 0 -4 -30 18 -30 18 -20;C 18 -8 4 b",
      mikrofon_panggung:"C 0 -32 22 s;L -20 -32 20 -32;R -9 -12 18 28 5 k;L 0 16 0 50;E 0 52 26 6 k",
      tas_sekolah:"Q -20 -26 0 -58 20 -26;R -44 -28 88 68 14 b;R -44 -28 88 30 12 r;R -8 -4 16 14 3 y",
      kereta_komuter:"R -56 -32 112 60 14 w;R -56 4 112 12 0 r;R -46 -22 26 20 4 b;R -13 -22 26 20 4 b;R 20 -22 26 20 4 b;C -32 34 9 k;C 32 34 9 k;L -60 46 60 46",
      halte_bus:"R -52 -46 104 14 4 r;L -42 -32 -42 50;L 42 -32 42 50;R -34 14 68 10 2 c;R -16 -24 32 22 3 b;T 0 -13 13 BUS",
      kasir_minimarket:"R -48 8 96 40 5 b;R -32 -30 46 30 4 k;R -26 -24 34 18 2 g;L -9 0 -9 8;R 22 -8 22 16 2 w;T 0 28 14 KASIR",
      antrian_panjang:"C -38 -20 12 n;R -50 -6 24 48 10 r;C -6 -20 12 n;R -18 -6 24 48 10 b;C 26 -20 12 n;R 14 -6 24 48 10 g;T 50 16 18 ...",
      timbangan_badan:"R -44 -36 88 80 14 s;C 0 -10 18 w;L 0 -10 10 -20;E -18 28 10 7 w;E 18 28 10 7 w",
      cermin_retak:"E 0 -6 36 50 b;L -10 -46 4 -18 -12 0 10 20 0 44;L 4 -18 32 -28;L -12 0 -34 8",
      sapu_lidi:"L 22 -54 -6 2;P c -10 -2 4 6 2 54 -44 34;L -6 6 -26 44;L -2 8 -12 50;R -14 -2 22 9 3 r",
      ember_air:"Q -36 -14 0 -62 36 -14;P b -40 -16 40 -16 28 46 -28 46;E 0 -16 40 10 w;C 46 12 5 b",
      jemuran_baju:"Q -56 -34 0 -22 56 -34;P r -46 -28 -30 -28 -20 -16 -28 -10 -30 16 -48 16 -50 -10 -56 -16;P b 2 -28 34 -28 30 30 20 30 18 0 14 30 4 30;R -12 -32 8 14 2 y",
      setrika_panas:"P b -50 30 -36 -4 0 -16 50 30;Q -26 -8 4 -52 28 4;R -52 30 104 10 3 s;S",
      kompor_gas:"R -50 2 100 38 6 s;C -26 22 7 k;C 26 22 7 k;E 0 0 30 6 k;P b -18 -2 -12 -24 -4 -8 2 -30 10 -8 16 -22 20 -2",
      wajan_gosong:"E -10 14 40 20 k;E -10 10 28 12 c;L 28 8 60 -10;S",
      kulkas_kosong:"R -34 -56 68 110 8 w;L -34 -18 34 -18;L 20 -42 20 -28;L 20 -6 20 16;L -24 16 8 16;T -6 34 13 kosong",
      kasur_lantai:"R -56 8 112 30 9 b;R -50 -6 36 18 8 w;L -56 24 56 24;L -60 46 60 46",
      guling_lusuh:"R -54 -18 108 42 21 n;L -36 -18 -36 24;L 36 -18 36 24;R -8 -4 18 16 2 g;L -54 3 -62 12;L 54 3 62 -8",
      bulan_sabit:"C 0 0 42 y;C 20 -12 34 k;C 38 26 3 y;C -48 -34 3 y",
      matahari_terik:"C 0 0 28 y;L 0 -40 0 -56;L 0 40 0 56;L -40 0 -56 0;L 40 0 56 0;L -28 -28 -40 -40;L 28 28 40 40;L -28 28 -40 40;L 28 -28 40 -40",
      petir_sambar:"E -12 -34 30 17 s;E 18 -32 28 18 s;P y 4 -18 -20 16 -2 16 -14 54 24 6 6 6 20 -18",
      daun_gugur:"P o -34 20 -20 -22 20 -36 26 -2 -4 24;L -44 34 16 -24;P g 14 44 24 22 46 16 40 38",
      kucing_tetangga:"P o -34 -10 -34 -48 -12 -30 12 -30 34 -48 34 -10;C 0 2 36 o;C -13 -4 4 k;C 13 -4 4 k;P p -5 8 5 8 0 14;L -16 14 -48 8;L -16 20 -46 26;L 16 14 48 8;L 16 20 46 26",
      nyamuk_nakal:"E -18 -20 24 10 b;E 18 -20 24 10 b;E 0 2 12 22 k;C 0 -24 9 k;L 0 -32 0 -52;L -10 4 -34 30;L 10 4 34 30;L -8 16 -20 46;L 8 16 20 46",
      kecoa_terbang:"E -30 -6 26 12 n;E 30 -6 26 12 n;E 0 6 18 32 c;C 0 -28 11 c;Q -4 -36 -20 -56 -38 -46;Q 4 -36 20 -56 38 -46;L 0 -8 0 36;L -16 20 -34 36;L 16 20 34 36",
      cicak_dinding:"Q 0 14 4 52 30 46;E 0 0 14 28 g;E 0 -36 13 15 g;L -10 -16 -32 -26 -36 -40;L 10 -16 32 -26 36 -40;L -10 14 -32 22 -34 38;L 10 14 32 22 40 36;C -6 -40 3 k;C 6 -40 3 k",
      piala_debu:"Q -30 -40 -56 -20 -22 -6;Q 30 -40 56 -20 22 -6;P y -30 -46 30 -46 20 -4 6 8 -6 8 -20 -4;R -6 8 12 24 1 y;R -26 32 52 16 3 c;C -48 40 6 s;C 44 30 5 s",
      medali_kertas:"P r -28 -54 -10 -54 6 -10 -8 -4;P b 28 -54 10 -54 -6 -10 8 -4;C 0 20 30 w;T 0 20 28 1",
      amplop_coklat:"R -48 -30 96 62 5 c;L -48 -28 0 8 48 -28;C 0 8 8 r",
      surat_tagihan:"R -34 -48 68 96 4 w;T 0 -32 13 TAGIHAN;L -22 -14 22 -14;L -22 0 22 0;L -22 14 6 14;C 14 30 11 r;T 14 30 15 !",
      tiket_bioskop:"P y -52 -26 52 -26 52 -8 42 0 52 8 52 26 -52 26 -52 8 -42 0 -52 -8;L 20 -26 20 26;T -12 0 17 BIOSKOP",
      popcorn_tumpah:"P r -12 -20 34 6 6 46 -38 20;L -16 -4 -12 30;C 12 -30 10 y;C 28 -18 11 y;C 36 2 9 y;C 4 -16 9 y;C 46 30 8 y;C 30 44 7 y",
      ring_light:"C 0 -14 40 w;C 0 -14 26 n;L 0 26 0 44;L 0 44 -24 58;L 0 44 24 58",
      mic_podcast:"R -18 -50 36 56 18 k;L -10 -34 10 -34;L -10 -22 10 -22;Q -30 -14 0 40 30 -14;L 0 14 0 44;R -26 44 52 10 4 s",
      gitar_tua:"C -10 26 28 c;C 6 -2 20 c;C -6 16 9 k;L -4 16 36 -44;R 30 -58 18 18 3 k",
      bola_kempes:"P w -44 34 -40 4 -18 -10 -2 8 18 -16 42 6 46 34;P k -12 14 4 10 12 24 -2 32;L -52 36 54 36",
      raket_nyamuk:"E 0 -20 30 36 w;L -26 -36 26 -36;L -30 -20 30 -20;L -26 -4 26 -4;L 0 -56 0 16;R -9 16 18 40 5 r",
      obat_pusing:"R -40 -22 46 68 8 o;R -34 -38 34 16 3 w;R -34 0 34 22 2 w;E 30 26 22 11 r;E 30 -4 11 11 w",
      termometer_demam:"R -9 -54 18 82 9 w;C 0 34 18 r;R -4 -26 8 54 3 r;L 14 -38 24 -38;L 14 -18 24 -18;L 14 2 24 2",
      masker_kain:"Q -34 -16 -62 -6 -34 18;Q 34 -16 62 -6 34 18;P b -34 -20 0 -30 34 -20 34 20 0 34 -34 20;L -22 -4 22 -4;L -22 10 22 10",
      hand_sanitizer:"R -26 -18 52 68 12 g;R -9 -36 18 18 3 w;R -5 -52 10 16 2 w;R -28 -54 34 9 3 w;R -18 2 36 24 4 w",
      koper_liburan:"R -16 -54 32 24 6 n;R -40 -34 80 78 12 o;L -18 -34 -18 44;L 18 -34 18 44;C -24 52 7 k;C 24 52 7 k",
      awan_hujan:"E -22 -16 28 22 s;E 24 -16 26 20 s;E 0 -28 28 25 s;L -26 14 -34 34;L -2 16 -10 42;L 22 14 14 34",
      burung_terbang:"E 0 4 26 18 b;C 24 -10 13 b;C 28 -13 3 k;P y 36 -10 50 -6 36 -2;Q -14 -2 -30 -52 8 -6;P b -24 0 -48 -10 -44 14",
      handuk_basah:"R -32 -46 64 86 6 g;L -32 16 32 16;L -32 26 32 26;R -44 -52 88 10 5 s;C -18 50 4 b;C 12 56 5 b",
      selimut_tipis:"P u -52 -20 -26 -30 0 -20 26 -30 52 -20 52 34 26 24 0 34 -26 24 -52 34;L -40 -4 40 -4;L -40 10 40 10",
    };
    if (ICONS[name]) {
      const COL = { w: "#fffdf6", r: "#e4574c", y: "#ffe36e", b: "#a9cce3", g: "#a9dfbf", o: "#f0a04b", c: "#b9875a", s: "#c9ced3", k: "#2c3e50", p: "#f4a7a0", n: "#f6dcae", u: "#a996d3" };
      ctx.translate(0, bob); ctx.rotate(Math.sin(ph * 1.6) * 0.05); ctx.lineWidth = 3.2;
      const paint = col => { if (COL[col]) { ctx.fillStyle = COL[col]; ctx.fill(); } ctx.stroke(); };
      for (const cmd of ICONS[name].split(";")) {
        const [op, ...a] = cmd.split(" "), n = a.map(Number);
        ctx.beginPath();
        if (op === "R") { ctx.roundRect(n[0], n[1], n[2], n[3], n[4]); paint(a[5]); }
        else if (op === "C") { ctx.arc(n[0], n[1], n[2], 0, Math.PI * 2); paint(a[3]); }
        else if (op === "E") { ctx.ellipse(n[0], n[1], n[2], n[3], 0, 0, Math.PI * 2); paint(a[4]); }
        else if (op === "P") { for (let i = 1; i < a.length; i += 2) ctx.lineTo(n[i], n[i + 1]); ctx.closePath(); paint(a[0]); }
        else if (op === "L") { for (let i = 0; i < a.length; i += 2) ctx.lineTo(n[i], n[i + 1]); ctx.stroke(); }
        else if (op === "Q") { ctx.moveTo(n[0], n[1]); ctx.quadraticCurveTo(n[2], n[3], n[4], n[5]); ctx.stroke(); }
        else if (op === "T") { ctx.font = `bold ${n[2]}px "Patrick Hand",cursive`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = "#1d1b19"; ctx.fillText(a.slice(3).join(" "), n[0], n[1]); }
        else if (op === "S") { for (let i = 0; i < 3; i++) { const t = (localT + i * 0.33) % 1, x = -16 + i * 16, y = -26 - t * 26; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 7, y - 8, x, y - 16); ctx.globalAlpha *= 1 - t * 0.6; ctx.stroke(); ctx.globalAlpha /= 1 - t * 0.6; } }
      }
      ctx.restore(); return true;
    }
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
