/* 夜班 · 场景搭建（便利店 + 后仓 + 店外停车场） */
(function () {
  'use strict';
  var NS = (window.NS = window.NS || {});
  var THREE = window.THREE;
  NS.THREE = THREE;

  /* r128 的 Lambert 是逐顶点光照，地面/天花板这种大平面会严重失真；
     统一改用逐像素的 Phong（关掉高光），效果等同漫反射 */
  NS.lam = function (p) {
    p = p || {};
    p.specular = 0x000000; p.shininess = 0;
    return new THREE.MeshPhongMaterial(p);
  };

  /* ---------- 顶点色批处理：把大量静态方块合并成一个网格 ---------- */
  function Batch() { this.p = []; this.n = []; this.c = []; this.i = []; this.count = 0; }
  Batch.prototype.box = function (cx, cy, cz, w, h, d, color) {
    var col = color.isColor ? color : new THREE.Color(color);
    var hx = w / 2, hy = h / 2, hz = d / 2;
    var F = [
      [[1, 0, 0], [hx, -hy, hz], [hx, -hy, -hz], [hx, hy, -hz], [hx, hy, hz]],
      [[-1, 0, 0], [-hx, -hy, -hz], [-hx, -hy, hz], [-hx, hy, hz], [-hx, hy, -hz]],
      [[0, 1, 0], [-hx, hy, hz], [hx, hy, hz], [hx, hy, -hz], [-hx, hy, -hz]],
      [[0, -1, 0], [-hx, -hy, -hz], [hx, -hy, -hz], [hx, -hy, hz], [-hx, -hy, hz]],
      [[0, 0, 1], [-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz]],
      [[0, 0, -1], [hx, -hy, -hz], [-hx, -hy, -hz], [-hx, hy, -hz], [hx, hy, -hz]]
    ];
    for (var f = 0; f < 6; f++) {
      var n = F[f][0], base = this.count;
      for (var k = 1; k < 5; k++) {
        this.p.push(cx + F[f][k][0], cy + F[f][k][1], cz + F[f][k][2]);
        this.n.push(n[0], n[1], n[2]);
        this.c.push(col.r, col.g, col.b);
      }
      this.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
      this.count += 4;
    }
    return this;
  };
  Batch.prototype.build = function () {
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i);
    return g;
  };
  NS.Batch = Batch;

  /* ---------- 画布贴图 ---------- */
  var FONT = '"Microsoft YaHei","PingFang SC","Noto Sans SC",sans-serif';
  function ctex(w, h, draw) {
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    var t = new THREE.CanvasTexture(c);
    return t;
  }
  function speckle(g, w, h, n, alpha, light) {
    for (var i = 0; i < n; i++) {
      var v = Math.random();
      g.fillStyle = light ? 'rgba(255,255,255,' + (alpha * v) + ')' : 'rgba(0,0,0,' + (alpha * v) + ')';
      g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2);
    }
  }
  function plane(w, h, tex, o) {
    o = o || {};
    var mat = o.lit
      ? NS.lam({ map: tex })
      : new THREE.MeshBasicMaterial({ map: tex, transparent: !!o.transparent, fog: o.fog !== false });
    if (o.double) mat.side = THREE.DoubleSide;
    if (o.color !== undefined) mat.color.setHex(o.color);
    return new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  }
  function boxMesh(w, h, d, color, basic) {
    return new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      basic ? new THREE.MeshBasicMaterial({ color: color }) : NS.lam({ color: color })
    );
  }

  var PAL = {
    snack: [0xd9412f, 0xf2b01e, 0x2e8b57, 0xe87a1e, 0x7a3fa0, 0xf0e6d2, 0xc62f4a],
    noodle: [0xc92a2a, 0xe8590c, 0xf08c00, 0xf4f1de, 0x8c2f39, 0xd9480f, 0x2b2d42],
    daily: [0xf4f4f4, 0x9ec5e8, 0xf7b2c4, 0x8fd3c1, 0xdfe6ee, 0x5b7fa6, 0xe9d8a6],
    drink: [0x2f9e44, 0x1971c2, 0xe03131, 0xf08c00, 0xf1f3f5, 0x6741d9, 0x0c8599, 0x5c940d],
    smoke: [0xb02a2a, 0xd9b23c, 0x2b4a7a, 0xe9e9e4, 0x1c1c1c, 0x3d6b4f]
  };
  function pick(a) { return a[(Math.random() * a.length) | 0]; }

  /* ================================================================== */
  NS.buildWorld = function (scene) {
    var W = { colliders: [], poi: {} };
    scene.background = new THREE.Color(0x04060a);
    scene.fog = new THREE.FogExp2(0x04060a, 0.046);

    var b = new Batch();
    var WALL = 0xc4c2ba, WALL2 = 0xc4c1b8, DARK = 0x23262b, CONC = 0x6f706c;

    /* ---------- 地面 / 天花板 ---------- */
    var floorTex = ctex(256, 256, function (g, w, h) {
      g.fillStyle = '#b4b2aa'; g.fillRect(0, 0, w, h);
      speckle(g, w, h, 500, 0.07, false); speckle(g, w, h, 300, 0.06, true);
      g.strokeStyle = '#85837c'; g.lineWidth = 3; g.strokeRect(0, 0, w, h);
    });
    floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
    floorTex.repeat.set(16, 12); floorTex.anisotropy = 4;
    var floor = plane(16, 12, floorTex, { lit: true });
    floor.rotation.x = -Math.PI / 2; scene.add(floor);

    var concTex = ctex(256, 256, function (g, w, h) {
      g.fillStyle = '#5b5c59'; g.fillRect(0, 0, w, h);
      speckle(g, w, h, 900, 0.12, false); speckle(g, w, h, 400, 0.07, true);
    });
    concTex.wrapS = concTex.wrapT = THREE.RepeatWrapping; concTex.repeat.set(3, 3);
    var bfloor = plane(6, 6, concTex, { lit: true });
    bfloor.rotation.x = -Math.PI / 2; bfloor.position.set(-5, 0, -9); scene.add(bfloor);

    var aspTex = ctex(256, 256, function (g, w, h) {
      g.fillStyle = '#1b1d21'; g.fillRect(0, 0, w, h);
      speckle(g, w, h, 1400, 0.25, false); speckle(g, w, h, 500, 0.07, true);
    });
    aspTex.wrapS = aspTex.wrapT = THREE.RepeatWrapping; aspTex.repeat.set(20, 12); aspTex.anisotropy = 4;
    var asphalt = plane(90, 56, aspTex, { lit: true });
    asphalt.rotation.x = -Math.PI / 2; asphalt.position.set(0, -0.02, 22); scene.add(asphalt);

    var ceil = new THREE.Mesh(new THREE.PlaneGeometry(16, 12), NS.lam({ color: 0xa9acad }));
    ceil.rotation.x = Math.PI / 2; ceil.position.y = 3.2; scene.add(ceil);
    var bceil = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), NS.lam({ color: 0x4a4b49 }));
    bceil.rotation.x = Math.PI / 2; bceil.position.set(-5, 3.2, -9); scene.add(bceil);

    /* ---------- 墙体 ---------- */
    b.box(-8.1, 1.6, 0, 0.2, 3.2, 12.4, WALL);
    b.box(8.1, 1.6, 0, 0.2, 3.2, 12.4, WALL);
    b.box(-7.025, 1.6, -6.1, 1.95, 3.2, 0.2, WALL);           // 后墙左段（后仓门左侧）
    b.box(1.625, 1.6, -6.1, 13.15, 3.2, 0.2, WALL);           // 后墙右段
    b.box(-5.5, 2.65, -6.1, 1.1, 1.1, 0.2, WALL);             // 门楣
    // 墙面腰线
    b.box(-7.99, 1.05, 0, 0.02, 0.16, 12, 0x1e6fd9);
    b.box(-7.99, 0.93, 0, 0.02, 0.05, 12, 0xff8a1f);
    b.box(7.99, 1.05, 0, 0.02, 0.16, 12, 0x1e6fd9);
    b.box(7.99, 0.93, 0, 0.02, 0.05, 12, 0xff8a1f);
    b.box(1.6, 1.05, -5.99, 13.0, 0.16, 0.02, 0x1e6fd9);
    b.box(1.6, 0.93, -5.99, 13.0, 0.05, 0.02, 0xff8a1f);
    // 后仓
    b.box(-8.1, 1.6, -9, 0.2, 3.2, 6.2, CONC);
    b.box(-1.9, 1.6, -10.75, 0.2, 3.2, 2.7, CONC);         // 右墙（后段）
    b.box(-1.9, 1.6, -7.2, 0.2, 3.2, 2.6, CONC);           // 右墙（前段）
    b.box(-1.9, 2.65, -8.95, 0.2, 1.1, 0.9, CONC);         // 卫生间门楣
    b.box(-1.9, 1.05, -9.43, 0.26, 2.1, 0.06, DARK);       // 卫生间门框
    b.box(-1.9, 1.05, -8.47, 0.26, 2.1, 0.06, DARK);
    b.box(-6.8, 1.6, -12.1, 2.4, 3.2, 0.2, CONC);
    b.box(-3.1, 1.6, -12.1, 2.6, 3.2, 0.2, CONC);
    b.box(-5.0, 2.65, -12.1, 1.2, 1.1, 0.2, CONC);
    // 门框
    b.box(-6.08, 1.05, -6.02, 0.08, 2.1, 0.26, DARK);
    b.box(-4.92, 1.05, -6.02, 0.08, 2.1, 0.26, DARK);
    b.box(-5.63, 1.05, -12.02, 0.08, 2.1, 0.26, 0x2c3138);
    b.box(-4.37, 1.05, -12.02, 0.08, 2.1, 0.26, 0x2c3138);

    /* ---------- 店面玻璃墙 ---------- */
    b.box(-4.4, 0.15, 6.1, 7.2, 0.3, 0.2, DARK);
    b.box(4.4, 0.15, 6.1, 7.2, 0.3, 0.2, DARK);
    b.box(0, 2.85, 6.1, 16.4, 0.7, 0.2, DARK);
    [-0.86, 0.86, -3.3, 3.3, -5.7, 5.7].forEach(function (x) { b.box(x, 1.4, 6.1, 0.12, 2.2, 0.2, DARK); });
    b.box(0, 2.44, 6.1, 1.6, 0.12, 0.2, DARK);
    b.box(0, 2.44, 6.1, 1.6, 0.12, 0.2, DARK);
    var glassMat = new THREE.MeshBasicMaterial({ color: 0x9fc4e8, transparent: true, opacity: 0.09, depthWrite: false, side: THREE.DoubleSide });
    [-1, 1].forEach(function (sd) {
      var gp = new THREE.Mesh(new THREE.PlaneGeometry(7.14, 2.2), glassMat);
      gp.position.set(sd * 4.43, 1.4, 6.1); scene.add(gp);
    });
    // 店门：两扇能滑开的玻璃门
    var leafMat = new THREE.MeshBasicMaterial({ color: 0x9fc4e8, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide });
    var leafL = new THREE.Group(), leafR = new THREE.Group();
    [[-1, leafL], [1, leafR]].forEach(function (p) {
      var gl = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 2.3), leafMat); gl.position.set(0, 1.15, 0); p[1].add(gl);
      var st = new THREE.Mesh(new THREE.BoxGeometry(0.04, 2.3, 0.05), NS.lam({ color: 0x23262b }));
      st.position.set(-p[0] * 0.38, 1.15, 0); p[1].add(st);
      var tp = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.05, 0.05), NS.lam({ color: 0x23262b }));
      tp.position.set(0, 2.3, 0); p[1].add(tp);
      if (p[0] === 1) {   // 门把手跟着门扇一起滑
        var hd = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.5, 0.06), NS.lam({ color: 0x9aa0a6 }));
        hd.position.set(0.22, 1.15, -0.05); p[1].add(hd);
      }
      p[1].position.set(p[0] * 0.4, 0, 5.97); scene.add(p[1]);
    });
    W.frontDoor = { l: leafL, r: leafR, open: false, a: 0 };

    /* ---------- 收银台 ---------- */
    b.box(-4.5, 0.52, 3.0, 4.0, 1.04, 0.8, 0x3d444e);
    b.box(-4.5, 1.06, 3.0, 4.1, 0.04, 0.9, 0xc9ccd0);
    b.box(-4.5, 0.55, 3.41, 3.9, 0.7, 0.02, 0x1e6fd9);        // 正面装饰板
    b.box(-4.5, 0.62, 2.59, 3.7, 0.5, 0.02, 0x565d68);        // 店员侧背板
    b.box(-7.0, 0.52, 1.75, 2.0, 1.04, 1.7, 0x3d444e);        // 转角柜
    b.box(-7.0, 1.06, 1.75, 2.0, 0.04, 1.7, 0xc9ccd0);
    // 烟柜
    b.box(-7.82, 2.0, 1.75, 0.3, 1.8, 2.6, 0x33373d);
    for (var sy = 1.2; sy < 2.8; sy += 0.32) {
      b.box(-7.66, sy, 1.75, 0.04, 0.02, 2.5, 0x8a8f96);
      for (var sz = 0.6; sz < 2.9; sz += 0.13) {
        if (Math.random() < 0.08) continue;
        b.box(-7.68, sy + 0.13, sz, 0.05, 0.22, 0.1, pick(PAL.smoke));
      }
    }
    // 收银机
    b.box(-3.2, 1.18, 3.08, 0.52, 0.2, 0.4, 0x1b1e23);
    b.box(-3.2, 1.42, 3.14, 0.5, 0.34, 0.06, 0x1b1e23);
    b.box(-3.42, 1.1, 2.86, 0.14, 0.04, 0.14, 0x30343a);     // 扫码枪底座
    b.box(-3.42, 1.16, 2.86, 0.05, 0.1, 0.05, 0x30343a);
    // 监控显示器
    b.box(-5.4, 1.14, 3.12, 0.24, 0.12, 0.2, 0x1b1e23);
    b.box(-5.4, 1.42, 3.14, 0.66, 0.44, 0.06, 0x14161a);
    // 收音机
    b.box(-6.1, 1.17, 3.06, 0.38, 0.18, 0.16, 0x3d2f28);
    b.box(-6.1, 1.18, 2.975, 0.3, 0.1, 0.01, 0x1a1512);
    b.box(-6.24, 1.2, 2.97, 0.09, 0.09, 0.02, 0x8c8c8c);
    // 小票机
    b.box(-2.72, 1.15, 3.02, 0.24, 0.14, 0.28, 0x2a2d32);
    b.box(-2.72, 1.225, 3.02, 0.16, 0.012, 0.06, 0x0c0d0e);
    // 店灯开关（收银台后面的墙上）
    b.box(-7.985, 1.3, 5.45, 0.02, 0.16, 0.1, 0xe8e8e8);
    var swLed = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.05, 0.03), new THREE.MeshBasicMaterial({ color: 0x35d07f }));
    swLed.position.set(-7.972, 1.3, 5.45); scene.add(swLed);
    W.switchLed = swLed.material;
    // 微波炉（转角柜上，炉门朝店里）
    b.box(-7.3, 1.25, 1.25, 0.38, 0.32, 0.52, 0x1c1e22);
    var mwPivot = new THREE.Group(); mwPivot.position.set(-7.1, 1.25, 1.0);
    var mwDoor = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.26, 0.34), NS.lam({ color: 0x2f3339 }));
    mwDoor.position.set(0, 0, 0.17); mwPivot.add(mwDoor); scene.add(mwPivot);
    var mwGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.2), new THREE.MeshBasicMaterial({ color: 0x0a0a0a }));
    mwGlow.position.set(-7.105, 1.25, 1.25); mwGlow.rotation.y = Math.PI / 2; scene.add(mwGlow);
    W.micro = { pivot: mwPivot, open: false, a: 0 };
    W.microGlow = mwGlow.material;
    // 关东煮（转角柜上，锅盖能掀开）
    b.box(-7.3, 1.2, 2.25, 0.36, 0.24, 0.5, 0x8a8f96);
    b.box(-7.3, 1.31, 2.25, 0.3, 0.03, 0.44, 0x2a1a12);
    var lidPivot = new THREE.Group(); lidPivot.position.set(-7.48, 1.33, 2.25);
    var lid = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.02, 0.5), NS.lam({ color: 0x9aa0a6 }));
    lid.position.set(0.18, 0, 0); lidPivot.add(lid); scene.add(lidPivot);
    W.odenLid = lidPivot;

    /* ---------- 货架 ---------- */
    function gondola(x, z0, z1, pal, gap) {
      var len = z1 - z0, zc = (z0 + z1) / 2;
      b.box(x, 0.075, zc, 1.0, 0.15, len, 0x2a2d33);
      b.box(x, 0.95, zc, 0.04, 1.7, len, 0xc9ccd0);
      b.box(x, 1.82, zc, 1.0, 0.04, len, 0x2a2d33);
      [0.2, 0.62, 1.04, 1.46].forEach(function (y) {
        [-1, 1].forEach(function (sx) {
          b.box(x + sx * 0.26, y, zc, 0.46, 0.03, len, 0xd9dbde);
          b.box(x + sx * 0.495, y, zc, 0.012, 0.045, len, 0xf3f3ee);
          for (var z = z0 + 0.1; z < z1 - 0.12;) {
            var w = 0.16 + Math.random() * 0.08, h = 0.12 + Math.random() * 0.17, d = 0.24 + Math.random() * 0.1;
            var inGap = gap && sx === gap.side && z > gap.z0 - 0.1 && z + w < gap.z1 + 0.1;
            if (!inGap && Math.random() > 0.06) {
              b.box(x + sx * (0.49 - d / 2 - 0.02), y + 0.015 + h / 2, z + w / 2, d, h, w, pick(pal));
            }
            z += w + 0.02 + Math.random() * 0.03;
          }
        });
      });
      b.box(x, 0.95, z0 - 0.02, 1.0, 1.8, 0.04, 0x1e6fd9);
      b.box(x, 0.95, z1 + 0.02, 1.0, 1.8, 0.04, 0x1e6fd9);
      W.colliders.push([x - 0.55, z0 - 0.06, x + 0.55, z1 + 0.06]);
    }
    gondola(-1.5, -4, 0.5, PAL.snack);
    gondola(1.5, -4, 0.5, PAL.noodle, { side: -1, z0: -2.7, z1: -1.3 });
    gondola(4.5, -4, 0.5, PAL.daily);
    // 靠墙货架（右墙）
    b.box(7.7, 0.9, -2.0, 0.5, 1.8, 5.0, 0x2a2d33);
    for (var wy = 0.25; wy < 1.7; wy += 0.36) {
      b.box(7.55, wy, -2.0, 0.4, 0.03, 4.9, 0xd9dbde);
      for (var wz = -4.35; wz < 0.35;) {
        var ww = 0.18 + Math.random() * 0.1;
        b.box(7.5, wy + 0.015 + 0.11, wz + ww / 2, 0.3, 0.22, ww, pick(PAL.daily));
        wz += ww + 0.03;
      }
    }
    W.colliders.push([7.4, -4.55, 8, 0.55]);

    /* ---------- 冷柜 ---------- */
    b.box(3.9, 1.2, -5.78, 8.0, 2.0, 0.44, 0x15181c);
    b.box(3.9, 2.32, -5.7, 8.0, 0.24, 0.7, 0x1e6fd9);
    b.box(3.9, 0.1, -5.7, 8.0, 0.2, 0.7, 0x23262b);
    for (var fx = 0.1; fx <= 7.95; fx += 1.3) b.box(fx, 1.2, -5.34, 0.06, 2.0, 0.06, 0x2c3036);
    for (var fy = 0.42; fy < 2.1; fy += 0.42) {
      b.box(3.9, fy, -5.5, 7.8, 0.02, 0.3, 0xcfd6dc);
      for (var bx = 0.25; bx < 7.8; bx += 0.15) {
        if (Math.random() < 0.1) continue;
        b.box(bx, fy + 0.16, -5.47, 0.09, 0.3, 0.09, pick(PAL.drink));
      }
    }
    W.colliders.push([-0.1, -6, 8, -5.3]);
    var glow = new THREE.Mesh(new THREE.PlaneGeometry(7.8, 1.9), new THREE.MeshBasicMaterial({ color: 0xd8efff }));
    glow.position.set(3.9, 1.2, -5.555); scene.add(glow);
    W.fridgeGlow = glow.material;
    // 六扇冷柜门：其中三扇能拉开
    W.fridgeDoors = [];
    [0.75, 2.05, 3.35, 4.65, 5.95, 7.25].forEach(function (cx, i) {
      var pv = new THREE.Group(); pv.position.set(cx - 0.63, 1.2, -5.33);
      var gl = new THREE.Mesh(new THREE.PlaneGeometry(1.26, 1.95),
        new THREE.MeshBasicMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide }));
      gl.position.set(0.63, 0, 0); pv.add(gl);
      var fr = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.05, 0.03), NS.lam({ color: 0x2c3036 }));
      fr.position.set(0.63, 0.97, 0); pv.add(fr);
      var fb = fr.clone(); fb.position.y = -0.97; pv.add(fb);
      var hd = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.5, 0.05), NS.lam({ color: 0x9aa0a6 }));
      hd.position.set(1.18, 0, 0.03); pv.add(hd);
      scene.add(pv);
      var d = { pivot: pv, open: false, a: 0, x: cx, active: i % 2 === 0, fog: null };
      if (d.active) {
        var fog = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.85),
          new THREE.MeshBasicMaterial({ color: 0xdcefff, transparent: true, opacity: 0, depthWrite: false }));
        fog.position.set(cx, 1.2, -5.42); scene.add(fog);
        d.fog = fog.material;
      }
      W.fridgeDoors.push(d);
    });

    /* ---------- 后仓 ---------- */
    // 货架
    for (var k = 0; k < 4; k++) b.box(-7.5, 1.0, -6.6 - k * 1.4, 0.06, 2.0, 0.06, 0x3a3f45);
    for (var k2 = 0; k2 < 4; k2++) b.box(-7.1, 1.0, -6.6 - k2 * 1.4, 0.06, 2.0, 0.06, 0x3a3f45);
    [0.35, 1.0, 1.65].forEach(function (y) {
      b.box(-7.3, y, -8.7, 0.5, 0.04, 4.3, 0x4a4f55);
      for (var z = -10.7; z < -6.6;) {
        var w2 = 0.35 + Math.random() * 0.25, h2 = 0.25 + Math.random() * 0.25;
        b.box(-7.3, y + 0.02 + h2 / 2, z + w2 / 2, 0.4, h2, w2, pick([0xb58d5c, 0xa57c4a, 0xc49a6c, 0x9c7a4f]));
        z += w2 + 0.06;
      }
    });
    W.colliders.push([-8, -12, -7.0, -6.4]);
    // 货架上压着的一页纸（小周的夜班日记）
    var noteMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.4),
      NS.lam({ color: 0xece5d0, side: THREE.DoubleSide, emissive: 0x2e2a22 }));
    noteMesh.position.set(-7.02, 1.06, -8.6); noteMesh.rotation.set(0, Math.PI / 2, 0.08);
    noteMesh.visible = false; scene.add(noteMesh);
    W.note = noteMesh;
    // 货堆（搬货点）
    var pile = [[-6.9, 0.25, -10.6], [-6.35, 0.25, -10.75], [-6.85, 0.25, -11.15], [-6.9, 0.75, -10.8], [-6.3, 0.25, -11.25]];
    pile.forEach(function (p) { b.box(p[0], p[1], p[2], 0.5, 0.5, 0.5, pick([0xb58d5c, 0xc49a6c, 0xa57c4a])); });
    W.colliders.push([-7.2, -11.55, -6.0, -10.3]);
    // 吊灯（会晃）
    var lamp = new THREE.Group(); lamp.position.set(-5, 3.2, -9);
    var cord = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.7, 0.02), NS.lam({ color: 0x111111 }));
    cord.position.y = -0.35; lamp.add(cord);
    var shade = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.17, 6), NS.lam({ color: 0x2a2d31, flatShading: true }));
    shade.position.y = -0.72; lamp.add(shade);
    var bulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffe2a8 }));
    bulb.position.y = -0.81; lamp.add(bulb);
    scene.add(lamp);
    W.lamp = lamp; W.backBulb = bulb.material;
    // 电闸箱（右墙）
    b.box(-2.03, 1.5, -7.2, 0.06, 0.56, 0.42, 0x3a3f45);
    b.box(-2.065, 1.62, -7.2, 0.01, 0.1, 0.3, 0x15181c);
    var lever = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.06), new THREE.MeshBasicMaterial({ color: 0xff3b30 }));
    lever.position.set(-2.09, 1.6, -7.2); scene.add(lever);
    W.lever = lever;
    // 员工储物柜（右墙靠里）
    b.box(-2.03, 0.9, -11.15, 0.04, 1.8, 1.2, 0x4a5560);
    b.box(-2.21, 0.9, -11.74, 0.42, 1.8, 0.03, 0x4a5560);
    b.box(-2.21, 0.9, -10.56, 0.42, 1.8, 0.03, 0x4a5560);
    b.box(-2.21, 1.79, -11.15, 0.42, 0.03, 1.2, 0x4a5560);
    b.box(-2.21, 0.02, -11.15, 0.42, 0.04, 1.2, 0x4a5560);
    b.box(-2.21, 0.9, -11.15, 0.42, 1.8, 0.03, 0x3d4650);
    b.box(-2.2, 1.2, -10.86, 0.08, 0.62, 0.4, 0x1e6fd9);          // 挂着的工服
    b.box(-2.2, 1.53, -10.86, 0.02, 0.03, 0.42, 0x8a8f96);        // 衣架
    b.box(-2.14, 1.38, -10.9, 0.01, 0.07, 0.1, 0xe8e8e8);         // 工牌
    for (var lk = 0; lk < 5; lk++) b.box(-2.2, 0.12 + lk * 0.09, -11.44, 0.26, 0.08, 0.4, pick([0xe9e9e4, 0xb02a2a, 0x2b4a7a]));
    W.lockers = [];
    [[-10.57, 1], [-11.73, -1]].forEach(function (p, i) {
      var pv = new THREE.Group(); pv.position.set(-2.43, 0.9, p[0]);
      var dr = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.72, 0.56), NS.lam({ color: 0x5a6570 }));
      dr.position.set(0, 0, p[1] * 0.28); pv.add(dr);
      var hd = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.12, 0.03), NS.lam({ color: 0x9aa0a6 }));
      hd.position.set(-0.03, 0, p[1] * 0.5); pv.add(hd);
      scene.add(pv);
      W.lockers.push({ pivot: pv, open: false, a: 0, dir: p[1] });
    });
    W.colliders.push([-2.46, -11.8, -2.0, -10.5]);

    /* ---------- 卫生间（后仓右手边） ---------- */
    var TILE = 0xb4bdb9, WHITE = 0xe6e9e8;
    var tileTex = ctex(128, 128, function (g, w, h) {
      g.fillStyle = '#9aa4a1'; g.fillRect(0, 0, w, h);
      speckle(g, w, h, 200, 0.08, false);
      g.strokeStyle = '#6f7a77'; g.lineWidth = 2;
      g.strokeRect(1, 1, w / 2 - 1, h / 2 - 1); g.strokeRect(w / 2, 1, w / 2 - 1, h / 2 - 1);
      g.strokeRect(1, h / 2, w / 2 - 1, h / 2 - 1); g.strokeRect(w / 2, h / 2, w / 2 - 1, h / 2 - 1);
    });
    tileTex.wrapS = tileTex.wrapT = THREE.RepeatWrapping; tileTex.repeat.set(8, 10);
    var rfloor = plane(3.2, 4.2, tileTex, { lit: true });
    rfloor.rotation.x = -Math.PI / 2; rfloor.position.set(-0.2, 0.002, -9.7); scene.add(rfloor);
    var rceil = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 4.2), NS.lam({ color: 0x8d9492 }));
    rceil.rotation.x = Math.PI / 2; rceil.position.set(-0.2, 2.9, -9.7); scene.add(rceil);
    b.box(-0.2, 1.45, -11.9, 3.4, 2.9, 0.2, TILE);          // 北
    b.box(-0.2, 1.45, -7.5, 3.4, 2.9, 0.2, TILE);           // 南
    b.box(1.5, 1.45, -9.7, 0.2, 2.9, 4.6, TILE);            // 东
    // 隔间
    b.box(0.3, 1.1, -11.1, 0.04, 1.9, 1.4, 0x8b9698);
    b.box(0.85, 2.09, -10.4, 1.1, 0.06, 0.05, 0x8b9698);
    b.box(1.25, 1.1, -10.4, 0.3, 1.9, 0.04, 0x8b9698);
    // 马桶：盖子是掀起来的，里面是黑的
    b.box(0.85, 0.2, -11.42, 0.38, 0.4, 0.5, WHITE);
    b.box(0.85, 0.6, -11.72, 0.42, 0.36, 0.16, WHITE);
    b.box(0.85, 0.405, -11.4, 0.3, 0.02, 0.38, 0x0c0e10);
    b.box(0.85, 0.66, -11.62, 0.38, 0.44, 0.03, 0xd4d9d8);
    // 隔板上的一只湿手印
    function handprint(x, y, z, ry) {
      var g = new THREE.Group();
      var mat = new THREE.MeshBasicMaterial({ color: 0x1a0b0b, transparent: true, opacity: 0.8, depthWrite: false });
      g.add(new THREE.Mesh(new THREE.CircleGeometry(0.08, 8), mat));
      for (var f = 0; f < 4; f++) {
        var a = -0.5 + f * 0.33;
        var fg = new THREE.Mesh(new THREE.CircleGeometry(0.018, 6), mat);
        fg.scale.set(1, 3.4, 1);
        fg.position.set(Math.sin(a) * 0.12, Math.cos(a) * 0.12, 0);
        fg.rotation.z = -a;
        g.add(fg);
      }
      g.position.set(x, y, z); g.rotation.y = ry; scene.add(g);
      return g;
    }
    handprint(0.325, 1.25, -11.15, Math.PI / 2);
    // 洗手台 + 水龙头 + 镜子框
    b.box(1.17, 0.82, -8.9, 0.44, 0.1, 0.62, WHITE);
    b.box(1.3, 0.42, -8.9, 0.16, 0.72, 0.3, 0xcdd3d2);
    b.box(1.36, 0.98, -8.9, 0.04, 0.22, 0.04, 0x9aa0a6);
    b.box(1.3, 1.08, -8.9, 0.14, 0.03, 0.04, 0x9aa0a6);
    b.box(1.39, 1.55, -8.9, 0.02, 0.92, 0.72, 0x2b3036);
    // 烘手机 + 垃圾桶 + 开关面板
    b.box(0.2, 1.25, -7.66, 0.3, 0.32, 0.14, 0xd8dcdc);
    b.box(-1.45, 0.25, -7.95, 0.32, 0.5, 0.32, 0x3a3f45);
    b.box(-1.79, 1.3, -8.15, 0.02, 0.14, 0.1, 0xe8e8e8);
    var restPanel = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.04, 0.3), new THREE.MeshBasicMaterial({ color: 0xf2fff8 }));
    restPanel.position.set(-0.2, 2.87, -9.7); scene.add(restPanel);
    W.restPanel = restPanel.material;
    // 镜子：一张实时重画的画布，倒影会比你慢半拍
    var mir = { c: document.createElement('canvas') };
    mir.c.width = 192; mir.c.height = 256;
    mir.g = mir.c.getContext('2d');
    mir.tex = new THREE.CanvasTexture(mir.c);
    var mirM = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.86), new THREE.MeshBasicMaterial({ map: mir.tex }));
    mirM.position.set(1.378, 1.55, -8.9); mirM.rotation.y = -Math.PI / 2; scene.add(mirM);
    W.mirror = mir;
    // 水流
    var stream = new THREE.Mesh(new THREE.PlaneGeometry(0.03, 0.2),
      new THREE.MeshBasicMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.8, side: THREE.DoubleSide }));
    stream.position.set(1.25, 0.97, -8.9); stream.rotation.y = Math.PI / 2; stream.visible = false; scene.add(stream);
    W.stream = stream;
    var pool = new THREE.Mesh(new THREE.CircleGeometry(0.13, 10),
      new THREE.MeshBasicMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.55, depthWrite: false }));
    pool.rotation.x = -Math.PI / 2; pool.position.set(1.2, 0.875, -8.9); pool.visible = false; scene.add(pool);
    W.pool = pool;
    // 卫生间的门
    var wcPivot = new THREE.Group(); wcPivot.position.set(-1.9, 0, -9.4);
    var wcDr = boxMesh(0.05, 2.06, 0.88, 0x4b5560); wcDr.position.set(0, 1.03, 0.45);
    var wcH = boxMesh(0.1, 0.04, 0.12, 0x9aa0a6); wcH.position.set(-0.06, 1.02, 0.78);
    wcPivot.add(wcDr); wcPivot.add(wcH); scene.add(wcPivot);
    W.wcDoor = { pivot: wcPivot, open: false, a: 0 };
    W.colliders.push([-2.02, -9.4, -1.78, -8.5]);
    W.wcDoor.col = W.colliders[W.colliders.length - 1];
    // 隔间门
    var stPivot = new THREE.Group(); stPivot.position.set(0.35, 0, -10.4);
    var stDr = boxMesh(0.74, 1.84, 0.04, 0x9aa5a7); stDr.position.set(0.37, 1.07, 0);
    stPivot.add(stDr); scene.add(stPivot);
    W.stallDoor = { pivot: stPivot, open: false, a: 0 };
    W.colliders.push([0.3, -10.46, 1.1, -10.34]);
    W.stallDoor.col = W.colliders[W.colliders.length - 1];
    W.colliders.push(
      [0.26, -11.8, 0.34, -10.4], [1.1, -10.46, 1.45, -10.34], [0.6, -11.8, 1.1, -11.1],
      [-1.62, -8.12, -1.28, -7.78],
      [-2.0, -12.1, 1.6, -11.8], [-2.0, -7.6, 1.6, -7.4], [1.4, -12.1, 1.6, -7.4],
      [-2.0, -12.3, -1.8, -9.4], [-2.0, -8.5, -1.8, -5.9]
    );
    // 拖把桶
    b.box(-3.0, 0.2, -6.5, 0.36, 0.4, 0.36, 0x2f5d8a);
    b.box(-2.85, 0.75, -6.45, 0.04, 1.3, 0.04, 0x8a6a3c);
    W.colliders.push([-3.2, -6.7, -2.8, -6.3]);

    /* ---------- 店外 ---------- */
    b.box(0, 0.03, 7.4, 44, 0.06, 2.4, 0x4b4e53);
    b.box(0, 0.07, 8.65, 44, 0.14, 0.16, 0x6c6f73);
    for (var px = -13; px <= 13; px += 4) b.box(px, 0.004, 11.4, 0.12, 0.01, 4.6, 0xb4b4aa);
    b.box(0, 0.002, 20, 70, 0.01, 8, 0x131518);
    for (var rx = -32; rx <= 32; rx += 4) b.box(rx, 0.008, 20, 1.8, 0.01, 0.15, 0x9c9c84);
    b.box(0, 0.03, 24.7, 70, 0.06, 1.4, 0x44474b);
    // 路灯
    b.box(3.5, 3.25, 10.6, 0.16, 6.5, 0.16, 0x2b2e32);
    b.box(2.9, 6.42, 10.6, 1.4, 0.1, 0.12, 0x2b2e32);
    b.box(2.3, 6.34, 10.6, 0.62, 0.1, 0.3, 0x3a3d41);
    var lamp = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.22), new THREE.MeshBasicMaterial({ color: 0xffc078, fog: false }));
    lamp.rotation.x = Math.PI / 2; lamp.position.set(2.3, 6.28, 10.6); scene.add(lamp);
    // 停着的车
    b.box(-6, 0.55, 11.6, 4.3, 0.6, 1.8, 0x1f232a);
    b.box(-6.25, 1.1, 11.6, 2.3, 0.52, 1.62, 0x0f1216);
    [[-7.3, 10.75], [-4.7, 10.75], [-7.3, 12.45], [-4.7, 12.45]].forEach(function (p) { b.box(p[0], 0.3, p[1], 0.6, 0.6, 0.22, 0x070707); });
    // 垃圾桶
    b.box(5.6, 0.5, 7.2, 0.5, 1.0, 0.5, 0x2c4636);
    // 自动售货机（店内右前角）
    b.box(7.65, 0.95, 3.7, 0.6, 1.9, 1.2, 0x1e6fd9);
    b.box(7.345, 0.3, 3.7, 0.02, 0.24, 0.8, 0x0d1014);
    var vendTex = ctex(128, 256, function (g, w, h) {
      g.fillStyle = '#0e1520'; g.fillRect(0, 0, w, h);
      var vc = ['#e03131', '#f08c00', '#2f9e44', '#1971c2', '#f1f3f5'];
      for (var r = 0; r < 5; r++) {
        g.fillStyle = '#24303f'; g.fillRect(6, 14 + r * 44, w - 12, 34);
        for (var c = 0; c < 5; c++) { g.fillStyle = vc[(r + c) % 5]; g.fillRect(12 + c * 22, 20 + r * 44, 14, 26); }
      }
    });
    var vendGlass = plane(1.0, 1.25, vendTex, {});
    vendGlass.position.set(7.343, 1.15, 3.7); vendGlass.rotation.y = -Math.PI / 2; scene.add(vendGlass);
    var can = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.033, 0.12, 8), NS.lam({ color: 0xe03131 }));
    can.position.set(7.28, 0.24, 3.7); can.rotation.x = Math.PI / 2; can.visible = false; scene.add(can);
    W.can = can;

    /* ---------- 碰撞体 ---------- */
    W.colliders.push(
      [-8.4, -6.3, -8.0, 6.3], [8.0, -6.3, 8.4, 6.3],
      [-8.4, -6.3, -6.05, -5.9], [-4.95, -6.3, 8.4, -5.9],
      [-8.4, -12.3, -8.0, -5.9],
      [-8.4, -12.3, -5.6, -12.0], [-4.4, -12.3, -1.8, -12.0],
      [-8.4, 5.9, -0.86, 6.4], [0.86, 5.9, 8.4, 6.4],
      [-6.55, 2.55, -2.45, 3.45], [-8.0, 0.9, -6.0, 2.6],
      [7.3, 3.05, 8.0, 4.35],                 // 售货机
      [-8.4, 8.6, 8.4, 9.2], [5.3, 6.9, 5.9, 7.5]   // 店外：路沿 + 垃圾桶
    );
    W.colliders.push([-0.86, 5.9, 0.86, 6.4]);           // 店门（关上时挡路）
    W.frontDoor.col = W.colliders[W.colliders.length - 1];

    var staticMesh = new THREE.Mesh(b.build(), NS.lam({ vertexColors: true }));
    scene.add(staticMesh);
    W.staticMesh = staticMesh;

    /* ---------- 远处楼群（不受雾影响） ---------- */
    var bMat = new THREE.MeshBasicMaterial({ color: 0x080b11, fog: false });
    var wMat = new THREE.MeshBasicMaterial({ color: 0xffd9a0, fog: false });
    var wMat2 = new THREE.MeshBasicMaterial({ color: 0x9ecbff, fog: false });
    [[-16, 7, 34, 10, 14, 6], [-3, 10, 36, 12, 20, 6], [11, 6, 33, 10, 12, 6], [25, 13, 35, 12, 26, 6], [-30, 9, 35, 12, 18, 6]]
      .forEach(function (d) {
        var m = new THREE.Mesh(new THREE.BoxGeometry(d[3], d[4], d[5]), bMat);
        m.position.set(d[0], d[1], d[2]); scene.add(m);
        for (var yy = 2; yy < d[4] - 1; yy += 1.6) {
          for (var xx = -d[3] / 2 + 0.9; xx < d[3] / 2 - 0.5; xx += 1.4) {
            if (Math.random() > 0.16) continue;
            var wm = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.8), Math.random() < 0.75 ? wMat : wMat2);
            wm.position.set(d[0] + xx, yy, d[2] - d[5] / 2 - 0.02); wm.rotation.y = Math.PI; scene.add(wm);
          }
        }
      });
    var moon = new THREE.Mesh(new THREE.CircleGeometry(1.7, 24), new THREE.MeshBasicMaterial({ color: 0xc9d4e6, fog: false }));
    moon.position.set(-22, 30, 80); moon.rotation.y = Math.PI; scene.add(moon);

    /* ---------- 招牌 / 标牌 ---------- */
    function signTex(text, bg, fg, w, h, size) {
      return ctex(w, h, function (g) {
        g.fillStyle = bg; g.fillRect(0, 0, w, h);
        g.fillStyle = fg; g.font = '700 ' + size + 'px ' + FONT;
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(text, w / 2, h / 2 + 2);
      });
    }
    ['零食', '泡面 · 速食', '日用百货'].forEach(function (t, i) {
      var s = plane(1.0, 0.32, signTex(t, '#16324f', '#ffffff', 384, 122, 54));
      s.position.set(-1.5 + i * 3, 2.25, 0.56); s.material.side = THREE.DoubleSide; scene.add(s);
      var s2 = plane(1.0, 0.32, signTex(t, '#16324f', '#ffffff', 384, 122, 54));
      s2.position.set(-1.5 + i * 3, 2.25, -4.06); s2.material.side = THREE.DoubleSide; scene.add(s2);
    });
    var cashSign = plane(1.3, 0.34, signTex('收银台', '#ff8a1f', '#ffffff', 384, 100, 58));
    cashSign.position.set(-4.5, 2.55, 3.0); cashSign.material.side = THREE.DoubleSide; scene.add(cashSign);
    var brSign = plane(1.0, 0.26, signTex('后仓 · 员工通道', '#23262b', '#e8e6e1', 512, 132, 46));
    brSign.position.set(-5.5, 2.38, -5.98); scene.add(brSign);
    var coldSign = plane(2.4, 0.2, signTex('冷藏 · 饮料', '#1e6fd9', '#ffffff', 768, 64, 42));
    coldSign.position.set(3.9, 2.32, -5.34); scene.add(coldSign);
    var cctvSign = plane(0.7, 0.24, signTex('店内已安装监控', '#f2f2ee', '#c5281c', 512, 176, 52));
    cctvSign.position.set(-7.97, 2.2, -2.5); cctvSign.rotation.y = Math.PI / 2; scene.add(cctvSign);
    var neonTex = ctex(512, 256, function (g, w, h) {
      g.clearRect(0, 0, w, h);
      g.shadowColor = '#ff8a1f'; g.shadowBlur = 24;
      g.fillStyle = '#ffb347'; g.font = '900 120px ' + FONT; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('24H', w / 2, 90);
      g.shadowColor = '#3d8bff'; g.shadowBlur = 18;
      g.fillStyle = '#8fc0ff'; g.font = '700 54px ' + FONT;
      g.fillText('鲸鱼便利', w / 2, 200);
    });
    // 招牌朝外；店内一侧另贴一张反过来的，这样从店里看也是正的
    var neonMat = new THREE.MeshBasicMaterial({ map: neonTex, transparent: true });
    [[6.26, 0], [6.24, Math.PI]].forEach(function (p) {
      var nm = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.9), neonMat);
      nm.position.set(-4.6, 1.85, p[0]); nm.rotation.y = p[1]; scene.add(nm);
    });
    W.neonMat = neonMat;

    /* ---------- 招聘启事 / 营业海报（红字是后来加的） ---------- */
    function posterTex(head, lines, red, bg, band) {
      return ctex(384, 512, function (g, w, h) {
        g.fillStyle = bg; g.fillRect(0, 0, w, h);
        speckle(g, w, h, 400, 0.06, false);
        g.fillStyle = band; g.fillRect(0, 0, w, 96);
        g.fillStyle = '#ffffff'; g.font = '700 56px ' + FONT; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(head, w / 2, 50);
        g.fillStyle = '#22252b'; g.font = '700 40px ' + FONT;
        lines.forEach(function (t, i) { g.fillText(t, w / 2, 170 + i * 62); });
        g.save();
        g.translate(w / 2, 420); g.rotate(-0.07);
        g.fillStyle = '#b0120a'; g.font = '700 44px ' + FONT;
        g.fillText(red, 0, 0);
        g.restore();
      });
    }
    var posterA = plane(0.5, 0.66, posterTex('招 聘', ['夜班店员 1 名', '待遇面议', '立即上岗'], '上一个去哪了？', '#f1eee4', '#c5281c'), { lit: true });
    posterA.position.set(-7.985, 1.72, -3.6); posterA.rotation.y = Math.PI / 2; scene.add(posterA);
    var posterB = plane(0.5, 0.66, posterTex('24H', ['本店全天营业', '欢迎光临'], '夜里不要数顾客', '#eef2f7', '#1e6fd9'), { lit: true });
    posterB.position.set(7.985, 2.3, 1.7); posterB.rotation.y = -Math.PI / 2; scene.add(posterB);

    /* ---------- 湿脚印 / 玻璃上的手印（事件触发后才出现） ---------- */
    var prints = new THREE.Group();
    var pm = new THREE.MeshBasicMaterial({ color: 0x050303, transparent: true, opacity: 0.8, depthWrite: false });
    var trail = [[-4.6, -11.5], [-4.9, -10.6], [-5.3, -9.6], [-5.5, -8.6], [-5.5, -7.6], [-5.5, -6.6], [-5.4, -5.6], [-5.2, -4.6],
      [-4.6, -3.6], [-3.6, -2.6], [-2.4, -1.9], [-1.0, -1.7], [0.3, -1.9], [1.6, -1.6], [2.8, -1.0], [3.0, 0.2], [3.0, 1.4]];
    trail.forEach(function (p, i) {
      var a = pathAng(trail, i), side = (i % 2 ? 1 : -1) * 0.11;
      var m = new THREE.Mesh(new THREE.CircleGeometry(0.095, 8), pm);
      m.scale.set(1, 1.9, 1);
      m.rotation.set(-Math.PI / 2, 0, Math.PI - a);
      m.position.set(p[0] + Math.cos(a) * side, 0.013, p[1] - Math.sin(a) * side);
      prints.add(m);
    });
    function pathAng(tr, i) {
      var n = tr[Math.min(i + 1, tr.length - 1)], q = tr[Math.max(i - 1, 0)];
      return Math.atan2(n[0] - q[0], n[1] - q[1]);
    }
    prints.visible = false; scene.add(prints); W.footprints = prints;

    var hands = new THREE.Group();
    var hm = new THREE.MeshBasicMaterial({ color: 0x1a0b0b, transparent: true, opacity: 0.85, depthWrite: false });
    [[-1.35, 1.38, 0.12], [0.45, 1.12, -0.18], [1.65, 1.52, 0.05]].forEach(function (h) {
      var palm = new THREE.Mesh(new THREE.CircleGeometry(0.09, 8), hm);
      palm.position.set(h[0], h[1], 6.03); palm.rotation.set(0, Math.PI, h[2]); hands.add(palm);
      for (var f = 0; f < 4; f++) {
        var a = -0.5 + f * 0.33 + h[2];
        var fg = new THREE.Mesh(new THREE.CircleGeometry(0.02, 6), hm);
        fg.scale.set(1, 3.4, 1);
        fg.position.set(h[0] + Math.sin(a) * 0.135, h[1] + Math.cos(a) * 0.135, 6.03);
        fg.rotation.set(0, Math.PI, -a); hands.add(fg);
      }
    });
    hands.visible = false; scene.add(hands); W.handprints = hands;

    /* ---------- 夜班守则（墙上的那张纸） ---------- */
    function drawRules(g, w, h, changed) {
      g.fillStyle = '#e9e2cd'; g.fillRect(0, 0, w, h);
      speckle(g, w, h, 600, 0.06, false);
      g.fillStyle = 'rgba(120,90,40,0.12)'; g.beginPath(); g.arc(430, 620, 90, 0, 7); g.fill();
      g.fillStyle = '#7a1f16'; g.font = '700 54px ' + FONT; g.textAlign = 'center';
      g.fillText('夜班守则', w / 2, 84);
      g.fillStyle = '#6b6252'; g.font = '22px ' + FONT;
      g.fillText('鲸鱼便利 24H · 夜班人员必读', w / 2, 124);
      g.textAlign = 'left'; g.fillStyle = '#2a2620'; g.font = '26px ' + FONT;
      var L = ['一、凌晨两点以后进店的顾客，', '    扫码时不要抬头看他们的脸。',
        '二、监控出现红屏，立刻去后仓', '    检查后门的锁。',
        '三、收音机自己响的时候，马上关掉。', '四、小票机自己出纸，把纸撕掉，', '    不要读。',
        '五、凌晨三点三十三分前后，', '    不要看监控。',
        '六、天亮之前，不要离开店里。'];
      L.forEach(function (t, i) { g.fillText(t, 42, 180 + i * 40); });
      if (changed) {
        g.fillStyle = '#b0120a'; g.font = '700 28px ' + FONT;
        g.fillText('七、不要相信店长。', 42, 180 + L.length * 40 + 14);
        g.font = '22px ' + FONT;
        g.fillText('八、它会学着你的样子。', 42, 180 + L.length * 40 + 50);
      }
      g.textAlign = 'right'; g.fillStyle = '#5b5244'; g.font = '24px ' + FONT;
      g.fillText('—— 店长', w - 44, 700);
    }
    var rulesTex = ctex(512, 720, function (g, w, h) { drawRules(g, w, h, false); });
    var rulesTex2 = ctex(512, 720, function (g, w, h) { drawRules(g, w, h, true); });
    var rules = plane(0.62, 0.87, rulesTex, { lit: true });
    rules.position.set(-7.985, 1.62, 4.7); rules.rotation.y = Math.PI / 2; scene.add(rules);
    W.rulesMesh = rules;
    W.setRules = function (changed) { rules.material.map = changed ? rulesTex2 : rulesTex; rules.material.needsUpdate = true; };

    /* ---------- 动态屏幕：时钟 / 收银机 / 监控 ---------- */
    var clock = { c: document.createElement('canvas') };
    clock.c.width = 256; clock.c.height = 128;
    clock.g = clock.c.getContext('2d');
    clock.tex = new THREE.CanvasTexture(clock.c);
    var clockM = plane(0.62, 0.31, clock.tex, {});
    clockM.position.set(-7.985, 2.5, 3.75); clockM.rotation.y = Math.PI / 2; scene.add(clockM);
    W.clock = clock;
    W.drawClock = function (s) {
      var g = clock.g;
      g.fillStyle = '#070808'; g.fillRect(0, 0, 256, 128);
      g.fillStyle = '#ff3b2f'; g.font = '700 84px "Consolas","Courier New",monospace';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.shadowColor = '#ff3b2f'; g.shadowBlur = 18;
      g.fillText(s, 128, 68);
      g.shadowBlur = 0;
      clock.tex.needsUpdate = true;
    };
    W.drawClock('00:00');

    var reg = { c: document.createElement('canvas') };
    reg.c.width = 320; reg.c.height = 200;
    reg.g = reg.c.getContext('2d');
    reg.tex = new THREE.CanvasTexture(reg.c);
    var regM = plane(0.46, 0.29, reg.tex, {});
    regM.position.set(-3.2, 1.42, 3.105); regM.rotation.y = Math.PI; scene.add(regM);
    W.reg = reg;
    W.drawReg = function (o) {
      var g = reg.g;
      g.fillStyle = '#062a2e'; g.fillRect(0, 0, 320, 200);
      g.fillStyle = '#12b8a6'; g.fillRect(0, 0, 320, 34);
      g.fillStyle = '#04211f'; g.font = '700 20px ' + FONT; g.textAlign = 'left'; g.textBaseline = 'middle';
      g.fillText('鲸鱼便利 POS', 12, 18);
      g.fillStyle = '#bff5ee'; g.font = '22px ' + FONT;
      g.fillText(o.line1 || '', 14, 68);
      g.fillText(o.line2 || '', 14, 104);
      g.font = '700 30px "Consolas",monospace'; g.fillStyle = '#ffffff';
      g.fillText(o.line3 || '', 14, 152);
      g.fillStyle = o.warn ? '#ff6a5e' : '#7fe0d2'; g.font = '16px ' + FONT;
      g.fillText(o.line4 || '', 14, 186);
      reg.tex.needsUpdate = true;
    };
    W.drawReg({ line1: '夜班  00:00', line2: '收银员：临时工', line3: '¥ 0.00', line4: '等待顾客' });

    var cctvTex = ctex(256, 160, function (g, w, h) {
      g.fillStyle = '#020a05'; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#1f7a3d'; g.lineWidth = 2;
      for (var i = 0; i < 9; i++) { g.beginPath(); g.moveTo(Math.random() * w, 0); g.lineTo(Math.random() * w, h); g.stroke(); }
      g.strokeRect(2, 2, w - 4, h - 4); g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
      g.fillStyle = '#35d07f'; g.font = '700 14px "Consolas",monospace'; g.fillText('CAM 01-04', 8, 18);
      g.fillStyle = '#ff3b30'; g.fillText('REC', w - 40, 18);
    });
    var cctvM = plane(0.6, 0.38, cctvTex, {});
    cctvM.position.set(-5.4, 1.42, 3.105); cctvM.rotation.y = Math.PI; scene.add(cctvM);
    W.cctvScreen = cctvM.material;

    /* ---------- 收音机指示灯 / 小票 ---------- */
    var dial = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.03), new THREE.MeshBasicMaterial({ color: 0x1a1a1a }));
    dial.position.set(-6.03, 1.2, 2.968); dial.rotation.y = Math.PI; scene.add(dial);
    W.radioDial = dial.material;
    var receipt = new THREE.Mesh(new THREE.PlaneGeometry(0.075, 0.34), NS.lam({ color: 0xf5f2e8, side: THREE.DoubleSide }));
    receipt.position.set(-2.72, 1.08, 2.86); receipt.rotation.y = Math.PI; receipt.rotation.x = 0.25;
    receipt.visible = false; scene.add(receipt);
    W.receipt = receipt;

    /* ---------- 门 ---------- */
    var bdPivot = new THREE.Group(); bdPivot.position.set(-6.04, 0, -6.0);
    var bd = boxMesh(1.08, 2.06, 0.06, 0x3a4654); bd.position.set(0.54, 1.03, 0);
    var bdWin = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.5), new THREE.MeshBasicMaterial({ color: 0x0a0f14 }));
    bdWin.position.set(0.54, 1.45, 0.035);
    var bdWin2 = bdWin.clone(); bdWin2.position.z = -0.035; bdWin2.rotation.y = Math.PI;
    var bdH = boxMesh(0.14, 0.04, 0.12, 0x9aa0a6); bdH.position.set(0.95, 1.05, 0);
    bdPivot.add(bd); bdPivot.add(bdWin); bdPivot.add(bdWin2); bdPivot.add(bdH);
    scene.add(bdPivot);
    W.backDoor = { pivot: bdPivot, open: false, a: 0 };
    W.colliders.push([-6.05, -6.22, -4.95, -5.98]);           // 后仓门（关门时挡路）
    var doorCol = W.colliders[W.colliders.length - 1];
    W.backDoor.col = doorCol;
    W.backDoor.openCol = [-6.12, -7.12, -5.96, -6.0];
    W.colliders.push(W.backDoor.openCol);

    var rdPivot = new THREE.Group(); rdPivot.position.set(-5.6, 0, -12.0);
    var rd = boxMesh(1.2, 2.06, 0.07, 0x4b5560); rd.position.set(0.6, 1.03, 0);
    var rdBar = boxMesh(0.9, 0.06, 0.1, 0x2b3036); rdBar.position.set(0.6, 1.05, 0.06);
    rdPivot.add(rd); rdPivot.add(rdBar);
    scene.add(rdPivot);
    var led = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6), new THREE.MeshBasicMaterial({ color: 0x35d07f }));
    led.position.set(-4.25, 1.35, -11.98); scene.add(led);
    W.rearDoor = { pivot: rdPivot, led: led.material };
    var black = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2.8), new THREE.MeshBasicMaterial({ color: 0x000000 }));
    black.position.set(-4.7, 1.2, -14.2); scene.add(black);

    /* ---------- 灯具 ----------
       注意：r128 非物理光照模式下，distance=0 的点光源不做任何距离衰减，
       所以这里必须给 distance（截止距离），才会按 (1-d/distance)^decay 衰减 */
    var L = {};
    L.ceil = [[-4, 3], [4, 3], [-4, -3], [4, -3]].map(function (p) {
      var pl = new THREE.PointLight(0xe2ecff, 0.46, 12, 1.1);
      pl.position.set(p[0], 2.6, p[1]); pl.userData.base = 0.46; scene.add(pl); return pl;
    });
    L.fridge = [[1.5, -4.7], [6.2, -4.7]].map(function (p) {
      var pl = new THREE.PointLight(0xa9d8ff, 0.36, 7, 1);
      pl.position.set(p[0], 1.5, p[1]); pl.userData.base = 0.36; scene.add(pl); return pl;
    });
    L.back = new THREE.PointLight(0xffcf8a, 0.6, 8, 1);
    L.back.position.set(0, -0.86, 0); L.back.userData.base = 0.6; W.lamp.add(L.back);
    L.counter = new THREE.PointLight(0xe2ecff, 0.42, 7.5, 1);
    L.counter.position.set(-4.4, 2.5, 2.1); L.counter.userData.base = 0.42; scene.add(L.counter);
    L.rest = new THREE.PointLight(0xdff5ea, 0.62, 7.5, 1);
    L.rest.position.set(-0.2, 2.7, -9.7); L.rest.userData.base = 0.62; scene.add(L.rest);
    L.street = new THREE.PointLight(0xffb066, 1.5, 22, 1);
    L.street.position.set(2.3, 6.0, 10.6); scene.add(L.street);
    L.amb = new THREE.AmbientLight(0x8fa3c4, 0.1); scene.add(L.amb);
    L.flash = new THREE.SpotLight(0xfff0d8, 0, 24, 0.46, 0.55, 1);
    L.flash.position.set(0.15, -0.1, 0);
    L.flash.target.position.set(0, 0, -1);
    W.lights = L;

    W.panels = L.ceil.map(function (pl) {
      var m = new THREE.MeshBasicMaterial({ color: 0xffffff });
      [-1.2, 1.2].forEach(function (dx) {
        var p = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.04, 0.46), m);
        p.position.set(pl.position.x + dx, 3.17, pl.position.z); scene.add(p);
      });
      return m;
    });
    W.panelCounter = new THREE.MeshBasicMaterial({ color: 0xffffff });
    var cp = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.04, 0.46), W.panelCounter);
    cp.position.set(-4.4, 3.17, 2.1); scene.add(cp);

    /* ---------- 交互点 ---------- */
    // 黑暗里偶尔会出现的眼睛
    W.eyeSpots = [[-6.4, 1.2, -11.85], [-7.45, 1.35, -5.3], [7.35, 1.2, -4.85], [-6.0, 1.05, 13.7], [-2.6, 1.3, -11.6],
      [-1.55, 1.0, -11.5], [1.2, 0.9, -11.6]];
    W.poi = {
      register: new THREE.Vector3(-3.2, 1.3, 3.0),
      cctv: new THREE.Vector3(-5.4, 1.4, 3.05),
      radio: new THREE.Vector3(-6.1, 1.2, 3.0),
      rules: new THREE.Vector3(-7.9, 1.62, 4.7),
      backdoor: new THREE.Vector3(-5.5, 1.1, -6.0),
      reardoor: new THREE.Vector3(-5.0, 1.1, -11.9),
      boxes: new THREE.Vector3(-6.7, 0.6, -10.4),
      restock: new THREE.Vector3(0.75, 0.9, -2.0),
      spill: new THREE.Vector3(4.0, 0.1, -4.3),
      note: new THREE.Vector3(-7.0, 1.05, -8.6),
      receipt: new THREE.Vector3(-2.72, 1.15, 2.95),
      frontdoor: new THREE.Vector3(0, 1.2, 5.85),
      items: [new THREE.Vector3(-4.6, 1.12, 3.0), new THREE.Vector3(-4.25, 1.12, 3.0), new THREE.Vector3(-3.9, 1.12, 3.0)],
      counter: new THREE.Vector3(-4.2, 0, 4.5),
      lightSwitch: new THREE.Vector3(-7.9, 1.3, 5.45),
      micro: new THREE.Vector3(-7.1, 1.25, 1.25),
      oden: new THREE.Vector3(-7.1, 1.25, 2.25),
      vend: new THREE.Vector3(7.3, 1.0, 3.7),
      posterA: new THREE.Vector3(-7.9, 1.72, -3.6),
      posterB: new THREE.Vector3(7.9, 2.3, 1.7),
      breaker: new THREE.Vector3(-2.1, 1.5, -7.2),
      wcDoor: new THREE.Vector3(-1.95, 1.1, -8.95),
      wcLight: new THREE.Vector3(-1.78, 1.3, -8.15),
      faucet: new THREE.Vector3(1.25, 1.0, -8.9),
      mirror: new THREE.Vector3(1.37, 1.55, -8.9),
      flush: new THREE.Vector3(0.85, 0.6, -11.5),
      stall: new THREE.Vector3(0.7, 1.1, -10.4),
      dryer: new THREE.Vector3(0.2, 1.25, -7.7),
      steam: new THREE.Vector3(-7.3, 1.36, 2.25),
      mop: new THREE.Vector3(-2.9, 0.9, -6.5)
    };

    /* ---------- 监控机位 ---------- */
    function cam(px, py, pz, tx, ty, tz) {
      var c = new THREE.PerspectiveCamera(72, 1, 0.1, 120);
      c.position.set(px, py, pz); c.lookAt(tx, ty, tz); return c;
    }
    W.cams = [
      cam(-7.4, 2.85, 5.4, -2.5, 1.0, 1.5),
      cam(7.5, 2.85, 5.5, 1.2, 0.9, -2.0),
      cam(7.2, 2.85, -4.9, 0, 1.0, 6.5),
      cam(-2.35, 2.7, -6.6, -5.6, 1.0, -10.6)
    ];
    // 探头模型：每个都能手动转一个角度
    var CAM_PRESETS = [
      [[-2.5, 1.0, 1.5], [-4.5, 1.2, -4.5]],
      [[1.2, 0.9, -2.0], [6.3, 1.0, 3.6]],
      [[0, 1.0, 6.5], [0, 1.2, -5.5]],
      [[-5.6, 1.0, -10.6], [-1.9, 1.2, -9.0]]
    ];
    W.camHeads = W.cams.map(function (c, i) {
      var g = new THREE.Group(); g.position.copy(c.position);
      var body = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.24), NS.lam({ color: 0xd0d0d0 }));
      var lens = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.02), new THREE.MeshBasicMaterial({ color: 0x111111 }));
      lens.position.z = 0.13;
      var led = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.01), new THREE.MeshBasicMaterial({ color: 0xff3b30 }));
      led.position.set(0.04, 0.03, 0.125);
      var arm = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.2, 0.03), NS.lam({ color: 0x8a8f96 }));
      arm.position.set(0, 0.13, -0.05);
      g.add(body); g.add(lens); g.add(led); g.add(arm);
      scene.add(g);
      var t = CAM_PRESETS[i][0];
      g.lookAt(t[0], t[1], t[2]);
      return { g: g, i: 0, idx: i };
    });
    W.setCam = function (i, k) {
      var t = CAM_PRESETS[i][k];
      W.cams[i].lookAt(t[0], t[1], t[2]);
      W.camHeads[i].g.lookAt(t[0], t[1], t[2]);
      W.camHeads[i].i = k;
    };

    return W;
  };
})();
