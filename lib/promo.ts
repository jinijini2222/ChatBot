import type { Category, Channel } from "./presets";
import type { EditablePlan, PlanSection, SectionCopy } from "./schemas";

// 기획전(프로모션) 페이지: 상세페이지와 따로 돌아가는 작업 종류.
// 기획전은 기획·카피가 이미 정해진 경우가 많아, 준비된 내용을 붙여 넣고 그 단계를 건너뛸 수 있습니다.

export type WorkKind = "detail" | "promo";

export const WORK_KINDS: { id: WorkKind; label: string; path: string; title: string }[] = [
  { id: "detail", label: "상세페이지", path: "/", title: "상세페이지 챗봇" },
  { id: "promo", label: "기획전", path: "/promo", title: "기획전 챗봇" },
];
export const workKind = (id: WorkKind) => WORK_KINDS.find((k) => k.id === id) ?? WORK_KINDS[0];

/** 기획전 기본 섹션 흐름 */
export const PROMO_SECTIONS = ["메인 배너", "기획전 소개", "혜택·쿠폰", "대표 상품", "상품 목록", "타임 특가", "구매 혜택 안내", "유의사항"];

/** 기획전 챗봇이 꼭 확인할 정보 */
export const PROMO_MUST_ASK = ["기획전 이름·테마", "진행 기간", "할인율·쿠폰 조건", "참여 상품(대표 상품)", "유의사항(제외 상품·중복 할인)"];

/** 기획전에서 근거 없이 쓰면 안 되는 표현 (제품군 금지어에 더함) */
export const PROMO_RISKY = ["역대 최저가", "전 품목", "선착순 무제한", "오늘만 이 가격"];

/** 기획전용 제품군: 섹션 흐름·확인할 정보·금지어를 기획전에 맞게 바꿉니다 */
export function promoCategory(category: Category): Category {
  return {
    ...category,
    sections: PROMO_SECTIONS,
    mustAsk: PROMO_MUST_ASK,
    riskyWords: [...new Set([...category.riskyWords, ...PROMO_RISKY])],
  };
}
export const categoryFor = (kind: WorkKind | undefined, category: Category) => (kind === "promo" ? promoCategory(category) : category);

export function promoGreeting(category: Category, channel: Channel): string {
  return `안녕하세요! **${channel.label}** 기획전 페이지를 함께 만들어 볼게요. (주력 제품군: ${category.label})

먼저 **기획전 이름(테마)**과 **진행 기간**을 알려주세요.

> 기획·카피가 이미 정해져 있다면 오른쪽 **준비된 기획·카피로 시작**에 붙여 넣고 그 단계를 건너뛸 수 있어요.`;
}

export const PROMO_DEMO_REPLIES = (category: Category) => [
  `좋아요. 이번 기획전의 **혜택**을 알려주세요. (할인율, 쿠폰 조건, 사은품, 무료배송 등)`,
  `**참여 상품**은 무엇인가요? 맨 위에 크게 보여줄 **대표 상품** 1~3개도 알려주세요.`,
  `마지막으로 **유의사항**이에요: 제외 상품, 중복 할인 여부, 쿠폰 사용 조건 등. 아는 것만 알려주셔도 괜찮아요.`,
  `정리해 봤어요.\n\n### 기획전 구성안\n${promoCategory(category)
    .sections.map((s, i) => `${i + 1}. ${s}`)
    .join("\n")}\n\n**📋 기획안 만들기**를 누르면 오른쪽에 정리돼요.\n\n> 지금은 **데모 모드**예요. Claude API 키를 넣으면 입력하신 내용으로 실제 기획안을 만들어요.`,
];

// ---------- 준비된 기획·카피 붙여 넣기 ----------

export const PREPARED_EXAMPLE = `기획전명: 여름 맞이 쿨 세일
기간: 7/1(월) ~ 7/7(일)
타겟: 여름 휴가를 준비하는 20~30대

# 메인 배너
여름 맞이 쿨 세일 최대 50%
7/1 ~ 7/7, 단 7일

# 혜택·쿠폰
3만 원 이상 구매 시 5천 원 쿠폰
- 1인 1회 사용
- 다른 쿠폰과 중복 불가

# 유의사항
일부 상품은 할인에서 제외돼요.`;

const HEADER_KEYS: Record<string, "productName" | "oneLiner" | "target" | "tone" | "priceAndOptions"> = {
  기획전명: "productName",
  기획전: "productName",
  이름: "productName",
  제목: "productName",
  기간: "oneLiner",
  소개: "oneLiner",
  타겟: "target",
  대상: "target",
  톤: "tone",
  톤앤매너: "tone",
  혜택: "priceAndOptions",
};
const COPY_KEYS: Record<string, keyof SectionCopy | "goal" | "keyMessage"> = {
  헤드: "headline",
  헤드카피: "headline",
  제목: "headline",
  서브: "subhead",
  소제목: "subhead",
  본문: "body",
  목적: "goal",
  역할: "goal",
  메시지: "keyMessage",
  핵심: "keyMessage",
};

interface Block {
  name: string;
  lines: string[];
}

const labelled = (line: string) => line.match(/^([가-힣A-Za-z ]{1,8})\s*[:：]\s*(.*)$/);

function toCopy(lines: string[]): { copy: SectionCopy; goal: string; keyMessage: string } {
  const copy: SectionCopy = { headline: "", subhead: "", body: "", bullets: [] };
  let goal = "";
  let keyMessage = "";
  const free: string[] = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const bullet = line.match(/^[-*•·]\s*(.+)$/);
    if (bullet) {
      copy.bullets.push(bullet[1].trim());
      continue;
    }
    const m = labelled(line);
    const key = m ? COPY_KEYS[m[1].trim()] : undefined;
    if (m && key) {
      if (key === "goal") goal = m[2].trim();
      else if (key === "keyMessage") keyMessage = m[2].trim();
      else if (key === "bullets") copy.bullets.push(m[2].trim());
      else copy[key] = copy[key] ? `${copy[key]} ${m[2].trim()}` : m[2].trim();
      continue;
    }
    free.push(line);
  }
  // 이름표 없는 줄: 헤드카피 → 소제목 → 나머지는 본문
  for (const line of free) {
    if (!copy.headline) copy.headline = line;
    else if (!copy.subhead) copy.subhead = line;
    else copy.body = copy.body ? `${copy.body} ${line}` : line;
  }
  return { copy, goal, keyMessage };
}

/**
 * 판매자가 붙여 넣은 기획·카피를 기획안으로 만듭니다 (Claude 호출 없음 · 비용 0).
 * - "# 섹션 이름" 줄로 섹션을 나눕니다. 없으면 빈 줄로 나눈 덩어리를 기본 섹션 순서대로 씁니다.
 * - 첫 섹션 앞의 "기획전명: / 기간: / 타겟: / 톤:" 줄은 기획 정보로 씁니다.
 * - 섹션 안: 첫 줄 헤드카피, 둘째 줄 소제목, 나머지 본문, "- " 줄은 포인트.
 * - skipCopy가 아니면 카피는 비워 두고 섹션 내용은 핵심 메시지로 넣어, 카피는 챗봇이 씁니다.
 */
export function preparedPlan(
  text: string,
  opts: { skipCopy: boolean; channel: Channel; makeId?: (i: number) => string },
): EditablePlan {
  const makeId = opts.makeId ?? ((i: number) => `p${Date.now().toString(36)}${i}`);
  const header: Partial<Record<"productName" | "oneLiner" | "target" | "tone" | "priceAndOptions", string>> = {};
  const blocks: Block[] = [];
  const loose: string[][] = [[]];
  let current: Block | null = null;

  for (const raw of text.replace(/\r/g, "").split("\n")) {
    const line = raw.trim();
    const heading = line.match(/^#{1,3}\s*(.+)$/) ?? line.match(/^\[([^\]]+)\]$/);
    if (heading) {
      current = { name: heading[1].trim(), lines: [] };
      blocks.push(current);
      continue;
    }
    if (current) {
      current.lines.push(raw);
      continue;
    }
    const m = labelled(line);
    const key = m ? HEADER_KEYS[m[1].trim()] : undefined;
    if (m && key) {
      header[key] = m[2].trim();
      continue;
    }
    if (!line) {
      if (loose[loose.length - 1].length) loose.push([]);
    } else loose[loose.length - 1].push(line);
  }
  // 제목 줄(#)이 하나도 없으면 빈 줄로 나눈 덩어리를 기본 섹션 순서대로
  if (!blocks.length) {
    loose
      .filter((b) => b.length)
      .forEach((lines, i) => blocks.push({ name: PROMO_SECTIONS[i] ?? `섹션 ${i + 1}`, lines }));
  }
  // 아무것도 없으면 기본 섹션 틀만
  if (!blocks.length) PROMO_SECTIONS.forEach((name) => blocks.push({ name, lines: [] }));

  const sections: PlanSection[] = blocks.map((b, i) => {
    const { copy, goal, keyMessage } = toCopy(b.lines);
    const hasCopy = Boolean(copy.headline || copy.subhead || copy.body || copy.bullets.length);
    const summary = [copy.headline, copy.subhead, copy.body, ...copy.bullets].filter(Boolean).join(" / ");
    return {
      id: makeId(i),
      name: b.name.slice(0, 40),
      goal: goal || `${b.name} 영역`,
      keyMessage: keyMessage || (opts.skipCopy ? copy.headline : summary),
      materials: [],
      ...(opts.skipCopy ? { copy: hasCopy ? copy : { headline: "", subhead: "", body: "", bullets: [] } } : {}),
    };
  });

  return {
    productName: header.productName || "(기획전 이름)",
    oneLiner: header.oneLiner || "",
    usps: [],
    target: header.target || "",
    priceAndOptions: header.priceAndOptions || "",
    tone: header.tone || opts.channel.tone,
    facts: [],
    productDNA: null,
    sections,
    missing: [],
    skipped: { plan: true, ...(opts.skipCopy ? { copy: true } : {}) },
  };
}

/** 카피만 건너뛰기: 섹션마다 빈 카피 칸을 만들어 직접 채우게 합니다 (이미 쓴 카피는 그대로) */
export function skipCopy(plan: EditablePlan): EditablePlan {
  return {
    ...plan,
    skipped: { ...plan.skipped, copy: true },
    sections: plan.sections.map((s) => (s.copy ? s : { ...s, copy: { headline: s.keyMessage || "", subhead: "", body: "", bullets: [] } })),
  };
}
