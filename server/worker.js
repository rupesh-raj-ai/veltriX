// VeltriX online rooms: one Durable Object per room code.
const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const CODE_ALPHANUM = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const MAX_MEMBERS = 8;
const PEER_COLORS = [
  ['#38bdf8', '#06b6d4'], ['#a3e635', '#10b981'], ['#f59e0b', '#f97316'],
  ['#c084fc', '#8b5cf6'], ['#2dd4bf', '#14b8a6'], ['#fb7185', '#ec4899'], ['#facc15', '#eab308'],
];

function snapshot(room) {
  return {
    roomCode: room.code,
    hostPeerId: room.hostPeerId,
    levelId: room.levelId,
    status: room.status,
    members: room.members.map((m) => ({
      id: 'peer_' + m.peerId,
      peerId: m.peerId,
      name: m.name,
      role: m.role,
      isHost: !!m.isHost,
      isRemote: m.remote !== false,
      shirtColor: m.shirtColor,
      frameColor: m.frameColor,
      accentColor: m.accentColor,
      helmetColor: m.helmetColor,
    })),
    updatedAt: Date.now(),
  };
}

export class Room {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.room = null;
  }

  async load() {
    if (!this.room) this.room = (await this.state.storage.get('room')) || null;
    return this.room;
  }

  async save() {
    if (this.room) await this.state.storage.put('room', this.room);
  }

  connectedPeers() {
    const peers = new Set();
    for (const ws of this.state.getWebSockets()) {
      const att = ws.deserializeAttachment && ws.deserializeAttachment();
      if (att && att.peerId) peers.add(att.peerId);
    }
    return peers;
  }

  send(ws, obj) {
    try { ws.send(JSON.stringify(obj)); } catch (e) { /* gone */ }
  }

  broadcast(obj, exceptPeerId) {
    const payload = JSON.stringify(obj);
    for (const ws of this.state.getWebSockets()) {
      const att = ws.deserializeAttachment && ws.deserializeAttachment();
      if (exceptPeerId && att && att.peerId === exceptPeerId) continue;
      try { ws.send(payload); } catch (e) { /* gone */ }
    }
  }

  pushRoom() {
    this.broadcast({ t: 'room', snapshot: snapshot(this.room) });
  }

  async fetch(request) {
    const url = new URL(request.url);
    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    const peerId = url.searchParams.get('peer') || ('p' + crypto.randomUUID().replace(/-/g, '').slice(0, 12));
    server.serializeAttachment({ peerId });
    this.state.acceptWebSocket(server);
    await this.load();
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, message) {
    let msg = null;
    try { msg = JSON.parse(typeof message === 'string' ? message : new TextDecoder().decode(message)); } catch (e) { return; }
    if (!msg || typeof msg !== 'object') return;
    const att = ws.deserializeAttachment() || {};
    const peerId = att.peerId;
    const room = await this.load();
    const code = new URL('https://x' + '/').searchParams; // noop guard
    const requestId = msg.requestId;

    switch (msg.t) {
      case 'create': {
        if (room && room.members.length > 0) {
          this.send(ws, { t: 'error', requestId, message: 'That room code is already in use. Please try again.' });
          return;
        }
        const name = String(msg.name || 'Host').slice(0, 16) || 'Host';
        const url = new URL(ws.url || 'https://room');
        this.room = {
          code: (url.searchParams.get('code') || 'ROOM').toUpperCase(),
          hostPeerId: peerId,
          levelId: Math.max(1, Math.floor(Number(msg.levelId) || 1)),
          status: 'lobby',
          members: [{
            peerId, name, role: 'p1', isHost: true, remote: true,
            shirtColor: '#f0297a', frameColor: '#14b8c2', accentColor: '#facc15', helmetColor: '#f7f8fc',
          }],
          updatedAt: Date.now(),
        };
        await this.save();
        this.send(ws, { t: 'room', snapshot: snapshot(this.room), you: peerId, requestId });
        return;
      }
      case 'join': {
        if (!room) {
          this.send(ws, { t: 'error', requestId, message: 'Room not found. Check the code and try again.' });
          return;
        }
        if (room.members.filter((m) => this.connectedPeers().has(m.peerId)).length >= MAX_MEMBERS) {
          this.send(ws, { t: 'error', requestId, message: 'That room is full (8 riders max).' });
          return;
        }
        if (room.status === 'racing') {
          this.send(ws, { t: 'error', requestId, message: 'That race already started. Ask the host to go back to the lobby.' });
          return;
        }
        if (!room.members.some((m) => m.peerId === peerId)) {
          const pick = PEER_COLORS[room.members.length % PEER_COLORS.length];
          room.members.push({
            peerId,
            name: String(msg.name || 'Rider').slice(0, 16) || 'Rider',
            role: 'friend', isHost: false, remote: true,
            shirtColor: pick[0], frameColor: pick[1], accentColor: '#ffffff', helmetColor: '#ffffff',
          });
        }
        room.updatedAt = Date.now();
        await this.save();
        this.send(ws, { t: 'room', snapshot: snapshot(room), you: peerId, requestId });
        this.pushRoom();
        return;
      }
      case 'lobby': {
        if (!room || room.hostPeerId !== peerId) return;
        if (Array.isArray(msg.members)) {
          const connected = this.connectedPeers();
          const byPeer = new Map(room.members.map((m) => [m.peerId, m]));
          const merged = [];
          for (const incoming of msg.members) {
            if (!incoming || !incoming.peerId) continue;
            const existing = byPeer.get(incoming.peerId);
            if (existing) {
              existing.name = String(incoming.name || existing.name).slice(0, 16);
              merged.push(existing);
            } else {
              merged.push({
                peerId: incoming.peerId,
                name: String(incoming.name || 'Rider').slice(0, 16),
                role: incoming.role,
                isHost: false,
                remote: false,
                shirtColor: incoming.shirtColor,
                frameColor: incoming.frameColor,
                accentColor: incoming.accentColor,
                helmetColor: incoming.helmetColor,
              });
            }
          }
          for (const m of room.members) {
            if (connected.has(m.peerId) && !merged.some((x) => x.peerId === m.peerId)) merged.push(m);
          }
          room.members = merged;
        }
        if (Number.isFinite(Number(msg.levelId))) room.levelId = Math.max(1, Math.floor(Number(msg.levelId)));
        room.updatedAt = Date.now();
        await this.save();
        this.pushRoom();
        return;
      }
      case 'start': {
        if (!room || room.hostPeerId !== peerId) return;
        room.status = 'racing';
        if (Number.isFinite(Number(msg.levelId))) room.levelId = Math.max(1, Math.floor(Number(msg.levelId)));
        room.updatedAt = Date.now();
        await this.save();
        this.broadcast({ t: 'start', levelId: room.levelId, snapshot: snapshot(room) });
        return;
      }
      case 'lobby_status': {
        if (!room || room.hostPeerId !== peerId) return;
        room.status = 'lobby';
        await this.save();
        this.pushRoom();
        return;
      }
      case 'pos': {
        if (!room) return;
        this.broadcast({
          t: 'pos',
          peerId,
          s: Number(msg.s) || 0,
          lateral: Number(msg.lateral) || 0,
          speed: Number(msg.speed) || 0,
          heading: Number(msg.heading) || 0,
          air: Number(msg.air) || 0,
          crash: typeof msg.crash === 'string' ? msg.crash : 'none',
          fin: !!msg.fin,
          ft: Number(msg.ft) || 0,
          st: Number(msg.st) || 0,
        }, peerId);
        return;
      }
      case 'leave': {
        await this.removePeer(peerId);
        this.send(ws, { t: 'left_room' });
        try { ws.close(1000, 'left'); } catch (e) {}
        return;
      }
      case 'ping': {
        this.send(ws, { t: 'pong', ts: msg.ts });
        return;
      }
      default:
        return;
    }
  }

  async removePeer(peerId) {
    const room = await this.load();
    if (!room) return;
    const wasMember = room.members.some((m) => m.peerId === peerId);
    room.members = room.members.filter((m) => m.peerId !== peerId);
    if (room.members.length === 0) {
      this.room = null;
      await this.state.storage.deleteAll();
      return;
    }
    if (room.hostPeerId === peerId) {
      const next = room.members[0];
      room.hostPeerId = next.peerId;
      next.isHost = true;
      next.role = 'p1';
      room.status = 'lobby';
      this.broadcast({ t: 'host', hostPeerId: room.hostPeerId });
    }
    if (wasMember) this.broadcast({ t: 'left', peerId });
    room.updatedAt = Date.now();
    await this.save();
    this.pushRoom();
  }

  async webSocketClose(ws) {
    const att = ws.deserializeAttachment() || {};
    if (att.peerId) await this.removePeer(att.peerId);
    try { ws.close(1000, 'closed'); } catch (e) {}
  }

  async webSocketError(ws) {
    const att = ws.deserializeAttachment() || {};
    if (att.peerId) await this.removePeer(att.peerId);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/health') {
      return new Response(JSON.stringify({ ok: true, service: 'veltrix-rooms' }), {
        headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' },
      });
    }
    if (url.pathname === '/ws') {
      const code = (url.searchParams.get('code') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
      if (code.length < 4) return new Response('bad room code', { status: 400 });
      if ((request.headers.get('Upgrade') || '').toLowerCase() !== 'websocket') {
        return new Response('expected websocket upgrade', { status: 426 });
      }
      const id = env.ROOMS.idFromName(code);
      return env.ROOMS.get(id).fetch(request);
    }
    return new Response('VeltriX rooms server. Connect at /ws?code=XXXXXX', { status: 200 });
  },
};
