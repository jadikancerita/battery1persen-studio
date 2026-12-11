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
    token: str,
    chat_id: str,
    field: str,
    file_path: str,
    caption: str = "",
    reply_markup: dict | None = None,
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
            f' name="caption"\r\n\r\n{caption[:1020]}\r\n'
        ).encode("utf-8")
    )
  if reply_markup:
    parts.append(
        (
            f"--{boundary}\r\nContent-Disposition: form-data;"
            f' name="reply_markup"\r\n\r\n{json.dumps(reply_markup)}\r\n'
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


def build_preview_summary(outdir: str, ep: str) -> str:
  title, dur, words_preview = "", 0.0, ""
  meta_p = os.path.join(outdir, "meta.json")
  words_p = os.path.join(outdir, "words.json")
  if os.path.isfile(meta_p):
    m = json.load(open(meta_p, encoding="utf-8"))
    title = m.get("episodeTitle", "")
    dur = float(m.get("voDurationSec", 0))
  if os.path.isfile(words_p):
    ws = json.load(open(words_p, encoding="utf-8"))
    words_preview = " ".join(w.get("word", "") for w in ws)[:420]
  return (
      f"👀 Ep. #{ep} · Preview Siap"
      + (f" — {title}" if title else "")
      + f"\n⏱ Durasi: {dur}s | Subtitle: clean_srt\n"
      + (f"🗣️ Transkrip VO: \"{words_preview}\"\n\n" if words_preview else "\n")
      + "Pilih tindakan di bawah:"
  )


def main() -> None:
  ap = argparse.ArgumentParser()
  ap.add_argument("--status", required=True)
  ap.add_argument("--episode", required=True)
  ap.add_argument("--outdir", default="")
  ap.add_argument("--chat-id", default="")
  ap.add_argument("--mode", default="full")
  args = ap.parse_args()

  token = (
      os.environ.get("TELEGRAM_BOT_TOKEN") or os.environ.get("TG_TOKEN") or ""
  ).strip()
  chat_id = (args.chat_id or os.environ.get("TELEGRAM_CHAT_ID") or "").strip()
  if not token or not chat_id:
    return

  ep = str(args.episode).zfill(3)
  run_id = os.environ.get("GITHUB_RUN_ID", "").strip()
  main_menu = {
      "inline_keyboard": [[
          {"text": "📋 Cek Episode", "callback_data": "cek_episode"},
          {"text": "📊 Status Actions", "callback_data": "status"},
      ]]
  }
  try:
    if args.status == "started":
      mode_lbl = "Preview" if args.mode == "preview" else "Render Full"
      tg_post_json(
          token,
          "sendMessage",
          {"chat_id": chat_id, "text": f"⏳ Ep. #{ep} · {mode_lbl} — Dimulai..."},
      )
    elif args.status == "preview":
      prev_mp4 = os.path.join(args.outdir, f"preview_ep{ep}.mp4")
      if not os.path.isfile(prev_mp4):
        cands = sorted(glob.glob(os.path.join(args.outdir, "*.mp4")))
        prev_mp4 = cands[0] if cands else ""
      kb = {
          "inline_keyboard": [
              [{"text": "✅ Setuju · Render Full", "callback_data": f"approve:{ep}"}],
              [
                  {"text": "✏️ Revisi", "callback_data": f"revise:{ep}"},
                  {"text": "❌ Tolak · Stop", "callback_data": f"reject:{ep}"},
              ],
          ]
      }
      if prev_mp4:
        tg_send_file(
            token,
            chat_id,
            "video",
            prev_mp4,
            build_preview_summary(args.outdir, ep),
            kb,
        )
    elif args.status == "success":
      full_mp4 = os.path.join(args.outdir, f"battery1persen_ep{ep}.mp4")
      if not os.path.isfile(full_mp4):
        cands = sorted(glob.glob(os.path.join(args.outdir, "*.mp4")))
        full_mp4 = cands[0] if cands else ""
      if full_mp4:
        tg_send_file(
            token,
            chat_id,
            "video",
            full_mp4,
            f"✅ Ep. #{ep} · Render Full — Selesai (1080x1920 30fps · clean_srt).",
            main_menu,
        )
    elif args.status == "failed":
      mode_lbl = "Preview" if args.mode == "preview" else "Render Full"
      err_detail = "Pipeline berhenti pada tahap 3. Jalankan Pipeline (1-5)."
      err_file = os.path.join(args.outdir, "validation_error.txt") if args.outdir else ""
      if err_file and os.path.isfile(err_file):
        txt = open(err_file, encoding="utf-8", errors="replace").read().strip()
        if txt:
          err_detail = txt[:3200]
      fail_kb = {
          "inline_keyboard": [
              [{"text": "🔍 Detail Log Error", "callback_data": f"errlog:{run_id}:{ep}"}] if run_id else [],
              [
                  {"text": "📋 Cek Episode", "callback_data": "cek_episode"},
                  {"text": "📊 Status Actions", "callback_data": "status"},
              ],
          ]
      }
      fail_kb["inline_keyboard"] = [r for r in fail_kb["inline_keyboard"] if r]
      tg_post_json(
          token,
          "sendMessage",
          {
              "chat_id": chat_id,
              "text": f"❌ Ep. #{ep} · {mode_lbl} — Gagal\n{err_detail}",
              "reply_markup": fail_kb,
          },
      )
  except Exception as exc:
    print(f"[WARN] Gagal mengirim notifikasi Telegram: {exc}")


if __name__ == "__main__":
  main()
