const HELP = `*ROBLOX STORY FLEET — EDGE*
/start — présentation
/aide — liste des commandes
/run F01 <règle> — 10 titres + script original
/titre N — choisir le titre N parmi les 10 proposés
/recheck — réévalue le script avec les règles actuelles
/sonde N — rend N plans au hasard pour juger décor et cadrage (pas de vidéo)
/ancres — 4 plans posés : devant la maison, chambre, salon, au lit
/dehors — 2 plans extérieurs : devant la maison + espace vert
/run F02 — voix et alignement
/run F03 — storyboard et frames three.js
/run F04 — captions, QA, livraison
/gate — livrables à valider
/oui — valider le gate
/non — refuser le gate
/statut — état courant
/budget — coût estimé
/seuil N — seuil d'alerte, 0 désactive
/abort — arrêter le job courant
/langue en | fr | de — obligatoire avant chaque F01
Tout s'exécute sur GitHub Actions.`;

const STAGES = ["F01", "F02", "F03", "F04"];
const LANGUAGES = ["en", "fr", "de"];

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" }
  });
}

async function telegram(method, payload, env) {
  const response = await fetch(
    "https://api.telegram.org/bot" + env.TELEGRAM_BOT_TOKEN + "/" + method,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload)
    }
  );
  return response.json();
}

async function send(text, env, chatId) {
  if (!chatId) return;
  try {
    await telegram("sendMessage", {
      chat_id: chatId,
      text: String(text).slice(0, 3900),
      disable_web_page_preview: true
    }, env);
  } catch (error) {
    return;
  }
}

async function readState(env) {
  try {
    const response = await fetch(
      "https://raw.githubusercontent.com/" + env.GITHUB_REPO + "/main/runs/state.json?t=" + Date.now()
    );
    if (!response.ok) return {};
    const data = await response.json();
    return data && typeof data === "object" && !Array.isArray(data) ? data : {};
  } catch (error) {
    return {};
  }
}

async function sidFor(premise, language) {
  const bytes = new TextEncoder().encode(String(premise) + "|" + String(language));
  const digest = await crypto.subtle.digest("SHA-1", bytes);
  const hex = Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
  return hex.slice(0, 12);
}

async function dispatch(env, inputs) {
  const response = await fetch(
    "https://api.github.com/repos/" + env.GITHUB_REPO + "/actions/workflows/fleet.yml/dispatches",
    {
      method: "POST",
      headers: {
        "authorization": "Bearer " + env.GITHUB_TOKEN,
        "accept": "application/vnd.github+json",
        "content-type": "application/json",
        "user-agent": "roblox-story-fleet-edge"
      },
      body: JSON.stringify({ ref: "main", inputs })
    }
  );
  return response.ok;
}

function inputs(action, extra = {}) {
  return {
    action,
    stage: extra.stage || "",
    sid: extra.sid || "",
    premise: extra.premise || "",
    language: extra.language || "",
    gate_choice: extra.gate_choice || "",
    threshold: extra.threshold === undefined || extra.threshold === null ? "" : String(extra.threshold),
    title: extra.title === undefined || extra.title === null ? "" : String(extra.title),
    frames: extra.frames === undefined || extra.frames === null ? "" : String(extra.frames),
    limit: extra.limit === undefined || extra.limit === null ? "0" : String(extra.limit)
  };
}

function sidOf(state) {
  return state.story_id || state.sid || "";
}

async function started(env, chatId) {
  await send("started\njob lancé sur GitHub Actions.", env, chatId);
}

function statusText(state) {
  const status = state.status || "";
  let etat = "done";
  if (status === "attente") etat = "attente";
  else if (state.busy) etat = "running";
  return "*ROBLOX FLEET — STATUT*\n" +
    "État : " + etat + "\n" +
    "Frégate : " + String(state.current || "aucune") + "\n" +
    "Gate : " + String(state.gate || "ouvert") + "\n" +
    "Langue : " + String(state.language || "non choisie") + "\n" +
    "SID : " + String(sidOf(state) || "aucun") + "\n" +
    "Dernier : " + String(state.last || "aucune").slice(0, 400);
}

function budgetText(state) {
  const total = Number(state.total_usd || 0);
  const runs = Number(state.runs || 0);
  const seuil = Number(state.alert_threshold_usd || 0);
  const ligne = seuil <= 0 ? "alertes désactivées" : "seuil : " + seuil.toFixed(2) + " $";
  return "💳 Budget Roblox Fleet (estimé)\n" +
    "jobs : " + String(runs) + "\n" +
    "coût total : ~" + (Number.isFinite(total) ? total.toFixed(4) : "0.0000") + " $\n" +
    ligne + "\nSolde réel : dashboard GitHub Actions.";
}

function gateText(state, env) {
  const sid = sidOf(state);
  if (!sid) return "Aucun story_id. Lance /run F01 avant /gate.";
  const raw = "https://raw.githubusercontent.com/" + env.GITHUB_REPO + "/main/runs/" + sid;
  const release = "https://github.com/" + env.GITHUB_REPO + "/releases/download/" + sid;
  return "Gate — livrables à valider\n" +
    "Script : " + raw + "/story_" + sid + ".json\n" +
    "Voix : " + raw + "/voice_" + sid + ".json\n" +
    "Storyboard : " + release + "/storyboard_" + sid + ".jpg\n" +
    "Vidéo 9:16 : " + release + "/video_916_" + sid + ".mp4\n" +
    "Vidéo 16:9 : " + release + "/video_169_" + sid + ".mp4\n\n" +
    "Lis le script, puis /oui (test du menton validé) ou /non.";
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";
    const method = request.method.toUpperCase();

    try {
      if ((path === "/" || path === "/health") && method === "GET") {
        // présence des secrets uniquement (jamais de valeur) : diagnostic sans fuite
        const ready = {
          telegram_token: Boolean(env.TELEGRAM_BOT_TOKEN),
          allowed_user: Boolean(env.TELEGRAM_ALLOWED_USER_ID),
          webhook_secret: Boolean(env.TELEGRAM_WEBHOOK_SECRET),
          github_token: Boolean(env.GITHUB_TOKEN),
          github_repo: Boolean(env.GITHUB_REPO),
          register_secret: Boolean(env.REGISTER_SECRET)
        };
        const ok = Object.values(ready).every(Boolean);
        return json({ ok: true, service: "roblox-story-fleet-edge", ready: ok, secrets: ready });
      }

      if (path === "/register" && method === "GET") {
        // fermé par défaut : sans REGISTER_SECRET, personne ne peut repointer le webhook
        if (!env.REGISTER_SECRET || url.searchParams.get("token") !== env.REGISTER_SECRET) {
          return json({ ok: false, error: "unauthorized" }, 401);
        }
        const payload = {
          url: url.origin + "/telegram",
          secret_token: env.TELEGRAM_WEBHOOK_SECRET || ""
        };
        return json(await telegram("setWebhook", payload, env));
      }

      if (path === "/telegram" && method === "POST") {
        if (env.TELEGRAM_WEBHOOK_SECRET &&
            request.headers.get("x-telegram-bot-api-secret-token") !== env.TELEGRAM_WEBHOOK_SECRET) {
          return json({ ok: true });
        }

        let body;
        try {
          body = await request.json();
        } catch (error) {
          return json({ ok: false, error: "invalid json" }, 400);
        }
        if (!body || typeof body !== "object") {
          return json({ ok: false, error: "invalid json" }, 400);
        }

        const message = body.message || body.edited_message || null;
        const callback = body.callback_query || null;
        const fromId = String(
          (message && message.from && message.from.id) ||
          (callback && callback.from && callback.from.id) ||
          ""
        );
        const chatId = String(
          (message && message.chat && message.chat.id) ||
          (callback && callback.message && callback.message.chat && callback.message.chat.id) ||
          fromId
        );

        const allowed = String(env.TELEGRAM_ALLOWED_USER_ID || "")
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean);
        // fermé par défaut : sans whitelist configurée, le bot n'obéit à personne
        if (!allowed.length || !allowed.includes(fromId)) {
          return json({ ok: true });
        }

        let text = "";
        if (message && typeof message.text === "string") {
          text = message.text.trim();
        } else if (callback && typeof callback.data === "string") {
          const gate = /^gate:(oui|non)$/i.exec(callback.data.trim());
          text = gate ? "/" + gate[1].toLowerCase() : callback.data.trim();
        }
        if (callback && callback.id) {
          ctx.waitUntil(
            telegram("answerCallbackQuery", { callback_query_id: callback.id }, env).catch(() => {})
          );
        }
        if (!text) return json({ ok: true });

        const lower = text.toLowerCase();
        const parts = text.split(/\s+/);
        let cached = null;
        const state = async () => {
          if (!cached) cached = await readState(env);
          return cached;
        };

        if (lower === "/start" || lower === "/aide" || lower === "/help") {
          await send(HELP, env, chatId);
          return json({ ok: true });
        }

        if (lower === "/statut" || lower === "/status") {
          await send(statusText(await state()), env, chatId);
          return json({ ok: true });
        }

        if (lower === "/budget") {
          await send(budgetText(await state()), env, chatId);
          return json({ ok: true });
        }

        if (lower === "/gate") {
          await send(gateText(await state(), env), env, chatId);
          return json({ ok: true });
        }

        if (lower.startsWith("/seuil") || lower.startsWith("/limite")) {
          const raw = String(parts[1] || "").replace(",", ".");
          const value = Number(raw);
          if (parts.length < 2 || !Number.isFinite(value)) {
            await send("Usage : /seuil N  |  /seuil 0 pour désactiver", env, chatId);
            return json({ ok: true });
          }
          await dispatch(env, inputs("threshold", { threshold: value }));
          await started(env, chatId);
          return json({ ok: true });
        }

        if (lower.startsWith("/langue")) {
          const choice = String(parts[1] || "").slice(0, 2).toLowerCase();
          if (!LANGUAGES.includes(choice)) {
            await send("Usage : /langue en | fr | de", env, chatId);
            return json({ ok: true });
          }
          await dispatch(env, inputs("langue", { language: choice }));
          await started(env, chatId);
          return json({ ok: true });
        }

        if (lower === "/dehors" || lower === "/exterieur") {
          const current = await state();
          await dispatch(env, inputs("run", { stage: "F03", sid: sidOf(current), outdoor: "1" }));
          await started(env, chatId);
          return json({ ok: true });
        }

        if (lower === "/ancres" || lower === "/ancrage") {
          const current = await state();
          await dispatch(env, inputs("run", { stage: "F03", sid: sidOf(current), anchors: "1" }));
          await started(env, chatId);
          return json({ ok: true });
        }

        if (lower.startsWith("/sonde")) {
          const count = String(parts[1] || "10").replace(/[^0-9,]/g, "") || "10";
          const current = await state();
          await dispatch(env, inputs("run", { stage: "F03", sid: sidOf(current), frames: count }));
          await started(env, chatId);
          return json({ ok: true });
        }

        if (lower === "/recheck" || lower === "/revalide") {
          const current = await state();
          await dispatch(env, inputs("recheck", { sid: sidOf(current) }));
          await started(env, chatId);
          return json({ ok: true });
        }

        if (lower.startsWith("/titre") || lower.startsWith("/title")) {
          const rank = String(parts[1] || "").trim();
          if (!/^\d+$/.test(rank)) {
            await send("Usage : /titre N (1 à 10) après /run F01", env, chatId);
            return json({ ok: true });
          }
          const current = await state();
          await dispatch(env, inputs("title", { sid: sidOf(current), title: rank }));
          await started(env, chatId);
          return json({ ok: true });
        }

        if (lower.startsWith("/run")) {
          const stage = String(parts[1] || "").toUpperCase();
          if (!STAGES.includes(stage)) {
            await send("Usage : /run F01 <règle> | /run F02 | F03 | F04", env, chatId);
            return json({ ok: true });
          }
          const premise = parts.slice(2).join(" ").trim();
          if (stage === "F01" && !premise) {
            await send("Usage : /run F01 <règle>", env, chatId);
            return json({ ok: true });
          }
          const current = await state();
          const language = String(current.language || "");
          const sid = stage === "F01" ? await sidFor(premise, language) : sidOf(current);
          await dispatch(env, inputs("run", { stage, sid, premise, language }));
          await started(env, chatId);
          return json({ ok: true });
        }

        if (["/oui", "oui", "/non", "non"].includes(lower)) {
          const current = await state();
          await dispatch(env, inputs("gate", {
            sid: sidOf(current),
            gate_choice: lower.replace("/", "")
          }));
          await started(env, chatId);
          return json({ ok: true });
        }

        if (["/abort", "/stop"].includes(lower)) {
          const current = await state();
          await dispatch(env, inputs("abort", { sid: sidOf(current) }));
          await started(env, chatId);
          return json({ ok: true });
        }

        if (!text.startsWith("/")) {
          const current = await state();
          await dispatch(env, inputs("rule", {
            sid: sidOf(current),
            premise: text,
            language: String(current.language || "")
          }));
          await started(env, chatId);
          return json({ ok: true });
        }

        await send("Commande inconnue. Tape /aide.", env, chatId);
        return json({ ok: true });
      }

      return json({ ok: true });
    } catch (error) {
      return json({ ok: true });
    }
  }
};
