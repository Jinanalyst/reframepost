# X Autopilot 설정 가이드

X Autopilot은 관리자(ADMIN_EMAILS)만 쓸 수 있습니다. 다른 사람에게는 `/admin/autopilot`과 `/api/autopilot`이 404로 보입니다.

## 1. X 개발자 포털 (console.x.com)

1. https://console.x.com 에 로그인하고, 지금 Reframe에서 쓰는 앱(`X_CLIENT_ID`의 앱)을 엽니다.
2. **User authentication settings → Edit**
   - App permissions: **Read and write** (DM 권한은 필요 없음)
   - Type of App: **Web App, Automated App or Bot** (Confidential client)
   - Callback URI: `https://reframepost.site/api/x/callback`
   - Website URL: `https://reframepost.site`
   - **Save**. Client ID와 Client Secret은 그대로 씁니다.
3. **Billing**: pay-per-use 크레딧을 충전합니다. $5면 글 약 330개(링크 없는 글 $0.015)입니다. 콘솔에서 지출 한도도 걸어 두면 이중 안전장치가 됩니다.
   - 가격(2026-12-10 docs.x.com 기준): 글 작성 $0.015, **링크가 든 글 $0.20**, 글 읽기 $0.005/개, 이미지 alt text $0.005.
   - 가격은 `lib/autopilot/config.ts`에 있습니다. X가 가격을 바꾸면 이 파일의 숫자도 바꿔 주세요.
4. 고객은 지금처럼 읽기 권한만 받습니다. 쓰기 권한(`tweet.write`, `media.write`)은 관리자가 연결할 때만 요청합니다.

## 2. 데이터베이스 (배포 전에 한 번)

hPanel → 데이터베이스 → phpMyAdmin → Reframe DB → **SQL** 탭에 `migrations/0004_x_autopilot.sql` 내용을 붙여넣고 **Go**를 누릅니다. 0001~0003을 이미 실행했다면 0004만 실행하면 됩니다.

## 3. 환경 변수 (hPanel → Node.js 앱 → Environment variables)

| 변수 | 값 | 설명 |
|---|---|---|
| `AUTOPILOT_DRY_RUN` | `true` | 테스트 모드. 정확히 `false`일 때만 실제로 게시됩니다. |
| `AUTOPILOT_MONTHLY_CAP_USD` | `5` | 한 달 예상 지출 상한(글 + 결과 새로고침). 도달하면 멈추고 안내가 뜹니다. |
| `X_MEDIA_SCOPE` | (비워 둠) | 이미지 업로드 scope. 비워 두면 `media.write`를 씁니다. X가 `media`처럼 모르는 scope를 받으면 "You weren't able to give access to the App" 화면이 뜹니다. |

이미 있어야 하는 값: `X_CLIENT_ID`, `X_CLIENT_SECRET`, `ADMIN_EMAILS`, `CRON_SECRET`, `TOKEN_ENCRYPTION_KEY`, `DATABASE_URL`, 그리고 AI 키(`GROQ_API_KEY` 등).
환경 변수를 바꾼 뒤에는 앱을 다시 배포(Redeploy)하거나 재시작하세요.

## 4. Hostinger 크론

이미 1분마다 도는 크론을 그대로 씁니다. Autopilot은 같은 엔드포인트에서 함께 처리됩니다. 크론이 없다면 hPanel → 고급 → Cron Jobs → Custom (`* * * * *`)에 추가하세요:

```
curl -fsS -H "Authorization: Bearer 여기에_CRON_SECRET" https://reframepost.site/api/cron/publish > /dev/null 2>&1
```

## 5. 처음 사용하기 (테스트 모드)

1. `/admin/autopilot`을 엽니다. "minimum to start" 프로젝트가 자동으로 만들어져 있습니다.
2. 상단의 **Reconnect X to allow posting**을 눌러 X를 다시 연결합니다(쓰기 권한 승인).
3. **Add posts**에서 30개를 넣습니다. 붙여넣기(글 사이에 `---`만 있는 줄), CSV(`text,date,time,image`), 또는 **Write 30 posts** 중 하나를 고르고, Preview로 확인한 뒤 **Save as drafts**를 누릅니다.
4. **Review**에서 승인합니다. 키보드는 A 승인, S 건너뛰기, E 수정입니다. `[FILL IN]`이 남은 글, 280자를 넘는 글, 중복 글은 승인되지 않습니다.
5. **Calendar → Fill calendar**를 누르면 승인한 글이 22:00 / 02:00(서울) 빈 슬롯에 들어갑니다. 드래그하거나 시간을 직접 바꿀 수 있습니다.
6. 슬롯 시간이 되면 크론이 처리합니다. 테스트 모드에서는 X로 보내지 않고 서버 로그에 `[autopilot test mode] would post ...`를 남기고 "Posted (test)"로 표시합니다.

## 6. 테스트 모드 끄고 실제 글 1개 올리기

1. **Results** 탭에서 **Put test posts back in the queue**를 누릅니다. 테스트로 "게시된" 글이 승인 상태(슬롯 없음)로 돌아갑니다. 슬롯이 없는 글은 올라가지 않습니다.
2. hPanel에서 `AUTOPILOT_DRY_RUN=false`로 바꾸고 다시 배포합니다. 상단의 노란 "Test mode" 배너가 사라졌는지 확인하세요.
3. **Calendar**에서 글 **하나만** 5분쯤 뒤로 시간을 지정합니다(Fill calendar는 아직 누르지 마세요).
4. 몇 분 뒤 Review → Posted에 **Open on X** 링크가 생기면 성공입니다.
5. 문제가 생기면 상단의 빨간 **Pause everything**을 누르세요. 언제든 모든 게시가 멈춥니다.

## 상태 설명

- **needs_check**: X가 시간 안에 답하지 않았거나 답이 불분명했습니다. 이미 올라갔을 수 있어서 자동으로 다시 시도하지 않습니다. X에서 확인한 뒤 "It's live" 또는 "Not on X"를 누르세요.
- **failed**: X가 분명히 거절했습니다(올라가지 않음). 고친 뒤 "Back to draft" → 다시 승인하세요.
- 로그인 만료 또는 계정 제한: 전체가 자동으로 일시정지되고 상단에 이유가 표시됩니다.
- 2시간 넘게 놓친 슬롯: 몰아서 올리지 않고 다음 빈 슬롯으로 옮깁니다.

## 확인하지 못한 것

- 이미지 alt text API(`POST /2/media/metadata`)의 요청 형식은 문서 페이지가 404여서 확인하지 못했습니다. alt text 저장이 실패해도 글은 올라가고, 서버 로그에 경고만 남습니다.
- 업로드 권한 scope는 `media.write`를 씁니다. `media`로 요청하면 X가 연결을 거부합니다.
