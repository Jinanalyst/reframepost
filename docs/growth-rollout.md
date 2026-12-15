# Reframe 성장 기능 적용 안내

기준은 Jinanalyst/reframepost의 40cb8f8입니다. 기존 Next.js App Router, Auth.js, Drizzle/MySQL, Polar와 예약 발행 로직을 사용합니다. 운영 배포와 DB 변경은 이 패키지에 포함된 코드를 적용할 때 진행합니다.

## 적용 순서

1. 기존 서비스와 분리된 스테이징에서 시작합니다. 소스 ZIP을 사용하거나 기준 커밋에서 새 브랜치를 만들어 git am reframe-growth.patch를 실행합니다. 두 방법을 중복 적용하지 않습니다.
2. 기존 환경 변수를 설정하고 npm ci를 실행합니다. 운영 인증 토큰이나 실사용자 데이터를 스테이징에 복사하지 않습니다. NEXT_PUBLIC_SITE_URL은 실제 서비스 원점과 일치해야 합니다. 미설정 시 추적 링크는 https://reframepost.site 를 사용합니다.
3. DB 백업 후 migrations/0005_growth.sql을 적용합니다. 새 테이블 growth_profiles, growth_links, growth_events, growth_reports만 생성합니다. 기존 users.plan, 결제, 토큰, 예약, 글 데이터는 변경하지 않습니다. 새 코드에는 이 네 테이블이 필요합니다.
4. 서버 전용 GROWTH_SECRET에 충분히 긴 임의 키를 설정합니다. 미설정 시 AUTH_SECRET을 사용합니다. 키를 교체하면 기존 링크별 이벤트 토큰이 바뀌고 이전 익명 방문자와 새 방문자를 매칭할 수 없습니다.
5. 프록시가 클라이언트 입력을 덮어쓰는 신뢰 가능한 IP 헤더를 제공할 때만 GROWTH_IP_HEADER를 지정합니다. 생략하면 클릭은 기록하고 일별 순방문 추정치는 비워 둡니다. 앱은 클릭 IP와 브라우저 문자열 원문을 저장하지 않습니다. 인프라 로그, 보관 기간, 도메인 검증과 악용 신고 대응은 별도로 점검합니다.
6. npm test, npm run build 후 스테이징에서 아래 항목을 확인합니다. 운영 전환 후 문제가 생기면 기존 앱 버전으로 되돌리고 새 테이블은 보존합니다. 이미 공유한 /r 링크는 이전 앱에 없으므로 리디렉션 라우트를 유지해야 합니다.

## 요금제와 사용 흐름

- Google 로그인 후 /growth에서 프로필을 저장합니다. 기존 유료 사용자는 /dashboard에서 이전 작성 도구를 계속 쓸 수 있습니다.
- 무료 범위는 사업 프로필, 30일 미션, 규칙 기반 주간 아이디어, 기존 하루 5회 초안입니다. 기존 $49 평생권 및 관리자에게 AI 전략, 링크, 전환 입력, 코칭과 기존 유료 도구를 제공합니다. 별도 구독 상품은 만들지 않았습니다.
- 주간 추천과 실험 제안은 조회 시 생성합니다. UTC 월요일 기준으로 성공한 결과를 저장합니다. 프로필이나 추천 원문이 바뀌면 다시 생성할 수 있습니다. AI가 없거나 응답 검증이 실패하면 템플릿을 사용합니다. 주간 자동 메일을 발송하지 않습니다.
- Create에서 목적을 선택하고 초안을 만든 뒤 Add tracking link에서 프로필과 같은 HTTPS 원점의 주소를 입력합니다. UTM 캠페인을 지정하고 새 링크를 글마다 하나씩 사용합니다. 승인한 예약에 연결됩니다. 외부에서 재사용한 링크의 유입은 원래 링크에 귀속됩니다.
- Analytics는 현재 시점부터 직전 7/30/90일과 그 앞의 같은 길이 기간을 비교합니다. 발행 수는 Reframe의 posted 글 기준입니다. LinkedIn 노출과 절약 시간은 Conversions에서 링크별 증가분으로 기록합니다. 수동 입력은 기록 시각 기준이며 Undo로 취소합니다.
- 코치는 최근 7일에 발행한 추적 게시물 중 2개 이상이 있고 단독 선두에 클릭 3회 이상이 있을 때만 순위를 표시합니다. 클릭 수는 노출 대비 효율이나 인과관계를 입증하지 않습니다.

## 웹사이트 이벤트

Conversions에서 해당 링크의 Server event setup을 엽니다. 고객 사이트는 유입 시 utm_content 값을 보관하고 실제 이벤트 발생 시 백엔드에서 POST /api/growth/events를 호출합니다. 브라우저에 토큰을 노출하지 않습니다. SDK는 포함하지 않습니다.

```js
const response = await fetch(process.env.REFRAME_ORIGIN + "/api/growth/events", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    Authorization: "Bearer " + process.env.REFRAME_LINK_TOKEN
  },
  body: JSON.stringify({
    link: attributedLinkId,
    event: "Signup",
    eventId: persistentEventUUID,
    visitorId: anonymousVisitorUUID
  })
})
if (response.status !== 204) throw new Error("Event rejected")
```

- Website Visit, Signup, Free Trial, Demo Request, Contact Inquiry, Purchase를 지원합니다. 링크별 토큰과 UUID를 매칭합니다. 수집에 필요한 동의 절차는 고객 사이트에서 처리합니다.
- 방문자는 무작위 UUID를 유지합니다. 이름·이메일을 보내지 않습니다. 이벤트는 매번 새 UUID를 쓰고 재시도에만 같은 값을 사용합니다. 서버 수신 시각으로 집계합니다. 동일 이벤트를 수동으로 또 기록하지 않습니다.
- 리드는 데모와 문의 건수입니다. 고객 수는 기간 내 구매한 고유 방문자 ID와 수동 입력한 고객 수의 합입니다. 여러 기기나 ID 변경으로 중복될 수 있습니다. 전환율은 기간 내 서버 방문 ID 중 같은 기간 가입이 확인된 ID 비율입니다. 수동 건수는 제외하며 양쪽 ID 자료가 없으면 비워 둡니다.

## 운영 전 확인

- 서로 다른 무료·평생권 계정에서 프로필, 전략, 이벤트 토큰, 예약 및 미션 접근이 분리되는지 확인합니다.
- 실제 Google 로그인, X 동기화, AI 응답과 사실 검토, LinkedIn 테스트 글 승인·취소·예약, 기존 평생권 접근을 확인합니다. 자동 생성된 문구는 게시 전에 원문과 대조합니다.
- 미리보기 요청과 일반 방문을 구분하고 가입 재전송, 잘못된 토큰, 수동 입력 취소, 기간 변경을 확인합니다. 대량 트래픽 전에는 이벤트 페이지네이션, 보관·삭제 주기와 속도 제한을 검토합니다.
