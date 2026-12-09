export default {
  async fetch(req, env) {
    if (req.method !== "POST") return new Response("OK");
    const { message: m } = await req.json().catch(() => ({}));
    if (!m?.chat) return new Response("OK");
    const cid = String(m.chat.id), txt = (m.text || m.caption || "").trim();
    const tgTok = env.TELEGRAM_BOT_TOKEN || env.TG_TOKEN;
    const ghTok = env.GH_TOKEN || env.GITHUB_TOKEN || env.GITHUB_PAT;
    const ghRepo = env.GH_REPO || "jadikancerita/battery1persen-studio";
    const say = t => fetch(`https://api.telegram.org/bot${tgTok}/sendMessage`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: cid, text: t.slice(0, 4000) })
    });
    if (env.ALLOWED_CHAT_IDS && !env.ALLOWED_CHAT_IDS.split(",").map(s => s.trim()).includes(cid)) {
      await say("⛔ Akses ditolak."); return new Response("OK");
    }
    const gh = `https://api.github.com/repos/${ghRepo}`;
    const hd = { Authorization: `Bearer ${ghTok}`, Accept: "application/vnd.github+json", "User-Agent": "cf-bot" };
    const b64 = buf => btoa(Array.from(new Uint8Array(buf), b => String.fromCharCode(b)).join(""));
    const put = async (p, content) => {
      const ex = await fetch(`${gh}/contents/${p}`, { headers: hd });
      const sha = ex.ok ? (await ex.json()).sha : undefined;
      const r = await fetch(`${gh}/contents/${p}`, { method: "PUT", headers: hd, body: JSON.stringify({ message: `bot: ${p}`, content, sha }) });
      if (!r.ok) throw new Error(`GitHub ${r.status}`);
    };
    const run = async payload => {
      const r = await fetch(`${gh}/dispatches`, { method: "POST", headers: hd, body: JSON.stringify({ event_type: "produce_episode", client_payload: { ...payload, chat_id: cid } }) });
      if (r.status !== 204) throw new Error(`Dispatch ${r.status}`);
    };
    try {
      if (/^\/status/i.test(txt)) {
        const d = await (await fetch(`${gh}/actions/workflows/produce-episode.yml/runs?per_page=3`, { headers: hd })).json();
        await say((d.workflow_runs || []).map(x => `${x.status === "completed" ? (x.conclusion === "success" ? "✅" : "❌") : "🔄"} #${x.run_number}: ${x.status}/${x.conclusion || "aktif"}`).join("\n") || "Kosong");
      } else if (m.document && /^\/naskah\s+(\d+)/i.test(txt)) {
        const ep = txt.match(/^\/naskah\s+(\d+)/i)[1].padStart(3, "0"), p = `episodes/ep${ep}/input_script.md`;
        const f = await (await fetch(`https://api.telegram.org/bot${tgTok}/getFile?file_id=${m.document.file_id}`)).json();
        const buf = await (await fetch(`https://api.telegram.org/file/bot${tgTok}/${f.result.file_path}`)).arrayBuffer();
        await say(`📄 File .md Ep.#${ep} diproses...`); await put(p, b64(buf)); await run({ episode_id: ep, topic: `Episode ${ep}`, script_repo_path: p });
      } else if ((m.audio || m.voice) && /^\/vo\s+(\d+)/i.test(txt)) {
        const ep = txt.match(/^\/vo\s+(\d+)/i)[1].padStart(3, "0"), a = m.audio || m.voice, p = `episodes/ep${ep}/input_vo.wav`;
        const f = await (await fetch(`https://api.telegram.org/bot${tgTok}/getFile?file_id=${a.file_id}`)).json();
        const buf = await (await fetch(`https://api.telegram.org/file/bot${tgTok}/${f.result.file_path}`)).arrayBuffer();
        await say(`🎙️ VO Ep.#${ep} diproses...`); await put(p, b64(buf)); await run({ episode_id: ep, topic: `Episode ${ep}`, vo_repo_path: p });
      } else if (/^\/naskah\s+(\d+)\s*([\s\S]+)$/i.test(txt)) {
        const [, rawEp, body] = txt.match(/^\/naskah\s+(\d+)\s*([\s\S]+)$/i);
        const ep = rawEp.padStart(3, "0"), p = `episodes/ep${ep}/input_script.md`;
        await say(`📥 Naskah Ep.#${ep} diterima...`); await put(p, b64(new TextEncoder().encode(body.trim() + "\n"))); await run({ episode_id: ep, topic: `Episode ${ep}`, script_repo_path: p });
      } else if (/^\/produksi\s+(\d+)/i.test(txt)) {
        const ep = txt.match(/^\/produksi\s+(\d+)/i)[1].padStart(3, "0");
        const topic = txt.replace(/^\/produksi\s+\d+\s*/i, "").trim() || "hujan deras lupa angkat jemuran";
        await say(`🎬 Produksi Ep.#${ep} (${topic})...`); await run({ episode_id: ep, topic });
      } else if (/^\/(start|help)/i.test(txt)) {
        await say("Perintah: /naskah 016 <teks>, kirim file .md caption /naskah 016, kirim audio caption /vo 016, /produksi 016 <topik>, /status");
      }
    } catch (e) { await say(`❌ ${e.message}`); }
    return new Response("OK");
  }
};
      
