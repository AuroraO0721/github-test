/* 夜班 · 人物（顾客 / 雨衣人 / 它 / 假人）—— 低面数恐怖风格 */
(function () {
  'use strict';
  var NS = (window.NS = window.NS || {});
  var THREE = window.THREE;

  function lam(p) { p.flatShading = true; return NS.lam(p); }

  // 假人胸口的吊牌贴图：两位编号 + 店名；'blank' = 没有字，只有一块暗红的指印
  function tagTex(txt) {
    var c = document.createElement('canvas'); c.width = 96; c.height = 144;
    var g = c.getContext('2d');
    g.fillStyle = '#ece5d0'; g.fillRect(0, 0, 96, 144);
    g.strokeStyle = '#2a2620'; g.lineWidth = 4; g.strokeRect(5, 5, 86, 134);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (txt && txt !== 'blank') {
      g.fillStyle = '#2a2620'; g.font = '700 58px Consolas,"Courier New",monospace';
      g.fillText(txt, 48, 58);
      g.font = '700 15px sans-serif'; g.fillText('67超市', 48, 116);
    } else {
      g.fillStyle = 'rgba(112,10,6,0.88)';
      g.beginPath(); g.ellipse(40, 60, 24, 33, 0.3, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.ellipse(62, 92, 13, 18, 0.2, 0, Math.PI * 2); g.fill();
    }
    var t = new THREE.CanvasTexture(c);
    t.anisotropy = 8;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter;
    return t;
  }

  NS.makeHuman = function (o) {
    o = o || {};
    var s = (o.height || 1.72) / 1.72;
    var thin = o.thin || 1;                       // 肢体粗细
    var mono = o.mannequin ? lam({ color: 0xd8d8d2 }) : null;
    var g = new THREE.Group();
    var mSkin = mono || lam({ color: o.skin !== undefined ? o.skin : 0xd9b99b });
    if (o.glow !== undefined && mSkin.emissive) mSkin.emissive = new THREE.Color(o.glow);
    var mCoat = mono || lam({ color: o.coat !== undefined ? o.coat : 0x2b3442 });
    if (o.hood && !mono && NS.tex) {
      NS.tex.loadHero('coat_wet.jpg', { repeat: true, needWet: true, normStrength: 0.9 }, function (rec) {
        mCoat.color.setHex(0x6e7b86); mCoat.map = rec.tex;
        mCoat.specular = new THREE.Color(0x5c6872); mCoat.shininess = 62;
        if (rec.normal) { mCoat.normalMap = rec.normal; mCoat.normalScale.set(0.6, 0.6); }
        if (rec.specWet) mCoat.specularMap = rec.specWet;
        mCoat.needsUpdate = true;
      });
    }
    var mPants = mono || lam({ color: o.pants !== undefined ? o.pants : 0x1a1c21 });
    var mHair = mono || lam({ color: o.hair !== undefined ? o.hair : 0x15130f });
    var mShoe = mono || lam({ color: 0x0c0c0d });

    var legLen = 0.86 * s, hipY = legLen;
    var armLen = (o.armLen || 0.64) * s;

    /* 腿 + 鞋 */
    var legGeo = new THREE.BoxGeometry(0.13 * s * thin, legLen, 0.15 * s * thin);
    legGeo.translate(0, -legLen / 2, 0);
    var legL = new THREE.Mesh(legGeo, mPants); legL.position.set(-0.095 * s, hipY, 0);
    var legR = new THREE.Mesh(legGeo, mPants); legR.position.set(0.095 * s, hipY, 0);
    var shoeGeo = new THREE.BoxGeometry(0.14 * s, 0.07 * s, 0.25 * s);
    var shoeL = new THREE.Mesh(shoeGeo, mShoe); shoeL.position.set(0, -legLen + 0.035 * s, 0.045 * s); legL.add(shoeL);
    var shoeR = shoeL.clone(); legR.add(shoeR);

    /* 躯干：髋 / 胸 / 肩三段，整体可前倾（驼背） */
    var torso = new THREE.Group(); torso.position.y = hipY; torso.rotation.x = o.hunch || 0;
    var hips = new THREE.Mesh(new THREE.BoxGeometry(0.36 * s * thin, 0.2 * s, 0.2 * s), mPants); hips.position.y = 0.1 * s;
    var chest = new THREE.Mesh(new THREE.BoxGeometry(0.44 * s * thin, 0.38 * s, 0.23 * s), mCoat); chest.position.y = 0.39 * s;
    var shoulders = new THREE.Mesh(new THREE.BoxGeometry(0.53 * s * thin, 0.09 * s, 0.2 * s), mCoat); shoulders.position.y = 0.555 * s;
    torso.add(hips); torso.add(chest); torso.add(shoulders);
    if (o.apron) {   // 围裙
      var ap = new THREE.Mesh(new THREE.BoxGeometry(0.34 * s, 0.5 * s, 0.02 * s), lam({ color: o.apron }));
      ap.position.set(0, 0.2 * s, 0.125 * s); torso.add(ap);
    }

    /* 手臂：上臂 + 前臂（肘部微弯）+ 手；o.fingers 给出过长的手指 */
    var upLen = armLen * 0.5, foreLen = armLen * 0.5;
    var upGeo = new THREE.BoxGeometry(0.1 * s * thin, upLen, 0.1 * s * thin); upGeo.translate(0, -upLen / 2, 0);
    var foreGeo = new THREE.BoxGeometry(0.082 * s * thin, foreLen, 0.082 * s * thin); foreGeo.translate(0, -foreLen / 2, 0);
    function makeArm(side) {
      var arm = new THREE.Group(); arm.position.set(side * 0.29 * s * thin, 0.55 * s, 0);
      arm.add(new THREE.Mesh(upGeo, mCoat));
      var fore = new THREE.Group(); fore.position.y = -upLen;
      fore.rotation.x = -(o.elbow !== undefined ? o.elbow : 0.2);
      fore.add(new THREE.Mesh(foreGeo, mCoat));
      var hand = new THREE.Mesh(new THREE.BoxGeometry(0.07 * s * thin, 0.1 * s, 0.04 * s), mSkin);
      hand.position.y = -foreLen - 0.04 * s; fore.add(hand);
      if (o.fingers) {
        for (var i = -1; i <= 1; i++) {
          var f = new THREE.Mesh(new THREE.BoxGeometry(0.014 * s, 0.17 * s, 0.014 * s), mSkin);
          f.position.set(i * 0.022 * s, -foreLen - 0.17 * s, 0); fore.add(f);
        }
      }
      if (o.bag && side === 1) {   // 手里的袋子
        var bag = new THREE.Mesh(new THREE.BoxGeometry(0.06 * s, 0.26 * s, 0.3 * s), lam({ color: o.bag }));
        bag.position.set(0.02 * s, -foreLen - 0.2 * s, 0); fore.add(bag);
      }
      arm.add(fore);
      arm.userData.fore = fore;
      return arm;
    }
    var armL = makeArm(-1), armR = makeArm(1);
    torso.add(armL); torso.add(armR);

    var phone = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.14, 0.012), new THREE.MeshBasicMaterial({ color: 0xdfe9ff }));
    phone.position.set(0, -foreLen - 0.06 * s, 0.05 * s); phone.visible = false;
    armR.userData.fore.add(phone);

    /* 脖子 + 头：低面数二十面体，拉长 */
    var neck = new THREE.Mesh(new THREE.BoxGeometry(0.075 * s, 0.14 * s, 0.075 * s), mSkin);
    neck.position.y = 0.65 * s; torso.add(neck);
    var headG = new THREE.Group(); headG.position.y = 0.79 * s; torso.add(headG);
    var head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.118 * s, 1), mSkin);
    head.scale.set(0.95, 1.24, 1.05); headG.add(head);

    if (o.face !== false) {
      var eyeMat = new THREE.MeshBasicMaterial({ color: 0x0b0b0b });
      var e1 = new THREE.Mesh(new THREE.BoxGeometry(0.032 * s, 0.024 * s, 0.02), eyeMat);
      e1.position.set(-0.045 * s, 0.03 * s, 0.117 * s);
      var e2 = e1.clone(); e2.position.x = 0.045 * s;
      headG.add(e1); headG.add(e2);
      if (o.mask) {
        var mk = new THREE.Mesh(new THREE.BoxGeometry(0.19 * s, 0.11 * s, 0.06 * s), lam({ color: 0xbfe0f2 }));
        mk.position.set(0, -0.05 * s, 0.085 * s); headG.add(mk);
      } else {
        var mo = new THREE.Mesh(new THREE.BoxGeometry(0.06 * s, 0.012 * s, 0.02), eyeMat);
        mo.position.set(0, -0.058 * s, 0.115 * s); headG.add(mo);
      }
    }
    if (o.eyes) {   // 它的眼睛：两点惨白
      var dm = new THREE.MeshBasicMaterial({ color: o.eyeColor || 0xe8ecf2 });
      var d1 = new THREE.Mesh(new THREE.BoxGeometry(0.028 * s, 0.028 * s, 0.02), dm);
      d1.position.set(-0.046 * s, 0.035 * s, 0.117 * s);
      var d2 = d1.clone(); d2.position.x = 0.046 * s;
      headG.add(d1); headG.add(d2);
    }

    /* 嘴：一条黑缝，靠近时纵向张开；o.teeth 给出上下两排牙 */
    var mouth = null;
    if (o.mouth) {
      mouth = new THREE.Group(); mouth.position.set(0, -0.062 * s, 0.108 * s);
      mouth.add(new THREE.Mesh(new THREE.BoxGeometry(0.1 * s, 0.018 * s, 0.03 * s), new THREE.MeshBasicMaterial({ color: 0x000000 })));
      if (o.teeth) {
        var tm = new THREE.MeshBasicMaterial({ color: 0xd9d9cf });
        for (var t = -3; t <= 3; t++) {
          var up = new THREE.Mesh(new THREE.BoxGeometry(0.011 * s, 0.011 * s, 0.012 * s), tm);
          up.position.set(t * 0.014 * s, 0.007 * s, 0.016 * s); mouth.add(up);
          var dn = up.clone(); dn.position.y = -0.007 * s; mouth.add(dn);
        }
      }
      headG.add(mouth);
    }

    if (o.hood) {
      var hood = new THREE.Mesh(new THREE.ConeGeometry(0.2 * s, 0.34 * s, 6), mCoat);
      hood.position.set(0, 0.07 * s, -0.02 * s); hood.rotation.x = -0.18; headG.add(hood);
      var cape = new THREE.Mesh(new THREE.BoxGeometry(0.6 * s * thin, 0.98 * s, 0.32 * s), mCoat);
      cape.position.y = 0.1 * s; torso.add(cape);
    } else if (o.face !== false) {
      var hair = new THREE.Mesh(new THREE.BoxGeometry(0.245 * s, 0.1 * s, 0.26 * s), mHair);
      hair.position.set(0, 0.118 * s, -0.01 * s); headG.add(hair);
      if (o.longHair) {
        var hb = new THREE.Mesh(new THREE.BoxGeometry(0.25 * s, 0.3 * s, 0.1 * s), mHair);
        hb.position.set(0, -0.02 * s, -0.1 * s); headG.add(hb);
      }
    }

    /* 脚下的影子 */
    var shadow = new THREE.Mesh(new THREE.CircleGeometry(0.36 * s, 12),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.42, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.012; g.add(shadow);

    g.add(legL); g.add(legR); g.add(torso); enableShadows(g);
    return {
      group: g, head: headG, legL: legL, legR: legR, armL: armL, armR: armR, torso: torso,
      phone: phone, mouth: mouth, headY: hipY + 0.79 * s, phase: Math.random() * 6
    };
  };

  NS.makeHunter = function (height) {
    var group = new THREE.Group(), torso = new THREE.Group(), head = new THREE.Group();
    var coat = new THREE.MeshPhongMaterial({ color: 0x181f24, specular: 0x525c64, shininess: 56, emissive: 0x080a0c });
    if (NS.tex) {
      NS.tex.loadHero('coat_wet.jpg', { repeat: true, needWet: true, normStrength: 0.95 }, function (rec) {
        coat.color.setHex(0x6c7782); coat.map = rec.tex;
        if (rec.normal) { coat.normalMap = rec.normal; coat.normalScale.set(0.75, 0.75); }
        if (rec.specWet) coat.specularMap = rec.specWet;
        coat.needsUpdate = true;
      });
    }
    var cloth = NS.lam({ color: 0x0b0d0e, specular: 0x14171a, shininess: 13 });
    var skin = NS.lam({ color: 0x303539, specular: 0x232a2d, shininess: 21, emissive: 0x0a0c0d });
    function piece(parent, geometry, material, x, y, z) {
      var mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x, y, z); parent.add(mesh);
      return mesh;
    }
    function profile(rings) {
      return new THREE.LatheGeometry(rings.map(function (point) { return new THREE.Vector2(point[0], point[1]); }), 20);
    }

    torso.position.y = 0.9; torso.rotation.x = 0.09;
    group.add(torso);
    var overcoat = piece(torso, profile([[0, -0.51], [0.26, -0.51], [0.26, -0.37], [0.24, -0.12],
      [0.21, 0.15], [0.23, 0.37], [0.26, 0.53], [0.23, 0.59], [0.15, 0.63], [0.1, 0.66], [0, 0.66]]), coat, 0, 0, 0);
    overcoat.scale.z = 0.57;
    var collar = piece(torso, new THREE.CylinderGeometry(0.117, 0.146, 0.13, 16, 1, true), coat, 0, 0.67, 0);
    collar.scale.z = 0.88;
    var seam = piece(torso, new THREE.CylinderGeometry(0.003, 0.005, 1.02, 5), cloth, 0.025, 0.03, 0.149);
    seam.rotation.x = -0.016;

    head.position.set(0, 0.77, 0.01); torso.add(head);
    var face = piece(head, new THREE.SphereGeometry(0.118, 20, 14), skin, 0, 0, 0);
    face.scale.set(0.9, 1.35, 0.96);

    function limb(parent, material, x, y, length, radius, tip) {
      var joint = new THREE.Group(); joint.position.set(x, y, 0); parent.add(joint);
      piece(joint, new THREE.CylinderGeometry(radius, tip, length, 12), material, 0, -length / 2, 0);
      return joint;
    }
    function arm(side) {
      var upper = limb(torso, coat, side * 0.239, 0.51, 0.34, 0.076, 0.057);
      upper.rotation.z = side * 0.105;
      var fore = limb(upper, coat, 0, -0.315, 0.36, 0.06, 0.043);
      fore.rotation.x = -0.15;
      piece(fore, new THREE.SphereGeometry(0.047, 10, 8), cloth, 0, -0.38, 0.01).scale.set(0.71, 1.55, 0.65);
      return upper;
    }
    function leg(side) {
      var upper = limb(group, cloth, side * 0.102, 0.9, 0.83, 0.079, 0.049);
      piece(upper, new THREE.SphereGeometry(0.09, 12, 8), cloth, 0, -0.85, 0.055).scale.set(0.7, 0.56, 1.34);
      return upper;
    }
    var model = { group: group, torso: torso, head: head, armL: arm(-1), armR: arm(1),
      legL: leg(-1), legR: leg(1), phone: { visible: false }, phase: 0 };
    group.scale.setScalar(height / 1.83);
    enableShadows(group);
    return model;
  };

  /* 服装店的展示模特：光滑的白色塑料、车削成型的躯干、球形关节、圆形底座，没有五官。
     表面用环境反射做出塑料/烤漆的亮面，站在灯下会有一圈高光——比周围的方块"真"得多，也瘆人得多 */
  NS.makeMannequin = function (o) {
    o = o || {};
    var s = (o.height || 1.76) / 1.72;
    var env = NS.surf && NS.surf.envTex;
    var skin = new THREE.MeshPhongMaterial({ color: 0xe9e6dd, shininess: 26, specular: 0x1a1a1a });
    var joint = new THREE.MeshPhongMaterial({ color: 0xa9a69c, shininess: 18, specular: 0x0e0e0e });
    if (env) {
      skin.envMap = env; skin.combine = THREE.MixOperation; skin.reflectivity = 0.05;
      joint.envMap = env; joint.combine = THREE.MixOperation; joint.reflectivity = 0.03;
    }
    var g = new THREE.Group();
    // 圆形底座 + 从脚后跟插上来的立杆
    var base = new THREE.Mesh(new THREE.CylinderGeometry(0.27 * s, 0.31 * s, 0.03, 20), joint);
    base.position.y = 0.015; g.add(base);
    var rod = new THREE.Mesh(new THREE.CylinderGeometry(0.012 * s, 0.012 * s, 0.5 * s, 6), joint);
    rod.position.set(0, 0.26 * s, -0.12 * s); g.add(rod);

    var legLen = 0.86 * s, hipY = legLen + 0.03;
    function seg(rTop, rBot, len, mat) {     // 上粗下细的一段肢体，原点在顶端
      var geo = new THREE.CylinderGeometry(rTop, rBot, len, 12, 1); geo.translate(0, -len / 2, 0);
      return new THREE.Mesh(geo, mat);
    }
    function ball(r) { return new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), joint); }

    var legL = new THREE.Group(), legR = new THREE.Group();
    legL.position.set(-0.09 * s, hipY, 0); legR.position.set(0.09 * s, hipY, 0);
    [legL, legR].forEach(function (lg) {
      lg.add(seg(0.082 * s, 0.06 * s, legLen * 0.5, skin));                 // 大腿
      var kn = ball(0.058 * s); kn.position.y = -legLen * 0.5; lg.add(kn);
      var calf = seg(0.056 * s, 0.04 * s, legLen * 0.5, skin);               // 小腿
      calf.position.y = -legLen * 0.5; lg.add(calf);
      var ft = new THREE.Mesh(new THREE.SphereGeometry(0.06 * s, 12, 8), skin);
      ft.scale.set(0.95, 0.5, 2.0); ft.position.set(0, -legLen + 0.03 * s, 0.045 * s); lg.add(ft);
      g.add(lg);
    });

    var torso = new THREE.Group(); torso.position.y = hipY;
    // 躯干：一条轮廓线绕轴旋转成型，再压扁成前后薄的一片
    var prof = [[0.001, 0], [0.15, 0], [0.172, 0.07], [0.165, 0.16], [0.128, 0.25], [0.135, 0.33],
      [0.172, 0.43], [0.2, 0.52], [0.185, 0.58], [0.085, 0.625], [0.05, 0.66], [0.045, 0.72]]
      .map(function (p) { return new THREE.Vector2(p[0] * s, p[1] * s); });
    var body = new THREE.Mesh(new THREE.LatheGeometry(prof, 18), skin);
    body.scale.set(1, 1, 0.62); torso.add(body);

    function makeArm(side) {
      var arm = new THREE.Group(); arm.position.set(side * 0.27 * s, 0.55 * s, 0);
      arm.rotation.z = side * 0.1;
      arm.add(ball(0.06 * s));
      arm.add(seg(0.046 * s, 0.038 * s, 0.31 * s, skin));
      var fore = new THREE.Group(); fore.position.y = -0.31 * s;
      fore.rotation.x = -(o.elbow !== undefined ? o.elbow : 0.25);
      fore.add(ball(0.045 * s));
      fore.add(seg(0.038 * s, 0.03 * s, 0.3 * s, skin));
      var wr = ball(0.032 * s); wr.position.y = -0.3 * s; fore.add(wr);
      var hand = new THREE.Mesh(new THREE.SphereGeometry(0.05 * s, 10, 8), skin);
      hand.scale.set(0.62, 1.35, 0.36); hand.position.y = -0.375 * s; fore.add(hand);
      arm.add(fore); arm.userData.fore = fore;
      return arm;
    }
    var armL = makeArm(-1), armR = makeArm(1);
    torso.add(armL); torso.add(armR);

    var neck = new THREE.Mesh(new THREE.CylinderGeometry(0.04 * s, 0.048 * s, 0.14 * s, 10), joint);
    neck.position.y = 0.7 * s; torso.add(neck);
    var headG = new THREE.Group(); headG.position.y = 0.8 * s; torso.add(headG);
    var head = new THREE.Mesh(new THREE.SphereGeometry(0.112 * s, 20, 14), skin);
    head.scale.set(0.9, 1.24, 1.0); headG.add(head);
    // 没有五官，但两侧有耳片、头顶有接缝：头转动时一眼就能看出来
    [-1, 1].forEach(function (sd) {
      var ear = new THREE.Mesh(new THREE.BoxGeometry(0.014 * s, 0.05 * s, 0.03 * s), joint);
      ear.position.set(sd * 0.1 * s, 0, 0); headG.add(ear);
    });
    var seam = new THREE.Mesh(new THREE.BoxGeometry(0.003 * s, 0.006 * s, 0.09 * s), joint);
    seam.position.set(0, 0.137 * s, 0); headG.add(seam);
    // 胸口挂着的吊牌：服装店的道具，编号 01~04；多出来的那一具吊牌是空白的，上面有一块暗红的指印
    if (o.tag !== false) {
      var tag = new THREE.Mesh(new THREE.PlaneGeometry(0.075, 0.112), NS.lam({ map: tagTex(o.tag), side: THREE.DoubleSide }));
      tag.position.set(0.06 * s, 0.4 * s, 0.128 * s); tag.rotation.z = 0.2; torso.add(tag);
      var str = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.1, 0.004), NS.lam({ color: 0x8a8a8a }));
      str.position.set(0.05 * s, 0.49 * s, 0.122 * s); torso.add(str);
    }
    g.add(torso); enableShadows(g);

    return {
      group: g, head: headG, legL: legL, legR: legR, armL: armL, armR: armR, torso: torso,
      phone: { visible: false }, mouth: null, headY: hipY + 0.8 * s, phase: 0
    };
  };

  function enableShadows(group) {
    group.traverse(function (mesh) {
      if (mesh.isMesh && !mesh.material.transparent) { mesh.castShadow = true; mesh.receiveShadow = true; }
    });
  }

  NS.walkHuman = function (h, dt, speed) {
    h.phase += dt * speed * 3.4;
    var sw = Math.sin(h.phase) * 0.55;
    h.legL.rotation.x = sw; h.legR.rotation.x = -sw;
    h.armL.rotation.x = h.carry ? -0.5 - sw * 0.12 : -sw * 0.7;
    h.armR.rotation.x = h.reach ? -1.25 : sw * 0.7;
    h.group.position.y = Math.abs(Math.sin(h.phase)) * 0.02;
  };
  NS.idleHuman = function (h, dt) {
    h.phase += dt * 1.1;
    h.legL.rotation.x *= 0.85; h.legR.rotation.x *= 0.85;
    h.armL.rotation.x = h.carry ? -0.5 : Math.sin(h.phase) * 0.03;
    if (h.reach) h.armR.rotation.x = -1.25;
    else if (!h.phone.visible) h.armR.rotation.x = -Math.sin(h.phase) * 0.03;
    h.torso.rotation.z = Math.sin(h.phase * 0.5) * 0.02;
    h.group.position.y = Math.sin(h.phase * 0.5) * 0.005;
  };

  /* 沿路点行走 */
  function Walker(h, speed) { this.h = h; this.path = []; this.i = 0; this.onDone = null; this.speed = speed || 1.15; }
  Walker.prototype.go = function (points, onDone) {
    this.path = points.slice(); this.i = 0; this.onDone = onDone || null;
  };
  Walker.prototype.update = function (dt) {
    if (this.i >= this.path.length) return true;
    var p = this.path[this.i], pos = this.h.group.position;
    var dx = p[0] - pos.x, dz = p[1] - pos.z, d = Math.sqrt(dx * dx + dz * dz);
    var step = this.speed * dt;
    if (d <= step) {
      pos.x = p[0]; pos.z = p[1]; this.i++;
      if (this.i >= this.path.length) {
        var cb = this.onDone; this.onDone = null;
        if (cb) cb();
        return true;
      }
    } else {
      pos.x += dx / d * step; pos.z += dz / d * step;
      this.h.group.rotation.y = Math.atan2(dx, dz);
      NS.walkHuman(this.h, dt, this.speed);
    }
    return false;
  };
  NS.Walker = Walker;
})();
