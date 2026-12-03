# 배포 · 운영 안내 (관리자용)

## 1. 처음 배포

1. [Vercel](https://vercel.com) 로그인 → **Add New → Project** → GitHub `ChatBot` 저장소 **Import**
   - 배포할 브랜치를 Production으로 쓰려면: Project → Settings → Git → Production Branch
2. **Environment Variables** (Project → Settings → Environment Variables)

   | 이름 | 값 | 언제 |
   |---|---|---|
   | `APP_PASSWORD` | 팀이 쓸 비밀번호 (길게) | **필수, 첫 배포 전** |
   | `ANTHROPIC_API_KEY` | Anthropic 콘솔에서 발급 | 키 발급 후 |
   | `OPENAI_API_KEY` | OpenAI 대시보드에서 발급 | 키 발급 후 |
   | `IMAGE_MONTHLY_BUDGET_USD` | 예: `30` | 선택 |
   | `IMAGE_PRICE_USD` | 예: `low=0.02,medium=0.07,high=0.25` (OpenAI 가격표에 맞게) | 선택 |
   | `OPENAI_IMAGE_MODEL` | 기본 `gpt-image-2.5-sunburst` | 선택 |
   | `CLAUDE_PRICE_USD` | 기본 `input=4,output=20,cacheRead=0.2,cacheWrite=5` | 가격이 바뀌면 |

   > API 키는 채팅·메신저·문서에 붙여넣지 말고 이 화면에만 입력하세요.
3. **Deploy**
4. **작업 저장소 연결**: Project → **Storage → Create → Blob** → 접근 방식 **Private** → 이 프로젝트에 연결 → **Deployments → Redeploy**
   (`BLOB_READ_WRITE_TOKEN`이 자동으로 들어갑니다.)
5. 환경 변수를 바꾼 뒤에는 항상 **Redeploy** 해야 반영됩니다.

## 2. 배포 후 점검표

배포 주소에서 순서대로 확인합니다.

- [ ] 주소에 들어가면 **로그인 화면**이 나오고, 틀린 비밀번호는 거절된다
- [ ] 로그인 후 채팅이 오간다 (키가 없으면 "데모 모드" 표시)
- [ ] 상단에 **작업 목록** 버튼이 있다 (Blob 연결 확인)
- [ ] 제품 사진을 올리면 "분석 완료 · 제품 DNA 추출"이 나온다
- [ ] **참고 URL** 하나를 넣어 본다 (개발 환경에서는 외부 접속이 막혀 확인하지 못한 부분)
- [ ] 기획안 → 카피 → 이미지 → 미리보기까지 끝나고 상단 1·2·3에 ✓
- [ ] **PNG 전체 1장** 파일 이름이 `제품명_템플릿_860px.png` 형태로 저장된다
- [ ] **피그마로 내보내기** → 피그마 데스크톱 앱에서 플러그인으로 가져오기 ([안내](FIGMA_PLUGIN.md))
- [ ] 다른 브라우저(또는 휴대폰)에서 작업 목록 → 이어서 하기 → 이미지까지 보인다
- [ ] 휴대폰에서 채팅·미리보기 화면이 가로로 넘치지 않는다

## 3. 실제 API 키로 바꾼 뒤 확인할 것

키를 넣고 Redeploy 한 뒤, 제품 하나로 처음부터 끝까지 만들어 봅니다.

- [ ] 챗봇 질문이 제품군에 맞고, 말하지 않은 수치·인증을 지어내지 않는다
- [ ] 채널별 톤 차이: 같은 제품을 **스마트스토어**와 **쿠팡**으로 한 번씩 → 쿠팡이 더 짧고 숫자 중심인지
- [ ] 카피에 위험 표현이 거의 없고, 근거 없는 곳은 [자료 필요]로 비어 있다
- [ ] GPT Image 결과의 제품 모양이 올린 사진과 같다 (제품 사진 참조 켠 상태)
- [ ] 상단 **이번 작업 약 $…** 를 기록 → **상세페이지 1건당 비용**
  - Anthropic 콘솔 · OpenAI 대시보드의 실제 사용액과 비교해 차이가 크면 `CLAUDE_PRICE_USD` / `IMAGE_PRICE_USD`를 고칩니다.

## 4. 비용 안전장치 (꼭 설정)

- **OpenAI**: 대시보드 → 프로젝트 → **Limits**에서 월 예산 한도 설정 (챗봇의 월 상한은 브라우저 기준 추정이라 확실한 차단은 이쪽)
- **Anthropic**: 콘솔 → Settings → **Limits**에서 월 사용 한도 설정
- 둘 다 사용량 알림 메일을 켜 두세요.

## 5. 자동 테스트 (개발자용)

```bash
npm ci
npm run build
npm test
```

- API 키 없이 데모 모드로 20개 항목을 확인합니다: 제품군 6종 × 채널 4종 전체 흐름, PNG·피그마 파일, 바로 고치기, 위험 표현 경고, 모바일, 서버 저장·복제·다른 기기에서 열기, 로그인 차단, 레이아웃·비용 계산 단위 테스트.
- GitHub에 올릴 때마다 같은 테스트가 자동으로 돌아갑니다 (`.github/workflows/ci.yml`).

## 6. 문제 해결

| 증상 | 확인 |
|---|---|
| "API 키가 올바르지 않습니다" | 환경 변수 값 확인 후 Redeploy |
| "요청이 많거나 사용 한도에 도달" | 콘솔의 사용 한도·결제 수단 확인 |
| 작업 목록 버튼이 없음 | Blob 연결 후 Redeploy |
| 큰 PDF가 안 올라감 | 3MB 이하로 나누거나 필요한 쪽만 저장 |
| 이미지 생성이 막힘 | 이번 달 예상 비용 상한 도달 → `IMAGE_MONTHLY_BUDGET_USD` 조정 |
