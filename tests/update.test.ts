import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import {
  APP_VERSION,
  checkForUpdate,
  compareVersions,
  detectPlatform,
  evaluateGithubRelease,
  extractReleaseHighlights,
  isAllowedExternalUrl,
  isNewerVersion,
  pickReleaseDownload,
  type GithubReleasePayload,
} from "../lib/update.ts";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");

test("앱 버전이 package.json, tauri.conf.json, Cargo.toml, lib/update.ts에서 모두 일치한다", () => {
  const pkg = JSON.parse(readFileSync(join(repoRoot, "package.json"), "utf8")) as { version: string };
  const tauriConf = JSON.parse(readFileSync(join(repoRoot, "src-tauri/tauri.conf.json"), "utf8")) as { version: string };
  const cargoToml = readFileSync(join(repoRoot, "src-tauri/Cargo.toml"), "utf8");
  const cargoMatch = /^version\s*=\s*"([^"]+)"/m.exec(cargoToml);

  assert.ok(cargoMatch, "Cargo.toml에서 version을 찾을 수 있어야 한다");
  assert.equal(APP_VERSION, pkg.version);
  assert.equal(tauriConf.version, pkg.version);
  assert.equal(cargoMatch[1], pkg.version);
});

test("semver 비교가 v 접두사와 major/minor/patch를 정확히 처리한다", () => {
  assert.equal(compareVersions("v0.5.0", "0.4.0"), 1);
  assert.equal(compareVersions("0.4.1", "v0.4.0"), 1);
  assert.equal(compareVersions("1.0.0", "0.9.9"), 1);
  assert.equal(compareVersions("v0.4.0", "0.4.0"), 0);
  assert.equal(compareVersions("0.3.9", "0.4.0"), -1);

  assert.equal(isNewerVersion("v0.4.1", "0.4.0"), true);
  assert.equal(isNewerVersion("v0.4.0", "0.4.0"), false);
  assert.equal(isNewerVersion("v0.3.0", "0.4.0"), false);
  assert.equal(isNewerVersion("invalid-tag", "0.4.0"), false);
});

test("운영체제별로 가장 알맞은 설치 파일 에셋을 선택한다", () => {
  const release: GithubReleasePayload = {
    tag_name: "v0.5.0",
    name: "v0.5.0 업데이트",
    html_url: "https://github.com/aghoc/graduation-plan/releases/tag/v0.5.0",
    body: "## 변경 사항\n- 업데이트 알림 기능 추가\n- Windows 설치 파일 개선\n**Full Changelog**: https://github.com/aghoc/graduation-plan/compare/v0.4.0...v0.5.0",
    published_at: "2026-12-20T00:00:00Z",
    assets: [
      {
        name: "graduation-planner_0.5.0_x64_ko-KR.msi",
        browser_download_url: "https://github.com/aghoc/graduation-plan/releases/download/v0.5.0/graduation-planner_0.5.0_x64_ko-KR.msi",
      },
      {
        name: "graduation-planner_0.5.0_x64-setup.exe",
        browser_download_url: "https://github.com/aghoc/graduation-plan/releases/download/v0.5.0/graduation-planner_0.5.0_x64-setup.exe",
      },
      {
        name: "graduation-planner_0.5.0_aarch64.dmg",
        browser_download_url: "https://github.com/aghoc/graduation-plan/releases/download/v0.5.0/graduation-planner_0.5.0_aarch64.dmg",
      },
    ],
  };

  const win = pickReleaseDownload(release, "windows");
  assert.equal(win.assetName, "graduation-planner_0.5.0_x64-setup.exe");
  assert.equal(win.downloadLabel, "Windows 설치 파일 내려받기");

  const mac = pickReleaseDownload(release, "macos");
  assert.equal(mac.assetName, "graduation-planner_0.5.0_aarch64.dmg");
  assert.equal(mac.downloadLabel, "macOS 설치 파일 내려받기");

  const other = pickReleaseDownload(release, "other");
  assert.equal(other.assetName, null);
  assert.equal(other.downloadUrl, release.html_url);
});

test("초안·프리릴리스·허용되지 않은 URL을 안전하게 필터링한다", () => {
  assert.equal(isAllowedExternalUrl("https://github.com/aghoc/graduation-plan/releases/latest"), true);
  assert.equal(isAllowedExternalUrl("https://evil.example.com/setup.exe"), false);
  assert.equal(isAllowedExternalUrl("https://github.com/aghoc/graduation-plan/releases/latest\nmalicious"), false);

  const draftRelease: GithubReleasePayload = {
    tag_name: "v9.9.9",
    html_url: "https://github.com/aghoc/graduation-plan/releases/tag/v9.9.9",
    draft: true,
  };
  const draftResult = evaluateGithubRelease(draftRelease, "0.4.0", "macos");
  assert.equal(draftResult.status, "up-to-date");

  const preRelease: GithubReleasePayload = {
    tag_name: "v9.9.9",
    html_url: "https://github.com/aghoc/graduation-plan/releases/tag/v9.9.9",
    prerelease: true,
  };
  assert.equal(evaluateGithubRelease(preRelease, "0.4.0", "macos").status, "up-to-date");
});

test("플랫폼 감지와 릴리스 노트 요약이 기대대로 동작한다", () => {
  assert.equal(detectPlatform("Mozilla/5.0 (Windows NT 10.0; Win64; x64)", "Win32"), "windows");
  assert.equal(detectPlatform("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", "MacIntel"), "macos");
  assert.equal(detectPlatform("Mozilla/5.0 (X11; Linux x86_64)", "Linux x86_64"), "other");

  const highlights = extractReleaseHighlights(
    "## What's Changed\n* 자동 업데이트 알림 추가 by @aghoc in https://github.com/aghoc/graduation-plan/pull/10\n- `macOS`와 Windows 자동 빌드 지원\n\n**Full Changelog**: https://github.com/aghoc/graduation-plan/compare/v0.4.0...v0.5.0",
  );
  assert.deepEqual(highlights, [
    "자동 업데이트 알림 추가",
    "macOS와 Windows 자동 빌드 지원",
  ]);
});

test("checkForUpdate가 최신 릴리스·404·네트워크 오류를 올바르게 처리한다", async () => {
  const newerResponse = new Response(
    JSON.stringify({
      tag_name: "v0.5.0",
      name: "v0.5.0",
      html_url: "https://github.com/aghoc/graduation-plan/releases/tag/v0.5.0",
      assets: [
        {
          name: "app_0.5.0_aarch64.dmg",
          browser_download_url: "https://github.com/aghoc/graduation-plan/releases/download/v0.5.0/app_0.5.0_aarch64.dmg",
        },
      ],
    }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );

  const available = await checkForUpdate({
    currentVersion: "0.4.0",
    platform: "macos",
    fetchImpl: async () => newerResponse,
  });
  assert.equal(available.status, "available");
  if (available.status === "available") {
    assert.equal(available.info.latestVersion, "0.5.0");
    assert.equal(available.info.assetName, "app_0.5.0_aarch64.dmg");
  }

  const notFound = await checkForUpdate({
    currentVersion: "0.4.0",
    platform: "macos",
    fetchImpl: async () => new Response(null, { status: 404 }),
  });
  assert.equal(notFound.status, "up-to-date");

  const failed = await checkForUpdate({
    currentVersion: "0.4.0",
    platform: "macos",
    fetchImpl: async () => {
      throw new Error("offline");
    },
  });
  assert.equal(failed.status, "error");
});
