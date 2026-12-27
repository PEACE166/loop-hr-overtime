import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import type { AmbientAudioEngine } from '../audio/AmbientAudioEngine';

export interface InteractionTarget {
  type: 'boss' | 'loose-panel';
  label: string;
}

export interface ControllerCallbacks {
  onPointerLockChange: (locked: boolean) => void;
  onShoveBoss: (direction: THREE.Vector3) => void;
  onToggleLoosePanel: () => void;
}

/**
 * Physics-backed First-Person Controller:
 * - WASD movement + Space jump + Pointer Lock mouse look
 * - Graceful fallback drag-to-look if Pointer Lock is blocked by an embedded iframe
 * - Subtle grounded footstep cadence & headbob
 * - Center-screen raycast for gentle boss dummy shoving & Easter-egg loose wall panel
 */
export class FirstPersonController {
  public readonly body: CANNON.Body;
  public isLocked = false;
  public controlsEnabled = false;

  private yaw = 0;       // Facing -Z initially (looking right at Boss & 2nd-floor observation room)
  private pitch = 0.04;  // Slight upward gaze toward Boss CRT & observation bay
  private keys = new Set<string>();
  private isGrounded = false;
  private wasGrounded = true;
  private groundContacts = 0;

  private headBobPhase = 0;
  private stepAudioAccum = 0;
  private raycaster = new THREE.Raycaster();
  private currentTarget: InteractionTarget | null = null;

  // Fallback drag-to-look state when pointer lock is unavailable
  private isDraggingFallback = false;
  private dragMoved = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  private readonly eyeOffset = 1.24; // sphere radius 0.46 + 1.24 = 1.70m eye height
  private readonly moveSpeed = 4.6;
  private readonly jumpSpeed = 5.4;

  constructor(
    private camera: THREE.PerspectiveCamera,
    private domElement: HTMLCanvasElement,
    physicsWorld: CANNON.World,
    playerMaterial: CANNON.Material,
    private audio: AmbientAudioEngine,
    private callbacks: ControllerCallbacks,
  ) {
    this.body = new CANNON.Body({
      mass: 68,
      material: playerMaterial,
      fixedRotation: true,
      linearDamping: 0.08,
    });
    this.body.addShape(new CANNON.Sphere(0.46));
    this.body.position.set(0, 0.48, 4.35);
    physicsWorld.addBody(this.body);

    // Track floor contacts cleanly for crisp Space jumping
    this.body.addEventListener('collide', (ev: { contact: CANNON.ContactEquation }) => {
      const contactNormal = new CANNON.Vec3();
      if (ev.contact.bi.id === this.body.id) {
        ev.contact.ni.negate(contactNormal);
      } else {
        contactNormal.copy(ev.contact.ni);
      }
      if (contactNormal.y > 0.55) {
        this.groundContacts++;
        this.isGrounded = true;
      }
    });

    this.bindEvents();
    this.syncCamera(0);
  }

  public getCurrentTarget(): InteractionTarget | null {
    return this.currentTarget;
  }

  public getPosition(target = new THREE.Vector3()): THREE.Vector3 {
    return target.set(this.body.position.x, this.body.position.y + this.eyeOffset, this.body.position.z);
  }

  public getLookDirection(target = new THREE.Vector3()): THREE.Vector3 {
    return this.camera.getWorldDirection(target);
  }

  public requestPointerLock(): void {
    try {
      if (document.pointerLockElement !== this.domElement && this.domElement.requestPointerLock) {
        const result = this.domElement.requestPointerLock() as unknown as Promise<void> | undefined;
        if (result && typeof result.catch === 'function') {
          result.catch(() => {
            // Silently tolerate pointer lock rejection in embedded preview panes; fallback drag works
          });
        }
      }
    } catch {
      // Fallback drag-to-look remains active
    }
  }

  public exitPointerLock(): void {
    try {
      if (document.pointerLockElement && document.exitPointerLock) {
        document.exitPointerLock();
      }
    } catch {
      // ignore
    }
  }

  public clearMovementKeys(): void {
    this.keys.clear();
  }

  private bindEvents(): void {
    document.addEventListener('pointerlockchange', () => {
      this.isLocked = document.pointerLockElement === this.domElement;
      if (!this.isLocked) {
        this.keys.clear();
      }
      this.callbacks.onPointerLockChange(this.isLocked);
    });

    window.addEventListener('keydown', (e) => {
      if (!this.controlsEnabled) return;
      if (e.code === 'Space' && this.isGrounded) {
        this.body.velocity.y = this.jumpSpeed;
        this.isGrounded = false;
        this.groundContacts = 0;
        this.audio.playJump(false);
      }
      if (e.code === 'KeyE') {
        this.triggerCurrentInteraction();
      }
      this.keys.add(e.code);
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.isDraggingFallback = false;
    });

    document.addEventListener('mousemove', (e) => {
      if (!this.controlsEnabled) return;
      if (this.isLocked) {
        const sensitivity = 0.0021;
        this.yaw -= e.movementX * sensitivity;
        this.pitch = THREE.MathUtils.clamp(
          this.pitch - e.movementY * sensitivity,
          -Math.PI * 0.45,
          Math.PI * 0.46,
        );
      } else if (this.isDraggingFallback) {
        const dx = e.clientX - this.lastPointerX;
        const dy = e.clientY - this.lastPointerY;
        if (Math.abs(dx) + Math.abs(dy) > 2) this.dragMoved = true;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
        const sensitivity = 0.0042;
        this.yaw -= dx * sensitivity;
        this.pitch = THREE.MathUtils.clamp(
          this.pitch - dy * sensitivity,
          -Math.PI * 0.45,
          Math.PI * 0.46,
        );
      }
    });

    this.domElement.addEventListener('mousedown', (e) => {
      if (!this.controlsEnabled || e.button !== 0) return;

      if (this.isLocked) {
        this.triggerCurrentInteraction();
        return;
      }

      // Click on canvas while unlocked: attempt pointer lock AND enable fallback drag
      this.isDraggingFallback = true;
      this.dragMoved = false;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.requestPointerLock();
    });

    window.addEventListener('mouseup', () => {
      if (this.isDraggingFallback) {
        if (!this.dragMoved && this.controlsEnabled && !this.isLocked) {
          this.triggerCurrentInteraction();
        }
        this.isDraggingFallback = false;
      }
    });
  }

  private triggerCurrentInteraction(): void {
    if (!this.currentTarget) return;
    if (this.currentTarget.type === 'boss') {
      const dir = this.getLookDirection(new THREE.Vector3());
      dir.y = Math.max(0.08, dir.y * 0.35);
      this.callbacks.onShoveBoss(dir);
    } else if (this.currentTarget.type === 'loose-panel') {
      this.callbacks.onToggleLoosePanel();
    }
  }

  public update(
    dt: number,
    bossTargets: THREE.Object3D[],
    loosePanel: THREE.Object3D,
  ): void {
    // Check grounded state reliably (floor sits at y = 0, sphere center at ~0.46)
    const nearFloor = this.body.position.y <= 0.54 && Math.abs(this.body.velocity.y) < 0.25;
    if (nearFloor) {
      this.isGrounded = true;
    } else if (this.groundContacts === 0 && this.body.position.y > 0.58) {
      this.isGrounded = false;
    }
    this.groundContacts = 0;

    if (!this.wasGrounded && this.isGrounded) {
      this.audio.playJump(true);
    }
    this.wasGrounded = this.isGrounded;

    // Horizontal WASD movement aligned to camera yaw
    const moveDir = new THREE.Vector3();
    if (this.controlsEnabled) {
      const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveDir.add(forward);
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveDir.sub(forward);
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveDir.add(right);
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveDir.sub(right);
    }

    const isMoving = moveDir.lengthSq() > 0.001;
    if (isMoving) {
      moveDir.normalize().multiplyScalar(this.moveSpeed);
    }

    const blend = this.isGrounded ? Math.min(1, dt * 14) : Math.min(1, dt * 3.5);
    this.body.velocity.x += (moveDir.x - this.body.velocity.x) * blend;
    this.body.velocity.z += (moveDir.z - this.body.velocity.z) * blend;

    // Footstep sound & gentle headbob when grounded and walking
    const horizSpeed = Math.hypot(this.body.velocity.x, this.body.velocity.z);
    if (this.isGrounded && horizSpeed > 0.65 && this.controlsEnabled) {
      this.headBobPhase += dt * horizSpeed * 2.25;
      this.stepAudioAccum += dt * horizSpeed;
      if (this.stepAudioAccum >= 2.25) {
        this.stepAudioAccum = 0;
        this.audio.playFootstep();
      }
    } else {
      this.stepAudioAccum = 1.6;
    }

    this.syncCamera(this.isGrounded ? Math.min(1, horizSpeed / this.moveSpeed) : 0);

    // Center-screen interaction raycast
    this.raycaster.setFromCamera(new THREE.Vector2(0, 0), this.camera);
    this.raycaster.far = 4.2;

    const hits = this.raycaster.intersectObjects([...bossTargets, loosePanel], false);
    if (hits.length > 0) {
      const hitObj = hits[0].object;
      if (hitObj === loosePanel) {
        this.currentTarget = { type: 'loose-panel', label: '[左键 / E] 推开松动墙板' };
      } else if (hitObj.userData.isBoss) {
        this.currentTarget = { type: 'boss', label: '[左键 / E] 轻推老板测试物理' };
      } else {
        this.currentTarget = null;
      }
    } else {
      this.currentTarget = null;
    }
  }

  private syncCamera(bobWeight: number): void {
    const bobY = Math.sin(this.headBobPhase) * 0.032 * bobWeight;
    const bobX = Math.cos(this.headBobPhase * 0.5) * 0.016 * bobWeight;

    this.camera.position.set(
      this.body.position.x + Math.cos(this.yaw) * bobX,
      this.body.position.y + this.eyeOffset + bobY,
      this.body.position.z - Math.sin(this.yaw) * bobX,
    );

    const euler = new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ');
    this.camera.quaternion.setFromEuler(euler);
  }
}
