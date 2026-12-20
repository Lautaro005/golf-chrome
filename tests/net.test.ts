import { beforeAll, describe, expect, it, vi } from 'vitest';
import { ClientController } from '../src/game/match/ClientController';
import type { RoomState, Snap } from '../src/game/match/protocol';
import { packet, unpack } from '../src/net/mqtt';
import { OnlineTransport, type DirectTransport } from '../src/net/online';
import { RelayTransport, roomKeys } from '../src/net/relay';
import { BaseTransport } from '../src/net/transport';

// ---------------------------------------------------------------- broker de mentira
const str = (s: string) => {
  const b = new TextEncoder().encode(s);
  return new Uint8Array([b.length >> 8, b.length & 255, ...b]);
};

/** Broker MQTT en memoria: lo justo para CONNECT, SUBSCRIBE y PUBLISH. */
class FakeSocket {
  static all = new Set<FakeSocket>();
  static down = new Set<string>();
  static log: { url: string; payload: Uint8Array }[] = [];
  static OPEN = 1;
  readyState = 0;
  binaryType = '';
  onopen?: () => void;
  onmessage?: (e: { data: ArrayBuffer }) => void;
  onclose?: () => void;
  topic = '';
  constructor(readonly url: string) {
    setTimeout(() => {
      if (FakeSocket.down.has(url)) return this.close();
      this.readyState = 1;
      FakeSocket.all.add(this);
      this.onopen?.();
    }, 1);
  }
  push(p: Uint8Array) {
    setTimeout(() => this.readyState === 1 && this.onmessage?.({ data: p.slice().buffer }), 1);
  }
  send(data: Uint8Array) {
    for (const { type, body } of unpack(data).packets) {
      if (type === 1) this.push(packet(0x20, new Uint8Array([0, 0])));
      if (type === 8) {
        this.topic = new TextDecoder().decode(body.subarray(4, 4 + (body[2] << 8) + body[3]));
        this.push(packet(0x90, new Uint8Array([0, 1, 0])));
      }
      if (type === 3) FakeSocket.publish(this.url, body);
    }
  }
  static publish(url: string, body: Uint8Array) {
    const n = (body[0] << 8) + body[1];
    const topic = new TextDecoder().decode(body.subarray(2, 2 + n));
    FakeSocket.log.push({ url, payload: body.slice(2 + n) });
    for (const s of FakeSocket.all) if (s.url === url && s.topic === topic) s.push(packet(0x30, body));
  }
  close() {
    if (this.readyState === 3) return;
    this.readyState = 3;
    FakeSocket.all.delete(this);
    this.onclose?.();
  }
}

const A = 'wss://a';
const B = 'wss://b';
const until = (f: () => boolean, ms = 3000) => vi.waitFor(() => expect(f()).toBe(true), { timeout: ms, interval: 5 });

async function pair(opts: { pwA?: string; pwB?: string; urls?: string[] } = {}) {
  const urls = opts.urls ?? [A, B];
  const host = new RelayTransport('host', await roomKeys('GOLF-AAAAA', opts.pwA), urls);
  const guest = new RelayTransport('guest', await roomKeys('GOLF-AAAAA', opts.pwB), urls);
  return { host, guest };
}

beforeAll(() => {
  vi.stubGlobal('WebSocket', FakeSocket);
});

describe('MQTT', () => {
  it('arma y separa paquetes, también partidos y de más de 127 bytes', () => {
    const big = packet(0x30, new Uint8Array(20000).fill(7));
    const two = new Uint8Array([...packet(0x20, new Uint8Array([0, 0])), ...big]);
    const cut = unpack(two.subarray(0, 9000));
    expect(cut.packets.map((p) => p.type)).toEqual([2]);
    const end = unpack(new Uint8Array([...cut.rest, ...two.subarray(9000)]));
    expect(end.packets[0].type).toBe(3);
    expect(end.packets[0].body.length).toBe(20000);
    expect(end.rest.length).toBe(0);
  });
});

describe('Relay', () => {
  it('dos jugadores se encuentran y se hablan; afuera sólo se ven bytes cifrados', async () => {
    FakeSocket.log = [];
    const { host, guest } = await pair();
    const got: unknown[] = [];
    host.on('hello', (d, from) => got.push([d, from]));
    await until(() => host.peers().length === 1 && guest.peers().length === 1);
    guest.send('hello', { name: 'Beto-secreto' }, 'host');
    await until(() => got.length === 1);
    expect(got).toEqual([[{ name: 'Beto-secreto' }, 'guest']]);
    const seen = FakeSocket.log.map((m) => new TextDecoder('latin1').decode(m.payload)).join('');
    expect(seen).not.toContain('Beto');
    expect(seen).not.toContain('guest');
    const left = vi.fn();
    host.onPeerLeave(left);
    guest.leave();
    await until(() => left.mock.calls.length === 1);
    host.leave();
  });

  it('con otra contraseña no se ven', async () => {
    const { host, guest } = await pair({ pwA: 'uno', pwB: 'dos' });
    await new Promise((r) => setTimeout(r, 200));
    expect(host.peers()).toEqual([]);
    expect(guest.peers()).toEqual([]);
    host.leave();
    guest.leave();
  });

  it('salir y volver a entrar con el mismo id se nota enseguida', async () => {
    const { host, guest } = await pair();
    const got: unknown[] = [];
    host.on('hello', (d) => got.push(d));
    await until(() => host.peers().length === 1 && guest.peers().length === 1);
    for (let i = 0; i < 20; i++) guest.send('hello', i, 'host');
    await until(() => got.length === 20);
    guest.leave();
    await until(() => host.peers().length === 0);
    const again = new RelayTransport('guest', await roomKeys('GOLF-AAAAA'), [A, B]);
    await until(() => host.peers().length === 1 && again.peers().length === 1, 1000);
    again.send('hello', 'volví', 'host');
    await until(() => got.length === 21, 1000);
    host.leave();
    again.leave();
  });

  it('si un broker está caído usa el otro', async () => {
    FakeSocket.down.add(A);
    const { host, guest } = await pair();
    const got: unknown[] = [];
    guest.on('evt', (d) => got.push(d));
    await until(() => host.peers().length === 1);
    host.send('evt', { type: 'x' });
    await until(() => got.length === 1);
    FakeSocket.down.clear();
    host.leave();
    guest.leave();
  });

  it('junta las posiciones para no publicar tan seguido, y llegan todas en orden', async () => {
    const { host, guest } = await pair({ urls: [A] });
    const got: number[] = [];
    guest.on('snap', (d) => got.push((d as Snap).t));
    await until(() => host.peers().length === 1);
    FakeSocket.log = [];
    for (let i = 1; i <= 20; i++) {
      host.send('snap', { m: 1, h: 0, t: i, b: [] });
      await new Promise((r) => setTimeout(r, 25));
    }
    await until(() => got.length === 20);
    expect(got).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    expect(FakeSocket.log.length).toBeLessThan(9);
    host.leave();
    guest.leave();
  });

  it('un mensaje reenviado por un tercero se descarta', async () => {
    const { host, guest } = await pair({ urls: [A] });
    const got: unknown[] = [];
    host.on('swing', (d) => got.push(d));
    await until(() => guest.peers().length === 1 && host.peers().length === 1);
    FakeSocket.log = [];
    guest.send('swing', { p: 1 }, 'host');
    await until(() => got.length === 1);
    const { topic } = await roomKeys('GOLF-AAAAA');
    for (const m of [...FakeSocket.log]) FakeSocket.publish(A, new Uint8Array([...str(topic), ...m.payload]));
    await new Promise((r) => setTimeout(r, 60));
    expect(got.length).toBe(1);
    host.leave();
    guest.leave();
  });
});

describe('Salas por internet (directo + relay)', () => {
  /** Camino de mentira que se puede prender y apagar por jugador. */
  class Path extends BaseTransport {
    readonly kind = 'memory' as const;
    readonly selfId = 'yo';
    readonly signaling = false;
    readonly connected = false;
    up = new Set<string>();
    sent: [string, string | string[] | undefined][] = [];
    set(id: string, on: boolean) {
      if (on) this.up.add(id);
      else this.up.delete(id);
      (on ? this.joinCbs : this.leaveCbs).forEach((cb) => cb(id));
    }
    send(ch: string, _d: unknown, to?: string | string[]) {
      this.sent.push([ch, to]);
    }
    peers() {
      return [...this.up];
    }
    leave() {}
  }

  it('habla directo con quien puede y por relay con el resto, sin duplicar', () => {
    const direct = new Path();
    const relay = new Path();
    const net = new OnlineTransport(direct as DirectTransport, relay);
    const join = vi.fn();
    const leave = vi.fn();
    net.onPeerJoin(join);
    net.onPeerLeave(leave);
    expect(net.reachable).toBe(false);
    relay.set('ana', true);
    relay.set('beto', true);
    direct.set('ana', true);
    expect(join.mock.calls.map((c) => c[0])).toEqual(['ana', 'beto']);
    expect([net.linkOf('ana'), net.linkOf('beto'), net.linkOf('nadie')]).toEqual(['direct', 'relay', null]);
    net.send('evt', {});
    expect(direct.sent).toEqual([['evt', undefined]]);
    expect(relay.sent).toEqual([['evt', ['beto']]]);
    // se corta el directo: sigue por relay, nadie "salió de la sala"
    direct.set('ana', false);
    expect(leave).not.toHaveBeenCalled();
    net.send('room', {}, 'ana');
    expect(relay.sent.at(-1)).toEqual(['room', 'ana']);
    relay.set('ana', false);
    expect(leave.mock.calls).toEqual([['ana']]);
  });
});

describe('Retardo de dibujo', () => {
  it('crece si las posiciones llegan espaciadas y queda en el mínimo si llegan seguido', () => {
    const run = (every: number) => {
      let clock = 0;
      const c = new ClientController('yo', () => {}, { now: () => clock });
      c.receive('room', { matchId: 1, seq: 1, phase: 'play', holeIdx: 0, holeOrder: [0], settings: { courseId: 'valle' }, players: [], remainingMs: 1 } as unknown as RoomState);
      let sent = 0;
      for (let i = 1; i <= 400; i++) {
        clock = i * 50;
        if (i % every) continue;
        while (sent < i) c.receive('snap', { m: 1, h: 0, t: ++sent * 0.05, b: [] } as Snap);
      }
      return clock / 1000 - c.renderTime();
    };
    expect(run(1)).toBeCloseTo(0.11, 1);
    expect(run(4)).toBeGreaterThan(0.2);
    expect(run(4)).toBeLessThan(0.6);
  });
});
