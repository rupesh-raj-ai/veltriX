var __defProp = Object.defineProperty;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);

// src/main.ts
import * as THREE8 from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

// src/webkit/platform.js
var HOST_STORAGE_TIMEOUT_MS = 2e3;
var timedOutStorages = /* @__PURE__ */ new WeakSet();
function getPillowfort() {
  return globalThis.pillowfort;
}
function callHostStorage(storage, fn) {
  if (timedOutStorages.has(storage)) {
    return Promise.reject(new Error("Host storage timed out"));
  }
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      timedOutStorages.add(storage);
      console.warn(
        "[web-kit] host storage timed out; falling back to localStorage for this session."
      );
      reject(new Error("Host storage timed out"));
    }, HOST_STORAGE_TIMEOUT_MS);
    Promise.resolve().then(fn).then(
      (value) => {
        clearTimeout(timer);
        if (!settled) {
          settled = true;
          resolve(value);
        }
      },
      (err) => {
        clearTimeout(timer);
        if (!settled) {
          settled = true;
          reject(err);
        }
      }
    );
  });
}
function readLocalStorage(key, defaultValue) {
  try {
    const raw = globalThis.localStorage?.getItem(key);
    if (raw === null || raw === void 0) return defaultValue;
    return JSON.parse(raw);
  } catch {
    return defaultValue;
  }
}
function writeLocalStorage(key, value) {
  try {
    if (value === void 0) {
      globalThis.localStorage?.removeItem(key);
      return;
    }
    const serialized = JSON.stringify(value);
    if (serialized !== void 0) {
      globalThis.localStorage?.setItem(key, serialized);
    }
  } catch {
  }
}
async function loadState(key, defaultValue) {
  const storage = getPillowfort()?.storage;
  if (storage?.get) {
    try {
      const value = await callHostStorage(
        storage,
        () => storage.get(key, defaultValue)
      );
      return value === null || value === void 0 ? defaultValue : value;
    } catch {
    }
  }
  return readLocalStorage(key, defaultValue);
}
async function saveState(key, value) {
  const storage = getPillowfort()?.storage;
  if (storage?.set) {
    try {
      return await callHostStorage(storage, () => storage.set(key, value));
    } catch {
    }
  }
  writeLocalStorage(key, value);
  return value;
}
function mirrorAutoSaveToLocalStorage(data, options) {
  if (data === void 0 || data === null) return;
  if (options.key) {
    writeLocalStorage(options.key, data);
  } else if (typeof data === "object" && !Array.isArray(data)) {
    for (const [k, v] of Object.entries(data)) {
      if (v !== void 0) writeLocalStorage(k, v);
    }
  }
}
async function persistAutoSaveResult(data, options) {
  if (data === void 0 || data === null) return;
  if (options.key) {
    await saveState(options.key, data);
  } else if (typeof data === "object" && !Array.isArray(data)) {
    await Promise.all(
      Object.entries(data).filter(([, v]) => v !== void 0).map(([k, v]) => saveState(k, v))
    );
  }
}
function registerAutoSave(callback, options = {}) {
  const storage = getPillowfort()?.storage;
  if (storage?.onAutoSave && !timedOutStorages.has(storage)) {
    return storage.onAutoSave(async (reason) => {
      const data = await callback(reason);
      if (timedOutStorages.has(storage)) {
        await persistAutoSaveResult(data, options);
        return void 0;
      }
      mirrorAutoSaveToLocalStorage(data, options);
      return data;
    }, options);
  }
  let disposed = false;
  const run = async (reason) => {
    if (disposed) return;
    try {
      const data = await callback(reason);
      await persistAutoSaveResult(data, options);
    } catch (error) {
      console.error("[web-kit] auto-save:", error);
    }
  };
  const abort = new AbortController();
  const listenerOpts = { signal: abort.signal };
  const doc = globalThis.document;
  const win = globalThis.window;
  doc?.addEventListener(
    "visibilitychange",
    () => {
      if (doc?.visibilityState === "hidden") void run("visibilitychange");
    },
    listenerOpts
  );
  win?.addEventListener("pagehide", () => void run("pagehide"), listenerOpts);
  const rawInterval = options.intervalMs ?? 1e4;
  let timer = null;
  if (Number.isFinite(rawInterval) && rawInterval > 0) {
    const clampedMs = Math.max(1e3, rawInterval);
    timer = setInterval(() => void run("interval"), clampedMs);
  }
  return () => {
    disposed = true;
    abort.abort();
    if (timer !== null) clearInterval(timer);
  };
}

// src/levels.ts
var TOTAL_LEVELS = 500;
var BIKE_STYLES = [
  {
    id: "teal-breeze",
    name: "Teal Breeze",
    frameColor: "#14b8c2",
    accentColor: "#facc15",
    unlockRaces: 0
  },
  {
    id: "sunset-bmx",
    name: "Sunset BMX",
    frameColor: "#ff4b6e",
    accentColor: "#ffd43b",
    unlockRaces: 1
  },
  {
    id: "coral-carbon",
    name: "Coral Carbon",
    frameColor: "#ff7b29",
    accentColor: "#38f2e6",
    unlockRaces: 3
  },
  {
    id: "gold-turbo",
    name: "Gold Turbo",
    frameColor: "#f5b800",
    accentColor: "#ffffff",
    unlockRaces: 6
  },
  {
    id: "jungle-viper",
    name: "Jungle Viper",
    frameColor: "#22c55e",
    accentColor: "#fde047",
    unlockRaces: 15
  },
  {
    id: "magma-pro",
    name: "Magma Pro",
    frameColor: "#dc2626",
    accentColor: "#fb923c",
    unlockRaces: 35
  },
  {
    id: "neon-pulse",
    name: "Neon Pulse",
    frameColor: "#8b5cf6",
    accentColor: "#22d3ee",
    unlockRaces: 65
  },
  {
    id: "apex-crown",
    name: "Apex Crown",
    frameColor: "#f8fafc",
    accentColor: "#f59e0b",
    unlockRaces: 120
  },
  {
    id: "solar-mythic",
    name: "Solar Mythic",
    frameColor: "#f97316",
    accentColor: "#fde047",
    unlockRaces: 250
  },
  {
    id: "grand-500",
    name: "Grand 500",
    frameColor: "#0f172a",
    accentColor: "#38f2e6",
    unlockRaces: 400
  }
];
var RIVAL_PROFILES = [
  {
    name: "LilShredder",
    shirtColor: "#facc15",
    shortsColor: "#16658a",
    helmetColor: "#242938",
    hairColor: "#3b2416",
    skinColor: "#e8ae8c",
    frameColor: "#ff5252",
    accentColor: "#ffffff",
    baseSpeed: 21.8,
    skillJitter: 0.7,
    preferredLane: -2.2
  },
  {
    name: "xX_Spokes_Xx",
    shirtColor: "#22c7d6",
    shortsColor: "#21273b",
    helmetColor: "#facc15",
    hairColor: "#e6b84c",
    skinColor: "#f0bfa0",
    frameColor: "#ff7b29",
    accentColor: "#222222",
    baseSpeed: 21.3,
    skillJitter: 0.85,
    preferredLane: 2.1
  },
  {
    name: "SpokeWizard",
    shirtColor: "#f4f6fb",
    shortsColor: "#136b7d",
    helmetColor: "#18b8c7",
    hairColor: "#241812",
    skinColor: "#7a4b32",
    frameColor: "#1d4ed8",
    accentColor: "#38f2e6",
    baseSpeed: 20.6,
    skillJitter: 0.9,
    preferredLane: 0.9
  },
  {
    name: "ChainSnap",
    shirtColor: "#1e2b4d",
    shortsColor: "#909bb0",
    helmetColor: "#ff6d3b",
    hairColor: "#d9532b",
    skinColor: "#e5a785",
    frameColor: "#facc15",
    accentColor: "#1e293b",
    baseSpeed: 19.9,
    skillJitter: 0.95,
    preferredLane: -1.1
  },
  {
    name: "GripTapeGus",
    shirtColor: "#42d97d",
    shortsColor: "#28324a",
    helmetColor: "#ffffff",
    hairColor: "#4c3222",
    skinColor: "#c98863",
    frameColor: "#a855f7",
    accentColor: "#42f59b",
    baseSpeed: 19.2,
    skillJitter: 1,
    preferredLane: -2.4
  },
  {
    name: "DustBunny",
    shirtColor: "#ff6e9c",
    shortsColor: "#312445",
    helmetColor: "#ffd43b",
    hairColor: "#693b22",
    skinColor: "#f2c2a2",
    frameColor: "#34d399",
    accentColor: "#fde047",
    baseSpeed: 18.5,
    skillJitter: 1.05,
    preferredLane: 2.4
  }
];
var DEFAULT_SAVE = {
  schemaVersion: 2,
  totalCash: 0,
  racesCompleted: 0,
  highestLevelUnlocked: 1,
  selectedBikeId: "teal-breeze",
  bestTimes: {},
  autoPedal: false
};
var BIOMES = [
  {
    kind: "forest",
    name: "Emerald Forest",
    badgeColor: "#16a34a",
    skyZenith: "#1d6f96",
    skyHorizon: "#9fe2c4",
    skyGround: "#1b3d2b",
    fogColor: "#8ecdb2",
    fogNear: 115,
    fogFar: 390,
    sunColor: "#fff5b8",
    sunPos: [120, 66, -320],
    hemiSky: "#d2f5e3",
    hemiGround: "#2f5e2a",
    hemiIntensity: 1.4,
    sunIntensity: 2.35,
    waterColor: "#1a6e63",
    roadColor: "#565c54",
    grassColor: "#2d7a36",
    sandColor: "#6d573e",
    hasTraffic: false,
    adjectives: ["Whispering", "Emerald", "Mossy", "Timber", "Canopy", "Wildwood"],
    nouns: ["Pines", "Trail", "Hollow", "Grove", "Ridge", "Run"]
  },
  {
    kind: "city",
    name: "Metro City",
    badgeColor: "#2563eb",
    skyZenith: "#2563a8",
    skyHorizon: "#b9d8f4",
    skyGround: "#283044",
    fogColor: "#a6c4e0",
    fogNear: 120,
    fogFar: 420,
    sunColor: "#fff0b3",
    sunPos: [130, 72, -310],
    hemiSky: "#dcecff",
    hemiGround: "#3e4659",
    hemiIntensity: 1.45,
    sunIntensity: 2.4,
    waterColor: "#23598a",
    roadColor: "#363d4d",
    grassColor: "#4c566a",
    sandColor: "#7a8499",
    hasTraffic: true,
    adjectives: ["Metro", "Downtown", "Skyline", "Central", "Midtown", "Avenue"],
    nouns: ["Rush", "Boulevard", "Express", "Circuit", "Loop", "Sprint"]
  },
  {
    kind: "overbridge",
    name: "Skyway Overbridge",
    badgeColor: "#f59e0b",
    skyZenith: "#2176c4",
    skyHorizon: "#ffd08a",
    skyGround: "#293e5c",
    fogColor: "#e8c499",
    fogNear: 130,
    fogFar: 460,
    sunColor: "#ffe082",
    sunPos: [-125, 58, -330],
    hemiSky: "#fff0d1",
    hemiGround: "#355070",
    hemiIntensity: 1.48,
    sunIntensity: 2.45,
    waterColor: "#1b6ca8",
    roadColor: "#3d4556",
    grassColor: "#4a5568",
    sandColor: "#64748b",
    hasTraffic: true,
    adjectives: ["Skyway", "Highline", "Viaduct", "Harbour", "Canyon", "Grand"],
    nouns: ["Overbridge", "Flyover", "Span", "Crossing", "Deck", "Causeway"]
  },
  {
    kind: "mountain",
    name: "Zigzag Mountain",
    badgeColor: "#dc2626",
    skyZenith: "#334e7d",
    skyHorizon: "#d9b5a0",
    skyGround: "#2c2b36",
    fogColor: "#c4b4ad",
    fogNear: 105,
    fogFar: 375,
    sunColor: "#ffe7a8",
    sunPos: [-135, 52, -320],
    hemiSky: "#e8e2dc",
    hemiGround: "#4a4440",
    hemiIntensity: 1.38,
    sunIntensity: 2.35,
    waterColor: "#2d4c6b",
    roadColor: "#4a4e59",
    grassColor: "#5c5e66",
    sandColor: "#7a756f",
    hasTraffic: false,
    adjectives: ["Zigzag", "Crag", "Alpine", "Switchback", "Summit", "Granite"],
    nouns: ["Pass", "Cliffs", "Hairpins", "Peak", "Gorge", "Ascent"]
  },
  {
    kind: "coastal",
    name: "Sunset Coast",
    badgeColor: "#ff6b6b",
    skyZenith: "#a84dc4",
    skyHorizon: "#ff9671",
    skyGround: "#3d2a4d",
    fogColor: "#f6a89e",
    fogNear: 135,
    fogFar: 460,
    sunColor: "#ffe37a",
    sunPos: [125, 48, -320],
    hemiSky: "#ffc8dd",
    hemiGround: "#4a7a2c",
    hemiIntensity: 1.45,
    sunIntensity: 2.4,
    waterColor: "#2e64b8",
    roadColor: "#e8c9ba",
    grassColor: "#56a322",
    sandColor: "#f0cf8e",
    hasTraffic: false,
    adjectives: ["Sunset", "Coral", "Golden", "Breezy", "Turquoise", "Crimson"],
    nouns: ["Cove", "Pier", "Bay", "Surf", "Promenade", "Headland"]
  },
  {
    kind: "overbridge",
    name: "Midnight Overbridge",
    badgeColor: "#8b5cf6",
    skyZenith: "#101438",
    skyHorizon: "#3c2c7a",
    skyGround: "#0d1326",
    fogColor: "#2c2559",
    fogNear: 105,
    fogFar: 370,
    sunColor: "#a6e9ff",
    sunPos: [110, 64, -315],
    hemiSky: "#8fa8e8",
    hemiGround: "#243054",
    hemiIntensity: 1.05,
    sunIntensity: 1.5,
    waterColor: "#112c61",
    roadColor: "#2e3548",
    grassColor: "#28324d",
    sandColor: "#3f4a6b",
    isNightBiome: true,
    hasTraffic: true,
    adjectives: ["Midnight", "Neon", "Starlight", "Moonlit", "Electric", "Shadow"],
    nouns: ["Overbridge", "Skyway", "Flyover", "Expressway", "Span", "Circuit"]
  }
];
var WEATHER_SEQUENCES = {
  forest: [
    ["clear", "fog", "rain", "night"],
    ["fog", "rain", "clear", "night"],
    ["clear", "rain", "fog", "clear"]
  ],
  city: [
    ["clear", "rain", "night", "clear"],
    ["clear", "fog", "night", "rain"],
    ["rain", "night", "fog", "clear"]
  ],
  overbridge: [
    ["clear", "fog", "rain", "night"],
    ["clear", "night", "rain", "fog"],
    ["fog", "night", "rain", "clear"]
  ],
  mountain: [
    ["clear", "fog", "rain", "night"],
    ["fog", "rain", "night", "fog"],
    ["clear", "rain", "fog", "night"]
  ],
  coastal: [
    ["clear", "rain", "clear", "night"],
    ["clear", "fog", "clear", "rain"]
  ]
};
function createRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = a + 1831565813 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function getDifficultyTier(levelId) {
  if (levelId <= 40) return "Normal";
  if (levelId <= 130) return "Hard";
  if (levelId <= 250) return "Expert";
  if (levelId <= 380) return "Master";
  return "Legend";
}
function getBiomeForLevel(levelId) {
  const idx = (levelId - 1) % BIOMES.length;
  return BIOMES[idx];
}
function makeCashLine(startT, count, stepT, offset, height = 0.75, value = 20) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const t = startT + i * stepT;
    if (t > 0.04 && t < 0.96) {
      out.push({ t, offset, height, value });
    }
  }
  return out;
}
function makeRampArcCash(ramp, trackLength, value = 35) {
  const dtStep = 7.5 / Math.max(500, trackLength);
  return [
    { t: Math.min(0.96, ramp.t + dtStep * 1), offset: ramp.offset, height: 1.9, value },
    { t: Math.min(0.96, ramp.t + dtStep * 1.8), offset: ramp.offset, height: 2.5, value },
    { t: Math.min(0.96, ramp.t + dtStep * 2.6), offset: ramp.offset, height: 1.8, value }
  ];
}
var levelCache = /* @__PURE__ */ new Map();
function getLevelConfig(rawLevelId) {
  const levelId = Math.max(1, Math.min(TOTAL_LEVELS, Math.floor(rawLevelId)));
  const cached = levelCache.get(levelId);
  if (cached) return cached;
  const p = (levelId - 1) / (TOTAL_LEVELS - 1);
  const rng = createRng(levelId * 2654435761 + 1013904223);
  const biome = getBiomeForLevel(levelId);
  const difficultyLabel = getDifficultyTier(levelId);
  const baseLength = 1050 + Math.round(Math.pow(p, 0.85) * 2350 + (rng() - 0.5) * 70);
  const trackLength = levelId === 1 ? 1050 : Math.max(1050, baseLength);
  let baseHalfW = 7.6 - p * 1.9;
  if (biome.kind === "mountain") {
    baseHalfW = Math.max(4.9, baseHalfW - 1.15);
  } else if (biome.kind === "overbridge" || biome.kind === "city") {
    baseHalfW = Math.max(6.8, baseHalfW + 0.35);
  }
  const roadHalfWidth = Number(baseHalfW.toFixed(2));
  const aiSpeedScale = Number((1.02 + Math.pow(p, 0.78) * 0.26).toFixed(3));
  const aiAccelScale = Number((4.2 + p * 3).toFixed(2));
  const aiCornerSkill = Number((6.4 + p * 3.8).toFixed(2));
  const aiHazardDodge = Number((0.56 + p * 0.42).toFixed(2));
  let name;
  if (levelId === 1) name = "Whispering Pines";
  else if (levelId === 2) name = "Metro Rush";
  else if (levelId === 3) name = "Skyway Overbridge";
  else if (levelId === 4) name = "Zigzag Summit";
  else if (levelId === 5) name = "Sunset Cove";
  else if (levelId === 6) name = "Midnight Flyover";
  else if (levelId === 100) name = "Century Sprint";
  else if (levelId === 200) name = "Bicentennial Blitz";
  else if (levelId === 300) name = "Triple Crown Pass";
  else if (levelId === 400) name = "Titan Overbridge";
  else if (levelId === TOTAL_LEVELS) name = "Grand 500 Apex";
  else {
    const adj = biome.adjectives[Math.floor(rng() * biome.adjectives.length)];
    const noun = biome.nouns[Math.floor(rng() * biome.nouns.length)];
    const tierSuffix = levelId > 400 ? " Legend" : levelId > 300 ? " Apex" : levelId > 200 ? " Extreme" : levelId > 100 ? " Pro" : levelId > 40 ? " Rush" : "";
    name = `${adj} ${noun}${tierSuffix}`;
  }
  const isMountain = biome.kind === "mountain";
  const isOverbridge = biome.kind === "overbridge";
  const isCity = biome.kind === "city";
  const segmentStepZ = isMountain ? Math.max(36, 48 - p * 12) : Math.max(48, 72 - p * 24);
  const numSegments = Math.max(16, Math.round(trackLength / segmentStepZ));
  const waypoints = [
    [0, 0, 0],
    [0, 0, -64]
    // Starting grid straight
  ];
  const curveAmp = isMountain ? 52 + p * 44 : isCity ? 28 + p * 36 : isOverbridge ? 34 + p * 40 : 38 + p * 46;
  const elevAmp = isMountain ? 13 + p * 13.5 : isOverbridge ? 7.5 + p * 7 : isCity ? 2.8 + p * 3.6 : 5.5 + p * 9;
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
      bendSign = -bendSign;
      const zigzagSwing = (0.76 + rng() * 0.44) * curveAmp;
      curX = Math.max(-145, Math.min(145, bendSign * zigzagSwing));
      const climbWave = Math.sin(frac * Math.PI * (3 + Math.floor(p * 5))) * 0.5 + 0.5;
      curY = Math.max(0, 3.2 + (climbWave * 0.72 + rng() * 0.28) * elevAmp);
    } else {
      const flipChance = 0.58 + p * 0.32;
      if (rng() < flipChance) bendSign = -bendSign;
      const hairpinBoost = rng() < 0.28 + p * 0.28 ? 1.48 : 1;
      const targetX = bendSign * (0.52 + rng() * 0.48) * curveAmp * hairpinBoost;
      curX = Math.max(-135, Math.min(135, curX * 0.28 + targetX * 0.72));
      if (isOverbridge) {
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
      Number(curZ.toFixed(1))
    ]);
  }
  waypoints.push([0, 0, Number((curZ - 64).toFixed(1))]);
  const rampCount = Math.min(20, 5 + Math.floor(p * 15));
  const ramps = [];
  const maxRampOffset = Math.max(1.8, roadHalfWidth - 2.3);
  for (let i = 0; i < rampCount; i++) {
    const bandStart = 0.08 + i / rampCount * 0.84;
    const bandSpan = 0.74 / rampCount;
    const t = Number((bandStart + rng() * bandSpan * 0.55).toFixed(3));
    const lanePick = i % 3 - 1;
    const offset = Number(
      Math.max(
        -maxRampOffset,
        Math.min(maxRampOffset, lanePick * (0.65 + rng() * 0.35) * maxRampOffset)
      ).toFixed(2)
    );
    const launchSpeed = Number((10.5 + p * 2.8 + rng() * 0.6).toFixed(2));
    ramps.push({ t, offset, launchSpeed });
  }
  ramps.sort((a, b) => a.t - b.t);
  const hazards = [];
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
    let type;
    const roll = rng();
    if (roll < 0.42 + p * 0.14) {
      type = "barrier";
    } else if (roll < 0.62 + p * 0.14) {
      type = "mover";
    } else if (!isOverbridge && !isCity && roll < 0.82) {
      type = "mud";
    } else {
      type = "cone";
    }
    const offset = Number(((rng() * 2 - 1) * maxHazOffset).toFixed(2));
    if (type === "cone") {
      hazards.push({
        t,
        offset,
        type,
        halfWidth: 0.95,
        halfLength: 0.9,
        clearHeight: 0.65
      });
    } else if (type === "mud") {
      hazards.push({
        t,
        offset: Number((offset * 0.8).toFixed(2)),
        type,
        halfWidth: 1.75,
        halfLength: 2.9,
        clearHeight: 0.25
      });
    } else if (type === "barrier") {
      hazards.push({
        t,
        offset: Number((offset * 0.78).toFixed(2)),
        type,
        halfWidth: 1.55,
        halfLength: 0.55,
        clearHeight: 1.38
      });
    } else {
      const sweepRange = Number(Math.max(1.6, roadHalfWidth - 1.85).toFixed(2));
      const sweepSpeed = Number((1.7 + p * 2.2 + rng() * 0.5).toFixed(2));
      hazards.push({
        t,
        offset: 0,
        type: "mover",
        halfWidth: 0.95,
        halfLength: 0.95,
        clearHeight: 0.95,
        sweepRange,
        sweepSpeed,
        phase: Number((rng() * Math.PI * 2).toFixed(2))
      });
    }
  }
  hazards.sort((a, b) => a.t - b.t);
  const hasTraffic = biome.hasTraffic;
  const trafficCount = hasTraffic ? Math.min(28, (isOverbridge ? 11 : 8) + Math.floor(p * 16)) : 0;
  const seqList = WEATHER_SEQUENCES[biome.kind];
  const baseSeq = seqList[(levelId - 1) % seqList.length];
  const weatherStages = biome.isNightBiome ? ["night", "rain", "fog", "night"] : [...baseSeq];
  const cashBundles = [];
  const baseCashVal = 25 + Math.floor(levelId / 10) * 5;
  for (const r of ramps) {
    cashBundles.push(...makeRampArcCash(r, trackLength, baseCashVal + 15));
  }
  const lineCount = Math.min(12, 5 + Math.floor(p * 7));
  for (let i = 0; i < lineCount; i++) {
    const startT = 0.08 + i / lineCount * 0.76 + rng() * 0.04;
    const offset = Number(((rng() * 2 - 1) * (roadHalfWidth - 1.8)).toFixed(2));
    const stepT = 10.5 / trackLength;
    cashBundles.push(...makeCashLine(startT, 4, stepT, offset, 0.75, baseCashVal));
  }
  const featureTags = [];
  if (hasTraffic) featureTags.push(`${trafficCount} cars & trucks`);
  if (isMountain) featureTags.push("Zigzag");
  featureTags.push(`${hazards.length} hazards`);
  const subtitle = `${trackLength} m \xB7 ${(roadHalfWidth * 2).toFixed(0)} m wide \xB7 ${featureTags.join(" \xB7 ")}`;
  const config = {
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
    cashBundles
  };
  levelCache.set(levelId, config);
  return config;
}
var EXTRA_SHIRTS = ["#ff5e62", "#38bdf8", "#a3e635", "#f59e0b", "#c084fc", "#2dd4bf", "#fb7185", "#facc15", "#60a5fa", "#4ade80"];
var EXTRA_SHORTS = ["#1e293b", "#312e81", "#164e63", "#3f1d38", "#1f2937", "#27272a"];
var EXTRA_HELMETS = ["#ffffff", "#ffd43b", "#38f2e6", "#ff5252", "#242938", "#a3e635", "#f472b6"];
var EXTRA_FRAMES = ["#ef4444", "#06b6d4", "#8b5cf6", "#f97316", "#10b981", "#eab308", "#ec4899", "#3b82f6"];
var EXTRA_HAIR = ["#3b2416", "#241812", "#d97706", "#92400e", "#1e1b4b", "#7c2d12"];
var EXTRA_SKIN = ["#f2c2a2", "#e8ae8c", "#c98863", "#9d6644", "#7a4b32"];
var EXTRA_BOT_NAMES = [
  "TurboTide",
  "CoralCruiser",
  "PedalStorm",
  "WaveRider",
  "MangoSprint",
  "CocoDrift",
  "SunChaser",
  "ReefRacer",
  "BreezeBolt",
  "LagoonDash",
  "ApexSpin",
  "SandShark",
  "PalmPacer",
  "TropicFlash",
  "Slipstream",
  "CadenceKing",
  "AeroSpark",
  "DriftKing",
  "VelociTide",
  "GaleForce",
  "PebblePop",
  "SurfStreak",
  "CrankVibe",
  "NitroCoast"
];
function createProceduralRivalProfile(index, roadHalfWidth, customName, colorOverride) {
  if (!customName && index < RIVAL_PROFILES.length) {
    const base = RIVAL_PROFILES[index];
    const laneSpan2 = Math.max(2, roadHalfWidth - 1.5);
    const laneFrac = (index % 5 - 2) / 2;
    return {
      ...base,
      preferredLane: Number((laneFrac * laneSpan2 * 0.85).toFixed(2))
    };
  }
  const name = customName ?? (index < EXTRA_BOT_NAMES.length + RIVAL_PROFILES.length ? EXTRA_BOT_NAMES[index - RIVAL_PROFILES.length] : `BotRider_${index + 1}`);
  const laneSpan = Math.max(2, roadHalfWidth - 1.5);
  const laneSlot = index * 7 % 9 / 4 - 1;
  const speedTier = 18.4 + index * 13 % 10 * 0.38;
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
    skillJitter: Number((0.65 + index % 5 * 0.1).toFixed(2)),
    preferredLane: Number((laneSlot * laneSpan * 0.88).toFixed(2))
  };
}
function getOrdinal(place) {
  const mod100 = place % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${place}th`;
  const mod10 = place % 10;
  if (mod10 === 1) return `${place}st`;
  if (mod10 === 2) return `${place}nd`;
  if (mod10 === 3) return `${place}rd`;
  return `${place}th`;
}
function getPlaceReward(place, levelId) {
  const base = [900, 750, 625, 525, 450, 380, 320, 270, 230, 200][Math.min(9, Math.max(0, place - 1))];
  return Math.round(base * (1 + (levelId - 1) * 0.06));
}

// src/track.ts
import * as THREE3 from "three";

// src/lightBeam.ts
import * as THREE from "three";
function createLightBeamMaterial(colorHex = 16774084, initialIntensity = 0.28) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uIntensity: { value: initialIntensity }
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uIntensity;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        // ConeGeometry uv.y is 1.0 at apex (lamp) and 0.0 at far base
        float along = smoothstep(0.0, 0.92, vUv.y);
        float tipSoft = smoothstep(1.0, 0.88, vUv.y);
        float edge = pow(abs(dot(normalize(vNormalView), normalize(vViewDir))), 1.15);
        float alpha = along * along * tipSoft * edge * uIntensity;
        gl_FragColor = vec4(uColor * alpha, alpha);
      }
    `
  });
}
function createRoadLightPoolMaterial(colorHex = 16773818, initialIntensity = 0.22) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uIntensity: { value: initialIntensity }
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uIntensity;
      varying vec2 vUv;
      void main() {
        vec2 p = (vUv - vec2(0.5, 0.5)) * 2.0;
        float d = length(p);
        float radial = 1.0 - smoothstep(0.05, 1.0, d);
        float alpha = radial * radial * uIntensity;
        gl_FragColor = vec4(uColor * alpha, alpha);
      }
    `
  });
}

// src/billboards.ts
import * as THREE2 from "three";
var FONT_DISPLAY = '"Lilita One", Impact, "Arial Black", sans-serif';
var FONT_SUB = '"Varela Round", "Arial Black", sans-serif';
function drawSunburst(ctx, cx, cy, radius, rays, colA, colB) {
  const step = Math.PI * 2 / rays;
  for (let i = 0; i < rays; i++) {
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, radius, i * step, (i + 1) * step);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? colA : colB;
    ctx.fill();
  }
}
function drawHalftoneDots(ctx, w, h, spacing, radius, color, alpha = 0.25) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.globalAlpha = alpha;
  for (let y = spacing * 0.5; y < h; y += spacing) {
    const offset = Math.floor(y / spacing) % 2 === 0 ? 0 : spacing * 0.5;
    for (let x = offset; x < w + spacing; x += spacing) {
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}
function drawCheckeredStrip(ctx, x, y, w, h, cell, colA = "#111827", colB = "#ffffff") {
  const cols = Math.ceil(w / cell);
  const rows = Math.ceil(h / cell);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? colA : colB;
      ctx.fillRect(x + c * cell, y + r * cell, cell, cell);
    }
  }
  ctx.restore();
}
function drawStarburstBadge(ctx, cx, cy, outerR, innerR, points, fill, stroke, lineWidth = 6) {
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = i * Math.PI / points - Math.PI / 2;
    const px = cx + Math.cos(angle) * r;
    const py = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = lineWidth;
  ctx.strokeStyle = stroke;
  ctx.lineJoin = "round";
  ctx.stroke();
  ctx.restore();
}
function drawLightningBolt(ctx, x, y, scale, angle, fill, stroke = "#111827") {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  ctx.beginPath();
  ctx.moveTo(10, -56);
  ctx.lineTo(-26, 4);
  ctx.lineTo(-2, 4);
  ctx.lineTo(-18, 58);
  ctx.lineTo(30, -10);
  ctx.lineTo(4, -10);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = stroke;
  ctx.lineJoin = "round";
  ctx.stroke();
  ctx.restore();
}
function drawChunkyText(ctx, text, x, y, size, fill, stroke = "#0f172a", shadow = "#000000", tilt = 0, maxWidth = 436) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  ctx.font = `900 ${size}px ${FONT_DISPLAY}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.fillStyle = shadow;
  ctx.fillText(text, 7, 8, maxWidth);
  ctx.lineWidth = Math.max(8, size * 0.16);
  ctx.strokeStyle = stroke;
  ctx.strokeText(text, 0, 0, maxWidth);
  ctx.fillStyle = fill;
  ctx.fillText(text, 0, 0, maxWidth);
  ctx.restore();
}
function drawPillTag(ctx, text, cx, cy, bg, fg, border = "#0f172a", tilt = 0) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(tilt);
  ctx.font = `900 26px ${FONT_SUB}`;
  const metrics = ctx.measureText(text);
  const pw = metrics.width + 44;
  const ph = 42;
  const r = 14;
  ctx.beginPath();
  ctx.roundRect(-pw / 2, -ph / 2, pw, ph, r);
  ctx.fillStyle = "#0f172a";
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(-pw / 2 - 4, -ph / 2 - 4, pw, ph, r);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = border;
  ctx.stroke();
  ctx.fillStyle = fg;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, -4, -3);
  ctx.restore();
}
function drawComicBorder(ctx, w, h, color) {
  ctx.save();
  ctx.strokeStyle = "#0f172a";
  ctx.lineWidth = 18;
  ctx.strokeRect(9, 9, w - 18, h - 18);
  ctx.strokeStyle = color;
  ctx.lineWidth = 7;
  ctx.strokeRect(14, 14, w - 28, h - 28);
  ctx.restore();
}
var POSTER_SPECS = [
  {
    id: "turbo",
    frameColor: 16723603,
    accentColor: 16770560,
    topper: "bolt",
    draw: (ctx, w, h) => {
      drawSunburst(ctx, w * 0.5, h * 0.52, w * 0.72, 20, "#ff1f7a", "#ff8c00");
      drawHalftoneDots(ctx, w, h, 24, 5, "#ffffff", 0.22);
      drawStarburstBadge(ctx, w * 0.5, h * 0.46, 178, 128, 14, "#ffe600", "#0f172a", 8);
      drawLightningBolt(ctx, 84, 108, 1.05, -0.35, "#00f5ff");
      drawLightningBolt(ctx, w - 84, 114, 1.05, 0.35, "#00f5ff");
      drawCheckeredStrip(ctx, 18, h - 42, w - 36, 24, 16);
      drawChunkyText(ctx, "TURBO!", w * 0.5, h * 0.44, 108, "#ffffff", "#0f172a", "#ff1f7a", -0.06);
      drawPillTag(ctx, "MAX PEDAL POWER!", w * 0.5, h * 0.77, "#00f5ff", "#0f172a", "#0f172a", 0.03);
      drawComicBorder(ctx, w, h, "#ffe600");
    }
  },
  {
    id: "tuki-tuki",
    frameColor: 58879,
    accentColor: 16731025,
    topper: "star",
    draw: (ctx, w, h) => {
      ctx.fillStyle = "#06b6d4";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#a3e635";
      for (let i = -h; i < w + h; i += 52) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + 24, 0);
        ctx.lineTo(i - 80, h);
        ctx.lineTo(i - 104, h);
        ctx.closePath();
        ctx.fill();
      }
      ctx.save();
      ctx.translate(106, 178);
      ctx.rotate(-0.14);
      ctx.fillStyle = "#16a34a";
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 5;
      for (const a of [-0.55, -0.2, 0.2, 0.55]) {
        ctx.save();
        ctx.rotate(a);
        ctx.beginPath();
        ctx.ellipse(0, -68, 12, 34, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.beginPath();
      ctx.ellipse(0, 0, 52, 62, 0, 0, Math.PI * 2);
      ctx.fillStyle = "#facc15";
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#ff1f7a";
      ctx.fillRect(-44, -22, 38, 24);
      ctx.fillRect(6, -22, 38, 24);
      ctx.strokeRect(-44, -22, 38, 24);
      ctx.strokeRect(6, -22, 38, 24);
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(-6, -15, 12, 7);
      ctx.beginPath();
      ctx.arc(0, 12, 24, 0.1, Math.PI - 0.1);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      drawChunkyText(ctx, "TUKI TUKI", w * 0.63, 108, 70, "#ff2e93", "#0f172a", "#ffffff", -0.05, 310);
      drawChunkyText(ctx, "RUSH!!", w * 0.63, 186, 84, "#ffe600", "#0f172a", "#ff2e93", 0.04, 310);
      drawPillTag(ctx, "FULL SEND ISLAND!", w * 0.6, 260, "#ff2e93", "#ffffff", "#0f172a", -0.02);
      drawComicBorder(ctx, w, h, "#ff2e93");
    }
  },
  {
    id: "no-brakes",
    frameColor: 10741301,
    accentColor: 16726832,
    topper: "flag",
    draw: (ctx, w, h) => {
      ctx.fillStyle = "#111827";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#a3e635";
      for (let x = -40; x < w + 40; x += 48) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + 24, 0);
        ctx.lineTo(x + 4, 42);
        ctx.lineTo(x - 20, 42);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(x, h - 42);
        ctx.lineTo(x + 24, h - 42);
        ctx.lineTo(x + 4, h);
        ctx.lineTo(x - 20, h);
        ctx.closePath();
        ctx.fill();
      }
      ctx.save();
      ctx.translate(w - 92, h * 0.52);
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = i % 2 === 0 ? "#ff3b30" : "#facc15";
        ctx.beginPath();
        ctx.moveTo(-18, -32 + i * 13);
        ctx.lineTo(-92 - i % 2 * 26, -24 + i * 13);
        ctx.lineTo(-18, -14 + i * 13);
        ctx.closePath();
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(0, 0, 48, 0, Math.PI * 2);
      ctx.strokeStyle = "#a3e635";
      ctx.lineWidth = 14;
      ctx.stroke();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 3;
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * 42, Math.sin(a) * 42);
        ctx.stroke();
      }
      ctx.restore();
      drawChunkyText(ctx, "NO BRAKES!", w * 0.42, 128, 72, "#ff3b30", "#ffffff", "#a3e635", -0.05, 340);
      drawPillTag(ctx, "PEDAL OR FLY!", w * 0.42, 224, "#a3e635", "#0f172a", "#ffffff", 0.03);
      drawComicBorder(ctx, w, h, "#a3e635");
    }
  },
  {
    id: "go-wild",
    frameColor: 11032055,
    accentColor: 2282478,
    topper: "bolt",
    draw: (ctx, w, h) => {
      const ringCols = ["#7c3aed", "#ff2e93", "#ff8c00", "#ffe600", "#22d3ee"];
      for (let r = 340; r > 0; r -= 34) {
        ctx.beginPath();
        ctx.arc(w * 0.5, h * 0.5, r, 0, Math.PI * 2);
        ctx.fillStyle = ringCols[Math.floor(r / 34) % ringCols.length];
        ctx.fill();
      }
      drawLightningBolt(ctx, 88, 165, 1.35, -0.18, "#ffe600", "#0f172a");
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(76, 146, 14, 0, Math.PI * 2);
      ctx.arc(102, 142, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#0f172a";
      ctx.beginPath();
      ctx.arc(80, 148, 6, 0, Math.PI * 2);
      ctx.arc(106, 140, 6, 0, Math.PI * 2);
      ctx.fill();
      drawChunkyText(ctx, "GO WILD!", w * 0.59, 128, 88, "#ffffff", "#0f172a", "#22d3ee", 0.04, 330);
      drawPillTag(ctx, "100% PURE CHAOS", w * 0.58, 228, "#ffe600", "#0f172a", "#0f172a", -0.04);
      drawComicBorder(ctx, w, h, "#22d3ee");
    }
  },
  {
    id: "hyper-spoke",
    frameColor: 3718648,
    accentColor: 16007006,
    topper: "flag",
    draw: (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, "#1e1b4b");
      grad.addColorStop(0.55, "#701a75");
      grad.addColorStop(1, "#0f172a");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#22d3ee";
      ctx.lineWidth = 3;
      for (let y = h * 0.56; y <= h; y += 22) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      for (let x = -180; x <= w + 180; x += 64) {
        ctx.beginPath();
        ctx.moveTo(w * 0.5 + (x - w * 0.5) * 0.25, h * 0.56);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.45, 92, 0, Math.PI * 2);
      const sunG = ctx.createLinearGradient(0, h * 0.15, 0, h * 0.65);
      sunG.addColorStop(0, "#fde047");
      sunG.addColorStop(1, "#f43f5e");
      ctx.fillStyle = sunG;
      ctx.fill();
      drawCheckeredStrip(ctx, 18, 18, w - 36, 22, 16, "#0f172a", "#22d3ee");
      drawChunkyText(ctx, "HYPER SPOKE", w * 0.5, 132, 68, "#22d3ee", "#0f172a", "#f43f5e", -0.03, 424);
      drawPillTag(ctx, "MEGA AIR ZONE!", w * 0.5, 240, "#f43f5e", "#ffffff", "#fde047", 0.02);
      drawComicBorder(ctx, w, h, "#f43f5e");
    }
  },
  {
    id: "zap-zoom",
    frameColor: 16436245,
    accentColor: 15680580,
    topper: "bolt",
    draw: (ctx, w, h) => {
      ctx.fillStyle = "#fde047";
      ctx.fillRect(0, 0, w, h);
      drawHalftoneDots(ctx, w, h, 20, 6, "#ef4444", 0.36);
      drawStarburstBadge(ctx, w * 0.5, h * 0.5, 210, 145, 16, "#ffffff", "#0f172a", 9);
      drawStarburstBadge(ctx, w * 0.5, h * 0.5, 182, 126, 16, "#ef4444", "#0f172a", 6);
      drawLightningBolt(ctx, 64, 86, 0.85, -0.4, "#38bdf8");
      drawLightningBolt(ctx, w - 64, h - 82, 0.85, 0.45, "#a3e635");
      drawChunkyText(ctx, "ZAP! ZOOM!", w * 0.5, 138, 78, "#fde047", "#0f172a", "#0f172a", -0.07, 420);
      drawPillTag(ctx, "ZERO CHILL RACING", w * 0.5, 232, "#38bdf8", "#0f172a", "#0f172a", 0.04);
      drawComicBorder(ctx, w, h, "#ef4444");
    }
  },
  {
    id: "crank-it-up",
    frameColor: 16739125,
    accentColor: 62932,
    topper: "star",
    draw: (ctx, w, h) => {
      ctx.fillStyle = "#1d4ed8";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#ff6b35";
      for (let x = -40; x < w + 60; x += 80) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + 42, 0);
        ctx.lineTo(x + 82, h * 0.5);
        ctx.lineTo(x + 42, h);
        ctx.lineTo(x, h);
        ctx.lineTo(x + 40, h * 0.5);
        ctx.closePath();
        ctx.fill();
      }
      ctx.save();
      ctx.translate(92, 170);
      ctx.rotate(-0.2);
      ctx.fillStyle = "#fde047";
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(-36, -16);
      ctx.lineTo(38, -46);
      ctx.lineTo(38, 46);
      ctx.lineTo(-36, 16);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#ff2e93";
      ctx.fillRect(-44, -14, 18, 28);
      ctx.strokeRect(-44, -14, 18, 28);
      ctx.restore();
      drawChunkyText(ctx, "CRANK IT", w * 0.61, 108, 72, "#ffffff", "#0f172a", "#00f5d4", -0.04, 320);
      drawChunkyText(ctx, "UP!!", w * 0.62, 182, 84, "#fde047", "#0f172a", "#ff2e93", 0.05, 320);
      drawPillTag(ctx, "NON-STOP RUSH!", w * 0.58, 256, "#00f5d4", "#0f172a", "#0f172a", -0.02);
      drawComicBorder(ctx, w, h, "#00f5d4");
    }
  },
  {
    id: "mango-nitro",
    frameColor: 16752412,
    accentColor: 3065014,
    topper: "crown",
    draw: (ctx, w, h) => {
      drawSunburst(ctx, w * 0.28, h * 0.5, w * 0.78, 16, "#ff9f1c", "#ffbf69");
      const bubbleCols = ["#ffffff", "#2ec4b6", "#ff2e93", "#a3e635"];
      for (let i = 0; i < 18; i++) {
        ctx.beginPath();
        ctx.arc(40 + i * 89 % (w - 80), 36 + i * 57 % (h - 72), 10 + i % 4 * 7, 0, Math.PI * 2);
        ctx.fillStyle = bubbleCols[i % bubbleCols.length];
        ctx.globalAlpha = 0.55;
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.save();
      ctx.translate(104, 164);
      ctx.rotate(-0.14);
      ctx.fillStyle = "#00f5d4";
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.roundRect(-38, -68, 76, 136, 16);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#ff2e93";
      ctx.fillRect(-35, -20, 70, 44);
      drawLightningBolt(ctx, 0, 2, 0.55, 0.1, "#fde047");
      ctx.restore();
      drawChunkyText(ctx, "MANGO", w * 0.62, 102, 74, "#ff2e93", "#ffffff", "#0f172a", -0.04, 310);
      drawChunkyText(ctx, "NITRO!", w * 0.62, 178, 80, "#00f5d4", "#0f172a", "#ff2e93", 0.04, 310);
      drawPillTag(ctx, "100% FIZZY FUEL!", w * 0.6, 254, "#0f172a", "#fde047", "#ffffff", -0.02);
      drawComicBorder(ctx, w, h, "#2ec4b6");
    }
  },
  {
    id: "airtime-king",
    frameColor: 448160,
    accentColor: 16765286,
    topper: "crown",
    draw: (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "#0ea5e9");
      g.addColorStop(1, "#6366f1");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      const rCols = ["#ff2e93", "#ff8c00", "#fde047", "#4ade80", "#22d3ee"];
      rCols.forEach((c, idx) => {
        ctx.beginPath();
        ctx.arc(w * 0.5, h + 30, 260 - idx * 18, Math.PI, 0);
        ctx.strokeStyle = c;
        ctx.lineWidth = 18;
        ctx.stroke();
      });
      drawCheckeredStrip(ctx, 18, h - 42, w - 36, 24, 16);
      drawChunkyText(ctx, "AIRTIME", w * 0.5, 98, 82, "#fde047", "#0f172a", "#ff2e93", -0.05);
      drawChunkyText(ctx, "KING!", w * 0.5, 176, 86, "#ffffff", "#0f172a", "#06d6a0", 0.04);
      drawPillTag(ctx, "SEND IT HIGH!", w * 0.5, 244, "#ff2e93", "#ffffff", "#0f172a", -0.02);
      drawComicBorder(ctx, w, h, "#fde047");
    }
  },
  {
    id: "mega-drift",
    frameColor: 15235577,
    accentColor: 16707722,
    topper: "star",
    draw: (ctx, w, h) => {
      ctx.fillStyle = "#4c1d95";
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#facc15";
      ctx.lineWidth = 14;
      for (let y = 26; y < h; y += 54) {
        ctx.beginPath();
        for (let x = -20; x <= w + 40; x += 48) {
          const yy = y + (x / 48 % 2 === 0 ? -14 : 14);
          if (x === -20) ctx.moveTo(x, yy);
          else ctx.lineTo(x, yy);
        }
        ctx.stroke();
      }
      drawStarburstBadge(ctx, w * 0.5, h * 0.46, 172, 134, 12, "#ec4899", "#0f172a", 8);
      drawChunkyText(ctx, "MEGA", w * 0.5, 108, 78, "#fef08a", "#0f172a", "#0f172a", -0.05);
      drawChunkyText(ctx, "DRIFT!", w * 0.5, 180, 84, "#ffffff", "#0f172a", "#22d3ee", 0.05);
      drawPillTag(ctx, "HOLD ON TIGHT!", w * 0.5, 252, "#22d3ee", "#0f172a", "#0f172a", -0.03);
      drawComicBorder(ctx, w, h, "#e879f9");
    }
  },
  {
    id: "developed-by-rupesh-raj",
    frameColor: 62975,
    accentColor: 16770560,
    topper: "crown",
    draw: (ctx, w, h) => {
      drawSunburst(ctx, w * 0.5, h * 0.52, w * 0.78, 22, "#3b0764", "#be185d");
      drawHalftoneDots(ctx, w, h, 22, 4.5, "#00f5ff", 0.22);
      drawStarburstBadge(ctx, w * 0.5, h * 0.54, 212, 158, 16, "#0f172a", "#00f5ff", 7);
      drawLightningBolt(ctx, 56, 158, 0.85, -0.25, "#ffe600");
      drawLightningBolt(ctx, w - 56, 158, 0.85, 0.25, "#a3e635");
      drawCheckeredStrip(ctx, 18, h - 40, w - 36, 22, 16, "#0f172a", "#ffe600");
      drawPillTag(ctx, "DEVELOPED BY", w * 0.5, 62, "#ff2e93", "#ffffff", "#0f172a", -0.025);
      drawChunkyText(ctx, "RUPESH", w * 0.5, 144, 84, "#ffe600", "#0f172a", "#ff2e93", -0.03, 410);
      drawChunkyText(ctx, "RAJ", w * 0.5, 224, 88, "#00f5ff", "#0f172a", "#ff2e93", 0.025, 410);
      drawComicBorder(ctx, w, h, "#00f5ff");
    }
  }
];
var BIOME_POSTER_ORDER = {
  forest: [10, 0, 3, 2, 10, 7, 5, 1, 10, 8, 6, 9, 4],
  city: [10, 4, 0, 5, 10, 6, 9, 2, 10, 3, 8, 1, 7],
  overbridge: [10, 8, 4, 0, 10, 2, 9, 5, 10, 6, 3, 7, 1],
  mountain: [10, 2, 9, 3, 10, 0, 8, 5, 10, 6, 4, 7, 1],
  coastal: [10, 1, 7, 0, 10, 3, 8, 5, 10, 6, 9, 2, 4]
};
function createBillboardPosterSet(biomeKind) {
  const order = BIOME_POSTER_ORDER[biomeKind] ?? BIOME_POSTER_ORDER.forest;
  const assets = [];
  const textureCache = /* @__PURE__ */ new Map();
  for (const idx of order) {
    const spec = POSTER_SPECS[idx % POSTER_SPECS.length];
    let tex = textureCache.get(spec.id);
    if (!tex) {
      const canvas = document.createElement("canvas");
      canvas.width = 512;
      canvas.height = 320;
      const ctx = canvas.getContext("2d");
      spec.draw(ctx, canvas.width, canvas.height);
      tex = new THREE2.CanvasTexture(canvas);
      tex.colorSpace = THREE2.SRGBColorSpace;
      tex.anisotropy = 4;
      tex.needsUpdate = true;
      textureCache.set(spec.id, tex);
    }
    assets.push({
      id: spec.id,
      texture: tex,
      frameColor: spec.frameColor,
      accentColor: spec.accentColor,
      topper: spec.topper
    });
  }
  return assets;
}

// src/track.ts
var BUNTING_COLORS = [16730990, 16766011, 2085319, 16775399, 16743209];
var TENT_ACCENTS = [16436245, 16735810, 2085319, 16730990];
var CAR_COLORS = [15680580, 2450411, 16436245, 16317180, 1096065, 16347926, 9133302, 440020];
var TRUCK_CAB_COLORS = [1920728, 14427686, 15357964, 366185, 8141549, 165063];
var TRUCK_STRIPE_COLORS = [16436245, 15680580, 3718648, 2278750, 16347926, 1357990];
var BUILDING_COLORS = [6583435, 4674921, 8162467, 5991298, 9272180, 5399930, 7041664];
var RaceTrack = class {
  constructor(level, props) {
    __publicField(this, "level");
    __publicField(this, "curve");
    __publicField(this, "totalLength");
    __publicField(this, "finishS");
    __publicField(this, "roadHalfWidth");
    __publicField(this, "group");
    __publicField(this, "ramps", []);
    __publicField(this, "hazards", []);
    __publicField(this, "cars", []);
    __publicField(this, "cashItems", []);
    __publicField(this, "waterUniforms");
    __publicField(this, "sampleCount");
    __publicField(this, "samples", []);
    __publicField(this, "trackMinX", 0);
    __publicField(this, "trackMaxX", 0);
    __publicField(this, "trackMinZ", 0);
    __publicField(this, "trackMaxZ", 0);
    __publicField(this, "upVec", new THREE3.Vector3(0, 1, 0));
    __publicField(this, "tmpSample", {
      position: new THREE3.Vector3(),
      tangent: new THREE3.Vector3(),
      right: new THREE3.Vector3(),
      up: new THREE3.Vector3()
    });
    __publicField(this, "tmpTurnSampleA", {
      position: new THREE3.Vector3(),
      tangent: new THREE3.Vector3(),
      right: new THREE3.Vector3(),
      up: new THREE3.Vector3()
    });
    __publicField(this, "tmpTurnSampleB", {
      position: new THREE3.Vector3(),
      tangent: new THREE3.Vector3(),
      right: new THREE3.Vector3(),
      up: new THREE3.Vector3()
    });
    __publicField(this, "carBeamMat", null);
    __publicField(this, "carPoolMat", null);
    __publicField(this, "archSList", []);
    __publicField(this, "placedBillboards", []);
    // Track only geometries/materials/textures created by RaceTrack so shared GLB templates stay intact
    __publicField(this, "ownedGeometries", []);
    __publicField(this, "ownedMaterials", []);
    __publicField(this, "ownedTextures", []);
    this.level = level;
    this.roadHalfWidth = level.roadHalfWidth;
    this.group = new THREE3.Group();
    this.group.name = `Track_Level_${level.id}`;
    const pts = level.waypoints.map(([x, y, z]) => new THREE3.Vector3(x, y, z));
    this.curve = new THREE3.CatmullRomCurve3(pts, false, "catmullrom", 0.45);
    this.totalLength = this.curve.getLength();
    this.finishS = this.totalLength - 42;
    this.sampleCount = Math.min(1350, Math.max(520, Math.round(this.totalLength * 0.42)));
    this.waterUniforms = {
      uTime: { value: 0 },
      uFogColor: { value: new THREE3.Color(this.level.fogColor) }
    };
    this.precomputeSamples();
    this.buildRoadAndTerrain();
    if (level.biomeKind === "coastal" || level.biomeKind === "overbridge") {
      this.buildWaterExpanse();
    }
    this.buildDistantLandmarks(props);
    this.buildStartAndFinishArches();
    this.buildRoadsideBillboards();
    this.buildEdgeBarriersAndLights(props);
    this.buildSceneryProps(props);
    this.buildRamps(props.ramp);
    this.buildHazards();
    if (level.hasTraffic && level.trafficCount > 0) {
      this.buildTrafficCars(props.car, props.truck);
    }
    this.buildCashBundles(props.cash);
  }
  trackGeo(g) {
    this.ownedGeometries.push(g);
    return g;
  }
  trackMat(m) {
    this.ownedMaterials.push(m);
    return m;
  }
  trackTex(t) {
    this.ownedTextures.push(t);
    return t;
  }
  precomputeSamples() {
    this.trackMinX = Infinity;
    this.trackMaxX = -Infinity;
    this.trackMinZ = Infinity;
    this.trackMaxZ = -Infinity;
    for (let i = 0; i <= this.sampleCount; i++) {
      const u = i / this.sampleCount;
      const position = this.curve.getPointAt(u);
      const tangent = this.curve.getTangentAt(u).normalize();
      const right = new THREE3.Vector3().crossVectors(tangent, this.upVec).normalize();
      const up = new THREE3.Vector3().crossVectors(right, tangent).normalize();
      this.samples.push({ position, tangent, right, up });
      if (position.x < this.trackMinX) this.trackMinX = position.x;
      if (position.x > this.trackMaxX) this.trackMaxX = position.x;
      if (position.z < this.trackMinZ) this.trackMinZ = position.z;
      if (position.z > this.trackMaxZ) this.trackMaxZ = position.z;
    }
  }
  /** Minimum horizontal XZ distance from (x, z) to any sample along the entire road centerline. */
  minTrackDistanceXZ(x, z) {
    let minDistSq = Infinity;
    let nearestY = 0;
    let nearestIdx = 0;
    const arr = this.samples;
    for (let i = 0; i < arr.length; i++) {
      const p = arr[i].position;
      const dx = x - p.x;
      const dz = z - p.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < minDistSq) {
        minDistSq = dSq;
        nearestY = p.y;
        nearestIdx = i;
      }
    }
    return { dist: Math.sqrt(minDistSq), nearestY, nearestIdx };
  }
  /** True when a circular footprint of radius `objectRadius` centered at (x, z) stays outside the road corridor everywhere. */
  isClearOfTrack(x, z, objectRadius, extraMargin = 3) {
    const { dist } = this.minTrackDistanceXZ(x, z);
    return dist >= this.roadHalfWidth + objectRadius + extraMargin;
  }
  /** True when a prop footprint centered at (x, z) does not overlap any placed billboard in XZ. */
  isClearOfBillboardXZ(x, z, propRadius, extraMargin = 1.6) {
    for (let i = 0; i < this.placedBillboards.length; i++) {
      const b = this.placedBillboards[i];
      const dx = x - b.x;
      const dz = z - b.z;
      const minDist = b.halfSpan + propRadius + extraMargin;
      if (dx * dx + dz * dz < minDist * minDist) {
        return false;
      }
    }
    return true;
  }
  /**
   * True when a roadside prop at (s, side, x, z) neither overlaps a billboard
   * nor stands inside the approaching rider's sightline corridor in front of it.
   */
  isClearOfBillboards(s, side, x, z, propRadius, propLatDist, sightlineAhead = 26, sightlineBehind = 9) {
    if (!this.isClearOfBillboardXZ(x, z, propRadius, 1.6)) {
      return false;
    }
    for (let i = 0; i < this.placedBillboards.length; i++) {
      const b = this.placedBillboards[i];
      if (side === b.side) {
        const ds = b.s - s;
        if (ds >= -sightlineBehind && ds <= sightlineAhead) {
          if (propLatDist - propRadius < b.outerDist + 1.4) {
            return false;
          }
        }
      }
    }
    return true;
  }
  /**
   * Computes a safe lateral distance for a City building so it never clips a billboard
   * or blocks the approaching sightline to a billboard on the same side of the road.
   */
  getBillboardSafeBuildingDist(s, side, bldgHalfLat, bldgHalfLong, baseDist) {
    let dist = baseDist;
    for (let i = 0; i < this.placedBillboards.length; i++) {
      const b = this.placedBillboards[i];
      if (b.side !== side) continue;
      const ds = b.s - s;
      if (ds >= -(10 + bldgHalfLong) && ds <= 26 + bldgHalfLong) {
        const requiredDist = b.outerDist + bldgHalfLat + 3;
        if (requiredDist > dist) {
          dist = requiredDist;
        }
      }
    }
    return dist;
  }
  /**
   * Computes a terrain cross-section vertex offset from `smp` that never folds across tight curves
   * or intrudes onto any other switchback leg of the track.
   */
  computeSafeTerrainPoint(s, smp, side, desiredDist, desiredDy, belowRoadOnly = false) {
    const roadW = this.roadHalfWidth;
    const minDist = roadW + 1.05;
    let safeDist = Math.max(minDist, desiredDist);
    const probeDs = 7;
    const pPrev = this.sampleAtS(Math.max(0, s - probeDs)).position;
    const pNext = this.sampleAtS(Math.min(this.totalLength, s + probeDs)).position;
    const midX = (pPrev.x + pNext.x) * 0.5 - smp.position.x;
    const midZ = (pPrev.z + pNext.z) * 0.5 - smp.position.z;
    const inward = (midX * smp.right.x + midZ * smp.right.z) * side;
    if (inward > 0.02) {
      const dx = (pNext.x - pPrev.x) * 0.5;
      const dz = (pNext.z - pPrev.z) * 0.5;
      const halfChordSq = dx * dx + dz * dz;
      const radius = (halfChordSq + inward * inward) / (2 * inward);
      const maxNonFold = Math.max(minDist, radius * 0.66);
      if (safeDist > maxNonFold) {
        safeDist = maxNonFold;
      }
    }
    const corridorClear = roadW + 1.85;
    let vx = smp.position.x + smp.right.x * (side * safeDist);
    let vz = smp.position.z + smp.right.z * (side * safeDist);
    let check = this.minTrackDistanceXZ(vx, vz);
    if (check.dist < corridorClear && safeDist > minDist) {
      let lo = minDist;
      let hi = safeDist;
      for (let iter = 0; iter < 6; iter++) {
        const mid = (lo + hi) * 0.5;
        const tx = smp.position.x + smp.right.x * (side * mid);
        const tz = smp.position.z + smp.right.z * (side * mid);
        const c = this.minTrackDistanceXZ(tx, tz);
        if (c.dist >= corridorClear) {
          lo = mid;
        } else {
          hi = mid;
        }
      }
      safeDist = lo;
      vx = smp.position.x + smp.right.x * (side * safeDist);
      vz = smp.position.z + smp.right.z * (side * safeDist);
      check = this.minTrackDistanceXZ(vx, vz);
    }
    const fullSpan = Math.max(0.5, desiredDist - roadW);
    const actualSpan = Math.max(0, safeDist - roadW);
    const heightScale = Math.min(1, actualSpan / fullSpan);
    let vy = smp.position.y + desiredDy * (belowRoadOnly ? 1 : heightScale);
    if (belowRoadOnly) {
      vy = Math.min(vy, check.nearestY - 2.5);
    } else if (check.dist < corridorClear) {
      vy = Math.min(vy, check.nearestY - 1.5);
    }
    return new THREE3.Vector3(vx, vy, vz);
  }
  sampleAtS(s, out) {
    const clamped = Math.max(0, Math.min(this.totalLength, s));
    const f = clamped / this.totalLength * this.sampleCount;
    const i0 = Math.min(this.sampleCount - 1, Math.floor(f));
    const i1 = i0 + 1;
    const alpha = f - i0;
    const a = this.samples[i0];
    const b = this.samples[i1];
    const res = out ?? {
      position: new THREE3.Vector3(),
      tangent: new THREE3.Vector3(),
      right: new THREE3.Vector3(),
      up: new THREE3.Vector3()
    };
    res.position.lerpVectors(a.position, b.position, alpha);
    res.tangent.lerpVectors(a.tangent, b.tangent, alpha).normalize();
    res.right.lerpVectors(a.right, b.right, alpha).normalize();
    res.up.lerpVectors(a.up, b.up, alpha).normalize();
    return res;
  }
  getWorldPosition(s, lateral, yOffset = 0, out = new THREE3.Vector3()) {
    const smp = this.sampleAtS(s, this.tmpSample);
    out.copy(smp.position).addScaledVector(smp.right, lateral);
    out.y += yOffset;
    return out;
  }
  /**
   * Returns the signed horizontal (XZ) turn angle in radians of the track tangent from s0 to s1.
   * Positive = road curves to the right; Negative = road curves to the left.
   */
  getHorizontalTurnAngle(s0, s1) {
    if (Math.abs(s1 - s0) < 1e-6) return 0;
    const a = this.sampleAtS(s0, this.tmpTurnSampleA);
    const b = this.sampleAtS(s1, this.tmpTurnSampleB);
    const t0Len = Math.hypot(a.tangent.x, a.tangent.z);
    const t1Len = Math.hypot(b.tangent.x, b.tangent.z);
    if (t0Len < 1e-5 || t1Len < 1e-5) return 0;
    const u0x = a.tangent.x / t0Len;
    const u0z = a.tangent.z / t0Len;
    const u1x = b.tangent.x / t1Len;
    const u1z = b.tangent.z / t1Len;
    const r0x = -u0z;
    const r0z = u0x;
    const dotForward = u1x * u0x + u1z * u0z;
    const dotRight = u1x * r0x + u1z * r0z;
    return Math.atan2(dotRight, dotForward);
  }
  getRampInfoAt(s, lateral) {
    for (const r of this.ramps) {
      const ds = s - r.s;
      if (Math.abs(ds) <= r.length * 0.5 && Math.abs(lateral - r.offset) <= r.halfWidth) {
        const frac = (ds + r.length * 0.5) / r.length;
        const height = frac * r.height;
        const slopePitch = Math.atan2(r.height, r.length);
        return { onRamp: true, height, slopePitch, ramp: r };
      }
    }
    return { onRamp: false, height: 0, slopePitch: 0, ramp: null };
  }
  /**
   * Checks if moving from prevS -> nextS at `lateral` & `airHeight` is blocked by a solid road barrier.
   * Returns the barrier and exact stopS coordinate strictly behind the barrier so the bike can never pass through it.
   */
  getSolidBarrierBlock(prevS, nextS, lateral, airHeight) {
    for (const h of this.hazards) {
      if (h.def.type !== "barrier") continue;
      if (airHeight >= h.clearHeight) continue;
      if (Math.abs(lateral - h.currentOffset) >= h.halfWidth + 0.44) continue;
      const stopS = h.s - (h.halfLength + 0.85);
      const backS = h.s + h.halfLength + 0.55;
      if (prevS <= stopS + 0.45 && nextS >= stopS) {
        return { barrier: h, stopS };
      }
      if (nextS > stopS && nextS < backS && prevS < h.s + 0.25) {
        return { barrier: h, stopS };
      }
    }
    return null;
  }
  /** Prevents steering laterally into the side of a barrier while beside it. */
  resolveBarrierSideClamp(s, prevLat, nextLat, airHeight) {
    let lat = nextLat;
    for (const h of this.hazards) {
      if (h.def.type !== "barrier") continue;
      if (airHeight >= h.clearHeight) continue;
      const stopS = h.s - (h.halfLength + 0.78);
      const backS = h.s + h.halfLength + 0.55;
      if (s > stopS && s < backS) {
        const pad = h.halfWidth + 0.44;
        if (Math.abs(lat - h.currentOffset) < pad) {
          lat = prevLat >= h.currentOffset ? h.currentOffset + pad : h.currentOffset - pad;
        }
      }
    }
    return lat;
  }
  /** Returns the first non-barrier hazard overlapping the rider's current spline position & height. */
  getHazardAt(s, lateral, airHeight) {
    for (const h of this.hazards) {
      if (h.def.type === "barrier") continue;
      if (Math.abs(s - h.s) <= h.halfLength + 0.55) {
        if (Math.abs(lateral - h.currentOffset) <= h.halfWidth + 0.42) {
          if (airHeight < h.clearHeight) {
            return h;
          }
        }
      }
    }
    return null;
  }
  /** Finds the nearest upcoming hazard ahead within lookAhead metres for rival AI dodging. */
  getUpcomingHazard(s, lookAhead = 22) {
    for (const h of this.hazards) {
      const ds = h.s - s;
      if (ds > -0.5 && ds <= lookAhead) {
        return h;
      }
    }
    return null;
  }
  /** Checks if a cyclist overlaps any moving traffic car on the track. */
  getCarAt(s, lateral, airHeight) {
    for (const c of this.cars) {
      if (airHeight >= c.clearHeight) continue;
      if (Math.abs(s - c.s) <= c.halfLength + 0.65) {
        if (Math.abs(lateral - c.laneOffset) <= c.halfWidth + 0.42) {
          return c;
        }
      }
    }
    return null;
  }
  /** Finds the nearest upcoming traffic car ahead within lookAhead metres for AI dodging. */
  getUpcomingCar(s, lookAhead = 28) {
    let best = null;
    let bestDs = lookAhead + 1;
    for (const c of this.cars) {
      const ds = c.s - s;
      if (ds > -1 && ds <= lookAhead && ds < bestDs) {
        best = c;
        bestDs = ds;
      }
    }
    return best;
  }
  setLightBeamIntensity(factor) {
    const f = Math.max(0.25, Math.min(1.6, factor));
    if (this.carBeamMat) {
      this.carBeamMat.uniforms.uIntensity.value = 0.24 * f;
    }
    if (this.carPoolMat) {
      this.carPoolMat.uniforms.uIntensity.value = 0.28 * f;
    }
  }
  buildRoadAndTerrain() {
    const kind = this.level.biomeKind;
    const segs = Math.min(380, Math.max(240, Math.round(this.totalLength * 0.3)));
    const roadW = this.roadHalfWidth;
    const roadPositions = [];
    const roadColors = [];
    const baseRoadColor = new THREE3.Color(this.level.roadColor);
    const altRoadColor = baseRoadColor.clone().multiplyScalar(0.94);
    const markPositions = [];
    const markColors = [];
    const whiteMark = new THREE3.Color(16317180);
    const yellowMark = new THREE3.Color(16436245);
    const terrainPositions = [];
    const terrainColors = [];
    const grassCol = new THREE3.Color(this.level.grassColor);
    const grassDark = grassCol.clone().multiplyScalar(0.82);
    const sandCol = new THREE3.Color(this.level.sandColor);
    const deckConcrete = new THREE3.Color(6583435);
    const deckUnder = new THREE3.Color(3359061);
    const cliffDark = new THREE3.Color(4145997);
    const cliffLight = new THREE3.Color(5988462);
    const tmpA = this.sampleAtS(0);
    const tmpB = this.sampleAtS(0);
    const pushTri = (arr, colArr, v0, v1, v2, c) => {
      arr.push(v0.x, v0.y, v0.z, v1.x, v1.y, v1.z, v2.x, v2.y, v2.z);
      colArr.push(c.r, c.g, c.b, c.r, c.g, c.b, c.r, c.g, c.b);
    };
    const pushQuad = (arr, colArr, p00, p10, p11, p01, c1, c2) => {
      pushTri(arr, colArr, p00, p10, p11, c1);
      pushTri(arr, colArr, p00, p11, p01, c2);
    };
    for (let i = 0; i < segs; i++) {
      const s0 = i / segs * this.totalLength;
      const s1 = (i + 1) / segs * this.totalLength;
      this.sampleAtS(s0, tmpA);
      this.sampleAtS(s1, tmpB);
      const jitterA = Math.sin(i * 1.7) * 0.25;
      const jitterB = Math.sin((i + 1) * 1.7) * 0.25;
      const rL0 = tmpA.position.clone().addScaledVector(tmpA.right, -roadW);
      const rM0 = tmpA.position.clone().add(new THREE3.Vector3(0, 0.03, 0));
      const rR0 = tmpA.position.clone().addScaledVector(tmpA.right, roadW);
      const rL1 = tmpB.position.clone().addScaledVector(tmpB.right, -roadW);
      const rM1 = tmpB.position.clone().add(new THREE3.Vector3(0, 0.03, 0));
      const rR1 = tmpB.position.clone().addScaledVector(tmpB.right, roadW);
      const cA = i % 2 === 0 ? baseRoadColor : altRoadColor;
      const cB = i % 2 === 0 ? altRoadColor : baseRoadColor;
      pushQuad(roadPositions, roadColors, rL0, rM0, rM1, rL1, cA, cB);
      pushQuad(roadPositions, roadColors, rM0, rR0, rR1, rM1, cB, cA);
      if (kind !== "coastal") {
        const dashOn = i % 3 !== 2;
        if (dashOn) {
          const lineColor = kind === "mountain" || kind === "forest" ? yellowMark : whiteMark;
          const mHalf = 0.14;
          const mL0 = tmpA.position.clone().addScaledVector(tmpA.right, -mHalf).add(new THREE3.Vector3(0, 0.06, 0));
          const mR0 = tmpA.position.clone().addScaledVector(tmpA.right, mHalf).add(new THREE3.Vector3(0, 0.06, 0));
          const mL1 = tmpB.position.clone().addScaledVector(tmpB.right, -mHalf).add(new THREE3.Vector3(0, 0.06, 0));
          const mR1 = tmpB.position.clone().addScaledVector(tmpB.right, mHalf).add(new THREE3.Vector3(0, 0.06, 0));
          pushQuad(markPositions, markColors, mL0, mR0, mR1, mL1, lineColor, lineColor);
          if (kind === "city" || kind === "overbridge") {
            for (const laneSign of [-1, 1]) {
              const lx = laneSign * roadW * 0.34;
              const dL0 = tmpA.position.clone().addScaledVector(tmpA.right, lx - 0.09).add(new THREE3.Vector3(0, 0.06, 0));
              const dR0 = tmpA.position.clone().addScaledVector(tmpA.right, lx + 0.09).add(new THREE3.Vector3(0, 0.06, 0));
              const dL1 = tmpB.position.clone().addScaledVector(tmpB.right, lx - 0.09).add(new THREE3.Vector3(0, 0.06, 0));
              const dR1 = tmpB.position.clone().addScaledVector(tmpB.right, lx + 0.09).add(new THREE3.Vector3(0, 0.06, 0));
              pushQuad(markPositions, markColors, dL0, dR0, dR1, dL1, whiteMark, whiteMark);
            }
          }
        }
        const edgeCol = kind === "overbridge" || kind === "mountain" ? yellowMark : whiteMark;
        for (const side of [-1, 1]) {
          const ex = side * (roadW - 0.32);
          const eL0 = tmpA.position.clone().addScaledVector(tmpA.right, ex - 0.1).add(new THREE3.Vector3(0, 0.055, 0));
          const eR0 = tmpA.position.clone().addScaledVector(tmpA.right, ex + 0.1).add(new THREE3.Vector3(0, 0.055, 0));
          const eL1 = tmpB.position.clone().addScaledVector(tmpB.right, ex - 0.1).add(new THREE3.Vector3(0, 0.055, 0));
          const eR1 = tmpB.position.clone().addScaledVector(tmpB.right, ex + 0.1).add(new THREE3.Vector3(0, 0.055, 0));
          pushQuad(markPositions, markColors, eL0, eR0, eR1, eL1, edgeCol, edgeCol);
        }
      }
      const gc1 = i % 2 === 0 ? grassCol : grassDark;
      const gc2 = i % 2 === 0 ? grassDark : grassCol;
      if (kind === "overbridge") {
        const ledgeW = roadW + 1.05;
        const topL0 = tmpA.position.clone().addScaledVector(tmpA.right, -ledgeW).add(new THREE3.Vector3(0, 0.25, 0));
        const topL1 = tmpB.position.clone().addScaledVector(tmpB.right, -ledgeW).add(new THREE3.Vector3(0, 0.25, 0));
        const botL0 = tmpA.position.clone().addScaledVector(tmpA.right, -ledgeW).add(new THREE3.Vector3(0, -1.65, 0));
        const botL1 = tmpB.position.clone().addScaledVector(tmpB.right, -ledgeW).add(new THREE3.Vector3(0, -1.65, 0));
        const topR0 = tmpA.position.clone().addScaledVector(tmpA.right, ledgeW).add(new THREE3.Vector3(0, 0.25, 0));
        const topR1 = tmpB.position.clone().addScaledVector(tmpB.right, ledgeW).add(new THREE3.Vector3(0, 0.25, 0));
        const botR0 = tmpA.position.clone().addScaledVector(tmpA.right, ledgeW).add(new THREE3.Vector3(0, -1.65, 0));
        const botR1 = tmpB.position.clone().addScaledVector(tmpB.right, ledgeW).add(new THREE3.Vector3(0, -1.65, 0));
        pushQuad(terrainPositions, terrainColors, topL0, rL0, rL1, topL1, deckConcrete, deckConcrete);
        pushQuad(terrainPositions, terrainColors, botL0, topL0, topL1, botL1, deckUnder, deckUnder);
        pushQuad(terrainPositions, terrainColors, rR0, topR0, topR1, rR1, deckConcrete, deckConcrete);
        pushQuad(terrainPositions, terrainColors, topR0, botR0, botR1, topR1, deckUnder, deckUnder);
      } else if (kind === "city") {
        const swW = roadW + 3.6;
        const farW = roadW + 68;
        const swL0 = tmpA.position.clone().addScaledVector(tmpA.right, -swW).add(new THREE3.Vector3(0, 0.22, 0));
        const swL1 = tmpB.position.clone().addScaledVector(tmpB.right, -swW).add(new THREE3.Vector3(0, 0.22, 0));
        const farL0 = tmpA.position.clone().addScaledVector(tmpA.right, -farW).add(new THREE3.Vector3(0, 0.15, 0));
        const farL1 = tmpB.position.clone().addScaledVector(tmpB.right, -farW).add(new THREE3.Vector3(0, 0.15, 0));
        const swR0 = tmpA.position.clone().addScaledVector(tmpA.right, swW).add(new THREE3.Vector3(0, 0.22, 0));
        const swR1 = tmpB.position.clone().addScaledVector(tmpB.right, swW).add(new THREE3.Vector3(0, 0.22, 0));
        const farR0 = tmpA.position.clone().addScaledVector(tmpA.right, farW).add(new THREE3.Vector3(0, 0.15, 0));
        const farR1 = tmpB.position.clone().addScaledVector(tmpB.right, farW).add(new THREE3.Vector3(0, 0.15, 0));
        pushQuad(terrainPositions, terrainColors, swL0, rL0, rL1, swL1, sandCol, sandCol);
        pushQuad(terrainPositions, terrainColors, farL0, swL0, swL1, farL1, gc1, gc2);
        pushQuad(terrainPositions, terrainColors, rR0, swR0, swR1, rR1, sandCol, sandCol);
        pushQuad(terrainPositions, terrainColors, swR0, farR0, farR1, swR1, gc1, gc2);
      } else if (kind === "forest") {
        const fL1_0 = this.computeSafeTerrainPoint(s0, tmpA, -1, roadW + 14, 2.6 + Math.sin(i * 0.45) * 1.4 + jitterA);
        const fL1_1 = this.computeSafeTerrainPoint(s1, tmpB, -1, roadW + 14, 2.6 + Math.sin((i + 1) * 0.45) * 1.4 + jitterB);
        const fL2_0 = this.computeSafeTerrainPoint(s0, tmpA, -1, roadW + 52, 14 + Math.cos(i * 0.24) * 5.2);
        const fL2_1 = this.computeSafeTerrainPoint(s1, tmpB, -1, roadW + 52, 14 + Math.cos((i + 1) * 0.24) * 5.2);
        const fR1_0 = this.computeSafeTerrainPoint(s0, tmpA, 1, roadW + 14, 2.2 + Math.cos(i * 0.42) * 1.3 + jitterA);
        const fR1_1 = this.computeSafeTerrainPoint(s1, tmpB, 1, roadW + 14, 2.2 + Math.cos((i + 1) * 0.42) * 1.3 + jitterB);
        const fR2_0 = this.computeSafeTerrainPoint(s0, tmpA, 1, roadW + 52, 12 + Math.sin(i * 0.26) * 4.5);
        const fR2_1 = this.computeSafeTerrainPoint(s1, tmpB, 1, roadW + 52, 12 + Math.sin((i + 1) * 0.26) * 4.5);
        pushQuad(terrainPositions, terrainColors, fL1_0, rL0, rL1, fL1_1, gc1, gc2);
        pushQuad(terrainPositions, terrainColors, fL2_0, fL1_0, fL1_1, fL2_1, gc2, gc1);
        pushQuad(terrainPositions, terrainColors, rR0, fR1_0, fR1_1, rR1, gc1, gc2);
        pushQuad(terrainPositions, terrainColors, fR1_0, fR2_0, fR2_1, fR1_1, gc2, gc1);
      } else if (kind === "mountain") {
        const cL1_0 = this.computeSafeTerrainPoint(s0, tmpA, -1, roadW + 5.8, 5.2 + Math.sin(i * 0.7) * 1.4);
        const cL1_1 = this.computeSafeTerrainPoint(s1, tmpB, -1, roadW + 5.8, 5.2 + Math.sin((i + 1) * 0.7) * 1.4);
        const cL2_0 = this.computeSafeTerrainPoint(s0, tmpA, -1, roadW + 19.5, 16.5 + Math.cos(i * 0.31) * 4.2);
        const cL2_1 = this.computeSafeTerrainPoint(s1, tmpB, -1, roadW + 19.5, 16.5 + Math.cos((i + 1) * 0.31) * 4.2);
        const cR1_0 = this.computeSafeTerrainPoint(s0, tmpA, 1, roadW + 7.5, -(8.5 + Math.abs(Math.sin(i * 0.5)) * 2.2), true);
        const cR1_1 = this.computeSafeTerrainPoint(s1, tmpB, 1, roadW + 7.5, -(8.5 + Math.abs(Math.sin((i + 1) * 0.5)) * 2.2), true);
        const cR2_0 = this.computeSafeTerrainPoint(s0, tmpA, 1, roadW + 24, -24, true);
        const cR2_1 = this.computeSafeTerrainPoint(s1, tmpB, 1, roadW + 24, -24, true);
        const rc1 = i % 2 === 0 ? cliffDark : cliffLight;
        const rc2 = i % 2 === 0 ? cliffLight : cliffDark;
        pushQuad(terrainPositions, terrainColors, cL1_0, rL0, rL1, cL1_1, rc1, rc2);
        pushQuad(terrainPositions, terrainColors, cL2_0, cL1_0, cL1_1, cL2_1, rc2, rc1);
        pushQuad(terrainPositions, terrainColors, rR0, cR1_0, cR1_1, rR1, rc1, rc2);
        pushQuad(terrainPositions, terrainColors, cR1_0, cR2_0, cR2_1, cR1_1, rc2, rc1);
      } else {
        const gL1_0 = this.computeSafeTerrainPoint(s0, tmpA, -1, roadW + 14, 2.2 + Math.sin(i * 0.35) * 1.1 + jitterA);
        const gL1_1 = this.computeSafeTerrainPoint(s1, tmpB, -1, roadW + 14, 2.2 + Math.sin((i + 1) * 0.35) * 1.1 + jitterB);
        const gL2_0 = this.computeSafeTerrainPoint(s0, tmpA, -1, roadW + 48, 12.5 + Math.cos(i * 0.22) * 4.8);
        const gL2_1 = this.computeSafeTerrainPoint(s1, tmpB, -1, roadW + 48, 12.5 + Math.cos((i + 1) * 0.22) * 4.8);
        const gR1_0 = this.computeSafeTerrainPoint(s0, tmpA, 1, roadW + 13, -0.8 + Math.cos(i * 0.4) * 0.5, true);
        const gR1_1 = this.computeSafeTerrainPoint(s1, tmpB, 1, roadW + 13, -0.8 + Math.cos((i + 1) * 0.4) * 0.5, true);
        const bR_0 = tmpA.position.clone().addScaledVector(tmpA.right, roadW + 38);
        bR_0.y = -4.2;
        const bR_1 = tmpB.position.clone().addScaledVector(tmpB.right, roadW + 38);
        bR_1.y = -4.2;
        pushQuad(terrainPositions, terrainColors, gL1_0, rL0, rL1, gL1_1, gc1, gc2);
        pushQuad(terrainPositions, terrainColors, gL2_0, gL1_0, gL1_1, gL2_1, gc2, gc1);
        pushQuad(terrainPositions, terrainColors, rR0, gR1_0, gR1_1, rR1, gc1, gc2);
        pushQuad(terrainPositions, terrainColors, gR1_0, bR_0, bR_1, gR1_1, sandCol, sandCol);
      }
    }
    const roadGeo = this.trackGeo(new THREE3.BufferGeometry());
    roadGeo.setAttribute("position", new THREE3.Float32BufferAttribute(roadPositions, 3));
    roadGeo.setAttribute("color", new THREE3.Float32BufferAttribute(roadColors, 3));
    roadGeo.computeVertexNormals();
    const roadMat = this.trackMat(
      new THREE3.MeshStandardMaterial({
        vertexColors: true,
        roughness: kind === "city" || kind === "overbridge" ? 0.78 : 0.86,
        metalness: 0.04,
        flatShading: true
      })
    );
    const roadMesh = new THREE3.Mesh(roadGeo, roadMat);
    roadMesh.receiveShadow = true;
    this.group.add(roadMesh);
    if (markPositions.length > 0) {
      const markGeo = this.trackGeo(new THREE3.BufferGeometry());
      markGeo.setAttribute("position", new THREE3.Float32BufferAttribute(markPositions, 3));
      markGeo.setAttribute("color", new THREE3.Float32BufferAttribute(markColors, 3));
      markGeo.computeVertexNormals();
      const markMat = this.trackMat(
        new THREE3.MeshStandardMaterial({
          vertexColors: true,
          roughness: 0.65,
          polygonOffset: true,
          polygonOffsetFactor: -2
        })
      );
      const markMesh = new THREE3.Mesh(markGeo, markMat);
      markMesh.receiveShadow = true;
      this.group.add(markMesh);
    }
    const terrainGeo = this.trackGeo(new THREE3.BufferGeometry());
    terrainGeo.setAttribute("position", new THREE3.Float32BufferAttribute(terrainPositions, 3));
    terrainGeo.setAttribute("color", new THREE3.Float32BufferAttribute(terrainColors, 3));
    terrainGeo.computeVertexNormals();
    const terrainMat = this.trackMat(
      new THREE3.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.9,
        metalness: 0.02,
        flatShading: true
      })
    );
    const terrainMesh = new THREE3.Mesh(terrainGeo, terrainMat);
    terrainMesh.receiveShadow = true;
    this.group.add(terrainMesh);
    if (kind === "overbridge") {
      const pierGeo = this.trackGeo(new THREE3.BoxGeometry(2.2, 26, 2.2));
      const beamGeo = this.trackGeo(new THREE3.BoxGeometry(roadW * 2 + 1.8, 1.4, 2));
      const pierMat = this.trackMat(
        new THREE3.MeshStandardMaterial({ color: 4674921, roughness: 0.88, flatShading: true })
      );
      for (let s = 24; s < this.totalLength - 18; s += 30) {
        const smp = this.sampleAtS(s);
        const yaw = Math.atan2(smp.tangent.x, smp.tangent.z);
        const pierGroup = new THREE3.Group();
        pierGroup.position.copy(smp.position);
        pierGroup.rotation.y = yaw;
        const cross = new THREE3.Mesh(beamGeo, pierMat);
        cross.position.set(0, -1.8, 0);
        pierGroup.add(cross);
        for (const side of [-1, 1]) {
          const col = new THREE3.Mesh(pierGeo, pierMat);
          col.position.set(side * (roadW - 1.2), -14.5, 0);
          pierGroup.add(col);
        }
        this.group.add(pierGroup);
      }
    }
  }
  buildWaterExpanse() {
    const isOverbridge = this.level.biomeKind === "overbridge";
    const oceanLen = Math.max(2800, this.totalLength + 1600);
    const waterGeo = this.trackGeo(new THREE3.PlaneGeometry(3800, oceanLen, 32, 36));
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = this.trackMat(
      new THREE3.ShaderMaterial({
        uniforms: {
          uTime: this.waterUniforms.uTime,
          uWaterColor: { value: new THREE3.Color(this.level.waterColor) },
          uSunColor: { value: new THREE3.Color(this.level.sunColor) },
          uFogColor: this.waterUniforms.uFogColor
        },
        vertexShader: `
          uniform float uTime;
          varying vec3 vWorldPos;
          void main() {
            vec3 pos = position;
            pos.y += sin(pos.x * 0.05 + uTime * 1.4) * 0.18 + cos(pos.z * 0.045 + uTime * 1.1) * 0.16;
            vec4 wp = modelMatrix * vec4(pos, 1.0);
            vWorldPos = wp.xyz;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform vec3 uWaterColor;
          uniform vec3 uSunColor;
          uniform vec3 uFogColor;
          varying vec3 vWorldPos;
          void main() {
            float wave = sin(vWorldPos.z * 0.16 + uTime * 2.2) * 0.5 + 0.5;
            float shimmer = smoothstep(0.75, 0.98, sin(vWorldPos.z * 0.42 - uTime * 3.0) * cos(vWorldPos.x * 0.11));
            vec3 col = mix(uWaterColor * 0.88, uWaterColor * 1.15, wave);
            float sunBand = smoothstep(25.0, 240.0, abs(vWorldPos.x)) * shimmer * 0.45;
            col = mix(col, uSunColor, clamp(sunBand, 0.0, 0.6));
            float dist = length(vWorldPos.xz - cameraPosition.xz);
            float fogFactor = smoothstep(180.0, 620.0, dist);
            col = mix(col, uFogColor, fogFactor * 0.78);
            gl_FragColor = vec4(col, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }
        `
      })
    );
    const ocean = new THREE3.Mesh(waterGeo, waterMat);
    ocean.position.set(isOverbridge ? 0 : 220, isOverbridge ? -21 : -3.1, -this.totalLength * 0.5);
    this.group.add(ocean);
  }
  buildDistantLandmarks(props) {
    const kind = this.level.biomeKind;
    let seed = this.level.id * 4999 + 773;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    const islandGeo = this.trackGeo(new THREE3.ConeGeometry(1, 1, 7));
    const sandBaseGeo = this.trackGeo(new THREE3.CylinderGeometry(0.95, 1.25, 0.18, 7));
    const peakMat = this.trackMat(
      new THREE3.MeshStandardMaterial({
        color: kind === "mountain" ? 4936291 : new THREE3.Color(this.level.grassColor).multiplyScalar(0.82),
        roughness: 0.92,
        flatShading: true
      })
    );
    const snowMat = this.trackMat(
      new THREE3.MeshStandardMaterial({ color: 14870768, roughness: 0.85, flatShading: true })
    );
    const cliffMat = this.trackMat(
      new THREE3.MeshStandardMaterial({
        color: new THREE3.Color(this.level.sandColor).multiplyScalar(0.75),
        roughness: 0.9,
        flatShading: true
      })
    );
    if (kind === "coastal") {
      const islandCount = Math.max(6, Math.floor(this.totalLength / 180));
      for (let i = 0; i < islandCount; i++) {
        const s = (i + 0.35) / islandCount * this.totalLength;
        const smp = this.sampleAtS(s);
        const radius = 20 + rand() * 28;
        const height = 16 + rand() * 34;
        const distOut = 95 + rand() * 140;
        const pos = smp.position.clone().addScaledVector(smp.right, distOut);
        if (!this.isClearOfTrack(pos.x, pos.z, radius, 12)) continue;
        const islandGroup = new THREE3.Group();
        islandGroup.position.set(pos.x, -3.2, pos.z);
        const base = new THREE3.Mesh(sandBaseGeo, cliffMat);
        base.scale.set(radius, 8, radius);
        base.position.y = 1.2;
        islandGroup.add(base);
        const mainPeak = new THREE3.Mesh(islandGeo, peakMat);
        mainPeak.scale.set(radius * 0.88, height, radius * 0.88);
        mainPeak.position.y = height * 0.5;
        mainPeak.rotation.y = rand() * Math.PI;
        islandGroup.add(mainPeak);
        this.group.add(islandGroup);
      }
      const ridgeCount = Math.max(7, Math.floor(this.totalLength / 150));
      for (let i = 0; i < ridgeCount; i++) {
        const s = (i + 0.5) / ridgeCount * this.totalLength;
        const smp = this.sampleAtS(s);
        const radius = 28 + rand() * 34;
        const height = 28 + rand() * 44;
        const distLeft = -(this.roadHalfWidth + radius + 38 + rand() * 55);
        const pos = smp.position.clone().addScaledVector(smp.right, distLeft);
        if (!this.isClearOfTrack(pos.x, pos.z, radius, 12)) continue;
        const peak = new THREE3.Mesh(islandGeo, peakMat);
        peak.scale.set(radius, height, radius);
        peak.position.set(pos.x, pos.y + height * 0.42 - 4, pos.z);
        peak.rotation.y = rand() * Math.PI * 2;
        this.group.add(peak);
      }
    } else if (kind === "mountain") {
      const zSpan = Math.max(200, this.trackMaxZ - this.trackMinZ);
      const peakCount = Math.max(12, Math.floor(zSpan / 72));
      const placeAlpinePeak = (px, pz, baseY, radius, height) => {
        if (!this.isClearOfTrack(px, pz, radius, 18)) return;
        const peak = new THREE3.Mesh(islandGeo, peakMat);
        peak.scale.set(radius, height, radius);
        peak.position.set(px, baseY + height * 0.35 - 16, pz);
        peak.rotation.y = rand() * Math.PI * 2;
        this.group.add(peak);
        const cap = new THREE3.Mesh(islandGeo, snowMat);
        cap.scale.set(radius * 0.34, height * 0.32, radius * 0.34);
        cap.position.set(px, baseY + height * 0.7 - 16, pz);
        cap.rotation.y = peak.rotation.y;
        this.group.add(cap);
      };
      for (let i = 0; i < peakCount; i++) {
        const frac = (i + 0.3) / peakCount;
        const pz = this.trackMaxZ - frac * (zSpan + 70);
        for (const side of [-1, 1]) {
          const radius = 28 + rand() * 36;
          const height = 46 + rand() * 58;
          const outerBaseX = side < 0 ? this.trackMinX : this.trackMaxX;
          const px = outerBaseX + side * (this.roadHalfWidth + radius + 24 + rand() * 60);
          const nearest = this.minTrackDistanceXZ(px, pz);
          placeAlpinePeak(px, pz, nearest.nearestY, radius, height);
        }
      }
      for (let i = 0; i < 4; i++) {
        const radius = 34 + rand() * 32;
        const height = 56 + rand() * 50;
        const px = this.trackMinX + (i + 0.5) / 4 * Math.max(80, this.trackMaxX - this.trackMinX) + (rand() - 0.5) * 40;
        const pz = this.trackMinZ - (this.roadHalfWidth + radius + 55 + rand() * 45);
        placeAlpinePeak(px, pz, 0, radius, height);
      }
    } else if (kind === "overbridge") {
      const skyCount = Math.max(12, Math.floor(this.totalLength / 85));
      for (let i = 0; i < skyCount; i++) {
        const s = (i + 0.25) / skyCount * this.totalLength;
        const smp = this.sampleAtS(s);
        for (const side of [-1, 1]) {
          const dist = side * (this.roadHalfWidth + 48 + rand() * 65);
          const pos = smp.position.clone().addScaledVector(smp.right, dist);
          if (!this.isClearOfTrack(pos.x, pos.z, 12, 12)) continue;
          const bldg = (rand() > 0.5 ? props.skyscraperA : props.skyscraperB).clone(true);
          bldg.position.set(pos.x, -21, pos.z);
          bldg.scale.set(1.4 + rand() * 1.1, 1.5 + rand() * 1.6, 1.4 + rand() * 1.1);
          bldg.rotation.y = rand() * Math.PI * 2;
          this.group.add(bldg);
        }
      }
    } else if (kind === "forest") {
      const hillCount = Math.max(10, Math.floor(this.totalLength / 110));
      for (let i = 0; i < hillCount; i++) {
        const s = (i + 0.4) / hillCount * this.totalLength;
        const smp = this.sampleAtS(s);
        for (const side of [-1, 1]) {
          const radius = 32 + rand() * 34;
          const height = 24 + rand() * 36;
          const dist = side * (this.roadHalfWidth + radius + 40 + rand() * 48);
          const pos = smp.position.clone().addScaledVector(smp.right, dist);
          if (!this.isClearOfTrack(pos.x, pos.z, radius, 12)) continue;
          const hill = new THREE3.Mesh(islandGeo, peakMat);
          hill.scale.set(radius, height, radius);
          hill.position.set(pos.x, pos.y + height * 0.36 - 4, pos.z);
          hill.rotation.y = rand() * Math.PI * 2;
          this.group.add(hill);
        }
      }
    }
  }
  buildStartAndFinishArches() {
    this.addBannerArch(24, "start");
    if (this.totalLength > 1500) {
      this.addBannerArch(this.finishS * 0.34, "checkpoint", "CHECKPOINT 1");
      this.addBannerArch(this.finishS * 0.67, "checkpoint", "CHECKPOINT 2");
    } else {
      this.addBannerArch(this.finishS * 0.5, "checkpoint", "HALFWAY!");
    }
    this.addBannerArch(this.finishS, "finish");
  }
  addBannerArch(s, kind, label) {
    this.archSList.push(s);
    const smp = this.sampleAtS(s);
    const archGroup = new THREE3.Group();
    archGroup.position.copy(smp.position);
    const yaw = Math.atan2(smp.tangent.x, smp.tangent.z);
    archGroup.rotation.y = yaw;
    const span = this.roadHalfWidth + 1.25;
    const isModern = this.level.biomeKind === "city" || this.level.biomeKind === "overbridge";
    const postMat = this.trackMat(
      new THREE3.MeshStandardMaterial({
        color: isModern ? 3359061 : 8013862,
        roughness: isModern ? 0.45 : 0.82,
        metalness: isModern ? 0.55 : 0,
        flatShading: true
      })
    );
    const postGeo = this.trackGeo(new THREE3.BoxGeometry(0.55, 7.2, 0.55));
    const leftPost = new THREE3.Mesh(postGeo, postMat);
    leftPost.position.set(-span, 3.5, 0);
    leftPost.rotation.z = -0.06;
    leftPost.castShadow = true;
    archGroup.add(leftPost);
    const rightPost = new THREE3.Mesh(postGeo, postMat);
    rightPost.position.set(span, 3.5, 0);
    rightPost.rotation.z = 0.06;
    rightPost.castShadow = true;
    archGroup.add(rightPost);
    const bannerTex = this.trackTex(this.createBannerTexture(kind, label));
    const bannerGeo = this.trackGeo(new THREE3.BoxGeometry(span * 2.04, 1.5, 0.26));
    const bannerMat = this.trackMat(new THREE3.MeshStandardMaterial({ map: bannerTex, roughness: 0.55 }));
    const banner = new THREE3.Mesh(bannerGeo, bannerMat);
    banner.position.set(0, 6.2, 0);
    banner.castShadow = true;
    archGroup.add(banner);
    if (kind !== "checkpoint") {
      const lineTex = this.trackTex(this.createCheckeredTexture());
      const lineGeo = this.trackGeo(new THREE3.PlaneGeometry(this.roadHalfWidth * 2, 2.2));
      lineGeo.rotateX(-Math.PI / 2);
      const lineMat = this.trackMat(
        new THREE3.MeshStandardMaterial({ map: lineTex, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2 })
      );
      const lineMesh = new THREE3.Mesh(lineGeo, lineMat);
      lineMesh.position.set(0, 0.07, 0);
      archGroup.add(lineMesh);
    }
    this.group.add(archGroup);
  }
  createBannerTexture(kind, label) {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext("2d");
    if (kind === "finish") {
      const sq = 32;
      for (let y = 0; y < 4; y++) {
        for (let x = 0; x < 16; x++) {
          ctx.fillStyle = (x + y) % 2 === 0 ? "#172038" : "#ffffff";
          ctx.fillRect(x * sq, y * sq, sq, sq);
        }
      }
      ctx.fillStyle = "#ff4b6e";
      ctx.fillRect(140, 26, 232, 76);
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 6;
      ctx.strokeRect(140, 26, 232, 76);
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 52px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("FINISH", 256, 66);
    } else if (kind === "checkpoint") {
      ctx.fillStyle = "#172038";
      ctx.fillRect(0, 0, 512, 128);
      ctx.fillStyle = "#1fd1c7";
      ctx.fillRect(10, 10, 492, 108);
      ctx.fillStyle = "#172038";
      ctx.fillRect(22, 22, 468, 84);
      ctx.fillStyle = "#ffd43b";
      ctx.font = "bold 44px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label ?? "CHECKPOINT", 256, 66);
    } else {
      ctx.fillStyle = "#f8e9dc";
      ctx.fillRect(0, 0, 512, 128);
      const colors = ["#18a8a8", "#e8483c", "#18a8a8", "#e8483c", "#18a8a8"];
      const w = 512 / colors.length;
      colors.forEach((c, i) => {
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.moveTo(i * w, 128);
        ctx.lineTo(i * w + w * 0.5, 18);
        ctx.lineTo((i + 1) * w, 128);
        ctx.closePath();
        ctx.fill();
      });
    }
    const tex = new THREE3.CanvasTexture(canvas);
    tex.colorSpace = THREE3.SRGBColorSpace;
    return tex;
  }
  createCheckeredTexture() {
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext("2d");
    const sq = 32;
    for (let y = 0; y < 2; y++) {
      for (let x = 0; x < 8; x++) {
        ctx.fillStyle = (x + y) % 2 === 0 ? "#182038" : "#ffffff";
        ctx.fillRect(x * sq, y * sq, sq, sq);
      }
    }
    const tex = new THREE3.CanvasTexture(canvas);
    tex.colorSpace = THREE3.SRGBColorSpace;
    tex.wrapS = THREE3.RepeatWrapping;
    tex.repeat.set(2, 1);
    return tex;
  }
  buildEdgeBarriersAndLights(props) {
    const kind = this.level.biomeKind;
    const edgeOffset = this.roadHalfWidth + 0.55;
    if (kind === "overbridge" || kind === "mountain") {
      const railMat = this.trackMat(
        new THREE3.MeshStandardMaterial({
          color: kind === "overbridge" ? 13358561 : 14870768,
          roughness: 0.42,
          metalness: 0.58,
          flatShading: true
        })
      );
      const postMat = this.trackMat(
        new THREE3.MeshStandardMaterial({ color: 3359061, roughness: 0.65, metalness: 0.45 })
      );
      const reflectorMat = this.trackMat(
        new THREE3.MeshStandardMaterial({
          color: 16436245,
          emissive: 16756224,
          emissiveIntensity: 0.9,
          roughness: 0.25
        })
      );
      const postGeo = this.trackGeo(new THREE3.BoxGeometry(0.18, 1.15, 0.18));
      const railUnitGeo = this.trackGeo(new THREE3.BoxGeometry(0.14, 0.34, 1));
      const reflGeo = this.trackGeo(new THREE3.BoxGeometry(0.16, 0.16, 0.24));
      const spacing = 10;
      const prevPos = { [-1]: null, [1]: null };
      const sides = kind === "mountain" ? [-1, 1] : [-1, 1];
      for (let s = 6; s < this.totalLength - 12; s += spacing) {
        const smp = this.sampleAtS(s);
        for (const side of sides) {
          const pos = smp.position.clone().addScaledVector(smp.right, side * edgeOffset);
          const pMesh = new THREE3.Mesh(postGeo, postMat);
          pMesh.position.copy(pos);
          pMesh.position.y += 0.56;
          this.group.add(pMesh);
          const prev = prevPos[side];
          if (prev) {
            const spanDir = pos.clone().sub(prev);
            const spanLen = spanDir.length();
            const rail = new THREE3.Mesh(railUnitGeo, railMat);
            rail.scale.set(1, 1, spanLen + 0.1);
            rail.position.copy(prev).addScaledVector(spanDir, 0.5);
            rail.position.y += 0.85;
            rail.lookAt(pos.x, pos.y + 0.85, pos.z);
            this.group.add(rail);
            if (Math.round(s / spacing) % 2 === 0) {
              const refl = new THREE3.Mesh(reflGeo, reflectorMat);
              refl.position.copy(rail.position);
              refl.position.y += 0.2;
              this.group.add(refl);
            }
          }
          prevPos[side] = pos;
        }
      }
    } else if (kind === "coastal") {
      const spacing = 16;
      const ropeMat = this.trackMat(new THREE3.MeshBasicMaterial({ color: 3877924 }));
      const pennantGeo = this.trackGeo(new THREE3.BufferGeometry());
      pennantGeo.setAttribute(
        "position",
        new THREE3.Float32BufferAttribute([-0.28, 0, 0, 0.28, 0, 0, 0, -0.55, 0], 3)
      );
      pennantGeo.computeVertexNormals();
      const pennantMats = BUNTING_COLORS.map(
        (hex) => this.trackMat(
          new THREE3.MeshStandardMaterial({ color: hex, roughness: 0.65, side: THREE3.DoubleSide })
        )
      );
      const ropeUnitGeo = this.trackGeo(new THREE3.CylinderGeometry(0.018, 0.018, 1, 4));
      const prevPostPos = { [-1]: null, [1]: null };
      let flagCounter = 0;
      for (let s = 8; s < this.totalLength - 16; s += spacing) {
        const smp = this.sampleAtS(s);
        for (const side of [-1, 1]) {
          const pos = smp.position.clone().addScaledVector(smp.right, side * edgeOffset);
          const post = props.post.clone(true);
          post.position.copy(pos);
          post.rotation.y = Math.atan2(smp.tangent.x, smp.tangent.z);
          this.group.add(post);
          const prev = prevPostPos[side];
          if (prev && s > 22 && s < this.finishS + 6) {
            const a = prev.clone().add(new THREE3.Vector3(0, 1.12, 0));
            const b = pos.clone().add(new THREE3.Vector3(0, 1.12, 0));
            const spanDir = b.clone().sub(a);
            const spanLen = spanDir.length();
            const rope = new THREE3.Mesh(ropeUnitGeo, ropeMat);
            rope.scale.set(1, spanLen, 1);
            rope.position.copy(a).addScaledVector(spanDir, 0.5);
            rope.position.y -= 0.08;
            rope.quaternion.setFromUnitVectors(new THREE3.Vector3(0, 1, 0), spanDir.clone().normalize());
            this.group.add(rope);
            const yaw = Math.atan2(spanDir.x, spanDir.z) + Math.PI / 2;
            for (let f = 1; f <= 4; f++) {
              const t = f / 5;
              const sag = Math.sin(t * Math.PI) * 0.22;
              const flag = new THREE3.Mesh(pennantGeo, pennantMats[flagCounter % pennantMats.length]);
              flag.position.lerpVectors(a, b, t);
              flag.position.y -= sag;
              flag.rotation.y = yaw;
              this.group.add(flag);
              flagCounter++;
            }
          }
          prevPostPos[side] = pos;
        }
      }
    } else if (kind === "forest") {
      const spacing = 18;
      for (let s = 10; s < this.totalLength - 16; s += spacing) {
        const smp = this.sampleAtS(s);
        for (const side of [-1, 1]) {
          const pos = smp.position.clone().addScaledVector(smp.right, side * edgeOffset);
          const post = props.post.clone(true);
          post.position.copy(pos);
          post.rotation.y = Math.atan2(smp.tangent.x, smp.tangent.z);
          this.group.add(post);
        }
      }
    }
    if (kind === "city" || kind === "overbridge") {
      const lampStep = 26;
      const lampEdge = this.roadHalfWidth + (kind === "overbridge" ? 0.85 : 1.45);
      for (let s = 16; s < this.totalLength - 20; s += lampStep) {
        const smp = this.sampleAtS(s);
        const yaw = Math.atan2(-smp.tangent.x, -smp.tangent.z);
        for (const side of [-1, 1]) {
          const pos = smp.position.clone().addScaledVector(smp.right, side * lampEdge);
          if (!this.isClearOfBillboards(s, side, pos.x, pos.z, 1.2, lampEdge, 32, 8)) {
            continue;
          }
          const lamp = props.streetlight.clone(true);
          lamp.position.copy(pos);
          lamp.rotation.y = yaw + (side < 0 ? 0 : Math.PI);
          this.group.add(lamp);
        }
      }
    }
  }
  buildSceneryProps(props) {
    const kind = this.level.biomeKind;
    let seed = this.level.id * 9173 + 1337;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    const edge = this.roadHalfWidth;
    if (kind === "forest") {
      const treeStep = this.totalLength > 1400 ? 14 : 11;
      for (let s = 10; s < this.totalLength - 10; s += treeStep) {
        const smp = this.sampleAtS(s);
        for (const side of [-1, 1]) {
          const scale1 = 0.95 + rand() * 0.65;
          const dist1 = edge + 3.2 + rand() * 5.2;
          const pos1 = smp.position.clone().addScaledVector(smp.right, side * dist1);
          if (this.isClearOfTrack(pos1.x, pos1.z, 2.2 * scale1, 1.2) && this.isClearOfBillboards(s, side, pos1.x, pos1.z, 2.5 * scale1, dist1, 26, 9)) {
            pos1.y += 0.45;
            const tree1 = (rand() < 0.62 ? props.pine : props.leafy).clone(true);
            tree1.position.copy(pos1);
            tree1.scale.setScalar(scale1);
            tree1.rotation.y = rand() * Math.PI * 2;
            this.group.add(tree1);
          }
          if (rand() > 0.25) {
            const scale2 = 1.15 + rand() * 0.75;
            const dist2 = edge + 10.5 + rand() * 14;
            const pos2 = smp.position.clone().addScaledVector(smp.right, side * dist2);
            if (this.isClearOfTrack(pos2.x, pos2.z, 2.3 * scale2, 1.8) && this.isClearOfBillboards(s, side, pos2.x, pos2.z, 2.5 * scale2, dist2, 22, 8)) {
              pos2.y += 2.2;
              const tree2 = (rand() < 0.7 ? props.pine : props.leafy).clone(true);
              tree2.position.copy(pos2);
              tree2.scale.setScalar(scale2);
              tree2.rotation.y = rand() * Math.PI * 2;
              this.group.add(tree2);
            }
          }
          if (rand() < 0.22) {
            const logScale = 0.85 + rand() * 0.45;
            const logDist = edge + 2.6 + rand() * 2.5;
            const logPos = smp.position.clone().addScaledVector(smp.right, side * logDist);
            if (this.isClearOfTrack(logPos.x, logPos.z, 1.8 * logScale, 1) && this.isClearOfBillboards(s, side, logPos.x, logPos.z, 2 * logScale, logDist, 18, 6)) {
              const log = (rand() < 0.55 ? props.log : props.rock).clone(true);
              log.position.copy(logPos);
              log.rotation.y = rand() * Math.PI * 2;
              log.scale.setScalar(logScale);
              this.group.add(log);
            }
          }
        }
      }
    } else if (kind === "city") {
      const bldgStep = 18;
      const wallMatCache = /* @__PURE__ */ new Map();
      for (let s = 12; s < this.totalLength - 14; s += bldgStep) {
        const smp = this.sampleAtS(s);
        const yaw = Math.atan2(-smp.tangent.x, -smp.tangent.z);
        for (const side of [-1, 1]) {
          const sx = 0.95 + rand() * 0.45;
          const sy = 0.85 + rand() * 1.15;
          const sz = 0.95 + rand() * 0.45;
          const isSkyA = rand() < 0.55;
          const colHex = BUILDING_COLORS[Math.floor(rand() * BUILDING_COLORS.length)];
          const bldgHalfLat = (isSkyA ? 3.85 : 4.65) * sx;
          const bldgHalfLong = (isSkyA ? 3.85 : 3.65) * sz;
          const bldgFootprintR = Math.hypot(bldgHalfLat, bldgHalfLong);
          const baseDist = edge + bldgHalfLat + 4.4 + rand() * 3.6;
          const dist = this.getBillboardSafeBuildingDist(s, side, bldgHalfLat, bldgHalfLong, baseDist);
          const pos = smp.position.clone().addScaledVector(smp.right, side * dist);
          if (!this.isClearOfTrack(pos.x, pos.z, Math.max(bldgHalfLat, bldgHalfLong), 1.6)) continue;
          if (!this.isClearOfBillboardXZ(pos.x, pos.z, bldgFootprintR, 1.4)) continue;
          const bldg = (isSkyA ? props.skyscraperA : props.skyscraperB).clone(true);
          bldg.traverse((child) => {
            if (child instanceof THREE3.Mesh && child.material instanceof THREE3.MeshStandardMaterial) {
              if (child.material.name === "BuildingWallMat") {
                let m = wallMatCache.get(colHex);
                if (!m) {
                  m = this.trackMat(child.material.clone());
                  m.color.setHex(colHex);
                  wallMatCache.set(colHex, m);
                }
                child.material = m;
              }
            }
          });
          bldg.position.copy(pos);
          bldg.rotation.y = yaw;
          bldg.scale.set(sx, sy, sz);
          this.group.add(bldg);
        }
      }
    } else if (kind === "mountain") {
      const cragStep = 18;
      for (let s = 14; s < this.totalLength - 14; s += cragStep) {
        const smp = this.sampleAtS(s);
        const cragScale = 0.75 + rand() * 0.65;
        const cragRadius = 2.6 * cragScale;
        const cragDist = edge + cragRadius + 2.8 + rand() * 4;
        const posL = smp.position.clone().addScaledVector(smp.right, -cragDist);
        if (this.isClearOfTrack(posL.x, posL.z, cragRadius, 2.4) && this.isClearOfBillboards(s, -1, posL.x, posL.z, cragRadius, cragDist, 26, 9)) {
          posL.y += 1;
          const crag = props.boulder.clone(true);
          crag.position.copy(posL);
          crag.scale.setScalar(cragScale);
          crag.rotation.y = rand() * Math.PI * 2;
          this.group.add(crag);
        }
        if (rand() < 0.42) {
          const pineScale = 0.85 + rand() * 0.5;
          const pineRadius = 2.2 * pineScale;
          const pineDist = edge + pineRadius + 5.2 + rand() * 6.5;
          const pPos = smp.position.clone().addScaledVector(smp.right, -pineDist);
          if (this.isClearOfTrack(pPos.x, pPos.z, pineRadius, 2.8) && this.isClearOfBillboards(s, -1, pPos.x, pPos.z, pineRadius, pineDist, 26, 9)) {
            pPos.y += 3.2;
            const pine = props.pine.clone(true);
            pine.position.copy(pPos);
            pine.scale.setScalar(pineScale);
            this.group.add(pine);
          }
        }
      }
    } else if (kind === "coastal") {
      const palmStep = this.totalLength > 1100 ? 22 : 17;
      for (let s = 12; s < this.totalLength - 10; s += palmStep) {
        const smp = this.sampleAtS(s);
        for (const side of [-1, 1]) {
          if (rand() < 0.24) continue;
          const pScale = 0.85 + rand() * 0.55;
          const dist = edge + 3.4 + rand() * 8;
          const pos = smp.position.clone().addScaledVector(smp.right, side * dist);
          if (!this.isClearOfTrack(pos.x, pos.z, 2.2 * pScale, 1.2)) continue;
          if (!this.isClearOfBillboards(s, side, pos.x, pos.z, 2.8 * pScale, dist, 26, 9)) continue;
          pos.y += side < 0 ? 0.5 : -0.35;
          const palm = props.palm.clone(true);
          palm.position.copy(pos);
          palm.scale.setScalar(pScale);
          palm.rotation.y = rand() * Math.PI * 2;
          this.group.add(palm);
        }
      }
      let tentIndex = 0;
      const propStep = this.totalLength > 1100 ? 36 : 28;
      const tentMatCache = /* @__PURE__ */ new Map();
      for (let s = 26; s < this.totalLength - 28; s += propStep) {
        const smp = this.sampleAtS(s);
        const side = rand() > 0.45 ? -1 : 1;
        const dist = edge + 4.8 + rand() * 4;
        const pos = smp.position.clone().addScaledVector(smp.right, side * dist);
        pos.y += side < 0 ? 0.35 : -0.35;
        const roll = rand();
        if (roll < 0.45 && this.isClearOfTrack(pos.x, pos.z, 2.6, 1.4) && this.isClearOfBillboards(s, side, pos.x, pos.z, 2.6, dist, 24, 8)) {
          const tent = props.tent.clone(true);
          const accentHex = TENT_ACCENTS[tentIndex % TENT_ACCENTS.length];
          tentIndex++;
          tent.traverse((child) => {
            if (child instanceof THREE3.Mesh && child.material instanceof THREE3.MeshStandardMaterial) {
              if (child.material.name === "TentAccentMat") {
                let m = tentMatCache.get(accentHex);
                if (!m) {
                  m = this.trackMat(child.material.clone());
                  m.color.setHex(accentHex);
                  tentMatCache.set(accentHex, m);
                }
                child.material = m;
              }
            }
          });
          tent.position.copy(pos);
          tent.rotation.y = Math.atan2(smp.tangent.x, smp.tangent.z) + (rand() - 0.5) * 0.5;
          this.group.add(tent);
        } else if (roll < 0.72) {
          const hutPos = pos.clone();
          hutPos.x += side * 2.4;
          if (this.isClearOfTrack(hutPos.x, hutPos.z, 3, 1.4) && this.isClearOfBillboards(s, side, hutPos.x, hutPos.z, 3, dist + 2.4, 24, 8)) {
            const hut = props.hut.clone(true);
            hut.position.copy(hutPos);
            hut.rotation.y = Math.atan2(smp.tangent.x, smp.tangent.z) + (side < 0 ? Math.PI / 2 : -Math.PI / 2);
            this.group.add(hut);
          }
        }
        const rockSide = side === -1 ? 1 : -1;
        const rockSx = 0.75 + rand() * 0.85;
        const rockSy = 0.7 + rand() * 0.65;
        const rockSz = 0.75 + rand() * 0.85;
        const rockDist = edge + 2.6 + rand() * 3.5;
        const rockPos = smp.position.clone().addScaledVector(smp.right, rockSide * rockDist);
        if (this.isClearOfTrack(rockPos.x, rockPos.z, 1.8 * Math.max(rockSx, rockSz), 1) && this.isClearOfBillboards(s, rockSide, rockPos.x, rockPos.z, 1.8 * Math.max(rockSx, rockSz), rockDist, 18, 6)) {
          rockPos.y += rockSide < 0 ? 0.15 : -0.25;
          const rock = props.rock.clone(true);
          rock.position.copy(rockPos);
          rock.scale.set(rockSx, rockSy, rockSz);
          rock.rotation.y = rand() * Math.PI * 2;
          this.group.add(rock);
        }
      }
    }
  }
  buildRoadsideBillboards() {
    const kind = this.level.biomeKind;
    const isNight = Boolean(this.level.isNightBiome);
    const isSteel = kind === "city" || kind === "overbridge" || kind === "mountain";
    const isOverbridge = kind === "overbridge";
    const posters = createBillboardPosterSet(kind);
    const seenPosterTex = /* @__PURE__ */ new Set();
    for (const p of posters) {
      if (!seenPosterTex.has(p.texture)) {
        seenPosterTex.add(p.texture);
        this.trackTex(p.texture);
      }
    }
    const boardW = 5.8;
    const boardH = 3.6;
    const frameW = boardW + 0.44;
    const frameH = boardH + 0.44;
    const boardCenterY = 4.35;
    const tiltAngle = 0.42;
    const posterFaceGeo = this.trackGeo(new THREE3.PlaneGeometry(boardW, boardH));
    const frameBoxGeo = this.trackGeo(new THREE3.BoxGeometry(frameW, frameH, 0.28));
    const backBraceGeo = this.trackGeo(new THREE3.BoxGeometry(frameW * 0.88, 0.16, 0.14));
    const legGeo = this.trackGeo(new THREE3.BoxGeometry(0.32, 5.4, 0.32));
    const footGeo = this.trackGeo(new THREE3.BoxGeometry(0.68, 0.38, 0.68));
    const lampArmGeo = this.trackGeo(new THREE3.BoxGeometry(0.1, 0.1, 0.72));
    const lampHeadGeo = this.trackGeo(new THREE3.BoxGeometry(0.42, 0.16, 0.24));
    const cantArmGeo = this.trackGeo(new THREE3.BoxGeometry(3.4, 0.26, 0.26));
    const cantStrutGeo = this.trackGeo(new THREE3.BoxGeometry(3.9, 0.2, 0.2));
    const boltShape = new THREE3.Shape();
    boltShape.moveTo(0.18, 0.95);
    boltShape.lineTo(-0.42, 0.05);
    boltShape.lineTo(-0.04, 0.05);
    boltShape.lineTo(-0.28, -0.85);
    boltShape.lineTo(0.46, 0.18);
    boltShape.lineTo(0.06, 0.18);
    boltShape.closePath();
    const boltGeo = this.trackGeo(new THREE3.ExtrudeGeometry(boltShape, { depth: 0.18, bevelEnabled: false }));
    boltGeo.center();
    const starShape = new THREE3.Shape();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 0.82 : 0.38;
      const a = i * Math.PI / 5 + Math.PI / 2;
      const sx = Math.cos(a) * r;
      const sy = Math.sin(a) * r;
      if (i === 0) starShape.moveTo(sx, sy);
      else starShape.lineTo(sx, sy);
    }
    starShape.closePath();
    const starGeo = this.trackGeo(new THREE3.ExtrudeGeometry(starShape, { depth: 0.18, bevelEnabled: false }));
    starGeo.center();
    const crownShape = new THREE3.Shape();
    crownShape.moveTo(-0.85, -0.42);
    crownShape.lineTo(-0.95, 0.45);
    crownShape.lineTo(-0.36, 0.02);
    crownShape.lineTo(0, 0.68);
    crownShape.lineTo(0.36, 0.02);
    crownShape.lineTo(0.95, 0.45);
    crownShape.lineTo(0.85, -0.42);
    crownShape.closePath();
    const crownGeo = this.trackGeo(new THREE3.ExtrudeGeometry(crownShape, { depth: 0.18, bevelEnabled: false }));
    crownGeo.center();
    const flagFinGeo = this.trackGeo(new THREE3.BoxGeometry(1.75, 0.95, 0.14));
    const flagTex = this.trackTex(this.createCheckeredTexture());
    const flagFinMat = this.trackMat(
      new THREE3.MeshStandardMaterial({ map: flagTex, roughness: 0.45, metalness: 0.05 })
    );
    const topperGeos = {
      bolt: boltGeo,
      star: starGeo,
      flag: flagFinGeo,
      crown: crownGeo
    };
    const legMat = this.trackMat(
      new THREE3.MeshStandardMaterial({
        color: isSteel ? 3359061 : 7028515,
        roughness: isSteel ? 0.48 : 0.84,
        metalness: isSteel ? 0.55 : 0.04,
        flatShading: true
      })
    );
    const darkMetalMat = this.trackMat(
      new THREE3.MeshStandardMaterial({
        color: 1976635,
        roughness: 0.55,
        metalness: 0.45,
        flatShading: true
      })
    );
    const bulbMat = this.trackMat(
      new THREE3.MeshStandardMaterial({
        color: 16775388,
        emissive: 16770180,
        emissiveIntensity: isNight ? 1.85 : 1.15,
        roughness: 0.2
      })
    );
    const posterMats = posters.map(
      (p) => this.trackMat(
        new THREE3.MeshStandardMaterial({
          map: p.texture,
          emissiveMap: p.texture,
          emissive: new THREE3.Color(16777215),
          emissiveIntensity: isNight ? 0.52 : 0.2,
          roughness: 0.48,
          metalness: 0.04
        })
      )
    );
    const frameMats = posters.map(
      (p) => this.trackMat(
        new THREE3.MeshStandardMaterial({
          color: p.frameColor,
          emissive: p.frameColor,
          emissiveIntensity: isNight ? 0.35 : 0.1,
          roughness: 0.4,
          metalness: 0.12,
          flatShading: true
        })
      )
    );
    const accentMats = posters.map(
      (p) => this.trackMat(
        new THREE3.MeshStandardMaterial({
          color: p.accentColor,
          emissive: p.accentColor,
          emissiveIntensity: isNight ? 0.55 : 0.22,
          roughness: 0.35,
          metalness: 0.1,
          flatShading: true
        })
      )
    );
    const stepS = this.totalLength > 1500 ? 74 : 60;
    const baseDist = isOverbridge ? this.roadHalfWidth + 4.15 : kind === "city" ? this.roadHalfWidth + 4.35 : kind === "mountain" ? this.roadHalfWidth + 4.25 : this.roadHalfWidth + 4.55;
    const lateralHalfSpan = frameW * 0.5 * Math.cos(tiltAngle);
    const innerDist = baseDist - lateralHalfSpan;
    const outerDist = baseDist + lateralHalfSpan;
    const halfSpan = frameW * 0.54;
    const terrainSegs = Math.min(380, Math.max(240, Math.round(this.totalLength * 0.3)));
    let posterIndex = 0;
    const minInnerClear = this.roadHalfWidth + 1.15;
    for (let rawS = 46; rawS < this.finishS - 28; rawS += stepS) {
      let s = rawS;
      for (let ai = 0; ai < this.archSList.length; ai++) {
        const archS = this.archSList[ai];
        if (s >= archS - 6 && s <= archS + 20) {
          s = archS + 24;
        }
      }
      if (s >= this.finishS - 24) continue;
      const smp = this.sampleAtS(s);
      const side = kind === "mountain" ? -1 : posterIndex % 2 === 0 ? -1 : 1;
      const pos = smp.position.clone().addScaledVector(smp.right, side * baseDist);
      const baseYaw = Math.atan2(-smp.tangent.x, -smp.tangent.z);
      const yaw = baseYaw + (side < 0 ? tiltAngle : -tiltAngle);
      if (!this.isClearOfTrack(pos.x, pos.z, 3.15, 0.85)) continue;
      const localRightX = Math.cos(yaw);
      const localRightZ = -Math.sin(yaw);
      const innerSign = -side;
      const innerX = pos.x + localRightX * (innerSign * frameW * 0.52);
      const innerZ = pos.z + localRightZ * (innerSign * frameW * 0.52);
      if (this.minTrackDistanceXZ(innerX, innerZ).dist < minInnerClear) continue;
      const outerX = pos.x - localRightX * (innerSign * frameW * 0.52);
      const outerZ = pos.z - localRightZ * (innerSign * frameW * 0.52);
      if (this.minTrackDistanceXZ(outerX, outerZ).dist < minInnerClear) continue;
      const idx = posterIndex % posters.length;
      const poster = posters[idx];
      posterIndex++;
      this.placedBillboards.push({
        s,
        side,
        x: pos.x,
        z: pos.z,
        baseDist,
        innerDist,
        outerDist,
        halfSpan
      });
      const stand = new THREE3.Group();
      stand.name = `Billboard_${poster.id}_${posterIndex}`;
      let yAdjust = 0;
      if (kind === "forest") yAdjust = 0.35;
      else if (kind === "city") yAdjust = 0.22;
      else if (kind === "overbridge") yAdjust = 0.25;
      else if (kind === "mountain") {
        const segIdx = s / this.totalLength * terrainSegs;
        const h1 = 5.2 + Math.sin(segIdx * 0.7) * 1.4;
        const h2 = 16.5 + Math.cos(segIdx * 0.31) * 4.2;
        const tCliff = Math.max(0, (outerDist - this.roadHalfWidth - 5.8) / (19.5 - 5.8));
        const cliffOuterY = h1 + tCliff * (h2 - h1);
        const frameBottomLocalY = boardCenterY - frameH * 0.5;
        yAdjust = Math.max(2.6, cliffOuterY - frameBottomLocalY + 0.65);
      } else if (kind === "coastal") yAdjust = side < 0 ? 0.3 : -0.25;
      stand.position.set(pos.x, pos.y + yAdjust, pos.z);
      stand.rotation.y = yaw;
      if (isOverbridge) {
        const inwardDir = -side;
        const armA = new THREE3.Mesh(cantArmGeo, legMat);
        armA.position.set(inwardDir * 2.1, 2.25, 0);
        stand.add(armA);
        const strutA = new THREE3.Mesh(cantStrutGeo, darkMetalMat);
        strutA.position.set(inwardDir * 2.1, 0.95, 0);
        strutA.rotation.z = inwardDir * -0.58;
        stand.add(strutA);
        for (const lx of [-1.75, 1.75]) {
          const post = new THREE3.Mesh(legGeo, legMat);
          post.scale.set(0.85, 0.52, 0.85);
          post.position.set(lx, 2.35, -0.14);
          stand.add(post);
        }
      } else {
        for (const lx of [-1.95, 1.95]) {
          const leg = new THREE3.Mesh(legGeo, legMat);
          if (kind === "mountain") {
            leg.scale.y = 1.85;
            leg.position.set(lx, -1.55, -0.12);
          } else {
            leg.position.set(lx, 0.25, -0.12);
          }
          leg.castShadow = true;
          stand.add(leg);
          if (kind !== "mountain") {
            const foot = new THREE3.Mesh(footGeo, darkMetalMat);
            foot.position.set(lx, 0.12, -0.12);
            stand.add(foot);
          }
        }
      }
      const frame = new THREE3.Mesh(frameBoxGeo, frameMats[idx]);
      frame.position.set(0, boardCenterY, 0);
      frame.castShadow = true;
      stand.add(frame);
      const frontFace = new THREE3.Mesh(posterFaceGeo, posterMats[idx]);
      frontFace.position.set(0, boardCenterY, 0.155);
      stand.add(frontFace);
      const backBrace = new THREE3.Mesh(backBraceGeo, darkMetalMat);
      backBrace.position.set(0, boardCenterY, -0.18);
      stand.add(backBrace);
      for (const lx of [-1.9, 0, 1.9]) {
        const arm = new THREE3.Mesh(lampArmGeo, darkMetalMat);
        arm.position.set(lx, boardCenterY + frameH * 0.5 + 0.08, 0.32);
        stand.add(arm);
        const lamp = new THREE3.Mesh(lampHeadGeo, bulbMat);
        lamp.position.set(lx, boardCenterY + frameH * 0.5 + 0.02, 0.64);
        lamp.rotation.x = 0.35;
        stand.add(lamp);
      }
      const topperMesh = new THREE3.Mesh(
        topperGeos[poster.topper],
        poster.topper === "flag" ? flagFinMat : accentMats[idx]
      );
      const topperSide = side < 0 ? 1 : -1;
      topperMesh.position.set(topperSide * (frameW * 0.34), boardCenterY + frameH * 0.5 + 0.62, 0.08);
      topperMesh.rotation.z = topperSide * -0.18;
      stand.add(topperMesh);
      this.group.add(stand);
    }
  }
  buildRamps(rampTemplate) {
    for (const def of this.level.ramps) {
      const s = def.t * this.finishS;
      const smp = this.sampleAtS(s);
      const pos = smp.position.clone().addScaledVector(smp.right, def.offset);
      const mesh = rampTemplate.clone(true);
      mesh.position.copy(pos);
      mesh.rotation.y = Math.atan2(-smp.tangent.x, -smp.tangent.z);
      this.group.add(mesh);
      this.ramps.push({
        def,
        s,
        offset: def.offset,
        halfWidth: 1.95,
        length: 4.2,
        height: 1.15
      });
    }
  }
  buildHazards() {
    if (this.level.hazards.length === 0) return;
    const isNight = Boolean(this.level.isNightBiome);
    const coneGeo = this.trackGeo(new THREE3.ConeGeometry(0.28, 0.78, 7));
    const coneBaseGeo = this.trackGeo(new THREE3.BoxGeometry(0.58, 0.08, 0.58));
    const coneBandGeo = this.trackGeo(new THREE3.CylinderGeometry(0.14, 0.21, 0.18, 7));
    const coneOrangeMat = this.trackMat(
      new THREE3.MeshStandardMaterial({
        color: 16736793,
        emissive: isNight ? 16729344 : 2230272,
        emissiveIntensity: isNight ? 0.45 : 0.15,
        roughness: 0.45,
        flatShading: true
      })
    );
    const whiteStripeMat = this.trackMat(
      new THREE3.MeshStandardMaterial({
        color: 16777215,
        emissive: 14412542,
        emissiveIntensity: 0.25,
        roughness: 0.35
      })
    );
    const darkBaseMat = this.trackMat(
      new THREE3.MeshStandardMaterial({ color: 2501432, roughness: 0.85, flatShading: true })
    );
    const mudGeo = this.trackGeo(new THREE3.CylinderGeometry(1.55, 1.65, 0.06, 10));
    const mudMat = this.trackMat(
      new THREE3.MeshStandardMaterial({
        color: 6044706,
        roughness: 0.22,
        metalness: 0.12,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        flatShading: true
      })
    );
    const barrierBoardGeo = this.trackGeo(new THREE3.BoxGeometry(3, 0.72, 0.32));
    const barrierBaseGeo = this.trackGeo(new THREE3.BoxGeometry(3.1, 0.34, 0.56));
    const barrierLegGeo = this.trackGeo(new THREE3.BoxGeometry(0.22, 1.15, 0.42));
    const barrierLightGeo = this.trackGeo(new THREE3.SphereGeometry(0.14, 8, 6));
    const barrierStripeTex = this.trackTex(this.createHazardStripeTexture());
    const barrierMat = this.trackMat(
      new THREE3.MeshStandardMaterial({
        map: barrierStripeTex,
        emissive: 4460568,
        emissiveIntensity: 0.32,
        roughness: 0.5
      })
    );
    const amberBeaconMat = this.trackMat(
      new THREE3.MeshStandardMaterial({
        color: 16760331,
        emissive: 16752412,
        emissiveIntensity: 1.4,
        roughness: 0.2
      })
    );
    const moverBodyGeo = this.trackGeo(new THREE3.CylinderGeometry(0.55, 0.62, 0.85, 8));
    const moverCapGeo = this.trackGeo(new THREE3.SphereGeometry(0.22, 8, 6));
    const moverMat = this.trackMat(
      new THREE3.MeshStandardMaterial({
        color: 16761856,
        emissive: 16743168,
        emissiveIntensity: 0.35,
        roughness: 0.35,
        flatShading: true
      })
    );
    const beaconMat = this.trackMat(
      new THREE3.MeshStandardMaterial({
        color: 16723285,
        emissive: 16723285,
        emissiveIntensity: 0.95,
        roughness: 0.25
      })
    );
    for (const def of this.level.hazards) {
      const s = def.t * this.finishS;
      const smp = this.sampleAtS(s);
      const yaw = Math.atan2(-smp.tangent.x, -smp.tangent.z);
      const root = new THREE3.Group();
      root.position.copy(smp.position).addScaledVector(smp.right, def.offset);
      root.rotation.y = yaw;
      if (def.type === "cone") {
        for (const dx of [-0.46, 0.46]) {
          const cGroup = new THREE3.Group();
          cGroup.position.set(dx, 0, 0);
          const base = new THREE3.Mesh(coneBaseGeo, darkBaseMat);
          base.position.y = 0.04;
          const body = new THREE3.Mesh(coneGeo, coneOrangeMat);
          body.position.y = 0.42;
          body.castShadow = true;
          const band = new THREE3.Mesh(coneBandGeo, whiteStripeMat);
          band.position.y = 0.46;
          cGroup.add(base, body, band);
          root.add(cGroup);
        }
      } else if (def.type === "mud") {
        const patch = new THREE3.Mesh(mudGeo, mudMat);
        patch.scale.set(1, 1, 1.65);
        patch.position.y = 0.04;
        patch.receiveShadow = true;
        root.add(patch);
      } else if (def.type === "barrier") {
        const baseBlock = new THREE3.Mesh(barrierBaseGeo, darkBaseMat);
        baseBlock.position.y = 0.17;
        baseBlock.castShadow = true;
        const board = new THREE3.Mesh(barrierBoardGeo, barrierMat);
        board.position.y = 0.88;
        board.castShadow = true;
        const legL = new THREE3.Mesh(barrierLegGeo, darkBaseMat);
        legL.position.set(-1.26, 0.58, 0);
        legL.castShadow = true;
        const legR = new THREE3.Mesh(barrierLegGeo, darkBaseMat);
        legR.position.set(1.26, 0.58, 0);
        legR.castShadow = true;
        const lampL = new THREE3.Mesh(barrierLightGeo, amberBeaconMat);
        lampL.position.set(-1.26, 1.32, 0);
        const lampR = new THREE3.Mesh(barrierLightGeo, amberBeaconMat);
        lampR.position.set(1.26, 1.32, 0);
        root.add(baseBlock, board, legL, legR, lampL, lampR);
      } else {
        const drum = new THREE3.Mesh(moverBodyGeo, moverMat);
        drum.position.y = 0.45;
        drum.castShadow = true;
        const band = new THREE3.Mesh(coneBandGeo, darkBaseMat);
        band.scale.set(2.9, 1.2, 2.9);
        band.position.y = 0.45;
        const beacon = new THREE3.Mesh(moverCapGeo, beaconMat);
        beacon.position.y = 0.96;
        root.add(drum, band, beacon);
      }
      this.group.add(root);
      this.hazards.push({
        def,
        s,
        baseOffset: def.offset,
        currentOffset: def.offset,
        halfWidth: def.halfWidth,
        halfLength: def.halfLength,
        clearHeight: def.clearHeight,
        mesh: root,
        sample: smp
      });
    }
  }
  buildTrafficCars(carTemplate, truckTemplate) {
    const count = this.level.trafficCount;
    if (count <= 0) return;
    this.carBeamMat = this.trackMat(createLightBeamMaterial(16774604, 0.26));
    this.carPoolMat = this.trackMat(createRoadLightPoolMaterial(16773818, 0.3));
    const beamLen = 9.5;
    const beamGeo = this.trackGeo(new THREE3.ConeGeometry(1.55, beamLen, 12, 1, true));
    beamGeo.translate(0, -beamLen * 0.5, 0);
    beamGeo.rotateX(-Math.PI / 2);
    const poolGeo = this.trackGeo(new THREE3.PlaneGeometry(4.4, 9.5));
    poolGeo.rotateX(-Math.PI / 2);
    const laneSpan = Math.max(2.6, this.roadHalfWidth - 2.1);
    const lanes = [-laneSpan * 0.72, 0, laneSpan * 0.72];
    const bodyMatCache = /* @__PURE__ */ new Map();
    const truckCabMatCache = /* @__PURE__ */ new Map();
    const truckStripeMatCache = /* @__PURE__ */ new Map();
    const usableSpan = Math.max(200, this.finishS - 95);
    for (let i = 0; i < count; i++) {
      const s = 68 + (i + 0.5) / count * usableSpan;
      const laneIdx = i % lanes.length;
      const laneOffset = lanes[laneIdx];
      const direction = laneIdx === 0 ? -1 : 1;
      const isTruck = i % 3 === 1;
      const trafficScale = 1 + Math.min(1, (this.level.id - 1) / 499) * 0.38;
      const baseSpeed = isTruck ? direction === 1 ? 8.6 + i % 3 * 1.1 : 9.8 + i % 3 * 1.2 : direction === 1 ? 10 + i % 4 * 1.4 : 11.5 + i % 3 * 1.8;
      const speed = baseSpeed * trafficScale;
      const root = new THREE3.Group();
      const vehicleMesh = (isTruck ? truckTemplate : carTemplate).clone(true);
      if (isTruck) {
        const cabHex = TRUCK_CAB_COLORS[(i + this.level.id) % TRUCK_CAB_COLORS.length];
        const stripeHex = TRUCK_STRIPE_COLORS[(i + this.level.id) % TRUCK_STRIPE_COLORS.length];
        vehicleMesh.traverse((child) => {
          if (child instanceof THREE3.Mesh) {
            child.castShadow = i < 8;
            child.receiveShadow = false;
            if (child.material instanceof THREE3.MeshStandardMaterial) {
              if (child.material.name === "TruckCabMat") {
                let m = truckCabMatCache.get(cabHex);
                if (!m) {
                  m = this.trackMat(child.material.clone());
                  m.color.setHex(cabHex);
                  truckCabMatCache.set(cabHex, m);
                }
                child.material = m;
              } else if (child.material.name === "TruckStripeMat") {
                let m = truckStripeMatCache.get(stripeHex);
                if (!m) {
                  m = this.trackMat(child.material.clone());
                  m.color.setHex(stripeHex);
                  truckStripeMatCache.set(stripeHex, m);
                }
                child.material = m;
              }
            }
          }
        });
      } else {
        const paintHex = CAR_COLORS[(i + this.level.id) % CAR_COLORS.length];
        vehicleMesh.traverse((child) => {
          if (child instanceof THREE3.Mesh) {
            child.castShadow = i < 8;
            child.receiveShadow = false;
            if (child.material instanceof THREE3.MeshStandardMaterial && child.material.name === "CarBodyMat") {
              let m = bodyMatCache.get(paintHex);
              if (!m) {
                m = this.trackMat(child.material.clone());
                m.color.setHex(paintHex);
                bodyMatCache.set(paintHex, m);
              }
              child.material = m;
            }
          }
        });
      }
      root.add(vehicleMesh);
      const hxSpan = isTruck ? 0.78 : 0.66;
      const headY = isTruck ? 0.9 : 0.72;
      const headZ = isTruck ? -3.22 : -2.1;
      for (const hx of [-hxSpan, hxSpan]) {
        const cone = new THREE3.Mesh(beamGeo, this.carBeamMat);
        cone.position.set(hx, headY, headZ);
        cone.rotation.x = -0.07;
        if (isTruck) cone.scale.set(1.12, 1.12, 1.12);
        root.add(cone);
      }
      const pool = new THREE3.Mesh(poolGeo, this.carPoolMat);
      pool.position.set(0, 0.08, isTruck ? -7.8 : -6.4);
      if (isTruck) pool.scale.set(1.15, 1, 1.1);
      root.add(pool);
      this.group.add(root);
      const inst = {
        vehicleType: isTruck ? "truck" : "car",
        s,
        laneOffset,
        speed,
        direction,
        halfWidth: isTruck ? 1.18 : 1.02,
        halfLength: isTruck ? 3.3 : 2.15,
        clearHeight: isTruck ? 3.15 : 1.55,
        frontZ: isTruck ? 3.3 : 2.2,
        mesh: root,
        hitCooldown: 0
      };
      this.syncCarTransform(inst);
      this.cars.push(inst);
    }
  }
  syncCarTransform(car) {
    const smp = this.sampleAtS(car.s, this.tmpSample);
    car.mesh.position.copy(smp.position).addScaledVector(smp.right, car.laneOffset);
    const yaw = Math.atan2(-smp.tangent.x, -smp.tangent.z) + (car.direction === -1 ? Math.PI : 0);
    const pitch = Math.asin(Math.max(-0.45, Math.min(0.45, smp.tangent.y))) * car.direction;
    car.mesh.rotation.set(pitch, yaw, 0, "YXZ");
  }
  updateTraffic(dt) {
    const minS = 38;
    const maxS = this.finishS - 22;
    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i];
      if (c.hitCooldown > 0) c.hitCooldown = Math.max(0, c.hitCooldown - dt);
      c.s += c.direction * c.speed * dt;
      if (c.s > maxS) c.s = minS;
      else if (c.s < minS) c.s = maxS;
      this.syncCarTransform(c);
    }
  }
  createHazardStripeTexture() {
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, 256, 64);
    ctx.fillStyle = "#ff2a4b";
    for (let x = -64; x < 320; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 64);
      ctx.lineTo(x + 24, 64);
      ctx.lineTo(x + 56, 0);
      ctx.lineTo(x + 32, 0);
      ctx.closePath();
      ctx.fill();
    }
    const tex = new THREE3.CanvasTexture(canvas);
    tex.colorSpace = THREE3.SRGBColorSpace;
    return tex;
  }
  buildCashBundles(cashTemplate) {
    for (const def of this.level.cashBundles) {
      const s = def.t * this.finishS;
      const smp = this.sampleAtS(s);
      const pos = smp.position.clone().addScaledVector(smp.right, def.offset);
      pos.y += def.height;
      const mesh = cashTemplate.clone(true);
      mesh.position.copy(pos);
      mesh.scale.setScalar(1.15);
      this.group.add(mesh);
      this.cashItems.push({
        def,
        s,
        offset: def.offset,
        height: def.height,
        value: def.value,
        collected: false,
        mesh,
        baseY: pos.y
      });
    }
  }
  updateVisuals(time, dt = 0) {
    this.waterUniforms.uTime.value = time;
    if (dt > 0 && this.cars.length > 0) {
      this.updateTraffic(dt);
    }
    for (let i = 0; i < this.cashItems.length; i++) {
      const item = this.cashItems[i];
      if (!item.collected) {
        item.mesh.rotation.y = time * 2.6 + i * 0.6;
        item.mesh.position.y = item.baseY + Math.sin(time * 3.4 + i) * 0.16;
      }
    }
    for (let i = 0; i < this.hazards.length; i++) {
      const h = this.hazards[i];
      if (h.def.type === "mover") {
        const range = h.def.sweepRange ?? 2.2;
        const speed = h.def.sweepSpeed ?? 1.8;
        const phase = h.def.phase ?? 0;
        h.currentOffset = h.baseOffset + Math.sin(time * speed + phase) * range;
        h.mesh.position.copy(h.sample.position).addScaledVector(h.sample.right, h.currentOffset);
        h.mesh.rotation.y = time * 2.2;
      }
    }
  }
  dispose() {
    for (const g of this.ownedGeometries) g.dispose();
    for (const m of this.ownedMaterials) m.dispose();
    for (const t of this.ownedTextures) t.dispose();
  }
};

// src/racer.ts
import * as THREE4 from "three";
var TRICK_NAMES = ["360 SPIN!", "TAILWHIP!", "BARSPIN!", "SUPERMAN!"];
var CRASH_FALL_DUR = 0.45;
var CRASH_DOWN_DUR = 0.5;
var CRASH_STAND_DUR = 0.58;
var CRASH_REMOUNT_DUR = 0.52;
function smoothstep(t) {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}
function easeOutQuad(t) {
  const c = Math.max(0, Math.min(1, t));
  return 1 - (1 - c) * (1 - c);
}
function createContactShadowMaterial() {
  return new THREE4.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    uniforms: { uOpacity: { value: 0.44 } },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        p.x *= 1.5;
        float d = length(p);
        float alpha = (1.0 - smoothstep(0.18, 1.0, d)) * uOpacity;
        gl_FragColor = vec4(0.05, 0.06, 0.12, alpha);
      }
    `
  });
}
var sharedShadowGeo = new THREE4.PlaneGeometry(1.1, 2);
sharedShadowGeo.rotateX(-Math.PI / 2);
var BIKE_BEAM_LEN = 7.2;
var sharedTorchBeamGeo = new THREE4.ConeGeometry(1.22, BIKE_BEAM_LEN, 12, 1, true);
sharedTorchBeamGeo.translate(0, -BIKE_BEAM_LEN * 0.5, 0);
sharedTorchBeamGeo.rotateX(-Math.PI / 2);
var sharedTorchPoolGeo = new THREE4.PlaneGeometry(2.6, 6.8);
sharedTorchPoolGeo.rotateX(-Math.PI / 2);
var Racer = class {
  constructor(name, isPlayer, template, colors, profile = null, role = isPlayer ? "p1" : "bot", castShadows = true) {
    __publicField(this, "name");
    __publicField(this, "isPlayer");
    __publicField(this, "role");
    __publicField(this, "profile");
    __publicField(this, "root");
    __publicField(this, "bikeTiltGroup");
    __publicField(this, "trickGroup");
    __publicField(this, "riderCrashGroup");
    __publicField(this, "model");
    __publicField(this, "shadowMesh");
    __publicField(this, "shadowMat");
    __publicField(this, "torchBeamMat");
    __publicField(this, "torchPoolMat");
    __publicField(this, "torchPoolMesh");
    // Articulated rig nodes
    __publicField(this, "frontWheel", null);
    __publicField(this, "rearWheel", null);
    __publicField(this, "handlebars", null);
    __publicField(this, "crank", null);
    __publicField(this, "riderBody", null);
    __publicField(this, "riderOriginalParent", null);
    __publicField(this, "riderRestPos", new THREE4.Vector3());
    __publicField(this, "riderRestRot", new THREE4.Euler());
    __publicField(this, "torsoRestRotX", 0);
    __publicField(this, "leftThigh", null);
    __publicField(this, "leftCalf", null);
    __publicField(this, "rightThigh", null);
    __publicField(this, "rightCalf", null);
    __publicField(this, "ponytail", null);
    __publicField(this, "torso", null);
    __publicField(this, "highlightMats", []);
    // Physics state along spline
    __publicField(this, "s", 8);
    __publicField(this, "lateral", 0);
    __publicField(this, "speed", 0);
    __publicField(this, "lateralVel", 0);
    __publicField(this, "airHeight", 0);
    __publicField(this, "vy", 0);
    __publicField(this, "airborne", false);
    __publicField(this, "steerAngle", 0);
    __publicField(this, "leanAngle", 0);
    /** Bicycle yaw angle relative to track tangent in XZ (+right, -left). Preserves world heading on curves for players. */
    __publicField(this, "headingOffset", 0);
    __publicField(this, "boostTimer", 0);
    __publicField(this, "hitCooldown", 0);
    __publicField(this, "edgeHitCooldown", 0);
    __publicField(this, "barrierStopTimer", 0);
    __publicField(this, "mudSfxCooldown", 0);
    __publicField(this, "bumpCooldown", 0);
    __publicField(this, "finished", false);
    __publicField(this, "finishTime", 0);
    // Cyclist collision fall & recovery state
    __publicField(this, "crashPhase", "none");
    __publicField(this, "crashTimer", 0);
    __publicField(this, "crashSide", 1);
    __publicField(this, "recoveryInvuln", 0);
    __publicField(this, "bikeCrashRoll", 0);
    __publicField(this, "bikeCrashX", 0);
    __publicField(this, "bikeCrashY", 0);
    // Animation & tricks
    __publicField(this, "wheelRot", 0);
    __publicField(this, "pedalPhase", 0);
    __publicField(this, "trickTimer", 0);
    __publicField(this, "trickDuration", 0.55);
    __publicField(this, "trickType", 0);
    __publicField(this, "tricksDoneInJump", 0);
    __publicField(this, "wasOnRamp", false);
    __publicField(this, "lastRampLaunch", 0);
    __publicField(this, "aiLaneTarget", 0);
    __publicField(this, "aiLaneTimer", 1.5);
    __publicField(this, "aiNoisePhase", 0);
    __publicField(this, "tmpSample", {
      position: new THREE4.Vector3(),
      tangent: new THREE4.Vector3(),
      right: new THREE4.Vector3(),
      up: new THREE4.Vector3()
    });
    this.name = name;
    this.isPlayer = isPlayer;
    this.role = role;
    this.profile = profile;
    this.aiNoisePhase = Math.random() * Math.PI * 2;
    this.root = new THREE4.Group();
    this.bikeTiltGroup = new THREE4.Group();
    this.trickGroup = new THREE4.Group();
    this.riderCrashGroup = new THREE4.Group();
    this.root.add(this.bikeTiltGroup);
    this.root.add(this.riderCrashGroup);
    this.bikeTiltGroup.add(this.trickGroup);
    this.model = template.clone(true);
    this.applyColors(colors, castShadows);
    this.trickGroup.add(this.model);
    this.frontWheel = this.model.getObjectByName("FrontWheel") ?? null;
    this.rearWheel = this.model.getObjectByName("RearWheel") ?? null;
    this.handlebars = this.model.getObjectByName("Handlebars") ?? null;
    this.crank = this.model.getObjectByName("Crank") ?? null;
    this.riderBody = this.model.getObjectByName("RiderBody") ?? null;
    this.leftThigh = this.model.getObjectByName("LeftThigh") ?? null;
    this.leftCalf = this.model.getObjectByName("LeftCalf") ?? null;
    this.rightThigh = this.model.getObjectByName("RightThigh") ?? null;
    this.rightCalf = this.model.getObjectByName("RightCalf") ?? null;
    this.ponytail = this.model.getObjectByName("Ponytail") ?? null;
    this.torso = this.model.getObjectByName("Torso") ?? null;
    if (this.riderBody) {
      this.riderOriginalParent = this.riderBody.parent;
      this.riderRestPos.copy(this.riderBody.position);
      this.riderRestRot.copy(this.riderBody.rotation);
    }
    if (this.torso) {
      this.torsoRestRotX = this.torso.rotation.x;
    }
    this.torchBeamMat = createLightBeamMaterial(16774600, isPlayer ? 0.3 : 0.22);
    const beamMesh = new THREE4.Mesh(sharedTorchBeamGeo, this.torchBeamMat);
    const torchAnchor = this.model.getObjectByName("BikeTorch") ?? this.handlebars ?? this.trickGroup;
    if (torchAnchor === this.model.getObjectByName("BikeTorch")) {
      beamMesh.position.set(0, 0, -0.1);
      beamMesh.rotation.x = -0.11;
    } else if (torchAnchor === this.handlebars) {
      beamMesh.position.set(0, 0.13, -0.19);
      beamMesh.rotation.x = -0.11;
    } else {
      beamMesh.position.set(0, 1.03, -0.56);
      beamMesh.rotation.x = -0.11;
    }
    torchAnchor.add(beamMesh);
    this.torchPoolMat = createRoadLightPoolMaterial(16773301, isPlayer ? 0.32 : 0.22);
    this.torchPoolMesh = new THREE4.Mesh(sharedTorchPoolGeo, this.torchPoolMat);
    this.torchPoolMesh.position.set(0, 0.07, -4.4);
    this.root.add(this.torchPoolMesh);
    this.shadowMat = createContactShadowMaterial();
    this.shadowMesh = new THREE4.Mesh(sharedShadowGeo, this.shadowMat);
    this.shadowMesh.position.y = 0.04;
    this.root.add(this.shadowMesh);
  }
  setTorchIntensity(factor) {
    const f = Math.max(0.25, Math.min(1.8, factor));
    const baseBeam = this.isPlayer ? 0.26 : 0.19;
    const basePool = this.isPlayer ? 0.3 : 0.2;
    this.torchBeamMat.uniforms.uIntensity.value = baseBeam * f;
    this.torchPoolMat.uniforms.uIntensity.value = basePool * f;
  }
  applyBikeStyle(style) {
    this.model.traverse((obj) => {
      if (obj instanceof THREE4.Mesh && obj.material instanceof THREE4.MeshStandardMaterial) {
        if (obj.material.name === "BikeFrameMat") {
          obj.material.color.set(style.frameColor);
        } else if (obj.material.name === "BikeAccentMat") {
          obj.material.color.set(style.accentColor);
        }
      }
    });
  }
  applyColors(colors, castShadows) {
    const colorMap = {
      BikeFrameMat: colors.frameColor,
      BikeAccentMat: colors.accentColor,
      ShirtMat: colors.shirtColor,
      ShortsMat: colors.shortsColor,
      HelmetMat: colors.helmetColor,
      HairMat: colors.hairColor,
      SkinMat: colors.skinColor
    };
    const clonedMats = /* @__PURE__ */ new Map();
    this.highlightMats = [];
    this.model.traverse((obj) => {
      if (obj instanceof THREE4.Mesh) {
        obj.castShadow = castShadows;
        obj.receiveShadow = false;
        if (obj.material instanceof THREE4.MeshStandardMaterial) {
          const name = obj.material.name;
          if (colorMap[name]) {
            let mat = clonedMats.get(name);
            if (!mat) {
              mat = obj.material.clone();
              mat.color.set(colorMap[name]);
              clonedMats.set(name, mat);
              if (name === "ShirtMat" || name === "BikeFrameMat" || name === "HelmetMat") {
                this.highlightMats.push(mat);
              }
            }
            obj.material = mat;
          }
        }
      }
    });
  }
  restoreRiderToBike() {
    if (this.riderBody && this.riderOriginalParent && this.riderBody.parent !== this.riderOriginalParent) {
      this.riderOriginalParent.add(this.riderBody);
      this.riderBody.position.copy(this.riderRestPos);
      this.riderBody.rotation.copy(this.riderRestRot);
    }
    this.riderCrashGroup.position.set(0, 0, 0);
    this.riderCrashGroup.rotation.set(0, 0, 0);
    if (this.torso) {
      this.torso.rotation.x = this.torsoRestRotX;
    }
    this.bikeCrashRoll = 0;
    this.bikeCrashX = 0;
    this.bikeCrashY = 0;
  }
  triggerCrash(side) {
    if (this.crashPhase !== "none" || this.recoveryInvuln > 0) return;
    this.crashPhase = "falling";
    this.crashTimer = 0;
    this.crashSide = side;
    this.boostTimer = 0;
    this.trickTimer = 0;
    this.trickGroup.rotation.set(0, 0, 0);
    this.airborne = false;
    this.airHeight = 0;
    this.vy = 0;
    this.wasOnRamp = false;
    this.headingOffset = 0;
    this.lateralVel = side * 3.8;
    if (this.riderBody && this.riderBody.parent !== this.riderCrashGroup) {
      this.riderCrashGroup.add(this.riderBody);
      this.riderBody.position.set(0, 0, 0);
      this.riderBody.rotation.set(0, 0, 0);
      this.riderCrashGroup.position.copy(this.riderRestPos);
      this.riderCrashGroup.rotation.copy(this.riderRestRot);
    }
  }
  getTrackBoundaryLimit(track) {
    return Math.max(1, track.roadHalfWidth - 0.55);
  }
  clampToTrackBoundary(track, bounce = 0.32) {
    const limit = this.getTrackBoundaryLimit(track);
    if (this.lateral < -limit) {
      this.lateral = -limit;
      if (this.lateralVel < 0) {
        this.lateralVel = Math.min(2.4, -this.lateralVel * bounce);
      }
    } else if (this.lateral > limit) {
      this.lateral = limit;
      if (this.lateralVel > 0) {
        this.lateralVel = Math.max(-2.4, -this.lateralVel * bounce);
      }
    }
  }
  updateCrashSequence(dt, track, onRemount) {
    this.crashTimer += dt;
    if (this.crashPhase === "falling") {
      this.speed = Math.max(0, this.speed * Math.max(0, 1 - 4.8 * dt));
      this.s = Math.min(track.totalLength - 4, this.s + this.speed * dt);
      this.lateralVel *= Math.max(0, 1 - 5.5 * dt);
      this.lateral += this.lateralVel * dt;
      this.clampToTrackBoundary(track, 0.25);
      const t = Math.min(1, this.crashTimer / CRASH_FALL_DUR);
      const e = easeOutQuad(t);
      const s = this.crashSide;
      this.bikeCrashRoll = -s * 1.38 * e;
      this.bikeCrashX = -s * 0.35 * e;
      this.bikeCrashY = 0.24 * e;
      const hopArc = Math.sin(t * Math.PI) * 0.42;
      this.riderCrashGroup.position.set(
        this.riderRestPos.x + s * 1.05 * e,
        this.riderRestPos.y * (1 - e) + 0.24 * e + hopArc,
        this.riderRestPos.z + 0.15 * e
      );
      this.riderCrashGroup.rotation.set(0.45 * e, s * 0.35 * e, -s * 1.48 * e);
      if (this.leftThigh && this.rightThigh && this.leftCalf && this.rightCalf) {
        this.leftThigh.rotation.x = 0.4 + 0.5 * e;
        this.rightThigh.rotation.x = -0.35 * e;
        this.leftCalf.rotation.x = -0.7 * e;
        this.rightCalf.rotation.x = -0.3 * e;
      }
      if (this.crashTimer >= CRASH_FALL_DUR) {
        this.crashPhase = "down";
        this.crashTimer = 0;
        this.speed = 0;
        this.lateralVel = 0;
      }
    } else if (this.crashPhase === "down") {
      const t = Math.min(1, this.crashTimer / CRASH_DOWN_DUR);
      const s = this.crashSide;
      this.bikeCrashRoll = -s * 1.38;
      this.bikeCrashX = -s * 0.35;
      this.bikeCrashY = 0.24;
      const stir = Math.sin(t * Math.PI * 2) * 0.08;
      this.riderCrashGroup.position.set(this.riderRestPos.x + s * 1.05, 0.24 + Math.abs(stir) * 0.3, this.riderRestPos.z + 0.15);
      this.riderCrashGroup.rotation.set(0.45 + stir, s * 0.35, -s * 1.48 + stir * 0.8);
      if (this.crashTimer >= CRASH_DOWN_DUR) {
        this.crashPhase = "standing";
        this.crashTimer = 0;
      }
    } else if (this.crashPhase === "standing") {
      const t = smoothstep(this.crashTimer / CRASH_STAND_DUR);
      const s = this.crashSide;
      this.riderCrashGroup.position.set(
        this.riderRestPos.x + s * (1.05 - 0.32 * t),
        0.24 + (0.94 - 0.24) * t,
        this.riderRestPos.z + 0.15 * (1 - t)
      );
      this.riderCrashGroup.rotation.set(
        0.45 * (1 - t),
        s * 0.35 * (1 - t),
        -s * 1.48 * (1 - t)
      );
      if (this.torso) {
        this.torso.rotation.x = this.torsoRestRotX * (1 - t) + 0.05 * t;
      }
      if (this.leftThigh && this.rightThigh && this.leftCalf && this.rightCalf) {
        this.leftThigh.rotation.x = 0.9 * (1 - t);
        this.rightThigh.rotation.x = -0.35 * (1 - t);
        this.leftCalf.rotation.x = -0.7 * (1 - t);
        this.rightCalf.rotation.x = -0.3 * (1 - t);
      }
      const lift = smoothstep(Math.max(0, (t - 0.35) / 0.65));
      this.bikeCrashRoll = -s * (1.38 - 0.78 * lift);
      this.bikeCrashX = -s * (0.35 - 0.2 * lift);
      this.bikeCrashY = 0.24 * (1 - lift * 0.6);
      if (this.crashTimer >= CRASH_STAND_DUR) {
        this.crashPhase = "remounting";
        this.crashTimer = 0;
      }
    } else if (this.crashPhase === "remounting") {
      const t = smoothstep(this.crashTimer / CRASH_REMOUNT_DUR);
      const s = this.crashSide;
      this.bikeCrashRoll = -s * 0.6 * (1 - t);
      this.bikeCrashX = -s * 0.15 * (1 - t);
      this.bikeCrashY = 0.096 * (1 - t);
      const mountArc = Math.sin(t * Math.PI) * 0.24;
      this.riderCrashGroup.position.set(
        this.riderRestPos.x + s * 0.73 * (1 - t),
        0.94 + (this.riderRestPos.y - 0.94) * t + mountArc,
        this.riderRestPos.z
      );
      this.riderCrashGroup.rotation.set(0, 0, -s * 0.22 * Math.sin(t * Math.PI));
      if (this.torso) {
        this.torso.rotation.x = 0.05 * (1 - t) + this.torsoRestRotX * t;
      }
      if (this.leftThigh && this.rightThigh && this.leftCalf && this.rightCalf) {
        this.leftThigh.rotation.x = 0.25 * t;
        this.rightThigh.rotation.x = 0.25 * t;
        this.leftCalf.rotation.x = -0.35 * t;
        this.rightCalf.rotation.x = -0.35 * t;
      }
      if (this.crashTimer >= CRASH_REMOUNT_DUR) {
        this.crashPhase = "none";
        this.crashTimer = 0;
        this.recoveryInvuln = 1.9;
        this.speed = Math.max(this.speed, 7.5);
        this.restoreRiderToBike();
        onRemount?.();
      }
    }
  }
  updateInvulnVisual(dt) {
    if (this.recoveryInvuln > 0) {
      this.recoveryInvuln = Math.max(0, this.recoveryInvuln - dt);
      const pulse = this.recoveryInvuln > 0 ? (Math.sin(this.recoveryInvuln * 22) * 0.5 + 0.5) * 0.45 : 0;
      for (const mat of this.highlightMats) {
        mat.emissive.setHex(16769126);
        mat.emissiveIntensity = pulse;
      }
    } else if (this.highlightMats.length > 0 && this.highlightMats[0].emissiveIntensity > 0) {
      for (const mat of this.highlightMats) {
        mat.emissiveIntensity = 0;
      }
    }
  }
  resetForRace(startS, startLateral, track) {
    this.restoreRiderToBike();
    this.crashPhase = "none";
    this.crashTimer = 0;
    this.recoveryInvuln = 0;
    this.bumpCooldown = 0;
    this.updateInvulnVisual(0);
    this.s = startS;
    const bound = this.getTrackBoundaryLimit(track);
    this.lateral = Math.max(-bound, Math.min(bound, startLateral));
    const maxLat = Math.max(1, bound - 0.55);
    this.aiLaneTarget = Math.max(-maxLat, Math.min(maxLat, this.profile?.preferredLane ?? this.lateral));
    this.speed = 0;
    this.lateralVel = 0;
    this.airHeight = 0;
    this.vy = 0;
    this.airborne = false;
    this.steerAngle = 0;
    this.leanAngle = 0;
    this.headingOffset = 0;
    this.boostTimer = 0;
    this.hitCooldown = 0;
    this.edgeHitCooldown = 0;
    this.barrierStopTimer = 0;
    this.mudSfxCooldown = 0;
    this.finished = false;
    this.finishTime = 0;
    this.trickTimer = 0;
    this.tricksDoneInJump = 0;
    this.wasOnRamp = false;
    this.syncTransform(track, 0);
  }
  updatePlayer(dt, input, track, raceActive, onRampLaunch, onTrick, onLand, onHazardHit, onRemount, onEdgeHit) {
    const boundLimit = this.getTrackBoundaryLimit(track);
    const nearEdge = Math.abs(this.lateral) > boundLimit - 0.35;
    if (this.hitCooldown > 0) this.hitCooldown = Math.max(0, this.hitCooldown - dt);
    if (this.edgeHitCooldown > 0) this.edgeHitCooldown = Math.max(0, this.edgeHitCooldown - dt);
    if (this.barrierStopTimer > 0) this.barrierStopTimer = Math.max(0, this.barrierStopTimer - dt);
    if (this.mudSfxCooldown > 0) this.mudSfxCooldown = Math.max(0, this.mudSfxCooldown - dt);
    if (this.bumpCooldown > 0) this.bumpCooldown = Math.max(0, this.bumpCooldown - dt);
    this.updateInvulnVisual(dt);
    if (this.crashPhase !== "none") {
      this.updateCrashSequence(dt, track, onRemount);
      this.syncTransform(track, dt);
      return;
    }
    const targetSteer = raceActive ? input.steer * 0.42 : 0;
    this.steerAngle += (targetSteer - this.steerAngle) * Math.min(1, dt * 11);
    if (raceActive) {
      const topSpeed = (this.boostTimer > 0 ? 31.5 : 25) * (nearEdge ? 0.94 : 1);
      if (this.boostTimer > 0) this.boostTimer = Math.max(0, this.boostTimer - dt);
      if (this.barrierStopTimer > 0) {
        this.speed = 0;
      } else if (input.brake) {
        this.speed = Math.max(0, this.speed - 22 * dt);
      } else if (input.accelerate) {
        const accel = this.speed < 10 ? 15.8 : 9.8;
        this.speed = Math.min(topSpeed, this.speed + accel * dt);
      } else {
        this.speed = Math.max(0, this.speed - 4.2 * dt);
      }
      const steerNorm = this.steerAngle / 0.42;
      const maxTurnRate = this.airborne ? 0.55 : 2.45;
      const turnSpeedScale = 0.35 + 0.65 * Math.min(1, this.speed / 10);
      this.headingOffset += steerNorm * maxTurnRate * turnSpeedScale * dt;
      this.headingOffset = Math.max(-1.08, Math.min(1.08, this.headingOffset));
      const forwardSpeed = Math.max(0, this.speed * Math.cos(this.headingOffset));
      const prevS = this.s;
      const nextS = Math.min(track.totalLength - 4, prevS + forwardSpeed * dt);
      const barrierBlock = track.getSolidBarrierBlock(prevS, nextS, this.lateral, this.airHeight);
      if (barrierBlock) {
        this.s = Math.min(prevS, barrierBlock.stopS);
        this.speed = 0;
        this.boostTimer = 0;
        if (this.hitCooldown <= 0) {
          this.hitCooldown = 0.65;
          this.barrierStopTimer = 0.32;
          onHazardHit?.("barrier");
        }
      } else {
        this.s = nextS;
      }
      if (this.s > prevS + 1e-5) {
        const dTrackAngle = track.getHorizontalTurnAngle(prevS, this.s);
        this.headingOffset = Math.max(-1.08, Math.min(1.08, this.headingOffset - dTrackAngle));
      }
      const headingLatVel = this.speed * Math.sin(this.headingOffset);
      const lowSpeedSteer = this.speed < 4.5 ? input.steer * 5.2 * (1 - this.speed / 4.5) : 0;
      this.lateralVel *= Math.max(0, 1 - dt * 7.5);
      const prevLat = this.lateral;
      this.lateral += (headingLatVel + lowSpeedSteer + this.lateralVel) * dt;
      this.lateral = track.resolveBarrierSideClamp(this.s, prevLat, this.lateral, this.airHeight);
      if (this.lateral < -boundLimit || this.lateral > boundLimit) {
        const hitSide = this.lateral < -boundLimit ? -1 : 1;
        this.lateral = hitSide * boundLimit;
        const outwardSpeed = hitSide * (headingLatVel + this.lateralVel);
        if (outwardSpeed > 1.8) {
          this.speed = Math.max(3.5, this.speed * Math.max(0.55, 1 - outwardSpeed * 0.035));
          this.lateralVel = -hitSide * Math.min(3.2, Math.max(1.1, outwardSpeed * 0.32));
          if (hitSide * this.headingOffset > 0) {
            this.headingOffset *= 0.45;
          }
          if (this.edgeHitCooldown <= 0) {
            this.edgeHitCooldown = 0.55;
            onEdgeHit?.();
          }
        } else {
          this.speed = Math.max(0, this.speed * Math.max(0, 1 - 1.3 * dt));
          if (hitSide * this.lateralVel > 0) {
            this.lateralVel = -this.lateralVel * 0.25;
          }
          if (hitSide * this.headingOffset > 0) {
            this.headingOffset *= Math.max(0, 1 - 8 * dt);
          }
        }
      }
      const hazard = track.getHazardAt(this.s, this.lateral, this.airHeight);
      if (hazard) {
        if (hazard.def.type === "mud") {
          this.speed = Math.max(7.5, this.speed * Math.max(0.68, 1 - 1.85 * dt));
          if (this.mudSfxCooldown <= 0) {
            this.mudSfxCooldown = 0.65;
            onHazardHit?.("mud");
          }
        } else if (this.hitCooldown <= 0) {
          this.hitCooldown = 0.75;
          this.boostTimer = 0;
          const slowFactor = hazard.def.type === "cone" ? 0.68 : 0.56;
          this.speed = Math.max(5, this.speed * slowFactor);
          const pushDir = this.lateral >= hazard.currentOffset ? 1 : -1;
          this.lateralVel = pushDir * 4.5;
          onHazardHit?.(hazard.def.type);
        }
      }
      if (input.hopPressed) {
        if (!this.airborne) {
          this.airborne = true;
          this.vy = 5.8;
          this.tricksDoneInJump = 0;
          onRampLaunch();
        } else if (this.airHeight > 0.45 && this.trickTimer <= 0 && this.tricksDoneInJump < 2) {
          this.trickType = (this.trickType + 1) % TRICK_NAMES.length;
          this.trickTimer = this.trickDuration;
          this.tricksDoneInJump++;
          const pts = 50 + this.tricksDoneInJump * 25;
          onTrick(TRICK_NAMES[this.trickType], pts);
        }
      }
    } else {
      this.speed = Math.max(0, this.speed - 8 * dt);
      this.headingOffset *= Math.max(0, 1 - dt * 4);
      this.s = Math.min(track.totalLength - 4, this.s + this.speed * dt);
      this.lateralVel *= Math.max(0, 1 - dt * 8);
      this.lateral += this.lateralVel * dt;
      this.clampToTrackBoundary(track, 0.2);
    }
    this.stepVerticalAndRamps(dt, track, onRampLaunch, onLand);
    const targetLean = -(raceActive ? input.steer : 0) * 0.24 * Math.min(1, this.speed / 12);
    this.leanAngle += (targetLean - this.leanAngle) * Math.min(1, dt * 9);
    this.animateRig(dt);
    this.syncTransform(track, dt);
  }
  updateAI(dt, track, raceActive, referenceS, allRacers) {
    const prof = this.profile;
    if (this.hitCooldown > 0) this.hitCooldown = Math.max(0, this.hitCooldown - dt);
    if (this.barrierStopTimer > 0) this.barrierStopTimer = Math.max(0, this.barrierStopTimer - dt);
    if (this.bumpCooldown > 0) this.bumpCooldown = Math.max(0, this.bumpCooldown - dt);
    this.updateInvulnVisual(dt);
    if (this.crashPhase !== "none") {
      this.updateCrashSequence(dt, track);
      this.syncTransform(track, dt);
      return;
    }
    if (!raceActive) {
      this.speed = Math.max(0, this.speed - 8 * dt);
      this.s = Math.min(track.totalLength - 4, this.s + this.speed * dt);
      this.stepVerticalAndRamps(dt, track, () => {
      }, () => {
      });
      this.animateRig(dt);
      this.syncTransform(track, dt);
      return;
    }
    const lvl = track.level;
    this.aiNoisePhase += dt * 1.4;
    this.aiLaneTimer -= dt;
    if (this.aiLaneTimer <= 0) {
      this.aiLaneTimer = 1.4 + Math.random() * 2.2;
      const limit = Math.max(1.2, track.roadHalfWidth - 1.1);
      this.aiLaneTarget = Math.max(-limit, Math.min(limit, prof.preferredLane + (Math.random() - 0.5) * 4.2));
    }
    let avoidSteer = 0;
    for (let i = 0; i < allRacers.length; i++) {
      const other = allRacers[i];
      if (other === this) continue;
      const ds = other.s - this.s;
      if (ds > -1 && ds < 5) {
        const dLat = this.lateral - other.lateral;
        if (Math.abs(dLat) < 1.15) {
          avoidSteer += (dLat >= 0 ? 1 : -1) * 1.1;
        }
      }
    }
    const upcoming = track.getUpcomingHazard(this.s, 22);
    if (upcoming) {
      const dLat = this.lateral - upcoming.currentOffset;
      if (Math.abs(dLat) < upcoming.halfWidth + 1.15) {
        const safeSide = upcoming.currentOffset > 0 ? -1 : 1;
        const urgency = upcoming.def.type === "barrier" ? 4.2 : 2.6;
        avoidSteer += safeSide * (urgency * Math.max(0.65, lvl.aiHazardDodge));
      }
    }
    const upcomingCar = track.getUpcomingCar(this.s, 28);
    if (upcomingCar) {
      const dLat = this.lateral - upcomingCar.laneOffset;
      if (Math.abs(dLat) < upcomingCar.halfWidth + 1.35) {
        const safeSide = upcomingCar.laneOffset > 0 ? -1 : 1;
        avoidSteer += safeSide * 4.5;
      }
    }
    const gap = referenceS - this.s;
    const rubberBand = Math.max(-2, Math.min(2.6, gap * 0.03));
    const wave = Math.sin(this.aiNoisePhase) * prof.skillJitter;
    const targetSpeed = prof.baseSpeed * lvl.aiSpeedScale + rubberBand + wave + (this.boostTimer > 0 ? 3.5 : 0);
    if (this.boostTimer > 0) this.boostTimer = Math.max(0, this.boostTimer - dt);
    if (this.barrierStopTimer > 0) {
      this.speed = 0;
    } else {
      this.speed += (targetSpeed - this.speed) * Math.min(1, dt * lvl.aiAccelScale);
    }
    const boundLimit = this.getTrackBoundaryLimit(track);
    const laneLimit = Math.max(1, boundLimit - 0.45);
    const desiredLat = Math.max(-laneLimit, Math.min(laneLimit, this.aiLaneTarget + avoidSteer));
    const latDiff = desiredLat - this.lateral;
    const steerCmd = Math.max(-1, Math.min(1, latDiff * 0.78));
    const prevLat = this.lateral;
    this.lateral += (steerCmd * lvl.aiCornerSkill + this.lateralVel) * dt;
    this.lateral = track.resolveBarrierSideClamp(this.s, prevLat, this.lateral, this.airHeight);
    this.lateralVel *= Math.max(0, 1 - dt * 6.5);
    this.clampToTrackBoundary(track, 0.3);
    const nextS = Math.min(track.totalLength - 4, this.s + this.speed * dt);
    const barrierBlock = track.getSolidBarrierBlock(this.s, nextS, this.lateral, this.airHeight);
    if (barrierBlock) {
      this.s = Math.min(this.s, barrierBlock.stopS);
      this.speed = 0;
      const openSide = barrierBlock.barrier.currentOffset >= 0 ? -1 : 1;
      this.aiLaneTarget = Math.max(
        -laneLimit,
        Math.min(laneLimit, barrierBlock.barrier.currentOffset + openSide * (barrierBlock.barrier.halfWidth + 1.35))
      );
      if (this.hitCooldown <= 0) {
        this.hitCooldown = 0.7;
        this.barrierStopTimer = 0.3;
      }
    } else {
      this.s = nextS;
    }
    const hitHaz = track.getHazardAt(this.s, this.lateral, this.airHeight);
    if (hitHaz) {
      if (hitHaz.def.type === "mud") {
        this.speed = Math.max(8, this.speed * Math.max(0.75, 1 - 1.2 * dt));
      } else if (this.hitCooldown <= 0) {
        this.hitCooldown = 0.9;
        this.speed = Math.max(6.5, this.speed * 0.65);
      }
    }
    this.steerAngle += (steerCmd * 0.32 - this.steerAngle) * Math.min(1, dt * 8);
    this.leanAngle += (-steerCmd * 0.18 - this.leanAngle) * Math.min(1, dt * 7);
    this.stepVerticalAndRamps(dt, track, () => {
    }, () => {
    });
    this.animateRig(dt);
    this.syncTransform(track, dt);
  }
  stepVerticalAndRamps(dt, track, onRampLaunch, onLand) {
    const rampInfo = track.getRampInfoAt(this.s, this.lateral);
    if (rampInfo.onRamp && !this.airborne) {
      this.airHeight = rampInfo.height;
      this.wasOnRamp = true;
      this.lastRampLaunch = rampInfo.ramp.def.launchSpeed;
    } else if (this.wasOnRamp && !rampInfo.onRamp) {
      this.wasOnRamp = false;
      this.airborne = true;
      this.vy = this.lastRampLaunch * (0.75 + 0.25 * Math.min(1.2, this.speed / 20));
      this.tricksDoneInJump = 0;
      onRampLaunch();
    }
    if (this.airborne) {
      this.vy -= 21.5 * dt;
      this.airHeight += this.vy * dt;
      const groundH = rampInfo.onRamp ? rampInfo.height : 0;
      if (this.airHeight <= groundH) {
        this.airHeight = groundH;
        this.vy = 0;
        this.airborne = false;
        const boosted = this.tricksDoneInJump > 0;
        if (boosted) {
          this.boostTimer = 1.75;
          this.speed = Math.min(32, this.speed + 4.8);
        }
        this.tricksDoneInJump = 0;
        onLand(boosted);
      }
    }
  }
  animateRig(dt) {
    const wheelDelta = this.speed / 0.36 * dt;
    this.wheelRot -= wheelDelta;
    if (this.frontWheel) this.frontWheel.rotation.x = this.wheelRot;
    if (this.rearWheel) this.rearWheel.rotation.x = this.wheelRot;
    if (this.handlebars) {
      this.handlebars.rotation.y = -this.steerAngle;
    }
    const cadence = this.airborne ? 1.5 : 1.2 + this.speed * 0.42;
    this.pedalPhase += cadence * dt;
    if (this.crank) {
      this.crank.rotation.x = -this.pedalPhase;
    }
    if (this.leftThigh && this.leftCalf && this.rightThigh && this.rightCalf) {
      const lWave = Math.sin(this.pedalPhase);
      const rWave = Math.sin(this.pedalPhase + Math.PI);
      this.leftThigh.rotation.x = 0.25 + lWave * 0.42;
      this.leftCalf.rotation.x = -0.35 - Math.max(0, lWave) * 0.52;
      this.rightThigh.rotation.x = 0.25 + rWave * 0.42;
      this.rightCalf.rotation.x = -0.35 - Math.max(0, rWave) * 0.52;
    }
    if (this.torso) {
      this.torso.rotation.x = this.torsoRestRotX;
      this.torso.rotation.z = Math.sin(this.pedalPhase) * 0.05 * Math.min(1, this.speed / 12);
    }
    if (this.ponytail) {
      this.ponytail.rotation.z = Math.sin(this.pedalPhase * 1.4) * 0.14 - this.steerAngle * 0.35;
      this.ponytail.rotation.x = 0.1 + Math.min(0.45, this.speed * 0.018);
    }
    if (this.trickTimer > 0) {
      this.trickTimer = Math.max(0, this.trickTimer - dt);
      const p = 1 - this.trickTimer / this.trickDuration;
      const ease = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      if (this.trickType === 0) {
        this.trickGroup.rotation.set(0, ease * Math.PI * 2, 0);
      } else if (this.trickType === 1) {
        this.trickGroup.rotation.set(0, Math.sin(ease * Math.PI) * 0.9, Math.sin(ease * Math.PI) * 0.65);
      } else if (this.trickType === 2) {
        this.trickGroup.rotation.set(Math.sin(ease * Math.PI) * 0.4, 0, ease * Math.PI * 2);
      } else {
        this.trickGroup.rotation.set(-ease * Math.PI * 2, 0, 0);
      }
    } else {
      this.trickGroup.rotation.x *= Math.max(0, 1 - dt * 12);
      this.trickGroup.rotation.y *= Math.max(0, 1 - dt * 12);
      this.trickGroup.rotation.z *= Math.max(0, 1 - dt * 12);
    }
  }
  syncTransform(track, _dt) {
    const smp = track.sampleAtS(this.s, this.tmpSample);
    this.root.position.copy(smp.position).addScaledVector(smp.right, this.lateral);
    const yaw = Math.atan2(-smp.tangent.x, -smp.tangent.z) - this.headingOffset;
    this.root.rotation.set(0, yaw, 0);
    const rampInfo = track.getRampInfoAt(this.s, this.lateral);
    let pitch = Math.asin(Math.max(-0.5, Math.min(0.5, smp.tangent.y)));
    if (rampInfo.onRamp && !this.airborne && this.crashPhase === "none") {
      pitch += rampInfo.slopePitch;
    } else if (this.airborne) {
      pitch = Math.max(-0.42, Math.min(0.42, this.vy * 0.04));
    }
    if (this.crashPhase !== "none") {
      this.bikeTiltGroup.position.set(this.bikeCrashX, this.bikeCrashY, 0);
      this.bikeTiltGroup.rotation.set(pitch, 0, this.bikeCrashRoll);
      this.shadowMesh.scale.set(1.35, 1, 1);
      this.shadowMat.uniforms.uOpacity.value = 0.34;
    } else {
      this.bikeTiltGroup.position.set(0, this.airHeight, 0);
      const steerYawAccent = this.isPlayer ? -this.steerAngle * 0.12 : -this.steerAngle * 0.25;
      this.bikeTiltGroup.rotation.set(pitch, steerYawAccent, this.leanAngle);
      const shadowScale = Math.max(0.4, 1 - this.airHeight * 0.14);
      this.shadowMesh.scale.setScalar(shadowScale);
      this.shadowMat.uniforms.uOpacity.value = Math.max(0.12, 0.44 - this.airHeight * 0.08);
    }
  }
};

// src/webkit/audio.js
function clamp01(v) {
  return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0;
}
async function readSavedMute(key) {
  const val = await loadState(key, null);
  return typeof val === "boolean" ? val : null;
}
function writeSavedMute(key, muted) {
  void saveState(key, muted);
}
function createAudio(options = {}) {
  let bgmVolume = clamp01(options.bgmVolume ?? 0.5);
  let sfxVolume = clamp01(options.sfxVolume ?? 0.8);
  let muted = Boolean(options.muted ?? false);
  const muteStorageKey = options.muteStorageKey;
  const defaultSfxMinGapMs = Math.max(0, options.defaultSfxMinGapMs ?? 40);
  const now = options.now ?? (() => performance.now());
  let ctx = null;
  let masterGain = null;
  let bgmGain = null;
  let sfxGain = null;
  let disposed = false;
  let muteExplicitlySet = false;
  const rawBytes = /* @__PURE__ */ new Map();
  const decoded = /* @__PURE__ */ new Map();
  const pendingLoads = /* @__PURE__ */ new Map();
  const registeredKeys = /* @__PURE__ */ new Set();
  const pendingDecodes = /* @__PURE__ */ new Map();
  const lastSfxAt = /* @__PURE__ */ new Map();
  let currentBgm = null;
  let pendingBgm = null;
  let loadingBgmKey = null;
  let bgmGeneration = 0;
  if (muteStorageKey) {
    void readSavedMute(muteStorageKey).then((saved) => {
      if (!disposed && !muteExplicitlySet && saved !== null) {
        muted = saved;
        syncGains();
      }
    });
  }
  function syncGains() {
    if (masterGain) masterGain.gain.value = muted ? 0 : 1;
    if (bgmGain) bgmGain.gain.value = bgmVolume;
    if (sfxGain) sfxGain.gain.value = sfxVolume;
  }
  function ensureContext() {
    if (disposed) return null;
    if (ctx) return ctx;
    const ctor = options.createContext ?? (() => {
      const AudioCtx = globalThis.AudioContext ?? globalThis.webkitAudioContext;
      if (!AudioCtx) throw new Error("AudioContext unavailable");
      return new AudioCtx();
    });
    try {
      ctx = ctor();
      masterGain = ctx.createGain();
      bgmGain = ctx.createGain();
      sfxGain = ctx.createGain();
      bgmGain.connect(masterGain);
      sfxGain.connect(masterGain);
      masterGain.connect(ctx.destination);
      syncGains();
      return ctx;
    } catch {
      ctx = null;
      return null;
    }
  }
  async function fetchBytes(url) {
    try {
      const res = await fetch(String(url));
      if (!res.ok) return null;
      return await res.arrayBuffer();
    } catch {
      return null;
    }
  }
  async function resolveBuffer(keyOrUrl) {
    if (disposed) return null;
    const cached = decoded.get(keyOrUrl);
    if (cached) return cached;
    const inflight = pendingDecodes.get(keyOrUrl);
    if (inflight) return inflight;
    const task = (async () => {
      try {
        const pendingLoad = pendingLoads.get(keyOrUrl);
        if (pendingLoad) {
          await pendingLoad;
          if (disposed) return null;
          const afterLoad = decoded.get(keyOrUrl);
          if (afterLoad) return afterLoad;
        }
        const audioCtx = ensureContext();
        if (!audioCtx) return null;
        let bytes = rawBytes.get(keyOrUrl);
        if (!bytes) {
          if (registeredKeys.has(keyOrUrl)) return null;
          const fetched = await fetchBytes(keyOrUrl);
          if (!fetched || disposed) return null;
          bytes = fetched;
        }
        const buf = await audioCtx.decodeAudioData(bytes.slice(0));
        if (disposed) return null;
        rawBytes.delete(keyOrUrl);
        decoded.set(keyOrUrl, buf);
        return buf;
      } catch {
        rawBytes.delete(keyOrUrl);
        return null;
      } finally {
        pendingDecodes.delete(keyOrUrl);
      }
    })();
    pendingDecodes.set(keyOrUrl, task);
    return task;
  }
  function stopBgm(fadeMs = 0) {
    bgmGeneration++;
    pendingBgm = null;
    loadingBgmKey = null;
    if (!currentBgm) return;
    const active = currentBgm;
    currentBgm = null;
    try {
      if (fadeMs > 0 && ctx && active.gain.gain.linearRampToValueAtTime) {
        const t = ctx.currentTime;
        active.gain.gain.cancelScheduledValues?.(t);
        active.gain.gain.setValueAtTime?.(active.gain.gain.value, t);
        active.gain.gain.linearRampToValueAtTime(0, t + fadeMs / 1e3);
        active.source.stop(t + fadeMs / 1e3);
      } else {
        active.source.stop();
      }
    } catch {
    }
  }
  function startBgmNow(key, opts, gen) {
    loadingBgmKey = key;
    void resolveBuffer(key).then((buffer) => {
      if (gen === bgmGeneration && loadingBgmKey === key) {
        loadingBgmKey = null;
      }
      if (disposed || gen !== bgmGeneration || !buffer || !ctx || !bgmGain) {
        return;
      }
      if (ctx.state === "suspended") {
        pendingBgm = { key, opts };
        return;
      }
      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      const targetVol = clamp01(opts.volume ?? 1);
      source.buffer = buffer;
      source.loop = opts.loop ?? true;
      source.connect(gain);
      gain.connect(bgmGain);
      const fadeMs = Math.max(0, opts.fadeMs ?? 0);
      if (fadeMs > 0 && gain.gain.linearRampToValueAtTime) {
        const t = ctx.currentTime;
        gain.gain.setValueAtTime?.(0, t);
        gain.gain.linearRampToValueAtTime(targetVol, t + fadeMs / 1e3);
      } else {
        gain.gain.value = targetVol;
      }
      source.onended = () => {
        if (currentBgm?.source === source) {
          currentBgm = null;
        }
      };
      source.start();
      currentBgm = { key, source, gain };
    });
  }
  function playBgm(keyOrUrl, opts = {}) {
    if (disposed) return;
    if (currentBgm?.key === keyOrUrl || loadingBgmKey === keyOrUrl) return;
    stopBgm(opts.fadeMs ?? 0);
    const gen = ++bgmGeneration;
    const audioCtx = ensureContext();
    if (!audioCtx || audioCtx.state === "suspended") {
      pendingBgm = { key: keyOrUrl, opts };
      return;
    }
    startBgmNow(keyOrUrl, opts, gen);
  }
  async function unlock() {
    if (disposed) return;
    const audioCtx = ensureContext();
    if (!audioCtx) return;
    if (audioCtx.state === "suspended") {
      try {
        await audioCtx.resume();
      } catch {
        return;
      }
    }
    if (audioCtx.state === "running") {
      abort.abort();
      if (pendingBgm && !disposed) {
        const { key, opts } = pendingBgm;
        pendingBgm = null;
        startBgmNow(key, opts, bgmGeneration);
      }
    }
  }
  const abort = new AbortController();
  const win = globalThis.window;
  if (win?.addEventListener) {
    const onGesture = () => {
      void unlock();
    };
    win.addEventListener("pointerdown", onGesture, { signal: abort.signal });
    win.addEventListener("keydown", onGesture, { signal: abort.signal });
  }
  return {
    get context() {
      return ctx;
    },
    get bgmGain() {
      return bgmGain;
    },
    get sfxGain() {
      return sfxGain;
    },
    unlock,
    async load(tracks) {
      if (disposed) return { loaded: [], failed: Object.keys(tracks) };
      const loaded = [];
      const failed = [];
      await Promise.all(
        Object.entries(tracks).map(([key, url]) => {
          registeredKeys.add(key);
          const task = (async () => {
            const bytes = await fetchBytes(url);
            if (!bytes || disposed) {
              failed.push(key);
              return;
            }
            if (ctx) {
              try {
                const buf = await ctx.decodeAudioData(bytes.slice(0));
                if (disposed) {
                  failed.push(key);
                  return;
                }
                decoded.set(key, buf);
                loaded.push(key);
                return;
              } catch {
                failed.push(key);
                return;
              }
            }
            rawBytes.set(key, bytes);
            loaded.push(key);
          })();
          const tracked = task.finally(() => {
            if (pendingLoads.get(key) === tracked) {
              pendingLoads.delete(key);
            }
          });
          pendingLoads.set(key, tracked);
          return tracked;
        })
      );
      return { loaded, failed };
    },
    playBgm,
    stopBgm,
    playSfx(keyOrUrl, opts = {}) {
      if (disposed || muted) return;
      const audioCtx = ensureContext();
      if (!audioCtx || audioCtx.state === "suspended" || !sfxGain) return;
      const minGap = opts.minGapMs ?? defaultSfxMinGapMs;
      const t = now();
      const prev = lastSfxAt.get(keyOrUrl);
      if (minGap > 0 && prev !== void 0 && t - prev < minGap) return;
      lastSfxAt.set(keyOrUrl, t);
      void resolveBuffer(keyOrUrl).then((buffer) => {
        if (disposed || muted || !buffer || !ctx || !sfxGain) return;
        const source = ctx.createBufferSource();
        const gain = ctx.createGain();
        source.buffer = buffer;
        const baseRate = opts.rate ?? 1;
        const jitter = opts.jitter ?? 0;
        if (source.playbackRate) {
          source.playbackRate.value = jitter > 0 ? Math.max(0.25, baseRate + (Math.random() * 2 - 1) * jitter) : baseRate;
        }
        gain.gain.value = clamp01(opts.volume ?? 1);
        source.connect(gain);
        gain.connect(sfxGain);
        source.start();
      });
    },
    setMuted(next) {
      muteExplicitlySet = true;
      muted = Boolean(next);
      syncGains();
      if (muteStorageKey) writeSavedMute(muteStorageKey, muted);
    },
    toggleMute() {
      muteExplicitlySet = true;
      muted = !muted;
      syncGains();
      if (muteStorageKey) writeSavedMute(muteStorageKey, muted);
      return muted;
    },
    isMuted: () => muted,
    setBgmVolume(volume) {
      bgmVolume = clamp01(volume);
      syncGains();
    },
    setSfxVolume(volume) {
      sfxVolume = clamp01(volume);
      syncGains();
    },
    dispose() {
      disposed = true;
      stopBgm();
      abort.abort();
      const toClose = ctx;
      ctx = null;
      masterGain = null;
      bgmGain = null;
      sfxGain = null;
      void toClose?.close?.().catch(() => {
      });
    }
  };
}

// src/audio.ts
var BIOME_TRACKS = {
  // Tropical C-major pentatonic / calypso riff
  forest: {
    stepMs: 148,
    leadWave: "triangle",
    melody: [
      523.25,
      0,
      659.25,
      783.99,
      0,
      659.25,
      587.33,
      523.25,
      440,
      0,
      523.25,
      659.25,
      783.99,
      0,
      880,
      783.99,
      698.46,
      0,
      659.25,
      587.33,
      523.25,
      0,
      587.33,
      659.25,
      783.99,
      659.25,
      587.33,
      0,
      523.25,
      0,
      659.25,
      0
    ],
    bass: [
      130.81,
      0,
      0,
      196,
      130.81,
      0,
      196,
      0,
      110,
      0,
      0,
      164.81,
      110,
      0,
      164.81,
      0,
      174.61,
      0,
      0,
      130.81,
      174.61,
      0,
      196,
      0,
      196,
      0,
      146.83,
      0,
      130.81,
      0,
      196,
      0
    ]
  },
  // Bright G-major coastal steel-drum groove
  coastal: {
    stepMs: 142,
    leadWave: "triangle",
    melody: [
      783.99,
      0,
      659.25,
      587.33,
      0,
      783.99,
      880,
      783.99,
      659.25,
      0,
      587.33,
      493.88,
      587.33,
      0,
      659.25,
      0,
      783.99,
      0,
      987.77,
      880,
      783.99,
      0,
      659.25,
      587.33,
      659.25,
      587.33,
      493.88,
      0,
      392,
      0,
      587.33,
      0
    ],
    bass: [
      196,
      0,
      0,
      146.83,
      196,
      0,
      146.83,
      0,
      164.81,
      0,
      0,
      123.47,
      164.81,
      0,
      123.47,
      0,
      130.81,
      0,
      0,
      196,
      130.81,
      0,
      196,
      0,
      146.83,
      0,
      196,
      0,
      146.83,
      0,
      196,
      0
    ]
  },
  // Upbeat D-minor / Dorian city arcade groove
  city: {
    stepMs: 134,
    leadWave: "sawtooth",
    melody: [
      587.33,
      0,
      698.46,
      880,
      0,
      783.99,
      698.46,
      587.33,
      523.25,
      0,
      587.33,
      698.46,
      0,
      880,
      783.99,
      0,
      698.46,
      0,
      659.25,
      587.33,
      523.25,
      0,
      587.33,
      698.46,
      880,
      783.99,
      698.46,
      0,
      587.33,
      0,
      523.25,
      0
    ],
    bass: [
      146.83,
      0,
      146.83,
      0,
      220,
      0,
      146.83,
      0,
      130.81,
      0,
      130.81,
      0,
      196,
      0,
      130.81,
      0,
      116.54,
      0,
      116.54,
      0,
      174.61,
      0,
      130.81,
      0,
      164.81,
      0,
      220,
      0,
      146.83,
      0,
      220,
      0
    ]
  },
  // Driving A-minor highway overbridge riff
  overbridge: {
    stepMs: 130,
    leadWave: "triangle",
    melody: [
      440,
      0,
      523.25,
      659.25,
      0,
      587.33,
      523.25,
      440,
      392,
      0,
      440,
      523.25,
      659.25,
      0,
      783.99,
      659.25,
      698.46,
      0,
      659.25,
      523.25,
      587.33,
      0,
      659.25,
      783.99,
      880,
      783.99,
      659.25,
      0,
      523.25,
      0,
      440,
      0
    ],
    bass: [
      110,
      0,
      164.81,
      0,
      110,
      0,
      164.81,
      0,
      130.81,
      0,
      196,
      0,
      130.81,
      0,
      196,
      0,
      174.61,
      0,
      130.81,
      0,
      146.83,
      0,
      196,
      0,
      164.81,
      0,
      196,
      0,
      110,
      0,
      164.81,
      0
    ]
  },
  // Soaring E-minor / G-major alpine summit theme
  mountain: {
    stepMs: 138,
    leadWave: "triangle",
    melody: [
      659.25,
      0,
      783.99,
      987.77,
      0,
      880,
      783.99,
      659.25,
      587.33,
      0,
      659.25,
      783.99,
      0,
      987.77,
      880,
      783.99,
      659.25,
      0,
      587.33,
      493.88,
      587.33,
      0,
      659.25,
      783.99,
      880,
      783.99,
      659.25,
      0,
      587.33,
      0,
      659.25,
      0
    ],
    bass: [
      164.81,
      0,
      0,
      123.47,
      164.81,
      0,
      196,
      0,
      146.83,
      0,
      0,
      110,
      146.83,
      0,
      196,
      0,
      130.81,
      0,
      0,
      196,
      146.83,
      0,
      220,
      0,
      196,
      0,
      146.83,
      0,
      164.81,
      0,
      123.47,
      0
    ]
  }
};
var RushAudio = class {
  constructor() {
    __publicField(this, "audio");
    __publicField(this, "bgmTimer", null);
    __publicField(this, "step", 0);
    __publicField(this, "bgmRunning", false);
    __publicField(this, "bgmPaused", false);
    __publicField(this, "speedIntensity", 0);
    __publicField(this, "currentTrackId", null);
    __publicField(this, "activeTrack", BIOME_TRACKS.forest);
    __publicField(this, "bgmSessionGain", null);
    __publicField(this, "activeBgmNodes", /* @__PURE__ */ new Set());
    this.audio = createAudio({
      bgmVolume: 0.38,
      sfxVolume: 0.72,
      muteStorageKey: "bicycle_rush_muted"
    });
  }
  unlock() {
    this.audio.unlock();
  }
  isMuted() {
    return this.audio.isMuted();
  }
  toggleMute() {
    this.audio.unlock();
    return this.audio.toggleMute();
  }
  setSpeedIntensity(v) {
    this.speedIntensity = Math.max(0, Math.min(1, v));
  }
  isBgmPlaying() {
    return this.bgmRunning && !this.bgmPaused;
  }
  getBgmTrackId() {
    return this.bgmRunning ? this.currentTrackId : null;
  }
  getBgmStep() {
    return this.step;
  }
  setPaused(paused) {
    this.bgmPaused = paused;
    if (paused) {
      this.silenceActiveBgmNodes();
    }
  }
  startBgm(biome = "forest", levelId = 1) {
    this.stopBgm();
    this.audio.unlock();
    this.activeTrack = BIOME_TRACKS[biome] ?? BIOME_TRACKS.forest;
    this.currentTrackId = `${biome}_L${levelId}`;
    this.step = 0;
    this.bgmRunning = true;
    this.bgmPaused = false;
    this.bgmTimer = window.setInterval(() => {
      if (!this.bgmRunning || this.bgmPaused || document.hidden || this.audio.isMuted()) return;
      this.playBgmStep();
    }, this.activeTrack.stepMs);
  }
  stopBgm() {
    this.bgmRunning = false;
    this.bgmPaused = false;
    this.step = 0;
    this.speedIntensity = 0;
    this.currentTrackId = null;
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    this.silenceActiveBgmNodes();
    this.audio.stopBgm();
  }
  silenceActiveBgmNodes() {
    for (const node of this.activeBgmNodes) {
      try {
        node.onended = null;
        node.stop();
        node.disconnect();
      } catch {
      }
    }
    this.activeBgmNodes.clear();
    if (this.bgmSessionGain) {
      try {
        const ctx = this.audio.context;
        if (ctx) {
          this.bgmSessionGain.gain.cancelScheduledValues(ctx.currentTime);
          this.bgmSessionGain.gain.setValueAtTime(0, ctx.currentTime);
        }
        this.bgmSessionGain.disconnect();
      } catch {
      }
      this.bgmSessionGain = null;
    }
  }
  trackBgmNode(node) {
    this.activeBgmNodes.add(node);
    node.onended = () => {
      this.activeBgmNodes.delete(node);
      try {
        node.disconnect();
      } catch {
      }
    };
  }
  playBgmStep() {
    const ctx = this.audio.context;
    const bus = this.audio.bgmGain;
    if (!ctx || !bus || ctx.state !== "running") return;
    if (!this.bgmSessionGain) {
      this.bgmSessionGain = ctx.createGain();
      this.bgmSessionGain.gain.setValueAtTime(1, ctx.currentTime);
      this.bgmSessionGain.connect(bus);
    }
    const sessionBus = this.bgmSessionGain;
    const now = ctx.currentTime + 0.015;
    const melodyNotes = this.activeTrack.melody;
    const bassNotes = this.activeTrack.bass;
    const idx = this.step % melodyNotes.length;
    this.step++;
    const mFreq = melodyNotes[idx];
    if (mFreq > 0) {
      const osc = ctx.createOscillator();
      const harm = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = this.activeTrack.leadWave;
      harm.type = "sine";
      osc.frequency.setValueAtTime(mFreq, now);
      harm.frequency.setValueAtTime(mFreq * 2, now);
      const leadPeak = this.activeTrack.leadWave === "sawtooth" ? 0.09 : 0.16;
      gain.gain.setValueAtTime(1e-3, now);
      gain.gain.linearRampToValueAtTime(leadPeak, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(1e-3, now + 0.24);
      const hGain = ctx.createGain();
      hGain.gain.value = 0.25;
      osc.connect(gain);
      harm.connect(hGain);
      hGain.connect(gain);
      gain.connect(sessionBus);
      this.trackBgmNode(osc);
      this.trackBgmNode(harm);
      osc.start(now);
      harm.start(now);
      osc.stop(now + 0.26);
      harm.stop(now + 0.26);
    }
    const bFreq = bassNotes[idx];
    if (bFreq > 0) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(bFreq, now);
      gain.gain.setValueAtTime(1e-3, now);
      gain.gain.linearRampToValueAtTime(0.22, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(1e-3, now + 0.26);
      osc.connect(gain);
      gain.connect(sessionBus);
      this.trackBgmNode(osc);
      osc.start(now);
      osc.stop(now + 0.28);
    }
    if (idx % 2 === 1) {
      this.playNoiseBurst(ctx, sessionBus, now, 0.04, 5200, 0.04 + this.speedIntensity * 0.03, true);
    }
  }
  playNoiseBurst(ctx, dest, time, dur, filterHz, vol, trackAsBgm = false) {
    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = filterHz;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(1e-3, time + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    if (trackAsBgm) {
      this.trackBgmNode(src);
    }
    src.start(time);
  }
  playClick() {
    this.audio.unlock();
    const ctx = this.audio.context;
    const bus = this.audio.sfxGain;
    if (!ctx || !bus || this.audio.isMuted()) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.exponentialRampToValueAtTime(990, now + 0.055);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(1e-3, now + 0.07);
    osc.connect(gain);
    gain.connect(bus);
    osc.start(now);
    osc.stop(now + 0.08);
  }
  playCountdownBeep(isGo) {
    const ctx = this.audio.context;
    const bus = this.audio.sfxGain;
    if (!ctx || !bus || this.audio.isMuted()) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isGo ? "sawtooth" : "triangle";
    osc.frequency.setValueAtTime(isGo ? 880 : 440, now);
    if (isGo) {
      osc.frequency.setValueAtTime(1174.66, now + 0.08);
    }
    gain.gain.setValueAtTime(1e-3, now);
    gain.gain.linearRampToValueAtTime(isGo ? 0.24 : 0.22, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(1e-3, now + (isGo ? 0.42 : 0.22));
    osc.connect(gain);
    gain.connect(bus);
    osc.start(now);
    osc.stop(now + (isGo ? 0.44 : 0.24));
  }
  playCashPickup() {
    const ctx = this.audio.context;
    const bus = this.audio.sfxGain;
    if (!ctx || !bus || this.audio.isMuted()) return;
    const now = ctx.currentTime;
    const notes = [880, 1318.51];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      const t = now + i * 0.055;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(1e-3, t);
      gain.gain.linearRampToValueAtTime(0.24, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(1e-3, t + 0.16);
      osc.connect(gain);
      gain.connect(bus);
      osc.start(t);
      osc.stop(t + 0.18);
    });
  }
  playRampJump() {
    const ctx = this.audio.context;
    const bus = this.audio.sfxGain;
    if (!ctx || !bus || this.audio.isMuted()) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.24);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(1e-3, now + 0.28);
    osc.connect(gain);
    gain.connect(bus);
    osc.start(now);
    osc.stop(now + 0.3);
    this.playNoiseBurst(ctx, bus, now, 0.22, 1200, 0.14);
  }
  playTrick() {
    const ctx = this.audio.context;
    const bus = this.audio.sfxGain;
    if (!ctx || !bus || this.audio.isMuted()) return;
    const now = ctx.currentTime;
    const notes = [587.33, 783.99, 1046.5, 1318.51];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      const t = now + i * 0.045;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.18, t);
      gain.gain.exponentialRampToValueAtTime(1e-3, t + 0.14);
      osc.connect(gain);
      gain.connect(bus);
      osc.start(t);
      osc.stop(t + 0.16);
    });
  }
  playLanding() {
    const ctx = this.audio.context;
    const bus = this.audio.sfxGain;
    if (!ctx || !bus || this.audio.isMuted()) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.11);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(1e-3, now + 0.13);
    osc.connect(gain);
    gain.connect(bus);
    osc.start(now);
    osc.stop(now + 0.14);
  }
  playFinishFanfare() {
    const ctx = this.audio.context;
    const bus = this.audio.sfxGain;
    if (!ctx || !bus || this.audio.isMuted()) return;
    const now = ctx.currentTime;
    const chord = [523.25, 659.25, 783.99, 1046.5];
    chord.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      const t = now + i * 0.09;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(1e-3, t);
      gain.gain.linearRampToValueAtTime(0.24, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(1e-3, t + 0.55);
      osc.connect(gain);
      gain.connect(bus);
      osc.start(t);
      osc.stop(t + 0.58);
    });
  }
  playHazardBump() {
    const ctx = this.audio.context;
    const bus = this.audio.sfxGain;
    if (!ctx || !bus || this.audio.isMuted()) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.16);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(1e-3, now + 0.18);
    osc.connect(gain);
    gain.connect(bus);
    osc.start(now);
    osc.stop(now + 0.2);
    this.playNoiseBurst(ctx, bus, now, 0.12, 600, 0.16);
  }
  playMudSplash() {
    const ctx = this.audio.context;
    const bus = this.audio.sfxGain;
    if (!ctx || !bus || this.audio.isMuted()) return;
    const now = ctx.currentTime;
    this.playNoiseBurst(ctx, bus, now, 0.14, 900, 0.12);
  }
  playBikeCrash() {
    const ctx = this.audio.context;
    const bus = this.audio.sfxGain;
    if (!ctx || !bus || this.audio.isMuted()) return;
    const now = ctx.currentTime;
    const thud = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thud.type = "triangle";
    thud.frequency.setValueAtTime(150, now);
    thud.frequency.exponentialRampToValueAtTime(38, now + 0.22);
    thudGain.gain.setValueAtTime(0.32, now);
    thudGain.gain.exponentialRampToValueAtTime(1e-3, now + 0.25);
    thud.connect(thudGain);
    thudGain.connect(bus);
    thud.start(now);
    thud.stop(now + 0.26);
    const clankFreqs = [420, 610, 310];
    clankFreqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "square";
      const t = now + idx * 0.045;
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 0.65, t + 0.09);
      g.gain.setValueAtTime(0.09, t);
      g.gain.exponentialRampToValueAtTime(1e-3, t + 0.11);
      osc.connect(g);
      g.connect(bus);
      osc.start(t);
      osc.stop(t + 0.12);
    });
    this.playNoiseBurst(ctx, bus, now + 0.02, 0.24, 1100, 0.18);
  }
  playRemount() {
    const ctx = this.audio.context;
    const bus = this.audio.sfxGain;
    if (!ctx || !bus || this.audio.isMuted()) return;
    const now = ctx.currentTime;
    const notes = [392, 523.25];
    notes.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "triangle";
      const t = now + i * 0.06;
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.16, t);
      g.gain.exponentialRampToValueAtTime(1e-3, t + 0.12);
      osc.connect(g);
      g.connect(bus);
      osc.start(t);
      osc.stop(t + 0.14);
    });
  }
  dispose() {
    this.stopBgm();
    this.audio.dispose();
  }
};

// src/ui.ts
import * as THREE5 from "three";
var PAGE_SIZE = 50;
var TIER_RANGES = Array.from(
  { length: Math.ceil(TOTAL_LEVELS / PAGE_SIZE) },
  (_, i) => ({
    label: `${i * PAGE_SIZE + 1}\u2013${Math.min(TOTAL_LEVELS, (i + 1) * PAGE_SIZE)}`,
    start: i * PAGE_SIZE + 1,
    end: Math.min(TOTAL_LEVELS, (i + 1) * PAGE_SIZE)
  })
);
var RushUI = class {
  constructor(actions) {
    __publicField(this, "titleScreen", document.getElementById("title-screen"));
    __publicField(this, "raceHud", document.getElementById("race-hud"));
    __publicField(this, "finishScreen", document.getElementById("finish-screen"));
    __publicField(this, "touchControls", document.getElementById("touch-controls"));
    __publicField(this, "nameplatesLayer", document.getElementById("nameplates-layer"));
    __publicField(this, "levelModal", document.getElementById("level-modal"));
    __publicField(this, "lobbyModal", document.getElementById("lobby-modal"));
    __publicField(this, "startBtn", document.getElementById("start-btn"));
    __publicField(this, "browseLevelsBtn", document.getElementById("browse-levels-btn"));
    __publicField(this, "prevLevelBtn", document.getElementById("prev-level-btn"));
    __publicField(this, "nextLevelBtn", document.getElementById("next-level-btn"));
    __publicField(this, "closeModalBtn", document.getElementById("close-modal-btn"));
    __publicField(this, "modeBotsBtn", document.getElementById("mode-bots-btn"));
    __publicField(this, "modeFriendsBtn", document.getElementById("mode-friends-btn"));
    __publicField(this, "modeBarLabel", document.getElementById("mode-bar-label"));
    __publicField(this, "modeBarActions", document.getElementById("mode-bar-actions"));
    __publicField(this, "lobbyRoomSub", document.getElementById("lobby-room-sub"));
    __publicField(this, "closeLobbyBtn", document.getElementById("close-lobby-btn"));
    __publicField(this, "lobbyEntryView", document.getElementById("lobby-entry-view"));
    __publicField(this, "lobbyActiveView", document.getElementById("lobby-active-view"));
    __publicField(this, "playerNameInput", document.getElementById("player-name-input"));
    __publicField(this, "createRoomBtn", document.getElementById("create-room-btn"));
    __publicField(this, "joinCodeInput", document.getElementById("join-code-input"));
    __publicField(this, "joinRoomBtn", document.getElementById("join-room-btn"));
    __publicField(this, "lobbyStatusMsg", document.getElementById("lobby-status-msg"));
    __publicField(this, "roomCodeDisplay", document.getElementById("room-code-display"));
    __publicField(this, "copyRoomBtn", document.getElementById("copy-room-btn"));
    __publicField(this, "leaveRoomBtn", document.getElementById("leave-room-btn"));
    __publicField(this, "roomLevelKicker", document.getElementById("room-level-kicker"));
    __publicField(this, "roomLevelName", document.getElementById("room-level-name"));
    __publicField(this, "roomLevelControls", document.getElementById("room-level-controls"));
    __publicField(this, "roomPrevLevelBtn", document.getElementById("room-prev-level-btn"));
    __publicField(this, "roomNextLevelBtn", document.getElementById("room-next-level-btn"));
    __publicField(this, "roomAllLevelsBtn", document.getElementById("room-all-levels-btn"));
    __publicField(this, "lobbyHostControls", document.getElementById("lobby-host-controls"));
    __publicField(this, "friendNameInput", document.getElementById("friend-name-input"));
    __publicField(this, "addFriendBtn", document.getElementById("add-friend-btn"));
    __publicField(this, "fillBotsBtn", document.getElementById("fill-bots-btn"));
    __publicField(this, "toggleP2Btn", document.getElementById("toggle-p2-btn"));
    __publicField(this, "lobbyRoster", document.getElementById("lobby-roster"));
    __publicField(this, "lobbyCountNote", document.getElementById("lobby-count-note"));
    __publicField(this, "lobbyStartBtn", document.getElementById("lobby-start-btn"));
    __publicField(this, "lobbyWaitingPill", document.getElementById("lobby-waiting-pill"));
    __publicField(this, "titleCash", document.getElementById("title-cash"));
    __publicField(this, "titleUnlocked", document.getElementById("title-unlocked"));
    __publicField(this, "bikeSelector", document.getElementById("bike-selector"));
    __publicField(this, "heroLevelNum", document.getElementById("hero-level-num"));
    __publicField(this, "heroDiffBadge", document.getElementById("hero-diff-badge"));
    __publicField(this, "heroBiomeBadge", document.getElementById("hero-biome-badge"));
    __publicField(this, "heroLevelName", document.getElementById("hero-level-name"));
    __publicField(this, "heroLevelBest", document.getElementById("hero-level-best"));
    __publicField(this, "heroLevelMeta", document.getElementById("hero-level-meta"));
    __publicField(this, "titleControlsNote", document.getElementById("title-controls-note"));
    __publicField(this, "modalUnlockedSub", document.getElementById("modal-unlocked-sub"));
    __publicField(this, "tierTabs", document.getElementById("tier-tabs"));
    __publicField(this, "modalPrevRangeBtn", document.getElementById("modal-prev-range"));
    __publicField(this, "modalNextRangeBtn", document.getElementById("modal-next-range"));
    __publicField(this, "modalJumpUnlockedBtn", document.getElementById("modal-jump-unlocked"));
    __publicField(this, "modalPageLabel", document.getElementById("modal-page-label"));
    __publicField(this, "modalLevelGrid", document.getElementById("modal-level-grid"));
    __publicField(this, "muteBtn", document.getElementById("mute-btn"));
    __publicField(this, "autoPedalBtn", document.getElementById("auto-pedal-btn"));
    __publicField(this, "hudRank", document.getElementById("hud-rank"));
    __publicField(this, "hudRankTotal", document.getElementById("hud-rank-total"));
    __publicField(this, "hudTimer", document.getElementById("hud-timer"));
    __publicField(this, "hudProgressFill", document.getElementById("hud-progress-fill"));
    __publicField(this, "hudLevelBadge", document.getElementById("hud-level-badge"));
    __publicField(this, "hudWeatherBadge", document.getElementById("hud-weather-badge"));
    __publicField(this, "hudCash", document.getElementById("hud-cash"));
    __publicField(this, "hudSpeed", document.getElementById("hud-speed"));
    __publicField(this, "hudControlsHint", document.getElementById("hud-controls-hint"));
    __publicField(this, "countdownBanner", document.getElementById("countdown-banner"));
    __publicField(this, "trickPopup", document.getElementById("trick-popup"));
    __publicField(this, "splitDivider", document.getElementById("split-divider"));
    __publicField(this, "p2Hud", document.getElementById("p2-hud"));
    __publicField(this, "p2Rank", document.getElementById("p2-rank"));
    __publicField(this, "p2Speed", document.getElementById("p2-speed"));
    __publicField(this, "finishLevelNum", document.getElementById("finish-level-num"));
    __publicField(this, "finishLevelName", document.getElementById("finish-level-name"));
    __publicField(this, "finishTotalCash", document.getElementById("finish-total-cash"));
    __publicField(this, "finishPlaceTime", document.getElementById("finish-place-time"));
    __publicField(this, "finishUnlockBanner", document.getElementById("finish-unlock-banner"));
    __publicField(this, "leaderboardList", document.getElementById("leaderboard-list"));
    __publicField(this, "earnPlaceLabel", document.getElementById("earn-place-label"));
    __publicField(this, "earnPlaceVal", document.getElementById("earn-place-val"));
    __publicField(this, "earnTricksLabel", document.getElementById("earn-tricks-label"));
    __publicField(this, "earnTricksVal", document.getElementById("earn-tricks-val"));
    __publicField(this, "earnCashVal", document.getElementById("earn-cash-val"));
    __publicField(this, "earnTotalVal", document.getElementById("earn-total-val"));
    __publicField(this, "unlockBikeName", document.getElementById("unlock-bike-name"));
    __publicField(this, "unlockBikeCount", document.getElementById("unlock-bike-count"));
    __publicField(this, "unlockSegments", document.getElementById("unlock-segments"));
    __publicField(this, "nextBtn", document.getElementById("next-btn"));
    __publicField(this, "replayBtn", document.getElementById("replay-btn"));
    __publicField(this, "levelsBtn", document.getElementById("levels-btn"));
    __publicField(this, "isTouchDevice", window.matchMedia?.("(pointer: coarse)").matches || "ontouchstart" in window);
    __publicField(this, "rivalTags", /* @__PURE__ */ new Map());
    __publicField(this, "trickTimeout", null);
    __publicField(this, "copyTimeout", null);
    __publicField(this, "selectedLevelId", 1);
    __publicField(this, "activeTierIndex", 0);
    __publicField(this, "roomHostLevelPick", false);
    __publicField(this, "lastSave", null);
    __publicField(this, "lastRoomState", {
      roomCode: null,
      isHost: false,
      levelId: 1,
      entries: [],
      hasLocalP2: false
    });
    __publicField(this, "actions");
    __publicField(this, "projVec", new THREE5.Vector3());
    this.actions = actions;
    this.startBtn.addEventListener("click", () => {
      if (this.startBtn.dataset.gate === "loading") return;
      this.actions.onStartRace(this.selectedLevelId);
    });
    this.modeBotsBtn.addEventListener("click", () => this.actions.onSelectMode("bots"));
    this.modeFriendsBtn.addEventListener("click", () => this.actions.onSelectMode("friends"));
    this.prevLevelBtn.addEventListener("click", () => {
      if (this.selectedLevelId > 1) {
        this.actions.onSelectLevel(this.selectedLevelId - 1);
      }
    });
    this.nextLevelBtn.addEventListener("click", () => {
      const maxUnlocked = this.lastSave?.highestLevelUnlocked ?? 1;
      if (this.selectedLevelId < Math.min(TOTAL_LEVELS, maxUnlocked)) {
        this.actions.onSelectLevel(this.selectedLevelId + 1);
      }
    });
    this.browseLevelsBtn.addEventListener("click", () => this.openLevelModal(false));
    this.closeModalBtn.addEventListener("click", () => this.closeLevelModal());
    this.levelModal.addEventListener("click", (e) => {
      if (e.target === this.levelModal) this.closeLevelModal();
    });
    this.modalPrevRangeBtn.addEventListener("click", () => {
      if (this.activeTierIndex > 0) {
        this.activeTierIndex--;
        this.renderLevelModal();
      }
    });
    this.modalNextRangeBtn.addEventListener("click", () => {
      if (this.activeTierIndex < TIER_RANGES.length - 1) {
        this.activeTierIndex++;
        this.renderLevelModal();
      }
    });
    this.modalJumpUnlockedBtn.addEventListener("click", () => {
      const maxUnlocked = Math.max(1, Math.min(TOTAL_LEVELS, this.lastSave?.highestLevelUnlocked ?? 1));
      this.activeTierIndex = Math.min(
        TIER_RANGES.length - 1,
        Math.floor((maxUnlocked - 1) / PAGE_SIZE)
      );
      this.renderLevelModal();
    });
    this.closeLobbyBtn.addEventListener("click", () => this.closeLobbyModal());
    this.lobbyModal.addEventListener("click", (e) => {
      if (e.target === this.lobbyModal) this.closeLobbyModal();
    });
    this.createRoomBtn.addEventListener("click", () => {
      void (async () => {
        this.setLobbyStatus("Creating room...", true);
        this.createRoomBtn.disabled = true;
        const res = await this.actions.onCreateRoom(this.playerNameInput.value.trim());
        this.createRoomBtn.disabled = false;
        if (!res.ok) {
          this.setLobbyStatus(res.error ?? "Could not create the room.", false);
        } else {
          this.setLobbyStatus("", false);
        }
      })();
    });
    const submitJoin = async () => {
      const code = this.joinCodeInput.value.trim().toUpperCase();
      if (!code) {
        this.setLobbyStatus("Please enter a 6-character room code.", false);
        this.joinCodeInput.focus();
        return;
      }
      this.joinRoomBtn.disabled = true;
      this.setLobbyStatus("Joining room...", true);
      const res = await this.actions.onJoinRoom(code, this.playerNameInput.value.trim());
      this.joinRoomBtn.disabled = false;
      if (!res.ok) {
        this.setLobbyStatus(res.error ?? "Could not join room.", false);
      } else {
        this.joinCodeInput.value = "";
        this.setLobbyStatus("", false);
      }
    };
    this.joinRoomBtn.addEventListener("click", () => {
      void submitJoin();
    });
    this.joinCodeInput.addEventListener("input", () => {
      this.joinCodeInput.value = this.joinCodeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
    });
    this.joinCodeInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        void submitJoin();
      }
    });
    this.copyRoomBtn.addEventListener("click", () => {
      const code = this.lastRoomState.roomCode;
      if (!code) return;
      this.copyTextToClipboard(code);
      this.copyRoomBtn.textContent = "\u2713 COPIED!";
      this.copyRoomBtn.classList.add("copied");
      if (this.copyTimeout !== null) window.clearTimeout(this.copyTimeout);
      this.copyTimeout = window.setTimeout(() => {
        this.copyRoomBtn.textContent = "\u{1F4CB} COPY CODE";
        this.copyRoomBtn.classList.remove("copied");
      }, 1700);
    });
    this.leaveRoomBtn.addEventListener("click", () => {
      this.actions.onLeaveRoom();
    });
    this.roomPrevLevelBtn.addEventListener("click", () => {
      if (!this.lastRoomState.isHost) return;
      const next = Math.max(1, this.lastRoomState.levelId - 1);
      this.actions.onSelectRoomLevel(next);
    });
    this.roomNextLevelBtn.addEventListener("click", () => {
      if (!this.lastRoomState.isHost) return;
      const maxUnlocked = Math.max(1, Math.min(TOTAL_LEVELS, this.lastSave?.highestLevelUnlocked ?? 1));
      const next = Math.min(maxUnlocked, this.lastRoomState.levelId + 1);
      this.actions.onSelectRoomLevel(next);
    });
    this.roomAllLevelsBtn.addEventListener("click", () => {
      if (!this.lastRoomState.isHost) return;
      this.openLevelModal(true);
    });
    const submitFriend = () => {
      const name = this.friendNameInput.value.trim();
      this.actions.onAddFriend(name);
      this.friendNameInput.value = "";
      this.friendNameInput.focus();
    };
    this.addFriendBtn.addEventListener("click", submitFriend);
    this.friendNameInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        submitFriend();
      }
    });
    this.fillBotsBtn.addEventListener("click", () => this.actions.onFillBots());
    this.toggleP2Btn.addEventListener("click", () => this.actions.onToggleLocalP2());
    this.lobbyStartBtn.addEventListener("click", () => {
      if (this.startBtn.dataset.gate === "loading") return;
      if (this.lastRoomState.roomCode && !this.lastRoomState.isHost) return;
      const targetLevel = this.lastRoomState.roomCode ? this.lastRoomState.levelId : this.selectedLevelId;
      this.closeLobbyModal();
      this.actions.onStartRace(targetLevel);
    });
    this.muteBtn.addEventListener("click", () => {
      const muted = this.actions.onToggleMute();
      this.setMuteIcon(muted);
    });
    this.autoPedalBtn.addEventListener("click", () => {
      const active = this.actions.onToggleAutoPedal();
      this.setAutoPedalState(active);
    });
    this.nextBtn.addEventListener("click", () => this.actions.onNextLevel());
    this.replayBtn.addEventListener("click", () => this.actions.onReplay());
    this.levelsBtn.addEventListener("click", () => this.actions.onBackToLevels());
    if (this.isTouchDevice) {
      this.titleControlsNote.textContent = "Hold PEDAL to ride \xB7 Drag or tap \u25C0 \u25B6 to steer \xB7 Tap HOP / TRICK to clear hazards & score boosts!";
      this.hudControlsHint.classList.add("hidden");
    }
  }
  copyTextToClipboard(text) {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).catch(() => this.fallbackCopy(text));
    } else {
      this.fallbackCopy(text);
    }
  }
  fallbackCopy(text) {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    } catch {
    }
  }
  setLobbyStatus(msg, isInfo = false) {
    this.lobbyStatusMsg.textContent = msg;
    this.lobbyStatusMsg.classList.toggle("info", isInfo);
  }
  markReady() {
    this.startBtn.dataset.gate = "ready";
    this.startBtn.textContent = "PLAY";
  }
  isAnyModalOpen() {
    return !this.levelModal.classList.contains("hidden") || !this.lobbyModal.classList.contains("hidden");
  }
  setMuteIcon(muted) {
    this.muteBtn.textContent = muted ? "\u{1F507}" : "\u{1F50A}";
  }
  setAutoPedalState(active) {
    this.autoPedalBtn.textContent = active ? "AUTO PEDAL: ON" : "AUTO PEDAL: OFF";
    this.autoPedalBtn.classList.toggle("active", active);
  }
  openLevelModal(forRoomHost = false) {
    if (!this.lastSave) return;
    this.roomHostLevelPick = forRoomHost;
    const focusLvl = forRoomHost ? this.lastRoomState.levelId : this.selectedLevelId;
    this.activeTierIndex = Math.min(
      TIER_RANGES.length - 1,
      Math.floor((focusLvl - 1) / PAGE_SIZE)
    );
    this.renderLevelModal();
    this.levelModal.classList.remove("hidden");
  }
  closeLevelModal() {
    this.levelModal.classList.add("hidden");
    this.roomHostLevelPick = false;
  }
  openLobbyModal(focusJoin = false) {
    this.lobbyModal.classList.remove("hidden");
    if (focusJoin && !this.lastRoomState.roomCode) {
      window.setTimeout(() => this.joinCodeInput.focus(), 40);
    }
  }
  closeLobbyModal() {
    this.lobbyModal.classList.add("hidden");
  }
  renderModeBar(mode, botCount, roomState) {
    this.lastRoomState = roomState;
    this.modeBotsBtn.classList.toggle("active", mode === "bots");
    this.modeBotsBtn.setAttribute("aria-selected", String(mode === "bots"));
    this.modeFriendsBtn.classList.toggle("active", mode === "friends");
    this.modeFriendsBtn.setAttribute("aria-selected", String(mode === "friends"));
    this.modeBarActions.innerHTML = "";
    if (mode === "bots") {
      this.modeBarLabel.textContent = `Offline Pack: ${botCount} Bots (${botCount + 1} Racers)`;
      const presets = [6, 12, 20];
      for (const n of presets) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `pack-chip${botCount === n ? " active" : ""}`;
        btn.textContent = `${n}`;
        btn.addEventListener("click", () => this.actions.onSetBotCount(n));
        this.modeBarActions.appendChild(btn);
      }
      const minusBtn = document.createElement("button");
      minusBtn.type = "button";
      minusBtn.className = "pack-chip";
      minusBtn.textContent = "\u22122";
      minusBtn.addEventListener("click", () => this.actions.onSetBotCount(Math.max(1, botCount - 2)));
      const plusBtn = document.createElement("button");
      plusBtn.type = "button";
      plusBtn.className = "pack-chip";
      plusBtn.textContent = "+5";
      plusBtn.title = "Add more bots (no limit)";
      plusBtn.addEventListener("click", () => this.actions.onSetBotCount(botCount + 5));
      this.modeBarActions.append(minusBtn, plusBtn);
    } else if (!roomState.roomCode) {
      this.modeBarLabel.textContent = "Online Room \xB7 Create or Join with Code";
      const createBtn = document.createElement("button");
      createBtn.type = "button";
      createBtn.id = "quick-create-room-btn";
      createBtn.className = "pack-chip active";
      createBtn.textContent = "CREATE ROOM";
      createBtn.addEventListener("click", () => {
        this.actions.onCreateRoom(this.playerNameInput.value.trim());
        this.openLobbyModal(false);
      });
      const joinBtn = document.createElement("button");
      joinBtn.type = "button";
      joinBtn.id = "open-lobby-btn";
      joinBtn.className = "pack-chip lobby-open-btn";
      joinBtn.textContent = "JOIN ROOM";
      joinBtn.addEventListener("click", () => this.openLobbyModal(true));
      this.modeBarActions.append(createBtn, joinBtn);
    } else {
      const total = roomState.entries.length;
      const roleTag = roomState.isHost ? "Host" : "Joined";
      const p2Tag = roomState.hasLocalP2 ? " \xB7 P2" : "";
      this.modeBarLabel.textContent = `Room ${roomState.roomCode} (${roleTag}) \xB7 ${total} ${total === 1 ? "Racer" : "Racers"}${p2Tag}`;
      const copyQuick = document.createElement("button");
      copyQuick.type = "button";
      copyQuick.className = "pack-chip";
      copyQuick.textContent = `\u{1F4CB} ${roomState.roomCode}`;
      copyQuick.addEventListener("click", () => {
        this.copyTextToClipboard(roomState.roomCode);
        copyQuick.textContent = "\u2713 COPIED!";
        window.setTimeout(() => {
          copyQuick.textContent = `\u{1F4CB} ${roomState.roomCode}`;
        }, 1400);
      });
      const openLobby = document.createElement("button");
      openLobby.type = "button";
      openLobby.id = "open-lobby-btn";
      openLobby.className = "pack-chip lobby-open-btn";
      openLobby.textContent = "ROOM LOBBY";
      openLobby.addEventListener("click", () => this.openLobbyModal(false));
      this.modeBarActions.append(copyQuick, openLobby);
    }
    this.renderLobbyModal(roomState);
  }
  renderLobbyModal(roomState) {
    this.lastRoomState = roomState;
    const inRoom = Boolean(roomState.roomCode);
    this.lobbyEntryView.classList.toggle("hidden", inRoom);
    this.lobbyActiveView.classList.toggle("hidden", !inRoom);
    if (!inRoom) {
      this.lobbyRoomSub.textContent = "Create a room to invite friends or join with a 6-character code";
      return;
    }
    const code = roomState.roomCode;
    const count = roomState.entries.length;
    this.roomCodeDisplay.textContent = code;
    this.lobbyRoomSub.textContent = roomState.isHost ? `Hosting Room ${code} \xB7 Share this code to invite friends` : `Joined Room ${code} \xB7 Synced live with host`;
    const lvl = getLevelConfig(roomState.levelId);
    const maxUnlocked = Math.max(1, Math.min(TOTAL_LEVELS, this.lastSave?.highestLevelUnlocked ?? 1));
    this.roomLevelKicker.textContent = `LEVEL ${lvl.id} / ${TOTAL_LEVELS} \xB7 ${lvl.difficultyLabel.toUpperCase()}`;
    this.roomLevelName.textContent = roomState.isHost ? lvl.name : `${lvl.name} (Host's choice)`;
    this.roomLevelControls.classList.toggle("hidden", !roomState.isHost);
    this.roomPrevLevelBtn.disabled = roomState.levelId <= 1;
    this.roomNextLevelBtn.disabled = roomState.levelId >= maxUnlocked;
    this.lobbyHostControls.classList.toggle("hidden", !roomState.isHost);
    this.toggleP2Btn.classList.toggle("active", roomState.hasLocalP2);
    this.toggleP2Btn.textContent = roomState.hasLocalP2 ? "\u{1F3AE} LOCAL P2 ACTIVE \u2713 (Arrows / Enter)" : "\u{1F3AE} + LOCAL P2 (Arrows / Enter)";
    this.lobbyCountNote.textContent = count === 1 ? "1 Racer in Room \xB7 Share code or fill bots" : `${count} Racers Ready in Room`;
    this.lobbyStartBtn.classList.toggle("hidden", !roomState.isHost);
    this.lobbyWaitingPill.classList.toggle("hidden", roomState.isHost);
    this.lobbyRoster.innerHTML = "";
    for (const entry of roomState.entries) {
      const row = document.createElement("div");
      const isHuman = entry.role === "p1" || entry.role === "p2" || Boolean(entry.isRemote);
      row.className = `lobby-row${isHuman ? " is-human" : ""}`;
      const dot = document.createElement("span");
      dot.className = "bike-dot";
      dot.style.background = entry.shirtColor;
      const nameEl = document.createElement("span");
      nameEl.textContent = entry.isHost ? `${entry.name} \u2605` : entry.name;
      const badge = document.createElement("span");
      if (entry.role === "p1") {
        badge.className = "role-pill role-p1";
        badge.textContent = entry.isHost ? "HOST \xB7 YOU" : "YOU \xB7 P1";
      } else if (entry.role === "p2") {
        badge.className = "role-pill role-p2";
        badge.textContent = "P2 \xB7 ARROWS";
      } else if (entry.isRemote) {
        badge.className = "role-pill role-online";
        badge.textContent = entry.isHost ? "HOST \xB7 ONLINE" : "ONLINE";
      } else if (entry.role === "friend") {
        badge.className = "role-pill role-friend";
        badge.textContent = "FRIEND";
      } else {
        badge.className = "role-pill role-bot";
        badge.textContent = "BOT";
      }
      row.append(dot, nameEl, badge);
      if (roomState.isHost && entry.role !== "p1") {
        const rem = document.createElement("button");
        rem.type = "button";
        rem.className = "lobby-remove-btn";
        rem.textContent = "\u2715";
        rem.setAttribute("aria-label", `Remove ${entry.name}`);
        rem.addEventListener("click", () => this.actions.onRemoveLobbyEntry(entry.id));
        row.appendChild(rem);
      } else {
        const spacer = document.createElement("span");
        row.appendChild(spacer);
      }
      this.lobbyRoster.appendChild(row);
    }
  }
  renderLevelModal() {
    const save = this.lastSave;
    if (!save) return;
    const maxUnlocked = Math.max(1, Math.min(TOTAL_LEVELS, save.highestLevelUnlocked));
    const activeLvl = this.roomHostLevelPick ? this.lastRoomState.levelId : this.selectedLevelId;
    this.modalUnlockedSub.textContent = this.roomHostLevelPick ? `Room Host \xB7 ${maxUnlocked} / ${TOTAL_LEVELS} Unlocked (Complete each level to unlock the next)` : `${maxUnlocked} / ${TOTAL_LEVELS} Unlocked \xB7 Complete each level to unlock the next`;
    this.tierTabs.innerHTML = "";
    TIER_RANGES.forEach((tier, idx) => {
      const tab = document.createElement("button");
      tab.type = "button";
      const rangeLocked = tier.start > maxUnlocked;
      tab.className = `tier-tab${idx === this.activeTierIndex ? " active" : ""}${rangeLocked ? " locked-range" : ""}`;
      tab.textContent = rangeLocked ? `\u{1F512} ${tier.label}` : tier.label;
      tab.addEventListener("click", () => {
        this.activeTierIndex = idx;
        this.renderLevelModal();
      });
      this.tierTabs.appendChild(tab);
    });
    const range = TIER_RANGES[this.activeTierIndex];
    this.modalPageLabel.textContent = `Levels ${range.start}\u2013${range.end} (${this.activeTierIndex + 1} / ${TIER_RANGES.length})`;
    this.modalPrevRangeBtn.disabled = this.activeTierIndex <= 0;
    this.modalNextRangeBtn.disabled = this.activeTierIndex >= TIER_RANGES.length - 1;
    this.modalJumpUnlockedBtn.textContent = `Latest (Lv ${maxUnlocked})`;
    const frag = document.createDocumentFragment();
    for (let id = range.start; id <= range.end; id++) {
      const lvl = getLevelConfig(id);
      const unlocked = id <= maxUnlocked;
      const best = save.bestTimes[String(id)];
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `modal-lvl-btn${id === activeLvl ? " selected" : ""}${best ? " beaten" : ""}${unlocked ? "" : " locked"}`;
      btn.style.setProperty("--biome-col", lvl.biomeColor);
      btn.disabled = !unlocked;
      btn.setAttribute("aria-disabled", String(!unlocked));
      btn.title = unlocked ? `Level ${id}: ${lvl.name} (${lvl.difficultyLabel})` : `Locked \u2014 complete Level ${id - 1} to unlock`;
      btn.innerHTML = `
        <span class="modal-lvl-num">${unlocked ? id : "\u{1F512}"}</span>
        <span class="modal-lvl-info">${unlocked ? best ? `\u2713 ${best.toFixed(1)}s` : lvl.difficultyLabel : `Lv ${id}`}</span>
      `;
      if (unlocked) {
        btn.addEventListener("click", () => {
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
    this.modalLevelGrid.innerHTML = "";
    this.modalLevelGrid.appendChild(frag);
    this.modalLevelGrid.scrollTop = 0;
  }
  renderTitleMeta(save, selectedLevelId) {
    this.lastSave = save;
    this.selectedLevelId = selectedLevelId;
    const maxUnlocked = Math.max(1, Math.min(TOTAL_LEVELS, save.highestLevelUnlocked));
    this.titleCash.textContent = `$${save.totalCash.toLocaleString()}`;
    this.titleUnlocked.textContent = `UNLOCKED ${maxUnlocked} / ${TOTAL_LEVELS}`;
    this.bikeSelector.innerHTML = "";
    let shownLocked = false;
    for (const bike of BIKE_STYLES) {
      const unlocked = save.racesCompleted >= bike.unlockRaces;
      if (!unlocked) {
        if (shownLocked) continue;
        shownLocked = true;
      }
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = `bike-chip${save.selectedBikeId === bike.id ? " selected" : ""}${unlocked ? "" : " locked"}`;
      chip.innerHTML = `<span class="bike-dot" style="background:${bike.frameColor}"></span>${unlocked ? bike.name : `\u{1F512} ${bike.unlockRaces} ${bike.unlockRaces === 1 ? "race" : "races"}`}`;
      if (unlocked) {
        chip.addEventListener("click", () => this.actions.onSelectBike(bike.id));
      }
      this.bikeSelector.appendChild(chip);
    }
    const lvl = getLevelConfig(selectedLevelId);
    const best = save.bestTimes[String(lvl.id)];
    this.heroLevelNum.textContent = `LEVEL ${lvl.id} / ${TOTAL_LEVELS}`;
    this.heroDiffBadge.textContent = lvl.difficultyLabel;
    this.heroDiffBadge.className = `diff-badge diff-${lvl.difficultyLabel}`;
    this.heroBiomeBadge.textContent = lvl.biomeName;
    this.heroBiomeBadge.style.background = lvl.biomeColor;
    this.heroLevelName.textContent = lvl.name;
    this.heroLevelBest.textContent = best ? `\u23F1 ${best.toFixed(1)}s` : "";
    this.heroLevelMeta.textContent = `${lvl.subtitle} \xB7 Rivals ${Math.round(lvl.aiSpeedScale * 100)}%`;
    this.prevLevelBtn.disabled = selectedLevelId <= 1;
    this.nextLevelBtn.disabled = selectedLevelId >= maxUnlocked;
  }
  setScreen(screen, levelId, splitScreen = false) {
    this.titleScreen.classList.toggle("hidden", screen !== "title");
    const inRace = screen === "countdown" || screen === "playing";
    this.raceHud.classList.toggle("hidden", !inRace);
    this.finishScreen.classList.toggle("hidden", screen !== "gameover");
    this.touchControls.classList.toggle("hidden", !(inRace && this.isTouchDevice && !splitScreen));
    this.nameplatesLayer.classList.toggle("hidden", screen !== "playing");
    this.splitDivider.classList.toggle("hidden", !(inRace && splitScreen));
    this.p2Hud.classList.toggle("hidden", !(inRace && splitScreen));
    if (screen !== "title") {
      this.closeLevelModal();
      this.closeLobbyModal();
    }
    if (screen !== "countdown") {
      this.countdownBanner.classList.add("hidden");
    }
    if (!this.isTouchDevice) {
      this.hudControlsHint.textContent = splitScreen ? "P1: WASD + Space \xB7 P2: Arrow Keys + Enter" : "W / \u2191 Pedal \xB7 A / D Steer \xB7 S Brake \xB7 Space Hop / Trick";
    }
    const lvl = getLevelConfig(levelId);
    this.hudLevelBadge.textContent = `LEVEL ${lvl.id} / ${TOTAL_LEVELS} \u2022 ${lvl.name}`;
  }
  setWeatherBadge(weather) {
    const labels = {
      clear: { text: "\u2600\uFE0F CLEAR", color: "#ffe066" },
      rain: { text: "\u{1F327}\uFE0F RAIN", color: "#7dd3fc" },
      fog: { text: "\u{1F32B}\uFE0F FOG", color: "#e2e8f0" },
      night: { text: "\u{1F319} NIGHT", color: "#c4b5fd" }
    };
    const info = labels[weather];
    this.hudWeatherBadge.textContent = info.text;
    this.hudWeatherBadge.style.color = info.color;
  }
  clearNameplates() {
    this.nameplatesLayer.innerHTML = "";
    this.rivalTags.clear();
  }
  showCountdown(text) {
    if (!text) {
      this.countdownBanner.classList.add("hidden");
      return;
    }
    this.countdownBanner.classList.remove("hidden");
    this.countdownBanner.textContent = text;
    this.countdownBanner.style.color = text === "GO!" ? "#42e87d" : "#ffd43b";
  }
  showTrickPopup(label, points) {
    this.trickPopup.classList.remove("hazard");
    this.trickPopup.textContent = points > 0 ? `+${points} ${label}` : label;
    this.trickPopup.classList.add("show");
    if (this.trickTimeout !== null) clearTimeout(this.trickTimeout);
    this.trickTimeout = window.setTimeout(() => {
      this.trickPopup.classList.remove("show");
    }, 950);
  }
  showHazardPopup(label) {
    this.trickPopup.classList.add("hazard");
    this.trickPopup.textContent = label;
    this.trickPopup.classList.add("show");
    if (this.trickTimeout !== null) clearTimeout(this.trickTimeout);
    this.trickTimeout = window.setTimeout(() => {
      this.trickPopup.classList.remove("show");
      this.trickPopup.classList.remove("hazard");
    }, 880);
  }
  updateRaceHud(rank, totalRacers, raceTime, progress, cashPicked, speedKmh, p2Info) {
    this.hudRank.textContent = String(rank);
    this.hudRankTotal.textContent = `/${totalRacers}`;
    const mins = Math.floor(raceTime / 60);
    const secs = (raceTime % 60).toFixed(1).padStart(4, "0");
    this.hudTimer.textContent = `${mins}:${secs}`;
    this.hudProgressFill.style.width = `${Math.max(2, Math.min(100, progress * 100)).toFixed(1)}%`;
    this.hudCash.textContent = `$${cashPicked}`;
    this.hudSpeed.textContent = String(Math.round(speedKmh));
    if (p2Info) {
      this.p2Rank.textContent = `${p2Info.rank}/${totalRacers}`;
      this.p2Speed.textContent = `${Math.round(p2Info.speedKmh)} km/h`;
    }
  }
  updateRivalNameplates(rivals, player, camera, viewportW, viewportH, splitScreen = false) {
    const viewH = splitScreen ? viewportH * 0.5 : viewportH;
    const candidates = [];
    for (const r of rivals) {
      const key = `${r.role}_${r.name}`;
      let tag = this.rivalTags.get(key);
      if (!tag) {
        tag = document.createElement("div");
        tag.className = "rival-tag";
        tag.textContent = r.name;
        this.nameplatesLayer.appendChild(tag);
        this.rivalTags.set(key, tag);
      }
      const distS = r.s - player.s;
      if (distS < 0.5 || distS > 48) {
        tag.style.display = "none";
        continue;
      }
      this.projVec.copy(r.root.position);
      this.projVec.y += r.airHeight + 2.3;
      this.projVec.project(camera);
      if (this.projVec.z > 1 || this.projVec.z < -1) {
        tag.style.display = "none";
        continue;
      }
      const x = (this.projVec.x * 0.5 + 0.5) * viewportW;
      const y = (-this.projVec.y * 0.5 + 0.5) * viewH;
      if (x < 40 || x > viewportW - 40 || y < 56 || y > viewH - 24) {
        tag.style.display = "none";
        continue;
      }
      candidates.push({ racer: r, tag, x, y, dist: distS });
    }
    candidates.sort((a, b) => a.dist - b.dist);
    const placed = [];
    for (const c of candidates) {
      const collides = placed.some((p) => Math.abs(p.x - c.x) < 126 && Math.abs(p.y - c.y) < 28);
      if (collides || placed.length >= 4) {
        c.tag.style.display = "none";
      } else {
        placed.push({ x: c.x, y: c.y });
        c.tag.style.display = "block";
        c.tag.style.transform = `translate3d(${c.x.toFixed(1)}px, ${c.y.toFixed(1)}px, 0) translate(-50%, -100%)`;
      }
    }
  }
  renderFinishScreen(result, save) {
    this.lastSave = save;
    const lvl = getLevelConfig(result.levelId);
    const modeTag = result.mode === "friends" ? "FRIENDS RACE" : "OFFLINE BOTS";
    this.finishLevelNum.textContent = `LEVEL ${lvl.id} / ${TOTAL_LEVELS} \xB7 ${lvl.difficultyLabel.toUpperCase()} \xB7 ${modeTag}`;
    this.finishLevelName.textContent = lvl.name;
    this.finishTotalCash.textContent = `$${save.totalCash.toLocaleString()}`;
    this.finishPlaceTime.textContent = `${getOrdinal(result.place)} of ${result.totalRacers} \xB7 ${result.time.toFixed(2)} s`;
    this.leaderboardList.innerHTML = "";
    for (const entry of result.leaderboard) {
      const row = document.createElement("div");
      row.className = `lb-row${entry.isPlayer ? " is-player" : ""}`;
      const posClass = entry.place <= 3 ? ` p${entry.place}` : "";
      const timeStr = `${entry.projected ? "~" : ""}${entry.time.toFixed(2)}s`;
      const roleLabel = entry.role === "p1" ? "P1" : entry.role === "p2" ? "P2" : entry.role === "friend" ? "FRIEND" : "BOT";
      row.innerHTML = `
        <span class="lb-pos${posClass}">${entry.place}</span>
        <span>${entry.name}</span>
        <span class="role-pill role-${entry.role}">${roleLabel}</span>
        <span class="lb-time">${timeStr}</span>
      `;
      this.leaderboardList.appendChild(row);
    }
    this.earnPlaceLabel.textContent = `\u{1F3C1} ${getOrdinal(result.place)} place`;
    this.earnPlaceVal.textContent = `+$${result.placeReward}`;
    this.earnTricksLabel.textContent = `\u2B50 Tricks ${result.trickPoints}`;
    this.earnTricksVal.textContent = `+$${result.trickBonusCash}`;
    this.earnCashVal.textContent = `+$${result.cashPickedUp}`;
    this.earnTotalVal.textContent = `+$${result.totalEarned}`;
    const nextBike = BIKE_STYLES.find((b) => save.racesCompleted < b.unlockRaces) ?? BIKE_STYLES[BIKE_STYLES.length - 1];
    const target = Math.max(1, nextBike.unlockRaces);
    const current = Math.min(target, save.racesCompleted);
    const allUnlocked = save.racesCompleted >= BIKE_STYLES[BIKE_STYLES.length - 1].unlockRaces;
    this.unlockBikeName.textContent = allUnlocked ? `\u{1F6B2} ALL BIKES UNLOCKED!` : `\u{1F6B2} ${nextBike.name.toUpperCase()} \xB7 AT ${target} RACES`;
    this.unlockBikeCount.textContent = `${current}/${target}`;
    const segCount = Math.min(10, target);
    const filledSegs = Math.round(current / target * segCount);
    this.unlockSegments.innerHTML = "";
    this.unlockSegments.style.gridTemplateColumns = `repeat(${segCount}, 1fr)`;
    for (let i = 0; i < segCount; i++) {
      const seg = document.createElement("div");
      seg.className = `unlock-seg${i < filledSegs ? " filled" : ""}`;
      this.unlockSegments.appendChild(seg);
    }
    const isLastLevel = result.levelId >= TOTAL_LEVELS;
    if (isLastLevel) {
      this.finishUnlockBanner.textContent = `\u{1F3C6} ALL ${TOTAL_LEVELS} LEVELS COMPLETE! GRAND CHAMPION!`;
      this.finishUnlockBanner.classList.remove("hidden");
      this.nextBtn.textContent = "TOUR COMPLETE \xB7 LEVEL 1";
    } else if (result.newlyUnlockedLevel) {
      this.finishUnlockBanner.textContent = `\u{1F513} LEVEL ${result.newlyUnlockedLevel} UNLOCKED!`;
      this.finishUnlockBanner.classList.remove("hidden");
      this.nextBtn.textContent = `PLAY LEVEL ${result.levelId + 1} \u25B6`;
    } else {
      this.finishUnlockBanner.classList.add("hidden");
      this.nextBtn.textContent = `NEXT \xB7 LEVEL ${result.levelId + 1} \u25B6`;
    }
  }
};

// src/roomSync.ts
var DEFAULT_SERVER_URL = "wss://veltrix-rooms.onrender.com/ws";
var LOCAL_SERVER_URL = "ws://localhost:8080/ws";
var REQUEST_TIMEOUT_MS = 6e4;
var STATE_SEND_INTERVAL_MS = 125;
function resolveServerUrl() {
  try {
    const params = new URLSearchParams(window.location.search);
    const override = params.get("server");
    if (override) return override;
    const host = window.location.hostname;
    if (!host || host === "localhost" || host === "127.0.0.1" || host.endsWith(".local")) {
      return LOCAL_SERVER_URL;
    }
  } catch {
  }
  return DEFAULT_SERVER_URL;
}
function makePeerId() {
  let id = "p";
  for (let i = 0; i < 12; i++) id += Math.floor(Math.random() * 16).toString(16);
  return id;
}
var RoomSyncManager = class {
  constructor(callbacks) {
    __publicField(this, "localPeerId");
    __publicField(this, "socket", null);
    __publicField(this, "serverUrl");
    __publicField(this, "callbacks");
    __publicField(this, "currentRoom", null);
    __publicField(this, "isHostFlag", false);
    __publicField(this, "pending", /* @__PURE__ */ new Map());
    __publicField(this, "requestSeq", 0);
    __publicField(this, "lastStateSentAt", 0);
    __publicField(this, "closing", false);
    this.callbacks = callbacks;
    this.localPeerId = makePeerId();
    this.serverUrl = resolveServerUrl();
  }
  get snapshot() {
    return this.currentRoom;
  }
  get isHost() {
    return this.isHostFlag;
  }
  get roomCode() {
    return this.currentRoom?.roomCode ?? null;
  }
  get connected() {
    return !!this.socket && this.socket.readyState === WebSocket.OPEN;
  }
  async createRoom(hostName, levelId) {
    const ready = await this.ensureSocket();
    if (!ready.ok) return ready;
    this.leaveRoomLocal();
    const res = await this.request({
      t: "create",
      name: hostName.trim() || "Host",
      levelId,
      peerId: this.localPeerId
    });
    if (!res.ok) return res;
    this.currentRoom = res.value;
    this.isHostFlag = true;
    return { ok: true, snapshot: res.value };
  }
  async joinRoom(rawCode, playerName) {
    const code = normalizeRoomCode(rawCode);
    if (code.length < 4) {
      return { ok: false, error: "Please enter a 6-character room code." };
    }
    const ready = await this.ensureSocket();
    if (!ready.ok) return ready;
    this.leaveRoomLocal();
    const res = await this.request({
      t: "join",
      code,
      name: playerName.trim() || "Rider",
      peerId: this.localPeerId
    });
    if (!res.ok) return res;
    this.currentRoom = res.value;
    this.isHostFlag = res.value.hostPeerId === this.localPeerId;
    return { ok: true, snapshot: res.value };
  }
  updateHostRoom(members, levelId) {
    if (!this.currentRoom || !this.isHostFlag) return;
    this.sendRaw({
      t: "lobby",
      levelId,
      members: members.map((m) => ({ ...m }))
    });
  }
  broadcastRaceStart(levelId) {
    if (!this.currentRoom || !this.isHostFlag) return;
    this.sendRaw({ t: "start", levelId });
  }
  setRoomStatusLobby() {
    if (!this.currentRoom || !this.isHostFlag) return;
    this.sendRaw({ t: "lobby_status" });
  }
  leaveRoom(notifyPeers = true) {
    if (notifyPeers && this.currentRoom) this.sendRaw({ t: "leave" });
    this.leaveRoomLocal();
    if (this.socket) {
      this.closing = true;
      try {
        this.socket.close();
      } catch {
      }
      this.socket = null;
      this.closing = false;
    }
    this.callbacks.onConnectionChange?.("offline");
  }
  sendRaceState(state) {
    if (!this.currentRoom || !this.connected) return;
    const now = Date.now();
    if (now - this.lastStateSentAt < STATE_SEND_INTERVAL_MS) return;
    this.lastStateSentAt = now;
    this.sendRaw({
      t: "pos",
      s: round(state.s, 2),
      lateral: round(state.lateral, 2),
      speed: round(state.speed, 2),
      heading: round(state.heading, 3),
      air: round(state.air, 2),
      crash: state.crash,
      fin: state.finished,
      ft: round(state.finishTime, 2),
      st: now
    });
  }
  toLocalRoster(snapshot) {
    const mapped = [];
    for (const m of snapshot.members) {
      if (m.peerId === this.localPeerId) {
        mapped.push({ ...m, role: "p1", isRemote: false });
      } else if (m.role === "p1") {
        mapped.push({ ...m, role: "friend", isRemote: true });
      } else {
        mapped.push({ ...m });
      }
    }
    mapped.sort((a, b) => {
      if (a.role === "p1") return -1;
      if (b.role === "p1") return 1;
      if (a.role === "p2") return -1;
      if (b.role === "p2") return 1;
      return 0;
    });
    return mapped;
  }
  leaveRoomLocal() {
    this.currentRoom = null;
    this.isHostFlag = false;
  }
  ensureSocket() {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      return Promise.resolve({ ok: true, snapshot: null });
    }
    if (this.socket && this.socket.readyState === WebSocket.CONNECTING) {
      return new Promise((resolve) => {
        const timer = window.setTimeout(() => resolve({ ok: false, error: "The room server is not responding. Please try again." }), REQUEST_TIMEOUT_MS);
        const onOpen = () => {
          window.clearTimeout(timer);
          this.socket?.removeEventListener("open", onOpen);
          resolve({ ok: true, snapshot: null });
        };
        this.socket?.addEventListener("open", onOpen);
      });
    }
    this.callbacks.onConnectionChange?.("connecting");
    return new Promise((resolve) => {
      let settled = false;
      const finish = (result) => {
        if (settled) return;
        settled = true;
        resolve(result);
      };
      let socket;
      try {
        socket = new WebSocket(this.serverUrl);
      } catch {
        finish({ ok: false, error: "Could not reach the room server." });
        return;
      }
      this.socket = socket;
      const timer = window.setTimeout(() => {
        try {
          socket.close();
        } catch {
        }
        finish({ ok: false, error: "The room server did not wake up in time. Please try again." });
      }, REQUEST_TIMEOUT_MS);
      socket.addEventListener("open", () => {
        window.clearTimeout(timer);
        this.callbacks.onConnectionChange?.("online");
        finish({ ok: true, snapshot: null });
      });
      socket.addEventListener("error", () => {
        window.clearTimeout(timer);
        finish({ ok: false, error: "Could not reach the room server. Check your internet connection and try again." });
      });
      socket.addEventListener("close", () => {
        window.clearTimeout(timer);
        this.socket = null;
        this.callbacks.onConnectionChange?.("offline");
        if (!this.closing && this.currentRoom) {
          const reason = "Disconnected from the room server.";
          this.currentRoom = null;
          this.isHostFlag = false;
          this.callbacks.onRoomClosed(reason);
        }
        for (const [, resolvePending] of this.pending) {
          resolvePending({ ok: false, error: "Lost connection to the room server." });
        }
        this.pending.clear();
      });
      socket.addEventListener("message", (ev) => this.handleMessage(ev.data));
    });
  }
  request(payload) {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
      return Promise.resolve({ ok: false, error: "Not connected to the room server." });
    }
    const requestId = `r${++this.requestSeq}`;
    return new Promise((resolve) => {
      const timer = window.setTimeout(() => {
        this.pending.delete(requestId);
        resolve({ ok: false, error: "The room server did not respond. Please try again." });
      }, REQUEST_TIMEOUT_MS);
      this.pending.set(requestId, (result) => {
        window.clearTimeout(timer);
        this.pending.delete(requestId);
        resolve(result);
      });
      this.sendRaw({ ...payload, requestId });
    });
  }
  sendRaw(payload) {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) return;
    try {
      this.socket.send(JSON.stringify(payload));
    } catch {
    }
  }
  handleMessage(raw) {
    if (typeof raw !== "string") return;
    let msg = null;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    if (!msg || typeof msg !== "object") return;
    const requestId = typeof msg.requestId === "string" ? msg.requestId : null;
    const settle = (result) => {
      if (!requestId) return false;
      const resolver = this.pending.get(requestId);
      if (!resolver) return false;
      resolver(result);
      return true;
    };
    switch (msg.t) {
      case "room": {
        const snapshot = msg.snapshot;
        if (!snapshot) return;
        const isSelfHost = snapshot.hostPeerId === this.localPeerId;
        if (settle({ ok: true, value: snapshot })) {
          this.currentRoom = snapshot;
          this.isHostFlag = isSelfHost;
          return;
        }
        if (!this.currentRoom) return;
        const stillInRoom = snapshot.members.some((m) => m.peerId === this.localPeerId);
        if (!stillInRoom) {
          this.currentRoom = null;
          this.isHostFlag = false;
          this.callbacks.onRoomClosed("You were removed from the room.");
          return;
        }
        this.currentRoom = snapshot;
        this.isHostFlag = isSelfHost;
        this.callbacks.onRoomUpdated(snapshot);
        return;
      }
      case "start": {
        if (!this.currentRoom) return;
        this.currentRoom = msg.snapshot;
        this.callbacks.onRaceStarted(Number(msg.levelId) || 1, msg.snapshot);
        return;
      }
      case "host": {
        if (!this.currentRoom) return;
        this.currentRoom = { ...this.currentRoom, hostPeerId: String(msg.hostPeerId) };
        this.isHostFlag = msg.hostPeerId === this.localPeerId;
        this.callbacks.onRoomUpdated(this.currentRoom);
        return;
      }
      case "left": {
        this.callbacks.onPeerLeft?.(String(msg.peerId), String(msg.name ?? ""));
        return;
      }
      case "pos": {
        if (!this.callbacks.onRaceState) return;
        this.callbacks.onRaceState(String(msg.peerId), {
          s: Number(msg.s) || 0,
          lateral: Number(msg.lateral) || 0,
          speed: Number(msg.speed) || 0,
          heading: Number(msg.heading) || 0,
          air: Number(msg.air) || 0,
          crash: String(msg.crash ?? "none"),
          finished: !!msg.fin,
          finishTime: Number(msg.ft) || 0,
          at: Date.now()
        });
        return;
      }
      case "closed": {
        if (!this.currentRoom) return;
        this.currentRoom = null;
        this.isHostFlag = false;
        this.callbacks.onRoomClosed(String(msg.reason ?? "The room was closed."));
        return;
      }
      case "error": {
        if (settle({ ok: false, error: String(msg.message ?? "Something went wrong.") })) return;
        if (this.currentRoom) {
          this.callbacks.onRoomClosed(String(msg.message ?? "The room was closed."));
        }
        return;
      }
      case "hb": {
        this.sendRaw({ t: "ping", ts: Date.now() });
        return;
      }
      default:
        return;
    }
  }
};
function normalizeRoomCode(raw) {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
}
function round(value, digits) {
  const factor = Math.pow(10, digits);
  return Math.round((Number(value) || 0) * factor) / factor;
}

// src/shaderWarmup.ts
import * as THREE6 from "three";
async function warmupShaders({ renderer, scene, camera, composer }) {
  const saved = [];
  scene.traverse((obj) => {
    if (obj instanceof THREE6.Light || obj instanceof THREE6.Camera) return;
    if (!obj.visible || obj.frustumCulled) {
      saved.push({ obj, visible: obj.visible, frustumCulled: obj.frustumCulled });
      obj.visible = true;
      obj.frustumCulled = false;
    }
  });
  const prevTarget = renderer.getRenderTarget();
  const usesOffscreenPass = composer !== void 0 && composer.passes.filter((pass) => pass.enabled).length > 1;
  try {
    if (usesOffscreenPass && composer) {
      renderer.setRenderTarget(composer.readBuffer);
    }
    await renderer.compileAsync(scene, camera);
    if (usesOffscreenPass) renderer.setRenderTarget(prevTarget);
    if (composer) composer.render();
    else renderer.render(scene, camera);
    await new Promise((resolve) => requestAnimationFrame(() => resolve()));
  } finally {
    if (usesOffscreenPass) renderer.setRenderTarget(prevTarget);
    for (const entry of saved) {
      entry.obj.visible = entry.visible;
      entry.obj.frustumCulled = entry.frustumCulled;
    }
  }
}

// src/motionBlur.ts
import * as THREE7 from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
var RadialMotionBlurShader = {
  uniforms: {
    tDiffuse: { value: null },
    uStrength: { value: 0 },
    uBoost: { value: 0 },
    uStrength2: { value: 0 },
    uBoost2: { value: 0 },
    uSplitScreen: { value: 0 },
    uAspect: { value: 1.777 },
    uTime: { value: 0 }
  },
  vertexShader: (
    /* glsl */
    `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `
  ),
  fragmentShader: (
    /* glsl */
    `
    uniform sampler2D tDiffuse;
    uniform float uStrength;
    uniform float uBoost;
    uniform float uStrength2;
    uniform float uBoost2;
    uniform float uSplitScreen;
    uniform float uAspect;
    uniform float uTime;

    varying vec2 vUv;

    float hash11(float p) {
      p = fract(p * 0.1031);
      p *= p + 33.33;
      p *= p + p;
      return fract(p);
    }

    void main() {
      // Determine active viewport slice (full-screen vs. top/bottom split-screen)
      float isTop = step(0.5, vUv.y);
      float strength = uSplitScreen > 0.5 ? mix(uStrength2, uStrength, isTop) : uStrength;
      float boost = uSplitScreen > 0.5 ? mix(uBoost2, uBoost, isTop) : uBoost;

      // Fast path when stationary, in menus, or crashed
      if (strength < 0.002) {
        gl_FragColor = texture2D(tDiffuse, vUv);
        return;
      }

      vec2 localUv = vUv;
      float uvMinY = 0.0;
      float uvMaxY = 1.0;
      float effAspect = uAspect;

      if (uSplitScreen > 0.5) {
        if (isTop > 0.5) {
          localUv.y = (vUv.y - 0.5) * 2.0;
          uvMinY = 0.502;
          uvMaxY = 1.0;
        } else {
          localUv.y = vUv.y * 2.0;
          uvMinY = 0.0;
          uvMaxY = 0.498;
        }
        effAspect = uAspect * 2.0;
      }

      // Focal center sits near the cyclist / road vanishing point
      vec2 center = vec2(0.5, 0.44);
      vec2 delta = localUv - center;
      vec2 scaledDelta = vec2(delta.x * min(effAspect, 1.75), delta.y * 1.12);
      float dist = length(scaledDelta);

      // Keep center crisp so cyclist, road, obstacles, and traffic stay easy to read
      float edgeMask = smoothstep(0.24, 0.84, dist);
      if (edgeMask < 0.001) {
        gl_FragColor = texture2D(tDiffuse, vUv);
        return;
      }

      // Direction vector in full-texture UV space
      vec2 dirUv = delta;
      if (uSplitScreen > 0.5) {
        dirUv.y *= 0.5;
      }

      // Radial blur magnitude scales smoothly with speed & boost
      float blurScale = (strength * 0.042 + boost * 0.020) * edgeMask;

      // 8-tap weighted radial blur toward focal center (inward streaks mimic forward rush)
      vec4 acc = texture2D(tDiffuse, vUv) * 0.24;
      float weightSum = 0.24;

      const int SAMPLES = 7;
      for (int i = 1; i <= SAMPLES; i++) {
        float fi = float(i) / float(SAMPLES);
        float w = mix(0.18, 0.04, fi);
        vec2 sampleUv = vUv - dirUv * (fi * blurScale);
        sampleUv.x = clamp(sampleUv.x, 0.001, 0.999);
        sampleUv.y = clamp(sampleUv.y, uvMinY + 0.001, uvMaxY - 0.001);
        acc += texture2D(tDiffuse, sampleUv) * w;
        weightSum += w;
      }

      vec3 col = acc.rgb / weightSum;

      // Subtle peripheral chromatic split at very high speed / boost
      float chromaAmt = (max(0.0, strength - 0.45) * 0.006 + boost * 0.005) * edgeMask;
      if (chromaAmt > 0.0005) {
        vec2 uvR = vec2(
          clamp(vUv.x - dirUv.x * chromaAmt, 0.001, 0.999),
          clamp(vUv.y - dirUv.y * chromaAmt, uvMinY + 0.001, uvMaxY - 0.001)
        );
        vec2 uvB = vec2(
          clamp(vUv.x + dirUv.x * chromaAmt, 0.001, 0.999),
          clamp(vUv.y + dirUv.y * chromaAmt, uvMinY + 0.001, uvMaxY - 0.001)
        );
        col.r = mix(col.r, texture2D(tDiffuse, uvR).r, 0.45);
        col.b = mix(col.b, texture2D(tDiffuse, uvB).b, 0.45);
      }

      // Subtle animated radial wind/speed streaks around the outer viewport rim
      float streakMask = smoothstep(0.42, 0.96, dist);
      if (streakMask > 0.001) {
        float angle = atan(scaledDelta.y, scaledDelta.x);
        float sector = floor(angle * 22.0);
        float fracSector = fract(angle * 22.0);
        float blade = smoothstep(0.0, 0.16, fracSector) * smoothstep(1.0, 0.84, fracSector);
        float rnd = hash11(sector + 17.3);
        float pulse = sin(uTime * (14.0 + rnd * 10.0) + rnd * 62.83) * 0.5 + 0.5;
        float streak = blade * pow(pulse, 2.2) * step(0.38, rnd);
        vec3 streakCol = mix(vec3(0.95, 0.98, 1.0), vec3(1.0, 0.92, 0.65), boost * 0.7);
        float streakAlpha = streak * streakMask * (strength * 0.14 + boost * 0.12);
        col += streakCol * streakAlpha;
      }

      gl_FragColor = vec4(col, 1.0);
    }
  `
  )
};
var MotionBlurPipeline = class {
  constructor(renderer, scene, camera, lowPower = false) {
    __publicField(this, "composer");
    __publicField(this, "renderer");
    __publicField(this, "scene");
    __publicField(this, "renderPass");
    __publicField(this, "blurPass");
    __publicField(this, "outputPass");
    __publicField(this, "enabled", true);
    this.renderer = renderer;
    this.scene = scene;
    this.enabled = !lowPower;
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    const pr = Math.min(window.devicePixelRatio || 1, lowPower ? 1 : 1.5);
    const rt = new THREE7.WebGLRenderTarget(Math.round(w * pr), Math.round(h * pr), {
      type: lowPower ? THREE7.UnsignedByteType : THREE7.HalfFloatType,
      samples: lowPower ? 0 : 4
    });
    this.composer = new EffectComposer(renderer, rt);
    this.composer.setPixelRatio(pr);
    this.composer.setSize(w, h);
    this.renderPass = new RenderPass(scene, camera);
    this.blurPass = new ShaderPass(RadialMotionBlurShader);
    this.outputPass = new OutputPass();
    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.blurPass);
    this.composer.addPass(this.outputPass);
  }
  setEnabled(enabled) {
    this.enabled = enabled;
  }
  setSize(width, height) {
    const w = Math.max(1, width);
    const h = Math.max(1, height);
    const pr = Math.min(window.devicePixelRatio || 1, this.enabled ? 1.5 : 1);
    this.composer.setPixelRatio(pr);
    this.composer.setSize(w, h);
    this.blurPass.uniforms.uAspect.value = w / h;
  }
  render(params) {
    const { splitActive, width, height, camera, camera2, strength1, boost1, strength2, boost2, elapsed } = params;
    if (!this.enabled) {
      this.renderer.setRenderTarget(null);
      if (!splitActive) {
        if (Math.abs(camera.aspect - width / Math.max(1, height)) > 0.01) {
          camera.aspect = width / Math.max(1, height);
          camera.updateProjectionMatrix();
        }
        this.renderer.setScissorTest(false);
        this.renderer.setViewport(0, 0, width, height);
        this.renderer.render(this.scene, camera);
        return;
      }
      const halfH2 = Math.floor(height / 2);
      const topH2 = height - halfH2;
      this.renderer.setScissorTest(true);
      camera.aspect = width / Math.max(1, topH2);
      camera.updateProjectionMatrix();
      this.renderer.setViewport(0, halfH2, width, topH2);
      this.renderer.setScissor(0, halfH2, width, topH2);
      this.renderer.render(this.scene, camera);
      camera2.aspect = width / Math.max(1, halfH2);
      camera2.updateProjectionMatrix();
      this.renderer.setViewport(0, 0, width, halfH2);
      this.renderer.setScissor(0, 0, width, halfH2);
      this.renderer.render(this.scene, camera2);
      this.renderer.setScissorTest(false);
      this.renderer.setViewport(0, 0, width, height);
      return;
    }
    const u = this.blurPass.uniforms;
    u.uStrength.value = strength1;
    u.uBoost.value = boost1;
    u.uStrength2.value = strength2;
    u.uBoost2.value = boost2;
    u.uSplitScreen.value = splitActive ? 1 : 0;
    u.uAspect.value = width / Math.max(1, height);
    u.uTime.value = elapsed;
    if (!splitActive) {
      if (Math.abs(camera.aspect - width / Math.max(1, height)) > 0.01) {
        camera.aspect = width / Math.max(1, height);
        camera.updateProjectionMatrix();
      }
      this.renderPass.camera = camera;
      this.renderPass.enabled = true;
      this.renderer.setScissorTest(false);
      this.composer.render();
      return;
    }
    const rt = this.composer.readBuffer;
    const rtW = rt.width;
    const rtH = rt.height;
    const halfH = Math.floor(rtH / 2);
    const topH = rtH - halfH;
    this.renderer.setRenderTarget(rt);
    this.renderer.setScissorTest(true);
    camera.aspect = width / Math.max(1, height - Math.floor(height / 2));
    camera.updateProjectionMatrix();
    this.renderer.setViewport(0, halfH, rtW, topH);
    this.renderer.setScissor(0, halfH, rtW, topH);
    this.renderer.clear();
    this.renderer.render(this.scene, camera);
    camera2.aspect = width / Math.max(1, Math.floor(height / 2));
    camera2.updateProjectionMatrix();
    this.renderer.setViewport(0, 0, rtW, halfH);
    this.renderer.setScissor(0, 0, rtW, halfH);
    this.renderer.clear();
    this.renderer.render(this.scene, camera2);
    this.renderer.setScissorTest(false);
    this.renderer.setViewport(0, 0, rtW, rtH);
    this.renderer.setRenderTarget(null);
    this.renderPass.enabled = false;
    this.composer.render();
    this.renderPass.enabled = true;
  }
};

// src/main.ts
var SAVE_KEY = "bicycle_rush_save_v1";
var DEFAULT_FRIEND_NAMES = ["Alex", "Maya", "Sam", "Chloe", "Liam", "Zoe", "Noah", "Ruby", "Leo", "Freya", "Oscar", "Isla"];
var FRIEND_SHIRT_COLORS = ["#38bdf8", "#a3e635", "#f59e0b", "#c084fc", "#2dd4bf", "#fb7185", "#facc15", "#60a5fa"];
var FRIEND_FRAME_COLORS = ["#06b6d4", "#10b981", "#f97316", "#8b5cf6", "#ec4899", "#ef4444", "#eab308", "#3b82f6"];
var RAIN_COUNT = 420;
var BicycleRushGame = class {
  constructor() {
    __publicField(this, "canvas", document.getElementById("game-canvas"));
    /** Phones get a lighter render profile: fewer pixels, no MSAA, smaller shadows, no motion-blur pass. */
    __publicField(this, "isMobile", window.matchMedia?.("(pointer: coarse)").matches === true || "ontouchstart" in window || Math.min(window.innerWidth, window.innerHeight) <= 480);
    __publicField(this, "pixelRatioCap", 0);
    __publicField(this, "frameBudgetFrames", 0);
    __publicField(this, "frameBudgetTime", 0);
    __publicField(this, "adaptiveSteps", 0);
    __publicField(this, "hidden", false);
    __publicField(this, "rafId", 0);
    __publicField(this, "fpsFrames", 0);
    __publicField(this, "fpsTime", 0);
    __publicField(this, "fps", 0);
    __publicField(this, "renderer");
    __publicField(this, "scene", new THREE8.Scene());
    __publicField(this, "camera");
    __publicField(this, "camera2");
    __publicField(this, "motionBlur");
    __publicField(this, "timer", new THREE8.Timer());
    __publicField(this, "audio", new RushAudio());
    __publicField(this, "ui");
    __publicField(this, "roomSync");
    __publicField(this, "remoteRacersByPeer", /* @__PURE__ */ new Map());
    __publicField(this, "remotePeerByRacer", /* @__PURE__ */ new Map());
    __publicField(this, "remoteStates", /* @__PURE__ */ new Map());
    // Lighting, Atmosphere & Dynamic Weather (constant light count for zero shader recompiles)
    __publicField(this, "hemiLight");
    __publicField(this, "sunLight");
    __publicField(this, "rimLight");
    __publicField(this, "playerTorchSpot");
    __publicField(this, "rivalTorchSpot");
    __publicField(this, "carSpotA");
    __publicField(this, "carSpotB");
    __publicField(this, "skyMat");
    __publicField(this, "skyDome");
    __publicField(this, "sunMesh");
    __publicField(this, "rainLines");
    __publicField(this, "rainMat");
    __publicField(this, "rainOffsets");
    __publicField(this, "rainPositions");
    // Weather interpolation state
    __publicField(this, "currentWeather", "clear");
    __publicField(this, "forcedWeather", null);
    __publicField(this, "rainStrength", 0);
    __publicField(this, "torchBoostFactor", 0.75);
    __publicField(this, "targetZenith", new THREE8.Color());
    __publicField(this, "targetHorizon", new THREE8.Color());
    __publicField(this, "targetGround", new THREE8.Color());
    __publicField(this, "targetFogCol", new THREE8.Color());
    __publicField(this, "targetHemiSky", new THREE8.Color());
    __publicField(this, "targetHemiGround", new THREE8.Color());
    __publicField(this, "targetSunCol", new THREE8.Color());
    __publicField(this, "targetSunDiscCol", new THREE8.Color());
    // Loaded templates
    __publicField(this, "cyclistTemplate", null);
    __publicField(this, "propTemplates", null);
    // Active level & entities
    __publicField(this, "track", null);
    __publicField(this, "player", null);
    __publicField(this, "player2", null);
    __publicField(this, "rivals", []);
    __publicField(this, "allRacers", []);
    __publicField(this, "particlePool", []);
    // Mode & Lobby state
    __publicField(this, "gameMode", "bots");
    __publicField(this, "botCount", 8);
    __publicField(this, "hasLocalP2", false);
    __publicField(this, "lobbyEntries", []);
    __publicField(this, "nextFriendSeq", 1);
    __publicField(this, "nextBotSeq", 1);
    // Game state
    __publicField(this, "save", structuredClone(DEFAULT_SAVE));
    __publicField(this, "screen", "title");
    __publicField(this, "currentLevelId", 1);
    __publicField(this, "countdownTimer", 0);
    __publicField(this, "lastCountdownStep", -1);
    __publicField(this, "raceTime", 0);
    __publicField(this, "cashPickedUp", 0);
    __publicField(this, "trickPoints", 0);
    __publicField(this, "hazardHits", 0);
    __publicField(this, "barrierStops", 0);
    __publicField(this, "carHits", 0);
    __publicField(this, "crashes", 0);
    __publicField(this, "paused", false);
    __publicField(this, "elapsed", 0);
    __publicField(this, "cameraShake", 0);
    __publicField(this, "camera2Shake", 0);
    __publicField(this, "blurStrength1", 0);
    __publicField(this, "blurBoost1", 0);
    __publicField(this, "blurStrength2", 0);
    __publicField(this, "blurBoost2", 0);
    __publicField(this, "camPos", new THREE8.Vector3());
    __publicField(this, "camLook", new THREE8.Vector3());
    __publicField(this, "cam2Pos", new THREE8.Vector3());
    __publicField(this, "cam2Look", new THREE8.Vector3());
    // Inputs
    __publicField(this, "keys", /* @__PURE__ */ new Set());
    __publicField(this, "touchLeft", false);
    __publicField(this, "touchRight", false);
    __publicField(this, "touchBrake", false);
    __publicField(this, "touchAccel", false);
    __publicField(this, "dragSteer", 0);
    __publicField(this, "dragPointerId", null);
    __publicField(this, "dragStartX", 0);
    __publicField(this, "hopQueued", false);
    __publicField(this, "p2HopQueued", false);
    __publicField(this, "prevGamepadHop", false);
    __publicField(this, "tmpVecA", new THREE8.Vector3());
    __publicField(this, "tmpVecB", new THREE8.Vector3());
    __publicField(this, "tmpVecC", new THREE8.Vector3());
    __publicField(this, "tmpSample", {
      position: new THREE8.Vector3(),
      tangent: new THREE8.Vector3(),
      right: new THREE8.Vector3(),
      up: new THREE8.Vector3()
    });
    this.renderer = new THREE8.WebGLRenderer({
      canvas: this.canvas,
      antialias: !this.isMobile,
      powerPreference: "high-performance",
      stencil: false
    });
    this.pixelRatioCap = this.isMobile ? 1.1 : 1.5;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.pixelRatioCap));
    this.renderer.outputColorSpace = THREE8.SRGBColorSpace;
    this.renderer.toneMapping = THREE8.AgXToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE8.PCFShadowMap;
    this.camera = new THREE8.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.2, 1150);
    this.camera2 = new THREE8.PerspectiveCamera(62, window.innerWidth / (window.innerHeight * 0.5), 0.2, 1150);
    this.motionBlur = new MotionBlurPipeline(this.renderer, this.scene, this.camera, this.isMobile);
    this.scene.fog = new THREE8.Fog("#8ecdb2", 115, 390);
    this.hemiLight = new THREE8.HemisphereLight("#d2f5e3", "#2f5e2a", 1.4);
    this.scene.add(this.hemiLight);
    this.sunLight = new THREE8.DirectionalLight("#fff2d6", 2.35);
    this.sunLight.castShadow = true;
    const shadowSize = this.isMobile ? 512 : 1024;
    this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 120;
    const d = 34;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -5e-4;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);
    this.rimLight = new THREE8.DirectionalLight("#7ce8ff", 0.55);
    this.rimLight.position.set(-20, 14, 18);
    this.scene.add(this.rimLight);
    const makeHeadSpot = (color, dist, angle) => {
      const spot = new THREE8.SpotLight(color, 0, dist, angle, 0.55, 1.5);
      spot.castShadow = false;
      this.scene.add(spot);
      this.scene.add(spot.target);
      return spot;
    };
    this.playerTorchSpot = makeHeadSpot(16774338, 46, 0.5);
    this.rivalTorchSpot = makeHeadSpot(16774338, 36, 0.44);
    this.carSpotA = makeHeadSpot(16775388, 52, 0.52);
    this.carSpotB = makeHeadSpot(16775388, 52, 0.52);
    this.skyMat = new THREE8.ShaderMaterial({
      side: THREE8.BackSide,
      depthWrite: false,
      uniforms: {
        uZenith: { value: new THREE8.Color("#1d6f96") },
        uHorizon: { value: new THREE8.Color("#9fe2c4") },
        uGround: { value: new THREE8.Color("#1b3d2b") }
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
      `
    });
    this.skyDome = new THREE8.Mesh(new THREE8.SphereGeometry(860, 24, 16), this.skyMat);
    this.skyDome.frustumCulled = false;
    this.scene.add(this.skyDome);
    const sunGeo = new THREE8.SphereGeometry(28, 16, 12);
    const sunMat = new THREE8.MeshBasicMaterial({ color: "#fff5b8", fog: false });
    this.sunMesh = new THREE8.Mesh(sunGeo, sunMat);
    this.scene.add(this.sunMesh);
    const rainCount = this.isMobile ? 150 : RAIN_COUNT;
    this.rainOffsets = new Float32Array(rainCount * 3);
    this.rainPositions = new Float32Array(rainCount * 6);
    for (let i = 0; i < rainCount; i++) {
      this.rainOffsets[i * 3] = (Math.random() - 0.5) * 44;
      this.rainOffsets[i * 3 + 1] = Math.random() * 24;
      this.rainOffsets[i * 3 + 2] = (Math.random() - 0.5) * 44;
    }
    const rainGeo = new THREE8.BufferGeometry();
    rainGeo.setAttribute("position", new THREE8.BufferAttribute(this.rainPositions, 3));
    this.rainMat = new THREE8.LineBasicMaterial({
      color: 13363455,
      transparent: true,
      opacity: 0,
      depthWrite: false
    });
    this.rainLines = new THREE8.LineSegments(rainGeo, this.rainMat);
    this.rainLines.frustumCulled = false;
    this.scene.add(this.rainLines);
    const partGeo = new THREE8.OctahedronGeometry(0.18, 0);
    const partMat = new THREE8.MeshBasicMaterial({ color: "#ffe047" });
    for (let i = 0; i < 48; i++) {
      const m = new THREE8.Mesh(partGeo, partMat);
      m.visible = false;
      this.scene.add(m);
      this.particlePool.push({ mesh: m, vel: new THREE8.Vector3(), life: 0 });
    }
    this.roomSync = new RoomSyncManager({
      onRoomUpdated: (snapshot) => this.handleRemoteRoomUpdated(snapshot),
      onRaceStarted: (levelId, snapshot) => this.handleRemoteRaceStarted(levelId, snapshot),
      onRoomClosed: (reason) => this.handleRemoteRoomClosed(reason),
      onRaceState: (peerId, state) => this.remoteStates.set(peerId, state)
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
        if (this.screen === "title") {
          this.audio.stopBgm();
        }
        this.audio.playClick();
        if (!this.roomSync.isHost) return;
        const maxUnlocked = Math.max(1, Math.min(TOTAL_LEVELS, this.save.highestLevelUnlocked));
        const clamped = Math.max(1, Math.min(maxUnlocked, Math.floor(lvlId)));
        this.currentLevelId = clamped;
        this.roomSync.updateHostRoom(this.lobbyEntries, clamped);
        if (this.cyclistTemplate && this.propTemplates && this.screen === "title") {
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
        if (this.cyclistTemplate && this.propTemplates && this.screen === "title") {
          this.buildLevelScene(this.currentLevelId);
        }
        this.syncGameHandle();
      },
      onSetBotCount: (count) => {
        this.audio.playClick();
        this.botCount = Math.max(1, Math.floor(count));
        this.refreshModeUI();
        if (this.cyclistTemplate && this.propTemplates && this.screen === "title") {
          this.buildLevelScene(this.currentLevelId);
        }
        this.syncGameHandle();
      },
      onCreateRoom: async (playerName) => {
        this.audio.playClick();
        this.gameMode = "friends";
        this.hasLocalP2 = false;
        const res = await this.roomSync.createRoom(playerName, this.currentLevelId);
        if (!res.ok) {
          return { ok: false, error: res.error };
        }
        this.lobbyEntries = this.roomSync.toLocalRoster(res.snapshot);
        this.refreshModeUI();
        if (this.cyclistTemplate && this.propTemplates && this.screen === "title") {
          this.buildLevelScene(this.currentLevelId);
        }
        this.syncGameHandle();
        return { ok: true };
      },
      onJoinRoom: async (code, playerName) => {
        this.audio.playClick();
        const res = await this.roomSync.joinRoom(code, playerName);
        if (!res.ok) {
          return { ok: false, error: res.error };
        }
        this.gameMode = "friends";
        this.hasLocalP2 = false;
        this.currentLevelId = Math.max(1, Math.min(TOTAL_LEVELS, res.snapshot.levelId));
        this.lobbyEntries = this.roomSync.toLocalRoster(res.snapshot);
        this.ui.renderTitleMeta(this.save, this.currentLevelId);
        this.refreshModeUI();
        if (this.cyclistTemplate && this.propTemplates && this.screen === "title") {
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
        this.ui.setLobbyStatus("", false);
        this.refreshModeUI();
        if (this.cyclistTemplate && this.propTemplates && this.screen === "title") {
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
        if (this.cyclistTemplate && this.propTemplates && this.screen === "title") {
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
        if (this.cyclistTemplate && this.propTemplates && this.screen === "title") {
          this.buildLevelScene(this.currentLevelId);
        }
        this.syncGameHandle();
      },
      onRemoveLobbyEntry: (id) => {
        this.audio.playClick();
        if (this.roomSync.roomCode && !this.roomSync.isHost) return;
        const entry = this.lobbyEntries.find((e) => e.id === id);
        if (!entry || entry.role === "p1") return;
        if (entry.role === "p2") this.hasLocalP2 = false;
        this.lobbyEntries = this.lobbyEntries.filter((e) => e.id !== id);
        if (this.roomSync.roomCode && this.roomSync.isHost) {
          this.roomSync.updateHostRoom(this.lobbyEntries, this.currentLevelId);
        }
        this.refreshModeUI();
        if (this.cyclistTemplate && this.propTemplates && this.screen === "title") {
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
        if (this.cyclistTemplate && this.propTemplates && this.screen === "title") {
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
      }
    });
    this.refreshModeUI();
    this.bindInputs();
    this.handleResize();
    window.addEventListener("resize", () => this.handleResize());
    this.canvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      this.paused = true;
      this.audio.setPaused(true);
    });
    this.canvas.addEventListener("webglcontextrestored", () => {
      this.paused = false;
      this.audio.setPaused(false);
    });
    window.addEventListener("pagehide", () => {
      this.audio.stopBgm();
    });
    document.addEventListener("visibilitychange", () => this.handleVisibility());
    this.exposeGameHandle();
    void this.boot();
  }
  handleRemoteRoomUpdated(snapshot) {
    this.lobbyEntries = this.roomSync.toLocalRoster(snapshot);
    this.currentLevelId = Math.max(1, Math.min(TOTAL_LEVELS, snapshot.levelId));
    this.ui.renderTitleMeta(this.save, this.currentLevelId);
    this.refreshModeUI();
    if (this.cyclistTemplate && this.propTemplates && this.screen === "title") {
      this.buildLevelScene(this.currentLevelId);
    }
    this.syncGameHandle();
  }
  handleRemoteRaceStarted(levelId, snapshot) {
    this.gameMode = "friends";
    this.lobbyEntries = this.roomSync.toLocalRoster(snapshot);
    this.currentLevelId = Math.max(1, Math.min(TOTAL_LEVELS, levelId));
    this.ui.closeLobbyModal();
    this.startRace(this.currentLevelId, true);
  }
  handleRemoteRoomClosed(reason) {
    this.hasLocalP2 = false;
    this.initDefaultLobby();
    this.ui.setLobbyStatus(reason, false);
    this.refreshModeUI();
    if (this.cyclistTemplate && this.propTemplates && this.screen === "title") {
      this.buildLevelScene(this.currentLevelId);
    }
    this.syncGameHandle();
  }
  initDefaultLobby() {
    this.lobbyEntries = [
      {
        id: "p1",
        name: "You",
        role: "p1",
        shirtColor: "#f0297a",
        frameColor: "#14b8c2",
        accentColor: "#facc15",
        helmetColor: "#f7f8fc"
      }
    ];
    for (let i = 0; i < 5; i++) {
      this.addFriendToLobby(DEFAULT_FRIEND_NAMES[i]);
    }
  }
  addFriendToLobby(rawName) {
    const idx = this.nextFriendSeq++;
    const defaultName = idx <= DEFAULT_FRIEND_NAMES.length ? DEFAULT_FRIEND_NAMES[idx - 1] : `Friend_${idx}`;
    const name = rawName.trim() || defaultName;
    this.lobbyEntries.push({
      id: `friend_${idx}_${Date.now()}`,
      name,
      role: "friend",
      shirtColor: FRIEND_SHIRT_COLORS[idx % FRIEND_SHIRT_COLORS.length],
      frameColor: FRIEND_FRAME_COLORS[idx % FRIEND_FRAME_COLORS.length],
      accentColor: "#ffffff",
      helmetColor: idx % 2 === 0 ? "#ffffff" : "#ffd43b"
    });
  }
  addBotToLobby() {
    const idx = this.nextBotSeq++;
    const prof = createProceduralRivalProfile(idx + 10, 8.5);
    this.lobbyEntries.push({
      id: `bot_${idx}_${Date.now()}`,
      name: prof.name,
      role: "bot",
      shirtColor: prof.shirtColor,
      frameColor: prof.frameColor,
      accentColor: prof.accentColor,
      helmetColor: prof.helmetColor
    });
  }
  toggleLocalP2() {
    if (this.hasLocalP2) {
      this.hasLocalP2 = false;
      this.lobbyEntries = this.lobbyEntries.filter((e) => e.role !== "p2");
    } else {
      this.hasLocalP2 = true;
      const p2Entry = {
        id: "p2",
        name: "Player 2",
        role: "p2",
        shirtColor: "#0ea5e9",
        frameColor: "#ff7b29",
        accentColor: "#38f2e6",
        helmetColor: "#ffd43b"
      };
      this.lobbyEntries.splice(1, 0, p2Entry);
    }
  }
  refreshModeUI() {
    this.ui.renderModeBar(this.gameMode, this.botCount, {
      roomCode: this.roomSync.roomCode,
      isHost: this.roomSync.isHost,
      levelId: this.currentLevelId,
      entries: this.lobbyEntries,
      hasLocalP2: this.hasLocalP2
    });
  }
  async boot() {
    const loaded = await loadState(SAVE_KEY, DEFAULT_SAVE);
    const highestUnlocked = Number.isFinite(loaded.highestLevelUnlocked) ? Math.max(1, Math.min(TOTAL_LEVELS, Math.floor(loaded.highestLevelUnlocked))) : DEFAULT_SAVE.highestLevelUnlocked;
    this.save = {
      ...structuredClone(DEFAULT_SAVE),
      ...loaded,
      totalCash: Number.isFinite(loaded.totalCash) ? loaded.totalCash : 0,
      racesCompleted: Number.isFinite(loaded.racesCompleted) ? loaded.racesCompleted : 0,
      highestLevelUnlocked: highestUnlocked,
      bestTimes: loaded.bestTimes && typeof loaded.bestTimes === "object" ? loaded.bestTimes : {},
      autoPedal: typeof loaded.autoPedal === "boolean" ? loaded.autoPedal : false
    };
    this.currentLevelId = Math.max(1, Math.min(TOTAL_LEVELS, this.save.highestLevelUnlocked));
    this.ui.setMuteIcon(this.audio.isMuted());
    this.ui.setAutoPedalState(this.save.autoPedal);
    this.ui.renderTitleMeta(this.save, this.currentLevelId);
    registerAutoSave(() => ({ [SAVE_KEY]: this.save }), { intervalMs: 12e3 });
    const loader = new GLTFLoader();
    const [cyclistGltf, propsGltf, biomeGltf] = await Promise.all([
      loader.loadAsync("assets/models/cyclist_bike.glb"),
      loader.loadAsync("assets/models/tropical_props.glb"),
      loader.loadAsync("assets/models/biome_props.glb")
    ]);
    this.cyclistTemplate = cyclistGltf.scene;
    const pRoot = propsGltf.scene;
    const bRoot = biomeGltf.scene;
    this.propTemplates = {
      palm: pRoot.getObjectByName("PalmTree"),
      tent: pRoot.getObjectByName("BeachTent"),
      rock: pRoot.getObjectByName("Rock"),
      hut: pRoot.getObjectByName("TikiHut"),
      post: pRoot.getObjectByName("FencePost"),
      ramp: pRoot.getObjectByName("JumpRamp"),
      cash: pRoot.getObjectByName("CashBundle"),
      car: bRoot.getObjectByName("TrafficCar"),
      truck: bRoot.getObjectByName("TrafficTruck"),
      pine: bRoot.getObjectByName("PineTree"),
      leafy: bRoot.getObjectByName("LeafyTree"),
      log: bRoot.getObjectByName("FallenLog"),
      streetlight: bRoot.getObjectByName("Streetlight"),
      skyscraperA: bRoot.getObjectByName("SkyscraperA"),
      skyscraperB: bRoot.getObjectByName("SkyscraperB"),
      boulder: bRoot.getObjectByName("MountainBoulder")
    };
    this.buildLevelScene(this.currentLevelId);
    await warmupShaders({
      renderer: this.renderer,
      scene: this.scene,
      camera: this.camera,
      composer: this.motionBlur.composer
    });
    this.ui.markReady();
    this.timer.reset();
    requestAnimationFrame((t) => this.loop(t));
  }
  buildLevelScene(levelId) {
    const level = getLevelConfig(levelId);
    this.currentLevelId = level.id;
    this.forcedWeather = null;
    this.currentWeather = level.weatherStages[0] ?? "clear";
    this.rainStrength = this.currentWeather === "rain" ? 1 : 0;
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
    this.remoteRacersByPeer.clear();
    this.remotePeerByRacer.clear();
    this.remoteStates.clear();
    this.applyWeatherImmediate(level, this.currentWeather);
    this.track = new RaceTrack(level, this.propTemplates);
    this.scene.add(this.track.group);
    const bikeStyle = BIKE_STYLES.find((b) => b.id === this.save.selectedBikeId) ?? BIKE_STYLES[0];
    const p1Entry = this.gameMode === "friends" ? this.lobbyEntries.find((e) => e.role === "p1") : void 0;
    this.player = new Racer(
      p1Entry?.name || "You",
      true,
      this.cyclistTemplate,
      {
        frameColor: bikeStyle.frameColor,
        accentColor: bikeStyle.accentColor,
        shirtColor: "#f0297a",
        shortsColor: "#382447",
        helmetColor: "#f7f8fc",
        hairColor: "#73381c",
        skinColor: "#e8ad8a"
      },
      null,
      "p1",
      true
    );
    this.scene.add(this.player.root);
    const packRacers = [];
    if (this.gameMode === "bots") {
      for (let i = 0; i < this.botCount; i++) {
        const prof = createProceduralRivalProfile(i, level.roadHalfWidth);
        const rival = new Racer(
          prof.name,
          false,
          this.cyclistTemplate,
          {
            frameColor: prof.frameColor,
            accentColor: prof.accentColor,
            shirtColor: prof.shirtColor,
            shortsColor: prof.shortsColor,
            helmetColor: prof.helmetColor,
            hairColor: prof.hairColor,
            skinColor: prof.skinColor
          },
          prof,
          "bot",
          i < (this.isMobile ? 3 : 12)
        );
        this.scene.add(rival.root);
        packRacers.push(rival);
      }
    } else {
      let friendIdx = 0;
      for (const entry of this.lobbyEntries) {
        if (entry.role === "p1") continue;
        if (entry.role === "p2") {
          this.player2 = new Racer(
            entry.name,
            true,
            this.cyclistTemplate,
            {
              frameColor: entry.frameColor,
              accentColor: entry.accentColor,
              shirtColor: entry.shirtColor,
              shortsColor: "#1e293b",
              helmetColor: entry.helmetColor,
              hairColor: "#3b2416",
              skinColor: "#e8ad8a"
            },
            null,
            "p2",
            true
          );
          this.scene.add(this.player2.root);
        } else {
          const prof = createProceduralRivalProfile(friendIdx, level.roadHalfWidth, entry.name, {
            shirtColor: entry.shirtColor,
            frameColor: entry.frameColor,
            accentColor: entry.accentColor,
            helmetColor: entry.helmetColor
          });
          const friendRacer = new Racer(
            entry.name,
            false,
            this.cyclistTemplate,
            {
              frameColor: prof.frameColor,
              accentColor: prof.accentColor,
              shirtColor: prof.shirtColor,
              shortsColor: prof.shortsColor,
              helmetColor: prof.helmetColor,
              hairColor: prof.hairColor,
              skinColor: prof.skinColor
            },
            prof,
            entry.role === "bot" ? "bot" : "friend",
            friendIdx < (this.isMobile ? 3 : 12)
          );
          this.scene.add(friendRacer.root);
          packRacers.push(friendRacer);
          if (entry.peerId) {
            this.remoteRacersByPeer.set(entry.peerId, friendRacer);
            this.remotePeerByRacer.set(friendRacer, entry.peerId);
          }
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
    const orderedGrid = [];
    const frontRivals = Math.min(this.rivals.length, perRow);
    for (let i = 0; i < frontRivals; i++) orderedGrid.push(this.rivals[i]);
    orderedGrid.push(this.player);
    if (this.player2) orderedGrid.push(this.player2);
    for (let i = frontRivals; i < this.rivals.length; i++) orderedGrid.push(this.rivals[i]);
    for (let idx = 0; idx < orderedGrid.length; idx++) {
      const row = Math.floor(idx / perRow);
      const col = idx % perRow;
      const inThisRow = Math.min(perRow, orderedGrid.length - row * perRow);
      const frac = inThisRow <= 1 ? 0 : col / (inThisRow - 1) * 2 - 1;
      const stagger = row % 2 * 0.45 - 0.22;
      const lat = Math.max(
        -(level.roadHalfWidth - 1.2),
        Math.min(level.roadHalfWidth - 1.2, frac * (usableSpan * 0.46) + stagger)
      );
      const slotS = Math.max(2.5, startFrontS - row * rowStep);
      orderedGrid[idx].resetForRace(slotS, lat, this.track);
      orderedGrid[idx].setTorchIntensity(this.torchBoostFactor);
    }
    this.track.setLightBeamIntensity(this.torchBoostFactor);
    this.updateHeadlightsAndTorches();
    this.updateCameraForRacer(this.player, this.camera, this.camPos, this.camLook, 1, true, 0);
    if (this.player2) {
      this.updateCameraForRacer(this.player2, this.camera2, this.cam2Pos, this.cam2Look, 1, true, 0);
    }
  }
  startRace(levelId, fromRemoteSync = false, bypassUnlock = false) {
    const maxAllowed = fromRemoteSync || bypassUnlock ? TOTAL_LEVELS : Math.max(1, Math.min(TOTAL_LEVELS, this.save.highestLevelUnlocked));
    const clamped = Math.max(1, Math.min(maxAllowed, Math.floor(levelId)));
    const levelCfg = getLevelConfig(clamped);
    this.audio.stopBgm();
    this.audio.unlock();
    this.audio.playClick();
    if (this.gameMode === "friends" && this.roomSync.roomCode && this.roomSync.isHost && !fromRemoteSync) {
      this.roomSync.broadcastRaceStart(clamped);
    }
    this.buildLevelScene(clamped);
    this.screen = "countdown";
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
    this.ui.setScreen("countdown", this.currentLevelId, split);
    this.ui.updateRaceHud(
      this.computeRacerRank(this.player),
      this.allRacers.length,
      0,
      0,
      0,
      0,
      this.player2 ? { rank: this.computeRacerRank(this.player2), speedKmh: 0 } : void 0
    );
    this.syncGameHandle();
  }
  returnToTitle() {
    this.audio.stopBgm();
    this.screen = "title";
    this.blurStrength1 = 0;
    this.blurBoost1 = 0;
    this.blurStrength2 = 0;
    this.blurBoost2 = 0;
    if (this.roomSync.roomCode && this.roomSync.isHost) {
      this.roomSync.setRoomStatusLobby();
    }
    this.buildLevelScene(this.currentLevelId);
    this.ui.setScreen("title", this.currentLevelId, false);
    this.ui.renderTitleMeta(this.save, this.currentLevelId);
    this.refreshModeUI();
    this.syncGameHandle();
  }
  bindInputs() {
    window.addEventListener("keydown", (e) => {
      if (document.activeElement instanceof HTMLInputElement) return;
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
        e.preventDefault();
      }
      if (!this.keys.has(e.code)) {
        if (e.code === "Space" || e.code === "KeyE") {
          this.hopQueued = true;
        }
        if (e.code === "Enter" || e.code === "ShiftRight") {
          this.p2HopQueued = true;
        }
      }
      this.keys.add(e.code);
      if (this.screen === "title" && (e.code === "Enter" || e.code === "Space")) {
        if (!this.ui.isAnyModalOpen() && document.getElementById("start-btn")?.dataset.gate === "ready") {
          this.startRace(this.currentLevelId);
        }
      }
    });
    window.addEventListener("keyup", (e) => {
      this.keys.delete(e.code);
    });
    const bindHoldBtn = (id, setter) => {
      const btn = document.getElementById(id);
      if (!btn) return;
      const activePointers = new Set();
      const down = (e) => {
        e.preventDefault();
        this.audio.unlock();
        activePointers.add(e.pointerId);
        try {
          btn.setPointerCapture(e.pointerId);
        } catch {
        }
        btn.classList.add("pressed");
        setter(true);
      };
      const up = (e) => {
        e.preventDefault();
        activePointers.delete(e.pointerId);
        if (activePointers.size === 0) {
          btn.classList.remove("pressed");
          setter(false);
        }
      };
      btn.addEventListener("pointerdown", down);
      btn.addEventListener("pointerup", up);
      btn.addEventListener("pointercancel", up);
      btn.addEventListener("lostpointercapture", up);
      btn.addEventListener("contextmenu", (e) => e.preventDefault());
    };
    bindHoldBtn("touch-left", (v) => this.touchLeft = v);
    bindHoldBtn("touch-right", (v) => this.touchRight = v);
    bindHoldBtn("touch-pedal", (v) => this.touchAccel = v);
    bindHoldBtn("touch-brake", (v) => this.touchBrake = v);
    const trickBtn = document.getElementById("touch-trick");
    if (trickBtn) {
      trickBtn.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        this.audio.unlock();
        try {
          navigator.vibrate?.(12);
        } catch {
        }
        trickBtn.classList.add("pressed");
        this.hopQueued = true;
      });
      const release = () => trickBtn.classList.remove("pressed");
      trickBtn.addEventListener("pointerup", release);
      trickBtn.addEventListener("pointercancel", release);
      trickBtn.addEventListener("lostpointercapture", release);
      trickBtn.addEventListener("contextmenu", (e) => e.preventDefault());
    }
    this.canvas.addEventListener("pointerdown", (e) => {
      if (this.screen !== "playing" && this.screen !== "countdown") return;
      this.audio.unlock();
      try {
        this.canvas.setPointerCapture?.(e.pointerId);
      } catch {
      }
      this.dragPointerId = e.pointerId;
      this.dragStartX = e.clientX;
      this.dragSteer = 0;
    });
    this.canvas.addEventListener("pointermove", (e) => {
      if (this.dragPointerId !== e.pointerId) return;
      const dx = e.clientX - this.dragStartX;
      this.dragSteer = Math.max(-1, Math.min(1, dx / 75));
    });
    const endDrag = (e) => {
      if (this.dragPointerId === e.pointerId) {
        this.dragPointerId = null;
        this.dragSteer = 0;
      }
    };
    this.canvas.addEventListener("pointerup", endDrag);
    this.canvas.addEventListener("pointercancel", endDrag);
  }
  pollP1Input() {
    const dual = this.player2 !== null;
    let accelerate = this.keys.has("KeyW") || !dual && this.keys.has("ArrowUp") || this.touchAccel || this.save.autoPedal;
    let brake = this.keys.has("KeyS") || !dual && this.keys.has("ArrowDown") || this.touchBrake;
    let steer = 0;
    if (this.keys.has("KeyA") || !dual && this.keys.has("ArrowLeft") || this.touchLeft) steer -= 1;
    if (this.keys.has("KeyD") || !dual && this.keys.has("ArrowRight") || this.touchRight) steer += 1;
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
  pollP2Input() {
    let accelerate = this.keys.has("ArrowUp") || this.save.autoPedal;
    let brake = this.keys.has("ArrowDown");
    let steer = 0;
    if (this.keys.has("ArrowLeft")) steer -= 1;
    if (this.keys.has("ArrowRight")) steer += 1;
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
  spawnSparkles(pos, count = 8) {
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
  handleHazardHit(type, isP1) {
    if (type === "mud") {
      if (isP1) {
        this.audio.playMudSplash();
        this.ui.showHazardPopup("MUD SLOW! HOP!");
      }
      return;
    }
    this.hazardHits += 1;
    if (type === "barrier") {
      this.barrierStops += 1;
    }
    if (isP1) {
      this.audio.playHazardBump();
      this.cameraShake = type === "barrier" ? 0.34 : 0.28;
      navigator.vibrate?.(22);
      const label = type === "cone" ? "CONE HIT!" : type === "barrier" ? "BARRIER! STEER AROUND!" : "WATCH OUT!";
      this.ui.showHazardPopup(label);
    } else {
      this.camera2Shake = 0.26;
    }
  }
  /**
   * Checks collisions between all cyclists and moving traffic cars on Overbridge & City tracks.
   * Colliding with a car knocks the cyclist down into the crash/recovery sequence.
   */
  resolveTrafficCollisions() {
    if (!this.track || this.track.cars.length === 0 || this.raceTime < 0.8) return;
    for (let i = 0; i < this.allRacers.length; i++) {
      const r = this.allRacers[i];
      if (r.crashPhase !== "none" || r.recoveryInvuln > 0) continue;
      const car = this.track.getCarAt(r.s, r.lateral, r.airHeight);
      if (!car) continue;
      const pushDir = r.lateral >= car.laneOffset ? 1 : -1;
      const safeLat = car.laneOffset + pushDir * (car.halfWidth + 0.65);
      const maxLat = Math.max(1, this.track.roadHalfWidth - 0.6);
      r.lateral = Math.max(-maxLat, Math.min(maxLat, safeLat));
      r.triggerCrash(pushDir);
      this.crashes += 1;
      this.carHits += 1;
      const mid = r.root.position.clone().add(new THREE8.Vector3(0, 0.9, 0));
      this.spawnSparkles(mid, 12);
      if (r === this.player || r === this.player2) {
        this.audio.playBikeCrash();
        navigator.vibrate?.(35);
        const vehicleLabel = car.vehicleType === "truck" ? "TRUCK" : "CAR";
        if (r === this.player) {
          this.cameraShake = 0.42;
          this.ui.showHazardPopup(`HIT BY ${vehicleLabel}! WATCH TRAFFIC!`);
        } else {
          this.camera2Shake = 0.4;
          this.ui.showHazardPopup(`P2 HIT BY ${vehicleLabel}!`);
        }
      }
    }
  }
  computeWeatherTargets(level, weather) {
    if (weather === "rain") {
      this.targetZenith.set("#273852");
      this.targetHorizon.set("#5c6f8a");
      this.targetGround.set("#1f2a38");
      this.targetFogCol.set("#5b6d85");
      this.targetHemiSky.set("#9cb2cc");
      this.targetHemiGround.set("#2c3a47");
      this.targetSunCol.set("#c4d9f2");
      this.targetSunDiscCol.set("#8aa0b8");
      return { fogNear: 48, fogFar: 225, hemiInt: 1.05, sunInt: 1.05, rainTarget: 1, torchFactor: 1.35 };
    }
    if (weather === "fog") {
      this.targetZenith.set("#7a8fa6");
      this.targetHorizon.set("#cfdbe6");
      this.targetGround.set("#4c5c6b");
      this.targetFogCol.set("#c6d4e0");
      this.targetHemiSky.set("#e2ebf2");
      this.targetHemiGround.set("#556370");
      this.targetSunCol.set("#eef4fa");
      this.targetSunDiscCol.set("#e6eef5");
      return { fogNear: 24, fogFar: 135, hemiInt: 1.25, sunInt: 0.95, rainTarget: 0, torchFactor: 1.45 };
    }
    if (weather === "night") {
      this.targetZenith.set("#0a0f2c");
      this.targetHorizon.set("#26285e");
      this.targetGround.set("#0b1024");
      this.targetFogCol.set("#1a1f45");
      this.targetHemiSky.set("#7c93d6");
      this.targetHemiGround.set("#232d52");
      this.targetSunCol.set("#b8d4ff");
      this.targetSunDiscCol.set("#e8f4ff");
      return { fogNear: 42, fogFar: 210, hemiInt: 0.92, sunInt: 0.85, rainTarget: 0, torchFactor: 1.75 };
    }
    this.targetZenith.set(level.skyZenith);
    this.targetHorizon.set(level.skyHorizon);
    this.targetGround.set(level.skyGround);
    this.targetFogCol.set(level.fogColor);
    this.targetHemiSky.set(level.hemiSky);
    this.targetHemiGround.set(level.hemiGround);
    this.targetSunCol.set(level.isNightBiome ? "#c9e8ff" : "#fff2d6");
    this.targetSunDiscCol.set(level.sunColor);
    return {
      fogNear: level.fogNear,
      fogFar: level.fogFar,
      hemiInt: level.hemiIntensity,
      sunInt: level.sunIntensity,
      rainTarget: 0,
      torchFactor: level.isNightBiome ? 1.55 : 0.72
    };
  }
  applyWeatherImmediate(level, weather) {
    const t = this.computeWeatherTargets(level, weather);
    this.skyMat.uniforms.uZenith.value.copy(this.targetZenith);
    this.skyMat.uniforms.uHorizon.value.copy(this.targetHorizon);
    this.skyMat.uniforms.uGround.value.copy(this.targetGround);
    if (this.scene.fog instanceof THREE8.Fog) {
      this.scene.fog.color.copy(this.targetFogCol);
      this.scene.fog.near = t.fogNear;
      this.scene.fog.far = t.fogFar;
    }
    this.hemiLight.color.copy(this.targetHemiSky);
    this.hemiLight.groundColor.copy(this.targetHemiGround);
    this.hemiLight.intensity = t.hemiInt;
    this.sunLight.color.copy(this.targetSunCol);
    this.sunLight.intensity = t.sunInt;
    this.sunMesh.material.color.copy(this.targetSunDiscCol);
    this.rainStrength = t.rainTarget;
    this.rainMat.opacity = this.rainStrength * 0.56;
    this.torchBoostFactor = t.torchFactor;
  }
  updateDynamicWeather(dt, progress) {
    const level = getLevelConfig(this.currentLevelId);
    let desired;
    if (this.forcedWeather) {
      desired = this.forcedWeather;
    } else if (this.screen === "playing") {
      const stages = level.weatherStages;
      const idx = Math.min(stages.length - 1, Math.floor(progress * stages.length));
      desired = stages[idx] ?? "clear";
    } else {
      desired = level.weatherStages[0] ?? "clear";
    }
    if (desired !== this.currentWeather) {
      this.currentWeather = desired;
      this.ui.setWeatherBadge(desired);
      if (this.screen === "playing") {
        const msg = desired === "rain" ? "\u{1F327}\uFE0F RAIN MOVING IN!" : desired === "fog" ? "\u{1F32B}\uFE0F DENSE FOG AHEAD!" : desired === "night" ? "\u{1F319} NIGHTFALL \xB7 TORCHLIGHTS ON!" : "\u2600\uFE0F SKIES CLEARING!";
        this.ui.showTrickPopup(msg, 0);
      }
    }
    const t = this.computeWeatherTargets(level, this.currentWeather);
    const k = Math.min(1, dt * 1.4);
    this.skyMat.uniforms.uZenith.value.lerp(this.targetZenith, k);
    this.skyMat.uniforms.uHorizon.value.lerp(this.targetHorizon, k);
    this.skyMat.uniforms.uGround.value.lerp(this.targetGround, k);
    if (this.scene.fog instanceof THREE8.Fog) {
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
    this.sunMesh.material.color.lerp(this.targetSunDiscCol, k);
    this.rainStrength += (t.rainTarget - this.rainStrength) * Math.min(1, dt * 1.8);
    this.rainMat.opacity = this.rainStrength * 0.58;
    this.torchBoostFactor += (t.torchFactor - this.torchBoostFactor) * Math.min(1, dt * 2.2);
    for (let i = 0; i < this.allRacers.length; i++) {
      this.allRacers[i].setTorchIntensity(this.torchBoostFactor);
    }
    this.track?.setLightBeamIntensity(this.torchBoostFactor);
  }
  updateRainParticles(dt, focus) {
    if (this.rainStrength < 0.02) return;
    const fallSpeed = 32 * dt;
    const driftX = 3.2 * dt;
    const rainCount = Math.floor(this.rainOffsets.length / 3);
    for (let i = 0; i < rainCount; i++) {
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
    const attr = this.rainLines.geometry.getAttribute("position");
    attr.needsUpdate = true;
  }
  /** Updates the 4 pooled SpotLights (Player 1 bike torch, P2/nearest rival torch, and 2 nearest traffic car headlights). */
  updateHeadlightsAndTorches() {
    if (!this.track || !this.player) return;
    const spotBase = this.torchBoostFactor >= 1.2 ? 125 : 42;
    const p1Smp = this.track.sampleAtS(this.player.s, this.tmpSample);
    this.playerTorchSpot.position.copy(this.player.root.position).addScaledVector(p1Smp.tangent, 0.7);
    this.playerTorchSpot.position.y += 1.05 + this.player.airHeight;
    this.playerTorchSpot.target.position.copy(this.player.root.position).addScaledVector(p1Smp.tangent, 16);
    this.playerTorchSpot.target.position.y += 0.15;
    this.playerTorchSpot.target.updateMatrixWorld();
    this.playerTorchSpot.intensity = this.player.crashPhase === "none" ? spotBase * this.torchBoostFactor : 0;
    let secondBike = this.player2;
    if (!secondBike) {
      let bestDist = 45;
      for (const r of this.rivals) {
        const ds = r.s - this.player.s;
        if (ds > -4 && ds < bestDist && r.crashPhase === "none") {
          bestDist = ds;
          secondBike = r;
        }
      }
    }
    if (secondBike) {
      const smp2 = this.track.sampleAtS(secondBike.s, this.tmpSample);
      this.rivalTorchSpot.position.copy(secondBike.root.position).addScaledVector(smp2.tangent, 0.7);
      this.rivalTorchSpot.position.y += 1.05 + secondBike.airHeight;
      this.rivalTorchSpot.target.position.copy(secondBike.root.position).addScaledVector(smp2.tangent, 14);
      this.rivalTorchSpot.target.position.y += 0.15;
      this.rivalTorchSpot.target.updateMatrixWorld();
      this.rivalTorchSpot.intensity = spotBase * 0.72 * this.torchBoostFactor;
    } else {
      this.rivalTorchSpot.intensity = 0;
    }
    const carSpots = [this.carSpotA, this.carSpotB];
    if (this.track.cars.length === 0) {
      carSpots[0].intensity = 0;
      carSpots[1].intensity = 0;
      return;
    }
    const nearestCars = this.track.cars.map((car) => ({ car, dist: Math.abs(car.s - this.player.s) })).filter((item) => item.dist < 85).sort((a, b) => a.dist - b.dist);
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
      spot.position.copy(car.mesh.position).addScaledVector(cSmp.tangent, dir * car.frontZ);
      spot.position.y += car.vehicleType === "truck" ? 0.96 : 0.82;
      spot.target.position.copy(car.mesh.position).addScaledVector(cSmp.tangent, dir * (car.frontZ + 18));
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
  resolveRacerCollisions() {
    if (this.raceTime < 1.1) return;
    const n = this.allRacers.length;
    for (let i = 0; i < n; i++) {
      const a = this.allRacers[i];
      if (a.crashPhase !== "none" || a.recoveryInvuln > 0) continue;
      for (let j = i + 1; j < n; j++) {
        const b = this.allRacers[j];
        if (b.crashPhase !== "none" || b.recoveryInvuln > 0) continue;
        if (a.bumpCooldown > 0 && b.bumpCooldown > 0) continue;
        if (Math.abs(a.airHeight - b.airHeight) > 0.95) continue;
        const ds = Math.abs(a.s - b.s);
        if (ds > 1.55) continue;
        const dLat = Math.abs(a.lateral - b.lateral);
        if (dLat > 0.86) continue;
        let attacker;
        let victim;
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
        const pushDir = victim.lateral >= attacker.lateral ? 1 : -1;
        victim.triggerCrash(pushDir);
        attacker.bumpCooldown = 0.65;
        attacker.speed = Math.max(6.5, attacker.speed * 0.8);
        attacker.lateralVel = -pushDir * 3.8;
        this.crashes += 1;
        const mid = victim.root.position.clone().add(new THREE8.Vector3(0, 0.9, 0));
        this.spawnSparkles(mid, 10);
        const involvesP1 = attacker === this.player || victim === this.player;
        const involvesP2 = this.player2 !== null && (attacker === this.player2 || victim === this.player2);
        if (involvesP1 || involvesP2) {
          this.audio.playBikeCrash();
          navigator.vibrate?.(25);
          if (involvesP1) this.cameraShake = 0.34;
          if (involvesP2) this.camera2Shake = 0.34;
          if (victim === this.player) {
            this.ui.showHazardPopup("WIPED OUT! GETTING UP...");
          } else if (victim === this.player2) {
            this.ui.showHazardPopup("P2 WIPED OUT!");
          } else if (attacker === this.player || attacker === this.player2) {
            this.ui.showTrickPopup(`KNOCKDOWN! ${victim.name}`, 0);
          }
        }
      }
    }
  }
  applyRemoteRacer(racer, state, dt) {
    if (!this.track) return;
    if (!state) {
      racer.syncTransform(this.track, dt);
      return;
    }
    const k = Math.min(1, dt * 14);
    racer.s += (state.s - racer.s) * k;
    racer.lateral += (state.lateral - racer.lateral) * k;
    racer.speed = state.speed;
    racer.headingOffset = state.heading;
    racer.airHeight += (state.air - racer.airHeight) * k;
    racer.airborne = state.air > 0.05;
    if (state.finished && !racer.finished) {
      racer.finished = true;
      racer.finishTime = state.finishTime;
    }
    racer.syncTransform(this.track, dt);
  }
  sendLocalRaceState() {
    if (!this.player) return;
    this.roomSync.sendRaceState({
      s: this.player.s,
      lateral: this.player.lateral,
      speed: this.player.speed,
      heading: this.player.headingOffset,
      air: this.player.airHeight,
      crash: this.player.crashPhase,
      finished: this.player.finished,
      finishTime: this.player.finishTime
    });
  }
  /**
   * One-way dynamic resolution: if the phone cannot hold ~30 fps at the current
   * pixel ratio, step the ratio down (at most twice) instead of dropping frames.
   */
  adaptResolution(dt) {
    if (!this.isMobile || this.adaptiveSteps >= 2) return;
    this.frameBudgetFrames += 1;
    this.frameBudgetTime += dt;
    if (this.frameBudgetFrames < 90) return;
    const avgMs = this.frameBudgetTime / this.frameBudgetFrames * 1e3;
    this.frameBudgetFrames = 0;
    this.frameBudgetTime = 0;
    if (avgMs > 34 && this.pixelRatioCap > 0.75) {
      this.pixelRatioCap = Math.max(0.75, this.pixelRatioCap - 0.2);
      this.adaptiveSteps += 1;
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.pixelRatioCap));
      this.handleResize();
    }
  }
  /** Stop the render loop and audio when the app is backgrounded; resume cleanly. */
  handleVisibility() {
    this.hidden = document.visibilityState === "hidden";
    if (this.hidden) {
      this.audio.setPaused(true);
      this.audio.stopBgm();
      cancelAnimationFrame(this.rafId);
    } else {
      this.audio.setPaused(false);
      this.timer.update(performance.now());
      this.timer.getDelta();
      this.rafId = requestAnimationFrame((t) => this.loop(t));
      if (this.screen === "playing" || this.screen === "countdown") {
        this.audio.startBgm(getLevelConfig(this.currentLevelId).biomeKind, this.currentLevelId);
      }
    }
  }
  stepSimulation(dt) {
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
    if (this.screen === "title") {
      for (const r of this.allRacers) {
        r.syncTransform(this.track, dt);
      }
      this.updateHeadlightsAndTorches();
      this.updateTitleCamera();
      this.updateMotionBlur(dt);
      this.syncGameHandle();
      return;
    }
    if (this.screen === "countdown") {
      this.countdownTimer -= dt;
      const step = Math.ceil(this.countdownTimer);
      if (step !== this.lastCountdownStep) {
        this.lastCountdownStep = step;
        if (step >= 1 && step <= 3) {
          this.ui.showCountdown(String(step));
          this.audio.playCountdownBeep(false);
        } else if (step <= 0) {
          this.ui.showCountdown("GO!");
          this.audio.playCountdownBeep(true);
          this.screen = "playing";
          this.ui.setScreen("playing", this.currentLevelId, this.player2 !== null);
          window.setTimeout(() => {
            if (this.screen === "playing") this.ui.showCountdown(null);
          }, 650);
        }
      }
      this.updateHeadlightsAndTorches();
      for (const r of this.rivals) {
        const remotePeerId = this.remotePeerByRacer.get(r);
        if (remotePeerId) this.applyRemoteRacer(r, this.remoteStates.get(remotePeerId), dt);
      }
      if (this.roomSync.roomCode) this.sendLocalRaceState();
      this.updateCameraForRacer(this.player, this.camera, this.camPos, this.camLook, dt, false, 0);
      if (this.player2) {
        this.updateCameraForRacer(this.player2, this.camera2, this.cam2Pos, this.cam2Look, dt, false, 0);
      }
      this.updateMotionBlur(dt);
      this.syncGameHandle();
      return;
    }
    if (this.screen === "playing") {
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
            this.player.root.position.clone().add(new THREE8.Vector3(0, this.player.airHeight + 1.2, 0)),
            10
          );
        },
        (boosted) => {
          this.audio.playLanding();
          this.cameraShake = boosted ? 0.22 : 0.12;
        },
        (type) => this.handleHazardHit(type, true),
        () => {
          this.audio.playRemount();
          this.ui.showTrickPopup("BACK ON THE BIKE!", 0);
        },
        () => {
          this.audio.playHazardBump();
          this.cameraShake = Math.max(this.cameraShake, 0.18);
          navigator.vibrate?.(16);
        }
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
              this.player2.root.position.clone().add(new THREE8.Vector3(0, this.player2.airHeight + 1.2, 0)),
              10
            );
          },
          (boosted) => {
            this.camera2Shake = boosted ? 0.2 : 0.1;
          },
          (type) => this.handleHazardHit(type, false),
          () => this.audio.playRemount(),
          () => {
            this.camera2Shake = Math.max(this.camera2Shake, 0.16);
          }
        );
        if (!this.player2.finished && this.player2.s >= this.track.finishS) {
          this.player2.finished = true;
          this.player2.finishTime = this.raceTime;
        }
      }
      const refS = this.player2 ? Math.max(this.player.s, this.player2.s) : this.player.s;
      for (const r of this.rivals) {
        const remotePeerId = this.remotePeerByRacer.get(r);
        if (remotePeerId) {
          this.applyRemoteRacer(r, this.remoteStates.get(remotePeerId), dt);
        } else {
          r.updateAI(dt, this.track, true, refS, this.allRacers);
          if (!r.finished && r.s >= this.track.finishS) {
            r.finished = true;
            r.finishTime = this.raceTime;
          }
        }
      }
      if (this.roomSync.roomCode) this.sendLocalRaceState();
      this.resolveRacerCollisions();
      this.resolveTrafficCollisions();
      this.updateHeadlightsAndTorches();
      const humanRacers = this.player2 ? [this.player, this.player2] : [this.player];
      for (const item of this.track.cashItems) {
        if (item.collected) continue;
        for (const hr of humanRacers) {
          if (hr.crashPhase !== "none") continue;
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
      const p2Info = this.player2 ? { rank: this.computeRacerRank(this.player2), speedKmh: this.player2.speed * 1.9 } : void 0;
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
    if (this.screen === "gameover") {
      this.player.updatePlayer(
        dt,
        { accelerate: false, brake: false, steer: 0, hopPressed: false },
        this.track,
        false,
        () => {
        },
        () => {
        },
        () => {
        }
      );
      if (this.player2) {
        this.player2.updatePlayer(
          dt,
          { accelerate: false, brake: false, steer: 0, hopPressed: false },
          this.track,
          false,
          () => {
          },
          () => {
          },
          () => {
          }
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
  computeBlurTargets(racer) {
    if (!racer || this.screen !== "playing" || racer.crashPhase !== "none" || racer.barrierStopTimer > 0) {
      return { strength: 0, boost: 0 };
    }
    const speedNorm = Math.max(0, Math.min(1, (racer.speed - 11) / 14.5));
    const speedCurve = speedNorm * speedNorm * (3 - 2 * speedNorm);
    const boostNorm = racer.boostTimer > 0 ? Math.min(1, racer.boostTimer / 0.35) : 0;
    const airBoost = racer.airborne && racer.speed > 15.5 ? 0.18 : 0;
    const targetStrength = Math.min(1, speedCurve * 0.68 + boostNorm * 0.38 + airBoost);
    const targetBoost = Math.min(1, boostNorm + (racer.speed > 26 ? (racer.speed - 26) / 6 : 0));
    return { strength: targetStrength, boost: targetBoost };
  }
  updateMotionBlur(dt) {
    const t1 = this.computeBlurTargets(this.player);
    const rate1 = t1.strength >= this.blurStrength1 ? 5.2 : 7.5;
    this.blurStrength1 += (t1.strength - this.blurStrength1) * Math.min(1, dt * rate1);
    this.blurBoost1 += (t1.boost - this.blurBoost1) * Math.min(1, dt * 6.5);
    if (this.blurStrength1 < 1e-3 && t1.strength === 0) this.blurStrength1 = 0;
    if (this.blurBoost1 < 1e-3 && t1.boost === 0) this.blurBoost1 = 0;
    const t2 = this.computeBlurTargets(this.player2);
    const rate2 = t2.strength >= this.blurStrength2 ? 5.2 : 7.5;
    this.blurStrength2 += (t2.strength - this.blurStrength2) * Math.min(1, dt * rate2);
    this.blurBoost2 += (t2.boost - this.blurBoost2) * Math.min(1, dt * 6.5);
    if (this.blurStrength2 < 1e-3 && t2.strength === 0) this.blurStrength2 = 0;
    if (this.blurBoost2 < 1e-3 && t2.boost === 0) this.blurBoost2 = 0;
  }
  computeRacerRank(target) {
    let rank = 1;
    for (const r of this.allRacers) {
      if (r !== target && r.s > target.s) rank++;
    }
    return rank;
  }
  completeRace() {
    if (!this.player || !this.track) return;
    this.player.finished = true;
    this.player.finishTime = this.raceTime;
    this.screen = "gameover";
    this.audio.stopBgm();
    this.audio.playFinishFanfare();
    const entries = this.allRacers.map((r) => {
      if (r.finished) {
        return {
          name: r.name,
          isPlayer: r.isPlayer,
          role: r.role,
          time: r.finishTime,
          projected: false,
          place: 1
        };
      }
      const rem = Math.max(0.5, this.track.finishS - r.s);
      const estSpeed = Math.max(14, r.speed);
      return {
        name: r.name,
        isPlayer: r.isPlayer,
        role: r.role,
        time: this.raceTime + rem / estSpeed,
        projected: true,
        place: 1
      };
    });
    entries.sort((a, b) => a.time - b.time);
    entries.forEach((e, i) => e.place = i + 1);
    const playerEntry = entries.find((e) => e.role === "p1") ?? entries[0];
    const placeReward = getPlaceReward(playerEntry.place, this.currentLevelId);
    const trickBonusCash = Math.round(this.trickPoints * 1.1);
    const totalEarned = placeReward + trickBonusCash + this.cashPickedUp;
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
    const result = {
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
      leaderboard: entries
    };
    this.ui.setScreen("gameover", this.currentLevelId, false);
    this.ui.renderFinishScreen(result, this.save);
  }
  updateTitleCamera() {
    if (!this.player || !this.track) return;
    const p = this.player.root.position;
    const sway = Math.sin(this.elapsed * 0.45) * 4;
    this.camera.position.set(p.x + sway, p.y + 4.4, p.z + 10.5);
    this.camera.lookAt(p.x, p.y + 1.5, p.z - 22);
    this.updateSunAndShadow(p);
  }
  updateCameraForRacer(racer, cam, posStore, lookStore, dt, snap, shake) {
    if (!this.track) return;
    const smp = this.track.sampleAtS(racer.s);
    const p = racer.root.position;
    const speedRatio = Math.min(1, racer.speed / 26);
    const targetFov = 62 + speedRatio * 12 + (racer.boostTimer > 0 ? 5 : 0);
    if (Math.abs(cam.fov - targetFov) > 0.05) {
      cam.fov += (targetFov - cam.fov) * Math.min(1, dt * 6);
      cam.updateProjectionMatrix();
    }
    const distBack = 5.8 + speedRatio * 0.8 + (racer.crashPhase !== "none" ? 1.2 : 0);
    const heightUp = 2.85 + racer.airHeight * 0.55;
    this.tmpVecA.copy(p).addScaledVector(smp.tangent, -distBack).addScaledVector(smp.right, -racer.lateral * 0.14);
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
  updateSunAndShadow(focus) {
    const level = getLevelConfig(this.currentLevelId);
    this.skyDome.position.copy(focus);
    this.sunMesh.position.set(
      focus.x + level.sunPos[0],
      focus.y + level.sunPos[1],
      focus.z + level.sunPos[2]
    );
    this.tmpVecC.set(level.sunPos[0], level.sunPos[1], level.sunPos[2]).normalize().multiplyScalar(42);
    this.sunLight.position.copy(focus).add(this.tmpVecC);
    this.sunLight.target.position.copy(focus);
    this.sunLight.target.updateMatrixWorld();
  }
  handleResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.camera2.aspect = w / Math.max(1, h * 0.5);
    this.camera2.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.motionBlur.setSize(w, h);
  }
  loop(now) {
    this.rafId = requestAnimationFrame((t) => this.loop(t));
    if (this.hidden) return;
    this.timer.update(now);
    const dt = Math.min(this.timer.getDelta(), 0.05);
    this.fpsFrames += 1;
    this.fpsTime += dt;
    if (this.fpsTime >= 0.5) {
      this.fps = Math.round(this.fpsFrames / this.fpsTime);
      this.fpsFrames = 0;
      this.fpsTime = 0;
    }
    this.adaptResolution(dt);
    if (!this.paused) {
      this.stepSimulation(dt);
    }
    const w = window.innerWidth;
    const h = window.innerHeight;
    const splitActive = this.player2 !== null && (this.screen === "playing" || this.screen === "countdown");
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
      elapsed: this.elapsed
    });
    if ((this.screen === "playing" || this.screen === "countdown") && this.player) {
      const tagged = this.player2 ? [this.player2, ...this.rivals] : this.rivals;
      this.ui.updateRivalNameplates(
        tagged,
        this.player,
        this.camera,
        w,
        h,
        splitActive
      );
    }
  }
  syncGameHandle() {
    if (!window.game) return;
    const p = this.player;
    const lvl = getLevelConfig(this.currentLevelId);
    const progress = p && this.track ? Math.max(0, Math.min(1, (p.s - 10) / (this.track.finishS - 10))) : 0;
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
      fps: this.fps,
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
      remoteRiders: this.rivals.filter((r) => this.remotePeerByRacer.has(r)).map((r) => ({
        peer: this.remotePeerByRacer.get(r),
        s: Number(r.s.toFixed(1)),
        lateral: Number(r.lateral.toFixed(2))
      })),
      player: {
        x: p ? Number(p.root.position.x.toFixed(2)) : 0,
        y: p ? Number((p.root.position.y + p.airHeight).toFixed(2)) : 0,
        z: p ? Number(p.root.position.z.toFixed(2)) : 0,
        airborne: p ? p.airborne : false,
        s: p ? Number(p.s.toFixed(2)) : 0,
        lateral: p ? Number(p.lateral.toFixed(2)) : 0,
        headingOffset: p ? Number(p.headingOffset.toFixed(3)) : 0,
        crashPhase: p ? p.crashPhase : "none"
      }
    };
  }
  exposeGameHandle() {
    window.game = {
      state: {
        screen: "title",
        mode: "bots",
        roomCode: null,
        roomIsHost: false,
        level: 1,
        totalLevels: TOTAL_LEVELS,
        highestUnlocked: 1,
        difficulty: "Normal",
        biome: "Emerald Forest",
        biomeKind: "forest",
        weather: "clear",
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
        player: { x: 0, y: 0, z: 0, airborne: false, s: 0, lateral: 0, headingOffset: 0, crashPhase: "none" }
      },
      sim: (seconds) => {
        const steps = Math.max(1, Math.round(seconds * 60));
        for (let i = 0; i < steps; i++) {
          this.stepSimulation(1 / 60);
        }
      },
      startLevel: (levelId = 1) => {
        this.startRace(levelId, false, true);
      },
      finishNow: () => {
        if (this.player && this.track && this.screen === "playing") {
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
      setWeather: (weather) => {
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
      }
    };
  }
};
new BicycleRushGame();
