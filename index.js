"use strict";

const bedrock = require("bedrock-protocol");
const express = require("express");
const config = require("./settings.json");
const { addLog: log, getLogs } = require("./logger");
const { scheduleLeave } = require("./leaveRejoin");

// ------------------------------------------------------------
// State + logging
// ------------------------------------------------------------
const state = {
  connected: false,
  startTime: Date.now(),
  reconnectAttempts: 0,
  lastConnect: null,
};

let client = null;
let runtimeEntityId = null;
let intervals = [];
let reconnectTimer = null;
let connectTimer = null;
let leaveTimer = null;
let stopped = false;

function clearAll() {
  intervals.forEach(clearInterval);
  intervals = [];
  if (connectTimer) clearTimeout(connectTimer);
  connectTimer = null;
  if (leaveTimer) clearTimeout(leaveTimer);
  leaveTimer = null;
}

function sendChat(message) {
  if (!client || !state.connected) return;
  try {
    client.queue("text", {
      type: "chat",
      needs_translation: false,
      source_name: client.username,
      xuid: "",
      platform_chat_id: "",
      message,
      filtered_message: "",
    });
  } catch (e) {
    log(`[Chat] Error: ${e.message}`);
  }
}

function swingArm() {
  if (!client || !state.connected || runtimeEntityId === null) return;
  try {
    client.queue("animate", {
      action_id: "swing_arm",
      runtime_entity_id: runtimeEntityId,
    });
  } catch (e) {
    log(`[Swing] Error: ${e.message}`);
  }
}

// ------------------------------------------------------------
// Connection + reconnect
// ------------------------------------------------------------
function scheduleReconnect(reason) {
  if (stopped || !config.utils["auto-reconnect"] || reconnectTimer) return;
  state.reconnectAttempts++;
  const min = config.utils["reconnect-min-delay"];
  const max = config.utils["reconnect-max-delay"];
  const delay = Math.min(min * 2 ** Math.min(state.reconnectAttempts - 1, 6), max);
  log(`[Reconnect] ${reason} - retrying in ${Math.round(delay / 1000)}s (attempt ${state.reconnectAttempts})`);
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    createBot();
  }, delay);
}

function onDown(reason) {
  const wasUp = state.connected;
  state.connected = false;
  clearAll();
  if (client) {
    try { client.removeAllListeners(); client.close(); } catch (_) {}
    client = null;
  }
  if (wasUp) log(`[Bot] Disconnected: ${reason}`);
  scheduleReconnect(reason);
}

function createBot() {
  if (stopped || client) return;
  const opts = {
    host: config.server.ip,
    port: config.server.port,
    username: config["bot-account"].username,
    offline: config["bot-account"].offline !== false,
    // skipPing helps with some hosts that don't answer pings reliably
    skipPing: false,
  };
  if (config.server.version) opts.version = config.server.version;

  log(`[Bot] Connecting to ${opts.host}:${opts.port} as ${opts.username} (version ${opts.version || "auto"})`);

  try {
    client = bedrock.createClient(opts);
  } catch (e) {
    client = null;
    log(`[Bot] createClient failed: ${e.message}`);
    return scheduleReconnect("create-error");
  }

  connectTimer = setTimeout(() => {
    if (!state.connected) {
      log("[Bot] Connection timeout - no spawn received");
      onDown("timeout");
    }
  }, config.utils["connect-timeout"]);

  client.on("start_game", (packet) => {
    runtimeEntityId = packet.runtime_entity_id;
  });

  client.on("spawn", () => {
    if (state.connected) return;
    state.connected = true;
    state.reconnectAttempts = 0;
    state.lastConnect = Date.now();
    if (connectTimer) clearTimeout(connectTimer);
    log("[Bot] Spawned on server");

    const chat = config.utils["chat-messages"];
    if (chat.enabled && chat.messages.length) {
      let i = 0;
      intervals.push(setInterval(() => {
        sendChat(chat.messages[i]);
        i = (i + 1) % chat.messages.length;
      }, chat["repeat-delay"] * 1000));
    }

    const lr = config.utils["leave-rejoin"];
    if (lr && lr.enabled) {
      const r = scheduleLeave(lr["min-stay"], lr["max-stay"], () => onDown("scheduled leave"));
      leaveTimer = r.timer;
      log(`[LeaveRejoin] Will leave in ${Math.round(r.stayTime / 1000)}s`);
    }

    const swing = config.utils["swing-arm"];
    if (swing.enabled) intervals.push(setInterval(swingArm, swing.interval));
  });

  client.on("text", (p) => {
    if (p.type === "chat" && p.source_name && p.source_name !== client.username) {
      log(`[Chat] <${p.source_name}> ${p.message}`);
    }
  });

  client.on("disconnect", (p) => onDown(`kicked: ${p && p.message ? p.message : "unknown"}`));
  client.on("close", () => onDown("connection closed"));
  client.on("error", (e) => {
    log(`[Bot] Error: ${e && e.message ? e.message : e}`);
    onDown("error");
  });
}

// ------------------------------------------------------------
// Dashboard (also keeps free hosts like Render awake)
// ------------------------------------------------------------
if (config.dashboard.enabled) {
  const app = express();
  const PORT = process.env.PORT || 5000;

  app.get("/ping", (req, res) => res.send("pong"));
  app.get("/health", (req, res) =>
    res.json({
      connected: state.connected,
      uptimeSeconds: Math.floor((Date.now() - state.startTime) / 1000),
      reconnectAttempts: state.reconnectAttempts,
      server: `${config.server.ip}:${config.server.port}`,
    })
  );
  app.get("/logs", (req, res) => res.type("text/plain").send(getLogs().join("\n")));
  app.get("/", (req, res) =>
    res.send(`<!DOCTYPE html><meta charset="utf-8"><title>Bedrock AFK Bot</title>
<body style="font-family:sans-serif;background:#0d1117;color:#e6edf3;padding:24px">
<h2>Bedrock AFK Bot</h2>
<p>Status: <b style="color:${state.connected ? "#3fb950" : "#f85149"}">${state.connected ? "Online" : "Offline"}</b></p>
<p>Server: ${config.server.ip}:${config.server.port}</p>
<p><a style="color:#58a6ff" href="/logs">View logs</a></p>
<script>setTimeout(()=>location.reload(),5000)</script></body>`)
  );
  app.listen(PORT, () => log(`[Dashboard] Listening on port ${PORT}`));

  const renderUrl = process.env.RENDER_EXTERNAL_URL;
  if (renderUrl) {
    const lib = renderUrl.startsWith("https") ? require("https") : require("http");
    setInterval(() => lib.get(`${renderUrl}/ping`).on("error", () => {}), 10 * 60 * 1000);
    log("[KeepAlive] Self-ping enabled");
  }
}

// ------------------------------------------------------------
// Safety nets + start
// ------------------------------------------------------------
process.on("uncaughtException", (e) => {
  log(`[Fatal] uncaughtException: ${e.message}`);
  onDown("uncaught-exception");
});
process.on("unhandledRejection", (r) => log(`[Fatal] unhandledRejection: ${r}`));
for (const sig of ["SIGINT", "SIGTERM"]) {
  process.on(sig, () => {
    stopped = true;
    clearAll();
    try { client && client.close(); } catch (_) {}
    process.exit(0);
  });
}

createBot();
