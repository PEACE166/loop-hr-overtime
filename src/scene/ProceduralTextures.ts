import * as THREE from 'three';

export interface WallTextureSet {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

/**
 * Generates Portal-inspired modular concrete/composite laboratory wall tiles
 * with crisper architectural panel seams, bevel highlights, and serial markings.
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

  ctx.fillStyle = variant === 'dark' ? '#232a34' : '#657180';
  ctx.fillRect(0, 0, size, size);

  rctx.fillStyle = variant === 'dark' ? '#969696' : '#aeaeae';
  rctx.fillRect(0, 0, size, size);

  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  // Subtle industrial micro-grain
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const v = Math.random() > 0.5 ? 255 : 0;
    ctx.fillStyle = `rgba(${v},${v},${v},${Math.random() * 0.036})`;
    ctx.fillRect(x, y, 2, 2);

    const rv = 132 + Math.floor(Math.random() * 52);
    rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rctx.fillRect(x, y, 3, 3);
  }

  // Modular 2x2 Aperture-style tile grid with crisp expansion joints
  const cells = 2;
  const step = size / cells;

  for (let gx = 0; gx < cells; gx++) {
    for (let gy = 0; gy < cells; gy++) {
      const px = gx * step;
      const py = gy * step;

      const shadeShift = ((gx * 7 + gy * 13) % 3 - 1) * 7;
      if (variant === 'dark') {
        ctx.fillStyle = `rgb(${35 + shadeShift}, ${42 + shadeShift}, ${52 + shadeShift})`;
      } else {
        ctx.fillStyle = `rgb(${102 + shadeShift}, ${114 + shadeShift}, ${128 + shadeShift})`;
      }
      ctx.fillRect(px + 4, py + 4, step - 8, step - 8);

      // Subtle inner chamfer highlight
      ctx.strokeStyle = variant === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 2;
      ctx.strokeRect(px + 7, py + 7, step - 14, step - 14);

      // Deep dark panel seams
      ctx.strokeStyle = '#080b0f';
      ctx.lineWidth = 7;
      ctx.strokeRect(px, py, step, step);

      bctx.strokeStyle = '#0e0e0e';
      bctx.lineWidth = 8;
      bctx.strokeRect(px, py, step, step);

      rctx.strokeStyle = '#ececec';
      rctx.lineWidth = 7;
      rctx.strokeRect(px, py, step, step);

      // Subtle stamped panel alignment code in lower corner
      ctx.fillStyle = variant === 'dark' ? 'rgba(155,176,198,0.18)' : 'rgba(20,28,38,0.25)';
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.fillText(`P-${gx}${gy} // 38F`, px + 14, py + step - 14);

      // Corner recessed hex bolts
      const inset = 16;
      const corners = [
        [px + inset, py + inset],
        [px + step - inset, py + inset],
        [px + inset, py + step - inset],
        [px + step - inset, py + step - inset],
      ];
      for (const [cx, cy] of corners) {
        ctx.fillStyle = 'rgba(8, 11, 15, 0.6)';
        ctx.beginPath();
        ctx.arc(cx, cy, 2.8, 0, Math.PI * 2);
        ctx.fill();

        bctx.fillStyle = '#282828';
        bctx.beginPath();
        bctx.arc(cx, cy, 3.2, 0, Math.PI * 2);
        bctx.fill();
      }
    }
  }

  const configure = (canvas: HTMLCanvasElement, isColor: boolean): THREE.CanvasTexture => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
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
 * Subtly reflective dark epoxy-coated laboratory floor tiles with crisp industrial seams.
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

  ctx.fillStyle = '#181e27';
  ctx.fillRect(0, 0, size, size);

  rctx.fillStyle = '#585858';
  rctx.fillRect(0, 0, size, size);

  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  const cells = 2;
  const step = size / cells;
  for (let gx = 0; gx < cells; gx++) {
    for (let gy = 0; gy < cells; gy++) {
      const px = gx * step;
      const py = gy * step;
      const v = (gx + gy) % 2 === 0 ? 25 : 29;
      ctx.fillStyle = `rgb(${v}, ${v + 6}, ${v + 13})`;
      ctx.fillRect(px + 3, py + 3, step - 6, step - 6);

      // Subtle glossy polish blotches
      for (let s = 0; s < 14; s++) {
        const sx = px + 14 + Math.random() * (step - 28);
        const sy = py + 14 + Math.random() * (step - 28);
        const rad = 16 + Math.random() * 34;
        const grad = rctx.createRadialGradient(sx, sy, 2, sx, sy, rad);
        const rv = 50 + Math.floor(Math.random() * 65);
        grad.addColorStop(0, `rgba(${rv},${rv},${rv},0.45)`);
        grad.addColorStop(1, 'rgba(88,88,88,0)');
        rctx.fillStyle = grad;
        rctx.beginPath();
        rctx.arc(sx, sy, rad, 0, Math.PI * 2);
        rctx.fill();
      }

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
 * Generates dark late-night office tower window-grid emissive texture.
 */
export function createSkyscraperWindowTexture(seed: number): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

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
    const overtimeFloor = rand() < 0.07;
    for (let c = 0; c < cols; c++) {
      const lit = overtimeFloor ? rand() < 0.45 : rand() < 0.065;
      if (lit) {
        const pick = rand();
        if (pick < 0.56) {
          ctx.fillStyle = `rgba(182, 220, 240, ${0.5 + rand() * 0.45})`;
        } else if (pick < 0.86) {
          ctx.fillStyle = `rgba(250, 202, 128, ${0.45 + rand() * 0.45})`;
        } else {
          ctx.fillStyle = `rgba(122, 218, 232, ${0.55 + rand() * 0.4})`;
        }
        ctx.fillRect(c * cw + 2, r * rh + 2, cw - 4, rh - 4);
      } else {
        ctx.fillStyle = 'rgba(20, 32, 48, 0.45)';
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
 * Giant red LED digital wall clock displaying FRI 23:42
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
    this.render(0.6);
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

    ctx.fillStyle = '#090506';
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = 'rgba(42, 10, 10, 0.35)';
    for (let y = 12; y < h; y += 12) {
      ctx.fillRect(0, y, w, 1);
    }

    ctx.font = 'bold 24px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(220, 62, 52, 0.78)';
    ctx.fillText('CHAMBER 0996 // FLOOR 38 // OVERTIME MONITOR', 42, 48);

    ctx.fillStyle = 'rgba(255, 76, 62, 0.92)';
    ctx.fillText('STATUS: MANDATORY', w - 310, 48);

    ctx.fillStyle = 'rgba(220, 48, 40, 0.28)';
    ctx.fillRect(40, 64, w - 80, 2);

    ctx.font = '900 148px "JetBrains Mono", "Courier New", monospace';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(72, 12, 12, 0.34)';
    ctx.fillText('888 88:88', 46, 178);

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

    ctx.font = '700 44px "JetBrains Mono", monospace';
    ctx.fillStyle = '#ff4b3f';
    ctx.fillText(`:${ss}`, 878, 206);
    ctx.restore();

    ctx.font = '600 22px "JetBrains Mono", sans-serif';
    ctx.fillStyle = 'rgba(215, 78, 68, 0.78)';
    ctx.fillText('KPI ALIGNMENT IN PROGRESS  ·  DO NOT CLOCK OUT BEFORE APPROVAL', 42, 282);

    this.texture.needsUpdate = true;
  }
}

/**
 * Portal-style minimalist chamber signage board (CHAMBER 0996)
 */
export function createChamberSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 768;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#d3dfe6';
  ctx.fillRect(0, 0, 512, 768);

  const vig = ctx.createRadialGradient(256, 384, 140, 256, 384, 460);
  vig.addColorStop(0, 'rgba(255,255,255,0)');
  vig.addColorStop(1, 'rgba(38,52,64,0.34)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, 512, 768);

  ctx.fillStyle = '#151c24';
  ctx.fillRect(36, 40, 440, 12);

  ctx.fillStyle = '#11171f';
  ctx.font = '900 132px "Inter", system-ui, sans-serif';
  ctx.fillText('0996', 36, 204);

  ctx.font = '700 28px "JetBrains Mono", monospace';
  ctx.fillText('CHAMBER 0996 // STAGE 02', 36, 246);

  ctx.fillStyle = '#1b242f';
  ctx.fillRect(36, 266, 440, 5);

  ctx.font = '800 30px "JetBrains Mono", sans-serif';
  ctx.fillText('LOOP HR // OVERTIME', 36, 314);
  ctx.font = '600 24px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillStyle = '#31404f';
  ctx.fillText('闭环实验室 · 深夜物理沟通测试间', 36, 352);

  const boxY = 396;
  const boxSize = 98;
  const gap = 16;
  const labels = ['PORTAL', 'GRAV-E', 'LAUNCH', 'BURN'];
  for (let i = 0; i < 4; i++) {
    const bx = 36 + i * (boxSize + gap);
    ctx.strokeStyle = '#18212b';
    ctx.lineWidth = 4;
    ctx.strokeRect(bx, boxY, boxSize, boxSize);

    ctx.fillStyle = i === 3 ? '#b9261d' : i === 0 ? '#1179b8' : '#18212b';
    ctx.font = '800 18px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(labels[i], bx + boxSize / 2, boxY + 56);
  }
  ctx.textAlign = 'left';

  ctx.fillStyle = '#18212b';
  for (let i = 0; i < 16; i++) {
    ctx.globalAlpha = i < 9 ? 0.92 : 0.16;
    ctx.fillRect(36 + i * 28, 536, 18, 28);
  }
  ctx.globalAlpha = 1;

  ctx.fillStyle = '#18212b';
  ctx.fillRect(36, 600, 440, 3);
  ctx.font = '700 21px "JetBrains Mono", monospace';
  ctx.fillText('LMB: BLUE PORTAL · RMB: ORANGE', 36, 646);
  ctx.fillStyle = '#475869';
  ctx.font = '600 20px "PingFang SC", sans-serif';
  ctx.fillText('E 键引力抓举 · 禁止私自准点下班', 36, 686);
  ctx.fillText('PRESS [TAB] FOR LIVE TUNING', 36, 722);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Oppressive red-background white-text Chinese big-tech corporate brainwashing slogan banners
 */
export function createCorporateBannerTexture(
  headline: string,
  subtitle: string,
  vertical = false,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = vertical ? 256 : 1024;
  canvas.height = vertical ? 640 : 256;
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;

  // Classic suffocating corporate crimson fabric banner
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#9e1518');
  grad.addColorStop(0.5, '#b6191d');
  grad.addColorStop(1, '#841013');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle woven fabric horizontal/vertical creases
  ctx.fillStyle = 'rgba(0,0,0,0.08)';
  for (let i = 0; i < (vertical ? h : w); i += 14) {
    if (vertical) ctx.fillRect(0, i, w, 2);
    else ctx.fillRect(i, 0, 2, h);
  }

  // Stark gold/white border frame
  ctx.strokeStyle = 'rgba(246, 224, 178, 0.85)';
  ctx.lineWidth = 8;
  ctx.strokeRect(14, 14, w - 28, h - 28);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, w - 48, h - 48);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (vertical) {
    ctx.fillStyle = '#fff9f2';
    ctx.font = '900 56px "PingFang SC", "Microsoft YaHei", sans-serif';
    const chars = [...headline];
    const startY = 92;
    const stepY = Math.min(72, (h - 190) / Math.max(1, chars.length - 1));
    chars.forEach((ch, idx) => {
      ctx.fillText(ch, w / 2, startY + idx * stepY);
    });
    ctx.fillStyle = '#f8d288';
    ctx.font = '700 18px "JetBrains Mono", monospace';
    ctx.fillText(subtitle, w / 2, h - 48);
  } else {
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 8;
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 76px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(headline, w / 2, h * 0.44);

    ctx.shadowBlur = 0;
    ctx.fillStyle = '#f8d896';
    ctx.font = '700 24px "JetBrains Mono", "PingFang SC", sans-serif';
    ctx.fillText(subtitle, w / 2, h * 0.78);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Stenciled industrial wall plaque ("CHAMBER 0996")
 */
export function createChamberPlaqueTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 144;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#141a22';
  ctx.fillRect(0, 0, 512, 144);
  ctx.strokeStyle = '#6ec6cf';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, 496, 128);

  // Left hazard stripe tab
  ctx.fillStyle = '#d6902a';
  ctx.fillRect(16, 16, 22, 112);

  ctx.fillStyle = '#e5eef6';
  ctx.font = '900 50px "JetBrains Mono", monospace';
  ctx.fillText('CHAMBER 0996', 58, 76);

  ctx.fillStyle = '#7fc8d4';
  ctx.font = '700 18px "JetBrains Mono", monospace';
  ctx.fillText('LOOP HR // FLOOR 38 // OVERTIME LAB', 60, 114);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Glowing office workstation desktop screen: half-finished urgent PPT + BSOD split
 */
export function createWorkstationScreenTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;

  // Classic corporate PPT dark editor frame + blinding BSOD crash popup
  ctx.fillStyle = '#1b2638';
  ctx.fillRect(0, 0, 512, 320);

  // Top PowerPoint orange ribbon bar
  ctx.fillStyle = '#c44625';
  ctx.fillRect(0, 0, 512, 34);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 15px "JetBrains Mono", "PingFang SC", sans-serif';
  ctx.fillText('Q4_战略闭环汇报_终版_v19_绝对不改.pptx', 14, 22);

  // White slide canvas on left
  ctx.fillStyle = '#edf2f7';
  ctx.fillRect(24, 52, 270, 220);
  ctx.fillStyle = '#1a202c';
  ctx.font = '900 22px "PingFang SC", sans-serif';
  ctx.fillText('如何用 0 预算', 40, 96);
  ctx.fillText('实现 500% 增长', 40, 128);
  // Fake hockey-stick chart
  ctx.strokeStyle = '#c53030';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(46, 232);
  ctx.lineTo(116, 228);
  ctx.lineTo(186, 200);
  ctx.lineTo(266, 110);
  ctx.stroke();

  // Overlapping bright BSOD crash window on right!
  ctx.fillStyle = '#0e52c4';
  ctx.fillRect(220, 84, 272, 204);
  ctx.strokeStyle = '#99c8ff';
  ctx.lineWidth = 3;
  ctx.strokeRect(224, 88, 264, 196);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 38px "JetBrains Mono", monospace';
  ctx.fillText(':(', 240, 134);
  ctx.font = '700 16px "JetBrains Mono", monospace';
  ctx.fillText('ERR_OVERTIME_FATAL', 240, 168);
  ctx.font = '500 13px "JetBrains Mono", monospace';
  ctx.fillStyle = '#d4e8ff';
  ctx.fillText('PPT_AUTOSAVE: FAILED (0%)', 240, 198);
  ctx.fillText('UNREAD MESSAGES: 99+', 240, 222);
  ctx.fillText('PRESS ANY KEY TO CRY...', 240, 252);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Stenciled cardboard/industrial "紧急需求" / "996 需求箱" physics crate texture
 */
export function createUrgentCrateTexture(variant: 0 | 1 | 2): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  if (variant === 2) {
    // Aperture-style dark metallic 996 Weighted Requirement Cube
    ctx.fillStyle = '#2a323d';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#11161d';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, 242, 242);
    ctx.strokeStyle = '#6ec6cf';
    ctx.lineWidth = 4;
    ctx.strokeRect(24, 24, 208, 208);

    ctx.fillStyle = '#e89d38';
    ctx.font = '900 48px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('996', 128, 118);
    ctx.fillStyle = '#d6e3f0';
    ctx.font = '800 26px "PingFang SC", sans-serif';
    ctx.fillText('核心需求方块', 128, 168);
    ctx.font = '700 14px "JetBrains Mono", monospace';
    ctx.fillStyle = '#7ec9d4';
    ctx.fillText('DO NOT INCINERATE', 128, 204);
  } else {
    // Corrugated kraft office archive box stamped with bright red "紧急需求"
    ctx.fillStyle = variant === 0 ? '#9c7852' : '#8b6a48';
    ctx.fillRect(0, 0, 256, 256);

    // Subtle cardboard flutes
    ctx.fillStyle = 'rgba(0,0,0,0.07)';
    for (let y = 0; y < 256; y += 8) {
      ctx.fillRect(0, y, 256, 2);
    }

    // Packing tape strip across center seam
    ctx.fillStyle = 'rgba(214, 178, 96, 0.72)';
    ctx.fillRect(0, 112, 256, 32);

    // Bold box border
    ctx.strokeStyle = '#4f3a24';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 248, 248);

    // White shipping sticker
    ctx.fillStyle = '#f2ede4';
    ctx.fillRect(28, 30, 200, 102);
    ctx.strokeStyle = '#b91c1c';
    ctx.lineWidth = 4;
    ctx.strokeRect(34, 36, 188, 90);

    ctx.fillStyle = '#c41e1e';
    ctx.textAlign = 'center';
    ctx.font = '900 36px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(variant === 0 ? '紧急需求' : 'P0 返工', 128, 86);
    ctx.fillStyle = '#222830';
    ctx.font = '700 15px "JetBrains Mono", monospace';
    ctx.fillText(variant === 0 ? 'PRIORITY: P0 // TONIGHT' : 'URGENT // REWRITE x5', 128, 114);

    // Bottom fragile arrow icon text
    ctx.fillStyle = '#332414';
    ctx.font = '800 18px "JetBrains Mono", monospace';
    ctx.fillText('▲ THIS SIDE UP · KPI ▲', 128, 212);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Hidden Easter Egg wall graffiti behind dislodged wall panel (PRD Section 2)
 */
export function createBonusLieGraffitiTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#121317';
  ctx.fillRect(0, 0, 512, 320);

  for (let i = 0; i < 1400; i++) {
    ctx.fillStyle = `rgba(0,0,0,${Math.random() * 0.28})`;
    ctx.fillRect(Math.random() * 512, Math.random() * 320, 4, 4);
  }

  // Scrawled eerie handwritten dark-red marker graffiti + dripping strokes
  ctx.save();
  ctx.translate(256, 152);
  ctx.rotate(-0.055);
  ctx.textAlign = 'center';

  ctx.fillStyle = '#c9231d';
  ctx.shadowColor = 'rgba(215, 24, 18, 0.7)';
  ctx.shadowBlur = 12;
  ctx.font = '900 40px "JetBrains Mono", monospace';
  ctx.fillText('THE BONUS IS A LIE', 0, -40);

  ctx.font = '900 46px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillStyle = '#e02f28';
  ctx.fillText('年终奖是个谎言', 0, 26);

  ctx.font = '700 20px "JetBrains Mono", monospace';
  ctx.fillStyle = 'rgba(220, 54, 44, 0.78)';
  ctx.fillText('DO NOT TRUST THE CAKE  //  RUN AT 18:00', 0, 82);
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
        alpha: 0.18 + Math.random() * 0.44,
        wobblePhase: Math.random() * Math.PI * 2,
      });
    }

    for (let i = 0; i < 160; i++) {
      this.droplets.push({
        x: Math.random() * 512,
        y: Math.random() * 512,
        r: 0.8 + Math.random() * 2.2,
        a: 0.12 + Math.random() * 0.28,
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

    const mist = ctx.createLinearGradient(0, 0, 0, h);
    mist.addColorStop(0, `rgba(110, 155, 195, ${0.04 + dreadLevel * 0.05})`);
    mist.addColorStop(0.5, 'rgba(65, 98, 130, 0.02)');
    mist.addColorStop(1, `rgba(120, 165, 205, ${0.09 + dreadLevel * 0.08})`);
    ctx.fillStyle = mist;
    ctx.fillRect(0, 0, w, h);

    for (const bead of this.droplets) {
      ctx.fillStyle = `rgba(186, 224, 248, ${bead.a * (0.55 + dreadLevel * 0.65)})`;
      ctx.beginPath();
      ctx.arc(bead.x, bead.y, bead.r, 0, Math.PI * 2);
      ctx.fill();
    }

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

  ctx.fillStyle = '#181e27';
  ctx.beginPath();
  ctx.arc(cx, cy, 220, 0, Math.PI * 2);
  ctx.fill();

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

  ctx.strokeStyle = 'rgba(110, 198, 207, 0.32)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 175, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, 90, 0, Math.PI * 2);
  ctx.stroke();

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

  ctx.fillStyle = 'rgba(195, 215, 232, 0.65)';
  ctx.font = '700 18px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('TEST SUBJECT ZONE // CHAMBER 0996', cx, cy + 150);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Procedural black-and-yellow industrial hazard tape stripe texture
 */
export function createHazardStripeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#191b1f';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#d4952a';
  for (let x = -64; x < 320; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 24, 0);
    ctx.lineTo(x - 8, 64);
    ctx.lineTo(x - 32, 64);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
