import base64, os, re, time, requests

TG = os.environ["TELEGRAM_BOT_TOKEN"]
GH = os.environ["GITHUB_PAT"]
REPO = os.environ["GITHUB_REPO"]
HDR = {"Authorization": f"Bearer {GH}", "Accept": "application/vnd.github+json"}

def put_gh(path, raw_bytes, msg):
    url = f"https://api.github.com/repos/{REPO}/contents/{path}"
    r0 = requests.get(url, headers=HDR, timeout=20)
    body = {"message": msg, "content": base64.b64encode(raw_bytes).decode("ascii")}
    if r0.status_code == 200: body["sha"] = r0.json()["sha"]
    requests.put(url, headers=HDR, json=body, timeout=30).raise_for_status()

def dispatch(ep, cid, topic="", md_path="", vo_path=""):
    requests.post(f"https://api.github.com/repos/{REPO}/dispatches", headers=HDR, json={
        "event_type": "produce_episode",
        "client_payload": {"episode_id": ep, "topic": topic, "script_repo_path": md_path, "vo_repo_path": vo_path, "chat_id": str(cid)}
    }, timeout=30).raise_for_status()

def dl_tg(fid):
    fp = requests.get(f"https://api.telegram.org/bot{TG}/getFile", params={"file_id": fid}, timeout=20).json()["result"]["file_path"]
    return requests.get(f"https://api.telegram.org/file/bot{TG}/{fp}", timeout=60).content

offset = 0
print("Bot aktif! Kirim /produksi, /naskah, atau audio dengan caption /vo <nomor_ep>")
while True:
    try:
        res = requests.get(f"https://api.telegram.org/bot{TG}/getUpdates", params={"timeout": 30, "offset": offset}, timeout=35).json()
        for u in res.get("result", []):
            offset = u["update_id"] + 1
            m = u.get("message", {}); cid = m.get("chat", {}).get("id")
            if not cid: continue
            txt, cap, doc = (m.get("text") or "").strip(), (m.get("caption") or "").strip(), m.get("document")

            if (p := re.match(r"^/produksi\s+(\d+)\s*\|\s*topik:\s*(.+)$", txt, re.I)):
                ep = p.group(1).zfill(3)
                dispatch(ep, cid, topic=p.group(2).strip())
                requests.post(f"https://api.telegram.org/bot{TG}/sendMessage", json={"chat_id": cid, "text": f"🚀 Memulai Ep. #{ep}"})
            elif (p := re.match(r"^/naskah\s+(\d+)\s*\n([\s\S]+)$", txt, re.I)):
                ep = p.group(1).zfill(3); path = f"episodes/ep{ep}/script_input.md"
                put_gh(path, p.group(2).strip().encode(), f"inbox(ep{ep}): script")
                dispatch(ep, cid, md_path=path)
                requests.post(f"https://api.telegram.org/bot{TG}/sendMessage", json={"chat_id": cid, "text": f"📝 Naskah Ep. #{ep} masuk antrean!"})
            elif doc and (p := re.match(r"^/naskah\s+(\d+)", cap, re.I)):
                ep = p.group(1).zfill(3); path = f"episodes/ep{ep}/script_input.md"
                put_gh(path, dl_tg(doc["file_id"]), f"inbox(ep{ep}): md file")
                dispatch(ep, cid, md_path=path)
                requests.post(f"https://api.telegram.org/bot{TG}/sendMessage", json={"chat_id": cid, "text": f"📄 File .md Ep. #{ep} masuk antrean!"})
            elif (aud := m.get("audio") or m.get("voice") or doc) and (p := re.match(r"^/vo\s+(\d+)", cap, re.I)):
                ep = p.group(1).zfill(3); vpath = f"episodes/ep{ep}/vo_input.bin"
                put_gh(vpath, dl_tg(aud["file_id"]), f"inbox(ep{ep}): vo file")
                dispatch(ep, cid, md_path=f"episodes/ep{ep}/script_input.md", vo_path=vpath)
                requests.post(f"https://api.telegram.org/bot{TG}/sendMessage", json={"chat_id": cid, "text": f"🎙️ VO Ep. #{ep} diterima, mulai render!"})
    except Exception as e:
        print("Err:", e); time.sleep(3)
