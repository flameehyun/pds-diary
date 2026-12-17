# PDS 다이어리 (T06)

계획(Plan) → 실행(Do) → 회고(See)를 하루 한 페이지로 기록하는 다이어리입니다.
Supabase(PostgreSQL)에 저장하며, 새로고침해도 기록이 유지됩니다.

> 지금은 로그인이 없어 링크를 아는 사람은 누구나 볼 수 있습니다. 남이 봐도 괜찮은 내용만 넣으세요. (접근 제어는 T07)

## 구조

| 경로 | 내용 |
|---|---|
| `supabase/schema.sql` | 표 9개, 제약, `task_status` 뷰, 집계·완료·회고 함수, T06용 접근 정책 |
| `contracts/pds-schema-v2.json` | 표·칼럼·관계·날짜 규칙·집계 규칙 |
| `src/lib/api.js` | DB 읽기·쓰기 (검색·필터·정렬은 서버에서 처리) |
| `src/lib/date.js` | 날짜 규칙 (UTC 저장, Asia/Seoul 표시) |
| `src/components/DayPage.jsx` | 하루 페이지: 기록 달력, Plan·Do·Note·See·Diary |
| `src/components/PlanBook.jsx` | 계획 노트: 계획과 수정 이력, 회고 집계, 모든 할 일, 실행 기록, 키워드, 완료 중복 방지 |

## 처음 설정

1. **Supabase 프로젝트 만들기**: supabase.com에서 새 프로젝트를 만들어요(지역은 Northeast Asia (Seoul) 추천).
2. **DB 만들기**: 대시보드 → SQL Editor → `supabase/schema.sql` 내용을 붙여 넣고 Run.
3. **키 넣기**: `.env.example`을 `.env.local`로 복사하고, Project Settings → API의 URL과 **anon(publishable) 키**를 넣어요.
   **service_role(secret) 키는 어디에도 넣지 않아요.**
4. **실행**
   ```
   npm install
   npm run dev
   ```

## 배포 (Vercel)

1. GitHub에 **공개 저장소**로 올려요. `.env.local`은 `.gitignore`로 빠져 있어요.
2. Vercel → New Project → 저장소 선택 → Environment Variables에 `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`를 넣고 Deploy.
3. **Settings → Deployment Protection에서 Vercel Authentication을 꺼요.** 켜져 있으면 시크릿 창에서 로그인 화면이 떠서 T06-C01에 걸려요.
4. 새 시크릿 창에서 결과물 주소와 소스 주소가 로그인 없이 열리는지 확인해요.

## 통과 기준 대응

| 기준 | 어디서 |
|---|---|
| C04~C08 계획 기간·우선순위·성공 기준·예상 시간, 수정해도 최초 계획 보존 | `plans` + `plan_revisions`(추가만), 계획 노트 → 계획 고치기 / 수정 이력 |
| C09~C17 할 일 CRUD, 마감일·우선순위·태그·예상 시간 | 하루 페이지 Plan, 계획 노트 → 모든 할 일 (삭제는 `deleted_at`) |
| C18~C20 검색·필터·정렬 | 계획 노트 → 모든 할 일. 분야·상태·우선순위(긴급·높음·보통·낮음)·마감일 범위·태그 필터, 서버 정렬 + 보조 기준(우선순위 → 번호), 기준을 화면에 표시 |
| C21~C22 완료 연속 두 번 → 기록 1건, 집계 +1 | `completions` 유니크 키 2개 + `complete_task`. 계획 노트 → "완료 요청 두 번 동시에 보내기" |
| C23~C27 실행 기록 시작·종료·소요 시간·막힘 사유, 계획 값 안 바뀜 | `executions` (새 줄로만 저장), 하루 페이지 Do |
| C28~C32 회고 집계 | `review_summary` 함수 (서울 기준 오늘, 대상 없으면 0) |
| C83 집계 값 → 근거 기록 | 계획 노트 → 회고 집계 숫자 누르기 |
| C33 개선점을 다음 계획에 반영 | 하루 페이지 See → `save_review`가 새 계획 버전과 이력에 회고를 연결 |
| C36 파일 하나로 내보내기 | 오른쪽 위 "JSON 내보내기" |
| C57 스크립트 문자열이 실행되지 않음 | React 기본 출력만 사용, `dangerouslySetInnerHTML` 없음 |
| C58 비밀키 노출 없음 | 브라우저에는 anon 키만, `.env.local`은 Git 제외 |

## 제출 전 점검

- [ ] 실제 계획 1개, 할 일 5개 이상, 실행 기록 3개 이상 입력 (예시 데이터 아님)
- [ ] 회고 집계가 모두 0은 아닌지 확인
- [ ] 할 일 제목에 `<img src=x onerror=alert(1)>`를 넣어 글자 그대로 보이는지 확인 → 확인 후 그 할 일은 삭제
- [ ] 저장소 전체에서 `service_role`, `sb_secret`, `eyJ` 검색 → anon 키 말고는 없어야 함 (`git log -p`도 확인)
- [ ] 배포 사이트 개발자 도구 → Network·Console에 service_role 키가 없는지 확인
- [ ] 새로고침 후 ID·날짜·값·단위가 같은지 확인
- [ ] 시크릿 창에서 결과물·소스 주소가 로그인 없이 열리는지 확인

## 짧은 확인 방법 (초안 — 제출 전에 내 말로 고치기)

1. **어디로 가나요**: 결과물 주소를 열면 오늘 날짜의 다이어리 페이지가 나와요.
2. **세 단계 안에 무엇을 하나요**: ① 오른쪽 위 "계획 노트" → ② "회고 집계"에서 "실제 시간" 숫자 누르기 → ③ 아래로 이동한 실행 기록 목록 확인
3. **무엇이 보이면 통과인가요**: 실행 기록 합계 분이 회고의 실제 시간과 같고, 각 기록에 시작·종료 시각과 연결된 할 일이 보여요.
4. **안 될 때는 무엇이 보이나요**: 맨 위에 "데이터를 불러오지 못했어요"라는 빨간 안내가 떠요.
