# 술술트래블 v2.0.1 기능·구조 분석과 목적 기반 개선 계획

검토일: 2026-11-21 · 기준: `main` = `origin/main` = `9486e13` · 앱 버전 표기 v2.0.1.

> **v2.0.2 후속**: 0단계(회귀 복구) 수정 범위와 검증 결과는 [§10](#10-0단계-진행-결과-v202)에 따로 적었다. 1~5단계는 진행하지 않았다.

이 문서는 수정 전 검토다. 아래 결함은 현재 코드에서 재현했거나 코드로 확인한 것이며, 수정·배포를 완료했다는 뜻이 아니다. 이전 검토인 [v1.9.2 구조 검토](architecture-review-v1.9.2-2026-10-09.md)와 [v1.9.3 구조 보강](architecture-hardening-v1.9.3.md)의 방향은 유지하고, 그 뒤에 생긴 변화를 반영해 순서를 다시 정한다.

## 1. 판단

술술트래블의 목적은 **여행을 계획하고, 현장에서 고치고, 그 기록을 평생 잃지 않는 오프라인 우선 여행 다이어리**다. AI는 초안을 만들고 사용자가 승인한다. 가계부와 동행 연결은 이 흐름을 돕는다.

v1.9.3~v2.0.1에서 이 목적을 지키는 경계를 세웠다. 일정 변경은 `commitTripCommand`로 저장하고, AI 초안은 `AiDraftValidation`으로 검증하며, 백업 경로를 통일했고, 서비스워커는 공개 자산만 캐시한다. 그런데 2026-11-06~11-10의 세 커밋(`e72e47c`, `a34d967`, `9486e13`)이 `companion-ui.js`를 225줄에서 1,983줄로 키우면서 새 현장 기능 다섯 가지를 이 경계 밖에 붙였다. 이번 검토에서 재현한 결함 6건 중 5건이 그 커밋들에서 나왔다.

따라서 새 기능을 더하기 전에 다음 순서로 진행한다.

1. **회귀 복구**: 기록 손실, 잘못된 비상 정보, 배포 혼합 문제를 고친다.
2. **경계 강제**: 규칙을 문서로만 두지 않고 검사로 막는다.
3. **기록 모델 하나로 통일**: 지금 4종으로 갈라진 기록을 하나의 계약으로 묶는다.
4. **IndexedDB 원본 저장소 이전**: 평생 기록을 담을 수 있는 저장 구조로 옮긴다.
5. **화면 분리**: 거대 파일을 기능 단위로 나눈다.

## 2. 기능 지도

| 영역 | 사용자가 하는 일 | 주요 구현 | 상태 |
| --- | --- | --- | --- |
| 허브 | 내 여행 목록·검색·필터·정렬, D-day, 평생 통계, 노선도, 가상 예제 | `index.html` `renderHub`·`renderTripCards`·`renderLifetimeAnalytics` | 안정. 화면 코드가 앱 셸에 있음 |
| 계획 | 여행 생성(140+국가, 거점 배분), 초안 스튜디오, AI 일정 생성·RePlan(검토 후 승인), 큰 계획 블록, 시간표, 지도, 예약·도시 가이드, 준비물 | `index.html`, `replan.mjs`, `orchestration.mjs`, `ai-draft-validation.js`, `js/destinations/` | 검증 경계 있음 |
| 현장(오늘) | 다음 일정, 완료·건너뜀, 자유 편집(삽입·이동·보류·Undo), 변경·취소·대체·지연, 시간 재정렬 미리보기 | `live-itinerary*`, `schedule-change*`, `spot-realignment*` | 명령 경계 적용됨 |
| 현장 보조(신규) | 오늘 HUD, 택시 카드, SOS, 빠른 환율, 예산 페이스, 음성 캡슐, 스토리 매거진 | `companion-ui.js` (1,983줄) | **경계 밖. 결함 재현됨** |
| 기록·이야기 | 하루 회고, 일정 기록, 여러 순간, 퀵 캡슐, AI 다듬기, PDF·Markdown·텍스트 출력 | `activity-journal.js`, `moment-journal.js`, `travel-story*.js`, `companion-ui.js` | 기록 모델 4종으로 분산 |
| 가계부 | 다통화 지갑·환전·예산, 지출 사진, 영수증 OCR, 분석 | `index.html`, `expense-editor.js`, `expense-photo-repository.js` | 사진은 IDB 보관 |
| 데이터·공유 | JSON 백업·복원, Gist 백업, 사본 링크·파일, 동행 서버(기본 비활성), 사진 최적화 | `travel-backup*`, `trip-transfer*`, `collaboration*`, `photo-*` | 경계 통일됨 |
| 앱 셸 | PWA 설치, 오프라인 캐시, SRI 불일치 복구, 테마 3종, 뒤로가기 | `sw.js`, `index.html` 상단 `SulsulShell`, `mobile-navigation.js` | 동작함. 릴리스 규칙에 의존 |

## 3. 아키텍처 현황

```mermaid
flowchart TD
  subgraph Browser[브라우저 단일 페이지]
    SHELL[index.html 앱 셸<br/>인라인 스크립트 약 14,000줄 · 전역 State] --> MODS[js/ 39개 classic script<br/>SRI·로드 순서 의존]
    MODS --> DOMAIN[domain: TripAdapter · AiDraftValidation · LiveItinerary · TravelStory · TravelBackup]
    MODS --> PRES[presentation: 기능별 UI + companion-ui.js]
    SHELL --> REPO[LegacyTripRepository · commitTripCommand]
    PRES -. 직접 saveTrips .-> REPO
  end
  REPO --> LS[(localStorage st_trips_v2<br/>모든 여행 한 문서)]
  MODS --> IDB[(IndexedDB 3개<br/>media-v1 · expense-photos-v1 · overflow-v1)]
  SHELL --> SW[sw.js 버전 고정 캐시]
  SHELL --> EXT[Gemini · 환율 API · OSM 타일 · Gist · 선택형 Supabase]
```

| 지표 | 값 | 의미 |
| --- | --- | --- |
| `index.html` | 20,237줄 · 1.26MB, 인라인 스크립트는 6,225행부터 | 화면·상태·업무 규칙이 여전히 셸에 집중됨 |
| 셸의 함수 선언 / 인라인 이벤트 속성 | 396 / 505 | 전역 함수 이름이 사실상 공개 API다 |
| `!important` | 422 | 화면별 덮어쓰기가 누적됨 |
| `js/` | 39파일 · 8,311줄. `companion-ui.js` 하나가 24% | 분리한 계층 안에 두 번째 거대 파일이 생김 |
| 일정 저장 경로 | `saveTrips` 직접 호출 23곳 / `commitTripCommand` 9곳 | 명령 경계는 일부 기능에만 적용됨 |
| `companion-ui.js`의 `window.__*` 전역 상태 | 9개 | 화면 상태가 모듈 밖 전역에 흩어짐 |
| 테스트 | 단위·계약 25파일 225개, 브라우저 24파일 | 새 현장 기능 5종의 회귀 검사는 `tests/`에 없음 |

### 유지할 기반

- `TripAdapter`의 안정 ID와 구버전 보완, `AiDraftValidation`의 생성·승인 공통 계약.
- `LiveItinerary` 명령(삽입·이동·보류·Undo)과 revision 충돌 방어.
- `TravelStory`의 원문·승인문 분리와 출처 manifest. 모든 이야기 출력이 쓸 읽기 모델이다.
- `TravelBackup`의 미리보기 후 승인, 손상 원문 보존.
- 서비스워커의 공개 자산 allowlist와 `SulsulShell`의 SRI 불일치 복구.

## 4. 이번에 재현한 문제

재현 환경: 격리된 Chrome 헤드리스(Playwright), 390×844, 가상 예제 여행(2030-04-01~05, 타이베이)과 합성 데이터. 사용자 여행·API 키·운영 사이트는 쓰지 않았다. 재현 스크립트는 저장소 밖의 작업 폴더에 두었다.

| ID | 우선순위 | 문제 | 재현 결과와 근거 | 원인 |
| --- | --- | --- | --- | --- |
| F1 | P0 · 기록 | 퀵 캡슐이 항상 여행 첫날에 저장됨 | 3일차(2030-04-03) 정오에 저장하자 `dayIndex 0`, `date 2030-04-01`로 저장됨. 하루 AI 일기도 첫날 캡슐만 모음 | `State.activePlanDayIndex`는 읽기만 하고 값을 넣는 코드가 없음(`companion-ui.js:1548`·`1593`). 날짜 대신 배열 위치로 연결하는 방식은 v1.9.3이 회고에서 제거한 것과 같은 패턴이다 |
| F2 | P0 · 기록 | 사진 캡슐 저장 실패를 성공으로 알리고 입력을 지움 | 휴대폰 사진 1장 크기(base64 약 470만 자)로 저장 문서가 11KB에서 4.7MB로 커짐. 두 번째 사진은 저장 공간 부족 경고 직후 `보관되었습니다!`가 덮어쓰고 입력창을 비움. 새로고침하면 그 캡슐은 없음 | `readAsDataURL` 원본을 압축 없이 여행 JSON에 넣음. `PhotoCompression`·`MediaRepository`를 거치지 않고 `saveTrips()` 결과를 무시함(`companion-ui.js:1506–1577`) |
| F3 | P0 · 원칙 | AI 일기가 승인 없이 기록으로 저장되고 이야기 출력에서 본문이 빠짐 | 코드 확인: `generateDiaryFromCapsules`가 Gemini 응답을 바로 `activityRecords`에 저장함. 본문 필드는 `content`인데 `TravelStory.selectText`는 `originalText/sourceText/text`만 읽음 | 기존 AI 검토·승인 경로(`orchestration`, `AiDraftValidation`)와 기록 계약을 쓰지 않음(`companion-ui.js:1591–1660`). PDF 출력 결과는 브라우저로 확인하지 않음 |
| F4 | P0 · 안전 | SOS 비상 번호·공관이 국가와 맞지 않음 | 중국(윈난) 여행에 `주타이베이 한국대표부`와 구급 `119`를 표시함. 중국 본토의 구급 번호는 120이다. 칠레 여행에는 경찰 911·구급 116을 표시함. 칠레는 경찰 133·구급 131이다. 남미 4개국을 번호 하나로 묶음 | 제목·도시 문자열 정규식으로 국가를 추정하고, 검증 출처 없는 번호표를 화면 코드에 하드코딩함(`companion-ui.js:900–987`). 앱에 윈난 팩이 있으므로 실제로 쓰이는 경로다 |
| F5 | P1 · 배포 | 버전을 올리지 않고 자산 내용을 바꿔 설치 기기에 복구 화면이 뜸 | `abb395c`(v2.0.1) 설치 상태에서 `9486e13`을 다시 열자 `companion.css`·`companion-ui.js`가 SRI 불일치로 차단되고 `앱 업데이트를 준비하고 있어요` 화면이 뜸. 온라인에서 버튼을 누르면 복구됨. 코드상 오프라인에서는 진행하지 않음 | `9486e13`이 자산 내용과 HTML의 SRI만 바꾸고 `?v=2.0.1`·`st-shell-v2.0.1`·`APP_VER`를 유지함. `sw.js`가 그대로여서 새 워커가 설치되지 않음 |
| F6 | P1 · 검증 | 브라우저 회귀 4종 실패 | HEAD에서 실행한 10종 중 6종 통과, 4종 실패. `companion-refresh`: 320~430px에서 대표 행동 버튼이 하단 메뉴 위에 있지 않음. `live-itinerary`·`schedule-change`: `e72e47c`가 카드에 추가한 `일정 관리 더보기` summary 때문에 선택자가 두 요소에 걸림. `travel-story`: 인쇄 화면에 이야기 외 요소가 남음 | UI를 바꾼 커밋이 기존 회귀 테스트를 실행·갱신하지 않음. 새 기능 검사는 `file://`로 여는 `tools/test-priority*.ps1`뿐이다 |

함께 확인한 구조 문제:

- **같은 기능이 두 벌씩 있다.** 빠른 환율 계산기는 지갑판 계산기(`initQuickCurrencyCalc`)와 모달(`openQuickCurrencyCalc`)로 두 개다. 이야기 출력은 `TravelStory` 기반 PDF와 캡슐·원본 여행을 직접 읽는 스토리 매거진으로 두 개다. 현지어 문구는 생존 스페인어 모달과 SOS 문구로 두 개다.
- **국가 지식이 세 곳에 있다.** 목적지 팩(`js/destinations/`), 셸의 140개국 정보(`resolveCountryInfo`), SOS 하드코딩 표다.
- **기록이 네 갈래다.** `journals`(하루 회고), `activityRecords`(일정 기록), `momentEntries`(순간), `quickCapsules`(퀵 캡슐). `quickCapsules`는 백업 요약, 공유 제외 목록, `TravelStory`가 모두 모른다.

## 5. 구조적 원인

1. **경계가 강제되지 않는다.** `commitTripCommand`가 있어도 `getActiveTrip()`을 직접 고치고 `saveTrips()`를 부르는 쉬운 길이 막혀 있지 않다. 새 기능은 대개 이 길을 택한다.
2. **기록 모델에 기준이 없다.** 기록 종류마다 날짜 연결, 사진 저장, 필드 이름이 다르다. 그래서 새 기능이 다섯 번째 형식을 만들기 쉽다.
3. **릴리스 규칙이 내용 변경을 검사하지 않는다.** `tools-verify.ps1`은 버전 문자열이 서로 일치하는지만 본다. 내용이 바뀌었는데 버전이 그대로인 경우는 잡지 못한다. 릴리스 태그도 없어 비교 기준이 없다.
4. **작업 절차가 도구마다 다르다.** 최근 세 커밋은 영문 메시지를 쓰고, 버전·변경 기록·실록·`tests/`를 갱신하지 않았다. `docs/development-model.md`의 절차가 적용되지 않았다. 워크스페이스 `CLAUDE.md`도 이 저장소 위치를 `00.Projects/여행준비/`로 적고 `Sulsul-Travel/`은 비었다고 적어 실제와 다르다.
5. **안전 정보에 출처가 없다.** 비상 번호·공관 연락처에 출처와 확인일이 없고 검사도 없다.

## 6. 목적에서 나온 개선 원칙

| 원칙 | 판단 기준 |
| --- | --- |
| 기록 무손실이 기능 수보다 우선 | 모든 쓰기는 하나의 명령 경계를 지난다. 실패는 실패로 표시하고 입력을 유지한다 |
| 현장 우선 | 오늘 화면의 핵심 동작은 한 손·오프라인으로 끝난다. 안전 정보는 정확하거나 비워 둔다 |
| AI는 초안 | 생성 → 검토 → 승인 → 원문 보존. 기록하지 않은 경험을 만들지 않는다 |
| 하나의 모델, 하나의 출처 | 기록 계약 하나, 국가 지식 하나, 이야기 읽기 모델 하나 |

## 7. 실행 계획

| 단계 | 작업 | 완료 판단 |
| --- | --- | --- |
| **0 · 회귀 복구** (다음 릴리스 v2.0.2) | ① 버전을 v2.0.2로 올려 정상 업데이트 경로를 복구한다. ② 캡슐: 오늘 날짜는 `resolveTodayDayIndex`나 사용자가 고른 날짜로 정하고 `dayId`·`date`를 저장한다. 저장은 `commitTripCommand`로 하고, 실패하면 입력을 유지하며 성공 안내를 띄우지 않는다. 사진은 `PhotoCompression`과 `MediaRepository`를 거친다. ③ AI 일기: 자동 저장을 없애고 검토창에서 승인할 때만 기존 기록 계약(`text`·`originalText`·`aiDraftAcceptedAt`)으로 저장한다. ④ SOS: 국가 판별을 오늘 거점의 국가 코드로 바꾸고, 번호는 국가별 데이터로 옮겨 출처·확인일을 단다. 확신이 없는 국가는 번호 대신 영사콜센터와 `현지 확인 필요`를 보여 준다. ⑤ 실패한 회귀 4종을 정리한다. 버튼 가림·인쇄 노출은 기능을 고치고, 선택자 충돌은 테스트를 의미 기반 선택자로 바꾼다 | F1~F6 재현 스크립트가 반대 결과로 통과한다. 브라우저 회귀 24종이 모두 통과한다. `test:sw-upgrade`에 '같은 버전, 다른 내용' 시나리오를 추가한다 |
| **1 · 경계 강제** | 정적 규칙을 추가한다. presentation 파일에서 `saveTrips(`·`TripRepository.saveAll`·`st_trips_v2` 직접 쓰기를 금지(허용 목록 관리)하고, 새 `window.__` 상태와 escape 없는 `innerHTML` 데이터 삽입을 금지한다. 직전 릴리스 태그와 비교해 바뀐 자산의 `?v=`가 그대로이면 실패하게 한다(릴리스마다 `v2.0.x` 태그 생성). 셸의 `saveTrips` 23곳을 기능별로 명령 경계로 옮긴다(지출 → 준비물 → 여행 설정 → 허브 순) | 규칙 위반을 넣은 fixture가 실패하는 회귀 검사를 둔다. 경계 밖 저장이 허용 목록에만 남는다 |
| **2 · 기록 모델 통일** | 공통 Record 계약: `id, kind(reflection·activity·moment·capsule), tripId, dayId, occurredDate, occurredAt?, spotId?, text, originalText, approvedText?, mood?, mediaIds[], source`. 읽기 어댑터부터 만든다. `TravelStory`가 네 종류를 모두 읽게 하고, 스토리 매거진은 그 모델을 그리는 보기로 바꾼다. 퀵 캡슐은 순간 기록의 입력 방식(음성·빠른 메모)으로 흡수하고 별도 컬렉션은 마이그레이션 후 폐지한다 | 일정 삽입·삭제·RePlan 뒤에도 모든 기록의 실제 날짜·원문·사진이 PDF·매거진·백업에서 일치한다 |
| **3 · IndexedDB 원본 저장소** | v1.9.2 검토의 D단계를 그대로 따른다. trips·days·items·records·expenses·media store로 나누고, 원문 백업 → 변환 미리보기 → 트랜잭션 → 개수·참조·사진 대조 → 채택 순서로 옮긴다. JSON의 data URL 사본은 백업할 때만 모은다. `navigator.storage.persist()` 요청, 저장 용량 표시, 마지막 백업 경과 알림을 추가한다 | 사진이 들어간 장기 여행 합성 자료로 백업 왕복, 중단·용량 초과 복구, 구버전 재접속을 검사한다 |
| **4 · 화면 분리** | 셸의 인라인 스크립트를 탭별 controller(허브·계획·오늘·기록·가계부·준비물·설정)로 나누고, `companion-ui.js`는 오늘 HUD·SOS·캡슐·매거진·택시·환율로 나눈다. 인라인 `onclick` 505개는 `data-action` 위임으로 옮긴다. 빌드 없이 브라우저 기본 ES 모듈(`type="module"`)을 쓸 수 있다. 디자인 토큰을 컴포넌트에 적용해 `!important`를 줄인다 | 기능 하나를 옮길 때마다 해당 브라우저 회귀가 통과한다. 화면을 한 번에 다시 쓰지 않는다 |
| **5 · 기능 정리와 확장** | 중복을 통합한다: 환율 계산기 1개, 현지어 카드 1개(목적지 팩 기반), 이야기 출력 모델 1개. 쓰임이 적은 기능(GPS 시뮬레이터, 일러스트 노선도 등)은 사용 데이터를 본 뒤 실험 메뉴로 옮길지 정한다. 동행 서버는 실제 두 계정·두 기기 RLS 검증 뒤 활성화한다 | 같은 일을 하는 화면이 하나만 남는다. 서버 기능은 실제 다중 계정 검증 결과로 판단한다 |

0단계가 끝나기 전에는 새 현장 기능을 추가하지 않는다. 1단계 규칙이 들어가야 2~4단계의 이전 작업 중에 경계 밖 저장이 다시 생기지 않는다.

## 8. 작업 절차 개선

- 이 저장소를 여러 AI 도구가 함께 수정한다. 작업 전 `DEVELOPMENT.md`와 `술술트래블신록.md`를 읽고, 커밋 전에 단위·브라우저 회귀와 버전 규칙을 통과해야 한다는 내용을 워크스페이스 `CLAUDE.md`·`AGENTS.md`의 술술트래블 절에 적는다. 저장소 위치 기술도 바로잡는다.
- 브라우저 회귀 실행법을 문서화한다. 이 기기에는 Playwright 브라우저가 설치되어 있지 않다. 번들 Node의 `playwright` 모듈을 `PLAYWRIGHT_MODULE`로, 설치된 Chrome을 `CHROME_PATH`로 지정하면 실행된다. `tools-verify.ps1`은 Edge 경로를 찾는다.
- 새 기능은 `tests/*.browser.cjs`에 HTTP 기반 회귀를 함께 추가한다. `file://` 검사는 서비스워커와 저장소 동작을 대표하지 못한다.

## 9. 검증 범위와 한계

- 실행한 검사: 단위·계약 225개 통과. 브라우저 회귀 10종(`companion-refresh`, `header-hub`, `live-itinerary`, `schedule-change`, `reliability`, `structural-reliability`, `service-worker`, `backup-restore`, `moment-journal`, `travel-story`) 중 6종 통과, 4종 실패. F1·F2·F4·F5 재현 스크립트 실행.
- 실행하지 않은 검사: 나머지 브라우저 회귀 14종, `tools-verify.ps1`, 실제 휴대폰과 iOS Safari, 실제 Gemini 호출, 운영 사이트, 오프라인 상태의 복구 화면 동작.
- 실패 4종이 어느 커밋부터인지는 확정하지 않았다. 직전 커밋 스냅샷으로 비교하려 했지만 그 환경에서는 모듈 로드부터 실패해 근거로 쓰지 않았다. 선택자 충돌을 일으킨 마크업은 `e72e47c`에서 추가됐다.
- 비상 번호의 정답(중국 구급 120, 칠레 경찰 133·구급 131)은 일반적으로 알려진 값이다. 데이터로 옮길 때는 외교부 해외안전여행 국가별 정보 등 공식 출처로 다시 확인하고 확인일을 기록한다.

## 10. 0단계 진행 결과 (v2.0.2)

2026-11-21. §7의 0단계를 v2.0.2로 수정했다. 1~5단계(경계 강제 규칙, 기록 모델 통일, IndexedDB 이전, 화면 분리, 중복 정리)는 진행하지 않았다.

| ID | 수정 | 검증 |
| --- | --- | --- |
| F1 | 퀵 캡슐을 순간 기록(`momentEntries`, `source:'capsule'`)으로 저장한다. 기본 날짜는 현지 오늘이고 다른 날을 고를 수 있다. 다른 날이면 기록 시각을 비운다. 기존 `quickCapsules`는 `TripAdapter`가 실제 생성 시각의 날짜로 옮긴다 | 3일차 저장 → `2030-04-03 12:00`. 첫날로 저장됐던 기존 캡슐 → 3일차와 연결 일정으로 복구 |
| F2 | 저장은 `commitTripCommand`, 사진은 `mediaRepository.prepare`(압축·IndexedDB)를 거친다. 실패하면 입력·사진을 남기고 성공 안내를 띄우지 않는다 | 11.8MB 원본 → 1280×960 보관본·320×240 썸네일, 문서 증가 65KB. 강제 용량 실패 시 입력 유지·재시도 성공 |
| F3 | AI 캡슐 일기는 `capsule-diary` 작업으로 검토창을 거쳐 승인할 때만 새 순간 기록으로 저장한다. 캡슐 메모를 `originalText`로 보관하고, 메모에 없는 내용을 지어내지 말라고 요청한다. 기존 자동 저장 글은 `AI 작성·검토 전`으로 표시해 옮긴다 | 승인 전 기록 수 불변, 승인 후 이야기 모델의 승인문으로 출력 |
| F4 | 긴급 번호를 `js/destinations/emergency-contacts.js`(35개국, 위키백과 긴급전화 목록 2026-10-16 판 대조)로 옮겼다. 국가는 오늘 거점 도시로 정하고, 여행 국가와 어긋나거나 정할 수 없으면 추정하지 않는다. 확인하지 못한 국가는 영사콜센터만 보여 준다. 대사관 직통 번호는 출처를 확인하지 못해 뺐다 | 윈난(CN) 경찰 110·구급 120, 칠레 133·131, 남미 다국가 일정은 그날 도시 기준, 미정이면 국가 선택 버튼 |
| F5 | 버전을 v2.0.2로 올려 새 서비스워커 캐시를 만든다(자산 쿼리·`sw.js`·`APP_VER`·`package.json`·변경 기록·실록) | `tools-verify.ps1` 전체 게이트 통과 |
| F6 | 오늘 화면에서 다음 일정 카드를 빠른 액션 덱·HUD보다 위로 올렸다. 인쇄 CSS는 열린 매거진만 인쇄한다. 회귀 테스트의 선택자는 카드 안 `더보기` 메뉴와 충돌하지 않게 직계 `summary`로 좁히고, 메뉴를 연 뒤 버튼을 누르게 했다 | `companion-refresh`·`travel-story`·`live-itinerary`·`schedule-change` 통과 |

함께 고친 것: 스토리 매거진은 `TravelStory` 모델을 그려 기록 본문이 빈칸으로 보이던 문제와 외화를 원화로 합산하던 문제를 없앴다. SOS 프랑스어 문구(`J'ai …`)의 복사 버튼 오류를 고쳤다. SOS 화면 상태는 `window.__sos*` 대신 `State.sos`에 둔다.

검증 결과(Chrome 헤드리스, `PLAYWRIGHT_MODULE`·`CHROME_PATH` 지정):

- 단위·계약 229개 통과(새 `tests/field-records.test.mjs` 4개 포함). `tools-verify.ps1` 전체 통과.
- 브라우저 회귀 25종 중 23종 통과(새 `tests/field-records.browser.cjs` 9개 검사 포함).
- 실패 2종은 수정 전 커밋 `9486e13`에서도 같은 검사가 실패하므로 이번 변경의 결과가 아니다. 다음 과제로 남긴다.
  - `demo-onboarding`: 공유 링크를 거절한 뒤 `snapshot-open-app`으로 돌아갈 때 주소의 `#share=`가 10초 안에 지워지지 않는다(2건).
  - `structural-reliability`: 오래된 두 번째 탭의 `saveTrips()`가 충돌로 거절되지 않고 `true`를 반환한다(1건). v1.9.3의 탭 간 덮어쓰기 방어가 다시 깨졌을 수 있는 기록 손실 위험이다. 세션 초반 같은 커밋 실행에서는 통과했으므로 시간·순서에 따라 달라지는지도 확인해야 한다.
- 확인하지 못한 것: 실제 휴대폰과 iOS Safari, 실제 Gemini 호출, 음성 인식, 운영 배포. 비상 번호는 위키백과 목록과 대조했으며, 외교부 해외안전여행 국가별 안내로 다시 확인하는 것이 좋다.

## 11. 남은 실패 2종 추적 결과 (v2.0.3)

- `structural-reliability`는 기록 손실 결함이 아니었다. 실패 회차에서는 첫 탭의 `saveJournalText`가 호출되지 않았다. 헤드리스 Chrome에서 화면 밖 저장 버튼에 `tap()`하면 스크롤 직후의 터치가 스크롤 0 기준으로 처리돼 제목(H4)을 눌렀다. 탭이 하나일 때도 부하가 있으면 12회 중 3회 재현됐다. 첫 탭 저장 방식만 바꿔 측정한 결과 `tap()` 10/12·스크롤 후 대기 9/12·`click()` 12/12·직접 호출 12/12 저장됐다. 저장이 기록된 43회 모두 두 번째 탭의 오래된 저장은 `STORAGE_CONFLICT`로 거절됐다. 검사는 `click()`으로 누르고 첫 저장이 기록됐는지 먼저 확인한다. 병렬 4회 실행 모두 통과했다.
- `demo-onboarding`은 실제 앱 결함이었다. 뒤로가기 가드가 `#share=` 주소의 기본 기록 위에 가드를 쌓은 상태에서, 주소 정리는 맨 위 가드만 바꿨다. 첫 터치의 가드 교체와 뒤로가기가 기본 기록으로 돌아가 가드를 다시 쌓으면서 공유 주소를 되살렸다. `MobileNavigation.replaceUrl`로 고쳤고 주소를 지우는 네 곳이 이 경로를 쓴다. 검사에 뒤로가기 뒤 주소 유지 확인을 더했다.
- 함께 확인한 것: 커밋 안의 `index.html` SRI는 Windows 작업 폴더의 CRLF 바이트로 계산돼 저장소의 LF 바이트와 일부 어긋난다(`646d1cb`에서 6개, 이전 커밋은 `leaflet.css` 1개). Vercel은 `tools/build-public.cjs`가 배포 바이트로 SRI를 다시 계산하므로 운영에는 영향이 없다. 새로 체크아웃한 폴더를 그대로 열 때만 복구 화면이 뜬다.

## 12. 1단계 진행 결과 (v2.0.4)

- **셸 저장 이전**: 기능 함수 15곳의 `saveTrips()`를 `commitTrip`(현재 revision으로 여행 하나 수정)·`commitTripCommand`(편집 시작 revision)·`commitTripsCommand`(여행 추가·복제)로 옮겼다. 변경은 저장소가 만든 복사본에 적용되고, 저장에 성공해야 `State`가 바뀐다. 실패하면 창과 입력을 남기고 성공 안내를 띄우지 않는다. 환전 삭제는 확인 창을 연 시점의 revision을 쓰고 ID로 지운다. 부르는 곳이 없던 `executeScheduleTuningLegacy`(revision 이중 증가)는 지웠다.
- **남은 직접 저장**: `tools/boundary-allowlist.json`에 27건이 사유와 함께 있다. 저장 경계 함수 자체 2건, 부팅 정규화·구버전 이관·읽기 전용 원문 대조, 그리고 이미 복사본에 쓰고 실패하면 되돌리는 전용 경로(하루 회고·일정 기록·순간 기록·지출·백업 복원·공유 사본·원격 계획·사진 최적화)다. 기록 경로는 2단계에서 공통 기록 명령으로 옮긴다. `renderCompanionPlan`의 렌더 중 구조 보정 저장은 4단계에서 부팅 정규화로 옮긴다.
- **정적 규칙**: `tools/lint-boundaries.cjs` — WRITE01(셸·presentation의 새 직접 저장), GLOBAL01(새 `window.__`), HTML01(escape 없는 HTML 삽입 수가 파일별 기준값을 넘지 않음). HTML01의 기준값 562곳은 정적 판별(문자열·숫자·`escapeHtml`·`*Html` 값 제외)로 센 수이며 모두 위험하다는 뜻도, 모두 안전하다는 뜻도 아니다. 줄이면 기준값도 낮춘다.
- **릴리스 규칙**: `tools/check-release.cjs` — 마지막 `vX.Y.Z` 태그 이후 배포 파일(index.html·sw.js·프리캐시 목록)의 내용이 바뀌었으면 `APP_VER`·서비스워커 캐시 버전·바뀐 자산의 `?v=`가 모두 올라가야 한다. 개행 차이는 무시한다. `abb395c`(v2.0.1)→`9486e13`에 실행해 서비스워커 버전과 자산 2개의 `?v=` 미상승 3건을 찾았다. 태그 `v2.0.2`·`v2.0.3`을 만들었다(원격에 올리려면 `--follow-tags`).
- **회귀 검사**: 규칙마다 위반을 넣은 fixture 검사(`tests/boundary-lint.test.mjs` 6개, `tests/release-check.test.mjs` 4개, 0단계에서 요구한 '같은 버전, 다른 내용' 포함). `structural-reliability`에 옮긴 명령의 실패 무변경·거짓 성공 없음, 끼어든 변경 뒤 환전 삭제 거절 검사 2개를 더했다. 두 검사는 수정 전 커밋(`dbb9c10`)에서 실패한다.
- **하지 않은 것**: 편집 창 기반 기능(초기 자금·환전 추가·큰 계획)은 아직 창을 연 시점이 아니라 저장 시점의 revision을 쓴다. 저장소 충돌(다른 탭)은 막지만, 같은 탭의 다른 화면이 그 사이에 바꾼 내용은 덮을 수 있다. HTML01 기준값을 줄이는 작업은 4단계 화면 분리 때 한다.

## 13. 2단계 진행 결과 (v2.0.5)

- **공통 기록 모델**: `js/domain/travel-records.js`(`TravelRecords`)가 하루 회고·일정 기록·순간 기록(퀵 캡슐 포함)을 한 형식으로 읽는다. 계획 7절의 Record 계약에 맞춰 `kind`·`id`·`tripId`·`dayId`·`occurredDate`·`occurredAt`·`time`·`spotId`·`text`·`originalText`·`approvedText`·`mood`·`mediaIds`·`source`와 판별 결과(`archiveDate`·`orphaned`·`hasContent`)를 낸다. 퀵 캡슐은 0단계에서 이미 순간 기록(`source:'capsule'`)으로 흡수했으므로 별도 `kind`를 두지 않았다.
- **읽는 곳 통일**: 여행 이야기(PDF·매거진·Markdown)는 날짜·일정 판별을 이 모델에 맡기고 출력은 그대로다(기존 TravelStory 테스트 통과). 허브 누적 통계·상세 목록, 작업 화면 통계(첫 렌더와 기록 저장 뒤 갱신 두 곳), 대표 사진 자동 선택, 공유 사본 확인, 전체 백업 요약이 모두 `summary`·`firstPhoto`를 쓴다. 글·사진·기분·날씨가 모두 빈 항목은 기록이 아니다.
- **찾아서 고친 어긋남**: 허브 상세 목록이 하루 회고만 내부 키(`Day archive:…`)로 보임, 공유 확인 창이 순간 기록을 셈하지 않음, 기록 저장 뒤 작업 화면 통계가 빈 회고까지 셈(새 브라우저 검사가 찾음), 대표 사진이 하루 회고만 봄, 시각 미상 순간 기록 하나로 기록 포함 공유 전체가 실패함.
- **쓰는 곳 통일**: 하루 회고 글·사진, 일정 기록 저장·삭제, 순간 기록 저장·삭제를 `commitTripRecord`(저장소 `commit`, 기록 단위 충돌 검사 유지)로 옮겼다. 경계 검사 허용 목록 27건 → 21건.
- **완료 기준 검사**: `tests/travel-records.test.mjs`가 일정 삽입·이동·삭제·재계획·큰 계획 날짜 변경 뒤에도 모든 기록의 발생 날짜·원문·승인문·사진 수가 같고, 이야기·백업 요약이 같은 수를 내며, 다른 날로 옮긴 일정의 기록이 남긴 날짜에 출력되는지 본다. `tests/records-consistency.browser.cjs`가 실제 화면에서 허브·상세 목록·작업 화면·공유 확인·기록 저장을 본다.
- **하지 않은 것**: 기록을 저장소에서 한 컬렉션으로 합치는 저장 구조 변경은 3단계(IndexedDB) 몫이다. 지금은 세 필드(`journals`·`activityRecords`·`momentEntries`)를 그대로 두고 읽기·쓰기 경로만 하나로 모았다. 매거진은 0단계에서 이미 TravelStory를 그린다.

## 14. 3단계 진행 결과 (v2.0.6) — 사진 분리(3a)

- **측정**: 이 브라우저의 localStorage 한도는 약 524만 자, IndexedDB 한도는 약 10GB였다. 압축을 거친 질감 많은 사진 한 장이 원본·썸네일 합쳐 약 32만 자를 여행 문서에 차지해, 기존 구조로는 기록 사진 15~25장에서 저장이 실패했다.
- **기록 사진 분리**: `js/infrastructure/storage/record-media-store.js`가 지출 사진과 같은 원칙으로 하루 회고·일정 기록·순간 기록 사진을 문서에서 뺀다. 계획의 순서(원문 백업 → 변환 → 트랜잭션 → 대조 → 채택)를 다음처럼 지킨다. 처음 옮기기 전 원래 문서를 `sulsul-travel-migration-v1`에 한 번 보관한다 → 보관본이 없는 사진은 IDB에 쓰고 다시 읽는다 → 되살린 문자열이 문서 사진과 같을 때만 → 다음 저장에서 `photos[i]=''`로 뺀다. 원문 보관이 실패하면 아무 사진도 빼지 않는다. 이중 쓰기를 최종 상태로 남기지 않는다(대조된 사진은 IDB에만 있다).
- **시점**: 새 사진은 `MediaRepository.prepare`의 보관 거래가 끝나는 순간 대조 목록에 들어가 그 기록의 첫 저장부터 빠진다. 옛 사진은 부팅 때(화면 전) 보관·대조하고 `initApp`의 정규화 저장에서 빠진다. 복원은 쓰기 전에 사진을 보관소로 옮긴다. 저장 뒤 백그라운드 쓰기는 거짓 충돌을 만들어 없앴다(실록 111호).
- **저장 공간·백업 상태**: 설정 → 데이터에 문서 사용량, 기록 사진의 보관 상태(보관소·문서 안·찾지 못함), 사진 보관소 사용량, 영구 보관 여부와 요청, 마지막 백업 시각을 보인다. 백업 14일 경과 또는 문서 80% 사용 시 하루 한 번 알린다.
- **완료 기준 검사**: `tests/record-media.browser.cjs` — 사진 22장(1,374만 자) 장기 여행의 문서가 7,101자이고 새로고침 뒤 같은 사진(부팅 약 0.9초), 13MB 백업을 빈 기기에 복원해도 문서 7,920자, IDB를 지우면 22장을 찾지 못했다고 알리고 문서·참조를 바꾸지 않으며 불완전한 백업을 거절, 옛 문서는 원래 문서를 보관한 뒤 옮김, 실제 v2.0.5 앱이 이전된 문서를 열어 저장해도 참조를 지우지 않고 새 버전에서 모두 다시 보임.
- **남은 3단계(3b)**: 여행·일정·기록·지출을 IDB의 여러 store로 나누는 일. 지금 저장 API(`TripRepository`)가 동기이고 거의 모든 화면이 저장 결과를 바로 쓰므로, 명령 경계를 비동기로 바꾸는 작업이 먼저다. 그 전까지 문서에는 글·일정·지출만 남아 한도에 여유가 있다. 앱을 열 때 모든 기록 사진을 메모리에 읽으므로 사진이 수백 장을 넘으면 필요할 때 읽는 방식(화면 분리와 함께)이 필요하다. 사진이 많은 공유 사본 파일 가져오기는 아직 보관소를 거치지 않는다.

## 15. 3단계 진행 결과 (v2.0.7) — 비동기 저장 경계(3b 1차)

- **왜 먼저 했나**: 여행 자료를 IndexedDB로 옮기려면 저장이 비동기가 된다. 지금 화면은 저장 결과를 바로 쓰므로(`State.trips = saveAll(...)`), 백엔드만 바꾸면 저장 전에 성공 안내가 뜨고 실패해도 입력이 사라진다. 그래서 3b를 둘로 나눠, 이번에는 저장 백엔드(localStorage)는 그대로 두고 명령 경계만 비동기로 바꿨다. 기존 브라우저 회귀가 그대로 판정 기준이 된다.
- **TripStore**: `js/infrastructure/storage/trip-store.js`. 저장을 한 줄로 차례대로 실행하고, 각 저장은 시작하는 순간의 목록을 기준으로 삼아 성공한 작업 안에서 `State.trips`를 바꾼다. 여행 목록 전체 저장은 저장 직전 목록을 받는 함수로 만들고, 호출 때 만든 배열은 그 사이 여행 ID·revision 지문이 바뀌었으면 거절한다. 셸의 `TripRepository` 이름은 그대로 두었다(이제 `TripStore`).
- **전환 범위**: 셸과 화면 파일의 저장 지점 약 60곳에 `await`를 붙였다. 삭제 확인 창은 확인 동작을 기다리고 그동안 다시 눌리지 않는다. 예제 추가 연타는 예제 하나만 만든다. AI 일기의 보조 보관 경로도 저장 줄 안에서 실행한다.
- **ASYNC01**: 저장 명령과 그것을 (간접적으로) 부르는 함수는 `await`·`return`으로 기다려야 하고, 비동기 결과를 조건·대입에 쓰면 실패한다. 전환 중 빠뜨린 두 곳을 찾았다. 렌더 중 구조 보정 저장 한 곳만 사유와 함께 허용 목록에 있다.
- **검증**: 단위 257개(새 `trip-store.test.mjs` 8개 — 느린 비동기 백엔드에서 연달아 맡긴 저장이 모두 남는지 포함), 브라우저 회귀 27종, `tools-verify.ps1` 통과. 저장 실패를 일부러 만드는 브라우저 검사 세 곳은 결과를 저장보다 먼저 읽어, 실패 경로를 검사하지 않은 채 통과하고 있었다. 저장을 기다리게 고쳤다(실록 112호).
- **남은 3b(2차)**: 여행 자료를 IndexedDB로 옮기는 일. 백엔드를 `TripStore` 아래에서 바꾸고, 원문 보관 → 이전 → 다시 읽어 대조 → 채택 순서로 옮긴다. 옛 문서는 다른 창의 구버전이 덮어쓰지 못하게 표시만 바꿔 남긴다. 다른 창 충돌 판정은 문서 원문 비교 대신 저장소의 버전 번호로 한다. 브라우저 검사의 `localStorage` 직접 읽기를 저장소 읽기로 바꾸는 작업이 함께 필요하다.

## 118. 확장 5단계 라운지 놀이터 및 선택형 익명 사용 통계 (v3.1.2)

- **범위(실록 217호)**: `backend/supabase-playground.sql`, `js/domain/travel-playground.js`, `js/domain/usage-telemetry.js`, `js/infrastructure/collaboration/supabase-lounge-service.js`, `js/presentation/gravity-map-ui.js`, `js/presentation/settings-ui.js`, `js/presentation/quick-visit-ui.js`, `js/presentation/essay-editor-ui.js`, `css/visit-map.css`, `index.html`, `privacy.html`, `sw.js`, `DEVELOPMENT.md`, `README.md`, `tests/travel-playground.test.mjs`, `tests/gravity-map.browser.cjs`, `tests/archive-windows.browser.cjs`, `tests/index-static.test.mjs`.
- **보안·프라이버시**: 전 테이블 RLS·직접 쓰기 금지·`(select auth.uid())`·익명 카운터 식별 컬럼 0개·기본 꺼짐 옵트인·4중 문서 일치 자동 검사.
- **검증**: 단위 테스트(64개 파일), 라운지 놀이터 E2E, 한글 IME(10곳), 3테마 AA 대비 및 업그레이드 데이터 보존 검사.

## 117. 확장 4단계 중력맵 라운지 · 공개 동의 게시 · 중력 겹침 · 유료 권한 경계 (v3.1.1)

- **범위(실록 216호)**: `backend/supabase-lounge.sql`, `js/domain/travel-entitlements.js`, `js/domain/travel-lounge.js`, `js/infrastructure/collaboration/supabase-lounge-service.js`, `js/presentation/gravity-map-ui.js`, `css/visit-map.css`, `index.html`, `privacy.html`, `sw.js`, `DEVELOPMENT.md`, `README.md`, `docs/gravity-lounge-phase4-plan.md`, `tests/travel-lounge.test.mjs`, `tests/gravity-map.browser.cjs`, `tests/archive-windows.browser.cjs`.
- **보안·프라이버시**: RLS 전체 활성화, 직접 쓰기 금지, `(select auth.uid())`, `user_metadata` 미사용, 좌표/커스텀 장소/비공개·지인용 글 전면 차단, 서버 전용 유료 권한 판정.
- **검증**: 단위 테스트(SQL 정적 계약 포함)와 모의 Supabase 라운지 E2E, 예시 미리보기, 닉네임 한글 IME(9곳) 추가.

## 116. 로컬 내 중력맵 시각화 · 확장 4단계 설계 기준 확정 (v3.1.0)

- **범위(실록 215호)**: `js/domain/travel-gravity.js`, `js/presentation/gravity-map-ui.js`, `js/presentation/visit-map-ui.js`, `js/presentation/travel-spirit.js`, `css/visit-map.css`, `index.html`, `sw.js`, `docs/gravity-lounge-phase4-plan.md`, `tests/travel-gravity.test.mjs`, `tests/gravity-map.browser.cjs`, `tests/contrast.browser.cjs`.
- **설계 기준 확정**: ① 로컬 내 중력맵 선행 구현·검증 ② 기존 `backend/supabase-travel.sql` 확장·재사용 ③ 트래블 단독 무료/유료 경계 분리(추후 통합 가능).
- **구현**: 결정적 궤도 배치(14개 상위 행성 + overflow 목록), 범위 필터(전체/국내/해외/찜), 행성 상세 카드(이유 한 줄·연결 에세이), 예시 미리보기(집계 제외), 홈·통계 진입점 추가.

## 115. 에세이 업그레이드 호환성 복구 · AI 초안 사진 자리 갱신 · 안내 및 문서 정비 (v3.0.9)

- **범위(실록 214호)**: `js/domain/travel-essays.js`, `js/presentation/essay-editor-ui.js`, `index.html`(`#modal-user-guide`), `guide.html`, `README.md`, `DEVELOPMENT.md`, `tests/travel-essays.test.mjs`, `tests/travel-essays.browser.cjs`, `tests/archive-windows.browser.cjs`.
- **업그레이드 호환성**: `normalizeEssayState`가 `photoPlacements`/`photoCaptions`가 없는 `v3.0.7` 에세이에 빈 배열을 강제 주입하지 않고, `v3.0.8`의 빈 배열은 그대로 보존하도록 수정했다. 읽기(`composeFlow`)와 편집(`EssayEditorUI.reset`)에서는 기존처럼 첫 장 대표(`-1`)·나머지 하단(`null`) 기본값이 유지된다.
- **편집기·안내·검사 보강**: `applyAiDraft` 후 `refreshPlacementOptions()` 호출과 `DraftRecovery` 정규화를 추가하고, 한글 IME 조합 회귀 검사 대상을 6곳에서 8곳으로 늘렸다. `#modal-user-guide`·`guide.html`·`README.md`·`DEVELOPMENT.md`를 `v3.0.9` 기준으로 맞췄다.

## 114. 확장 3단계 끌림 신호·취향 프로필, 환율 계산기 통합, 에세이 문단 사이 사진 (v3.0.8)

- **범위(실록 213호)**: `js/domain/travel-gravity.js`, `js/presentation/quick-currency-ui.js`, `js/presentation/field-tools-ui.js`, `js/presentation/expenses-tab.js`, `js/presentation/visit-map-ui.js`, `css/visit-map.css`, `js/domain/travel-essays.js`, `js/presentation/essay-editor-ui.js`, `js/presentation/essay-ui.js`, `js/domain/travel-story.js`, `css/essay.css`, `index.html`, `sw.js`, `package.json`, `js/content/version-history.js`, `tests/travel-gravity.test.mjs`, `tests/travel-essays.test.mjs`, `tests/visit-map.browser.cjs`, `tests/travel-essays.browser.cjs`.
- **핵심 변경**:
  1. `TravelGravity`: 상수 `WEIGHTS` 기반 지역 끌림 순위(화면엔 이유 한 줄), 태그·계절·동행 기반 취향 프로필 한 줄, 날짜 고정 결정적 '오늘의 끌림'(예시 제외) 도입 및 홈·누적 통계·지역 상세 연동.
  2. `QuickCurrencyUI`: 지출 탭 인라인 계산기와 여행 도구 모달 계산기를 단일 모듈로 통합(기존 DOM ID 및 `fieldTools.*`/`expenses.*` 계약 100% 유지).
  3. 에세이 문단 사이 사진: `photoPlacements`·`photoCaptions` 하위 호환 필드와 `composeFlow()` 추가로 편집(한글 조합 보존)·읽기·여행 이야기(HTML/PDF)·백업 왕복을 일원화.
- **검증**: `integrityAssets` 169, `lint-boundaries.cjs` 0위반(550 동작), `check-release.cjs` 통과, 단위 **566/566**, 핵심 브라우저 **7벌**(`visit-map` 1~11번·`travel-essays` 1~8번·`field-tools`·`expenses-tab`·`money-and-touch`·`travel-story`·`readability`) 전체 통과, 단독 `tools-verify.ps1` `PASS-ALL`.

## 113. 지구본 193개 해외국 전체 기록 지원 및 라벨 겹침 해소 (v3.0.7)

- **범위(실록 212호)**: `js/domain/travel-places.js`, `js/domain/world-map.js`, `js/domain/place-locator.js`, `js/presentation/visit-map-stage.js`, `js/presentation/visit-map-ui.js`, `js/presentation/create-trip-ui.js`, `css/visit-map.css`, `index.html`, `sw.js`, `package.json`, `js/content/version-history.js`, `tests/world-map.test.mjs`, `tests/place-locator.test.mjs`, `tests/visit-map.browser.cjs`.
- **핵심 변경**:
  1. `CountryCatalog`(140개국 SOS·통화·시차 불변식)를 유지한 채 `EXTRA_WORLD_COUNTRIES` 58개국을 `TravelPlaces.buildCatalog()`에 합쳐 `world-map.js`의 194개 폴리곤 전체(해외 193개국 + 국내 + 초소국 4곳 = 198개국·지역)를 클릭·검색·기록·완료 여행 도출 가능하게 연결.
  2. 해외 국가 세부 지도 `도시·장소 직접 추가`, 하단 `발자국 남기기` 자동 국가 선택, 권역 목록 상한 100개, `CreateTrip.openFor` 추가국 폴백 보강.
  3. `renderGlobeLod()` 단일 충돌 배열 통합·도시 4방향(`right→bottom→top→left`) 배치·좌하단 여행정령 영역 회피로 국가명·도시명 겹침 제거.
  4. `world-map.js`의 그린란드(`GL`) 2D 박스 찢어짐(`3766` → `< 900`) 수정 및 `place-locator.js` 폴리곤 확인 국가 우선으로 인접국 Admin-1 오매칭 차단 + 해안선 근접 폴백(1.5칸 이내, 트리폴리·블라디보스토크 실좌표 매칭).
- **검증**: `integrityAssets` 167, `lint-boundaries.cjs` 0위반(546 동작), `check-release.cjs` 통과, 단위 **562/562**, 핵심 브라우저 **5벌**(`visit-map` 1~10번·`travel-essays`·`korea-map-lazy`·`create-trip`·`route-map`) 전체 통과, 단독 `tools-verify.ps1` `PASS-ALL`.

## 112. 세부 지도 자유 팬·하이브리드 상세 지도·GPS/과거 2트랙 발자국·구글 지도 연동 (v3.0.6)

- **범위(실록 211호)**: `tools/add-korea-centroids.cjs`, `tools/build-world-map.cjs`, `js/domain/korea-map-data.js`, `js/domain/world-map.js`, `js/domain/place-locator.js`, `js/domain/travel-places.js`, `js/domain/travel-essays.js`, `api/resolve-map-link.mjs`, `js/presentation/visit-leaflet-map.js`, `js/presentation/visit-map-stage.js`, `js/presentation/visit-map-ui.js`, `js/presentation/quick-visit-ui.js`, `js/presentation/essay-editor-ui.js`, `css/visit-map.css`, `index.html`, `sw.js`, `privacy.html`, `package.json`, `tests/place-locator.test.mjs`, `tests/world-map.test.mjs`, `tests/visit-map.browser.cjs`.
- **핵심 변경**:
  1. 모든 2D 세부 지도의 `1×` 자유 팬(가장자리 오버스크롤), 포인터·핀치 중심 줌, 더블클릭 확대, 도서·광역 국가 본토 우선 프레이밍 및 퀵 점프 칩(`FLAT_PRESETS`), 조작 버튼 `.vm-stage-bar` 비중첩 재배치.
  2. Natural Earth 50m 기반 정밀 세계 지도(228KB, `0.01°` 투영, 1.8× 확대 시 15° 경위선)와 내장 Leaflet(OpenStreetMap) 2층 상세 실지도 전환(오프라인 안전 안내 및 복귀) 하이브리드 구조 완성.
  3. 국내 17개 시·도·250개 시·군·구 대표 위경도 보강 + `PlaceLocator`(기기 내 1회성 GPS 역매칭·대마도 해외 구분·구글 지도 URL 파싱·아웃바운드 열기/길찾기) + SSRF 화이트리스트 Vercel API(`api/resolve-map-link.mjs`).
  4. 발자국 남기기 2트랙(지금 여기 GPS + `저장 후 에세이 쓰기` / 과거 여행 구글 지도 링크·`날짜 / 연·월만`), `EssayEditorUI.openFromVisit` 공개 export 누락 수정.
- **검증**: `integrityAssets` 167, `lint-boundaries.cjs` 0위반(546 동작), `check-release.cjs` 통과, 단위 **560/560**, 핵심 브라우저 **8벌 전체 통과**(신규 `visit-map.browser.cjs` 9번 포함), 단독 `tools-verify.ps1` `PASS-ALL`.

## 111. 해외 13개국 행정구역 폴리곤·지구본 LOD·발자국 아카이브 정체화·레벨 밸런스 (v3.0.5)

- **범위(실록 210호)**: `tools/build-world-subregions.cjs`, `js/domain/world-subregions-data.js`, `js/domain/world-subregions-paths.js`, `js/presentation/world-subregions-loader.js`, `js/domain/travel-places.js`, `js/domain/travel-level.js`, `js/presentation/visit-map-stage.js`, `js/presentation/visit-map-ui.js`, `js/presentation/quick-visit-ui.js`, `js/presentation/travel-level-ui.js`, `css/visit-map.css`, `css/home.css`, `index.html`, `sw.js`, 관련 테스트 6종.
- **핵심 변경**:
  1. 해외 주요 13개국 283개 실제 행정구역 경계를 무의존성 오프라인 정적 번들(메타 48KB, 경로 91KB 지연 로드)로 구축하고 지구본→나라 세부 지도→상세의 대칭 구조를 완성.
  2. 지구본 배율별 LOD(나라명·도시 점·원탭 세부 지도 칩)와 국내 2D 지도 줌·팬·자동 시·도 진입 추가.
  3. '10초 기록'을 '발자국 남기기'로 다듬어 저장 위치 안내, 진행 중 여행 원탭 연결, 홈 저장 직후 확인 줄, 여행 레벨 XP 연동을 완성.
  4. 기능 테스트 잔여 항목(F10 예정 여행 레벨 과다 지급, T2 320px 폴백 글꼴 헤더 겹침, T1 손상 캐시 복구 폴백)을 일괄 해결.
- **검증**: 신규 `world-subregions.test.mjs`, `travel-level.test.mjs`, `hub-journal.browser.cjs`, `visit-map.browser.cjs`, `header-hub.browser.cjs`, `index-static.test.mjs` 및 전체 품질 게이트 통과.

## 110. 해외 방문 지도 3D 정사영 지구본 및 10초 기록 피드백·초점 연동 (v3.0.4)

- **범위(실록 209호)**: `js/domain/world-map.js`, `js/domain/travel-places.js`, `js/presentation/visit-map-stage.js`, `js/presentation/visit-map-ui.js`, `js/presentation/quick-visit-ui.js`, `css/visit-map.css`, `tests/world-map.test.mjs`, `tests/travel-places.test.mjs`, `tests/visit-map.browser.cjs`.
- **핵심 변경**:
  1. 해외 방문 지도를 외부 의존성 0의 3D 정사영 지구본으로 전환해 좁은 모바일 카드 안에서 미주~동아시아~유럽을 360° 드래그·핀치·휠·44px 버튼·권역 칩·키보드로 모두 탐색할 수 있게 함.
  2. 2D `WorldMap` API는 그대로 유지해 엽서 그림(`postcard-art.js`)과 기존 도메인 테스트를 깨지 않음.
  3. 10초 방문 기록 미선택 제출 시 인라인 `#qv-feedback`·`aria-invalid`·포커스 이동 및 검색어 단일 일치 자동 저장을 추가하고, 지도 창에서 저장 시 해당 탭/시도/지구본 위치로 초점 이동 + `.vm-just-saved` 확인 배너를 제공(홈 독에서 여는 기존 흐름 보존).
  4. `CITY_ALIASES`와 1~2글자 영문 단어 경계 매칭으로 `LA` 검색 오매칭을 제거하고, `country:KR` 하위 커스텀 국내 지역의 `sidoId` 자동 추론과 `(+N)` 요약을 추가.
- **검증**: 36개 시점 3D 정사영 좌표 범위·미주 표시·대척점 숨김, `LA` 검색·`강원 주문진` `sidoId`, 지구본 드래그/미주 칩/44px 줌/나라 클릭 상세, 10초 기록 인라인 검증/자동 일치/해외→국내 전환 회귀 테스트를 추가해 전체 품질 게이트(`lint-boundaries`, `check-release`, 단위, 브라우저, `upgrade-check`, `tools-verify.ps1`)를 통과.

## 109. 예산과 가진 돈의 분리, 여행 통화 일원화, 입력·링크·바우처 정비 (v3.0.3)

- **범위(실록 208호)**: `currency-wallets.js`·`budget-ui.js`·`budget-pacing.js`·`expense-analytics.js`·`expense-editor.js`·`expense-split-ui.js`·`expenses-tab.js`·`exchange-ui.js`·`hub-view.js`·`today-view.js`·`plan-timeline.js`·`travel-story.js`, `create-trip-ui.js`·`destination-search.js`, `share-link.js`·`trip-transfer-ui.js`·`mobile-navigation.js`·`received-link-ui.js`·`main.js`, `voucher-parser.js`·`voucher-import-ui.js`, `css/companion-refresh.css`·`css/home.css`·`css/trip-tabs.css`.
- **예산과 초기 자산의 분리**: `budgetInWon(trip)`은 외화 여행에 예산만 있고 `initialBalances[base]`가 없으면 원화 지갑을 예산에서 시작(`fromBudget: true`)하고 환전 전 외화 지갑은 `unfunded: true`로 표기한다. `v3.0.2` 이전의 외화 현금 예산 여행은 `budgetAsCash(trip)`로 찾아 안내만 띄우며, 사용자가 `moveBudgetToWon`(Undo 지원) 또는 `fundsConfirmed: true`를 고른다.
- **여행 통화 단일 기준**: `baseOf(trip)`·`expenseIn(expense, base, rate)`·`formatAmount`로 가계부·페이싱·사용내역 통계·여행 이야기·정산·홈·오늘·시간표를 맞추고, 외화 여행에는 `≈ ₩...`를 병기한다. 다른 통화 지갑 결제는 `krwAmt / walletRate`로 환산해 뺀다.
- **입력 검증과 기본값**: `create-trip-ui.js`의 `whatIsWrong`은 반쪽 날짜·730일 초과·하루 여행 시각 역전·잘못된 예산을 `aria-invalid`와 초점으로 알린다. `openCreateTripModal`의 출발일 기본값은 종료일과 똑같이 비워 둔다. `expense-editor.js`는 사용자가 지갑을 직접 고른 뒤에만(`state.sourcePicked`) 유지한다.
- **링크와 바우처**: `share-link.js`는 손대지 않은 기본 준비물을 `starterList: true`로 생략·복원한다. `mobile-navigation.js`는 `stAppNavigation` 마커가 없는 `#share=`·`#invite=` 이동을 뒤로가기 대신 `ReceivedLink.openAddress()`로 넘긴다. `voucher-parser.js`는 `AM/PM`·한국어 시간 접두를 24시간으로 해석하고 애매한 시각과 예약 아닌 문장을 구분한다.
- **남은 것**: 환율 계산기 통합(`expenses-tab.js`·`field-tools-ui.js`), 에세이 사진 자리 변경, 실기기(iOS Safari·카카오톡 인앱·실제 Gemini 키) 확인.

## 108. 이름을 읽는 한 곳, 되돌릴 수 있는 순서, 이어 쓰는 네 창 (v3.0.2)

- **범위(실록 207호)**: `country-catalog.js`·`place-coords.js`(이름 찾기), `emergency-contacts.js`·`companion-modals-ui.js`(SOS), `trip-cities.js`·`trip-zone.js`·`day-conditions.js`·`travel-places.js`(여행의 나라를 먼저 보기), `live-itinerary-ui.js`·`spot-cards.js`·`spot-realignment-ui.js`(순서와 시간), `draft-recovery.js`와 네 창.
- **글에서 나라·도시 찾기**: `CountryCatalog.resolveCanonicalCountry(글)`은 글에 적힌 나라를 모두(`all`) 돌려준다. 여행에 정해 둔 나라가 있으면 `resolvePlace(이름, 나라들)`을 쓴다. 여행의 두 나라에 있는 이름이면 `shared`가 참이다. 새 코드에서 글자가 들어 있는지로 나라를 찾지 않는다.
- **목록에 없는 나라**: 이름 그대로 보관하고(`customCountry`), 비슷한 이름의 도시로 바꾸지 않는다. 자료가 없는 나라(`UNLISTED`)를 새로 싣게 되면 통화·긴급번호·자리를 함께 넣고 목록에서 뺀다.
- **일정을 바꾸는 길은 하나다**: 순서·시간·넣기·빼기는 모두 `commitLiveSchedule`로 저장하고 `LiveItineraryUI.offerUndo(글)`로 되돌리기를 건넨다. 도구 줄의 되돌리기를 쓰면 막대는 사라진다.
- **쓰던 글 되살리기를 붙이는 법**: `DraftRecovery.define(종류, {modal, label, read, restore})`. `read`는 되살릴 것을 모두 돌려주고 비었으면 null이다. `restore`는 그 여행·일정·거점이 없거나 열 수 없으면 false를 돌려준다(글은 파일로 내려받게 된다). 닫기 전에 묻는 기준은 `DraftRecovery.changed(종류)`를 함께 쓴다. 창마다 따로 재지 않는다.
- **검사에서 기다리기**: 저장소·캐시·보관소를 묻는 조건은 `tests/helpers/until.cjs`의 `until(page, 물음, 값)`을 쓴다. `waitForFunction`에는 바로 답하는 조건만 넣는다(`index-static.test.mjs`).
- **일부러 남긴 것**: 이미 다른 나라로 저장된 여행은 저절로 고치지 않는다. 앱은 그 나라를 사용자가 골랐는지 알 수 없다. 여행 정보에서 나라를 다시 고르면 된다. '센트럴'·'차이나타운'처럼 시간대가 여럿인 나라의 동네 이름은 시간대를 모르는 것으로 둔다.
- **확인하지 못한 것**: 실제 휴대폰에서 앱이 꺼진 뒤의 되살리기는 보지 못했다. 브라우저에서 저장 처리 없이 창을 없애고 다시 여는 것으로 확인했다.

## 107. 여행 일지로 다시 그린 화면 (v3.0.1)

- **범위(실록 206호)**: 작업 지시서와 시안 넷을 바탕으로 홈, 여행 바와 다섯 탭, 60여 개 창, 여행 엽서, 인쇄 화면을 다시 그렸다. 저장 형식은 바꾸지 않았다. 지시서는 v3.0.0이라고 적었지만 그 번호는 「강릉 가는 길」로 이미 나가 있어 v3.0.1이다.
- **스타일의 자리**: 색은 `app-theme.css`(지도 색은 `visit-map.css`)에만 적고 검사가 지킨다. 홈은 `home.css`, 여행 바·오늘 탭·일정 카드는 `trip-day.css`, 일정 탭의 시간표·지도는 `trip-plan.css`, 지출·기록·준비·동행은 `trip-tabs.css`, 창의 틀과 공용 부품은 `sheets.css`, 창마다의 모양은 `windows.css`다. 새 화면은 `.ui-*`·`.spirit-chip`·`.companion-button`을 먼저 쓰고, 그 화면에만 있는 것을 자기 파일에 적는다.
- **배치의 규칙**: 카드 하나에 한 가지 일만 둔다. 카드 안에 상자를 겹치지 않고 줄로 나눈다. 짙은 단추는 화면마다 하나다. 펼치는 칸은 `.ui-more`(더하기 표시)이거나 아래 화살표다.
- **시안과 검사가 부딪친 곳**: 지시서의 글과 시안을 따르고, 옛 배치를 재던 검사만 고쳤다. 다섯 탭이 화면 아래에서 위로 올라갔고, 휴대폰의 여행 바와 홈 머리는 두 줄이며, 날짜 고르기와 완료 단추의 자리가 바뀌었다. `tools-verify.ps1`의 360px 검사도 여행 카드를 `div`로 찾다가 0장으로 세어, 지시서의 이름인 `.trip-st-card`로 찾게 했다. 넘침·44px·11px·대비를 재는 기준은 낮추지 않았다. 지시서는 여행 화면에서 앱 머리를 말하지 않지만 `header-hub` 검사가 요구해 남겼다.
- **쓰지 않은 시안**: 넷째 시안의 프로필·종 모양 알림·통합 검색·요정은 넣지 않았다. 지시서의 글에 없고, 이 앱에는 로그인도 받을 알림도 없어 눌러도 할 일이 없는 단추가 된다.
- **세계 지도**: `world-map.js`는 받아 온 자료가 아니라 약 10km까지 어림해 그린 그림이다. 앱이 아는 도시가 모두 제 나라 안이나 바로 곁에 오는지 검사한다. 정확한 국경이 필요하면 공개 자료(Natural Earth)를 내려받아 이 파일만 바꾸면 된다.
- **다시 그리지 않는 칸**: 글을 치는 칸은 창을 열 때만 만든다. 목록·개수·단추만 다시 그린다(`quick-visit-ui.js`·`visit-map-ui.js`·`essay-ui.js`·`essay-editor-ui.js`·`destination-search.js`).
- **버리기 전에 묻기**: 쓰던 글이 있는 창은 `ModalRules.define`의 `dirty`를 적는다. 10초 기록·예약 확인서·API 키가 이번에 들어왔다.
- **걷어낸 것**: 아이콘 글꼴(`vendor/fontawesome`), 어두운 판 예외 목록과 옛 색 다리(밝은 테마에 남는 어두운 판이 없다), `toggleTheme`, 숨어 있던 머리 단추. 필요하면 태그 `v3.0.0`에서 꺼낼 수 있다.
- **그대로 둔 것**: `utilities.css`는 옛 화면의 이름이 아직 쓰고 있어 남겼다. 저장된 이모지(`typeIcon`·`coverEmoji`)는 예전 버전과 공유 사본이 읽는 값이라 바꾸지 않고 `saved-marks.js`가 그릴 때만 옮긴다. 자세한 분류의 일정을 분류를 바꾸지 않고 저장하면 표시가 큰 분류로 바뀌는 것도 그대로다.
- **남은 것**: 나라 찾기에서 '마운트쿡'은 보츠와나로, '파리디즈니랜드'는 홍콩으로 읽힌다. '이란'은 대만의 도시 이름이기도 해 모르는 나라 목록에 넣지 못했다.
- **확인하지 못한 것**: 실제 휴대폰, 아이폰 사파리, 카카오톡 안의 화면, 실제 Gemini의 답으로는 보지 못했다.

## 106. 국내 여행과 예시 일정 (v3.0.0)

- **범위(실록 205호)**: 새 파일 `trip-starter.js`(예시 일정·첫 준비물·비행 시간 표)와 `transit-kind.js`(탈것 가리기), `trip-cities.js`의 `isHome`, 화면 파일 열한 개. `create-trip-ui.js`는 약 1,300줄에서 830줄이 됐다.
- **국내인지 묻는 법**: 화면은 `TripCities.isHome(trip)`만 쓴다. 나라가 섞인 여행은 국내가 아니다. 예시 일정은 하루마다 그 거점의 나라로 정하므로, 부산에서 후쿠오카로 가면 부산의 날에는 공항 수속이 없다.
- **예시 일정의 규칙**: 하루 안의 시각은 늘 앞에서 뒤로 간다. 들어맞지 않는 단계는 버리지 않고 다음 일정의 메모에 날짜와 함께 접는다(`fitBefore`). 한국 시각으로 적는 일정의 메모 머리말은 `trip-zone.js`가 읽으므로 바꾸지 않는다. 어림한 시각은 30분 단위다(AI 초안 검사의 규칙).
- **탈것**: 화면은 `TransitKind.of(제목, 메모)`에 묻는다. 새 말은 `RULES` 한 곳에 더하고, 모르면 빈 글이다.
- **추천 코스**: `TripActions.applyCourse()`. 날과 날짜의 ID를 지키고 일정만 바꾼다. 코스를 가진 여행지 묶음을 더하면 `getGoldenItinerary(날 수)`만 있으면 된다. 지금은 단추와 문구가 운남 하나에 맞춰 있다.
- **그대로 둔 것**: 이미 만든 국내 여행의 예시 일정과 준비물은 바꾸지 않는다. 사람이 고쳤을 수 있다. 관광 안내나 의료 상담 같은 국내 전화번호는 공식 자료로 확인하지 못해 넣지 않았다.
- **확인하지 못한 것**: 세 시간이라는 이동 시간은 어림이다. 실제 휴대폰과 실제 Gemini의 답으로는 보지 못했다.

## 105. 그날의 나라로 여는 여행 도구 (v2.9.9)

- **범위(실록 204호)**: `trip-cities.js`의 `countryOfDay`·`abroad`·`stay`, 새 파일 `phrasebook.js`·`phrasebook-ui.js`·`chat-prompt.js`, 계산기만 남은 `field-tools-ui.js`, 공개 문서 세 쪽.
- **말을 더하는 법**: `phrasebook.js`의 `LANGS`·`PHRASES`·`TAXI`에 같은 상황 13개를 모두 적고 `COUNTRY_LANG`에 나라를 잇는다. 빠지면 `phrasebook.test.mjs`가 알린다. 약국·병원·경찰에서 쓰는 말은 SOS 카드에만 둔다.
- **AI 비서가 보내는 것**: `chat-prompt.js`만 정한다. 여기에 하나를 더하면 앱 안의 안내, `privacy.html`, 창 아래의 한 줄을 함께 고친다. 대화는 저장하지 않는다.
- **공개 문서**: `privacy.html`의 표와 목록은 앱 안의 안내와 글자까지 같아야 한다(`index-static.test.mjs`).
- **옛 통화**: 나라의 통화가 바뀌어도 `CURRENCY_INFO`에서 옛 통화를 지우지 않는다. 이미 적은 지출이 계산되지 않는다.
- **확인하지 못한 것**: 새 문장은 원어민의 확인을 받지 않았다. 소리는 기기의 음성에 달려 있어 실제 휴대폰에서 들어 보지 못했다. 키가 없어 실제 Gemini의 답은 보지 못하고, 보내는 글과 화면만 확인했다.

## 104. 공관 번호와 가는 곳에 맞는 준비물 (v2.9.8)

- **범위(실록 203호)**: 긴급번호 표의 `MISSIONS`, SOS 카드, 도시 안내, 여행지 안내의 `starterChecklist(trip)`, 준비물의 시점별 보기.
- **공관 번호를 더하는 법**: `https://www.mofa.go.kr/<공관>-ko/index.do` 첫 화면에서 대표전화와 근무시간 밖 긴급전화를 확인해 `MISSIONS`에 넣고 `MISSIONS_SOURCE.checkedAt`을 고친다. 공관이 여럿인 나라는 이름에 도시를 적는다.
- **준비물**: 여행지 안내에 `starterChecklist`가 있으면 그것을, 없으면 공통 준비물을 넣는다. 이미 만든 여행의 준비물은 바꾸지 않는다.
- **확인하지 못한 것**: 실제로 전화를 걸어 보지는 않았다. 나라별 황열병 증명서 요구는 자주 바뀌어 '필요한 지역인지 확인'으로만 적었다. 실제 휴대폰과 아이폰 사파리에서는 보지 못했다.

## 103. 페소 카드 환율과 기본 환율 (v2.9.7)

- **범위(실록 202호)**: `CurrencyWallets.getRate`의 페소 규칙, 환율 관리 창, 여행 보고서, 기본 환율.
- **순서**: 적어 둔 카드 환율(`ARS_MEP`, 스위치가 켜졌을 때) → 직접 고친 환율 → 실시간 → 기본값. 다른 나라의 특수 환율도 짐작한 배율로 넣지 않는다.
- **근거**: 2026-12-25 아르헨티나 언론의 마감 시세(공식 1,655, MEP 1,656~1,665페소). 격차가 다시 벌어지면 사용자가 카드 환율을 적으면 된다. 저절로 받아 오게 하려면 새 외부 서비스를 정해야 한다.
- **저장된 지출**: v2.9.6까지 적은 페소 지출의 원화 금액은 그대로 남아 있다. 환율 관리의 단추로 사용자가 고친다.
- **확인하지 못한 것**: 실제 카드 청구 환율, 실제 휴대폰, 아이폰 사파리, 카카오톡 안 브라우저.

## 102. 날씨·고도 안내의 나라와 달 (v2.9.6)

- **범위(실록 201호)**: 계획 탭 일정표와 오늘 탭의 고도·날씨·옷차림 안내, 받은 여행 파일 검사.
- **자료**: `js/domain/day-conditions.js` 한 곳이다. 줄을 더할 때 나라(`in`)를 꼭 적고, 한 해 내내 맞지 않으면 달(`months`)을 적는다. 실시간 날씨가 아니라 일반 안내다.
- **받은 파일 점검**: 여행·하루·일정·지출·환전·준비물의 45개 칸에 숫자·묶음·목록·참거짓·빈 값을 넣은 225가지로 탭과 편집 창을 열었다. 멈추거나 오류가 난 것은 없었고, 글자가 깨진 두 칸만 막았다.
- **하지 않은 것**: 남미 밖 여행지의 안내를 새로 지어 넣지 않았다. 나라별 기후 자료를 넣으려면 출처부터 정한다.
- **확인하지 못한 것**: 실제 휴대폰, 아이폰 사파리, 카카오톡 안 브라우저.

## 101. 테스트 보고서(2026-12-26) 점검 (v2.9.5)

- **범위(실록 200호)**: v2.9.3 테스트 보고서를 점검하면서 찾은 것. 보고서의 작은 화면 항목은 v2.9.4(실록 199호)가 고쳤다.
- **지운 여행의 창**: `PlanBlocks`가 창을 연 여행 ID를 기억하고, `switchView('hub')`가 창을 닫는다. 여행 전체를 덮는 창을 새로 만들면 같은 두 가지를 지킨다.
- **시각 규칙**: `LiveItinerary.settleTime(값, {crosses})`이 저장할 모양을 정한다. 시각을 손으로 적는 창을 새로 만들면 이 함수를 쓴다. 이미 저장된 역순 시각은 고치지 않으며, 겹침 경고로 드러난다.
- **알림 자리**: 맨 위가 기본이고, 맨 위 창의 제목 줄과 겹칠 때만 `placeToast`가 그 아래로 내린다.
- **보고서와 다른 점**: 여행 만들기는 도착·출발 시각을 하나씩만 받아 역순 검사가 필요 없다. 붙여넣은 글은 예전에도 밤을 넘기는 시각을 알아보았다.
- **확인하지 못한 것**: 실제 휴대폰, 아이폰 사파리, 카카오톡 안 브라우저.

## 100. 첫 화면 밖의 이모지를 선 아이콘으로 (v2.9.2)

- **범위(실록 197호)**: v2.9.1에서 남긴 이모지 전부. 지출 분류, 일정 종류, 이동 수단, 날씨·고도 안내, 준비물 분류, 설정, 만들기와 AI 초안, 알림 문구.
- **고친 방향**: 이모지→아이콘 표를 `presentation/travel-spirit.js` 한 곳에 두고 여러 함수가 함께 쓴다. `spotIconHtml(일정)`, `catIconHtml(분류)`, `labelHtml('📄 서류')`, `emblemHtml(국기나 표지)`, 마크업의 `data-spirit-icon` 자리. 알림은 `showToast`가 맨 앞 표시만 떼어 그리고 나머지는 글자로 넣는다.
- **저장된 값**: 바뀌지 않는다. 예전 버전과 백업, 받은 링크가 그대로 통한다.
- **표에 없는 이모지**: 그대로 글자로 보인다. 여행자가 적은 것일 수 있기 때문이다. 앱 코드가 표에 없는 이모지를 쓰면 단위 검사가 실패한다.
- **남긴 이모지**: 국기, 이미 저장된 일정 제목(예: 예전에 바우처로 넣은 '🏨 …'), 나라를 모르는 엽서 그림의 지구, 인쇄용 이야기 표지의 여행 표지, 버전 기록의 옛 글.
- **대비**: 도넛 가운데 글자를 테마 색으로 바꾸고, 대비 검사가 SVG 글자의 `fill`을 재게 했다.
- **확인하지 못한 것**: 실제 휴대폰, 아이폰 사파리, 카카오톡 안 브라우저. 홈 화면에 설치한 앱 아이콘은 예전 그림 그대로다.

## 99. 첫 화면을 여행정령이 안내하기 (v2.9.1)

- **범위(실록 196호)**: 첫 화면의 인상과 단추 위계, 곰 캐릭터의 쓰임, 이모지, 보조 문구의 대비.
- **고친 방향**: 그림·아이콘·움직임을 `presentation/travel-spirit.js`(`SulsulTravel.TravelSpirit`)와 `css/travel-spirit.css`에 모았다. 다른 화면은 `iconHtml(이름)`·`poseHtml(이름)`만 부른다. 색은 테마 변수를 그대로 쓰고, 새 색은 말풍선 테두리의 하늘색과 핀의 복숭아색뿐이다.
- **기능과 잇기**: 첫 화면의 말풍선이 예제를 여는 단추다. 방문 지도와 10초 기록의 정령은 그 단추 곁에 있다.
- **저장된 값**: 여행 레벨·장소 종류·에세이 공개 표시의 이모지는 도메인 값으로 남아 있다. 화면만 이름으로 아이콘을 고른다. 저장 자료는 바뀌지 않는다.
- **알아 둘 동작**: 정령 그림은 받은 시안에서 오린 것이라 네 포즈의 얼굴 표정이 같다. 눈이 웃는 모양으로 감겨 있어 깜빡임은 넣지 않았다. 홈 화면에 설치한 앱 아이콘은 예전 그림 그대로다. 바꾸면 이미 설치한 사람의 아이콘이 기기에 따라 바뀌거나 그대로 남는다.
- **남은 이모지**: 지출 분류, 일정 종류, 설정, 알림 문구 등 첫 화면 밖의 이모지는 그대로다. 여행의 표지 이모지와 국기는 여행자가 고른 자료라 바꾸지 않는다.
- **쓰지 않게 된 파일**: `icons/sulsul_bear_mascot.png`(602KB)는 저장소에 남아 있지만 앱이 받지 않는다.
- **확인하지 못한 것**: 실제 휴대폰, 아이폰 사파리, 카카오톡 안 브라우저.

## 98. 날마다의 도시를 한곳에서 정하기 (v2.9.0)

- **범위(실록 195호)**: 한 나라의 여러 도시를 도는 여행이 모든 화면에서 나라 이름으로만 보이던 문제와, 그것을 고칠 화면이 없던 문제.
- **고친 방향**: 나라 단위로 나눈 거점(`hubAllocations`)은 그대로 두고, 그 안을 도시로 나누는 일을 `domain/trip-cities.js`(`SulsulTravel.TripCities`)에 모았다. 여행 만들기, 초안 편집, AI 요청과 반영, 큰 계획 편집, 새 창(`presentation/trip-cities-ui.js`)이 모두 이 파일을 쓴다. 저장하는 칸은 새로 늘리지 않았다.
- **저장된 여행**: 열거나 업데이트해도 바뀌지 않는다. '우리의 여정' 아래 안내에서 사람이 정한다. v2.8.9에서 목록이 지워진 여행은 거점에 남은 도시를 되찾아 보인다.
- **알아 둘 동작**: 새 여행의 날짜는 고른 순서대로 고르게 나눈 것일 뿐이다. 오가는 시간이나 볼거리의 많고 적음은 따지지 않는다. 날이 도시보다 적으면 뒤에 고른 도시는 날짜가 없고, 창에 그렇게 보인다. 하루에 도시 하나만 적는다. 큰 계획의 거점 칸에 여러 도시를 적으면 목록에는 모두 담기고, 이미 도시를 정한 날은 첫 도시가 된다.
- **여행 레벨**: 나라 이름을 도시로 세지 않는다(97절의 남은 것). 그래서 도시 수와 점수가 줄 수 있다.
- **확인하지 못한 것**: 실제 휴대폰, 아이폰 사파리, 진짜 AI 응답(시험은 가짜 응답으로 했다).

## 97. 도시의 자리를 한곳에서 정하기 (v2.8.9)

- **범위(실록 194호)**: 새로 만든 여행의 지도가 엉뚱한 곳에서 열리던 문제와 그 뿌리.
- **고친 방향**: 기본 안내, 지도, 노선도, 현장 도구가 저마다 갖고 있던 좌표표와 한국 기본값을 지우고 `domain/place-coords.js`(`SulsulTravel.PlaceCoords`)에 모았다. 140여 나라의 1,303곳을 소수점 둘째 자리(약 1km)까지 적었다. 안내 자료(`pack-default.js`)에는 볼거리와 먹거리만 남는다.
- **더한 자료**: 여행에 `placePins`(`{도시: [위도, 경도]}`)가 생긴다. 없어도 되는 칸이다. 사본과 함께 가고, 고친 계획을 받을 때는 내가 정한 위치가 먼저다.
- **저장된 여행**: 도시 목록에 안내 자료의 9곳이 모두 들어 있는 여행만 바로잡는다. 여행하는 나라의 도시와 하루에 적힌 도시를 남긴다. 사람이 일부러 고른 목록은 건드리지 않는다.
- **알아 둘 동작**: 자리는 도시 한가운데다. 일정 하나하나의 자리를 찾아 주지는 않는다. 같은 이름의 도시가 여러 나라에 있으면 여행의 나라로 가르고, 가르지 못하면 모른다고 한다. 지도 그림은 인터넷이 있어야 나온다.
- **확인하지 못한 것**: 실제 휴대폰, 아이폰 사파리. 견줄 자료가 없던 16곳(펑후·신주·홉스골·차강소브라가·푸켓·클락·팍세·콜사이호수·송쿨·알라아르차·싱벨리어·산크리스토발·벨마르·바뇨스·엘툰코·와히바사막)의 좌표는 손으로 적은 그대로다.
- **남은 것**: 여행 레벨은 하루에 적힌 도시를 세므로 나라 이름을 도시로 셀 수 있다.

## 96. 구조 점검과 화면에서 드러난 문제 고치기 (v2.8.8)

- **범위(실록 193호)**: `app-review-v2.8.7-2026-12-25.md`의 2~6장을 모두 고쳤다. 검토 문서는 네 번에 나눠 내기를 권했지만, 사용자가 구조 점검과 개선을 함께 요청해 한 판에 담았다.
- **구조를 잰 결과**: 앱 파일 108개에서 도메인이 화면을 부르는 곳은 없었다. 파일 31개가 서로를 부르는 고리가 하나 있으나, 이름을 부를 때 찾으므로 불러오는 순서 문제는 없다. 이번에 찾은 문제 가운데 층 구조 때문에 생긴 것은 없어 `main.js`와 창 구조는 다시 나누지 않았다.
- **고친 방향**: 여러 곳이 따로 정하던 사실을 한곳으로 모았다. 시간대는 `TripZone`, 사본의 기준은 `ShareBase`, 여행지 찾기는 `DestinationSearch`, 밝은 테마의 글자색은 `--tone-*` 변수다.
- **더한 자료**: `shareSource`가 보낸 사람마다 기준을 갖는다. 일정에 `address`가 생긴다. 모두 없어도 되는 칸이다. v2.8.7에서 받은 여행의 기준에는 누가 보냈는지 적혀 있지 않다. 그래서 새 판을 처음 한 번 받을 때는 바뀐 곳을 모두 '확인이 필요한 곳'으로 보이고 미리 골라 두지 않는다. 반영한 뒤부터는 보낸 사람의 기준으로 견준다.
- **알아 둘 동작**: 지출·순간·캡슐의 날짜와 시각은 여전히 휴대폰 시계를 따른다. 순간을 일정에 미리 연결하는 것은 그날 일정이 오늘일 때뿐이다. 이미 만든 여행의 '한국과 시차 없음' 메모는 고치지 않고, 앱이 넣은 문구로 확인될 때만 시차 계산에서 뺀다.
- **확인하지 못한 것**: 실제 휴대폰, 아이폰 사파리, 카카오톡 안의 브라우저. '기본 브라우저로 열기'는 카카오톡이 받는 주소를 쓰지만 실제 카카오톡에서 눌러 보지 못했다. 듣지 않으면 바로 아래의 '링크 복사'를 쓴다.
- **남은 것**: 사람마다 다른 비율로 나누기와 '보냈음' 표시.

## 95. 동행과 이어지는 계획 (v2.8.7)

- **범위(실록 192호)**: 검토 문서(`planning-essay-sharing-review-v2.8.2-2026-12-24.md`)의 5단계(16·17번)다. 설계는 `companion-plan-design-v2.8.7-2026-12-25.md`에 있다. 규칙은 `js/domain/`의 `trip-update`·`expense-split`, 화면은 `js/presentation/`의 `share-update-ui`·`expense-split-ui`다.
- **더한 자료**: 여행에 `shareSource`(처음 만든 여행의 ID, 받은 사본의 ID들, 견줄 기준)와 `splitPeople`·`splitSelfId`, 지출에 `paidBy`·`sharedWith`가 생긴다. 모두 없어도 되는 칸이라 저장 구조의 판 번호는 올리지 않았다. 켜지 않은 지출과 받은 적 없는 여행에는 아무 칸도 생기지 않는다.
- **보내지 않는 것**: `shareSource`와 `splitSelfId`는 사본에 넣지 않는다. 사본에는 처음 만든 여행의 ID, 고친 일정의 ID, 메모를 뺐다는 표시만 더한다. 사본의 판 번호는 1 그대로이고 v2.8.6 이하도 새 사본을 연다.
- **같은 여행 찾기**: 처음 만든 여행의 ID로 찾는다. v2.8.6 이하에서 받은 여행은 그 ID가 없어 일정 ID가 절반 이상 겹치면 같은 여행으로 본다. 이때는 내가 고친 곳을 구별하지 못한다고 알린다.
- **알아 둘 동작**: 고르지 않고 반영한 곳은 보낸 쪽이 다시 고칠 때까지 묻지 않는다. 같은 링크를 다시 열면 비교 창이 아니라 여행이 열린다. 동행이 반영하지 않고 둔 곳은 돌려받을 때 '동행이 고친 곳'으로 보인다.
- **남은 것**: 똑같이 나누기만 된다. 사람마다 다른 비율, 보낸 돈을 '보냈음'으로 적기는 넣지 않았다. 실제 휴대폰 두 대로 주고받아 보지 못했다.

## 94. 빠른 계획 입력 (v2.8.6)

- **범위(실록 191호)**: 검토 문서(`planning-essay-sharing-review-v2.8.2-2026-12-24.md`)의 4단계(5·6·7·8·9번)다. 규칙은 `js/domain/`의 `itinerary-lines`·`schedule-overlap`·`trip-calendar`, 화면은 `js/presentation/`의 `itinerary-paste-ui`·`trip-calendar-ui`다. 저장 구조와 여행 파일 형식은 바꾸지 않았다.
- **묶음 넣기**: `LiveItinerary`의 `batch`가 `insert`만으로 된 묶음을 받는다. 하나라도 틀리면 아무것도 바꾸지 않고, 변경 이력에는 한 건으로 남는다. `insert`와 `update`를 섞을 수는 없다. 자리 `time`(시간순)은 화면이 아니라 이 모듈이 정한다.
- **시간대 표**: 나라 코드별 표준 시간대와, 시간대가 여럿인 나라의 도시 표를 직접 적었다. 검사가 Node의 `Intl` 자료와 나라 목록을 견준다. 나라나 도시를 더하면 이 검사가 빠진 곳을 알린다. 표준 자료의 시간대 이름이 바뀌어도 실패할 수 있다.
- **시작 고르기**: `planSource`는 빈 일정 `manual`, AI `ai_pending`, 예시 `local_draft`로 예전 값을 그대로 쓴다.
- **남은 것**: 같은 일정을 다시 넣었을 때 달력 앱이 고치는지 새로 만드는지는 앱마다 다르고 실제 휴대폰에서 확인하지 못했다. 시작 시각만 적힌 일정은 달력에 길이 없는 일정으로 들어간다.

## 93. 여행 기록이 에세이가 되는 길 (v2.8.5)

- **범위(실록 190호)**: 검토 문서(`planning-essay-sharing-review-v2.8.2-2026-12-24.md`)의 3단계(10·11·12·13번)다. 새 파일은 `js/domain/essay-source.js`(기록을 모으고 엮기), `js/presentation/trip-essays.js`(고르는 창, 이 여행의 에세이)다. 저장 구조와 여행 파일 형식은 바꾸지 않았다.
- **기록의 출처는 하나**: `TravelRecords.list(trip,{textMode:'approved'})`다. 옮기기만 따로 읽지 않는다. 일정에 없는 날짜의 순간도 제자리에 나온다.
- **한도**: 사진 6장, 본문 20,000자는 에세이의 한도 그대로다. 넘으면 담기 전에 이유를 알린다. 약 180KB가 넘는 사진만 긴 변 960px로 줄인다.
- **읽기 전용 접근**: `EssayStore.read(pick)`는 문서를 복사하지 않고 넘긴다. 목록과 찾기처럼 자주 부르는 곳에서만 쓰고 받은 값을 고치지 않는다.
- **여행 이야기**: `TravelStory.build`에 `essays`(후보)와 `essayIds`(고른 것)를 준다. 에세이는 지출 부록 앞의 한 장으로 들어가고 기록 수와 출처 목록에는 넣지 않는다.
- **남은 것**: 문단 사이의 사진 배치는 저장 구조를 바꿔야 한다. 홈의 에세이 버튼 자리는 그대로다(찾기로 갈 수 있다). 실제 휴대폰의 공유 창은 확인하지 못했다.

## 92. 앱 없는 동행에게 일정 보내기와 짧은 링크 (v2.8.4)

- **범위(실록 189호)**: 검토 문서(`planning-essay-sharing-review-v2.8.2-2026-12-24.md`)의 2단계(14·15·18번)다. 새 파일은 `js/domain/trip-text.js`(글 만들기), `js/domain/share-link.js`(링크 담기·꺼내기), `js/presentation/trip-text-ui.js`(보내는 창), `og-image.jpg`다. 저장 구조와 여행 파일 형식은 바꾸지 않았다.
- **글에 담는 것**: 날짜·시간·장소만 기본이다. 메모·팁·숙소와 비용은 고를 때만 넣고 보낼 글을 그대로 보여 준다. 유효한 일정의 기준은 화면과 같은 `LiveItinerary.active`다.
- **링크 두 형식**: `#share=` 뒤가 `Z.`로 시작하고 `.e`로 끝나면 deflate, 아니면 LZString이다. 초기 base64도 계속 읽는다. 새 형식을 더할 때도 옛 링크를 여는 시험(`trip-text-link.test.mjs`)을 지킨다.
- **앱 소개(og)**: 주소의 `#` 뒤는 서버로 가지 않으므로 메신저 미리 보기에 여행 내용이 나올 수 없다. 그림은 `tools/build-public.cjs`의 배포 목록에 있고 앱을 여는 데 쓰지 않아 미리 저장하지 않는다.
- **남은 것**: 예제 여행(5일 40곳)은 5,545자에서 2,888자로 줄었지만 한도를 넘어 파일이나 글로 보낸다. 줄인 링크는 압축을 푸는 기능이 있는 브라우저(iOS 16.4 이후)에서 열린다. 실제 휴대폰의 공유 창, 메신저의 링크 자름과 미리 보기는 확인하지 못했다.

## 91. 여행 날짜·공유 표시·지난 일정 다시 쓰기 (v2.8.3)

- **범위(실록 188호)**: 검토 문서(`planning-essay-sharing-review-v2.8.2-2026-12-24.md`)의 1단계다. 새 파일은 `js/domain/trip-dates.js`(계산)와 `js/presentation/trip-dates-ui.js`(묻는 창·되돌리기·안내)다. 저장 구조는 바꾸지 않았고, 여행에 `dateMismatchKept`(그대로 두기로 한 날짜 조합) 하나만 더했다.
- **보내는 사본**: `TripTransfer.create`의 `journals`에 `'shared'`를 더했다. 파일 형식(`schemaVersion` 1)은 그대로라 예전 버전도 읽는다. 공유 표시한 순간은 정해 둔 필드만 담아 다듬기 전 원문과 일정 기록의 연결을 뺀다.
- **새 여행 만들기**: `TripTransfer.planCopy`가 공유 사본과 같은 일정 필드 목록을 쓴다. 새 필드를 더할 때 두 곳을 따로 고치지 않는다.
- **남은 것**: AI가 만든 초안을 받아들일 때 하루 수가 달라지면 새 날의 날짜는 기존 규칙을 따른다. 실제 휴대폰의 공유 창과 메신저에서는 확인하지 못했다.

## 90. 쓰던 글 되살리기 (v2.8.2)

- **범위(실록 187호)**: `js/presentation/draft-recovery.js`를 새로 만들고 일곱 편집 화면이 `define`으로 자기 글을 읽고 채우는 법을 등록한다. `modal-control.js`가 여닫을 때 알리고 `main.js`가 시작 뒤 한 번 묻는다. 여행 자료의 구조와 저장 절차는 바꾸지 않았다.
- **보관 범위**: 글과 선택값만 이 기기에 둔다. 사진, API 키·토큰 입력칸은 담지 않는다. 공유와 백업에도 들어가지 않는다. 30일이 지나면 지운다.
- **남은 것**: 일정 추가·여행 만들기·계획 묶음 편집·환전 창은 등록하지 않았다. 실제 휴대폰에서 운영체제가 앱을 끄는 경우는 확인하지 못했다(창을 강제로 닫는 시험으로 대신했다).

## 89. 기기 설정 테마·작은 글자·뒤로가기 절차 (v2.8.1)

- **범위(실록 186호)**: `settings-ui.js`의 테마(`applySavedTheme`·`resolveTheme`), `index.html` 머리말의 첫 그리기, 11px 규칙, `mobile-navigation.js`의 `goBack`, `ModalRules.closeViewer`. 여행 자료는 바꾸지 않았다.
- **구조**: 창 이름을 아는 곳이 하나 줄었다. `modal-control.js`의 `popstate` 처리기는 뒤로가기 가드가 꺼졌을 때만 쓰는 예비 길이라 그대로 두었다.
- **측정**: 견본 여행의 홈·탭 6개·창 33개·설정 탭 3개에서 11px 미만 글자 102곳 → 0곳(320·390px). 새로 잘린 글자 없음.

## 88. 키보드와 화면 읽기 (v2.8.0)

- **범위(실록 185호)**: 새 파일 `js/presentation/modal-focus.js`, `modal-control.js`의 여닫기, 큰 계획 상세, 되돌리기 막대, `index.html`의 라벨 연결. 저장 자료는 바꾸지 않았다.
- **배치**: 창 제어의 책임을 나눴다. `modal-control.js`는 여닫기와 확인, `modal-focus.js`는 초점과 이름, `mobile-navigation.js`는 여는 순서와 뒤로가기를 맡는다.
- **확인 못 한 것**: 실제 화면 읽기 프로그램(TalkBack·VoiceOver)으로는 들어 보지 않았다. 역할·이름·초점을 브라우저에서 확인했다.

## 87. 지출·장소 찾기 (v2.7.9)

- **범위(실록 184호)**: 순수 함수 `js/domain/record-search.js`(`expenseIndexes`·`findSpots`), 지출 탭의 찾기 칸, 홈의 '찾은 장소', `PlanBlocks.revealSpot`. 저장 자료는 바꾸지 않았다.
- **배치**: 찾기 칸은 지출이 10건을 넘을 때만 보인다. 짧은 목록에서는 자리만 차지한다. 장소 결과는 12곳까지 보이고 나머지 수를 알린다.
- **남긴 것**: 홈 검색은 지출과 기록 글을 찾지 않는다. 장소까지만 요청 범위로 보았다.

## 86. 삭제 되돌리기 (v2.7.8)

- **범위(실록 183호)**: 새 파일 `js/presentation/undo-delete.js`(`SulsulTravel.UndoDelete`)와 지우는 화면 9곳. 저장 형식은 바꾸지 않았다.
- **구조**: 화면은 `offer({message, restore, finalize})`만 부른다. 여행 안 목록은 `TripActions.offerListItem`, 여행은 `UndoDelete.offerTrip`이 맡는다. 지운 자료는 메모리에만 두므로 새 저장소가 없다.
- **휴지통을 두지 않은 까닭**: 지운 여행의 글·사진이 기기에 계속 남으면 '지웠다'는 말과 다르고 저장 공간도 줄지 않는다. 실수로 누른 것을 되살리는 데는 지운 직후면 충분하다고 보았다. 더 뒤에 되살리려면 백업을 쓴다.
- **새로 지우는 화면을 만들 때**: 저장에 성공한 뒤 `offer`를 부르고, 보조 저장소를 치우는 일은 `finalize`에 넣는다.

## 85. 나쁜 연결 대비 (v2.7.7)

- **범위(실록 182호)**: `sw.js`의 앱 진입(`openShell`), `gist-sync-ui.js`·`ai-engine.js`·`exchange-ui.js`·`supabase-travel-service.js`의 요청. 저장 형식은 바꾸지 않았다.
- **규칙**: 저장된 셸이 있으면 네트워크를 2초(`SHELL_WAIT_MS`)만 기다리고, 없으면 끝까지 기다린다. 외부 요청은 본문까지 제한 시간 안에 둔다. 제한이 정해지지 않은 큰 자료는 '새 자료가 오지 않은 시간'으로 멈춘다.
- **시작 시간을 더 줄이지 않은 까닭**: 처음 방문의 5.9초(1.6Mbps·CPU 4배)는 설치 전 한 번뿐이다. 설치한 뒤에는 같은 CPU에서 0.4초에 시작한다. 창을 여는 코드까지 늦게 받으면 첫 방문은 줄지만 첫 누름이 늦거나 실패할 수 있어 하지 않았다.

## 84. 읽기 쉬움과 화면 길이 (v2.7.6)

- **범위(실록 181호)**: 오늘·지출·기록·저장 공간·통계 화면. 저장 자료와 동작은 바꾸지 않았다.
- **기준**: 세 테마(`modern`·`lightgray`·`deepblack`)에서 글자 대비 4.5:1(큰 글자 3:1) 이상, 폭 390·320px에서 가로 넘침 없음. 새 화면은 `readability.browser.cjs`의 목록에 더한다.
- **남은 것**: 11px보다 작은 글자가 오늘 4곳, 설정 창 최대 4곳, 지출 1곳, 여행 목록 1곳에 있다. 바탕이 그러데이션인 글자는 계산할 수 없어 시험이 건너뛴다.

## 83. 첫 화면과 변경 이력 (v2.7.5)

- **범위(실록 180호)**: 앱 스크립트는 본문 끝, 스타일은 head. 읽을 글은 `js/content/`에 두고 경계 검사는 문자열 밖의 코드만 본다.
- **늦게 받기**: `LazyScript.create({ templateId, ready, code })`. 주소·해시는 head의 `<template id="lazy-...">`, 서비스 워커 목록에도 같은 주소를 넣는다. 지도 경계선과 변경 이력이 쓴다.
- **잰 값(HTTP/2, 1.6Mbps·150ms·CPU 4배)**: 첫 화면 v2.7.4 4.8초(운영 5.1~5.5초) → 1.3초, 시작 5.6초 → 5.6초. HTML 압축 크기 113KB → 73KB.

## 82. AI 비서 여는 버튼 (v2.7.4)

- **범위(실록 179호)**: 여행 도구의 `aiChat.open`. 대화는 여행별로 시작한다(`startConversationForTrip`).

## 81. 외부 QA 보고서 점검과 수정 (v2.7.3)

- **범위(실록 178호)**: 예산 카드를 `ExpensesTab.renderTotals`로 옮겼다. 환율은 `ExchangeUI.ensureFreshRates`가 12시간 기준으로 다시 받고 돈이 나오는 화면만 그린다. 환율의 출처(`getRateSource`)와 `formatManwon`은 `CurrencyWallets` 한곳에 둔다.
- **지운 것**: `syncToastPosition`. 알림 자리는 CSS가 정한다.

## 80. 창별 규칙 등록 (v2.7.2)

- **범위(실록 177호)**: `js/presentation/modal-rules.js` 신설. 화면 파일 20개가 창 21개의 규칙을 등록한다. `modal-control.js`의 여닫기 함수에는 창 이름이 없다.
- **경계 검사**: UI02가 등록된 창 이름이 실제 창인지 확인한다.

## 79. 앱 본문 나누기 (v2.7.1)

- **범위(실록 176호)**: `main.js` 1,486줄 → 1,147줄. 저장 명령 `trip-commands.js` 133줄, 창 제어 `modal-control.js` 214줄. 전역 이름과 동작은 그대로다.
- **경계 검사**: 허용 목록의 `saveTrips`·`commitTripsCommand` 열쇠를 `js/app/trip-commands.js#…`로 옮겼다. 허용 건수는 그대로다.
- **남긴 것**: 창마다 다른 닫기 규칙을 각 화면이 등록하는 구조로 바꾸는 일.

## 78. 지도 경계선 늦게 받기 (v2.7.0)

- **범위(실록 175호)**: 지도 자료를 이름(`korea-map-data.js`)과 경계선(`korea-map-paths.js`)으로 나누고 `korea-map-loader.js`가 필요할 때 받는다. 저장 형식과 지역 식별자는 그대로다.
- **다른 자료를 늦게 받을 때**: 같은 방식(`<template>`의 주소·해시, `sw.js` 목록, 실패 안내와 다시 받기)을 쓴다.

## 77. 지출 목록 나눠 그리기 (v2.6.9)

- **범위(실록 174호)**: `expenses-tab.js`의 지출 목록만 바꿨다. 저장 형식과 계산은 그대로다. 환전 목록은 건수가 적어 한 번에 그린다.

## 76. 기능 배치 정리 (v2.6.8)

- **범위(실록 173호)**: [v2.6.6 검토](ux-architecture-review-v2.6.6-2026-12-23.md) §2의 7가지를 적용했다. 저장 형식과 도메인 계산은 바꾸지 않았다.
- **화면 모듈**: 홈의 필터 여닫기와 여행 관리 창은 `hub-view.js`, 지출 맨 위 요약은 `expenses-tab.js`(계산은 `BudgetPacing.calculate`), 오늘 카드의 간소화는 `spot-cards.js`의 `today` 옵션이 맡는다.

## 75. 최신 버전 검토와 구조 최적화 (v2.6.7)

- **범위(실록 172호)**: v2.6.6의 화면별 기능 배치, 워스트케이스, 구조를 실측했다. 보고서는 [v2.6.6 검토](ux-architecture-review-v2.6.6-2026-12-23.md)다. 배치 변경은 제안만 하고 적용하지 않았다.
- **구조**: 공용 저장 엔진 `document-store.js`, 앱 본문 `js/app/main.js`, 모든 스크립트 `defer`, 곁가지 저장소의 제한된 대기, 외부 글꼴의 뒤늦은 연결.
- **경계 검사**: `WRITE01` 등의 셸 범위에 `js/app/`를 넣고 허용 목록의 열쇠를 `js/app/main.js#…`로 옮겼다. 허용 건수는 그대로다.

## 74. 술술트래블 확장 2단계 구현 (v2.6.6) — 에세이 분리 · AI 초안/다듬기 · 여행 엽서 카드

- **구현 범위(실록 171호)**: 확장 개발 프롬프트 §4의 2단계(비공개 일기/공개 에세이 분리, 독립 목록·상세·공개 범위, 방문 한 줄에서 키우기, AI 초안·다듬기 자산 재사용, 지역 상세 내 에세이 모아보기, 지도+사진+한 줄+앱 주소 여행 엽서 카드 2탭 공유)를 구현했다(3~5단계 끌림 점수·라운지·계정 보류).
- **경계와 계층**: `js/domain/travel-essays.js` + `js/infrastructure/storage/essay-store.js`(IDB `sulsul-travel-essays-v1`) + `js/presentation/essay-ui.js` + `css/essay.css`를 분리해 기존 `TripRepository`·`st_trips_v2` 및 비공개 일기(`journals`)를 전혀 건드리지 않았다(`WRITE01 12건` 불변, `HTML01 {}`, `UI01 0곳`, `ASYNC01 0`). `ai-draft-validation.js`·`ai-engine.js`·`ai-draft-ui.js`는 `essay-draft`/`essay-polish`를 승인 흐름으로 통합했고, `TravelBackup` `schemaVersion: 1`에 선택적 `essays`를 확장했다.
- **검증**: `tests/travel-essays.test.mjs`(4건)와 `tests/travel-essays.browser.cjs`(7개 시나리오) 및 `.local-review/essay-*-v266-390.png` 시각 검수 포함 전체 단위·브라우저·경계 린트·`tools-verify.ps1` 통과를 확인한다.

## 73. 모바일 워크스페이스 헤더 배치 및 토스트 세로 늘림 수정 (v2.6.5)

- **원인 및 수정(실록 170호)**: `css/companion-refresh.css` 53줄(`@media (max-width: 640px)`)을 168줄(`flex-basis: 0`)·169줄(`align-self: flex-start`)이 뒤에서 덮어쓰며 발생하던 모바일 `.companion-trip-bar` 3단 어긋남을 제거하고, 1행(제목·날짜 전체 폭 + D-Day)·2행(`#ws-btn-sos` + `.travel-tools > summary` 동일 44px 높이·수평선) 및 상단 필기체 여백을 정리했다. 아울러 모달 열림 시 `bottom: ... !important`와 `top: 12px` 충돌로 발생하던 `#sulsul-global-toast` 세로 늘림을 `syncToastPosition()`으로 해결했다.
- **검증**: `tests/ux-worst-case.browser.cjs`(51개 점검, 좌표 정렬 + 토스트 높이 `< 120px`), 390×844 실측 스크린샷 육안 확인, 단위 290/290, 핵심 브라우저 9종, 경계 린트 및 `tools-verify.ps1` 통과.

## 72. 술술트래블 확장 1단계 구현 (v2.6.4) — 지역 객체 + 국내 250 시군구 방문 지도 + 10초 기록

- **구현 범위(실록 169호)**: 확장 개발 프롬프트 §4의 1단계(지역 객체·10초 방문 기록·국내 17시도/250시군구 SVG 방문 지도·완료 여행 읽기 전용 도출·통계 확장)를 구현했다(2~5단계 에세이·중력맵·계정 미포함).
- **설계와 경계**: `js/domain/korea-map-data.js`(`statgarten/maps` MIT · 통계청 SGIS 2020)와 `js/domain/travel-places.js`는 브라우저/Node 이중 호환 순수 모듈로 분리하고, `js/infrastructure/storage/place-store.js`(`sulsul-travel-places-v1`)로 기존 `TripRepository`와 저장소를 분리해 원본 여행 무수정·`WRITE01` 무증가를 보장했다. `TravelBackup` `schemaVersion: 1`에 선택 필드 `places`를 하위 호환 확장했다.
- **검증**: `tests/travel-places.test.mjs`(6건)와 `tests/visit-map.browser.cjs`(빈 상태 5탭·224ms 실측, 17시도/18시군구 채우기/찜 색상 구분, 예시 100% 제외, 도출 무손실·중복 통합, 오프라인 새로고침·백업 왕복, 320×568/3종 테마) 포함 전체 단위(290개)·브라우저 회귀(72종)·경계 린트(`UI01 0`, `HTML01 0`, `ASYNC01 0`, `GLOBAL01 2`, `WRITE01 12`, 화면 동작 403개)·`tools-verify.ps1` 통과를 확인한다.

## 71. 전 기능 QA 보고서 반영 (v2.6.3) — P1 4건 및 핵심 P2 4건 일괄 해결

- **고친 것(실록 168호)**: v2.6.2 전 기능 QA 보고서의 P1 4건(모바일 헤더 제목 123px 잘림, 비남미 예약 진행률 `0/0`·`D-Day 계산 중` 고정, 전역 토스트 모달 가림·다크 대비, 오늘/생애통계 환산 환율 동기화)과 핵심 P2 4건(지도 탭 시간표 툴바 숨김, AI 비서 국가 맞춤 인사말, 오늘 퀵칩 2행 노출, 시간표 한글 제목 13px·자간 0)을 일괄 해결했다.
- **검증**: `tests/ux-worst-case.browser.cjs`(46개 점검) 회귀 추가 포함 전체 단위(284개)·브라우저 회귀(71종)·경계 린트(`UI01 0`, `HTML01 0`, `ASYNC01 0`, `GLOBAL01 2`, `WRITE01 12`, 화면 동작 362개)·`tools-verify.ps1` 통과.

## 70. UI/UX 실측 개선 2차 (v2.6.2) — 기록·오늘 탭 라이트/모던 고대비 및 동행·가계부 터치 타깃 보강

- **고친 것(실록 167호)**: 2차 전수 실측(5개 탭·설정 모달 × 3종 테마 × 320×568)에서 발견된 기록 탭(`가계부 열기` `1.54:1`·`일기 저장` `1.34:1`)과 오늘 탭(`긴급 SOS` `4.12:1`·`퀵 캡슐` `2.80:1`·`기사님` `2.11:1`)의 라이트/모던 테마 저대비를 WCAG AA+ 고대비(`#065f46`·`#92400e`·`#be123c`)로 수정하고, 동행·백업(`min-height: 36px`) 및 가계부(`min-height: 34px`) 터치 타깃을 보강했다.
- **검증**: `tests/ux-worst-case.browser.cjs`(42개 점검) 회귀 추가 포함 전체 단위(284개)·브라우저 회귀(71종)·경계 린트(`UI01 0`, `HTML01 0`, `ASYNC01 0`, `GLOBAL01 2`, `WRITE01 12`, 화면 동작 362개)·`tools-verify.ps1` 통과.

## 69. UI/UX 실측 개선 (v2.6.1) — 시간표 모바일 터치 타깃 확대 및 퀵 캡슐 삭제 버튼 고대비

- **고친 것(실록 166호)**: 3종 테마·320×568 실측 점검에서 발견된 계획 탭 시간표 툴바(`28~30px` → `min-height: 38px`)·일차 헤더(`16~19px` → `36×36px`) 터치 타깃 협소와 모던(`1.98:1`)·라이트그레이(`2.25:1`) 테마의 퀵 캡슐 삭제(`✕`) 버튼 저대비를 `css/companion.css`·`index.html`·`js/presentation/plan-timeline.js`에서 수정했다.
- **검증**: `tests/plan-timeline.browser.cjs`·`tests/quick-capsule.browser.cjs` 회귀 추가 포함 전체 단위(284개)·브라우저 회귀(71종)·경계 린트(`UI01 0`, `HTML01 0`, `ASYNC01 0`, `GLOBAL01 2`, `WRITE01 12`, 화면 동작 362개)·`tools-verify.ps1` 통과.

## 68. 기능 고도화 (v2.6.0) — 동행자 연속 음성 메모·화자 태그·오프라인 캡슐 일기 초안

- **개선한 것(실록 165호)**: `js/presentation/quick-capsule-ui.js`의 `SpeechRecognition`을 `continuous = true` + 0번 인덱스 전체 누적으로 고쳐 다문장 음성 입력 시 앞 문장이 덮어쓰이던 결함을 없앴고, 동행자 화자(`speaker`) 태그를 추가해 캡슐 목록과 AI 일기 출처에 화자별 발화가 남도록 했다. `js/application/ai-engine.js`의 `capsule-diary`는 API 키 미설정·오프라인 오류 시 현장 메모 원문만 정리한 로컬 초안(`smart_local_engine`)을 검토 창으로 연결한다.
- **검증**: `tests/quick-capsule.browser.cjs`(다문장 누적·화자 태그·무키/오프라인 검토 회귀 추가) 포함 전체 단위(284개)·브라우저 회귀(71종)·경계 린트(`UI01 0`, `HTML01 0`, `ASYNC01 0`, `GLOBAL01 2`, `WRITE01 12`, 화면 동작 362개)·`tools-verify.ps1` 통과.

## 67. 기능 확장 (v2.5.9) — 항공권·숙소 예약 바우처 오프라인 파싱 일정 등록

- **추가한 것(실록 164호)**: 순수 도메인 `js/domain/voucher-parser.js`(`SulsulTravel.VoucherParser`, 고정)와 UI `js/presentation/voucher-import-ui.js`(`SulsulTravel.VoucherImportUI`, `voucher.*` 7개 동작 → 화면 동작 362개)를 추가했다. API 키 없이 오프라인 텍스트·`.txt`/`.eml` 파일에서 항공편·숙소·교통·투어 예약을 추출하고(PDF·이미지는 Gemini 키 설정 시 선택 분석), 사용자 검토·일차 확인 후 `commitTripCommand`로 고정(`fixed: true`) 일정에 추가한다.
- **검증**: `tests/voucher-parser.test.mjs`(4건, 총 284개)·`tests/voucher-import.browser.cjs`(총 71종, 320×568 무잘림·Escape 닫힘·저장 원문 검증) 추가, 전체 단위(284개)·브라우저 회귀(71종)·경계 린트(`UI01 0`, `HTML01 0`, `ASYNC01 0`, `GLOBAL01 2`, `WRITE01 12`)·`tools-verify.ps1` 통과.

## 66. 디자인 토큰 단일 원천 통합 및 부팅 사진 준비 최적화 (v2.5.8)

- **정리한 것(실록 163호)**: `css/app-theme.css`와 `css/companion.css`에 이중 선언되어 덮어쓰이던 3-Way 테마 디자인 토큰(`--bg`, `--surface`, `--ink`, `--accent` 등)을 `css/app-theme.css` 단일 원천으로 통합하고 `css/companion.css` 중복 50줄을 제거했다. 또한 `RecordMediaStore.prime()`이 인라인 사진 수(`inline`)를 반환하도록 확장해 이미 IDB로 분리된 정상 부팅(`primed.inline === 0`)에서는 `prepareRecordMediaAtBoot()`의 중복 `JSON.parse` + 전체 `hydrate` + `adopt` 순회를 생략하도록 최적화했다.
- **검증**: `tests/record-media-store.test.mjs`(단위 280개)·`tests/index-static.test.mjs` 추가 검증 포함 전체 단위(280개)·브라우저 회귀(70종)·경계 린트(`UI01 0`, `HTML01 0`, `ASYNC01 0`, `GLOBAL01 2`, `WRITE01 12`)·`tools-verify.ps1` 통과.

## 65. 스타일 모듈화 및 중복 정리 (v2.5.7) — `css/app-theme.css` 분리와 중복 `!important` 115개 제거

- **정리한 것(실록 162호)**: `index.html`에 인라인으로 남아 있던 1,330줄(약 70KB) `<style>`을 외부 `css/app-theme.css`로 분리해 서비스워커 프리캐시·SRI 무결성 보호 대상에 편입했다(`index.html` 7,883줄 → 6,554줄, 인라인 `<style>` 0개). 직후 로드되는 `css/companion.css`와 100% 중복되던 `.sulsul-badge-*`·`.sulsul-chip*` 블록 238줄(중복 `!important` 115개)을 제거해 단일 원천(`css/companion.css`)으로 통일했다.
- **검증**: `tests/index-static.test.mjs`를 `css/app-theme.css`·단일 원천 기준으로 갱신하고 전체 단위(279개)·브라우저 회귀(70종)·경계 린트(`UI01 0`, `HTML01 0`, `ASYNC01 0`, `GLOBAL01 2`, `WRITE01 12`)·`tools-verify.ps1` 통과.

## 64. 잔여 과제 해소 (v2.5.6) — 사진 많은 공유 사본 가져오기의 IDB 사진 보관소 경유

- **고친 것(§14·§16 잔여 과제, 실록 161호)**: `js/presentation/trip-transfer-ui.js`의 `acceptTravelSnapshot()`이 기록 사진(`journals`·`activityRecords`·`momentEntries`)과 지출 사진(`expenses`)을 `RecordMediaStore.adopt()` + `applyPatches()` 및 `ExpensePhotoRepository.prepare()`로 먼저 보관한 뒤 저장하도록 개선했다. 새 여행 ID(`trip_imp_...`)와 송신 기기의 옛 `mediaIds`가 충돌해 전체 백업(`TravelBackupUI.hydratePhotos`)에서 `tripId` 불일치 오류를 일으키지 않도록 `stripStaleMediaIds()`와 중복 실행 가드(`acceptingSnapshot`)를 추가했다.
- **검증**: `tests/trip-share.browser.cjs`에 기록·순간·지출 사진 및 옛 `mediaIds` 포함 공유 파일 가져오기의 저장 원문 분리·새 `tripId` 소유권·전체 백업 복원·새로고침 복원 검증 추가, 전체 단위(279개)·브라우저 회귀(70종)·경계 린트(`UI01 0`, `HTML01 0`, `ASYNC01 0`, `GLOBAL01 2`, `WRITE01 12`)·`tools-verify.ps1` 통과.

## 63. 기능 확장 (v2.5.5) — 여행 레벨·업적 시스템 도입

- **추가한 것(실록 160호)**: 술술다이어리(1~1000+ XP 곡선·티어 칭호)와 술술패밀리(상단 컴팩트 레벨 배지)의 설계를 차용한 순수 도메인 `js/domain/travel-level.js`(`SulsulTravel.TravelLevel`)와 UI `js/presentation/travel-level-ui.js`(`SulsulTravel.TravelLevelUI`, `travelLevel.*` 2개 동작 → 화면 동작 355개)를 추가했다. 가상 예제는 계산에서 제외하며 별도 저장소 쓰기 없이 순수 계산한다.
- **검증**: `tests/travel-level.test.mjs`(3건)·`tests/travel-level.browser.cjs`(2건, 320×568·3종 테마·Esc 닫힘) 추가, 전체 단위(279개)·브라우저 회귀(70종)·경계 린트(`UI01 0`, `HTML01 0`, `ASYNC01 0`, `GLOBAL01 2`, `WRITE01 12`)·`tools-verify.ps1` 통과.

## 62. UI/UX 워스트 케이스 점검 결과 (v2.5.4) — 320×568 초소형 모바일 가로 잘림 3건 수정

- **고친 것(v2.5.3 실재현, 실록 159호)**: 320×568 뷰포트에서 공백 없는 초장문/URL, 25일·8통화, 0일 빈 여행, 3종 테마를 조합해 가시 요소의 `getBoundingClientRect().right`를 전수 측정한 결과 드러난 3건의 잘림(오늘 탭 `.companion-spot` `847px`, 기록 탭 일차 헤더 `407px`, 동행·백업 탭 복원 버튼 `338px`)을 `css/companion.css`·`js/presentation/journal-tab.js`·`index.html`에서 모두 수정했다.
- **검증**: 신규 `tests/ux-worst-case.browser.cjs`(36개 화면·모달 전수 검사, 잘림 0·`NaN`/`undefined` 0·페이지 오류 0) 추가, 전체 단위(276개)·브라우저 회귀(69종)·경계 린트(`UI01 0`, `HTML01 0`, `ASYNC01 0`, `GLOBAL01 2`, `WRITE01 12`)·`tools-verify.ps1` 통과.

## 61. 5단계 진행 결과 (v2.5.3) — 목적지 기반 현지어 판별 단일화 및 서바이벌 회화 다국어 연계(4차)

- **고친 것(실록 158호)**: 기사님 카드(`companion-modals-ui.js`)의 전체 문자열 정규식 언어 판별을 `EmergencyContacts.resolve(trip, dayIndex, CountryCatalog.resolveCanonicalCountry)` 일차별 국가 판별 우선으로 바꿔 `일본+태국` 다국가 여행의 방콕 일차가 일본어로 나오던 문제와 볼리비아 스페인어 누락·중국 간체/대만 번체 구분을 바로잡았다. 서바이벌 회화 모달(`field-tools-ui.js`)도 오늘 목적지 언어를 자동 선택하고 7개 언어(`fieldTools.setPhraseLang`, 화면 동작 353개)를 전환할 수 있게 확장했다.
- **검증**: `tests/companion-modals.browser.cjs`(다국가 방콕 태국어·볼리비아 스페인어) 및 `tests/field-tools.browser.cjs`(도쿄 일본어 자동 선택·스페인어 10문장 전환) 포함 전체 단위(276개)·브라우저 회귀(68종)·경계 린트(`UI01 0`, `HTML01 0`, `ASYNC01 0`, `GLOBAL01 2`, `WRITE01 12`)·`tools-verify.ps1` 통과.
- **5단계 완료 현황**: 공용 환율·지갑 도메인 분리(v2.5.0), 공용 국가·도시 카탈로그 분리(v2.5.1), 빠른 환율 계산기 단일 원천 통합(v2.5.2), 목적지 기반 현지어·회화 단일화(v2.5.3) 완료.

## 60. 5단계 진행 결과 (v2.5.2) — 빠른 환율 계산기 단일 원천 통합 및 MEP 동기화(3차)

- **고친 것(v2.5.1 실재현, 실록 157호)**: 현장 도구 환율 모달(`field-tools-ui.js`)이 ARS·CLP·PEN에서 맞춤·실시간 환율을 무시하고 구버전 고정 상수(`1200 ARS`, `980 ARS`, `940 CLP`, `3.75 PEN`)를 써 가계부 계산기(`≈ ₩8,000`)와 모달(`약 11,250 원`)이 40.6% 어긋나던 문제를 해결했다. `js/domain/currency-wallets.js`에 `convert()`·`formatRate()`를 추가해 두 계산기를 단일 도메인 함수로 통일했고, `toggleQuickCalcMep()`이 가계부 계산기도 즉시 갱신하며 `exchange-ui.js`의 `toggleMep()`도 하드코딩 `0.95`/`1.38` 대신 `CurrencyWallets.getRate('ARS', ...)`를 쓰도록 고쳤다.
- **검증**: `tests/currency-wallets.test.mjs`(단위 7건, 총 276개)와 `tests/field-tools.browser.cjs`(두 계산기 동일 금액·MEP 동기화 검증) 포함 전체 브라우저 회귀(68종)·경계 린트(`UI01 0`, `HTML01 0`, `ASYNC01 0`, `GLOBAL01 2`, `WRITE01 12`)·`tools-verify.ps1` 통과.
- **다음**: 5단계 4차 — 현지어 카드·서바이벌 스페인어 중복/목적지 팩 연계 점검 또는 `index.html` 잔여 셸 스크립트(부팅/데모/모달) 정리.

## 59. 5단계 진행 결과 (v2.5.1) — 공용 국가·도시 지식 카탈로그 도메인 분리(2차)

- **옮긴 것**: `index.html`에 남아 있던 `TRAVEL_CONCEPTS`, `COUNTRY_DATABASE`(140+국가), `resolveCanonicalCountry`, `resolveCountryInfo`, `getCountryFlag`, `getCountryCurrency`, `normalizeTripDestinations`(318줄)를 공용 도메인 모듈 `js/domain/country-catalog.js`(`SulsulTravel.CountryCatalog`)로 분리하고 `sw.js` 프리캐시에 추가했다. 셸에는 호환 입구만 남겼다.
- **고친 것(실록 156호)**: `resolveCanonicalCountry()`의 복합 지명 분리에서 `new RegExp(c.name, 'gi')`에 정규식 이스케이프(`escapeRegex`)를 적용해 사용자 정의 국가명에 특수문자가 들어가도 `SyntaxError`가 나지 않게 했다. `create-trip-ui.js`의 사용자 정의 국가 `push` 계약을 유지하기 위해 `COUNTRY_DATABASE` 배열은 확장 가능하게 두고 API와 `TRAVEL_CONCEPTS`는 고정했다.
- **검증**: `tests/country-catalog.test.mjs`(5개 단위 테스트) 추가, 전체 단위(275개)·브라우저 회귀(68종)·경계 린트(`UI01 0`, `HTML01 0`, `ASYNC01 0`, `GLOBAL01 2`, `WRITE01 12`)·`tools-verify.ps1` 통과.
- **다음**: 5단계 3차 — 중복 UX(빠른 환율 계산기 단일화·현지어 카드) 점검 및 정리.

## 58. 5단계 진행 결과 (v2.5.0) — 공용 환율·다통화 지갑 도메인 분리(1차)

- **옮긴 것**: `index.html` `[5]`에 남아 있던 `CURRENCY_INFO`(95개 통화)·`getCurrencyRate`·`getCurrencySymbol`·`calculateTripWallets`(301줄)를 순수 도메인 모듈 `js/domain/currency-wallets.js`(`SulsulTravel.CurrencyWallets`, 고정)로 옮기고 `sw.js` 프리캐시에 추가했다. 셸에는 호환 입구만 남겼다.
- **고친 것(실록 155호)**: `calculateTripWallets(trip)`가 읽기·렌더 도중 `trip.activeCurrencies`와 구버전 외화 수입의 `exp.paymentSource`·`exp.walletCurr`를 직접 변형하던 부작용을 없애 순수 함수로 바꾸고, 비정상 숫자 입력 시 `NaN` 전파를 막았다.
- **검증**: `tests/currency-wallets.test.mjs`(6개 단위 테스트: R-6 MEP, 우선순위, 지갑 정산, 비파괴 순수성, 소수점·NaN 방어) 추가, 전체 단위(270개)·브라우저 회귀(68종)·경계 린트(`UI01 0`, `HTML01 0`, `ASYNC01 0`, `GLOBAL01 2`, `WRITE01 12`)·`tools-verify.ps1` 통과.
- **다음**: 5단계 2차 — 국가·도시 지식(`COUNTRY_DATABASE`·`resolveCountryInfo`·`normalizeTripDestinations`)의 도메인 분리 및 중복 UX(환율 계산기·현지어 카드) 정리.

## 57. 후속 경계 점검 결과 (v2.4.9) — 실록 149호(`expectedRevision` 연타)·150호(모달 Esc 닫힘) 일괄 수정

- **점검·수정한 것(v2.4.8 실재현, 실록 154호)**:
  - **149호(연타 자기 충돌 5곳)**: `checklist-tab.js`(`toggleItem` 연속 체크 시 `REVISION_CONFLICT` → 항목별 중복 차단 `togglingKeys` + `commitTrip` 직렬화 + `checkAll` 잠금), `live-itinerary-bridge.js`(`submitLiveSpot` 잠금 + `#spot-form-submit-btn` 비활성화), `schedule-tuning-ui.js`(`toggleSpotCompleted`·`toggleSpotFixed` 잠금 `togglingSpot`), `quick-capsule-ui.js`(`remove`에 누락됐던 `editor.busy` 잠금), `draft-studio-ui.js`(`gemini` 엔진 분기 앞 `savingSettings` 상호 잠금 및 두 버튼 동시 비활성화).
  - **150호(닫힘 경로·진행 중 보호)**: `index.html`의 `closeModal`이 `modal-travel-backup`을 `closeTravelBackupModal()`로 위임해 Esc 닫힘에서도 복원 중 차단과 `state.url` Blob 해제를 보장하고, `modal-replan-review`(적용 중 차단 + `dropClosedReview`로 `pendingReplan`·`replanReturnBlockId` 정리), `modal-confirm-delete`, `modal-quick-capsule`, `modal-spot`의 저장 중 닫힘 차단을 추가했다.
- **검증**: `tests/commit-guards-modal-close.browser.cjs`(5개 시나리오) 추가, 경계 린트(`UI01 0`, `HTML01 0`, `ASYNC01 0`, `GLOBAL01 2`, `WRITE01 12`)·단위·전체 브라우저 회귀·`tools-verify.ps1` 통과.
- **다음**: 5단계 중복 UX 정리(공용 환율 계산기/현지어 카드 단일화, 셸 공용 환율 도메인 분리) 또는 `index.html` 잔여 셸 스크립트 정리.

## 56. 4단계 진행 결과 (v2.4.8) — 화면 분리 39차: 전 저장소 UI01·HTML01 0곳 달성

- **옮긴 것**: `index.html`에 마지막으로 남았던 인라인 처리기 15곳(부팅 감시 지연 바 1, 허브·설정 가상 예제·기본 앱·이전 초안 7 → `demo.*`, 동행·설정 JSON 백업·복원 4 → `travelBackup.*`, 저장 공간 2 → `storageHealth.*`, 사진 용량 최적화 1 → `photoOptimization.open`)과 외화 지출 요약의 비이스케이프 삽입 4곳(`escapeHtml`)을 모두 정리했다. 이로써 v2.0.9(658곳)부터 이어 온 `UI01`과 `HTML01`이 전 저장소에서 **0곳**이 됐다(`ASYNC01` 0, `HTML01` 0, `UI01` 0, `GLOBAL01` 2(부팅 전용), `WRITE01` 12(경계 허용 목록)).
- **고친 것**(v2.4.7에서 재현, 실록 153호): 가상 예제가 이미 있는 상태에서 설정 → 데이터의 '가상 예제 추가'를 눌렀을 때 `addDemoTrip()`이 설정 창을 닫지 않아 모달이 워크스페이스를 가리던 문제, `StorageHealth.requestPersist()` 연타 시 `navigator.storage.persist()`가 2회 동시 호출되던 문제와 `refresh()` 느린 응답 역전 방지. `StorageHealth`를 고정 객체(`Object.freeze`)로 감싸고 `ui-actions.js` 뒤로 옮겼다.
- **검증**: `tests/demo-onboarding.browser.cjs` 선택자를 `[data-on-click="demo.*"]`로 갱신하고 `tests/shell-zero-inline.browser.cjs`를 추가했다.
- **다음**: Phase 4 화면 분리·경계 정화(UI01=0·HTML01=0·ASYNC01=0)의 핵심 목표를 달성했다. 후속으로는 실록 149호(`expectedRevision` 버튼 일괄 점검)·실록 150호(닫힘 알림 창 점검) 및 5단계 중복 UX 정리(일정 순서 변경 경로 단일화 등)로 넘어갈 수 있다.

## 55. 4단계 진행 결과 (v2.4.7) — 화면 분리 38차: 워크스페이스 머리글·주요 탭

- **옮긴 것**: 머리글의 내 여행 버튼·여행 제목, 주요 탭 5개, '동행·백업' 탭, 여행 도구 메뉴의 '준비'를 화면 동작으로 바꿨다(UI01 `index.html` 26 → 15). 새 `js/presentation/workspace-header.js`(`SulsulTravel.WorkspaceHeader`, 고정)가 제목 보기(`workspace.readTitle`)와 메뉴 닫기를 맡는다. `ui-actions.js`는 `role="button"` 요소의 Enter·Space를 클릭으로 바꾼다. 늘 숨겨 둔 머리글 지도 버튼과 그 버튼만 고치던 코드를 지웠다.
- **고친 것**(v2.4.6에서 재현, 실록 152호): 통계·환율·회화·공유를 고른 뒤 여행 도구 메뉴가 열린 채 남아 화면 위쪽을 가리던 문제, 메뉴가 바깥 누름·Esc로 닫히지 않던 문제.
- **검증**: `tests/workspace-header.browser.cjs`(가상 주소, 합성 여행, 메뉴에 보이는 도구를 목록으로 읽어 하나씩 누름).
- **다음**: 인라인 처리기가 남은 곳은 `index.html` 15(부팅 감시 새로고침, 허브의 기본 여행·데모, 백업·저장 공간·사진 최적화·데모 정리 버튼)다. 데모 버튼을 옮길 때는 `tests/demo-onboarding.browser.cjs`의 `[onclick=…]` 선택자도 함께 바꾼다. 실록 149호·150호 점검도 남아 있다.

## 54. 4단계 진행 결과 (v2.4.6) — 화면 분리 37차: 앱 종료 확인 창

- **옮긴 것**: `js/presentation/mobile-navigation.js`의 종료 확인 창 버튼 3곳을 `appExit.*` 동작으로 바꿨다(UI01 29 → 26, 이 파일 3 → 0). 이제 인라인 처리기는 `index.html`에만 남았다. `SulsulTravel.MobileNavigation`을 고정 객체로 바꾸고 이름은 그대로 두었다. 경계 검사가 동작 등록을 문서 없는 Node vm에서 읽으므로 문서·창 이벤트는 문서가 있을 때만 단다.
- **고친 것**(v2.4.5에서 재현, 실록 151호): 앱이 닫히지 않은 뒤 안내를 Esc로 닫거나 백그라운드에서 돌아오면 뒤로가기 가드와 미저장 기록 경고가 꺼진 채 남던 문제.
- **검증**: `tests/mobile-navigation-ui.browser.cjs`(새 프로필, 합성 여행, 기존 `mobile-navigation.browser.cjs`와 같은 종료 API 주입, 화면 가림 주입).
- **다음**: 인라인 처리기가 남은 곳은 `index.html` 26이다. 실록 149호(`expectedRevision`을 누른 순간의 revision으로 정하는 버튼)와 실록 150호(닫을 때 결과를 알리는 창) 점검도 남아 있다.

## 53. 4단계 진행 결과 (v2.4.5) — 화면 분리 36차: 공동 계획 비교 창

- **옮긴 것**: `js/presentation/collaboration-review.js`를 `SulsulTravel.CollaborationReview`(`review`·`apply`·`cancel`·`requireEdit`·`guardWrite`·`mount`)로 감싸고, 비교 창 버튼 4곳을 `collabReview.*` 동작으로 바꿨다(UI01 33 → 29, 이 파일 4 → 0). 다른 곳이 부르는 전역 넷은 남기고 창 안 전역 둘은 없앴다. 쓰기 허용 목록 키(`collaboration-review.js#applyRemoteTravelPlan#TripRepository.write`)는 함수 이름이 그대로라 바뀌지 않았다.
- **고친 것**(v2.4.4에서 재현, 실록 150호): 저장 중 닫기가 곧바로 '적용 안 함'을 알려 공유 창이 방을 잇지 않던 문제, 사본·적용 두 번 누름의 자기 충돌.
- **검증**: `tests/collaboration-review-ui.browser.cjs`(가상 주소 `travel.test`, 합성 여행, 저장 지연·실패 주입).
- **다음**: 인라인 처리기가 남은 곳은 `index.html` 26, `mobile-navigation.js` 3이다. 실록 149호(`expectedRevision`을 누른 순간의 revision으로 정하는 버튼)와 실록 150호(닫을 때 결과를 알리는 창) 점검도 남아 있다.

## 52. 4단계 진행 결과 (v2.4.4) — 화면 분리 35차: 일정 시간 조정 창

- **옮긴 것**: 이미 IIFE였던 `js/presentation/spot-realignment-ui.js`의 미리보기 창 버튼 4곳을 `spotRealign.*` 동작으로 바꿨다(UI01 37 → 33, 이 파일 4 → 0). 미리보기 대기값을 전역에서 `state.pending`으로 옮기고 창 안 전역 둘을 없앴다.
- **고친 것**(v2.4.3에서 재현, 실록 149호): 순서 편집 위아래 버튼과 '변경 적용'의 두 번 누름 자기 충돌(실록 148호와 같은 패턴).
- **검증**: `tests/spot-realignment-ui.browser.cjs`(가상 주소 `travel.test`의 거점 상세에서 실제 버튼).
- **다음**: 인라인 처리기가 남은 곳은 `index.html` 26, `collaboration-review.js` 4, `mobile-navigation.js` 3이다. 실록 149호에 따라 `expectedRevision`을 누른 순간의 revision으로 정하는 다른 버튼도 점검한다.

## 51. 4단계 진행 결과 (v2.4.3) — 화면 분리 34차: 현장 일정 편집

- **옮긴 것**: 전역 함수 묶음이던 `js/presentation/live-itinerary-ui.js`를 `SulsulTravel.LiveItineraryUI`(고정)로 감쌌다. 툴바·이동 창·이력 창의 11곳을 `liveEdit.*` 동작으로 바꿨다(UI01 48 → 37, 이 파일 11 → 0). 툴바 문자열의 escape하지 않은 삽입 3곳도 없애 HTML01 허용 목록에서 이 파일이 빠졌다. 일정 카드·거점 상세·오늘 화면이 부르는 일곱 이름만 전역으로 남겼다.
- **고친 것**(v2.4.2에서 재현, 실록 148호): 이동 저장·되돌리기·순서 화살표·보류를 두 번 누르면 두 번째 저장이 자기 자신과 revision 충돌을 일으켜, 성공했는데도 충돌 안내가 7초 동안 떴다.
- **검증**: `tests/live-itinerary-ui.browser.cjs`(가상 주소 `travel.test`의 오늘 화면에서 실제 버튼). `live-history-render` 단위 검사와 `trip-actions` 검사는 새 이름으로 고쳐 그대로 통과한다.
- **다음**: 인라인 처리기가 남은 곳은 `index.html` 26, `collaboration-review.js` 4, `spot-realignment-ui.js` 4, `mobile-navigation.js` 3이다.

## 50. 4단계 진행 결과 (v2.4.2) — 화면 분리 33차: 여행 백업·불러오기 창

- **옮긴 것**: 전역 함수 묶음이던 `js/presentation/travel-backup-ui.js`를 `SulsulTravel.TravelBackupUI`(고정)로 감쌌다. 버튼과 파일 선택 8곳을 `travelBackup.*` 동작으로 바꿨다(UI01 56 → 48, 이 파일 8 → 0). 셸·모바일 뒤로 가기·Gist 복원·사진 최적화 창이 부르는 여섯 이름만 전역으로 남기고, Gist 복원은 `SulsulTravel.TravelBackupUI.state`를 읽게 바꿨다. 복원 함수 이름(`applyTravelBackupRestore`)은 쓰기 허용 목록 키라 그대로 두었다.
- **고친 것**(v2.4.1에서 재현, 실록 147호): 깨진 Gist 뒤 이전 요약이 남음, 공유 두 번 요청, 다시 만들기 두 번 수집, 닫은 뒤에도 백업 파일 주소가 살아 있음.
- **검증**: `tests/travel-backup-ui.browser.cjs`(가상 주소 `travel.test`에서 실제 버튼과 파일 선택). 백업·복원을 부르던 기존 검사 여섯 개는 새 이름으로 고쳐 그대로 통과한다.
- **다음**: 인라인 처리기가 남은 `live-itinerary-ui.js`(11), 또는 `index.html`의 남은 26곳.

## 49. 4단계 진행 결과 (v2.4.1) — 화면 분리 32차: 사진 용량 최적화 창

- **옮긴 것**: 전역 함수 묶음이던 `js/presentation/photo-optimization-ui.js`(최적화 창·확대 비교 창)를 `SulsulTravel.PhotoOptimizationUI`(고정)로 감쌌다. 버튼·선택 상자 10곳을 `photoOptimization.*` 동작으로 바꿨다(UI01 66 → 56, 이 파일 10 → 0). `openPhotoOptimization`·`closePhotoOptimization`만 전역으로 남기고, 스크립트는 `ui-actions.js` 뒤로 옮겼다. 다른 모듈은 부를 때마다 `root.SulsulTravel`에서 찾는다(앱 본문이 이 객체를 다시 만든다).
- **고친 것**(v2.4.0에서 재현, 실록 146호): 적용 뒤 요약 줄이 남음, 정리 다시 시도를 두 번 누르면 정리가 두 번 돎, 다시 시도 성공 뒤에도 실패 안내가 남음, 정리가 남은 채 다시 열면 설명 없이 버튼만 보임.
- **검증**: `tests/photo-optimization-ui.browser.cjs`(가상 주소 `travel.test`에서 실제 버튼). 기존 `tests/photo-optimization.browser.cjs`는 새 이름으로 부르게 고쳐 그대로 통과한다.
- **다음**: 인라인 처리기가 많은 `live-itinerary-ui.js`(11), `travel-backup-ui.js`(8), 또는 `index.html`의 남은 26곳.

## 48. 4단계 진행 결과 (v2.4.0) — 화면 분리 31차: 현장 일정 변경 창

- **옮긴 것**: 전역 함수 묶음이던 `js/presentation/schedule-change-ui.js`(일정 변경 창·긴 글 상세 창)를 `SulsulTravel.ScheduleChangeUI`(고정)로 감쌌다. 버튼·입력 11곳을 `scheduleChange.*` 동작으로 바꿨다(UI01 77 → 66, 이 파일 11 → 0). 다른 화면이 부르는 `openScheduleChange`·`openReadableText`·`refreshScheduleViews`만 전역으로 남기고, 스크립트는 `ui-actions.js` 뒤로 옮겼다.
- **고친 것**(v2.3.9에서 재현, 실록 145호): 취소·복구·지연 적용을 두 번 누르면 성공 뒤 '여행이 변경됐습니다' 안내가 덮어씀, 지연 칸 Enter 무반응, 복구한 일정에 이전 취소 사유가 남음(`live-itinerary.js` 복구 명령).
- **검증**: `tests/schedule-change-ui.browser.cjs`(가상 주소 `travel.test`에서 실제 두 번 누름·Enter·복구 후 카드·되돌리기·저장 실패 후 재시도). 기존 `tests/schedule-change.browser.cjs`도 그대로 통과한다.
- **다음**: 인라인 처리기가 많은 `live-itinerary-ui.js`(11), `photo-optimization-ui.js`(10), `travel-backup-ui.js`(8), 또는 `index.html`의 남은 26곳.

## 47. 4단계 진행 결과 (v2.3.9) — 화면 분리 30차: 여행 사본 공유 창

- **옮긴 것**: `index.html` `[10]`·`[10.5]`(공유 창 열기·링크 복사·'이 기기에 저장'·`?room=` 안내)와 전역 함수 묶음이던 `js/presentation/trip-transfer-ui.js`를 `SulsulTravel.TripShare`(고정)로 합쳤다. 버튼 10곳을 `share.*` 동작으로 바꿨다(UI01 87 → 77, `index.html` 36 → 26). 다른 화면이 부르는 예전 전역 이름은 그대로 내보내고, 부팅·검사가 부르는 `openShareModal`·`checkUrlShareImportOnStartup` 등은 셸에 한 줄 입구로 남겼다. 쓰이지 않던 `joinTripByRoomCode`는 지웠다.
- **고친 것**(v2.3.8에서 재현, 실록 144호): '받은 링크 다시 가져오기'가 링크가 없을 때 무반응, 이미 가져온 링크가 주소에 남아 새로 고칠 때마다 같은 안내, 클립보드 거절 시 링크를 받을 길이 없음.
- **검증**: `tests/trip-share.browser.cjs`(가상 배포 주소 `travel.test`에서 실제 버튼·파일 선택·새로 고침).
- **다음**: 인라인 처리기가 많은 `live-itinerary-ui.js`·`schedule-change-ui.js`(각 11), `photo-optimization-ui.js`(10), `travel-backup-ui.js`(8), 또는 `index.html`의 남은 26곳.

## 46. 4단계 진행 결과 (v2.3.8) — 화면 분리 29차: 삭제 확인 창과 여행 삭제·복제

- **옮긴 것**: `index.html` `[8]`의 `showConfirmDelete`·`requestDeleteTrip`·`duplicateTrip`·`requestDeleteSpot`·`requestDeleteExpense`(약 130줄)를 `js/presentation/trip-actions.js`(`SulsulTravel.TripActions`, 고정)로 옮겼다. 확인 창은 준비물·통화·환전·기록 사진 삭제도 쓰고 검사가 전역 이름과 `#confirm-delete-btn.onclick`을 직접 부르므로 셸에 한 줄 입구를 남겼다.
- **고친 것**: 여행 복제가 모든 일정·지출 ID를 새로 만들어, 사본에 복사된 일정 변경 기록이 없는 일정을 가리켰다. 사본의 '마지막 일정 변경 되돌리기'가 늘 실패했다(v2.3.7에서 재현, 실록 143호). 사본은 이제 원본 ID를 그대로 쓰고 ID가 없는 항목만 새로 받는다.
- **검증**: `tests/trip-actions.browser.cjs`(모듈 모양·셸 입구, 사본 ID 유지와 사본만 되돌리기·새로 고친 뒤 유지, ID 없는 항목, 지출 삭제 취소·실행, 허브 카드 삭제). UI01 87·HTML01 7 그대로.
- **다음**: `[10]`·`[10.5]` 공유 사본·URL 공유, 또는 인라인 처리기가 많은 `live-itinerary-ui.js`·`schedule-change-ui.js`(각 11).

## 45. 4단계 진행 결과 (v2.3.7) — 화면 분리 28차: AI 다중 모델·초안 엔진

- **옮긴 것**: `index.html` `[12]`의 엔진 쪽(`AI_MODELS`·`callGeminiApiWithFallback`·`getAiOrchestrator`·`parseJsonBlock`·`normalizeAiDraftDays`·`createSmartLocalItinerary`·`generateAiDraftPayload`·`validateAiDraftPayload`·`plainAiValue`·`mergeItineraryProposal`·`applyAiDraftPayload`, 약 450줄)을 `js/application/ai-engine.js`(`SulsulTravel.AiEngine`)로 옮기고 미사용 데드 함수 2개(`createEmptyTripDraft`·`normalizeDraftDaysOrder`)를 제거했다(`index.html` 약 435줄 감소). 검사가 바꿔 끼우는 전역 입구와 `aiOrchestratorPromise`는 셸에 한 줄씩 유지했다.
- **검증에서 고친 것**: HTTP 200 빈 `parts: []` 응답에서 `TypeError: Cannot read properties of undefined (reading 'text')`가 사용자 오류 문구로 노출되던 문제(v2.3.6에서 재현, 실록 142호)를 옵셔널 체이닝과 `'빈 AI 응답'` 폴백으로 고쳤다. `orchestration.mjs?v=` 하드코딩을 `SulsulTravel.version`으로 없애고, 실패 시 `orchestratorPromise` 캐시를 초기화해 재시도를 허용했다.
- **다음**: `live-itinerary-ui.js`(UI01 11, HTML01 3)·`schedule-change-ui.js`(UI01 11)·`photo-optimization-ui.js`(UI01 10)·`travel-backup-ui.js`(UI01 8) 및 `index.html` 잔여 인라인 처리기 36곳 정리.

## 44. 4단계 진행 결과 (v2.3.6) — 화면 분리 27차: AI 초안 검토 창

- **옮긴 것**: `index.html` `[12]`의 화면 쪽(검토 창·작업 시작·승인·버리기·취소, 일정 초안·여행기 다듬기 시작, 약 265줄)을 `js/presentation/ai-draft-ui.js`(`SulsulTravel.AiDraft`)로 옮겼다. 셸에는 전역 입구 6개가 한 줄씩 남았다. 검토 창 버튼 인라인 처리기 2곳 → `aiDraft.*`(UI01 89 → 87곳).
- **검증에서 고친 것**: 검토 창을 ✕·바깥·Esc로 닫으면 검토 중 초안이 남아 모든 AI 요청이 막히던 것(v2.3.5에서 재현, 실록 141호). 영수증 검토 칸이 분류를 `food`·`flight` 그대로 보이고 품목을 빼던 것(v2.3.5에서 재현).
- **다음**: `[12]`의 엔진 쪽(`callGeminiApiWithFallback`·`getAiOrchestrator`·`parseJsonBlock`·`normalizeAiDraftDays`·`createSmartLocalItinerary`·`generateAiDraftPayload`·`mergeItineraryProposal`·`applyAiDraftPayload`, 약 450줄)을 응용 계층 파일로 옮긴다. 검사들이 `callGeminiApiWithFallback`·`applyAiDraftPayload` 전역을 바꿔 끼우므로 셸 입구를 남긴다.

## 43. 4단계 진행 결과 (v2.3.5) — 화면 분리 26차: 영수증 사진 판독

- **옮긴 것**: `index.html` `[16]` 영수증 사진·Vision OCR과 AI 초안 생성·적용의 영수증 분기를 `js/presentation/receipt-scan.js`(`SulsulTravel.ReceiptScan`)로 옮겼다(`index.html` 약 135줄 감소). 사진용 Gemini 호출 함수를 지우고 글 초안의 `callGeminiApiWithFallback`에 `options.image`를 더했다. UI01(89)·HTML01은 그대로다.
- **검증에서 고친 것**: 영수증 판독이 잘못된 키(400)·사용 한도(429)를 구분하지 못하고 모델 셋을 모두 부른 뒤 일반 실패 문구를 보이던 것(v2.3.4에서 재현, 실록 140호). 함께 의심했던 '닫은 지출 편집 세션을 영수증 스캔이 다시 여는 문제'는 닫을 때 세션을 비우므로 재현되지 않았다.
- **다음**: `index.html`의 남은 큰 구역은 `[12]` AI 다중 모델·초안 작업·적용(약 700줄)이다. 영수증 분기가 빠져 `generateAiDraftPayload`·`applyAiDraftPayload`가 화면별 모듈을 부르는 모양에 가까워졌다. 인라인 처리기는 `index.html` 38, `live-itinerary-ui.js`·`schedule-change-ui.js` 11, `photo-optimization-ui.js` 10이 남았다.

## 42. 4단계 진행 결과 (v2.3.4) — 화면 분리 25차: 순간 기록·일정 기록 위임 전환 및 연타 저장 잠금

- **옮긴 것**: `js/presentation/moment-journal.js`와 `js/presentation/activity-journal.js`를 `ui-actions.js` 뒤에서 불러오도록 순서를 정리하고, `#modal-moment-record`·`#modal-activity-record`·일정 기록 카드의 인라인 처리기 31곳을 `momentJournal.*`·`activityJournal.*`·`shell.closeModal`로 전환했다(`UI01` 120 → 89곳: `index.html` 47 → 38, `moment-journal.js` 17 → 0, `activity-journal.js` 5 → 0; `HTML01` 9 → 7곳: 두 파일 모두 0).
- **검증에서 고친 것**: 순간 기록(`saveMomentRecord`)과 일정 기록(`saveActivityRecord`)에서 저장 버튼 연타 시 `commitTripRecord`가 2회 동시 호출되던 문제(v2.3.3 실재현, 실록 139호)를 `editor.saving` 잠금과 버튼 비활성화·저장 중 창 닫기 차단으로 고쳤다. `#activity-record-viewer` 닫기 버튼도 `activityJournal.closeViewer`로 통일해 Blob URL 해제를 보장한다.
- **다음**: `live-itinerary-ui.js`(UI01 11, HTML01 3)·`schedule-change-ui.js`(UI01 11)·`photo-optimization-ui.js`(UI01 10)·`travel-backup-ui.js`(UI01 8) 및 `index.html` 잔여 구역(공유·협업·영수증 OCR·AI 엔진·인라인 처리기 38곳).

## 41. 4단계 진행 결과 (v2.3.3) — 화면 분리 24차: 큰 계획 화면과 거점 상세

- **옮긴 것**: `companion-ui.js`의 큰 계획 화면·거점 상세 본문·날짜 고르기·거점 바로가기를 `plan-blocks.js`로 합쳤다. 인라인 처리기 1곳 → `planBlocks.jump`(UI01 121 → 120곳). `companion-ui.js`는 그리기 코드가 없는 약 50줄(모바일 키보드·헤더 높이·더보기 바깥 클릭)이며 UI01·HTML01이 모두 0이다. 2026-11-06~10에 1,983줄까지 커졌던 파일(§1의 출발점)을 v2.2.8~v2.3.3에서 모두 나눴다.
- **검증에서 고친 것**: 하루 거점의 상세 머리말이 `7.4 – 7.4`로 같은 날짜를 두 번 쓰던 것(v2.3.2에서 재현, 실록 138호). 거점 바로가기가 헤드리스에서 스크롤하지 않는 것은 부드러운 스크롤 탓으로 확인돼 고치지 않았다.
- **다음**: 4단계 남은 큰 덩어리는 `index.html` 인라인 스크립트(공유·협업·영수증 OCR·AI 엔진·안전 삭제·부팅)와 인라인 처리기가 남은 파일(`index.html` 47, `moment-journal.js` 17, `live-itinerary-ui.js`·`schedule-change-ui.js` 11 …)이다. `companion-ui.js`의 남은 공용 동작은 셸 공용 파일로 옮기면 파일 자체를 지울 수 있다.

## 40. 4단계 진행 결과 (v2.3.2) — 화면 분리 23차: 일정 카드

- **옮긴 것**: `js/presentation/companion-ui.js`의 일정 카드·하루 일정 줄·날짜 고르기 줄·일정 유형 판별·도시 이동 안내·길찾기(약 175줄)를 `js/presentation/spot-cards.js`(`SulsulTravel.SpotCards`)로 옮겼다. 인라인 처리기 20곳 → `spotCard.*`(UI01 141 → 121곳). `companion-ui.js`는 약 135줄이며 HTML01은 32 → 11곳이다.
- **검증에서 고친 것**: 거점 상세에서 순서 편집·위아래 이동·시간 정렬이 저장만 되고 화면에 반영되지 않던 문제. 저장 뒤 갱신이 처음부터 없던 함수 `renderPlanDetail`을 `typeof`로 감싸 불렀다(실록 137호). v2.3.1에서 같은 클릭으로 재현한 뒤 `refreshScheduleViews()`로 바꿨다.
- **남은 것**: `companion-ui.js`에는 큰 계획 카드(`renderCompanionPlan`, 거점 바로가기 인라인 처리기 1곳)와 거점 상세(`renderCompanionDetail`)·날짜 선택이 남았다. `plan-blocks.js`로 합치는 것이 자연스럽다. 일정 카드에는 순서를 바꾸는 길이 세 가지(더보기의 위·아래, 순서 편집 화살표, 현장 편집의 위로·아래로)가 있어 5단계에서 하나로 정리할 만하다.

## 39. 4단계 진행 결과 (v2.3.1) — 화면 분리 22차: 일일 예산 소진 속도

- **옮긴 것**: `js/presentation/companion-ui.js`의 예산 소진 속도 계산과 가계부 페이싱 HUD(약 140줄)를 `js/presentation/budget-pacing.js`(`SulsulTravel.BudgetPacing`)로 옮겼다. 오늘 화면의 미니 배지와 '오늘 지출'도 이 파일의 `miniHtml`·`expenseKrw`를 쓴다. `window.*` 전역 2개를 지웠고, `companion-ui.js`는 약 450 → 310줄, HTML01은 40 → 32곳이다.
- **검증에서 고친 것**(모두 v2.3.0에서 같은 조작으로 재현): 예산을 정해도 꺼져 있던 문제(없는 칸 `totalBudgetKrw`, 실록 136호), 오늘 쓴 돈의 외화(없는 칸 `e.currency`로 환율 1)와 수입 포함, 며칠째를 기기 시간대로 세던 문제(리마 기기에서 7/2 → 3일째, 한국 시각으로 본 리마 여행 7/1 20:00 → 2일째).
- **남은 것**: `companion-ui.js`에는 큰 계획 카드·거점 상세·일정 카드(`companionSpot`·`companionTimeline`, 인라인 처리기 21곳, HTML01 32곳)가 남았다. `index.html`에는 공유·협업·영수증 OCR·AI 엔진 등 잔여 구역이 있다.

## 38. 4단계 진행 결과 (v2.3.0) — 화면 분리 21차: 오늘 화면과 현장 HUD

- **옮긴 것**: `js/presentation/companion-ui.js`의 오늘 화면(다음 일정·배지·빠른 액션·HUD·상황 조정·하루의 흐름, 약 370줄)을 `js/presentation/today-view.js`(`SulsulTravel.TodayView`)로 옮겼다. 인라인 처리기 18곳 → `today.*`·`shell.switchTab`·`planBlocks.selectDetailDay`(UI01 159 → 141곳). `companion-ui.js`는 약 855 → 445줄이며 HTML01은 69 → 40곳이다. `window.*` 전역 5개와 쓰지 않던 셸 함수 2개를 지웠다.
- **검증에서 고친 것**: 현지 시각·남은 시간 배지가 v2.0.0부터 멈춰 있던 문제(갱신 조건이 `window.State`를 봄, 실록 135호), 30분·45분 단위 시차 반올림, 자정을 넘기는 일정의 '지남' 표시, 다른 날 미리 보기의 '오늘' 문구. 모두 v2.2.9에서 같은 조작(가짜 시계·함수 호출·날짜 선택)으로 재현한 뒤 고쳤다. 분 갱신은 시각·시차·배지만 바꿔, 펼친 목록·메뉴·포커스를 지킨다.
- **알게 된 것(재현했고 아직 고치지 않음)**: HUD 예산 미니 배지와 가계부 '일일 예산 소진 속도'(`calculateBudgetPacing`)는 `walletData.totalBudgetKrw`·`trip.totalBudgetKrw`를 읽는데 둘 다 어디서도 쓰지 않는 칸이다(예산은 `trip.budget`, 기준 통화 단위이고 `calculateTripWallets`는 예산 칸을 돌려주지 않는다). 그래서 예산 900,000원 여행에서도 '목표 예산 설정하기'만 보인다. 또 오늘 쓴 돈을 `e.currency`로 읽어(실제 칸은 `curr`, 원화 환산은 `krw`) 100달러를 ₩100으로 치고, 수입(`type: 'income'`)도 지출로 센다(100달러 지출·5만 원 수입인 날 → ₩50,100, 올바른 값 ₩140,000). 다음 차례(예산 소진 속도 이전)에서 고친다.
- **다음**: `companion-ui.js`의 예산 소진 속도(710~)와 큰 계획 표시, `index.html` 잔여 구역(공유·협업·영수증 OCR·AI 엔진 등).

## 37. 4단계 진행 결과 (v2.2.9) — 화면 분리 20차: 현장 퀵 캡슐

- **옮긴 것**: `js/presentation/companion-ui.js`의 퀵 캡슐(약 375줄)을 `js/presentation/quick-capsule-ui.js`(`SulsulTravel.QuickCapsule`)로 옮겼다. 인라인 처리기 14곳 → `capsule.*`·`shell.closeModal`(UI01 173 → 159곳). `companion-ui.js`는 1,228 → 약 850줄이며 HTML01은 71 → 69곳이다.
- **검증에서 고친 것**: 음성 인식 중 창을 닫으면 마이크가 켜진 채 받아 적던 문제(실록 134호). 버전을 올리며 드러난 `replan.mjs?v=` 하드코딩(오프라인 RePlan 재파손 함정)과 날짜가 지나 깨진 `draft-studio` 검사도 고쳤다. v2.2.8 코드에서 가짜 음성 인식으로 재현한 뒤 고쳤다. 함께 셸·매거진이 퀵 캡슐 함수를 `typeof`로 감싸 부르던 것을 직접 부르게 했다.
- **다음**: `companion-ui.js`의 남은 구역(오늘 화면·HUD, 큰 계획 표시, 예산 소진 속도)과 `index.html` 잔여 구역(공유·협업·영수증 OCR·AI 엔진 등).

## 36. 4단계 진행 결과 (v2.2.8) — 화면 분리 19차: 동행 현장 모달(기사님·SOS·매거진) 및 렌더 중 저장·전역 제거

- **옮긴 것**: `js/presentation/companion-ui.js`의 현지어 기사님 카드(`#modal-taxi-card`), 긴급 SOS(`#modal-sos-emergency`), 스토리 매거진(`#modal-story-magazine`)(약 420줄)을 `js/presentation/companion-modals-ui.js`(`SulsulTravel.CompanionModals`)로 옮겼다. `PlanBlocks.ensureStructure()`의 결정적 블록 ID 전환과 함께 `renderCompanionPlan()` 안의 `void saveTrips({ bump: false })`를 제거해 `ASYNC01`을 `1 → 0`(완전 해소), `WRITE01`을 `13 → 12`로 낮췄고, `window.__spotReorderModeActive`(`SpotRealignmentUI.isReorderMode()`)와 `window.__companionHudTimer`(지역 IIFE)를 제거해 `GLOBAL01`을 `4 → 2`로 낮췄다. `index.html`(10곳)과 `companion-ui.js`(17곳)의 인라인 처리기 27곳 → `companionModals.*`·`shell.closeModal`(UI01 `200 → 173`곳, `index.html` `60 → 50`곳, `companion-ui.js` `67 → 50`곳). `HTML01`은 `companion-ui.js` `94 → 71`곳, 새 파일 0곳이다.
- **검증에서 고친 것**: 기사님 카드 복사 버튼 `onclick` 따옴표 주입(XSS) 및 빈 일차 호출 시 이전 목적지 잔류, 긴급 SOS 복사 버튼 연타 시 `'복사됨'` 영구 고착 및 잘못된 언어/카테고리 폴백, 매거진 이미지 URL 검증 누락(`TravelStory.safePhoto` 적용)(실록 133호). 모두 v2.2.7 코드에서 재현한 뒤 고쳤다.
- **다음**: `companion-ui.js`의 나머지 구역(퀵 캡슐·오늘 HUD·계획 상세)과 `index.html` 잔여 구역(공유/협업/영수증 OCR/음성 안내 등) 계속 분리.

## 35. 4단계 진행 결과 (v2.2.7) — 화면 분리 18차: PDF 보고서·Gist 백업·AI 채팅

- **옮긴 것**: `index.html`의 `#modal-pdf-report`(약 195줄), GitHub Gist 개인 백업/복원(약 160줄), `#modal-ai-chat`(약 130줄)을 `js/presentation/report-ui.js`(`SulsulTravel.ReportUI`), `js/presentation/gist-sync-ui.js`(`SulsulTravel.GistSync`), `js/presentation/ai-chat-ui.js`(`SulsulTravel.AiChat`)로 분리하고 `window.__toastTimer`를 지역 변수로 옮겼다(`GLOBAL01` 5 → 4개). `index.html`의 인라인 처리기 18곳 → `report.*`·`gistSync.*`·`aiChat.*`·`shell.closeModal`(UI01 218 → 200곳, `index.html` 78 → 60곳). HTML01은 `index.html` 7 → 4곳, 새 파일 3개 모두 0곳이다.
- **검증에서 고친 것**: PDF 보고서에서 외화 예산(`EUR 2,000`)이 원화 환산 없이 `₩2,000`·잔액 `₩0`으로 나오던 문제 및 `trip.title` 누락 시 HTML 다운로드 `TypeError`, `syncToGist()` 연타 시 `POST /gists` 2회 중복 발사 및 Gist URL 미인식·토스트 이스케이프 누락, `sendAiChatMessage()` 연타 중복 요청·스피너 충돌·`innerHTML +=` DOM 재파싱(실록 132호). 모두 v2.2.6 코드에서 재현한 뒤 고쳤다.
- **다음**: `companion-ui.js` 분리 및 `renderCompanionPlan#saveTrips` 부팅 정규화 이관(A-8, `async` 허용 목록 1 → 0).

## 34. 4단계 진행 결과 (v2.2.6) — 화면 분리 17차: 현장 도구(빠른 환율·서바이벌 스페인어·GPS 레이더)

- **옮긴 것**: `index.html`의 `#modal-quick-currency`, `#modal-survival-spanish`, `#gps-radar-card` 제어(약 435줄)를 `js/presentation/field-tools-ui.js`(`SulsulTravel.FieldTools`)로 옮겼다. `index.html`의 인라인 처리기 29곳 → `fieldTools.*`·`shell.closeModal`(UI01 247 → 218곳, `index.html` 107 → 78곳). HTML01은 `index.html` 21 → 7곳, 새 파일 0곳이다.
- **검증에서 고친 것**: GPS 모의 위치 `<option>` 도시명 DOM 주입 및 주변 스팟 알약 `onclick` 따옴표 코드 실행, `city_0` 모의 위치의 서울 좌표 고정과 `State.gps.tripId` 누락으로 인한 재렌더 리셋, 빠른 환율 계산기의 활성 여행 통화(`JPY`) 누락·MEP 체크박스 불일치·음수 계산, 서바이벌 스페인어 복사 토스트 HTML 삽입(실록 131호). 모두 v2.2.5 코드에서 재현한 뒤 고쳤다.
- **다음**: 나머지 셸 구역(A-7b: PDF 보고서·Gist 백업·영수증 OCR·AI 채팅/생성·공유 모달, `window.__toastTimer` 제거) → `companion-ui.js` 분리(A-8).

## 33. 4단계 진행 결과 (v2.2.5) — 화면 분리 16차: 여행 초안 편집 스튜디오

- **옮긴 것**: `index.html`의 `#modal-ai-trip` 여행 설정·일정 초안 편집 스튜디오(약 675줄)를 `js/presentation/draft-studio-ui.js`(`SulsulTravel.DraftStudio`)로 옮겼다. `index.html`(28곳)과 `companion-ui.js`(2곳)의 인라인 처리기 30곳 → `draftStudio.*`·`shell.closeModal`(UI01 277 → 247곳, `index.html` 135 → 107곳, `companion-ui.js` 69 → 67곳). HTML01은 `index.html` 44 → 21곳, 새 파일 0곳이다.
- **검증에서 고친 것**: 빈 여행 'AI 초안 만들기'(`companion-ui.js`)·일정표 AI 배너(`plan-timeline.js`)·새 여행 직후(`create-trip-ui.js`)가 `openModal('modal-ai-trip')`을 직접 호출해 상태가 비어 저장이 실패하던 문제, 검색어 `onclick` 따옴표 및 `showToast` HTML 삽입 취약점(`<img id="toastxss">`), 종료일<시작일 역전 날짜 저장, 설정 저장 연타 중복 요청, 권역·칩 `aria-pressed` 누락과 미지 권역 공백(실록 130호). 모두 v2.2.4 코드에서 재현한 뒤 고쳤다.
- **다음**: 나머지 셸 구역(A-7: AI 채팅/생성, Gist 백업, GPS 레이더, 영수증 OCR, PDF 보고서, 빠른 환율 계산기, 서바이벌 스페인어) → `companion-ui.js` 분리(A-8).

## 32. 4단계 진행 결과 (v2.2.4) — 화면 분리 15차: 새 여행 만들기 모달·국가/도시 선택기·거점 일자 배분

- **옮긴 것**: `index.html`의 `#modal-create-trip` 제어, 전 세계 국가/도시 스마트 선택기, 시차/비행 매트릭스, `allocateTripHubs`·`generateAutoSpotsForTrip`·`submitCreateTrip` 등 약 1,230줄을 `js/presentation/create-trip-ui.js`(`SulsulTravel.CreateTrip`)로 옮겼다. `index.html`의 인라인 처리기 35곳 → `createTrip.*`·`shell.closeModal`(UI01 312 → 277곳, `index.html` 170 → 135곳). HTML01은 `index.html` 64 → 44곳, 새 파일 0곳이다.
- **검증에서 고친 것**: 국가 검색 직접 추가(`onclick="addCustomCreateTripCountry(...)"`)의 작은따옴표 XSS 실행, KST(+09:00) 환경에서 AI 대기 일정 Day 1 날짜 하루 밀림(`toISOString()` 현지 자정 변환), `allocateTripHubs`의 `popularCities` 오타로 인한 다국가 도시 첫 국가 쏠림 및 2일 3개국 3일 부풀림, 종료일<시작일 역전 입력 허용 및 명시 `0`원 예산의 `3,000,000` 덮어쓰기, 권역·칩 `aria-pressed` 누락과 연타 중복 제출(실록 129호). 모두 v2.2.3 코드에서 재현한 뒤 고쳤다.
- **다음**: 초안 편집 스튜디오(`#modal-trip-draft-studio`, A-6c) → 나머지 셸 구역(A-7) → `companion-ui.js` 분리(A-8).

## 31. 오프라인 RePlan 모듈 로딩 복구 (v2.2.3)

- **원인과 수정**: `v2.2.2` 실서버 오프라인 검증에서 `js/domain/replan.mjs`가 구버전 쿼리(`?v=2.0.1`)로 `ai-draft-validation.js`·`live-itinerary.js`를 정적 import해 오프라인 서비스워커 캐시를 빗나가는 결함을 발견했다(실록 128호). 브라우저에서는 이미 로드된 `SulsulTravel.AiDraftValidation`·`LiveItinerary`를 재사용하고 Node 단위 테스트에서만 조건부 import하도록 수정했으며, `tests/service-worker.browser.cjs`에 오프라인 RePlan 모듈 로드 검증을 추가했다.

## 30. 4단계 진행 결과 (v2.2.2) — 화면 분리 14차: 스팟 편집·일정 튜닝·RePlan 검토

- **옮긴 것**: `index.html`의 `#modal-spot`, `#modal-schedule-tuning`, `#modal-replan-review` 제어와 스팟 완료/고정·구간 RePlan·오프라인/AI 일정 튜닝(약 425줄)을 `js/presentation/schedule-tuning-ui.js`(`SulsulTravel.ScheduleTuning`)로 옮겼다. `index.html`(26곳)과 `companion-ui.js`(8곳)의 인라인 처리기 34곳 → `scheduleTuning.*`·`shell.closeModal`(UI01 346 → 312곳, `index.html` 196 → 170곳, `companion-ui.js` 77 → 69곳). HTML01은 `index.html` 68 → 64곳, `companion-ui.js` 96 → 94곳, 새 파일 0곳이다.
- **검증에서 고친 것**: 시간 미정(`''`) 스팟 편집 시 `'09:00'` 자동 대입, 일차 `<option>`의 `d.dayNum` 미이스케이프 DOM 주입, 범위 초과 일차/구간 `<select>` 공백과 `rebalanceTripSchedule`의 `range:0:1` 미지원, `applyPendingReplan` 비동기 연타 충돌과 프리셋 `aria-pressed` 누락(실록 127호). 모두 v2.2.1 코드에서 재현한 뒤 고쳤다.
- **다음**: 여행 만들기(`#modal-create-trip`, A-6b) → 초안 편집 스튜디오(`#modal-trip-draft-studio`, A-6c) → 나머지 셸 구역(A-7) → `companion-ui.js` 분리(A-8).

## 29. 4단계 진행 결과 (v2.2.1) — 화면 분리 13차: 설정·테마·PWA 설치·안내 모달

- **옮긴 것**: `index.html`의 3-Way 테마 엔진, 설정 모달·Gemini API 키 관리, PWA 설치·시작 가이드 배너·설치 안내 모달, 버전 이력·후원·사용 가이드·백업 안내·개인정보 모달(약 820줄)을 `js/presentation/settings-ui.js`(`SulsulTravel.SettingsUI`)로 옮기고 `shell.switchView`를 `js/presentation/shell-actions.js`에 추가했다. 인라인 처리기 63곳 → `settings.*`·`shell.*`(UI01 409 → 346곳, `index.html` 259 → 196곳). `index.html`의 HTML01은 69 → 68곳, 새 파일은 0곳이다.
- **검증에서 고친 것**: 모달 간 전환(`설정 → 버전 이력`, `백업 안내 → 설정`, `AI 채팅 오류 → 설정`)이 `force=true` 없이 닫혀 350ms 가드에 걸리거나 잘못된 기본 탭(`theme`)으로 열리던 문제, 미등록 상태 신규 키 연결 테스트 무시·실패 시 기존 정상 키 덮어쓰기·`aiFallbackActive` 잔류, 미지 설정/설치 탭 입력 시 전체 패널 숨김 및 `aria-pressed` 누락, 인앱 브라우저 Chrome 인텐트 `scheme=https` 고정 및 escape 누락(실록 126호). 모두 v2.2.0 코드에서 재현한 뒤 고쳤다.
- **설정·설치·안내 모달 분리 완료**: A-5(v2.2.1).
- **다음**: 여행 만들기·일정 튜닝(A-6) → 나머지 셸 구역(A-7) → `companion-ui.js` 분리(A-8).

## 28. 4단계 진행 결과 (v2.2.0) — 화면 분리 12차: 내 여행 허브 화면

- **옮긴 것**: `index.html`의 허브 필터·검색·정렬·보기 전환·대표 사진·D-Day 배지·목록/히어로/표준 여행 카드 렌더링(약 970줄)을 `js/presentation/hub-view.js`(`SulsulTravel.HubView`)로 옮겼다. 인라인 처리기 35곳 → `hub.*`(UI01 444 → 409곳, `index.html` 294 → 259곳). `index.html`의 HTML01은 147 → 69곳(-78), 새 파일은 0곳이다.
- **검증에서 고친 것**: 외화 예산 원화 오표시 및 0원 예산 `₩500만` 하드코딩과 통화 무시 예산 정렬, 목록 카드 `(22일)` 하드코딩, `coverEmoji`·`startDate`·`endDate` HTML escape 누락·따옴표 ID `onclick` 파손·`coverPhoto` 스킴 미검증, 삭제된 국가 필터 잔류(실록 125호). 모두 v2.1.9 코드에서 재현한 뒤 고쳤다.
- **허브·통계 분리 완료**: 평생 여행 통계 대시보드(v2.1.9), 내 여행 허브 화면(v2.2.0).
- **다음**: 설정·공유·설치(A-5) → 여행 만들기·일정 튜닝(A-6) → 나머지 셸 구역(A-7) → `companion-ui.js` 분리(A-8).

## 27. 4단계 진행 결과 (v2.1.9) — 화면 분리 11차: 평생 여행 통계 대시보드

- **옮긴 것**: `index.html`의 `#modal-analytics` 열기·탭 전환과 `renderLifetimeAnalytics`·6대 지표 드릴다운(약 540줄)을 `js/presentation/lifetime-analytics.js`(`SulsulTravel.LifetimeAnalytics`)로 옮겼다. 인라인 처리기 20곳 → `lifetimeAnalytics.*`·`shell.closeModal`(UI01 464 → 444곳, `index.html` 314 → 294곳). `index.html`의 HTML01은 188 → 147곳(-41), 새 파일은 0곳이다.
- **검증에서 고친 것**: 쓰지 않는 `t.budgetKrw` 필드로 인해 모든 여행의 목표 예산·소진율이 `₩0만 / 0%`로 나오던 문제, 상태 분포 범례(`resolveTripStage`)와 표·드릴다운(`t.status`)이 불일치하던 문제, `startDate`·`endDate` escape 누락과 따옴표 ID `onclick` 구문 파손(실록 124호). 세 가지 모두 v2.1.8 코드에서 재현한 뒤 고쳤다.
- **다음**: 허브 목록·필터·카드·스와이프(v2.2.0) → 설정·공유·설치 → 여행 만들기·일정 튜닝 → 나머지 셸 구역 → `companion-ui.js` 분리.

## 26. 4단계 진행 결과 (v2.1.8) — 화면 분리 10차: 계획 탭 4차(큰 계획·구간 상세·서브탭)

- **옮긴 것**: `index.html`의 큰 계획 구조·구간 상세·편집 모달·`switchPlanSubTab`(약 350줄)과 `companion-ui.js`의 `setPlanPresentation`·`openPlanPresentation`을 `js/presentation/plan-blocks.js`(`SulsulTravel.PlanBlocks`)로 옮겼다. 인라인 처리기 25곳 → `planBlocks.*`·`shell.closeModal`(UI01 489 → 464곳, `index.html` 334 → 314곳, `companion-ui.js` 82 → 77곳, 새 파일 HTML01 0곳).
- **검증에서 고친 것**: 1일 구간 시작일 편집 시 잠긴 종료일이 옛 날짜로 저장되어 상세 헤더가 `4.15 – 4.10`으로 어긋나던 문제, 편집 저장 뒤 워크스페이스 상단 도시 수(`#stat-ws-places`)와 일정표가 갱신되지 않던 문제, 활성 여행이 없을 때 `buildBlocks`가 `TypeError`를 던지던 문제, 미지 서브탭 ID 전달 시 4개 뷰가 모두 숨겨지고 서브탭·상태 칩에 `aria-pressed`가 없던 문제(실록 123호). 네 가지 모두 v2.1.7 코드에서 재현한 뒤 고쳤다.
- **계획 탭 분리 완료**: 예약·도시 가이드(v2.1.4), 일정표(v2.1.5), 지도(v2.1.6), 노선도 모달(v2.1.7), 큰 계획·구간 상세·서브탭(v2.1.8). (`renderCompanionPlan`·`renderCompanionDetail` 마크업은 `companion-ui.js` 분리 시 함께 정리한다.)
- **다음**: 허브·평생 통계(복수 릴리스 분할) → 설정·공유·설치 → 여행 만들기·일정 튜닝 → 나머지 셸 구역 → `companion-ui.js` 분리.

## 25. 4단계 진행 결과 (v2.1.7) — 화면 분리 9차: 노선도 모달과 전역 3종 제거

- **옮긴 것**: `index.html`의 [4.5] 동적 관광 일러스트 노선도·위성 궤적 뷰어·공용 좌표 해석(`CITY_GEO_COORDS`·`getTripGeoData`, 약 1,000줄)을 `js/presentation/route-map.js`(`SulsulTravel.RouteMap`)로 옮겼다. 전역 `__routeMapIsGlobalAllTrips`·`__routeMapFocusCountry`·`__globalTripBoundsMap` 3종을 모듈 변수로 옮겨 `GLOBAL01` 허용 목록에서 지웠다(전역 8 → 5개). 인라인 처리기 17곳 → `routeMap.*`·`shell.closeModal`(UI01 506 → 489곳, HTML01 `index.html` 233 → 188곳, 새 파일 0곳).
- **검증에서 고친 것**: `'일정보기'` 버튼의 구 DOM ID 참조로 2일차 아코디언이 열리지 않던 문제, 국가 포커스 정렬 뒤 여행 간 커넥터가 원본 배열을 읽어 자기 자신을 연결하던 문제, `'전체 보기'` 뒤 위성 탭을 다녀오면 국가 하이라이트가 되살아나던 문제, 단일·전체 메트로와 위성 팝업의 HTML escape 누락(실록 122호). 네 가지 모두 v2.1.6 코드에서 재현한 뒤 고쳤다.
- **다음**: 큰 계획 카드·계획 블록 상세(10483~10984, `switchPlanSubTab` 포함) → 허브·평생 통계 → 설정·공유·설치.

## 24. 4단계 진행 결과 (v2.1.6) — 화면 분리 8차: 계획 탭 3차(지도)

- **옮긴 것**: `index.html`의 [2] Leaflet 인터랙티브 지도 엔진과 워크스페이스 전체 여행 궤적 보기(약 360줄)를 `js/presentation/plan-map.js`(`SulsulTravel.PlanMap`)로 옮겼다. 정적 남미 고정 칩 8개를 포함해 인라인 처리기 12곳 → `planMap.*`(UI01 518 → 506곳, HTML01 `index.html` 253 → 233곳, 새 파일 0곳).
- **검증에서 고친 것**: 지도 칩·핵심 스팟 목록·Leaflet 팝업의 HTML escape 누락과 따옴표 도시명 깨짐, 전체 여행 궤적 해제·여행 전환 시 `State.extraPolylines` 잔류와 버튼 표시 어긋남, 전체 여행 궤적에서 다른 여행 도시 칩 클릭 무반응(실록 121호). 세 가지 모두 v2.1.5 코드에서 재현한 뒤 고쳤다.
- **다음**: 계획 탭의 노선도([4.5], 두세 릴리스로 분할)와 큰 계획 카드·하위 탭 전환.

## 23. 4단계 진행 결과 (v2.1.5) — 화면 분리 7차: 계획 탭 2차(일정표)

- **옮긴 것**: `index.html`의 [1.1] 고도·날씨·복장 안내와 [1] 일정표(약 400줄)를 `js/presentation/plan-timeline.js`로 옮겼다. 인라인 처리기 16곳 → `timeline.*`(UI01 534 → 518곳). 장소 편집·완료·고정·삭제·튜닝 함수는 셸에 남고 일정표가 부른다.
- **검증에서 고친 것**: 모르는 장소에 지어낸 고도·날씨·복장(일정표와 오늘 화면), 경로 칸 escape 누락, 'ac' 부분 문자열로 인한 항공 오판(실록 120호). 세 가지 모두 v2.1.4 코드에서 재현한 뒤 고쳤다. 일자 펼침을 키보드로 쓸 수 있게 했다.
- **다음**: 계획 탭의 지도([2] Leaflet·[4.5] 노선도)와 큰 계획 카드. 하위 탭 전환은 셸에 남는다.

## 22. 4단계 진행 결과 (v2.1.4) — 화면 분리 6차: 계획 탭 1차(예약·도시 가이드)

- **옮긴 것**: `index.html`의 [3] 예약 가이드와 [4] 도시 가이드(약 450줄)를 `js/presentation/plan-guides.js`로 옮겼다. 인라인 처리기 5곳 → `guides.*`(UI01 539 → 534곳).
- **검증에서 고친 것**: 스팟 모아보기의 escape 누락(공유 사본으로 스크립트 실행 가능), v1.9.0 뒤 비어 있던 남미 예약 체크리스트, 도시 가이드에 남은 개인 일정 날짜, 준비물 체크 뒤 예약 가이드를 다시 그리지 않던 문제, 그리는 동안의 자료 변경(실록 119호). 다섯 가지 모두 v2.1.3 코드에서 재현한 뒤 고쳤다.
- **다음**: 계획 탭의 일정표([1.1]·[1]), 지도([2]·[4.5] 노선도), 큰 계획 카드. 하위 탭 전환(`switchPlanSubTab`)은 셸에 남아 `SulsulTravel.PlanGuides`를 부른다.

## 21. 4단계 진행 결과 (v2.1.3) — 화면 분리 5차: 가계부 3차(지출 입력창)

- **옮긴 것**: `index.html`의 [11] 지출 입력 폼(약 550줄)을 `js/presentation/expense-editor.js`와 합쳐 `SulsulTravel.ExpenseEditor`로 묶었다. 전역 `ExpenseFormState`와 지출 입력 전역 함수 36개가 사라졌고, 셸(창 닫기 확인·영수증·AI 영수증 반영·Esc)과 `expenses-tab.js`·`budget-ui.js`·`mobile-navigation.js`, 검사 세 개가 새 이름을 부른다. 인라인 처리기 25곳 → `expense.*`(UI01 564 → 539곳).
- **검증에서 고친 것**: AI 영수증 통화가 목록에 없으면 원화로 저장되던 문제(없는 함수를 typeof로 확인), 카드·현금 전환 때 지갑 카드 표시 불일치, 예전 내역 편집 때 결제수단이 비던 문제(실록 118호). 네 가지 모두 v2.1.2 코드에서 같은 조작으로 재현한 뒤 고쳤다.
- **가계부 분리 완료**: 가계부 탭·환전·환율 관리(v2.1.1), 초기 자산·통화 선택·통계(v2.1.2), 지출 입력창(v2.1.3). 셸에는 공용 환율 계산(`CURRENCY_INFO`·`getCurrencyRate`·`getCurrencySymbol`·`calculateTripWallets`), 지출 삭제, 영수증 사진·AI 처리([16])가 남는다. 공용 환율 계산은 5단계에서 도메인 모듈로 옮긴다.
- **다음**: 계획 화면(타임라인·지도·예약 가이드·도시 가이드) → 허브·통계 → 설정·공유·설치 → `companion-ui.js` 분리.

## 20. 4단계 진행 결과 (v2.1.2) — 화면 분리 4차: 가계부 2차

- **옮긴 것**: `index.html`의 [11.2] 초기 자산·예산 창과 [11.3] 통화 선택 창(약 515줄)을 `js/presentation/budget-ui.js`로, [11-B] 사용내역 통계(약 270줄)를 `js/presentation/expense-analytics.js`로 옮겼다. 인라인 처리기 30곳 → `budget.*`·`analytics.*`·`shell.*`(UI01 594 → 564곳). `getCurrencySymbol`은 공용이라 [5]로 옮겨 셸에 남는다.
- **검증에서 고친 것**: 초기 자산 창이 저장 전에 화면의 여행 자료를 바꾸던 문제와 입력 유실, 통계 막대 너비와 글자 금액 합계(실록 117호). 네 가지 모두 v2.1.1 코드에서 같은 조작으로 재현한 뒤 고쳤다.
- **다음(v2.1.3)**: 지출 입력창([11])을 `expense-editor.js`와 합친다. 검사들이 이 파일의 전역 함수(`compressExpensePhoto` 등)를 바꿔 끼워 고장을 재현하므로, 이름 공간으로 옮길 때 그 주입 지점을 함께 옮긴다.

## 19. 4단계 진행 결과 (v2.1.1) — 화면 분리 3차: 가계부 1차

- **옮긴 것**: `index.html`의 가계부 탭 본문(약 395줄)과 환전 창·[5.1] 환율 관리(약 460줄)를 `js/presentation/expenses-tab.js`·`exchange-ui.js`로 옮겼다. 창 닫기는 공통 `shell-actions.js`. 인라인 처리기 49곳 → `expenses.*`·`exchange.*`·`shell.*`(UI01 643 → 594곳).
- **남긴 것**: 공용 환율 계산(`CURRENCY_INFO`·`getCurrencyRate`·`calculateTripWallets`)은 셸에 둔다. 오늘 화면·지출 편집기·검사가 함께 쓰므로 5단계(중복 정리)에서 도메인 모듈로 옮긴다.
- **검증에서 고친 것**: 목록의 자료 값 escape 누락(실록 116호). 지출 편집기 검사의 화면 오류 주입이 실제로 걸리는지 확인.
- **다음(가계부 2차)**: 초기 자산·예산 창([11.2]), 통화 선택 창([11.3]), 지출 입력창([11], `expense-editor.js`와 합침), 사용 통계([11-B]).

## 18. 4단계 진행 결과 (v2.1.0) — 화면 분리 2차: 기록 탭

- **옮긴 것**: `index.html` [6] 구역(약 180줄)과 하루 회고 사진 삭제를 `js/presentation/journal-tab.js`(`SulsulTravel.JournalTab`)로 옮겼다. 인라인 처리기 15곳을 `journal.*` 동작 14개로 바꿨다(UI01 658 → 643곳, HTML01 `index.html` 451 → 444곳, 새 파일 0곳).
- **부르는 쪽**: 셸(키보드 날짜 이동·큰 계획 카드·AI 윤문 전 저장), `activity-journal.js`·`moment-journal.js`(저장 뒤 다시 그리기), `companion-ui.js`(오늘 화면의 '하루 회고 작성')가 새 API를 부른다.
- **검증에서 고친 것**: 전역 함수를 바꿔 끼워 화면 오류를 재현하던 `record-persistence` 검사가 새 경로에서도 실제로 고장을 일으키는지 확인하고, 주입 횟수를 검사에 넣었다(실록 115호).
- **다음**: 가계부(지출·환전·예산·통화 선택). 가장 큰 화면이라 둘 이상의 릴리스로 나눈다.

## 17. 4단계 진행 결과 (v2.0.9) — 화면 분리 1차: 동작 위임과 준비물 화면

- **4단계 진행 방식**: 7절대로 화면 하나씩 옮기고 그때마다 그 화면의 브라우저 회귀를 통과시킨다. 옮기는 화면 파일은 `js/presentation/<화면>.js`의 classic script(IIFE)로 두고 셸 함수와 `State`는 부를 때 읽는다. 모든 화면이 옮겨지기 전까지 셸의 전역 함수와 인라인 스크립트가 함께 살아 있어야 하므로, 브라우저 기본 ES 모듈(`type="module"`, 늦게 실행되고 전역을 나누지 않음)로의 전환은 마지막에 판단한다.
- **동작 위임**: `js/presentation/ui-actions.js`. 버튼은 `data-on-click`·`data-on-change`·`data-on-input`에 `이름공간.동작`을 적고, 화면 파일이 `UiActions.define`으로 등록한다. 등록되지 않은 이름은 오류로 드러난다. 이름은 처음에 `data-action`으로 정했으나 오늘 화면이 이미 같은 속성을 CSS 순서 표식으로 쓰고 있어 나눴다(새 브라우저 검사가 발견).
- **준비물 화면**: `js/presentation/checklist-tab.js`로 옮기며 먹통 버튼 세 개를 고쳤다. 보기 전환(v1.8.4부터 없는 함수), 예약 가이드의 준비물 체크(v1.1.7부터 없는 함수, 체크가 저장되지 않음), 예약 가이드의 '준비물 추가'(v1.1.7부터 없는 창). 준비물을 추가할 방법이 없었으므로 추가 창과 상세 창의 안전 삭제를 만들었다.
- **검사 규칙**: UI01(파일별 인라인 처리기 수, 시작값 658곳 — `index.html` 498, `companion-ui.js` 83 …), UI02(없는 함수·등록되지 않은 `data-on-*` 이름·없는 창). UI02를 v2.0.8 코드에 돌려 세 버튼(4군데)을 모두 찾는 것을 확인했다.
- **검증**: 새 `checklist-tab` 8개 검사(실제 클릭), 경계 검사 단위 5건 추가, 기존 단위·브라우저 회귀와 `tools-verify.ps1`.
- **다음 화면 순서(제안)**: 기록 탭(하루 회고·순간 기록 목록, 인라인 처리기 13곳) → 가계부(지출·환전·예산·통화 선택, 약 2,500줄) → 계획(타임라인·지도·예약 가이드·도시 가이드) → 허브·통계 → 설정·공유·설치 안내 → `companion-ui.js`(오늘 HUD·SOS·캡슐·매거진·택시·환율)와 렌더 중 구조 보정 저장의 부팅 정규화 이동 → 디자인 토큰과 `!important` 정리. 화면마다 그 화면의 인라인 처리기를 0으로 만들고 UI01 기준값을 낮춘다.

## 16. 3단계 진행 결과 (v2.0.8) — 여행 자료 IndexedDB 이전(3b 2차)

- **저장 구조**: `js/infrastructure/storage/idb-trip-repository.js`. DB `sulsul-travel-trips-v1`에 여행 하나를 레코드 하나(`{slot, json}`)로 두고, `meta.doc`에 순서와 버전을 둔다. json은 옛 문서 안 여행 하나와 같은 직렬화 문자열이다. 그래서 이전 대조·백업·사진 준비가 지금까지와 같은 원문을 쓴다. 저장할 때는 바뀐 여행만 쓰고, 다른 창 충돌은 같은 거래 안에서 읽은 버전으로 가른다.
- **계획과 다르게 한 것**: 7절의 계획은 trips·days·items·records·expenses로 나누는 것이었다. 이번에는 여행 단위로만 나눴다. 문서 한도 해소, 바뀐 것만 쓰기, 거래 단위 원자성은 여행 단위로 충분하다. 일정·기록을 다시 나누면 읽을 때마다 조립해야 하고, 참조 일관성을 새로 지켜야 한다. 기록을 필요할 때 읽어야 할 만큼 커지면(화면 분리와 함께) 기록 저장소를 따로 나눈다.
- **이전**: 원문 보관(`before-trip-store`) → 한 거래 복사(다른 창이 먼저 옮겼으면 하지 않음) → 다시 읽어 대조 → 옛 문서 표시(줄바꿈) → 채택 표시(`st_trip_store_v1`). 손상 문서는 옮기지 않고 지금까지처럼 복구 모드로 시작한다.
- **구버전과 함께 사는 법**: 업데이트 중 열린 구버전 창은 원문 충돌로 저장을 거절당한다. 되돌린 구버전은 옮길 때의 자료로 열리고, 그 변경은 새 버전이 따로 보관한다. 옛 문서는 30일 뒤 지운다. 채택한 뒤 IndexedDB가 열리지 않으면 저장을 거절한다.
- **검증**: 새 `trip-store-idb` 8개 검사(실제 v2.0.7 앱 포함). 기존 브라우저 회귀 28종, 단위 258개, `tools-verify.ps1` 통과. 기존 검사는 저장 결과를 `readRaw()`로 확인하도록 바꿨다. 저장 실패 주입은 검사용 다리(`tests/helpers/playwright.cjs`)로 IndexedDB 저장에도 적용했다.
- **남은 것**: 실제 휴대폰·iOS Safari 확인. 사진 많은 공유 사본 가져오기의 사진 보관소 경유. 앱을 열 때 모든 기록 사진을 읽는 문제(4단계 화면 분리와 함께 필요할 때 읽기). 3단계는 이것으로 마친다.
