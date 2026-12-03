"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useState } from "react";
import TeamAvatar from "./TeamAvatar";
import { TEAM, TEAM_ORDER, type MemberId } from "@/lib/team";
import { BUSY_LINES, IDLE_LINES, type TeamActivity } from "@/lib/teamLines";

// 회의실에 둘러앉은 상세페이지 팀. 캐릭터 머리 위에 말풍선이 번갈아 떠요.

/** 그림 속 자리 (이름표 위치) */
const SEATS: Record<MemberId, { left: string; top: string }> = {
  copywriter: { left: "22%", top: "53%" },
  planner: { left: "50%", top: "47%" },
  designer: { left: "78%", top: "52%" },
  reviewer: { left: "26%", top: "84%" },
  guide: { left: "74%", top: "84%" },
};

/** 말풍선 꼬리가 닿을 머리 위치 (bottom 기준 %) 와 정렬 */
const HEADS: Record<MemberId, { x: number; bottom: number; align: "left" | "center" | "right" }> = {
  copywriter: { x: 22, bottom: 69, align: "left" },
  planner: { x: 50, bottom: 74, align: "center" },
  designer: { x: 78, bottom: 72, align: "right" },
  reviewer: { x: 27, bottom: 40, align: "left" },
  guide: { x: 74, bottom: 42, align: "right" },
};

const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];

/** 지금 누가 무슨 말을 하는지: 일하는 중이면 담당자의 진행 대사, 아니면 무작위 잡담 */
function useChatter(activity: TeamActivity | null) {
  const [idle, setIdle] = useState<{ by: MemberId; text: string } | null>(null);
  useEffect(() => {
    if (activity) return;
    let show: ReturnType<typeof setTimeout>;
    let hide: ReturnType<typeof setTimeout>;
    const next = (delay: number) => {
      show = setTimeout(() => {
        const by = pick(TEAM_ORDER);
        setIdle({ by, text: pick(IDLE_LINES[by]) });
        hide = setTimeout(() => {
          setIdle(null);
          next(2500 + Math.random() * 4000);
        }, 4500);
      }, delay);
    };
    next(1200);
    return () => {
      clearTimeout(show);
      clearTimeout(hide);
      setIdle(null);
    };
  }, [activity]);
  return activity ? BUSY_LINES[activity] : idle;
}

function Bubble({ by, text, small }: { by: MemberId; text: string; small?: boolean }) {
  const head = HEADS[by];
  const pos =
    head.align === "left"
      ? { left: `${Math.max(2, head.x - 12)}%` }
      : head.align === "right"
        ? { right: `${Math.max(2, 100 - head.x - 12)}%` }
        : { left: `${head.x}%`, transform: "translateX(-50%)" };
  const tail = head.align === "left" ? "left-4" : head.align === "right" ? "right-4" : "left-1/2 -translate-x-1/2";
  return (
    <div
      key={`${by}:${text}`}
      className={`team-bubble absolute z-10 rounded-xl bg-white text-gray-800 shadow-md ring-1 ring-black/10 ${
        small ? "max-w-[78%] px-2 py-1 text-[10px] leading-snug" : "max-w-[60%] px-3 py-1.5 text-xs"
      }`}
      style={{ ...pos, bottom: `${head.bottom}%` }}
      data-team-bubble={by}
      aria-live="polite"
    >
      <b className="mr-1">{TEAM[by].name}</b>
      {text}
      <span className={`absolute -bottom-1 h-2 w-2 rotate-45 bg-white ring-0 ${tail}`} />
    </div>
  );
}

function Room({ activity, small, tags }: { activity: TeamActivity | null; small?: boolean; tags?: boolean }) {
  const line = useChatter(activity);
  return (
    <div className="relative overflow-hidden rounded-xl ring-1 ring-black/5">
      <img
        src="/team/meeting.webp"
        alt="회의실에 둘러앉은 상세페이지 팀"
        className="block aspect-square w-full object-cover"
        style={{ imageRendering: "pixelated" }}
        draggable={false}
      />
      {tags &&
        TEAM_ORDER.map((id) => (
          <span
            key={id}
            title={TEAM[id].personality}
            className="absolute -translate-x-1/2 whitespace-nowrap rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-semibold text-gray-800 shadow-sm ring-1 ring-black/10"
            style={SEATS[id]}
          >
            {TEAM[id].name} · {TEAM[id].role}
          </span>
        ))}
      {line && <Bubble by={line.by} text={line.text} small={small} />}
    </div>
  );
}

/** 새 작업 화면: 큰 회의실 + 팀 소개 */
export default function TeamRoom({ activity = null }: { activity?: TeamActivity | null }) {
  return (
    <div className="text-left" data-team-room>
      <Room activity={activity} tags />
      <ul className="mt-3 space-y-2">
        {TEAM_ORDER.map((id) => (
          <li key={id} className="flex items-start gap-2.5 rounded-lg bg-white px-3 py-2 shadow-sm ring-1 ring-black/5">
            <TeamAvatar id={id} size={32} />
            <div className="min-w-0 text-xs leading-relaxed">
              <p className="text-gray-800">
                <b>{TEAM[id].name}</b> <span className="text-gray-500">{TEAM[id].animal} · {TEAM[id].role}</span>
              </p>
              <p className="text-gray-500">{TEAM[id].personality}</p>
              <p className="mt-0.5 text-gray-700">“{TEAM[id].line}”</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

const COLLAPSE_KEY = "dp-team-room-collapsed";

/** 작은 회의실 접힘 상태 (이 브라우저에 기억) */
export function useTeamDock() {
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem(COLLAPSE_KEY) === "1");
    } catch {
      /* 무시 */
    }
  }, []);
  const toggle = () =>
    setCollapsed((c) => {
      try {
        localStorage.setItem(COLLAPSE_KEY, c ? "0" : "1");
      } catch {
        /* 무시 */
      }
      return !c;
    });
  return { collapsed, toggle };
}

/**
 * 작업 중에도 보이는 작은 회의실 (채팅 영역 오른쪽 아래).
 * 그림 위를 눌러도 아래 화면이 눌리도록(클릭 통과) 하고, 접기 버튼만 누를 수 있어요.
 */
export function TeamRoomDock({ activity = null, collapsed, onToggle }: { activity?: TeamActivity | null; collapsed: boolean; onToggle: () => void }) {
  const toggle = onToggle;
  return (
    <div className="pointer-events-none absolute bottom-3 right-4 z-20 hidden w-[200px] lg:block" data-team-dock>
      {!collapsed && (
        <div className="opacity-95 drop-shadow-lg">
          <Room activity={activity} small />
        </div>
      )}
      <button
        onClick={toggle}
        className="pointer-events-auto ml-auto mt-1.5 flex items-center gap-1 rounded-full bg-white/95 px-2 py-1 text-[11px] text-gray-600 shadow ring-1 ring-black/10 hover:text-gray-900"
        aria-label={collapsed ? "팀 회의실 펼치기" : "팀 회의실 접기"}
        aria-expanded={!collapsed}
      >
        {collapsed ? (
          <>
            {TEAM_ORDER.map((id) => (
              <TeamAvatar key={id} id={id} size={16} />
            ))}
            <span className="ml-0.5">회의실 ▴</span>
          </>
        ) : (
          "회의실 접기 ▾"
        )}
      </button>
    </div>
  );
}
