import type { Profile } from "./catalog.ts";

const DB_NAME = "graduation-planner";
const STORE_NAME = "profiles";
const ACTIVE_KEY = "graduation-planner-active-profile";

function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("이 환경에서는 로컬 저장소(IndexedDB)를 사용할 수 없습니다."));
      return;
    }
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("로컬 저장소를 열지 못했습니다."));
    request.onblocked = () => reject(new Error("다른 창에서 저장소를 사용 중입니다. 잠시 후 다시 시도해 주세요."));
  });
}

export async function listProfiles(): Promise<Profile[]> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const request = tx.objectStore(STORE_NAME).getAll();
    let result: Profile[] = [];
    request.onsuccess = () => {
      result = (request.result as Profile[]) ?? [];
    };
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error ?? request.error ?? new Error("프로필 목록을 불러오지 못했습니다."));
    tx.onabort = () => reject(tx.error ?? new Error("프로필 목록 조회가 중단되었습니다."));
  });
}

export async function saveProfile(profile: Profile): Promise<void> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("프로필을 저장하지 못했습니다."));
    tx.onabort = () => reject(tx.error ?? new Error("프로필 저장이 중단되었습니다."));
    tx.objectStore(STORE_NAME).put(profile);
  });
}

export async function deleteProfile(id: string): Promise<void> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("프로필을 삭제하지 못했습니다."));
    tx.onabort = () => reject(tx.error ?? new Error("프로필 삭제가 중단되었습니다."));
    tx.objectStore(STORE_NAME).delete(id);
  });
}

export function getActiveProfileId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_KEY);
  } catch {
    return null;
  }
}

export function setActiveProfileId(id: string): void {
  try {
    localStorage.setItem(ACTIVE_KEY, id);
  } catch {
    // Ignore storage quota / private mode failures for active selection hint.
  }
}
