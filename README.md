# 상세페이지 자동화 챗봇

제품 정보를 대화로 모아 상세페이지 **기획 → 카피 → 이미지 → 검수 → 미리보기 → 피그마·포토샵 내보내기**까지 이어가는 웹 챗봇입니다.
**기획전** 페이지도 따로 만들 수 있고(`/promo`), 기획·카피가 정해져 있으면 붙여 넣고 그 단계를 건너뜁니다.

- 개발 체크리스트: [docs/CHECKLIST.md](docs/CHECKLIST.md)
- GitHub 레퍼런스: [docs/REFERENCES.md](docs/REFERENCES.md)

## 로컬 실행

```bash
npm install
cp .env.example .env.local   # 필요한 값만 채우기
npm run dev                  # http://localhost:3000
```

## 환경변수

| 이름 | 필수 | 설명 |
|---|---|---|
| `APP_PASSWORD` | 배포 시 필수 | 로그인 비밀번호. 비워두면 로그인 없이 열립니다. |
| `ANTHROPIC_API_KEY` | 선택 | Claude API 키. **비워두면 데모 모드**(샘플 대화)로 동작합니다. |
| `OPENAI_API_KEY` | 선택 | GPT Image 키. 비워두면 이미지가 자리표시(데모)로 만들어집니다. |
| `OPENAI_IMAGE_MODEL` | 선택 | 이미지 모델. 기본 `gpt-image-2.5-sunburst` |
| `IMAGE_PRICE_USD` | 선택 | 품질별 1장 예상 비용. 예: `low=0.02,medium=0.07,high=0.25` (OpenAI 가격표에 맞게 조정) |
| `BLOB_STORE_ID` 또는 `BLOB_READ_WRITE_TOKEN` | 권장 | 작업 서버 저장용. Vercel에서 Blob 저장소를 연결하면 자동으로 들어갑니다. 없으면 브라우저에만 저장(작업 목록 없음). |
| `CLAUDE_PRICE_USD` | 선택 | Claude 예상 비용 계산용 100만 토큰당 가격. 기본 `input=4,output=20,cacheRead=0.2,cacheWrite=5` |
| `GOOGLE_SHEET_ID` · `GOOGLE_SERVICE_ACCOUNT_KEY` | 선택 | 구글 시트에 작업현황·성과 기록. [설정 방법](docs/GOOGLE_SHEETS.md) |
| `IMAGE_MONTHLY_BUDGET_USD` | 선택 | 월 예상 비용 상한(기본 30). 넘으면 생성이 막힙니다. 확실한 상한은 OpenAI 대시보드의 프로젝트 예산 한도로 거세요. |

## Vercel 배포

1. Vercel에서 **Add New → Project** → GitHub `ChatBot` 저장소 선택
2. **Environment Variables**에 `APP_PASSWORD`(필수), `ANTHROPIC_API_KEY`(발급 후) 입력
3. **Deploy** — 이후 브랜치에 push할 때마다 자동 배포됩니다.
4. 작업 저장: 프로젝트 → **Storage → Create → Blob** → 접근 방식 **Private** 선택 → 이 프로젝트에 연결 → **Redeploy**
   (`BLOB_STORE_ID`(새 방식) 또는 `BLOB_READ_WRITE_TOKEN`(예전 방식)이 자동으로 들어가고, 상단에 **작업 목록** 버튼이 생깁니다.)

## 테스트

```bash
npm run build
npm test
```

API 키 없이 데모 모드로 전체 흐름·저장·로그인 등 46개 항목을 확인합니다. GitHub에 올릴 때마다 CI에서 자동으로 돌아갑니다.

## 문서

- [사용 가이드](docs/USER_GUIDE.md) — 팀원용
- [배포·운영 안내 + 점검표](docs/DEPLOY.md) — 관리자용
- [피그마 플러그인](docs/FIGMA_PLUGIN.md)
- [개발 체크리스트](docs/CHECKLIST.md) · [레퍼런스](docs/REFERENCES.md)

## 구조

```
app/
  page.tsx            작업 화면 (채팅 + 미리보기)
  login/              비밀번호 로그인
  api/chat/           Claude 스트리밍 채팅 (키 없으면 데모 응답)
  api/attach/         첨부 분석: 사진(제품 DNA) · PDF · 엑셀/CSV · 참고 URL
  api/plan/           대화+첨부 → 기획안 JSON (정보 요약 · 제품 DNA · 섹션 구성안)
  api/copy/           기획안 → 섹션별 카피 (전체 생성 / 섹션 대안 3개 + 요청 반영)
  api/images/plan/    기획안+카피 → 섹션별 이미지 기획 (컷 종류 · GPT/드롭샷 프롬프트)
  api/images/generate/ GPT Image 생성 (제품 사진 참조 · 제품 DNA 자동 삽입 · 예상 비용)
  api/review/         ⑤ 검수: 카피+이미지 → 섹션별 문제(표시광고·근거·불일치·맞춤법)와 수정안
  api/projects/       작업 목록 · 저장 · 불러오기 · 삭제 · 복제
  api/projects/[id]/performance/ 작업별 성과 기록 (구글 시트 성과기록 탭에도) · 누적 전환율 · 제품군 대비 등급
  api/projects/[id]/improve/ 성과 기반 개선 제안 (카피 + 성과 + 잘 팔린 페이지 비교)
  api/insights/       새 작업에 참고할 잘 팔린 페이지 (같은 제품군, 전환율 높은 순)
  api/guides/         디자인 가이드(브랜드·시리즈) 목록 · 만들기 · 고치기 · 삭제 · 기록 되돌리기
  api/guides/chat/    가이드 챗봇: 요청·첨부 PDF → 수정안 (적용은 확인 후)
  api/files/          이미지 파일 저장·읽기 (비공개 저장소)
  api/login, logout/  세션 쿠키
components/           Workspace(채팅·첨부), PlanEditor(기획안 편집), CopyEditor(카피 편집·위험 표현 경고), ImageEditor(이미지 생성·드롭샷·업로드), ReviewPanel(검수 결과·수정안 적용·되돌리기), ReferencePicker(잘 팔린 페이지 참고), PerformancePanel(성과 기록·개선 제안), GuideManager(디자인 가이드 챗봇·직접 편집·기록), DetailPage(레이아웃 트리 렌더러), Preview(템플릿 선택·채널 업로드용·PNG·피그마·PSD 내보내기)(세로형 미리보기), Markdown
lib/
  presets.ts          제품군 6종 · 채널 4종 (섹션 흐름, 위험 표현, 필수 질문)
  prompts.ts          ① 기획 챗봇 시스템 프롬프트
  demo.ts             데모 모드 응답
  auth.ts             비밀번호 세션
  schemas.ts          기획안·제품 DNA·첨부 자료 스키마 (Claude 구조화 출력과 공유)
  claude.ts           Claude 클라이언트 · 공통 옵션 · 첨부 자료 텍스트화
  extract.ts          엑셀/CSV 읽기 · URL 본문 추출 (내부망 주소 차단)
  files.ts            브라우저에서 이미지 축소·base64 변환
  images.ts           이미지 크기 · 제품 DNA 삽입 규칙 · 비용 설정
  imagedb.ts          생성 이미지 저장 (브라우저 IndexedDB)
  budget.ts           월별 이미지 예상 비용 합산
  review.ts           검수 결과 정리 · 수정안 적용/되돌리기 · 완료 판정
  channelSpecs.ts     채널별 업로드 규격(가로·장당 세로·용량) · 긴 페이지 자를 위치 계산
  channelExport.ts    채널 규격 JPG 나누기 · 용량 맞추기 · 업로드 순서 안내
  team.ts             상세페이지 팀 캐릭터 (이름·역할·성격·말투, public/team/ 픽셀 그림)
  guides.ts           디자인 가이드 항목 정의 · 수정안 검증 · 브랜드/시리즈 병합 · 템플릿·프롬프트에 적용
  guideStore.ts       가이드 저장 (기록 30개)
  sheets.ts           구글 시트 기록 (서비스 계정 인증 · 작업현황 갱신 · 성과 추가)
  sheetRows.ts        시트 행 만들기 (수식 막기 · 열기 링크)
  insights.ts         성과 합산 · 제품군 평균 대비 등급 · 참고 페이지 고르기
  insightsServer.ts   성과 기록 모아 읽기 · 참고 페이지 요약 (서버에서 다시 읽음)
  psdExport.ts        같은 레이아웃 트리 → PSD (섹션 폴더 · 텍스트 레이어 · 이미지 레이어, ag-psd)
  templates.ts        스타일 템플릿 5종 (색·글자 크기·정렬 값)
  design.ts           기획안+템플릿 → 오토레이아웃 트리 (미리보기·PNG·피그마 공통)
  exportPng.ts        미리보기 → PNG (전체 / 섹션별 zip)
  store.ts            서버 저장소 (Vercel Blob / 로컬 .data/)
  sync.ts             작업·이미지 서버 동기화 (브라우저)
  figmaExport.ts      레이아웃 트리 + 이미지 → 피그마 플러그인용 .figma.json
public/figma-plugin/  피그마 플러그인 (설치 방법: docs/FIGMA_PLUGIN.md)
public/fonts/         Pretendard 글꼴 (SIL OFL 1.1)
  compliance.ts       위험 표현·[자료 필요] 1차 점검
proxy.ts              로그인 확인 (Next.js 16 proxy)
```
