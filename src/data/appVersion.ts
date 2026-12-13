export const APP_VERSION = '1.0.3';
export const GITHUB_REPO = 'Novaesweb/dominio-distrito';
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

export async function checkForAppUpdate(): Promise<AppUpdateInfo | null> {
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
