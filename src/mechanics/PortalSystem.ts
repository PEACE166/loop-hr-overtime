import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import type { PortalColor, TuningParams } from '../types';
import { CHAMBER_DIM, type PhysicsCrate } from '../scene/TestChamberScene';
import type { BossPuppet } from '../boss/BossPuppet';
import type { AmbientAudioEngine } from '../audio/AmbientAudioEngine';

export interface ActivePortal {
  color: PortalColor;
  position: THREE.Vector3;
  normal: THREE.Vector3;
  surfaceKind: 'wall' | 'floor' | 'ceiling';
  group: THREE.Group;
  vortexMat: THREE.MeshBasicMaterial;
  light: THREE.PointLight;
  openAnim: number;
}

interface PlasmaTracer {
  mesh: THREE.Mesh;
  start: THREE.Vector3;
  end: THREE.Vector3;
  t: number;
  duration: number;
}

export interface PortalFireResult {
  placed: boolean;
  hitObservationRoom: boolean;
  hitPoint: THREE.Vector3 | null;
}

export interface PortalUpdateResult {
  bossTeleportSpeed: number;
  teleportedBodyIds: number[];
}

const MAX_PORTAL_SPEED = 36.0;
const PORTAL_WIDTH = 1.48;
const PORTAL_HEIGHT = 2.15;

/**
 * Stage 2 Blue/Orange Portal System (Audited & Hardened):
 * - Obstacle-aware placement rejects solid floor/ceiling/wall fixtures so portals never hide behind props
 * - Pre-step velocity + swept-segment crossing guarantees floor+ceiling infinite acceleration loops never bounce off floor
 * - Speed-adaptive vertical-loop auto-centering keeps fast drops locked dead-center even at 36 m/s
 * - Enforces safe interior clamping (including player ceiling eye clearance!) and disposes replaced GPU resources cleanly
 */
export class PortalSystem {
  private portals: Record<PortalColor, ActivePortal | null> = { blue: null, orange: null };
  private group = new THREE.Group();
  private tracers: PlasmaTracer[] = [];
  private raycaster = new THREE.Raycaster();
  private bodyCooldowns = new Map<number, number>();
  private prevBodyPositions = new Map<number, THREE.Vector3>();
  private preStepBodyVels = new Map<number, THREE.Vector3>();

  private blueTex: THREE.CanvasTexture;
  private orangeTex: THREE.CanvasTexture;
  private sharedTracerGeo = new THREE.SphereGeometry(0.08, 8, 8);
  private sharedBlueTracerMat = new THREE.MeshBasicMaterial({ color: 0x3ad0ff });
  private sharedOrangeTracerMat = new THREE.MeshBasicMaterial({ color: 0xff8c24 });

  constructor(private scene: THREE.Scene) {
    this.scene.add(this.group);
    this.blueTex = this.createPortalVortexTexture('blue');
    this.orangeTex = this.createPortalVortexTexture('orange');
  }

  public hasBothPortals(): boolean {
    return this.portals.blue !== null && this.portals.orange !== null;
  }

  public getPortal(color: PortalColor): ActivePortal | null {
    return this.portals[color];
  }

  /** Capture pre-step positions & velocities BEFORE physicsWorld.step so bounces never break portal capture! */
  public capturePreStepBodies(crates: PhysicsCrate[], playerBody: CANNON.Body): void {
    for (const crate of crates) {
      if (crate.isIncinerating) continue;
      this.prevBodyPositions.set(
        crate.body.id,
        new THREE.Vector3(crate.body.position.x, crate.body.position.y, crate.body.position.z),
      );
      this.preStepBodyVels.set(
        crate.body.id,
        new THREE.Vector3(crate.body.velocity.x, crate.body.velocity.y, crate.body.velocity.z),
      );
    }
    this.prevBodyPositions.set(
      playerBody.id,
      new THREE.Vector3(playerBody.position.x, playerBody.position.y, playerBody.position.z),
    );
    this.preStepBodyVels.set(
      playerBody.id,
      new THREE.Vector3(playerBody.velocity.x, playerBody.velocity.y, playerBody.velocity.z),
    );
  }

  private createPortalVortexTexture(color: PortalColor): THREE.CanvasTexture {
    const size = 256;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d')!;
    const cx = size / 2;
    const cy = size / 2;

    ctx.clearRect(0, 0, size, size);

    const isBlue = color === 'blue';
    const outerGrad = ctx.createRadialGradient(cx, cy, 48, cx, cy, 126);
    outerGrad.addColorStop(0.0, isBlue ? 'rgba(6, 22, 42, 0.94)' : 'rgba(38, 14, 4, 0.94)');
    outerGrad.addColorStop(0.62, isBlue ? 'rgba(18, 92, 168, 0.88)' : 'rgba(180, 68, 12, 0.88)');
    outerGrad.addColorStop(0.84, isBlue ? 'rgba(42, 204, 255, 1.0)' : 'rgba(255, 142, 34, 1.0)');
    outerGrad.addColorStop(0.94, isBlue ? 'rgba(185, 244, 255, 0.95)' : 'rgba(255, 228, 162, 0.95)');
    outerGrad.addColorStop(1.0, 'rgba(0, 0, 0, 0)');

    ctx.fillStyle = outerGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, 126, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(cx, cy);
    for (let i = 0; i < 10; i++) {
      const startA = (i / 10) * Math.PI * 2;
      ctx.strokeStyle = isBlue ? 'rgba(120, 232, 255, 0.55)' : 'rgba(255, 188, 96, 0.55)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      for (let r = 20; r < 102; r += 6) {
        const a = startA + r * 0.032;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if (r === 20) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  public firePortal(
    color: PortalColor,
    camera: THREE.PerspectiveCamera,
    muzzleWorldPos: THREE.Vector3,
    portalableSurfaces: THREE.Mesh[],
    obsTargets: THREE.Mesh[],
    allowObsHit: boolean,
  ): PortalFireResult {
    this.raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
    this.raycaster.far = 42;

    const candidates = allowObsHit ? [...obsTargets, ...portalableSurfaces] : portalableSurfaces;
    const hits = this.raycaster.intersectObjects(candidates, false);

    if (hits.length === 0) {
      return { placed: false, hitObservationRoom: false, hitPoint: null };
    }

    const hit = hits[0];
    const hitMesh = hit.object as THREE.Mesh;
    const surfaceKind = hitMesh.userData.surfaceKind as 'wall' | 'floor' | 'ceiling' | 'obs' | undefined;

    this.spawnTracer(color, muzzleWorldPos, hit.point);

    if (surfaceKind === 'obs') {
      return { placed: false, hitObservationRoom: true, hitPoint: hit.point.clone() };
    }

    if (!surfaceKind) {
      return { placed: false, hitObservationRoom: false, hitPoint: null };
    }

    const normal = new THREE.Vector3(0, 0, 1);
    if (hit.face) {
      normal.copy(hit.face.normal).transformDirection(hitMesh.matrixWorld).normalize();
    }

    const pos = this.clampPortalPosition(hit.point.clone(), surfaceKind);

    // Reject placement inside solid props/mechanisms so portals never hide behind desk/incinerator/clock!
    if (this.isBlockedByProp(pos, surfaceKind)) {
      return { placed: false, hitObservationRoom: false, hitPoint: null };
    }

    // Prevent stacking on top of the opposite portal (with tangent-safe fallback on all wall orientations!)
    const otherColor: PortalColor = color === 'blue' ? 'orange' : 'blue';
    const other = this.portals[otherColor];
    if (other && other.position.distanceTo(pos) < 1.38) {
      const nudge = new THREE.Vector3().subVectors(pos, other.position);
      nudge.addScaledVector(normal, -nudge.dot(normal));
      if (nudge.lengthSq() < 0.002) {
        if (Math.abs(normal.x) < 0.9) nudge.set(1, 0, 0);
        else nudge.set(0, 0, 1);
        nudge.addScaledVector(normal, -nudge.dot(normal));
      }
      nudge.normalize().multiplyScalar(1.5);
      pos.copy(this.clampPortalPosition(other.position.clone().add(nudge), surfaceKind));
      if (other.position.distanceTo(pos) < 1.2 || this.isBlockedByProp(pos, surfaceKind)) {
        return { placed: false, hitObservationRoom: false, hitPoint: null };
      }
    }

    this.placePortalDirect(color, pos, normal, surfaceKind);
    return { placed: true, hitObservationRoom: false, hitPoint: pos.clone() };
  }

  /** Rejects portal placements intersecting fixed solid furniture, mechanisms, or ceiling light troffers */
  private isBlockedByProp(pos: THREE.Vector3, kind: 'wall' | 'floor' | 'ceiling'): boolean {
    if (kind === 'floor') {
      // Incinerator footprint (5.4, -4.7)
      if (Math.hypot(pos.x - 5.4, pos.z - -4.7) < 2.15) return true;
      // Kinetic Launch Pad footprint (-4.2, 2.2)
      if (Math.hypot(pos.x - -4.2, pos.z - 2.2) < 1.85) return true;
      // Overtime workstation desk + chair footprint
      if (pos.x > 3.25 && pos.x < 6.6 && pos.z > 1.0 && pos.z < 4.55) return true;
      return false;
    }

    if (kind === 'ceiling') {
      // Ceiling respawn chute at (0, -2.55)
      if (Math.hypot(pos.x - 0, pos.z - -2.55) < 1.45) return true;
      // Central active fluorescent troffer at (0, -0.3)
      if (Math.abs(pos.x) < 1.55 && Math.abs(pos.z - -0.3) < 0.95) return true;
      return false;
    }

    // Wall prop exclusions (+X wall LED clock & signboard)
    if (pos.x > CHAMBER_DIM.halfW - 0.5) {
      if (Math.abs(pos.z - -0.9) < 2.55 && Math.abs(pos.y - 4.95) < 1.15) return true;
      if (Math.abs(pos.z - 3.65) < 1.15 && Math.abs(pos.y - 2.55) < 1.55) return true;
    }
    return false;
  }

  /** Direct programmatic placement with proper GPU geometry/material cleanup */
  public placePortalDirect(
    color: PortalColor,
    position: THREE.Vector3,
    normal: THREE.Vector3,
    surfaceKind: 'wall' | 'floor' | 'ceiling',
  ): void {
    const existing = this.portals[color];
    if (existing) {
      existing.group.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (obj.material instanceof THREE.Material) obj.material.dispose();
        }
      });
      this.group.remove(existing.group);
    }

    const portalGroup = new THREE.Group();
    const placedPos = position.clone().addScaledVector(normal, 0.036);
    portalGroup.position.copy(placedPos);

    const lookTarget = placedPos.clone().add(normal);
    if (Math.abs(normal.y) > 0.95) {
      portalGroup.up.set(0, 0, -1);
    } else {
      portalGroup.up.set(0, 1, 0);
    }
    portalGroup.lookAt(lookTarget);

    const vortexMat = new THREE.MeshBasicMaterial({
      map: color === 'blue' ? this.blueTex : this.orangeTex,
      transparent: true,
      opacity: 0.98,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const disk = new THREE.Mesh(new THREE.PlaneGeometry(PORTAL_WIDTH, PORTAL_HEIGHT), vortexMat);
    portalGroup.add(disk);

    const rimHex = color === 'blue' ? 0x26c4ff : 0xff821c;
    const rimMat = new THREE.MeshBasicMaterial({ color: rimHex });
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.032, 10, 32), rimMat);
    rim.scale.set(1.0, PORTAL_HEIGHT / PORTAL_WIDTH, 1.0);
    portalGroup.add(rim);

    const light = new THREE.PointLight(rimHex, 15, 11.5, 1.5);
    light.position.set(0, 0, 0.48);
    portalGroup.add(light);

    this.group.add(portalGroup);

    this.portals[color] = {
      color,
      position: placedPos,
      normal: normal.clone().normalize(),
      surfaceKind,
      group: portalGroup,
      vortexMat,
      light,
      openAnim: 0.01,
    };
  }

  private clampPortalPosition(p: THREE.Vector3, kind: 'wall' | 'floor' | 'ceiling'): THREE.Vector3 {
    const marginX = 1.2;
    const marginZ = 1.2;
    const minY = 1.22;
    const maxY = CHAMBER_DIM.height - 1.22;

    if (kind === 'floor' || kind === 'ceiling') {
      p.x = THREE.MathUtils.clamp(p.x, -CHAMBER_DIM.halfW + marginX, CHAMBER_DIM.halfW - marginX);
      p.z = THREE.MathUtils.clamp(p.z, -CHAMBER_DIM.halfD + marginZ, CHAMBER_DIM.halfD - marginZ);
      p.y = kind === 'floor' ? 0.0 : CHAMBER_DIM.height;
    } else {
      p.y = THREE.MathUtils.clamp(p.y, minY, maxY);
      if (Math.abs(p.z) > CHAMBER_DIM.halfD - 0.3) {
        p.x = THREE.MathUtils.clamp(p.x, -CHAMBER_DIM.halfW + marginX, CHAMBER_DIM.halfW - marginX);
      } else {
        p.z = THREE.MathUtils.clamp(p.z, -CHAMBER_DIM.halfD + marginZ, CHAMBER_DIM.halfD - marginZ);
      }
    }
    return p;
  }

  private spawnTracer(color: PortalColor, start: THREE.Vector3, end: THREE.Vector3): void {
    const mesh = new THREE.Mesh(
      this.sharedTracerGeo,
      color === 'blue' ? this.sharedBlueTracerMat : this.sharedOrangeTracerMat,
    );
    mesh.position.copy(start);
    this.group.add(mesh);
    this.tracers.push({ mesh, start: start.clone(), end: end.clone(), t: 0, duration: 0.09 });
  }

  /**
   * Steps portal animations and evaluates tunnel-free pre-bounce portal capture for Boss, Crates, and Player.
   * Must be called right after physicsWorld.step() and BEFORE boss.consumeHighSpeedImpact()!
   */
  public update(
    dt: number,
    elapsed: number,
    params: TuningParams,
    boss: BossPuppet,
    crates: PhysicsCrate[],
    playerBody: CANNON.Body,
    audio: AmbientAudioEngine,
  ): PortalUpdateResult {
    // 1) Animate active portals
    for (const color of ['blue', 'orange'] as PortalColor[]) {
      const p = this.portals[color];
      if (!p) continue;
      p.openAnim = Math.min(1, p.openAnim + dt * 7.5);
      const ease = 1 - Math.pow(1 - p.openAnim, 3);
      p.group.scale.setScalar(ease);
      p.light.intensity = (13.5 + Math.sin(elapsed * 8 + (color === 'blue' ? 0 : 2)) * 2.2) * ease;
    }

    // 2) Update glowing plasma tracers
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const tr = this.tracers[i];
      tr.t += dt;
      const frac = Math.min(1, tr.t / tr.duration);
      tr.mesh.position.lerpVectors(tr.start, tr.end, frac);
      if (frac >= 1) {
        this.group.remove(tr.mesh);
        this.tracers.splice(i, 1);
      }
    }

    // 3) Decrement per-body cooldowns
    for (const [id, cd] of this.bodyCooldowns.entries()) {
      const next = cd - dt;
      if (next <= 0) this.bodyCooldowns.delete(id);
      else this.bodyCooldowns.set(id, next);
    }

    let bossTeleportSpeed = 0;
    const teleportedBodyIds: number[] = [];

    // 4) Check portal teleports using PRE-STEP velocities so floor/ceiling bounces NEVER cancel infinite loops!
    if (this.portals.blue && this.portals.orange) {
      if (!boss.isPinnedInObservation && !boss.isIncinerated && boss.portalCooldown <= 0) {
        const spd = this.tryTeleportBody(
          boss.body,
          boss.prevWorldPos,
          boss.preStepVel,
          1.04,
          params,
          true,
          false,
          MAX_PORTAL_SPEED,
        );
        if (spd > 0) {
          bossTeleportSpeed = spd;
          boss.portalCooldown = 0.14;
          boss.suppressSlamAfterPortal();
          teleportedBodyIds.push(boss.body.id);
          audio.playPortalWhoosh(spd);
        }
      }

      for (const crate of crates) {
        if (crate.isIncinerating) continue;
        const prevPos =
          this.prevBodyPositions.get(crate.body.id) ??
          new THREE.Vector3(crate.body.position.x, crate.body.position.y, crate.body.position.z);
        const preVel =
          this.preStepBodyVels.get(crate.body.id) ??
          new THREE.Vector3(crate.body.velocity.x, crate.body.velocity.y, crate.body.velocity.z);
        const spd = this.tryTeleportBody(crate.body, prevPos, preVel, 0.72, params, false, false, MAX_PORTAL_SPEED);
        if (spd > 0) {
          teleportedBodyIds.push(crate.body.id);
          audio.playPortalWhoosh(spd * 0.85);
        }
      }

      const prevPlayer =
        this.prevBodyPositions.get(playerBody.id) ??
        new THREE.Vector3(playerBody.position.x, playerBody.position.y, playerBody.position.z);
      const prePlayerVel =
        this.preStepBodyVels.get(playerBody.id) ??
        new THREE.Vector3(playerBody.velocity.x, playerBody.velocity.y, playerBody.velocity.z);
      const playerSpd = this.tryTeleportBody(playerBody, prevPlayer, prePlayerVel, 0.96, params, false, true, 18.0);
      if (playerSpd > 0) {
        teleportedBodyIds.push(playerBody.id);
        audio.playPortalWhoosh(playerSpd);
      }
    }

    return { bossTeleportSpeed, teleportedBodyIds };
  }

  private tryTeleportBody(
    body: CANNON.Body,
    prevPos: THREE.Vector3,
    preStepVel: THREE.Vector3,
    exitStandoff: number,
    params: TuningParams,
    isBoss: boolean,
    isPlayer: boolean,
    speedCap: number,
  ): number {
    if (this.bodyCooldowns.has(body.id)) return 0;

    const curPos = new THREE.Vector3(body.position.x, body.position.y, body.position.z);
    const curVel = new THREE.Vector3(body.velocity.x, body.velocity.y, body.velocity.z);
    const blue = this.portals.blue!;
    const orange = this.portals.orange!;

    const pairs: Array<[ActivePortal, ActivePortal]> = [
      [blue, orange],
      [orange, blue],
    ];

    for (const [entry, exit] of pairs) {
      // Evaluate using pre-step velocity so post-bounce velocity flip on solid floor/ceiling never blocks capture!
      const effectiveVel = preStepVel.lengthSq() >= curVel.lengthSq() ? preStepVel : curVel;
      if (this.didEnterPortal(prevPos, curPos, preStepVel, curVel, entry, isBoss)) {
        const outSpeed = this.executeTeleport(
          body,
          effectiveVel,
          entry,
          exit,
          exitStandoff,
          params,
          isPlayer,
          speedCap,
        );
        this.bodyCooldowns.set(body.id, 0.14);
        return outSpeed;
      }
    }
    return 0;
  }

  /**
   * Swept-segment & pre-bounce portal entry test:
   * Predicts where body traveled during the frame (prevPos -> prevPos + preStepVel * dt) AND actual curPos
   * so high-speed bodies (up to 36 m/s) entering a floor/ceiling/wall portal NEVER bounce away first!
   */
  private didEnterPortal(
    prevPos: THREE.Vector3,
    curPos: THREE.Vector3,
    preStepVel: THREE.Vector3,
    curVel: THREE.Vector3,
    portal: ActivePortal,
    isBoss: boolean,
  ): boolean {
    const n = portal.normal;
    const captureDepth = isBoss ? 1.12 : 0.78;
    const radius = isBoss ? 1.24 : 1.05;

    // Must have been heading toward the portal surface before (or after) physics step
    const approachingPre = preStepVel.dot(n) < -0.35;
    const approachingCur = curVel.dot(n) < -0.35;
    const restingOnFloor = portal.surfaceKind === 'floor' && preStepVel.y <= 0.25 && curPos.y < 1.25;
    if (!approachingPre && !approachingCur && !restingOnFloor) return false;

    const relPrev = prevPos.clone().sub(portal.position);
    const distPrev = relPrev.dot(n);
    const relCur = curPos.clone().sub(portal.position);
    const distCur = relCur.dot(n);

    // Also evaluate swept unconstrained position prevPos + preStepVel * (1/60) to catch pre-bounce floor hits!
    const sweptPos = prevPos.clone().addScaledVector(preStepVel, 1 / 60);
    const relSwept = sweptPos.clone().sub(portal.position);
    const distSwept = relSwept.dot(n);

    const minDist = Math.min(distCur, distSwept);
    const crossedDepth = minDist <= captureDepth && distPrev >= -0.6;
    if (!crossedDepth) return false;

    // Pick closest crossing sample point projected onto the portal plane
    const sampleRel = distSwept < distCur ? relSwept : relCur;
    const sampleDist = Math.min(distCur, distSwept);
    const inPlane = sampleRel.clone().addScaledVector(n, -sampleDist);
    return inPlane.length() <= radius;
  }

  private executeTeleport(
    body: CANNON.Body,
    inVel: THREE.Vector3,
    entry: ActivePortal,
    exit: ActivePortal,
    standoff: number,
    params: TuningParams,
    isPlayer: boolean,
    speedCap: number,
  ): number {
    const exitPos = exit.position.clone().addScaledVector(exit.normal, standoff);

    // Hard interior bounds clamp — crucially keeping player eye height (body.y + 1.24) strictly below ceiling!
    const maxY = isPlayer ? CHAMBER_DIM.height - 1.55 : CHAMBER_DIM.height - 0.92;
    const minY = isPlayer ? 0.56 : 0.88;
    exitPos.x = THREE.MathUtils.clamp(exitPos.x, -CHAMBER_DIM.halfW + 0.8, CHAMBER_DIM.halfW - 0.8);
    exitPos.y = THREE.MathUtils.clamp(exitPos.y, minY, maxY);
    exitPos.z = THREE.MathUtils.clamp(exitPos.z, -CHAMBER_DIM.halfD + 0.8, CHAMBER_DIM.halfD - 0.8);

    const incomingSpeed = inVel.length();
    const minLaunch = exit.surfaceKind === 'ceiling' ? 6.0 : 9.0;
    const boostedSpeed = Math.min(speedCap, Math.max(incomingSpeed * params.portalBoost, minLaunch));

    const isInfiniteFallLoop =
      (entry.surfaceKind === 'floor' && exit.surfaceKind === 'ceiling') ||
      (entry.surfaceKind === 'ceiling' && exit.surfaceKind === 'floor');

    const outVel = exit.normal.clone().multiplyScalar(boostedSpeed);

    if (isInfiniteFallLoop) {
      // Speed-adaptive Portal funneling: compute estimated fall time so fast 36 m/s drops stay dead-center!
      const toEntryXZ = new THREE.Vector3(entry.position.x - exitPos.x, 0, entry.position.z - exitPos.z);
      if (toEntryXZ.length() < 2.6) {
        const tFall = Math.max(0.14, (CHAMBER_DIM.height - 1.8) / Math.max(boostedSpeed, 6.0));
        outVel.x = THREE.MathUtils.clamp(toEntryXZ.x / tFall, -6.5, 6.5);
        outVel.z = THREE.MathUtils.clamp(toEntryXZ.z / tFall, -6.5, 6.5);
      }
    } else if (exit.surfaceKind === 'wall') {
      outVel.y += Math.min(4.2, 1.5 + boostedSpeed * 0.08);
    }

    body.position.set(exitPos.x, exitPos.y, exitPos.z);
    body.velocity.set(outVel.x, outVel.y, outVel.z);
    body.wakeUp();
    return boostedSpeed;
  }
}
