"use client";

// 작업물·이미지를 서버에 올리고 내려받습니다.

import { loadImage } from "./imagedb";

const UPLOADED_KEY = "dp-uploaded-images";

export const newProjectId = () => `p-${crypto.randomUUID().slice(0, 13)}`;

function uploadedSet(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(UPLOADED_KEY) ?? "[]") as string[]);
  } catch {
    return new Set();
  }
}

function markUploaded(ids: string[]) {
  const set = uploadedSet();
  ids.forEach((id) => set.add(id));
  try {
    localStorage.setItem(UPLOADED_KEY, JSON.stringify([...set].slice(-2000)));
  } catch {
    /* 무시 */
  }
}

/** 아직 서버에 없는 이미지만 올립니다 */
export async function uploadImages(ids: string[]): Promise<void> {
  const done = uploadedSet();
  const todo = [...new Set(ids)].filter((id) => !done.has(id));
  const ok: string[] = [];
  for (const id of todo) {
    const dataUrl = await loadImage(id).catch(() => undefined);
    if (!dataUrl) continue; // 이 기기에 없는 이미지는 이미 서버에 있는 것
    const blob = await (await fetch(dataUrl)).blob();
    const res = await fetch(`/api/files/${id}`, { method: "PUT", headers: { "Content-Type": blob.type }, body: blob });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "이미지를 올리지 못했어요.");
    ok.push(id);
  }
  markUploaded(ok);
}

/** 이 기기에 없는 이미지를 서버에서 받아옵니다 */
export async function fetchRemoteImage(id: string): Promise<string | undefined> {
  const res = await fetch(`/api/files/${id}`);
  if (!res.ok) return undefined;
  const blob = await res.blob();
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
  markUploaded([id]);
  return dataUrl;
}
