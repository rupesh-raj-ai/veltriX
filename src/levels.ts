import type {
  BikeStyle,
  BiomeKind,
  CashDef,
  DifficultyTier,
  HazardDef,
  HazardType,
  LevelConfig,
  RampDef,
  RivalProfile,
  SaveData,
  WeatherKind,
} from './types';

export const TOTAL_LEVELS = 500;

export const BIKE_STYLES: BikeStyle[] = [
  {
    id: 'teal-breeze',
    name: 'Teal Breeze',
    frameColor: '#14b8c2',
    accentColor: '#facc15',
    unlockRaces: 0,
  },
  {
    id: 'sunset-bmx',
    name: 'Sunset BMX',
    frameColor: '#ff4b6e',
    accentColor: '#ffd43b',
    unlockRaces: 1,
  },
  {
    id: 'coral-carbon',
    name: 'Coral Carbon',
    frameColor: '#ff7b29',
    accentColor: '#38f2e6',
    unlockRaces: 3,
  },
  {
    id: 'gold-turbo',
    name: 'Gold Turbo',
    frameColor: '#f5b800',
    accentColor: '#ffffff',
    unlockRaces: 6,
  },
  {
    id: 'jungle-viper',
    name: 'Jungle Viper',
    frameColor: '#22c55e',
    accentColor: '#fde047',
    unlockRaces: 15,
  },
  {
    id: 'magma-pro',
    name: 'Magma Pro',
    frameColor: '#dc2626',
    accentColor: '#fb923c',
    unlockRaces: 35,
  },
  {
    id: 'neon-pulse',
    name: 'Neon Pulse',
    frameColor: '#8b5cf6',
    accentColor: '#22d3ee',
    unlockRaces: 65,
  },
  {
    id: 'apex-crown',
    name: 'Apex Crown',
    frameColor: '#f8fafc',
    accentColor: '#f59e0b',
    unlockRaces: 120,
  },
  {
    id: 'solar-mythic',
    name: 'Solar Mythic',
    frameColor: '#f97316',
    accentColor: '#fde047',
    unlockRaces: 250,
  },
  {
    id: 'grand-500',
    name: 'Grand 500',
    frameColor: '#0f172a',
    accentColor: '#38f2e6',
    unlockRaces: 400,
  },
];

export const RIVAL_PROFILES: RivalProfile[] = [
  {
    name: 'LilShredder',
    shirtColor: '#facc15',
    shortsColor: '#16658a',
    helmetColor: '#242938',
    hairColor: '#3b2416',
    skinColor: '#e8ae8c',
    frameColor: '#ff5252',
    accentColor: '#ffffff',
    baseSpeed: 21.8,
    skillJitter: 0.7,
    preferredLane: -2.2,
  },
  {
    name: 'xX_Spokes_Xx',
    shirtColor: '#22c7d6',
    shortsColor: '#21273b',
    helmetColor: '#facc15',
    hairColor: '#e6b84c',
    skinColor: '#f0bfa0',
    frameColor: '#ff7b29',
    accentColor: '#222222',
    baseSpeed: 21.3,
    skillJitter: 0.85,
    preferredLane: 2.1,
  },
  {
    name: 'SpokeWizard',
    shirtColor: '#f4f6fb',
    shortsColor: '#136b7d',
    helmetColor: '#18b8c7',
    hairColor: '#241812',
    skinColor: '#7a4b32',
    frameColor: '#1d4ed8',
    accentColor: '#38f2e6',
    baseSpeed: 20.6,
    skillJitter: 0.9,
    preferredLane: 0.9,
  },
  {
    name: 'ChainSnap',
    shirtColor: '#1e2b4d',
    shortsColor: '#909bb0',
    helmetColor: '#ff6d3b',
    hairColor: '#d9532b',
    skinColor: '#e5a785',
    frameColor: '#facc15',
    accentColor: '#1e293b',
    baseSpeed: 19.9,
    skillJitter: 0.95,
    preferredLane: -1.1,
  },
  {
    name: 'GripTapeGus',
    shirtColor: '#42d97d',
    shortsColor: '#28324a',
    helmetColor: '#ffffff',
    hairColor: '#4c3222',
    skinColor: '#c98863',
    frameColor: '#a855f7',
    accentColor: '#42f59b',
    baseSpeed: 19.2,
    skillJitter: 1.0,
    preferredLane: -2.4,
  },
  {
    name: 'DustBunny',
    shirtColor: '#ff6e9c',
    shortsColor: '#312445',
    helmetColor: '#ffd43b',
    hairColor: '#693b22',
    skinColor: '#f2c2a2',
    frameColor: '#34d399',
    accentColor: '#fde047',
    baseSpeed: 18.5,
    skillJitter: 1.05,
    preferredLane: 2.4,
  },
];

export const DEFAULT_SAVE: SaveData = {
  schemaVersion: 2,
  totalCash: 0,
  racesCompleted: 0,
  highestLevelUnlocked: 1,
  selectedBikeId: 'teal-breeze',
  bestTimes: {},
  autoPedal: false,
};

interface BiomePalette {
  kind: BiomeKind;
  name: string;
  badgeColor: string;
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
  hasTraffic: boolean;
  adjectives: string[];
  nouns: string[];
}

export const BIOMES: BiomePalette[] = [
  {
    kind: 'forest',
    name: 'Emerald Forest',
    badgeColor: '#16a34a',
    skyZenith: '#1d6f96',
    skyHorizon: '#9fe2c4',
    skyGround: '#1b3d2b',
    fogColor: '#8ecdb2',
    fogNear: 115,
    fogFar: 390,
    sunColor: '#fff5b8',
    sunPos: [120, 66, -320],
    hemiSky: '#d2f5e3',
    hemiGround: '#2f5e2a',
    hemiIntensity: 1.4,
    sunIntensity: 2.35,
    waterColor: '#1a6e63',
    roadColor: '#565c54',
    grassColor: '#2d7a36',
    sandColor: '#6d573e',
    hasTraffic: false,
    adjectives: ['Whispering', 'Emerald', 'Mossy', 'Timber', 'Canopy', 'Wildwood'],
    nouns: ['Pines', 'Trail', 'Hollow', 'Grove', 'Ridge', 'Run'],
  },
  {
    kind: 'city',
    name: 'Metro City',
    badgeColor: '#2563eb',
    skyZenith: '#2563a8',
    skyHorizon: '#b9d8f4',
    skyGround: '#283044',
    fogColor: '#a6c4e0',
    fogNear: 120,
    fogFar: 420,
    sunColor: '#fff0b3',
    sunPos: [130, 72, -310],
    hemiSky: '#dcecff',
    hemiGround: '#3e4659',
    hemiIntensity: 1.45,
    sunIntensity: 2.4,
    waterColor: '#23598a',
    roadColor: '#363d4d',
    grassColor: '#4c566a',
    sandColor: '#7a8499',
    hasTraffic: true,
    adjectives: ['Metro', 'Downtown', 'Skyline', 'Central', 'Midtown', 'Avenue'],
    nouns: ['Rush', 'Boulevard', 'Express', 'Circuit', 'Loop', 'Sprint'],
  },
  {
    kind: 'overbridge',
    name: 'Skyway Overbridge',
    badgeColor: '#f59e0b',
    skyZenith: '#2176c4',
    skyHorizon: '#ffd08a',
    skyGround: '#293e5c',
    fogColor: '#e8c499',
    fogNear: 130,
    fogFar: 460,
    sunColor: '#ffe082',
    sunPos: [-125, 58, -330],
    hemiSky: '#fff0d1',
    hemiGround: '#355070',
    hemiIntensity: 1.48,
    sunIntensity: 2.45,
    waterColor: '#1b6ca8',
    roadColor: '#3d4556',
    grassColor: '#4a5568',
    sandColor: '#64748b',
    hasTraffic: true,
    adjectives: ['Skyway', 'Highline', 'Viaduct', 'Harbour', 'Canyon', 'Grand'],
    nouns: ['Overbridge', 'Flyover', 'Span', 'Crossing', 'Deck', 'Causeway'],
  },
  {
    kind: 'mountain',
    name: 'Zigzag Mountain',
    badgeColor: '#dc2626',
    skyZenith: '#334e7d',
    skyHorizon: '#d9b5a0',
    skyGround: '#2c2b36',
    fogColor: '#c4b4ad',
    fogNear: 105,
    fogFar: 375,
    sunColor: '#ffe7a8',
    sunPos: [-135, 52, -320],
    hemiSky: '#e8e2dc',
    hemiGround: '#4a4440',
    hemiIntensity: 1.38,
    sunIntensity: 2.35,
    waterColor: '#2d4c6b',
    roadColor: '#4a4e59',
    grassColor: '#5c5e66',
    sandColor: '#7a756f',
    hasTraffic: false,
    adjectives: ['Zigzag', 'Crag', 'Alpine', 'Switchback', 'Summit', 'Granite'],
    nouns: ['Pass', 'Cliffs', 'Hairpins', 'Peak', 'Gorge', 'Ascent'],
  },
  {
    kind: 'coastal',
    name: 'Sunset Coast',
    badgeColor: '#ff6b6b',
    skyZenith: '#a84dc4',
    skyHorizon: '#ff9671',
    skyGround: '#3d2a4d',
    fogColor: '#f6a89e',
    fogNear: 135,
    fogFar: 460,
    sunColor: '#ffe37a',
    sunPos: [125, 48, -320],
    hemiSky: '#ffc8dd',
    hemiGround: '#4a7a2c',
    hemiIntensity: 1.45,
    sunIntensity: 2.4,
    waterColor: '#2e64b8',
    roadColor: '#e8c9ba',
    grassColor: '#56a322',
    sandColor: '#f0cf8e',
    hasTraffic: false,
    adjectives: ['Sunset', 'Coral', 'Golden', 'Breezy', 'Turquoise', 'Crimson'],
    nouns: ['Cove', 'Pier', 'Bay', 'Surf', 'Promenade', 'Headland'],
  },
  {
    kind: 'overbridge',
    name: 'Midnight Overbridge',
    badgeColor: '#8b5cf6',
    skyZenith: '#101438',
    skyHorizon: '#3c2c7a',
    skyGround: '#0d1326',
    fogColor: '#2c2559',
    fogNear: 105,
    fogFar: 370,
    sunColor: '#a6e9ff',
    sunPos: [110, 64, -315],
    hemiSky: '#8fa8e8',
    hemiGround: '#243054',
    hemiIntensity: 1.05,
    sunIntensity: 1.5,
    waterColor: '#112c61',
    roadColor: '#2e3548',
    grassColor: '#28324d',
    sandColor: '#3f4a6b',
    isNightBiome: true,
    hasTraffic: true,
    adjectives: ['Midnight', 'Neon', 'Starlight', 'Moonlit', 'Electric', 'Shadow'],
    nouns: ['Overbridge', 'Skyway', 'Flyover', 'Expressway', 'Span', 'Circuit'],
  },
];

const WEATHER_SEQUENCES: Record<BiomeKind, WeatherKind[][]> = {
  forest: [
    ['clear', 'fog', 'rain', 'night'],
    ['fog', 'rain', 'clear', 'night'],
    ['clear', 'rain', 'fog', 'clear'],
  ],
  city: [
    ['clear', 'rain', 'night', 'clear'],
    ['clear', 'fog', 'night', 'rain'],
    ['rain', 'night', 'fog', 'clear'],
  ],
  overbridge: [
    ['clear', 'fog', 'rain', 'night'],
    ['clear', 'night', 'rain', 'fog'],
    ['fog', 'night', 'rain', 'clear'],
  ],
  mountain: [
    ['clear', 'fog', 'rain', 'night'],
    ['fog', 'rain', 'night', 'fog'],
    ['clear', 'rain', 'fog', 'night'],
  ],
  coastal: [
    ['clear', 'rain', 'clear', 'night'],
    ['clear', 'fog', 'clear', 'rain'],
  ],
};

/** Mulberry32 deterministic PRNG */
function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getDifficultyTier(levelId: number): DifficultyTier {
  if (levelId <= 40) return 'Normal';
  if (levelId <= 130) return 'Hard';
  if (levelId <= 250) return 'Expert';
  if (levelId <= 380) return 'Master';
  return 'Legend';
}

export function getBiomeForLevel(levelId: number): BiomePalette {
  // Rotate every level so consecutive levels always feel dramatically different:
  // L1 Forest -> L2 City -> L3 Overbridge -> L4 Mountain Zigzag -> L5 Sunset Coast -> L6 Midnight Overbridge
  const idx = (levelId - 1) % BIOMES.length;
  return BIOMES[idx];
}

function makeCashLine(
  startT: number,
  count: number,
  stepT: number,
  offset: number,
  height = 0.75,
  value = 20,
): CashDef[] {
  const out: CashDef[] = [];
  for (let i = 0; i < count; i++) {
    const t = startT + i * stepT;
    if (t > 0.04 && t < 0.96) {
      out.push({ t, offset, height, value });
    }
  }
  return out;
}

function makeRampArcCash(ramp: RampDef, trackLength: number, value = 35): CashDef[] {
  const dtStep = 7.5 / Math.max(500, trackLength);
  return [
    { t: Math.min(0.96, ramp.t + dtStep * 1.0), offset: ramp.offset, height: 1.9, value },
    { t: Math.min(0.96, ramp.t + dtStep * 1.8), offset: ramp.offset, height: 2.5, value },
    { t: Math.min(0.96, ramp.t + dtStep * 2.6), offset: ramp.offset, height: 1.8, value },
  ];
}

const levelCache = new Map<number, LevelConfig>();

export function getLevelConfig(rawLevelId: number): LevelConfig {
  const levelId = Math.max(1, Math.min(TOTAL_LEVELS, Math.floor(rawLevelId)));
  const cached = levelCache.get(levelId);
  if (cached) return cached;

  const p = (levelId - 1) / (TOTAL_LEVELS - 1); // 0.0 at L1 .. 1.0 at L500
  const rng = createRng(levelId * 2654435761 + 1013904223);
  const biome = getBiomeForLevel(levelId);
  const difficultyLabel = getDifficultyTier(levelId);

  // 1. Track length scales from 1050m at Level 1 up to ~3400m at Level 500
  const baseLength = 1050 + Math.round(Math.pow(p, 0.85) * 2350 + (rng() - 0.5) * 70);
  const trackLength = levelId === 1 ? 1050 : Math.max(1050, baseLength);

  // 2. Road half-width: tighter from Level 1, narrowing further up to Level 500 while staying passable
  let baseHalfW = 7.6 - p * 1.9;
  if (biome.kind === 'mountain') {
    baseHalfW = Math.max(4.9, baseHalfW - 1.15);
  } else if (biome.kind === 'overbridge' || biome.kind === 'city') {
    baseHalfW = Math.max(6.8, baseHalfW + 0.35);
  }
  const roadHalfWidth = Number(baseHalfW.toFixed(2));

  // 3. Competitive Rival AI scaling (tough from Level 1, fierce by Level 500)
  const aiSpeedScale = Number((1.02 + Math.pow(p, 0.78) * 0.26).toFixed(3));
  const aiAccelScale = Number((4.2 + p * 3.0).toFixed(2));
  const aiCornerSkill = Number((6.4 + p * 3.8).toFixed(2));
  const aiHazardDodge = Number((0.56 + p * 0.42).toFixed(2));

  // 4. Deterministic track name with milestone circuits
  let name: string;
  if (levelId === 1) name = 'Whispering Pines';
  else if (levelId === 2) name = 'Metro Rush';
  else if (levelId === 3) name = 'Skyway Overbridge';
  else if (levelId === 4) name = 'Zigzag Summit';
  else if (levelId === 5) name = 'Sunset Cove';
  else if (levelId === 6) name = 'Midnight Flyover';
  else if (levelId === 100) name = 'Century Sprint';
  else if (levelId === 200) name = 'Bicentennial Blitz';
  else if (levelId === 300) name = 'Triple Crown Pass';
  else if (levelId === 400) name = 'Titan Overbridge';
  else if (levelId === TOTAL_LEVELS) name = 'Grand 500 Apex';
  else {
    const adj = biome.adjectives[Math.floor(rng() * biome.adjectives.length)];
    const noun = biome.nouns[Math.floor(rng() * biome.nouns.length)];
    const tierSuffix =
      levelId > 400
        ? ' Legend'
        : levelId > 300
          ? ' Apex'
          : levelId > 200
            ? ' Extreme'
            : levelId > 100
              ? ' Pro'
              : levelId > 40
                ? ' Rush'
                : '';
    name = `${adj} ${noun}${tierSuffix}`;
  }

  // 5. Generate spline waypoints — engaging curves from L1, relentless hairpins & hills by L500
  const isMountain = biome.kind === 'mountain';
  const isOverbridge = biome.kind === 'overbridge';
  const isCity = biome.kind === 'city';

  const segmentStepZ = isMountain
    ? Math.max(36, 48 - p * 12)
    : Math.max(48, 72 - p * 24);
  const numSegments = Math.max(16, Math.round(trackLength / segmentStepZ));
  const waypoints: Array<[number, number, number]> = [
    [0, 0, 0],
    [0, 0, -64], // Starting grid straight
  ];

  const curveAmp = isMountain
    ? 52 + p * 44
    : isCity
      ? 28 + p * 36
      : isOverbridge
        ? 34 + p * 40
        : 38 + p * 46;
  const elevAmp = isMountain
    ? 13.0 + p * 13.5
    : isOverbridge
      ? 7.5 + p * 7.0
      : isCity
        ? 2.8 + p * 3.6
        : 5.5 + p * 9.0;

  let curX = 0;
  let curY = 0;
  let curZ = -64;
  let bendSign = rng() < 0.5 ? 1 : -1;

  for (let i = 2; i <= numSegments; i++) {
    const frac = i / numSegments;
    const isFinalApproach = i >= numSegments - 1;
    curZ -= segmentStepZ;

    if (isFinalApproach) {
      curX *= 0.35;
      curY *= 0.25;
    } else if (isMountain) {
      // Sharp alternating zigzag S-curves & hairpin switchbacks!
      bendSign = -bendSign;
      const zigzagSwing = (0.76 + rng() * 0.44) * curveAmp;
      curX = Math.max(-145, Math.min(145, bendSign * zigzagSwing));
      const climbWave = Math.sin(frac * Math.PI * (3 + Math.floor(p * 5))) * 0.5 + 0.5;
      curY = Math.max(0, 3.2 + (climbWave * 0.72 + rng() * 0.28) * elevAmp);
    } else {
      const flipChance = 0.58 + p * 0.32;
      if (rng() < flipChance) bendSign = -bendSign;

      const hairpinBoost = rng() < 0.28 + p * 0.28 ? 1.48 : 1.0;
      const targetX = bendSign * (0.52 + rng() * 0.48) * curveAmp * hairpinBoost;
      curX = Math.max(-135, Math.min(135, curX * 0.28 + targetX * 0.72));

      if (isOverbridge) {
        // Sweeping elevated arch profile along the overbridge
        const bridgeArc = Math.sin(frac * Math.PI) * elevAmp + Math.sin(frac * Math.PI * 3) * 2.5;
        curY = Math.max(0, bridgeArc);
      } else {
        const hillWave = Math.sin(frac * Math.PI * (2 + Math.floor(p * 5))) * 0.5 + 0.5;
        curY = Math.max(0, (hillWave * 0.65 + rng() * 0.35) * elevAmp);
      }
    }

    waypoints.push([
      Number(curX.toFixed(1)),
      Number(curY.toFixed(1)),
      Number(curZ.toFixed(1)),
    ]);
  }
  waypoints.push([0, 0, Number((curZ - 64).toFixed(1))]);

  // 6. Ramps (essential for boosting past tough rivals)
  const rampCount = Math.min(20, 5 + Math.floor(p * 15));
  const ramps: RampDef[] = [];
  const maxRampOffset = Math.max(1.8, roadHalfWidth - 2.3);
  for (let i = 0; i < rampCount; i++) {
    const bandStart = 0.08 + (i / rampCount) * 0.84;
    const bandSpan = 0.74 / rampCount;
    const t = Number((bandStart + rng() * bandSpan * 0.55).toFixed(3));
    const lanePick = (i % 3) - 1;
    const offset = Number(
      Math.max(
        -maxRampOffset,
        Math.min(maxRampOffset, lanePick * (0.65 + rng() * 0.35) * maxRampOffset),
      ).toFixed(2),
    );
    const launchSpeed = Number((10.5 + p * 2.8 + rng() * 0.6).toFixed(2));
    ramps.push({ t, offset, launchSpeed });
  }
  ramps.sort((a, b) => a.t - b.t);

  // 7. Hazards — Tough & varied from Level 1 onward (barriers, moving sweepers, mud, cones)
  const hazards: HazardDef[] = [];
  const hazardCount = Math.min(80, Math.round(14 + Math.pow(p, 0.8) * 58) + (isMountain ? 6 : 0));
  const minSpacingT = Math.max(16, 22 - p * 6) / trackLength;
  const rampClearT = 24 / trackLength;
  const maxHazOffset = Math.max(1.4, roadHalfWidth - 1.55);

  let attempts = 0;
  while (hazards.length < hazardCount && attempts < hazardCount * 12) {
    attempts++;
    const t = Number((0.07 + rng() * 0.86).toFixed(4));

    if (ramps.some((r) => Math.abs(r.t - t) < rampClearT)) continue;
    if (hazards.some((h) => Math.abs(h.t - t) < minSpacingT)) continue;

    let type: HazardType;
    const roll = rng();
    if (roll < 0.42 + p * 0.14) {
      // Solid road barriers from Level 1!
      type = 'barrier';
    } else if (roll < 0.62 + p * 0.14) {
      // Moving sweeping hazard from Level 1!
      type = 'mover';
    } else if (!isOverbridge && !isCity && roll < 0.82) {
      type = 'mud';
    } else {
      type = 'cone';
    }

    const offset = Number(((rng() * 2 - 1) * maxHazOffset).toFixed(2));
    if (type === 'cone') {
      hazards.push({
        t,
        offset,
        type,
        halfWidth: 0.95,
        halfLength: 0.9,
        clearHeight: 0.65,
      });
    } else if (type === 'mud') {
      hazards.push({
        t,
        offset: Number((offset * 0.8).toFixed(2)),
        type,
        halfWidth: 1.75,
        halfLength: 2.9,
        clearHeight: 0.25,
      });
    } else if (type === 'barrier') {
      // Solid impassable road barrier (cyclist stops dead & must steer around)
      hazards.push({
        t,
        offset: Number((offset * 0.78).toFixed(2)),
        type,
        halfWidth: 1.55,
        halfLength: 0.55,
        clearHeight: 1.38,
      });
    } else {
      const sweepRange = Number(Math.max(1.6, roadHalfWidth - 1.85).toFixed(2));
      const sweepSpeed = Number((1.7 + p * 2.2 + rng() * 0.5).toFixed(2));
      hazards.push({
        t,
        offset: 0,
        type: 'mover',
        halfWidth: 0.95,
        halfLength: 0.95,
        clearHeight: 0.95,
        sweepRange,
        sweepSpeed,
        phase: Number((rng() * Math.PI * 2).toFixed(2)),
      });
    }
  }
  hazards.sort((a, b) => a.t - b.t);

  // 8. Traffic cars & trucks on Overbridge & City tracks (scales densely up to Level 500)
  const hasTraffic = biome.hasTraffic;
  const trafficCount = hasTraffic
    ? Math.min(28, (isOverbridge ? 11 : 8) + Math.floor(p * 16))
    : 0;

  // 9. Dynamic mid-race weather sequence (shifts 3 times along the course!)
  const seqList = WEATHER_SEQUENCES[biome.kind];
  const baseSeq = seqList[(levelId - 1) % seqList.length];
  const weatherStages: WeatherKind[] = biome.isNightBiome
    ? ['night', 'rain', 'fog', 'night']
    : [...baseSeq];

  // 10. Cash bundles
  const cashBundles: CashDef[] = [];
  const baseCashVal = 25 + Math.floor(levelId / 10) * 5;
  for (const r of ramps) {
    cashBundles.push(...makeRampArcCash(r, trackLength, baseCashVal + 15));
  }
  const lineCount = Math.min(12, 5 + Math.floor(p * 7));
  for (let i = 0; i < lineCount; i++) {
    const startT = 0.08 + (i / lineCount) * 0.76 + rng() * 0.04;
    const offset = Number(((rng() * 2 - 1) * (roadHalfWidth - 1.8)).toFixed(2));
    const stepT = 10.5 / trackLength;
    cashBundles.push(...makeCashLine(startT, 4, stepT, offset, 0.75, baseCashVal));
  }

  const featureTags: string[] = [];
  if (hasTraffic) featureTags.push(`${trafficCount} cars & trucks`);
  if (isMountain) featureTags.push('Zigzag');
  featureTags.push(`${hazards.length} hazards`);
  const subtitle = `${trackLength} m · ${(roadHalfWidth * 2).toFixed(0)} m wide · ${featureTags.join(' · ')}`;

  const config: LevelConfig = {
    id: levelId,
    name,
    biomeKind: biome.kind,
    biomeName: biome.name,
    biomeColor: biome.badgeColor,
    difficultyLabel,
    subtitle,
    trackLength,
    roadHalfWidth,
    hasTraffic,
    trafficCount,
    weatherStages,
    aiSpeedScale,
    aiAccelScale,
    aiCornerSkill,
    aiHazardDodge,
    skyZenith: biome.skyZenith,
    skyHorizon: biome.skyHorizon,
    skyGround: biome.skyGround,
    fogColor: biome.fogColor,
    fogNear: biome.fogNear,
    fogFar: biome.fogFar,
    sunColor: biome.sunColor,
    sunPos: biome.sunPos,
    hemiSky: biome.hemiSky,
    hemiGround: biome.hemiGround,
    hemiIntensity: biome.hemiIntensity,
    sunIntensity: biome.sunIntensity,
    waterColor: biome.waterColor,
    roadColor: biome.roadColor,
    grassColor: biome.grassColor,
    sandColor: biome.sandColor,
    isNightBiome: biome.isNightBiome,
    waypoints,
    ramps,
    hazards,
    cashBundles,
  };

  levelCache.set(levelId, config);
  return config;
}

const EXTRA_SHIRTS = ['#ff5e62', '#38bdf8', '#a3e635', '#f59e0b', '#c084fc', '#2dd4bf', '#fb7185', '#facc15', '#60a5fa', '#4ade80'];
const EXTRA_SHORTS = ['#1e293b', '#312e81', '#164e63', '#3f1d38', '#1f2937', '#27272a'];
const EXTRA_HELMETS = ['#ffffff', '#ffd43b', '#38f2e6', '#ff5252', '#242938', '#a3e635', '#f472b6'];
const EXTRA_FRAMES = ['#ef4444', '#06b6d4', '#8b5cf6', '#f97316', '#10b981', '#eab308', '#ec4899', '#3b82f6'];
const EXTRA_HAIR = ['#3b2416', '#241812', '#d97706', '#92400e', '#1e1b4b', '#7c2d12'];
const EXTRA_SKIN = ['#f2c2a2', '#e8ae8c', '#c98863', '#9d6644', '#7a4b32'];
const EXTRA_BOT_NAMES = [
  'TurboTide', 'CoralCruiser', 'PedalStorm', 'WaveRider', 'MangoSprint',
  'CocoDrift', 'SunChaser', 'ReefRacer', 'BreezeBolt', 'LagoonDash',
  'ApexSpin', 'SandShark', 'PalmPacer', 'TropicFlash', 'Slipstream',
  'CadenceKing', 'AeroSpark', 'DriftKing', 'VelociTide', 'GaleForce',
  'PebblePop', 'SurfStreak', 'CrankVibe', 'NitroCoast',
];

export function createProceduralRivalProfile(
  index: number,
  roadHalfWidth: number,
  customName?: string,
  colorOverride?: { shirtColor?: string; frameColor?: string; accentColor?: string; helmetColor?: string },
): RivalProfile {
  if (!customName && index < RIVAL_PROFILES.length) {
    const base = RIVAL_PROFILES[index];
    const laneSpan = Math.max(2.0, roadHalfWidth - 1.5);
    const laneFrac = ((index % 5) - 2) / 2; // -1..+1
    return {
      ...base,
      preferredLane: Number((laneFrac * laneSpan * 0.85).toFixed(2)),
    };
  }

  const name =
    customName ??
    (index < EXTRA_BOT_NAMES.length + RIVAL_PROFILES.length
      ? EXTRA_BOT_NAMES[index - RIVAL_PROFILES.length]
      : `BotRider_${index + 1}`);
  const laneSpan = Math.max(2.0, roadHalfWidth - 1.5);
  const laneSlot = ((index * 7) % 9) / 4 - 1; // deterministic spread in [-1, +1]
  const speedTier = 18.4 + ((index * 13) % 10) * 0.38; // 18.4 .. 21.82

  return {
    name,
    shirtColor: colorOverride?.shirtColor ?? EXTRA_SHIRTS[index % EXTRA_SHIRTS.length],
    shortsColor: EXTRA_SHORTS[index % EXTRA_SHORTS.length],
    helmetColor: colorOverride?.helmetColor ?? EXTRA_HELMETS[index % EXTRA_HELMETS.length],
    hairColor: EXTRA_HAIR[index % EXTRA_HAIR.length],
    skinColor: EXTRA_SKIN[index % EXTRA_SKIN.length],
    frameColor: colorOverride?.frameColor ?? EXTRA_FRAMES[index % EXTRA_FRAMES.length],
    accentColor: colorOverride?.accentColor ?? EXTRA_HELMETS[(index + 2) % EXTRA_HELMETS.length],
    baseSpeed: Number(speedTier.toFixed(2)),
    skillJitter: Number((0.65 + (index % 5) * 0.1).toFixed(2)),
    preferredLane: Number((laneSlot * laneSpan * 0.88).toFixed(2)),
  };
}

export function getOrdinal(place: number): string {
  const mod100 = place % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${place}th`;
  const mod10 = place % 10;
  if (mod10 === 1) return `${place}st`;
  if (mod10 === 2) return `${place}nd`;
  if (mod10 === 3) return `${place}rd`;
  return `${place}th`;
}

export function getPlaceReward(place: number, levelId: number): number {
  const base = [900, 750, 625, 525, 450, 380, 320, 270, 230, 200][Math.min(9, Math.max(0, place - 1))];
  return Math.round(base * (1 + (levelId - 1) * 0.06));
}
