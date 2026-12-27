import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import type { PortalColor } from '../types';
import type { AmbientAudioEngine } from '../audio/AmbientAudioEngine';
import type { PhysicsCrate } from '../scene/TestChamberScene';

export interface InteractionTarget {
  type: 'boss' | 'loose-panel' | 'crate' | 'gun-pickup';
  label: string;
}

export interface ControllerCallbacks {
  onPointerLockChange: (locked: boolean) => void;
  onFirePortal: (color: PortalColor) => void;
  onPressInteractE: () => void;
  onPressThrowF: () => void;
  onShoveBossUnarmed: (direction: THREE.Vector3) => void;
}

/**
 * Stage 2 Physics-Backed First-Person Controller:
 * - WASD movement + Space jump + Pointer Lock mouse look (with iframe fallback drag)
 * - Left Click -> Blue Portal (or gentle shove if gun not yet picked up)
 * - Right Click -> Orange Portal (prevents browser context menu cleanly)
 * - E Key -> Gravity Traction Beam grab/drop, Gun pickup, or loose Easter-Egg panel open
 * - F Key -> Power-throw grabbed Boss/Crate
 */
export class FirstPersonController {
  public readonly body: CANNON.Body;
  public isLocked = false;
  public controlsEnabled = false;
  public gunEquipped = false;
  public isHoldingObject = false;

  private yaw = 0;
  private pitch = 0.22; // Start slightly looking upward toward 2nd-floor observation room!
  private keys = new Set<string>();
  private isGrounded = false;
  private wasGrounded = true;
  private groundContacts = 0;

  private headBobPhase = 0;
  private stepAudioAccum = 0;
  private raycaster = new THREE.Raycaster();
  private currentTarget: InteractionTarget | null = null;
  private currentMoveWeight = 0;

  private isDraggingFallback = false;
  private dragMoved = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  private readonly eyeOffset = 1.24;
  private readonly moveSpeed = 4.9;
  private readonly jumpSpeed = 5.6;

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
    this.body.position.set(0, 0.48, 4.45);
    physicsWorld.addBody(this.body);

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

  public getMoveWeight(): number {
    return this.currentMoveWeight;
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
            // Fallback drag remains active in sandboxed iframes
          });
        }
      }
    } catch {
      // ignore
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

    // Prevent browser context menu when right-clicking to shoot Orange Portal!
    this.domElement.addEventListener('contextmenu', (e) => {
      e.preventDefault();
    });

    window.addEventListener('keydown', (e) => {
      if (!this.controlsEnabled) return;
      if (e.code === 'Space' && this.isGrounded) {
        this.body.velocity.y = this.jumpSpeed;
        this.isGrounded = false;
        this.groundContacts = 0;
        this.audio.playJump(false);
      }
      if (e.code === 'KeyE' && !e.repeat) {
        this.callbacks.onPressInteractE();
      }
      if (e.code === 'KeyF' && !e.repeat) {
        this.callbacks.onPressThrowF();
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
          -Math.PI * 0.46,
          Math.PI * 0.47,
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
          -Math.PI * 0.46,
          Math.PI * 0.47,
        );
      }
    });

    this.domElement.addEventListener('mousedown', (e) => {
      if (!this.controlsEnabled) return;

      // Right Click -> Orange Portal
      if (e.button === 2) {
        e.preventDefault();
        if (this.gunEquipped) {
          this.callbacks.onFirePortal('orange');
        }
        return;
      }

      if (e.button !== 0) return;

      if (this.isLocked) {
        if (this.gunEquipped) {
          this.callbacks.onFirePortal('blue');
        } else if (this.currentTarget?.type === 'boss') {
          const dir = this.getLookDirection(new THREE.Vector3());
          dir.y = Math.max(0.08, dir.y * 0.35);
          this.callbacks.onShoveBossUnarmed(dir);
        } else if (this.currentTarget?.type === 'loose-panel' || this.currentTarget?.type === 'gun-pickup') {
          this.callbacks.onPressInteractE();
        }
        return;
      }

      // Unlocked click: attempt pointer lock + enable fallback drag
      this.isDraggingFallback = true;
      this.dragMoved = false;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.requestPointerLock();
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0 && this.isDraggingFallback) {
        if (!this.dragMoved && this.controlsEnabled && !this.isLocked) {
          if (this.gunEquipped) {
            this.callbacks.onFirePortal('blue');
          } else if (this.currentTarget?.type === 'gun-pickup' || this.currentTarget?.type === 'loose-panel') {
            this.callbacks.onPressInteractE();
          }
        }
        this.isDraggingFallback = false;
      }
    });
  }

  public update(
    dt: number,
    bossTargets: THREE.Object3D[],
    crates: PhysicsCrate[],
    loosePanel: THREE.Object3D,
    gunPickupAnchor: THREE.Vector3,
    showGunPickupHint: boolean,
  ): void {
    const nearFloor = this.body.position.y <= 0.56 && Math.abs(this.body.velocity.y) < 0.25;
    if (nearFloor) {
      this.isGrounded = true;
    } else if (this.groundContacts === 0 && this.body.position.y > 0.6) {
      this.isGrounded = false;
    }
    this.groundContacts = 0;

    if (!this.wasGrounded && this.isGrounded) {
      this.audio.playJump(true);
    }
    this.wasGrounded = this.isGrounded;

    const moveDir = new THREE.Vector3();
    if (this.controlsEnabled) {
      const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveDir.add(forward);
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveDir.sub(forward);
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveDir.add(right);
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveDir.sub(right);
    }

    if (moveDir.lengthSq() > 0.001) {
      moveDir.normalize().multiplyScalar(this.moveSpeed);
    }

    // Preserve airborne Launch Pad / wall-portal flight momentum when player isn't counter-steering!
    const isAirCoasting = !this.isGrounded && moveDir.lengthSq() < 0.001;
    const blend = this.isGrounded
      ? Math.min(1, dt * 14)
      : isAirCoasting
        ? Math.min(1, dt * 0.25)
        : Math.min(1, dt * 3.0);
    this.body.velocity.x += (moveDir.x - this.body.velocity.x) * blend;
    this.body.velocity.z += (moveDir.z - this.body.velocity.z) * blend;

    const horizSpeed = Math.hypot(this.body.velocity.x, this.body.velocity.z);
    this.currentMoveWeight = this.isGrounded ? Math.min(1, horizSpeed / this.moveSpeed) : 0;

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

    this.syncCamera(this.currentMoveWeight);

    // If holding something with E-key Gravity Beam, show clear throw/drop hint
    if (this.isHoldingObject) {
      this.currentTarget = { type: 'boss', label: '[E] 放下/甩出 · [F] 蓄力重砸 · [左/右键] 打传送门' };
      return;
    }

    // Check proximity to glowing Portal Gun pickup on desk during intro
    if (showGunPickupHint && this.getPosition().distanceTo(gunPickupAnchor) < 3.4) {
      this.currentTarget = { type: 'gun-pickup', label: '[E / 走近] 拾取【业务闭环传送枪】' };
      return;
    }

    // Center-screen interaction raycast
    this.raycaster.setFromCamera(new THREE.Vector2(0, 0), this.camera);
    this.raycaster.far = 7.8;

    const crateMeshes = this.gunEquipped
      ? crates.filter((c) => !c.isIncinerating).map((c) => c.mesh)
      : [];
    const hits = this.raycaster.intersectObjects([...bossTargets, ...crateMeshes, loosePanel], false);
    if (hits.length > 0) {
      const hitObj = hits[0].object;
      const dist = hits[0].distance;
      if (hitObj === loosePanel && dist < 4.0) {
        this.currentTarget = { type: 'loose-panel', label: '[E] 推开松动墙板' };
      } else if (hitObj.userData.isBoss) {
        this.currentTarget = {
          type: 'boss',
          label: this.gunEquipped ? '[E] 引力光束抓举老板 · [左/右键] 传送门' : '[左键] 轻推测试假人',
        };
      } else if (hitObj.userData.grabbableCrateId && this.gunEquipped) {
        this.currentTarget = { type: 'crate', label: '[E] 引力光束抓举【紧急需求箱】' };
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
