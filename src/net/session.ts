// Session = una sala activa en este navegador. Une transporte + HostController (si somos host)
// + ClientController (siempre). El host se entrega sus propios mensajes por loopback, así el
// render y la UI funcionan igual para host y para invitados.

import { NET } from '../game/constants';
import { ClientController } from '../game/match/ClientController';
import { HostController } from '../game/match/HostController';
import { DEFAULT_SETTINGS, type Channel, type RoomSettings, type RoomState } from '../game/match/protocol';
import { loadRapier } from '../game/sim/rapier';
import { startTicker } from './ticker';
import { BroadcastTransport, OfflineTransport, type Transport } from './transport';
export type { Transport };

/** `relay`: por internet sin intentar la conexión directa (para probar ese camino). */
export type NetMode = 'online' | 'relay' | 'local' | 'offline';
export type EndReason = 'left' | 'host-left' | 'not-found' | 'unreachable' | 'full' | 'version' | 'kicked' | 'error';

export interface SessionOptions {
  mode: NetMode;
  role: 'host' | 'client';
  code: string;
  password?: string;
  profile: { name: string; ball: string };
  settings?: RoomSettings;
  /** Tests: transporte inyectado y reloj manual (sin setInterval). */
  transport?: Transport;
  manual?: boolean;
  now?: () => number;
}

const HOST_TO_CLIENT: Channel[] = ['room', 'snap', 'evt', 'kick'];
const CLIENT_TO_HOST: Channel[] = ['hello', 'swing', 'reset', 'prof', 'chat'];

export class Session {
  readonly opts: SessionOptions;
  readonly transport: Transport;
  readonly client: ClientController;
  readonly host: HostController | null;
  hostId: string | null = null;
  ended: EndReason | null = null;
  private endCbs: ((r: EndReason) => void)[] = [];
  private timers: (() => void)[] = [];
  private profile: { name: string; ball: string };

  private constructor(opts: SessionOptions, transport: Transport, host: HostController | null, client: ClientController) {
    this.opts = opts;
    this.transport = transport;
    this.host = host;
    this.client = client;
    this.profile = { ...opts.profile };
  }

  static async create(opts: SessionOptions): Promise<Session> {
    const transport = opts.transport ?? (await makeTransport(opts));
    if (opts.role === 'host') return Session.createHost(opts, transport);
    return Session.createClient(opts, transport);
  }

  private static async createHost(opts: SessionOptions, transport: Transport): Promise<Session> {
    const R = await loadRapier();
    let host: HostController | null = null;
    const client = new ClientController(transport.selfId, (ch, data) => host?.handle(ch, data, transport.selfId), {
      interpDelay: 1 / 60,
      now: opts.now,
    });
    host = new HostController({
      R,
      selfId: transport.selfId,
      code: opts.code,
      settings: opts.settings ?? DEFAULT_SETTINGS,
      profile: opts.profile,
      emitNet: (ch, data, to) => transport.send(ch, data, to),
      emitLocal: (ch, data) => client.receive(ch, data),
      now: opts.now,
    });
    const s = new Session(opts, transport, host, client);
    s.hostId = transport.selfId;
    for (const ch of CLIENT_TO_HOST) transport.on(ch, (data, from) => host!.handle(ch, data, from));
    transport.onPeerJoin((id) => host!.peerJoined(id));
    transport.onPeerLeave((id) => host!.peerLeft(id));
    // loop del host: el acumulador interno hace que el ritmo real no importe
    s.pumpFn = () => host!.tick();
    if (!opts.manual) s.timers.push(startTicker(() => s.pump(), 8));
    host.tick();
    return s;
  }

  private static async createClient(opts: SessionOptions, transport: Transport): Promise<Session> {
    let s!: Session;
    const client = new ClientController(
      transport.selfId,
      (ch, data) => {
        if (s.hostId) transport.send(ch, data, s.hostId);
      },
      { now: opts.now },
    );
    s = new Session(opts, transport, null, client);
    const hello = () => ({ v: NET.protocol, ...s.profile });
    for (const ch of HOST_TO_CLIENT) {
      transport.on(ch, (data, from) => {
        if (ch === 'room') {
          const st = data as RoomState;
          if (!s.hostId && st && st.hostId === from) {
            s.hostId = from;
            transport.send('hello', hello(), from);
          }
        }
        if (from !== s.hostId) return;
        if (ch === 'kick') {
          const reason = (data as { reason?: string })?.reason;
          s.end(reason === 'full' ? 'full' : reason === 'version' ? 'version' : reason === 'closed' ? 'host-left' : 'kicked');
          return;
        }
        client.receive(ch, data);
      });
    }
    transport.onPeerJoin((id) => {
      if (!s.hostId) transport.send('hello', hello(), id);
    });
    transport.onPeerLeave((id) => {
      if (id === s.hostId) s.end('host-left');
    });
    for (const id of transport.peers()) transport.send('hello', hello(), id);
    const now = opts.now ?? (() => Date.now());
    const started = now();
    let joined = false;
    let lostAt = 0;
    s.pumpFn = () => {
      if (s.ended) return;
      if (s.hostId && client.me) {
        joined = true;
        lostAt = 0;
        return;
      }
      // reintentar hasta que el host nos registre (o nos vuelva a registrar si nos perdió de vista)
      for (const id of s.hostId ? [s.hostId] : transport.peers()) transport.send('hello', hello(), id);
      if (!joined) {
        if (now() - started > 30000) s.end(transport.reachable === false ? 'unreachable' : 'not-found');
      } else {
        lostAt ||= now();
        if (now() - lostAt > 20000) s.end('error');
      }
    };
    if (!opts.manual) s.timers.push(startTicker(() => s.pump(), 2000));
    return s;
  }

  private pumpFn: () => void = () => {};

  /** Avanza el host (o reintenta el hello en clientes). Lo llama un setInterval o los tests. */
  pump() {
    if (!this.ended) this.pumpFn();
  }

  get isHost() {
    return !!this.host;
  }

  /** Cambia nombre / pelota en caliente. */
  setProfile(profile: { name: string; ball: string }) {
    this.profile = { ...profile };
    this.client.send('prof', profile);
  }

  onEnd(cb: (r: EndReason) => void) {
    // si ya terminó antes de registrar el listener (ej. sala llena), avisar igual
    if (this.ended) queueMicrotask(() => cb(this.ended!));
    else this.endCbs.push(cb);
  }

  end(reason: EndReason) {
    if (this.ended) return;
    this.ended = reason;
    if (this.host) this.transport.send('kick', { reason: 'closed' });
    this.timers.forEach((stop) => stop());
    this.timers = [];
    this.host?.dispose();
    // dar un instante para que salga el último mensaje
    setTimeout(() => this.transport.leave(), 150);
    this.endCbs.forEach((cb) => cb(reason));
  }
}

async function makeTransport(opts: SessionOptions): Promise<Transport> {
  if (opts.mode === 'offline') return new OfflineTransport();
  if (opts.mode === 'local') return new BroadcastTransport(opts.code);
  const { OnlineTransport } = await import('./online');
  return OnlineTransport.connect(opts.code, opts.password, opts.mode === 'relay');
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Código de sala corto y sin caracteres ambiguos, ej. GOLF-7K2MQ. */
export function makeRoomCode(): string {
  const bytes = new Uint8Array(5);
  crypto.getRandomValues(bytes);
  return 'GOLF-' + [...bytes].map((b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
}

export function normalizeCode(raw: string): string {
  const s = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const body = s.startsWith('GOLF') ? s.slice(4) : s;
  return body ? 'GOLF-' + body.slice(0, 8) : '';
}
