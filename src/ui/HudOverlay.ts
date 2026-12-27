import type { IntroPhase } from '../types';
import type { InteractionTarget } from '../controls/FirstPersonController';

export interface HudCallbacks {
  onPunchIn: () => void;
  onOpenConsoleClick: () => void;
  onResumePointerLock: () => void;
  onSkipIntro: () => void;
}

/**
 * Stage 2 HUD Overlay:
 * - Cold corporate late-night punch-in splash ("深夜加班打卡进入")
 * - Top-right "跳过开场 [K]" button during the 15-second intro sequence
 * - Portal-inspired dual-bracket crosshair showing Blue & Orange active portal indicator rings!
 * - Mission objective strip + HR Broadcast banner + Boss Corporate Buzzword caption bar
 */
export class HudOverlay {
  private hasEntered = false;
  private reticleEl!: HTMLDivElement;
  private blueArcEl!: HTMLSpanElement;
  private orangeArcEl!: HTMLSpanElement;
  private interactPromptEl!: HTMLDivElement;
  private resumeBannerEl!: HTMLDivElement;
  private captionBarEl!: HTMLDivElement;
  private captionTextEl!: HTMLSpanElement;
  private hrBannerEl!: HTMLDivElement;
  private hrTextEl!: HTMLSpanElement;
  private missionStripEl!: HTMLDivElement;
  private missionTextEl!: HTMLSpanElement;
  private skipIntroBtnEl!: HTMLButtonElement;
  private topBarEl!: HTMLDivElement;

  private captionHideTimeout: number | null = null;
  private hrHideTimeout: number | null = null;

  constructor(
    private entryMountEl: HTMLElement,
    private hudMountEl: HTMLElement,
    private callbacks: HudCallbacks,
  ) {
    this.buildEntryOverlay();
    this.buildInGameHud();
  }

  public isEntered(): boolean {
    return this.hasEntered;
  }

  private buildEntryOverlay(): void {
    this.entryMountEl.className =
      'fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#05080d]/78 backdrop-blur-[5px] transition-opacity duration-300';

    this.entryMountEl.innerHTML = `
      <main class="punch-card w-full max-w-[560px] rounded-[3px] p-6 sm:p-7 relative">
        <span class="lab-screw absolute top-3 left-3"></span>
        <span class="lab-screw absolute top-3 right-3"></span>
        <span class="lab-screw absolute bottom-3 left-3"></span>
        <span class="lab-screw absolute bottom-3 right-3"></span>

        <div class="flex items-center justify-between border-b border-[#252f3d] pb-3 mb-5">
          <div class="font-lab-mono text-[11px] tracking-[0.14em] text-[#8ea0b5] uppercase">
            LOOP HR // FLOOR 38 // CHAMBER 0996
          </div>
          <div class="flex items-center gap-2 font-lab-mono text-[11px] text-[#e84b40]">
            <span class="w-2 h-2 rounded-full bg-[#e84b40] shadow-[0_0_8px_#e84b40] animate-led-blink"></span>
            <span>FRI 23:42</span>
          </div>
        </div>

        <div class="mb-5">
          <p class="font-lab-mono text-[11px] tracking-[0.18em] text-[#6ec6cf] uppercase mb-1.5">
            LOOP HR: OVERTIME · STAGE 02
          </p>
          <h1 class="text-[24px] sm:text-[28px] font-bold tracking-tight text-[#e6edf5] leading-snug">
            闭环实验室：深夜抗压测试
          </h1>
          <p class="mt-2.5 text-[13px] leading-relaxed text-[#92a2b5]">
            高管已在二楼暖黄观察室就位监视。打卡入场后可体验 15 秒深夜施压铺垫（支持跳过），拾取工位桌上的【业务闭环传送枪】，把老板从二楼直接拽进测试间，用传送门、引力光束、弹射板与焚化炉开启物理沟通。
          </p>
        </div>

        <div class="lab-module-well rounded-[2px] p-3 mb-5 grid grid-cols-2 sm:grid-cols-3 gap-2 font-lab-mono text-[10.5px]">
          <div class="flex items-center gap-2 text-[#b8c6d6]">
            <kbd class="px-1.5 py-0.5 rounded-[2px] bg-[#1c242e] border border-[#324052] text-[#e2eaf3]">WASD/SPACE</kbd>
            <span>移动跳跃</span>
          </div>
          <div class="flex items-center gap-2 text-[#7bd3f7]">
            <kbd class="px-1.5 py-0.5 rounded-[2px] bg-[#122636] border border-[#246082] text-[#9be4ff]">左/右键</kbd>
            <span>蓝/橙传送门</span>
          </div>
          <div class="flex items-center gap-2 text-[#b8c6d6]">
            <kbd class="px-1.5 py-0.5 rounded-[2px] bg-[#1c242e] border border-[#324052] text-[#e2eaf3]">E / F</kbd>
            <span>引力抓举/甩砸</span>
          </div>
          <div class="flex items-center gap-2 text-[#e6bd7b] col-span-2 sm:col-span-3">
            <kbd class="px-1.5 py-0.5 rounded-[2px] bg-[#2a2114] border border-[#6e5025] text-[#f4cc88]">TAB</kbd>
            <span>呼出/收起旋钮调参台（动量倍率 · 顿帧震屏 · 本地换脸）</span>
          </div>
        </div>

        <button
          id="btn-punch-in"
          type="button"
          class="w-full py-3.5 px-5 rounded-[2px] bg-[#d6dde5] hover:bg-[#e9eff5] active:translate-y-[1px] text-[#0c1117] font-bold text-[14px] tracking-[0.06em] transition cursor-pointer flex items-center justify-center gap-3 shadow-[0_6px_24px_rgba(0,0,0,0.45)]"
        >
          <span>深夜加班打卡进入</span>
          <span class="font-lab-mono text-[11px] font-semibold px-2 py-0.5 rounded-[2px] bg-[#0d131a] text-[#dce5ef]">
            PUNCH IN
          </span>
        </button>

        <div class="mt-4 pt-3 border-t border-[#1e2733] flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-[#78889b]">
          <span class="text-[#8cbac4]">🔒 100% 浏览器本地处理，照片绝不上传服务器</span>
          <span class="font-lab-mono">ZERO EXTERNAL ASSETS</span>
        </div>
      </main>
    `;

    const punchInBtn = this.entryMountEl.querySelector('#btn-punch-in') as HTMLButtonElement;
    punchInBtn.addEventListener('click', () => {
      punchInBtn.blur();
      this.hasEntered = true;
      this.entryMountEl.classList.add('opacity-0', 'pointer-events-none');
      this.topBarEl.classList.remove('opacity-0');
      this.callbacks.onPunchIn();
    });
  }

  private buildInGameHud(): void {
    this.hudMountEl.innerHTML = `
      <!-- Top-left chamber badge & Tab button -->
      <div id="hud-top-bar" class="opacity-0 transition-opacity duration-300 fixed top-3.5 left-4 flex items-center gap-2 pointer-events-auto">
        <div class="px-2.5 py-1 rounded-[2px] bg-[#0b1016]/85 border border-[#283444] font-lab-mono text-[10.5px] text-[#a9bacd] flex items-center gap-2 backdrop-blur-xs">
          <span class="w-1.5 h-1.5 rounded-full bg-[#e03c31] animate-led-blink"></span>
          <span>38F · CHAMBER 0996</span>
        </div>
        <button
          id="hud-open-console-btn"
          type="button"
          class="lab-btn px-2.5 py-1 rounded-[2px] font-lab-mono text-[10.5px] text-[#d3dce6] cursor-pointer"
        >
          [TAB] 旋钮台 / 换脸
        </button>
      </div>

      <!-- Top-right Skip Intro button (visible during 15s intro sequence) -->
      <button
        id="btn-skip-intro"
        type="button"
        class="hidden fixed top-3.5 right-4 z-25 pointer-events-auto lab-btn lab-btn-amber px-3.5 py-1.5 rounded-[2px] font-lab-mono text-[11px] font-semibold text-[#f5d08e] cursor-pointer shadow-lg"
      >
        跳过开场 [K] →
      </button>

      <!-- Top-center Mission Guidance Strip -->
      <div
        id="hud-mission-strip"
        class="hidden fixed top-13 left-1/2 -translate-x-1/2 max-w-[680px] w-[92vw] text-center pointer-events-none"
      >
        <div class="inline-flex items-center gap-2 px-3.5 py-1 rounded-[2px] bg-[#0b121a]/86 border border-[#2c4354] text-[11.5px] text-[#c7e6f0] shadow-md">
          <span class="w-1.5 h-1.5 rounded-full bg-[#38d2f0]"></span>
          <span id="hud-mission-text"></span>
        </div>
      </div>

      <!-- HR Cold Intercom Broadcast Toast -->
      <div
        id="hud-hr-banner"
        class="hidden fixed top-23 left-1/2 -translate-x-1/2 max-w-[660px] w-[90vw] text-center pointer-events-none"
      >
        <div class="inline-flex items-center gap-2.5 px-4 py-2 rounded-[2px] bg-[#160d0e]/92 border border-[#732d2d] shadow-[0_8px_24px_rgba(0,0,0,0.65)]">
          <span class="font-lab-mono text-[10px] font-bold px-1.5 py-0.5 rounded-[2px] bg-[#7a1e1e] text-[#ffd4d0]">
            HR PA
          </span>
          <span id="hud-hr-text" class="text-[12.5px] font-medium text-[#f2dad7]"></span>
        </div>
      </div>

      <!-- Unlocked cursor subtle resume bar -->
      <div
        id="hud-resume-banner"
        class="hidden fixed bottom-20 left-1/2 -translate-x-1/2 pointer-events-auto"
      >
        <button
          id="hud-resume-btn"
          type="button"
          class="px-4 py-1.5 rounded-[2px] bg-[#10161e]/92 border border-[#3a4a5e] hover:border-[#6ec6cf] text-[11.5px] text-[#d5e0ec] shadow-lg cursor-pointer transition"
        >
          视角已释放 · 点击画面恢复锁定视角，或按 <kbd class="font-lab-mono px-1 text-[#f0c780]">TAB</kbd> 调参
        </button>
      </div>

      <!-- Portal-style dual Blue/Orange Aperture crosshair -->
      <div id="hud-reticle" class="hidden fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center">
        <div class="relative w-7 h-7 flex items-center justify-center">
          <span id="reticle-blue-arc" class="absolute inset-0 rounded-full border-2 border-transparent border-l-[#1eb8ff]/40 border-t-[#1eb8ff]/40 -rotate-45 transition-all duration-100"></span>
          <span id="reticle-orange-arc" class="absolute inset-0 rounded-full border-2 border-transparent border-r-[#ff7d1a]/40 border-b-[#ff7d1a]/40 -rotate-45 transition-all duration-100"></span>
          <span class="reticle-dot w-1 h-1 rounded-full bg-[#e4f3fa]/90"></span>
        </div>
        <div
          id="hud-interact-prompt"
          class="hidden mt-3 px-2.5 py-0.5 rounded-[2px] bg-[#0a0f15]/88 border border-[#385060] font-lab-mono text-[11px] text-[#cdecf2] whitespace-nowrap"
        ></div>
      </div>

      <!-- Bottom-center Boss Corporate Buzzword / Scream Caption Bar -->
      <div
        id="hud-boss-caption"
        class="hidden fixed bottom-6 left-1/2 -translate-x-1/2 max-w-[640px] w-[90vw] text-center"
      >
        <div class="inline-flex items-center gap-2.5 px-4 py-2 rounded-[2px] bg-[#090e14]/92 border border-[#354656] shadow-[0_10px_28px_rgba(0,0,0,0.65)]">
          <span class="font-lab-mono text-[10.5px] font-bold px-1.5 py-0.5 rounded-[2px] bg-[#4a1c1c] text-[#f2a09a]">
            EXEC CRT
          </span>
          <span id="hud-boss-caption-text" class="text-[13px] font-medium text-[#e4ecf4]"></span>
        </div>
      </div>
    `;

    this.topBarEl = this.hudMountEl.querySelector('#hud-top-bar') as HTMLDivElement;
    this.reticleEl = this.hudMountEl.querySelector('#hud-reticle') as HTMLDivElement;
    this.blueArcEl = this.hudMountEl.querySelector('#reticle-blue-arc') as HTMLSpanElement;
    this.orangeArcEl = this.hudMountEl.querySelector('#reticle-orange-arc') as HTMLSpanElement;
    this.interactPromptEl = this.hudMountEl.querySelector('#hud-interact-prompt') as HTMLDivElement;
    this.resumeBannerEl = this.hudMountEl.querySelector('#hud-resume-banner') as HTMLDivElement;
    this.captionBarEl = this.hudMountEl.querySelector('#hud-boss-caption') as HTMLDivElement;
    this.captionTextEl = this.hudMountEl.querySelector('#hud-boss-caption-text') as HTMLSpanElement;
    this.hrBannerEl = this.hudMountEl.querySelector('#hud-hr-banner') as HTMLDivElement;
    this.hrTextEl = this.hudMountEl.querySelector('#hud-hr-text') as HTMLSpanElement;
    this.missionStripEl = this.hudMountEl.querySelector('#hud-mission-strip') as HTMLDivElement;
    this.missionTextEl = this.hudMountEl.querySelector('#hud-mission-text') as HTMLSpanElement;
    this.skipIntroBtnEl = this.hudMountEl.querySelector('#btn-skip-intro') as HTMLButtonElement;

    (this.hudMountEl.querySelector('#hud-open-console-btn') as HTMLButtonElement).addEventListener(
      'click',
      () => this.callbacks.onOpenConsoleClick(),
    );
    (this.hudMountEl.querySelector('#hud-resume-btn') as HTMLButtonElement).addEventListener(
      'click',
      () => this.callbacks.onResumePointerLock(),
    );
    this.skipIntroBtnEl.addEventListener('click', () => {
      this.callbacks.onSkipIntro();
    });
  }

  public setIntroMission(phase: IntroPhase, missionText: string): void {
    this.missionTextEl.textContent = missionText;
    this.missionStripEl.classList.remove('hidden');

    const showSkip =
      phase === 'intro-oppressive' ||
      phase === 'awaiting-gun-pickup' ||
      phase === 'awaiting-boss-pull';
    if (showSkip) {
      this.skipIntroBtnEl.classList.remove('hidden');
    } else {
      this.skipIntroBtnEl.classList.add('hidden');
    }
  }

  public updateState(
    isLocked: boolean,
    isConsoleOpen: boolean,
    target: InteractionTarget | null,
    hasBluePortal: boolean,
    hasOrangePortal: boolean,
  ): void {
    if (!this.hasEntered) {
      this.reticleEl.classList.add('hidden');
      this.resumeBannerEl.classList.add('hidden');
      return;
    }

    if (isConsoleOpen) {
      this.reticleEl.classList.add('hidden');
      this.resumeBannerEl.classList.add('hidden');
      this.skipIntroBtnEl.classList.add('opacity-0', 'pointer-events-none');
    } else {
      this.reticleEl.classList.remove('hidden');
      this.skipIntroBtnEl.classList.remove('opacity-0', 'pointer-events-none');
      if (isLocked) {
        this.resumeBannerEl.classList.add('hidden');
      } else {
        this.resumeBannerEl.classList.remove('hidden');
      }
    }

    // Light up Blue & Orange halves of the Portal reticle when portals are active!
    this.blueArcEl.style.borderLeftColor = hasBluePortal ? '#1eb8ff' : 'rgba(30,184,255,0.35)';
    this.blueArcEl.style.borderTopColor = hasBluePortal ? '#1eb8ff' : 'rgba(30,184,255,0.35)';
    this.orangeArcEl.style.borderRightColor = hasOrangePortal ? '#ff7d1a' : 'rgba(255,125,26,0.35)';
    this.orangeArcEl.style.borderBottomColor = hasOrangePortal ? '#ff7d1a' : 'rgba(255,125,26,0.35)';

    if (target && !isConsoleOpen) {
      this.interactPromptEl.textContent = target.label;
      this.interactPromptEl.classList.remove('hidden');
    } else {
      this.interactPromptEl.classList.add('hidden');
    }
  }

  public showBossCaption(text: string, durationMs = 2800): void {
    this.captionTextEl.textContent = `“${text}”`;
    this.captionBarEl.classList.remove('hidden');
    if (this.captionHideTimeout !== null) {
      window.clearTimeout(this.captionHideTimeout);
    }
    this.captionHideTimeout = window.setTimeout(() => {
      this.captionBarEl.classList.add('hidden');
      this.captionHideTimeout = null;
    }, durationMs);
  }

  public showHrBroadcast(text: string, durationMs = 4200): void {
    this.hrTextEl.textContent = text;
    this.hrBannerEl.classList.remove('hidden');
    if (this.hrHideTimeout !== null) {
      window.clearTimeout(this.hrHideTimeout);
    }
    this.hrHideTimeout = window.setTimeout(() => {
      this.hrBannerEl.classList.add('hidden');
      this.hrHideTimeout = null;
    }, durationMs);
  }
}
