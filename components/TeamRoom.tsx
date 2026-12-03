/* eslint-disable @next/next/no-img-element */
import TeamAvatar from "./TeamAvatar";
import { TEAM, TEAM_ORDER, type MemberId } from "@/lib/team";

// 회의실에 둘러앉은 상세페이지 팀 (배경 그림 속 자리에 이름표)
const SEATS: Record<MemberId, { left: string; top: string }> = {
  copywriter: { left: "22%", top: "53%" },
  planner: { left: "50%", top: "47%" },
  designer: { left: "78%", top: "52%" },
  reviewer: { left: "26%", top: "84%" },
  guide: { left: "74%", top: "84%" },
};

export default function TeamRoom() {
  return (
    <div className="text-left" data-team-room>
      <div className="relative overflow-hidden rounded-xl ring-1 ring-black/5">
        <img
          src="/team/meeting.webp"
          alt="회의실에 둘러앉은 상세페이지 팀"
          className="block aspect-square w-full object-cover"
          style={{ imageRendering: "pixelated" }}
          draggable={false}
        />
        {TEAM_ORDER.map((id) => (
          <span
            key={id}
            title={TEAM[id].personality}
            className="absolute -translate-x-1/2 whitespace-nowrap rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-semibold text-gray-800 shadow-sm ring-1 ring-black/10"
            style={SEATS[id]}
          >
            {TEAM[id].name} · {TEAM[id].role}
          </span>
        ))}
      </div>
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
