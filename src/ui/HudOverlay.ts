import type { InteractionTarget } from '../controls/FirstPersonController';

export interface HudCallbacks {
  onPunchIn: () => void;
  onOpenConsoleClick: () => void;
  onResumePointerLock: () => void;
}

/**
 * Manages the cold corporate late-night punch-in splash overlay ("深夜加班打卡进入")
 * and the minimal in-game first-person HUD (Aperture reticle, interaction prompt,
 * unlocked-cursor resume strip, and boss buzzword caption banner).
 */
export class HudOverlay {
  private hasEntered = false;
  private reticleEl!: HTMLDivElement;
  private interactPromptEl!: HTMLDivElement;
  private resumeBannerEl!: HTMLDivElement;
  private captionBarEl!: HTMLDivElement;
  private captionTextEl!: HTMLSpanElement;
  private captionHideTimeout: number | null = null;
  private topBarEl!: HTMLDivElement;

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
      <main class="punch-card w-full max-w-[540px] rounded-[3px] p-6 sm:p-7 relative">
        <!-- Corner industrial fasteners -->
        <span class="lab-screw absolute top-3 left-3"></span>
        <span class="lab-screw absolute top-3 right-3"></span>
        <span class="lab-screw absolute bottom-3 left-3"></span>
        <span class="lab-screw absolute bottom-3 right-3"></span>

        <!-- Top corporate floor telemetry bar -->
        <div class="flex items-center justify-between border-b border-[#252f3d] pb-3 mb-5">
          <div class="font-lab-mono text-[11px] tracking-[0.14em] text-[#8ea0b5] uppercase">
            LOOP HR // FLOOR 38 // CHAMBER 01
          </div>
          <div class="flex items-center gap-2 font-lab-mono text-[11px] text-[#e84b40]">
            <span class="w-2 h-2 rounded-full bg-[#e84b40] shadow-[0_0_8px_#e84b40] animate-led-blink"></span>
            <span>FRI 23:42</span>
          </div>
        </div>

        <!-- Single semantic H1 -->
        <div class="mb-5">
          <p class="font-lab-mono text-[11px] tracking-[0.18em] text-[#6ec6cf] uppercase mb-1.5">
            LOOP HR: OVERTIME · STAGE 01
          </p>
          <h1 class="text-[24px] sm:text-[28px] font-bold tracking-tight text-[#e6edf5] leading-snug">
            闭环实验室：深夜抗压测试
          </h1>
          <p class="mt-2.5 text-[13px] leading-relaxed text-[#92a2b5]">
            38 楼测试间仅剩中央一盏冷白日光灯维持运转。高管正在二楼玻璃观察室俯视评估——请完成深夜打卡，进入测试间近距离检验抗压假人与实验室调参台。
          </p>
        </div>

        <!-- Keybinds summary strip -->
        <div class="lab-module-well rounded-[2px] p-3 mb-5 grid grid-cols-2 sm:grid-cols-3 gap-2 font-lab-mono text-[10.5px]">
          <div class="flex items-center gap-2 text-[#b8c6d6]">
            <kbd class="px-1.5 py-0.5 rounded-[2px] bg-[#1c242e] border border-[#324052] text-[#e2eaf3]">WASD</kbd>
            <span>移动走位</span>
          </div>
          <div class="flex items-center gap-2 text-[#b8c6d6]">
            <kbd class="px-1.5 py-0.5 rounded-[2px] bg-[#1c242e] border border-[#324052] text-[#e2eaf3]">SPACE</kbd>
            <span>跳跃</span>
          </div>
          <div class="flex items-center gap-2 text-[#b8c6d6]">
            <kbd class="px-1.5 py-0.5 rounded-[2px] bg-[#1c242e] border border-[#324052] text-[#e2eaf3]">MOUSE</kbd>
            <span>锁定视角</span>
          </div>
          <div class="flex items-center gap-2 text-[#b8c6d6]">
            <kbd class="px-1.5 py-0.5 rounded-[2px] bg-[#1c242e] border border-[#324052] text-[#e2eaf3]">左键/E</kbd>
            <span>轻推假人</span>
          </div>
          <div class="flex items-center gap-2 text-[#e6bd7b] col-span-2">
            <kbd class="px-1.5 py-0.5 rounded-[2px] bg-[#2a2114] border border-[#6e5025] text-[#f4cc88]">TAB</kbd>
            <span>呼出/收起工业旋钮调参台与换脸</span>
          </div>
        </div>

        <!-- Primary Punch-In CTA -->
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

        <!-- Privacy & Zero-Asset Guarantee -->
        <div class="mt-4 pt-3 border-t border-[#1e2733] flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-[#78889b]">
          <span class="text-[#8cbac4]">🔒 100% 浏览器本地处理，照片绝不上传服务器</span>
          <span class="font-lab-mono">WEB AUDIO + 3D PROCEDURAL</span>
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
      <!-- Top-left minimal chamber status bar -->
      <div id="hud-top-bar" class="opacity-0 transition-opacity duration-300 fixed top-3.5 left-4 flex items-center gap-2 pointer-events-auto">
        <div class="px-2.5 py-1 rounded-[2px] bg-[#0b1016]/82 border border-[#283444] font-lab-mono text-[10.5px] text-[#a9bacd] flex items-center gap-2 backdrop-blur-xs">
          <span class="w-1.5 h-1.5 rounded-full bg-[#e03c31] animate-led-blink"></span>
          <span>38F · TEST CHAMBER 01</span>
        </div>
        <button
          id="hud-open-console-btn"
          type="button"
          class="lab-btn px-2.5 py-1 rounded-[2px] font-lab-mono text-[10.5px] text-[#d3dce6] cursor-pointer"
        >
          [TAB] 旋钮调参台 / 换照片
        </button>
      </div>

      <!-- Unlocked cursor subtle resume bar (shown when ESC releases pointer lock while console closed) -->
      <div
        id="hud-resume-banner"
        class="hidden fixed top-14 left-1/2 -translate-x-1/2 pointer-events-auto"
      >
        <button
          id="hud-resume-btn"
          type="button"
          class="px-4 py-1.5 rounded-[2px] bg-[#10161e]/92 border border-[#3a4a5e] hover:border-[#6ec6cf] text-[12px] text-[#d5e0ec] shadow-lg cursor-pointer transition"
        >
          视角已释放 · 点击画面恢复第一人称控制，或按 <kbd class="font-lab-mono px-1 text-[#f0c780]">TAB</kbd> 调参
        </button>
      </div>

      <!-- Center minimal Aperture crosshair -->
      <div id="hud-reticle" class="hidden fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center">
        <div class="relative w-5 h-5 flex items-center justify-center">
          <span class="reticle-ring block w-4 h-4 rounded-full border border-[#d6e4f0]/45 transition-transform duration-100"></span>
          <span class="reticle-dot absolute w-1 h-1 rounded-full bg-[#e4f3fa]/85"></span>
        </div>
        <div
          id="hud-interact-prompt"
          class="hidden mt-3 px-2.5 py-0.5 rounded-[2px] bg-[#0a0f15]/85 border border-[#385060] font-lab-mono text-[11px] text-[#cdecf2] whitespace-nowrap"
        ></div>
      </div>

      <!-- Bottom-center Boss Corporate Buzzword Caption Bar -->
      <div
        id="hud-boss-caption"
        class="hidden fixed bottom-7 left-1/2 -translate-x-1/2 max-w-[640px] w-[90vw] text-center"
      >
        <div class="inline-flex items-center gap-2.5 px-4 py-2 rounded-[2px] bg-[#090e14]/90 border border-[#354656] shadow-[0_10px_28px_rgba(0,0,0,0.65)]">
          <span class="font-lab-mono text-[10.5px] font-bold px-1.5 py-0.5 rounded-[2px] bg-[#4a1c1c] text-[#f2a09a]">
            EXEC CRT
          </span>
          <span id="hud-boss-caption-text" class="text-[13px] font-medium text-[#e4ecf4]"></span>
        </div>
      </div>
    `;

    this.topBarEl = this.hudMountEl.querySelector('#hud-top-bar') as HTMLDivElement;
    this.reticleEl = this.hudMountEl.querySelector('#hud-reticle') as HTMLDivElement;
    this.interactPromptEl = this.hudMountEl.querySelector('#hud-interact-prompt') as HTMLDivElement;
    this.resumeBannerEl = this.hudMountEl.querySelector('#hud-resume-banner') as HTMLDivElement;
    this.captionBarEl = this.hudMountEl.querySelector('#hud-boss-caption') as HTMLDivElement;
    this.captionTextEl = this.hudMountEl.querySelector('#hud-boss-caption-text') as HTMLSpanElement;

    (this.hudMountEl.querySelector('#hud-open-console-btn') as HTMLButtonElement).addEventListener(
      'click',
      () => this.callbacks.onOpenConsoleClick(),
    );
    (this.hudMountEl.querySelector('#hud-resume-btn') as HTMLButtonElement).addEventListener(
      'click',
      () => this.callbacks.onResumePointerLock(),
    );
  }

  public updateState(isLocked: boolean, isConsoleOpen: boolean, target: InteractionTarget | null): void {
    if (!this.hasEntered) {
      this.reticleEl.classList.add('hidden');
      this.resumeBannerEl.classList.add('hidden');
      return;
    }

    // Show crosshair whenever console is closed (works in both pointer-lock & drag fallback)
    if (isConsoleOpen) {
      this.reticleEl.classList.add('hidden');
      this.resumeBannerEl.classList.add('hidden');
    } else {
      this.reticleEl.classList.remove('hidden');
      if (isLocked) {
        this.resumeBannerEl.classList.add('hidden');
      } else {
        this.resumeBannerEl.classList.remove('hidden');
      }
    }

    const ring = this.reticleEl.querySelector('.reticle-ring') as HTMLSpanElement;
    if (target && !isConsoleOpen) {
      this.interactPromptEl.textContent = target.label;
      this.interactPromptEl.classList.remove('hidden');
      ring.classList.add('scale-125', 'border-[#6ec6cf]');
    } else {
      this.interactPromptEl.classList.add('hidden');
      ring.classList.remove('scale-125', 'border-[#6ec6cf]');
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
}
