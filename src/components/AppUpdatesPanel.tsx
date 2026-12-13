import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Download, ExternalLink, RefreshCw, Sparkles } from 'lucide-react';
import {
  APP_VERSION,
  GITHUB_REPO,
  LATEST_APK_FALLBACK_URL,
  checkForAppUpdate,
  fetchRecentAppReleases,
  type AppReleaseEntry,
  type AppUpdateInfo,
} from '../data/appVersion';

function formatReleaseDate(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export const AppUpdatesPanel: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const [loading, setLoading] = useState(true);
  const [updateInfo, setUpdateInfo] = useState<AppUpdateInfo | null>(null);
  const [releases, setReleases] = useState<AppReleaseEntry[]>([]);
  const [errorMsg, setErrorMsg] = useState('');

  const checkNow = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [latest, list] = await Promise.all([
        checkForAppUpdate(),
        compact ? Promise.resolve([]) : fetchRecentAppReleases(),
      ]);
      setUpdateInfo(latest);
      if (!compact) setReleases(list);
      if (!latest && list.length === 0) {
        setErrorMsg('Não foi possível consultar o GitHub agora. Verifique sua conexão com a internet.');
      }
    } catch {
      setErrorMsg('Erro ao consultar atualizações no GitHub.');
    } finally {
      setLoading(false);
    }
  }, [compact]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const [latest, list] = await Promise.all([
          checkForAppUpdate(),
          compact ? Promise.resolve([]) : fetchRecentAppReleases(),
        ]);
        if (!active) return;
        setUpdateInfo(latest);
        if (!compact) setReleases(list);
        if (!latest && list.length === 0) {
          setErrorMsg('Não foi possível consultar o GitHub agora. Verifique sua conexão com a internet.');
        }
      } catch {
        if (active) setErrorMsg('Erro ao consultar atualizações no GitHub.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [compact]);

  if (compact) {
    return (
      <div className="rounded-xl border border-emerald-400/30 bg-slate-900/80 p-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-100">
            <Download size={14} className="text-emerald-400" />
            <span>Atualizações do App</span>
            <span className="px-1.5 py-0.5 rounded bg-slate-800 text-[10px] font-mono text-amber-300">
              v{APP_VERSION}
            </span>
          </div>
          <button
            type="button"
            onClick={() => void checkNow()}
            disabled={loading}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-200 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
            <span>Verificar</span>
          </button>
        </div>

        {updateInfo?.hasUpdate ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-emerald-500/15 border border-emerald-400/40 p-2">
            <span className="text-xs font-bold text-emerald-200">
              Nova versão disponível: v{updateInfo.latestVersion}!
            </span>
            <a
              href={updateInfo.downloadUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black"
            >
              <Download size={13} />
              <span>Baixar e Atualizar</span>
            </a>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300">
            <span>
              {loading
                ? 'Verificando novas versões no GitHub...'
                : errorMsg || `Seu app está na versão mais recente (v${APP_VERSION}).`}
            </span>
            <a
              href={LATEST_APK_FALLBACK_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-sky-300 hover:text-sky-200 font-semibold"
            >
              <ExternalLink size={11} />
              <span>Baixar último APK</span>
            </a>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4 max-w-3xl">
      {/* Status principal */}
      <div className="rounded-2xl border border-amber-300/25 bg-slate-900/85 p-5 shadow-xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-amber-300/90">
              Central de Atualizações via GitHub
            </div>
            <h2 className="text-xl font-black text-white mt-0.5">
              Versão instalada: <span className="text-amber-300">v{APP_VERSION}</span>
            </h2>
            <p className="text-xs text-slate-300 mt-1">
              Repositório oficial: <code>{GITHUB_REPO}</code>
            </p>
          </div>

          <button
            type="button"
            onClick={() => void checkNow()}
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black cursor-pointer disabled:opacity-60 transition"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            <span>{loading ? 'Verificando...' : 'Verificar Atualizações'}</span>
          </button>
        </div>

        {updateInfo?.hasUpdate ? (
          <div className="rounded-xl border border-emerald-400/50 bg-emerald-950/40 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-sm font-black text-emerald-200">
                <Sparkles size={16} className="text-emerald-400" />
                <span>Nova atualização disponível: v{updateInfo.latestVersion}!</span>
              </div>
              <p className="text-xs text-slate-200">
                Toque no botão ao lado para baixar o APK atualizado direto pelo celular e instalar por cima mantendo seu progresso.
              </p>
            </div>
            <a
              href={updateInfo.downloadUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black shadow-lg transition"
            >
              <Download size={15} />
              <span>Baixar e Atualizar Agora</span>
            </a>
          </div>
        ) : (
          <div className="rounded-xl border border-slate-700 bg-slate-950/60 p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-slate-200">
              <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />
              <span>
                {loading
                  ? 'Consultando últimas versões publicadas no GitHub...'
                  : errorMsg || `Seu aplicativo já está atualizado na versão mais recente (v${APP_VERSION}).`}
              </span>
            </div>
            <a
              href={LATEST_APK_FALLBACK_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/35 text-sky-200 text-xs font-bold transition"
            >
              <Download size={13} />
              <span>Baixar APK mais recente</span>
            </a>
          </div>
        )}
      </div>

      {/* Histórico de versões publicadas no GitHub */}
      <div className="rounded-2xl border border-slate-700/70 bg-slate-900/75 p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-black uppercase tracking-wider text-slate-200">
            Versões publicadas no GitHub
          </h3>
          <a
            href={`https://github.com/${GITHUB_REPO}/releases`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-bold text-sky-300 hover:text-sky-200"
          >
            <span>Ver no GitHub</span>
            <ExternalLink size={12} />
          </a>
        </div>

        {releases.length === 0 ? (
          <p className="text-xs text-slate-400">
            {loading
              ? 'Carregando histórico de versões...'
              : 'Nenhuma versão listada ainda ou sem conexão com o GitHub.'}
          </p>
        ) : (
          <div className="space-y-2.5">
            {releases.map((rel) => (
              <div
                key={rel.version}
                className={`rounded-xl border p-3.5 flex flex-wrap items-center justify-between gap-3 ${
                  rel.isNewer
                    ? 'border-emerald-400/45 bg-emerald-950/25'
                    : 'border-slate-700/70 bg-slate-950/50'
                }`}
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-black text-white">v{rel.version}</span>
                    {rel.isNewer && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[10px] font-black uppercase">
                        Nova
                      </span>
                    )}
                    {rel.isCurrent && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[10px] font-black uppercase">
                        Instalada
                      </span>
                    )}
                    {rel.publishedAt && (
                      <span className="text-[11px] text-slate-400">
                        {formatReleaseDate(rel.publishedAt)}
                      </span>
                    )}
                  </div>
                  {rel.notes && (
                    <p className="text-xs text-slate-300 line-clamp-2 whitespace-pre-line">
                      {rel.notes}
                    </p>
                  )}
                </div>
                <a
                  href={rel.downloadUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-100 text-xs font-bold transition"
                >
                  <Download size={13} />
                  <span>Baixar APK</span>
                </a>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
