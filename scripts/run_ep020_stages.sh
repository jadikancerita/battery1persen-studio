#!/usr/bin/env bash
set -Eeuo pipefail

REPO_ROOT="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
cd "$REPO_ROOT"

STAGE_ACTIVE=0
STAGE_NUM=0
STAGE_TITLE=""
BASE_COMMIT=""
PRE_UNTRACKED_FILE=""

cleanup_tmp() {
  if [[ -n "${PRE_UNTRACKED_FILE:-}" && -f "$PRE_UNTRACKED_FILE" ]]; then
    rm -f "$PRE_UNTRACKED_FILE"
  fi
}

on_error() {
  local line_no="$1"
  local exit_code="$2"
  echo ""
  echo "============================================================"
  echo "❌ [ERROR] Kegagalan terdeteksi pada Tahap ${STAGE_NUM}: ${STAGE_TITLE}"
  echo "   Baris skrip: ${line_no} | Exit code: ${exit_code}"
  if [[ "$STAGE_ACTIVE" -eq 1 && -n "$BASE_COMMIT" ]]; then
    echo "🔄 Menjalankan ROLLBACK OTOMATIS ke commit ${BASE_COMMIT:0:7}..."
    git reset --hard "$BASE_COMMIT" >/dev/null
    if [[ -n "$PRE_UNTRACKED_FILE" && -f "$PRE_UNTRACKED_FILE" ]]; then
      while IFS= read -r uf; do
        [[ -z "$uf" ]] && continue
        if ! grep -Fxq "$uf" "$PRE_UNTRACKED_FILE"; then
          rm -rf "$uf"
        fi
      done < <(git ls-files --others --exclude-standard)
    fi
    echo "✅ [ROLLBACK SELESAI] Repositori kembali bersih di commit ${BASE_COMMIT:0:7}."
  fi
  echo "============================================================"
  cleanup_tmp
  exit "$exit_code"
}

trap 'on_error $LINENO $?' ERR
trap 'cleanup_tmp' EXIT

confirm_prompt() {
  local prompt_msg="$1"
  local ans=""
  read -r -p "$prompt_msg [y/N]: " ans
  [[ "$ans" =~ ^[Yy]$ ]]
}

ensure_clean_main() {
  local branch
  branch="$(git rev-parse --abbrev-ref HEAD)"
  if [[ "$branch" != "main" ]]; then
    echo "⚠️  Branch aktif saat ini adalah '$branch' (bukan 'main')."
    if confirm_prompt "Pindah ke branch 'main' sekarang?"; then
      git checkout main
    else
      echo "🛑 Dibatalkan oleh pengguna."
      exit 0
    fi
  fi
  git fetch origin
  git pull --rebase origin main
}

begin_stage() {
  STAGE_NUM="$1"
  STAGE_TITLE="$2"
  echo ""
  echo "------------------------------------------------------------"
  echo "▶️  TAHAP ${STAGE_NUM}/7 — ${STAGE_TITLE}"
  echo "------------------------------------------------------------"
  if ! confirm_prompt "Mulai eksekusi Tahap ${STAGE_NUM} (${STAGE_TITLE})?"; then
    echo "⏸️  Tahap ${STAGE_NUM} ditunda atas permintaan Anda. Tidak ada file diubah."
    exit 0
  fi
  BASE_COMMIT="$(git rev-parse HEAD)"
  PRE_UNTRACKED_FILE="$(mktemp)"
  git ls-files --others --exclude-standard > "$PRE_UNTRACKED_FILE"
  STAGE_ACTIVE=1
}

finish_stage() {
  local commit_msg="$1"
  echo "🔍 Menjalankan Uji Lapis 1 (scripts/preflight.sh)..."
  bash scripts/preflight.sh

  STAGE_ACTIVE=0
  echo ""
  echo "📋 Ringkasan perubahan Tahap ${STAGE_NUM}:"
  git status -s
  git diff --stat

  if [[ -z "$(git status --porcelain)" ]]; then
    echo "ℹ️  Tidak ada perubahan file baru pada Tahap ${STAGE_NUM}."
    cleanup_tmp
    return 0
  fi

  if confirm_prompt "Commit & push Tahap ${STAGE_NUM} ke origin/main?"; then
    STAGE_ACTIVE=1
    git add -A
    git commit -m "$commit_msg"
    git push origin main
    STAGE_ACTIVE=0
    echo "✅ Tahap ${STAGE_NUM} berhasil di-push ke origin/main."
  else
    if confirm_prompt "Batalkan (rollback) perubahan lokal Tahap ${STAGE_NUM} sekarang?"; then
      git reset --hard "$BASE_COMMIT" >/dev/null
      echo "🔄 Perubahan lokal Tahap ${STAGE_NUM} dibatalkan."
    else
      echo "📌 Perubahan lokal Tahap ${STAGE_NUM} disimpan belum ter-commit."
    fi
  fi
  cleanup_tmp
}

ask_advance() {
  local next_num="$1"
  local next_title="$2"
  echo ""
  if ! confirm_prompt "Lanjut ke Tahap ${next_num} (${next_title})?"; then
    echo "⏸️  Berhenti setelah Tahap ${STAGE_NUM}. Untuk lanjut nanti jalankan:"
    echo "    bash scripts/run_ep020_stages.sh ${next_num}"
    exit 0
  fi
}

# ============================================================
# TAHAP 1: Bug Registry, Alias Shot/Pose, & Koneksi EXPR/EMOTION
# ============================================================
run_stage_1() {
  begin_stage 1 "Bug Registry, Alias Shot/Pose, & Koneksi EXPR/EMOTION"

  python3 - << 'PY'
import json, pathlib, re, sys

# 1A. Perbaiki master-base/assets_library.json (shot keys & pose meleleh_lantai)
reg_path = pathlib.Path("master-base/assets_library.json")
if not reg_path.is_file():
    print("[ERR] master-base/assets_library.json tidak ditemukan", file=sys.stderr)
    sys.exit(1)

reg = json.loads(reg_path.read_text(encoding="utf-8"))
if "shots" not in reg or "poses" not in reg:
    print("[ERR] Struktur 'shots' atau 'poses' tidak ditemukan di assets_library.json", file=sys.stderr)
    sys.exit(1)

shot_map = {
    "medium": ("medium_follow", {"zoom": 1.0, "offsetX": 0, "offsetY": 0, "tiltDeg": 0}),
    "closeup_face": ("closeup_deadpan", {"zoom": 1.45, "offsetX": 0, "offsetY": -140, "tiltDeg": 0}),
    "low_floor": ("low_floor_melt", {"zoom": 1.25, "offsetX": 0, "offsetY": 160, "tiltDeg": 0}),
    "dolly_tilt": ("overthink_dutch", {"zoom": 1.2, "offsetX": 0, "offsetY": -40, "tiltDeg": -4}),
}
for target_key, (source_key, fallback_val) in shot_map.items():
    if target_key not in reg["shots"]:
        base_obj = reg["shots"].get(source_key, fallback_val)
        reg["shots"][target_key] = dict(base_obj) if isinstance(base_obj, dict) else fallback_val

pose_fallbacks = {
    "meleleh_lantai": reg["poses"].get("ngesot_malas", reg["poses"].get("tepar_kasur", {})),
    "babu_pasrah": reg["poses"].get("bungkuk_lelah", {}),
    "duduk_makan": reg["poses"].get("duduk_santai", {}),
    "duduk_warung": reg["poses"].get("duduk_santai", {}),
}
for p_key, p_tmpl in pose_fallbacks.items():
    if p_key not in reg["poses"] and isinstance(p_tmpl, dict) and p_tmpl:
        reg["poses"][p_key] = dict(p_tmpl)

reg_path.write_text(json.dumps(reg, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
print("[OK] assets_library.json diperbarui (shots & poses kompatibel).")

# 1B. Perbaiki pipeline/1_generate_script_vo.py (pisahkan meleleh_lantai & tambah EXPR/EMOTION)
gen_path = pathlib.Path("pipeline/1_generate_script_vo.py")
if not gen_path.is_file():
    print("[ERR] pipeline/1_generate_script_vo.py tidak ditemukan", file=sys.stderr)
    sys.exit(1)

src = gen_path.read_text(encoding="utf-8")
required_symbols = ["VALID_POSES", "POSE_ALIASES", "VALID_EXPRS", "normalize_external_script"]
for sym in required_symbols:
    if sym not in src:
        print(f"[ERR] Simbol '{sym}' tidak ditemukan di 1_generate_script_vo.py", file=sys.stderr)
        sys.exit(1)

# Tambahkan meleleh_lantai ke VALID_POSES jika belum ada
if '"meleleh_lantai"' not in src.split("POSE_ALIASES")[0]:
    src = src.replace('"tepar_kasur",', '"tepar_kasur",\n    "meleleh_lantai",', 1)

# Hapus pengalihan meleleh_lantai -> tepar_kasur di POSE_ALIASES
src = re.sub(r'^\s*"meleleh_lantai"\s*:\s*"tepar_kasur"\s*,?\s*\n', '', src, flags=re.MULTILINE)

# Tambahkan embarrassed & confident ke VALID_EXPRS
for ex in ("embarrassed", "confident"):
    if f'"{ex}"' not in src:
        src = src.replace('"sleepy_heavy"', f'"sleepy_heavy", "{ex}"', 1)

# Hubungkan EMOTION ke EXPR di normalize_external_script
emotion_hook = '''            if "EXPR" in tags:
                cur_expr = tags["EXPR"] if tags["EXPR"] in VALID_EXPRS else ""
            elif "EMOTION" in tags:
                emo_map = {"malu": "embarrassed", "percaya_diri": "confident", "kaget": "shocked", "sedih": "sad", "panik": "panic", "datar": "deadpan"}
                mapped_emo = emo_map.get(tags["EMOTION"], tags["EMOTION"])
                cur_expr = mapped_emo if mapped_emo in VALID_EXPRS else ""'''

target_expr_block = '''            if "EXPR" in tags:
                cur_expr = tags["EXPR"] if tags["EXPR"] in VALID_EXPRS else ""'''

if target_expr_block in src and 'elif "EMOTION" in tags:' not in src:
    src = src.replace(target_expr_block, emotion_hook, 1)

gen_path.write_text(src, encoding="utf-8")
print("[OK] 1_generate_script_vo.py diperbarui (meleleh_lantai terpisah & EMOTION->EXPR aktif).")

# 1C. Audit lokal parser.js & core.js untuk menyiapkan patch JS presisi di Tahap 2
for js_file in ("master-base/js/parser.js", "master-base/js/core.js"):
    p = pathlib.Path(js_file)
    if p.is_file():
        funcs = re.findall(r'(?:function\s+\w+|MB\.\w+\s*=)', p.read_text(encoding="utf-8"))
        print(f"[AUDIT] {js_file}: ditemukan simbol {funcs}")
PY

  finish_stage "fix(registry): align shot keys, separate meleleh_lantai, and map EMOTION to EXPR (Tahap 1)"
}

# ============================================================
# TAHAP 2 - 7: Modular Hook + Uji Berjenjang + Konfirmasi
# ============================================================
run_modular_stage() {
  local num="$1"
  local title="$2"
  local commit_msg="$3"
  local hook_script="scripts/stages/stage_${num}.sh"

  begin_stage "$num" "$title"
  if [[ -f "$hook_script" ]]; then
    bash "$hook_script"
    finish_stage "$commit_msg"
  else
    STAGE_ACTIVE=0
    cleanup_tmp
    echo "ℹ️  Modul detail '${hook_script}' belum diisi."
    echo "    Silakan konfirmasi pembuatan kode Tahap ${num} (${title}) terlebih dahulu."
    exit 0
  fi
}

# ============================================================
# ENTRYPOINT & CLI
# ============================================================
if [[ "${1:-}" == "--undo" ]]; then
  echo "⚠️  Anda akan membatalkan commit terakhir di origin/main menggunakan git revert."
  if confirm_prompt "Jalankan 'git revert --no-edit HEAD && git push origin main'?"; then
    git revert --no-edit HEAD
    git push origin main
    echo "✅ Commit terakhir berhasil di-revert."
  else
    echo "🛑 Undo dibatalkan."
  fi
  exit 0
fi

START_STAGE="${1:-1}"
ensure_clean_main

if [[ "$START_STAGE" -le 1 ]]; then
  run_stage_1
  ask_advance 2 "Sinkronisasi Directive Waktu Dialog & Mode word_pill"
fi

if [[ "$START_STAGE" -le 2 ]]; then
  run_modular_stage 2 "Sinkronisasi Directive Waktu Dialog & Mode word_pill" "feat(sync): time-based visual cues and word_pill highlight (Tahap 2)"
  ask_advance 3 "Animasi Pose & Gerakan Karakter Episode 020"
fi

if [[ "$START_STAGE" -le 3 ]]; then
  run_modular_stage 3 "Animasi Pose & Gerakan Karakter Episode 020" "feat(char): add Ep.020 wave, freeze, helmet-touch, and slump animations (Tahap 3)"
  ask_advance 4 "Aset Kanvas Parkiran, Helm, Siluet Orang Kedua, & Komentar Melayang"
fi

if [[ "$START_STAGE" -le 4 ]]; then
  run_modular_stage 4 "Aset Kanvas Parkiran, Helm, Siluet Orang Kedua, & Komentar Melayang" "feat(stage): add parking lot bg, helmet, second silhouette, and floating comments (Tahap 4)"
  ask_advance 5 "Naskah Final Episode 020 (4 Segmen, 8 Dialog, 18-28s) & VO Riko"
fi

if [[ "$START_STAGE" -le 5 ]]; then
  run_modular_stage 5 "Naskah Final Episode 020 (4 Segmen, 8 Dialog, 18-28s) & VO Riko" "feat(ep020): add finalized 4-segment script and VO metadata (Tahap 5)"
  ask_advance 6 "Uji Preflight, Golden Test Parity (<0.5%), & Render Preview"
fi

if [[ "$START_STAGE" -le 6 ]]; then
  run_modular_stage 6 "Uji Preflight, Golden Test Parity (<0.5%), & Render Preview" "test(ep020): verify preflight, golden parity, and preview render (Tahap 6)"
  ask_advance 7 "Render Final Full (1080x1920 30fps) & Checklist Validasi TikTok"
fi

if [[ "$START_STAGE" -le 7 ]]; then
  run_modular_stage 7 "Render Final Full (1080x1920 30fps) & Checklist Validasi TikTok" "release(ep020): finalize full render and TikTok validation checklist (Tahap 7)"
fi

echo ""
echo "🎉 Seluruh rangkaian tahap selesai dengan aman!"
