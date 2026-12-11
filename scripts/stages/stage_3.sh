#!/usr/bin/env bash
set -Eeuo pipefail

# 3A. Tambahkan 5 pose Episode 020 ke master-base/assets_library.json (pose lama tetap utuh)
python3 - << 'PY_3A'
import json, pathlib, sys

reg_path = pathlib.Path("master-base/assets_library.json")
if not reg_path.is_file():
    print("[ERR] master-base/assets_library.json tidak ditemukan", file=sys.stderr)
    sys.exit(1)

reg = json.loads(reg_path.read_text(encoding="utf-8"))
reg.setdefault("poses", {})

ep020_poses = {
    "melambai_pede": {
        "yOffset": -6, "tilt": -0.03, "slouchH": -6,
        "sitBlend": 0, "sprawlBlend": 0, "flyHeight": 0,
        "wingAngle": 0.42, "wingDroop": 0.0,
        "lidDrop": 0.38, "pupilR": 4.9, "eyeLookX": 2.2, "eyeLookY": -0.5,
        "earDroop": 0.04, "smile": 0.78, "browMode": "raised",
        "armPose": "wave_hand", "legPose": "stand", "tailPose": "perk",
        "nodAmp": 0.35, "motion": "look_glance"
    },
    "freeze_kaget": {
        "yOffset": -10, "tilt": 0.045, "slouchH": -4,
        "sitBlend": 0, "sprawlBlend": 0, "flyHeight": 0,
        "wingAngle": 0.55, "wingDroop": 0.0,
        "lidDrop": 0.20, "pupilR": 5.6, "eyeLookX": 3.5, "eyeLookY": 0.0,
        "earDroop": 0.0, "smile": 0.04, "browMode": "raised",
        "armPose": "freeze_up", "legPose": "stand", "tailPose": "stiff",
        "nodAmp": 0.0, "motion": "freeze"
    },
    "pegang_helm_malu": {
        "yOffset": 6, "tilt": 0.065, "slouchH": 12,
        "sitBlend": 0, "sprawlBlend": 0, "flyHeight": 0,
        "wingAngle": 0.14, "wingDroop": 0.30,
        "lidDrop": 0.68, "pupilR": 5.1, "eyeLookX": -3.4, "eyeLookY": 3.2,
        "earDroop": 0.58, "smile": 0.22, "browMode": "sad_tilt",
        "armPose": "touch_helmet", "legPose": "stand", "tailPose": "tuck",
        "nodAmp": 0.75, "motion": "sway"
    },
    "duduk_overthink": {
        "yOffset": 42, "tilt": 0.08, "slouchH": 22,
        "sitBlend": 1.0, "sprawlBlend": 0, "flyHeight": 0,
        "wingAngle": 0.08, "wingDroop": 0.45,
        "lidDrop": 0.76, "pupilR": 4.6, "eyeLookX": -1.8, "eyeLookY": 3.8,
        "earDroop": 0.52, "smile": 0.12, "browMode": "furrowed",
        "armPose": "hold_phone", "legPose": "sit", "tailPose": "lazy",
        "nodAmp": 1.1, "motion": "look_glance"
    },
    "jatuh_kasur_pasrah": {
        "yOffset": 84, "tilt": 0.14, "slouchH": 34,
        "sitBlend": 0.25, "sprawlBlend": 1.0, "flyHeight": 0,
        "wingAngle": 0.04, "wingDroop": 0.65,
        "lidDrop": 0.88, "pupilR": 4.2, "eyeLookX": 0.0, "eyeLookY": 4.0,
        "earDroop": 0.72, "smile": 0.16, "browMode": "sad_tilt",
        "armPose": "sprawl_limp", "legPose": "sprawl", "tailPose": "drag_ground",
        "nodAmp": 0.6, "motion": "nod_resign"
    }
}

for k, v in ep020_poses.items():
    reg["poses"][k] = v

reg_path.write_text(json.dumps(reg, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
print("[OK] assets_library.json: 5 pose Episode 020 ditambahkan.")
PY_3A

# 3B. Daftarkan 5 pose & ekspresi baru ke VALID_POSES / VALID_EXPRS di pipeline/1_generate_script_vo.py
python3 - << 'PY_3B'
import pathlib, sys

gen_path = pathlib.Path("pipeline/1_generate_script_vo.py")
src = gen_path.read_text(encoding="utf-8")

if "VALID_POSES" not in src or "VALID_EXPRS" not in src:
    print("[ERR] VALID_POSES atau VALID_EXPRS tidak ditemukan di 1_generate_script_vo.py", file=sys.stderr)
    sys.exit(1)

new_poses = ("melambai_pede", "freeze_kaget", "pegang_helm_malu", "duduk_overthink", "jatuh_kasur_pasrah")
for pose_name in new_poses:
    if f'"{pose_name}"' not in src:
        src = src.replace('"meleleh_lantai",', f'"meleleh_lantai",\n    "{pose_name}",', 1)

for ex_name in ("shocked", "deadpan", "sad", "panic", "smug"):
    if f'"{ex_name}"' not in src:
        src = src.replace('"confident"', f'"confident", "{ex_name}"', 1)

gen_path.write_text(src, encoding="utf-8")
print("[OK] 1_generate_script_vo.py: 5 pose & ekspresi Episode 020 terdaftar.")
PY_3B

# 3C. Tambahkan 5 animasi lengan & tangan ke MB.drawLimbs di master-base/js/character.js
python3 - << 'PY_3C'
import pathlib, re, sys

char_path = pathlib.Path("master-base/js/character.js")
src = char_path.read_text(encoding="utf-8")

m = re.search(r'MB\.drawLimbs\s*=\s*\([^)]*\)\s*=>\s*\{', src)
if not m:
    print("[ERR] Definisi MB.drawLimbs tidak ditemukan di character.js", file=sys.stderr)
    sys.exit(1)

body_start = m.end()
body = src[body_start:]
leg_pos = body.find("legPose")
arm_pos = body.find("armPose")
if arm_pos == -1 or (leg_pos != -1 and arm_pos < leg_pos):
    print("[ERR] Urutan blok legPose/armPose di MB.drawLimbs tidak sesuai ekspektasi", file=sys.stderr)
    sys.exit(1)

line_start = body.rfind("\n", 0, arm_pos)
if line_start == -1:
    print("[ERR] Gagal menemukan awal baris armPose di MB.drawLimbs", file=sys.stderr)
    sys.exit(1)

custom_arms_code = '''
  if (["wave_hand", "freeze_up", "touch_helmet", "hold_phone", "sprawl_limp"].includes(armPose)) {
    const shY = by + bh * 0.48;
    const ink = { width: 4.4, color: "#1d1b19", amp: 0.9, overshoot: 2.5, seed: 31 };
    if (armPose === "wave_hand") {
      const wave = Math.sin(ph * 5.2) * 18;
      MB.drawCleanInkLine(ctx, bx + 6, shY, bx - 16, by + bh * 0.74, ink);
      MB.drawCleanInkLine(ctx, bx + bw - 6, shY - 2, bx + bw + 26, by + bh * 0.18, ink);
      MB.drawCleanInkLine(ctx, bx + bw + 26, by + bh * 0.18, bx + bw + 34 + wave, by - bh * 0.08, { ...ink, seed: 37 });
      MB.drawCleanInkLine(ctx, bx + bw + 44 + wave * 0.7, by - bh * 0.12, bx + bw + 52 + wave * 0.7, by - bh * 0.03, { width: 2.2, color: "rgba(29,27,25,0.55)", amp: 0.4, overshoot: 1, seed: 41 });
    } else if (armPose === "freeze_up") {
      MB.drawCleanInkLine(ctx, bx + 6, shY, bx - 20, by + bh * 0.66, ink);
      MB.drawCleanInkLine(ctx, bx + bw - 6, shY - 2, bx + bw + 24, by + bh * 0.16, ink);
      MB.drawCleanInkLine(ctx, bx + bw + 24, by + bh * 0.16, bx + bw + 20, by - bh * 0.06, { ...ink, seed: 43 });
      MB.drawCleanInkLine(ctx, bx + bw + 32, by - bh * 0.10, bx + bw + 42, by - bh * 0.15, { width: 2.4, color: "#1d1b19", amp: 0.3, overshoot: 1, seed: 47 });
      MB.drawCleanInkLine(ctx, bx + bw + 34, by - bh * 0.01, bx + bw + 45, by - bh * 0.01, { width: 2.4, color: "#1d1b19", amp: 0.3, overshoot: 1, seed: 49 });
    } else if (armPose === "touch_helmet") {
      const rub = Math.sin(ph * 3.6) * 3.5;
      MB.drawCleanInkLine(ctx, bx + 6, shY + 2, bx - 14, by + bh * 0.76, ink);
      MB.drawCleanInkLine(ctx, bx + bw - 6, shY - 2, bx + bw + 24, by + bh * 0.14, ink);
      MB.drawCleanInkLine(ctx, bx + bw + 24, by + bh * 0.14, bx + bw * 0.56 + rub, by - 10, { ...ink, seed: 53 });
    } else if (armPose === "hold_phone") {
      MB.drawCleanInkLine(ctx, bx + 8, shY + 4, -14, by + bh * 0.62, ink);
      MB.drawCleanInkLine(ctx, bx + bw - 8, shY + 4, 14, by + bh * 0.62, { ...ink, seed: 59 });
      ctx.save();
      ctx.fillStyle = "#2b2d38";
      ctx.beginPath(); ctx.roundRect(-13, by + bh * 0.45, 26, 36, 5); ctx.fill();
      ctx.fillStyle = "rgba(218, 240, 255, 0.90)";
      ctx.beginPath(); ctx.roundRect(-10, by + bh * 0.47, 20, 30, 3); ctx.fill();
      ctx.restore();
    } else if (armPose === "sprawl_limp") {
      MB.drawCleanInkLine(ctx, bx + 6, shY + 6, bx - 36, by + bh * 0.78, ink);
      MB.drawCleanInkLine(ctx, bx + bw - 6, shY + 6, bx + bw + 36, by + bh * 0.78, { ...ink, seed: 61 });
    }
    return;
  }
'''

if 'wave_hand' not in src:
    insert_idx = body_start + line_start
    src = src[:insert_idx] + custom_arms_code + src[insert_idx:]
    char_path.write_text(src, encoding="utf-8")

print("[OK] character.js: 5 animasi tangan & lengan Episode 020 ditambahkan.")
PY_3C

# 3D. Tambahkan variasi gerak kepala & tubuh (freeze, look_glance, nod_resign) di master-base/js/core.js
python3 - << 'PY_3D'
import pathlib, sys

core_path = pathlib.Path("master-base/js/core.js")
src = core_path.read_text(encoding="utf-8")

old_block = '''    const nod = MB.computeMicroSleepNod(tAudio, p.nodAmp ?? 1.0, Boolean(activeCue) && env.open >= 0.14);

    const ph = tAudio * 2.05, br = Math.sin(ph);
    const ex = p.motion === "waddle" ? Math.sin(ph * 2.1) * 14 : (p.motion === "sway" ? Math.sin(ph * 1.7) * 8 : 0);
    const ey = p.motion === "waddle" ? -Math.abs(Math.cos(ph * 2.1)) * 5 : (p.motion === "hover" ? Math.sin(ph * 1.45) * 5 : br * 2.2);

    const cx = sp.x.step(254 + ex, dt);
    const cy = sp.y.step(542 + (p.yOffset || 0) + ey + nod.droop * 6.5 - nod.snap * 2.5, dt);
    const tilt = sp.tilt.step((p.tilt || 0) + br * 0.012 + nod.droop * 0.075 - nod.snap * 0.03, dt);'''

new_block = '''    const isFreeze = p.motion === "freeze";
    const nod = isFreeze ? { droop: 0, snap: 0 } : MB.computeMicroSleepNod(tAudio, p.nodAmp ?? 1.0, Boolean(activeCue) && env.open >= 0.14);

    const ph = tAudio * 2.05, br = isFreeze ? 0 : Math.sin(ph);
    const ex = isFreeze ? 5 : (p.motion === "waddle" ? Math.sin(ph * 2.1) * 14 : (p.motion === "sway" ? Math.sin(ph * 1.7) * 8 : 0));
    const ey = isFreeze ? -3 : (p.motion === "waddle" ? -Math.abs(Math.cos(ph * 2.1)) * 5 : (p.motion === "hover" ? Math.sin(ph * 1.45) * 5 : (p.motion === "nod_resign" ? Math.sin(ph * 0.85) * 3.4 : br * 2.2)));
    const resignTilt = p.motion === "nod_resign" ? Math.sin(ph * 0.85) * 0.032 : (p.motion === "look_glance" ? Math.sin(ph * 1.15) * 0.018 : 0);

    const cx = sp.x.step(254 + ex, dt);
    const cy = sp.y.step(542 + (p.yOffset || 0) + ey + nod.droop * 6.5 - nod.snap * 2.5, dt);
    const tilt = sp.tilt.step((p.tilt || 0) + br * 0.012 + resignTilt + nod.droop * 0.075 - nod.snap * 0.03, dt);'''

if old_block not in src:
    print("[ERR] Target blok motion di master-base/js/core.js tidak ditemukan", file=sys.stderr)
    sys.exit(1)

old_look = '    const tLookX = exObj?.eyeLookX ?? p.eyeLookX ?? 0;'
new_look = '    const glanceX = p.motion === "look_glance" ? Math.sin(ph * 1.35) * 1.8 : 0;\n    const tLookX = (exObj?.eyeLookX ?? p.eyeLookX ?? 0) + glanceX;'

if old_look not in src:
    print("[ERR] Target tLookX di master-base/js/core.js tidak ditemukan", file=sys.stderr)
    sys.exit(1)

src = src.replace(old_block, new_block, 1).replace(old_look, new_look, 1)
core_path.write_text(src, encoding="utf-8")
print("[OK] core.js: variasi gerak freeze, look_glance, dan nod_resign aktif.")
PY_3D
