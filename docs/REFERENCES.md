# GitHub 레퍼런스 모음 — 상세페이지 자동화 챗봇

> 수집일: 2026-12-03 · 별(★)과 최근 업데이트는 수집 시점 기준
> **라이선스 주의**: 라이선스가 없는 저장소는 코드를 복사하면 안 되고, 구조와 아이디어만 참고합니다.

## 한눈에 보기 — 체크리스트 단계별 핵심 레퍼런스

| 체크리스트 단계 | 가장 참고할 저장소 | 가져올 것 |
|---|---|---|
| 2. 프로젝트 기반 | vercel/chatbot | Next.js 채팅 UI, 스트리밍, 파일 업로드, Blob 저장 |
| 3. ① 입력·기획 | IrumHahn/pdp-maker-31, fivetaku/sangse | 사진·PDF·기존 페이지 입력 흐름, 인터뷰 질문 설계 |
| 4. ② 카피 | fivetaku/sangse, aisyncclub/detail_page_codex_skill | 섹션 프레임워크, 금지·과장 표현 필터, 근거 검증 |
| 5. ③ 이미지 | NewTurn2017/codex-sangpye-skill, IrumHahn/pdp-maker-31 | 제품 사진 참조 생성, 13섹션 병렬 생성, 비용 미리보기 |
| 6. 미리보기 | vercel/satori, orioncactus/pretendard | HTML → 이미지 출력, 한글 폰트 |
| 7. 피그마 | steveaimkt/figma-detail-page-agent, yuanqing/create-figma-plugin | **JSON → 피그마 플러그인으로 상세페이지 생성** (우리 계획과 같은 방식) |
| 이후 PSD | Agamnentzar/ag-psd | PSD 파일 쓰기 |

---

## A. 한국형 상세페이지 자동화 (직접 경쟁·참고 대상)

### 1. [IrumHahn/pdp-maker-31](https://github.com/IrumHahn/pdp-maker-31) — 상세페이지 마법사 3.1 ★6 · 라이선스 없음
- **우리와 가장 비슷한 웹앱**입니다. Next.js 14 기반입니다.
- 제품 사진, 기존 상세페이지 캡처, PDF를 입력하면 기획과 카피 초안을 만들고, 구간별 통이미지를 1080px JPEG/ZIP으로 출력합니다.
- 이미지 공급자는 Gemini, OpenAI, **Higgsfield**를 골라 쓸 수 있고, 생성 전에 비용을 미리 보여줍니다. 동시 생성은 최대 2장이고, 실패한 장만 다시 생성합니다.
- 고객 리뷰 분석, 초안 검수, 이미지 검수, 텍스트 레이어 편집, IndexedDB 자동 저장, JSON 백업을 지원합니다.
- API 키는 브라우저에만 저장하므로 `.env`가 필요 없습니다.
- **참고할 점:** `app/api/pdp/*` 라우트 구조(draft, copy, images, image-review, higgsfield/cost), 비용 미리보기 UI, 부분 재생성 흐름
- 이전 버전: [pdp-maker-201](https://github.com/IrumHahn/pdp-maker-201) ★34, [pdp-maker-30](https://github.com/IrumHahn/pdp-maker-30) ★11

### 2. [fivetaku/sangse](https://github.com/fivetaku/sangse) — Claude Code 상세페이지 스킬 ★7 · MIT
- 고객이 결제 전에 던지는 **8가지 질문**에 답하는 구조로 상세페이지를 만듭니다.
- 입력 정보에 없는 내용은 쓰지 않고 `[자료 필요: …]`로 표시합니다. 수치는 출처와 맞아야 합니다.
- 템플릿 넘침, 출처 없는 수치, 금지 표현을 거르는 **검증 단계(게이트) 3개**가 있습니다. 법적 고지 블록도 만듭니다.
- 채널 규격을 반영합니다(스마트스토어 860px 등). 결과는 이미지 컷 10~20장입니다.
- **참고할 점:** `skills/sangse/references/`의 interview, framework, evidence, verification, style-packs 문서. ①기획 챗봇의 질문 설계와 ⑤검수 챗봇에 그대로 쓸 수 있는 수준입니다.

### 3. [aisyncclub/detail_page_codex_skill](https://github.com/aisyncclub/detail_page_codex_skill) — 상세페이지 제작 스킬 ★22 · README에 MIT 표기(LICENSE 파일은 없음)
- 상품명, 카테고리, 사진으로 모바일 상세페이지 기획안과 컷별 이미지 제작안을 만듭니다.
- `references/`에 **카테고리별 점검**, **카피·컴플라이언스 규칙**, 컷 구조, 사진 분석, 스타일 템플릿 문서가 있습니다.
- 위험 표현 필터 예: 절대 표현(100%, 무조건, 보장), 의료 표현(치료, 완치, 예방), 순위 표현(국내 1위, 최저가), 안전 표현(부작용 없음), 출처 없는 통계
- 기본 컷 흐름: 첫인상 → 문제 → 해결 → 근거 → 구성 → 사용법 → 배송·주의 → CTA
- **참고할 점:** 금지어 1차 목록, 제품군별 섹션 프리셋

### 4. [NewTurn2017/codex-sangpye-skill](https://github.com/NewTurn2017/codex-sangpye-skill) — 상폐 생성기 ★47 · MIT
- 제품 사진 1~14장과 한국어 브리프를 받아 **섹션 이미지 13장 + 1080×12720 세로 합본**을 만듭니다.
- 제품 분석(`product_dna.py`), 카테고리 브리프(`category_briefs.py`), 섹션 언어(`section_language.py`), 이미지 병렬 생성(5개 동시), 합성(`composer.py`)으로 나뉩니다.
- API 키 대신 ChatGPT 구독(Codex OAuth)을 씁니다. 우리는 API 방식이라 이 부분은 해당하지 않습니다.
- **참고할 점:** 제품 사진에서 "제품 DNA"를 뽑아 모든 컷에 넣어 일관성을 유지하는 방식, 카테고리 브리프 구조

### 5. [steveaimkt/figma-detail-page-agent](https://github.com/steveaimkt/figma-detail-page-agent) — 피그마 상세페이지 에이전트 ★9 · 라이선스 없음
- **피그마 연동 방식이 우리 계획과 같습니다.** Claude가 24섹션 레이아웃 JSON을 만들고, 피그마 플러그인(`figma-plugin/code.js`, 약 580줄)이 그 JSON으로 프레임, 텍스트, 이미지를 생성합니다.
- 플러그인은 `createFrame`, `createText`, `createImage`, `loadFontAsync`만 사용합니다. 구조가 단순해서 참고하기 좋습니다.
- **참고할 점:** `templates/detail-page-structure.json`의 JSON 스키마 설계, 플러그인 설치·사용 흐름(manifest 불러오기 → JSON 붙여넣기)

### 6. 기타
- [jeong-jihyun/ai-product-detail-page-generator](https://github.com/jeong-jihyun/ai-product-detail-page-generator): 사진과 정보로 문구·이미지를 생성하는 서비스. 현재는 기획 문서만 있습니다.
- [zhouking168-wq/tk-listing-agent](https://github.com/zhouking168-wq/tk-listing-agent): 틱톡샵 리스팅과 상세페이지 생성기
- [westonlovesai/listing-copy-studio](https://github.com/westonlovesai/listing-copy-studio): **Claude로 만든** 상품 카피 생성기. 비전, 구조화 출력, 프롬프트 캐싱을 씁니다.

## B. 웹 챗봇 기반

- [vercel/chatbot](https://github.com/vercel/ai-chatbot) (구 ai-chatbot) · Apache-2.0
  - Next.js App Router, AI SDK, shadcn/ui, Postgres, **Vercel Blob 파일 업로드**, Auth.js를 씁니다.
  - Anthropic과 OpenAI를 AI SDK로 바로 연결할 수 있습니다. **우리 프로젝트의 출발점으로 가장 적합합니다.** 로그인은 비밀번호 방식으로 단순화합니다.
- [anthropics/claude-quickstarts](https://github.com/anthropics/claude-quickstarts) ★22k · Claude API 공식 예제 모음
- [vercel-labs/ai-sdk-reasoning-starter](https://github.com/vercel-labs/ai-sdk-reasoning-starter) ★181 · 더 가벼운 AI SDK 채팅 스타터

## C. 이미지 생성 (GPT Image)

- [backblaze-b2-samples/ai-product-photo-studio](https://github.com/backblaze-b2-samples/ai-product-photo-studio): 참조 사진 1장과 장면 프롬프트로 상품 연출 컷을 생성합니다. ③ 이미지 챗봇의 "제품 사진 기반 생성"과 같은 기능입니다.
- [artem-lazarev/gpt-new-image-gen](https://github.com/artem-lazarev/gpt-new-image-gen): Next.js와 gpt-image로 사진을 업로드해 편집합니다.
- [a1adams/ai-product-photography-tools](https://github.com/a1adams/ai-product-photography-tools): 상품 사진 AI 도구들의 API, 비동기 작업, 웹훅 지원을 데이터로 비교합니다. 드롭샷 대안을 찾을 때 참고할 수 있습니다.

## D. 피그마 연동

| 저장소 | ★ | 용도 |
|---|---|---|
| [figma/plugin-samples](https://github.com/figma/plugin-samples) | 1.9k | 공식 플러그인 예제 |
| [yuanqing/create-figma-plugin](https://github.com/yuanqing/create-figma-plugin) | 1.1k | 플러그인 개발 툴킷 (TypeScript, UI 컴포넌트, 빌드) — **플러그인 제작 기반으로 추천** |
| [BuilderIO/figma-html](https://github.com/BuilderIO/figma-html) | 3.7k | 웹페이지를 편집 가능한 피그마로 변환. HTML 미리보기를 그대로 피그마로 옮기는 대안 |
| [figitdesign/web-to-figma](https://github.com/figitdesign/web-to-figma) | 87 | HTML을 피그마 레이어로 붙여넣기 (플러그인 없이) |
| [50kg/image-to-slice](https://github.com/50kg/image-to-slice) | 638 | AI로 통이미지를 분해해 편집 가능한 피그마 레이어로 만듭니다. 통이미지를 받은 뒤 레이어로 나눌 때 참고 |
| [bernaferrari/FigmaToCode](https://github.com/bernaferrari/FigmaToCode) | 5.3k | 반대 방향(피그마 → HTML). 나중에 피그마 템플릿을 코드로 가져올 때 참고 |

## E. 출력·폰트·파일

- [vercel/satori](https://github.com/vercel/satori) ★14k: HTML/CSS를 SVG·PNG로 변환합니다. 서버에서 상세페이지 PNG를 만들 때 씁니다.
- [kane50613/takumi](https://github.com/kane50613/takumi) ★3.2k: JSX/HTML을 이미지·PDF로 변환합니다. satori 대안입니다.
- [orioncactus/pretendard](https://github.com/orioncactus/pretendard) ★3.7k: 기본 한글 폰트(OFL)
- [Agamnentzar/ag-psd](https://github.com/Agamnentzar/ag-psd) ★752: 자바스크립트로 PSD를 읽고 씁니다. MVP 이후 PSD 내보내기에 씁니다.

---

## 레퍼런스에서 얻은 설계 시사점

1. **"없는 내용은 쓰지 않는다" 원칙** (sangse): 카피 챗봇은 입력에 없는 수치나 효능을 만들지 않고 `[자료 필요]`로 표시합니다. 표시광고법 리스크를 줄이는 가장 확실한 방법입니다.
2. **제품 DNA 고정** (sangpye): 사진 분석 결과(형태, 색, 소재, 로고 위치)를 한 번 정리해 모든 이미지 프롬프트에 넣어야 컷마다 제품이 달라지지 않습니다.
3. **비용 미리보기와 부분 재생성** (pdp-maker): 이미지를 한꺼번에 만들지 않고 섹션 단위로 생성, 재시도, 되돌리기를 할 수 있어야 합니다.
4. **피그마는 JSON + 플러그인** (figma-detail-page-agent): 우리 체크리스트 7단계 방식이 이미 검증된 접근임을 확인했습니다. 플러그인은 create-figma-plugin으로 만들고, JSON 스키마는 미리보기 데이터와 같은 것을 씁니다.
5. **차별점:** 기존 도구는 대부분 CLI 스킬이거나 통이미지 출력입니다. **웹 채팅 + 편집 가능한 피그마 레이어 + 5개 제품군 × 4개 채널 프리셋**을 함께 갖춘 것은 찾지 못했습니다.
