import argparse, json, math, random, re, struct, wave
from pathlib import Path

SR = 48000

def read_wav_info(wav_path: Path):
    with wave.open(str(wav_path), "rb") as wf:
        frames = wf.getnframes()
        rate = wf.getframerate()
        return frames / float(rate), rate

def build_duck_curve(env_path: Path, total_samples: int, fps: int = 30):
    env = json.loads(env_path.read_text(encoding="utf-8")) if env_path.exists() else []
    n_env = len(env)
    curve = [1.0] * total_samples
    cur = 1.0
    step = 64
    for i in range(0, total_samples, step):
        idx = min(n_env - 1, int((i / SR) * fps)) if n_env > 0 else -1
        e = float(env[idx].get("energy", 0.0)) if idx >= 0 else 0.0
        target = 0.30 if e > 0.08 else 1.0
        alpha = 0.045 if target < cur else 0.012
        cur += (target - cur) * alpha
        for j in range(i, min(total_samples, i + step)):
            curve[j] = cur
    return curve

def synth_lofi_bgm(total_samples: int, duck_curve):
    chords = [
        (174.61, 220.00, 261.63, 329.63), # Fmaj7
        (164.81, 196.00, 246.94, 293.66), # Em7
        (146.83, 174.61, 220.00, 261.63), # Dm7
        (196.00, 246.94, 293.66, 349.23), # G7sus
    ]
    beat_len = int(SR * 2.4)
    rng = random.Random(1337)
    out = [0.0] * total_samples
    lp = 0.0
    for i in range(total_samples):
        t = i / SR
        chord = chords[(i // beat_len) % len(chords)]
        pos = (i % beat_len) / float(beat_len)
        env = math.sin(min(1.0, pos * 6.0) * math.pi * 0.5) * (1.0 - 0.25 * pos)
        val = sum(math.sin(2.0 * math.pi * f * t + k * 0.4) for k, f in enumerate(chord)) * 0.25
        crackle = (rng.random() - 0.5) * 0.006
        lp += 0.085 * ((val * env * 0.055 + crackle) - lp)
        fade = min(1.0, t / 0.6) * min(1.0, (total_samples - i) / (SR * 0.9))
        out[i] = lp * duck_curve[i] * max(0.0, fade)
    return out

def add_sfx_layers(buf, script_md: str, srt_text: str):
    rng = random.Random(42)
    md_low = script_md.lower()
    if "hujan_jendela" in md_low:
        lp = 0.0
        for i in range(len(buf)):
            lp += 0.14 * (((rng.random() - 0.5) * 0.032) - lp)
            buf[i] += lp
    if "jam_dinding" in md_low:
        for sec in range(1, int(len(buf) / SR)):
            s0 = sec * SR
            for k in range(min(900, len(buf) - s0)):
                env = math.exp(-k / 140.0)
                buf[s0 + k] += math.sin(2.0 * math.pi * 1350.0 * (k / SR)) * env * 0.045

    blocks = [b.strip() for b in re.split(r"\r?\n\s*\r?\n", srt_text.strip()) if b.strip()]
    dir_lines = []
_cur_tag = ""
for _raw in script_md.splitlines():
    _s = _raw.strip()
    if _s.startswith("[POSE:"):
        _cur_tag = _s
    elif _s.startswith('"') and _s.endswith('"') and len(_s) > 2:
        dir_lines.append(_cur_tag)
    for idx, blk in enumerate(blocks):
        lines = blk.splitlines()
        if len(lines) < 2: continue
        m = re.match(r"(\d{2}):(\d{2}):(\d{2})[,.](\d{3})", lines[1])
        if not m: continue
        t0 = int(m[1])*3600 + int(m[2])*60 + int(m[3]) + int(m[4])/1000.0
        s0 = min(len(buf) - 1, int(t0 * SR))
        tag = dir_lines[min(len(dir_lines) - 1, idx)].lower() if dir_lines else ""
        if "punchline_snap" in tag:
            for k in range(min(int(SR * 0.18), len(buf) - s0)):
                p = k / (SR * 0.18)
                freq = 420.0 - 280.0 * p
                buf[s0 + k] += math.sin(2.0 * math.pi * freq * (k / SR)) * math.sin(p * math.pi) * 0.09
        if "komen_melayang" in tag:
            for k in range(min(int(SR * 0.11), len(buf) - s0)):
                p = k / (SR * 0.11)
                freq = 587.33 if p < 0.45 else 880.0
                buf[s0 + k] += math.sin(2.0 * math.pi * freq * (k / SR)) * math.sin(p * math.pi) * 0.08
        if "[chuckle]" in tag or "[exhale]" in tag:
            for k in range(min(int(SR * 0.28), len(buf) - s0)):
                p = k / (SR * 0.28)
                pulse = abs(math.sin(p * math.pi * 3.0)) if "[chuckle]" in tag else math.sin(p * math.pi)
                buf[s0 + k] += (rng.random() - 0.5) * 0.055 * pulse

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--outdir", required=True)
    args = ap.parse_args()
    out = Path(args.outdir)
    vo_wav = out / "vo.wav"
    if not vo_wav.exists(): return
    dur, _ = read_wav_info(vo_wav)
    total_samples = max(1, int(round(dur * SR)))
    duck = build_duck_curve(out / "audio_envelope.json", total_samples)
    mix = synth_lofi_bgm(total_samples, duck)
    md = (out / "script.md").read_text(encoding="utf-8") if (out / "script.md").exists() else ""
    srt = (out / "subtitles.srt").read_text(encoding="utf-8") if (out / "subtitles.srt").exists() else ""
    add_sfx_layers(mix, md, srt)
    bed_path = out / "bgm_sfx_bed.wav"
    with wave.open(str(bed_path), "wb") as wf:
        wf.setnchannels(1); wf.setsampwidth(2); wf.setframerate(SR)
        raw = b"".join(struct.pack("<h", max(-32767, min(32767, int(v * 32767)))) for v in mix)
        wf.writeframes(raw)
    print(f"[OK] Audio designer selesai -> {bed_path} ({dur:.2f}s)")

if __name__ == "__main__":
    main()
