// Simulación física autoritativa de UN hoyo. La corre solo el host (y los tests / el solver).
// Es TypeScript puro + Rapier: no sabe nada de React, red ni reglas de puntaje.

import type { Collider, RigidBody, World } from '@dimforge/rapier3d-compat';
import { PHYS, SURFACE_DAMP, SURFACE_MU, GRID } from '../constants';
import { buildGeometry, railPrism, type HoleGeometry } from '../levels/geometry';
import {
  DIR_VEC, groundY, sliderPos, spinnerAngle, surfaceAt, SPINNER_DIMS,
  type HoleLayout,
} from '../levels/layout';
import type { Rapier } from './rapier';

export type BallStatus = 'rest' | 'moving' | 'oob' | 'holed';

export type SimEvent =
  | { type: 'shot'; id: string; power: number }
  | { type: 'holed'; id: string }
  | { type: 'oob'; id: string; water: boolean }
  | { type: 'respawn'; id: string }
  | { type: 'bounce'; id: string; strength: number }
  | { type: 'bumper'; id: string }
  | { type: 'boost'; id: string }
  | { type: 'jump'; id: string }
  | { type: 'portal'; id: string }
  | { type: 'rest'; id: string };

interface Ball {
  id: string;
  body: RigidBody;
  collider: Collider;
  status: BallStatus;
  ghost: boolean;
  restTimer: number;
  moveTime: number;
  oobTimer: number;
  safe: { x: number; y: number; z: number };
  tp: number;
  portalCd: number;
  jumpCd: number;
  bumpCd: number;
  bounceCd: number;
  lastBoost: number;
  lvx: number; lvy: number; lvz: number;
  holedAt: number;
}

export interface BallSnapshot {
  id: string;
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  status: BallStatus;
  tp: number;
}

const G_WORLD = 0x0001;
const G_BALL = 0x0002;
const G_GHOST = 0x0004;
const groups = (member: number, filter: number) => ((member << 16) | filter) >>> 0;

export interface SimOptions {
  ballCollisions: boolean;
}

export class Simulation {
  readonly R: Rapier;
  readonly layout: HoleLayout;
  readonly geo: HoleGeometry;
  readonly world: World;
  readonly opts: SimOptions;
  time = 0;
  private balls = new Map<string, Ball>();
  private spinners: { body: RigidBody; def: HoleLayout['spinners'][number] }[] = [];
  private sliders: { body: RigidBody; def: HoleLayout['sliders'][number] }[] = [];
  private disposed = false;

  constructor(R: Rapier, layout: HoleLayout, opts: SimOptions, geo?: HoleGeometry) {
    this.R = R;
    this.layout = layout;
    this.geo = geo ?? buildGeometry(layout);
    this.opts = opts;
    this.world = new R.World({ x: 0, y: -PHYS.gravity, z: 0 });
    this.world.timestep = PHYS.dt;
    this.buildStatic();
    this.buildKinematic();
  }

  // ---------------------------------------------------------------- construcción
  private worldCollider(desc: ReturnType<Rapier['ColliderDesc']['ball']>, restitution: number, body?: RigidBody) {
    const R = this.R;
    desc
      .setFriction(0)
      .setRestitution(restitution)
      .setFrictionCombineRule(R.CoefficientCombineRule.Min)
      .setRestitutionCombineRule(R.CoefficientCombineRule.Min)
      .setCollisionGroups(groups(G_WORLD, G_BALL | G_GHOST));
    return this.world.createCollider(desc, body);
  }

  private buildStatic() {
    const R = this.R;
    // El piso NO es un collider: se resuelve analíticamente en groundConstraint() (rodado liso,
    // sin los "saltos" de los bordes internos de un trimesh). Rapier solo ve paredes y obstáculos.
    const { cliffs } = this.geo;
    if (cliffs.indices.length) {
      const desc = R.ColliderDesc.trimesh(
        new Float32Array(cliffs.positions),
        new Uint32Array(cliffs.indices),
        R.TriMeshFlags.FIX_INTERNAL_EDGES,
      );
      this.worldCollider(desc, PHYS.wallRestitution);
    }
    for (const rail of this.geo.rails) {
      const desc = R.ColliderDesc.convexHull(new Float32Array(railPrism(rail)));
      if (desc) this.worldCollider(desc, PHYS.wallRestitution);
    }
    for (const b of this.layout.bumpers) {
      const desc = R.ColliderDesc.cylinder(0.35, b.r).setTranslation(b.x, b.y + 0.3, b.z);
      this.worldCollider(desc, 0.9);
    }
    for (const p of this.layout.posts) {
      const desc = R.ColliderDesc.cylinder(0.45, p.r).setTranslation(p.x, p.y + 0.4, p.z);
      this.worldCollider(desc, PHYS.wallRestitution);
    }
  }

  private buildKinematic() {
    const R = this.R;
    const { thickness, height, lift, hubRadius } = SPINNER_DIMS;
    for (const s of this.layout.spinners) {
      const body = this.world.createRigidBody(
        R.RigidBodyDesc.kinematicPositionBased().setTranslation(s.x, s.y + lift + height / 2, s.z),
      );
      for (let i = 0; i < s.arms; i++) {
        const a = (i * Math.PI) / s.arms;
        const desc = R.ColliderDesc.cuboid(s.length / 2, height / 2, thickness / 2).setRotation({
          x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2),
        });
        this.worldCollider(desc, 0.7, body);
      }
      this.worldCollider(R.ColliderDesc.cylinder(height / 2 + 0.05, hubRadius), 0.7, body);
      this.spinners.push({ body, def: s });
    }
    for (const s of this.layout.sliders) {
      const p = sliderPos(s, 0);
      const body = this.world.createRigidBody(
        R.RigidBodyDesc.kinematicPositionBased().setTranslation(p.x, s.y + s.size[1] / 2 + 0.02, p.z),
      );
      this.worldCollider(R.ColliderDesc.cuboid(s.size[0] / 2, s.size[1] / 2, s.size[2] / 2), 0.6, body);
      this.sliders.push({ body, def: s });
    }
    this.poseKinematics(0, true);
  }

  private poseKinematics(t: number, immediate = false) {
    for (const { body, def } of this.spinners) {
      const a = spinnerAngle(def, t);
      const q = { x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) };
      if (immediate) body.setRotation(q, false);
      else body.setNextKinematicRotation(q);
    }
    for (const { body, def } of this.sliders) {
      const p = sliderPos(def, t);
      const v = { x: p.x, y: def.y + def.size[1] / 2 + 0.02, z: p.z };
      if (immediate) body.setTranslation(v, false);
      else body.setNextKinematicTranslation(v);
    }
  }

  // ---------------------------------------------------------------- pelotas
  addBall(id: string): void {
    if (this.balls.has(id)) return;
    const R = this.R;
    const s = this.layout.start;
    const y = s.y + PHYS.ballRadius + 0.01;
    const body = this.world.createRigidBody(
      R.RigidBodyDesc.dynamic()
        .setTranslation(s.x, y, s.z)
        .lockRotations()
        .setLinearDamping(PHYS.airDamping)
        .setCcdEnabled(true)
        .setCanSleep(false),
    );
    const collider = this.world.createCollider(
      R.ColliderDesc.ball(PHYS.ballRadius)
        .setDensity(1.2)
        .setFriction(0)
        .setRestitution(PHYS.ballRestitution)
        .setFrictionCombineRule(R.CoefficientCombineRule.Min)
        .setRestitutionCombineRule(R.CoefficientCombineRule.Min)
        .setCollisionGroups(groups(G_GHOST, G_WORLD)),
      body,
    );
    this.balls.set(id, {
      id, body, collider,
      status: 'rest', ghost: true,
      restTimer: 0, moveTime: 0, oobTimer: 0,
      safe: { x: s.x, y, z: s.z },
      tp: 0, portalCd: 0, jumpCd: 0, bumpCd: 0, bounceCd: 0, lastBoost: -1,
      lvx: 0, lvy: 0, lvz: 0, holedAt: 0,
    });
  }

  removeBall(id: string): void {
    const b = this.balls.get(id);
    if (!b) return;
    this.world.removeRigidBody(b.body);
    this.balls.delete(id);
  }

  hasBall(id: string): boolean {
    return this.balls.has(id);
  }

  ballIds(): string[] {
    return [...this.balls.keys()];
  }

  status(id: string): BallStatus | undefined {
    return this.balls.get(id)?.status;
  }

  /** Coloca una pelota en reposo en una posición (solver / tests). */
  /** Mueve la pelota a mano (bot, tests, ?debug). Con `setSafe` falso no cambia el lugar de reaparición. */
  placeBall(id: string, x: number, y: number, z: number, setSafe = true): void {
    const b = this.balls.get(id);
    if (!b) return;
    b.body.setEnabled(true);
    b.body.setTranslation({ x, y, z }, true);
    b.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    b.status = 'rest';
    if (setSafe) b.safe = { x, y, z };
    b.restTimer = 0;
    b.tp++;
  }

  private setGhost(b: Ball, ghost: boolean) {
    if (b.ghost === ghost) return;
    b.ghost = ghost;
    b.collider.setCollisionGroups(ghost ? groups(G_GHOST, G_WORLD) : groups(G_BALL, G_WORLD | G_BALL));
  }

  /** Aplica un tiro. Devuelve false si la pelota no estaba en reposo. */
  shoot(id: string, dx: number, dz: number, power: number, events?: SimEvent[]): boolean {
    const b = this.balls.get(id);
    if (!b || b.status !== 'rest') return false;
    const len = Math.hypot(dx, dz);
    if (!(len > 1e-6) || !Number.isFinite(power)) return false;
    const p = Math.min(1, Math.max(0, power));
    const speed = PHYS.maxShotSpeed * Math.pow(p, PHYS.powerCurve);
    const t = b.body.translation();
    b.safe = { x: t.x, y: t.y, z: t.z };
    b.body.setLinvel({ x: (dx / len) * speed, y: 0, z: (dz / len) * speed }, true);
    b.status = 'moving';
    b.restTimer = 0;
    b.moveTime = 0;
    events?.push({ type: 'shot', id, power: p });
    return true;
  }

  /** Vuelve la pelota a su última posición segura (tecla R). */
  resetBall(id: string, events?: SimEvent[]): boolean {
    const b = this.balls.get(id);
    if (!b || b.status === 'holed' || b.status === 'oob') return false;
    this.respawn(b);
    events?.push({ type: 'respawn', id });
    return true;
  }

  private respawn(b: Ball) {
    b.body.setEnabled(true);
    b.body.setTranslation(b.safe, true);
    b.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    b.status = 'rest';
    b.restTimer = 0;
    b.moveTime = 0;
    b.tp++;
    b.lvx = b.lvy = b.lvz = 0;
    this.setGhost(b, true);
  }

  // ---------------------------------------------------------------- paso
  step(): SimEvent[] {
    const events: SimEvent[] = [];
    if (this.disposed) return events;
    const dt = PHYS.dt;
    this.poseKinematics(this.time + dt);
    this.world.step();
    this.time += dt;
    for (const b of this.balls.values()) {
      this.groundConstraint(b);
      this.postStep(b, dt, events);
    }
    if (this.opts.ballCollisions) this.updateGhosts();
    return events;
  }

  /** Mantiene la pelota sobre el piso analítico y quita la velocidad que entra en la superficie. */
  private groundConstraint(b: Ball) {
    if (b.status === 'holed') return;
    const L = this.layout;
    const r = PHYS.ballRadius;
    const p = b.body.translation();
    const gy = groundY(L, p.x, p.z);
    if (gy === null) return;
    const pen = gy + r - p.y;
    if (pen <= 0 || pen > 0.45) return;
    const e = 0.04;
    const gx = ((groundY(L, p.x + e, p.z) ?? gy) - (groundY(L, p.x - e, p.z) ?? gy)) / (2 * e);
    const gz = ((groundY(L, p.x, p.z + e) ?? gy) - (groundY(L, p.x, p.z - e) ?? gy)) / (2 * e);
    const inv = 1 / Math.sqrt(gx * gx + 1 + gz * gz);
    const nx = -gx * inv, ny = inv, nz = -gz * inv;
    const v = b.body.linvel();
    const vn = v.x * nx + v.y * ny + v.z * nz;
    let vx = v.x, vy = v.y, vz = v.z;
    if (vn < 0) {
      const bounce = vn < -2.6 ? 0.28 : 0;
      vx -= nx * vn * (1 + bounce);
      vy -= ny * vn * (1 + bounce);
      vz -= nz * vn * (1 + bounce);
    }
    b.body.setTranslation({ x: p.x, y: gy + r, z: p.z }, true);
    b.body.setLinvel({ x: vx, y: vy, z: vz }, true);
  }

  private updateGhosts() {
    const list = [...this.balls.values()];
    for (const b of list) {
      if (!b.ghost || b.status === 'holed' || b.status === 'oob') continue;
      const p = b.body.translation();
      const clear = list.every((o) => {
        if (o === b || o.status === 'holed' || o.status === 'oob') return true;
        const q = o.body.translation();
        return Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) > PHYS.ballRadius * 2 + 0.2;
      });
      if (clear) this.setGhost(b, false);
    }
  }

  private postStep(b: Ball, dt: number, events: SimEvent[]) {
    if (b.status === 'holed') return;
    const L = this.layout;
    const r = PHYS.ballRadius;
    b.portalCd = Math.max(0, b.portalCd - dt);
    b.jumpCd = Math.max(0, b.jumpCd - dt);
    b.bumpCd = Math.max(0, b.bumpCd - dt);
    b.bounceCd = Math.max(0, b.bounceCd - dt);

    if (b.status === 'oob') {
      b.oobTimer -= dt;
      if (b.oobTimer <= 0) {
        this.respawn(b);
        events.push({ type: 'respawn', id: b.id });
      }
      return;
    }

    const p = b.body.translation();
    const v = b.body.linvel();
    let vx = v.x, vy = v.y, vz = v.z;
    const cell = surfaceAt(L, p.x, p.z);

    // --- fuera de límites ---
    const fellOff = p.y < L.minY - 1.5 || p.x < -6 || p.z < -6 || p.x > L.w + 6 || p.z > L.d + 6;
    const inWater = !!cell && cell.surface === 'water' && p.y < cell.corners[0] + GRID.waterDepth + GRID.waterSurface + r * 0.4;
    if (fellOff || inWater) {
      b.status = 'oob';
      b.oobTimer = PHYS.oobDelay;
      this.setGhost(b, true);
      if (inWater) b.body.setLinvel({ x: vx * 0.2, y: -0.6, z: vz * 0.2 }, true);
      events.push({ type: 'oob', id: b.id, water: inWater });
      return;
    }

    const gy = groundY(L, p.x, p.z);
    const grounded = gy !== null && p.y - r - gy < 0.07 && p.y - r - gy > -0.25;
    const speedH = Math.hypot(vx, vz);

    // --- hoyo ---
    const cdx = L.cup.x - p.x;
    const cdz = L.cup.z - p.z;
    const cdist = Math.hypot(cdx, cdz);
    if (cdist < PHYS.cupRadius && p.y - r - L.cup.y < 0.14 && Math.hypot(vx, vy, vz) < PHYS.cupMaxSpeed) {
      b.status = 'holed';
      b.holedAt = this.time;
      b.body.setLinvel({ x: 0, y: 0, z: 0 }, false);
      b.body.setTranslation({ x: L.cup.x, y: L.cup.y - 0.5, z: L.cup.z }, false);
      b.body.setEnabled(false);
      events.push({ type: 'holed', id: b.id });
      return;
    }
    if (grounded && cdist < PHYS.cupMagnetRadius && cdist > 1e-4 && speedH < 3) {
      vx += (cdx / cdist) * PHYS.cupMagnetAccel * dt;
      vz += (cdz / cdist) * PHYS.cupMagnetAccel * dt;
    }

    // --- superficies especiales ---
    if (cell && grounded) {
      if (cell.surface === 'boost' && cell.boostDir) {
        const [dx, dz] = DIR_VEC[cell.boostDir];
        const along = vx * dx + vz * dz;
        if (along < PHYS.boostSpeed) {
          const add = Math.min(PHYS.boostAccel * dt, PHYS.boostSpeed - along);
          vx += dx * add;
          vz += dz * add;
        }
        const along2 = vx * dx + vz * dz;
        const px = vx - dx * along2;
        const pz = vz - dz * along2;
        const k = Math.min(1, 7 * dt);
        vx -= px * k;
        vz -= pz * k;
        const cid = cell.z * L.w + cell.x;
        if (b.lastBoost !== cid) events.push({ type: 'boost', id: b.id });
        b.lastBoost = cid;
      } else {
        b.lastBoost = -1;
      }
      if (cell.surface === 'jump' && b.jumpCd <= 0 && speedH > 1) {
        vy = PHYS.jumpSpeed;
        b.jumpCd = 0.6;
        events.push({ type: 'jump', id: b.id });
      }
      if (cell.force !== undefined) {
        const f = L.forces[cell.force];
        const [dx, dz] = DIR_VEC[f.dir];
        vx += dx * f.strength * dt;
        vz += dz * f.strength * dt;
      }
    }

    // --- portales ---
    if (b.portalCd <= 0) {
      for (const pt of L.portals) {
        if (Math.hypot(p.x - pt.from.x, p.z - pt.from.z) < 0.45 && Math.abs(p.y - r - pt.from.y) < 0.5) {
          let nvx = vx, nvz = vz;
          if (pt.exit) {
            const [ex, ez] = DIR_VEC[pt.exit];
            const s = Math.max(3, Math.hypot(vx, vz));
            nvx = ex * s;
            nvz = ez * s;
          }
          const len = Math.hypot(nvx, nvz) || 1;
          b.body.setTranslation({ x: pt.to.x + (nvx / len) * 0.2, y: pt.to.y + r + 0.03, z: pt.to.z + (nvz / len) * 0.2 }, true);
          vx = nvx;
          vz = nvz;
          vy = 0;
          b.tp++;
          b.portalCd = 0.7;
          events.push({ type: 'portal', id: b.id });
          break;
        }
      }
    }

    // --- bumpers ---
    for (const bm of L.bumpers) {
      const dx = p.x - bm.x;
      const dz = p.z - bm.z;
      const dist = Math.hypot(dx, dz);
      if (dist < bm.r + r + 0.05 && dist > 1e-4 && Math.abs(p.y - r - bm.y) < 0.6) {
        const nx = dx / dist;
        const nz = dz / dist;
        const vn = vx * nx + vz * nz;
        if (vn < PHYS.bumperSpeed) {
          vx += nx * (PHYS.bumperSpeed - vn);
          vz += nz * (PHYS.bumperSpeed - vn);
          if (b.bumpCd <= 0) {
            events.push({ type: 'bumper', id: b.id });
            b.bumpCd = 0.12;
          }
        }
      }
    }

    // --- rodadura: fricción + amortiguación ---
    let speed = Math.hypot(vx, vy, vz);
    if (grounded && cell) {
      const mu = SURFACE_MU[cell.surface] ?? 0.1;
      const damp = PHYS.rollDamping + (SURFACE_DAMP[cell.surface] ?? 0);
      const decel = mu * PHYS.gravity + Math.max(0, damp) * speed;
      if (speed > 1e-6) {
        const ns = Math.max(0, speed - decel * dt);
        const k = ns / speed;
        vx *= k;
        vz *= k;
        if (vy > 0) vy *= k; // no frenar la caída
        speed = ns;
      }
      // pendiente local para decidir si puede quedarse quieta
      const e = 0.05;
      const gx = ((groundY(L, p.x + e, p.z) ?? gy!) - (groundY(L, p.x - e, p.z) ?? gy!)) / (2 * e);
      const gz = ((groundY(L, p.x, p.z + e) ?? gy!) - (groundY(L, p.x, p.z - e) ?? gy!)) / (2 * e);
      const slope = Math.hypot(gx, gz);
      const slopeAccel = (PHYS.gravity * slope) / Math.sqrt(1 + slope * slope);
      const canStick = slopeAccel < mu * PHYS.gravity * 1.05 && cell.force === undefined && cell.surface !== 'boost';
      if (speed < PHYS.stopSpeed && canStick) {
        vx = vy = vz = 0;
        b.restTimer += dt;
      } else {
        b.restTimer = 0;
      }
    } else {
      b.restTimer = 0;
    }

    // --- rebotes (para sonido) ---
    const dvh = Math.hypot(vx - b.lvx, vz - b.lvz);
    if (dvh > 2.2 && b.bounceCd <= 0 && b.status === 'moving') {
      events.push({ type: 'bounce', id: b.id, strength: Math.min(1, dvh / 12) });
      b.bounceCd = 0.08;
    } else if (b.lvy < -3.5 && grounded && b.bounceCd <= 0) {
      events.push({ type: 'bounce', id: b.id, strength: Math.min(1, -b.lvy / 12) });
      b.bounceCd = 0.08;
    }

    b.body.setLinvel({ x: vx, y: vy, z: vz }, true);
    b.lvx = vx; b.lvy = vy; b.lvz = vz;

    // --- estado reposo / movimiento ---
    if (b.status === 'moving') {
      b.moveTime += dt;
      if (b.restTimer >= PHYS.restTime || b.moveTime > PHYS.maxShotDuration) {
        b.status = 'rest';
        b.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
        const t = b.body.translation();
        b.safe = { x: t.x, y: t.y, z: t.z };
        events.push({ type: 'rest', id: b.id });
      }
    } else if (b.status === 'rest' && speed > PHYS.stopSpeed * 2) {
      // la empujó otra pelota o un obstáculo
      b.status = 'moving';
      b.moveTime = 0;
      b.restTimer = 0;
    }
  }

  // ---------------------------------------------------------------- lectura
  snapshot(id: string): BallSnapshot | null {
    const b = this.balls.get(id);
    if (!b) return null;
    const p = b.body.translation();
    const v = b.body.linvel();
    return { id, x: p.x, y: p.y, z: p.z, vx: v.x, vy: v.y, vz: v.z, status: b.status, tp: b.tp };
  }

  snapshots(): BallSnapshot[] {
    return [...this.balls.keys()].map((id) => this.snapshot(id)!);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.world.free();
  }
}
