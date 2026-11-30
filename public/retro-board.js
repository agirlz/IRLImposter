// Painted task boards: lays the shared Retro Explorer sprites (art/valve/)
// out as a frame on a 900-wide design stage, scales it to fit the task area,
// and crops it on short screens instead of shrinking the game. Load after
// retro.js. Usage:
//   var B = RetroBoard({ height: 1480, title: "Power Cycle", prompt: "...",
//     room: "Electrical", icon: Retro.icons.bolt, minScale: 0.27,
//     views: [[405, 1420]] });            // extra crops, tried in order
//   B.img(...); B.text(...); B.key(...); B.stage.appendChild(...); B.fit();
(function () {
  var ART = "../art/";

  function RetroBoard(o) {
    var H = o.height;
    document.documentElement.classList.add("board-page");
    var frame = document.createElement("div"); frame.id = "frame";
    var stage = document.createElement("div"); stage.id = "stage"; stage.style.height = H + "px";
    var stamp = document.createElement("div"); stamp.className = "stamp"; stamp.innerHTML = "<div></div>";
    frame.appendChild(stage); frame.appendChild(stamp);
    document.body.insertBefore(frame, document.body.firstChild);

    function img(src, x, y, w, h, extra) {
      var e = document.createElement("img");
      e.className = "sp"; e.alt = ""; e.draggable = false; e.src = ART + src;
      e.style.cssText = "left:" + x + "px;top:" + y + "px;width:" + w + "px;height:" + h + "px;" + (extra || "");
      stage.appendChild(e); return e;
    }
    // A sprite drawn as a 9-slice so it can take any size without
    // stretching its rim. slice is in source pixels, edge in design pixels.
    function nine(src, slice, edge, x, y, w, h, extra) {
      var e = document.createElement("div");
      e.className = "nine";
      e.style.cssText = "left:" + x + "px;top:" + y + "px;width:" + w + "px;height:" + h + "px;border-width:" + edge +
        "px;border-image:url(" + ART + src + ") " + slice + " fill / " + edge + "px stretch;" + (extra || "");
      stage.appendChild(e); return e;
    }
    function text(html, x, y, w, h, cls, style, id) {
      var e = document.createElement("div");
      e.className = "t " + (cls || "");
      e.style.cssText = "left:" + x + "px;top:" + y + "px;width:" + w + "px;height:" + h + "px;" + (style || "");
      e.innerHTML = html; if (id) e.id = id;
      stage.appendChild(e); return e;
    }
    // A painted key (art/keypad/key-<color>-normal|pressed.webp) with a live
    // label. Shows the pushed-in sprite while a finger or key is down.
    function key(color, x, y, w, h, label, opts) {
      opts = opts || {};
      var b = document.createElement("button");
      b.type = "button"; b.className = "pkey" + (opts.cls ? " " + opts.cls : "");
      if (opts.id) b.id = opts.id;
      b.style.cssText = "left:" + x + "px;top:" + y + "px;width:" + w + "px;height:" + h + "px;";
      b.innerHTML = '<img class="up" alt="" draggable="false" src="' + ART + "keypad/key-" + color + '-normal.webp">' +
        '<img class="down" alt="" draggable="false" src="' + ART + "keypad/key-" + color + '-pressed.webp">' +
        '<span class="lbl" style="font-size:' + (opts.size || 70) + 'px">' + label + "</span>";
      if (opts.aria) b.setAttribute("aria-label", opts.aria);
      if (!opts.manualPress) {
        b.addEventListener("pointerdown", function () { b.classList.add("pressed"); });
        ["pointerup", "pointercancel", "pointerleave", "blur"].forEach(function (ev) {
          b.addEventListener(ev, function () { b.classList.remove("pressed"); });
        });
      }
      (opts.parent || stage).appendChild(b); return b;
    }

    // ---- The frame every task shares ----
    nine("valve/01-teal-chassis.webp", 110, 88, 0, 0, 900, H);
    nine("valve/02-ivory-panel.webp", 110, 88, 18, 130, 864, H - 180);
    img("valve/13-vent.webp", 55, 35, 100, 70);
    img("valve/13-vent.webp", 745, 35, 100, 70, "transform:scaleX(-1)");
    img("valve/04-room-plaque.webp", 190, 20, 530, 100);
    img("valve/03-title-plate.webp", 65, 155, 770, 125);
    img("valve/05-instruction-plate.webp", 75, 302, 750, 90);
    var ly = Math.round(H * 0.38);
    img("valve/11-orange-latch.webp", 0, ly, 40, 220, "transform:scaleX(-1)"); // wider side faces out
    img("valve/11-orange-latch.webp", 860, ly, 40, 220);
    img("valve/14-hazard-strip.webp", 75, H - 50, 750, 40);
    // Screws sit inside the part they hold down, like the mockup: the four
    // corners of the room plaque, both ends of the title plate, centred on
    // each latch, and the chassis' bottom corners. None on an outer edge.
    [[208, 36, 18], [208, 86, 18], [684, 36, 18], [684, 86, 18],
     [96, 208, 18], [786, 208, 18],
     [13, ly + 22, 18], [13, ly + 180, 18], [869, ly + 22, 18], [869, ly + 180, 18],
     [28, H - 44, 20], [852, H - 44, 20]].forEach(function (s) {
      img("valve/10-screw.webp", s[0], s[1], s[2], s[2]);
    });
    var params = new URLSearchParams(location.search);
    var room = text((o.icon || "") + "<span>" + (params.get("room") || o.room || "").replace(/[<>&]/g, "") + "</span>",
      215, 34, 480, 70, "plaque display ink", "font-size:50px", "room");
    text(o.title, 100, 168, 700, 96, "display cream", "font-size:" + (o.titleSize || 80) + "px");
    text(o.prompt, 90, 316, 720, 60, "ink", "font:800 " + (o.promptSize || 38) + "px var(--body)", "promptText");

    // ---- Fit: try the full board, then the crops; take the first view whose
    // scale reaches minScale, else whichever is biggest. ----
    var views = [[0, H], [405, H - 60]].concat(o.views || []);
    function fit() {
      var w = innerWidth - 8, h = innerHeight - 8, pick = null, best = null;
      views.forEach(function (v) {
        var k = Math.min(w / 900, h / (v[1] - v[0]));
        if (!pick && k >= (o.minScale || 0.3)) pick = { v: v, k: k };
        if (!best || k > best.k) best = { v: v, k: k };
      });
      pick = pick || best;
      var k = pick.k, y0 = pick.v[0];
      frame.style.width = 900 * k + "px"; frame.style.height = (pick.v[1] - y0) * k + "px";
      frame.classList.toggle("cropped", y0 > 0);
      room.style.display = y0 > 0 ? "none" : "";
      stage.style.transform = "translateY(" + (-y0 * k) + "px) scale(" + k + ")";
      if (o.onFit) o.onFit(k, pick.v);
    }
    addEventListener("resize", fit);

    return { stage: stage, frame: frame, img: img, nine: nine, text: text, key: key, fit: fit, height: H };
  }
  window.RetroBoard = RetroBoard;
})();
