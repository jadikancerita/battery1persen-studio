import argparse
import json
import os
import requests


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--status", required=True, choices=["started", "success", "failed"])
    ap.add_argument("--episode", required=True)
    ap.add_argument("--outdir", default="")
    ap.add_argument("--chat-id", default="")
    args = ap.parse_args()

    token = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
    chat_id = (args.chat_id or os.environ.get("TELEGRAM_CHAT_ID", "")).strip()
    if not token or not chat_id:
        print("[WARN] TELEGRAM_BOT_TOKEN atau TELEGRAM_CHAT_ID kosong, notifikasi dilewati.")
        return

    base = f"[https://api.telegram.org/bot](https://api.telegram.org/bot){token}"

    if args.status == "started":
        requests.post(
            f"{base}/sendMessage",
            json={"chat_id": chat_id, "text": f"⏳ Produksi Ep. #{args.episode} dimulai di GitHub Actions..."},
            timeout=20,
        )
        return

    if args.status == "failed":
        detail = "Terjadi kegagalan pada pipeline produksi."
        rep_path = os.path.join(args.outdir, "validation_report.json") if args.outdir else ""
        if rep_path and os.path.isfile(rep_path):
            rep = json.load(open(rep_path, encoding="utf-8"))
            if rep.get("errors"):
                detail = "Gate Validasi Gagal:\n• " + "\n• ".join(rep["errors"][:5])
        requests.post(
            f"{base}/sendMessage",
            json={"chat_id": chat_id, "text": f"❌ Produksi Ep. #{args.episode} DIHENTIKAN:\n{detail}"},
            timeout=20,
        )
        return

    mp4_path = os.path.join(args.outdir, f"battery1persen_ep{args.episode}.mp4")
    srt_path = os.path.join(args.outdir, "subtitles.srt")

    if os.path.isfile(mp4_path):
        with open(mp4_path, "rb") as vf:
            requests.post(
                f"{base}/sendVideo",
                data={"chat_id": chat_id, "caption": f"✅ battery1persen Ep. #{args.episode} (Piksel-Identik v6)"},
                files={"video": vf},
                timeout=120,
            )
    if os.path.isfile(srt_path):
        with open(srt_path, "rb") as sf:
            requests.post(
                f"{base}/sendDocument",
                data={"chat_id": chat_id},
                files={"document": sf},
                timeout=60,
            )


if __name__ == "__main__":
    main()
