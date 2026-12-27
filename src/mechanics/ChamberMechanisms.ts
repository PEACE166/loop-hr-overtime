import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import type { TuningParams } from '../types';
import type { BossPuppet } from '../boss/BossPuppet';
import type { PhysicsCrate, TestChamberScene } from '../scene/TestChamberScene';
import type { AmbientAudioEngine } from '../audio/AmbientAudioEngine';
import type { ZeroGoreParticleSystem } from '../scene/ParticleSystem';
import { createHazardStripeTexture } from '../scene/ProceduralTextures';

export interface GrabbedEntity {
  kind: 'boss' | 'crate';
  body: CANNON.Body;
  label: string;
}

export interface MechanismEvents {
  onBossLaunched: (speed: number) => void;
  onBossIncinerated: () => void;
  onBossRespawned: () => void;
}

/**
 * Manages the remaining 3 major Stage 2 chamber mechanisms (PRD Section 5):
 * 1) E-Key Gravity Traction Beam (grab Boss or 996/urgent crates, move, flick-fling or F power throw)
 * 2) Kinetic Launch Pad (快速晋升通道): black/yellow striped pad with animated arrows launching parabolic arcs
 * 3) HR Optimization Incinerator (人力优化焚化炉): corner furnace with auto-opening hatch, golden pancake eruption,
 *    and 2-second ceiling chute respawn ("咚！")
 */
export class ChamberMechanisms {
  public readonly group = new THREE.Group();

  // Launch Pad position & visuals
  private readonly launchPadPos = new THREE.Vector3(-4.2, 0.08, 2.2);
  private launchPlateGroup = new THREE.Group();
  private launchArrowCanvas!: HTMLCanvasElement;
  private launchArrowCtx!: CanvasRenderingContext2D;
  private launchArrowTex!: THREE.CanvasTexture;
  private launchAnim = 0;
  private launchCooldowns = new Map<number, number>();

  // HR Optimization Incinerator position & visuals
  private readonly incineratorPos = new THREE.Vector3(5.4, 0, -4.7);
  private hatchLeft!: THREE.Mesh;
  private hatchRight!: THREE.Mesh;
  private incineratorLight!: THREE.PointLight;
  private furnaceCoreMat!: THREE.MeshStandardMaterial;
  private hatchOpenAmount = 0;
  private bossRespawnTimer = 0;
  private furnaceFlare = 0;

  // E-Key Gravity Traction Beam state & visuals
  private grabbed: GrabbedEntity | null = null;
  private beamLine!: THREE.Line;
  private beamGeo!: THREE.BufferGeometry;
  private grabHalo!: THREE.Mesh;
  private prevHoldTarget = new THREE.Vector3();
  private holdVelocity = new THREE.Vector3();

  constructor(
    scene: THREE.Scene,
    physicsWorld: CANNON.World,
    staticMat: CANNON.Material,
    private events: MechanismEvents,
  ) {
    scene.add(this.group);
    this.buildKineticLaunchPad();
    this.buildHrIncinerator(physicsWorld, staticMat);
    this.buildGravityBeamVisuals();
  }

  public getGrabbedEntity(): GrabbedEntity | null {
    return this.grabbed;
  }

  private buildKineticLaunchPad(): void {
    const baseGroup = new THREE.Group();
    baseGroup.position.copy(this.launchPadPos);
    // BoxGeometry +Y canvas top points along local -Z; rotate so local -Z maps cleanly to (+11.8, 0, -7.8)!
    baseGroup.rotation.y = Math.atan2(-11.8, 7.8);
    this.group.add(baseGroup);

    const frameMat = new THREE.MeshStandardMaterial({ color: 0x1b222c, roughness: 0.48, metalness: 0.7 });
    const hazardTex = createHazardStripeTexture();
    hazardTex.repeat.set(2, 1);
    const hazardMat = new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.55 });

    // Heavy recessed base chassis
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.14, 2.1), frameMat);
    chassis.receiveShadow = true;
    baseGroup.add(chassis);

    // Hazard side skirts
    const skirtF = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.16, 0.12), hazardMat);
    skirtF.position.set(0, 0.01, 1.05);
    const skirtB = skirtF.clone();
    skirtB.position.z = -1.05;
    baseGroup.add(skirtF, skirtB);

    // Animated glowing directional chevron canvas on top catapult plate
    this.launchArrowCanvas = document.createElement('canvas');
    this.launchArrowCanvas.width = 256;
    this.launchArrowCanvas.height = 256;
    this.launchArrowCtx = this.launchArrowCanvas.getContext('2d')!;
    this.launchArrowTex = new THREE.CanvasTexture(this.launchArrowCanvas);
    this.launchArrowTex.colorSpace = THREE.SRGBColorSpace;
    this.redrawLaunchArrow(0);

    // Hinged catapult plate that snaps upward on trigger!
    this.launchPlateGroup.position.set(0, 0.09, -0.82);
    const plate = new THREE.Mesh(
      new THREE.BoxGeometry(1.78, 0.08, 1.78),
      new THREE.MeshStandardMaterial({
        map: this.launchArrowTex,
        emissiveMap: this.launchArrowTex,
        emissive: new THREE.Color(0xf0a030),
        emissiveIntensity: 0.9,
        roughness: 0.35,
        metalness: 0.3,
      }),
    );
    plate.position.set(0, 0, 0.82);
    plate.castShadow = true;
    this.launchPlateGroup.add(plate);
    baseGroup.add(this.launchPlateGroup);

    // Subtle glowing amber pad floor light
    const padLight = new THREE.PointLight(0xffa02e, 4.2, 6.2, 1.7);
    padLight.position.set(0, 0.75, 0);
    baseGroup.add(padLight);
  }

  private redrawLaunchArrow(elapsed: number): void {
    const ctx = this.launchArrowCtx;
    ctx.fillStyle = '#151a22';
    ctx.fillRect(0, 0, 256, 256);

    // Outer hazard frame
    ctx.strokeStyle = '#d9962b';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, 240, 240);

    // 3 scrolling glowing upward chevrons
    const scroll = (elapsed * 2.4) % 1;
    for (let i = 0; i < 3; i++) {
      const y = 212 - ((i * 68 + scroll * 68) % 190);
      const alpha = Math.sin(((212 - y) / 190) * Math.PI);
      ctx.strokeStyle = `rgba(110, 232, 248, ${0.35 + alpha * 0.65})`;
      ctx.lineWidth = 14;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(64, y + 26);
      ctx.lineTo(128, y - 16);
      ctx.lineTo(192, y + 26);
      ctx.stroke();
    }

    ctx.fillStyle = '#f5bd5c';
    ctx.font = '800 20px "PingFang SC", "JetBrains Mono", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('快速晋升通道', 128, 234);
    this.launchArrowTex.needsUpdate = true;
  }

  private buildHrIncinerator(physicsWorld: CANNON.World, staticMat: CANNON.Material): void {
    const incGroup = new THREE.Group();
    incGroup.position.copy(this.incineratorPos);
    this.group.add(incGroup);

    const steelMat = new THREE.MeshStandardMaterial({ color: 0x1a1f27, roughness: 0.45, metalness: 0.72 });
    const trimRedMat = new THREE.MeshStandardMaterial({
      color: 0xb8221e,
      emissive: new THREE.Color(0x5c0c0a),
      roughness: 0.42,
      metalness: 0.3,
    });

    // Chunky octagonal Aperture incinerator housing cylinder (open top chute!)
    const wallRadius = 1.28;
    const wallHeight = 1.48;
    const outerDrum = new THREE.Mesh(
      new THREE.CylinderGeometry(wallRadius, wallRadius + 0.14, wallHeight, 10, 1, true),
      steelMat,
    );
    outerDrum.position.y = wallHeight / 2;
    outerDrum.castShadow = true;
    outerDrum.receiveShadow = true;
    incGroup.add(outerDrum);

    // Top glowing crimson rim ring
    const topRim = new THREE.Mesh(new THREE.TorusGeometry(wallRadius - 0.04, 0.11, 10, 24), trimRedMat);
    topRim.rotation.x = Math.PI / 2;
    topRim.position.y = wallHeight;
    incGroup.add(topRim);

    // Blazing molten furnace core deep inside the chute
    this.furnaceCoreMat = new THREE.MeshStandardMaterial({
      color: 0xff5a18,
      emissive: new THREE.Color(0xff3808),
      emissiveIntensity: 3.4,
      roughness: 0.25,
    });
    const moltenFloor = new THREE.Mesh(new THREE.CircleGeometry(wallRadius - 0.08, 20), this.furnaceCoreMat);
    moltenFloor.rotation.x = -Math.PI / 2;
    moltenFloor.position.y = 0.22;
    incGroup.add(moltenFloor);

    // Glowing red-orange fire inner walls
    const innerGlow = new THREE.Mesh(
      new THREE.CylinderGeometry(wallRadius - 0.08, wallRadius - 0.1, wallHeight - 0.2, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xff4512,
        transparent: true,
        opacity: 0.42,
        side: THREE.BackSide,
      }),
    );
    innerGlow.position.y = wallHeight / 2;
    incGroup.add(innerGlow);

    // Twin automated sliding steel hatch doors sized neatly to clear circular rim corners
    const hatchGeo = new THREE.BoxGeometry(wallRadius * 0.96, 0.08, wallRadius * 1.45);
    const hatchMat = new THREE.MeshStandardMaterial({ color: 0x2a323e, roughness: 0.4, metalness: 0.78 });
    this.hatchLeft = new THREE.Mesh(hatchGeo, hatchMat);
    this.hatchLeft.position.set(-wallRadius * 0.48, wallHeight + 0.02, 0);
    this.hatchRight = new THREE.Mesh(hatchGeo, hatchMat);
    this.hatchRight.position.set(wallRadius * 0.48, wallHeight + 0.02, 0);
    incGroup.add(this.hatchLeft, this.hatchRight);

    // Warning sign mounted directly above/facing the chamber center
    const signCanvas = document.createElement('canvas');
    signCanvas.width = 512;
    signCanvas.height = 160;
    const sctx = signCanvas.getContext('2d')!;
    sctx.fillStyle = '#140b0c';
    sctx.fillRect(0, 0, 512, 160);
    sctx.strokeStyle = '#ff3b24';
    sctx.lineWidth = 6;
    sctx.strokeRect(6, 6, 500, 148);
    sctx.fillStyle = '#ff442b';
    sctx.font = '900 46px "PingFang SC", "Microsoft YaHei", sans-serif';
    sctx.textAlign = 'center';
    sctx.fillText('人力优化焚化炉', 256, 76);
    sctx.fillStyle = '#ffae66';
    sctx.font = '700 22px "JetBrains Mono", monospace';
    sctx.fillText('HR OPTIMIZATION INCINERATOR // 1200°C', 256, 128);
    const signTex = new THREE.CanvasTexture(signCanvas);
    signTex.colorSpace = THREE.SRGBColorSpace;

    const signBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 0.75),
      new THREE.MeshStandardMaterial({
        map: signTex,
        emissiveMap: signTex,
        emissive: new THREE.Color(0xff4224),
        emissiveIntensity: 0.85,
        roughness: 0.35,
      }),
    );
    signBoard.position.set(-0.55, 2.45, 0.55);
    signBoard.rotation.y = -Math.PI * 0.25;
    incGroup.add(signBoard);

    this.incineratorLight = new THREE.PointLight(0xff3d14, 14, 11.5, 1.5);
    this.incineratorLight.position.set(0, 2.05, 0);
    incGroup.add(this.incineratorLight);

    // Full-height 1.48m rim colliders matching visual incinerator walls (leaves open center maw!)
    const rimOffsets: Array<[number, number, number, number]> = [
      [0, -1.28, 2.5, 0.28],
      [0, 1.28, 2.5, 0.28],
      [-1.28, 0, 0.28, 2.5],
      [1.28, 0, 0.28, 2.5],
    ];
    for (const [ox, oz, sx, sz] of rimOffsets) {
      const b = new CANNON.Body({ mass: 0, material: staticMat });
      b.addShape(new CANNON.Box(new CANNON.Vec3(sx / 2, wallHeight / 2, sz / 2)));
      b.position.set(this.incineratorPos.x + ox, wallHeight / 2, this.incineratorPos.z + oz);
      physicsWorld.addBody(b);
    }
  }

  private buildGravityBeamVisuals(): void {
    const pts = Array.from({ length: 14 }, () => new THREE.Vector3());
    this.beamGeo = new THREE.BufferGeometry().setFromPoints(pts);
    const beamMat = new THREE.LineBasicMaterial({
      color: 0x5be8ff,
      transparent: true,
      opacity: 0.88,
    });
    this.beamLine = new THREE.Line(this.beamGeo, beamMat);
    this.beamLine.visible = false;
    this.beamLine.frustumCulled = false;
    this.group.add(this.beamLine);

    this.grabHalo = new THREE.Mesh(
      new THREE.TorusGeometry(0.68, 0.025, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0x5be8ff, transparent: true, opacity: 0.72 }),
    );
    this.grabHalo.visible = false;
    this.group.add(this.grabHalo);
  }

  /** Immediately release any active gravity grab and mute magnetic hum (used on Tab/Reset/Demo/Blur/Portal) */
  public forceRelease(audio: AmbientAudioEngine): void {
    if (!this.grabbed) {
      audio.setGravityBeamActive(false);
      return;
    }
    this.grabbed = null;
    this.beamLine.visible = false;
    this.grabHalo.visible = false;
    audio.setGravityBeamActive(false);
  }

  /** Release grab if the specified body just passed through a portal (prevents grab/portal yank-loops) */
  public releaseIfBodyId(bodyId: number, audio: AmbientAudioEngine): void {
    if (this.grabbed && this.grabbed.body.id === bodyId) {
      this.forceRelease(audio);
    }
  }

  /** Toggle E-key Gravity Beam grab/release */
  public toggleGravityGrab(
    camera: THREE.PerspectiveCamera,
    boss: BossPuppet,
    crates: PhysicsCrate[],
    audio: AmbientAudioEngine,
  ): boolean {
    if (this.grabbed) {
      this.releaseGrab(false, camera, audio);
      return false;
    }

    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
    raycaster.far = 8.2;

    const crateMeshes = crates.filter((c) => !c.isIncinerating).map((c) => c.mesh);
    const bossTargets = !boss.isPinnedInObservation && !boss.isIncinerated ? boss.getRaycastTargets() : [];
    const hits = raycaster.intersectObjects([...bossTargets, ...crateMeshes], false);

    if (hits.length === 0) return false;

    const hitObj = hits[0].object;
    if (hitObj.userData.isBoss) {
      this.grabbed = { kind: 'boss', body: boss.body, label: '高管测试假人' };
    } else if (hitObj.userData.grabbableCrateId) {
      const crate = crates.find((c) => c.id === hitObj.userData.grabbableCrateId);
      if (!crate) return false;
      this.grabbed = { kind: 'crate', body: crate.body, label: '紧急需求箱' };
    } else {
      return false;
    }

    this.grabbed.body.wakeUp();
    const holdPos = this.computeHoldPosition(camera);
    this.prevHoldTarget.copy(holdPos);
    this.holdVelocity.set(0, 0, 0);
    audio.playGravityAction(false);
    audio.setGravityBeamActive(true);
    return true;
  }

  /** Drop gently (inheriting mouse flick) or F-key power throw! */
  public releaseGrab(
    powerThrow: boolean,
    camera: THREE.PerspectiveCamera,
    audio: AmbientAudioEngine,
  ): GrabbedEntity | null {
    if (!this.grabbed) return null;
    const prev = this.grabbed;
    const body = prev.body;

    if (powerThrow) {
      const dir = camera.getWorldDirection(new THREE.Vector3()).normalize();
      const throwSpeed = prev.kind === 'boss' ? 16.5 : 19.0;
      body.velocity.set(dir.x * throwSpeed, dir.y * throwSpeed + 3.2, dir.z * throwSpeed);
      body.angularVelocity.set((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6);
      audio.playGravityAction(true);
    } else {
      const flick = this.holdVelocity.clone().clampLength(0, 14.5);
      body.velocity.set(flick.x, flick.y + 1.2, flick.z);
      audio.playGravityAction(true);
    }

    this.forceRelease(audio);
    return prev;
  }

  private computeHoldPosition(camera: THREE.PerspectiveCamera): THREE.Vector3 {
    const dir = camera.getWorldDirection(new THREE.Vector3());
    const dist = this.grabbed?.kind === 'boss' ? 2.75 : 2.35;
    const target = camera.position.clone().addScaledVector(dir, dist);
    // Clamp safely inside chamber walls & above floor
    target.x = THREE.MathUtils.clamp(target.x, -7.1, 7.1);
    target.y = THREE.MathUtils.clamp(target.y, 1.05, 6.2);
    target.z = THREE.MathUtils.clamp(target.z, -6.1, 6.1);
    return target;
  }

  public update(
    dt: number,
    elapsed: number,
    camera: THREE.PerspectiveCamera,
    muzzleWorldPos: THREE.Vector3,
    boss: BossPuppet,
    crates: PhysicsCrate[],
    playerBody: CANNON.Body,
    chamber: TestChamberScene,
    particles: ZeroGoreParticleSystem,
    audio: AmbientAudioEngine,
    params: TuningParams,
  ): void {
    // 1) Update Launch Pad animated arrows & catapult snap animation
    this.redrawLaunchArrow(elapsed);
    if (this.launchAnim > 0) {
      this.launchAnim = Math.max(0, this.launchAnim - dt * 3.8);
      this.launchPlateGroup.rotation.x = -Math.sin(this.launchAnim * Math.PI) * 0.58;
    } else {
      this.launchPlateGroup.rotation.x = 0;
    }

    for (const [id, cd] of this.launchCooldowns.entries()) {
      const next = cd - dt;
      if (next <= 0) this.launchCooldowns.delete(id);
      else this.launchCooldowns.set(id, next);
    }

    // Check Launch Pad triggers (Boss, Crates, Player)
    const tryLaunch = (body: CANNON.Body, isBoss: boolean, isPlayer = false) => {
      if (this.launchCooldowns.has(body.id)) return;
      const dx = body.position.x - this.launchPadPos.x;
      const dz = body.position.z - this.launchPadPos.z;
      const horizDist = Math.hypot(dx, dz);
      if (horizDist < 1.18 && body.position.y < 1.38) {
        // If grabbed, auto-release so the launch pad hurls it dramatically!
        if (this.grabbed && this.grabbed.body.id === body.id) {
          this.grabbed = null;
          this.beamLine.visible = false;
          this.grabHalo.visible = false;
          audio.setGravityBeamActive(false);
        }
        const gFactor = Math.sqrt(Math.max(0.35, params.gravityScale));
        const scale = isPlayer ? 0.85 : 1.0;
        // High dramatic parabolic arc across chamber toward +X / -Z wall & Incinerator!
        body.velocity.set(11.8 * scale, 11.4 * gFactor * scale, -7.8 * scale);
        body.wakeUp();
        this.launchAnim = 1.0;
        this.launchCooldowns.set(body.id, 0.65);
        audio.playLaunchPadBoing();
        if (isBoss) {
          this.events.onBossLaunched(16.5);
        }
      }
    };

    if (!boss.isPinnedInObservation && !boss.isIncinerated) {
      tryLaunch(boss.body, true);
    }
    for (const crate of crates) {
      if (!crate.isIncinerating) tryLaunch(crate.body, false);
    }
    tryLaunch(playerBody, false, true);

    // 2) Update E-Key Gravity Beam PD spring levitation & curved energy beam
    if (this.grabbed) {
      if (this.grabbed.kind === 'boss' && (boss.isIncinerated || boss.isPinnedInObservation)) {
        this.releaseGrab(false, camera, audio);
      } else {
        const targetPos = this.computeHoldPosition(camera);
        this.holdVelocity.subVectors(targetPos, this.prevHoldTarget).divideScalar(Math.max(dt, 0.008));
        this.prevHoldTarget.copy(targetPos);

        const b = this.grabbed.body;
        const curPos = new THREE.Vector3(b.position.x, b.position.y, b.position.z);
        const err = targetPos.clone().sub(curPos);

        // Smooth responsive velocity-driven PD levitation (never explodes!)
        const desiredVel = err.multiplyScalar(11.5).clampLength(0, 22);
        b.velocity.set(desiredVel.x, desiredVel.y, desiredVel.z);
        b.angularVelocity.scale(0.86, b.angularVelocity);

        // Update shimmering curved traction beam from Portal Gun muzzle to object
        const posAttr = this.beamGeo.getAttribute('position') as THREE.BufferAttribute;
        const count = posAttr.count;
        const mid = muzzleWorldPos.clone().lerp(curPos, 0.5);
        mid.y += Math.sin(elapsed * 14) * 0.08;
        for (let i = 0; i < count; i++) {
          const t = i / (count - 1);
          const p = new THREE.Vector3();
          // Quadratic Bezier curve with subtle electric wobble
          const omt = 1 - t;
          p.x = omt * omt * muzzleWorldPos.x + 2 * omt * t * mid.x + t * t * curPos.x;
          p.y = omt * omt * muzzleWorldPos.y + 2 * omt * t * mid.y + t * t * curPos.y;
          p.z = omt * omt * muzzleWorldPos.z + 2 * omt * t * mid.z + t * t * curPos.z;
          const jitter = Math.sin(t * Math.PI) * 0.045;
          p.x += Math.sin(elapsed * 28 + i) * jitter;
          p.y += Math.cos(elapsed * 24 + i) * jitter;
          posAttr.setXYZ(i, p.x, p.y, p.z);
        }
        posAttr.needsUpdate = true;
        this.beamLine.visible = true;

        this.grabHalo.position.copy(curPos);
        this.grabHalo.rotation.x = Math.PI / 2 + Math.sin(elapsed * 3) * 0.25;
        this.grabHalo.rotation.z = elapsed * 2.4;
        this.grabHalo.visible = true;
      }
    }

    // 3) HR Optimization Incinerator proximity hatch doors, combustion & 2s Boss respawn!
    let shouldOpenHatch = false;
    const distToIncin = (p: CANNON.Vec3) =>
      Math.hypot(p.x - this.incineratorPos.x, p.z - this.incineratorPos.z);

    if (!boss.isPinnedInObservation && !boss.isIncinerated) {
      const dBoss = distToIncin(boss.body.position);
      if (dBoss < 4.2) shouldOpenHatch = true;

      // Trigger incineration when boss drops/is tossed into the fiery incinerator maw!
      if (dBoss < 1.24 && boss.body.position.y < 2.25) {
        if (this.grabbed && this.grabbed.kind === 'boss') {
          this.grabbed = null;
          this.beamLine.visible = false;
          this.grabHalo.visible = false;
          audio.setGravityBeamActive(false);
        }
        boss.setIncinerated();
        this.bossRespawnTimer = 2.0;
        this.furnaceFlare = 1.6;
        audio.playIncineratorBurn();
        audio.playBossScream(26);
        particles.emitIncineratorFountain(
          new THREE.Vector3(this.incineratorPos.x, 1.55, this.incineratorPos.z),
          46,
        );
        this.events.onBossIncinerated();
      }
    }

    for (const crate of crates) {
      if (crate.isIncinerating) continue;
      const dCrate = distToIncin(crate.body.position);
      if (dCrate < 3.6) shouldOpenHatch = true;
      if (dCrate < 1.24 && crate.body.position.y < 2.1) {
        if (this.grabbed && this.grabbed.body.id === crate.body.id) {
          this.forceRelease(audio);
        }
        crate.isIncinerating = true;
        crate.respawnTimer = 3.2;
        crate.mesh.visible = false;
        crate.body.collisionResponse = false;
        crate.body.position.set(0, -18, 0);
        crate.body.velocity.set(0, 0, 0);
        this.furnaceFlare = 0.85;
        audio.playIncineratorBurn();
        particles.emitIncineratorFountain(
          new THREE.Vector3(this.incineratorPos.x, 1.55, this.incineratorPos.z),
          18,
        );
      }
    }

    // Playful thermal-updraft safety bounce if the player jumps directly into the 1200°C furnace!
    if (distToIncin(playerBody.position) < 1.1 && playerBody.position.y < 1.7) {
      playerBody.velocity.set(-5.8, 7.4, 5.2);
      audio.playLaunchPadBoing();
    }

    // Smoothly slide twin steel hatch doors fully clear of the furnace maw
    const targetOpen = shouldOpenHatch ? 1.0 : 0.0;
    this.hatchOpenAmount += (targetOpen - this.hatchOpenAmount) * Math.min(1, dt * 6.5);
    this.hatchLeft.position.x = -0.62 - this.hatchOpenAmount * 1.05;
    this.hatchRight.position.x = 0.62 + this.hatchOpenAmount * 1.05;

    // Flickering blazing furnace lighting & flare
    if (this.furnaceFlare > 0) this.furnaceFlare = Math.max(0, this.furnaceFlare - dt * 1.4);
    const fireFlicker = 1.0 + Math.sin(elapsed * 19) * 0.14 + Math.cos(elapsed * 31) * 0.09;
    this.incineratorLight.intensity = (10.5 + this.hatchOpenAmount * 8.5 + this.furnaceFlare * 20) * fireFlicker;
    this.furnaceCoreMat.emissiveIntensity = (2.8 + this.hatchOpenAmount * 1.6 + this.furnaceFlare * 3.0) * fireFlicker;

    // 2-second Boss respawn drop from the ceiling pneumatic chute ("咚！")
    if (boss.isIncinerated && this.bossRespawnTimer > 0) {
      this.bossRespawnTimer -= dt;
      if (this.bossRespawnTimer <= 0.65) {
        chamber.triggerRespawnChuteFlash();
      }
      if (this.bossRespawnTimer <= 0) {
        boss.respawnFromCeilingChute(chamber.respawnDropOrigin);
        audio.playRespawnPipeDrop();
        particles.emitImpactBurst(chamber.respawnDropOrigin, 12);
        this.events.onBossRespawned();
      }
    }
  }
}
