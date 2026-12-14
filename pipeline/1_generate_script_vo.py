import time
import argparse
import glob
import json
import math
import os
import re
import subprocess
import sys
import traceback
import wave
import numpy as np

VALID_POSES = {
    "bungkuk_lelah",
    "ngesot_malas",
    "tepar_kasur",
    "meleleh_lantai",
    "jatuh_kasur_pasrah",
    "duduk_overthink",
    "pegang_helm_malu",
    "freeze_kaget",
    "melambai_pede",
    "kluntrak_kluntruk",
    "ngambang_pasrah",
    "babu_pasrah",
    "melotot_atap",
    "mikir_keras",
    "ngakak_tertahan",
    "tatap_layar",
    "duduk_santai",
    "duduk_tenang",
    "duduk_makan",
    "duduk_warung",
    "menoleh",
    "angguk_hangat",
}

VALID_SHOTS = {
    "establishing_wide",
    "medium",
    "closeup_face",
    "punchline_snap",
    "low_floor",
    "dolly_tilt",
}

VALID_BGS = {
    "warm_cream",
    "warm_gold",
    "lavender_night",
    "soft_mint",
    "peach_afternoon",
    "parkiran_sore",
    "sage_morning",
}

import pathlib as _pathlib

def _resolve_custom_assets_path(custom_arg: str = "", outdir: str = "") -> _pathlib.Path:
    if custom_arg:
        return _pathlib.Path(custom_arg)
    if outdir:
        cand = _pathlib.Path(outdir).resolve().parents[1] / "custom_assets.json"
        if cand.parent.exists():
            return cand
    return _pathlib.Path("workspace/custom_assets.json")


def load_reusable_custom_assets(custom_arg: str = "", outdir: str = "") -> dict:
    cpath = _resolve_custom_assets_path(custom_arg, outdir)
    if not cpath.is_file():
        return {"poses": {}, "exprs": {}, "shots": {}, "bgPalettes": {}, "props": {}}
    try:
        data = json.loads(cpath.read_text(encoding="utf-8"))
    except Exception:
        return {"poses": {}, "exprs": {}, "shots": {}, "bgPalettes": {}, "props": {}}
    for key, target in (("poses", "VALID_POSES"), ("exprs", "VALID_EXPRS"), ("shots", "VALID_SHOTS"), ("props", "VALID_PROPS"), ("bgPalettes", "VALID_BGS")):
        seq = globals().get(target)
        items = data.get(key) or {}
        if isinstance(items, dict) and seq is not None:
            for name in items:
                if name not in seq:
                    if isinstance(seq, set):
                        seq.add(name)
                    elif isinstance(seq, list):
                        seq.append(name)
                    elif isinstance(seq, tuple):
                        globals()[target] = seq + (name,)
                        seq = globals()[target]
    return data


def compose_smart_prop_shapes(prop_name: str) -> list[dict]:
    """Susun komposisi vektor hand-drawn 2.5D kontras tinggi & aman zoom untuk prop baru (v2)."""
    name = re.sub(r"[^a-z0-9_]", "_", str(prop_name or "").strip().lower()).strip("_")
    if not name or name == "none":
        return []

    if any(k in name for k in ("meja", "desk", "table", "bangku")):
        return [
            {"type": "rect", "composer": "v2", "anchor": "body", "x": -118, "y": 48, "w": 236, "h": 18, "r": 6, "fill": "#d99b66", "width": 3.6},
            {"type": "rect", "anchor": "body", "x": -114, "y": 62, "w": 228, "h": 8, "r": 3, "fill": "#b87a46", "width": 2.2},
            {"type": "rect", "anchor": "body", "x": -98, "y": 66, "w": 12, "h": 88, "r": 4, "fill": "#a86b3c", "width": 3.0},
            {"type": "rect", "anchor": "body", "x": 86, "y": 66, "w": 12, "h": 88, "r": 4, "fill": "#a86b3c", "width": 3.0},
            {"type": "rect", "anchor": "body", "x": -64, "y": 34, "w": 54, "h": 14, "r": 4, "fill": "#fffdf6", "width": 2.6},
            {"type": "line", "anchor": "body", "x1": 12, "y1": 42, "x2": 58, "y2": 36, "stroke": "#e67e22", "width": 3.2},
        ]

    if any(k in name for k in ("papan", "board", "tulis", "whiteboard", "blackboard")):
        return [
            {"type": "rect", "composer": "v2", "anchor": "body", "x": -158, "y": -146, "w": 116, "h": 96, "r": 8, "fill": "#b97a45", "width": 3.4},
            {"type": "rect", "anchor": "body", "x": -150, "y": -138, "w": 100, "h": 80, "r": 5, "fill": "#2e5a44", "width": 2.6},
            {"type": "line", "anchor": "body", "x1": -138, "y1": -116, "x2": -66, "y2": -116, "stroke": "#fffdf6", "width": 2.4},
            {"type": "line", "anchor": "body", "x1": -138, "y1": -98, "x2": -82, "y2": -98, "stroke": "#fffdf6", "width": 2.4},
            {"type": "line", "anchor": "body", "x1": -138, "y1": -80, "x2": -74, "y2": -80, "stroke": "#fffdf6", "width": 2.4},
            {"type": "rect", "anchor": "body", "x": -124, "y": -50, "w": 48, "h": 8, "r": 3, "fill": "#fffdf6", "width": 2.2},
        ]

    if any(k in name for k in ("wastafel", "sink", "keran", "kran", "toilet", "kamar_mandi")):
        return [
            {"type": "rect", "composer": "v2", "anchor": "body", "x": -146, "y": -122, "w": 68, "h": 74, "r": 10, "fill": "#d6eaf8", "width": 3.2},
            {"type": "line", "anchor": "body", "x1": -132, "y1": -104, "x2": -108, "y2": -74, "stroke": "#ffffff", "width": 2.4},
            {"type": "line", "anchor": "body", "x1": -112, "y1": -10, "x2": -112, "y2": -42, "width": 3.6},
            {"type": "line", "anchor": "body", "x1": -112, "y1": -42, "x2": -94, "y2": -42, "width": 3.6},
            {"type": "line", "anchor": "body", "x1": -94, "y1": -42, "x2": -94, "y2": -30, "width": 3.0},
            {"type": "circle", "anchor": "body", "x": -94, "y": -18, "r": 5, "fill": "#5dade2", "width": 2.2},
            {"type": "rect", "anchor": "body", "x": -154, "y": -10, "w": 84, "h": 30, "r": 10, "fill": "#fffdf6", "width": 3.4},
            {"type": "rect", "anchor": "body", "x": -120, "y": 20, "w": 16, "h": 32, "r": 4, "fill": "#bdc3c7", "width": 2.6},
        ]

    if any(k in name for k in ("mikrofon", "mic", "panggung", "stage", "pidato")):
        return [
            {"type": "circle", "composer": "v2", "anchor": "body", "x": 74, "y": -44, "r": 17, "fill": "#aeb6bf", "width": 3.2},
            {"type": "line", "anchor": "body", "x1": 60, "y1": -44, "x2": 88, "y2": -44, "width": 2.4},
            {"type": "rect", "anchor": "body", "x": 68, "y": -28, "w": 12, "h": 34, "r": 5, "fill": "#2c3e50", "width": 2.8},
            {"type": "line", "anchor": "body", "x1": 74, "y1": 6, "x2": 74, "y2": 134, "width": 3.6},
            {"type": "line", "anchor": "body", "x1": 48, "y1": 134, "x2": 100, "y2": 134, "width": 3.6},
            {"type": "line", "anchor": "body", "x1": 98, "y1": -54, "x2": 112, "y2": -62, "stroke": "#e67e22", "width": 2.6},
            {"type": "line", "anchor": "body", "x1": 100, "y1": -42, "x2": 116, "y2": -42, "stroke": "#e67e22", "width": 2.6},
            {"type": "line", "anchor": "body", "x1": 98, "y1": -30, "x2": 112, "y2": -22, "stroke": "#e67e22", "width": 2.6},
        ]

    if any(k in name for k in ("tas", "ransel", "bag", "koper")):
        return [
            {"type": "rect", "composer": "v2", "anchor": "body", "x": 82, "y": -44, "w": 22, "h": 12, "r": 5, "fill": "#922b21", "width": 2.8},
            {"type": "rect", "anchor": "body", "x": 64, "y": -34, "w": 58, "h": 74, "r": 14, "fill": "#e74c3c", "width": 3.4},
            {"type": "rect", "anchor": "body", "x": 66, "y": -32, "w": 54, "h": 28, "r": 10, "fill": "#c0392b", "width": 2.8},
            {"type": "rect", "anchor": "body", "x": 74, "y": 6, "w": 38, "h": 24, "r": 6, "fill": "#fadbd8", "width": 2.6},
            {"type": "rect", "anchor": "body", "x": 88, "y": -8, "w": 10, "h": 14, "r": 3, "fill": "#f9e79f", "width": 2.2},
        ]

    if any(k in name for k in ("buku", "catatan", "kertas", "surat", "ujian", "rapor")):
        return [
            {"type": "rect", "composer": "v2", "anchor": "body", "x": 68, "y": -32, "w": 50, "h": 64, "r": 6, "fill": "#fffdf6", "width": 3.2},
            {"type": "line", "anchor": "body", "x1": 78, "y1": -16, "x2": 108, "y2": -16, "width": 2.4},
            {"type": "line", "anchor": "body", "x1": 78, "y1": -2, "x2": 108, "y2": -2, "width": 2.4},
            {"type": "line", "anchor": "body", "x1": 78, "y1": 12, "x2": 100, "y2": 12, "width": 2.4},
        ]

    if any(k in name for k in ("makan", "piring", "mangkok", "mie", "nasi", "sarapan", "kopi", "gelas", "minum")):
        return [
            {"type": "rect", "composer": "v2", "anchor": "body", "x": 68, "y": 2, "w": 54, "h": 26, "r": 10, "fill": "#fffdf6", "width": 3.2},
            {"type": "line", "anchor": "body", "x1": 82, "y1": -8, "x2": 80, "y2": -24, "stroke": "#95a5a6", "width": 2.4},
            {"type": "line", "anchor": "body", "x1": 102, "y1": -8, "x2": 104, "y2": -24, "stroke": "#95a5a6", "width": 2.4},
        ]

    if any(k in name for k in ("pintu", "jendela", "lemari", "kasur", "tempat_tidur")):
        return [
            {"type": "rect", "composer": "v2", "anchor": "body", "x": -156, "y": -140, "w": 76, "h": 148, "r": 8, "fill": "#ebdef0", "width": 3.2},
            {"type": "circle", "anchor": "body", "x": -92, "y": -64, "r": 6, "fill": "#f4d03f", "width": 2.4},
        ]

    label = name.replace("_", " ")[:16]
    box_w = max(92, min(148, len(label) * 9 + 26))
    return [
        {"type": "rect", "composer": "v2", "anchor": "body", "x": 64, "y": -64, "w": box_w, "h": 38, "r": 10, "fill": "#fffdf6", "width": 3.0},
        {"type": "text", "anchor": "body", "x": 64 + box_w // 2, "y": -45, "text": label, "fill": "#1d1b19"},
    ]



def enforce_unique_permanent_props(script_text: str, outdir: str = "") -> str:
    import pathlib as _pathlib, random as _rnd
    lib_p = _pathlib.Path("master-base/assets_library.json")
    if not lib_p.is_file():
        return script_text
    reg_d = json.loads(lib_p.read_text(encoding="utf-8"))
    grp_d = reg_d.get("propGroups") or {}
    core = list(grp_d.get("core_90") or [])
    extra = list(grp_d.get("extra_10") or [])
    if not core:
        return script_text
    used_prev = set()
    for base_dir in (_pathlib.Path("episodes"), _pathlib.Path("workspace/episodes")):
        if base_dir.is_dir():
            for sc in sorted(base_dir.glob("ep*/script.md"))[-3:]:
                if outdir and _pathlib.Path(outdir).resolve() == sc.parent.resolve():
                    continue
                for m in re.findall(r"\[PROP:\s*([^\]]+)\]", sc.read_text(encoding="utf-8", errors="ignore"), flags=re.I):
                    for part in re.split(r"[,+|]", m):
                        used_prev.add(part.split("@")[0].strip().lower())
    pool_c = [x for x in core if x not in used_prev] or list(core)
    pool_e = [x for x in extra if x not in used_prev] or list(extra)
    used_ep = set()
    def _pick(_m):
        nonlocal pool_c, pool_e
        if not pool_c: pool_c = [x for x in core if x not in used_ep] or list(core)
        if not pool_e: pool_e = [x for x in extra if x not in used_ep] or list(extra)
        src = pool_c if (_rnd.random() < 0.90 and pool_c) or not pool_e else pool_e
        choice = _rnd.choice(src)
        if choice in pool_c: pool_c.remove(choice)
        if choice in pool_e: pool_e.remove(choice)
        used_ep.add(choice)
        return f"[PROP: {choice}]"
    return re.sub(r"\[PROP:\s*[^\]]+\]", _pick, script_text, flags=re.I)

def sync_extensible_tags_to_custom_assets(script_text: str, custom_arg: str = "", outdir: str = "", raw_llm_text: str = "") -> None:
    cpath = _resolve_custom_assets_path(custom_arg, outdir)
    data = load_reusable_custom_assets(custom_arg, outdir)
    changed = False

    m_block = re.search(r"CUSTOM_ASSETS_JSON:\s*(\{[\s\S]+?\})\s*(?:\n\n|$)", raw_llm_text or "")
    if m_block:
        try:
            ext = json.loads(m_block.group(1))
            for sec in ("poses", "exprs", "shots", "bgPalettes", "props"):
                if isinstance(ext.get(sec), dict):
                    data.setdefault(sec, {})
                    for k, v in ext[sec].items():
                        if k not in data[sec]:
                            data[sec][k] = v
                            changed = True
        except Exception:
            pass

    base_reg = {}
    base_path = _pathlib.Path("master-base/assets_library.json")
    if base_path.is_file():
        base_reg = json.loads(base_path.read_text(encoding="utf-8"))

    tag_specs = [
        ("poses", r"\[POSE:\s*([a-z0-9_]+)\]", {"yOffset": 4, "tilt": 0.02, "slouchH": 10, "sitBlend": 0, "sprawlBlend": 0, "flyHeight": 0, "wingAngle": 0.2, "wingDroop": 0.15, "lidDrop": 0.72, "pupilR": 4.5, "eyeLookX": 0, "eyeLookY": 2.2, "earDroop": 0.25, "smile": 0.35, "browMode": "sleepy", "armPose": "droop", "legPose": "stand", "tailPose": "lazy", "nodAmp": 1.0}),
        ("exprs", r"\[(?:EXPR|EMOTION):\s*([a-z0-9_]+)\]", {"lidDrop": 0.65, "pupilR": 4.5, "eyeLookX": 0.0, "eyeLookY": 1.8, "earDroop": 0.25, "smile": 0.30, "browMode": "sleepy"}),
        ("shots", r"\[SHOT:\s*([a-z0-9_]+)\]", {"zoom": 1.06, "anchor": "body", "panX": 0, "panY": 0, "tiltAmp": 0.006, "dolly": 0.02}),
        ("bgPalettes", r"\[BG:\s*([a-z0-9_]+)\]", [240, 224, 178]),
        ("props", r"\[PROP:\s*([a-z0-9_]+)\]", [{"type": "rect", "anchor": "body", "dx": 95, "dy": -40, "w": 46, "h": 34, "r": 8, "fill": "rgba(255,253,246,0.92)", "stroke": "#1d1b19"}]),
    ]
    for sec, pat, default_def in tag_specs:
        base_keys = set((base_reg.get(sec) or {}).keys())
        data.setdefault(sec, {})
        for found in re.findall(pat, script_text or "", flags=re.I):
            key = found.lower()
            if key not in base_keys:
                cur_val = data[sec].get(key)
                needs_upgrade = (
                    sec == "props"
                    and isinstance(cur_val, list)
                    and len(cur_val) > 0
                    and isinstance(cur_val[0], dict)
                    and cur_val[0].get("composer") != "v2"
                )
                if key not in data[sec] or needs_upgrade:
                    data[sec][key] = compose_smart_prop_shapes(key) if sec == "props" else default_def
                    changed = True

    if changed:
        cpath.parent.mkdir(parents=True, exist_ok=True)
        cpath.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        print(f"[INFO] custom_assets.json diperbarui (reusable & extensible): {cpath}")
    load_reusable_custom_assets(custom_arg, outdir)


VALID_EXPRS = {"neutral", "shocked", "deadpan", "smug", "sad", "panic", "sleepy_heavy", "confident", "embarrassed"}
VALID_PROPS = {
    "none",
    "hp_scroll", "battery_meletus", "awan_hujan", "burung_terbang", "notif_hp", "dompet_kosong", "saldo_tipis", "alarm_pagi", "kunci_motor", "helm_motor", "payung_lipat", "tas_ransel", "deadline_merah", "kalender_tanggal", "struk_belanja", "paket_cod", "sinyal_hilang", "wifi_putus", "powerbank_low", "earphone_kusut", "gelas_es_teh", "piring_kosong", "uang_receh", "kartu_atm", "motor_mogok", "lampu_merah", "macet_klakson", "kacamata_melorot", "buku_catatan", "pulpen_macet", "kursi_plastik", "lampu_bohlam", "stopkontak", "sandal_jepit", "botol_minum", "tisu_kotak", "camilan_bungkus", "tanda_tanya", "hati_retak", "api_semangat", "bintang_pusing", "papan_tulis", "meja_kelas", "wastafel_toilet", "mikrofon_panggung", "tas_sekolah", "kereta_komuter", "halte_bus", "kasir_minimarket", "antrian_panjang", "timbangan_badan", "cermin_retak", "sapu_lidi", "ember_air", "jemuran_baju", "setrika_panas", "kompor_gas", "wajan_gosong", "kulkas_kosong", "kasur_lantai", "guling_lusuh", "jendela_malam", "bulan_sabit", "matahari_terik", "petir_sambar", "daun_gugur", "kucing_tetangga", "nyamuk_nakal", "kecoa_terbang", "cicak_dinding", "piala_debu", "medali_kertas", "amplop_coklat", "surat_tagihan", "tiket_bioskop", "popcorn_tumpah", "kamera_hp", "ring_light", "mic_podcast", "gitar_tua", "bola_kempes", "raket_nyamuk", "obat_pusing", "termometer_demam", "masker_kain", "hand_sanitizer", "koper_liburan",
    "hujan_jendela",
    "kopi_panas",
    "bantal_selimut",
    "jam_dinding",
    "komen_melayang",
    "parkiran_helm",
    "parkiran_salah_alamat",
    "parkiran_lambaian",
    "charger_colokan",
    "kipas_angin",
    "galon_kosong",
    "mie_instan",
    "laptop_kerja",
}

POSE_ALIASES = {
    "berdiri": "duduk_santai",
    "berdiri_ayun": "kluntrak_kluntruk",
    "terbang": "ngambang_pasrah",
    "terbang_pelan": "ngambang_pasrah",
    "terbang_cepat": "ngambang_pasrah",
    "terbang_apung": "ngambang_pasrah",
}

SHOT_ALIASES = {
    "medium_follow": "medium",
    "closeup_deadpan": "closeup_face",
    "overthink_dutch": "dolly_tilt",
    "low_floor_melt": "low_floor",
}

GEMINI_SYSTEM_PROMPT = """Kamu adalah penulis naskah serial animasi vertikal "battery1persen".
TUGAS: Hasilkan HANYA teks naskah (script.md) sesuai kontrak ketat di bawah.
DILARANG membuat HTML, CSS, SVG, gambar, kode canvas, JSON, atau timestamp SRT.

FORMAT WAJIB:
SEGMENT N — JUDUL
[POSE: x] [SHOT: x] [BG: x] [PROP: x]
"satu kalimat dialog"
[PAUSE: Short] / [INHALE: ...] / [EXHALE: ...] / [CHUCKLE: ...] (opsional)

ENUM TERTUTUP (DILARANG menggunakan nilai di luar daftar ini):
- POSE: bungkuk_lelah, ngesot_malas, tepar_kasur, kluntrak_kluntruk, ngambang_pasrah, babu_pasrah, melotot_atap, mikir_keras, ngakak_tertahan, tatap_layar, duduk_santai, duduk_tenang, duduk_makan, duduk_warung, menoleh, angguk_hangat
- SHOT: establishing_wide, medium, closeup_face, punchline_snap, low_floor, dolly_tilt
- BG: warm_cream, warm_gold, lavender_night, soft_mint, peach_afternoon, sage_morning
- PROP: none, hp_scroll, hujan_jendela, kopi_panas, bantal_selimut, jam_dinding, komen_melayang

ATURAN GAYA & STRUKTUR:
1. Gaya narasi: deadpan, kering, bahasa Indonesia santai, satu ide per kalimat.
2. Setiap dialog WAJIB diapit tanda kutip ganda ("...") dan hanya berisi satu kalimat pendek.
3. Setiap baris dialog WAJIB didahului baris directive lengkap [POSE: ...] [SHOT: ...] [BG: ...] [PROP: ...].
4. Dalam satu SEGMENT yang sama, nilai [BG: ...] WAJIB konsisten di semua baris dialog segmen tersebut.
5. Buat 4 segmen (total 6-10 baris dialog, durasi baca sekitar 18-28 detik).
6. Keluarkan naskah mentah saja tanpa blok markdown ```."""


BG_ALIASES = {
    "cream": "warm_cream", "gold": "warm_gold", "night": "lavender_night",
    "malam": "lavender_night", "mint": "soft_mint", "peach": "peach_afternoon",
    "sore": "peach_afternoon", "sage": "sage_morning", "pagi": "sage_morning",
}
PROP_ALIASES = {
    "hp": "hp_scroll", "handphone": "hp_scroll", "hujan": "hujan_jendela",
    "kopi": "kopi_panas", "bantal": "bantal_selimut", "selimut": "bantal_selimut",
    "jam": "jam_dinding", "komen": "komen_melayang", "charger": "charger_colokan",
    "kipas": "kipas_angin", "galon": "galon_kosong", "mie": "mie_instan", "laptop": "laptop_kerja",
}
CUE_MAP = {
    "pause": "PAUSE: Short", "beat": "PAUSE: Short", "jeda": "PAUSE: Short",
    "inhale": "INHALE", "tarik napas": "INHALE", "exhale": "EXHALE",
    "hela napas": "EXHALE", "chuckle": "CHUCKLE", "tertawa kecil": "CHUCKLE",
    "murmur": "MURMUR", "sigh": "SIGH", "sneeze": "SNEEZE",
}

def normalize_external_script(raw_text: str) -> str:
    cleaned = re.sub(r"^```[a-zA-Z0-9_-]*\s*|\s*```$", "", str(raw_text or "").strip())
    expanded = re.sub(
        r'\s+(?=\[(?:POSE|EXPR|SHOT|BG|PROP|EMOTION|DELIVERY|PACE|PITCH|INTENSITY|TONE|STYLE|SPEED|PAUSE|INHALE|EXHALE|CHUCKLE|MURMUR|SIGH|SNEEZE))|(?<=\])\s+(?=")',
        "\n",
        cleaned,
    )
    out_lines: list[str] = []
    cur_seg = "1"
    seg_bg: dict[str, str] = {}
    cur_pose, cur_expr, cur_shot, cur_bg, cur_prop = "bungkuk_lelah", "", "medium", "warm_cream", "none"
    has_pending_dir = False

    for raw_line in expanded.splitlines():
        line = re.sub(r"^[\-*•]+\s*", "", raw_line.strip())
        line = re.sub(r"^\*\*(.+?)\*\*$", r"\1", line).strip()
        if not line or set(line) <= {"-", "=", "_"}:
            continue
        title_m = re.match(r"^(?:TITLE|JUDUL)\s*:\s*(.+)$", line, re.IGNORECASE)
        if title_m:
            out_lines.insert(0, f"# EPISODE 000 — {title_m.group(1).strip()}")
            continue
        if line.startswith("#"):
            if not re.match(r"^#\s*EPISODE\b", line, re.IGNORECASE):
                out_lines.insert(0, f"# EPISODE 000 — {line.lstrip('#').strip()}")
            else:
                out_lines.append(line)
            continue
        if re.match(r"^(?:VOICE(?:\s+CHARACTER)?|STYLE|TONE|TEMPO|PITCH|PACE|DURASI|DURATION|CATATAN|NOTE)\s*:", line, re.IGNORECASE):
            continue
        seg_m = re.match(r"^SEGMEN[T]?\s+(\d+)\s*[:—–-]?\s*(.*)$", line, re.IGNORECASE)
        if seg_m:
            cur_seg = seg_m.group(1)
            seg_title = seg_m.group(2).strip() or f"BAGIAN {cur_seg}"
            out_lines.append(f"SEGMENT {cur_seg} — {seg_title}")
            has_pending_dir = False
            continue
        paren_m = re.match(r"^\(([a-zA-Z\s]+)\)$", line)
        if paren_m and paren_m.group(1).strip().lower() in CUE_MAP:
            out_lines.append(f"[{CUE_MAP[paren_m.group(1).strip().lower()]}]")
            continue
        if re.match(r"^\[(PAUSE|INHALE|EXHALE|CHUCKLE|MURMUR|SIGH|SNEEZE)(?::[^\]]+)?\]$", line, re.IGNORECASE):
            out_lines.append(line)
            continue
        tags = dict((k.upper(), v.strip().lower()) for k, v in re.findall(r"\[([A-Z]+)\s*:\s*([^\]]+)\]", line, re.IGNORECASE))
        no_tags = re.sub(r"\[[^\]]+\]", " ", line).strip()
        if tags:
            if "POSE" in tags:
                p_val = POSE_ALIASES.get(tags["POSE"], tags["POSE"])
                cur_pose = p_val if p_val in VALID_POSES else "bungkuk_lelah"
            if "EXPR" in tags:
                cur_expr = tags["EXPR"] if tags["EXPR"] in VALID_EXPRS else ""
            elif "EMOTION" in tags:
                emo_map = {"malu": "embarrassed", "percaya_diri": "confident", "kaget": "shocked", "sedih": "sad", "panik": "panic", "datar": "deadpan"}
                mapped_emo = emo_map.get(tags["EMOTION"], tags["EMOTION"])
                cur_expr = mapped_emo if mapped_emo in VALID_EXPRS else ""
            if "SHOT" in tags:
                s_val = SHOT_ALIASES.get(tags["SHOT"], tags["SHOT"])
                cur_shot = s_val if s_val in VALID_SHOTS else "medium"
            if "BG" in tags:
                b_val = BG_ALIASES.get(tags["BG"], tags["BG"])
                cur_bg = b_val if b_val in VALID_BGS else "warm_cream"
            if "PROP" in tags:
                pr_val = PROP_ALIASES.get(tags["PROP"], tags["PROP"])
                cur_prop = pr_val if pr_val in VALID_PROPS else "none"
            if cur_seg in seg_bg:
                cur_bg = seg_bg[cur_seg]
            else:
                seg_bg[cur_seg] = cur_bg
            ex_part = f" [EXPR: {cur_expr}]" if cur_expr else ""
            dir_str = f"[POSE: {cur_pose}]{ex_part} [SHOT: {cur_shot}] [BG: {cur_bg}] [PROP: {cur_prop}]"
            if has_pending_dir and out_lines and out_lines[-1].startswith("[POSE:"):
                out_lines[-1] = dir_str
            else:
                out_lines.append(dir_str)
            has_pending_dir = True
            if not no_tags:
                continue
            line = no_tags

        line = re.sub(r"^(?:\*\*)?(?:Riko|Narator|Narrator|VO|Speaker\s*\d*|Host|Karakter)(?:\*\*)?\s*:\s*", "", line, flags=re.IGNORECASE).strip()
        line = re.sub(r"\[[^\]]+\]", " ", line).strip()
        if not line:
            continue
        if not (line.startswith('"') and line.endswith('"')):
            line = '"' + line.strip('"').strip() + '"'
        if not has_pending_dir:
            if cur_seg in seg_bg:
                cur_bg = seg_bg[cur_seg]
            else:
                seg_bg[cur_seg] = cur_bg
            ex_part = f" [EXPR: {cur_expr}]" if cur_expr else ""
            out_lines.append(f"[POSE: {cur_pose}]{ex_part} [SHOT: {cur_shot}] [BG: {cur_bg}] [PROP: {cur_prop}]")
        out_lines.append(line)
        has_pending_dir = False

    return "\n".join(out_lines)


def extract_title_from_script(script_text: str, fallback_title: str) -> str:
    m = re.search(r"^#\s*EPISODE\s*\d+\s*[—–-]\s*(.+)$", script_text, re.IGNORECASE | re.MULTILINE)
    if m and m.group(1).strip():
        return m.group(1).strip()
    return fallback_title


def validate_script_contract(script_text: str) -> list[str]:
    errors: list[str] = []
    lines = [l.strip() for l in script_text.splitlines() if l.strip()]
    if not lines:
        return ["script.md kosong."]

    cur_seg = None
    seg_bg: dict[str, str] = {}
    pending_dir = None
    dialog_count = 0

    for idx, line in enumerate(lines, start=1):
        if line.startswith("#"):
            continue
        seg_m = re.match(r"^SEGMENT\s+(\d+)\s*[—–-]\s*.+$", line, re.IGNORECASE)
        if seg_m:
            cur_seg = seg_m.group(1)
            continue

        if re.match(
            r"^\[(PAUSE|INHALE|EXHALE|CHUCKLE|MURMUR|SIGH|SNEEZE)(?::[^\]]+)?\]$",
            line,
            re.IGNORECASE,
        ):
            continue

        dir_m = re.match(
            r"^\[POSE:\s*([a-z0-9_]+)\](?:\s*\[EXPR:\s*([a-z0-9_]+)\])?\s*\[SHOT:\s*([a-z0-9_]+)\]\s*\[BG:\s*([a-z0-9_]+)\]\s*\[PROP:\s*([a-z0-9_]+)\]$",
            line,
            re.IGNORECASE,
        )
        if dir_m:
            pose, expr, shot, bg, prop = [(g.lower() if g else '') for g in dir_m.groups()]
            if expr and expr not in VALID_EXPRS:
                errors.append(f"Baris {idx}: EXPR tidak valid '{expr}'.")
            if pose not in VALID_POSES:
                errors.append(f"Baris {idx}: POSE tidak valid '{pose}'.")
            if shot not in VALID_SHOTS:
                errors.append(f"Baris {idx}: SHOT tidak valid '{shot}'.")
            if bg not in VALID_BGS:
                errors.append(f"Baris {idx}: BG tidak valid '{bg}'.")
            if prop not in VALID_PROPS:
                errors.append(f"Baris {idx}: PROP tidak valid '{prop}'.")
            if cur_seg is not None:
                if cur_seg in seg_bg and seg_bg[cur_seg] != bg:
                    errors.append(
                        f"Baris {idx}: BG '{bg}' tidak konsisten dalam SEGMENT {cur_seg} "
                        f"(seharusnya '{seg_bg[cur_seg]}')."
                    )
                seg_bg[cur_seg] = bg
            pending_dir = (pose, shot, bg, prop)
            continue

        if line.startswith('"') and line.endswith('"') and len(line) > 2:
            if pending_dir is None:
                errors.append(f"Baris {idx}: Dialog tanpa directive [POSE][SHOT][BG][PROP] sebelumnya.")
            dialog_count += 1
            pending_dir = None
            continue

        errors.append(f"Baris {idx}: Format tidak sesuai kontrak -> {line[:80]}")

    if dialog_count == 0:
        errors.append("Tidak ditemukan baris dialog valid di script.md.")
    return errors


def discover_text_models(client) -> list[str]:
    found: list[str] = []
    try:
        for m in client.models.list():
            name = (getattr(m, "name", "") or "").removeprefix("models/")
            if not name:
                continue
            low = name.lower()
            if "gemini" in low and "flash" in low and "tts" not in low and "image" not in low:
                found.append(name)
    except Exception:
        pass
    return found


def generate_script_with_gemini(topic: str, ep_num: str) -> str:
    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("GEMINI_API_KEY belum diatur.")
    from google import genai
    from google.genai import types
    client = genai.Client(api_key=api_key)
    models = ["gemini-2.5-flash", "gemini-2.5-flash-lite"]
    prompt = f"Buat naskah Episode #{ep_num} dengan topik: {topic}"
    last_errors = []
    for attempt in range(3):
        msg = prompt if not last_errors else prompt + "\n\nPERBAIKI:\n- " + "\n- ".join(last_errors)
        resp = None
        last_err = None
        for idx, m_name in enumerate(models):
            try:
                resp = client.models.generate_content(
                    model=m_name,
                    contents=msg,
                    config=types.GenerateContentConfig(system_instruction=GEMINI_SYSTEM_PROMPT, temperature=0.65),
                )
                break
            except Exception as exc:
                last_err = exc
                if any(k in str(exc) for k in ("503", "UNAVAILABLE", "429", "RESOURCE_EXHAUSTED", "404", "NOT_FOUND")):
                    time.sleep(4 * (idx + 1))
                    continue
                raise
        if resp is None:
            raise RuntimeError(f"Semua model Gemini gagal: {last_err}")
        cand = re.sub(r"^```[a-zA-Z]*\n|\n```$", "", (resp.text or "").strip()).strip()
        last_errors = validate_script_contract(cand)
        if not last_errors:
            return cand
    raise RuntimeError(f"Validasi kontrak gagal: {last_errors}")

def resolve_riko_vo_source(vo_arg: str, outdir: str) -> str:
    if vo_arg and os.path.isfile(vo_arg):
        return vo_arg

    for cand in sorted(glob.glob(os.path.join(outdir, "input_vo.*"))):
        if os.path.isfile(cand):
            return cand

    vo_wav = os.path.join(outdir, "vo.wav")
    if os.path.isfile(vo_wav):
        return vo_wav

    return ""


def compute_exact_wav_duration_and_envelope(wav_path: str, fps: int = 30) -> tuple[float, list[dict]]:
    with wave.open(wav_path, "rb") as wf:
        sr = wf.getframerate()
        n_channels = wf.getnchannels()
        sampwidth = wf.getsampwidth()
        n_frames = wf.getnframes()
        raw = wf.readframes(n_frames)

    if sampwidth != 2:
        raise RuntimeError(f"Format WAV harus 16-bit PCM (sampwidth={sampwidth}).")

    samples = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0
    if n_channels > 1:
        samples = samples.reshape(-1, n_channels).mean(axis=1)

    exact_dur = round(len(samples) / float(sr), 3)
    total_frames = round(exact_dur * fps)
    samples_per_frame = max(1, int(math.floor(sr / fps)))
    env_arr = []

    for f in range(total_frames):
        s0 = f * samples_per_frame
        s1 = min(len(samples), s0 + samples_per_frame)
        if s1 <= s0:
            env_arr.append({"energy": 0.0, "highRatio": 0.0})
            continue
        seg = samples[s0:s1]
        rms = float(np.sqrt(np.mean(seg * seg)))
        if len(seg) > 1:
            crossings = int(
                np.sum(((seg[:-1] >= 0) & (seg[1:] < 0)) | ((seg[:-1] < 0) & (seg[1:] >= 0)))
            )
        else:
            crossings = 0
        zcr_rate = crossings / float(len(seg))
        env_arr.append(
            {
                "energy": round(min(1.0, rms * 4.2), 4),
                "highRatio": round(min(1.0, zcr_rate * 3.0), 4),
            }
        )

    return exact_dur, env_arr


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--episode", required=True)
    ap.add_argument("--topic", default="hujan deras lupa angkat jemuran")
    ap.add_argument("--script-file", default="")
    ap.add_argument("--vo-file", default="")
    ap.add_argument("--custom-registry", default="", help="Path ke custom_assets.json reusable")
    ap.add_argument("--outdir", required=True)
    ap.add_argument("--fps", type=int, default=30)
    args = ap.parse_args()
    load_reusable_custom_assets(getattr(args, "custom_registry", ""), args.outdir)
    if not getattr(args, "script_file", ""):
        _repo_script = _pathlib.Path(f"episodes/ep{str(args.episode).zfill(3)}/script.md")
        if _repo_script.is_file():
            args.script_file = str(_repo_script)

    os.makedirs(args.outdir, exist_ok=True)
    script_out = os.path.join(args.outdir, "script.md")
    vo_out = os.path.join(args.outdir, "vo.wav")
    env_out = os.path.join(args.outdir, "audio_envelope.json")
    meta_out = os.path.join(args.outdir, "meta.json")

    try:
        # 1. Naskah: prioritas --script-file -> input_script.md -> script.md -> generate Gemini
        fallback_in = os.path.join(args.outdir, "input_script.md")
        if args.script_file and os.path.isfile(args.script_file):
            raw_script = open(args.script_file, encoding="utf-8").read().strip()
            sync_extensible_tags_to_custom_assets(raw_script, getattr(args, "custom_registry", ""), args.outdir)
            script_text = normalize_external_script(raw_script)
            errs = validate_script_contract(script_text)
            if errs:
                raise RuntimeError(f"script-file eksternal melanggar kontrak enum: {errs}")
        elif os.path.isfile(fallback_in):
            raw_script = open(fallback_in, encoding="utf-8").read().strip()
            script_text = normalize_external_script(raw_script)
            errs = validate_script_contract(script_text)
            if errs:
                raise RuntimeError(f"input_script.md melanggar kontrak enum: {errs}")
        elif os.path.isfile(script_out):
            script_text = normalize_external_script(open(script_out, encoding="utf-8").read().strip())
        else:
            script_text = generate_script_with_gemini(args.topic, args.episode)

        script_text = enforce_unique_permanent_props(script_text, args.outdir)
        with open(script_out, "w", encoding="utf-8") as f:
            f.write(script_text + "\n")

        # 2. Suara VO: WAJIB file rekaman Riko (tanpa fallback TTS sintetis)
        vo_source = resolve_riko_vo_source(args.vo_file, args.outdir)
        if not vo_source:
            raise RuntimeError(
                f"File suara Riko untuk Ep.#{args.episode} belum ditemukan. "
                f"Kirim file audio Riko (.wav/.mp3) ke bot Telegram dengan caption: /vo {args.episode}"
            )

        tmp_wav = vo_out + ".norm.wav"
        subprocess.run(
            ["ffmpeg", "-y", "-i", vo_source, "-ar", "44100", "-ac", "1", "-c:a", "pcm_s16le", tmp_wav],
            check=True,
        )
        os.replace(tmp_wav, vo_out)

        # 3. Ekstraksi durasi eksak & amplop energi audio untuk lip-sync + spring physics
        vo_dur, envelope = compute_exact_wav_duration_and_envelope(vo_out, fps=args.fps)
        with open(env_out, "w", encoding="utf-8") as f:
            json.dump(envelope, f)

        ep_title = extract_title_from_script(script_text, str(args.topic))
        meta = {
            "episodeNum": str(args.episode),
            "episodeTitle": ep_title,
            "voDurationSec": vo_dur,
            "fps": args.fps,
            "totalFrames": round(vo_dur * args.fps),
            "ttsEngine": "google-ai-studio-riko",
        }
        with open(meta_out, "w", encoding="utf-8") as f:
            json.dump(meta, f, indent=2)

        print(
            f"[OK] Ep.{args.episode} ({ep_title}): voDurationSec={vo_dur}s, "
            f"totalFrames={meta['totalFrames']}, tts=google-ai-studio-riko"
        )
    except Exception as exc:
        err_file = os.path.join(args.outdir, "validation_error.txt")
        with open(err_file, "w", encoding="utf-8") as ef:
            ef.write(f"[1_generate_script_vo] {type(exc).__name__}: {exc}\n")
        traceback.print_exc(file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
