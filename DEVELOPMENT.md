# 술술트래블 개발 가이드

이 문서는 현재 앱 구조와 검증 방식을 설명합니다. 이전 구조를 기술한 문서는 상단에 역사 자료 또는 목표 설계라고 표시합니다. 현재 소스 버전은 `3.1.2`입니다. 원격 저장소와 배포 반영 여부는 별도로 확인합니다.

## 실행 구조

- 정적 PWA: `index.html`, CSS, 로컬 JavaScript 모듈을 브라우저에서 실행합니다. 개인 사용은 서버 없이 가능하며 공동 계획만 선택형 Supabase REST 서버를 사용합니다.
- 앱 셸: `index.html`에는 화면 마크업과 버전·부팅 보호 스크립트만 있고, 전역 상태·부팅·화면 전환은 `js/app/main.js`(v2.6.7), 저장 명령은 `trip-commands.js`, 창 제어는 `modal-control.js`에 있습니다(v2.7.1). 저장·AI 오케스트레이션·RePlan·기록 편집·지출 편집·공유는 독립 파일입니다.
- 저장: 여행 컬렉션은 IndexedDB(`sulsul-travel-trips-v1`, v2.0.8)에 여행 하나씩 저장하며, 지역·방문 기록(`sulsul-travel-places-v1`)과 독립 에세이(`sulsul-travel-essays-v1`)는 전용 IndexedDB 저장소를 씁니다. 일기 초과 보관과 기록·지출 사진 Blob/썸네일도 IndexedDB를 사용합니다(`localStorage['st_trips_v2']`는 이전 버전용 사본 및 IDB 불가 환경 폴백으로만 유지).
- AI: 브라우저가 사용자가 제공한 Gemini 키로 Google API를 호출합니다. AI 결과는 초안이며 승인이 있어야 적용됩니다.
- 공유: 링크/파일은 사본, Gist는 개인 백업, 서버 초대는 공동 계획 연결입니다. 서버 변경은 명시 확인/전송·비교/승인·revision 충돌 방어로 반영하며 자동 병합을 하지 않습니다.
- 예제: 공용 KB는 기능 설명용 가상 자료만 담습니다. 최초 방문 자동 주입이나 개인 자료로 채우는 자가 치유를 하지 않습니다. 사용자의 명시 선택으로 추가하고 정확한 ID·표식으로 삭제합니다.
- 배포: Vercel은 `tools/build-public.cjs`의 공개 파일 목록을 `public`에 복사한 결과만 제공해야 합니다. 개발 문서·첨부·검사·SQL 등 저장소 전체를 정적 웹 루트로 배포하지 않습니다.

## 주요 파일

| 파일 | 책임 |
| --- | --- |
| `index.html` | 앱 셸, 주요 화면 마크업, `APP_VER`, 부팅 보호(`SulsulShell`, `data-booting`)와 스크립트 목록 (인라인 `<style>` 0개, 인라인 이벤트 처리기 0곳) |
| `js/app/trip-commands.js` | 여행 저장소(`TripRepository`) 연결과 저장 명령(v2.7.1): `commitTrip`·`commitTripRecord`·`commitTripsCommand`·`saveTrips`. 여행을 바꾸는 화면은 모두 이 명령을 부른다 |
| `js/app/modal-control.js` | 창 제어(v2.7.1): `openModal`·`closeModal`, 작성 중 이탈 확인, `popstate`·`keydown`. `main.js` 바로 앞에서 실행해야 한다 |
| `js/app/main.js` | 앱 본문(v2.6.7): 전역 `State`, 부팅(`initApp`), 화면·탭 전환, 알림(`showToast(글, 시간)` 또는 `showToast(글, { ms, mark })`, `mark`는 선 아이콘 이름, v3.0.1). 스크립트 목록의 맨 끝에서 실행한다. 새 화면 코드는 `js/presentation/`에 둔다 |
| `js/infrastructure/storage/document-store.js` | 문서 하나짜리 IndexedDB 저장소의 공용 엔진(v2.6.7, `SulsulTravel.DocumentStore`): 트랜잭션 하나로 읽고 고치고 쓰기, 막힌 동안의 임시 보관과 합치기, 손상 복구, 여는 시간 제한. `place-store.js`·`essay-store.js`는 설정만 넘긴다 |
| `css/app-theme.css` | 세 테마(모던·라이트그레이·딥블랙)의 색 변수가 있는 한 곳(v2.5.8). **색 값은 여기와 `css/visit-map.css`(지도 색)에만 적는다**(v3.0.1, `index-static` 검사가 지킨다). 새 색은 세 테마에 함께 적는다. 뜻이 있는 색은 이름으로 쓴다: 알림 `--notice-*`, 여행 상태 `--st-*`, 통계 `--chart-*`, 종이 `--paper*`, 그림자 `--shadow-*` |
| `css/sheets.css` · `css/windows.css` | 창(v3.0.1). `sheets.css`는 3단 틀(`.sheet-scroll-layout` 안의 `.sheet-sticky-header`·`.sheet-scroll-body`·`.sheet-sticky-actions`)과 함께 쓰는 부품(`.ui-btn`·`.ui-field`·`.ui-row`·`.ui-tiles`·펼치는 칸 `.ui-more` 등), `windows.css`는 창마다의 모양이다. 새 창은 앞의 부품으로 먼저 만든다 |
| `css/home.css` · `css/trip-day.css` · `css/trip-plan.css` · `css/trip-tabs.css` | 화면별 스타일(v3.0.1). 앱 머리와 홈 · 여행 바, 다섯 탭, 오늘 탭, 일정 카드 · 일정 탭의 시간표와 지도, 거점 상세 · 지출, 기록, 준비, 동행 탭 순이다. 아래에 뜨는 막대의 자리는 `--bar-lift`만 바꾼다(`companion-refresh.css`) |
| `js/domain/trip-adapter.js` | 시드/구버전/공유/AI 입력 계약, 도시명, 현지 날짜, 여행 단계 |
| `js/domain/currency-wallets.js` | 공용 환율·다통화 지갑 계산 도메인(v2.5.0~v2.5.2, `SulsulTravel.CurrencyWallets`, 고정): 100여 개 통화 표(`CURRENCY_INFO`, 바뀐 옛 통화도 남긴다), 환율 우선순위·ARS MEP(R-6), 단일 환율 변환(`convert`·`formatRate`), 입력 `trip`을 변형하지 않는 순수 지갑 정산(`calculate`) |
| `js/domain/country-catalog.js` | 공용 국가·도시 지식 카탈로그 도메인(v2.5.1, `SulsulTravel.CountryCatalog`, 고정 API): 여행 컨셉(`TRAVEL_CONCEPTS`), 140+국가 데이터베이스(`COUNTRY_DATABASE`, 사용자 정의 국가 추가 허용), 표준 국가·도시 분리(`resolveCanonicalCountry`, 정규식 이스케이프), 목적지 정규화(`normalizeTripDestinations`). 자료가 없는 나라(`UNLISTED`)는 null을 돌려준다. 이름은 자리 표(`place-coords.js`)와 함께 낱말로 온전히 맞을 때만 읽고, 여행의 나라가 있으면 `resolvePlace(이름, 나라들)`로 그 안에서 먼저 찾는다(v3.0.2). 나라를 더하면 `UNLISTED`에서 뺀다 |
| `js/presentation/travel-spirit.js` · `css/travel-spirit.css` · `icons/spirit/` | 여행정령(v2.9.1, `SulsulTravel.TravelSpirit`, 고정). 정령 포즈(`poseHtml`), 선 아이콘(`iconHtml`), 첫 화면의 작은 움직임. 저장된 표시를 아이콘 이름으로 바꾸는 표는 `js/domain/saved-marks.js`에 있다(v3.0.1). 일정은 `spotIconHtml`, 지출 분류는 `catIconHtml`, 표시가 붙은 이름표는 `labelHtml`, 국기·표지는 `emblemHtml`, 마크업은 `data-spirit-icon`. 저장하는 값은 이모지 그대로 둔다. 새 화면에 이모지를 적지 말고 여기 이름을 더해 쓴다(lint ICON01). 새 그림은 `sw.js` 목록에도 적는다. |
| `js/domain/saved-marks.js` | 저장된 표시(`typeIcon`·`coverEmoji`·여행지 안내의 이름표)와 선 아이콘의 대응표(v3.0.1, `SulsulTravel.SavedMarks`, 고정): `nameOf`·`split`·`forCategory`. 저장 값은 예전 버전과 공유 사본이 읽으므로 바꾸지 않고 그릴 때만 옮긴다 |
| `js/domain/trip-cities.js` · `js/presentation/trip-cities-ui.js` | 어느 날 어느 도시인가(v2.9.0, `SulsulTravel.TripCities`·`TripCitiesUI`, 고정). 거점을 도시마다 나누고(`legs`), 정하지 않은 날을 찾고(`needsPlan`), 정한 것을 하루·거점·도시 목록에 함께 적는다(`assign`). `day.city`를 새로 정하는 코드는 이 파일을 쓴다. 저장된 여행은 사람이 저장할 때만 바꾼다. '지금 쓸 나라'가 필요하면 `stay(trip, 오늘)`에 묻는다(v2.9.9). 국내 여행인지는 `isHome(trip)`에 묻는다(v3.0.0). |
| `js/domain/trip-starter.js` | 새 여행의 예시 일정과 첫 준비물, 비행 시간·시차 표(v3.0.0, `SulsulTravel.TripStarter`, 고정). 하루 안의 시각은 늘 앞에서 뒤로 가고, 들어맞지 않는 단계는 다음 일정의 메모에 접는다. 국내와 해외를 거점마다 가른다 |
| `js/domain/transit-kind.js` | 이동 일정이 무엇을 타는지(v3.0.0, `SulsulTravel.TransitKind`, 고정). `of(제목, 메모)`는 적힌 글에서만 찾고 모르면 빈 글이다. 일정 카드·일정표·아이콘·노선도가 함께 쓴다 |
| `js/domain/phrasebook.js` · `js/presentation/phrasebook-ui.js` | 현지 회화(v2.9.9, `SulsulTravel.Phrasebook`·`PhrasebookUI`, 고정). 나라·도시로 말을 고르고(`choose`), 없는 말이면 영어와 함께 없다고 적는다. 기사님 카드의 한 문장도 여기 있다(`taxi`). 창은 `#modal-phrasebook`(크게 보기·듣기·복사, `phrasebook.*`) |
| `js/domain/chat-prompt.js` | AI 비서에게 보낼 글(v2.9.9, `SulsulTravel.ChatPrompt`, 고정). 무엇을 보내고 보내지 않는지 이 파일만 정한다. 바꾸면 개인정보 안내 두 곳을 함께 고친다 |
| `js/domain/place-coords.js` | 도시의 자리(v2.8.9, `SulsulTravel.PlaceCoords`, 고정). 지도·노선도·현장 도구·기본 안내가 모두 여기에 묻는다. 다른 파일에 좌표를 적지 않는다. 이름이 통째로 같을 때만 찾고 모르면 `null`이다. 나라 목록에 도시를 더하면 `tests/place-coords.test.mjs`가 빠진 자리를 알린다. |
| `js/domain/korea-map-data.js` | 대한민국 17개 시·도 및 250개 시·군·구의 이름·식별자·라벨 위치(v2.6.4, 경계선은 v2.7.0에서 나눔, `SulsulTravel.KoreaMapData`, 고정): `tools/build-korea-map-data.cjs`로 `statgarten/maps`(MIT · 통계청 SGIS 2020) `svg/simple/` 18개 파일을 정수 좌표·연속 중복 제거해 내장 |
| `js/domain/korea-map-paths.js` | 지역 식별자 → SVG 경계선(v2.7.0, `SulsulTravel.KoreaMapPaths`, 고정). 시작할 때 받지 않는다. 같은 생성기가 만든다 |
| `js/presentation/lazy-script.js` | 늦게 받는 스크립트의 공용 부품(v2.7.5, `SulsulTravel.LazyScript`): `create({templateId, ready, code})` → `ready`·`load`. 주소와 해시는 `index.html`의 `<template id="lazy-...">`에서 읽는다 |
| `js/presentation/korea-map-loader.js` | 지도 경계선을 처음 쓸 때 한 번 받는다(v2.7.0, `SulsulTravel.KoreaMapLoader`) |
| `js/presentation/version-history-ui.js` | 변경 이력 창(v2.7.5, `SulsulTravel.VersionHistoryUI`, `versionHistory.*`). 내용은 `js/content/version-history.js`에 있고 새 버전은 맨 위에 한 줄로 더한다 |
| `js/domain/travel-places.js` | 지역 객체·발자국(방문 기록)·찜·완료 여행 도출·중복 통합 통계 순수 도메인(v2.6.4~v3.0.7, `SulsulTravel.TravelPlaces`, 고정): `국가 > 시·도/도시 > 시·군·구/장소` 계층, `EXTRA_WORLD_COUNTRIES` 58개국 포함 198개국·지역 카탈로그, 12종 태그, 완료 비예시 여행 읽기 전용 도출, 수동 우선 중복 통합, 예시 데이터 100% 제외 및 기준 메타 반환 |
| `js/domain/travel-gravity.js` | 끌림 신호 정식화·여행 취향 프로필 한 줄·날짜 고정 오늘의 끌림·로컬 중력맵 행성/궤도 모델 순수 도메인(v3.0.8~v3.1.0, `SulsulTravel.TravelGravity`, 고정): 상수 `WEIGHTS` 기반 가중합과 이유 한 줄(`buildReasonLine`), 취향 한 줄(`buildTasteProfile`), 날짜 해시 결정적 추천(`recommendTodayAttraction`), 정적 반발력 완화 기반 행성/궤도 배치(`buildGravityMapModel`), 예시 데이터 100% 제외 |
| `js/domain/travel-entitlements.js` | 트래블 단독 무료/유료 권한 경계 순수 도메인(v3.1.1, `SulsulTravel.TravelEntitlements`, 고정): 서버 검증(`verified: true`) 응답만 신뢰하고 미인증·만료·로컬 입력은 항상 `free` 반환. 추후 `family_bundle` 확장 지원 |
| `js/domain/travel-lounge.js` | 확장 4단계 공개 라운지·중력맵·공개 동의 페이로드·중력 겹침 순수 도메인(v3.1.1, `SulsulTravel.TravelLounge`, 고정): 비공개·지인용·예시·커스텀 장소·좌표·사진 차단, HTML 차단, 서버 집계 모델 변환, 예시 라운지 미리보기 |
| `js/domain/travel-playground.js` | 확장 5단계 놀이터 순수 도메인(v3.1.2, `SulsulTravel.TravelPlayground`, 고정): 공개 엽서 댓글·지역 모닥불·신고/차단 필터·여행 관측소 분류 필터 및 예시 데이터 |
| `js/domain/usage-telemetry.js` | 선택형 익명 사용 통계 순수 도메인(v3.1.2, `SulsulTravel.UsageTelemetry`, 고정): 기본 꺼짐, 허용 5개 사건 개수만 기록(지역명·본문·사진·좌표·계정 정보 미수집), 4곳 문서 동기화 단일 원천(`EVENT_LIST_TEXT`) |
| `js/infrastructure/collaboration/supabase-lounge-service.js` | 확장 4~5단계 공개 라운지·놀이터 Supabase REST 어댑터(v3.1.1~v3.1.2, `SulsulTravel.LoungeService`): 기존 `st_collaboration_config_v1`/`session` 재사용, 네트워크 0 초기화, 프로필·신호·에세이·반응·댓글·모닥불·차단·신고·관측소·익명 카운터·서버 권한 조회 |
| `backend/supabase-lounge.sql` | 확장 4단계 공개 라운지·중력맵·유료 권한 경계 Supabase SQL·RLS(v3.1.1): 5개 테이블 + 9개 RPC(`SECURITY DEFINER` private + `SECURITY INVOKER` public 래퍼), 직접 쓰기 금지 |
| `backend/supabase-playground.sql` | 확장 5단계 놀이터·익명 사용 통계 Supabase SQL·RLS(v3.1.2): 7개 테이블(댓글·모닥불·차단·신고·운영자·관측소·익명 카운터) + 12개 RPC, 직접 쓰기 금지 |
| `js/presentation/gravity-map-ui.js` | 로컬 '내 중력맵' · 확장 4단계 '라운지' 통합 창(`#modal-gravity-map`, v3.1.0~v3.1.1, `SulsulTravel.GravityMapUI`): 내 중력맵/라운지 탭, 행성·궤도·범위 필터, 공개 엽서 피드·반응·궤도 위 사람들(`끌리는 곳 N곳 겹쳐요`), 공개 설정·공개용 에세이 게시, 예시 미리보기(집계 제외), `gravityMap.*` 동작 등록 |
| `js/domain/place-locator.js` | 좌표 기반 지역 역매칭·구글 지도 링크 파싱·아웃바운드 열기/길찾기 순수 도메인(v3.0.6~v3.0.7, `SulsulTravel.PlaceLocator`, 고정): 폴리곤 국가 우선 판정 + 해안선 여유폭 보정, 국내 시·군·구·해외 13개국 행정구역·193개 해외국 역매칭, `maps.app.goo.gl` 단축 링크 감지 |
| `api/resolve-map-link.mjs` | 구글 지도 단축 링크(`maps.app.goo.gl`) 해석용 Vercel 서버리스 API(v3.0.6): 최초 URL 및 모든 리다이렉트 홉마다 HTTPS·Google 호스트 화이트리스트를 재검증하고 본문을 읽지 않아 SSRF를 차단 |
| `js/infrastructure/storage/place-store.js` | 지역·방문·찜 전용 독립 IndexedDB 저장소(`sulsul-travel-places-v1`, `localStorage['st_places_v1']` 폴백, v2.6.4, `SulsulTravel.PlaceStore`, 고정): `TripRepository`와 완전 분리, 직전 백업 스냅샷·대조 검증·직렬 큐 제공 |
| `js/presentation/visit-map-ui.js` | 홈의 두 칸 카드·취향 한 줄/오늘의 끌림(`#hub-visit-map-banner`), 방문 지도 창(`#modal-visit-map`), 통계의 방문 지역·끌림 신호(`#stat-lt-places-section`)(v2.6.4~v3.0.8, `SulsulTravel.VisitMapUI`, 고정): `visitMap.*` 동작, 해외 도시 직접 추가, `pick(done)` 지역 선택 모드 |
| `js/presentation/visit-map-stage.js` | 방문 지도의 그림(v3.0.1~v3.0.7, `SulsulTravel.VisitMapStage`, 고정). 3D 정사영 지구본(LOD·단일 충돌 배열 4방향 라벨 배치·정령 회피)과 2D 지도(전 배율 자유 팬·본토 우선 프레이밍·도서 퀵 점프)를 그린다 |
| `js/presentation/visit-leaflet-map.js` | 방문 지도 2층 내장 Leaflet 상세 실지도 전환(v3.0.6, `SulsulTravel.VisitLeafletMap`): 색칠 지도와 상세 실지도를 오가며 오프라인일 때는 안전 안내를 표시한다 |
| `js/presentation/quick-visit-ui.js` | 발자국 남기기 창(`#modal-quick-visit`, v3.0.1 분리, v3.0.6 2트랙 확장, `SulsulTravel.QuickVisitUI`, 고정). 1회성 GPS 지금 여기·과거 다녀온 곳(`연·월만`·구글 지도 링크·지도 선택)·저장 후 에세이 직행을 지원하며 지도로 고르러 가도 쓰던 글을 지킨다 |
| `js/domain/world-map.js` · `js/presentation/world-map-loader.js` | 해외 방문 지도와 해외 엽서의 밑그림(v3.0.6 Natural Earth 50m Public Domain 재생성, 약 228KB, `SulsulTravel.WorldMap`, 193개 해외국). 처음 쓸 때 받으며 그린란드(`GL`) 2D 박스 래핑을 보정하고(`v3.0.7`), 앱이 아는 도시가 제 나라에 놓이는지 `world-map.test.mjs`가 잰다 |
| `js/domain/world-subregions-data.js` · `js/domain/world-subregions-paths.js` · `js/presentation/world-subregions-loader.js` | 해외 주요 13개국 283개 행정구역 메타데이터(약 48KB)·지연 로드 SVG 경계선(약 91KB)·로더(v3.0.5, Natural Earth 10m Admin-1). 일본 47도도부현·미국 51주·프랑스·이탈리아·스페인·영국 등 |
| `js/domain/travel-essays.js` | 독립 여행 에세이·공개 범위(기본 비공개/링크/공개)·문단 사이 사진 배치(`photoPlacements`, `photoCaptions`, `splitParagraphs`, `composeFlow`, v3.0.8, `schemaVersion: 1` 하위 호환)·방문 한 줄/비공개 일기 변환·엽서 지도/텍스트 데이터 추출·AI 프롬프트/로컬 정리 제안 순수 도메인(v2.6.6~v3.0.9, `SulsulTravel.TravelEssays`, 고정): `isSample` 예시 데이터 100% 제외 및 원문 보존 계약 |
| `js/infrastructure/storage/essay-store.js` | 독립 에세이 전용 IndexedDB 저장소(`sulsul-travel-essays-v1`, `localStorage['st_essays_v1']` 폴백, v2.6.6, `SulsulTravel.EssayStore`, 고정): `TripRepository`와 분리, 직전 백업 스냅샷·대조 검증·직렬 큐 제공 |
| `js/presentation/essay-ui.js` · `js/presentation/essay-editor-ui.js` | 에세이 목록과 읽기 창(`#modal-essays`, `EssayUI`), 쓰기 창(`#modal-essay-editor`, v3.0.1 분리, v3.0.8 사진 자리·캡션 편집 및 본문 무재렌더 갱신, v3.0.9 AI 초안 적용 시 자리 옵션 갱신, `EssayEditorUI`): 방문 한 줄 키우기, AI 초안과 다듬기. `essay.*` 동작 |
| `js/presentation/postcard-ui.js` · `js/presentation/postcard-art.js` | 여행 엽서 창(`#modal-essay-postcard`, v3.0.1에 나눔, `PostcardUI`)과 `1080×1350` 그림(`PostcardArt`). 모양은 `STYLES`, 종이색은 `PAPERS` 한 곳에 둔다. 저장해서 보내는 그림이라 앱 테마를 따르지 않는다 |
| `js/domain/itinerary-lines.js` | 붙여넣은 글을 날짜별 일정으로 나누기(v2.8.6, `SulsulTravel.ItineraryLines`, 고정): `parse`는 날짜 줄·시각·메모를 읽고 짐작한 시각은 `guessed`, 여행에 없는 날은 `dayIndex: null`로 돌려준다. `toCommand`는 한 번에 넣는 `batch` 명령을 만든다. |
| `js/domain/schedule-overlap.js` | 하루 안에서 시간이 겹치는 일정 찾기(v2.8.6, `SulsulTravel.ScheduleOverlap`, 고정). 다녀온 일정과 취소한 일정은 보지 않는다. 알리기만 하고 저장을 막지 않는다. |
| `js/domain/trip-zone.js` | 여행지의 시간대(v2.8.8, `SulsulTravel.TripZone`, 고정). 오늘 탭·일정 글·달력·여행 만들기가 모두 여기에 묻는다. 다른 파일에 시차 표를 두지 않는다. 나라나 도시를 더하면 `tests/trip-calendar.test.mjs`가 빠진 시간대를 알린다. |
| `js/domain/day-conditions.js` | 하루의 고도·날씨·옷차림 안내(v2.9.6, `SulsulTravel.DayConditions`, 고정). 줄마다 나라와, 철을 타면 달을 적는다. 모르면 아무것도 보이지 않는다. |
| `js/domain/share-base.js` | 받은 사본의 기준(v2.8.8, `SulsulTravel.ShareBase`, 고정). 보낸 사람마다 기준을 따로 두고, 돌려보내는 사본에 고친 칸과 고치기 전 값의 표시를 적는다. 견주기는 `trip-update.js`가 한다. |
| `js/domain/trip-calendar.js` | 달력 파일(.ics) 만들기(v2.8.6, `SulsulTravel.TripCalendar`, 고정). 시간대는 `trip-zone.js`에 묻는다. |
| `js/domain/trip-update.js` | 받은 계획의 새 판 견주기(v2.8.7, `SulsulTravel.TripUpdate`, 고정): `find`는 같은 여행을 찾고, `compare`는 기준(`shareSource.base`)·내 여행·새 판을 견줘 보낸 쪽이 바꾼 곳만 돌려주며, `apply`는 고른 것만 반영한 새 여행을 만든다. 받은 여행을 고치지 않는다. 규칙은 `docs/companion-plan-design-v2.8.7-2026-12-25.md`. |
| `js/domain/expense-split.js` | 함께 쓴 돈 셈하기(v2.8.7, `SulsulTravel.ExpenseSplit`, 고정): 정산(`settle`), 정산 글(`toText`), 사람 목록과 합치기. `paidByOther`인 지출은 `currency-wallets.js`가 내 지갑에서 빼지 않는다. |
| `js/presentation/itinerary-paste-ui.js` | 여러 줄 붙여넣기 창(`#modal-itinerary-paste`)(v2.8.6, `SulsulTravel.ItineraryPasteUI`, 고정): `itineraryPaste.*` 동작. 확인한 뒤 한 번에 넣고 되돌리기를 건넨다. |
| `js/presentation/trip-calendar-ui.js` | 달력에 넣기 창(`#modal-trip-calendar`)(v2.8.6, `SulsulTravel.TripCalendarUI`, 고정): `tripCalendar.*` 동작. 어느 시각으로 넣는지 보여 준 뒤 파일을 받거나 보낸다. |
| `js/presentation/received-link-ui.js` | 받은 링크 창(`#modal-received-link`)(v2.8.8, `SulsulTravel.ReceivedLink`, 고정): `receivedLink.*` 동작. 링크를 붙여 넣어 열고, 메신저 안에서 열린 링크는 저장하기 전에 알린다. |
| `js/presentation/destination-search.js` | 여행지 고르기(v2.8.8, `SulsulTravel.DestinationSearch`, 고정): 새 여행과 일정 초안 창이 `create(host)`로 함께 쓴다. 찾는 칸·권역·찾은 곳·고른 나라의 도시판을 모두 여기서 그린다(v3.0.1). `destinations.*` 동작이며 어느 창인지는 `data-picker`로 가린다. |
| `js/presentation/share-update-ui.js` | 바뀐 계획 확인 창(`#modal-share-update`)(v2.8.7, `SulsulTravel.ShareUpdate`, 고정): `shareUpdate.*` 동작. `trip-transfer-ui.js`가 같은 여행을 찾았을 때 연다. 저장 직전에 여행의 판을 다시 확인하고, 되돌리기는 그 사이 고치지 않았을 때만 한다. |
| `js/presentation/expense-split-ui.js` | 정산 창(`#modal-expense-split`)과 지출 입력창의 나누기 칸(`#exp-split`)(v2.8.7, `SulsulTravel.ExpenseSplitUI`, 고정): `split.*` 동작. 나누기 칸은 `expense-editor.js`가 `editor`의 함수로 열고 저장하고 되살린다. |
| `js/domain/essay-source.js` | 여행 기록에서 에세이 엮기(v2.8.5, `SulsulTravel.EssaySource`, 고정): `TravelRecords`의 순간·일정 기록·하루 회고를 날마다 시각 순서로 모으고 고른 글과 사진을 한 편으로 엮는 순수 도메인 |
| `js/presentation/trip-essays.js` | 담을 기록 고르는 창(`#modal-essay-source`)과 기록 탭의 '이 여행의 에세이'(`#journal-trip-essays`)(v2.8.5, `SulsulTravel.TripEssays`, 고정): `tripEssays.*` 동작 등록. 원래 기록은 고치지 않고 사진은 사본을 만든다 |
| `js/domain/travel-level.js` | 여행 레벨·XP·칭호·업적 순수 도메인(v2.5.5, `SulsulTravel.TravelLevel`, 고정): 1~1000+ XP 곡선, 7단계 여행가 칭호, 6대 활동 XP(가상 예제 제외), 8종 여행 업적 배지 |
| `js/domain/voucher-parser.js` | 항공권·숙소·교통·투어 예약 바우처 오프라인 파서·일차 매핑 순수 도메인(v2.5.9, `SulsulTravel.VoucherParser`, 고정): ISO/한글/영문 날짜·시각·편명·IATA·PNR 추출, HTML 정제, 고정 일정 생성 |
| `js/presentation/travel-level-ui.js` | 홈 정령 무대의 상태 독(`#hub-level-banner`: 레벨·XP·방문·찜·에세이)과 레벨 창(`#modal-travel-level`, v2.5.5, `SulsulTravel.TravelLevelUI`, 고정): `travelLevel.open`·`travelLevel.close` 동작 등록 |
| `js/presentation/voucher-import-ui.js` | 예약 바우처 자동 파싱·검토·고정 일정 등록 모달(`#modal-voucher-import`, v2.5.9, `SulsulTravel.VoucherImportUI`, 고정): 오프라인 텍스트/파일·선택형 Gemini PDF/이미지 분석, `voucher.*` 7개 동작 등록 |
| `js/domain/travel-story.js` | 날짜별 일정/실제 기록/원문·승인문과 출처 모델, 공통 비용 집계 |
| `js/domain/live-itinerary.js` | 안정 ID 수동 명령·기준안·최근 이력·Undo·공통 시간 해석 |
| `js/domain/spot-realignment.js` | 보호 일정·소요시간을 고려한 재정렬 미리보기 계산 |
| `js/presentation/spot-realignment-ui.js` | 일정 시간 조정 미리보기(`SulsulTravel.SpotRealignmentUI`): 30분·1시간으로 시간 맞추기의 변경 미리보기와 충돌 확인. 저장은 `commitLiveSchedule`로 한 번에 하나만 하고 되돌리기를 건넨다(v3.0.2). 창 버튼은 v2.4.4부터 `spotRealign.*` 동작이라 `ui-actions.js` 뒤에 불러온다 |
| `js/presentation/live-itinerary-bridge.js` | 기존 폼과 저장 경계 연결·영향 범위 적용 |
| `js/presentation/live-itinerary-ui.js` | 현장 일정 편집(v2.4.3, `SulsulTravel.LiveItineraryUI`): 삽입·순서·날짜 이동·보류·복구·변경 이력. 저장은 한 번에 하나만 한다. 바꾼 뒤의 되돌리기 막대는 `offerUndo(글)` 한 곳이다(v3.0.2). 버튼은 `liveEdit.*` 동작이라 `ui-actions.js` 뒤에 불러온다 |
| `js/domain/schedule-change.js` | 취소·보호 일정 판정, 시간 범위와 자정 지연 미리보기 |
| `js/presentation/schedule-change-ui.js` | 현장 일정 변경 창(v2.4.0, `SulsulTravel.ScheduleChangeUI`): 수동 변경·취소·복구·대체·지연 검토와 긴 글 전문 보기. 버튼은 `scheduleChange.*` 동작이라 `ui-actions.js` 뒤에 불러온다. 저장하는 동안 취소·지연 적용 버튼을 막고, 지연 칸 Enter는 변경안 보기다. 전역 이름은 `openScheduleChange`·`openReadableText`·`refreshScheduleViews`만 남긴다 |
| `js/domain/replan.mjs` | 보호 일정과 날짜/범위 RePlan 규칙 |
| `js/application/orchestration.mjs` | AI 작업 큐, 취소·재시도·승인 흐름 |
| `js/application/ai-engine.js` | AI 다중 모델 호출·초안 생성·검증·적용 엔진(v2.3.7, `SulsulTravel.AiEngine`): 3단 Gemini 폴백(빈 `parts` 안전 폴백), `SulsulTravel.version` 기반 오케스트레이터 동적 로드(실패 시 재시도 허용), JSON 파싱·정규화·로컬 스마트 일정·일정/일기 적용 |
| `js/domain/ai-draft-validation.js` | 생성·승인의 동일 초안 계약과 보호 일정·범위 검증 |
| `js/infrastructure/storage/legacy-trip-repository.js` | `st_trips_v2` 문서 저장과 revision 경계 |
| `js/infrastructure/storage/settings-repository.js` | 손상 환율 설정 격리와 원문 보관 |
| `js/infrastructure/storage/journal-overflow-repository.js` | 용량 초과 하루 일기 임시 보관 |
| `js/infrastructure/storage/photo-compression.js` | 일반 사진·문서·썸네일의 용도별 압축과 자원 정리 |
| `js/domain/photo-optimization.js` | 기존 사진 출처·식별자 검사와 복사본 교체 |
| `js/infrastructure/storage/photo-cleanup.js` | 교체 후보 ID만 정리·모든 여행 참조 보호 |
| `js/presentation/photo-optimization-ui.js` | 사진 용량 최적화 창(v2.4.1, `SulsulTravel.PhotoOptimizationUI`): 절감량·확대 미리보기·선택 적용·보관본 정리 재시도. 버튼은 `photoOptimization.*` 동작이라 `ui-actions.js` 뒤에 불러온다 |
| `js/infrastructure/storage/media-repository.js` | 비율 유지 보관본, 썸네일, IndexedDB Blob과 JSON fallback |
| `js/infrastructure/storage/expense-photo-repository.js` | 지출 사진 durable 보관·JSON projection·부팅 원본 복원 |
| `js/infrastructure/storage/idb-trip-repository.js` | 여행 자료의 IndexedDB 저장소(`sulsul-travel-trips-v1`, 여행 하나 = 레코드 하나). 처음 열 때 기기 문서를 원문 보관 → 복사 → 대조 순서로 옮기고, 다른 창 충돌은 meta 버전으로 가른다 |
| `js/infrastructure/storage/trip-store.js` | 여행 저장의 비동기 명령 경계. 저장을 한 줄로 차례대로 실행하고 성공한 작업 안에서 `State.trips`를 바꾼다. 백엔드(localStorage·IndexedDB)를 바꿔도 부르는 쪽은 같다 |
| `js/infrastructure/storage/record-media-store.js` | 기록 사진을 IDB 보관본과 대조한 뒤 문서에서 빼기(project)·채우기(hydrate)·부팅 준비(prime)·옛 사진 보관(adopt), 첫 이전 전 원래 문서 보관 |
| `js/presentation/storage-health-ui.js` | 설정 → 데이터의 저장 공간·사진 보관소·영구 보관·마지막 백업 표시와 하루 한 번 백업 알림 |
| `js/presentation/mobile-navigation.js` | 사진·편집창·상세 복귀와 종료 확인의 단일 history 경계(`SulsulTravel.MobileNavigation`, 고정). 종료 확인 창 버튼은 v2.4.6부터 `appExit.*` 동작이라 `ui-actions.js` 뒤에 불러온다. 종료하지 못하고 남으면(안내를 어떤 방법으로 닫든, 앱이 다시 보이든) 가드와 미저장 기록 경고를 다시 켠다. 문서·창 이벤트는 문서가 있을 때만 단다(경계 검사가 문서 없이 불러온다) |
| `js/presentation/workspace-header.js` | 워크스페이스 머리글과 여행 도구 메뉴(v2.4.7, `SulsulTravel.WorkspaceHeader`, 고정): 여행 제목 전체 보기(`workspace.readTitle`)와 메뉴 닫기. 머리글의 내 여행 버튼·주요 탭·'준비'·'동행·백업'은 셸 동작(`shell.switchView`·`shell.switchTab`)이다. 메뉴는 이 파일 한곳에서 닫는다(도구를 고르면, 바깥을 누르면, 열린 창이 없을 때 Esc). 도구 처리기에서 따로 닫지 않는다. 문서 이벤트는 문서가 있을 때만 단다 |
| `js/domain/trip-transfer.js` | 버전 있는 여행 사본 검증·내보내기 계약 |
| `js/domain/travel-backup.js` | 전체 백업·구 파일 정규화·보조 일기 수집 계약 |
| `js/presentation/travel-backup-ui.js` | 여행 백업·불러오기 창(v2.4.2, `SulsulTravel.TravelBackupUI`): 파일 준비·저장·공유·복원 미리보기·승인·손상 원문 보존. 버튼은 `travelBackup.*` 동작이라 `ui-actions.js` 뒤에 불러온다 |
| `js/presentation/activity-journal.js` | 일정별 기록 편집, 사진, AI 윤문 승인 |
| `js/presentation/moment-journal.js` | 복수 순간 기록과 날짜별 피드, 저장/충돌/이탈 보호 |
| `js/presentation/travel-story-ui.js` | 공통 이야기 선택·Markdown/텍스트 내보내기 |
| `js/infrastructure/collaboration/` | 공개 키 REST 연결, 계획 전송·초대·권한·대기 변경 |
| `js/presentation/collaboration-*.js` | 공동 계획 연결·비교·승인·보기 전용 저장 경계 |
| `js/presentation/collaboration-review.js` | 공동 계획 비교·승인 창(v2.4.5, `SulsulTravel.CollaborationReview`): 비교, 사본 가져오기·적용, 보기 전용 저장 경계. 적용은 한 번에 하나만 하고, 저장 중에 창을 닫으면 결과는 저장이 끝난 뒤 알린다. 버튼은 `collabReview.*` 동작이라 `ui-actions.js` 뒤에 불러온다. 전역 이름은 `guardSharedTravelWrite`·`mountTravelCollaboration`·`requireSharedPlanEdit`·`cancelRemoteTravelReview`만 남긴다 |
| `backend/supabase-travel.sql` | RLS 읽기와 권한 검증 RPC, 초대·변경 이력 |
| `js/presentation/expense-editor.js` | 지출·수입 입력창 전체(v2.1.3, `SulsulTravel.ExpenseEditor`): 간편·상세, 카드·현금, 지출·수입, 카테고리, 통화 칩, 출금 지갑 카드, 사진, 편집·저장·초안 파일. 폼 상태는 `SulsulTravel.ExpenseEditor.state`. 얼리지 않으며 안에서도 `api.compressPhoto`를 불러 검사가 사진 준비를 바꿔 끼울 수 있다 |
| `js/presentation/receipt-scan.js` | 영수증 사진 판독(v2.3.5, `SulsulTravel.ReceiptScan`): 입력 열기(`trigger`), 사진을 입력창에 붙이고 판독 초안 작업 시작(`handleFile`), 초안 생성(`readDraft`, `callGeminiApiWithFallback`에 `options.image`), 승인한 판독값을 입력창에 채우기(`applyDraft`, 세션·내용·수정 번호가 바뀌었으면 `conflict`). 동작은 `expenses-tab.js`의 `expenses.receipt*`가 잇는다 |
| `js/presentation/ai-draft-ui.js` | AI 초안 검토 창과 작업 시작(v2.3.6, `SulsulTravel.AiDraft`): 검토 창 그리기(`renderReview`), 작업 시작(`start`), 승인·버리기·취소, 닫힐 때 검토 중 초안 버리기(`dropClosedReview`, `ModalRules`로 등록), 일정 초안(`generateItinerary`)·여행기 다듬기(`generateJournal`). 셸에는 `startAiDraftJob`·`approveActiveAiDraft` 같은 한 줄 입구가 남는다. 생성·검증·적용 엔진은 v2.3.7부터 `js/application/ai-engine.js`에 있다 |
| `js/presentation/modal-focus.js` | 창의 키보드 초점과 화면 읽기 이름(v2.8.0, `SulsulTravel.ModalFocus`). `openModal`·`closeModal`과 큰 계획 상세가 `opened`·`closed`를 부른다. 새 창은 제목(h2~h4)만 있으면 이름이 붙는다(실록 185호). |
| `js/domain/record-search.js` | 지출과 장소 찾기 규칙(v2.7.9, `SulsulTravel.RecordSearch`, 순수 함수): `expenseIndexes`는 맞는 지출의 원래 순번, `findSpots`는 여행들의 일정 속 장소를 돌려준다(실록 184호). |
| `js/presentation/undo-delete.js` | 삭제 되돌리기(v2.7.8, `SulsulTravel.UndoDelete`): 지운 직후 10초 동안 되돌리기 막대를 보인다. `offer`·`offerTrip`·`sweep`. 여행의 사진 보관본 정리는 되돌리기 시간이 끝난 뒤에 한다(실록 183호). |
| `js/presentation/trip-actions.js` | 삭제 확인 창과 여행 삭제·복제, 일정·지출 삭제 요청(v2.3.8, `SulsulTravel.TripActions`): `confirmDelete`(동작이 `false`면 창을 남기고, 누르는 동안 한 번만 실행), `deleteTrip`·`duplicateTrip`(사본은 원본의 일정·지출 ID를 그대로 쓴다. 바꾸면 사본의 일정 변경 기록이 제 일정을 찾지 못한다)·`deleteSpot`·`deleteExpense`. 확인 버튼은 `#confirm-delete-btn`의 `onclick` 속성에 붙는다(검사가 직접 부른다). 셸에는 `showConfirmDelete`·`requestDeleteTrip` 같은 한 줄 입구가 남는다. 여행지 안내의 추천 코스 넣기(`applyCourse`, 확인·되돌리기, v3.0.0)도 여기 있다 |
| `js/presentation/trip-transfer-ui.js` | 여행 사본 공유 창(v2.3.9·v2.5.6, `SulsulTravel.TripShare`): 창 열기, 사본 링크 복사(클립보드가 거절하면 직접 복사할 창), 파일 보내기·가져오기(기록·지출 사진은 송신 `mediaIds` 정리 후 IDB 사진 보관소 경유·중복 가져오기 가드), 앱을 열 때 받은 링크 가져오기(`importHash`, 링크가 없으면 조용히 끝남)와 '받은 링크 다시 가져오기'(`reimportLink`, 링크가 없으면 이유를 알림), 이미 가져온 링크는 주소를 지우고 그 여행을 연다, '이 기기에 저장', `?room=` 안내. 동작은 `share.*`이고 `ui-actions.js` 뒤에 불러온다. `downloadTravelFile`·`acceptTravelSnapshot` 같은 예전 전역 이름도 내보낸다 |
| `js/destinations/` | 국가/도시 목적지 지식 팩과 레지스트리 |
| `js/destinations/emergency-contacts.js` | 출처·확인일이 있는 국가별 긴급 번호와 오늘 도시 기준 국가 판별. 우리나라 공관 번호(`MISSIONS`, 외교부 누리집에서 확인한 것만)도 여기 한 곳에 둔다. 확인하지 못한 국가는 추정하지 않음 |
| `js/presentation/modal-rules.js` | 창별 규칙 등록부(v2.7.2, `SulsulTravel.ModalRules`, 고정): 창을 가진 화면 파일이 `define(창, {busy, dirty, closeWith, closeViewer, onOpened, onClosed …})`로 등록하고 `modal-control.js`와 뒤로가기(`mobile-navigation.js`)가 읽는다. 저장이나 입력이 있는 새 창은 여기에 등록한다 |
| `js/presentation/ui-actions.js` | 화면 동작 위임(v2.0.9). `data-on-click`·`data-on-change`·`data-on-input`의 동작 이름을 문서 한 곳에서 받아 `UiActions.define`으로 등록된 처리기로 넘긴다. 등록되지 않은 이름은 오류. `role="button"`을 단 버튼 아닌 요소(여행 제목 h2)는 Enter·Space도 클릭으로 바꾼다(v2.4.7) |
| `js/presentation/expenses-tab.js` | 가계부 탭 본문(v2.1.1): 지갑 보드, 인라인 빠른 환율 계산기(`QuickCurrencyUI` 위임, v3.0.8), 지출·환전 목록과 보기 전환, 환전 기록 안전 삭제. 공용 환율 계산(`CURRENCY_INFO`·`getCurrencyRate`·`calculateTripWallets`)은 `js/domain/currency-wallets.js`(`CurrencyWallets`)에 있다 |
| `js/presentation/quick-currency-ui.js` | 공용 빠른 환율 계산기 UI(v3.0.8, `SulsulTravel.QuickCurrencyUI`): 지출 탭 인라인 계산기(`#quick-currency-converter`)와 여행 도구 모달 계산기(`#modal-quick-currency`)의 환율 변환·통화 칩·MEP 동기화·빠른 금액 단추 로직을 단일 통합 |
| `js/presentation/exchange-ui.js` | 환전 창과 환율 관리(v2.1.1): 금액·환율 계산과 저장, 실시간 환율 갱신(open.er-api.com), 맞춤 환율(`st_custom_rates`), 아르헨티나 MEP 스위치 |
| `js/presentation/plan-blocks.js` | 계획 탭 큰 계획·구간 상세·서브탭(v2.1.8, `SulsulTravel.PlanBlocks`): 거점 추론(`inferPlace`), 블록 구조화(`buildBlocks`), 구간 상세 열기/닫기, 큰 계획 편집 모달(1일 구간 종료일 동기화·확정 상태 칩 `aria-pressed`·저장 후 워크스페이스 갱신), 보기 방식·4대 서브탭 전환(`planBlocks.*`). v2.3.3부터 큰 계획 화면(`render`)·거점 상세 본문(`renderDetail`)·날짜 고르기(`selectDetailDay`)·거점 바로가기(`jumpToBlock`, `planBlocks.jump`)도 여기에 있다. 기간 표기는 `periodText` 하나로 만든다 |
| `js/presentation/plan-timeline.js` | 계획 탭 일정표(v2.1.5, `SulsulTravel.PlanTimeline`): 일자 아코디언, 장소·이동 카드, 완료·고정·편집·삭제·튜닝·스팟 추가 버튼(셸 함수를 부름). `dayConditions(day)`는 아는 장소일 때만 고도·날씨·복장을 돌려주고 모르면 null이다(오늘 화면도 이것을 쓴다) |
| `js/presentation/plan-map.js` | 계획 탭 인터랙티브 지도(v2.1.6, `SulsulTravel.PlanMap`): Leaflet 단일 여행 지도·거점 칩·도시 카드·구글 지도 쿼리·전체 보기와 워크스페이스 전체 여행 궤적 보기, 도시 위치 정하기(`trip.placePins`, v2.8.9)(`planMap.*`). 모든 여행 자료 값을 escape하고, 단일 갱신 시 `extraPolylines`와 토글 상태를 함께 초기화한다 |
| `js/presentation/route-map.js` | 노선도 모달·공용 여행 좌표 해석(v2.1.7, `SulsulTravel.RouteMap`): 단일·전체 노선도, 지도에서 보기(Leaflet), 나라 사이 이동은 일정에 적힌 탈것만 말한다(v3.0.0), 통계 국가 포커스·복귀, `getTripGeoData`(좌표는 `PlaceCoords`)(`routeMap.*`). 노선도 전역 3종을 모듈 변수로 옮겼고 모든 여행 자료 값을 escape한다 |
| `js/presentation/lifetime-analytics.js` | 평생 여행 통계 대시보드(v2.1.9, `SulsulTravel.LifetimeAnalytics`): `#modal-analytics` 열기·탭 전환, 6대 지표 요약·상태 분포·국가/컨셉 아카이브·종합 비교표·6대 드릴다운(`lifetimeAnalytics.*`). 여행 `budget`/`currency`를 원화 환산하고 `TripAdapter.resolveTripStage`로 상태 배지를 통일하며 모든 값을 escape한다 |
| `js/presentation/hub-view.js` | 내 여행 허브 화면(v2.2.0, `SulsulTravel.HubView`): 5대 상태 탭, 검색·정렬·국가/도시/컨셉 필터·활성 칩, 목록/격자 전환, 대표 커버 사진 안전 검증·등록/삭제, D-Day 배지, 여행 카드(`.trip-st-card`)와 목록(`hub.*`). 통화 환산 원화 예산과 실제 일수를 사용하며 모든 값을 escape한다 |
| `js/presentation/settings-ui.js` | 설정·테마·PWA 설치·안내 모달(v2.2.1, `SulsulTravel.SettingsUI`): 3-Way 테마, 설정 모달·탭·Gemini API 키 관리(검증 통과 시에만 후보 키 저장), PWA 설치·시작 가이드 배너·설치 안내 모달, 후원·사용 가이드·백업 안내·개인정보 모달(`settings.*`) |
| `js/presentation/schedule-tuning-ui.js` | 스팟 편집·실시간 일정 튜닝·RePlan 검토(v2.2.2, `SulsulTravel.ScheduleTuning`): `#modal-spot`·`#modal-schedule-tuning`·`#modal-replan-review`, 완료/고정 토글, 구간 RePlan 프롬프트·오프라인 검토·중복 적용 방지(`scheduleTuning.*`) |
| `js/presentation/create-trip-ui.js` | 새 여행 만들기 모달·전 세계 국가/도시 스마트 선택기·거점 일자 배분·오프라인 자동 일정 생성(v2.2.4, `SulsulTravel.CreateTrip`): `#modal-create-trip`, 권역 필터·검색·직접 추가(XSS 차단), `allocateTripHubs`·`submitCreateTrip`, 예시 일정과 준비물·시차 표는 `trip-starter.js`에 묻는다(v3.0.0)(KST 날짜 정확성·0원 예산 보존·날짜 역전 거절·연타 방지, `createTrip.*`) |
| `js/presentation/draft-studio-ui.js` | 여행 설정·일정 초안 편집 스튜디오(v2.2.5, `SulsulTravel.DraftStudio`): `#modal-ai-trip`, 국가/도시 편집기, 거점별 일수 스테퍼·균등 배분, 컨셉 칩, 설정 저장·스마트 로컬/Gemini 초안 생성(모든 진입 경로 초기화·XSS/토스트 방어·날짜 역전 거절·연타 방지, `draftStudio.*`) |
| `js/presentation/field-tools-ui.js` | 현장 도구 모음(v2.2.6): 빠른 환율 계산기(`#modal-quick-currency`, `QuickCurrencyUI` 위임 전환 v3.0.8, `fieldTools.*`). 회화는 `phrasebook-ui.js`로 옮기고 GPS 레이더는 걷었다(v2.9.9) |
| `js/presentation/report-ui.js` | 인생 여행 완주 보고서·포토북 출력(v2.2.7, `SulsulTravel.ReportUI`): `#modal-pdf-report`, 원화 환산 예산/잔액, 항목별 지출 분포, `TravelStory` 렌더링, 인쇄 및 안전한 HTML 파일 다운로드(`report.*`) |
| `js/presentation/gist-sync-ui.js` | GitHub Gist 개인 스냅샷 백업·복원(v2.2.7, `SulsulTravel.GistSync`): 설정 저장·URL ID 정규화·중복 백업/불러오기 잠금·`TravelBackupUI` 미리보기 연동(`gistSync.*`) |
| `js/presentation/ai-chat-ui.js` | AI 여행 비서 챗봇(v2.2.7, `SulsulTravel.AiChat`): `#modal-ai-chat`, 중복 전송 잠금·`insertAdjacentHTML` DOM 보존·Enter 키 위임·오류 상태별 안내·실패하면 질문 되돌리기·첫 질문 단추(`aiChat.*`). 보낼 글은 `chat-prompt.js` |
| `js/presentation/companion-modals-ui.js` | 동행 현장 모달 3종(v2.2.8, `SulsulTravel.CompanionModals`): 현지어 기사님 카드(`#modal-taxi-card`, XSS·빈 일차 잔류 방지), 긴급 SOS(`#modal-sos-emergency`, 연타 복사 복원·언어/카테고리 폴백), 스토리 매거진(`#modal-story-magazine`, `safePhoto` 이미지 검증, `companionModals.*`) |
| `js/presentation/plan-guides.js` | 계획 탭 예약 가이드·도시 가이드(v2.1.4, `SulsulTravel.PlanGuides`): 남미 팩 예약 체크리스트(팩 `bookings.items`, 완료는 `bookingStatuses`), 그 밖의 여행은 준비물 점검(`checklist.*` 동작), 남미·운남 거점 도시, 스팟 모아보기. 그리는 동안 여행 자료를 바꾸지 않고 모든 값을 escape한다 |
| `js/presentation/budget-ui.js` | 초기 자산·예산 창과 전세계 통화 선택 창(v2.1.2). 창의 입력과 통화 목록은 파일 안의 초안에만 두고 저장 버튼의 `commitTrip` 한 번으로 쓴다. 통화 추가는 바로 저장하고 열린 초기 자산 창·지출 입력창을 갱신한다 |
| `js/presentation/expense-analytics.js` | 사용내역 통계(v2.1.2): 카드·현금, 카테고리, 수지와 SVG 도넛 차트. 지출 카테고리 목록(`SulsulTravel.ExpenseAnalytics.CATEGORIES`)의 유일한 정의 |
| `js/presentation/shell-actions.js` | 여러 화면이 함께 쓰는 셸 동작(v2.1.1, v2.2.1, v2.4.8): `shell.closeModal`(`data-modal`), `shell.switchView`(`data-view`), `shell.switchTab`(`data-tab`, v2.3.0; 주요 탭은 v2.4.7부터), `demo.*`(가상 예제·기본 앱·이전 초안 관리, v2.4.8) |
| `js/presentation/journal-tab.js` | 기록 탭(v2.1.0): 날짜 고르기, 하루 회고 글·사진 저장, 사진 크게 보기·안전 삭제, 저장 대기 사진 재시도, 글·사진 초안 파일. 순간 기록 목록은 `moment-journal.js`(v2.3.4 `momentJournal.*` 위임·저장 잠금), 일정 기록은 `activity-journal.js`(v2.3.4 `activityJournal.*` 위임·저장 잠금)가 맡는다 |
| `js/presentation/checklist-tab.js` | 준비물 화면(v2.0.9, 4단계 첫 분리): 분류·D-Day 보기, 체크·전체 완료, 추가·상세·안전 삭제, 예약 가이드의 준비물 체크 |
| `js/presentation/companion-ui.js` | 동행 화면 공용 동작만 남았다: 모바일 키보드가 열릴 때 시트 높이(`--visual-height`), 헤더 높이(`--app-header-height`), 일정 카드 더보기의 바깥 클릭 닫기. 그리기는 모두 옮겼다: 큰 계획·거점 상세는 `plan-blocks.js`(v2.3.3), 일정 카드는 `spot-cards.js`(v2.3.2), 오늘 화면은 `today-view.js`(v2.3.0), 예산 소진 속도는 `budget-pacing.js`(v2.3.1), 퀵 캡슐은 `quick-capsule-ui.js`(v2.2.9), 기사님 카드·긴급 SOS·스토리 매거진은 `companion-modals-ui.js`(v2.2.8) |
| `js/presentation/spot-cards.js` | 일정 카드·하루 일정 줄·날짜 고르기 줄(v2.3.2, `SulsulTravel.SpotCards`): `spotHtml`·`timelineHtml`·`dayPickerHtml`·`date`·`kind`·`bridgeHtml`·`mapQuery`·`openDirections`. 거점 상세와 오늘 화면이 함께 쓴다. 버튼은 `spotCard.*` 동작이다. 순서는 더보기의 위로·아래로(`spotCard.move`)로만 바꾸고 저장은 `live-itinerary-ui.js`에 맡긴다(v3.0.2). `ui-actions.js` 뒤에 불러온다 |
| `js/presentation/budget-pacing.js` | 일일 예산 소진 속도(v2.3.1, `SulsulTravel.BudgetPacing`): `calculate(trip, now)`·`expenseKrw(expense)`·가계부 HUD `renderHud(trip)`·오늘 화면 미니 배지 `miniHtml(trip)`. 예산은 `trip.budget`(기준 통화)을 `LifetimeAnalytics.tripBudgetKrw`로 원화로 바꾸고, 지출은 저장된 `krw`(없으면 `curr` 환율)로 세며 수입은 뺀다. 며칠째인지는 여행지 현지 날짜로 센다 |
| `js/presentation/today-view.js` | 오늘 화면과 현장 HUD(v2.3.0, `SulsulTravel.TodayView`): 다음 일정·남은 시간 배지, 빠른 액션, 현지 시각·시차(분 단위)·그날 지출·완주율, 상황별 일정 조정, 하루의 흐름. 분이 바뀌면 `tick()`이 시각·시차·배지만 바꾸고(화면 전체를 다시 그리지 않음), 여행지 날짜가 바뀌면 다시 그린다. 일정 카드는 `companion-ui.js`의 `companionTimeline`·`companionSpot`을 부른다 |
| `js/presentation/quick-capsule-ui.js` | 현장 퀵 캡슐(v2.2.9·v2.6.0, `SulsulTravel.QuickCapsule`): 순간 기록의 빠른 입력(날짜·무드·관련 일정·동행자 화자 `speaker`·연속 다문장 음성·사진 1장), 보관·삭제, AI/오프라인 로컬 일기 초안과 승인 반영. 창 상태는 `State.capsuleEditor`. 셸 `closeModal`이 닫힐 때 `stopVoice({ discard: true })`로 음성 인식을 끊는다 |
| `sw.js` | 앱 셸 및 오프라인 에셋 캐시 |

새 도메인 규칙은 DOM과 저장소에서 분리합니다. 기존 기능을 옮길 때는 데이터 계약과 오류 경계를 먼저 만든 뒤 화면 연결을 바꿉니다. 모든 화면을 한 번에 재작성하지 않습니다.

## 로컬 실행

저장소 루트에서 PowerShell 정적 서버를 실행합니다.

```powershell
.\tools-serve.ps1
```

브라우저에서 `http://localhost:8080/`을 엽니다. 서비스워커와 설치 동작은 HTTPS 또는 localhost에서 확인합니다. 정적 화면만 볼 때도 같은 주소를 사용하면 경로와 캐시가 배포 환경에 더 가깝습니다.

## 운영 배포

운영 사이트는 [sulsul-travel.vercel.app](https://sulsul-travel.vercel.app/)이며, GitHub 저장소의 `main` 브랜치와 연결된 Vercel 배포를 사용합니다. GitHub Pages는 현재 설정되어 있지 않습니다. 현재 작업 버전은 `README.md` 맨 위에 있고, 그 버전의 원격 반영과 운영 배포 여부는 별도로 확인합니다.

## 검증

Node.js 18 이상과 Playwright/Chromium을 사용할 수 있는 환경에서 실행합니다(현재 단위 검사 `64`개 파일, 브라우저 검사 `105`종).

```powershell
$testFiles = Get-ChildItem .\tests -Filter '*.test.mjs' | Sort-Object Name | ForEach-Object { $_.FullName }
node --test $testFiles
node .\tools\lint-boundaries.cjs
node .\tools\check-release.cjs

# 브라우저 검사 전체 순차 실행
Get-ChildItem .\tests -Filter '*.browser.cjs' | Sort-Object Name | ForEach-Object {
  node $_.FullName
  if ($LASTEXITCODE -ne 0) { throw "FAIL: $($_.Name)" }
}

# 종합 게이트(단독 실행 권장)
.\tools-verify.ps1
```

브라우저 검사 목록(`tests/<이름>.browser.cjs`):
`activity-journal`, `ai-draft-review`, `ai-engine`, `ai-reliability`, `archive-windows`, `backup-restore`, `budget-analytics`, `budget-pacing`, `checklist-tab`, `collaboration-review`, `collaboration-review-ui`, `commit-guards-modal-close`, `companion-modals`, `companion-refresh`, `contrast`, `create-trip`, `demo-onboarding`, `device-theme`, `document-store`, `domestic-trip`, `draft-recovery`, `draft-studio`, `entry-safety`, `expense-editor`, `expense-form`, `expense-list-paging`, `expense-photo-quota`, `expense-photo-repository`, `expense-split`, `expenses-tab`, `feature-placement`, `field-records`, `field-tools`, `gravity-map`, `header-hub`, `hub-journal`, `hub-view`, `journal-actions`, `journal-identity`, `journal-tab`, `korea-map-lazy`, `lifetime-analytics`, `line-icons`, `live-itinerary`, `live-itinerary-ui`, `mobile-navigation`, `mobile-navigation-ui`, `mobile-ui`, `modal-focus`, `modal-rules`, `moment-journal`, `money-and-touch`, `photo-compression`, `photo-optimization`, `photo-optimization-ui`, `plan-blocks`, `plan-guides`, `plan-map`, `plan-overview`, `plan-timeline`, `quick-capsule`, `quick-plan`, `readability`, `receipt-scan`, `record-media`, `record-persistence`, `records-consistency`, `record-search`, `reliability`, `report-gist-chat`, `route-map`, `schedule-change`, `schedule-change-ui`, `schedule-tuning`, `service-worker`, `service-worker-upgrade`, `settings-ui`, `share-update`, `shell-zero-inline`, `small-text`, `spot-cards`, `spot-realignment-ui`, `structural-reliability`, `today-view`, `travel-backup-ui`, `travel-essays`, `travel-level`, `travel-spirit`, `travel-story`, `trip-actions`, `trip-calendar`, `trip-cities`, `trip-dates`, `trip-essays`, `trip-journal`, `trip-share`, `trip-store-idb`, `trip-text`, `undo-delete`, `ux-worst-case`, `version-history`, `visit-map`, `voucher-import`, `weak-network`, `workspace-header`.

Playwright 브라우저를 내려받지 않은 환경에서는 `PLAYWRIGHT_MODULE`(playwright 모듈 경로)과 `CHROME_PATH`(설치된 Chrome 실행 파일)를 지정하면 같은 검사를 실행할 수 있습니다. 브라우저 테스트는 독립 합성 여행을 사용합니다. 사용자 여행, 실제 Gemini API 호출, GitHub 쓰기를 사용하지 않습니다. 테스트 요약은 각 스크립트의 출력에서 확인합니다. 헤드리스 Edge CDP를 사용할 수 없는 환경에서는 `tools-verify.ps1`의 브라우저 게이트가 실패할 수 있으므로 변경 기능 브라우저 검사를 별도로 실행하고 제한을 기록합니다.

모바일 헤더·허브는 `test:header-hub`에서 320~430px의 실제 노출·클릭·검색·필터·키보드 이동과 세 테마를 검사합니다. 수평 넘침이 없다는 결과만으로 숨은 버튼이나 읽을 수 없는 입력 폭을 통과시키지 않습니다.

화면 코드가 찾는 id와 클래스가 마크업에 있는지는 `selector-names.test.mjs`, 부르는 이름이 그 자리에서 보이는지는 `undefined-names.test.mjs`가 실행하지 않고 찾습니다(v3.0.1). 글을 치는 칸을 새로 만들면 `archive-windows`의 한글 조합 검사에 한 줄 더합니다. `fill()`은 완성된 글자를 넣으므로 조합이 끊기는 고장을 보지 못합니다.

## 저장·공유 변경 원칙

1. 원본 객체를 바로 수정하기 전에 복사본을 만듭니다.
2. 여행 하나를 고치는 기능은 `commitTripCommand`(편집 시작 때의 revision) 또는 `commitTrip(tripId, change)`(바로 적용하는 조작)를 씁니다. 모든 저장 명령은 비동기입니다(v2.0.7). 반드시 `await`로 결과(true/false)를 받은 뒤 화면을 갱신합니다. `TripRepository`(`js/infrastructure/storage/trip-store.js`의 `TripStore`)는 저장을 한 줄로 차례대로 실행하고, 성공한 저장 작업 안에서 `State.trips`를 바꿉니다. 여행 목록 전체를 저장할 때는 저장 직전 목록을 받는 함수(`current => [...]`)를 넘깁니다. 호출할 때 만든 배열을 넘기면, 그 사이 다른 저장이 여행을 바꿨을 때 `STORAGE_CONFLICT`로 거절됩니다. `tools/lint-boundaries.cjs`의 ASYNC01이 기다리지 않은 저장과 Promise를 조건에 쓴 곳을 막습니다. `change`는 저장소가 만든 복사본을 받으며 저장에 성공해야 `State`가 바뀝니다. 여행을 더하거나 빼는 기능은 `commitTripsCommand`를 씁니다. 셸과 `js/presentation/`에서 `saveTrips(`·`TripRepository.saveAll(`·`st_trips_v2`를 새로 쓰면 `tools/lint-boundaries.cjs`(WRITE01)가 실패합니다. 예외는 `tools/boundary-allowlist.json`에 정확한 개수와 사유로만 둡니다.
3. 저장 실패 시 초안·확인창·원본 데이터를 유지하고 재시도 가능한 안내를 표시합니다.
4. 기록(하루 회고·일정 기록·순간 기록)을 세거나 목록·이야기·백업·공유에 보여 줄 때는 `js/domain/travel-records.js`(`TravelRecords.list`·`summary`·`firstPhoto`)만 씁니다. 저장 필드를 직접 세면 화면마다 수가 달라집니다. 글·사진·기분·날씨가 모두 빈 항목은 기록이 아닙니다. 기록을 쓰는 화면은 `commitTripRecord(tripId, write)`를 쓰고, 편집을 시작할 때의 그 기록과 지금 기록이 같은지 먼저 확인합니다(다른 일정·기록 변경은 충돌이 아닙니다).
5. 기록 사진은 `photos[i]`에 data URL이 있어도 저장 원문에는 빈 문자열과 `mediaIds[i]`만 남을 수 있습니다(v2.0.6). 메모리의 `State`는 늘 사진이 채워져 있으므로 화면은 그대로 `photos`를 읽습니다. 저장 원문(`await TripRepository.readRaw()`)을 `JSON.stringify(State.trips)`와 비교하지 말고, 원문끼리 비교합니다. 새 사진은 `mediaRepository.prepare`로 만들어야 첫 저장부터 보관소로 갑니다. 그 밖의 경로로 들어온 사진은 다음 부팅 때 보관·대조한 뒤 옮깁니다. 저장 뒤 백그라운드에서 문서를 다시 쓰지 않습니다(사진 최적화·백업 복원이 잡은 원문 기준을 흔들기 때문).
6. IDB 보조 데이터와 사진/일기 연결도 삭제·가져오기·여행 ID 변경 때 함께 점검합니다.
7. 공유 링크·파일은 고정된 사본입니다. 개인 일기와 금액은 명시적 선택 없이 공유하지 않습니다.
8. Gist 복원은 여행 목록 전체를 교체하므로 덮어쓰기 확인과 실패 시 원본 보존을 유지합니다.
9. 여행 자료는 IndexedDB `sulsul-travel-trips-v1`에 여행 하나씩 있습니다(v2.0.8). `localStorage['st_trips_v2']`는 v2.0.7까지의 문서이며, 옮긴 뒤에는 이전 버전 창이 덮어쓰지 못하도록 끝에 줄바꿈을 붙인 사본으로 30일 남습니다. 새 코드는 이 키를 읽거나 쓰지 않습니다. 저장된 원문은 `await TripRepository.readRaw()`, 이 창이 마지막으로 본 저장 식별값은 `TripRepository.token()`, 저장소의 지금 식별값은 `await TripRepository.currentToken()`으로 얻습니다. IndexedDB를 열 수 없으면 아직 옮긴 적이 없을 때만 기기 문서로 계속 쓰고(`TripRepository.kind`가 `localStorage`), 옮긴 뒤에는 옛 문서로 돌아가지 않고 저장을 거절합니다.
10. 브라우저 검사도 `localStorage['st_trips_v2']` 대신 `await TripRepository.readRaw()`로 저장 결과를 확인합니다. 기존 방식의 저장 실패 주입(`Storage.prototype.setItem`을 바꿔 `st_trips_v2` 쓰기를 실패시키기)은 `tests/helpers/playwright.cjs`의 검사용 다리가 IndexedDB 저장에도 같은 실패로 적용합니다. 모든 브라우저 검사는 Playwright를 이 도우미로 불러옵니다. 도우미는 클릭·탭·키 입력·파일 선택 뒤 앱의 저장 줄이 빌 때까지(최대 2초) 기다립니다. 기기 문서 저장은 클릭 이벤트 안에서 끝났지만 IndexedDB 저장은 몇 ms 뒤에 끝나기 때문입니다. 페이지 안에서 `button.click()`으로 누른 뒤 바로 결과를 읽는 검사는 `await button.onclick()`처럼 저장을 직접 기다립니다.
11. 화면을 옮기거나 새 버튼을 만들 때는 인라인 `onclick="이름(…)"`을 쓰지 않습니다(v2.0.9, 4단계). 요소에 `data-on-click="이름공간.동작"`(change·input은 `data-on-change`·`data-on-input`)을 적고, 값은 다른 `data-*` 속성에 둡니다. 처리기는 `js/presentation`의 화면 파일에서 `SulsulTravel.UiActions.define('이름공간', {동작(요소, 이벤트){…}})`으로 등록합니다. 등록하는 파일은 불러올 때 문서를 건드리지 않습니다(경계 검사가 Node에서 불러 등록 목록을 읽습니다). `data-action`은 오늘 화면의 CSS 표식이므로 쓰지 않습니다. 경계 검사 UI01은 파일별 인라인 처리기 수가 늘지 않게, UI02는 없는 함수·등록되지 않은 이름·없는 창을 부르는 버튼을 막습니다.

## PWA와 외부 통신

- 앱 버전 변경 시 `index.html`의 `APP_VER`, 버전 배지, 자산 쿼리 버전, `sw.js` 캐시 이름과 프리캐시 URL, `package.json`, `CHANGELOG.md`, `술술트래블신록.md`를 일치시킵니다.
- 화면의 버전 기록도 최신 항목을 추가합니다. 캐시된 설치 앱에 업데이트가 적용되는지 새 서비스워커 버전으로 확인합니다.
- 배포 파일을 바꾸면 버전을 올립니다. `tools/check-release.cjs`는 마지막 릴리스 태그(`vX.Y.Z`)와 비교해 내용이 바뀐 배포 파일이 있는데 `APP_VER`·`sw.js` 캐시 버전·해당 자산의 `?v=`가 그대로면 실패합니다(개행 차이는 무시). 릴리스 커밋마다 `git tag -a vX.Y.Z`를 만들고 `git push --follow-tags`로 올립니다. 태그가 없으면 검사를 건너뛰었다고 출력합니다.
- `tools/lint-boundaries.cjs`의 다른 규칙: 저장 명령과 저장 명령을 부르는 함수는 `await`·`return`으로 끝을 기다리고, 비동기 함수의 결과(Promise)를 조건·대입에 바로 쓰지 않기(ASYNC01, 예외는 허용 목록 `async`에 사유와 함께), 새 `window.__` 전역 상태 금지(GLOBAL01), HTML 템플릿에 escape하지 않은 값 삽입 수가 파일별 기준값을 넘지 않기(HTML01), 화면 코드에 이모지를 적지 않기(ICON01, 국기는 예외, v3.0.1). 기준값은 줄면 함께 낮춥니다. 둘 다 `tools-verify.ps1`과 단위 테스트에서 실행합니다.
- 로컬 JS/CSS 변경 후 `node tools/update-asset-integrity.cjs`로 HTML의 SRI를 갱신합니다. 공개 빌드는 Git 개행 변환과 무관하게 실제 배포 바이트로 다시 계산합니다. 자산 오류가 있으면 `SulsulShell`이 초기 데이터 쓰기를 차단하고 업데이트 복구 화면을 엽니다.
- 실제 구버전 워커 캐시에서 새 버전으로 진입하는 `test:sw-upgrade`와 렌더링 오류를 주입하는 `test:record-persistence`를 확인합니다. 워커 교체는 작성 중 자동 새로고침을 유발하지 않습니다. 자세한 범위는 [v1.9.4 기록 복구](docs/record-recovery-v1.9.4.md)를 참고하세요.
- Google Fonts/jsDelivr 글꼴, OpenStreetMap 지도 타일, 요청형 환율 API, 사용자가 호출한 Gemini API, Gist 백업, Google Maps 링크 전송을 기능별로 구분해 안내합니다.
- API 키와 PAT를 로그·공유 파일·오류 문구에 넣지 않습니다. 현재 브라우저 저장 키는 암호화되지 않으므로 UI에서 보안 저장이라고 표현하지 않습니다.

## 현재 알려진 제품 경계

- 하루 회고는 날짜마다 한 편이며, 별도 `momentEntries`로 같은 날 여러 순간의 글·사진을 추가할 수 있습니다. 회고와 일정 기록·순간 기록은 현재 서로 다른 저장 경로를 사용합니다.
- 일정별 사진·에세이는 일정당 한 기록이며, 일정 삭제 후에도 당시 제목·날짜 등의 문맥을 유지합니다.
- 사진은 비율 유지 보관본·썸네일 Blob을 IndexedDB에 저장하고 여행 JSON에도 data URL 사본을 남깁니다. 전체 미디어 참조 이전과 localStorage 용량 문제는 후속입니다. v1.9.3 파일/Gist 백업은 같은 사진·보조 일기 수집 및 검토·복원 경로를 사용합니다.
- 링크·파일·Gist는 사본·백업입니다. 선택형 Supabase에는 공동 계획 권한·초대·이력·outbox·revision 충돌과 비교/승인 코드가 있지만 서버는 기본 미설정이고 실제 SQL/RLS·여러 기기 검증은 미완료입니다. 자동 실시간 병합이나 영구 계정 복구를 제공하지 않습니다.

현행 위험과 실행 순서는 [v1.9.2 구조 검토](docs/architecture-review-v1.9.2-2026-10-09.md)를 참고하세요. 초기 확장 방향은 [목표 아키텍처](docs/architecture-vnext.md), 과거 재현은 [2026-09-13 검토 기록](docs/review-v1.7.8-2026-09-13.md), 개발 흐름은 [오케스트레이션 개발 모델](docs/development-model.md)에 보존합니다.
