// Camino directo: Trystero (WebRTC P2P). La señalización usa relays públicos de Nostr cifrados
// (AES-GCM, con la contraseña de la sala si hay); el tráfico del juego va directo entre navegadores.
// No siempre se puede (depende de los routers de los dos): para eso está `relay.ts`.

import { getRelaySockets, joinRoom } from 'trystero';
import { NET } from '../game/constants';
import type { Channel } from '../game/match/protocol';
import type { DirectTransport } from './online';
import { CHANNELS } from './transport';

type Room = ReturnType<typeof joinRoom>;
/** Acción de mensajes de Trystero (solo usamos send / onMessage). */
type Action = unknown;

export class TrysteroTransport implements DirectTransport {
  readonly kind = 'trystero' as const;
  selfId = '';
  private room: Room;
  private actions = new Map<Channel, Action>();
  private joinCbs: ((id: string) => void)[] = [];
  private leaveCbs: ((id: string) => void)[] = [];
  private known = new Set<string>();

  private constructor(room: Room) {
    this.room = room;
    for (const ch of CHANNELS) this.actions.set(ch, room.makeAction(ch) as unknown as Action);
    room.onPeerJoin(({ peerId }) => {
      if (this.known.has(peerId)) return;
      this.known.add(peerId);
      this.joinCbs.forEach((cb) => cb(peerId));
    });
    room.onPeerLeave(({ peerId }) => {
      if (!this.known.delete(peerId)) return;
      this.leaveCbs.forEach((cb) => cb(peerId));
    });
    room.onError((err) => {
      console.warn('[trystero]', err.code, err.message);
    });
  }

  /** Conecta a la sala `code`. La contraseña (opcional) cifra la señalización. */
  static async connect(code: string, password?: string): Promise<TrysteroTransport> {
    const room = joinRoom(
      {
        appId: NET.appId,
        password: password || undefined,
        // cada pestaña es un jugador distinto (sin identidad persistente compartida)
        identity: 'none',
        relayConfig: { urls: [...NET.signalRelays] },
      },
      code,
    );
    const t = new TrysteroTransport(room);
    const self = await room.getSelf();
    t.selfId = self.peerId;
    return t;
  }

  get signaling() {
    return Object.values(getRelaySockets()).some((ws) => ws.readyState === WebSocket.OPEN);
  }

  send(channel: Channel, data: unknown, to?: string) {
    const a = this.actions.get(channel) as { send: (d: unknown, o?: { target?: string }) => Promise<void> } | undefined;
    if (!a) return;
    a.send(data ?? null, to ? { target: to } : undefined).catch((e) => console.warn('[trystero] send', channel, e));
  }

  on(channel: Channel, handler: (data: unknown, from: string) => void) {
    const a = this.actions.get(channel) as { onMessage: (h: (d: unknown, ctx: { peerId: string }) => void) => void } | undefined;
    a?.onMessage((d, ctx) => handler(d, ctx.peerId));
  }

  onPeerJoin(cb: (id: string) => void) {
    this.joinCbs.push(cb);
  }

  onPeerLeave(cb: (id: string) => void) {
    this.leaveCbs.push(cb);
  }

  peers() {
    return [...this.known];
  }

  leave() {
    this.room.leave().catch(() => {});
  }
}
