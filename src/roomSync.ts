import type { LobbyEntry, RoomStateSnapshot } from './types';

const CHANNEL_NAME = 'bicycle_rush_rooms_v1';
const ROOM_KEY_PREFIX = 'bicycle_rush_room_';
const SIGNAL_KEY = 'bicycle_rush_room_signal_v1';
const ROOM_TTL_MS = 30 * 60 * 1000;

const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const CODE_ALPHANUM = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

const PEER_SHIRT_COLORS = ['#38bdf8', '#a3e635', '#f59e0b', '#c084fc', '#2dd4bf', '#fb7185', '#facc15', '#60a5fa'];
const PEER_FRAME_COLORS = ['#06b6d4', '#10b981', '#f97316', '#8b5cf6', '#ec4899', '#ef4444', '#eab308', '#3b82f6'];

type SyncMessage =
  | {
      type: 'room_state';
      roomCode: string;
      senderId: string;
      snapshot: RoomStateSnapshot;
    }
  | {
      type: 'join_request';
      roomCode: string;
      senderId: string;
      member: LobbyEntry;
    }
  | {
      type: 'leave_room';
      roomCode: string;
      senderId: string;
    }
  | {
      type: 'start_race';
      roomCode: string;
      senderId: string;
      levelId: number;
      snapshot: RoomStateSnapshot;
    }
  | {
      type: 'room_closed';
      roomCode: string;
      senderId: string;
    };

export interface RoomSyncCallbacks {
  onRoomUpdated: (snapshot: RoomStateSnapshot) => void;
  onRaceStarted: (levelId: number, snapshot: RoomStateSnapshot) => void;
  onRoomClosed: (reason: string) => void;
}

export function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < 3; i++) {
    code += CODE_LETTERS[Math.floor(Math.random() * CODE_LETTERS.length)];
  }
  for (let i = 0; i < 3; i++) {
    code += CODE_ALPHANUM[Math.floor(Math.random() * CODE_ALPHANUM.length)];
  }
  return code;
}

export function normalizeRoomCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

export class RoomSyncManager {
  public readonly localPeerId: string;
  private channel: BroadcastChannel | null = null;
  private callbacks: RoomSyncCallbacks;
  private currentRoom: RoomStateSnapshot | null = null;
  private isHostFlag = false;
  private pendingJoinCode: string | null = null;
  private pendingJoinResolve: ((ok: boolean) => void) | null = null;
  private pendingJoinTimer: number | null = null;

  constructor(callbacks: RoomSyncCallbacks) {
    this.callbacks = callbacks;
    this.localPeerId = `peer_${Math.random().toString(36).slice(2, 9)}_${Date.now().toString(36)}`;

    if (typeof BroadcastChannel !== 'undefined') {
      try {
        this.channel = new BroadcastChannel(CHANNEL_NAME);
        this.channel.addEventListener('message', (ev) => {
          this.handleMessage(ev.data as SyncMessage);
        });
      } catch {
        this.channel = null;
      }
    }

    window.addEventListener('storage', this.handleStorageEvent);
    window.addEventListener('beforeunload', this.handleUnload);
  }

  public get snapshot(): RoomStateSnapshot | null {
    return this.currentRoom;
  }

  public get isHost(): boolean {
    return this.isHostFlag;
  }

  public get roomCode(): string | null {
    return this.currentRoom?.roomCode ?? null;
  }

  public createRoom(hostName: string, levelId: number): RoomStateSnapshot {
    this.leaveRoom(false);

    const code = generateRoomCode();
    const cleanName = hostName.trim() || 'You';
    const hostEntry: LobbyEntry = {
      id: `peer_${this.localPeerId}`,
      peerId: this.localPeerId,
      name: cleanName,
      role: 'p1',
      isHost: true,
      isRemote: false,
      shirtColor: '#f0297a',
      frameColor: '#14b8c2',
      accentColor: '#facc15',
      helmetColor: '#f7f8fc',
    };

    const snapshot: RoomStateSnapshot = {
      roomCode: code,
      hostPeerId: this.localPeerId,
      levelId,
      status: 'lobby',
      members: [hostEntry],
      updatedAt: Date.now(),
    };

    this.currentRoom = snapshot;
    this.isHostFlag = true;
    this.persistRoom(snapshot);
    this.broadcast({
      type: 'room_state',
      roomCode: code,
      senderId: this.localPeerId,
      snapshot,
    });
    return snapshot;
  }

  public async joinRoom(
    rawCode: string,
    playerName: string,
  ): Promise<{ ok: true; snapshot: RoomStateSnapshot } | { ok: false; error: string }> {
    const code = normalizeRoomCode(rawCode);
    if (code.length < 4) {
      return { ok: false, error: 'Please enter a 6-character room code.' };
    }

    if (this.currentRoom?.roomCode === code) {
      return { ok: true, snapshot: this.currentRoom };
    }

    this.leaveRoom(false);

    const cleanName = playerName.trim() || `Rider ${this.localPeerId.slice(-3).toUpperCase()}`;
    const colorIdx = Math.floor(Math.random() * PEER_SHIRT_COLORS.length);
    const localMember: LobbyEntry = {
      id: `peer_${this.localPeerId}`,
      peerId: this.localPeerId,
      name: cleanName,
      role: 'friend',
      isHost: false,
      isRemote: true,
      shirtColor: PEER_SHIRT_COLORS[colorIdx],
      frameColor: PEER_FRAME_COLORS[colorIdx],
      accentColor: '#ffffff',
      helmetColor: '#ffffff',
    };

    // Check localStorage immediately for an existing room in this browser
    const stored = this.readStoredRoom(code);
    if (stored) {
      const mergedMembers = stored.members.some((m) => m.peerId === this.localPeerId)
        ? stored.members
        : [...stored.members, localMember];
      const updated: RoomStateSnapshot = {
        ...stored,
        members: mergedMembers,
        updatedAt: Date.now(),
      };
      this.currentRoom = updated;
      this.isHostFlag = false;
      this.persistRoom(updated);
      this.broadcast({
        type: 'join_request',
        roomCode: code,
        senderId: this.localPeerId,
        member: localMember,
      });
      return { ok: true, snapshot: updated };
    }

    // Otherwise broadcast a join_request and wait briefly for a live host reply
    this.pendingJoinCode = code;
    this.broadcast({
      type: 'join_request',
      roomCode: code,
      senderId: this.localPeerId,
      member: localMember,
    });

    const joined = await new Promise<boolean>((resolve) => {
      this.pendingJoinResolve = resolve;
      this.pendingJoinTimer = window.setTimeout(() => {
        this.clearPendingJoin(false);
      }, 550);
    });

    if (joined && this.currentRoom) {
      return { ok: true, snapshot: this.currentRoom };
    }

    return {
      ok: false,
      error: `Room "${code}" not found. Check the code or create a new room.`,
    };
  }

  public updateHostRoom(members: LobbyEntry[], levelId: number): void {
    if (!this.currentRoom || !this.isHostFlag) return;
    const updated: RoomStateSnapshot = {
      ...this.currentRoom,
      levelId,
      members: members.map((m) => ({ ...m })),
      updatedAt: Date.now(),
    };
    this.currentRoom = updated;
    this.persistRoom(updated);
    this.broadcast({
      type: 'room_state',
      roomCode: updated.roomCode,
      senderId: this.localPeerId,
      snapshot: updated,
    });
  }

  public broadcastRaceStart(levelId: number): void {
    if (!this.currentRoom || !this.isHostFlag) return;
    const updated: RoomStateSnapshot = {
      ...this.currentRoom,
      levelId,
      status: 'racing',
      updatedAt: Date.now(),
    };
    this.currentRoom = updated;
    this.persistRoom(updated);
    this.broadcast({
      type: 'start_race',
      roomCode: updated.roomCode,
      senderId: this.localPeerId,
      levelId,
      snapshot: updated,
    });
  }

  public setRoomStatusLobby(): void {
    if (!this.currentRoom || !this.isHostFlag) return;
    const updated: RoomStateSnapshot = {
      ...this.currentRoom,
      status: 'lobby',
      updatedAt: Date.now(),
    };
    this.currentRoom = updated;
    this.persistRoom(updated);
    this.broadcast({
      type: 'room_state',
      roomCode: updated.roomCode,
      senderId: this.localPeerId,
      snapshot: updated,
    });
  }

  public leaveRoom(notifyPeers = true): void {
    this.clearPendingJoin(false);
    if (!this.currentRoom) return;
    const code = this.currentRoom.roomCode;
    const wasHost = this.isHostFlag;

    this.currentRoom = null;
    this.isHostFlag = false;

    if (wasHost) {
      this.removeStoredRoom(code);
      if (notifyPeers) {
        this.broadcast({
          type: 'room_closed',
          roomCode: code,
          senderId: this.localPeerId,
        });
      }
    } else if (notifyPeers) {
      this.broadcast({
        type: 'leave_room',
        roomCode: code,
        senderId: this.localPeerId,
      });
    }
  }

  /**
   * Convert a shared room snapshot into the local perspective:
   * the local tab's peer is always mapped to `role: 'p1'`, while other peers are `'friend'`.
   */
  public toLocalRoster(snapshot: RoomStateSnapshot): LobbyEntry[] {
    const mapped: LobbyEntry[] = [];
    for (const m of snapshot.members) {
      if (m.peerId === this.localPeerId) {
        mapped.push({
          ...m,
          role: 'p1',
          isRemote: false,
        });
      } else if (m.role === 'p1') {
        mapped.push({
          ...m,
          role: 'friend',
          isRemote: true,
        });
      } else {
        mapped.push({ ...m });
      }
    }
    // Ensure local player is first in the roster
    mapped.sort((a, b) => {
      if (a.role === 'p1') return -1;
      if (b.role === 'p1') return 1;
      if (a.role === 'p2') return -1;
      if (b.role === 'p2') return 1;
      return 0;
    });
    return mapped;
  }

  private clearPendingJoin(result: boolean): void {
    if (this.pendingJoinTimer !== null) {
      window.clearTimeout(this.pendingJoinTimer);
      this.pendingJoinTimer = null;
    }
    const resolve = this.pendingJoinResolve;
    this.pendingJoinResolve = null;
    this.pendingJoinCode = null;
    if (resolve) resolve(result);
  }

  private handleMessage(msg: SyncMessage | null | undefined): void {
    if (!msg || typeof msg !== 'object') return;
    if (msg.senderId === this.localPeerId) return;

    if (msg.type === 'join_request') {
      if (!this.currentRoom || !this.isHostFlag) return;
      if (msg.roomCode !== this.currentRoom.roomCode) return;

      const exists = this.currentRoom.members.some((m) => m.peerId === msg.member.peerId);
      const nextMembers = exists
        ? this.currentRoom.members
        : [...this.currentRoom.members, { ...msg.member, role: 'friend' as const, isRemote: true }];
      const updated: RoomStateSnapshot = {
        ...this.currentRoom,
        members: nextMembers,
        updatedAt: Date.now(),
      };
      this.currentRoom = updated;
      this.persistRoom(updated);
      this.broadcast({
        type: 'room_state',
        roomCode: updated.roomCode,
        senderId: this.localPeerId,
        snapshot: updated,
      });
      this.callbacks.onRoomUpdated(updated);
      return;
    }

    if (msg.type === 'leave_room') {
      if (!this.currentRoom || !this.isHostFlag) return;
      if (msg.roomCode !== this.currentRoom.roomCode) return;

      const nextMembers = this.currentRoom.members.filter((m) => m.peerId !== msg.senderId);
      if (nextMembers.length === this.currentRoom.members.length) return;
      const updated: RoomStateSnapshot = {
        ...this.currentRoom,
        members: nextMembers,
        updatedAt: Date.now(),
      };
      this.currentRoom = updated;
      this.persistRoom(updated);
      this.broadcast({
        type: 'room_state',
        roomCode: updated.roomCode,
        senderId: this.localPeerId,
        snapshot: updated,
      });
      this.callbacks.onRoomUpdated(updated);
      return;
    }

    if (msg.type === 'room_state') {
      if (this.pendingJoinCode && msg.roomCode === this.pendingJoinCode) {
        this.currentRoom = msg.snapshot;
        this.isHostFlag = false;
        this.clearPendingJoin(true);
        this.callbacks.onRoomUpdated(msg.snapshot);
        return;
      }
      if (this.currentRoom && !this.isHostFlag && msg.roomCode === this.currentRoom.roomCode) {
        // Check if host removed us
        const stillInRoom = msg.snapshot.members.some((m) => m.peerId === this.localPeerId);
        if (!stillInRoom) {
          this.currentRoom = null;
          this.callbacks.onRoomClosed('You were removed from the room.');
          return;
        }
        this.currentRoom = msg.snapshot;
        this.callbacks.onRoomUpdated(msg.snapshot);
      }
      return;
    }

    if (msg.type === 'start_race') {
      if (this.currentRoom && !this.isHostFlag && msg.roomCode === this.currentRoom.roomCode) {
        this.currentRoom = msg.snapshot;
        this.callbacks.onRaceStarted(msg.levelId, msg.snapshot);
      }
      return;
    }

    if (msg.type === 'room_closed') {
      if (this.currentRoom && !this.isHostFlag && msg.roomCode === this.currentRoom.roomCode) {
        this.currentRoom = null;
        this.callbacks.onRoomClosed('The host closed the room.');
      }
    }
  }

  private handleStorageEvent = (ev: StorageEvent): void => {
    if (ev.key === SIGNAL_KEY && ev.newValue) {
      try {
        const parsed = JSON.parse(ev.newValue) as { msg?: SyncMessage };
        if (parsed.msg) {
          this.handleMessage(parsed.msg);
        }
      } catch {
        // ignore malformed signal
      }
    }
  };

  private handleUnload = (): void => {
    this.leaveRoom(true);
  };

  private broadcast(msg: SyncMessage): void {
    try {
      this.channel?.postMessage(msg);
    } catch {
      // ignore channel errors
    }
    try {
      localStorage.setItem(SIGNAL_KEY, JSON.stringify({ nonce: Math.random(), msg }));
    } catch {
      // ignore storage quota / privacy errors
    }
  }

  private persistRoom(snapshot: RoomStateSnapshot): void {
    try {
      localStorage.setItem(ROOM_KEY_PREFIX + snapshot.roomCode, JSON.stringify(snapshot));
    } catch {
      // ignore storage errors
    }
  }

  private removeStoredRoom(code: string): void {
    try {
      localStorage.removeItem(ROOM_KEY_PREFIX + code);
    } catch {
      // ignore storage errors
    }
  }

  private readStoredRoom(code: string): RoomStateSnapshot | null {
    try {
      const raw = localStorage.getItem(ROOM_KEY_PREFIX + code);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as RoomStateSnapshot;
      if (!parsed || parsed.roomCode !== code || !Array.isArray(parsed.members)) return null;
      if (Date.now() - (parsed.updatedAt ?? 0) > ROOM_TTL_MS) {
        this.removeStoredRoom(code);
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }
}
