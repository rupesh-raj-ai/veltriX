import * as THREE from 'three';
import type { BikeStyle, CrashPhase, HazardType, RacerRole, RivalProfile } from './types';
import type { RaceTrack, TrackSample } from './track';
import { createLightBeamMaterial, createRoadLightPoolMaterial } from './lightBeam';

export interface RacerColors {
  frameColor: string;
  accentColor: string;
  shirtColor: string;
  shortsColor: string;
  helmetColor: string;
  hairColor: string;
  skinColor: string;
}

export interface PlayerInputState {
  accelerate: boolean;
  brake: boolean;
  steer: number; // -1 left .. +1 right
  hopPressed: boolean;
}

const TRICK_NAMES = ['360 SPIN!', 'TAILWHIP!', 'BARSPIN!', 'SUPERMAN!'];

const CRASH_FALL_DUR = 0.45;
const CRASH_DOWN_DUR = 0.50;
const CRASH_STAND_DUR = 0.58;
const CRASH_REMOUNT_DUR = 0.52;

function smoothstep(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

function easeOutQuad(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - (1 - c) * (1 - c);
}

function createContactShadowMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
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
    `,
  });
}

const sharedShadowGeo = new THREE.PlaneGeometry(1.1, 2.0);
sharedShadowGeo.rotateX(-Math.PI / 2);

// Shared volumetric bicycle torchlight cone (apex at origin, opens along -Z forward)
const BIKE_BEAM_LEN = 7.2;
const sharedTorchBeamGeo = new THREE.ConeGeometry(1.22, BIKE_BEAM_LEN, 12, 1, true);
sharedTorchBeamGeo.translate(0, -BIKE_BEAM_LEN * 0.5, 0);
sharedTorchBeamGeo.rotateX(-Math.PI / 2);

const sharedTorchPoolGeo = new THREE.PlaneGeometry(2.6, 6.8);
sharedTorchPoolGeo.rotateX(-Math.PI / 2);

export class Racer {
  public readonly name: string;
  public readonly isPlayer: boolean;
  public readonly role: RacerRole;
  public readonly profile: RivalProfile | null;

  public readonly root: THREE.Group;
  private readonly bikeTiltGroup: THREE.Group;
  private readonly trickGroup: THREE.Group;
  private readonly riderCrashGroup: THREE.Group;
  private readonly model: THREE.Object3D;
  private readonly shadowMesh: THREE.Mesh;
  private readonly shadowMat: THREE.ShaderMaterial;
  private readonly torchBeamMat: THREE.ShaderMaterial;
  private readonly torchPoolMat: THREE.ShaderMaterial;
  private readonly torchPoolMesh: THREE.Mesh;

  // Articulated rig nodes
  private frontWheel: THREE.Object3D | null = null;
  private rearWheel: THREE.Object3D | null = null;
  private handlebars: THREE.Object3D | null = null;
  private crank: THREE.Object3D | null = null;
  private riderBody: THREE.Object3D | null = null;
  private riderOriginalParent: THREE.Object3D | null = null;
  private readonly riderRestPos = new THREE.Vector3();
  private readonly riderRestRot = new THREE.Euler();
  private torsoRestRotX = 0;
  private leftThigh: THREE.Object3D | null = null;
  private leftCalf: THREE.Object3D | null = null;
  private rightThigh: THREE.Object3D | null = null;
  private rightCalf: THREE.Object3D | null = null;
  private ponytail: THREE.Object3D | null = null;
  private torso: THREE.Object3D | null = null;
  private highlightMats: THREE.MeshStandardMaterial[] = [];

  // Physics state along spline
  public s = 8;
  public lateral = 0;
  public speed = 0;
  public lateralVel = 0;
  public airHeight = 0;
  public vy = 0;
  public airborne = false;
  public steerAngle = 0;
  public leanAngle = 0;
  /** Bicycle yaw angle relative to track tangent in XZ (+right, -left). Preserves world heading on curves for players. */
  public headingOffset = 0;
  public boostTimer = 0;
  public hitCooldown = 0;
  public edgeHitCooldown = 0;
  public barrierStopTimer = 0;
  public mudSfxCooldown = 0;
  public bumpCooldown = 0;
  public finished = false;
  public finishTime = 0;

  // Cyclist collision fall & recovery state
  public crashPhase: CrashPhase = 'none';
  public crashTimer = 0;
  public crashSide: -1 | 1 = 1;
  public recoveryInvuln = 0;
  private bikeCrashRoll = 0;
  private bikeCrashX = 0;
  private bikeCrashY = 0;

  // Animation & tricks
  private wheelRot = 0;
  private pedalPhase = 0;
  private trickTimer = 0;
  private trickDuration = 0.55;
  private trickType = 0;
  private tricksDoneInJump = 0;
  private wasOnRamp = false;
  private lastRampLaunch = 0;
  private aiLaneTarget = 0;
  private aiLaneTimer = 1.5;
  private aiNoisePhase = 0;
  private readonly tmpSample: TrackSample = {
    position: new THREE.Vector3(),
    tangent: new THREE.Vector3(),
    right: new THREE.Vector3(),
    up: new THREE.Vector3(),
  };

  constructor(
    name: string,
    isPlayer: boolean,
    template: THREE.Object3D,
    colors: RacerColors,
    profile: RivalProfile | null = null,
    role: RacerRole = isPlayer ? 'p1' : 'bot',
    castShadows = true,
  ) {
    this.name = name;
    this.isPlayer = isPlayer;
    this.role = role;
    this.profile = profile;
    this.aiNoisePhase = Math.random() * Math.PI * 2;

    this.root = new THREE.Group();
    this.bikeTiltGroup = new THREE.Group();
    this.trickGroup = new THREE.Group();
    this.riderCrashGroup = new THREE.Group();
    this.root.add(this.bikeTiltGroup);
    this.root.add(this.riderCrashGroup);
    this.bikeTiltGroup.add(this.trickGroup);

    this.model = template.clone(true);
    this.applyColors(colors, castShadows);
    this.trickGroup.add(this.model);

    // Cache articulated rig pivots
    this.frontWheel = this.model.getObjectByName('FrontWheel') ?? null;
    this.rearWheel = this.model.getObjectByName('RearWheel') ?? null;
    this.handlebars = this.model.getObjectByName('Handlebars') ?? null;
    this.crank = this.model.getObjectByName('Crank') ?? null;
    this.riderBody = this.model.getObjectByName('RiderBody') ?? null;
    this.leftThigh = this.model.getObjectByName('LeftThigh') ?? null;
    this.leftCalf = this.model.getObjectByName('LeftCalf') ?? null;
    this.rightThigh = this.model.getObjectByName('RightThigh') ?? null;
    this.rightCalf = this.model.getObjectByName('RightCalf') ?? null;
    this.ponytail = this.model.getObjectByName('Ponytail') ?? null;
    this.torso = this.model.getObjectByName('Torso') ?? null;

    if (this.riderBody) {
      this.riderOriginalParent = this.riderBody.parent;
      this.riderRestPos.copy(this.riderBody.position);
      this.riderRestRot.copy(this.riderBody.rotation);
    }
    if (this.torso) {
      this.torsoRestRotX = this.torso.rotation.x;
    }

    // Front bicycle torchlight volumetric beam cone + road illumination pool
    this.torchBeamMat = createLightBeamMaterial(0xfff5c8, isPlayer ? 0.30 : 0.22);
    const beamMesh = new THREE.Mesh(sharedTorchBeamGeo, this.torchBeamMat);
    const torchAnchor = this.model.getObjectByName('BikeTorch') ?? this.handlebars ?? this.trickGroup;
    if (torchAnchor === this.model.getObjectByName('BikeTorch')) {
      beamMesh.position.set(0, 0.0, -0.10);
      beamMesh.rotation.x = -0.11;
    } else if (torchAnchor === this.handlebars) {
      beamMesh.position.set(0, 0.13, -0.19);
      beamMesh.rotation.x = -0.11;
    } else {
      beamMesh.position.set(0, 1.03, -0.56);
      beamMesh.rotation.x = -0.11;
    }
    torchAnchor.add(beamMesh);

    this.torchPoolMat = createRoadLightPoolMaterial(0xfff0b5, isPlayer ? 0.32 : 0.22);
    this.torchPoolMesh = new THREE.Mesh(sharedTorchPoolGeo, this.torchPoolMat);
    this.torchPoolMesh.position.set(0, 0.07, -4.4);
    this.root.add(this.torchPoolMesh);

    // Grounded contact shadow decal
    this.shadowMat = createContactShadowMaterial();
    this.shadowMesh = new THREE.Mesh(sharedShadowGeo, this.shadowMat);
    this.shadowMesh.position.y = 0.04;
    this.root.add(this.shadowMesh);
  }

  public setTorchIntensity(factor: number): void {
    const f = Math.max(0.25, Math.min(1.8, factor));
    const baseBeam = this.isPlayer ? 0.26 : 0.19;
    const basePool = this.isPlayer ? 0.30 : 0.20;
    this.torchBeamMat.uniforms.uIntensity.value = baseBeam * f;
    this.torchPoolMat.uniforms.uIntensity.value = basePool * f;
  }

  public applyBikeStyle(style: BikeStyle): void {
    this.model.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
        if (obj.material.name === 'BikeFrameMat') {
          obj.material.color.set(style.frameColor);
        } else if (obj.material.name === 'BikeAccentMat') {
          obj.material.color.set(style.accentColor);
        }
      }
    });
  }

  private applyColors(colors: RacerColors, castShadows: boolean): void {
    const colorMap: Record<string, string> = {
      BikeFrameMat: colors.frameColor,
      BikeAccentMat: colors.accentColor,
      ShirtMat: colors.shirtColor,
      ShortsMat: colors.shortsColor,
      HelmetMat: colors.helmetColor,
      HairMat: colors.hairColor,
      SkinMat: colors.skinColor,
    };

    const clonedMats = new Map<string, THREE.MeshStandardMaterial>();
    this.highlightMats = [];
    this.model.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = castShadows;
        obj.receiveShadow = false;
        if (obj.material instanceof THREE.MeshStandardMaterial) {
          const name = obj.material.name;
          if (colorMap[name]) {
            let mat = clonedMats.get(name);
            if (!mat) {
              mat = obj.material.clone();
              mat.color.set(colorMap[name]);
              clonedMats.set(name, mat);
              if (name === 'ShirtMat' || name === 'BikeFrameMat' || name === 'HelmetMat') {
                this.highlightMats.push(mat);
              }
            }
            obj.material = mat;
          }
        }
      }
    });
  }

  private restoreRiderToBike(): void {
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

  public triggerCrash(side: -1 | 1): void {
    if (this.crashPhase !== 'none' || this.recoveryInvuln > 0) return;
    this.crashPhase = 'falling';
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

    // Detach RiderBody into upright track-aligned crash group so rider tumbles independently of tipped bike
    if (this.riderBody && this.riderBody.parent !== this.riderCrashGroup) {
      this.riderCrashGroup.add(this.riderBody);
      this.riderBody.position.set(0, 0, 0);
      this.riderBody.rotation.set(0, 0, 0);
      this.riderCrashGroup.position.copy(this.riderRestPos);
      this.riderCrashGroup.rotation.copy(this.riderRestRot);
    }
  }

  private getTrackBoundaryLimit(track: RaceTrack): number {
    // Fence posts & side ropes sit at roadHalfWidth + 0.55; keep bicycle body cleanly inside road edges
    return Math.max(1.0, track.roadHalfWidth - 0.55);
  }

  private clampToTrackBoundary(track: RaceTrack, bounce = 0.32): void {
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

  private updateCrashSequence(
    dt: number,
    track: RaceTrack,
    onRemount?: () => void,
  ): void {
    this.crashTimer += dt;

    // Bike & rider skid to a halt while falling
    if (this.crashPhase === 'falling') {
      this.speed = Math.max(0, this.speed * Math.max(0, 1 - 4.8 * dt));
      this.s = Math.min(track.totalLength - 4, this.s + this.speed * dt);
      this.lateralVel *= Math.max(0, 1 - 5.5 * dt);
      this.lateral += this.lateralVel * dt;
      this.clampToTrackBoundary(track, 0.25);

      const t = Math.min(1, this.crashTimer / CRASH_FALL_DUR);
      const e = easeOutQuad(t);
      const s = this.crashSide;

      // Bike tips onto its side away from rider
      this.bikeCrashRoll = -s * 1.38 * e;
      this.bikeCrashX = -s * 0.35 * e;
      this.bikeCrashY = 0.24 * e;

      // Rider tumbles sideways off the saddle onto the road
      const hopArc = Math.sin(t * Math.PI) * 0.42;
      this.riderCrashGroup.position.set(
        this.riderRestPos.x + s * 1.05 * e,
        this.riderRestPos.y * (1 - e) + 0.24 * e + hopArc,
        this.riderRestPos.z + 0.15 * e,
      );
      this.riderCrashGroup.rotation.set(0.45 * e, s * 0.35 * e, -s * 1.48 * e);

      if (this.leftThigh && this.rightThigh && this.leftCalf && this.rightCalf) {
        this.leftThigh.rotation.x = 0.4 + 0.5 * e;
        this.rightThigh.rotation.x = -0.35 * e;
        this.leftCalf.rotation.x = -0.7 * e;
        this.rightCalf.rotation.x = -0.3 * e;
      }

      if (this.crashTimer >= CRASH_FALL_DUR) {
        this.crashPhase = 'down';
        this.crashTimer = 0;
        this.speed = 0;
        this.lateralVel = 0;
      }
    } else if (this.crashPhase === 'down') {
      const t = Math.min(1, this.crashTimer / CRASH_DOWN_DUR);
      const s = this.crashSide;
      this.bikeCrashRoll = -s * 1.38;
      this.bikeCrashX = -s * 0.35;
      this.bikeCrashY = 0.24;

      // Rider lies on road, stirring slightly before pushing up
      const stir = Math.sin(t * Math.PI * 2) * 0.08;
      this.riderCrashGroup.position.set(this.riderRestPos.x + s * 1.05, 0.24 + Math.abs(stir) * 0.3, this.riderRestPos.z + 0.15);
      this.riderCrashGroup.rotation.set(0.45 + stir, s * 0.35, -s * 1.48 + stir * 0.8);

      if (this.crashTimer >= CRASH_DOWN_DUR) {
        this.crashPhase = 'standing';
        this.crashTimer = 0;
      }
    } else if (this.crashPhase === 'standing') {
      const t = smoothstep(this.crashTimer / CRASH_STAND_DUR);
      const s = this.crashSide;

      // Rider pushes up off the asphalt and stands upright beside the bike
      this.riderCrashGroup.position.set(
        this.riderRestPos.x + s * (1.05 - 0.32 * t),
        0.24 + (0.94 - 0.24) * t,
        this.riderRestPos.z + 0.15 * (1 - t),
      );
      this.riderCrashGroup.rotation.set(
        0.45 * (1 - t),
        s * 0.35 * (1 - t),
        -s * 1.48 * (1 - t),
      );

      // Torso & legs straighten to a clear standing posture
      if (this.torso) {
        this.torso.rotation.x = this.torsoRestRotX * (1 - t) + 0.05 * t;
      }
      if (this.leftThigh && this.rightThigh && this.leftCalf && this.rightCalf) {
        this.leftThigh.rotation.x = (0.9) * (1 - t);
        this.rightThigh.rotation.x = (-0.35) * (1 - t);
        this.leftCalf.rotation.x = (-0.7) * (1 - t);
        this.rightCalf.rotation.x = (-0.3) * (1 - t);
      }

      // Second half of standing: rider lifts the bike partway back up
      const lift = smoothstep(Math.max(0, (t - 0.35) / 0.65));
      this.bikeCrashRoll = -s * (1.38 - 0.78 * lift);
      this.bikeCrashX = -s * (0.35 - 0.20 * lift);
      this.bikeCrashY = 0.24 * (1 - lift * 0.6);

      if (this.crashTimer >= CRASH_STAND_DUR) {
        this.crashPhase = 'remounting';
        this.crashTimer = 0;
      }
    } else if (this.crashPhase === 'remounting') {
      const t = smoothstep(this.crashTimer / CRASH_REMOUNT_DUR);
      const s = this.crashSide;

      // Bike rights itself completely
      this.bikeCrashRoll = -s * 0.60 * (1 - t);
      this.bikeCrashX = -s * 0.15 * (1 - t);
      this.bikeCrashY = 0.096 * (1 - t);

      // Rider steps/swings leg over saddle and seats back down
      const mountArc = Math.sin(t * Math.PI) * 0.24;
      this.riderCrashGroup.position.set(
        this.riderRestPos.x + s * 0.73 * (1 - t),
        0.94 + (this.riderRestPos.y - 0.94) * t + mountArc,
        this.riderRestPos.z,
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
        this.crashPhase = 'none';
        this.crashTimer = 0;
        this.recoveryInvuln = 1.9;
        this.speed = Math.max(this.speed, 7.5); // Kick-off pedal boost on remount
        this.restoreRiderToBike();
        onRemount?.();
      }
    }
  }

  private updateInvulnVisual(dt: number): void {
    if (this.recoveryInvuln > 0) {
      this.recoveryInvuln = Math.max(0, this.recoveryInvuln - dt);
      const pulse = this.recoveryInvuln > 0 ? (Math.sin(this.recoveryInvuln * 22) * 0.5 + 0.5) * 0.45 : 0;
      for (const mat of this.highlightMats) {
        mat.emissive.setHex(0xffe066);
        mat.emissiveIntensity = pulse;
      }
    } else if (this.highlightMats.length > 0 && this.highlightMats[0].emissiveIntensity > 0) {
      for (const mat of this.highlightMats) {
        mat.emissiveIntensity = 0;
      }
    }
  }

  public resetForRace(startS: number, startLateral: number, track: RaceTrack): void {
    this.restoreRiderToBike();
    this.crashPhase = 'none';
    this.crashTimer = 0;
    this.recoveryInvuln = 0;
    this.bumpCooldown = 0;
    this.updateInvulnVisual(0);

    this.s = startS;
    const bound = this.getTrackBoundaryLimit(track);
    this.lateral = Math.max(-bound, Math.min(bound, startLateral));
    const maxLat = Math.max(1.0, bound - 0.55);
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

  public updatePlayer(
    dt: number,
    input: PlayerInputState,
    track: RaceTrack,
    raceActive: boolean,
    onRampLaunch: () => void,
    onTrick: (trickName: string, points: number) => void,
    onLand: (boosted: boolean) => void,
    onHazardHit?: (type: HazardType) => void,
    onRemount?: () => void,
    onEdgeHit?: () => void,
  ): void {
    const boundLimit = this.getTrackBoundaryLimit(track);
    const nearEdge = Math.abs(this.lateral) > boundLimit - 0.35;

    if (this.hitCooldown > 0) this.hitCooldown = Math.max(0, this.hitCooldown - dt);
    if (this.edgeHitCooldown > 0) this.edgeHitCooldown = Math.max(0, this.edgeHitCooldown - dt);
    if (this.barrierStopTimer > 0) this.barrierStopTimer = Math.max(0, this.barrierStopTimer - dt);
    if (this.mudSfxCooldown > 0) this.mudSfxCooldown = Math.max(0, this.mudSfxCooldown - dt);
    if (this.bumpCooldown > 0) this.bumpCooldown = Math.max(0, this.bumpCooldown - dt);
    this.updateInvulnVisual(dt);

    if (this.crashPhase !== 'none') {
      this.updateCrashSequence(dt, track, onRemount);
      this.syncTransform(track, dt);
      return;
    }

    // Smooth handlebar steer angle first so quick taps feel crisp and held turns ramp smoothly
    const targetSteer = raceActive ? input.steer * 0.42 : 0;
    this.steerAngle += (targetSteer - this.steerAngle) * Math.min(1, dt * 11);

    if (raceActive) {
      const topSpeed = (this.boostTimer > 0 ? 31.5 : 25.0) * (nearEdge ? 0.94 : 1.0);
      if (this.boostTimer > 0) this.boostTimer = Math.max(0, this.boostTimer - dt);

      if (this.barrierStopTimer > 0) {
        // Brief impact stop reaction at the barrier while allowing steering out of its path
        this.speed = 0;
      } else if (input.brake) {
        this.speed = Math.max(0, this.speed - 22.0 * dt);
      } else if (input.accelerate) {
        const accel = this.speed < 10 ? 15.8 : 9.8;
        this.speed = Math.min(topSpeed, this.speed + accel * dt);
      } else {
        this.speed = Math.max(0, this.speed - 4.2 * dt);
      }

      // World-heading steering: only active steering turns the bicycle's world heading.
      // When input.steer == 0, the bicycle holds its world heading and naturally drifts
      // toward the outside edge/barrier as the road curves beneath it.
      const steerNorm = this.steerAngle / 0.42;
      const maxTurnRate = this.airborne ? 0.55 : 2.45;
      const turnSpeedScale = 0.35 + 0.65 * Math.min(1, this.speed / 10);
      this.headingOffset += steerNorm * maxTurnRate * turnSpeedScale * dt;
      this.headingOffset = Math.max(-1.08, Math.min(1.08, this.headingOffset));

      // Project world-heading velocity onto track forward (s) and lateral axes
      const forwardSpeed = Math.max(0, this.speed * Math.cos(this.headingOffset));
      const prevS = this.s;
      const nextS = Math.min(track.totalLength - 4, prevS + forwardSpeed * dt);

      // Solid barrier collision check BEFORE advancing `s`: cyclist stops dead behind barrier & restarts from exact spot
      const barrierBlock = track.getSolidBarrierBlock(prevS, nextS, this.lateral, this.airHeight);
      if (barrierBlock) {
        this.s = Math.min(prevS, barrierBlock.stopS);
        this.speed = 0;
        this.boostTimer = 0;
        if (this.hitCooldown <= 0) {
          this.hitCooldown = 0.65;
          this.barrierStopTimer = 0.32;
          onHazardHit?.('barrier');
        }
      } else {
        this.s = nextS;
      }

      // Subtract road curvature traversed so world heading stays constant when not steering
      if (this.s > prevS + 1e-5) {
        const dTrackAngle = track.getHorizontalTurnAngle(prevS, this.s);
        this.headingOffset = Math.max(-1.08, Math.min(1.08, this.headingOffset - dTrackAngle));
      }

      // Lateral velocity from world heading + residual knockback/bounce impulse + low-speed maneuver around barriers
      const headingLatVel = this.speed * Math.sin(this.headingOffset);
      const lowSpeedSteer =
        this.speed < 4.5 ? input.steer * 5.2 * (1 - this.speed / 4.5) : 0;
      this.lateralVel *= Math.max(0, 1 - dt * 7.5);

      const prevLat = this.lateral;
      this.lateral += (headingLatVel + lowSpeedSteer + this.lateralVel) * dt;
      this.lateral = track.resolveBarrierSideClamp(this.s, prevLat, this.lateral, this.airHeight);

      // Track side rope / barrier collision: keep bicycle cleanly on-track with solid bounce & speed scrub
      if (this.lateral < -boundLimit || this.lateral > boundLimit) {
        const hitSide: -1 | 1 = this.lateral < -boundLimit ? -1 : 1;
        this.lateral = hitSide * boundLimit;
        const outwardSpeed = hitSide * (headingLatVel + this.lateralVel);
        if (outwardSpeed > 1.8) {
          // Noticeable impact into the outer side rope/barrier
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
          // Grinding/scraping along the side rope
          this.speed = Math.max(0, this.speed * Math.max(0, 1 - 1.3 * dt));
          if (hitSide * this.lateralVel > 0) {
            this.lateralVel = -this.lateralVel * 0.25;
          }
          if (hitSide * this.headingOffset > 0) {
            this.headingOffset *= Math.max(0, 1 - 8.0 * dt);
          }
        }
      }

      // Non-barrier hazard collision & mud drag
      const hazard = track.getHazardAt(this.s, this.lateral, this.airHeight);
      if (hazard) {
        if (hazard.def.type === 'mud') {
          this.speed = Math.max(7.5, this.speed * Math.max(0.68, 1 - 1.85 * dt));
          if (this.mudSfxCooldown <= 0) {
            this.mudSfxCooldown = 0.65;
            onHazardHit?.('mud');
          }
        } else if (this.hitCooldown <= 0) {
          this.hitCooldown = 0.75;
          this.boostTimer = 0;
          const slowFactor = hazard.def.type === 'cone' ? 0.68 : 0.56;
          this.speed = Math.max(5.0, this.speed * slowFactor);
          const pushDir = this.lateral >= hazard.currentOffset ? 1 : -1;
          this.lateralVel = pushDir * 4.5;
          onHazardHit?.(hazard.def.type);
        }
      }

      // Hop / Trick handling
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
      this.speed = Math.max(0, this.speed - 8.0 * dt);
      this.headingOffset *= Math.max(0, 1 - dt * 4.0);
      this.s = Math.min(track.totalLength - 4, this.s + this.speed * dt);
      this.lateralVel *= Math.max(0, 1 - dt * 8);
      this.lateral += this.lateralVel * dt;
      this.clampToTrackBoundary(track, 0.2);
    }

    this.stepVerticalAndRamps(dt, track, onRampLaunch, onLand);

    // Smooth visual lean
    const targetLean = -(raceActive ? input.steer : 0) * 0.24 * Math.min(1, this.speed / 12);
    this.leanAngle += (targetLean - this.leanAngle) * Math.min(1, dt * 9);

    this.animateRig(dt);
    this.syncTransform(track, dt);
  }

  public updateAI(
    dt: number,
    track: RaceTrack,
    raceActive: boolean,
    referenceS: number,
    allRacers: Racer[],
  ): void {
    const prof = this.profile!;
    if (this.hitCooldown > 0) this.hitCooldown = Math.max(0, this.hitCooldown - dt);
    if (this.barrierStopTimer > 0) this.barrierStopTimer = Math.max(0, this.barrierStopTimer - dt);
    if (this.bumpCooldown > 0) this.bumpCooldown = Math.max(0, this.bumpCooldown - dt);
    this.updateInvulnVisual(dt);

    if (this.crashPhase !== 'none') {
      this.updateCrashSequence(dt, track);
      this.syncTransform(track, dt);
      return;
    }

    if (!raceActive) {
      this.speed = Math.max(0, this.speed - 8 * dt);
      this.s = Math.min(track.totalLength - 4, this.s + this.speed * dt);
      this.stepVerticalAndRamps(dt, track, () => {}, () => {});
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

    // Subtle steering around nearby riders
    let avoidSteer = 0;
    for (let i = 0; i < allRacers.length; i++) {
      const other = allRacers[i];
      if (other === this) continue;
      const ds = other.s - this.s;
      if (ds > -1.0 && ds < 5.0) {
        const dLat = this.lateral - other.lateral;
        if (Math.abs(dLat) < 1.15) {
          avoidSteer += (dLat >= 0 ? 1 : -1) * 1.1;
        }
      }
    }

    // Hazard & solid barrier avoidance
    const upcoming = track.getUpcomingHazard(this.s, 22);
    if (upcoming) {
      const dLat = this.lateral - upcoming.currentOffset;
      if (Math.abs(dLat) < upcoming.halfWidth + 1.15) {
        const safeSide = upcoming.currentOffset > 0 ? -1 : 1;
        const urgency = upcoming.def.type === 'barrier' ? 4.2 : 2.6;
        avoidSteer += safeSide * (urgency * Math.max(0.65, lvl.aiHazardDodge));
      }
    }

    // Traffic car avoidance on Overbridge & City tracks
    const upcomingCar = track.getUpcomingCar(this.s, 28);
    if (upcomingCar) {
      const dLat = this.lateral - upcomingCar.laneOffset;
      if (Math.abs(dLat) < upcomingCar.halfWidth + 1.35) {
        const safeSide = upcomingCar.laneOffset > 0 ? -1 : 1;
        avoidSteer += safeSide * 4.5;
      }
    }

    // Competitive rubber-banding + level-scaled speed & acceleration
    const gap = referenceS - this.s;
    const rubberBand = Math.max(-2.0, Math.min(2.6, gap * 0.03));
    const wave = Math.sin(this.aiNoisePhase) * prof.skillJitter;
    const targetSpeed = prof.baseSpeed * lvl.aiSpeedScale + rubberBand + wave + (this.boostTimer > 0 ? 3.5 : 0);

    if (this.boostTimer > 0) this.boostTimer = Math.max(0, this.boostTimer - dt);
    if (this.barrierStopTimer > 0) {
      this.speed = 0;
    } else {
      this.speed += (targetSpeed - this.speed) * Math.min(1, dt * lvl.aiAccelScale);
    }

    const boundLimit = this.getTrackBoundaryLimit(track);
    const laneLimit = Math.max(1.0, boundLimit - 0.45);
    const desiredLat = Math.max(-laneLimit, Math.min(laneLimit, this.aiLaneTarget + avoidSteer));
    const latDiff = desiredLat - this.lateral;
    const steerCmd = Math.max(-1, Math.min(1, latDiff * 0.78));
    const prevLat = this.lateral;
    this.lateral += (steerCmd * lvl.aiCornerSkill + this.lateralVel) * dt;
    this.lateral = track.resolveBarrierSideClamp(this.s, prevLat, this.lateral, this.airHeight);
    this.lateralVel *= Math.max(0, 1 - dt * 6.5);
    this.clampToTrackBoundary(track, 0.3);

    // Solid barrier stop for AI too (no clipping through barriers!)
    const nextS = Math.min(track.totalLength - 4, this.s + this.speed * dt);
    const barrierBlock = track.getSolidBarrierBlock(this.s, nextS, this.lateral, this.airHeight);
    if (barrierBlock) {
      this.s = Math.min(this.s, barrierBlock.stopS);
      this.speed = 0;
      const openSide = barrierBlock.barrier.currentOffset >= 0 ? -1 : 1;
      this.aiLaneTarget = Math.max(
        -laneLimit,
        Math.min(laneLimit, barrierBlock.barrier.currentOffset + openSide * (barrierBlock.barrier.halfWidth + 1.35)),
      );
      if (this.hitCooldown <= 0) {
        this.hitCooldown = 0.7;
        this.barrierStopTimer = 0.3;
      }
    } else {
      this.s = nextS;
    }

    // Non-barrier hazards
    const hitHaz = track.getHazardAt(this.s, this.lateral, this.airHeight);
    if (hitHaz) {
      if (hitHaz.def.type === 'mud') {
        this.speed = Math.max(8.0, this.speed * Math.max(0.75, 1 - 1.2 * dt));
      } else if (this.hitCooldown <= 0) {
        this.hitCooldown = 0.9;
        this.speed = Math.max(6.5, this.speed * 0.65);
      }
    }

    this.steerAngle += (steerCmd * 0.32 - this.steerAngle) * Math.min(1, dt * 8);
    this.leanAngle += (-steerCmd * 0.18 - this.leanAngle) * Math.min(1, dt * 7);

    this.stepVerticalAndRamps(dt, track, () => {}, () => {});
    this.animateRig(dt);
    this.syncTransform(track, dt);
  }

  private stepVerticalAndRamps(
    dt: number,
    track: RaceTrack,
    onRampLaunch: () => void,
    onLand: (boosted: boolean) => void,
  ): void {
    const rampInfo = track.getRampInfoAt(this.s, this.lateral);

    if (rampInfo.onRamp && !this.airborne) {
      this.airHeight = rampInfo.height;
      this.wasOnRamp = true;
      this.lastRampLaunch = rampInfo.ramp!.def.launchSpeed;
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
          this.speed = Math.min(32.0, this.speed + 4.8);
        }
        this.tricksDoneInJump = 0;
        onLand(boosted);
      }
    }
  }

  private animateRig(dt: number): void {
    const wheelDelta = (this.speed / 0.36) * dt;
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

  public syncTransform(track: RaceTrack, _dt: number): void {
    const smp = track.sampleAtS(this.s, this.tmpSample);
    this.root.position.copy(smp.position).addScaledVector(smp.right, this.lateral);

    const yaw = Math.atan2(-smp.tangent.x, -smp.tangent.z) - this.headingOffset;
    this.root.rotation.set(0, yaw, 0);

    const rampInfo = track.getRampInfoAt(this.s, this.lateral);
    let pitch = Math.asin(Math.max(-0.5, Math.min(0.5, smp.tangent.y)));
    if (rampInfo.onRamp && !this.airborne && this.crashPhase === 'none') {
      pitch += rampInfo.slopePitch;
    } else if (this.airborne) {
      pitch = Math.max(-0.42, Math.min(0.42, this.vy * 0.04));
    }

    if (this.crashPhase !== 'none') {
      this.bikeTiltGroup.position.set(this.bikeCrashX, this.bikeCrashY, 0);
      this.bikeTiltGroup.rotation.set(pitch, 0, this.bikeCrashRoll);
      this.shadowMesh.scale.set(1.35, 1.0, 1.0);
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
}
