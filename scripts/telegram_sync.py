import os, re, json, subprocess, urllib.request
from pathlib import Path

TG = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
ALLOWED_CID = os.environ.get("TELEGRAM_CHAT_ID", "").strip()
OUT_FILE = os.environ.get("GITHUB_OUTPUT", "")

def tg_call(method, payload=None):
    data = json.dumps(payload).encode("utf-8") if payload else None
    req = urllib.request.Request(f"https://api.telegram.org/bot{TG}/{method}", data=data,
        headers={"Content-Type": "application/json"} if data else {})
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read().decode("utf-8"))

def save_state_files(files_dict, msg):
    subprocess.run(["git", "fetch", "origin", "state"], check=True)
    if not Path("/tmp/state-tree").exists():
        subprocess.run(["git", "worktree", "add", "/tmp/state-tree", "origin/state"], check=True)
    for rel, raw in files_dict.items():
        p = Path("/tmp/state-tree") / rel
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_bytes(raw)
    subprocess.run(["git", "-C", "/tmp/state-tree", "config", "user.name", "battery1persen-bot"], check=True)
    subprocess.run(["git", "-C", "/tmp/state-tree", "config", "user.email", "bot@users.noreply.github.com"], check=True)
    subprocess.run(["git", "-C", "/tmp/state-tree", "add", "."], check=True)
    if subprocess.run(["git", "-C", "/tmp/state-tree", "diff", "--cached", "--quiet"]).returncode != 0:
        subprocess.run(["git", "-C", "/tmp/state-tree", "commit", "-m", msg], check=True)
        subprocess.run(["git", "-C", "/tmp/state-tree", "push", "origin", "HEAD:state"], check=True)

def set_out(ok=False, ep="", topic=""):
    if OUT_FILE:
        with open(OUT_FILE, "a", encoding="utf-8") as f:
            f.write(f"should_produce={'true' if ok else 'false'}\nepisode_id={ep}\ntopic={topic}\n")

def main():
    if not TG:
        return set_out(False)
    tg_call("deleteWebhook", {"drop_pending_updates": False})
    subprocess.run(["git", "fetch", "origin", "state"], check=True)
    subprocess.run(["git", "worktree", "add", "/tmp/state-tree", "origin/state"], check=True)
    off_file = Path("/tmp/state-tree/episodes/.tg_offset")
    offset = int(off_file.read_text().strip()) if off_file.exists() else 0

    updates = tg_call("getUpdates", {"offset": offset, "timeout": 3}).get("result", [])
    if not updates:
        return set_out(False)

    staged, target_ep, target_topic, should_run = {}, "", "", False
    for upd in updates:
        offset = upd["update_id"] + 1
        msg = upd.get("message") or {}
        cid = str(msg.get("chat", {}).get("id", ""))
        if not cid or (ALLOWED_CID and cid != ALLOWED_CID):
            continue
        txt = (msg.get("text") or "").strip()
        cap = (msg.get("caption") or "").strip()

        if re.match(r"^/status\b", txt, re.I):
            tg_call("sendMessage", {"chat_id": cid, "text": "✅ GitHub Bot aktif (tanpa Cloudflare)."})
        elif m := re.match(r"^/produksi\s+(\d+)\s*\|\s*topik:\s*(.+)$", txt, re.I):
            target_ep, target_topic, should_run = m.group(1).zfill(3), m.group(2).strip(), True
            tg_call("sendMessage", {"chat_id": cid, "text": f"🚀 Ep. #{target_ep} diterima GitHub Bot."})
        elif m := re.match(r"^/naskah\s+(\d+)\s*\n([\s\S]+)$", txt, re.I):
            target_ep, target_topic, should_run = m.group(1).zfill(3), "", True
            staged[f"episodes/ep{target_ep}/input_script.md"] = m.group(2).strip().encode("utf-8")
            tg_call("sendMessage", {"chat_id": cid, "text": f"📝 Naskah Ep. #{target_ep} diterima GitHub Bot."})
        elif (doc := msg.get("document")) and (m := re.match(r"^/naskah\s+(\d+)", cap, re.I)):
            target_ep, target_topic, should_run = m.group(1).zfill(3), "", True
            fp = tg_call("getFile", {"file_id": doc["file_id"]})["result"]["file_path"]
            staged[f"episodes/ep{target_ep}/input_script.md"] = urllib.request.urlopen(f"https://api.telegram.org/file/bot{TG}/{fp}").read()
            tg_call("sendMessage", {"chat_id": cid, "text": f"📄 File .md Ep. #{target_ep} diterima GitHub Bot."})
        elif (aud := msg.get("audio") or msg.get("voice") or msg.get("document")) and (m := re.match(r"^/vo\s+(\d+)", cap, re.I)):
            target_ep, target_topic, should_run = m.group(1).zfill(3), "", True
            fp = tg_call("getFile", {"file_id": aud["file_id"]})["result"]["file_path"]
            staged[f"episodes/ep{target_ep}/input_vo.bin"] = urllib.request.urlopen(f"https://api.telegram.org/file/bot{TG}/{fp}").read()
            tg_call("sendMessage", {"chat_id": cid, "text": f"🎙️ Audio VO Ep. #{target_ep} diterima GitHub Bot."})

    staged["episodes/.tg_offset"] = str(offset).encode("utf-8")
    save_state_files(staged, "chore(state): sync telegram inbox via github bot")
    set_out(should_run, target_ep, target_topic)

if __name__ == "__main__":
    main()
