// Pintu depan Telegram -> GitHub. Bot issue (scripts/github_bot.py) tetap dipakai.
export default {
  async fetch(req, env, ctx) {
    if (req.method !== "POST") return new Response("OK");
    if (!env.WEBHOOK_SECRET || req.headers.get("X-Telegram-Bot-Api-Secret-Token") !== env.WEBHOOK_SECRET) {
      return new Response("Forbidden", { status: 403 });
    }
    const update = await req.json();
    // Balas Telegram segera supaya pesan tidak dikirim ulang (issue tidak dobel)
    ctx.waitUntil(handle(update, env));
    return new Response("OK");
  },
};

const MENU = { inline_keyboard: [[
  { text: "📊 Status", callback_data: "status" },
  { text: "❓ Bantuan", callback_data: "help" },
]] };

const HELP = `Perintah:
/status
/produksi 018 | topik: kipas angin
/naskah 018 (baris berikutnya isi naskah, atau kirim file .md dengan caption ini)
/vo 018 (caption pada audio)`;

async function handle(update, env) {
  const cb = update.callback_query;
  const msg = cb ? cb.message : update.message;
  if (!msg) return;
  const chat = String(msg.chat.id);

  const tg = async (method, body) => {
    const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return r.json();
  };
  const say = (text) => tg("sendMessage", { chat_id: chat, text, reply_markup: MENU });

  if (cb) await tg("answerCallbackQuery", { callback_query_id: cb.id });

  const allowed = (env.ALLOWED_CHAT_IDS || "").split(",").map((x) => x.trim());
  if (!allowed.includes(chat)) return say(`⛔ Akses ditolak. Chat ID Anda: ${chat}`);

  const gh = async (path, method = "GET", body) => {
    const r = await fetch(`https://api.github.com/repos/${env.GITHUB_REPO}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${env.GITHUB_PAT}`,
        Accept: "application/vnd.github+json",
        "User-Agent": "tg-worker",
      },
      body: body && JSON.stringify(body),
    });
    if (!r.ok && !(method === "GET" && r.status === 404)) {
      throw new Error(`GitHub ${r.status} pada ${method} ${path.split("?")[0]}`);
    }
    return r.status === 204 || r.status === 404 ? null : r.json();
  };

  const download = async (fileId) => {
    const info = await tg("getFile", { file_id: fileId });
    if (!info.ok) throw new Error("File gagal diambil (maksimal 20 MB)");
    const r = await fetch(`https://api.telegram.org/file/bot${env.TELEGRAM_BOT_TOKEN}/${info.result.file_path}`);
    return r.arrayBuffer();
  };

  try {
    const text = cb ? `/${cb.data}` : (msg.text || msg.caption || "").trim();

    if (/^\/status\b/i.test(text)) {
      const d = await gh("/actions/runs?per_page=5");
      const lines = (d?.workflow_runs || []).map(
        (r) => `${r.conclusion === "success" ? "✅" : r.conclusion === "failure" ? "❌" : "⏳"} ${r.name} #${r.run_number}: ${r.conclusion || r.status}`
      );
      return say(lines.join("\n") || "Belum ada run.");
    }

    const m = text.match(/^\/(produksi|naskah|vo)(?:@\w+)?\s+(\d+)/i);
    if (!m) return say(HELP);
    const cmd = m[1].toLowerCase();
    const ep = m[2].padStart(3, "0");

    if (cmd === "vo") {
      const audio = msg.voice || msg.audio || msg.document;
      if (!audio) return say("Lampirkan audio dengan caption /vo " + ep);
      const bytes = new Uint8Array(await download(audio.file_id));
      let bin = "";
      for (let i = 0; i < bytes.length; i += 0x8000) {
        bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
      }
      const path = `/contents/episodes/ep${ep}/input_vo.bin`;
      const old = await gh(`${path}?ref=state`);
      await gh(path, "PUT", {
        message: `state(ep${ep}): vo via telegram`,
        content: btoa(bin),
        branch: "state",
        sha: old?.sha,
      });
      await gh("/dispatches", "POST", {
        event_type: "produce_episode",
        client_payload: { episode_id: ep, chat_id: chat },
      });
      return say(`🎙️ Audio Ep. #${ep} tersimpan, render dimulai.`);
    }

    let body = text.replace(/^\/(\w+)@\w+/, "/$1");
    if (cmd === "naskah" && msg.document) {
      const script = new TextDecoder().decode(await download(msg.document.file_id));
      body = `/naskah ${ep}\n${script}`;
    }
    if (cmd === "naskah" && !body.includes("\n")) {
      return say("Isi naskah di baris berikutnya, atau kirim file .md.");
    }
    const issue = await gh("/issues", "POST", { title: `${cmd} ep${ep}`, body });
    return say(`🚀 Ep. #${ep} diteruskan ke GitHub: ${issue.html_url}`);
  } catch (e) {
    return say(`❌ ${e.message}`);
  }
}
