import os, re, json, subprocess, urllib.request
from pathlib import Path

TOKEN = os.environ["GITHUB_TOKEN"]
REPO = os.environ["GITHUB_REPOSITORY"]
EVENT = json.loads(Path(os.environ["GITHUB_EVENT_PATH"]).read_text(encoding="utf-8"))
OUT_FILE = os.environ.get("GITHUB_OUTPUT", "")

def gh_api(path, data=None, method=None):
    url = path if path.startswith("http") else f"https://api.github.com/repos/{REPO}{path}"
    headers = {"Authorization": f"Bearer {TOKEN}", "Accept": "application/vnd.github+json", "User-Agent": "gh-studio-bot"}
    body = json.dumps(data).encode("utf-8") if data is not None else None
    req = urllib.request.Request(url, data=body, method=method or ("POST" if body else "GET"), headers=headers)
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read().decode("utf-8"))

def save_to_state(rel_path, content_bytes, msg):
    subprocess.run(["git", "fetch", "origin", "state"], check=True)
    if not Path("/tmp/state-tree").exists():
        subprocess.run(["git", "worktree", "add", "/tmp/state-tree", "origin/state"], check=True)
    target = Path("/tmp/state-tree") / rel_path
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(content_bytes)
    subprocess.run(["git", "-C", "/tmp/state-tree", "config", "user.name", "battery1persen-bot"], check=True)
    subprocess.run(["git", "-C", "/tmp/state-tree", "config", "user.email", "bot@users.noreply.github.com"], check=True)
    subprocess.run(["git", "-C", "/tmp/state-tree", "add", "."], check=True)
    diff = subprocess.run(["git", "-C", "/tmp/state-tree", "diff", "--cached", "--quiet"])
    if diff.returncode != 0:
        subprocess.run(["git", "-C", "/tmp/state-tree", "commit", "-m", msg], check=True)
        subprocess.run(["git", "-C", "/tmp/state-tree", "push", "origin", "HEAD:state"], check=True)

def download_attachment(url):
    req = urllib.request.Request(url, headers={"Authorization": f"Bearer {TOKEN}", "User-Agent": "gh-studio-bot"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read()

def set_output(should_produce=False, ep="", topic=""):
    if OUT_FILE:
        with open(OUT_FILE, "a", encoding="utf-8") as f:
            f.write(f"should_produce={'true' if should_produce else 'false'}\n")
            f.write(f"episode_id={ep}\n")
            f.write(f"topic={topic}\n")

def main():
    item = EVENT.get("comment") or EVENT.get("issue") or {}
    issue = EVENT.get("issue") or {}
    if item.get("user", {}).get("type") == "Bot":
        return set_output(False)
    if item.get("author_association") not in {"OWNER", "COLLABORATOR", "MEMBER"}:
        return set_output(False)

    issue_num = issue.get("number")
    body = (item.get("body") or "").strip()
    reply = lambda txt: gh_api(f"/issues/{issue_num}/comments", {"body": txt}) if issue_num else None

    if re.match(r"^/status\b", body, re.I):
        runs = gh_api("/actions/runs?per_page=5").get("workflow_runs", [])
        lines = ["### Status 5 Run Terakhir"] + [f"- **{r['name']}** (#{r['run_number']}): `{r['conclusion'] or r['status']}`" for r in runs]
        reply("\n".join(lines))
        return set_output(False)

    m_prod = re.search(r"(?:^|\r?\n)\s*/produksi(?:@\w+)?\s+(\d+)(?:\s*\|\s*topik:\s*([^\r\n]+))?", body, re.M | re.I)
    if m_prod:
        ep = m_prod.group(1).zfill(3)
        raw_top = (m_prod.group(2) or "").strip()
        if not raw_top:
            lines = [l.strip() for l in body.splitlines()[1:] if l.strip() and not l.strip().startswith("http")]
            raw_top = lines[0][:120] if lines else f"Episode {ep}"
        topic = raw_top
        reply(f"🚀 **Ep. #{ep}** diproses oleh GitHub Bot (`{topic}`). Video MP4 akan dikirim ke Telegram setelah selesai.")
        return set_output(True, ep, topic)

    att_urls = re.findall(r"https://github\.com/[^\s\)\"']+", body)

    m_nas = re.match(r"^/naskah\s+(\d+)(?:\s*\n([\s\S]+))?$", body, re.I)
    if m_nas:
        ep = m_nas.group(1).zfill(3)
        raw = download_attachment(att_urls[0]) if att_urls else (m_nas.group(2) or "").strip().encode("utf-8")
        if not raw:
            reply("❌ Sertakan isi naskah di bawah `/naskah 018` atau lampirkan file `.md`.")
            return set_output(False)
        save_to_state(f"episodes/ep{ep}/input_script.md", raw, f"state(ep{ep}): script via github issue")
        reply(f"📝 Naskah **Ep. #{ep}** tersimpan di `state`. Memulai produksi & kirim hasil ke Telegram...")
        return set_output(True, ep, "")

    m_vo = re.match(r"^/vo\s+(\d+)", body, re.I)
    if m_vo and att_urls:
        ep = m_vo.group(1).zfill(3)
        save_to_state(f"episodes/ep{ep}/input_vo.bin", download_attachment(att_urls[0]), f"state(ep{ep}): vo via github issue")
        reply(f"🎙️ Audio VO **Ep. #{ep}** tersimpan di `state`. Memulai sinkronisasi & render ke Telegram...")
        return set_output(True, ep, "")

    set_output(False)

if __name__ == "__main__":
    main()
