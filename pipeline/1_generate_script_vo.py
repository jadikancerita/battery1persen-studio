import argparse, asyncio, json, os, re, subprocess, sys, traceback, wave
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
    out = subprocess.check_output(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", wav],
        text=True
    )
    return round(float(out.strip()), 4)

def build_env(wav, fps=30):
    with wave.open(wav, "rb") as wf:
        sr, ch, sw, raw = wf.getframerate(), wf.getnchannels(), wf.getsampwidth(), wf.readframes(wf.getnframes())
    arr = np.frombuffer(raw, dtype=np.int16 if sw == 2 else np.int32).astype(np.float64) / (32768.0 if sw == 2 else 2147483648.0)
    if ch > 1:
        arr = arr.reshape(-1, ch).mean(axis=1)
    low = signal.sosfilt(signal.butter(2, [250, 900], btype="bandpass", fs=sr, output="sos"), arr)
    high = signal.sosfilt(signal.butter(2, [900, 3200], btype="bandpass", fs=sr, output="sos"), arr)
    hop = max(1, int(round(sr / fps)))
    env = []
    for i in range(int(np.ceil(len(arr) / hop))):
        s, e = i * hop, min(len(arr), (i + 1) * hop)
        if e <= s:
            env.append({"open": 0.0, "shape": "closed"})
            continue
        lm, hm = float(np.sqrt(np.mean(low[s:e] ** 2))), float(np.sqrt(np.mean(high[s:e] ** 2)))
        en = lm * 0.65 + hm * 0.35
        if en < 0.012:
            env.append({"open": 0.0, "shape": "closed"})
        elif en > 0.055 and lm >= hm * 1.05:
            env.append({"open": round(min(1.0, en * 8.5), 3), "shape": "wideAO"})
        else:
            env.append({"open": round(min(1.0, en * 7.5), 3), "shape": "midEI"})
    return env

def discover_models(client, kind="text"):
    found = []
    try:
        for m in client.models.list():
            name = (getattr(m, "name", "") or "").removeprefix("models/")
            if not name:
                continue
            low = name.lower()
            if kind == "tts" and "tts" in low and "embedding" not in low:
                found.append(name)
            elif kind == "text" and "gemini" in low and "flash" in low and "tts" not in low and "image" not in low:
                found.append(name)
    except Exception:
        pass
    return found

def generate_text_with_fallback(client, preferred_models, contents, config):
    tried = []
    candidates = list(dict.fromkeys([m for m in preferred_models if m]))
    last_err = None
    idx = 0
    discovered = False
    while idx < len(candidates):
        model = candidates[idx]
        idx += 1
        tried.append(model)
        try:
            res = client.models.generate_content(model=model, contents=contents, config=config)
            print(f"[OK] Model text aktif: {model}")
            return res, model
        except Exception as e:
            last_err = e
            msg = str(e)
            if "404" in msg or "NOT_FOUND" in msg:
                print(f"[WARN] Model text {model} tidak tersedia (404), mencoba kandidat berikutnya...")
                if not discovered:
                    discovered = True
                    for dm in discover_models(client, kind="text"):
                        if dm not in candidates:
                            candidates.append(dm)
                continue
            raise
    raise RuntimeError(f"Semua kandidat model text gagal ({tried}): {last_err}")

def save_gemini_audio_bytes(pcm, wav_path, raw_dir):
    if pcm[:4] == b"RIFF":
        with open(wav_path, "wb") as f:
            f.write(pcm)
    else:
        raw_p = os.path.join(raw_dir, "raw.pcm")
        with open(raw_p, "wb") as f:
            f.write(pcm)
        subprocess.run(
            ["ffmpeg", "-y", "-f", "s16le", "-ar", "24000", "-ac", "1", "-i", raw_p, "-ar", "48000", "-ac", "1", wav_path],
            check=True
        )
        os.remove(raw_p)

def synthesize_gemini_tts(client, preferred_models, spoken_text, wav_path, raw_dir):
    candidates = list(dict.fromkeys([m for m in preferred_models if m] + discover_models(client, kind="tts")))
    print(f"[INFO] Kandidat model Gemini TTS: {candidates}")
    prompt = "Bacakan narasi Bahasa Indonesia ini dengan suara pria dalam, datar (deadpan), mengantuk tapi hangat:\n\n" + spoken_text
    for model in candidates:
        configs = [
            types.GenerateContentConfig(
                response_modalities=["AUDIO"],
                speech_config=types.SpeechConfig(
                    voice_config=types.VoiceConfig(
                        prebuilt_voice_config=types.PrebuiltVoiceConfig(voice_name="Charon")
                    )
                )
            ),
            types.GenerateContentConfig(response_modalities=["AUDIO"])
        ]
        for cfg_idx, cfg in enumerate(configs):
            try:
                tr = client.models.generate_content(model=model, contents=prompt, config=cfg)
                pcm = None
                for cand in (getattr(tr, "candidates", None) or []):
                    content = getattr(cand, "content", None)
                    for part in (getattr(content, "parts", None) or []):
                        inline = getattr(part, "inline_data", None)
                        if inline and getattr(inline, "data", None):
                            pcm = inline.data
                            break
                    if pcm:
                        break
                if not pcm:
                    raise RuntimeError("Respons tidak berisi inline_data audio.")
                save_gemini_audio_bytes(pcm, wav_path, raw_dir)
                print(f"[OK] Model TTS aktif: {model} (mode cfg #{cfg_idx + 1})")
                return model
            except Exception as e:
                msg = str(e)
                print(f"[WARN] Gemini TTS {model} (cfg #{cfg_idx + 1}) dilewati: {msg[:180]}")
                if cfg_idx == 0 and ("speechConfig" in msg or "INVALID_ARGUMENT" in msg):
                    continue
                break
    return None

async def _edge_tts_to_mp3(text, out_mp3):
    import edge_tts
    comm = edge_tts.Communicate(text, "id-ID-ArdiNeural", rate="-8%", pitch="-6Hz")
    await comm.save(out_mp3)

def synthesize_edge_tts(spoken_text, wav_path, raw_dir):
    mp3_tmp = os.path.join(raw_dir, "edge_vo.mp3")
    asyncio.run(_edge_tts_to_mp3(spoken_text, mp3_tmp))
    subprocess.run(["ffmpeg", "-y", "-i", mp3_tmp, "-ar", "48000", "-ac", "1", wav_path], check=True)
    if os.path.exists(mp3_tmp):
        os.remove(mp3_tmp)
    print("[OK] Fallback TTS aktif: edge-tts (id-ID-ArdiNeural)")
    return "edge-tts:id-ID-ArdiNeural"

def auto_expand_assets(client, text_models, md, reg_path):
    if not os.path.exists(reg_path):
        return []
    reg = json.load(open(reg_path, encoding="utf-8"))
    mp = [x for x in set(m.lower() for m in re.findall(r"\[POSE:\s*([a-z0-9_]+)\]", md, re.I)) if x not in reg.get("poses", {})]
    ms = [x for x in set(m.lower() for m in re.findall(r"\[SHOT:\s*([a-z0-9_]+)\]", md, re.I)) if x not in reg.get("shots", {})]
    mpr = [x for x in set(m.lower() for m in re.findall(r"\[PROP:\s*([a-z0-9_]+)\]", md, re.I)) if x not in reg.get("props", {})]
    if not (mp or ms or mpr):
        return []
    prompt = f"""Buat definisi JSON aset vektor 2D kanvas 540x960 (area karakter y:340..708) untuk:
poses={mp}, shots={ms}, props={mpr}.
Format JSON: {{"poses":{{"nama":{{"yOffset":0,"tilt":0.05,"slouchH":12,"sitBlend":0,"sprawlBlend":0,"lidDrop":0.72,"pupilR":4.4,"eyeLookX":0,"eyeLookY":2.0,"earDroop":0.25,"smile":0.35}}}},"shots":{{"nama":{{"zoom":1.15,"anchor":"head","panX":0,"panY":10,"tiltAmp":0.01,"dolly":0.03}}}},"props":{{"nama":[{{"type":"rect","anchor":"ground","x":60,"y":-30,"w":30,"h":30,"r":6,"fill":"#fffdf6","width":3.0}}]}}}}
Anchor valid: stage, ground, body, head."""
    res, _ = generate_text_with_fallback(
        client, text_models, prompt,
        types.GenerateContentConfig(response_mime_type="application/json", temperature=0.4)
    )
    gen = json.loads(res.text)
    added = []
    for k, v in gen.get("poses", {}).items():
        if k not in reg["poses"] and isinstance(v, dict):
            reg["poses"][k] = v
            added.append(f"POSE:{k}")
    for k, v in gen.get("shots", {}).items():
        if k not in reg["shots"] and isinstance(v, dict):
            reg["shots"][k] = v
            added.append(f"SHOT:{k}")
    for k, v in gen.get("props", {}).items():
        if k not in reg["props"] and isinstance(v, list):
            reg["props"][k] = v
            added.append(f"PROP:{k}")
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
    try:
        client = genai.Client(api_key=os.environ["GEMINI_API_KEY"])
        text_models = [
            os.environ.get("GEMINI_TEXT_MODEL", "gemini-3.5-flash-lite"),
            "gemini-3.5-flash-lite",
            "gemini-3-flash-preview",
            "gemini-2.5-flash-lite",
        ]
        tts_models = [
            os.environ.get("GEMINI_TTS_MODEL", ""),
            "gemini-3.5-flash-tts",
            "gemini-3-flash-preview-tts",
            "gemini-2.5-flash-preview-tts",
            "gemini-2.5-pro-preview-tts",
        ]

        if args.script_file and os.path.exists(args.script_file):
            md = open(args.script_file, encoding="utf-8").read().strip()
        else:
            r, _ = generate_text_with_fallback(
                client, text_models,
                f"Buat Episode {args.episode} topik: {args.topic}",
                types.GenerateContentConfig(system_instruction=SYS_PROMPT, temperature=0.7)
            )
            md = re.sub(r"^```[a-zA-Z]*\n|\n```$", "", r.text.strip()).strip()
        open(os.path.join(args.outdir, "script.md"), "w", encoding="utf-8").write(md + "\n")

        title_match = re.search(r"^#\s*EPISODE\s+\S+\s*[—–-]\s*(.+)$", md, re.M | re.I)
        ep_title = title_match.group(1).strip() if title_match else args.topic.upper()

        added = auto_expand_assets(client, text_models, md, args.registry)
        wav = os.path.join(args.outdir, "vo.wav")
        if args.vo_file and os.path.exists(args.vo_file):
            subprocess.run(["ffmpeg", "-y", "-i", args.vo_file, "-ar", "48000", "-ac", "1", wav], check=True)
            tts_used = "local-file"
        else:
            spoken = "\n\n".join(q.strip() for q in re.findall(r'"([^"]+)"', md) if q.strip())
            if not spoken:
                raise RuntimeError("Tidak ada dialog dalam tanda kutip pada script.md")
            tts_used = synthesize_gemini_tts(client, tts_models, spoken, wav, args.outdir)
            if not tts_used:
                tts_used = synthesize_edge_tts(spoken, wav, args.outdir)

        dur = get_dur(wav)
        json.dump(
            {
                "episodeNum": args.episode,
                "episodeTitle": ep_title,
                "voDurationSec": dur,
                "fps": 30,
                "ttsEngine": tts_used,
                "addedAssets": added
            },
            open(os.path.join(args.outdir, "meta.json"), "w", encoding="utf-8"),
            indent=2,
            ensure_ascii=False
        )
        json.dump(build_env(wav, 30), open(os.path.join(args.outdir, "audio_envelope.json"), "w"))
        print(f"[OK] Ep. #{args.episode} ({ep_title}) VO selesai via {tts_used}: {dur}s")
    except Exception as exc:
        err_msg = f"[Tahap 1 - Script/VO] {type(exc).__name__}: {exc}"
        open(os.path.join(args.outdir, "validation_error.txt"), "w", encoding="utf-8").write(err_msg + "\n")
        traceback.print_exc(file=sys.stderr)
        sys.exit(1)

if __name__ == "__main__":
    main()
