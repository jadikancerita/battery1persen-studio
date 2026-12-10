import argparse
import json
import math
import os
import re
import unicodedata
from faster_whisper import WhisperModel

SATUAN_ID = [
    "nol", "satu", "dua", "tiga", "empat", "lima",
    "enam", "tujuh", "delapan", "sembilan", "sepuluh", "sebelas",
]


def angka_ke_kata_id(num_str: str) -> str:
    raw = str(num_str or "").strip()
    if not raw.isdigit():
        return ""
    if len(raw) > 1 and raw.startswith("0"):
        sisa = raw.lstrip("0")
        if not sisa:
            return " ".join(["nol"] * len(raw))
        return f"nol {angka_ke_kata_id(sisa)}"

    n = int(raw)
    if n < 12:
        return SATUAN_ID[n]
    if n < 20:
        return f"{SATUAN_ID[n - 10]} belas"
    if n < 100:
        puluh, sisa = divmod(n, 10)
        return f"{SATUAN_ID[puluh]} puluh" + (f" {SATUAN_ID[sisa]}" if sisa else "")
    if n < 200:
        sisa = n - 100
        return "seratus" + (f" {angka_ke_kata_id(str(sisa))}" if sisa else "")
    if n < 1000:
        ratus, sisa = divmod(n, 100)
        return f"{SATUAN_ID[ratus]} ratus" + (f" {angka_ke_kata_id(str(sisa))}" if sisa else "")
    if n < 2000:
        sisa = n - 1000
        return "seribu" + (f" {angka_ke_kata_id(str(sisa))}" if sisa else "")
    if n < 1_000_000:
        ribu, sisa = divmod(n, 1000)
        return f"{angka_ke_kata_id(str(ribu))} ribu" + (f" {angka_ke_kata_id(str(sisa))}" if sisa else "")
    if n < 1_000_000_000:
        juta, sisa = divmod(n, 1_000_000)
        return f"{angka_ke_kata_id(str(juta))} juta" + (f" {angka_ke_kata_id(str(sisa))}" if sisa else "")
    return " ".join(SATUAN_ID[int(ch)] for ch in raw)


def clean_indonesian_words(text: str) -> list[str]:
    s = unicodedata.normalize("NFKD", str(text or ""))
    s = s.encode("ascii", "ignore").decode("ascii").lower()

    # Satukan apostrof internal (mis. "jum'at" -> "jumat")
    s = s.replace("'", "").replace("`", "")

    # Rapikan format ribuan titik (15.000 -> 15000) & desimal koma (3,5 -> 3 koma 5)
    s = re.sub(r"(\d)\.(\d{3})(?!\d)", r"\1\2", s)
    s = re.sub(r"(\d),(\d)", r"\1 koma \2", s)

    # Konversi mata uang & simbol umum ke bahasa Indonesia sebelum dibersihkan
    s = re.sub(r"\brp\.?\s*(\d+)\b", r"\1 rupiah", s)
    s = s.replace("%", " persen ")
    s = s.replace("&", " dan ")
    s = s.replace("+", " tambah ")
    s = s.replace("@", " di ")

    # Hapus seluruh tanda baca/simbol dan pisahkan batas huruf-angka
    s = re.sub(r"[^a-z0-9\s]+", " ", s)
    s = re.sub(r"([a-z])(\d)", r"\1 \2", s)
    s = re.sub(r"(\d)([a-z])/g", r"\1 \2", s)
    s = re.sub(r"(\d)([a-z])", r"\1 \2", s)

    tokens: list[str] = []
    for tok in s.split():
        if tok.isdigit():
            kata_angka = angka_ke_kata_id(tok)
            if kata_angka:
                tokens.extend(kata_angka.split())
        else:
            cleaned_tok = re.sub(r"[^a-z]", "", tok)
            # Pangkas huruf berulang >=3 dari artefak ASR ("yaaa" -> "ya")
            cleaned_tok = re.sub(r"([a-z])\1{2,}", r"\1", cleaned_tok)
            if cleaned_tok:
                tokens.append(cleaned_tok)

    return tokens


def format_two_lines_max3(words: list[str]) -> str:
    trimmed = words[:6]
    if len(trimmed) <= 3:
        return " ".join(trimmed)
    mid = math.ceil(len(trimmed) / 2)
    line1 = " ".join(trimmed[:mid])
    line2 = " ".join(trimmed[mid:])
    return f"{line1}\n{line2}"


def fmt_srt_ts(sec: float) -> str:
    safe = max(0.0, float(sec))
    total_ms = round(safe * 1000)
    hh = total_ms // 3600000
    mm = (total_ms % 3600000) // 60000
    ss = (total_ms % 60000) // 1000
    ms = total_ms % 1000
    return f"{hh:02d}:{mm:02d}:{ss:02d},{ms:03d}"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--wav", required=True)
    ap.add_argument("--meta", required=True)
    ap.add_argument("--outdir", required=True)
    args = ap.parse_args()

    with open(args.meta, encoding="utf-8") as f:
        meta = json.load(f)
    vo_dur = float(meta["voDurationSec"])

    model_size = os.environ.get("WHISPER_MODEL", "small")
    model = WhisperModel(model_size, device="cpu", compute_type="int8")
    segments, _ = model.transcribe(args.wav, language="id", word_timestamps=True, vad_filter=True)

    raw_words: list[dict] = []
    for seg in segments:
        for w in (seg.words or []):
            sub_tokens = clean_indonesian_words(w.word)
            if not sub_tokens:
                continue
            st = round(max(0.0, float(w.start)), 3)
            en = round(min(vo_dur, float(w.end)), 3)
            if en <= st:
                en = round(min(vo_dur, st + 0.04), 3)
            if en <= st:
                continue

            total_chars = sum(len(t) for t in sub_tokens) or 1
            cur_t = st
            for idx_t, tok in enumerate(sub_tokens):
                share = len(tok) / total_chars
                tok_end = en if idx_t == len(sub_tokens) - 1 else round(min(en, cur_t + (en - st) * share), 3)
                if tok_end <= cur_t:
                    tok_end = round(min(vo_dur, cur_t + 0.02), 3)
                if tok_end > cur_t:
                    raw_words.append({"word": tok, "start": cur_t, "end": tok_end})
                cur_t = tok_end

    if not raw_words:
        raise RuntimeError("ASR tidak mendeteksi kata pada audio VO.")

    # Kelompokkan maksimal 6 kata bersih (= maks 2 baris x 3 kata)
    cues: list[list[dict]] = []
    chunk: list[dict] = []
    for w in raw_words:
        if chunk:
            gap = w["start"] - chunk[-1]["end"]
            if len(chunk) >= 6 or (len(chunk) >= 3 and gap > 0.32) or (len(chunk) >= 2 and gap > 0.55):
                cues.append(chunk)
                chunk = []
        chunk.append(w)
    if chunk:
        cues.append(chunk)

    srt_blocks: list[str] = []
    words_out: list[dict] = []
    for idx, grp in enumerate(cues, start=1):
        c_start = grp[0]["start"]
        c_end = grp[-1]["end"]
        text_block = format_two_lines_max3([x["word"] for x in grp])
        srt_blocks.append(f"{idx}\n{fmt_srt_ts(c_start)} --> {fmt_srt_ts(c_end)}\n{text_block}")
        for x in grp:
            words_out.append({"word": x["word"], "start": x["start"], "end": x["end"]})

    with open(os.path.join(args.outdir, "subtitles.srt"), "w", encoding="utf-8") as f:
        f.write("\n\n".join(srt_blocks) + "\n")

    with open(os.path.join(args.outdir, "words.json"), "w", encoding="utf-8") as f:
        json.dump(words_out, f, indent=2, ensure_ascii=False)

    print(f"[OK] ASR selesai: {len(cues)} cues (maks 2 baris x 3 kata), {len(words_out)} words")


if __name__ == "__main__":
    main()
