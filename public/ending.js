// End-of-round scenes, drawn from the ending kit's separate sprites
// (art/ending/) with live text and CSS/SVG motion. The scene comes only from
// the round result the game sends (game:ended's `cause`); it never decides
// who won. Used by the station and the host:
//   Ending.render(containerEl, { winner, cause })
(function () {
  var ART = "art/ending/";
  var SCENES = {
    tasks: { plate: "All tasks complete", status: "All systems restored", good: true },
    ejected: { plate: "Imposter ejected", status: "Threat removed", good: true },
    parity: { plate: "Crew overrun", status: "The Imposter took the ship", good: false },
    meltdown: { plate: "Reactor lost", status: "Containment failed", good: false },
  };

  function img(name, cls) { return '<img class="' + cls + '" src="' + ART + name + '.webp" alt="" draggable="false">'; }

  function systems() {
    var sys = function (cls, icon, i) {
      return '<div class="end-sys ' + cls + '" style="--i:' + i + '">' + img("system-frame", "fr") + img(icon, "ic") + "<b>✓</b></div>";
    };
    return '<div class="end-scene end-systems" role="img" aria-label="The ship with all four systems restored">' +
      '<svg class="end-conn" viewBox="0 0 400 400" aria-hidden="true"><path d="M90 105 H125 L200 200 L275 105 H310 M90 295 H125 L200 200 L275 295 H310"/></svg>' +
      img("ship", "end-ship") +
      sys("repair", "icon-repair", 0) + sys("power", "icon-power", 1) + sys("comms", "icon-comms", 2) + sys("shield", "icon-shield", 3) +
      "</div>";
  }
  function space() {
    return '<div class="end-scene end-space" role="img" aria-label="The Imposter drifting away into space">' +
      '<div class="end-stars"></div><div class="end-planet"></div>' + img("invader-drift", "end-astro") + "</div>";
  }
  // Meltdown: a six-frame painted flipbook (art/ending/reactor-1..6), each
  // frame baked onto frame 1's housing so only the glass changes. Plays once
  // after every frame has loaded, then holds the last one.
  var HOLDS = [650, 450, 450, 550, 650];
  function reactor() {
    return '<div class="end-scene end-reactor" role="img" aria-label="The reactor core cracking apart">' + img("reactor-1", "end-core") + "</div>";
  }
  function playReactor(el) {
    var core = el.querySelector(".end-core");
    if (!core) return;
    var srcs = [1, 2, 3, 4, 5, 6].map(function (i) { return ART + "reactor-" + i + ".webp"; });
    var reduced = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) { core.src = srcs[5]; return; }
    var loaded = 0, frame = 0;
    srcs.forEach(function (src) {
      var im = new Image();
      im.onload = im.onerror = function () { if (++loaded === srcs.length) setTimeout(next, HOLDS[0]); };
      im.src = src;
    });
    function next() {
      if (!core.isConnected || frame >= 5) return;
      frame++;
      core.src = srcs[frame];
      if (window.SFX) SFX.crack(frame);
      if (frame < 5) setTimeout(next, HOLDS[frame]);
    }
  }
  // No dedicated art for this one yet: the restored ship, gone dark and red.
  function overrun() {
    return '<div class="end-scene end-overrun" role="img" aria-label="The ship taken over by the Imposter">' +
      img("ship", "end-ship") + '<div class="end-red"></div></div>';
  }

  function render(el, data) {
    var cause = data && data.cause;
    if (!SCENES[cause]) cause = data && data.winner === "crew" ? "tasks" : "parity";
    var s = SCENES[cause];
    var scene = cause === "tasks" ? systems() : cause === "ejected" ? space() : cause === "meltdown" ? reactor() : overrun();
    el.className = "end-wrap " + (s.good ? "good" : "bad");
    el.innerHTML = '<div class="end-plate">' + s.plate + "</div>" + scene + '<div class="end-status">' + s.status + "</div>";
    if (cause === "meltdown") playReactor(el);
    if (cause === "ejected" && window.SFX) SFX.whoosh();
  }

  window.Ending = { render: render };
})();
