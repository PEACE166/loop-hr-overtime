import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import type { TuningParams } from '../types';
import type { AmbientAudioEngine } from '../audio/AmbientAudioEngine';
import {
  createBonusLieGraffitiTexture,
  createChamberPlaqueTexture,
  createChamberSignTexture,
  createCorporateBannerTexture,
  createHazardStripeTexture,
  createModularWallTextures,
  createReflectiveFloorTextures,
  createSkyscraperWindowTexture,
  createTestPadTexture,
  createUrgentCrateTexture,
  createWorkstationScreenTexture,
  LedClockCanvas,
  RainGlassCanvas,
} from './ProceduralTextures';

export const CHAMBER_DIM = {
  width: 16,
  depth: 14,
  height: 7.4,
  halfW: 8,
  halfD: 7,
};

export interface PhysicsCrate {
  id: string;
  mesh: THREE.Mesh;
  body: CANNON.Body;
  spawnPos: THREE.Vector3;
  isIncinerating: boolean;
  respawnTimer: number;
}

interface GlassShard {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  life: number;
}

/**
 * Stage 2 Enriched 38th-Floor Late-Night Portal-Inspired Test Chamber:
 * - Dense corporate overtime storytelling: glowing PPT+BSOD workstation desk, steaming half-full coffee mug,
 *   withered potted pothos plant, 5 physics-interactive "紧急需求 / 996" crates, hanging black server cables
 * - Industrial Portal guidance: CHAMBER 0996 plaque, glowing floor light strips & black/yellow hazard lines,
 *   suffocating red-white corporate brainwashing banners
 * - Enhanced red-lit Easter Egg graffiti ("THE BONUS IS A LIE / 年终奖是个谎言") behind loose wall panel
 * - Upgraded 2nd-floor Executive Observation Room with executive leather chair, tall floor lamp & shatterable glass
 * - Ceiling pneumatic respawn drop chute for fresh Boss Dummies
 */
export class TestChamberScene {
  public readonly group = new THREE.Group();
  public readonly loosePanelMesh: THREE.Mesh;
  public readonly portalableSurfaces: THREE.Mesh[] = [];
  public readonly observationPortalTargets: THREE.Mesh[] = [];
  public readonly crates: PhysicsCrate[] = [];
  public readonly gunPickupAnchor = new THREE.Vector3(5.2, 0.98, 2.75);
  public readonly respawnDropOrigin = new THREE.Vector3(0, 5.85, -2.55);

  private rainGlass = new RainGlassCanvas();
  private ledClock = new LedClockCanvas();

  private ambientLight!: THREE.HemisphereLight;
  private centralLight!: THREE.SpotLight;
  private centralFillLight!: THREE.PointLight;
  private centralTubeMat!: THREE.MeshStandardMaterial;
  private lightConeMat!: THREE.MeshBasicMaterial;
  private obsLight!: THREE.PointLight;
  private obsGlowMat!: THREE.MeshStandardMaterial;
  private clockLight!: THREE.PointLight;
  private windowCoolLight!: THREE.DirectionalLight;
  private easterEggLight!: THREE.PointLight;
  private respawnChuteRingMat!: THREE.MeshStandardMaterial;
  private respawnChuteFlash = 0;

  private obsGlassPane!: THREE.Mesh;
  private obsGlassShattered = false;
  private glassShards: GlassShard[] = [];
  private coffeeSteamParticles: Array<{ mesh: THREE.Mesh; phase: number; baseX: number; baseZ: number }> = [];
  private guideStripMaterials: THREE.MeshStandardMaterial[] = [];

  private aviationBeacons: THREE.MeshBasicMaterial[] = [];
  private exteriorRainGeo!: THREE.BufferGeometry;

  private flickerTimer = 2.4;
  private flickerDuration = 0;
  private clockRedrawAccum = 0;
  private loosePanelOpened = false;
  private loosePanelOffset = 0;

  constructor(
    scene: THREE.Scene,
    renderer: THREE.WebGLRenderer,
    physicsWorld: CANNON.World,
    groundMaterial: CANNON.Material,
    crateMaterial: CANNON.Material,
  ) {
    scene.add(this.group);

    scene.background = new THREE.Color(0x04070e);
    scene.fog = new THREE.FogExp2(0x070b13, 0.022);

    this.buildProceduralEnvMap(scene, renderer);
    this.buildFloorAndCeiling(physicsWorld, groundMaterial);
    this.buildModularWalls(physicsWorld, groundMaterial);
    this.loosePanelMesh = this.buildEasterEggLoosePanel();
    this.buildCeilingFluorescents();
    this.buildCeilingRespawnChute();
    this.buildRainyWindowAndCityscape();
    this.buildExecutiveObservationRoom();
    this.buildLedClockSignageAndBanners();
    this.buildFloorGuidanceStrips();
    this.buildOvertimeWorkstationAndProps(physicsWorld, groundMaterial);
    this.buildHangingServerCables();
    this.buildPhysicsCrates(physicsWorld, crateMaterial);
    this.buildLighting();
  }

  private buildProceduralEnvMap(scene: THREE.Scene, renderer: THREE.WebGLRenderer): void {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x0a0f18);

    const topStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(5, 1.5),
      new THREE.MeshBasicMaterial({ color: 0xc2e6f7, side: THREE.DoubleSide }),
    );
    topStrip.position.set(0, 5, 0);
    topStrip.rotation.x = Math.PI / 2;
    envScene.add(topStrip);

    const obsGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(7, 2.5),
      new THREE.MeshBasicMaterial({ color: 0xffa83c, side: THREE.DoubleSide }),
    );
    obsGlow.position.set(0, 3.2, -6);
    envScene.add(obsGlow);

    const redGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(3, 1.2),
      new THREE.MeshBasicMaterial({ color: 0xe02820, side: THREE.DoubleSide }),
    );
    redGlow.position.set(6, 3.0, -0.8);
    redGlow.rotation.y = -Math.PI / 2;
    envScene.add(redGlow);

    const winGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(9, 5),
      new THREE.MeshBasicMaterial({ color: 0x1a304d, side: THREE.DoubleSide }),
    );
    winGlow.position.set(-6, 2.5, 0);
    winGlow.rotation.y = Math.PI / 2;
    envScene.add(winGlow);

    const envRT = pmrem.fromScene(envScene, 0.04);
    scene.environment = envRT.texture;
    pmrem.dispose();
  }

  private markPortalable(mesh: THREE.Mesh, surfaceKind: 'wall' | 'floor' | 'ceiling' | 'obs'): void {
    mesh.userData.portalable = true;
    mesh.userData.surfaceKind = surfaceKind;
    if (surfaceKind === 'obs') {
      this.observationPortalTargets.push(mesh);
    } else {
      this.portalableSurfaces.push(mesh);
    }
  }

  private buildFloorAndCeiling(physicsWorld: CANNON.World, groundMat: CANNON.Material): void {
    const { width, depth, height } = CHAMBER_DIM;

    const floorTex = createReflectiveFloorTextures();
    const floorMaterial = new THREE.MeshStandardMaterial({
      map: floorTex.map,
      roughnessMap: floorTex.roughnessMap,
      bumpMap: floorTex.bumpMap,
      bumpScale: 0.016,
      roughness: 0.4,
      metalness: 0.22,
      envMapIntensity: 1.12,
    });
    const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), floorMaterial);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.receiveShadow = true;
    this.markPortalable(floorMesh, 'floor');
    this.group.add(floorMesh);

    const padTex = createTestPadTexture();
    const padMesh = new THREE.Mesh(
      new THREE.CircleGeometry(2.05, 48),
      new THREE.MeshStandardMaterial({
        map: padTex,
        transparent: true,
        roughness: 0.44,
        metalness: 0.25,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
    );
    padMesh.rotation.x = -Math.PI / 2;
    padMesh.position.set(0, 0.008, -0.4);
    padMesh.receiveShadow = true;
    this.group.add(padMesh);

    const ceilingTex = createModularWallTextures('dark');
    ceilingTex.map.repeat.set(8, 7);
    ceilingTex.roughnessMap.repeat.set(8, 7);
    ceilingTex.bumpMap.repeat.set(8, 7);

    const ceilingMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(width, depth),
      new THREE.MeshStandardMaterial({
        map: ceilingTex.map,
        roughnessMap: ceilingTex.roughnessMap,
        bumpMap: ceilingTex.bumpMap,
        bumpScale: 0.02,
        roughness: 0.82,
        metalness: 0.16,
      }),
    );
    ceilingMesh.rotation.x = Math.PI / 2;
    ceilingMesh.position.y = height;
    this.markPortalable(ceilingMesh, 'ceiling');
    this.group.add(ceilingMesh);

    const floorBody = new CANNON.Body({ mass: 0, material: groundMat });
    floorBody.addShape(new CANNON.Plane());
    floorBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    physicsWorld.addBody(floorBody);

    const ceilingBody = new CANNON.Body({ mass: 0, material: groundMat });
    ceilingBody.addShape(new CANNON.Plane());
    ceilingBody.position.set(0, height, 0);
    ceilingBody.quaternion.setFromEuler(Math.PI / 2, 0, 0);
    physicsWorld.addBody(ceilingBody);
  }

  private buildModularWalls(physicsWorld: CANNON.World, wallMat: CANNON.Material): void {
    const { width, depth, height, halfW, halfD } = CHAMBER_DIM;
    const darkTex = createModularWallTextures('dark');
    const lightTex = createModularWallTextures('light');

    const makeWallMat = (texSet: ReturnType<typeof createModularWallTextures>, rx: number, ry: number) => {
      const m = texSet.map.clone();
      m.needsUpdate = true;
      m.repeat.set(rx, ry);
      const r = texSet.roughnessMap.clone();
      r.needsUpdate = true;
      r.repeat.set(rx, ry);
      const b = texSet.bumpMap.clone();
      b.needsUpdate = true;
      b.repeat.set(rx, ry);

      return new THREE.MeshStandardMaterial({
        map: m,
        roughnessMap: r,
        bumpMap: b,
        bumpScale: 0.03,
        roughness: 0.68,
        metalness: 0.14,
      });
    };

    const lowerH = 2.6;
    const upperH = height - lowerH;

    // 1) +X Wall (Right wall)
    const rightLower = new THREE.Mesh(new THREE.PlaneGeometry(depth, lowerH), makeWallMat(darkTex, 7, 1.3));
    rightLower.position.set(halfW, lowerH / 2, 0);
    rightLower.rotation.y = -Math.PI / 2;
    rightLower.receiveShadow = true;
    this.markPortalable(rightLower, 'wall');
    this.group.add(rightLower);

    const rightUpper = new THREE.Mesh(new THREE.PlaneGeometry(depth, upperH), makeWallMat(lightTex, 7, 2.4));
    rightUpper.position.set(halfW, lowerH + upperH / 2, 0);
    rightUpper.rotation.y = -Math.PI / 2;
    rightUpper.receiveShadow = true;
    this.markPortalable(rightUpper, 'wall');
    this.group.add(rightUpper);

    // 2) +Z Wall (Back wall behind player spawn)
    const backLower = new THREE.Mesh(new THREE.PlaneGeometry(width, lowerH), makeWallMat(darkTex, 8, 1.3));
    backLower.position.set(0, lowerH / 2, halfD);
    backLower.rotation.y = Math.PI;
    backLower.receiveShadow = true;
    this.markPortalable(backLower, 'wall');
    this.group.add(backLower);

    const backUpper = new THREE.Mesh(new THREE.PlaneGeometry(width, upperH), makeWallMat(lightTex, 8, 2.4));
    backUpper.position.set(0, lowerH + upperH / 2, halfD);
    backUpper.rotation.y = Math.PI;
    backUpper.receiveShadow = true;
    this.markPortalable(backUpper, 'wall');
    this.group.add(backUpper);

    // 3) -Z Wall (Front wall beneath & flanking 2nd-floor observation bay)
    const frontLowerDark = new THREE.Mesh(new THREE.PlaneGeometry(width, lowerH), makeWallMat(darkTex, 8, 1.3));
    frontLowerDark.position.set(0, lowerH / 2, -halfD);
    frontLowerDark.receiveShadow = true;
    this.markPortalable(frontLowerDark, 'wall');
    this.group.add(frontLowerDark);

    const frontMidLight = new THREE.Mesh(new THREE.PlaneGeometry(width, 3.8 - lowerH), makeWallMat(lightTex, 8, 0.6));
    frontMidLight.position.set(0, lowerH + (3.8 - lowerH) / 2, -halfD);
    frontMidLight.receiveShadow = true;
    this.markPortalable(frontMidLight, 'wall');
    this.group.add(frontMidLight);

    const frontTop = new THREE.Mesh(new THREE.PlaneGeometry(width, height - 6.3), makeWallMat(darkTex, 8, 0.55));
    frontTop.position.set(0, 6.3 + (height - 6.3) / 2, -halfD);
    this.group.add(frontTop);

    const pierW = halfW - 4.2;
    const pierH = 6.3 - 3.8;
    const leftPier = new THREE.Mesh(new THREE.PlaneGeometry(pierW, pierH), makeWallMat(lightTex, 1.9, 1.25));
    leftPier.position.set(-halfW + pierW / 2, 3.8 + pierH / 2, -halfD);
    this.markPortalable(leftPier, 'wall');
    this.group.add(leftPier);

    const rightPier = new THREE.Mesh(new THREE.PlaneGeometry(pierW, pierH), makeWallMat(lightTex, 1.9, 1.25));
    rightPier.position.set(halfW - pierW / 2, 3.8 + pierH / 2, -halfD);
    this.markPortalable(rightPier, 'wall');
    this.group.add(rightPier);

    // 4) -X Wall framing around giant floor-to-ceiling rainy window
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x161c24, roughness: 0.52, metalness: 0.55 });
    const sill = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.45, depth), frameMat);
    sill.position.set(-halfW + 0.08, 0.225, 0);
    this.group.add(sill);

    const header = new THREE.Mesh(new THREE.BoxGeometry(0.32, height - 6.8, depth), frameMat);
    header.position.set(-halfW + 0.08, 6.8 + (height - 6.8) / 2, 0);
    this.group.add(header);

    const colDepth = halfD - 5.8;
    const colNorth = new THREE.Mesh(new THREE.BoxGeometry(0.36, height, colDepth), frameMat);
    colNorth.position.set(-halfW + 0.1, height / 2, -halfD + colDepth / 2);
    this.group.add(colNorth);

    const colSouth = new THREE.Mesh(new THREE.BoxGeometry(0.36, height, colDepth), frameMat);
    colSouth.position.set(-halfW + 0.1, height / 2, halfD - colDepth / 2);
    this.group.add(colSouth);

    // Architectural baseboard cable trays
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x0e131a, roughness: 0.48, metalness: 0.65 });
    const trimRight = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, depth), trimMat);
    trimRight.position.set(halfW - 0.07, 0.09, 0);
    this.group.add(trimRight);

    const trimFront = new THREE.Mesh(new THREE.BoxGeometry(width, 0.18, 0.14), trimMat);
    trimFront.position.set(0, 0.09, -halfD + 0.07);
    this.group.add(trimFront);

    const trimBack = new THREE.Mesh(new THREE.BoxGeometry(width, 0.18, 0.14), trimMat);
    trimBack.position.set(0, 0.09, halfD - 0.07);
    this.group.add(trimBack);

    // Static physics wall colliders
    const addWallPlane = (pos: [number, number, number], euler: [number, number, number]) => {
      const body = new CANNON.Body({ mass: 0, material: wallMat });
      body.addShape(new CANNON.Plane());
      body.position.set(pos[0], pos[1], pos[2]);
      body.quaternion.setFromEuler(euler[0], euler[1], euler[2]);
      physicsWorld.addBody(body);
    };

    addWallPlane([0, 0, -halfD + 0.12], [0, 0, 0]);
    addWallPlane([0, 0, halfD - 0.12], [0, Math.PI, 0]);
    addWallPlane([-halfW + 0.24, 0, 0], [0, Math.PI / 2, 0]);
    addWallPlane([halfW - 0.12, 0, 0], [0, -Math.PI / 2, 0]);
  }

  /**
   * Enhanced PRD Section 2 Easter Egg:
   * Loose wall panel on +X wall (z = -1.5, clear of Incinerator) hiding dark-red scrawled graffiti
   * "THE BONUS IS A LIE / 年终奖是个谎言" with subtle eerie crimson backlight!
   */
  private buildEasterEggLoosePanel(): THREE.Mesh {
    const halfW = CHAMBER_DIM.halfW;
    const zCenter = -1.55;
    const graffitiTex = createBonusLieGraffitiTexture();

    const backing = new THREE.Mesh(
      new THREE.PlaneGeometry(1.8, 1.12),
      new THREE.MeshStandardMaterial({
        map: graffitiTex,
        roughness: 0.88,
        metalness: 0.05,
        emissiveMap: graffitiTex,
        emissive: new THREE.Color(0x9e1c18),
        emissiveIntensity: 0.58,
      }),
    );
    backing.position.set(halfW - 0.015, 1.38, zCenter);
    backing.rotation.y = -Math.PI / 2;
    this.group.add(backing);

    // Dim eerie dark-red fill light illuminating the hidden graffiti cavity
    this.easterEggLight = new THREE.PointLight(0xcc1e18, 1.6, 3.8, 1.8);
    this.easterEggLight.position.set(halfW - 0.55, 1.4, zCenter);
    this.group.add(this.easterEggLight);

    const darkTex = createModularWallTextures('dark');
    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 1.18, 1.88),
      new THREE.MeshStandardMaterial({
        map: darkTex.map,
        roughness: 0.65,
        metalness: 0.22,
      }),
    );
    panel.position.set(halfW - 0.11, 1.36, zCenter + 0.42);
    panel.rotation.x = 0.065;
    panel.rotation.y = 0.07;
    panel.name = 'loose-easter-egg-panel';
    panel.castShadow = true;
    this.group.add(panel);

    return panel;
  }

  public toggleEasterEggPanel(): void {
    this.loosePanelOpened = !this.loosePanelOpened;
  }

  public forceOpenEasterEggPanel(): void {
    this.loosePanelOpened = true;
  }

  private buildCeilingFluorescents(): void {
    const ceilingY = CHAMBER_DIM.height - 0.04;
    const housingMat = new THREE.MeshStandardMaterial({ color: 0x161c24, roughness: 0.58, metalness: 0.58 });
    const deadTubeMat = new THREE.MeshStandardMaterial({ color: 0x262d36, roughness: 0.4, metalness: 0.1 });

    this.centralTubeMat = new THREE.MeshStandardMaterial({
      color: 0xeaf8ff,
      emissive: new THREE.Color(0xc6e9fa),
      emissiveIntensity: 3.2,
      roughness: 0.2,
    });

    const positions: Array<[number, number, boolean]> = [
      [-4.2, -3.6, false],
      [0.0, -3.6, false],
      [4.2, -3.6, false],
      [-4.2, 0.2, false],
      [0.0, -0.3, true],
      [4.2, 0.2, false],
      [-4.2, 4.0, false],
      [0.0, 4.0, false],
      [4.2, 4.0, false],
    ];

    for (const [fx, fz, isActive] of positions) {
      const fixture = new THREE.Group();
      fixture.position.set(fx, ceilingY, fz);

      const frame = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.1, 0.78), housingMat);
      fixture.add(frame);

      for (const offsetZ of [-0.15, 0.15]) {
        const tube = new THREE.Mesh(
          new THREE.CylinderGeometry(0.032, 0.032, 2.08, 10),
          isActive ? this.centralTubeMat : deadTubeMat,
        );
        tube.rotation.z = Math.PI / 2;
        tube.position.set(0, -0.055, offsetZ);
        fixture.add(tube);
      }

      this.group.add(fixture);
    }

    const coneCanvas = document.createElement('canvas');
    coneCanvas.width = 64;
    coneCanvas.height = 256;
    const cctx = coneCanvas.getContext('2d')!;
    const cgrad = cctx.createLinearGradient(0, 0, 0, 256);
    cgrad.addColorStop(0.0, 'rgba(185, 236, 255, 0.78)');
    cgrad.addColorStop(0.32, 'rgba(160, 218, 244, 0.34)');
    cgrad.addColorStop(0.72, 'rgba(140, 200, 232, 0.09)');
    cgrad.addColorStop(1.0, 'rgba(140, 200, 232, 0.0)');
    cctx.fillStyle = cgrad;
    cctx.fillRect(0, 0, 64, 256);
    const coneTex = new THREE.CanvasTexture(coneCanvas);

    this.lightConeMat = new THREE.MeshBasicMaterial({
      color: 0xa9def4,
      alphaMap: coneTex,
      transparent: true,
      opacity: 0.068,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(2.9, 6.7, 32, 1, true), this.lightConeMat);
    cone.position.set(0, ceilingY - 3.4, -0.3);
    this.group.add(cone);
  }

  /**
   * Ceiling Aperture-style pneumatic boss replacement drop chute mounted flush to ceiling
   * and positioned cleanly off the central light axis at (0, 7.06, -2.55).
   */
  private buildCeilingRespawnChute(): void {
    const chute = new THREE.Group();
    chute.position.set(0, CHAMBER_DIM.height - 0.34, -2.55);

    const metalMat = new THREE.MeshStandardMaterial({
      color: 0x262e38,
      roughness: 0.45,
      metalness: 0.72,
    });
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.82, 0.68, 20, 1, true), metalMat);
    chute.add(collar);

    const flange = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.08, 10, 24), metalMat);
    flange.rotation.x = Math.PI / 2;
    flange.position.y = -0.32;
    chute.add(flange);

    this.respawnChuteRingMat = new THREE.MeshStandardMaterial({
      color: 0x6ec6cf,
      emissive: new THREE.Color(0x3ba8b8),
      emissiveIntensity: 0.9,
      roughness: 0.3,
    });
    const glowRing = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.032, 8, 24), this.respawnChuteRingMat);
    glowRing.rotation.x = Math.PI / 2;
    glowRing.position.y = -0.34;
    chute.add(glowRing);

    this.group.add(chute);
  }

  public triggerRespawnChuteFlash(): void {
    this.respawnChuteFlash = 1.4;
  }

  private buildRainyWindowAndCityscape(): void {
    const halfW = CHAMBER_DIM.halfW;
    const winW = 11.6;
    const winH = 6.35;
    const winCenterY = 0.45 + winH / 2;

    const mullionMat = new THREE.MeshStandardMaterial({ color: 0x10151c, roughness: 0.4, metalness: 0.72 });
    for (let z = -5.8; z <= 5.81; z += 2.32) {
      const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.16, winH, 0.09), mullionMat);
      vBar.position.set(-halfW + 0.05, winCenterY, z);
      this.group.add(vBar);
    }
    for (const hY of [2.45, 4.65]) {
      const hBar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, winW), mullionMat);
      hBar.position.set(-halfW + 0.05, hY, 0);
      this.group.add(hBar);
    }

    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xa4d2f0,
      map: this.rainGlass.texture,
      alphaMap: this.rainGlass.texture,
      transparent: true,
      opacity: 0.95,
      roughness: 0.12,
      metalness: 0.05,
      emissive: new THREE.Color(0x3a6486),
      emissiveIntensity: 0.85,
      depthWrite: false,
    });
    const rainGlassPane = new THREE.Mesh(new THREE.PlaneGeometry(winW, winH), glassMat);
    rainGlassPane.position.set(-halfW - 0.02, winCenterY, 0);
    rainGlassPane.rotation.y = Math.PI / 2;
    this.group.add(rainGlassPane);

    const tintPane = new THREE.Mesh(
      new THREE.PlaneGeometry(winW, winH),
      new THREE.MeshPhysicalMaterial({
        color: 0x102033,
        transparent: true,
        opacity: 0.24,
        roughness: 0.08,
        metalness: 0.15,
        depthWrite: false,
      }),
    );
    tintPane.position.set(-halfW - 0.06, winCenterY, 0);
    tintPane.rotation.y = Math.PI / 2;
    this.group.add(tintPane);

    const skyCanvas = document.createElement('canvas');
    skyCanvas.width = 64;
    skyCanvas.height = 512;
    const sctx = skyCanvas.getContext('2d')!;
    const skyGrad = sctx.createLinearGradient(0, 0, 0, 512);
    skyGrad.addColorStop(0.0, '#02040a');
    skyGrad.addColorStop(0.45, '#070f1d');
    skyGrad.addColorStop(0.78, '#0f1c31');
    skyGrad.addColorStop(1.0, '#16243a');
    sctx.fillStyle = skyGrad;
    sctx.fillRect(0, 0, 64, 512);
    const skyTex = new THREE.CanvasTexture(skyCanvas);
    skyTex.colorSpace = THREE.SRGBColorSpace;

    const skyBackdrop = new THREE.Mesh(
      new THREE.PlaneGeometry(140, 88),
      new THREE.MeshBasicMaterial({ map: skyTex, fog: false }),
    );
    skyBackdrop.position.set(-halfW - 58, 12, 0);
    skyBackdrop.rotation.y = Math.PI / 2;
    this.group.add(skyBackdrop);

    const towerSpecs = [
      { x: -24, z: -18, w: 6.5, d: 6.5, h: 48, topY: 16, seed: 11, beacon: true },
      { x: -28, z: -7, w: 7.2, d: 5.8, h: 40, topY: 8, seed: 23, beacon: false },
      { x: -22, z: 5.5, w: 5.4, d: 5.4, h: 44, topY: 12, seed: 37, beacon: true },
      { x: -30, z: 16, w: 8.0, d: 7.0, h: 52, topY: 19, seed: 51, beacon: true },
      { x: -38, z: -12, w: 9.0, d: 8.0, h: 56, topY: 22, seed: 67, beacon: true },
      { x: -42, z: 1.5, w: 8.5, d: 8.5, h: 45, topY: 11, seed: 83, beacon: false },
      { x: -36, z: 11, w: 6.8, d: 6.8, h: 38, topY: 6, seed: 97, beacon: false },
      { x: -48, z: -22, w: 10, d: 9.0, h: 60, topY: 25, seed: 113, beacon: true },
      { x: -48, z: 22, w: 11, d: 9.0, h: 54, topY: 20, seed: 131, beacon: false },
    ];

    for (const spec of towerSpecs) {
      const winTex = createSkyscraperWindowTexture(spec.seed);
      const bldg = new THREE.Mesh(
        new THREE.BoxGeometry(spec.d, spec.h, spec.w),
        new THREE.MeshBasicMaterial({ map: winTex, fog: true }),
      );
      bldg.position.set(spec.x, spec.topY - spec.h / 2, spec.z);
      this.group.add(bldg);

      if (spec.beacon) {
        const spire = new THREE.Mesh(
          new THREE.CylinderGeometry(0.06, 0.14, 3.6, 6),
          new THREE.MeshBasicMaterial({ color: 0x0b1019 }),
        );
        spire.position.set(spec.x, spec.topY + 1.8, spec.z);
        this.group.add(spire);

        const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff2620, fog: false });
        this.aviationBeacons.push(beaconMat);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), beaconMat);
        bulb.position.set(spec.x, spec.topY + 3.65, spec.z);
        this.group.add(bulb);
      }
    }

    const count = 420;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = -halfW - 1.2 - Math.random() * 14;
      positions[i * 3 + 1] = Math.random() * 14 - 2;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 20;
    }
    this.exteriorRainGeo = new THREE.BufferGeometry();
    this.exteriorRainGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const rainPoints = new THREE.Points(
      this.exteriorRainGeo,
      new THREE.PointsMaterial({
        color: 0x9ec6e6,
        size: 0.085,
        transparent: true,
        opacity: 0.44,
        depthWrite: false,
      }),
    );
    this.group.add(rainPoints);
  }

  /**
   * Upgraded 2nd-Floor Executive Glass Observation Room:
   * Features warm amber backlit walls, high-back executive leather chair, tall standing floor lamp,
   * executive mahogany desk, glowing monitor, and shatterable glass bay front!
   */
  private buildExecutiveObservationRoom(): void {
    const halfD = CHAMBER_DIM.halfD;
    const obsGroup = new THREE.Group();
    obsGroup.position.set(0, 3.8, -halfD);
    this.group.add(obsGroup);

    const bayW = 8.4;
    const bayH = 2.5;
    const bayD = 3.2;

    this.obsGlowMat = new THREE.MeshStandardMaterial({
      color: 0xf7b96b,
      emissive: new THREE.Color(0xd67c1c),
      emissiveIntensity: 1.15,
      roughness: 0.72,
    });

    const woodTrimMat = new THREE.MeshStandardMaterial({ color: 0x3b2314, roughness: 0.55, metalness: 0.1 });

    const obsBack = new THREE.Mesh(new THREE.PlaneGeometry(bayW, bayH), this.obsGlowMat);
    obsBack.position.set(0, bayH / 2, -bayD);
    this.markPortalable(obsBack, 'obs');
    obsGroup.add(obsBack);

    const obsLeft = new THREE.Mesh(new THREE.PlaneGeometry(bayD, bayH), this.obsGlowMat);
    obsLeft.position.set(-bayW / 2, bayH / 2, -bayD / 2);
    obsLeft.rotation.y = Math.PI / 2;
    this.markPortalable(obsLeft, 'obs');
    obsGroup.add(obsLeft);

    const obsRight = new THREE.Mesh(new THREE.PlaneGeometry(bayD, bayH), this.obsGlowMat);
    obsRight.position.set(bayW / 2, bayH / 2, -bayD / 2);
    obsRight.rotation.y = -Math.PI / 2;
    this.markPortalable(obsRight, 'obs');
    obsGroup.add(obsRight);

    const obsFloor = new THREE.Mesh(new THREE.PlaneGeometry(bayW, bayD), woodTrimMat);
    obsFloor.position.set(0, 0.01, -bayD / 2);
    obsFloor.rotation.x = -Math.PI / 2;
    obsGroup.add(obsFloor);

    const obsCeiling = new THREE.Mesh(
      new THREE.PlaneGeometry(bayW, bayD),
      new THREE.MeshBasicMaterial({ color: 0xffd592 }),
    );
    obsCeiling.position.set(0, bayH - 0.01, -bayD / 2);
    obsCeiling.rotation.x = Math.PI / 2;
    obsGroup.add(obsCeiling);

    // Rich silhouetted executive furniture inside observation deck
    const darkLeatherMat = new THREE.MeshStandardMaterial({ color: 0x16110e, roughness: 0.45, metalness: 0.15 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0x9c7b3c, roughness: 0.35, metalness: 0.75 });

    // Executive mahogany desk (shifted right so Boss CRT puppet can stand front-center!)
    const desk = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.74, 0.95), darkLeatherMat);
    desk.position.set(1.65, 0.37, -1.35);
    obsGroup.add(desk);

    const execMonitor = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.42, 0.06), darkLeatherMat);
    execMonitor.position.set(2.35, 1.0, -1.15);
    execMonitor.rotation.y = -0.35;
    obsGroup.add(execMonitor);

    // High-back executive leather swivel chair (distinct silhouette!)
    const execChair = new THREE.Group();
    execChair.position.set(1.5, 0, -2.18);
    execChair.rotation.y = 0.25;
    const chairPedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.35, 0.42, 8), brassMat);
    chairPedestal.position.y = 0.21;
    const chairSeat = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.14, 0.62), darkLeatherMat);
    chairSeat.position.y = 0.48;
    const chairBack = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.98, 0.14), darkLeatherMat);
    chairBack.position.set(0, 1.02, -0.26);
    chairBack.rotation.x = -0.1;
    const chairHeadrest = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.24, 0.16), darkLeatherMat);
    chairHeadrest.position.set(0, 1.56, -0.3);
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.48), darkLeatherMat);
    armL.position.set(-0.34, 0.66, -0.02);
    const armR = armL.clone();
    armR.position.x = 0.34;
    execChair.add(chairPedestal, chairSeat, chairBack, chairHeadrest, armL, armR);
    obsGroup.add(execChair);

    // Tall standing floor lamp casting warm amber executive luxury silhouette on left side
    const floorLamp = new THREE.Group();
    floorLamp.position.set(-2.75, 0, -1.9);
    const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.06, 12), brassMat);
    lampBase.position.y = 0.03;
    const lampPole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 1.72, 8), brassMat);
    lampPole.position.y = 0.89;
    const lampShade = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.36, 0.42, 14, 1, true),
      new THREE.MeshStandardMaterial({
        color: 0xffdf9e,
        emissive: new THREE.Color(0xffb84d),
        emissiveIntensity: 1.8,
        side: THREE.DoubleSide,
      }),
    );
    lampShade.position.y = 1.84;
    floorLamp.add(lampBase, lampPole, lampShade);
    obsGroup.add(floorLamp);

    // Steel observation bay framing & shatterable tinted glass
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x161b22, roughness: 0.45, metalness: 0.72 });

    const ledge = new THREE.Mesh(new THREE.BoxGeometry(bayW + 0.36, 0.22, 0.55), steelMat);
    ledge.position.set(0, -0.05, 0.16);
    obsGroup.add(ledge);

    const overhang = new THREE.Mesh(new THREE.BoxGeometry(bayW + 0.36, 0.22, 0.72), steelMat);
    overhang.position.set(0, bayH + 0.05, 0.28);
    obsGroup.add(overhang);

    const obsGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0xffd59e,
      transparent: true,
      opacity: 0.24,
      roughness: 0.1,
      metalness: 0.2,
      side: THREE.DoubleSide,
    });
    this.obsGlassPane = new THREE.Mesh(new THREE.PlaneGeometry(bayW, bayH + 0.12), obsGlassMat);
    this.obsGlassPane.position.set(0, bayH / 2, 0.2);
    this.obsGlassPane.rotation.x = 0.095;
    this.markPortalable(this.obsGlassPane, 'obs');
    obsGroup.add(this.obsGlassPane);

    for (const mx of [-bayW / 2, -bayW / 6, bayW / 6, bayW / 2]) {
      const divider = new THREE.Mesh(new THREE.BoxGeometry(0.12, bayH + 0.18, 0.14), steelMat);
      divider.position.set(mx, bayH / 2, 0.2);
      divider.rotation.x = 0.095;
      obsGroup.add(divider);
    }

    const labelCanvas = document.createElement('canvas');
    labelCanvas.width = 512;
    labelCanvas.height = 64;
    const lctx = labelCanvas.getContext('2d')!;
    lctx.fillStyle = '#11161d';
    lctx.fillRect(0, 0, 512, 64);
    lctx.fillStyle = '#e89d38';
    lctx.font = '700 22px "JetBrains Mono", monospace';
    lctx.textAlign = 'center';
    lctx.fillText('EXECUTIVE OBSERVATION DECK // LVL 39', 256, 40);
    const labelTex = new THREE.CanvasTexture(labelCanvas);
    labelTex.colorSpace = THREE.SRGBColorSpace;
    const plaque = new THREE.Mesh(
      new THREE.PlaneGeometry(2.8, 0.34),
      new THREE.MeshStandardMaterial({ map: labelTex, roughness: 0.5, emissive: new THREE.Color(0x4a2d0a) }),
    );
    plaque.position.set(0, -0.36, 0.02);
    obsGroup.add(plaque);
  }

  /** Shatters the 2nd-floor observation bay glass into flying sparkling shards! */
  public shatterObservationGlass(): void {
    if (this.obsGlassShattered) return;
    this.obsGlassShattered = true;
    this.obsGlassPane.visible = false;

    const shardMat = new THREE.MeshPhysicalMaterial({
      color: 0xffe4b8,
      transparent: true,
      opacity: 0.62,
      roughness: 0.1,
      metalness: 0.25,
      side: THREE.DoubleSide,
    });

    for (let i = 0; i < 36; i++) {
      const w = 0.18 + Math.random() * 0.34;
      const h = 0.18 + Math.random() * 0.38;
      const shard = new THREE.Mesh(new THREE.PlaneGeometry(w, h), shardMat);
      shard.position.set(
        (Math.random() - 0.5) * 6.5,
        4.1 + Math.random() * 2.1,
        -CHAMBER_DIM.halfD + 0.35,
      );
      shard.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      this.group.add(shard);
      this.glassShards.push({
        mesh: shard,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 4.5,
          1.2 + Math.random() * 2.8,
          2.8 + Math.random() * 4.2,
        ),
        rotVel: new THREE.Vector3(
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14,
        ),
        life: 2.8 + Math.random() * 1.4,
      });
    }
  }

  /**
   * Giant Red LED Wall Clock + Portal Chamber Signboard + CHAMBER 0996 Plaque
   * + Suffocating Red-White Corporate Brainwashing Banners!
   */
  private buildLedClockSignageAndBanners(): void {
    const halfW = CHAMBER_DIM.halfW;
    const halfD = CHAMBER_DIM.halfD;

    const bezelMat = new THREE.MeshStandardMaterial({ color: 0x0d1015, roughness: 0.45, metalness: 0.65 });

    // 1) Giant Red LED Clock (+X wall)
    const clockGroup = new THREE.Group();
    clockGroup.position.set(halfW - 0.12, 4.95, -0.9);
    clockGroup.rotation.y = -Math.PI / 2;
    const housing = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.48, 0.24), bezelMat);
    clockGroup.add(housing);
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(4.12, 1.24),
      new THREE.MeshBasicMaterial({ map: this.ledClock.texture }),
    );
    screen.position.z = 0.128;
    clockGroup.add(screen);
    this.group.add(clockGroup);

    // 2) Portal-style Glowing Chamber Indicator Signboard (+X wall, front-right)
    const signTex = createChamberSignTexture();
    const signGroup = new THREE.Group();
    signGroup.position.set(halfW - 0.09, 2.55, 3.65);
    signGroup.rotation.y = -Math.PI / 2;
    signGroup.add(new THREE.Mesh(new THREE.BoxGeometry(1.66, 2.42, 0.14), bezelMat));
    const signFace = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 2.26),
      new THREE.MeshStandardMaterial({
        map: signTex,
        emissiveMap: signTex,
        emissive: new THREE.Color(0x9bc0d1),
        emissiveIntensity: 0.52,
        roughness: 0.35,
      }),
    );
    signFace.position.z = 0.078;
    signGroup.add(signFace);
    this.group.add(signGroup);

    // 3) CHAMBER 0996 Industrial Plaque (-Z wall left pier)
    const plaqueTex = createChamberPlaqueTexture();
    const chamberPlaque = new THREE.Mesh(
      new THREE.PlaneGeometry(2.55, 0.72),
      new THREE.MeshStandardMaterial({
        map: plaqueTex,
        emissiveMap: plaqueTex,
        emissive: new THREE.Color(0x6ec6cf),
        emissiveIntensity: 0.32,
        roughness: 0.42,
      }),
    );
    chamberPlaque.position.set(-5.95, 5.05, -halfD + 0.03);
    this.group.add(chamberPlaque);

    // 4) Red-background White-text Corporate Brainwashing Banners!
    const bannerFrontTex = createCorporateBannerTexture(
      '赋能 · 闭环 · 抓手',
      'EMPOWERMENT · CLOSED LOOP · ALIGNMENT AT ALL COSTS',
    );
    const bannerFront = new THREE.Mesh(
      new THREE.PlaneGeometry(4.6, 1.12),
      new THREE.MeshStandardMaterial({
        map: bannerFrontTex,
        emissiveMap: bannerFrontTex,
        emissive: new THREE.Color(0xd8ccc6),
        emissiveIntensity: 0.28,
        roughness: 0.78,
      }),
    );
    bannerFront.position.set(0, 2.38, -halfD + 0.03);
    this.group.add(bannerFront);

    const bannerBackTex = createCorporateBannerTexture(
      '把公司当家 · 奋斗者不问归期',
      'LOOP HR CULTURE // 996 IS A VOLUNTARY PRIVILEGE',
    );
    const bannerBack = new THREE.Mesh(
      new THREE.PlaneGeometry(6.2, 1.48),
      new THREE.MeshStandardMaterial({
        map: bannerBackTex,
        emissiveMap: bannerBackTex,
        emissive: new THREE.Color(0xd8ccc6),
        emissiveIntensity: 0.28,
        roughness: 0.78,
      }),
    );
    bannerBack.position.set(0, 4.45, halfD - 0.03);
    bannerBack.rotation.y = Math.PI;
    this.group.add(bannerBack);

    const bannerVertTex = createCorporateBannerTexture('主动加班是福报', 'CHAMBER 0996', true);
    const bannerVert = new THREE.Mesh(
      new THREE.PlaneGeometry(0.92, 2.3),
      new THREE.MeshStandardMaterial({
        map: bannerVertTex,
        emissiveMap: bannerVertTex,
        emissive: new THREE.Color(0xd8ccc6),
        emissiveIntensity: 0.26,
        roughness: 0.8,
      }),
    );
    bannerVert.position.set(halfW - 0.03, 2.35, 5.75);
    bannerVert.rotation.y = -Math.PI / 2;
    this.group.add(bannerVert);
  }

  /**
   * Portal-style glowing floor guidance LED light strips & black/yellow industrial hazard stripes
   * (non-overlapping corners & staggered Y elevation eliminate Z-fighting).
   */
  private buildFloorGuidanceStrips(): void {
    const addStripSegment = (
      x1: number,
      z1: number,
      x2: number,
      z2: number,
      colorHex: number,
      yElev = 0.015,
      width = 0.085,
    ) => {
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      const mat = new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: new THREE.Color(colorHex),
        emissiveIntensity: 1.5,
        roughness: 0.25,
      });
      this.guideStripMaterials.push(mat);

      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, len), mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.rotation.z = -Math.atan2(dx, dz);
      mesh.position.set((x1 + x2) / 2, yElev, (z1 + z2) / 2);
      this.group.add(mesh);
    };

    // Cyan-amber route: Center test pad -> Launch Pad (-4.2, 2.2) without corner overlap
    addStripSegment(-1.85, 0.5, -4.16, 0.5, 0x3ecae0, 0.015);
    addStripSegment(-4.2, 0.54, -4.2, 1.25, 0xe89e34, 0.017);

    // Crimson-orange route: Center test pad -> HR Incinerator (5.4, -4.7) cleanly above hazard line
    addStripSegment(1.85, -1.1, 5.36, -1.1, 0xe85a2a, 0.015);
    addStripSegment(5.4, -1.14, 5.4, -3.55, 0xff3b24, 0.017);

    // Cyan route: Center test pad -> Overtime Desk (Portal Gun Pickup at 5.2, 2.75)
    addStripSegment(1.65, 1.2, 4.1, 2.75, 0x4ad2e8, 0.015);

    const hazardTex = createHazardStripeTexture();
    hazardTex.repeat.set(6, 1);
    const hazardMat = new THREE.MeshStandardMaterial({
      map: hazardTex,
      roughness: 0.65,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });

    const frontHazard = new THREE.Mesh(new THREE.PlaneGeometry(7.8, 0.26), hazardMat);
    frontHazard.rotation.x = -Math.PI / 2;
    frontHazard.position.set(0, 0.01, -CHAMBER_DIM.halfD + 0.58);
    this.group.add(frontHazard);

    const incinHazardTex = createHazardStripeTexture();
    incinHazardTex.repeat.set(3, 1);
    const incinHazard = new THREE.Mesh(
      new THREE.PlaneGeometry(3.1, 0.24),
      new THREE.MeshStandardMaterial({ map: incinHazardTex, roughness: 0.6 }),
    );
    incinHazard.rotation.x = -Math.PI / 2;
    incinHazard.position.set(5.4, 0.01, -3.1);
    this.group.add(incinHazard);
  }

  private buildOvertimeWorkstationAndProps(physicsWorld: CANNON.World, staticMat: CANNON.Material): void {
    const deskGroup = new THREE.Group();
    deskGroup.position.set(5.35, 0, 2.75);
    this.group.add(deskGroup);

    const metalMat = new THREE.MeshStandardMaterial({ color: 0x1e252e, roughness: 0.45, metalness: 0.65 });
    const topMat = new THREE.MeshStandardMaterial({ color: 0x2f3640, roughness: 0.58, metalness: 0.15 });

    const tabletop = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.07, 2.15), topMat);
    tabletop.position.set(0, 0.76, 0);
    tabletop.castShadow = true;
    tabletop.receiveShadow = true;
    deskGroup.add(tabletop);

    for (const lx of [-0.5, 0.5]) {
      for (const lz of [-0.95, 0.95]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.74, 0.06), metalMat);
        leg.position.set(lx, 0.37, lz);
        leg.castShadow = true;
        deskGroup.add(leg);
      }
    }

    const tower = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.48, 0.22), metalMat);
    tower.position.set(0.2, 0.24, 0.68);
    deskGroup.add(tower);
    const towerLed = new THREE.Mesh(
      new THREE.BoxGeometry(0.015, 0.015, 0.015),
      new THREE.MeshBasicMaterial({ color: 0x3bf095 }),
    );
    towerLed.position.set(-0.03, 0.41, 0.68);
    deskGroup.add(towerLed);

    const screenTex = createWorkstationScreenTexture();
    const monStand = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.16), metalMat);
    monStand.position.set(0.28, 0.89, -0.45);
    deskGroup.add(monStand);

    const monFrame = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.48, 0.78), metalMat);
    monFrame.position.set(0.24, 1.12, -0.45);
    monFrame.rotation.y = 0.12;
    monFrame.castShadow = true;
    deskGroup.add(monFrame);

    const monScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.72, 0.42),
      new THREE.MeshStandardMaterial({
        map: screenTex,
        emissiveMap: screenTex,
        emissive: new THREE.Color(0x9ac8ff),
        emissiveIntensity: 0.95,
        roughness: 0.2,
      }),
    );
    monScreen.position.set(0.21, 1.12, -0.45);
    monScreen.rotation.y = -Math.PI / 2 + 0.12;
    deskGroup.add(monScreen);

    const monLight = new THREE.PointLight(0x4c94ff, 2.8, 4.8, 1.7);
    monLight.position.set(4.85, 1.25, 2.3);
    this.group.add(monLight);

    const kb = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.025, 0.44),
      new THREE.MeshStandardMaterial({ color: 0x141920, roughness: 0.5 }),
    );
    kb.position.set(-0.14, 0.808, -0.42);
    deskGroup.add(kb);

    const mouse = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.024, 0.065), metalMat);
    mouse.position.set(-0.14, 0.806, -0.05);
    deskGroup.add(mouse);

    const mugGroup = new THREE.Group();
    mugGroup.position.set(-0.18, 0.795, 0.56);
    const mugCup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.052, 0.048, 0.11, 14, 1, true),
      new THREE.MeshStandardMaterial({ color: 0xd9dee5, roughness: 0.3, side: THREE.DoubleSide }),
    );
    mugCup.position.y = 0.055;
    const mugCoffee = new THREE.Mesh(
      new THREE.CircleGeometry(0.047, 12),
      new THREE.MeshStandardMaterial({ color: 0x221208, roughness: 0.15 }),
    );
    mugCoffee.rotation.x = -Math.PI / 2;
    mugCoffee.position.y = 0.055;
    const mugHandle = new THREE.Mesh(
      new THREE.TorusGeometry(0.032, 0.008, 6, 12, Math.PI),
      new THREE.MeshStandardMaterial({ color: 0xd9dee5, roughness: 0.3 }),
    );
    mugHandle.rotation.z = -Math.PI / 2;
    mugHandle.position.set(0.052, 0.055, 0);
    mugGroup.add(mugCup, mugCoffee, mugHandle);
    deskGroup.add(mugGroup);

    const steamMat = new THREE.MeshBasicMaterial({
      color: 0xdbe9f5,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
    });
    for (let i = 0; i < 4; i++) {
      const wisp = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6), steamMat);
      wisp.position.set(5.17, 0.92 + i * 0.09, 3.31);
      this.group.add(wisp);
      this.coffeeSteamParticles.push({ mesh: wisp, phase: i * 1.55, baseX: 5.17, baseZ: 3.31 });
    }

    const chair = new THREE.Group();
    chair.position.set(3.98, 0, 2.38);
    chair.rotation.y = 0.55;
    const chairMat = new THREE.MeshStandardMaterial({ color: 0x161b22, roughness: 0.65 });
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.08, 0.52), chairMat);
    seat.position.y = 0.46;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.42, 8), metalMat);
    stem.position.y = 0.24;
    const baseCross1 = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.04, 0.06), metalMat);
    baseCross1.position.y = 0.05;
    const baseCross2 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.58), metalMat);
    baseCross2.position.y = 0.05;
    const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.66, 0.07), chairMat);
    backrest.position.set(0, 0.82, -0.24);
    backrest.rotation.x = -0.12;
    chair.add(seat, stem, baseCross1, baseCross2, backrest);
    this.group.add(chair);

    // Static colliders for desk, office chair, and corner pothos pot so nothing clips through them!
    const deskBody = new CANNON.Body({ mass: 0, material: staticMat });
    deskBody.addShape(new CANNON.Box(new CANNON.Vec3(0.62, 0.42, 1.12)));
    deskBody.position.set(5.35, 0.42, 2.75);
    physicsWorld.addBody(deskBody);

    const chairBody = new CANNON.Body({ mass: 0, material: staticMat });
    chairBody.addShape(new CANNON.Cylinder(0.32, 0.32, 0.95, 8));
    chairBody.position.set(3.98, 0.48, 2.38);
    physicsWorld.addBody(chairBody);

    const plantGroup = new THREE.Group();
    plantGroup.position.set(6.95, 0, 5.55);
    const potMat = new THREE.MeshStandardMaterial({ color: 0x5c4a3e, roughness: 0.78 });
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.2, 0.42, 12), potMat);
    pot.position.y = 0.21;
    pot.castShadow = true;
    const soil = new THREE.Mesh(
      new THREE.CircleGeometry(0.25, 12),
      new THREE.MeshStandardMaterial({ color: 0x241912, roughness: 0.95 }),
    );
    soil.rotation.x = -Math.PI / 2;
    soil.position.y = 0.415;
    plantGroup.add(pot, soil);

    const healthyLeafMat = new THREE.MeshStandardMaterial({ color: 0x3b6e3c, roughness: 0.7, side: THREE.DoubleSide });
    const wiltedLeafMat = new THREE.MeshStandardMaterial({ color: 0x8f7a32, roughness: 0.82, side: THREE.DoubleSide });
    const dryLeafMat = new THREE.MeshStandardMaterial({ color: 0x5e4524, roughness: 0.9, side: THREE.DoubleSide });
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x3b4d2b, roughness: 0.8 });

    for (let i = 0; i < 11; i++) {
      const angle = (i / 11) * Math.PI * 2 + (i % 2) * 0.2;
      const droop = i % 3 === 0 ? 0.25 : 0.42 + (i % 4) * 0.08;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.4, 0),
        new THREE.Vector3(Math.cos(angle) * 0.16, 0.62 + (i % 3) * 0.1, Math.sin(angle) * 0.16),
        new THREE.Vector3(Math.cos(angle) * 0.36, 0.66 - droop, Math.sin(angle) * 0.36),
      ]);
      const stemMesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 6, 0.011, 5, false), stemMat);
      plantGroup.add(stemMesh);

      const leafMat = i % 3 === 0 ? healthyLeafMat : i % 3 === 1 ? wiltedLeafMat : dryLeafMat;
      const leaf = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.18), leafMat);
      const tip = curve.getPoint(1);
      leaf.position.copy(tip);
      leaf.rotation.set(0.65 + (i % 3) * 0.25, angle, 0.3);
      plantGroup.add(leaf);
    }
    this.group.add(plantGroup);

    const potBody = new CANNON.Body({ mass: 0, material: staticMat });
    potBody.addShape(new CANNON.Cylinder(0.32, 0.26, 0.65, 8));
    potBody.position.set(6.95, 0.33, 5.55);
    physicsWorld.addBody(potBody);
  }

  /**
   * Swooping black server-room cable bundles draped across ceiling corners & down conduits
   */
  private buildHangingServerCables(): void {
    const cableMat = new THREE.MeshStandardMaterial({ color: 0x0b0d11, roughness: 0.45, metalness: 0.35 });
    const { halfW, halfD, height } = CHAMBER_DIM;

    const cablePaths: Array<Array<[number, number, number]>> = [
      // Swooping overhead bundle from +X wall toward observation room (-Z)
      [[halfW - 0.15, height - 0.3, 1.2], [5.8, height - 1.25, -2.5], [3.6, height - 0.9, -halfD + 0.35]],
      [[halfW - 0.15, height - 0.45, 1.4], [5.9, height - 1.55, -2.4], [3.8, height - 1.05, -halfD + 0.35]],
      // Left-front ceiling corner drape above rainy window
      [[-halfW + 0.4, height - 0.25, -2.2], [-5.9, height - 1.35, -4.6], [-4.2, height - 0.8, -halfD + 0.3]],
      [[-halfW + 0.4, height - 0.38, -2.0], [-5.7, height - 1.6, -4.5], [-4.0, height - 0.95, -halfD + 0.3]],
      // Back-right server drop running down behind workstation
      [[halfW - 0.2, height - 0.2, 4.8], [halfW - 0.45, height - 1.6, 4.5], [halfW - 0.22, 2.2, 4.4], [halfW - 0.22, 0.1, 4.3]],
      [[halfW - 0.2, height - 0.2, 5.0], [halfW - 0.52, height - 1.9, 4.8], [halfW - 0.25, 2.0, 4.7], [halfW - 0.25, 0.1, 4.6]],
    ];

    for (const pts of cablePaths) {
      const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 18, 0.034, 6, false), cableMat);
      this.group.add(tube);
    }
  }

  /**
   * 5 dynamic physics crates ("紧急需求" cardboard boxes + "996 核心需求方块")
   * Can be knocked over, grabbed with E gravity beam, launched through portals, or incinerated!
   */
  private buildPhysicsCrates(physicsWorld: CANNON.World, crateMat: CANNON.Material): void {
    const tex0 = createUrgentCrateTexture(0);
    const tex1 = createUrgentCrateTexture(1);
    const tex2 = createUrgentCrateTexture(2);

    const specs: Array<{ pos: [number, number, number]; rotY: number; size: number; variant: 0 | 1 | 2 }> = [
      // Tilted stacked "紧急需求" file boxes near overtime desk
      { pos: [6.45, 0.36, 0.85], rotY: 0.14, size: 0.68, variant: 0 },
      { pos: [6.52, 1.06, 0.82], rotY: -0.22, size: 0.64, variant: 1 },
      { pos: [5.65, 0.34, 0.48], rotY: 0.45, size: 0.62, variant: 0 },
      // Aperture-style weighted "996 核心需求方块" cubes near left-back chamber
      { pos: [-5.3, 0.38, -3.5], rotY: 0.28, size: 0.72, variant: 2 },
      { pos: [-4.45, 0.38, -4.3], rotY: -0.35, size: 0.72, variant: 2 },
    ];

    specs.forEach((spec, idx) => {
      const tex = spec.variant === 0 ? tex0 : spec.variant === 1 ? tex1 : tex2;
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        roughness: spec.variant === 2 ? 0.42 : 0.84,
        metalness: spec.variant === 2 ? 0.42 : 0.04,
      });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(spec.size, spec.size, spec.size), mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
      mesh.rotation.y = spec.rotY;
      mesh.userData.grabbableCrateId = `crate-${idx}`;
      this.group.add(mesh);

      const half = spec.size / 2;
      const body = new CANNON.Body({
        mass: spec.variant === 2 ? 9.0 : 5.5,
        material: crateMat,
        linearDamping: 0.25,
        angularDamping: 0.35,
      });
      body.addShape(new CANNON.Box(new CANNON.Vec3(half, half, half)));
      body.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
      body.quaternion.setFromEuler(0, spec.rotY, 0);
      physicsWorld.addBody(body);

      this.crates.push({
        id: `crate-${idx}`,
        mesh,
        body,
        spawnPos: new THREE.Vector3(spec.pos[0], spec.pos[1] + 0.15, spec.pos[2]),
        isIncinerating: false,
        respawnTimer: 0,
      });
    });
  }

  private buildLighting(): void {
    // Balanced cool ambient fill so walls, banners, props & mechanisms stay readable yet moody
    this.ambientLight = new THREE.HemisphereLight(0x7c9cb8, 0x161d29, 0.58);
    this.group.add(this.ambientLight);

    this.centralLight = new THREE.SpotLight(0xd6eeff, 50, 26, Math.PI * 0.48, 0.6, 1.28);
    this.centralLight.position.set(0, CHAMBER_DIM.height - 0.25, -0.3);
    this.centralLight.target.position.set(0, 0, -0.3);
    this.centralLight.castShadow = true;
    this.centralLight.shadow.mapSize.set(1024, 1024);
    this.centralLight.shadow.bias = -0.0006;
    this.centralLight.shadow.camera.near = 1;
    this.centralLight.shadow.camera.far = 19;
    this.group.add(this.centralLight);
    this.group.add(this.centralLight.target);

    this.centralFillLight = new THREE.PointLight(0xa8d0e8, 8.2, 18, 1.5);
    this.centralFillLight.position.set(0, CHAMBER_DIM.height - 1.1, -0.3);
    this.group.add(this.centralFillLight);

    // Oppressive warm-amber spill pouring down from the 2nd-floor Executive Observation Room
    this.obsLight = new THREE.PointLight(0xffa43c, 26, 17, 1.4);
    this.obsLight.position.set(0, 5.15, -CHAMBER_DIM.halfD + 0.9);
    this.group.add(this.obsLight);

    // Eerie crimson wash from giant FRI 23:42 LED clock
    this.clockLight = new THREE.PointLight(0xff2a1f, 8.2, 10, 1.65);
    this.clockLight.position.set(CHAMBER_DIM.halfW - 0.75, 4.9, -0.9);
    this.group.add(this.clockLight);

    // Cool city-night moonlight rim through -X window
    this.windowCoolLight = new THREE.DirectionalLight(0x4676ab, 0.78);
    this.windowCoolLight.position.set(-14, 4.5, 1.2);
    this.group.add(this.windowCoolLight);
  }

  public update(dt: number, elapsed: number, params: TuningParams, audio: AmbientAudioEngine): void {
    const dread = params.overtimeDread;

    // 1) Rainy window glass + exterior falling rain
    this.rainGlass.update(dt, dread);
    const posAttr = this.exteriorRainGeo.getAttribute('position') as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    const rainFallSpeed = 9 + dread * 10;
    for (let i = 0; i < arr.length; i += 3) {
      arr[i + 1] -= rainFallSpeed * dt;
      arr[i + 2] += 1.4 * dt;
      if (arr[i + 1] < -2.5) {
        arr[i + 1] = 12 + Math.random() * 2;
        arr[i + 2] = (Math.random() - 0.5) * 20;
      }
    }
    posAttr.needsUpdate = true;

    // 2) LED clock redraw
    this.clockRedrawAccum += dt;
    if (this.clockRedrawAccum >= 0.45) {
      this.clockRedrawAccum = 0;
      this.ledClock.render(dread);
    }

    // 3) Rooftop aviation beacons
    for (let i = 0; i < this.aviationBeacons.length; i++) {
      const phase = Math.sin(elapsed * 2.1 + i * 1.1) > 0.35 ? 1 : 0.12;
      this.aviationBeacons[i].color.setRGB(phase, 0.08 * phase, 0.06 * phase);
    }

    // 4) Central cold fluorescent micro-flicker
    let flickerFactor = 1.0;
    this.flickerTimer -= dt;
    if (this.flickerTimer <= 0 && this.flickerDuration <= 0) {
      this.flickerDuration = 0.08 + Math.random() * (0.14 + dread * 0.22);
      this.flickerTimer = 4.6 - dread * 3.1 + Math.random() * (4.5 - dread * 2.2);
      audio.triggerFlickerCrackle(dread);
    }
    if (this.flickerDuration > 0) {
      this.flickerDuration -= dt;
      flickerFactor = Math.random() < 0.45 ? 0.28 + Math.random() * 0.35 : 0.85;
    }

    // Balanced dynamic dread curve (never pitches into pitch-black unreadable darkness)
    this.centralLight.intensity = (60 - dread * 20) * flickerFactor;
    this.centralFillLight.intensity = (10.5 - dread * 4.0) * flickerFactor;
    this.centralTubeMat.emissiveIntensity = (3.6 - dread * 0.7) * flickerFactor;
    this.lightConeMat.opacity = (0.042 + dread * 0.045) * flickerFactor;

    this.ambientLight.intensity = 0.78 - dread * 0.36;
    this.obsLight.intensity = 18 + dread * 18;
    this.obsGlowMat.emissiveIntensity = 0.9 + dread * 0.65;
    this.clockLight.intensity = 6.2 + dread * 4.8;

    if (this.group.parent instanceof THREE.Scene && this.group.parent.fog instanceof THREE.FogExp2) {
      this.group.parent.fog.density = 0.01 + dread * 0.024;
    }

    // 5) Subtle pulse on floor guidance light strips
    const stripPulse = 1.2 + Math.sin(elapsed * 3.2) * 0.35;
    for (const mat of this.guideStripMaterials) {
      mat.emissiveIntensity = stripPulse;
    }

    // 6) Ceiling respawn drop chute amber flash
    if (this.respawnChuteFlash > 0) {
      this.respawnChuteFlash = Math.max(0, this.respawnChuteFlash - dt);
      this.respawnChuteRingMat.color.setHex(0xff9e2c);
      this.respawnChuteRingMat.emissive.setHex(0xff8418);
      this.respawnChuteRingMat.emissiveIntensity = 2.6 + Math.sin(elapsed * 24) * 1.2;
    } else {
      this.respawnChuteRingMat.color.setHex(0x6ec6cf);
      this.respawnChuteRingMat.emissive.setHex(0x3ba8b8);
      this.respawnChuteRingMat.emissiveIntensity = 0.85;
    }

    // 7) Rising coffee mug steam wisps
    for (const s of this.coffeeSteamParticles) {
      const cycle = (elapsed * 0.45 + s.phase) % 1;
      s.mesh.position.y = 0.88 + cycle * 0.38;
      s.mesh.position.x = s.baseX + Math.sin(elapsed * 2.2 + s.phase) * 0.025;
      s.mesh.position.z = s.baseZ + Math.cos(elapsed * 1.8 + s.phase) * 0.02;
      const scale = 0.6 + cycle * 1.4;
      s.mesh.scale.setScalar(scale);
    }

    // 8) Loose Easter Egg wall panel slide + eerie red glow intensification when opened
    const targetOffset = this.loosePanelOpened ? 1.48 : 0.0;
    this.loosePanelOffset += (targetOffset - this.loosePanelOffset) * Math.min(1, dt * 6);
    this.loosePanelMesh.position.z = -1.13 + this.loosePanelOffset;
    this.easterEggLight.intensity = this.loosePanelOpened ? 3.4 : 1.15;

    // 9) Sync physics crates to Three.js meshes & handle crate respawn after incineration
    for (const crate of this.crates) {
      if (crate.isIncinerating) {
        crate.respawnTimer -= dt;
        if (crate.respawnTimer <= 0) {
          crate.isIncinerating = false;
          crate.mesh.visible = true;
          crate.body.collisionResponse = true;
          crate.body.position.set(crate.spawnPos.x, crate.spawnPos.y + 1.2, crate.spawnPos.z);
          crate.body.velocity.set(0, 0, 0);
          crate.body.angularVelocity.set(0, 0, 0);
          crate.body.quaternion.set(0, 0, 0, 1);
          crate.body.wakeUp();
        }
        continue;
      }

      crate.mesh.position.set(crate.body.position.x, crate.body.position.y, crate.body.position.z);
      crate.mesh.quaternion.set(
        crate.body.quaternion.x,
        crate.body.quaternion.y,
        crate.body.quaternion.z,
        crate.body.quaternion.w,
      );
    }

    // 10) Update shattered observation glass shards
    for (let i = this.glassShards.length - 1; i >= 0; i--) {
      const sh = this.glassShards[i];
      sh.life -= dt;
      if (sh.life <= 0) {
        this.group.remove(sh.mesh);
        this.glassShards.splice(i, 1);
        continue;
      }
      sh.vel.y -= 9.82 * params.gravityScale * dt;
      sh.mesh.position.addScaledVector(sh.vel, dt);
      sh.mesh.rotation.x += sh.rotVel.x * dt;
      sh.mesh.rotation.y += sh.rotVel.y * dt;
      sh.mesh.rotation.z += sh.rotVel.z * dt;
      if (sh.mesh.position.y < 0.04) {
        sh.mesh.position.y = 0.04;
        sh.vel.y *= -0.25;
        sh.vel.x *= 0.65;
        sh.vel.z *= 0.65;
      }
    }
  }
}
