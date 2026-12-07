/* 夜班 · 失败演出「你已被配」
   玩家被怪物抓住后的演出：红色暗角 + 白闪 + 抖动 → 角色台词 → 牛奶与红肠朝镜头喷出 → 「你已被配」印章 → 结算面板。
   只负责显示：不读写游戏状态、不碰 three.js。DOM / CSS 全部由本文件注入，stop() 之后全部清掉，可以立刻再次 start。
   对外：NS.failShow = { start(host, info) / update(dt) / active() / stop() / onDone(cb) / tunnelCameo(ctx, x, y, w, h, t) } */
(function () {
  'use strict';
  var NS = (window.NS = window.NS || {});

  /* ---------- 时间线（秒） ---------- */
  var T_FLASH = 0.02;       // 开场白闪
  var T_SUB = 0.12;         // 角色台词
  var T_SPRAY = 0.25;       // 牛奶与红肠开喷
  var T_BURST_END = 0.85;   // 主喷发结束，之后只是零星往外涌
  var T_SPRAY_END = 2.6;    // 停止发射
  var T_STAMP = 2.6;        // 印章开始砸下
  var T_LAND = 2.8;         // 印章落地：回弹 + 震动 + 再溅一小股
  var T_PANEL = 3.3;        // 结算面板滑入
  var T_ROW = 3.55;         // 第一行统计
  var ROW_GAP = 0.15;       // 每行错开
  var T_BTN = 4.3;          // 重试按钮出现
  var T_BTN_READY = 4.45;   // 按钮 / E / Enter 生效

  var TAU = 6.2832;
  var MARGIN = 80;          // 画布比屏幕大一圈，抖动 / 推镜时不露边

  function rnd(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function num(v) { return (typeof v === 'number' && isFinite(v)) ? String(Math.round(v)) : '0'; }
  /* 存活时间：不到一小时用 mm:ss，否则「x 小时 y 分」 */
  function fmtTime(sec) {
    sec = Math.max(0, Math.floor(sec || 0));
    var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
    return h > 0 ? h + ' 小时 ' + m + ' 分' : pad2(m) + ':' + pad2(sec % 60);
  }
  /* 统计项显示名固定：事故责任人 / 存活时间 / 工作完成度 / 商品损失 / 棍母辣条工资 */
  function statRows(info, s) {
    s = s || {};
    return [
      ['事故责任人', info.culprit ? String(info.culprit) : '不明'],
      ['存活时间', fmtTime(s.surviveSec)],
      ['工作完成度', num(s.workDone) + ' / ' + num(s.workTotal)],
      ['商品损失', num(s.goodsLoss) + ' 件'],
      ['棍母辣条工资', num(s.wage) + ' 包']
    ];
  }

  var CSS = [
    '.fs-root{position:fixed;left:0;top:0;right:0;bottom:0;z-index:9999;display:none;pointer-events:none;overflow:hidden;',
    'font-family:"Microsoft YaHei","PingFang SC","Noto Sans SC",sans-serif;color:#f2efe8;user-select:none;-webkit-user-select:none}',
    '.fs-stage{position:absolute;left:0;top:0;right:0;bottom:0;will-change:transform}',
    '.fs-canvas{position:absolute;left:-80px;top:-80px;width:calc(100% + 160px);height:calc(100% + 160px)}',
    '.fs-red{position:absolute;left:-80px;top:-80px;right:-80px;bottom:-80px;opacity:0;will-change:opacity;',
    'background:radial-gradient(ellipse at 50% 46%,rgba(90,0,0,0) 16%,rgba(140,0,0,.38) 50%,rgba(70,0,0,.86) 78%,rgba(16,0,0,.97) 100%)}',
    '.fs-flash{position:absolute;left:0;top:0;right:0;bottom:0;background:#fff;opacity:0;will-change:opacity}',
    '.fs-sub{position:absolute;left:50%;top:8%;max-width:88vw;transform:translateX(-50%);text-align:center;opacity:0;will-change:transform,opacity}',
    '.fs-who{font-size:clamp(13px,2.1vmin,22px);letter-spacing:.5em;text-indent:.5em;color:#ff5a4d;margin-bottom:.45em}',
    '.fs-line{font-size:clamp(20px,3.7vmin,40px);font-weight:700;letter-spacing:.08em;line-height:1.35;color:#f6f2ea;',
    'text-shadow:0 2px 10px rgba(0,0,0,.95),0 0 28px rgba(170,0,0,.55)}',
    '.fs-stamp{position:absolute;left:50%;top:50%;opacity:0;will-change:transform,opacity;padding:.14em .42em .16em;text-align:center;color:#ff2d20;',
    'background:rgba(24,0,0,.42);border:.055em solid #ff2d20;border-radius:.05em;',
    'box-shadow:inset 0 0 0 .03em rgba(255,45,32,.5),0 0 22px rgba(255,0,0,.3)}',
    '.fs-sin{font-size:clamp(54px,12vmin,132px);font-weight:900;letter-spacing:.1em;text-indent:.1em;line-height:1.06;',
    'text-shadow:0 0 12px rgba(255,0,0,.5)}',
    '.fs-ss{font-size:clamp(13px,2.1vmin,22px);letter-spacing:.22em;text-indent:.22em;margin-top:.3em;color:#ff6f60}',
    '.fs-panel{position:absolute;left:50%;bottom:3vh;width:760px;max-width:94vw;padding:13px 18px 14px;opacity:0;will-change:transform,opacity;',
    'background:rgba(10,6,8,.76);border:1px solid rgba(255,60,50,.34);border-left:3px solid #c8102e;',
    'box-shadow:0 18px 60px rgba(0,0,0,.7);transform-origin:50% 100%;transform:translate(-50%,46px)}',
    '.fs-ph{font-size:12px;letter-spacing:.36em;color:#9d9292;margin-bottom:5px;padding-right:300px}',
    '.fs-rows{padding-right:300px}',
    '.fs-row{display:flex;justify-content:space-between;align-items:baseline;gap:12px;padding:3px 0;',
    'border-bottom:1px solid rgba(255,255,255,.07);opacity:0;font-size:15px;line-height:1.35}',
    '.fs-row .k{color:#a79d9d;letter-spacing:.1em;white-space:nowrap}',
    '.fs-row .v{color:#f5f0e7;font-weight:700;text-align:right;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.fs-foot{margin-top:9px;padding-right:300px}',
    '.fs-btn{pointer-events:auto;cursor:pointer;display:block;font-family:inherit;font-size:15px;font-weight:700;line-height:1;',
    'padding:11px 18px;color:#fff;background:#a3121f;border:1px solid #ff4a3d;border-radius:3px;letter-spacing:.08em}',
    '.fs-btn:hover{background:#c8102e}',
    '.fs-btn:disabled{opacity:.5;cursor:default}',
    '.fs-hint{margin-top:6px;font-size:11px;color:#8b8282;letter-spacing:.08em}',
    '.fs-cameo{position:absolute;right:16px;bottom:16px;width:280px;height:120px;background:#000;',
    'border:1px solid rgba(255,255,255,.3);box-shadow:0 0 0 1px #000,0 6px 18px rgba(0,0,0,.6)}',
    '.fs-nocameo .fs-ph,.fs-nocameo .fs-rows,.fs-nocameo .fs-foot{padding-right:0}',
    '@media (max-width:820px){.fs-ph,.fs-rows,.fs-foot{padding-right:0}',
    '.fs-cameo{position:static;display:block;margin:10px auto 0}}'
  ].join('');

  /* ---------- 对象池：粒子 / 奶渍 / 镜头上的奶糊，全部预分配，start 时只把计数清零 ---------- */
  var CAP = 1100, STAIN_CAP = 96, LENS_CAP = 16;
  var pX = new Float32Array(CAP), pY = new Float32Array(CAP), pVX = new Float32Array(CAP), pVY = new Float32Array(CAP);
  var pPX = new Float32Array(CAP), pPY = new Float32Array(CAP), pRot = new Float32Array(CAP), pVR = new Float32Array(CAP);
  var pSize = new Float32Array(CAP), pGrow = new Float32Array(CAP), pAge = new Float32Array(CAP), pLife = new Float32Array(CAP);
  var pA = new Float32Array(CAP);
  var pType = new Uint8Array(CAP);     // 0 牛奶 / 1 红肠段 / 2 溅起的小奶滴
  var pState = new Uint8Array(CAP);    // 0 飞行 / 1 落地停住
  var pBounce = new Uint8Array(CAP);   // 红肠弹了几下
  var pLens = new Uint8Array(CAP);     // 这一团最后糊在镜头上
  var FIELDS = [pX, pY, pVX, pVY, pPX, pPY, pRot, pVR, pSize, pGrow, pAge, pLife, pA, pType, pState, pBounce, pLens];
  var pCnt = 0;
  var sX = new Float32Array(STAIN_CAP), sW = new Float32Array(STAIN_CAP), sAge = new Float32Array(STAIN_CAP);
  var sN = 0, sHead = 0;
  var lX = new Float32Array(LENS_CAP), lY = new Float32Array(LENS_CAP), lR = new Float32Array(LENS_CAP);
  var lSeed = new Float32Array(LENS_CAP), lAge = new Float32Array(LENS_CAP);
  var lN = 0, lHead = 0;

  function emit(type, x, y, vx, vy, size, life, grow, lens) {
    if (pCnt >= CAP) return;
    var i = pCnt++;
    pX[i] = x; pY[i] = y; pVX[i] = vx; pVY[i] = vy; pPX[i] = x; pPY[i] = y;
    pRot[i] = Math.random() * TAU; pVR[i] = (Math.random() - 0.5) * 14;
    pSize[i] = size; pGrow[i] = grow; pAge[i] = 0; pLife[i] = life; pA[i] = 1;
    pType[i] = type; pState[i] = 0; pBounce[i] = 0; pLens[i] = lens ? 1 : 0;
  }
  function kill(i) {
    var j = --pCnt;
    if (i === j) return;
    for (var f = 0; f < FIELDS.length; f++) FIELDS[f][i] = FIELDS[f][j];
  }
  function addStain(x, w) {
    var k = sHead; sHead = (sHead + 1) % STAIN_CAP;
    if (sN < STAIN_CAP) sN++;
    sX[k] = x; sW[k] = w; sAge[k] = 0;
  }
  function addLens(st, x, y, r) {
    var k = lHead; lHead = (lHead + 1) % LENS_CAP;
    if (lN < LENS_CAP) lN++;
    lX[k] = clamp(x, 40, st.cw - 40); lY[k] = clamp(y, 40, st.ch - 60);
    lR[k] = clamp(r, 18 * st.g, 64 * st.g);
    lSeed[k] = Math.random() * TAU; lAge[k] = 0;
  }

  /* 红肠段：胶囊状小段，从画面中心偏下往上、往外飞 */
  function spawnSausage(st) {
    var g = st.g, a = rnd(-2.8, -0.34), sp = rnd(360, 1040) * g;
    emit(1, st.srcX + rnd(-30, 30) * g, st.srcY + rnd(-18, 18) * g,
      Math.cos(a) * sp, Math.sin(a) * sp * 0.92, rnd(15, 30) * g, 99, rnd(0.12, 0.45), false);
  }
  /* 牛奶：七成往上喷，三成朝镜头糊过来（越飞越大，少数最后糊在镜头上） */
  function spawnMilk(st, allowLens) {
    var g = st.g, a, sp;
    if (allowLens && Math.random() < 0.3) {
      a = rnd(0, TAU); sp = rnd(140, 520) * g;
      var lens = st.lensLeft > 0;
      if (lens) st.lensLeft--;
      emit(0, st.srcX + rnd(-24, 24) * g, st.srcY + rnd(-16, 16) * g, Math.cos(a) * sp, Math.sin(a) * sp * 0.7 - 120 * g,
        rnd(5, 9) * g, rnd(0.45, 0.9), rnd(5, 9), lens);
    } else {
      a = rnd(-2.9, -0.24); sp = rnd(260, 1150) * g;
      emit(0, st.srcX + rnd(-26, 26) * g, st.srcY + rnd(-18, 18) * g, Math.cos(a) * sp, Math.sin(a) * sp,
        rnd(3.5, 9) * g, rnd(2.2, 4.2), rnd(0.1, 0.7), false);
    }
  }
  function emitPhase(st, d, t) {
    var rm = 0, rs = 0;
    if (t >= T_SPRAY && t < T_BURST_END) { rm = 300; rs = 90; }
    else if (t >= T_BURST_END && t < T_SPRAY_END) { rm = 62; rs = 24; }
    st.emitMilk += rm * d; st.emitSausage += rs * d;
    while (st.emitMilk >= 1) { st.emitMilk -= 1; spawnMilk(st, t < T_SPRAY_END); }
    while (st.emitSausage >= 1) { st.emitSausage -= 1; spawnSausage(st); }
    if (!st.burst2 && t >= T_LAND) {            // 印章砸下时再溅一小股
      st.burst2 = true;
      for (var i = 0; i < 26; i++) spawnMilk(st, false);
      for (var j = 0; j < 12; j++) spawnSausage(st);
    }
  }

  function stepParticles(dt, st) {
    var grav = 1650 * st.g, gy = st.groundY, W = st.cw, H = st.ch, i = 0, type, r, s, sa, k;
    while (i < pCnt) {
      pAge[i] += dt;
      type = pType[i];
      if (pState[i] === 1) { i++; continue; }                 // 停住的红肠一直留着，直到 stop()
      pPX[i] = pX[i]; pPY[i] = pY[i];
      pVY[i] += grav * dt;
      pVX[i] -= pVX[i] * 0.35 * dt;
      pX[i] += pVX[i] * dt; pY[i] += pVY[i] * dt;
      pRot[i] += pVR[i] * dt;
      r = pSize[i] * (1 + pGrow[i] * pAge[i]);
      if (type === 1) {
        if (pVY[i] > 0 && pY[i] >= gy - r * 0.21) {           // 红肠落地：弹两下再停住
          pY[i] = gy - r * 0.21;
          if (pBounce[i] < 2) { pBounce[i]++; pVY[i] = -pVY[i] * 0.42; pVX[i] *= 0.55; pVR[i] *= 0.5; }
          else { pState[i] = 1; pVX[i] = 0; pVY[i] = 0; pVR[i] = 0; }
          i++;
        } else if (pX[i] < -90 || pX[i] > W + 90 || pY[i] > H + 90) kill(i);
        else i++;
      } else if (pGrow[i] > 2) {                              // 朝镜头糊过来的大团
        k = pAge[i] / pLife[i];
        pA[i] = 1 - k * k;
        if (pLens[i] && (k >= 1 || r > 58 * st.g)) { addLens(st, pX[i], pY[i], r * 0.8); kill(i); continue; }
        if (k >= 1) { kill(i); continue; }
        i++;
      } else if (pVY[i] > 0 && pY[i] >= gy) {                 // 牛奶落地：溅开 + 留奶渍
        if (type === 0) {
          addStain(pX[i], r * 6 + 10 * st.g);
          for (s = 0; s < 2 && pCnt < CAP - 4; s++) {
            sa = rnd(-2.6, -0.55);
            emit(2, pX[i], gy - 1, Math.cos(sa) * rnd(60, 260) * st.g, Math.sin(sa) * rnd(120, 380) * st.g,
              rnd(1.6, 3.6) * st.g, rnd(0.3, 0.6), 0, false);
          }
        }
        kill(i);
      } else if (pAge[i] >= pLife[i] || pX[i] < -90 || pX[i] > W + 90 || pY[i] > H + 90) kill(i);
      else i++;
    }
  }
  function stepStains(dt) { for (var i = 0; i < sN; i++) sAge[i] += dt; }
  function stepLens(dt, t) {
    for (var i = 0; i < lN; i++) {                            // 糊在镜头上的奶：缓慢、走走停停地往下滑
      lAge[i] += dt;
      lY[i] += (3 + 9 * Math.abs(Math.sin(t * 0.8 + lSeed[i])) + lAge[i] * 1.2) * dt;
      lR[i] *= 1 + 0.015 * dt;
    }
  }

  function drawSausage(c, x, y, rot, len, wid) {
    var hl = Math.max(0.5, len * 0.5 - wid * 0.5);
    c.save();
    c.translate(x, y); c.rotate(rot);
    c.beginPath();
    c.arc(hl, 0, wid * 0.5, -1.5708, 1.5708);
    c.arc(-hl, 0, wid * 0.5, 1.5708, 4.7124);
    c.closePath();
    c.fillStyle = '#b1241c'; c.fill();
    c.lineWidth = 1; c.strokeStyle = '#5c0f0b'; c.stroke();
    c.beginPath(); c.moveTo(-hl, -wid * 0.22); c.lineTo(hl, -wid * 0.22);
    c.strokeStyle = 'rgba(255,170,150,.55)'; c.lineWidth = Math.max(1, wid * 0.16); c.stroke();
    c.fillStyle = '#d9605a';
    c.beginPath(); c.arc(hl, 0, wid * 0.27, 0, TAU); c.fill();
    c.beginPath(); c.arc(-hl, 0, wid * 0.27, 0, TAU); c.fill();
    c.restore();
  }

  function drawScene(st) {
    var c = st.ctx, W = st.cw, H = st.ch, gy = st.groundY, g = st.g, i, r, x, y, w, a;
    c.setTransform(st.dpr, 0, 0, st.dpr, 0, 0);
    c.clearRect(0, 0, W, H);

    /* 画面底部一条地面线，线下压暗 */
    c.fillStyle = 'rgba(0,0,0,.55)';
    c.fillRect(0, gy, W, H - gy);
    c.fillStyle = 'rgba(255,255,255,.16)';
    c.fillRect(0, gy, W, 1);

    /* 奶渍：落地后慢慢摊开 */
    if (sN) {
      c.fillStyle = 'rgba(244,240,230,.5)';
      c.beginPath();
      for (i = 0; i < sN; i++) {
        w = sW[i] * (0.3 + 0.7 * Math.min(1, sAge[i] / 0.45));
        c.moveTo(sX[i] + w * 0.5, gy + 3);
        c.ellipse(sX[i], gy + 3, w * 0.5, Math.max(1.5, w * 0.09), 0, 0, TAU);
      }
      c.fill();
    }

    /* 牛奶拖尾：一次描边 */
    c.lineCap = 'round';
    c.lineWidth = 2.6 * g;
    c.strokeStyle = 'rgba(250,246,236,.36)';
    c.beginPath();
    for (i = 0; i < pCnt; i++) {
      if (pType[i] === 1 || pGrow[i] > 2 || pState[i] === 1) continue;
      c.moveTo(pPX[i], pPY[i]); c.lineTo(pX[i], pY[i]);
    }
    c.stroke();
    /* 牛奶液滴：先一层暗影，再一层奶白，各自一次填充 */
    c.fillStyle = 'rgba(96,88,82,.4)';
    c.beginPath();
    for (i = 0; i < pCnt; i++) {
      if (pType[i] === 1 || pGrow[i] > 2 || pState[i] === 1) continue;
      r = pSize[i] * (1 + pGrow[i] * pAge[i]) + 0.6;
      c.moveTo(pX[i] + 1.5 + r, pY[i] + 2);
      c.arc(pX[i] + 1.5, pY[i] + 2, r, 0, TAU);
    }
    c.fill();
    c.fillStyle = '#f7f3ea';
    c.beginPath();
    for (i = 0; i < pCnt; i++) {
      if (pType[i] === 1 || pGrow[i] > 2 || pState[i] === 1) continue;
      r = pSize[i] * (1 + pGrow[i] * pAge[i]);
      c.moveTo(pX[i] + r, pY[i]);
      c.arc(pX[i], pY[i], r, 0, TAU);
    }
    c.fill();

    /* 红肠段 */
    for (i = 0; i < pCnt; i++) {
      if (pType[i] !== 1) continue;
      r = Math.min(90 * g, pSize[i] * (1 + pGrow[i] * pAge[i]));
      drawSausage(c, pX[i], pY[i], pRot[i], r, r * 0.42);
    }

    /* 朝镜头糊过来的大团牛奶 */
    for (i = 0; i < pCnt; i++) {
      if (pType[i] !== 0 || pGrow[i] <= 2) continue;
      a = pA[i];
      if (a < 0.03) continue;
      r = pSize[i] * (1 + pGrow[i] * pAge[i]);
      x = pX[i]; y = pY[i];
      c.fillStyle = 'rgba(247,243,234,' + a.toFixed(2) + ')';
      c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
      c.fillStyle = 'rgba(255,255,255,' + (a * 0.5).toFixed(2) + ')';
      c.beginPath(); c.arc(x - r * 0.3, y - r * 0.3, r * 0.35, 0, TAU); c.fill();
    }

    /* 糊在镜头上的奶：边缘发虚，下面拖一道下滑的细痕 */
    for (i = 0; i < lN; i++) {
      a = Math.max(0.3, 0.85 - lAge[i] * 0.04);
      r = lR[i]; x = lX[i]; y = lY[i];
      /* 下滑拖出的奶痕：几团越往上越小的奶点 */
      c.fillStyle = 'rgba(246,242,232,' + (a * 0.34).toFixed(3) + ')';
      c.beginPath(); c.ellipse(x, y - r * 1.0, r * 0.34, r * 0.46, 0, 0, TAU); c.fill();
      c.fillStyle = 'rgba(246,242,232,' + (a * 0.24).toFixed(3) + ')';
      c.beginPath(); c.ellipse(x, y - r * 1.55, r * 0.2, r * 0.3, 0, 0, TAU); c.fill();
      c.fillStyle = 'rgba(246,242,232,' + (a * 0.15).toFixed(3) + ')';
      c.beginPath(); c.ellipse(x, y - r * 1.95, r * 0.11, r * 0.17, 0, 0, TAU); c.fill();
      var gr = c.createRadialGradient(x, y, r * 0.15, x, y, r);
      gr.addColorStop(0, 'rgba(253,251,246,' + a.toFixed(3) + ')');
      gr.addColorStop(0.7, 'rgba(248,244,236,' + (a * 0.82).toFixed(3) + ')');
      gr.addColorStop(1, 'rgba(244,240,232,0)');
      c.fillStyle = gr;
      c.beginPath();
      c.moveTo(x + r, y);
      c.ellipse(x, y, r, r * 1.2, 0, 0, TAU);
      c.fill();
      /* 旁边溅开的两小团 */
      c.fillStyle = 'rgba(250,247,240,' + (a * 0.7).toFixed(3) + ')';
      c.beginPath(); c.arc(x + r * 0.62, y + r * 0.42, r * 0.3, 0, TAU); c.fill();
      c.beginPath(); c.arc(x - r * 0.55, y + r * 0.6, r * 0.22, 0, TAU); c.fill();
    }
  }

  /* ---------- 蚁人隧道彩蛋 ---------- */
  /* 画进任意 2D 画布的 (x, y, w, h) 矩形，t 为秒。
     紫色 / 绿色隧道（放射状透视线 + 旋转），一个很小的蚁人剪影在跑，后面追着紫薯或黄瓜（每 6 秒换一次）。 */
  function tunnelCameo(ctx, x, y, w, h, t) {
    if (!ctx || !(w > 0) || !(h > 0)) return;
    var seg = Math.floor(t / 6) % 2;                 // 0 紫薯 / 1 黄瓜
    var green = seg === 1;
    var cx = x + w * 0.5, cy = y + h * 0.44;
    var R = Math.sqrt(w * w + h * h) * 0.5, u = h / 120;
    var rot = t * 0.8, i, k, a, rr, px, py, f;
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();

    var g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
    if (green) { g.addColorStop(0, '#e9ffe6'); g.addColorStop(0.22, '#7fe08e'); g.addColorStop(0.6, '#17702f'); g.addColorStop(1, '#031207'); }
    else { g.addColorStop(0, '#f3e6ff'); g.addColorStop(0.22, '#b98cff'); g.addColorStop(0.6, '#5a1f9a'); g.addColorStop(1, '#10031c'); }
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);

    /* 透视环：八边形截面，一边旋转一边朝镜头涌来 */
    ctx.lineWidth = Math.max(1, 1.2 * u);
    for (i = 0; i < 6; i++) {
      f = (i / 6 + t * 0.6) % 1;
      rr = R * (0.05 + f * f * 1.1);
      ctx.strokeStyle = (green ? 'rgba(190,255,200,' : 'rgba(225,190,255,') + (0.12 + f * 0.4).toFixed(3) + ')';
      ctx.beginPath();
      for (k = 0; k <= 8; k++) {
        a = rot + k * Math.PI / 4;
        px = cx + Math.cos(a) * rr; py = cy + Math.sin(a) * rr;
        if (k) ctx.lineTo(px, py); else ctx.moveTo(px, py);
      }
      ctx.stroke();
    }
    /* 放射线 */
    ctx.strokeStyle = green ? 'rgba(200,255,210,.24)' : 'rgba(230,200,255,.24)';
    ctx.beginPath();
    for (k = 0; k < 16; k++) {
      a = rot * 0.6 + k * Math.PI / 8;
      ctx.moveTo(cx + Math.cos(a) * R * 0.08, cy + Math.sin(a) * R * 0.08);
      ctx.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
    }
    ctx.stroke();
    /* 窗口四周压暗，像一段监控 */
    var vg = ctx.createRadialGradient(cx, cy, R * 0.35, cx, cy, R);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.55)');
    ctx.fillStyle = vg;
    ctx.fillRect(x, y, w, h);

    /* 追兵：在蚁人和镜头之间，所以更大，压在画面下半 */
    var bob = Math.sin(t * 9) * 2.2 * u, lunge = 1 + 0.08 * Math.sin(t * 5.3);
    ctx.save();
    ctx.translate(cx - w * 0.06 + Math.sin(t * 1.7) * 5 * u, cy + h * 0.3 + bob);
    ctx.rotate(Math.sin(t * 7) * 0.14);
    ctx.scale(lunge, 2 - lunge);
    var cl, cw;
    if (green) {                                     // 黄瓜：长条带刺
      cl = 30 * u; cw = 9 * u;
      ctx.beginPath();
      ctx.moveTo(-cl, 0);
      ctx.bezierCurveTo(-cl, -cw * 1.3, cl, -cw * 1.3, cl, 0);
      ctx.bezierCurveTo(cl, cw * 1.3, -cl, cw * 1.3, -cl, 0);
      ctx.fillStyle = '#2f8f3e'; ctx.fill();
      ctx.lineWidth = 1.5 * u; ctx.strokeStyle = '#06210c'; ctx.stroke();
      ctx.strokeStyle = 'rgba(190,240,170,.55)'; ctx.lineWidth = 1.2 * u;
      ctx.beginPath(); ctx.moveTo(-cl * 0.7, -cw * 0.35); ctx.lineTo(cl * 0.7, -cw * 0.35); ctx.stroke();
      ctx.fillStyle = '#0d3a17';
      for (k = -3; k <= 3; k++) {
        ctx.beginPath(); ctx.arc(k * cl * 0.24, (k % 2 ? 1 : -1) * cw * 0.3, 1.3 * u, 0, TAU); ctx.fill();
      }
    } else {                                         // 紫薯：两头尖的纺锤
      cl = 24 * u; cw = 13 * u;
      ctx.beginPath();
      ctx.moveTo(-cl, 0);
      ctx.quadraticCurveTo(0, -cw * 1.5, cl, 0);
      ctx.quadraticCurveTo(0, cw * 1.5, -cl, 0);
      ctx.fillStyle = '#6d34b0'; ctx.fill();
      ctx.lineWidth = 1.5 * u; ctx.strokeStyle = '#16072a'; ctx.stroke();
      ctx.fillStyle = 'rgba(30,10,55,.6)';
      for (k = 0; k < 5; k++) {
        ctx.beginPath(); ctx.arc(Math.cos(k * 2.4) * cl * 0.5, Math.sin(k * 2.4) * cw * 0.4, 1.6 * u, 0, TAU); ctx.fill();
      }
    }
    ctx.restore();

    /* 蚁人：很小的剪影，腿和手臂交替摆动 */
    var sw = Math.sin(t * 19), s = 1.15 * u;
    ctx.save();
    ctx.translate(cx + Math.sin(t * 2.6) * 4 * u, cy + 6 * u - Math.abs(sw) * 1.6 * u);
    ctx.fillStyle = '#07060a'; ctx.strokeStyle = '#07060a';
    ctx.lineCap = 'round'; ctx.lineWidth = 1.5 * s;
    ctx.beginPath();
    ctx.moveTo(-1.2 * s, 3 * s); ctx.lineTo(-1.2 * s + sw * 3.2 * s, 8.5 * s);
    ctx.moveTo(1.2 * s, 3 * s); ctx.lineTo(1.2 * s - sw * 3.2 * s, 8.5 * s);
    ctx.moveTo(-2 * s, -1.5 * s); ctx.lineTo(-5 * s, 1.5 * s - sw * 2.2 * s);
    ctx.moveTo(2 * s, -1.5 * s); ctx.lineTo(5 * s, 1.5 * s + sw * 2.2 * s);
    ctx.stroke();
    ctx.beginPath(); ctx.ellipse(0, 0.5 * s, 2.6 * s, 3.6 * s, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(0, -4.6 * s, 2.5 * s, 0, TAU); ctx.fill();
    ctx.lineWidth = 1 * s;
    ctx.beginPath();
    ctx.moveTo(-1 * s, -6.5 * s); ctx.lineTo(-3.2 * s, -10 * s);
    ctx.moveTo(1 * s, -6.5 * s); ctx.lineTo(3.2 * s, -10 * s);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  /* ---------- DOM ---------- */
  var state = null, doneCbs = [];

  function el(tag, cls, parent, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  function flashCurve(u, dur, peak) {
    if (u < 0 || u > dur) return 0;
    var k = 1 - u / dur;
    return peak * k * k;
  }

  function build(host, info) {
    var st = {
      t: 0, host: host, info: info, confirmed: false, btnReady: false, statsRefreshed: false,
      emitMilk: 0, emitSausage: 0, burst2: false, lensLeft: 12, rows: [], rowVals: [],
      w: 0, h: 0, cw: 0, ch: 0, dpr: 1, g: 1, srcX: 0, srcY: 0, groundY: 0, panelScale: 1
    };
    var style = document.createElement('style');
    style.textContent = CSS;
    (document.head || document.getElementsByTagName('head')[0]).appendChild(style);
    st.style = style;

    var root = el('div', 'fs-root');
    st.root = root;
    var stage = el('div', 'fs-stage', root);
    st.stage = stage;
    st.red = el('div', 'fs-red', stage);
    st.canvas = el('canvas', 'fs-canvas', stage);
    st.flash = el('div', 'fs-flash', stage);
    st.sub = el('div', 'fs-sub', stage);
    el('div', 'fs-who', st.sub, info.byName ? String(info.byName) : '？？？');
    el('div', 'fs-line', st.sub, info.line ? String(info.line) : '');
    st.stamp = el('div', 'fs-stamp', stage);
    el('div', 'fs-sin', st.stamp, '你已被配');
    el('div', 'fs-ss', st.stamp, '\u2014\u2014' + (info.byName ? String(info.byName) : '它') + ' 配的');

    var panel = el('div', 'fs-panel', root);
    st.panel = panel;
    el('div', 'fs-ph', panel, '67 超市 · 夜班事故记录');
    var box = el('div', 'fs-rows', panel);
    var defs = statRows(info, info.stats), i;
    for (i = 0; i < defs.length; i++) {
      var row = el('div', 'fs-row', box);
      el('span', 'k', row, defs[i][0]);
      st.rowVals.push(el('span', 'v', row, defs[i][1]));
      st.rows.push(row);
    }
    var foot = el('div', 'fs-foot', panel);
    st.btn = el('button', 'fs-btn', foot, '回到上一个时段重试');
    st.btn.type = 'button';
    st.btn.disabled = true;
    st.btn.style.visibility = 'hidden';
    el('div', 'fs-hint', foot, '点击，或按 E / Enter');
    if (info.cameo === true) {
      st.cameoDpr = Math.min(window.devicePixelRatio || 1, 2);
      st.cameo = el('canvas', 'fs-cameo', panel);
      st.cameo.width = Math.round(280 * st.cameoDpr);
      st.cameo.height = Math.round(120 * st.cameoDpr);
      st.cameoCtx = st.cameo.getContext('2d');
    } else panel.className += ' fs-nocameo';

    document.body.appendChild(root);
    root.style.display = 'block';
    st.btn.addEventListener('click', onBtnClick);
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('resize', onResize);
    layout(st);
    paintDom(st, 0);
    return st;
  }

  function layout(st) {
    var w = window.innerWidth, h = window.innerHeight;
    var cw = w + MARGIN * 2, ch = h + MARGIN * 2;
    var dpr = Math.min(window.devicePixelRatio || 1, 1.25);
    if (cw * ch * dpr * dpr > 2600000) dpr = Math.sqrt(2600000 / (cw * ch));
    st.w = w; st.h = h; st.cw = cw; st.ch = ch; st.dpr = dpr;
    st.canvas.width = Math.round(cw * dpr);
    st.canvas.height = Math.round(ch * dpr);
    st.ctx = st.canvas.getContext('2d');
    st.g = clamp(h / 800, 0.6, 1.5);
    st.srcX = cw * 0.5; st.srcY = ch * 0.5 + ch * 0.14;      // 画面中心偏下
    st.groundY = ch - MARGIN - 34 * st.g;                   // 画面底部一条地面线
    /* 面板按可用高度缩放，保证不压到印章 */
    var sh = (st.stamp.offsetHeight || 0) * 0.9925 + (st.stamp.offsetWidth || 0) * 0.1219;   // 印章转了 7°，按外接高度算
    var avail = h * 0.47 - sh * 0.5 - 10;
    st.panelScale = clamp(avail / (st.panel.offsetHeight || 1), 0.5, 1);
  }

  function refreshStats(st) {
    var h = st.host, s;
    if (!h || typeof h.stats !== 'function') return;
    try { s = h.stats(); } catch (e) { return; }
    if (!s || typeof s !== 'object') return;
    var rows = statRows(st.info, s);
    for (var i = 0; i < rows.length && i < st.rowVals.length; i++) st.rowVals[i].textContent = rows[i][1];
  }

  function paintDom(st, t) {
    var land = T_LAND - T_STAMP, u, k, e, i;
    /* 红色暗角：开场迅速压下来，之后缓慢呼吸 */
    st.red.style.opacity = (Math.min(1, t / 0.15) * (0.86 + 0.14 * Math.sin(t * 2.1))).toFixed(3);
    /* 白闪：开场一次短促的；印章落地时再补一次更短的 */
    st.flash.style.opacity = Math.min(1, flashCurve(t - T_FLASH, 0.2, 1) + flashCurve(t - T_LAND, 0.14, 0.4)).toFixed(3);
    /* 抖动：越靠后越弱；印章落地补一次冲击。镜头同时缓缓逼近 */
    var imp = t >= T_LAND ? 26 * st.g * Math.exp(-(t - T_LAND) * 9) : 0;
    var amp = (20 * Math.exp(-t * 0.55) + imp) * st.g;
    st.stage.style.transform = 'translate3d(' + (amp * Math.sin(t * 61.7)).toFixed(1) + 'px,' +
      (amp * Math.cos(t * 53.3)).toFixed(1) + 'px,0) scale(' + (1 + 0.05 * Math.min(1, t / T_STAMP)).toFixed(4) + ')';

    /* 角色台词 */
    u = t - T_SUB;
    if (u < 0) st.sub.style.opacity = '0';
    else {
      k = Math.min(1, u / 0.35); e = 1 - (1 - k) * (1 - k);
      st.sub.style.opacity = (e * (t > T_STAMP ? 0.82 : 1)).toFixed(3);
      st.sub.style.transform = 'translateX(-50%) scale(' + (1.16 - 0.16 * e).toFixed(3) + ')';
    }

    /* 「你已被配」印章：加速砸下，落地后回弹一次 */
    u = t - T_STAMP;
    if (u < 0) st.stamp.style.opacity = '0';
    else {
      if (u < land) { k = u / land; e = 3.4 - 2.4 * k * k; }
      else { k = u - land; e = 1 + 0.2 * Math.exp(-7 * k) * Math.cos(22 * k); }
      st.stamp.style.opacity = Math.min(1, u / 0.04).toFixed(3);
      st.stamp.style.transform = 'translate(-50%,-50%) rotate(-7deg) scale(' + e.toFixed(3) + ')';
    }

    /* 结算面板 */
    u = t - T_PANEL;
    if (u < 0) st.panel.style.opacity = '0';
    else {
      k = Math.min(1, u / 0.45); e = 1 - Math.pow(1 - k, 3);
      st.panel.style.opacity = e.toFixed(3);
      st.panel.style.transform = 'translate(-50%,' + ((1 - e) * 46).toFixed(1) + 'px) scale(' + st.panelScale.toFixed(3) + ')';
    }
    for (i = 0; i < st.rows.length; i++) {
      u = t - (T_ROW + i * ROW_GAP);
      if (u < 0) { st.rows[i].style.opacity = '0'; continue; }
      k = Math.min(1, u / 0.25); e = 1 - (1 - k) * (1 - k);
      st.rows[i].style.opacity = e.toFixed(3);
      st.rows[i].style.transform = 'translateX(' + ((1 - e) * -14).toFixed(1) + 'px)';
    }
    u = t - T_BTN;
    if (u < 0) { st.btn.style.opacity = '0'; st.btn.style.visibility = 'hidden'; }
    else {
      st.btn.style.visibility = 'visible';
      st.btn.style.opacity = Math.min(1, u / 0.25).toFixed(3);
    }
    if (!st.btnReady && t >= T_BTN_READY) { st.btnReady = true; st.btn.disabled = false; }
  }

  function drawCameo(st, t) {
    if (!st.cameoCtx || t < T_PANEL) return;
    var c = st.cameoCtx;
    c.setTransform(st.cameoDpr, 0, 0, st.cameoDpr, 0, 0);
    c.clearRect(0, 0, 280, 120);
    tunnelCameo(c, 0, 0, 280, 120, t);
  }

  /* ---------- 交互 ---------- */
  function confirm() {
    var st = state;
    if (!st || st.confirmed || !st.btnReady) return;
    st.confirmed = true;
    st.btn.disabled = true;
    try { if (st.host && typeof st.host.retry === 'function') st.host.retry(); }
    catch (e) { if (window.console) console.error('[failShow] host.retry() 抛错', e); }
    if (state === st) stop();                      // 读档前先把演出清干净
    var cbs = doneCbs.slice();
    for (var i = 0; i < cbs.length; i++) {
      try { cbs[i](); }
      catch (e2) { if (window.console) console.error('[failShow] onDone 回调抛错', e2); }
    }
  }
  function onBtnClick() { confirm(); }
  function onKeyDown(e) {
    var st = state;
    if (!st || st.confirmed || !st.btnReady) return;
    var k = e.key, code = e.keyCode || e.which;
    if (k === 'e' || k === 'E' || k === 'Enter' || code === 69 || code === 13) {
      e.preventDefault(); e.stopPropagation();
      confirm();
    }
  }
  function onResize() { if (state) layout(state); }

  /* ---------- 对外接口 ---------- */
  function start(host, info) {
    stop();
    pCnt = 0; sN = 0; sHead = 0; lN = 0; lHead = 0;
    state = build(host || {}, info || {});
  }
  function update(dt) {
    var st = state;
    if (!st) return;
    var d = dt > 0 ? Math.min(dt, 0.1) : 0;
    var t = (st.t += d);
    if (!st.statsRefreshed && t >= T_PANEL) { st.statsRefreshed = true; refreshStats(st); }
    emitPhase(st, d, t);
    stepParticles(d, st);
    stepStains(d);
    stepLens(d, t);
    drawScene(st);
    drawCameo(st, t);
    paintDom(st, t);
  }
  function stop() {
    var st = state;
    if (!st) return;
    state = null;
    window.removeEventListener('keydown', onKeyDown, true);
    window.removeEventListener('resize', onResize);
    if (st.btn) st.btn.removeEventListener('click', onBtnClick);
    if (st.root && st.root.parentNode) st.root.parentNode.removeChild(st.root);
    if (st.style && st.style.parentNode) st.style.parentNode.removeChild(st.style);
    pCnt = 0; sN = 0; sHead = 0; lN = 0; lHead = 0;
  }
  function onDone(cb) { if (typeof cb === 'function') doneCbs.push(cb); }

  NS.failShow = {
    start: start,
    update: update,
    active: function () { return !!state; },
    stop: stop,
    onDone: onDone,
    tunnelCameo: tunnelCameo
  };
})();
