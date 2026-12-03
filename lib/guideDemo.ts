import type { FieldKey, GuideChange } from "./guides";

// ---- 데모 (API 키 없을 때): 간단한 규칙으로 수정안 ----

const quoted = (text: string) => [...text.matchAll(/["“'‘]([^"”'’]{1,60})["”'’]/g)].map((m) => m[1].trim()).filter(Boolean);

export function demoGuideChat(text: string): { reply: string; changes: GuideChange[] } {
  const changes: GuideChange[] = [];
  const hex = text.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/)?.[0];
  if (hex) {
    const field: FieldKey = /배경/.test(text) ? "colors.bg" : /글자|텍스트/.test(text) ? "colors.text" : "colors.accent";
    changes.push({ field, op: "set", value: hex, reason: "요청한 색으로 바꿔요 (데모)" });
  }
  const words = quoted(text);
  if (words.length) {
    const field: FieldKey | null = /금지|쓰지\s*말/.test(text)
      ? "voice.avoid"
      : /섹션/.test(text)
        ? "sections.required"
        : /꼭|필수\s*표현|항상\s*써/.test(text)
          ? "voice.mustUse"
          : /말투|톤/.test(text)
            ? "voice.tone"
            : /사진|이미지/.test(text)
              ? "imagery.rules"
              : null;
    if (field === "voice.tone") changes.push({ field, op: "set", value: words[0], reason: "요청한 말투로 바꿔요 (데모)" });
    else if (field) for (const w of words) changes.push({ field, op: /빼|삭제|지워/.test(text) && field !== "voice.avoid" ? "remove" : "add", value: w, reason: "요청한 대로 목록에 반영해요 (데모)" });
  }
  if (/왼쪽\s*정렬/.test(text)) changes.push({ field: "visual.align", op: "set", value: "left", reason: "왼쪽 정렬로 (데모)" });
  if (/가운데\s*정렬/.test(text)) changes.push({ field: "visual.align", op: "set", value: "center", reason: "가운데 정렬로 (데모)" });
  return {
    reply: changes.length
      ? `데모 모드: 수정안 ${changes.length}개를 만들었어요. 확인하고 적용해 주세요. API 키를 넣으면 Claude가 문장으로 한 요청과 가이드 문서도 읽고 수정안을 만들어요.`
      : '데모 모드에서는 "포인트 색을 #1a3d7c로", "금지어 \\"최저가\\" 추가", "꼭 넣을 섹션 \\"브랜드 스토리\\""처럼 색 값과 따옴표로 말해 주세요.',
    changes,
  };
}
