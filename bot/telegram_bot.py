import base64
import os
import re
import time
import requests


def load_env_file(path: str) -> None:
    if not os.path.isfile(path):
        return
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#"):
                continue
            if line.startswith("export "):
                line = line[7:].strip()
            if "=" not in line:
                continue
            k, v = line.split("=", 1)
            os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


load_env_file(os.path.expanduser("~/.env_bot"))
load_env_file(".env")

BOT_TOKEN = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
GH_TOKEN = (
    os.environ.get("GITHUB_TOKEN")
    or os.environ.get("GITHUB_PAT")
    or os.environ.get("GH_TOKEN")
    or ""
).strip()
GH_REPO = os.environ.get("GITHUB_REPO", "jadikancerita/battery1persen-studio").strip()
ALLOWED_CHAT_IDS = {
    x.strip()
    for x in (os.environ.get("ALLOWED_CHAT_IDS") or os.environ.get("TELEGRAM_CHAT_ID") or "").split(",")
    if x.strip()
}

if not BOT_TOKEN or not GH_TOKEN:
    raise RuntimeError("Pastikan TELEGRAM_BOT_TOKEN dan GITHUB_PAT/GITHUB_TOKEN sudah diatur.")

TG_API = f"https://api.telegram.org/bot{BOT_TOKEN}"
TG_FILE_API = f"https://api.telegram.org/file/bot{BOT_TOKEN}"
GH_API = f"https://api.github.com/repos/{GH_REPO}"
GH_HEADERS = {
    "Authorization": f"Bearer {GH_TOKEN}",
    "Accept": "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
}


def req_retry(method: str, url: str, retries: int = 3, **kwargs) -> requests.Response:
    last_exc = None
    for attempt in range(retries):
        try:
            return requests.request(method, url, **kwargs)
        except Exception as exc:
            last_exc = exc
            time.sleep(1.5 * (attempt + 1))
    raise RuntimeError(f"Request gagal setelah {retries}x percobaan: {last_exc}")


def tg_send(chat_id: int | str, text: str) -> None:
    req_retry("POST", f"{TG_API}/sendMessage", json={"chat_id": chat_id, "text": text}, timeout=20)


def download_tg_file(file_id: str) -> bytes:
    r_info = req_retry("GET", f"{TG_API}/getFile", params={"file_id": file_id}, timeout=20).json()
    file_path = r_info["result"]["file_path"]
    r_bin = req_retry("GET", f"{TG_FILE_API}/{file_path}", timeout=60)
    r_bin.raise_for_status()
    return r_bin.content


def repo_file_exists(repo_path: str) -> bool:
    r = req_retry("GET", f"{GH_API}/contents/{repo_path}", headers=GH_HEADERS, timeout=20)
    return r.status_code == 200


def upload_repo_bytes(repo_path: str, raw_bytes: bytes, message: str) -> None:
    url = f"{GH_API}/contents/{repo_path}"
    sha = None
    r_get = req_retry("GET", url, headers=GH_HEADERS, timeout=20)
    if r_get.status_code == 200:
        sha = r_get.json().get("sha")
    payload = {
        "message": message,
        "content": base64.b64encode(raw_bytes).decode("ascii"),
        "branch": "main",
    }
    if sha:
        payload["sha"] = sha
    r_put = req_retry("PUT", url, headers=GH_HEADERS, json=payload, timeout=45)
    if r_put.status_code not in (200, 201):
        raise RuntimeError(f"Gagal upload {repo_path} ({r_put.status_code}): {r_put.text}")


def trigger_dispatch(payload: dict) -> None:
    r = req_retry(
        "POST",
        f"{GH_API}/dispatches",
        headers=GH_HEADERS,
        json={"event_type": "produce_episode", "client_payload": payload},
        timeout=20,
    )
    if r.status_code != 204:
        raise RuntimeError(f"Gagal repository_dispatch ({r.status_code}): {r.text}")


def get_pipeline_status_text() -> str:
    r = req_retry(
        "GET",
        f"{GH_API}/actions/workflows/produce-episode.yml/runs",
        headers=GH_HEADERS,
        params={"per_page": 3},
        timeout=20,
    ).json()
    runs = r.get("workflow_runs", [])
    if not runs:
        return "Belum ada riwayat produksi di GitHub Actions."

    lines = ["📊 Status Produksi Terakhir:"]
    for idx, run in enumerate(runs):
        st = run.get("status")
        conc = run.get("conclusion") or "berjalan"
        icon = "🔄" if st != "completed" else ("✅" if conc == "success" else "❌")
        step_info = ""
        if idx == 0 and st != "completed":
            jobs_r = req_retry("GET", run["jobs_url"], headers=GH_HEADERS, timeout=20).json()
            for job in jobs_r.get("jobs", []):
                active = [s["name"] for s in job.get("steps", []) if s.get("status") == "in_progress"]
                if active:
                    step_info = f" → Step: {active[0]}"
        lines.append(f"{icon} Run #{run['run_number']} ({run['event']}): {st} / {conc}{step_info}")
    return "\n".join(lines)


def handle_message(msg: dict) -> None:
    chat_id = str(msg["chat"]["id"])
    if ALLOWED_CHAT_IDS and chat_id not in ALLOWED_CHAT_IDS:
        tg_send(chat_id, "⛔ Akses ditolak: Chat ID tidak terdaftar.")
        return

    text = (msg.get("text") or msg.get("caption") or "").strip()

    if text.startswith("/status"):
        tg_send(chat_id, get_pipeline_status_text())
        return

    # 1. Upload file dokumen .md dengan caption /naskah 016
    doc = msg.get("document")
    if doc and text:
        m_doc = re.match(r"^/naskah(?:@\w+)?\s+(\d+)", text, re.IGNORECASE)
        if m_doc:
            ep = m_doc.group(1).zfill(3)
            raw_md = download_tg_file(doc["file_id"]).decode("utf-8", errors="replace").strip()
            title_m = re.search(r"^#\s*EPISODE\s*\d+\s*[—–-]\s*(.+)$", raw_md, re.MULTILINE | re.IGNORECASE)
            topic = title_m.group(1).strip() if title_m else f"Episode {ep}"
            repo_script_path = f"episodes/ep{ep}/input_script.md"

            tg_send(chat_id, f"📄 File .md Ep. #{ep} diterima. Mengunggah & memicu render v6...")
            upload_repo_bytes(repo_script_path, (raw_md + "\n").encode("utf-8"), f"chore(ep{ep}): upload .md via telegram")
            trigger_dispatch({
                "episode_id": ep,
                "topic": topic,
                "script_repo_path": repo_script_path,
                "chat_id": chat_id,
            })
            return

    # 2. Upload file audio / voice note dengan caption /vo 016
    audio_obj = msg.get("audio") or msg.get("voice")
    if audio_obj and text:
        m_vo = re.match(r"^/vo(?:@\w+)?\s+(\d+)", text, re.IGNORECASE)
        if m_vo:
            ep = m_vo.group(1).zfill(3)
            fname = audio_obj.get("file_name") or ("voice.ogg" if msg.get("voice") else "vo.wav")
            ext = os.path.splitext(fname)[1].lower() or ".wav"
            repo_vo_path = f"episodes/ep{ep}/input_vo{ext}"
            repo_script_path = f"episodes/ep{ep}/input_script.md"

            tg_send(chat_id, f"🎙️ Audio VO Ep. #{ep} diterima. Mengunggah & memicu sinkronisasi ASR + render v6...")
            vo_bytes = download_tg_file(audio_obj["file_id"])
            upload_repo_bytes(repo_vo_path, vo_bytes, f"chore(ep{ep}): upload custom vo via telegram")
            payload = {
                "episode_id": ep,
                "topic": f"Episode {ep}",
                "vo_repo_path": repo_vo_path,
                "chat_id": chat_id,
            }
            if repo_file_exists(repo_script_path):
                payload["script_repo_path"] = repo_script_path
            trigger_dispatch(payload)
            return

    # 3. Teks naskah langsung: /naskah 015 <isi naskah>
    m_naskah = re.match(r"^/naskah(?:@\w+)?\s+(\d+)\s*([\s\S]+)$", text, re.IGNORECASE)
    if m_naskah:
        ep = m_naskah.group(1).zfill(3)
        script_body = m_naskah.group(2).strip()
        title_m = re.search(r"^#\s*EPISODE\s*\d+\s*[—–-]\s*(.+)$", script_body, re.MULTILINE | re.IGNORECASE)
        topic = title_m.group(1).strip() if title_m else f"Episode {ep}"
        repo_script_path = f"episodes/ep{ep}/input_script.md"

        tg_send(chat_id, f"📥 Naskah Ep. #{ep} diterima. Mengunggah & memicu render v6 di GitHub Actions...")
        upload_repo_bytes(repo_script_path, (script_body + "\n").encode("utf-8"), f"chore(ep{ep}): upload input script via telegram")
        trigger_dispatch({
            "episode_id": ep,
            "topic": topic,
            "script_repo_path": repo_script_path,
            "chat_id": chat_id,
        })
        return

    # 4. Topik otomatis: /produksi 015 <topik>
    m_prod = re.match(r"^/produksi(?:@\w+)?\s+(\d+)(?:\s+(.+))?$", text, re.IGNORECASE)
    if m_prod:
        ep = m_prod.group(1).zfill(3)
        topic = (m_prod.group(2) or "hujan deras lupa angkat jemuran").strip()
        tg_send(chat_id, f"🎬 Memicu produksi otomatis Ep. #{ep} ({topic})...")
        trigger_dispatch({
            "episode_id": ep,
            "topic": topic,
            "chat_id": chat_id,
        })
        return

    if text.startswith("/start") or text.startswith("/help"):
        tg_send(
            chat_id,
            "Perintah tersedia (v2):\n"
            "1. /naskah 015 # EPISODE 015 — JUDUL\\n<isi naskah>\n"
            "2. Lampirkan file .md dengan caption /naskah 015\n"
            "3. Lampirkan audio/voice dengan caption /vo 015\n"
            "4. /produksi 015 <topik otomatis>\n"
            "5. /status — cek progres render aktif di GitHub Actions"
        )


def main() -> None:
    print("[BOT] Telegram bot v2 aktif (whitelist + /status + .md + /vo)...", flush=True)
    offset = 0
    while True:
        try:
            r = requests.get(f"{TG_API}/getUpdates", params={"offset": offset, "timeout": 30}, timeout=40)
            data = r.json()
            for upd in data.get("result", []):
                offset = upd["update_id"] + 1
                if "message" in upd:
                    try:
                        handle_message(upd["message"])
                    except Exception as msg_exc:
                        cid = upd["message"]["chat"]["id"]
                        tg_send(cid, f"❌ Error bot: {msg_exc}")
                        print(f"[MSG ERR] {msg_exc}", flush=True)
        except Exception as exc:
            print(f"[POLL ERR] {exc}", flush=True)
            time.sleep(3)


if __name__ == "__main__":
    main()
