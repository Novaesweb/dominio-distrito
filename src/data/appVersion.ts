export const APP_VERSION = '1.2.0';
export const GITHUB_REPO = 'Novaesweb/dominio-distrito';
export const RAW_VERSION_URL = `https://raw.githubusercontent.com/${GITHUB_REPO}/main/public/version.json`;
export const GITHUB_RELEASES_API = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;
export const GITHUB_RELEASES_LIST_API = `https://api.github.com/repos/${GITHUB_REPO}/releases?per_page=6`;
export const LATEST_APK_FALLBACK_URL = `https://github.com/${GITHUB_REPO}/releases/latest/download/dominio-dos-distritos.apk`;

export interface AppUpdateInfo {
  currentVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
  downloadUrl: string;
  releaseUrl: string;
  releaseNotes: string;
  publishedAt?: string;
}

export interface AppReleaseEntry {
  version: string;
  title: string;
  notes: string;
  downloadUrl: string;
  releaseUrl: string;
  publishedAt: string;
  isNewer: boolean;
  isCurrent: boolean;
}

interface RawVersionManifest {
  latestVersion?: string;
  downloadUrl?: string;
  releaseUrl?: string;
  releases?: Array<{
    version: string;
    title?: string;
    notes?: string;
    downloadUrl?: string;
    releaseUrl?: string;
    publishedAt?: string;
  }>;
}

function normalizeVersion(raw: string): number[] {
  return raw
    .trim()
    .replace(/^v/i, '')
    .split('.')
    .map((part) => {
      const n = Number.parseInt(part.replace(/[^0-9].*$/, ''), 10);
      return Number.isFinite(n) ? n : 0;
    });
}

export function isNewerVersion(latest: string, current: string): boolean {
  const a = normalizeVersion(latest);
  const b = normalizeVersion(current);
  const len = Math.max(a.length, b.length, 3);
  for (let i = 0; i < len; i++) {
    const va = a[i] ?? 0;
    const vb = b[i] ?? 0;
    if (va > vb) return true;
    if (va < vb) return false;
  }
  return false;
}

interface RawGithubRelease {
  tag_name?: string;
  name?: string;
  html_url?: string;
  body?: string;
  published_at?: string;
  assets?: Array<{ name?: string; browser_download_url?: string }>;
}

async function fetchRawManifest(): Promise<RawVersionManifest | null> {
  try {
    const res = await fetch(`${RAW_VERSION_URL}?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return null;
    return (await res.json()) as RawVersionManifest;
  } catch {
    return null;
  }
}

export async function checkForAppUpdate(): Promise<AppUpdateInfo | null> {
  // 1. Tenta primeiro o manifesto estático (sem limite de API do GitHub!)
  const manifest = await fetchRawManifest();
  if (manifest?.latestVersion) {
    const latest = manifest.latestVersion.replace(/^v/i, '');
    const firstRel = manifest.releases?.[0];
    return {
      currentVersion: APP_VERSION,
      latestVersion: latest,
      hasUpdate: isNewerVersion(latest, APP_VERSION),
      downloadUrl: manifest.downloadUrl || LATEST_APK_FALLBACK_URL,
      releaseUrl: manifest.releaseUrl || `https://github.com/${GITHUB_REPO}/releases/latest`,
      releaseNotes: firstRel?.notes ?? '',
      publishedAt: firstRel?.publishedAt,
    };
  }

  // 2. Fallback para API oficial do GitHub Releases
  try {
    const res = await fetch(GITHUB_RELEASES_API, {
      headers: { Accept: 'application/vnd.github+json' },
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as RawGithubRelease;
    const latestTag = (data.tag_name ?? '').trim();
    if (!latestTag) return null;

    const apkAsset = data.assets?.find((a) => a.name?.toLowerCase().endsWith('.apk'));
    const downloadUrl = apkAsset?.browser_download_url || LATEST_APK_FALLBACK_URL;
    const releaseUrl = data.html_url || `https://github.com/${GITHUB_REPO}/releases/latest`;

    return {
      currentVersion: APP_VERSION,
      latestVersion: latestTag.replace(/^v/i, ''),
      hasUpdate: isNewerVersion(latestTag, APP_VERSION),
      downloadUrl,
      releaseUrl,
      releaseNotes: (data.body ?? '').trim(),
      publishedAt: data.published_at,
    };
  } catch {
    return null;
  }
}

export async function fetchRecentAppReleases(): Promise<AppReleaseEntry[]> {
  // 1. Manifesto estático (sem limite de requisições)
  const manifest = await fetchRawManifest();
  if (manifest?.releases && manifest.releases.length > 0) {
    return manifest.releases.map((r) => {
      const version = r.version.replace(/^v/i, '');
      return {
        version,
        title: r.title?.trim() || `Versão v${version}`,
        notes: (r.notes ?? '').trim(),
        downloadUrl: r.downloadUrl || LATEST_APK_FALLBACK_URL,
        releaseUrl: r.releaseUrl || `https://github.com/${GITHUB_REPO}/releases/tag/v${version}`,
        publishedAt: r.publishedAt ?? '',
        isNewer: isNewerVersion(version, APP_VERSION),
        isCurrent: version === APP_VERSION,
      };
    });
  }

  // 2. Fallback para API do GitHub
  try {
    const res = await fetch(GITHUB_RELEASES_LIST_API, {
      headers: { Accept: 'application/vnd.github+json' },
      cache: 'no-store',
    });
    if (!res.ok) return [];
    const list = (await res.json()) as RawGithubRelease[];
    if (!Array.isArray(list)) return [];

    return list
      .filter((r) => Boolean(r.tag_name))
      .map((r) => {
        const version = (r.tag_name ?? '').replace(/^v/i, '');
        const apkAsset = r.assets?.find((a) => a.name?.toLowerCase().endsWith('.apk'));
        return {
          version,
          title: r.name?.trim() || `Versão v${version}`,
          notes: (r.body ?? '').trim(),
          downloadUrl: apkAsset?.browser_download_url || LATEST_APK_FALLBACK_URL,
          releaseUrl: r.html_url || `https://github.com/${GITHUB_REPO}/releases`,
          publishedAt: r.published_at ?? '',
          isNewer: isNewerVersion(version, APP_VERSION),
          isCurrent: version === APP_VERSION,
        };
      });
  } catch {
    return [];
  }
}
