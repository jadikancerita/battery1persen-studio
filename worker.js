export default {
  async fetch(req, env, ctx) {
    if (req.method !== "POST") return new Response("OK");
    if (!env.WEBHOOK_SECRET || req.headers.get("X-Telegram-Bot-Api-Secret-Token") !== env.WEBHOOK_SECRET) {
      return new Response("Forbidden", { status: 403 });
    }
    const update = await req.json();
    ctx.waitUntil(handle(update, env));
    return new Response("OK");
  },
};

const MENU = {
  inline_keyboard: [[
    { text: "📋 Cek Episode", callback_data: "cek_episode" },
    { text: "📊 Status Actions", callback_data: "status" },
  ]],
};

const toB64 = (buf) => {
  const bytes = new Uint8Array(buf);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
};

const fmtWib = (iso) => {
  if (!iso) return "";
  const d = new Date(new Date(iso).getTime() + 7 * 3600 * 1000);
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return `${hh}:${mm} WIB`;
};

const fmtDur = (startIso, endIso) => {
  if (!startIso) return "0d";
  const sec = Math.max(0, Math.round((new Date(endIso || Date.now()) - new Date(startIso)) / 1000));
  return sec < 60 ? `${sec}d` : `${Math.floor(sec / 60)}m ${sec % 60}d`;
};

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
  const say = (text, reply_markup = MENU) => tg("sendMessage", { chat_id: chat, text, reply_markup });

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

  const putStateText = async (path, text, message) => {
    const old = await gh(`${path}?ref=state`);
    const bytes = new TextEncoder().encode(text);
    await gh(path, "PUT", { message, content: toB64(bytes), branch: "state", sha: old?.sha });
  };

  const putStateBin = async (path, arrayBuf, message) => {
    const old = await gh(`${path}?ref=state`);
    await gh(path, "PUT", { message, content: toB64(arrayBuf), branch: "state", sha: old?.sha });
  };

  const getStateText = async (path) => {
    const res = await gh(`${path}?ref=state`);
    if (!res?.content) return null;
    const bin = atob(res.content.replace(/\n/g, ""));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  };

  const getStateJson = async (path) => {
    const txt = await getStateText(path);
    return txt ? JSON.parse(txt) : null;
  };

  const getRunStepInfo = async (runId) => {
    const jd = await gh(`/actions/runs/${runId}/jobs`);
    const steps = jd?.jobs?.[0]?.steps || [];
    const active = steps.find((st) => st.status === "in_progress");
    const failed = steps.find((st) => st.conclusion === "failure");
    return { activeStep: active?.name || "", failedStep: failed?.name || "" };
  };

  const getEpisodeNums = async () => {
    const items = await gh("/contents/episodes?ref=state");
    const nums = (Array.isArray(items) ? items : [])
      .map((x) => x.name.match(/^ep(\d+)$/)?.[1])
      .filter(Boolean)
      .map((n) => parseInt(n, 10))
      .sort((a, b) => a - b);
    const latest = nums.length ? nums[nums.length - 1] : 0;
    return {
      nums,
      latestEp: String(latest).padStart(3, "0"),
      nextEp: String(latest + 1).padStart(3, "0"),
    };
  };

  const triggerRender = async (ep, mode, topic = "") => {
    await putStateText(
      `/contents/episodes/ep${ep}/status.json`,
      JSON.stringify({ episode: ep, stage: mode === "preview" ? "rendering_preview" : "rendering_full", mode }),
      `state(ep${ep}): stage ${mode}`
    );
    await putStateText(
      "/contents/episodes/_active.json",
      JSON.stringify({ ep, stage: mode === "preview" ? "rendering_preview" : "rendering_full" }),
      `state: active ep${ep}`
    );
    await gh("/dispatches", "POST", {
      event_type: "produce_episode",
      client_payload: { episode_id: ep, mode, topic, chat_id: chat },
    });
  };

  const download = async (fileId) => {
    const info = await tg("getFile", { file_id: fileId });
    if (!info.ok) throw new Error("File gagal diambil (maksimal 20 MB)");
    const r = await fetch(`https://api.telegram.org/file/bot${env.TELEGRAM_BOT_TOKEN}/${info.result.file_path}`);
    return r.arrayBuffer();
  };

  try {
    const rawText = cb ? cb.data : (msg.text || msg.caption || "").trim();
    const audio = !cb ? (msg.voice || msg.audio || (msg.document && !/\.md$|\.txt$/i.test(msg.document.file_name || "") ? msg.document : null)) : null;
    const docScript = !cb && msg.document && /\.md$|\.txt$/i.test(msg.document.file_name || "") ? msg.document : null;

    if (rawText === "status" || /^\/status\b/i.test(rawText)) {
      const d = await gh("/actions/runs?per_page=25");
      const runs = d?.workflow_runs || [];
      const prodRuns = runs.filter((r) => (r.path || "").endsWith("/produce-episode.yml")).slice(0, 4);

      const prodLines = [];
      let latestFailed = null;

      for (const r of prodRuns) {
        const title = (r.display_title || r.name || "").replace(/^🎬\s*/, "") || `Run #${r.run_number}`;
        const tStart = r.run_started_at || r.created_at;
        const wib = fmtWib(tStart);
        if (r.status === "in_progress") {
          const { activeStep } = await getRunStepInfo(r.id);
          prodLines.push(`• ⏳ ${title} — Berjalan${activeStep ? ` (${activeStep})` : ""} · ${fmtDur(tStart)} (${wib})`);
        } else if (r.status === "queued") {
          prodLines.push(`• ⏳ ${title} — Antre · ${fmtDur(tStart)} (${wib})`);
        } else if (r.conclusion === "success") {
          prodLines.push(`• ✅ ${title} — Selesai · ${fmtDur(tStart, r.updated_at)} (${wib})`);
        } else if (r.conclusion === "failure") {
          const { failedStep } = await getRunStepInfo(r.id);
          prodLines.push(`• ❌ ${title} — Gagal${failedStep ? ` (${failedStep})` : ""} · ${fmtDur(tStart, r.updated_at)} (${wib})`);
          if (!latestFailed) latestFailed = r;
        } else {
          prodLines.push(`• 🛑 ${title} — Dibatalkan · ${fmtDur(tStart, r.updated_at)} (${wib})`);
        }
      }

      const sysBadge = (suffix, wfName, label) => {
        const sr = runs.find((r) => (r.path || "").endsWith(suffix) || r.name === wfName);
        if (!sr) return `${label} -`;
        const ic = sr.conclusion === "success" ? "✅" : sr.conclusion === "failure" ? "❌" : "⏳";
        return `${label} #${sr.run_number} ${ic}`;
      };
      const sysLine = `⚙️ Sistem: ${sysBadge("/deploy-worker.yml", "Deploy Worker", "Bot")} · ${sysBadge("/golden-test.yml", "Syntax & Contract Guard", "Guard")} · ${sysBadge("/bundle-repo.yml", "Auto Bundle Repo", "Bundle")}`;

      const kbRows = [];
      if (latestFailed) {
        const epMatch = (latestFailed.display_title || latestFailed.name || "").match(/#(\d+)/)?.[1] || "000";
        kbRows.push([{ text: "🔍 Detail Log Error", callback_data: `errlog:${latestFailed.id}:${epMatch}` }]);
      }
      kbRows.push([
        { text: "📋 Cek Episode", callback_data: "cek_episode" },
        { text: "📊 Status Actions", callback_data: "status" },
      ]);

      return say(
        `🎬 Status Produksi Video\n${prodLines.join("\n") || "• Belum ada riwayat produksi."}\n\n${sysLine}`,
        { inline_keyboard: kbRows }
      );
    }

    const cbErrLog = rawText.match(/^errlog:(\d+):(\d+)$/);
    if (cbErrLog) {
      const runId = cbErrLog[1];
      const ep = cbErrLog[2].padStart(3, "0");
      const runInfo = await gh(`/actions/runs/${runId}`);
      const { failedStep } = await getRunStepInfo(runId);
      const errTxt = ep !== "000" ? await getStateText(`/contents/episodes/ep${ep}/error_detail.txt`) : null;
      const snippet = (errTxt || "Catatan error lokal tidak tersedia. Buka tautan log GitHub di bawah.").trim().slice(0, 2800);
      const runUrl = runInfo?.html_url || `https://github.com/${env.GITHUB_REPO}/actions/runs/${runId}`;
      return say(
        `🔍 Detail Error Ep. #${ep}\n• Tahap Gagal: ${failedStep || "Tidak diketahui"}\n• Penyebab:\n${snippet}\n\n🔗 Log Lengkap GitHub:\n${runUrl}`
      );
    }

    if (rawText === "cek_episode" || /^\/(episode|cek)\b/i.test(rawText)) {
      const { nums, latestEp, nextEp } = await getEpisodeNums();
      const recent = nums.slice(-5).reverse();
      const rows = [];
      const stageLabel = {
        completed: "Selesai (Full)",
        preview_ready: "Preview Siap",
        rendering_preview: "Sedang Render Preview",
        rendering_full: "Sedang Render Full",
        waiting_vo: "Menunggu File vo.wav",
        failed: "Gagal",
        cancelled: "Dibatalkan",
        archived: "Tersimpan",
      };
      for (const n of recent) {
        const ep = String(n).padStart(3, "0");
        const st = await getStateJson(`/contents/episodes/ep${ep}/status.json`);
        const stage = st?.stage || "archived";
        const icon = stage === "completed" ? "✅" : stage === "preview_ready" ? "👀" : stage === "failed" ? "❌" : stage === "cancelled" ? "🛑" : "⏳";
        rows.push(`${icon} Ep. #${ep} — ${stageLabel[stage] || stage}`);
      }
      const kb = {
        inline_keyboard: [
          latestEp !== "000" ? [
            { text: `👀 Preview Ep. #${latestEp}`, callback_data: `repreview:${latestEp}` },
            { text: `🚀 Full Ep. #${latestEp}`, callback_data: `approve:${latestEp}` },
          ] : [],
          [
            { text: "📋 Cek Episode", callback_data: "cek_episode" },
            { text: "📊 Status Actions", callback_data: "status" },
          ],
        ].filter((r) => r.length),
      };
      return say(`📂 Daftar Episode Terakhir:\n${rows.join("\n") || "Belum ada episode."}\n\n➕ Episode baru berikutnya: #${nextEp}\nKirim /narasi + skrip + lampiran vo.wav`, kb);
    }

    const cbApprove = rawText.match(/^approve:(\d+)$/);
    if (cbApprove) {
      const ep = cbApprove[1].padStart(3, "0");
      await triggerRender(ep, "full");
      return say(`🚀 Ep. #${ep} · Render Full — Dimulai (1080x1920 30fps + BGM/SFX)...`);
    }

    const cbRepreview = rawText.match(/^repreview:(\d+)$/);
    if (cbRepreview) {
      const ep = cbRepreview[1].padStart(3, "0");
      await triggerRender(ep, "preview");
      return say(`🔄 Ep. #${ep} · Preview — Dimulai ulang...`);
    }

    const cbRevise = rawText.match(/^revise:(\d+)$/);
    if (cbRevise) {
      const ep = cbRevise[1].padStart(3, "0");
      return say(`✏️ Pilih bagian yang ingin direvisi pada Ep. #${ep}:`, {
        inline_keyboard: [
          [
            { text: "📝 Revisi Naskah", callback_data: `rev_script:${ep}` },
            { text: "🎨 Revisi Visual", callback_data: `rev_visual:${ep}` },
          ],
          [
            { text: "🎙️ Revisi Audio", callback_data: `rev_audio:${ep}` },
            { text: "🔄 Render Ulang Preview", callback_data: `repreview:${ep}` },
          ],
        ],
      });
    }

    const cbRevMode = rawText.match(/^rev_(script|visual|audio):(\d+)$/);
    if (cbRevMode) {
      const kind = cbRevMode[1];
      const ep = cbRevMode[2].padStart(3, "0");
      const stage = `revising_${kind}`;
      await putStateText(`/contents/episodes/ep${ep}/status.json`, JSON.stringify({ episode: ep, stage }), `state(ep${ep}): ${stage}`);
      await putStateText("/contents/episodes/_active.json", JSON.stringify({ ep, stage }), `state: active ${stage}`);
      if (kind === "audio") {
        return say(`🎙️ Kirim file vo.wav baru untuk Ep. #${ep} sekarang (naskah lama tetap dipakai).`);
      }
      if (kind === "visual") {
        return say(`🎨 Kirim skrip dengan tag [POSE] [SHOT] [BG] [PROP] yang sudah diperbaiki untuk Ep. #${ep} (audio VO lama tetap dipakai).`);
      }
      return say(`📝 Kirim teks narasi/skrip revisi untuk Ep. #${ep} sekarang (audio VO lama tetap dipakai).`);
    }

    const cbReject = rawText.match(/^reject:(\d+)$/);
    if (cbReject) {
      const ep = cbReject[1].padStart(3, "0");
      const runsData = await gh("/actions/runs?per_page=10");
      for (const r of runsData?.workflow_runs || []) {
        if ((r.path || "").endsWith("/produce-episode.yml") && (r.status === "in_progress" || r.status === "queued")) {
          await gh(`/actions/runs/${r.id}/cancel`, "POST");
        }
      }
      await putStateText(`/contents/episodes/ep${ep}/status.json`, JSON.stringify({ episode: ep, stage: "cancelled" }), `state(ep${ep}): cancelled`);
      await putStateText("/contents/episodes/_active.json", JSON.stringify({ ep, stage: "cancelled" }), `state: active cancelled`);
      return say(`🛑 Ep. #${ep} ditolak & dihentikan. Proses render aktif telah dibatalkan.`);
    }

    const narasiM = rawText.match(/^\/narasi(?:@\w+)?(?:\s+(\d+))?(?:[^\S\r\n]*\r?\n([\s\S]+))?$/i);
    if (narasiM) {
      const { nextEp } = await getEpisodeNums();
      const ep = narasiM[1] ? narasiM[1].padStart(3, "0") : nextEp;
      let scriptBody = (narasiM[2] || "").trim();
      if (docScript) scriptBody = new TextDecoder().decode(await download(docScript.file_id)).trim();

      if (scriptBody) {
        await putStateText(`/contents/episodes/ep${ep}/input_script.md`, scriptBody + "\n", `state(ep${ep}): narasi script`);
      }
      if (audio) {
        await putStateBin(`/contents/episodes/ep${ep}/input_vo.bin`, await download(audio.file_id), `state(ep${ep}): narasi vo`);
        await triggerRender(ep, "preview");
        return say(`🎬 Naskah & VO Ep. #${ep} diterima! Menjalankan Preview...`);
      }
      if (scriptBody) {
        await putStateText(`/contents/episodes/ep${ep}/status.json`, JSON.stringify({ episode: ep, stage: "waiting_vo" }), `state(ep${ep}): waiting_vo`);
        await putStateText("/contents/episodes/_active.json", JSON.stringify({ ep, stage: "waiting_vo" }), `state: active waiting_vo`);
        return say(`📝 Naskah Ep. #${ep} tersimpan! Sekarang kirim lampiran vo.wav untuk memulai Preview.`);
      }
      return say(`Format:\n/narasi\n<isi skrip lengkap>\n+ lampiran vo.wav (bisa dalam 1 pesan atau kirim skrip dulu lalu vo.wav).`);
    }

    const active = await getStateJson("/contents/episodes/_active.json");
    if (active?.ep && audio && ["waiting_vo", "revising_audio"].includes(active.stage) && !/^\/(vo|produksi|naskah)\b/i.test(rawText)) {
      const ep = active.ep;
      await putStateBin(`/contents/episodes/ep${ep}/input_vo.bin`, await download(audio.file_id), `state(ep${ep}): vo attached`);
      await triggerRender(ep, "preview");
      return say(`🎙️ Audio VO untuk Ep. #${ep} diterima! Menjalankan Preview...`);
    }

    if (active?.ep && !audio && ["revising_script", "revising_visual"].includes(active.stage) && !rawText.startsWith("/")) {
      const ep = active.ep;
      const scriptBody = docScript ? new TextDecoder().decode(await download(docScript.file_id)).trim() : rawText;
      if (scriptBody) {
        await putStateText(`/contents/episodes/ep${ep}/input_script.md`, scriptBody + "\n", `state(ep${ep}): ${active.stage}`);
        await triggerRender(ep, "preview");
        return say(`✏️ Revisi Ep. #${ep} disimpan! Menjalankan ulang preview render rendah...`);
      }
    }

    const m = rawText.match(/^\/(produksi|naskah|vo)(?:@\w+)?\s+(\d+)(?:[^\S\r\n]*\|[^\S\r\n]*topik:\s*([^\r\n]+))?(?:[^\S\r\n]*\r?\n([\s\S]+))?$/i);
    if (m) {
      const cmd = m[1].toLowerCase();
      const ep = m[2].padStart(3, "0");
      if (cmd === "vo") {
        if (!audio) return say(`Lampirkan audio dengan caption /vo ${ep}`);
        await putStateBin(`/contents/episodes/ep${ep}/input_vo.bin`, await download(audio.file_id), `state(ep${ep}): vo via telegram`);
        await triggerRender(ep, "preview");
        return say(`🎙️ Audio Ep. #${ep} tersimpan, preview cepat dimulai.`);
      }
      if (cmd === "naskah") {
        const script = docScript ? new TextDecoder().decode(await download(docScript.file_id)).trim() : (m[4] || "").trim();
        if (!script) return say(`Isi naskah di baris berikutnya atau lampirkan file .md.`);
        await putStateText(`/contents/episodes/ep${ep}/input_script.md`, script + "\n", `state(ep${ep}): script via telegram`);
        await triggerRender(ep, "preview");
        return say(`📝 Naskah Ep. #${ep} tersimpan, preview cepat dimulai.`);
      }
      const topic = (m[3] || "").trim();
      await triggerRender(ep, "full", topic);
      return say(`🚀 Render FULL Ep. #${ep} dimulai.`);
    }

    const { nextEp } = await getEpisodeNums();
    return say(`Perintah Utama:\n/narasi (otomatis Ep. #${nextEp})\n<tempel skrip Google VO Generator>\n+ lampiran vo.wav\n\n(Bisa dikirim sekaligus dalam 1 pesan, atau kirim skrip dulu lalu kirim vo.wav di pesan berikutnya.)`);
  } catch (e) {
    return say(`❌ ${e.message}`);
  }
}
