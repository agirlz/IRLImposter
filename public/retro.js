// Shared bits for "retro" task pages: the room tag, segmented meters, and the
// finish stamp + message to the station. Load at the end of <body>.
(function () {
  var ICONS = {
    reactor: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="2" fill="currentColor"/><ellipse cx="12" cy="12" rx="10" ry="4"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(120 12 12)"/></svg>',
    comms: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 14a8 8 0 0 0 8 8L4 14z" fill="currentColor"/><path d="M8 18l5-5"/><path d="M15 9a3 3 0 0 1 3 3M15 5a7 7 0 0 1 7 7"/></svg>',
    lab: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M9 3h6M10 3v6l-5 10a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-10V3"/><path d="M7 16h10"/></svg>',
    shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z"/><path d="M8.5 12l2.5 2.5 4.5-5"/></svg>',
    pipes: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M3 8h8a3 3 0 0 1 3 3v10M3 14h5a1 1 0 0 1 1 1v6"/><path d="M17 3c0 2-2 2.5-2 4.5a2 2 0 0 0 4 0C19 5.5 17 5 17 3z" fill="currentColor"/></svg>',
    bolt: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M13 2L4 14h7l-1 8 9-12h-7z"/></svg>',
    gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/></svg>',
  };

  // The room name shown on the tag. The station can pass ?room=Kitchen; the
  // page's own data-room is the fallback (that's all a prototype has).
  var params = new URLSearchParams(location.search);
  var tag = document.querySelector(".room-tag");
  if (tag) {
    var name = params.get("room") || tag.dataset.room || "";
    tag.innerHTML = '<span class="room-icon">' + (ICONS[tag.dataset.icon] || ICONS.gear) + "</span><span>" + name.replace(/[<>&]/g, "") + "</span>";
  }

  // Segmented meters: Retro.meter(el, 0..1)
  function meter(el, frac) {
    var n = +el.dataset.segs || 12;
    if (el.children.length !== n) { el.innerHTML = new Array(n + 1).join("<i></i>"); }
    var lit = Math.round(Math.max(0, Math.min(1, frac)) * n);
    for (var i = 0; i < n; i++) el.children[i].classList.toggle("on", i < lit);
  }
  document.querySelectorAll(".segs").forEach(function (el) { meter(el, 0); });

  // Stamp + tell the station (same message every task sends).
  function finish(task, text) {
    if (window.SFX && !window.SFX_OWN_FINISH) SFX.success();
    var lamp = document.querySelector(".status-lamp");
    if (lamp) lamp.classList.add("on");
    var stamp = document.querySelector(".stamp");
    if (stamp) {
      stamp.firstElementChild.textContent = text || "Complete";
      stamp.classList.add("show");
    }
    setTimeout(function () {
      try { if (window.parent !== window) window.parent.postMessage({ type: "task-complete", task: task }, "*"); } catch (e) {}
    }, 1100);
  }

  window.Retro = { meter: meter, finish: finish, icons: ICONS };
})();
