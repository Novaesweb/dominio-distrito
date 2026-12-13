import React, { useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  Globe,
  Laptop,
  LogOut,
  RefreshCw,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { PLAYER_COLORS } from '../engine/multiplayer';
import { useGameStore } from '../store/useGameStore';

export const MultiplayerModal: React.FC = () => {
  const show = useGameStore((s) => s.showMultiplayerModal);
  const toggleModal = useGameStore((s) => s.toggleMultiplayerModal);

  const status = useGameStore((s) => s.multiplayerStatus);
  const transport = useGameStore((s) => s.multiplayerTransport);
  const wsUrl = useGameStore((s) => s.multiplayerWsUrl);
  const error = useGameStore((s) => s.multiplayerError);
  const roomCode = useGameStore((s) => s.roomCode);
  const localPlayerName = useGameStore((s) => s.localPlayerName);
  const localPlayerColor = useGameStore((s) => s.localPlayerColor);
  const isRoomHost = useGameStore((s) => s.isRoomHost);
  const remotePeers = useGameStore((s) => s.remotePeers);

  const setLocalProfile = useGameStore((s) => s.setLocalProfile);
  const setMultiplayerConfig = useGameStore((s) => s.setMultiplayerConfig);
  const createRoom = useGameStore((s) => s.createMultiplayerRoom);
  const joinRoom = useGameStore((s) => s.joinMultiplayerRoom);
  const leaveRoom = useGameStore((s) => s.leaveMultiplayerRoom);
  const requestSync = useGameStore((s) => s.requestFullRoomSync);

  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [nameInput, setNameInput] = useState(localPlayerName);
  const [urlInput, setUrlInput] = useState(wsUrl);
  const [copied, setCopied] = useState(false);

  if (!show) return null;

  const peerList = Object.values(remotePeers);
  const isConnected = status === 'connected' && Boolean(roomCode);

  const handleCopyCode = () => {
    if (!roomCode) return;
    void navigator.clipboard?.writeText(roomCode);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const applyProfile = () => {
    setLocalProfile(nameInput, localPlayerColor);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      onClick={toggleModal}
      data-testid="multiplayer-modal"
    >
      <div
        className="w-full max-w-xl max-h-[88vh] bg-slate-950 border border-slate-700/90 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabeçalho */}
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-800 bg-gradient-to-r from-slate-900 via-slate-900 to-emerald-950/50">
          <div className="flex items-center gap-2.5">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center border ${
                isConnected
                  ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-300'
                  : 'bg-sky-500/20 border-sky-400/50 text-sky-300'
              }`}
            >
              {isConnected ? <Wifi className="w-5 h-5" /> : <Users className="w-5 h-5" />}
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-white leading-tight">
                Multiplayer Cooperativo — Salas Online
              </h2>
              <p className="text-[11px] text-slate-400">
                Construa a mesma cidade em tempo real com amigos, cursores ao vivo e chat.
              </p>
            </div>
          </div>

          <button
            onClick={toggleModal}
            className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 cursor-pointer"
            aria-label="Fechar Multiplayer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-4">
          {/* Perfil do jogador */}
          <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3 space-y-2.5">
            <div className="text-xs font-bold text-slate-200">Seu Perfil na Sala</div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                onBlur={applyProfile}
                maxLength={20}
                placeholder="Seu nome"
                className="flex-1 min-w-[150px] px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-sky-400"
              />
              <div className="flex items-center gap-1.5">
                {PLAYER_COLORS.map((col) => (
                  <button
                    key={col}
                    onClick={() => setLocalProfile(nameInput, col)}
                    className={`w-6 h-6 rounded-full border-2 transition cursor-pointer ${
                      localPlayerColor === col ? 'border-white scale-110' : 'border-transparent opacity-75 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: col }}
                    title="Cor do seu cursor no mapa"
                  />
                ))}
              </div>
            </div>
          </div>

          {!isConnected ? (
            <>
              {/* Tipo de conexão */}
              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-200">Modo de Conexão</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    onClick={() => setMultiplayerConfig('local', urlInput)}
                    data-testid="mp-mode-local"
                    className={`text-left p-3 rounded-xl border transition cursor-pointer ${
                      transport === 'local'
                        ? 'bg-emerald-950/45 border-emerald-400/70 text-white'
                        : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold">
                      <Laptop className="w-4 h-4 text-emerald-400" />
                      Abas Locais (Instantâneo)
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1 leading-snug">
                      Sincroniza direto entre abas/janelas deste navegador sem precisar iniciar servidor.
                    </p>
                  </button>

                  <button
                    onClick={() => setMultiplayerConfig('ws', urlInput)}
                    data-testid="mp-mode-ws"
                    className={`text-left p-3 rounded-xl border transition cursor-pointer ${
                      transport === 'ws'
                        ? 'bg-sky-950/45 border-sky-400/70 text-white'
                        : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold">
                      <Globe className="w-4 h-4 text-sky-400" />
                      Rede / Online (WebSocket)
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1 leading-snug">
                      Jogue com amigos em outros PCs usando o servidor incluído (<code className="text-sky-300">Iniciar-Multiplayer.bat</code>).
                    </p>
                  </button>
                </div>

                {transport === 'ws' && (
                  <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3 space-y-1.5">
                    <label className="text-[11px] font-semibold text-slate-300 block">
                      Endereço do Servidor WebSocket
                    </label>
                    <input
                      type="text"
                      value={urlInput}
                      onChange={(e) => {
                        setUrlInput(e.target.value);
                        setMultiplayerConfig('ws', e.target.value);
                      }}
                      placeholder="ws://localhost:8787 ou ws://192.168.0.10:8787"
                      className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-sky-200 font-mono focus:outline-none focus:border-sky-400"
                    />
                    <p className="text-[10px] text-slate-400">
                      Execute <code className="text-slate-200">npm run server:multiplayer</code> ou clique duas vezes em <code className="text-slate-200">Iniciar-Multiplayer.bat</code> na pasta do jogo para hospedar na porta 8787.
                    </p>
                  </div>
                )}
              </div>

              {error && (
                <div className="rounded-xl bg-rose-950/50 border border-rose-500/50 p-2.5 text-xs text-rose-200 flex items-center gap-2">
                  <WifiOff className="w-4 h-4 shrink-0 text-rose-400" />
                  <span>{error}</span>
                </div>
              )}

              {/* Criar ou Entrar */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3.5 flex flex-col justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold text-white">Hospedar Nova Sala</div>
                    <p className="text-[11px] text-slate-400 mt-1">
                      Sua cidade atual vira o mapa compartilhado da sala. Novos jogadores recebem seu mapa automaticamente.
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      applyProfile();
                      createRoom();
                    }}
                    data-testid="btn-create-room"
                    className="w-full py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold shadow cursor-pointer"
                  >
                    Criar Sala Cooperativa
                  </button>
                </div>

                <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3.5 flex flex-col justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold text-white">Entrar com Código</div>
                    <p className="text-[11px] text-slate-400 mt-1">
                      Digite o código enviado pelo seu amigo para entrar na cidade dele.
                    </p>
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={joinCodeInput}
                      onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                      placeholder="EX: BRAS-4821"
                      data-testid="input-join-room"
                      className="flex-1 min-w-0 px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs font-mono uppercase text-white focus:outline-none focus:border-sky-400"
                    />
                    <button
                      onClick={() => {
                        applyProfile();
                        joinRoom(joinCodeInput);
                      }}
                      data-testid="btn-join-room"
                      className="px-3 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold cursor-pointer"
                    >
                      Entrar
                    </button>
                  </div>
                </div>
              </div>
            </>
          ) : (
            /* Sala Conectada */
            <div className="space-y-3.5">
              <div className="bg-emerald-950/35 border border-emerald-500/50 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] text-emerald-300 font-semibold flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                    Sala Ativa ({transport === 'local' ? 'Abas Locais' : 'WebSocket Online'})
                  </div>
                  <div
                    className="text-xl font-black tracking-widest text-white font-mono mt-0.5"
                    data-testid="active-room-code"
                  >
                    {roomCode}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={handleCopyCode}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-emerald-500/40 text-emerald-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'Copiado!' : 'Copiar Código'}
                  </button>
                  <button
                    onClick={requestSync}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    title="Sincronizar mapa completo agora"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Sincronizar
                  </button>
                </div>
              </div>

              {/* Lista de Jogadores */}
              <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3 space-y-2">
                <div className="text-xs font-bold text-slate-200">
                  Prefeitos na Sala ({1 + peerList.length})
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between bg-slate-950/80 border border-slate-800 rounded-lg px-3 py-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{ backgroundColor: localPlayerColor }}
                      />
                      <span className="font-semibold text-white">{localPlayerName} (Você)</span>
                    </div>
                    {isRoomHost && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-300 text-[10px] font-bold flex items-center gap-1">
                        <Crown className="w-3 h-3" /> Anfitrião
                      </span>
                    )}
                  </div>

                  {peerList.map((peer) => (
                    <div
                      key={peer.id}
                      className="flex items-center justify-between bg-slate-950/80 border border-slate-800 rounded-lg px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="w-3 h-3 rounded-full shrink-0"
                          style={{ backgroundColor: peer.color }}
                        />
                        <span className="font-semibold text-slate-200">{peer.name}</span>
                        {peer.cursor && (
                          <span className="text-[10px] text-slate-400 font-mono">
                            ({peer.cursor.x}, {peer.cursor.y})
                          </span>
                        )}
                      </div>
                      {peer.isHost && (
                        <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-300 text-[10px] font-bold flex items-center gap-1">
                          <Crown className="w-3 h-3" /> Anfitrião
                        </span>
                      )}
                    </div>
                  ))}

                  {peerList.length === 0 && (
                    <div className="text-[11px] text-slate-400 py-1">
                      Aguardando amigos entrarem com o código <strong className="text-white font-mono">{roomCode}</strong>...
                    </div>
                  )}
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  onClick={leaveRoom}
                  data-testid="btn-leave-room"
                  className="px-3.5 py-2 rounded-lg bg-rose-950/80 hover:bg-rose-900 border border-rose-500/50 text-rose-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sair da Sala
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
