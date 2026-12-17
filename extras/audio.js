/* Звук для приглашения и игры LOVE.EXE.
   Никаких аудиофайлов: музыка (мечтательный synthwave без ударных) и эффекты синтезируются прямо в браузере (WebAudio),
   поэтому нет проблем с авторскими правами, а страница остаётся лёгкой.
   API: SFX.song(имя[, шаг]) · SFX.layer(0..3) · SFX.play(эффект[, параметр]) */
(function () {
  'use strict';
  var AC = window.AudioContext || window.webkitAudioContext;
  var S = window.SFX = {};
  var LS = 'sound';
  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function curve(drive) { var n = 2048, c = new Float32Array(n); for (var i = 0; i < n; i++) { var x = i * 2 / n - 1; c[i] = Math.tanh(x * drive); } return c; }

  /* ===================== синтезатор ===================== */
  function Engine(ctx, dest) {
    var E = this; E.ctx = ctx; E.layer = 0; E.song = null; E.timer = 0;
    var master = ctx.createGain();
    var comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.knee.value = 12; comp.ratio.value = 5; comp.attack.value = .004; comp.release.value = .22;
    master.connect(comp); comp.connect(dest);
    var mus = ctx.createGain(); mus.gain.value = 0; mus.connect(master);
    var sfx = ctx.createGain(); sfx.gain.value = 1.5; sfx.connect(master);
    E.mus = mus; E.sfx = sfx;

    var nl = ctx.sampleRate * 2, nbuf = ctx.createBuffer(1, nl, ctx.sampleRate), nd = nbuf.getChannelData(0);
    for (var i = 0; i < nl; i++) nd[i] = Math.random() * 2 - 1;
    function noise(t, dur) { var s = ctx.createBufferSource(); s.buffer = nbuf; s.start(t, Math.random() * .8, dur + .05); return s; }
    function osc(type, f, t, dur) { var o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.start(t); o.stop(t + dur); return o; }
    function gain(v) { var g = ctx.createGain(); g.gain.value = v; return g; }
    function filt(type, f, q) { var b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; if (q) b.Q.value = q; return b; }
    /* огибающая: быстрая атака, экспоненциальный спад */
    function env(g, t, a, peak, d) {
      g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d);
    }
    E.noise = noise; E.osc = osc; E.gain = gain; E.filt = filt; E.env = env;

    /* --- гитарный тракт: перегруз + «кабинет» --- */
    var gIn = gain(.5), gSh = ctx.createWaveShaper(); gSh.curve = curve(5); gSh.oversample = '2x';
    var gOut = gain(.6);
    gIn.connect(gSh); gSh.connect(filt('lowpass', 3300, .7)).connect(filt('highpass', 80)).connect(gOut); gOut.connect(mus);
    /* --- соло-тракт + эхо --- */
    var lIn = gain(1), lSh = ctx.createWaveShaper(); lSh.curve = curve(1.6); lSh.oversample = '2x';
    var lOut = gain(.5);
    lIn.connect(lSh); lSh.connect(filt('lowpass', 4300)).connect(lOut); lOut.connect(mus);
    var dly = ctx.createDelay(1.5), fb = gain(.34), fl = filt('lowpass', 2600), wet = gain(.5);
    dly.delayTime.value = .35;
    lOut.connect(dly); dly.connect(fl); fl.connect(fb); fb.connect(dly); fl.connect(wet); wet.connect(mus);
    E.dly = dly;
    var dsend = gain(.5); dsend.connect(dly);
    /* --- реверберация (синтетический импульс) --- */
    var irl = Math.floor(ctx.sampleRate * 1.8), ir = ctx.createBuffer(2, irl, ctx.sampleRate);
    for (var ch = 0; ch < 2; ch++) { var idd = ir.getChannelData(ch); for (var q = 0; q < irl; q++) idd[q] = (Math.random() * 2 - 1) * Math.pow(1 - q / irl, 2.6); }
    var conv = ctx.createConvolver(); conv.buffer = ir; var rsend = gain(.5), rret = gain(.55);
    rsend.connect(conv); conv.connect(rret); rret.connect(mus); lOut.connect(rsend);
    /* --- ударные --- */
    var dbus = gain(.85); dbus.connect(mus);

    E.kick = function (t, v) {
      var o = osc('sine', 150, t, .3), g = gain(0);
      o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(45, t + .12);
      env(g, t, .002, v, .22); o.connect(g); g.connect(dbus);
      var c = noise(t, .012), cg = gain(0); env(cg, t, .001, v * .25, .012); c.connect(filt('highpass', 2500)).connect(cg); cg.connect(dbus);
    };
    E.snare = function (t, v) {
      var n = noise(t, .2), g = gain(0); env(g, t, .002, v, .17);
      n.connect(filt('bandpass', 1900, .8)).connect(g); g.connect(dbus); g.connect(rsend);
      var o = osc('triangle', 190, t, .12), og = gain(0); env(og, t, .002, v * .6, .09); o.connect(og); og.connect(dbus);
    };
    E.hat = function (t, v, open) {
      var d = open ? .28 : .04, n = noise(t, d), g = gain(0); env(g, t, .001, v, d);
      n.connect(filt('highpass', 7200)).connect(g); g.connect(dbus);
    };
    E.clap = function (t, v) {
      for (var i = 0; i < 3; i++) { var n = noise(t + i * .011, .05), g = gain(0); env(g, t + i * .011, .001, v * (i < 2 ? .6 : 1), i < 2 ? .02 : .16); n.connect(filt('bandpass', 1500, 1.1)).connect(g); g.connect(dbus); g.connect(rsend); }
    };
    E.crash = function (t, v) {
      var n = noise(t, 1.5), g = gain(0); env(g, t, .002, v, 1.4);
      n.connect(filt('highpass', 4200)).connect(g); g.connect(dbus);
    };
    /* --- гитара: пауэр-аккорд (корень, квинта, октава). mute — «глушение ладонью» --- */
    E.gtr = function (t, m, dur, v, mute) {
      var g = gain(0), f = filt('lowpass', mute ? 1500 : 5000, .6), iv = mute ? [0, 7] : [0, 7, 12], end = t + dur;
      for (var k = 0; k < iv.length; k++) [-7, 7].forEach(function (dt) {
        var o = osc('sawtooth', mtof(m + iv[k]), t, dur + .25); o.detune.value = dt; o.connect(f);
      });
      g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + .005);
      if (mute) g.gain.exponentialRampToValueAtTime(.0001, t + Math.min(dur, .11));
      else { g.gain.setValueAtTime(v, t + .02); g.gain.exponentialRampToValueAtTime(v * .6, end); g.gain.exponentialRampToValueAtTime(.0001, end + .12); }
      f.connect(g); g.connect(gIn);
    };
    E.bass = function (t, m, dur, v) {
      var f = filt('lowpass', 520, .7), g = gain(0);
      var a = osc('sawtooth', mtof(m), t, dur + .1), b = osc('sine', mtof(m - 12), t, dur + .1), bg = gain(.9);
      a.connect(f); b.connect(bg); bg.connect(f); f.connect(g); g.connect(mus);
      g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + .006); g.gain.setValueAtTime(v, t + dur * .7); g.gain.exponentialRampToValueAtTime(.0001, t + dur + .05);
    };
    E.lead = function (t, m, dur, v) {
      var g = gain(0), end = t + dur;
      var o1 = osc('sawtooth', mtof(m), t, dur + .2), o2 = osc('sawtooth', mtof(m), t, dur + .2); o2.detune.value = 9;
      var lfo = osc('sine', 5.6, t, dur + .2), lg = gain(0);
      lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(14, t + .3);
      lfo.connect(lg); lg.connect(o1.detune); lg.connect(o2.detune);
      o1.connect(g); o2.connect(g);
      g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + .02); g.gain.setValueAtTime(v * .85, end - .03); g.gain.exponentialRampToValueAtTime(.0001, end + .08);
      g.connect(lIn);
    };
    E.pad = function (t, notes, dur, v) {
      var g = gain(0), f = filt('lowpass', 2200, .5);
      f.frequency.setValueAtTime(600, t); f.frequency.linearRampToValueAtTime(2400, t + dur * .6);
      notes.forEach(function (m) { [-9, 9].forEach(function (dt) { var o = osc('sawtooth', mtof(m), t, dur + .9); o.detune.value = dt; o.connect(f); }); });
      g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + .3); g.gain.setValueAtTime(v, t + dur * .85); g.gain.exponentialRampToValueAtTime(.0001, t + dur + .7);
      f.connect(g); g.connect(mus); g.connect(rsend);
    };
    E.sbass = function (t, m, dur, v) {
      var f = filt('lowpass', 700, 3), g = gain(0), a = osc('sawtooth', mtof(m), t, dur + .1), b = osc('sawtooth', mtof(m), t, dur + .1);
      b.detune.value = 8; f.frequency.setValueAtTime(1900, t); f.frequency.exponentialRampToValueAtTime(240, t + dur);
      a.connect(f); b.connect(f); f.connect(g); g.connect(mus);
      g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + .004); g.gain.setValueAtTime(v, t + dur * .75); g.gain.exponentialRampToValueAtTime(.0001, t + dur + .04);
    };
    /* электропиано («клавиши») */
    E.keys = function (t, m, v) {
      var f = mtof(m), lp = filt('lowpass', 4800), g1 = gain(0), g2 = gain(0), g3 = gain(0);
      var a = osc('sine', f, t, 2.2), b = osc('sine', f * 2, t, 1), c = osc('triangle', f, t, 1.2), d = osc('sine', f * 7.01, t, .2);
      env(g1, t, .003, v, 1.8); env(g2, t, .003, v * .4, .6); env(g3, t, .002, v * .1, .07);
      a.connect(g1); c.connect(g1); b.connect(g2); d.connect(g3);
      g1.connect(lp); g2.connect(lp); g3.connect(lp); lp.connect(mus); lp.connect(rsend); lp.connect(dsend);
    };
    /* виолончель: смычковая атака, вибрато, тёплый тембр */
    E.cello = function (t, m, dur, v) {
      var f = filt('lowpass', 1700, .8), g = gain(0), end = t + dur, os = [];
      f.frequency.setValueAtTime(450, t); f.frequency.linearRampToValueAtTime(1700, t + .3);
      [-6, 6].forEach(function (dt) { var o = osc('sawtooth', mtof(m), t, dur + .6); o.detune.value = dt; o.connect(f); os.push(o); });
      var so = osc('sine', mtof(m), t, dur + .6), sg = gain(.7); so.connect(sg); sg.connect(g); os.push(so);
      var lfo = osc('sine', 5.2, t, dur + .6), lg = gain(0);
      lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(11, t + .6); lfo.connect(lg);
      os.forEach(function (o) { lg.connect(o.detune); });
      g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + .16); g.gain.setValueAtTime(v, end - .05); g.gain.exponentialRampToValueAtTime(.0001, end + .4);
      f.connect(g); g.connect(mus); g.connect(rsend);
    };
    E.sub = function (t, m, dur, v) {
      var o = osc('sine', mtof(m), t, dur + .5), o2 = osc('triangle', mtof(m), t, dur + .5), g = gain(0), g2 = gain(.35);
      o2.connect(g2); g2.connect(g); o.connect(g); g.connect(mus);
      g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + .12); g.gain.setValueAtTime(v, t + dur * .8); g.gain.exponentialRampToValueAtTime(.0001, t + dur + .4);
    };
    E.bell = function (t, m, v) {
      var f = mtof(m), o = osc('sine', f, t, 2), o2 = osc('sine', f * 2.76, t, 1), g = gain(0), g2 = gain(0);
      env(g, t, .003, v, 1.6); env(g2, t, .002, v * .35, .5);
      o.connect(g); o2.connect(g2); g.connect(mus); g.connect(rsend); g.connect(dsend); g2.connect(g);
    };
    E.swell = function (t, dur, v) {
      var s = ctx.createBufferSource(); s.buffer = nbuf; s.loop = true; s.start(t); s.stop(t + dur + .3);
      var f = filt('bandpass', 300, 1.5), g = gain(0);
      f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(2600, t + dur);
      g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + dur * .85); g.gain.exponentialRampToValueAtTime(.0001, t + dur + .3);
      s.connect(f); f.connect(g); g.connect(mus); g.connect(rsend);
    };
    E.pluck = function (t, m, v) {
      var o = osc('square', mtof(m), t, .25), f = filt('lowpass', 3400, 1.2), g = gain(0);
      f.frequency.setValueAtTime(3400, t); f.frequency.exponentialRampToValueAtTime(500, t + .14);
      env(g, t, .002, v, .16); o.connect(f); f.connect(g); g.connect(mus); g.connect(dsend);
    };

    /* --- планировщик музыки --- */
    E.tick = function () {
      var now = ctx.currentTime;
      while (E.next < now + .15) {
        E.song.play(E, E.step, E.next);
        E.next += E.spd; E.step = (E.step + 1) % E.song.steps;
      }
    };
    E.start = function (name, from) {
      var s = SONGS[name]; if (!s) return;
      E.song = s; E.name = name; E.step = from || 0; E.an = 0; E.spd = 60 / s.bpm / 4; E.next = ctx.currentTime + .08;
      dly.delayTime.value = 60 / s.bpm * .75;
      if (!E.timer) E.timer = setInterval(E.tick, 25);
      mus.gain.cancelScheduledValues(ctx.currentTime); mus.gain.setTargetAtTime(s.vol, ctx.currentTime, .6);
    };
    E.pause = function () {
      clearInterval(E.timer); E.timer = 0;
      mus.gain.cancelScheduledValues(ctx.currentTime); mus.gain.setTargetAtTime(0, ctx.currentTime, .08);
    };
  }

  /* ===================== песни ===================== */
  var SONGS = {};
  var MIN = [0, 3, 7], MAJ = [0, 4, 7];
  var CH = { Am: [45, MIN], F: [41, MAJ], C: [36, MAJ], G: [43, MAJ], E: [40, MAJ], Dm: [38, MIN] };
  function notesOf(r, ty, off) { return ty.map(function (i) { return r + off + i; }); }
  function lowBass(r) { while (r >= 48) r -= 12; while (r < 36) r += 12; return r; }
  function hit(ph, p, fn) { for (var i = 0; i < ph.length; i++) if (ph[i][0] === p) fn(ph[i]); }

  /* «invite»: мечтательный synthwave без ударных, ля минор, 80 bpm.
     Короткое вступление (4 такта: клавиши + виолончель) и три секции по 8 тактов, около полутора минут.
     cl — длина аккорда в шагах; keys — арпеджио играют «клавиши» (иначе — «пластинки») */
  var ISEC = [
    { cl: 16, ch: ['Am', 'F', 'C', 'G'], mask: 'x.x.x.x.x.x.x.x.', seq: [0, 1, 2, 3, 2, 1], keys: true, cel: 1 },
    { cl: 32, ch: ['Am', 'F', 'C', 'E'], mask: 'x.x.x.x.x.x.x.x.', seq: [0, 1, 2, 3, 2, 1], keys: false, cel: 2 },
    { cl: 32, ch: ['F', 'G', 'Am', 'Am'], mask: 'x..x..x..x..x...', seq: [0, 2, 3, 1], keys: false, cel: 2,
      mel: [[[0, 81, 8], [8, 79, 4], [12, 77, 4], [16, 76, 12]], [[0, 79, 8], [8, 76, 4], [12, 74, 4], [16, 74, 8], [24, 76, 8]],
            [[0, 81, 12], [12, 84, 4], [16, 83, 8], [24, 81, 8]], [[0, 76, 8], [8, 79, 8], [16, 81, 16]]] },
    { cl: 32, ch: ['Dm', 'Am', 'F', 'E'], mask: 'x.x.xxx.x.x.xxx.', seq: [0, 1, 2, 3, 2, 1, 3, 2], keys: false, cel: 3, ld: true,
      mel: [[[0, 77, 8], [8, 81, 8], [16, 84, 8], [24, 81, 8]], [[0, 84, 6], [6, 81, 2], [8, 79, 8], [16, 81, 16]],
            [[0, 77, 8], [8, 81, 8], [16, 84, 12], [28, 81, 4]], [[0, 83, 8], [8, 80, 8], [16, 76, 6], [22, 80, 2], [24, 83, 8]]] }
  ];
  var IST = [], ITOT = 0;
  ISEC.forEach(function (x, i) { IST[i] = ITOT; ITOT += x.cl * 4; });
  SONGS.invite = {
    bpm: 80, steps: ITOT, vol: .17,
    play: function (E, s, t) {
      var d = E.spd, si = 0, p = s & 15, i;
      while (si < 3 && s >= IST[si + 1]) si++;
      var sec = ISEC[si], rel = s - IST[si], ci = Math.floor(rel / sec.cl), q = rel % sec.cl, h = sec.cl >> 1;
      var c = CH[sec.ch[ci]], r = c[0], ty = c[1], tn = [0, ty[1], ty[2], 12];
      if (q === 0) {
        E.pad(t, notesOf(r, ty, 24).concat([r + 12]), d * sec.cl, .085);
        if (sec.cel < 3) E.cello(t, r + 12, d * (sec.cl - 1), .2);   /* в финале виолончель ведёт мелодию */
        if (si === 0 && ci === 0) E.swell(t, d * 4, .04);
        if (!sec.keys && sec.cel < 3 && si > 0) { notesOf(r, ty, 36).forEach(function (m, k) { E.keys(t + k * d * .5, m, .1); }); }
      }
      if (q === 0 || q === h) E.sub(t, r, d * (h - 2), q ? .34 : .42);
      if (sec.cel === 2 && q === h) E.cello(t, r + 19, d * (h - 1), .16);
      if (sec.mask.charAt(p) === 'x') {
        var n = E.an = (E.an | 0) + 1, k = sec.seq[n % sec.seq.length], note = r + 24 + tn[k] + (n % 9 === 8 ? 12 : 0);
        if (sec.keys) E.keys(t, note + 12, .15); else E.pluck(t, note, .085);
      }
      if (sec.mel) {
        var ph = sec.mel[ci];
        for (i = 0; i < ph.length; i++) if (ph[i][0] === q) {
          var h2 = ph[i];
          if (sec.ld) { E.lead(t, h2[1], d * h2[2], .15); E.cello(t, h2[1] - 12, d * h2[2], .24); if (h2[2] >= 8) E.bell(t, h2[1] + 12, .06); }
          else E.bell(t, h2[1], .16);
        }
      }
    }
  };

  /* «game»: динамичный synthwave, 118 bpm: Am – F – Dm – E. Ритм и бас звучат с самого начала,
     слои нарастают с каждым уровнем (L0 терминал → L1 малый барабан и арпеджио → L2 колокольчики и тарелки → L3 соло и двойные хэты) */
  var GCH = ['Am', 'F', 'Dm', 'E'];
  var GLEAD = [
    [[0, 81, 6], [6, 79, 2], [8, 76, 6], [14, 79, 2], [16, 81, 6], [22, 84, 2], [24, 83, 8]],
    [[0, 77, 6], [6, 81, 2], [8, 84, 6], [14, 81, 2], [16, 77, 6], [22, 76, 2], [24, 74, 8]],
    [[0, 74, 6], [6, 77, 2], [8, 81, 6], [14, 77, 2], [16, 74, 6], [22, 77, 2], [24, 81, 8]],
    [[0, 83, 6], [6, 80, 2], [8, 76, 6], [14, 80, 2], [16, 83, 6], [22, 84, 2], [24, 83, 8]]
  ];
  SONGS.game = {
    bpm: 118, steps: 128, vol: .17,
    play: function (E, s, t) {
      var d = E.spd, L = E.layer, ci = s >> 5, q = s & 31, p = s & 15, c = CH[GCH[ci]], r = c[0], ty = c[1], tn = [0, ty[1], ty[2], 12];
      if (q === 0) { E.pad(t, notesOf(r, ty, 24), d * 32, .07); if (ci === 0) E.swell(t, d * 8, .045); }
      /* бас: пульсирующие восьмые с октавным прыжком; на L3 — шестнадцатые */
      if (p % 2 === 0 || (L >= 3 && p % 4 === 3)) E.sbass(t, r + ((p === 6 || p === 14) ? 12 : (p === 10 ? 7 : 0)), d * 1.6, .38);
      if (q === 0) E.sub(t, r, d * 30, .3);
      /* ударные: бочка на каждую долю с самого начала; дальше — больше */
      if (p % 4 === 0) E.kick(t, L === 0 ? .55 : .85);
      if (L >= 1) { if (p === 4 || p === 12) { E.snare(t, .65); if (L >= 2) E.clap(t, .3); } if (p % 4 === 2) E.hat(t, .16, true); }
      if (L >= 2 && p % 2 === 1) E.hat(t, .09, false);
      if (L >= 3 && p % 4 === 2) E.kick(t, .45);
      if (L >= 2 && s === 0) E.crash(t, .4);
      if (L >= 2 && (ci & 1) === 1 && q >= 28) E.snare(t, .3 + (q - 28) * .1);          /* подводка к смене аккорда */
      /* арпеджио: на L1 восьмые «клавишами», на L2–L3 шестнадцатые «пластинками» */
      if (L >= 1) {
        var n = E.an = (E.an | 0) + 1, note = r + 24 + tn[[0, 1, 2, 3, 2, 1][n % 6]];
        if (L === 1 && p % 2 === 0) E.keys(t, note + 12, .1);
        else if (L >= 2) E.pluck(t, note, L >= 3 ? .075 : .06);
      }
      if (L >= 2 && q === 0) E.bell(t, r + 36, .09);
      if (L >= 3) { var ph = GLEAD[ci]; for (var i = 0; i < ph.length; i++) if (ph[i][0] === q) { E.lead(t, ph[i][1], d * ph[i][2], .15); E.cello(t, ph[i][1] - 12, d * ph[i][2], .15); } }
    }
  };

  /* «waltz»: вальс 3/4 (раз-два-три) для танца пары: бас на «раз», аккорды на «два-три», мелодия у «виолончели» */
  var WCH = [[48, MAJ], [45, MIN], [41, MAJ], [43, MAJ], [48, MAJ], [40, MIN], [41, MAJ], [43, MAJ], [45, MIN], [38, MIN], [43, MAJ], [48, MAJ], [41, MAJ], [43, MAJ], [48, MAJ], [48, MAJ]];
  var WMEL = [
    [[0, 76, 6], [6, 74, 3], [9, 72, 3]], [[0, 72, 6], [6, 76, 3], [9, 81, 3]], [[0, 77, 6], [6, 76, 3], [9, 74, 3]], [[0, 71, 6], [6, 74, 3], [9, 79, 3]],
    [[0, 76, 6], [6, 79, 3], [9, 76, 3]], [[0, 79, 6], [6, 76, 3], [9, 71, 3]], [[0, 72, 3], [3, 77, 3], [6, 81, 6]], [[0, 79, 6], [6, 74, 6]],
    [[0, 81, 6], [6, 79, 3], [9, 76, 3]], [[0, 77, 6], [6, 74, 3], [9, 77, 3]], [[0, 79, 6], [6, 74, 3], [9, 71, 3]], [[0, 72, 6], [6, 76, 6]],
    [[0, 81, 6], [6, 77, 3], [9, 72, 3]], [[0, 79, 6], [6, 74, 3], [9, 71, 3]], [[0, 72, 6], [6, 76, 3], [9, 79, 3]], [[0, 84, 12]]
  ];
  SONGS.waltz = {
    bpm: 150, steps: 192, vol: .2,
    play: function (E, s, t) {
      var bar = Math.floor(s / 12), q = s % 12, d = E.spd, c = WCH[bar], r = c[0], ty = c[1], base = 60 + (r % 12);
      if (q === 0) { E.sbass(t, lowBass(r), d * 3.5, .4); E.pad(t, notesOf(base, ty, 0), d * 12, .05); }
      if (q === 4 || q === 8) notesOf(base, ty, 0).forEach(function (m, k) { E.keys(t + k * .006, m, q === 4 ? .08 : .065); });
      hit(WMEL[bar], q, function (h) { E.cello(t, h[1], d * h[2] * .95, .17); E.bell(t, h[1] + 12, .05); });
    }
  };

  /* ===================== звуковые эффекты ===================== */
  var X = {};
  function blip(E, t, type, f1, f2, a, peak, d, to) {
    var o = E.osc(type, f1, t, a + d + .05), g = E.gain(0);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + a + d);
    E.env(g, t, a, peak, d); o.connect(g); g.connect(to || E.sfx);
  }
  X.tick = function (E, t) { blip(E, t, 'square', 1900, 0, .001, .08, .035); };
  X.pop = function (E, t) { blip(E, t, 'sine', 720, 230, .002, .22, .1); };
  X.select = function (E, t, a) { var f = 520 * Math.pow(2, (a || 0) / 12); blip(E, t, 'triangle', f, 0, .003, .2, .13); blip(E, t, 'sine', f * 2, 0, .003, .08, .1); };
  X.remove = function (E, t) { blip(E, t, 'triangle', 460, 300, .003, .18, .09); };
  X.move = function (E, t) {           /* карточка скользит и ложится на место */
    var n = E.noise(t, .1), g = E.gain(0), f = E.filt('bandpass', 700, 1.2);
    f.frequency.setValueAtTime(700, t); f.frequency.exponentialRampToValueAtTime(2600, t + .09);
    E.env(g, t, .01, .28, .09); n.connect(f); f.connect(g); g.connect(E.sfx);
    blip(E, t + .07, 'sine', 170, 85, .002, .28, .09);
  };
  X.ratchet = function (E, t) {        /* щелчки механического барабана */
    for (var j = 0; j < 3; j++) {
      var n2 = E.noise(t + j * .024, .02), g2 = E.gain(0);
      E.env(g2, t + j * .024, .001, .3 - j * .06, .02);
      n2.connect(E.filt('bandpass', 2600 - j * 350, 2)).connect(g2); g2.connect(E.sfx);
    }
    blip(E, t + .07, 'sine', 140, 90, .002, .2, .08);
  };
  X.wrong = function (E, t) {
    var f = E.filt('lowpass', 900), g = E.gain(0);
    [0, 9].forEach(function (dt) { var o = E.osc('sawtooth', 190, t, .4); o.detune.value = dt; o.frequency.exponentialRampToValueAtTime(92, t + .3); o.connect(f); });
    E.env(g, t, .01, .26, .3); f.connect(g); g.connect(E.sfx);
  };
  X.right = function (E, t) { blip(E, t, 'triangle', 660, 0, .004, .22, .28); blip(E, t + .09, 'triangle', 990, 0, .004, .22, .4); };
  X.hint = function (E, t) { [1319, 1760, 2093, 2637].forEach(function (f, i) { blip(E, t + i * .055, 'sine', f, 0, .003, .13, .28); }); };
  X.toast = function (E, t) { blip(E, t, 'sine', 1046, 0, .003, .12, .2); blip(E, t + .08, 'sine', 1568, 0, .003, .1, .26); };
  X.type = function (E, t) {
    if (E.lastType && t - E.lastType < .05) return; E.lastType = t;
    var n = E.noise(t, .02), g = E.gain(0); E.env(g, t, .001, .05, .014); n.connect(E.filt('highpass', 3200)).connect(g); g.connect(E.sfx);
  };
  X.modal = function (E, t) {
    [1175, 1760, 2349].forEach(function (f, i) { blip(E, t + i * .06, 'sine', f, 0, .01, .12, .6); });
  };
  X.meow = function (E, t, a) {        /* мяу: пилообразный тон с «гласными» формантами */
    var b = (a || 1) * 470, o = E.osc('sawtooth', b, t, .7), g = E.gain(0), mix = E.gain(1);
    o.frequency.setValueAtTime(b * .85, t); o.frequency.exponentialRampToValueAtTime(b * 1.7, t + .15); o.frequency.exponentialRampToValueAtTime(b * .75, t + .55);
    var lfo = E.osc('sine', 7, t, .7), lg = E.gain(9); lfo.connect(lg); lg.connect(o.detune);
    var f1 = E.filt('bandpass', 650, 4), f2 = E.filt('bandpass', 2300, 6), g2 = E.gain(.5);
    f1.frequency.setValueAtTime(600, t); f1.frequency.linearRampToValueAtTime(1100, t + .17); f1.frequency.linearRampToValueAtTime(650, t + .55);
    o.connect(f1); o.connect(f2); f1.connect(mix); f2.connect(g2); g2.connect(mix); mix.connect(g);
    g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(.5, t + .05); g.gain.setValueAtTime(.45, t + .3); g.gain.exponentialRampToValueAtTime(.0001, t + .6);
    g.connect(E.sfx);
  };
  X.win = function (E, t) {            /* восходящее арпеджио + аккорд */
    E.pad(t, [57, 60, 64], .5, .16);
    [69, 72, 76, 81].forEach(function (m, i) { blip(E, t + i * .07, 'triangle', mtof(m), 0, .004, .2, .3); });
    E.kick(t, .8); E.clap(t + .01, .3);
  };
  X.final = function (E, t) {          /* большой финал */
    E.pad(t, [45, 57, 60, 64], 1.8, .2); E.kick(t, 1); E.clap(t, .6); E.crash(t, .6);
    [69, 72, 76, 81, 84, 88].forEach(function (m, i) { blip(E, t + .1 + i * .09, 'triangle', mtof(m), 0, .004, .22, .5); });
  };

  /* ===================== управление ===================== */
  var ctx, E, on = false, held = false, started = false, want = 'invite', wantFrom = 0, layer = 0, pref = null;
  try { pref = localStorage.getItem(LS); } catch (e) {}
  function savePref(v) { pref = v; try { localStorage.setItem(LS, v); } catch (e) {} }

  var btn;
  function ui() {
    if (!btn) return;
    btn.className = 'snd' + (on ? ' on' : '');
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.title = on ? 'Выключить звук' : 'Включить музыку и звуки';
    btn.setAttribute('aria-label', btn.title);
  }
  function begin() {
    if (!AC) return false;
    if (!ctx) { ctx = new AC(); E = new Engine(ctx, ctx.destination); }
    E.layer = layer;
    on = true; savePref('1'); ui();
    var go = function () { if (on && !held) E.start(want, wantFrom); };
    if (ctx.state === 'suspended') ctx.resume().then(go, go); else go();
    return true;
  }
  function end() { on = false; savePref('0'); if (E) E.pause(); ui(); }

  S.song = function (name, from) { want = name; wantFrom = from || 0; if (on && E && !held) E.start(want, wantFrom); };
  /* пауза на время, пока поверх открыта другая страница со своей музыкой; не меняет настройку «звук вкл/выкл» */
  S.hold = function () { if (held) return; held = true; if (E) E.pause(); };
  S.release = function () { if (!held) return; held = false; if (on && E) { var go = function () { if (on && !held) E.start(E.name || want, E.name ? E.step : wantFrom); }; if (ctx.state === 'suspended') ctx.resume().then(go, go); else go(); } };
  var prev = null;      /* временная песня (вальс): запоминаем, что играло, и потом возвращаем с того же места */
  S.temp = function (name) { if (!prev) prev = { n: (E && E.name) || want, s: (E && E.step) || wantFrom }; S.song(name, 0); };
  S.back = function () { if (prev) { var q = prev; prev = null; S.song(q.n, q.s); } };
  S.layer = function (n) { layer = n; if (E) E.layer = n; };
  S.play = function (name, a) {
    if (!on || held || !E || !X[name] || ctx.state !== 'running') return;
    try { X[name](E, ctx.currentTime + .005, a); } catch (e) {}
  };
  S.isOn = function () { return on; };
  S.muted = function () { return pref === '0'; };
  S.supported = function () { return !!AC; };
  S._E = Engine; S._songs = SONGS; S._sfx = X;   /* для автотестов */

  /* кнопка и автозапуск по первому касанию (браузеры не разрешают играть без жеста) */
  if (AC && document.body) {
    var st = document.createElement('style');
    st.textContent = '.snd{position:fixed;top:max(10px,env(safe-area-inset-top));right:max(10px,env(safe-area-inset-right));z-index:30;width:44px;height:44px;border-radius:50%;' +
      'border:1px solid var(--s4,#aeb5bc);background:#ffffffdd;color:var(--s5,#5f666e);cursor:pointer;padding:0;display:flex;align-items:center;justify-content:center;' +
      'box-shadow:0 4px 14px #3f464f44;-webkit-tap-highlight-color:transparent;transition:transform .15s}' +
      ''+'@media (hover:hover) and (pointer:fine){.snd:hover{transform:scale(1.08);box-shadow:0 6px 18px #3f464f66}}.snd:focus-visible{transform:scale(1.08);box-shadow:0 6px 18px #3f464f66;outline:none}.snd:focus:not(:focus-visible){outline:none}.snd:active{transform:scale(.92)}.snd svg{width:22px;height:22px}.snd .w{display:none}.snd.on .w{display:inline}.snd.on .x{display:none}' +
      '.snd.on{background:#fff;color:#b04458}';
    document.head.appendChild(st);
    btn = document.createElement('button'); btn.type = 'button'; btn.id = 'snd';
    btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><g class="w"><path d="M16.5 8.5a5 5 0 0 1 0 7"/><path d="M19 6a8.5 8.5 0 0 1 0 12"/></g><g class="x"><path d="M17 9l5 6M22 9l-5 6"/></g></svg>';
    document.body.appendChild(btn); ui();
    btn.addEventListener('click', function () { if (on) end(); else begin(); });

    var evs = ['pointerdown', 'mousedown', 'click', 'touchend', 'keydown'];
    var gesture = function (e) {
      if (started || pref === '0') return;
      if (e.target && e.target.closest && e.target.closest('#snd')) return;
      if (begin()) {
        var done = function () { if (ctx && ctx.state === 'running') { started = true; evs.forEach(function (n) { document.removeEventListener(n, gesture, true); }); } };
        if (ctx.resume) ctx.resume().then(done, function () {}); else done();
      }
    };
    if (pref !== '0') evs.forEach(function (n) { document.addEventListener(n, gesture, true); });
    /* попытка включить музыку сразу при загрузке (сработает там, где браузер это разрешает) */
    if (pref !== '0') {
      try {
        ctx = new AC(); E = new Engine(ctx, ctx.destination); E.layer = layer;
        var auto = function () {
          if (ctx.state === 'running' && !on && !held && pref !== '0') {
            on = true; started = true; ui(); E.layer = layer; E.start(want, wantFrom);
            evs.forEach(function (n) { document.removeEventListener(n, gesture, true); });
          }
        };
        ctx.onstatechange = auto; setTimeout(auto, 0);
      } catch (e) {}
    }
    /* вернулись из другого приложения/вкладки (например, из Telegram): iOS оставляет звук «прерванным» — будим его и запускаем музыку заново */
    var wakeArmed = false;
    function wake() {
      if (!ctx || !on || held) return;
      var go = function () { if (on && !held && ctx.state === 'running' && E) E.start(E.name || want, E.name ? E.step : wantFrom); };
      var p; try { p = ctx.resume(); } catch (e) {}
      if (p && p.then) p.then(go, function () {}); else go();
      if (ctx.state !== 'running') armWake();
    }
    function armWake() {   /* если сама вернуть звук не вышло — сделаем это при первом касании */
      if (wakeArmed || !ctx) return; wakeArmed = true;
      var h = function () { if (ctx.state === 'running') { off(); return; } wake(); };
      var off = function () { wakeArmed = false; evs.forEach(function (n) { document.removeEventListener(n, h, true); }); };
      evs.forEach(function (n) { document.addEventListener(n, h, true); });
      ctx.addEventListener('statechange', function sc() { if (ctx.state === 'running') { ctx.removeEventListener('statechange', sc); off(); } });
    }
    document.addEventListener('visibilitychange', function () {
      if (!ctx) return;
      if (document.hidden) { try { ctx.suspend(); } catch (e) {} } else wake();
    });
    window.addEventListener('pageshow', wake);
    window.addEventListener('focus', wake);
  }
})();
