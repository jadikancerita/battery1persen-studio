export default {
  async fetch(req, env) {
    if (req.method !== "POST") {
      return new Response("battery1persen Cloudflare Bot Webhook Active", { status: 200 });
    }

    let upd;
    try {
      upd = await req.json();
    } catch {
      return new Response("OK", { status: 200 });
    }

    const msg = upd.message;
    if (!msg || !msg.chat) return new Response("OK", { status: 200 });

    const chatId = String(msg.chat.id);
    const text = (msg.text || msg.caption || "").trim();

    const tgSend = async (msgText) => {
      await fetch(`https://api.telegram.org/bot${env.TG_TOKEN}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: chatId, text: msgText.slice(0, 4000) }),
      });
    };

    // Validasi Whitelist Chat ID (jika diisi di Secrets)
    if (env.ALLOWED_CHAT_IDS) {
      const allowed = env.ALLOWED_CHAT_IDS.split(",").map((s) => s.trim()).filter(Boolean);
      if (allowed.length > 0 && !allowed.includes(chatId)) {
        await tgSend("⛔ Akses ditolak: Chat ID tidak terdaftar.");
        return new Response("OK", { status: 200 });
      }
    }

    const ghApi = `https://api.github.com/repos/${env.GH_REPO}`;
    const ghHeaders = {
      Authorization: `Bearer ${env.GH_TOKEN}`,
      Accept: "application/vnd.github+json",
      "Content-Type": "application/json",
      "User-Agent": "battery1persen-cf-worker",
      "X-GitHub-Api-Version": "2022-11-28",
    };

    const bytesToBase64 = (arrayBuffer) => {
      const bytes = new Uint8Array(arrayBuffer);
      let binary = "";
      for (let i = 0; i < bytes.length; i += 0x8000) {
        binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      }
      return btoa(binary);
    };

    const textToBase64 = (str) => bytesToBase64(new TextEncoder().encode(str).buffer);

    const downloadTgFile = async (fileId) => {
      const rInfo = await fetch(`https://api.telegram.org/bot${env.TG_TOKEN}/getFile?file_id=${fileId}`);
      const info = await rInfo.json();
      if (!info.ok) throw new Error("Gagal mengambil info file Telegram.");
      const rBin = await fetch(`https://api.telegram.org/file/bot${env.TG_TOKEN}/${info.result.file_path}`);
      if (!rBin.ok) throw new Error(`Gagal mengunduh file Telegram (${rBin.status}).`);
      return await rBin.arrayBuffer();
    };

    const repoFileExists = async (repoPath) => {
      const r = await fetch(`${ghApi}/contents/${repoPath}`, { headers: ghHeaders });
      return r.status === 200;
    };

    const uploadRepoBase64 = async (repoPath, b64Content, commitMsg) => {
      const url = `${ghApi}/contents/${repoPath}`;
      let sha;
      const rGet = await fetch(url, { headers: ghHeaders });
      if (rGet.status === 200) {
        const existing = await rGet.json();
        sha = existing.sha;
      }
      const body = { message: commitMsg, content: b64Content, branch: "main" };
      if (sha) body.sha = sha;

      const rPut = await fetch(url, {
        method: "PUT",
        headers: ghHeaders,
        body: JSON.stringify(body),
      });
      if (!rPut.ok) {
        const errTxt = await rPut.text();
        throw new Error(`GitHub upload gagal (${rPut.status}): ${errTxt.slice(0, 180)}`);
      }
    };

    const triggerDispatch = async (payload) => {
      const r = await fetch(`${ghApi}/dispatches`, {
        method: "POST",
        headers: ghHeaders,
        body: JSON.stringify({ event_type: "produce_episode", client_payload: payload }),
      });
      if (r.status !== 204) {
        const errTxt = await r.text();
        throw new Error(`GitHub dispatch gagal (${r.status}): ${errTxt.slice(0, 180)}`);
      }
    };

    try {
      // 1. Cek status render: /status
      if (/^\/status(?:@\w+)?$/i.test(text)) {
        const r = await fetch(`${ghApi}/actions/workflows/produce-episode.yml/runs?per_page=3`, { headers: ghHeaders });
        const data = await r.json();
        const runs = data.workflow_runs || [];
        if (runs.length === 0) {
          await tgSend("Belum ada riwayat produksi di GitHub Actions.");
          return new Response("OK", { status: 200 });
        }
        const lines = ["📊 Status Produksi Terakhir:"];
        for (let i = 0; i < runs.length; i++) {
          const run = runs[i];
          const st = run.status;
          const conc = run.conclusion || "berjalan";
          const icon = st !== "completed" ? "🔄" : conc === "success" ? "✅" : "❌";
          let stepInfo = "";
          if (i === 0 && st !== "completed" && run.jobs_url) {
            const jRes = await fetch(run.jobs_url, { headers: ghHeaders });
            const jData = await jRes.json();
            for (const job of jData.jobs || []) {
              const active = (job.steps || []).find((s) => s.status === "in_progress");
              if (active) stepInfo = ` → Step: ${active.name}`;
            }
          }
          lines.push(`${icon} Run #${run.run_number} (${run.event}): ${st} / ${conc}${stepInfo}`);
        }
        await tgSend(lines.join("\n"));
        return new Response("OK", { status: 200 });
      }

      // 2. Upload dokumen .md dengan caption /naskah 016
      if (msg.document && /^\/naskah(?:@\w+)?\s+(\d+)/i.test(text)) {
        const ep = text.match(/^\/naskah(?:@\w+)?\s+(\d+)/i)[1].padStart(3, "0");
        const buf = await downloadTgFile(msg.document.file_id);
        const rawMd = new TextDecoder("utf-8").decode(buf).trim();
        const titleM = rawMd.match(/^#\s*EPISODE\s*\d+\s*[—–-]\s*(.+)$/im);
        const topic = titleM ? titleM[1].trim() : `Episode ${ep}`;
        const repoScriptPath = `episodes/ep${ep}/input_script.md`;

        await tgSend(`📄 File .md Ep. #${ep} diterima. Mengunggah & memicu render v6...`);
        await uploadRepoBase64(repoScriptPath, textToBase64(rawMd + "\n"), `chore(ep${ep}): upload .md via cloudflare`);
        await triggerDispatch({
          episode_id: ep,
          topic,
          script_repo_path: repoScriptPath,
          chat_id: chatId,
        });
        return new Response("OK", { status: 200 });
      }

      // 3. Upload audio / voice note dengan caption /vo 016
      const audioObj = msg.audio || msg.voice;
      if (audioObj && /^\/vo(?:@\w+)?\s+(\d+)/i.test(text)) {
        const ep = text.match(/^\/vo(?:@\w+)?\s+(\d+)/i)[1].padStart(3, "0");
        const fname = audioObj.file_name || (msg.voice ? "voice.ogg" : "vo.wav");
        const dotIdx = fname.lastIndexOf(".");
        const ext = dotIdx !== -1 ? fname.slice(dotIdx).toLowerCase() : ".wav";
        const repoVoPath = `episodes/ep${ep}/input_vo${ext}`;
        const repoScriptPath = `episodes/ep${ep}/input_script.md`;

        await tgSend(`🎙️ Audio VO Ep. #${ep} diterima. Mengunggah & memicu sinkronisasi ASR + render v6...`);
        const voBuf = await downloadTgFile(audioObj.file_id);
        await uploadRepoBase64(repoVoPath, bytesToBase64(voBuf), `chore(ep${ep}): upload custom vo via cloudflare`);

        const payload = {
          episode_id: ep,
          topic: `Episode ${ep}`,
          vo_repo_path: repoVoPath,
          chat_id: chatId,
        };
        if (await repoFileExists(repoScriptPath)) {
          payload.script_repo_path = repoScriptPath;
        }
        await triggerDispatch(payload);
        return new Response("OK", { status: 200 });
      }

      // 4. Teks naskah langsung: /naskah 016 <isi naskah>
      const mNaskah = text.match(/^\/naskah(?:@\w+)?\s+(\d+)\s*([\s\S]+)$/i);
      if (mNaskah) {
        const ep = mNaskah[1].padStart(3, "0");
        const scriptBody = mNaskah[2].trim();
        const titleM = scriptBody.match(/^#\s*EPISODE\s*\d+\s*[—–-]\s*(.+)$/im);
        const topic = titleM ? titleM[1].trim() : `Episode ${ep}`;
        const repoScriptPath = `episodes/ep${ep}/input_script.md`;

        await tgSend(`📥 Naskah Ep. #${ep} diterima (Cloudflare 24/7). Memicu render v6 di GitHub Actions...`);
        await uploadRepoBase64(repoScriptPath, textToBase64(scriptBody + "\n"), `chore(ep${ep}): upload script via cloudflare`);
        await triggerDispatch({
          episode_id: ep,
          topic,
          script_repo_path: repoScriptPath,
          chat_id: chatId,
        });
        return new Response("OK", { status: 200 });
      }

      // 5. Topik otomatis: /produksi 016 <topik>
      const mProd = text.match(/^\/produksi(?:@\w+)?\s+(\d+)(?:\s*(?:\|\s*topik:\s*)?(.+))?$/i);
      if (mProd) {
        const ep = mProd[1].padStart(3, "0");
        const topic = (mProd[2] || "hujan deras lupa angkat jemuran").trim();
        await tgSend(`🎬 Memicu produksi otomatis Ep. #${ep} (${topic})...`);
        await triggerDispatch({
          episode_id: ep,
          topic,
          chat_id: chatId,
        });
        return new Response("OK", { status: 200 });
      }

      // 6. Bantuan: /start atau /help
      if (/^\/(start|help)(?:@\w+)?$/i.test(text)) {
        await tgSend(
          "Bot battery1persen (Cloudflare 24/7) siap:\n" +
          "1. /naskah 016 # EPISODE 016 — JUDUL\\n<isi naskah>\n" +
          "2. Lampirkan file .md dengan caption /naskah 016\n" +
          "3. Lampirkan audio/voice dengan caption /vo 016\n" +
          "4. /produksi 016 <topik otomatis>\n" +
          "5. /status — cek progres render di GitHub Actions"
        );
      }
    } catch (err) {
      await tgSend(`❌ Error Bot: ${err.message}`);
    }

    return new Response("OK", { status: 200 });
  },
};
