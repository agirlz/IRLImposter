// Offline this talks to server.js on the Wi-Fi; online, this tab runs the
// game itself (see online-host.js).
const socket = connectGame({ host: true });
socket.emit("host:join");

$("#startBtn").addEventListener("click", () => socket.emit("host:start"));
// The host screen hums like the stations and hears the same alarms.
if (window.SFX) SFX.hum(!window.IRL_DEMO);
function renderSoundToggle() {
  const off = window.SFX && SFX.muted();
  $("#soundToggle").textContent = off ? "🔇 Sound: Off" : "🔊 Sound: On";
}
$("#soundToggle").addEventListener("click", () => { if (window.SFX) SFX.setMuted(!SFX.muted()); renderSoundToggle(); });
renderSoundToggle();
$("#resetBtn").addEventListener("click", () => socket.emit("host:reset"));
$("#skipMeetingBtn").addEventListener("click", () => socket.emit("host:advanceMeeting"));

// ---- Settings menu (☰): PIN length, network info, reset ----
function setMenu(open) {
  $("#hostMenu").hidden = !open;
  $("#menuBtn").setAttribute("aria-expanded", open);
  $("#menuBtn").classList.toggle("on", open);
}
$("#menuBtn").addEventListener("click", (e) => { e.stopPropagation(); setMenu($("#hostMenu").hidden); });
if (window.IRLInstall) IRLInstall.attach($("#installBtn"), $("#installHint"));
document.addEventListener("click", (e) => {
  if (!$("#hostMenu").hidden && !$("#hostMenu").contains(e.target)) setMenu(false);
});

// ---- Sections: one list under the ship map ----
// Electrical and Reactor are mandatory (the server always includes them,
// sabotage gets fixed there), so they get a lock, not a checkbox. The
// presets mirror server.js's DEFAULT_SECTIONS; custom ones can be added.
// Every change is sent straight away: there's no Save button.
const FIXED_SECTIONS = ["Electrical", "Reactor"];
const PRESET_SECTIONS = ["Engineering", "Navigation", "Medbay", "Communications"];

let checkedPresets = new Set(PRESET_SECTIONS); // which presets are ticked
let customSections = []; // extra sections the host typed in, in add order
let serverSections = null; // last list the server confirmed
let inLobby = true;

function currentSectionList() {
  return [...FIXED_SECTIONS, ...PRESET_SECTIONS.filter((s) => checkedPresets.has(s)), ...customSections];
}
function adoptServerSections(sections) {
  serverSections = sections;
  checkedPresets = new Set(sections.filter((s) => PRESET_SECTIONS.includes(s)));
  customSections = sections.filter((s) => !PRESET_SECTIONS.includes(s) && !FIXED_SECTIONS.includes(s));
}
function saveSections() {
  $("#sectionsError").textContent = "";
  socket.emit("host:setSections", currentSectionList());
  renderDeck();
}

// Live count of terminals connected per section, and the room each is in.
// This is what decides which sections a round can use.
let lastStaffing = {};
let lastRooms = {};

// Ship map: each section is a marker on the hull, lit when a terminal there
// is connected, with the real room under it. It's about stations, never
// players, so it can't hint at who is where. Custom sections have no spot
// on the hull; they're in the list only.
const SHIP_SPOTS = {
  Navigation: { x: 50, y: 17, sym: "⌖", tone: "#81baff" },
  Communications: { x: 50, y: 36, sym: "◉", tone: "#c6a0ff" },
  Electrical: { x: 24, y: 54, sym: "ϟ", tone: "#ffe080" },
  Reactor: { x: 50, y: 64, sym: "☢", tone: "#ff9a70" },
  Medbay: { x: 77, y: 54, sym: "✚", tone: "#9ff0cb" },
  Engineering: { x: 50, y: 84, sym: "⚙", tone: "#e8c28b" },
};
const SECTION_ART = { Electrical: 1, Reactor: 1, Engineering: 1, Navigation: 1, Medbay: 1, Communications: 1 };
function secIcon(name, sym) {
  return SECTION_ART[name] ? `<img class="sec-icon" src="art/icons/section-${name.toLowerCase()}.webp" alt="">` : sym;
}
function renderDeck() {
  const markers = $("#shipMarkers"), list = $("#sectionList");
  const active = currentSectionList();
  markers.innerHTML = ""; list.innerHTML = "";
  let on = 0;
  // In the lobby, unticked presets stay in the list so they can be ticked.
  const shown = inLobby ? [...FIXED_SECTIONS, ...PRESET_SECTIONS, ...customSections] : active;
  shown.forEach((name) => {
    const n = lastStaffing[name] || 0, spot = SHIP_SPOTS[name] || { sym: "◆", tone: "#b9e8c8" };
    const room = lastRooms[name] || "";
    const used = active.includes(name);
    if (used && n > 0) on++;
    if (used && n > 0 && SHIP_SPOTS[name]) {
      const m = document.createElement("div");
      m.className = "ship-marker";
      m.style.cssText = `left:${spot.x}%;top:${spot.y}%;--tone:${spot.tone}`;
      m.innerHTML = `${secIcon(name, spot.sym)} ${escapeHtml(name)}${n > 1 ? ` ×${n}` : ""}<small>${escapeHtml(room || "room not set")}</small>`;
      markers.appendChild(m);
    }
    const row = document.createElement("label");
    row.className = "sec-row" + (used ? "" : " off") + (used && n > 0 ? " live" : "");
    row.style.setProperty("--tone", spot.tone);
    const fixed = FIXED_SECTIONS.includes(name), custom = customSections.includes(name);
    let control;
    if (fixed || !inLobby) {
      control = document.createElement("span");
      control.className = "sec-lock";
      control.textContent = fixed ? "🔒" : "";
    } else if (custom) {
      control = document.createElement("button");
      control.className = "sec-remove";
      control.textContent = "✕";
      control.setAttribute("aria-label", `Remove ${name}`);
      control.addEventListener("click", (e) => { e.preventDefault(); customSections = customSections.filter((c) => c !== name); saveSections(); });
    } else {
      control = document.createElement("input");
      control.type = "checkbox";
      control.checked = used;
      control.addEventListener("change", () => {
        if (control.checked) checkedPresets.add(name); else checkedPresets.delete(name);
        saveSections();
      });
    }
    const label = document.createElement("span");
    label.className = "sec-name";
    label.innerHTML = `${secIcon(name, spot.sym)} ${escapeHtml(name)}`;
    const status = document.createElement("span");
    status.className = "sec-status";
    status.textContent = !used ? "off" : n > 0 ? `● ${room || "room not set"}${n > 1 ? ` ×${n}` : ""}` : "no screen yet";
    row.append(control, label, status);
    list.appendChild(row);
  });
  $("#deckCount").textContent = `${on} / ${active.length}`;
  $("#addSectionRow").hidden = !inLobby;
  $("#sectionsHint").hidden = !inLobby;
}

$("#addCustomSectionBtn").addEventListener("click", () => {
  const input = $("#customSectionInput");
  const name = input.value.trim().slice(0, 30);
  if (!name) return;
  const dupe = [...FIXED_SECTIONS, ...PRESET_SECTIONS, ...customSections].some((s) => s.toLowerCase() === name.toLowerCase());
  if (dupe) { $("#sectionsError").textContent = "That section's already in the list."; return; }
  customSections.push(name);
  input.value = "";
  saveSections();
});
$("#customSectionInput").addEventListener("keydown", (e) => {
  if (e.key === "Enter") { e.preventDefault(); $("#addCustomSectionBtn").click(); }
});
renderDeck();

// ---- Game key: a short stand-in for the full LAN address ----
// This page is itself reached at http://<this-device's-LAN-IP>:3000/host.html,
// so location.hostname IS that address already — no server round-trip needed.
// Online there's no address to share — just the room code, and this page has
// to stay open because it's running the game.
let lanPrefix = "";
let lanCode = "";
function stationUrl() {
  return new URL("station.html" + (socket.online ? "?room=" + socket.room : ""), location.href).href;
}
function renderServerCode() {
  if (socket.online) {
    $("#serverCodeTitle").textContent = "Room code";
    $("#serverCodeHint").textContent = "Players open the game and type this. Keep this screen on.";
    $("#serverCodeValue").textContent = socket.room;
    $("#serverCodePanel").hidden = false;
    return;
  }
  const host = location.hostname;
  const parts = host.split(".");
  if (parts.length !== 4 || parts.some((p) => !/^\d+$/.test(p))) return; // not a plain IPv4 host (e.g. "localhost")
  lanPrefix = parts.slice(0, 3).join(".");
  lanCode = parts[3].padStart(3, "0");
  $("#serverCodeValue").textContent = lanCode;
  $("#serverCodePanel").hidden = false;
}
renderServerCode();

// ---- This device as a station: the bar's switch shows a real station page
// in a frame inside this same tab (a second browser tab would get paused
// in the background and stall the game). It joins and gets a section like
// any other terminal; sounds come from this page so nothing doubles up.
const hostStation = document.getElementById("hostStation");
(function loadHostStation() {
  // ?station=0 turns it off (a host device that should not be a terminal).
  if (new URLSearchParams(location.search).get("station") === "0") {
    $("#tabSwitch").hidden = true;
    document.body.classList.add("no-station");
    return;
  }
  const url = new URL(window.IRL_DEMO ? "station.html?demo=login" : stationUrl(), location.href);
  url.searchParams.set("embedded", "1");
  hostStation.src = url.href;
})();
let onStation = false;
function showTab(which) {
  onStation = which === "station";
  document.getElementById("stationPane").hidden = !onStation;
  document.getElementById("controlPane").hidden = onStation;
  document.body.classList.toggle("on-station", onStation);
  $("#tabSwitch").textContent = onStation ? "🛠 Host controls" : "📟 My station";
  setMenu(false);
  if (!onStation) window.scrollTo(0, 0);
}
$("#tabSwitch").addEventListener("click", () => showTab(onStation ? "control" : "station"));

// ---- The host as a player: asked for a name on arrival, so hosting and
// joining are one step. The PIN stays private (hold to see it) and is
// remembered on this device.
const HOST_PLAYER_KEY = "irl-host-player";
const HOST_SKIP_KEY = "irl-host-skip";
let hostPlayer = null;
try { hostPlayer = JSON.parse(localStorage.getItem(HOST_PLAYER_KEY) || "null"); } catch (e) { hostPlayer = null; }
let skippedJoin = false;
try { skippedJoin = sessionStorage.getItem(HOST_SKIP_KEY) === "1"; } catch (e) {}
let lastPhase = null;
function renderHostPlayer() {
  $("#hostPlaying").hidden = !hostPlayer;
  if (hostPlayer) { $("#hostPlayerName").textContent = hostPlayer.name; $("#hostPinValue").textContent = hostPlayer.pin; }
  const canJoin = !hostPlayer && lastPhase === "lobby";
  $("#menuJoinBtn").hidden = !canJoin;
  const prompt = canJoin && !skippedJoin;
  if (prompt && $("#namePrompt").hidden) setTimeout(() => $("#hostNameInput").focus(), 50);
  $("#namePrompt").hidden = !prompt;
}
function hostJoin() {
  const name = $("#hostNameInput").value.trim();
  $("#hostJoinError").textContent = "";
  if (!name) { $("#hostJoinError").textContent = "Enter your name first."; return; }
  socket.emit("station:register", { name }, (res) => {
    if (!res || !res.ok) { $("#hostJoinError").textContent = (res && res.message) || "Couldn't join."; return; }
    hostPlayer = { id: res.playerId, name: res.name, pin: res.pin };
    try { localStorage.setItem(HOST_PLAYER_KEY, JSON.stringify(hostPlayer)); } catch (e) {}
    renderHostPlayer();
    if (window.SFX) SFX.chime();
  });
}
$("#hostJoinBtn").addEventListener("click", hostJoin);
$("#hostNameInput").addEventListener("keydown", (e) => { if (e.key === "Enter") hostJoin(); });
$("#hostSkipBtn").addEventListener("click", () => {
  skippedJoin = true;
  try { sessionStorage.setItem(HOST_SKIP_KEY, "1"); } catch (e) {}
  renderHostPlayer();
});
$("#menuJoinBtn").addEventListener("click", () => {
  skippedJoin = false;
  try { sessionStorage.removeItem(HOST_SKIP_KEY); } catch (e) {}
  setMenu(false);
  renderHostPlayer();
});
(function bindPinHold() {
  const btn = $("#hostPinHoldBtn"), val = $("#hostPinValue");
  btn.addEventListener("pointerdown", (e) => { e.preventDefault(); try { btn.setPointerCapture(e.pointerId); } catch (err) {} val.hidden = false; });
  const hideIt = () => { val.hidden = true; };
  ["pointerup", "pointercancel", "lostpointercapture", "blur"].forEach((ev) => btn.addEventListener(ev, hideIt));
  btn.addEventListener("contextmenu", (e) => e.preventDefault());
})();
renderHostPlayer();
renderNetworkInfo(); // independent of whether a game key could be derived

// ---- Network info (in the ☰ menu): the raw address, useful only as a
// fallback if the game key ever doesn't work.
function renderNetworkInfo() {
  const body = $("#networkInfoBody");
  body.innerHTML = "";
  const url = stationUrl();
  const row = document.createElement("div");
  row.className = "chip-row";
  row.innerHTML = `<span style="word-break:break-all;">${escapeHtml(url)}</span>`;
  const btn = document.createElement("button");
  btn.textContent = "Copy";
  btn.addEventListener("click", () => {
    navigator.clipboard?.writeText(url).catch(() => {});
    btn.textContent = "Copied!";
    setTimeout(() => (btn.textContent = "Copy"), 1200);
  });
  row.appendChild(btn);
  body.appendChild(row);
  const hint = document.createElement("p");
  hint.className = "hint";
  hint.textContent = socket.online
    ? "Opening this link on a phone joins this room directly, with no code to type."
    : "Every station uses this address; the game key is a shortcut for it.";
  body.appendChild(hint);
}

function escapeHtml(s) {
  return String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// ---- Player PIN length (before anyone joins): in the ☰ menu, and in the
// name prompt, since the host joining locks it.
let pinLength = 3, playerCount = 0;
function renderPinChoice() {
  const locked = playerCount > 0;
  [["#pin3Btn", 3], ["#pin1Btn", 1], ["#promptPin3Btn", 3], ["#promptPin1Btn", 1]].forEach(([sel, n]) => {
    $(sel).classList.toggle("primary", pinLength === n);
    $(sel).disabled = locked && pinLength !== n;
  });
  $("#pinHint").textContent = locked
    ? "Locked once players have joined. Reset the game to change it."
    : pinLength === 1 ? "Quick to type, up to 10 players, but easy to guess." : "Harder to guess. Recommended.";
}
function choosePin(n) {
  socket.emit("host:setPinLength", { length: n }, (res) => {
    if (res && !res.ok) $("#pinHint").textContent = res.message;
  });
}
$("#pin3Btn").addEventListener("click", () => choosePin(3));
$("#pin1Btn").addEventListener("click", () => choosePin(1));
$("#promptPin3Btn").addEventListener("click", () => choosePin(3));
$("#promptPin1Btn").addEventListener("click", () => choosePin(1));

// ---- Reset game: two taps, so it can't happen by accident ----
let resetArmed = null;
$("#resetAllBtn").addEventListener("click", () => {
  if (!resetArmed) {
    $("#resetAllBtn").textContent = "Tap again to reset everything";
    $("#resetAllBtn").classList.add("danger");
    resetArmed = setTimeout(() => { resetArmed = null; $("#resetAllBtn").textContent = "♻ Reset game"; $("#resetAllBtn").classList.remove("danger"); }, 3000);
    return;
  }
  clearTimeout(resetArmed); resetArmed = null;
  $("#resetAllBtn").textContent = "♻ Reset game"; $("#resetAllBtn").classList.remove("danger");
  socket.emit("host:resetAll");
  hostPlayer = null;
  try { localStorage.removeItem(HOST_PLAYER_KEY); } catch (e) {}
  setMenu(false);
  renderHostPlayer();
  hide($("#gameoverPanel")); hide($("#sabotagePanel")); hide($("#meetingPanel"));
  if (window.SFX) SFX.alarm(false);
});

socket.on("lobby:update", ({ phase, players, sections, sectionStaffing, sectionRooms, roundSections, pinLength: pl }) => {
  if (pl) pinLength = pl;
  playerCount = players.length;
  $("#pinPanel").hidden = phase !== "lobby";
  renderPinChoice();
  // A host player from an earlier game this device ran isn't in this one.
  if (hostPlayer && !players.some((p) => p.id === hostPlayer.id)) {
    hostPlayer = null;
    try { localStorage.removeItem(HOST_PLAYER_KEY); } catch (e) {}
  }
  // A host who's playing goes straight to their station when the round starts.
  if (hostPlayer && lastPhase === "lobby" && phase === "active") showTab("station");
  lastPhase = phase;
  renderHostPlayer();
  $("#phaseText").textContent = phase[0].toUpperCase() + phase.slice(1);
  inLobby = phase === "lobby";
  $("#startPanel").hidden = !inLobby;
  $("#progressPanel").hidden = inLobby;

  // Crew: each player's avatar (their colour is kept for the whole night)
  // with the name under it. Never anything about roles.
  const list = $("#playerList");
  list.innerHTML = "";
  $("#crewCount").textContent = players.length ? `${players.length} joined` : "";
  if (!players.length) list.innerHTML = '<p class="hint">Players appear here as they join at any screen.</p>';
  players.forEach((p) => {
    const li = document.createElement("figure");
    li.className = "crew-card" + (p.alive ? "" : " out");
    const pic = document.createElement("img");
    pic.src = `art/crew/crew-${p.avatar || "cream"}.webp`; pic.alt = "";
    const span = document.createElement("figcaption");
    span.textContent = p.name;
    const pill = document.createElement("span");
    pill.className = `pill ${p.alive ? "alive" : "dead"}`;
    pill.innerHTML = `<span class="dot"></span>${p.alive ? "in" : "out"}`;
    li.appendChild(pic);
    const resetBtn = document.createElement("button");
    resetBtn.textContent = "Reset PIN";
    resetBtn.addEventListener("click", () => {
      socket.emit("host:resetPlayerPin", { playerId: p.id }, (res) => {
        if (res && res.ok) alert(`New PIN for ${res.name}: ${res.pin}\n(Tell them privately.)`);
      });
    });
    li.appendChild(span);
    li.appendChild(pill);
    li.appendChild(resetBtn);
    list.appendChild(li);
  });
  $("#startBtn").disabled = players.length < 3;
  if (players.length < 3) $("#startError").textContent = "Need at least 3 players to start.";
  else $("#startError").textContent = "";

  if (sectionStaffing) {
    lastStaffing = sectionStaffing;
    lastRooms = sectionRooms || {};
  }
  if (sections) adoptServerSections(sections);
  renderDeck();

  $("#roundSectionsHint").textContent = roundSections && roundSections.length
    ? `With ${players.length} player${players.length === 1 ? "" : "s"}, this round uses: ${roundSections.map((s) => lastRooms[s] ? `${lastRooms[s]} (${s})` : s).join(", ")}.`
    : "";
});

socket.on("progress:update", (payload) => {
  const pct = payload.totalTasks ? Math.round((payload.doneTasks / payload.totalTasks) * 100) : 0;
  $("#overallBar").style.width = pct + "%";
  $("#overallText").textContent = `${payload.doneTasks}/${payload.totalTasks} crew tasks complete`;
  // Per-player counts stay hidden during a round: the Imposter's fake tasks
  // don't count toward the crew total, so adding them up could give them
  // away (and the host may be playing). Who's in or out is still shown.
  const list = $("#progressList");
  list.innerHTML = "";
  payload.players.forEach((p) => {
    const li = document.createElement("li");
    li.innerHTML = `<span>${escapeHtml(p.name)}</span><span class="pill ${p.alive ? "alive" : "dead"}"><span class="dot"></span>${p.alive ? "in" : "down"}</span>`;
    list.appendChild(li);
  });
});

socket.on("sabotage:started", ({ kind, label, deadline, needs, section }) => {
  if (window.SFX) { if (kind === "critical") SFX.alarm(true); else SFX.lightsOut(); }
  $("#sabotageTitle").textContent = "Sabotage: " + label;
  $("#sabotageNeed").textContent = `Fix at ${section} — needs ${needs} player${needs > 1 ? "s" : ""} there.`;
  runCountdown($("#sabotageCountdown"), deadline);
  show($("#sabotagePanel"));
});
socket.on("sabotage:holdProgress", ({ elapsedMs, neededMs, reset }) => {
  const pct = Math.min(100, Math.round((elapsedMs / neededMs) * 100));
  $("#sabotageNeed").textContent = reset ? "Someone let go — holding has to start over." : (pct > 0 ? `Holding steady… ${pct}%` : $("#sabotageNeed").textContent);
});
socket.on("sabotage:resolved", () => { hide($("#sabotagePanel")); if (window.SFX) { SFX.alarm(false); SFX.powerUp(); } });

socket.on("meeting:started", ({ calledBy, deadline }) => {
  if (window.SFX) SFX.siren();
  $("#meetingTitle").textContent = "🚨 " + (calledBy || "Red Alert");
  $("#meetingSub").textContent = "Gathering…";
  runCountdown($("#meetingCountdown"), deadline);
  show($("#meetingPanel"));
});
socket.on("meeting:phase", (payload) => {
  runCountdown($("#meetingCountdown"), payload.deadline);
  if (payload.phase === "discuss") $("#meetingSub").textContent = "Discussing…";
  else if (payload.phase === "vote") $("#meetingSub").textContent = "Voting…";
  else if (payload.phase === "results") $("#meetingSub").textContent = payload.skipped ? "No one ejected." : `${payload.ejectedName} ejected.`;
});
socket.on("meeting:ended", () => hide($("#meetingPanel")));

socket.on("game:ended", ({ winner, reason, cause, reveal }) => {
  if (window.SFX) { SFX.alarm(false); SFX.win(winner === "crew"); }
  $("#gameoverTitle").textContent = winner === "crew" ? "Crew Wins" : "Imposter Wins";
  if (window.Ending) Ending.render($("#gameoverScene"), { winner, cause });
  $("#gameoverReason").textContent = reason || "";
  const list = $("#gameoverReveal");
  list.innerHTML = "";
  reveal.forEach((p) => {
    const li = document.createElement("li");
    li.innerHTML = `<span>${escapeHtml(p.name)}</span><span class="pill">${p.role === "impostor" ? "Imposter" : "Crewmate"}</span>`;
    list.appendChild(li);
  });
  show($("#gameoverPanel"));
  hide($("#sabotagePanel"));
  hide($("#meetingPanel"));
});

socket.on("game:reset", () => {
  hide($("#gameoverPanel"));
});

socket.on("host:error", ({ message, context }) => {
  if (context === "sections") {
    // The server kept its old list, so put the checkboxes back to match.
    $("#sectionsError").textContent = message;
    if (serverSections) { adoptServerSections(serverSections); renderDeck(); }
  }
  else $("#startError").textContent = message;
});
