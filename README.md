# 술술트래블 (Sulsul Travel)

> 현재 작업 버전: **v3.1.2** · 함께 계획하고 현장의 순간을 이어 쓰는 오프라인 우선 여행 다이어리 & 취향 아카이브.

술술트래블은 개인 브라우저에 여행 데이터를 저장하는 정적 웹 앱입니다. Gemini AI는 사용자가 요청할 때 계획·기록 초안을 돕고, 최종 일정과 기록은 사용자가 검토하고 저장합니다.

## 지금 할 수 있는 일

- **라운지 놀이터 · 여행 관측소 · 익명 사용 통계 (확장 5단계, v3.1.2)**: 라운지 행성 안에서 **공개 엽서 댓글**, **지역 모닥불(채팅)**, **신고·차단(즉시 숨김/해제)**, **여행 관측소(축제·계절/날씨·항공/이동 팁)**를 제공합니다(`backend/supabase-playground.sql` 7개 테이블·12개 RPC, `travel-playground.js`). 설정 → 동행·백업에는 기본 꺼짐 상태의 **익명 사용 통계** 스위치(`usage-telemetry.js`)를 추가했으며, 켠 경우에만 5개 사건 개수(`첫 지역 기록 완료 · 발자국 기록 완료 · 에세이 저장 완료 · 중력맵 열기 · 라운지 탭 열기`)만 기록하고 지역명·본문·사진·좌표·계정 정보는 수집하지 않습니다.
- **중력맵 라운지 · 공개 동의 게시 · 유료 권한 경계 (확장 4단계, v3.1.1)**: `#modal-gravity-map`에 **라운지** 탭을 추가했습니다. 기존 `backend/supabase-travel.sql`을 확장하는 `backend/supabase-lounge.sql`(5개 테이블·9개 RPC·RLS·직접 쓰기 금지)과 REST 어댑터(`supabase-lounge-service.js`)를 통해 공개 동의한 여행자들의 행성·공개 엽서 피드·반응(`공감`/`가고 싶다`/`담아두기`)·중력 겹침(`끌리는 곳 N곳 겹쳐요`)을 연결합니다. 비공개·지인용 에세이, 일기, 지출, 사진, 좌표, 직접 추가한 장소는 전송하지 않으며, 서버 미연결 시에도 `[예시]` 라운지 미리보기로 궤도와 엽서를 체험할 수 있습니다. 유료 권한 판정은 트래블 단독 경계(`travel-entitlements.js`)로 분리해 서버 응답만 신뢰합니다.
- **로컬 '내 중력맵' 시각화 (v3.1.0)**: 계정·서버 없이 내 기록(방문·또 가고 싶다·추천·찜·에세이)만으로 중심 '나' 주변에 지역 행성과 궤도를 그립니다. 끌림이 강한 곳일수록 큰 행성으로 중심에 가깝게 놓이며, 범위 필터(전체·국내·해외·찜)·행성 상세 카드(이유 한 줄·연결된 내 에세이)·빈 상태 예시 미리보기(집계 제외)를 지원합니다. 추후 4단계 공개 라운지 중력맵은 기존 `backend/supabase-travel.sql` 확장과 트래블 단독 유료 경계를 기준으로 설계했습니다([설계 기준](docs/gravity-lounge-phase4-plan.md)).
- **끌림 신호 · 취향 한 줄 · 오늘의 끌림 (확장 3단계, v3.0.8)**: 지역별 끌림 점수(방문·또 가고 싶다·추천·찜·에세이 가중합, 상수 `WEIGHTS` 분리)를 계산하고 화면에는 숫자 점수 대신 **이유 한 줄**을 보여 줍니다. 종류 태그·계절·동행 패턴에서 한국어 조사를 맞춘 **여행 취향 한 줄**을 도출하고, 날짜 기반 결정적 해시로 같은 날 동일 추천을 유지하는 **오늘의 끌림**을 홈과 누적 통계에 표시합니다(예시 데이터 제외).
- **독립 여행 에세이 · 여행 엽서 2탭 공유 (확장 2단계, v2.6.6~v3.0.8)**: 비공개 하루 일기(`journals`)와 분리된 독립 에세이(분류 표시는 비공개가 기본이고 지인용·공개용이 있습니다)를 지역별·방문 기록별로 모아 보고, 방문 한 줄이나 비공개 일기에서 원본 무수정으로 에세이를 키울 수 있습니다. 사진은 `photoPlacements`와 `photoCaptions`로 문단 사이 원하는 자리에 한 줄 설명과 함께 놓을 수 있습니다(구버전 하위 호환 유지, v3.0.8). 여행의 순간·일정 기록·하루 회고와 사진을 골라 시간 순서로 옮기고, 기록 탭의 '이 여행의 에세이'와 홈 찾기에서 다시 찾습니다. 글은 공유 창이나 복사로 보내고 여행 이야기(PDF·글 파일)에 골라 넣을 수 있습니다(v2.8.5). 기존 AI 초안·다듬기 검토창(`#modal-ai-draft-review`, 오프라인·무키 로컬 정리 폴백 포함)과 그 지역의 지도나 사진과 한 줄을 담은 `1080×1350` 여행 엽서(클래식·저널·빈티지) 2탭 공유·백업 왕복을 지원합니다.
- **방문 지도 · 발자국 남기기 (확장 1단계, v2.6.4~v3.0.7)**: 일정 없이도 다녀온 국내 17개 시·도 / 250개 시·군·구와 해외 193개국(Natural Earth 50m 기반 3D 정사영 지구본, 주요 13개국 283개 행정구역 경계, 내장 Leaflet 2층 하이브리드 상세 지도)을 방문(세 단계 농도)과 찜(점선)으로 구분해 채웁니다. **발자국 남기기**는 지금 위치(1회성 기기 내 GPS 역매칭)와 과거 다녀온 곳(검색·지도·구글 지도 단축 링크 해석 `/api/resolve-map-link`·연·월만 입력) 2트랙으로 기록하고 저장 직후 에세이 작성으로 이어집니다. 완료된 비예시 여행에서는 방문 지역을 읽기 전용으로 자동 도출(수동 기록 우선 중복 통합)하며, 평생 통계에서 종류 태그 분포와 끌림 신호 상위 지역·집계 기준을 함께 확인합니다. 국내 지도 경계는 통계청 SGIS(2020) · `statgarten/maps`(MIT) 로컬 번들을 사용합니다.

- **선택형 가상 예제**: 첫 방문은 빈 내 여행에서 시작합니다. 가상 타이베이·타이중 5일 예제를 선택해 일정·기록·출력을 살펴볼 수 있으며 설정에서 예제 초안을 삭제하면 다시 자동 등록되지 않습니다. 기존 개인 여행과 별도 사본은 유지합니다.

- **큰 계획과 상세 일정**: 여행지를 거점으로 묶고 날짜·숙소·우선순위를 편집합니다. 거점이나 선택한 날짜 범위만 AI로 다시 제안받을 수 있습니다.
- **여행 중 일정 조정**: 오늘 화면에서 다음 일정, 완료 상태, 이동 정보와 RePlan 제안을 확인합니다. 완료·고정 일정은 재생성 보호 대상으로 취급합니다.
- **시간 재정렬 미리보기**: 등록된 일정 소요시간을 반영해 재정렬하고 변경 전·후를 확인합니다. 완료·고정·기록 연결 일정을 보존하며, 이동시간은 별도 일정으로 입력된 경우에만 계산합니다.
- **현장 퀵 캡슐과 SOS**: 오늘 날짜로 음성·메모·사진을 순간 기록에 빠르게 남기고, AI 캡슐 일기는 검토·승인 후에만 저장합니다. SOS는 오늘 도시의 국가로 긴급 번호를 고르며 출처가 확인된 번호만 보여 줍니다. [검토와 개선 계획](docs/architecture-review-v2.0.1-2026-11-21.md).
- **여행 기록**: 같은 날 여러 순간을 글 또는 사진으로 남기고 일정에 선택 연결합니다. 하루 회고와 각 일정의 기록은 따로 보존하며, AI 다듬기는 원문과 비교·승인 후 저장합니다.
- **사진 용량 최적화**: 기록 사진과 글자·영수증을 다른 기준으로 압축합니다. 설정에서 기존 사진의 용량과 확대 이미지를 비교하고 선택 적용합니다. 작은 사진을 반복 압축하지 않으며 글·대표사진·여행 연결을 유지합니다. [정책과 검증](docs/photo-storage-optimization-v2.0.0.md).
- **지출 사진과 모바일 복귀**: 지출 사진을 별도 보관하고 재실행·백업에서 복원합니다. 고정 저장 영역과 처리 상태를 제공하고 뒤로가기는 사진·편집창부터 닫고 마지막 화면에서 종료를 확인합니다. [동작과 제한](docs/expense-and-navigation-v1.9.8.md).
- **여행 중 자유 편집**: 카드 사이 삽입, 시간 미정 추가, 순서·날짜 이동, 보류·제거·복구와 안전한 되돌리기를 제공합니다. 기준 계획과 최근 수동 변경 이력을 보관합니다. [구현과 검증](docs/live-itinerary-v1.9.7.md).
- **현장 일정 변경**: 카드에서 시간·내용 수정, 취소·복구, 대체·삭제, 남은 일정의 지연 변경안을 사용할 수 있습니다. 기록은 보존하며 취소한 일정은 AI 조정에서 보호합니다. [동작과 검토 범위](docs/field-changes-v1.9.6.md).
- **모바일 여행 목록**: 상단 버전·통계를 유지하고 전체 폭 검색과 접는 상세 필터를 제공합니다. [재현과 검토 범위](docs/mobile-header-v1.9.5.md).
- **기록 저장 복구**: 구버전 캐시가 새 화면과 섞이는 것을 검사하고 안전하게 업데이트합니다. 저장 후 화면 오류를 저장 실패로 알리지 않으며 작성 중 자동 새로고침을 막습니다. [재현과 수정 범위](docs/record-recovery-v1.9.4.md).
- **가계부**: 여러 통화의 지출·환전·예산을 관리하고 지출 거래와 사진을 편집합니다. 지출 탭 인라인 환율 계산기와 여행 도구 모달 계산기는 공용 `QuickCurrencyUI`로 통합되어 같은 환율 기준·빠른 금액 칩·MEP 동기화를 씁니다(v3.0.8). 함께 쓴 돈은 낸 사람과 함께한 사람을 적어 두면 누가 누구에게 얼마를 보낼지 셈합니다. 영수증 OCR은 사용자가 요청할 때 실행됩니다.
- **여행 공유와 백업**: 앱이 없는 동행에게는 하루 또는 전체 일정을 글로 보냅니다. 일정 사본은 길이 제한 안에서 링크로 복사하고, 큰 데이터는 JSON 파일로 전달할 수 있습니다. 고친 계획을 다시 받으면 바뀐 곳을 골라 가진 여행에 반영합니다. 설치한 앱에서는 받은 링크를 붙여 넣어 엽니다. GitHub Gist는 개인 백업이며 실시간 공동편집은 아닙니다.
- **휴대폰 JSON 백업·복원**: 설정의 JSON 백업에서 파일을 준비한 뒤 저장하거나 공유합니다. JSON 복원은 파일 내용을 먼저 확인하고 승인해야 현재 여행 목록을 교체합니다. 글·사진·지출을 포함하며 API 연결 설정은 넣지 않습니다. [사용 방법과 복원 경계](docs/backup-restore-v1.9.2.md)를 참고하세요.
- **여행 이야기**: 날짜별 예정/완료/건너뜀 일정, 순간·일정 글·하루 회고를 PDF·Markdown·텍스트로 출력합니다. 원문/승인문·사진을 선택하며 기록하지 않은 실제 방문 시각이나 경험을 만들지 않습니다.
- **선택형 동행 연결**: Supabase 서버를 설치하고 연결하면 보기/편집 초대, 공동 계획 확인·전송, 변경 이력과 충돌 검토를 사용합니다. 개인 글·사진·지출은 공동 서버에 보내지 않습니다. 설정 전에는 비활성입니다.
- **오프라인 사용**: 캐시된 앱과 기기 저장 데이터는 네트워크 없이 볼 수 있습니다. AI, 새 지도 타일, 환율 갱신, Gist 백업에는 네트워크가 필요합니다.

## 데이터와 개인정보

- 공개 앱에는 개인 여행 계획·확정 항공편·거래·일기를 기본 자료로 넣지 않습니다. 기존 기기에 저장된 구 예제는 개인 로컬 계획으로 보존하며, 사용자 요청 없이 지우거나 다른 사람에게 전송하지 않습니다.

- 여행·일정·기록·지출은 브라우저의 IndexedDB(`sulsul-travel-trips-v1`)에 여행 하나씩 저장됩니다(v2.0.8). v2.0.7까지 쓰던 `localStorage`의 `st_trips_v2` 문서는 처음 열 때 원래 문서를 따로 보관한 뒤 옮기고, 이전 버전용 사본으로 30일 남깁니다.
- 기록 사진과 지출 사진은 비율을 유지한 보관본과 썸네일을 IndexedDB 사진 보관소에 둡니다. 여행 자료에는 보관본 ID만 남고, 전체 백업 파일을 만들 때 사진을 다시 담습니다. 저장 실패 시 순간·하루 사진 초안을 유지하고 재시도·파일 보관을 제공합니다. 설정 → 동행·백업 → 저장 공간에서 사용량·영구 보관·마지막 백업을 확인할 수 있습니다.
- `st_gemini_key`와 `st_github_pat`은 브라우저 저장소에 암호화되지 않은 상태로 보관됩니다. 공유 기기에서는 사용하지 마세요.
- AI 실행 시 요청에 필요한 여행 설명, 일정·일기 텍스트 또는 사용자가 선택한 영수증 이미지가 Google Gemini API로 전송됩니다. Gist 백업은 전체 여행 데이터를 GitHub로 보냅니다. 공유 파일과 링크에는 선택한 기록·금융 정보를 넣을 수 있습니다.
- Gist 복원은 현재 기기의 여행 목록 전체를 백업 내용으로 교체합니다. 복원 전에 현재 데이터를 별도 백업하세요.

## 사용 전 확인할 제한

- 동행 서버는 기본 미설정입니다. [설치 안내](docs/collaboration-setup.md)와 SQL/RLS 실제 검증을 마친 뒤 활성화하세요. 서버 변경은 확인/전송 버튼을 통해 반영하며 자동 실시간 병합은 하지 않습니다. 현재 임시 로그인은 기기 간 같은 계정의 복구를 제공하지 않습니다.
- 사진 보존 용량 확대를 위한 완전한 IndexedDB 미디어 저장소와 자동 이전은 후속 과제입니다. 기기 변경·브라우저 데이터 삭제 전에 JSON 백업을 만드세요.

## 구조

```text
index.html                         앱 셸 마크업, 버전, 부팅 보호
api/resolve-map-link.mjs          구글 지도 단축 링크 해석 서버 API(SSRF 화이트리스트 검증)
js/app/main.js                     전역 상태, 부팅, 화면 전환
js/app/trip-commands.js            여행 저장소 연결, 저장 명령
js/app/modal-control.js            창 여닫기, 뒤로가기, 키보드
js/domain/                         여행 사본 계약, RePlan 도메인, 끌림·취향(travel-gravity.js), 라운지·겹침(travel-lounge.js), 놀이터(travel-playground.js), 익명 통계(usage-telemetry.js), 유료 권한 경계(travel-entitlements.js), 좌표 역매칭·구글 지도 파싱(place-locator.js), 해외 행정구역(world-subregions-data.js, world-subregions-paths.js)
js/application/                    AI 작업 오케스트레이션
js/infrastructure/storage/         여행 저장소, 일기 초과 저장소
js/infrastructure/collaboration/   공동 계획·공개 라운지 Supabase REST 어댑터(supabase-travel-service.js, supabase-lounge-service.js)
js/presentation/                    동행 화면, 기록 편집, 지출 편집, 공유 UI, 준비물 화면(checklist-tab.js), 기록 탭(journal-tab.js),
                                   가계부 탭(expenses-tab.js)·공용 빠른 환율 계산기(quick-currency-ui.js)·환전과 환율(exchange-ui.js)·셸 공통 동작(shell-actions.js),
                                   초기 자산과 통화 선택(budget-ui.js)·사용내역 통계(expense-analytics.js)·지출 입력창(expense-editor.js),
                                   계획 탭 큰 계획·구간 상세·서브탭(plan-blocks.js)·도시별 날짜(domain/trip-cities.js, trip-cities-ui.js)·예약·도시 가이드(plan-guides.js)·일정표(plan-timeline.js)·지도(plan-map.js)·노선도(route-map.js)·도시의 자리(domain/place-coords.js),
                                   평생 여행 통계 대시보드(lifetime-analytics.js)·내 여행 허브(hub-view.js),
                                   동행 현장 모달(companion-modals-ui.js)·현장 퀵 캡슐(quick-capsule-ui.js)·오늘 화면과 현장 HUD(today-view.js)·일일 예산 소진 속도(budget-pacing.js)·일정 카드(spot-cards.js),
                                   방문 지도(visit-map-ui.js, visit-map-stage.js, visit-leaflet-map.js, world-subregions-loader.js)·발자국 남기기(quick-visit-ui.js)·내 중력맵(gravity-map-ui.js)·에세이(essay-ui.js, essay-editor-ui.js)·엽서(postcard-ui.js, postcard-art.js),
                                   화면 동작 위임(ui-actions.js: data-on-click 등 → UiActions.define)
js/destinations/                    기본·남미·원난 목적지 지식 팩
kb-travel.js                       예시 여행·초기 여행 템플릿
sw.js                              앱 셸 오프라인 캐시
css/                               색 변수(app-theme.css)·창(sheets.css, windows.css)·화면별 스타일(home.css, trip-day.css, trip-plan.css, trip-tabs.css 등)
tests/                             계약·브라우저 통합 검사
```

앱은 Vanilla JavaScript 기반 정적 PWA이고 개인 사용은 서버에 의존하지 않습니다. 입력 계약·사진·날짜별 이야기·선택 협업 모듈을 기존 앱 셸에 연결했습니다. [v1.8.9 구현 기록](docs/implementation-v1.8.9.md)과 [모바일 검토 보고서](docs/ux-review-v1.8.8-2026-10-07.md)를 참고하세요.

현재 구조의 실제 위험과 개선 순서는 [v1.9.2 구조 검토](docs/architecture-review-v1.9.2-2026-10-09.md), 수정 범위와 남은 이전 과제는 [v1.9.3 구조 보강](docs/architecture-hardening-v1.9.3.md)에 정리했습니다. 기존 검사가 통과해도 여러 탭·AI 최종 검증 바인딩·날짜 재연결 같은 전체 앱 경로는 별도 재현이 필요합니다.

## 로컬 실행과 검증

PowerShell에서 저장소 루트의 `.\tools-serve.ps1`을 실행하고 `http://localhost:8080/`을 엽니다. PWA와 서비스워커 검증에는 `file://` 대신 localhost를 사용합니다.

Node.js 18 이상이 있는 환경에서는 아래 명령으로 전체 단위 검사·경계/릴리스 검사·브라우저 검사·종합 게이트를 실행합니다.

```powershell
$unitTests = Get-ChildItem .\tests -Filter '*.test.mjs' | Sort-Object Name | ForEach-Object { $_.FullName }
node --test $unitTests
node .\tools\lint-boundaries.cjs
node .\tools\check-release.cjs

# 브라우저 검사 전체 일괄 실행
Get-ChildItem .\tests -Filter '*.browser.cjs' | Sort-Object Name | ForEach-Object {
  node $_.FullName
  if ($LASTEXITCODE -ne 0) { throw "FAIL: $($_.Name)" }
}

# 종합 게이트(단독 실행 권장)
.\tools-verify.ps1
```

개별 브라우저 검사 목록(알파벳 순):
`activity-journal`, `ai-draft-review`, `ai-engine`, `ai-reliability`, `archive-windows`, `backup-restore`, `budget-analytics`, `budget-pacing`, `checklist-tab`, `collaboration-review`, `collaboration-review-ui`, `commit-guards-modal-close`, `companion-modals`, `companion-refresh`, `contrast`, `create-trip`, `demo-onboarding`, `device-theme`, `document-store`, `domestic-trip`, `draft-recovery`, `draft-studio`, `entry-safety`, `expense-editor`, `expense-form`, `expense-list-paging`, `expense-photo-quota`, `expense-photo-repository`, `expense-split`, `expenses-tab`, `feature-placement`, `field-records`, `field-tools`, `gravity-map`, `header-hub`, `hub-journal`, `hub-view`, `journal-actions`, `journal-identity`, `journal-tab`, `korea-map-lazy`, `lifetime-analytics`, `line-icons`, `live-itinerary`, `live-itinerary-ui`, `mobile-navigation`, `mobile-navigation-ui`, `mobile-ui`, `modal-focus`, `modal-rules`, `moment-journal`, `money-and-touch`, `photo-compression`, `photo-optimization`, `photo-optimization-ui`, `plan-blocks`, `plan-guides`, `plan-map`, `plan-overview`, `plan-timeline`, `quick-capsule`, `quick-plan`, `readability`, `receipt-scan`, `record-media`, `record-persistence`, `records-consistency`, `record-search`, `reliability`, `report-gist-chat`, `route-map`, `schedule-change`, `schedule-change-ui`, `schedule-tuning`, `service-worker`, `service-worker-upgrade`, `settings-ui`, `share-update`, `shell-zero-inline`, `small-text`, `spot-cards`, `spot-realignment-ui`, `structural-reliability`, `today-view`, `travel-backup-ui`, `travel-essays`, `travel-level`, `travel-spirit`, `travel-story`, `trip-actions`, `trip-calendar`, `trip-cities`, `trip-dates`, `trip-essays`, `trip-journal`, `trip-share`, `trip-store-idb`, `trip-text`, `undo-delete`, `ux-worst-case`, `version-history`, `visit-map`, `voucher-import`, `weak-network`, `workspace-header` (각각 `node tests/<이름>.browser.cjs`).

브라우저 검사에는 Playwright와 Chromium이 필요하며 실제 Gemini 키를 호출하지 않고 합성 여행 데이터로 실행합니다. 실기기 카메라·키보드·메신저 링크 인식은 별도로 확인해야 합니다.

## 배포와 버전

운영 앱은 저장소에 연결된 Vercel 프로젝트가 `main` 브랜치의 변경을 배포하며 주소는 [sulsul-travel.vercel.app](https://sulsul-travel.vercel.app/)입니다. `vercel.json`은 `node tools/build-public.cjs`로 생성한 `public`만 제공하도록 지정합니다. Node 기본 모듈로 공개 앱 파일만 복사하며 런타임 의존성을 추가하지 않습니다. 개발 문서·첨부·검사·참고 이미지는 배포 산출물에서 제외합니다. 기존 산출물이 있으면 임의 삭제·덮어쓰기 없이 빌드를 중단하므로 로컬 재검증은 `.local-review`의 새 출력 경로를 사용하세요. GitHub Pages는 호스팅 대상이 아닙니다. 새 버전에서는 `index.html`·`sw.js`·`package.json`·변경 기록을 함께 갱신합니다. 공개 자료 수정은 [v1.9.0 개인정보 경계 기록](docs/privacy-demo-v1.9.0.md), 기존 기기의 초안 정리는 [v1.9.1 후속 기록](docs/privacy-existing-v1.9.1.md)을 참고하세요.
