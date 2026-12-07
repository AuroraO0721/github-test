/* 夜班 · 火箭浣熊：角色模型与动画 —— 低面数写实恐怖风格
   直立双足浣熊，约 0.93m 高：头偏大、黑色眼罩面罩、白色口鼻、环纹蓬松大尾巴、背心背带。
   全部几何与贴图都在运行时用代码生成，不依赖任何外部资源。

   用法：
     var R = NS.makeRocket({ scale: 1 });
     scene.add(R.group);
     R.animate(dt, { anim:'walk', speed:1.4, t:0, beat:0.5, talk:0, look:0 });

   约定：模型朝 +Z（脸在 +Z），原点在脚底中心，站在 y = 0。 */
(function () {
  'use strict';
  var NS = (window.NS = window.NS || {});
  var THREE = window.THREE;

  /* ==================== 小工具 ==================== */
  function mk(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function rng(seed) { var s = seed >>> 0; return function () { s = (Math.imul(s, 1664525) + 1014525405) >>> 0; return s / 4294967296; }; }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(t) { return t * t * (3 - 2 * t); }
  function ease(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }

  /* 材质走 NS.lam（逐像素 Phong、关高光），另加 flatShading 做低面数硬边 */
  function mat(p) {
    p.flatShading = true;
    return NS.lam ? NS.lam(p) : new THREE.MeshPhongMaterial(p);
  }

  /* ==================== 贴图 ==================== */
  var FUR = '#6e6558';          /* 毛色 */
  var FUR_D = '#4b443a';        /* 四肢的深毛 */
  var CREAM = '#d9cfb9';        /* 口鼻 / 内耳 */

  /* 在一块底色上画毛：色斑 + 顺着毛流的短划痕 */
  function paintFur(g, w, h, base, seed, n) {
    var r = rng(seed), i;
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (i = 0; i < n * 0.16; i++) {
      var x = r() * w, y = r() * h, rad = 3 + r() * 12;
      g.fillStyle = r() < 0.6 ? 'rgba(20,16,12,0.05)' : 'rgba(226,218,200,0.04)';
      g.beginPath(); g.ellipse(x, y, rad, rad * 0.7, r() * 3.14, 0, 6.283); g.fill();
    }
    for (i = 0; i < n; i++) {
      var x2 = r() * w, y2 = r() * h, len = 2 + r() * 6, a = -1.5708 + (r() - 0.5) * 1.3;
      g.strokeStyle = r() < 0.5 ? 'rgba(26,21,16,0.17)' : 'rgba(226,218,202,0.12)';
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(x2, y2); g.lineTo(x2 + Math.cos(a) * len, y2 + Math.sin(a) * len); g.stroke();
    }
  }

  /* 身体的毛：灰度细节图，颜色交给材质的 color */
  function furTex() {
    var W = 256, H = 256, c = mk(W, H), g = c.getContext('2d');
    paintFur(g, W, H, '#ffffff', 9137, 1400);
    var t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(2.4, 2.4);
    t.anisotropy = 4;
    return t;
  }

  /* 脸：把面罩斑块、眼睛直接画在头部球面的一块贴片上，贴片网格与头球对齐，接缝几乎看不出来。
     头部球心为原点，phi = pi/2 是正前方 (+Z)，theta 从顶端往下数。 */
  var FACE_PHI0 = 0.3927, FACE_PHI_LEN = 2.3563;      /* 贴片的经度范围：6 格 × 0.3927 */
  var FACE_TH0 = 0.7854, FACE_TH_LEN = 1.0472;        /* 贴片的纬度范围：4 格 × 0.2618 */
  function fx(off) { return (0.5 + off / FACE_PHI_LEN) * 512; }   /* off：偏离正前方多少弧度 */
  function fy(th) { return (th - FACE_TH0) / FACE_TH_LEN * 256; }

  function faceTex() {
    var W = 512, H = 256, c = mk(W, H), g = c.getContext('2d');
    paintFur(g, W, H, FUR, 4242, 900);

    /* 眼罩：两侧下垂的黑斑 */
    function maskPath(s) {
      g.beginPath();
      g.moveTo(fx(s * 0.24), fy(1.18));
      g.bezierCurveTo(fx(s * 0.46), fy(1.13), fx(s * 0.70), fy(1.17), fx(s * 0.80), fy(1.26));
      g.bezierCurveTo(fx(s * 0.86), fy(1.40), fx(s * 0.79), fy(1.60), fx(s * 0.62), fy(1.68));
      g.bezierCurveTo(fx(s * 0.45), fy(1.72), fx(s * 0.29), fy(1.60), fx(s * 0.22), fy(1.44));
      g.bezierCurveTo(fx(s * 0.18), fy(1.32), fx(s * 0.19), fy(1.22), fx(s * 0.24), fy(1.18));
      g.closePath();
    }
    [1, -1].forEach(function (s) {
      maskPath(s);
      var gr = g.createLinearGradient(fx(s * 0.1), fy(0.95), fx(s * 0.9), fy(1.85));
      gr.addColorStop(0, '#1b1820'); gr.addColorStop(0.55, '#121016'); gr.addColorStop(1, '#191519');
      g.fillStyle = gr; g.fill();
      g.strokeStyle = 'rgba(10,8,12,0.85)'; g.lineWidth = 3; g.stroke();
    });

    /* 眼睛：眼白 + 虹膜 + 瞳孔 + 高光 */
    function eye(off, th) {
      var x = fx(off), y = fy(th);
      g.fillStyle = 'rgba(24,19,15,0.92)';
      g.beginPath(); g.ellipse(x, y, 49, 44, 0, 0, 6.283); g.fill();
      g.fillStyle = '#cabfa4';
      g.beginPath(); g.ellipse(x, y, 34, 30, 0, 0, 6.283); g.fill();
      g.fillStyle = '#2a1a0b';
      g.beginPath(); g.ellipse(x, y + 1, 29, 30, 0, 0, 6.283); g.fill();
      g.fillStyle = '#070508';
      g.beginPath(); g.ellipse(x, y + 2, 13, 15, 0, 0, 6.283); g.fill();
      g.fillStyle = '#ffffff';
      g.beginPath(); g.ellipse(x - 13, y - 12, 7, 6, 0, 0, 6.283); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.5)';
      g.beginPath(); g.ellipse(x + 12, y + 14, 3.2, 2.8, 0, 0, 6.283); g.fill();
    }
    eye(0.46, 1.36); eye(-0.46, 1.36);

    /* 额头的深色毛，往下渐变 */
    var fg = g.createLinearGradient(0, 0, 0, 48);
    fg.addColorStop(0, 'rgba(30,26,22,0.38)'); fg.addColorStop(1, 'rgba(30,26,22,0)');
    g.fillStyle = fg; g.fillRect(0, 0, W, 48);

    var t = new THREE.CanvasTexture(c);
    t.flipY = false;                 /* v=0 对应贴片上沿（额头） */
    t.anisotropy = 4;
    return t;
  }

  /* 尾巴：一条 512 高的环纹带，每节尾巴取其中一段，环纹正好落在节与节之间 */
  function tailTex(rings) {
    var W = 64, H = 512, c = mk(W, H), g = c.getContext('2d'), ph = H / rings, i;
    for (i = 0; i < rings; i++) {
      var y0 = i * ph, gr = g.createLinearGradient(0, y0, 0, y0 + ph);
      gr.addColorStop(0.00, '#b7ae9a');
      gr.addColorStop(0.26, '#a49a86');
      gr.addColorStop(0.46, '#3c352d');
      gr.addColorStop(0.68, '#2b261f');
      gr.addColorStop(0.88, '#988e7b');
      gr.addColorStop(1.00, '#b7ae9a');
      g.fillStyle = gr; g.fillRect(0, y0, W, ph);
    }
    /* 毛流 */
    var r = rng(777), k;
    for (k = 0; k < 900; k++) {
      var x = r() * W, y = r() * H, len = 2 + r() * 7;
      g.strokeStyle = r() < 0.5 ? 'rgba(20,16,12,0.20)' : 'rgba(232,226,210,0.13)';
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 2, y + len); g.stroke();
    }
    var t = new THREE.CanvasTexture(c);
    t.anisotropy = 4;
    return t;
  }

  /* 辣条包装：红底白标签 */
  function snackTex() {
    var W = 128, H = 96, c = mk(W, H), g = c.getContext('2d');
    g.fillStyle = '#a8231b'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#7d1710'; g.fillRect(0, 0, W, 9); g.fillRect(0, H - 9, W, 9);
    g.fillStyle = 'rgba(255,255,255,0.10)'; g.fillRect(0, 12, W, 4);
    g.fillStyle = '#efe3cd'; g.fillRect(11, 24, W - 22, 48);
    g.strokeStyle = '#8d1a12'; g.lineWidth = 3; g.strokeRect(11, 24, W - 22, 48);
    g.fillStyle = '#a8231b'; g.font = '700 30px "Microsoft YaHei","PingFang SC","Noto Sans SC",sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('辣条', W / 2, 48);
    g.fillStyle = 'rgba(0,0,0,0.35)';
    for (var i = 0; i < 7; i++) g.fillRect(18 + i * 13, 82, 8, 4);
    var t = new THREE.CanvasTexture(c);
    t.anisotropy = 4;
    return t;
  }

  /* 把一段几何的 v 坐标重映射到贴图的一段（尾巴分节取环纹） */
  function remapV(geo, v0, v1) {
    var uv = geo.attributes.uv;
    if (!uv) return;
    for (var i = 0; i < uv.count; i++) uv.setY(i, v0 + uv.getY(i) * (v1 - v0));
    uv.needsUpdate = true;
  }

  /* ==================== 尺寸 ==================== */
  var HIP_Y = 0.37;          /* 胯高 */
  var THIGH = 0.15, SHIN = 0.145;
  var ANKLE_Y = HIP_Y - THIGH - SHIN;      /* 0.075 */
  var SHOULDER_Y = 0.28;     /* 肩（相对胯） */
  var UPPER = 0.145, FORE = 0.135;
  var HEAD_Y = 0.78;         /* 头心（相对原点） */
  var HEAD_R = 0.118;
  var TAIL_N = 7, TAIL_L = 0.068;
  var TAIL_R = [0.032, 0.052, 0.062, 0.058, 0.047, 0.034, 0.020, 0.007];

  /* ==================== 模型 ==================== */
  NS.makeRocket = function (opts) {
    opts = opts || {};
    var SC = opts.scale || 1;

    var texFur = furTex(), texFace = faceTex(), texTail = tailTex(TAIL_N), texSnack = snackTex();

    var mFur = mat({ color: 0x6e6558, map: texFur });
    var mDark = mat({ color: 0x574e42, map: texFur });
    var mCream = mat({ color: 0xe6dcc6, map: texFur });
    var mFace = mat({ color: 0xffffff, map: texFace });
    var mTail = mat({ color: 0xffffff, map: texTail });
    var mNose = mat({ color: 0x0d0b0e });
    var mMouth = mat({ color: 0x140a0a });
    var mClaw = mat({ color: 0xb9ad97 });
    var mVest = mat({ color: 0x472c22, map: texFur });
    var mStrap = mat({ color: 0x241812 });
    var mSnack = mat({ color: 0xa8231b });
    var mSnackLbl = mat({ color: 0xffffff, map: texSnack });

    var group = new THREE.Group();
    var body = new THREE.Group();                       /* 起伏 / 前倾 / 扭转 / 侧倾 */
    var hips = new THREE.Group(); hips.position.y = HIP_Y;
    var torso = new THREE.Group();
    hips.add(torso); body.add(hips); group.add(body);

    /* ---------- 躯干 ---------- */
    var pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.13, 0.145), mFur);
    pelvis.position.y = 0.055; torso.add(pelvis);
    var chest = new THREE.Mesh(new THREE.BoxGeometry(0.215, 0.175, 0.155), mFur);
    chest.position.y = 0.185; torso.add(chest);
    var yoke = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.065, 0.15), mFur);
    yoke.position.y = 0.285; torso.add(yoke);
    var ruff = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 6), mCream);
    ruff.scale.set(1.05, 0.55, 0.9); ruff.position.y = 0.312; torso.add(ruff);
    var neck = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.05, 0.07, 8), mDark);
    neck.position.y = 0.315; torso.add(neck);

    /* 背心：前襟两片 + 后背 + 肩带 + 腰带 */
    var bib = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.21, 0.018), mVest);
    bib.position.set(0, 0.175, 0.086); torso.add(bib);
    [-1, 1].forEach(function (sd) {
      var strap = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.08, 0.15), mStrap);
      strap.position.set(sd * 0.052, 0.298, 0); torso.add(strap);
      var trim = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.21, 0.022), mStrap);
      trim.position.set(sd * 0.086, 0.175, 0.086); torso.add(trim);
    });
    var back = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.21, 0.015), mVest);
    back.position.set(0, 0.19, -0.084); torso.add(back);
    var belt = new THREE.Mesh(new THREE.BoxGeometry(0.205, 0.024, 0.16), mStrap);
    belt.position.y = 0.128; torso.add(belt);

    /* ---------- 头 ---------- */
    var head = new THREE.Group(); head.position.y = HEAD_Y - HIP_Y; torso.add(head);
    var shell = new THREE.Group(); shell.scale.set(1, 0.96, 0.96); head.add(shell);
    var skull = new THREE.Mesh(new THREE.SphereGeometry(HEAD_R, 16, 12), mFur);
    shell.add(skull);
    /* 脸：与头球同一张网格的贴片，半径略大 1.5mm，接缝几乎看不出来 */
    var face = new THREE.Mesh(new THREE.SphereGeometry(HEAD_R + 0.0015, 16, 12,
      FACE_PHI0, FACE_PHI_LEN, FACE_TH0, FACE_TH_LEN), mFace);
    shell.add(face);

    /* 口鼻 */
    var muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.040, 10, 7), mCream);
    muzzle.scale.set(1.15, 0.78, 0.95); muzzle.position.set(0, -0.040, 0.096); shell.add(muzzle);
    var nose = new THREE.Mesh(new THREE.SphereGeometry(0.017, 8, 6), mNose);
    nose.scale.set(1.3, 0.9, 0.85); nose.position.set(0, -0.006, 0.120); shell.add(nose);

    /* 嘴：下颌可以转开，露出黑洞 */
    var jawG = new THREE.Group(); jawG.position.set(0, -0.066, 0.074); shell.add(jawG);
    var jaw = new THREE.Mesh(new THREE.SphereGeometry(0.028, 9, 6), mCream);
    jaw.scale.set(0.95, 0.42, 0.9); jaw.position.set(0, -0.004, 0.010); jawG.add(jaw);
    var cavity = new THREE.Mesh(new THREE.SphereGeometry(0.032, 9, 6), mMouth);
    cavity.scale.set(1.05, 0.5, 0.7); cavity.position.set(0, -0.060, 0.088); shell.add(cavity);
    var fang = new THREE.Mesh(new THREE.ConeGeometry(0.004, 0.013, 4), mClaw);
    fang.position.set(-0.011, -0.050, 0.098); fang.rotation.x = 0.2; shell.add(fang);
    var fang2 = fang.clone(); fang2.position.x = 0.013; shell.add(fang2);

    /* 耳朵：圆的，外面深毛、内耳浅色 */
    var earL = new THREE.Group(), earR = new THREE.Group();
    [[earL, -1], [earR, 1]].forEach(function (pair) {
      var e = pair[0], sd = pair[1];
      e.position.set(sd * 0.072, 0.072, -0.004);
      e.rotation.z = -sd * 0.30;
      var out = new THREE.Mesh(new THREE.SphereGeometry(0.053, 10, 7), mDark);
      out.scale.set(1, 1.02, 0.42); e.add(out);
      var inn = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 6), mCream);
      inn.scale.set(0.82, 0.86, 0.4); inn.position.z = 0.016; e.add(inn);
      head.add(e);
    });

    /* ---------- 手臂 ---------- */
    function makeArm(sd) {
      var arm = new THREE.Group();
      arm.position.set(sd * 0.125, SHOULDER_Y, 0);
      var up = new THREE.Mesh(new THREE.CylinderGeometry(0.043, 0.035, UPPER, 8), mDark);
      up.position.y = -UPPER / 2; arm.add(up);
      var elbow = new THREE.Group(); elbow.position.y = -UPPER; arm.add(elbow);
      var fo = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.028, FORE, 8), mDark);
      fo.position.y = -FORE / 2; elbow.add(fo);
      var wrist = new THREE.Group(); wrist.position.y = -FORE; elbow.add(wrist);
      var palm = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.062, 0.032), mFur);
      palm.position.y = -0.028; wrist.add(palm);
      /* 三根手指的爪 + 一根拇指 */
      for (var i = -1; i <= 1; i++) {
        var c = new THREE.Mesh(new THREE.ConeGeometry(0.007, 0.036, 4), mClaw);
        c.position.set(i * 0.017, -0.075, 0.012); c.rotation.x = Math.PI; c.rotation.z = -i * 0.16;
        wrist.add(c);
      }
      var thumb = new THREE.Mesh(new THREE.ConeGeometry(0.0065, 0.028, 4), mClaw);
      thumb.position.set(-sd * 0.026, -0.06, 0.016); thumb.rotation.set(Math.PI, 0, sd * 0.9);
      wrist.add(thumb);
      arm.userData.elbow = elbow; arm.userData.wrist = wrist;
      return arm;
    }
    var armL = makeArm(-1), armR = makeArm(1);
    torso.add(armL); torso.add(armR);
    var elbowL = armL.userData.elbow, elbowR = armR.userData.elbow;
    var wristL = armL.userData.wrist, wristR = armR.userData.wrist;

    /* 右手里那包辣条 */
    var held = new THREE.Group();
    held.position.set(0, -0.078, 0.014);
    var pack = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.086, 0.016), mSnack);
    held.add(pack);
    var lbl = new THREE.Mesh(new THREE.PlaneGeometry(0.042, 0.05), mSnackLbl);
    lbl.position.z = 0.0085; held.add(lbl);
    held.visible = false;
    wristR.add(held);

    /* ---------- 腿 ---------- */
    function makeLeg(sd) {
      var leg = new THREE.Group();
      leg.position.set(sd * 0.075, 0, 0);
      var th = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.047, THIGH, 8), mDark);
      th.position.y = -THIGH / 2; leg.add(th);
      var knee = new THREE.Group(); knee.position.y = -THIGH; leg.add(knee);
      var sh = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.036, SHIN, 8), mDark);
      sh.position.y = -SHIN / 2; knee.add(sh);
      var ankle = new THREE.Group(); ankle.position.y = -SHIN; knee.add(ankle);
      var foot = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.046, 0.135), mDark);
      foot.position.set(0, -ANKLE_Y + 0.0225, 0.028); ankle.add(foot);
      for (var i = -1; i <= 1; i++) {
        var toe = new THREE.Mesh(new THREE.BoxGeometry(0.019, 0.019, 0.032), mDark);
        toe.position.set(i * 0.021, -ANKLE_Y + 0.009, 0.098); ankle.add(toe);
      }
      leg.userData.knee = knee; leg.userData.ankle = ankle;
      return leg;
    }
    var legL = makeLeg(-1), legR = makeLeg(1);
    hips.add(legL); hips.add(legR);
    var kneeL = legL.userData.knee, kneeR = legR.userData.knee;
    var ankleL = legL.userData.ankle, ankleR = legR.userData.ankle;

    /* ---------- 尾巴：七节链条，每节跟着上一节走（弹簧延迟） ---------- */
    var tailRoot = new THREE.Group();
    tailRoot.position.set(0, HIP_Y + 0.055, -0.075);
    tailRoot.rotation.x = 1.32;                    /* 朝后、略微朝下 */
    body.add(tailRoot);
    var fluff = new THREE.Mesh(new THREE.SphereGeometry(0.046, 10, 7), mFur);
    fluff.scale.set(1, 0.9, 1); tailRoot.add(fluff);
    var tailB = [], tailParent = tailRoot;
    for (var ti = 0; ti < TAIL_N; ti++) {
      var bg = new THREE.Group();
      bg.position.y = ti === 0 ? 0 : -TAIL_L;
      var geo = new THREE.CylinderGeometry(TAIL_R[ti], TAIL_R[ti + 1], TAIL_L, 8);
      geo.translate(0, -TAIL_L / 2, 0);
      remapV(geo, ti / TAIL_N, (ti + 1) / TAIL_N);
      var seg = new THREE.Mesh(geo, mTail);
      bg.add(seg);
      bg.userData.base = [0.10, 0.12, 0.14, 0.15, 0.16, 0.17, 0.18][ti];
      bg.userData.sway = 0; bg.userData.swayV = 0;
      bg.userData.lift = 0; bg.userData.liftV = 0;
      tailParent.add(bg);
      tailB.push(bg);
      tailParent = bg;
    }
    var tip = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 6), mTail);
    tip.position.y = -TAIL_L * 0.9; tip.scale.set(1, 1.4, 1); tailParent.add(tip);

    /* 脚下的影子 */
    var blob = new THREE.Mesh(new THREE.CircleGeometry(0.2, 14),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.26, depthWrite: false }));
    blob.rotation.x = -Math.PI / 2; blob.position.y = 0.012; group.add(blob);

    group.traverse(function (m) {
      if (m.isMesh && !m.material.transparent) { m.castShadow = true; m.receiveShadow = true; }
    });
    group.scale.setScalar(SC);

    /* ==================== 动画 ==================== */
    var st = { name: '', blend: 1, phase: 0, prev: null, applied: null };

    function blank() {
      return {
        bodyY: 0, lean: 0, twist: 0, tilt: 0,
        legL: 0, legR: 0, kneeL: 0, kneeR: 0, ankleL: 0, ankleR: 0,
        armL: 0, armR: 0, armLz: 0, armRz: 0, elbowL: 0, elbowR: 0, wristL: 0, wristR: 0,
        headX: 0, headY: 0, headZ: 0, jaw: 0, earL: 0, earR: 0,
        tailSway: 0, tailLift: 0
      };
    }

    /* 每个动画写出一套关节姿态 */
    function poseFor(name, p, s, ph) {
      var t = s.t || 0, spd = s.speed || 0, talk = s.talk || 0, beat = s.beat || 0.5;
      var sn = Math.sin(ph), cs = Math.cos(ph), sw = Math.sin(ph * 2);

      if (name === 'walk' || name === 'run' || name === 'flee') {
        var running = name === 'run', fleeing = name === 'flee';
        var amp = fleeing ? 0.78 : (running ? 0.58 : 0.32 + 0.26 * clamp(spd / 1.6, 0, 1));
        var sp = clamp(spd / (running ? 2.6 : 1.6), 0, 1);
        p.legL = sn * amp; p.legR = -sn * amp;
        p.kneeL = Math.max(0, sn) * (running ? 1.35 : 0.95);
        p.kneeR = Math.max(0, -sn) * (running ? 1.35 : 0.95);
        p.ankleL = -sn * 0.25; p.ankleR = sn * 0.25;
        p.bodyY = Math.abs(sn) * (fleeing ? 0.03 : running ? 0.024 : 0.016);
        p.lean = fleeing ? 0.30 : running ? 0.20 : 0.06;
        p.twist = sn * (running ? 0.16 : 0.10);
        p.tilt = sn * 0.035;
        if (fleeing) {
          p.armL = -2.30 + sn * 0.30; p.armR = -2.30 - sn * 0.30;
          p.armLz = -0.30; p.armRz = 0.30;
          p.elbowL = -0.95 + sn * 0.25; p.elbowR = -0.95 - sn * 0.25;
          p.wristL = -0.25; p.wristR = -0.25;
          p.headX = 0.14; p.headY = sn * 0.18; p.headZ = sn * 0.08;
          p.jaw = 0.42;
          p.tailSway = sn * 0.34; p.tailLift = 0.18;
          p.earL = -0.45; p.earR = -0.45;
        } else {
          p.armL = -sn * (running ? 0.70 : 0.42); p.armR = sn * (running ? 0.70 : 0.42);
          p.armLz = -0.14; p.armRz = 0.14;
          p.elbowL = -0.40 - Math.max(0, sn) * (running ? 0.75 : 0.30);
          p.elbowR = -0.40 - Math.max(0, -sn) * (running ? 0.75 : 0.30);
          p.headX = running ? -0.08 : -0.02; p.headY = sn * 0.06;
          p.tailSway = sn * (running ? 0.28 : 0.22);
          p.tailLift = running ? 0.05 : 0;
          p.earL = -0.12; p.earR = -0.12;
        }
        return;
      }

      if (name === 'dance') {
        var bp = t / beat;                       /* 拍数 */
        var bph = bp * Math.PI * 2;
        var bounce = 0.5 + 0.5 * Math.cos(bph);  /* 每拍弹一下 */
        var up = Math.cos(Math.PI * bp);         /* 一拍高一手低 */
        p.bodyY = bounce * 0.032;
        p.lean = 0.06 + Math.sin(bph * 0.5) * 0.05;
        p.tilt = Math.sin(bph) * 0.15;           /* 重心左右移 */
        p.twist = -Math.sin(bph) * 0.24;
        p.legL = 0.05; p.legR = -0.05;
        p.kneeL = 0.30 + bounce * 0.55; p.kneeR = 0.30 + bounce * 0.55;
        p.ankleL = -0.18; p.ankleR = -0.18;
        p.armL = -0.85 - up * 0.85; p.armR = -0.85 + up * 0.85;
        p.armLz = -0.34 - up * 0.20; p.armRz = 0.34 + up * 0.20;
        p.elbowL = -0.65 + up * 0.45; p.elbowR = -0.65 - up * 0.45;
        p.wristL = up * 0.3; p.wristR = -up * 0.3;
        p.headY = Math.sin(bph) * 0.55;          /* 跟着节拍转头 */
        p.headZ = -Math.sin(bph) * 0.18;
        p.headX = -0.06 + bounce * 0.10;
        p.tailSway = Math.sin(bph) * 0.30;
        p.tailLift = 0.10 + Math.sin(bph * 0.5) * 0.08;
        p.jaw = 0.14 + bounce * 0.12;
        p.earL = -0.2; p.earR = -0.2;
        return;
      }

      if (name === 'talk') {
        p.bodyY = Math.sin(t * 2.1) * 0.006;
        p.lean = 0.05 + Math.sin(t * 1.3) * 0.02;
        p.tilt = Math.sin(t * 1.1) * 0.05;
        p.twist = Math.sin(t * 0.8) * 0.06;
        p.armL = Math.sin(t * 1.6) * 0.12 - 0.04;
        p.armR = -0.30 + Math.sin(t * 1.9) * 0.20;
        p.armLz = -0.16; p.armRz = 0.16;
        p.elbowL = -0.30; p.elbowR = -1.00 + Math.sin(t * 2.3) * 0.25;
        p.wristR = Math.sin(t * 3.3) * 0.30;
        p.headX = -0.04 + Math.sin(t * 3.1) * 0.05;
        p.headY = Math.sin(t * 0.9) * 0.20;
        p.headZ = Math.sin(t * 1.4) * 0.05;
        p.jaw = 0.08 + talk * 0.10;
        p.tailSway = Math.sin(t * 1.3) * 0.16;
        p.tailLift = Math.sin(t * 0.7) * 0.05;
        p.earL = -0.08; p.earR = -0.08;
        return;
      }

      if (name === 'take') {
        /* 一次性动作：伸爪接东西 → 收回胸前 */
        var pr = clamp(t / 1.05, 0, 1);
        var ext = pr < 0.55 ? ease(pr / 0.55) : 1;
        var ret = pr < 0.55 ? 0 : ease((pr - 0.55) / 0.45);
        p.armR = -0.95 * ext + ret * 0.90;
        p.elbowR = -0.30 - ext * 0.25 + ret * 1.75;
        p.wristR = -0.85 * ext + ret * 0.60;
        p.armL = 0.30 * ext + ret * 0.25;
        p.elbowL = -0.35 - ext * 0.35;
        p.armLz = -0.18; p.armRz = 0.18;
        p.lean = 0.04 + ext * 0.20 - ret * 0.10;
        p.tilt = -0.04 * ext;
        p.headX = -0.05 - ext * 0.12;
        p.headY = 0.14 * ext;
        p.kneeL = 0.12 * ext; p.kneeR = 0.12 * ext;
        p.tailSway = 0.18 * ext;
        p.tailLift = 0.05;
        p.jaw = 0.10 * ext;
        return;
      }

      if (name === 'rummage') {
        /* 抬爪够高处，两只手在高处翻找 */
        var w1 = Math.sin(t * 9.5);
        p.armL = -2.40 + w1 * 0.14; p.armR = -2.40 - w1 * 0.14;
        p.armLz = -0.26; p.armRz = 0.26;
        p.elbowL = -0.70 + w1 * 0.22; p.elbowR = -0.70 - w1 * 0.22;
        p.wristL = w1 * 0.40; p.wristR = -w1 * 0.40;
        p.lean = -0.07;
        p.headX = -0.36;
        p.headY = Math.sin(t * 1.7) * 0.12;
        p.kneeL = 0.22; p.kneeR = 0.22;
        p.ankleL = -0.16; p.ankleR = -0.16;
        p.tailSway = w1 * 0.12;
        p.tailLift = 0.18;
        p.jaw = 0.12;
        p.earL = -0.3; p.earR = -0.3;
        return;
      }

      if (name === 'reach') {
        /* 踮脚往高处够 */
        var rp = clamp(t / 1.1, 0, 1);
        var re = ease(rp);
        p.armR = -2.45 * re;
        p.elbowR = -0.55 * re;
        p.wristR = -0.30 * re;
        p.armL = -0.60 * re;
        p.elbowL = -1.15;
        p.armLz = -0.20; p.armRz = 0.20;
        p.lean = -0.08 * re;
        p.headX = -0.40 * re;
        p.kneeL = 0.30 * re; p.kneeR = 0.30 * re;
        p.ankleL = -0.22 * re; p.ankleR = -0.22 * re;
        p.bodyY = 0.012 * re;
        p.tailSway = 0.16 * re;
        p.tailLift = 0.22 * re;
        p.jaw = 0.10;
        p.earL = -0.25; p.earR = -0.25;
        return;
      }

      if (name === 'shout') {
        /* 身体前倾、双爪拢在嘴边、张大嘴 */
        var vib = Math.sin(t * 26) * 0.02;
        p.lean = 0.30 + vib;
        p.bodyY = -0.012;
        p.tilt = vib * 0.5;
        p.armL = -0.90; p.armR = -0.90;
        p.armLz = 0.55; p.armRz = -0.55;      /* 肘向内拢到嘴前 */
        p.elbowL = -1.30; p.elbowR = -1.30;
        p.wristL = 0.85; p.wristR = -0.85;    /* 爪尖朝下外侧，别挡住张开的嘴 */
        p.headX = -0.26;
        p.headY = Math.sin(t * 6) * 0.04;
        p.kneeL = 0.20; p.kneeR = 0.20;
        p.jaw = 0.95;
        p.tailSway = Math.sin(t * 7) * 0.10;
        p.tailLift = 0.22;
        p.earL = -0.4; p.earR = -0.4;
        return;
      }

      if (name === 'alert') {
        /* 僵住、抬头、竖耳 */
        var j2 = Math.sin(t * 21) * 0.006;
        p.lean = 0.02;
        p.tilt = j2;
        p.twist = 0;
        p.legL = 0.02; p.legR = -0.02;
        p.kneeL = 0.05; p.kneeR = 0.05;
        p.armL = -0.20; p.armR = -0.20;
        p.armLz = -0.30; p.armRz = 0.30;
        p.elbowL = -0.55; p.elbowR = -0.55;
        p.wristL = -0.10; p.wristR = -0.10;
        p.headX = -0.38;
        p.headY = 0;
        p.headZ = j2;
        p.jaw = 0.16;
        p.earL = -0.60; p.earR = -0.60;
        p.tailSway = 0;
        p.tailLift = 0.34;
        return;
      }

      /* idle */
      p.bodyY = Math.sin(t * 1.7) * 0.007;
      p.lean = 0.045 + Math.sin(t * 0.9) * 0.02;
      p.tilt = Math.sin(t * 0.55) * 0.05;
      p.twist = Math.sin(t * 0.55 + 0.7) * 0.06;
      p.armL = Math.sin(t * 1.2) * 0.05; p.armR = Math.sin(t * 1.2 + 1.2) * 0.05;
      p.armLz = -0.13; p.armRz = 0.13;
      p.elbowL = -0.26; p.elbowR = -0.26;
      p.headX = -0.05 + Math.sin(t * 0.8) * 0.05;
      p.headY = Math.sin(t * 0.43) * 0.26;
      p.headZ = Math.sin(t * 0.61) * 0.06;
      p.jaw = talk * 0.12;
      p.earL = -0.06; p.earR = -0.06;
      p.tailSway = Math.sin(t * 0.5) * 0.14;
      p.tailLift = Math.sin(t * 0.37) * 0.06;
    }

    function applyPose(p, s, dt) {
      var look = s.look || 0, talk = s.talk || 0;
      body.position.y = p.bodyY;
      body.rotation.set(p.lean, p.twist + look * 0.10, p.tilt);
      legL.rotation.x = p.legL; legR.rotation.x = p.legR;
      kneeL.rotation.x = p.kneeL; kneeR.rotation.x = p.kneeR;
      ankleL.rotation.x = p.ankleL; ankleR.rotation.x = p.ankleR;
      armL.rotation.set(p.armL, 0, p.armLz);
      armR.rotation.set(p.armR, 0, p.armRz);
      elbowL.rotation.x = p.elbowL; elbowR.rotation.x = p.elbowR;
      wristL.rotation.x = p.wristL; wristR.rotation.x = p.wristR;
      head.rotation.set(p.headX, p.headY + look * 0.55, p.headZ);
      earL.rotation.x = p.earL; earR.rotation.x = p.earR;

      var jawv = clamp(p.jaw + talk * 0.55, 0, 1);
      jawG.rotation.x = jawv * 0.62;
      cavity.scale.y = 0.6 + jawv * 1.25;

      /* 尾巴：每节都是弹簧，追着上一节走，所以有延迟和甩动 */
      for (var i = 0; i < tailB.length; i++) {
        var b = tailB[i], prev = i ? tailB[i - 1] : null;
        var ts = prev ? prev.userData.sway : p.tailSway;
        var tl = prev ? prev.userData.lift : p.tailLift;
        b.userData.swayV += ((ts - b.userData.sway) * 90 - b.userData.swayV * 13) * dt;
        b.userData.sway += b.userData.swayV * dt;
        b.userData.liftV += ((tl - b.userData.lift) * 80 - b.userData.liftV * 12) * dt;
        b.userData.lift += b.userData.liftV * dt;
        b.rotation.set(b.userData.base + b.userData.lift, 0, b.userData.sway);
      }
    }

    var R = {
      group: group,
      headY: HEAD_Y * SC,
      animate: function (dt, s) {
        dt = clamp(dt || 0, 0, 0.05);
        s = s || {};
        var name = s.anim || 'idle';
        if (name !== st.name) {
          st.name = name;
          st.prev = st.applied ? copyPose(st.applied) : blank();
          st.blend = 0;
        }
        var spd = Math.max(0, s.speed || 0);
        var rate = name === 'flee' ? 13.5 : name === 'run' ? 11.5 : name === 'walk' ? 10.5 : 0;
        st.phase += dt * spd * rate;
        if (st.phase > Math.PI * 4) st.phase -= Math.PI * 4;

        var target = blank();
        poseFor(name, target, s, st.phase);

        st.blend = Math.min(1, st.blend + dt / 0.2);
        var w = smooth(st.blend);
        var applied = blank();
        for (var k in target) {
          var pv = st.prev[k] || 0;
          applied[k] = pv + (target[k] - pv) * w;
        }
        st.applied = applied;

        applyPose(applied, s, dt);
      },
      setHeld: function (v) { held.visible = !!v; },
      setVisible: function (v) { group.visible = !!v; },
      dispose: function () {
        if (group.parent) group.parent.remove(group);
        var geos = [], mats = [], texs = [], i, j, m;
        group.traverse(function (o) {
          if (o.geometry && geos.indexOf(o.geometry) < 0) geos.push(o.geometry);
          if (!o.material) return;
          if (o.material instanceof Array) {
            for (i = 0; i < o.material.length; i++) if (mats.indexOf(o.material[i]) < 0) mats.push(o.material[i]);
          } else if (mats.indexOf(o.material) < 0) mats.push(o.material);
        });
        for (i = 0; i < mats.length; i++) {
          m = mats[i];
          for (j in m) {
            if (m[j] && m[j].isTexture && texs.indexOf(m[j]) < 0) texs.push(m[j]);
          }
          if (m.dispose) m.dispose();
        }
        for (i = 0; i < geos.length; i++) geos[i].dispose();
        for (i = 0; i < texs.length; i++) texs[i].dispose();
      }
    };

    function copyPose(p) {
      var o = blank(), k;
      for (k in p) o[k] = p[k];
      return o;
    }

    return R;
  };
})();
