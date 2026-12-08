/* 夜班 · 67超市新翼：只按 NS.marketData 搭几何体（墙 / 地板 / 天花板 / 灯 / 门 / 道具 / 商品 / 探头）。
   不含任何玩法逻辑。对外接口：NS.buildMarket(scene, W, b) 与 NS.marketFx。 */
(function () {
  'use strict';
  var NS = (window.NS = window.NS || {});
  var THREE = window.THREE;
  var FONT = '"Microsoft YaHei","PingFang SC","Noto Sans SC",sans-serif';
  var WHITE = 0xffffff, DARK = 0x2a2d33, BLUE = 0x1e6fd9, ORANGE = 0xff8a1f, EXT = 0xb9b6ae;

  function ctex(w, h, draw) {
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    var t = new THREE.CanvasTexture(c);
    t.anisotropy = 8;
    return t;
  }
  function plane(w, h, tex, o) {
    o = o || {};
    var mat = o.lit
      ? NS.lam({ map: tex, transparent: !!o.transparent, depthWrite: !o.transparent })
      : new THREE.MeshBasicMaterial({ map: tex, transparent: !!o.transparent, fog: o.fog !== false });
    if (o.double) mat.side = THREE.DoubleSide;
    return new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  }
  function boxMesh(w, h, d, color, basic) {
    return new THREE.Mesh(new THREE.BoxGeometry(w, h, d),
      basic ? new THREE.MeshBasicMaterial({ color: color }) : NS.lam({ color: color }));
  }
  function speckle(g, w, h, n, alpha, light) {
    for (var i = 0; i < n; i++) {
      var v = Math.random();
      g.fillStyle = light ? 'rgba(255,255,255,' + (alpha * v) + ')' : 'rgba(0,0,0,' + (alpha * v) + ')';
      g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2);
    }
  }
  function signTex(w, h, bg, fg, lines) {
    return ctex(w, h, function (g) {
      g.fillStyle = bg; g.fillRect(0, 0, w, h);
      g.strokeStyle = fg; g.lineWidth = 4; g.strokeRect(6, 6, w - 12, h - 12);
      g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
      lines.forEach(function (l, i) {
        g.font = (l[1] || 700) + ' ' + (l[2] || 40) + 'px ' + FONT;
        g.fillText(l[0], w / 2, h * (i + 1) / (lines.length + 1), w - 30);
      });
    });
  }

  /* 运行期状态：存档恢复要能反复、可逆地改 */
  var S = { items: {}, spills: {}, doors: {} };

  /* ================================================================== */
  NS.buildMarket = function (scene, W, b) {
    var M = NS.marketData;
    if (!M) return;
    var rooms = M.rooms, poi = M.poi;

    function inRooms(x, z) {
      for (var k = 0; k < rooms.length; k++) {
        var r = rooms[k].rect;
        if (x > r[0] + 0.01 && x < r[2] - 0.01 && z > r[1] + 0.01 && z < r[3] - 0.01) return true;
      }
      return false;
    }
    function ceilAt(x, z) {
      for (var k = 0; k < rooms.length; k++) {
        var r = rooms[k].rect;
        if (x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3]) return rooms[k].ceil;
      }
      return 3.2;
    }

    /* ---------- 墙体：碰撞体 + 网格，室内一侧照卖场的样子加腰线 / 踢脚线 ---------- */
    M.walls.forEach(function (w) {
      var x0 = w[0], z0 = w[1], x1 = w[2], z1 = w[3], h = w[4];
      b.box((x0 + x1) / 2, h / 2, (z0 + z1) / 2, x1 - x0, h, z1 - z0, WHITE, 'wall');
      W.colliders.push([x0, z0, x1, z1]);
      var thinX = (x1 - x0) <= (z1 - z0);
      [[thinX ? x0 - 0.05 : (x0 + x1) / 2, thinX ? (z0 + z1) / 2 : z0 - 0.05, -1],
        [thinX ? x1 + 0.05 : (x0 + x1) / 2, thinX ? (z0 + z1) / 2 : z1 + 0.05, 1]].forEach(function (f) {
        if (!inRooms(f[0], f[1])) return;                       // 室外 / 被别的墙挡住的一面不加
        var cx = thinX ? (f[2] > 0 ? x1 + 0.011 : x0 - 0.011) : (x0 + x1) / 2;
        var cz = thinX ? (z0 + z1) / 2 : (f[2] > 0 ? z1 + 0.011 : z0 - 0.011);
        var sx = thinX ? 0.02 : x1 - x0, sz = thinX ? z1 - z0 : 0.02;
        b.box(cx, 1.05, cz, sx, 0.16, sz, BLUE);
        b.box(cx, 0.93, cz, sx, 0.05, sz, ORANGE);
        b.box(cx, 0.05, cz, sx, 0.1, sz, DARK, 'dark');
      });
    });
    // 东块西北 / 西南角：卖场东墙只到 z=-6.2 / 6.2，这里补上两个 0.3 / 0.1m 的墙垛，免得从新翼看过去有条缝
    b.box(8.2, 1.6, -6.35, 0.4, 3.2, 0.3, WHITE, 'wall'); W.colliders.push([8.0, -6.5, 8.4, -6.2]);
    b.box(8.2, 1.6, 6.25, 0.4, 3.2, 0.1, WHITE, 'wall'); W.colliders.push([8.0, 6.2, 8.4, 6.3]);
    // 卸货区层高 4.2m：四面墙在 3.2m 以上补一段
    [[4.2, -20.4, 10.6, -20.2], [10.4, -20.4, 10.6, -14.4], [4.2, -20.4, 4.4, -14.4], [4.2, -14.4, 10.6, -14.2]]
      .forEach(function (r) { b.box((r[0] + r[2]) / 2, 3.7, (r[1] + r[3]) / 2, r[2] - r[0], 1.0, r[3] - r[1], WHITE, 'wall'); });
    // 外墙面：刷白砌块
    b.quad(16.402, 1.6, -0.1, 12.8, 3.2, 'x+', EXT, 'block');        // 东块东墙
    b.quad(12.4, 1.6, 6.302, 8.0, 3.2, 'z+', EXT, 'block');           // 东块南墙
    b.quad(13.3, 1.6, -6.502, 6.2, 3.2, 'z-', EXT, 'block');          // 东块北墙（服务过道以东）
    b.quad(10.602, 1.6, -9.475, 5.95, 3.2, 'x+', EXT, 'block');       // 服务过道东墙
    b.quad(10.602, 1.6, -13.35, 2.1, 3.2, 'x+', EXT, 'block');        // 后区通道东端
    b.quad(10.602, 2.1, -17.4, 6.0, 4.2, 'x+', EXT, 'block');         // 卸货区东墙（含加高段）
    b.quad(1.3, 1.6, -20.402, 18.6, 3.2, 'z-', EXT, 'block');         // 北侧房间北墙
    b.quad(7.4, 3.7, -20.402, 6.4, 1.0, 'z-', EXT, 'block');          // 卸货区北墙加高段

    /* ---------- 地板 / 天花板 ---------- */
    var FLOOR_TAG = { wetTile: 'tile', frostTile: 'bathFloor', concrete: 'concFloor' };
    var FLOOR_COL = { wetTile: WHITE, frostTile: 0xd4e8ff, concrete: WHITE };
    var FLOOR_UV = { carpet: 1 / 1.2, lino: 1 / 1.6, wood: 1 / 1.8 };
    var FLOOR_TEX = {
      carpet: function () {
        return ctex(256, 256, function (g, w, h) {
          g.fillStyle = '#3b4654'; g.fillRect(0, 0, w, h);
          for (var i = 0; i < 5200; i++) {
            var v = 40 + Math.random() * 50;
            g.fillStyle = 'rgba(' + (v - 6) + ',' + (v + 4) + ',' + (v + 18) + ',0.5)';
            g.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5);
          }
        });
      },
      lino: function () {
        return ctex(256, 256, function (g, w, h) {
          g.fillStyle = '#9aa58f'; g.fillRect(0, 0, w, h);
          speckle(g, w, h, 3000, 0.10, false); speckle(g, w, h, 1400, 0.10, true);
          g.strokeStyle = 'rgba(60,70,56,0.35)'; g.lineWidth = 2;
          g.strokeRect(0, 0, w, h);
        });
      },
      wood: function () {
        return ctex(256, 256, function (g, w, h) {
          g.fillStyle = '#6b4a2e'; g.fillRect(0, 0, w, h);
          for (var i = 0; i < 4; i++) {
            g.fillStyle = 'rgba(0,0,0,' + (0.05 + Math.random() * 0.12) + ')';
            g.fillRect(0, i * 64, w, 64);
            g.strokeStyle = 'rgba(30,18,8,0.6)'; g.lineWidth = 2;
            g.beginPath(); g.moveTo(0, i * 64); g.lineTo(w, i * 64); g.stroke();
            var x = Math.random() * w;
            g.beginPath(); g.moveTo(x, i * 64); g.lineTo(x, i * 64 + 64); g.stroke();
          }
          speckle(g, w, h, 1200, 0.08, false);
        });
      }
    };
    function clip(r, o) {                       // 地板不许和先铺的那块重叠（重叠会 z-fight）
      if (r[0] < o[2] && r[2] > o[0] && r[1] < o[3] && r[3] > o[1]) {
        if (o[1] <= r[1] && o[3] < r[3]) r[1] = o[3];
        else if (o[3] >= r[3] && o[1] > r[1]) r[3] = o[1];
      }
    }
    var placed = [];
    rooms.forEach(function (rm) {
      var r = rm.rect.slice(), tag = FLOOR_TAG[rm.floor];
      placed.forEach(function (o) { clip(r, o); });
      placed.push(r);
      var w = r[2] - r[0], d = r[3] - r[1], cx = (r[0] + r[2]) / 2, cz = (r[1] + r[3]) / 2;
      if (tag) b.quad(cx, 0, cz, w, d, 'y+', FLOOR_COL[rm.floor], tag);
      else {
        var tex = FLOOR_TEX[rm.floor]();
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(w * FLOOR_UV[rm.floor], d * FLOOR_UV[rm.floor]);
        var fm = new THREE.Mesh(new THREE.PlaneGeometry(w, d), NS.lam({ map: tex }));
        fm.rotation.x = -Math.PI / 2; fm.position.set(cx, 0, cz); fm.receiveShadow = true;
        scene.add(fm);
      }
      b.quad(cx, rm.ceil, cz, rm.rect[2] - rm.rect[0], rm.rect[3] - rm.rect[1], 'y-',
        rm.ceil > 3.2 ? 0xb8b8b8 : WHITE, rm.ceil > 3.2 ? 'concFloor' : 'ceil');
    });
    // 门洞 / 通道口的地面
    b.quad(8.2, 0.001, 1.9, 0.4, 1.8, 'y+', WHITE, 'tile');             // 卖场东墙拱门
    b.quad(4.8, 0.001, -12.375, 1.2, 0.15, 'y+', WHITE, 'concFloor');   // 监控室门
    b.quad(9.6, 0.001, -12.375, 1.2, 0.15, 'y+', WHITE, 'concFloor');   // 服务过道口
    b.quad(-8.1, 0.001, -13.7, 0.2, 1.0, 'y+', WHITE, 'concFloor');    // 仓库东墙门洞
    // 室内门洞上方的过梁 + 门框
    [[4.2, -12.45, 5.4, -12.3], [-6.2, -14.4, -5.2, -14.2], [0.4, -14.4, 1.4, -14.2], [7.0, -14.4, 8.0, -14.2], [-5.6, -12.45, -4.4, -12.3]]
      .forEach(function (r) { b.box((r[0] + r[2]) / 2, 2.65, (r[1] + r[3]) / 2, r[2] - r[0], 1.1, r[3] - r[1], WHITE, 'wall'); });
    function frame(x0, z0, x1, z1, h) {
      var cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, wx = x1 - x0, wz = z1 - z0, t = 0.05, e = 0.03;
      if (wx <= wz) {
        b.box(cx, h / 2, z0 + t / 2, wx + 2 * e, h, t, DARK, 'dark');
        b.box(cx, h / 2, z1 - t / 2, wx + 2 * e, h, t, DARK, 'dark');
        b.box(cx, h - t / 2, cz, wx + 2 * e, t, wz, DARK, 'dark');
      } else {
        b.box(x0 + t / 2, h / 2, cz, t, h, wz + 2 * e, DARK, 'dark');
        b.box(x1 - t / 2, h / 2, cz, t, h, wz + 2 * e, DARK, 'dark');
        b.box(cx, h - t / 2, cz, wx, t, wz + 2 * e, DARK, 'dark');
      }
    }
    frame(8.0, 1.0, 8.4, 2.8, 2.4);
    frame(4.2, -12.45, 5.4, -12.3, 2.1);
    frame(-5.6, -12.45, -4.4, -12.3, 2.1);                              // 后门门洞（收货间 → 后区通道）
    b.quad(-5.0, 0.001, -12.225, 1.2, 0.45, 'y+', WHITE, 'concFloor');    // 后门门洞地面
    frame(0.4, -14.4, 1.4, -14.2, 2.1);
    frame(-6.2, -14.4, -5.2, -14.2, 2.1);
    frame(7.0, -14.4, 8.0, -14.2, 2.1);
    frame(-8.4, -14.2, -8.0, -13.2, 2.2);

    /* ---------- 灯：并进 W.lights.ceil / W.panels，闪烁与停电逻辑自动覆盖 ---------- */
    rooms.forEach(function (rm) {
      var L = rm.light, base = Math.round(L.intensity * 0.5 * 100) / 100;
      var pl = W.lighting.source(scene, L.color, base, L.range, 1);
      pl.position.set(L.x, rm.ceil - 0.6, L.z);
      pl.userData.base = base; pl.userData.col = pl.color.clone(); pl.userData.mkt = rm.id;
      W.lights.ceil.push(pl);
      var span = (rm.rect[2] - 0.3) - (rm.rect[0] + 0.3);
      var pw = Math.max(0.3, Math.min(1.6, span / 2 - 0.05));
      W.panels.push(W.lighting.panelPair(L.x, rm.ceil - 0.03, L.z, pw, pw / 2 + 0.05));
    });

    /* ---------- 门：pivot 在合页处，门扇朝走廊一侧开门把手 / 观察窗 ---------- */
    /* market-data.js 的门是 { id, hinge, width, col:[x0,z0,x1,z1], openYaw }；这里统一成几何体要的 x0/z0/x1/z1。
       两扇门都朝房间里开（dir：监控室 -1、办公室 +1），把手和观察窗朝走廊。 */
    var DOORS = (M.doors || []).map(function (d) {
      var c = d.col || [d.x0, d.z0, d.x1, d.z1];
      return { id: d.id, x0: c[0], z0: c[1], x1: c[2], z1: c[3], h: d.h || 2.1, dir: d.dir || (d.id === 'bossDoor' ? 1 : -1) };
    });
    if (!DOORS.length) DOORS = [
      { id: 'cctvDoor', x0: 4.2, z0: -12.45, x1: 5.4, z1: -12.3, h: 2.1, dir: -1 },
      { id: 'bossDoor', x0: 0.4, z0: -14.4, x1: 1.4, z1: -14.2, h: 2.1, dir: 1 }
    ];
    W.marketDoors = [];
    DOORS.forEach(function (d) {
      var zc = (d.z0 + d.z1) / 2, w = d.x1 - d.x0 - 0.1, h = d.h - 0.06;
      var sgn = zc > -13.3 ? -1 : 1;                 // 走廊在后区通道（z≈-13.3）那一侧
      var pivot = new THREE.Group(); pivot.position.set(d.x0 + 0.05, 0, zc);
      var leaf = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.06),
        [NS.lam({ color: 0x4a5058 }), NS.lam({ color: 0x4a5058 }), NS.lam({ color: 0x4a5058 }), NS.lam({ color: 0x4a5058 }),
          NS.lam({ color: 0x5b6169 }), NS.lam({ color: 0x5b6169 })]);
      leaf.position.set(w / 2, h / 2 + 0.01, 0); pivot.add(leaf);
      var win = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.46), new THREE.MeshBasicMaterial({ color: 0x0a0f14 }));
      win.position.set(w / 2, 1.45, sgn * 0.032); if (sgn < 0) win.rotation.y = Math.PI; pivot.add(win);
      var hd = boxMesh(0.14, 0.04, 0.1, 0x9aa0a6); hd.position.set(w - 0.12, 1.02, sgn * 0.05); pivot.add(hd);
      var plate = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.1),
        new THREE.MeshBasicMaterial({ map: signTex(256, 76, '#16233a', '#e8ecef', [[d.id === 'bossDoor' ? '经理室' : '监控室', 700, 44]]) }));
      plate.position.set(w / 2, 1.78, sgn * 0.033); if (sgn < 0) plate.rotation.y = Math.PI; pivot.add(plate);
      scene.add(pivot);
      var e = { id: d.id, pivot: pivot, col: [d.x0, d.z0, d.x1, d.z1], open: false, a: 0, x: (d.x0 + d.x1) / 2, z: zc, dir: d.dir };
      W.marketDoors.push(e); S.doors[d.id] = e;
    });

    /* ---------- 商品：每件一个独立网格 ---------- */
    W.marketItems = {};
    M.shelves.forEach(function (s) {
      var g = new THREE.Group();
      g.position.set(s.item[0], s.item[1], s.item[2]);
      var by = s.zone === 'unloading' ? -0.18 : -0.07;      // 商品底面相对 item 中心的高度
      if (s.kind === 'produce') {
        g.add(boxMesh(0.34, 0.03, 0.26, 0xb89a6a));
        [[-0.1, 0.05, -0.06], [0, 0.05, -0.07], [0.1, 0.05, -0.05], [-0.06, 0.05, 0.05], [0.06, 0.05, 0.06], [0, 0.11, 0]]
          .forEach(function (p, i) {
            var a = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), NS.lam({ color: i % 3 ? 0xb3261e : 0x8fae3a }));
            a.position.set(p[0], by + p[1], p[2]); g.add(a);
          });
      } else if (s.kind === 'bottle') {
        var body = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.2, 12), NS.lam({ color: 0xf2f4f6 }));
        body.position.y = by + 0.1; g.add(body);
        var neck = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.06, 10), NS.lam({ color: 0x1e6fd9 }));
        neck.position.y = by + 0.23; g.add(neck);
        var lab = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.047, 0.07, 12), NS.lam({ color: 0x1e6fd9 }));
        lab.position.y = by + 0.1; g.add(lab);
      } else if (s.kind === 'carton') {
        var c1 = boxMesh(0.2, 0.3, 0.14, 0xc9a15c); c1.position.y = by + 0.15; g.add(c1);
        var c2 = boxMesh(0.205, 0.05, 0.145, 0x8a1c16); c2.position.y = by + 0.2; g.add(c2);
      } else if (s.kind === 'glass') {
        var tray = boxMesh(0.3, 0.06, 0.12, 0xd9d2c0); tray.position.y = by + 0.03; g.add(tray);
        for (var ei = 0; ei < 6; ei++) {
          var egg = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), NS.lam({ color: 0xf3e9d8 }));
          egg.position.set(-0.11 + (ei % 3) * 0.11, by + 0.075, ei < 3 ? -0.028 : 0.028); g.add(egg);
        }
      } else {
        var can = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.14, 14), NS.lam({ color: 0x9aa0a6 }));
        can.position.y = by + 0.07; g.add(can);
        var lid = new THREE.Mesh(new THREE.CylinderGeometry(0.057, 0.057, 0.02, 14), NS.lam({ color: 0xb02a2a }));
        lid.position.y = by + 0.12; g.add(lid);
      }
      scene.add(g);
      W.marketItems[s.id] = { mesh: g, def: s };
      S.items[s.id] = { mesh: g, def: s, broken: false, vanished: false, debris: null };
    });

    /* ---------- 水渍 / 霜渍（默认关，由 marketFx.setSpill 控制） ---------- */
    [['freshSpill', 0x0d1a22, 0.55], ['frostSpill', 0xe4f2ff, 0.5]].forEach(function (sp) {
      var p = poi[sp[0]]; if (!p) return;
      var tex = ctex(128, 128, function (g, w, h) {
        for (var i = 0; i < 7; i++) {
          var x = w / 2 + (Math.random() - 0.5) * w * 0.4, y = h / 2 + (Math.random() - 0.5) * h * 0.4;
          var r = w * (0.14 + Math.random() * 0.16), gr = g.createRadialGradient(x, y, 0, x, y, r);
          gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.75, 'rgba(255,255,255,0.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
          g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
        }
      });
      var m = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5),
        new THREE.MeshBasicMaterial({ map: tex, color: sp[1], transparent: true, opacity: sp[2], depthWrite: false }));
      m.rotation.x = -Math.PI / 2; m.position.set(p[0], 0.012, p[2]); m.visible = false;
      scene.add(m); S.spills[sp[0]] = m;
    });

    /* ---------- 监控探头装饰（不动 W.cams / W.camHeads） ---------- */
    W.marketCamHeads = M.cams.map(function (c, i) {
      var cy = ceilAt(c.pos[0], c.pos[2]);
      b.box(c.pos[0], (c.pos[1] + cy) / 2, c.pos[2], 0.03, cy - c.pos[1], 0.03, 0x8a8f96, 'paintMetal');
      var g = new THREE.Group(); g.position.set(c.pos[0], c.pos[1], c.pos[2]);
      g.add(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.24), NS.lam({ color: 0xd0d0d0 })));
      var lens = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.02), new THREE.MeshBasicMaterial({ color: 0x111111 }));
      lens.position.z = 0.13; g.add(lens);
      var led = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.01), new THREE.MeshBasicMaterial({ color: 0xff3b30 }));
      led.position.set(0.04, 0.03, 0.125); g.add(led);
      scene.add(g); g.lookAt(c.look[0], c.look[1], c.look[2]);
      return { id: c.id, g: g, i: 0, idx: i };
    });

    /* ================= 道具 ================= */
    /* 生鲜区：3 个岛台 + 靠墙蛋品架 + 电子秤 + 价格牌 + 购物篮 + 躲藏用的货筐堆 */
    function island(cx, cz, w, d) {
      b.box(cx, 0.42, cz, w, 0.84, d, 0x3d4249, 'dark');
      b.box(cx, 0.86, cz, w + 0.04, 0.04, d + 0.04, 0xd6d9dc, 'metal');
      b.box(cx, 0.06, cz, w - 0.06, 0.12, d - 0.06, 0x24272c, 'dark');
      b.box(cx, 0.5, cz + d / 2 + 0.005, w - 0.1, 0.5, 0.01, BLUE);
      W.colliders.push([cx - w / 2, cz - d / 2, cx + w / 2, cz + d / 2]);
      NS.surf.shadow(scene, cx, cz, w + 0.3, d + 0.3, 0.45);
    }
    island(10.6, 3.65, 1.0, 0.7);        // 苹果（fr_apple）
    island(14.2, 3.65, 0.95, 0.7);       // 牛奶（fr_milk）
    island(12.4, 5.6, 1.0, 0.7);         // 红肠（fr_sausage）+ 电子秤
    b.box(15.98, 0.44, 1.2, 0.44, 0.88, 0.9, 0x3d4249, 'dark');         // 蛋品架（fr_egg）
    b.box(15.98, 0.9, 1.2, 0.48, 0.04, 0.94, 0xd6d9dc, 'metal');
    W.colliders.push([15.74, 0.75, 16.2, 1.65]);
    NS.surf.shadow(scene, 15.98, 1.2, 0.8, 1.2, 0.45);
    b.box(12.1, 0.9, 5.62, 0.26, 0.04, 0.22, 0x9aa0a6, 'metal');         // 电子秤
    b.box(12.1, 0.93, 5.62, 0.2, 0.06, 0.18, 0x3a3e45, 'dark');
    b.box(12.1, 1.04, 5.74, 0.22, 0.2, 0.03, 0x24272c, 'dark');
    var price = plane(1.3, 0.5, signTex(520, 200, '#f4f1e6', '#1e6fd9',
      [['生鲜 · 今日特价', 700, 46], ['苹果 ¥2   牛奶 ¥1   红肠 ¥2', 400, 30]]), { lit: true });
    price.position.set(poi.freshSign[0], poi.freshSign[1], 6.09); price.rotation.y = Math.PI; scene.add(price);
    [[3.3], [3.75]].forEach(function (p) {                                // 购物篮
      b.box(8.65, 0.1, p[0], 0.44, 0.2, 0.32, 0xc5281c);
      b.box(8.65, 0.2, p[0], 0.46, 0.02, 0.34, 0x8f1c14);
      b.box(8.65, 0.26, p[0], 0.04, 0.1, 0.3, 0x2b2f36, 'dark');
      W.colliders.push([8.43, p[0] - 0.16, 8.87, p[0] + 0.16]);
    });
    for (var cb = 0; cb < 3; cb++) {                                      // 躲藏点 freshbin：货筐堆
      b.box(15.65, 0.2 + cb * 0.36, 5.45, 0.6, 0.34, 0.6, cb % 2 ? 0x2f6f4a : 0x3a7f58, 'lam');
      b.box(15.65, 0.38 + cb * 0.36, 5.45, 0.62, 0.02, 0.62, 0x245a3b, 'lam');
    }
    W.colliders.push([15.35, 5.15, 15.95, 5.75]);
    NS.surf.shadow(scene, 15.65, 5.45, 1.0, 1.0, 0.45);

    /* 冷冻区：2 台卧式冷冻柜 + 冷库门（装饰）+ 躲藏用的货架 */
    function freezer(cx, cz, w) {
      b.box(cx, 0.44, cz, w, 0.88, 0.7, 0xdfe4e8, 'metal');
      b.box(cx, 0.9, cz, w - 0.06, 0.06, 0.62, 0xbfe0f5, 'gloss');
      b.box(cx, 0.05, cz, w - 0.04, 0.1, 0.66, 0x24272c, 'dark');
      b.box(cx, 0.5, cz + 0.355, w - 0.1, 0.3, 0.01, BLUE);
      W.colliders.push([cx - w / 2, cz - 0.35, cx + w / 2, cz + 0.35]);
      NS.surf.shadow(scene, cx, cz, w + 0.3, 1.0, 0.45);
    }
    freezer(11.2, -5.95, 1.6);
    freezer(14.6, -5.95, 1.6);
    b.box(16.14, 1.1, poi.walkIn[2], 0.1, 2.2, 1.2, 0xc9d2d8, 'metal');  // 冷库门（常闭）
    b.box(16.08, 1.1, poi.walkIn[2] + 0.45, 0.03, 0.3, 0.06, 0x9aa0a6, 'metal');
    b.box(16.08, 1.55, poi.walkIn[2], 0.02, 0.34, 0.34, 0x0a0f14, 'dark');
    b.box(16.1, 1.1, poi.walkIn[2], 0.06, 2.3, 0.08, 0x8a9096, 'paintMetal');
    b.box(15.7, 0.9, -2.4, 1.0, 1.8, 0.04, 0x33373d, 'dark');            // 躲藏点 freezer：靠东墙的货架
    [0.3, 0.9, 1.5].forEach(function (y) {
      b.box(15.7, y, -2.4, 1.0, 0.03, 0.8, 0xdadde0, 'metal');
      for (var x = 15.32; x < 16.1; x += 0.24) b.box(x, y + 0.13, -2.4, 0.18, 0.22, 0.5, 0x7fa8c8, 'lam');
    });
    b.box(15.7, 0.9, -2.78, 1.0, 1.8, 0.04, 0x33373d, 'dark');
    b.box(15.7, 0.9, -2.02, 1.0, 1.8, 0.04, 0x33373d, 'dark');
    W.colliders.push([15.2, -2.8, 16.2, -2.0]);
    NS.surf.shadow(scene, 15.7, -2.4, 1.3, 1.1, 0.45);

    /* 手推车和空箱放在卸货区东墙，给服务过道留连续净宽。 */
    var cartX = 10.05, cartZ = -18.1;
    b.box(cartX, 0.62, cartZ, 0.4, 0.42, 0.86, 0x9aa0a6, 'mesh');
    b.box(cartX, 0.4, cartZ, 0.4, 0.03, 0.86, 0x9aa0a6, 'paintMetal');
    b.beam([cartX, 0.9, cartZ + 0.41], [cartX, 1.02, cartZ + 0.46], 0.03, 0.03, 0x2b2f36, 'dark');
    b.box(cartX, 1.02, cartZ + 0.46, 0.42, 0.03, 0.03, 0xc5281c, 'dark');
    [[-0.17, -0.36], [0.17, -0.36], [-0.17, 0.36], [0.17, 0.36]].forEach(function (p) {
      b.box(cartX + p[0], 0.07, cartZ + p[1], 0.04, 0.14, 0.04, 0x1a1c1f, 'dark');
      b.box(cartX + p[0], 0.28, cartZ + p[1], 0.03, 0.24, 0.03, 0x8a8f96, 'paintMetal');
    });
    W.colliders.push([cartX - 0.2, cartZ - 0.45, cartX + 0.2, cartZ + 0.45]);
    NS.surf.shadow(scene, cartX, cartZ, 0.7, 1.2, 0.4);
    [[-18.9, 0.3], [-19.4, 0.24]].forEach(function (p) {
      b.box(cartX, p[1] / 2, p[0], 0.46, p[1], 0.44, 0xb89a6a, 'card');
      W.colliders.push([cartX - 0.23, p[0] - 0.22, cartX + 0.23, p[0] + 0.22]);
    });

    /* 监控室：监控台（4 块发光屏）+ 椅子 + 广播话筒 + 配电箱 */
    b.box(5.2, 0.37, -6.62, 3.2, 0.74, 0.55, 0x3a3f47, 'dark');
    b.box(5.2, 0.76, -6.62, 3.3, 0.04, 0.62, 0x4a515c, 'lam');
    W.colliders.push([3.6, -6.9, 6.8, -6.3]);
    [-1.2, -0.4, 0.4, 1.2].forEach(function (dx, i) {
      var scr = plane(0.62, 0.38, ctex(256, 160, function (g, w, h) {
        g.fillStyle = '#020a05'; g.fillRect(0, 0, w, h);
        g.strokeStyle = '#1f7a3d'; g.lineWidth = 2;
        for (var k = 0; k < 7; k++) { g.beginPath(); g.moveTo(Math.random() * w, 0); g.lineTo(Math.random() * w, h); g.stroke(); }
        g.strokeRect(2, 2, w - 4, h - 4);
        g.fillStyle = '#35d07f'; g.font = '700 15px "Consolas",monospace';
        g.fillText(['CAM 01 生鲜', 'CAM 02 冷冻', 'CAM 03 通道', 'CAM 04 卸货'][i], 8, 20);
        g.fillStyle = '#ff3b30'; g.fillText('REC', w - 44, 20);
      }), {});
      scr.position.set(5.2 + dx, 1.05, -6.72); scene.add(scr);
      b.box(5.2 + dx, 1.05, -6.745, 0.68, 0.44, 0.04, 0x16181c, 'dark');
      b.box(5.2 + dx, 0.83, -6.745, 0.1, 0.08, 0.06, 0x16181c, 'dark');
    });
    b.box(5.2, 0.45, -7.5, 0.46, 0.06, 0.46, 0x2b2f36, 'dark');         // 椅子（朝监控台）
    b.box(5.2, 0.72, -7.72, 0.44, 0.5, 0.06, 0x2b2f36, 'dark');
    b.box(5.2, 0.22, -7.5, 0.06, 0.44, 0.06, 0x8a8f96, 'paintMetal');
    b.box(5.2, 0.03, -7.5, 0.5, 0.04, 0.5, 0x24272c, 'dark');
    W.colliders.push([4.95, -7.75, 5.45, -7.25]);
    b.box(poi.paMic[0], 0.02, poi.paMic[2], 0.3, 0.04, 0.3, 0x24272c, 'dark');   // 广播话筒立架
    b.box(poi.paMic[0], 0.6, poi.paMic[2], 0.03, 1.16, 0.03, 0x8a8f96, 'paintMetal');
    b.box(poi.paMic[0], 1.2, poi.paMic[2], 0.06, 0.14, 0.06, 0x1a1c1f, 'dark');
    W.colliders.push([poi.paMic[0] - 0.12, poi.paMic[2] - 0.12, poi.paMic[0] + 0.12, poi.paMic[2] + 0.12]);
    b.box(1.86, poi.breaker2[1], poi.breaker2[2], 0.12, 0.7, 0.5, 0x8a9096, 'paintMetal');   // 配电箱
    b.box(1.925, poi.breaker2[1], poi.breaker2[2], 0.01, 0.6, 0.42, 0x6f757b, 'paintMetal');
    b.box(1.932, poi.breaker2[1] + 0.22, poi.breaker2[2], 0.012, 0.08, 0.14, 0xffd166);

    /* 后区通道：消防栓箱 + 警示牌 */
    b.box(-3.0, 1.3, -12.5, 0.7, 0.9, 0.1, 0xb02a2a, 'paintMetal');
    b.box(-3.0, 1.3, -12.555, 0.6, 0.8, 0.01, 0xd8dde2, 'gloss');
    b.box(-3.0, 1.3, -12.56, 0.5, 0.06, 0.012, 0xb02a2a, 'paintMetal');
    var warn = plane(0.9, 0.5, signTex(360, 200, '#e8c81e', '#16181a',
      [['后区通道', 700, 46], ['非工作人员 禁止入内', 700, 30]]), { lit: true });
    warn.position.set(6.5, 1.7, -14.19); scene.add(warn);

    /* 员工休息室：3 个储物柜 + 沙发 + 饮水机 + 小桌 */
    function locker(x0, x1, z0, z1) {
      var cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      b.box(cx, 0.95, cz, x1 - x0, 1.9, z1 - z0, 0x4a6a8a, 'paintMetal');
      b.box(x1 + 0.005, 0.95, cz, 0.01, 1.8, z1 - z0 - 0.1, 0x5b7c9c, 'paintMetal');
      b.box(x1 + 0.012, 1.0, z1 - 0.12, 0.02, 0.08, 0.04, 0x9aa0a6, 'metal');
      for (var y = 1.5; y < 1.8; y += 0.06) b.box(x1 + 0.012, y, cz, 0.012, 0.02, (z1 - z0) * 0.5, 0x2b3036, 'dark');
      W.colliders.push([x0, z0, x1, z1]);
    }
    locker(-8.0, -7.48, -16.65, -15.75);        // lockerA
    locker(-8.0, -7.48, -18.65, -17.75);        // lockerB
    locker(-3.7, -3.1, -20.2, -19.55);          // 躲藏点 loungeLocker
    b.box(-4.6, 0.22, -19.8, 1.8, 0.44, 0.7, 0x6b5a48, 'lam');            // 沙发
    b.box(-4.6, 0.62, -20.1, 1.8, 0.5, 0.14, 0x6b5a48, 'lam');
    b.box(-5.45, 0.4, -19.8, 0.12, 0.6, 0.7, 0x5a4b3c, 'lam');
    b.box(-3.75, 0.4, -19.8, 0.12, 0.6, 0.7, 0x5a4b3c, 'lam');
    W.colliders.push([-5.5, -20.2, -3.7, -19.45]);
    NS.surf.shadow(scene, -4.6, -19.8, 2.2, 1.1, 0.45);
    b.box(-3.2, 0.55, -15.2, 0.44, 1.1, 0.44, 0xe6e9ec, 'lam');           // 饮水机
    b.box(-3.2, 1.25, -15.2, 0.3, 0.3, 0.3, 0x7fc4ee, 'gloss');
    b.box(-3.2, 0.75, -15.43, 0.2, 0.16, 0.02, 0x24272c, 'dark');
    W.colliders.push([-3.42, -15.42, -2.98, -14.98]);
    b.box(-4.6, 0.4, -19.05, 0.8, 0.04, 0.5, 0x8a6a44, 'lam');            // 小桌
    [[-4.95, -19.25], [-4.25, -19.25], [-4.95, -18.85], [-4.25, -18.85]].forEach(function (p) {
      b.box(p[0], 0.19, p[1], 0.05, 0.38, 0.05, 0x2b2f36, 'dark');
    });
    W.colliders.push([-5.0, -19.3, -4.2, -18.8]);

    /* 老板办公室：办公桌 + 椅子 + 电话 + 保险柜 + 花名册 + 广播控制台 + 「67」招牌 */
    b.box(1.05, 0.37, -18.75, 2.1, 0.74, 0.7, 0x5b4630, 'lam');
    b.box(1.05, 0.76, -18.75, 2.2, 0.04, 0.8, 0x7a5c3c, 'lam');
    b.box(0.15, 0.37, -18.75, 0.3, 0.7, 0.66, 0x4a3826, 'lam');
    W.colliders.push([0.0, -19.1, 2.1, -18.4]);
    NS.surf.shadow(scene, 1.05, -18.75, 2.6, 1.2, 0.45);
    b.box(poi.bossPhone[0], 0.81, poi.bossPhone[2], 0.2, 0.05, 0.22, 0x24272c, 'dark');   // 电话
    b.box(poi.bossPhone[0], 0.85, poi.bossPhone[2] - 0.08, 0.22, 0.05, 0.07, 0x1a1c1f, 'dark');
    b.box(0.9, 0.45, -19.5, 0.5, 0.07, 0.5, 0x3a2f28, 'lam');            // 椅子
    b.box(0.9, 0.75, -19.72, 0.48, 0.55, 0.07, 0x3a2f28, 'lam');
    b.box(0.9, 0.22, -19.5, 0.06, 0.44, 0.06, 0x8a8f96, 'paintMetal');
    b.box(0.9, 0.03, -19.5, 0.52, 0.04, 0.52, 0x24272c, 'dark');
    W.colliders.push([0.65, -19.75, 1.15, -19.25]);
    b.box(-2.3, 0.55, poi.bossSafe[2], 0.6, 1.1, 0.7, 0x4a5058, 'paintMetal');   // 保险柜
    b.box(-1.99, 0.55, poi.bossSafe[2], 0.02, 1.0, 0.6, 0x3a4048, 'paintMetal');
    b.box(-1.97, 0.6, poi.bossSafe[2] + 0.15, 0.03, 0.16, 0.16, 0x9aa0a6, 'metal');
    b.box(-1.97, 0.6, poi.bossSafe[2] - 0.15, 0.03, 0.2, 0.05, 0x9aa0a6, 'metal');
    W.colliders.push([-2.6, poi.bossSafe[2] - 0.35, -2.0, poi.bossSafe[2] + 0.35]);
    var roster = plane(1.0, 0.7, ctex(400, 280, function (g, w, h) {
      g.fillStyle = '#e9e6dc'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#254931'; g.fillRect(0, 0, w, 54);
      g.fillStyle = '#f1eee4'; g.font = '700 30px ' + FONT; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('67 超市 · 员工花名册', w / 2, 28);
      g.fillStyle = '#2a2620'; g.font = '22px ' + FONT; g.textAlign = 'left';
      ['老板  小丑', '夜班  MJ（爱慕杰）', '理货  阿强', '收银  小美', '卸货  大刘'].forEach(function (t, i) {
        g.fillText(t, 28, 86 + i * 38);
        g.strokeStyle = '#8a8272'; g.lineWidth = 1; g.strokeRect(20, 70 + i * 38, w - 40, 32);
      });
    }), { lit: true });
    roster.position.set(poi.bossRoster[0], poi.bossRoster[1], -14.405); roster.rotation.y = Math.PI; scene.add(roster);
    b.box(3.8, 0.5, -19.4, 0.8, 1.0, 0.8, 0x3a3f47, 'dark');            // 广播控制台
    b.box(3.8, 1.02, -19.4, 0.84, 0.04, 0.84, 0x4a515c, 'lam');
    b.box(3.75, 1.14, -19.4, 0.1, 0.2, 0.5, 0x24272c, 'dark');
    b.box(3.62, 1.12, -19.4, 0.02, 0.06, 0.06, 0x35d07f);
    W.colliders.push([3.4, -19.8, 4.2, -19.0]);
    var logo = plane(1.7, 0.62, signTex(512, 186, '#12233f', '#ffd23a', [['67 超市', 700, 96], ['新翼 · 员工区', 400, 30]]), { lit: true });
    logo.position.set(0.9, 2.25, -20.195); scene.add(logo);

    /* 卸货区：3 个托盘 + 手推车 + 卷帘门（装饰）+ 地面黄线 */
    function pallet(cx, cz, stack, w) {
      w = w || 1.2;
      b.box(cx, 0.07, cz, w, 0.14, 1.0, 0xb89a6a, 'pallet');
      if (stack) b.box(cx, 0.28, cz, w - 0.1, 0.28, 0.9, 0xa88a5c, 'card');
      W.colliders.push([cx - w / 2, cz - 0.5, cx + w / 2, cz + 0.5]);
      NS.surf.shadow(scene, cx, cz, w + 0.4, 1.4, 0.5);
    }
    pallet(6.2, -16.4, true);              // palletA：货箱（un_box）
    pallet(8.8, -18.8, true);              // palletB：罐头（un_can）
    pallet(9.95, -19.6, false, 0.9);       // 躲藏点 dockPallet
    b.beam([9.75, 0.12, -15.6], [9.95, 1.25, -15.6], 0.035, 0.035, 0xa8281e, 'paintMetal');   // 手推车
    b.beam([9.75, 0.12, -15.2], [9.95, 1.25, -15.2], 0.035, 0.035, 0xa8281e, 'paintMetal');
    [0.45, 0.8, 1.15].forEach(function (y) { b.box(9.75 + (y - 0.12) * 0.177, y, -15.4, 0.03, 0.03, 0.4, 0xa8281e, 'paintMetal'); });
    b.box(9.62, 0.012, -15.4, 0.26, 0.02, 0.44, 0x8a8f96, 'paintMetal');
    W.colliders.push([9.45, -15.7, 10.05, -15.1]);
    b.quad(poi.rollup[0], 1.5, -20.195, 3.0, 3.0, 'z+', WHITE, 'shutter');   // 卷帘门（常闭）
    b.box(poi.rollup[0] - 1.56, 1.5, -20.17, 0.12, 3.0, 0.08, 0x8a9096, 'paintMetal');
    b.box(poi.rollup[0] + 1.56, 1.5, -20.17, 0.12, 3.0, 0.08, 0x8a9096, 'paintMetal');
    b.box(poi.rollup[0], 3.08, -20.17, 3.24, 0.16, 0.1, 0x8a9096, 'paintMetal');
    b.quad(5.0, 0.004, -17.35, 0.1, 5.5, 'y+', 0xffd23a, 'line', [0, 0, 1, 13.75]);    // 地面黄线
    b.quad(10.05, 0.004, -17.35, 0.1, 5.5, 'y+', 0xffd23a, 'line', [0, 0, 1, 13.75]);
    b.quad(7.5, 0.004, -14.62, 5.1, 0.1, 'y+', 0xffd23a, 'line', [0, 0, 12.75, 1]);
  };

  /* ================================================================== */
  NS.marketFx = {
    setBroken: function (id, on) {
      var it = S.items[id]; if (!it) return;
      it.broken = !!on;
      if (it.broken && !it.debris) {
        var s = it.def, g = new THREE.Group();
        g.position.set(s.floor[0], 0.02, s.floor[1]);
        var col = s.kind === 'glass' ? 0xdfeaf2 : s.kind === 'produce' ? 0xa83228 : s.kind === 'can' ? 0x9aa0a6 : 0xc9a15c;
        for (var k = 0; k < 9; k++) {
          var m = new THREE.Mesh(new THREE.BoxGeometry(0.03 + Math.random() * 0.05, 0.012, 0.02 + Math.random() * 0.04), NS.lam({ color: col }));
          m.position.set((Math.random() - 0.5) * 0.5, 0.006, (Math.random() - 0.5) * 0.5); m.rotation.y = Math.random() * 3.14;
          g.add(m);
        }
        var puddle = new THREE.Mesh(new THREE.CircleGeometry(0.24, 14),
          new THREE.MeshBasicMaterial({ color: 0x0d1216, transparent: true, opacity: 0.5, depthWrite: false }));
        puddle.rotation.x = -Math.PI / 2; puddle.position.y = 0.004; g.add(puddle);
        if (it.mesh.parent) it.mesh.parent.add(g);
        it.debris = g;
      }
      it.mesh.visible = !it.broken && !it.vanished;
      if (it.debris) it.debris.visible = it.broken && !it.vanished;
    },
    setVanished: function (id, on) {
      var it = S.items[id]; if (!it) return;
      it.vanished = !!on;
      it.mesh.visible = !it.broken && !it.vanished;
      if (it.debris) it.debris.visible = it.broken && !it.vanished;
    },
    setSpill: function (id, on) {
      var m = S.spills[id]; if (m) m.visible = !!on;
    },
    setDoor: function (id, open, a) {
      var d = S.doors[id]; if (!d) return;
      d.open = !!open;
      if (a !== undefined) d.a = a;
      d.pivot.rotation.y = d.dir * d.a * 1.5;
    },
    doorIds: function () { return ['bossDoor', 'cctvDoor']; }
  };
})();
