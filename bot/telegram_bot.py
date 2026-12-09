import base64
import os
import re
import time
import requests


def load_dotenv(path: str = ".env") -> None:
    if not os.path.isfile(path):
        return
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


load_dotenv()

BOT_TOKEN = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
GH_TOKEN = os.environ.get("GITHUB_TOKEN", "").strip()
GH_REPO = os.environ.get("GITHUB_REPO", "jadikancerita/battery1persen-studio").strip()

if not BOT_TOKEN or not GH_TOKEN:
    raise RuntimeError("Pastikan TELEGRAM_BOT_TOKEN dan GITHUB_TOKEN sudah diatur di environment atau .env")

TG_API = f"[https://api.telegram.org/bot](https://api.telegram.org/bot){BOT_TOKEN}"
GH_API = f"[https://api.github.com/repos/](https://api.github.com/repos/){GH_REPO}"
GH_HEADERS = {
    "Authorization": f"Bearer {GH_TOKEN}",
    "Accept": "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
}


def tg_send(chat_id: int | str, text: str) -> None:
    requests.post(f"{TG_API}/sendMessage", json={"chat_id": chat_id, "text": text}, timeout=20)


def upload_repo_file(repo_path: str, content_str: str, message: str) -> None:
    url = f"{GH_API}/contents/{repo_path}"
    sha = None
    r_get = requests.get(url, headers=GH_HEADERS, timeout=20)
    if r_get.status_code == 200:
        sha = r_get.json().get("sha")
    payload = {
        "message": message,
        "content": base64.b64encode(content_str.encode("utf-8")).decode("ascii"),
        "branch": "main",
    }
    if sha:
        payload["sha"] = sha
    r_put = requests.put(url, headers=GH_HEADERS, json=payload, timeout=30)
    if r_put.status_code not in (200, 201):
        raise RuntimeError(f"Gagal upload {repo_path} ({r_put.status_code}): {r_put.text}")


def trigger_dispatch(payload: dict) -> None:
    r = requests.post(
        f"{GH_API}/dispatches",
        headers=GH_HEADERS,
        json={"event_type": "produce_episode", "client_payload": payload},
        timeout=20,
    )
    if r.status_code != 204:
        raise RuntimeError(f"Gagal repository_dispatch ({r.status_code}): {r.text}")


def handle_message(msg: dict) -> None:
    chat_id = msg["chat"]["id"]
    text = (msg.get("text") or "").strip()
    if not text:
        return

    m_naskah = re.match(r"^/naskah(?:@\w+)?\s+(\d+)\s*([\s\S]+)$", text, re.IGNORECASE)
    if m_naskah:
        ep = m_naskah.group(1).zfill(3)
        script_body = m_naskah.group(2).strip()
        title_m = re.search(r"^#\s*EPISODE\s*\d+\s*[—–-]\s*(.+)$", script_body, re.MULTILINE | re.IGNORECASE)
        topic = title_m.group(1).strip() if title_m else f"Episode {ep}"
        repo_script_path = f"episodes/ep{ep}/input_script.md"

        tg_send(chat_id, f"📥 Naskah Ep. #{ep} diterima. Mengunggah & memicu render v6 di GitHub Actions...")
        upload_repo_file(repo_script_path, script_body + "\n", f"chore(ep{ep}): upload input script via telegram")
        trigger_dispatch({
            "episode_id": ep,
            "topic": topic,
            "script_repo_path": repo_script_path,
            "chat_id": str(chat_id),
        })
        return

    m_prod = re.match(r"^/produksi(?:@\w+)?\s+(\d+)(?:\s+(.+))?$", text, re.IGNORECASE)
    if m_prod:
        ep = m_prod.group(1).zfill(3)
        topic = (m_prod.group(2) or "hujan deras lupa angkat jemuran").strip()
        tg_send(chat_id, f"🎬 Memicu produksi otomatis Ep. #{ep} ({topic})...")
        trigger_dispatch({
            "episode_id": ep,
            "topic": topic,
            "chat_id": str(chat_id),
        })
        return

    if text.startswith("/start") or text.startswith("/help"):
        tg_send(
            chat_id,
            "Perintah tersedia:\n"
            "1. /naskah 015 # EPISODE 015 — JUDUL\\n<isi naskah>\n"
            "2. /produksi 015 <topik episode>"
        )


def main() -> None:
    print("[BOT] Telegram bot aktif mendengarkan /naskah & /produksi...")
    offset = 0
    while True:
        try:
            r = requests.get(f"{TG_API}/getUpdates", params={"offset": offset, "timeout": 30}, timeout=40)
            data = r.json()
            for upd in data.get("result", []):
                offset = upd["update_id"] + 1
                if "message" in upd:
                    handle_message(upd["message"])
        except Exception as exc:
            print(f"[BOT ERR] {exc}")
            time.sleep(3)


if __name__ == "__main__":
    main()
