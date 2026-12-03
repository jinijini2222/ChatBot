// 디자인 시스템 가이드: 브랜드별 · 제품 시리즈별 규칙.
// - 시리즈 가이드는 브랜드 가이드를 물려받고, 시리즈에 적은 값만 덮어씁니다 (목록은 합침)
// - 가이드 수정은 "필드 · 동작 · 값" 단위로만 하고, 필드마다 값을 검사합니다 (챗봇 수정안도 같은 길로)
// - 브라우저·서버 공용 (네트워크 없이 계산만)

import type { Category } from "./presets";
import { TEMPLATES, type Template, type TemplateId } from "./templates";

export const COLOR_KEYS = ["accent", "text", "sub", "bg", "altBg", "heroBg", "heroText", "heroSub", "chipBg"] as const;
export type ColorKey = (typeof COLOR_KEYS)[number];
export const COLOR_LABEL: Record<ColorKey, string> = {
  accent: "포인트 색",
  text: "글자 색",
  sub: "보조 글자 색",
  bg: "배경 색",
  altBg: "번갈아 쓰는 배경 색",
  heroBg: "첫 화면 배경 색",
  heroText: "첫 화면 글자 색",
  heroSub: "첫 화면 보조 글자 색",
  chipBg: "포인트 상자 배경 색",
};

export interface GuideContent {
  visual: {
    baseTemplate?: TemplateId;
    colors: Partial<Record<ColorKey, string>>;
    align?: "center" | "left";
    headlineWeight?: number;
    sizeScale?: number;
    tracking?: number;
    imageRadius?: number;
    /** 브랜드 글꼴 이름 (미리보기는 Pretendard로 그리고, 디자이너 후편집용으로 기록) */
    fontNote?: string;
  };
  voice: { tone?: string; mustUse: string[]; avoid: string[]; naming: string[] };
  imagery: { style?: string; rules: string[]; logoImageId?: string; logoPosition?: "top" | "none"; logoWidth?: number };
  sections: { required: string[]; notes?: string };
}

export interface GuideVersion {
  at: string;
  summary: string;
  content: GuideContent;
}

export interface Guide {
  id: string;
  kind: "brand" | "series";
  /** 시리즈일 때 속한 브랜드 */
  brandId?: string;
  name: string;
  description?: string;
  content: GuideContent;
  createdAt: string;
  updatedAt: string;
  /** 고치기 전 내용 (최근 것이 앞) */
  history?: GuideVersion[];
}

export type GuideSummary = Omit<Guide, "history"> & { versions: number };

export const emptyContent = (): GuideContent => ({
  visual: { colors: {} },
  voice: { mustUse: [], avoid: [], naming: [] },
  imagery: { rules: [] },
  sections: { required: [] },
});

// ---------- 필드 목록 (챗봇 수정안 · 직접 편집 · 검사가 모두 이 목록을 씀) ----------

type Kind = "color" | "enum" | "number" | "text" | "list";
interface FieldDef {
  label: string;
  kind: Kind;
  options?: readonly string[];
  optionLabels?: Record<string, string>;
  min?: number;
  max?: number;
  step?: number;
  hint?: string;
  get: (c: GuideContent) => unknown;
  set: (c: GuideContent, v: unknown) => void;
}

const TEMPLATE_IDS = TEMPLATES.map((t) => t.id);

export const FIELD_KEYS = [
  ...COLOR_KEYS.map((k) => `colors.${k}` as const),
  "visual.baseTemplate",
  "visual.align",
  "visual.headlineWeight",
  "visual.sizeScale",
  "visual.tracking",
  "visual.imageRadius",
  "visual.fontNote",
  "voice.tone",
  "voice.mustUse",
  "voice.avoid",
  "voice.naming",
  "imagery.style",
  "imagery.rules",
  "imagery.logoPosition",
  "imagery.logoWidth",
  "sections.required",
  "sections.notes",
] as const;
export type FieldKey = (typeof FIELD_KEYS)[number];

export const FIELDS: Record<FieldKey, FieldDef> = {
  ...(Object.fromEntries(
    COLOR_KEYS.map((k) => [
      `colors.${k}`,
      {
        label: COLOR_LABEL[k],
        kind: "color",
        get: (c: GuideContent) => c.visual.colors[k],
        set: (c: GuideContent, v: unknown) => {
          if (v === undefined) delete c.visual.colors[k];
          else c.visual.colors[k] = v as string;
        },
      } satisfies FieldDef,
    ]),
  ) as Record<`colors.${ColorKey}`, FieldDef>),
  "visual.baseTemplate": {
    label: "기본 템플릿",
    kind: "enum",
    options: TEMPLATE_IDS,
    optionLabels: Object.fromEntries(TEMPLATES.map((t) => [t.id, t.label])),
    get: (c) => c.visual.baseTemplate,
    set: (c, v) => (c.visual.baseTemplate = v as TemplateId | undefined),
  },
  "visual.align": {
    label: "글 정렬",
    kind: "enum",
    options: ["center", "left"],
    optionLabels: { center: "가운데", left: "왼쪽" },
    get: (c) => c.visual.align,
    set: (c, v) => (c.visual.align = v as "center" | "left" | undefined),
  },
  "visual.headlineWeight": {
    label: "제목 굵기",
    kind: "number",
    min: 300,
    max: 900,
    step: 100,
    hint: "300(가늘게) ~ 900(아주 굵게)",
    get: (c) => c.visual.headlineWeight,
    set: (c, v) => (c.visual.headlineWeight = v as number | undefined),
  },
  "visual.sizeScale": {
    label: "글자 크기 배율",
    kind: "number",
    min: 0.8,
    max: 1.25,
    step: 0.05,
    hint: "1이 기본, 0.8 ~ 1.25",
    get: (c) => c.visual.sizeScale,
    set: (c, v) => (c.visual.sizeScale = v as number | undefined),
  },
  "visual.tracking": {
    label: "제목 자간(em)",
    kind: "number",
    min: -0.08,
    max: 0.1,
    step: 0.01,
    hint: "-0.08 ~ 0.1",
    get: (c) => c.visual.tracking,
    set: (c, v) => (c.visual.tracking = v as number | undefined),
  },
  "visual.imageRadius": {
    label: "이미지 모서리(px)",
    kind: "number",
    min: 0,
    max: 48,
    step: 2,
    get: (c) => c.visual.imageRadius,
    set: (c, v) => (c.visual.imageRadius = v as number | undefined),
  },
  "visual.fontNote": {
    label: "브랜드 글꼴",
    kind: "text",
    hint: "미리보기·PNG는 Pretendard로 그리고, 이 이름은 디자이너 후편집용으로 남겨요",
    get: (c) => c.visual.fontNote,
    set: (c, v) => (c.visual.fontNote = v as string | undefined),
  },
  "voice.tone": {
    label: "말투·톤",
    kind: "text",
    get: (c) => c.voice.tone,
    set: (c, v) => (c.voice.tone = v as string | undefined),
  },
  "voice.mustUse": {
    label: "꼭 쓸 표현",
    kind: "list",
    get: (c) => c.voice.mustUse,
    set: (c, v) => (c.voice.mustUse = v as string[]),
  },
  "voice.avoid": {
    label: "쓰지 않을 표현(금지어)",
    kind: "list",
    get: (c) => c.voice.avoid,
    set: (c, v) => (c.voice.avoid = v as string[]),
  },
  "voice.naming": {
    label: "제품명·용어 표기",
    kind: "list",
    hint: "예: 올바름 → 틀림 (\"수분크림 → 수분 크림\")",
    get: (c) => c.voice.naming,
    set: (c, v) => (c.voice.naming = v as string[]),
  },
  "imagery.style": {
    label: "사진 톤·조명·배경",
    kind: "text",
    get: (c) => c.imagery.style,
    set: (c, v) => (c.imagery.style = v as string | undefined),
  },
  "imagery.rules": {
    label: "이미지 규칙",
    kind: "list",
    get: (c) => c.imagery.rules,
    set: (c, v) => (c.imagery.rules = v as string[]),
  },
  "imagery.logoPosition": {
    label: "로고 위치",
    kind: "enum",
    options: ["top", "none"],
    optionLabels: { top: "첫 화면 맨 위", none: "넣지 않음" },
    get: (c) => c.imagery.logoPosition,
    set: (c, v) => (c.imagery.logoPosition = v as "top" | "none" | undefined),
  },
  "imagery.logoWidth": {
    label: "로고 폭(860px 기준)",
    kind: "number",
    min: 60,
    max: 400,
    step: 10,
    get: (c) => c.imagery.logoWidth,
    set: (c, v) => (c.imagery.logoWidth = v as number | undefined),
  },
  "sections.required": {
    label: "꼭 넣을 섹션",
    kind: "list",
    hint: "예: 브랜드 스토리 (맨 끝)",
    get: (c) => c.sections.required,
    set: (c, v) => (c.sections.required = v as string[]),
  },
  "sections.notes": {
    label: "섹션 구성 메모",
    kind: "text",
    get: (c) => c.sections.notes,
    set: (c, v) => (c.sections.notes = v as string | undefined),
  },
};

export const FIELD_GROUPS: { title: string; fields: FieldKey[] }[] = [
  {
    title: "색·글꼴·글자 크기",
    fields: [
      "visual.baseTemplate",
      ...COLOR_KEYS.map((k) => `colors.${k}` as FieldKey),
      "visual.align",
      "visual.headlineWeight",
      "visual.sizeScale",
      "visual.tracking",
      "visual.imageRadius",
      "visual.fontNote",
    ],
  },
  { title: "말투·표현 규칙", fields: ["voice.tone", "voice.mustUse", "voice.avoid", "voice.naming"] },
  { title: "로고·이미지 규칙", fields: ["imagery.style", "imagery.rules", "imagery.logoPosition", "imagery.logoWidth"] },
  { title: "섹션 구성 규칙", fields: ["sections.required", "sections.notes"] },
];

// ---------- 값 검사 ----------

const MAX_TEXT = 400;
const MAX_ITEM = 100;
const MAX_ITEMS = 40;

export function normalizeColor(v: string): string | null {
  const s = v.trim().toLowerCase();
  const short = /^#?([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(s);
  if (short) return `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}`;
  const long = /^#?([0-9a-f]{6})$/.exec(s);
  return long ? `#${long[1]}` : null;
}

/** 한 값을 필드 규칙에 맞게 고침. 맞출 수 없으면 오류 문구 */
function clean(def: FieldDef, raw: unknown): { value: unknown } | { error: string } {
  const text = typeof raw === "number" ? String(raw) : typeof raw === "string" ? raw.trim() : "";
  switch (def.kind) {
    case "color": {
      const c = normalizeColor(text);
      return c ? { value: c } : { error: `색은 #1a2b3c 같은 16진수로 적어 주세요 ("${text}")` };
    }
    case "enum":
      return def.options!.includes(text) ? { value: text } : { error: `${def.label}은(는) ${def.options!.map((o) => def.optionLabels?.[o] ?? o).join(" / ")} 중 하나예요` };
    case "number": {
      const n = Number(text);
      if (!text || !Number.isFinite(n)) return { error: `${def.label}에는 숫자를 넣어 주세요` };
      if (n < def.min! || n > def.max!) return { error: `${def.label}은(는) ${def.min} ~ ${def.max} 사이예요` };
      return { value: Math.round(n * 1000) / 1000 };
    }
    case "text":
      return text ? { value: text.slice(0, MAX_TEXT) } : { error: "빈 값이에요" };
    case "list":
      return text ? { value: text.slice(0, MAX_ITEM) } : { error: "빈 값이에요" };
  }
}

export interface GuideChange {
  field: FieldKey;
  /** set: 값 바꾸기 · clear: 비우기(시리즈는 브랜드 값을 따름) · add/remove: 목록에 넣기/빼기 */
  op: "set" | "clear" | "add" | "remove";
  value: string;
  reason?: string;
}

const cloneContent = (c: GuideContent): GuideContent => JSON.parse(JSON.stringify(c));

export function applyChanges(content: GuideContent, changes: GuideChange[]) {
  const next = cloneContent(content);
  const applied: GuideChange[] = [];
  const rejected: { change: GuideChange; reason: string }[] = [];
  for (const ch of changes) {
    const def = FIELDS[ch.field as FieldKey];
    if (!def) {
      rejected.push({ change: ch, reason: "알 수 없는 항목이에요" });
      continue;
    }
    if (ch.op === "clear") {
      def.set(next, def.kind === "list" ? [] : undefined);
      applied.push(ch);
      continue;
    }
    if (def.kind === "list") {
      if (ch.op !== "add" && ch.op !== "remove" && ch.op !== "set") {
        rejected.push({ change: ch, reason: "목록은 넣기·빼기만 할 수 있어요" });
        continue;
      }
      const list = [...((def.get(next) as string[]) ?? [])];
      if (ch.op === "remove") {
        const idx = list.findIndex((x) => x === ch.value.trim());
        if (idx < 0) {
          rejected.push({ change: ch, reason: `"${ch.value}"이(가) 목록에 없어요` });
          continue;
        }
        list.splice(idx, 1);
      } else {
        const r = clean(def, ch.value);
        if ("error" in r) {
          rejected.push({ change: ch, reason: r.error });
          continue;
        }
        if (list.includes(r.value as string)) {
          rejected.push({ change: ch, reason: `"${r.value}"은(는) 이미 있어요` });
          continue;
        }
        if (list.length >= MAX_ITEMS) {
          rejected.push({ change: ch, reason: `목록은 ${MAX_ITEMS}개까지예요` });
          continue;
        }
        list.push(r.value as string);
      }
      def.set(next, list);
      applied.push(ch);
      continue;
    }
    if (ch.op !== "set") {
      rejected.push({ change: ch, reason: "이 항목은 바꾸기·비우기만 할 수 있어요" });
      continue;
    }
    const r = clean(def, ch.value);
    if ("error" in r) {
      rejected.push({ change: ch, reason: r.error });
      continue;
    }
    def.set(next, r.value);
    applied.push(ch);
  }
  return { content: next, applied, rejected };
}

/** 저장 전에 아무 모양의 내용을 규칙에 맞는 가이드 내용으로 (직접 편집·불러오기 공용) */
export function normalizeContent(raw: unknown): GuideContent {
  const out = emptyContent();
  if (!raw || typeof raw !== "object") return out;
  const src = raw as GuideContent;
  for (const key of FIELD_KEYS) {
    const def = FIELDS[key];
    let value: unknown;
    try {
      value = def.get(src);
    } catch {
      continue;
    }
    if (value === undefined || value === null || value === "") continue;
    if (def.kind === "list") {
      if (!Array.isArray(value)) continue;
      const items = [...new Set(value.map((v) => String(v).trim().slice(0, MAX_ITEM)).filter(Boolean))].slice(0, MAX_ITEMS);
      def.set(out, items);
    } else {
      const r = clean(def, value);
      if ("value" in r) def.set(out, r.value);
    }
  }
  const logo = src.imagery?.logoImageId;
  if (typeof logo === "string" && /^[a-z0-9-]{6,64}$/.test(logo)) out.imagery.logoImageId = logo;
  return out;
}

// ---------- 브랜드 + 시리즈 합치기 ----------

const uniq = (...lists: (string[] | undefined)[]) => [...new Set(lists.flatMap((l) => l ?? []))];

export function mergeContent(brand: GuideContent, series?: GuideContent | null): GuideContent {
  if (!series) return cloneContent(brand);
  const pick = <T>(a: T | undefined, b: T | undefined) => (b !== undefined && b !== "" ? b : a);
  return {
    visual: {
      baseTemplate: pick(brand.visual.baseTemplate, series.visual.baseTemplate),
      colors: { ...brand.visual.colors, ...series.visual.colors },
      align: pick(brand.visual.align, series.visual.align),
      headlineWeight: pick(brand.visual.headlineWeight, series.visual.headlineWeight),
      sizeScale: pick(brand.visual.sizeScale, series.visual.sizeScale),
      tracking: pick(brand.visual.tracking, series.visual.tracking),
      imageRadius: pick(brand.visual.imageRadius, series.visual.imageRadius),
      fontNote: pick(brand.visual.fontNote, series.visual.fontNote),
    },
    voice: {
      tone: [brand.voice.tone, series.voice.tone].filter(Boolean).join(" / ") || undefined,
      mustUse: uniq(brand.voice.mustUse, series.voice.mustUse),
      avoid: uniq(brand.voice.avoid, series.voice.avoid),
      naming: uniq(brand.voice.naming, series.voice.naming),
    },
    imagery: {
      style: [brand.imagery.style, series.imagery.style].filter(Boolean).join(" / ") || undefined,
      rules: uniq(brand.imagery.rules, series.imagery.rules),
      logoImageId: pick(brand.imagery.logoImageId, series.imagery.logoImageId),
      logoPosition: pick(brand.imagery.logoPosition, series.imagery.logoPosition),
      logoWidth: pick(brand.imagery.logoWidth, series.imagery.logoWidth),
    },
    sections: {
      required: uniq(brand.sections.required, series.sections.required),
      notes: [brand.sections.notes, series.sections.notes].filter(Boolean).join(" / ") || undefined,
    },
  };
}

/** 작업에 고른 가이드(브랜드 또는 시리즈)의 최종 내용 */
export function effectiveGuide(guides: Pick<Guide, "id" | "kind" | "brandId" | "name" | "content">[], id: string | undefined | null) {
  if (!id) return null;
  const g = guides.find((x) => x.id === id);
  if (!g) return null;
  if (g.kind === "brand") return { id: g.id, label: g.name, content: cloneContent(g.content) };
  const brand = guides.find((x) => x.id === g.brandId);
  return {
    id: g.id,
    label: brand ? `${brand.name} › ${g.name}` : g.name,
    content: brand ? mergeContent(brand.content, g.content) : cloneContent(g.content),
  };
}
export type EffectiveGuide = NonNullable<ReturnType<typeof effectiveGuide>>;

// ---------- 상세페이지에 적용 ----------

/** 가이드의 기본 템플릿 (없으면 작업에서 고른 템플릿) */
export const guideTemplateId = (g: GuideContent | null | undefined, fallback: TemplateId) => g?.visual.baseTemplate ?? fallback;

/** 템플릿 값에 가이드의 색·글자 규칙을 덮어씀 */
export function applyGuideToTemplate(t: Template, g: GuideContent | null | undefined): Template {
  if (!g) return t;
  const v = g.visual;
  const scale = v.sizeScale ?? 1;
  const size = Object.fromEntries(Object.entries(t.size).map(([k, n]) => [k, Math.round(n * scale)])) as Template["size"];
  return {
    ...t,
    colors: { ...t.colors, ...v.colors },
    align: v.align ?? t.align,
    size,
    weight: v.headlineWeight ? { heroTitle: v.headlineWeight, headline: v.headlineWeight } : t.weight,
    tracking: v.tracking ?? t.tracking,
    imageRadius: v.imageRadius ?? t.imageRadius,
    imageBleed: v.imageRadius !== undefined && v.imageRadius > 0 ? false : t.imageBleed,
  };
}

/** 로고를 첫 화면에 넣을지 */
export function guideLogo(g: GuideContent | null | undefined): { imageId: string; width: number } | null {
  if (!g?.imagery.logoImageId || g.imagery.logoPosition === "none") return null;
  return { imageId: g.imagery.logoImageId, width: g.imagery.logoWidth ?? 160 };
}

/** 카피 경고·검수용: 제품군 위험 표현 + 가이드 금지어 */
export function withGuideWords(category: Category, g: GuideContent | null | undefined): Category {
  if (!g?.voice.avoid.length) return category;
  return { ...category, riskyWords: uniq(category.riskyWords, g.voice.avoid) };
}

/** Claude에게 주는 가이드 설명. 용도마다 필요한 부분만 */
export function guideText(g: GuideContent | null | undefined, label: string, purpose: "plan" | "copy" | "image" | "review"): string {
  if (!g) return "";
  const lines: string[] = [];
  const list = (title: string, items: string[]) => items.length && lines.push(`- ${title}: ${items.join(" · ")}`);
  if (purpose !== "image") {
    if (g.voice.tone) lines.push(`- 말투·톤: ${g.voice.tone}`);
    list("꼭 쓸 표현", g.voice.mustUse);
    list("쓰지 않을 표현(금지어)", g.voice.avoid);
    list("제품명·용어 표기 (올바름 → 틀림)", g.voice.naming);
  }
  if (purpose === "plan") {
    list("꼭 넣을 섹션", g.sections.required);
    if (g.sections.notes) lines.push(`- 섹션 구성 메모: ${g.sections.notes}`);
  }
  if (purpose === "image" || purpose === "review") {
    if (g.imagery.style) lines.push(`- 사진 톤·조명·배경: ${g.imagery.style}`);
    list("이미지 규칙", g.imagery.rules);
  }
  if (!lines.length) return "";
  return `<디자인 가이드: ${label}>
이 브랜드의 디자인 시스템 가이드입니다. 아래 규칙을 지키세요. 단, 근거 없는 수치·효능을 지어내지 않는 원칙이 가이드보다 우선합니다.
${lines.join("\n")}
</디자인 가이드>`;
}

/** 화면에 보여줄 값 */
export function displayValue(key: FieldKey, value: unknown): string {
  const def = FIELDS[key];
  if (value === undefined || value === null || value === "") return "(비어 있음)";
  if (Array.isArray(value)) return value.length ? value.join(", ") : "(비어 있음)";
  if (def.kind === "enum") return def.optionLabels?.[String(value)] ?? String(value);
  return String(value);
}

/** 가이드의 "꼭 넣을 섹션" 중 빠진 것을 기획안 끝에 더합니다 (이름에 포함되면 있는 것으로 봄) */
export function addRequiredSections<S extends { id: string; name: string; goal: string; keyMessage: string; materials: string[] }>(
  sections: S[],
  g: GuideContent | null | undefined,
  make: (name: string, index: number) => S,
): S[] {
  const required = g?.sections.required ?? [];
  const norm = (s: string) => s.replace(/\s+/g, "").toLowerCase();
  const missing = required.filter((r) => !sections.some((s) => norm(s.name).includes(norm(r)) || norm(r).includes(norm(s.name))));
  return [...sections, ...missing.map((name, i) => make(name, sections.length + i))];
}
