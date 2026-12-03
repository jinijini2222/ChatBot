"use client";

// 생성·업로드한 이미지를 브라우저 IndexedDB에 data URL로 저장합니다.
// (localStorage는 용량이 작아 이미지를 담을 수 없음)

import { useEffect, useState } from "react";

const DB = "dp-images";
const STORE = "images";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const req = fn(db.transaction(STORE, mode).objectStore(STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveImage(dataUrl: string, id = `img-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`) {
  await tx("readwrite", (s) => s.put(dataUrl, id));
  notify(id);
  return id;
}

export function loadImage(id: string): Promise<string | undefined> {
  return tx<string | undefined>("readonly", (s) => s.get(id) as IDBRequest<string | undefined>);
}

export async function deleteImage(id: string) {
  await tx("readwrite", (s) => s.delete(id));
  notify(id);
}

export async function clearImages() {
  await tx("readwrite", (s) => s.clear());
}

const listeners = new Set<(id: string) => void>();
function notify(id: string) {
  listeners.forEach((l) => l(id));
}

/** 저장된 이미지를 화면에 쓸 수 있는 data URL로 불러옵니다 */
export function useImageUrl(id: string | undefined): string | undefined {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    let alive = true;
    const load = () => {
      if (!id) return setUrl(undefined);
      loadImage(id)
        .then(async (v) => {
          if (v) return v;
          // 다른 기기에서 만든 이미지는 서버에서 받아 이 기기에 저장해 둡니다
          const { fetchRemoteImage } = await import("./sync");
          const remote = await fetchRemoteImage(id).catch(() => undefined);
          if (remote) await tx("readwrite", (s) => s.put(remote, id)).catch(() => undefined);
          return remote;
        })
        .then((v) => alive && setUrl(v))
        .catch(() => alive && setUrl(undefined));
    };
    load();
    const listener = (changed: string) => changed === id && load();
    listeners.add(listener);
    return () => {
      alive = false;
      listeners.delete(listener);
    };
  }, [id]);
  return url;
}

/** 이 기기에 없으면 서버에서 받아오는 loadImage */
export async function getImage(id: string): Promise<string | undefined> {
  const local = await loadImage(id).catch(() => undefined);
  if (local) return local;
  const { fetchRemoteImage } = await import("./sync");
  const remote = await fetchRemoteImage(id).catch(() => undefined);
  if (remote) await tx("readwrite", (s) => s.put(remote, id)).catch(() => undefined);
  return remote;
}
