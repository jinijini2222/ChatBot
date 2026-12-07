import { z } from "zod";
import { FIELD_KEYS } from "./guides";

// Claude 구조화 출력과 화면 상태가 같은 스키마를 공유합니다.

export const ProductDNASchema = z.object({
  shape: z.string().describe("제품 형태·용기 모양·크기감"),
  colors: z.array(z.string()).describe("주요 색상 (예: 화이트 용기, 민트 캡)"),
  material: z.string().describe("소재·질감·마감"),
  logoAndLabel: z.string().describe("로고·라벨 위치와 문구"),
  packaging: z.string().describe("패키지·구성품"),
  details: z.array(z.string()).describe("이미지 생성 시 반드시 유지할 디테일"),
});
export type ProductDNA = z.infer<typeof ProductDNASchema>;

export const ImageAnalysisSchema = z.object({
  summary: z.string().describe("사진에서 확인되는 제품 특징 요약 (3~5문장)"),
  dna: ProductDNASchema,
});

export const DocAnalysisSchema = z.object({
  summary: z.string().describe("상세페이지에 쓸 수 있는 핵심 정보 요약. 수치·인증은 원문 그대로"),
  facts: z.array(z.object({ label: z.string(), value: z.string() })).describe("스펙·인증·성분 등 확인된 사실"),
});

export const PlanSectionSchema = z.object({
  name: z.string().describe("섹션 이름 (예: 인트로, 핵심 성분)"),
  goal: z.string().describe("이 섹션이 고객에게 주는 역할 한 문장"),
  keyMessage: z.string().describe("이 섹션의 핵심 메시지 초안 한 문장. 근거 없는 표현 금지"),
  materials: z.array(z.string()).describe("필요한 자료·이미지 (예: 제품 정면 컷, 시험성적서)"),
});

export const PlanSchema = z.object({
  productName: z.string(),
  oneLiner: z.string().describe("제품 한 줄 소개"),
  usps: z.array(z.string()).describe("핵심 특징·차별점 2~4개"),
  target: z.string().describe("타겟 고객"),
  priceAndOptions: z.string().describe("가격대·구성. 모르면 [자료 필요: 가격]"),
  tone: z.string().describe("톤앤매너"),
  facts: z.array(z.object({ label: z.string(), value: z.string() })).describe("확인된 스펙·인증·수치"),
  productDNA: ProductDNASchema.nullable().describe("제품 사진이 없으면 null"),
  sections: z.array(PlanSectionSchema),
  missing: z.array(z.string()).describe("더 있으면 좋은 자료 목록"),
});
export type Plan = z.infer<typeof PlanSchema>;

// ---- ② 카피 ----

export const SectionCopySchema = z.object({
  headline: z.string().describe("헤드카피. 모바일 한 줄, 20자 안팎"),
  subhead: z.string().describe("소제목. 헤드카피를 받쳐주는 한 문장, 35자 안팎"),
  body: z.string().describe("본문 2~3문장. 특징을 고객이 얻는 혜택으로 풀어 씀"),
  bullets: z.array(z.string()).describe("짧은 포인트 0~4개 (스펙·구성·사용법 등). 필요 없으면 빈 배열"),
});
export type SectionCopy = z.infer<typeof SectionCopySchema>;

export const CopyAllSchema = z.object({
  sections: z.array(SectionCopySchema.extend({ sectionId: z.string().describe("입력으로 받은 섹션 id 그대로") })),
});

export const CopyAlternativesSchema = z.object({
  alternatives: z.array(SectionCopySchema).describe("서로 다른 방향의 대안 정확히 3개"),
});

// ---- ③ 이미지 ----

export const SHOT_TYPES = ["연출 컷", "디테일 컷", "사용 장면", "분위기 컷", "이미지 없음"] as const;
export type ShotType = (typeof SHOT_TYPES)[number];
export type Aspect = "portrait" | "square" | "landscape";

// AI 이미지 프롬프트 지식 베이스의 15단계 구조 (docs/IMAGE_PROMPT_KNOWLEDGE.md)
export const ImageBriefSchema = z.object({
  purpose: z.string().describe("01 제작 목적: 이 섹션에서의 역할, 타깃, 시선 우선순위, 카피 여백"),
  concept: z.string().describe("02 콘셉트: 메인 스타일 하나(+보조 한두 개), 아트 디렉션"),
  subject: z.string().describe("03 핵심 피사체: 제품의 위치·방향·보이는 면, 인물·보조 사물의 수량·외형·역할. 확인 안 된 제품 디테일은 만들지 않음"),
  action: z.string().describe("04 행동: 자세·손·시선·접촉·동작. 인물·움직임이 없으면 빈 문자열"),
  environment: z.string().describe("05 환경: 장소, 바닥·벽 소재, 소품, 전경·중경·후경, 시간대"),
  composition: z.string().describe("06 구도: 배치, 화면 점유율(예: 제품 높이 화면의 약 45%), 여백, 크롭"),
  camera: z.string().describe("07 카메라: 앵글, 높이, 거리, 초점거리 표현, 초점 대상과 심도"),
  lighting: z.string().describe("08 조명: 주광원 위치·방향, 확산 정도, 보조광, 그림자·접지·반사"),
  color: z.string().describe("09 색상: 메인·보조·포인트 색, 명도·채도·대비, 색온도. 제품 실제 색 우선"),
  material: z.string().describe("10 재질: 표면 소재, 거칠기, 반사, 투과, 미세 질감"),
  atmosphere: z.string().describe("11 분위기: 감성을 관찰 가능한 시각 요소로"),
  effects: z.string().describe("12 시각 효과: 발생점 → 경로 → 도착점. 필요 없으면 빈 문자열"),
  rendering: z.string().describe("13 표현 품질: 실사·3D·일러스트, 선명해야 할 대상, 보정"),
  preserve: z.array(z.string()).describe("14 유지: 바꾸면 안 되는 것 (제품 형태·색·로고 위치 등)"),
  exclude: z.array(z.string()).describe("14 제외: 왜곡, 피사체 복제, 비정상적인 손, 글자, 워터마크 등"),
  output: z.string().describe("15 출력: 비율, 배경, 크롭 허용 범위, 카피 안전 영역"),
});
export type ImageBrief = z.infer<typeof ImageBriefSchema>;

export const ImagePlanSchema = z.object({
  items: z.array(
    z.object({
      sectionId: z.string().describe("입력으로 받은 섹션 id 그대로"),
      shotType: z.enum(SHOT_TYPES),
      concept: z.string().describe("이 섹션 이미지의 연출을 판매자에게 설명하는 한국어 1~2문장 요약"),
      brief: ImageBriefSchema.describe("15단계 프롬프트 설계 (한국어). 이미지 없음이면 모든 항목을 빈 값으로"),
      assumptions: z.array(z.string()).describe("판매자가 정하지 않아 기본값으로 정한 핵심 가정 0~3개 (짧게)"),
      useReference: z.boolean().describe("제품이 화면에 보이는 컷이면 true (제품 사진을 참조해 생성)"),
      aspect: z.enum(["portrait", "square", "landscape"]),
    }),
  ),
});

export interface SectionImage {
  shotType: ShotType;
  concept: string;
  /** 15단계 프롬프트 설계 (고치면 두 프롬프트가 다시 만들어짐) */
  brief?: ImageBrief;
  /** 판매자가 정하지 않아 기본값으로 정한 가정 */
  assumptions?: string[];
  gptPrompt: string;
  dropshotPrompt: string;
  useReference: boolean;
  aspect: Aspect;
  /** 브라우저 IndexedDB에 저장된 이미지 키 */
  imageId?: string;
  source?: "gpt" | "dropshot" | "upload" | "demo";
  status?: "idle" | "generating" | "error";
  error?: string;
}

export type PlanSection = z.infer<typeof PlanSectionSchema> & { id: string; copy?: SectionCopy; image?: SectionImage };
/** 기획할 때 참고한 잘 팔린 페이지 */
export interface PlanReference {
  id: string;
  title: string;
  conversion: number;
}
export type EditablePlan = Omit<Plan, "sections"> & {
  sections: PlanSection[];
  review?: Review;
  basedOn?: PlanReference[];
  /** 기획전: 판매자가 준비한 내용으로 건너뛴 단계 */
  skipped?: { plan?: boolean; copy?: boolean };
};

export type ContextKind = "image" | "pdf" | "sheet" | "url";

/** 채팅에 함께 보내는 첨부 자료 (분석된 텍스트만 전송) */
export interface ContextItem {
  id: string;
  kind: ContextKind;
  name: string;
  status: "analyzing" | "done" | "error";
  summary: string;
  facts?: { label: string; value: string }[];
  dna?: ProductDNA;
  /** 작은 미리보기 이미지 (data URL) */
  thumb?: string;
  /** 이미지 생성 참조용 원본 (IndexedDB 키) */
  refImageId?: string;
}

// ---- ⑤ 검수 ----

export const REVIEW_TYPES = ["표시광고 위험", "근거 없는 수치", "카피·이미지 불일치", "오탈자·맞춤법", "채널·가독성"] as const;
export type ReviewType = (typeof REVIEW_TYPES)[number];
export const REVIEW_FIELDS = ["headline", "subhead", "body", "bullets", "image"] as const;
export type ReviewField = (typeof REVIEW_FIELDS)[number];

export const ReviewSchema = z.object({
  summary: z.string().describe("전체 검수 결과 한두 문장 (한국어)"),
  issues: z.array(
    z.object({
      sectionId: z.string().describe("입력으로 받은 섹션 id 그대로"),
      field: z.enum(REVIEW_FIELDS).describe("문제가 있는 위치. 이미지 자체의 문제면 image"),
      type: z.enum(REVIEW_TYPES),
      severity: z.enum(["high", "medium", "low"]).describe("high: 법적 위험·사실 오류, medium: 오해 소지·불일치, low: 다듬기"),
      quote: z.string().describe("카피에서 문제가 되는 부분을 글자 그대로 (띄어쓰기 포함). image면 빈 문자열"),
      reason: z.string().describe("왜 문제인지 한두 문장 (한국어)"),
      suggestion: z
        .string()
        .describe("quote를 바꿔 넣을 문장. 지울 거면 빈 문자열이 아니라 자연스럽게 이어지는 대체 문장. 자료가 있어야만 고칠 수 있거나 image면 빈 문자열"),
    }),
  ),
});
export type ReviewOutput = z.infer<typeof ReviewSchema>;
export type ReviewIssue = ReviewOutput["issues"][number] & {
  id: string;
  status: "open" | "applied" | "dismissed";
};

export interface Review {
  summary: string;
  issues: ReviewIssue[];
  reviewedAt: string;
  /** 검수할 때의 카피·이미지 상태 (바뀌었는지 비교용) */
  signature: string;
}

// ---- 성과 기반 개선 ----

export const ImproveSchema = z.object({
  summary: z.string().describe("성과를 보고 내린 진단 한두 문장 (한국어). 숫자는 받은 그대로"),
  items: z
    .array(
      z.object({
        section: z.string().describe("고칠 섹션 이름 그대로. 페이지 전체에 대한 제안이면 \"전체\""),
        problem: z.string().describe("전환을 막고 있을 수 있는 점 한 문장"),
        suggestion: z.string().describe("구체적인 수정 제안. 새 헤드카피를 제안하면 따옴표 안에 문구를 씀"),
      }),
    )
    .describe("효과가 클 것부터 3~6개"),
});
export type Improvement = z.infer<typeof ImproveSchema>;

// ---- 디자인 가이드 챗봇 ----


export const GuideChatSchema = z.object({
  reply: z.string().describe("판매자에게 하는 답 (한국어, 2~4문장). 무엇을 바꾸자고 제안하는지, 확인할 점이 있으면 질문"),
  changes: z
    .array(
      z.object({
        field: z.enum(FIELD_KEYS).describe("바꿀 가이드 항목"),
        op: z.enum(["set", "clear", "add", "remove"]).describe("set: 값 바꾸기, clear: 비우기, add/remove: 목록 항목 넣기/빼기"),
        value: z.string().describe("새 값. 색은 #RRGGBB, 숫자 항목은 숫자만, clear면 빈 문자열, remove면 지금 목록에 있는 항목 그대로"),
        reason: z.string().describe("왜 이렇게 바꾸는지 한 문장"),
      }),
    )
    .describe("가이드 수정안. 판매자가 바꾸자고 한 것만. 확인이 더 필요하면 빈 배열"),
});
export type GuideChatOutput = z.infer<typeof GuideChatSchema>;
