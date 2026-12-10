export function getConfig(env) {
  return {
    tgToken: env.TG_TOKEN || env.TELEGRAM_BOT_TOKEN || "",
    ghToken: env.GH_TOKEN || env.GH_PAT || env.GITHUB_PAT || "",
    ghRepo: env.GH_REPO || env.GITHUB_REPO || "jadikancerita/battery1persen-studio",
    allowedIds: String(env.ALLOWED_CHAT_IDS || "").split(",").map(s => s.trim()).filter(Boolean)
  };
}

export function bytesToBase64(buf) {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}

export async function sendTg(tgToken, chatId, text) {
  await fetch(`https://api.telegram.org/bot${tgToken}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text, parse_mode: "Markdown" })
  });
}

export async function checkStateFile(cfg, path) {
  const res = await fetch(`https://api.github.com/repos/${cfg.ghRepo}/contents/${path}?ref=state`, {
    headers: { Authorization: `Bearer ${cfg.ghToken}`, "User-Agent": "battery1persen-worker" }
  });
  if (!res.ok) return null;
  const data = await res.json();
  return data.sha || null;
}

export async function putToStateBranch(cfg, path, base64Content, message) {
  const sha = await checkStateFile(cfg, path);
  const body = { message, content: base64Content, branch: "state" };
  if (sha) body.sha = sha;
  const res = await fetch(`https://api.github.com/repos/${cfg.ghRepo}/contents/${path}`, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${cfg.ghToken}`,
      "Content-Type": "application/json",
      "User-Agent": "battery1persen-worker"
    },
    body: JSON.stringify(body)
  });
  if (!res.ok) throw new Error(`GitHub PUT gagal (${res.status}): ${await res.text()}`);
}

export async function dispatchEpisode(cfg, payload) {
  const res = await fetch(`https://api.github.com/repos/${cfg.ghRepo}/dispatches`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${cfg.ghToken}`,
      "Content-Type": "application/json",
      "User-Agent": "battery1persen-worker"
    },
    body: JSON.stringify({ event_type: "produce_episode", client_payload: payload })
  });
  if (!res.ok) throw new Error(`Dispatch gagal (${res.status}): ${await res.text()}`);
}
