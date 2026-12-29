export type GameScreen = 'title' | 'countdown' | 'playing' | 'gameover';

export type GameMode = 'bots' | 'friends';

export type BiomeKind = 'forest' | 'city' | 'overbridge' | 'mountain' | 'coastal';

export type WeatherKind = 'clear' | 'rain' | 'fog' | 'night';

export type HazardType = 'cone' | 'mud' | 'barrier' | 'mover';

export type DifficultyTier = 'Easy' | 'Normal' | 'Hard' | 'Expert' | 'Master' | 'Legend';

export type CrashPhase = 'none' | 'falling' | 'down' | 'standing' | 'remounting';

export type RacerRole = 'p1' | 'p2' | 'friend' | 'bot';

export interface LobbyEntry {
  id: string;
  name: string;
  role: RacerRole;
  shirtColor: string;
  frameColor: string;
  accentColor: string;
  helmetColor: string;
  peerId?: string;
  isHost?: boolean;
  isRemote?: boolean;
}

export interface RoomStateSnapshot {
  roomCode: string;
  hostPeerId: string;
  levelId: number;
  status: 'lobby' | 'racing';
  members: LobbyEntry[];
  updatedAt: number;
}

export interface BikeStyle {
  id: string;
  name: string;
  frameColor: string;
  accentColor: string;
  unlockRaces: number;
}

export interface RampDef {
  /** Normalized progress along track (0..1) */
  t: number;
  /** Lateral offset in metres (-halfWidth..+halfWidth) */
  offset: number;
  /** Launch impulse upward */
  launchSpeed: number;
}

export interface HazardDef {
  /** Normalized progress along track (0..1) */
  t: number;
  /** Base lateral offset in metres */
  offset: number;
  type: HazardType;
  /** Half-width of hazard collision box in metres */
  halfWidth: number;
  /** Half-length along track in metres */
  halfLength: number;
  /** Height that can be cleared by hopping */
  clearHeight: number;
  /** For moving hazards: lateral sweep amplitude in metres */
  sweepRange?: number;
  /** For moving hazards: angular frequency (rad/s) */
  sweepSpeed?: number;
  /** For moving hazards: initial phase */
  phase?: number;
}

export interface CashDef {
  t: number;
  offset: number;
  height: number;
  value: number;
}

export interface LevelConfig {
  id: number;
  name: string;
  biomeKind: BiomeKind;
  biomeName: string;
  biomeColor: string;
  difficultyLabel: DifficultyTier;
  subtitle: string;
  trackLength: number;
  roadHalfWidth: number;
  hasTraffic: boolean;
  trafficCount: number;
  weatherStages: WeatherKind[];
  aiSpeedScale: number;
  aiAccelScale: number;
  aiCornerSkill: number;
  aiHazardDodge: number;
  /** Sky & lighting palette */
  skyZenith: string;
  skyHorizon: string;
  skyGround: string;
  fogColor: string;
  fogNear: number;
  fogFar: number;
  sunColor: string;
  sunPos: [number, number, number];
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  sunIntensity: number;
  waterColor: string;
  roadColor: string;
  grassColor: string;
  sandColor: string;
  isNightBiome?: boolean;
  /** Spline control points [x, y, z] */
  waypoints: Array<[number, number, number]>;
  ramps: RampDef[];
  hazards: HazardDef[];
  cashBundles: CashDef[];
}

export interface RivalProfile {
  name: string;
  shirtColor: string;
  shortsColor: string;
  helmetColor: string;
  hairColor: string;
  skinColor: string;
  frameColor: string;
  accentColor: string;
  baseSpeed: number;
  skillJitter: number;
  preferredLane: number;
}

export interface SaveData {
  schemaVersion: number;
  totalCash: number;
  racesCompleted: number;
  highestLevelUnlocked: number;
  selectedBikeId: string;
  bestTimes: Record<string, number>;
  autoPedal: boolean;
}

export interface LeaderboardEntry {
  name: string;
  isPlayer: boolean;
  role: RacerRole;
  time: number;
  projected: boolean;
  place: number;
}

export interface RaceResult {
  levelId: number;
  mode: GameMode;
  totalRacers: number;
  place: number;
  time: number;
  trickPoints: number;
  trickBonusCash: number;
  placeReward: number;
  cashPickedUp: number;
  totalEarned: number;
  newlyUnlockedLevel: number | null;
  leaderboard: LeaderboardEntry[];
}

export interface GameHandle {
  state: {
    screen: GameScreen;
    mode: GameMode;
    roomCode: string | null;
    roomIsHost: boolean;
    level: number;
    totalLevels: number;
    highestUnlocked: number;
    difficulty: DifficultyTier;
    biome: string;
    biomeKind: BiomeKind;
    weather: WeatherKind;
    totalRacers: number;
    score: number;
    cash: number;
    rank: number;
    speedKmh: number;
    motionBlur: number;
    progress: number;
    hazardHits: number;
    barrierStops: number;
    carHits: number;
    crashes: number;
    lives: number;
    bgmPlaying: boolean;
    bgmTrack: string | null;
    bgmStep: number;
    player: {
      x: number;
      y: number;
      z: number;
      airborne: boolean;
      s: number;
      lateral: number;
      headingOffset: number;
      crashPhase: CrashPhase;
    };
  };
  sim(seconds: number): void;
  startLevel(levelId?: number): void;
  finishNow(): void;
  triggerTestCrash?(racerIndex?: number): void;
  setWeather?(weather: WeatherKind): void;
  pause(): void;
  resume(): void;
}

declare global {
  interface Window {
    game?: GameHandle;
  }
}
