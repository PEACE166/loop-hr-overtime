import * as THREE from 'three';
import type { PortalColor } from '../types';

/**
 * First-person procedural 3D 【业务闭环传送枪】 (Aperture-inspired Portal Gun viewmodel)
 * plus a glowing world pickup stand placed on the overtime desk during the 15s intro.
 */
export class PortalGunViewModel {
  public readonly viewGroup = new THREE.Group();
  public readonly worldPickupGroup = new THREE.Group();

  private gunMeshGroup = new THREE.Group();
  private statusLightMat!: THREE.MeshStandardMaterial;
  private coreOrbMesh!: THREE.Mesh;
  private muzzleLight!: THREE.PointLight;
  private muzzleLocalPos = new THREE.Vector3(0.24, -0.17, -0.78);

  private pickupBeaconRing!: THREE.Mesh;
  private pickupGunModel!: THREE.Group;

  private isEquipped = false;
  private recoil = 0;
  private bobPhase = 0;
  private equipSlide = 1;
  private lastColor: PortalColor = 'blue';
  private gravityActive = false;

  constructor(camera: THREE.PerspectiveCamera, scene: THREE.Scene, pickupAnchor: THREE.Vector3) {
    // 1) First-person held viewmodel attached to camera (bottom-right)
    this.gunMeshGroup = this.createProceduralGunGeometry(true);
    this.viewGroup.position.set(0.32, -0.28, -0.58);
    this.viewGroup.rotation.set(0.03, -0.08, 0.02);
    this.viewGroup.add(this.gunMeshGroup);
    this.viewGroup.visible = false;
    camera.add(this.viewGroup);

    // 2) World pickup prop sitting on the overtime workstation desk during intro
    this.worldPickupGroup.position.copy(pickupAnchor);
    this.pickupGunModel = this.createProceduralGunGeometry(false);
    this.pickupGunModel.scale.setScalar(1.35);
    this.pickupGunModel.rotation.y = -Math.PI * 0.65;
    this.worldPickupGroup.add(this.pickupGunModel);

    // Holographic glowing pickup ring & vertical spotlight beacon
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x38d6f0,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    });
    this.pickupBeaconRing = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.44, 28), ringMat);
    this.pickupBeaconRing.rotation.x = -Math.PI / 2;
    this.pickupBeaconRing.position.y = -0.14;
    this.worldPickupGroup.add(this.pickupBeaconRing);

    const beamMat = new THREE.MeshBasicMaterial({
      color: 0x38d6f0,
      transparent: true,
      opacity: 0.12,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 2.2, 16, 1, true), beamMat);
    beam.position.y = 0.95;
    this.worldPickupGroup.add(beam);

    const pickupLight = new THREE.PointLight(0x36d4f0, 4.2, 4.5, 1.6);
    pickupLight.position.set(0, 0.42, 0);
    this.worldPickupGroup.add(pickupLight);

    scene.add(this.worldPickupGroup);
  }

  private createProceduralGunGeometry(isViewModel: boolean): THREE.Group {
    const g = new THREE.Group();

    const shellWhiteMat = new THREE.MeshStandardMaterial({
      color: 0xd9e1ea,
      roughness: 0.28,
      metalness: 0.25,
    });
    const darkMetalMat = new THREE.MeshStandardMaterial({
      color: 0x1a2029,
      roughness: 0.42,
      metalness: 0.72,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xaee8f8,
      transparent: true,
      opacity: 0.36,
      roughness: 0.1,
      metalness: 0.15,
    });

    const glowMat = new THREE.MeshStandardMaterial({
      color: 0x26bfff,
      emissive: new THREE.Color(0x1cb4ff),
      emissiveIntensity: 2.8,
      roughness: 0.2,
    });
    if (isViewModel) {
      this.statusLightMat = glowMat;
    }

    // Rear curved ergonomic Aperture chassis
    const rearBody = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.082, 0.28, 16), shellWhiteMat);
    rearBody.rotation.x = Math.PI / 2;
    rearBody.position.set(0, 0.01, 0.08);
    g.add(rearBody);

    // Dark core structural chassis barrel
    const barrelCore = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.062, 0.34, 14), darkMetalMat);
    barrelCore.rotation.x = Math.PI / 2;
    barrelCore.position.set(0, 0.0, -0.14);
    g.add(barrelCore);

    // Top arched white protective cowl with corporate stripe
    const topCowl = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.045, 0.26), shellWhiteMat);
    topCowl.position.set(0, 0.072, 0.02);
    g.add(topCowl);

    // Glass containment chamber + spinning glowing miniature energy core!
    const chamberGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.15, 12), glassMat);
    chamberGlass.rotation.x = Math.PI / 2;
    chamberGlass.position.set(0, 0.02, -0.16);
    g.add(chamberGlass);

    const coreOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.028, 0), glowMat);
    coreOrb.position.set(0, 0.02, -0.16);
    if (isViewModel) this.coreOrbMesh = coreOrb;
    g.add(coreOrb);

    // Glowing dorsal status strip indicating Blue / Orange last-fired portal!
    const statusBar = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.014, 0.14), glowMat);
    statusBar.position.set(0, 0.098, 0.02);
    g.add(statusBar);

    // Three signature angled Aperture front emitter claws!
    for (let i = 0; i < 3; i++) {
      const ang = (i / 3) * Math.PI * 2 + Math.PI / 6;
      const claw = new THREE.Group();
      claw.rotation.z = ang;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.068, 0.018), darkMetalMat);
      arm.position.set(0, 0.062, -0.32);
      arm.rotation.x = 0.42;
      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.014, 0.095), darkMetalMat);
      tip.position.set(0, 0.088, -0.375);
      const tipLed = new THREE.Mesh(new THREE.SphereGeometry(0.01, 8, 8), glowMat);
      tipLed.position.set(0, 0.088, -0.422);
      claw.add(arm, tip, tipLed);
      g.add(claw);
    }

    if (isViewModel) {
      this.muzzleLight = new THREE.PointLight(0x28b8ff, 0.6, 2.2, 2.0);
      this.muzzleLight.position.set(0, 0.02, -0.42);
      g.add(this.muzzleLight);
    }

    return g;
  }

  public getIsEquipped(): boolean {
    return this.isEquipped;
  }

  public equip(): void {
    if (this.isEquipped) return;
    this.isEquipped = true;
    this.worldPickupGroup.visible = false;
    this.viewGroup.visible = true;
    this.equipSlide = 1.0;
  }

  public setWorldPickupVisible(visible: boolean): void {
    if (!this.isEquipped) {
      this.worldPickupGroup.visible = visible;
    }
  }

  public triggerFireRecoil(color: PortalColor): void {
    this.lastColor = color;
    this.recoil = 1.0;
    const hex = color === 'blue' ? 0x1eb8ff : 0xff7a18;
    this.statusLightMat.color.setHex(hex);
    this.statusLightMat.emissive.setHex(hex);
    this.muzzleLight.color.setHex(hex);
    this.muzzleLight.intensity = 4.2;
  }

  public setGravityActive(active: boolean): void {
    this.gravityActive = active;
    if (active) {
      this.statusLightMat.color.setHex(0x66f0ff);
      this.statusLightMat.emissive.setHex(0x4ae8ff);
      this.muzzleLight.color.setHex(0x4ae8ff);
    } else {
      const hex = this.lastColor === 'blue' ? 0x1eb8ff : 0xff7a18;
      this.statusLightMat.color.setHex(hex);
      this.statusLightMat.emissive.setHex(hex);
      this.muzzleLight.color.setHex(hex);
    }
  }

  public getMuzzleWorldPosition(camera: THREE.Camera, target = new THREE.Vector3()): THREE.Vector3 {
    target.copy(this.muzzleLocalPos);
    return target.applyMatrix4(camera.matrixWorld);
  }

  public update(dt: number, elapsed: number, moveWeight: number): void {
    // Animate world pickup hover if not yet picked up
    if (!this.isEquipped && this.worldPickupGroup.visible) {
      this.pickupGunModel.position.y = Math.sin(elapsed * 2.8) * 0.06 + 0.08;
      this.pickupGunModel.rotation.y = elapsed * 0.9;
      const pulse = 1 + Math.sin(elapsed * 4.5) * 0.1;
      this.pickupBeaconRing.scale.setScalar(pulse);
    }

    if (!this.isEquipped) return;

    if (this.equipSlide > 0.001) {
      this.equipSlide = Math.max(0, this.equipSlide - dt * 3.4);
    }
    if (this.recoil > 0.001) {
      this.recoil = Math.max(0, this.recoil - dt * 6.5);
    }

    this.bobPhase += dt * (2.1 + moveWeight * 7.2);
    const swayX = Math.cos(this.bobPhase * 0.5) * (0.004 + moveWeight * 0.015);
    const swayY = Math.sin(this.bobPhase) * (0.003 + moveWeight * 0.013);

    const equipOffset = this.equipSlide * this.equipSlide * 0.34;
    const recoilZ = this.recoil * 0.11;
    const recoilPitch = this.recoil * 0.18;

    this.gunMeshGroup.position.set(swayX, swayY - equipOffset, recoilZ);
    this.gunMeshGroup.rotation.set(
      recoilPitch + (this.gravityActive ? Math.sin(elapsed * 24) * 0.012 : 0),
      0,
      this.gravityActive ? Math.cos(elapsed * 20) * 0.015 : 0,
    );

    // Spin inner glowing energy core faster during fire or gravity beam
    const spinSpeed = this.gravityActive ? 11 : 2.2 + this.recoil * 16;
    this.coreOrbMesh.rotation.x += dt * spinSpeed;
    this.coreOrbMesh.rotation.y += dt * spinSpeed * 1.3;

    const targetLight = this.gravityActive ? 2.4 + Math.sin(elapsed * 18) * 0.45 : 0.7 + this.recoil * 3.6;
    this.muzzleLight.intensity += (targetLight - this.muzzleLight.intensity) * Math.min(1, dt * 16);
  }
}
