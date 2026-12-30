import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadState, saveState, registerAutoSave } from '@pillowfort/web-kit/platform';
import {
  BIKE_STYLES,
  DEFAULT_SAVE,
  TOTAL_LEVELS,
  createProceduralRivalProfile,
  getLevelConfig,
  getPlaceReward,
} from './levels';
import { RaceTrack, type PropTemplates } from './track';
import { Racer, type PlayerInputState } from './racer';
import { RushAudio } from './audio';
import { RushUI } from './ui';
import { RoomSyncManager } from './roomSync';
import { warmupShaders } from './shaderWarmup';
import { MotionBlurPipeline } from './motionBlur';
import type {
  GameMode,
  GameScreen,
  HazardType,
  LeaderboardEntry,
  LobbyEntry,
  RaceResult,
  RoomStateSnapshot,
  SaveData,
  WeatherKind,
} from './types';

const SAVE_KEY = 'bicycle_rush_save_v1';

const DEFAULT_FRIEND_NAMES = ['Alex', 'Maya', 'Sam', 'Chloe', 'Liam', 'Zoe', 'Noah', 'Ruby', 'Leo', 'Freya', 'Oscar', 'Isla'];
const FRIEND_SHIRT_COLORS = ['#38bdf8', '#a3e635', '#f59e0b', '#c084fc', '#2dd4bf', '#fb7185', '#facc15', '#60a5fa'];
const FRIEND_FRAME_COLORS = ['#06b6d4', '#10b981', '#f97316', '#8b5cf6', '#ec4899', '#ef4444', '#eab308', '#3b82f6'];

const RAIN_COUNT = 420;

class BicycleRushGame {
  private readonly canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly camera2: THREE.PerspectiveCamera;
  private readonly motionBlur: MotionBlurPipeline;
  private readonly timer = new THREE.Timer();
  private readonly audio = new RushAudio();
  private readonly ui: RushUI;
  private readonly roomSync: RoomSyncManager;

  // Lighting, Atmosphere & Dynamic Weather (constant light count for zero shader recompiles)
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly rimLight: THREE.DirectionalLight;
  private readonly playerTorchSpot: THREE.SpotLight;
  private readonly rivalTorchSpot: THREE.SpotLight;
  private readonly carSpotA: THREE.SpotLight;
  private readonly carSpotB: THREE.SpotLight;
  private readonly skyMat: THREE.ShaderMaterial;
  private readonly skyDome: THREE.Mesh;
  private readonly sunMesh: THREE.Mesh;
  private readonly rainLines: THREE.LineSegments;
  private readonly rainMat: THREE.LineBasicMaterial;
  private readonly rainOffsets: Float32Array;
  private readonly rainPositions: Float32Array;

  // Weather interpolation state
  private currentWeather: WeatherKind = 'clear';
  private forcedWeather: WeatherKind | null = null;
  private rainStrength = 0;
  private torchBoostFactor = 0.75;
  private readonly targetZenith = new THREE.Color();
  private readonly targetHorizon = new THREE.Color();
  private readonly targetGround = new THREE.Color();
  private readonly targetFogCol = new THREE.Color();
  private readonly targetHemiSky = new THREE.Color();
  private readonly targetHemiGround = new THREE.Color();
  private readonly targetSunCol = new THREE.Color();
  private readonly targetSunDiscCol = new THREE.Color();

  // Loaded templates
  private cyclistTemplate: THREE.Object3D | null = null;
  private propTemplates: PropTemplates | null = null;

  // Active level & entities
  private track: RaceTrack | null = null;
  private player: Racer | null = null;
  private player2: Racer | null = null;
  private rivals: Racer[] = [];
  private allRacers: Racer[] = [];
  private particlePool: Array<{ mesh: THREE.Mesh; vel: THREE.Vector3; life: number }> = [];

  // Mode & Lobby state
  private gameMode: GameMode = 'bots';
  private botCount = 8;
  private hasLocalP2 = false;
  private lobbyEntries: LobbyEntry[] = [];
  private nextFriendSeq = 1;
  private nextBotSeq = 1;

  // Game state
  private save: SaveData = structuredClone(DEFAULT_SAVE);
  private screen: GameScreen = 'title';
  private currentLevelId = 1;
  private countdownTimer = 0;
  private lastCountdownStep = -1;
  private raceTime = 0;
  private cashPickedUp = 0;
  private trickPoints = 0;
  private hazardHits = 0;
  private barrierStops = 0;
  private carHits = 0;
  private crashes = 0;
  private paused = false;
  private elapsed = 0;
  private cameraShake = 0;
  private camera2Shake = 0;
  private blurStrength1 = 0;
  private blurBoost1 = 0;
  private blurStrength2 = 0;
  private blurBoost2 = 0;
  private camPos = new THREE.Vector3();
  private camLook = new THREE.Vector3();
  private cam2Pos = new THREE.Vector3();
  private cam2Look = new THREE.Vector3();

  // Inputs
  private readonly keys = new Set<string>();
  private touchLeft = false;
  private touchRight = false;
  private touchBrake = false;
  private dragSteer = 0;
  private dragPointerId: number | null = null;
  private dragStartX = 0;
  private hopQueued = false;
  private p2HopQueued = false;
  private prevGamepadHop = false;

  private readonly tmpVecA = new THREE.Vector3();
  private readonly tmpVecB = new THREE.Vector3();
  private readonly tmpVecC = new THREE.Vector3();
  private readonly tmpSample = {
    position: new THREE.Vector3(),
    tangent: new THREE.Vector3(),
    right: new THREE.Vector3(),
    up: new THREE.Vector3(),
  };

  constructor() {
    const isMobileGpu =
      window.matchMedia?.('(pointer: coarse)').matches ||
      'ontouchstart' in window ||
      /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: !isMobileGpu,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobileGpu ? 1 : 1.5));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.AgXToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.2, 1150);
    this.camera2 = new THREE.PerspectiveCamera(62, window.innerWidth / (window.innerHeight * 0.5), 0.2, 1150);
    this.motionBlur = new MotionBlurPipeline(this.renderer, this.scene, this.camera);
    this.scene.fog = new THREE.Fog('#8ecdb2', 115, 390);

    // 3-point world lighting rig
    this.hemiLight = new THREE.HemisphereLight('#d2f5e3', '#2f5e2a', 1.4);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#fff2d6', 2.35);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(isMobileGpu ? 512 : 1024, isMobileGpu ? 512 : 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 120;
    const d = 34;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight('#7ce8ff', 0.55);
    this.rimLight.position.set(-20, 14, 18);
    this.scene.add(this.rimLight);

    // 4 pooled SpotLights for bicycle torchlights & car headlights (always visible=true; modulate intensity only!)
    const makeHeadSpot = (color: number, dist: number, angle: number): THREE.SpotLight => {
      const spot = new THREE.SpotLight(color, 0, dist, angle, 0.55, 1.5);
      spot.castShadow = false;
      this.scene.add(spot);
      this.scene.add(spot.target);
      return spot;
    };
    this.playerTorchSpot = makeHeadSpot(0xfff4c2, 46, 0.50);
    this.rivalTorchSpot = makeHeadSpot(0xfff4c2, 36, 0.44);
    this.carSpotA = makeHeadSpot(0xfff8dc, 52, 0.52);
    this.carSpotB = makeHeadSpot(0xfff8dc, 52, 0.52);

    // Atmospheric gradient sky dome (follows focus so it never clips on long tracks!)
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uZenith: { value: new THREE.Color('#1d6f96') },
        uHorizon: { value: new THREE.Color('#9fe2c4') },
        uGround: { value: new THREE.Color('#1b3d2b') },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uZenith;
        uniform vec3 uHorizon;
        uniform vec3 uGround;
        varying vec3 vDir;
        void main() {
          float h = clamp(vDir.y, -1.0, 1.0);
          vec3 col = h >= 0.0
            ? mix(uHorizon, uZenith, pow(max(h, 0.0001), 0.55))
            : mix(uHorizon, uGround, pow(max(-h, 0.0001), 0.45));
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(860, 24, 16), this.skyMat);
    this.skyDome.frustumCulled = false;
    this.scene.add(this.skyDome);

    // Glowing sun / moon disc
    const sunGeo = new THREE.SphereGeometry(28, 16, 12);
    const sunMat = new THREE.MeshBasicMaterial({ color: '#fff5b8', fog: false });
    this.sunMesh = new THREE.Mesh(sunGeo, sunMat);
    this.scene.add(this.sunMesh);

    // Lightweight 3D Rain streaks (pre-allocated LineSegments, opacity modulated smoothly)
    this.rainOffsets = new Float32Array(RAIN_COUNT * 3);
    this.rainPositions = new Float32Array(RAIN_COUNT * 6);
    for (let i = 0; i < RAIN_COUNT; i++) {
      this.rainOffsets[i * 3] = (Math.random() - 0.5) * 44;
      this.rainOffsets[i * 3 + 1] = Math.random() * 24;
      this.rainOffsets[i * 3 + 2] = (Math.random() - 0.5) * 44;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    this.rainMat = new THREE.LineBasicMaterial({
      color: 0xcbe8ff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.rainLines = new THREE.LineSegments(rainGeo, this.rainMat);
    this.rainLines.frustumCulled = false;
    this.scene.add(this.rainLines);

    // Pooled sparkle particles for cash pickups, tricks, and crash impacts
    const partGeo = new THREE.OctahedronGeometry(0.18, 0);
    const partMat = new THREE.MeshBasicMaterial({ color: '#ffe047' });
    for (let i = 0; i < 48; i++) {
      const m = new THREE.Mesh(partGeo, partMat);
      m.visible = false;
      this.scene.add(m);
      this.particlePool.push({ mesh: m, vel: new THREE.Vector3(), life: 0 });
    }

    this.roomSync = new RoomSyncManager({
      onRoomUpdated: (snapshot) => this.handleRemoteRoomUpdated(snapshot),
      onRaceStarted: (levelId, snapshot) => this.handleRemoteRaceStarted(levelId, snapshot),
      onRoomClosed: (reason) => this.handleRemoteRoomClosed(reason),
    });

    this.initDefaultLobby();

    this.ui = new RushUI({
      onStartRace: (lvlId) => this.startRace(lvlId, false),
      onSelectLevel: (lvlId) => {
        this.audio.stopBgm();
        this.audio.playClick();
        const maxUnlocked = Math.max(1, Math.min(TOTAL_LEVELS, this.save.highestLevelUnlocked));
        const clamped = Math.max(1, Math.min(maxUnlocked, Math.floor(lvlId)));
        this.currentLevelId = clamped;
        if (this.roomSync.roomCode && this.roomSync.isHost) {
          this.roomSync.updateHostRoom(this.lobbyEntries, clamped);
        }
        this.buildLevelScene(clamped);
        this.ui.renderTitleMeta(this.save, this.currentLevelId);
        this.refreshModeUI();
        this.syncGameHandle();
      },
      onSelectRoomLevel: (lvlId) => {
        if (this.screen === 'title') {
          this.audio.stopBgm();
        }
        this.audio.playClick();
        if (!this.roomSync.isHost) return;
        const maxUnlocked = Math.max(1, Math.min(TOTAL_LEVELS, this.save.highestLevelUnlocked));
        const clamped = Math.max(1, Math.min(maxUnlocked, Math.floor(lvlId)));
        this.currentLevelId = clamped;
        this.roomSync.updateHostRoom(this.lobbyEntries, clamped);
        if (this.cyclistTemplate && this.propTemplates && this.screen === 'title') {
          this.buildLevelScene(clamped);
        }
        this.ui.renderTitleMeta(this.save, this.currentLevelId);
        this.refreshModeUI();
        this.syncGameHandle();
      },
      onSelectBike: (bikeId) => {
        this.audio.playClick();
        this.save.selectedBikeId = bikeId;
        const style = BIKE_STYLES.find((b) => b.id === bikeId) ?? BIKE_STYLES[0];
        this.player?.applyBikeStyle(style);
        this.ui.renderTitleMeta(this.save, this.currentLevelId);
        void saveState(SAVE_KEY, this.save);
      },
      onSelectMode: (mode) => {
        this.audio.playClick();
        this.gameMode = mode;
        this.refreshModeUI();
        if (this.cyclistTemplate && this.propTemplates && this.screen === 'title') {
          this.buildLevelScene(this.currentLevelId);
        }
        this.syncGameHandle();
      },
      onSetBotCount: (count) => {
        this.audio.playClick();
        this.botCount = Math.max(1, Math.floor(count));
        this.refreshModeUI();
        if (this.cyclistTemplate && this.propTemplates && this.screen === 'title') {
          this.buildLevelScene(this.currentLevelId);
        }
        this.syncGameHandle();
      },
      onCreateRoom: (playerName) => {
        this.audio.playClick();
        this.gameMode = 'friends';
        this.hasLocalP2 = false;
        const snap = this.roomSync.createRoom(playerName, this.currentLevelId);
        this.lobbyEntries = this.roomSync.toLocalRoster(snap);
        this.refreshModeUI();
        if (this.cyclistTemplate && this.propTemplates && this.screen === 'title') {
          this.buildLevelScene(this.currentLevelId);
        }
        this.syncGameHandle();
      },
      onJoinRoom: async (code, playerName) => {
        this.audio.playClick();
        const res = await this.roomSync.joinRoom(code, playerName);
        if (!res.ok) {
          return { ok: false, error: res.error };
        }
        this.gameMode = 'friends';
        this.hasLocalP2 = false;
        this.currentLevelId = Math.max(1, Math.min(TOTAL_LEVELS, res.snapshot.levelId));
        this.lobbyEntries = this.roomSync.toLocalRoster(res.snapshot);
        this.ui.renderTitleMeta(this.save, this.currentLevelId);
        this.refreshModeUI();
        if (this.cyclistTemplate && this.propTemplates && this.screen === 'title') {
          this.buildLevelScene(this.currentLevelId);
        }
        this.syncGameHandle();
        return { ok: true };
      },
      onLeaveRoom: () => {
        this.audio.playClick();
        this.roomSync.leaveRoom(true);
        this.hasLocalP2 = false;
        this.initDefaultLobby();
        this.ui.setLobbyStatus('', false);
        this.refreshModeUI();
        if (this.cyclistTemplate && this.propTemplates && this.screen === 'title') {
          this.buildLevelScene(this.currentLevelId);
        }
        this.syncGameHandle();
      },
      onAddFriend: (name) => {
        this.audio.playClick();
        if (this.roomSync.roomCode && !this.roomSync.isHost) return;
        this.addFriendToLobby(name);
        if (this.roomSync.roomCode && this.roomSync.isHost) {
          this.roomSync.updateHostRoom(this.lobbyEntries, this.currentLevelId);
        }
        this.refreshModeUI();
        if (this.cyclistTemplate && this.propTemplates && this.screen === 'title') {
          this.buildLevelScene(this.currentLevelId);
        }
        this.syncGameHandle();
      },
      onFillBots: () => {
        this.audio.playClick();
        if (this.roomSync.roomCode && !this.roomSync.isHost) return;
        const needed = this.lobbyEntries.length < 8 ? 8 - this.lobbyEntries.length : 3;
        for (let i = 0; i < needed; i++) {
          this.addBotToLobby();
        }
        if (this.roomSync.roomCode && this.roomSync.isHost) {
          this.roomSync.updateHostRoom(this.lobbyEntries, this.currentLevelId);
        }
        this.refreshModeUI();
        if (this.cyclistTemplate && this.propTemplates && this.screen === 'title') {
          this.buildLevelScene(this.currentLevelId);
        }
        this.syncGameHandle();
      },
      onRemoveLobbyEntry: (id) => {
        this.audio.playClick();
        if (this.roomSync.roomCode && !this.roomSync.isHost) return;
        const entry = this.lobbyEntries.find((e) => e.id === id);
        if (!entry || entry.role === 'p1') return;
        if (entry.role === 'p2') this.hasLocalP2 = false;
        this.lobbyEntries = this.lobbyEntries.filter((e) => e.id !== id);
        if (this.roomSync.roomCode && this.roomSync.isHost) {
          this.roomSync.updateHostRoom(this.lobbyEntries, this.currentLevelId);
        }
        this.refreshModeUI();
        if (this.cyclistTemplate && this.propTemplates && this.screen === 'title') {
          this.buildLevelScene(this.currentLevelId);
        }
        this.syncGameHandle();
      },
      onToggleLocalP2: () => {
        this.audio.playClick();
        if (this.roomSync.roomCode && !this.roomSync.isHost) return;
        this.toggleLocalP2();
        if (this.roomSync.roomCode && this.roomSync.isHost) {
          this.roomSync.updateHostRoom(this.lobbyEntries, this.currentLevelId);
        }
        this.refreshModeUI();
        if (this.cyclistTemplate && this.propTemplates && this.screen === 'title') {
          this.buildLevelScene(this.currentLevelId);
        }
        this.syncGameHandle();
      },
      onToggleMute: () => this.audio.toggleMute(),
      onToggleAutoPedal: () => {
        this.audio.playClick();
        this.save.autoPedal = !this.save.autoPedal;
        void saveState(SAVE_KEY, this.save);
        return this.save.autoPedal;
      },
      onNextLevel: () => {
        this.audio.playClick();
        const nextId = this.currentLevelId >= TOTAL_LEVELS ? 1 : this.currentLevelId + 1;
        this.startRace(nextId, false);
      },
      onReplay: () => {
        this.audio.playClick();
        this.startRace(this.currentLevelId, false);
      },
      onBackToLevels: () => {
        this.audio.playClick();
        this.returnToTitle();
      },
    });

    this.refreshModeUI();
    this.bindInputs();
    this.handleResize();
    window.addEventListener('resize', () => this.handleResize());
    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.paused = true;
      this.audio.setPaused(true);
    });
    this.canvas.addEventListener('webglcontextrestored', () => {
      this.paused = false;
      this.audio.setPaused(false);
    });
    window.addEventListener('pagehide', () => {
      this.audio.stopBgm();
    });
    document.addEventListener('visibilitychange', () => {
      const hidden = document.visibilityState === 'hidden';
      this.paused = hidden;
      this.audio.setPaused(hidden);
      if (hidden) {
        this.touchLeft = false;
        this.touchRight = false;
        this.touchBrake = false;
        this.dragPointerId = null;
        this.dragSteer = 0;
        document.querySelectorAll('.touch-btn.pressed').forEach((el) => el.classList.remove('pressed'));
      }
    });

    this.exposeGameHandle();
    void this.boot();
  }

  private handleRemoteRoomUpdated(snapshot: RoomStateSnapshot): void {
    this.lobbyEntries = this.roomSync.toLocalRoster(snapshot);
    this.currentLevelId = Math.max(1, Math.min(TOTAL_LEVELS, snapshot.levelId));
    this.ui.renderTitleMeta(this.save, this.currentLevelId);
    this.refreshModeUI();
    if (this.cyclistTemplate && this.propTemplates && this.screen === 'title') {
      this.buildLevelScene(this.currentLevelId);
    }
    this.syncGameHandle();
  }

  private handleRemoteRaceStarted(levelId: number, snapshot: RoomStateSnapshot): void {
    this.gameMode = 'friends';
    this.lobbyEntries = this.roomSync.toLocalRoster(snapshot);
    this.currentLevelId = Math.max(1, Math.min(TOTAL_LEVELS, levelId));
    this.ui.closeLobbyModal();
    this.startRace(this.currentLevelId, true);
  }

  private handleRemoteRoomClosed(reason: string): void {
    this.hasLocalP2 = false;
    this.initDefaultLobby();
    this.ui.setLobbyStatus(reason, false);
    this.refreshModeUI();
    if (this.cyclistTemplate && this.propTemplates && this.screen === 'title') {
      this.buildLevelScene(this.currentLevelId);
    }
    this.syncGameHandle();
  }

  private initDefaultLobby(): void {
    this.lobbyEntries = [
      {
        id: 'p1',
        name: 'You',
        role: 'p1',
        shirtColor: '#f0297a',
        frameColor: '#14b8c2',
        accentColor: '#facc15',
        helmetColor: '#f7f8fc',
      },
    ];
    for (let i = 0; i < 5; i++) {
      this.addFriendToLobby(DEFAULT_FRIEND_NAMES[i]);
    }
  }

  private addFriendToLobby(rawName: string): void {
    const idx = this.nextFriendSeq++;
    const defaultName =
      idx <= DEFAULT_FRIEND_NAMES.length
        ? DEFAULT_FRIEND_NAMES[idx - 1]
        : `Friend_${idx}`;
    const name = rawName.trim() || defaultName;
    this.lobbyEntries.push({
      id: `friend_${idx}_${Date.now()}`,
      name,
      role: 'friend',
      shirtColor: FRIEND_SHIRT_COLORS[idx % FRIEND_SHIRT_COLORS.length],
      frameColor: FRIEND_FRAME_COLORS[idx % FRIEND_FRAME_COLORS.length],
      accentColor: '#ffffff',
      helmetColor: idx % 2 === 0 ? '#ffffff' : '#ffd43b',
    });
  }

  private addBotToLobby(): void {
    const idx = this.nextBotSeq++;
    const prof = createProceduralRivalProfile(idx + 10, 8.5);
    this.lobbyEntries.push({
      id: `bot_${idx}_${Date.now()}`,
      name: prof.name,
      role: 'bot',
      shirtColor: prof.shirtColor,
      frameColor: prof.frameColor,
      accentColor: prof.accentColor,
      helmetColor: prof.helmetColor,
    });
  }

  private toggleLocalP2(): void {
    if (this.hasLocalP2) {
      this.hasLocalP2 = false;
      this.lobbyEntries = this.lobbyEntries.filter((e) => e.role !== 'p2');
    } else {
      this.hasLocalP2 = true;
      const p2Entry: LobbyEntry = {
        id: 'p2',
        name: 'Player 2',
        role: 'p2',
        shirtColor: '#0ea5e9',
        frameColor: '#ff7b29',
        accentColor: '#38f2e6',
        helmetColor: '#ffd43b',
      };
      // Insert right after P1
      this.lobbyEntries.splice(1, 0, p2Entry);
    }
  }

  private refreshModeUI(): void {
    this.ui.renderModeBar(this.gameMode, this.botCount, {
      roomCode: this.roomSync.roomCode,
      isHost: this.roomSync.isHost,
      levelId: this.currentLevelId,
      entries: this.lobbyEntries,
      hasLocalP2: this.hasLocalP2,
    });
  }

  private async boot(): Promise<void> {
    const loaded = await loadState<Partial<SaveData>>(SAVE_KEY, DEFAULT_SAVE);
    const highestUnlocked = Number.isFinite(loaded.highestLevelUnlocked)
      ? Math.max(1, Math.min(TOTAL_LEVELS, Math.floor(loaded.highestLevelUnlocked!)))
      : DEFAULT_SAVE.highestLevelUnlocked;

    this.save = {
      ...structuredClone(DEFAULT_SAVE),
      ...loaded,
      totalCash: Number.isFinite(loaded.totalCash) ? loaded.totalCash! : 0,
      racesCompleted: Number.isFinite(loaded.racesCompleted) ? loaded.racesCompleted! : 0,
      highestLevelUnlocked: highestUnlocked,
      bestTimes: loaded.bestTimes && typeof loaded.bestTimes === 'object' ? loaded.bestTimes : {},
      autoPedal: typeof loaded.autoPedal === 'boolean' ? loaded.autoPedal : this.ui.isTouchDevice,
    };
    this.currentLevelId = Math.max(1, Math.min(TOTAL_LEVELS, this.save.highestLevelUnlocked));

    this.ui.setMuteIcon(this.audio.isMuted());
    this.ui.setAutoPedalState(this.save.autoPedal);
    this.ui.renderTitleMeta(this.save, this.currentLevelId);

    registerAutoSave(() => ({ [SAVE_KEY]: this.save }), { intervalMs: 12000 });

    const loader = new GLTFLoader();
    const [cyclistGltf, propsGltf, biomeGltf] = await Promise.all([
      loader.loadAsync('assets/models/cyclist_bike.glb'),
      loader.loadAsync('assets/models/tropical_props.glb'),
      loader.loadAsync('assets/models/biome_props.glb'),
    ]);

    this.cyclistTemplate = cyclistGltf.scene;
    const pRoot = propsGltf.scene;
    const bRoot = biomeGltf.scene;
    this.propTemplates = {
      palm: pRoot.getObjectByName('PalmTree')!,
      tent: pRoot.getObjectByName('BeachTent')!,
      rock: pRoot.getObjectByName('Rock')!,
      hut: pRoot.getObjectByName('TikiHut')!,
      post: pRoot.getObjectByName('FencePost')!,
      ramp: pRoot.getObjectByName('JumpRamp')!,
      cash: pRoot.getObjectByName('CashBundle')!,
      car: bRoot.getObjectByName('TrafficCar')!,
      truck: bRoot.getObjectByName('TrafficTruck')!,
      pine: bRoot.getObjectByName('PineTree')!,
      leafy: bRoot.getObjectByName('LeafyTree')!,
      log: bRoot.getObjectByName('FallenLog')!,
      streetlight: bRoot.getObjectByName('Streetlight')!,
      skyscraperA: bRoot.getObjectByName('SkyscraperA')!,
      skyscraperB: bRoot.getObjectByName('SkyscraperB')!,
      boulder: bRoot.getObjectByName('MountainBoulder')!,
    };

    this.buildLevelScene(this.currentLevelId);

    await warmupShaders({
      renderer: this.renderer,
      scene: this.scene,
      camera: this.camera,
      composer: this.motionBlur.composer,
    });
    this.ui.markReady();

    this.timer.reset();
    requestAnimationFrame((t) => this.loop(t));
  }

  private buildLevelScene(levelId: number): void {
    const level = getLevelConfig(levelId);
    this.currentLevelId = level.id;
    this.forcedWeather = null;
    this.currentWeather = level.weatherStages[0] ?? 'clear';
    this.rainStrength = this.currentWeather === 'rain' ? 1 : 0;
    this.rainMat.opacity = this.rainStrength * 0.55;
    this.ui.setWeatherBadge(this.currentWeather);

    if (this.track) {
      this.scene.remove(this.track.group);
      this.track.dispose();
    }
    for (const r of this.allRacers) {
      this.scene.remove(r.root);
    }
    this.ui.clearNameplates();
    this.player = null;
    this.player2 = null;
    this.rivals = [];
    this.allRacers = [];

    // Update atmosphere & lighting immediately for this level's starting weather
    this.applyWeatherImmediate(level, this.currentWeather);

    this.track = new RaceTrack(level, this.propTemplates!);
    this.scene.add(this.track.group);

    const bikeStyle = BIKE_STYLES.find((b) => b.id === this.save.selectedBikeId) ?? BIKE_STYLES[0];

    // Spawn Player 1 (white helmet, pink shirt, dark shorts, selected bike colours)
    const p1Entry = this.gameMode === 'friends' ? this.lobbyEntries.find((e) => e.role === 'p1') : undefined;
    this.player = new Racer(
      p1Entry?.name || 'You',
      true,
      this.cyclistTemplate!,
      {
        frameColor: bikeStyle.frameColor,
        accentColor: bikeStyle.accentColor,
        shirtColor: '#f0297a',
        shortsColor: '#382447',
        helmetColor: '#f7f8fc',
        hairColor: '#73381c',
        skinColor: '#e8ad8a',
      },
      null,
      'p1',
      true,
    );
    this.scene.add(this.player.root);

    const packRacers: Racer[] = [];

    if (this.gameMode === 'bots') {
      for (let i = 0; i < this.botCount; i++) {
        const prof = createProceduralRivalProfile(i, level.roadHalfWidth);
        const rival = new Racer(
          prof.name,
          false,
          this.cyclistTemplate!,
          {
            frameColor: prof.frameColor,
            accentColor: prof.accentColor,
            shirtColor: prof.shirtColor,
            shortsColor: prof.shortsColor,
            helmetColor: prof.helmetColor,
            hairColor: prof.hairColor,
            skinColor: prof.skinColor,
          },
          prof,
          'bot',
          i < 12,
        );
        this.scene.add(rival.root);
        packRacers.push(rival);
      }
    } else {
      let friendIdx = 0;
      for (const entry of this.lobbyEntries) {
        if (entry.role === 'p1') continue;
        if (entry.role === 'p2') {
          this.player2 = new Racer(
            entry.name,
            true,
            this.cyclistTemplate!,
            {
              frameColor: entry.frameColor,
              accentColor: entry.accentColor,
              shirtColor: entry.shirtColor,
              shortsColor: '#1e293b',
              helmetColor: entry.helmetColor,
              hairColor: '#3b2416',
              skinColor: '#e8ad8a',
            },
            null,
            'p2',
            true,
          );
          this.scene.add(this.player2.root);
        } else {
          const prof = createProceduralRivalProfile(friendIdx, level.roadHalfWidth, entry.name, {
            shirtColor: entry.shirtColor,
            frameColor: entry.frameColor,
            accentColor: entry.accentColor,
            helmetColor: entry.helmetColor,
          });
          const friendRacer = new Racer(
            entry.name,
            false,
            this.cyclistTemplate!,
            {
              frameColor: prof.frameColor,
              accentColor: prof.accentColor,
              shirtColor: prof.shirtColor,
              shortsColor: prof.shortsColor,
              helmetColor: prof.helmetColor,
              hairColor: prof.hairColor,
              skinColor: prof.skinColor,
            },
            prof,
            entry.role === 'bot' ? 'bot' : 'friend',
            friendIdx < 12,
          );
          this.scene.add(friendRacer.root);
          packRacers.push(friendRacer);
          friendIdx++;
        }
      }
    }

    this.rivals = packRacers;
    this.allRacers = this.player2 ? [this.player, this.player2, ...this.rivals] : [this.player, ...this.rivals];

    const perRow = Math.max(4, Math.min(7, Math.floor((level.roadHalfWidth * 2 - 2.2) / 2.3)));
    const usableSpan = Math.max(2.6, level.roadHalfWidth * 2 - 2.8);
    const totalCount = this.allRacers.length;
    const totalRows = Math.ceil(totalCount / perRow);
    const rowStep = 2.7;
    const startFrontS = Math.min(22 + Math.max(0, totalRows - 2) * rowStep, 66);

    const orderedGrid: Racer[] = [];
    const frontRivals = Math.min(this.rivals.length, perRow);
    for (let i = 0; i < frontRivals; i++) orderedGrid.push(this.rivals[i]);
    orderedGrid.push(this.player);
    if (this.player2) orderedGrid.push(this.player2);
    for (let i = frontRivals; i < this.rivals.length; i++) orderedGrid.push(this.rivals[i]);

    for (let idx = 0; idx < orderedGrid.length; idx++) {
      const row = Math.floor(idx / perRow);
      const col = idx % perRow;
      const inThisRow = Math.min(perRow, orderedGrid.length - row * perRow);
      const frac = inThisRow <= 1 ? 0 : (col / (inThisRow - 1)) * 2 - 1;
      const stagger = (row % 2) * 0.45 - 0.22;
      const lat = Math.max(
        -(level.roadHalfWidth - 1.2),
        Math.min(level.roadHalfWidth - 1.2, frac * (usableSpan * 0.46) + stagger),
      );
      const slotS = Math.max(2.5, startFrontS - row * rowStep);
      orderedGrid[idx].resetForRace(slotS, lat, this.track);
      orderedGrid[idx].setTorchIntensity(this.torchBoostFactor);
    }

    this.track.setLightBeamIntensity(this.torchBoostFactor);
    this.updateHeadlightsAndTorches();
    this.updateCameraForRacer(this.player, this.camera, this.camPos, this.camLook, 1.0, true, 0);
    if (this.player2) {
      this.updateCameraForRacer(this.player2, this.camera2, this.cam2Pos, this.cam2Look, 1.0, true, 0);
    }
  }

  public startRace(levelId: number, fromRemoteSync = false, bypassUnlock = false): void {
    const maxAllowed =
      fromRemoteSync || bypassUnlock
        ? TOTAL_LEVELS
        : Math.max(1, Math.min(TOTAL_LEVELS, this.save.highestLevelUnlocked));
    const clamped = Math.max(1, Math.min(maxAllowed, Math.floor(levelId)));
    const levelCfg = getLevelConfig(clamped);

    this.audio.stopBgm();
    this.audio.unlock();
    this.audio.playClick();

    if (this.gameMode === 'friends' && this.roomSync.roomCode && this.roomSync.isHost && !fromRemoteSync) {
      this.roomSync.broadcastRaceStart(clamped);
    }

    this.buildLevelScene(clamped);
    this.screen = 'countdown';
    this.countdownTimer = 2.7;
    this.lastCountdownStep = -1;
    this.raceTime = 0;
    this.cashPickedUp = 0;
    this.trickPoints = 0;
    this.hazardHits = 0;
    this.barrierStops = 0;
    this.carHits = 0;
    this.crashes = 0;
    this.blurStrength1 = 0;
    this.blurBoost1 = 0;
    this.blurStrength2 = 0;
    this.blurBoost2 = 0;
    this.hopQueued = false;
    this.p2HopQueued = false;

    this.audio.startBgm(levelCfg.biomeKind, clamped);

    const split = this.player2 !== null;
    this.ui.setScreen('countdown', this.currentLevelId, split);
    this.ui.updateRaceHud(
      this.computeRacerRank(this.player!),
      this.allRacers.length,
      0,
      0,
      0,
      0,
      this.player2 ? { rank: this.computeRacerRank(this.player2), speedKmh: 0 } : undefined,
    );
    this.syncGameHandle();
  }

  private returnToTitle(): void {
    this.audio.stopBgm();
    this.screen = 'title';
    this.blurStrength1 = 0;
    this.blurBoost1 = 0;
    this.blurStrength2 = 0;
    this.blurBoost2 = 0;
    if (this.roomSync.roomCode && this.roomSync.isHost) {
      this.roomSync.setRoomStatusLobby();
    }
    this.buildLevelScene(this.currentLevelId);
    this.ui.setScreen('title', this.currentLevelId, false);
    this.ui.renderTitleMeta(this.save, this.currentLevelId);
    this.refreshModeUI();
    this.syncGameHandle();
  }

  private bindInputs(): void {
    window.addEventListener('keydown', (e) => {
      // Allow typing normally in lobby input field
      if (document.activeElement instanceof HTMLInputElement) return;

      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      if (!this.keys.has(e.code)) {
        if (e.code === 'Space' || e.code === 'KeyE') {
          this.hopQueued = true;
        }
        if (e.code === 'Enter' || e.code === 'ShiftRight') {
          this.p2HopQueued = true;
        }
      }
      this.keys.add(e.code);
      if (this.screen === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
        if (!this.ui.isAnyModalOpen() && document.getElementById('start-btn')?.dataset.gate === 'ready') {
          this.startRace(this.currentLevelId);
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    const bindHoldBtn = (id: string, setter: (v: boolean) => void) => {
      const btn = document.getElementById(id);
      if (!btn) return;
      const activePointers = new Set<number>();
      const down = (e: PointerEvent) => {
        e.preventDefault();
        this.audio.unlock();
        activePointers.add(e.pointerId);
        try {
          btn.setPointerCapture?.(e.pointerId);
        } catch {
          // Ignore unsupported capture errors.
        }
        btn.classList.add('pressed');
        setter(true);
      };
      const up = (e: PointerEvent) => {
        e.preventDefault();
        activePointers.delete(e.pointerId);
        if (activePointers.size === 0) {
          btn.classList.remove('pressed');
          setter(false);
        }
      };
      btn.addEventListener('pointerdown', down);
      btn.addEventListener('pointerup', up);
      btn.addEventListener('pointercancel', up);
      btn.addEventListener('lostpointercapture', up);
    };

    bindHoldBtn('touch-left', (v) => (this.touchLeft = v));
    bindHoldBtn('touch-right', (v) => (this.touchRight = v));
    bindHoldBtn('touch-brake', (v) => (this.touchBrake = v));

    const trickBtn = document.getElementById('touch-trick');
    if (trickBtn) {
      trickBtn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.audio.unlock();
        try {
          navigator.vibrate?.(12);
        } catch {
          // Vibration optional.
        }
        trickBtn.classList.add('pressed');
        this.hopQueued = true;
      });
      const release = () => trickBtn.classList.remove('pressed');
      trickBtn.addEventListener('pointerup', release);
      trickBtn.addEventListener('pointercancel', release);
      trickBtn.addEventListener('lostpointercapture', release);
    }

    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.screen !== 'playing' && this.screen !== 'countdown') return;
      this.audio.unlock();
      try {
        this.canvas.setPointerCapture?.(e.pointerId);
      } catch {
        // Ignore unsupported capture errors.
      }
      this.dragPointerId = e.pointerId;
      this.dragStartX = e.clientX;
      this.dragSteer = 0;
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (this.dragPointerId !== e.pointerId) return;
      const dx = e.clientX - this.dragStartX;
      this.dragSteer = Math.max(-1, Math.min(1, dx / 75));
    });
    const endDrag = (e: PointerEvent) => {
      if (this.dragPointerId === e.pointerId) {
        this.dragPointerId = null;
        this.dragSteer = 0;
      }
    };
    this.canvas.addEventListener('pointerup', endDrag);
    this.canvas.addEventListener('pointercancel', endDrag);
  }

  private pollP1Input(): PlayerInputState {
    const dual = this.player2 !== null;
    let accelerate =
      this.keys.has('KeyW') ||
      (!dual && this.keys.has('ArrowUp')) ||
      this.save.autoPedal ||
      this.ui.isTouchDevice;
    let brake = this.keys.has('KeyS') || (!dual && this.keys.has('ArrowDown')) || this.touchBrake;
    let steer = 0;
    if (this.keys.has('KeyA') || (!dual && this.keys.has('ArrowLeft')) || this.touchLeft) steer -= 1;
    if (this.keys.has('KeyD') || (!dual && this.keys.has('ArrowRight')) || this.touchRight) steer += 1;
    if (Math.abs(this.dragSteer) > 0.05) steer = this.dragSteer;

    const pads = navigator.getGamepads?.();
    if (pads && pads[0]) {
      const pad = pads[0];
      if (Math.abs(pad.axes[0]) > 0.15) steer = pad.axes[0];
      if (pad.buttons[7]?.pressed || pad.buttons[0]?.pressed) accelerate = true;
      if (pad.buttons[6]?.pressed || pad.buttons[1]?.pressed) brake = true;
      const hopBtn = Boolean(pad.buttons[2]?.pressed || pad.buttons[3]?.pressed);
      if (hopBtn && !this.prevGamepadHop) this.hopQueued = true;
      this.prevGamepadHop = hopBtn;
    }

    const hopPressed = this.hopQueued;
    this.hopQueued = false;
    return { accelerate, brake, steer: Math.max(-1, Math.min(1, steer)), hopPressed };
  }

  private pollP2Input(): PlayerInputState {
    let accelerate = this.keys.has('ArrowUp') || this.save.autoPedal;
    let brake = this.keys.has('ArrowDown');
    let steer = 0;
    if (this.keys.has('ArrowLeft')) steer -= 1;
    if (this.keys.has('ArrowRight')) steer += 1;

    const pads = navigator.getGamepads?.();
    if (pads && pads[1]) {
      const pad = pads[1];
      if (Math.abs(pad.axes[0]) > 0.15) steer = pad.axes[0];
      if (pad.buttons[7]?.pressed || pad.buttons[0]?.pressed) accelerate = true;
      if (pad.buttons[6]?.pressed || pad.buttons[1]?.pressed) brake = true;
    }

    const hopPressed = this.p2HopQueued;
    this.p2HopQueued = false;
    return { accelerate, brake, steer: Math.max(-1, Math.min(1, steer)), hopPressed };
  }

  private spawnSparkles(pos: THREE.Vector3, count = 8): void {
    let spawned = 0;
    for (const p of this.particlePool) {
      if (p.life <= 0) {
        p.mesh.position.copy(pos);
        p.mesh.visible = true;
        p.mesh.scale.setScalar(1);
        p.vel.set((Math.random() - 0.5) * 6, 2.5 + Math.random() * 4, (Math.random() - 0.5) * 6);
        p.life = 0.55;
        spawned++;
        if (spawned >= count) break;
      }
    }
  }

  private handleHazardHit(type: HazardType, isP1: boolean): void {
    if (type === 'mud') {
      if (isP1) {
        this.audio.playMudSplash();
        this.ui.showHazardPopup('MUD SLOW! HOP!');
      }
      return;
    }
    this.hazardHits += 1;
    if (type === 'barrier') {
      this.barrierStops += 1;
    }
    if (isP1) {
      this.audio.playHazardBump();
      this.cameraShake = type === 'barrier' ? 0.34 : 0.28;
      navigator.vibrate?.(22);
      const label =
        type === 'cone'
          ? 'CONE HIT!'
          : type === 'barrier'
            ? 'BARRIER! STEER AROUND!'
            : 'WATCH OUT!';
      this.ui.showHazardPopup(label);
    } else {
      this.camera2Shake = 0.26;
    }
  }

  /**
   * Checks collisions between all cyclists and moving traffic cars on Overbridge & City tracks.
   * Colliding with a car knocks the cyclist down into the crash/recovery sequence.
   */
  private resolveTrafficCollisions(): void {
    if (!this.track || this.track.cars.length === 0 || this.raceTime < 0.8) return;

    for (let i = 0; i < this.allRacers.length; i++) {
      const r = this.allRacers[i];
      if (r.crashPhase !== 'none' || r.recoveryInvuln > 0) continue;

      const car = this.track.getCarAt(r.s, r.lateral, r.airHeight);
      if (!car) continue;

      const pushDir: -1 | 1 = r.lateral >= car.laneOffset ? 1 : -1;
      // Nudge cyclist clear of the car's lane so they don't clip through the car body while falling
      const safeLat = car.laneOffset + pushDir * (car.halfWidth + 0.65);
      const maxLat = Math.max(1.0, this.track.roadHalfWidth - 0.6);
      r.lateral = Math.max(-maxLat, Math.min(maxLat, safeLat));
      r.triggerCrash(pushDir);
      this.crashes += 1;
      this.carHits += 1;

      const mid = r.root.position.clone().add(new THREE.Vector3(0, 0.9, 0));
      this.spawnSparkles(mid, 12);

      if (r === this.player || r === this.player2) {
        this.audio.playBikeCrash();
        navigator.vibrate?.(35);
        const vehicleLabel = car.vehicleType === 'truck' ? 'TRUCK' : 'CAR';
        if (r === this.player) {
          this.cameraShake = 0.42;
          this.ui.showHazardPopup(`HIT BY ${vehicleLabel}! WATCH TRAFFIC!`);
        } else {
          this.camera2Shake = 0.40;
          this.ui.showHazardPopup(`P2 HIT BY ${vehicleLabel}!`);
        }
      }
    }
  }

  private computeWeatherTargets(level: ReturnType<typeof getLevelConfig>, weather: WeatherKind): {
    fogNear: number;
    fogFar: number;
    hemiInt: number;
    sunInt: number;
    rainTarget: number;
    torchFactor: number;
  } {
    if (weather === 'rain') {
      this.targetZenith.set('#273852');
      this.targetHorizon.set('#5c6f8a');
      this.targetGround.set('#1f2a38');
      this.targetFogCol.set('#5b6d85');
      this.targetHemiSky.set('#9cb2cc');
      this.targetHemiGround.set('#2c3a47');
      this.targetSunCol.set('#c4d9f2');
      this.targetSunDiscCol.set('#8aa0b8');
      return { fogNear: 48, fogFar: 225, hemiInt: 1.05, sunInt: 1.05, rainTarget: 1.0, torchFactor: 1.35 };
    }
    if (weather === 'fog') {
      this.targetZenith.set('#7a8fa6');
      this.targetHorizon.set('#cfdbe6');
      this.targetGround.set('#4c5c6b');
      this.targetFogCol.set('#c6d4e0');
      this.targetHemiSky.set('#e2ebf2');
      this.targetHemiGround.set('#556370');
      this.targetSunCol.set('#eef4fa');
      this.targetSunDiscCol.set('#e6eef5');
      return { fogNear: 24, fogFar: 135, hemiInt: 1.25, sunInt: 0.95, rainTarget: 0.0, torchFactor: 1.45 };
    }
    if (weather === 'night') {
      // Keep night hemisphere fill >= 0.85 so silhouettes, obstacles, and lanes stay clearly readable
      this.targetZenith.set('#0a0f2c');
      this.targetHorizon.set('#26285e');
      this.targetGround.set('#0b1024');
      this.targetFogCol.set('#1a1f45');
      this.targetHemiSky.set('#7c93d6');
      this.targetHemiGround.set('#232d52');
      this.targetSunCol.set('#b8d4ff');
      this.targetSunDiscCol.set('#e8f4ff');
      return { fogNear: 42, fogFar: 210, hemiInt: 0.92, sunInt: 0.85, rainTarget: 0.0, torchFactor: 1.75 };
    }
    // Clear: use the level's biome palette
    this.targetZenith.set(level.skyZenith);
    this.targetHorizon.set(level.skyHorizon);
    this.targetGround.set(level.skyGround);
    this.targetFogCol.set(level.fogColor);
    this.targetHemiSky.set(level.hemiSky);
    this.targetHemiGround.set(level.hemiGround);
    this.targetSunCol.set(level.isNightBiome ? '#c9e8ff' : '#fff2d6');
    this.targetSunDiscCol.set(level.sunColor);
    return {
      fogNear: level.fogNear,
      fogFar: level.fogFar,
      hemiInt: level.hemiIntensity,
      sunInt: level.sunIntensity,
      rainTarget: 0.0,
      torchFactor: level.isNightBiome ? 1.55 : 0.72,
    };
  }

  private applyWeatherImmediate(level: ReturnType<typeof getLevelConfig>, weather: WeatherKind): void {
    const t = this.computeWeatherTargets(level, weather);
    this.skyMat.uniforms.uZenith.value.copy(this.targetZenith);
    this.skyMat.uniforms.uHorizon.value.copy(this.targetHorizon);
    this.skyMat.uniforms.uGround.value.copy(this.targetGround);
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.copy(this.targetFogCol);
      this.scene.fog.near = t.fogNear;
      this.scene.fog.far = t.fogFar;
    }
    this.hemiLight.color.copy(this.targetHemiSky);
    this.hemiLight.groundColor.copy(this.targetHemiGround);
    this.hemiLight.intensity = t.hemiInt;
    this.sunLight.color.copy(this.targetSunCol);
    this.sunLight.intensity = t.sunInt;
    (this.sunMesh.material as THREE.MeshBasicMaterial).color.copy(this.targetSunDiscCol);
    this.rainStrength = t.rainTarget;
    this.rainMat.opacity = this.rainStrength * 0.56;
    this.torchBoostFactor = t.torchFactor;
  }

  private updateDynamicWeather(dt: number, progress: number): void {
    const level = getLevelConfig(this.currentLevelId);
    let desired: WeatherKind;
    if (this.forcedWeather) {
      desired = this.forcedWeather;
    } else if (this.screen === 'playing') {
      const stages = level.weatherStages;
      const idx = Math.min(stages.length - 1, Math.floor(progress * stages.length));
      desired = stages[idx] ?? 'clear';
    } else {
      desired = level.weatherStages[0] ?? 'clear';
    }

    if (desired !== this.currentWeather) {
      this.currentWeather = desired;
      this.ui.setWeatherBadge(desired);
      if (this.screen === 'playing') {
        const msg =
          desired === 'rain'
            ? '🌧️ RAIN MOVING IN!'
            : desired === 'fog'
              ? '🌫️ DENSE FOG AHEAD!'
              : desired === 'night'
                ? '🌙 NIGHTFALL · TORCHLIGHTS ON!'
                : '☀️ SKIES CLEARING!';
        this.ui.showTrickPopup(msg, 0);
      }
    }

    const t = this.computeWeatherTargets(level, this.currentWeather);
    const k = Math.min(1, dt * 1.4);

    this.skyMat.uniforms.uZenith.value.lerp(this.targetZenith, k);
    this.skyMat.uniforms.uHorizon.value.lerp(this.targetHorizon, k);
    this.skyMat.uniforms.uGround.value.lerp(this.targetGround, k);

    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.lerp(this.targetFogCol, k);
      this.scene.fog.near += (t.fogNear - this.scene.fog.near) * k;
      this.scene.fog.far += (t.fogFar - this.scene.fog.far) * k;
      if (this.track) {
        this.track.waterUniforms.uFogColor.value.copy(this.scene.fog.color);
      }
    }

    this.hemiLight.color.lerp(this.targetHemiSky, k);
    this.hemiLight.groundColor.lerp(this.targetHemiGround, k);
    this.hemiLight.intensity += (t.hemiInt - this.hemiLight.intensity) * k;
    this.sunLight.color.lerp(this.targetSunCol, k);
    this.sunLight.intensity += (t.sunInt - this.sunLight.intensity) * k;
    (this.sunMesh.material as THREE.MeshBasicMaterial).color.lerp(this.targetSunDiscCol, k);

    this.rainStrength += (t.rainTarget - this.rainStrength) * Math.min(1, dt * 1.8);
    this.rainMat.opacity = this.rainStrength * 0.58;

    this.torchBoostFactor += (t.torchFactor - this.torchBoostFactor) * Math.min(1, dt * 2.2);
    for (let i = 0; i < this.allRacers.length; i++) {
      this.allRacers[i].setTorchIntensity(this.torchBoostFactor);
    }
    this.track?.setLightBeamIntensity(this.torchBoostFactor);
  }

  private updateRainParticles(dt: number, focus: THREE.Vector3): void {
    if (this.rainStrength < 0.02) return;
    const fallSpeed = 32 * dt;
    const driftX = 3.2 * dt;
    for (let i = 0; i < RAIN_COUNT; i++) {
      const oi = i * 3;
      this.rainOffsets[oi] += driftX;
      this.rainOffsets[oi + 1] -= fallSpeed;
      if (this.rainOffsets[oi + 1] < -1.5) {
        this.rainOffsets[oi + 1] += 24;
        this.rainOffsets[oi] = (Math.random() - 0.5) * 44;
        this.rainOffsets[oi + 2] = (Math.random() - 0.5) * 44;
      }
      if (this.rainOffsets[oi] > 22) this.rainOffsets[oi] -= 44;

      const x = focus.x + this.rainOffsets[oi];
      const y = focus.y + this.rainOffsets[oi + 1];
      const z = focus.z + this.rainOffsets[oi + 2];

      const pi = i * 6;
      this.rainPositions[pi] = x;
      this.rainPositions[pi + 1] = y;
      this.rainPositions[pi + 2] = z;
      this.rainPositions[pi + 3] = x + 0.14;
      this.rainPositions[pi + 4] = y - 1.15;
      this.rainPositions[pi + 5] = z;
    }
    const attr = this.rainLines.geometry.getAttribute('position') as THREE.BufferAttribute;
    attr.needsUpdate = true;
  }

  /** Updates the 4 pooled SpotLights (Player 1 bike torch, P2/nearest rival torch, and 2 nearest traffic car headlights). */
  private updateHeadlightsAndTorches(): void {
    if (!this.track || !this.player) return;

    const spotBase = this.torchBoostFactor >= 1.2 ? 125 : 42;

    // 1. Player 1 front torchlight
    const p1Smp = this.track.sampleAtS(this.player.s, this.tmpSample);
    this.playerTorchSpot.position
      .copy(this.player.root.position)
      .addScaledVector(p1Smp.tangent, 0.7);
    this.playerTorchSpot.position.y += 1.05 + this.player.airHeight;
    this.playerTorchSpot.target.position
      .copy(this.player.root.position)
      .addScaledVector(p1Smp.tangent, 16.0);
    this.playerTorchSpot.target.position.y += 0.15;
    this.playerTorchSpot.target.updateMatrixWorld();
    this.playerTorchSpot.intensity = this.player.crashPhase === 'none' ? spotBase * this.torchBoostFactor : 0;

    // 2. Player 2 or nearest rival ahead torchlight
    let secondBike: Racer | null = this.player2;
    if (!secondBike) {
      let bestDist = 45;
      for (const r of this.rivals) {
        const ds = r.s - this.player.s;
        if (ds > -4 && ds < bestDist && r.crashPhase === 'none') {
          bestDist = ds;
          secondBike = r;
        }
      }
    }
    if (secondBike) {
      const smp2 = this.track.sampleAtS(secondBike.s, this.tmpSample);
      this.rivalTorchSpot.position
        .copy(secondBike.root.position)
        .addScaledVector(smp2.tangent, 0.7);
      this.rivalTorchSpot.position.y += 1.05 + secondBike.airHeight;
      this.rivalTorchSpot.target.position
        .copy(secondBike.root.position)
        .addScaledVector(smp2.tangent, 14.0);
      this.rivalTorchSpot.target.position.y += 0.15;
      this.rivalTorchSpot.target.updateMatrixWorld();
      this.rivalTorchSpot.intensity = spotBase * 0.72 * this.torchBoostFactor;
    } else {
      this.rivalTorchSpot.intensity = 0;
    }

    // 3 & 4. Nearest 2 traffic cars get live SpotLights illuminating the road ahead of them
    const carSpots = [this.carSpotA, this.carSpotB];
    if (this.track.cars.length === 0) {
      carSpots[0].intensity = 0;
      carSpots[1].intensity = 0;
      return;
    }

    const nearestCars = this.track.cars
      .map((car) => ({ car, dist: Math.abs(car.s - this.player!.s) }))
      .filter((item) => item.dist < 85)
      .sort((a, b) => a.dist - b.dist);

    for (let i = 0; i < 2; i++) {
      const spot = carSpots[i];
      const entry = nearestCars[i];
      if (!entry) {
        spot.intensity = 0;
        continue;
      }
      const car = entry.car;
      const cSmp = this.track.sampleAtS(car.s, this.tmpSample);
      const dir = car.direction;
      spot.position
        .copy(car.mesh.position)
        .addScaledVector(cSmp.tangent, dir * car.frontZ);
      spot.position.y += car.vehicleType === 'truck' ? 0.96 : 0.82;
      spot.target.position
        .copy(car.mesh.position)
        .addScaledVector(cSmp.tangent, dir * (car.frontZ + 18.0));
      spot.target.position.y += 0.1;
      spot.target.updateMatrixWorld();
      spot.intensity = spotBase * 1.15 * this.torchBoostFactor;
    }
  }

  /**
   * Pairwise cyclist-to-cyclist collision detection.
   * When one bicycle strikes another, the struck rider tumbles off onto the road,
   * stands back up, remounts their bicycle, and resumes racing.
   */
  private resolveRacerCollisions(): void {
    if (this.raceTime < 1.1) return; // Clean launch off the starting grid

    const n = this.allRacers.length;
    for (let i = 0; i < n; i++) {
      const a = this.allRacers[i];
      if (a.crashPhase !== 'none' || a.recoveryInvuln > 0) continue;

      for (let j = i + 1; j < n; j++) {
        const b = this.allRacers[j];
        if (b.crashPhase !== 'none' || b.recoveryInvuln > 0) continue;
        if (a.bumpCooldown > 0 && b.bumpCooldown > 0) continue;

        if (Math.abs(a.airHeight - b.airHeight) > 0.95) continue;

        const ds = Math.abs(a.s - b.s);
        if (ds > 1.55) continue;

        const dLat = Math.abs(a.lateral - b.lateral);
        if (dLat > 0.86) continue;

        let attacker: Racer;
        let victim: Racer;
        if (a.s < b.s - 0.32) {
          attacker = a;
          victim = b;
        } else if (b.s < a.s - 0.32) {
          attacker = b;
          victim = a;
        } else {
          const aMom = a.speed + Math.abs(a.lateralVel) * 1.4;
          const bMom = b.speed + Math.abs(b.lateralVel) * 1.4;
          if (aMom >= bMom) {
            attacker = a;
            victim = b;
          } else {
            attacker = b;
            victim = a;
          }
        }

        const pushDir: -1 | 1 = victim.lateral >= attacker.lateral ? 1 : -1;
        victim.triggerCrash(pushDir);

        attacker.bumpCooldown = 0.65;
        attacker.speed = Math.max(6.5, attacker.speed * 0.80);
        attacker.lateralVel = -pushDir * 3.8;
        this.crashes += 1;

        const mid = victim.root.position.clone().add(new THREE.Vector3(0, 0.9, 0));
        this.spawnSparkles(mid, 10);

        const involvesP1 = attacker === this.player || victim === this.player;
        const involvesP2 = this.player2 !== null && (attacker === this.player2 || victim === this.player2);

        if (involvesP1 || involvesP2) {
          this.audio.playBikeCrash();
          navigator.vibrate?.(25);
          if (involvesP1) this.cameraShake = 0.34;
          if (involvesP2) this.camera2Shake = 0.34;

          if (victim === this.player) {
            this.ui.showHazardPopup('WIPED OUT! GETTING UP...');
          } else if (victim === this.player2) {
            this.ui.showHazardPopup('P2 WIPED OUT!');
          } else if (attacker === this.player || attacker === this.player2) {
            this.ui.showTrickPopup(`KNOCKDOWN! ${victim.name}`, 0);
          }
        }
      }
    }
  }

  private stepSimulation(dt: number): void {
    if (!this.track || !this.player) return;
    this.elapsed += dt;
    this.track.updateVisuals(this.elapsed, dt);

    for (const p of this.particlePool) {
      if (p.life > 0) {
        p.life -= dt;
        p.vel.y -= 12 * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
        p.mesh.rotation.x += 7 * dt;
        p.mesh.rotation.y += 9 * dt;
        p.mesh.scale.setScalar(Math.max(0.01, p.life * 1.8));
        if (p.life <= 0) p.mesh.visible = false;
      }
    }

    const progressNow = Math.max(0, Math.min(1, (this.player.s - 10) / (this.track.finishS - 10)));
    this.updateDynamicWeather(dt, progressNow);
    this.updateRainParticles(dt, this.camera.position);

    if (this.screen === 'title') {
      for (const r of this.allRacers) {
        r.syncTransform(this.track, dt);
      }
      this.updateHeadlightsAndTorches();
      this.updateTitleCamera();
      this.updateMotionBlur(dt);
      this.syncGameHandle();
      return;
    }

    if (this.screen === 'countdown') {
      this.countdownTimer -= dt;
      const step = Math.ceil(this.countdownTimer);
      if (step !== this.lastCountdownStep) {
        this.lastCountdownStep = step;
        if (step >= 1 && step <= 3) {
          this.ui.showCountdown(String(step));
          this.audio.playCountdownBeep(false);
        } else if (step <= 0) {
          this.ui.showCountdown('GO!');
          this.audio.playCountdownBeep(true);
          this.screen = 'playing';
          this.ui.setScreen('playing', this.currentLevelId, this.player2 !== null);
          window.setTimeout(() => {
            if (this.screen === 'playing') this.ui.showCountdown(null);
          }, 650);
        }
      }
      this.updateHeadlightsAndTorches();
      this.updateCameraForRacer(this.player, this.camera, this.camPos, this.camLook, dt, false, 0);
      if (this.player2) {
        this.updateCameraForRacer(this.player2, this.camera2, this.cam2Pos, this.cam2Look, dt, false, 0);
      }
      this.updateMotionBlur(dt);
      this.syncGameHandle();
      return;
    }

    if (this.screen === 'playing') {
      this.raceTime += dt;
      const p1Input = this.pollP1Input();

      this.player.updatePlayer(
        dt,
        p1Input,
        this.track,
        true,
        () => this.audio.playRampJump(),
        (trickName, pts) => {
          this.trickPoints += pts;
          this.audio.playTrick();
          this.ui.showTrickPopup(trickName, pts);
          this.spawnSparkles(
            this.player!.root.position.clone().add(new THREE.Vector3(0, this.player!.airHeight + 1.2, 0)),
            10,
          );
        },
        (boosted) => {
          this.audio.playLanding();
          this.cameraShake = boosted ? 0.22 : 0.12;
        },
        (type) => this.handleHazardHit(type, true),
        () => {
          this.audio.playRemount();
          this.ui.showTrickPopup('BACK ON THE BIKE!', 0);
        },
        () => {
          this.audio.playHazardBump();
          this.cameraShake = Math.max(this.cameraShake, 0.18);
          navigator.vibrate?.(16);
        },
      );

      if (this.player2) {
        const p2Input = this.pollP2Input();
        this.player2.updatePlayer(
          dt,
          p2Input,
          this.track,
          !this.player2.finished,
          () => this.audio.playRampJump(),
          (trickName, pts) => {
            this.trickPoints += pts;
            this.audio.playTrick();
            this.ui.showTrickPopup(`P2 ${trickName}`, pts);
            this.spawnSparkles(
              this.player2!.root.position.clone().add(new THREE.Vector3(0, this.player2!.airHeight + 1.2, 0)),
              10,
            );
          },
          (boosted) => {
            this.camera2Shake = boosted ? 0.2 : 0.1;
          },
          (type) => this.handleHazardHit(type, false),
          () => this.audio.playRemount(),
          () => {
            this.camera2Shake = Math.max(this.camera2Shake, 0.16);
          },
        );
        if (!this.player2.finished && this.player2.s >= this.track.finishS) {
          this.player2.finished = true;
          this.player2.finishTime = this.raceTime;
        }
      }

      const refS = this.player2 ? Math.max(this.player.s, this.player2.s) : this.player.s;
      for (const r of this.rivals) {
        r.updateAI(dt, this.track, true, refS, this.allRacers);
        if (!r.finished && r.s >= this.track.finishS) {
          r.finished = true;
          r.finishTime = this.raceTime;
        }
      }

      // Resolve bike-to-bike crashes and traffic car collisions
      this.resolveRacerCollisions();
      this.resolveTrafficCollisions();
      this.updateHeadlightsAndTorches();

      // Cash bundle pickups (P1 and P2)
      const humanRacers = this.player2 ? [this.player, this.player2] : [this.player];
      for (const item of this.track.cashItems) {
        if (item.collected) continue;
        for (const hr of humanRacers) {
          if (hr.crashPhase !== 'none') continue;
          const ds = Math.abs(hr.s - item.s);
          const dLat = Math.abs(hr.lateral - item.offset);
          const dY = Math.abs(hr.airHeight + 0.85 - item.height);
          if (ds < 2.2 && dLat < 1.35 && dY < 1.65) {
            item.collected = true;
            item.mesh.visible = false;
            this.cashPickedUp += item.value;
            this.audio.playCashPickup();
            this.spawnSparkles(item.mesh.position, 8);
            break;
          }
        }
      }

      const speedKmh = this.player.speed * 1.9;
      this.audio.setSpeedIntensity(Math.min(1, speedKmh / 48));

      const rank = this.computeRacerRank(this.player);
      const progress = Math.max(0, Math.min(1, (this.player.s - 10) / (this.track.finishS - 10)));
      const p2Info = this.player2
        ? { rank: this.computeRacerRank(this.player2), speedKmh: this.player2.speed * 1.9 }
        : undefined;
      this.ui.updateRaceHud(rank, this.allRacers.length, this.raceTime, progress, this.cashPickedUp, speedKmh, p2Info);

      if (this.player.s >= this.track.finishS) {
        this.completeRace();
      }

      this.cameraShake = Math.max(0, this.cameraShake - dt * 1.4);
      this.camera2Shake = Math.max(0, this.camera2Shake - dt * 1.4);
      this.updateCameraForRacer(this.player, this.camera, this.camPos, this.camLook, dt, false, this.cameraShake);
      if (this.player2) {
        this.updateCameraForRacer(this.player2, this.camera2, this.cam2Pos, this.cam2Look, dt, false, this.camera2Shake);
      }
      this.updateMotionBlur(dt);
      this.syncGameHandle();
      return;
    }

    if (this.screen === 'gameover') {
      this.player.updatePlayer(
        dt,
        { accelerate: false, brake: false, steer: 0, hopPressed: false },
        this.track,
        false,
        () => {},
        () => {},
        () => {},
      );
      if (this.player2) {
        this.player2.updatePlayer(
          dt,
          { accelerate: false, brake: false, steer: 0, hopPressed: false },
          this.track,
          false,
          () => {},
          () => {},
          () => {},
        );
      }
      for (const r of this.rivals) {
        r.updateAI(dt, this.track, false, this.player.s, this.allRacers);
      }
      this.updateCameraForRacer(this.player, this.camera, this.camPos, this.camLook, dt, false, 0);
      this.updateMotionBlur(dt);
      this.syncGameHandle();
    }
  }

  private computeBlurTargets(racer: Racer | null): { strength: number; boost: number } {
    if (
      !racer ||
      this.screen !== 'playing' ||
      racer.crashPhase !== 'none' ||
      racer.barrierStopTimer > 0
    ) {
      return { strength: 0, boost: 0 };
    }
    // Smoothly activate once pedaling builds past ~21 km/h (11 m/s) up to top speed (~47.5 km/h / 25 m/s)
    const speedNorm = Math.max(0, Math.min(1, (racer.speed - 11.0) / 14.5));
    const speedCurve = speedNorm * speedNorm * (3 - 2 * speedNorm);
    const boostNorm = racer.boostTimer > 0 ? Math.min(1, racer.boostTimer / 0.35) : 0;
    const airBoost = racer.airborne && racer.speed > 15.5 ? 0.18 : 0;
    const targetStrength = Math.min(1, speedCurve * 0.68 + boostNorm * 0.38 + airBoost);
    const targetBoost = Math.min(1, boostNorm + (racer.speed > 26.0 ? (racer.speed - 26.0) / 6.0 : 0));
    return { strength: targetStrength, boost: targetBoost };
  }

  private updateMotionBlur(dt: number): void {
    const t1 = this.computeBlurTargets(this.player);
    const rate1 = t1.strength >= this.blurStrength1 ? 5.2 : 7.5;
    this.blurStrength1 += (t1.strength - this.blurStrength1) * Math.min(1, dt * rate1);
    this.blurBoost1 += (t1.boost - this.blurBoost1) * Math.min(1, dt * 6.5);
    if (this.blurStrength1 < 0.001 && t1.strength === 0) this.blurStrength1 = 0;
    if (this.blurBoost1 < 0.001 && t1.boost === 0) this.blurBoost1 = 0;

    const t2 = this.computeBlurTargets(this.player2);
    const rate2 = t2.strength >= this.blurStrength2 ? 5.2 : 7.5;
    this.blurStrength2 += (t2.strength - this.blurStrength2) * Math.min(1, dt * rate2);
    this.blurBoost2 += (t2.boost - this.blurBoost2) * Math.min(1, dt * 6.5);
    if (this.blurStrength2 < 0.001 && t2.strength === 0) this.blurStrength2 = 0;
    if (this.blurBoost2 < 0.001 && t2.boost === 0) this.blurBoost2 = 0;
  }

  private computeRacerRank(target: Racer): number {
    let rank = 1;
    for (const r of this.allRacers) {
      if (r !== target && r.s > target.s) rank++;
    }
    return rank;
  }

  private completeRace(): void {
    if (!this.player || !this.track) return;
    this.player.finished = true;
    this.player.finishTime = this.raceTime;
    this.screen = 'gameover';
    this.audio.stopBgm();
    this.audio.playFinishFanfare();

    const entries: LeaderboardEntry[] = this.allRacers.map((r) => {
      if (r.finished) {
        return {
          name: r.name,
          isPlayer: r.isPlayer,
          role: r.role,
          time: r.finishTime,
          projected: false,
          place: 1,
        };
      }
      const rem = Math.max(0.5, this.track!.finishS - r.s);
      const estSpeed = Math.max(14, r.speed);
      return {
        name: r.name,
        isPlayer: r.isPlayer,
        role: r.role,
        time: this.raceTime + rem / estSpeed,
        projected: true,
        place: 1,
      };
    });

    entries.sort((a, b) => a.time - b.time);
    entries.forEach((e, i) => (e.place = i + 1));

    const playerEntry = entries.find((e) => e.role === 'p1') ?? entries[0];
    const placeReward = getPlaceReward(playerEntry.place, this.currentLevelId);
    const trickBonusCash = Math.round(this.trickPoints * 1.1);
    const totalEarned = placeReward + trickBonusCash + this.cashPickedUp;

    // Unlock next level up to TOTAL_LEVELS
    const nextCandidate = Math.min(TOTAL_LEVELS, this.currentLevelId + 1);
    const newlyUnlockedLevel = nextCandidate > this.save.highestLevelUnlocked ? nextCandidate : null;
    this.save.highestLevelUnlocked = Math.max(this.save.highestLevelUnlocked, nextCandidate);

    this.save.totalCash += totalEarned;
    this.save.racesCompleted += 1;
    const key = String(this.currentLevelId);
    if (!this.save.bestTimes[key] || this.raceTime < this.save.bestTimes[key]) {
      this.save.bestTimes[key] = Number(this.raceTime.toFixed(2));
    }
    void saveState(SAVE_KEY, this.save);

    const result: RaceResult = {
      levelId: this.currentLevelId,
      mode: this.gameMode,
      totalRacers: this.allRacers.length,
      place: playerEntry.place,
      time: this.raceTime,
      trickPoints: this.trickPoints,
      trickBonusCash,
      placeReward,
      cashPickedUp: this.cashPickedUp,
      totalEarned,
      newlyUnlockedLevel,
      leaderboard: entries,
    };

    this.ui.setScreen('gameover', this.currentLevelId, false);
    this.ui.renderFinishScreen(result, this.save);
  }

  private updateTitleCamera(): void {
    if (!this.player || !this.track) return;
    const p = this.player.root.position;
    const sway = Math.sin(this.elapsed * 0.45) * 4.0;
    this.camera.position.set(p.x + sway, p.y + 4.4, p.z + 10.5);
    this.camera.lookAt(p.x, p.y + 1.5, p.z - 22);
    this.updateSunAndShadow(p);
  }

  private updateCameraForRacer(
    racer: Racer,
    cam: THREE.PerspectiveCamera,
    posStore: THREE.Vector3,
    lookStore: THREE.Vector3,
    dt: number,
    snap: boolean,
    shake: number,
  ): void {
    if (!this.track) return;
    const smp = this.track.sampleAtS(racer.s);
    const p = racer.root.position;

    const speedRatio = Math.min(1, racer.speed / 26);
    const targetFov = 62 + speedRatio * 12 + (racer.boostTimer > 0 ? 5 : 0);
    if (Math.abs(cam.fov - targetFov) > 0.05) {
      cam.fov += (targetFov - cam.fov) * Math.min(1, dt * 6);
      cam.updateProjectionMatrix();
    }

    const distBack = 5.8 + speedRatio * 0.8 + (racer.crashPhase !== 'none' ? 1.2 : 0);
    const heightUp = 2.85 + racer.airHeight * 0.55;

    this.tmpVecA
      .copy(p)
      .addScaledVector(smp.tangent, -distBack)
      .addScaledVector(smp.right, -racer.lateral * 0.14);
    this.tmpVecA.y += heightUp;

    this.tmpVecB.copy(p).addScaledVector(smp.tangent, 13);
    this.tmpVecB.y += 1.4 + racer.airHeight * 0.35;

    if (snap) {
      posStore.copy(this.tmpVecA);
      lookStore.copy(this.tmpVecB);
    } else {
      const lerpFactor = Math.min(1, dt * 9.5);
      posStore.lerp(this.tmpVecA, lerpFactor);
      lookStore.lerp(this.tmpVecB, lerpFactor);
    }

    cam.position.copy(posStore);
    if (shake > 0) {
      cam.position.x += (Math.random() - 0.5) * shake;
      cam.position.y += (Math.random() - 0.5) * shake;
    }

    cam.lookAt(lookStore);
    cam.rotation.z += -racer.leanAngle * 0.16;

    if (racer === this.player) {
      this.updateSunAndShadow(p);
    }
  }

  private updateSunAndShadow(focus: THREE.Vector3): void {
    const level = getLevelConfig(this.currentLevelId);
    // Keep skyDome centered on camera focus so long tracks never leave the sphere
    this.skyDome.position.copy(focus);
    this.sunMesh.position.set(
      focus.x + level.sunPos[0],
      focus.y + level.sunPos[1],
      focus.z + level.sunPos[2],
    );

    this.tmpVecC.set(level.sunPos[0], level.sunPos[1], level.sunPos[2]).normalize().multiplyScalar(42);
    this.sunLight.position.copy(focus).add(this.tmpVecC);
    this.sunLight.target.position.copy(focus);
    this.sunLight.target.updateMatrixWorld();
  }

  private handleResize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.camera2.aspect = w / Math.max(1, h * 0.5);
    this.camera2.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.motionBlur.setSize(w, h);
  }

  private loop(now: number): void {
    requestAnimationFrame((t) => this.loop(t));
    this.timer.update(now);
    const dt = Math.min(this.timer.getDelta(), 0.05);

    if (!this.paused) {
      this.stepSimulation(dt);
    }

    const w = window.innerWidth;
    const h = window.innerHeight;
    const splitActive =
      this.player2 !== null && (this.screen === 'playing' || this.screen === 'countdown');

    this.motionBlur.render({
      splitActive,
      width: w,
      height: h,
      camera: this.camera,
      camera2: this.camera2,
      strength1: this.blurStrength1,
      boost1: this.blurBoost1,
      strength2: this.blurStrength2,
      boost2: this.blurBoost2,
      elapsed: this.elapsed,
    });

    if ((this.screen === 'playing' || this.screen === 'countdown') && this.player) {
      const tagged = this.player2 ? [this.player2, ...this.rivals] : this.rivals;
      this.ui.updateRivalNameplates(
        tagged,
        this.player,
        this.camera,
        w,
        h,
        splitActive,
      );
    }
  }

  private syncGameHandle(): void {
    if (!window.game) return;
    const p = this.player;
    const lvl = getLevelConfig(this.currentLevelId);
    const progress =
      p && this.track
        ? Math.max(0, Math.min(1, (p.s - 10) / (this.track.finishS - 10)))
        : 0;
    window.game.state = {
      screen: this.screen,
      mode: this.gameMode,
      roomCode: this.roomSync.roomCode,
      roomIsHost: this.roomSync.isHost,
      level: this.currentLevelId,
      totalLevels: TOTAL_LEVELS,
      highestUnlocked: this.save.highestLevelUnlocked,
      difficulty: lvl.difficultyLabel,
      biome: lvl.biomeName,
      biomeKind: lvl.biomeKind,
      weather: this.currentWeather,
      totalRacers: this.allRacers.length,
      score: this.cashPickedUp + this.trickPoints,
      cash: this.save.totalCash + this.cashPickedUp,
      rank: p ? this.computeRacerRank(p) : 1,
      speedKmh: p ? Math.round(p.speed * 1.9) : 0,
      motionBlur: Number(this.blurStrength1.toFixed(3)),
      progress: Number(progress.toFixed(3)),
      hazardHits: this.hazardHits,
      barrierStops: this.barrierStops,
      carHits: this.carHits,
      crashes: this.crashes,
      lives: 1,
      bgmPlaying: this.audio.isBgmPlaying(),
      bgmTrack: this.audio.getBgmTrackId(),
      bgmStep: this.audio.getBgmStep(),
      player: {
        x: p ? Number(p.root.position.x.toFixed(2)) : 0,
        y: p ? Number((p.root.position.y + p.airHeight).toFixed(2)) : 0,
        z: p ? Number(p.root.position.z.toFixed(2)) : 0,
        airborne: p ? p.airborne : false,
        s: p ? Number(p.s.toFixed(2)) : 0,
        lateral: p ? Number(p.lateral.toFixed(2)) : 0,
        headingOffset: p ? Number(p.headingOffset.toFixed(3)) : 0,
        crashPhase: p ? p.crashPhase : 'none',
      },
    };
  }

  private exposeGameHandle(): void {
    window.game = {
      state: {
        screen: 'title',
        mode: 'bots',
        roomCode: null,
        roomIsHost: false,
        level: 1,
        totalLevels: TOTAL_LEVELS,
        highestUnlocked: 1,
        difficulty: 'Normal',
        biome: 'Emerald Forest',
        biomeKind: 'forest',
        weather: 'clear',
        totalRacers: 9,
        score: 0,
        cash: 0,
        rank: 9,
        speedKmh: 0,
        motionBlur: 0,
        progress: 0,
        hazardHits: 0,
        barrierStops: 0,
        carHits: 0,
        crashes: 0,
        lives: 1,
        bgmPlaying: false,
        bgmTrack: null,
        bgmStep: 0,
        player: { x: 0, y: 0, z: 0, airborne: false, s: 0, lateral: 0, headingOffset: 0, crashPhase: 'none' },
      },
      sim: (seconds: number) => {
        const steps = Math.max(1, Math.round(seconds * 60));
        for (let i = 0; i < steps; i++) {
          this.stepSimulation(1 / 60);
        }
      },
      startLevel: (levelId = 1) => {
        this.startRace(levelId, false, true);
      },
      finishNow: () => {
        if (this.player && this.track && this.screen === 'playing') {
          this.player.s = this.track.finishS + 1;
          this.completeRace();
          this.syncGameHandle();
        }
      },
      triggerTestCrash: (racerIndex = 0) => {
        const target = this.allRacers[racerIndex];
        if (target) {
          target.triggerCrash(1);
          this.crashes += 1;
          this.syncGameHandle();
        }
      },
      setWeather: (weather: WeatherKind) => {
        this.forcedWeather = weather;
        this.currentWeather = weather;
        this.applyWeatherImmediate(getLevelConfig(this.currentLevelId), weather);
        this.ui.setWeatherBadge(weather);
        for (const r of this.allRacers) r.setTorchIntensity(this.torchBoostFactor);
        this.track?.setLightBeamIntensity(this.torchBoostFactor);
        this.updateHeadlightsAndTorches();
        this.syncGameHandle();
      },
      pause: () => {
        this.paused = true;
        this.audio.setPaused(true);
        this.syncGameHandle();
      },
      resume: () => {
        this.paused = false;
        this.audio.setPaused(false);
        this.syncGameHandle();
      },
    };
  }
}

new BicycleRushGame();
