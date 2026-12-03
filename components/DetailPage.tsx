"use client";

import type { CSSProperties } from "react";
import { applyEdit, buildDesign, type DesignNode, type EditKey, type FrameNode, type ImageNode, type TextNode } from "@/lib/design";
import { useImageUrl } from "@/lib/imagedb";
import type { Category } from "@/lib/presets";
import type { EditablePlan } from "@/lib/schemas";
import type { Template } from "@/lib/templates";

// 레이아웃 트리(lib/design.ts)를 실제 채널 폭 그대로 그립니다.
// 화면에서는 줄여서 보여주고, PNG는 이 크기 그대로 저장하며, 피그마 플러그인도 같은 트리로 만듭니다.

export const PAGE_FONT = '"Pretendard Variable", Pretendard, -apple-system, system-ui, sans-serif';

interface Props {
  plan: EditablePlan | null;
  category: Category;
  template: Template;
  width: number;
  editable: boolean;
  onChange: (plan: EditablePlan) => void;
  /** 디자인 가이드의 로고 */
  logo?: { imageId: string; width: number } | null;
}

export default function DetailPage({ plan, category, template, width, editable, onChange, logo }: Props) {
  const root = buildDesign(plan, category, template, width, logo);
  const onEdit = plan && editable ? (key: EditKey, value: string) => onChange(applyEdit(plan, key, value)) : undefined;
  return (
    <div data-detail-page style={{ width, fontFamily: PAGE_FONT, wordBreak: "keep-all", overflowWrap: "break-word" }}>
      <Node node={root} onEdit={onEdit} />
    </div>
  );
}

type OnEdit = ((key: EditKey, value: string) => void) | undefined;

/** 자식이 부모 안에서 차지하는 방식 (STRETCH / HUG / GROW) */
function sizing(node: DesignNode, parent?: FrameNode): CSSProperties {
  if (!parent) return {};
  if (node.grow) return { flex: "1 1 0", minWidth: 0 };
  if (parent.direction === "vertical") return node.hug ? { alignSelf: "auto" } : { alignSelf: "stretch" };
  return { flex: "0 0 auto" };
}

function Node({ node, parent, onEdit }: { node: DesignNode; parent?: FrameNode; onEdit: OnEdit }) {
  if (node.type === "text") return <Text node={node} style={sizing(node, parent)} onEdit={onEdit} />;
  if (node.type === "image") return <Picture node={node} style={sizing(node, parent)} />;
  const f = node;
  return (
    <div
      data-export-section={f.exportName}
      style={{
        ...sizing(f, parent),
        display: "flex",
        flexDirection: f.direction === "vertical" ? "column" : "row",
        flexWrap: f.wrap ? "wrap" : "nowrap",
        padding: f.padding.map((n) => `${n}px`).join(" "),
        gap: f.gap,
        background: f.fill,
        borderRadius: f.radius,
        borderTop: f.topLine ? `1px solid ${f.topLine}` : undefined,
        alignItems: f.align === "center" ? "center" : "flex-start",
        justifyContent: f.justify === "center" ? "center" : "flex-start",
        boxSizing: "border-box",
      }}
    >
      {f.children.map((child, i) => (
        <Node key={i} node={child} parent={f} onEdit={onEdit} />
      ))}
    </div>
  );
}

function Text({ node, style, onEdit }: { node: TextNode; style: CSSProperties; onEdit: OnEdit }) {
  const css: CSSProperties = {
    ...style,
    margin: 0,
    fontSize: node.size,
    fontWeight: node.weight,
    color: node.color,
    opacity: node.opacity,
    lineHeight: node.lineHeight,
    letterSpacing: `${node.letterSpacing}em`,
    textAlign: node.align,
    whiteSpace: "pre-wrap",
  };
  const key = node.edit;
  if (!key || !onEdit) return <p style={css}>{node.text}</p>;
  const multiline = key.kind === "copy" && key.field === "body";
  return (
    <p
      // 값이 바뀌면 다시 그려 DOM과 상태를 맞춥니다
      key={node.text}
      className="dp-edit"
      contentEditable="plaintext-only"
      suppressContentEditableWarning
      spellCheck={false}
      data-placeholder={node.placeholder}
      aria-label={node.placeholder}
      style={css}
      onBlur={(e) => {
        const next = e.currentTarget.innerText.replace(/\n{3,}/g, "\n\n").trim();
        if (next !== node.text) onEdit(key, next);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") e.currentTarget.blur();
        if (e.key === "Enter" && !multiline && !e.nativeEvent.isComposing) {
          e.preventDefault();
          e.currentTarget.blur();
        }
      }}
    >
      {node.text}
    </p>
  );
}

function Picture({ node, style }: { node: ImageNode; style: CSSProperties }) {
  const url = useImageUrl(node.imageId);
  const box: CSSProperties = {
    ...style,
    borderRadius: node.radius,
    overflow: "hidden",
    ...(node.fixedWidth ? { width: node.fixedWidth, flex: "0 0 auto" } : {}),
  };
  if (url) {
    return (
      <div style={box}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt={node.name} style={{ display: "block", width: "100%", height: "auto" }} />
      </div>
    );
  }
  return (
    <div
      style={{
        ...box,
        aspectRatio: String(node.aspect),
        background: node.fill,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        textAlign: "center",
        padding: node.fixedWidth ? 0 : node.labelSize * 2,
        boxSizing: "border-box",
        color: node.labelColor,
        fontSize: node.labelSize,
        lineHeight: 1.6,
      }}
    >
      {node.label}
    </div>
  );
}
