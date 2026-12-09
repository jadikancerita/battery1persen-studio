import argparse
import glob
import json
import mimetypes
import os
import urllib.request
import uuid


def tg_post_json(token: str, method: str, payload: dict) -> None:
  req = urllib.request.Request(
      f"https://api.telegram.org/bot{token}/{method}",
      data=json.dumps(payload).encode("utf-8"),
      headers={"Content-Type": "application/json"},
      method="POST",
  )
  with urllib.request.urlopen(req, timeout=30) as resp:
    resp.read()


def tg_send_file(
    token: str, chat_id: str, field: str, file_path: str, caption: str = ""
) -> None:
  boundary = f"----Boundary{uuid.uuid4().hex}"
  filename = os.path.basename(file_path)
  mime = mimetypes.guess_type(filename)[0] or "application/octet-stream"
  with open(file_path, "rb") as f:
    file_data = f.read()

  parts = [
      (
          f"--{boundary}\r\nContent-Disposition: form-data;"
          f' name="chat_id"\r\n\r\n{chat_id}\r\n'
      ).encode("utf-8")
  ]
  if caption:
    parts.append(
        (
            f"--{boundary}\r\nContent-Disposition: form-data;"
            f' name="caption"\r\n\r\n{caption}\r\n'
        ).encode("utf-8")
    )
  parts.append(
      (
          f'--{boundary}\r\nContent-Disposition: form-data; name="{field}";'
          f' filename="{filename}"\r\nContent-Type: {mime}\r\n\r\n'
      ).encode("utf-8")
  )
  parts.append(file_data)
  parts.append(f"\r\n--{boundary}--\r\n".encode("utf-8"))

  endpoint = "sendVideo" if field == "video" else "sendDocument"
  req = urllib.request.Request(
      f"https://api.telegram.org/bot{token}/{endpoint}",
      data=b"".join(parts),
      headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
      method="POST",
  )
  with urllib.request.urlopen(req, timeout=120) as resp:
    resp.read()


def main() -> None:
  ap = argparse.ArgumentParser()
  ap.add_argument("--status", required=True)
  ap.add_argument("--episode", required=True)
  ap.add_argument("--outdir", default="")
  ap.add_argument("--chat-id", default="")
  args = ap.parse_args()

  token = (
      os.environ.get("TELEGRAM_BOT_TOKEN") or os.environ.get("TG_TOKEN") or ""
  ).strip()
  chat_id = (
      args.chat_id or os.environ.get("TELEGRAM_CHAT_ID") or ""
  ).strip()
  if not token or not chat_id:
    print(
        "[WARN] TELEGRAM_BOT_TOKEN atau TELEGRAM_CHAT_ID kosong, notifikasi"
        " dilewati."
    )
    return

  ep = str(args.episode).zfill(3)
  try:
    if args.status == "started":
      tg_post_json(
          token,
          "sendMessage",
          {
              "chat_id": chat_id,
              "text": f"⏳ Produksi Ep. #{ep} dimulai di GitHub Actions...",
          },
      )
    elif args.status == "success":
      mp4_candidates = sorted(
          glob.glob(os.path.join(args.outdir, "*.mp4"))
      ) if args.outdir else []
      srt_path = (
          os.path.join(args.outdir, "subtitles.srt") if args.outdir else ""
      )
      if mp4_candidates:
        tg_send_file(
            token,
            chat_id,
            "video",
            mp4_candidates[0],
            f"✅ Ep. #{ep} selesai dirender (Master Base v6).",
        )
      else:
        tg_post_json(
            token,
            "sendMessage",
            {
                "chat_id": chat_id,
                "text": (
                    f"✅ Produksi Ep. #{ep} selesai, tetapi file MP4 tidak"
                    " ditemukan."
                ),
            },
        )
      if srt_path and os.path.isfile(srt_path):
        tg_send_file(token, chat_id, "document", srt_path)
    elif args.status == "failed":
      err_detail = "Pipeline berhenti di salah satu tahap (cek log Actions)."
      err_file = (
          os.path.join(args.outdir, "validation_error.txt")
          if args.outdir
          else ""
      )
      if err_file and os.path.isfile(err_file):
        with open(err_file, encoding="utf-8", errors="replace") as f:
          txt = f.read().strip()
          if txt:
            err_detail = txt[:3500]
      tg_post_json(
          token,
          "sendMessage",
          {
              "chat_id": chat_id,
              "text": f"❌ Gagal Ep. #{ep}: {err_detail}",
          },
      )
  except Exception as exc:
    print(f"[WARN] Gagal mengirim notifikasi Telegram: {exc}")


if __name__ == "__main__":
  main()
