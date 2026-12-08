import argparse, json, os, re, subprocess, wave
import numpy as np
from scipy import signal
from google import genai
from google.genai import types

SYS_PROMPT = """Penulis naskah animasi vertikal 'battery1persen' (kucing-baterai daya 1%, ngantuk, deadpan).
Format .md wajib:
1. Baris 1: # EPISODE <EP_NUM> — <JUDUL_KAPITAL>
2. Sertakan VOICE CHARACTER lalu 4 segmen (SEGMENT 1 s/d 4).
3. Di atas setiap dialog "...", tulis tag: [POSE: nama_pose] [SHOT: nama_shot] [PROP: nama_prop] [BG: warm_cream|warm_gold|lavender_night|soft_mint|peach_afternoon|sage_morning]
   Jika butuh pose/shot/prop baru yang belum ada, buat nama snake_case deskriptif (misal: payung_bocor).
4. Total dialog 55-75 kata. Keluarkan HANYA Markdown mentah."""

def get_dur(wav):
    out = subprocess.check_output(["ffprobe","-v","error","-show_entries","format=duration","-of","default=noprint_wrappers=1:nokey=1",wav], text=True)
    return round(float(out.strip()), 4)

def build_env(wav, fps=30):
    with wave.open(wav, "rb") as wf:
        sr, ch, sw, raw = wf.getframerate(), wf.getnchannels(), wf.getsampwidth(), wf.readframes(wf.getnframes())
    arr = np.frombuffer(raw, dtype=np.int16 if sw==2 else np.int32).astype(np.float64) / (32768.0 if sw==2 else 2147483648.0)
    if ch > 1: arr = arr.reshape(-1, ch).mean(axis=1)
    low = signal.sosfilt(signal.butter(2, [250, 900], btype="bandpass", fs=sr, output="sos"), arr)
    high = signal.sosfilt(signal.butter(2, [900, 3200], btype="bandpass", fs=sr, output="sos"), arr)
    hop = max(1, int(round(sr / fps)))
    env = []
    for i in range(int(np.ceil(len(arr) / hop))):
        s, e = i*hop, min(len(arr), (i+1)*hop)
        if e <= s: env.append({"open": 0.0, "shape": "closed"}); continue
        lm, hm = float(np.sqrt(np.mean(low[s:e]**2))), float(np.sqrt(np.mean(high[s:e]**2)))
        en = lm*0.65 + hm*0.35
        if en < 0.012: env.append({"open": 0.0, "shape": "closed"})
        elif en > 0.055 and lm >= hm*1.05: env.append({"open": round(min(1.0, en*8.5), 3), "shape": "wideAO"})
        else: env.append({"open": round(min(1.0, en*7.5), 3), "shape": "midEI"})
    return env

def auto_expand_assets(client, model, md, reg_path):
    if not os.path.exists(reg_path): return []
    reg = json.load(open(reg_path, encoding="utf-8"))
    mp = [x for x in set(m.lower() for m in re.findall(r"\[POSE:\s*([a-z0-9_]+)\]", md, re.I)) if x not in reg["poses"]]
    ms = [x for x in set(m.lower() for m in re.findall(r"\[SHOT:\s*([a-z0-9_]+)\]", md, re.I)) if x not in reg["shots"]]
    mpr = [x for x in set(m.lower() for m in re.findall(r"\[PROP:\s*([a-z0-9_]+)\]", md, re.I)) if x not in reg["props"]]
    if not (mp or ms or mpr): return []
    prompt = f"""Buat definisi JSON aset vektor 2D kanvas 540x960 (area karakter y:340..708) untuk:
poses={mp}, shots={ms}, props={mpr}.
Format JSON: {{"poses":{{"nama":{{"yOffset":0,"tilt":0.05,"slouchH":12,"sitBlend":0,"sprawlBlend":0,"lidDrop":0.72,"pupilR":4.4,"eyeLookX":0,"eyeLookY":2.0,"earDroop":0.25,"smile":0.35}}}},"shots":{{"nama":{{"zoom":1.15,"anchor":"head","panX":0,"panY":10,"tiltAmp":0.01,"dolly":0.03}}}},"props":{{"nama":[{{"type":"rect","anchor":"ground","x":60,"y":-30,"w":30,"h":30,"r":6,"fill":"#fffdf6","width":3.0}}]}}}}
Anchor valid: stage, ground, body, head."""
    res = client.models.generate_content(model=model, contents=prompt, config=types.GenerateContentConfig(response_mime_type="application/json", temperature=0.4))
    gen = json.loads(res.text)
    added = []
    for k, v in gen.get("poses", {}).items():
        if k not in reg["poses"] and isinstance(v, dict): reg["poses"][k] = v; added.append(f"POSE:{k}")
    for k, v in gen.get("shots", {}).items():
        if k not in reg["shots"] and isinstance(v, dict): reg["shots"][k] = v; added.append(f"SHOT:{k}")
    for k, v in gen.get("props", {}).items():
        if k not in reg["props"] and isinstance(v, list): reg["props"][k] = v; added.append(f"PROP:{k}")
    if added:
        json.dump(reg, open(reg_path, "w", encoding="utf-8"), indent=2, ensure_ascii=False)
    return added

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--episode", required=True)
    ap.add_argument("--topic", default="keseharian kucing 1%")
    ap.add_argument("--script-file", default="")
    ap.add_argument("--vo-file", default="")
    ap.add_argument("--registry", default="master-base/assets_library.json")
    ap.add_argument("--outdir", required=True)
    args = ap.parse_args()

    os.makedirs(args.outdir, exist_ok=True)
    client = genai.Client(api_key=os.environ["GEMINI_API_KEY"])
    t_model = os.environ.get("GEMINI_TEXT_MODEL", "gemini-2.5-flash")
    v_model = os.environ.get("GEMINI_TTS_MODEL", "gemini-2.5-flash-preview-tts")

    if args.script_file and os.path.exists(args.script_file):
        md = open(args.script_file, encoding="utf-8").read().strip()
    else:
        r = client.models.generate_content(model=t_model, contents=f"Buat Episode {args.episode} topik: {args.topic}", config=types.GenerateContentConfig(system_instruction=SYS_PROMPT, temperature=0.7))
        md = re.sub(r"^```[a-zA-Z]*\n|\n```$", "", r.text.strip()).strip()
    open(os.path.join(args.outdir, "script.md"), "w", encoding="utf-8").write(md + "\n")

    added = auto_expand_assets(client, t_model, md, args.registry)
    wav = os.path.join(args.outdir, "vo.wav")
    if args.vo_file and os.path.exists(args.vo_file):
        subprocess.run(["ffmpeg","-y","-i",args.vo_file,"-ar","48000","-ac","1",wav], check=True)
    else:
        spoken = "\n\n".join(q.strip() for q in re.findall(r'"([^"]+)"', md) if q.strip())
        tr = client.models.generate_content(
            model=v_model,
            contents="Bacakan narasi Bahasa Indonesia ini dengan suara pria dalam, datar (deadpan), mengantuk tapi hangat:\n\n" + spoken,
            config=types.GenerateContentConfig(response_modalities=["AUDIO"], speech_config=types.SpeechConfig(voice_config=types.VoiceConfig(prebuilt_voice_config=types.PrebuiltVoiceConfig(voice_name="Charon"))))
        )
        pcm = tr.candidates[0].content.parts[0].inline_data.data
        if pcm[:4] == b"RIFF": open(wav, "wb").write(pcm)
        else:
            raw_p = os.path.join(args.outdir, "raw.pcm")
            open(raw_p, "wb").write(pcm)
            subprocess.run(["ffmpeg","-y","-f","s16le","-ar","24000","-ac","1","-i",raw_p,"-ar","48000","-ac","1",wav], check=True)
            os.remove(raw_p)

    dur = get_dur(wav)
    json.dump({"episodeNum": args.episode, "voDurationSec": dur, "fps": 30, "addedAssets": added}, open(os.path.join(args.outdir, "meta.json"), "w", encoding="utf-8"), indent=2)
    json.dump(build_env(wav, 30), open(os.path.join(args.outdir, "audio_envelope.json"), "w"))

if __name__ == "__main__": main()
