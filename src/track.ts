import * as THREE from 'three';
import type { CashDef, HazardDef, LevelConfig, RampDef } from './types';
import { createLightBeamMaterial, createRoadLightPoolMaterial } from './lightBeam';
import { createBillboardPosterSet, type BillboardTopperKind } from './billboards';

export interface TrackSample {
  position: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  up: THREE.Vector3;
}

export interface RampInstance {
  def: RampDef;
  s: number;
  offset: number;
  halfWidth: number;
  length: number;
  height: number;
}

export interface HazardInstance {
  def: HazardDef;
  s: number;
  baseOffset: number;
  currentOffset: number;
  halfWidth: number;
  halfLength: number;
  clearHeight: number;
  mesh: THREE.Object3D;
  sample: TrackSample;
}

export interface TrafficCarInstance {
  vehicleType: 'car' | 'truck';
  s: number;
  laneOffset: number;
  speed: number;
  direction: 1 | -1;
  halfWidth: number;
  halfLength: number;
  clearHeight: number;
  frontZ: number;
  mesh: THREE.Group;
  hitCooldown: number;
}

export interface CashInstance {
  def: CashDef;
  s: number;
  offset: number;
  height: number;
  value: number;
  collected: boolean;
  mesh: THREE.Object3D;
  baseY: number;
}

export interface PropTemplates {
  palm: THREE.Object3D;
  tent: THREE.Object3D;
  rock: THREE.Object3D;
  hut: THREE.Object3D;
  post: THREE.Object3D;
  ramp: THREE.Object3D;
  cash: THREE.Object3D;
  car: THREE.Object3D;
  truck: THREE.Object3D;
  pine: THREE.Object3D;
  leafy: THREE.Object3D;
  log: THREE.Object3D;
  streetlight: THREE.Object3D;
  skyscraperA: THREE.Object3D;
  skyscraperB: THREE.Object3D;
  boulder: THREE.Object3D;
}

const BUNTING_COLORS = [0xff4b6e, 0xffd43b, 0x1fd1c7, 0xfff8e7, 0xff7b29];
const TENT_ACCENTS = [0xfacc15, 0xff5e42, 0x1fd1c7, 0xff4b6e];
const CAR_COLORS = [0xef4444, 0x2563eb, 0xfacc15, 0xf8fafc, 0x10b981, 0xf97316, 0x8b5cf6, 0x06b6d4];
const TRUCK_CAB_COLORS = [0x1d4ed8, 0xdc2626, 0xea580c, 0x059669, 0x7c3aed, 0x0284c7];
const TRUCK_STRIPE_COLORS = [0xfacc15, 0xef4444, 0x38bdf8, 0x22c55e, 0xf97316, 0x14b8a6];
const BUILDING_COLORS = [0x64748b, 0x475569, 0x7c8ca3, 0x5b6b82, 0x8d7b74, 0x52657a, 0x6b7280];

export class RaceTrack {
  public readonly level: LevelConfig;
  public readonly curve: THREE.CatmullRomCurve3;
  public readonly totalLength: number;
  public readonly finishS: number;
  public readonly roadHalfWidth: number;
  public readonly group: THREE.Group;
  public readonly ramps: RampInstance[] = [];
  public readonly hazards: HazardInstance[] = [];
  public readonly cars: TrafficCarInstance[] = [];
  public readonly cashItems: CashInstance[] = [];
  public waterUniforms: {
    uTime: { value: number };
    uFogColor: { value: THREE.Color };
  };

  private readonly sampleCount: number;
  private readonly samples: TrackSample[] = [];
  private trackMinX = 0;
  private trackMaxX = 0;
  private trackMinZ = 0;
  private trackMaxZ = 0;
  private readonly upVec = new THREE.Vector3(0, 1, 0);
  private readonly tmpSample: TrackSample = {
    position: new THREE.Vector3(),
    tangent: new THREE.Vector3(),
    right: new THREE.Vector3(),
    up: new THREE.Vector3(),
  };
  private readonly tmpTurnSampleA: TrackSample = {
    position: new THREE.Vector3(),
    tangent: new THREE.Vector3(),
    right: new THREE.Vector3(),
    up: new THREE.Vector3(),
  };
  private readonly tmpTurnSampleB: TrackSample = {
    position: new THREE.Vector3(),
    tangent: new THREE.Vector3(),
    right: new THREE.Vector3(),
    up: new THREE.Vector3(),
  };

  private carBeamMat: THREE.ShaderMaterial | null = null;
  private carPoolMat: THREE.ShaderMaterial | null = null;

  private readonly archSList: number[] = [];
  private readonly placedBillboards: Array<{
    s: number;
    side: -1 | 1;
    x: number;
    z: number;
    baseDist: number;
    innerDist: number;
    outerDist: number;
    halfSpan: number;
  }> = [];

  // Track only geometries/materials/textures created by RaceTrack so shared GLB templates stay intact
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly ownedMaterials: THREE.Material[] = [];
  private readonly ownedTextures: THREE.Texture[] = [];

  constructor(level: LevelConfig, props: PropTemplates) {
    this.level = level;
    this.roadHalfWidth = level.roadHalfWidth;
    this.group = new THREE.Group();
    this.group.name = `Track_Level_${level.id}`;

    const pts = level.waypoints.map(([x, y, z]) => new THREE.Vector3(x, y, z));
    this.curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.45);
    this.totalLength = this.curve.getLength();
    this.finishS = this.totalLength - 42;
    this.sampleCount = Math.min(1350, Math.max(520, Math.round(this.totalLength * 0.42)));

    this.waterUniforms = {
      uTime: { value: 0 },
      uFogColor: { value: new THREE.Color(this.level.fogColor) },
    };

    this.precomputeSamples();
    this.buildRoadAndTerrain();
    if (level.biomeKind === 'coastal' || level.biomeKind === 'overbridge') {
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

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.ownedGeometries.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.ownedMaterials.push(m);
    return m;
  }

  private trackTex<T extends THREE.Texture>(t: T): T {
    this.ownedTextures.push(t);
    return t;
  }

  private precomputeSamples(): void {
    this.trackMinX = Infinity;
    this.trackMaxX = -Infinity;
    this.trackMinZ = Infinity;
    this.trackMaxZ = -Infinity;

    for (let i = 0; i <= this.sampleCount; i++) {
      const u = i / this.sampleCount;
      const position = this.curve.getPointAt(u);
      const tangent = this.curve.getTangentAt(u).normalize();
      const right = new THREE.Vector3().crossVectors(tangent, this.upVec).normalize();
      const up = new THREE.Vector3().crossVectors(right, tangent).normalize();
      this.samples.push({ position, tangent, right, up });

      if (position.x < this.trackMinX) this.trackMinX = position.x;
      if (position.x > this.trackMaxX) this.trackMaxX = position.x;
      if (position.z < this.trackMinZ) this.trackMinZ = position.z;
      if (position.z > this.trackMaxZ) this.trackMaxZ = position.z;
    }
  }

  /** Minimum horizontal XZ distance from (x, z) to any sample along the entire road centerline. */
  private minTrackDistanceXZ(x: number, z: number): { dist: number; nearestY: number; nearestIdx: number } {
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
  private isClearOfTrack(x: number, z: number, objectRadius: number, extraMargin = 3.0): boolean {
    const { dist } = this.minTrackDistanceXZ(x, z);
    return dist >= this.roadHalfWidth + objectRadius + extraMargin;
  }

  /** True when a prop footprint centered at (x, z) does not overlap any placed billboard in XZ. */
  private isClearOfBillboardXZ(x: number, z: number, propRadius: number, extraMargin = 1.6): boolean {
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
  private isClearOfBillboards(
    s: number,
    side: -1 | 1,
    x: number,
    z: number,
    propRadius: number,
    propLatDist: number,
    sightlineAhead = 26,
    sightlineBehind = 9,
  ): boolean {
    if (!this.isClearOfBillboardXZ(x, z, propRadius, 1.6)) {
      return false;
    }
    for (let i = 0; i < this.placedBillboards.length; i++) {
      const b = this.placedBillboards[i];
      if (side === b.side) {
        const ds = b.s - s; // positive when prop is ahead of (closer to player than) the billboard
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
  private getBillboardSafeBuildingDist(
    s: number,
    side: -1 | 1,
    bldgHalfLat: number,
    bldgHalfLong: number,
    baseDist: number,
  ): number {
    let dist = baseDist;
    for (let i = 0; i < this.placedBillboards.length; i++) {
      const b = this.placedBillboards[i];
      if (b.side !== side) continue;
      const ds = b.s - s;
      if (ds >= -(10 + bldgHalfLong) && ds <= 26 + bldgHalfLong) {
        const requiredDist = b.outerDist + bldgHalfLat + 3.0;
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
  private computeSafeTerrainPoint(
    s: number,
    smp: TrackSample,
    side: -1 | 1,
    desiredDist: number,
    desiredDy: number,
    belowRoadOnly = false,
  ): THREE.Vector3 {
    const roadW = this.roadHalfWidth;
    const minDist = roadW + 1.05;
    let safeDist = Math.max(minDist, desiredDist);

    // 1. Curvature radius cap on the inside of turns so adjacent strips never fold or cross over
    const probeDs = 7.0;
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

    // 2. Global track corridor check — shrink lateral offset if it reaches toward any other part of the road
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

    // Scale height smoothly when lateral extent is pulled in around tight hairpins
    const fullSpan = Math.max(0.5, desiredDist - roadW);
    const actualSpan = Math.max(0, safeDist - roadW);
    const heightScale = Math.min(1, actualSpan / fullSpan);
    let vy = smp.position.y + desiredDy * (belowRoadOnly ? 1 : heightScale);

    if (belowRoadOnly) {
      vy = Math.min(vy, check.nearestY - 2.5);
    } else if (check.dist < corridorClear) {
      // Final safety net: if still near any road segment, keep terrain safely below road surface
      vy = Math.min(vy, check.nearestY - 1.5);
    }

    return new THREE.Vector3(vx, vy, vz);
  }

  public sampleAtS(s: number, out?: TrackSample): TrackSample {
    const clamped = Math.max(0, Math.min(this.totalLength, s));
    const f = (clamped / this.totalLength) * this.sampleCount;
    const i0 = Math.min(this.sampleCount - 1, Math.floor(f));
    const i1 = i0 + 1;
    const alpha = f - i0;
    const a = this.samples[i0];
    const b = this.samples[i1];

    const res: TrackSample = out ?? {
      position: new THREE.Vector3(),
      tangent: new THREE.Vector3(),
      right: new THREE.Vector3(),
      up: new THREE.Vector3(),
    };
    res.position.lerpVectors(a.position, b.position, alpha);
    res.tangent.lerpVectors(a.tangent, b.tangent, alpha).normalize();
    res.right.lerpVectors(a.right, b.right, alpha).normalize();
    res.up.lerpVectors(a.up, b.up, alpha).normalize();
    return res;
  }

  public getWorldPosition(s: number, lateral: number, yOffset = 0, out = new THREE.Vector3()): THREE.Vector3 {
    const smp = this.sampleAtS(s, this.tmpSample);
    out.copy(smp.position).addScaledVector(smp.right, lateral);
    out.y += yOffset;
    return out;
  }

  /**
   * Returns the signed horizontal (XZ) turn angle in radians of the track tangent from s0 to s1.
   * Positive = road curves to the right; Negative = road curves to the left.
   */
  public getHorizontalTurnAngle(s0: number, s1: number): number {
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

    // Right vector perpendicular to (u0x, 0, u0z) in XZ: cross(u0, +Y) = (-u0z, 0, u0x)
    const r0x = -u0z;
    const r0z = u0x;

    const dotForward = u1x * u0x + u1z * u0z;
    const dotRight = u1x * r0x + u1z * r0z;
    return Math.atan2(dotRight, dotForward);
  }

  public getRampInfoAt(s: number, lateral: number): { onRamp: boolean; height: number; slopePitch: number; ramp: RampInstance | null } {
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
  public getSolidBarrierBlock(
    prevS: number,
    nextS: number,
    lateral: number,
    airHeight: number,
  ): { barrier: HazardInstance; stopS: number } | null {
    for (const h of this.hazards) {
      if (h.def.type !== 'barrier') continue;
      if (airHeight >= h.clearHeight) continue;
      if (Math.abs(lateral - h.currentOffset) >= h.halfWidth + 0.44) continue;

      const stopS = h.s - (h.halfLength + 0.85);
      const backS = h.s + h.halfLength + 0.55;
      // Block if crossing stopS from behind OR already inside the barrier footprint from behind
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
  public resolveBarrierSideClamp(s: number, prevLat: number, nextLat: number, airHeight: number): number {
    let lat = nextLat;
    for (const h of this.hazards) {
      if (h.def.type !== 'barrier') continue;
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
  public getHazardAt(s: number, lateral: number, airHeight: number): HazardInstance | null {
    for (const h of this.hazards) {
      if (h.def.type === 'barrier') continue;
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
  public getUpcomingHazard(s: number, lookAhead = 22): HazardInstance | null {
    for (const h of this.hazards) {
      const ds = h.s - s;
      if (ds > -0.5 && ds <= lookAhead) {
        return h;
      }
    }
    return null;
  }

  /** Checks if a cyclist overlaps any moving traffic car on the track. */
  public getCarAt(s: number, lateral: number, airHeight: number): TrafficCarInstance | null {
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
  public getUpcomingCar(s: number, lookAhead = 28): TrafficCarInstance | null {
    let best: TrafficCarInstance | null = null;
    let bestDs = lookAhead + 1;
    for (const c of this.cars) {
      const ds = c.s - s;
      if (ds > -1.0 && ds <= lookAhead && ds < bestDs) {
        best = c;
        bestDs = ds;
      }
    }
    return best;
  }

  public setLightBeamIntensity(factor: number): void {
    const f = Math.max(0.25, Math.min(1.6, factor));
    if (this.carBeamMat) {
      this.carBeamMat.uniforms.uIntensity.value = 0.24 * f;
    }
    if (this.carPoolMat) {
      this.carPoolMat.uniforms.uIntensity.value = 0.28 * f;
    }
  }

  private buildRoadAndTerrain(): void {
    const kind = this.level.biomeKind;
    const segs = Math.min(380, Math.max(240, Math.round(this.totalLength * 0.30)));
    const roadW = this.roadHalfWidth;

    const roadPositions: number[] = [];
    const roadColors: number[] = [];
    const baseRoadColor = new THREE.Color(this.level.roadColor);
    const altRoadColor = baseRoadColor.clone().multiplyScalar(0.94);

    const markPositions: number[] = [];
    const markColors: number[] = [];
    const whiteMark = new THREE.Color(0xf8fafc);
    const yellowMark = new THREE.Color(0xfacc15);

    const terrainPositions: number[] = [];
    const terrainColors: number[] = [];
    const grassCol = new THREE.Color(this.level.grassColor);
    const grassDark = grassCol.clone().multiplyScalar(0.82);
    const sandCol = new THREE.Color(this.level.sandColor);
    const deckConcrete = new THREE.Color(0x64748b);
    const deckUnder = new THREE.Color(0x334155);
    const cliffDark = new THREE.Color(0x3f434d);
    const cliffLight = new THREE.Color(0x5b606e);

    const tmpA = this.sampleAtS(0);
    const tmpB = this.sampleAtS(0);

    const pushTri = (
      arr: number[],
      colArr: number[],
      v0: THREE.Vector3,
      v1: THREE.Vector3,
      v2: THREE.Vector3,
      c: THREE.Color,
    ) => {
      arr.push(v0.x, v0.y, v0.z, v1.x, v1.y, v1.z, v2.x, v2.y, v2.z);
      colArr.push(c.r, c.g, c.b, c.r, c.g, c.b, c.r, c.g, c.b);
    };

    const pushQuad = (
      arr: number[],
      colArr: number[],
      p00: THREE.Vector3,
      p10: THREE.Vector3,
      p11: THREE.Vector3,
      p01: THREE.Vector3,
      c1: THREE.Color,
      c2: THREE.Color,
    ) => {
      pushTri(arr, colArr, p00, p10, p11, c1);
      pushTri(arr, colArr, p00, p11, p01, c2);
    };

    for (let i = 0; i < segs; i++) {
      const s0 = (i / segs) * this.totalLength;
      const s1 = ((i + 1) / segs) * this.totalLength;
      this.sampleAtS(s0, tmpA);
      this.sampleAtS(s1, tmpB);

      const jitterA = Math.sin(i * 1.7) * 0.25;
      const jitterB = Math.sin((i + 1) * 1.7) * 0.25;

      const rL0 = tmpA.position.clone().addScaledVector(tmpA.right, -roadW);
      const rM0 = tmpA.position.clone().add(new THREE.Vector3(0, 0.03, 0));
      const rR0 = tmpA.position.clone().addScaledVector(tmpA.right, roadW);

      const rL1 = tmpB.position.clone().addScaledVector(tmpB.right, -roadW);
      const rM1 = tmpB.position.clone().add(new THREE.Vector3(0, 0.03, 0));
      const rR1 = tmpB.position.clone().addScaledVector(tmpB.right, roadW);

      const cA = i % 2 === 0 ? baseRoadColor : altRoadColor;
      const cB = i % 2 === 0 ? altRoadColor : baseRoadColor;
      pushQuad(roadPositions, roadColors, rL0, rM0, rM1, rL1, cA, cB);
      pushQuad(roadPositions, roadColors, rM0, rR0, rR1, rM1, cB, cA);

      // Painted road markings (city, overbridge, mountain, forest)
      if (kind !== 'coastal') {
        const dashOn = i % 3 !== 2;
        if (dashOn) {
          const lineColor = kind === 'mountain' || kind === 'forest' ? yellowMark : whiteMark;
          const mHalf = 0.14;
          const mL0 = tmpA.position.clone().addScaledVector(tmpA.right, -mHalf).add(new THREE.Vector3(0, 0.06, 0));
          const mR0 = tmpA.position.clone().addScaledVector(tmpA.right, mHalf).add(new THREE.Vector3(0, 0.06, 0));
          const mL1 = tmpB.position.clone().addScaledVector(tmpB.right, -mHalf).add(new THREE.Vector3(0, 0.06, 0));
          const mR1 = tmpB.position.clone().addScaledVector(tmpB.right, mHalf).add(new THREE.Vector3(0, 0.06, 0));
          pushQuad(markPositions, markColors, mL0, mR0, mR1, mL1, lineColor, lineColor);

          // Additional lane dividers for wide multi-lane city & overbridge tracks
          if (kind === 'city' || kind === 'overbridge') {
            for (const laneSign of [-1, 1]) {
              const lx = laneSign * roadW * 0.34;
              const dL0 = tmpA.position.clone().addScaledVector(tmpA.right, lx - 0.09).add(new THREE.Vector3(0, 0.06, 0));
              const dR0 = tmpA.position.clone().addScaledVector(tmpA.right, lx + 0.09).add(new THREE.Vector3(0, 0.06, 0));
              const dL1 = tmpB.position.clone().addScaledVector(tmpB.right, lx - 0.09).add(new THREE.Vector3(0, 0.06, 0));
              const dR1 = tmpB.position.clone().addScaledVector(tmpB.right, lx + 0.09).add(new THREE.Vector3(0, 0.06, 0));
              pushQuad(markPositions, markColors, dL0, dR0, dR1, dL1, whiteMark, whiteMark);
            }
          }
        }

        // Solid road edge lines
        const edgeCol = kind === 'overbridge' || kind === 'mountain' ? yellowMark : whiteMark;
        for (const side of [-1, 1]) {
          const ex = side * (roadW - 0.32);
          const eL0 = tmpA.position.clone().addScaledVector(tmpA.right, ex - 0.1).add(new THREE.Vector3(0, 0.055, 0));
          const eR0 = tmpA.position.clone().addScaledVector(tmpA.right, ex + 0.1).add(new THREE.Vector3(0, 0.055, 0));
          const eL1 = tmpB.position.clone().addScaledVector(tmpB.right, ex - 0.1).add(new THREE.Vector3(0, 0.055, 0));
          const eR1 = tmpB.position.clone().addScaledVector(tmpB.right, ex + 0.1).add(new THREE.Vector3(0, 0.055, 0));
          pushQuad(markPositions, markColors, eL0, eR0, eR1, eL1, edgeCol, edgeCol);
        }
      }

      const gc1 = i % 2 === 0 ? grassCol : grassDark;
      const gc2 = i % 2 === 0 ? grassDark : grassCol;

      if (kind === 'overbridge') {
        // Elevated concrete bridge deck side ledges + thick concrete girder walls
        const ledgeW = roadW + 1.05;
        const topL0 = tmpA.position.clone().addScaledVector(tmpA.right, -ledgeW).add(new THREE.Vector3(0, 0.25, 0));
        const topL1 = tmpB.position.clone().addScaledVector(tmpB.right, -ledgeW).add(new THREE.Vector3(0, 0.25, 0));
        const botL0 = tmpA.position.clone().addScaledVector(tmpA.right, -ledgeW).add(new THREE.Vector3(0, -1.65, 0));
        const botL1 = tmpB.position.clone().addScaledVector(tmpB.right, -ledgeW).add(new THREE.Vector3(0, -1.65, 0));

        const topR0 = tmpA.position.clone().addScaledVector(tmpA.right, ledgeW).add(new THREE.Vector3(0, 0.25, 0));
        const topR1 = tmpB.position.clone().addScaledVector(tmpB.right, ledgeW).add(new THREE.Vector3(0, 0.25, 0));
        const botR0 = tmpA.position.clone().addScaledVector(tmpA.right, ledgeW).add(new THREE.Vector3(0, -1.65, 0));
        const botR1 = tmpB.position.clone().addScaledVector(tmpB.right, ledgeW).add(new THREE.Vector3(0, -1.65, 0));

        pushQuad(terrainPositions, terrainColors, topL0, rL0, rL1, topL1, deckConcrete, deckConcrete);
        pushQuad(terrainPositions, terrainColors, botL0, topL0, topL1, botL1, deckUnder, deckUnder);
        pushQuad(terrainPositions, terrainColors, rR0, topR0, topR1, rR1, deckConcrete, deckConcrete);
        pushQuad(terrainPositions, terrainColors, topR0, botR0, botR1, topR1, deckUnder, deckUnder);
      } else if (kind === 'city') {
        // Raised concrete sidewalks + flat urban blocks on both sides
        const swW = roadW + 3.6;
        const farW = roadW + 68;
        const swL0 = tmpA.position.clone().addScaledVector(tmpA.right, -swW).add(new THREE.Vector3(0, 0.22, 0));
        const swL1 = tmpB.position.clone().addScaledVector(tmpB.right, -swW).add(new THREE.Vector3(0, 0.22, 0));
        const farL0 = tmpA.position.clone().addScaledVector(tmpA.right, -farW).add(new THREE.Vector3(0, 0.15, 0));
        const farL1 = tmpB.position.clone().addScaledVector(tmpB.right, -farW).add(new THREE.Vector3(0, 0.15, 0));

        const swR0 = tmpA.position.clone().addScaledVector(tmpA.right, swW).add(new THREE.Vector3(0, 0.22, 0));
        const swR1 = tmpB.position.clone().addScaledVector(tmpB.right, swW).add(new THREE.Vector3(0, 0.22, 0));
        const farR0 = tmpA.position.clone().addScaledVector(tmpA.right, farW).add(new THREE.Vector3(0, 0.15, 0));
        const farR1 = tmpB.position.clone().addScaledVector(tmpB.right, farW).add(new THREE.Vector3(0, 0.15, 0));

        pushQuad(terrainPositions, terrainColors, swL0, rL0, rL1, swL1, sandCol, sandCol);
        pushQuad(terrainPositions, terrainColors, farL0, swL0, swL1, farL1, gc1, gc2);
        pushQuad(terrainPositions, terrainColors, rR0, swR0, swR1, rR1, sandCol, sandCol);
        pushQuad(terrainPositions, terrainColors, swR0, farR0, farR1, swR1, gc1, gc2);
      } else if (kind === 'forest') {
        // Mossy forest embankments rising on both sides (curvature & corridor safe)
        const fL1_0 = this.computeSafeTerrainPoint(s0, tmpA, -1, roadW + 14, 2.6 + Math.sin(i * 0.45) * 1.4 + jitterA);
        const fL1_1 = this.computeSafeTerrainPoint(s1, tmpB, -1, roadW + 14, 2.6 + Math.sin((i + 1) * 0.45) * 1.4 + jitterB);
        const fL2_0 = this.computeSafeTerrainPoint(s0, tmpA, -1, roadW + 52, 14.0 + Math.cos(i * 0.24) * 5.2);
        const fL2_1 = this.computeSafeTerrainPoint(s1, tmpB, -1, roadW + 52, 14.0 + Math.cos((i + 1) * 0.24) * 5.2);

        const fR1_0 = this.computeSafeTerrainPoint(s0, tmpA, 1, roadW + 14, 2.2 + Math.cos(i * 0.42) * 1.3 + jitterA);
        const fR1_1 = this.computeSafeTerrainPoint(s1, tmpB, 1, roadW + 14, 2.2 + Math.cos((i + 1) * 0.42) * 1.3 + jitterB);
        const fR2_0 = this.computeSafeTerrainPoint(s0, tmpA, 1, roadW + 52, 12.0 + Math.sin(i * 0.26) * 4.5);
        const fR2_1 = this.computeSafeTerrainPoint(s1, tmpB, 1, roadW + 52, 12.0 + Math.sin((i + 1) * 0.26) * 4.5);

        pushQuad(terrainPositions, terrainColors, fL1_0, rL0, rL1, fL1_1, gc1, gc2);
        pushQuad(terrainPositions, terrainColors, fL2_0, fL1_0, fL1_1, fL2_1, gc2, gc1);
        pushQuad(terrainPositions, terrainColors, rR0, fR1_0, fR1_1, rR1, gc1, gc2);
        pushQuad(terrainPositions, terrainColors, fR1_0, fR2_0, fR2_1, fR1_1, gc2, gc1);
      } else if (kind === 'mountain') {
        // Left: jagged alpine cliff shoulder outside the guardrail; Right: deep rocky gorge drop-off.
        // Every vertex is curvature-clamped and corridor-checked so cliffs never fold across zigzag hairpins!
        const cL1_0 = this.computeSafeTerrainPoint(s0, tmpA, -1, roadW + 5.8, 5.2 + Math.sin(i * 0.7) * 1.4);
        const cL1_1 = this.computeSafeTerrainPoint(s1, tmpB, -1, roadW + 5.8, 5.2 + Math.sin((i + 1) * 0.7) * 1.4);

        const cL2_0 = this.computeSafeTerrainPoint(s0, tmpA, -1, roadW + 19.5, 16.5 + Math.cos(i * 0.31) * 4.2);
        const cL2_1 = this.computeSafeTerrainPoint(s1, tmpB, -1, roadW + 19.5, 16.5 + Math.cos((i + 1) * 0.31) * 4.2);

        const cR1_0 = this.computeSafeTerrainPoint(s0, tmpA, 1, roadW + 7.5, -(8.5 + Math.abs(Math.sin(i * 0.5)) * 2.2), true);
        const cR1_1 = this.computeSafeTerrainPoint(s1, tmpB, 1, roadW + 7.5, -(8.5 + Math.abs(Math.sin((i + 1) * 0.5)) * 2.2), true);

        const cR2_0 = this.computeSafeTerrainPoint(s0, tmpA, 1, roadW + 24.0, -24.0, true);
        const cR2_1 = this.computeSafeTerrainPoint(s1, tmpB, 1, roadW + 24.0, -24.0, true);

        const rc1 = i % 2 === 0 ? cliffDark : cliffLight;
        const rc2 = i % 2 === 0 ? cliffLight : cliffDark;
        pushQuad(terrainPositions, terrainColors, cL1_0, rL0, rL1, cL1_1, rc1, rc2);
        pushQuad(terrainPositions, terrainColors, cL2_0, cL1_0, cL1_1, cL2_1, rc2, rc1);
        pushQuad(terrainPositions, terrainColors, rR0, cR1_0, cR1_1, rR1, rc1, rc2);
        pushQuad(terrainPositions, terrainColors, cR1_0, cR2_0, cR2_1, cR1_1, rc2, rc1);
      } else {
        // Coastal: Left green hills, Right sandy beach down to ocean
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

    const roadGeo = this.trackGeo(new THREE.BufferGeometry());
    roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadPositions, 3));
    roadGeo.setAttribute('color', new THREE.Float32BufferAttribute(roadColors, 3));
    roadGeo.computeVertexNormals();
    const roadMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: kind === 'city' || kind === 'overbridge' ? 0.78 : 0.86,
        metalness: 0.04,
        flatShading: true,
      }),
    );
    const roadMesh = new THREE.Mesh(roadGeo, roadMat);
    roadMesh.receiveShadow = true;
    this.group.add(roadMesh);

    if (markPositions.length > 0) {
      const markGeo = this.trackGeo(new THREE.BufferGeometry());
      markGeo.setAttribute('position', new THREE.Float32BufferAttribute(markPositions, 3));
      markGeo.setAttribute('color', new THREE.Float32BufferAttribute(markColors, 3));
      markGeo.computeVertexNormals();
      const markMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          vertexColors: true,
          roughness: 0.65,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        }),
      );
      const markMesh = new THREE.Mesh(markGeo, markMat);
      markMesh.receiveShadow = true;
      this.group.add(markMesh);
    }

    const terrainGeo = this.trackGeo(new THREE.BufferGeometry());
    terrainGeo.setAttribute('position', new THREE.Float32BufferAttribute(terrainPositions, 3));
    terrainGeo.setAttribute('color', new THREE.Float32BufferAttribute(terrainColors, 3));
    terrainGeo.computeVertexNormals();
    const terrainMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.9,
        metalness: 0.02,
        flatShading: true,
      }),
    );
    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    terrainMesh.receiveShadow = true;
    this.group.add(terrainMesh);

    // Overbridge tall concrete support piers descending to the canyon/river below
    if (kind === 'overbridge') {
      const pierGeo = this.trackGeo(new THREE.BoxGeometry(2.2, 26, 2.2));
      const beamGeo = this.trackGeo(new THREE.BoxGeometry(roadW * 2 + 1.8, 1.4, 2.0));
      const pierMat = this.trackMat(
        new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.88, flatShading: true }),
      );
      for (let s = 24; s < this.totalLength - 18; s += 30) {
        const smp = this.sampleAtS(s);
        const yaw = Math.atan2(smp.tangent.x, smp.tangent.z);
        const pierGroup = new THREE.Group();
        pierGroup.position.copy(smp.position);
        pierGroup.rotation.y = yaw;

        const cross = new THREE.Mesh(beamGeo, pierMat);
        cross.position.set(0, -1.8, 0);
        pierGroup.add(cross);

        for (const side of [-1, 1]) {
          const col = new THREE.Mesh(pierGeo, pierMat);
          col.position.set(side * (roadW - 1.2), -14.5, 0);
          pierGroup.add(col);
        }
        this.group.add(pierGroup);
      }
    }
  }

  private buildWaterExpanse(): void {
    const isOverbridge = this.level.biomeKind === 'overbridge';
    const oceanLen = Math.max(2800, this.totalLength + 1600);
    const waterGeo = this.trackGeo(new THREE.PlaneGeometry(3800, oceanLen, 32, 36));
    waterGeo.rotateX(-Math.PI / 2);

    const waterMat = this.trackMat(
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: this.waterUniforms.uTime,
          uWaterColor: { value: new THREE.Color(this.level.waterColor) },
          uSunColor: { value: new THREE.Color(this.level.sunColor) },
          uFogColor: this.waterUniforms.uFogColor,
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
        `,
      }),
    );

    const ocean = new THREE.Mesh(waterGeo, waterMat);
    ocean.position.set(isOverbridge ? 0 : 220, isOverbridge ? -21.0 : -3.1, -this.totalLength * 0.5);
    this.group.add(ocean);
  }

  private buildDistantLandmarks(props: PropTemplates): void {
    const kind = this.level.biomeKind;
    let seed = this.level.id * 4999 + 773;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    const islandGeo = this.trackGeo(new THREE.ConeGeometry(1, 1, 7));
    const sandBaseGeo = this.trackGeo(new THREE.CylinderGeometry(0.95, 1.25, 0.18, 7));
    const peakMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color:
          kind === 'mountain'
            ? 0x4b5263
            : new THREE.Color(this.level.grassColor).multiplyScalar(0.82),
        roughness: 0.92,
        flatShading: true,
      }),
    );
    const snowMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.85, flatShading: true }),
    );
    const cliffMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(this.level.sandColor).multiplyScalar(0.75),
        roughness: 0.9,
        flatShading: true,
      }),
    );

    if (kind === 'coastal') {
      const islandCount = Math.max(6, Math.floor(this.totalLength / 180));
      for (let i = 0; i < islandCount; i++) {
        const s = ((i + 0.35) / islandCount) * this.totalLength;
        const smp = this.sampleAtS(s);
        const radius = 20 + rand() * 28;
        const height = 16 + rand() * 34;
        const distOut = 95 + rand() * 140;
        const pos = smp.position.clone().addScaledVector(smp.right, distOut);
        if (!this.isClearOfTrack(pos.x, pos.z, radius, 12)) continue;

        const islandGroup = new THREE.Group();
        islandGroup.position.set(pos.x, -3.2, pos.z);

        const base = new THREE.Mesh(sandBaseGeo, cliffMat);
        base.scale.set(radius, 8, radius);
        base.position.y = 1.2;
        islandGroup.add(base);

        const mainPeak = new THREE.Mesh(islandGeo, peakMat);
        mainPeak.scale.set(radius * 0.88, height, radius * 0.88);
        mainPeak.position.y = height * 0.5;
        mainPeak.rotation.y = rand() * Math.PI;
        islandGroup.add(mainPeak);
        this.group.add(islandGroup);
      }

      const ridgeCount = Math.max(7, Math.floor(this.totalLength / 150));
      for (let i = 0; i < ridgeCount; i++) {
        const s = ((i + 0.5) / ridgeCount) * this.totalLength;
        const smp = this.sampleAtS(s);
        const radius = 28 + rand() * 34;
        const height = 28 + rand() * 44;
        const distLeft = -(this.roadHalfWidth + radius + 38 + rand() * 55);
        const pos = smp.position.clone().addScaledVector(smp.right, distLeft);
        if (!this.isClearOfTrack(pos.x, pos.z, radius, 12)) continue;

        const peak = new THREE.Mesh(islandGeo, peakMat);
        peak.scale.set(radius, height, radius);
        peak.position.set(pos.x, pos.y + height * 0.42 - 4, pos.z);
        peak.rotation.y = rand() * Math.PI * 2;
        this.group.add(peak);
      }
    } else if (kind === 'mountain') {
      // Towering snow-tipped alpine peaks placed strictly outside the zigzag pass envelope
      const zSpan = Math.max(200, this.trackMaxZ - this.trackMinZ);
      const peakCount = Math.max(12, Math.floor(zSpan / 72));
      const placeAlpinePeak = (px: number, pz: number, baseY: number, radius: number, height: number) => {
        if (!this.isClearOfTrack(px, pz, radius, 18)) return;
        const peak = new THREE.Mesh(islandGeo, peakMat);
        peak.scale.set(radius, height, radius);
        peak.position.set(px, baseY + height * 0.35 - 16, pz);
        peak.rotation.y = rand() * Math.PI * 2;
        this.group.add(peak);

        const cap = new THREE.Mesh(islandGeo, snowMat);
        cap.scale.set(radius * 0.34, height * 0.32, radius * 0.34);
        cap.position.set(px, baseY + height * 0.70 - 16, pz);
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

      // Scenic horizon peaks far behind the finish line
      for (let i = 0; i < 4; i++) {
        const radius = 34 + rand() * 32;
        const height = 56 + rand() * 50;
        const px = this.trackMinX + ((i + 0.5) / 4) * Math.max(80, this.trackMaxX - this.trackMinX) + (rand() - 0.5) * 40;
        const pz = this.trackMinZ - (this.roadHalfWidth + radius + 55 + rand() * 45);
        placeAlpinePeak(px, pz, 0, radius, height);
      }
    } else if (kind === 'overbridge') {
      // Distant city skyline silhouettes rising from the harbour shores far across the water
      const skyCount = Math.max(12, Math.floor(this.totalLength / 85));
      for (let i = 0; i < skyCount; i++) {
        const s = ((i + 0.25) / skyCount) * this.totalLength;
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
    } else if (kind === 'forest') {
      // Deep emerald forest hills rising behind both sides
      const hillCount = Math.max(10, Math.floor(this.totalLength / 110));
      for (let i = 0; i < hillCount; i++) {
        const s = ((i + 0.4) / hillCount) * this.totalLength;
        const smp = this.sampleAtS(s);
        for (const side of [-1, 1]) {
          const radius = 32 + rand() * 34;
          const height = 24 + rand() * 36;
          const dist = side * (this.roadHalfWidth + radius + 40 + rand() * 48);
          const pos = smp.position.clone().addScaledVector(smp.right, dist);
          if (!this.isClearOfTrack(pos.x, pos.z, radius, 12)) continue;
          const hill = new THREE.Mesh(islandGeo, peakMat);
          hill.scale.set(radius, height, radius);
          hill.position.set(pos.x, pos.y + height * 0.36 - 4, pos.z);
          hill.rotation.y = rand() * Math.PI * 2;
          this.group.add(hill);
        }
      }
    }
  }

  private buildStartAndFinishArches(): void {
    this.addBannerArch(24, 'start');
    if (this.totalLength > 1500) {
      this.addBannerArch(this.finishS * 0.34, 'checkpoint', 'CHECKPOINT 1');
      this.addBannerArch(this.finishS * 0.67, 'checkpoint', 'CHECKPOINT 2');
    } else {
      this.addBannerArch(this.finishS * 0.5, 'checkpoint', 'HALFWAY!');
    }
    this.addBannerArch(this.finishS, 'finish');
  }

  private addBannerArch(s: number, kind: 'start' | 'finish' | 'checkpoint', label?: string): void {
    this.archSList.push(s);
    const smp = this.sampleAtS(s);
    const archGroup = new THREE.Group();
    archGroup.position.copy(smp.position);
    const yaw = Math.atan2(smp.tangent.x, smp.tangent.z);
    archGroup.rotation.y = yaw;

    const span = this.roadHalfWidth + 1.25;
    const isModern = this.level.biomeKind === 'city' || this.level.biomeKind === 'overbridge';
    const postMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: isModern ? 0x334155 : 0x7a4826,
        roughness: isModern ? 0.45 : 0.82,
        metalness: isModern ? 0.55 : 0.0,
        flatShading: true,
      }),
    );

    const postGeo = this.trackGeo(new THREE.BoxGeometry(0.55, 7.2, 0.55));
    const leftPost = new THREE.Mesh(postGeo, postMat);
    leftPost.position.set(-span, 3.5, 0);
    leftPost.rotation.z = -0.06;
    leftPost.castShadow = true;
    archGroup.add(leftPost);

    const rightPost = new THREE.Mesh(postGeo, postMat);
    rightPost.position.set(span, 3.5, 0);
    rightPost.rotation.z = 0.06;
    rightPost.castShadow = true;
    archGroup.add(rightPost);

    const bannerTex = this.trackTex(this.createBannerTexture(kind, label));
    const bannerGeo = this.trackGeo(new THREE.BoxGeometry(span * 2.04, 1.5, 0.26));
    const bannerMat = this.trackMat(new THREE.MeshStandardMaterial({ map: bannerTex, roughness: 0.55 }));
    const banner = new THREE.Mesh(bannerGeo, bannerMat);
    banner.position.set(0, 6.2, 0);
    banner.castShadow = true;
    archGroup.add(banner);

    if (kind !== 'checkpoint') {
      const lineTex = this.trackTex(this.createCheckeredTexture());
      const lineGeo = this.trackGeo(new THREE.PlaneGeometry(this.roadHalfWidth * 2, 2.2));
      lineGeo.rotateX(-Math.PI / 2);
      const lineMat = this.trackMat(
        new THREE.MeshStandardMaterial({ map: lineTex, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2 }),
      );
      const lineMesh = new THREE.Mesh(lineGeo, lineMat);
      lineMesh.position.set(0, 0.07, 0);
      archGroup.add(lineMesh);
    }

    this.group.add(archGroup);
  }

  private createBannerTexture(kind: 'start' | 'finish' | 'checkpoint', label?: string): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    if (kind === 'finish') {
      const sq = 32;
      for (let y = 0; y < 4; y++) {
        for (let x = 0; x < 16; x++) {
          ctx.fillStyle = (x + y) % 2 === 0 ? '#172038' : '#ffffff';
          ctx.fillRect(x * sq, y * sq, sq, sq);
        }
      }
      ctx.fillStyle = '#ff4b6e';
      ctx.fillRect(140, 26, 232, 76);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 6;
      ctx.strokeRect(140, 26, 232, 76);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 52px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('FINISH', 256, 66);
    } else if (kind === 'checkpoint') {
      ctx.fillStyle = '#172038';
      ctx.fillRect(0, 0, 512, 128);
      ctx.fillStyle = '#1fd1c7';
      ctx.fillRect(10, 10, 492, 108);
      ctx.fillStyle = '#172038';
      ctx.fillRect(22, 22, 468, 84);
      ctx.fillStyle = '#ffd43b';
      ctx.font = 'bold 44px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label ?? 'CHECKPOINT', 256, 66);
    } else {
      ctx.fillStyle = '#f8e9dc';
      ctx.fillRect(0, 0, 512, 128);
      const colors = ['#18a8a8', '#e8483c', '#18a8a8', '#e8483c', '#18a8a8'];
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
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createCheckeredTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    const sq = 32;
    for (let y = 0; y < 2; y++) {
      for (let x = 0; x < 8; x++) {
        ctx.fillStyle = (x + y) % 2 === 0 ? '#182038' : '#ffffff';
        ctx.fillRect(x * sq, y * sq, sq, sq);
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.repeat.set(2, 1);
    return tex;
  }

  private buildEdgeBarriersAndLights(props: PropTemplates): void {
    const kind = this.level.biomeKind;
    const edgeOffset = this.roadHalfWidth + 0.55;

    if (kind === 'overbridge' || kind === 'mountain') {
      // Continuous steel highway / mountain guardrails!
      const railMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: kind === 'overbridge' ? 0xcbd5e1 : 0xe2e8f0,
          roughness: 0.42,
          metalness: 0.58,
          flatShading: true,
        }),
      );
      const postMat = this.trackMat(
        new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65, metalness: 0.45 }),
      );
      const reflectorMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xfacc15,
          emissive: 0xffae00,
          emissiveIntensity: 0.9,
          roughness: 0.25,
        }),
      );
      const postGeo = this.trackGeo(new THREE.BoxGeometry(0.18, 1.15, 0.18));
      const railUnitGeo = this.trackGeo(new THREE.BoxGeometry(0.14, 0.34, 1.0));
      const reflGeo = this.trackGeo(new THREE.BoxGeometry(0.16, 0.16, 0.24));

      const spacing = 10;
      const prevPos: Record<number, THREE.Vector3 | null> = { [-1]: null, [1]: null };
      const sides = kind === 'mountain' ? [-1, 1] : [-1, 1];

      for (let s = 6; s < this.totalLength - 12; s += spacing) {
        const smp = this.sampleAtS(s);
        for (const side of sides) {
          const pos = smp.position.clone().addScaledVector(smp.right, side * edgeOffset);
          const pMesh = new THREE.Mesh(postGeo, postMat);
          pMesh.position.copy(pos);
          pMesh.position.y += 0.56;
          this.group.add(pMesh);

          const prev = prevPos[side];
          if (prev) {
            const spanDir = pos.clone().sub(prev);
            const spanLen = spanDir.length();
            const rail = new THREE.Mesh(railUnitGeo, railMat);
            rail.scale.set(1, 1, spanLen + 0.1);
            rail.position.copy(prev).addScaledVector(spanDir, 0.5);
            rail.position.y += 0.85;
            rail.lookAt(pos.x, pos.y + 0.85, pos.z);
            this.group.add(rail);

            if (Math.round(s / spacing) % 2 === 0) {
              const refl = new THREE.Mesh(reflGeo, reflectorMat);
              refl.position.copy(rail.position);
              refl.position.y += 0.2;
              this.group.add(refl);
            }
          }
          prevPos[side] = pos;
        }
      }
    } else if (kind === 'coastal') {
      // Classic tropical wooden posts + colourful bunting
      const spacing = 16;
      const ropeMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0x3b2c24 }));
      const pennantGeo = this.trackGeo(new THREE.BufferGeometry());
      pennantGeo.setAttribute(
        'position',
        new THREE.Float32BufferAttribute([-0.28, 0.0, 0.0, 0.28, 0.0, 0.0, 0.0, -0.55, 0.0], 3),
      );
      pennantGeo.computeVertexNormals();
      const pennantMats = BUNTING_COLORS.map((hex) =>
        this.trackMat(
          new THREE.MeshStandardMaterial({ color: hex, roughness: 0.65, side: THREE.DoubleSide }),
        ),
      );
      const ropeUnitGeo = this.trackGeo(new THREE.CylinderGeometry(0.018, 0.018, 1.0, 4));
      const prevPostPos: Record<number, THREE.Vector3 | null> = { [-1]: null, [1]: null };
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
            const a = prev.clone().add(new THREE.Vector3(0, 1.12, 0));
            const b = pos.clone().add(new THREE.Vector3(0, 1.12, 0));
            const spanDir = b.clone().sub(a);
            const spanLen = spanDir.length();
            const rope = new THREE.Mesh(ropeUnitGeo, ropeMat);
            rope.scale.set(1, spanLen, 1);
            rope.position.copy(a).addScaledVector(spanDir, 0.5);
            rope.position.y -= 0.08;
            rope.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), spanDir.clone().normalize());
            this.group.add(rope);

            const yaw = Math.atan2(spanDir.x, spanDir.z) + Math.PI / 2;
            for (let f = 1; f <= 4; f++) {
              const t = f / 5;
              const sag = Math.sin(t * Math.PI) * 0.22;
              const flag = new THREE.Mesh(pennantGeo, pennantMats[flagCounter % pennantMats.length]);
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
    } else if (kind === 'forest') {
      // Rustic wooden trail posts along woodland edges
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

    // Streetlights along City & Overbridge tracks (skip any lamppost that would block a billboard sightline)
    if (kind === 'city' || kind === 'overbridge') {
      const lampStep = 26;
      const lampEdge = this.roadHalfWidth + (kind === 'overbridge' ? 0.85 : 1.45);
      for (let s = 16; s < this.totalLength - 20; s += lampStep) {
        const smp = this.sampleAtS(s);
        const yaw = Math.atan2(-smp.tangent.x, -smp.tangent.z);
        for (const side of [-1, 1] as const) {
          const pos = smp.position.clone().addScaledVector(smp.right, side * lampEdge);
          if (!this.isClearOfBillboards(s, side, pos.x, pos.z, 1.2, lampEdge, 32, 8)) {
            continue;
          }
          const lamp = props.streetlight.clone(true);
          lamp.position.copy(pos);
          // Streetlight arm extends toward +X; point arm inward over the road
          lamp.rotation.y = yaw + (side < 0 ? 0 : Math.PI);
          this.group.add(lamp);
        }
      }
    }
  }

  private buildSceneryProps(props: PropTemplates): void {
    const kind = this.level.biomeKind;
    let seed = this.level.id * 9173 + 1337;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    const edge = this.roadHalfWidth;

    if (kind === 'forest') {
      // Dense pine & leafy trees lining both sides closely, plus mossy logs and rocks
      const treeStep = this.totalLength > 1400 ? 14 : 11;
      for (let s = 10; s < this.totalLength - 10; s += treeStep) {
        const smp = this.sampleAtS(s);
        for (const side of [-1, 1] as const) {
          // Near tree row
          const scale1 = 0.95 + rand() * 0.65;
          const dist1 = edge + 3.2 + rand() * 5.2;
          const pos1 = smp.position.clone().addScaledVector(smp.right, side * dist1);
          if (
            this.isClearOfTrack(pos1.x, pos1.z, 2.2 * scale1, 1.2) &&
            this.isClearOfBillboards(s, side, pos1.x, pos1.z, 2.5 * scale1, dist1, 26, 9)
          ) {
            pos1.y += 0.45;
            const tree1 = (rand() < 0.62 ? props.pine : props.leafy).clone(true);
            tree1.position.copy(pos1);
            tree1.scale.setScalar(scale1);
            tree1.rotation.y = rand() * Math.PI * 2;
            this.group.add(tree1);
          }

          // Second deeper woodland layer
          if (rand() > 0.25) {
            const scale2 = 1.15 + rand() * 0.75;
            const dist2 = edge + 10.5 + rand() * 14.0;
            const pos2 = smp.position.clone().addScaledVector(smp.right, side * dist2);
            if (
              this.isClearOfTrack(pos2.x, pos2.z, 2.3 * scale2, 1.8) &&
              this.isClearOfBillboards(s, side, pos2.x, pos2.z, 2.5 * scale2, dist2, 22, 8)
            ) {
              pos2.y += 2.2;
              const tree2 = (rand() < 0.7 ? props.pine : props.leafy).clone(true);
              tree2.position.copy(pos2);
              tree2.scale.setScalar(scale2);
              tree2.rotation.y = rand() * Math.PI * 2;
              this.group.add(tree2);
            }
          }

          // Fallen logs & rocks on the woodland shoulder
          if (rand() < 0.22) {
            const logScale = 0.85 + rand() * 0.45;
            const logDist = edge + 2.6 + rand() * 2.5;
            const logPos = smp.position.clone().addScaledVector(smp.right, side * logDist);
            if (
              this.isClearOfTrack(logPos.x, logPos.z, 1.8 * logScale, 1.0) &&
              this.isClearOfBillboards(s, side, logPos.x, logPos.z, 2.0 * logScale, logDist, 18, 6)
            ) {
              const log = (rand() < 0.55 ? props.log : props.rock).clone(true);
              log.position.copy(logPos);
              log.rotation.y = rand() * Math.PI * 2;
              log.scale.setScalar(logScale);
              this.group.add(log);
            }
          }
        }
      }
    } else if (kind === 'city') {
      // Urban skyscrapers & mid-rise buildings lining both sides of the street, stepped cleanly behind billboards
      const bldgStep = 18;
      const wallMatCache = new Map<number, THREE.MeshStandardMaterial>();
      for (let s = 12; s < this.totalLength - 14; s += bldgStep) {
        const smp = this.sampleAtS(s);
        const yaw = Math.atan2(-smp.tangent.x, -smp.tangent.z);
        for (const side of [-1, 1] as const) {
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
            if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial) {
              if (child.material.name === 'BuildingWallMat') {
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
    } else if (kind === 'mountain') {
      // Jagged alpine crags & sparse pines placed strictly outside the road, guardrail, and billboard sightlines
      const cragStep = 18;
      for (let s = 14; s < this.totalLength - 14; s += cragStep) {
        const smp = this.sampleAtS(s);
        // Left cliff boulders (clear of guardrail, zigzag bends, and billboards)
        const cragScale = 0.75 + rand() * 0.65;
        const cragRadius = 2.6 * cragScale;
        const cragDist = edge + cragRadius + 2.8 + rand() * 4.0;
        const posL = smp.position.clone().addScaledVector(smp.right, -cragDist);
        if (
          this.isClearOfTrack(posL.x, posL.z, cragRadius, 2.4) &&
          this.isClearOfBillboards(s, -1, posL.x, posL.z, cragRadius, cragDist, 26, 9)
        ) {
          posL.y += 1.0;
          const crag = props.boulder.clone(true);
          crag.position.copy(posL);
          crag.scale.setScalar(cragScale);
          crag.rotation.y = rand() * Math.PI * 2;
          this.group.add(crag);
        }

        // Occasional hardy alpine pine higher up on the left cliff
        if (rand() < 0.42) {
          const pineScale = 0.85 + rand() * 0.50;
          const pineRadius = 2.2 * pineScale;
          const pineDist = edge + pineRadius + 5.2 + rand() * 6.5;
          const pPos = smp.position.clone().addScaledVector(smp.right, -pineDist);
          if (
            this.isClearOfTrack(pPos.x, pPos.z, pineRadius, 2.8) &&
            this.isClearOfBillboards(s, -1, pPos.x, pPos.z, pineRadius, pineDist, 26, 9)
          ) {
            pPos.y += 3.2;
            const pine = props.pine.clone(true);
            pine.position.copy(pPos);
            pine.scale.setScalar(pineScale);
            this.group.add(pine);
          }
        }
      }
    } else if (kind === 'coastal') {
      // Classic tropical palms, beach tents, tiki huts, and boulders
      const palmStep = this.totalLength > 1100 ? 22 : 17;
      for (let s = 12; s < this.totalLength - 10; s += palmStep) {
        const smp = this.sampleAtS(s);
        for (const side of [-1, 1] as const) {
          if (rand() < 0.24) continue;
          const pScale = 0.85 + rand() * 0.55;
          const dist = edge + 3.4 + rand() * 8.0;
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
      const tentMatCache = new Map<number, THREE.MeshStandardMaterial>();
      for (let s = 26; s < this.totalLength - 28; s += propStep) {
        const smp = this.sampleAtS(s);
        const side: -1 | 1 = rand() > 0.45 ? -1 : 1;
        const dist = edge + 4.8 + rand() * 4.0;
        const pos = smp.position.clone().addScaledVector(smp.right, side * dist);
        pos.y += side < 0 ? 0.35 : -0.35;

        const roll = rand();
        if (
          roll < 0.45 &&
          this.isClearOfTrack(pos.x, pos.z, 2.6, 1.4) &&
          this.isClearOfBillboards(s, side, pos.x, pos.z, 2.6, dist, 24, 8)
        ) {
          const tent = props.tent.clone(true);
          const accentHex = TENT_ACCENTS[tentIndex % TENT_ACCENTS.length];
          tentIndex++;
          tent.traverse((child) => {
            if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial) {
              if (child.material.name === 'TentAccentMat') {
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
          if (
            this.isClearOfTrack(hutPos.x, hutPos.z, 3.0, 1.4) &&
            this.isClearOfBillboards(s, side, hutPos.x, hutPos.z, 3.0, dist + 2.4, 24, 8)
          ) {
            const hut = props.hut.clone(true);
            hut.position.copy(hutPos);
            hut.rotation.y = Math.atan2(smp.tangent.x, smp.tangent.z) + (side < 0 ? Math.PI / 2 : -Math.PI / 2);
            this.group.add(hut);
          }
        }

        const rockSide: -1 | 1 = side === -1 ? 1 : -1;
        const rockSx = 0.75 + rand() * 0.85;
        const rockSy = 0.7 + rand() * 0.65;
        const rockSz = 0.75 + rand() * 0.85;
        const rockDist = edge + 2.6 + rand() * 3.5;
        const rockPos = smp.position.clone().addScaledVector(smp.right, rockSide * rockDist);
        if (
          this.isClearOfTrack(rockPos.x, rockPos.z, 1.8 * Math.max(rockSx, rockSz), 1.0) &&
          this.isClearOfBillboards(s, rockSide, rockPos.x, rockPos.z, 1.8 * Math.max(rockSx, rockSz), rockDist, 18, 6)
        ) {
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

  private buildRoadsideBillboards(): void {
    const kind = this.level.biomeKind;
    const isNight = Boolean(this.level.isNightBiome);
    const isSteel = kind === 'city' || kind === 'overbridge' || kind === 'mountain';
    const isOverbridge = kind === 'overbridge';

    const posters = createBillboardPosterSet(kind);
    const seenPosterTex = new Set<THREE.Texture>();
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

    // Shared geometries (all tracked for clean disposal)
    const posterFaceGeo = this.trackGeo(new THREE.PlaneGeometry(boardW, boardH));
    const frameBoxGeo = this.trackGeo(new THREE.BoxGeometry(frameW, frameH, 0.28));
    const backBraceGeo = this.trackGeo(new THREE.BoxGeometry(frameW * 0.88, 0.16, 0.14));
    const legGeo = this.trackGeo(new THREE.BoxGeometry(0.32, 5.4, 0.32));
    const footGeo = this.trackGeo(new THREE.BoxGeometry(0.68, 0.38, 0.68));
    const lampArmGeo = this.trackGeo(new THREE.BoxGeometry(0.10, 0.10, 0.72));
    const lampHeadGeo = this.trackGeo(new THREE.BoxGeometry(0.42, 0.16, 0.24));
    const cantArmGeo = this.trackGeo(new THREE.BoxGeometry(3.4, 0.26, 0.26));
    const cantStrutGeo = this.trackGeo(new THREE.BoxGeometry(3.9, 0.20, 0.20));

    // Shared 3D topper geometries for wild comic silhouettes
    const boltShape = new THREE.Shape();
    boltShape.moveTo(0.18, 0.95);
    boltShape.lineTo(-0.42, 0.05);
    boltShape.lineTo(-0.04, 0.05);
    boltShape.lineTo(-0.28, -0.85);
    boltShape.lineTo(0.46, 0.18);
    boltShape.lineTo(0.06, 0.18);
    boltShape.closePath();
    const boltGeo = this.trackGeo(new THREE.ExtrudeGeometry(boltShape, { depth: 0.18, bevelEnabled: false }));
    boltGeo.center();

    const starShape = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 0.82 : 0.38;
      const a = (i * Math.PI) / 5 + Math.PI / 2;
      const sx = Math.cos(a) * r;
      const sy = Math.sin(a) * r;
      if (i === 0) starShape.moveTo(sx, sy);
      else starShape.lineTo(sx, sy);
    }
    starShape.closePath();
    const starGeo = this.trackGeo(new THREE.ExtrudeGeometry(starShape, { depth: 0.18, bevelEnabled: false }));
    starGeo.center();

    const crownShape = new THREE.Shape();
    crownShape.moveTo(-0.85, -0.42);
    crownShape.lineTo(-0.95, 0.45);
    crownShape.lineTo(-0.36, 0.02);
    crownShape.lineTo(0, 0.68);
    crownShape.lineTo(0.36, 0.02);
    crownShape.lineTo(0.95, 0.45);
    crownShape.lineTo(0.85, -0.42);
    crownShape.closePath();
    const crownGeo = this.trackGeo(new THREE.ExtrudeGeometry(crownShape, { depth: 0.18, bevelEnabled: false }));
    crownGeo.center();

    const flagFinGeo = this.trackGeo(new THREE.BoxGeometry(1.75, 0.95, 0.14));
    const flagTex = this.trackTex(this.createCheckeredTexture());
    const flagFinMat = this.trackMat(
      new THREE.MeshStandardMaterial({ map: flagTex, roughness: 0.45, metalness: 0.05 }),
    );

    const topperGeos: Record<BillboardTopperKind, THREE.BufferGeometry> = {
      bolt: boltGeo,
      star: starGeo,
      flag: flagFinGeo,
      crown: crownGeo,
    };

    // Shared structural materials
    const legMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: isSteel ? 0x334155 : 0x6b3f23,
        roughness: isSteel ? 0.48 : 0.84,
        metalness: isSteel ? 0.55 : 0.04,
        flatShading: true,
      }),
    );
    const darkMetalMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.55,
        metalness: 0.45,
        flatShading: true,
      }),
    );
    const bulbMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfff8dc,
        emissive: 0xffe484,
        emissiveIntensity: isNight ? 1.85 : 1.15,
        roughness: 0.2,
      }),
    );

    // Pre-build one poster material, frame material, and topper material per poster spec
    const posterMats = posters.map((p) =>
      this.trackMat(
        new THREE.MeshStandardMaterial({
          map: p.texture,
          emissiveMap: p.texture,
          emissive: new THREE.Color(0xffffff),
          emissiveIntensity: isNight ? 0.52 : 0.20,
          roughness: 0.48,
          metalness: 0.04,
        }),
      ),
    );
    const frameMats = posters.map((p) =>
      this.trackMat(
        new THREE.MeshStandardMaterial({
          color: p.frameColor,
          emissive: p.frameColor,
          emissiveIntensity: isNight ? 0.35 : 0.10,
          roughness: 0.4,
          metalness: 0.12,
          flatShading: true,
        }),
      ),
    );
    const accentMats = posters.map((p) =>
      this.trackMat(
        new THREE.MeshStandardMaterial({
          color: p.accentColor,
          emissive: p.accentColor,
          emissiveIntensity: isNight ? 0.55 : 0.22,
          roughness: 0.35,
          metalness: 0.1,
          flatShading: true,
        }),
      ),
    );

    const stepS = this.totalLength > 1500 ? 74 : 60;
    const baseDist = isOverbridge
      ? this.roadHalfWidth + 4.15
      : kind === 'city'
        ? this.roadHalfWidth + 4.35
        : kind === 'mountain'
          ? this.roadHalfWidth + 4.25
          : this.roadHalfWidth + 4.55;

    const lateralHalfSpan = frameW * 0.5 * Math.cos(tiltAngle);
    const innerDist = baseDist - lateralHalfSpan;
    const outerDist = baseDist + lateralHalfSpan;
    const halfSpan = frameW * 0.54;
    const terrainSegs = Math.min(380, Math.max(240, Math.round(this.totalLength * 0.30)));

    let posterIndex = 0;
    const minInnerClear = this.roadHalfWidth + 1.15;

    for (let rawS = 46; rawS < this.finishS - 28; rawS += stepS) {
      let s = rawS;
      // Avoid placing a billboard right behind or under any start/checkpoint/finish arch
      for (let ai = 0; ai < this.archSList.length; ai++) {
        const archS = this.archSList[ai];
        if (s >= archS - 6 && s <= archS + 20) {
          s = archS + 24;
        }
      }
      if (s >= this.finishS - 24) continue;

      const smp = this.sampleAtS(s);
      // Mountain stays on the left cliff shoulder so stands never hang over the sheer right gorge
      const side: -1 | 1 = kind === 'mountain' ? -1 : posterIndex % 2 === 0 ? -1 : 1;
      const pos = smp.position.clone().addScaledVector(smp.right, side * baseDist);

      const baseYaw = Math.atan2(-smp.tangent.x, -smp.tangent.z);
      const yaw = baseYaw + (side < 0 ? tiltAngle : -tiltAngle);

      // Verify billboard center and both corners stay cleanly outside the road, ropes, and guardrails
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
        halfSpan,
      });

      const stand = new THREE.Group();
      stand.name = `Billboard_${poster.id}_${posterIndex}`;

      // Match ground height gracefully per biome (elevate mountain boards cleanly above the left cliff slope)
      let yAdjust = 0;
      if (kind === 'forest') yAdjust = 0.35;
      else if (kind === 'city') yAdjust = 0.22;
      else if (kind === 'overbridge') yAdjust = 0.25;
      else if (kind === 'mountain') {
        const segIdx = (s / this.totalLength) * terrainSegs;
        const h1 = 5.2 + Math.sin(segIdx * 0.7) * 1.4;
        const h2 = 16.5 + Math.cos(segIdx * 0.31) * 4.2;
        const tCliff = Math.max(0, (outerDist - this.roadHalfWidth - 5.8) / (19.5 - 5.8));
        const cliffOuterY = h1 + tCliff * (h2 - h1);
        const frameBottomLocalY = boardCenterY - frameH * 0.5;
        yAdjust = Math.max(2.6, cliffOuterY - frameBottomLocalY + 0.65);
      } else if (kind === 'coastal') yAdjust = side < 0 ? 0.3 : -0.25;

      stand.position.set(pos.x, pos.y + yAdjust, pos.z);
      stand.rotation.y = yaw;

      // Support structure (grounded posts on terrain, cantilevered bridge trusses on overbridge)
      if (isOverbridge) {
        const inwardDir = -side;
        const armA = new THREE.Mesh(cantArmGeo, legMat);
        armA.position.set(inwardDir * 2.1, 2.25, 0);
        stand.add(armA);

        const strutA = new THREE.Mesh(cantStrutGeo, darkMetalMat);
        strutA.position.set(inwardDir * 2.1, 0.95, 0);
        strutA.rotation.z = inwardDir * -0.58;
        stand.add(strutA);

        for (const lx of [-1.75, 1.75]) {
          const post = new THREE.Mesh(legGeo, legMat);
          post.scale.set(0.85, 0.52, 0.85);
          post.position.set(lx, 2.35, -0.14);
          stand.add(post);
        }
      } else {
        for (const lx of [-1.95, 1.95]) {
          const leg = new THREE.Mesh(legGeo, legMat);
          if (kind === 'mountain') {
            leg.scale.y = 1.85;
            leg.position.set(lx, -1.55, -0.12);
          } else {
            leg.position.set(lx, 0.25, -0.12);
          }
          leg.castShadow = true;
          stand.add(leg);

          if (kind !== 'mountain') {
            const foot = new THREE.Mesh(footGeo, darkMetalMat);
            foot.position.set(lx, 0.12, -0.12);
            stand.add(foot);
          }
        }
      }

      // Bright pop-art outer frame
      const frame = new THREE.Mesh(frameBoxGeo, frameMats[idx]);
      frame.position.set(0, boardCenterY, 0);
      frame.castShadow = true;
      stand.add(frame);

      // Front poster artwork face (facing oncoming cyclists along local +Z)
      const frontFace = new THREE.Mesh(posterFaceGeo, posterMats[idx]);
      frontFace.position.set(0, boardCenterY, 0.155);
      stand.add(frontFace);

      // Back cross-braces + reverse poster face so it looks finished from every angle
      const backBrace = new THREE.Mesh(backBraceGeo, darkMetalMat);
      backBrace.position.set(0, boardCenterY, -0.18);
      stand.add(backBrace);

      // Top marquee spotlight pods (emissive only, zero extra scene lights!)
      for (const lx of [-1.9, 0, 1.9]) {
        const arm = new THREE.Mesh(lampArmGeo, darkMetalMat);
        arm.position.set(lx, boardCenterY + frameH * 0.5 + 0.08, 0.32);
        stand.add(arm);

        const lamp = new THREE.Mesh(lampHeadGeo, bulbMat);
        lamp.position.set(lx, boardCenterY + frameH * 0.5 + 0.02, 0.64);
        lamp.rotation.x = 0.35;
        stand.add(lamp);
      }

      // Wild 3D comic topper perched playfully on the top corner of the billboard!
      const topperMesh = new THREE.Mesh(
        topperGeos[poster.topper],
        poster.topper === 'flag' ? flagFinMat : accentMats[idx],
      );
      const topperSide = side < 0 ? 1 : -1;
      topperMesh.position.set(topperSide * (frameW * 0.34), boardCenterY + frameH * 0.5 + 0.62, 0.08);
      topperMesh.rotation.z = topperSide * -0.18;
      stand.add(topperMesh);

      this.group.add(stand);
    }
  }

  private buildRamps(rampTemplate: THREE.Object3D): void {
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
        height: 1.15,
      });
    }
  }

  private buildHazards(): void {
    if (this.level.hazards.length === 0) return;

    const isNight = Boolean(this.level.isNightBiome);

    const coneGeo = this.trackGeo(new THREE.ConeGeometry(0.28, 0.78, 7));
    const coneBaseGeo = this.trackGeo(new THREE.BoxGeometry(0.58, 0.08, 0.58));
    const coneBandGeo = this.trackGeo(new THREE.CylinderGeometry(0.14, 0.21, 0.18, 7));

    const coneOrangeMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xff6219,
        emissive: isNight ? 0xff4500 : 0x220800,
        emissiveIntensity: isNight ? 0.45 : 0.15,
        roughness: 0.45,
        flatShading: true,
      }),
    );
    const whiteStripeMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xdbeafe,
        emissiveIntensity: 0.25,
        roughness: 0.35,
      }),
    );
    const darkBaseMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x262b38, roughness: 0.85, flatShading: true }),
    );

    const mudGeo = this.trackGeo(new THREE.CylinderGeometry(1.55, 1.65, 0.06, 10));
    const mudMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x5c3c22,
        roughness: 0.22,
        metalness: 0.12,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        flatShading: true,
      }),
    );

    // Solid impassable roadblock barrier (taller & unmistakable!)
    const barrierBoardGeo = this.trackGeo(new THREE.BoxGeometry(3.0, 0.72, 0.32));
    const barrierBaseGeo = this.trackGeo(new THREE.BoxGeometry(3.1, 0.34, 0.56));
    const barrierLegGeo = this.trackGeo(new THREE.BoxGeometry(0.22, 1.15, 0.42));
    const barrierLightGeo = this.trackGeo(new THREE.SphereGeometry(0.14, 8, 6));
    const barrierStripeTex = this.trackTex(this.createHazardStripeTexture());
    const barrierMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: barrierStripeTex,
        emissive: 0x441018,
        emissiveIntensity: 0.32,
        roughness: 0.5,
      }),
    );
    const amberBeaconMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffbe0b,
        emissive: 0xff9f1c,
        emissiveIntensity: 1.4,
        roughness: 0.2,
      }),
    );

    const moverBodyGeo = this.trackGeo(new THREE.CylinderGeometry(0.55, 0.62, 0.85, 8));
    const moverCapGeo = this.trackGeo(new THREE.SphereGeometry(0.22, 8, 6));
    const moverMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffc400,
        emissive: 0xff7b00,
        emissiveIntensity: 0.35,
        roughness: 0.35,
        flatShading: true,
      }),
    );
    const beaconMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xff2d55,
        emissive: 0xff2d55,
        emissiveIntensity: 0.95,
        roughness: 0.25,
      }),
    );

    for (const def of this.level.hazards) {
      const s = def.t * this.finishS;
      const smp = this.sampleAtS(s);
      const yaw = Math.atan2(-smp.tangent.x, -smp.tangent.z);
      const root = new THREE.Group();
      root.position.copy(smp.position).addScaledVector(smp.right, def.offset);
      root.rotation.y = yaw;

      if (def.type === 'cone') {
        for (const dx of [-0.46, 0.46]) {
          const cGroup = new THREE.Group();
          cGroup.position.set(dx, 0, 0);
          const base = new THREE.Mesh(coneBaseGeo, darkBaseMat);
          base.position.y = 0.04;
          const body = new THREE.Mesh(coneGeo, coneOrangeMat);
          body.position.y = 0.42;
          body.castShadow = true;
          const band = new THREE.Mesh(coneBandGeo, whiteStripeMat);
          band.position.y = 0.46;
          cGroup.add(base, body, band);
          root.add(cGroup);
        }
      } else if (def.type === 'mud') {
        const patch = new THREE.Mesh(mudGeo, mudMat);
        patch.scale.set(1.0, 1.0, 1.65);
        patch.position.y = 0.04;
        patch.receiveShadow = true;
        root.add(patch);
      } else if (def.type === 'barrier') {
        const baseBlock = new THREE.Mesh(barrierBaseGeo, darkBaseMat);
        baseBlock.position.y = 0.17;
        baseBlock.castShadow = true;
        const board = new THREE.Mesh(barrierBoardGeo, barrierMat);
        board.position.y = 0.88;
        board.castShadow = true;
        const legL = new THREE.Mesh(barrierLegGeo, darkBaseMat);
        legL.position.set(-1.26, 0.58, 0);
        legL.castShadow = true;
        const legR = new THREE.Mesh(barrierLegGeo, darkBaseMat);
        legR.position.set(1.26, 0.58, 0);
        legR.castShadow = true;
        const lampL = new THREE.Mesh(barrierLightGeo, amberBeaconMat);
        lampL.position.set(-1.26, 1.32, 0);
        const lampR = new THREE.Mesh(barrierLightGeo, amberBeaconMat);
        lampR.position.set(1.26, 1.32, 0);
        root.add(baseBlock, board, legL, legR, lampL, lampR);
      } else {
        const drum = new THREE.Mesh(moverBodyGeo, moverMat);
        drum.position.y = 0.45;
        drum.castShadow = true;
        const band = new THREE.Mesh(coneBandGeo, darkBaseMat);
        band.scale.set(2.9, 1.2, 2.9);
        band.position.y = 0.45;
        const beacon = new THREE.Mesh(moverCapGeo, beaconMat);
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
        sample: smp,
      });
    }
  }

  private buildTrafficCars(carTemplate: THREE.Object3D, truckTemplate: THREE.Object3D): void {
    const count = this.level.trafficCount;
    if (count <= 0) return;

    this.carBeamMat = this.trackMat(createLightBeamMaterial(0xfff5cc, 0.26));
    this.carPoolMat = this.trackMat(createRoadLightPoolMaterial(0xfff2ba, 0.30));

    // Volumetric headlight beam cone (apex at origin, opens along -Z = vehicle forward!)
    const beamLen = 9.5;
    const beamGeo = this.trackGeo(new THREE.ConeGeometry(1.55, beamLen, 12, 1, true));
    beamGeo.translate(0, -beamLen * 0.5, 0);
    beamGeo.rotateX(-Math.PI / 2);

    const poolGeo = this.trackGeo(new THREE.PlaneGeometry(4.4, 9.5));
    poolGeo.rotateX(-Math.PI / 2);

    const laneSpan = Math.max(2.6, this.roadHalfWidth - 2.1);
    const lanes = [-laneSpan * 0.72, 0, laneSpan * 0.72];
    const bodyMatCache = new Map<number, THREE.MeshStandardMaterial>();
    const truckCabMatCache = new Map<number, THREE.MeshStandardMaterial>();
    const truckStripeMatCache = new Map<number, THREE.MeshStandardMaterial>();

    const usableSpan = Math.max(200, this.finishS - 95);
    for (let i = 0; i < count; i++) {
      const s = 68 + ((i + 0.5) / count) * usableSpan;
      const laneIdx = i % lanes.length;
      const laneOffset = lanes[laneIdx];
      // Left lane (laneIdx === 0) has thrilling oncoming vehicles; middle & right lanes travel forward
      const direction: 1 | -1 = laneIdx === 0 ? -1 : 1;
      const isTruck = i % 3 === 1;
      const trafficScale = 1 + Math.min(1, (this.level.id - 1) / 499) * 0.38;
      const baseSpeed = isTruck
        ? (direction === 1 ? 8.6 + (i % 3) * 1.1 : 9.8 + (i % 3) * 1.2)
        : (direction === 1 ? 10.0 + (i % 4) * 1.4 : 11.5 + (i % 3) * 1.8);
      const speed = baseSpeed * trafficScale;

      const root = new THREE.Group();
      const vehicleMesh = (isTruck ? truckTemplate : carTemplate).clone(true);

      if (isTruck) {
        const cabHex = TRUCK_CAB_COLORS[(i + this.level.id) % TRUCK_CAB_COLORS.length];
        const stripeHex = TRUCK_STRIPE_COLORS[(i + this.level.id) % TRUCK_STRIPE_COLORS.length];
        vehicleMesh.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            child.castShadow = i < 8;
            child.receiveShadow = false;
            if (child.material instanceof THREE.MeshStandardMaterial) {
              if (child.material.name === 'TruckCabMat') {
                let m = truckCabMatCache.get(cabHex);
                if (!m) {
                  m = this.trackMat(child.material.clone());
                  m.color.setHex(cabHex);
                  truckCabMatCache.set(cabHex, m);
                }
                child.material = m;
              } else if (child.material.name === 'TruckStripeMat') {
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
          if (child instanceof THREE.Mesh) {
            child.castShadow = i < 8;
            child.receiveShadow = false;
            if (child.material instanceof THREE.MeshStandardMaterial && child.material.name === 'CarBodyMat') {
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

      // Attach dual volumetric headlight cones + forward road light pool on the front (-Z) of the vehicle
      const hxSpan = isTruck ? 0.78 : 0.66;
      const headY = isTruck ? 0.90 : 0.72;
      const headZ = isTruck ? -3.22 : -2.10;
      for (const hx of [-hxSpan, hxSpan]) {
        const cone = new THREE.Mesh(beamGeo, this.carBeamMat);
        cone.position.set(hx, headY, headZ);
        cone.rotation.x = -0.07; // Slight downward aim onto road
        if (isTruck) cone.scale.set(1.12, 1.12, 1.12);
        root.add(cone);
      }
      const pool = new THREE.Mesh(poolGeo, this.carPoolMat);
      pool.position.set(0, 0.08, isTruck ? -7.8 : -6.4);
      if (isTruck) pool.scale.set(1.15, 1, 1.1);
      root.add(pool);

      this.group.add(root);

      const inst: TrafficCarInstance = {
        vehicleType: isTruck ? 'truck' : 'car',
        s,
        laneOffset,
        speed,
        direction,
        halfWidth: isTruck ? 1.18 : 1.02,
        halfLength: isTruck ? 3.30 : 2.15,
        clearHeight: isTruck ? 3.15 : 1.55,
        frontZ: isTruck ? 3.30 : 2.20,
        mesh: root,
        hitCooldown: 0,
      };
      this.syncCarTransform(inst);
      this.cars.push(inst);
    }
  }

  private syncCarTransform(car: TrafficCarInstance): void {
    const smp = this.sampleAtS(car.s, this.tmpSample);
    car.mesh.position.copy(smp.position).addScaledVector(smp.right, car.laneOffset);
    const yaw = Math.atan2(-smp.tangent.x, -smp.tangent.z) + (car.direction === -1 ? Math.PI : 0);
    const pitch = Math.asin(Math.max(-0.45, Math.min(0.45, smp.tangent.y))) * car.direction;
    car.mesh.rotation.set(pitch, yaw, 0, 'YXZ');
  }

  public updateTraffic(dt: number): void {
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

  private createHazardStripeTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 256, 64);
    ctx.fillStyle = '#ff2a4b';
    for (let x = -64; x < 320; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 64);
      ctx.lineTo(x + 24, 64);
      ctx.lineTo(x + 56, 0);
      ctx.lineTo(x + 32, 0);
      ctx.closePath();
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private buildCashBundles(cashTemplate: THREE.Object3D): void {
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
        baseY: pos.y,
      });
    }
  }

  public updateVisuals(time: number, dt = 0): void {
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
      if (h.def.type === 'mover') {
        const range = h.def.sweepRange ?? 2.2;
        const speed = h.def.sweepSpeed ?? 1.8;
        const phase = h.def.phase ?? 0;
        h.currentOffset = h.baseOffset + Math.sin(time * speed + phase) * range;
        h.mesh.position.copy(h.sample.position).addScaledVector(h.sample.right, h.currentOffset);
        h.mesh.rotation.y = time * 2.2;
      }
    }
  }

  public dispose(): void {
    for (const g of this.ownedGeometries) g.dispose();
    for (const m of this.ownedMaterials) m.dispose();
    for (const t of this.ownedTextures) t.dispose();
  }
}
