// Lógica autoritativa de la sala: jugadores, configuración, fases, timer, puntaje y física.
// No usa timers propios: quien lo crea llama a tick(now) periódicamente (Session en el navegador,
// los tests con un reloj falso). Envía todo por `emit` (red + cliente local del host).

import { NET, PHYS, RULES } from '../constants';
import { isBallStyle, DEFAULT_BALL } from '../balls';
import { COURSES, getCourse } from '../levels/courses';

/** El tutorial no tiene reloj: un día alcanza. */
const TUTORIAL_TIME = 24 * 3600 * 1000;
import { parseHole } from '../levels/layout';
import { Simulation, type SimEvent } from '../sim/Simulation';
import type { Rapier } from '../sim/rapier';
import {
  STATUS_CODE,
  type Channel, type GameEvent, type HelloMsg, type Phase, type PlayerHole, type PlayerPublic,
  type ProfileMsg, type RoomSettings, type RoomState, type Snap, type SwingMsg,
} from './protocol';
import { holeTimeScale, maxStrokesFor, missedScore, timeoutScore } from './scoring';

export type Emit = (channel: Channel, data: unknown, to?: string) => void;

interface PlayerPriv extends PlayerPublic {
  lastSwing: number;
  lastChat: number;
}

export interface HostOptions {
  R: Rapier;
  selfId: string;
  code: string;
  settings: RoomSettings;
  profile: { name: string; ball: string };
  /** Envía a la red (to = un peer; sin to = todos los peers). */
  emitNet: Emit;
  /** Entrega al cliente local del host (siempre todo). */
  emitLocal: Emit;
  now?: () => number;
  random?: () => number;
}

export function sanitizeName(raw: unknown): string {
  const s = typeof raw === 'string' ? raw : '';
  // eslint-disable-next-line no-control-regex
  const clean = s.replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 16);
  return clean || 'Jugador';
}

export class HostController {
  private o: HostOptions;
  private players = new Map<string, PlayerPriv>();
  /** Puntajes de quien se desconectó: si vuelve con el mismo id (corte breve), los recupera. */
  private departed = new Map<string, (number | null)[]>();
  private settings: RoomSettings;
  private phase: Phase = 'lobby';
  private holeIdx = 0;
  private holeOrder: number[] = [];
  private phaseEndsAt = 0;
  private scores: Record<string, (number | null)[]> = {};
  private cur: Record<string, PlayerHole> = {};
  private matchId = 0;
  private seq = 0;
  private sim: Simulation | null = null;
  private simAccum = 0;
  private lastTick = 0;
  private lastNetSnap = 0;
  private lastRoomSent = 0;
  private dirty = true;
  private pars: number[] = [];

  constructor(opts: HostOptions) {
    this.o = opts;
    this.settings = { ...opts.settings };
    this.addPlayer(opts.selfId, opts.profile.name, opts.profile.ball, true);
    this.lastTick = this.now();
  }

  private now() {
    return this.o.now ? this.o.now() : performance.now();
  }

  // ------------------------------------------------------------ jugadores
  private freeSlot(): number {
    const used = new Set([...this.players.values()].map((p) => p.slot));
    for (let i = 0; i < RULES.maxPlayers; i++) if (!used.has(i)) return i;
    return -1;
  }

  private uniqueName(name: string, exceptId?: string): string {
    const taken = new Set([...this.players.values()].filter((p) => p.id !== exceptId).map((p) => p.name.toLowerCase()));
    if (!taken.has(name.toLowerCase())) return name;
    for (let i = 2; i < 20; i++) {
      const n = `${name.slice(0, 13)} ${i}`;
      if (!taken.has(n.toLowerCase())) return n;
    }
    return name;
  }

  private addPlayer(id: string, rawName: unknown, rawBall: unknown, isHost = false): boolean {
    if (this.players.has(id)) return true;
    const slot = this.freeSlot();
    if (slot < 0 || this.players.size >= this.settings.maxPlayers) return false;
    const name = this.uniqueName(sanitizeName(rawName));
    const ball = isBallStyle(rawBall) ? rawBall : DEFAULT_BALL;
    this.players.set(id, { id, slot, name, ball, isHost, lastSwing: 0, lastChat: 0 });
    // si la partida ya empezó: hoyos anteriores como "no jugados"
    if (this.phase !== 'lobby') {
      const arr: (number | null)[] = this.holeOrder.map(() => null);
      const upto = this.phase === 'intro' || this.phase === 'play' ? this.holeIdx : this.holeIdx + 1;
      const prev = this.departed.get(id);
      for (let i = 0; i < upto && i < arr.length; i++) arr[i] = prev?.[i] ?? missedScore(this.pars[i]);
      this.departed.delete(id);
      this.scores[id] = arr;
      if (this.phase === 'intro' || this.phase === 'play') {
        this.cur[id] = { strokes: 0, done: false, holed: false };
        this.sim?.addBall(id);
      } else {
        this.cur[id] = { strokes: 0, done: true, holed: false, end: 'missed' };
      }
    }
    this.dirty = true;
    return true;
  }

  peerJoined(_id: string) {
    // Esperamos el 'hello' del peer. Le mandamos el estado para que sepa quién es el host.
    this.sendRoom(_id);
  }

  peerLeft(id: string) {
    const p = this.players.get(id);
    if (!p) return;
    this.players.delete(id);
    if (this.scores[id]) this.departed.set(id, this.scores[id]);
    delete this.scores[id];
    delete this.cur[id];
    this.sim?.removeBall(id);
    this.event({ type: 'leave', name: p.name });
    this.dirty = true;
    this.checkHoleEnd();
  }

  // ------------------------------------------------------------ mensajes
  handle(channel: Channel, data: unknown, from: string) {
    const d = (data ?? {}) as Record<string, unknown>;
    switch (channel) {
      case 'hello': {
        const h = d as unknown as HelloMsg;
        if (this.players.has(from)) {
          this.sendRoom(from);
          return;
        }
        if (h.v !== NET.protocol) {
          this.o.emitNet('kick', { reason: 'version' }, from);
          return;
        }
        if (!this.addPlayer(from, h.name, h.ball)) {
          this.o.emitNet('kick', { reason: 'full' }, from);
          return;
        }
        this.event({ type: 'join', name: this.players.get(from)!.name });
        this.flushRoom(true);
        break;
      }
      case 'prof': {
        const p = this.players.get(from);
        if (!p) return;
        const m = d as unknown as ProfileMsg;
        p.name = this.uniqueName(sanitizeName(m.name), from);
        if (isBallStyle(m.ball)) p.ball = m.ball;
        this.dirty = true;
        break;
      }
      case 'swing':
        this.swing(from, d as unknown as SwingMsg);
        break;
      case 'reset':
        this.reset(from);
        break;
      case 'chat': {
        const p = this.players.get(from);
        const text = typeof d.text === 'string' ? d.text.replace(/[<>]/g, '').trim().slice(0, 120) : '';
        const t = this.now();
        if (!p || !text || t - p.lastChat < 600) return;
        p.lastChat = t;
        this.event({ type: 'chat', slot: p.slot, text });
        break;
      }
      default:
        break;
    }
  }

  private swing(id: string, m: SwingMsg) {
    const p = this.players.get(id);
    const c = this.cur[id];
    if (!p || !c || !this.sim || this.phase !== 'play' || c.done) return;
    const t = this.now();
    if (t - p.lastSwing < 150) return;
    const dx = Number(m.dx);
    const dz = Number(m.dz);
    const pw = Number(m.p);
    if (![dx, dz, pw].every(Number.isFinite) || Math.hypot(dx, dz) < 1e-3) return;
    const evs: SimEvent[] = [];
    if (!this.sim.shoot(id, dx, dz, Math.min(1, Math.max(0, pw)), evs)) return;
    p.lastSwing = t;
    c.strokes += 1;
    this.dirty = true;
    this.handleSimEvents(evs);
    this.checkMax(id);
  }

  private reset(id: string) {
    const c = this.cur[id];
    if (!c || !this.sim || this.phase !== 'play' || c.done) return;
    const evs: SimEvent[] = [];
    if (!this.sim.resetBall(id, evs)) return;
    c.strokes += RULES.resetPenalty;
    this.dirty = true;
    this.handleSimEvents(evs);
    this.checkMax(id);
  }

  private checkMax(id: string) {
    const c = this.cur[id];
    if (!c || c.done || c.holed) return;
    if (this.settings.tutorial) return;
    const max = maxStrokesFor(this.pars[this.holeIdx] ?? 3);
    if (c.strokes >= max && this.sim?.status(id) !== 'moving') {
      c.done = true;
      c.end = 'max';
      c.strokes = max;
      this.sim?.removeBall(id);
      const p = this.players.get(id);
      if (p) this.event({ type: 'maxed', slot: p.slot });
      this.dirty = true;
      this.checkHoleEnd();
    }
  }

  // ------------------------------------------------------------ configuración / fases
  updateSettings(patch: Partial<RoomSettings>) {
    if (this.phase !== 'lobby') return;
    const s = { ...this.settings, ...patch };
    s.holeCount = Math.round(Math.min(RULES.maxHoles, Math.max(RULES.minHoles, s.holeCount)));
    s.timeLimit = Math.round(Math.min(300, Math.max(30, s.timeLimit)));
    s.maxPlayers = Math.round(Math.min(RULES.maxPlayers, Math.max(Math.max(2, this.players.size), s.maxPlayers)));
    if (!Object.prototype.hasOwnProperty.call(COURSES, s.courseId)) s.courseId = 'valle';
    this.settings = s;
    this.dirty = true;
  }

  getSettings(): RoomSettings {
    return { ...this.settings };
  }

  startMatch() {
    if (this.phase !== 'lobby' && this.phase !== 'final') return;
    this.departed.clear();
    const course = getCourse(this.settings.courseId);
    const n = Math.min(this.settings.holeCount, course.holes.length);
    let order = course.holes.map((_, i) => i);
    if (this.settings.order === 'random') {
      const rnd = this.o.random ?? Math.random;
      for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }
    }
    order = order.slice(0, n);
    this.holeOrder = order;
    this.pars = order.map((i) => course.holes[i].par);
    this.matchId++;
    this.scores = {};
    for (const p of this.players.values()) this.scores[p.id] = order.map(() => null);
    this.startHole(0);
  }

  backToLobby() {
    this.disposeSim();
    this.phase = 'lobby';
    this.holeOrder = [];
    this.scores = {};
    this.cur = {};
    this.dirty = true;
  }

  private startHole(idx: number) {
    this.disposeSim();
    this.holeIdx = idx;
    const course = getCourse(this.settings.courseId);
    const def = course.holes[this.holeOrder[idx]];
    const layout = parseHole(def);
    this.sim = new Simulation(this.o.R, layout, { ballCollisions: this.settings.collisions });
    this.simAccum = 0;
    this.cur = {};
    for (const p of this.players.values()) {
      this.sim.addBall(p.id);
      this.cur[p.id] = { strokes: 0, done: false, holed: false };
    }
    this.phase = 'intro';
    this.phaseEndsAt = this.now() + RULES.introMs;
    this.dirty = true;
  }

  private endHole(timeUp: boolean) {
    if (this.phase !== 'play' && this.phase !== 'intro') return;
    const par = this.pars[this.holeIdx];
    for (const p of this.players.values()) {
      const c = this.cur[p.id] ?? (this.cur[p.id] = { strokes: 0, done: false, holed: false });
      if (!c.done) {
        c.done = true;
        c.end = 'timeout';
        c.strokes = timeoutScore(c.strokes, par);
      }
      const arr = (this.scores[p.id] ??= this.holeOrder.map(() => null));
      arr[this.holeIdx] = this.settings.tutorial ? c.strokes : Math.min(maxStrokesFor(par), c.strokes);
    }
    if (timeUp) this.event({ type: 'timeup' });
    this.phase = 'results';
    this.phaseEndsAt = this.now() + (this.settings.tutorial ? 1200 : RULES.resultsMs);
    this.dirty = true;
  }

  /**
   * Tiempo del hoyo actual: el de la sala para par 3 o menos y +20 % por cada golpe de par extra
   * (los hoyos largos de par 6-8 necesitan más tiempo para tirar con calma).
   */
  holeTimeMs(): number {
    const par = this.pars[this.holeIdx] ?? 3;
    return Math.round(this.settings.timeLimit * holeTimeScale(par)) * 1000;
  }

  private checkHoleEnd() {
    if (this.phase !== 'play') return;
    const all = [...this.players.values()];
    if (all.length && all.every((p) => this.cur[p.id]?.done)) this.endHole(false);
  }

  private disposeSim() {
    this.sim?.dispose();
    this.sim = null;
  }

  // ------------------------------------------------------------ loop
  tick() {
    const now = this.now();
    let elapsed = (now - this.lastTick) / 1000;
    this.lastTick = now;
    if (elapsed < 0) elapsed = 0;

    if (this.phase === 'intro' && now >= this.phaseEndsAt) {
      this.phase = 'play';
      this.phaseEndsAt = now + (this.settings.tutorial ? TUTORIAL_TIME : this.holeTimeMs());
      this.dirty = true;
    }

    if (this.sim && (this.phase === 'intro' || this.phase === 'play')) {
      this.simAccum += Math.min(elapsed, 1.0);
      let steps = 0;
      while (this.simAccum >= PHYS.dt && steps < 240) {
        this.simAccum -= PHYS.dt;
        steps++;
        this.handleSimEvents(this.sim.step());
      }
      if (this.phase === 'play') for (const id of this.players.keys()) this.checkMax(id);
      this.checkHoleEnd();
      this.sendSnap(now);
    }

    if (this.phase === 'play' && now >= this.phaseEndsAt) this.endHole(true);

    if (this.phase === 'results' && now >= this.phaseEndsAt) {
      if (this.holeIdx + 1 < this.holeOrder.length) this.startHole(this.holeIdx + 1);
      else {
        this.disposeSim();
        this.phase = 'final';
        this.dirty = true;
      }
    }

    this.flushRoom(false);
  }

  private handleSimEvents(evs: SimEvent[]) {
    for (const e of evs) {
      const p = this.players.get(e.id);
      if (!p) continue;
      const c = this.cur[e.id];
      switch (e.type) {
        case 'holed':
          if (c && !c.done) {
            c.strokes = Math.max(1, c.strokes); // embocar sin tirar no puede valer 0
            c.holed = true;
            c.done = true;
            this.dirty = true;
            this.event({ type: 'holed', slot: p.slot, strokes: c.strokes, par: this.pars[this.holeIdx] });
          }
          break;
        case 'oob':
          if (c && !c.done && RULES.oobPenalty) {
            c.strokes += RULES.oobPenalty;
            this.dirty = true;
          }
          this.event({ type: 'oob', slot: p.slot, water: e.water });
          break;
        case 'shot':
          this.event({ type: 'shot', slot: p.slot, p: Math.round(e.power * 100) / 100 });
          break;
        case 'bounce':
          if (e.strength > 0.12) this.event({ type: 'bounce', slot: p.slot, s: Math.round(e.strength * 100) / 100 });
          break;
        case 'bumper':
        case 'boost':
        case 'jump':
        case 'portal':
        case 'respawn':
          this.event({ type: e.type, slot: p.slot });
          break;
        default:
          break;
      }
    }
  }

  private event(e: GameEvent) {
    this.o.emitNet('evt', e);
    this.o.emitLocal('evt', e);
  }

  private buildSnap(): Snap | null {
    if (!this.sim) return null;
    const b = this.sim.snapshots().flatMap((s) => {
      const p = this.players.get(s.id);
      if (!p) return [];
      const r = (v: number) => Math.round(v * 1000) / 1000;
      return [[p.slot, r(s.x), r(s.y), r(s.z), r(s.vx), r(s.vy), r(s.vz), STATUS_CODE[s.status], s.tp] as Snap['b'][number]];
    });
    return { m: this.matchId, h: this.holeIdx, t: Math.round(this.sim.time * 10000) / 10000, b };
  }

  private sendSnap(now: number) {
    const snap = this.buildSnap();
    if (!snap) return;
    this.o.emitLocal('snap', snap);
    if (now - this.lastNetSnap >= 1000 / NET.snapRate) {
      this.lastNetSnap = now;
      this.o.emitNet('snap', snap);
    }
  }

  // ------------------------------------------------------------ estado de sala
  roomState(): RoomState {
    const now = this.now();
    const remaining = this.phase === 'intro' || this.phase === 'play' || this.phase === 'results'
      ? Math.max(0, this.phaseEndsAt - now)
      : 0;
    return {
      v: NET.protocol,
      code: this.o.code,
      hostId: this.o.selfId,
      settings: { ...this.settings },
      players: [...this.players.values()]
        .map(({ id, slot, name, ball, isHost }) => ({ id, slot, name, ball, isHost }))
        .sort((a, b) => a.slot - b.slot),
      phase: this.phase,
      holeIdx: this.holeIdx,
      holeOrder: this.holeOrder,
      remainingMs: Math.round(remaining),
      scores: this.scores,
      cur: this.cur,
      matchId: this.matchId,
      seq: ++this.seq,
    };
  }

  private sendRoom(to?: string) {
    const st = this.roomState();
    this.o.emitNet('room', st, to);
    if (!to) this.o.emitLocal('room', st);
  }

  private flushRoom(force: boolean) {
    const now = this.now();
    if (force || this.dirty || now - this.lastRoomSent > NET.roomHeartbeatMs) {
      this.dirty = false;
      this.lastRoomSent = now;
      this.sendRoom();
    }
  }

  /** Para el panel de debug / tests. */
  get debug() {
    return { phase: this.phase, holeIdx: this.holeIdx, sim: this.sim, players: this.players, cur: this.cur, scores: this.scores };
  }

  dispose() {
    this.disposeSim();
  }
}
