import argparse, json, os, re
from faster_whisper import WhisperModel

def clean_txt(s): return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9\s]", "", re.sub(r"[-–—]", " ", s.lower()))).strip()
def fmt_ts(sec):
    ms = max(0, int(round(sec * 1000)))
    return f"{ms//3600000:02d}:{(ms%3600000)//60000:02d}:{(ms%60000)//1000:02d},{ms%1000:03d}"

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--wav", required=True); ap.add_argument("--meta", required=True); ap.add_argument("--outdir", required=True)
    args = ap.parse_args()
    dur = float(json.load(open(args.meta))["voDurationSec"])
    segs, _ = WhisperModel("small", device="cpu", compute_type="int8").transcribe(args.wav, language="id", word_timestamps=True, vad_filter=True)
    words = []
    for seg in segs:
        for w in (seg.words or []):
            cw = clean_txt(w.word)
            if not cw: continue
            ws, we = max(0.0, round(float(w.start), 3)), min(dur, round(float(w.end), 3))
            if we <= ws: we = min(dur, round(ws + 0.06, 3))
            words.append({"word": cw, "start": ws, "end": we})
    for i in range(len(words)-1):
        if words[i]["end"] > words[i+1]["start"]: words[i]["end"] = words[i+1]["start"]
    cues, buf = [], []
    for i, w in enumerate(words):
        buf.append(w)
        gap = (words[i+1]["start"] - w["end"]) if i+1 < len(words) else 99.0
        if i == len(words)-1 or (gap >= 0.28 and len(buf) >= 2) or (len(buf) >= 4 and len(words)-(i+1) >= 2) or len(buf) >= 5:
            cues.append({"index": len(cues)+1, "start": buf[0]["start"], "end": buf[-1]["end"], "text": clean_txt(" ".join(x["word"] for x in buf))})
            buf = []
    srt = [f"{c['index']}\n{fmt_ts(c['start'])} --> {fmt_ts(c['end'])}\n{c['text']}\n" for c in cues]
    open(os.path.join(args.outdir, "subtitles.srt"), "w", encoding="utf-8").write("\n".join(srt))
    json.dump(words, open(os.path.join(args.outdir, "words.json"), "w", encoding="utf-8"), indent=2)

if __name__ == "__main__": main()
