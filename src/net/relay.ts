// Camino de respaldo para cuando dos navegadores no pueden conectarse directo (routers y redes
// móviles que no dejan entrar conexiones): los mensajes pasan por brokers MQTT públicos.
// Van cifrados de punta a punta con una clave que sale del código y la contraseña de la sala,
// así que el broker sólo ve bytes. Todos los de una sala comparten un único tema.

import { NET } from '../game/constants';
import type { Channel, Snap } from '../game/match/protocol';
import { MqttClient } from './mqtt';
import { startTicker } from './ticker';
import { BaseTransport, CHANNELS, randomId } from './transport';

const TICK_MS = 1000;
/** Cada cuánto se anuncia cada uno, por todos los brokers. */
const HI_MS = 4000;
/** Sin noticias de un jugador por un broker, se deja de usar ese broker para hablarle… */
const BROKER_STALE_MS = 9500;
/** …y sin noticias por ninguno, se lo da por desconectado. */
const PEER_LOST_MS = 15000;
/** Los brokers públicos cortan o descartan si se publica muy seguido: las posiciones van de a varias. */
const SNAP_FLUSH_MS = 125;
const TAG_LEN = 4;
const IV_LEN = 12;
/** Número de la despedida preparada de antemano: más alto que cualquier otro. */
const LAST_SEQ = Number.MAX_SAFE_INTEGER;

/** Lo que viaja cifrado. `s` sube siempre: lo repetido (o reenviado por un tercero) se descarta. */
interface Wire {
  f: string;
  s: number;
  k: 'hi' | 'bye' | 'msg';
  c?: Channel;
  d?: unknown;
  to?: string[];
}

export interface RoomKeys {
  topic: string;
  key: CryptoKey;
}

/** Tema y clave de la sala, derivados del código y la contraseña (nunca se transmiten). */
export async function roomKeys(code: string, password = ''): Promise<RoomKeys> {
  const enc = new TextEncoder();
  const base = await crypto.subtle.importKey('raw', enc.encode(JSON.stringify([code, password])), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(NET.appId + '/relay'), iterations: 100_000 }, base, 384));
  const topic = 'gc/' + [...bits.subarray(32)].map((b) => b.toString(16).padStart(2, '0')).join('');
  return { topic, key: await crypto.subtle.importKey('raw', bits.subarray(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']) };
}

interface Broker {
  url: string;
  mq: MqttClient | null;
  tries: number;
  retryAt: number;
  /** Última vez que llegó algo (lo propio también vuelve: sirve para saber que sigue vivo). */
  heard: number;
  /** Por jugador: cuándo se lo escuchó por acá y el último número de mensaje. */
  peers: Map<string, { at: number; seq: number }>;
}

export class RelayTransport extends BaseTransport {
  readonly kind = 'relay' as const;
  private brokers: Broker[];
  private known = new Set<string>();
  /** Marca sin cifrar para ignorar el eco de lo propio sin descifrarlo. */
  private tag = crypto.getRandomValues(new Uint8Array(TAG_LEN));
  /** Arranca en la hora (µs): quien sale y vuelve a entrar con el mismo id sigue contando hacia arriba. */
  private seq = Date.now() * 1000;
  private lastHi = 0;
  private sealing: Promise<unknown> = Promise.resolve();
  private opening: Promise<unknown> = Promise.resolve();
  private snaps = new Map<string, { to?: string[]; list: unknown[] }>();
  private snapTimer = 0;
  private lastSnap = 0;
  private stopTimer: () => void;
  private closed = false;
  /** Despedida ya cifrada: al cerrar la pestaña no hay tiempo de cifrar nada. */
  private lastWord: Uint8Array | null = null;
  private onHide = () => {
    if (this.lastWord) for (const b of this.brokers) b.mq?.publish(this.lastWord);
  };

  constructor(readonly selfId: string, private keys: RoomKeys, urls: readonly string[] = NET.brokers) {
    super();
    this.brokers = urls.map((url) => ({ url, mq: null, tries: 0, retryAt: 0, heard: 0, peers: new Map() }));
    for (const b of this.brokers) this.open(b);
    this.stopTimer = startTicker(() => this.tick(), TICK_MS);
    if (typeof addEventListener === 'function') addEventListener('pagehide', this.onHide);
    this.seal({ f: selfId, s: LAST_SEQ, k: 'bye' }).then((p) => (this.lastWord = p), () => {});
  }

  /** true si hay al menos un broker al que hablarle. */
  get connected() {
    return this.brokers.some((b) => b.mq?.ready);
  }

  private open(b: Broker) {
    const lost = () => {
      if (b.mq !== mq) return;
      b.mq = null;
      b.retryAt = Date.now() + Math.min(15000, 1000 * 2 ** b.tries++);
    };
    let mq: MqttClient | null = null;
    try {
      mq = new MqttClient(b.url, 'gc' + randomId(16), this.keys.topic, {
        onReady: () => {
          b.tries = 0;
          b.heard = Date.now();
          this.hi();
        },
        onMessage: (p) => {
          b.heard = Date.now();
          this.opening = this.opening.then(() => this.receive(b, p)).catch(() => {});
        },
        onClose: lost,
      });
      b.mq = mq;
      b.heard = Date.now();
    } catch {
      b.retryAt = Date.now() + 15000;
    }
  }

  private tick() {
    const now = Date.now();
    for (const b of this.brokers) {
      // el eco de los anuncios propios llega cada 4 s: si no hay nada, la conexión está muerta
      if (b.mq && now - b.heard > PEER_LOST_MS) {
        const dead = b.mq;
        b.mq = null;
        b.retryAt = now;
        dead.close();
      }
      if (!b.mq && now >= b.retryAt) this.open(b);
    }
    if (now - this.lastHi >= HI_MS) this.hi();
    for (const id of this.known) {
      if (this.brokers.every((b) => now - (b.peers.get(id)?.at ?? 0) > PEER_LOST_MS)) this.drop(id);
    }
  }

  private drop(id: string) {
    for (const b of this.brokers) {
      const p = b.peers.get(id);
      if (p) p.at = 0; // el número se conserva: lo viejo sigue sin valer
    }
    if (this.known.delete(id)) this.leaveCbs.forEach((cb) => cb(id));
  }

  private hi() {
    this.lastHi = Date.now();
    this.publish({ k: 'hi' }, this.brokers);
  }

  private async seal(body: Wire): Promise<Uint8Array> {
    const iv = crypto.getRandomValues(new Uint8Array(IV_LEN));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, this.keys.key, new TextEncoder().encode(JSON.stringify(body))));
    const out = new Uint8Array(TAG_LEN + IV_LEN + ct.length);
    out.set(this.tag);
    out.set(iv, TAG_LEN);
    out.set(ct, TAG_LEN + IV_LEN);
    return out;
  }

  private publish(m: Omit<Wire, 'f' | 's'>, to: Broker[]) {
    const body: Wire = { f: this.selfId, s: ++this.seq, ...m };
    // en cadena: cifrar es asíncrono y el orden importa
    this.sealing = this.sealing
      .then(async () => {
        const out = await this.seal(body);
        for (const b of to) b.mq?.publish(out);
      })
      .catch((err) => console.warn('[relay]', err));
  }

  private async receive(b: Broker, p: Uint8Array) {
    if (this.closed || p.length <= TAG_LEN + IV_LEN || this.tag.every((v, i) => v === p[i])) return;
    let m: Wire;
    try {
      const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: p.slice(TAG_LEN, TAG_LEN + IV_LEN) }, this.keys.key, p.slice(TAG_LEN + IV_LEN));
      m = JSON.parse(new TextDecoder().decode(plain)) as Wire;
    } catch {
      return; // no es de esta sala
    }
    if (typeof m?.f !== 'string' || typeof m.s !== 'number' || m.f === this.selfId) return;
    const seen = b.peers.get(m.f);
    if (seen && m.s <= seen.seq) return;
    b.peers.set(m.f, { at: Date.now(), seq: m.s });
    if (m.k === 'bye') {
      this.drop(m.f);
      return;
    }
    if (!this.known.has(m.f)) {
      this.known.add(m.f);
      this.hi(); // para que el recién llegado nos conozca sin esperar al próximo anuncio
      this.joinCbs.forEach((cb) => cb(m.f));
    }
    if (m.k !== 'msg' || !m.c || !CHANNELS.includes(m.c) || (m.to && !m.to.includes(this.selfId))) return;
    if (m.c === 'snap' && Array.isArray(m.d)) for (const s of m.d as Snap[]) this.dispatch('snap', s, m.f);
    else this.dispatch(m.c, m.d, m.f);
  }

  /** `to`: un jugador, varios, o nadie en particular (todos los conocidos). */
  send(channel: Channel, data: unknown, to?: string | string[]) {
    const ids = to === undefined ? undefined : Array.isArray(to) ? to : [to];
    if (channel !== 'snap') {
      this.route(channel, data ?? null, ids);
      return;
    }
    const key = ids ? [...ids].sort().join() : '';
    const q = this.snaps.get(key) ?? { to: ids, list: [] };
    q.list.push(data);
    this.snaps.set(key, q);
    const wait = this.lastSnap + SNAP_FLUSH_MS - Date.now();
    if (wait <= 0) this.flushSnaps();
    // sin esto la última posición quedaría guardada hasta la próxima (en segundo plano no importa que tarde)
    else if (!this.snapTimer) this.snapTimer = setTimeout(() => this.flushSnaps(), wait) as unknown as number;
  }

  private flushSnaps() {
    clearTimeout(this.snapTimer);
    this.snapTimer = 0;
    this.lastSnap = Date.now();
    for (const q of this.snaps.values()) this.route('snap', q.list, q.to);
    this.snaps.clear();
  }

  /** A cada uno por el primer broker en el que se lo escuchó hace poco. */
  private route(c: Channel, d: unknown, to?: string[]) {
    const now = Date.now();
    const groups = new Map<Broker, string[]>();
    for (const id of to ?? this.known) {
      const b = this.brokers.find((x) => x.mq?.ready && now - (x.peers.get(id)?.at ?? 0) < BROKER_STALE_MS) ?? this.brokers.find((x) => x.mq?.ready);
      if (b) groups.set(b, [...(groups.get(b) ?? []), id]);
    }
    for (const [b, ids] of groups) this.publish({ k: 'msg', c, d, to: ids }, [b]);
  }

  peers() {
    return [...this.known];
  }

  leave() {
    if (this.closed) return;
    this.publish({ k: 'bye' }, this.brokers);
    this.closed = true;
    this.stopTimer();
    clearTimeout(this.snapTimer);
    if (typeof removeEventListener === 'function') removeEventListener('pagehide', this.onHide);
    const { brokers } = this;
    this.sealing.finally(() => setTimeout(() => brokers.forEach((b) => b.mq?.close()), 100));
  }
}
