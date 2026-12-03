// 상세페이지 레이아웃 트리.
// 기획안 + 템플릿 → 오토레이아웃 노드 트리 하나를 만들고,
// 미리보기(React)·PNG·피그마 플러그인이 모두 이 트리를 그대로 그립니다. 그래서 세 결과가 같습니다.
//
// 규칙 (CSS flex ↔ 피그마 오토레이아웃이 1:1로 대응하도록 단순하게 유지)
// - frame: 세로/가로 배치, padding, gap, 배경, 모서리. 자식 정렬은 align(교차축)·justify(주축)
// - 자식은 기본적으로 부모 폭을 꽉 채움(STRETCH). hug=true면 내용 크기, grow=true면 남은 공간을 채움
// - 글자 크기·여백은 채널 폭(860px 기준)에 비례

import type { Category } from "./presets";
import type { EditablePlan, PlanSection } from "./schemas";
import type { Template } from "./templates";

export type EditKey =
  | { kind: "plan"; field: "productName" | "oneLiner" }
  | { kind: "copy"; sectionId: string; field: "headline" | "subhead" | "body" }
  | { kind: "bullet"; sectionId: string; index: number };

interface NodeBase {
  /** 피그마 레이어 이름 (예: "03_특징 / 헤드카피") */
  name: string;
  hug?: boolean;
  grow?: boolean;
}

export interface FrameNode extends NodeBase {
  type: "frame";
  direction: "vertical" | "horizontal";
  wrap?: boolean;
  /** [위, 오른쪽, 아래, 왼쪽] */
  padding: [number, number, number, number];
  gap: number;
  fill?: string;
  radius?: number;
  /** 교차축 정렬 */
  align: "start" | "center";
  /** 주축 정렬 */
  justify?: "start" | "center";
  /** 위쪽 구분선 색 */
  topLine?: string;
  /** PNG 섹션별 저장 파일 이름 */
  exportName?: string;
  children: DesignNode[];
}

export interface TextNode extends NodeBase {
  type: "text";
  text: string;
  size: number;
  weight: number;
  color: string;
  opacity?: number;
  /** 줄 간격 (글자 크기 배수) */
  lineHeight: number;
  /** 자간 (em) */
  letterSpacing: number;
  align: "left" | "center";
  edit?: EditKey;
  placeholder?: string;
}

export interface ImageNode extends NodeBase {
  type: "image";
  /** 브라우저 IndexedDB 이미지 키. 없으면 자리표시 */
  imageId?: string;
  /** 자리표시 비율 (가로/세로) */
  aspect: number;
  radius: number;
  fill: string;
  label: string;
  labelColor: string;
  labelSize: number;
  /** 고정 폭(px). 없으면 부모 폭을 채움 (로고처럼 작은 이미지용) */
  fixedWidth?: number;
  /** 투명 배경을 살려야 하는 이미지 (로고) */
  logo?: boolean;
}

export type DesignNode = FrameNode | TextNode | ImageNode;

const ASPECT = { portrait: 2 / 3, square: 1, landscape: 3 / 2 } as const;
const BULLET_MARK = { check: "✓", dot: "•", line: "—", chip: "" } as const;

const pad2 = (n: number) => String(n).padStart(2, "0");

export function buildDesign(
  plan: EditablePlan | null,
  category: Category,
  t: Template,
  width: number,
  /** 디자인 가이드의 브랜드 로고 (첫 화면 맨 위) */
  logo?: { imageId: string; width: number } | null,
): FrameNode {
  const k = width / 860;
  const px = (n: number) => Math.round(n * k);
  const c = t.colors;
  const align = t.align;
  const crossAlign = align === "center" ? "center" : "start";

  const sections: PlanSection[] =
    plan?.sections ?? category.sections.map((name, i) => ({ id: `default-${i}`, name, goal: "", keyMessage: "", materials: [] }));

  const children: DesignNode[] = [];

  if (plan) {
    children.push({
      type: "frame",
      name: "00_타이틀",
      exportName: "00_타이틀",
      direction: "vertical",
      padding: [px(t.padY * 1.3), px(t.padX), px(t.padY * 1.3), px(t.padX)],
      gap: px(18),
      fill: c.heroBg,
      align: crossAlign,
      children: [
        ...(logo
          ? [
              {
                type: "image",
                name: "00_타이틀 / 로고",
                imageId: logo.imageId,
                aspect: 3,
                radius: 0,
                fill: c.placeholder,
                label: "로고",
                labelColor: c.heroSub,
                labelSize: px(14),
                fixedWidth: px(logo.width),
                hug: true,
                logo: true,
              } satisfies ImageNode,
            ]
          : []),
        {
          type: "text",
          name: "00_타이틀 / 한 줄 소개",
          text: plan.oneLiner,
          size: px(t.size.heroSub),
          weight: 500,
          color: c.heroSub,
          lineHeight: 1.45,
          letterSpacing: 0.02,
          align,
          edit: { kind: "plan", field: "oneLiner" },
          placeholder: "한 줄 소개",
        },
        {
          type: "text",
          name: "00_타이틀 / 제품명",
          text: plan.productName,
          size: px(t.size.heroTitle),
          weight: t.weight.heroTitle,
          color: c.heroText,
          lineHeight: 1.2,
          letterSpacing: t.tracking,
          align,
          edit: { kind: "plan", field: "productName" },
          placeholder: "제품명",
        },
      ],
    });
  }

  sections.forEach((s, i) => {
    const id = `${pad2(i + 1)}_${s.name}`;
    const label = t.sectionLabel === "number" ? pad2(i + 1) : t.sectionLabel === "name" ? s.name : `${pad2(i + 1)}  ${s.name}`;
    const copy = s.copy;

    // 글 묶음 (라벨 · 헤드카피 · 소제목 · 본문)
    const texts: DesignNode[] = [
      {
        type: "text",
        name: `${id} / 라벨`,
        text: label,
        size: px(t.size.label),
        weight: 700,
        color: c.accent,
        lineHeight: 1.45,
        letterSpacing: 0.12,
        align,
      },
    ];
    if (copy) {
      texts.push(
        {
          type: "text",
          name: `${id} / 헤드카피`,
          text: copy.headline,
          size: px(t.size.headline),
          weight: t.weight.headline,
          color: c.text,
          lineHeight: 1.3,
          letterSpacing: t.tracking,
          align,
          edit: { kind: "copy", sectionId: s.id, field: "headline" },
          placeholder: "헤드카피",
        },
        {
          type: "text",
          name: `${id} / 소제목`,
          text: copy.subhead,
          size: px(t.size.subhead),
          weight: 500,
          color: c.text,
          opacity: 0.85,
          lineHeight: 1.45,
          letterSpacing: 0,
          align,
          edit: { kind: "copy", sectionId: s.id, field: "subhead" },
          placeholder: "소제목",
        },
        {
          type: "text",
          name: `${id} / 본문`,
          text: copy.body,
          size: px(t.size.body),
          weight: 400,
          color: c.sub,
          lineHeight: 1.7,
          letterSpacing: 0,
          align,
          edit: { kind: "copy", sectionId: s.id, field: "body" },
          placeholder: "본문",
        },
      );
    } else {
      texts.push({
        type: "text",
        name: `${id} / 핵심 메시지`,
        text: s.keyMessage || "카피가 들어갈 자리",
        size: px(t.size.headline * 0.8),
        weight: t.weight.headline,
        color: c.sub,
        opacity: 0.6,
        lineHeight: 1.3,
        letterSpacing: t.tracking,
        align,
      });
    }

    const blocks: DesignNode[] = [
      {
        type: "frame",
        name: `${id} / 글`,
        direction: "vertical",
        padding: [0, px(t.padX), 0, px(t.padX)],
        gap: px(20),
        align: crossAlign,
        children: texts,
      },
    ];

    // 이미지 (기획 전에는 3섹션마다 하나를 글 위주로)
    const image = s.image;
    const hasPicture = image ? image.shotType !== "이미지 없음" : i % 3 !== 2;
    if (hasPicture) {
      const picture: ImageNode = {
        type: "image",
        name: `${id} / 이미지`,
        imageId: image?.imageId,
        aspect: image ? ASPECT[image.aspect] : 4 / 3,
        radius: t.imageBleed ? 0 : px(t.imageRadius),
        fill: c.placeholder,
        label: image ? (image.status === "generating" ? "이미지 생성 중…" : `${image.shotType} · ${image.concept}`) : "이미지 자리",
        labelColor: c.sub,
        labelSize: px(20),
      };
      blocks.push(
        t.imageBleed
          ? picture
          : {
              type: "frame",
              name: `${id} / 이미지 영역`,
              direction: "vertical",
              padding: [0, px(t.padX), 0, px(t.padX)],
              gap: 0,
              align: "start",
              children: [picture],
            },
      );
    }

    // 포인트
    if (copy && copy.bullets.length) {
      const chip = t.bullet === "chip";
      const boxed = chip || align === "center";
      const mark = BULLET_MARK[t.bullet];
      blocks.push({
        type: "frame",
        name: `${id} / 포인트`,
        direction: chip ? "horizontal" : "vertical",
        wrap: chip,
        padding: [0, px(t.padX), 0, px(t.padX)],
        gap: px(chip ? 12 : 14),
        align: chip ? "center" : crossAlign,
        justify: chip ? crossAlign : undefined,
        children: copy.bullets.map((b, j) => {
          const text: TextNode = {
            type: "text",
            name: `${id} / 포인트 ${j + 1}`,
            text: b,
            size: px(t.size.bullet),
            weight: 400,
            color: c.text,
            lineHeight: 1.45,
            letterSpacing: 0,
            align: "left",
            edit: { kind: "bullet", sectionId: s.id, index: j },
            placeholder: "포인트",
            hug: boxed,
            grow: !boxed,
          };
          return {
            type: "frame",
            name: `${id} / 포인트 ${j + 1} 묶음`,
            direction: "horizontal",
            padding: boxed ? [px(12), px(chip ? 24 : 28), px(12), px(chip ? 24 : 28)] : [0, 0, 0, 0],
            gap: px(12),
            fill: boxed ? c.chipBg : undefined,
            radius: boxed ? (chip ? 999 : px(10)) : undefined,
            align: "start",
            hug: boxed,
            children: mark
              ? [
                  {
                    type: "text",
                    name: `${id} / 포인트 ${j + 1} 기호`,
                    text: mark,
                    size: px(t.size.bullet),
                    weight: 700,
                    color: c.accent,
                    lineHeight: 1.45,
                    letterSpacing: 0,
                    align: "left",
                    hug: true,
                  },
                  text,
                ]
              : [text],
          };
        }),
      });
    }

    const bg = i % 2 ? c.altBg : c.bg;
    children.push({
      type: "frame",
      name: id,
      exportName: id,
      direction: "vertical",
      padding: [px(t.padY), 0, px(t.padY), 0],
      gap: px(52),
      fill: bg,
      align: "start",
      topLine: t.divider && i > 0 && c.bg === c.altBg ? c.placeholder : undefined,
      children: blocks,
    });
  });

  return {
    type: "frame",
    name: plan?.productName ? `상세페이지 · ${plan.productName}` : "상세페이지",
    direction: "vertical",
    padding: [0, 0, 0, 0],
    gap: 0,
    fill: c.bg,
    align: "start",
    children,
  };
}

/** 미리보기에서 고친 글자를 기획안에 반영합니다 */
export function applyEdit(plan: EditablePlan, key: EditKey, value: string): EditablePlan {
  if (key.kind === "plan") return { ...plan, [key.field]: value };
  return {
    ...plan,
    sections: plan.sections.map((s) => {
      if (s.id !== key.sectionId) return s;
      const copy = s.copy ?? { headline: "", subhead: "", body: "", bullets: [] };
      if (key.kind === "copy") return { ...s, copy: { ...copy, [key.field]: value } };
      const bullets = copy.bullets.map((b, j) => (j === key.index ? value : b)).filter((b) => b.trim());
      return { ...s, copy: { ...copy, bullets } };
    }),
  };
}
