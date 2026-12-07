/* 夜班 · 67超市：基础人形辅助模型与路径行走器（供过场/通用路人使用） */
(function () {
  'use strict';
  var NS = (window.NS = window.NS || {});
  var THREE = window.THREE;

  function lam(p) { p.flatShading = true; return NS.lam(p); }

  NS.makeHuman = function (o) {
    o = o || {};
    var s = (o.height || 1.72) / 1.72;
    var thin = o.thin || 1;
    var g = new THREE.Group();
    var mSkin = lam({ color: o.skin !== undefined ? o.skin : 0xd9b99b });
    var mCoat = lam({ color: o.coat !== undefined ? o.coat : 0x2b3442 });
    var mPants = lam({ color: o.pants !== undefined ? o.pants : 0x1a1c21 });
    var mHair = lam({ color: o.hair !== undefined ? o.hair : 0x15130f });
    var mShoe = lam({ color: 0x0c0c0d });

    var legLen = 0.86 * s, hipY = legLen;
    var armLen = (o.armLen || 0.64) * s;

    var legGeo = new THREE.BoxGeometry(0.13 * s * thin, legLen, 0.15 * s * thin);
    legGeo.translate(0, -legLen / 2, 0);
    var legL = new THREE.Mesh(legGeo, mPants); legL.position.set(-0.095 * s, hipY, 0);
    var legR = new THREE.Mesh(legGeo, mPants); legR.position.set(0.095 * s, hipY, 0);
    var shoeGeo = new THREE.BoxGeometry(0.14 * s, 0.07 * s, 0.25 * s);
    var shoeL = new THREE.Mesh(shoeGeo, mShoe); shoeL.position.set(0, -legLen + 0.035 * s, 0.045 * s); legL.add(shoeL);
    legR.add(shoeL.clone());

    var torso = new THREE.Group(); torso.position.y = hipY; torso.rotation.x = o.hunch || 0;
    var hips = new THREE.Mesh(new THREE.BoxGeometry(0.36 * s * thin, 0.2 * s, 0.2 * s), mPants); hips.position.y = 0.1 * s;
    var chest = new THREE.Mesh(new THREE.BoxGeometry(0.44 * s * thin, 0.38 * s, 0.23 * s), mCoat); chest.position.y = 0.39 * s;
    var shoulders = new THREE.Mesh(new THREE.BoxGeometry(0.53 * s * thin, 0.09 * s, 0.2 * s), mCoat); shoulders.position.y = 0.555 * s;
    torso.add(hips, chest, shoulders);
    if (o.apron) {
      var ap = new THREE.Mesh(new THREE.BoxGeometry(0.34 * s, 0.5 * s, 0.02 * s), lam({ color: o.apron }));
      ap.position.set(0, 0.2 * s, 0.125 * s); torso.add(ap);
    }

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
      arm.add(fore); arm.userData.fore = fore;
      return arm;
    }
    var armL = makeArm(-1), armR = makeArm(1);
    torso.add(armL, armR);

    var phone = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.14, 0.012), new THREE.MeshBasicMaterial({ color: 0xdfe9ff }));
    phone.position.set(0, -foreLen - 0.06 * s, 0.05 * s); phone.visible = false;
    armR.userData.fore.add(phone);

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
      headG.add(e1, e2);
      var mo = new THREE.Mesh(new THREE.BoxGeometry(0.06 * s, 0.012 * s, 0.02), eyeMat);
      mo.position.set(0, -0.058 * s, 0.115 * s); headG.add(mo);
      var hair = new THREE.Mesh(new THREE.BoxGeometry(0.245 * s, 0.1 * s, 0.26 * s), mHair);
      hair.position.set(0, 0.118 * s, -0.01 * s); headG.add(hair);
    }

    var shadow = new THREE.Mesh(new THREE.CircleGeometry(0.36 * s, 12),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.42, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.012; g.add(shadow);

    g.add(legL, legR, torso);
    g.traverse(function (m) { if (m.isMesh && !m.material.transparent) { m.castShadow = true; m.receiveShadow = true; } });
    return {
      group: g, head: headG, legL: legL, legR: legR, armL: armL, armR: armR, torso: torso,
      phone: phone, mouth: null, headY: hipY + 0.79 * s, phase: Math.random() * 6
    };
  };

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
    else if (!h.phone || !h.phone.visible) h.armR.rotation.x = -Math.sin(h.phase) * 0.03;
    h.torso.rotation.z = Math.sin(h.phase * 0.5) * 0.02;
    h.group.position.y = Math.sin(h.phase * 0.5) * 0.005;
  };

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
