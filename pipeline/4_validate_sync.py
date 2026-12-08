import argparse, os, re, subprocess, sys
def dur(p): return float(subprocess.check_output(["ffprobe","-v","error","-show_entries","format=duration","-of","default=noprint_wrappers=1:nokey=1",p], text=True).strip())
def ts(s): h, m, r = s.split(":"); sec, ms = r.split(","); return int(h)*3600 + int(m)*60 + int(sec) + int(ms)/1000.0

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--outdir", required=True); args = ap.parse_args()
    vd, ad = dur(os.path.join(args.outdir, "visual_raw.mp4")), dur(os.path.join(args.outdir, "vo.wav"))
    errs = []
    if abs(vd - ad) > 0.034: errs.append(f"Durasi beda: video={vd:.3f}s vs vo={ad:.3f}s")
    blocks = re.split(r"\n\s*\n", open(os.path.join(args.outdir, "subtitles.srt"), encoding="utf-8").read().strip())
    prev = 0.0
    for b in blocks:
        ls = [x.strip() for x in b.splitlines() if x.strip()]
        if len(ls) < 3: continue
        m = re.match(r"^(\d{2}:\d{2}:\d{2},\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2},\d{3})$", ls[1])
        s, e = ts(m.group(1)), ts(m.group(2))
        if s + 0.001 < prev or e <= s: errs.append(f"Timestamp SRT invalid: {ls[1]}")
        if re.search(r"[A-Z.,?!:;]", " ".join(ls[2:])): errs.append(f"Teks bukan huruf kecil polos: {ls[2]}")
        prev = e
    if prev > ad + 0.02: errs.append("SRT melebihi durasi VO")
    if errs:
        open(os.path.join(args.outdir, "validation_error.txt"), "w").write("\n".join(errs))
        print("\n".join(errs), file=sys.stderr); sys.exit(1)
    print(f"[PASS] Sync Verified: {ad:.3f}s")

if __name__ == "__main__": main()
