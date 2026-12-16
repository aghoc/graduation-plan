import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const rawVersion = process.argv[2]?.trim();
if (!rawVersion) {
  console.error("사용법: pnpm version:set <x.y.z>  (예: pnpm version:set 0.4.1)");
  process.exit(1);
}

const version = rawVersion.replace(/^v/i, "");
if (!/^\d+\.\d+\.\d+$/.test(version)) {
  console.error(`올바른 SemVer 형식이 아닙니다: ${rawVersion} (예: 0.4.1)`);
  process.exit(1);
}

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function updateJsonVersion(relativePath) {
  const fullPath = join(root, relativePath);
  const content = readFileSync(fullPath, "utf8");
  const updated = content.replace(/"version":\s*"[^"]+"/, `"version": "${version}"`);
  if (updated === content && !content.includes(`"version": "${version}"`)) {
    throw new Error(`${relativePath}에서 version 필드를 찾지 못했습니다.`);
  }
  writeFileSync(fullPath, updated, "utf8");
}

updateJsonVersion("package.json");
updateJsonVersion("src-tauri/tauri.conf.json");

const cargoPath = join(root, "src-tauri/Cargo.toml");
const cargoContent = readFileSync(cargoPath, "utf8");
const cargoUpdated = cargoContent.replace(/^version\s*=\s*"[^"]+"/m, `version = "${version}"`);
if (cargoUpdated === cargoContent && !cargoContent.includes(`version = "${version}"`)) {
  throw new Error("src-tauri/Cargo.toml에서 version 필드를 찾지 못했습니다.");
}
writeFileSync(cargoPath, cargoUpdated, "utf8");

const updateTsPath = join(root, "lib/update.ts");
const updateTsContent = readFileSync(updateTsPath, "utf8");
const updateTsUpdated = updateTsContent.replace(
  /export const APP_VERSION = "[^"]+";/,
  `export const APP_VERSION = "${version}";`,
);
if (updateTsUpdated === updateTsContent && !updateTsContent.includes(`APP_VERSION = "${version}"`)) {
  throw new Error("lib/update.ts에서 APP_VERSION을 찾지 못했습니다.");
}
writeFileSync(updateTsPath, updateTsUpdated, "utf8");

console.log(`버전을 ${version}으로 동기화했습니다:`);
console.log("- package.json");
console.log("- src-tauri/tauri.conf.json");
console.log("- src-tauri/Cargo.toml");
console.log("- lib/update.ts");
console.log(`\n다음 단계: git commit 후 'git tag v${version} && git push origin main --tags'를 실행하면 GitHub Release가 자동 발행됩니다.`);
