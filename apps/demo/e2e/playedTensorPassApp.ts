// The TensorPass app's side of the local connection on Android (android/LOCAL_CONNECTION.md of AI Wallet),
// played in Node for the demo's end to end tests: it reads the hand over's intent address, listens on the
// phone's loopback, accepts the WebSocket handshake of the session only from the page's own origin and with a
// challenge, greets the page with its public key and the proof of the challenge on its port, waits for the page's
// ready frame and answers it once it proves the page's origin, opens the page's sealed frames and answers the
// wallet's window protocol. A hand over that names no origin binding the app keeps gets a landing: the site's home
// page with the session and a one time code in its fragment, which the test opens in the browser as the app
// does, and whose page proves the code and gives the binding the app then keeps. Its cryptography uses
// node:crypto's own ECDH, HKDF, HMAC and AES-GCM, apart from the SDK's WebCrypto code it tests.
// With liveness, the app declares `liveness: 1` in its sealed ready answer, sends `alive` for a request as soon as
// it accepts it, and sends it again for every running request each time the test calls keepAlive, which the test
// does after it moves the page's clock 15 seconds on, as the app does every 15 seconds. A frozen app answers no
// later request, as an app the system stopped while its socket stays open.
// PlayedSquatter plays another app of the phone that holds a port before TensorPass and greets every page.

import {
  createCipheriv, createDecipheriv, createECDH, createHash, createHmac, hkdfSync, randomBytes,
} from 'node:crypto';
import { createServer } from 'node:http';
import type { IncomingMessage, Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Duplex } from 'node:stream';

const INTENT = /^intent:\/\/tensorpass\.app\/open\?(.+)#Intent;scheme=https;package=app\.tensorpass\.aiwallet;end$/;
const WEBSOCKET_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const FRAME_INFO = 'tensorpass local connection v1';
const HELLO_INFO = 'tensorpass local connection v2 hello';
const ORIGIN_INFO = 'tensorpass local connection v2 origin';
const CHALLENGE_BYTES = 16;
const TEXT = 0x1;
const CLOSE = 0x8;

export interface HandOver {
  url: string;
  session: string;
  key: string;
  binding: string | null;
}

// The page's first sealed frame.
interface ReadyFrame {
  ready?: unknown;
  binding?: unknown;
  proof?: unknown;
  secret?: unknown;
}

export interface PlayedRequest {
  id: string;
  method: string;
  params?: unknown;
}

// The events the app answers a request with, in order, each sent once the previous promise settles.
export type RequestPlay = (request: PlayedRequest) => AsyncIterable<object>;

// Whether the app declares the liveness events, and the origin bindings it keeps from an earlier hand over.
export interface PlayedOptions {
  liveness?: boolean;
  bindings?: Map<string, Buffer>;
}

export function handOverOf(address: string): HandOver {
  const query = new URLSearchParams(INTENT.exec(address)?.[1] ?? '');
  return {
    url: query.get('url') ?? '', session: query.get('session') ?? '', key: query.get('key') ?? '',
    binding: query.get('binding'),
  };
}

// The answer that opens a socket whose handshake is `request`.
function switchProtocols(request: IncomingMessage, socket: Duplex): void {
  const accept = createHash('sha1').update(`${request.headers['sec-websocket-key']}${WEBSOCKET_GUID}`)
    .digest('base64');
  socket.write(['HTTP/1.1 101 Switching Protocols', 'Upgrade: websocket', 'Connection: Upgrade',
    `Sec-WebSocket-Accept: ${accept}`, '', ''].join('\r\n'));
}

function textFrame(text: string): Buffer {
  const payload = Buffer.from(text);
  if (payload.length < 126) {
    return Buffer.concat([Buffer.from([0x80 | TEXT, payload.length]), payload]);
  }
  const header = Buffer.alloc(payload.length < 65_536 ? 4 : 10);
  header[0] = 0x80 | TEXT;
  if (header.length === 4) {
    header[1] = 126;
    header.writeUInt16BE(payload.length, 2);
  } else {
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(payload.length), 2);
  }
  return Buffer.concat([header, payload]);
}

// The first whole frame of what the browser sent, unmasked, and what follows it; null until it is whole.
function takeFrame(buffer: Buffer): { opcode: number; payload: Buffer; rest: Buffer } | null {
  if (buffer.length < 2) {
    return null;
  }
  let length = buffer[1] & 0x7f;
  let offset = 2;
  if (length === 126) {
    length = buffer.length >= 4 ? buffer.readUInt16BE(2) : Infinity;
    offset = 4;
  } else if (length === 127) {
    length = buffer.length >= 10 ? Number(buffer.readBigUInt64BE(2)) : Infinity;
    offset = 10;
  }
  const maskLength = buffer[1] & 0x80 ? 4 : 0;
  const start = offset + maskLength;
  if (buffer.length < start + length) {
    return null;
  }
  const mask = buffer.subarray(offset, start);
  const payload = Buffer.from(buffer.subarray(start, start + length));
  payload.forEach((byte, index) => {
    payload[index] = maskLength ? byte ^ mask[index % 4] : byte;
  });
  return { opcode: buffer[0] & 0x0f, payload, rest: buffer.subarray(start + length) };
}

export class PlayedTensorPassApp {
  // The Origin header of every handshake, accepted or refused.
  readonly origins: string[] = [];
  // Every message the page sent, opened.
  readonly received: unknown[] = [];
  // The origin bindings the app keeps, by id, which the next hand over's app is given.
  readonly bindings: Map<string, Buffer>;
  // The site's home page with the session and the code, which the app opens in the browser, for a hand over that
  // names no binding the app keeps.
  readonly landing: string | null;
  private code: Buffer | null;
  private readonly handOver: HandOver;
  private readonly play: RequestPlay;
  private readonly liveness: boolean;
  private readonly ecdh = createECDH('prime256v1');
  private readonly key: Buffer;
  private readonly helloKey: Buffer;
  private readonly server: Server;
  private socket: Duplex | null = null;
  private pending: Buffer = Buffer.alloc(0);
  private sent = 0;
  private read = 0;
  // Whether the page's ready frame came on the open socket.
  private confirmed = false;
  // The requests accepted and not answered yet, which keepAlive reaches.
  private readonly running = new Set<string>();
  private frozen = false;
  private readonly requestWaiters: (() => void)[] = [];
  private readonly closeWaiters: (() => void)[] = [];

  constructor(handOver: HandOver, play: RequestPlay, options: PlayedOptions = {}) {
    const { liveness = false, bindings = new Map<string, Buffer>() } = options;
    this.handOver = handOver;
    this.play = play;
    this.liveness = liveness;
    this.bindings = bindings;
    const bound = handOver.binding !== null && bindings.has(handOver.binding);
    this.code = bound ? null : randomBytes(32);
    const home = new URL('/', handOver.url);
    home.hash = `tensorpass-bind=${handOver.session}.${this.code?.toString('base64url')}`;
    this.landing = this.code ? home.href : null;
    this.ecdh.generateKeys();
    const secret = this.ecdh.computeSecret(Buffer.from(handOver.key, 'base64url'));
    const salt = Buffer.from(handOver.session, 'base64url');
    this.key = Buffer.from(hkdfSync('sha256', secret, salt, FRAME_INFO, 32));
    this.helloKey = Buffer.from(hkdfSync('sha256', secret, salt, HELLO_INFO, 32));
    this.server = createServer((_, response) => response.writeHead(404).end());
    this.server.on('upgrade', (request: IncomingMessage, socket: Duplex) => this.handshake(request, socket));
  }

  listen(port: number): Promise<void> {
    return new Promise((resolve) => this.server.listen(port, '127.0.0.1', resolve));
  }

  close(): Promise<void> {
    this.socket?.destroy();
    return new Promise((resolve) => this.server.close(() => resolve()));
  }

  // Closes the open socket, as the app closes the landing's once it kept the binding and closed its Custom Tab.
  endSocket(): void {
    this.socket?.destroy();
  }

  /** The first request of `method` the page sent. */
  async request(method: string): Promise<PlayedRequest> {
    for (;;) {
      const found = this.received.map((message) => (message as { request?: PlayedRequest }).request)
        .find((request) => request?.method === method);
      if (found) {
        return found;
      }
      await new Promise<void>((wake) => this.requestWaiters.push(wake));
    }
  }

  /** Resolves once the page closed the socket it holds. */
  closed(): Promise<void> {
    return this.socket ? new Promise((resolve) => this.closeWaiters.push(resolve)) : Promise.resolve();
  }

  /** Sends `alive` for every request the app works on, as the app does every 15 seconds. */
  keepAlive(): void {
    if (!this.frozen) {
      this.running.forEach((id) => this.send({ event: { id, kind: 'alive' } }));
    }
  }

  /** From now on the app answers no request it receives and sends no keepalive. */
  freeze(): void {
    this.frozen = true;
  }

  private handshake(request: IncomingMessage, socket: Duplex): void {
    const url = new URL(request.url ?? '/', 'http://127.0.0.1');
    const origin = request.headers.origin ?? '';
    this.origins.push(origin);
    const challenge = Buffer.from(url.searchParams.get('challenge') ?? '', 'base64url');
    const accepted = url.pathname === '/tensorpass' && url.searchParams.get('session') === this.handOver.session
      && origin === new URL(this.handOver.url).origin && challenge.length === CHALLENGE_BYTES && !this.socket;
    if (!accepted) {
      socket.end('HTTP/1.1 403 Forbidden\r\n\r\n');
      return;
    }
    switchProtocols(request, socket);
    this.socket = socket;
    this.sent = 0;
    this.read = 0;
    this.confirmed = false;
    socket.on('data', (chunk: Buffer) => this.receive(chunk));
    socket.on('close', () => {
      this.socket = null;
      this.closeWaiters.splice(0).forEach((wake) => wake());
    });
    socket.write(textFrame(JSON.stringify(this.hello(challenge))));
  }

  // The hello: the app's public key and the proof of the socket's challenge on the port it listens on.
  private hello(challenge: Buffer): object {
    const key = this.ecdh.getPublicKey().toString('base64url');
    const port = Buffer.alloc(2);
    port.writeUInt16BE((this.server.address() as AddressInfo).port);
    const proof = createHmac('sha256', this.helloKey).update(Buffer.concat([challenge, port])).digest('base64url');
    return { type: 'hello', key, version: 2, proof, originProof: 1 };
  }

  private receive(chunk: Buffer): void {
    this.pending = Buffer.concat([this.pending, chunk]);
    for (let frame = takeFrame(this.pending); frame; frame = takeFrame(this.pending)) {
      this.pending = frame.rest;
      if (frame.opcode === CLOSE) {
        this.socket?.end();
        return;
      }
      if (frame.opcode === TEXT) {
        this.take(this.open(frame.payload.toString()));
      }
    }
  }

  // The page's message, after its IV, its ciphertext, its tag and its number are checked.
  private open(text: string): unknown {
    const bytes = Buffer.from(text, 'base64url');
    const decipher = createDecipheriv('aes-256-gcm', this.key, bytes.subarray(0, 12));
    decipher.setAuthTag(bytes.subarray(bytes.length - 16));
    const plain = Buffer.concat([decipher.update(bytes.subarray(12, bytes.length - 16)), decipher.final()]);
    const frame = JSON.parse(plain.toString()) as { seq: number; message: unknown };
    if (frame.seq !== ++this.read) {
      throw new Error(`The page's frame ${frame.seq} came after ${this.read - 1}`);
    }
    this.received.push(frame.message);
    this.requestWaiters.splice(0).forEach((wake) => wake());
    return frame.message;
  }

  // The page's first frame is its ready frame, which the app answers with its own; requests follow.
  private take(message: unknown): void {
    if (this.confirmed) {
      void this.answer(message);
      return;
    }
    if (!this.originProven(message as ReadyFrame)) {
      this.socket?.end();
      return;
    }
    this.confirmed = true;
    this.send(this.liveness ? { ready: true, liveness: 1 } : { ready: true });
  }

  // Whether the ready frame proves the landing's code, whose binding the app then keeps, or a binding the app keeps,
  // for the session and the app's key.
  private originProven(ready: ReadyFrame): boolean {
    if (ready.ready !== true || typeof ready.binding !== 'string' || typeof ready.proof !== 'string') {
      return false;
    }
    const key = this.code ?? this.bindings.get(ready.binding);
    const signed = Buffer.concat([Buffer.from(ORIGIN_INFO), Buffer.from(this.handOver.session, 'base64url'),
      this.ecdh.getPublicKey()]);
    if (!key || createHmac('sha256', key).update(signed).digest('base64url') !== ready.proof) {
      return false;
    }
    if (this.code && typeof ready.secret === 'string') {
      this.bindings.set(ready.binding, Buffer.from(ready.secret, 'base64url'));
      this.code = null;
    }
    return true;
  }

  private async answer(message: unknown): Promise<void> {
    const request = (message as { request?: PlayedRequest }).request;
    if (!request || this.frozen) {
      return;
    }
    if (this.liveness) {
      this.running.add(request.id);
      this.send({ event: { id: request.id, kind: 'alive' } });
    }
    for await (const event of this.play(request)) {
      this.send({ event: { id: request.id, ...event } });
    }
    this.running.delete(request.id);
  }

  private send(message: object): void {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.key, iv);
    const plain = JSON.stringify({ seq: ++this.sent, message });
    const sealed = Buffer.concat([iv, cipher.update(plain), cipher.final(), cipher.getAuthTag()]);
    this.socket?.write(textFrame(sealed.toString('base64url')));
  }
}

// Another app of the phone that holds a port before TensorPass: it takes every handshake, greets the page with a key
// of its own and a proof it cannot make, then answers nothing.
export class PlayedSquatter {
  // The address of every socket a page opened to it.
  readonly reached: string[] = [];
  private readonly server: Server = createServer((_, response) => response.writeHead(404).end());
  private readonly sockets: Duplex[] = [];

  constructor() {
    this.server.on('upgrade', (request: IncomingMessage, socket: Duplex) => {
      this.reached.push(request.url ?? '');
      this.sockets.push(socket);
      switchProtocols(request, socket);
      const ecdh = createECDH('prime256v1');
      const hello = { type: 'hello', key: ecdh.generateKeys('base64url'), version: 2,
        proof: randomBytes(32).toString('base64url') };
      socket.write(textFrame(JSON.stringify(hello)));
    });
  }

  listen(port: number): Promise<void> {
    return new Promise((resolve) => this.server.listen(port, '127.0.0.1', resolve));
  }

  close(): Promise<void> {
    this.sockets.forEach((socket) => socket.destroy());
    return new Promise((resolve) => this.server.close(() => resolve()));
  }
}
