// Vista de la partida en cada navegador (incluido el host, que recibe todo por loopback).
// Guarda el último RoomState, arma la geometría del hoyo actual e interpola las pelotas
// a partir de los snapshots del host.

import { NET } from '../constants';
import { getCourse } from '../levels/courses';
import { buildGeometry, type HoleGeometry } from '../levels/geometry';
import { parseHole, type HoleLayout } from '../levels/layout';
import type { HoleDef } from '../levels/types';
import {
  STATUS_FROM_CODE,
  type Channel, type GameEvent, type KickMsg, type PlayerPublic, type RoomState, type Snap,
} from './protocol';

export interface BallView {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  status: (typeof STATUS_FROM_CODE)[number];
  tp: number;
}

export interface HoleInfo {
  key: string;
  matchId: number;
  holeIdx: number;
  courseHole: number;
  def: HoleDef;
  layout: HoleLayout;
  geo: HoleGeometry;
}

type Listener<T> = (v: T) => void;

export class ClientController {
  readonly selfId: string;
  room: RoomState | null = null;
  hole: HoleInfo | null = null;
  /** performance.now() en que termina la fase actual (estimado). */
  phaseDeadline = 0;
  private snaps: Snap[] = [];
  private clockOffset: number | null = null;
  /** Retardo con el que se dibuja: el mínimo, o más si los snapshots llegan espaciados (relay, red floja). */
  private interpDelay: number;
  private readonly adaptive: boolean;
  /** El mayor hueco entre snapshots que hubo hace poco (s): lo que tiene que cubrir el retardo. */
  private gap = 0;
  private roomListeners = new Set<Listener<RoomState>>();
  private eventListeners = new Set<Listener<GameEvent>>();
  private kickListeners = new Set<Listener<KickMsg>>();
  private holeCache = new Map<string, { layout: HoleLayout; geo: HoleGeometry }>();
  private sendFn: (channel: Channel, data: unknown) => void;
  private nowFn: () => number;

  constructor(selfId: string, send: (channel: Channel, data: unknown) => void, opts?: { interpDelay?: number; now?: () => number }) {
    this.selfId = selfId;
    this.sendFn = send;
    this.interpDelay = opts?.interpDelay ?? NET.interpDelay;
    this.adaptive = opts?.interpDelay === undefined;
    this.nowFn = opts?.now ?? (() => performance.now());
  }

  // ------------------------------------------------------------ recepción
  receive(channel: Channel, data: unknown) {
    switch (channel) {
      case 'room':
        this.onRoom(data as RoomState);
        break;
      case 'snap':
        this.onSnap(data as Snap);
        break;
      case 'evt':
        for (const l of this.eventListeners) l(data as GameEvent);
        break;
      case 'kick':
        for (const l of this.kickListeners) l(data as KickMsg);
        break;
      default:
        break;
    }
  }

  private onRoom(st: RoomState) {
    if (this.room && st.seq < this.room.seq && st.matchId === this.room.matchId) return;
    this.room = st;
    this.phaseDeadline = this.nowFn() + st.remainingMs;
    this.syncHole();
    for (const l of this.roomListeners) l(st);
  }

  private syncHole() {
    const st = this.room;
    if (!st || st.phase === 'lobby' || st.phase === 'final' || !st.holeOrder.length) {
      if (this.hole) {
        this.hole = null;
        this.snaps = [];
      }
      return;
    }
    const courseHole = st.holeOrder[st.holeIdx];
    const key = `${st.matchId}:${st.holeIdx}`;
    if (this.hole?.key === key) return;
    const def = getCourse(st.settings.courseId).holes[courseHole];
    const ck = `${st.settings.courseId}:${courseHole}`;
    let built = this.holeCache.get(ck);
    if (!built) {
      const layout = parseHole(def);
      built = { layout, geo: buildGeometry(layout) };
      this.holeCache.set(ck, built);
    }
    this.hole = { key, matchId: st.matchId, holeIdx: st.holeIdx, courseHole, def, ...built };
    this.snaps = [];
    this.clockOffset = null;
  }

  private onSnap(s: Snap) {
    if (!this.hole || s.m !== this.hole.matchId || s.h !== this.hole.holeIdx) return;
    const local = this.nowFn() / 1000;
    const off = s.t - local;
    // El offset estimado sigue al mínimo retraso observado (con deriva lenta hacia arriba).
    if (this.clockOffset === null || off > this.clockOffset + 1 || off < this.clockOffset - 1) this.clockOffset = off;
    else if (off > this.clockOffset) this.clockOffset += (off - this.clockOffset) * 0.08;
    else this.clockOffset += (off - this.clockOffset) * 0.02;
    const last = this.snaps[this.snaps.length - 1];
    if (last && s.t <= last.t) return;
    if (last && this.adaptive) this.adaptDelay(local + this.clockOffset - last.t);
    this.snaps.push(s);
    while (this.snaps.length > 2 && this.snaps[1].t < s.t - 1.5) this.snaps.shift();
  }

  /** `age`: cuánto hacía que no había posiciones nuevas. Sube rápido (para no trabarse) y baja de a poco. */
  private adaptDelay(age: number) {
    if (age > 1) return; // pausa entre hoyos o pestaña dormida, no la red
    this.gap = Math.max(age, this.gap * 0.992);
    const target = Math.min(NET.maxInterpDelay, Math.max(NET.interpDelay, this.gap + 0.02));
    this.interpDelay += Math.min(0.02, Math.max(-0.002, target - this.interpDelay));
  }

  // ------------------------------------------------------------ envío
  send(channel: Channel, data: unknown) {
    this.sendFn(channel, data);
  }

  swing(dx: number, dz: number, p: number) {
    this.send('swing', { dx, dz, p });
  }

  reset() {
    this.send('reset', {});
  }

  // ------------------------------------------------------------ consultas
  onRoomChange(l: Listener<RoomState>) {
    this.roomListeners.add(l);
    return () => { this.roomListeners.delete(l); };
  }

  onEvent(l: Listener<GameEvent>) {
    this.eventListeners.add(l);
    return () => { this.eventListeners.delete(l); };
  }

  onKick(l: Listener<KickMsg>) {
    this.kickListeners.add(l);
    return () => { this.kickListeners.delete(l); };
  }

  get me(): PlayerPublic | undefined {
    return this.room?.players.find((p) => p.id === this.selfId);
  }

  playerBySlot(slot: number): PlayerPublic | undefined {
    return this.room?.players.find((p) => p.slot === slot);
  }

  get isHost(): boolean {
    return !!this.room && this.room.hostId === this.selfId;
  }

  /** Tiempo de simulación estimado que se debe dibujar ahora (s). */
  renderTime(): number {
    if (this.clockOffset === null) return this.snaps.length ? this.snaps[this.snaps.length - 1].t : 0;
    return this.nowFn() / 1000 + this.clockOffset - this.interpDelay;
  }

  /** Estado interpolado de la pelota de un slot en el tiempo t. */
  ballAt(slot: number, t: number): BallView | null {
    const snaps = this.snaps;
    if (!snaps.length) return null;
    let i = snaps.length - 1;
    while (i > 0 && snaps[i].t > t) i--;
    const a = snaps[i];
    const b = snaps[Math.min(i + 1, snaps.length - 1)];
    const ba = a.b.find((x) => x[0] === slot);
    const bb = b.b.find((x) => x[0] === slot);
    const src = ba ?? bb;
    if (!src) return null;
    if (!ba || !bb || a === b) return toView((t >= b.t ? bb : ba) ?? src);
    const k = Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t)));
    // teletransporte (portal / reaparición): no interpolar entre posiciones lejanas
    if (ba[8] !== bb[8]) return toView(k < 0.5 ? ba : bb);
    const lerp = (p: number, q: number) => p + (q - p) * k;
    return {
      x: lerp(ba[1], bb[1]), y: lerp(ba[2], bb[2]), z: lerp(ba[3], bb[3]),
      vx: lerp(ba[4], bb[4]), vy: lerp(ba[5], bb[5]), vz: lerp(ba[6], bb[6]),
      status: STATUS_FROM_CODE[k < 0.5 ? ba[7] : bb[7]] ?? 'rest',
      tp: bb[8],
    };
  }

  /** Último estado conocido (sin interpolar) de un slot. */
  latestBall(slot: number): BallView | null {
    const s = this.snaps[this.snaps.length - 1];
    const b = s?.b.find((x) => x[0] === slot);
    return b ? toView(b) : null;
  }

  phaseRemainingMs(): number {
    return Math.max(0, this.phaseDeadline - this.nowFn());
  }
}

function toView(s: Snap['b'][number]): BallView {
  return { x: s[1], y: s[2], z: s[3], vx: s[4], vy: s[5], vz: s[6], status: STATUS_FROM_CODE[s[7]] ?? 'rest', tp: s[8] };
}
