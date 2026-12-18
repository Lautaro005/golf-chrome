import { describe, expect, it, beforeAll } from 'vitest';
import { loadRapier } from '../src/game/sim/rapier';
import { MemoryHub } from '../src/net/transport';
import { Session } from '../src/net/session';
import { RULES, PHYS } from '../src/game/constants';
import { groundY, surfaceAt } from '../src/game/levels/layout';
import { getCourse } from '../src/game/levels/courses';
import { recommendedTime } from '../src/game/match/scoring';

beforeAll(async () => {
  await loadRapier();
});

async function setup(n = 2, settings: Record<string, unknown> = {}) {
  let clock = 1000;
  const now = () => clock;
  const hub = new MemoryHub();
  const host = await Session.create({
    mode: 'offline', role: 'host', code: 'GOLF-TEST', manual: true, now,
    transport: hub.connect('host'),
    profile: { name: 'Ana', ball: 'oro' },
    settings: { courseId: 'valle', holeCount: 9, order: 'seq', timeLimit: 90, collisions: true, maxPlayers: 8, ...settings } as any,
  });
  const clients: Session[] = [];
  for (let i = 0; i < n; i++) {
    clients.push(
      await Session.create({
        mode: 'offline', role: 'client', code: 'GOLF-TEST', manual: true, now,
        transport: hub.connect('c' + i),
        profile: { name: i === 0 ? 'Ana' : 'Beto', ball: 'neon' },
      }),
    );
  }
  const flush = async () => {
    for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 0));
  };
  const advance = async (ms: number, stepMs = 50) => {
    for (let t = 0; t < ms; t += stepMs) {
      clock += stepMs;
      host.pump();
      clients.forEach((c) => c.pump());
      await flush();
    }
  };
  // conexión inicial: el host anuncia, los clientes saludan
  host.pump();
  clients.forEach((c) => c.pump());
  await flush();
  await advance(200);
  return { host, clients, advance, flush, hub, setClock: (v: number) => (clock = v), now };
}

describe('Partida (host + clientes)', () => {
  it('los clientes se unen, nombres únicos, slots distintos', async () => {
    const { host, clients } = await setup(2);
    const room = host.client.room!;
    expect(room.players.map((p) => p.name).sort()).toEqual(['Ana', 'Ana 2', 'Beto']);
    expect(new Set(room.players.map((p) => p.slot)).size).toBe(3);
    for (const c of clients) {
      expect(c.client.room?.players.length).toBe(3);
      expect(c.client.me).toBeTruthy();
      expect(c.hostId).toBe(host.transport.selfId);
    }
  });

  it('flujo completo: intro → juego → tiempo agotado → resultados → siguiente hoyo', async () => {
    const { host, clients, advance } = await setup(1, { timeLimit: 30 });
    host.host!.startMatch();
    await advance(100);
    expect(clients[0].client.room!.phase).toBe('intro');
    expect(clients[0].client.hole).toBeTruthy();
    await advance(RULES.introMs + 200);
    expect(clients[0].client.room!.phase).toBe('play');

    // el invitado tira: suma un golpe y la pelota se mueve
    const layout = clients[0].client.hole!.layout;
    const dir = { x: layout.cup.x - layout.start.x, z: layout.cup.z - layout.start.z };
    clients[0].client.swing(dir.x, dir.z, 0.2);
    await advance(200);
    const me = clients[0].client.me!;
    expect(clients[0].client.room!.cur[me.id].strokes).toBe(1);
    const t = clients[0].client.renderTime();
    expect(clients[0].client.ballAt(me.slot, t)).toBeTruthy();

    // se acaba el tiempo
    await advance(31000, 100);
    const room = clients[0].client.room!;
    expect(room.phase).toBe('results');
    const par = getCourse('valle').holes[room.holeOrder[0]].par;
    for (const p of room.players) {
      const s = room.scores[p.id][0]!;
      expect(s).toBeGreaterThanOrEqual(par + RULES.timeoutPenalty);
      expect(room.cur[p.id].end).toBe('timeout');
    }
    await advance(RULES.resultsMs + 200);
    const r2 = clients[0].client.room!;
    if (r2.holeOrder.length > 1) {
      expect(r2.phase).toBe('intro');
      expect(r2.holeIdx).toBe(1);
      // al empezar un hoyo nuevo nadie está terminado (nadie espectea)
      for (const p of r2.players) expect(r2.cur[p.id].done).toBe(false);
    } else {
      expect(r2.phase).toBe('final');
    }
  });

  it('el tiempo por hoyo es exactamente el elegido, también en los hoyos largos', async () => {
    const { host, clients, advance } = await setup(1, { courseId: 'cumbres', timeLimit: 90 });
    host.host!.startMatch();
    await advance(RULES.introMs + 100);
    expect(getCourse('cumbres').holes[0].par).toBe(7);
    expect(clients[0].client.room!.phase).toBe('play');
    const rem = clients[0].client.phaseRemainingMs();
    expect(rem).toBeLessThanOrEqual(90_000);
    expect(rem).toBeGreaterThan(88_000);
    // la sala sólo recomienda más tiempo, no lo cambia
    expect(recommendedTime(7)).toBe(135);
    expect(recommendedTime(4)).toBe(90);
  });

  it('embocar marca al jugador como terminado (espectador) y el hoyo termina cuando todos terminan', async () => {
    const { host, clients, advance } = await setup(1);
    host.host!.startMatch();
    await advance(RULES.introMs + 300);
    const sim = host.host!.debug.sim!;
    const layout = sim.layout;
    const cup = layout.cup;
    // ubicar cada pelota cerca del hoyo, sobre piso normal (el hoyo puede estar en un cuenco)
    const place = (id: string) => {
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
        const x = cup.x + Math.cos(a) * 0.9;
        const z = cup.z + Math.sin(a) * 0.9;
        const g = groundY(layout, x, z);
        const cell = surfaceAt(layout, x, z);
        if (g !== null && cell && cell.surface !== 'wall' && cell.surface !== 'water' && Math.abs(g - cup.y) < 0.35) {
          sim.placeBall(id, x, g + PHYS.ballRadius, z);
          return { dx: cup.x - x, dz: cup.z - z };
        }
      }
      throw new Error('sin lugar cerca del hoyo');
    };
    const hostId = host.transport.selfId;
    const guestId = clients[0].transport.selfId;
    const d1 = place(hostId);
    await advance(400);
    host.client.swing(d1.dx, d1.dz, 0.28);
    await advance(3000);
    let room = clients[0].client.room!;
    expect(room.cur[hostId].holed).toBe(true);
    expect(room.cur[hostId].done).toBe(true);
    expect(room.phase).toBe('play'); // el invitado sigue jugando
    const d2 = place(guestId);
    await advance(400);
    clients[0].client.swing(d2.dx, d2.dz, 0.28);
    await advance(3000);
    room = clients[0].client.room!;
    expect(room.cur[guestId].holed).toBe(true);
    expect(room.phase).toBe('results');
    expect(room.scores[hostId][0]).toBe(1);
  });

  it('reiniciar (R) devuelve la pelota a la última posición segura y suma +1', async () => {
    const { host, clients, advance } = await setup(1);
    host.host!.startMatch();
    await advance(RULES.introMs + 300);
    const sim = host.host!.debug.sim!;
    const id = clients[0].transport.selfId;
    const tee = sim.snapshot(id)!;
    clients[0].client.swing(0, -1, 0.15);
    await advance(150);
    clients[0].client.reset(); // todavía rodando: vuelve al tee
    await advance(200);
    const room = clients[0].client.room!;
    expect(room.cur[id].strokes).toBe(1 + RULES.resetPenalty);
    const now = sim.snapshot(id)!;
    expect(Math.hypot(now.x - tee.x, now.z - tee.z)).toBeLessThan(0.05);
  });

  it('caer al vacío no suma golpes y la pelota vuelve a su lugar', async () => {
    const { host, clients, advance } = await setup(1);
    host.host!.startMatch();
    await advance(RULES.introMs + 300);
    const sim = host.host!.debug.sim!;
    const id = clients[0].transport.selfId;
    const tee = sim.snapshot(id)!;
    sim.placeBall(id, -20, tee.y, tee.z, false); // fuera del mapa: cae
    await advance(PHYS.oobDelay * 1000 + 600);
    const room = clients[0].client.room!;
    expect(room.cur[id].strokes).toBe(0);
    const now = sim.snapshot(id)!;
    expect(now.status).toBe('rest');
    expect(Math.hypot(now.x - tee.x, now.z - tee.z)).toBeLessThan(0.05);
  });

  it('rechaza tiros inválidos o fuera de turno de fase', async () => {
    const { host, clients, advance } = await setup(1);
    const id = clients[0].transport.selfId;
    clients[0].client.swing(1, 0, 1); // en lobby
    await advance(100);
    expect(host.client.room!.cur[id]).toBeUndefined();
    host.host!.startMatch();
    await advance(200);
    clients[0].client.swing(1, 0, 1); // en intro
    await advance(100);
    expect(host.client.room!.cur[id].strokes).toBe(0);
    await advance(RULES.introMs);
    clients[0].client.send('swing', { dx: NaN, dz: 0, p: 1 });
    await advance(100);
    expect(host.client.room!.cur[id].strokes).toBe(0);
    clients[0].client.swing(1, 0, 5); // potencia se recorta a 1
    await advance(100);
    expect(host.client.room!.cur[id].strokes).toBe(1);
    clients[0].client.swing(1, 0, 0.5); // todavía en movimiento → ignorado
    await advance(100);
    expect(host.client.room!.cur[id].strokes).toBe(1);
  });

  it('un jugador que entra tarde juega el hoyo actual y recibe penalidad en los anteriores', async () => {
    const { host, advance, hub } = await setup(1, { timeLimit: 30 });
    host.host!.startMatch();
    await advance(RULES.introMs + 31000 + RULES.resultsMs + 500, 100);
    const late = await Session.create({
      mode: 'offline', role: 'client', code: 'GOLF-TEST', manual: true,
      now: () => 0, transport: hub.connect('late'), profile: { name: 'Caro', ball: 'galaxia' },
    });
    for (let i = 0; i < 5; i++) {
      late.pump();
      await advance(100);
    }
    const room = host.client.room!;
    const p = room.players.find((x) => x.name === 'Caro')!;
    expect(p).toBeTruthy();
    if (room.holeOrder.length > 1) {
      expect(room.scores[p.id][0]).toBeGreaterThan(0);
      expect(room.cur[p.id].done).toBe(false);
    }
  });

  it('si el host pierde de vista a un jugador (pestaña dormida), vuelve a entrar y conserva sus puntajes', async () => {
    const { host, clients, advance } = await setup(1, { timeLimit: 30 });
    host.host!.startMatch();
    await advance(RULES.introMs + 31000 + RULES.resultsMs + 500, 100);
    const id = clients[0].client.selfId;
    const before = host.client.room!.scores[id][0];
    expect(before).toBeGreaterThan(0);
    host.host!.peerLeft(id); // como si el latido se hubiera cortado
    expect(host.host!.debug.players.has(id)).toBe(false);
    await advance(2500, 100); // el cliente vuelve a saludar solo
    const room = host.client.room!;
    expect(room.players.some((p) => p.id === id)).toBe(true);
    expect(room.scores[id][0]).toBe(before);
    expect(clients[0].ended).toBe(null);
  });

  it('si el host se va, los clientes terminan la sesión', async () => {
    const { host, clients, flush } = await setup(1);
    let reason = '';
    clients[0].onEnd((r) => (reason = r));
    host.end('left');
    await new Promise((r) => setTimeout(r, 250));
    await flush();
    expect(reason).toBe('host-left');
  });

  it('sala llena: rechaza al jugador extra', async () => {
    const { advance, hub } = await setup(1, { maxPlayers: 2 });
    let reason = '';
    const extra = await Session.create({
      mode: 'offline', role: 'client', code: 'GOLF-TEST', manual: true,
      transport: hub.connect('extra'), profile: { name: 'Dani', ball: 'playa' },
    });
    extra.onEnd((r) => (reason = r));
    extra.pump();
    await advance(300);
    expect(reason).toBe('full');
  });
});
