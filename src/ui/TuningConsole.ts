import {
  BOSS_PRESETS,
  DEFAULT_TUNING_PARAMS,
  type BossPresetId,
  type TuningParams,
  type TuningRecipeExport,
} from '../types';
import { BossFaceCanvas } from '../boss/BossFaceCanvas';
import { RotaryDial } from './RotaryDial';

export interface TuningConsoleCallbacks {
  onParamsChange: (params: TuningParams) => void;
  onSelectPreset: (presetId: BossPresetId) => void;
  onUploadLocalPhoto: (file: File) => Promise<void>;
  onTestBossTalk: () => void;
  onTestBossHitAndShove: () => void;
  onQuickPortalLoopDemo: () => void;
  onResetBoss: () => void;
  onCloseConsole: () => void;
  onDialTick?: (normalized: number) => void;
}

/**
 * Collapsible right-hand industrial retro Tab Tuning Console (Stage 2).
 * Houses 6 vertically draggable physical Rotary Dials:
 * - Overtime Dread, Gravity, Portal Boost, Hitstop & Shake, CRT Glitch, Office PTSD Audio
 * Plus 3 boss presets, 100% local photo upload with mandatory privacy caption,
 * instant test buttons (Talk, Hit/Shove, Infinite Portal Loop Demo, Reset), and Export JSON.
 */
export class TuningConsole {
  private isOpen = false;
  private params: TuningParams;
  private activeSource: BossPresetId | 'local-custom-photo' = 'balding-director';

  private panelEl!: HTMLDivElement;
  private presetButtons = new Map<BossPresetId, HTMLButtonElement>();
  private uploadStatusEl!: HTMLParagraphElement;
  private exportBtnEl!: HTMLButtonElement;
  private exportPreviewEl!: HTMLPreElement;
  private dials: RotaryDial[] = [];

  constructor(
    private mountEl: HTMLElement,
    initialParams: TuningParams,
    private callbacks: TuningConsoleCallbacks,
  ) {
    this.params = { ...initialParams };
    this.buildDom();
  }

  public getIsOpen(): boolean {
    return this.isOpen;
  }

  public setOpen(open: boolean): void {
    this.isOpen = open;
    if (open) {
      this.panelEl.classList.remove('translate-x-full', 'pointer-events-none');
      this.panelEl.classList.add('translate-x-0', 'pointer-events-auto');
    } else {
      this.panelEl.classList.remove('translate-x-0', 'pointer-events-auto');
      this.panelEl.classList.add('translate-x-full', 'pointer-events-none');
    }
  }

  public toggle(): boolean {
    this.setOpen(!this.isOpen);
    return this.isOpen;
  }

  private buildDom(): void {
    this.mountEl.className = 'fixed top-0 right-0 h-full z-30 pointer-events-none';

    const panel = document.createElement('div');
    panel.className = [
      'lab-rack-panel w-[408px] max-w-[94vw] h-full flex flex-col',
      'transform translate-x-full transition-transform duration-200 ease-out pointer-events-none',
    ].join(' ');
    this.panelEl = panel;

    const header = document.createElement('div');
    header.className = 'px-4 py-2.5 border-b border-[#252f3c] flex items-center justify-between bg-[#0f1319] shrink-0';
    header.innerHTML = `
      <div class="flex items-center gap-2.5">
        <span class="lab-screw"></span>
        <span class="w-2 h-2 rounded-full bg-[#e03c31] shadow-[0_0_8px_#e03c31] animate-led-blink"></span>
        <div>
          <h2 class="font-lab-mono text-[12px] font-bold tracking-[0.12em] text-[#dde4ec] uppercase">
            LAB TUNING CONSOLE // S2
          </h2>
          <p class="text-[10px] text-[#7a899b]">闭环实验室 · 物理与传送门旋钮台 [TAB]</p>
        </div>
      </div>
      <button
        id="console-close-btn"
        type="button"
        class="lab-btn font-lab-mono text-[10.5px] px-2.5 py-1 rounded-[2px] text-[#b9c6d4] cursor-pointer"
      >
        收起 [TAB]
      </button>
    `;
    panel.appendChild(header);

    const body = document.createElement('div');
    body.className = 'flex-1 overflow-y-auto lab-scroll px-3.5 py-3 space-y-3';

    // --- Section 01: 6 Tactile Rotary Dial Knobs (2x3 Grid) ---
    const dialSection = document.createElement('section');
    dialSection.innerHTML = `
      <div class="flex items-center justify-between mb-1.5">
        <span class="font-lab-mono text-[10px] tracking-[0.14em] text-[#8393a6] uppercase">
          01 // ANALOG DIAL PARAMETERS
        </span>
        <span class="font-lab-mono text-[9.5px] text-[#5e6e80]">鼠标上下拖拽 · 双击复位</span>
      </div>
    `;
    const dialGrid = document.createElement('div');
    dialGrid.className = 'grid grid-cols-2 gap-2';

    const dialConfigs = [
      {
        id: 'overtimeDread',
        labelZh: '深夜压抑度',
        labelEn: 'Overtime Dread',
        min: 0,
        max: 1,
        step: 0.01,
        defaultValue: DEFAULT_TUNING_PARAMS.overtimeDread,
        accentColor: '#6ec6cf',
        formatValue: (v: number) => `${Math.round(v * 100)}%`,
        onChange: (v: number) => {
          this.params.overtimeDread = v;
          this.emitChange();
        },
      },
      {
        id: 'gravityScale',
        labelZh: '重力系数',
        labelEn: 'Gravity',
        min: 0.15,
        max: 2.5,
        step: 0.05,
        defaultValue: DEFAULT_TUNING_PARAMS.gravityScale,
        accentColor: '#88d4ab',
        formatValue: (v: number) => `${v.toFixed(2)}G`,
        onChange: (v: number) => {
          this.params.gravityScale = v;
          this.emitChange();
        },
      },
      {
        id: 'portalBoost',
        labelZh: '传送门动量倍率',
        labelEn: 'Portal Boost',
        min: 0.8,
        max: 2.4,
        step: 0.05,
        defaultValue: DEFAULT_TUNING_PARAMS.portalBoost,
        accentColor: '#28b8ff',
        formatValue: (v: number) => `${v.toFixed(2)}x`,
        onChange: (v: number) => {
          this.params.portalBoost = v;
          this.emitChange();
        },
      },
      {
        id: 'hitstopShake',
        labelZh: '打击顿帧与震屏',
        labelEn: 'Hitstop & Shake',
        min: 0,
        max: 2.0,
        step: 0.05,
        defaultValue: DEFAULT_TUNING_PARAMS.hitstopShake,
        accentColor: '#ff8a2b',
        formatValue: (v: number) => `${v.toFixed(2)}x`,
        onChange: (v: number) => {
          this.params.hitstopShake = v;
          this.emitChange();
        },
      },
      {
        id: 'crtGlitch',
        labelZh: 'CRT 故障感',
        labelEn: 'Glitch & Warp',
        min: 0,
        max: 1,
        step: 0.01,
        defaultValue: DEFAULT_TUNING_PARAMS.crtGlitch,
        accentColor: '#e05b4f',
        formatValue: (v: number) => `${Math.round(v * 100)}%`,
        onChange: (v: number) => {
          this.params.crtGlitch = v;
          this.emitChange();
        },
      },
      {
        id: 'ptsdAudio',
        labelZh: 'PTSD 音效浓度',
        labelEn: 'Office PTSD Audio',
        min: 0,
        max: 1,
        step: 0.01,
        defaultValue: DEFAULT_TUNING_PARAMS.ptsdAudio,
        accentColor: '#e29b38',
        formatValue: (v: number) => `${Math.round(v * 100)}%`,
        onChange: (v: number) => {
          this.params.ptsdAudio = v;
          this.emitChange();
        },
      },
    ];

    for (const cfg of dialConfigs) {
      const dial = new RotaryDial({
        ...cfg,
        onTickAudio: (norm) => this.callbacks.onDialTick?.(norm),
      });
      this.dials.push(dial);
      dialGrid.appendChild(dial.element);
    }
    dialSection.appendChild(dialGrid);
    body.appendChild(dialSection);

    // --- Section 02: Boss CRT Local Photo Pipeline ---
    const bossSection = document.createElement('section');
    bossSection.className = 'lab-module-well rounded-sm p-2.5 space-y-2.5';
    bossSection.innerHTML = `
      <div class="flex items-center justify-between">
        <span class="font-lab-mono text-[10px] tracking-[0.14em] text-[#8393a6] uppercase">
          02 // BOSS CRT FACE PIPELINE
        </span>
        <span class="font-lab-mono text-[9.5px] text-[#6ec6cf]">CANVAS 2D LOCAL</span>
      </div>
    `;

    const presetRow = document.createElement('div');
    presetRow.className = 'grid grid-cols-3 gap-2';

    for (const preset of BOSS_PRESETS) {
      const thumbUrl = BossFaceCanvas.generatePresetThumbnail(preset.id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = `preset-btn-${preset.id}`;
      btn.className = [
        'group rounded-[2px] p-1.5 text-left border transition-colors cursor-pointer bg-[#12171f]',
        preset.id === this.activeSource
          ? 'border-[#6ec6cf] bg-[#16232b]'
          : 'border-[#25303d] hover:border-[#495b70]',
      ].join(' ');

      btn.innerHTML = `
        <div class="w-full aspect-square overflow-hidden rounded-[2px] border border-[#2a3644] mb-1 bg-[#0b0f14]">
          <img src="${thumbUrl}" alt="${preset.name}" class="w-full h-full object-cover" />
        </div>
        <div class="text-[11px] font-semibold text-[#d9e1ea] leading-tight truncate">${preset.name}</div>
        <div class="font-lab-mono text-[9px] text-[#6f7f91] truncate mt-0.5">${preset.title}</div>
      `;
      btn.addEventListener('click', () => {
        this.activeSource = preset.id;
        this.updatePresetSelectionVisuals();
        this.uploadStatusEl.textContent = `当前形象：内置预设 · ${preset.name}`;
        this.callbacks.onSelectPreset(preset.id);
      });

      this.presetButtons.set(preset.id, btn);
      presetRow.appendChild(btn);
    }
    bossSection.appendChild(presetRow);

    const uploadWrap = document.createElement('div');
    uploadWrap.className = 'pt-1 border-t border-[#202935] space-y-1.5';
    uploadWrap.innerHTML = `
      <div class="flex items-center gap-2">
        <label
          for="boss-local-photo-input"
          class="lab-btn flex-1 text-center py-1.5 px-3 rounded-[2px] text-[11.5px] font-semibold text-[#e2e9f0] cursor-pointer block"
        >
          📷 上传本地老板照片（替换 CRT 脸部）
        </label>
        <input id="boss-local-photo-input" type="file" accept="image/*" class="hidden" />
      </div>
      <div class="flex items-start gap-1.5 px-2 py-1 rounded-[2px] bg-[#0c1419] border border-[#213842]">
        <span class="text-[#6ec6cf] text-[11px] leading-snug shrink-0">🔒</span>
        <p class="text-[10.5px] leading-snug text-[#9dc4cc] font-medium">
          100% 浏览器本地处理，照片绝不上传服务器
        </p>
      </div>
      <p id="boss-upload-status" class="font-lab-mono text-[10px] text-[#738396]">
        当前形象：内置预设 · 地中海总监
      </p>
    `;
    bossSection.appendChild(uploadWrap);

    const testActions = document.createElement('div');
    testActions.className = 'pt-2 border-t border-[#202935] space-y-2';
    testActions.innerHTML = `
      <div class="font-lab-mono text-[9.5px] tracking-[0.12em] text-[#7c8c9f] uppercase">
        假人动效与传送门物理快捷测试
      </div>
      <div class="grid grid-cols-2 gap-2">
        <button
          id="btn-test-talk"
          type="button"
          class="lab-btn lab-btn-amber py-1.5 px-2 rounded-[2px] text-[11px] font-semibold text-[#f3cf95] cursor-pointer"
        >
          🔊 测试喊话
        </button>
        <button
          id="btn-test-shove"
          type="button"
          class="lab-btn lab-btn-danger py-1.5 px-2 rounded-[2px] text-[11px] font-semibold text-[#f3b5b0] cursor-pointer"
        >
          💥 受击碎屏/推搡
        </button>
      </div>
      <button
        id="btn-portal-loop-demo"
        type="button"
        class="lab-btn w-full py-1.5 px-2.5 rounded-[2px] text-[11px] font-semibold text-[#8cdfff] border-[#265c78] cursor-pointer"
      >
        🌀 一键演示：地板蓝门 + 天花板橙门无限加速下坠
      </button>
      <button
        id="btn-reset-boss"
        type="button"
        class="lab-btn w-full py-1.5 px-2.5 rounded-[2px] font-lab-mono text-[10px] text-[#9eb0c4] cursor-pointer"
      >
        ↺ 清除屏面贴纸并重置假人站位
      </button>
    `;
    bossSection.appendChild(testActions);
    body.appendChild(bossSection);

    // --- Section 03: Live Recipe Preview ---
    const previewSection = document.createElement('section');
    previewSection.className = 'lab-module-well rounded-sm p-2.5';
    previewSection.innerHTML = `
      <div class="flex items-center justify-between mb-1">
        <span class="font-lab-mono text-[10px] tracking-[0.12em] text-[#7c8c9f] uppercase">
          03 // LIVE RECIPE TELEMETRY
        </span>
        <span class="font-lab-mono text-[9.5px] text-[#5c6d80]">JSON</span>
      </div>
      <pre id="recipe-json-preview" class="font-lab-mono text-[10px] leading-relaxed text-[#8fa7be] bg-[#080b10] p-2 rounded-[2px] border border-[#1c2430] overflow-x-auto m-0"></pre>
    `;
    body.appendChild(previewSection);
    panel.appendChild(body);

    const footer = document.createElement('div');
    footer.className = 'p-3 border-t border-[#252f3c] bg-[#0e1218] shrink-0 space-y-1.5';
    footer.innerHTML = `
      <button
        id="btn-export-recipe"
        type="button"
        class="lab-btn w-full py-2 px-3 rounded-[2px] text-[12px] font-bold tracking-wide text-[#e6eff7] cursor-pointer flex items-center justify-center gap-2"
      >
        <span>📋 复制当前手感配方 (Export JSON)</span>
      </button>
      <div class="flex items-center justify-between font-lab-mono text-[9.5px] text-[#5e6e80]">
        <span>STAGE 2 // CHAMBER 0996</span>
        <span>DOUBLE-CLICK DIAL TO RESET</span>
      </div>
    `;
    panel.appendChild(footer);

    this.mountEl.appendChild(panel);

    this.uploadStatusEl = panel.querySelector('#boss-upload-status') as HTMLParagraphElement;
    this.exportBtnEl = panel.querySelector('#btn-export-recipe') as HTMLButtonElement;
    this.exportPreviewEl = panel.querySelector('#recipe-json-preview') as HTMLPreElement;

    (panel.querySelector('#console-close-btn') as HTMLButtonElement).addEventListener('click', () =>
      this.callbacks.onCloseConsole(),
    );

    const fileInput = panel.querySelector('#boss-local-photo-input') as HTMLInputElement;
    fileInput.addEventListener('change', async () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      try {
        await this.callbacks.onUploadLocalPhoto(file);
        this.activeSource = 'local-custom-photo';
        this.updatePresetSelectionVisuals();
        this.uploadStatusEl.textContent = `当前形象：本地照片 (${file.name.slice(0, 18)}) · 仅内存渲染`;
        this.refreshRecipePreview();
      } catch (err) {
        this.uploadStatusEl.textContent = `读取失败：${err instanceof Error ? err.message : '格式不支持'}`;
      } finally {
        fileInput.value = '';
      }
    });

    (panel.querySelector('#btn-test-talk') as HTMLButtonElement).addEventListener('click', () =>
      this.callbacks.onTestBossTalk(),
    );
    (panel.querySelector('#btn-test-shove') as HTMLButtonElement).addEventListener('click', () =>
      this.callbacks.onTestBossHitAndShove(),
    );
    (panel.querySelector('#btn-portal-loop-demo') as HTMLButtonElement).addEventListener('click', () =>
      this.callbacks.onQuickPortalLoopDemo(),
    );
    (panel.querySelector('#btn-reset-boss') as HTMLButtonElement).addEventListener('click', () =>
      this.callbacks.onResetBoss(),
    );

    this.exportBtnEl.addEventListener('click', () => {
      void this.copyRecipeJson();
    });

    this.refreshRecipePreview();
  }

  private updatePresetSelectionVisuals(): void {
    this.presetButtons.forEach((btn, id) => {
      if (id === this.activeSource) {
        btn.classList.remove('border-[#25303d]');
        btn.classList.add('border-[#6ec6cf]', 'bg-[#16232b]');
      } else {
        btn.classList.remove('border-[#6ec6cf]', 'bg-[#16232b]');
        btn.classList.add('border-[#25303d]');
      }
    });
  }

  private emitChange(): void {
    this.callbacks.onParamsChange({ ...this.params });
    this.refreshRecipePreview();
  }

  private buildRecipePayload(): TuningRecipeExport {
    return {
      game: 'LOOP HR: OVERTIME',
      stage: 'Stage 2 — Portals, Mechanisms, Enriched 38F Chamber & 15s Intro',
      exportedAt: new Date().toISOString(),
      portraitSource: this.activeSource,
      params: { ...this.params },
    };
  }

  private refreshRecipePreview(): void {
    const p = this.params;
    this.exportPreviewEl.textContent = JSON.stringify(
      {
        overtimeDread: p.overtimeDread,
        gravityScale: p.gravityScale,
        portalBoost: p.portalBoost,
        hitstopShake: p.hitstopShake,
        crtGlitch: p.crtGlitch,
        ptsdAudio: p.ptsdAudio,
        portraitSource: this.activeSource,
      },
      null,
      2,
    );
  }

  private async copyRecipeJson(): Promise<void> {
    const json = JSON.stringify(this.buildRecipePayload(), null, 2);
    let copied = false;

    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(json);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied) {
      const ta = document.createElement('textarea');
      ta.value = json;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      try {
        copied = document.execCommand('copy');
      } finally {
        document.body.removeChild(ta);
      }
    }

    this.exportBtnEl.innerHTML = copied
      ? '<span class="text-[#88d4ab]">✓ 已复制当前手感配方 JSON 到剪贴板</span>'
      : '<span class="text-[#e29b38]">⚠ 已生成配方（请从上方 JSON 框复制）</span>';

    window.setTimeout(() => {
      this.exportBtnEl.innerHTML = '<span>📋 复制当前手感配方 (Export JSON)</span>';
    }, 2200);
  }
}
