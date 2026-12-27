import './styles/index.css';
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import {
  BOSS_BUZZWORDS,
  BOSS_SCREAM_CAPTIONS,
  DEFAULT_TUNING_PARAMS,
  HR_BROADCAST_LINES,
  type BossPresetId,
  type PortalColor,
  type TuningParams,
} from './types';
import { AmbientAudioEngine } from './audio/AmbientAudioEngine';
import { CHAMBER_DIM, TestChamberScene } from './scene/TestChamberScene';
import { ZeroGoreParticleSystem } from './scene/ParticleSystem';
import { BossPuppet } from './boss/BossPuppet';
import { FirstPersonController } from './controls/FirstPersonController';
import { TuningConsole } from './ui/TuningConsole';
import { HudOverlay } from './ui/HudOverlay';
import { PortalGunViewModel } from './mechanics/PortalGunViewModel';
import { PortalSystem } from './mechanics/PortalSystem';
import { ChamberMechanisms } from './mechanics/ChamberMechanisms';
import { IntroSequence } from './mechanics/IntroSequence';

class LoopHrOvertimeApp {
  private params: TuningParams = { ...DEFAULT_TUNING_PARAMS };

  private canvas: HTMLCanvasElement;
  private vignetteEl: HTMLDivElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private physicsWorld: CANNON.World;

  private audio: AmbientAudioEngine;
  private chamber: TestChamberScene;
  private particles: ZeroGoreParticleSystem;
  private boss: BossPuppet;
  private portalGun: PortalGunViewModel;
  private portals: PortalSystem;
  private mechanisms: ChamberMechanisms;
  private intro: IntroSequence;
  private controller: FirstPersonController;
  private consoleUI: TuningConsole;
  private hud: HudOverlay;

  private lastTime = performance.now();
  private elapsed = 0;
  private buzzwordIdx = 0;
  private screamIdx = 0;
  private cameraShake = 0;
  private hitstopTimer = 0;

  constructor() {
    this.canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
    this.vignetteEl = document.getElementById('atmosphere-vignette') as HTMLDivElement;

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.08, 160);
    this.scene.add(this.camera);

    this.physicsWorld = new CANNON.World();
    this.physicsWorld.gravity.set(0, -9.82 * this.params.gravityScale, 0);
    this.physicsWorld.broadphase = new CANNON.SAPBroadphase(this.physicsWorld);
    this.physicsWorld.allowSleep = false;

    const chamberMat = new CANNON.Material('chamber');
    const playerMat = new CANNON.Material('player');
    const bossMat = new CANNON.Material('boss');
    const crateMat = new CANNON.Material('crate');

    this.physicsWorld.addContactMaterial(
      new CANNON.ContactMaterial(playerMat, chamberMat, { friction: 0.0, restitution: 0.0 }),
    );
    this.physicsWorld.addContactMaterial(
      new CANNON.ContactMaterial(bossMat, chamberMat, { friction: 0.34, restitution: 0.35 }),
    );
    this.physicsWorld.addContactMaterial(
      new CANNON.ContactMaterial(crateMat, chamberMat, { friction: 0.42, restitution: 0.25 }),
    );
    this.physicsWorld.addContactMaterial(
      new CANNON.ContactMaterial(playerMat, bossMat, { friction: 0.15, restitution: 0.42 }),
    );
    this.physicsWorld.addContactMaterial(
      new CANNON.ContactMaterial(bossMat, crateMat, { friction: 0.3, restitution: 0.32 }),
    );
    this.physicsWorld.addContactMaterial(
      new CANNON.ContactMaterial(playerMat, crateMat, { friction: 0.2, restitution: 0.25 }),
    );

    this.audio = new AmbientAudioEngine(this.params);
    this.chamber = new TestChamberScene(this.scene, this.renderer, this.physicsWorld, chamberMat, crateMat);
    this.particles = new ZeroGoreParticleSystem(this.scene);
    this.boss = new BossPuppet(this.scene, this.physicsWorld, bossMat);
    this.portalGun = new PortalGunViewModel(this.camera, this.scene, this.chamber.gunPickupAnchor);
    this.portals = new PortalSystem(this.scene);

    this.boss.placeInObservationRoom();

    this.mechanisms = new ChamberMechanisms(this.scene, this.physicsWorld, chamberMat, {
      onBossLaunched: (spd) => this.triggerBossScream(spd),
      onBossIncinerated: () => {
        this.hud.showHrBroadcast(HR_BROADCAST_LINES.incinerated, 3600);
        this.hud.showBossCaption('停下！我明天批准双休——期权全给你啊！！', 2200);
        this.cameraShake = Math.max(this.cameraShake, 0.14 * this.params.hitstopShake);
      },
      onBossRespawned: () => {
        this.hud.showHrBroadcast(HR_BROADCAST_LINES.respawned, 3200);
      },
    });

    this.intro = new IntroSequence({
      onPhaseChange: (phase, missionText) => {
        this.hud.setIntroMission(phase, missionText);
        this.controller.gunEquipped = this.portalGun.getIsEquipped();
      },
      onBossCaption: (text, ms) => this.hud.showBossCaption(text, ms),
      onHrBroadcast: (text, ms) => this.hud.showHrBroadcast(text, ms),
    });

    this.controller = new FirstPersonController(
      this.camera,
      this.canvas,
      this.physicsWorld,
      playerMat,
      this.audio,
      {
        onPointerLockChange: () => this.refreshHudState(),
        onFirePortal: (color) => this.handleFirePortal(color),
        onPressInteractE: () => this.handleInteractE(),
        onPressThrowF: () => this.handlePowerThrowF(),
        onShoveBossUnarmed: (dir) => this.triggerBossHitAndShove(dir, 4.8),
      },
    );

    const consoleMount = document.getElementById('tuning-console') as HTMLElement;
    this.consoleUI = new TuningConsole(consoleMount, this.params, {
      onParamsChange: (next) => this.applyTuningParams(next),
      onSelectPreset: (presetId: BossPresetId) => {
        this.boss.faceCanvas.setPreset(presetId);
        this.audio.playDialTick(0.8);
      },
      onUploadLocalPhoto: async (file: File) => {
        await this.boss.faceCanvas.loadLocalImageFile(file);
        this.audio.playPunchInBeep();
      },
      onTestBossTalk: () => this.triggerBossTalk(),
      onTestBossHitAndShove: () => {
        this.mechanisms.forceRelease(this.audio);
        if (this.boss.isPinnedInObservation) {
          this.intro.skipToSandbox(this.chamber, this.boss, this.portalGun, this.audio);
        }
        const dir = new THREE.Vector3();
        this.boss.getHeadWorldPosition(dir).sub(this.controller.getPosition(new THREE.Vector3()));
        dir.y = 0;
        if (dir.lengthSq() < 0.01) dir.set(0.25, 0, -1);
        this.triggerBossHitAndShove(dir.normalize(), 4.8);
      },
      onQuickPortalLoopDemo: () => this.triggerQuickInfiniteLoopDemo(),
      onResetBoss: () => {
        this.mechanisms.forceRelease(this.audio);
        if (this.boss.isPinnedInObservation) {
          this.intro.skipToSandbox(this.chamber, this.boss, this.portalGun, this.audio);
        } else {
          this.boss.resetPosition(true);
        }
        this.audio.playDialTick(0.5);
      },
      onCloseConsole: () => this.closeConsoleAndResume(),
      onDialTick: (norm) => this.audio.playDialTick(norm),
    });

    const entryMount = document.getElementById('entry-overlay') as HTMLElement;
    const hudMount = document.getElementById('hud-layer') as HTMLElement;
    this.hud = new HudOverlay(entryMount, hudMount, {
      onPunchIn: () => {
        this.audio.unlock();
        this.audio.playPunchInBeep();
        this.canvas.focus();
        this.controller.controlsEnabled = true;
        this.controller.requestPointerLock();
        this.intro.start(this.boss, this.portalGun);
        this.refreshHudState();
      },
      onOpenConsoleClick: () => {
        if (!this.hud.isEntered()) return;
        this.toggleTuningConsole();
      },
      onResumePointerLock: () => {
        if (!this.hud.isEntered() || this.consoleUI.getIsOpen()) return;
        this.canvas.focus();
        this.controller.requestPointerLock();
      },
      onSkipIntro: () => {
        this.mechanisms.forceRelease(this.audio);
        this.intro.skipToSandbox(this.chamber, this.boss, this.portalGun, this.audio);
        this.controller.gunEquipped = true;
        this.canvas.focus();
        this.refreshHudState();
      },
    });

    this.applyTuningParams(this.params);
    this.bindGlobalShortcuts();
    this.exposeQaInspectionHook();
    this.animate();
  }

  private handleFirePortal(color: PortalColor): void {
    if (!this.portalGun.getIsEquipped()) return;

    this.portalGun.triggerFireRecoil(color);
    const muzzlePos = this.portalGun.getMuzzleWorldPosition(this.camera, new THREE.Vector3());
    const allowObsHit = this.intro.phase === 'awaiting-boss-pull';

    const result = this.portals.firePortal(
      color,
      this.camera,
      muzzlePos,
      this.chamber.portalableSurfaces,
      this.chamber.observationPortalTargets,
      allowObsHit,
    );

    if (result.hitObservationRoom && allowObsHit) {
      this.audio.playPortalFire(color);
      this.intro.triggerObservationBreach(
        color,
        this.chamber,
        this.boss,
        this.portals,
        this.particles,
        this.audio,
      );
      this.cameraShake = Math.max(this.cameraShake, 0.14 * this.params.hitstopShake);
      return;
    }

    if (result.placed) {
      this.audio.playPortalFire(color);
    } else {
      this.audio.playPortalInvalid();
    }
  }

  private handleInteractE(): void {
    const playerPos = this.controller.getPosition(new THREE.Vector3());
    if (this.intro.tryPickupGunByInteract(playerPos, this.chamber, this.portalGun, this.audio)) {
      this.controller.gunEquipped = true;
      return;
    }

    const target = this.controller.getCurrentTarget();
    if (!this.mechanisms.getGrabbedEntity() && target?.type === 'loose-panel') {
      this.chamber.toggleEasterEggPanel();
      this.audio.playDialTick(0.25);
      return;
    }

    // Gate sci-fi Gravity Traction Beam on Portal Gun being equipped!
    if (!this.portalGun.getIsEquipped()) return;

    this.mechanisms.toggleGravityGrab(this.camera, this.boss, this.chamber.crates, this.audio);
    const holding = this.mechanisms.getGrabbedEntity() !== null;
    this.controller.isHoldingObject = holding;
    this.portalGun.setGravityActive(holding);
  }

  private handlePowerThrowF(): void {
    const thrown = this.mechanisms.releaseGrab(true, this.camera, this.audio);
    if (thrown) {
      this.controller.isHoldingObject = false;
      this.portalGun.setGravityActive(false);
      if (thrown.kind === 'boss') {
        this.triggerBossScream(18);
      }
    }
  }

  /**
   * Unobstructed column (-2.0, -0.4) clear of all 9 ceiling light fixtures and the respawn chute!
   */
  private triggerQuickInfiniteLoopDemo(): void {
    this.mechanisms.forceRelease(this.audio);
    if (this.intro.phase !== 'sandbox-active') {
      this.intro.skipToSandbox(this.chamber, this.boss, this.portalGun, this.audio);
      this.controller.gunEquipped = true;
    }
    const loopX = -2.0;
    const loopZ = -0.4;
    this.portals.placePortalDirect('blue', new THREE.Vector3(loopX, 0, loopZ), new THREE.Vector3(0, 1, 0), 'floor');
    this.portals.placePortalDirect(
      'orange',
      new THREE.Vector3(loopX, CHAMBER_DIM.height, loopZ),
      new THREE.Vector3(0, -1, 0),
      'ceiling',
    );
    this.audio.playPortalFire('blue');
    window.setTimeout(() => this.audio.playPortalFire('orange'), 120);
    this.boss.releaseIntoChamber(new THREE.Vector3(loopX, 5.4, loopZ), new THREE.Vector3(0, -6.5, 0));
    this.triggerBossScream(15);
    this.hud.showHrBroadcast(
      '【测试演示】已开启地板蓝门 + 天花板橙门无限加速下坠！现在对墙面右键打橙门即可炮弹拍墙！',
      4500,
    );
  }

  private applyTuningParams(next: TuningParams): void {
    this.params = { ...next };
    this.physicsWorld.gravity.set(0, -9.82 * this.params.gravityScale, 0);
    this.audio.applyParams(this.params);
    this.vignetteEl.style.setProperty('--dread-level', String(this.params.overtimeDread));
  }

  private triggerBossTalk(): void {
    const line = BOSS_BUZZWORDS[this.buzzwordIdx % BOSS_BUZZWORDS.length];
    this.buzzwordIdx++;
    this.audio.playBossSpeechBurst(2.7);
    this.boss.faceCanvas.triggerCaption(line, 2.9);
    this.hud.showBossCaption(line, 2900);
  }

  private triggerBossScream(speed: number): void {
    if (!this.boss.canScreamNow()) return;
    const line = BOSS_SCREAM_CAPTIONS[this.screamIdx % BOSS_SCREAM_CAPTIONS.length];
    this.screamIdx++;
    this.audio.playBossScream(speed);
    this.boss.faceCanvas.triggerCaption(line, 2.4);
    this.hud.showBossCaption(line, 2400);
  }

  private triggerBossHitAndShove(direction: THREE.Vector3, strength: number): void {
    this.boss.shove(direction, strength, true);
    this.audio.playImpactShove(this.params.crtGlitch);
    const headPos = this.boss.getHeadWorldPosition(new THREE.Vector3());
    this.particles.emitImpactBurst(headPos, 22);
    this.hitstopTimer = Math.max(this.hitstopTimer, 0.025 * this.params.hitstopShake);
    this.cameraShake = Math.min(0.2, (0.075 + this.params.crtGlitch * 0.04) * this.params.hitstopShake);
  }

  /**
   * Anti-tunneling & anti-OOB safety guard:
   * Caps maximum dynamic speed and ensures neither Boss, Crates, nor Player (including eye height!) can escape bounds.
   */
  private enforceChamberSafetyBounds(): void {
    const clampBody = (body: CANNON.Body, maxSpeed: number, minY: number, maxY: number, margin: number) => {
      const speed = body.velocity.length();
      if (speed > maxSpeed) {
        body.velocity.scale(maxSpeed / speed, body.velocity);
      }

      const limX = CHAMBER_DIM.halfW - margin;
      const limZ = CHAMBER_DIM.halfD - margin;

      if (body.position.x > limX) {
        body.position.x = limX;
        if (body.velocity.x > 0) body.velocity.x *= -0.45;
      } else if (body.position.x < -limX) {
        body.position.x = -limX;
        if (body.velocity.x < 0) body.velocity.x *= -0.45;
      }

      if (body.position.z > limZ) {
        body.position.z = limZ;
        if (body.velocity.z > 0) body.velocity.z *= -0.45;
      } else if (body.position.z < -limZ) {
        body.position.z = -limZ;
        if (body.velocity.z < 0) body.velocity.z *= -0.45;
      }

      if (body.position.y < minY) {
        body.position.y = minY;
        if (body.velocity.y < 0) body.velocity.y *= -0.35;
      } else if (body.position.y > maxY) {
        body.position.y = maxY;
        if (body.velocity.y > 0) body.velocity.y *= -0.35;
      }
    };

    if (!this.boss.isPinnedInObservation && !this.boss.isIncinerated) {
      clampBody(this.boss.body, 38.0, 0.72, CHAMBER_DIM.height - 0.78, 0.52);
    }

    for (const crate of this.chamber.crates) {
      if (!crate.isIncinerating) {
        clampBody(crate.body, 36.0, 0.34, CHAMBER_DIM.height - 0.45, 0.42);
      }
    }

    // Player camera eye sits at body.y + 1.24 -> clamp body.y <= 5.85 so camera never clips ceiling (7.4m)!
    clampBody(this.controller.body, 22.0, 0.44, CHAMBER_DIM.height - 1.55, 0.56);
  }

  private toggleTuningConsole(): void {
    const nextOpen = this.consoleUI.toggle();
    if (nextOpen) {
      this.mechanisms.forceRelease(this.audio);
      this.portalGun.setGravityActive(false);
      this.controller.isHoldingObject = false;
      this.controller.controlsEnabled = false;
      this.controller.clearMovementKeys();
      this.controller.exitPointerLock();
    } else {
      this.canvas.focus();
      this.controller.controlsEnabled = true;
      this.controller.requestPointerLock();
    }
    this.refreshHudState();
  }

  private closeConsoleAndResume(): void {
    if (!this.consoleUI.getIsOpen()) return;
    this.consoleUI.setOpen(false);
    this.canvas.focus();
    this.controller.controlsEnabled = true;
    this.controller.requestPointerLock();
    this.refreshHudState();
  }

  private refreshHudState(): void {
    this.hud.updateState(
      this.controller.isLocked,
      this.consoleUI.getIsOpen(),
      this.controller.getCurrentTarget(),
      this.portals.getPortal('blue') !== null,
      this.portals.getPortal('orange') !== null,
    );
  }

  private bindGlobalShortcuts(): void {
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.code === 'Tab' || e.key === 'Tab' || e.keyCode === 9) {
          e.preventDefault();
          e.stopPropagation();
          if (e.repeat || !this.hud.isEntered()) return;
          this.toggleTuningConsole();
        } else if (e.code === 'KeyK' && !e.repeat) {
          if (this.hud.isEntered() && this.intro.phase !== 'sandbox-active') {
            this.mechanisms.forceRelease(this.audio);
            this.intro.skipToSandbox(this.chamber, this.boss, this.portalGun, this.audio);
            this.controller.gunEquipped = true;
            this.refreshHudState();
          }
        }
      },
      { capture: true },
    );

    window.addEventListener('blur', () => {
      this.mechanisms.forceRelease(this.audio);
      this.portalGun.setGravityActive(false);
      this.controller.isHoldingObject = false;
    });

    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });
  }

  private exposeQaInspectionHook(): void {
    (window as unknown as Record<string, unknown>).__LOOP_HR_QA__ = {
      getState: () => ({
        phase: this.intro.phase,
        gunEquipped: this.portalGun.getIsEquipped(),
        params: { ...this.params },
        bossPos: {
          x: Number(this.boss.body.position.x.toFixed(2)),
          y: Number(this.boss.body.position.y.toFixed(2)),
          z: Number(this.boss.body.position.z.toFixed(2)),
        },
        bossSpeed: Number(this.boss.body.velocity.length().toFixed(2)),
        bossIncinerated: this.boss.isIncinerated,
        bossInObs: this.boss.isPinnedInObservation,
        hasBluePortal: this.portals.getPortal('blue') !== null,
        hasOrangePortal: this.portals.getPortal('orange') !== null,
      }),
      triggerInfiniteLoop: () => this.triggerQuickInfiniteLoopDemo(),
      fireWallCannonball: () => {
        this.portals.placePortalDirect('orange', new THREE.Vector3(-4.5, 2.5, -7.0), new THREE.Vector3(0, 0, 1), 'wall');
        this.audio.playPortalFire('orange');
      },
      tossBossIntoIncinerator: () => {
        this.mechanisms.forceRelease(this.audio);
        if (this.intro.phase !== 'sandbox-active') {
          this.intro.skipToSandbox(this.chamber, this.boss, this.portalGun, this.audio);
        }
        this.boss.releaseIntoChamber(new THREE.Vector3(5.4, 2.1, -4.7), new THREE.Vector3(0, -5, 0));
      },
    };
  }

  private animate = (): void => {
    requestAnimationFrame(this.animate);

    const now = performance.now();
    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      if (this.cameraShake > 0.001) {
        const shakeX = (Math.random() - 0.5) * this.cameraShake;
        const shakeY = (Math.random() - 0.5) * this.cameraShake;
        this.camera.position.x += shakeX;
        this.camera.position.y += shakeY;
        this.renderer.render(this.scene, this.camera);
        this.camera.position.x -= shakeX;
        this.camera.position.y -= shakeY;
      } else {
        this.renderer.render(this.scene, this.camera);
      }
      return;
    }

    this.elapsed += dt;

    // 1) Snapshot ALL dynamic pre-step positions & velocities BEFORE physicsWorld.step()!
    this.boss.capturePreStepState();
    this.portals.capturePreStepBodies(this.chamber.crates, this.controller.body);

    // 2) Step cannon-es physics cleanly + enforce strict anti-OOB safety bounds
    this.physicsWorld.step(1 / 60, dt, 3);
    this.enforceChamberSafetyBounds();

    // 3) Evaluate Portals FIRST using pre-step velocities so floor/ceiling bounces NEVER break infinite loops!
    const portalResult = this.portals.update(
      dt,
      this.elapsed,
      this.params,
      this.boss,
      this.chamber.crates,
      this.controller.body,
      this.audio,
    );
    for (const id of portalResult.teleportedBodyIds) {
      this.mechanisms.releaseIfBodyId(id, this.audio);
    }
    if (portalResult.bossTeleportSpeed > 12) {
      this.triggerBossScream(portalResult.bossTeleportSpeed);
    }

    // 4) Now detect genuine high-speed wall/floor slams (teleported Boss suppressed above!)
    const impactSpeed = this.boss.consumeHighSpeedImpact(dt);
    if (impactSpeed > 0) {
      const headPos = this.boss.getHeadWorldPosition(new THREE.Vector3());
      this.audio.playWallSlam(impactSpeed, this.params.crtGlitch);
      this.particles.emitImpactBurst(headPos, Math.min(34, Math.floor(14 + impactSpeed * 0.9)));
      this.hitstopTimer = 0.04 * this.params.hitstopShake;
      this.cameraShake = Math.min(0.24, (0.06 + impactSpeed * 0.0065) * this.params.hitstopShake);

      if (impactSpeed > 13.5) {
        this.triggerBossScream(impactSpeed);
      }

      if (
        this.boss.body.position.x > 5.8 &&
        Math.abs(this.boss.body.position.z - -1.55) < 2.6
      ) {
        this.chamber.forceOpenEasterEggPanel();
      }
    }

    // 5) Update audio scheduler & fetch real-time boss speech/scream envelope
    this.audio.update(dt);
    const speechAmp = this.audio.getSpeechEnvelope();

    // 6) Update FPS controls, 15s intro, mechanisms, chamber, boss, gun viewmodel & particles
    const showGunHint =
      this.intro.phase === 'intro-oppressive' || this.intro.phase === 'awaiting-gun-pickup';
    this.controller.update(
      dt,
      this.boss.isPinnedInObservation || this.boss.isIncinerated ? [] : this.boss.getRaycastTargets(),
      this.chamber.crates,
      this.chamber.loosePanelMesh,
      this.chamber.gunPickupAnchor,
      showGunHint,
    );

    const playerPos = this.controller.getPosition(new THREE.Vector3());
    this.intro.update(dt, playerPos, this.chamber, this.boss, this.portalGun, this.audio);

    const muzzlePos = this.portalGun.getMuzzleWorldPosition(this.camera, new THREE.Vector3());
    this.mechanisms.update(
      dt,
      this.elapsed,
      this.camera,
      muzzlePos,
      this.boss,
      this.chamber.crates,
      this.controller.body,
      this.chamber,
      this.particles,
      this.audio,
      this.params,
    );

    // Always keep controller & viewmodel gravity state cleanly in sync (even after auto-release!)
    const holding = this.mechanisms.getGrabbedEntity() !== null;
    this.controller.gunEquipped = this.portalGun.getIsEquipped();
    this.controller.isHoldingObject = holding;
    this.portalGun.setGravityActive(holding);

    this.chamber.update(dt, this.elapsed, this.params, this.audio);
    this.boss.update(dt, this.elapsed, speechAmp, this.params, playerPos);
    this.portalGun.update(dt, this.elapsed, this.controller.getMoveWeight());
    this.particles.update(dt, this.params.gravityScale);

    if (this.cameraShake > 0.001) {
      this.camera.position.x += (Math.random() - 0.5) * this.cameraShake;
      this.camera.position.y += (Math.random() - 0.5) * this.cameraShake;
      this.cameraShake = Math.max(0, this.cameraShake - dt * 0.55);
    }

    this.refreshHudState();
    this.renderer.render(this.scene, this.camera);
  };
}

new LoopHrOvertimeApp();
