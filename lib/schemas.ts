import { z } from "zod";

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

export const ImagePlanSchema = z.object({
  items: z.array(
    z.object({
      sectionId: z.string().describe("입력으로 받은 섹션 id 그대로"),
      shotType: z.enum(SHOT_TYPES),
      concept: z.string().describe("이 섹션 이미지의 연출 설명 (한국어 1~2문장)"),
      gptPrompt: z
        .string()
        .describe("GPT Image용 영어 프롬프트. 구도·배경·조명·소품·분위기를 구체적으로. 이미지 안에 글자를 넣지 않음"),
      dropshotPrompt: z.string().describe("드롭샷 AI 스튜디오용 한국어 프롬프트. 같은 장면을 한국어로 구체적으로"),
      useReference: z.boolean().describe("제품이 화면에 보이는 컷이면 true (제품 사진을 참조해 생성)"),
      aspect: z.enum(["portrait", "square", "landscape"]),
    }),
  ),
});

export interface SectionImage {
  shotType: ShotType;
  concept: string;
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
export type EditablePlan = Omit<Plan, "sections"> & { sections: PlanSection[] };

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
