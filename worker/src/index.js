import {
  getConfig, bytesToBase64, sendTg,
  checkStateFile, putToStateBranch, dispatchEpisode
} from "./github.js";

async function downloadTgFile(tgToken, fileId) {
  const meta = await (await fetch(`https://api.telegram.org/bot${tgToken}/getFile?file_id=${fileId}`)).json();
  if (!meta.ok) throw new Error("Gagal mengambil metadata file Telegram");
  const fileRes = await fetch(`https://api.telegram.org/file/bot${tgToken}/${meta.result.file_path}`);
  return await fileRes.arrayBuffer();
}

export default {
  async fetch(req, env) {
    if (req.method !== "POST") return new Response("OK - battery1persen worker active");
    const cfg = getConfig(env);
    const upd = await req.json();
    const msg = upd.message || {};
    const chatId = msg.chat?.id;
    if (!chatId) return new Response("OK");
    if (cfg.allowedIds.length && !cfg.allowedIds.includes(String(chatId))) return new Response("Forbidden", { status: 403 });

    const text = (msg.text || "").trim();
    const cap = (msg.caption || "").trim();

    try {
      if (/^\/(start|help)\b/i.test(text)) {
        await sendTg(cfg.tgToken, chatId,
          "*Perintah Bot battery1persen:*\n" +
          "• `/produksi 018 | topik: cerita`\n" +
          "• `/naskah 018` + isi teks atau file `.md`\n" +
          "• Kirim audio/voice + caption `/vo 018`\n" +
          "• `/status` — cek 5 run terakhir GitHub Actions");
        return new Response("OK");
      }

      if (/^\/status\b/i.test(text)) {
        const r = await fetch(`https://api.github.com/repos/${cfg.ghRepo}/actions/runs?per_page=5`, {
          headers: { Authorization: `Bearer ${cfg.ghToken}`, "User-Agent": "battery1persen-worker" }
        });
        const runs = (await r.json()).workflow_runs || [];
        const lines = runs.map(x => `• *${x.name}*: \`${x.conclusion || x.status}\``).join("\n") || "Belum ada run.";
        await sendTg(cfg.tgToken, chatId, `*Status GitHub Actions:*\n${lines}`);
        return new Response("OK");
      }

      const mProd = text.match(/^\/produksi\s+(\d+)\s*\|\s*topik:\s*(.+)$/i);
      if (mProd) {
        const ep = mProd[1].padStart(3, "0");
        await dispatchEpisode(cfg, { episode_id: ep, topic: mProd[2].trim(), has_script: false, has_vo: false, chat_id: String(chatId) });
        await sendTg(cfg.tgToken, chatId, `🚀 Ep. #${ep} dijadwalkan dari topik.`);
        return new Response("OK");
      }

      const mTxt = text.match(/^\/naskah\s+(\d+)\s*\n([\s\S]+)$/i);
      if (mTxt) {
        const ep = mTxt[1].padStart(3, "0");
        const b64 = bytesToBase64(new TextEncoder().encode(mTxt[2].trim()));
        await putToStateBranch(cfg, `episodes/ep${ep}/input_script.md`, b64, `state(ep${ep}): upload script`);
        const hasVo = Boolean(await checkStateFile(cfg, `episodes/ep${ep}/input_vo.bin`));
        await dispatchEpisode(cfg, { episode_id: ep, topic: "", has_script: true, has_vo: hasVo, chat_id: String(chatId) });
        await sendTg(cfg.tgToken, chatId, `📝 Naskah Ep. #${ep} tersimpan di \`state\` & diproses.`);
        return new Response("OK");
      }

      const doc = msg.document;
      if (doc && /^\/naskah\s+(\d+)/i.test(cap)) {
        const ep = cap.match(/^\/naskah\s+(\d+)/i)[1].padStart(3, "0");
        const buf = await downloadTgFile(cfg.tgToken, doc.file_id);
        await putToStateBranch(cfg, `episodes/ep${ep}/input_script.md`, bytesToBase64(buf), `state(ep${ep}): upload .md`);
        const hasVo = Boolean(await checkStateFile(cfg, `episodes/ep${ep}/input_vo.bin`));
        await dispatchEpisode(cfg, { episode_id: ep, topic: "", has_script: true, has_vo: hasVo, chat_id: String(chatId) });
        await sendTg(cfg.tgToken, chatId, `📄 File naskah Ep. #${ep} tersimpan di \`state\` & diproses.`);
        return new Response("OK");
      }

      const aud = msg.audio || msg.voice || (doc && /\.(wav|mp3|ogg|m4a)$/i.test(doc.file_name || "") ? doc : null);
      if (aud && /^\/vo\s+(\d+)/i.test(cap)) {
        const ep = cap.match(/^\/vo\s+(\d+)/i)[1].padStart(3, "0");
        const buf = await downloadTgFile(cfg.tgToken, aud.file_id);
        await putToStateBranch(cfg, `episodes/ep${ep}/input_vo.bin`, bytesToBase64(buf), `state(ep${ep}): upload vo`);
        const hasScript = Boolean(await checkStateFile(cfg, `episodes/ep${ep}/input_script.md`));
        await dispatchEpisode(cfg, { episode_id: ep, topic: "", has_script: hasScript, has_vo: true, chat_id: String(chatId) });
        await sendTg(cfg.tgToken, chatId, `🎙️ Audio VO Ep. #${ep} tersimpan di \`state\` & diproses.`);
      }
    } catch (err) {
      await sendTg(cfg.tgToken, chatId, `❌ Error Worker: \`${err.message}\``);
    }
    return new Response("OK");
  }
};
