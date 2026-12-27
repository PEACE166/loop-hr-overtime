import * as THREE from 'three';
import { HR_BROADCAST_LINES, type IntroPhase, type PortalColor } from '../types';
import type { AmbientAudioEngine } from '../audio/AmbientAudioEngine';
import type { BossPuppet } from '../boss/BossPuppet';
import type { TestChamberScene } from '../scene/TestChamberScene';
import type { PortalGunViewModel } from './PortalGunViewModel';
import type { PortalSystem } from './PortalSystem';
import type { ZeroGoreParticleSystem } from '../scene/ParticleSystem';

export interface IntroCallbacks {
  onPhaseChange: (phase: IntroPhase, missionText: string) => void;
  onBossCaption: (text: string, durationMs?: number) => void;
  onHrBroadcast: (text: string, durationMs?: number) => void;
}

export class IntroSequence {
  public phase: IntroPhase = 'waiting-punch-in';
  private timer = 0;
  private stepFlags = new Set<string>();
  private pendingTimeouts: number[] = [];

  constructor(private callbacks: IntroCallbacks) {}

  private schedule(fn: () => void, ms: number): void {
    const id = window.setTimeout(() => {
      this.pendingTimeouts = this.pendingTimeouts.filter((t) => t !== id);
      fn();
    }, ms);
    this.pendingTimeouts.push(id);
  }

  private clearScheduled(): void {
    for (const id of this.pendingTimeouts) {
      window.clearTimeout(id);
    }
    this.pendingTimeouts = [];
  }

  public start(boss: BossPuppet, portalGun: PortalGunViewModel): void {
    this.clearScheduled();
    this.phase = 'intro-oppressive';
    this.timer = 0;
    this.stepFlags.clear();
    boss.placeInObservationRoom();
    portalGun.setWorldPickupVisible(true);
    this.callbacks.onPhaseChange(
      this.phase,
      '抬头看二楼暖黄观察室：高管正在俯视评估你的抗压表现…（可随时前往右侧工位拾取传送枪）',
    );
  }

  public update(
    dt: number,
    playerPos: THREE.Vector3,
    chamber: TestChamberScene,
    boss: BossPuppet,
    portalGun: PortalGunViewModel,
    audio: AmbientAudioEngine,
  ): void {
    if (this.phase === 'waiting-punch-in' || this.phase === 'sandbox-active') return;

    this.timer += dt;

    if (this.phase === 'intro-oppressive' || this.phase === 'awaiting-gun-pickup') {
      if (this.timer >= 0.7 && !this.stepFlags.has('ping1')) {
        this.stepFlags.add('ping1');
        audio.playOfficeImPing(0.42);
        this.schedule(() => audio.playOfficeImPing(0.36), 240);
        const line = '都 23:42 了，怎么还在工位发呆？底层逻辑对齐了吗？';
        audio.playBossSpeechBurst(2.8);
        boss.faceCanvas.triggerCaption(line, 3.2);
        this.callbacks.onBossCaption(line, 3400);
      }

      if (this.timer >= 4.4 && !this.stepFlags.has('hr1')) {
        this.stepFlags.add('hr1');
        audio.playHrBroadcastMicBeep(0.34);
        this.callbacks.onHrBroadcast(HR_BROADCAST_LINES.introObserve, 4200);
      }

      if (this.timer >= 8.2 && !this.stepFlags.has('ping2')) {
        this.stepFlags.add('ping2');
        audio.playOfficeImPing(0.45);
        this.schedule(() => audio.playOfficeImPing(0.4), 190);
        this.schedule(() => audio.playOfficeImPing(0.42), 380);
        const line = '今晚不闭环，明天周六全体加测！把公司当家懂不懂？';
        audio.playBossSpeechBurst(2.9);
        boss.faceCanvas.triggerCaption(line, 3.2);
        this.callbacks.onBossCaption(line, 3500);
      }

      if (this.timer >= 11.4 && !this.stepFlags.has('gunHint')) {
        this.stepFlags.add('gunHint');
        this.phase = 'awaiting-gun-pickup';
        audio.playHrBroadcastMicBeep(0.32);
        this.callbacks.onHrBroadcast(HR_BROADCAST_LINES.introGunReady, 4500);
        this.callbacks.onPhaseChange(
          this.phase,
          '🎯 前往右侧蓝屏工位桌，走近或按 [E] 拾取【业务闭环传送枪】',
        );
      }

      const distToGun = playerPos.distanceTo(chamber.gunPickupAnchor);
      if (distToGun < 2.25) {
        this.equipPortalGun(portalGun, audio);
      }
    }
  }

  public tryPickupGunByInteract(
    playerPos: THREE.Vector3,
    chamber: TestChamberScene,
    portalGun: PortalGunViewModel,
    audio: AmbientAudioEngine,
  ): boolean {
    if (this.phase !== 'intro-oppressive' && this.phase !== 'awaiting-gun-pickup') return false;
    if (playerPos.distanceTo(chamber.gunPickupAnchor) < 3.4) {
      this.equipPortalGun(portalGun, audio);
      return true;
    }
    return false;
  }

  private equipPortalGun(portalGun: PortalGunViewModel, audio: AmbientAudioEngine): void {
    if (portalGun.getIsEquipped()) return;
    this.clearScheduled();
    portalGun.equip();
    audio.playGunPickup();
    this.phase = 'awaiting-boss-pull';
    this.callbacks.onHrBroadcast(HR_BROADCAST_LINES.introPullPrompt, 4600);
    this.callbacks.onPhaseChange(
      this.phase,
      '🎯 瞄准二楼暖黄观察室玻璃/墙面，点击【左键】或【右键】开传送门，把老板拽摔下来！',
    );
  }

  public triggerObservationBreach(
    firedColor: PortalColor,
    chamber: TestChamberScene,
    boss: BossPuppet,
    portals: PortalSystem,
    particles: ZeroGoreParticleSystem,
    audio: AmbientAudioEngine,
  ): void {
    if (this.phase !== 'awaiting-boss-pull') return;

    this.clearScheduled();
    this.phase = 'sandbox-active';
    chamber.shatterObservationGlass();
    audio.playGlassBreak();
    audio.playPortalWhoosh(24);
    audio.playBossScream(22);

    // Place exit portal cleanly on -Z front wall beside bannerFront so nothing overlaps!
    portals.placePortalDirect(firedColor, new THREE.Vector3(-3.4, 2.0, -7.0), new THREE.Vector3(0, 0, 1), 'wall');

    const launchOrigin = new THREE.Vector3(-0.2, 4.75, -6.15);
    boss.releaseIntoChamber(launchOrigin, new THREE.Vector3(0.4, -2.5, 6.4));
    boss.faceCanvas.addRandomImpactDecal();
    const panicLine = '卧槽？！我的手冲咖啡！！这不符合审批流程——！！';
    boss.faceCanvas.triggerCaption(panicLine, 3.2);
    this.callbacks.onBossCaption(panicLine, 3400);

    particles.emitImpactBurst(new THREE.Vector3(0, 4.6, -6.4), 28);

    this.schedule(() => {
      audio.playHrBroadcastMicBeep(0.32);
      this.callbacks.onHrBroadcast(HR_BROADCAST_LINES.bossPulled, 4500);
    }, 650);

    this.callbacks.onPhaseChange(
      this.phase,
      '左键蓝门 · 右键橙门 · E 引力抓举 · F 蓄力甩砸 · 弹射板/焚化炉已就绪 · TAB 调参',
    );
  }

  public skipToSandbox(
    chamber: TestChamberScene,
    boss: BossPuppet,
    portalGun: PortalGunViewModel,
    audio: AmbientAudioEngine,
  ): void {
    if (this.phase === 'sandbox-active') return;
    this.clearScheduled();
    this.phase = 'sandbox-active';
    portalGun.equip();
    chamber.shatterObservationGlass();
    boss.resetPosition(true);
    audio.playGunPickup();
    this.callbacks.onHrBroadcast('【系统】已跳过开场铺垫，传送枪与全部实验室机关已解锁！', 3400);
    this.callbacks.onPhaseChange(
      this.phase,
      '左键蓝门 · 右键橙门 · E 引力抓举 · F 蓄力甩砸 · 弹射板/焚化炉已就绪 · TAB 调参',
    );
  }
}
