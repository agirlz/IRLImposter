// IRL Imposter sound: every effect is synthesized with Web Audio (no sound
// files). Phones only allow sound after the first tap on a page, so the
// engine wakes up on that tap and the ship's hum starts then.
//
// Nothing here ever sounds different for the Imposter: a role must never be
// guessable from across the room by ear.
//
//   SFX.click()          any button press
//   SFX.error()          wrong PIN / wrong port
//   SFX.success()        task finished
//   SFX.chime()          joined / small confirmation
//   SFX.tick(n)          countdown beep (n = number shown, 0 = go)
//   SFX.hum(on)          the ship's ever-running engine hum (top page only)
//   SFX.alarm(on)        Reactor Meltdown klaxon, loops until turned off
//   SFX.lightsOut()      power-down; hum drops out until SFX.powerUp()
//   SFX.powerUp()        sabotage fixed / all clear
//   SFX.siren()          Red Alert meeting called
//   SFX.creak(speed)     valve wheel; call every frame with degrees/second
//   SFX.charge(level, holding)   Power Cycle capacitor whine, level 0..1
//   SFX.scan(on)         fingerprint pad held
//   SFX.crack(i)         reactor glass cracking, stage i (1..5)
//   SFX.whoosh()         airlock / ejection
//   SFX.win(good)        end of round sting
//   SFX.setMuted(bool), SFX.muted()
(function () {
  var KEY = "irl-sound";
  var muted = false;
  try { muted = localStorage.getItem(KEY) === "off"; } catch (e) {}
  var ctx = null, master = null, noiseBuf = null;
  var isTop = window.top === window;

  function ac() {
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try { ctx = new AC(); } catch (e) { return null; }
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.9;
      master.connect(ctx.destination);
    }
    if (ctx.state === "suspended") { try { ctx.resume(); } catch (e) {} }
    return ctx;
  }
  function noise() {
    if (noiseBuf) return noiseBuf;
    var len = ctx.sampleRate * 2, b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0), last = 0;
    for (var i = 0; i < len; i++) { var w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5 + w * 0.15; }
    noiseBuf = b; return b;
  }
  // One short tone with an attack/decay envelope.
  function tone(freq, dur, opt) {
    var c = ac(); if (!c) return;
    opt = opt || {};
    var t = c.currentTime + (opt.delay || 0);
    var o = c.createOscillator(), g = c.createGain();
    o.type = opt.type || "sine";
    o.frequency.setValueAtTime(freq, t);
    if (opt.to) o.frequency.exponentialRampToValueAtTime(opt.to, t + dur);
    var peak = opt.gain == null ? 0.12 : opt.gain;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + (opt.attack || 0.006));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    var out = g;
    if (opt.lp) { var f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = opt.lp; g.connect(f); out = f; }
    o.connect(g); out.connect(opt.dest || master);
    o.start(t); o.stop(t + dur + 0.05);
  }
  // A burst of filtered noise (clicks, cracks, whooshes).
  function burst(dur, freq, q, gain, opt) {
    var c = ac(); if (!c) return;
    opt = opt || {};
    var t = c.currentTime + (opt.delay || 0);
    var s = c.createBufferSource(); s.buffer = noise(); s.playbackRate.value = opt.rate || 1;
    var f = c.createBiquadFilter(); f.type = opt.filter || "bandpass"; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (opt.to) f.frequency.exponentialRampToValueAtTime(opt.to, t + dur);
    var g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + (opt.attack || 0.004));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(master);
    s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }

  var SFX = {};
  SFX.click = function () { burst(0.035, 2400, 2, 0.35); tone(1150, 0.05, { type: "square", gain: 0.03, lp: 3000 }); };
  SFX.error = function () { tone(180, 0.22, { type: "sawtooth", to: 90, gain: 0.12, lp: 1200 }); };
  SFX.success = function () { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.28, { delay: i * 0.08, gain: 0.1, type: "triangle" }); }); };
  SFX.chime = function () { tone(880, 0.25, { gain: 0.08 }); tone(1320, 0.3, { delay: 0.08, gain: 0.06 }); };
  SFX.tick = function (n) { if (n > 0) tone(n === 1 ? 990 : 660, 0.12, { type: "square", gain: 0.05, lp: 2500 }); else tone(1320, 0.45, { type: "square", gain: 0.06, lp: 3000 }); };

  // ---- The ship's hum: a low engine drone with a slow swell, quiet enough to
  // sit under everything. Harmonics up to ~400 Hz so phone speakers (which
  // can't play true bass) still carry it. Only the top page hums, never a
  // task inside the station's frame, so it never doubles up.
  var humNodes = null, humWanted = false, humDucked = false;
  function humLevel() { return humDucked ? 0.0001 : 0.07; }
  function startHum() {
    var c = ac(); if (!c || humNodes) return;
    var out = c.createGain(); out.gain.value = 0.0001;
    var lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 420; lp.Q.value = 0.7;
    lp.connect(out); out.connect(master);
    var oscs = [[55, "sawtooth", 0.35], [82.5, "sine", 0.5], [110, "sine", 0.35], [165.4, "triangle", 0.12]].map(function (p) {
      var o = c.createOscillator(), g = c.createGain(); o.type = p[1]; o.frequency.value = p[0]; g.gain.value = p[2];
      o.connect(g); g.connect(lp); o.start(); return o;
    });
    var rumble = c.createBufferSource(); rumble.buffer = noise(); rumble.loop = true;
    var rf = c.createBiquadFilter(); rf.type = "lowpass"; rf.frequency.value = 160;
    var rg = c.createGain(); rg.gain.value = 0.5; rumble.connect(rf); rf.connect(rg); rg.connect(lp); rumble.start();
    // slow swell, like machinery breathing
    var lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.07; lg.gain.value = 120;
    lfo.connect(lg); lg.connect(lp.frequency); lfo.start();
    out.gain.setTargetAtTime(humLevel(), c.currentTime, 1.2);
    humNodes = { out: out, stop: function () { oscs.concat([rumble, lfo]).forEach(function (n) { try { n.stop(); } catch (e) {} }); } };
  }
  SFX.hum = function (on) {
    humWanted = !!on && isTop;
    if (humWanted && ctx) startHum();
    if (!humWanted && humNodes) { var n = humNodes; humNodes = null; n.out.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.4); setTimeout(n.stop, 2500); }
  };
  function duckHum(down) {
    humDucked = down;
    if (humNodes) humNodes.out.gain.setTargetAtTime(humLevel(), ctx.currentTime, down ? 0.25 : 1.5);
  }

  // ---- Alarms ----
  var alarmTimer = null;
  function klaxon() { tone(440, 0.45, { type: "square", to: 700, gain: 0.07, lp: 2200 }); tone(445, 0.45, { type: "sawtooth", to: 705, gain: 0.04, lp: 1800 }); }
  SFX.alarm = function (on) {
    clearInterval(alarmTimer); alarmTimer = null;
    if (on) { klaxon(); alarmTimer = setInterval(klaxon, 1400); }
  };
  SFX.lightsOut = function () {
    tone(320, 1.3, { type: "sawtooth", to: 38, gain: 0.12, lp: 900 });
    burst(0.5, 900, 1, 0.3, { to: 120 });
    duckHum(true);
  };
  SFX.powerUp = function () {
    tone(60, 1.1, { type: "sawtooth", to: 330, gain: 0.08, lp: 1200, attack: 0.3 });
    tone(660, 0.3, { delay: 1.0, gain: 0.07 }); tone(990, 0.4, { delay: 1.12, gain: 0.06 });
    duckHum(false);
  };
  SFX.siren = function () { for (var i = 0; i < 3; i++) { tone(620, 0.32, { delay: i * 0.66, type: "square", gain: 0.07, lp: 2600 }); tone(880, 0.32, { delay: i * 0.66 + 0.33, type: "square", gain: 0.07, lp: 2600 }); } };

  // ---- Valve wheel: a heavy, grinding creak while it turns. Friction noise
  // whose level follows turning speed, a low metal groan, and irregular
  // stick-slip ticks.
  var creakV = null, lastTick = 0;
  function creakVoice() {
    var c = ac(); if (!c) return null;
    if (creakV) return creakV;
    var s = c.createBufferSource(); s.buffer = noise(); s.loop = true; s.playbackRate.value = 0.6;
    var b1 = c.createBiquadFilter(); b1.type = "bandpass"; b1.frequency.value = 520; b1.Q.value = 9;
    var b2 = c.createBiquadFilter(); b2.type = "bandpass"; b2.frequency.value = 1350; b2.Q.value = 14;
    var g = c.createGain(); g.gain.value = 0.0001;
    s.connect(b1); s.connect(b2); b1.connect(g); b2.connect(g); g.connect(master); s.start();
    var groan = c.createOscillator(); groan.type = "sawtooth"; groan.frequency.value = 62;
    var gf = c.createBiquadFilter(); gf.type = "bandpass"; gf.frequency.value = 240; gf.Q.value = 3;
    var gg = c.createGain(); gg.gain.value = 0.0001;
    groan.connect(gf); gf.connect(gg); gg.connect(master); groan.start();
    creakV = { g: g, gg: gg, groan: groan, b1: b1 };
    return creakV;
  }
  SFX.creak = function (speed) {
    var v = creakVoice(); if (!v) return;
    var t = ctx.currentTime, k = Math.min(1, Math.abs(speed) / 240);
    v.g.gain.setTargetAtTime(k > 0.02 ? 0.05 + 0.5 * k : 0.0001, t, 0.05);
    v.gg.gain.setTargetAtTime(k > 0.02 ? 0.04 + 0.12 * k : 0.0001, t, 0.08);
    v.groan.frequency.setTargetAtTime(52 + 40 * k + Math.random() * 6, t, 0.1);
    v.b1.frequency.setTargetAtTime(420 + 300 * k + Math.random() * 80, t, 0.06);
    var now = performance.now();
    if (k > 0.05 && now - lastTick > 60 + Math.random() * 140 * (1.2 - k)) {
      lastTick = now;
      burst(0.05, 700 + Math.random() * 900, 12, 0.25 + 0.35 * k);
    }
  };

  // ---- Power Cycle: a whine that climbs as the capacitor fills.
  var chargeV = null;
  SFX.charge = function (level, holding) {
    var c = ac(); if (!c) return;
    if (!chargeV) {
      var o = c.createOscillator(); o.type = "sawtooth";
      var o2 = c.createOscillator(); o2.type = "sine";
      var f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 2200;
      var g = c.createGain(); g.gain.value = 0.0001;
      o.connect(f); o2.connect(f); f.connect(g); g.connect(master); o.start(); o2.start();
      chargeV = { o: o, o2: o2, g: g };
    }
    var t = c.currentTime;
    chargeV.o.frequency.setTargetAtTime(90 + 520 * level, t, 0.05);
    chargeV.o2.frequency.setTargetAtTime(180 + 1040 * level, t, 0.05);
    chargeV.g.gain.setTargetAtTime(holding || level > 0.02 ? 0.03 + 0.05 * level : 0.0001, t, 0.08);
  };

  // ---- Fingerprint pad held: a soft scanning warble.
  var scanV = null;
  SFX.scan = function (on) {
    var c = ac(); if (!c) return;
    if (!scanV) {
      var o = c.createOscillator(); o.type = "triangle"; o.frequency.value = 520;
      var l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 7; lg.gain.value = 40; l.connect(lg); lg.connect(o.frequency);
      var g = c.createGain(); g.gain.value = 0.0001; o.connect(g); g.connect(master); o.start(); l.start();
      scanV = { g: g };
    }
    scanV.g.gain.setTargetAtTime(on ? 0.045 : 0.0001, c.currentTime, 0.05);
  };

  SFX.crack = function (i) {
    burst(0.12 + i * 0.05, 2600 - i * 250, 4, 0.3 + i * 0.08, { filter: "bandpass" });
    burst(0.06, 4200, 6, 0.2, { delay: 0.04 });
    if (i >= 4) tone(90, 0.6, { type: "sawtooth", to: 40, gain: 0.08, lp: 600 });
  };
  SFX.whoosh = function () { burst(1.4, 3000, 0.8, 0.35, { to: 200, attack: 0.25 }); tone(140, 0.8, { to: 60, gain: 0.05, delay: 0.1 }); };
  SFX.win = function (good) {
    if (good) [392, 523, 659, 784].forEach(function (f, i) { tone(f, i === 3 ? 0.9 : 0.25, { delay: i * 0.16, type: "triangle", gain: 0.1 }); });
    else [220, 207, 174, 110].forEach(function (f, i) { tone(f, i === 3 ? 1.2 : 0.4, { delay: i * 0.3, type: "sawtooth", gain: 0.06, lp: 900 }); });
  };

  SFX.tone = tone;
  SFX.muted = function () { return muted; };
  SFX.setMuted = function (m) {
    muted = !!m;
    try { localStorage.setItem(KEY, muted ? "off" : "on"); } catch (e) {}
    if (master) master.gain.setTargetAtTime(muted ? 0 : 0.9, ctx.currentTime, 0.05);
  };

  // Wake on the first tap or key (phones require it), start the hum if this
  // page asked for one, and click for every button press. Keypad keys and
  // anything marked data-sound="own" make their own sounds.
  function wake() {
    if (!ac()) return;
    if (humWanted) startHum();
  }
  document.addEventListener("pointerdown", function (e) {
    wake();
    var el = e.target.closest && e.target.closest("button, .pkey, [role=button], .practice-tile, a");
    if (!el || el.disabled || el.closest("[data-sound=own]") || el.classList.contains("key")) return;
    SFX.click();
  }, true);
  document.addEventListener("keydown", wake, true);

  window.SFX = SFX;
})();
