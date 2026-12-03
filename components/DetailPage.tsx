"use client";

import type { CSSProperties } from "react";
import { useImageUrl } from "@/lib/imagedb";
import type { Category } from "@/lib/presets";
import type { EditablePlan, PlanSection, SectionCopy, SectionImage } from "@/lib/schemas";
import type { Template } from "@/lib/templates";

// 실제 채널 폭(860px 등)으로 그리는 상세페이지. 화면에서는 줄여서 보여주고, PNG는 이 크기 그대로 저장합니다.
// 스타일은 템플릿 값으로만 정해서(인라인 스타일) 피그마 내보내기와 똑같이 맞출 수 있게 합니다.

const FONT = '"Pretendard Variable", Pretendard, -apple-system, system-ui, sans-serif';
const ASPECT_RATIO = { portrait: "2 / 3", square: "1 / 1", landscape: "3 / 2" } as const;

interface Props {
  plan: EditablePlan | null;
  category: Category;
  template: Template;
  width: number;
  editable: boolean;
  onChange: (plan: EditablePlan) => void;
}

export default function DetailPage({ plan, category, template: t, width, editable, onChange }: Props) {
  const k = width / 860;
  const px = (n: number) => Math.round(n * k);
  const c = t.colors;

  const sections: PlanSection[] =
    plan?.sections ??
    category.sections.map((name, i) => ({ id: `default-${i}`, name, goal: "", keyMessage: "", materials: [] }));

  const setPlan = (patch: Partial<EditablePlan>) => plan && onChange({ ...plan, ...patch });
  const setCopy = (id: string, patch: Partial<SectionCopy>) =>
    plan &&
    onChange({
      ...plan,
      sections: plan.sections.map((s) =>
        s.id === id ? { ...s, copy: { ...(s.copy ?? { headline: "", subhead: "", body: "", bullets: [] }), ...patch } } : s,
      ),
    });

  const canEdit = editable && Boolean(plan);
  const heading: CSSProperties = { letterSpacing: `${t.tracking}em`, margin: 0, whiteSpace: "pre-wrap" };

  return (
    <div
      data-detail-page
      style={{
        width,
        fontFamily: FONT,
        color: c.text,
        background: c.bg,
        textAlign: t.align,
        wordBreak: "keep-all",
        overflowWrap: "break-word",
        lineHeight: 1.45,
      }}
    >
      {plan && (
        <section data-export-section="00_타이틀" style={{ background: c.heroBg, padding: `${px(t.padY * 1.3)}px ${px(t.padX)}px` }}>
          <Text
            as="p"
            value={plan.oneLiner}
            editable={canEdit}
            onCommit={(oneLiner) => setPlan({ oneLiner })}
            placeholder="한 줄 소개"
            style={{ margin: 0, color: c.heroSub, fontSize: px(t.size.heroSub), fontWeight: 500, letterSpacing: "0.02em" }}
          />
          <Text
            as="h1"
            value={plan.productName}
            editable={canEdit}
            onCommit={(productName) => setPlan({ productName })}
            placeholder="제품명"
            style={{
              ...heading,
              marginTop: px(18),
              color: c.heroText,
              fontSize: px(t.size.heroTitle),
              fontWeight: t.weight.heroTitle,
              lineHeight: 1.2,
            }}
          />
        </section>
      )}

      {sections.map((s, i) => {
        const copy = s.copy;
        const label =
          t.sectionLabel === "number" ? String(i + 1).padStart(2, "0") : t.sectionLabel === "name" ? s.name : `${String(i + 1).padStart(2, "0")}  ${s.name}`;
        return (
          <section
            key={s.id}
            data-export-section={`${String(i + 1).padStart(2, "0")}_${s.name}`}
            style={{
              background: i % 2 ? c.altBg : c.bg,
              padding: `${px(t.padY)}px ${px(t.padX)}px`,
              borderTop: t.divider && i > 0 && c.bg === c.altBg ? `1px solid ${c.placeholder}` : undefined,
            }}
          >
            <p
              style={{
                margin: 0,
                color: c.accent,
                fontSize: px(t.size.label),
                fontWeight: 700,
                letterSpacing: "0.12em",
              }}
            >
              {label}
            </p>

            {copy ? (
              <>
                <Text
                  as="h2"
                  value={copy.headline}
                  editable={canEdit}
                  onCommit={(headline) => setCopy(s.id, { headline })}
                  placeholder="헤드카피"
                  style={{ ...heading, marginTop: px(22), fontSize: px(t.size.headline), fontWeight: t.weight.headline, lineHeight: 1.3 }}
                />
                <Text
                  as="p"
                  value={copy.subhead}
                  editable={canEdit}
                  onCommit={(subhead) => setCopy(s.id, { subhead })}
                  placeholder="소제목"
                  style={{ margin: `${px(16)}px 0 0`, fontSize: px(t.size.subhead), fontWeight: 500, color: c.text, opacity: 0.85 }}
                />
                <Text
                  as="p"
                  value={copy.body}
                  editable={canEdit}
                  onCommit={(body) => setCopy(s.id, { body })}
                  placeholder="본문"
                  style={{ margin: `${px(26)}px 0 0`, fontSize: px(t.size.body), color: c.sub, lineHeight: 1.7, whiteSpace: "pre-wrap" }}
                />
              </>
            ) : (
              <p
                style={{
                  ...heading,
                  marginTop: px(22),
                  fontSize: px(t.size.headline * 0.8),
                  fontWeight: t.weight.headline,
                  color: c.sub,
                  opacity: 0.6,
                }}
              >
                {s.keyMessage || "카피가 들어갈 자리"}
              </p>
            )}

            <SectionPicture image={s.image} index={i} template={t} px={px} name={s.name} />

            {copy && copy.bullets.length > 0 && (
              <Bullets
                bullets={copy.bullets}
                template={t}
                px={px}
                editable={canEdit}
                onCommit={(bullets) => setCopy(s.id, { bullets })}
              />
            )}
          </section>
        );
      })}
    </div>
  );
}

/** 미리보기에서 바로 고칠 수 있는 글자. 포커스를 잃을 때 반영합니다. */
function Text({
  as: Tag,
  value,
  editable,
  onCommit,
  placeholder,
  style,
}: {
  as: "h1" | "h2" | "p" | "span";
  value: string;
  editable: boolean;
  onCommit: (value: string) => void;
  placeholder: string;
  style: CSSProperties;
}) {
  if (!editable) return <Tag style={style}>{value}</Tag>;
  return (
    <Tag
      // 값이 바뀌면 다시 그려 DOM과 상태를 맞춥니다
      key={value}
      className="dp-edit"
      contentEditable="plaintext-only"
      suppressContentEditableWarning
      spellCheck={false}
      data-placeholder={placeholder}
      aria-label={placeholder}
      style={style}
      onBlur={(e) => {
        const next = e.currentTarget.innerText.replace(/\n{3,}/g, "\n\n").trim();
        if (next !== value) onCommit(next);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") e.currentTarget.blur();
        if (e.key === "Enter" && Tag !== "p" && !e.nativeEvent.isComposing) {
          e.preventDefault();
          e.currentTarget.blur();
        }
      }}
    >
      {value}
    </Tag>
  );
}

function Bullets({
  bullets,
  template: t,
  px,
  editable,
  onCommit,
}: {
  bullets: string[];
  template: Template;
  px: (n: number) => number;
  editable: boolean;
  onCommit: (bullets: string[]) => void;
}) {
  const c = t.colors;
  const chip = t.bullet === "chip";
  const set = (i: number, v: string) => onCommit(bullets.map((b, j) => (j === i ? v : b)).filter((b) => b.trim()));
  const mark = { check: "✓", dot: "•", line: "—", chip: "" }[t.bullet];

  return (
    <ul
      style={{
        listStyle: "none",
        margin: `${px(40)}px 0 0`,
        padding: 0,
        display: "flex",
        flexDirection: chip ? "row" : "column",
        flexWrap: "wrap",
        gap: px(chip ? 12 : 14),
        alignItems: t.align === "center" ? "center" : "flex-start",
        justifyContent: t.align === "center" ? "center" : "flex-start",
      }}
    >
      {bullets.map((b, i) => (
        <li
          key={`${i}-${b}`}
          style={{
            display: "flex",
            gap: px(12),
            alignItems: "baseline",
            fontSize: px(t.size.bullet),
            color: c.text,
            ...(chip || t.align === "center"
              ? { background: c.chipBg, padding: `${px(12)}px ${px(chip ? 24 : 28)}px`, borderRadius: chip ? 999 : px(10) }
              : {}),
          }}
        >
          {mark && <span style={{ color: c.accent, fontWeight: 700 }}>{mark}</span>}
          <Text as="span" value={b} editable={editable} onCommit={(v) => set(i, v)} placeholder="포인트" style={{}} />
        </li>
      ))}
    </ul>
  );
}

function SectionPicture({
  image,
  index,
  template: t,
  px,
  name,
}: {
  image: SectionImage | undefined;
  index: number;
  template: Template;
  px: (n: number) => number;
  name: string;
}) {
  const url = useImageUrl(image?.imageId);
  // 이미지 기획 전에는 3섹션마다 하나씩 글 위주 섹션으로 둡니다
  if (image ? image.shotType === "이미지 없음" : index % 3 === 2) return null;

  const box: CSSProperties = {
    marginTop: px(56),
    marginLeft: t.imageBleed ? -px(t.padX) : 0,
    marginRight: t.imageBleed ? -px(t.padX) : 0,
    borderRadius: t.imageBleed ? 0 : px(t.imageRadius),
    overflow: "hidden",
  };
  if (url) {
    return (
      <div style={box}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt={`${name} 이미지`} style={{ display: "block", width: "100%", height: "auto" }} />
      </div>
    );
  }
  return (
    <div
      style={{
        ...box,
        aspectRatio: image ? ASPECT_RATIO[image.aspect] : "4 / 3",
        background: t.colors.placeholder,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        textAlign: "center",
        padding: px(40),
        color: t.colors.sub,
        fontSize: px(20),
        lineHeight: 1.6,
      }}
    >
      {image ? (image.status === "generating" ? "이미지 생성 중…" : `${image.shotType} · ${image.concept}`) : "이미지 자리"}
    </div>
  );
}
