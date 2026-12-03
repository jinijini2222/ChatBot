/* eslint-disable @next/next/no-img-element */
import { TEAM, type MemberId } from "@/lib/team";

/** 픽셀 캐릭터 얼굴 */
export default function TeamAvatar({ id, size = 28, className = "" }: { id: MemberId; size?: number; className?: string }) {
  const m = TEAM[id];
  return (
    <img
      src={m.avatar}
      alt={`${m.name} (${m.role})`}
      title={`${m.name} · ${m.role}`}
      width={size}
      height={size}
      className={`shrink-0 select-none ${className}`}
      style={{ imageRendering: "pixelated" }}
      draggable={false}
    />
  );
}
