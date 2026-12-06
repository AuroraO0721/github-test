/* 夜班 · 音频（全部用 WebAudio 现场合成，不依赖任何素材文件） */
(function () {
  'use strict';
  var NS = (window.NS = window.NS || {});
  var A = (NS.audio = {});
  var ctx = null, master = null, amb = null, noiseBuf = null;
  var muted = false;
  var radioTimer = null, radioNodes = null;
  var heartTimer = null, heartLevel = 0;

  function now() { return ctx.currentTime; }

  function makeNoise(sec) {
    var b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * sec), ctx.sampleRate);
    var d = b.getChannelData(0);
    for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }

  A.init = function () {
    if (ctx) { A.resume(); return; }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.85;
    master.connect(ctx.destination);
    noiseBuf = makeNoise(2);
    amb = ctx.createGain();
    amb.gain.value = 0.0001;
    amb.connect(master);
    amb.gain.setTargetAtTime(1, now(), 0.7);
    startAmbience();
  };
  A.resume = function () { if (ctx && ctx.state === 'suspended') ctx.resume(); };
  A.toggleMute = function () {
    muted = !muted;
    if (master) master.gain.setTargetAtTime(muted ? 0 : 0.85, now(), 0.05);
    return muted;
  };

  /* ---------- 环境底噪 ---------- */
  function startAmbience() {
    // 低频嗡鸣
    var o1 = ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 47;
    var f1 = ctx.createBiquadFilter(); f1.type = 'lowpass'; f1.frequency.value = 150;
    var g1 = ctx.createGain(); g1.gain.value = 0.09;
    o1.connect(f1); f1.connect(g1); g1.connect(amb); o1.start();

    var o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = 55.5;
    var g2 = ctx.createGain(); g2.gain.value = 0.07;
    o2.connect(g2); g2.connect(amb); o2.start();

    // 冰柜压缩机
    var o3 = ctx.createOscillator(); o3.type = 'triangle'; o3.frequency.value = 100;
    var g3 = ctx.createGain(); g3.gain.value = 0.022;
    var compressor = ctx.createGain();
    o3.connect(g3); g3.connect(compressor); compressor.connect(amb); o3.start();
    var lfo = ctx.createOscillator(); lfo.frequency.value = 0.13;
    var lg = ctx.createGain(); lg.gain.value = 0.012;
    lfo.connect(lg); lg.connect(g3.gain); lfo.start();

    // 日光灯电流声
    var o4 = ctx.createOscillator(); o4.type = 'square'; o4.frequency.value = 120;
    var f4 = ctx.createBiquadFilter(); f4.type = 'highpass'; f4.frequency.value = 2600;
    var g4 = ctx.createGain(); g4.gain.value = 0.0035;
    o4.connect(f4); f4.connect(g4); g4.connect(amb); o4.start();

    // 空气流动
    var n = ctx.createBufferSource(); n.buffer = noiseBuf; n.loop = true;
    var nf = ctx.createBiquadFilter(); nf.type = 'lowpass'; nf.frequency.value = 420;
    var ng = ctx.createGain(); ng.gain.value = 0.05;
    n.connect(nf); nf.connect(ng); ng.connect(amb); n.start();
    A._ambNodes = { compressor: compressor };
  }

  A.setCompressor = function (on) {
    if (!ctx) return;
    A._ambNodes.compressor.gain.setTargetAtTime(on ? 1 : 0, now(), 0.08);
  };

  /* ---------- 基础发声器 ---------- */
  function tone(freq, t0, dur, type, vol, dest) {
    var o = ctx.createOscillator(); o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t0);
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(dest || master);
    o.start(t0); o.stop(t0 + dur + 0.05);
    return o;
  }
  function noiseHit(t0, dur, type, freq, q, vol, dest) {
    var s = ctx.createBufferSource(); s.buffer = noiseBuf;
    s.loopStart = 0; s.loop = true;
    var f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q || 1;
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f); f.connect(g); g.connect(dest || master);
    s.start(t0, Math.random() * 1.5); s.stop(t0 + dur + 0.05);
  }

  /* ---------- 具体音效 ---------- */
  A.step = function () {
    if (!ctx) return;
    noiseHit(now(), 0.07, 'bandpass', 320 + Math.random() * 120, 1.4, 0.16);
    noiseHit(now() + 0.02, 0.05, 'lowpass', 140, 0.7, 0.2);
  };
  A.beep = function () { if (!ctx) return; tone(1480, now(), 0.07, 'square', 0.07); };
  A.pay = function () {
    if (!ctx) return;
    var t = now();
    tone(880, t, 0.12, 'sine', 0.14);
    tone(1175, t + 0.1, 0.12, 'sine', 0.14);
    tone(1568, t + 0.2, 0.3, 'sine', 0.16);
  };
  A.chime = function () {
    if (!ctx) return;
    var t = now();
    tone(659, t, 0.45, 'sine', 0.13);
    tone(523, t + 0.32, 0.7, 'sine', 0.13);
  };
  A.buzz = function (n) {
    if (!ctx) return;
    var t = now();
    for (var i = 0; i < (n || 2); i++) {
      var o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = 155;
      var g = ctx.createGain(); g.gain.value = 0;
      var am = ctx.createOscillator(); am.frequency.value = 27;
      var ag = ctx.createGain(); ag.gain.value = 0.06;
      am.connect(ag); ag.connect(g.gain);
      var t0 = t + i * 0.42;
      g.gain.setValueAtTime(0.06, t0);
      g.gain.setValueAtTime(0, t0 + 0.3);
      o.connect(g); g.connect(master);
      o.start(t0); am.start(t0); o.stop(t0 + 0.32); am.stop(t0 + 0.32);
    }
  };
  A.knock = function () {
    if (!ctx) return;
    var t = now();
    for (var i = 0; i < 3; i++) {
      var t0 = t + i * 0.34;
      tone(92, t0, 0.16, 'sine', 0.7);
      noiseHit(t0, 0.05, 'lowpass', 500, 0.7, 0.35);
    }
  };
  A.thud = function () {
    if (!ctx) return;
    tone(70, now(), 0.25, 'sine', 0.5);
    noiseHit(now(), 0.08, 'lowpass', 300, 0.7, 0.25);
  };
  A.click = function () {
    if (!ctx) return;
    noiseHit(now(), 0.03, 'highpass', 1800, 0.7, 0.25);
    tone(1900, now() + 0.01, 0.03, 'square', 0.03);
  };
  A.flicker = function () {
    if (!ctx) return;
    var t = now();
    for (var i = 0; i < 5; i++) noiseHit(t + i * 0.07 + Math.random() * 0.03, 0.03, 'highpass', 3000, 0.7, 0.08);
    tone(120, t, 0.5, 'sawtooth', 0.03);
  };
  A.paper = function () {
    if (!ctx) return;
    var t = now();
    for (var i = 0; i < 6; i++) noiseHit(t + i * 0.05, 0.06, 'highpass', 2400 + Math.random() * 1500, 0.7, 0.12);
  };
  A.door = function () {
    if (!ctx) return;
    noiseHit(now(), 0.25, 'bandpass', 240, 2, 0.12);
    tone(140, now(), 0.3, 'sine', 0.08);
  };
  A.sting = function () {
    if (!ctx) return;
    var t = now(), fs = [220, 233.1, 311.1, 466.2, 622.3];
    var f = ctx.createBiquadFilter(); f.type = 'lowpass';
    f.frequency.setValueAtTime(200, t);
    f.frequency.exponentialRampToValueAtTime(3200, t + 1.4);
    f.connect(master);
    fs.forEach(function (fr) {
      var o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = fr;
      o.detune.value = (Math.random() - 0.5) * 30;
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.075, t + 0.9);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.8);
      o.connect(g); g.connect(f); o.start(t); o.stop(t + 3);
    });
    noiseHit(t, 1.2, 'highpass', 5000, 0.7, 0.05);
  };
  A.whisper = function (dur) {
    if (!ctx) return;
    var t = now(); dur = dur || 2.2;
    var s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    var f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 5;
    f.frequency.setValueAtTime(900, t);
    var g = ctx.createGain();
    var lfo = ctx.createOscillator(); lfo.frequency.value = 5.5;
    var lg = ctx.createGain(); lg.gain.value = 700;
    lfo.connect(lg); lg.connect(f.frequency);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.22, t + 0.3);
    g.gain.setValueAtTime(0.22, t + dur - 0.5);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(master);
    s.start(t); lfo.start(t); s.stop(t + dur + 0.1); lfo.stop(t + dur + 0.1);
  };
  A.powerDown = function () {
    if (!ctx) return;
    var t = now();
    var o = ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(190, t);
    o.frequency.exponentialRampToValueAtTime(28, t + 1.6);
    var f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500;
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.2, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.8);
    o.connect(f); f.connect(g); g.connect(master); o.start(t); o.stop(t + 1.9);
  };
  // 整个环境声床的音量由游戏按"停电 / 猎杀 / 死寂"统一调度
  A.setAmbLevel = function (v) {
    if (!ctx) return;
    amb.gain.setTargetAtTime(Math.max(0.0001, v), now(), 0.5);
  };
  A.powerUp = function () {
    if (!ctx) return;
    var t = now();
    A.flicker();
    tone(100, t, 0.6, 'sawtooth', 0.06);
  };
  A.drone = function (dur) {
    if (!ctx) return;
    var t = now(); dur = dur || 4;
    [41, 61.7].forEach(function (fr) {
      var o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = fr;
      var f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 260;
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.22, t + dur * 0.6);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(f); f.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.1);
    });
  };

  /* ---------- 心跳 ----------
     单链式调度：每跳完一次，再按当时最新的危险度决定下一跳的间隔。
     （原来每 500ms 重置一次定时器，间隔一旦大于 500ms 就永远等不到第二跳） */
  A._beats = 0;
  A.setHeart = function (level) { // 0..1
    heartLevel = level;
    if (!ctx) return;
    if (level <= 0) { if (heartTimer) { clearTimeout(heartTimer); heartTimer = null; } return; }
    if (heartTimer) return;
    var beat = function () {
      if (!ctx || heartLevel <= 0) { heartTimer = null; return; }
      var t = now(), v = 0.25 + heartLevel * 0.55;
      tone(58, t, 0.13, 'sine', v);
      tone(52, t + 0.17, 0.16, 'sine', v * 0.7);
      A._beats++;
      heartTimer = setTimeout(beat, Math.max(260, Math.round(1050 - heartLevel * 620)));
    };
    beat();
  };

  /* ---------- 收音机 ----------
     mellow：两点之前，略带怀旧感的夜间电台和弦（柔和、有人味）
     eerie ：两点之后，信号走音的诡异旋律 */
  var MELLOW = [[261.63, 329.63, 392.0, 493.88], [220.0, 261.63, 329.63, 392.0], [174.61, 220.0, 261.63, 349.23], [196.0, 246.94, 293.66, 392.0]];
  function radioTick() {
    if (!radioNodes) return;
    var tt = now(), n = radioNodes, out = n.out;
    n.i++;
    if (n.mode === 'mellow') {
      if (n.i % 3) return;
      var ch = MELLOW[((n.i / 3) | 0) % MELLOW.length];
      ch.forEach(function (fr, k) {
        var o = ctx.createOscillator(); o.type = k % 2 ? 'sine' : 'triangle'; o.frequency.value = fr;
        var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1300;
        var og = ctx.createGain();
        og.gain.setValueAtTime(0.0001, tt);
        og.gain.exponentialRampToValueAtTime(0.085, tt + 0.6);
        og.gain.setValueAtTime(0.085, tt + 1.4);
        og.gain.exponentialRampToValueAtTime(0.0001, tt + 2.6);
        o.connect(lp); lp.connect(og); og.connect(out);
        o.start(tt); o.stop(tt + 2.7);
      });
      return;
    }
    var scale = [392, 466.2, 523.3, 587.3, 698.5, 622.3, 523.3, 466.2];
    var fr = scale[n.i % scale.length] * (n.i % 5 === 4 ? 0.5 : 1) * (1 + (Math.random() - 0.5) * 0.07);
    var o1 = ctx.createOscillator(); o1.type = 'triangle';
    o1.frequency.setValueAtTime(fr, tt);
    o1.frequency.linearRampToValueAtTime(fr * 0.97, tt + 0.7);
    var g1 = ctx.createGain();
    g1.gain.setValueAtTime(0.0001, tt);
    g1.gain.exponentialRampToValueAtTime(0.09, tt + 0.03);
    g1.gain.exponentialRampToValueAtTime(0.0001, tt + 0.85);
    var bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1300; bp.Q.value = 1.2;
    o1.connect(bp); bp.connect(g1); g1.connect(out);
    o1.start(tt); o1.stop(tt + 0.9);
  }
  A.radioOn = function (mode) {
    if (!ctx || radioNodes) return;
    var t = now();
    var out = ctx.createGain(); out.gain.value = 0.0001;
    out.gain.exponentialRampToValueAtTime(mode === 'mellow' ? 0.36 : 0.5, t + 0.4);
    out.connect(master);
    var s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    var f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 0.8;
    var g = ctx.createGain(); g.gain.value = mode === 'mellow' ? 0.018 : 0.05;
    s.connect(f); f.connect(g); g.connect(out); s.start();
    radioNodes = { out: out, src: s, g: g, mode: mode === 'mellow' ? 'mellow' : 'eerie', i: -1 };
    radioTick();
    radioTimer = setInterval(radioTick, 720);
  };
  A.radioMode = function (mode) {   // 同一个电台，信号突然变了
    if (!radioNodes || radioNodes.mode === mode) return;
    radioNodes.mode = mode; radioNodes.i = -1;
    radioNodes.g.gain.setTargetAtTime(mode === 'mellow' ? 0.018 : 0.05, now(), 0.3);
  };
  A.radioOff = function () {
    if (!radioNodes) return;
    var t = now();
    try { radioNodes.out.gain.setTargetAtTime(0.0001, t, 0.05); } catch (e) {}
    var n = radioNodes;
    setTimeout(function () { try { n.src.stop(); } catch (e) {} }, 300);
    clearInterval(radioTimer);
    radioNodes = null;
    A.click();
  };
  A.radioPlaying = function () { return !!radioNodes; };

  /* ---------- 恐怖向补充音效 ---------- */
  function panned(dest) {
    if (!ctx.createStereoPanner) return dest || master;
    var p = ctx.createStereoPanner();
    p.pan.value = (Math.random() * 2 - 1) * 0.8;
    p.connect(dest || master);
    return p;
  }
  // 贴在后颈的呼吸声
  A.breath = function (dur, pan) {
    if (!ctx) return;
    var t = now(); dur = dur || 3.2;
    var s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    var f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1100; f.Q.value = 1.4;
    var g = ctx.createGain(); g.gain.value = 0;
    var out = pan === undefined ? panned() : panTo(pan);
    // 吸——呼
    var half = dur / 2;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.16, t + half * 0.45);
    g.gain.linearRampToValueAtTime(0.02, t + half);
    g.gain.linearRampToValueAtTime(0.12, t + half * 1.45);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    f.frequency.setValueAtTime(900, t);
    f.frequency.linearRampToValueAtTime(1500, t + half * 0.45);
    f.frequency.linearRampToValueAtTime(700, t + dur);
    s.connect(f); f.connect(g); g.connect(out);
    s.start(t); s.stop(t + dur + 0.1);
  };
  // 木门 / 地板的吱呀声
  A.creak = function () {
    if (!ctx) return;
    var t = now(), out = panned();
    var o = ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(190 + Math.random() * 80, t);
    o.frequency.linearRampToValueAtTime(120 + Math.random() * 60, t + 0.5);
    o.frequency.linearRampToValueAtTime(240, t + 0.9);
    var f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 6;
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.09, t + 0.15);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.0);
    o.connect(f); f.connect(g); g.connect(out);
    o.start(t); o.stop(t + 1.1);
  };
  // 远处走远的脚步
  A.farSteps = function (n) {
    if (!ctx) return;
    var t = now(), out = panned();
    for (var i = 0; i < (n || 5); i++) {
      var t0 = t + i * (0.52 + Math.random() * 0.08), v = 0.22 * (1 - i / (n + 2));
      tone(64, t0, 0.12, 'sine', v, out);
      noiseHit(t0, 0.05, 'lowpass', 260, 0.7, v * 0.6, out);
    }
  };
  // 极轻的一声闷响（方向不定）
  A.farThud = function () {
    if (!ctx) return;
    var out = panned();
    tone(48, now(), 0.35, 'sine', 0.3, out);
    noiseHit(now(), 0.1, 'lowpass', 180, 0.7, 0.12, out);
  };
  // 压迫感低频：随"被注意到"次数升高
  var dread = null;
  A.setDread = function (level) {
    if (!ctx) return;
    if (!dread) {
      var out = ctx.createGain(); out.gain.value = 0.0001; out.connect(master);
      var f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 120; f.connect(out);
      [36.7, 38.9, 55.2].forEach(function (fr) {
        var o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = fr;
        o.connect(f); o.start();
      });
      var lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
      var lg = ctx.createGain(); lg.gain.value = 25; lfo.connect(lg); lg.connect(f.frequency); lfo.start();
      dread = out;
    }
    dread.gain.setTargetAtTime(Math.max(0.0001, level * 0.2), now(), 1.5);
  };
  // 屏幕雪花噪点声
  A.staticBurst = function (dur) {
    if (!ctx) return;
    var t = now(); dur = dur || 0.5;
    var s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    var f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 2500;
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.16, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(master);
    s.start(t); s.stop(t + dur + 0.05);
  };

  /* ---------- 环境互动音效 ---------- */
  // 冷气 / 蒸汽的"嘶——"
  A.hiss = function (dur, vol) {
    if (!ctx) return;
    var t = now(); dur = dur || 1.2;
    var s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    var f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 3800;
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.09, t + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(master);
    s.start(t); s.stop(t + dur + 0.05);
  };
  // 水龙头：返回句柄，可以随时关掉
  A.waterOn = function () {
    if (!ctx) return { stop: function () { } };
    var t = now();
    var s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    var f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2300; f.Q.value = 0.6;
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.1, t + 0.08);
    s.connect(f); f.connect(g); g.connect(master);
    s.start(t);
    return {
      stop: function () {
        try { g.gain.setTargetAtTime(0.0001, now(), 0.05); s.stop(now() + 0.3); } catch (e) { }
      }
    };
  };
  A.flush = function () {
    if (!ctx) return;
    var t = now();
    var s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    var f = ctx.createBiquadFilter(); f.type = 'lowpass';
    f.frequency.setValueAtTime(2600, t);
    f.frequency.exponentialRampToValueAtTime(240, t + 2.6);
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.2, t + 0.12);
    g.gain.setValueAtTime(0.2, t + 1.4);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 3.2);
    s.connect(f); f.connect(g); g.connect(master);
    s.start(t); s.stop(t + 3.3);
    tone(88, t + 2.6, 0.5, 'sine', 0.2);
  };
  A.dryer = function (dur) {
    if (!ctx) return;
    var t = now(); dur = dur || 3;
    var s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    var f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 950; f.Q.value = 0.5;
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.2, t + 0.25);
    g.gain.setValueAtTime(0.2, t + dur - 0.2);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(master);
    s.start(t); s.stop(t + dur + 0.05);
    tone(118, t, dur, 'sawtooth', 0.05);
  };
  A.breaker = function () {
    if (!ctx) return;
    var t = now();
    noiseHit(t, 0.06, 'lowpass', 900, 0.7, 0.5);
    tone(140, t, 0.09, 'square', 0.12);
    tone(46, t + 0.02, 0.5, 'sine', 0.4);
  };
  A.vend = function () {
    if (!ctx) return;
    var t = now();
    tone(180, t, 0.08, 'square', 0.08);
    noiseHit(t + 0.25, 0.1, 'bandpass', 600, 1.2, 0.3);
    tone(96, t + 0.45, 0.18, 'sine', 0.45);
    noiseHit(t + 0.45, 0.07, 'lowpass', 400, 0.7, 0.25);
  };
  A.micro = function (dur) {
    if (!ctx) return;
    var t = now(); dur = dur || 4;
    tone(100, t, dur, 'sawtooth', 0.035);
    tone(200, t, dur, 'sine', 0.03);
    noiseHit(t, dur, 'bandpass', 320, 0.8, 0.04);
  };
  A.ding = function () {
    if (!ctx) return;
    tone(1975, now(), 0.9, 'sine', 0.16);
    tone(2637, now(), 0.6, 'sine', 0.06);
  };
  A.servo = function () {
    if (!ctx) return;
    var t = now();
    var o = ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(210, t); o.frequency.linearRampToValueAtTime(270, t + 0.5);
    var f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1400; f.Q.value = 3;
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.05, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
    o.connect(f); f.connect(g); g.connect(master);
    o.start(t); o.stop(t + 0.65);
  };
  A.slide = function () {
    if (!ctx) return;
    var t = now();
    noiseHit(t, 0.5, 'bandpass', 420, 1.6, 0.14);
    tone(70, t, 0.5, 'sine', 0.12);
  };
  A.rattle = function () {
    if (!ctx) return;
    var t = now();
    for (var i = 0; i < 5; i++) noiseHit(t + i * 0.07 + Math.random() * 0.03, 0.06, 'bandpass', 500 + Math.random() * 500, 1.4, 0.2);
    tone(120, t, 0.2, 'sine', 0.18);
  };
  A.thump = function () {
    if (!ctx) return;
    tone(110, now(), 0.14, 'sine', 0.35);
    noiseHit(now(), 0.06, 'lowpass', 700, 0.7, 0.25);
  };
  A.drip = function () {
    if (!ctx) return;
    var t = now(), out = panned();
    tone(1500, t, 0.05, 'sine', 0.09, out);
    tone(900, t + 0.03, 0.06, 'sine', 0.07, out);
  };
  A.bubble = function (dur) {
    if (!ctx) return;
    var t = now(); dur = dur || 2.5;
    for (var i = 0; i < dur * 9; i++) tone(180 + Math.random() * 260, t + Math.random() * dur, 0.07, 'sine', 0.05);
    noiseHit(t, dur, 'bandpass', 700, 0.8, 0.03);
  };
  // 隔间里传出的敲击
  A.tap = function (n, pan) {
    if (!ctx) return;
    var t = now(), out = pan === undefined ? master : panTo(pan);
    for (var i = 0; i < (n || 3); i++) {
      var t0 = t + i * 0.3;
      tone(150, t0, 0.07, 'sine', 0.4, out);
      noiseHit(t0, 0.04, 'bandpass', 800, 2, 0.3, out);
    }
  };
  // 跳脸杀的尖叫：音量拉满，撕裂感，失真也无所谓
  A.scream = function () {
    if (!ctx) return;
    var t = now();
    var out = ctx.createGain(); out.gain.value = 1.5; out.connect(master);
    var f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.7;
    f.frequency.setValueAtTime(700, t);
    f.frequency.exponentialRampToValueAtTime(2800, t + 0.22);
    f.frequency.exponentialRampToValueAtTime(900, t + 1.0);
    f.connect(out);
    [311, 466, 622, 880, 1245, 1661, 2217].forEach(function (fr, i) {
      var o = ctx.createOscillator(); o.type = i % 2 ? 'sawtooth' : 'square';
      o.frequency.setValueAtTime(fr * 1.7, t);
      o.frequency.exponentialRampToValueAtTime(fr * 0.62, t + 0.95);
      o.detune.value = (Math.random() - 0.5) * 90;
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.3, t + 0.012);
      g.gain.setValueAtTime(0.3, t + 0.5);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.15);
      o.connect(g); g.connect(f); o.start(t); o.stop(t + 1.2);
    });
    var s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    var ng = ctx.createGain();
    ng.gain.setValueAtTime(0.0001, t);
    ng.gain.exponentialRampToValueAtTime(0.9, t + 0.008);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.75);
    s.connect(ng); ng.connect(out); s.start(t); s.stop(t + 0.8);
    tone(52, t, 0.7, 'sine', 1.0, out);
    tone(38, t + 0.02, 0.9, 'sine', 0.8, out);
  };

  /* ---------- 恶意度 / 猎杀 用的补充音效 ---------- */
  function panTo(v, dest) {   // v: -1 左 ~ 1 右
    if (!ctx.createStereoPanner) return dest || master;
    var p = ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, v || 0));
    p.connect(dest || master);
    return p;
  }
  // 塑料关节的"咔哒"
  A.joint = function (vol) {
    if (!ctx) return;
    var t = now(), out = panned();
    noiseHit(t, 0.02, 'bandpass', 2400, 3, 0.3 * (vol || 1), out);
    tone(880, t, 0.03, 'square', 0.05 * (vol || 1), out);
    noiseHit(t + 0.07, 0.03, 'bandpass', 1500, 3, 0.2 * (vol || 1), out);
  };
  // 拖行声
  A.drag = function (dur) {
    if (!ctx) return;
    var t = now(); dur = dur || 2.4;
    var s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    var f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 380; f.Q.value = 1.2;
    var g = ctx.createGain(), out = panned();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.16, t + dur * 0.4);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    var lfo = ctx.createOscillator(); lfo.frequency.value = 9;
    var lg = ctx.createGain(); lg.gain.value = 0.06; lfo.connect(lg); lg.connect(g.gain);
    s.connect(f); f.connect(g); g.connect(out);
    s.start(t); lfo.start(t); s.stop(t + dur + 0.1); lfo.stop(t + dur + 0.1);
  };
  // 由远及近的重脚步
  A.heavySteps = function (n, near, pan) {
    if (!ctx) return;
    var t = now(), out = panTo(pan || 0);
    n = n || 5;
    for (var i = 0; i < n; i++) {
      var t0 = t + i * 0.62, v = (0.12 + 0.5 * (i + 1) / n) * (near || 1);
      tone(52, t0, 0.2, 'sine', v, out);
      noiseHit(t0, 0.07, 'lowpass', 300, 0.7, v * 0.5, out);
    }
  };
  // 砸门
  A.slam = function (vol, pan) {
    if (!ctx) return;
    var t = now(), v = vol || 0.7, out = panTo(pan || 0);
    tone(58, t, 0.4, 'sine', v, out);
    noiseHit(t, 0.14, 'lowpass', 420, 0.7, v * 0.6, out);
    noiseHit(t + 0.03, 0.3, 'bandpass', 180, 2, v * 0.3, out);
  };
  // 猎杀实体的脚步（音量 / 声像随距离与方位变化）
  A.hunterStep = function (vol, pan) {
    if (!ctx) return;
    var t = now(), out = panTo(pan || 0);
    tone(60, t, 0.16, 'sine', vol, out);
    noiseHit(t, 0.06, 'lowpass', 350, 0.7, vol * 0.5, out);
  };
  A.scanAt = function (pan, volume) {
    if (!ctx) return;
    tone(1480, now(), 0.075, 'square', volume, panTo(pan));
  };
  // 持续的大口喘气（体力耗尽 / 被追）：level 0..1
  var pant = null;
  A.setPant = function (level) {
    if (!ctx) return;
    if (!pant) {
      if (level <= 0) return;
      var s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
      var f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1300; f.Q.value = 1.1;
      var g = ctx.createGain(); g.gain.value = 0;
      var lfo = ctx.createOscillator(); lfo.frequency.value = 1.9;
      var lg = ctx.createGain(); lg.gain.value = 0;
      lfo.connect(lg); lg.connect(g.gain);
      s.connect(f); f.connect(g); g.connect(master);
      s.start(); lfo.start();
      pant = { g: g, lg: lg };
    }
    pant.g.gain.setTargetAtTime(level * 0.055, now(), 0.25);
    pant.lg.gain.setTargetAtTime(level * 0.045, now(), 0.25);
  };
})();
