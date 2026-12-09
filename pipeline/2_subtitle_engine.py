import argparse
import json
import os
import re
from faster_whisper import WhisperModel


def clean_display_only(text: str) -> str:
    s = str(text or "").lower()
    s = re.sub(r"[-–—]", " ", s)
    s = re.sub(r"[^a-z0-9\s]", "", s)
    return re.sub(r"\s+", " ", s).strip()


def fmt_srt_ts(sec: float) -> str:
    safe = max(0.0, float(sec))
    total_ms = round(safe * 1000)
    hh = total_ms // 3600000
    mm = (total_ms % 3600000) // 60000
    ss = (total_ms % 60000) // 1000
    ms = total_ms % 1000
    return f"{hh:02d}:{mm:02d}:{ss:02d},{ms:03d}"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--wav", required=True)
    ap.add_argument("--meta", required=True)
    ap.add_argument("--outdir", required=True)
    args = ap.parse_args()

    meta = json.load(open(args.meta, encoding="utf-8"))
    vo_dur = float(meta["voDurationSec"])

    model_size = os.environ.get("WHISPER_MODEL", "small")
    model = WhisperModel(model_size, device="cpu", compute_type="int8")
    segments, _ = model.transcribe(args.wav, language="id", word_timestamps=True, vad_filter=True)

    raw_words = []
    for seg in segments:
        for w in (seg.words or []):
            token = clean_display_only(w.word)
            if not token:
                continue
            st = round(max(0.0, float(w.start)), 3)
            en = round(min(vo_dur, float(w.end)), 3)
            if en <= st:
                en = round(min(vo_dur, st + 0.04), 3)
            if en > st:
                raw_words.append({"word": token, "start": st, "end": en})

    if not raw_words:
        raise RuntimeError("ASR tidak mendeteksi kata pada audio VO.")

    # Kelompokkan kata menjadi layar 3-5 kata menggunakan timestamp ASR asli (immutable)
    cues = []
    chunk = []
    for w in raw_words:
        if chunk:
            gap = w["start"] - chunk[-1]["end"]
            if len(chunk) >= 5 or (len(chunk) >= 3 and gap > 0.35):
                cues.append(chunk)
                chunk = []
        chunk.append(w)
    if chunk:
        cues.append(chunk)

    srt_blocks = []
    words_out = []
    for idx, grp in enumerate(cues, start=1):
        c_start = grp[0]["start"]
        c_end = grp[-1]["end"]
        text_line = " ".join(x["word"] for x in grp)
        srt_blocks.append(f"{idx}\n{fmt_srt_ts(c_start)} --> {fmt_srt_ts(c_end)}\n{text_line}")
        for x in grp:
            words_out.append({"word": x["word"], "start": x["start"], "end": x["end"]})

    with open(os.path.join(args.outdir, "subtitles.srt"), "w", encoding="utf-8") as f:
        f.write("\n\n".join(srt_blocks) + "\n")

    with open(os.path.join(args.outdir, "words.json"), "w", encoding="utf-8") as f:
        json.dump(words_out, f, indent=2, ensure_ascii=False)

    print(f"[OK] ASR selesai: {len(cues)} cues, {len(words_out)} words (timestamp immutable)")


if __name__ == "__main__":
    main()
