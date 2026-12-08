import argparse, json, os, requests
ap = argparse.ArgumentParser()
ap.add_argument("--status", required=True); ap.add_argument("--episode", required=True); ap.add_argument("--outdir", default=""); ap.add_argument("--chat-id", default=os.environ.get("TELEGRAM_CHAT_ID",""))
args = ap.parse_args()
tok = os.environ.get("TELEGRAM_BOT_TOKEN","")
if not tok or not args.chat_id: exit(0)
base = f"https://api.telegram.org/bot{tok}"
if args.status == "started":
    requests.post(f"{base}/sendMessage", json={"chat_id": args.chat_id, "text": f"⏳ Produksi Ep. #{args.episode} dimulai di GitHub Actions..."})
elif args.status == "failed":
    err = open(os.path.join(args.outdir, "validation_error.txt")).read() if os.path.exists(os.path.join(args.outdir, "validation_error.txt")) else "Pipeline error"
    requests.post(f"{base}/sendMessage", json={"chat_id": args.chat_id, "text": f"❌ Gagal Ep. #{args.episode}:\n{err}"})
elif args.status == "success":
    meta = json.load(open(os.path.join(args.outdir, "meta.json")))
    note = f"\n✨ Aset baru tersimpan: {', '.join(meta['addedAssets'])}" if meta.get("addedAssets") else ""
    with open(os.path.join(args.outdir, f"battery1persen_{args.episode}.mp4"), "rb") as vf:
        requests.post(f"{base}/sendVideo", data={"chat_id": args.chat_id, "caption": f"✅ Ep. #{args.episode} HD Ready{note}"}, files={"video": vf}, timeout=120)
    with open(os.path.join(args.outdir, "subtitles.srt"), "rb") as sf:
        requests.post(f"{base}/sendDocument", data={"chat_id": args.chat_id, "caption": f"📄 SRT Ep. #{args.episode}"}, files={"document": sf}, timeout=60)
