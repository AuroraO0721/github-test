/* 稳定的 2m 网格用于墙、货架和门的碰撞查询。 */
(function () {
  'use strict';
  var NS = window.NS, CELL = 2;

  function contains(rect, x, z) {
    return x >= rect[0] && x <= rect[2] && z >= rect[1] && z <= rect[3];
  }

  function passable() { return true; }

  function intersects(c, x, z, endX, endZ, radius) {
    var lo = 0, hi = 1;
    var from = [x, z], delta = [endX - x, endZ - z];
    for (var i = 0; i < 2; i++) {
      var min = c[i] - radius, max = c[i + 2] + radius;
      if (delta[i] === 0) {
        if (from[i] <= min || from[i] >= max) return false;
        continue;
      }
      var t0 = (min - from[i]) / delta[i], t1 = (max - from[i]) / delta[i];
      lo = Math.max(lo, Math.min(t0, t1));
      hi = Math.min(hi, Math.max(t0, t1));
      if (lo >= hi) return false;
    }
    return true;
  }

  function visitCells(x0, z0, x1, z1, visit) {
    var endX = Math.floor(x1 / CELL), endZ = Math.floor(z1 / CELL);
    for (var x = Math.floor(x0 / CELL); x <= endX; x++) {
      for (var z = Math.floor(z0 / CELL); z <= endZ; z++) {
        if (visit(x + ',' + z)) return true;
      }
    }
    return false;
  }

  NS.createNavigation = function (walk, zones, colliders) {
    var cells = new Map(), points = [], adjacency = [], evaluateEdge = passable;
    var uniqueZones = new Map();
    zones.forEach(function (zone) {
      if (!uniqueZones.has(zone.id)) uniqueZones.set(zone.id, zone.rects);
    });
    var bounds = [Infinity, Infinity, -Infinity, -Infinity];

    function index(c) {
      bounds[0] = Math.min(bounds[0], c[0]); bounds[1] = Math.min(bounds[1], c[1]);
      bounds[2] = Math.max(bounds[2], c[2]); bounds[3] = Math.max(bounds[3], c[3]);
      visitCells(c[0], c[1], c[2], c[3], function (key) {
        if (!cells.has(key)) cells.set(key, new Set());
        cells.get(key).add(c);
      });
    }
    colliders.forEach(index);

    function addCollider(c) {
      if (colliders.includes(c)) return;
      colliders.push(c);
      index(c);
    }

    function removeCollider(c) {
      var i = colliders.indexOf(c);
      if (i < 0) return;
      colliders.splice(i, 1);
      visitCells(c[0], c[1], c[2], c[3], function (key) {
        var bucket = cells.get(key);
        bucket.delete(c);
        if (!bucket.size) cells.delete(key);
      });
    }

    function blocked(x, z, endX, endZ, radius, skip) {
      if (![x, z, endX, endZ, radius].every(Number.isFinite) || radius < 0) return true;
      var minX = Math.min(x, endX) - radius, minZ = Math.min(z, endZ) - radius;
      var maxX = Math.max(x, endX) + radius, maxZ = Math.max(z, endZ) + radius;
      var seen = new Set();
      return visitCells(Math.max(bounds[0], minX), Math.max(bounds[1], minZ),
        Math.min(bounds[2], maxX), Math.min(bounds[3], maxZ), function (key) {
          var bucket = cells.get(key);
          if (!bucket) return false;
          for (var c of bucket) {
            if (seen.has(c)) continue;
            seen.add(c);
            if ((!skip || !skip(c)) && intersects(c, x, z, endX, endZ, radius)) return true;
          }
          return false;
        });
    }

    function distance(a, b) {
      return Math.hypot(points[a][0] - points[b][0], points[a][1] - points[b][1]);
    }

    function findPath(from, to, opts) {
      if (!points[from] || !points[to] || !Array.isArray(adjacency[from]) || from === to) return [];
      opts = opts || {};
      var open = new Set([from]), previous = new Map(), cost = new Map([[from, 0]]);
      while (open.size) {
        var best = Infinity, node = -1;
        for (var candidate of open) {
          var priority = cost.get(candidate) + distance(candidate, to);
          if (priority < best) { best = priority; node = candidate; }
        }
        if (node === -1) return [];
        if (node === to) {
          var path = [];
          for (var step = to; step !== from; step = previous.get(step)) path.push(step);
          return path.reverse();
        }
        open.delete(node);
        var neighbors = adjacency[node];
        if (!Array.isArray(neighbors)) continue;
        neighbors.forEach(function (next) {
          if (!points[next]) return;
          var length = cost.get(node) + distance(node, next);
          if ((cost.has(next) && cost.get(next) <= length) || !evaluateEdge(points[node], points[next], opts)) return;
          cost.set(next, length); previous.set(next, node); open.add(next);
        });
      }
      return [];
    }

    function isInZone(x, z, id) {
      var rects = uniqueZones.get(id);
      return !!rects && rects.some(function (rect) { return contains(rect, x, z); });
    }

    function colliderAt(x, z, skip) {
      var bucket = cells.get(Math.floor(x / CELL) + ',' + Math.floor(z / CELL));
      if (!bucket) return null;
      for (var c of bucket) if (contains(c, x, z) && (!skip || !skip(c))) return c;
      return null;
    }

    return {
      addCollider: addCollider, removeCollider: removeCollider,
      isWalkable: function (x, z) { return walk.some(function (rect) { return contains(rect, x, z); }); },
      isInZone: isInZone, blocked: blocked, colliderAt: colliderAt, findPath: findPath,
      zoneCount: function () { return uniqueZones.size; },
      setGraph: function (nodes, edges, canPass) {
        points = Array.isArray(nodes) ? nodes : [];
        adjacency = Array.isArray(edges) ? edges : [];
        evaluateEdge = typeof canPass === 'function' ? canPass : passable;
      }
    };
  };
})();
