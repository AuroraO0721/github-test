/* 夜班 · 火箭浣熊的音频：舞曲与捣乱音效
   台词播放全部委托给通用语音引擎 NS.voice（js/voice.js）：空间定位、遮挡、混响、变体、冷却、字幕都在那里。
   这里只保留舞曲（首遇的《落泪》片段）与现场合成的捣乱音效，共用 audio.js 的总线与全局静音。
   舞曲读 assets/audio/ 下的本地文件；缺失时如实报告，不播静音 / 蜂鸣占位。 */
(function () {
  'use strict';
  var NS = (window.NS = window.NS || {});
  var A = NS.audio, V = NS.voice, voice = NS.voice;
  var D = NS.rocketData, CFG = D.CFG, LINES = D.LINES, ASSETS = D.ASSETS;

  var host = null;
  var music = null, noiseBuf = null, preloaded = false;
  var musicMissing = {}, warned = false;

  function ctx() { return A.ctx(); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function noteMusicMissing(path) {
    musicMissing[path] = true;
    if (warned) return;
    warned = true;
    setTimeout(function () {
      if (window.console && console.warn) console.warn('[火箭浣熊] 待补素材缺失 ' + Object.keys(musicMissing).length + ' 个：' + Object.keys(musicMissing).join(', ') + '（不会用静音 / 蜂鸣 / 占位冒充）');
    }, 0);
  }

  /* ---------- 世界声源：距离衰减 + 遮挡 + 声像（复用语音引擎的空间计算） ---------- */
  function spatial(x, z, maxD, wall) { return voice.spatial(x, z, maxD, wall); }
  function makeChain(gain, pan, lowpass) {
    var c = ctx();
    var g = c.createGain(); g.gain.value = gain;
    var f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lowpass || 9000;
    var p = c.createStereoPanner ? c.createStereoPanner() : null;
    if (p) p.pan.value = clamp(pan || 0, -1, 1);
    f.connect(g);
    if (p) { g.connect(p); p.connect(A.bus()); } else g.connect(A.bus());
    return { in: f, gain: g, pan: p, filter: f };
  }

  /* ---------- 舞曲 ---------- */
  /* 起音表：10 毫秒一格算能量包络，取强度排前 12% 的局部峰值（至少隔 0.12 秒）。
     舞蹈相位按音频时钟推进，每经过一个强起音就往它上面拉一点（锁相环），所以换了曲子或剪辑也不用改参数。 */
  function buildBeats(buf) {
    var d = buf.getChannelData(0), sr = buf.sampleRate;
    var hop = Math.max(1, Math.round(sr * 0.01)), n = Math.floor(d.length / hop);
    var env = new Float32Array(n), on = new Float32Array(n), idx = [], i, k;
    for (i = 0; i < n; i++) { var s = 0; for (k = 0; k < hop; k++) { var v = d[i * hop + k]; s += v * v; } env[i] = Math.sqrt(s / hop); }
    for (i = 1; i < n; i++) on[i] = Math.max(0, Math.log(env[i] + 1e-4) - Math.log(env[i - 1] + 1e-4));
    for (i = 2; i < n - 2; i++) if (on[i] >= on[i - 1] && on[i] >= on[i + 1] && on[i] > on[i - 2] && on[i] >= on[i + 2]) idx.push(i);
    idx.sort(function (a, b) { return on[b] - on[a]; });
    var keep = idx.slice(0, Math.max(8, Math.round(idx.length * 0.12))).sort(function (a, b) { return a - b; });
    var times = [], last = -1;
    for (i = 0; i < keep.length; i++) { var t = keep[i] * hop / sr; if (t - last < 0.12) continue; times.push(t); last = t; }
    return { dur: buf.duration, times: times };
  }
  function startSource(m, buf, offset) {
    var c = ctx();
    if (!c) return false;
    var off = offset > 0 ? offset % buf.duration : 0;
    var chain = makeChain(0, 0, 7000);
    var s = c.createBufferSource(); s.buffer = buf; s.loop = true;
    s.connect(chain.in);
    if (off > 0) s.start(c.currentTime, off); else s.start(c.currentTime);
    m.handle = { src: s, chain: chain, at: c.currentTime - off, buf: buf };
    m.buf = buf;
    if (!m.beats) m.beats = buildBeats(buf);
    m.lastPos = off; m.lastT = c.currentTime; m.oi = 0;
    return true;
  }
  function musicStart(pos) {
    if (music) return;
    music = { x: pos.x, y: pos.y, z: pos.z, handle: null, buf: null, beats: null, gain: 0, dead: false, paused: false, pausedPos: 0, oi: 0, corr: 0, corrT: 0, lastPos: 0, lastT: 0 };
    var m = music;
    voice.loadClip(ASSETS.danceMusic.file, function (buf) {
      if (!buf) { noteMusicMissing(ASSETS.danceMusic.file); return; }
      if (m.dead || music !== m) return;
      if (m.paused) { m.buf = buf; return; }              // 暂停期间才加载完：等恢复时再开播
      startSource(m, buf, 0);
    });
  }
  function musicStop() {
    if (!music) return;
    music.dead = true;
    if (music.handle) {
      var c = ctx(), t = c ? c.currentTime : 0;
      music.handle.chain.gain.gain.setTargetAtTime(0, t, 0.08);
      try { music.handle.src.stop(t + 0.4); } catch (e) { }
    }
    music = null;
  }
  /* 节拍跟踪：返回当前拍数（浮点）；素材缺失或没在播时返回 null */
  function musicBeat() {
    var m = music;
    if (!m || !m.handle || !m.beats) return null;
    var c = ctx();
    if (!c) return null;
    var period = 60 / (ASSETS.danceMusic.bpm || 96);
    var el = c.currentTime - m.handle.at;
    if (el < 0) return m.corr;
    var B = m.beats, pos = el % B.dur;
    if (pos < m.lastPos) {                                  // 循环回到开头：起音指针归零，校正量折回 ±0.5 拍以内再重新锁
      m.oi = 0;
      m.corrT -= Math.round(m.corrT); m.corr -= Math.round(m.corr);
    }
    var prev = m.lastPos;
    while (m.oi < B.times.length && B.times[m.oi] <= pos) {
      var hit = B.times[m.oi++];
      if (hit <= prev) continue;                            // 上一帧已经算过
      var e = hit / period + m.corrT; e -= Math.round(e);   // 起音落在第几拍（去掉整数部分）
      if (Math.abs(e) < 0.18) m.corrT -= e * 0.35;          // 离整拍不到 0.18 拍：往起音上拉 35%
    }
    var dt = Math.max(0, Math.min(0.1, c.currentTime - m.lastT));
    m.corr += (m.corrT - m.corr) * Math.min(1, dt * 8);     // 校正量平滑跟上，不让动作抖一下
    m.lastPos = pos; m.lastT = c.currentTime;
    return pos / period + m.corr;
  }
  function musicUpdate() {
    if (!music) return;
    musicBeat();
    if (!music.handle) return;
    var sp = spatial(music.x, music.z, 15, 0.5);
    var g = sp.gain * ASSETS.danceMusic.gain;
    var c = ctx(), t = c ? c.currentTime : 0;
    music.handle.chain.gain.gain.setTargetAtTime(g, t, 0.12);
    if (music.handle.chain.pan) music.handle.chain.pan.pan.setTargetAtTime(clamp(sp.pan, -1, 1), t, 0.1);
    music.handle.chain.filter.frequency.setTargetAtTime(sp.occ > 0.5 ? 1800 : 7000, t, 0.15);
    music.gain = g;
    host.setRadioDuck(clamp(g * 1.6, 0, 1));          // 舞曲响起时把电台压低
  }
  function musicOn() { return !!music; }
  /* off：没在跳；paused：游戏暂停，位置已记住；playing：在播；pending：音源已就位，但素材缺失 */
  function musicState() { return !music ? 'off' : music.paused ? 'paused' : (music.handle ? 'playing' : 'pending'); }
  function musicLevel() { return music && music.handle ? music.gain : 0; }

  /* ---------- 合成音效 ---------- */
  function noise() {
    var c = ctx();
    if (!noiseBuf) {
      noiseBuf = c.createBuffer(1, Math.floor(c.sampleRate * 1.2), c.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    return noiseBuf;
  }
  function hit(t, dur, type, freq, q, vol, out) {
    var c = ctx(), s = c.createBufferSource(); s.buffer = noise();
    var f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q || 1;
    var g = c.createGain();
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random() * 0.4); s.stop(t + dur + 0.02);
  }
  function ping(t, freq, dur, vol, out, type) {
    var c = ctx(), o = c.createOscillator(); o.type = type || 'sine'; o.frequency.value = freq;
    var g = c.createGain();
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.02);
  }
  function out(pan, vol) {
    var c = ctx();
    var g = c.createGain(); g.gain.value = vol;
    var p = c.createStereoPanner ? c.createStereoPanner() : null;
    if (p) { p.pan.value = clamp(pan || 0, -1, 1); g.connect(p); p.connect(A.bus()); } else g.connect(A.bus());
    return g;
  }
  var sfx = {
    /* 罐子落地：金属磕碰 + 滚两下 */
    can: function (pan, vol) {
      var c = ctx(); if (!c) return;
      var t = c.currentTime, o = out(pan, vol);
      hit(t, 0.09, 'bandpass', 2100, 2.2, 0.5, o); ping(t, 1180, 0.16, 0.16, o, 'triangle');
      hit(t + 0.16, 0.07, 'bandpass', 1700, 2.4, 0.3, o); ping(t + 0.16, 920, 0.12, 0.1, o, 'triangle');
      hit(t + 0.3, 0.05, 'bandpass', 1500, 2.6, 0.16, o);
    },
    /* 玻璃碎裂：一记脆响 + 几片碎渣 */
    glass: function (pan, vol) {
      var c = ctx(); if (!c) return;
      var t = c.currentTime, o = out(pan, vol);
      hit(t, 0.22, 'highpass', 3200, 0.8, 0.6, o);
      for (var i = 0; i < 6; i++) {
        var tt = t + 0.03 + Math.random() * 0.32;
        hit(tt, 0.05 + Math.random() * 0.06, 'bandpass', 3800 + Math.random() * 3600, 3.5, 0.16 + Math.random() * 0.14, o);
        ping(tt, 2600 + Math.random() * 2400, 0.07, 0.05, o);
      }
      ping(t, 210, 0.1, 0.12, o);
    },
    /* 纸盒：闷响 */
    carton: function (pan, vol) {
      var c = ctx(); if (!c) return;
      var t = c.currentTime, o = out(pan, vol);
      hit(t, 0.13, 'lowpass', 520, 0.8, 0.55, o); ping(t, 128, 0.14, 0.22, o);
      hit(t + 0.11, 0.07, 'lowpass', 380, 0.8, 0.2, o);
    },
    /* 塑料瓶：弹两下 */
    bottle: function (pan, vol) {
      var c = ctx(); if (!c) return;
      var t = c.currentTime, o = out(pan, vol);
      hit(t, 0.07, 'bandpass', 780, 1.6, 0.5, o); ping(t, 410, 0.09, 0.14, o);
      hit(t + 0.13, 0.06, 'bandpass', 700, 1.6, 0.28, o); ping(t + 0.13, 370, 0.07, 0.08, o);
      hit(t + 0.24, 0.05, 'bandpass', 640, 1.6, 0.14, o);
    },
    /* 生鲜落地：软塌塌的一声 */
    produce: function (pan, vol) {
      var c = ctx(); if (!c) return;
      var t = c.currentTime, o = out(pan, vol);
      hit(t, 0.12, 'lowpass', 300, 0.7, 0.5, o); ping(t, 92, 0.16, 0.2, o);
      hit(t + 0.14, 0.08, 'lowpass', 240, 0.7, 0.2, o);
    },
    /* 它的脚步：轻 */
    step: function (pan, vol) {
      var c = ctx(); if (!c) return;
      var t = c.currentTime, o = out(pan, vol);
      hit(t, 0.045, 'lowpass', 620, 0.9, 0.22, o);
    }
  };

  /* ---------- 每帧 / 生命周期 ---------- */
  function update() { musicUpdate(); }
  function preload() {
    voice.preload();
    if (preloaded || !ctx()) return;
    preloaded = true;
    voice.loadClip(ASSETS.danceMusic.file, function (buf) { if (!buf) noteMusicMissing(ASSETS.danceMusic.file); });
  }
  function pause(on) {
    voice.pause(on);
    if (!on || !music || !music.handle) return;
    var c = ctx();
    if (!c) return;
    var el = Math.max(0, c.currentTime - music.handle.at);
    music.pausedPos = el % music.handle.buf.duration;        // 记住播到哪儿，恢复时从这儿接着放
    try { music.handle.src.stop(); } catch (e) { }
    music.handle = null; music.paused = true; music.gain = 0;
    host.setRadioDuck(0);
  }
  function resume() {
    voice.resume();                                          // 被打断的台词不重播
    if (music && music.paused) {
      music.paused = false;
      if (music.buf) startSource(music, music.buf, music.pausedPos);
    }
  }
  function missingList() { return voice.missing().concat(Object.keys(musicMissing)); }

  NS.rocketAudio = {
    init: function (h) { host = h; voice.init(h); },
    preload: preload, update: update,
    /* 台词：全部走通用引擎 */
    say: function (id, o) { return voice.say(id, o); },
    busy: function () { return voice.busy('main'); },
    queued: function () { return voice.queued('main'); },
    loaded: function () { return voice.loaded(); },
    mouth: function () { return voice.mouth('rocket'); },
    stopAll: function () { voice.stopAll(); },
    lineDur: function (id) { return voice.dur(id); },
    missing: missingList,
    musicStart: musicStart, musicStop: musicStop, musicOn: musicOn, musicState: musicState, musicLevel: musicLevel,
    musicBeat: musicBeat,
    /* 调试 / 自动化验证用：播放位置、相位校正量、起音数量 */
    musicDebug: function () {
      return music ? { state: musicState(), pos: music.lastPos, pausedPos: music.pausedPos, corr: music.corr, corrT: music.corrT, onsets: music.beats ? music.beats.times.length : 0, dur: music.beats ? music.beats.dur : 0, level: musicLevel() } : { state: 'off' };
    },
    sfx: sfx, pause: pause, resume: resume
  };
})();
