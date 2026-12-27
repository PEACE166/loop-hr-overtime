import * as THREE from 'three';
import type { BossDecal, BossPresetId, DecalKind } from '../types';

const TEX_SIZE = 512;

/**
 * 100% browser-local HTML5 2D Canvas photo activation pipeline for the Boss CRT monitor.
 * Never makes any network requests — user photos stay strictly in local memory.
 * Features:
 * 1. 3 procedural corporate stereotype presets + local image upload center-crop
 * 2. South Park-style mechanical cut-jaw animation synchronized to voice amplitude
 * 3. Unified cool-cyan surveillance CRT grading, scanlines, barrel vignette, static & glitch warp
 * 4. Real-time stacked damage/humiliation decal layer (glass cracks, BSOD ERR_KPI_NOT_FOUND, red stamps, flyswatter)
 */
export class BossFaceCanvas {
  public readonly canvas: HTMLCanvasElement;
  public readonly texture: THREE.CanvasTexture;

  private ctx: CanvasRenderingContext2D;
  private sourceCanvas: HTMLCanvasElement;
  private sourceCtx: CanvasRenderingContext2D;
  private glitchBufferCanvas: HTMLCanvasElement;
  private glitchBufferCtx: CanvasRenderingContext2D;

  private activeSource: BossPresetId | 'local-custom-photo' = 'balding-director';
  private decals: BossDecal[] = [];
  private hitFlashTimer = 0;
  private activeCaption = '';
  private captionTimer = 0;

  // Pre-rendered static scanline overlay for crisp 60fps composition
  private scanlineCanvas: HTMLCanvasElement;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = TEX_SIZE;
    this.canvas.height = TEX_SIZE;
    this.ctx = this.canvas.getContext('2d')!;

    this.sourceCanvas = document.createElement('canvas');
    this.sourceCanvas.width = TEX_SIZE;
    this.sourceCanvas.height = TEX_SIZE;
    this.sourceCtx = this.sourceCanvas.getContext('2d')!;

    this.glitchBufferCanvas = document.createElement('canvas');
    this.glitchBufferCanvas.width = TEX_SIZE;
    this.glitchBufferCanvas.height = TEX_SIZE;
    this.glitchBufferCtx = this.glitchBufferCanvas.getContext('2d')!;

    this.scanlineCanvas = this.createScanlineOverlay();

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;

    this.setPreset('balding-director');
    this.render(0, 0, 0.25);
  }

  public getSourceId(): BossPresetId | 'local-custom-photo' {
    return this.activeSource;
  }

  public setPreset(presetId: BossPresetId): void {
    this.activeSource = presetId;
    BossFaceCanvas.drawPresetPortrait(this.sourceCtx, TEX_SIZE, presetId);
  }

  /** Generates a small preview dataURL for the Tab console preset selector cards */
  public static generatePresetThumbnail(presetId: BossPresetId): string {
    const c = document.createElement('canvas');
    c.width = 160;
    c.height = 160;
    const ctx = c.getContext('2d')!;
    BossFaceCanvas.drawPresetPortrait(ctx, 160, presetId);
    // Subtle cyan CCTV tint on thumbnail
    ctx.fillStyle = 'rgba(30, 128, 150, 0.16)';
    ctx.fillRect(0, 0, 160, 160);
    return c.toDataURL('image/png');
  }

  /**
   * 100% local in-memory photo import — strictly zero upload, revokes object URL immediately.
   */
  public loadLocalImageFile(file: File): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!file.type.startsWith('image/')) {
        reject(new Error('请选择有效的图片文件'));
        return;
      }
      const objectUrl = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        try {
          const ctx = this.sourceCtx;
          ctx.clearRect(0, 0, TEX_SIZE, TEX_SIZE);
          ctx.fillStyle = '#1b242c';
          ctx.fillRect(0, 0, TEX_SIZE, TEX_SIZE);

          // Center-square cover crop with slight top framing bias for portraits
          const minSide = Math.min(img.width, img.height);
          const sx = (img.width - minSide) * 0.5;
          const sy = Math.max(0, (img.height - minSide) * 0.28);
          ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, TEX_SIZE, TEX_SIZE);

          this.activeSource = 'local-custom-photo';
          resolve();
        } finally {
          URL.revokeObjectURL(objectUrl);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        reject(new Error('本地图片解码失败'));
      };
      img.src = objectUrl;
    });
  }

  public addRandomImpactDecal(): DecalKind {
    const sequence: DecalKind[] = ['crack', 'bsod', 'stamp-reject', 'stamp-rewrite', 'stamp-no-grip', 'flyswatter'];
    const kind = this.decals.length === 0
      ? 'crack'
      : this.decals.length === 1
        ? 'bsod'
        : sequence[Math.floor(Math.random() * sequence.length)];

    this.decals.push({
      kind,
      x: 0.26 + Math.random() * 0.48,
      y: 0.24 + Math.random() * 0.46,
      rotation: (Math.random() - 0.5) * 0.48,
      scale: 0.85 + Math.random() * 0.35,
      seed: Math.random() * 1000,
    });

    if (this.decals.length > 7) {
      this.decals.shift();
    }
    this.hitFlashTimer = 0.42;
    return kind;
  }

  public triggerCaption(text: string, duration = 2.8): void {
    this.activeCaption = text;
    this.captionTimer = duration;
  }

  public clearDecals(): void {
    this.decals = [];
    this.hitFlashTimer = 0;
  }

  private createScanlineOverlay(): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = TEX_SIZE;
    c.height = TEX_SIZE;
    const ctx = c.getContext('2d')!;

    // Fine CRT scanlines
    ctx.fillStyle = 'rgba(0, 8, 12, 0.26)';
    for (let y = 0; y < TEX_SIZE; y += 4) {
      ctx.fillRect(0, y, TEX_SIZE, 2);
    }

    // Subtle phosphor vertical aperture grille tint
    for (let x = 0; x < TEX_SIZE; x += 6) {
      ctx.fillStyle = 'rgba(100, 215, 235, 0.035)';
      ctx.fillRect(x, 0, 2, TEX_SIZE);
    }

    // Deep curved CRT barrel vignette
    const vig = ctx.createRadialGradient(
      TEX_SIZE * 0.5,
      TEX_SIZE * 0.5,
      TEX_SIZE * 0.26,
      TEX_SIZE * 0.5,
      TEX_SIZE * 0.5,
      TEX_SIZE * 0.62,
    );
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(0.75, 'rgba(2, 10, 14, 0.24)');
    vig.addColorStop(1, 'rgba(1, 5, 8, 0.86)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, TEX_SIZE, TEX_SIZE);

    return c;
  }

  /**
   * Renders one live frame of the boss CRT monitor texture.
   */
  public render(dt: number, speechAmplitude: number, glitchLevel: number): void {
    const ctx = this.ctx;
    const bufCtx = this.glitchBufferCtx;
    const now = performance.now() * 0.001;

    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
    }
    if (this.captionTimer > 0) {
      this.captionTimer = Math.max(0, this.captionTimer - dt);
    }

    const effectiveGlitch = Math.min(1, glitchLevel + this.hitFlashTimer * 1.4);

    // Step 1: Compose source portrait + South Park mechanical cut-jaw onto buffer canvas
    bufCtx.clearRect(0, 0, TEX_SIZE, TEX_SIZE);
    bufCtx.drawImage(this.sourceCanvas, 0, 0);

    // South Park-style hinged lower face cutout
    if (speechAmplitude > 0.015) {
      const jawX = TEX_SIZE * 0.23;
      const jawY = TEX_SIZE * 0.59;
      const jawW = TEX_SIZE * 0.54;
      const jawH = TEX_SIZE * 0.34;
      const dropPx = speechAmplitude * 54;
      const tiltRad = Math.sin(now * 31) * speechAmplitude * 0.065;

      // Pitch-black comedy mouth cavity behind hinged chin
      bufCtx.save();
      bufCtx.beginPath();
      bufCtx.moveTo(jawX + 18, jawY);
      bufCtx.lineTo(jawX + jawW - 18, jawY);
      bufCtx.quadraticCurveTo(jawX + jawW, jawY + jawH * 0.65, jawX + jawW * 0.72, jawY + jawH);
      bufCtx.lineTo(jawX + jawW * 0.28, jawY + jawH);
      bufCtx.quadraticCurveTo(jawX, jawY + jawH * 0.65, jawX + 18, jawY);
      bufCtx.closePath();
      bufCtx.fillStyle = '#07090b';
      bufCtx.fill();
      bufCtx.restore();

      // Draw severed lower jaw shifted downward & subtly chattering
      bufCtx.save();
      bufCtx.translate(TEX_SIZE * 0.5, jawY + dropPx);
      bufCtx.rotate(tiltRad);
      bufCtx.translate(-TEX_SIZE * 0.5, -jawY);

      bufCtx.beginPath();
      bufCtx.moveTo(jawX + 14, jawY);
      bufCtx.lineTo(jawX + jawW - 14, jawY);
      bufCtx.quadraticCurveTo(jawX + jawW + 4, jawY + jawH * 0.68, jawX + jawW * 0.74, jawY + jawH + 8);
      bufCtx.lineTo(jawX + jawW * 0.26, jawY + jawH + 8);
      bufCtx.quadraticCurveTo(jawX - 4, jawY + jawH * 0.68, jawX + 14, jawY);
      bufCtx.closePath();
      bufCtx.clip();

      bufCtx.drawImage(this.sourceCanvas, 0, 0);

      // Sharp cutout top lip shadow for unmistakable South Park puppet charm
      bufCtx.strokeStyle = 'rgba(0, 0, 0, 0.78)';
      bufCtx.lineWidth = 4;
      bufCtx.beginPath();
      bufCtx.moveTo(jawX, jawY + 2);
      bufCtx.lineTo(jawX + jawW, jawY + 2);
      bufCtx.stroke();
      bufCtx.restore();
    }

    // Step 2: Blit to main CRT canvas with optional glitch tearing & RGB shift
    ctx.fillStyle = '#071217';
    ctx.fillRect(0, 0, TEX_SIZE, TEX_SIZE);

    if (effectiveGlitch > 0.08) {
      const rgbShift = Math.round(effectiveGlitch * 11);
      // Slight ghosted cyan/red phosphor offset
      ctx.globalAlpha = 0.88;
      ctx.drawImage(this.glitchBufferCanvas, 0, 0);

      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = 0.2 + effectiveGlitch * 0.26;
      ctx.drawImage(this.glitchBufferCanvas, rgbShift, 0);
      ctx.drawImage(this.glitchBufferCanvas, -rgbShift, 0);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;

      // Random horizontal CRT sync-tear strips
      const tearCount = Math.floor(effectiveGlitch * 9);
      for (let i = 0; i < tearCount; i++) {
        if (Math.random() > 0.42 + effectiveGlitch * 0.4) continue;
        const sy = Math.floor(Math.random() * TEX_SIZE);
        const sh = 4 + Math.floor(Math.random() * (14 + effectiveGlitch * 26));
        const dx = (Math.random() - 0.5) * (18 + effectiveGlitch * 74);
        ctx.drawImage(this.glitchBufferCanvas, 0, sy, TEX_SIZE, sh, dx, sy, TEX_SIZE, sh);
      }
    } else {
      ctx.drawImage(this.glitchBufferCanvas, 0, 0);
    }

    // Step 3: Unified Cold-Cyan Security Surveillance CRT Color Grading
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = '#a7dce6';
    ctx.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
    ctx.restore();

    ctx.fillStyle = 'rgba(26, 128, 150, 0.14)';
    ctx.fillRect(0, 0, TEX_SIZE, TEX_SIZE);

    // Rolling pale CRT refresh hum bar
    const barY = ((now * 86) % (TEX_SIZE + 90)) - 90;
    const barGrad = ctx.createLinearGradient(0, barY, 0, barY + 90);
    barGrad.addColorStop(0, 'rgba(135, 232, 248, 0)');
    barGrad.addColorStop(0.5, `rgba(135, 232, 248, ${0.06 + effectiveGlitch * 0.1})`);
    barGrad.addColorStop(1, 'rgba(135, 232, 248, 0)');
    ctx.fillStyle = barGrad;
    ctx.fillRect(0, barY, TEX_SIZE, 90);

    // Dynamic static snow noise grains
    const noiseCount = Math.floor(65 + effectiveGlitch * 340);
    for (let i = 0; i < noiseCount; i++) {
      const nx = Math.random() * TEX_SIZE;
      const ny = Math.random() * TEX_SIZE;
      const nw = 2 + Math.random() * (3 + effectiveGlitch * 16);
      const bright = Math.random() > 0.35 ? 220 : 25;
      ctx.fillStyle = `rgba(${bright}, ${Math.min(255, bright + 24)}, 255, ${0.08 + effectiveGlitch * 0.25})`;
      ctx.fillRect(nx, ny, nw, 2);
    }

    // Step 4: Damage & Humiliation Decals (cracks, BSOD, red rubber stamps, flyswatter grid)
    for (const decal of this.decals) {
      this.drawDecal(ctx, decal);
    }

    // Brief white/cyan degauss flash on fresh impact
    if (this.hitFlashTimer > 0) {
      ctx.fillStyle = `rgba(195, 248, 255, ${this.hitFlashTimer * 0.72})`;
      ctx.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
    }

    // Step 5: Scanlines + curved CRT vignette
    ctx.drawImage(this.scanlineCanvas, 0, 0);

    // Step 6: Surveillance CCTV OSD Telemetry
    this.drawOsdOverlay(ctx, now, speechAmplitude);

    this.texture.needsUpdate = true;
  }

  private drawDecal(ctx: CanvasRenderingContext2D, d: BossDecal): void {
    const cx = d.x * TEX_SIZE;
    const cy = d.y * TEX_SIZE;

    ctx.save();
    if (d.kind === 'bsod') {
      // Half-screen corporate BSOD error box: ERR_KPI_NOT_FOUND
      const bx = d.x > 0.5 ? TEX_SIZE * 0.42 : 24;
      const by = 110 + (d.seed % 140);
      const bw = 268;
      const bh = 164;

      ctx.fillStyle = 'rgba(11, 66, 178, 0.91)';
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = '#9ac8ff';
      ctx.lineWidth = 3;
      ctx.strokeRect(bx + 4, by + 4, bw - 8, bh - 8);

      ctx.fillStyle = '#ffffff';
      ctx.font = '900 32px "JetBrains Mono", monospace';
      ctx.fillText(':(', bx + 18, by + 42);
      ctx.font = '700 17px "JetBrains Mono", monospace';
      ctx.fillText('ERR_KPI_NOT_FOUND', bx + 18, by + 76);
      ctx.font = '500 13px "JetBrains Mono", monospace';
      ctx.fillStyle = '#cfe4ff';
      ctx.fillText('STOP: 0x00000996_LOOP', bx + 18, by + 104);
      ctx.fillText('DUMPING BIG_CAKE.SYS...', bx + 18, by + 128);
      ctx.fillText('ALIGNMENT: 0% FAILED', bx + 18, by + 148);
      ctx.restore();
      return;
    }

    ctx.translate(cx, cy);
    ctx.rotate(d.rotation);
    ctx.scale(d.scale, d.scale);

    if (d.kind === 'crack') {
      // Spiderweb CRT glass impact shatter
      ctx.strokeStyle = 'rgba(225, 248, 255, 0.85)';
      ctx.lineWidth = 2.2;
      const rays = 9;
      for (let i = 0; i < rays; i++) {
        const a = (i / rays) * Math.PI * 2 + (d.seed % 1);
        const len = 80 + ((i * 37 + d.seed) % 95);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        const midX = Math.cos(a + 0.08) * (len * 0.5);
        const midY = Math.sin(a + 0.08) * (len * 0.5);
        ctx.lineTo(midX, midY);
        ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
        ctx.stroke();
      }
      // Concentric fracture webs
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = 'rgba(185, 232, 245, 0.6)';
      for (const rad of [24, 54, 88]) {
        ctx.beginPath();
        for (let i = 0; i <= rays; i++) {
          const a = (i / rays) * Math.PI * 2 + (d.seed % 1);
          const jitter = ((i * 19 + d.seed) % 10) - 5;
          const px = Math.cos(a) * (rad + jitter);
          const py = Math.sin(a) * (rad + jitter);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      // Impact core glass dust
      ctx.fillStyle = 'rgba(235, 252, 255, 0.88)';
      ctx.beginPath();
      ctx.arc(0, 0, 7, 0, Math.PI * 2);
      ctx.fill();
    } else if (d.kind === 'flyswatter') {
      // Classic plastic flyswatter grid imprint
      ctx.strokeStyle = 'rgba(218, 38, 42, 0.72)';
      ctx.lineWidth = 4;
      ctx.strokeRect(-72, -62, 144, 124);
      ctx.lineWidth = 2;
      for (let x = -56; x <= 56; x += 18) {
        ctx.beginPath();
        ctx.moveTo(x, -62);
        ctx.lineTo(x, 62);
        ctx.stroke();
      }
      for (let y = -46; y <= 46; y += 18) {
        ctx.beginPath();
        ctx.moveTo(-72, y);
        ctx.lineTo(72, y);
        ctx.stroke();
      }
    } else {
      // Giant red corporate rubber stamp (【不予报销】 / 【重写】 / 【毫无抓手】)
      const label =
        d.kind === 'stamp-reject'
          ? '不予报销'
          : d.kind === 'stamp-rewrite'
            ? '推倒重写'
            : '毫无抓手';
      ctx.strokeStyle = 'rgba(222, 34, 34, 0.9)';
      ctx.fillStyle = 'rgba(222, 34, 34, 0.14)';
      ctx.lineWidth = 6;
      ctx.fillRect(-114, -40, 228, 80);
      ctx.strokeRect(-114, -40, 228, 80);
      ctx.lineWidth = 2;
      ctx.strokeRect(-105, -31, 210, 62);

      ctx.fillStyle = 'rgba(236, 40, 38, 0.94)';
      ctx.font = '900 44px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 0, 3);
    }

    ctx.restore();
  }

  private drawOsdOverlay(ctx: CanvasRenderingContext2D, now: number, speechAmp: number): void {
    ctx.save();
    // Corner viewfinder brackets
    ctx.strokeStyle = 'rgba(135, 228, 240, 0.55)';
    ctx.lineWidth = 2;
    const m = 22;
    const L = 24;
    // Top-left
    ctx.beginPath();
    ctx.moveTo(m, m + L); ctx.lineTo(m, m); ctx.lineTo(m + L, m);
    // Top-right
    ctx.moveTo(TEX_SIZE - m - L, m); ctx.lineTo(TEX_SIZE - m, m); ctx.lineTo(TEX_SIZE - m, m + L);
    // Bottom-left
    ctx.moveTo(m, TEX_SIZE - m - L); ctx.lineTo(m, TEX_SIZE - m); ctx.lineTo(m + L, TEX_SIZE - m);
    // Bottom-right
    ctx.moveTo(TEX_SIZE - m - L, TEX_SIZE - m); ctx.lineTo(TEX_SIZE - m, TEX_SIZE - m); ctx.lineTo(TEX_SIZE - m, TEX_SIZE - m - L);
    ctx.stroke();

    // REC indicator
    const recBlink = Math.floor(now * 2) % 2 === 0;
    if (recBlink) {
      ctx.fillStyle = '#ff362e';
      ctx.beginPath();
      ctx.arc(44, 44, 7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(205, 244, 250, 0.86)';
    ctx.font = '700 18px "JetBrains Mono", monospace';
    ctx.fillText('REC  CAM-38', 60, 50);

    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(145, 218, 232, 0.72)';
    ctx.fillText('EXEC_CRT // 60Hz', TEX_SIZE - 36, 50);

    // Live audio level meter bars when boss talks
    if (speechAmp > 0.02) {
      ctx.textAlign = 'left';
      ctx.fillStyle = '#ff594d';
      ctx.fillText('VOICE TX', 36, TEX_SIZE - 38);
      for (let i = 0; i < 8; i++) {
        const active = speechAmp > i / 8;
        ctx.fillStyle = active ? (i > 5 ? '#ff4038' : '#7ae8f5') : 'rgba(120, 190, 200, 0.18)';
        ctx.fillRect(136 + i * 13, TEX_SIZE - 52, 9, 16);
      }
    } else {
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(140, 210, 224, 0.65)';
      ctx.fillText('MODE: OVERTIME_WATCH', 36, TEX_SIZE - 38);
    }

    // Subtle caption strip at bottom when speaking
    if (this.captionTimer > 0 && this.activeCaption) {
      ctx.fillStyle = 'rgba(4, 12, 16, 0.82)';
      ctx.fillRect(24, TEX_SIZE - 98, TEX_SIZE - 48, 38);
      ctx.strokeStyle = 'rgba(110, 205, 220, 0.5)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(24, TEX_SIZE - 98, TEX_SIZE - 48, 38);
      ctx.fillStyle = '#e6fbff';
      ctx.font = '700 17px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      const clipped = this.activeCaption.length > 22
        ? `${this.activeCaption.slice(0, 22)}…`
        : this.activeCaption;
      ctx.fillText(clipped, TEX_SIZE / 2, TEX_SIZE - 73);
    }

    ctx.restore();
  }

  /**
   * Draws one of the 3 built-in corporate stereotype boss portraits procedurally onto a 2D canvas.
   * Clean, sharp, darkly humorous stylized portraits framed specifically for the South Park jaw hinge!
   */
  public static drawPresetPortrait(ctx: CanvasRenderingContext2D, size: number, preset: BossPresetId): void {
    const s = size / 512;
    ctx.save();
    ctx.scale(s, s);

    // Background sterile corporate studio portrait gradient
    const bg = ctx.createLinearGradient(0, 0, 0, 512);
    if (preset === 'balding-director') {
      bg.addColorStop(0, '#2a3542');
      bg.addColorStop(1, '#182029');
    } else if (preset === 'gold-rim-visionary') {
      bg.addColorStop(0, '#2d3940');
      bg.addColorStop(1, '#1a2328');
    } else {
      bg.addColorStop(0, '#242b35');
      bg.addColorStop(1, '#12161d');
    }
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 512);

    // Subtle shoulder / suit jacket base at bottom
    ctx.fillStyle = '#151920';
    ctx.beginPath();
    ctx.ellipse(256, 518, 210, 108, 0, Math.PI, 0);
    ctx.fill();

    // Crisp white collar & red executive necktie peek
    ctx.fillStyle = '#e7edf2';
    ctx.beginPath();
    ctx.moveTo(192, 434);
    ctx.lineTo(256, 512);
    ctx.lineTo(320, 434);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#c82622';
    ctx.beginPath();
    ctx.moveTo(240, 456);
    ctx.lineTo(272, 456);
    ctx.lineTo(280, 512);
    ctx.lineTo(232, 512);
    ctx.closePath();
    ctx.fill();

    // Neck
    const skinMain = preset === 'cold-slickback' ? '#d9c5b4' : preset === 'gold-rim-visionary' ? '#e3c0a3' : '#e0b79a';
    const skinShadow = preset === 'cold-slickback' ? '#b8a18e' : '#c09376';

    ctx.fillStyle = skinShadow;
    ctx.fillRect(216, 386, 80, 74);

    // Ears
    ctx.fillStyle = skinShadow;
    ctx.beginPath();
    ctx.ellipse(116, 266, 22, 38, -0.1, 0, Math.PI * 2);
    ctx.ellipse(396, 266, 22, 38, 0.1, 0, Math.PI * 2);
    ctx.fill();

    // Head base silhouette
    ctx.fillStyle = skinMain;
    ctx.beginPath();
    if (preset === 'balding-director') {
      // Rounder wider jowly executive head
      ctx.ellipse(256, 262, 138, 168, 0, 0, Math.PI * 2);
    } else if (preset === 'gold-rim-visionary') {
      // Sleek oval confident head
      ctx.ellipse(256, 264, 128, 162, 0, 0, Math.PI * 2);
    } else {
      // Sharp angular cold-blooded jawline
      ctx.moveTo(132, 195);
      ctx.quadraticCurveTo(132, 92, 256, 92);
      ctx.quadraticCurveTo(380, 92, 380, 195);
      ctx.lineTo(366, 344);
      ctx.quadraticCurveTo(318, 434, 256, 438);
      ctx.quadraticCurveTo(194, 434, 146, 344);
      ctx.closePath();
    }
    ctx.fill();

    // Subtle facial shading under cheekbones & chin
    const faceShade = ctx.createRadialGradient(256, 210, 40, 256, 265, 195);
    faceShade.addColorStop(0, 'rgba(255,255,255,0.08)');
    faceShade.addColorStop(1, 'rgba(60,32,20,0.22)');
    ctx.fillStyle = faceShade;
    ctx.fill();

    // Preset-specific hair & signature corporate accessories
    if (preset === 'balding-director') {
      // Iconic shiny bald dome highlight!
      ctx.fillStyle = 'rgba(255, 248, 240, 0.42)';
      ctx.beginPath();
      ctx.ellipse(234, 138, 52, 24, -0.18, 0, Math.PI * 2);
      ctx.fill();

      // Thin side tufts (地中海 fringes)
      ctx.fillStyle = '#363b42';
      ctx.beginPath();
      ctx.ellipse(124, 212, 26, 46, 0.12, 0, Math.PI * 2);
      ctx.ellipse(388, 212, 26, 46, -0.12, 0, Math.PI * 2);
      ctx.fill();

      // Grey hair highlights
      ctx.strokeStyle = '#7e8690';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(106, 194); ctx.lineTo(128, 224);
      ctx.moveTo(406, 194); ctx.lineTo(384, 224);
      ctx.stroke();

      // Forehead stress wrinkles
      ctx.strokeStyle = 'rgba(130, 82, 58, 0.55)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(196, 174); ctx.quadraticCurveTo(256, 166, 316, 174);
      ctx.moveTo(206, 192); ctx.quadraticCurveTo(256, 185, 306, 192);
      ctx.stroke();

      // Heavy tired eyebags
      ctx.strokeStyle = 'rgba(105, 62, 56, 0.55)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(198, 266, 26, 0.15, Math.PI - 0.15);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(314, 266, 26, 0.15, Math.PI - 0.15);
      ctx.stroke();

      // Eyes
      BossFaceCanvas.drawEyes(ctx, 198, 252, 314, 252, 'stern');

      // Bushy furrowed brows
      ctx.strokeStyle = '#2d3138';
      ctx.lineWidth = 11;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(158, 224); ctx.lineTo(226, 236);
      ctx.moveTo(354, 224); ctx.lineTo(286, 236);
      ctx.stroke();

      // Bulbous nose
      ctx.fillStyle = '#cf9e80';
      ctx.beginPath();
      ctx.ellipse(256, 300, 22, 16, 0, 0, Math.PI * 2);
      ctx.fill();

      // Disapproving scowl mouth (right at jaw cut boundary Y ~ 356!)
      ctx.strokeStyle = '#623128';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(204, 366);
      ctx.quadraticCurveTo(256, 344, 308, 366);
      ctx.stroke();
    } else if (preset === 'gold-rim-visionary') {
      // Slick side-parted corporate hair
      ctx.fillStyle = '#1c2026';
      ctx.beginPath();
      ctx.moveTo(122, 226);
      ctx.quadraticCurveTo(116, 86, 256, 82);
      ctx.quadraticCurveTo(396, 88, 390, 226);
      ctx.lineTo(368, 174);
      ctx.quadraticCurveTo(278, 134, 150, 176);
      ctx.closePath();
      ctx.fill();

      // Smug raised eyebrows
      ctx.strokeStyle = '#1c2026';
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(164, 222); ctx.quadraticCurveTo(198, 206, 230, 222);
      ctx.moveTo(282, 226); ctx.quadraticCurveTo(316, 212, 348, 218);
      ctx.stroke();

      // Narrow scheming eyes
      BossFaceCanvas.drawEyes(ctx, 198, 252, 314, 252, 'smug');

      // Iconic thin Gold-Rim Glasses with dramatic anime glare!
      ctx.strokeStyle = '#e0b854';
      ctx.lineWidth = 5;
      ctx.fillStyle = 'rgba(215, 240, 255, 0.24)';
      ctx.fillRect(156, 228, 84, 52);
      ctx.strokeRect(156, 228, 84, 52);
      ctx.fillRect(272, 228, 84, 52);
      ctx.strokeRect(272, 228, 84, 52);
      // Bridge & temples
      ctx.beginPath();
      ctx.moveTo(240, 248); ctx.lineTo(272, 248);
      ctx.moveTo(156, 244); ctx.lineTo(124, 240);
      ctx.moveTo(356, 244); ctx.lineTo(388, 240);
      ctx.stroke();

      // Diagonal gleaming glasses lens flash
      ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.beginPath();
      ctx.moveTo(168, 232); ctx.lineTo(190, 232); ctx.lineTo(172, 276); ctx.lineTo(158, 276);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(284, 232); ctx.lineTo(306, 232); ctx.lineTo(288, 276); ctx.lineTo(274, 276);
      ctx.closePath();
      ctx.fill();

      // Nose
      ctx.strokeStyle = '#b48367';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(256, 252); ctx.lineTo(248, 304); ctx.lineTo(266, 308);
      ctx.stroke();

      // Overly wide "画大饼" smug grin showing teeth
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#6c342b';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(192, 344);
      ctx.quadraticCurveTo(256, 358, 320, 342);
      ctx.quadraticCurveTo(256, 392, 192, 344);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      // Cold Slick-Back VP (冷血大背头)
      ctx.fillStyle = '#10141a';
      ctx.beginPath();
      ctx.moveTo(126, 224);
      ctx.lineTo(118, 126);
      ctx.quadraticCurveTo(174, 62, 256, 68);
      ctx.quadraticCurveTo(338, 62, 394, 126);
      ctx.lineTo(386, 224);
      ctx.lineTo(362, 162);
      ctx.quadraticCurveTo(256, 134, 150, 162);
      ctx.closePath();
      ctx.fill();

      // Sharp combed gel streaks
      ctx.strokeStyle = 'rgba(130, 160, 190, 0.38)';
      ctx.lineWidth = 3;
      for (let i = -3; i <= 3; i++) {
        ctx.beginPath();
        ctx.moveTo(256 + i * 28, 140);
        ctx.lineTo(256 + i * 32, 86);
        ctx.stroke();
      }

      // Razor-flat cold eyebrows
      ctx.strokeStyle = '#151920';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(160, 228); ctx.lineTo(234, 232);
      ctx.moveTo(352, 228); ctx.lineTo(278, 232);
      ctx.stroke();

      // Ice-cold judgmental narrowed eyes
      BossFaceCanvas.drawEyes(ctx, 198, 252, 314, 252, 'cold');

      // Sharp nose & severe cheek hollows
      ctx.strokeStyle = 'rgba(110, 82, 68, 0.55)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(256, 240); ctx.lineTo(252, 308); ctx.lineTo(264, 310);
      ctx.moveTo(156, 306); ctx.lineTo(186, 354);
      ctx.moveTo(356, 306); ctx.lineTo(326, 354);
      ctx.stroke();

      // Stone-cold thin deadpan mouth
      ctx.strokeStyle = '#532c28';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(206, 360);
      ctx.lineTo(306, 360);
      ctx.stroke();
    }

    ctx.restore();
  }

  private static drawEyes(
    ctx: CanvasRenderingContext2D,
    lx: number,
    ly: number,
    rx: number,
    ry: number,
    mood: 'stern' | 'smug' | 'cold',
  ): void {
    const height = mood === 'cold' ? 10 : mood === 'smug' ? 12 : 15;
    for (const [ex, ey] of [[lx, ly], [rx, ry]]) {
      ctx.fillStyle = '#f2f5f7';
      ctx.beginPath();
      ctx.ellipse(ex, ey, 22, height, 0, 0, Math.PI * 2);
      ctx.fill();

      // Dark iris
      ctx.fillStyle = '#182028';
      ctx.beginPath();
      ctx.arc(ex, ey + 1, mood === 'cold' ? 7 : 8.5, 0, Math.PI * 2);
      ctx.fill();

      // Cold pinpoint catchlight
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex - 3, ey - 2, 2.5, 0, Math.PI * 2);
      ctx.fill();

      // Heavy upper eyelid shadow
      ctx.strokeStyle = '#3b241c';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(ex - 24, ey - height * 0.45);
      ctx.lineTo(ex + 24, ey - height * 0.45);
      ctx.stroke();
    }
  }
}
