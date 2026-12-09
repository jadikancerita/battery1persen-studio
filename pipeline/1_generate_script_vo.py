import argparse, asyncio, json, os, re, subprocess, sys, traceback, wave
import numpy as np
from scipy import signal
from google import genai
from google.genai import types

SYS_PROMPT = """Penulis naskah animasi vertikal 'battery1persen' (kucing-baterai daya 1%, ngantuk, deadpan) dalam format NARASI SKRIP KODE Google AI Studio Voice Generator.
Format .md wajib:
1. Baris 1: # EPISODE <EP_NUM> — <JUDUL_KAPITAL>
2. Baris 2: VOICE CHARACTER: Deep, warm, natural Indonesian conversational storytelling voice (like Riko). Sound like a grounded friend sharing everyday observations quietly, relaxed, unhurried, and slightly deadpan with subtle inhales, soft sighs, and dry chuckles.
3. Buat 4 segmen (SEGMENT 1 s/d SEGMENT 4). Di tiap segmen sertakan tag arahan performa:
   [EMOTION: ...] [DELIVERY: ...] [PACE: Medium-slow] [PITCH: Deep, grounded] [INTENSITY: Soft]
   Sertakan mikro-ekspresi natural seperti [INHALE: Deep, tired], [CHUCKLE: Soft, dry], [EXHALE: Soft], dan [PAUSE: Short].
4. Tepat di atas setiap baris dialog "...", tulis tag visual:
   [POSE: nama_pose] [SHOT: nama_shot] [PROP: nama_prop] [BG: warm_cream|warm_gold|lavender_night|soft_mint|peach_afternoon|sage_morning]
5. Total dialog 55-75 kata Bahasa Indonesia natural. Keluarkan HANYA Markdown mentah."""

def get_dur(wav):
    return round(float(subprocess.check_output(["ffprobe","-v","error","-show_entries","format=duration","-of","default=noprint_wrappers=1:nokey=1",wav], text=True).strip()), 4)

def build_env(wav, fps=30):
    with wave.open(wav, "rb") as wf:
        sr, ch, sw, raw = wf.getframerate(), wf.getnchannels(), wf.getsampwidth(), wf.readframes(wf.getnframes())
    arr = np.frombuffer(raw, dtype=np.int16 if sw == 2 else np.int32).astype(np.float64) / (32768.0 if sw == 2 else 2147483648.0)
    if ch > 1: arr = arr.reshape(-1, ch).mean(axis=1)
    low = signal.sosfilt(signal.butter(2, [250, 900], btype="bandpass", fs=sr, output="sos"), arr)
    high = signal.sosfilt(signal.butter(2, [900, 3200], btype="bandpass", fs=sr, output="sos"), arr)
    hop = max(1, int(round(sr / fps)))
    env = []
    for i in range(int(np.ceil(len(arr) / hop))):
        s, e = i * hop, min(len(arr), (i + 1) * hop)
        if e <= s: env.append({"open": 0.0, "shape": "closed"}); continue
        lm, hm = float(np.sqrt(np.mean(low[s:e] ** 2))), float(np.sqrt(np.mean(high[s:e] ** 2)))
        en = lm * 0.65 + hm * 0.35
        if en < 0.012: env.append({"open": 0.0, "shape": "closed"})
        elif en > 0.055 and lm >= hm * 1.05: env.append({"open": round(min(1.0, en * 8.5), 3), "shape": "wideAO"})
        else: env.append({"open": round(min(1.0, en * 7.5), 3), "shape": "midEI"})
    return env

def discover_models(client, kind="text"):
    found = []
    try:
        for m in client.models.list():
            name = (getattr(m, "name", "") or "").removeprefix("models/")
            low = name.lower()
            if kind == "tts" and "tts" in low and "embedding" not in low: found.append(name)
            elif kind == "text" and "gemini" in low and "flash" in low and "tts" not in low and "image" not in low: found.append(name)
    except Exception: pass
    return found

def generate_text_with_fallback(client, models, contents, config):
    cands, idx, disc, last = list(dict.fromkeys([m for m in models if m])), 0, False, None
    while idx < len(cands):
        m = cands[idx]; idx += 1
        try:
            res = client.models.generate_content(model=m, contents=contents, config=config)
            print(f"[OK] Text model: {m}"); return res
        except Exception as e:
            last = e
            if "404" in str(e) or "NOT_FOUND" in str(e):
                if not disc:
                    disc = True
                    for d in discover_models(client, "text"):
                        if d not in cands: cands.append(d)
                continue
            raise
    raise RuntimeError(f"Text model gagal: {last}")

def build_tts_script(md):
    lines = []
    for raw in md.splitlines():
        l = raw.strip()
        if not l or l.startswith("#"): continue
        l = re.sub(r"\[(POSE|SHOT|PROP|BG):[^\]]+\]", "", l, flags=re.I).strip()
        if l: lines.append(l)
    return "\n".join(lines)

def save_pcm(pcm, wav, outdir):
    if pcm[:4] == b"RIFF": open(wav, "wb").write(pcm)
    else:
        raw_p = os.path.join(outdir, "raw.pcm")
        open(raw_p, "wb").write(pcm)
        subprocess.run(["ffmpeg","-y","-f","s16le","-ar","24000","-ac","1","-i",raw_p,"-ar","48000","-ac","1",wav], check=True)
        os.remove(raw_p)

def synth_gemini_riko(client, models, tts_script, wav, outdir):
    cands = list(dict.fromkeys([m for m in models if m] + discover_models(client, "tts")))
    voices = [os.environ.get("GEMINI_TTS_VOICE", "Achird"), "Puck", "Charon"]
    for model in cands:
        for vname in voices:
            for use_cfg in (True, False):
                try:
                    prompt = tts_script if use_cfg else f"Perankan narasi skrip kode berikut dengan suara pria hangat bercerita natural seperti Riko:\n\n{tts_script}"
                    cfg = types.GenerateContentConfig(
                        response_modalities=["AUDIO"],
                        speech_config=types.SpeechConfig(voice_config=types.VoiceConfig(prebuilt_voice_config=types.PrebuiltVoiceConfig(voice_name=vname)))
                    ) if use_cfg else types.GenerateContentConfig(response_modalities=["AUDIO"])
                    tr = client.models.generate_content(model=model, contents=prompt, config=cfg)
                    pcm = next((p.inline_data.data for c in (tr.candidates or []) for p in (c.content.parts or []) if getattr(p, "inline_data", None) and p.inline_data.data), None)
                    if not pcm: continue
                    save_pcm(pcm, wav, outdir)
                    print(f"[OK] Gemini TTS Riko aktif: {model} (voice={vname}, cfg={use_cfg})")
                    return f"gemini-tts:{model}:{vname}"
                except Exception as e:
                    msg = str(e)
                    if "404" in msg or "NOT_FOUND" in msg: break
                    if use_cfg and ("speechConfig" in msg or "INVALID_ARGUMENT" in msg): continue
                    break
            else: continue
            break
    return None

def synth_edge_backup(spoken, wav, outdir):
    mp3 = os.path.join(outdir, "edge.mp3")
    async def _run():
        import edge_tts
        await edge_tts.Communicate(spoken, "id-ID-ArdiNeural", rate="-6%", pitch="-4Hz").save(mp3)
    asyncio.run(_run())
    subprocess.run(["ffmpeg","-y","-i",mp3,"-ar","48000","-ac","1",wav], check=True)
    if os.path.exists(mp3): os.remove(mp3)
    return "edge-tts:id-ID-ArdiNeural"

def auto_expand_assets(client, models, md, reg_path):
    if not os.path.exists(reg_path): return []
    reg = json.load(open(reg_path, encoding="utf-8"))
    mp = [x for x in set(m.lower() for m in re.findall(r"\[POSE:\s*([a-z0-9_]+)\]", md, re.I)) if x not in reg.get("poses", {})]
    ms = [x for x in set(m.lower() for m in re.findall(r"\[SHOT:\s*([a-z0-9_]+)\]", md, re.I)) if x not in reg.get("shots", {})]
    mpr = [x for x in set(m.lower() for m in re.findall(r"\[PROP:\s*([a-z0-9_]+)\]", md, re.I)) if x not in reg.get("props", {})]
    if not (mp or ms or mpr): return []
    prompt = f'JSON aset vektor 2D kanvas 540x960 untuk poses={mp}, shots={ms}, props={mpr}. Format: {{"poses":{{"n":{{"yOffset":0,"tilt":0.05,"slouchH":12,"sitBlend":0,"sprawlBlend":0,"lidDrop":0.74,"pupilR":4.4,"eyeLookX":0,"eyeLookY":2.0,"earDroop":0.25,"smile":0.35}}}},"shots":{{"n":{{"zoom":1.15,"anchor":"head","panX":0,"panY":10,"tiltAmp":0.01,"dolly":0.03}}}},"props":{{"n":[{{"type":"rect","anchor":"ground","x":60,"y":-30,"w":30,"h":30,"r":6,"fill":"#fffdf6","width":3.0}}]}}}}'
    gen = json.loads(generate_text_with_fallback(client, models, prompt, types.GenerateContentConfig(response_mime_type="application/json", temperature=0.4)).text)
    added = []
    for sec, pref, typ in (("poses","POSE",dict),("shots","SHOT",dict),("props","PROP",list)):
        for k, v in gen.get(sec, {}).items():
            if k not in reg[sec] and isinstance(v, typ): reg[sec][k] = v; added.append(f"{pref}:{k}")
    if added: json.dump(reg, open(reg_path, "w", encoding="utf-8"), indent=2, ensure_ascii=False)
    return added

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--episode", required=True); ap.add_argument("--topic", default="keseharian kucing 1%")
    ap.add_argument("--script-file", default=""); ap.add_argument("--vo-file", default="")
    ap.add_argument("--registry", default="master-base/assets_library.json"); ap.add_argument("--outdir", required=True)
    args = ap.parse_args(); os.makedirs(args.outdir, exist_ok=True)
    try:
        client = genai.Client(api_key=os.environ["GEMINI_API_KEY"])
        t_models = [os.environ.get("GEMINI_TEXT_MODEL","gemini-3.5-flash-lite"), "gemini-3.5-flash-lite", "gemini-3-flash-preview", "gemini-2.5-flash-lite"]
        v_models = [os.environ.get("GEMINI_TTS_MODEL","gemini-2.5-flash-preview-tts"), "gemini-2.5-flash-preview-tts", "gemini-2.5-pro-preview-tts"]
        if args.script_file and os.path.exists(args.script_file): md = open(args.script_file, encoding="utf-8").read().strip()
        else:
            r = generate_text_with_fallback(client, t_models, f"Buat Episode {args.episode} topik: {args.topic}", types.GenerateContentConfig(system_instruction=SYS_PROMPT, temperature=0.7))
            md = re.sub(r"^```[a-zA-Z]*\n|\n```$", "", r.text.strip()).strip()
        open(os.path.join(args.outdir, "script.md"), "w", encoding="utf-8").write(md + "\n")
        tm = re.search(r"^#\s*EPISODE\s+\S+\s*[—–-]\s*(.+)$", md, re.M | re.I)
        ep_title = tm.group(1).strip() if tm else args.topic.upper()
        added = auto_expand_assets(client, t_models, md, args.registry)
        wav = os.path.join(args.outdir, "vo.wav")
        if args.vo_file and os.path.exists(args.vo_file):
            subprocess.run(["ffmpeg","-y","-i",args.vo_file,"-ar","48000","-ac","1",wav], check=True); tts_used = "local-file"
        else:
            spoken = "\n\n".join(q.strip() for q in re.findall(r'"([^"]+)"', md) if q.strip())
            if not spoken: raise RuntimeError("Dialog tanda kutip kosong pada script.md")
            tts_used = synth_gemini_riko(client, v_models, build_tts_script(md), wav, args.outdir) or synth_edge_backup(spoken, wav, args.outdir)
        dur = get_dur(wav)
        json.dump({"episodeNum":args.episode,"episodeTitle":ep_title,"voDurationSec":dur,"fps":30,"ttsEngine":tts_used,"addedAssets":added}, open(os.path.join(args.outdir,"meta.json"),"w",encoding="utf-8"), indent=2, ensure_ascii=False)
        json.dump(build_env(wav, 30), open(os.path.join(args.outdir,"audio_envelope.json"),"w"))
    except Exception as exc:
        open(os.path.join(args.outdir,"validation_error.txt"),"w",encoding="utf-8").write(f"[Tahap 1] {type(exc).__name__}: {exc}\n")
        traceback.print_exc(file=sys.stderr); sys.exit(1)

if __name__ == "__main__": main()
