import base64
import os
import re
import time
import requests


def load_env_file(path: str) -> None:
    if not os.path.isfile(path):
        return
    with open(path, encoding="utf-8") as fh:
        for raw in fh:
            line = raw.strip()
            if not line or line.startswith("#"):
                continue
            if line.startswith("export "):
                line = line[7:].strip()
            if "=" not in line:
                continue
            k, v = line.split("=", 1)
            k = k.strip()
            v = v.strip().strip('"').strip("'")
            if k and k not in os.environ:
                os.environ[k] = v


load_env_file(os.path.expanduser("~/.env_bot"))

TELEGRAM_TOKEN = (os.environ.get("TELEGRAM_BOT_TOKEN") or "").strip()
ALLOWED_CHAT_ID = (os.environ.get("TELEGRAM_CHAT_ID") or "").strip()
GITHUB_REPO = (os.environ.get("GITHUB_REPO") or "jadikancerita/battery1persen-studio").strip()
GITHUB_REF = (os.environ.get("GITHUB_REF") or "main").strip()
GITHUB_TOKEN = (os.environ.get("GITHUB_PAT") or os.environ.get("GH_TOKEN") or "").strip()

TG_BASE = f"https://api.telegram.org/bot{TELEGRAM_TOKEN}"
GH_BASE = f"https://api.github.com/repos/{GITHUB_REPO}"


def gh_headers() -> dict:
    h = {
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
    }
    if GITHUB_TOKEN:
        h["Authorization"] = f"Bearer {GITHUB_TOKEN}"
    return h


def tg_send(chat_id: int | str, text: str) -> None:
    if not TELEGRAM_TOKEN:
        return
    try:
        requests.post(
            f"{TG_BASE}/sendMessage",
            json={"chat_id": chat_id, "text": text[:4000]},
            timeout=20,
        )
    except Exception as exc:
        print(f"[WARN] Gagal kirim pesan Telegram: {exc}")


def save_script_to_repo(ep_id: str, script_text: str) -> tuple[bool, str]:
    clean_ep = re.sub(r"[^A-Za-z0-9_-]", "", ep_id)
    repo_path = f"episodes/ep{clean_ep}/script.md"
    url = f"{GH_BASE}/contents/{repo_path}"
    headers = gh_headers()
    sha = None
    try:
        get_resp = requests.get(url, headers=headers, params={"ref": GITHUB_REF}, timeout=20)
        if get_resp.status_code == 200:
            sha = get_resp.json().get("sha")
    except Exception as exc:
        return False, f"Gagal cek file naskah di GitHub: {exc}"

    payload = {
        "message": f"chore(ep{clean_ep}): update script.md from telegram",
        "content": base64.b64encode((script_text.strip() + "\n").encode("utf-8")).decode("ascii"),
        "branch": GITHUB_REF,
    }
    if sha:
        payload["sha"] = sha

    put_resp = requests.put(url, headers=headers, json=payload, timeout=25)
    if put_resp.status_code in (200, 201):
        return True, repo_path
    return False, f"Gagal simpan `{repo_path}` ke GitHub (HTTP {put_resp.status_code}): {put_resp.text[:200]}"


def trigger_produce_workflow(
    episode_id: str,
    topic: str,
    chat_id: int | str,
    script_repo_path: str = "",
) -> tuple[bool, str]:
    if not GITHUB_TOKEN:
        return False, "GITHUB_PAT atau GH_TOKEN belum diatur di environment / ~/.env_bot."
    url = f"{GH_BASE}/dispatches"
    payload = {
        "event_type": "produce_episode",
        "client_payload": {
            "episode_id": str(episode_id).strip(),
            "topic": str(topic).strip(),
            "chat_id": str(chat_id),
            "script_repo_path": script_repo_path,
        },
    }
    resp = requests.post(url, headers=gh_headers(), json=payload, timeout=20)
    if resp.status_code in (200, 201, 204):
        return True, f"Workflow dipicu otomatis untuk Ep. #{episode_id} (topik: {topic})."
    return False, f"Gagal memicu GitHub Actions (HTTP {resp.status_code}): {resp.text[:220]}"


def get_latest_runs(limit: int = 3) -> str:
    if not GITHUB_TOKEN:
        return "GITHUB_PAT / GH_TOKEN belum diatur."
    resp = requests.get(
        f"{GH_BASE}/actions/runs",
        headers=gh_headers(),
        params={"per_page": limit},
        timeout=20,
    )
    if resp.status_code != 200:
        return f"Gagal ambil status run (HTTP {resp.status_code}): {resp.text[:180]}"
    runs = resp.json().get("workflow_runs") or []
    if not runs:
        return "Belum ada workflow run di repositori."
    lines = []
    for r in runs:
        lines.append(
            f"• Run #{r.get('run_number')} | status={r.get('status')} | hasil={r.get('conclusion') or '-'} | {r.get('name')}"
        )
    return "\n".join(lines)


def parse_command(text: str) -> dict | None:
    stripped = (text or "").strip()
    if not stripped:
        return None

    if re.match(r"^/status(?:@\w+)?\s*$", stripped, re.IGNORECASE):
        return {"cmd": "status"}

    # Format: /produksi 014 | topik: hujan deras
    m_prod = re.match(r"^/produksi(?:@\w+)?\s+(\S+)(?:\s+([\s\S]+))?$", stripped, re.IGNORECASE)
    if m_prod:
        ep_id = m_prod.group(1).strip()
        tail = (m_prod.group(2) or "").strip()
        topik_m = re.search(r"topik\s*:\s*(.+)", tail, re.IGNORECASE)
        clean_tail = re.sub(r"^\|\s*", "", tail).strip()
        topic = (
            topik_m.group(1).strip()
            if topik_m
            else (clean_tail if clean_tail else f"episode {ep_id}")
        )
        return {"cmd": "produce", "episode_id": ep_id, "topic": topic[:140], "script_text": ""}

    # Format: /naskah 014\n<isi naskah multi-baris> atau /naskah 014 | topik: ...
    m_naskah = re.match(r"^/naskah(?:@\w+)?\s+(\S+)(?:\s+([\s\S]+))?$", stripped, re.IGNORECASE)
    if m_naskah:
        ep_id = m_naskah.group(1).strip()
        body = (m_naskah.group(2) or "").strip()
        topik_m = re.search(r"(?:^|\n)\s*(?:\|\s*)?topik\s*:\s*(.+)", body, re.IGNORECASE)
        judul_m = re.search(r"^#\s*EPISODE\s+\S+\s*[—–-]\s*(.+)$", body, re.MULTILINE | re.IGNORECASE)
        if topik_m:
            topic = topik_m.group(1).strip()
        elif judul_m:
            topic = judul_m.group(1).strip()
        elif body:
            topic = body.splitlines()[0].strip()
        else:
            topic = f"episode {ep_id}"
        has_script = bool(re.search(r"(SEGMENT\s+\d|\"[^\"]+\"|\[POSE:)", body, re.IGNORECASE))
        return {
            "cmd": "produce",
            "episode_id": ep_id,
            "topic": topic[:140],
            "script_text": body if has_script else "",
        }

    return None


def handle_message(msg: dict) -> None:
    chat = msg.get("chat") or {}
    chat_id = chat.get("id")
    if chat_id is None:
        return
    if ALLOWED_CHAT_ID and str(chat_id) != str(ALLOWED_CHAT_ID):
        return

    text = msg.get("text") or ""
    parsed = parse_command(text)
    if not parsed:
        return

    if parsed["cmd"] == "status":
        tg_send(chat_id, get_latest_runs(3))
        return

    ep_id = parsed["episode_id"]
    topic = parsed["topic"]
    script_text = parsed["script_text"]
    script_repo_path = ""

    if script_text:
        tg_send(chat_id, f"📝 Menyimpan naskah Ep. #{ep_id} ke GitHub...")
        ok_save, save_info = save_script_to_repo(ep_id, script_text)
        if not ok_save:
            tg_send(chat_id, f"❌ {save_info}")
            return
        script_repo_path = save_info

    ok, info = trigger_produce_workflow(
        episode_id=ep_id,
        topic=topic,
        chat_id=chat_id,
        script_repo_path=script_repo_path,
    )
    tg_send(chat_id, f"✅ {info}" if ok else f"❌ {info}")


def run_polling() -> None:
    if not TELEGRAM_TOKEN:
        raise RuntimeError("TELEGRAM_BOT_TOKEN belum diatur di environment atau ~/.env_bot.")
    print(f"[BOT] Aktif memantau Telegram untuk repo {GITHUB_REPO} ({GITHUB_REF})...")
    offset = 0
    while True:
        try:
            resp = requests.get(
                f"{TG_BASE}/getUpdates",
                params={"offset": offset, "timeout": 25},
                timeout=35,
            )
            if resp.status_code != 200:
                print(f"[WARN] Telegram getUpdates HTTP {resp.status_code}: {resp.text[:160]}")
                time.sleep(4)
                continue
            data = resp.json()
            for upd in data.get("result") or []:
                offset = int(upd["update_id"]) + 1
                msg = upd.get("message") or upd.get("edited_message")
                if msg:
                    handle_message(msg)
        except KeyboardInterrupt:
            print("\n[BOT] Dihentikan.")
            break
        except Exception as exc:
            print(f"[WARN] Loop polling error: {exc}")
            time.sleep(4)


if __name__ == "__main__":
    run_polling()
