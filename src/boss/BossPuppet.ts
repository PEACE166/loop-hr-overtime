import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import type { TuningParams } from '../types';
import { BossFaceCanvas } from './BossFaceCanvas';

/**
 * 2-axis second-order spring-damper oscillator used for anti-clipping pseudo-ragdoll appendages
 * (CRT monitor head, red necktie, suit arms, legs). Guaranteed never to explode or clip.
 */
class Spring2D {
  public x = 0;
  public z = 0;
  public vx = 0;
  public vz = 0;

  constructor(
    private stiffness: number,
    private damping: number,
    private maxAngle: number,
  ) {}

  public kick(ix: number, iz: number): void {
    this.vx += ix;
    this.vz += iz;
  }

  public step(dt: number, targetX = 0, targetZ = 0): void {
    const safeDt = Math.min(dt, 0.04);
    const ax = (targetX - this.x) * this.stiffness - this.vx * this.damping;
    const az = (targetZ - this.z) * this.stiffness - this.vz * this.damping;
    this.vx += ax * safeDt;
    this.vz += az * safeDt;
    this.x += this.vx * safeDt;
    this.z += this.vz * safeDt;

    // Soft clamp for clean silhouette stability
    if (this.x > this.maxAngle) { this.x = this.maxAngle; this.vx *= -0.3; }
    if (this.x < -this.maxAngle) { this.x = -this.maxAngle; this.vx *= -0.3; }
    if (this.z > this.maxAngle) { this.z = this.maxAngle; this.vz *= -0.3; }
    if (this.z < -this.maxAngle) { this.z = -this.maxAngle; this.vz *= -0.3; }
  }

  public reset(): void {
    this.x = 0;
    this.z = 0;
    this.vx = 0;
    this.vz = 0;
  }
}

/**
 * Stage 1 Boss: 【西装 CRT 电视头假人】(Suit CRT TV-Head Dummy)
 * - Physics architecture (PRD Section 3): Single ultra-stable cannon-es capsule rigid body
 *   (cylinder + top/bottom spheres) with self-righting punching-dummy balance.
 * - Visual rig: Low-poly tailored black suit, protruding beer belly, vivid red necktie,
 *   executive chest badge, heavy vintage CRT surveillance monitor head with blinking red REC lamp,
 *   and spring-damper limbs/tie/head reacting violently to shoves & gravity.
 */
export class BossPuppet {
  public readonly root = new THREE.Group();
  public readonly body: CANNON.Body;
  public readonly faceCanvas: BossFaceCanvas;

  private readonly spawnPos = new THREE.Vector3(0, 1.02, -0.4);

  // Spring-driven pivot groups
  private headPivot = new THREE.Group();
  private tiePivot = new THREE.Group();
  private leftArmPivot = new THREE.Group();
  private rightArmPivot = new THREE.Group();
  private leftLegPivot = new THREE.Group();
  private rightLegPivot = new THREE.Group();

  private recLampMat!: THREE.MeshStandardMaterial;
  private recLampLight!: THREE.PointLight;
  private crtScreenLight!: THREE.PointLight;
  private crtScreenMesh!: THREE.Mesh;

  private headSpring = new Spring2D(68, 5.2, 0.72);
  private tieSpring = new Spring2D(46, 3.6, 1.15);
  private leftArmSpring = new Spring2D(42, 4.0, 1.25);
  private rightArmSpring = new Spring2D(42, 4.0, 1.25);
  private legSpring = new Spring2D(58, 5.5, 0.65);

  private prevLinVel = new THREE.Vector3();
  private hitSquash = 0;
  private interactableMeshes: THREE.Object3D[] = [];

  // Stage 2 lifecycle & high-speed impact tracking
  public isPinnedInObservation = false;
  public isIncinerated = false;
  public portalCooldown = 0;
  public prevWorldPos = new THREE.Vector3(0, 1.02, -0.4);
  public preStepVel = new THREE.Vector3();
  private slamCooldown = 0;
  private screamCooldown = 0;
  private readonly normalMass = 24;

  constructor(
    scene: THREE.Scene,
    physicsWorld: CANNON.World,
    bossMaterial: CANNON.Material,
  ) {
    this.faceCanvas = new BossFaceCanvas();

    // 1) Bulletproof single-capsule cannon-es rigid body (zero multi-joint explosions!)
    const radius = 0.36;
    const cylHeight = 1.02;
    this.body = new CANNON.Body({
      mass: this.normalMass,
      material: bossMaterial,
      linearDamping: 0.34,
      angularDamping: 0.64,
    });

    this.body.addShape(new CANNON.Cylinder(radius, radius, cylHeight, 12), new CANNON.Vec3(0, 0, 0));
    this.body.addShape(new CANNON.Sphere(radius), new CANNON.Vec3(0, cylHeight / 2, 0));
    this.body.addShape(new CANNON.Sphere(radius), new CANNON.Vec3(0, -cylHeight / 2, 0));
    this.body.position.set(this.spawnPos.x, this.spawnPos.y, this.spawnPos.z);
    physicsWorld.addBody(this.body);

    // 2) Build procedural low-poly 3D Suit CRT Dummy rig
    this.buildProceduralMesh();
    scene.add(this.root);

    // Collect clickable meshes for shove/gravity raycasting
    this.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.userData.isBoss = true;
        this.interactableMeshes.push(obj);
      }
    });
  }

  /** Place Boss up inside the warm 2nd-floor Executive Observation Room during the 15s intro */
  public placeInObservationRoom(): void {
    this.isPinnedInObservation = true;
    this.isIncinerated = false;
    this.root.visible = true;
    this.body.type = CANNON.Body.KINEMATIC;
    this.body.mass = 0;
    this.body.updateMassProperties();
    this.body.collisionResponse = false;
    this.body.velocity.set(0, 0, 0);
    this.body.angularVelocity.set(0, 0, 0);
    this.body.position.set(-0.35, 4.78, -7.85);
    this.body.quaternion.set(0, 0, 0, 1);
    this.prevWorldPos.set(-0.35, 4.78, -7.85);
    this.preStepVel.set(0, 0, 0);
  }

  /** Release Boss from 2nd-floor Observation Room and hurl him crashing into the test chamber! */
  public releaseIntoChamber(pos: THREE.Vector3, velocity: THREE.Vector3): void {
    this.isPinnedInObservation = false;
    this.isIncinerated = false;
    this.root.visible = true;
    this.body.type = CANNON.Body.DYNAMIC;
    this.body.mass = this.normalMass;
    this.body.updateMassProperties();
    this.body.collisionResponse = true;
    this.body.position.set(pos.x, pos.y, pos.z);
    this.body.velocity.set(velocity.x, velocity.y, velocity.z);
    this.body.angularVelocity.set(2.4, (Math.random() - 0.5) * 4, -1.6);
    this.body.quaternion.set(0, 0, 0, 1);
    this.body.wakeUp();
    this.prevWorldPos.copy(pos);
    this.preStepVel.copy(velocity);
    this.headSpring.kick(-12, 8);
    this.tieSpring.kick(-16, 12);
    this.leftArmSpring.kick(-14, -14);
    this.rightArmSpring.kick(-14, 14);
  }

  /** Hide & suspend Boss physics while incinerated for 2 seconds */
  public setIncinerated(): void {
    this.isIncinerated = true;
    this.isPinnedInObservation = false;
    this.root.visible = false;
    this.body.type = CANNON.Body.KINEMATIC;
    this.body.mass = 0;
    this.body.updateMassProperties();
    this.body.collisionResponse = false;
    this.body.velocity.set(0, 0, 0);
    this.body.angularVelocity.set(0, 0, 0);
    this.body.position.set(0, -20, 0);
    this.preStepVel.set(0, 0, 0);
  }

  /** Drop a fresh Boss Dummy straight out of the ceiling pneumatic chute without self-cracking on landing! */
  public respawnFromCeilingChute(dropOrigin: THREE.Vector3): void {
    this.faceCanvas.clearDecals();
    this.headSpring.reset();
    this.tieSpring.reset();
    this.leftArmSpring.reset();
    this.rightArmSpring.reset();
    this.legSpring.reset();
    this.releaseIntoChamber(dropOrigin, new THREE.Vector3(0, -2.2, 0.35));
    this.portalCooldown = 0.45;
    this.slamCooldown = 1.05; // Prevent freshly spawned dummy from cracking his own CRT on drop touchdown
  }

  /** Sync state immediately after portal exit so portal transit never triggers a false floor/wall slam */
  public suppressSlamAfterPortal(): void {
    this.prevWorldPos.set(this.body.position.x, this.body.position.y, this.body.position.z);
    this.preStepVel.set(this.body.velocity.x, this.body.velocity.y, this.body.velocity.z);
    this.slamCooldown = Math.max(this.slamCooldown, 0.14);
  }

  /** Snapshot position & velocity right before physicsWorld.step for tunnel-proof portals & wall slam detection */
  public capturePreStepState(): void {
    this.prevWorldPos.set(this.body.position.x, this.body.position.y, this.body.position.z);
    this.preStepVel.set(this.body.velocity.x, this.body.velocity.y, this.body.velocity.z);
  }

  /**
   * Detects sudden high-speed deceleration (wall / floor / ceiling slam after portal or launch pad!).
   * Returns impact speed if a major slam occurred this frame, otherwise 0.
   */
  public consumeHighSpeedImpact(dt: number): number {
    if (this.slamCooldown > 0) this.slamCooldown = Math.max(0, this.slamCooldown - dt);
    if (this.screamCooldown > 0) this.screamCooldown = Math.max(0, this.screamCooldown - dt);
    if (this.portalCooldown > 0) this.portalCooldown = Math.max(0, this.portalCooldown - dt);

    if (this.isPinnedInObservation || this.isIncinerated || this.slamCooldown > 0) return 0;

    const curVel = new THREE.Vector3(this.body.velocity.x, this.body.velocity.y, this.body.velocity.z);
    const prevSpeed = this.preStepVel.length();
    const deltaV = curVel.distanceTo(this.preStepVel);

    // High-speed collision causes an abrupt velocity impulse change (>= 8.8 m/s) while traveling fast
    if (prevSpeed >= 9.0 && deltaV >= 8.2) {
      this.slamCooldown = 0.28;
      this.hitSquash = 1.0;
      this.headSpring.kick(-14, (Math.random() - 0.5) * 18);
      this.tieSpring.kick(-18, (Math.random() - 0.5) * 20);
      this.leftArmSpring.kick(-14, -15);
      this.rightArmSpring.kick(-14, 15);
      this.faceCanvas.addRandomImpactDecal();
      return prevSpeed;
    }
    return 0;
  }

  public canScreamNow(): boolean {
    if (this.screamCooldown > 0) return false;
    this.screamCooldown = 0.85;
    return true;
  }

  public getRaycastTargets(): THREE.Object3D[] {
    return this.interactableMeshes;
  }

  public getHeadWorldPosition(target = new THREE.Vector3()): THREE.Vector3 {
    this.headPivot.getWorldPosition(target);
    return target;
  }

  private buildProceduralMesh(): void {
    const suitMat = new THREE.MeshStandardMaterial({
      color: 0x171b22,
      roughness: 0.72,
      metalness: 0.08,
    });
    const suitLapelMat = new THREE.MeshStandardMaterial({
      color: 0x0e1116,
      roughness: 0.55,
      metalness: 0.14,
    });
    const shirtMat = new THREE.MeshStandardMaterial({
      color: 0xdce4ec,
      roughness: 0.78,
    });
    const tieMat = new THREE.MeshStandardMaterial({
      color: 0xc91e1a,
      emissive: new THREE.Color(0x2c0404),
      roughness: 0.48,
      metalness: 0.05,
    });
    const shoeMat = new THREE.MeshStandardMaterial({
      color: 0x0a0c0f,
      roughness: 0.25,
      metalness: 0.35,
    });
    const skinHandMat = new THREE.MeshStandardMaterial({
      color: 0xd8b194,
      roughness: 0.75,
    });
    const crtCasingMat = new THREE.MeshStandardMaterial({
      color: 0x454c56,
      roughness: 0.52,
      metalness: 0.35,
    });
    const crtBezelMat = new THREE.MeshStandardMaterial({
      color: 0x1b2028,
      roughness: 0.45,
      metalness: 0.45,
    });

    // Offset rig visually so capsule center (0) maps cleanly to torso waist (~0.9m above feet)
    const rigBase = new THREE.Group();
    rigBase.position.y = -0.87;
    this.root.add(rigBase);

    // --- LEGS (Spring-pivoted from hips at y = 0.78) ---
    const buildLeg = (pivot: THREE.Group, xOffset: number) => {
      pivot.position.set(xOffset, 0.78, 0);
      const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.72, 0.21), suitMat);
      thigh.position.y = -0.36;
      thigh.castShadow = true;
      pivot.add(thigh);

      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.32), shoeMat);
      shoe.position.set(0, -0.73, 0.06);
      shoe.castShadow = true;
      pivot.add(shoe);

      rigBase.add(pivot);
    };
    buildLeg(this.leftLegPivot, -0.15);
    buildLeg(this.rightLegPivot, 0.15);

    // --- TORSO: Black Suit Jacket + Subtle Protruding Beer Belly ---
    const torsoGroup = new THREE.Group();
    torsoGroup.position.set(0, 1.08, 0);
    rigBase.add(torsoGroup);

    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.64, 0.32), suitMat);
    chest.castShadow = true;
    chest.receiveShadow = true;
    torsoGroup.add(chest);

    // Signature slightly bulging executive beer belly protruding from front suit button
    const beerBelly = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 14), suitMat);
    beerBelly.scale.set(1.06, 0.92, 0.76);
    beerBelly.position.set(0, -0.11, 0.12);
    beerBelly.castShadow = true;
    torsoGroup.add(beerBelly);

    // Straining golden suit button right over the belly
    const button = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.022, 0.015, 10),
      new THREE.MeshStandardMaterial({ color: 0xc29b47, metalness: 0.75, roughness: 0.3 }),
    );
    button.rotation.x = Math.PI / 2;
    button.position.set(0, -0.06, 0.305);
    torsoGroup.add(button);

    // Crisp white V-neck dress shirt front
    const shirtFront = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.36, 0.04), shirtMat);
    shirtFront.position.set(0, 0.14, 0.155);
    torsoGroup.add(shirtFront);

    // Sculpted suit lapels flanking the shirt
    const lapelGeo = new THREE.BoxGeometry(0.12, 0.42, 0.055);
    const leftLapel = new THREE.Mesh(lapelGeo, suitLapelMat);
    leftLapel.position.set(-0.13, 0.14, 0.165);
    leftLapel.rotation.z = -0.18;
    const rightLapel = new THREE.Mesh(lapelGeo, suitLapelMat);
    rightLapel.position.set(0.13, 0.14, 0.165);
    rightLapel.rotation.z = 0.18;
    torsoGroup.add(leftLapel, rightLapel);

    // Executive Chest ID Badge (VP // LOOP HR)
    const badgeCanvas = document.createElement('canvas');
    badgeCanvas.width = 128;
    badgeCanvas.height = 160;
    const bctx = badgeCanvas.getContext('2d')!;
    bctx.fillStyle = '#e2e8f0';
    bctx.fillRect(0, 0, 128, 160);
    bctx.fillStyle = '#b91c1c';
    bctx.fillRect(0, 0, 128, 34);
    bctx.fillStyle = '#ffffff';
    bctx.font = '900 18px "JetBrains Mono", monospace';
    bctx.fillText('EXEC VP', 24, 24);
    bctx.fillStyle = '#2c3746';
    bctx.fillRect(26, 48, 76, 62);
    bctx.fillStyle = '#111827';
    bctx.font = '700 16px "JetBrains Mono", monospace';
    bctx.fillText('ID: 0001', 22, 134);
    bctx.fillText('FLOOR 39', 20, 152);
    const badgeTex = new THREE.CanvasTexture(badgeCanvas);
    badgeTex.colorSpace = THREE.SRGBColorSpace;

    const badge = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.13, 0.012),
      new THREE.MeshStandardMaterial({ map: badgeTex, roughness: 0.35 }),
    );
    badge.position.set(0.18, 0.14, 0.185);
    badge.rotation.z = -0.05;
    torsoGroup.add(badge);

    // --- VIVID RED NECKTIE (Spring pendulum hanging from collar!) ---
    this.tiePivot.position.set(0, 0.29, 0.195);
    const tieKnot = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.075, 0.045), tieMat);
    this.tiePivot.add(tieKnot);

    const tieBlade = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.42, 0.022), tieMat);
    tieBlade.position.set(0, -0.23, 0.01);
    this.tiePivot.add(tieBlade);

    const tieTip = new THREE.Mesh(new THREE.ConeGeometry(0.062, 0.09, 4), tieMat);
    tieTip.rotation.z = Math.PI;
    tieTip.rotation.y = Math.PI / 4;
    tieTip.position.set(0, -0.48, 0.01);
    this.tiePivot.add(tieTip);
    torsoGroup.add(this.tiePivot);

    // --- ARMS (Spring-driven at shoulders) ---
    const buildArm = (pivot: THREE.Group, xSide: number) => {
      pivot.position.set(xSide * 0.37, 1.32, 0);
      const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.58, 0.17), suitMat);
      sleeve.position.y = -0.27;
      sleeve.castShadow = true;
      pivot.add(sleeve);

      // White shirt cuff peek
      const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.05, 0.14), shirtMat);
      cuff.position.y = -0.57;
      pivot.add(cuff);

      // Blocky hand
      const hand = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.13, 0.12), skinHandMat);
      hand.position.y = -0.65;
      hand.castShadow = true;
      pivot.add(hand);

      rigBase.add(pivot);
    };
    buildArm(this.leftArmPivot, -1);
    buildArm(this.rightArmPivot, 1);

    // --- HEAVY RETRO CRT SURVEILLANCE MONITOR HEAD (Spring-pivoted neck) ---
    this.headPivot.position.set(0, 1.44, 0.02);
    rigBase.add(this.headPivot);

    // Industrial flexible neck stalk
    const neck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075, 0.095, 0.16, 10),
      new THREE.MeshStandardMaterial({ color: 0x20262e, roughness: 0.6, metalness: 0.65 }),
    );
    neck.position.y = 0.05;
    this.headPivot.add(neck);

    const crtGroup = new THREE.Group();
    crtGroup.position.set(0, 0.38, 0.02);
    this.headPivot.add(crtGroup);

    // Main chunky front CRT cabinet shell
    const crtFrontBox = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.56, 0.36), crtCasingMat);
    crtFrontBox.castShadow = true;
    crtFrontBox.receiveShadow = true;
    crtGroup.add(crtFrontBox);

    // Classic deep tapered cathode-ray tube rear housing
    const crtRearBox = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.42, 0.28), crtCasingMat);
    crtRearBox.position.set(0, 0.0, -0.28);
    crtRearBox.castShadow = true;
    crtGroup.add(crtRearBox);

    // Dark recessed front bezel surrounding the screen
    const bezelFrame = new THREE.Mesh(new THREE.BoxGeometry(0.61, 0.48, 0.04), crtBezelMat);
    bezelFrame.position.set(0, 0.015, 0.175);
    crtGroup.add(bezelFrame);

    // Glowing live CRT screen mapped with BossFaceCanvas dynamic texture!
    const screenMat = new THREE.MeshStandardMaterial({
      map: this.faceCanvas.texture,
      emissiveMap: this.faceCanvas.texture,
      emissive: new THREE.Color(0xcff3fa),
      emissiveIntensity: 0.92,
      roughness: 0.16,
      metalness: 0.08,
    });
    this.crtScreenMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.53, 0.41), screenMat);
    this.crtScreenMesh.position.set(0, 0.018, 0.199);
    crtGroup.add(this.crtScreenMesh);

    // Subtle cool cyan CRT spill light illuminating the red tie & nearby air!
    this.crtScreenLight = new THREE.PointLight(0x74d4e6, 2.2, 4.2, 1.8);
    this.crtScreenLight.position.set(0, 0.02, 0.38);
    crtGroup.add(this.crtScreenLight);

    // Bottom bezel mini power LED & rotary knobs
    const pwrLed = new THREE.Mesh(
      new THREE.BoxGeometry(0.032, 0.014, 0.014),
      new THREE.MeshBasicMaterial({ color: 0x3ef090 }),
    );
    pwrLed.position.set(0.24, -0.245, 0.184);
    crtGroup.add(pwrLed);

    for (let k = 0; k < 3; k++) {
      const tinyKnob = new THREE.Mesh(
        new THREE.CylinderGeometry(0.014, 0.014, 0.02, 8),
        crtBezelMat,
      );
      tinyKnob.rotation.x = Math.PI / 2;
      tinyKnob.position.set(-0.22 + k * 0.055, -0.245, 0.186);
      crtGroup.add(tinyKnob);
    }

    // Side cooling vent louvers
    for (const side of [-1, 1]) {
      for (let v = 0; v < 4; v++) {
        const vent = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.024, 0.24), crtBezelMat);
        vent.position.set(side * 0.345, -0.1 + v * 0.068, -0.02);
        crtGroup.add(vent);
      }
    }

    // --- TOP BLINKING RED REC TALLY LIGHT (PRD Section 3) ---
    const tallyBase = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.06, 0.04, 12), crtBezelMat);
    tallyBase.position.set(0, 0.3, 0.06);
    crtGroup.add(tallyBase);

    this.recLampMat = new THREE.MeshStandardMaterial({
      color: 0xff2820,
      emissive: new THREE.Color(0xff2218),
      emissiveIntensity: 3.4,
      roughness: 0.22,
    });
    const tallyDome = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 10), this.recLampMat);
    tallyDome.position.set(0, 0.335, 0.06);
    crtGroup.add(tallyDome);

    this.recLampLight = new THREE.PointLight(0xff261e, 1.5, 2.8, 2.0);
    this.recLampLight.position.set(0, 0.42, 0.06);
    crtGroup.add(this.recLampLight);

    // Subtle rooftop twin rabbit-ear telemetry antenna for retro CRT charm
    const antMat = new THREE.MeshStandardMaterial({ color: 0x8a95a3, metalness: 0.85, roughness: 0.25 });
    const antL = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.008, 0.28, 6), antMat);
    antL.position.set(-0.14, 0.4, -0.08);
    antL.rotation.z = 0.42;
    const antR = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.008, 0.28, 6), antMat);
    antR.position.set(0.14, 0.4, -0.08);
    antR.rotation.z = -0.42;
    crtGroup.add(antL, antR);
  }

  /**
   * Shove or impact the boss dummy to verify pseudo-ragdoll spring physics + CRT shatter/decals.
   */
  public shove(direction: THREE.Vector3, strength = 5.0, addDecal = true): void {
    const dir = direction.clone();
    dir.y = 0;
    if (dir.lengthSq() < 0.001) dir.set(0.15, 0, -1);
    dir.normalize();

    // Apply crisp cannon-es impulse so he staggers & reels back without getting stuck upside-down
    const horiz = Math.min(strength, 5.4) * 16;
    const impulse = new CANNON.Vec3(dir.x * horiz, 28 + Math.random() * 14, dir.z * horiz);
    const relPoint = new CANNON.Vec3(0, 0.28, 0);
    this.body.wakeUp();
    this.body.applyImpulse(impulse, relPoint);

    // Kick all pseudo-ragdoll springs violently so head, red tie & arms whip with inertia!
    this.headSpring.kick((Math.random() - 0.5) * 16 - 10.5, (Math.random() - 0.5) * 15);
    this.tieSpring.kick(-18, (Math.random() - 0.5) * 20);
    this.leftArmSpring.kick(-13, -15);
    this.rightArmSpring.kick(-13, 15);
    this.legSpring.kick(8.5, (Math.random() - 0.5) * 9);

    this.hitSquash = 1.0;

    if (addDecal) {
      this.faceCanvas.addRandomImpactDecal();
    }
  }

  public resetPosition(clearDecals = true): void {
    this.isPinnedInObservation = false;
    this.isIncinerated = false;
    this.root.visible = true;
    this.body.type = CANNON.Body.DYNAMIC;
    this.body.mass = this.normalMass;
    this.body.updateMassProperties();
    this.body.collisionResponse = true;
    this.body.position.set(this.spawnPos.x, this.spawnPos.y, this.spawnPos.z);
    this.body.velocity.set(0, 0, 0);
    this.body.angularVelocity.set(0, 0, 0);
    this.body.quaternion.set(0, 0, 0, 1);
    this.body.wakeUp();

    this.headSpring.reset();
    this.tieSpring.reset();
    this.leftArmSpring.reset();
    this.rightArmSpring.reset();
    this.legSpring.reset();
    this.prevLinVel.set(0, 0, 0);
    this.prevWorldPos.copy(this.spawnPos);
    this.hitSquash = 0;

    if (clearDecals) {
      this.faceCanvas.clearDecals();
    }
  }

  public update(
    dt: number,
    elapsed: number,
    speechAmplitude: number,
    params: TuningParams,
    playerPos: THREE.Vector3,
  ): void {
    const safeDt = Math.max(0.001, Math.min(dt, 0.05));

    if (this.isIncinerated) {
      return;
    }

    const pos = new THREE.Vector3(this.body.position.x, this.body.position.y, this.body.position.z);

    if (this.isPinnedInObservation) {
      // Looming downward gaze from inside the 2nd-floor Executive Observation Room
      this.root.position.copy(pos);
      const yawToPlayer = Math.atan2(playerPos.x - pos.x, playerPos.z - pos.z);
      this.root.quaternion.setFromEuler(new THREE.Euler(0, yawToPlayer, 0));

      const talkBob = speechAmplitude * 0.14 * Math.sin(elapsed * 22);
      this.headPivot.rotation.set(0.24 + talkBob, 0, Math.sin(elapsed * 1.4) * 0.03);
      this.tiePivot.rotation.set(0.04, 0, Math.sin(elapsed * 1.6) * 0.02);
      this.leftArmPivot.rotation.set(-0.22 - speechAmplitude * 0.28, 0, -0.14);
      this.rightArmPivot.rotation.set(-0.22 - speechAmplitude * 0.28, 0, 0.14);
      this.leftLegPivot.rotation.set(0, 0, 0);
      this.rightLegPivot.rotation.set(0, 0, 0);

      const recOn = Math.sin(elapsed * 4.8) > 0;
      this.recLampMat.emissiveIntensity = recOn ? 3.8 : 0.25;
      this.recLampLight.intensity = recOn ? 1.8 : 0.1;
      this.faceCanvas.render(safeDt, speechAmplitude, params.crtGlitch);
      this.crtScreenLight.intensity = 2.0 + speechAmplitude * 0.8;
      return;
    }

    // 1) Strong roly-poly executive dummy balance torque: reels wildly ~45 deg then springs upright!
    const bodyQuat = new THREE.Quaternion(
      this.body.quaternion.x,
      this.body.quaternion.y,
      this.body.quaternion.z,
      this.body.quaternion.w,
    );
    const localUp = new THREE.Vector3(0, 1, 0).applyQuaternion(bodyQuat);
    const worldUp = new THREE.Vector3(0, 1, 0);
    const tiltAngle = localUp.angleTo(worldUp);
    const tiltAxis = new THREE.Vector3().crossVectors(localUp, worldUp);

    if (tiltAxis.lengthSq() > 0.00001) {
      tiltAxis.normalize();
      const uprightStrength = 520 * tiltAngle * Math.min(1.4, 0.65 + params.gravityScale * 0.35);
      this.body.torque.x += tiltAxis.x * uprightStrength - this.body.angularVelocity.x * 42;
      this.body.torque.z += tiltAxis.z * uprightStrength - this.body.angularVelocity.z * 42;

      if (tiltAngle > 1.02) {
        const fixQuat = new THREE.Quaternion().setFromAxisAngle(tiltAxis, (tiltAngle - 1.02) * 0.5);
        bodyQuat.premultiply(fixQuat).normalize();
        this.body.quaternion.set(bodyQuat.x, bodyQuat.y, bodyQuat.z, bodyQuat.w);
      }
    }

    // Gently face toward the player when calm on the floor (creepy surveillance stare!)
    const toPlayer = new THREE.Vector3(playerPos.x - pos.x, 0, playerPos.z - pos.z);
    if (toPlayer.lengthSq() > 0.35 && this.body.velocity.length() < 2.2) {
      toPlayer.normalize();
      const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(bodyQuat);
      forward.y = 0;
      if (forward.lengthSq() > 0.01) {
        forward.normalize();
        const crossY = forward.x * toPlayer.z - forward.z * toPlayer.x;
        this.body.torque.y += -crossY * 32 - this.body.angularVelocity.y * 8;
      }
    }

    // 2) Sync Three.js root to cannon-es rigid body
    this.root.position.copy(pos);
    this.root.quaternion.copy(bodyQuat);

    // 3) Compute linear acceleration in boss-local space to drive pseudo-ragdoll springs!
    const curVel = new THREE.Vector3(this.body.velocity.x, this.body.velocity.y, this.body.velocity.z);
    const worldAccel = curVel.clone().sub(this.prevLinVel).divideScalar(safeDt);
    this.prevLinVel.copy(curVel);

    // Clamp spikes so springs stay juicy yet never glitch
    if (worldAccel.length() > 45) worldAccel.setLength(45);
    const localAccel = worldAccel.clone().applyQuaternion(bodyQuat.clone().invert());

    const invScale = 0.055;
    this.headSpring.kick(localAccel.z * invScale, -localAccel.x * invScale);
    this.tieSpring.kick(localAccel.z * 0.095 - Math.max(0, localAccel.y) * 0.05, -localAccel.x * 0.095);
    this.leftArmSpring.kick(localAccel.z * 0.075, -localAccel.x * 0.07 - Math.abs(localAccel.y) * 0.04);
    this.rightArmSpring.kick(localAccel.z * 0.075, -localAccel.x * 0.07 + Math.abs(localAccel.y) * 0.04);
    this.legSpring.kick(localAccel.z * 0.04, -localAccel.x * 0.04);

    // Subtle idle breathing / CRT glitch micro-twitch & speech bobbing
    const glitchTwitchX = params.crtGlitch > 0.15 && Math.random() < params.crtGlitch * 0.16
      ? (Math.random() - 0.5) * params.crtGlitch * 0.22
      : 0;
    const glitchTwitchZ = params.crtGlitch > 0.15 && Math.random() < params.crtGlitch * 0.16
      ? (Math.random() - 0.5) * params.crtGlitch * 0.22
      : 0;

    const talkBob = speechAmplitude * 0.14 * Math.sin(elapsed * 22);
    this.headSpring.step(safeDt, Math.sin(elapsed * 1.4) * 0.03 + talkBob + glitchTwitchX, glitchTwitchZ);
    this.tieSpring.step(safeDt, 0.04 + Math.sin(elapsed * 2.1) * 0.025, Math.cos(elapsed * 1.7) * 0.02);
    this.leftArmSpring.step(safeDt, Math.sin(elapsed * 1.5) * 0.04 - speechAmplitude * 0.18, -0.08 - speechAmplitude * 0.12);
    this.rightArmSpring.step(safeDt, -Math.sin(elapsed * 1.5) * 0.04 - speechAmplitude * 0.18, 0.08 + speechAmplitude * 0.12);
    this.legSpring.step(safeDt, 0, 0);

    // Apply spring rotations to joints
    this.headPivot.rotation.set(this.headSpring.x, 0, this.headSpring.z);
    this.tiePivot.rotation.set(this.tieSpring.x, 0, this.tieSpring.z);
    this.leftArmPivot.rotation.set(this.leftArmSpring.x, 0, this.leftArmSpring.z);
    this.rightArmPivot.rotation.set(this.rightArmSpring.x, 0, this.rightArmSpring.z);
    this.leftLegPivot.rotation.set(this.legSpring.x, 0, this.legSpring.z);
    this.rightLegPivot.rotation.set(-this.legSpring.x * 0.7, 0, this.legSpring.z);

    // Subtle squash-stretch bounce on fresh shove impact + CRT glitch warp
    if (this.hitSquash > 0.001) {
      this.hitSquash = Math.max(0, this.hitSquash - safeDt * 4.2);
    }
    const warpJitter = params.crtGlitch > 0.45 && Math.random() < params.crtGlitch * 0.2
      ? (Math.random() - 0.5) * 0.06 * params.crtGlitch
      : 0;
    const sx = 1 + this.hitSquash * 0.12 + warpJitter;
    const sy = 1 - this.hitSquash * 0.1 - warpJitter;
    this.headPivot.scale.set(sx, sy, 1);

    // 4) Blinking red REC tally light atop CRT monitor
    const recOn = Math.sin(elapsed * 4.8) > 0;
    this.recLampMat.emissiveIntensity = recOn ? 3.8 : 0.25;
    this.recLampLight.intensity = recOn ? 1.8 : 0.1;

    // 5) Update live 2D Canvas CRT texture (cut-jaw + glitch + decals)
    this.faceCanvas.render(safeDt, speechAmplitude, params.crtGlitch);
    this.crtScreenLight.intensity = 1.9 + speechAmplitude * 0.8 + (Math.random() - 0.5) * params.crtGlitch * 0.7;
    void this.crtScreenMesh;
  }
}
