// Abstracción de transporte. El juego habla con `Transport` y no sabe si debajo hay internet
// (`online.ts`: directo con Trystero o por relay), BroadcastChannel (pestañas del mismo
// navegador), nada (solo) o un hub en memoria (tests).

import type { Channel } from '../game/match/protocol';
import { startTicker } from './ticker';

export type TransportKind = 'online' | 'trystero' | 'relay' | 'broadcast' | 'offline' | 'memory';
/** Cómo le llegan los mensajes a otro jugador: derecho a su navegador o pasando por un relay. */
export type LinkKind = 'direct' | 'relay';

export interface Transport {
  readonly kind: TransportKind;
  readonly selfId: string;
  /** Envía a un peer (`to`) o a todos los peers. Nunca se entrega a uno mismo. */
  send(channel: Channel, data: unknown, to?: string): void;
  on(channel: Channel, handler: (data: unknown, from: string) => void): void;
  onPeerJoin(cb: (id: string) => void): void;
  onPeerLeave(cb: (id: string) => void): void;
  peers(): string[];
  leave(): void;
  /** Sólo por internet: por dónde se habla con un jugador, y si hay alguna salida a la red. */
  linkOf?(id: string): LinkKind | null;
  readonly reachable?: boolean;
}

export const CHANNELS: Channel[] = ['hello', 'room', 'snap', 'evt', 'swing', 'reset', 'prof', 'kick', 'chat'];

export function randomId(len = 12): string {
  const alphabet = 'abcdefghijkmnopqrstuvwxyz23456789';
  const bytes = new Uint8Array(len);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => alphabet[b % alphabet.length]).join('');
}

/** Base con manejo de listeners compartido. */
export abstract class BaseTransport implements Transport {
  abstract readonly kind: TransportKind;
  abstract readonly selfId: string;
  protected handlers = new Map<Channel, ((data: unknown, from: string) => void)[]>();
  protected joinCbs: ((id: string) => void)[] = [];
  protected leaveCbs: ((id: string) => void)[] = [];
  abstract send(channel: Channel, data: unknown, to?: string): void;
  abstract peers(): string[];
  abstract leave(): void;
  on(channel: Channel, handler: (data: unknown, from: string) => void) {
    const list = this.handlers.get(channel) ?? [];
    list.push(handler);
    this.handlers.set(channel, list);
  }
  onPeerJoin(cb: (id: string) => void) {
    this.joinCbs.push(cb);
  }
  onPeerLeave(cb: (id: string) => void) {
    this.leaveCbs.push(cb);
  }
  protected dispatch(channel: Channel, data: unknown, from: string) {
    for (const h of this.handlers.get(channel) ?? []) {
      try {
        h(data, from);
      } catch (err) {
        console.error('[transport] handler error', channel, err);
      }
    }
  }
}

/** Sin red: partida en solitario. */
export class OfflineTransport extends BaseTransport {
  readonly kind = 'offline' as const;
  readonly selfId = 'local-' + randomId(6);
  send() {}
  peers() {
    return [];
  }
  leave() {}
}

/**
 * Pestañas del mismo navegador vía BroadcastChannel. Útil para probar multijugador sin internet:
 * abrir el juego con `?net=local` en dos pestañas.
 */
export class BroadcastTransport extends BaseTransport {
  readonly kind = 'broadcast' as const;
  readonly selfId = 'tab-' + randomId(8);
  private bc: BroadcastChannel;
  private known = new Map<string, number>();
  private stopTimer: () => void;

  constructor(room: string) {
    super();
    this.bc = new BroadcastChannel('golf-chrome:' + room);
    this.bc.onmessage = (ev) => this.onMsg(ev.data);
    this.post({ k: 'hi' });
    // latido con reloj de worker: con setInterval, una pestaña en segundo plano dejaría de latir
    // y las demás creerían que se fue
    this.stopTimer = startTicker(() => {
      this.post({ k: 'hb' });
      const now = Date.now();
      for (const [id, seen] of this.known) {
        if (now - seen > 6000) {
          this.known.delete(id);
          this.leaveCbs.forEach((cb) => cb(id));
        }
      }
    }, 1500);
  }

  private post(m: Record<string, unknown>) {
    this.bc.postMessage({ ...m, from: this.selfId });
  }

  private touch(id: string) {
    const isNew = !this.known.has(id);
    this.known.set(id, Date.now());
    if (isNew) {
      this.post({ k: 'hb' });
      this.joinCbs.forEach((cb) => cb(id));
    }
  }

  private onMsg(m: { k: string; from: string; to?: string; ch?: Channel; data?: unknown }) {
    if (!m || m.from === this.selfId) return;
    if (m.k === 'bye') {
      if (this.known.delete(m.from)) this.leaveCbs.forEach((cb) => cb(m.from));
      return;
    }
    this.touch(m.from);
    if (m.k === 'msg' && m.ch && (!m.to || m.to === this.selfId)) this.dispatch(m.ch, m.data, m.from);
  }

  send(channel: Channel, data: unknown, to?: string) {
    this.post({ k: 'msg', ch: channel, data, to });
  }

  peers() {
    return [...this.known.keys()];
  }

  leave() {
    this.post({ k: 'bye' });
    this.stopTimer();
    this.bc.close();
  }
}

/** Hub en memoria para tests: entrega asíncrona (microtask) entre endpoints. */
export class MemoryHub {
  private eps = new Map<string, MemoryTransport>();
  /** Si es true, los mensajes se encolan y se entregan con flush(). */
  manual = false;
  private queue: (() => void)[] = [];

  connect(id: string): MemoryTransport {
    const t = new MemoryTransport(this, id);
    const others = [...this.eps.values()];
    this.eps.set(id, t);
    // como en WebRTC, los avisos de "peer conectado" llegan de forma asíncrona
    queueMicrotask(() => {
      for (const other of others) {
        other.emitJoin(id);
        t.emitJoin(other.selfId);
      }
    });
    return t;
  }

  disconnect(id: string) {
    this.eps.delete(id);
    for (const other of this.eps.values()) other.emitLeave(id);
  }

  deliver(from: string, channel: Channel, data: unknown, to?: string) {
    const payload = JSON.parse(JSON.stringify(data ?? null));
    for (const [id, ep] of this.eps) {
      if (id === from || (to && to !== id)) continue;
      const job = () => ep.receiveFrom(channel, payload, from);
      if (this.manual) this.queue.push(job);
      else queueMicrotask(job);
    }
  }

  flush() {
    while (this.queue.length) this.queue.shift()!();
  }

  peersOf(id: string) {
    return [...this.eps.keys()].filter((k) => k !== id);
  }
}

export class MemoryTransport extends BaseTransport {
  readonly kind = 'memory' as const;
  constructor(private hub: MemoryHub, readonly selfId: string) {
    super();
  }
  emitJoin(id: string) {
    this.joinCbs.forEach((cb) => cb(id));
  }
  emitLeave(id: string) {
    this.leaveCbs.forEach((cb) => cb(id));
  }
  receiveFrom(channel: Channel, data: unknown, from: string) {
    this.dispatch(channel, data, from);
  }
  send(channel: Channel, data: unknown, to?: string) {
    this.hub.deliver(this.selfId, channel, data, to);
  }
  peers() {
    return this.hub.peersOf(this.selfId);
  }
  leave() {
    this.hub.disconnect(this.selfId);
  }
}
