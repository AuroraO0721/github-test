/* 独立区域网格让第一人称和监控都能裁掉视野外的几何体。 */
(function () {
  'use strict';
  var NS = window.NS, THREE = window.THREE;
  var shadowMaterials = new Set(['wall', 'conc', 'block', 'corr', 'rackB', 'rackO', 'shutter']);

  NS.createZoneBatch = function (regions) {
    var batches = new Map(), random = new NS.Batch().rnd;

    function at(x, z) {
      var region = regions.find(function (r) {
        return x >= r.rect[0] && z >= r.rect[1] && x <= r.rect[2] && z <= r.rect[3];
      });
      var id = region ? region.id : 'outdoor';
      if (!batches.has(id)) {
        var batch = new NS.Batch();
        batch.rnd = random;
        batches.set(id, batch);
      }
      return batches.get(id);
    }

    return {
      box: function (x, y, z) { var batch = at(x, z); batch.box.apply(batch, arguments); },
      quad: function (x, y, z) { var batch = at(x, z); batch.quad.apply(batch, arguments); },
      beam: function (a, b) {
        var batch = at((a[0] + b[0]) / 2, (a[2] + b[2]) / 2);
        batch.beam.apply(batch, arguments);
      },
      build: function (zones) {
        var group = new THREE.Group();
        batches.forEach(function (batch, id) {
          var chunk = batch.build();
          chunk.name = 'zone:' + id;
          chunk.children.forEach(function (mesh) {
            mesh.castShadow = shadowMaterials.has(mesh.name.slice('batch:'.length));
            mesh.receiveShadow = true;
          });
          zones[id] = chunk;
          group.add(chunk);
        });
        return group;
      }
    };
  };
})();
