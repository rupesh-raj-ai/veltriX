'use strict';
/*
 * VeltriX online rooms server.
 * Zero dependencies: HTTP static host + RFC6455 WebSocket relay.
 */
const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 8080;
const MAX_MEMBERS = 8;
const ROOM_TTL_MS = 3 * 60 * 60 * 1000;
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const CODE_ALPHANUM = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

const rooms = new Map();

function makeCode() {
  for (let attempt = 0; attempt < 500; attempt++) {
    let code = '';
    for (let i = 0; i < 3; i++) code += CODE_LETTERS[crypto.randomInt(CODE_LETTERS.length)];
    for (let i = 0; i < 3; i++) code += CODE_ALPHANUM[crypto.randomInt(CODE_ALPHANUM.length)];
    if (!rooms.has(code)) return code;
  }
  return null;
}

function newPeerId() {
  return 'p' + crypto.randomBytes(6).toString('hex');
}

function validPeerId(value) {
  return typeof value === 'string' && /^p[0-9a-f]{8,20}$/.test(value);
}

function snapshot(room) {
  return {
    roomCode: room.code,
    hostPeerId: room.hostPeerId,
    levelId: room.levelId,
    status: room.status,
    members: room.members.map((m) => ({
      id: m.id,
      peerId: m.peerId,
      name: m.name,
      role: m.role,
      isHost: !!m.isHost,
      isRemote: !!m.conn,
      shirtColor: m.shirtColor,
      frameColor: m.frameColor,
      accentColor: m.accentColor,
      helmetColor: m.helmetColor,
    })),
    updatedAt: Date.now(),
  };
}

function send(conn, obj) {
  try {
    conn.sendText(JSON.stringify(obj));
  } catch (e) {}
}

function broadcast(room, obj, exceptPeerId) {
  const payload = JSON.stringify(obj);
  for (const member of room.members) {
    if (exceptPeerId && member.peerId === exceptPeerId) continue;
    const conn = member.conn;
    if (!conn) continue;
    try {
      conn.sendText(payload);
    } catch (e) {}
  }
}

function pushRoom(room) {
  broadcast(room, { t: 'room', snapshot: snapshot(room) });
}

function leaveRoom(conn, notify) {
  const room = conn.room;
  if (!room) return;
  conn.room = null;
  const member = room.members.find((m) => m.peerId === conn.peerId) || null;
  room.members = room.members.filter((m) => m.peerId !== conn.peerId);
  if (room.members.length === 0) {
    rooms.delete(room.code);
    return;
  }
  if (room.hostPeerId === conn.peerId) {
    const next = room.members.find((m) => m.conn) || room.members[0];
    room.hostPeerId = next.peerId;
    next.isHost = true;
    next.role = 'p1';
    room.status = 'lobby';
    broadcast(room, { t: 'host', hostPeerId: room.hostPeerId });
    pushRoom(room);
    return;
  }
  if (member && notify) {
    broadcast(room, { t: 'left', peerId: conn.peerId, name: member.name });
  }
  pushRoom(room);
}

function handleMessage(conn, msg) {
  if (!msg || typeof msg !== 'object') return;
  conn.alive = true;
  switch (msg.t) {
    case 'create': {
      leaveRoom(conn, true);
      if (validPeerId(msg.peerId)) conn.peerId = msg.peerId;
      const code = makeCode();
      if (!code) {
        send(conn, { t: 'error', requestId: msg.requestId, message: 'Server is busy. Please try again in a moment.' });
        return;
      }
      const name = String(msg.name || 'Host').slice(0, 16) || 'Host';
      const room = {
        code,
        hostPeerId: conn.peerId,
        levelId: Math.max(1, Math.floor(Number(msg.levelId) || 1)),
        status: 'lobby',
        members: [],
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      room.members.push({
        id: 'peer_' + conn.peerId,
        peerId: conn.peerId,
        name,
        role: 'p1',
        isHost: true,
        isRemote: false,
        shirtColor: '#f0297a',
        frameColor: '#14b8c2',
        accentColor: '#facc15',
        helmetColor: '#f7f8fc',
        conn,
      });
      rooms.set(code, room);
      conn.room = room;
      send(conn, { t: 'room', snapshot: snapshot(room), you: conn.peerId, requestId: msg.requestId });
      return;
    }
    case 'join': {
      const code = String(msg.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
      const room = rooms.get(code);
      if (!room) {
        send(conn, { t: 'error', requestId: msg.requestId, message: 'Room ' + code + ' not found. Check the code and try again.' });
        return;
      }
      if (room.members.filter((m) => m.conn).length >= MAX_MEMBERS) {
        send(conn, { t: 'error', requestId: msg.requestId, message: 'That room is full (8 riders max).' });
        return;
      }
      if (room.status === 'racing') {
        send(conn, { t: 'error', requestId: msg.requestId, message: 'That race already started. Ask the host to go back to the lobby.' });
        return;
      }
      leaveRoom(conn, true);
      if (validPeerId(msg.peerId) && !room.members.some((m) => m.peerId === msg.peerId)) {
        conn.peerId = msg.peerId;
      }
      const name = String(msg.name || 'Rider').slice(0, 16) || 'Rider';
      const palette = [
        ['#38bdf8', '#06b6d4'], ['#a3e635', '#10b981'], ['#f59e0b', '#f97316'],
        ['#c084fc', '#8b5cf6'], ['#2dd4bf', '#14b8a6'], ['#fb7185', '#ec4899'],
        ['#facc15', '#eab308'],
      ];
      const pick = palette[room.members.length % palette.length];
      room.members.push({
        id: 'peer_' + conn.peerId,
        peerId: conn.peerId,
        name,
        role: 'friend',
        isHost: false,
        isRemote: true,
        shirtColor: pick[0],
        frameColor: pick[1],
        accentColor: '#ffffff',
        helmetColor: '#ffffff',
        conn,
      });
      room.updatedAt = Date.now();
      conn.room = room;
      send(conn, { t: 'room', snapshot: snapshot(room), you: conn.peerId, requestId: msg.requestId });
      pushRoom(room);
      return;
    }
    case 'lobby': {
      const room = conn.room;
      if (!room || room.hostPeerId !== conn.peerId) return;
      if (Array.isArray(msg.members)) {
        const byPeer = new Map(room.members.map((m) => [m.peerId, m]));
        const merged = [];
        for (const incoming of msg.members) {
          if (!incoming) continue;
          const existing = byPeer.get(incoming.peerId);
          if (existing) {
            existing.name = String(incoming.name || existing.name).slice(0, 16);
            existing.role = existing.conn ? existing.role : incoming.role;
            merged.push(existing);
          } else {
            merged.push({
              id: incoming.id,
              peerId: incoming.peerId,
              name: String(incoming.name || 'Rider').slice(0, 16),
              role: incoming.role,
              isHost: false,
              isRemote: false,
              shirtColor: incoming.shirtColor,
              frameColor: incoming.frameColor,
              accentColor: incoming.accentColor,
              helmetColor: incoming.helmetColor,
              conn: null,
            });
          }
        }
        for (const m of room.members) {
          if (m.conn && !merged.some((x) => x.peerId === m.peerId)) merged.push(m);
        }
        room.members = merged;
      }
      if (Number.isFinite(Number(msg.levelId))) {
        room.levelId = Math.max(1, Math.floor(Number(msg.levelId)));
      }
      room.updatedAt = Date.now();
      pushRoom(room);
      return;
    }
    case 'start': {
      const room = conn.room;
      if (!room || room.hostPeerId !== conn.peerId) return;
      room.status = 'racing';
      if (Number.isFinite(Number(msg.levelId))) {
        room.levelId = Math.max(1, Math.floor(Number(msg.levelId)));
      }
      room.updatedAt = Date.now();
      broadcast(room, { t: 'start', levelId: room.levelId, snapshot: snapshot(room) });
      return;
    }
    case 'lobby_status': {
      const room = conn.room;
      if (!room || room.hostPeerId !== conn.peerId) return;
      room.status = 'lobby';
      pushRoom(room);
      return;
    }
    case 'pos': {
      const room = conn.room;
      if (!room) return;
      broadcast(room, {
        t: 'pos',
        peerId: conn.peerId,
        s: Number(msg.s) || 0,
        lateral: Number(msg.lateral) || 0,
        speed: Number(msg.speed) || 0,
        heading: Number(msg.heading) || 0,
        air: Number(msg.air) || 0,
        crash: typeof msg.crash === 'string' ? msg.crash : 'none',
        fin: !!msg.fin,
        ft: Number(msg.ft) || 0,
        st: Number(msg.st) || 0,
      }, conn.peerId);
      return;
    }
    case 'leave': {
      leaveRoom(conn, true);
      send(conn, { t: 'left_room' });
      return;
    }
    case 'ping': {
      send(conn, { t: 'pong', ts: msg.ts });
      return;
    }
    default:
      return;
  }
}

function acceptKey(key) {
  return crypto.createHash('sha1').update(key + WS_GUID).digest('base64');
}

function encodeFrame(opcode, payloadBuffer) {
  const len = payloadBuffer.length;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  header[0] = 0x80 | opcode;
  return Buffer.concat([header, payloadBuffer]);
}

function readFrame(buf) {
  if (buf.length < 2) return null;
  const first = buf[0];
  const second = buf[1];
  const opcode = first & 0x0f;
  const masked = (second & 0x80) !== 0;
  let len = second & 0x7f;
  let offset = 2;
  if (len === 126) {
    if (buf.length < 4) return null;
    len = buf.readUInt16BE(2);
    offset = 4;
  } else if (len === 127) {
    if (buf.length < 10) return null;
    const big = buf.readBigUInt64BE(2);
    if (big > BigInt(2 * 1024 * 1024)) return { opcode: 0x8, payload: Buffer.alloc(0), consumed: buf.length };
    len = Number(big);
    offset = 10;
  }
  let maskKey = null;
  if (masked) {
    if (buf.length < offset + 4) return null;
    maskKey = buf.subarray(offset, offset + 4);
    offset += 4;
  }
  if (buf.length < offset + len) return null;
  const payload = Buffer.from(buf.subarray(offset, offset + len));
  if (maskKey) {
    for (let i = 0; i < payload.length; i++) payload[i] ^= maskKey[i % 4];
  }
  return { opcode, payload, consumed: offset + len };
}

function handleUpgrade(req, socket) {
  const key = req.headers['sec-websocket-key'];
  if (!key) {
    socket.destroy();
    return;
  }
  socket.write([
    'HTTP/1.1 101 Switching Protocols',
    'Upgrade: websocket',
    'Connection: Upgrade',
    'Sec-WebSocket-Accept: ' + acceptKey(key),
    '\r\n',
  ].join('\r\n'));

  const conn = {
    peerId: newPeerId(),
    room: null,
    alive: true,
    closed: false,
    buffer: Buffer.alloc(0),
    sendText(text) {
      if (conn.closed) return;
      socket.write(encodeFrame(0x1, Buffer.from(text, 'utf8')));
    },
    close() {
      if (conn.closed) return;
      conn.closed = true;
      try { socket.write(encodeFrame(0x8, Buffer.alloc(0))); } catch (e) {}
      try { socket.end(); } catch (e) {}
    },
  };

  socket.on('data', (chunk) => {
    conn.buffer = Buffer.concat([conn.buffer, chunk]);
    for (;;) {
      const frame = readFrame(conn.buffer);
      if (!frame) break;
      conn.buffer = conn.buffer.subarray(frame.consumed);
      if (frame.opcode === 0x8) {
        leaveRoom(conn, true);
        conn.close();
        return;
      }
      if (frame.opcode === 0x9) {
        socket.write(encodeFrame(0xa, frame.payload));
        continue;
      }
      if (frame.opcode === 0xa) {
        conn.alive = true;
        continue;
      }
      if (frame.opcode === 0x1) {
        let parsed = null;
        try { parsed = JSON.parse(frame.payload.toString('utf8')); } catch (e) { parsed = null; }
        if (parsed) handleMessage(conn, parsed);
      }
    }
  });

  socket.on('error', () => {
    conn.closed = true;
    leaveRoom(conn, true);
  });
  socket.on('close', () => {
    conn.closed = true;
    leaveRoom(conn, true);
  });
}

const PUBLIC_DIR = path.join(__dirname, 'public');
// The browser build ships inside the repo as the Android app's web assets, so the
// same files that go in the APK are also playable at /play on this same origin.
const GAME_DIR = path.join(__dirname, '..', 'android', 'app', 'src', 'main', 'assets', 'www');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.apk': 'application/vnd.android.package-archive',
  '.png': 'image/png',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.ttf': 'font/ttf',
  '.glb': 'model/gltf-binary',
};

const server = http.createServer((req, res) => {
  const url = (req.url || '/').split('?')[0];
  if (url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, rooms: rooms.size, uptime: Math.round(process.uptime()) }));
    return;
  }
  if (url === '/api/rooms') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ rooms: rooms.size, codes: [...rooms.keys()] }));
    return;
  }
  if (url === '/play') {
    // Relative asset paths in the game need the trailing slash.
    res.writeHead(301, { Location: '/play/' });
    res.end();
    return;
  }
  const isGame = url.startsWith('/play/');
  const baseDir = isGame ? GAME_DIR : PUBLIC_DIR;
  let rel;
  if (isGame) {
    rel = url === '/play/' ? 'index.html' : path.normalize(url.slice('/play/'.length));
  } else {
    rel = url === '/' ? 'index.html' : path.normalize(url).replace(/^([/\\])+/, '');
  }
  const filePath = path.join(baseDir, rel);
  if (!filePath.startsWith(baseDir)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const headers = {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Content-Length': stat.size,
      'Cache-Control': ext === '.apk' ? 'public, max-age=300' : isGame ? 'public, max-age=60' : 'no-cache',
    };
    if (ext === '.apk') headers['Content-Disposition'] = 'attachment; filename="VeltriX.apk"';
    res.writeHead(200, headers);
    fs.createReadStream(filePath).pipe(res);
  });
});

server.on('upgrade', (req, socket) => {
  if ((req.headers.upgrade || '').toLowerCase() !== 'websocket') {
    socket.destroy();
    return;
  }
  handleUpgrade(req, socket);
});

setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms) {
    if (now - room.updatedAt > ROOM_TTL_MS) {
      broadcast(room, { t: 'closed', reason: 'Room expired.' });
      rooms.delete(code);
      continue;
    }
    for (const m of room.members) {
      const conn = m.conn;
      if (!conn) continue;
      if (!conn.alive) {
        conn.close();
        continue;
      }
      conn.alive = false;
      try { conn.sendText(JSON.stringify({ t: 'hb' })); } catch (e) {}
    }
  }
}, 25000).unref();

server.listen(PORT, () => {
  console.log('VeltriX rooms server listening on ' + PORT);
});
