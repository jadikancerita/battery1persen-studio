import argparse
import json
import os
import re
import sys


def parse_srt_ts(ts: str) -> float:
    m = re.match(r"^(\d{1,2}):(\d{2}):(\d{2})[,.](\d{3})$", ts.strip())
    if not m:
        return float("nan")
    hh, mm, ss, ms = map(int, m.groups())
    return round(hh * 3600 + mm * 60 + ss + ms / 1000.0, 3)


def parse_srt(srt_text: str) -> list[dict]:
    blocks = re.split(r"\n\s*\n", srt_text.replace("\r\n", "\n").strip())
    cues = []
    for i, blk in enumerate(blocks):
        lines = [l.strip() for l in blk.split("\n") if l.strip()]
        if len(lines) < 2:
            continue
        t_idx = 1 if re.match(r"^\d+$", lines[0]) else 0
        idx_num = int(lines[0]) if t_idx == 1 else (i + 1)
        if t_idx >= len(lines):
            continue
        tm = re.match(r"(\d{1,2}:\d{2}:\d{2}[,.]\d{3})\s*-->\s*(\d{1,2}:\d{2}:\d{2}[,.]\d{3})", lines[t_idx])
        if not tm:
            continue
        cues.append({
            "index": idx_num,
            "start": parse_srt_ts(tm.group(1)),
            "end": parse_srt_ts(tm.group(2)),
            "text": " ".join(lines[t_idx + 1 :]),
        })
    return cues


def validate_sync_integrity(vo_duration_sec: float, cues: list[dict], words: list[dict], fps: int = 30) -> list[str]:
    errors: list[str] = []
    total_frames = round(vo_duration_sec * fps)

    if not (vo_duration_sec > 0):
        errors.append(f"voDurationSec tidak valid ({vo_duration_sec}s).")

    if total_frames <= 0 or total_frames != round(vo_duration_sec * fps):
        errors.append(f"totalFrames ({total_frames}) != Math.round(voDurationSec * {fps}).")

    if not cues:
        errors.append("subtitles.srt kosong atau format timestamp rusak.")

    for i, c in enumerate(cues):
        if c["start"] < 0:
            errors.append(f"SRT #{c['index']}: start ({c['start']}s) < 0.")
        if c["end"] <= c["start"]:
            errors.append(f"SRT #{c['index']}: end ({c['end']}s) <= start ({c['start']}s).")
        if i > 0 and c["start"] < cues[i - 1]["end"] - 0.001:
            errors.append(f"SRT #{c['index']}: overlap dengan SRT #{cues[i - 1]['index']}.")
        if vo_duration_sec > 0 and c["end"] > vo_duration_sec + 0.05:
            errors.append(f"SRT #{c['index']}: end ({c['end']}s) > voDurationSec + 0.05 ({vo_duration_sec + 0.05:.3f}s).")

    for w_idx, w in enumerate(words):
        ws, we = float(w["start"]), float(w["end"])
        if we < ws:
            errors.append(f"words.json[{w_idx}] ('{w['word']}'): end ({we}s) < start ({ws}s).")
            continue
        inside = any(ws >= c["start"] - 0.02 and we <= c["end"] + 0.02 for c in cues)
        if not inside:
            errors.append(f"words.json[{w_idx}] ('{w['word']}' {ws}s..{we}s) di luar rentang cue SRT induknya.")

    return errors


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--outdir", required=True)
    args = ap.parse_args()

    meta = json.load(open(os.path.join(args.outdir, "meta.json"), encoding="utf-8"))
    srt_text = open(os.path.join(args.outdir, "subtitles.srt"), encoding="utf-8").read()
    words = json.load(open(os.path.join(args.outdir, "words.json"), encoding="utf-8"))

    vo_dur = float(meta["voDurationSec"])
    fps = int(meta.get("fps", 30))
    cues = parse_srt(srt_text)
    errors = validate_sync_integrity(vo_dur, cues, words, fps=fps)

    report = {
        "valid": len(errors) == 0,
        "voDurationSec": vo_dur,
        "fps": fps,
        "totalFrames": round(vo_dur * fps),
        "cueCount": len(cues),
        "wordCount": len(words),
        "errors": errors,
    }
    with open(os.path.join(args.outdir, "validation_report.json"), "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2, ensure_ascii=False)

    if errors:
        print("[FATAL] GATE VALIDASI GAGAL:", file=sys.stderr)
        for e in errors:
            print("  -", e, file=sys.stderr)
        sys.exit(1)

    print(f"[PASS] Gate Validasi Lulus 1:1 ({report['totalFrames']} frames @ {fps}fps)")


if __name__ == "__main__":
    main()
