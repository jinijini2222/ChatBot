// 제품군 · 판매 채널 프리셋.
// 금지어와 섹션 구성은 1차 기본값이며, ② 카피 / ⑤ 검수 단계에서 확장합니다.

export type CategoryId = "it" | "appliance" | "beauty" | "food" | "living" | "fashion";
export type ChannelId = "smartstore" | "coupang" | "ownmall" | "openmarket";

export interface Category {
  id: CategoryId;
  label: string;
  /** 기본 섹션 흐름 */
  sections: string[];
  /** 1차 경고용 위험 표현 */
  riskyWords: string[];
  /** ① 기획 챗봇이 꼭 확인할 정보 */
  mustAsk: string[];
}

export interface Channel {
  id: ChannelId;
  label: string;
  /** 기본 상세페이지 폭 (px) */
  width: number;
  /** 고를 수 있는 폭 (첫 값이 기본) */
  widths?: number[];
  tone: string;
}

const COMMON_RISKY = ["100%", "무조건", "완벽", "보장", "평생", "국내 1위", "최고", "최저가", "유일한", "부작용 없음"];

export const CATEGORIES: Category[] = [
  {
    id: "it",
    label: "IT·전자제품",
    sections: ["인트로", "문제 제기", "핵심 기능", "스펙 비교", "사용 장면", "구성품", "A/S·보증", "구매 안내"],
    riskyWords: [...COMMON_RISKY, "전자파 0"],
    mustAsk: ["모델명·호환 기기", "핵심 스펙(성능·배터리·크기)", "인증(KC 등)", "보증 기간"],
  },
  {
    id: "appliance",
    label: "생활가전",
    sections: ["인트로", "문제 제기", "해결 포인트", "핵심 기능", "사용법", "관리·세척", "스펙", "A/S·구매 안내"],
    riskyWords: [...COMMON_RISKY, "살균 99.9%", "세균 박멸"],
    mustAsk: ["소비전력·크기", "에너지효율 등급", "KC 인증", "A/S 정책"],
  },
  {
    id: "beauty",
    label: "화장품·뷰티",
    sections: ["인트로", "피부 고민", "핵심 성분", "사용감·텍스처", "사용법", "전성분", "주의사항", "구매 안내"],
    riskyWords: [...COMMON_RISKY, "치료", "완치", "재생", "여드름 개선", "아토피", "의약품", "피부과 시술 효과"],
    mustAsk: ["기능성 인증 여부(미백·주름·자외선)", "전성분", "용량·사용기한", "임상·테스트 근거"],
  },
  {
    id: "food",
    label: "식품·건강기능식품",
    sections: ["인트로", "원재료·산지", "맛·식감", "영양 정보", "섭취 방법", "제조·위생", "보관·배송", "구매 안내"],
    riskyWords: [...COMMON_RISKY, "질병 예방", "치료", "면역력 강화", "다이어트 특효", "혈당 감소", "암 예방"],
    mustAsk: ["식품 유형·원재료", "영양성분", "건강기능식품 인정 여부·기능성 문구", "보관·유통기한"],
  },
  {
    id: "living",
    label: "생활용품·리빙",
    sections: ["인트로", "공간 연출", "핵심 특징", "소재·마감", "사이즈", "활용 예시", "관리 방법", "구매 안내"],
    riskyWords: [...COMMON_RISKY, "무독성", "친환경 인증(근거 없음)"],
    mustAsk: ["소재", "사이즈·무게", "색상 옵션", "관리·세척 방법"],
  },
  {
    id: "fashion",
    label: "패션·잡화",
    sections: ["인트로", "착용 컷", "디자인 포인트", "소재·디테일", "사이즈표", "코디 제안", "세탁·관리", "구매 안내"],
    riskyWords: [...COMMON_RISKY, "명품 동일", "정품급"],
    mustAsk: ["소재 혼용률", "사이즈 실측", "색상 옵션", "모델 착용 정보"],
  },
];

export const CHANNELS: Channel[] = [
  { id: "smartstore", label: "스마트스토어", width: 860, tone: "친근하고 정보가 풍부한 톤, 검색 키워드를 자연스럽게 포함" },
  { id: "coupang", label: "쿠팡", width: 780, tone: "핵심만 빠르게, 짧은 문장과 숫자 중심" },
  { id: "ownmall", label: "자사몰", width: 860, tone: "브랜드 스토리와 감성을 살린 톤" },
  { id: "openmarket", label: "기타 오픈마켓", width: 860, widths: [860, 1280, 900, 720], tone: "명확한 혜택·구성 위주, 간결한 톤" },
];

export function getCategory(id: string): Category {
  return CATEGORIES.find((c) => c.id === id) ?? CATEGORIES[0];
}

export function getChannel(id: string): Channel {
  return CHANNELS.find((c) => c.id === id) ?? CHANNELS[0];
}
