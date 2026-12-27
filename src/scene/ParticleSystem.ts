import * as THREE from 'three';

type ParticleKind = 'pancake' | 'unread99' | 'paper' | 'bsod' | 'keycap';

interface ActiveParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  angVel: THREE.Vector3;
  life: number;
  maxLife: number;
  kind: ParticleKind;
}

/**
 * Zero-gore corporate impact particle emitter (PRD Section 1 Iron Rule #1):
 * Only emits golden scallion pancakes (金色葱油大饼), red 99+ unread notification badges,
 * fluttering white A4 OKR papers, blue-screen error fragments, and flying mechanical keycaps.
 */
export class ZeroGoreParticleSystem {
  private group = new THREE.Group();
  private particles: ActiveParticle[] = [];

  private pancakeGeo: THREE.CylinderGeometry;
  private pancakeMat: THREE.MeshStandardMaterial;

  private unreadGeo: THREE.BoxGeometry;
  private unreadMat: THREE.MeshStandardMaterial;

  private paperGeo: THREE.PlaneGeometry;
  private paperMat: THREE.MeshStandardMaterial;

  private bsodGeo: THREE.BoxGeometry;
  private bsodMat: THREE.MeshStandardMaterial;

  private keycapGeo: THREE.BoxGeometry;
  private keycapMat: THREE.MeshStandardMaterial;

  constructor(scene: THREE.Scene) {
    scene.add(this.group);

    this.pancakeGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.024, 14);
    this.pancakeMat = new THREE.MeshStandardMaterial({
      map: this.createPancakeTexture(),
      roughness: 0.55,
      metalness: 0.08,
    });

    this.unreadGeo = new THREE.BoxGeometry(0.16, 0.1, 0.02);
    this.unreadMat = new THREE.MeshStandardMaterial({
      map: this.createUnread99Texture(),
      emissive: new THREE.Color(0x660f0f),
      emissiveIntensity: 0.45,
      roughness: 0.35,
    });

    this.paperGeo = new THREE.PlaneGeometry(0.18, 0.24);
    this.paperMat = new THREE.MeshStandardMaterial({
      map: this.createOkrPaperTexture(),
      roughness: 0.85,
      side: THREE.DoubleSide,
    });

    this.bsodGeo = new THREE.BoxGeometry(0.16, 0.12, 0.018);
    this.bsodMat = new THREE.MeshStandardMaterial({
      map: this.createBsodChipTexture(),
      emissive: new THREE.Color(0x0b3688),
      emissiveIntensity: 0.65,
      roughness: 0.3,
    });

    this.keycapGeo = new THREE.BoxGeometry(0.06, 0.045, 0.06);
    this.keycapMat = new THREE.MeshStandardMaterial({
      color: 0xd4dae2,
      roughness: 0.45,
      metalness: 0.1,
    });
  }

  private createPancakeTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    const grad = ctx.createRadialGradient(64, 64, 10, 64, 64, 62);
    grad.addColorStop(0, '#f3c356');
    grad.addColorStop(0.75, '#d6952e');
    grad.addColorStop(1, '#9c6018');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);

    // Charred golden bubbles + green scallion flecks
    for (let i = 0; i < 36; i++) {
      ctx.fillStyle = i % 3 === 0 ? '#3e7f3a' : '#8b4c14';
      ctx.beginPath();
      ctx.ellipse(
        18 + Math.random() * 92,
        18 + Math.random() * 92,
        3 + Math.random() * 5,
        2 + Math.random() * 3,
        Math.random() * Math.PI,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createUnread99Texture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 80;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#e02924';
    ctx.fillRect(0, 0, 128, 80);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 120, 72);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 42px "JetBrains Mono", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('99+', 64, 43);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createOkrPaperTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 176;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#e9eef2';
    ctx.fillRect(0, 0, 128, 176);
    ctx.fillStyle = '#24303f';
    ctx.font = '900 22px "JetBrains Mono", sans-serif';
    ctx.fillText('Q4 OKR', 14, 32);
    ctx.fillStyle = '#8b99a8';
    for (let y = 48; y < 156; y += 14) {
      ctx.fillRect(14, y, 60 + ((y * 17) % 40), 5);
    }
    ctx.strokeStyle = '#d62828';
    ctx.lineWidth = 3;
    ctx.strokeRect(66, 118, 48, 28);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createBsodChipTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 96;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#0e47b8';
    ctx.fillRect(0, 0, 128, 96);
    ctx.fillStyle = '#e4f0ff';
    ctx.font = '700 18px "JetBrains Mono", monospace';
    ctx.fillText(':( ERR', 10, 34);
    ctx.font = '600 13px "JetBrains Mono", monospace';
    ctx.fillText('KPI_NULL', 10, 62);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  public emitImpactBurst(origin: THREE.Vector3, count = 20): void {
    const kinds: ParticleKind[] = ['pancake', 'unread99', 'paper', 'bsod', 'keycap'];

    for (let i = 0; i < count; i++) {
      const kind = kinds[i % kinds.length];
      let geo: THREE.BufferGeometry;
      let mat: THREE.Material;
      switch (kind) {
        case 'pancake':
          geo = this.pancakeGeo;
          mat = this.pancakeMat;
          break;
        case 'unread99':
          geo = this.unreadGeo;
          mat = this.unreadMat;
          break;
        case 'paper':
          geo = this.paperGeo;
          mat = this.paperMat;
          break;
        case 'bsod':
          geo = this.bsodGeo;
          mat = this.bsodMat;
          break;
        case 'keycap':
          geo = this.keycapGeo;
          mat = this.keycapMat;
          break;
      }

      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(origin).add(
        new THREE.Vector3(
          (Math.random() - 0.5) * 0.35,
          (Math.random() - 0.5) * 0.35,
          (Math.random() - 0.5) * 0.35,
        ),
      );
      mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      this.group.add(mesh);

      const angle = Math.random() * Math.PI * 2;
      const speed = 1.8 + Math.random() * 3.4;
      const vel = new THREE.Vector3(
        Math.cos(angle) * speed,
        1.6 + Math.random() * 3.2,
        Math.sin(angle) * speed,
      );
      const angVel = new THREE.Vector3(
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 14,
      );

      this.particles.push({
        mesh,
        vel,
        angVel,
        life: 0,
        maxLife: 2.6 + Math.random() * 1.8,
        kind,
      });
    }

    // Cap active particles for rock-solid framerate
    while (this.particles.length > 180) {
      const oldest = this.particles.shift()!;
      this.group.remove(oldest.mesh);
    }
  }

  /** Dramatic upward golden scallion pancake & OKR confetti fountain from the Incinerator! */
  public emitIncineratorFountain(origin: THREE.Vector3, count = 42): void {
    const weightedKinds: ParticleKind[] = [
      'pancake',
      'pancake',
      'pancake',
      'paper',
      'unread99',
      'bsod',
      'keycap',
    ];

    for (let i = 0; i < count; i++) {
      const kind = weightedKinds[i % weightedKinds.length];
      let geo: THREE.BufferGeometry;
      let mat: THREE.Material;
      switch (kind) {
        case 'pancake':
          geo = this.pancakeGeo;
          mat = this.pancakeMat;
          break;
        case 'unread99':
          geo = this.unreadGeo;
          mat = this.unreadMat;
          break;
        case 'paper':
          geo = this.paperGeo;
          mat = this.paperMat;
          break;
        case 'bsod':
          geo = this.bsodGeo;
          mat = this.bsodMat;
          break;
        case 'keycap':
          geo = this.keycapGeo;
          mat = this.keycapMat;
          break;
      }

      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(origin).add(
        new THREE.Vector3((Math.random() - 0.5) * 0.7, Math.random() * 0.35, (Math.random() - 0.5) * 0.7),
      );
      mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      mesh.scale.setScalar(kind === 'pancake' ? 1.25 : 1.0);
      this.group.add(mesh);

      const angle = Math.random() * Math.PI * 2;
      const radial = 1.2 + Math.random() * 3.8;
      const vel = new THREE.Vector3(
        Math.cos(angle) * radial,
        5.8 + Math.random() * 5.2,
        Math.sin(angle) * radial,
      );
      const angVel = new THREE.Vector3(
        (Math.random() - 0.5) * 16,
        (Math.random() - 0.5) * 16,
        (Math.random() - 0.5) * 16,
      );

      this.particles.push({
        mesh,
        vel,
        angVel,
        life: 0,
        maxLife: 3.0 + Math.random() * 1.8,
        kind,
      });
    }

    while (this.particles.length > 200) {
      const oldest = this.particles.shift()!;
      this.group.remove(oldest.mesh);
    }
  }

  public update(dt: number, gravityScale: number): void {
    const g = -9.82 * gravityScale;

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.group.remove(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }

      // Papers flutter down gently with air drag; heavier pancakes/keycaps drop faster
      const drag = p.kind === 'paper' ? 0.94 : 0.992;
      const gravMult = p.kind === 'paper' ? 0.35 : 1.0;

      p.vel.y += g * gravMult * dt;
      p.vel.multiplyScalar(Math.pow(drag, dt * 60));

      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += p.angVel.x * dt;
      p.mesh.rotation.y += p.angVel.y * dt;
      p.mesh.rotation.z += p.angVel.z * dt;

      // Floor bounce
      if (p.mesh.position.y < 0.03) {
        p.mesh.position.y = 0.03;
        p.vel.y *= -0.35;
        p.vel.x *= 0.72;
        p.vel.z *= 0.72;
        p.angVel.multiplyScalar(0.65);
      }

      // Shrink cleanly in final 0.4s
      const remaining = p.maxLife - p.life;
      if (remaining < 0.4) {
        const s = Math.max(0.01, remaining / 0.4);
        p.mesh.scale.setScalar(s);
      }
    }
  }
}
