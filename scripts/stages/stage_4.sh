#!/usr/bin/env bash
set -Eeuo pipefail

# 4A. Tambahkan palet parkiran_sore & prop Episode 020 ke master-base/assets_library.json
python3 - << 'PY_4A'
import json, pathlib, sys

reg_path = pathlib.Path("master-base/assets_library.json")
if not reg_path.is_file():
    print("[ERR] master-base/assets_library.json tidak ditemukan", file=sys.stderr)
    sys.exit(1)

reg = json.loads(reg_path.read_text(encoding="utf-8"))
reg.setdefault("bgPalettes", {})
reg.setdefault("props", {})

reg["bgPalettes"].setdefault("parkiran_sore", [236, 206, 174])
for prop_key in ("parkiran_lambaian", "parkiran_salah_alamat", "parkiran_helm"):
    reg["props"].setdefault(prop_key, [])

reg_path.write_text(json.dumps(reg, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
print("[OK] assets_library.json: palet 'parkiran_sore' dan prop parkiran/helm ditambahkan.")
PY_4A

# 4B. Teruskan waktu deterministik (time, frame) ke MB.drawProps di master-base/js/core.js
python3 - << 'PY_4B'
import pathlib, sys

core_path = pathlib.Path("master-base/js/core.js")
src = core_path.read_text(encoding="utf-8")

old_call = 'MB.drawProps(ctx, REGISTRY, refCue.prop || "none", { stage: { x: 0, y: 0 }, ground: { x: cx, y: groundY }, body: { x: cx, y: cy }, head: { x: cx, y: headY } });'
new_call = 'MB.drawProps(ctx, REGISTRY, refCue.prop || "none", { stage: { x: 0, y: 0 }, ground: { x: cx, y: groundY }, body: { x: cx, y: cy }, head: { x: cx, y: headY }, time: tAudio, frame: frameIdx });'

if old_call not in src:
    print("[ERR] Pemanggilan MB.drawProps tidak ditemukan di master-base/js/core.js", file=sys.stderr)
    sys.exit(1)

core_path.write_text(src.replace(old_call, new_call, 1), encoding="utf-8")
print("[OK] core.js: waktu deterministik diteruskan ke MB.drawProps.")
PY_4B

# 4C. Tambahkan renderer prosedural parkiran, siluet orang kedua, helm, & komen melayang di master-base/js/stage.js
python3 - << 'PY_4C'
import pathlib, sys

stage_path = pathlib.Path("master-base/js/stage.js")
if not stage_path.is_file():
    print("[ERR] master-base/js/stage.js tidak ditemukan", file=sys.stderr)
    sys.exit(1)

src = stage_path.read_text(encoding="utf-8")
if "MB.drawProps" not in src:
    print("[ERR] Simbol MB.drawProps tidak ditemukan di master-base/js/stage.js", file=sys.stderr)
    sys.exit(1)

addon_code = '''
(() => {
  const origDrawProps = MB.drawProps;
  const ink = (w = 3.2, seed = 11, color = "#1d1b19") => ({ width: w, color, amp: 0.85, overshoot: 2.4, seed });

  function drawParkingEnv(ctx, groundY, t) {
    ctx.save();
    // Aspal / lantai parkiran
    ctx.fillStyle = "rgba(86, 90, 102, 0.16)";
    ctx.fillRect(0, groundY - 28, 540, 280);
    MB.drawCleanInkLine(ctx, 18, groundY - 28, 522, groundY - 28, ink(2.6, 101, "rgba(29,27,25,0.45)"));

    // Garis marka parkir perspektif
    ctx.strokeStyle = "rgba(255, 253, 246, 0.78)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(78, groundY - 24); ctx.lineTo(36, groundY + 76);
    ctx.moveTo(452, groundY - 24); ctx.lineTo(498, groundY + 76);
    ctx.stroke();

    // Tiang lampu parkiran & atap kanopi
    MB.drawCleanInkLine(ctx, 64, 210, 64, groundY - 28, ink(4.0, 103, "rgba(29,27,25,0.52)"));
    MB.drawCleanInkLine(ctx, 64, 214, 134, 206, ink(3.4, 107, "rgba(29,27,25,0.52)"));
    ctx.fillStyle = "rgba(255, 236, 153, 0.45)";
    ctx.beginPath(); ctx.ellipse(126, 214, 18, 7, 0, 0, Math.PI * 2); ctx.fill();

    // Siluet motor terparkir di kiri latar
    ctx.fillStyle = "rgba(44, 48, 58, 0.22)";
    ctx.beginPath(); ctx.roundRect(84, groundY - 82, 74, 34, 10); ctx.fill();
    ctx.beginPath(); ctx.arc(98, groundY - 42, 14, 0, Math.PI * 2); ctx.arc(146, groundY - 42, 14, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawSilhouettePerson(ctx, x, y, scale, wavePhase, lookDir, highlight) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = highlight ? "rgba(38, 42, 54, 0.58)" : "rgba(46, 50, 62, 0.34)";
    // Kepala & badan
    ctx.beginPath(); ctx.arc(0, -64, 17, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.roundRect(-20, -44, 40, 68, 14); ctx.fill();
    // Kaki
    ctx.fillRect(-13, 22, 9, 28);
    ctx.fillRect(4, 22, 9, 28);
    // Lengan melambai
    const swing = Math.sin(wavePhase) * 14;
    ctx.strokeStyle = highlight ? "rgba(38, 42, 54, 0.68)" : "rgba(46, 50, 62, 0.42)";
    ctx.lineWidth = 7;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(lookDir * 16, -34);
    ctx.lineTo(lookDir * 34, -56);
    ctx.lineTo(lookDir * 38 + swing, -84);
    ctx.stroke();
    ctx.restore();
  }

  function drawHelmetOnHead(ctx, head, t) {
    const hx = head.x;
    const hy = head.y - 62;
    const tilt = Math.sin(t * 3.4) * 0.04;
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(tilt);

    // Kubah helm
    ctx.fillStyle = "#4a6fa5";
    ctx.strokeStyle = "#1d1b19";
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.arc(0, 4, 66, Math.PI * 0.96, Math.PI * 2.04);
    ctx.quadraticCurveTo(68, 30, 52, 34);
    ctx.lineTo(-52, 34);
    ctx.quadraticCurveTo(-68, 30, -66, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Kaca visor helm bening
    ctx.fillStyle = "rgba(216, 243, 255, 0.72)";
    ctx.beginPath();
    ctx.roundRect(-48, 6, 96, 24, 9);
    ctx.fill();
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // Kilau garis visor
    MB.drawCleanInkLine(ctx, -34, 12, -14, 22, ink(2.2, 131, "rgba(255,255,255,0.85)"));
    // Tali helm
    MB.drawCleanInkLine(ctx, -36, 34, -22, 62, ink(3.0, 137));
    MB.drawCleanInkLine(ctx, 36, 34, 22, 62, ink(3.0, 139));
    ctx.restore();
  }

  function drawFloatingComments(ctx, body, t) {
    const bubbles = [
      { dx: -158, dy: -165, w: 158, h: 42, txt: "eh salah orang ya?", phase: 0.0 },
      { dx: 148, dy: -115, w: 164, h: 42, txt: "malunya tembus atap", phase: 1.7 },
      { dx: -146, dy: -28, w: 154, h: 42, txt: "pura2 benerin helm", phase: 3.1 }
    ];
    ctx.save();
    ctx.font = 'bold 16px "Patrick Hand", cursive';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    bubbles.forEach((b, idx) => {
      const floatY = Math.sin(t * 2.5 + b.phase) * 8;
      const floatX = Math.cos(t * 1.6 + b.phase) * 4;
      const bx = body.x + b.dx + floatX - b.w / 2;
      const by = body.y + b.dy + floatY - b.h / 2;
      ctx.fillStyle = "rgba(255, 253, 246, 0.94)";
      ctx.strokeStyle = "#1d1b19";
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.roundRect(bx, by, b.w, b.h, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#1d1b19";
      ctx.fillText(b.txt, bx + b.w / 2, by + b.h / 2 + 1);
    });
    ctx.restore();
  }

  MB.drawProps = (ctx, registry, propName, anchors) => {
    const t = Number(anchors?.time || 0);
    const groundY = anchors?.ground?.y || 708;
    const body = anchors?.body || { x: 254, y: 542 };
    const head = anchors?.head || { x: 254, y: 505 };

    if (propName === "parkiran_lambaian") {
      drawParkingEnv(ctx, groundY, t);
      drawSilhouettePerson(ctx, 418, groundY - 46, 0.92, t * 6.0, -1, true);
      return;
    }
    if (propName === "parkiran_salah_alamat") {
      drawParkingEnv(ctx, groundY, t);
      // Orang kedua di kanan melambai ke arah orang ketiga di belakang Riko (kiri)
      drawSilhouettePerson(ctx, 424, groundY - 48, 0.90, t * 6.2, -1, true);
      drawSilhouettePerson(ctx, 112, groundY - 44, 0.86, t * 6.2 + 0.8, 1, true);
      // Garis fokus bahwa lambaiannya melewati Riko menuju orang di belakang
      MB.drawCleanInkLine(ctx, 386, groundY - 104, 152, groundY - 98, ink(2.2, 151, "rgba(222,72,62,0.72)"));
      return;
    }
    if (propName === "parkiran_helm") {
      drawParkingEnv(ctx, groundY, t);
      drawSilhouettePerson(ctx, 434, groundY - 50, 0.84, t * 4.5, -1, false);
      drawHelmetOnHead(ctx, head, t);
      return;
    }
    if (propName === "komen_melayang") {
      drawFloatingComments(ctx, body, t);
      return;
    }
    return origDrawProps(ctx, registry, propName, anchors);
  };
})();
'''

if "drawParkingEnv" not in src:
    stage_path.write_text(src.rstrip() + "\n\n" + addon_code.lstrip(), encoding="utf-8")

print("[OK] stage.js: aset kanvas parkiran, siluet orang kedua, helm, & komentar melayang aktif.")
PY_4C

# 4D. Daftarkan prop & palet baru ke pipeline/1_generate_script_vo.py
python3 - << 'PY_4D'
import pathlib, sys

gen_path = pathlib.Path("pipeline/1_generate_script_vo.py")
src = gen_path.read_text(encoding="utf-8")

if "VALID_PROPS" not in src or "VALID_BGS" not in src:
    print("[ERR] VALID_PROPS atau VALID_BGS tidak ditemukan di 1_generate_script_vo.py", file=sys.stderr)
    sys.exit(1)

for pr in ("parkiran_lambaian", "parkiran_salah_alamat", "parkiran_helm"):
    if f'"{pr}"' not in src:
        src = src.replace('"komen_melayang",', f'"komen_melayang",\n    "{pr}",', 1)

if '"parkiran_sore"' not in src:
    src = src.replace('"peach_afternoon",', '"peach_afternoon",\n    "parkiran_sore",', 1)

gen_path.write_text(src, encoding="utf-8")
print("[OK] 1_generate_script_vo.py: prop & latar parkiran terdaftar.")
PY_4D
