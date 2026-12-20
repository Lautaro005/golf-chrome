// Cliente MQTT 3.1.1 mínimo sobre WebSocket: entra como anónimo, se suscribe a un tema y
// publica sin confirmación (QoS 0). Es todo lo que necesita `RelayTransport`.

const CONNECT = 0x10;
const PUBLISH = 0x30;
const SUBSCRIBE = 0x82;
const CONNACK_TYPE = 2;
const PUBLISH_TYPE = 3;
const SUBACK_TYPE = 9;
const KEEPALIVE_S = 30;

const enc = new TextEncoder();
const dec = new TextDecoder();

function concat(...parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

function str(s: string): Uint8Array {
  const b = enc.encode(s);
  return concat(new Uint8Array([b.length >> 8, b.length & 255]), b);
}

/** Arma un paquete: cabecera, largo (de 1 a 4 bytes) y cuerpo. */
export function packet(head: number, body: Uint8Array): Uint8Array<ArrayBuffer> {
  const len: number[] = [];
  let n = body.length;
  do {
    const b = n % 128;
    n = Math.floor(n / 128);
    len.push(n ? b | 128 : b);
  } while (n);
  return concat(new Uint8Array([head, ...len]), body);
}

/** Separa los paquetes completos que haya en `buf`; `rest` es lo que todavía no terminó de llegar. */
export function unpack(buf: Uint8Array): { packets: { type: number; flags: number; body: Uint8Array }[]; rest: Uint8Array } {
  const packets: { type: number; flags: number; body: Uint8Array }[] = [];
  let at = 0;
  for (;;) {
    let i = at + 1;
    let len = 0;
    let mul = 1;
    let b = 128;
    while (b & 128 && i < buf.length && i < at + 5) {
      b = buf[i++];
      len += (b & 127) * mul;
      mul *= 128;
    }
    if (b & 128 || i + len > buf.length) return { packets, rest: buf.slice(at) };
    packets.push({ type: buf[at] >> 4, flags: buf[at] & 15, body: buf.subarray(i, i + len) });
    at = i + len;
  }
}

export interface MqttHandlers {
  /** Ya está suscripto: lo que se publique desde ahora llega. */
  onReady: () => void;
  onMessage: (payload: Uint8Array) => void;
  onClose: () => void;
}

export class MqttClient {
  ready = false;
  private ws: WebSocket;
  private buf: Uint8Array = new Uint8Array(0);

  constructor(url: string, clientId: string, private topic: string, private h: MqttHandlers) {
    this.ws = new WebSocket(url, 'mqtt');
    this.ws.binaryType = 'arraybuffer';
    this.ws.onopen = () => this.ws.send(packet(CONNECT, concat(str('MQTT'), new Uint8Array([4, 2, 0, KEEPALIVE_S]), str(clientId))));
    this.ws.onmessage = (ev) => this.read(new Uint8Array(ev.data as ArrayBuffer));
    this.ws.onclose = () => {
      this.ready = false;
      h.onClose();
    };
  }

  private read(chunk: Uint8Array) {
    const { packets, rest } = unpack(this.buf.length ? concat(this.buf, chunk) : chunk);
    this.buf = rest;
    for (const { type, flags, body } of packets) {
      if (type === CONNACK_TYPE) {
        if (body[1] === 0) this.ws.send(packet(SUBSCRIBE, concat(new Uint8Array([0, 1]), str(this.topic), new Uint8Array([0]))));
        else this.ws.close();
      } else if (type === SUBACK_TYPE) {
        if (body[2] > 2) {
          this.ws.close();
          continue;
        }
        this.ready = true;
        this.h.onReady();
      } else if (type === PUBLISH_TYPE) {
        const end = 2 + (body[0] << 8) + body[1];
        if (dec.decode(body.subarray(2, end)) === this.topic) this.h.onMessage(body.slice(flags & 6 ? end + 2 : end));
      }
    }
  }

  publish(payload: Uint8Array) {
    if (this.ready && this.ws.readyState === WebSocket.OPEN) this.ws.send(packet(PUBLISH, concat(str(this.topic), payload)));
  }

  close() {
    this.ws.close();
  }
}
