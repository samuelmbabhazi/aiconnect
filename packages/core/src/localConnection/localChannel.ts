// One socket between the page and the TensorPass app on the phone's loopback. Any app on the phone can listen on
// a port of LOCAL_PORTS (localPorts.ts) before TensorPass does, so the page takes the app at its word only once
// it proves it holds the session's keys. The page opens each socket with a challenge of its own, and the app's
// first frame is its hello in clear JSON,
// `{ "type": "hello", "key": <its public key>, "version": 2, "proof", "originProof": 1 }`, whose proof signs that
// challenge and the port with a key only the session's two sides derive (frameCipher.ts), and whose `originProof`
// says the app checks the page's proof of the site's origin, without which the page closes the socket. The page
// then sends its first sealed frame, `{ ready: true }` with that proof (originBinding.ts), which proves the page to
// the app in turn, and the socket is ready once the app answers with its own. An app that sends `alive` events for
// the requests it works on says so in that answer, `{ ready: true, liveness: 1 }`, sealed where no other app can
// forge it, and the wallet then limits how long a request waits in silence (requestLiveness.ts). Each side numbers
// its sealed frames from 1, and the page closes the socket on a frame that fails to open or whose number is not one
// more than the last.
// Sealing and opening are asynchronous, so the channel chains them: frames leave and arrive in their order.
// The page tries the ports one at a time and keeps the first whose app completes this handshake in time, so
// another app holding a port, silent or answering, only makes the page move on to the next port.

import {
  CHALLENGE_BYTES, deriveConnectionKeys, helloProven, openFrame, publicPointOf, randomBytes, sealFrame, toBase64url,
} from './frameCipher.ts';
import { LOCAL_CONNECT_SOURCES, LOCAL_PORTS } from './localPorts.ts';
import type { LocalSession } from './localSession.ts';
import { ORIGIN_PROOF_VERSION } from './originBinding.ts';
import type { ReadyFrame } from './originBinding.ts';

// How long the handshake may take, counted from the socket's opening, or from the moment the browser says the
// site may reach the loopback when that comes first. Before that, Chrome may hold the opening while it asks the
// visitor whether the site may reach apps on this device, which has no limit of its own.
const HANDSHAKE_WAIT_MS = 5_000;
const PROTOCOL_VERSION = 2;

export type SocketFactory = (url: string) => WebSocket;

export interface ChannelEvents {
  onMessage(message: unknown): void;
  // Called once, when a channel that was ready closes for any reason.
  onClose(channel: LocalChannel): void;
}

// The page's ready frame for a socket whose app proved itself with the public key `appPoint`.
export type ReadyFrameOf = (appPoint: Uint8Array<ArrayBuffer>) => Promise<ReadyFrame>;

// What a page needs to open a channel to the app: its session, the channel's events, how it reaches the ports, and
// its ready frame.
export interface ChannelRequest {
  session: LocalSession;
  events: ChannelEvents;
  opener: ChannelOpener;
  readyFrame: ReadyFrameOf;
}

// How the page reaches the app's ports: it opens a socket, and learns when the browser lets the site reach the
// loopback, from a listener that the returned function stops.
export interface ChannelOpener {
  openSocket: SocketFactory;
  whenGranted(listener: () => void): () => void;
}

interface ChannelSetup {
  socket: WebSocket;
  session: LocalSession;
  port: number;
  challenge: Uint8Array<ArrayBuffer>;
  events: ChannelEvents;
  readyFrame: ReadyFrameOf;
}

interface PortAttempt extends ChannelRequest {
  port: number;
  source: string;
}

interface AppHello {
  point: Uint8Array<ArrayBuffer>;
  proof: string;
}

// `hello` until the app's hello is proven, `confirming` until the app answers the page's ready frame, then `open`
// until the socket closes.
type Phase = 'hello' | 'confirming' | 'open' | 'closed';

function localSocketUrl(source: string, session: Pick<LocalSession, 'id'>, challenge: Uint8Array): string {
  return `${source}/tensorpass?session=${session.id}&challenge=${toBase64url(challenge)}`;
}

// The app's hello, or null for anything else, a hello that does not declare the origin proof included.
function appHelloOf(text: unknown): AppHello | null {
  if (typeof text !== 'string') {
    return null;
  }
  try {
    const hello = JSON.parse(text) as
      { type?: unknown; key?: unknown; version?: unknown; proof?: unknown; originProof?: unknown } | null;
    if (hello?.type !== 'hello') {
      return null;
    }
    const point = publicPointOf(hello.key);
    const current = hello.version === PROTOCOL_VERSION && hello.originProof === ORIGIN_PROOF_VERSION;
    return point && current && typeof hello.proof === 'string' ? { point, proof: hello.proof } : null;
  } catch {
    return null;
  }
}

function isReady(message: unknown): boolean {
  return (message as { ready?: unknown } | null)?.ready === true;
}

// The version of the liveness events an app declares in its ready frame.
const LIVENESS_VERSION = 1;

export class LocalChannel {
  // Resolves true once the handshake is complete, false when the socket ends before.
  readonly ready: Promise<boolean>;
  private readonly setup: ChannelSetup;
  private phase: Phase = 'hello';
  private key: CryptoKey | null = null;
  private sent = 0;
  private received = 0;
  private sending: Promise<void> = Promise.resolve();
  private receiving: Promise<void> = Promise.resolve();
  private settleReady: (ready: boolean) => void = () => undefined;
  private handshakeTimer: ReturnType<typeof setTimeout> | undefined;
  private appLiveness = false;

  constructor(setup: ChannelSetup) {
    this.setup = setup;
    this.ready = new Promise((resolve) => {
      this.settleReady = resolve;
    });
    const { socket } = setup;
    socket.addEventListener('open', () => this.limitHandshake());
    socket.addEventListener('message', (event: MessageEvent) => {
      this.receiving = this.receiving.then(() => this.receive(event.data));
    });
    socket.addEventListener('close', () => this.close());
    socket.addEventListener('error', () => this.close());
  }

  /** Starts the handshake's time limit, once: the socket opened, or no prompt of the browser holds it. */
  limitHandshake(): void {
    if (this.handshakeTimer === undefined && (this.phase === 'hello' || this.phase === 'confirming')) {
      this.handshakeTimer = setTimeout(() => this.close(), HANDSHAKE_WAIT_MS);
    }
  }

  /** Whether the app's sealed ready frame declared that it sends `alive` events for the requests it works on. */
  get liveness(): boolean {
    return this.appLiveness;
  }

  /** Seals and sends a message of the window protocol, after every message sent before it. */
  send(message: unknown): void {
    if (this.phase === 'open') {
      this.seal(message);
    }
  }

  /** Closes the socket once the frames sealed before have left. */
  end(): void {
    void this.sending.then(() => this.close());
  }

  close(): void {
    if (this.phase === 'closed') {
      return;
    }
    const wasOpen = this.phase === 'open';
    this.phase = 'closed';
    clearTimeout(this.handshakeTimer);
    this.setup.socket.close();
    this.settleReady(false);
    if (wasOpen) {
      this.setup.events.onClose(this);
    }
  }

  private seal(message: unknown): void {
    const key = this.key;
    if (!key) {
      return;
    }
    this.sending = this.sending.then(async () => {
      const text = await sealFrame(key, { seq: ++this.sent, message });
      if (this.phase !== 'closed') {
        this.setup.socket.send(text);
      }
    }).catch(() => this.close());
  }

  private async receive(data: unknown): Promise<void> {
    if (this.phase === 'closed') {
      return;
    }
    try {
      if (this.phase === 'hello') {
        await this.greet(data);
        return;
      }
      const frame = await openFrame(this.key!, String(data));
      if (frame.seq !== this.received + 1) {
        throw new Error('A frame came out of order');
      }
      this.received = frame.seq;
      if (this.phase === 'confirming') {
        this.confirm(frame.message);
      } else if (this.phase === 'open') {
        this.setup.events.onMessage(frame.message);
      }
    } catch {
      this.close();
    }
  }

  // Checks the app's hello against this socket's challenge and port, then proves the page in return.
  private async greet(data: unknown): Promise<void> {
    const hello = appHelloOf(data);
    if (!hello) {
      throw new Error('The first frame is not the app\'s hello');
    }
    const { session, challenge, port } = this.setup;
    const keys = await deriveConnectionKeys(session.privateKey, hello.point, session.idBytes);
    if (!await helloProven(keys.hello, challenge, port, hello.proof)) {
      throw new Error('The hello does not prove the session\'s keys');
    }
    const ready = await this.setup.readyFrame(hello.point);
    if (this.phase === 'hello') {
      this.key = keys.frame;
      this.phase = 'confirming';
      this.seal(ready);
    }
  }

  private confirm(message: unknown): void {
    if (!isReady(message)) {
      throw new Error('The app\'s first sealed frame is not its answer to the page\'s');
    }
    clearTimeout(this.handshakeTimer);
    this.appLiveness = (message as { liveness?: unknown }).liveness === LIVENESS_VERSION;
    this.phase = 'open';
    this.settleReady(true);
  }
}

// The channel of one port, ready or not, with the handshake's time limit started once no prompt holds it.
async function tryPort(attempt: PortAttempt): Promise<LocalChannel | null> {
  const { port, source, session, events, opener, readyFrame } = attempt;
  const challenge = randomBytes(CHALLENGE_BYTES);
  let socket: WebSocket;
  try {
    socket = opener.openSocket(localSocketUrl(source, session, challenge));
  } catch {
    return null;
  }
  const channel = new LocalChannel({ socket, session, port, challenge, events, readyFrame });
  const stopWaiting = opener.whenGranted(() => channel.limitHandshake());
  const ready = await channel.ready;
  stopWaiting();
  return ready ? channel : null;
}

/** The channel of the first port whose app proves this session, or null when none does. */
export async function openChannel(request: ChannelRequest): Promise<LocalChannel | null> {
  for (const [index, port] of LOCAL_PORTS.entries()) {
    const channel = await tryPort({ ...request, port, source: LOCAL_CONNECT_SOURCES[index] });
    if (channel) {
      return channel;
    }
  }
  return null;
}
