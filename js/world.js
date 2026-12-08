/* 夜班 · 场景搭建（便利店 + 收货间 + 仓库 + 店外停车场） */
(function () {
  'use strict';
  var NS = (window.NS = window.NS || {});
  var THREE = window.THREE;

  /* ---------- 画布贴图 ---------- */
  var FONT = '"Microsoft YaHei","PingFang SC","Noto Sans SC",sans-serif';
  function ctex(w, h, draw) {
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    var t = new THREE.CanvasTexture(c);
    t.anisotropy = 8;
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
      ? NS.lam({ map: tex, transparent: !!o.transparent, depthWrite: !o.transparent })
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
  /* 商品包装随机取图集里的一格，再用顶点色做一点明暗差 */
  function tint() { var v = 0.78 + Math.random() * 0.22; return new THREE.Color(v, v, v); }

  function wetGlassMaterial() {
    var map = ctex(256, 256, function (g, w, h) {
      for (var i = 0; i < 74; i++) {
        var len = 3 + Math.random() * Math.random() * 37;
        var x = Math.random() * w, y = len + 2 + Math.random() * (h - len - 5);
        var glint = g.createLinearGradient(0, y - len, 0, y);
        glint.addColorStop(0, 'rgba(171,203,232,0)');
        glint.addColorStop(1, 'rgba(202,227,248,0.55)');
        g.strokeStyle = glint;
        g.lineWidth = 0.45 + Math.random() * 0.7;
        g.beginPath();
        g.moveTo(x + 1.6, y - len);
        g.quadraticCurveTo(x - 1.4, y - len * 0.55, x, y);
        g.stroke();
        g.fillStyle = 'rgba(214,238,255,0.38)';
        g.beginPath(); g.ellipse(x, y, 0.8, 1.3, 0, 0, Math.PI * 2); g.fill();
      }
    });
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    var mat = new THREE.MeshBasicMaterial({
      map: map, transparent: true, opacity: 0.60, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending, depthWrite: false
    });
    if (NS.tex) NS.tex.loadHero('glass_rain.png', { repeat: true, noMaps: true }, function (rec) {
      mat.map = rec.tex; mat.opacity = 0.52; mat.needsUpdate = true;
    });
    return mat;
  }
  function runoffPane(w, h, material) {
    var geo = new THREE.PlaneGeometry(w, h);
    var uv = geo.getAttribute('uv');
    for (var i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * w / h);
    return new THREE.Mesh(geo, material);
  }
  function outdoorRain(scene) {
    var floor = 0.07, height = 6.8, farZ = 19.5, width = 20;
    var drops = Array.from({ length: 340 }, function (_, i) {
      var z = i < 135 ? 6.45 + Math.random() * 3.2 : 9.65 + Math.random() * (farZ - 9.65);
      return {
        x: (Math.random() - 0.5) * width, y: floor + Math.random() * height, z: z,
        speed: 5.8 + Math.random() * 4, length: 0.12 + Math.random() * 0.31
      };
    });
    var positions = new THREE.BufferAttribute(new Float32Array(drops.length * 6), 3);
    positions.setUsage(THREE.DynamicDrawUsage);
    var colors = new Float32Array(drops.length * 6);
    drops.forEach(function (drop, i) {
      // 路灯下的雨偏暖，玻璃店面前的雨只吃到一点冷光。
      var lamp = Math.max(0, 1 - Math.hypot(drop.x - 2.3, drop.z - 10.6) / 7.5);
      var shade = 0.28 + lamp * 0.52;
      colors.set([shade * (0.57 + lamp * 0.43), shade * 0.81, shade * (1 - lamp * 0.38)], i * 6);
    });
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', positions);
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 3.4, 13), 14);
    scene.add(new THREE.LineSegments(geo, new THREE.LineBasicMaterial({
      vertexColors: true, transparent: true, opacity: 0.53, depthWrite: false, blending: THREE.AdditiveBlending
    })));
    function update(dt) {
      drops.forEach(function (drop, i) {
        drop.y -= dt * drop.speed;
        if (drop.y < floor) drop.y += height;
        var fall = height + floor - drop.y;
        var x = drop.x + fall * 0.14, z = drop.z + fall * 0.03;
        // 雨丝下端亮，上端淡出。
        var end = Math.min(drop.length, height + floor - drop.y);
        positions.setXYZ(i * 2, x, drop.y, z);
        positions.setXYZ(i * 2 + 1, x - end * 0.14, drop.y + end, z - end * 0.03);
      });
      positions.needsUpdate = true;
    }
    update(0);
    return update;
  }

  function pavementGlints(scene) {
    var map = ctex(128, 128, function (g, w, h) {
      g.save();
      g.translate(0, h * 0.35);
      g.scale(1, 0.30);
      var glow = g.createRadialGradient(w * 0.5, h * 0.5, 0, w * 0.5, h * 0.5, w * 0.5);
      glow.addColorStop(0, 'rgba(255,255,255,0.58)');
      glow.addColorStop(0.42, 'rgba(255,255,255,0.28)');
      glow.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = glow; g.fillRect(0, 0, w, h);
      g.restore();
      g.globalCompositeOperation = 'destination-out';
      for (var y = 48; y < 80; y += 2 + Math.random() * 3) {
        g.fillStyle = 'rgba(0,0,0,' + (0.18 + Math.random() * 0.3) + ')';
        g.fillRect(0, y, w, 0.5 + Math.random() * 1.2);
      }
    });
    var road = new THREE.MeshBasicMaterial({
      map: map, color: 0xffa864, opacity: 0.23, transparent: true,
      blending: THREE.AdditiveBlending, depthWrite: false
    });
    var shop = road.clone();
    shop.color.setHex(0xa0c9ff);
    shop.opacity = 0.29;
    var geo = new THREE.PlaneGeometry(1, 1);
    [
      [-4.9, 7.45, 3.2, 4.4, 0.064, shop],
      [-1.3, 7.86, 1.2, 2.8, 0.064, shop],
      [3.7, 7.23, 2.1, 3.8, 0.064, shop],
      [1.9, 10.3, 4.9, 7.1, 0.012, road],
      [4.5, 12.2, 2.8, 4.4, 0.012, road],
      [-2.4, 13.3, 3.5, 5.3, 0.012, road]
    ].forEach(function (p) {
      var m = new THREE.Mesh(geo, p[5]);
      m.rotation.x = -Math.PI / 2;
      m.scale.set(p[2], p[3], 1);
      m.position.set(p[0], p[4], p[1]);
      scene.add(m);
    });
    return shop;
  }

  function parkedScooter(scene, W) {
    var group = new THREE.Group();
    group.position.set(-2.35, 0.06, 7.35);
    group.rotation.y = -0.1;
    var rubber = NS.lam({ color: 0x171b1f, specular: 0x282828 });
    var metal = NS.lam({ color: 0x89939a, specular: 0x50575e, shininess: 32 });
    var body = NS.lam({ color: 0x537078, specular: 0x4b5c66, shininess: 42 });
    var lamp = new THREE.MeshBasicMaterial({ color: 0x74848b });
    var round = new THREE.SphereGeometry(1, 14, 8), up = new THREE.Vector3(0, 1, 0);
    function shape(geometry, material, x, y, z, parent) {
      var mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x, y, z); (parent || group).add(mesh);
      return mesh;
    }
    function oval(material, x, y, z, w, h, d, parent) {
      var mesh = shape(round, material, x, y, z, parent);
      mesh.scale.set(w, h, d);
      return mesh;
    }
    function rod(from, to, radius, material, parent) {
      var start = new THREE.Vector3().fromArray(from), end = new THREE.Vector3().fromArray(to);
      var delta = end.clone().sub(start), center = start.addScaledVector(delta, 0.5);
      var mesh = shape(new THREE.CylinderGeometry(radius, radius, delta.length(), 8), material, center.x, center.y, center.z, parent);
      mesh.quaternion.setFromUnitVectors(up, delta.normalize());
    }
    var wheelR = shape(new THREE.CylinderGeometry(0.23, 0.23, 0.109, 20), rubber, -0.62, 0.23, 0); wheelR.rotation.x = Math.PI / 2;
    var wheelF = shape(new THREE.CylinderGeometry(0.23, 0.23, 0.109, 20), rubber, 0.62, 0.23, 0); wheelF.rotation.x = Math.PI / 2;
    [-0.62, 0.62].forEach(function (x) {
      shape(new THREE.CylinderGeometry(0.134, 0.134, 0.121, 14), metal, x, 0.23, 0).rotation.x = Math.PI / 2;
      oval(body, x, 0.47, 0, 0.26, 0.078, 0.11);
    });
    oval(body, -0.37, 0.53, 0, 0.42, 0.22, 0.177);
    oval(rubber, -0.34, 0.75, 0, 0.38, 0.079, 0.178);
    oval(body, 0.075, 0.34, 0, 0.46, 0.062, 0.159);
    oval(body, 0.42, 0.60, 0, 0.146, 0.28, 0.18).rotation.z = -0.24;
    var handleGroup = new THREE.Group();
    handleGroup.position.set(0.34, 0.96, 0);
    group.add(handleGroup);
    oval(rubber, 0.13, -0.09, 0, 0.12, 0.092, 0.145, handleGroup);
    oval(lamp, 0.232, -0.087, 0, 0.03, 0.068, 0.09, handleGroup);
    oval(new THREE.MeshBasicMaterial({ color: 0x692922 }), -0.747, 0.59, 0, 0.032, 0.04, 0.098);
    [-0.07, 0.07].forEach(function (z) { rod([0.62, 0.23, z], [0.43, 0.85, z], 0.024, metal); });
    rod([0.43, 0.85, 0], [0.34, 1.01, 0], 0.036, metal);
    rod([0, 0.05, -0.25], [0, 0.05, 0.25], 0.019, metal, handleGroup);
    [-1, 1].forEach(function (side) {
      rod([0, 0.05, side * 0.19], [0, 0.05, side * 0.31], 0.031, rubber, handleGroup);
    });
    rod([-0.30, 0.30, 0.08], [-0.42, 0.012, 0.24], 0.018, metal);

    var headLight = new THREE.SpotLight(0xfff4d6, 0, 26, 0.52, 0.5, 1);
    headLight.position.set(0.58, 0.88, 0);
    headLight.target.position.set(6.0, 0.2, 0);
    group.add(headLight); group.add(headLight.target);

    /* 联机逃亡拖挂的超市手推车（平时隐藏，多人上车时出现） */
    var cartGroup = new THREE.Group();
    cartGroup.position.set(-1.55, 0, 0);
    cartGroup.visible = false;
    shape(new THREE.BoxGeometry(0.86, 0.42, 0.54), NS.lam({ color: 0x9aa0a6, wireframe: false }), 0, 0.56, 0, cartGroup);
    shape(new THREE.BoxGeometry(0.82, 0.04, 0.50), metal, 0, 0.36, 0, cartGroup);
    shape(new THREE.BoxGeometry(0.04, 0.04, 0.56), NS.lam({ color: 0xc5281c }), -0.45, 0.92, 0, cartGroup);
    rod([-0.42, 0.77, -0.24], [-0.45, 0.92, -0.24], 0.02, metal, cartGroup);
    rod([-0.42, 0.77, 0.24], [-0.45, 0.92, 0.24], 0.02, metal, cartGroup);
    rod([0.42, 0.42, 0], [0.85, 0.48, 0], 0.018, metal, cartGroup); // 挂钩连杆
    [[-0.34, -0.22], [0.34, -0.22], [-0.34, 0.22], [0.34, 0.22]].forEach(function (w) {
      shape(new THREE.CylinderGeometry(0.08, 0.08, 0.04, 12), rubber, w[0], 0.08, w[1], cartGroup).rotation.x = Math.PI / 2;
      shape(new THREE.BoxGeometry(0.03, 0.28, 0.03), metal, w[0], 0.22, w[1], cartGroup);
    });
    group.add(cartGroup);

    scene.add(group);
    var shadowMesh = NS.surf.shadow(scene, group.position.x, group.position.z, 1.94, 0.68, 0.54, 0.064);
    var scooterCol = [-3.25, 7.02, -1.47, 7.78];
    W.colliders.push(scooterCol);
    W.scooterLight = lamp;
    W.scooter = {
      group: group, home: { x: -2.35, y: 0.06, z: 7.35, yaw: -0.1 },
      lamp: lamp, headLight: headLight, wheelF: wheelF, wheelR: wheelR,
      handle: handleGroup, cart: cartGroup, shadow: shadowMesh, col: scooterCol
    };
  }

  /* ================================================================== */
  NS.buildWorld = function (scene, renderer) {
    var W = { colliders: [], poi: {} };
    W.hideSpots = {
      counter: { x: -4.25, y: 0.43, z: 2.88, fx: -4.25, fz: 2.18, yaw: Math.PI, node: 'reg' },
      racks: [
        { x: -21.2, y: 0.48, z: -16.2, fx: -21.2, fz: -15.24, yaw: Math.PI, node: 'rackW' },
        { x: -14.8, y: 0.48, z: -19.6, fx: -14.8, fz: -20.56, yaw: 0, node: 'rackN' }
      ]
    };
    scene.background = new THREE.Color(0x04060a);
    scene.fog = new THREE.FogExp2(0x04060a, 0.046);

    var regions = [
      { id: 'sales', rect: [-8.4, -6.25, 8.4, 6.3] },
      { id: 'receiving', rect: [-8.4, -12.2, 1.6, -6.25] },
      { id: 'warehouse_front', rect: [-24.2, -16.0, -8.25, -6.25] },
      { id: 'warehouse_back', rect: [-24.2, -26.2, -8.25, -16.0] }
    ];
    var b = NS.createZoneBatch(regions.concat(NS.marketData ? NS.marketData.rooms : []));
    var lighting = W.lighting = NS.createLighting(scene);
    var WHITE = 0xffffff, DARK = 0x2a2d33;

    /* ---------- 地面 / 天花板 ---------- */
    b.quad(0, 0, 0, 16, 12, 'y+', WHITE, 'floor');              // 店内抛光地砖
    b.quad(0, 3.2, 0, 16, 12, 'y-', WHITE, 'ceil');             // 矿棉板吊顶
    b.quad(-5, 0, -9, 6, 6, 'y+', WHITE, 'concFloor');          // 后仓水泥地
    b.quad(-5, 3.2, -9, 6, 6, 'y-', 0xb8b8b8, 'concFloor');
    b.quad(-0.2, 0.002, -9.7, 3.2, 4.2, 'y+', WHITE, 'bathFloor');
    b.quad(-0.2, 2.9, -9.7, 3.2, 4.2, 'y-', WHITE, 'ceil');
    b.quad(0, -0.02, 27, 90, 68, 'y+', WHITE, 'asphalt');       // 店外停车场及 45m 逃亡高速路

    // 逃亡公路中线虚线与「67超市出口」霓虹拱门（z = 38m）
    for (var lz = 10; lz <= 42; lz += 3.6) {
      b.quad(0, 0.005, lz, 0.22, 1.8, 'y+', 0xf4c430);
    }
    [-5.5, 5.5].forEach(function (px) {
      [14, 24, 34].forEach(function (pz) {
        b.box(px, 2.4, pz, 0.14, 4.8, 0.14, 0x3b4048, 'steel');
        b.box(px > 0 ? px - 0.5 : px + 0.5, 4.75, pz, 1.1, 0.1, 0.16, 0x3b4048, 'steel');
        var sl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.18), new THREE.MeshBasicMaterial({ color: 0xffd166 }));
        sl.position.set(px > 0 ? px - 0.85 : px + 0.85, 4.68, pz);
        scene.add(sl);
      });
    });
    (function buildExitArch() {
      var az = 38;
      b.box(-4.8, 2.3, az, 0.34, 4.6, 0.34, 0x222831, 'steel');
      b.box(4.8, 2.3, az, 0.34, 4.6, 0.34, 0x222831, 'steel');
      b.box(0, 4.75, az, 10.2, 0.65, 0.42, 0x161a22, 'dark');
      var archSign = plane(6.4, 0.9, ctex(768, 128, function (g, w, h) {
        g.fillStyle = '#0e131a'; g.fillRect(0, 0, w, h);
        g.strokeStyle = '#ffd54f'; g.lineWidth = 8; g.strokeRect(8, 8, w - 16, h - 16);
        g.fillStyle = '#ffd54f'; g.font = '700 62px ' + FONT; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText('67超市出口 · 狂飙自由大道', w / 2, h / 2 + 2);
      }), { lit: false });
      archSign.position.set(0, 4.75, az - 0.24);
      archSign.rotation.y = Math.PI;
      scene.add(archSign);
    })();

    /* ---------- 墙体 ---------- */
    b.box(-8.1, 1.6, 0, 0.2, 3.2, 12.4, WHITE, 'wall');
    b.box(8.1, 1.6, -2.6, 0.2, 3.2, 7.2, WHITE, 'wall');            // 东墙北段（拱门以北）
    b.box(8.1, 1.6, 4.5, 0.2, 3.2, 3.4, WHITE, 'wall');             // 东墙南段（拱门以南）
    b.box(8.1, 2.8, 1.9, 0.2, 0.8, 1.8, WHITE, 'wall');             // 拱门过梁（门洞 z∈[1.0,2.8]，高 2.4m）
    b.box(-7.025, 1.6, -6.1, 1.95, 3.2, 0.2, WHITE, 'wall');           // 后墙左段（后仓门左侧）
    b.box(1.625, 1.6, -6.1, 13.15, 3.2, 0.2, WHITE, 'wall');           // 后墙右段
    b.box(-5.5, 2.65, -6.1, 1.1, 1.1, 0.2, WHITE, 'wall');             // 门楣
    // 墙面腰线
    b.box(-7.99, 1.05, 0, 0.02, 0.16, 12, 0x1e6fd9);
    b.box(-7.99, 0.93, 0, 0.02, 0.05, 12, 0xff8a1f);
    b.box(7.99, 1.05, -2.5, 0.02, 0.16, 7.0, 0x1e6fd9);
    b.box(7.99, 1.05, 4.4, 0.02, 0.16, 3.2, 0x1e6fd9);
    b.box(7.99, 0.93, -2.5, 0.02, 0.05, 7.0, 0xff8a1f);
    b.box(7.99, 0.93, 4.4, 0.02, 0.05, 3.2, 0xff8a1f);
    b.box(1.6, 1.05, -5.99, 13.0, 0.16, 0.02, 0x1e6fd9);
    b.box(1.6, 0.93, -5.99, 13.0, 0.05, 0.02, 0xff8a1f);
    // 踢脚线
    b.box(-7.985, 0.05, 0, 0.03, 0.1, 12, DARK, 'dark');
    b.box(7.985, 0.05, -2.5, 0.03, 0.1, 7.0, DARK, 'dark');
    b.box(7.985, 0.05, 4.4, 0.03, 0.1, 3.2, DARK, 'dark');
    b.box(-7.025, 0.05, -5.985, 1.95, 0.1, 0.03, DARK, 'dark');
    b.box(1.525, 0.05, -5.985, 12.95, 0.1, 0.03, DARK, 'dark');
    // 后仓
    b.box(-8.1, 1.6, -10.45, 0.2, 3.2, 3.3, WHITE, 'conc');         // 后仓西墙（门洞以北）：墙后就是仓库
    b.box(-8.1, 1.6, -6.1, 0.2, 3.2, 0.2, WHITE, 'conc');           // 门洞以南的门垛
    b.box(-8.1, 2.9, -7.5, 0.2, 0.6, 2.6, WHITE, 'conc');           // 门楣（门洞 z∈[-8.8,-6.2]，高 2.6m）
    b.box(-1.9, 1.6, -10.75, 0.2, 3.2, 2.7, WHITE, 'conc');         // 右墙（后段）
    b.box(-1.9, 1.6, -7.2, 0.2, 3.2, 2.6, WHITE, 'conc');           // 右墙（前段）
    b.box(-1.9, 2.65, -8.95, 0.2, 1.1, 0.9, WHITE, 'conc');         // 卫生间门楣
    b.box(-1.9, 1.05, -9.43, 0.26, 2.1, 0.06, DARK, 'dark');       // 卫生间门框
    b.box(-1.9, 1.05, -8.47, 0.26, 2.1, 0.06, DARK, 'dark');
    b.box(-6.8, 1.6, -12.1, 2.4, 3.2, 0.2, WHITE, 'conc');
    b.box(-3.1, 1.6, -12.1, 2.6, 3.2, 0.2, WHITE, 'conc');
    b.box(-5.0, 2.65, -12.1, 1.2, 1.1, 0.2, WHITE, 'conc');
    // 门框
    b.box(-6.08, 1.05, -6.02, 0.08, 2.1, 0.26, DARK, 'dark');
    b.box(-4.92, 1.05, -6.02, 0.08, 2.1, 0.26, DARK, 'dark');
    b.box(-5.63, 1.05, -12.02, 0.08, 2.1, 0.26, 0x343a42, 'dark');
    b.box(-4.37, 1.05, -12.02, 0.08, 2.1, 0.26, 0x343a42, 'dark');

    /* ---------- 墙面上的小东西：插座、面板 ---------- */
    function socket(x, y, z, ax, sgn) {   // ax：墙面朝向的轴；sgn：朝室内的方向
      if (ax === 'x') {
        b.box(x + sgn * 0.006, y, z, 0.012, 0.086, 0.086, 0xe6e6e0);
        b.box(x + sgn * 0.013, y + 0.014, z, 0.004, 0.02, 0.012, 0x1a1c1f);
        b.box(x + sgn * 0.013, y - 0.014, z, 0.004, 0.02, 0.012, 0x1a1c1f);
      } else {
        b.box(x, y, z + sgn * 0.006, 0.086, 0.086, 0.012, 0xe6e6e0);
        b.box(x, y + 0.014, z + sgn * 0.013, 0.012, 0.02, 0.004, 0x1a1c1f);
        b.box(x, y - 0.014, z + sgn * 0.013, 0.012, 0.02, 0.004, 0x1a1c1f);
      }
    }
    socket(-8, 0.35, -1.2, 'x', 1);
    socket(-8, 0.35, 0.2, 'x', 1);
    socket(8, 0.35, 4.8, 'x', -1);
    socket(8, 0.35, -5.3, 'x', -1);
    socket(-2.4, 0.35, -6, 'z', 1);
    socket(-3.8, 1.25, -6, 'z', 1);

    /* ---------- 天花板设备：出风口、烟感、喷淋 ---------- */
    [[0, 1.6], [0, -3.2]].forEach(function (p) {
      b.box(p[0], 3.185, p[1], 0.96, 0.03, 0.96, 0xd8dadb);
      b.quad(p[0], 3.168, p[1], 0.86, 0.86, 'y-', WHITE, 'vent');
    });
    [[2.2, 0.4], [-2.2, -2.4], [-5.5, 0.6]].forEach(function (p) {
      b.box(p[0], 3.18, p[1], 0.11, 0.04, 0.11, 0xe4e6e6);
      b.box(p[0], 3.155, p[1], 0.05, 0.012, 0.05, 0xc9cccc);
    });
    [[-3, 4.6], [3, 4.6], [-3, -4.8], [3, -4.8], [0, 0]].forEach(function (p) {
      b.box(p[0], 3.17, p[1], 0.05, 0.06, 0.05, 0x9aa0a6, 'metal');
      b.box(p[0], 3.135, p[1], 0.07, 0.012, 0.07, 0xb02a2a);
    });

    /* ---------- 店面玻璃墙 ---------- */
    b.box(-4.4, 0.15, 6.1, 7.2, 0.3, 0.2, DARK, 'dark');
    b.box(4.4, 0.15, 6.1, 7.2, 0.3, 0.2, DARK, 'dark');
    b.box(0, 2.85, 6.1, 16.4, 0.7, 0.2, DARK, 'dark');
    [-0.86, 0.86, -3.3, 3.3, -5.7, 5.7].forEach(function (x) { b.box(x, 1.4, 6.1, 0.12, 2.2, 0.2, DARK, 'dark'); });
    b.box(0, 2.44, 6.1, 1.6, 0.12, 0.2, DARK, 'dark');
    // 门头的风幕机
    b.box(0, 2.62, 5.9, 1.9, 0.2, 0.2, 0xd8dadb);
    b.box(0, 2.51, 5.9, 1.7, 0.02, 0.14, DARK, 'dark');
    var glassMat = new THREE.MeshBasicMaterial({ color: 0x9fc4e8, transparent: true, opacity: 0.09, depthWrite: false, side: THREE.DoubleSide });
    var runoffMat = wetGlassMaterial();
    [-1, 1].forEach(function (sd) {
      var gp = new THREE.Mesh(new THREE.PlaneGeometry(7.14, 2.2), glassMat);
      gp.position.set(sd * 4.43, 1.4, 6.1); scene.add(gp);
      var runoff = runoffPane(7.14, 2.2, runoffMat);
      runoff.position.set(gp.position.x, gp.position.y, 6.104); scene.add(runoff);
    });
    // 店门：两扇能滑开的玻璃门
    var leafMat = new THREE.MeshBasicMaterial({ color: 0x9fc4e8, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide });
    var leafL = new THREE.Group(), leafR = new THREE.Group();
    [[-1, leafL], [1, leafR]].forEach(function (p) {
      var gl = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 2.3), leafMat); gl.position.set(0, 1.15, 0); p[1].add(gl);
      var runoff = runoffPane(0.8, 2.3, runoffMat);
      runoff.position.set(0, 1.15, 0.006); p[1].add(runoff);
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
    // 门口地垫 + 一摞购物篮
    b.quad(0, 0.008, 5.25, 1.7, 1.0, 'y+', WHITE, 'mat');
    for (var bk = 0; bk < 5; bk++) {
      b.box(1.55, 0.1 + bk * 0.075, 5.3, 0.44, 0.2, 0.32, 0xc5281c);
      b.box(1.55, 0.2 + bk * 0.075, 5.3, 0.46, 0.02, 0.34, 0x8f1c14);
    }
    W.colliders.push([1.3, 5.1, 1.8, 5.5]);

    /* ---------- 收银台 ---------- */
    // 台面下的空位从店员侧进去，在面板横缝里能看见顾客侧地面。
    b.box(-5.82, 0.52, 3.0, 1.36, 1.04, 0.8, 0x4a515c, 'lam');
    b.box(-3.02, 0.52, 3.0, 1.04, 1.04, 0.8, 0x4a515c, 'lam');
    b.box(-4.5, 1.06, 3.0, 4.1, 0.04, 0.9, 0xd6d9dc, 'metal');
    b.box(-5.795, 0.55, 3.41, 1.31, 0.7, 0.02, 0x1e6fd9);
    b.box(-3.045, 0.55, 3.41, 0.99, 0.7, 0.02, 0x1e6fd9);
    b.box(-4.34, 0.76, 3.38, 1.60, 0.56, 0.06, 0x1e6fd9);
    b.box(-4.34, 0.18, 3.38, 1.60, 0.36, 0.06, 0x1e6fd9);
    b.box(-5.745, 0.62, 2.59, 1.21, 0.5, 0.02, 0x6a717c, 'lam');
    b.box(-3.095, 0.62, 2.59, 0.89, 0.5, 0.02, 0x6a717c, 'lam');
    b.box(-4.34, 0.99, 2.63, 1.60, 0.1, 0.06, 0x6a717c, 'paintMetal');
    b.box(-7.0, 0.52, 1.75, 2.0, 1.04, 1.7, 0x4a515c, 'lam');        // 转角柜
    b.box(-7.0, 1.06, 1.75, 2.0, 0.04, 1.7, 0xd6d9dc, 'metal');
    // 烟柜
    b.box(-7.82, 2.0, 1.75, 0.3, 1.8, 2.6, 0x3a3e45, 'dark');
    for (var sy = 1.2; sy < 2.8; sy += 0.32) {
      b.box(-7.66, sy, 1.75, 0.04, 0.02, 2.5, 0x9aa0a6, 'metal');
      for (var sz = 0.6; sz < 2.9; sz += 0.13) {
        if (Math.random() < 0.08) continue;
        b.box(-7.68, sy + 0.13, sz, 0.05, 0.22, 0.1, tint(), 'prod');
      }
    }
    // 收银机
    b.box(-3.2, 1.18, 3.08, 0.52, 0.2, 0.4, 0x24272c, 'dark');
    b.box(-3.2, 1.42, 3.14, 0.5, 0.34, 0.06, 0x24272c, 'dark');
    b.box(-3.42, 1.1, 2.86, 0.14, 0.04, 0.14, 0x3a3e45, 'dark');     // 扫码枪底座
    b.box(-3.42, 1.16, 2.86, 0.05, 0.1, 0.05, 0x3a3e45, 'dark');
    // 监控显示器
    b.box(-5.4, 1.14, 3.12, 0.24, 0.12, 0.2, 0x24272c, 'dark');
    b.box(-5.4, 1.42, 3.14, 0.66, 0.44, 0.06, 0x1c1f24, 'dark');
    // 收音机
    b.box(-6.1, 1.17, 3.06, 0.38, 0.18, 0.16, 0x4a382e, 'lam');
    b.box(-6.1, 1.18, 2.975, 0.3, 0.1, 0.01, 0x1a1512, 'dark');
    b.box(-6.24, 1.2, 2.97, 0.09, 0.09, 0.02, 0x8c8c8c, 'metal');
    // 小票机
    b.box(-2.72, 1.15, 3.02, 0.24, 0.14, 0.28, 0x34373d, 'dark');
    b.box(-2.72, 1.225, 3.02, 0.16, 0.012, 0.06, 0x0c0d0e, 'dark');
    // 柜台前的小货架：口香糖、电池、打火机
    [0, 1, 2].forEach(function (t) {
      b.box(-4.6, 1.1 + t * 0.07, 3.3 - t * 0.04, 0.9, 0.02, 0.12, 0xd9dbde, 'metal');
      for (var gx = -4.98; gx < -4.22; gx += 0.1) {
        if (Math.random() < 0.12) continue;
        b.box(gx, 1.15 + t * 0.07, 3.3 - t * 0.04, 0.08, 0.08, 0.06, tint(), 'prod');
      }
    });
    // 招财猫：收银台上唯一"像活物"的东西（头单独成组，恶意度升高以后会慢慢转过来盯着你）
    (function () {
      var g = new THREE.Group(), white = new THREE.MeshPhongMaterial({ color: 0xf3f0e8, emissive: 0x1a1917, specular: 0x2a2a2a, shininess: 36 });
      var body = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 10), white); body.scale.set(1, 1.15, 0.9); body.position.y = 0.085; g.add(body);
      var head = new THREE.Group(); head.position.y = 0.2; g.add(head);
      var skull = new THREE.Mesh(new THREE.SphereGeometry(0.062, 14, 10), white); head.add(skull);
      [-1, 1].forEach(function (s) {
        var ear = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.045, 4), white); ear.position.set(s * 0.04, 0.058, 0); head.add(ear);
        var eye = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.008, 0.004), new THREE.MeshBasicMaterial({ color: 0x111111 }));
        eye.position.set(s * 0.024, 0.008, 0.059); head.add(eye);
      });
      var nose = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.008, 0.004), new THREE.MeshBasicMaterial({ color: 0xb0281c }));
      nose.position.set(0, -0.014, 0.061); head.add(nose);
      var paw = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.09, 8), white); paw.position.set(0.062, 0.2, 0.02); paw.rotation.z = -0.35; g.add(paw);
      var coin = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.008, 12), NS.lam({ color: 0xd9a520 }));
      coin.rotation.x = Math.PI / 2; coin.position.set(-0.012, 0.12, 0.07); g.add(coin);
      var collar = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.008, 6, 14), NS.lam({ color: 0xc5281c }));
      collar.rotation.x = Math.PI / 2; collar.position.y = 0.158; g.add(collar);
      g.position.set(-2.62, 1.08, 2.68); g.rotation.y = 0.25; scene.add(g);
      W.cat = { group: g, head: head, paw: paw };
    })();
    // 店灯开关（收银台后面的墙上）
    b.box(-7.985, 1.3, 5.45, 0.02, 0.16, 0.1, 0xe8e8e8);
    var swLed = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.05, 0.03), new THREE.MeshBasicMaterial({ color: 0x35d07f }));
    swLed.position.set(-7.972, 1.3, 5.45); scene.add(swLed);
    W.switchLed = swLed.material;
    // 微波炉（转角柜上，炉门朝店里）
    b.box(-7.3, 1.25, 1.25, 0.38, 0.32, 0.52, 0x24272c, 'dark');
    var mwPivot = new THREE.Group(); mwPivot.position.set(-7.1, 1.25, 1.0);
    var mwDoor = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.26, 0.34), NS.lam({ color: 0x2f3339 }));
    mwDoor.position.set(0, 0, 0.17); mwPivot.add(mwDoor); scene.add(mwPivot);
    var mwGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.2), new THREE.MeshBasicMaterial({ color: 0x0a0a0a }));
    mwGlow.position.set(-7.105, 1.25, 1.25); mwGlow.rotation.y = Math.PI / 2; scene.add(mwGlow);
    W.micro = { pivot: mwPivot, open: false, a: 0 };
    W.microGlow = mwGlow.material;
    // 关东煮（转角柜上，锅盖能掀开；实拍 6 格高汤食材贴图覆在锅顶）
    b.box(-7.3, 1.2, 2.25, 0.36, 0.24, 0.5, 0x9aa0a6, 'metal');
    b.box(-7.3, 1.31, 2.25, 0.3, 0.03, 0.44, 0x2a1a12, 'dark');
    var odenMat = NS.lam({ color: 0x5c3a22, specular: 0x3a3228, shininess: 36 });
    var odenSoup = new THREE.Mesh(new THREE.PlaneGeometry(0.30, 0.44), odenMat);
    odenSoup.rotation.x = -Math.PI / 2; odenSoup.rotation.z = Math.PI / 2;
    odenSoup.position.set(-7.3, 1.326, 2.25); scene.add(odenSoup);
    if (NS.tex) NS.tex.loadHero('oden_soup.jpg', { repeat: false, normStrength: 0.6 }, function (rec) {
      odenMat.color.setHex(0xffffff); odenMat.map = rec.tex;
      if (rec.normal) { odenMat.normalMap = rec.normal; odenMat.normalScale.set(0.35, 0.35); }
      odenMat.needsUpdate = true;
    });
    var lidPivot = new THREE.Group(); lidPivot.position.set(-7.48, 1.33, 2.25);
    var lid = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.02, 0.5), NS.lam({ color: 0x9aa0a6 }));
    lid.position.set(0.18, 0, 0); lidPivot.add(lid); scene.add(lidPivot);
    W.odenLid = lidPivot;

    /* ---------- 货架 ---------- */
    function gondola(x, z0, z1, gap) {
      var len = z1 - z0, zc = (z0 + z1) / 2;
      b.box(x, 0.075, zc, 1.0, 0.15, len, 0x33373d, 'dark');
      b.box(x, 0.95, zc, 0.04, 1.7, len, 0xd0d3d6, 'metal');
      b.box(x, 1.82, zc, 1.0, 0.04, len, 0x33373d, 'dark');
      [0.2, 0.62, 1.04, 1.46].forEach(function (y) {
        [-1, 1].forEach(function (sx) {
          b.box(x + sx * 0.26, y, zc, 0.46, 0.03, len, 0xdadde0, 'metal');
          b.quad(x + sx * 0.492, y, zc, len, 0.045, sx > 0 ? 'x+' : 'x-', WHITE, 'tag', [0, 0, len / 0.24, 1]);
          for (var z = z0 + 0.1; z < z1 - 0.12;) {
            var w = 0.16 + Math.random() * 0.08, h = 0.12 + Math.random() * 0.17, d = 0.24 + Math.random() * 0.1;
            if (z + w > z1 - 0.06) break;
            var inGap = gap && sx === gap.side && z > gap.z0 - 0.1 && z + w < gap.z1 + 0.1;
            if (!inGap && Math.random() > 0.06) {
              b.box(x + sx * (0.49 - d / 2 - 0.02), y + 0.015 + h / 2, z + w / 2, d, h, w, tint(), 'prod');
            }
            z += w + 0.02 + Math.random() * 0.03;
          }
        });
      });
      b.box(x, 0.95, z0 - 0.02, 1.0, 1.8, 0.04, 0x1e6fd9);
      b.box(x, 0.95, z1 + 0.02, 1.0, 1.8, 0.04, 0x1e6fd9);
      W.colliders.push([x - 0.55, z0 - 0.06, x + 0.55, z1 + 0.06]);
    }
    gondola(-1.5, -4, 0.5);
    gondola(1.5, -4, 0.5, { side: -1, z0: -2.7, z1: -1.3 });
    gondola(4.5, -4, 0.5);
    // 靠墙货架（右墙）
    b.box(7.845, 0.9, -2.0, 0.21, 1.8, 5.0, 0x33373d, 'dark');
    for (var wy = 0.25; wy < 1.7; wy += 0.36) {
      b.box(7.55, wy, -2.0, 0.4, 0.03, 4.9, 0xdadde0, 'metal');
      b.quad(7.348, wy, -2.0, 4.9, 0.045, 'x-', WHITE, 'tag', [0, 0, 4.9 / 0.24, 1]);
      for (var wz = -4.35; wz < 0.35;) {
        var ww = 0.18 + Math.random() * 0.1;
        if (wz + ww > 0.42) break;
        b.box(7.5, wy + 0.015 + 0.11, wz + ww / 2, 0.3, 0.22, ww, tint(), 'prod');
        wz += ww + 0.03;
      }
    }
    W.colliders.push([7.4, -4.55, 8, 0.55]);

    /* ---------- 冷柜 ---------- */
    b.box(3.9, 1.2, -5.78, 8.0, 2.0, 0.44, 0x1b1e23, 'dark');
    b.box(3.9, 2.32, -5.7, 8.0, 0.24, 0.7, 0x1e6fd9);
    b.box(3.9, 0.1, -5.7, 8.0, 0.2, 0.7, 0x2a2d33, 'dark');
    var fridgeLabels = new NS.Batch();
    for (var fx = 0.1; fx <= 7.95; fx += 1.3) b.box(fx, 1.2, -5.34, 0.06, 2.0, 0.06, 0x33373d, 'dark');
    for (var fy = 0.42; fy < 2.1; fy += 0.42) {
      b.box(3.9, fy, -5.5, 7.8, 0.02, 0.3, 0xd3d9de, 'metal');
      for (var bx = 0.25; bx < 7.8; bx += 0.15) {
        if (Math.random() < 0.1) continue;
        var bottleColor = tint();
        b.box(bx, fy + 0.155, -5.47, 0.09, 0.26, 0.09, bottleColor, 'lam');
        b.box(bx, fy + 0.30, -5.47, 0.05, 0.035, 0.05, bottleColor, 'lam');
        fridgeLabels.quad(bx, fy + 0.15, -5.423, 0.085, 0.20, 'z+', bottleColor, 'prod');
      }
    }
    W.colliders.push([-0.1, -6, 8, -5.3]);
    W.fridgeLabels = fridgeLabels.build();
    W.fridgeLabels.traverse(function (m) { if (m.isMesh) m.receiveShadow = true; });
    scene.add(W.fridgeLabels);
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
    // 货架（靠西墙，门洞以北）
    for (var k = 0; k < 3; k++) b.box(-7.5, 1.0, -11.6 + k * 1.2, 0.06, 2.0, 0.06, 0x4a4f55, 'paintMetal');
    for (var k2 = 0; k2 < 3; k2++) b.box(-7.1, 1.0, -11.6 + k2 * 1.2, 0.06, 2.0, 0.06, 0x4a4f55, 'paintMetal');
    [0.35, 1.0, 1.65].forEach(function (y) {
      b.box(-7.3, y, -10.4, 0.5, 0.04, 2.4, 0x5a6068, 'paintMetal');
      [[-11.54, -10.46], [-10.34, -9.26]].forEach(function (span) {
        for (var z = span[0]; z < span[1];) {
          var w2 = 0.30 + Math.random() * 0.18, h2 = 0.25 + Math.random() * 0.25;
          if (z + w2 > span[1]) break;
          b.box(-7.3, y + 0.02 + h2 / 2, z + w2 / 2, 0.34, h2, w2, tint(), 'card');
          z += w2 + 0.06;
        }
      });
    });
    W.colliders.push([-8, -11.75, -7.0, -9.05]);
    // 三页日记各自的位置：储物柜里（工服口袋）、卫生间洗手台上、仓库最里面那托货上
    var NOTE_SPOTS = [
      { p: [-2.248, 1.13, -10.74], r: [0, -Math.PI / 2, 0.1] },
      { p: [1.1, 0.878, -8.78], r: [-Math.PI / 2, 0, 0.3] },
      { p: [-13.2, 0.623, -25.3], r: [-Math.PI / 2, 0, -0.2] }
    ];
    var noteGeo = new THREE.PlaneGeometry(0.26, 0.30);
    var noteMat = NS.lam({ color: 0xece5d0, side: THREE.DoubleSide, emissive: 0x2e2a22 });
    W.notes = NOTE_SPOTS.map(function (s) {
      var mesh = new THREE.Mesh(noteGeo, noteMat);
      mesh.position.fromArray(s.p); mesh.rotation.fromArray(s.r);
      mesh.visible = false; scene.add(mesh);
      return mesh;
    });
    // 货堆（搬货点），下面垫着木托盘
    b.box(-6.62, 0.06, -10.92, 1.3, 0.12, 1.25, 0x8a6a3c, 'lam');
    var pile = [[-6.9, 0.37, -10.6], [-6.35, 0.37, -10.75], [-6.85, 0.37, -11.15], [-6.9, 0.87, -10.8], [-6.3, 0.37, -11.25]];
    pile.forEach(function (p) { b.box(p[0], p[1], p[2], 0.5, 0.5, 0.5, tint(), 'card'); });
    W.colliders.push([-7.2, -11.55, -6.0, -10.3]);
    // 靠墙的梯子
    (function () {
      var g = new THREE.Group(), lm = NS.lam({ color: 0x9aa0a6 });
      [-0.19, 0.19].forEach(function (s) {
        var rail = new THREE.Mesh(new THREE.BoxGeometry(0.035, 2.0, 0.05), lm); rail.position.set(0, 1.0, s); g.add(rail);
      });
      for (var rg = 0.3; rg < 1.9; rg += 0.3) {
        var rung = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.38), lm); rung.position.set(0, rg, 0); g.add(rung);
      }
      g.position.set(-2.32, 0, -9.97); g.rotation.z = -0.14; scene.add(g);
    })();
    W.colliders.push([-2.5, -10.2, -2.0, -9.75]);
    // 急救箱（右墙）
    b.box(-2.03, 1.5, -6.75, 0.06, 0.24, 0.32, 0xe8e8e4);
    b.box(-2.062, 1.5, -6.75, 0.004, 0.14, 0.04, 0xc5281c);
    b.box(-2.062, 1.5, -6.75, 0.004, 0.04, 0.14, 0xc5281c);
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
    b.box(-2.03, 1.5, -7.2, 0.06, 0.56, 0.42, 0x4a4f55, 'dark');
    b.box(-2.065, 1.62, -7.2, 0.01, 0.1, 0.3, 0x15181c, 'dark');
    var lever = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.06), new THREE.MeshBasicMaterial({ color: 0xff3b30 }));
    lever.position.set(-2.09, 1.6, -7.2); scene.add(lever);
    W.lever = lever;
    // 员工储物柜（右墙靠里）
    b.box(-2.03, 0.9, -11.15, 0.04, 1.8, 1.2, 0x5a6570, 'paintMetal');
    b.box(-2.21, 0.9, -11.74, 0.42, 1.8, 0.03, 0x5a6570, 'paintMetal');
    b.box(-2.21, 0.9, -10.56, 0.42, 1.8, 0.03, 0x5a6570, 'paintMetal');
    b.box(-2.21, 1.79, -11.15, 0.42, 0.03, 1.2, 0x5a6570, 'paintMetal');
    b.box(-2.21, 0.02, -11.15, 0.42, 0.04, 1.2, 0x5a6570, 'paintMetal');
    b.box(-2.21, 0.9, -11.15, 0.42, 1.8, 0.03, 0x4a5560, 'paintMetal');
    b.box(-2.2, 1.2, -10.86, 0.08, 0.62, 0.4, 0x1e6fd9);          // 挂着的工服
    b.box(-2.2, 1.53, -10.86, 0.02, 0.03, 0.42, 0x9aa0a6, 'paintMetal');   // 衣架
    b.box(-2.246, 1.38, -10.9, 0.01, 0.07, 0.1, 0xe8e8e8);        // 工牌
    for (var lk = 0; lk < 5; lk++) b.box(-2.2, 0.08 + lk * 0.08, -11.44, 0.26, 0.08, 0.4, tint(), 'prod');
    W.lockers = [];
    var lockerEdgeMat = NS.surf.mat('paintMetal', true).clone();
    lockerEdgeMat.color.setHex(0x5a6570);
    var lockerFaceMats = [lockerEdgeMat.clone(), lockerEdgeMat.clone()];
    [[-10.57, -1], [-11.73, 1]].forEach(function (p, idx) {
      var pv = new THREE.Group(); pv.position.set(-2.43, 0.9, p[0]);
      var mats = [lockerEdgeMat, lockerFaceMats[idx], lockerEdgeMat, lockerEdgeMat, lockerEdgeMat, lockerEdgeMat];
      var dr = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.72, 0.56), mats);
      dr.position.set(0, 0, p[1] * 0.28); pv.add(dr);
      var hd = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.12, 0.03), NS.lam({ color: 0x9aa0a6 }));
      hd.position.set(-0.03, 0, p[1] * 0.5); pv.add(hd);
      scene.add(pv);
      W.lockers.push({ pivot: pv, open: false, a: 0, dir: p[1] });
    });
    if (NS.tex) NS.tex.loadHero('locker_door.jpg', { repeat: false, normStrength: 0.9 }, function (rec) {
      lockerFaceMats.forEach(function (fm, idx) {
        var t = idx === 0 ? rec.tex.clone() : rec.tex;
        if (idx === 0) { t.wrapS = THREE.RepeatWrapping; t.repeat.x = -1; t.offset.x = 1; t.needsUpdate = true; }
        fm.color.setHex(0xffffff); fm.map = t;
        if (rec.normal) {
          var nt = idx === 0 ? rec.normal.clone() : rec.normal;
          if (idx === 0) { nt.wrapS = THREE.RepeatWrapping; nt.repeat.x = -1; nt.offset.x = 1; nt.needsUpdate = true; }
          fm.normalMap = nt; fm.normalScale.set(0.65, 0.65);
        }
        fm.needsUpdate = true;
      });
    });
    W.colliders.push([-2.46, -11.8, -2.0, -10.5]);

    /* ---------- 卫生间（后仓右手边） ---------- */
    var PORC = 0xf2f4f3;      // 白瓷：墙砖和洁具都靠它
    b.box(-0.2, 1.45, -11.9, 3.4, 2.9, 0.2, PORC, 'tile');          // 北
    b.box(-0.2, 1.45, -7.5, 3.4, 2.9, 0.2, PORC, 'tile');           // 南
    b.box(1.5, 1.45, -9.7, 0.2, 2.9, 4.6, PORC, 'tile');            // 东
    // 隔间
    b.box(0.3, 1.1, -11.1, 0.04, 1.9, 1.4, 0x8b9698, 'paintMetal');
    b.box(0.85, 2.09, -10.4, 1.1, 0.06, 0.05, 0x8b9698, 'paintMetal');
    b.box(1.25, 1.1, -10.4, 0.3, 1.9, 0.04, 0x8b9698, 'paintMetal');
    // 马桶：盖子是掀起来的，里面是黑的
    b.box(0.85, 0.2, -11.42, 0.38, 0.4, 0.5, PORC, 'gloss');
    b.box(0.85, 0.6, -11.72, 0.42, 0.36, 0.16, PORC, 'gloss');
    b.box(0.85, 0.405, -11.4, 0.3, 0.02, 0.38, 0x0c0e10);
    b.box(0.85, 0.66, -11.62, 0.38, 0.44, 0.03, PORC, 'gloss');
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
    b.box(1.17, 0.82, -8.9, 0.44, 0.1, 0.62, PORC, 'gloss');
    b.box(1.3, 0.42, -8.9, 0.16, 0.72, 0.3, PORC, 'gloss');
    b.box(1.36, 0.98, -8.9, 0.04, 0.22, 0.04, 0x9aa0a6, 'metal');
    b.box(1.3, 1.08, -8.9, 0.14, 0.03, 0.04, 0x9aa0a6, 'metal');
    b.box(1.39, 1.55, -8.9, 0.02, 0.92, 0.72, 0x2b3036, 'dark');
    // 烘手机 + 垃圾桶 + 开关面板
    b.box(0.2, 1.25, -7.66, 0.3, 0.32, 0.14, 0xd8dcdc, 'gloss');
    b.box(-1.45, 0.25, -7.95, 0.32, 0.5, 0.32, 0x3a3f45, 'dark');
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
    // 卫生间的门（全高防火门贴 util_door.jpg；半高隔间门保持 paintMetal 不贴防火门）
    var utilDoorEdge = NS.lam({ color: 0x4b5560 });
    var utilDoorFace = new THREE.MeshPhongMaterial({ color: 0x4b5560, specular: 0x2a2f36, shininess: 24 });
    var wcPivot = new THREE.Group(); wcPivot.position.set(-1.9, 0, -9.4);
    var wcDr = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.06, 0.88),
      [utilDoorFace, utilDoorFace, utilDoorEdge, utilDoorEdge, utilDoorEdge, utilDoorEdge]);
    wcDr.position.set(0, 1.03, 0.45);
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
    b.box(-3.0, 0.2, -6.5, 0.36, 0.4, 0.36, 0x2f5d8a, 'dark');
    b.box(-2.85, 0.75, -6.45, 0.04, 1.3, 0.04, 0x8a6a3c, 'lam');
    W.colliders.push([-3.2, -6.7, -2.8, -6.3]);

    /* ====================================================================== */
    /*  仓库：从收货间西墙的门洞进去，一个独立的大空间                        */
    /*  x∈[-24,-8.2]，z∈[-26,-6.2]，层高 5m。楼上服装店的四具模特就寄放在这  */
    /* ====================================================================== */
    var WX0 = -24, WX1 = -8.2, WZ0 = -26, WZ1 = -6.2, WHH = 5.0;
    var wcx = (WX0 + WX1) / 2, wcz = (WZ0 + WZ1) / 2, ww = WX1 - WX0, wd = WZ1 - WZ0;
    var STEEL = 0x4a5058, STEEL_D = 0x2f343a, PIPE = 0x8a2a22;

    // 地坪、屋面
    b.quad(wcx, 0, wcz, ww, wd, 'y+', WHITE, 'concFloor');
    b.quad(wcx, WHH, wcz, ww, wd, 'y-', 0xa8b0b6, 'corr');

    // 墙：2.6m 以下是刷白的砌块，以上是波纹铁皮，中间压一道钢墙梁
    function whWall(x, z, w, d) {
      b.box(x, 1.3, z, w, 2.6, d, WHITE, 'block');
      b.box(x, 3.8, z, w, 2.4, d, 0xc8d0d6, 'corr');
      b.box(x, 2.62, z, w + 0.04, 0.08, d + 0.04, STEEL, 'steel');
    }
    whWall(-24.1, wcz, 0.2, wd + 0.4);                                  // 西墙
    whWall(wcx, -26.1, ww + 0.4, 0.2);                                  // 北墙
    whWall(wcx, -6.1, ww + 0.4, 0.2);                                   // 南墙
    whWall(-8.1, -20.2, 0.2, 12.0);                                     // 东墙北段：门洞以北
    whWall(-8.1, -12.65, 0.2, 1.1);                                     // 东墙北段：门洞以南
    b.box(-8.1, 2.4, -13.7, 0.2, 0.4, 1.0, WHITE, 'block');            // 门洞过梁（门洞 z∈[-14.2,-13.2]，高 2.2m）
    b.box(-8.1, 4.1, -9.05, 0.2, 1.8, 6.1, 0xc8d0d6, 'corr');           // 收货间顶棚以上的东墙
    // 墙脚的防潮台
    b.box(-23.97, 0.14, wcz, 0.06, 0.28, wd, 0x8a8880, 'block');
    b.box(wcx, 0.14, -25.97, ww, 0.28, 0.06, 0x8a8880, 'block');
    b.box(wcx, 0.14, -6.23, ww, 0.28, 0.06, 0x8a8880, 'block');
    b.box(-8.23, 0.14, -20.2, 0.06, 0.28, 12.0, 0x8a8880, 'block');
    b.box(-8.23, 0.14, -12.65, 0.06, 0.28, 1.1, 0x8a8880, 'block');
    W.colliders.push(
      [-24.4, -26.4, -24.0, -6.0], [-24.4, -26.4, -8.0, -26.0], [-24.4, -6.2, -8.0, -6.0],
      [-8.4, -26.4, -8.0, -14.2], [-8.4, -13.2, -8.0, -12.1]
    );

    /* 门洞：钢框、门槛、防撞柱、PVC 软门帘 */
    b.box(-8.1, 1.3, -8.84, 0.28, 2.6, 0.08, STEEL_D, 'steel');
    b.box(-8.1, 1.3, -6.16, 0.28, 2.6, 0.08, STEEL_D, 'steel');
    b.box(-8.1, 2.64, -7.5, 0.28, 0.1, 2.76, STEEL_D, 'steel');
    b.box(-8.1, 0.006, -7.5, 0.26, 0.012, 2.6, 0x5a6068, 'paintMetal');
    var signWh = plane(0.9, 0.24, ctex(360, 96, function (g, w, h) {
      g.fillStyle = '#16233a'; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#d8dde2'; g.lineWidth = 3; g.strokeRect(5, 5, w - 10, h - 10);
      g.fillStyle = '#e8ecef'; g.font = '700 44px ' + FONT; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('仓  库', w / 2, h / 2 + 2);
    }), { lit: true });
    signWh.position.set(-7.97, 2.88, -7.5); signWh.rotation.y = Math.PI / 2; scene.add(signWh);
    [[-8.75, -9.0], [-8.75, -6.0]].forEach(function (p) {                // 门两侧的黄黑防撞柱
      var bol = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 1.0, 10), NS.surf.mat('hazard', true));
      bol.position.set(p[0], 0.5, p[1]); bol.rotation.y = p[0]; scene.add(bol);
      b.box(p[0], 0.01, p[1], 0.22, 0.02, 0.22, STEEL_D, 'steel');
      W.colliders.push([p[0] - 0.1, p[1] - 0.1, p[0] + 0.1, p[1] + 0.1]);
    });
    // 软门帘：一条一条挂着的 PVC 帘子，走过去会被带起来晃
    var stripMat = NS.lam({ map: NS.surf.tex.strip(), transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false });
    W.strips = [];
    for (var si = 0; si < 9; si++) {
      var piv = new THREE.Group();
      piv.position.set(-8.1, 2.58, -8.62 + si * 0.28); piv.rotation.y = Math.PI / 2;
      var sm = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 2.5), stripMat);
      sm.geometry.translate(0, -1.25, 0); piv.add(sm); scene.add(piv);
      W.strips.push({ m: sm, x: -8.1, z: -8.62 + si * 0.28, ph: si * 1.7, a: 0, v: 0 });
    }
    // 没人的时候门帘自己晃一下（剧情里"有东西从仓库出来过"）
    W.swayStrips = function (k) { W.strips.forEach(function (s) { s.v += (Math.random() - 0.5) * 7 * k; }); };

    /* 屋架：5 榀钢桁架 + 檩条 + 消防喷淋管 */
    [-8.5, -12.5, -16.5, -20.5, -24.5].forEach(function (z) {
      b.box(wcx, 4.3, z, ww, 0.1, 0.1, STEEL_D, 'steel');              // 下弦
      b.box(wcx, 4.92, z, ww, 0.1, 0.1, STEEL_D, 'steel');             // 上弦
      for (var i = 0; i <= 8; i++) {
        var x = WX0 + i * ww / 8;
        b.box(x, 4.61, z, 0.06, 0.52, 0.06, STEEL_D, 'steel');          // 竖杆
        if (i < 8) {
          var x2 = x + ww / 8, up = i % 2 === 0;
          b.beam([x, up ? 4.34 : 4.88, z], [x2, up ? 4.88 : 4.34, z], 0.05, 0.05, STEEL_D, 'steel');   // 斜腹杆
        }
      }
    });
    [-22.1, -19.1, -16.1, -13.1, -10.1].forEach(function (x) { b.box(x, 4.975, wcz, 0.06, 0.05, wd, STEEL, 'steel'); });
    b.beam([-9.3, 4.12, -25.8], [-9.3, 4.12, -6.4], 0.09, 0.09, PIPE, 'steel');
    [-9.6, -14.5, -19.6, -24.2].forEach(function (z) {
      b.beam([-23.8, 4.12, z], [-9.3, 4.12, z], 0.06, 0.06, PIPE, 'steel');
      for (var x = -22.5; x < -10; x += 3.2) b.box(x, 4.06, z, 0.05, 0.1, 0.05, 0x9a9a9a, 'paintMetal');   // 喷头
    });

    /* 灯具：6 盏吊着的日光灯，其中 1 盏坏了、1 盏接触不良 */
    var FIX = [[-13.2, -9.6, 1], [-19.6, -9.6, 1], [-13.2, -15.6, 1], [-19.6, -15.6, 2], [-13.2, -21.8, 0], [-19.6, -21.8, 1],
      [-10.4, -23.6, 1]];                                   // 第 7 盏：围笼正上方（之前这块是全仓最暗的角落，第三幕目标点）
    W.whFix = FIX; W.whPanels = [];
    FIX.forEach(function (f) {
      var x = f[0], z = f[1], y = 3.7;
      b.box(x, y + 0.05, z, 1.5, 0.07, 0.2, 0x6a7078, 'steel');                        // 灯壳
      [-0.6, 0.6].forEach(function (dx) { b.beam([x + dx, y + 0.08, z], [x + dx, 4.3, z], 0.02, 0.02, 0x8a8a8a, 'paintMetal'); });   // 吊链
      var pm = new THREE.MeshBasicMaterial({ color: f[2] ? 0xe8f0ff : 0x30343a });
      var pn = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.14), pm);
      pn.rotation.x = Math.PI / 2; pn.position.set(x, y + 0.012, z); scene.add(pn);
      W.whPanels.push(pm);
    });

    /* 重型托盘货架：4 排，每排 4 跨；蓝色立柱 + 橙色横梁 + 锈蚀的柱脚 */
    function palletLoad(xc, y, z, maxH) {
      b.box(xc, y + 0.07, z, 1.2, 0.14, 1.0, 0xb89a6a, 'pallet');
      if (Math.random() < 0.3) {                                                  // 整托缠膜
        var hh = Math.min(maxH, 0.6 + Math.random() * 0.7);
        b.box(xc, y + 0.14 + hh / 2, z, 1.1, hh, 0.92, WHITE, 'wrap');
        return;
      }
      var layers = 1 + ((Math.random() * 3) | 0), yy = y + 0.14;
      for (var l = 0; l < layers; l++) {
        var bh = 0.26 + Math.random() * 0.16, nx = 2 + ((Math.random() * 2) | 0), bw = 1.12 / nx, bd = 0.92 / 2;
        if (yy + bh - y - 0.14 > maxH) break;
        for (var a = 0; a < nx; a++) for (var c = 0; c < 2; c++) {
          if (l === layers - 1 && Math.random() < 0.08) continue;                 // 只有顶层可以缺箱
          b.box(xc - 0.56 + (a + 0.5) * bw, yy + bh / 2, z - 0.46 + (c + 0.5) * bd, bw - 0.02, bh, bd - 0.02, tint(), 'card');
        }
        yy += bh;
      }
    }
    function rackRow(z, x0, x1, bays, hide) {
      var bl = (x1 - x0) / bays, dep = 1.1, H = 4.4, i, s;
      var hideBay = hide ? Math.floor((hide.x - x0) / bl) : -1;
      for (i = 0; i <= bays; i++) {
        var x = x0 + i * bl;
        for (s = -1; s <= 1; s += 2) {
          var zz = z + s * (dep / 2 - 0.045);
          b.box(x, H / 2, zz, 0.09, H, 0.07, WHITE, 'rackB');                      // 立柱
          b.box(x, 0.006, zz, 0.17, 0.012, 0.15, WHITE, 'rust');                   // 底板
          b.box(x, 0.17, zz, 0.105, 0.3, 0.085, WHITE, 'rust');                    // 柱脚：锈得最狠的地方
        }
        [0.3, 1.5, 2.7, 3.9].forEach(function (y) { b.box(x, y, z, 0.035, 0.035, dep - 0.16, WHITE, 'rackB'); });   // 水平撑
        [[0.3, 1.5], [1.5, 2.7], [2.7, 3.9]].forEach(function (p, k) {             // 斜撑
          var sg = k % 2 ? -1 : 1;
          b.beam([x, p[0], z + sg * (dep / 2 - 0.09)], [x, p[1], z - sg * (dep / 2 - 0.09)], 0.03, 0.03, WHITE, 'rackB');
        });
      }
      [1.55, 2.95].forEach(function (y) {                                         // 横梁
        for (i = 0; i < bays; i++) for (s = -1; s <= 1; s += 2) {
          b.box(x0 + (i + 0.5) * bl, y, z + s * (dep / 2 - 0.045), bl - 0.09, 0.12, 0.05, WHITE, 'rackO');
        }
      });
      [0, 1.61, 3.01].forEach(function (y, lv) {                                   // 货物
        for (i = 0; i < bays; i++) {
          if ((i === hideBay && lv === 0) || Math.random() < 0.16) continue;      // 底层躲藏位留空
          palletLoad(x0 + (i + 0.5) * bl, y, z, [1.3, 1.05, 1.15][lv]);
        }
      });
      if (hide) {
        var aisle = Math.sign(hide.fz - z), coverZ = z + aisle * 0.39;
        b.box(x0 + (hideBay + 0.5) * bl, 1.58, z, bl - 0.12, 0.055, 1.05, 0x977a54, 'pallet');
        b.box(hide.x - 0.54, 0.35, coverZ - aisle * 0.11, 0.40, 0.70, 0.44, 0xb29a7b, 'card');
        b.box(hide.x + 0.54, 0.25, coverZ - aisle * 0.11, 0.42, 0.50, 0.44, 0x9e866d, 'card');
        b.box(hide.x + 0.54, 0.66, coverZ - aisle * 0.12, 0.36, 0.32, 0.36, 0xb39a79, 'card');
        b.box(hide.x, 0.09, coverZ, 0.72, 0.18, 0.20, 0x977a54, 'pallet');
        b.box(hide.x, 0.40, z - aisle * 0.44, 0.80, 0.80, 0.10, 0x977a54, 'pallet');
      }
      W.colliders.push([x0 - 0.08, z - dep / 2 - 0.04, x1 + 0.08, z + dep / 2 + 0.04]);
      NS.surf.shadow(scene, (x0 + x1) / 2, z, x1 - x0 + 0.8, dep + 0.9, 0.5);
    }
    rackRow(-9.4, -22, -11, 4);
    rackRow(-12.8, -22, -11, 4);
    W.hideSpots.racks.forEach(function (hide) { rackRow(hide.z, -22, -11, 4, hide); });

    // 补货点：刚拆出来的一托泡面（"去仓库搬一箱泡面"就是搬它）
    b.box(-12.0, 0.07, -7.25, 1.2, 0.14, 1.0, 0xb89a6a, 'pallet');
    [[-12.28, 0.38, -7.48], [-11.72, 0.38, -7.48], [-12.28, 0.38, -7.02], [-11.72, 0.38, -7.02], [-12.0, 0.86, -7.25]].forEach(function (p) {
      b.box(p[0], p[1], p[2], 0.5, 0.48, 0.42, tint(), 'card');
    });
    W.colliders.push([-12.65, -7.8, -11.35, -6.7]);
    NS.surf.shadow(scene, -12.0, -7.25, 1.7, 1.5, 0.5);

    /* 北端：卸货月台 */
    b.box(-16.5, 1.75, -25.95, 4.4, 3.5, 0.06, WHITE, 'shutter');                 // 卷帘门
    b.box(-16.5, 0.07, -25.9, 4.4, 0.14, 0.1, WHITE, 'rust');                     // 底梁
    b.box(-18.76, 1.75, -25.93, 0.12, 3.5, 0.12, STEEL, 'steel');                 // 导轨
    b.box(-14.24, 1.75, -25.93, 0.12, 3.5, 0.12, STEEL, 'steel');
    b.box(-16.5, 3.7, -25.78, 4.7, 0.4, 0.4, STEEL, 'steel');                     // 卷筒箱
    b.box(-13.9, 1.4, -25.9, 0.22, 0.3, 0.1, 0xd4a81e, 'hazard');                 // 电动卷帘按钮盒
    b.box(-16.5, 0.012, -24.6, 3.2, 0.024, 2.0, 0x7a8088, 'paintMetal');          // 登车板
    b.box(-18.95, 0.6, -25.92, 0.3, 0.5, 0.14, 0x1a1c1f, 'dark');                 // 防撞块
    b.box(-14.05, 0.6, -25.92, 0.3, 0.5, 0.14, 0x1a1c1f, 'dark');
    b.quad(-16.5, 0.005, -23.35, 4.8, 0.3, 'y+', WHITE, 'hazard', [0, 0, 4.8 / 0.4, 0.75]);   // 卷帘门前的禁放线
    var stencil = plane(2.6, 0.5, ctex(512, 100, function (g, w, h) {
      g.clearRect(0, 0, w, h);
      g.fillStyle = 'rgba(214,170,40,0.85)'; g.font = '700 62px ' + FONT; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('消防通道  禁止堆放', w / 2, h / 2);
    }), { lit: true, transparent: true });
    stencil.rotation.x = -Math.PI / 2; stencil.position.set(-16.5, 0.007, -22.75); scene.add(stencil);

    /* 东北角：贵重品钢丝网围笼（可撬锁开门，内部藏着镇店神兵 M870 霰弹枪与白色粘液弹药箱） */
    var CX0 = -12.4, CX1 = -8.3, CZ0 = -25.9, CZ1 = -22.4, CH = 2.6;
    var CGX0 = -11.4, CGX1 = -9.8; // 围笼南侧 1.6m 铁门开口
    function meshQuad(x0, z0, x1, z1) {
      var len = Math.sqrt((x1 - x0) * (x1 - x0) + (z1 - z0) * (z1 - z0)), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      if (Math.abs(x1 - x0) < 0.01) b.quad(cx, CH / 2, cz, len, CH, 'x+', WHITE, 'mesh', [0, 0, len / 0.5, CH / 0.5]);
      else b.quad(cx, CH / 2, cz, len, CH, 'z+', WHITE, 'mesh', [0, 0, len / 0.5, CH / 0.5]);
    }
    meshQuad(CX0, CZ0, CX0, CZ1);                                                // 西面
    meshQuad(CX0, CZ1, CGX0, CZ1);                                               // 南面西段
    meshQuad(CGX1, CZ1, CX1, CZ1);                                               // 南面东段
    [[CX0, CZ0], [CX0, CZ1], [CX1, CZ1], [CX0, -24.15], [CGX0, CZ1], [CGX1, CZ1]].forEach(function (p) {
      b.box(p[0], CH / 2, p[1], 0.06, CH, 0.06, STEEL, 'steel');                 // 立柱
    });
    b.box(CX0, CH, (CZ0 + CZ1) / 2, 0.06, 0.06, CZ1 - CZ0, STEEL, 'steel');       // 顶框
    b.box((CX0 + CX1) / 2, CH, CZ1, CX1 - CX0, 0.06, 0.06, STEEL, 'steel');
    b.box(CX0, 1.3, (CZ0 + CZ1) / 2, 0.05, 0.05, CZ1 - CZ0, STEEL, 'steel');      // 中横档
    b.box((CX0 + CGX0) / 2, 1.3, CZ1, CGX0 - CX0, 0.05, 0.05, STEEL, 'steel');
    b.box((CGX1 + CX1) / 2, 1.3, CZ1, CX1 - CGX1, 0.05, 0.05, STEEL, 'steel');

    // 可开启铁丝网围笼门
    var cagePivot = new THREE.Group();
    cagePivot.position.set(CGX0, 0, CZ1);
    var gateMesh = new THREE.Mesh(new THREE.PlaneGeometry(CGX1 - CGX0, CH), NS.surf.mat('mesh', true));
    gateMesh.material.side = THREE.DoubleSide;
    gateMesh.position.set((CGX1 - CGX0) / 2, CH / 2, 0);
    cagePivot.add(gateMesh);
    var gateFrameT = new THREE.Mesh(new THREE.BoxGeometry(CGX1 - CGX0, 0.05, 0.05), NS.surf.mat('steel', true));
    gateFrameT.position.set((CGX1 - CGX0) / 2, CH - 0.025, 0); cagePivot.add(gateFrameT);
    var gateFrameM = gateFrameT.clone(); gateFrameM.position.y = 1.3; cagePivot.add(gateFrameM);
    var gateLock = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.15, 0.08), new THREE.MeshBasicMaterial({ color: 0xffd166 }));
    gateLock.position.set(CGX1 - CGX0 - 0.14, 1.25, 0.05); cagePivot.add(gateLock);
    scene.add(cagePivot);
    var cageDoorCol = [CGX0, CZ1 - 0.08, CGX1, CZ1 + 0.08];
    W.colliders.push([CX0 - 0.06, CZ0, CX0 + 0.06, CZ1], [CX0, CZ1 - 0.06, CGX0, CZ1 + 0.06], [CGX1, CZ1 - 0.06, CX1, CZ1 + 0.06], cageDoorCol);
    W.cageDoor = { pivot: cagePivot, lock: gateLock, open: false, a: 0, col: cageDoorCol, pos: new THREE.Vector3((CGX0 + CGX1) / 2, 1.25, CZ1) };

    [0.5, 1.1, 1.7].forEach(function (y) {                                       // 里面的货架
      b.box(-10.4, y, -25.55, 3.6, 0.04, 0.5, 0x5a6068, 'dark');
      for (var x = -12.0; x < -8.9; x += 0.42) b.box(x + 0.18, y + 0.15, -25.55, 0.3, 0.26, 0.34, tint(), 'prod');
    });
    // 围笼内武器台 + M870 镇店霰弹枪拾取模型 + 白色粘液弹药箱
    b.box(-10.6, 0.45, -24.1, 1.2, 0.9, 0.65, 0x2b3038, 'dark');
    b.box(-10.6, 0.92, -24.1, 1.26, 0.04, 0.70, 0xffd166, 'paintMetal');
    W.colliders.push([-11.2, -24.45, -10.0, -23.75]);
    var gunPickup = new THREE.Group();
    gunPickup.position.set(-10.6, 0.98, -24.1);
    var gmBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.65, 10), NS.lam({ color: 0x22262c }));
    gmBarrel.rotation.z = Math.PI / 2; gmBarrel.position.set(0.08, 0.05, 0); gunPickup.add(gmBarrel);
    var gmTube = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.45, 10), NS.lam({ color: 0x333840 }));
    gmTube.rotation.z = Math.PI / 2; gmTube.position.set(0.02, 0.02, 0); gunPickup.add(gmTube);
    var gmBody = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.075, 0.048), NS.lam({ color: 0x1b1e24 }));
    gmBody.position.set(-0.1, 0.035, 0); gunPickup.add(gmBody);
    var gmPump = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.045, 0.045), NS.lam({ color: 0x7c4a26 }));
    gmPump.position.set(0.08, 0.015, 0); gunPickup.add(gmPump);
    var gmStock = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.09, 0.042), NS.lam({ color: 0x6a3c1e }));
    gmStock.position.set(-0.34, 0.01, 0); gmStock.rotation.z = 0.14; gunPickup.add(gmStock);
    var gunGlow = lighting.source(gunPickup, 0x78f0ff, 1.35, 6.5, 1.4);
    gunGlow.position.set(0, 0.55, 0);
    scene.add(gunPickup);
    W.gunPickup = gunPickup;
    W.shotgunPickup = { group: gunPickup, taken: false, pos: [-10.6, 1.15, -24.1] };

    var ammoCrate = new THREE.Group();
    ammoCrate.position.set(-9.4, 0, -24.6);
    var acBox = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.46, 0.46), NS.lam({ color: 0xf4f1e6 }));
    acBox.position.y = 0.23; ammoCrate.add(acBox);
    var acBand = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.1, 0.48), NS.lam({ color: 0x1e6fd9 }));
    acBand.position.y = 0.24; ammoCrate.add(acBand);
    scene.add(ammoCrate);
    W.warehouseAmmo = { group: ammoCrate, pos: [-9.4, 0.7, -24.6] };
    W.colliders.push([-9.72, -24.85, -9.08, -24.35]);

    var cageSign = plane(1.35, 0.28, ctex(480, 104, function (g, w, h) {
      g.fillStyle = '#c9a227'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#16181a'; g.font = '700 34px ' + FONT; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('后仓重器 · 镇店霰弹枪（上锁）', w / 2, h / 2 + 2);
    }), { lit: true });
    cageSign.position.set(-10.6, 2.25, CZ1 + 0.04); scene.add(cageSign);
    W.milkSupplySpots = [
      new THREE.Vector3(-9.4, 0.5, -24.6),   // 后仓弹药箱
      new THREE.Vector3(14.2, 1.0, 3.6),     // 生鲜区牛奶岛台
      new THREE.Vector3(3.9, 1.1, -5.2)      // 卖场冷藏饮料奶柜
    ];
    W.cageGunPos = new THREE.Vector3(-10.6, 1.0, -24.1);

    /* 油桶、空托盘堆、地牛、手推车、人字梯 */
    var drumGeo = new THREE.CylinderGeometry(0.29, 0.29, 0.88, 14), drumMat = NS.surf.mat('drum', true);
    [[-23.2, -25.2, 0.3], [-22.5, -25.35, 1.9], [-22.95, -24.55, 4.1], [-23.25, -7.0, 2.2]].forEach(function (p) {
      var d = new THREE.Mesh(drumGeo, drumMat); d.position.set(p[0], 0.44, p[1]); d.rotation.y = p[2]; scene.add(d);
      NS.surf.shadow(scene, p[0], p[1], 0.9, 0.9, 0.45);
    });
    W.colliders.push([-23.7, -25.8, -22.1, -24.15], [-23.65, -7.4, -22.85, -6.6]);
    for (var pk = 0; pk < 7; pk++) {
      b.box(-20.4 + (Math.random() - 0.5) * 0.06, 0.07 + pk * 0.145, -25.25 + (Math.random() - 0.5) * 0.06, 1.2, 0.14, 1.0, 0xb89a6a, 'pallet');
    }
    W.colliders.push([-21.05, -25.8, -19.75, -24.7]);
    NS.surf.shadow(scene, -20.4, -25.25, 1.6, 1.4, 0.5);
    // 东北角靠墙的那托货：第三页日记就压在上面
    b.box(-13.2, 0.07, -25.3, 1.2, 0.14, 1.0, 0xb89a6a, 'pallet');
    b.box(-13.2, 0.38, -25.3, 0.62, 0.48, 0.52, tint(), 'card');
    b.box(-13.66, 0.3, -25.12, 0.26, 0.32, 0.34, tint(), 'card');
    W.colliders.push([-13.85, -25.85, -12.55, -24.75]);
    NS.surf.shadow(scene, -13.2, -25.3, 1.6, 1.4, 0.5);
    (function () {                                                                // 地牛
      var x = -14.6, z = -23.0;
      [-0.2, 0.2].forEach(function (dx) {
        b.box(x + dx, 0.085, z - 0.45, 0.16, 0.05, 1.15, 0xc8501e, 'paintMetal'); // 货叉
        b.box(x + dx, 0.05, z - 0.95, 0.1, 0.1, 0.08, 0x1a1c1f, 'dark');          // 前轮
      });
      b.box(x, 0.2, z + 0.22, 0.56, 0.3, 0.3, 0xc8501e, 'paintMetal');            // 液压泵体
      b.box(x, 0.1, z + 0.3, 0.18, 0.2, 0.14, 0x1a1c1f, 'dark');                  // 转向轮
      b.beam([x, 0.35, z + 0.25], [x, 1.12, z + 0.5], 0.04, 0.04, 0x2a2c30, 'dark');   // 拉杆
      b.box(x, 1.14, z + 0.52, 0.34, 0.05, 0.05, 0x2a2c30, 'dark');               // 把手
      W.colliders.push([x - 0.34, z - 1.05, x + 0.34, z + 0.55]);
      NS.surf.shadow(scene, x, z - 0.2, 1.0, 2.0, 0.4);
    })();
    (function () {                                                                // 靠墙的手推车
      var x = -8.55, z = -11.0;
      [-0.2, 0.2].forEach(function (dz) {
        b.beam([x, 0.12, z + dz], [x + 0.22, 1.3, z + dz], 0.035, 0.035, 0xa8281e, 'paintMetal');
        b.box(x - 0.02, 0.11, z + dz + (dz > 0 ? 0.05 : -0.05), 0.05, 0.22, 0.05, 0x1a1c1f, 'dark');
      });
      [0.45, 0.8, 1.15].forEach(function (y) { b.box(x + (y - 0.12) * 0.173, y, z, 0.03, 0.03, 0.4, 0xa8281e, 'paintMetal'); });
      b.box(x - 0.12, 0.012, z, 0.26, 0.02, 0.44, 0x8a8f96, 'paintMetal');        // 铲板
      W.colliders.push([x - 0.3, z - 0.3, -8.2, z + 0.3]);
    })();
    (function () {                                                                // 人字梯
      var x = -9.1, z = -15.2, m = 0x9aa0a6;
      [-0.22, 0.22].forEach(function (dx) {
        b.beam([x + dx, 0, z + 0.42], [x + dx, 1.7, z], 0.035, 0.06, m, 'paintMetal');
        b.beam([x + dx, 0, z - 0.42], [x + dx, 1.7, z], 0.035, 0.06, m, 'paintMetal');
      });
      for (var y = 0.3; y < 1.6; y += 0.3) b.box(x, y, z + 0.42 * (1 - y / 1.7), 0.44, 0.02, 0.09, m, 'paintMetal');
      b.box(x, 1.72, z, 0.5, 0.04, 0.16, 0xc8501e, 'paintMetal');
      W.colliders.push([x - 0.3, z - 0.5, x + 0.3, z + 0.5]);
      NS.surf.shadow(scene, x, z, 0.8, 1.2, 0.35);
    })();

    /* 地面标线 + 南墙上的仓库存货须知 */
    b.quad(-10.72, 0.004, -13.4, 0.1, 13.4, 'y+', WHITE, 'line', [0, 0, 1, 13.4]);
    b.quad(-22.25, 0.004, -13.4, 0.1, 13.4, 'y+', WHITE, 'line', [0, 0, 1, 13.4]);
    [-9.4, -12.8, -16.2, -19.6].forEach(function (z) {
      b.quad(-10.72, 0.004, z, 0.3, 1.3, 'y+', WHITE, 'hazard', [0, 0, 0.75, 3.25]);
    });
    var notice = plane(0.9, 0.62, ctex(450, 310, function (g, w, h) {
      g.fillStyle = '#e9e6dc'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#8a1c16'; g.fillRect(0, 0, w, 62);
      g.fillStyle = '#f2efe6'; g.font = '700 34px ' + FONT; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('仓库存货须知', w / 2, 32);
      g.fillStyle = '#25221c'; g.font = '25px ' + FONT; g.textAlign = 'left';
      ['一、叉车作业时，人员不得靠近', '二、严禁攀爬货架', '三、贵重品围笼随手锁门', '四、寄放物品不得移动', '五、下班前检查卷帘门'].forEach(function (t, i) {
        g.fillText(t, 26, 98 + i * 44);
      });
    }), { lit: true });
    notice.position.set(-9.7, 1.62, -6.235); notice.rotation.y = Math.PI; scene.add(notice);
    b.box(-11.6, 0.42, -6.3, 0.34, 0.6, 0.16, 0xb02a2a, 'dark');                  // 灭火器箱
    b.quad(-11.6, 0.5, -6.382, 0.26, 0.13, 'z-', WHITE, 'fire');

    /* ---------- 灭火器箱 + 安全出口指示灯 ---------- */
    b.box(-3.6, 0.42, -5.92, 0.34, 0.6, 0.16, 0xb02a2a, 'dark');
    b.quad(-3.6, 0.5, -5.838, 0.26, 0.13, 'z+', WHITE, 'fire');
    b.box(-3.6, 0.76, -5.92, 0.1, 0.08, 0.1, 0x1a1c1f, 'dark');
    b.box(-5.5, 2.74, -5.985, 0.46, 0.2, 0.03, 0x1a1c1f, 'dark');
    var exitM = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.16),
      new THREE.MeshBasicMaterial({ map: NS.surf.tex.exit(), fog: false }));
    exitM.position.set(-5.5, 2.74, -5.968); scene.add(exitM);
    var exitL = lighting.source(scene, 0x35d07f, 0.2, 4, 1, 'emergency');
    exitL.position.set(-5.5, 2.6, -5.5);
    W.exitLight = exitL;
    W.exitSign = exitM; W.exitGreen = NS.surf.tex.exit(); W.exitRed = NS.surf.tex.exit(true);   // Stage 3 / 猎杀时整块牌子变红

    /* ---------- 店外 ---------- */
    b.box(0, 0.03, 7.4, 44, 0.06, 2.4, 0xb4b4b4, 'concFloor');
    b.box(0, 0.07, 8.65, 44, 0.14, 0.16, 0x8a8c8e, 'concFloor');
    for (var px = -13; px <= 13; px += 4) b.box(px, 0.004, 11.4, 0.12, 0.01, 4.6, 0xb4b4aa);
    b.box(0, 0.002, 20, 70, 0.01, 8, 0x1c1f23, 'asphalt');
    for (var rx = -32; rx <= 32; rx += 4) b.box(rx, 0.008, 20, 1.8, 0.01, 0.15, 0x9c9c84);
    b.box(0, 0.03, 24.7, 70, 0.06, 1.4, 0x6a6c6e, 'concFloor');
    // 路灯
    b.box(3.5, 3.25, 10.6, 0.16, 6.5, 0.16, 0x2b2e32, 'dark');
    b.box(2.9, 6.42, 10.6, 1.4, 0.1, 0.12, 0x2b2e32, 'dark');
    b.box(2.3, 6.34, 10.6, 0.62, 0.1, 0.3, 0x3a3d41, 'dark');
    var lamp = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.22), new THREE.MeshBasicMaterial({ color: 0xffc078, fog: false }));
    lamp.rotation.x = Math.PI / 2; lamp.position.set(2.3, 6.28, 10.6); scene.add(lamp);
    // 停着的车
    b.box(-6, 0.55, 11.6, 4.3, 0.6, 1.8, 0x262b33, 'gloss');
    b.box(-6.25, 1.1, 11.6, 2.3, 0.52, 1.62, 0x14181d, 'gloss');
    [[-7.3, 10.75], [-4.7, 10.75], [-7.3, 12.45], [-4.7, 12.45]].forEach(function (p) { b.box(p[0], 0.3, p[1], 0.6, 0.6, 0.22, 0x0a0a0a, 'dark'); });
    // 垃圾桶
    b.box(5.6, 0.5, 7.2, 0.5, 1.0, 0.5, 0x2c4636, 'dark');
    parkedScooter(scene, W);
    var updateOutdoorRain = outdoorRain(scene), shopGlint = pavementGlints(scene);
    W.updateWeather = function (dt, powered) {
      updateOutdoorRain(dt);
      runoffMat.map.offset.y = (runoffMat.map.offset.y + dt * 0.033) % 1;
      var target = powered ? 0.29 : 0.04;
      shopGlint.opacity += (target - shopGlint.opacity) * Math.min(1, dt * 4);
    };
    // 自动售货机（店内右前角）
    b.box(7.65, 0.95, 3.7, 0.6, 1.9, 1.2, 0x1e6fd9, 'dark');
    b.box(7.345, 0.3, 3.7, 0.02, 0.24, 0.8, 0x0d1014, 'dark');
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

    /* ---------- 接触阴影：货架、冷柜、收银台落地的地方压暗 ---------- */
    NS.surf.shadow(scene, -1.5, -1.75, 1.5, 5.0, 0.5);
    NS.surf.shadow(scene, 1.5, -1.75, 1.5, 5.0, 0.5);
    NS.surf.shadow(scene, 4.5, -1.75, 1.5, 5.0, 0.5);
    NS.surf.shadow(scene, 7.6, -2.0, 0.9, 5.4, 0.5);
    NS.surf.shadow(scene, 3.9, -5.4, 8.4, 0.9, 0.45);
    NS.surf.shadow(scene, -4.5, 3.0, 4.5, 1.3, 0.5);
    NS.surf.shadow(scene, -7.0, 1.75, 2.4, 2.1, 0.5);
    NS.surf.shadow(scene, 7.6, 3.7, 0.9, 1.5, 0.45);
    NS.surf.shadow(scene, -7.3, -10.4, 0.9, 2.8, 0.5);
    NS.surf.shadow(scene, -6.62, -10.92, 1.7, 1.6, 0.5);

    /* ---------- 碰撞体 ---------- */
    W.colliders.push(
      [-8.4, -6.3, -8.0, 6.3], [8.0, -6.3, 8.4, 1.0], [8.0, 2.8, 8.4, 6.3],
      [-8.4, -6.3, -6.05, -5.9], [-4.95, -6.3, 8.4, -5.9],
      [-8.4, -12.3, -8.0, -8.8], [-8.4, -6.2, -8.0, -5.9],
      [-8.4, -12.3, -5.6, -12.0], [-4.4, -12.3, -1.8, -12.0],
      [-8.4, 5.9, -0.86, 6.4], [0.86, 5.9, 8.4, 6.4],
      [-6.55, 2.55, -2.45, 3.45], [-8.0, 0.9, -6.0, 2.6],
      [7.3, 3.05, 8.0, 4.35],                 // 售货机
      [-8.4, 8.6, 8.4, 9.2], [5.3, 6.9, 5.9, 7.5]   // 店外：路沿 + 垃圾桶
    );
    W.colliders.push([-0.86, 5.9, 0.86, 6.4]);           // 店门（关上时挡路）
    W.frontDoor.col = W.colliders[W.colliders.length - 1];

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
    function mountedSign(x, y, z, w, h, tex) {
      b.box(x, y, z, w, h, 0.03, DARK, 'dark');
      [-1, 1].forEach(function (side) {
        var face = plane(w, h, tex);
        face.position.set(x, y, z + side * 0.017);
        face.rotation.y = side < 0 ? Math.PI : 0;
        scene.add(face);
      });
    }
    ['零食', '泡面 · 速食', '日用百货'].forEach(function (t, i) {
      var x = -1.5 + i * 3, tex = signTex(t, '#16324f', '#ffffff', 384, 122, 54);
      [0.50, -4.00].forEach(function (z) {
        mountedSign(x, 2.25, z, 1.0, 0.32, tex);
        [-0.36, 0.36].forEach(function (dx) { b.box(x + dx, 1.965, z, 0.02, 0.27, 0.02, 0x8a8f96, 'paintMetal'); });
      });
    });
    mountedSign(-4.5, 2.55, 3.0, 1.3, 0.34, signTex('收银台', '#ff8a1f', '#ffffff', 384, 100, 58));
    [-0.45, 0.45].forEach(function (dx) { b.box(-4.5 + dx, 2.96, 3.0, 0.02, 0.49, 0.02, 0x8a8f96, 'paintMetal'); });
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
      g.fillText('67超市', w / 2, 200);
    });
    // 招牌挂在玻璃内侧，内外两面的字都朝向读者。
    b.box(-4.6, 2.30, 6.03, 1.8, 0.015, 0.02, 0x20232a, 'paintMetal');
    [-0.65, 0.65].forEach(function (dx) { b.box(-4.6 + dx, 2.41, 6.03, 0.012, 0.22, 0.012, 0x20232a, 'paintMetal'); });
    var neonMat = new THREE.MeshBasicMaterial({ map: neonTex, transparent: true, depthWrite: false });
    [[6.04, 0], [6.02, Math.PI]].forEach(function (p) {
      var nm = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.9), neonMat);
      nm.position.set(-4.6, 1.85, p[0]); nm.rotation.y = p[1]; scene.add(nm);
    });
    W.neonMat = neonMat;

    /* ---------- 招聘启事 / 营业海报（红字是后来加的） ---------- */
    function posterTex(copy, bg, band) {
      var tex = ctex(384, 512, function (g, w, h) {
        g.fillStyle = bg; g.fillRect(0, 0, w, h);
        speckle(g, w, h, 400, 0.06, false);
        g.fillStyle = band; g.fillRect(0, 0, w, 96);
        g.fillStyle = '#ffffff'; g.font = '700 56px ' + FONT; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(copy.title, w / 2, 50, 342);
        g.fillStyle = '#22252b'; g.font = '700 40px ' + FONT;
        copy.lines.forEach(function (t, i) { g.fillText(t, w / 2, 170 + i * 62, 342); });
      });
      function footer(s) {
        var g = tex.image.getContext('2d');
        g.fillStyle = bg; g.fillRect(24, 392, 336, 70);
        g.fillStyle = '#40444a'; g.font = '24px ' + FONT; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(s || copy.footer, 192, 428, 330); tex.needsUpdate = true;
      }
      footer();
      return { tex: tex, footer: footer };
    }
    var hiring = posterTex(NS.story.posters.hiring, '#f1eee4', '#254931');
    var food = posterTex(NS.story.posters.food, '#eef2f7', '#1e6fd9');
    W.posterTime = hiring.footer;
    var posterA = plane(0.5, 0.66, hiring.tex, { lit: true });
    posterA.position.set(-7.985, 1.72, -3.6); posterA.rotation.y = Math.PI / 2; scene.add(posterA);
    var posterB = plane(0.5, 0.66, food.tex, { lit: true });
    posterB.position.set(7.985, 2.3, 5.0); posterB.rotation.y = -Math.PI / 2; scene.add(posterB);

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
    var entryPrints = new THREE.Group();
    for (var i = 0; i < 2; i++) {
      var wet = new THREE.Mesh(new THREE.CircleGeometry(0.085, 12), pm);
      wet.scale.set(0.8, 1.65, 1); wet.rotation.x = -Math.PI / 2;
      wet.position.set(i ? 0.11 : -0.11, 0.014, 5.52 - i * 0.34); entryPrints.add(wet);
    }
    entryPrints.visible = false; scene.add(entryPrints); W.entryPrints = entryPrints;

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

    /* ---------- 夜班工作清单 ---------- */
    function drawRulesCanvas(g, w, h, paperImg) {
      if (paperImg) g.drawImage(paperImg, 0, 0, w, h);
      else { g.fillStyle = '#e9e2cd'; g.fillRect(0, 0, w, h); speckle(g, w, h, 320, 0.04, false); }
      g.fillStyle = '#2e3c36'; g.font = '700 54px ' + FONT; g.textAlign = 'center';
      g.fillText('夜班工作清单', w / 2, 92);
      g.fillStyle = '#6b6252'; g.font = '22px ' + FONT;
      g.fillText('67超市 24H', w / 2, 134);
      g.textAlign = 'left'; g.fillStyle = '#2a2620'; g.strokeStyle = '#2a2620'; g.lineWidth = 2; g.font = '26px ' + FONT;
      NS.story.checklist.forEach(function (t, i) {
        var y = 215 + i * 62;
        g.strokeRect(42, y - 22, 24, 24); g.fillText(t, 86, y);
      });
    }
    var rulesTex = ctex(512, 720, function (g, w, h) { drawRulesCanvas(g, w, h, null); });
    if (NS.tex) NS.tex.loadImage('paper_old.jpg', function (im) {
      var c = rulesTex.image;
      drawRulesCanvas(c.getContext('2d'), c.width, c.height, im);
      rulesTex.needsUpdate = true;
    });
    var rules = plane(0.62, 0.87, rulesTex, { lit: true });
    rules.position.set(-7.985, 1.62, 4.7); rules.rotation.y = Math.PI / 2; scene.add(rules);
    W.rulesMesh = rules;

    /* ---------- 动态屏幕：时钟 / 收银机 / 监控 ---------- */
    var clock = { c: document.createElement('canvas') };
    clock.c.width = 256; clock.c.height = 128;
    clock.g = clock.c.getContext('2d');
    clock.tex = new THREE.CanvasTexture(clock.c);
    clock.tex.anisotropy = 8;
    var clockM = plane(0.62, 0.31, clock.tex, {});
    clockM.position.set(-7.985, 2.5, 3.75); clockM.rotation.y = Math.PI / 2; scene.add(clockM);
    W.clock = clock;
    W.drawClock = function (s) {
      var g = clock.g;
      g.fillStyle = '#070808'; g.fillRect(0, 0, 256, 128);
      g.fillStyle = '#ff3b2f'; g.font = '700 84px "Consolas","Courier New",monospace';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.shadowColor = '#ff3b2f'; g.shadowBlur = 18;
      g.fillText(s, 128, 68, 234);
      g.shadowBlur = 0;
      clock.tex.needsUpdate = true;
    };
    W.drawClock('00:00');

    var reg = { c: document.createElement('canvas') };
    reg.c.width = 320; reg.c.height = 200;
    reg.g = reg.c.getContext('2d');
    reg.tex = new THREE.CanvasTexture(reg.c);
    reg.tex.anisotropy = 8;
    var regM = plane(0.46, 0.29, reg.tex, {});
    regM.position.set(-3.2, 1.42, 3.105); regM.rotation.y = Math.PI; scene.add(regM);
    W.reg = reg;
    W.regScreen = regM.material;
    W.drawReg = function (o) {
      var g = reg.g;
      g.fillStyle = o.warn ? '#240608' : '#062a2e'; g.fillRect(0, 0, 320, 200);
      g.fillStyle = o.warn ? '#8e2019' : '#12b8a6'; g.fillRect(0, 0, 320, 34);
      g.fillStyle = o.warn ? '#ffe4de' : '#04211f'; g.font = '700 20px ' + FONT; g.textAlign = 'left'; g.textBaseline = 'middle';
      g.fillText('67超市 POS', 12, 18);
      g.fillStyle = o.warn ? '#ff6356' : '#bff5ee'; g.font = '22px ' + FONT;
      g.fillText(o.line1 || '', 14, 68);
      if (o.warn) g.fillStyle = '#ffa59e';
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
    var alarmTex = ctex(256, 160, function (g, w, h) {
      g.fillStyle = '#4d0809'; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#ef5143'; g.lineWidth = 3; g.strokeRect(5, 5, w - 10, h - 10);
      g.fillStyle = '#ff9787'; g.font = '700 30px ' + FONT; g.textAlign = 'center';
      g.fillText('4 号通道', w / 2, 68); g.fillText('信号异常', w / 2, 108);
    });
    W.cctvAlarm = plane(0.6, 0.38, alarmTex, {});
    W.cctvAlarm.position.copy(cctvM.position); W.cctvAlarm.position.z -= 0.003;
    W.cctvAlarm.rotation.y = cctvM.rotation.y; W.cctvAlarm.visible = false;
    scene.add(W.cctvAlarm);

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
    var bd = new THREE.Mesh(new THREE.BoxGeometry(1.08, 2.06, 0.06),
      [utilDoorEdge, utilDoorEdge, utilDoorEdge, utilDoorEdge, utilDoorFace, utilDoorFace]);
    bd.position.set(0.54, 1.03, 0);
    var bdWin = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.5), new THREE.MeshBasicMaterial({ color: 0x0a0f14 }));
    bdWin.position.set(0.54, 1.45, 0.035);
    var bdWin2 = bdWin.clone(); bdWin2.position.z = -0.035; bdWin2.rotation.y = Math.PI;
    var bdH = boxMesh(0.14, 0.04, 0.12, 0x9aa0a6); bdH.position.set(0.95, 1.05, 0);
    // 门上的寄存单：四具服装店模特暂放在后仓
    var slip = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.32), NS.lam({ map: NS.surf.tex.slip() }));
    slip.position.set(0.54, 0.98, 0.034); slip.rotation.z = 0.04;
    bdPivot.add(bd); bdPivot.add(bdWin); bdPivot.add(bdWin2); bdPivot.add(bdH); bdPivot.add(slip);
    scene.add(bdPivot);
    W.slip = slip;
    W.backDoor = { pivot: bdPivot, open: false, a: 0 };
    W.colliders.push([-6.05, -6.22, -4.95, -5.98]);           // 后仓门（关门时挡路）
    var doorCol = W.colliders[W.colliders.length - 1];
    W.backDoor.col = doorCol;
    W.backDoor.openCol = [-6.12, -7.12, -5.96, -6.0];
    W.colliders.push(W.backDoor.openCol);

    var rdPivot = new THREE.Group(); rdPivot.position.set(-5.6, 0, -12.0);
    var rd = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.06, 0.07),
      [utilDoorEdge, utilDoorEdge, utilDoorEdge, utilDoorEdge, utilDoorFace, utilDoorFace]);
    rd.position.set(0.6, 1.03, 0);
    if (NS.tex) NS.tex.loadHero('util_door.jpg', { repeat: false, normStrength: 0.85 }, function (rec) {
      utilDoorFace.color.setHex(0xffffff); utilDoorFace.map = rec.tex;
      if (rec.normal) { utilDoorFace.normalMap = rec.normal; utilDoorFace.normalScale.set(0.6, 0.6); }
      utilDoorFace.needsUpdate = true;
    });
    var rdBar = boxMesh(0.9, 0.06, 0.1, 0x2b3036); rdBar.position.set(0.6, 1.05, 0.06);
    rdPivot.add(rd); rdPivot.add(rdBar);
    scene.add(rdPivot);
    var led = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6), new THREE.MeshBasicMaterial({ color: 0x35d07f }));
    led.position.set(-4.25, 1.35, -11.98); scene.add(led);
    W.rearDoor = { pivot: rdPivot, led: led.material };
    /* 后门现在是真门：关门时挡路（col），敞开时门扇贴墙站（openCol）。默认敞开，贯通收货间与后区通道 */
    W.rearDoor.col = [-5.6, -12.08, -4.4, -11.98];
    W.rearDoor.openCol = [-5.95, -11.9, -5.62, -10.75];
    W.colliders.push(W.rearDoor.col, W.rearDoor.openCol);

    /* ---------- 灯具 ----------
       注意：r128 非物理光照模式下，distance=0 的点光源不做任何距离衰减，
       所以这里必须给 distance（截止距离），才会按 (1-d/distance)^decay 衰减 */
    var L = {};
    L.ceil = [[-4, 3], [4, 3], [-4, -3], [4, -3]].map(function (p) {
      var pl = lighting.source(scene, 0xe2ecff, 0.46, 12, 1.1);
      pl.position.set(p[0], 2.6, p[1]); pl.userData.base = 0.46; return pl;
    });
    L.fridge = [[1.5, -4.7], [6.2, -4.7]].map(function (p) {
      var pl = lighting.source(scene, 0xa9d8ff, 0.36, 7, 1);
      pl.position.set(p[0], 1.5, p[1]); pl.userData.base = 0.36; return pl;
    });
    L.back = lighting.source(W.lamp, 0xffcf8a, 0.6, 8, 1);
    L.back.position.set(0, -0.86, 0); L.back.userData.base = 0.6;
    L.counter = lighting.source(scene, 0xe2ecff, 0.42, 7.5, 1);
    L.counter.position.set(-4.4, 2.5, 2.1); L.counter.userData.base = 0.42;
    L.rest = lighting.source(scene, 0xdff5ea, 0.62, 7.5, 1);
    L.rest.position.set(-0.2, 2.7, -9.7); L.rest.userData.base = 0.62;
    L.street = lighting.source(scene, 0xffb066, 1.5, 22, 1);
    L.street.position.set(2.3, 6.0, 10.6);
    // 仓库的灯：只给没坏的灯配点光源，坏的那盏只能靠手电
    L.wh = W.whFix.filter(function (f) { return f[2] > 0; }).map(function (f) {
      var pl = lighting.source(scene, 0xdfe8ff, 0.7, 14, 1);
      pl.position.set(f[0], 3.45, f[1]); pl.userData.base = 0.7; return pl;
    });
    // 补光：模拟墙面和水泥地互相反射的那点光，不然背光面会死黑
    L.whFill = [[-16.1, -11.1], [-16.1, -17.9], [-9.6, -14.5], [-16.5, -23.4]].map(function (p) {
      var pl = lighting.source(scene, 0xcfd8e6, 0.22, 15, 1);
      pl.position.set(p[0], 1.3, p[1]); pl.userData.base = 0.22; return pl;
    });
    L.whFix = W.whFix;
    L.amb = new THREE.AmbientLight(0x8fa3c4, 0.1); scene.add(L.amb);
    // 猎杀用的红色应急灯：平时强度为 0（着色器里一直存在，不会临时重编译卡顿），跳闸后缓慢脉动
    L.emg = [[0, 2.7, 0.5, 13], [-5, 2.6, -9, 8], [-16.5, 3.6, -14.5, 18], [-9.6, 3.6, -9.6, 14], [-22.6, 3.6, -22.2, 16]].map(function (p) {
      var pl = lighting.source(scene, 0xff2418, 0, p[3], 1, 'emergency');
      pl.position.set(p[0], p[1], p[2]); pl.userData.base = p[0] < -8.2 ? 2.4 : 1.7;
      var box = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.07, 0.14),
        new THREE.MeshBasicMaterial({ color: 0x2a0a08 }));
      box.position.set(p[0], p[0] < -8.2 ? 4.93 : 3.16, p[2]); scene.add(box);
      pl.userData.box = box;
      return pl;
    });
    L.flash = new THREE.SpotLight(0xfff0d8, 0, 24, 0.46, 0.55, 1);
    L.flash.shadow.mapSize.set(512, 512);
    L.flash.shadow.camera.near = 0.2;
    L.flash.shadow.camera.far = 22;
    L.flash.shadow.bias = -0.0015;
    L.flash.position.set(0.15, -0.1, 0);
    L.flash.target.position.set(0, 0, -1);
    W.lights = L;

    W.panels = L.ceil.map(function (pl) { return lighting.panelPair(pl.position.x, 3.17, pl.position.z, 1.6, 1.2); });
    W.panelCounter = new THREE.MeshBasicMaterial({ color: 0xffffff });
    var cp = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.04, 0.46), W.panelCounter);
    cp.position.set(-4.4, 3.17, 2.1); scene.add(cp);

    /* ---------- 交互点 ---------- */
    // 黑暗里偶尔会出现的眼睛
    W.eyeSpots = [[-6.4, 1.2, -11.85], [-7.45, 1.35, -5.3], [7.35, 1.2, -4.85], [-6.0, 1.05, 13.7], [-2.6, 1.3, -11.6],
      [-1.55, 1.0, -11.5], [1.2, 0.9, -11.6],
      [-9.0, 1.25, -21.0], [-23.3, 1.3, -14.5], [-23.3, 1.3, -21.0], [-16.2, 1.2, -25.6], [-12.0, 1.4, -7.0]];
    W.poi = {
      register: new THREE.Vector3(-3.2, 1.3, 3.0),
      cctv: new THREE.Vector3(-5.4, 1.4, 3.05),
      radio: new THREE.Vector3(-6.1, 1.2, 3.0),
      rules: new THREE.Vector3(-7.9, 1.62, 4.7),
      backdoor: new THREE.Vector3(-5.5, 1.1, -6.0),
      reardoor: new THREE.Vector3(-5.0, 1.1, -11.9),
      boxes: new THREE.Vector3(-6.7, 0.6, -10.4),
      stock: new THREE.Vector3(-12.0, 0.6, -7.25),
      restock: new THREE.Vector3(0.75, 0.9, -2.0),
      spill: new THREE.Vector3(4.0, 0.1, -4.3),
      receipt: new THREE.Vector3(-2.72, 1.15, 2.95),
      frontdoor: new THREE.Vector3(0, 1.2, 5.85),
      items: [new THREE.Vector3(-4.6, 1.12, 3.0), new THREE.Vector3(-4.25, 1.12, 3.0), new THREE.Vector3(-3.9, 1.12, 3.0)],
      counter: new THREE.Vector3(-4.2, 0, 4.5),
      lightSwitch: new THREE.Vector3(-7.9, 1.3, 5.45),
      micro: new THREE.Vector3(-7.1, 1.25, 1.25),
      oden: new THREE.Vector3(-7.1, 1.25, 2.25),
      vend: new THREE.Vector3(7.3, 1.0, 3.7),
      posterA: new THREE.Vector3(-7.9, 1.72, -3.6),
      posterB: new THREE.Vector3(7.9, 2.3, 5.0),
      breaker: new THREE.Vector3(-2.1, 1.5, -7.2),
      wcDoor: new THREE.Vector3(-1.95, 1.1, -8.95),
      wcLight: new THREE.Vector3(-1.78, 1.3, -8.15),
      faucet: new THREE.Vector3(1.25, 1.0, -8.9),
      mirror: new THREE.Vector3(1.37, 1.55, -8.9),
      flush: new THREE.Vector3(0.85, 0.6, -11.5),
      stall: new THREE.Vector3(0.7, 1.1, -10.4),
      dryer: new THREE.Vector3(0.2, 1.25, -7.7),
      steam: new THREE.Vector3(-7.3, 1.36, 2.25),
      mop: new THREE.Vector3(-2.9, 0.9, -6.5),
      slip: new THREE.Vector3(-5.5, 1.0, -5.95)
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
      cam(-8.65, 4.02, -18.65, -17, 1.0, -17.7)              // 东侧往北挪，转向月台时绕过北排货架
    ];
    // 探头模型：每个都能手动转一个角度
    var CAM_PRESETS = [
      [[-2.5, 1.0, 1.5], [-4.5, 1.2, -4.5]],
      [[1.2, 0.9, -2.0], [6.3, 1.0, 3.6]],
      [[0, 1.0, 6.5], [-5.9, 0.8, 11.6]],                   // 门口 / 玻璃外的停车位
      [[-17, 1.0, -17.7], [-16.5, 1.8, -25.65]]              // 货架通道 / 月台卷帘门
    ];
    var camFlangeGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.026, 12);
    var camFlangeMat = NS.lam({ color: 0x8a8f96 });
    function addCamHead(c, i, ceilY) {
      var p = c.position;
      b.box(p.x, (p.y + ceilY) / 2, p.z, 0.03, ceilY - p.y, 0.03, 0x8a8f96, 'paintMetal');
      var flange = new THREE.Mesh(camFlangeGeo, camFlangeMat);
      flange.position.set(p.x, ceilY - 0.013, p.z); scene.add(flange);
      var g = new THREE.Group(); g.position.copy(c.position);
      var body = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.24), NS.lam({ color: 0xd0d0d0 }));
      var lens = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.02), new THREE.MeshBasicMaterial({ color: 0x111111 }));
      lens.position.z = 0.13;
      var led = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.01), new THREE.MeshBasicMaterial({ color: 0xff3b30 }));
      led.position.set(0.04, 0.03, 0.125);
      g.add(body); g.add(lens); g.add(led);
      scene.add(g);
      var t = CAM_PRESETS[i][0];
      g.lookAt(t[0], t[1], t[2]);
      return { g: g, i: 0, idx: i };
    }
    W.camHeads = W.cams.map(function (c, i) { return addCamHead(c, i, i === 3 ? WHH : 3.2); });
    W.setCam = function (i, k) {
      var t = CAM_PRESETS[i][k];
      W.cams[i].lookAt(t[0], t[1], t[2]);
      W.camHeads[i].g.lookAt(t[0], t[1], t[2]);
      W.camHeads[i].i = k;
    };

    if (NS.buildMarket) NS.buildMarket(scene, W, b);
    /* 新翼的 4 个探头从装饰升级成真机位：并进 W.cams / W.camHeads / CAM_PRESETS，装饰模型隐藏（否则和真探头叠模） */
    if (NS.marketData && NS.marketData.cams) {
      var mRooms = NS.marketData.rooms || [];
      NS.marketData.cams.forEach(function (c) {
        var mc = cam(c.pos[0], c.pos[1], c.pos[2], c.look[0], c.look[1], c.look[2]);
        var idx = W.cams.length, cy = 3.2;
        mRooms.forEach(function (rm) { var r = rm.rect; if (c.pos[0] >= r[0] && c.pos[0] <= r[2] && c.pos[2] >= r[1] && c.pos[2] <= r[3]) cy = rm.ceil; });
        W.cams.push(mc);
        /* 第二档预设：绕探头水平转约 50°，和原探头的「一转一档」手感一致 */
        var dx = c.look[0] - c.pos[0], dz = c.look[2] - c.pos[2], cs = Math.cos(0.9), sn = Math.sin(0.9);
        CAM_PRESETS.push([[c.look[0], c.look[1], c.look[2]], [c.pos[0] + dx * cs - dz * sn, c.look[1], c.pos[2] + dx * sn + dz * cs]]);
        W.camHeads.push(addCamHead(mc, idx, cy));
      });
      (W.marketCamHeads || []).forEach(function (h) { h.g.visible = false; });
    }
    var rooms = (NS.marketData ? NS.marketData.rooms : []).concat([
      { rect: [-8, -6, 8, 6], ceil: 3.2 }, { rect: [-8, -12, -2, -6], ceil: 3.2 },
      { rect: [-1.8, -11.8, 1.4, -7.6], ceil: 2.9 }, { rect: [WX0, WZ0, WX1, WZ1], ceil: WHH }
    ]);
    W.getCeilingAt = function (x, z) {
      var room = rooms.find(function (entry) {
        var r = entry.rect;
        return x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3];
      });
      return room ? room.ceil : Infinity;
    };
    W.zoneMeshes = {};
    var staticMesh = b.build(W.zoneMeshes);
    scene.add(staticMesh);
    W.staticMesh = staticMesh;

    /* ---------- 环境反射：站在店中央把场景拍成一张立方体图（实拍贴图到位后再自动重烘一次） ---------- */
    var envProbe = new THREE.Object3D();
    envProbe.position.set(0, 1.3, 0);
    function bakeEnv() {
      lighting.prepare(envProbe, performance.now());
      NS.surf.bakeEnv(renderer, scene, 0, 1.3, 0);
    }
    bakeEnv();
    if (NS.tex) NS.tex.onStoreReady(bakeEnv);

    return W;
  };
})();
