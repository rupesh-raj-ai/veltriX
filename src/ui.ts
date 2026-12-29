import * as THREE from 'three';
import { BIKE_STYLES, TOTAL_LEVELS, getLevelConfig, getOrdinal } from './levels';
import type { GameMode, GameScreen, LobbyEntry, RaceResult, SaveData, WeatherKind } from './types';
import type { Racer } from './racer';

export interface UIActions {
  onStartRace: (levelId: number) => void;
  onSelectLevel: (levelId: number) => void;
  onSelectRoomLevel: (levelId: number) => void;
  onSelectBike: (bikeId: string) => void;
  onSelectMode: (mode: GameMode) => void;
  onSetBotCount: (count: number) => void;
  onCreateRoom: (playerName: string) => void;
  onJoinRoom: (code: string, playerName: string) => Promise<{ ok: boolean; error?: string }>;
  onLeaveRoom: () => void;
  onAddFriend: (name: string) => void;
  onFillBots: () => void;
  onRemoveLobbyEntry: (id: string) => void;
  onToggleLocalP2: () => void;
  onToggleMute: () => boolean;
  onToggleAutoPedal: () => boolean;
  onNextLevel: () => void;
  onReplay: () => void;
  onBackToLevels: () => void;
}

export interface RoomUIState {
  roomCode: string | null;
  isHost: boolean;
  levelId: number;
  entries: LobbyEntry[];
  hasLocalP2: boolean;
}

const PAGE_SIZE = 50;
const TIER_RANGES: Array<{ label: string; start: number; end: number }> = Array.from(
  { length: Math.ceil(TOTAL_LEVELS / PAGE_SIZE) },
  (_, i) => ({
    label: `${i * PAGE_SIZE + 1}–${Math.min(TOTAL_LEVELS, (i + 1) * PAGE_SIZE)}`,
    start: i * PAGE_SIZE + 1,
    end: Math.min(TOTAL_LEVELS, (i + 1) * PAGE_SIZE),
  }),
);

export class RushUI {
  private readonly titleScreen = document.getElementById('title-screen')!;
  private readonly raceHud = document.getElementById('race-hud')!;
  private readonly finishScreen = document.getElementById('finish-screen')!;
  private readonly touchControls = document.getElementById('touch-controls')!;
  private readonly nameplatesLayer = document.getElementById('nameplates-layer')!;
  private readonly levelModal = document.getElementById('level-modal')!;
  private readonly lobbyModal = document.getElementById('lobby-modal')!;

  private readonly startBtn = document.getElementById('start-btn') as HTMLButtonElement;
  private readonly browseLevelsBtn = document.getElementById('browse-levels-btn') as HTMLButtonElement;
  private readonly prevLevelBtn = document.getElementById('prev-level-btn') as HTMLButtonElement;
  private readonly nextLevelBtn = document.getElementById('next-level-btn') as HTMLButtonElement;
  private readonly closeModalBtn = document.getElementById('close-modal-btn') as HTMLButtonElement;

  private readonly modeBotsBtn = document.getElementById('mode-bots-btn') as HTMLButtonElement;
  private readonly modeFriendsBtn = document.getElementById('mode-friends-btn') as HTMLButtonElement;
  private readonly modeBarLabel = document.getElementById('mode-bar-label')!;
  private readonly modeBarActions = document.getElementById('mode-bar-actions')!;

  private readonly lobbyRoomSub = document.getElementById('lobby-room-sub')!;
  private readonly closeLobbyBtn = document.getElementById('close-lobby-btn') as HTMLButtonElement;
  private readonly lobbyEntryView = document.getElementById('lobby-entry-view')!;
  private readonly lobbyActiveView = document.getElementById('lobby-active-view')!;
  private readonly playerNameInput = document.getElementById('player-name-input') as HTMLInputElement;
  private readonly createRoomBtn = document.getElementById('create-room-btn') as HTMLButtonElement;
  private readonly joinCodeInput = document.getElementById('join-code-input') as HTMLInputElement;
  private readonly joinRoomBtn = document.getElementById('join-room-btn') as HTMLButtonElement;
  private readonly lobbyStatusMsg = document.getElementById('lobby-status-msg')!;

  private readonly roomCodeDisplay = document.getElementById('room-code-display')!;
  private readonly copyRoomBtn = document.getElementById('copy-room-btn') as HTMLButtonElement;
  private readonly leaveRoomBtn = document.getElementById('leave-room-btn') as HTMLButtonElement;
  private readonly roomLevelKicker = document.getElementById('room-level-kicker')!;
  private readonly roomLevelName = document.getElementById('room-level-name')!;
  private readonly roomLevelControls = document.getElementById('room-level-controls')!;
  private readonly roomPrevLevelBtn = document.getElementById('room-prev-level-btn') as HTMLButtonElement;
  private readonly roomNextLevelBtn = document.getElementById('room-next-level-btn') as HTMLButtonElement;
  private readonly roomAllLevelsBtn = document.getElementById('room-all-levels-btn') as HTMLButtonElement;
  private readonly lobbyHostControls = document.getElementById('lobby-host-controls')!;

  private readonly friendNameInput = document.getElementById('friend-name-input') as HTMLInputElement;
  private readonly addFriendBtn = document.getElementById('add-friend-btn') as HTMLButtonElement;
  private readonly fillBotsBtn = document.getElementById('fill-bots-btn') as HTMLButtonElement;
  private readonly toggleP2Btn = document.getElementById('toggle-p2-btn') as HTMLButtonElement;
  private readonly lobbyRoster = document.getElementById('lobby-roster')!;
  private readonly lobbyCountNote = document.getElementById('lobby-count-note')!;
  private readonly lobbyStartBtn = document.getElementById('lobby-start-btn') as HTMLButtonElement;
  private readonly lobbyWaitingPill = document.getElementById('lobby-waiting-pill')!;

  private readonly titleCash = document.getElementById('title-cash')!;
  private readonly titleUnlocked = document.getElementById('title-unlocked')!;
  private readonly bikeSelector = document.getElementById('bike-selector')!;
  private readonly heroLevelNum = document.getElementById('hero-level-num')!;
  private readonly heroDiffBadge = document.getElementById('hero-diff-badge')!;
  private readonly heroBiomeBadge = document.getElementById('hero-biome-badge')!;
  private readonly heroLevelName = document.getElementById('hero-level-name')!;
  private readonly heroLevelBest = document.getElementById('hero-level-best')!;
  private readonly heroLevelMeta = document.getElementById('hero-level-meta')!;
  private readonly titleControlsNote = document.getElementById('title-controls-note')!;

  private readonly modalUnlockedSub = document.getElementById('modal-unlocked-sub')!;
  private readonly tierTabs = document.getElementById('tier-tabs')!;
  private readonly modalPrevRangeBtn = document.getElementById('modal-prev-range') as HTMLButtonElement;
  private readonly modalNextRangeBtn = document.getElementById('modal-next-range') as HTMLButtonElement;
  private readonly modalJumpUnlockedBtn = document.getElementById('modal-jump-unlocked') as HTMLButtonElement;
  private readonly modalPageLabel = document.getElementById('modal-page-label')!;
  private readonly modalLevelGrid = document.getElementById('modal-level-grid')!;

  private readonly muteBtn = document.getElementById('mute-btn') as HTMLButtonElement;
  private readonly autoPedalBtn = document.getElementById('auto-pedal-btn') as HTMLButtonElement;
  private readonly hudRank = document.getElementById('hud-rank')!;
  private readonly hudRankTotal = document.getElementById('hud-rank-total')!;
  private readonly hudTimer = document.getElementById('hud-timer')!;
  private readonly hudProgressFill = document.getElementById('hud-progress-fill')!;
  private readonly hudLevelBadge = document.getElementById('hud-level-badge')!;
  private readonly hudWeatherBadge = document.getElementById('hud-weather-badge')!;
  private readonly hudCash = document.getElementById('hud-cash')!;
  private readonly hudSpeed = document.getElementById('hud-speed')!;
  private readonly hudControlsHint = document.getElementById('hud-controls-hint')!;
  private readonly countdownBanner = document.getElementById('countdown-banner')!;
  private readonly trickPopup = document.getElementById('trick-popup')!;

  private readonly splitDivider = document.getElementById('split-divider')!;
  private readonly p2Hud = document.getElementById('p2-hud')!;
  private readonly p2Rank = document.getElementById('p2-rank')!;
  private readonly p2Speed = document.getElementById('p2-speed')!;

  private readonly finishLevelNum = document.getElementById('finish-level-num')!;
  private readonly finishLevelName = document.getElementById('finish-level-name')!;
  private readonly finishTotalCash = document.getElementById('finish-total-cash')!;
  private readonly finishPlaceTime = document.getElementById('finish-place-time')!;
  private readonly finishUnlockBanner = document.getElementById('finish-unlock-banner')!;
  private readonly leaderboardList = document.getElementById('leaderboard-list')!;
  private readonly earnPlaceLabel = document.getElementById('earn-place-label')!;
  private readonly earnPlaceVal = document.getElementById('earn-place-val')!;
  private readonly earnTricksLabel = document.getElementById('earn-tricks-label')!;
  private readonly earnTricksVal = document.getElementById('earn-tricks-val')!;
  private readonly earnCashVal = document.getElementById('earn-cash-val')!;
  private readonly earnTotalVal = document.getElementById('earn-total-val')!;
  private readonly unlockBikeName = document.getElementById('unlock-bike-name')!;
  private readonly unlockBikeCount = document.getElementById('unlock-bike-count')!;
  private readonly unlockSegments = document.getElementById('unlock-segments')!;

  private readonly nextBtn = document.getElementById('next-btn') as HTMLButtonElement;
  private readonly replayBtn = document.getElementById('replay-btn') as HTMLButtonElement;
  private readonly levelsBtn = document.getElementById('levels-btn') as HTMLButtonElement;

  public readonly isTouchDevice =
    window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window;

  private readonly rivalTags = new Map<string, HTMLDivElement>();
  private trickTimeout: number | null = null;
  private copyTimeout: number | null = null;
  private selectedLevelId = 1;
  private activeTierIndex = 0;
  private roomHostLevelPick = false;
  private lastSave: SaveData | null = null;
  private lastRoomState: RoomUIState = {
    roomCode: null,
    isHost: false,
    levelId: 1,
    entries: [],
    hasLocalP2: false,
  };
  private actions: UIActions;
  private projVec = new THREE.Vector3();

  constructor(actions: UIActions) {
    this.actions = actions;

    this.startBtn.addEventListener('click', () => {
      if (this.startBtn.dataset.gate === 'loading') return;
      this.actions.onStartRace(this.selectedLevelId);
    });

    this.modeBotsBtn.addEventListener('click', () => this.actions.onSelectMode('bots'));
    this.modeFriendsBtn.addEventListener('click', () => this.actions.onSelectMode('friends'));

    this.prevLevelBtn.addEventListener('click', () => {
      if (this.selectedLevelId > 1) {
        this.actions.onSelectLevel(this.selectedLevelId - 1);
      }
    });

    this.nextLevelBtn.addEventListener('click', () => {
      const maxUnlocked = this.lastSave?.highestLevelUnlocked ?? 1;
      if (this.selectedLevelId < Math.min(TOTAL_LEVELS, maxUnlocked)) {
        this.actions.onSelectLevel(this.selectedLevelId + 1);
      }
    });

    this.browseLevelsBtn.addEventListener('click', () => this.openLevelModal(false));
    this.closeModalBtn.addEventListener('click', () => this.closeLevelModal());
    this.levelModal.addEventListener('click', (e) => {
      if (e.target === this.levelModal) this.closeLevelModal();
    });

    this.modalPrevRangeBtn.addEventListener('click', () => {
      if (this.activeTierIndex > 0) {
        this.activeTierIndex--;
        this.renderLevelModal();
      }
    });

    this.modalNextRangeBtn.addEventListener('click', () => {
      if (this.activeTierIndex < TIER_RANGES.length - 1) {
        this.activeTierIndex++;
        this.renderLevelModal();
      }
    });

    this.modalJumpUnlockedBtn.addEventListener('click', () => {
      const maxUnlocked = Math.max(1, Math.min(TOTAL_LEVELS, this.lastSave?.highestLevelUnlocked ?? 1));
      this.activeTierIndex = Math.min(
        TIER_RANGES.length - 1,
        Math.floor((maxUnlocked - 1) / PAGE_SIZE),
      );
      this.renderLevelModal();
    });

    // Lobby modal listeners
    this.closeLobbyBtn.addEventListener('click', () => this.closeLobbyModal());
    this.lobbyModal.addEventListener('click', (e) => {
      if (e.target === this.lobbyModal) this.closeLobbyModal();
    });

    this.createRoomBtn.addEventListener('click', () => {
      this.setLobbyStatus('', false);
      this.actions.onCreateRoom(this.playerNameInput.value.trim());
    });

    const submitJoin = async () => {
      const code = this.joinCodeInput.value.trim().toUpperCase();
      if (!code) {
        this.setLobbyStatus('Please enter a 6-character room code.', false);
        this.joinCodeInput.focus();
        return;
      }
      this.joinRoomBtn.disabled = true;
      this.setLobbyStatus('Joining room...', true);
      const res = await this.actions.onJoinRoom(code, this.playerNameInput.value.trim());
      this.joinRoomBtn.disabled = false;
      if (!res.ok) {
        this.setLobbyStatus(res.error ?? 'Could not join room.', false);
      } else {
        this.joinCodeInput.value = '';
        this.setLobbyStatus('', false);
      }
    };

    this.joinRoomBtn.addEventListener('click', () => {
      void submitJoin();
    });
    this.joinCodeInput.addEventListener('input', () => {
      this.joinCodeInput.value = this.joinCodeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    });
    this.joinCodeInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        void submitJoin();
      }
    });

    this.copyRoomBtn.addEventListener('click', () => {
      const code = this.lastRoomState.roomCode;
      if (!code) return;
      this.copyTextToClipboard(code);
      this.copyRoomBtn.textContent = '✓ COPIED!';
      this.copyRoomBtn.classList.add('copied');
      if (this.copyTimeout !== null) window.clearTimeout(this.copyTimeout);
      this.copyTimeout = window.setTimeout(() => {
        this.copyRoomBtn.textContent = '📋 COPY CODE';
        this.copyRoomBtn.classList.remove('copied');
      }, 1700);
    });

    this.leaveRoomBtn.addEventListener('click', () => {
      this.actions.onLeaveRoom();
    });

    this.roomPrevLevelBtn.addEventListener('click', () => {
      if (!this.lastRoomState.isHost) return;
      const next = Math.max(1, this.lastRoomState.levelId - 1);
      this.actions.onSelectRoomLevel(next);
    });

    this.roomNextLevelBtn.addEventListener('click', () => {
      if (!this.lastRoomState.isHost) return;
      const maxUnlocked = Math.max(1, Math.min(TOTAL_LEVELS, this.lastSave?.highestLevelUnlocked ?? 1));
      const next = Math.min(maxUnlocked, this.lastRoomState.levelId + 1);
      this.actions.onSelectRoomLevel(next);
    });

    this.roomAllLevelsBtn.addEventListener('click', () => {
      if (!this.lastRoomState.isHost) return;
      this.openLevelModal(true);
    });

    const submitFriend = () => {
      const name = this.friendNameInput.value.trim();
      this.actions.onAddFriend(name);
      this.friendNameInput.value = '';
      this.friendNameInput.focus();
    };
    this.addFriendBtn.addEventListener('click', submitFriend);
    this.friendNameInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        submitFriend();
      }
    });
    this.fillBotsBtn.addEventListener('click', () => this.actions.onFillBots());
    this.toggleP2Btn.addEventListener('click', () => this.actions.onToggleLocalP2());

    this.lobbyStartBtn.addEventListener('click', () => {
      if (this.startBtn.dataset.gate === 'loading') return;
      if (this.lastRoomState.roomCode && !this.lastRoomState.isHost) return;
      const targetLevel = this.lastRoomState.roomCode
        ? this.lastRoomState.levelId
        : this.selectedLevelId;
      this.closeLobbyModal();
      this.actions.onStartRace(targetLevel);
    });

    this.muteBtn.addEventListener('click', () => {
      const muted = this.actions.onToggleMute();
      this.setMuteIcon(muted);
    });

    this.autoPedalBtn.addEventListener('click', () => {
      const active = this.actions.onToggleAutoPedal();
      this.setAutoPedalState(active);
    });

    this.nextBtn.addEventListener('click', () => this.actions.onNextLevel());
    this.replayBtn.addEventListener('click', () => this.actions.onReplay());
    this.levelsBtn.addEventListener('click', () => this.actions.onBackToLevels());

    if (this.isTouchDevice) {
      this.titleControlsNote.textContent =
        'Auto-pedal enabled! Drag or tap ◀ ▶ to steer · Tap HOP / TRICK to clear hazards & score boosts!';
      this.hudControlsHint.classList.add('hidden');
    }
  }

  private copyTextToClipboard(text: string): void {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).catch(() => this.fallbackCopy(text));
    } else {
      this.fallbackCopy(text);
    }
  }

  private fallbackCopy(text: string): void {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    } catch {
      // ignore fallback errors
    }
  }

  public setLobbyStatus(msg: string, isInfo = false): void {
    this.lobbyStatusMsg.textContent = msg;
    this.lobbyStatusMsg.classList.toggle('info', isInfo);
  }

  public markReady(): void {
    this.startBtn.dataset.gate = 'ready';
    this.startBtn.textContent = 'PLAY';
  }

  public isAnyModalOpen(): boolean {
    return (
      !this.levelModal.classList.contains('hidden') ||
      !this.lobbyModal.classList.contains('hidden')
    );
  }

  public setMuteIcon(muted: boolean): void {
    this.muteBtn.textContent = muted ? '🔇' : '🔊';
  }

  public setAutoPedalState(active: boolean): void {
    this.autoPedalBtn.textContent = active ? 'AUTO PEDAL: ON' : 'AUTO PEDAL: OFF';
    this.autoPedalBtn.classList.toggle('active', active);
  }

  public openLevelModal(forRoomHost = false): void {
    if (!this.lastSave) return;
    this.roomHostLevelPick = forRoomHost;
    const focusLvl = forRoomHost ? this.lastRoomState.levelId : this.selectedLevelId;
    this.activeTierIndex = Math.min(
      TIER_RANGES.length - 1,
      Math.floor((focusLvl - 1) / PAGE_SIZE),
    );
    this.renderLevelModal();
    this.levelModal.classList.remove('hidden');
  }

  public closeLevelModal(): void {
    this.levelModal.classList.add('hidden');
    this.roomHostLevelPick = false;
  }

  public openLobbyModal(focusJoin = false): void {
    this.lobbyModal.classList.remove('hidden');
    if (focusJoin && !this.lastRoomState.roomCode) {
      window.setTimeout(() => this.joinCodeInput.focus(), 40);
    }
  }

  public closeLobbyModal(): void {
    this.lobbyModal.classList.add('hidden');
  }

  public renderModeBar(
    mode: GameMode,
    botCount: number,
    roomState: RoomUIState,
  ): void {
    this.lastRoomState = roomState;
    this.modeBotsBtn.classList.toggle('active', mode === 'bots');
    this.modeBotsBtn.setAttribute('aria-selected', String(mode === 'bots'));
    this.modeFriendsBtn.classList.toggle('active', mode === 'friends');
    this.modeFriendsBtn.setAttribute('aria-selected', String(mode === 'friends'));

    this.modeBarActions.innerHTML = '';

    if (mode === 'bots') {
      this.modeBarLabel.textContent = `Offline Pack: ${botCount} Bots (${botCount + 1} Racers)`;
      const presets = [6, 12, 20];
      for (const n of presets) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `pack-chip${botCount === n ? ' active' : ''}`;
        btn.textContent = `${n}`;
        btn.addEventListener('click', () => this.actions.onSetBotCount(n));
        this.modeBarActions.appendChild(btn);
      }
      const minusBtn = document.createElement('button');
      minusBtn.type = 'button';
      minusBtn.className = 'pack-chip';
      minusBtn.textContent = '−2';
      minusBtn.addEventListener('click', () => this.actions.onSetBotCount(Math.max(1, botCount - 2)));
      const plusBtn = document.createElement('button');
      plusBtn.type = 'button';
      plusBtn.className = 'pack-chip';
      plusBtn.textContent = '+5';
      plusBtn.title = 'Add more bots (no limit)';
      plusBtn.addEventListener('click', () => this.actions.onSetBotCount(botCount + 5));
      this.modeBarActions.append(minusBtn, plusBtn);
    } else if (!roomState.roomCode) {
      this.modeBarLabel.textContent = 'Online Room · Create or Join with Code';

      const createBtn = document.createElement('button');
      createBtn.type = 'button';
      createBtn.id = 'quick-create-room-btn';
      createBtn.className = 'pack-chip active';
      createBtn.textContent = 'CREATE ROOM';
      createBtn.addEventListener('click', () => {
        this.actions.onCreateRoom(this.playerNameInput.value.trim());
        this.openLobbyModal(false);
      });

      const joinBtn = document.createElement('button');
      joinBtn.type = 'button';
      joinBtn.id = 'open-lobby-btn';
      joinBtn.className = 'pack-chip lobby-open-btn';
      joinBtn.textContent = 'JOIN ROOM';
      joinBtn.addEventListener('click', () => this.openLobbyModal(true));

      this.modeBarActions.append(createBtn, joinBtn);
    } else {
      const total = roomState.entries.length;
      const roleTag = roomState.isHost ? 'Host' : 'Joined';
      const p2Tag = roomState.hasLocalP2 ? ' · P2' : '';
      this.modeBarLabel.textContent = `Room ${roomState.roomCode} (${roleTag}) · ${total} ${total === 1 ? 'Racer' : 'Racers'}${p2Tag}`;

      const copyQuick = document.createElement('button');
      copyQuick.type = 'button';
      copyQuick.className = 'pack-chip';
      copyQuick.textContent = `📋 ${roomState.roomCode}`;
      copyQuick.addEventListener('click', () => {
        this.copyTextToClipboard(roomState.roomCode!);
        copyQuick.textContent = '✓ COPIED!';
        window.setTimeout(() => {
          copyQuick.textContent = `📋 ${roomState.roomCode}`;
        }, 1400);
      });

      const openLobby = document.createElement('button');
      openLobby.type = 'button';
      openLobby.id = 'open-lobby-btn';
      openLobby.className = 'pack-chip lobby-open-btn';
      openLobby.textContent = 'ROOM LOBBY';
      openLobby.addEventListener('click', () => this.openLobbyModal(false));

      this.modeBarActions.append(copyQuick, openLobby);
    }

    this.renderLobbyModal(roomState);
  }

  public renderLobbyModal(roomState: RoomUIState): void {
    this.lastRoomState = roomState;
    const inRoom = Boolean(roomState.roomCode);

    this.lobbyEntryView.classList.toggle('hidden', inRoom);
    this.lobbyActiveView.classList.toggle('hidden', !inRoom);

    if (!inRoom) {
      this.lobbyRoomSub.textContent = 'Create a room to invite friends or join with a 6-character code';
      return;
    }

    const code = roomState.roomCode!;
    const count = roomState.entries.length;
    this.roomCodeDisplay.textContent = code;
    this.lobbyRoomSub.textContent = roomState.isHost
      ? `Hosting Room ${code} · Share this code to invite friends`
      : `Joined Room ${code} · Synced live with host`;

    // Room level bar
    const lvl = getLevelConfig(roomState.levelId);
    const maxUnlocked = Math.max(1, Math.min(TOTAL_LEVELS, this.lastSave?.highestLevelUnlocked ?? 1));
    this.roomLevelKicker.textContent = `LEVEL ${lvl.id} / ${TOTAL_LEVELS} · ${lvl.difficultyLabel.toUpperCase()}`;
    this.roomLevelName.textContent = roomState.isHost
      ? lvl.name
      : `${lvl.name} (Host's choice)`;
    this.roomLevelControls.classList.toggle('hidden', !roomState.isHost);
    this.roomPrevLevelBtn.disabled = roomState.levelId <= 1;
    this.roomNextLevelBtn.disabled = roomState.levelId >= maxUnlocked;

    // Host controls (add local friend / fill bots / local P2)
    this.lobbyHostControls.classList.toggle('hidden', !roomState.isHost);

    this.toggleP2Btn.classList.toggle('active', roomState.hasLocalP2);
    this.toggleP2Btn.textContent = roomState.hasLocalP2
      ? '🎮 LOCAL P2 ACTIVE ✓ (Arrows / Enter)'
      : '🎮 + LOCAL P2 (Arrows / Enter)';

    this.lobbyCountNote.textContent =
      count === 1
        ? '1 Racer in Room · Share code or fill bots'
        : `${count} Racers Ready in Room`;

    this.lobbyStartBtn.classList.toggle('hidden', !roomState.isHost);
    this.lobbyWaitingPill.classList.toggle('hidden', roomState.isHost);

    this.lobbyRoster.innerHTML = '';
    for (const entry of roomState.entries) {
      const row = document.createElement('div');
      const isHuman = entry.role === 'p1' || entry.role === 'p2' || Boolean(entry.isRemote);
      row.className = `lobby-row${isHuman ? ' is-human' : ''}`;

      const dot = document.createElement('span');
      dot.className = 'bike-dot';
      dot.style.background = entry.shirtColor;

      const nameEl = document.createElement('span');
      nameEl.textContent = entry.isHost ? `${entry.name} ★` : entry.name;

      const badge = document.createElement('span');
      if (entry.role === 'p1') {
        badge.className = 'role-pill role-p1';
        badge.textContent = entry.isHost ? 'HOST · YOU' : 'YOU · P1';
      } else if (entry.role === 'p2') {
        badge.className = 'role-pill role-p2';
        badge.textContent = 'P2 · ARROWS';
      } else if (entry.isRemote) {
        badge.className = 'role-pill role-online';
        badge.textContent = entry.isHost ? 'HOST · ONLINE' : 'ONLINE';
      } else if (entry.role === 'friend') {
        badge.className = 'role-pill role-friend';
        badge.textContent = 'FRIEND';
      } else {
        badge.className = 'role-pill role-bot';
        badge.textContent = 'BOT';
      }

      row.append(dot, nameEl, badge);

      if (roomState.isHost && entry.role !== 'p1') {
        const rem = document.createElement('button');
        rem.type = 'button';
        rem.className = 'lobby-remove-btn';
        rem.textContent = '✕';
        rem.setAttribute('aria-label', `Remove ${entry.name}`);
        rem.addEventListener('click', () => this.actions.onRemoveLobbyEntry(entry.id));
        row.appendChild(rem);
      } else {
        const spacer = document.createElement('span');
        row.appendChild(spacer);
      }

      this.lobbyRoster.appendChild(row);
    }
  }

  private renderLevelModal(): void {
    const save = this.lastSave;
    if (!save) return;

    const maxUnlocked = Math.max(1, Math.min(TOTAL_LEVELS, save.highestLevelUnlocked));
    const activeLvl = this.roomHostLevelPick ? this.lastRoomState.levelId : this.selectedLevelId;

    this.modalUnlockedSub.textContent = this.roomHostLevelPick
      ? `Room Host · ${maxUnlocked} / ${TOTAL_LEVELS} Unlocked (Complete each level to unlock the next)`
      : `${maxUnlocked} / ${TOTAL_LEVELS} Unlocked · Complete each level to unlock the next`;

    this.tierTabs.innerHTML = '';
    TIER_RANGES.forEach((tier, idx) => {
      const tab = document.createElement('button');
      tab.type = 'button';
      const rangeLocked = tier.start > maxUnlocked;
      tab.className = `tier-tab${idx === this.activeTierIndex ? ' active' : ''}${rangeLocked ? ' locked-range' : ''}`;
      tab.textContent = rangeLocked ? `🔒 ${tier.label}` : tier.label;
      tab.addEventListener('click', () => {
        this.activeTierIndex = idx;
        this.renderLevelModal();
      });
      this.tierTabs.appendChild(tab);
    });

    const range = TIER_RANGES[this.activeTierIndex];
    this.modalPageLabel.textContent = `Levels ${range.start}–${range.end} (${this.activeTierIndex + 1} / ${TIER_RANGES.length})`;
    this.modalPrevRangeBtn.disabled = this.activeTierIndex <= 0;
    this.modalNextRangeBtn.disabled = this.activeTierIndex >= TIER_RANGES.length - 1;
    this.modalJumpUnlockedBtn.textContent = `Latest (Lv ${maxUnlocked})`;

    const frag = document.createDocumentFragment();
    for (let id = range.start; id <= range.end; id++) {
      const lvl = getLevelConfig(id);
      const unlocked = id <= maxUnlocked;
      const best = save.bestTimes[String(id)];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `modal-lvl-btn${id === activeLvl ? ' selected' : ''}${best ? ' beaten' : ''}${unlocked ? '' : ' locked'}`;
      btn.style.setProperty('--biome-col', lvl.biomeColor);
      btn.disabled = !unlocked;
      btn.setAttribute('aria-disabled', String(!unlocked));
      btn.title = unlocked
        ? `Level ${id}: ${lvl.name} (${lvl.difficultyLabel})`
        : `Locked — complete Level ${id - 1} to unlock`;
      btn.innerHTML = `
        <span class="modal-lvl-num">${unlocked ? id : '🔒'}</span>
        <span class="modal-lvl-info">${unlocked ? (best ? `✓ ${best.toFixed(1)}s` : lvl.difficultyLabel) : `Lv ${id}`}</span>
      `;
      if (unlocked) {
        btn.addEventListener('click', () => {
          const pickedForRoom = this.roomHostLevelPick;
          this.closeLevelModal();
          if (pickedForRoom) {
            this.actions.onSelectRoomLevel(id);
          } else {
            this.selectedLevelId = id;
            this.actions.onSelectLevel(id);
          }
        });
      }
      frag.appendChild(btn);
    }
    this.modalLevelGrid.innerHTML = '';
    this.modalLevelGrid.appendChild(frag);
    this.modalLevelGrid.scrollTop = 0;
  }

  public renderTitleMeta(save: SaveData, selectedLevelId: number): void {
    this.lastSave = save;
    this.selectedLevelId = selectedLevelId;
    const maxUnlocked = Math.max(1, Math.min(TOTAL_LEVELS, save.highestLevelUnlocked));

    this.titleCash.textContent = `$${save.totalCash.toLocaleString()}`;
    this.titleUnlocked.textContent = `UNLOCKED ${maxUnlocked} / ${TOTAL_LEVELS}`;

    // Bike chips: show all unlocked bikes + next locked bike to keep row compact
    this.bikeSelector.innerHTML = '';
    let shownLocked = false;
    for (const bike of BIKE_STYLES) {
      const unlocked = save.racesCompleted >= bike.unlockRaces;
      if (!unlocked) {
        if (shownLocked) continue;
        shownLocked = true;
      }
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `bike-chip${save.selectedBikeId === bike.id ? ' selected' : ''}${unlocked ? '' : ' locked'}`;
      chip.innerHTML = `<span class="bike-dot" style="background:${bike.frameColor}"></span>${unlocked ? bike.name : `🔒 ${bike.unlockRaces} ${bike.unlockRaces === 1 ? 'race' : 'races'}`}`;
      if (unlocked) {
        chip.addEventListener('click', () => this.actions.onSelectBike(bike.id));
      }
      this.bikeSelector.appendChild(chip);
    }

    // Selected level hero card
    const lvl = getLevelConfig(selectedLevelId);
    const best = save.bestTimes[String(lvl.id)];
    this.heroLevelNum.textContent = `LEVEL ${lvl.id} / ${TOTAL_LEVELS}`;
    this.heroDiffBadge.textContent = lvl.difficultyLabel;
    this.heroDiffBadge.className = `diff-badge diff-${lvl.difficultyLabel}`;
    this.heroBiomeBadge.textContent = lvl.biomeName;
    this.heroBiomeBadge.style.background = lvl.biomeColor;
    this.heroLevelName.textContent = lvl.name;
    this.heroLevelBest.textContent = best ? `⏱ ${best.toFixed(1)}s` : '';
    this.heroLevelMeta.textContent = `${lvl.subtitle} · Rivals ${Math.round(lvl.aiSpeedScale * 100)}%`;

    this.prevLevelBtn.disabled = selectedLevelId <= 1;
    this.nextLevelBtn.disabled = selectedLevelId >= maxUnlocked;
  }

  public setScreen(screen: GameScreen, levelId: number, splitScreen = false): void {
    this.titleScreen.classList.toggle('hidden', screen !== 'title');
    const inRace = screen === 'countdown' || screen === 'playing';
    this.raceHud.classList.toggle('hidden', !inRace);
    this.finishScreen.classList.toggle('hidden', screen !== 'gameover');
    this.touchControls.classList.toggle('hidden', !(inRace && this.isTouchDevice && !splitScreen));
    this.nameplatesLayer.classList.toggle('hidden', screen !== 'playing');
    this.splitDivider.classList.toggle('hidden', !(inRace && splitScreen));
    this.p2Hud.classList.toggle('hidden', !(inRace && splitScreen));

    if (screen !== 'title') {
      this.closeLevelModal();
      this.closeLobbyModal();
    }

    if (screen !== 'countdown') {
      this.countdownBanner.classList.add('hidden');
    }

    if (!this.isTouchDevice) {
      this.hudControlsHint.textContent = splitScreen
        ? 'P1: WASD + Space · P2: Arrow Keys + Enter'
        : 'W / ↑ Pedal · A / D Steer · S Brake · Space Hop / Trick';
    }

    const lvl = getLevelConfig(levelId);
    this.hudLevelBadge.textContent = `LEVEL ${lvl.id} / ${TOTAL_LEVELS} • ${lvl.name}`;
  }

  public setWeatherBadge(weather: WeatherKind): void {
    const labels: Record<WeatherKind, { text: string; color: string }> = {
      clear: { text: '☀️ CLEAR', color: '#ffe066' },
      rain: { text: '🌧️ RAIN', color: '#7dd3fc' },
      fog: { text: '🌫️ FOG', color: '#e2e8f0' },
      night: { text: '🌙 NIGHT', color: '#c4b5fd' },
    };
    const info = labels[weather];
    this.hudWeatherBadge.textContent = info.text;
    this.hudWeatherBadge.style.color = info.color;
  }

  public clearNameplates(): void {
    this.nameplatesLayer.innerHTML = '';
    this.rivalTags.clear();
  }

  public showCountdown(text: string | null): void {
    if (!text) {
      this.countdownBanner.classList.add('hidden');
      return;
    }
    this.countdownBanner.classList.remove('hidden');
    this.countdownBanner.textContent = text;
    this.countdownBanner.style.color = text === 'GO!' ? '#42e87d' : '#ffd43b';
  }

  public showTrickPopup(label: string, points: number): void {
    this.trickPopup.classList.remove('hazard');
    this.trickPopup.textContent = points > 0 ? `+${points} ${label}` : label;
    this.trickPopup.classList.add('show');
    if (this.trickTimeout !== null) clearTimeout(this.trickTimeout);
    this.trickTimeout = window.setTimeout(() => {
      this.trickPopup.classList.remove('show');
    }, 950);
  }

  public showHazardPopup(label: string): void {
    this.trickPopup.classList.add('hazard');
    this.trickPopup.textContent = label;
    this.trickPopup.classList.add('show');
    if (this.trickTimeout !== null) clearTimeout(this.trickTimeout);
    this.trickTimeout = window.setTimeout(() => {
      this.trickPopup.classList.remove('show');
      this.trickPopup.classList.remove('hazard');
    }, 880);
  }

  public updateRaceHud(
    rank: number,
    totalRacers: number,
    raceTime: number,
    progress: number,
    cashPicked: number,
    speedKmh: number,
    p2Info?: { rank: number; speedKmh: number },
  ): void {
    this.hudRank.textContent = String(rank);
    this.hudRankTotal.textContent = `/${totalRacers}`;
    const mins = Math.floor(raceTime / 60);
    const secs = (raceTime % 60).toFixed(1).padStart(4, '0');
    this.hudTimer.textContent = `${mins}:${secs}`;
    this.hudProgressFill.style.width = `${Math.max(2, Math.min(100, progress * 100)).toFixed(1)}%`;
    this.hudCash.textContent = `$${cashPicked}`;
    this.hudSpeed.textContent = String(Math.round(speedKmh));

    if (p2Info) {
      this.p2Rank.textContent = `${p2Info.rank}/${totalRacers}`;
      this.p2Speed.textContent = `${Math.round(p2Info.speedKmh)} km/h`;
    }
  }

  public updateRivalNameplates(
    rivals: Racer[],
    player: Racer,
    camera: THREE.PerspectiveCamera,
    viewportW: number,
    viewportH: number,
    splitScreen = false,
  ): void {
    const viewH = splitScreen ? viewportH * 0.5 : viewportH;
    const candidates: Array<{ racer: Racer; tag: HTMLDivElement; x: number; y: number; dist: number }> = [];

    for (const r of rivals) {
      const key = `${r.role}_${r.name}`;
      let tag = this.rivalTags.get(key);
      if (!tag) {
        tag = document.createElement('div');
        tag.className = 'rival-tag';
        tag.textContent = r.name;
        this.nameplatesLayer.appendChild(tag);
        this.rivalTags.set(key, tag);
      }

      const distS = r.s - player.s;
      if (distS < 0.5 || distS > 48) {
        tag.style.display = 'none';
        continue;
      }

      this.projVec.copy(r.root.position);
      this.projVec.y += r.airHeight + 2.3;
      this.projVec.project(camera);

      if (this.projVec.z > 1 || this.projVec.z < -1) {
        tag.style.display = 'none';
        continue;
      }

      const x = (this.projVec.x * 0.5 + 0.5) * viewportW;
      const y = (-this.projVec.y * 0.5 + 0.5) * viewH;

      if (x < 40 || x > viewportW - 40 || y < 56 || y > viewH - 24) {
        tag.style.display = 'none';
        continue;
      }

      candidates.push({ racer: r, tag, x, y, dist: distS });
    }

    candidates.sort((a, b) => a.dist - b.dist);
    const placed: Array<{ x: number; y: number }> = [];
    for (const c of candidates) {
      const collides = placed.some((p) => Math.abs(p.x - c.x) < 126 && Math.abs(p.y - c.y) < 28);
      if (collides || placed.length >= 4) {
        c.tag.style.display = 'none';
      } else {
        placed.push({ x: c.x, y: c.y });
        c.tag.style.display = 'block';
        c.tag.style.transform = `translate3d(${c.x.toFixed(1)}px, ${c.y.toFixed(1)}px, 0) translate(-50%, -100%)`;
      }
    }
  }

  public renderFinishScreen(result: RaceResult, save: SaveData): void {
    this.lastSave = save;
    const lvl = getLevelConfig(result.levelId);
    const modeTag = result.mode === 'friends' ? 'FRIENDS RACE' : 'OFFLINE BOTS';
    this.finishLevelNum.textContent = `LEVEL ${lvl.id} / ${TOTAL_LEVELS} · ${lvl.difficultyLabel.toUpperCase()} · ${modeTag}`;
    this.finishLevelName.textContent = lvl.name;
    this.finishTotalCash.textContent = `$${save.totalCash.toLocaleString()}`;
    this.finishPlaceTime.textContent = `${getOrdinal(result.place)} of ${result.totalRacers} · ${result.time.toFixed(2)} s`;

    this.leaderboardList.innerHTML = '';
    for (const entry of result.leaderboard) {
      const row = document.createElement('div');
      row.className = `lb-row${entry.isPlayer ? ' is-player' : ''}`;
      const posClass = entry.place <= 3 ? ` p${entry.place}` : '';
      const timeStr = `${entry.projected ? '~' : ''}${entry.time.toFixed(2)}s`;
      const roleLabel =
        entry.role === 'p1'
          ? 'P1'
          : entry.role === 'p2'
            ? 'P2'
            : entry.role === 'friend'
              ? 'FRIEND'
              : 'BOT';
      row.innerHTML = `
        <span class="lb-pos${posClass}">${entry.place}</span>
        <span>${entry.name}</span>
        <span class="role-pill role-${entry.role}">${roleLabel}</span>
        <span class="lb-time">${timeStr}</span>
      `;
      this.leaderboardList.appendChild(row);
    }

    this.earnPlaceLabel.textContent = `🏁 ${getOrdinal(result.place)} place`;
    this.earnPlaceVal.textContent = `+$${result.placeReward}`;
    this.earnTricksLabel.textContent = `⭐ Tricks ${result.trickPoints}`;
    this.earnTricksVal.textContent = `+$${result.trickBonusCash}`;
    this.earnCashVal.textContent = `+$${result.cashPickedUp}`;
    this.earnTotalVal.textContent = `+$${result.totalEarned}`;

    const nextBike = BIKE_STYLES.find((b) => save.racesCompleted < b.unlockRaces) ?? BIKE_STYLES[BIKE_STYLES.length - 1];
    const target = Math.max(1, nextBike.unlockRaces);
    const current = Math.min(target, save.racesCompleted);
    const allUnlocked = save.racesCompleted >= BIKE_STYLES[BIKE_STYLES.length - 1].unlockRaces;

    this.unlockBikeName.textContent = allUnlocked
      ? `🚲 ALL BIKES UNLOCKED!`
      : `🚲 ${nextBike.name.toUpperCase()} · AT ${target} RACES`;
    this.unlockBikeCount.textContent = `${current}/${target}`;

    const segCount = Math.min(10, target);
    const filledSegs = Math.round((current / target) * segCount);
    this.unlockSegments.innerHTML = '';
    this.unlockSegments.style.gridTemplateColumns = `repeat(${segCount}, 1fr)`;
    for (let i = 0; i < segCount; i++) {
      const seg = document.createElement('div');
      seg.className = `unlock-seg${i < filledSegs ? ' filled' : ''}`;
      this.unlockSegments.appendChild(seg);
    }

    const isLastLevel = result.levelId >= TOTAL_LEVELS;
    if (isLastLevel) {
      this.finishUnlockBanner.textContent = `🏆 ALL ${TOTAL_LEVELS} LEVELS COMPLETE! GRAND CHAMPION!`;
      this.finishUnlockBanner.classList.remove('hidden');
      this.nextBtn.textContent = 'TOUR COMPLETE · LEVEL 1';
    } else if (result.newlyUnlockedLevel) {
      this.finishUnlockBanner.textContent = `🔓 LEVEL ${result.newlyUnlockedLevel} UNLOCKED!`;
      this.finishUnlockBanner.classList.remove('hidden');
      this.nextBtn.textContent = `PLAY LEVEL ${result.levelId + 1} ▶`;
    } else {
      this.finishUnlockBanner.classList.add('hidden');
      this.nextBtn.textContent = `NEXT · LEVEL ${result.levelId + 1} ▶`;
    }
  }
}
