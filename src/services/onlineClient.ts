import { EloDeltaSummary, OnlinePlayerSummary } from '../types/chess';
import { ExoticPieceMap } from '../../shared/fairyPieces';
import { getStoredToken } from './authClient';

export interface ServerRoomPayload {
  type: string;
  roomCode?: string;
  rated?: boolean;
  variant?: string;
  fen?: string;
  exoticPieces?: ExoticPieceMap;
  pgn?: string;
  turn?: 'w' | 'b';
  yourColor?: 'w' | 'b' | null;
  isSpectator?: boolean;
  spectatorCount?: number;
  checkCounts?: { w: number; b: number };
  clocks?: { w: number; b: number };
  timeControl?: { id: string; label: string; initialSeconds: number; incrementSeconds: number };
  players?: {
    w: OnlinePlayerSummary | null;
    b: OnlinePlayerSummary | null;
  };
  status?: 'waiting' | 'playing' | 'ended';
  result?: '1-0' | '0-1' | '1/2-1/2' | '*' | null;
  reason?: string | null;
  drawOfferedBy?: 'w' | 'b' | null;
  eloUpdates?: { w: EloDeltaSummary; b: EloDeltaSummary } | null;
  lastMove?: { from: string; to: string; san: string; promotion?: string; flags?: string; captured?: string };
  message?: string;
  senderColor?: 'w' | 'b';
  senderName?: string;
  senderRole?: string | null;
  senderTitle?: string | null;
  text?: string;
  ts?: number;
  by?: 'w' | 'b';
  editNotice?: string;
  actorName?: string;
  actorTitle?: string | null;
  actorRole?: string | null;
  powersSuppressed?: boolean;
  godPowerLock?: import('../../shared/roles').PowerLockState;
  earnedSlayerTitle?: {
    winnerColor: 'w' | 'b';
    title: string;
    icon: string;
    newlyEarned: boolean;
  };
}

type MessageListener = (msg: ServerRoomPayload) => void;

class OnlineClient {
  private ws: WebSocket | null = null;
  private listeners = new Set<MessageListener>();
  private heartbeatTimer: number | null = null;

  private startHeartbeat() {
    this.stopHeartbeat();
    this.heartbeatTimer = window.setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'ping' }));
      }
    }, 25_000);
  }

  private stopHeartbeat() {
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  connect(): Promise<void> {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      return Promise.resolve();
    }
    if (this.ws && this.ws.readyState === WebSocket.CONNECTING) {
      return new Promise((resolve, reject) => {
        const onOpen = () => {
          cleanup();
          resolve();
        };
        const onErr = () => {
          cleanup();
          reject(new Error('Failed to connect to multiplayer server'));
        };
        const cleanup = () => {
          this.ws?.removeEventListener('open', onOpen);
          this.ws?.removeEventListener('error', onErr);
        };
        this.ws?.addEventListener('open', onOpen);
        this.ws?.addEventListener('error', onErr);
      });
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const token = getStoredToken();
    const qs = token ? `?token=${encodeURIComponent(token)}` : '';
    const wsUrl = `${protocol}//${window.location.host}/ws${qs}`;

    return new Promise((resolve, reject) => {
      const ws = new WebSocket(wsUrl);
      this.ws = ws;

      ws.onopen = () => {
        this.startHeartbeat();
        resolve();
      };
      ws.onerror = () => {
        this.stopHeartbeat();
        if (this.ws === ws) this.ws = null;
        reject(new Error('Multiplayer server unreachable. Start the Node server to play online.'));
      };
      ws.onmessage = (event) => {
        try {
          const parsed = JSON.parse(event.data) as ServerRoomPayload;
          if (parsed.type === 'pong') return;
          for (const listener of this.listeners) {
            listener(parsed);
          }
        } catch {
          // ignore malformed messages
        }
      };
      ws.onclose = () => {
        this.stopHeartbeat();
        if (this.ws === ws) this.ws = null;
        for (const listener of this.listeners) {
          listener({ type: 'disconnected' });
        }
      };
    });
  }

  subscribe(fn: MessageListener): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  identify(token: string | null) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'auth_identify', token }));
    }
  }

  async send(payload: Record<string, unknown>) {
    if (this.ws && this.ws.readyState >= WebSocket.CLOSING) {
      this.ws = null;
    }
    await this.connect();
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      throw new Error('Not connected to multiplayer server.');
    }
    const token = getStoredToken();
    this.ws.send(JSON.stringify({ ...payload, token }));
  }

  disconnect() {
    this.stopHeartbeat();
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}

export const onlineClient = new OnlineClient();
