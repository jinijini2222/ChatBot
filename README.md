# 상세페이지 자동화 챗봇

제품 정보를 대화로 모아 상세페이지 **기획 → 카피 → 이미지 → 미리보기 → 피그마 내보내기**까지 이어가는 웹 챗봇입니다.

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
| `OPENAI_API_KEY` | 선택 | GPT Image 키 (③ 이미지 단계에서 사용 예정) |

## Vercel 배포

1. Vercel에서 **Add New → Project** → GitHub `ChatBot` 저장소 선택
2. **Environment Variables**에 `APP_PASSWORD`(필수), `ANTHROPIC_API_KEY`(발급 후) 입력
3. **Deploy** — 이후 브랜치에 push할 때마다 자동 배포됩니다.

## 구조

```
app/
  page.tsx            작업 화면 (채팅 + 미리보기)
  login/              비밀번호 로그인
  api/chat/           Claude 스트리밍 채팅 (키 없으면 데모 응답)
  api/attach/         첨부 분석: 사진(제품 DNA) · PDF · 엑셀/CSV · 참고 URL
  api/plan/           대화+첨부 → 기획안 JSON (정보 요약 · 제품 DNA · 섹션 구성안)
  api/copy/           기획안 → 섹션별 카피 (전체 생성 / 섹션 대안 3개 + 요청 반영)
  api/login, logout/  세션 쿠키
components/           Workspace(채팅·첨부), PlanEditor(기획안 편집), CopyEditor(카피 편집·위험 표현 경고), Preview(세로형 미리보기), Markdown
lib/
  presets.ts          제품군 6종 · 채널 4종 (섹션 흐름, 위험 표현, 필수 질문)
  prompts.ts          ① 기획 챗봇 시스템 프롬프트
  demo.ts             데모 모드 응답
  auth.ts             비밀번호 세션
  schemas.ts          기획안·제품 DNA·첨부 자료 스키마 (Claude 구조화 출력과 공유)
  claude.ts           Claude 클라이언트 · 공통 옵션 · 첨부 자료 텍스트화
  extract.ts          엑셀/CSV 읽기 · URL 본문 추출 (내부망 주소 차단)
  files.ts            브라우저에서 이미지 축소·base64 변환
  compliance.ts       위험 표현·[자료 필요] 1차 점검
proxy.ts              로그인 확인 (Next.js 16 proxy)
```
