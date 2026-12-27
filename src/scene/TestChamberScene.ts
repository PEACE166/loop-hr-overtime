import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import type { TuningParams } from '../types';
import type { AmbientAudioEngine } from '../audio/AmbientAudioEngine';
import {
  createBonusLieGraffitiTexture,
  createChamberSignTexture,
  createModularWallTextures,
  createReflectiveFloorTextures,
  createSkyscraperWindowTexture,
  createTestPadTexture,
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

/**
 * Builds the 38th-floor late-night Portal-inspired modular test chamber:
 * - Dark/cold-white modular wall tiles & subtly reflective epoxy floor
 * - 5 dead energy-saving ceiling fixtures + 1 central flickering cold fluorescent light
 * - Floor-to-ceiling rainy night curtain window on -X with distant skyscrapers & animated rain streaks
 * - Elevated 2nd-floor Executive Glass Observation Room on -Z radiating harsh warm amber light
 * - Giant glowing Red LED wall clock (FRI 23:42) on +X
 * - Subtle dislodged wall panel revealing "年终奖是个谎言 / THE BONUS IS A LIE"
 */
export class TestChamberScene {
  public readonly group = new THREE.Group();
  public readonly loosePanelMesh: THREE.Mesh;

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
  private windowCoolLight!: THREE.RectAreaLight | THREE.DirectionalLight;

  private aviationBeacons: THREE.MeshBasicMaterial[] = [];
  private exteriorRainPoints!: THREE.Points;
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
  ) {
    scene.add(this.group);

    // Subtle deep midnight atmospheric fog
    scene.background = new THREE.Color(0x04070e);
    scene.fog = new THREE.FogExp2(0x070b12, 0.028);

    // Generate subtle procedural PMREM environment for reflective epoxy floor & glass
    this.buildProceduralEnvMap(scene, renderer);

    // Build architectural shell & colliders
    this.buildFloorAndCeiling(physicsWorld, groundMaterial);
    this.buildModularWalls(physicsWorld, groundMaterial);
    this.loosePanelMesh = this.buildEasterEggLoosePanel();
    this.buildCeilingFluorescents();
    this.buildRainyWindowAndCityscape();
    this.buildExecutiveObservationRoom();
    this.buildLedClockAndSignage();
    this.buildLighting();
  }

  private buildProceduralEnvMap(scene: THREE.Scene, renderer: THREE.WebGLRenderer): void {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x090d14);

    // Overhead cold fluorescent strip in env probe
    const topStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(5, 1.5),
      new THREE.MeshBasicMaterial({ color: 0xbadff0, side: THREE.DoubleSide }),
    );
    topStrip.position.set(0, 5, 0);
    topStrip.rotation.x = Math.PI / 2;
    envScene.add(topStrip);

    // Warm amber executive observation room glow in env probe (-Z)
    const obsGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(7, 2.5),
      new THREE.MeshBasicMaterial({ color: 0xffa638, side: THREE.DoubleSide }),
    );
    obsGlow.position.set(0, 3.2, -6);
    envScene.add(obsGlow);

    // Red LED clock glow (+X)
    const redGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(3, 1.2),
      new THREE.MeshBasicMaterial({ color: 0xd9251d, side: THREE.DoubleSide }),
    );
    redGlow.position.set(6, 3.0, -0.8);
    redGlow.rotation.y = -Math.PI / 2;
    envScene.add(redGlow);

    // Cold blue night window glow (-X)
    const winGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(9, 5),
      new THREE.MeshBasicMaterial({ color: 0x162942, side: THREE.DoubleSide }),
    );
    winGlow.position.set(-6, 2.5, 0);
    winGlow.rotation.y = Math.PI / 2;
    envScene.add(winGlow);

    const envRT = pmrem.fromScene(envScene, 0.04);
    scene.environment = envRT.texture;
    pmrem.dispose();
  }

  private buildFloorAndCeiling(physicsWorld: CANNON.World, groundMat: CANNON.Material): void {
    const { width, depth, height } = CHAMBER_DIM;

    // Reflective epoxy modular floor
    const floorTex = createReflectiveFloorTextures();
    const floorMaterial = new THREE.MeshStandardMaterial({
      map: floorTex.map,
      roughnessMap: floorTex.roughnessMap,
      bumpMap: floorTex.bumpMap,
      bumpScale: 0.015,
      roughness: 0.42,
      metalness: 0.2,
      envMapIntensity: 1.05,
    });
    const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), floorMaterial);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.receiveShadow = true;
    this.group.add(floorMesh);

    // Central circular test subject floor pad
    const padTex = createTestPadTexture();
    const padMesh = new THREE.Mesh(
      new THREE.CircleGeometry(2.05, 48),
      new THREE.MeshStandardMaterial({
        map: padTex,
        transparent: true,
        roughness: 0.45,
        metalness: 0.25,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
    );
    padMesh.rotation.x = -Math.PI / 2;
    padMesh.position.set(0, 0.008, -0.4);
    padMesh.receiveShadow = true;
    this.group.add(padMesh);

    // Dark industrial recessed ceiling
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
        roughness: 0.85,
        metalness: 0.15,
      }),
    );
    ceilingMesh.rotation.x = Math.PI / 2;
    ceilingMesh.position.y = height;
    this.group.add(ceilingMesh);

    // Physics floor plane
    const floorBody = new CANNON.Body({ mass: 0, material: groundMat });
    floorBody.addShape(new CANNON.Plane());
    floorBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    physicsWorld.addBody(floorBody);

    // Physics ceiling plane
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
        bumpScale: 0.028,
        roughness: 0.72,
        metalness: 0.12,
      });
    };

    const lowerH = 2.6;
    const upperH = height - lowerH;

    // 1) +X Wall (Right wall — hosts giant Red LED clock, Chamber Sign & Loose Easter-Egg Panel)
    const rightLower = new THREE.Mesh(
      new THREE.PlaneGeometry(depth, lowerH),
      makeWallMat(darkTex, 7, 1.3),
    );
    rightLower.position.set(halfW, lowerH / 2, 0);
    rightLower.rotation.y = -Math.PI / 2;
    rightLower.receiveShadow = true;
    this.group.add(rightLower);

    const rightUpper = new THREE.Mesh(
      new THREE.PlaneGeometry(depth, upperH),
      makeWallMat(lightTex, 7, 2.4),
    );
    rightUpper.position.set(halfW, lowerH + upperH / 2, 0);
    rightUpper.rotation.y = -Math.PI / 2;
    rightUpper.receiveShadow = true;
    this.group.add(rightUpper);

    // 2) +Z Wall (Back wall behind player spawn)
    const backLower = new THREE.Mesh(
      new THREE.PlaneGeometry(width, lowerH),
      makeWallMat(darkTex, 8, 1.3),
    );
    backLower.position.set(0, lowerH / 2, halfD);
    backLower.rotation.y = Math.PI;
    backLower.receiveShadow = true;
    this.group.add(backLower);

    const backUpper = new THREE.Mesh(
      new THREE.PlaneGeometry(width, upperH),
      makeWallMat(lightTex, 8, 2.4),
    );
    backUpper.position.set(0, lowerH + upperH / 2, halfD);
    backUpper.rotation.y = Math.PI;
    backUpper.receiveShadow = true;
    this.group.add(backUpper);

    // 3) -Z Wall (Front wall with cutout for 2nd-floor Executive Observation Window: X -4.2..+4.2, Y 3.8..6.3)
    // Lower section across entire width (Y: 0 .. 3.8)
    const frontLowerDark = new THREE.Mesh(
      new THREE.PlaneGeometry(width, lowerH),
      makeWallMat(darkTex, 8, 1.3),
    );
    frontLowerDark.position.set(0, lowerH / 2, -halfD);
    frontLowerDark.receiveShadow = true;
    this.group.add(frontLowerDark);

    const frontMidLight = new THREE.Mesh(
      new THREE.PlaneGeometry(width, 3.8 - lowerH),
      makeWallMat(lightTex, 8, 0.6),
    );
    frontMidLight.position.set(0, lowerH + (3.8 - lowerH) / 2, -halfD);
    frontMidLight.receiveShadow = true;
    this.group.add(frontMidLight);

    // Top lintel above observation window (Y: 6.3 .. 7.4)
    const frontTop = new THREE.Mesh(
      new THREE.PlaneGeometry(width, height - 6.3),
      makeWallMat(darkTex, 8, 0.55),
    );
    frontTop.position.set(0, 6.3 + (height - 6.3) / 2, -halfD);
    this.group.add(frontTop);

    // Left & right piers flanking observation window (X: -8..-4.2 and +4.2..+8, Y: 3.8..6.3)
    const pierW = halfW - 4.2;
    const pierH = 6.3 - 3.8;
    const leftPier = new THREE.Mesh(
      new THREE.PlaneGeometry(pierW, pierH),
      makeWallMat(lightTex, 1.9, 1.25),
    );
    leftPier.position.set(-halfW + pierW / 2, 3.8 + pierH / 2, -halfD);
    this.group.add(leftPier);

    const rightPier = new THREE.Mesh(
      new THREE.PlaneGeometry(pierW, pierH),
      makeWallMat(lightTex, 1.9, 1.25),
    );
    rightPier.position.set(halfW - pierW / 2, 3.8 + pierH / 2, -halfD);
    this.group.add(rightPier);

    // 4) -X Wall framing around giant floor-to-ceiling rainy window (Z: -5.8..+5.8, Y: 0.45..6.8)
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x161b22,
      roughness: 0.55,
      metalness: 0.5,
    });
    // Low baseboard sill
    const sill = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.45, depth), frameMat);
    sill.position.set(-halfW + 0.08, 0.225, 0);
    this.group.add(sill);

    // Upper header lintel
    const header = new THREE.Mesh(new THREE.BoxGeometry(0.32, height - 6.8, depth), frameMat);
    header.position.set(-halfW + 0.08, 6.8 + (height - 6.8) / 2, 0);
    this.group.add(header);

    // Side structural columns flanking window
    const colDepth = halfD - 5.8;
    const colNorth = new THREE.Mesh(new THREE.BoxGeometry(0.36, height, colDepth), frameMat);
    colNorth.position.set(-halfW + 0.1, height / 2, -halfD + colDepth / 2);
    this.group.add(colNorth);

    const colSouth = new THREE.Mesh(new THREE.BoxGeometry(0.36, height, colDepth), frameMat);
    colSouth.position.set(-halfW + 0.1, height / 2, halfD - colDepth / 2);
    this.group.add(colSouth);

    // Sleek dark architectural baseboard conduits along solid walls
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x0e1218, roughness: 0.5, metalness: 0.65 });
    const trimRight = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, depth), trimMat);
    trimRight.position.set(halfW - 0.07, 0.09, 0);
    this.group.add(trimRight);

    const trimFront = new THREE.Mesh(new THREE.BoxGeometry(width, 0.18, 0.14), trimMat);
    trimFront.position.set(0, 0.09, -halfD + 0.07);
    this.group.add(trimFront);

    const trimBack = new THREE.Mesh(new THREE.BoxGeometry(width, 0.18, 0.14), trimMat);
    trimBack.position.set(0, 0.09, halfD - 0.07);
    this.group.add(trimBack);

    // Static physics wall colliders (4 vertical planes bounding interior)
    const addWallPlane = (pos: [number, number, number], euler: [number, number, number]) => {
      const body = new CANNON.Body({ mass: 0, material: wallMat });
      body.addShape(new CANNON.Plane());
      body.position.set(pos[0], pos[1], pos[2]);
      body.quaternion.setFromEuler(euler[0], euler[1], euler[2]);
      physicsWorld.addBody(body);
    };

    addWallPlane([0, 0, -halfD + 0.12], [0, 0, 0]);           // -Z wall facing +Z
    addWallPlane([0, 0, halfD - 0.12], [0, Math.PI, 0]);      // +Z wall facing -Z
    addWallPlane([-halfW + 0.24, 0, 0], [0, Math.PI / 2, 0]); // -X window wall facing +X
    addWallPlane([halfW - 0.12, 0, 0], [0, -Math.PI / 2, 0]); // +X right wall facing -X
  }

  /**
   * Subtle PRD Section 2 Easter Egg: a slightly dislodged wall panel on +X wall
   * hiding red graffiti "年终奖是个谎言 / THE BONUS IS A LIE". Clicking/nudging slides it open.
   */
  private buildEasterEggLoosePanel(): THREE.Mesh {
    const halfW = CHAMBER_DIM.halfW;
    const graffitiTex = createBonusLieGraffitiTexture();

    // Recessed graffiti backing mounted right on wall surface
    const backing = new THREE.Mesh(
      new THREE.PlaneGeometry(1.7, 1.05),
      new THREE.MeshStandardMaterial({
        map: graffitiTex,
        roughness: 0.9,
        metalness: 0.05,
        emissive: new THREE.Color(0x2c0707),
        emissiveIntensity: 0.5,
      }),
    );
    backing.position.set(halfW - 0.015, 1.38, -4.3);
    backing.rotation.y = -Math.PI / 2;
    this.group.add(backing);

    // Slightly ajar modular panel cover (tilted slightly to invite curiosity)
    const darkTex = createModularWallTextures('dark');
    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 1.12, 1.78),
      new THREE.MeshStandardMaterial({
        map: darkTex.map,
        roughness: 0.68,
        metalness: 0.2,
      }),
    );
    panel.position.set(halfW - 0.08, 1.35, -3.72);
    panel.rotation.x = 0.07;
    panel.rotation.y = 0.06;
    panel.name = 'loose-easter-egg-panel';
    panel.castShadow = true;
    this.group.add(panel);

    return panel;
  }

  public toggleEasterEggPanel(): void {
    this.loosePanelOpened = !this.loosePanelOpened;
  }

  /**
   * Ceiling Grid: 6 recessed fluorescent light troffers.
   * 5 are switched OFF ("深夜节能熄灭状态"); ONLY the central fixture is ON & slightly flickering.
   */
  private buildCeilingFluorescents(): void {
    const ceilingY = CHAMBER_DIM.height - 0.04;
    const housingMat = new THREE.MeshStandardMaterial({
      color: 0x161c24,
      roughness: 0.6,
      metalness: 0.55,
    });
    const deadTubeMat = new THREE.MeshStandardMaterial({
      color: 0x262d36,
      roughness: 0.4,
      metalness: 0.1,
    });

    this.centralTubeMat = new THREE.MeshStandardMaterial({
      color: 0xe6f6ff,
      emissive: new THREE.Color(0xc2e6f7),
      emissiveIntensity: 3.0,
      roughness: 0.2,
    });

    const positions: Array<[number, number, boolean]> = [
      [-4.2, -3.6, false],
      [0.0, -3.6, false],
      [4.2, -3.6, false],
      [-4.2, 0.2, false],
      [0.0, -0.3, true],   // THE ONLY ACTIVE CENTRAL LIGHT
      [4.2, 0.2, false],
      [-4.2, 4.0, false],
      [0.0, 4.0, false],
      [4.2, 4.0, false],
    ];

    for (const [fx, fz, isActive] of positions) {
      const fixture = new THREE.Group();
      fixture.position.set(fx, ceilingY, fz);

      // Troffer frame
      const frame = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.1, 0.78), housingMat);
      fixture.add(frame);

      // Dual fluorescent tubes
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

    // Soft procedural vertical-fade gradient texture for volumetric cold fluorescent cone
    const coneCanvas = document.createElement('canvas');
    coneCanvas.width = 64;
    coneCanvas.height = 256;
    const cctx = coneCanvas.getContext('2d')!;
    const cgrad = cctx.createLinearGradient(0, 0, 0, 256);
    cgrad.addColorStop(0.0, 'rgba(180, 232, 250, 0.72)');
    cgrad.addColorStop(0.35, 'rgba(158, 214, 240, 0.32)');
    cgrad.addColorStop(0.75, 'rgba(140, 200, 232, 0.08)');
    cgrad.addColorStop(1.0, 'rgba(140, 200, 232, 0.0)');
    cctx.fillStyle = cgrad;
    cctx.fillRect(0, 0, 64, 256);
    const coneTex = new THREE.CanvasTexture(coneCanvas);

    this.lightConeMat = new THREE.MeshBasicMaterial({
      color: 0xa6daf0,
      alphaMap: coneTex,
      transparent: true,
      opacity: 0.055,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(2.85, 6.7, 28, 1, true), this.lightConeMat);
    cone.position.set(0, ceilingY - 3.4, -0.3);
    this.group.add(cone);
  }

  /**
   * 38th-Floor Rainy Night Floor-to-Ceiling Window (-X wall) + Distant Skyline + Rain Streaks
   */
  private buildRainyWindowAndCityscape(): void {
    const halfW = CHAMBER_DIM.halfW;
    const winW = 11.6;
    const winH = 6.35;
    const winCenterY = 0.45 + winH / 2;

    // 1) Heavy curtain-wall aluminum mullions
    const mullionMat = new THREE.MeshStandardMaterial({
      color: 0x10151c,
      roughness: 0.4,
      metalness: 0.72,
    });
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

    // 2) Rainy glass pane with animated procedural rain streaks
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

    // Subtle reflective glass tint sheet behind streaks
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

    // 3) Deep midnight rainy sky backdrop outside -X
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

    // 4) Low-poly distant downtown skyscrapers (we are on Floor 38 -> towers extend far below & slightly above!)
    const towerSpecs = [
      { x: -24, z: -18, w: 6.5, d: 6.5, h: 48, topY: 16, seed: 11, beacon: true },
      { x: -28, z: -7,  w: 7.2, d: 5.8, h: 40, topY: 8,  seed: 23, beacon: false },
      { x: -22, z: 5.5, w: 5.4, d: 5.4, h: 44, topY: 12, seed: 37, beacon: true },
      { x: -30, z: 16,  w: 8.0, d: 7.0, h: 52, topY: 19, seed: 51, beacon: true },
      { x: -38, z: -12, w: 9.0, d: 8.0, h: 56, topY: 22, seed: 67, beacon: true },
      { x: -42, z: 1.5, w: 8.5, d: 8.5, h: 45, topY: 11, seed: 83, beacon: false },
      { x: -36, z: 11,  w: 6.8, d: 6.8, h: 38, topY: 6,  seed: 97, beacon: false },
      { x: -48, z: -22, w: 10,  d: 9.0, h: 60, topY: 25, seed: 113, beacon: true },
      { x: -48, z: 22,  w: 11,  d: 9.0, h: 54, topY: 20, seed: 131, beacon: false },
    ];

    for (const spec of towerSpecs) {
      const winTex = createSkyscraperWindowTexture(spec.seed);
      const bldgMat = new THREE.MeshBasicMaterial({
        map: winTex,
        fog: true,
      });
      const bldg = new THREE.Mesh(new THREE.BoxGeometry(spec.d, spec.h, spec.w), bldgMat);
      bldg.position.set(spec.x, spec.topY - spec.h / 2, spec.z);
      this.group.add(bldg);

      // Rooftop antenna + blinking red aviation obstruction beacon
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

    // 5) Drifting exterior night rain particles right outside the curtain window
    const count = 420;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = -halfW - 1.2 - Math.random() * 14;
      positions[i * 3 + 1] = Math.random() * 14 - 2;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 20;
    }
    this.exteriorRainGeo = new THREE.BufferGeometry();
    this.exteriorRainGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const rainPointsMat = new THREE.PointsMaterial({
      color: 0x9ec6e6,
      size: 0.085,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.exteriorRainPoints = new THREE.Points(this.exteriorRainGeo, rainPointsMat);
    this.group.add(this.exteriorRainPoints);
  }

  /**
   * 2nd-Floor Executive Glass Observation Room (-Z wall, elevated Y = 3.8..6.3)
   * Emits oppressive warm amber light contrasting with the cold gray chamber below,
   * complete with executive desk, leather chair, glowing monitor & dark overseeing silhouette.
   */
  private buildExecutiveObservationRoom(): void {
    const halfD = CHAMBER_DIM.halfD;
    const obsGroup = new THREE.Group();
    obsGroup.position.set(0, 3.8, -halfD);
    this.group.add(obsGroup);

    const bayW = 8.4;
    const bayH = 2.5;
    const bayD = 3.2;

    // Warm backlit executive room interior walls
    this.obsGlowMat = new THREE.MeshStandardMaterial({
      color: 0xf7b96b,
      emissive: new THREE.Color(0xd67c1c),
      emissiveIntensity: 1.05,
      roughness: 0.72,
    });

    const woodTrimMat = new THREE.MeshStandardMaterial({
      color: 0x3b2314,
      roughness: 0.55,
      metalness: 0.1,
    });

    // Back wall of observation room
    const obsBack = new THREE.Mesh(new THREE.PlaneGeometry(bayW, bayH), this.obsGlowMat);
    obsBack.position.set(0, bayH / 2, -bayD);
    obsGroup.add(obsBack);

    // Side walls, floor, ceiling of observation room
    const obsLeft = new THREE.Mesh(new THREE.PlaneGeometry(bayD, bayH), this.obsGlowMat);
    obsLeft.position.set(-bayW / 2, bayH / 2, -bayD / 2);
    obsLeft.rotation.y = Math.PI / 2;
    obsGroup.add(obsLeft);

    const obsRight = new THREE.Mesh(new THREE.PlaneGeometry(bayD, bayH), this.obsGlowMat);
    obsRight.position.set(bayW / 2, bayH / 2, -bayD / 2);
    obsRight.rotation.y = -Math.PI / 2;
    obsGroup.add(obsRight);

    const obsFloor = new THREE.Mesh(new THREE.PlaneGeometry(bayW, bayD), woodTrimMat);
    obsFloor.position.set(0, 0.01, -bayD / 2);
    obsFloor.rotation.x = -Math.PI / 2;
    obsGroup.add(obsFloor);

    const obsCeiling = new THREE.Mesh(
      new THREE.PlaneGeometry(bayW, bayD),
      new THREE.MeshBasicMaterial({ color: 0xffd188 }),
    );
    obsCeiling.position.set(0, bayH - 0.01, -bayD / 2);
    obsCeiling.rotation.x = Math.PI / 2;
    obsGroup.add(obsCeiling);

    // Executive desk & ominous silhouetted observer watching from above
    const silhouetteMat = new THREE.MeshStandardMaterial({
      color: 0x16100c,
      roughness: 0.75,
      metalness: 0.1,
    });

    // Wide executive desk
    const desk = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.75, 1.0), silhouetteMat);
    desk.position.set(0, 0.375, -1.25);
    obsGroup.add(desk);

    // Subtle desk coffee mug & monitor glow
    const monitor = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.42, 0.06), silhouetteMat);
    monitor.position.set(1.05, 1.0, -1.05);
    monitor.rotation.y = -0.35;
    obsGroup.add(monitor);

    // Overseer executive dark silhouette standing near the glass looking straight down!
    const overseer = new THREE.Group();
    overseer.position.set(-0.35, 0, -0.62);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 1.25, 10), silhouetteMat);
    body.position.y = 0.65;
    overseer.add(body);
    const shoulders = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.24, 0.28), silhouetteMat);
    shoulders.position.y = 1.22;
    overseer.add(shoulders);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 12), silhouetteMat);
    head.position.set(0, 1.54, 0.04);
    overseer.add(head);
    // Tiny glowing red laser-pointer/glasses glint
    const glintL = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.02, 0.02),
      new THREE.MeshBasicMaterial({ color: 0xffd79a }),
    );
    glintL.position.set(-0.06, 1.54, 0.21);
    const glintR = glintL.clone();
    glintR.position.x = 0.06;
    overseer.add(glintL, glintR);
    obsGroup.add(overseer);

    // Classic Portal angled observation bay glass + heavy dark steel frame
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x161b22,
      roughness: 0.45,
      metalness: 0.72,
    });

    // Bottom protruding ledge
    const ledge = new THREE.Mesh(new THREE.BoxGeometry(bayW + 0.36, 0.22, 0.55), steelMat);
    ledge.position.set(0, -0.05, 0.16);
    obsGroup.add(ledge);

    // Top overhang beam
    const overhang = new THREE.Mesh(new THREE.BoxGeometry(bayW + 0.36, 0.22, 0.72), steelMat);
    overhang.position.set(0, bayH + 0.05, 0.28);
    obsGroup.add(overhang);

    // Angled tinted glass panes
    const obsGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0xffd59e,
      transparent: true,
      opacity: 0.22,
      roughness: 0.1,
      metalness: 0.2,
      side: THREE.DoubleSide,
    });
    const glassPane = new THREE.Mesh(new THREE.PlaneGeometry(bayW, bayH + 0.12), obsGlassMat);
    glassPane.position.set(0, bayH / 2, 0.2);
    glassPane.rotation.x = 0.095; // Tilted downward toward the test floor!
    obsGroup.add(glassPane);

    // Vertical observation window dividers
    for (const mx of [-bayW / 2, -bayW / 6, bayW / 6, bayW / 2]) {
      const divider = new THREE.Mesh(new THREE.BoxGeometry(0.12, bayH + 0.18, 0.14), steelMat);
      divider.position.set(mx, bayH / 2, 0.2);
      divider.rotation.x = 0.095;
      obsGroup.add(divider);
    }

    // Engraved nameplate under observation ledge
    const labelCanvas = document.createElement('canvas');
    labelCanvas.width = 512;
    labelCanvas.height = 64;
    const lctx = labelCanvas.getContext('2d')!;
    lctx.fillStyle = '#11161d';
    lctx.fillRect(0, 0, 512, 64);
    lctx.fillStyle = '#d99536';
    lctx.font = '700 22px "JetBrains Mono", monospace';
    lctx.textAlign = 'center';
    lctx.fillText('EXECUTIVE OBSERVATION DECK // LVL 39', 256, 40);
    const labelTex = new THREE.CanvasTexture(labelCanvas);
    labelTex.colorSpace = THREE.SRGBColorSpace;
    const plaque = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 0.32),
      new THREE.MeshStandardMaterial({ map: labelTex, roughness: 0.5, emissive: new THREE.Color(0x3a2408) }),
    );
    plaque.position.set(0, -0.34, 0.02);
    obsGroup.add(plaque);
  }

  /**
   * Giant Red LED Wall Clock (FRI 23:42) + Portal-inspired Test Chamber Signboard on +X wall
   */
  private buildLedClockAndSignage(): void {
    const halfW = CHAMBER_DIM.halfW;

    // 1) Giant Red LED Clock Enclosure (+X wall, high & dominant)
    const clockGroup = new THREE.Group();
    clockGroup.position.set(halfW - 0.12, 4.75, -1.0);
    clockGroup.rotation.y = -Math.PI / 2;

    const bezelMat = new THREE.MeshStandardMaterial({
      color: 0x0d1015,
      roughness: 0.45,
      metalness: 0.65,
    });
    const housing = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.48, 0.24), bezelMat);
    clockGroup.add(housing);

    const screenMat = new THREE.MeshBasicMaterial({
      map: this.ledClock.texture,
    });
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(4.12, 1.24), screenMat);
    screen.position.z = 0.128;
    clockGroup.add(screen);

    this.group.add(clockGroup);

    // 2) Portal-style Glowing Chamber Indicator Signboard (+X wall, front-right)
    const signTex = createChamberSignTexture();
    const signGroup = new THREE.Group();
    signGroup.position.set(halfW - 0.09, 2.35, 3.15);
    signGroup.rotation.y = -Math.PI / 2;

    const signFrame = new THREE.Mesh(new THREE.BoxGeometry(1.72, 2.52, 0.14), bezelMat);
    signGroup.add(signFrame);

    const signFace = new THREE.Mesh(
      new THREE.PlaneGeometry(1.56, 2.34),
      new THREE.MeshStandardMaterial({
        map: signTex,
        emissiveMap: signTex,
        emissive: new THREE.Color(0x9bc0d1),
        emissiveIntensity: 0.48,
        roughness: 0.35,
      }),
    );
    signFace.position.z = 0.078;
    signGroup.add(signFace);

    this.group.add(signGroup);
  }

  private buildLighting(): void {
    // Base cool-dark hemisphere bounce
    this.ambientLight = new THREE.HemisphereLight(0x6d8aa6, 0x10151f, 0.42);
    this.group.add(this.ambientLight);

    // Central cold-white fluorescent overhead Spotlight (the primary shadow caster)
    this.centralLight = new THREE.SpotLight(0xd2ebff, 44, 24, Math.PI * 0.44, 0.62, 1.35);
    this.centralLight.position.set(0, CHAMBER_DIM.height - 0.25, -0.3);
    this.centralLight.target.position.set(0, 0, -0.3);
    this.centralLight.castShadow = true;
    this.centralLight.shadow.mapSize.set(1024, 1024);
    this.centralLight.shadow.bias = -0.0006;
    this.centralLight.shadow.camera.near = 1;
    this.centralLight.shadow.camera.far = 18;
    this.group.add(this.centralLight);
    this.group.add(this.centralLight.target);

    // Soft local fill right beneath the single active fluorescent so walls feel architectural
    this.centralFillLight = new THREE.PointLight(0xa4cce6, 6.5, 16, 1.6);
    this.centralFillLight.position.set(0, CHAMBER_DIM.height - 1.1, -0.3);
    this.group.add(this.centralFillLight);

    // Oppressive harsh warm-amber spill pouring down from the 2nd-floor Executive Observation Room
    this.obsLight = new THREE.PointLight(0xff9f38, 22, 16, 1.45);
    this.obsLight.position.set(0, 5.1, -CHAMBER_DIM.halfD + 0.9);
    this.group.add(this.obsLight);

    // Eerie crimson wash from the giant FRI 23:42 LED clock on +X wall
    this.clockLight = new THREE.PointLight(0xff2a1f, 7.5, 9.5, 1.7);
    this.clockLight.position.set(CHAMBER_DIM.halfW - 0.75, 4.7, -1.0);
    this.group.add(this.clockLight);

    // Faint blue moonlight/city-rain rim coming through the -X floor-to-ceiling window
    this.windowCoolLight = new THREE.DirectionalLight(0x3a6494, 0.65);
    this.windowCoolLight.position.set(-14, 4.5, 1.2);
    this.group.add(this.windowCoolLight);
  }

  public update(dt: number, elapsed: number, params: TuningParams, audio: AmbientAudioEngine): void {
    const dread = params.overtimeDread;

    // 1) Update rain glass canvas & exterior falling rain streaks
    this.rainGlass.update(dt, dread);

    const posAttr = this.exteriorRainGeo.getAttribute('position') as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    const rainFallSpeed = 9 + dread * 10;
    for (let i = 0; i < arr.length; i += 3) {
      arr[i + 1] -= rainFallSpeed * dt;
      arr[i + 2] += 1.4 * dt; // subtle wind slant
      if (arr[i + 1] < -2.5) {
        arr[i + 1] = 12 + Math.random() * 2;
        arr[i + 2] = (Math.random() - 0.5) * 20;
      }
    }
    posAttr.needsUpdate = true;

    // 2) Update LED clock ~2x per second
    this.clockRedrawAccum += dt;
    if (this.clockRedrawAccum >= 0.45) {
      this.clockRedrawAccum = 0;
      this.ledClock.render(dread);
    }

    // 3) Blink rooftop aviation beacons out in the distant night skyline
    const beaconPulse = Math.sin(elapsed * 2.2) > 0.35 ? 1.0 : 0.14;
    for (let i = 0; i < this.aviationBeacons.length; i++) {
      const phase = Math.sin(elapsed * 2.1 + i * 1.1) > 0.35 ? 1 : 0.12;
      this.aviationBeacons[i].color.setRGB(phase, 0.08 * phase, 0.06 * phase);
    }
    void beaconPulse;

    // 4) Central cold fluorescent realistic micro-flicker (scaled by overtimeDread)
    let flickerFactor = 1.0;
    this.flickerTimer -= dt;
    if (this.flickerTimer <= 0 && this.flickerDuration <= 0) {
      this.flickerDuration = 0.08 + Math.random() * (0.14 + dread * 0.22);
      this.flickerTimer = 4.6 - dread * 3.1 + Math.random() * (4.5 - dread * 2.2);
      audio.triggerFlickerCrackle(dread);
    }
    if (this.flickerDuration > 0) {
      this.flickerDuration -= dt;
      flickerFactor = Math.random() < 0.45 ? 0.25 + Math.random() * 0.35 : 0.85;
    }

    // Apply Overtime Dread tuning dynamically to lighting & fog
    const baseSpot = (54 - dread * 22) * flickerFactor;
    this.centralLight.intensity = baseSpot;
    this.centralFillLight.intensity = (8.5 - dread * 4.2) * flickerFactor;
    this.centralTubeMat.emissiveIntensity = (3.4 - dread * 0.8) * flickerFactor;
    this.lightConeMat.opacity = (0.025 + dread * 0.04) * flickerFactor;

    this.ambientLight.intensity = 0.62 - dread * 0.38;
    // Higher dread -> starker warm amber executive oppression from above!
    this.obsLight.intensity = 15 + dread * 18;
    this.obsGlowMat.emissiveIntensity = 0.8 + dread * 0.7;
    this.clockLight.intensity = 5.5 + dread * 5.0;

    if (this.group.parent instanceof THREE.Scene && this.group.parent.fog instanceof THREE.FogExp2) {
      this.group.parent.fog.density = 0.012 + dread * 0.032;
    }

    // 5) Smooth slide animation for the loose Easter Egg wall panel
    const targetOffset = this.loosePanelOpened ? 1.15 : 0.0;
    this.loosePanelOffset += (targetOffset - this.loosePanelOffset) * Math.min(1, dt * 6);
    this.loosePanelMesh.position.z = -3.72 + this.loosePanelOffset;
  }
}
