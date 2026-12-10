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
    "sage_morning",
}

VALID_EXPRS = {"neutral", "shocked", "deadpan", "smug", "sad", "panic", "sleepy_heavy"}
VALID_PROPS = {
    "none",
    "hp_scroll",
    "hujan_jendela",
    "kopi_panas",
    "bantal_selimut",
    "jam_dinding",
    "komen_melayang, charger_colokan, kipas_angin, galon_kosong, mie_instan, laptop_kerja",
    "charger_colokan",
    "kipas_angin",
    "galon_kosong",
    "mie_instan",
    "laptop_kerja",
}

POSE_ALIASES = {
    "meleleh_lantai": "tepar_kasur",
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


def normalize_external_script(raw_text: str) -> str:
    out_lines: list[str] = []
    expanded = re.sub(r'\s+(?=\[(?:POSE|EMOTION|DELIVERY|PACE|PITCH|INTENSITY|PAUSE|INHALE|EXHALE|CHUCKLE|MURMUR|SIGH|SNEEZE))|(?<=\])\s+(?=")', '\n', raw_text)
    for raw_line in expanded.splitlines():
        line = raw_line.strip()
        if not line:
            continue
        if line.upper().startswith("VOICE CHARACTER:"):
            continue
        if re.match(
            r"^(\[(EMOTION|DELIVERY|PACE|PITCH|INTENSITY):[^\]]+\]\s*)+$",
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
            pose = POSE_ALIASES.get(pose, pose)
            shot = SHOT_ALIASES.get(shot, shot)
            ex_part = f" [EXPR: {expr}]" if expr else ""
            out_lines.append(f"[POSE: {pose}]{ex_part} [SHOT: {shot}] [BG: {bg}] [PROP: {prop}]")
            continue
        out_lines.append(line)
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
    models = list(dict.fromkeys([
        os.environ.get("GEMINI_SCRIPT_MODEL", "gemini-2.5-flash"),
        "gemini-2.5-flash",
        "gemini-2.5-flash-lite",
        "gemini-3-flash-preview",
    ]))
    prompt = f"Buat naskah Episode #{ep_num} dengan topik: {topic}"
    last_errors: list[str] = []

    for attempt in range(3):
        user_msg = prompt
        if last_errors:
            user_msg += (
                "

PERBAIKI KESALAHAN VALIDASI BERIKUT (gunakan HANYA nilai di dalam enum tertutup):
- "
                + "
- ".join(last_errors)
            )
        resp = None
        last_api_err = None
        for idx_m, model_name in enumerate(models):
            try:
                resp = client.models.generate_content(
                    model=model_name,
                    contents=user_msg,
                    config=types.GenerateContentConfig(
                        system_instruction=GEMINI_SYSTEM_PROMPT,
                        temperature=0.65,
                    ),
                )
                print(f"[OK] Script dibuat dengan model: {model_name}")
                break
            except Exception as api_exc:
                last_api_err = api_exc
                err_s = str(api_exc)
                if any(k in err_s for k in ("503", "UNAVAILABLE", "429", "RESOURCE_EXHAUSTED", "404", "NOT_FOUND")):
                    wait_s = min(15, 4 * (idx_m + 1))
                    print(f"[WARN] {model_name} sibuk/tidak tersedia ({err_s[:90]}), tunggu {wait_s}s & ganti model...")
                    time.sleep(wait_s)
                    continue
                raise
        if resp is None:
            raise RuntimeError(f"Semua model teks Gemini sedang sibuk (503/429): {last_api_err}")

        candidate = (resp.text or "").strip()
        candidate = re.sub(r"^```[a-zA-Z]*
|
```$", "", candidate).strip()
        last_errors = validate_script_contract(candidate)
        if not last_errors:
            return candidate
        print(f"[WARN] Validasi Gemini gagal (percobaan {attempt + 1}/3): {last_errors}")

    raise RuntimeError(f"Gemini gagal memenuhi kontrak enum setelah 2x pengulangan: {last_errors}")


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
    ap.add_argument("--outdir", required=True)
    ap.add_argument("--fps", type=int, default=30)
    args = ap.parse_args()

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
