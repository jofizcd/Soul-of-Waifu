export interface CompanionPhysicsState {
  dispX: number;
  dispY: number;
  rotZ: number;
  rotY: number;
  rotX: number;
  swayAngleX: number;
  swayAngleY: number;
  swayAngleZ: number;
  swayBodyX: number;
  swayBodyY: number;
  swayBodyZ: number;
}
const DEFAULT_STATE: CompanionPhysicsState = {
  dispX: 0,
  dispY: 0,
  rotZ: 0,
  rotY: 0,
  rotX: 0,
  swayAngleX: 0,
  swayAngleY: 0,
  swayAngleZ: 0,
  swayBodyX: 0,
  swayBodyY: 0,
  swayBodyZ: 0,
};
export class CompanionPhysicsEngine {
  private winVx = 0;
  private winVy = 0;
  private prevWinVx = 0;
  private prevWinVy = 0;
  private winAx = 0;
  private winAy = 0;
  private dispX = 0;
  private velDispX = 0;
  private dispY = 0;
  private velDispY = 0;
  private rotZ = 0;
  private velRotZ = 0;
  private rotY = 0;
  private velRotY = 0;
  private rotX = 0;
  private velRotX = 0;
  private readonly omega = 12.0;
  private readonly zeta = 0.76;
  private readonly omegaRot = 13.0;
  private readonly zetaRot = 0.78;
  private readonly kDispV = 0.012;
  private readonly kDispA = 0.0006;
  private readonly kRotV = 0.00010;
  private readonly kRotA = 0.000008;
  private readonly maxDispX = 18;
  private readonly maxDispY = 14;
  private readonly maxRotZ = 0.08;
  private readonly maxRotY = 0.10;
  private readonly maxRotX = 0.06;
  private lastSampleTime = performance.now();
  private active = false;
  feedMovement(dx: number, dy: number, dtMs: number): void {
    const dt = Math.max(0.002, Math.min(0.1, dtMs / 1000));
    const instantVx = Math.max(-4000, Math.min(4000, dx / dt));
    const instantVy = Math.max(-4000, Math.min(4000, dy / dt));
    const alpha = Math.min(1, Math.max(0.08, 1 - Math.exp(-dtMs / 35)));
    this.winVx += (instantVx - this.winVx) * alpha;
    this.winVy += (instantVy - this.winVy) * alpha;
    const instantAx = (this.winVx - this.prevWinVx) / Math.max(0.016, dt);
    const instantAy = (this.winVy - this.prevWinVy) / Math.max(0.016, dt);
    const alphaA = Math.min(1, Math.max(0.05, 1 - Math.exp(-dtMs / 50)));
    this.winAx += (Math.max(-8000, Math.min(8000, instantAx)) - this.winAx) * alphaA;
    this.winAy += (Math.max(-8000, Math.min(8000, instantAy)) - this.winAy) * alphaA;
    this.prevWinVx = this.winVx;
    this.prevWinVy = this.winVy;
    this.active = true;
  }
  feedGlide(vx: number, vy: number): void {
    const alpha = 0.7;
    this.winVx = this.winVx * (1 - alpha) + vx * alpha;
    this.winVy = this.winVy * (1 - alpha) + vy * alpha;
    this.winAx = 0;
    this.winAy = 0;
    this.prevWinVx = this.winVx;
    this.prevWinVy = this.winVy;
    this.active = true;
  }
  halt(): void {
    this.winVx = 0;
    this.winVy = 0;
    this.winAx = 0;
    this.winAy = 0;
    this.prevWinVx = 0;
    this.prevWinVy = 0;
  }
  update(dtRaw?: number): CompanionPhysicsState {
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, dtRaw ?? (now - this.lastSampleTime) / 1000));
    this.lastSampleTime = now;
    if (!this.active && Math.abs(this.dispX) < 0.05 && Math.abs(this.dispY) < 0.05 && Math.abs(this.rotZ) < 0.001) {
      this.dispX = 0;
      this.velDispX = 0;
      this.dispY = 0;
      this.velDispY = 0;
      this.rotZ = 0;
      this.velRotZ = 0;
      this.rotY = 0;
      this.velRotY = 0;
      this.rotX = 0;
      this.velRotX = 0;
      return DEFAULT_STATE;
    }
    const targetDispX = Math.max(-this.maxDispX, Math.min(this.maxDispX, -(this.winVx * this.kDispV + this.winAx * this.kDispA)));
    const targetDispY = Math.max(-this.maxDispY, Math.min(this.maxDispY, -(this.winVy * this.kDispV + this.winAy * this.kDispA)));
    const targetRotZ = Math.max(-this.maxRotZ, Math.min(this.maxRotZ, -(this.winVx * this.kRotV + this.winAx * this.kRotA)));
    const targetRotY = Math.max(-this.maxRotY, Math.min(this.maxRotY, (this.winVx * this.kRotV * 1.2)));
    const targetRotX = Math.max(-this.maxRotX, Math.min(this.maxRotX, (this.winVy * this.kRotV * 0.8)));
    const accX = -Math.pow(this.omega, 2) * (this.dispX - targetDispX) - 2 * this.zeta * this.omega * this.velDispX;
    this.velDispX += accX * dt;
    this.dispX += this.velDispX * dt;
    const accY = -Math.pow(this.omega, 2) * (this.dispY - targetDispY) - 2 * this.zeta * this.omega * this.velDispY;
    this.velDispY += accY * dt;
    this.dispY += this.velDispY * dt;
    const accRotZ = -Math.pow(this.omegaRot, 2) * (this.rotZ - targetRotZ) - 2 * this.zetaRot * this.omegaRot * this.velRotZ;
    this.velRotZ += accRotZ * dt;
    this.rotZ += this.velRotZ * dt;
    const accRotY = -Math.pow(this.omegaRot, 2) * (this.rotY - targetRotY) - 2 * this.zetaRot * this.omegaRot * this.velRotY;
    this.velRotY += accRotY * dt;
    this.rotY += this.velRotY * dt;
    const accRotX = -Math.pow(this.omegaRot, 2) * (this.rotX - targetRotX) - 2 * this.zetaRot * this.omegaRot * this.velRotX;
    this.velRotX += accRotX * dt;
    this.rotX += this.velRotX * dt;
    this.winVx *= Math.exp(-dt * 4.5);
    this.winVy *= Math.exp(-dt * 4.5);
    this.winAx *= Math.exp(-dt * 6.0);
    this.winAy *= Math.exp(-dt * 6.0);
    if (Math.abs(this.winVx) < 1 && Math.abs(this.winVy) < 1 && Math.abs(this.dispX) < 0.05 && Math.abs(this.rotZ) < 0.001) {
      this.active = false;
      this.dispX = 0;
      this.velDispX = 0;
      this.dispY = 0;
      this.velDispY = 0;
      this.rotZ = 0;
      this.velRotZ = 0;
      this.rotY = 0;
      this.velRotY = 0;
      this.rotX = 0;
      this.velRotX = 0;
    }
    const degZ = (this.rotZ * 180) / Math.PI;
    const swayAngleX = Math.max(-10, Math.min(10, -degZ * 0.9 - this.dispX * 0.15));
    const swayAngleY = 0;
    const swayAngleZ = Math.max(-6, Math.min(6, -degZ * 0.6));
    const swayBodyX = Math.max(-5, Math.min(5, -degZ * 0.5 - this.dispX * 0.08));
    const swayBodyY = 0;
    const swayBodyZ = Math.max(-3, Math.min(3, -degZ * 0.3));
    return {
      dispX: this.dispX,
      dispY: this.dispY,
      rotZ: this.rotZ,
      rotY: this.rotY,
      rotX: this.rotX,
      swayAngleX,
      swayAngleY,
      swayAngleZ,
      swayBodyX,
      swayBodyY,
      swayBodyZ,
    };
  }
  getState(): CompanionPhysicsState {
    if (!this.active && Math.abs(this.dispX) < 0.05 && Math.abs(this.dispY) < 0.05) {
      return DEFAULT_STATE;
    }
    const degZ = (this.rotZ * 180) / Math.PI;
    return {
      dispX: this.dispX,
      dispY: this.dispY,
      rotZ: this.rotZ,
      rotY: this.rotY,
      rotX: this.rotX,
      swayAngleX: Math.max(-10, Math.min(10, -degZ * 0.9 - this.dispX * 0.15)),
      swayAngleY: 0,
      swayAngleZ: Math.max(-6, Math.min(6, -degZ * 0.6)),
      swayBodyX: Math.max(-5, Math.min(5, -degZ * 0.5 - this.dispX * 0.08)),
      swayBodyY: 0,
      swayBodyZ: Math.max(-3, Math.min(3, -degZ * 0.3)),
    };
  }
  reset(): void {
    this.halt();
    this.dispX = 0;
    this.velDispX = 0;
    this.dispY = 0;
    this.velDispY = 0;
    this.rotZ = 0;
    this.velRotZ = 0;
    this.rotY = 0;
    this.velRotY = 0;
    this.rotX = 0;
    this.velRotX = 0;
    this.active = false;
  }
}
export const companionPhysics = new CompanionPhysicsEngine();
