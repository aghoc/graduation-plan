export const APP_VERSION = "0.5.0";

export const GITHUB_REPO = "aghoc/graduation-plan";
export const RELEASES_LATEST_API_URL = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;
export const RELEASES_PAGE_URL = `https://github.com/${GITHUB_REPO}/releases/latest`;
export const ALLOWED_EXTERNAL_PREFIX = `https://github.com/${GITHUB_REPO}/`;
const DISMISSED_UPDATE_KEY = "graduation-planner-dismissed-update";

export type PlatformKind = "windows" | "macos" | "other";

export type ReleaseAsset = {
  name: string;
  browser_download_url: string;
  size?: number;
};

export type GithubReleasePayload = {
  tag_name: string;
  name?: string | null;
  html_url: string;
  body?: string | null;
  published_at?: string | null;
  draft?: boolean;
  prerelease?: boolean;
  assets?: ReleaseAsset[];
};

export type UpdateInfo = {
  currentVersion: string;
  latestVersion: string;
  tagName: string;
  releaseName: string;
  releaseUrl: string;
  downloadUrl: string;
  downloadLabel: string;
  assetName: string | null;
  publishedAt: string | null;
  notesSummary: string[];
};

export type UpdateCheckResult =
  | { status: "available"; info: UpdateInfo }
  | { status: "up-to-date"; currentVersion: string; latestVersion: string; releaseUrl: string }
  | { status: "error"; message: string };

export function normalizeVersion(raw: string): string {
  return raw.trim().replace(/^v/i, "");
}

export function parseSemver(raw: string): [number, number, number] | null {
  const cleaned = normalizeVersion(raw).split(/[+-]/, 1)[0];
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(cleaned);
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

export function compareVersions(a: string, b: string): number {
  const parsedA = parseSemver(a);
  const parsedB = parseSemver(b);
  if (!parsedA || !parsedB) return 0;
  for (let i = 0; i < 3; i += 1) {
    if (parsedA[i] !== parsedB[i]) return parsedA[i] > parsedB[i] ? 1 : -1;
  }
  return 0;
}

export function isNewerVersion(latest: string, current: string): boolean {
  const parsedLatest = parseSemver(latest);
  const parsedCurrent = parseSemver(current);
  if (!parsedLatest || !parsedCurrent) return false;
  return compareVersions(latest, current) > 0;
}

export function detectPlatform(userAgent?: string, platform?: string): PlatformKind {
  const ua = (userAgent ?? (typeof navigator !== "undefined" ? navigator.userAgent : "")).toLowerCase();
  const plat = (platform ?? (typeof navigator !== "undefined" ? navigator.platform : "")).toLowerCase();
  const combined = `${ua} ${plat}`;
  if (combined.includes("win")) return "windows";
  if (combined.includes("mac") || combined.includes("darwin")) return "macos";
  return "other";
}

export function isAllowedExternalUrl(url: string): boolean {
  return url.startsWith(ALLOWED_EXTERNAL_PREFIX) && !/[\s\r\n"'<>]/.test(url);
}

export function pickReleaseDownload(
  release: GithubReleasePayload,
  platform: PlatformKind,
): { downloadUrl: string; downloadLabel: string; assetName: string | null } {
  const fallbackUrl = isAllowedExternalUrl(release.html_url) ? release.html_url : RELEASES_PAGE_URL;
  const assets = (release.assets ?? []).filter(
    (asset) => typeof asset.name === "string" && typeof asset.browser_download_url === "string" && isAllowedExternalUrl(asset.browser_download_url),
  );

  if (platform === "windows") {
    const exe =
      assets.find((asset) => /setup\.exe$/i.test(asset.name)) ??
      assets.find((asset) => /\.exe$/i.test(asset.name));
    if (exe) {
      return {
        downloadUrl: exe.browser_download_url,
        downloadLabel: "Windows 설치 파일 내려받기",
        assetName: exe.name,
      };
    }
    const msi = assets.find((asset) => /\.msi$/i.test(asset.name));
    if (msi) {
      return {
        downloadUrl: msi.browser_download_url,
        downloadLabel: "Windows 설치 파일 내려받기",
        assetName: msi.name,
      };
    }
  }

  if (platform === "macos") {
    const dmg = assets.find((asset) => /\.dmg$/i.test(asset.name));
    if (dmg) {
      return {
        downloadUrl: dmg.browser_download_url,
        downloadLabel: "macOS 설치 파일 내려받기",
        assetName: dmg.name,
      };
    }
  }

  return {
    downloadUrl: fallbackUrl,
    downloadLabel: "업데이트 내려받기",
    assetName: null,
  };
}

export function extractReleaseHighlights(body: string | null | undefined, maxLines = 3): string[] {
  if (!body) return [];
  const results: string[] = [];
  for (const rawLine of body.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    if (/^#{1,6}\s/.test(trimmed)) continue;
    if (/^\*\*full changelog\*\*/i.test(trimmed)) continue;
    if (/^full changelog:/i.test(trimmed)) continue;
    const cleaned = trimmed
      .replace(/^[-*•]\s+/, "")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/`([^`]+)`/g, "$1")
      .replace(/\s+by\s+@[\w-]+\s+in\s+https?:\/\/\S+$/i, "")
      .trim();
    if (!cleaned) continue;
    results.push(cleaned);
    if (results.length >= maxLines) break;
  }
  return results;
}

export function evaluateGithubRelease(
  release: GithubReleasePayload,
  currentVersion: string = APP_VERSION,
  platform: PlatformKind = detectPlatform(),
): UpdateCheckResult {
  const releaseUrl = isAllowedExternalUrl(release.html_url) ? release.html_url : RELEASES_PAGE_URL;
  if (release.draft || release.prerelease) {
    return {
      status: "up-to-date",
      currentVersion: normalizeVersion(currentVersion),
      latestVersion: normalizeVersion(currentVersion),
      releaseUrl: RELEASES_PAGE_URL,
    };
  }

  const latestVersion = normalizeVersion(release.tag_name);
  const current = normalizeVersion(currentVersion);
  if (!parseSemver(latestVersion)) {
    return {
      status: "error",
      message: "최신 버전 정보를 해석하지 못했어요.",
    };
  }

  if (!isNewerVersion(latestVersion, current)) {
    return {
      status: "up-to-date",
      currentVersion: current,
      latestVersion,
      releaseUrl,
    };
  }

  const download = pickReleaseDownload(release, platform);
  return {
    status: "available",
    info: {
      currentVersion: current,
      latestVersion,
      tagName: release.tag_name,
      releaseName: release.name?.trim() || release.tag_name,
      releaseUrl,
      downloadUrl: download.downloadUrl,
      downloadLabel: download.downloadLabel,
      assetName: download.assetName,
      publishedAt: release.published_at ?? null,
      notesSummary: extractReleaseHighlights(release.body),
    },
  };
}

export async function checkForUpdate(options?: {
  currentVersion?: string;
  platform?: PlatformKind;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}): Promise<UpdateCheckResult> {
  const fetchImpl = options?.fetchImpl ?? (typeof fetch !== "undefined" ? fetch : undefined);
  const currentVersion = options?.currentVersion ?? APP_VERSION;
  const platform = options?.platform ?? detectPlatform();
  const timeoutMs = options?.timeoutMs ?? 8_000;

  if (!fetchImpl) {
    return { status: "error", message: "업데이트를 확인할 수 없는 환경이에요." };
  }

  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller && typeof setTimeout !== "undefined"
    ? setTimeout(() => controller.abort(), timeoutMs)
    : null;

  try {
    const response = await fetchImpl(RELEASES_LATEST_API_URL, {
      headers: { Accept: "application/vnd.github+json" },
      cache: "no-store",
      signal: controller?.signal,
    });

    if (response.status === 404) {
      return {
        status: "up-to-date",
        currentVersion: normalizeVersion(currentVersion),
        latestVersion: normalizeVersion(currentVersion),
        releaseUrl: RELEASES_PAGE_URL,
      };
    }

    if (!response.ok) {
      return {
        status: "error",
        message: response.status === 403
          ? "GitHub 요청 제한으로 잠시 후 다시 확인해 주세요."
          : `업데이트 확인에 실패했어요 (HTTP ${response.status}).`,
      };
    }

    const payload = (await response.json()) as GithubReleasePayload;
    if (!payload || typeof payload.tag_name !== "string") {
      return { status: "error", message: "릴리스 응답 형식이 올바르지 않아요." };
    }
    return evaluateGithubRelease(payload, currentVersion, platform);
  } catch {
    return {
      status: "error",
      message: "네트워크 연결을 확인한 뒤 다시 시도해 주세요.",
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function getDismissedUpdateVersion(): string | null {
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage.getItem(DISMISSED_UPDATE_KEY);
  } catch {
    return null;
  }
}

export function setDismissedUpdateVersion(version: string): void {
  try {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(DISMISSED_UPDATE_KEY, normalizeVersion(version));
  } catch {
    // Ignore storage errors in restricted environments.
  }
}

export function clearDismissedUpdateVersion(): void {
  try {
    if (typeof window === "undefined") return;
    window.localStorage.removeItem(DISMISSED_UPDATE_KEY);
  } catch {
    // Ignore storage errors in restricted environments.
  }
}

function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export async function openExternalUrl(url: string): Promise<void> {
  const safeUrl = isAllowedExternalUrl(url) ? url : RELEASES_PAGE_URL;
  if (isTauriRuntime()) {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      await invoke("open_external_url", { url: safeUrl });
      return;
    } catch {
      // Fall back to browser window.open if native command is unavailable.
    }
  }
  if (typeof window !== "undefined") {
    window.open(safeUrl, "_blank", "noopener,noreferrer");
  }
}
