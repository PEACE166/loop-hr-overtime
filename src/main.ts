import './styles/index.css';
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import {
  BOSS_BUZZWORDS,
  DEFAULT_TUNING_PARAMS,
  type BossPresetId,
  type TuningParams,
} from './types';
import { AmbientAudioEngine } from './audio/AmbientAudioEngine';
import { TestChamberScene } from './scene/TestChamberScene';
import { ZeroGoreParticleSystem } from './scene/ParticleSystem';
import { BossPuppet } from './boss/BossPuppet';
import { FirstPersonController } from './controls/FirstPersonController';
import { TuningConsole } from './ui/TuningConsole';
import { HudOverlay } from './ui/HudOverlay';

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
  private controller: FirstPersonController;
  private consoleUI: TuningConsole;
  private hud: HudOverlay;

  private lastTime = performance.now();
  private elapsed = 0;
  private buzzwordIdx = 0;
  private cameraShake = 0;

  constructor() {
    this.canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
    this.vignetteEl = document.getElementById('atmosphere-vignette') as HTMLDivElement;

    // 1) WebGL Renderer tuned for atmospheric PBR & crisp reflections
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
    this.renderer.toneMappingExposure = 1.05;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.08, 160);

    // 2) Physics World (cannon-es) with tuned surface contact materials
    this.physicsWorld = new CANNON.World();
    this.physicsWorld.gravity.set(0, -9.82 * this.params.gravityScale, 0);
    this.physicsWorld.broadphase = new CANNON.SAPBroadphase(this.physicsWorld);
    this.physicsWorld.allowSleep = false;

    const chamberMat = new CANNON.Material('chamber');
    const playerMat = new CANNON.Material('player');
    const bossMat = new CANNON.Material('boss');

    this.physicsWorld.addContactMaterial(
      new CANNON.ContactMaterial(playerMat, chamberMat, { friction: 0.0, restitution: 0.0 }),
    );
    this.physicsWorld.addContactMaterial(
      new CANNON.ContactMaterial(bossMat, chamberMat, { friction: 0.38, restitution: 0.28 }),
    );
    this.physicsWorld.addContactMaterial(
      new CANNON.ContactMaterial(playerMat, bossMat, { friction: 0.15, restitution: 0.45 }),
    );

    // 3) Core Subsystems
    this.audio = new AmbientAudioEngine(this.params);
    this.chamber = new TestChamberScene(this.scene, this.renderer, this.physicsWorld, chamberMat);
    this.particles = new ZeroGoreParticleSystem(this.scene);
    this.boss = new BossPuppet(this.scene, this.physicsWorld, bossMat);

    // 4) First-Person Controller
    this.controller = new FirstPersonController(
      this.camera,
      this.canvas,
      this.physicsWorld,
      playerMat,
      this.audio,
      {
        onPointerLockChange: () => this.refreshHudState(),
        onShoveBoss: (dir) => this.triggerBossHitAndShove(dir, 5.4),
        onToggleLoosePanel: () => {
          this.chamber.toggleEasterEggPanel();
          this.audio.playDialTick(0.2);
        },
      },
    );

    // 5) Tab-Key Industrial Rotary Tuning Console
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
        // Shove slightly angled away from camera so the user sees CRT head whip, red tie swing & upright bounce!
        const dir = new THREE.Vector3();
        this.boss.getHeadWorldPosition(dir).sub(this.controller.getPosition(new THREE.Vector3()));
        dir.y = 0;
        if (dir.lengthSq() < 0.01) dir.set(0.25, 0, -1);
        this.triggerBossHitAndShove(dir.normalize(), 4.6);
      },
      onResetBoss: () => {
        this.boss.resetPosition(true);
        this.audio.playDialTick(0.5);
      },
      onCloseConsole: () => this.closeConsoleAndResume(),
      onDialTick: (norm) => this.audio.playDialTick(norm),
    });

    // 6) Cold Corporate Punch-In Entry Overlay & Minimal In-Game HUD
    const entryMount = document.getElementById('entry-overlay') as HTMLElement;
    const hudMount = document.getElementById('hud-layer') as HTMLElement;
    this.hud = new HudOverlay(entryMount, hudMount, {
      onPunchIn: () => {
        this.audio.unlock();
        this.audio.playPunchInBeep();
        this.canvas.focus();
        this.controller.controlsEnabled = true;
        this.controller.requestPointerLock();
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
    });

    this.applyTuningParams(this.params);
    this.bindGlobalShortcuts();
    this.animate();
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

  private triggerBossHitAndShove(direction: THREE.Vector3, strength: number): void {
    this.boss.shove(direction, strength, true);
    this.audio.playImpactShove(this.params.crtGlitch);
    const headPos = this.boss.getHeadWorldPosition(new THREE.Vector3());
    this.particles.emitImpactBurst(headPos, 22);
    this.cameraShake = Math.min(0.14, 0.065 + this.params.crtGlitch * 0.05);
  }

  private toggleTuningConsole(): void {
    const nextOpen = this.consoleUI.toggle();
    if (nextOpen) {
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
        }
      },
      { capture: true },
    );

    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });
  }

  private animate = (): void => {
    requestAnimationFrame(this.animate);

    const now = performance.now();
    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;
    this.elapsed += dt;

    // 1) Step cannon-es physics world cleanly at fixed 60Hz substeps
    this.physicsWorld.step(1 / 60, dt, 3);

    // 2) Update audio scheduler & fetch real-time boss speech envelope
    this.audio.update(dt);
    const speechAmp = this.audio.getSpeechEnvelope();

    // 3) Update FPS controls, chamber environment, boss pseudo-ragdoll, and particles
    this.controller.update(dt, this.boss.getRaycastTargets(), this.chamber.loosePanelMesh);
    this.chamber.update(dt, this.elapsed, this.params, this.audio);
    this.boss.update(dt, this.elapsed, speechAmp, this.params, this.controller.getPosition());
    this.particles.update(dt, this.params.gravityScale);

    // 4) Micro screen-shake feedback on boss impact
    if (this.cameraShake > 0.001) {
      this.camera.position.x += (Math.random() - 0.5) * this.cameraShake;
      this.camera.position.y += (Math.random() - 0.5) * this.cameraShake;
      this.cameraShake = Math.max(0, this.cameraShake - dt * 0.42);
    }

    // 5) Update HUD reticle target state
    this.refreshHudState();

    this.renderer.render(this.scene, this.camera);
  };
}

new LoopHrOvertimeApp();
