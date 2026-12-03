"use client";

import { useState } from "react";
import { PREPARED_EXAMPLE } from "@/lib/promo";

// 기획전: 기획·카피가 이미 정해져 있으면 붙여 넣고 그 단계를 건너뜁니다 (Claude 호출 없음).
export default function PromoStart({ onStart }: { onStart: (text: string, skipCopy: boolean) => void }) {
  const [open, setOpen] = useState(false);
  const [skipCopy, setSkipCopy] = useState(true);
  const [text, setText] = useState("");

  return (
    <div className="mb-5 rounded-xl border border-gray-200 bg-white p-4 text-left shadow-sm" data-promo-start>
      <p className="font-semibold text-gray-800">기획·카피가 이미 정해져 있나요?</p>
      <p className="mt-1 text-xs leading-relaxed text-gray-500">
        정해진 단계는 건너뛰고 바로 다음 단계로 갈 수 있어요. 붙여 넣은 내용으로 섹션을 나누는 데는 비용이 들지 않아요.
      </p>

      {!open ? (
        <button
          onClick={() => setOpen(true)}
          className="mt-3 w-full rounded-lg bg-gray-900 px-3 py-2 text-sm font-medium text-white"
        >
          ⏭️ 준비된 기획·카피로 시작
        </button>
      ) : (
        <div className="mt-3 space-y-3">
          <fieldset className="space-y-1.5 text-sm">
            <legend className="mb-1 text-xs font-semibold text-gray-500">건너뛸 단계</legend>
            <label className="flex items-center gap-2 text-gray-400">
              <input type="checkbox" checked disabled /> 1 기획 건너뛰기 (아래 내용으로 섹션 구성)
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={skipCopy} onChange={(e) => setSkipCopy(e.target.checked)} aria-label="카피 건너뛰기" />
              2 카피 건너뛰기 (아래 문구를 그대로 사용)
            </label>
            <p className="pl-6 text-xs text-gray-400">
              {skipCopy ? "바로 3 이미지 단계로 넘어가요." : "카피는 2 카피 단계에서 챗봇(나비)이 써요."}
            </p>
          </fieldset>
          <div>
            <div className="mb-1 flex items-center justify-between text-xs font-semibold text-gray-500">
              <label htmlFor="promo-prepared">준비된 기획·카피</label>
              <button type="button" onClick={() => setText(PREPARED_EXAMPLE)} className="font-normal text-brand underline">
                예시 넣기
              </button>
            </div>
            <textarea
              id="promo-prepared"
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={10}
              placeholder={"# 섹션 이름 줄로 나눠 주세요.\n섹션 안: 첫 줄 헤드카피, 둘째 줄 소제목, 나머지 본문, - 로 시작하면 포인트.\n맨 위에 기획전명: / 기간: / 타겟: 을 적으면 기획 정보로 들어가요.\n비워 두면 기본 섹션 틀만 만들어요."}
              className="w-full resize-y rounded-lg border border-gray-300 px-3 py-2 font-mono text-xs leading-relaxed outline-none focus:border-brand"
            />
          </div>
          <div className="flex gap-2">
            <button onClick={() => setOpen(false)} className="rounded-lg border border-gray-300 px-3 py-2 text-sm hover:bg-gray-50">
              취소
            </button>
            <button
              onClick={() => onStart(text, skipCopy)}
              className="flex-1 rounded-lg bg-brand px-3 py-2 text-sm font-semibold text-white"
            >
              {skipCopy ? "기획·카피 건너뛰고 시작" : "기획 건너뛰고 시작"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
