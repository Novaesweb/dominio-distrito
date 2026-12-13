import type {
  BuildingRotation,
  RemotePeer,
  RoomChatMessage,
  SaveDataV1,
  TaxRates,
} from '../types/game';

export type MultiplayerTransportMode = 'local' | 'ws';

export type MultiplayerActionPayload =
  | {
      kind: 'place';
      x: number;
      y: number;
      defId: string;
      uid: string;
      rotation: BuildingRotation;
      variantSeed: number;
    }
  | { kind: 'demolish'; x: number; y: number }
  | { kind: 'move'; uid: string; x: number; y: number }
  | { kind: 'rotate'; uid: string; delta: -1 | 1 }
  | {
      kind: 'upgrade';
      uid: string;
      startedAt: number;
      durationMs: number;
      targetLevel: number;
    }
  | { kind: 'tax'; sector: keyof TaxRates; rate: number }
  | { kind: 'sandbox'; enabled: boolean }
  | { kind: 'night'; enabled: boolean }
  | { kind: 'rename'; cityName: string };

export interface MultiplayerWireMessage {
  roomCode: string;
  senderId: string;
  type:
    | 'hello'
    | 'presence'
    | 'leave'
    | 'request_sync'
    | 'full_sync'
    | 'action'
    | 'chat';
  peer?: Omit<RemotePeer, 'lastSeen'>;
  action?: MultiplayerActionPayload;
  syncPayload?: {
    save: SaveDataV1;
    isNightMode: boolean;
  };
  chat?: RoomChatMessage;
}

export interface MultiplayerClientCallbacks {
  onStatusChange: (status: 'offline' | 'connecting' | 'connected', error?: string | null) => void;
  onMessage: (msg: MultiplayerWireMessage) => void;
}

const ROOM_PREFIXES = ['BRAS', 'NOVA', 'URBA', 'CIDA', 'SOLA', 'VALE', 'PORT', 'ALVO'];

export function generateRoomCode(): string {
  const prefix = ROOM_PREFIXES[Math.floor(Math.random() * ROOM_PREFIXES.length)];
  const num = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${num}`;
}

export const PLAYER_COLORS = [
  '#38bdf8', // Sky
  '#34d399', // Emerald
  '#fbbf24', // Amber
  '#f472b6', // Pink
  '#a78bfa', // Violet
  '#fb7185', // Rose
];

export function generatePlayerId(): string {
  return `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Cliente unificado de multiplayer cooperativo em tempo real.
 * - Modo 'local': BroadcastChannel nativo do navegador (sincronização instantânea entre abas/janelas sem servidor).
 * - Modo 'ws': WebSocket padrão compatível com `server/multiplayer-server.mjs` em rede local (LAN) ou internet.
 */
export class MultiplayerRoomClient {
  private transport: MultiplayerTransportMode = 'local';
  private roomCode: string | null = null;
  private localPlayerId: string;
  private callbacks: MultiplayerClientCallbacks;

  private channel: BroadcastChannel | null = null;
  private ws: WebSocket | null = null;
  private connected = false;

  constructor(localPlayerId: string, callbacks: MultiplayerClientCallbacks) {
    this.localPlayerId = localPlayerId;
    this.callbacks = callbacks;
  }

  connect(
    transport: MultiplayerTransportMode,
    roomCode: string,
    wsUrl: string,
    initialPeer: Omit<RemotePeer, 'lastSeen'>
  ): void {
    this.disconnect();
    this.transport = transport;
    this.roomCode = roomCode.trim().toUpperCase();

    if (transport === 'local') {
      if (typeof BroadcastChannel === 'undefined') {
        this.callbacks.onStatusChange(
          'offline',
          'BroadcastChannel não suportado neste navegador. Use o modo Servidor WebSocket.'
        );
        return;
      }
      this.channel = new BroadcastChannel(`dominio_dos_distritos_room_${this.roomCode}`);
      this.channel.onmessage = (ev: MessageEvent) => {
        const msg = ev.data as MultiplayerWireMessage | undefined;
        if (!msg || msg.senderId === this.localPlayerId) return;
        if (msg.roomCode !== this.roomCode) return;
        this.callbacks.onMessage(msg);
      };
      this.connected = true;
      this.callbacks.onStatusChange('connected', null);

      this.send({
        roomCode: this.roomCode,
        senderId: this.localPlayerId,
        type: 'hello',
        peer: initialPeer,
      });
      return;
    }

    // Modo WebSocket (LAN / Online)
    this.callbacks.onStatusChange('connecting', null);
    try {
      const normalizedUrl = wsUrl.trim() || 'ws://localhost:8787';
      const ws = new WebSocket(normalizedUrl);
      this.ws = ws;

      ws.onopen = () => {
        if (this.ws !== ws) return;
        this.connected = true;
        this.callbacks.onStatusChange('connected', null);
        ws.send(
          JSON.stringify({
            type: 'subscribe',
            roomCode: this.roomCode,
            senderId: this.localPlayerId,
            peer: initialPeer,
          })
        );
        this.send({
          roomCode: this.roomCode!,
          senderId: this.localPlayerId,
          type: 'hello',
          peer: initialPeer,
        });
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as MultiplayerWireMessage;
          if (!msg || msg.senderId === this.localPlayerId) return;
          if (msg.roomCode && msg.roomCode !== this.roomCode) return;
          this.callbacks.onMessage(msg);
        } catch {
          // Ignorar pacotes malformados
        }
      };

      ws.onerror = () => {
        if (this.ws !== ws) return;
        this.callbacks.onStatusChange(
          'offline',
          `Não foi possível conectar ao servidor (${normalizedUrl}). Inicie o servidor com "Iniciar-Multiplayer.bat" ou use o modo Abas Locais.`
        );
      };

      ws.onclose = () => {
        if (this.ws !== ws) return;
        const wasConnected = this.connected;
        this.connected = false;
        this.ws = null;
        if (wasConnected) {
          this.callbacks.onStatusChange('offline', 'Conexão com o servidor multiplayer encerrada.');
        }
      };
    } catch {
      this.callbacks.onStatusChange(
        'offline',
        'Endereço WebSocket inválido. Use formato ws://localhost:8787 ou wss://...'
      );
    }
  }

  send(msg: MultiplayerWireMessage): void {
    if (!this.connected || !this.roomCode) return;
    if (this.transport === 'local' && this.channel) {
      this.channel.postMessage(msg);
    } else if (this.transport === 'ws' && this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  disconnect(sendLeave = false, peer?: Omit<RemotePeer, 'lastSeen'>): void {
    if (sendLeave && this.connected && this.roomCode) {
      this.send({
        roomCode: this.roomCode,
        senderId: this.localPlayerId,
        type: 'leave',
        peer,
      });
    }
    this.connected = false;
    this.roomCode = null;
    if (this.channel) {
      this.channel.close();
      this.channel = null;
    }
    if (this.ws) {
      const ws = this.ws;
      this.ws = null;
      try {
        ws.close();
      } catch {
        // noop
      }
    }
    this.callbacks.onStatusChange('offline', null);
  }

  isConnected(): boolean {
    return this.connected;
  }
}
