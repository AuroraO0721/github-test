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
  var W = NS.buildWorld(scene), L = W.lights;
  camera.add(L.flash); camera.add(L.flash.target);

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
    rearState: 'locked', invProg: 0, itPos: 0,
    cust: null, rain: null, it: null, outside: null, spill: null,
    shake: 0, wander: null, wanderNext: 16, eyesNext: 28, ambT: 12, flickNext: 22, creepReg: null,
    notesRead: 0, noteIdx: 0, noteOpen: false, viaRear: false,
    lightsOff: false, restLight: true, doorOpen: false, waterOn: false, waterT: 0, waterNode: null,
    microState: 0, microT: 0, odenOn: false, canOut: false, rummageT: 0,
    stallLocked: false, stallUnlock: 0, mirrorLook: 0, mirrorFig: 0, dripT: 6,
    hasMop: false, turnScare: 0, mirrorFace: 0, jumpCool: 0, cctvStage: 0, cctvLate: false,
    flags: {}
  };
  var P = { x: -4.0, z: 1.9, yaw: Math.PI, pitch: 0, step: 0 };
  var keys = {}, dragging = false, hadLock = false;
  var INT = [], tasks = [], msgs = [];

  function clockStr() {
    var m = Math.min(360, Math.floor(G.min)), h = Math.floor(m / 60), mm = m % 60;
    return (h < 10 ? '0' : '') + h + ':' + (mm < 10 ? '0' : '') + mm;
  }

  /* ================= 待办 / 手机 / 字幕 ================= */
  function renderTasks() {
    var h = '';
    for (var i = 0; i < tasks.length; i++) {
      if (tasks[i].done) continue;
      h += '<div class="tk' + (tasks[i].warn ? ' warn' : '') + '">' + tasks[i].text + '</div>';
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
    if (G.phoneOpen) {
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
  function updNotice() {
    var pips = $('notice').getElementsByTagName('i');
    for (var i = 0; i < pips.length; i++) pips[i].className = i < G.notice ? 'on' : '';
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
    { dur: 4.6, cam: { a: [-7.0, 1.66, 4.7, -7.98, 1.62, 4.7], b: [-7.25, 1.64, 4.7, -7.98, 1.62, 4.7] }, text: '《夜班守则》。六条。落款：店长。' },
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
    camera.rotation.set(P.pitch, P.yaw, 0);
    var cb = CS.onDone; CS.onDone = null;
    if (cb) cb();
  }

  /* ================= 规则违反 ================= */
  function violate(reason) {
    G.notice++;
    G.violations.push(clockStr() + '　' + reason);
    updNotice();
    A.setDread(Math.min(1, G.notice / 4));
    A.sting(); A.whisper(1.5);
    glitch(0.7); G.shake = 0.7;
    flash('rgba(190,0,0,0.42)', 650);
    setTimeout(haunt, 900);
  }

  /* ================= 碰撞 ================= */
  function collides(x, z) {
    if (x < -7.7 || x > 7.7 || z < -11.7 || z > 8.4) return true;
    for (var i = 0; i < W.colliders.length; i++) {
      var c = W.colliders[i];
      if (c === W.backDoor.col && W.backDoor.open) continue;
      if (c === W.backDoor.openCol && !W.backDoor.open) continue;
      if (c === W.wcDoor.col && W.wcDoor.open) continue;
      if (c === W.stallDoor.col && W.stallDoor.open) continue;
      if (c === W.frontDoor.col && (W.frontDoor.open || W.frontDoor.a > 0.45)) continue;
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
        if (pending('radio')) doneTask('radio');
      } else { A.radioOn(); W.radioDial.color.setHex(0xff5533); }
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
      A.click(); sub('（锁着。）');
    }
  });
  addInt({
    pos: W.poi.boxes, range: 2.5, angle: 0.7,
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
  addInt({
    pos: W.poi.spill, range: 2.6, angle: 0.8,
    enabled: function () { return !!G.spill; },
    label: function () { return G.hasMop ? '<b>E</b> 按住 拖地' : '<b>E</b> 拖地（先去后仓拿拖把）'; },
    hold: function () { return G.hasMop ? 3 : 0; },
    done: function () {
      scene.remove(G.spill); G.spill = null; doneTask('spill');
      G.hasMop = false; mop.visible = false;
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
      if (pending('leave') && !G.viaRear) return '<b>E</b> 锁门，下班';
      return G.doorOpen ? '<b>E</b> 把店门关上' : '<b>E</b> 推开店门';
    },
    act: function () {
      if (pending('leave') && !G.viaRear) { leave(false); return; }
      G.doorOpen = !G.doorOpen; A.slide();
      if (G.doorOpen) A.chime();
    }
  });
  addInt({
    pos: W.poi.note, range: 2.4, angle: 0.7,
    enabled: function () { return W.note.visible && !G.noteOpen; },
    label: function () { return '<b>E</b> 看货架上那页纸'; },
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
          if (G.min > 170 && !G.flags.fridge) { G.flags.fridge = 1; setTimeout(function () { A.thud(); flicker(0.4); }, 900); }
        }
      }
    });
  });
  // 微波炉
  addInt({
    pos: W.poi.micro, range: 2.4, angle: 0.65,
    enabled: function () { return true; },
    label: function () {
      if (G.microState === 0) return '<b>E</b> 打开微波炉';
      if (G.microState === 1) return '<b>E</b> 关门并启动';
      return '<b>E</b> 微波炉（运转中）';
    },
    act: function () {
      if (G.microState === 0) { G.microState = 1; W.micro.open = true; A.thump(); }
      else if (G.microState === 1) { G.microState = 2; W.micro.open = false; G.microT = 4; A.thump(); A.micro(4); }
      else A.click();
    }
  });
  // 关东煮
  addInt({
    pos: W.poi.oden, range: 2.4, angle: 0.65,
    enabled: function () { return true; },
    label: function () { return G.odenOn ? '<b>E</b> 盖上锅盖' : '<b>E</b> 掀开锅盖'; },
    act: function () { G.odenOn = !G.odenOn; A.thump(); if (G.odenOn) A.bubble(3); }
  });
  // 售货机
  addInt({
    pos: W.poi.vend, range: 2.5, angle: 0.7,
    enabled: function () { return true; },
    label: function () { return G.canOut ? '<b>E</b> 拿走饮料' : '<b>E</b> 买一罐饮料'; },
    act: function () {
      if (G.canOut) { G.canOut = false; W.can.visible = false; A.thump(); sub('（冰的。）'); return; }
      A.vend(); G.canOut = true;
      setTimeout(function () { W.can.visible = true; }, 480);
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
      if (G.lightsOff) { A.powerDown(); G.flashOn = true; } else A.powerUp();
      W.lever.position.y = G.lightsOff ? 1.46 : 1.6;
      W.switchLed.color.setHex(G.lightsOff ? 0xff3b30 : 0x35d07f);
    }
  });
  // 储物柜
  W.lockers.forEach(function (lk, i) {
    addInt({
      pos: new THREE.Vector3(-2.45, 1.0, i ? -11.44 : -10.86), range: 2.3, angle: 0.6,
      enabled: function () { return true; },
      label: function () { return lk.open ? '<b>E</b> 关上柜门' : '<b>E</b> 打开储物柜'; },
      act: function () {
        lk.open = !lk.open; A.thump();
        if (lk.open && !G.flags['locker' + i]) {
          G.flags['locker' + i] = 1;
          sub(i ? '（柜子里塞满了空的饭盒。）' : '（柜子里挂着一件工服。工牌上的名字被刮掉了。）', false, 4400);
        }
      }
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
    act: function () { G.restLight = !G.restLight; A.click(); }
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
      if (G.min > 120 && Math.random() < 0.65) {
        G.mirrorFig = 2.4;
        setTimeout(function () { A.whisper(1.6); flicker(0.5); G.mirrorFig = 0; }, 2300);
      }
    }
  });
  addInt({
    pos: W.poi.stall, range: 2.4, angle: 0.7,
    enabled: function () { return true; },
    label: function () {
      if (G.stallLocked) return '<b>E</b> 隔间门（从里面锁着）';
      return W.stallDoor.open ? '<b>E</b> 关上隔间门' : '<b>E</b> 打开隔间门';
    },
    act: function () {
      if (G.stallLocked) { A.thump(); sub('（门从里面锁着。）'); return; }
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
    '写这六条的人，不是他。\n\n' +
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
  function spawnCustomer(kind) {
    if (G.cust) return;
    var faceless = kind === 'faceless' || G.min >= 120;   // 两点以后进店的人都没有脸
    var o;
    if (kind === 'faceless') {
      o = { height: 1.98, skin: 0xcdcdcd, coat: 0x14161a, pants: 0x0d0e10, face: false,
        hunch: 0.2, thin: 0.85, armLen: 0.72, mouth: true, teeth: true };
    } else if (faceless) {
      o = LOOKS[(Math.random() * LOOKS.length) | 0];
      o.face = false; o.mouth = true; o.height = 1.78 + Math.random() * 0.16;
      o.hunch = 0.12 + Math.random() * 0.14;
    } else o = LOOKS[(Math.random() * LOOKS.length) | 0];
    var h = NS.makeHuman(o);
    h.group.position.set(0, 0, 8.6); scene.add(h.group);
    var c = {
      h: h, wk: new NS.Walker(h, faceless ? 0.85 : 1.2), kind: kind, faceless: faceless,
      stage: 'in', stare: 0, scanned: 0, violated: false, items: [], inters: [], picked: [],
      amount: Math.round((6 + Math.random() * 42) * 10) / 10,
      plan: [], bi: 0, bt: 0, grabbed: false, basket: null, lx: 0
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
    if (!c.faceless) sub('顾客：' + pick(['结账。', '帮我拿个袋子。', '不用袋子。', '微信。']), false, 2600);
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
    doneTask('serve'); drawRegIdle();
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
    if (c.violated) c.h.head.rotation.z = 0.42;
    else if (c.faceless) c.h.head.rotation.z = 0.18;
    // 没脸的人：你一看它，嘴就抿成一条线；你一移开视线，那条线就慢慢咧到耳根
    if (c.faceless && c.h.mouth) {
      var looked = isLookingAt(_hp.x, _hp.y, _hp.z, 0.4) && d < 6;
      c.smile = looked ? Math.max(1, (c.smile || 1) - dt * 8) : Math.min(3.4, (c.smile || 1) + dt * 0.45);
      c.h.mouth.scale.x = c.smile;
    }
    if (c.faceless && !c.violated) {
      if (isLookingAt(_hp.x, _hp.y, _hp.z, 0.24) && d < 5) {
        c.stare += dt;
        if (c.stare > 1.5) { c.violated = true; violate('抬头看了那位顾客的脸'); }
      } else c.stare = Math.max(0, c.stare - dt * 0.5);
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
    x = Math.max(-7.3, Math.min(7.0, x)); z = Math.max(-11.3, Math.min(5.3, z));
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
      A.setHeart(G.blackout ? Math.min(1, 0.25 + G.itPos * 0.15) : 0);
      if (d < 1.2 && G.invProg === 0) {   // 一直没去盘点、直接撞上去
        A.whisper(1.4); flicker(0.4); A.setHeart(0); removeIt();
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
  cctvFig.group.position.set(-5.6, 0, -9.9); cctvFig.group.rotation.y = 0.8; cctvFig.head.rotation.z = 0.35;
  cctvFig.group.visible = false; scene.add(cctvFig.group);

  /* ---------- 游荡者：你一看它就不动，一移开视线它就一格一格靠近 ---------- */
  var WANDER_SPOTS = [[3, -3.4], [3, 1.0], [0, -3.6], [0, 0.9], [6.2, -3.5], [6.2, 1.5],
    [-6.5, -3.5], [-3.5, -2.5], [1.0, 3.4], [-7.0, 4.6], [5.5, 4.4], [-6.8, -1.0]];
  function spawnWander() {
    if (G.wander || G.it || G.blackout || G.rain || G.over) return;
    if (P.z < -6.2) return;                       // 玩家在后仓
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
    if (!G.blackout) A.setHeart(0);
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
    A.setHeart(Math.max(0.15, Math.min(1, (7 - d) / 5)));
    if (d < 1.9) {
      glitch(0.5); G.shake = 0.7; A.sting(); flicker(0.6);
      flash('rgba(255,255,255,0.35)', 300);
      removeWander();
      return;
    }
    if (w.t > 45) { flicker(0.3); removeWander(); }
  }

  /* ---------- 人偶：后仓里立着的几个，头会跟着你转，其中一个会趁你不看换位置 ---------- */
  var MANN = [
    { spots: [[-3.3, -10.4], [-6.6, -8.0], [-2.7, -8.4]], moving: true },
    { spots: [[-3.7, -11.5]], moving: false },
    { spots: [[-3.4, -7.0]], moving: false },
    { spots: [[-7.3, -4.7]], moving: false }
  ];
  MANN.forEach(function (m) {
    m.h = NS.makeMannequin({ height: 1.76, elbow: 0.22 });
    var s = m.spots[0];
    m.h.group.position.set(s[0], 0, s[1]);
    m.h.group.rotation.y = Math.atan2(P.x - s[0], P.z - s[1]);
    scene.add(m.h.group);
    m.i = 0; m.t = 0; m.turned = 0; m.rev = 0;
    m.col = [s[0] - 0.22, s[1] - 0.22, s[0] + 0.22, s[1] + 0.22];
    W.colliders.push(m.col);
    m.ipos = new THREE.Vector3(s[0], 1.45, s[1]);
    // 可以把它转过去；过一会儿它自己会转回来
    addInt({
      pos: m.ipos, range: 2.4, angle: 0.6,
      enabled: function () { return !m.turned && !m.rev; },
      label: function () { return '<b>E</b> 把人偶转过去'; },
      act: function () { m.turned = G.t; A.creak(); }
    });
  });
  function updateMannequins(dt) {
    for (var i = 0; i < MANN.length; i++) {
      var m = MANN[i], pos = m.h.group.position;
      var dx = P.x - pos.x, dz = P.z - pos.z, d = Math.sqrt(dx * dx + dz * dz);
      if (m.turned && G.t - m.turned > 5) { m.turned = 0; m.rev = 1; A.creak(); }
      if (m.rev) {   // 自己转回来，重新面朝你
        var want = Math.atan2(dx, dz), diff = want - m.h.group.rotation.y;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        if (Math.abs(diff) < 0.04) m.rev = 0;
        else m.h.group.rotation.y += Math.sign(diff) * Math.min(Math.abs(diff), dt * 2.2);
      }
      if (d < 10) {   // 你一靠近，它们的头就慢慢转过来
        var rel = Math.atan2(dx, dz) - m.h.group.rotation.y;
        rel = Math.atan2(Math.sin(rel), Math.cos(rel));
        var lim = Math.max(-1.35, Math.min(1.35, rel));
        m.h.head.rotation.y += (lim - m.h.head.rotation.y) * Math.min(1, dt * 1.4);
      }
      if (m.moving) {
        m.t += dt;
        if (m.t > 12 && P.z < -6.2 && !isLookingAt(pos.x, 1.6, pos.z, 0.8)) {
          var cand = [];
          for (var j = 0; j < m.spots.length; j++) {
            if (j === m.i) continue;
            var s = m.spots[j];
            if (Math.sqrt(Math.pow(s[0] - P.x, 2) + Math.pow(s[1] - P.z, 2)) > 2.6) cand.push(j);
          }
          if (cand.length) {
            m.i = cand[(Math.random() * cand.length) | 0];
            var t = m.spots[m.i];
            pos.x = t[0]; pos.z = t[1];
            m.ipos.x = t[0]; m.ipos.z = t[1];
            m.col[0] = t[0] - 0.22; m.col[1] = t[1] - 0.22; m.col[2] = t[0] + 0.22; m.col[3] = t[1] + 0.22;
            m.h.group.rotation.y = Math.atan2(P.x - pos.x, P.z - pos.z);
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
    return { g: g, pos: s, t: 0, look: 0 };
  });
  function spawnEyes() {
    var c = eyeObjs.filter(function (e) {
      return !e.g.visible && Math.sqrt(Math.pow(e.pos[0] - P.x, 2) + Math.pow(e.pos[2] - P.z, 2)) > 5;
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

  /* ---------- 随机环境声：让安静本身变得可疑 ---------- */
  function ambientEvent() {
    if (G.blackout || G.over) return;
    var r = Math.random();
    if (r < 0.2) A.farThud();
    else if (r < 0.4) A.creak();
    else if (r < 0.58) A.farSteps(4 + ((Math.random() * 3) | 0));
    else if (r < 0.72) A.breath(3);
    else if (r < 0.84) A.whisper(1.8);
    else if (r < 0.92) flicker(0.35);
    else { A.farThud(); setTimeout(function () { A.creak(); }, 700); }
  }

  /* ================= 事件 ================= */
  function radioSelfOn() {
    A.radioOn(); W.radioDial.color.setHex(0xff5533);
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
    setTimeout(function () { if (G.receiptOpen) violate('读了那张空白小票'); }, 1700);
  }
  function closeReceipt() { $('receipt').style.display = 'none'; G.receiptOpen = false; }
  function blackout() {
    if (G.blackout) return;
    G.blackout = true; G.invProg = 0; G.itPos = 0; G.lightsOff = false;
    A.powerDown(); A.breaker(); G.flashOn = true;
    if (G.cust) dismissCustomer();
    removeWander();
    W.lever.position.y = 1.46; W.switchLed.color.setHex(0xff3b30);   // 电闸跳了
    addTask('breaker', '去后仓合上电闸', true);
    addTask('inv', '回收银台，按住收银机盘点', true);
    spawnIt(3, -3.4, 'stalk');
  }
  function restorePower() {
    G.blackout = false; G.lightsOff = false;
    A.breaker(); A.powerUp(); flicker(0.5);
    W.lever.position.y = 1.6; W.switchLed.color.setHex(0x35d07f);
    if (pending('breaker')) doneTask('breaker');
    G.turnScare = G.t + 0.6;      // 合上电闸之后：转过身来有东西在等你
  }
  function endBlackout() {
    G.flashOn = false;
    flicker(0.6); removeIt(); A.setHeart(0);
    drawRegIdle();
  }
  function toggleRules(on) {
    G.rulesOpen = on === undefined ? !G.rulesOpen : on;
    $('rules').style.display = G.rulesOpen ? 'block' : 'none';
    A.paper();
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
  function closeCCTV() {
    if (!G.cctvOpen) return;
    G.cctvOpen = false;
    $('cctvlabels').style.display = 'none'; $('scan').style.opacity = 0; $('cctvred').style.opacity = 0;
    canvas.style.filter = ''; $('cross').style.display = 'block'; $('keys').style.display = 'block'; A.click();
    if (G.cctvHaunt && G.cctvStage === 1) { G.cctvStage = 2; violate('凌晨 3 点 33 分，你看了监控'); }
    if (pending('cctv')) {
      if (G.cctvView >= 3) doneTask('cctv');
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
    G.noteIdx = G.notesRead; W.note.visible = true;
  }
  var SCRIPT = [
    [0, function () { phone('店长', '到了？今晚 0 点到 6 点，店里只有你一个人。'); }],
    [2, function () { phone('店长', '夜班守则贴在收银台后面的墙上。背熟，别问为什么。'); }],
    [5, function () { phone('店长', '收银、补货、拖地、巡监控，群里会通知你。'); }],
    [12, function () { phone('店长', '对了，卫生间在后仓右手边。夜里犯困可以去洗把脸。'); }],
    [8, function () { spawnCustomer('normal'); }],
    [20, function () { phone('店长', '2 号货架的泡面空了，去仓库搬一箱补上。'); addTask('restock', '补货：仓库搬一箱泡面 → 2 号货架'); }],
    [30, function () { showNote(); A.setCompressor(false); setTimeout(function () { A.setCompressor(true); }, 4000); }],
    [38, function () { spawnSpill(); phone('店长', '冰柜前面有饮料打翻了，去拖一下。拖把在后仓的桶里。'); addTask('spill', '拖地：去后仓拿拖把 → 拖干净'); }],
    [50, function () { phone('店长', '对了，前一个夜班的临时工叫小周。干了一天就不来了。'); }],
    [55, function () { phone('店长', '例行巡检。四个监控画面都看一眼。'); addTask('cctv', '巡检：查看监控'); }],
    [70, function () { spawnCustomer('normal'); }],
    [84, function () { phone('店长', '……对了。两点以后来的客人，扫码的时候别抬头。'); }],
    [95, function () {
      spawnRain();
      cutscene([{ dur: 4.6, cam: { a: [3, 1.7, 3.2, 3, 1.5, -3.4], b: [3, 1.7, 1.7, 3, 1.5, -3.4] }, text: '……' }]);
    }],
    [110, function () { phone('店长', '刚才是不是有人进店？我这边没显示。'); }],
    [118, function () { radioSelfOn(); }],
    [128, function () { spawnCustomer('faceless'); }],
    [130, function () { phone('未知号码', '别数。', { unknown: true }); }],
    [140, function () { showNote(); }],
    [150, function () { rearUnlock(); cctvRedOn(); phone('店长', '监控红屏了？去后仓看看后门的锁。'); addTask('rear', '去后仓检查后门锁', true); }],
    [176, function () { A.thud(); }],
    [182, function () { phone('店长', '3 点 33 分前后，监控会花屏。那一分钟，别看。'); }],
    [200, function () { W.setRules(true); A.whisper(2); }],
    [203, function () { phone('店长', '快到点了。记住：别看监控。'); }],
    [206, function () { phone('未知号码', '你看见了吗？', { unknown: true }); }],
    [211, function () { A.flicker(); }],
    [213, function () { G.cctvHaunt = true; phone('店长', '监控好像坏了。你现在去看一眼。'); }],   // 陷阱
    [219, function () { G.cctvHaunt = false; }],
    [220, function () { phone('未知号码', '我是小周。上一个夜班的。', { unknown: true }); }],
    [222, function () { phone('店长', '那个号码不是小周。小周早就离职了。别理他。'); }],
    [232, function () { spawnCustomer('normal'); }],
    [245, function () { rearAjar(); W.footprints.visible = true; phone('系统通知', '订单 #0412 已接单：关东煮 ×1，配送至：后仓。', { sys: true }); }],
    [250, function () { showNote(); }],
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
        G.viaRear = true;
        addTask('leave', '把钥匙留在收银台，从后仓的后门离开', true);
      } else {
        addTask('leave', '锁门，下班');
        phone('店长', '六点了。可以下班了。');
      }
    }]
  ];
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
    A.setHeart(0); A.radioOff(); A.drone(7); A.setDread(0);
    removeWander();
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
          '你守住了六条守则，却不知道它们是谁写的。',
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
    s += '违反守则：<b class="bad">' + n + ' 次</b>';
    if (n) s += '<br>' + G.violations.map(function (v) { return '<span class="bad">　· ' + v + '</span>'; }).join('<br>');
    s += '<span class="wage">实发工资 ¥' + wage + '</span>';
    $('estats').innerHTML = s;
    $('ending').style.display = 'flex';
  }

  /* ================= 每帧更新 ================= */
  function updatePlayer(dt) {
    var f = 0, r = 0;
    var free = !G.cctvOpen && !G.phoneOpen && !G.rulesOpen && !G.receiptOpen && !G.noteOpen;
    if (free) {
      if (keys.KeyW || keys.ArrowUp) f += 1;
      if (keys.KeyS || keys.ArrowDown) f -= 1;
      if (keys.KeyA) r -= 1;
      if (keys.KeyD) r += 1;
      if (keys.ArrowLeft) P.yaw += dt * 2.1;
      if (keys.ArrowRight) P.yaw -= dt * 2.1;
    }
    var sp = keys.ShiftLeft ? 3.7 : 2.5, bob = 0;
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
  var flickT = 0;
  function flicker(d) { flickT = Math.max(flickT, d); A.flicker(); }
  function updateLights(dt) {
    var f = 1;
    if (flickT > 0) { flickT -= dt; f = Math.random() < 0.45 ? 0.12 : 0.5 + Math.random() * 0.5; }
    var rear = (G.rearState === 'ajar' && !G.blackout) ? (Math.random() < 0.22 ? 0.2 : 1) : 1;
    var off = G.blackout || G.lightsOff;
    L.ceil.forEach(function (pl, i) {
      pl.intensity = off ? 0 : pl.userData.base * f;
      W.panels[i].color.setScalar(off ? 0.03 : 0.3 + 0.7 * f);
    });
    L.fridge.forEach(function (pl) { pl.intensity = off ? 0 : pl.userData.base * f; });
    W.fridgeGlow.color.setScalar(off ? 0.02 : 0.5 + 0.4 * f);
    L.back.intensity = off ? 0 : L.back.userData.base * f * rear;
    L.counter.intensity = off ? 0 : L.counter.userData.base * f;
    W.panelCounter.color.setScalar(off ? 0.03 : 0.3 + 0.7 * f);
    W.backBulb.color.setScalar(off ? 0.03 : 0.4 + 0.6 * f * rear);
    var roff = off || !G.restLight;
    L.rest.intensity = roff ? 0 : L.rest.userData.base * f;
    W.restPanel.color.setScalar(roff ? 0.03 : 0.3 + 0.7 * f);
    L.amb.intensity = G.blackout ? 0.05 : 0.1;
    L.flash.intensity = G.flashOn ? 2.6 : 0;
    // 后仓吊灯一直在晃，后门虚开后来风，晃得更凶
    var sw = (G.rearState === 'ajar' ? 0.17 : 0.05) * Math.sin(G.t * 1.4);
    W.lamp.rotation.z = sw; W.lamp.rotation.x = sw * 0.6;
    W.neonMat.opacity = Math.random() < 0.03 ? 0.25 : 1;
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
  }
  var lastPrompt = '';
  function updateInteract(dt) {
    var cur = findTarget('E'), curF = findTarget('F');
    var txt = '';
    if (!G.cctvOpen && !G.phoneOpen && !G.rulesOpen && !G.receiptOpen && !G.noteOpen) {
      if (cur) txt = cur.label();
      if (curF && (!cur || cur.pos === curF.pos)) txt += (txt ? '　' : '') + curF.label();
    }
    if (txt !== lastPrompt) { $('prompt').innerHTML = txt; lastPrompt = txt; }
    $('prompt').style.opacity = txt ? 1 : 0;
    var hb = $('holdbar'), bar = hb.firstChild;
    if (cur && cur.hold && cur.hold() > 0 && keys.KeyE) {
      if (holdTarget !== cur) { holdTarget = cur; holdT = 0; }
      holdT += dt;
      var p = Math.min(1, holdT / cur.hold());
      if (cur.tick) cur.tick(p);
      hb.style.opacity = 1; bar.style.width = (p * 100) + '%';
      if (p >= 1) { holdT = 0; holdTarget = null; cur.done(); }
    } else if (holdTarget) {
      holdT = Math.max(0, holdT - dt * 1.5);
      var p2 = holdT / holdTarget.hold();
      if (holdTarget.tick) holdTarget.tick(p2);
      bar.style.width = (p2 * 100) + '%';
      if (holdT <= 0) { holdTarget = null; hb.style.opacity = 0; }
    } else hb.style.opacity = 0;
    if (G.blackout) G.itPos = Math.min(STALK.length - 1, Math.floor(G.invProg * 6));
  }
  var holdT = 0, holdTarget = null;

  /* ================= 环境互动的小更新 ================= */
  function mopFree(x, z) {   // 拖把头落点是否空着（半径比玩家小得多）
    if (x < -7.7 || x > 7.7 || z < -11.7 || z > 8.4) return false;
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
      if (G.microT <= 0) { G.microState = 0; A.ding(); W.microGlow.color.setHex(0x0a0a0a); }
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
      setTimeout(function () { A.tap(3); G.shake = 0.25; }, 1400);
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
    if (!G.over && P.z > 6.95 && G.min >= 360 && pending('leave')) leave(false);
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

  function update(dt) {
    G.t += dt;
    var prev = Math.floor(G.min);
    G.min = G.t / SEC;
    if (Math.floor(G.min) !== prev) {
      $('clock').textContent = clockStr();
      W.drawClock(clockStr());
      if (!G.cust && !G.blackout) {
        // 收银机偶尔会自己显示一些不该有的字
        G.creepReg = Math.random() < 0.06 ? pick(['欢 迎 光 临', '请 留 下', '今 晚 只 有 你', '已 售 出：你']) : null;
        drawRegIdle();
      }
    }
    while (G.si < SCRIPT.length && SCRIPT[G.si][0] <= G.min) { SCRIPT[G.si][1](); G.si++; if (G.over) return; }
    checks();
    // 随机惊吓调度
    G.ambT -= dt; if (G.ambT <= 0) { G.ambT = 9 + Math.random() * 17; ambientEvent(); }
    G.flickNext -= dt; if (G.flickNext <= 0) { G.flickNext = 22 + Math.random() * 33; flicker(0.3 + Math.random() * 0.6); }
    G.eyesNext -= dt; if (G.eyesNext <= 0) { G.eyesNext = 30 + Math.random() * 45; spawnEyes(); }
    if (!G.wander && G.min > G.wanderNext && G.min < 330) {
      spawnWander();
      if (G.wander) G.wanderNext = G.min + 14 + Math.random() * 22;
    }
    updatePlayer(dt);
    updateCustomer(dt);
    updateRain(dt);
    updateIt(dt);
    updatePeek(dt);
    updateWander(dt);
    updateMannequins(dt);
    updateEyes(dt);
    updateOutside(dt);
    updateDoors(dt);
    updateLights(dt);
    updateProps(dt);
    updateInteract(dt);
    updateCCTV(dt);
  }

  function render() {
    var w = renderer.domElement.width, h = renderer.domElement.height;
    if (G.cctvOpen) {
      var hw = Math.floor(w / 2), hh = Math.floor(h / 2);
      renderer.setScissorTest(true);
      renderer.autoClear = false;
      renderer.setViewport(0, 0, w, h); renderer.setScissor(0, 0, w, h); renderer.clear();
      for (var i = 0; i < 4; i++) {
        var x = (i % 2) * hw, y = i < 2 ? hh : 0;
        var c = W.cams[i];
        c.aspect = hw / hh; c.updateProjectionMatrix();
        renderer.setViewport(x, y, hw, hh); renderer.setScissor(x, y, hw, hh);
        renderer.render(scene, c);
      }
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
    var raw = Math.min(0.05, (now - last) / 1000); last = now;
    if (jumpT > 0) { jumpT -= raw; if (jumpT <= 0) endJump(); }
    if (CS.on) updateCutscene(raw);
    else if (G.started && !G.paused && !G.over) update(raw * SPEED);
    render();
  }

  /* ================= 输入 ================= */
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
    if (G.receiptOpen) { if (code === 'KeyE' || code === 'KeyF' || code === 'Escape' || code === 'Space') closeReceipt(); return; }
    if (G.noteOpen) { if (code === 'KeyE' || code === 'KeyF' || code === 'Escape' || code === 'Space') { closeNote(); A.paper(); } return; }
    if (code === 'KeyH') { toggleRules(); return; }
    if (code === 'KeyQ') { togglePhone(); return; }
    if (code === 'KeyT') { G.flashOn = !G.flashOn; A.click(); return; }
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
    if (!G.started || G.paused || G.over) return;
    var locked = document.pointerLockElement === canvas;
    if (!locked && !dragging) return;
    if (G.cctvOpen || G.phoneOpen || G.rulesOpen || G.receiptOpen || G.noteOpen) return;
    P.yaw -= e.movementX * 0.0023;
    P.pitch = Math.max(-1.35, Math.min(1.35, P.pitch - e.movementY * 0.0023));
  });
  canvas.addEventListener('mousedown', function () { dragging = true; if (G.started && !G.over && document.pointerLockElement !== canvas) lock(); });
  window.addEventListener('mouseup', function () { dragging = false; });
  document.addEventListener('pointerlockchange', function () {
    var locked = document.pointerLockElement === canvas;
    if (locked) { hadLock = true; G.paused = false; $('pause').style.display = 'none'; return; }
    if (G.cctvOpen) { closeCCTV(); return; }
    if (hadLock && G.started && !G.over) { G.paused = true; $('pause').style.display = 'flex'; }
  });
  $('pause').addEventListener('click', function () { lock(); });
  window.addEventListener('resize', fit);
  $('gobtn').addEventListener('click', function () {
    A.init(); A.resume(); A.setDread(0);
    $('start').style.display = 'none';
    G.started = true;
    renderTasks(); updNotice(); drawRegIdle();
    window.focus(); lock();
    if (APP) { try { document.documentElement.requestFullscreen(); } catch (e) { } }
    cutscene(INTRO, function () { $('hud').style.opacity = 1; });
  });
  $('againbtn').addEventListener('click', function () { location.reload(); });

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
  NS.debug = {
    G: G, P: P, W: W, camera: camera, scene: scene, renderer: renderer, tasks: tasks, INT: INT,
    find: function (k) { var t = findTarget(k || 'E'); return t ? t.label() : null; },
    setSpeed: function (s) { SPEED = s; },
    spawnWander: spawnWander, spawnEyes: spawnEyes, glitch: glitch, violate: violate,
    CS: function () { return CS; }, cutscene: cutscene, MANN: MANN,
    jumpScare: jumpScare, SCRIPT: SCRIPT
  };
  requestAnimationFrame(loop);
})();
