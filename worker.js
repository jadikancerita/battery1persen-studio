export default {
  async fetch(req, env) {
    if (req.method !== "POST") return new Response("OK");
    if (!env.WEBHOOK_SECRET || req.headers.get("X-Telegram-Bot-Api-Secret-Token") !== env.WEBHOOK_SECRET) {
      return new Response("Forbidden", { status: 403 });
    }
    const { message: m } = await req.json().catch(() => ({}));
    if (!m?.chat) return new Response("OK");

    const cid = String(m.chat.id);
    const txt = (m.text || m.caption || "").trim();
    const tgTok = env.TELEGRAM_BOT_TOKEN || env.TG_TOKEN;
    const ghTok = env.GITHUB_PAT || env.GH_TOKEN || env.GITHUB_TOKEN;
    const ghRepo = env.GH_REPO || "jadikancerita/battery1persen-studio";

    const say = (t) =>
      fetch(`https://api.telegram.org/bot${tgTok}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: cid, text: t.slice(0, 4000) }),
      });

    const allowed = (env.ALLOWED_CHAT_IDS || "").split(",").map((x) => x.trim()).filter(Boolean);
    if (!allowed.includes(cid)) {
      await say(`⛔ Akses ditolak. Chat ID Anda: ${cid}`);
      return new Response("OK");
    }

    const gh = `https://api.github.com/repos/${ghRepo}`;
    const branch = "data"; // input bot, terpisah dari kode di main
    const hd = {
      Authorization: `Bearer ${ghTok}`,
      Accept: "application/vnd.github+json",
      "User-Agent": "cf-bot",
    };

    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const b64 = (buf) => {
      const bytes = new Uint8Array(buf);
      let bin = "";
      for (let i = 0; i < bytes.length; i += 0x8000) {
        bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      }
      return btoa(bin);
    };
    const txtB64 = (s) => b64(new TextEncoder().encode(s).buffer);

    const getTextFile = async (p) => {
      const r = await fetch(`${gh}/contents/${p}?ref=${branch}`, { headers: hd });
      if (!r.ok) return null;
      const d = await r.json();
      return d.content ? atob(d.content.replace(/\n/g, "")).trim() : null;
    };

    const put = async (p, content) => {
      const ex = await fetch(`${gh}/contents/${p}?ref=${branch}`, { headers: hd });
      const sha = ex.ok ? (await ex.json()).sha : undefined;
      const r = await fetch(`${gh}/contents/${p}`, {
        method: "PUT",
        headers: hd,
        body: JSON.stringify({ message: `bot: ${p}`, content, sha, branch }),
      });
      if (!r.ok) throw new Error(`GitHub upload gagal (${r.status})`);
    };

    const dlTg = async (fileId) => {
      const f = await (await fetch(`https://api.telegram.org/bot${tgTok}/getFile?file_id=${fileId}`)).json();
      if (!f.ok) throw new Error("Gagal membaca file Telegram.");
      return await (await fetch(`https://api.telegram.org/file/bot${tgTok}/${f.result.file_path}`)).arrayBuffer();
    };

    const run = async (payload) => {
      const r = await fetch(`${gh}/dispatches`, {
        method: "POST",
        headers: hd,
        body: JSON.stringify({ event_type: "produce_episode", client_payload: { ...payload, chat_id: cid } }),
      });
      if (r.status !== 204) throw new Error(`Dispatch gagal (${r.status})`);
    };

    const docName = (m.document?.file_name || "").toLowerCase();
    const isAudioDoc = Boolean(m.document && /\.(wav|mp3|ogg|m4a|flac)$/.test(docName));
    const isMdDoc = Boolean(m.document && !isAudioDoc && /\.(md|txt)$/.test(docName));
    const audioObj = m.audio || m.voice || (isAudioDoc ? m.document : null);

    try {
      if (/^\/status(?:@\w+)?$/i.test(txt)) {
        const d = await (await fetch(`${gh}/actions/workflows/produce-episode.yml/runs?per_page=3`, { headers: hd })).json();
        await say(
          (d.workflow_runs || [])
            .map((x) => `${x.status === "completed" ? (x.conclusion === "success" ? "✅" : "❌") : "🔄"} #${x.run_number}: ${x.status}/${x.conclusion || "aktif"}`)
            .join("\n") || "Belum ada riwayat produksi."
        );
        return new Response("OK");
      }

      // KASUS 1: 1 Pesan Tunggal = File Audio (.wav) + Caption "/naskah 016 <isi naskah>"
      const mAudioWithScript = audioObj && txt.match(/^\/naskah(?:@\w+)?\s+(\d+)\s+([\s\S]+)$/i);
      if (mAudioWithScript) {
        const ep = mAudioWithScript[1].padStart(3, "0");
        const body = mAudioWithScript[2].trim();
        const sPath = `episodes/ep${ep}/input_script.md`;
        const vPath = `episodes/ep${ep}/input_vo.wav`;
        await say(`🎬 Naskah + Audio Riko Ep.#${ep} diterima sekaligus. Mulai render v6...`);
        const buf = await dlTg(audioObj.file_id);
        await put(sPath, txtB64(body + "\n"));
        await put(vPath, b64(buf));
        await put("episodes/.latest_ep", txtB64(ep));
        await run({ episode_id: ep, topic: `Episode ${ep}`, script_repo_path: sPath, vo_repo_path: vPath });
        return new Response("OK");
      }

      // KASUS 2: File Naskah (.md) dengan caption "/naskah 016" atau pasangan media group
      if (isMdDoc) {
        if (m.media_group_id && !txt) await sleep(600);
        const epMatch = txt.match(/^\/(?:naskah|produksi)(?:@\w+)?\s+(\d+)/i);
        const ep = epMatch ? epMatch[1].padStart(3, "0") : await getTextFile("episodes/.latest_ep");
        if (!ep) {
          await say("⚠️ Sertakan nomor episode pada file .md, contoh caption: /naskah 016");
          return new Response("OK");
        }
        const sPath = `episodes/ep${ep}/input_script.md`;
        const buf = await dlTg(m.document.file_id);
        await put(sPath, b64(buf));
        await put("episodes/.latest_ep", txtB64(ep));
        if (!m.media_group_id) {
          await say(`📄 Naskah .md Ep.#${ep} tersimpan. Kirim file audio Riko (.wav/.mp3) ke sini untuk mulai render.`);
        }
        return new Response("OK");
      }

      // KASUS 3: File Audio Riko (.wav/.mp3) — baik ber-caption (/vo 016 / /naskah 016), pasangan album (.md + .wav), maupun tanpa caption
      if (audioObj) {
        if (m.media_group_id) await sleep(1600);
        const epMatch = txt.match(/^\/(?:vo|naskah|produksi)(?:@\w+)?\s+(\d+)/i);
        const ep = epMatch ? epMatch[1].padStart(3, "0") : await getTextFile("episodes/.latest_ep");
        if (!ep) {
          await say("⚠️ Nomor episode belum ditemukan. Kirim /naskah 016 dulu atau beri caption /vo 016 pada audio.");
          return new Response("OK");
        }
        const sPath = `episodes/ep${ep}/input_script.md`;
        const vPath = `episodes/ep${ep}/input_vo.wav`;
        const hasScript = await getTextFile(sPath);
        if (!hasScript) {
          await say(`⚠️ Naskah Ep.#${ep} belum ada. Kirim /naskah ${ep} <isi naskah> terlebih dahulu.`);
          return new Response("OK");
        }
        await say(`🎙️ Audio Riko Ep.#${ep} dipasangkan dengan naskah. Mulai render v6...`);
        const buf = await dlTg(audioObj.file_id);
        await put(vPath, b64(buf));
        await run({ episode_id: ep, topic: `Episode ${ep}`, script_repo_path: sPath, vo_repo_path: vPath });
        return new Response("OK");
      }

      // KASUS 4: Teks Naskah "/naskah 016 <isi naskah>" (Menyimpan naskah & menunggu audio Riko tanpa error prematur)
      const mTextScript = txt.match(/^\/naskah(?:@\w+)?\s+(\d+)\s*([\s\S]+)$/i);
      if (mTextScript) {
        const ep = mTextScript[1].padStart(3, "0");
        const body = mTextScript[2].trim();
        const sPath = `episodes/ep${ep}/input_script.md`;
        await put(sPath, txtB64(body + "\n"));
        await put("episodes/.latest_ep", txtB64(ep));
        await say(`📥 Naskah Ep.#${ep} tersimpan. Kirim audio Riko (.wav/.mp3) ke sini sekarang (tanpa caption juga langsung diproses).`);
        return new Response("OK");
      }

      if (/^\/(start|help)(?:@\w+)?$/i.test(txt)) {
        await say(
          "Cara Pakai (Mode Suara Riko):\n" +
            "• Sekali kirim: lampirkan .md + .wav bersamaan dengan caption /naskah 016\n" +
            "• Atau lampirkan .wav dengan caption /naskah 016 <isi naskah>\n" +
            "• Atau kirim /naskah 016 <isi naskah> dulu, lalu kirim file .wav\n" +
            "• /status — cek progres render aktif"
        );
      }
    } catch (e) {
      await say(`❌ ${e.message}`);
    }
    return new Response("OK");
  },
};
