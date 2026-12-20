// Transporte de las salas por internet. Busca a los demás por dos caminos a la vez: directo entre
// navegadores (WebRTC, lo más rápido) y por relay (siempre llega). A cada jugador se le habla
// directo si se puede y por relay si no, y se cambia solo cuando el directo aparece o se corta.

import { NET } from '../game/constants';
import type { Channel } from '../game/match/protocol';
import { RelayTransport, roomKeys } from './relay';
import { BaseTransport, CHANNELS, randomId, type LinkKind, type Transport } from './transport';

/** Camino directo: además de transporte, sabe si llegó a los servidores que presentan a los jugadores. */
export interface DirectTransport extends Transport {
  readonly signaling: boolean;
}
type Relay = Transport & { readonly connected: boolean; send(channel: Channel, data: unknown, to?: string | string[]): void };

export class OnlineTransport extends BaseTransport {
  readonly kind = 'online' as const;
  readonly selfId: string;
  private known = new Set<string>();

  constructor(private direct: DirectTransport | null, private relay: Relay | null) {
    super();
    this.selfId = (direct ?? relay)!.selfId;
    for (const t of [direct, relay]) {
      if (!t) continue;
      for (const ch of CHANNELS) t.on(ch, (data, from) => this.dispatch(ch, data, from));
      t.onPeerJoin((id) => {
        if (this.known.has(id)) return;
        this.known.add(id);
        this.joinCbs.forEach((cb) => cb(id));
      });
      t.onPeerLeave((id) => {
        // se fue recién cuando no queda ningún camino
        if (this.linkOf(id) || !this.known.delete(id)) return;
        this.leaveCbs.forEach((cb) => cb(id));
      });
    }
  }

  static async connect(code: string, password?: string, onlyRelay = false): Promise<OnlineTransport> {
    let direct: DirectTransport | null = null;
    if (!onlyRelay) {
      try {
        const { TrysteroTransport } = await import('./trystero');
        direct = await TrysteroTransport.connect(code, password);
      } catch (err) {
        // navegador sin WebRTC (o apagado por una extensión): queda el relay
        console.warn('[net] sin conexión directa:', err);
      }
    }
    let relay: RelayTransport | null = null;
    try {
      relay = new RelayTransport(direct?.selfId ?? randomId(20), await roomKeys(code, password), NET.brokers);
    } catch (err) {
      if (!direct) throw err;
      console.warn('[net] sin relay:', err);
    }
    return new OnlineTransport(direct, relay);
  }

  linkOf(id: string): LinkKind | null {
    return this.direct?.peers().includes(id) ? 'direct' : this.relay?.peers().includes(id) ? 'relay' : null;
  }

  get reachable() {
    return !!(this.known.size || this.direct?.signaling || this.relay?.connected);
  }

  send(channel: Channel, data: unknown, to?: string) {
    const near = new Set(this.direct?.peers());
    if (to) {
      if (near.has(to)) this.direct!.send(channel, data, to);
      else this.relay?.send(channel, data, to);
      return;
    }
    if (near.size) this.direct!.send(channel, data);
    const far = [...this.known].filter((id) => !near.has(id));
    if (far.length) this.relay?.send(channel, data, far);
  }

  peers() {
    return [...this.known];
  }

  leave() {
    this.direct?.leave();
    this.relay?.leave();
  }
}
