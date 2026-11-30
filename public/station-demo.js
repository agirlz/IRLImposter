// Screen deck support: station.html?demo=<scene> draws one staged screen
// from made-up data. Loaded after station.js and shares its globals. The
// socket is a dead end (see transport.js), and nothing here writes this
// device's saved section or room, so browsing the deck can't change how a
// real station is set up.
(function () {
  if (!window.IRL_DEMO) return;
  const scene = params.get("demo");
  const now = () => Date.now();

  // Never touch saved setup while demoing.
  window.setRoom = function (name) { myRoom = name; hide($("#overlay-room")); place(section, myRoom); render(); };
  window.chooseSection = function (s) { place(s, myRoom); renderRoomPicker(); };
  window.applySection = function (s) { place(s, myRoom); };

  const ROOMS = { Electrical: "Kitchen", Reactor: "Bedroom", Engineering: "Garage", Navigation: "Office", Medbay: "Bathroom" };
  const PLAYERS = [
    { id: "p1", name: "Ann", alive: true }, { id: "p2", name: "Bob", alive: true },
    { id: "p3", name: "Cat", alive: true }, { id: "p4", name: "Dan", alive: true },
  ];
  function place(s, room) {
    section = s;
    myRoom = room == null ? (ROOMS[s] || "") : room;
    renderPlace($("#sectionName"), $("#sectionSub"), s);
    applyTheme(s);
  }
  function game(extra) {
    Object.assign(state, {
      players: PLAYERS.slice(),
      sections: ["Electrical", "Reactor", "Engineering", "Navigation", "Medbay", "Communications"],
      roundSections: ["Electrical", "Reactor", "Engineering", "Navigation"],
      sectionRooms: Object.assign({}, ROOMS),
      lastStaffing: { Electrical: 1, Reactor: 1, Engineering: 1, Navigation: 1 },
      electricalSection: "Electrical", reactorSection: "Reactor",
      votedIds: new Set(),
    }, extra || {});
  }
  function loggedIn(role, outcome) {
    state.phase = "active"; state.view = "loggedIn";
    state.currentPlayerId = "p1"; state.currentName = "Ann"; state.currentRole = role || "crewmate";
    state.lastTaskOutcome = outcome;
  }
  const LIGHTS = { kind: "minor", label: "Lights Out", section: "Electrical", needs: 1, holdMs: 4000 };
  const MELT = { kind: "critical", label: "Reactor Meltdown", section: "Reactor", needs: 2, holdMs: 4000 };
  function sabotage(sab, slots) {
    state.phase = "active"; state.view = "idleLogin";
    state.sabotage = Object.assign({ deadline: now() + (sab.kind === "critical" ? 75000 : 180000) }, sab);
    state.sabotageSlots = slots || [];
    state._sabotageFingerprint = null;
    showSabotageCorner(state.sabotage);
  }
  const claimed = (id, name, holding) => ({ playerId: id, name, codeVerified: true, holding: !!holding });

  const SCENES = {
    "room-code": () => { place("Electrical", ""); state.phase = "lobby"; section = ""; render(); askForRoomCode(); },
    "setup-first": () => { game({ sectionRooms: {}, lastStaffing: { Electrical: 1 } }); place("Electrical", ""); state.phase = "lobby"; render(); openRoomPicker(); },
    "setup-later": () => { game({ sectionRooms: { Electrical: "Kitchen", Reactor: "Bedroom" }, lastStaffing: { Electrical: 1, Reactor: 1, Engineering: 1 } }); place("Engineering", ""); state.phase = "lobby"; render(); openRoomPicker(); },
    "join": () => { game(); place("Electrical"); state.phase = "lobby"; state.frontView = "join"; render(); },
    "pin-reveal": () => { game(); place("Electrical"); state.phase = "lobby"; state.frontView = "join"; render();
      $("#pinRevealName").textContent = "Ann"; $("#pinRevealValue").textContent = "472"; show($("#overlay-pinReveal")); },
    "lobby": () => { game(); place("Electrical"); state.phase = "lobby"; state.frontView = "lobby"; state.lastJoinedName = "Ann"; state.lastJoinedId = "p1"; render(); },
    "start-countdown": () => { game(); place("Reactor"); state.phase = "active"; state.view = "idleLogin"; render(); showPlacementCountdown(); },
    "login": () => { game(); place("Electrical"); state.phase = "active"; state.view = "idleLogin"; render(); },
    "role-hidden": () => { game(); place("Electrical"); state.phase = "active"; state.view = "roleReveal"; state.currentRole = "crewmate"; hideRoleReveal(); $("#roleRevealContinueBtn").disabled = true; render(); },
    "role-crew": () => { game(); place("Electrical"); state.phase = "active"; state.view = "roleReveal"; state.currentRole = "crewmate"; render();
      renderRoleReveal(); hide($("#roleCover")); show($("#roleSecret")); $("#roleRevealContinueBtn").disabled = false; },
    "role-imposter": () => { game(); place("Electrical"); state.phase = "active"; state.view = "roleReveal"; state.currentRole = "impostor"; render();
      renderRoleReveal(); hide($("#roleCover")); show($("#roleSecret")); $("#roleRevealContinueBtn").disabled = false; },
    "task": () => { game(); place("Electrical"); loggedIn("crewmate", { type: "task", task: { file: params.get("file") || "conduit-patch.html", hint: "Reconnect the cut wires", instanceId: "demo" } }); render(); },
    "next-assignment": () => { game(); place("Electrical"); loggedIn("crewmate", { type: "none", nextSection: "Reactor" }); render(); },
    "all-done": () => { game(); place("Electrical"); loggedIn("crewmate", { type: "done", allDone: true }); render(); },
    "private-crew": () => { game(); place("Electrical"); loggedIn("crewmate", { type: "none", nextSection: "Reactor" }); render();
      $("#privateRole").textContent = "You're a Crewmate"; $("#privateRole").className = "role-title crew";
      $("#privateNote").textContent = "Finish your tasks and watch for anything suspicious."; $("#sabotageFab").hidden = true; show($("#overlay-private")); },
    "private-imposter": () => { game(); place("Electrical"); loggedIn("impostor", { type: "none", nextSection: "Reactor" }); render();
      $("#privateRole").textContent = "You're the Imposter"; $("#privateRole").className = "role-title impostor";
      $("#privateNote").textContent = "Blend in. Sabotage when the moment's right."; $("#sabotageFab").hidden = false; show($("#overlay-private")); },
    "sabotage-picker": () => { game(); place("Electrical"); loggedIn("impostor", { type: "none", nextSection: "Reactor" }); render();
      state.currentSabotageKinds = [Object.assign({}, LIGHTS), Object.assign({}, MELT)]; $("#sabotageFab").click(); },
    "dashboard": () => { game(); place("Electrical"); state.phase = "active"; state.view = "idleLogin"; render(); $("#dashboardBtn").click(); },
    "lights-out": () => { game(); place("Engineering"); sabotage(LIGHTS); render(); },
    "lights-fix": () => { game(); place("Electrical"); sabotage(LIGHTS, [{ playerId: null }]); render(); },
    "lights-holding": () => {
      game(); place("Electrical"); sabotage(LIGHTS, [claimed("p1", "Ann", true)]); render();
      let t = 0;
      setInterval(() => { t = (t + 100) % 4600; state.sabotageHoldProgress = { elapsedMs: Math.min(t, 4000), neededMs: 4000 }; renderSabotageConsole(); }, 100);
    },
    "reactor-signin": () => { game(); place("Reactor"); sabotage(MELT, [{ playerId: null }, { playerId: null }]); render(); },
    "reactor-ready": () => { game(); place("Reactor"); sabotage(MELT, [claimed("p1", "Ann"), claimed("p2", "Bob")]); render(); },
    "reactor-holding": () => {
      game(); place("Reactor"); sabotage(MELT, [claimed("p1", "Ann", true), claimed("p2", "Bob", true)]); render();
      let t = 0;
      setInterval(() => { t = (t + 100) % 4600; state.sabotageHoldProgress = { elapsedMs: Math.min(t, 4000), neededMs: 4000 }; renderSabotageConsole(); }, 100);
    },
    "reactor-elsewhere": () => { game(); place("Electrical"); sabotage(MELT); loggedIn("crewmate", { type: "task", task: { file: "power-cycle.html", hint: "Hold the charge steady", instanceId: "demo" } }); render(); },
    "red-alert": () => { game(); place("Electrical"); state.phase = "meeting"; state.meeting = { calledBy: "Ann", phase: "gather", deadline: now() + 25000 }; render(); },
    "vote": () => { game(); place("Electrical"); state.phase = "meeting"; state.meeting = { calledBy: "Ann", phase: "vote", deadline: now() + 45000 }; render(); },
    "results": () => { game(); place("Electrical"); state.phase = "meeting"; state.meeting = { calledBy: "Ann", phase: "results", deadline: now() + 8000, ejectedName: "Cat", skipped: false }; render(); },
    "tutorial": () => { game(); place("Electrical"); state.phase = "lobby"; state.frontView = "join"; render(); openTutorial(); },
    "practice": () => { game(); place("Electrical"); state.phase = "lobby"; state.frontView = "join"; render(); openPracticeGrid(); },
  };
  const REVEAL = [{ name: "Ann", role: "crewmate" }, { name: "Bob", role: "crewmate" }, { name: "Cat", role: "impostor" }, { name: "Dan", role: "crewmate" }];
  const ENDS = { "end-tasks": ["crew", "tasks", "All tasks completed."], "end-ejected": ["crew", "ejected", "The Imposter was voted out."],
    "end-parity": ["impostor", "parity", "The Imposter equaled the crew."], "end-meltdown": ["impostor", "meltdown", "The reactor melted down."] };
  Object.keys(ENDS).forEach((k) => {
    SCENES[k] = () => { game(); place("Electrical"); const e = ENDS[k]; state.phase = "ended"; state.gameOver = { winner: e[0], cause: e[1], reason: e[2], reveal: REVEAL }; render(); };
  });

  buildStampEl.textContent = "demo · " + scene;
  hide($("#overlay-room")); hide($("#overlay-roomCode"));
  (SCENES[scene] || SCENES.join)();
})();
