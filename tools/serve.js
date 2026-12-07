'use strict';
var http = require('http');
var fs = require('fs');
var os = require('os');
var path = require('path');
var crypto = require('crypto');

var ROOT = path.resolve(__dirname, '..');
var PORT = Number(process.argv[2]) || 8000;
var MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js':   'application/javascript; charset=utf-8',
  '.css':  'text/css; charset=utf-8',
  '.jpg':  'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png':  'image/png',
  '.webp': 'image/webp',
  '.svg':  'image/svg+xml',
  '.mp3':  'audio/mpeg',
  '.ogg':  'audio/ogg',
  '.wav':  'audio/wav',
  '.json': 'application/json; charset=utf-8'
};

var hosting = false;
var rooms = new Map();
var seq = 0;

function detectLanIPs() {
  var ifs = os.networkInterfaces(), ips = [];
  Object.keys(ifs).forEach(function (k) {
    (ifs[k] || []).forEach(function (a) {
      if (a && a.family === 'IPv4' && !a.internal && a.address.indexOf('169.254.') !== 0) {
        if (ips.indexOf(a.address) < 0) ips.push(a.address);
      }
    });
  });
  function prio(ip) {
    if (ip.indexOf('26.') === 0) return 0;      // Radmin VPN 优先
    if (ip.indexOf('192.168.') === 0) return 1;
    if (ip.indexOf('10.') === 0) return 2;
    return 3;
  }
  ips.sort(function (a, b) {
    var d = prio(a) - prio(b);
    return d !== 0 ? d : a.localeCompare(b);
  });
  return { ips: ips, preferred: ips[0] || '127.0.0.1' };
}

function writeJSON(res, code, obj) {
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': 'no-store'
  });
  res.end(JSON.stringify(obj));
}

function sendWS(socket, str) {
  if (!socket || socket.destroyed) return;
  var payload = Buffer.from(str, 'utf8');
  var len = payload.length, hdr;
  if (len < 126) {
    hdr = Buffer.from([0x81, len]);
  } else if (len < 65536) {
    hdr = Buffer.alloc(4);
    hdr[0] = 0x81; hdr[1] = 126; hdr.writeUInt16BE(len, 2);
  } else {
    hdr = Buffer.alloc(10);
    hdr[0] = 0x81; hdr[1] = 127; hdr.writeBigUInt64BE(BigInt(len), 2);
  }
  try { socket.write(Buffer.concat([hdr, payload])); } catch (e) {}
}

function sendControl(socket, op, buf) {
  if (!socket || socket.destroyed) return;
  var b = buf ? buf.slice(0, 125) : Buffer.alloc(0);
  var hdr = Buffer.from([0x80 | (op & 0x0f), b.length]);
  try { socket.write(Buffer.concat([hdr, b])); } catch (e) {}
}

var server = http.createServer(function (req, res) {
  var u = new URL(req.url || '/', 'http://127.0.0.1');
  var reqPath = decodeURIComponent(u.pathname);

  if (reqPath === '/api/netinfo') {
    var net = detectLanIPs();
    return writeJSON(res, 200, { ok: true, ips: net.ips, preferred: net.preferred, port: PORT, hosting: hosting, addr: net.preferred + ':' + PORT });
  }
  if (reqPath === '/api/room/open') {
    hosting = true;
    var netOpen = detectLanIPs();
    return writeJSON(res, 200, { ok: true, ips: netOpen.ips, preferred: netOpen.preferred, port: PORT, hosting: true, addr: netOpen.preferred + ':' + PORT });
  }
  if (reqPath === '/api/room/close') {
    hosting = false;
    return writeJSON(res, 200, { ok: true, hosting: false });
  }

  if (reqPath === '/favicon.ico') { res.writeHead(204); res.end(); return; }
  if (reqPath === '/') reqPath = '/index.html';
  var full = path.normalize(path.join(ROOT, reqPath));
  if (full.indexOf(ROOT) !== 0) { res.writeHead(403); res.end('Forbidden'); return; }
  fs.readFile(full, function (err, data) {
    if (err) { res.writeHead(404); res.end('Not Found'); return; }
    var ext = path.extname(full).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(data);
  });
});

server.on('upgrade', function (req, socket) {
  var u = new URL(req.url || '/', 'http://127.0.0.1');
  if (u.pathname !== '/ws') { socket.destroy(); return; }
  var key = req.headers['sec-websocket-key'];
  if (!key) { socket.destroy(); return; }
  var accept = crypto.createHash('sha1').update(String(key).trim() + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\n' +
    'Upgrade: websocket\r\n' +
    'Connection: Upgrade\r\n' +
    'Sec-WebSocket-Accept: ' + accept + '\r\n\r\n'
  );

  var room = u.searchParams.get('room') || '67';
  var name = u.searchParams.get('name') || 'MJ';
  var skin = u.searchParams.get('skin') || 'classic';
  var role = u.searchParams.get('role') || 'client';
  var id = 'p' + (++seq);

  if (!rooms.has(room)) rooms.set(room, new Map());
  var rm = rooms.get(room);
  var existing = [];
  var hostId = '';
  rm.forEach(function (p) {
    if (p.role === 'host') hostId = p.id;
    existing.push({ id: p.id, name: p.name, skin: p.skin, role: p.role });
  });
  if (role === 'host') hostId = id;

  var client = { id: id, room: room, name: name, skin: skin, role: role, socket: socket };
  rm.set(id, client);

  sendWS(socket, JSON.stringify({ t: 'welcome', id: id, room: room, hostId: hostId, peers: existing }));
  var joinMsg = JSON.stringify({ t: 'peer_join', peer: { id: id, name: name, skin: skin, role: role } });
  rm.forEach(function (p) { if (p.id !== id) sendWS(p.socket, joinMsg); });

  var buf = Buffer.alloc(0);
  var frag = [];
  socket.on('data', function (chunk) {
    buf = Buffer.concat([buf, chunk]);
    while (buf.length >= 2) {
      var b0 = buf[0], b1 = buf[1];
      var fin = (b0 & 0x80) !== 0, op = b0 & 0x0f;
      var masked = (b1 & 0x80) !== 0;
      var len = b1 & 0x7f, off = 2;
      if (len === 126) {
        if (buf.length < 4) return;
        len = buf.readUInt16BE(2); off = 4;
      } else if (len === 127) {
        if (buf.length < 10) return;
        len = Number(buf.readBigUInt64BE(2)); off = 10;
      }
      var maskLen = masked ? 4 : 0;
      if (buf.length < off + maskLen + len) return;
      var payload = buf.slice(off + maskLen, off + maskLen + len);
      if (masked) {
        var mask = buf.slice(off, off + 4);
        var unmasked = Buffer.allocUnsafe(len);
        for (var i = 0; i < len; i++) unmasked[i] = payload[i] ^ mask[i & 3];
        payload = unmasked;
      }
      buf = buf.slice(off + maskLen + len);

      if (op === 0x8) { sendControl(socket, 0x8); socket.end(); return; }
      if (op === 0x9) { sendControl(socket, 0xA, payload); continue; }
      if (op === 0xA) continue;

      if (op === 0x1 || op === 0x0) frag.push(payload);
      if (fin && frag.length) {
        var raw = Buffer.concat(frag).toString('utf8');
        frag = [];
        try {
          var msg = JSON.parse(raw);
          msg.from = id;
          var out = JSON.stringify(msg);
          if (msg.to && rm.has(msg.to)) sendWS(rm.get(msg.to).socket, out);
          else rm.forEach(function (p) { if (p.id !== id) sendWS(p.socket, out); });
        } catch (e) {}
      }
    }
  });

  function cleanup() {
    if (!rm.has(id)) return;
    rm.delete(id);
    if (rm.size === 0) rooms.delete(room);
    var leaveMsg = JSON.stringify({ t: 'peer_leave', id: id });
    rm.forEach(function (p) { sendWS(p.socket, leaveMsg); });
  }
  socket.on('close', cleanup);
  socket.on('error', cleanup);
});

server.listen(PORT, '0.0.0.0', function () {
  var net = detectLanIPs();
  console.log('夜班 · 67超市 已启动：http://localhost:' + PORT + '/');
  if (net.ips.length) console.log('局域网 / Radmin 联机地址：' + net.preferred + ':' + PORT);
  console.log('游玩期间请不要关闭这个黑窗口，关掉窗口即可退出服务。');
});
