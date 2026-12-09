/* 灯具的位置和亮度独立于硬件灯。监控每次绘制时也选取镜头附近的灯具。 */
(function () {
  'use strict';
  var NS = window.NS, THREE = window.THREE;

  NS.createLighting = function (scene) {
    var sources = [], origin = new THREE.Vector3(), cameraSamples = new WeakMap();
    var previousCamera = null, lastNow;

    function makeSlots(count) {
      return Array.from({ length: count }, function () {
        var light = new THREE.PointLight(0xffffff, 0, 1, 1);
        scene.add(light);
        return { light: light, source: null, fade: 1 };
      });
    }
    var normal = makeSlots(12), emergency = makeSlots(2);
    // 一格留给枪口焰。枪口只亮几帧，不能等普通灯具的重选间隔。
    var burst = makeSlots(1)[0];
    var slots = normal.concat(emergency);

    function source(parent, color, intensity, distance, decay, channel) {
      var node = new THREE.Object3D();
      node.color = new THREE.Color(color);
      node.intensity = intensity;
      node.distance = distance;
      node.decay = decay;
      node.channel = channel || 'normal';
      node.worldPosition = new THREE.Vector3();
      parent.add(node);
      if (channel === 'burst') burst.source = node;
      else sources.push(node);
      return node;
    }

    function lit(node) {
      if (!node || node.intensity <= 0) return false;
      for (var p = node; p; p = p.parent) if (!p.visible) return false;
      return true;
    }

    function score(node) {
      node.getWorldPosition(node.worldPosition);
      var distance = origin.distanceTo(node.worldPosition);
      var reach = Math.max(0, 1 - distance / (node.distance + 6));
      return reach * (0.6 + Math.min(1.5, node.intensity) * 0.4);
    }

    function assign(pool, candidates, immediate) {
      var selected = new Set(candidates.slice(0, pool.length));
      pool.forEach(function (slot) {
        if (selected.delete(slot.source)) {
          if (immediate) slot.fade = 1;
        } else slot.source = null;
      });
      var remaining = Array.from(selected), i = 0;
      pool.forEach(function (slot) {
        if (slot.source) return;
        slot.source = remaining[i++] || null;
        slot.fade = immediate ? 1 : 0;
      });
    }

    function apply(slot, fadeStep) {
      var light = slot.light, node = slot.source;
      if (!lit(node)) { light.intensity = 0; return; }
      slot.fade = Math.min(1, slot.fade + fadeStep);
      node.getWorldPosition(light.position);
      light.color.copy(node.color);
      light.distance = node.distance;
      light.decay = node.decay;
      light.intensity = node.intensity * slot.fade;
    }

    function prepare(camera, now) {
      camera.getWorldPosition(origin);
      var changed = camera !== previousCamera;
      var sample = cameraSamples.get(camera);
      var resample = !sample || now >= sample.next || origin.distanceToSquared(sample.origin) > 9;
      if (resample) {
        var candidates = sources.filter(lit).map(function (node) { return { node: node, score: score(node) }; });
        candidates.sort(function (a, b) { return b.score - a.score; });
        var main = [], backup = [];
        candidates.forEach(function (item) {
          (item.node.channel === 'emergency' ? backup : main).push(item.node);
        });
        sample = {
          origin: origin.clone(), next: now + 150,
          normal: main.slice(0, normal.length).concat(backup.slice(emergency.length)),
          emergency: backup.slice(0, emergency.length)
        };
        cameraSamples.set(camera, sample);
      }
      if (changed || resample) {
        assign(normal, sample.normal, changed);
        assign(emergency, sample.emergency, changed);
      }
      var fadeStep = changed ? 1 : Math.min(1, Math.max(0, now - lastNow) / 120);
      previousCamera = camera;
      lastNow = now;
      slots.forEach(function (slot) { apply(slot, fadeStep); });
      apply(burst, 1);
    }

    function panelPair(x, y, z, width, offset) {
      var geom = new THREE.BoxGeometry(width, 0.04, 0.46);
      geom.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Math.hypot(offset + width / 2, 0.02, 0.23));
      var material = new THREE.MeshBasicMaterial({ color: 0xffffff });
      var pair = new THREE.InstancedMesh(geom, material, 2);
      pair.setMatrixAt(0, new THREE.Matrix4().makeTranslation(-offset, 0, 0));
      pair.setMatrixAt(1, new THREE.Matrix4().makeTranslation(offset, 0, 0));
      pair.frustumCulled = true;
      pair.position.set(x, y, z);
      scene.add(pair);
      return material;
    }

    return { source: source, prepare: prepare, panelPair: panelPair };
  };
})();
