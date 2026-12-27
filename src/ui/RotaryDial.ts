export interface RotaryDialConfig {
  id: string;
  labelZh: string;
  labelEn: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
  accentColor: string;
  formatValue: (val: number) => string;
  onChange: (val: number) => void;
  onTickAudio?: (normalized: number) => void;
}

/**
 * Skeuomorphic retro-industrial physical Rotary Dial knob.
 * Supports vertical mouse drag (with pointer capture), Shift fine-tuning,
 * mouse wheel stepping, and double-click reset to factory default.
 */
export class RotaryDial {
  public readonly element: HTMLDivElement;

  private value: number;
  private capEl!: HTMLDivElement;
  private arcProgressEl!: SVGPathElement;
  private readoutEl!: HTMLSpanElement;
  private hitZoneEl!: HTMLDivElement;

  private isDragging = false;
  private dragStartY = 0;
  private dragStartNorm = 0;
  private lastTickBucket = -1;

  // 270-degree sweep: -135 deg to +135 deg
  private readonly startAngle = -135;
  private readonly sweepAngle = 270;

  constructor(private config: RotaryDialConfig) {
    this.value = config.defaultValue;
    this.element = this.buildDom();
    this.bindEvents();
    this.renderVisuals();
  }

  public getValue(): number {
    return this.value;
  }

  public setValue(next: number, emit = false): void {
    const clamped = Math.min(this.config.max, Math.max(this.config.min, next));
    const snapped = Math.round(clamped / this.config.step) * this.config.step;
    const fixed = Number(snapped.toFixed(4));
    if (fixed === this.value) return;

    this.value = fixed;
    this.renderVisuals();

    const norm = this.getNormalized();
    const bucket = Math.floor(norm * 20);
    if (bucket !== this.lastTickBucket) {
      this.lastTickBucket = bucket;
      this.config.onTickAudio?.(norm);
    }

    if (emit) {
      this.config.onChange(this.value);
    }
  }

  private getNormalized(): number {
    return (this.value - this.config.min) / (this.config.max - this.config.min);
  }

  private buildDom(): HTMLDivElement {
    const root = document.createElement('div');
    root.className = 'lab-module-well rounded-sm p-2 flex flex-col items-center relative';
    root.dataset.dialId = this.config.id;

    // SVG track ticks around 270-deg arc (center 44,44 radius 36)
    const tickLines: string[] = [];
    const tickCount = 13;
    for (let i = 0; i < tickCount; i++) {
      const frac = i / (tickCount - 1);
      const deg = this.startAngle + frac * this.sweepAngle - 90;
      const rad = (deg * Math.PI) / 180;
      const isMajor = i % 3 === 0;
      const r1 = isMajor ? 34 : 36;
      const r2 = 41;
      const x1 = 44 + Math.cos(rad) * r1;
      const y1 = 44 + Math.sin(rad) * r1;
      const x2 = 44 + Math.cos(rad) * r2;
      const y2 = 44 + Math.sin(rad) * r2;
      tickLines.push(
        `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${isMajor ? '#6d7e92' : '#394554'}" stroke-width="${isMajor ? '1.6' : '1'}" />`,
      );
    }

    const trackPath = this.describeArc(44, 44, 30, -135, 135);

    root.innerHTML = `
      <div class="w-full flex items-center justify-between mb-0.5">
        <span class="text-[11px] font-semibold tracking-wide text-[#d0d8e2] truncate">${this.config.labelZh}</span>
        <span class="dial-readout font-lab-mono text-[10.5px] px-1.5 py-0.5 rounded-[2px] bg-[#070a0e] border border-[#232d3a] text-[#e5edf5]"></span>
      </div>
      <div class="dial-hit-zone relative w-[72px] h-[72px] flex items-center justify-center" title="上下拖动调节 · 双击恢复默认">
        <svg viewBox="0 0 88 88" class="absolute inset-0 w-full h-full pointer-events-none">
          ${tickLines.join('')}
          <path d="${trackPath}" fill="none" stroke="#1e2630" stroke-width="3.2" stroke-linecap="round" />
          <path class="dial-arc-progress" d="" fill="none" stroke="${this.config.accentColor}" stroke-width="3.2" stroke-linecap="round" />
        </svg>
        <div class="dial-cap relative w-[44px] h-[44px] rounded-full flex items-center justify-center pointer-events-none">
          <div class="dial-knurl-ring absolute inset-[2px] rounded-full opacity-75"></div>
          <div class="relative w-[36px] h-[36px] rounded-full bg-gradient-to-b from-[#29313d] to-[#151a22] border border-[#3a4656] flex justify-center">
            <span class="block w-[2.5px] h-[12px] mt-[2.5px] rounded-full" style="background:${this.config.accentColor}; box-shadow: 0 0 6px ${this.config.accentColor};"></span>
          </div>
        </div>
      </div>
      <span class="font-lab-mono text-[9px] uppercase tracking-[0.08em] text-[#707f91]">${this.config.labelEn}</span>
    `;

    this.hitZoneEl = root.querySelector('.dial-hit-zone') as HTMLDivElement;
    this.capEl = root.querySelector('.dial-cap') as HTMLDivElement;
    this.arcProgressEl = root.querySelector('.dial-arc-progress') as SVGPathElement;
    this.readoutEl = root.querySelector('.dial-readout') as HTMLSpanElement;

    return root;
  }

  private bindEvents(): void {
    this.hitZoneEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.isDragging = true;
      this.dragStartY = e.clientY;
      this.dragStartNorm = this.getNormalized();
      this.hitZoneEl.classList.add('is-dragging');
      this.hitZoneEl.setPointerCapture(e.pointerId);
    });

    this.hitZoneEl.addEventListener('pointermove', (e) => {
      if (!this.isDragging) return;
      const deltaY = this.dragStartY - e.clientY; // Drag UP to increase
      const dragRangePx = e.shiftKey ? 340 : 145;
      const nextNorm = Math.min(1, Math.max(0, this.dragStartNorm + deltaY / dragRangePx));
      const nextVal = this.config.min + nextNorm * (this.config.max - this.config.min);
      this.setValue(nextVal, true);
    });

    const endDrag = (e: PointerEvent) => {
      if (!this.isDragging) return;
      this.isDragging = false;
      this.hitZoneEl.classList.remove('is-dragging');
      if (this.hitZoneEl.hasPointerCapture(e.pointerId)) {
        this.hitZoneEl.releasePointerCapture(e.pointerId);
      }
    };
    this.hitZoneEl.addEventListener('pointerup', endDrag);
    this.hitZoneEl.addEventListener('pointercancel', endDrag);

    this.hitZoneEl.addEventListener('wheel', (e) => {
      e.preventDefault();
      const dir = e.deltaY < 0 ? 1 : -1;
      const mult = e.shiftKey ? 1 : 3;
      this.setValue(this.value + dir * this.config.step * mult, true);
    }, { passive: false });

    this.hitZoneEl.addEventListener('dblclick', () => {
      this.setValue(this.config.defaultValue, true);
    });
  }

  private renderVisuals(): void {
    const norm = this.getNormalized();
    const angle = this.startAngle + norm * this.sweepAngle;
    this.capEl.style.transform = `rotate(${angle.toFixed(1)}deg)`;
    this.readoutEl.textContent = this.config.formatValue(this.value);

    if (norm <= 0.005) {
      this.arcProgressEl.setAttribute('d', '');
    } else {
      const endAngle = this.startAngle + Math.max(1.5, norm * this.sweepAngle);
      this.arcProgressEl.setAttribute('d', this.describeArc(44, 44, 30, this.startAngle, endAngle));
    }
  }

  private describeArc(cx: number, cy: number, r: number, startDeg: number, endDeg: number): string {
    const polar = (deg: number) => {
      const rad = ((deg - 90) * Math.PI) / 180;
      return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
    };
    const start = polar(startDeg);
    const end = polar(endDeg);
    const largeArc = endDeg - startDeg <= 180 ? '0' : '1';
    return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
  }
}
