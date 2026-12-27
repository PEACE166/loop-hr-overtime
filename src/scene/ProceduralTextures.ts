import * as THREE from 'three';

export interface WallTextureSet {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

/**
 * Generates Portal-inspired modular concrete/composite laboratory wall tiles
 * (dark charcoal lower wainscoting & sterile cold-white/slate upper modules).
 */
export function createModularWallTextures(variant: 'dark' | 'light'): WallTextureSet {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d')!;

  // Base fill
  ctx.fillStyle = variant === 'dark' ? '#1f252e' : '#58626e';
  ctx.fillRect(0, 0, size, size);

  rctx.fillStyle = variant === 'dark' ? '#9e9e9e' : '#b2b2b2';
  rctx.fillRect(0, 0, size, size);

  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  // Subtle industrial micro-speckle texture
  for (let i = 0; i < 4500; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const v = Math.random() > 0.5 ? 255 : 0;
    const alpha = Math.random() * 0.035;
    ctx.fillStyle = `rgba(${v},${v},${v},${alpha})`;
    ctx.fillRect(x, y, 2, 2);

    const rv = 135 + Math.floor(Math.random() * 55);
    rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rctx.fillRect(x, y, 3, 3);
  }

  // Modular 2x2 tile grid (Portal chamber panel aesthetics)
  const cells = 2;
  const step = size / cells;

  for (let gx = 0; gx < cells; gx++) {
    for (let gy = 0; gy < cells; gy++) {
      const px = gx * step;
      const py = gy * step;

      // Slight panel tonal variation
      const shadeShift = ((gx * 7 + gy * 13) % 3 - 1) * 6;
      if (variant === 'dark') {
        ctx.fillStyle = `rgb(${31 + shadeShift}, ${37 + shadeShift}, ${46 + shadeShift})`;
      } else {
        ctx.fillStyle = `rgb(${94 + shadeShift}, ${104 + shadeShift}, ${116 + shadeShift})`;
      }
      ctx.fillRect(px + 4, py + 4, step - 8, step - 8);

      // Subtle inner edge bevel highlight & recessed shadow
      ctx.strokeStyle = variant === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.14)';
      ctx.lineWidth = 2;
      ctx.strokeRect(px + 6, py + 6, step - 12, step - 12);

      // Recessed dark joint seams
      ctx.strokeStyle = '#090c10';
      ctx.lineWidth = 6;
      ctx.strokeRect(px, py, step, step);

      bctx.strokeStyle = '#141414';
      bctx.lineWidth = 7;
      bctx.strokeRect(px, py, step, step);

      rctx.strokeStyle = '#e8e8e8';
      rctx.lineWidth = 6;
      rctx.strokeRect(px, py, step, step);

      // Tiny recessed corner fastener dots
      const inset = 16;
      const corners = [
        [px + inset, py + inset],
        [px + step - inset, py + inset],
        [px + inset, py + step - inset],
        [px + step - inset, py + step - inset],
      ];
      for (const [cx, cy] of corners) {
        ctx.fillStyle = 'rgba(8, 11, 15, 0.55)';
        ctx.beginPath();
        ctx.arc(cx, cy, 2.6, 0, Math.PI * 2);
        ctx.fill();

        bctx.fillStyle = '#303030';
        bctx.beginPath();
        bctx.arc(cx, cy, 3, 0, Math.PI * 2);
        bctx.fill();
      }
    }
  }

  const configure = (canvas: HTMLCanvasElement, isColor: boolean): THREE.CanvasTexture => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 8;
    if (isColor) {
      tex.colorSpace = THREE.SRGBColorSpace;
    }
    return tex;
  };

  return {
    map: configure(colorCanvas, true),
    roughnessMap: configure(roughCanvas, false),
    bumpMap: configure(bumpCanvas, false),
  };
}

/**
 * Subtly reflective dark epoxy-coated laboratory floor tiles with faint sheen variation.
 */
export function createReflectiveFloorTextures(): WallTextureSet {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d')!;

  ctx.fillStyle = '#141920';
  ctx.fillRect(0, 0, size, size);

  // Glossy-matte epoxy floor roughness (dark = shinier, ~0.26 to 0.45)
  rctx.fillStyle = '#5c5c5c';
  rctx.fillRect(0, 0, size, size);

  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  const cells = 2;
  const step = size / cells;
  for (let gx = 0; gx < cells; gx++) {
    for (let gy = 0; gy < cells; gy++) {
      const px = gx * step;
      const py = gy * step;
      const v = (gx + gy) % 2 === 0 ? 22 : 25;
      ctx.fillStyle = `rgb(${v}, ${v + 5}, ${v + 12})`;
      ctx.fillRect(px + 3, py + 3, step - 6, step - 6);

      // Subtle scuff / wax polish blotches in roughness map
      for (let s = 0; s < 14; s++) {
        const sx = px + 14 + Math.random() * (step - 28);
        const sy = py + 14 + Math.random() * (step - 28);
        const rad = 16 + Math.random() * 34;
        const grad = rctx.createRadialGradient(sx, sy, 2, sx, sy, rad);
        const rv = 55 + Math.floor(Math.random() * 65);
        grad.addColorStop(0, `rgba(${rv},${rv},${rv},0.45)`);
        grad.addColorStop(1, 'rgba(92,92,92,0)');
        rctx.fillStyle = grad;
        rctx.beginPath();
        rctx.arc(sx, sy, rad, 0, Math.PI * 2);
        rctx.fill();
      }

      // Crisp dark floor tile seams
      ctx.strokeStyle = '#070a0e';
      ctx.lineWidth = 5;
      ctx.strokeRect(px, py, step, step);

      rctx.strokeStyle = '#d4d4d4';
      rctx.lineWidth = 6;
      rctx.strokeRect(px, py, step, step);

      bctx.strokeStyle = '#181818';
      bctx.lineWidth = 6;
      bctx.strokeRect(px, py, step, step);
    }
  }

  const configure = (canvas: HTMLCanvasElement, isColor: boolean): THREE.CanvasTexture => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(8, 7);
    tex.anisotropy = 8;
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  return {
    map: configure(colorCanvas, true),
    roughnessMap: configure(roughCanvas, false),
    bumpMap: configure(bumpCanvas, false),
  };
}

/**
 * Generates dark late-night office tower window-grid emissive texture
 * with only ~7% of cubicles still lit by lonely overtime workers.
 */
export function createSkyscraperWindowTexture(seed: number): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Dark steel facade
  ctx.fillStyle = '#060a12';
  ctx.fillRect(0, 0, w, h);

  let s = seed * 9301 + 49297;
  const rand = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };

  const cols = 8;
  const rows = 24;
  const cw = w / cols;
  const rh = h / rows;

  for (let r = 1; r < rows - 1; r++) {
    // Occasional entire overtime floor band
    const overtimeFloor = rand() < 0.06;
    for (let c = 0; c < cols; c++) {
      const lit = overtimeFloor ? rand() < 0.42 : rand() < 0.055;
      if (lit) {
        const pick = rand();
        if (pick < 0.58) {
          ctx.fillStyle = `rgba(176, 214, 232, ${0.45 + rand() * 0.45})`; // cold fluorescent cubicle
        } else if (pick < 0.88) {
          ctx.fillStyle = `rgba(246, 198, 122, ${0.4 + rand() * 0.45})`; // lonely warm desk lamp
        } else {
          ctx.fillStyle = `rgba(118, 210, 224, ${0.5 + rand() * 0.4})`; // cyan monitor glow
        }
        ctx.fillRect(c * cw + 2, r * rh + 2, cw - 4, rh - 4);
      } else {
        // Barely visible glass reflection
        ctx.fillStyle = 'rgba(18, 28, 44, 0.45)';
        ctx.fillRect(c * cw + 2, r * rh + 2, cw - 4, rh - 4);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  return tex;
}

/**
 * Giant red LED digital wall clock displaying FRI 23:42 (ticking colon & seconds)
 */
export class LedClockCanvas {
  public readonly canvas: HTMLCanvasElement;
  public readonly texture: THREE.CanvasTexture;
  private ctx: CanvasRenderingContext2D;
  private startPerf = performance.now();

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 1024;
    this.canvas.height = 320;
    this.ctx = this.canvas.getContext('2d')!;

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
    this.render(0);
  }

  public render(dreadLevel: number): void {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    const elapsedSec = Math.floor((performance.now() - this.startPerf) / 1000);
    const totalMinutes = 23 * 60 + 42 + Math.floor(elapsedSec / 60);
    const hours = Math.floor(totalMinutes / 60) % 24;
    const minutes = totalMinutes % 60;
    const secs = elapsedSec % 60;
    const colonOn = Math.floor(performance.now() / 500) % 2 === 0;

    // Deep glossy dark-tinted acrylic LED backing
    ctx.fillStyle = '#090506';
    ctx.fillRect(0, 0, w, h);

    // Faint LED matrix dot grid
    ctx.fillStyle = 'rgba(42, 10, 10, 0.35)';
    for (let y = 12; y < h; y += 12) {
      ctx.fillRect(0, y, w, 1);
    }

    // Header industrial status bar
    ctx.font = 'bold 24px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(220, 62, 52, 0.72)';
    ctx.fillText('LOOP HR // FLOOR 38 // OVERTIME MONITOR', 42, 48);

    ctx.fillStyle = 'rgba(255, 76, 62, 0.9)';
    ctx.fillText('STATUS: MANDATORY', w - 310, 48);

    // Subtle divider line
    ctx.fillStyle = 'rgba(220, 48, 40, 0.28)';
    ctx.fillRect(40, 64, w - 80, 2);

    // Ghost unlit LED backdrop ("888 88:88")
    ctx.font = '900 148px "JetBrains Mono", "Courier New", monospace';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(72, 12, 12, 0.34)';
    ctx.fillText('888 88:88', 46, 178);

    // Main glowing red LED clock text (FRI 23:42)
    const hh = String(hours).padStart(2, '0');
    const mm = String(minutes).padStart(2, '0');
    const ss = String(secs).padStart(2, '0');
    const sep = colonOn ? ':' : ' ';
    const mainText = `FRI ${hh}${sep}${mm}`;

    ctx.save();
    ctx.shadowColor = `rgba(255, 34, 24, ${0.7 + dreadLevel * 0.25})`;
    ctx.shadowBlur = 24 + dreadLevel * 12;
    ctx.fillStyle = '#ff2a1f';
    ctx.fillText(mainText, 46, 178);

    // Seconds badge
    ctx.font = '700 44px "JetBrains Mono", monospace';
    ctx.fillStyle = '#ff4b3f';
    ctx.fillText(`:${ss}`, 878, 206);
    ctx.restore();

    // Bottom ticker strip
    ctx.font = '600 22px "JetBrains Mono", sans-serif';
    ctx.fillStyle = 'rgba(215, 78, 68, 0.78)';
    ctx.fillText('KPI ALIGNMENT IN PROGRESS  ·  DO NOT CLOCK OUT BEFORE APPROVAL', 42, 282);

    this.texture.needsUpdate = true;
  }
}

/**
 * Portal-style minimalist chamber signage board (01 / LOOP HR)
 */
export function createChamberSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 768;
  const ctx = canvas.getContext('2d')!;

  // Cool pale fluorescent backlight panel
  ctx.fillStyle = '#d3dfe6';
  ctx.fillRect(0, 0, 512, 768);

  // Subtle grime vignette at corners
  const vig = ctx.createRadialGradient(256, 384, 140, 256, 384, 460);
  vig.addColorStop(0, 'rgba(255,255,255,0)');
  vig.addColorStop(1, 'rgba(38,52,64,0.34)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, 512, 768);

  // Thick dark Aperture-like framing header
  ctx.fillStyle = '#151c24';
  ctx.fillRect(36, 40, 440, 12);

  // Giant Chamber Number
  ctx.fillStyle = '#11171f';
  ctx.font = '900 184px "Inter", system-ui, sans-serif';
  ctx.fillText('01', 36, 224);

  // Sub-label
  ctx.font = '700 32px "JetBrains Mono", monospace';
  ctx.fillText('/ 05  STAGE 01', 268, 212);

  ctx.fillStyle = '#1b242f';
  ctx.fillRect(36, 258, 440, 5);

  ctx.font = '800 30px "JetBrains Mono", sans-serif';
  ctx.fillText('LOOP HR // OVERTIME', 36, 308);
  ctx.font = '600 24px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillStyle = '#31404f';
  ctx.fillText('闭环实验室 · 深夜抗压测试间', 36, 348);

  // Minimal hazard pictogram grid (4 clean industrial squares)
  const boxY = 394;
  const boxSize = 98;
  const gap = 16;
  const labels = ['23:42', 'KPI', 'NO EXIT', 'REC'];
  for (let i = 0; i < 4; i++) {
    const bx = 36 + i * (boxSize + gap);
    ctx.strokeStyle = '#18212b';
    ctx.lineWidth = 4;
    ctx.strokeRect(bx, boxY, boxSize, boxSize);

    ctx.fillStyle = i === 3 ? '#b9261d' : '#18212b';
    ctx.font = '800 20px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(labels[i], bx + boxSize / 2, boxY + 58);
  }
  ctx.textAlign = 'left';

  // Progress bar strip
  ctx.fillStyle = '#18212b';
  for (let i = 0; i < 16; i++) {
    ctx.globalAlpha = i < 4 ? 0.92 : 0.16;
    ctx.fillRect(36 + i * 28, 536, 18, 28);
  }
  ctx.globalAlpha = 1;

  // Footer slogan
  ctx.fillStyle = '#18212b';
  ctx.fillRect(36, 600, 440, 3);
  ctx.font = '700 22px "JetBrains Mono", monospace';
  ctx.fillText('FLOOR 38 // OBSERVATION ACTIVE', 36, 646);
  ctx.fillStyle = '#475869';
  ctx.font = '500 20px "PingFang SC", sans-serif';
  ctx.fillText('严禁未经审批私自打卡下班', 36, 686);
  ctx.fillText('PRESS [TAB] FOR LAB CONSOLE', 36, 722);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Hidden Easter Egg wall graffiti behind a slightly dislodged wall panel (PRD Section 2)
 */
export function createBonusLieGraffitiTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;

  // Raw concrete recess behind modular tile
  ctx.fillStyle = '#15181d';
  ctx.fillRect(0, 0, 512, 320);

  for (let i = 0; i < 1200; i++) {
    ctx.fillStyle = `rgba(0,0,0,${Math.random() * 0.25})`;
    ctx.fillRect(Math.random() * 512, Math.random() * 320, 4, 4);
  }

  // Scrawled frantic red marker / chalk graffiti
  ctx.save();
  ctx.translate(256, 148);
  ctx.rotate(-0.06);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#b9261d';
  ctx.shadowColor = 'rgba(180, 20, 15, 0.5)';
  ctx.shadowBlur = 6;
  ctx.font = '900 44px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText('年终奖是个谎言', 0, -24);

  ctx.font = '900 32px "JetBrains Mono", monospace';
  ctx.fillStyle = '#cc3228';
  ctx.fillText('THE BONUS IS A LIE', 0, 34);

  ctx.font = '700 20px "JetBrains Mono", monospace';
  ctx.fillStyle = 'rgba(204, 50, 40, 0.72)';
  ctx.fillText('THE BONUS IS A LIE  //  996', 0, 76);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Animated procedural rain streaks on the 38th-floor curtain wall glass.
 */
interface RainDrop {
  x: number;
  y: number;
  speed: number;
  len: number;
  width: number;
  alpha: number;
  wobblePhase: number;
}

export class RainGlassCanvas {
  public readonly canvas: HTMLCanvasElement;
  public readonly texture: THREE.CanvasTexture;
  private ctx: CanvasRenderingContext2D;
  private drops: RainDrop[] = [];
  private droplets: Array<{ x: number; y: number; r: number; a: number }> = [];

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 512;
    this.canvas.height = 512;
    this.ctx = this.canvas.getContext('2d')!;

    for (let i = 0; i < 110; i++) {
      this.drops.push({
        x: Math.random() * 512,
        y: Math.random() * 512,
        speed: 110 + Math.random() * 240,
        len: 18 + Math.random() * 68,
        width: 1 + Math.random() * 1.8,
        alpha: 0.16 + Math.random() * 0.42,
        wobblePhase: Math.random() * Math.PI * 2,
      });
    }

    for (let i = 0; i < 160; i++) {
      this.droplets.push({
        x: Math.random() * 512,
        y: Math.random() * 512,
        r: 0.8 + Math.random() * 2.2,
        a: 0.1 + Math.random() * 0.28,
      });
    }

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.wrapS = THREE.RepeatWrapping;
    this.texture.wrapT = THREE.RepeatWrapping;
    this.texture.repeat.set(2.2, 1.2);
  }

  public update(dt: number, dreadLevel: number): void {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    ctx.clearRect(0, 0, w, h);

    // Subtle cold mist condensation around edges
    const mist = ctx.createLinearGradient(0, 0, 0, h);
    mist.addColorStop(0, `rgba(110, 155, 195, ${0.04 + dreadLevel * 0.05})`);
    mist.addColorStop(0.5, 'rgba(65, 98, 130, 0.02)');
    mist.addColorStop(1, `rgba(120, 165, 205, ${0.09 + dreadLevel * 0.08})`);
    ctx.fillStyle = mist;
    ctx.fillRect(0, 0, w, h);

    // Static clinging condensation beads
    for (const bead of this.droplets) {
      ctx.fillStyle = `rgba(186, 224, 248, ${bead.a * (0.55 + dreadLevel * 0.65)})`;
      ctx.beginPath();
      ctx.arc(bead.x, bead.y, bead.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Active sliding rain rivulets
    const speedMult = 0.65 + dreadLevel * 0.95;
    const activeCount = Math.floor(this.drops.length * (0.45 + dreadLevel * 0.55));
    for (let i = 0; i < activeCount; i++) {
      const d = this.drops[i];
      d.y += d.speed * speedMult * dt;
      d.x += Math.sin(d.y * 0.025 + d.wobblePhase) * 6 * dt;
      if (d.y - d.len > h) {
        d.y = -Math.random() * 60;
        d.x = Math.random() * w;
      }

      const grad = ctx.createLinearGradient(d.x, d.y - d.len, d.x, d.y);
      grad.addColorStop(0, 'rgba(155, 206, 238, 0)');
      grad.addColorStop(0.85, `rgba(182, 226, 250, ${d.alpha * 0.7})`);
      grad.addColorStop(1, `rgba(225, 245, 255, ${d.alpha})`);

      ctx.strokeStyle = grad;
      ctx.lineWidth = d.width;
      ctx.beginPath();
      ctx.moveTo(d.x, d.y - d.len);
      ctx.lineTo(d.x, d.y);
      ctx.stroke();

      // Bright raindrop head bead
      ctx.fillStyle = `rgba(220, 242, 255, ${d.alpha * 0.95})`;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.width * 0.9, 0, Math.PI * 2);
      ctx.fill();
    }

    this.texture.needsUpdate = true;
  }
}

/**
 * Floor hazard pad ring beneath the central test dummy
 */
export function createTestPadTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);

  const cx = size / 2;
  const cy = size / 2;

  // Inner dark metallic platform circle
  ctx.fillStyle = '#181e27';
  ctx.beginPath();
  ctx.arc(cx, cy, 220, 0, Math.PI * 2);
  ctx.fill();

  // Hazard yellow/black industrial stripe ring
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, 244, 0, Math.PI * 2);
  ctx.arc(cx, cy, 218, 0, Math.PI * 2, true);
  ctx.clip();

  ctx.fillStyle = '#1a1c20';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#c48628';
  ctx.lineWidth = 22;
  for (let i = -size; i < size * 2; i += 44) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + size, size);
    ctx.stroke();
  }
  ctx.restore();

  // Subtle concentric calibration rings
  ctx.strokeStyle = 'rgba(110, 198, 207, 0.25)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 175, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, 90, 0, Math.PI * 2);
  ctx.stroke();

  // Crosshair markings
  ctx.beginPath();
  ctx.moveTo(cx - 190, cy);
  ctx.lineTo(cx - 110, cy);
  ctx.moveTo(cx + 110, cy);
  ctx.lineTo(cx + 190, cy);
  ctx.moveTo(cx, cy - 190);
  ctx.lineTo(cx, cy - 110);
  ctx.moveTo(cx, cy + 110);
  ctx.lineTo(cx, cy + 190);
  ctx.stroke();

  ctx.fillStyle = 'rgba(180, 196, 212, 0.52)';
  ctx.font = '700 18px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('TEST SUBJECT ZONE // EXEC-01', cx, cy + 150);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}
