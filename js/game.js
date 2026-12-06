/* 夜班 · 主逻辑 */
(function () {
  'use strict';
  var NS = window.NS, THREE = window.THREE, A = NS.audio;
  function $(id) { return document.getElementById(id); }
  function pick(a) { return a[(Math.random() * a.length) | 0]; }

  window.addEventListener('error', function (e) { $('err').textContent = 'ERR: ' + e.message; });

  /* ================= 渲染器 / 场景 ================= */
  var canvas = $('c');
  var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: false });
  renderer.setPixelRatio(1);
  var scene = new THREE.Scene();
  var camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.05, 200);
  camera.rotation.order = 'YXZ';
  scene.add(camera);
  /* 低分辨率渲染 + 最近邻放大：PSX 式的粗糙颗粒感，省显卡也更像噩梦 */
  function fit() {
    var w = window.innerWidth, h = window.innerHeight;
    var px = Math.max(2, Math.round(h / 340));
    renderer.setSize(Math.ceil(w / px), Math.ceil(h / px), false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  fit();
  var W = NS.buildWorld(scene, renderer), L = W.lights;
  camera.add(L.flash); camera.add(L.flash.target);
  // 记下每盏灯的原始颜色（恶意度升高时要往上面染红 / 染冷）
  Object.keys(L).forEach(function (k) {
    var v = L[k];
    (Array.isArray(v) ? v : [v]).forEach(function (pl) { if (pl && pl.color && !pl.userData.col) pl.userData.col = pl.color.clone(); });
  });

  var carried = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.3, 0.4), NS.lam({ color: 0xb58d5c }));
  carried.position.set(0.32, -0.42, -0.66); carried.visible = false; camera.add(carried);
  // 拖把：立在身前的地上，拖地时来回推
  var mop = new THREE.Group();
  var mopStick = new THREE.Mesh(new THREE.BoxGeometry(0.035, 1.3, 0.035), NS.lam({ color: 0x8a6a3c }));
  mopStick.position.y = 0.65; mop.add(mopStick);
  var mopHead = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.06, 0.14), NS.lam({ color: 0xc9c9c2 }));
  mopHead.position.y = 0.05; mop.add(mopHead);
  var mopCloth = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.03, 0.2), NS.lam({ color: 0x6f7f86 }));
  mopCloth.position.y = 0.015; mop.add(mopCloth);
  mop.rotation.order = 'YXZ';
  mop.visible = false; scene.add(mop);

  /* ================= 状态 ================= */
  var SEC = 1.5;            // 现实 1.5 秒 = 游戏 1 分钟
  var EYE = 1.66, RAD = 0.32;
  var G = {
    started: false, paused: false, over: false, t: 0, min: 0, si: 0,
    notice: 0, violations: [], routineDone: 0,
    carrying: false, flashOn: false, blackout: false,
    cctvOpen: false, cctvRed: false, cctvHaunt: false, cctvView: 0, cctvScare: -1,
    phoneOpen: false, rulesOpen: false, receiptOpen: false,
    rearState: 'locked', invProg: 0, itPos: 0, invHunt: false,
    cust: null, rain: null, it: null, outside: null, spill: null,
    shake: 0, wander: null, wanderNext: 100, eyesNext: 100, ambT: 12, flickNext: 22, creepReg: null,
    notesRead: 0, noteIdx: 0, noteOpen: false, viaRear: false,
    lightsOff: false, restLight: true, doorOpen: false, waterOn: false, waterT: 0, waterNode: null,
    microState: 0, microT: 0, odenOn: false, canOut: false, rummageT: 0,
    stallLocked: false, stallUnlock: 0, mirrorLook: 0, mirrorFig: 0, dripT: 6,
    hasMop: false, turnScare: 0, mirrorFace: 0, jumpCool: 0, cctvStage: 0, cctvLate: false,
    /* 恶意度（0~100）：不显示任何数字，只让环境替它说话 */
    dread: 0, dreadStage: 0, dim: null, darkT: 0, omenT: 8, omenCD: {}, compT: 12, compStop: false, whisT: 6, clockGlitchT: 14, clockGlitchS: '', clockT: 8, breathT: 8, neonT: 4, audioT: 0,
    cold: false, stuckT: 0, gate: 0, gateNag: false, clockFlick: 0, clockGlitch: false,
    /* 猎杀 / 躲藏 / 体力 */
    hunt: null, hide: null, stam: 1, exhausted: false, running: false, swing: 0,
    cp: null, cpNext: 60, keysFaded: false,
    /* 第四面墙 */
    fakeT: 45, fakeDone: 0, rulesChanged: false, rulesSeep: false, fifthSeen: false,
    whDead: {}, countStarted: false, mopPrint: false,
    flags: {}
  };
  var P = { x: -4.0, z: 1.9, yaw: Math.PI, pitch: 0, step: 0 };
  var keys = {}, dragging = false, hadLock = false;
  var INT = [], tasks = [], msgs = [];
  var MANN = [], MANN_COLS = [], counted = 0;   // 假人（MANN_COLS：猎杀实体不受假人阻挡）

  /* ================= 小工具 ================= */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function angDiff(a, b) { var d = a - b; return Math.atan2(Math.sin(d), Math.cos(d)); }
  /* 游戏内定时：挂在 update(dt) 上，跟着游戏时间走——暂停 / 结局都不会偷跑 */
  var TIMERS = [];
  function schedule(delay, fn) { TIMERS.push({ t: G.t + delay, fn: fn }); }
  function runTimers() {
    for (var i = 0; i < TIMERS.length; i++) {
      if (TIMERS[i].t <= G.t) { var f = TIMERS[i].fn; TIMERS.splice(i, 1); i--; f(); }
    }
  }

  /* ================= 设置：鼠标灵敏度 / Y 轴反转（存在 localStorage） ================= */
  var SET_KEY = 'nightshift.settings.v1';
  var SET = { sens: 1, invertY: false };
  try {
    var _s = JSON.parse(localStorage.getItem(SET_KEY) || '{}');
    if (typeof _s.sens === 'number' && _s.sens >= 0.2 && _s.sens <= 3) SET.sens = _s.sens;
    SET.invertY = !!_s.invertY;
  } catch (e) { }
  function saveSet() { try { localStorage.setItem(SET_KEY, JSON.stringify(SET)); } catch (e) { } }
  function syncSetUI() {
    var pct = Math.round(SET.sens * 100) + '%';
    Array.prototype.forEach.call(document.querySelectorAll('.set-sens'), function (el) { if (document.activeElement !== el) el.value = SET.sens; });
    Array.prototype.forEach.call(document.querySelectorAll('.set-val'), function (el) { el.textContent = pct; });
    Array.prototype.forEach.call(document.querySelectorAll('.set-inv'), function (el) { el.checked = SET.invertY; });
  }
  function setSens(v, quiet) {
    SET.sens = Math.round(Math.max(0.2, Math.min(3, v)) * 100) / 100;
    saveSet(); syncSetUI();
    if (!quiet) sub('鼠标灵敏度 ' + Math.round(SET.sens * 100) + '%', false, 1400);
  }
  function bindSettings() {
    Array.prototype.forEach.call(document.querySelectorAll('.set-sens'), function (el) {
      el.addEventListener('input', function () { setSens(parseFloat(el.value), true); });
    });
    Array.prototype.forEach.call(document.querySelectorAll('.set-inv'), function (el) {
      el.addEventListener('change', function () { SET.invertY = el.checked; saveSet(); syncSetUI(); });
    });
    Array.prototype.forEach.call(document.querySelectorAll('.set-reset'), function (el) {
      el.addEventListener('click', function () { SET.invertY = false; setSens(1, true); });
    });
    // 面板上的操作不要穿透成"点击画面继续"
    Array.prototype.forEach.call(document.querySelectorAll('.opts'), function (el) {
      ['mousedown', 'click', 'keydown'].forEach(function (ev) { el.addEventListener(ev, function (e) { e.stopPropagation(); }); });
    });
    syncSetUI();
  }

  function clockStr() {
    var m = Math.max(0, Math.min(360, Math.floor(G.min))), h = Math.floor(m / 60), mm = m % 60;
    return (h < 10 ? '0' : '') + h + ':' + (mm < 10 ? '0' : '') + mm;
  }

  /* ================= 待办 / 手机 / 字幕 ================= */
  function renderTasks() {
    var h = '';
    for (var i = 0; i < tasks.length; i++) {
      if (tasks[i].done) continue;
      h += '<div class="tk' + (tasks[i].warn ? ' warn' : '') + (tasks[i].fake ? ' fake' : '') + (tasks[i].dead ? ' dead' : '') + '">' + tasks[i].text + '</div>';
    }
    $('tasklist').innerHTML = h || '<div class="tk done">暂无</div>';
  }
  function addTask(id, text, warn) {
    for (var i = 0; i < tasks.length; i++) {
      if (tasks[i].id === id) {
        if (!tasks[i].done) return;
        tasks.splice(i, 1); break;          // 同名任务已经做完：重新挂一条
      }
    }
    tasks.push({ id: id, text: text, done: false, warn: !!warn });
    renderTasks();
  }
  function pending(id) { for (var i = 0; i < tasks.length; i++) if (tasks[i].id === id && !tasks[i].done) return true; return false; }
  function doneTask(id) {
    for (var i = 0; i < tasks.length; i++) {
      if (tasks[i].id === id && !tasks[i].done) {
        tasks[i].done = true;
        if (!tasks[i].warn) G.routineDone++;
        renderTasks(); A.beep(); return;
      }
    }
  }
  function removeTask(id) {
    for (var i = tasks.length - 1; i >= 0; i--) if (tasks[i].id === id) tasks.splice(i, 1);
    renderTasks();
  }
  function setTaskText(id, text) {
    for (var i = 0; i < tasks.length; i++) if (tasks[i].id === id && !tasks[i].done) { tasks[i].text = text; renderTasks(); return; }
  }

  function appendMsg(m) {
    var d = document.createElement('div');
    d.className = 'msg' + (m.sys ? ' sys' : '') + (m.unknown ? ' unknown' : '');
    var who = document.createElement('div'); who.className = 'mwho'; who.textContent = m.from + '  ' + m.time;
    var b = document.createElement('div'); b.className = 'mbody'; b.textContent = m.text;
    d.appendChild(who); d.appendChild(b);
    var body = $('ph-body'); body.appendChild(d); body.scrollTop = body.scrollHeight;
  }
  function phone(from, text, o) {
    o = o || {};
    var m = { from: from, text: text, time: clockStr(), sys: !!o.sys, unknown: !!o.unknown };
    msgs.push(m);
    if (G.phoneOpen) appendMsg(m);
    var el = document.createElement('div');
    el.className = 'toast' + (m.unknown ? ' unknown' : '');
    var w = document.createElement('span'); w.className = 'who'; w.textContent = from;
    el.appendChild(w); el.appendChild(document.createTextNode(text));
    $('toasts').appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 5600);
    A.buzz(m.unknown ? 1 : 2);
  }
  function togglePhone(on) {
    G.phoneOpen = on === undefined ? !G.phoneOpen : on;
    $('phone').className = G.phoneOpen ? 'on' : '';
    refreshKeys();
    if (G.phoneOpen) {
      // 03:30 以后再翻开手机：最早的那两条"店长"消息已经不是原来的字了
      if (G.min > 210 && !G.flags.tamper) {
        G.flags.tamper = 1;
        if (msgs[0] && msgs[0].from === '店长') msgs[0].text = msgs[0].text.replace('店里只有你一个人', '店里从来不止你一个人');
        if (msgs[1] && msgs[1].from === '店长') msgs[1].text = '夜班守则贴在收银台后面的墙上。背熟。别问。问了我也听得到。';
      }
      var b = $('ph-body'); b.innerHTML = '';
      msgs.forEach(appendMsg);
    }
  }
  var subTimer = null;
  function sub(text, creep, dur) {
    var el = $('sub');
    el.textContent = text; el.className = creep ? 'creep' : ''; el.style.opacity = 1;
    clearTimeout(subTimer);
    subTimer = setTimeout(function () { el.style.opacity = 0; }, dur || 3200);
  }
  function flash(color, ms) {
    var f = $('flash');
    f.style.transition = 'none'; f.style.background = color; f.style.opacity = 1;
    requestAnimationFrame(function () {
      requestAnimationFrame(function () { f.style.transition = 'opacity ' + ms + 'ms'; f.style.opacity = 0; });
    });
  }
  /* 按键提示：开局 20 秒后淡到几乎看不见；暂停 / 打开守则或手机时再亮起来 */
  function refreshKeys() {
    var show = !G.keysFaded || G.paused || G.rulesOpen || G.phoneOpen || !!G.hunt || !!G.hide;
    $('keys').style.opacity = show ? 1 : 0.14;
  }
  /* 画面惊吓效果：雪花噪点 + 镜头抖动 */
  function glitch(dur) {
    var s = $('static');
    s.style.transition = 'none'; s.style.opacity = 0.55;
    requestAnimationFrame(function () {
      requestAnimationFrame(function () { s.style.transition = 'opacity ' + (dur || 0.5) + 's'; s.style.opacity = 0; });
    });
    A.staticBurst(dur || 0.5);
  }

  /* ================= 跳脸杀 ================= */
  var jumpT = 0;
  function drawFace(g, w, h, tint) {
    g.fillStyle = '#050506'; g.fillRect(0, 0, w, h);
    var cx = w / 2, cy = h * 0.52, rx = w * 0.27, ry = h * 0.5;
    // 脸：上宽下窄，颧骨突出
    var gr = g.createRadialGradient(cx, cy - ry * 0.2, rx * 0.1, cx, cy, ry);
    gr.addColorStop(0, '#e6e2d8'); gr.addColorStop(0.6, '#a09a90'); gr.addColorStop(1, '#1e1c1a');
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(cx - rx, cy - ry * 0.35);
    g.bezierCurveTo(cx - rx, cy - ry * 1.05, cx + rx, cy - ry * 1.05, cx + rx, cy - ry * 0.35);
    g.bezierCurveTo(cx + rx, cy + ry * 0.35, cx + rx * 0.55, cy + ry * 0.98, cx, cy + ry);
    g.bezierCurveTo(cx - rx * 0.55, cy + ry * 0.98, cx - rx, cy + ry * 0.35, cx - rx, cy - ry * 0.35);
    g.fill();
    [-1, 1].forEach(function (s) {   // 眼窝：两个黑洞，里面一点惨白
      var ex = cx + s * rx * 0.45, ey = cy - ry * 0.22;
      g.fillStyle = '#020203';
      g.beginPath(); g.ellipse(ex, ey, rx * 0.3, ry * 0.2, s * 0.25, 0, 7); g.fill();
      g.fillStyle = 'rgba(0,0,0,0.45)';
      g.beginPath(); g.ellipse(ex, ey + ry * 0.2, rx * 0.3, ry * 0.12, s * 0.25, 0, 7); g.fill();
      g.fillStyle = '#f8f8f2';
      g.beginPath(); g.arc(ex - s * rx * 0.04, ey - ry * 0.01, rx * 0.035, 0, 7); g.fill();
    });
    g.fillStyle = '#010101';          // 嘴：张到下颌
    g.beginPath(); g.ellipse(cx, cy + ry * 0.46, rx * 0.5, ry * 0.36, 0, 0, 7); g.fill();
    for (var i = -5; i <= 5; i++) {   // 牙：长短不齐
      var tx = cx + i * rx * 0.085, th = ry * (0.08 + ((i * 7 + 11) % 5) * 0.018);
      g.fillStyle = '#d6d2c2';
      g.fillRect(tx - rx * 0.034, cy + ry * 0.14, rx * 0.068, th);
      g.fillRect(tx - rx * 0.034, cy + ry * 0.78 - th * 0.9, rx * 0.068, th * 0.9);
    }
    g.strokeStyle = 'rgba(60,8,8,0.6)'; g.lineWidth = Math.max(1, w / 300);
    for (var k = 0; k < 20; k++) {
      var x0 = cx + (Math.random() - 0.5) * rx * 1.7, y0 = cy + (Math.random() - 0.5) * ry * 1.7;
      g.beginPath(); g.moveTo(x0, y0);
      g.lineTo(x0 + (Math.random() - 0.5) * rx * 0.6, y0 + (Math.random() - 0.5) * ry * 0.6);
      g.stroke();
    }
    g.strokeStyle = 'rgba(0,0,0,0.75)'; g.lineWidth = Math.max(1, w / 240);   // 垂下来的头发丝
    for (var q = 0; q < 30; q++) {
      var hx = cx + (Math.random() - 0.5) * rx * 2.3;
      g.beginPath(); g.moveTo(hx, 0);
      g.quadraticCurveTo(hx + (Math.random() - 0.5) * 40, cy - ry * 0.7, hx + (Math.random() - 0.5) * 70, cy - ry * (0.35 + Math.random() * 0.35));
      g.stroke();
    }
    if (tint) {   // 监控画面：绿屏 + 扫描线
      g.fillStyle = 'rgba(0,255,110,0.13)'; g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(0,0,0,0.35)';
      for (var y = 0; y < h; y += 4) g.fillRect(0, y, w, 2);
    }
    for (var n = 0; n < w * h / 40; n++) {
      g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.3)';
      g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
  }
  function jumpScare(dur, tint) {
    var cv = $('jump');
    drawFace(cv.getContext('2d'), cv.width, cv.height, tint);
    cv.style.display = 'block';
    cv.style.animation = 'none'; void cv.offsetWidth; cv.style.animation = '';
    A.scream();
    G.shake = 1.3; glitch(0.6);
    flash('rgba(255,255,255,0.55)', 110);
    jumpT = dur || 0.75;
    G.jumpCool = G.t + 90;
  }
  function endJump() { $('jump').style.display = 'none'; jumpT = 0; }

  /* ================= 过场动画 ================= */
  var APP = /Electron/.test(navigator.userAgent) || location.hash.indexOf('app') >= 0 ||
    (location.protocol === 'http:' && /^(localhost|127\.0\.0\.1)$/.test(location.hostname));   // 打包成独立软件后运行
  var INTRO = [
    { dur: 5.5, fade: 'in', cam: { a: [9, 2.2, 17, 0, 1.6, 6], b: [5, 1.9, 12, 0, 1.6, 6] }, text: '宁波 · 镇海。夜里十一点五十。', sfx: function () { A.creak(); } },
    { dur: 5, cam: { a: [1.6, 1.7, 9.5, 0, 1.5, 6], b: [0.2, 1.7, 7.4, 0, 1.5, 6] }, text: '鲸鱼便利，24 小时营业。店长说，夜班最轻松，没人来。' },
    { dur: 5, cam: { a: [0, 1.7, 4.6, 0, 1.4, -6], b: [0, 1.7, 2.6, 0, 1.4, -6] }, text: '三天前，上一个夜班店员小周没有来交接班。' },
    { dur: 4.6, cam: { a: [-6.2, 1.7, 4.7, -7.98, 1.62, 4.7], b: [-7.0, 1.66, 4.7, -7.98, 1.62, 4.7] }, text: '收银台后面的墙上，多了一张纸。' },
    { dur: 4.6, cam: { a: [-7.0, 1.66, 4.7, -7.98, 1.62, 4.7], b: [-7.25, 1.64, 4.7, -7.98, 1.62, 4.7] }, text: '《夜班守则》。七条。落款：店长。' },
    { dur: 3.6, cam: { a: [-4.0, 1.66, 1.9, 0, 1.4, 6], b: [-4.0, 1.66, 1.9, 0, 1.4, 6] }, text: '零点整。打卡上班。', sfx: function () { A.beep(); } }
  ];
  var CS = { on: false, steps: null, i: 0, t: 0, shown: 0, onDone: null };
  function lerp(a, b, k) { return a + (b - a) * k; }
  function cutscene(steps, onDone) {
    CS.on = true; CS.steps = steps; CS.i = 0; CS.onDone = onDone || null;
    $('hud').style.opacity = 0;
    $('bars').style.display = 'block'; $('cs-skip').style.display = 'block';
    $('cs-sub').style.opacity = 1; $('cs-sub').textContent = '';
    csStep();
  }
  function csStep() {
    var s = CS.steps[CS.i];
    CS.t = 0; CS.shown = 0;
    $('cs-sub').textContent = '';
    if (s.fade === 'in') $('fade').style.opacity = 0;
    if (s.fade === 'out') $('fade').style.opacity = 1;
    if (s.sfx) s.sfx();
    if (s.onStart) s.onStart();
  }
  function updateCutscene(dt) {
    var s = CS.steps[CS.i];
    CS.t += dt;
    var k = Math.min(1, CS.t / s.dur), e = k * k * (3 - 2 * k);
    if (s.cam) {
      var a = s.cam.a, b = s.cam.b || s.cam.a;
      camera.position.set(lerp(a[0], b[0], e), lerp(a[1], b[1], e), lerp(a[2], b[2], e));
      camera.lookAt(lerp(a[3], b[3], e), lerp(a[4], b[4], e), lerp(a[5], b[5], e));
      camera.updateMatrixWorld();
    }
    if (s.text) {
      var n = Math.min(s.text.length, Math.floor(CS.t / 0.05));
      if (n !== CS.shown) { CS.shown = n; $('cs-sub').textContent = s.text.slice(0, n); }
    }
    if (k >= 1) {
      CS.i++;
      if (CS.i >= CS.steps.length) endCutscene();
      else csStep();
    }
  }
  function endCutscene() {
    CS.on = false;
    $('bars').style.display = 'none'; $('cs-skip').style.display = 'none';
    $('cs-sub').style.opacity = 0;
    // 过场的最后一个镜头朝哪，玩家视角就从哪开始——别硬切回旧朝向
    var e = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ');
    P.pitch = clamp(e.x, -1.35, 1.35); P.yaw = e.y;
    camera.rotation.set(P.pitch, P.yaw, 0);
    var cb = CS.onDone; CS.onDone = null;
    if (cb) cb();
  }

  /* ================= 规则违反 ================= */
  function violate(reason) {
    G.notice++;
    G.violations.push(clockStr() + '　' + reason);
    addDread(28 + Math.random() * 7);          // 违规是恶意度最大的来源；屏幕上不显示任何计数
    A.sting(); A.whisper(1.5);
    glitch(0.7); G.shake = 0.7;
    flash('rgba(190,0,0,0.42)', 650);
    schedule(0.9, haunt);
  }

  /* ================= 碰撞 ================= */
  /* 可走的区域：卖场 + 收货间 + 卫生间、仓库、以及两者之间的门洞 */
  function inWorld(x, z) {
    if (x >= -7.7 && x <= 7.7 && z >= -11.7 && z <= 8.4) return true;      // 卖场 + 收货间 + 卫生间
    if (x >= -23.7 && x <= -8.5 && z >= -25.7 && z <= -6.5) return true;    // 仓库
    if (x > -8.5 && x < -7.7 && z >= -8.5 && z <= -6.5) return true;        // 收货间通往仓库的门洞
    return false;
  }
  function inWarehouse(x, z) { return x < -8.2 && z < -6.2; }
  function overlapsPlayer(c) { return P.x + RAD > c[0] && P.x - RAD < c[2] && P.z + RAD > c[1] && P.z - RAD < c[3]; }
  function collides(x, z) {
    if (!inWorld(x, z)) return true;
    for (var i = 0; i < W.colliders.length; i++) {
      var c = W.colliders[i];
      if (c === W.backDoor.col && W.backDoor.open) continue;
      if (c === W.backDoor.openCol && !W.backDoor.open) continue;
      if (c === W.wcDoor.col && W.wcDoor.open) continue;
      if (c === W.stallDoor.col && W.stallDoor.open) continue;
      if (c === W.frontDoor.col && (W.frontDoor.open || W.frontDoor.a > 0.45)) continue;
      // 门在人站的地方合上时，别把人夹死在门洞里
      if ((c === W.backDoor.col || c === W.wcDoor.col || c === W.stallDoor.col || c === W.frontDoor.col) && overlapsPlayer(c)) continue;
      if (x + RAD > c[0] && x - RAD < c[2] && z + RAD > c[1] && z - RAD < c[3]) return true;
    }
    return false;
  }

  /* ================= 交互点 ================= */
  function addInt(o) { INT.push(o); return o; }
  function delInt(o) { var i = INT.indexOf(o); if (i >= 0) INT.splice(i, 1); }
  var _v = new THREE.Vector3(), _f = new THREE.Vector3(), _eye = new THREE.Vector3();
  /* 用逻辑视角（而不是上一帧的相机矩阵）算交互目标，按键响应不依赖帧率 */
  function syncView() {
    var cp = Math.cos(P.pitch);
    _f.set(-Math.sin(P.yaw) * cp, Math.sin(P.pitch), -Math.cos(P.yaw) * cp);
    _eye.set(P.x, EYE, P.z);
  }
  function findTarget(key) {
    syncView();
    var best = null, bs = 1e9;
    for (var i = 0; i < INT.length; i++) {
      var it = INT[i];
      if ((it.key || 'E') !== key) continue;
      if (!it.enabled()) continue;
      _v.subVectors(it.pos, _eye);
      var dist = _v.length();
      if (dist > (it.range || 2.5)) continue;
      var ang = Math.acos(Math.max(-1, Math.min(1, _v.normalize().dot(_f))));
      if (ang > (it.angle || 0.55)) continue;
      var sc = ang * 2 + dist * 0.3;
      if (sc < bs) { bs = sc; best = it; }
    }
    return best;
  }
  function isLookingAt(x, y, z, maxAng) {
    syncView();
    _v.set(x, y, z).sub(_eye);
    var d = _v.length(); _v.normalize();
    return d < 24 && Math.acos(Math.max(-1, Math.min(1, _v.dot(_f)))) < maxAng;
  }

  function drawRegIdle() {
    W.drawReg({
      line1: '夜班  ' + clockStr(), line2: '收银员：临时工', line3: '¥ 0.00',
      line4: G.creepReg || '等待顾客', warn: !!G.creepReg
    });
  }
  function drawRegScan() {
    var c = G.cust;
    W.drawReg({ line1: '扫码中  ' + c.scanned + ' / ' + Math.max(1, c.items.length), line2: '商品小计', line3: '¥ ' + c.amount.toFixed(2), line4: '请继续扫码' });
  }
  function drawRegPay() {
    var c = G.cust;
    W.drawReg({ line1: '应收', line2: '顾客已出示付款码', line3: '¥ ' + c.amount.toFixed(2), line4: '扫码枪对准后按 E' });
  }

  addInt({
    pos: W.poi.register, range: 2.3, angle: 0.6,
    enabled: function () { return true; },
    label: function () {
      if (G.cust && G.cust.stage === 'pay') return '<b>E</b> 扫码收款';
      if (pending('inv')) return G.blackout ? '<b>E</b> 收银机（没电）' : '<b>E</b> 按住 盘点收银机';
      return '<b>E</b> 收银机';
    },
    hold: function () { return (pending('inv') && !G.blackout) ? 6 : 0; },
    tick: function (p) {
      G.invProg = Math.max(G.invProg, p);
      W.drawReg({ line1: '盘点中', line2: '库存核对', line3: Math.round(G.invProg * 100) + '%', line4: '请勿离开收银台', warn: true });
    },
    done: function () { doneTask('inv'); endBlackout(); },
    act: function () {
      if (G.cust && G.cust.stage === 'pay') payCustomer();
      else if (G.blackout) sub('（收银机没电。）');
      else { A.click(); sub('（屏幕亮着，一切正常。）'); }
    }
  });
  addInt({
    pos: W.poi.cctv, range: 2.3, angle: 0.6,
    enabled: function () { return true; },
    label: function () { return '<b>E</b> 查看监控'; },
    act: function () { openCCTV(); }
  });
  addInt({
    pos: W.poi.radio, range: 2.3, angle: 0.6,
    enabled: function () { return true; },
    label: function () { return A.radioPlaying() ? '<b>E</b> 关掉收音机' : '<b>E</b> 打开收音机'; },
    act: function () {
      if (A.radioPlaying()) {
        A.radioOff(); W.radioDial.color.setHex(0x1a1a1a);
        if (pending('radio')) { doneTask('radio'); calm(6); }
      } else {
        // 两点之前是正常的夜间电台；两点以后信号就变了
        A.radioOn(G.min < 120 ? 'mellow' : 'eerie'); W.radioDial.color.setHex(0xff5533);
        if (G.min < 120 && !G.flags.radioTip) { G.flags.radioTip = 1; sub('（夜间电台。这个点放的是老歌。）', false, 3000); }
        fakeHit('radio');
      }
    }
  });
  addInt({
    pos: W.poi.rules, range: 2.6, angle: 0.6,
    enabled: function () { return true; },
    label: function () { return '<b>E</b> 看墙上的守则'; },
    act: function () { toggleRules(true); }
  });
  addInt({
    pos: W.poi.backdoor, range: 2.4, angle: 0.7,
    enabled: function () { return true; },
    label: function () { return W.backDoor.open ? '<b>E</b> 关门' : '<b>E</b> 开门'; },
    act: function () {
      W.backDoor.open = !W.backDoor.open;
      A.door();
    }
  });
  addInt({
    pos: W.poi.reardoor, range: 2.9, angle: 0.7,
    enabled: function () { return true; },
    label: function () {
      if (G.viaRear && pending('leave')) return '<b>E</b> 从后门离开';
      if (G.rearState === 'unlocked') return '<b>E</b> 按住 锁上后门';
      if (G.rearState === 'ajar') return '<b>E</b> 关上后门';
      return '<b>E</b> 后门（已上锁）';
    },
    hold: function () { return G.rearState === 'unlocked' ? 1.6 : 0; },
    done: function () {
      G.rearState = 'locked'; W.rearDoor.led.color.setHex(0x35d07f);
      A.click(); A.thud();
      sub('（锁上了。）');
      if (pending('rear')) { doneTask('rear'); cctvRedOff(); }
    },
    act: function () {
      if (G.viaRear && pending('leave')) { leave(true); return; }
      if (G.rearState === 'ajar') { closeRear(); return; }
      if (G.hunt) { A.thump(); sub('（推不动。门被什么东西从外面抵住了。）', true, 2400); return; }
      if (fakePending('rear')) { rearAjar(); fakeHit('rear'); return; }
      A.click(); sub('（锁着。）');
    }
  });
  addInt({
    pos: W.poi.stock, range: 2.5, angle: 0.7,
    enabled: function () { return !G.carrying; },
    label: function () { return '<b>E</b> 搬一箱泡面'; },
    act: function () { G.carrying = true; carried.visible = true; A.thud(); sub('（抱起一箱泡面。）'); }
  });
  addInt({
    pos: W.poi.restock, range: 2.5, angle: 0.75,
    enabled: function () { return G.carrying; },
    label: function () { return '<b>E</b> 按住 上货'; },
    hold: function () { return 2.2; },
    done: function () {
      G.carrying = false; carried.visible = false; fillGap(); A.thud();
      doneTask('restock'); sub('（货补齐了。）');
    }
  });
  var spillInt = addInt({
    pos: W.poi.spill, range: 2.6, angle: 0.8,
    enabled: function () { return !!G.spill; },
    label: function () { return G.hasMop ? '<b>E</b> 按住 拖地（左右晃鼠标擦得更快）' : '<b>E</b> 拖地（先去后仓拿拖把）'; },
    hold: function () { return G.hasMop ? 3 : 0; },
    done: function () {
      scene.remove(G.spill); G.spill = null; doneTask('spill'); calm(6);
      G.hasMop = false; mop.visible = false; G.mopPrint = false;
      sub('（拖干净了。拖把放回后仓了。）');
    },
    act: function () { if (!G.hasMop) sub('（得先去后仓拿拖把。）'); }
  });
  // 拖把桶
  addInt({
    pos: W.poi.mop, range: 2.4, angle: 0.7,
    enabled: function () { return !G.carrying; },
    label: function () { return G.hasMop ? '<b>E</b> 把拖把放回去' : '<b>E</b> 拿起拖把'; },
    act: function () {
      G.hasMop = !G.hasMop; mop.visible = G.hasMop; A.thump();
      if (G.hasMop) sub('（拿到了拖把。）');
    }
  });
  addInt({
    pos: W.poi.receipt, range: 2.3, angle: 0.6,
    enabled: function () { return W.receipt.visible; },
    label: function () { return '<b>E</b> 撕掉小票'; },
    act: function () {
      W.receipt.visible = false; A.paper();
      if (pending('receipt')) doneTask('receipt');
    }
  });
  addInt({
    pos: W.poi.receipt, key: 'F', range: 2.3, angle: 0.6,
    enabled: function () { return W.receipt.visible; },
    label: function () { return '<b>F</b> 读小票'; },
    act: function () { readReceipt(); }
  });
  addInt({
    pos: W.poi.frontdoor, range: 2.6, angle: 0.7,
    enabled: function () { return true; },
    label: function () {
      if (pending('leave')) return G.viaRear ? '<b>E</b> 店门（推不动）' : '<b>E</b> 锁门，下班';
      if (G.hunt) return '<b>E</b> 店门（推不动）';
      return G.doorOpen ? '<b>E</b> 把店门关上' : '<b>E</b> 推开店门';
    },
    act: function () {
      if (G.viaRear && pending('leave')) { A.thud(); sub('（正门从外面被顶住了，推不开。去后仓的后门。）', true, 3800); return; }
      if (pending('leave')) { leave(false); return; }
      if (G.hunt) { A.thud(); sub('（推不动。门外有东西抵着。）', true, 2400); return; }
      G.doorOpen = !G.doorOpen; A.slide();
      if (G.doorOpen) A.chime();
    }
  });
  addInt({
    pos: W.poi.note, range: 2.4, angle: 0.7,
    enabled: function () { return W.note.visible && !G.noteOpen; },
    label: function () { return '<b>E</b> 看那页纸'; },
    act: function () { readNote(); }
  });

  /* ================= 环境互动 ================= */
  // 店灯开关
  addInt({
    pos: W.poi.lightSwitch, range: 2.4, angle: 0.6,
    enabled: function () { return true; },
    label: function () { return G.lightsOff ? '<b>E</b> 打开店灯' : '<b>E</b> 关掉店灯'; },
    act: function () {
      if (G.blackout) { A.click(); return; }
      setLights(!G.lightsOff);
      if (G.lightsOff) fakeHit('lights');
    }
  });
  // 冷柜门
  W.fridgeDoors.forEach(function (d) {
    if (!d.active) return;
    addInt({
      pos: new THREE.Vector3(d.x, 1.2, -5.3), range: 2.5, angle: 0.7,
      enabled: function () { return true; },
      label: function () { return d.open ? '<b>E</b> 关上冷柜门' : '<b>E</b> 拉开冷柜门'; },
      act: function () {
        d.open = !d.open;
        A.thump();
        if (d.open) {
          A.hiss(2.4, 0.1);
          peekMsg('fd', '冷柜门开那么久，费电。');
          if (G.min > 170 && !G.flags.fridge) { G.flags.fridge = 1; schedule(0.9, function () { A.thud(); flicker(0.4); }); }
        }
      }
    });
  });
  // 微波炉（0 关着 → 1 开着 → 2 运转中 → 3 给顾客热好的便当可以取）
  addInt({
    pos: W.poi.micro, range: 2.4, angle: 0.65,
    enabled: function () { return true; },
    label: function () {
      if (G.microState === 0) return '<b>E</b> 打开微波炉';
      if (G.microState === 1) return '<b>E</b> 关门并启动';
      if (G.microState === 3) return '<b>E</b> 取出热好的便当';
      return '<b>E</b> 微波炉（运转中）';
    },
    act: function () {
      if (G.microState === 0) { G.microState = 1; W.micro.open = true; A.thump(); }
      else if (G.microState === 1) { G.microState = 2; W.micro.open = false; G.microT = 4; A.thump(); A.micro(4); }
      else if (G.microState === 3) {
        G.microState = 0; A.click();
        doneTask('micro'); calm(6);
        if (G.cust) G.cust.needDone = true;
        sub('（便当热好了。给顾客送过去。）', false, 3200);
      }
      else A.click();
    }
  });
  // 关东煮
  addInt({
    pos: W.poi.oden, range: 2.4, angle: 0.65,
    enabled: function () { return true; },
    label: function () { return pending('oden') ? '<b>E</b> 装一份关东煮' : (G.odenOn ? '<b>E</b> 盖上锅盖' : '<b>E</b> 掀开锅盖'); },
    act: function () {
      if (pending('oden')) {
        G.odenOn = true; A.thump(); A.bubble(3);
        doneTask('oden'); calm(6);
        if (G.cust) G.cust.needDone = true;
        sub('（装了一份关东煮，汤盛得很满。）', false, 3200);
        return;
      }
      G.odenOn = !G.odenOn; A.thump(); if (G.odenOn) A.bubble(3);
    }
  });
  // 售货机
  addInt({
    pos: W.poi.vend, range: 2.5, angle: 0.7,
    enabled: function () { return true; },
    label: function () { return G.canOut ? '<b>E</b> 拿走饮料' : '<b>E</b> 买一罐饮料'; },
    act: function () {
      if (G.canOut) { G.canOut = false; W.can.visible = false; A.thump(); sub('（冰的。）'); return; }
      A.vend(); G.canOut = true;
      schedule(0.48, function () { W.can.visible = true; });
      peekMsg('vd', '少喝点冰的。');
      fakeHit('vend');
    }
  });
  // 海报
  addInt({
    pos: W.poi.posterA, range: 2.4, angle: 0.6,
    enabled: function () { return true; },
    label: function () { return '<b>E</b> 看海报'; },
    act: function () { A.paper(); sub('招聘夜班店员一名，待遇面议。下面有人用红笔添了一句："上一个去哪了？"', false, 4600); }
  });
  addInt({
    pos: W.poi.posterB, range: 2.6, angle: 0.6,
    enabled: function () { return true; },
    label: function () { return '<b>E</b> 看海报'; },
    act: function () { A.paper(); sub('本店全天营业。下面有人用红笔添了一句："夜里不要数顾客。"', false, 4600); }
  });
  // 监控探头：能手动转一个角度
  W.camHeads.forEach(function (ch) {
    addInt({
      pos: ch.g.position, range: 3.6, angle: 0.5,
      enabled: function () { return true; },
      label: function () { return '<b>E</b> 转动摄像头'; },
      act: function () { W.setCam(ch.idx, (ch.i + 1) % 2); A.servo(); }
    });
  });
  // 电闸
  addInt({
    pos: W.poi.breaker, range: 2.4, angle: 0.65,
    enabled: function () { return true; },
    label: function () { return (G.blackout || G.lightsOff) ? '<b>E</b> 合上电闸' : '<b>E</b> 拉下电闸'; },
    act: function () {
      if (G.blackout) { restorePower(); return; }
      G.lightsOff = !G.lightsOff;
      A.breaker();
      if (G.lightsOff) { A.powerDown(); G.flashOn = true; fakeHit('lights'); } else A.powerUp();
      W.lever.position.y = G.lightsOff ? 1.46 : 1.6;
      W.switchLed.color.setHex(G.lightsOff ? 0xff3b30 : 0x35d07f);
    }
  });
  // 储物柜：E 开关柜门；F 钻进去躲起来（猎杀时的保命手段）
  W.lockers.forEach(function (lk, i) {
    addInt({
      pos: new THREE.Vector3(-2.45, 1.0, i ? -11.44 : -10.86), range: 2.3, angle: 0.6,
      enabled: function () { return !G.hide; },
      label: function () { return lk.open ? '<b>E</b> 关上柜门' : '<b>E</b> 打开储物柜'; },
      act: function () {
        lk.open = !lk.open; A.thump();
        if (lk.open) {
          peekMsg('lk', '柜子里的东西别乱翻，那是小周的。');
          if (!G.flags['locker' + i]) {
            G.flags['locker' + i] = 1;
            sub(i ? '（柜子里塞满了空的饭盒。）' : '（柜子里挂着一件工服。工牌上的名字被刮掉了。）', false, 4400);
          }
        }
      }
    });
    addInt({
      pos: new THREE.Vector3(-2.45, 1.0, i ? -11.44 : -10.86), key: 'F', range: 2.3, angle: 0.6,
      enabled: function () { return !G.hide && !G.carrying; },
      label: function () { return '<b>F</b> 躲进储物柜'; },
      act: function () { hideIn('locker', i); }
    });
  });
  // 翻货堆
  var RUMMAGE = ['（一箱过期的饭团。）', '（箱子底下压着一张排班表，最后一行是你的名字。）', '（空的。）',
    '（一只旧工牌，照片那一面被刮花了。）', '（一整箱没拆封的矿泉水，瓶盖都是松的。）'];
  addInt({
    pos: W.poi.boxes, key: 'F', range: 2.5, angle: 0.7,
    enabled: function () { return !G.carrying && G.t > G.rummageT; },
    label: function () { return '<b>F</b> 翻一翻货堆'; },
    act: function () { A.rattle(); G.rummageT = G.t + 2.5; sub(pick(RUMMAGE), false, 3800); }
  });
  // 卫生间
  addInt({
    pos: W.poi.wcDoor, range: 2.3, angle: 0.7,
    enabled: function () { return true; },
    label: function () { return W.wcDoor.open ? '<b>E</b> 关上卫生间门' : '<b>E</b> 打开卫生间门'; },
    act: function () { W.wcDoor.open = !W.wcDoor.open; A.door(); }
  });
  addInt({
    pos: W.poi.wcLight, range: 2.2, angle: 0.6,
    enabled: function () { return true; },
    label: function () { return G.restLight ? '<b>E</b> 关灯' : '<b>E</b> 开灯'; },
    act: function () { G.restLight = !G.restLight; A.click(); if (!G.restLight) peekMsg('wc', '卫生间的灯别关。'); }
  });
  addInt({
    pos: W.poi.faucet, range: 2.2, angle: 0.6,
    enabled: function () { return true; },
    label: function () { return G.waterOn ? '<b>E</b> 关水' : '<b>E</b> 开水'; },
    act: function () {
      G.waterOn = !G.waterOn; A.click();
      W.stream.visible = G.waterOn; W.pool.visible = G.waterOn; G.waterT = 0;
      if (G.waterOn) G.waterNode = A.waterOn();
      else if (G.waterNode) { G.waterNode.stop(); G.waterNode = null; }
    }
  });
  addInt({
    pos: W.poi.mirror, range: 2.3, angle: 0.6,
    enabled: function () { return true; },
    label: function () { return '<b>E</b> 凑近看镜子'; },
    act: function () {
      G.mirrorLook = 2.8; A.click();
      peekMsg('mr', '刚才你后面站着谁？');
      fakeHit('mirror');
      if (G.min > 120 && Math.random() < 0.65) {
        G.mirrorFig = 2.4;
        schedule(2.3, function () { A.whisper(1.6); flicker(0.5); G.mirrorFig = 0; });
      }
    }
  });
  addInt({
    pos: W.poi.stall, range: 2.4, angle: 0.7,
    enabled: function () { return !G.hide; },
    label: function () {
      if (G.stallLocked) return '<b>E</b> 隔间门（从里面锁着）';
      if (P.x > 0.3 && P.z < -10.5) return '<b>E</b> 从里面把门闩上';
      return W.stallDoor.open ? '<b>E</b> 关上隔间门' : '<b>E</b> 打开隔间门';
    },
    act: function () {
      if (G.stallLocked) { A.thump(); sub('（门从里面锁着。）'); return; }
      if (P.x > 0.3 && P.z < -10.5) { hideIn('stall'); return; }     // 人已经在隔间里：从里面反锁
      W.stallDoor.open = !W.stallDoor.open; A.door();
      if (W.stallDoor.open && !G.flags.stallSeen && G.min > 120) {
        G.flags.stallSeen = 1;
        sub('（马桶盖是掀开的。隔板上有一只湿手印。）', false, 4400);
      }
    }
  });
  addInt({
    pos: W.poi.flush, range: 2.7, angle: 0.7,
    enabled: function () { return W.stallDoor.open; },
    label: function () { return '<b>E</b> 冲水'; },
    act: function () { A.flush(); }
  });
  addInt({
    pos: W.poi.dryer, range: 2.2, angle: 0.6,
    enabled: function () { return true; },
    label: function () { return '<b>E</b> 烘手机'; },
    act: function () { A.dryer(3.2); }
  });

  function setLights(on) {
    G.lightsOff = !on;
    if (on) A.powerUp();
    else { A.powerDown(); G.flashOn = true; }
    W.switchLed.color.setHex(on ? 0x35d07f : 0xff3b30);
    W.lever.position.y = on ? 1.6 : 1.46;
  }

  /* ================= 小周的夜班日记 ================= */
  var NOTES = [
    '夜班日记 · 第一页\n\n' +
    '第一个夜班。店长说，夜里没人来，睡觉都行。\n' +
    '他没告诉我，凌晨两点以后进店的人没有脸。\n\n' +
    '守则贴在收银台后面。字是打印的，落款是店长。\n' +
    '可我今天才看见，纸的背面有圆珠笔的压痕——\n' +
    '写这七条的人，不是他。\n\n' +
    '——小周',
    '夜班日记 · 第二页\n\n' +
    '我数过了。两点以后进店的人，一共七个。\n' +
    '收银机的流水里，他们付的钱都来自同一个账户。\n' +
    '账户名是：鲸鱼便利 · 夜班工资。\n\n' +
    '他们在花我们上夜班挣的钱。\n' +
    '他们穿的衣服，有一件是我的外套。\n\n' +
    '——小周',
    '夜班日记 · 第三页\n\n' +
    '店长让我去看监控。他说红屏是正常的。\n' +
    '我没去。我去了后仓。\n' +
    '后门开着。门外面什么都没有，\n' +
    '只有一串我自己的脚印，从门里走到门外。\n\n' +
    '守则不是我写的，也不是店长写的。\n' +
    '是上一个、上上个、上上上个我写的。\n\n' +
    '六点不是天亮。\n' +
    '别锁门。把钥匙留在收银台上，从后门走。\n\n' +
    '——小周'
  ];
  function readNote() {
    var t = NOTES[G.noteIdx];
    if (!t) return;
    $('note').innerHTML = '';
    $('note').appendChild(document.createTextNode(t));
    var c = document.createElement('span'); c.className = 'nclose'; c.textContent = '按 E 收起';
    $('note').appendChild(c);
    $('note').style.display = 'block';
    G.noteOpen = true; W.note.visible = false; G.notesRead++;
    A.paper(); A.whisper(1.8);
  }
  function closeNote() { $('note').style.display = 'none'; G.noteOpen = false; }

  /* ================= 后仓门上的寄存单 ================= */
  var SLIP_TEXT = '寄存单\n\n鲸鱼便利 · 仓库\n\n物品：服装店展示模特 × 4 具\n暂放至：本月底\n备注：请勿移动\n\n—— 店长';
  function readSlip() {
    if (G.noteOpen) return;
    $('note').innerHTML = '';
    $('note').appendChild(document.createTextNode(SLIP_TEXT));
    var c = document.createElement('span'); c.className = 'nclose'; c.textContent = '按 E 收起';
    $('note').appendChild(c);
    $('note').style.display = 'block';
    G.noteOpen = true; G.slipRead = true; A.paper();
  }
  addInt({
    pos: W.poi.slip, range: 2.0, angle: 0.5,
    enabled: function () { return !G.noteOpen; },
    label: function () { return '<b>E</b> 看门上的寄存单'; },
    act: readSlip
  });

  /* ================= 小物件 ================= */
  function fillGap() {
    var cols = [0xc92a2a, 0xe8590c, 0xf08c00, 0xf4f1de, 0x8c2f39];
    [0.2, 0.62, 1.04, 1.46].forEach(function (y) {
      for (var z = -2.66; z < -1.42; z += 0.24) {
        var m = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 0.2), NS.lam({ color: pick(cols) }));
        m.position.set(1.18, y + 0.115, z + 0.1); scene.add(m);
      }
    });
  }
  function spawnSpill() {
    var g = new THREE.Group();
    var blob = new THREE.Mesh(new THREE.CircleGeometry(0.55, 18), NS.lam({ color: 0x3a1410 }));
    blob.rotation.x = -Math.PI / 2; blob.scale.set(1, 0.75, 1); g.add(blob);
    var blob2 = new THREE.Mesh(new THREE.CircleGeometry(0.3, 14), NS.lam({ color: 0x4a1a12 }));
    blob2.rotation.x = -Math.PI / 2; blob2.position.set(0.5, 0.002, 0.3); g.add(blob2);
    var bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.24, 10), NS.lam({ color: 0x2f9e44 }));
    bottle.rotation.z = Math.PI / 2; bottle.position.set(0.1, 0.04, 0.1); g.add(bottle);
    // 小心地滑的牌子
    var sign = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.62, 0.02), NS.lam({ color: 0xe0b020 }));
    sign.position.set(-0.75, 0.3, 0.5); sign.rotation.x = -0.22; g.add(sign);
    var sign2 = sign.clone(); sign2.rotation.x = 0.22; sign2.position.z = 0.62; g.add(sign2);
    g.position.set(4.0, 0.012, -4.3); scene.add(g); G.spill = g;
  }

  /* ================= 顾客 ================= */
  var LOOKS = [
    { coat: 0x2b3442, pants: 0x1a1c21, hair: 0x15130f, hunch: 0.06, thin: 1.0 },
    { coat: 0x6b2f2f, pants: 0x23262b, hair: 0x241a12, longHair: true, hunch: 0.1, thin: 0.9, bag: 0xd9c9a8 },
    { coat: 0x3d5a45, pants: 0x2a2d33, hair: 0x0f0f10, mask: true, hunch: 0.14, thin: 1.1 },
    { coat: 0x8a8f96, pants: 0x30343a, hair: 0x3a2a1c, mask: true, hunch: 0.04, thin: 0.95, elbow: 0.35 },
    { coat: 0x1f3a5f, pants: 0x15181d, hair: 0x1b1b1b, height: 1.82, hunch: 0.08, thin: 1.05 },
    { coat: 0xb08d57, pants: 0x2b2f38, hair: 0x2a1d12, longHair: true, height: 1.64, hunch: 0.12, thin: 0.88, bag: 0x8a2f2f },
    { coat: 0x4a3b5c, pants: 0x1b1d22, hair: 0x111111, mask: true, height: 1.68, hunch: 0.05, thin: 0.92 }
  ];
  var _hp = new THREE.Vector3();
  // 顾客逛货架的站位：[x, z, 面朝方向]
  var BROWSE = [
    [-0.55, -1.6, -Math.PI / 2], [-2.45, -2.2, Math.PI / 2],
    [0.55, -2.6, Math.PI / 2], [2.45, -1.2, -Math.PI / 2],
    [3.55, -1.8, Math.PI / 2], [5.45, -2.4, -Math.PI / 2],
    [3.0, -4.55, Math.PI], [6.9, -1.8, Math.PI / 2]
  ];
  var ITEM_COLS = [0xd9412f, 0xf2b01e, 0x2e8b57, 0x1971c2, 0xf08c00, 0xf1f3f5, 0x6741d9];
  function addBasket(h) {
    var s = h.headY / 1.65;
    var bk = new THREE.Mesh(new THREE.BoxGeometry(0.3 * s, 0.17 * s, 0.2 * s), NS.lam({ color: 0x2f5d8a, flatShading: true }));
    bk.position.set(0, -0.45 * s, 0.03 * s);
    h.armL.userData.fore.add(bk);
    h.carry = true;
    return bk;
  }
  function basketAdd(c) {
    var s = c.h.headY / 1.65, i = c.picked.length;
    var m = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.13, 0.07), NS.lam({ color: pick(ITEM_COLS) }));
    m.position.set(-0.09 * s + i * 0.09 * s, -0.36 * s, 0.03 * s);
    c.h.armL.userData.fore.add(m);
    c.picked.push(m);
  }
  /* 凌晨两点之前的两位正常顾客：除了结账，还会有一点"活人"的小需求和两句闲话 */
  var NEEDS = {
    oden: { ask: '来份关东煮。萝卜和鱼丸，多盛点汤。', wait: '关东煮还没好吗？', task: '给顾客装一份关东煮：去转角柜掀开锅盖' },
    micro: { ask: '便当帮我热一下，谢谢。', wait: '便当热好了吗？', task: '给顾客热便当：微波炉加热后取出' }
  };
  var CHAT = [
    { hi: '小周前两天也在上夜班，怎么换你了？', bye: '他老给我多盛一勺汤。谢啦。' },
    { hi: '这店夜里冷气开好足。', bye: '早点下班。' }
  ];
  function spawnCustomer(kind, need) {
    if (G.cust) return;
    var faceless = kind === 'faceless' || G.min >= 120;   // 两点以后进店的人都没有脸
    var o;
    if (kind === 'faceless') {
      o = { height: 1.98, skin: 0xcdcdcd, coat: 0x14161a, pants: 0x0d0e10, face: false,
        hunch: 0.2, thin: 0.85, armLen: 0.72, mouth: true, teeth: true };
    } else if (faceless) {
      o = Object.assign({}, LOOKS[(Math.random() * LOOKS.length) | 0]);   // 复制一份，别把共享的外貌表改坏
      o.face = false; o.mouth = true; o.height = 1.78 + Math.random() * 0.16;
      o.hunch = 0.12 + Math.random() * 0.14;
    } else o = Object.assign({}, LOOKS[(Math.random() * LOOKS.length) | 0]);
    var h = NS.makeHuman(o);
    h.group.position.set(0, 0, 8.6); scene.add(h.group);
    var c = {
      h: h, wk: new NS.Walker(h, faceless ? 0.85 : 1.2), kind: kind, faceless: faceless,
      stage: 'in', stare: 0, scanned: 0, violated: false, items: [], inters: [], picked: [],
      amount: Math.round((6 + Math.random() * 42) * 10) / 10,
      plan: [], bi: 0, bt: 0, grabbed: false, basket: null, lx: 0,
      need: need || null, needDone: false, chat: faceless ? null : CHAT[(G.chatN = (G.chatN || 0) + 1) - 1],
      lean: 0, breathT: 1.5
    };
    G.cust = c;
    A.chime();
    if (!faceless) {
      // 普通顾客：拎着篮子先逛两三个货架，拿完东西才过来结账
      c.basket = addBasket(h);
      var pool = BROWSE.slice(), n = 2 + ((Math.random() * 2) | 0);
      for (var i = 0; i < n; i++) c.plan.push(pool.splice((Math.random() * pool.length) | 0, 1)[0]);
    }
    nextLeg(c, true);
  }
  function arriveCounter(c) {
    c.stage = 'scan'; c.h.group.rotation.y = Math.PI; c.h.reach = false;
    if (c.basket) c.basket.visible = false;
    for (var i = 0; i < c.picked.length; i++) c.picked[i].visible = false;
    addTask('serve', '收银：顾客在等');
    placeItems(c); drawRegScan();
    if (c.need) { addTask(c.need, NEEDS[c.need].task); sub('顾客：' + NEEDS[c.need].ask, false, 3800); }
    else if (!c.faceless) sub('顾客：' + (c.chat ? c.chat.hi : '结账。'), false, 3200);
  }
  function nextLeg(c, first) {
    if (c.bi < c.plan.length) {
      var s = c.plan[c.bi], path = first ? [[0, 5.3]] : [[c.lx, 1.4]];
      path.push([s[0], 1.4]); path.push([s[0], s[1]]);
      c.lx = s[0]; c.stage = 'walk';
      c.wk.go(path, function () { c.stage = 'browse'; c.bt = 0; c.grabbed = false; c.h.group.rotation.y = s[2]; });
    } else {
      var path2 = c.plan.length ? [[c.lx, 1.4]] : [[0, 5.3]];
      path2.push([-1.6, 4.8]); path2.push([-4.2, c.faceless ? 4.3 : 4.5]);
      c.stage = 'toCounter';
      c.wk.go(path2, function () { arriveCounter(c); });
    }
  }
  function placeItems(c) {
    var n = c.faceless ? 3 : Math.max(2, c.picked.length);
    for (var i = 0; i < n; i++) {
      (function (i) {
        var w = 0.1 + Math.random() * 0.06, hh = 0.12 + Math.random() * 0.1;
        var m = new THREE.Mesh(new THREE.BoxGeometry(w, hh, 0.09), NS.lam({ color: pick(ITEM_COLS) }));
        var p = W.poi.items[i];
        m.position.set(p.x, 1.08 + hh / 2, p.z); m.rotation.y = (Math.random() - 0.5) * 0.8; scene.add(m);
        var it = addInt({
          pos: new THREE.Vector3(p.x, 1.14, p.z), range: 2.4, angle: 0.6,
          enabled: function () { return true; },
          label: function () { return '<b>E</b> 扫码'; },
          act: function () { scanItem(c, m, it); }
        });
        c.items.push(m); c.inters.push(it);
      })(i);
    }
  }
  function scanItem(c, m, it) {
    if (c.stage !== 'scan') return;
    if (c.need && !c.needDone) { A.click(); sub('顾客：' + NEEDS[c.need].wait, false, 2200); return; }
    A.beep(); scene.remove(m); delInt(it); c.scanned++;
    if (c.scanned >= c.items.length) {
      c.stage = 'pay'; c.h.phone.visible = true; c.h.armR.rotation.x = -1.35;
      if (!c.faceless) sub('顾客：' + pick(['扫这个。', '二维码在这儿。', '微信支付。']), false, 2400);
      drawRegPay();
    } else drawRegScan();
  }
  function payCustomer() {
    var c = G.cust; if (!c || c.stage !== 'pay') return;
    A.pay(); sub('（收款成功 ¥' + c.amount.toFixed(2) + '）', false, 2200);
    c.stage = 'out'; c.h.phone.visible = false; c.h.armR.rotation.x = 0;
    doneTask('serve'); calm(6); drawRegIdle();
    if (c.chat) schedule(1.7, function () { if (G.cust === c) sub('顾客：' + c.chat.bye, false, 3200); });
    c.wk.go([[-1.6, 4.8], [0, 5.3], [0, 9.6]], function () { scene.remove(c.h.group); G.cust = null; });
  }
  function dismissCustomer() {
    var c = G.cust; if (!c) return;
    for (var i = 0; i < c.inters.length; i++) delInt(c.inters[i]);
    for (var j = 0; j < c.items.length; j++) scene.remove(c.items[j]);
    var inAisle = (c.stage === 'walk' || c.stage === 'browse' || c.stage === 'toCounter') && c.plan.length > 0;
    if (c.stage !== 'out') { c.stage = 'out'; c.h.phone.visible = false; c.h.reach = false; removeTask('serve'); }
    var path = inAisle ? [[c.lx, 1.4]] : [];
    path.push([-1.6, 4.8]); path.push([0, 5.3]); path.push([0, 9.6]);
    c.wk.go(path, function () { scene.remove(c.h.group); G.cust = null; });
  }
  function updateCustomer(dt) {
    var c = G.cust; if (!c) return;
    if (c.stage === 'browse') {   // 站在货架前伸手拿东西
      c.bt += dt;
      c.h.reach = c.bt > 0.35 && c.bt < 1.5;
      NS.idleHuman(c.h, dt);
      if (c.bt > 1.0 && !c.grabbed) { c.grabbed = true; basketAdd(c); A.click(); }
      if (c.bt > 2.3) { c.h.reach = false; c.bi++; nextLeg(c, false); }
      return;
    }
    if (!c.wk.update(dt)) return;
    NS.idleHuman(c.h, dt);
    if (c.stage !== 'scan' && c.stage !== 'pay') return;
    var pos = c.h.group.position;
    c.h.head.getWorldPosition(_hp);
    var dx = P.x - pos.x, dz = P.z - pos.z, d = Math.sqrt(dx * dx + dz * dz);
    var rel = Math.atan2(dx, dz) - c.h.group.rotation.y;
    rel = Math.atan2(Math.sin(rel), Math.cos(rel));
    var lim = c.violated ? 1.5 : (c.faceless ? 1.2 : 0.55);
    c.h.head.rotation.y += (Math.max(-lim, Math.min(lim, rel)) - c.h.head.rotation.y) * Math.min(1, dt * 4);
    if (c.violated) c.h.head.rotation.z = 1.45;          // 一旦你抬头：它的头"咔"地歪过来，直直盯着你
    else if (c.faceless) c.h.head.rotation.z = 0.18;
    // 没脸的人：你一看它，嘴就抿成一条线；你一移开视线，那条线就慢慢咧到耳根
    if (c.faceless && c.h.mouth) {
      var looked = isLookingAt(_hp.x, _hp.y, _hp.z, 0.4) && d < 6;
      c.smile = looked ? Math.max(1, (c.smile || 1) - dt * 8) : Math.min(3.4, (c.smile || 1) + dt * 0.45);
      c.h.mouth.scale.x = c.smile;
    }
    if (c.faceless && !c.violated) {
      // 判定"抬头"：俯仰角接近水平 + 确实盯着它的头超过 1.2 秒。低头扫码时余光扫到不算
      if (P.pitch > -0.05 && isLookingAt(_hp.x, _hp.y, _hp.z, 0.3) && d < 5) {
        c.stare += dt;
        if (c.stare > 1.2) { c.violated = true; violate('抬头看了那位顾客的脸'); }
      } else c.stare = Math.max(0, c.stare - dt * 0.5);
      // 你低头扫它的货时，它会一点点俯下来、把脸凑到你头顶上方，耳边是越来越近的潮湿呼吸
      if (c.stage === 'scan' || c.stage === 'pay') {
        c.lean = Math.min(1, c.lean + dt * 0.07);
        var want = 0.12 + c.lean * 0.34 + (P.pitch < -0.25 ? 0.12 : 0);
        c.h.torso.rotation.x += (want - c.h.torso.rotation.x) * Math.min(1, dt * 1.2);
        c.breathT -= dt;
        if (c.breathT <= 0) { c.breathT = 2.6 - c.lean * 1.1; A.breath(2.2); }
      }
    }
  }

  /* ================= 异常实体 ================= */
  var IT_LOOK = {
    height: 2.15, armLen: 1.05, thin: 0.8, skin: 0xb4b8bc, coat: 0x090a0c, pants: 0x07080a,
    face: false, eyes: true, mouth: true, teeth: true, hunch: 0.26, fingers: true, elbow: 0.12
  };
  function spawnIt(x, z, mode, glow) {
    var o = {};
    for (var k in IT_LOOK) o[k] = IT_LOOK[k];
    o.glow = glow || 0x16181c;
    var h = NS.makeHuman(o);
    h.group.position.set(x, 0, z); scene.add(h.group);
    G.it = { h: h, mode: mode, t: 0, look: 0, seen: false };
    return G.it;
  }
  function removeIt() {
    if (!G.it) return;
    scene.remove(G.it.h.group); G.it = null;
  }
  function haunt() {
    if (G.it || G.over) return;
    var fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw);
    var x = P.x - fx * 2.4, z = P.z - fz * 2.4;
    if (inWarehouse(P.x, P.z)) { x = Math.max(-23.2, Math.min(-8.9, x)); z = Math.max(-25.2, Math.min(-6.9, z)); }
    else { x = Math.max(-7.3, Math.min(7.0, x)); z = Math.max(-11.3, Math.min(5.3, z)); }
    if (collides(x, z)) return;
    spawnIt(x, z, 'haunt');
  }
  var STALK = [[3, -3.4], [3, -1.4], [3, 1.0], [1.0, 1.7], [-1.2, 1.9], [-2.5, 1.8]];
  function updateIt(dt) {
    var it = G.it; if (!it) return;
    var pos = it.h.group.position, h = it.h;
    it.t += dt;
    var dx = P.x - pos.x, dz = P.z - pos.z, d = Math.sqrt(dx * dx + dz * dz);
    h.group.rotation.y = Math.atan2(dx, dz);
    h.head.rotation.z = 0.3;
    if (h.mouth) h.mouth.scale.y = 1 + Math.max(0, 4.5 - d) * 2.6;   // 越近嘴张得越大
    if (it.mode === 'haunt') {
      NS.idleHuman(h, dt);
      if (isLookingAt(pos.x, 1.95, pos.z, 0.55) && d < 8) {
        it.look += dt;
        if (it.look > 0.5) {
          glitch(0.45); G.shake = 0.5;
          A.sting(); flicker(0.5); flash('rgba(255,255,255,0.45)', 320);
          removeIt();
        }
      } else {
        // 你不看它的时候，它是一格一格挪过来的
        it.look = Math.max(0, it.look - dt);
        it.jump = (it.jump || 0) + dt;
        if (it.jump > 0.5 && d > 1.3) {
          it.jump = 0; var st = 1.1;
          pos.x += dx / d * st; pos.z += dz / d * st; A.farThud();
        }
      }
      if (it.t > 9) removeIt();
    } else if (it.mode === 'stalk') {
      var tg = STALK[G.itPos], ex = tg[0] - pos.x, ez = tg[1] - pos.z, ed = Math.sqrt(ex * ex + ez * ez);
      if (ed > 0.05) {
        var st = Math.min(ed, 2.3 * dt);
        pos.x += ex / ed * st; pos.z += ez / ed * st;
        NS.walkHuman(h, dt, 2.0);
      } else NS.idleHuman(h, dt);
      if (d < 1.2 && G.invProg === 0) {   // 一直没去盘点、直接撞上去
        A.whisper(1.4); flicker(0.4); removeIt();
      }
    } else if (it.mode === 'rear') {
      NS.idleHuman(h, dt);
      if (d < 3 && !it.seen) { it.seen = true; A.whisper(2.2); }
    }
  }
  // 贴脸：单独的一个它，直接站在你面前，过一秒消失
  var peek = null;
  function spawnPeek(x, z) {
    if (peek) scene.remove(peek.h.group);
    var o = {};
    for (var k in IT_LOOK) o[k] = IT_LOOK[k];
    o.glow = 0x1a1c20;
    var h = NS.makeHuman(o);
    h.group.position.set(x, 0, z); scene.add(h.group);
    peek = { h: h, t: 0 };
  }
  function updatePeek(dt) {
    if (!peek) return;
    peek.t += dt;
    var pos = peek.h.group.position;
    peek.h.group.rotation.y = Math.atan2(P.x - pos.x, P.z - pos.z);
    peek.h.head.rotation.z = 0.3;
    if (peek.h.mouth) peek.h.mouth.scale.y = 9;
    NS.idleHuman(peek.h, dt);
    if (peek.t > 1.7) { scene.remove(peek.h.group); peek = null; }
  }
  function spawnRain() {
    if (G.rain) return;
    var h = NS.makeHuman({ height: 1.86, coat: 0x1c1f24, pants: 0x14161a, hood: true, face: false, skin: 0xbfc3c7, hunch: 0.16, thin: 1.05 });
    h.group.position.set(3, 0, -3.4); scene.add(h.group);
    G.rain = { h: h, t: 0 };
    A.whisper(2.6);
  }
  function updateRain(dt) {
    var r = G.rain; if (!r) return;
    r.t += dt; NS.idleHuman(r.h, dt);
    var pos = r.h.group.position, d = Math.sqrt(Math.pow(P.x - pos.x, 2) + Math.pow(P.z - pos.z, 2));
    if (d < 3.4 || r.t > 55) {
      flicker(0.5); A.flicker();
      scene.remove(r.h.group); G.rain = null;
    }
  }
  var OUT = [[3.4, 14.2], [1.9, 11.8], [0.9, 9.2], [0.1, 6.95]];
  function spawnOutside() {
    if (G.outside) return;
    var h = NS.makeHuman({
      height: 2.02, armLen: 0.95, skin: 0xb9bdc2, coat: 0x0a0b0d, pants: 0x07080a,
      face: false, glow: 0x101216
    });
    h.group.position.set(OUT[0][0], 0, OUT[0][1]); h.group.rotation.y = Math.PI; scene.add(h.group);
    G.outside = { h: h, i: 0, away: 0, knocked: false, t: 0 };
    A.drone(5);
  }
  function updateOutside(dt) {
    var o = G.outside; if (!o) return;
    var pos = o.h.group.position;
    NS.idleHuman(o.h, dt);
    if (o.knocked) {
      o.t += dt;
      if (o.t > 2.6) { scene.remove(o.h.group); G.outside = null; }
      return;
    }
    if (isLookingAt(pos.x, 1.6, pos.z, 0.62)) {
      o.away = 0;
      if (o.i >= OUT.length - 1) {
        o.knocked = true; A.knock(); flash('rgba(255,255,255,0.16)', 400);
      }
    } else {
      o.away += dt;
      if (o.away > 1.7 && o.i < OUT.length - 1) {
        o.i++; o.away = 0; pos.x = OUT[o.i][0]; pos.z = OUT[o.i][1]; A.thud();
      }
    }
  }
  // 只在监控里出现的人
  var cctvFig = NS.makeHuman({
    height: 2.15, armLen: 1.05, thin: 0.8, skin: 0xb4b8bc, coat: 0x090a0c, pants: 0x07080a,
    face: false, glow: 0x16181c, eyes: true, mouth: true, teeth: true, hunch: 0.26, fingers: true
  });
  cctvFig.group.position.set(-17.5, 0, -14.5); cctvFig.group.rotation.y = 0.84; cctvFig.head.rotation.z = 0.35;
  cctvFig.group.visible = false; scene.add(cctvFig.group);

  /* ---------- 游荡者：你一看它就不动，一移开视线它就一格一格靠近 ---------- */
  var WANDER_SPOTS = [[3, -3.4], [3, 1.0], [0, -3.6], [0, 0.9], [6.2, -3.5], [6.2, 1.5],
    [-6.5, -3.5], [-3.5, -2.5], [1.0, 3.4], [-7.0, 4.6], [5.5, 4.4], [-6.8, -1.0]];
  function spawnWander() {
    if (G.wander || G.it || G.blackout || G.rain || G.over) return;
    if (P.z < -6.2 || P.x < -8.2) return;      // 玩家不在卖场（在后仓或仓库）
    var best = null, bd = 0;
    for (var i = 0; i < WANDER_SPOTS.length; i++) {
      var s = WANDER_SPOTS[i], dx = s[0] - P.x, dz = s[1] - P.z, d = Math.sqrt(dx * dx + dz * dz);
      if (d < 5 || d > 13) continue;
      if (isLookingAt(s[0], 1.6, s[1], 1.0)) continue;   // 不在视野里出现
      if (d > bd) { bd = d; best = s; }
    }
    if (!best) return;
    var h = NS.makeHuman({
      height: 1.98, armLen: 0.92, skin: 0xb4b8bc, coat: 0x0a0b0d, pants: 0x07080a,
      face: false, glow: 0x1c1e22, eyes: true, mouth: true, teeth: true, hunch: 0.2, thin: 0.85, fingers: true
    });
    h.group.position.set(best[0], 0, best[1]); scene.add(h.group);
    G.wander = { h: h, t: 0, jump: 0 };
    A.breath(3.4);
  }
  function removeWander() {
    if (!G.wander) return;
    scene.remove(G.wander.h.group); G.wander = null;
  }
  function updateWander(dt) {
    var w = G.wander; if (!w) return;
    var pos = w.h.group.position, h = w.h;
    w.t += dt;
    var dx = P.x - pos.x, dz = P.z - pos.z, d = Math.sqrt(dx * dx + dz * dz);
    h.group.rotation.y = Math.atan2(dx, dz);
    h.head.rotation.z = 0.42 * Math.sin(w.t * 0.9);
    if (h.mouth) h.mouth.scale.y = 1 + Math.max(0, 5 - d) * 2.2;
    if (!isLookingAt(pos.x, 1.7, pos.z, 0.75)) {
      w.jump += dt;
      if (w.jump > 0.42 && d > 1.6) {
        w.jump = 0; var st = 0.8;
        pos.x += dx / d * st; pos.z += dz / d * st; A.farThud();
      }
    } else w.jump = 0;
    if (d < 1.9) {
      glitch(0.5); G.shake = 0.7; A.sting(); flicker(0.6);
      flash('rgba(255,255,255,0.35)', 300);
      removeWander();
      return;
    }
    if (w.t > 45) { flicker(0.3); removeWander(); }
  }

  /* ---------- 假人：楼上服装店寄放在仓库里的四具展示模特 ----------
     每具胸口挂着编号吊牌（01~04）。头会跟着你转，可以把它们转过去，过一会儿它们自己会转回来；其中一具会趁你不看换位置。
     寄存单和守则第七条都写着"四具"——多出来的那一具不在单子上，吊牌是空白的。 */
  var FIFTH_SPOTS = [[-10.2, -7.6], [-11.6, -11.1], [-11.6, -14.5], [-11.6, -17.9], [-16.2, -11.1], [-16.2, -14.5],
    [-16.2, -17.9], [-16.2, -22.6], [-22.9, -11.1], [-22.9, -14.5], [-22.9, -17.9], [-20.0, -22.2], [-9.6, -14.0]];
  function occupied(x, z) {
    for (var i = 0; i < MANN.length; i++) {
      var p = MANN[i].h.group.position;
      if (Math.abs(p.x - x) < 0.6 && Math.abs(p.z - z) < 0.6) return true;
    }
    return false;
  }
  /* far=true：出生时挑一个离你远、你又看不见的位置；否则挑一个比现在更近、同样不在你视野里的位置 */
  function pickFifthSpot(far, curD) {
    var best = null, bd = far ? 0 : (curD || 1e9) - 0.3;
    for (var i = 0; i < FIFTH_SPOTS.length; i++) {
      var s = FIFTH_SPOTS[i], d = Math.sqrt(Math.pow(s[0] - P.x, 2) + Math.pow(s[1] - P.z, 2));
      if (far ? d < 5 : (d < 1.7 || d > 14)) continue;
      if (isLookingAt(s[0], 1.5, s[1], 1.15)) continue;     // 不能凭空出现在你眼前
      if (occupied(s[0], s[1])) continue;
      if (far ? d > bd : d < bd) { bd = d; best = s; }
    }
    return best;
  }
  function addMannequin(spots, moving, fifth, tag) {
    var m = { spots: spots, moving: !!moving, fifth: !!fifth, tag: tag || '04', i: 0, t: 0, turned: 0, rev: 0, turnTo: 0, counted: false, step: 0, jump: 0 };
    m.h = NS.makeMannequin({ height: 1.76, elbow: moving ? 0.22 : 0.12, tag: fifth ? 'blank' : m.tag });
    var s = spots[0];
    m.h.group.position.set(s[0], 0, s[1]);
    m.h.group.rotation.y = Math.atan2(P.x - s[0], P.z - s[1]);
    scene.add(m.h.group);
    m.col = [s[0] - 0.22, s[1] - 0.22, s[0] + 0.22, s[1] + 0.22];
    W.colliders.push(m.col); MANN_COLS.push(m.col);
    m.ipos = new THREE.Vector3(s[0], 1.45, s[1]);
    // 可以把它转过去；过一会儿它自己会转回来。店长让你清点的时候，按 E 是清点
    function canCount() { return !m.fifth && !m.counted && pending('count'); }
    addInt({
      pos: m.ipos, range: 2.4, angle: 0.6,
      enabled: function () { return !m.turned && !m.rev; },
      label: function () {
        if (m.fifth) return G.fifthCounted ? '<b>E</b> 再数一次' : (pending('count') ? '<b>E</b> 清点这具假人' : '<b>E</b> 仔细查看');
        if (canCount()) {
          var p = m.h.group.position, d = Math.sqrt(Math.pow(p.x - P.x, 2) + Math.pow(p.z - P.z, 2));
          return '<b>E</b> 清点这具假人' + (d < 1.6 ? ' · 吊牌 ' + m.tag : '');
        }
        return '<b>E</b> 把假人转过去';
      },
      act: function () {
        if (m.fifth) {
          if (pending('count')) countMannequin(m);      // 数出第五具 → 守则第七条：别再数
          else { A.creak(); sub('（塑料的，有点凉。胸口空着——没有吊牌。）', false, 3800); }
        } else if (canCount()) countMannequin(m);
        else if (!m.turned && !m.rev) {
          // 真的把身子转过去背对你（转的过程中头不再拧回来）
          m.turned = G.t;
          m.turnTo = Math.atan2(P.x - m.h.group.position.x, P.z - m.h.group.position.z) + Math.PI;
          A.creak();
        }
      }
    });
    MANN.push(m);
    return m;
  }
  // 四具分散在不同的货架通道里，得真的走进仓库深处才能清点完
  addMannequin([[-21.4, -11.1]], false, false, '01');
  addMannequin([[-16.2, -17.9]], false, false, '02');
  addMannequin([[-9.6, -21.4]], false, false, '03');
  addMannequin([[-21.4, -14.5], [-21.4, -17.9], [-16.2, -14.5], [-16.2, -23.2]], true, false, '04');

  function countMannequin(m) {
    A.click();
    if (m.fifth) {
      if (!G.fifthCounted) {
        G.fifthCounted = true;
        sub('（……第五具。吊牌是空白的。它不在寄存单上。）', true, 4800);
        A.whisper(2.4); glitch(0.5);
      } else violate('数出第五具之后，你又数了一遍');
      return;
    }
    m.counted = true; counted++;
    if (counted < 4) {
      setTaskText('count', '清点仓库的假人（' + counted + ' / 4）');
      sub('（吊牌 ' + m.tag + '。' + ['', '一', '二', '三'][counted] + '……）', false, 2200);
      if (counted === 2) { G.countStarted = true; spawnFifth(); }
    } else {
      doneTask('count'); calm(8);
      sub('（四具，01 到 04。和寄存单上写的一样。）', false, 3800);
    }
  }
  /* 第五具：你清点到第二具的时候，仓库最远端一盏灯"啪"地灭了——它已经站在你看不见的地方 */
  function spawnFifth() {
    if (G.fifth || G.over || !inWarehouse(P.x, P.z)) return;
    var s = pickFifthSpot(true);
    if (!s) return;
    G.fifth = addMannequin([s], false, true);
    G.fifth.born = G.t;
    if (G.countStarted) killWhLight();
  }
  function killWhLight() {
    var bi = -1, bd = 0;
    W.whFix.forEach(function (f, i) {
      if (f[2] > 0 && !G.whDead[i]) {
        var d = Math.sqrt(Math.pow(f[0] - P.x, 2) + Math.pow(f[1] - P.z, 2));
        if (d > bd) { bd = d; bi = i; }
      }
    });
    if (bi < 0) return;
    G.whDead[bi] = true; A.breaker(); flicker(0.35);
    sub('（仓库最里面"啪"地一声，一盏灯灭了。）', false, 3400);
  }
  function moveMannequin(m, t) {
    var pos = m.h.group.position;
    pos.x = t[0]; pos.z = t[1];
    m.ipos.x = t[0]; m.ipos.z = t[1];
    m.col[0] = t[0] - 0.22; m.col[1] = t[1] - 0.22; m.col[2] = t[0] + 0.22; m.col[3] = t[1] + 0.22;
    m.h.group.rotation.y = Math.atan2(P.x - pos.x, P.z - pos.z);
  }
  function poseFifth(m) {   // 每挪一格：身子前倾一点，手举得更高一点
    var k = Math.min(6, m.step);
    m.h.armL.rotation.x = m.h.armR.rotation.x = -0.25 - k * 0.2;
    m.h.torso.rotation.x = 0.05 + k * 0.05;
  }
  function updateFifth(dt) {
    var m = G.fifth;
    if (!m) {   // 没去清点的人：两点半以后只要进过仓库，它照样会出现
      if ((G.min > 150 || G.countStarted) && inWarehouse(P.x, P.z)) spawnFifth();
      return;
    }
    var pos = m.h.group.position;
    var d = Math.sqrt(Math.pow(pos.x - P.x, 2) + Math.pow(pos.z - P.z, 2));
    var looked = d < 14 && isLookingAt(pos.x, 1.5, pos.z, 0.6);
    if (!G.fifthSeen && looked) {
      G.fifthSeen = true;
      sub('（……寄存单上写的是四具。）', true, 4600);
      A.sting(); A.whisper(2.4); glitch(0.5);
    }
    // 红绿灯：盯着它，它一动不动；一移开视线，它就一格一格往你这边挪，带着塑料关节的咔哒声
    if (looked || !inWarehouse(P.x, P.z) || G.t - m.born < 1.2) { m.jump = 0; return; }
    m.jump += dt;
    if (m.jump > 1.1 && d > 1.8) {
      m.jump = 0;
      var s = pickFifthSpot(false, d);
      if (s) { moveMannequin(m, s); m.step++; poseFifth(m); A.joint(1); }
    }
  }
  function updateMannequins(dt) {
    for (var i = 0; i < MANN.length; i++) {
      var m = MANN[i], pos = m.h.group.position, rot = m.h.group.rotation;
      var dx = P.x - pos.x, dz = P.z - pos.z, d = Math.sqrt(dx * dx + dz * dz);
      if (m.turned) {
        // 吱呀呀地转过去，背对你；五秒后自己转回来
        var d2 = angDiff(m.turnTo, rot.y);
        rot.y += Math.sign(d2) * Math.min(Math.abs(d2), dt * 3.0);
        if (G.t - m.turned > 5) { m.turned = 0; m.rev = 1; A.creak(); }
      } else if (m.rev) {
        var diff = angDiff(Math.atan2(dx, dz), rot.y);
        if (Math.abs(diff) < 0.04) m.rev = 0;
        else rot.y += Math.sign(diff) * Math.min(Math.abs(diff), dt * 1.6);
      }
      if (d < 10) {   // 你一靠近，它们的头就慢慢转过来；背对你的时候，头不会拧回来
        var tgt = m.turned ? 0 : clamp(angDiff(Math.atan2(dx, dz), rot.y), -1.35, 1.35);
        m.h.head.rotation.y += (tgt - m.h.head.rotation.y) * Math.min(1, dt * 1.4);
      }
      if (m.moving) {
        m.t += dt;
        if (m.t > 12 && inWarehouse(P.x, P.z) && !isLookingAt(pos.x, 1.6, pos.z, 0.8)) {
          var cand = [];
          for (var j = 0; j < m.spots.length; j++) {
            if (j === m.i) continue;
            var s = m.spots[j];
            if (Math.sqrt(Math.pow(s[0] - P.x, 2) + Math.pow(s[1] - P.z, 2)) > 2.6) cand.push(j);
          }
          if (cand.length) {
            m.i = cand[(Math.random() * cand.length) | 0];
            moveMannequin(m, m.spots[m.i]);
            m.t = 0;
          }
        }
      }
    }
  }

  /* ---------- 黑暗里的眼睛 ---------- */
  var eyeObjs = W.eyeSpots.map(function (s) {
    var g = new THREE.Group();
    var m = new THREE.MeshBasicMaterial({ color: 0xe8ecf2, fog: false });
    var e1 = new THREE.Mesh(new THREE.PlaneGeometry(0.04, 0.022), m), e2 = e1.clone();
    e1.position.x = -0.065; e2.position.x = 0.065;
    g.add(e1); g.add(e2); g.position.set(s[0], s[1], s[2]); g.visible = false; scene.add(g);
    return { g: g, pos: s, t: 0, look: 0, wh: s[0] < -8.2 };
  });
  function spawnEyes() {
    var inWh = inWarehouse(P.x, P.z);
    var c = eyeObjs.filter(function (e) {
      return !e.g.visible && e.wh === inWh && Math.sqrt(Math.pow(e.pos[0] - P.x, 2) + Math.pow(e.pos[2] - P.z, 2)) > 5;
    });
    if (!c.length) return;
    var e = c[(Math.random() * c.length) | 0];
    e.g.visible = true; e.t = 0; e.look = 0;
  }
  function updateEyes(dt) {
    eyeObjs.forEach(function (e) {
      if (!e.g.visible) return;
      e.t += dt;
      e.g.lookAt(camera.position.x, e.pos[1], camera.position.z);
      var d = Math.sqrt(Math.pow(e.pos[0] - P.x, 2) + Math.pow(e.pos[2] - P.z, 2));
      if (isLookingAt(e.pos[0], e.pos[1], e.pos[2], 0.3)) e.look += dt;
      if (d < 3.6 || e.look > 1.0 || e.t > 30) {
        e.g.visible = false;
        if (e.look > 1.0) A.click();
      }
    });
  }

  /* ---------- 随机环境声：让安静本身变得可疑 ----------
     一点半之前只有日常的声音：压缩机、远处过车、门铃偶尔的余震 */
  function ambientEvent() {
    if (G.blackout || G.over) return;
    var r = Math.random();
    if (G.min < 90) {
      if (r < 0.5) A.farThud(); else if (r < 0.8) A.creak(); else A.setCompressor(true);
      return;
    }
    if (r < 0.2) A.farThud();
    else if (r < 0.4) A.creak();
    else if (r < 0.58) A.farSteps(4 + ((Math.random() * 3) | 0));
    else if (r < 0.72) A.breath(3);
    else if (r < 0.84) A.whisper(1.8);
    else if (r < 0.92) flicker(0.35);
    else { A.farThud(); schedule(0.7, function () { A.creak(); }); }
  }

  /* ================= 事件 ================= */
  function radioSelfOn() {
    A.radioOn('eerie'); W.radioDial.color.setHex(0xff5533);
    addTask('radio', '关掉收音机', true);
  }
  function rearUnlock() { G.rearState = 'unlocked'; W.rearDoor.led.color.setHex(0xff3b30); A.click(); }
  function cctvRedOn() { G.cctvRed = true; A.flicker(); }
  function cctvRedOff() { G.cctvRed = false; sub('（监控画面恢复正常了。）'); }
  function rearAjar() {
    G.rearState = 'ajar'; W.rearDoor.led.color.setHex(0xff3b30);
    spawnIt(-4.85, -12.4, 'rear', 0x4a4f58);
    A.creak();
    addTask('closeRear', '去后仓看看', true);
  }
  function closeRear() {
    G.rearState = 'locked'; W.rearDoor.led.color.setHex(0x35d07f);
    if (G.it && G.it.mode === 'rear') removeIt();
    A.door(); A.click();
    if (pending('closeRear')) doneTask('closeRear');
  }
  var RECEIPT_TEXT = [
    '        鲸鱼便利 24H',
    '   门店：宁波 · 镇海 · 夜班',
    '--------------------------',
    '商品            数量    金额',
    '--------------------------',
    '              （空白）',
    '              （空白）',
    '              （空白）',
    '--------------------------',
    '合计                  ¥ 0.00',
    '付款方式              现金',
    '--------------------------',
    '      谢谢光临  欢迎再来',
    '',
    '        你 还 在 店 里',
    '        店 里 只 有 你',
    '        不 要 回 头'
  ].join('\n');
  function receiptPrint() {
    W.receipt.visible = true; A.paper();
    addTask('receipt', '撕掉小票机吐出来的纸', true);
  }
  function readReceipt() {
    $('receipt').textContent = RECEIPT_TEXT; $('receipt').style.display = 'block';
    G.receiptOpen = true; A.whisper(2.2);
    schedule(1.7, function () { if (G.receiptOpen) violate('读了那张空白小票'); });
  }
  function closeReceipt() { $('receipt').style.display = 'none'; G.receiptOpen = false; }
  function blackout() {
    if (G.blackout) return;
    G.blackout = true; G.invHunt = true; G.invProg = 0; G.itPos = 0; G.lightsOff = false;
    A.powerDown(); A.breaker(); G.flashOn = true;
    if (G.cust) dismissCustomer();
    removeWander();
    W.lever.position.y = 1.46; W.switchLed.color.setHex(0xff3b30);   // 电闸跳了
    addTask('breaker', '去后仓合上电闸', true);
    addTask('inv', '回收银台，按住收银机盘点', true);
    spawnIt(3, -3.4, 'stalk');
  }
  function restorePower() {
    G.blackout = false; G.lightsOff = false;      // 注意：invHunt 不在这里结束——合上电闸之后，它才真正开始往收银台走
    A.breaker(); A.powerUp(); flicker(0.5);
    W.lever.position.y = 1.6; W.switchLed.color.setHex(0x35d07f);
    if (pending('breaker')) doneTask('breaker');
    G.turnScare = G.t + 0.6;      // 合上电闸之后：转过身来有东西在等你
  }
  function endBlackout() {
    G.flashOn = false; G.invHunt = false; G.invProg = 0;
    flicker(0.6); removeIt();
    drawRegIdle();
    calm(8); takeCheckpoint();
  }
  function toggleRules(on) {
    G.rulesOpen = on === undefined ? !G.rulesOpen : on;
    $('rules').style.display = G.rulesOpen ? 'block' : 'none';
    A.paper(); refreshKeys();
    if (G.rulesOpen) seepRules();
  }

  /* ---------- 监控 ---------- */
  function openCCTV() {
    G.cctvOpen = true; G.cctvView = 0; G.cctvScare = -1; G.cctvStage = 0;
    $('cctvlabels').style.display = 'block'; $('scan').style.opacity = 1;
    canvas.style.filter = 'grayscale(1) brightness(1.5) contrast(1.25) sepia(1) hue-rotate(72deg) saturate(2.6)';
    $('cctvred').style.opacity = G.cctvRed ? 1 : 0;
    $('cross').style.display = 'none'; $('keys').style.display = 'none'; A.click();
    // 03:33：先让你看见它站在后仓，一秒后整张脸扑到镜头上
    if (G.cctvHaunt) G.cctvScare = 1.1;
    else if (G.min > 240 && !G.cctvLate && Math.random() < 0.6) { G.cctvLate = true; G.cctvScare = 2.4; }
  }
  function closeCCTV(quiet) {
    if (!G.cctvOpen) return;
    G.cctvOpen = false;
    $('cctvlabels').style.display = 'none'; $('scan').style.opacity = 0; $('cctvred').style.opacity = 0;
    canvas.style.filter = ''; $('cross').style.display = 'block'; $('keys').style.display = 'block'; A.click();
    if (!quiet && G.cctvHaunt && G.cctvStage === 1) { G.cctvStage = 2; violate('凌晨 3 点 33 分，你看了监控'); }
    if (pending('cctv')) {
      if (G.cctvView >= 3) { doneTask('cctv'); calm(6); }
      else sub('（四个画面都看一遍再走。）');
    }
  }
  function updateCCTV(dt) {
    if (!G.cctvOpen) { cctvFig.group.visible = false; return; }
    G.cctvView += dt;
    cctvFig.group.visible = G.cctvHaunt;
    if (G.cctvScare >= 0) {
      G.cctvScare -= dt;
      if (G.cctvScare < 0) {
        if (G.cctvStage === 0) {            // 第一段：跳脸
          G.cctvStage = G.cctvHaunt ? 1 : 2;
          G.cctvScare = 0.9;
          jumpScare(0.85, 'cctv');
        } else {                            // 第二段：画面断掉
          closeCCTV();
          flash('rgba(190,0,0,0.6)', 900);
        }
      }
    }
  }

  /* ---------- 时间轴 ---------- */
  function showNote() {
    if (G.notesRead >= NOTES.length) return;
    G.noteIdx = G.notesRead; W.placeNote(G.noteIdx); W.note.visible = true;
  }
  var SCRIPT = [
    [0, function () { phone('店长', '到了？今晚 0 点到 6 点，店里只有你一个人。'); }],
    [2, function () { phone('店长', '夜班守则贴在收银台后面的墙上。背熟，别问为什么。'); }],
    [5, function () { phone('店长', '收银、补货、拖地、巡监控，群里会通知你。收音机在收银台上，困了就放点电台。'); }],
    [8, function () { spawnCustomer('normal', 'oden'); }],
    [12, function () { phone('店长', '对了，卫生间在后仓右手边。夜里犯困可以去洗把脸。'); }],
    [14, function () { phone('店长', '仓库那四具假人是楼上服装店寄放的，月底他们来搬。别碰，也别盯着它们看。'); }],
    [20, function () { phone('店长', '2 号货架的泡面空了，去仓库搬一箱补上。'); addTask('restock', '补货：仓库搬一箱泡面 → 2 号货架'); }],
    [30, function () { showNote(); A.setCompressor(false); schedule(4, function () { A.setCompressor(true); }); }],
    [38, function () { spawnSpill(); phone('店长', '冰柜前面有饮料打翻了，去拖一下。拖把在后仓的桶里。'); addTask('spill', '拖地：去后仓拿拖把 → 拖干净'); }],
    [50, function () { phone('店长', '对了，前一个夜班的临时工叫小周。干了一天就不来了。他的储物柜还没清。'); }],
    [55, function () { phone('店长', '例行巡检。四个监控画面都看一眼。'); addTask('cctv', '巡检：查看监控'); }],
    [70, function () { spawnCustomer('normal', 'micro'); }],
    [84, function () { phone('店长', '……对了。两点以后来的客人，扫码的时候别抬头。'); }],
    [95, function () {
      spawnRain();
      cutscene([{ dur: 4.6, cam: { a: [3, 1.7, 3.2, 3, 1.5, -3.4], b: [3, 1.7, 1.7, 3, 1.5, -3.4] }, text: '……' }]);
    }],
    [104, function () { if (P.z > -6.2) { W.swayStrips(1.3); A.creak(); } }],   // 仓库的门帘自己晃了一下
    [110, function () { phone('店长', '刚才是不是有人进店？我这边没显示。'); }],
    [118, function () { radioSelfOn(); }],
    [120, function () {   // 两点整：一道分水岭。电台变调，冷气更足，灯光开始发冷
      G.cold = true;
      if (A.radioPlaying()) A.radioMode('eerie');
      sub('（两点整。冷气好像开得更足了。）', false, 3200);
    }],
    [128, function () { spawnCustomer('faceless'); }],
    [130, function () {
      showNote();
      phone('未知号码', '别数。', { unknown: true });
      phone('店长', '卫生间洗手台上是不是有张纸？……你看看是不是谁落下的。');
    }],
    [131, function () { phone('店长', '……对了，仓库那四具假人，你清点一下。寄存单在门上。'); addTask('count', '清点仓库的假人（0 / 4）'); }],
    [150, function () { rearUnlock(); cctvRedOn(); phone('店长', '监控红屏了？去后仓看看后门的锁。'); addTask('rear', '去后仓检查后门锁', true); }],
    [176, function () { A.thud(); W.swayStrips(1.6); }],
    [182, function () { phone('店长', '3 点 33 分前后，监控会花屏。那一分钟，别看。'); }],
    [200, function () { W.setRules(true); G.rulesChanged = true; A.whisper(2); }],
    [203, function () { phone('店长', '快到点了。记住：别看监控。'); }],
    [206, function () { phone('未知号码', '你看见了吗？', { unknown: true }); }],
    [211, function () { A.flicker(); }],
    [213, function () { G.cctvHaunt = true; phone('店长', '监控好像坏了。你现在去看一眼。'); }],   // 陷阱
    [219, function () { G.cctvHaunt = false; }],
    [220, function () { phone('未知号码', '我是小周。上一个夜班的。', { unknown: true }); }],
    [222, function () { phone('店长', '那个号码不是小周。小周早就离职了。别理他。'); }],
    [225, function () { showNote(); phone('未知号码', '第三页我藏在仓库最里面那托货上了。你会来拿的。', { unknown: true }); }],
    [232, function () { spawnCustomer('normal'); }],
    [245, function () { rearAjar(); W.footprints.visible = true; phone('系统通知', '订单 #0412 已接单：关东煮 ×1，配送至：后仓。', { sys: true }); }],
    [252, function () { phone('未知号码', '今晚别锁门。', { unknown: true }); }],
    [262, function () { A.farThud(); }],
    [275, function () {
      spawnOutside(); W.handprints.visible = true;
      cutscene([{ dur: 4.6, cam: { a: [0, 1.7, 2.6, 3.4, 1.6, 14.2], b: [0, 1.7, 4.5, 3.4, 1.6, 14.2] }, text: '……' }]);
    }],
    [302, function () { receiptPrint(); }],
    [310, function () { phone('未知号码', '他也在店里。', { unknown: true }); }],
    [320, function () { phone('店长', '天快亮了。盘一次货，然后锁门。'); }],
    [335, function () {
      cutscene([
        { dur: 3, cam: { a: [-4, 1.66, 1.9, 2, 1.3, -2], b: [-4, 1.66, 1.9, 2, 1.3, -2] }, text: '……', sfx: function () { A.flicker(); } },
        { dur: 3.2, cam: { a: [-4, 1.66, 1.9, 3, 1.5, -3.4], b: [-4, 1.66, 1.9, 3, 1.5, -3.4] }, onStart: blackout }
      ], function () { blackout(); });   // 中途跳过也照样停电
    }],
    [340, function () { phone('店长', '今晚辛苦了。明天还来吗？'); }],
    [341, function () { phone('店长', '明天也来。'); }],
    [345, function () { phone('未知号码', '你还没走。', { unknown: true }); }],
    [360, function () {
      if (G.notesRead >= 3 && G.notice === 0) {
        // 真结局：正门从外面被顶住，只能走小周说的后门
        G.viaRear = true; G.doorOpen = false; A.slide();
        addTask('leave', '把钥匙留在收银台，从后仓的后门离开', true);
        sub('（六点整。店门自己滑上了。）', true, 4200);
      } else {
        addTask('leave', '锁门，下班');
        phone('店长', '六点了。可以下班了。');
      }
    }]
  ];
  SCRIPT.sort(function (a, b) { return a[0] - b[0]; });   // 强制按时间排序：以后再往里插事件也不会乱序
  function checks() {
    var m = G.min, f = G.flags;
    if (!f.radio && m >= 138) {
      f.radio = 1;
      if (A.radioPlaying()) { A.radioOff(); W.radioDial.color.setHex(0x1a1a1a); removeTask('radio'); violate('收音机响着，你没有关'); }
    }
    if (!f.rear && m >= 185) {
      f.rear = 1;
      if (pending('rear')) {
        removeTask('rear'); G.cctvRed = false; G.rearState = 'locked'; W.rearDoor.led.color.setHex(0x35d07f);
        violate('监控红屏，你没有去检查后门锁');
      }
    }
    if (!f.close && m >= 302) {
      f.close = 1;
      if (pending('closeRear')) { closeRear(); violate('后仓的后门开着，你没有关'); }
    }
    if (!f.receipt && m >= 332) {
      f.receipt = 1;
      if (pending('receipt')) { removeTask('receipt'); W.receipt.visible = false; violate('小票机吐出来的纸，你没有撕'); }
    }
  }

  /* ================= 结局 ================= */
  function leave(viaRear) {
    if (G.over) return;
    G.over = true;
    A.setHeart(0); A.setPant(0); A.radioOff(); A.drone(7); A.setDread(0);
    removeWander();
    if (G.hunt) { scene.remove(G.hunt.h.group); G.hunt = null; }
    if (G.hide) { $('slit').style.display = 'none'; G.hide = null; }
    TIMERS.length = 0;
    if (document.exitPointerLock) document.exitPointerLock();
    $('hud').style.opacity = 0;
    togglePhone(false); $('rules').style.display = 'none'; closeCCTV(); $('cctvlabels').style.display = 'none';
    $('receipt').style.display = 'none'; $('note').style.display = 'none'; G.receiptOpen = false; G.noteOpen = false;
    canvas.style.filter = '';
    var kind = viaRear ? 'D' : (G.notice === 0 ? 'A' : (G.notice <= 2 ? 'B' : 'C'));
    $('fade').style.opacity = 1;
    setTimeout(function () { playEnding(kind); }, 1300);
  }
  /* ---------- 结局过场 ---------- */
  function playEnding(kind) {
    var steps;
    if (kind === 'A') {
      steps = [
        { dur: 4.6, fade: 'in', cam: { a: [5, 1.9, 13, 0, 1.5, 6], b: [7, 2.1, 15, 0, 1.5, 6] }, text: '六点整。你拉下卷帘门，锁好。' },
        { dur: 4.8, cam: { a: [7, 2.1, 15, 0, 1.5, 6], b: [11, 2.6, 19, 0, 1.5, 6] }, text: '街上已经有人遛狗了。你骑车回家，一路没敢回头。' },
        { dur: 4.6, fade: 'out', cam: { a: [11, 2.6, 19, 0, 1.5, 6], b: [13, 2.8, 21, 0, 1.5, 6] }, text: '后来你再也没去上过夜班。只是偶尔路过，会看见收银台后面站着一个人，穿着和你一样的工服，隔着玻璃，冲你笑。' }
      ];
    } else if (kind === 'B') {
      steps = [
        { dur: 4.2, fade: 'in', cam: { a: [-4, 1.66, 1.9, 0, 1.5, 5.6], b: [-4, 1.66, 1.9, 0, 1.5, 5.6] }, text: '早班的同事来了。他什么也没说。', onStart: function () {
          var h = NS.makeHuman({ coat: 0x2b3442, pants: 0x1a1c21, hair: 0x15130f, apron: 0x1e6fd9, hunch: 0.05 });
          h.group.position.set(-1.5, 0, 4.8); h.group.rotation.y = Math.atan2(-4 + 1.5, 1.9 - 4.8); scene.add(h.group);
        } },
        { dur: 4.6, cam: { a: [-3.6, 1.66, 2.2, -1.5, 1.5, 4.8], b: [-3.2, 1.66, 2.7, -1.5, 1.5, 4.8] }, text: '他把一张小票塞进你手里，转身去理货了。' },
        { dur: 4.6, fade: 'out', cam: { a: [-3.2, 1.66, 2.7, -1.5, 1.5, 4.8], b: [-3.2, 1.66, 2.7, -1.5, 1.5, 4.8] }, text: '小票上只有一行字，是你的名字。' }
      ];
    } else if (kind === 'C') {
      steps = [
        { dur: 4.2, fade: 'in', cam: { a: [-2, 1.66, 3.8, 0, 1.4, 6], b: [-1, 1.66, 4.9, 0, 1.4, 6] }, text: '你走到门口，发现门打不开。' },
        { dur: 4.6, cam: { a: [-4, 1.66, 1.9, -3.2, 1.4, 3.1], b: [-3.8, 1.66, 2.2, -3.2, 1.4, 3.1] }, text: '收银机自己亮了：欢迎光临。', onStart: function () {
          W.drawReg({ line1: '欢迎光临', line2: '夜班  00:00', line3: '¥ 0.00', line4: '请 留 下', warn: true });
        } },
        { dur: 4.8, fade: 'out', cam: { a: [-3.8, 1.66, 2.2, -3.2, 1.4, 3.1], b: [-3.8, 1.66, 2.2, -3.2, 1.4, 3.1] }, text: '手机震了一下。店长发来消息：“今晚也辛苦你了。”' }
      ];
    } else {
      steps = [
        { dur: 4.6, fade: 'in', cam: { a: [-5, 1.66, -8.4, -5, 1.2, -12], b: [-5, 1.66, -10.4, -5, 1.2, -12] }, text: '你把小周的三页纸折好，放进内袋。' },
        { dur: 4.6, cam: { a: [-5, 1.66, -10.4, -5, 1.2, -12], b: [-5, 1.66, -11.3, -5, 1.2, -12] }, text: '钥匙留在了收银台上。后门没有锁。', onStart: function () { W.rearDoor.pivot.rotation.y = -1.25; } },
        { dur: 5.2, fade: 'out', cam: { a: [-5, 1.7, -13.2, -5, 1.6, -30], b: [-5, 1.8, -18, -5, 1.6, -40] }, text: '外面很黑，但没有人在等你。天亮了——这一次是真的。' }
      ];
    }
    cutscene(steps, function () { showEnding(kind); });
  }
  function showEnding(kind) {
    var n = G.notice, e;
    if (kind === 'D') {
      e = {
        t: '真结局', h: '这一次是真的天亮了',
        b: ['你把小周的三页纸折好，放进内袋。钥匙留在了收银台上。',
          '后门没有锁。外面很黑，但没有人在等你。',
          '你走的时候没有回头。',
          '第二天，鲸鱼便利的玻璃门上贴了一张"暂停营业"。',
          '小周的名字，再也没有出现在夜班工资的流水里。']
      };
    } else if (kind === 'A') {
      e = {
        t: '结局 A', h: '天亮了',
        b: ['六点整，你拉下卷帘门，锁好。街上已经有人遛狗了。',
          '你骑车回家，一路没敢回头。',
          '你守住了七条守则，却不知道它们是谁写的。',
          '后来你再也没去上过夜班。只是偶尔路过那家店，会看见收银台后面站着一个人，',
          '穿着和你一样的工服，隔着玻璃，冲你笑。']
      };
    } else if (kind === 'B') {
      e = {
        t: '结局 B', h: '交接班',
        b: ['早班的同事来的时候，什么也没说。',
          '他把一张小票塞进你手里，转身去理货了。',
          '小票上只有一行字，是你的名字。',
          '你回头看了一眼后仓的门——你确定，昨晚你把它锁上了。']
      };
    } else {
      e = {
        t: '结局 C', h: '夜班延长',
        b: ['你走到门口，发现门打不开。',
          '收银机自己亮了：欢迎光临。',
          '手机震了一下。店长发来消息：“今晚也辛苦你了。守则贴在收银台后面的墙上，背熟。”',
          '你低头看了一眼时间：00:00。',
          '收银台后面那张纸上，落款换成了你的名字。']
      };
    }
    $('etitle').textContent = e.t; $('ehead').textContent = e.h;
    $('ebody').innerHTML = e.b.map(function (x) { return '<p>' + x + '</p>'; }).join('');
    var wage = Math.max(0, 120 + G.routineDone * 15 - n * 30);
    var s = '夜班时长：<b>00:00 — 06:00</b><br>常规工作完成：<b>' + G.routineDone + ' 项</b><br>';
    s += '读过小周的日记：<b>' + G.notesRead + ' / 3 页</b><br>';
    s += '仓库的假人：<b>' + Math.min(4, counted) + ' / 4 具</b>' + (G.fifthCounted ? '　<span class="bad">（你数出了第五具）</span>' : '') + '<br>';
    s += '违反守则：<b class="bad">' + n + ' 次</b>';
    if (n) s += '<br>' + G.violations.map(function (v) { return '<span class="bad">　· ' + v + '</span>'; }).join('<br>');
    s += '<span class="wage">实发工资 ¥' + wage + '</span>';
    $('estats').innerHTML = s;
    $('ending').style.display = 'flex';
  }

  /* ================= 每帧更新 ================= */
  function updatePlayer(dt) {
    var f = 0, r = 0;
    var free = !G.cctvOpen && !G.phoneOpen && !G.rulesOpen && !G.receiptOpen && !G.noteOpen && !G.hide && !(G.hunt && G.hunt.exec);
    if (free) {
      if (keys.KeyW || keys.ArrowUp) f += 1;
      if (keys.KeyS || keys.ArrowDown) f -= 1;
      if (keys.KeyA) r -= 1;
      if (keys.KeyD) r += 1;
      if (keys.ArrowLeft) P.yaw += dt * 2.1;
      if (keys.ArrowRight) P.yaw -= dt * 2.1;
    }
    // 体力：跑得比它快，但只能跑几秒；跑动的脚步声会把它引过来。体力耗尽时视野跟着喘气一起一伏
    var moving = f || r;
    var wantRun = free && moving && (keys.ShiftLeft || keys.ShiftRight);
    if (wantRun && !G.exhausted) {
      G.stam -= dt / 5;
      if (G.stam <= 0) { G.stam = 0; G.exhausted = true; }
    } else {
      G.stam = Math.min(1, G.stam + dt / 7);
      if (G.exhausted && G.stam > 0.4) G.exhausted = false;
    }
    G.running = wantRun && !G.exhausted;
    A.setPant(G.exhausted ? 1 : (G.stam < 0.35 ? 0.45 : 0));
    document.body.classList.toggle('tired', G.exhausted);
    var sp = G.running ? 3.7 : (G.exhausted ? 2.1 : 2.5), bob = 0;
    if (f || r) {
      var len = Math.sqrt(f * f + r * r); f /= len; r /= len;
      var sy = Math.sin(P.yaw), cy = Math.cos(P.yaw);
      var dx = (-sy * f + cy * r) * sp * dt, dz = (-cy * f - sy * r) * sp * dt;
      if (!collides(P.x + dx, P.z)) P.x += dx;
      if (!collides(P.x, P.z + dz)) P.z += dz;
      P.step += sp * dt;
      if (P.step > 1.55) { P.step = 0; A.step(); }
      bob = Math.sin(P.step / 1.55 * Math.PI * 2) * 0.03;
    }
    camera.position.set(P.x, EYE + bob, P.z);
    camera.rotation.set(P.pitch, P.yaw, 0);
    if (G.shake > 0) {
      G.shake -= dt;
      var k = Math.min(1, G.shake * 2.5) * 0.035;
      camera.rotation.x += (Math.random() - 0.5) * k;
      camera.rotation.y += (Math.random() - 0.5) * k;
      camera.rotation.z = (Math.random() - 0.5) * k * 0.6;
    }
    camera.updateMatrixWorld();
  }
  var flickT = 0, fxT = 0;
  function flicker(d) { flickT = Math.max(flickT, d); A.flicker(); }
  /* 给灯光染红（Stage 3 的病态暗红）或染冷（两点以后） */
  function tintColor(c, base, red, cold) {
    c.copy(base);
    if (cold) { c.r *= 0.9; c.g *= 0.96; }
    if (red > 0) { c.r += (1 - c.r) * red; c.g += (0.2 - c.g) * red; c.b += (0.13 - c.b) * red; }
  }
  function updateLights(dt) {
    var hunt = !!G.hunt, st = G.dreadStage;
    var f = 1;
    if (flickT > 0) { flickT -= dt; f = Math.random() < 0.45 ? 0.12 : 0.5 + Math.random() * 0.5; }
    // Stage 1：顶灯偶尔抽一下
    if (st === 1 && Math.sin(G.t * 31) * Math.sin(G.t * 2.7) > 0.93) f = Math.min(f, 0.3 + Math.random() * 0.45);
    var red = 0;
    if (st >= 3 && !hunt) {   // Stage 3：全场抽搐，并慢慢染上病态的暗红
      red = 0.35 + clamp((G.dread - 70) / 30, 0, 1) * 0.6;
      var n = 0.5 + 0.5 * Math.sin(G.t * 17) * Math.sin(G.t * 5.3);
      f = Math.min(f, 0.3 + 0.7 * n * (Math.random() < 0.08 ? 0.15 : 1));
    }
    var cold = G.cold ? 1 : 0;
    var rear = (G.rearState === 'ajar' && !G.blackout) ? (Math.random() < 0.22 ? 0.2 : 1) : 1;
    var off = G.blackout || G.lightsOff || hunt;
    L.ceil.forEach(function (pl, i) {
      var dead = st >= 2 && G.dim && G.dim[i];      // Stage 2 起：卖场固定灭掉两盏，留一片暗区
      pl.intensity = (off || dead) ? 0 : pl.userData.base * f;
      var pc = W.panels[i].color; pc.setScalar(off ? 0.03 : dead ? 0.05 : 0.3 + 0.7 * f);
      if (red > 0) { pc.g *= 1 - red * 0.85; pc.b *= 1 - red * 0.9; }
      tintColor(pl.color, pl.userData.col, red, cold);
    });
    L.fridge.forEach(function (pl) { pl.intensity = off ? 0 : pl.userData.base * f; tintColor(pl.color, pl.userData.col, red * 0.6, cold); });
    W.fridgeGlow.color.setScalar(off ? 0.02 : 0.5 + 0.4 * f);
    L.back.intensity = off ? 0 : L.back.userData.base * f * rear; tintColor(L.back.color, L.back.userData.col, red * 0.5, cold);
    L.counter.intensity = off ? 0 : L.counter.userData.base * f; tintColor(L.counter.color, L.counter.userData.col, red, cold);
    W.panelCounter.color.setScalar(off ? 0.03 : 0.3 + 0.7 * f);
    W.backBulb.color.setScalar(off ? 0.03 : 0.4 + 0.6 * f * rear);
    var roff = off || !G.restLight;
    L.rest.intensity = roff ? 0 : L.rest.userData.base * f; tintColor(L.rest.color, L.rest.userData.col, red, cold);
    W.restPanel.color.setScalar(roff ? 0.03 : 0.3 + 0.7 * f);
    // 猎杀时把环境光也染成暗红并跟着脉动：仓库那种没有应急灯直射的角落也能看清轮廓
    L.amb.color.setHex(hunt ? 0x8a2018 : 0x8fa3c4);
    L.amb.intensity = G.blackout ? 0.05 : (hunt ? 0.13 + 0.07 * Math.sin(G.t * 2.1) : 0.1);
    L.flash.intensity = G.flashOn ? 2.6 : 0;
    // 仓库的灯：坏的两盏不亮，接触不良的那盏自己一明一灭；被第五具"掐掉"的那盏永远黑着
    var wf = (Math.sin(G.t * 13) > 0.2 && Math.sin(G.t * 2.3) > -0.6) ? 1 : 0.12, wi = 0;
    W.whFix.forEach(function (fx, i) {
      var on = !off && fx[2] > 0 && !G.whDead[i], k = on ? (fx[2] === 2 ? wf * f : f) : 0;
      W.whPanels[i].color.setScalar(on ? 0.25 + 0.75 * k : 0.03);
      if (fx[2] > 0) { var wl = L.wh[wi]; wl.intensity = wl.userData.base * k; tintColor(wl.color, wl.userData.col, red, cold); wi++; }
    });
    L.whFill.forEach(function (pl) { pl.intensity = off ? 0 : pl.userData.base * f; tintColor(pl.color, pl.userData.col, red, cold); });
    NS.surf.whMats.forEach(function (m) { m.emissive.setScalar(off ? 0 : 0.09); });   // 仓库材质的补光，停电时全灭
    // 后仓吊灯一直在晃，后门虚开后来风，晃得更凶
    var sw = (G.rearState === 'ajar' ? 0.17 : 0.05) * Math.sin(G.t * 1.4);
    W.lamp.rotation.z = sw; W.lamp.rotation.x = sw * 0.6;
    W.neonMat.opacity = hunt ? 0 : (Math.random() < (st >= 2 ? 0.3 : 0.03) ? 0.25 : 1);
    // 安全出口灯：Stage 3 起变红；猎杀时全店只剩缓慢脉动的应急红灯
    var exitRed = (st >= 3 || hunt);
    W.exitLight.color.setHex(exitRed ? 0xff2a1a : 0x35d07f);
    W.exitLight.intensity = hunt ? 0.45 : 0.2;
    if (W.exitSign) W.exitSign.material.map = exitRed ? W.exitRed : W.exitGreen;
    L.emg.forEach(function (pl, i) {
      var k = hunt ? (0.62 + 0.3 * Math.sin(G.t * 2.1 + i * 1.7)) : 0;
      pl.intensity = k * pl.userData.base;
      pl.userData.box.material.color.setHex(hunt ? (k > 0.5 ? 0xff3a2a : 0x7a120c) : 0x2a0a08);
    });
    // 雾 / 视野 / 暗角 / 扫描线 / 噪点：环境替恶意度说话，玩家看不到任何数字
    fxT -= dt;
    if (fxT <= 0) {
      fxT = 0.25;
      var k3 = hunt ? 1 : (st >= 3 ? clamp((G.dread - 70) / 30, 0, 1) : 0);
      var fcol = scene.fog.color; fcol.setHex(0x04060a);
      if (k3 > 0) { fcol.r += (0.07 - fcol.r) * k3; fcol.g += (0.012 - fcol.g) * k3; fcol.b += (0.016 - fcol.b) * k3; }
      scene.fog.density = hunt ? 0.072 : (st >= 3 ? 0.068 : st === 2 ? 0.06 : st === 1 ? 0.054 : 0.046);
      var fov = 72 - 6 * k3;
      if (Math.abs(camera.fov - fov) > 0.02) { camera.fov = fov; camera.updateProjectionMatrix(); }
      var vg = (st >= 3 || hunt) ? 0.92 : st === 2 ? 0.9 : st === 1 ? 0.84 : 0.8;
      var inner = (st >= 3 || hunt) ? 24 : st === 2 ? 24 : st === 1 ? 28 : 32;
      $('vignette').style.background = 'radial-gradient(ellipse at center,rgba(0,0,0,0) ' + inner + '%,rgba(0,0,0,' + vg + ') 100%)';
      $('lines').style.opacity = (st >= 3 || hunt) ? 0.7 : st === 2 ? 0.6 : 0.5;
      $('grain').style.opacity = hunt ? 0.08 : st >= 3 ? 0.11 : st === 2 ? 0.12 : 0.12;
    }
  }
  function updateDoors(dt) {
    var bd = W.backDoor, tg = bd.open ? 1.5 : 0;
    bd.a += (tg - bd.a) * Math.min(1, dt * 6);
    bd.pivot.rotation.y = bd.a;
    var rd = W.rearDoor, rt = G.rearState === 'ajar' ? -1.15 : 0;
    rd.pivot.rotation.y += (rt - rd.pivot.rotation.y) * Math.min(1, dt * 5);
    // 卫生间门 / 隔间门
    var wc = W.wcDoor; wc.a += ((wc.open ? 1.45 : 0) - wc.a) * Math.min(1, dt * 6); wc.pivot.rotation.y = wc.a;
    var st = W.stallDoor; st.a += ((st.open ? 1.3 : 0) - st.a) * Math.min(1, dt * 6); st.pivot.rotation.y = st.a;
    // 冷柜门
    W.fridgeDoors.forEach(function (d) {
      d.a += ((d.open ? -1.15 : 0) - d.a) * Math.min(1, dt * 7);
      d.pivot.rotation.y = d.a;
      if (d.fog) d.fog.opacity += ((d.open ? 0.32 : 0) - d.fog.opacity) * Math.min(1, dt * 2);
    });
    // 储物柜 / 微波炉 / 锅盖
    W.lockers.forEach(function (lk) {
      lk.a += ((lk.open ? lk.dir * 1.35 : 0) - lk.a) * Math.min(1, dt * 7);
      lk.pivot.rotation.y = lk.a;
    });
    // 寄存单贴在门上：门怎么转，交互点就跟着走
    if (W.slip) W.slip.getWorldPosition(W.poi.slip);
    var mw = W.micro; mw.a += ((mw.open ? 1.3 : 0) - mw.a) * Math.min(1, dt * 8); mw.pivot.rotation.y = mw.a;
    W.odenLid.rotation.z += ((G.odenOn ? 0.9 : 0) - W.odenLid.rotation.z) * Math.min(1, dt * 6);
    // 店门：顾客经过时自动滑开
    var fd = W.frontDoor, auto = false;
    if (G.cust) {
      var cp = G.cust.h.group.position;
      auto = Math.abs(cp.x) < 1.4 && cp.z > 4.5 && cp.z < 8.0;
    }
    fd.open = G.doorOpen || auto;
    fd.a += ((fd.open ? 1 : 0) - fd.a) * Math.min(1, dt * 5);
    fd.l.position.x = -0.4 - fd.a * 0.74; fd.r.position.x = 0.4 + fd.a * 0.74;
    // 仓库门洞的软门帘：你走过去会把它带起来，没人时自己轻轻晃
    var mvx = G.lastX === undefined ? 0 : P.x - G.lastX;
    G.lastX = P.x;
    for (var si = 0; si < W.strips.length; si++) {
      var s = W.strips[si];
      if (Math.abs(mvx) > 0.002 && Math.abs(P.x - s.x) < 0.36 && Math.abs(P.z - s.z) < 0.3) s.v -= Math.sign(mvx) * 16 * dt;
      s.v += (-s.a * 26 - s.v * 2.6) * dt;
      s.a += s.v * dt;
      s.m.rotation.x = s.a + Math.sin(G.t * 1.1 + s.ph) * 0.015;
    }
  }
  var lastPrompt = '';
  function updateInteract(dt) {
    var cur = findTarget('E'), curF = findTarget('F');
    var txt = '';
    if (G.hide) txt = '<b>F</b> 出来';
    else if (!G.cctvOpen && !G.phoneOpen && !G.rulesOpen && !G.receiptOpen && !G.noteOpen) {
      if (cur) txt = cur.label();
      if (curF && (!cur || cur.pos === curF.pos)) txt += (txt ? '　' : '') + curF.label();
    }
    if (txt !== lastPrompt) { $('prompt').innerHTML = txt; lastPrompt = txt; }
    $('prompt').style.opacity = txt ? 1 : 0;
    var hb = $('holdbar'), bar = hb.firstChild;
    var swing = G.swing; G.swing = 0;      // 这一帧里鼠标左右晃了多少（拖地时用来加快进度）
    if (cur && cur.hold && cur.hold() > 0 && keys.KeyE) {
      if (holdTarget !== cur) { holdTarget = cur; holdT = 0; }
      holdT += cur === spillInt ? dt * (1 + Math.min(1.6, swing * 3.2)) : dt;     // 拖地：晃鼠标擦得更快
      var p = Math.min(1, holdT / cur.hold());
      if (cur.tick) cur.tick(p);
      if (cur === spillInt && p >= 0.6 && !G.mopPrint) { G.mopPrint = true; spillFootprints(); }
      hb.style.opacity = 1; bar.style.width = (p * 100) + '%';
      if (p >= 1) { holdT = 0; holdTarget = null; cur.done(); }
    } else if (holdTarget) {
      var hd = holdTarget.hold ? holdTarget.hold() : 0;
      if (hd <= 0) { holdT = 0; holdTarget = null; hb.style.opacity = 0; }     // 条件已经不成立（hold 变成 0）：直接归零，别拿 0 当除数
      else {
        holdT = Math.max(0, holdT - dt * 1.5);
        var p2 = Math.min(1, holdT / hd);
        if (holdTarget.tick) holdTarget.tick(p2);
        bar.style.width = (p2 * 100) + '%';
        if (holdT <= 0) { holdTarget = null; hb.style.opacity = 0; }
      }
    } else hb.style.opacity = 0;
    // 盘点做到哪一步，它就走到哪一步——合上电闸之后这段"逼近"才算数
    if (G.invHunt) G.itPos = Math.min(STALK.length - 1, Math.floor(G.invProg * 6));
  }
  var holdT = 0, holdTarget = null;

  /* ================= 环境互动的小更新 ================= */
  function mopFree(x, z) {   // 拖把头落点是否空着（半径比玩家小得多）
    if (!inWorld(x, z)) return false;
    for (var i = 0; i < W.colliders.length; i++) {
      var c = W.colliders[i];
      if (c === W.backDoor.col && W.backDoor.open) continue;
      if (c === W.backDoor.openCol && !W.backDoor.open) continue;
      if (c === W.wcDoor.col && W.wcDoor.open) continue;
      if (c === W.stallDoor.col && W.stallDoor.open) continue;
      if (c === W.frontDoor.col && (W.frontDoor.open || W.frontDoor.a > 0.45)) continue;
      if (x + 0.2 > c[0] && x - 0.2 < c[2] && z + 0.2 > c[1] && z - 0.2 < c[3]) return false;
    }
    return true;
  }
  var steamTex = (function () {
    var c = document.createElement('canvas'); c.width = c.height = 64;
    var g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 2, 32, 32, 30);
    gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  var steam = [];
  (function () {
    var p = W.poi.steam;
    for (var i = 0; i < 4; i++) {
      var s = new THREE.Sprite(new THREE.SpriteMaterial({ map: steamTex, transparent: true, opacity: 0, depthWrite: false }));
      s.position.set(p.x, p.y, p.z); scene.add(s);
      steam.push({ s: s, t: i / 4, x: p.x + (Math.random() - 0.5) * 0.2, y: p.y, z: p.z + (Math.random() - 0.5) * 0.3 });
    }
  })();
  function updateProps(dt) {
    // 关东煮的蒸汽
    for (var i = 0; i < steam.length; i++) {
      var p = steam[i];
      p.t += dt * 0.5; if (p.t > 1) p.t -= 1;
      var op = G.odenOn ? Math.sin(p.t * Math.PI) * 0.7 : 0;
      p.s.material.opacity += (op - p.s.material.opacity) * Math.min(1, dt * 4);
      var k = 0.22 + p.t * 0.42;
      p.s.scale.set(k, k, 1);
      p.s.position.set(p.x + Math.sin(p.t * 6 + i) * 0.03, p.y + p.t * 0.45, p.z);
    }
    // 微波炉
    if (G.microState === 2) {
      G.microT -= dt;
      W.microGlow.color.setHex(Math.random() < 0.5 ? 0xffd98a : 0xe8b860);
      if (G.microT <= 0) {
        A.ding(); W.microGlow.color.setHex(0x0a0a0a);
        G.microState = pending('micro') ? 3 : 0;      // 给顾客热的那份：等玩家来取
      }
    }
    // 水龙头：开久了，水会变色
    if (G.waterOn) {
      G.waterT += dt;
      var k2 = G.min > 200 ? Math.min(1, Math.max(0, (G.waterT - 6) / 4)) : 0;
      W.stream.material.color.setRGB(0.75 - 0.62 * k2, 0.9 - 0.86 * k2, 1 - 0.96 * k2);
      W.pool.material.color.setRGB(0.75 - 0.62 * k2, 0.9 - 0.86 * k2, 1 - 0.96 * k2);
    }
    // 卫生间：滴水声 / 隔间里的敲击 / 隔间自己解锁
    var inWC = P.x > -1.85 && P.z < -7.4;
    if (inWC && !G.waterOn) { G.dripT -= dt; if (G.dripT <= 0) { G.dripT = 2.5 + Math.random() * 5; A.drip(); } }
    if (inWC && !G.flags.wcKnock && G.min > 120) {
      G.flags.wcKnock = 1; G.stallLocked = true; G.stallUnlock = G.min + 50;
      schedule(1.4, function () { A.tap(3); G.shake = 0.25; });
    }
    if (G.stallLocked && G.min > G.stallUnlock) { G.stallLocked = false; A.click(); }
    if (G.mirrorLook > 0) G.mirrorLook -= dt;
    // 镜子：盯着它看太久，随时会有东西扑出来
    if (G.mirrorFace > 0) G.mirrorFace -= dt;
    else if (inWC && G.t > G.jumpCool && P.x < 1.25 && isLookingAt(1.378, 1.55, -8.9, 0.3)) {
      if (Math.random() < dt * 0.14) { G.mirrorFace = 1.4; jumpScare(0.8); }
    }
    updateMirror(dt);
    // 合上电闸之后：转过身来，它就站在你面前
    if (G.turnScare && G.t > G.turnScare) {
      var bx = W.poi.breaker.x - P.x, bz = W.poi.breaker.z - P.z, bl = Math.sqrt(bx * bx + bz * bz) || 1;
      var fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw);
      if ((fx * bx + fz * bz) / bl < -0.2 || G.t > G.turnScare + 7) {
        G.turnScare = 0;
        var px = P.x + fx * 1.0, pz = P.z + fz * 1.0;
        if (collides(px, pz)) { px = P.x + fx * 0.7; pz = P.z + fz * 0.7; }
        spawnPeek(px, pz);
        jumpScare(0.95);
      }
    }
    // 拖把立在身前，按住拖地时来回推
    if (mop.visible) {
      var mopping = holdTarget && holdTarget.pos === W.poi.spill && keys.KeyE;
      var mfx = -Math.sin(P.yaw), mfz = -Math.cos(P.yaw);
      var mrx = Math.cos(P.yaw), mrz = -Math.sin(P.yaw);
      var dist = 0.95, mx = 0, mz = 0;
      for (var q = 0; q < 4; q++) {   // 前面是货架/墙就收近一点，别把拖把伸进货架里
        dist = 0.95 - q * 0.2;
        mx = P.x + mfx * dist + mrx * 0.2; mz = P.z + mfz * dist + mrz * 0.2;
        if (mopFree(mx, mz)) break;
      }
      if (mopping) { mx += mfx * Math.sin(G.t * 9) * 0.26; mz += mfz * Math.sin(G.t * 9) * 0.26; }
      mop.position.set(mx, 0, mz);
      mop.rotation.y = Math.atan2(-mfx, -mfz) + (mopping ? Math.sin(G.t * 4.5) * 0.25 : 0);
      mop.rotation.x = 0.5;
    }
    // 天还没亮就出门：守则第六条
    if (!G.over && P.z > 6.95 && G.min < 360) {
      violate('天还没亮，你离开了店');
      P.x = 0; P.z = 4.4; G.doorOpen = false; A.door(); A.thud();
      flash('rgba(0,0,0,0.85)', 500);
      sub('（门自己关上了。）', false, 2600);
    }
    if (!G.over && P.z > 6.95 && G.min >= 360 && pending('leave')) {
      if (G.viaRear) {   // 真结局：正门从外面被顶住，只能走小周说的后门
        P.x = 0; P.z = 5.4; G.doorOpen = false; A.door(); A.thud();
        sub('（正门从外面被顶住了，推不开。去后仓的后门。）', true, 3800);
      } else leave(false);
    }
  }
  /* 镜子：倒影比你慢半拍；凑近看时，身后偶尔会多出一个影子 */
  var mirT = 0;
  function figure(g, cx, base, s, tall) {
    var hh = (tall ? 250 : 226) * s, ww = (tall ? 52 : 88) * s, top = base - hh;
    g.fillStyle = tall ? '#000000' : '#1c2523';
    g.beginPath(); g.ellipse(cx, top + 24 * s, 18 * s * (tall ? 0.85 : 1), 24 * s * (tall ? 1.2 : 1), 0, 0, 7); g.fill();
    g.fillRect(cx - 6 * s, top + 42 * s, 12 * s, 14 * s);
    g.beginPath();
    g.moveTo(cx - ww / 2, base);
    g.lineTo(cx - ww / 2, top + 70 * s);
    g.quadraticCurveTo(cx - ww / 2, top + 52 * s, cx - 12 * s, top + 52 * s);
    g.lineTo(cx + 12 * s, top + 52 * s);
    g.quadraticCurveTo(cx + ww / 2, top + 52 * s, cx + ww / 2, top + 70 * s);
    g.lineTo(cx + ww / 2, base);
    g.closePath(); g.fill();
  }
  function drawMirror(x, s, fig) {
    var m = W.mirror, g = m.g, w = 192, h = 256;
    if (G.mirrorFace > 0) { drawFace(g, w, h); m.tex.needsUpdate = true; return; }   // 有东西扑到镜子上
    var lit = G.restLight && !G.blackout && !G.lightsOff;
    var gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, lit ? '#70837d' : '#161d1b');
    gr.addColorStop(0.7, lit ? '#46534f' : '#0c1110');
    gr.addColorStop(1, lit ? '#2a3331' : '#060908');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = lit ? 'rgba(0,0,0,0.18)' : 'rgba(0,0,0,0.3)'; g.lineWidth = 1;
    for (var i = 1; i < 6; i++) { g.beginPath(); g.moveTo(0, i * 34); g.lineTo(w, i * 34); g.stroke(); }
    for (var j = 1; j < 5; j++) { g.beginPath(); g.moveTo(j * 40, 0); g.lineTo(j * 40, 190); g.stroke(); }
    g.fillStyle = lit ? '#586964' : '#101615'; g.fillRect(120, 30, 72, 200);   // 隔间板的倒影
    g.fillStyle = lit ? '#2c3634' : '#080b0a'; g.fillRect(120, 30, 3, 200);
    g.fillStyle = lit ? '#eafff5' : '#1c2422'; g.fillRect(58, 9, 66, 7);        // 顶灯的倒影
    if (fig) figure(g, 96 + x * 86 - 34 * s, 256 + 46 * s, s * 1.12, true);   // 身后那个：先画，站得比你远
    figure(g, 96 + x * 86, 256, s, false);
    g.fillStyle = 'rgba(0,0,0,0.2)';
    for (var k = 0; k < 6; k++) g.fillRect((k * 53 + 17) % w, (k * 97 + 31) % h, 28, 3);
    m.tex.needsUpdate = true;
  }
  function updateMirror(dt) {
    var inWC = P.x > -1.85 && P.z < -7.4;
    var m = W.mirror;
    if (!inWC) { if (!m.drawn) { m.drawn = true; drawMirror(0, 0.6, false); } return; }
    m.drawn = false;
    mirT -= dt; if (mirT > 0) return; mirT = 0.06;
    var tz = Math.max(-1.4, Math.min(1.4, (P.z + 8.9) / 0.36));
    var d = Math.max(0.3, 1.378 - P.x);
    var ts = Math.max(0.45, Math.min(1.6, 1.0 / d));
    m.lz = m.lz === undefined ? tz : m.lz + (tz - m.lz) * 0.32;
    m.ls = m.ls === undefined ? ts : m.ls + (ts - m.ls) * 0.28;
    drawMirror(m.lz, m.ls, G.mirrorFig > 0);
  }

  /* ================= 隐藏的恶意度（0~100）：不显示任何数字，只让环境替它说话 ================= */
  function dreadFloor() {
    if (G.floorHold && G.min < G.floorHold) return 0;        // 刚从猎杀里活下来：给一段真正的喘息时间
    return G.min >= 270 ? 50 : G.min >= 210 ? 35 : G.min >= 120 ? 15 : 0;
  }
  function addDread(v) { G.dread = clamp(G.dread + v, 0, 100); }
  function calm(v) { G.dread = Math.max(dreadFloor(), G.dread - v); }
  function panOf(x, z) {   // 声源相对玩家朝向的左右声像（正前方 0，右手边 +1）
    return clamp(-angDiff(Math.atan2(x - P.x, z - P.z), P.yaw + Math.PI) / (Math.PI / 2), -1, 1);
  }
  function rearPan() { return panOf(-5.5, -9); }   // 后仓方向
  function updateDread(dt) {
    if (G.over) return;
    var rate = 0;
    if (pending('radio')) rate += 0.55;                                         // 收音机自己响了，一直没关
    if (G.rearState !== 'locked' && G.min > 150) rate += 0.4;                   // 后门开着
    if (G.cust && G.cust.faceless && !G.cust.violated && G.cust.stage !== 'out') rate += 0.22;   // 无脸顾客一直站在柜台前
    if (G.fifth && !G.fifthCounted && inWarehouse(P.x, P.z)) {                  // 仓库里多出来的那一具离得很近
      var fp = G.fifth.h.group.position;
      if (Math.sqrt(Math.pow(fp.x - P.x, 2) + Math.pow(fp.z - P.z, 2)) < 5) rate += 0.6;
    }
    if (G.lightsOff && !G.blackout && G.min > 120) { G.darkT += dt; if (G.darkT > 20) rate += 0.25; } else G.darkT = 0;
    G.dread += rate * dt;
    var fl = dreadFloor();
    if (G.dread < fl) G.dread = Math.min(fl, G.dread + dt * 0.5);               // 夜越深，底线越高
    G.dread = clamp(G.dread, 0, 100);
    var s = G.dread >= 100 ? 4 : G.dread >= 70 ? 3 : G.dread >= 45 ? 2 : G.dread >= 20 ? 1 : 0;
    if (s !== G.dreadStage) { var prev = G.dreadStage; G.dreadStage = s; onStage(s, prev); }
    if (G.dread >= 100 && !G.hunt && !G.blackout && !G.invHunt && !CS.on) { startHunt(); return; }
    if (!rate && !G.hunt && !G.invHunt) G.dread = Math.max(fl, G.dread - dt * 0.1);
  }
  function onStage(s, prev) {
    A.setDread(s >= 3 ? 0 : s === 2 ? 0.7 : s === 1 ? 0.3 : 0);   // 次声压迫随阶段抬起；Stage 3 起全部切入死寂
    if (s === 2 && !G.dim) {            // 卖场里固定灭掉两盏顶灯，留下一片暗区
      var idx = [0, 1, 2, 3].sort(function () { return Math.random() - 0.5; });
      G.dim = {}; G.dim[idx[0]] = 1; G.dim[idx[1]] = 1;
      A.flicker();
    }
    if (s >= 3 && prev < 3) {           // Stage 3：死寂 + 清晰稳定的心跳 + 从后仓方向逼近的重脚步与砸门声
      A.drone(5);
      sub('（……所有声音都停了。）', true, 3200);
      G.omenT = 2.5;
      A.heavySteps(5, 0.9, rearPan());
      schedule(3.4, function () { A.slam(0.85, rearPan()); });
    }
  }
  /* 前兆：它不会直接杀你，只会先让你看见一些"不对劲"的小事 */
  function omen(k) {
    if (G.hunt || G.over) return;
    if (k === 0) { if (W.fridgeDoors[0]) { W.fridgeDoors[0].open = true; A.thump(); } }
    else if (k === 1) { if (!G.microOn) { G.microState = 2; G.microT = 3; A.micro(3); } }
    else if (k === 2) { W.swayStrips(3.2); A.rattle(); }
    else if (k === 3) { var pw = pick(W.eyeSpots); A.tap(4, clamp((pw[0] - P.x) / 8, -1, 1)); G.shake = 0.2; }
    else if (k === 4) { W.receipt.visible = true; G.receiptPrint = true; A.paper(); A.beep(); }
  }
  function updateStageFx(dt) {
    var st = G.dreadStage;
    // Stage 1：压缩机每隔一阵停 2.5 秒——然后你才反应过来，刚才安静得不对劲
    if (st >= 1 && !G.blackout && !G.hunt) {
      G.compT -= dt;
      if (G.compT <= 0) {
        G.compStop = !G.compStop;
        G.compT = G.compStop ? 2.5 : (st >= 2 ? 9 + Math.random() * 10 : 16 + Math.random() * 18);
        if (G.compStop) { A.setCompressor(false); } else { A.setCompressor(true); A.thump(); }
      }
    }
    // Stage 2：耳后的呼吸与拖行声、电子钟错闪、霓虹频闪
    if (st >= 2) {
      G.breathT -= dt;
      if (G.breathT <= 0) {
        G.breathT = 9 + Math.random() * 16;
        if (!G.hunt && !G.over) { A.breath(0.8); schedule(2.6, function () { A.drag(2.4); }); }
      }
      G.clockT -= dt;
      if (G.clockT <= 0) {
        G.clockT = 7 + Math.random() * 13;
        G.clockGlitchT = 1.2;
        G.clockGlitchS = pick(['03:33', '别回头', '快 藏', '快跑', '0-1:0-2']);
      }
      if (G.clockGlitchT > 0) { G.clockGlitchT -= dt; if (G.clockGlitchT <= 0) { $('clock').textContent = clockStr(); W.drawClock(clockStr()); } }
      G.neonT -= dt; if (G.neonT <= 0) { G.neonT = 1.5 + Math.random() * 6; W.neonMat.opacity = 0.1; }
      G.stripT = (G.stripT || 9) - dt;                                   // 仓库 PVC 软门帘无风猛晃
      if (G.stripT <= 0) { G.stripT = 13 + Math.random() * 17; if (!G.hunt && !G.over) { W.swayStrips(1.7); A.rattle(); } }
    }
    // Stage 3：前兆事件越攒越密
    if (st >= 3 && !G.hunt) {
      G.omenT -= dt;
      if (G.omenT <= 0) { G.omenT = 16 + Math.random() * 22 - (G.dread - 70) * 0.3; omen((Math.random() * 5) | 0); }
    }
  }

  /* ---------- 招财猫：恶意度的"前台" ---------- */
  var catT = 0, catStuck = -3, catPause = 0, catWasLooked = false;
  function updateCat(dt) {
    var c = W.cat; if (!c) return;
    var st = G.dreadStage;
    if (st === 0) { catT += dt * 3.2; c.paw.rotation.x = Math.sin(catT) * 0.55; }
    else if (st === 1) {   // 摆爪变慢，偶尔卡住半秒
      catStuck -= dt;
      if (catStuck < -4 - Math.random() * 5) catStuck = 0.5;
      if (catStuck <= 0) { catT += dt * 1.5; c.paw.rotation.x = Math.sin(catT) * 0.5; }
    } else {               // 爪子僵住，头慢慢转过来盯着你；你回头看它，它会顿半拍
      c.paw.rotation.x += (0 - c.paw.rotation.x) * Math.min(1, dt * 3);
      var cp = c.group.position;
      var looked = isLookingAt(cp.x, cp.y + 0.2, cp.z, 0.45) && Math.sqrt(Math.pow(cp.x - P.x, 2) + Math.pow(cp.z - P.z, 2)) < 9;
      if (looked && !catWasLooked) catPause = 0.5;
      catWasLooked = looked;
      if (catPause > 0) { catPause -= dt; return; }
      var want = clamp(angDiff(Math.atan2(P.x - cp.x, P.z - cp.z), c.group.rotation.y), -1.6, 1.6);
      c.head.rotation.y += (want - c.head.rotation.y) * Math.min(1, dt * 0.55);
    }
  }

  /* ---------- 心跳：只有一个出口，按"此刻最该害怕的东西"统一调度 ---------- */
  function updateHeart() {
    var lv = 0;
    if (G.hunt && !G.hunt.exec) {
      var hp = G.hunt.h.group.position, d = Math.sqrt(Math.pow(hp.x - P.x, 2) + Math.pow(hp.z - P.z, 2));
      lv = clamp(1.1 - d / 13, 0.3, 1);
      if (G.hunt.state === 'search' && G.hunt.wait > 0) lv = 1;
    } else if (G.it && G.it.mode === 'stalk' && G.invHunt) lv = Math.min(1, 0.25 + G.itPos * 0.15);
    else if (G.wander) {
      var wp = G.wander.h.group.position;
      lv = clamp((7 - Math.sqrt(Math.pow(wp.x - P.x, 2) + Math.pow(wp.z - P.z, 2))) / 5, 0.15, 1);
    } else if (G.dreadStage === 3) lv = 0.55 + 0.3 * clamp((G.dread - 70) / 30, 0, 1);
    A.setHeart(lv);
  }

  /* ================= 第四面墙：UI 也会骗人 ================= */
  var FAKES = [
    { key: 'lights', text: '把卖场的灯关掉' },
    { key: 'mirror', text: '去卫生间看看镜子' },
    { key: 'rear', text: '把后门打开透透气' },
    { key: 'radio', text: '把收音机打开' },
    { key: 'vend', text: '去售货机买一罐饮料' }
  ];
  function fakePending(key) { for (var i = 0; i < tasks.length; i++) if (tasks[i].fake && tasks[i].key === key && !tasks[i].dead) return true; return false; }
  function anyFake() { for (var i = 0; i < tasks.length; i++) if (tasks[i].fake) return true; return false; }
  function addFake(key) {
    var f = key ? FAKES.filter(function (x) { return x.key === key; })[0] : pick(FAKES);
    if (!f || fakePending(f.key) || anyFake()) return false;
    tasks.push({ id: 'fake', text: f.text, done: false, warn: false, fake: true, key: f.key, born: G.t, dead: 0 });
    renderTasks(); return true;
  }
  /* 你照着那条伪造的待办做了：它就回你一句"你真听话" */
  function fakeHit(key) {
    for (var i = 0; i < tasks.length; i++) {
      if (tasks[i].fake && tasks[i].key === key && !tasks[i].dead) {
        tasks.splice(i, 1); renderTasks();
        addDread(25); A.whisper(2); glitch(0.5); G.fakeDone++;
        sub('你真听话。', true, 3000);
        return true;
      }
    }
    return false;
  }
  function updateFakes(dt) {
    G.fakeT -= dt;
    if (G.fakeT <= 0) {
      G.fakeT = 40 + Math.random() * 35;
      if ((G.dread >= 50 || G.min >= 180) && !G.hunt && !G.hide && !G.cust) addFake();
    }
    for (var i = tasks.length - 1; i >= 0; i--) {
      var t = tasks[i];
      if (!t.fake) continue;
      if (t.dead) { if (G.t - t.dead > 1.6) { tasks.splice(i, 1); renderTasks(); } }
      else if (G.t - t.born > 25) { t.dead = G.t; renderTasks(); }     // 25 秒没人理：自己变成红字划掉
    }
  }
  /* 店长"刚好"看见了你做的事 */
  function peekMsg(key, text) {
    if (G.min < 150 || G.flags['pk' + key]) return;
    G.flags['pk' + key] = 1;
    schedule(4 + Math.random() * 3, function () { if (!G.over) phone('店长', text); });
  }
  /* 03:20 以后打开守则：第 8、9 条不是一下子出现，而是一个字一个字渗出来 */
  function seepRules() {
    if (G.rulesSeep || !G.rulesChanged) return;
    G.rulesSeep = true;
    var ol = $('rules').getElementsByTagName('ol')[0];
    var lines = ['不要相信店长。', '它会学着你的样子。'];
    var lis = lines.map(function (t) { var li = document.createElement('li'); li.className = 'red seep'; ol.appendChild(li); return li; });
    var li = 0, n = 0;
    var iv = setInterval(function () {
      if (li >= lis.length) { clearInterval(iv); return; }
      n++;
      lis[li].textContent = lines[li].slice(0, n);
      if (n >= lines[li].length) { li++; n = 0; }
    }, 90);
    A.whisper(2.6);
  }
  function closePanels(quiet) {
    var closed = false;
    if (G.receiptOpen) { closeReceipt(); closed = true; }
    if (G.noteOpen) { closeNote(); closed = true; }
    if (G.cctvOpen) { closeCCTV(quiet); closed = true; }
    if (G.phoneOpen) { togglePhone(false); closed = true; }
    if (G.rulesOpen) { toggleRules(false); closed = true; }
    return closed;
  }
  /* 拖到 60%：地上的污渍里映出一双苍白的脚印——就站在你站的位置 */
  function spillFootprints() {
    if (!G.spill) return;
    var g = new THREE.Group();
    [[-0.13, 0.4], [0.13, 0.78]].forEach(function (o) {
      var m = new THREE.Mesh(new THREE.CircleGeometry(0.075, 10),
        new THREE.MeshBasicMaterial({ color: 0xd8d2c8, transparent: true, opacity: 0, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; m.scale.set(0.75, 1.9, 1);
      m.position.set(P.x + Math.cos(P.yaw) * o[0], 0.017, P.z - Math.sin(P.yaw) * o[0] + o[1] - 0.5);
      g.add(m);
    });
    scene.add(g);
    A.whisper(1.2);
    var t0 = G.t;
    var iv = setInterval(function () {
      var k = (G.t - t0) / 1.6;
      if (k >= 1 || !g.parent) { clearInterval(iv); scene.remove(g); return; }
      g.children.forEach(function (m) { m.material.opacity = k < 0.25 ? k * 2 : 0.5 * (1 - (k - 0.25) / 0.75); });
    }, 40);
  }

  /* ================= 躲藏：储物柜 / 卫生间隔间 ================= */
  function hideIn(kind, idx) {
    if (G.hide || G.carrying) return;
    var H = G.hunt, saw = false;
    if (H && !H.exec) {
      var hp = H.h.group.position, d = Math.sqrt(Math.pow(hp.x - P.x, 2) + Math.pow(hp.z - P.z, 2));
      saw = G.flashOn || (H.state === 'chase' && d < 14 && clearWalk(hp.x, hp.z, P.x, P.z, 0.04));
    }
    G.hide = { kind: kind, idx: idx || 0, fx: 0, fz: 0 };
    if (kind === 'locker') {
      G.hide.fx = -2.95; G.hide.fz = idx ? -11.45 : -10.85;
      W.lockers[idx].pivot.visible = false;           // 从里面看：门是关着的，只留一道缝
      $('slit').className = 'layer locker';
      P.x = -2.3; P.z = idx ? -11.45 : -10.85;
      sub('（躲进柜子里。透过门缝往外看……）', false, 2800);
    } else {
      G.hide.fx = 0.7; G.hide.fz = -9.85;
      W.stallDoor.open = false; G.stallLocked = true; G.stallUnlock = 1e9;
      $('slit').className = 'layer stall';
      P.x = 0.85; P.z = -10.95;
      sub('（从里面把门闩上了。）', false, 2600);
    }
    $('slit').style.display = 'block';
    A.thump(); A.click();
    if (H) { H.sawHide = saw; if (saw) sub('（它看见你躲进去了。）', true, 2200); }
  }
  function leaveHide() {
    var h = G.hide; if (!h) return;
    G.hide = null; $('slit').style.display = 'none';
    if (h.kind === 'locker') { W.lockers[h.idx].pivot.visible = true; P.x = h.fx; P.z = h.fz; A.thump(); }
    else { G.stallLocked = false; W.stallDoor.open = true; P.x = 0.75; P.z = -9.85; A.door(); }
    if (G.hunt) G.hunt.sawHide = false;
  }

  /* ================= 红灯猎杀（THE HUNT） ================= */
  /* 货架挡着它，墙也挡着它：寻路用的路点图（节点都落在通道中心） */
  var WP = {
    sDoor: [-5.5, -5.0], sBack: [-3.0, -4.7], sN0: [0, -4.7], sN1: [3, -4.7], sN2: [6.2, -4.7],
    a0n: [0, -2.5], a0s: [0, 1.4], a1n: [3, -2.5], a1s: [3, 1.4], a2n: [6.2, -2.5], a2s: [6.2, 1.4],
    stf: [-3.0, 1.4], reg: [-4.0, 1.9], stf2: [-5.5, -2.0],
    f0: [-4.2, 4.7], f1: [-1.6, 4.7], f2: [0, 4.7], f3: [3, 4.7], f4: [6.2, 4.7],
    v1: [-5.5, -6.7], v2: [-4.6, -8.6], v3: [-3.0, -8.95], v4: [-5.0, -11.0], v5: [-7.2, -7.5], vl: [-3.0, -10.4],
    w1: [-1.2, -8.95], w2: [0.1, -8.95],
    h0: [-8.9, -7.5], h1: [-10.5, -7.5], e0: [-9.85, -9.6], e1: [-9.85, -11.1], e2: [-9.85, -14.5], e3: [-9.85, -17.9], e4: [-9.85, -20.6],
    m1: [-16.5, -11.1], m2: [-16.5, -14.5], m3: [-16.5, -17.9],
    x1: [-23.1, -11.1], x2: [-23.1, -14.5], x3: [-23.1, -17.9],
    d1: [-16.5, -21.7], d2: [-22.6, -21.9], d3: [-11.5, -21.7]
  };
  var WE = [
    ['sDoor', 'sBack'], ['sBack', 'sN0'], ['sN0', 'sN1'], ['sN1', 'sN2'],
    ['sN0', 'a0n'], ['a0n', 'a0s'], ['sN1', 'a1n'], ['a1n', 'a1s'], ['sN2', 'a2n'], ['a2n', 'a2s'],
    ['a0s', 'a1s'], ['a1s', 'a2s'], ['a0s', 'stf'], ['a0s', 'f2'], ['a1s', 'f3'], ['a2s', 'f4'],
    ['stf', 'reg'], ['reg', 'stf2'], ['stf2', 'sDoor'],
    ['f0', 'f1'], ['f1', 'f2'], ['f2', 'f3'], ['f3', 'f4'],
    ['sDoor', 'v1'], ['v1', 'v2'], ['v2', 'v3'], ['v2', 'v4'], ['v1', 'v5'], ['v3', 'w1'], ['w1', 'w2'],
    ['v3', 'vl'], ['v4', 'vl'], ['v5', 'h0'], ['h0', 'h1'], ['h1', 'e0'],
    ['e0', 'e1'], ['e1', 'e2'], ['e2', 'e3'], ['e3', 'e4'],
    ['e1', 'm1'], ['m1', 'x1'], ['e2', 'm2'], ['m2', 'x2'], ['e3', 'm3'], ['m3', 'x3'],
    ['x1', 'x2'], ['x2', 'x3'], ['x3', 'd2'], ['d2', 'd1'], ['d1', 'd3'], ['d3', 'e4']
  ];
  var WN = Object.keys(WP), WIDX = {}, WADJ = [];
  WN.forEach(function (k, i) { WIDX[k] = i; WADJ.push([]); });
  WE.forEach(function (e) { var a = WIDX[e[0]], b = WIDX[e[1]]; WADJ[a].push(b); WADJ[b].push(a); });
  /* 它不被假人挡路（假人在它眼里不是障碍），但会自己推开门 */
  function hitH(x, z, r, doorsOpen) {
    var i, c;
    for (i = 0; i < W.colliders.length; i++) {
      c = W.colliders[i];
      if (MANN_COLS.indexOf(c) >= 0) continue;      // 假人在它眼里不是障碍
      if (c === W.backDoor.col && (doorsOpen || W.backDoor.open)) continue;
      if (c === W.wcDoor.col && (doorsOpen || W.wcDoor.open)) continue;
      if (c === W.backDoor.openCol && !W.backDoor.open) continue;
      if (x + r > c[0] && x - r < c[2] && z + r > c[1] && z - r < c[3]) return true;
    }
    return false;
  }
  function clearWalk(x0, z0, x1, z1, r, doorsOpen) {
    var dx = x1 - x0, dz = z1 - z0, len = Math.sqrt(dx * dx + dz * dz), n = Math.max(1, Math.ceil(len / 0.2));
    for (var i = 0; i <= n; i++) { var t = i / n; if (hitH(x0 + dx * t, z0 + dz * t, r, doorsOpen)) return false; }
    return true;
  }
  var GRAPH_BAD = [];
  WE.forEach(function (e) { var a = WP[e[0]], b = WP[e[1]]; if (!clearWalk(a[0], a[1], b[0], b[1], 0.3, true)) GRAPH_BAD.push(e.join('-')); });
  function nearestNode(x, z) {
    var best = 0, bd = 1e9;
    for (var i = 0; i < WN.length; i++) {
      var p = WP[WN[i]], d = Math.pow(p[0] - x, 2) + Math.pow(p[1] - z, 2);
      if (d < bd && clearWalk(x, z, p[0], p[1], 0.26)) { bd = d; best = i; }
    }
    if (bd < 1e9) return best;
    for (i = 0; i < WN.length; i++) { p = WP[WN[i]]; d = Math.pow(p[0] - x, 2) + Math.pow(p[1] - z, 2); if (d < bd) { bd = d; best = i; } }
    return best;
  }
  function findPath(from, to) {
    var prev = [], i, q = [from];
    for (i = 0; i < WN.length; i++) prev.push(-1);
    prev[from] = from;
    while (q.length) {
      var c = q.shift(); if (c === to) break;
      for (var k = 0; k < WADJ[c].length; k++) { var nb = WADJ[c][k]; if (prev[nb] < 0) { prev[nb] = c; q.push(nb); } }
    }
    var path = [], n = to;
    if (prev[n] < 0) return [to];
    while (n !== from) { path.unshift(n); n = prev[n]; }
    return path;
  }
  function startHunt() {
    if (G.hunt || G.over || CS.on) return false;
    var h = NS.makeHuman({ tall: 2.15, scale: 1.22, skin: 0x9c9a94, cloth: 0x17181a, noFace: true, eyeColor: 0xff1a12 });
    var sx = -16.5, sz = -14.5;
    if (inWorld(P.x, P.z) && !inWarehouse(P.x, P.z)) { sx = -9.85; sz = -14.5; }     // 玩家在卖场：从仓库门口进来
    else if (inWarehouse(P.x, P.z)) {                                               // 玩家在仓库：从离他最远的角落出发
      var cands = [[-16.5, -14.5], [-9.85, -20.6], [-23.1, -17.9], [-16.5, -21.7], [-23.1, -11.1]], far = -1;
      cands.forEach(function (c) { var d = Math.pow(c[0] - P.x, 2) + Math.pow(c[1] - P.z, 2); if (d > far) { far = d; sx = c[0]; sz = c[1]; } });
    }
    h.group.position.set(sx, 0, sz); scene.add(h.group);
    if (h.mouth) { h.mouth.scale.set(0.5, 0.12, 1); h.mouth.visible = true; }
    G.hunt = {
      h: h, state: 'patrol', path: [], cur: nearestNode(sx, sz), wait: 0, repath: 0, lost: 0,
      sawHide: false, exec: null, dur: 28 + Math.random() * 7, t: 0, step: 0, near: 0, cx: sx, cz: sz
    };
    removeWander(); G.wanderNext = 1e9;
    closePanels(true);
    if (G.hide) leaveHide();
    G.blackout = true; G.lightsOff = false; G.doorOpen = false; G.gateNag = true;
    W.wcDoor.open = true;
    A.setCompressor(false); A.radioOff(); A.drone(9); A.setDread(0); A.breath(1.2); A.staticBurst(0.5);
    flicker(1.6); G.shake = 0.8; glitch(0.9);
    flash('rgba(120,0,0,0.55)', 700);
    sub('（……跳闸了。）', true, 2600);
    schedule(2.2, function () { if (G.hunt) { A.slam(1, rearPan()); sub('（仓库那边有脚步声——很重，很快。）', true, 3000); } });
    refreshKeys();
    return true;
  }
  function endHunt() {
    var H = G.hunt; if (!H || H.exec) return;
    scene.remove(H.h.group); G.hunt = null;
    G.blackout = false; G.dread = 25; G.dreadStage = 1;     // 活下来：恶意度回落到 25（Stage 1），并暂停"夜越深底线越高"
    G.floorHold = G.min + 45; G.compStop = false; G.compT = 12;
    G.wanderNext = G.min + 20;
    A.setCompressor(true); A.drone(6); A.setDread(0.3);
    flicker(0.8);
    sub('（灯又亮了。仓库方向的东西不见了。）', false, 3600);
    schedule(4, function () { if (!G.over && !G.hunt) phone('店长', '刚才跳闸了，你人没事吧？'); });
    refreshKeys();
  }
  function planTo(H, tx, tz) { H.cur = nearestNode(tx, tz); H.path = findPath(nearestNode(H.h.group.position.x, H.h.group.position.z), H.cur); }
  function pickPatrol(H, away) {
    // 开着灯 / 在跑：它会被光和脚步声引过去；就算你什么都不做，它也会慢慢朝你这边摸
    if (!away && !G.hide && Math.random() < ((G.flashOn || G.running) ? 0.6 : 0.22)) { planTo(H, P.x, P.z); return; }
    for (var tries = 0; tries < 8; tries++) {
      var n = (Math.random() * WN.length) | 0, p = WP[WN[n]];
      if (away && Math.sqrt(Math.pow(p[0] - P.x, 2) + Math.pow(p[1] - P.z, 2)) < 6) continue;
      H.cur = n; H.path = findPath(nearestNode(H.h.group.position.x, H.h.group.position.z), n); return;
    }
    H.cur = 0; H.path = findPath(nearestNode(H.h.group.position.x, H.h.group.position.z), 0);
  }
  function openDoorsNear(H) {
    var p = H.h.group.position;
    if (!W.backDoor.open && Math.sqrt(Math.pow(p[0] + 5.5, 2) + Math.pow(p[1] + 6.1, 2)) < 1.6) { W.backDoor.open = true; A.door(); }
    if (!W.wcDoor.open && Math.sqrt(Math.pow(p[0] + 1.9, 2) + Math.pow(p[1] + 8.95, 2)) < 1.6) { W.wcDoor.open = true; A.door(); }
  }
  function moveAlong(H, speed, dt) {
    var pos = H.h.group.position, t = H.path.length ? WP[WN[H.path[0]]] : WP[WN[H.cur]];
    var dx = t[0] - pos.x, dz = t[1] - pos.z, d = Math.sqrt(dx * dx + dz * dz);
    if (d < 0.25) { if (H.path.length) { H.path.shift(); if (!H.path.length) return true; } else return true; }
    var st = Math.min(d, speed * dt);
    pos.x += dx / (d || 1) * st; pos.z += dz / (d || 1) * st;
    var ty = Math.atan2(dx, dz), df = angDiff(ty, H.h.group.rotation.y);
    H.h.group.rotation.y += df * Math.min(1, dt * 8);
    H.step += st;
    if (H.step > 1.1) { H.step = 0; A.hunterStep(clamp(1.1 - Math.sqrt(Math.pow(pos.x - P.x, 2) + Math.pow(pos.z - P.z, 2)) / 15, 0.12, 0.9), panOf(pos.x, pos.z)); if (Math.sqrt(Math.pow(pos.x - P.x, 2) + Math.pow(pos.z - P.z, 2)) < 7) G.shake = Math.max(G.shake, 0.14); }
    return false;
  }
  function updateHunt(dt) {
    var H = G.hunt; if (!H) return;
    if (H.exec) { updateExec(H, dt); return; }
    H.t += dt;
    var pos = H.h.group.position, d = Math.sqrt(Math.pow(pos.x - P.x, 2) + Math.pow(pos.z - P.z, 2));
    // 靠近门时自己把门推开
    openDoorsNear(H);
    // 感知：手电开着 → 16 米；关着 → 5 米；玩家在跑 → 9 米；被直视 1.5 米
    var hear = G.running ? 9 : (G.flashOn ? 16 : 5);
    var sees = d < hear && !G.hide && clearWalk(pos.x, pos.z, P.x, P.z, 0.04);
    if (sees && G.hide) H.sawHide = true;
    if (sees) { H.lost = 0; if (H.state !== 'chase') { H.state = 'chase'; H.repath = 0; A.scream(); glitch(0.6); sub('（它看见你了。）', true, 1800); } }
    else H.lost += dt;
    // 被抓
    if (!G.hide && d < 1.05 && clearWalk(pos.x, pos.z, P.x, P.z, 0.04)) { execute(); return; }
    if (G.hide) {
      if (H.sawHide && H.state !== 'drag') {
        var hx = G.hide.kind === 'locker' ? G.hide.fx : G.hide.fx, hz = G.hide.kind === 'locker' ? G.hide.fz : G.hide.fz;
        H.state = 'drag'; H.dragTo = G.hide.kind === 'locker' ? 'vl' : 'w2'; H.path = []; H.cur = WIDX[H.dragTo];
        A.slam(0.9, clamp((hx - P.x) / 6, -1, 1)); G.shake = 0.5;
      }
      if (H.state === 'drag') {
        var tp = WP[H.dragTo];
        if (H.path.length === 0) H.path = [H.cur];
        if (moveAlong(H, 3.35, dt)) {
          if (!H.dragWait) { H.dragWait = 1.2; A.slam(0.8, 0); }
          H.dragWait -= dt;
          if (H.dragWait <= 0) { H.dragWait = 0; execute(); return; }
        }
        H.dur = Math.max(H.dur, H.t + 4);
        return;
      }
    }
    if (H.state === 'chase') {
      H.repath -= dt;
      if (H.repath <= 0) {
        H.repath = 0.35;
        if (G.hide) { if (!H.path.length) { var s = G.hide.kind === 'locker' ? 'vl' : 'w2'; H.cur = WIDX[s]; H.path = findPath(nearestNode(pos.x, pos.z), H.cur); } }
        else if (sees || d < 2.2) {
          if (clearWalk(pos.x, pos.z, P.x, P.z, 0.3)) { H.path = []; H.cur = nearestNode(pos.x, pos.z); }
          else planTo(H, P.x, P.z);
        } else planTo(H, P.x, P.z);
      }
      if (H.path.length) moveAlong(H, 3.35, dt);
      else if (!G.hide && d > 0.8) {          // 同一段路上：直接贴上来
        var ux = (P.x - pos.x) / (d || 1), uz = (P.z - pos.z) / (d || 1);
        var nx = pos.x + ux * 3.35 * dt, nz = pos.z + uz * 3.35 * dt;
        if (!hitH(nx, nz, 0.3)) {
          pos.x = nx; pos.z = nz;
          H.h.group.rotation.y += angDiff(Math.atan2(ux, uz), H.h.group.rotation.y) * Math.min(1, dt * 9);
          H.step += 3.35 * dt; if (H.step > 1.1) { H.step = 0; A.hunterStep(clamp(1.1 - d / 15, 0.12, 0.9), panOf(pos.x, pos.z)); }
        } else { planTo(H, P.x, P.z); if (!H.path.length) H.path = [H.cur]; }
      }
      if (!sees && H.lost > 5) { H.state = 'search'; H.wait = 0; H.path = []; }
    } else if (H.state === 'search') {
      // 跟丢了：去"它觉得你可能躲着"的地方（储物柜前 / 隔间门外）转一圈
      if (H.wait > 0) {
        H.wait -= dt; H.h.head.rotation.y = Math.sin(G.t * 2.4) * 0.9;
        if (H.wait <= 0) { H.h.head.rotation.y = 0; H.state = 'patrol'; pickPatrol(H, false); }
      } else {
        if (!H.path.length) {
          var where = Math.random() < 0.6 ? (Math.random() < 0.5 ? 'vl' : 'w2') : WN[(Math.random() * WN.length) | 0];
          H.cur = WIDX[where]; H.path = findPath(nearestNode(pos.x, pos.z), H.cur);
        }
        if (moveAlong(H, 2.5, dt)) {
          H.wait = 2 + Math.random();
          // 你就躲在它面前那道门后面：贴门呼吸声，心跳拉满
          if (G.hide && (H.cur === WIDX.vl || H.cur === WIDX.w2)) { A.breath(1.6, panOf(pos.x, pos.z)); G.shake = Math.max(G.shake, 0.1); }
        }
      }
    } else {
      if (moveAlong(H, 2.1, dt)) { if (Math.random() < 0.35) H.wait = 0.8 + Math.random() * 1.4; else pickPatrol(H, false); }
      if (H.wait > 0) { H.wait -= dt; H.h.head.rotation.y = Math.sin(G.t * 1.7) * 0.7; if (H.wait <= 0) H.h.head.rotation.y = 0; }
    }
    if (H.t > H.dur && !sees) endHunt();
  }
  function execute() {
    var H = G.hunt; if (!H || H.exec) return;
    H.exec = { t: 0, fx: false };
    if (G.hide) {
      if (G.hide.kind === 'locker') W.lockers[G.hide.idx].pivot.visible = true;
      $('slit').style.display = 'none'; G.hide = null;
    }
    closePanels(true);
    A.scream(); G.shake = 1.6; glitch(1.2);
    flash('rgba(120,0,0,0.5)', 300);
    $('prompt').style.opacity = 0;
  }
  function updateExec(H, dt) {
    var e = H.exec, pos = H.h.group.position;
    e.t += dt;
    var fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw);
    var tx = P.x + fx * 0.5, tz = P.z + fz * 0.5;
    pos.x += (tx - pos.x) * Math.min(1, dt * 9); pos.z += (tz - pos.z) * Math.min(1, dt * 9);
    H.h.group.rotation.y = Math.atan2(P.x - pos.x, P.z - pos.z);
    H.h.head.rotation.z = Math.sin(e.t * 38) * 0.28;
    if (H.h.mouth) { H.h.mouth.scale.y = 1 + e.t * 16; H.h.mouth.scale.x = 1 + e.t * 3; }
    // 镜头被拧过去，直直对着它的脸
    var dx = pos.x - P.x, dz = pos.z - P.z, dd = Math.sqrt(dx * dx + dz * dz) || 1;
    P.yaw += angDiff(Math.atan2(-dx, -dz), P.yaw) * Math.min(1, dt * 14);
    var wp = Math.atan2((H.h.headY || 2.1) - EYE, dd);
    P.pitch += (clamp(wp, -0.6, 0.9) - P.pitch) * Math.min(1, dt * 14);
    G.shake = Math.max(G.shake, 0.45);
    if (e.t > 0.55 && !e.fx) { e.fx = true; A.staticBurst(0.9); flash('rgba(150,0,0,0.8)', 900); $('static').style.opacity = 0.8; }
    if (e.t > 1.4) die();
  }
  function cpClock(min) { var h = Math.floor(min / 60), m = Math.floor(min % 60); return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m; }
  function die() {
    G.over = true;
    A.setHeart(0); A.setPant(0); A.setAmbLevel(0.0001);
    if (document.exitPointerLock) document.exitPointerLock();
    $('hud').style.opacity = 0;
    $('dead-time').textContent = clockStr() + '　·　' + (G.cp ? '从 ' + cpClock(G.cp.min) + ' 的存档点重新开始' : '重新开始这一段夜班');
    $('dead').style.display = 'flex';
  }

  /* ================= 检查点：每个整点存一次，被抓后从最近一次重来 ================= */
  function snapshot() {
    return {
      v: 2, t: G.t, min: G.min, si: G.si, notice: G.notice, violations: G.violations.slice(),
      routineDone: G.routineDone, notesRead: G.notesRead, noteIdx: G.noteIdx, flags: JSON.parse(JSON.stringify(G.flags)),
      rearState: G.rearState, carrying: G.carrying, hasMop: G.hasMop, lightsOff: G.lightsOff,
      restLight: G.restLight, doorOpen: G.doorOpen, flashOn: G.flashOn, rulesChanged: G.rulesChanged,
      cctvRed: G.cctvRed, cctvHaunt: G.cctvHaunt, cctvLate: G.cctvLate, fifthCounted: !!G.fifthCounted,
      countStarted: G.countStarted, counted: counted, cold: G.cold, gate: G.gate,
      whDead: JSON.parse(JSON.stringify(G.whDead)), slipRead: !!G.slipRead, chatN: G.chatN || 0, fakeDone: G.fakeDone,
      tasks: tasks.filter(function (t) { return !t.fake; }).map(function (t) { return { id: t.id, text: t.text, done: t.done, warn: t.warn }; }),
      msgs: msgs.map(function (m) { return { from: m.from, text: m.text, time: m.time, sys: m.sys, unknown: m.unknown }; }),
      P: { x: P.x, z: P.z, yaw: P.yaw, pitch: P.pitch },
      W: { backDoor: W.backDoor.open, wcDoor: W.wcDoor.open, stallDoor: W.stallDoor.open,
        receipt: W.receipt.visible, note: W.note.visible, foot: W.footprints.visible, hand: W.handprints.visible,
        spill: !!G.spill, radio: A.radioPlaying() },
      mann: MANN.filter(function (m) { return !m.fifth; }).map(function (m) { return { x: m.h.group.position.x, z: m.h.group.position.z, counted: m.counted }; })
    };
  }
  function takeCheckpoint() {
    if (G.over || G.hunt || G.hide || G.cust || G.it || G.rain || G.outside || G.wander || G.blackout || G.invHunt || CS.on) return false;
    G.cp = snapshot();
    G.cpNext = (Math.floor(G.min / 60) + 1) * 60;
    return true;
  }
  function applyCheckpoint(c) {
    G.t = c.t; G.min = c.min; G.si = c.si; G.notice = c.notice; G.violations = c.violations.slice();
    G.routineDone = c.routineDone; G.notesRead = c.notesRead; G.noteIdx = c.noteIdx; G.flags = JSON.parse(JSON.stringify(c.flags));
    G.rearState = c.rearState; G.carrying = c.carrying; G.hasMop = c.hasMop; G.lightsOff = c.lightsOff;
    G.restLight = c.restLight; G.doorOpen = c.doorOpen; G.flashOn = c.flashOn; G.rulesChanged = c.rulesChanged;
    G.cctvRed = c.cctvRed; G.cctvHaunt = c.cctvHaunt; G.cctvLate = c.cctvLate; G.fifthCounted = c.fifthCounted;
    G.countStarted = c.countStarted; counted = c.counted; G.cold = c.cold; G.gate = c.gate;
    G.whDead = JSON.parse(JSON.stringify(c.whDead)); G.slipRead = c.slipRead; G.chatN = c.chatN; G.fakeDone = c.fakeDone;
    tasks.length = 0; c.tasks.forEach(function (t) { tasks.push(t); });
    msgs.length = 0; c.msgs.forEach(function (m) { msgs.push(m); });
    P.x = c.P.x; P.z = c.P.z; P.yaw = c.P.yaw; P.pitch = c.P.pitch;
    W.backDoor.open = c.W.backDoor; W.wcDoor.open = c.W.wcDoor; W.stallDoor.open = c.W.stallDoor;
    W.receipt.visible = c.W.receipt; W.note.visible = c.W.note; if (c.W.note) W.placeNote(G.noteIdx);
    W.footprints.visible = c.W.foot; W.handprints.visible = c.W.hand;
    if (c.W.spill && !G.spill) spawnSpill();
    W.rearDoor.led.color.setHex(c.rearState === 'locked' ? 0x35d07f : 0xff3b30);
    W.rearDoor.pivot.rotation.y = c.rearState === 'ajar' ? -1.15 : 0;
    W.lever.position.y = c.lightsOff ? 1.46 : 1.6; W.switchLed.color.setHex(c.lightsOff ? 0xff3b30 : 0x35d07f);
    W.setRules(c.rulesChanged);
    carried.visible = G.carrying; mop.visible = G.hasMop;
    c.mann.forEach(function (s, i) { var m = MANN[i]; if (!m) return; moveMannequin(m, [s.x, s.z]); m.counted = s.counted; });
    if (c.W.radio) { A.radioOn(c.cold ? 'eerie' : 'mellow'); W.radioDial.color.setHex(0xff5533); }
    G.dread = Math.max(dreadFloor(), 45); G.dreadStage = 0;      // 重来时恶意度回落到 45，足够让你再紧张一次
    G.cp = c; G.cpNext = (Math.floor(G.min / 60) + 1) * 60;
    TIMERS.length = 0;
    $('clock').textContent = clockStr(); W.drawClock(clockStr());
    renderTasks(); drawRegIdle();
  }

  /* ================= 三道软节点：01:30 / 03:30 / 05:30 这一段的关键事务没做完，时间就卡在 :59 ================= */
  var GATES = [
    { at: 119.99, need: ['restock', 'spill', 'cctv'], nag: '先把手头的活干完：补货、拖地、巡监控。' },
    { at: 239.99, need: ['count', 'rear', 'radio'], nag: '仓库那四具假人清点了吗？后门的锁去看了吗？' },
    { at: 359.99, need: ['inv', 'breaker', 'receipt', 'closeRear'], nag: '盘完货才能下班。' }
  ];

  function update(dt) {
    G.t += dt;
    runTimers();
    // 时间：被软节点卡住时，分钟数停在 :59，电子钟一明一灭地闪
    var gate = GATES[G.gate], stuck = false;
    if (gate && G.min >= gate.at) {
      for (var gi = 0; gi < gate.need.length; gi++) if (pending(gate.need[gi])) { stuck = true; break; }
      if (!stuck) { G.gate++; G.stuckT = 0; G.gateNag = false; gate = GATES[G.gate]; }
      else {
        G.min = gate.at; G.stuckT += dt;
        if (G.stuckT > 6 && !G.gateNag) { G.gateNag = true; phone('店长', gate.nag); sub('（时间好像卡住了。）', true, 3200); A.flicker(); }
        G.clockFlick -= dt;
        if (G.clockFlick <= 0) {
          G.clockFlick = 0.5; G.clockGlitch = !G.clockGlitch;
          var cs = clockStr(); if (G.clockGlitch) cs = cs.slice(0, 4) + '-';
          $('clock').textContent = cs; W.drawClock(cs);
        }
      }
    }
    var prev = Math.floor(G.min);
    if (!stuck) {
      G.min += dt / SEC;
      if (gate && G.min > gate.at) G.min = gate.at;     // 不让时间一帧跨过节点、把 06:00 的事件放出去
    }
    if (Math.floor(G.min) !== prev) {
      $('clock').textContent = clockStr();
      W.drawClock(clockStr());
      if (!G.cust && !G.blackout) {
        // 收银机偶尔会自己显示一些不该有的字
        G.creepReg = Math.random() < 0.06 ? pick(['欢 迎 光 临', '请 留 下', '今 晚 只 有 你', '已 售 出：你']) : null;
        drawRegIdle();
      }
    }
    if (!G.keysFaded && G.t > 20) { G.keysFaded = true; refreshKeys(); }
    while (G.si < SCRIPT.length && SCRIPT[G.si][0] <= G.min) { SCRIPT[G.si][1](); G.si++; if (G.over) return; }
    checks();
    if (G.min >= G.cpNext) takeCheckpoint();
    updateDread(dt);
    updateStageFx(dt);
    updateFakes(dt);
    // 随机惊吓调度（一点半之前只留日常的声音）
    G.ambT -= dt; if (G.ambT <= 0) { G.ambT = 9 + Math.random() * 17; ambientEvent(); }
    if (G.min > 90) {
      G.flickNext -= dt; if (G.flickNext <= 0) { G.flickNext = 22 + Math.random() * 33; flicker(0.3 + Math.random() * 0.6); }
      G.eyesNext -= dt; if (G.eyesNext <= 0) { G.eyesNext = 30 + Math.random() * 45; spawnEyes(); }
      if (!G.wander && !G.hunt && G.min > G.wanderNext && G.min < 330) {
        spawnWander();
        if (G.wander) G.wanderNext = G.min + 14 + Math.random() * 22;
      }
    }
    updatePlayer(dt);
    updateCustomer(dt);
    updateRain(dt);
    updateIt(dt);
    updatePeek(dt);
    updateWander(dt);
    updateMannequins(dt);
    updateFifth(dt);
    updateEyes(dt);
    updateOutside(dt);
    updateDoors(dt);
    updateLights(dt);
    updateProps(dt);
    updateInteract(dt);
    updateCCTV(dt);
    updateCat(dt);
    updateHunt(dt);
    updateHeart();
  }

  function render() {
    var w = renderer.domElement.width, h = renderer.domElement.height;
    if (G.cctvOpen) {
      var hw = Math.floor(w / 2), hh = Math.floor(h / 2);
      renderer.setScissorTest(true);
      renderer.autoClear = false;
      renderer.setViewport(0, 0, w, h); renderer.setScissor(0, 0, w, h); renderer.clear();
      var heads = W.camHeads || [];                 // 探头自己的模型不能挡在镜头前
      for (var j = 0; j < heads.length; j++) heads[j].g.visible = false;
      for (var i = 0; i < 4; i++) {
        var x = (i % 2) * hw, y = i < 2 ? hh : 0;
        var c = W.cams[i];
        c.aspect = hw / hh; c.updateProjectionMatrix();
        renderer.setViewport(x, y, hw, hh); renderer.setScissor(x, y, hw, hh);
        renderer.render(scene, c);
      }
      for (j = 0; j < heads.length; j++) heads[j].g.visible = true;
      renderer.autoClear = true;
    } else {
      renderer.setScissorTest(false);
      renderer.setViewport(0, 0, w, h);
      renderer.render(scene, camera);
    }
  }

  var last = performance.now(), SPEED = 1;
  function loop(now) {
    requestAnimationFrame(loop);
    var raw = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now;
    if (jumpT > 0) { jumpT -= raw; if (jumpT <= 0) endJump(); }
    if (CS.on) updateCutscene(raw);
    else if (G.started && !G.paused && !G.over) update(raw * SPEED);
    render();
  }

  /* ================= 输入 ================= */
  var lockT = 0, lastMX = 0, lastMY = 0, dragMoved = 0;
  function lock() {
    try { var p = canvas.requestPointerLock && canvas.requestPointerLock(); if (p && p.catch) p.catch(function () { }); } catch (e) { }
  }
  function onKey(code) {
    if (CS.on) {
      if (code === 'KeyE' || code === 'Space' || code === 'Enter' || code === 'Escape') endCutscene();
      return;
    }
    if (!G.started || G.over) return;
    if (code === 'F11') {
      if (document.fullscreenElement) document.exitFullscreen();
      else { try { document.documentElement.requestFullscreen(); } catch (e) { } }
      return;
    }
    if (code === 'KeyM') { A.toggleMute(); return; }
    if (code === 'BracketLeft') { setSens(SET.sens - 0.1); return; }
    if (code === 'BracketRight') { setSens(SET.sens + 0.1); return; }
    if (code === 'Escape') { closePanels(false); return; }      // 先收起当前面板
    if (G.hide) { if (code === 'KeyF' || code === 'KeyE' || code === 'Space') leaveHide(); return; }
    if (G.receiptOpen) { if (code === 'KeyE' || code === 'KeyF' || code === 'Escape' || code === 'Space') closeReceipt(); return; }
    if (G.noteOpen) { if (code === 'KeyE' || code === 'KeyF' || code === 'Escape' || code === 'Space') { closeNote(); A.paper(); } return; }
    if (code === 'KeyH') { toggleRules(); return; }
    if (code === 'KeyQ') { togglePhone(); return; }
    if (code === 'KeyT') {
      G.flashOn = !G.flashOn; A.click();
      if (!G.flashOn) peekMsg('fl', '怎么把灯关了？我看不见你了。');
      return;
    }
    if (G.cctvOpen) { if (code === 'KeyE' || code === 'Escape') closeCCTV(); return; }
    if (G.phoneOpen || G.rulesOpen) return;
    if (code === 'KeyE') {
      var t = findTarget('E');
      if (t && !(t.hold && t.hold() > 0)) t.act();
    } else if (code === 'KeyF') {
      var t2 = findTarget('F');
      if (t2) t2.act();
    }
  }
  window.addEventListener('keydown', function (e) {
    if (e.code === 'Tab' || e.code === 'Space' || e.code.indexOf('Arrow') === 0) e.preventDefault();
    var first = !keys[e.code];
    keys[e.code] = true;
    if (first) onKey(e.code);
  });
  window.addEventListener('keyup', function (e) { keys[e.code] = false; });
  window.addEventListener('blur', function () { keys = {}; dragging = false; });
  window.addEventListener('contextmenu', function (e) { if (APP) e.preventDefault(); });
  document.addEventListener('mousemove', function (e) {
    if (!G.started || G.paused || G.over || CS.on) return;
    var locked = document.pointerLockElement === canvas;
    if (!locked && !dragging) return;
    if (G.cctvOpen || G.phoneOpen || G.rulesOpen || G.receiptOpen || G.noteOpen || G.hide) return;
    var mx = e.movementX || 0, my = e.movementY || 0;
    if (locked) {
      // 刚锁定指针的头几十毫秒、或者浏览器吐出的离谱位移：一律丢掉，不让视角瞬移
      if (performance.now() - lockT < 80) { lastMX = mx; lastMY = my; return; }
      if (Math.abs(mx) > 180 || Math.abs(my) > 180) return;
      if (Math.abs(mx - lastMX) > 160 || Math.abs(my - lastMY) > 160) { lastMX = mx; lastMY = my; return; }
    } else {
      // 没锁定时（指针被系统拦掉 / 浏览器不支持）：退化成按住拖拽，用 clientX 差值
      if (e.buttons === 0) { dragging = false; return; }
      mx = lastMX === null ? 0 : e.clientX - lastMX; my = lastMY === null ? 0 : e.clientY - lastMY;
      if (Math.abs(mx) > 120 || Math.abs(my) > 120) { lastMX = e.clientX; lastMY = e.clientY; return; }
    }
    lastMX = locked ? mx : e.clientX; lastMY = locked ? my : e.clientY;
    var k = 0.0023 * SET.sens, maxStep = 0.35;
    var dyaw = Math.max(-maxStep, Math.min(maxStep, mx * k)), dpitch = Math.max(-maxStep, Math.min(maxStep, my * k));
    P.yaw -= dyaw;
    P.pitch = Math.max(-1.35, Math.min(1.35, P.pitch - dpitch * (SET.invertY ? -1 : 1)));
    G.swing += Math.abs(dyaw) * 0.6;      // 拖地时左右晃鼠标可以擦得更快
  });
  canvas.addEventListener('mousedown', function (e) {
    lastMX = e.clientX; lastMY = e.clientY; dragMoved = 0;
    dragging = true;      // 先当拖拽：只有"按下没怎么动"（单击）才去请求锁定指针，不会一按就瞬移
  });
  window.addEventListener('mouseup', function () {
    if (dragging && dragMoved < 6 && G.started && !G.paused && !G.over && !CS.on && document.pointerLockElement !== canvas) lock();
    dragging = false;
  });
  document.addEventListener('pointerlockchange', function () {
    var locked = document.pointerLockElement === canvas;
    if (locked) { hadLock = true; lockT = performance.now(); G.paused = false; $('pause').style.display = 'none'; refreshKeys(); return; }
    dragging = false; keys = {}; lastMX = null; lastMY = null;
    // 按 Esc 时如果开着面板：先把面板收起来，再叠暂停
    if (G.phoneOpen || G.rulesOpen || G.receiptOpen || G.noteOpen || G.cctvOpen) closePanels(false);
    if (hadLock && G.started && !G.over) { G.paused = true; $('pause').style.display = 'flex'; refreshKeys(); }
  });
  $('pause').addEventListener('click', function () { lock(); });
  bindSettings();
  window.addEventListener('resize', fit);
  var cpParam = /[?&]cp=([^&]+)/.exec(location.search);
  if (cpParam) { $('gobtn').textContent = '继续这一段夜班'; $('gobtn').style.animation = 'none'; }
  $('gobtn').addEventListener('click', function () {
    A.init(); A.resume(); A.setDread(0);
    $('start').style.display = 'none';
    G.started = true;
    renderTasks(); drawRegIdle();
    window.focus(); lock();
    if (APP) { try { document.documentElement.requestFullscreen(); } catch (e) { } }
    if (cpParam) {      // 被抓之后：跳过开场，直接从存档点恢复
      try { applyCheckpoint(JSON.parse(decodeURIComponent(cpParam[1]))); }
      catch (e) { $('err').textContent = 'CP ERR: ' + e.message; }
      $('hud').style.opacity = 1;
      sub('（' + cpClock(G.min) + '。上一段夜班从这里重新开始。）', false, 3800);
    } else {
      cutscene(INTRO, function () { $('hud').style.opacity = 1; G.cp = snapshot(); });
    }
  });
  $('againbtn').addEventListener('click', function () { location.reload(); });
  $('retrybtn').addEventListener('click', function () {
    if (!G.cp) { location.reload(); return; }
    location.href = location.pathname + '?cp=' + encodeURIComponent(JSON.stringify(G.cp));
  });

  /* 胶片噪点：一张 128px 的随机噪点图，每 90ms 挪一次位置 */
  (function () {
    var c = document.createElement('canvas'); c.width = c.height = 128;
    var g = c.getContext('2d'), id = g.createImageData(128, 128);
    for (var i = 0; i < id.data.length; i += 4) {
      var v = (Math.random() * 255) | 0;
      id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255;
    }
    g.putImageData(id, 0, 0);
    var url = 'url(' + c.toDataURL() + ')';
    $('grain').style.backgroundImage = url;
    $('static').style.backgroundImage = url;
    setInterval(function () {
      var p = ((Math.random() * 128) | 0) + 'px ' + ((Math.random() * 128) | 0) + 'px';
      $('grain').style.backgroundPosition = p;
      $('static').style.backgroundPosition = p;
    }, 90);
  })();

  renderTasks();
  /* 调试用：?shot=x,z,yaw,pitch 跳过开场直接站到指定位置（截图 / 检查画面用）
     可选：&t=分钟 跳到指定时间，&dread=0~100 设定恶意度，&hunt=1 直接触发猎杀，
     &fake=1 插一条伪造待办，&hide=locker|stall 躲起来，&need=oden|micro 放一位有需求的顾客，
     &cp=JSON 从存档点恢复，&gate=n 卡在第 n 道软节点，&fifth=1 / &fifthat=x,z / &count=1 / &noenv=1 / &tex=名称 / &pause=1 */
  (function () {
    var m = /[?&]shot=([-\d.,]+)/.exec(location.search);
    if (!m) return;
    var v = m[1].split(',').map(Number);
    P.x = v[0]; P.z = v[1]; P.yaw = v[2] || 0; P.pitch = v[3] || 0;
    $('start').style.display = 'none'; $('fade').style.opacity = 0;
    G.started = true; $('hud').style.opacity = 1;
    var t = /[?&]t=([\d.]+)/.exec(location.search);
    if (t) {
      G.t = (+t[1]) * SEC; G.min = G.t / SEC; $('clock').textContent = clockStr();
      // 跳时间：把事件指针直接拨到对应位置，而不是一帧之内把所有旧事件全触发一遍
      G.si = 0; while (G.si < SCRIPT.length && SCRIPT[G.si][0] < G.min) G.si++;
      G.gate = 0; while (G.gate < GATES.length && GATES[G.gate].at <= G.min) G.gate++;
      G.cold = G.min >= 120;
    }
    var gt = /[?&]gate=(\d)/.exec(location.search);
    if (gt) G.gate = Math.max(0, Math.min(GATES.length, +gt[1]));   // 调试：把软节点指针拨到第 n 道
    if (cpParam) { try { applyCheckpoint(JSON.parse(decodeURIComponent(cpParam[1]))); } catch (e) { $('err').textContent = 'CP ERR: ' + e.message; } }
    var dr = /[?&]dread=([\d.]+)/.exec(location.search);
    if (dr) G.dread = +dr[1];
    if (/[?&]fake=1/.test(location.search)) addFake();
    var nd = /[?&]need=(\w+)/.exec(location.search);
    if (nd) { G.min = 60; G.t = 90; spawnCustomer('normal', nd[1]); }
    if (/[?&]fifth=1/.test(location.search)) spawnFifth();
    var fa = /[?&]fifthat=([-\d.,]+)/.exec(location.search);   // 调试：把第五具直接钉在某个位置
    if (fa) { var fv = fa[1].split(',').map(Number); G.fifth = addMannequin([fv], false, true); G.fifth.born = G.t; }
    if (/[?&]count=1/.test(location.search)) { addTask('count', '清点仓库的假人（0 / 4）'); setTimeout(function () { countMannequin(MANN[0]); }, 800); }   // 调试：模拟清点第一具
    if (/[?&]hunt=1/.test(location.search)) startHunt();
    var hd = /[?&]hide=(\w+)/.exec(location.search);
    if (hd) hideIn(hd[1] === 'stall' ? 'stall' : 'locker', 0);
    if (/[?&]noenv=1/.test(location.search)) {   // 调试：关掉地砖的环境反射
      var fm = scene.getObjectByName('batch:floor');
      if (fm && fm.material) { fm.material.envMap = null; fm.material.needsUpdate = true; }
    }
    var tx = /[?&]tex=(\w+)/.exec(location.search);   // 调试：把某张程序化贴图直接铺在屏幕上检查
    if (tx && NS.surf.tex[tx[1]]) {
      var tc = NS.surf.tex[tx[1]]().image;
      tc.style.cssText = 'position:fixed;left:0;top:0;width:1280px;height:auto;z-index:9999';
      document.body.appendChild(tc);
    }
    renderTasks(); drawRegIdle();
    if (/[?&]pause=1/.test(location.search)) { G.paused = true; $('pause').style.display = 'flex'; }
  })();
  NS.debug = {
    G: G, P: P, W: W, camera: camera, scene: scene, renderer: renderer, tasks: tasks, INT: INT, SET: SET,
    find: function (k) { var t = findTarget(k || 'E'); return t ? t.label() : null; },
    setSpeed: function (s) { SPEED = s; },
    spawnWander: spawnWander, spawnEyes: spawnEyes, glitch: glitch, violate: violate,
    CS: function () { return CS; }, cutscene: cutscene, MANN: MANN,
    collides: collides, inWorld: inWorld, inWarehouse: inWarehouse,
    jumpScare: jumpScare, SCRIPT: SCRIPT, GATES: GATES,
    setDread: function (v) { G.dread = v; }, addDread: addDread,
    startHunt: startHunt, endHunt: endHunt, execute: function () { if (G.hunt) execute(); },
    hideIn: hideIn, leaveHide: leaveHide, snapshot: snapshot, applyCheckpoint: applyCheckpoint,
    schedule: schedule, WP: WP, WE: WE, graphBad: GRAPH_BAD, clearWalk: clearWalk,
    fakeHit: fakeHit, addFake: addFake, peek: peekMsg, omen: omen, TIMERS: TIMERS,
    update: update, render: render, press: function (c) { onKey(c); }, keys: function () { return keys; }, updateCutscene: updateCutscene,
    countMannequin: countMannequin, spawnFifth: spawnFifth, findPath: findPath, nearestNode: nearestNode,
    addTask: addTask, doneTask: doneTask, pending: pending, removeTask: removeTask
  };
  requestAnimationFrame(loop);
})();
