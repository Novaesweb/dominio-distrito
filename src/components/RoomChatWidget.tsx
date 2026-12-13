import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, MapPin, MessageSquare, Send, Users } from 'lucide-react';
import { useGameStore } from '../store/useGameStore';

export const RoomChatWidget: React.FC = () => {
  const status = useGameStore((s) => s.multiplayerStatus);
  const roomCode = useGameStore((s) => s.roomCode);
  const remotePeers = useGameStore((s) => s.remotePeers);
  const roomChat = useGameStore((s) => s.roomChat);
  const unread = useGameStore((s) => s.chatUnreadCount);
  const sendChatMessage = useGameStore((s) => s.sendChatMessage);
  const clearChatUnread = useGameStore((s) => s.clearChatUnread);
  const selectedTile = useGameStore((s) => s.selectedTile);
  const mapSize = useGameStore((s) => s.mapSize);
  const requestCameraFocus = useGameStore((s) => s.requestCameraFocus);

  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open && unread > 0) {
      clearChatUnread();
    }
  }, [open, unread, clearChatUnread]);

  useEffect(() => {
    if (open && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [open, roomChat.length]);

  if (status !== 'connected' || !roomCode) return null;

  const totalPlayers = 1 + Object.keys(remotePeers).length;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    sendChatMessage(draft);
    setDraft('');
  };

  const handleSendPing = () => {
    const px = selectedTile ? selectedTile.x : Math.floor(mapSize / 2);
    const py = selectedTile ? selectedTile.y : Math.floor(mapSize / 2);
    sendChatMessage(`[PING ${px},${py}] Olha este ponto no mapa!`);
  };

  if (!open) {
    return (
      <button
        onClick={() => {
          setOpen(true);
          clearChatUnread();
        }}
        data-testid="btn-open-room-chat"
        className="fixed left-3 bottom-60 sm:bottom-56 z-30 flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-950/90 hover:bg-slate-900 border border-emerald-500/50 shadow-xl backdrop-blur-md text-xs font-semibold text-white cursor-pointer"
      >
        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
        <MessageSquare className="w-3.5 h-3.5 text-emerald-300" />
        <span>Chat • {roomCode}</span>
        <span className="px-1.5 py-0.5 rounded bg-slate-800 text-[10px] text-slate-300 flex items-center gap-1">
          <Users className="w-3 h-3" /> {totalPlayers}
        </span>
        {unread > 0 && (
          <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold">
            {unread}
          </span>
        )}
      </button>
    );
  }

  return (
    <div
      className="fixed left-3 bottom-60 sm:bottom-56 z-30 w-72 sm:w-80 bg-slate-950/95 border border-emerald-500/45 rounded-2xl shadow-2xl backdrop-blur-md flex flex-col overflow-hidden"
      data-testid="room-chat-panel"
    >
      <div className="flex items-center justify-between px-3 py-2 border-b border-slate-800 bg-slate-900/90">
        <div className="flex items-center gap-1.5 text-xs font-bold text-white">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span>Sala {roomCode}</span>
          <span className="text-[10px] text-slate-400 font-normal">({totalPlayers} online)</span>
        </div>
        <button
          onClick={() => setOpen(false)}
          className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
          title="Minimizar chat"
        >
          <ChevronDown className="w-4 h-4" />
        </button>
      </div>

      <div ref={listRef} className="h-44 overflow-y-auto p-2.5 space-y-1.5 text-xs">
        {roomChat.length === 0 ? (
          <div className="text-[11px] text-slate-500 text-center py-6">
            Converse com os prefeitos da sala!
          </div>
        ) : (
          roomChat.map((m) =>
            m.system ? (
              <div key={m.id} className="text-[10px] text-slate-400 italic text-center py-0.5">
                {m.text}
              </div>
            ) : (
              <div key={m.id} className="leading-snug">
                <span className="font-bold mr-1.5" style={{ color: m.senderColor }}>
                  {m.senderName}:
                </span>
                {(() => {
                  const match = /^\[PING (\d+),(\d+)\]\s*(.*)$/.exec(m.text);
                  if (!match) {
                    return <span className="text-slate-200 break-words">{m.text}</span>;
                  }
                  const gx = Number(match[1]);
                  const gy = Number(match[2]);
                  return (
                    <button
                      type="button"
                      onClick={() => requestCameraFocus(gx, gy)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/50 text-amber-200 text-[11px] font-bold cursor-pointer"
                      title="Centralizar câmera neste ponto"
                    >
                      <MapPin className="w-3 h-3 shrink-0" />
                      <span>
                        ({gx}, {gy}) — {match[3] || 'Ir para local'}
                      </span>
                    </button>
                  );
                })()}
              </div>
            )
          )
        )}
      </div>

      <form onSubmit={handleSubmit} className="flex items-center gap-1.5 p-2 border-t border-slate-800 bg-slate-900/70">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Enviar mensagem..."
          maxLength={220}
          className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-emerald-400"
        />
        <button
          type="button"
          onClick={handleSendPing}
          className="p-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/45 text-amber-300 cursor-pointer"
          title="Marcar ponto no mapa para os amigos (Ping)"
          aria-label="Enviar ping de localização"
        >
          <MapPin className="w-3.5 h-3.5" />
        </button>
        <button
          type="submit"
          className="p-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 cursor-pointer"
          aria-label="Enviar"
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>
    </div>
  );
};
