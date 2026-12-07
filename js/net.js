/* 夜班 · 67超市：局域网 / Radmin VPN 联机同步与 3D 蜘蛛侠队友系统 */
(function () {
  'use strict';
  var NS = (window.NS = window.NS || {});
  var host = null;

  var st = {
    active: false,
    connected: false,
    isHost: false,
    id: '',
    hostId: '',
    room: '67',
    name: 'MJ',
    skin: 'classic',
    ffMilk: true,
    lanAddr: '',
    ws: null,
    syncAccum: 0,
    downed: false,
    downedLeft: 0,
    downedBy: '',
    peers: {}          // id -> { id, name, skin, role, x, z, yaw, tx, tz, tyaw, crouch, downed, rescueLeft, hasGun, weapon, ride, model, label, bubble, bubbleUntil, shootUntil }
  };

  function $(id) { return document.getElementById(id); }

  function makeCanvasSprite(text, bg, fg, fontPx) {
    if (!host || !host.THREE) return null;
    var THREE = host.THREE;
    var c = document.createElement('canvas');
    c.width = 512; c.height = 112;
    var g = c.getContext('2d');
    g.clearRect(0, 0, c.width, c.height);
    g.font = 'bold ' + (fontPx || 36) + 'px "Microsoft YaHei", sans-serif';
    var tw = Math.min(460, Math.ceil(g.measureText(text).width) + 38);
    var x0 = (512 - tw) / 2;
    g.fillStyle = bg || 'rgba(18, 22, 30, 0.78)';
    g.strokeStyle = 'rgba(255,255,255,0.28)';
    g.lineWidth = 3;
    g.beginPath();
    if (g.roundRect) g.roundRect(x0, 14, tw, 78, 16);
    else g.rect(x0, 14, tw, 78);
    g.fill(); g.stroke();
    g.fillStyle = fg || '#ffffff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 256, 54, 444);
    var tex = new THREE.CanvasTexture(c);
    var mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    var sp = new THREE.Sprite(mat);
    sp.scale.set(1.75, 0.38, 1);
    return { sprite: sp, tex: tex, canvas: c, ctx: g };
  }

  function updateSpriteText(entry, text, bg, fg, fontPx) {
    if (!entry || !entry.ctx) return;
    var g = entry.ctx;
    g.clearRect(0, 0, 512, 112);
    g.font = 'bold ' + (fontPx || 34) + 'px "Microsoft YaHei", sans-serif';
    var tw = Math.min(480, Math.ceil(g.measureText(text).width) + 40);
    var x0 = (512 - tw) / 2;
    g.fillStyle = bg || 'rgba(255,255,255,0.92)';
    g.strokeStyle = 'rgba(20,20,20,0.45)';
    g.lineWidth = 4;
    g.beginPath();
    if (g.roundRect) g.roundRect(x0, 12, tw, 82, 18);
    else g.rect(x0, 12, tw, 82);
    g.fill(); g.stroke();
    g.fillStyle = fg || '#111111';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 256, 54, 460);
    entry.tex.needsUpdate = true;
  }

  function ensurePeerVisual(p) {
    if (!host || !host.scene || p.model || !NS.npcModels || !NS.npcModels.player) return;
    p.model = NS.npcModels.player(p.skin || 'classic');
    p.model.group.position.set(p.x || 0, 0, p.z || 4.8);
    p.model.group.rotation.y = p.yaw || 0;
    p.label = makeCanvasSprite((p.name || 'MJ') + (p.role === 'host' ? ' [房主]' : ''), 'rgba(18,22,30,0.8)', '#ffdf7a', 32);
    if (p.label) {
      p.label.sprite.position.set(0, 2.02, 0);
      p.model.group.add(p.label.sprite);
    }
    p.bubble = makeCanvasSprite('67牛逼!', 'rgba(255,248,230,0.94)', '#151515', 30);
    if (p.bubble) {
      p.bubble.sprite.position.set(0, 2.42, 0);
      p.bubble.sprite.visible = false;
      p.model.group.add(p.bubble.sprite);
    }
    host.scene.add(p.model.group);
  }

  function removePeerVisual(p) {
    if (p && p.model && host && host.scene) {
      host.scene.remove(p.model.group);
      p.model = null;
    }
  }

  function addOrUpdatePeer(info) {
    if (!info || !info.id || info.id === st.id) return null;
    var p = st.peers[info.id];
    if (!p) {
      p = {
        id: info.id, name: info.name || 'MJ', skin: info.skin || 'classic', role: info.role || 'client',
        x: info.x !== undefined ? info.x : -0.6, z: info.z !== undefined ? info.z : 4.6, yaw: info.yaw || 0,
        tx: info.x !== undefined ? info.x : -0.6, tz: info.z !== undefined ? info.z : 4.6, tyaw: info.yaw || 0,
        crouch: false, downed: false, rescueLeft: 0, hasGun: false, weapon: 'm870', ride: false,
        shootUntil: 0, bubbleUntil: 0, model: null
      };
      st.peers[info.id] = p;
      ensurePeerVisual(p);
    } else {
      if (info.name) p.name = info.name;
      if (info.skin) p.skin = info.skin;
      if (info.role) p.role = info.role;
    }
    renderLobbyPeers();
    return p;
  }

  function removePeer(id) {
    var p = st.peers[id];
    if (!p) return;
    removePeerVisual(p);
    delete st.peers[id];
    renderLobbyPeers();
  }

  function showBubble(id, text) {
    var p = st.peers[id];
    if (!p || !p.bubble) return;
    updateSpriteText(p.bubble, text, 'rgba(255,248,224,0.95)', '#111111', 30);
    p.bubble.sprite.visible = true;
    p.bubbleUntil = performance.now() + 3400;
  }

  /* ================= 局域网检测与房间 API ================= */
  function refreshNetInfo() {
    return fetch('/api/netinfo')
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (d && d.addr) st.lanAddr = d.addr;
        var ipEl = $('lan-ip');
        if (ipEl) {
          ipEl.textContent = d.addr || (location.host || '127.0.0.1:8000');
          if (d.ips && d.ips.length > 1) ipEl.title = '可用地址: ' + d.ips.join(', ');
        }
        return d;
      })
      .catch(function () { return null; });
  }

  function buildWsUrl(baseHost, role) {
    var proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    var h = (baseHost || location.host).replace(/^https?:\/\//i, '').replace(/^wss?:\/\//i, '').replace(/\/.*$/, '');
    var q = '?room=' + encodeURIComponent(st.room) +
      '&role=' + encodeURIComponent(role) +
      '&name=' + encodeURIComponent(st.name || 'MJ') +
      '&skin=' + encodeURIComponent(st.skin || 'classic');
    return proto + '//' + h + '/ws' + q;
  }

  function connectWS(url, isHost) {
    closeWS();
    st.isHost = !!isHost;
    st.active = true;
    try {
      var ws = new WebSocket(url);
      st.ws = ws;
      setLobbyStatus(isHost ? '正在打开联机房间...' : '正在连接房主 ' + url + ' ...');

      ws.onopen = function () {
        st.connected = true;
        setLobbyStatus(isHost ? ('房间已开启！分享地址给 Radmin 好友：' + (st.lanAddr || location.host)) : '已连接房主！等待房主发车...');
        renderLobbyPeers();
      };

      ws.onmessage = function (ev) {
        var msg;
        try { msg = JSON.parse(ev.data); } catch (e) { return; }
        handlePacket(msg);
      };

      ws.onclose = function () {
        st.connected = false;
        setLobbyStatus('联机已断开');
        renderLobbyPeers();
      };

      ws.onerror = function () {
        setLobbyStatus('连接失败，请确认 Radmin VPN / IP端口是否正确');
      };
    } catch (e) {
      setLobbyStatus('WebSocket 初始化失败: ' + e.message);
    }
  }

  function closeWS() {
    if (st.ws) {
      try { st.ws.close(); } catch (e) {}
      st.ws = null;
    }
    st.connected = false;
  }

  function sendPacket(obj) {
    if (!st.ws || st.ws.readyState !== 1) return;
    try { st.ws.send(JSON.stringify(obj)); } catch (e) {}
  }

  function createRoom() {
    readLobbyInputs();
    return fetch('/api/room/open', { method: 'POST' })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (d && d.addr) st.lanAddr = d.addr;
        var ipEl = $('lan-ip'); if (ipEl && st.lanAddr) ipEl.textContent = st.lanAddr;
        connectWS(buildWsUrl(location.host, 'host'), true);
        return d;
      })
      .catch(function () {
        connectWS(buildWsUrl(location.host, 'host'), true);
      });
  }

  function joinRoom(addrInput) {
    readLobbyInputs();
    var target = (addrInput || ($('lan-join-ip') ? $('lan-join-ip').value : '') || location.host).trim();
    if (!target) target = location.host;
    if (target.indexOf(':') < 0 && location.port) target += ':' + location.port;
    connectWS(buildWsUrl(target, 'client'), false);
  }

  function leaveRoom() {
    closeWS();
    if (st.isHost) fetch('/api/room/close', { method: 'POST' }).catch(function () {});
    st.active = false;
    st.isHost = false;
    Object.keys(st.peers).forEach(removePeer);
    setLobbyStatus('单人模式（未开启联机）');
    renderLobbyPeers();
  }

  /* ================= 数据包处理 ================= */
  function handlePacket(m) {
    if (!m || !m.t) return;
    if (m.t === 'welcome') {
      st.id = m.id;
      st.hostId = m.hostId || '';
      (m.peers || []).forEach(addOrUpdatePeer);
      renderLobbyPeers();
      return;
    }
    if (m.t === 'peer_join') {
      addOrUpdatePeer(m.peer);
      if (host && host.toast) host.toast((m.peer.name || 'MJ') + ' 加入了夜班！');
      return;
    }
    if (m.t === 'peer_leave') {
      var left = st.peers[m.id];
      if (left && host && host.toast) host.toast(left.name + ' 退出了游戏');
      removePeer(m.id);
      return;
    }
    if (m.t === 'start_match') {
      st.ffMilk = m.ffMilk !== false;
      var ffChk = $('opt-ff-milk'); if (ffChk) ffChk.checked = st.ffMilk;
      if (host && host.startFromNet) host.startFromNet(m.mode || 'story');
      return;
    }
    if (m.t === 'cstate' && m.from) {
      var p = st.peers[m.from];
      if (!p) p = addOrUpdatePeer({ id: m.from, name: m.name || 'MJ', skin: m.skin || 'classic', role: 'client' });
      if (p) {
        p.tx = m.x; p.tz = m.z; p.tyaw = m.yaw;
        p.crouch = !!m.crouch;
        if (!p.downedLockUntil || performance.now() > p.downedLockUntil) { p.downed = !!m.downed; p.rescueLeft = m.rescueLeft || 0; }
        p.hasGun = !!m.hasGun; p.weapon = m.weapon || 'shotgun'; p.ride = !!m.ride;
      }
      return;
    }
    if (m.t === 'state' && !st.isHost) {
      if (m.players) {
        Object.keys(m.players).forEach(function (pid) {
          if (pid === st.id) return;
          var d = m.players[pid];
          var p = st.peers[pid] || addOrUpdatePeer({ id: pid, name: d.name, skin: d.skin, role: d.role });
          if (p) {
            p.tx = d.x; p.tz = d.z; p.tyaw = d.yaw;
            p.crouch = !!d.crouch; p.downed = !!d.downed; p.rescueLeft = d.rescueLeft || 0;
            p.hasGun = !!d.hasGun; p.weapon = d.weapon || 'm870'; p.ride = !!d.ride;
          }
        });
      }
      if (m.npcs && NS.npc && NS.npc.get) {
        m.npcs.forEach(function (ns) {
          var a = NS.npc.get(ns.id);
          if (!a && NS.npc.spawn) a = NS.npc.spawn(ns.id, { x: ns.x, z: ns.z, yaw: ns.yaw });
          if (a) {
            a.active = ns.active; a.visible = ns.visible;
            a.x = ns.x; a.z = ns.z; a.yaw = ns.yaw;
            a.pose = ns.pose || 'idle'; a.slime = ns.slime || 0;
          }
        });
      }
      if (m.modes && NS.modes && NS.modes.applySnapshot) {
        NS.modes.applySnapshot(m.modes);
      }
      if (m.door && host && host.W && host.W.frontDoor) {
        host.W.frontDoor.open = !!m.door.open;
        host.W.frontDoor.locked = !!m.door.locked;
      }
      return;
    }
    if (m.t === 'fire') {
      var shooter = st.peers[m.from];
      if (shooter) shooter.shootUntil = performance.now() + 260;
      if (NS.weapons && NS.weapons.playRemoteFire) NS.weapons.playRemoteFire(m.weapon, m.ox, m.oz, m.rays);
      return;
    }
    if (m.t === 'meme') {
      var who = st.peers[m.from];
      if (m.text) showBubble(m.from, m.text);
      if (host && host.toast) host.toast((who ? who.name : '队友') + ': ' + (m.text || ''));
      if (m.lineId && NS.voice) NS.voice.say(m.lineId, { prio: 2 });
      return;
    }
    if (m.t === 'milkface' && m.targetId === st.id) {
      if (NS.weapons && NS.weapons.triggerMilkFace) NS.weapons.triggerMilkFace(2.6);
      if (NS.voice) NS.voice.say('mj_milkface', { prio: 3, force: true });
      if (host && host.toast) host.toast('队友给你糊了一脸过期牛奶！');
      return;
    }
    if (m.t === 'downed' && m.from) {
      var dp = st.peers[m.from];
      if (dp) {
        dp.downed = !!m.downed;
        dp.downedLockUntil = performance.now() + 1200;
        dp.rescueLeft = m.downed ? 20.0 : 0;
        if (m.x !== undefined) { dp.x = dp.tx = m.x; dp.z = dp.tz = m.z; }
        syncRescueHud();
      }
      return;
    }
    if (m.t === 'revive') {
      if (m.targetId === st.id && st.downed) {
        reviveLocal();
      } else if (st.peers[m.targetId]) {
        st.peers[m.targetId].downed = false;
        st.peers[m.targetId].rescueLeft = 0;
      }
      return;
    }
    if (m.t === 'interact' && st.isHost && NS.modes) {
      if (m.kind === 'cage') NS.modes.openCage();
      else if (m.kind === 'gun') NS.modes.pickupGun();
      else if (m.kind === 'door') NS.modes.kickDoor();
      else if (m.kind === 'scooter') NS.modes.mountScooter();
      return;
    }
    if (m.t === 'all_downed' && host && host.failNow) {
      host.failNow(m.by || 'clown');
    }
  }

  /* ================= 倒地 20s 救援与全灭判定 ================= */
  function triggerLocalDowned(by) {
    if (st.downed) return;
    st.downed = true;
    st.downedLeft = 20.0;
    st.downedBy = by || 'clown';
    if (NS.modes && NS.modes.state) NS.modes.state().stats.downedCount++;
    if (NS.voice) NS.voice.say('mj_rescue_call', { prio: 4, force: true });
    sendPacket({ t: 'downed', downed: true, by: st.downedBy, x: host ? host.P.x : 0, z: host ? host.P.z : 0 });
    sendPacket({ t: 'meme', lineId: 'mj_rescue_call', text: '我倒了！20秒内按E拉我一把！' });
    syncRescueHud();
  }

  function reviveLocal() {
    st.downed = false;
    st.downedLeft = 0;
    sendPacket({ t: 'downed', downed: false, x: host ? host.P.x : 0, z: host ? host.P.z : 0 });
    if (NS.voice) NS.voice.say('mj_rescue_ok', { prio: 3, force: true });
    if (host && host.toast) host.toast('被蜘蛛侠队友拉起来了！');
    syncRescueHud();
  }

  function rescueNearest() {
    if (!host || st.downed) return false;
    var best = null, bd = 2.6;
    Object.keys(st.peers).forEach(function (id) {
      var p = st.peers[id];
      if (!p.downed) return;
      var d = Math.hypot(p.x - host.P.x, p.z - host.P.z);
      if (d < bd) { bd = d; best = p; }
    });
    if (!best) return false;
    best.downed = false;
    sendPacket({ t: 'revive', targetId: best.id });
    if (NS.modes && NS.modes.onRescueDone) NS.modes.onRescueDone();
    if (host.toast) host.toast('你成功拉起了 ' + best.name + '！');
    return true;
  }

  function nearestDownedPeer() {
    if (!host || st.downed) return null;
    var best = null, bd = 2.6;
    Object.keys(st.peers).forEach(function (id) {
      var p = st.peers[id];
      if (!p.downed) return;
      var d = Math.hypot(p.x - host.P.x, p.z - host.P.z);
      if (d < bd) { bd = d; best = p; }
    });
    return best;
  }

  function syncRescueHud() {
    var rh = $('rescue-hud');
    if (!rh) return;
    var show = st.downed;
    var txt = '';
    if (st.downed) {
      txt = '你已被击倒！等待队友救援：' + Math.max(0, Math.ceil(st.downedLeft)) + 's';
    } else {
      var downPeers = Object.keys(st.peers).filter(function (id) { return st.peers[id].downed; });
      if (downPeers.length) {
        show = true;
        var p = st.peers[downPeers[0]];
        txt = '队友 ' + p.name + ' 倒地求救 (' + Math.max(0, Math.ceil(p.rescueLeft)) + 's)！靠近按 E 拉起！';
      }
    }
    rh.classList.toggle('show', show);
    var rt = $('rescue-txt');
    if (rt) rt.textContent = txt;
  }

  /* ================= 友军牛奶糊脸检测 ================= */
  function checkMilkHit(x, z) {
    if (!st.active || !st.ffMilk) return null;
    var ids = Object.keys(st.peers);
    for (var i = 0; i < ids.length; i++) {
      var p = st.peers[ids[i]];
      if (p.downed) continue;
      if (Math.hypot(p.x - x, p.z - z) < 0.55) {
        sendPacket({ t: 'milkface', targetId: p.id });
        if (NS.modes && NS.modes.onMilkFaceHit) NS.modes.onMilkFaceHit();
        return { type: 'teammate', id: p.id };
      }
    }
    return null;
  }

  /* ================= 每帧更新与 20Hz 状态同步 ================= */
  function update(dt) {
    if (!host) return;
    if (st.downed) {
      st.downedLeft -= dt;
      if (st.downedLeft <= 0 && (!st.active || st.isHost || Object.keys(st.peers).length === 0)) {
        // 检查是否还有活着的队友
        var anyAlive = Object.keys(st.peers).some(function (id) { return !st.peers[id].downed; });
        if (!anyAlive && host.failNow) {
          sendPacket({ t: 'all_downed', by: st.downedBy });
          host.failNow(st.downedBy);
          return;
        }
      }
      syncRescueHud();
    } else if (st.active) {
      syncRescueHud();
    }

    var nowMs = performance.now();
    var mState = NS.modes && NS.modes.state ? NS.modes.state() : null;
    var W = host.W;

    Object.keys(st.peers).forEach(function (id) {
      var p = st.peers[id];
      ensurePeerVisual(p);
      if (!p.model) return;

      // 如果正在电驴撤离：队友自动坐进小电驴后面挂载的购物车朝后喷奶！
      if (mState && mState.scooterOn && W && W.scooter) {
        var idx = Object.keys(st.peers).indexOf(id);
        var scG = W.scooter.group;
        var sy = scG.rotation.y;
        // 车体本地 +X 为车头、-X 为车尾挂车方向（-1.55m）
        var rearLocalX = -1.55 - Math.floor(idx / 2) * 0.35;
        var sideLocalZ = (idx === 0 ? 0 : (idx % 2 === 1 ? -0.18 : 0.18));
        p.x = scG.position.x + Math.cos(sy) * rearLocalX + Math.sin(sy) * sideLocalZ;
        p.z = scG.position.z - Math.sin(sy) * rearLocalX + Math.cos(sy) * sideLocalZ;
        p.yaw = Math.PI; // 面向后方追兵架枪掩护！
      } else {
        var k = Math.min(1, dt * 14);
        var prevX = p.x, prevZ = p.z;
        p.x += (p.tx - p.x) * k;
        p.z += (p.tz - p.z) * k;
        var dy = p.tyaw - p.yaw;
        dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        p.yaw += dy * k;
        p.spd = Math.hypot(p.x - prevX, p.z - prevZ) / Math.max(0.008, dt);
      }

      p.model.group.position.set(p.x, 0, p.z);
      p.model.group.rotation.y = p.yaw;
      if (p.model.setWeapon) p.model.setWeapon(!!p.hasGun || (mState && mState.hasGun));

      var pose = 'idle';
      if (p.downed) pose = 'downed';
      else if (mState && mState.scooterOn) pose = 'ride';
      else if (nowMs < p.shootUntil) pose = 'shoot';
      else if (p.spd > 2.8) pose = 'run';
      else if (p.spd > 0.12) pose = 'walk';
      if (p.model.animate) p.model.animate(dt, { pose: pose, speed: p.spd || 0 });

      if (p.bubble && p.bubble.sprite.visible && nowMs > p.bubbleUntil) {
        p.bubble.sprite.visible = false;
      }
    });

    if (!st.active || !st.connected) return;
    st.syncAccum += dt;
    if (st.syncAccum < 0.05) return; // 20Hz
    st.syncAccum = 0;

    var wState = NS.weapons && NS.weapons.state ? NS.weapons.state() : { unlocked: false, cur: 'shotgun' };
    if (st.isHost) {
      var players = {};
      players[st.id || 'host'] = {
        name: st.name, skin: st.skin, role: 'host',
        x: host.P.x, z: host.P.z, yaw: host.P.yaw,
        crouch: !!(host.G && host.G.crouch), downed: st.downed, rescueLeft: st.downedLeft,
        hasGun: !!wState.unlocked, weapon: wState.cur, ride: !!(mState && mState.scooterOn)
      };
      Object.keys(st.peers).forEach(function (pid) {
        var pr = st.peers[pid];
        players[pid] = {
          name: pr.name, skin: pr.skin, role: pr.role,
          x: pr.tx, z: pr.tz, yaw: pr.tyaw,
          crouch: pr.crouch, downed: pr.downed, rescueLeft: pr.rescueLeft,
          hasGun: pr.hasGun, weapon: pr.weapon, ride: pr.ride
        };
      });
      var npcs = (NS.npc && NS.npc.list ? NS.npc.list() : []).map(function (a) {
        return { id: a.id, x: a.x, z: a.z, yaw: a.yaw, pose: a.pose, active: a.active, visible: a.visible, slime: a.slime || 0 };
      });
      sendPacket({
        t: 'state',
        players: players,
        npcs: npcs,
        modes: NS.modes && NS.modes.snapshot ? NS.modes.snapshot() : null,
        door: W && W.frontDoor ? { open: W.frontDoor.open, locked: W.frontDoor.locked } : null
      });
    } else {
      sendPacket({
        t: 'cstate',
        name: st.name, skin: st.skin,
        x: host.P.x, z: host.P.z, yaw: host.P.yaw,
        crouch: !!(host.G && host.G.crouch), downed: st.downed, rescueLeft: st.downedLeft,
        hasGun: !!wState.unlocked, weapon: wState.cur, ride: !!(mState && mState.scooterOn)
      });
    }
  }

  /* ================= 联机大厅 UI 绑定 ================= */
  function readLobbyInputs() {
    var nm = $('lan-name'); if (nm && nm.value.trim()) st.name = nm.value.trim().slice(0, 12);
    var sk = $('lan-skin'); if (sk) st.skin = sk.value || 'classic';
    var ff = $('opt-ff-milk'); if (ff) st.ffMilk = !!ff.checked;
  }
  function setLobbyStatus(txt) {
    var el = $('lan-status');
    if (el) el.textContent = txt;
  }
  function renderLobbyPeers() {
    var box = $('lan-peers');
    if (!box) return;
    var list = [{ id: st.id || 'local', name: st.name + ' (我)', skin: st.skin, role: st.isHost ? 'host' : 'client' }];
    Object.keys(st.peers).forEach(function (id) { list.push(st.peers[id]); });
    box.innerHTML = list.map(function (p) {
      return '<span class="peer-chip">' + (p.role === 'host' ? '👑 ' : '🕷️ ') + p.name + ' [' + p.skin + ']</span>';
    }).join('');
  }

  function bindLobbyUI() {
    var btnCreate = $('btn-lan-create');
    var btnJoin = $('btn-lan-join');
    var btnCopy = $('btn-lan-copy');
    var btnLeave = $('btn-lan-leave');
    if (btnCreate) btnCreate.onclick = createRoom;
    if (btnJoin) btnJoin.onclick = function () { joinRoom(); };
    if (btnLeave) btnLeave.onclick = leaveRoom;
    if (btnCopy) {
      btnCopy.onclick = function () {
        var txt = ($('lan-ip') ? $('lan-ip').textContent : '') || st.lanAddr;
        if (navigator.clipboard && txt) navigator.clipboard.writeText(txt).catch(function () {});
        setLobbyStatus('已复制联机地址：' + txt + '（Radmin VPN 同组网直连）');
      };
    }
    var ff = $('opt-ff-milk');
    if (ff) ff.onchange = function () { st.ffMilk = !!ff.checked; };
    refreshNetInfo();
    renderLobbyPeers();
  }

  NS.net = {
    init: function (h) { host = h; bindLobbyUI(); },
    update: update,
    createRoom: createRoom,
    joinRoom: joinRoom,
    leaveRoom: leaveRoom,
    startMatch: function (gameMode) {
      readLobbyInputs();
      if (st.active && st.connected && st.isHost) {
        sendPacket({ t: 'start_match', mode: gameMode, ffMilk: st.ffMilk });
      }
    },
    sendFire: function (weaponId, ox, oz, rays) {
      if (st.active && st.connected) sendPacket({ t: 'fire', weapon: weaponId, ox: ox, oz: oz, rays: rays });
    },
    sendEvent: function (ev, data) {
      if (!st.active || !st.connected) return;
      if (ev === 'weapon:fire' && data) sendPacket({ t: 'fire', weapon: data.weapon, rays: data.rays });
    },
    sendMeme: function (lineId, text) {
      if (st.active && st.connected) sendPacket({ t: 'meme', lineId: lineId, text: text });
    },
    sendInteract: function (kind) {
      if (st.active && st.connected && !st.isHost) sendPacket({ t: 'interact', kind: kind });
    },
    checkMilkHit: checkMilkHit,
    triggerLocalDowned: triggerLocalDowned,
    reviveLocal: reviveLocal,
    rescueNearest: rescueNearest,
    nearestDownedPeer: nearestDownedPeer,
    playersListForAI: function () {
      if (!host) return [];
      var arr = [{
        id: 'mj', x: host.P.x, z: host.P.z,
        hidden: host.playerHidden ? host.playerHidden() : false,
        crouch: !!(host.G && host.G.crouch),
        flashOn: !!(host.G && host.G.flashOn),
        downed: st.downed
      }];
      Object.keys(st.peers).forEach(function (id) {
        var p = st.peers[id];
        arr.push({ id: id, x: p.x, z: p.z, hidden: false, crouch: p.crouch, flashOn: true, downed: p.downed });
      });
      return arr;
    },
    isActive: function () { return st.active && st.connected; },
    isHost: function () { return !st.active || !st.connected || st.isHost; },
    isDowned: function () { return st.downed; },
    peerCount: function () { return Object.keys(st.peers).length; },
    players: function () {
      var res = [{ id: st.id || 'local', name: st.name, skin: st.skin, downed: st.downed }];
      Object.keys(st.peers).forEach(function (id) { res.push(st.peers[id]); });
      return res;
    },
    localName: function () { return st.name || 'MJ'; },
    ffEnabled: function () { return st.ffMilk; },
    refreshNetInfo: refreshNetInfo,
    reset: function () {
      st.downed = false; st.downedLeft = 0; st.downedBy = '';
      syncRescueHud();
    }
  };
})();
