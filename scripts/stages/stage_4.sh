#!/usr/bin/env bash
set -Eeuo pipefail

python3 - << 'PY'
import json, pathlib

p = pathlib.Path("master-base/assets_library.json")
reg = json.loads(p.read_text(encoding="utf-8"))
reg.setdefault("bgPalettes", {})["parkiran_sore"] = [236, 206, 174]
reg.setdefault("props", {})
for k in ["hujan_jendela", "komen_melayang", "parkiran_lambaian", "parkiran_salah_alamat", "parkiran_helm"]:
    reg["props"].setdefault(k, [])
p.write_text(json.dumps(reg, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
print("[OK] 4A: assets_library.json diperbarui (parkiran_sore & prop minimalis).")
PY

python3 - << 'PY'
import pathlib, sys

stage_p = pathlib.Path("master-base/js/stage.js")
src = stage_p.read_text(encoding="utf-8")
anchor = "    return origDrawProps(ctx, registry, propName, anchors);"
if anchor not in src:
    print("[ERR] Anchor origDrawProps tidak ditemukan di master-base/js/stage.js", file=sys.stderr)
    sys.exit(1)

helper = '''    const t = Number(anchors.time || 0), ph = t * 2.05, boil = Math.floor(t * 8) % 3;
    const clampBox = (x, y, w, h) => {
      const cw = Math.min(w, 420), ch = Math.min(h, 456);
      return { x: Math.max(24, Math.min(446 - cw, x)), y: Math.max(282, Math.min(740 - ch, y)), w: cw, h: ch };
    };
    const bubble = (bx, by, bw, bh, txt, alpha = 0.90) => {
      const b = clampBox(bx, by, bw, bh);
      MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(b.x, b.y, b.w, b.h, 11, 420 + boil, 0.8), { width: 2.8, fill: `rgba(255,253,246,${alpha})`, overshoot: 2 });
      ctx.save(); ctx.font = 'bold 16px "Patrick Hand", cursive'; ctx.fillStyle = "#1d1b19";
      ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(txt, b.x + b.w / 2, b.y + b.h / 2 + 1); ctx.restore();
    };
    const body = anchors.body || { x: 254, y: 542 }, head = anchors.head || { x: 254, y: 506 }, gY = (anchors.ground && anchors.ground.y) || 708;
    if (propName === "hujan_jendela") {
      const w = clampBox(body.x - 210, body.y - 180, 110, 142);
      MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(w.x, w.y, w.w, w.h, 10, 401, 0.8), { width: 3.2, color: "rgba(29,27,25,0.68)", fill: "rgba(255,253,246,0.45)", overshoot: 2.2 });
      MB.drawCleanInkLine(ctx, w.x + w.w / 2, w.y, w.x + w.w / 2, w.y + w.h, { width: 2.4, color: "rgba(29,27,25,0.55)", amp: 0.6, overshoot: 1, seed: 402 });
      MB.drawCleanInkLine(ctx, w.x, w.y + w.h * 0.55, w.x + w.w, w.y + w.h * 0.55, { width: 2.4, color: "rgba(29,27,25,0.55)", amp: 0.6, overshoot: 1, seed: 403 });
      ctx.save(); ctx.strokeStyle = "rgba(29,27,25,0.45)"; ctx.lineWidth = 2; ctx.lineCap = "round";
      for (let i = 0; i < 6; i++) { const dp = (ph * 0.95 + i * 0.19) % 1, dx = w.x + w.w * (0.18 + (i % 3) * 0.3) - dp * 8, dy = w.y + 12 + dp * (w.h - 26); ctx.beginPath(); ctx.moveTo(dx, dy); ctx.lineTo(dx - 5, dy + 12); ctx.stroke(); }
      ctx.restore(); return;
    }
    if (propName === "komen_melayang") {
      [["eh salah orang ya?", -196, -182, 138], ["malunya tembus atap", 86, -138, 142], ["pura2 benerin helm", -192, -46, 138]].forEach(([txt, dx, dy, bw], i) => {
        bubble(body.x + dx + Math.cos(ph * 0.8 + i) * 3, body.y + dy + Math.sin(ph * 1.1 + i * 1.7) * 5, bw, 36, txt);
      }); return;
    }
    if (propName === "parkiran_lambaian" || propName === "parkiran_salah_alamat" || propName === "parkiran_helm") {
      MB.drawCleanInkLine(ctx, 42, gY + 3, 434, gY + 3, { width: 3.0, color: "rgba(255,253,246,0.75)", amp: 0.8, overshoot: 2, seed: 430 });
      const sign = clampBox(46, 392, 44, 44);
      MB.drawCleanInkLine(ctx, sign.x + 22, sign.y + 44, sign.x + 22, gY, { width: 3.2, color: "rgba(29,27,25,0.65)", amp: 0.7, overshoot: 1, seed: 431 });
      MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(sign.x, sign.y, 44, 44, 9, 432, 0.8), { width: 3.2, fill: "#d6eaf8", overshoot: 2 });
      ctx.save(); ctx.font = 'bold 22px "Patrick Hand", cursive'; ctx.fillStyle = "#1d1b19"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("P", sign.x + 22, sign.y + 23); ctx.restore();
      if (propName === "parkiran_lambaian") bubble(324, 352 + Math.sin(ph * 1.3) * 5, 98, 36, "~ hai!");
      if (propName === "parkiran_salah_alamat") bubble(316, 352 + Math.sin(ph * 1.3) * 5, 118, 36, "eh salah... →");
      if (propName === "parkiran_helm") {
        const hm = clampBox(head.x - 42, head.y - 68, 84, 50);
        MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(hm.x, hm.y, hm.w, hm.h, 22, 440 + boil, 0.85), { width: 3.8, fill: "#fffdf6", overshoot: 2.2 });
        MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(hm.x + 10, hm.y + 18, hm.w - 20, 18, 7, 442, 0.6), { width: 2.4, fill: "rgba(214,234,248,0.75)", overshoot: 1.5 });
      }
      return;
    }
'''
if "clampBox" not in src:
    stage_p.write_text(src.replace(anchor, helper + anchor, 1), encoding="utf-8")
print("[OK] 4B: stage.js diperbarui (minimalis v6, tanpa siluet hitam, safe-zone clamped).")
PY

python3 - << 'PY'
import pathlib, sys

p = pathlib.Path("pipeline/1_generate_script_vo.py")
src = p.read_text(encoding="utf-8")
old_bgs = '"warm_cream", "warm_gold", "lavender_night",\n    "soft_mint", "peach_afternoon", "sage_morning",'
new_bgs = '"warm_cream", "warm_gold", "lavender_night",\n    "soft_mint", "peach_afternoon", "sage_morning", "parkiran_sore",'
old_props = '"komen_melayang", "bantal_selimut",'
new_props = '"komen_melayang", "bantal_selimut", "parkiran_lambaian", "parkiran_salah_alamat", "parkiran_helm",'
if old_bgs not in src or old_props not in src:
    print("[ERR] Enum VALID_BGS / VALID_PROPS tidak cocok di 1_generate_script_vo.py", file=sys.stderr)
    sys.exit(1)
src = src.replace(old_bgs, new_bgs, 1).replace(old_props, new_props, 1)
p.write_text(src, encoding="utf-8")
print("[OK] 4C: 1_generate_script_vo.py diselaraskan.")
PY

node --check master-base/js/stage.js
python3 -m py_compile pipeline/1_generate_script_vo.py
bash scripts/preflight.sh
