# 📜 술술체인지스 (Sulsul-Travel Changes & Version History)

본 문서는 **술술트래블 (Sulsul-Travel)**의 모든 버전별 변경 내역(신규 기능, 개선 사항, 버그 수정, 아키텍처 개편)을 엄격하게 기록하는 **공식 변경 이력서(CHANGELOG)**입니다.

모든 버전 번호는 [Semantic Versioning 2.0.0](https://semver.org/) 및 `술술트래블신록`의 버전 관리 원칙(`주.부.수`)을 엄격히 준수합니다.

---

## 📌 버전 관리 원칙 (Release Protocol: 술술 오도미터 순차 올림 원칙)
1. **버전 표기**: `v주.부.수` (예: `v1.0.0`)
2. **순차 올림 규칙 (Odometer Roll-over Model)**:
   - **제일 뒷자리부터 +1씩 전진**: 기능 추가, 버그 수정, 아키텍처 개편 등 릴리즈 규모와 무관하게 **모든 릴리즈는 항상 제일 뒷자리(`수`)부터 정확히 +1씩만 순차적으로 증가**합니다. 임의로 중간이나 앞자리를 건너뛰는 것을 금지합니다.
   - **자릿수 올림 (Carry-over at 9)**:
     - 제일 뒷자리(`수`)가 **9**에 도달한 다음 릴리즈에서만 바로 앞자리(`부`)를 `+1` 올리고 뒷자리(`수`)를 `0`으로 리셋합니다 (`v1.0.9` $\rightarrow$ `v1.1.0`).
     - 마찬가지로 중간 자리(`부`)가 **9**에 도달한 다음 릴리즈에서만 `주(Major)`를 `+1` 올리고 나머지를 `0`으로 리셋합니다 (`v1.9.9` $\rightarrow$ `v2.0.0`).
   - **순차 흐름 예시**: `v1.0.0` $\rightarrow$ `v1.0.1` $\rightarrow$ `v1.0.2` $\rightarrow$ ... $\rightarrow$ `v1.0.9` $\rightarrow$ `v1.1.0` $\rightarrow$ `v1.1.1`
3. **서비스 워커 캐시 갱신**:
   - 버전이 올라갈 때마다 `sw.js`의 `const V = 'st-shell-vX.Y.Z'`를 동일하게 갱신하여 클라이언트의 캐시 무효화를 보장합니다.
4. **버전 4중 동기화**:
   - `index.html`, `sw.js`, `CHANGELOG.md`, `술술트래블신록.md`의 최신 버전을 동일하게 유지하며 `tools-verify.ps1`로 검사합니다.

---

## [Unreleased]
### Planned
- [x] 항공권/호텔 예약 바우처 자동 파싱 일정 등록 (v2.5.9 완료)
- [x] 여행 동행자 실시간 음성 메모 AI 다이어리 자동 변환 (v2.6.0 완료)

## [v2.8.9] - 2026-12-25
### Added
- **위치 정하기**: 앱이 자리를 모르는 도시는 지도 카드의 '지도에서 위치 정하기'를 누른 뒤 지도를 눌러 정합니다. 아는 도시의 위치도 바꿀 수 있고, 정한 위치는 지울 수 있습니다. 여행 사본을 보내면 함께 갑니다.
### Changed
- 지도는 여행의 도시가 모두 들어오게 열립니다. 도시가 하나면 그 도시, 도시를 정하지 않았으면 나라 전체를 보입니다.
- 지도 카드에 안내 자료가 없는 도시는 지어낸 추천 대신 그 도시에 넣은 내 일정을 보입니다.
- 남미 여행의 '10대 거점 도시 가이드'는 '도시 가이드'로 바뀌고, 여행하는 나라의 도시만 보입니다.
### Fixed
- 새 여행의 지도가 엉뚱한 곳에서 열렸습니다. 고를 수 있는 도시 754곳 가운데 제자리는 40곳뿐이었고, 360곳은 나라 한가운데, 336곳은 대부분 한국 같은 다른 나라에 표시됐습니다.
- 이름의 일부가 같은 도시로 잘못 알아봤습니다. 인도의 '레'가 톨레도로, 키프로스의 '리마솔'이 페루 리마로 갔습니다.
- 페루·칠레·아르헨티나 여행을 만들면 고른 도시 대신 안내 자료의 도시 9곳이 저장됐습니다. 이미 그렇게 저장된 여행은 열 때 여행하는 나라의 도시만 남깁니다.
- 도시가 둘 이상인 여행의 도시 목록에 '일본' 같은 나라 이름이 섞였습니다.
- 구글 지도 길찾기가 국가를 '대한민국'으로 붙여 찾던 경우를 고쳤습니다.
- 밝은 테마에서 고른 도시 칩과 '전체 여행 궤적' 글자가 배경에 묻혔습니다.
- 여행지 안내 파일 셋의 주소에 버전이 없어, 이 파일이 바뀐 판으로 업데이트한 첫 화면에서 안내가 빠질 수 있었습니다.
### Internal
- 도시의 좌표는 `domain/place-coords.js` 한 곳에서만 정합니다. 기본 안내·지도·노선도·현장 도구가 따로 갖고 있던 좌표표와 한국을 기본값으로 쓰던 코드를 지웠습니다.
### Tests
- 고를 수 있는 도시가 모두 그 나라 안의 제자리에 있는지 보는 `place-coords.test.mjs`를 새로 만들고, 여행 만들기 창으로 만든 여행의 지도를 여는 검사를 더했습니다.
- `contrast.browser.cjs`가 첫 화면만 재고 여행 안의 다섯 탭은 재지 않던 것을 고쳤습니다. 다시 재니 흐린 글자는 없었습니다.
- 우리가 고치는 js·css의 주소에 버전이 빠지면 단위 검사가 실패합니다.

## [v2.8.8] - 2026-12-25
### Added
- **도시로 여행지 찾기**: '오사카 · 일본'을 누르면 나라와 도시가 함께 담깁니다. 타이페이·냐짱·쓰시마·LA처럼 다르게 적어도 찾고, 구마모토·오타루·통영 등 도시 19곳을 더했습니다. 목록에 없는 도시는 어느 나라인지 묻습니다.
- **받은 링크로 열기**: 첫 화면과 '동행·백업'에서 링크를 붙여 넣습니다. 메신저 안에서 열린 링크는 저장하기 전에 그 안에만 남는다고 알립니다.
- **주소나 현지어 이름**: 일정에 적어 두면 기사님 카드에 크게 보이고 지도 검색에도 씁니다.
- **메모 빼기**: 여행 사본을 보낼 때 일정·거점 카드·지출에 적은 메모를 모두 뺄 수 있습니다.
### Changed
- 새 순간 창은 글과 사진이 먼저 나오고 날짜·시각·일정 연결·공유 표시는 한 줄로 접힙니다. 오늘 일정이면 지금 시각에 가까운 것을 미리 연결합니다.
- 여행 만들기에서 예산과 여행 성격을 미리 채우지 않습니다. 예산이 없으면 가계부는 남은 돈 대신 쓴 돈을 보입니다. v2.8.7까지는 정하지 않은 예산을 850만 원으로 보였습니다.
- 함께 쓴 지출만 보낼 때 지출의 메모·영수증·결제 수단·지갑을 뺍니다.
- 기사님 카드에는 이름과 주소만 크게 보이고 내 메모는 카드 밖에 접어 둡니다.
### Fixed
- 받은 계획: 셋이 함께 고치면 남이 넣은 일정·날·지출을 지우자고 하던 문제, 보낸 뒤 내가 고친 곳을 상대가 바꾼 것으로 보던 문제를 고쳤습니다.
- 받은 계획: 새 날로 옮긴 일정의 바뀐 칸이 빠지거나, 통화가 바뀐 지출의 지갑이 남거나, 내 메모와 영수증이 지워지던 문제를 고쳤습니다.
- 직접 만든 여행은 어느 나라든 오늘 탭의 현지 시각이 서울 시각이었습니다. 남은 시간도 틀렸습니다.
- 달력 파일의 비행이 떠난 곳의 시각으로 끝났습니다. 여러 나라를 도는 여행은 돌아오는 시각도 틀렸습니다.
- 밝은 테마에서 긴급 전화·기사님 카드·매거진 등 창 9곳의 글자가 배경에 묻혔습니다.
- 목록에 없는 도시를 넣으면 그 이름의 나라가 생기고 통화가 달러로 바뀌었습니다.
- 붙여넣은 일정에서 '22:00' 다음의 '새벽 1시'가 그날 맨 앞으로 갔고, '(09:00 오픈)'의 시각을 가는 시각으로 읽었습니다.
### Internal
- 여행지 시간대는 `domain/trip-zone.js`, 받은 사본의 기준은 `domain/share-base.js`, 여행지 찾기는 `presentation/destination-search.js` 한 곳에서 정합니다.
### Tests
- 세 테마에서 화면과 창의 글자 대비를 재는 `contrast.browser.cjs`를 새로 만들고, 셋이 주고받는 계획·시간대·도시 찾기·받은 링크·순간 창 검사를 더했습니다.

## [v2.8.7] - 2026-12-25
### Added
- **바뀐 계획 확인**: 이미 가진 여행의 새 판을 링크나 파일로 받으면 바뀐 곳을 날짜별로 보여 주고, 체크한 곳만 반영합니다.
  - 서로 다른 곳을 고쳤으면 둘 다 남습니다. 나도 고친 곳과 다녀온 곳은 표시하고 미리 체크하지 않습니다.
  - 내 기록·사진·완료 표시·지갑·내가 넣은 일정은 바꾸지 않습니다. 반영한 직후에는 한 번에 되돌립니다.
  - 동행이 고쳐 돌려보낸 판을 열면 처음 만든 사람에게는 동행이 고친 곳만 보입니다.
  - 예전처럼 '새 여행으로 따로 추가'할 수도 있습니다.
- **함께 쓴 돈**: 지출에 낸 사람과 함께한 사람을 적습니다. 켜지 않은 지출은 예전과 같습니다.
- **정산**: 지출 탭에서 누가 누구에게 얼마를 보낼지 셈합니다. 원화로 모으거나 통화별로 나눠 보고, 결과를 글로 보내거나 복사합니다. 두 번 들어간 사람은 이름을 같게 고쳐 합칩니다.
- **함께 쓴 지출만 보내기**: 여행 사본에 나누지 않은 지출과 환전, 지갑을 빼고 넣습니다.
### Changed
- 동행이 낸 지출은 내 지갑 잔액에서 빼지 않습니다. 가계부의 총 지출에는 함께 쓴 돈이 모두 들어갑니다.
- 지출 탭의 도구에 '정산'이 더해져 네 칸이 되었고, 390px보다 좁은 화면에서는 두 줄로 놓입니다.
### Fixed
- 화면보다 긴 '여행 사본 보내기'와 '설치 안내' 창을 안에서 넘겨 볼 수 없어 아래쪽 버튼을 누르지 못했습니다.
### Tests
- `share-update.browser.cjs`·`expense-split.browser.cjs`와 `trip-update`·`expense-split` 단위 검사를 새로 만들고, `trip-share.browser.cjs`에 함께 쓴 지출만 보내기와 긴 창 넘기기를 더했습니다.

## [v2.8.6] - 2026-12-25
### Added
- **여러 줄 붙여넣기**: 블로그·메모·표에서 복사한 글을 날짜별 일정으로 나눕니다. 세부 일정, 비어 있는 큰 계획, '새 일정 추가' 창에서 엽니다.
  - 넣기 전에 시각·이름·넣을 날을 고치고, 줄을 빼거나 앞 일정의 메모로 옮깁니다. 여행에 없는 날짜는 날을 고르기 전에는 넣지 않습니다.
  - 오전·오후가 없어 짐작한 시각과 이미 있는 이름은 표시합니다. 한 번에 200개까지 넣고 한 번에 되돌립니다.
- **저장하고 계속 추가**: 창을 닫지 않고 다음 일정을 적습니다. 고른 날과 넣을 위치를 이어 갑니다.
- **시간이 겹쳐요**: 겹치는 일정이 있는 날과 그 일정에 무엇과 겹치는지 적습니다. 저장은 막지 않습니다.
- **일정 시작 고르기**: 새 여행을 만들 때 빈 일정·AI 초안·예시 일정 가운데 고릅니다.
- **이곳으로 여행 만들기**: 방문 지도의 지역 상세에서 나라·도시와 찜한 이유를 채운 채 새 여행 창을 엽니다.
- **달력에 넣기**: 여행 도구와 여행 사본 보내기 창에서 달력 파일(.ics)을 받거나 다른 앱으로 보냅니다. 여행지 시각을 서머타임까지 맞춰 적고, 시간대를 모르는 일정은 몇 개인지 알립니다. 메모와 팁은 고를 때만 넣습니다.
### Changed
- AI 키가 없으면 새 여행은 빈 일정으로 시작합니다. 전에는 시간대별 예시 문구로 채웠습니다.
- 도시를 하나만 골라 빈 일정으로 만들면 하루의 도시를 나라 이름이 아니라 그 도시로 적습니다.
- 펼쳐 둔 날은 일정을 저장한 뒤에도 펼쳐 둡니다.
- 새 여행 창을 열어 둔 값 그대로 닫으면 묻지 않습니다.
### Fixed
- 기록이 없는 지역의 상세에 '방문 NaN회'가 나왔습니다.
### Tests
- `quick-plan.browser.cjs`·`trip-calendar.browser.cjs`와 `itinerary-lines`·`schedule-overlap`·`trip-calendar` 단위 검사를 새로 만들고 `create-trip.browser.cjs`에 빈 시작과 방문 지도 경로를 더했습니다.

## [v2.8.5] - 2026-12-25
### Added
- **에세이에 담을 기록 고르기**: 기록 탭의 '에세이로 옮겨 쓰기'에서 순간·일정 기록·하루 회고와 사진을 골라 시간 순서로 옮깁니다. 여러 날을 고르면 날짜 줄이 붙습니다. 시각과 장소는 빼고 옮길 수 있습니다.
  - 저장하지 않은 하루 회고도 화면에 보이는 글 그대로 옮깁니다. 사진은 사본을 만들고 원래 기록은 고치지 않습니다.
  - 여행에 기록이 하나뿐이면 묻지 않고 바로 옮깁니다. '빈 글로 시작'도 고를 수 있습니다.
- **여행 기록에서 담기**: 쓰고 있는 에세이 끝에 기록을 더합니다. 에세이 편집 화면에서 연결할 여행을 고르거나 바꿀 수 있습니다.
- **이 여행의 에세이**: 기록 탭에서 그 여행과 이은 에세이를 봅니다. 홈의 찾기에도 에세이가 나옵니다.
- **에세이 글 보내기**: 제목·날짜·지역·본문을 휴대폰 공유 창이나 복사로 보냅니다. 사진과 꼬리표는 넣지 않습니다.
- **여행 이야기에 에세이 넣기**: PDF·Markdown·글 파일에 넣을 에세이를 고릅니다. 고르지 않으면 예전과 같습니다. 비공개로 표시한 글은 목록에 그렇게 적습니다.
### Changed
- 에세이를 읽는 화면에서 글과 사진이 먼저 나오고, 보내기와 공개 범위 표시는 그 아래에 둡니다.
- 에세이 찾기는 낱말을 띄어 쓰면 모두 든 글을 찾습니다.
### Fixed
- 순간과 사진만 남긴 날에 '에세이로 옮겨 쓰기'를 누르면 본문이 비고 사진이 옮겨지지 않았습니다.
- 한 줄로 만든 글 제안이 본문에 이미 있는 한 줄을 되풀이했습니다.
### Tests
- `trip-essays.browser.cjs`·`essay-source.test.mjs`를 새로 만들었습니다.

## [v2.8.4] - 2026-12-24
### Added
- **일정을 글로 보내기**: 하루 또는 전체 일정을 날짜·시간·장소만 담은 글로 만듭니다. 보낼 글을 먼저 보여 주고 휴대폰 공유 창이나 복사로 보냅니다. 오늘 탭의 '하루의 흐름' 옆과 여행 사본 보내기 창에 버튼이 있습니다.
  - 메모·팁·숙소와 예상 비용은 창을 열 때마다 꺼져 있습니다. 취소하거나 보류한 일정은 빼고 몇 개를 뺐는지 알립니다.
  - 한국과 시각이 다른 여행지면 '시각은 현지 기준입니다'를 붙입니다.
- **설명·메모·팁을 뺀 링크**: 여행 사본 링크가 한도(2,000자)를 넘고, 이 내용을 빼면 한도에 들 때 버튼이 나타납니다.
- **앱 소개 정보**: 메신저에 앱 주소나 여행 사본 링크를 붙였을 때 쓰이는 제목·설명·그림(`og-image.jpg`)을 넣었습니다. 여행 이름과 내용은 담지 않습니다.
### Changed
- 여행 사본 링크가 2,000자를 넘을 여행은 더 줄인 형식으로 만듭니다. 가상 여행으로 재니 5일×4곳은 2,079자에서 1,015자, 10일×5곳은 3,288자에서 1,257자가 됐습니다. 짧은 여행은 예전 형식 그대로라 옛 버전도 엽니다.
- 여행 사본 보내기 창에서 보내는 버튼과 '받은 여행 열기'를 나눴습니다.
### Fixed
- 사진이 든 기록을 고르고 링크를 누르면 만들 수 없는 링크를 압축하느라 화면이 멈출 수 있었습니다. 이제 압축하지 않고 바로 알립니다.
- 메신저가 주소를 자르거나 글자가 바뀐 링크를 알아보고, 여행을 만들지 않고 이유를 알립니다(줄인 형식).
### Tests
- `trip-text.browser.cjs`·`trip-text-link.test.mjs`를 새로 만들고 `trip-share`를 고쳤습니다.

## [v2.8.3] - 2026-12-24
### Added
- **이 일정으로 새 여행**: 여행 관리 창(카드의 더보기)에서 지난 여행의 일정·거점·준비물·메모·예산을 가져와 새 여행을 만듭니다. 지출, 기록, 사진, 완료·취소 표시는 가져오지 않습니다. 출발일을 비우면 날짜 미정으로 둡니다.
- **공유 표시한 순간만 보내기**: 여행 사본을 보낼 때 기록을 '보내지 않음 / 공유 표시한 순간만 / 모든 기록' 중에서 고릅니다. 처음은 늘 '보내지 않음'입니다.
- 기록 탭에 **일정에 없는 날짜의 기록**이 따로 보입니다. 예전에는 저장은 되어 있어도 기록 탭에서 찾을 수 없었습니다.
### Fixed
- '초안 편집'에서 출발일을 바꾸면 하루 일정의 날짜도 함께 옮깁니다. 예전에는 기간만 바뀌어 여행 2일째에 오늘 탭이 4일째 일정을 보였습니다. 옮긴 직후 되돌릴 수 있고, 기록이나 지출이 있으면 먼저 묻습니다.
- '큰 계획 편집'에서 날짜를 바꾸면 여행 기간도 따라갑니다. 예전에는 여행 중인데 '완료'로 보였습니다.
- 버킷리스트에 날짜를 넣으면 예정 여행으로 바뀝니다.
- 출발일을 종료일 뒤로 옮기면 여행 길이를 지켜 종료일도 옮깁니다.
### Changed
- 이미 기간과 하루 날짜가 어긋난 여행은 저절로 고치지 않고, 일정 탭과 오늘 탭에서 어느 쪽에 맞출지 묻습니다.
- 에세이의 '링크 공유·공개'는 실제로 링크나 공개할 곳이 없어 '지인용·공개용'으로 바꿨습니다. 이미 고른 값은 그대로입니다.
- 설정 창과 동행·백업 화면의 사본 링크는 늘 일정만 담습니다.
### Removed
- 부르는 버튼이 없던 여행 전체 복제 함수(`duplicateTrip`·`cloneTrip`).
### Tests
- `trip-dates.browser.cjs`·`trip-dates.test.mjs`를 새로 만들고 `trip-share`·`trip-actions`·`travel-essays`를 넓혔습니다.

## [v2.8.2] - 2026-12-24
### Added
- **쓰던 글 되살리기**: 저장하지 않은 채 앱이 꺼지면 다음에 열 때 화면 아래에서 '이어 쓰기 / 버리기 / 나중에'를 묻습니다. 하루 회고, 순간 기록, 일정 기록, 지출·수입, 에세이, 방문 기록, 퀵 캡슐 일곱 곳입니다. 묻지 않고 여행에 저장하지는 않습니다.
### Changed
- 퀵 캡슐에 적은 글이 있을 때 창을 닫으면 다른 창처럼 먼저 확인합니다.
### 알아 둘 점
- 새로 고른 사진은 보관하지 않습니다. 일정 추가·여행 만들기·환전 창의 입력도 아직 대상이 아닙니다.
### Tests
- `draft-recovery.browser.cjs`: 일곱 화면에서 글을 쓰다 창을 강제로 닫고 새로 열기, 저장·닫기 뒤 정리, 버리기 되돌리기, 다른 창의 글, 사라진 여행, 깨진 보관분.

## [v2.8.1] - 2026-12-24
### Added
- **기기 설정 테마**: 처음 켠 기기는 휴대폰의 밝은·어두운 화면을 따라 모던과 딥 블랙을 바꿉니다. 이미 쓰던 테마는 바꾸지 않습니다. 설정의 테마 단추에 '기기 설정'을 더했습니다.
### Changed
- **작은 글자**: 홈·탭·창에서 11px보다 작던 글자(견본 여행 기준 102곳)를 11px로 키웠습니다. 잘리던 창 설명 세 줄은 줄을 바꿔 보여 줍니다.
- 뒤로가기는 ✕·Esc와 같은 절차로 창을 닫습니다. 일정 조정 검토를 어느 길로 닫아도 '기존 계획을 유지합니다'를 알립니다.
### Tests
- `device-theme.browser.cjs`: 첫 실행 테마, 기기 설정 변경, 직접 고른 테마, 사진과 창을 닫는 순서. `small-text.browser.cjs`: 320px에서 모든 탭과 창의 글자 크기와 넘침.

## [v2.8.0] - 2026-12-23
### Added
- **키보드로 창 쓰기**: 창 33개와 큰 계획 상세를 열면 초점이 안으로 들어가고, Tab·Shift+Tab이 창 안에서만 돕니다. 닫으면 창을 연 버튼으로 돌아갑니다. 키보드로 지우면 초점이 '되돌리기' 버튼으로 갑니다.
- **화면 읽기**: 모든 창이 이름 있는 대화상자로 읽힙니다. 이름이 없던 입력칸 45개에 라벨을 잇거나 이름을 붙였습니다.
### Fixed
- 겹친 창에서 Esc를 누르면 문서 순서가 아니라 나중에 연 창부터 닫힙니다.
### Tests
- `modal-focus.browser.cjs`: 모든 창의 초점·역할·이름, Tab 순환, 닫은 뒤 초점, 겹친 창, 되돌리기, 입력칸 이름을 봅니다.

## [v2.7.9] - 2026-12-23
### Added
- **지출 찾기**: 지출이 10건을 넘으면 목록 위에 찾기 칸이 나옵니다. 이름·메모·분류(식비·교통 등)·통화·금액·날짜(8월, 12일, 8/12)로 찾고, 건수와 합계를 알립니다. 찾은 목록에서 바로 고치고 지울 수 있습니다.
- **장소 찾기**: 홈의 여행 검색이 일정에 넣은 장소의 이름과 메모도 찾습니다. '찾은 장소'를 누르면 그날 계획에서 그 장소를 보여 줍니다. 완료해 접힌 일정은 펼칩니다.
### Tests
- `record-search.test.mjs` 4개와 `record-search.browser.cjs`: 찾기 규칙, 찾은 목록의 편집·삭제 대상, 새 지출이 가려지지 않는지, 장소로 이동, 320px 배치를 봅니다.

## [v2.7.8] - 2026-12-23
### Added
- **삭제 되돌리기**: 여행(이전 기본 초안 포함), 지출·수입, 환전, 준비물, 일정 기록, 순간 기록, 캡슐, 하루 회고 사진, 방문 기록, 에세이를 지운 직후 10초 동안 화면 아래에 '되돌리기'가 나옵니다. 원래 자리에 사진까지 되살립니다. 누르려는 동안(초점·마우스)에는 사라지지 않습니다.
### Changed
- 여행을 지울 때 사진 보관본과 임시 일기는 되돌리기 시간이 끝난 뒤에 정리합니다. 그 전에 앱이 닫히면 다음에 열 때 이어서 정리합니다.
- 확인 창의 "되돌릴 수 없습니다"를 실제 동작에 맞게 고쳤습니다. 가상 예제는 언제든 다시 추가할 수 있어 되돌리기를 붙이지 않았습니다.
### Tests
- `undo-delete.browser.cjs`: 10가지 경로의 저장본이 지우기 전과 글자까지 같은지, 사진 보관본의 정리 시점, 저장 실패 뒤 다시 되돌리기, 320px 배치를 봅니다.

## [v2.7.7] - 2026-12-23
### Fixed
- **앱 열기**: 연결은 됐는데 응답이 없는 망에서 설치한 앱이 열리지 않던 것을 고쳤습니다. 저장된 앱이 있으면 네트워크를 2초만 기다립니다. 4xx·5xx 응답에도 서버 오류 화면 대신 저장된 앱을 엽니다. 새 버전은 지금처럼 앱을 연 뒤 알립니다.
- **Gist 백업·복원**: 제한 시간이 없어 버튼이 '백업 중…'에서 멈췄습니다. 백업은 30초에 크기만큼 더한 시간, 복원은 30초 동안 새 자료가 없을 때 멈춥니다. 연결이 끊긴 때에는 토큰 권한이 아니라 연결을 확인하라고 안내합니다.
- **AI·환율·동행 연결**: 응답 머리말만 오고 본문이 끊기면 끝없이 기다리던 것을 고쳤습니다. 제한 시간이 본문까지 이어집니다.
### Tests
- `weak-network.browser.cjs`: 응답 없음·본문 끊김·503에서 앱 열기, 백업·복원·AI·환율이 스스로 끝나는지 봅니다. 서비스 워커 단위 검사 4개와 동행 연결 검사 1개를 더했습니다.

## [v2.7.6] - 2026-12-23
### Changed
- **오늘**: 카드의 '여행 팁 보기'와 '완료'를 한 줄에 두고 이동 경로 문구와 예산 배지('양호')를 줄였습니다. 예제 여행의 첫날이 폭 390px에서 3,784px → 3,261px로 짧아졌습니다. 순서·위치 편집 도움말은 편집할 때만 보입니다.
- **기록**: 좁은 화면에서 제목 아래로 버튼을 내리고, '일기 저장'을 주 버튼으로 바꿨습니다. 사진이 없으면 빈 자리를 두지 않습니다.
- **저장 공간**: 항목과 값을 두 칸으로 나눴습니다.
### Fixed
- **어두운 테마의 지출 입력 창**: 규칙 30개가 쓰지 않는 테마 이름(`dark`)을 보고 있어 적용되지 않았습니다. 실제 이름 `deepblack`에도 적용합니다.
- **글자 대비**: 예산 배지(1.8:1), 지갑 원화 금액(1.4:1), 계획 번호(2.3:1), 통계 숫자(3.0:1) 등 기준에 못 미치던 글자를 세 테마 모두 4.5:1 이상으로 맞췄습니다.
- **폭 320px**: 빠른 금액 '1,000' 단추가 칸을 벗어나고 지갑 금액이 잘리며 통계 금액이 두 줄로 꺾이던 것을 고쳤습니다.
### Tests
- `readability.browser.cjs`: 세 테마의 화면 7개와 창 5개에서 글자 대비와 가로 넘침을 잽니다.

## [v2.7.5] - 2026-12-23
### Changed
- **첫 화면**: 앱 스크립트 100개를 head에서 본문 끝으로 옮겼습니다. HTTP/2에서 스크립트가 CSS·HTML과 회선을 나눠 쓰던 것을 없애, 느린 망(1.6Mbps·지연 150ms·CPU 4배)의 첫 화면이 약 5.0초에서 1.3초로 줄었습니다. 앱을 쓸 수 있게 되는 시간은 약 5.6초로 같습니다.
- **변경 이력**: `index.html`에 있던 164개 기록(압축 40KB, 첫 HTML의 36%)을 `js/content/version-history.js` 자료로 옮기고 창을 처음 열 때 받습니다. 새 기록은 이 파일 맨 위에 한 줄로 더합니다.
- 늦게 받는 스크립트의 공용 부품 `lazy-script.js`를 만들어 지도 경계선과 변경 이력이 함께 씁니다.
### Fixed
- 문서 정정: v2.6.7의 '느린 망 첫 화면 1.4~2.3초'는 HTTP/1.1로 잰 값입니다. 운영(HTTP/2)에서는 v2.7.4까지 약 5.1~5.5초였습니다.

## [v2.7.4] - 2026-12-23
### Added
- **AI 비서**: 여행 도구에 여는 버튼을 넣었습니다. v1.4.2에서 머리글을 정리할 때 버튼이 사라져 창만 남아 있었습니다.
### Changed
- 다른 여행에서 열면 앞 여행의 대화를 비우고, 기다리던 답도 섞지 않습니다.
- 보내기 버튼을 44px로 키우고 이름을 붙였습니다. 밝은 테마에서 '나' 표시가 보이지 않던 것을 고쳤습니다.
- 개인정보 안내에 AI 비서가 보내는 내용(질문, 여행 이름, 방문국)을 적었습니다.

## [v2.7.3] - 2026-12-23
### Fixed
- **예산 카드**: 지출을 저장하거나 수정해도 총 지출액·남은 총 자산이 새로고침할 때까지 옛 금액이던 문제를 고쳤습니다. 저장된 자료는 맞았고 화면만 틀렸습니다.
- **환율**: 처음 한 번 받은 뒤로는 '환율 갱신'을 누를 때까지 옛 환율을 계속 썼습니다. 이제 오늘·지출·통계·환율기를 열 때 12시간이 지났으면 새로 받습니다. 받지 못했으면 환율 계산기에 `기본 환율`이라고 적습니다.
- **지도**: 다른 탭에서 화면을 돌린 뒤 지도를 다시 열면 오류로 멈추던 문제를 고쳤습니다.
- **알림**: 화면 맨 위에 띄워 오늘 탭의 버튼을 덮지 않습니다. 사라진 뒤에도 투명한 닫기 버튼이 터치를 막던 문제도 고쳤습니다.
### Changed
- 시간표·예약·지도·안내·지출·동행 탭의 작은 버튼과 창 닫기 버튼을 44px 이상으로 키웠습니다.
- 환율 관리 버튼에 이름을 붙이고, 1만 원보다 적은 금액은 `₩0만` 대신 원 단위로, `D-1195일 후`는 `D-1195`로 적습니다.
### Tests
- `tests/money-and-touch.browser.cjs` 8건. 모두 v2.7.2에서는 실패합니다.

## [v2.7.2] - 2026-12-23
### Changed
- **창별 규칙을 각 화면으로**: 저장 중 닫기 막기, 작성 중 확인, 여닫을 때 딸린 일을 한 함수에서 각 화면 파일로 옮겼습니다. 화면이 `js/presentation/modal-rules.js`에 등록하고, 창 제어는 창 이름을 모릅니다. 동작은 바뀌지 않습니다.
### Tests
- `tests/modal-rules.browser.cjs` 7건. 창별 규칙을 옮기기 전(v2.7.1)과 뒤에 같은 결과인지 확인했습니다. 전에는 '저장을 마친 뒤 닫아 주세요' 안내를 확인하는 검사가 없었습니다.
- 경계 검사가 없는 창에 등록한 규칙을 찾습니다.

## [v2.7.1] - 2026-12-23
### Changed
- **앱 본문 나누기**: `js/app/main.js`(1,486줄)에서 여행 저장 명령을 `js/app/trip-commands.js`로, 창 여닫기·뒤로가기·키보드를 `js/app/modal-control.js`로 옮겼습니다. 코드는 그대로이고 화면과 동작은 바뀌지 않습니다.
### Tests
- 나눈 파일 하나만 받지 못해도 복구 창이 나오는지, 실행 순서와 전역 이름이 겹치지 않는지 확인합니다.

## [v2.7.0] - 2026-12-23
### Performance
- **지도 경계선 늦게 받기**: 국내 지도 경계선(296KB, 압축 100KB)을 앱을 시작할 때 받지 않고 방문 지도나 국내 여행 엽서를 처음 열 때 받습니다. 첫 실행에서 시작 전에 받는 양이 829KB에서 732KB로, 느린 망(1.6Mbps, CPU 4배 지연, 헤드리스 Chrome)에서 앱이 시작되는 시간이 6.4초에서 6.0초로 줄었습니다. 첫 화면이 보이는 시간은 그대로입니다.
### Changed
- 지도를 받는 동안에도 지역 이름으로 고를 수 있습니다. 받지 못하면 까닭과 다시 받기 버튼을 보여 줍니다.
- 국내 엽서는 지도가 그려질 때까지 공유·저장을 잠급니다. 끝내 받지 못하면 알린 뒤 지도 없이 쓸 수 있습니다.
- 설치할 때 서비스 워커가 경계선도 미리 받으므로 오프라인에서도 지도가 열립니다.
### Tests
- `tests/korea-map-lazy.browser.cjs` 7건, 경계선을 시작할 때 받지 않는지 보는 정적 검사 1건.

## [v2.6.9] - 2026-12-23
### Performance
- **지출 목록 나눠 그리기**: 지출을 60건씩 그리고 아래로 내리면 이어 그립니다. 지출 3,000건인 여행에서 지출 탭을 여는 시간이 3.4초에서 0.09초로 줄었습니다(CPU 4배 지연, 헤드리스 Chrome). 건수가 늘어도 여는 시간은 그대로입니다. 합계·건수·지갑 계산은 전과 같이 전체를 씁니다.
### Tests
- `tests/expense-list-paging.browser.cjs`: 이어 그리기, 뒤쪽 지출의 편집·삭제, 여행 전환, 키보드 초점을 확인합니다.

## [v2.6.8] - 2026-12-23
### Changed (자주 쓰는 기능을 첫 화면으로)
- **지출**: 맨 위에 오늘 쓴 금액(여행 중이 아니면 지금까지 쓴 금액)과 `지출 기록`을 두었습니다. 예산·환율 계산기·지갑은 그 아래입니다. 금액을 누르면 내역으로 갑니다. 390×844에서 기록 버튼 위치가 y=1353에서 341로 올라왔습니다.
- **홈**: 여행 목록이 먼저 나오고 레벨·방문 지도는 목록 아래로 갔습니다. 여행이 5개 미만이면 검색·필터를 접고 `찾기·정렬`로 엽니다. 목록 보기는 진행 중인 여행이 맨 위입니다.
- **여행 카드**: 대표 사진·PDF·삭제를 `⋯` 창 하나로 모았습니다. 삭제가 자주 쓰는 버튼 옆에 있지 않습니다.
- **동행·백업**: `여행 도구`에서 바로 열 수 있고, 설정 탭 이름도 같게 맞췄습니다. Gist 백업은 AI 탭에서 이 탭으로 옮겼습니다.
- **오늘**: 일정 카드는 `완료`만 보이고 기록·길찾기·기사님은 `⋯`에 있습니다(다음 일정 카드에는 네 버튼이 그대로 있습니다). 화면에 보이는 버튼이 98개에서 61개로 줄었습니다. 사이에 일정 추가는 `순서·위치 편집`을 열면 나옵니다.
- **일정**: 주 버튼이 `일정 추가`이고 AI 튜닝·초안 편집은 보조입니다. 거점 카드에도 `일정 추가`가 생겼습니다.
- **준비**: 분류를 한 줄로 넘겨 보게 바꿨습니다. 첫 항목이 y=862에서 682로 올라왔습니다.
- **겹치는 입구**: `여행 도구`에서 바로 옆 단추·하단 탭과 겹치던 긴급 SOS와 준비를 뺐습니다.
- **누르기 크기**: 지출 탭·오늘 화면의 버튼과 알림 닫기를 44px 이상으로 키웠습니다.
### Fixed
- **첫 터치에 화면이 맨 위로 튀던 문제**: 앱을 연 뒤 화면을 내리고 처음 누르면, 뒤로가기 보호를 다시 쌓는 과정에서 맨 위로 돌아가던 문제를 고쳤습니다.
- **화면 게이트**: `tools-verify.ps1`의 360px 검사가 여행이 없는 화면을 재던 것을 가상 여행 카드로 재게 했습니다.
### Tests
- `tests/feature-placement.browser.cjs`: 실제 좌표로 새 배치를 지키는지 확인합니다.

## [v2.6.7] - 2026-12-23
### Fixed (워스트케이스에서 재현한 기록 유실과 시작 멈춤)
- **방문 기록·에세이 유실**: 두 탭에서 번갈아 저장하면 먼저 저장한 탭의 기록이 사라지던 문제, IndexedDB가 잠시 막힌 동안 남긴 기록이 다음 실행에서 보이지 않던 문제, 손상된 문서를 알림 없이 빈 상태로 시작하던 문제를 고쳤습니다. 손상되면 직전 정상본으로 되돌리고 원문을 따로 보관합니다.
- **시작 멈춤**: 글꼴 서버(Google Fonts·jsDelivr)나 방문 기록 저장소가 응답하지 않으면 앱이 시작하지 않던 문제를 고쳤습니다.
- **백업·복원 안내**: 복원하면 방문 기록·에세이도 바뀐다는 것을 확인 창에서 건수로 알립니다. 여행만 복원되고 나머지가 실패하면 그대로 알립니다. 저장소를 열지 못한 상태에서는 일부만 든 방문 기록·에세이를 백업에 담지 않습니다.
- **알림**: 사용자가 적은 지역·에세이 이름이 알림에서 HTML로 해석되지 않습니다.
- **즉석 환율 계산기**: 통화 선택이 입력칸 밖으로 나가 원화 결과를 가리던 배치를 고쳤습니다.
### Changed (구조 최적화)
- **공용 저장 엔진**: 같은 코드였던 `place-store.js`·`essay-store.js`를 `document-store.js` 설정으로 줄였습니다.
- **앱 본문 분리**: `index.html`의 인라인 스크립트 약 1,450줄을 `js/app/main.js`로 옮겼습니다(591KB → 432KB). 모든 스크립트는 `defer`로 순서대로 실행합니다. 느린 망(1.6Mbps, CPU 4배 지연)의 첫 화면이 약 6초에서 1.4~2.3초로 줄었고, 앱을 쓸 수 있게 되는 시각은 약 6.4초로 같습니다.
- **줄바꿈 고정**: `.gitattributes`로 LF를 고정해, 저장소를 새로 복제했을 때 무결성 해시가 어긋나 시작하지 않던 문제를 막습니다.
### Docs
- `docs/ux-architecture-review-v2.6.6-2026-12-23.md`에 화면별 기능 배치 검토와 개선 순서를 적었습니다. 배치 변경은 이번 릴리스에 넣지 않았습니다.

## [v2.6.6] - 2026-12-17
### Added (술술트래블 확장 2단계: 에세이 분리 · AI 초안/다듬기 · 여행 엽서 카드)
- **독립 에세이 도메인 및 저장소 (`js/domain/travel-essays.js` · `js/infrastructure/storage/essay-store.js`)**:
  - 비공개 일기(`State.trips[].journals`) 및 방문 기록과 분리된 독립 에세이 모델(`SulsulTravel.TravelEssays`, `Object.freeze`)과 IndexedDB `sulsul-travel-essays-v1`(`localStorage['st_essays_v1']` 폴백) 저장소를 구축했습니다.
  - 공개 범위(`🔒 비공개` / `🔗 링크 공유` / `🌍 공개`)의 기본값을 항상 `'private'`으로 강제하고, 예시 에세이(`isSample: true`)는 `'예시'` 표기와 함께 모든 편수·통계·집계·백업에서 100% 제외했습니다.
- **방문 한 줄 키우기 · 비공개 일기 옮겨쓰기 · 지역별 모아보기 (`js/presentation/essay-ui.js` · `visit-map-ui.js` · `journal-tab.js` · `css/essay.css`)**:
  - 허브 배너(`#btn-hub-open-essays`), 방문 지도 지역 상세(`✍️ 에세이로 키우기` · `이 지역의 내 에세이`), 평생 통계(`#stat-lt-essays-total`), 기록 탭(`🔒 비공개 일기 · 이 기기 전용` 배지 및 `✍️ 에세이로 옮겨 쓰기` 원본 무수정 변환)을 연동했습니다.
- **AI 초안·다듬기 검토 자산 재사용 (`js/domain/ai-draft-validation.js` · `js/application/ai-engine.js` · `js/presentation/ai-draft-ui.js`)**:
  - `essay-draft`(한 줄에서 초안) · `essay-polish`(원문 보존 다듬기)를 기존 `#modal-ai-draft-review` 승인 흐름에 연결하고, API 키 미등록·오프라인 환경에서는 사실 창작 없는 정직한 로컬 정리 제안(`buildLocalDraftProposal`)으로 폴백합니다(`#modal-ai-draft-review` `z-index: 80` 계층 정비).
- **여행 엽서 카드 2탭 공유 · 백업 하위 호환 (`js/domain/travel-backup.js` · `js/presentation/travel-backup-ui.js`)**:
  - `<canvas width="1080" height="1350">`로 국내 17개 시·도/250개 시·군·구(SGIS SVG `Path2D` 윤곽 강조)·사진·한 줄·앱 주소(`https://sulsul-travel.vercel.app`)를 합성해 2탭(엽서 열기 → 공유)으로 전달합니다.
  - `TravelBackup` `schemaVersion: 1`에 선택 필드 `essays`를 하위 호환 확장했습니다.
- **회귀 테스트**: `tests/travel-essays.test.mjs`(4건)와 `tests/travel-essays.browser.cjs`(7개 시나리오: 예시 제외, 방문 한 줄→AI 초안 승인→지역 상세 모아보기, 공개 범위 전환·AI 원문 보존, 엽서 2탭 공유, 비공개 일기 분리·원본 무수정, 오프라인 새로고침·백업 왕복·320~1280px 3종 테마)를 추가했습니다.

## [v2.6.5] - 2026-12-17
### Fixed (모바일 워크스페이스 헤더 배치 · 전역 토스트 세로 늘림 수정)
- **워크스페이스 상단 바 정렬 복구 (`css/companion-refresh.css`)**:
  - `@media (max-width: 640px)`의 `.companion-trip-bar > div:first-child { flex:1 0 100% }`를 같은 파일 하단 `@media (max-width: 767px)`의 `flex-basis:0`과 `.travel-tools { align-self:flex-start }`가 덮어써 제목·날짜·D-Day·SOS·여행 도구가 3단 지그재그로 어긋나던 캐스케이드 충돌을 제거했습니다.
  - 모바일 1행에 여행 제목·날짜(전체 폭)와 D-Day를, 2행에 동일 높이(`44px`)·동일 수평선의 `SOS`와 `여행 도구 …`를 배치하고, `360px+` 상단 앱 헤더의 필기체(`Sulsul Travel`) 오른쪽 여백과 `← 내 여행` 간격을 보강했습니다(`320px` 호환 유지).
- **모달 열림 시 전역 토스트 세로 늘림 수정 (`index.html` · `css/companion-refresh.css`)**:
  - `companion.css`의 `#sulsul-global-toast { bottom: calc(88px + var(--safe-bottom)) !important }`와 모달 열림 시 인라인 `top: 12px`가 함께 적용돼 토스트 박스가 화면 전체로 세로 늘어나던 현상을 `syncToastPosition()`(`setProperty(..., 'important')`) 및 `data-modal-open="true"` CSS 규칙으로 해결했습니다.
- **회귀 테스트 추가**: `tests/ux-worst-case.browser.cjs`(총 51개 점검)에 `320~1280px` `.companion-trip-bar` 좌표 정렬·폭·높이 단언 및 토스트 높이(`<120px`) 단언을 추가했습니다.

## [v2.6.4] - 2026-12-17
### Added (술술트래블 확장 1단계: 지역 객체 + 방문 지도 + 10초 기록)
- **지역 객체 및 국내 250 시·군·구 정적 지도 자산 (`js/domain/korea-map-data.js` · `js/domain/travel-places.js`)**:
  - 계층 구조(`국가 > 시·도/도시 > 시·군·구/장소`)와 12종 성격 태그(바다·산·도시·음식·온천·섬·역사·자연·골목·야경·힐링·카페), 사용자 직접 지역 추가를 도입했습니다.
  - `statgarten/maps`(MIT License, 원천: 통계청 SGIS 2020 행정경계) 기반 대한민국 전국 17개 시·도 및 전체 250개 시·군·구 경계 SVG 데이터를 무의존성 로컬 정적 모듈(340.8 KB)로 내장했습니다(`tools/build-korea-map-data.cjs`).
- **10초 빠른 방문 기록 & 끌림 신호 (`js/presentation/visit-map-ui.js` · `css/visit-map.css`)**:
  - 빈 상태 허브 배너(`#hub-visit-map-banner`)에서 5탭(실측 224ms) 이내로 지역 선택·오늘 날짜·한 줄·끌림 신호 3종(`또 가고 싶다`·`추천한다`·`찜`)을 바로 기록할 수 있으며, 사진·동행·기분·기존 여행 연결은 선택 항목으로 분리했습니다.
  - 방문 지역(농도 3단계)과 찜한 지역(점선+별색)을 명확히 구분해 채우는 국내 시·도 → 시·군·구 드릴다운 지도, 해외 국가·도시 보기, 지역 상세 타임라인을 구현했습니다.
- **완료 여행 읽기 전용 도출 · 중복 통합 · 예시 분리**:
  - 기존 완료 여행(비예시)의 국가·도시에서 방문 지역을 원본 수정 없이 자동 도출하고, 같은 지역/기간에 수동 기록이 있으면 수동 우선 중복 통합(`dedupedDerivedCount`)합니다.
  - 예시 미리보기 데이터는 `'예시'` 표기를 강제하고 지도 색칠·개수·통계에서 100% 제외했습니다.
- **독립 로컬 저장소 · 백업 호환 · 누적 통계 확장 (`js/infrastructure/storage/place-store.js` · `travel-backup.js` · `lifetime-analytics.js`)**:
  - 기존 여행 저장소(`sulsul-travel-trips-v1`)와 분리된 IndexedDB `sulsul-travel-places-v1`(`localStorage['st_places_v1']` 폴백)을 구축하고, `TravelBackup` `schemaVersion: 1`에 선택적 `places` 필드를 하위 호환 확장했습니다.
  - `#modal-analytics`에 방문 지역 수, 국내 시군구(X/250), 해외, 찜, 종류 태그 분포, 끌림 신호 상위 지역과 집계 기준 표기(`#stat-lt-places-section`)를 추가했습니다.
- **회귀 테스트**: `tests/travel-places.test.mjs`(6건)와 `tests/visit-map.browser.cjs`(6개 시나리오: 5탭·224ms 실측, 17시도/250시군구 SVG 채우기, 예시 제외, 도출 무손실/중복 통합, 오프라인 새로고침·백업 왕복, 320px/3종 테마)를 추가했습니다.

## [v2.6.3] - 2026-12-16
### Fixed (QA Report P1 4건 + 핵심 P2 일괄 개선)
- **P1-1 모바일 워크스페이스 헤더 제목 잘림 해소 (`css/companion-refresh.css`)**:
  - `.companion-trip-bar`에 `flex-wrap: wrap`과 모바일(`<=640px`) 1행 전체 폭(`flex: 1 0 100%`)을 복원해 `#ws-trip-sub-title`이 123px 폭에 갇혀 잘리던 결함과 `여행 도구 …` 말줄임을 해결했습니다.
- **P1-2 예약 체크/진행률·D-Day 모순 해결 (`js/presentation/plan-guides.js`)**:
  - 비남미 여행(`renderTripChecklist`)에서도 `#booking-dday-badge`(기존 `D-Day 계산 중` 영구 고정), `#booking-progress-badge`(기존 `0/0` vs 목록 `0/2`), `#booking-progress-bar`, `#btn-booking-filter-all`을 실제 준비물 항목과 출발일 기준으로 정확히 갱신합니다.
- **P1-3 전역 토스트 모달 가림 및 다크 대비 개선 (`index.html`)**:
  - 모달이 열려 있을 때 `#sulsul-global-toast`를 상단(`top: 12px`)으로 이동해 모달 하단 입력창·안내문을 가리지 않도록 수정하고, 고대비 배경(`#1e293b` / `#f8fafc`)과 즉시 닫기(`✕`) 버튼, 최대 8초 자동 종료 캡을 추가했습니다.
- **P1-4 화면별 예산·권장 한도 환산 환율 동기화 (`index.html` · `js/presentation/exchange-ui.js`)**:
  - 오늘 탭 진입 시에도 `ExchangeUI.refreshLiveRates(false)`를 연동하고, 실시간 환율 갱신 시 열린 `#modal-analytics`(생애통계)까지 즉시 재렌더해 오늘·가계부·생애통계 간 금액 불일치를 없앴습니다.
- **핵심 P2 일괄 개선**:
  - 지도/예약/도시 가이드 서브탭에서 시간표 전용 툴바(`#plan-timeline-actions`) 숨김 (`js/presentation/plan-blocks.js`)
  - AI 여행 비서 인사말(`#ai-chat-welcome-msg`)을 현재 여행의 국가·도시 기반으로 동적 생성하고 오프라인 안내를 목적지 중립으로 정비 (`js/presentation/ai-chat-ui.js` · `index.html`)
  - 오늘 탭 퀵칩 5개(`.today-bento-actions-deck`)를 `flex-wrap: wrap`으로 전환해 5번째 칩(`환율·지출`) 숨김 해소 (`css/companion.css`)
  - 시간표 한글 스팟 제목(`.timeline-spot-title`)을 `13px`·`letter-spacing: 0`으로 개선해 글자 뭉침 완화 (`js/presentation/plan-timeline.js` · `css/companion.css`)
- **회귀 테스트 추가**: `tests/ux-worst-case.browser.cjs`(총 46개 점검)에 P1-2·P1-3·P2-4·P2-6 회귀 단언을 추가했습니다.

## [v2.6.2] - 2026-12-16
### Fixed (UI/UX Audit 2nd Pass)
- **기록·오늘 탭 라이트/모던 테마 버튼 고대비(WCAG AA+) 수정 (`css/companion.css`)**:
  - 기록 탭의 `#journal-open-expenses-btn`(`가계부 열기`, 기존 `1.54:1`)과 `일기 저장`(`1.34:1`)이 라이트/모던 테마의 밝은 배경 위에서 밝은 민트/노란 글씨로 렌더링되던 시인성 결함을 각각 `#065f46`(Emerald 800)·`#92400e`(Amber 800) 고대비로 수정했습니다.
  - 오늘 탭의 `긴급 SOS`(`4.12:1` → `#be123c` Rose 700), `퀵 캡슐`(`2.80:1` → `#92400e` Amber 800), `기사님` 버튼(`2.11:1` → `#92400e` Amber 800)을 라이트/모던 테마에서 WCAG AA 이상으로 강화했습니다(딥블랙 테마 색상 유지).
- **동행·백업 및 가계부 주요 버튼 터치 타깃 보강 (`css/companion.css`)**:
  - `#tab-content-sync button, a[href]`(`min-height: 36px`)와 `#btn-refresh-rates`·`예산 변경`(`min-height: 34px`)의 모바일 터치 영역을 확대했습니다.
- **회귀 테스트 보강 (`tests/ux-worst-case.browser.cjs`)**: 모던·라이트그레이 테마의 기록·오늘 탭 버튼 고대비 및 동행·백업 탭 최소 터치 높이(`>= 36px`) 검증을 추가했습니다(총 42개 워스트 케이스 점검).

## [v2.6.1] - 2026-12-15
### Fixed (UI/UX Audit)
- **계획 탭 시간표 모바일 터치 타깃 확대 (`index.html` · `js/presentation/plan-timeline.js` · `css/companion.css`)**:
  - 3종 테마·320×568 실측 점검에서 드러난 계획 탭 상단 툴바 4개 버튼(`일정 튜닝`·`바우처 등록`·`전체 펼치기`·`스팟 추가`, 기존 `28~30px`)을 `min-height: 38px`로, 일차 헤더 버튼(`Day N 일정 튜닝`·`스팟 추가`·`펼치기`, 기존 `16~19px`)을 `min-width: 36px; min-height: 36px`로 확대했습니다.
- **퀵 캡슐 삭제(`✕`) 버튼 라이트/모던 테마 저대비 수정 (`css/companion.css`)**:
  - 어두운 캡슐 카드(`.capsule-list-item`, `#141c2e`) 위 삭제 버튼이 라이트/모던 테마의 `.text-slate-500` 매핑에 묻혀 대비가 `1.98:1`(모던)·`2.25:1`(라이트그레이)로 떨어지던 결함을 `#cbd5e1` 고대비(`11.5:1` WCAG AAA)로 수정했습니다.
- **회귀 테스트 추가**: `tests/plan-timeline.browser.cjs`(터치 타깃 최소 높이 검증)와 `tests/quick-capsule.browser.cjs`(모던 테마 삭제 버튼 고대비 검증)에 회귀 단언을 추가했습니다.

## [v2.6.0] - 2026-12-15
### Improved & Fixed
- **여행 동행자 실시간 음성 메모·AI 다이어리 변환 고도화 (`js/presentation/quick-capsule-ui.js` · `js/application/ai-engine.js`)**:
  - **연속 음성 인식 다문장 누락 수정**: `SpeechRecognition`을 `continuous = true`로 전환하고, `onresult`가 `event.resultIndex`가 아닌 `0`번 인덱스부터 모든 발화 결과를 누적하도록 고쳐 여러 문장을 이어 말할 때 앞 문장이 덮어쓰이던 결함을 해결했습니다.
  - **동행자 화자(`speaker`) 태그 지원**: 퀵 캡슐에 선택형 화자 입력(`#capsule-speaker-input`, 최대 24자)을 추가해 캡슐 카드(`🗣️ 화자`)와 `diarySource` 프롬프트에 화자별 발화가 구분되어 담기도록 했습니다.
  - **오프라인·무키 캡슐 일기 로컬 초안 폴백**: Gemini API 키가 없거나 오프라인일 때도 `capsule-diary` 작업이 현장 메모 원문만 정리한 로컬 초안(`smart_local_engine`)을 생성해 동일한 검토·승인 창(`#modal-ai-draft-review`)으로 연결되도록 보강했습니다.
- **회귀 테스트 보강 (`tests/quick-capsule.browser.cjs`)**: `resultIndex: 1` 다문장 누적, 동행자 화자 저장·표시, 무키/오프라인 캡슐 일기 검토 창 열림·거절 회귀를 추가했습니다.

## [v2.5.9] - 2026-12-15
### Added
- **항공권·숙소·교통·투어 예약 바우처 자동 파싱 일정 등록 (`js/domain/voucher-parser.js` · `js/presentation/voucher-import-ui.js`)**:
  - 순수 도메인 파서 `SulsulTravel.VoucherParser`(`Object.freeze`)를 추가해 API 키나 네트워크 없이 오프라인에서 항공편명·IATA 노선·체크인/체크아웃·영문/한글/ISO 날짜·시각·예약번호(PNR/Confirmation)를 추출하고 여행 일차에 자동 매핑합니다.
  - 계획 탭 도구 바의 `바우처 등록` 버튼으로 `#modal-voucher-import`를 열고, 텍스트 붙여넣기·`.txt`/`.eml` 파일(오프라인) 및 PDF·이미지 파일(Gemini API 키 설정 시 멀티모달 분석)을 검토·일차 조정 후 `commitTripCommand` 경계로 고정(`fixed: true`) 일정에 추가합니다(`voucher.*` 7개 동작 등록, `UI01=0`, `HTML01=0`).
- **테스트 추가**: 단위 테스트 `tests/voucher-parser.test.mjs`(4건, 총 284개)와 브라우저 E2E `tests/voucher-import.browser.cjs`(총 71종, 320×568 가로 잘림 0·고정 일정 저장·Escape 닫힘 검증)를 추가했습니다.

## [v2.5.8] - 2026-12-15
### Refactored & Perf
- **3-Way 디자인 시스템 토큰 단일 원천 통합 (`css/app-theme.css` · `css/companion.css`)**:
  - `css/app-theme.css`(v1.6.5)와 `css/companion.css`(v2.0.2)에 이중 선언되어 덮어쓰이던 3-Way 테마 토큰(`--bg`, `--surface`, `--ink`, `--accent`, `--serif` 등)을 `css/app-theme.css` 단일 원천으로 통합하고 `css/companion.css`의 중복 50줄을 제거했습니다.
- **부팅 시 기록 사진 중복 파싱·순회 생략 (`js/infrastructure/storage/record-media-store.js` · `index.html`)**:
  - `RecordMediaStore.prime()`이 문서 내 인라인 사진 수(`inline`)를 함께 반환하도록 개선하고, 이미 모든 기록 사진이 IDB 보관소로 분리된 정상 부팅(`primed.inline === 0`)에서는 `prepareRecordMediaAtBoot()`의 중복 `JSON.parse` + 전체 `hydrate` + `adopt` 순회를 생략하도록 최적화했습니다.
- **단위·정적 테스트 보강**: `tests/record-media-store.test.mjs`(총 280개)와 `tests/index-static.test.mjs`에 `prime().inline` 및 디자인 토큰 단일 원천 검증을 추가했습니다.

## [v2.5.7] - 2026-12-15
### Refactored
- **`index.html` 인라인 `<style>` 외부 스타일시트 분리 및 중복 CSS 제거 (`css/app-theme.css`)**:
  - `index.html`에 인라인으로 들어 있던 1,330줄(약 70KB)의 3-Way 테마·디자인 토큰·고대비 가드·카드/인쇄 스타일을 `css/app-theme.css`로 분리해 서비스워커 프리캐시(`sw.js`)와 SRI 무결성 검증 대상에 편입했습니다(`index.html` 7,883줄 → 6,554줄, 인라인 `<style>` 0개).
  - 직후에 로드되는 `css/companion.css`와 100% 중복되던 `.sulsul-badge-*`·`.sulsul-chip*` 블록 238줄(중복 `!important` 115개)을 제거해 단일 원천(`css/companion.css`)으로 정리했습니다.
- **정적 회귀 검증 갱신 (`tests/index-static.test.mjs`)**:
  - `css/app-theme.css` 링크·프리캐시 존재, `index.html` 인라인 `<style>` 0개, `.sulsul-chip`·`.sulsul-badge-*` 단일 원천 계약을 검증하도록 갱신했습니다.

## [v2.5.6] - 2026-12-15
### Improved & Fixed
- **사진 많은 공유 사본 가져오기의 IndexedDB 사진 보관소 경유 (`js/presentation/trip-transfer-ui.js`)**:
  - `acceptTravelSnapshot()`이 기록 사진(`journals`·`activityRecords`·`momentEntries`)은 `RecordMediaStore.adopt()` + `applyPatches()`로, 지출 사진(`expenses`)은 `ExpensePhotoRepository.prepare()`로 먼저 보관한 뒤 저장하도록 개선했습니다. 사진이 많은 공유 사본도 첫 저장부터 여행 JSON에서 사진 원문이 분리되어 문서 용량 한도(5MB)에 걸리지 않습니다.
  - 새 여행 ID(`trip_imp_...`)를 부여받은 사본이 송신 기기의 옛 `mediaIds`를 재사용해 동일 기기 재가져오기·전체 백업(`TravelBackupUI.hydratePhotos`)에서 `tripId` 불일치 오류를 일으키지 않도록 송신 `mediaIds`를 정리(`stripStaleMediaIds`)하고 중복 실행 가드(`acceptingSnapshot`)를 추가했습니다.
- **회귀 검증 보강 (`tests/trip-share.browser.cjs`)**:
  - 기록 사진·순간 사진·지출 사진과 송신 기기 옛 `mediaIds`가 포함된 공유 파일 가져오기 → 저장 원문 분리(`photos: [""]`/`photos: []`) → 새 `tripId` 소유권 → 전체 백업 수집(`TravelBackupUI.collect`) → 새로고침 복원 전 과정을 브라우저 E2E 검사로 추가했습니다.
- **문서 현행화**: `DEVELOPMENT.md`의 구버전(`2.0.8`) 표기를 최신 버전(`v2.5.6`)으로 정비했습니다.

## [v2.5.5] - 2026-12-06
### Added
- **여행 레벨 시스템 (`SulsulTravel.TravelLevel` · `SulsulTravel.TravelLevelUI`)**:
  - 술술다이어리(`SulsulMastery`)의 1~1000+ XP 성장 곡선·티어 칭호 구조와 술술패밀리의 컴팩트 레벨 배지 감성을 차용한 순수 도메인 모듈 `js/domain/travel-level.js` 추가.
  - 7단계 여행가 등급(`여행 입문자` → `길 위 탐험가` → `여권 수집가` → `대륙 항해사` → `지구별 기록가` → `그랜드 보야저` → `전설의 방랑자`), 6대 여행 활동 XP(여정 개척·세계 탐험·여정 체류·여행 기록·가계부 정산·준비물 완료, 가상 예제 제외), 8종 여행 업적 배지 제공.
  - `js/presentation/travel-level-ui.js`: 허브 최상단(`#hub-level-banner`)에 클릭 가능한 컴팩트 레벨 배지 바를 표시하고, 클릭 시 `#modal-travel-level`(히어로 진행도·XP 6대 내역·업적 배지 8종·등급 로드맵) 모달을 제공(`data-on-click="travelLevel.open|travelLevel.close"`).
### Verified
- 단위 테스트 `tests/travel-level.test.mjs`(3건) 및 브라우저 회귀 테스트 `tests/travel-level.browser.cjs`(2건, 320×568·3종 테마·가상 예제 제외·Esc 닫힘) 추가, 전체 단위(279개)·브라우저 회귀(70종)·`tools-verify.ps1` 통과.

## [v2.5.4] - 2026-12-06
### Fixed
- **320×568 초소형 모바일 워스트 케이스 레이아웃 잘림 3건 수정**:
  - `css/companion.css`: `.companion-timeline`에 `grid-template-columns: minmax(0, 1fr)`을, `.companion-spot` 및 제목·본문·팁에 `min-width: 0`·`overflow-wrap: anywhere`를 추가해 공백 없는 초장문/URL에서 오늘 탭 일정 카드가 `831px`까지 늘어나 오른쪽 버튼이 잘리던 문제 해결.
  - `js/presentation/journal-tab.js`: 기록 탭 하루 회고 헤더 왼쪽 래퍼에 `min-w-0 flex-1`·`overflow-wrap: anywhere`, '사진 추가' 버튼에 `shrink-0`을 적용해 긴 일차 제목·도시명에서 헤더가 `407px`로 늘어나며 버튼이 잘리던 문제 해결.
  - `index.html`: `#tab-content-sync`(동행·백업 탭)의 공유·저장·백업 버튼 바 3곳에 `flex-wrap`과 `min-w-0 flex-1`을 적용해 320px 화면에서 '백업 파일 복원 (JSON)' 버튼이 `338px`로 잘리던 문제 해결.
### Verified
- 신규 워스트 케이스 회귀 테스트 `tests/ux-worst-case.browser.cjs`(320×568, 초장문/URL, 25일·8통화, 0일 빈 여행, 3종 테마 포함 36개 화면·모달 검증) 추가 및 전체 단위(276개)·브라우저 회귀(69종)·`tools-verify.ps1` 통과.

## [v2.5.3] - 2026-12-06
### Changed
- **5단계 4차(목적지 기반 현지어 판별 단일화 및 서바이벌 회화 다국어 연계)**:
  - `js/presentation/companion-modals-ui.js`: 기사님 카드(`detectTaxiLanguagePhrases`)가 `trip.countries`·`trip.cities` 전체 문자열 정규식 대신 `EmergencyContacts.resolve(trip, dayIndex, CountryCatalog.resolveCanonicalCountry)` 일차별 국가 판별을 우선 사용하도록 통일해 다국가 여행(예: 일본+태국 여행의 방콕 일차)과 볼리비아(우유니)·중국(간체)/대만(번체) 구분을 정확히 처리.
  - `js/presentation/field-tools-ui.js`: 서바이벌 회화 모달(`#modal-survival-spanish`)이 여행 목적지 언어를 자동 선택(7개 언어: 스페인어·일본어·중국어·프랑스어·태국어·베트남어·영어)하고 원터치 언어 전환(`fieldTools.setPhraseLang`)과 복사(`fieldTools.copyPhrase`)를 제공하도록 확장.
### Verified
- `tests/companion-modals.browser.cjs`(다국가 방콕 태국어·볼리비아 스페인어 검증 추가) 및 `tests/field-tools.browser.cjs`(도쿄 여행 일본어 자동 선택·스페인어 10문장 전환 검증 추가) 포함 전체 단위(276개)·브라우저 회귀(68종)·`tools-verify.ps1` 통과.

## [v2.5.2] - 2026-12-06
### Fixed
- **5단계 3차(빠른 환율 계산기 2벌 계산 원천 단일화 및 MEP 동기화)**:
  - `js/domain/currency-wallets.js`: `formatRate(rate, curr)`와 `convert(amount, curr, rateState)`를 추가해 모든 환율 계산기의 단일 도메인 원천으로 통합.
  - `js/presentation/field-tools-ui.js`: 빠른 환율 계산기 모달이 ARS·CLP·PEN에 대해 맞춤·실시간 환율을 무시하고 구버전 고정 상수(`1200 ARS`·`980 ARS`·`940 CLP`·`3.75 PEN`)를 쓰던 문제를 `CurrencyWallets.convert()` 호출로 교체해 가계부 지갑판 계산기와 동일한 원화 금액을 산출하도록 통일. `toggleQuickCalcMep()`이 가계부 계산기(`ExpensesTab.updateQuickCalc`)도 즉시 동기화하도록 보강.
  - `js/presentation/expenses-tab.js`: 지갑판 빠른 계산기(`updateQuickCalc`)도 `CurrencyWallets.convert()`를 사용하도록 통일.
  - `js/presentation/exchange-ui.js`: `toggleMep()`이 ARS 지출 재계산 시 하드코딩 `0.95`/`1.38` 대신 `CurrencyWallets.getRate('ARS', ...)`(맞춤·실시간·기본 우선순위)를 쓰도록 수정.
### Verified
- `tests/currency-wallets.test.mjs`(신규 `convert` 단위 테스트 추가, 총 276개) 및 `tests/field-tools.browser.cjs`(두 계산기 동일 원화·MEP 동기화 검증 추가) 포함 전체 브라우저 회귀(68종)·`tools-verify.ps1` 통과.

## [v2.5.1] - 2026-12-06
### Changed
- **5단계 2차(공용 국가·도시 지식 카탈로그 도메인 분리)**:
  - `index.html`에 남아 있던 `TRAVEL_CONCEPTS`, `COUNTRY_DATABASE`(140+국가), `resolveCanonicalCountry`, `resolveCountryInfo`, `getCountryFlag`, `getCountryCurrency`, `cleanCityName`, `normalizeTripDestinations`(약 318줄)를 공용 도메인 모듈 `js/domain/country-catalog.js`(`SulsulTravel.CountryCatalog`)로 분리하고 `sw.js` 프리캐시에 추가.
  - `index.html`에는 기존 호환 입구만 남겨 셸 스크립트를 약 305줄 줄임.
### Fixed
- **사용자 정의 국가명 정규식 특수문자 안전 처리**: `resolveCanonicalCountry()`가 복합 지명에서 국가명을 제거할 때 `new RegExp(c.name, 'gi')`를 그대로 써 괄호·`+` 등 특수문자가 포함된 사용자 정의 국가명에서 `SyntaxError`가 발생할 수 있던 문제를 정규식 이스케이프(`escapeRegex`)로 수정.
### Verified
- 신규 단위 테스트 `tests/country-catalog.test.mjs`(5건: 카탈로그 확장성·고정 API, 국가/별칭/코드/도시/복합지명 분리, 정규식 특수문자 안전성, 기본값, `normalizeTripDestinations` 멱등성) 추가 및 전체 단위(275개)·브라우저 회귀(68종)·`tools-verify.ps1` 통과.

## [v2.5.0] - 2026-12-06
### Changed
- **5단계 1차(공용 환율·다통화 지갑 도메인 분리)**:
  - `index.html` `[5]`에 남아 있던 95개 통화 표(`CURRENCY_INFO`)와 환율·지갑 정산 엔진(`getCurrencyRate`, `getCurrencySymbol`, `calculateTripWallets`, 약 301줄)을 순수 도메인 모듈 `js/domain/currency-wallets.js`(`SulsulTravel.CurrencyWallets`, `Object.freeze`)로 분리하고 `sw.js` 프리캐시에 추가.
  - `index.html`에는 셸 호환 입구(`CURRENCY_INFO`, `getCurrencyRate`, `getCurrencySymbol`, `calculateTripWallets`)만 남김.
### Fixed
- **읽기 도중 여행 문서 변형 제거**: 기존 `calculateTripWallets(trip)`가 렌더 중 `trip.activeCurrencies`와 구버전 외화 수입의 `exp.paymentSource`·`exp.walletCurr`를 직접 수정하던 부작용을 없애고 순수 계산으로 전환, 비정상 숫자 입력 시 `NaN` 전파 방지.
### Verified
- 신규 단위 테스트 `tests/currency-wallets.test.mjs`(6개: 고정 카탈로그, 환율 우선순위, ARS MEP R-6, 지갑 정산, 비파괴 순수성, 소수점·NaN 방어) 추가 및 전체 단위(270개)·브라우저 회귀(68종)·`tools-verify.ps1` 통과.

## [v2.4.9] - 2026-12-06
### Fixed
- **실록 149호(`expectedRevision` 버튼 연타 자기 충돌) 일괄 수정**:
  - `js/presentation/checklist-tab.js`: `toggleItem()`에서 서로 다른 준비물을 빠르게 연속 체크할 때 동일 `expectedRevision`으로 두 번째 체크가 `REVISION_CONFLICT`로 되돌아가던 문제를 저장 큐(`commitTrip` + 항목 식별 확인)로 전환하고, 같은 항목 중복 연타(`togglingKeys`) 및 `checkAll()` 중복 호출을 차단.
  - `js/presentation/live-itinerary-bridge.js`: `submitLiveSpot()`에 진행 중 잠금(`submittingLiveSpot`)과 `#spot-form-submit-btn` 비활성화를 추가해 일정 추가·수정 연타 시 자기 충돌 방지.
  - `js/presentation/schedule-tuning-ui.js`: `toggleSpotCompleted()`·`toggleSpotFixed()`에 진행 중 잠금(`togglingSpot`)을 추가해 완료·고정 연타 시 자기 충돌 방지.
  - `js/presentation/quick-capsule-ui.js`: `remove()`에서 누락됐던 `editor.busy` 잠금을 추가해 캡슐 삭제 연타 시 자기 충돌과 "삭제하지 못했습니다" 거짓 실패 문구 방지.
  - `js/presentation/draft-studio-ui.js`: `executeDraftStudioGeneration()`의 Gemini AI 분기 앞에서부터 `savingSettings` 잠금과 `#btn-generate-ai-itinerary`·`#btn-save-draft-settings` 동시 비활성화를 적용해 AI 생성 연타 및 설정 저장·생성 동시 클릭 자기 충돌 방지.
- **실록 150호(닫힘 경로·진행 중 상태 정리) 일괄 수정**:
  - `index.html`(`closeModal`): `modal-travel-backup` 비강제 닫기(Esc 등)를 `closeTravelBackupModal()`로 위임해 복원 진행 중 닫힘 차단 및 `state.url` Blob 메모리 누수 방지.
  - `index.html`·`js/presentation/schedule-tuning-ui.js`: `modal-replan-review` 적용 중 닫힘 차단(`isApplying`) 및 Esc·바깥 닫힘 시 `State.pendingReplan`·`State.replanReturnBlockId` 정리(`dropClosedReview`), `modal-confirm-delete`·`modal-quick-capsule`·`modal-spot` 저장 중 닫힘 차단 추가.
### Verified
- `tests/commit-guards-modal-close.browser.cjs`(5개 시나리오) 추가 및 전체 단위·브라우저 회귀·`tools-verify.ps1` 통과.

## [v2.4.8] - 2026-12-05

- 화면 분리(4단계) 39차입니다. `index.html`에 마지막으로 남아 있던 인라인 이벤트 처리기 15곳(부팅 감시 바 1, 허브·설정 가상 예제·기본 앱·이전 초안 7, 동행·설정 JSON 백업·저장 공간·사진 최적화 7)과 지출 요약 비이스케이프 HTML 삽입 4곳을 모두 정리해 **저장소 전체의 `UI01` 0곳(v2.0.9 658곳 → 0곳) 및 `HTML01` 0곳을 달성**했습니다.
- `js/presentation/storage-health-ui.js`를 `ui-actions.js` 뒤로 옮겨 `storageHealth.requestPersist`·`storageHealth.refresh` 동작을 등록하고 `SulsulTravel.StorageHealth`를 고정 객체로 바꿨으며, `photo-optimization-ui.js`에 `photoOptimization.open`을, `shell-actions.js`에 `demo.*`(`openBaseApp`·`openLegacyManager`·`add`·`dismiss`·`remove`)를 등록했습니다.
- **이미 가상 예제가 있는 상태에서 설정의 '가상 예제 추가'를 눌렀을 때 설정 창이 닫히지 않던 문제 수정**: `addDemoTrip()`이 기존 예제를 바로 여는 분기에서 `closeModal('modal-settings', true)`를 빼먹어 설정 창이 워크스페이스 위를 가린 채 남았습니다(v2.4.7에서 재현). 이제 설정 창을 닫고 워크스페이스를 엽니다.
- **'영구 보관 요청' 연타 시 중복 요청 및 느린 응답 덮어쓰기 차단**: `StorageHealth.requestPersist()`에 진행 중 잠금(`requestingPersist`)과 버튼 비활성화를, `refresh()`에 요청 순번 가드(`refreshSeq`)를 더해 연타 시 `navigator.storage.persist()`가 2회 동시 호출되던 문제를(v2.4.7에서 재현) 막았습니다.
- 회귀 검사: `tests/demo-onboarding.browser.cjs` 선택자를 `[data-on-click="demo.*"]`로 갱신하고, 전용 브라우저 검사 `tests/shell-zero-inline.browser.cjs`(문서 전체 인라인 이벤트 0·모든 `data-on-*` 등록, 기존 데모 설정 창 닫힘, 영구 보관 요청 연타 잠금·사진 최적화 위임)를 추가했습니다.

## [v2.4.7] - 2026-12-05

- 화면 분리(4단계) 38차입니다. 워크스페이스 머리글(내 여행 버튼·여행 제목), 주요 탭 5개(일정·오늘·지출·기록·준비), '동행·백업' 탭, 여행 도구 메뉴의 '준비'를 화면 동작(`shell.switchView`·`shell.switchTab`·`workspace.readTitle`)으로 바꿔 `index.html`의 인라인 처리기가 26곳에서 15곳으로 줄었습니다. 새 `js/presentation/workspace-header.js`(`SulsulTravel.WorkspaceHeader`, 고정)가 여행 제목 전체 보기와 여행 도구 메뉴 닫기를 맡습니다. 늘 숨겨 두던 머리글 지도 버튼(일정 탭 '지도·가이드'와 중복)과 그 버튼만 고치던 코드를 지웠습니다.
- `ui-actions.js`가 `role="button"`을 단 버튼 아닌 요소(여행 제목)의 Enter·Space를 클릭으로 바꿉니다. 제목에 따로 달던 키 처리 인라인 코드를 지웠습니다.
- **여행 도구 메뉴에서 도구를 고른 뒤 메뉴가 열린 채 남던 문제 수정**: 도구마다 스스로 메뉴를 닫아야 했는데 통계·환율·회화·공유는 닫지 않아, 그 창을 닫은 뒤에도 메뉴가 머리글과 화면 위쪽(390px 화면에서 약 290×278px)을 가렸습니다. 가려진 여행 날짜를 누르면 메뉴의 긴급 SOS가 눌렸고, 메뉴 바깥을 누르거나 Esc를 눌러도 닫히지 않았습니다. 이제 메뉴는 한곳에서 닫습니다. 도구를 고르면, 메뉴 바깥을 누르면, 열린 창이 없을 때 Esc를 누르면 닫히고, Esc로 닫으면 초점이 메뉴 머리로 돌아갑니다. 창이 열려 있으면 Esc는 창부터 닫습니다.
- 위 문제는 v2.4.6에서 재현했습니다. 전용 브라우저 검사 `tests/workspace-header.browser.cjs`(고정 모듈·인라인 없음·숨긴 지도 버튼 없음, 주요 탭·동행·백업·내 여행, 제목 누름·Enter·Space, 메뉴에 보이는 도구 9개를 하나씩 고른 뒤 메뉴 닫힘, 바깥 누름·Esc·창이 열려 있을 때 Esc 순서)를 추가했습니다.

## [v2.4.6] - 2026-12-05

- 화면 분리(4단계) 37차입니다. `js/presentation/mobile-navigation.js`(뒤로가기와 앱 종료 확인)의 종료 확인 창 버튼 3곳(바깥 영역·계속 사용·앱 종료)을 `appExit.*` 동작으로 바꿔 인라인 처리기가 29곳에서 26곳으로 줄었습니다. 이제 인라인 처리기는 `index.html`에만 남았습니다. `SulsulTravel.MobileNavigation`은 고정 객체가 되었고, 셸·검사가 부르는 이름(`start`·`opened`·`closed`·`goBack`·`requestExit`·`cancelExit`·`confirmExit`·`pendingTravelRecords`·`replaceUrl`, 읽기 전용 `active`)은 그대로입니다. 스크립트는 `ui-actions.js` 뒤로 옮겼고, 경계 검사가 동작 등록을 읽을 수 있도록 문서·창 이벤트는 문서가 있을 때만 답니다.
- **'앱 종료'를 눌렀는데 앱이 닫히지 않은 뒤, 뒤로가기 종료 확인과 저장하지 않은 기록 경고가 꺼진 채 남던 문제 수정**: 앱이 창을 직접 닫지 못하면 "종료를 확인했습니다" 안내가 뜹니다. 이 안내를 '계속 사용'이나 바깥 누름으로 닫을 때만 보호를 다시 켰기 때문에, Esc로 닫으면 뒤로가기 가드가 꺼진 채 남았고, 새로고침·탭 닫기 때 저장하지 않은 하루 회고가 경고 없이 사라졌습니다. 이제 안내 창이 어떤 방법으로 닫히든 보호를 다시 켭니다.
- **종료하는 사이 앱이 백그라운드로 내려갔다 돌아왔을 때도 같은 보호가 꺼져 있던 문제 수정**: 그때는 안내를 띄우지 않고 그냥 넘어가, 다시 연 앱이 가드와 미저장 경고 없이 남았습니다. 이제 앱이 다시 보이면 안내 없이 보호를 다시 켭니다.
- 위 문제는 v2.4.5에서 재현했습니다. 전용 브라우저 검사 `tests/mobile-navigation-ui.browser.cjs`(고정 모듈·인라인 없음·바깥 누름, 안내를 Esc로 닫은 뒤와 백그라운드에서 돌아온 뒤의 가드·미저장 경고·기록 수, 안내 바깥 누름)를 추가했습니다.

## [v2.4.5] - 2026-12-05

- 화면 분리(4단계) 36차입니다. `js/presentation/collaboration-review.js`(공동 계획 비교·승인 창)를 `SulsulTravel.CollaborationReview`로 감싸고, 비교 창의 버튼 4곳(바깥 영역·닫기·새 사본으로 가져오기·내 여행 일정에 적용)을 `collabReview.*` 동작으로 바꿔 인라인 처리기가 33곳에서 29곳으로 줄었습니다. 셸·공유 창·일정 화면이 부르는 `guardSharedTravelWrite`·`mountTravelCollaboration`·`requireSharedPlanEdit`·`cancelRemoteTravelReview`는 전역 이름 그대로이고, 창 안에서만 쓰던 `reviewRemoteTravelPlan`·`applyRemoteTravelPlan` 전역은 없앴습니다. 스크립트는 `ui-actions.js` 뒤로 옮겼습니다.
- **적용을 누르고 저장이 끝나기 전에 창을 닫으면, 여행은 서버 계획으로 바뀌었는데 공동 방에 연결되지 않던 문제 수정**: 창을 닫는 순간 '적용 안 함'을 알렸기 때문입니다. 이미 시작된 저장은 끝까지 진행되어 "검토한 공동 계획을 저장했습니다"가 떴지만, 결과를 기다리던 공유 창은 "적용을 완료하지 않았습니다. 서버 계획과 내 여행은 그대로 유지됩니다."를 띄우고 방을 잇지 않았습니다. 이제 저장 중에 닫으면 창만 닫고, 결과는 저장이 끝난 뒤 알립니다. 저장이 실패하면 '적용 안 함'과 함께 "공동 계획을 저장하지 못했습니다. 기존 여행은 유지됩니다."를 띄웁니다.
- **'새 사본으로 가져오기'·'내 여행 일정에 적용'을 두 번 누르면 같은 계획을 두 번 저장하려던 문제 수정**: 두 번째 저장이 저장 충돌로 거절되어 데이터는 안전했지만, 닫힌 창에 "저장하지 못했습니다"가 남았습니다. 이제 적용은 한 번만 하고, 저장하는 동안 두 버튼을 막습니다. 저장이 실패해 창이 열려 있으면 안내를 남기고 버튼을 다시 풀어 다시 적용할 수 있습니다.
- 위 문제는 v2.4.4에서 재현했습니다. 전용 브라우저 검사 `tests/collaboration-review-ui.browser.cjs`(닫기, 사본·적용 두 번 누름, 저장 중 닫기 뒤 성공·실패, 실패 뒤 다시 적용)를 추가했습니다. `tests/collaboration-review.browser.cjs`는 새 이름(`SulsulTravel.CollaborationReview.review`)으로 부르고, `tests/backup-recovery.test.mjs`는 동작 등록만 받는 빈 `UiActions`를 넣습니다.

## [v2.4.4] - 2026-12-05

- 화면 분리(4단계) 35차입니다. `js/presentation/spot-realignment-ui.js`(거점 상세의 순서 편집과 일정 시간 조정 미리보기 창)의 창 버튼 4곳을 `spotRealign.*` 동작으로 바꿔 인라인 처리기가 37곳에서 33곳으로 줄었습니다. 미리보기 대기값은 전역(`window.__spotRealignmentPending`) 대신 `SulsulTravel.SpotRealignmentUI.state.pending`에 두고, 창 안에서만 쓰던 `cancelSpotRealignment`·`applySpotRealignment` 전역은 없앴습니다. 일정 카드와 도구가 부르는 `moveCompanionSpotOrder`·`realignSpotSchedule`·`toggleSpotReorderMode`는 그대로입니다. 스크립트는 `ui-actions.js` 뒤로 옮겼습니다.
- **'변경 적용'과 순서 편집의 위아래 버튼을 두 번 누르면 저장은 됐는데 '여행이 변경됐습니다' 안내가 뜨던 문제 수정**: v2.4.3에서 고친 현장 편집과 같은 자기 충돌이었습니다. 두 번째 저장이 같은 기준으로 나가 거절되어, 첫 저장이 성공했는데도 "편집을 시작한 뒤 여행이 변경됐습니다"가 7초 동안 떴고, '변경 적용'은 닫힌 창에 "저장하지 못했습니다"도 남겼습니다. 이제 저장은 한 번에 하나만 하고, 적용하는 동안 '변경 적용' 버튼을 막습니다.
- 위 문제는 v2.4.3에서 재현했습니다. 전용 브라우저 검사 `tests/spot-realignment-ui.browser.cjs`(거점 상세의 실제 위로 화살표·30분 정렬 미리보기·취소·변경 적용 두 번 누름)를 추가했습니다.

## [v2.4.3] - 2026-12-05

- 화면 분리(4단계) 34차입니다. 전역 함수 묶음이던 `js/presentation/live-itinerary-ui.js`(현장 일정 편집 도구, 일정 이동 창, 변경 이력 창)를 `SulsulTravel.LiveItineraryUI`(고정)로 감쌌습니다. 버튼과 날짜 선택 11곳을 `liveEdit.*` 동작으로 바꿔 인라인 처리기가 48곳에서 37곳으로 줄었고, 툴바의 escape하지 않은 HTML 삽입 3곳도 없앴습니다. 일정 카드와 화면이 부르는 `renderLiveToolbar`·`openLiveInsert`·`moveLiveItem`·`openLiveMove`·`deferLiveItem`·`removeLiveItem`·`restoreLiveItem`은 그대로 내보내고, `liveMoveSession`·`saveLiveMove`·`undoLiveSchedule`·`latestLiveScheduleChange` 같은 창 안 전역 이름은 없앴습니다. 스크립트는 `ui-actions.js` 뒤로 옮겼습니다.
- **현장 편집 버튼을 두 번 누르면 저장은 됐는데 '여행이 변경됐습니다' 안내가 뜨던 문제 수정**: '이 위치로 이동', '변경 되돌리기', 순서 화살표, 보류·제거·복구를 빠르게 두 번 누르면 두 번째 저장이 같은 기준으로 나가 거절됐습니다. 첫 저장은 성공했는데도 "편집을 시작한 뒤 여행이 변경됐습니다. 내용을 확인하고 다시 편집해 주세요."가 7초 동안 떠서, 다른 기기가 계획을 바꾼 것처럼 보였습니다. 이동 창에는 닫힌 뒤에도 "이동을 저장하지 못했습니다"가 남았습니다. 이제 이 화면의 저장은 한 번에 하나만 하고, 이동 중에는 '이 위치로 이동' 버튼을 막습니다.
- 이동 창을 취소로 닫으면 이동 대상도 비웁니다.
- 위 문제는 v2.4.2에서 재현했습니다. 전용 브라우저 검사 `tests/live-itinerary-ui.browser.cjs`(오늘 화면의 실제 화살표·이동·보류·되돌리기 두 번 누름, 이동 창 취소, 이력 창 되돌리기)를 추가했습니다. `tests/live-history-render.test.mjs`와 `tests/trip-actions.browser.cjs`는 새 이름으로 부르게 고쳤고, `tests/today-view.browser.cjs`는 오늘 화면에 인라인 처리기가 하나도 없음을 확인하게 바꿨습니다.

## [v2.4.2] - 2026-12-04

- 화면 분리(4단계) 33차입니다. 전역 함수 묶음이던 `js/presentation/travel-backup-ui.js`(여행 백업·불러오기 창)를 `SulsulTravel.TravelBackupUI`(고정)로 감쌌습니다. 창 안 버튼과 파일 선택 8곳을 `travelBackup.*` 동작으로 바꿔 인라인 처리기가 56곳에서 48곳으로 줄었습니다. 다른 화면이 부르는 `prepareTravelBackup`·`closeTravelBackupModal`·`openTravelBackupFilePicker`·`readTravelBackupFile`·`collectTravelBackup`·`previewTravelBackupText`는 그대로 내보내고, `TravelBackupUI`·`ensureTravelBackupModal`·`applyTravelBackupRestore` 같은 창 안 전역 이름은 없앴습니다. Gist 복원은 진행 상태를 `SulsulTravel.TravelBackupUI.state`에서 읽습니다. 스크립트는 `ui-actions.js` 뒤로 옮겼습니다.
- **깨진 Gist 백업을 불러오면 앞서 읽은 파일의 요약이 남던 문제 수정**: 파일을 검토한 뒤 Gist 내용이 깨져 있으면, 복원 버튼은 꺼졌는데 창에는 이전 파일의 여행 목록과 "…을 읽었습니다. 내용을 확인하고 복원을 적용하세요"가 그대로 남았습니다. 이제 요약을 지우고 불러오지 못한 이유를 창에도 보여 줍니다.
- **'휴대폰 저장·공유'를 두 번 누르면 공유를 두 번 요청하던 문제 수정**: 이제 공유 창이 떠 있는 동안 버튼을 막습니다.
- **'백업 다시 만들기'를 두 번 누르면 글·사진을 두 번 모으던 문제 수정**: 사진이 많으면 오래 걸리는 수집이 겹쳐 돌았습니다. 이제 준비하는 동안 버튼을 막고, 다른 화면에서 백업을 다시 불러도 진행 중인 준비를 이어 씁니다.
- **창을 닫아도 준비한 백업 파일을 메모리에 붙잡던 문제 수정**: 사진을 포함한 백업 파일(수십 MB일 수 있음)의 주소가 창을 닫은 뒤에도 살아 있었습니다. 이제 닫으면 파일을 놓고, 내려받기가 시작될 시간을 두고 5초 뒤 주소를 해제합니다.
- 위 네 가지는 v2.4.1에서 재현했습니다. 전용 브라우저 검사 `tests/travel-backup-ui.browser.cjs`(실제 공유·다시 만들기 두 번 누름, 닫은 뒤 주소 해제, 깨진 Gist 뒤 요약, 실제 파일 선택과 복원 적용)를 추가했습니다. 기존 검사(`backup-restore`·`mobile-navigation`·`moment-journal`·`record-media`·`reliability`·`structural-reliability`)는 새 이름으로 부르게 고쳤습니다.

## [v2.4.1] - 2026-12-04

- 화면 분리(4단계) 32차입니다. 전역 함수 묶음이던 `js/presentation/photo-optimization-ui.js`(사진 용량 최적화 창과 확대 비교 창)를 `SulsulTravel.PhotoOptimizationUI`(고정)로 감쌌습니다. 창 안 버튼·선택 상자 10곳을 `photoOptimization.*` 동작으로 바꿔 인라인 처리기가 66곳에서 56곳으로 줄었습니다. 설정 화면과 셸이 부르는 `openPhotoOptimization`·`closePhotoOptimization`은 그대로 내보내고, `PhotoOptimizeUI`·`previewPhotoOptimization`·`applyPhotoOptimization` 같은 창 안 전역 이름은 없앴습니다. 스크립트는 `ui-actions.js` 뒤로 옮겼습니다.
- **적용을 마친 뒤 '몇 장 선택 · 절감' 요약이 남던 문제 수정**: 최적화를 적용하면 후보 목록은 비었는데 요약 줄에는 "1장 선택 · 603.3KB → 16.4KB · 약 586.9KB 절감"이 그대로 남아, 아직 적용할 사진이 있는 것처럼 보였습니다. 이제 목록과 함께 요약 줄도 지웁니다.
- **'이전 보관본 정리 다시 시도'를 두 번 누르면 정리가 두 번 돌던 문제 수정**: 정리하는 동안에도 버튼이 눌려 같은 정리가 겹쳐 돌았습니다. 이제 정리하는 동안 버튼을 막습니다.
- **정리를 다시 시도해 성공해도 실패 안내가 남던 문제 수정**: 버튼은 사라졌지만 "이전 보관본 정리를 마치지 못했습니다" 안내가 그대로였습니다. 이제 "이전 보관본 정리를 마쳤습니다"로 바꿉니다.
- **정리가 남은 채 창을 다시 열면 설명 없이 버튼만 보이던 문제 수정**: 이제 지난 최적화에서 정리가 남았다고 알려 줍니다.
- 위 네 가지는 v2.4.0에서 재현했습니다. 전용 브라우저 검사 `tests/photo-optimization-ui.browser.cjs`(실제 확대 비교·닫기·기준 변경·적용 후 요약·정리 실패와 다시 열기·두 번 누른 다시 시도)를 추가했습니다. 기존 `tests/photo-optimization.browser.cjs`는 새 이름(`SulsulTravel.PhotoOptimizationUI`)으로 부르게 고쳤습니다.

## [v2.4.0] - 2026-12-04

- 화면 분리(4단계) 31차입니다. 전역 함수 묶음이던 `js/presentation/schedule-change-ui.js`(현장 일정 변경 창과 긴 글 상세 창)를 `SulsulTravel.ScheduleChangeUI`(고정)로 감쌌습니다. 창 안 버튼·입력 11곳을 `scheduleChange.*` 동작으로 바꿔 인라인 처리기가 77곳에서 66곳으로 줄었습니다. 다른 화면이 부르는 `openScheduleChange`·`openReadableText`·`refreshScheduleViews`는 그대로 내보내고, 창 안에서만 쓰던 `editManagedSchedule`·`applyScheduleDelay` 같은 전역 이름은 없앴습니다. 화면 동작을 등록하므로 스크립트는 `ui-actions.js` 뒤로 옮겼습니다.
- **두 번 누르면 성공 직후 '여행이 변경됐습니다' 안내가 뜨던 문제 수정**: '이 일정 취소'·'예정 일정으로 복구'·'변경안 적용'을 빠르게 두 번 누르면 첫 번째는 저장되고, 두 번째는 낡은 revision으로 거절되어 "편집을 시작한 뒤 여행이 변경됐습니다" 안내가 성공 안내를 덮었습니다. 저장은 한 번만 됐지만 사용자는 실패로 읽었습니다. 이제 저장하는 동안 두 버튼을 막고, 저장에 실패하면 다시 누를 수 있게 돌려 놓습니다.
- **지연 시간 칸에서 Enter가 아무 일도 하지 않던 문제 수정**: 숫자를 넣고 휴대폰 자판의 이동·완료(Enter)를 눌러도 변경안이 나오지 않았습니다. 이제 Enter는 '지연 변경안 보기'와 같습니다.
- **예정으로 복구한 일정에 이전 취소 사유가 남던 문제 수정**: 사유를 적고 취소한 일정을 복구해도 `cancelReason`·`cancelledAt`이 남아, 예정 일정 카드에 "취소 사유: …"가 계속 보였습니다. 이제 복구가 두 값을 지우고(`js/domain/live-itinerary.js`), 되돌리기는 사유까지 되살립니다.
- 위 세 가지는 v2.3.9에서 재현했습니다. 전용 브라우저 검사 `tests/schedule-change-ui.browser.cjs`(실제 두 번 누름·Enter·복구 후 카드·되돌리기·저장 실패 후 재시도)를 추가했습니다.

## [v2.3.9] - 2026-12-04

- 화면 분리(4단계) 30차입니다. `index.html` 인라인 스크립트 `[10]`·`[10.5]`의 공유 창 열기·링크 복사·'이 기기에 저장'·`?room=` 안내와, 전역 함수 묶음이던 `js/presentation/trip-transfer-ui.js`를 `SulsulTravel.TripShare` 하나로 합쳤습니다. 공유 창과 여행 화면의 버튼 10곳을 `share.*` 동작으로 바꿔 인라인 처리기가 87곳에서 77곳으로 줄었습니다(`index.html` 36 → 26). 쓰이지 않던 `joinTripByRoomCode`는 지웠고, 다른 화면이 부르는 `downloadTravelFile`·`acceptTravelSnapshot` 같은 이름은 그대로 내보냅니다.
- **'받은 링크 다시 가져오기'가 링크가 없을 때 아무 반응이 없던 문제 수정**: 주소에 받은 링크가 없으면 조용히 끝났습니다. 이제 이유와 다른 방법(링크 다시 열기, 여행 파일 가져오기)을 알립니다. 앱을 열 때의 확인은 지금처럼 조용합니다.
- **이미 가져온 링크를 다시 열면 같은 안내가 계속 뜨던 문제 수정**: 링크가 주소에 남아 새로 고칠 때마다 '이미 가져온 여행 사본입니다'가 반복됐고, 화면은 여행 목록에 머물렀습니다. 이제 주소에서 링크를 지우고 이미 가져온 그 여행을 엽니다.
- **클립보드 쓰기가 막히면 링크를 받을 수 없던 문제 수정**: 창이 포커스를 잃었거나 권한이 막혀 복사가 거절되면 "링크를 복사하지 못했습니다"만 보였습니다. 이제 클립보드가 없을 때처럼 링크를 직접 복사할 창을 띄웁니다.
- 위 세 가지는 v2.3.8에서 재현했습니다. 전용 브라우저 검사 `tests/trip-share.browser.cjs`(배포 주소처럼 보이는 가상 주소에서 실제 버튼·파일 선택·새로 고침)를 추가했습니다.

## [v2.3.8] - 2026-12-04

- 화면 분리(4단계) 29차입니다. `index.html` 인라인 스크립트 `[8]`의 삭제 확인 창과 여행 삭제·복제, 일정·지출 삭제 요청(`showConfirmDelete`·`requestDeleteTrip`·`duplicateTrip`·`requestDeleteSpot`·`requestDeleteExpense`, 약 130줄)을 `js/presentation/trip-actions.js`(`SulsulTravel.TripActions`)로 옮겼습니다. 준비물·통화·환전·기록 사진 삭제가 함께 쓰는 확인 창이므로 셸에는 같은 이름의 한 줄 입구를 남겼습니다.
- **복제한 여행에서 일정 되돌리기가 늘 실패하던 문제 수정**: 여행 복제가 모든 일정과 지출에 새 ID를 주면서, 함께 복사된 일정 변경 기록(`planHistory`)은 예전 ID를 가리켰습니다. 그래서 사본에서 '마지막 일정 변경 되돌리기'를 누르면 "저장하지 못했습니다"와 "변경할 일정이 이동되거나 없어졌습니다"만 보이고 아무것도 바뀌지 않았습니다(v2.3.7에서 재현). 이제 사본은 원본의 일정·지출 ID를 그대로 쓰고, ID가 없는 예전 항목만 새 ID를 받습니다. ID는 여행 안에서만 겹치지 않으면 되며 여행 사이에서 같은 ID를 찾는 코드는 없습니다.
- 지출 삭제 요청이 없는 번호를 받으면 오류를 내던 것을 조용히 무시하도록 했습니다.
- UI01(87)·HTML01(7) 기준은 그대로입니다. 전용 브라우저 검사 `tests/trip-actions.browser.cjs`를 추가했고, v2.3.7이 목록에 넣지 않은 `tests/ai-engine.browser.cjs`와 함께 `package.json`·`README.md`·`DEVELOPMENT.md` 검사 목록에 올렸습니다.

## [v2.3.7] - 2026-12-03

- 화면 분리(4단계) 28차입니다. `index.html` 인라인 스크립트 `[12]`의 AI 다중 모델·초안 생성·검증·적용 엔진(`AI_MODELS`·`callGeminiApiWithFallback`·`getAiOrchestrator`·`parseJsonBlock`·`normalizeAiDraftDays`·`createSmartLocalItinerary`·`generateAiDraftPayload`·`validateAiDraftPayload`·`plainAiValue`·`mergeItineraryProposal`·`applyAiDraftPayload`, 약 450줄)을 `js/application/ai-engine.js`(`SulsulTravel.AiEngine`)로 옮기고, 쓰지 않던 데드 함수 2개(`createEmptyTripDraft`·`normalizeDraftDaysOrder`)를 지웠습니다. 검사들이 바꿔 끼우는 전역 입구들은 셸에 한 줄씩 남겼습니다.
- **Gemini 빈 본문(`parts: []`) 응답 시 내부 TypeError 노출 차단**: HTTP 200 응답의 `candidates[0].content.parts`가 비어 있을 때 `parts[0].text` 접근이 `TypeError: Cannot read properties of undefined (reading 'text')`를 던져 영어 런타임 오류가 그대로 사용자 안내에 노출되던 문제를(v2.3.6에서 재현) 안전 조회와 `'빈 AI 응답'`(`status: 200`) 폴백으로 고쳤습니다.
- **오케스트레이터 동적 import 버전 동기화 및 실패 복구**: `getAiOrchestrator()`의 하드코딩된 `./js/application/orchestration.mjs?v=2.3.6`를 `SulsulTravel.version` 기반 주소로 바꾸고, 동적 import가 일시 실패할 때 거부된 Promise가 영구 고정되지 않도록 `.catch`에서 캐시를 초기화했습니다.
- UI01(87)·HTML01(7) 기준은 그대로이며 `index.html`이 약 435줄 줄었습니다. 전용 브라우저 검사 `tests/ai-engine.browser.cjs`(4개 시나리오)를 추가하고 정적 검사(`tests/index-static.test.mjs`, `tools-verify.ps1`)가 `js/application/ai-engine.js`를 함께 검사하도록 갱신했습니다.

## [v2.3.6] - 2026-12-03

- 화면 분리(4단계) 27차입니다. `index.html` 인라인 스크립트 `[12]`의 화면 쪽(검토 창 그리기 `renderAiDraftReview`, 작업 시작 `startAiDraftJob`, 승인·버리기·취소, 일정 초안 `generateAiItinerary`·여행기 다듬기 `generateAiJournalEssay`, 약 265줄)을 `js/presentation/ai-draft-ui.js`(`SulsulTravel.AiDraft`)로 옮겼습니다. 다른 화면과 검사가 부르는 전역 이름은 셸에 한 줄 입구로 남았습니다. 초안 생성·검증·적용 엔진은 다음 차례입니다.
- **AI 초안 검토 창을 ✕·바깥 누르기·Esc로 닫으면 모든 AI 요청이 막히던 문제**: 초안은 '초안 버리기' 버튼과 일부 화면의 뒤로 가기에서만 버려졌습니다. 다른 길로 닫으면 보이지 않는 초안이 '검토 중'으로 남아, 다시 열기 전까지 영수증·일정·여행기 등 모든 AI 요청이 `열려 있는 AI 초안을 먼저 적용하거나 버려 주세요`로 막혔고 그 창을 다시 열 방법이 없었습니다(v2.3.5에서 재현: 영수증 검토를 ✕나 Esc로 닫은 뒤 다음 영수증은 외부 호출 없이 이 문구만 보임). 이제 검토 창이 어느 길로 닫혀도 검토를 기다리던 초안은 버린 것으로 처리하고 같은 안내를 보입니다. 적용 중인 초안은 건드리지 않습니다.
- **영수증 검토 칸이 입력창과 다른 값을 보이던 문제**: 검토 칸은 분류를 `food`·`flight` 그대로 보이고 품목을 빼서, 버스표가 `flight`로 보이는데 승인하면 입력창에는 '교통'이 들어갔습니다(v2.3.5에서 재현). 입력창 채우기와 같은 분류 변환(`ReceiptScan.categoryKey`)으로 '분류: 교통'처럼 보이고 품목도 함께 보입니다.
- 검토 창의 '초안 버리기'·'검토 후 적용' 인라인 처리기 2곳을 `aiDraft.reject`·`aiDraft.approve`로 바꿨습니다(UI01 89 → 87곳, `index.html` 38 → 36곳).
- 회귀 검사: `tests/ai-draft-review.browser.cjs`(API 고정·셸 입구·버튼 위임, 영수증 검토의 품목·분류 이름, 버리기 버튼과 ✕로 닫은 뒤 바로 다음 초안, 적용 버튼, 320px, 키 없는 일정 초안의 기기 안 추천 코스와 외부 호출 없음, Esc로 버린 뒤 다시 요청). 정적 검사는 일정 초안 지시문을 `ai-draft-ui.js`에서 봅니다.

## [v2.3.5] - 2026-12-03

- 화면 분리(4단계) 26차입니다. `index.html` 인라인 스크립트의 `[16]` 영수증 사진·Vision OCR(`triggerReceiptScan`·`handleReceiptScan`·`callGeminiVisionApiWithFallback`)과 AI 초안 생성·적용 안의 영수증 분기를 `js/presentation/receipt-scan.js`(`SulsulTravel.ReceiptScan`의 `trigger`·`handleFile`·`readDraft`·`applyDraft`)로 옮겼습니다. 가계부의 영수증 입력 4곳과 빈 화면의 '영수증 자동 스캔'은 그대로 `expenses.receipt*` 동작이고, 이제 이 파일을 부릅니다. `SulsulTravel.triggerReceiptScan`·`handleReceiptScan`은 같은 함수를 가리키는 별칭으로 남겼습니다.
- **영수증 판독이 잘못된 API 키와 사용 한도를 알려 주지 않던 문제**: 사진 판독은 글 초안과 따로 만든 호출 함수를 써서, 잘못된 키(HTTP 400)나 사용 한도(429)가 와도 모델 세 개를 모두 부른 뒤 `⚠️ AI 초안을 만들지 못했습니다`만 보였습니다(v2.3.4에서 재현: 두 경우 모두 호출 3회, 같은 문구). 사진도 글 초안과 같은 `callGeminiApiWithFallback`에 `options.image`로 실어 보내게 해, 잘못된 키는 한 번만 부르고 `등록한 Gemini API 키를 확인해 주세요`, 모든 모델의 한도 초과는 `AI 사용 한도에 도달했습니다`로 안내합니다. 판독에 성공한 모델이 기본 모델이 아니면 AI 상태 표시도 글 초안처럼 대체 모델 사용으로 바뀝니다.
- UI01·HTML01 기준은 바뀌지 않았습니다(옮긴 구역에 인라인 처리기가 없었습니다). `index.html`이 약 135줄 줄었습니다.
- 회귀 검사: `tests/receipt-scan.browser.cjs`(API 고정, 예전 전역 없음, 영수증 입력 4곳의 동작 이름, 가짜 응답으로 판독 성공 → 사진이 `inline_data`로 실림·검토 승인·입력창 채움·저장, 잘못된 키 1회·키 안내, 사용 한도 안내, 실패 때 사진 유지·입력값 그대로). `package.json`에 v2.3.4에서 빠진 `test:journal-actions`도 더했습니다.

## [v2.3.4] - 2026-12-02

- 화면 분리(4단계) 25차(순간 기록·일정 기록 위임 전환 및 저장·삭제 연타 차단)입니다. `js/presentation/moment-journal.js`와 `js/presentation/activity-journal.js`를 `ui-actions.js` 뒤에서 불러오도록 정리하고, `#modal-moment-record`·`#modal-activity-record`·일정 기록 카드의 인라인 이벤트 처리기 31곳을 `momentJournal.*`·`activityJournal.*`·`shell.closeModal` 위임으로 전환했습니다.
- **저장·삭제 버튼 연타 시 중복 저장 동시 실행 차단**: `saveMomentRecord`·`deleteMomentRecord`·`saveActivityRecord`·`deleteActivityRecord`에 진행 중 잠금(`editor.saving`)이 없어 연타 시 `commitTripRecord`가 2회 동시 호출되던 문제를(v2.3.3에서 재현) 잠금 가드와 버튼 비활성화로 막았습니다. 저장 중 창 닫기(`closeMomentJournal`, `closeModal('modal-activity-record')`)도 지출 창과 같이 안내 후 차단합니다.
- **사진 뷰어 닫기 위임 정리**: `#activity-record-viewer` 닫기 버튼이 인라인 `hidden=true` 대신 `activityJournal.closeViewer`(`closeActivityPhotoViewer`)를 항상 호출하도록 통일해 Blob URL 해제와 요청 번호 증가가 누락되지 않게 했습니다.
- `UI01` 기준을 `120 → 89`곳(`index.html` 47 → 38곳, `moment-journal.js` 17 → 0곳, `activity-journal.js` 5 → 0곳)으로 처음으로 100 미만으로 낮췄고, `HTML01`도 `9 → 7`곳(`moment-journal.js` 1 → 0, `activity-journal.js` 1 → 0)으로 줄였습니다. 전용 브라우저 검사 `tests/journal-actions.browser.cjs`(2개 시나리오)를 추가했습니다.

## [v2.3.3] - 2026-12-02

- 화면 분리(4단계) 24차입니다. `js/presentation/companion-ui.js`에 남아 있던 큰 계획 화면(`renderCompanionPlan`)·거점 상세 본문(`renderCompanionDetail`)·날짜 고르기(`selectCompanionDetailDay`)·거점 바로가기(`scrollToPlanBlock`)를 `js/presentation/plan-blocks.js`(`SulsulTravel.PlanBlocks`의 `render`·`renderDetail`·`selectDetailDay`·`jumpToBlock`)로 합쳤습니다. 이 파일이 이미 두 화면을 열고 닫고 다시 그리던 곳입니다. `window.scrollToPlanBlock` 전역을 지웠고, `companion-ui.js`는 그리기 코드 없이 모바일 키보드 높이·헤더 높이·더보기 바깥 클릭 닫기만 남은 약 50줄 파일이 됐습니다.
- **하루짜리 거점의 상세 머리말이 같은 날짜를 두 번 쓰던 문제**: 큰 계획 카드는 하루 거점을 `DAY 4 · 7.4`로 보여 주는데, 같은 거점의 상세 머리말은 `7.4 – 7.4 · 1일 체류`였습니다(v2.3.2에서 재현). 두 곳이 같은 기간 표기 함수를 쓰도록 해 `7.4 · 1일 체류`로 맞췄습니다.
- 거점 바로가기의 인라인 처리기 1곳을 `planBlocks.jump`로 바꿔 `companion-ui.js`의 인라인 처리기와 escape 없는 삽입이 모두 0이 됐습니다(UI01 121 → 120곳, HTML01 `companion-ui.js` 11 → 0곳, `plan-blocks.js` 0곳). 빈 날 안내 아이콘에 `aria-hidden`을 붙였습니다.
- 확인했지만 결함이 아니었던 것: 헤드리스 Chrome에서는 거점 바로가기를 눌러도 페이지가 움직이지 않았지만, 부드러운 스크롤(`behavior: 'smooth'`)이 헤드리스에서 움직이지 않는 탓이었습니다. 같은 카드로 즉시 스크롤하면 정상으로 움직였고 강조 표시도 붙어서 고치지 않았습니다. 실제 기기에서는 확인하지 않았습니다.
- 회귀 검사: `tests/plan-overview.browser.cjs`(거점·날·일정 수, 거점 바로가기 강조와 카드가 없을 때 상세 열기, 카드 열기, 날짜 고르기와 포커스, 여러 날·하루 거점의 기간 표기, 빈 날 '일정 추가하기'·'기억 남기기', 완료·보관 묶음, 공유 사본 HTML, 인라인 처리기 0, 예전 전역 없음, 등록된 동작 이름, 320px). 기존 `live-itinerary`·`companion-modals` 검사와 정적 검사는 새 이름을 봅니다.

## [v2.3.2] - 2026-12-02

- 화면 분리(4단계) 23차입니다. `js/presentation/companion-ui.js`의 일정 카드·하루 일정 줄·날짜 고르기 줄(약 175줄)을 `js/presentation/spot-cards.js`(`SulsulTravel.SpotCards`)로 옮겼습니다. 거점 상세와 오늘 화면이 함께 씁니다. 예전 이름은 `companionSpot` → `spotHtml`, `companionTimeline` → `timelineHtml`, `companionDayPicker` → `dayPickerHtml`, `companionDate` → `date`, `detectSpotCategoryKind` → `kind`, `renderCityTransitionBridge` → `bridgeHtml`, `companionMapQuery` → `mapQuery`, `openCompanionDirections` → `openDirections`이고, `window.*` 전역 2개를 지웠습니다. `companion-ui.js`는 약 310 → 135줄이 됐습니다.
- **거점 상세에서 순서 편집·위아래 이동·시간 정렬이 화면에 반영되지 않던 문제**: `spot-realignment-ui.js`는 저장한 뒤 `renderPlanDetail`로 계획 화면을 다시 그리려 했는데, 이 함수는 이 기능이 들어온 `a34d967`(2026-11-06)부터 한 번도 존재한 적이 없습니다. `typeof … === 'function'`으로 감싸여 있어 오류 없이 건너뛰었습니다. 그래서 거점 상세에서 '순서 편집'을 눌러도 화살표가 나오지 않았고(버튼 글자도 그대로), 더보기의 '위로·아래로 이동'과 '30분·1시간 정렬' 적용은 저장만 되고 화면은 예전 순서와 시각을 그대로 보여 줬습니다(v2.3.1에서 재현: 첫째·둘째·셋째에서 아래로 이동 → 저장은 둘째·첫째·셋째, 화면은 그대로. 30분 정렬 → 저장 11:00·11:30·12:00, 화면 09:10·10:40·13:05). 이제 현장 편집과 같은 `refreshScheduleViews()`로 큰 계획·거점 상세·오늘·타임라인을 다시 그립니다.
- 일정 카드와 하루 일정 줄의 인라인 처리기 20곳을 `spotCard.*` 동작(`move`·`change`·`record`·`directions`·`insert`·`liveMove`·`moveTo`·`defer`·`remove`·`restore`·`toggleReorder`·`realign`)으로 바꿨습니다(UI01 141 → 121곳: `companion-ui.js` 21 → 1곳). HTML01은 `companion-ui.js` 32 → 11곳, 새 파일은 0곳입니다. 순서 편집 버튼에 `aria-pressed`를, 아이콘에 `aria-hidden`을 붙였습니다.
- 회귀 검사: `tests/spot-cards.browser.cjs`(거점 상세의 순서 편집 화살표·위아래 이동·30분 정렬 적용이 화면에 반영, 사이 추가·길찾기와 이동 경로 출발지·기록·취소 관리·기사님 창, 현장 편집의 위로·날짜 이동·나중에·제거·복구, 숙소·이동 배지, 공유 사본 HTML, 오늘 화면 카드, 예전 전역 없음, 카드 인라인 처리기 0, 등록된 동작 이름, 320px). 정적 검사는 새 파일·불러오는 순서·지운 이름을 봅니다.

## [v2.3.1] - 2026-12-02

- 화면 분리(4단계) 22차입니다. `js/presentation/companion-ui.js`의 일일 예산 소진 속도(Burn-Rate) 계산과 가계부 페이싱 HUD(약 140줄)를 `js/presentation/budget-pacing.js`(`SulsulTravel.BudgetPacing`)로 옮겼습니다. 예전 이름은 `calculateBudgetPacing(trip, walletData)` → `calculate(trip, now)`, `updateBudgetPacingHud(trip, walletData)` → `renderHud(trip)`, 오늘 화면의 `pacingMiniHtml` → `miniHtml(trip)`이고, `window.*` 전역 2개를 지웠습니다. `companion-ui.js`는 약 450 → 310줄이 됐습니다.
- **예산을 정해도 늘 꺼져 있던 문제**: 계산이 `walletData.totalBudgetKrw`·`trip.totalBudgetKrw`를 읽었는데, 둘 다 어디서도 만들지 않는 칸입니다(예산은 `trip.budget`, 기준 통화 단위). 그래서 이 기능이 들어온 `a34d967`(2026-11-06)부터 예산 900,000원 여행에서도 '목표 예산 설정하기'만 보였고, 오늘 화면의 예산 미니 배지도 한 번도 나오지 않았습니다(v2.3.0에서 재현). 이제 평생 통계와 같은 `LifetimeAnalytics.tripBudgetKrw`로 예산을 원화로 바꿉니다(기준 통화가 달러면 환율을 곱합니다).
- **오늘 쓴 돈에 외화를 원화 숫자로, 수입을 지출로 세던 문제**: 오늘 쓴 돈을 없는 칸 `e.currency`로 읽어 환율이 늘 1이었고(100달러 → ₩100), 수입(`type: 'income'`)도 더했습니다. 100달러 지출·5만 원 수입인 날을 ₩50,100으로 계산했습니다(올바른 값 ₩140,000, v2.3.0에서 재현). 이제 저장된 `krw`를 쓰고, 없으면 `curr`의 환율로 바꾸며, 수입은 뺍니다. 오늘 화면 HUD의 '오늘 지출'도 같은 `expenseKrw`를 씁니다.
- **며칠째인지를 기기 시간대로 세던 문제**: `new Date('2031-07-01')`(UTC 자정)를 기기 시각으로 맞춰 셌습니다. 기기가 리마 시간대면 7월 2일을 3일째로, 한국 시각으로 남미 여행을 보면 현지는 아직 1일째(7/1 20:00)인데 2일째로 셌고, 그 밤의 지출은 '오늘'에서 빠졌습니다(v2.3.0에서 재현). 이제 여행지 현지 날짜(`TripAdapter.resolveTodayDayIndex`)로 셉니다.
- 오늘 권장 한도는 (예산 − 오늘 전까지 쓴 돈) ÷ 오늘을 포함한 남은 날입니다. 오늘 전까지 쓴 돈에는 여행 전 항공권처럼 미리 낸 돈이 들어갑니다. 진행 막대에 `role="progressbar"`와 값을 붙였습니다.
- HTML01은 `companion-ui.js` 40 → 32곳, 새 파일은 0곳입니다. UI01은 그대로 141곳입니다(이 HUD는 이미 `budget.initialFunds`를 썼습니다).
- 회귀 검사: `tests/budget-pacing.browser.cjs`(예산 설정 버튼 → 초기 자산 창에서 900,000원 저장 → HUD 켜짐, 외화 `krw`·환율 환산·수입 제외·여행 전 지출, 오늘 화면 HUD와 같은 값, 달러 기준 예산, 리마 여행·리마 기기 시간대·여행 전후의 날짜, 경고 단계와 막대 100%, 예전 전역 없음, 320px). 정적 검사는 새 파일과 지운 전역을 봅니다.
- 레거시 도구 `tools/test-priority4-ux-enhancements.ps1`(게이트 밖)은 지운 `calculateBudgetPacing`·`updateBudgetPacingHud` 전역을 부르므로 그 항목이 동작하지 않습니다. 이 도구는 실제 앱이 만들지 않는 `totalBudgetKrw`를 가짜 지갑에 넣어 통과했습니다(실록 136호).

## [v2.3.0] - 2026-12-01

- 화면 분리(4단계) 21차입니다. `js/presentation/companion-ui.js`의 오늘 화면(하루의 여행: 다음 일정, 빠른 액션, 현장 HUD, 상황별 일정 조정, 하루의 흐름, 약 370줄)을 `js/presentation/today-view.js`(`SulsulTravel.TodayView`)로 옮겼습니다. 예전 이름은 `renderCompanionToday` → `render`, `selectCompanionTodayDay` → `selectDay`, `getTripTimeInfo` → `tripTimeInfo`, `getTodayWeatherInfo` → `weatherInfo`이고, 셸의 `completeTodaySpot`은 `complete`가 됐습니다. 쓰지 않던 `skipTodaySpot`·`confirmResetAiDraft`와 `window.*` 전역 5개를 지웠습니다.
- **현지 시각과 남은 시간 배지가 멈춰 있던 문제**: 오늘 화면은 "60초마다 갱신"한다고 되어 있었지만, 갱신 조건이 `window.State`를 봤습니다. `State`는 셸의 `const`라 창 속성이 아니어서 조건이 늘 거짓이었고, v2.0.0(`e72e47c`)부터 한 번도 갱신되지 않았습니다(v2.2.9에서 가짜 시계로 5분을 흘려도 현지 시각 10:30·"30분 뒤 시작" 그대로). 이제 분이 바뀔 때마다 현지 시각·시차·배지만 바꿉니다. 화면 전체를 다시 그리지 않으므로 펼친 '완료한 일정'·더보기 메뉴와 포커스가 그대로 남고, 여행지 날짜가 바뀌면(자정) 다시 그려 그날을 엽니다. 잠금을 풀거나 탭으로 돌아오면 곧바로 맞춥니다.
- **30분·45분 단위 시차를 시간 단위로 반올림하던 문제**: 인도(한국보다 3시간 30분 느림)·네팔(3시간 15분)을 "3시간 느림"으로, 7월의 애들레이드(30분 빠름)를 "1시간 빠름"으로 보여 줬습니다(v2.2.9에서 재현). 시차를 분 단위로 셉니다.
- **자정을 넘기는 일정이 진행 중인데 '지남'으로 보이던 문제**: `23:00~01:00` 일정을 23:30에 "예정 시각 22시간 30분 지남"으로 보여 줬습니다(v2.2.9에서 재현). 끝 시각이 시작보다 이르면 다음 날 끝나는 일정으로 읽습니다.
- **다른 날을 미리 볼 때 '오늘'이라고 부르던 문제**: 둘째 날을 미리 보면 HUD가 그날 지출을 "오늘 지출 ₩42,000", 진행률을 "오늘 일정 완주"로 불렀습니다(v2.2.9에서 재현). 이제 "이 날 지출"·"이 날 일정 완주"로 부릅니다.
- 오늘 화면과 날짜 고르기 줄의 인라인 처리기 18곳을 `today.*`·`shell.switchTab`(새 셸 동작)·`planBlocks.selectDetailDay`로 바꿨습니다(UI01 159 → 141곳: `companion-ui.js` 39 → 21곳). HTML01은 `companion-ui.js` 69 → 40곳, 새 파일은 0곳입니다.
- 회귀 검사: `tests/today-view.browser.cjs`(가짜 시계로 분 갱신·진행 중 전환·펼친 목록과 포커스 유지·자정 넘김, 분 단위 시차, 자정을 넘기는 일정, 상황 조정·지출·길찾기·기록·순간 기록·완료 저장·지도·하루 회고 버튼, 미리 보기 문구, 공유 사본 HTML, 일정 없는 여행의 빈 화면, 등록된 동작 이름, 320px). 기존 `companion-refresh`·`live-itinerary`·`plan-timeline` 검사와 정적 검사는 새 이름을 봅니다.
- 알려진 한계(이번에 재현했지만 아직 고치지 않음): 가계부의 '일일 예산 소진 속도'와 오늘 화면 HUD의 예산 미니 배지는 아직 `companion-ui.js`에 있고, 예산을 정해도 켜지지 않습니다(예산 900,000원 여행에서도 '목표 예산 설정하기'). 오늘 쓴 돈도 외화를 원화 숫자로, 수입을 지출로 셉니다(100달러 지출·5만 원 수입인 날을 ₩50,100으로 계산). 다음 차례에 옮기며 고칩니다. 레거시 도구 `tools/test-today-live-hud.ps1`(게이트 밖)은 지운 `window.*` 전역을 부르므로 동작하지 않습니다.

## [v2.2.9] - 2026-12-01

- 화면 분리(4단계) 20차입니다. `js/presentation/companion-ui.js`의 현장 퀵 캡슐(`#modal-quick-capsule`, 약 375줄: 날짜·무드·관련 일정 선택, 음성 메모, 사진 1장, 보관·삭제, AI 일기 초안과 승인 반영)을 `js/presentation/quick-capsule-ui.js`(`SulsulTravel.QuickCapsule`)로 옮겼습니다. 저장 경계(`commitTripCommand`, 실패 시 입력·사진 보존, AI는 승인 전 저장 없음)는 그대로입니다. 셸의 AI 초안 반영은 `SulsulTravel.QuickCapsule.applyDiaryDraft`를, 스토리 매거진은 `SulsulTravel.QuickCapsule.moodLabel`을 `typeof` 확인 없이 부릅니다.
- **음성 인식 중 창을 닫으면 마이크가 켜진 채 받아 적던 문제**: 셸 `closeModal`이 퀵 캡슐을 몰라 음성 인식을 멈추지 않았습니다. 창을 닫은 뒤에도 인식이 '녹음 중'으로 남았고, 그 뒤에 들린 말이 숨은 입력칸에 적혔습니다(v2.2.8에서 가짜 인식으로 재현: 닫은 뒤 `stop`·`abort` 모두 호출되지 않고 '닫은 뒤 들린 말'이 입력칸에 들어감). 이제 창을 닫으면 어떤 경로(✕·바깥 누르기·뒤로 가기·Esc)든 `abort`로 즉시 끊고, 닫은 뒤 도착한 결과는 버립니다. 마이크 버튼에 `aria-pressed`를 붙였습니다.
- 퀵 캡슐과 그 여는 버튼의 인라인 처리기 14곳을 `capsule.*`·`shell.closeModal`로 바꿨습니다(UI01 173 → 159곳: `index.html` 50 → 47곳, `companion-ui.js` 50 → 39곳). 여행 도구 메뉴의 캡슐 버튼은 누르면 메뉴를 닫습니다. HTML01은 `companion-ui.js` 71 → 69곳, 새 파일은 0곳입니다. 캡슐 삭제 버튼은 인라인 `onclick` 안의 JSON 대신 `data-entry`로 id를 넘깁니다.
- 바닥글의 엔진 버전 표시가 v2.2.0에서 멈춰 있던 것을 이번 버전으로 맞췄습니다.
- **릴리스 함정 제거**: `js/presentation/schedule-tuning-ui.js`가 RePlan 모듈을 `replan.mjs?v=2.2.8`처럼 버전을 박아 불렀습니다. 셸·`sw.js`의 `?v=`를 올리면 이 주소만 남아 서비스 워커 캐시와 어긋나 오프라인 RePlan(v2.2.3에서 고친 것)이 다시 깨집니다. 이번 버전을 올리자 `tests/service-worker.browser.cjs`가 잡았고(배포 전), 주소를 `SulsulTravel.version`에서 만들게 했습니다. 정적 검사가 `js/` 아래 파일에 `?v=x.y.z`가 박혀 있으면 실패합니다.
- **날짜가 지나면 깨지는 검사**: `tests/draft-studio.browser.cjs`의 합성 여행 시작일이 2026-12-01이어서, 그날부터 여행이 '진행 중'으로 판정되어 작업 공간이 오늘 탭으로 열리고 계획 탭의 버튼을 찾지 못했습니다. 검사가 계획 탭을 직접 열게 했습니다.
- 회귀 검사: `tests/quick-capsule.browser.cjs`(오늘 화면·여행 도구 메뉴에서 열기, 가짜 음성 인식으로 시작·이어 붙이기·멈춤, 창을 닫을 때 끊기·닫은 뒤 결과 버리기, 무드·날짜·관련 일정 저장과 음성 사용 표시, 삭제 확인, 공유 사본 HTML, 등록된 동작 이름, 320px). 기존 `tests/field-records.browser.cjs`·`field-records.test.mjs`는 새 이름을 봅니다.
- 알려진 한계: 실제 기기의 마이크·음성 인식은 확인하지 않았습니다(헤드리스 Chrome에는 마이크가 없어 가짜 인식으로 검사). `companion-ui.js`에는 오늘 화면·HUD·큰 계획 표시·예산 소진 속도가 남아 있습니다.

## [v2.2.8] - 2026-11-26

- 화면 분리(4단계) 19차(렌더 중 저장·전역 상태 제거 및 기사님 카드·긴급 SOS·스토리 매거진 분리)입니다. `js/presentation/companion-ui.js`의 현지어 기사님 카드(`#modal-taxi-card`), 긴급 SOS(`#modal-sos-emergency`), 스토리 매거진(`#modal-story-magazine`)(약 420줄)을 `js/presentation/companion-modals-ui.js`(`SulsulTravel.CompanionModals`)로 옮겼습니다.
- **렌더 중 저장 및 전역 오염 제거**: `PlanBlocks.ensureStructure()`의 블록 ID 생성을 타임스탬프 없는 결정적 ID로 전환하고 `renderCompanionPlan()`의 `void saveTrips({ bump: false })`를 제거해 `ASYNC01` 허용 목록을 `1 → 0`(완전 해소), `WRITE01`을 `13 → 12`로 낮췄습니다. `window.__spotReorderModeActive`(`SpotRealignmentUI.isReorderMode()` 전환)와 `window.__companionHudTimer`(IIFE 지역 변수화)를 모두 제거해 `GLOBAL01`을 `4 → 2`로 낮췄습니다.
- **동행 모달 보안·상태 결함 수정**:
  - 기사님 카드 주소 복사의 `onclick="copyTaxiCardAddress('${escapeHtml(address)}...')"` 따옴표 주입(XSS)을 `data-on-click="companionModals.copyTaxi"`·`data-address` 위임으로 차단하고, 빈 일차 호출 시 이전 목적지가 모달에 그대로 남던 문제를 빈 상태 안내 렌더로 고쳤습니다(v2.2.7에서 재현).
  - 긴급 SOS 복사 버튼(`copySosPhraseText`) 연타 시 `'복사됨'`이 원본으로 캡처돼 버튼이 영구 고착되던 결함을 요소별 `WeakMap` 복원 타이머로 고치고, 잘못된 언어/카테고리/증상 ID 폴백 및 `aria-pressed` 속성을 보강했습니다(v2.2.7에서 재현).
  - 스토리 매거진(`renderStoryMagazineContent`) 대표/일차 이미지에 `TravelStory.safePhoto` URL 검증을 적용해 위험한 스킴(`javascript:`) 출력을 차단했습니다.
- `index.html`(10곳)과 `companion-ui.js`(17곳)의 인라인 이벤트 처리기 27곳을 `companionModals.*`·`shell.closeModal`로 전환해 `UI01` 기준을 `200 → 173`곳(`index.html` 60 → 50곳, `companion-ui.js` 67 → 50곳), `HTML01`을 `companion-ui.js` `94 → 71`곳(새 파일 0곳)으로 낮췄습니다. 전용 브라우저 검사 `tests/companion-modals.browser.cjs`(4개 시나리오)를 추가했습니다.

## [v2.2.7] - 2026-11-26

- 화면 분리(4단계) 18차(PDF 완주 보고서·GitHub Gist 백업·AI 여행 비서 채팅 및 전역 토스트 타이머 정리)입니다. `index.html`의 `#modal-pdf-report`(약 195줄), GitHub Gist 백업/복원(약 160줄), `#modal-ai-chat`(약 130줄)을 각각 `js/presentation/report-ui.js`(`SulsulTravel.ReportUI`), `js/presentation/gist-sync-ui.js`(`SulsulTravel.GistSync`), `js/presentation/ai-chat-ui.js`(`SulsulTravel.AiChat`)로 분리하고 `window.__toastTimer` 전역을 지역 변수로 정리했습니다(`GLOBAL01` 5 → 4개).
- **PDF 완주 보고서 예산·안전성 수정**: 외화 여행(예: `EUR 2,000`)에서 목표 예산이 원화 환산 없이 `₩2,000`으로 표시되고 예산 잔액이 `₩0`으로 무너지던 결함을 `LifetimeAnalytics.tripBudgetKrw(trip)` 환산으로 고쳤으며, `trip.title`이 비어 있을 때 `downloadReportAsHtml()`이 `TypeError`로 중단되던 결함을 안전한 기본 제목 처리로 수정했습니다(v2.2.6에서 재현).
- **Gist 백업 중복 생성 차단·URL 정규화·토스트 이스케이프**: `syncToGist()`·`syncFromGist()`에 진행 중 잠금(`pushingGist`/`pullingGist`)을 추가해 연타 시 `POST /gists`가 중복 실행되던 결함을 막았고(v2.2.6에서 재현), 전체 Gist URL 붙여넣기에서 ID를 자동 추출하며 원격 Gist ID를 `escapeHtml`로 감싸 토스트 삽입을 차단했습니다.
- **AI 채팅 중복 전송 차단·DOM 보존**: `sendAiChatMessage()`에 진행 중 잠금(`sendingChat`)·전송 버튼 비활성화·순번 기반 로딩 ID를 적용해 연타 시 동시 요청과 스피너 충돌을 막았고(v2.2.6에서 재현), `innerHTML +=` 대신 `insertAdjacentHTML('beforeend', ...)`로 기존 대화 DOM을 보존하며 Enter 키 입력을 위임 리스너로 전환했습니다.
- `index.html`의 인라인 이벤트 처리기 18곳을 `report.*`·`gistSync.*`·`aiChat.*`·`shell.closeModal`로 전환해 `UI01` 기준을 218 → 200곳(`index.html` 78 → 60곳), `HTML01`을 `index.html` 7 → 4곳(새 파일 3개 모두 0곳)으로 낮췄습니다. 전용 브라우저 검사 `tests/report-gist-chat.browser.cjs`(3개 시나리오)를 추가했습니다.

## [v2.2.6] - 2026-11-26

- 화면 분리(4단계) 17차(현장 도구 모음 — 빠른 환율 계산기·서바이벌 스페인어·실시간/오프라인 GPS 스팟 레이더)입니다. `index.html`의 `#modal-quick-currency`, `#modal-survival-spanish`, `#gps-radar-card` 제어(약 435줄)를 `js/presentation/field-tools-ui.js`(`SulsulTravel.FieldTools`)로 옮겼습니다.
- **보안(XSS 차단)**: GPS 모의 위치 `<option>`의 도시명 미이스케이프 DOM 주입, 주변 스팟 알약의 `onclick="updateGpsRadarUI(..., '${s.name}')"` 따옴표 코드 실행, 서바이벌 스페인어 `copySpanishText`의 `showToast`(`innerHTML`) 태그 삽입 취약점을 모두 `data-on-click`·`data-*` 위임과 `escapeHtml`로 차단했습니다(v2.2.5에서 재현).
- **GPS 레이더 좌표·상태·보호 보강**: 일반 여행의 `city_0` 모의 위치가 항상 서울(`37.5665, 126.9780`)로 떨어지던 결함을 실제 여행 스팟·`RouteMap.CITY_GEO_COORDS`·`SulsulGeo` 좌표 해석으로 수정했고, `updateGpsRadarUI`가 `State.gps.tripId`를 누락해 재렌더마다 위치가 초기화되던 결함을 고쳤습니다(v2.2.5에서 재현). `addGpsSpotToActiveDay`에 `requireSharedPlanEdit()`·연타 잠금·오늘 일차 우선 배치를 적용하고 Google Maps 열기에 `noopener,noreferrer`를 추가했습니다.
- **빠른 환율 계산기 정확성**: 활성 여행 통화(예: `JPY`)를 자동으로 칩 상단에 포함·기본 선택하고, 열 때 `#quick-calc-chk-mep` 체크박스를 `State.isMepEnabled`와 동기화하며, 음수 입력은 `0`원으로 클램프하고 통화 칩에 `aria-pressed`를 동기화했습니다(v2.2.5에서 재현).
- `index.html`의 인라인 이벤트 처리기 29곳을 `fieldTools.*`·`shell.closeModal`로 전환해 `UI01` 기준을 247 → 218곳(`index.html` 107 → 78곳), `HTML01`을 `index.html` 21 → 7곳(새 파일 0곳)으로 낮췄습니다. 전용 브라우저 검사 `tests/field-tools.browser.cjs`(2개 시나리오)를 추가했습니다.

## [v2.2.5] - 2026-11-26

- 화면 분리(4단계) 16차(여행 설정·일정 초안 편집 스튜디오)입니다. `index.html`의 `#modal-ai-trip` 제어와 `draftStudioState`·`openTripDraftStudio`·`saveDraftStudioSettingsOnly`·`executeDraftStudioGeneration` 등 약 675줄을 `js/presentation/draft-studio-ui.js`(`SulsulTravel.DraftStudio`)로 옮겼습니다.
- **초안 스튜디오 미초기화 진입 복구**: 빈 여행의 'AI 초안 만들기'(`companion-ui.js`), 일정표 AI 추천 배너(`plan-timeline.js`), 새 여행 생성 직후(`create-trip-ui.js`)가 `openTripDraftStudio()` 대신 `openModal('modal-ai-trip')`을 직접 호출해 날짜·거점이 빈 상태로 열리고 저장 시 오류로 실패하던 결함을 고쳤습니다(v2.2.4에서 재현). 이제 모든 진입 경로가 `SulsulTravel.DraftStudio.open()`으로 상태를 초기화합니다.
- **보안(XSS 차단)**: 검색 결과 직접 추가 버튼(`addCustomDraftStudioCountry`)과 소도시 토글(`toggleDraftStudioCity`)의 `onclick` 문자열 조합을 `data-on-click`·`data-*` 위임으로 전환했고, `showToast`가 `innerHTML`을 쓰는 경로에서 커스텀 국가명이 이스케이프 없이 토스트 DOM에 삽입되던 결함(`<img id="toastxss">`)을 `escapeHtml`로 차단했습니다(v2.2.4에서 재현). 검색 원본 대소문자도 함께 보존합니다.
- **날짜 역전 거절·연타 방지·접근성**: 종료일이 출발일보다 앞선 입력을 `change`와 저장/생성 단계 모두에서 거절하고 UTC 달력 연산으로 일수를 계산합니다. `saveDraftStudioSettingsOnly()`에 진행 중 잠금(`savingSettings`)과 버튼 비활성화를 추가해 연타 중복 저장을 막았고, 권역 탭·국가/도시/컨셉 칩에 `aria-pressed`를 동기화하며 미지 권역 키는 `'all'`로 폴백했습니다.
- `index.html`(28곳)과 `companion-ui.js`(2곳)의 인라인 이벤트 처리기 30곳을 `draftStudio.*`·`shell.closeModal`로 전환해 `UI01` 기준을 277 → 247곳(`index.html` 135 → 107곳, `companion-ui.js` 69 → 67곳), `HTML01`을 `index.html` 44 → 21곳(새 파일 0곳)으로 낮췄습니다. 전용 브라우저 검사 `tests/draft-studio.browser.cjs`(2개 시나리오)를 추가했습니다.

## [v2.2.4] - 2026-11-26

- 화면 분리(4단계) 15차(새 여행 만들기 모달·전 세계 국가/도시 스마트 선택기·거점 일자 배분·오프라인 자동 일정 생성)입니다. `index.html`의 `#modal-create-trip` 제어와 `allocateTripHubs`·`generateAutoSpotsForTrip`·`submitCreateTrip` 등 약 1,230줄을 `js/presentation/create-trip-ui.js`(`SulsulTravel.CreateTrip`)로 옮겼습니다.
- **보안**: 검색 결과의 직접 추가 버튼(`addCustomCreateTripCountry`)과 소도시 토글(`toggleCreateTripCity`)이 `onclick` 문자열 안에 값을 직접 끼워 넣어 작은따옴표가 든 검색어(`x');window.__pwn=1;//`) 클릭 시 임의 스크립트가 실행되던 결함을 고쳤습니다(v2.2.3에서 재현). 모든 동작을 `data-on-click`·`data-query`·`data-city` 위임과 `escapeHtml`로 전환했습니다.
- **날짜 정확성(KST)**: `submitCreateTrip`이 `new Date(start + 'T00:00:00').toISOString().slice(0, 10)`으로 날짜를 계산해 KST(UTC+9) 환경에서 AI 대기 일정 Day 1 날짜가 하루 앞당겨지던 결함(`2026-10-01` → `2026-09-30`)을 고쳤습니다(v2.2.3에서 재현). 이제 UTC 달력 연산으로 AI·로컬 초안·수동 일정 모두 정확한 `YYYY-MM-DD`를 기록합니다.
- **거점 배분·입력 검증**: `allocateTripHubs`가 `popularCities` 대신 존재하지 않는 `cities` 필드를 읽어 다국가 도시가 첫 번째 국가로 쏠리던 결함과 단기 여행(예: 2일 3개국)에서 0일 거점이 `|| 1`로 부풀어 총 일수를 초과하던 결함을 고쳤습니다(v2.2.3에서 재현). 또한 종료일이 시작일보다 앞선 입력을 거절하고, 명시 입력한 `0`원 예산이 `3,000,000`으로 덮어씌워지지 않도록 보존하며 연타 중복 생성을 막았습니다.
- 권역 탭·국가 칩·도시 칩·컨셉 칩에 `aria-pressed`를 동기화하고 잘못된 권역 키는 `'all'`로 폴백했습니다. `index.html`의 인라인 이벤트 처리기 35곳을 `createTrip.*`·`shell.closeModal`로 전환해 `UI01` 기준을 312 → 277곳(`index.html` 170 → 135곳), `HTML01`을 `index.html` 64 → 44곳(새 파일 0곳)으로 낮췄습니다. 전용 브라우저 검사 `tests/create-trip.browser.cjs`(2개 시나리오)를 추가했습니다.

## [v2.2.3] - 2026-11-25

- **오프라인 RePlan 모듈 로딩 복구(긴급 수정)**: 실서버 `v2.2.2` 오프라인 검증에서 `js/domain/replan.mjs`의 정적 import(`ai-draft-validation.js?v=2.0.1`, `live-itinerary.js?v=2.0.1`)가 `sw.js` 프리캐시 버전과 어긋나 오프라인 즉시 일정 재배치가 `Failed to fetch dynamically imported module`로 실패하던 결함을 발견·수정했습니다. 브라우저에 이미 로드된 `SulsulTravel.AiDraftValidation`·`SulsulTravel.LiveItinerary`를 재사용하고 Node 단위 테스트 환경에서만 조건부 import하도록 바꿨습니다.
- `tests/service-worker.browser.cjs`에 오프라인 서비스워커 환경에서 `SulsulTravel.ScheduleTuning.getReplanDomain()` 로드 검증을 추가했습니다.

## [v2.2.2] - 2026-11-25

- 화면 분리(4단계) 14차(스팟 추가·수정 모달, 실시간 일정 튜닝, RePlan 검토)입니다. `index.html`의 `#modal-spot`·`#modal-schedule-tuning`·`#modal-replan-review` 제어와 관련 로직(약 425줄)을 `js/presentation/schedule-tuning-ui.js`(`SulsulTravel.ScheduleTuning`)로 옮겼습니다.
- 시간 미정(`time === ''`) 스팟을 수정 모달로 열었을 때 `#spot-form-time`에 `'09:00'`이 임의로 채워져 저장 시 시각이 조작되던 결함을 고쳤습니다(v2.2.1에서 재현). 이제 빈 값을 그대로 유지합니다.
- **보안**: 스팟·일정 튜닝 모달의 일차 `<select>` 옵션이 `d.dayNum`을 escape 없이 넣어 공유 사본의 태그(`</option></select><img ...>`)가 DOM에 삽입되던 결함을 고쳤습니다(v2.2.1에서 재현). 양의 정수로 정규화한 일차 번호와 `escapeHtml`만 사용합니다.
- `openAddSpotToDay`·`openScheduleTuningModal`에 범위를 벗어난 일차·구간 인덱스가 전달되면 `<select>` 값이 비고(`""`), 빈 `trip.days`에서 깨진 스팟 모달이 열리던 문제와 `rebalanceTripSchedule`이 `'range:0:1'` 구간 문자열을 처리하지 못해 0건을 수정하던 문제를 고쳤습니다(v2.2.1에서 재현).
- `applyPendingReplan()` 실행 중 `#btn-apply-replan`을 잠가 연타 시 중복 저장·오탐 충돌 토스트를 막았고, 0분 오프라인 재배치 검토 화면에 전용 안내를 추가했으며, 튜닝 빠른 변수 프리셋 6종에 `aria-pressed`를 동기화했습니다.
- `index.html`(26곳)과 `companion-ui.js`(8곳)의 인라인 이벤트 처리기 34곳을 `scheduleTuning.*`·`shell.closeModal`로 전환해 `UI01` 기준을 346 → 312곳(`index.html` 196 → 170곳, `companion-ui.js` 77 → 69곳), `HTML01`을 `index.html` 68 → 64곳·`companion-ui.js` 96 → 94곳(새 파일 0곳)으로 낮췄습니다. 전용 브라우저 검사 `tests/schedule-tuning.browser.cjs`(2개 시나리오)를 추가했습니다.

## [v2.2.1] - 2026-11-25

- 화면 분리(4단계) 13차(설정·테마·PWA 설치 안내·안내 모달)입니다. `index.html`의 3-Way 테마 엔진, 설정 모달·Gemini API 키 관리, PWA 설치·시작 가이드 배너·설치 안내 모달, 푸터 안내·후원·버전 이력 모달(약 820줄)을 `js/presentation/settings-ui.js`(`SulsulTravel.SettingsUI`)로 옮기고 `shell.switchView`를 `js/presentation/shell-actions.js`에 추가했습니다.
- 설정 모달 → 버전 기록 전체, 기기 간 백업 안내 → 지금 백업하러 가기, AI 채팅 오류 → API 키 점검/등록처럼 모달에서 다른 모달로 바로 전환할 때 `closeModal(..., true)`가 빠져 350ms 연타 방지 가드에 걸려 이전 창이 뒤에 남던 결함과, 백업/AI 안내 버튼이 항상 기본 `theme` 탭으로 열리던 결함을 고쳤습니다(v2.2.0에서 재현). 이제 즉시 닫히며 각각 `data`·`ai` 탭으로 열립니다.
- Gemini API 키를 처음 등록하는 화면에서 입력만 하고 `[연결 테스트]`를 누르면 입력값이 무시되던 결함, 키 변경 중 잘못된 키로 연결 테스트가 실패해도 기존 정상 키가 `State.geminiKey`와 `localStorage`에 덮어씌워지던 결함, 새 키 저장·삭제 뒤 `State.aiFallbackActive`가 `true`로 남던 결함을 고쳤습니다(v2.2.0에서 재현).
- `switchSettingsTab`·`switchInstallTab`에 잘못된 탭 키가 들어오면 모든 패널이 숨겨지던 문제를 기본 탭 폴백으로 막고, 설정 탭·3단 테마 버튼·설치 플랫폼 탭에 `aria-pressed`를 동기화했습니다.
- 인앱 브라우저 설치 안내의 Chrome 인텐트 링크가 HTTP 환경에서도 `scheme=https`를 고정하고 escape 없이 삽입되던 문제(v2.2.0 재현)를 실제 프로토콜 반영과 `escapeHtml`로 고치고, 과장된 오프라인/영구 보관 안내 문구를 개인정보처리방침 기준에 맞게 다듬었습니다.
- 인라인 이벤트 처리기 63곳을 `settings.*`·`shell.*`로 옮겨 `UI01` 기준을 409 → 346곳(`index.html` 259 → 196곳), `HTML01` `index.html`을 69 → 68곳(새 파일 0곳)으로 낮췄습니다. 전용 브라우저 검사 `tests/settings-ui.browser.cjs`(3개 시나리오)를 추가했습니다.

## [v2.2.0] - 2026-11-25

- 화면 분리(4단계) 12차(내 여행 허브 화면)입니다. 오도미터 순차 올림 원칙(`v2.1.9 → v2.2.0`)에 따라 버전을 올리고, `index.html`의 허브 필터·검색·정렬·보기 전환·대표 사진·D-Day 배지·목록/히어로/표준 카드 렌더링(약 970줄)을 `js/presentation/hub-view.js`(`SulsulTravel.HubView`)로 옮겼습니다.
- 허브 카드 예산 표시와 예산 정렬이 여행 통화(`trip.currency`)를 무시한 채 외화 숫자를 원화(`₩2,000`)로 표시하고, 예산이 0원인 여행에 임의 기본값(`₩5,000,000` / `₩500만`)을 지어내던 결함을 고쳤습니다(v2.1.9에서 EUR 2,000 여행 `₩1,500,000 / ₩2,000 (100%)`·0원 여행 `₩500만` 재현). `LifetimeAnalytics.tripBudgetKrw(trip)`로 원화 환산해 표시·정렬하며 0원 예산은 `'미설정'`으로 표시합니다.
- 목록 카드가 `durationDays`가 없는 여행에 옛 22일 하드코딩(`(22일)`)을 표시하던 결함을 고쳐 실제 `days.length`·날짜 차이를 계산합니다(v2.1.9에서 4일 파리 여행 `(22일)` 재현).
- **보안**: 목록·격자 카드가 `coverEmoji`·`startDate`·`endDate`를 escape 없이 HTML로 넣고, `trip.id`를 `onclick="openTripWorkspace('${trip.id}')"` 문자열에 그대로 끼워 따옴표가 든 ID의 클릭이 깨졌으며, `resolveTripCover`가 `trip.coverPhoto`의 안전한 래스터 이미지 스킴을 검사하지 않았습니다(v2.1.9에서 `<img id="hubxss-*">` DOM 생성 및 따옴표 구문 파손 재현). 모든 값을 `escapeHtml`로 넣고 `isSafeCoverUrl`로 커버 이미지 주소를 검증하며, 모든 카드 동작을 `data-on-click="hub.*"`·`data-trip-id`로 전환했습니다.
- 선택한 국가의 마지막 여행이 삭제된 뒤 `updateHubFilterDropdowns()`가 `State.hubFilters.country`를 초기화하지 않아 국가 선택창이 비고 나머지 여행이 모두 숨겨지던 결함을 고쳤습니다(v2.1.9에서 재현).
- 허브 필터 바·활성 칩·빈 상태·커버 배너·카드 액션의 인라인 처리기 35곳을 `hub.*` 동작으로 옮겼습니다(UI01 444 → 409곳, `index.html` 294 → 259곳). `index.html`의 HTML01은 147 → 69곳(-78), 새 파일은 0곳입니다.
- 회귀 검사: `tests/hub-view.browser.cjs`(통화 환산 예산·미설정 예산·정확한 일수·원화 기준 예산 정렬, 필터/칩 개별 해제·따옴표 ID 카드 열기·삭제된 국가 필터 자동 초기화, 공유 사본 HTML·위험 `coverPhoto` 차단·등록된 동작·320px). 위 결함들은 v2.1.9 코드에서 재현했습니다.
- 알려진 한계: 허브 온보딩(`renderDemoOnboarding`), 여행 삭제(`requestDeleteTrip`), 여행 복제(`duplicateTrip`)는 셸 저장 경계로 남겼으며 설정·공유 분리(A-5)와 함께 정리합니다. 실제 휴대폰에서 확인하지 않았습니다.

## [v2.1.9] - 2026-11-25

- 화면 분리(4단계) 11차(평생 여행 통계 대시보드)입니다. `index.html`의 `#modal-analytics` 열기·탭 전환(`openAnalyticsModal`·`switchAnalyticsTab`·`toggleAnalyticsView`)과 `renderLifetimeAnalytics`·6대 지표 드릴다운(`toggleStatDrilldown`·`closeStatDrilldown`·`renderStatDrilldown`, 약 540줄)을 `js/presentation/lifetime-analytics.js`(`SulsulTravel.LifetimeAnalytics`)로 옮겼습니다.
- 요약 비교표·총 여정 드릴다운·지출 랭킹 드릴다운이 앱에서 쓰지 않는 `t.budgetKrw || 0`만 읽어 모든 여행의 목표 예산이 `₩0만`, 소진율이 `0%`로 표시되던 결함을 고쳤습니다(v2.1.8에서 KRW 200만·EUR 1,000 여행 모두 `₩0만 / 0%` 재현). 여행의 `budget`과 `currency`를 `getCurrencyRate`로 원화 환산해 표시합니다.
- 상태 분포 바·범례는 `TripAdapter.resolveTripStage(t)`로 날짜 기준 단계를 계산하면서, 바로 아래 요약 비교표와 여정 드릴다운은 `t.status || 'planned'`를 읽어 과거 완료 여행과 날짜 없는 버킷리스트가 모두 `'예정'`으로 표시되던 불일치를 고쳤습니다(v2.1.8에서 범례 `완료 1 · 버킷 1` 대비 표 `예정` 재현).
- **보안**: 요약표와 여정 드릴다운이 `startDate`·`endDate`를 escape 없이 HTML로 넣고, 여행 ID를 `onclick="...openTripWorkspace('${t.id}')"` 문자열에 그대로 끼워 따옴표가 든 ID가 동작을 깨뜨리고 공유 사본 날짜 HTML이 요소가 됐습니다(v2.1.8에서 `<img id="laxss-date">` 생성 및 따옴표 구문 파손 재현). 모든 값을 `escapeHtml` 또는 `textContent`로 넣고 `data-on-click="lifetimeAnalytics.openTrip"`·`data-trip-id`로 전환했습니다. 여정 이동 시 `closeModal('modal-analytics', true)`로 350ms 연타 가드에 막히지 않고 닫히며, 6대 지표 카드를 `<button type="button" aria-expanded>`로 개선했습니다.
- 통계 진입 버튼·모달 닫기·6대 지표 카드·드릴다운·워크스페이스 통계 액션의 인라인 처리기 20곳을 `lifetimeAnalytics.*`·`shell.closeModal`로 옮겼습니다(UI01 464 → 444곳, `index.html` 314 → 294곳). `index.html`의 HTML01은 188 → 147곳(-41), 새 파일은 0곳입니다.
- 회귀 검사: `tests/lifetime-analytics.browser.cjs`(헤더 통계 버튼 실클릭·KRW 환산 예산·`resolveTripStage` 상태 배지 일관성, 6대 드릴다운 실클릭·`aria-expanded`·소진율·따옴표 ID 및 가계부 이동, 워크스페이스 통계 패널·공유 사본 HTML 안전성·등록된 동작·320px). 위 결함 세 가지는 v2.1.8 코드에서 재현했습니다.
- 알려진 한계: 허브 목록·검색·필터·카드·스와이프는 다음 릴리스(v2.2.0)에서 옮깁니다. 실제 휴대폰에서 확인하지 않았습니다.

## [v2.1.8] - 2026-11-25

- 화면 분리(4단계) 10차(계획 탭 4차 — 큰 계획·구간 상세·서브탭)입니다. `index.html`의 큰 계획 구조 해석·구간 상세 열기/닫기·큰 계획 편집 모달·`switchPlanSubTab`(약 350줄)과 `js/presentation/companion-ui.js`의 보기 방식 전환(`setPlanPresentation`·`openPlanPresentation`)을 `js/presentation/plan-blocks.js`(`SulsulTravel.PlanBlocks`)로 옮겼습니다.
- 하루 구간(`block.days.length === 1`)을 편집할 때 잠긴 종료일(`#plan-block-edit-end-date`)이 옛 날짜로 남아, 시작일을 바꾼 뒤 저장하면 `planBlockMeta[id]`에 종료일이 시작일보다 과거로 저장되고 구간 상세 헤더가 `4.15 – 4.10 · 1일 체류`로 깨지던 문제를 고쳤습니다(v2.1.7에서 재현). 시작일 입력 시 잠긴 종료일을 실시간으로 맞추고 저장 시에도 1일 구간의 `endDate`를 `startDate`로 동기화합니다.
- 큰 계획 편집 저장 뒤 워크스페이스 상단 도시 수(`#stat-ws-places`)와 일정표 날짜가 갱신되지 않던 문제(v2.1.7에서 `그라나다, 톨레도` 저장 뒤 `1개국 1도시` 잔류 재현)를 고쳐 `renderActiveTripWorkspace()`로 전체 워크스페이스를 동기화하고, 저장 시점 공동 계획 편집 권한(`requireSharedPlanEdit`)과 중복 저장 방지 가드를 추가했습니다.
- 활성 여행이 없을 때 `buildPlanBlocks`·`openPlanBlock`이 `TypeError: Cannot read properties of undefined (reading 'days')`를 던지던 문제와, 잘못된 서브탭 ID 전달 시 4개 서브탭 뷰가 모두 숨겨지던 문제를 고쳤습니다(모두 v2.1.7에서 재현). `#btn-subtab-*` 4종과 확정 상태 칩 4종에 `aria-pressed`를 동기화합니다.
- `#companion-plan-nav`, `#plan-subtabs-nav`, `#plan-block-detail-page`, `#modal-plan-block-edit`과 `companion-ui.js` 큰 계획 카드·상세 일기 버튼의 인라인 처리기 25곳을 `planBlocks.*`·`shell.closeModal` 동작으로 옮겼습니다(UI01 489 → 464곳, `index.html` 334 → 314곳, `companion-ui.js` 82 → 77곳). 새 파일의 HTML01은 0곳입니다.
- 회귀 검사: `tests/plan-blocks.browser.cjs`(보기 방식·4대 서브탭 실클릭·미지 ID 폴백, 1일 구간 시작일 편집 `endDate` 동기화·상태 칩 `aria-pressed`·IndexedDB 저장·상단 도시 수 갱신, 다일 구간 저장 실패 시 입력·원본 보존·미저장 이탈 감지·날짜 동기화, 상세→일기 이동·공유 사본 HTML 안전성·빈 여행 방어·320px). 위 결함 네 가지는 v2.1.7 코드에서 재현했습니다.
- 알려진 한계: 큰 계획 카드 본문(`renderCompanionPlan`·`renderCompanionDetail`)의 HTML 렌더는 오늘 화면과 공용 도우미를 함께 쓰고 있어 `companion-ui.js`에 남아 있으며 A-8에서 분리합니다. 실제 휴대폰에서 확인하지 않았습니다.

## [v2.1.7] - 2026-11-24

- 화면 분리(4단계) 9차(계획·통계 노선도)입니다. `index.html`의 [4.5] 동적 관광 일러스트 노선도·위성 궤적 뷰어·공용 여행 좌표 해석(`CITY_GEO_COORDS`·`getTripGeoData`, 약 1,000줄)을 `js/presentation/route-map.js`(`SulsulTravel.RouteMap`)로 옮겼습니다.
- 전역 상태 3종(`window.__routeMapIsGlobalAllTrips`·`window.__routeMapFocusCountry`·`window.__globalTripBoundsMap`)을 모듈 안 변수로 옮겨 `GLOBAL01` 허용 목록에서 지웠습니다(전역 8 → 5개).
- **보안**: 단일·전체 노선도와 위성 팝업·하단 링크가 여행 자료의 국가·도시·장소·제목·커버 이모지를 escape 없이 HTML로 넣었습니다. 공유 사본의 태그가 모달 안에서 그대로 요소가 됐습니다(v2.1.6에서 단일 메트로·전체 위성 DOM 생성 재현). 옮긴 화면의 모든 값을 `escapeHtml` 또는 `textContent`로 넣습니다.
- 노선도의 `'일정보기'` 버튼(`jumpToTripDay`)이 일정표의 예전 DOM ID(`day-header-*`·`day-content-*`)를 찾아 해당 일차 아코디언을 열지 못했습니다(v2.1.6에서 Day 2 아코디언 미열림 재현). 실제 일정표 ID(`day-body-*`·`PlanTimeline.toggleDay`)로 펼쳐 이동합니다.
- 통계에서 국가를 골라 전체 노선도를 열었을 때 두 가지 어긋남을 고쳤습니다(모두 v2.1.6에서 재현): ① 정렬된 `displayTrips` 대신 원본 `allTrips[tIdx + 1]`을 읽어 `[스페인] ➔ [스페인]`처럼 자기 자신을 다음 여행으로 연결하던 문제 → `displayTrips[tIdx + 1]`을 읽습니다. ② 하이라이트 배너의 `'전체 보기'`를 눌러도 `focusCountry`가 비워지지 않아 위성 탭을 다녀오면 하이라이트가 되살아나던 문제 → `resetFocusCountry`가 상태를 비웁니다.
- 노선도 모달·설정·통계 진입 버튼과 내부 동적 버튼의 인라인 처리기 17곳을 `routeMap.*`·`shell.closeModal` 동작으로 바꿨습니다(UI01 506 → 489곳). `index.html`의 escape 없는 삽입은 233 → 188곳, 새 파일은 0곳입니다.
- 회귀 검사: `tests/route-map.browser.cjs`(단일 노선도·탭 전환·'일정보기' 아코디언 열림, 통계 국가 포커스·커넥터 순서·'전체 보기' 초기화·위성 줌·여정 열기·통계 복귀, 공유 사본 HTML, 등록된 동작 이름, 320px). 위 결함 네 가지는 v2.1.6 코드에서 같은 조작으로 재현했습니다.
- 알려진 한계: 계획 탭의 큰 계획 카드·계획 블록 상세·하위 탭 전환은 다음 릴리스에서 옮깁니다. 실제 휴대폰에서 확인하지 않았습니다.

## [v2.1.6] - 2026-11-24

- 화면 분리(4단계) 네 번째 화면인 계획 탭의 3차입니다. `index.html`의 [2] Leaflet 인터랙티브 지도 엔진과 워크스페이스 전체 여행 궤적 보기(약 360줄)를 `js/presentation/plan-map.js`(`SulsulTravel.PlanMap`)로 옮겼습니다.
- **보안**: 지도 상단 거점 칩·하단 핵심 스팟 목록·Leaflet 마커 팝업(단일 여행과 전체 여행 궤적 모두)이 여행 자료의 도시명·커버 이모지·하이라이트를 escape 없이 HTML로 넣었습니다. 공유 사본의 도시명이나 커버 이모지에 태그가 있으면 그대로 요소가 되었고, 따옴표가 든 도시명(`O'City`)은 `onclick` 문자열을 깨뜨렸습니다(v2.1.5에서 재현). 옮긴 화면의 모든 값을 `escapeHtml` 또는 `textContent`로 넣고, 도시 선택은 `data-on-click="planMap.focusCity"`와 `data-city`·`data-trip` 속성으로 받습니다.
- 전체 여행 궤적 보기를 껐을 때 `initOrUpdateLeafletMap`이 `State.extraPolylines`를 지우지 않아 다른 여행들의 궤적 선이 지도에 그대로 남았습니다. 또 전체 여행 궤적을 켠 채 다른 여행으로 전환하면 단일 여행 지도가 그려지는데도 버튼 표시가 `'🎯 현재 여정만 보기'`로 어긋나고 이전 궤적 선이 남았습니다(v2.1.5에서 재현). 공통 레이어 정리에서 `extraPolylines`까지 함께 비우고, 일반 지도 갱신 때 토글 상태와 버튼 표시(`aria-pressed` 포함)를 맞춥니다.
- 전체 여행 궤적 모드에서 다른 여행의 거점 칩을 눌러도 `focusCityOnMap`이 현재 활성 여행의 팩만 찾아 아무 일도 일어나지 않았습니다(v2.1.5에서 일본 여행 중 스페인 `'마드리드'` 칩 클릭 재현). 칩과 마커가 소속 여행 ID를 함께 넘겨 해당 여행의 팩에서 도시를 찾아 이동하고 하단 카드를 갱신합니다.
- 정적 HTML에 남아 있던 남미 고정 칩 8개와 지도 버튼 인라인 처리기 등 총 12곳을 `planMap.*` 동작 3개(`resetView`·`toggleAllTrips`·`focusCity`)로 바꿨습니다(UI01 518 → 506곳). `index.html`의 escape 없는 삽입은 253 → 233곳, 새 파일은 0곳입니다.
- 회귀 검사: `tests/plan-map.browser.cjs`(거점 칩·도시 카드·구글 지도 쿼리·전체 보기·`navigateToInteractiveMap` 포커스, 공유 사본 HTML과 따옴표 도시명 클릭, 전체 여행 궤적 다른 여행 칩 클릭·토글 해제·여행 전환 시 레이어와 버튼 동기화, 등록된 동작 이름, 320px). 위 결함 세 가지는 v2.1.5 코드에서 같은 조작으로 재현했습니다.
- 알려진 한계: 계획 탭의 노선도([4.5])와 큰 계획 카드·하위 탭 전환은 다음 릴리스에서 옮깁니다. 실제 휴대폰에서 확인하지 않았습니다.

## [v2.1.5] - 2026-11-24

- 화면 분리(4단계) 네 번째 화면인 계획 탭의 2차입니다. [1.1] 일차별 고도·날씨·복장 안내와 [1] 일정표(일자 아코디언, 장소·이동 카드)를 `js/presentation/plan-timeline.js`(`SulsulTravel.PlanTimeline`)로 옮겼습니다(약 400줄). 고도·날씨 판정은 `SulsulTravel.PlanTimeline.dayConditions` 하나이고 오늘 화면도 이것을 씁니다.
- 고도·날씨·복장 안내가 아는 장소(남미 팩의 고산·파타고니아 등)가 아니어도 '해발 0~50m (평지)'·'🌤️ 쾌청 18~24°C'·'👕 어반 캐주얼' 같은 기본값을 모든 여행의 모든 날에 보여 줬습니다. 오늘 화면의 날씨 칩도 같은 값을 보여 줬습니다. 실제 날씨·고도처럼 보이는 지어낸 정보이므로, 모르는 장소에는 배지·복장 막대·날씨 칩을 그리지 않습니다. 오늘 화면은 이 함수를 `typeof`로 감싸 부르던 것을 직접 부릅니다(실록 118호).
- 일차의 경로 칸을 escape 없이 HTML로 넣었습니다. 공유 사본의 경로에 태그가 있으면 요소가 됐습니다(v2.1.4에서 재현). 옮긴 화면의 모든 값을 escape합니다.
- 이동 구간 수단 판정이 'ac'라는 글자만 있어도 항공으로 봐서 '호텔 ➔ Beach 이동'이 '✈️ 항공 이동'이 됐습니다. 항공은 항공·비행·flight·편명이 있을 때만 고릅니다. 남미 특정 상품 이름이던 '파노라마 열차'는 '열차 이동'으로 바꿨습니다.
- 일자 머리는 마우스·터치로 누를 수 있었지만 키보드로는 열 수 없었습니다. 펼침 표시를 버튼(`aria-expanded`)으로 바꿨고, 장소의 완료·고정 버튼에 `aria-pressed`와 장소 이름이 든 이름표를 붙였습니다.
- 일정표의 인라인 처리기 16곳을 `timeline.*` 동작으로 바꿨습니다(UI01 534 → 518곳). `index.html`의 escape 없는 삽입은 284 → 253곳, 새 파일은 0곳입니다.
- 회귀 검사: `tests/plan-timeline.browser.cjs`(모르는 장소의 지어낸 안내 없음·고산 일차의 배지와 관리 카드·오늘 화면 칩, 경로 HTML, 이동 수단, 아코디언·전체 펼치기·완료·고정 저장·편집·삭제·튜닝·스팟 추가·AI 일정 창, 등록된 동작 이름, 320px). 위 결함 세 가지는 v2.1.4 코드에서 같은 조작으로 재현했습니다.
- 알려진 한계: 계획 탭의 지도·노선도와 큰 계획 카드는 다음 릴리스에서 옮깁니다. 실제 휴대폰에서 확인하지 않았습니다.

## [v2.1.4] - 2026-11-24

- 화면 분리(4단계) 네 번째 화면인 계획 탭의 1차입니다. [3] 예약 가이드(남미 팩 예약 체크리스트·여행 준비물 점검)와 [4] 도시 가이드(남미·운남 거점 도시·여행지 스팟 모아보기)를 `js/presentation/plan-guides.js`(`SulsulTravel.PlanGuides`)로 옮겼습니다(약 450줄).
- **보안**: 일반 여행의 '스팟 모아보기'가 장소의 시간·비용을 escape 없이 HTML로 넣었습니다. 공유 사본 파일·링크의 장소 시간 칸에 태그가 있으면 그대로 요소가 되어, 이 앱 주소에서 스크립트가 실행될 수 있었습니다(v2.1.3에서 `<img>`·`<b>` 요소 생성을 재현). 옮긴 화면의 모든 값을 escape합니다.
- 남미 팩의 예약 체크리스트가 v1.9.0부터 0개였습니다. 개인 자료를 분리하며 항목이 팩(`bookings.items`, 14개)으로 옮겨졌는데 화면은 비워진 `KB_TRAVEL.bookingGuides`를 읽었습니다. 팩의 항목과 제목을 읽습니다. 기한이 없는 항목("예약 전 확인")에 'D-30 오픈 예정' 같은 기한을 지어내지 않고, 자리표시자 주소(`#`)는 링크하지 않습니다.
- 남미 팩 도시 가이드에 v1.9.0 공개 경계 정리에서 빠진 개인 일정 날짜(10/13~10/24 등)가 박힌 배너가 남아 있었습니다. 배너를 빼고 팩의 일반 제목을 씁니다. 정적 검사가 이 날짜들이 화면 코드에 다시 들어오지 않는지 봅니다.
- 예약 가이드에서 준비물을 체크하면 저장은 되지만 완료 수·줄긋기가 그대로였습니다(준비물 화면이 없는 id `booking-guides-container`를 확인해 예약 가이드를 다시 그리지 않았다). 열려 있으면 다시 그립니다.
- 남미 팩 예약 화면이 그리는 동안 여행에 빈 예약 상태 객체를 만들어 넣던 것을 없앴습니다. 예약 완료 저장에 실패하면 체크 표시가 저장된 상태로 되돌아갑니다.
- 필터 버튼과 남미 팩 완료 체크의 인라인 처리기 5곳을 `guides.*` 동작으로 바꿨습니다(UI01 539 → 534곳). 필터 이름은 '마감 임박'·'예약 전'으로 바꿨습니다. `index.html`의 escape 없는 삽입은 316 → 284곳, 새 파일은 0곳입니다.
- 회귀 검사: `tests/plan-guides.browser.cjs`(일반 여행 예약 가이드의 체크·완료 수, 남미 팩 14개·기한 없는 항목·필터·완료 저장·저장 실패 되돌림, 남미·운남·스팟 모아보기와 HTML 표시, 등록된 동작 이름, 320px). 위 결함 다섯 가지는 v2.1.3 코드에서 같은 조작으로 재현했습니다.
- 알려진 한계: 계획 탭의 일정표·지도·큰 계획 카드는 다음 릴리스에서 옮깁니다. 실제 휴대폰에서 확인하지 않았습니다.

## [v2.1.3] - 2026-11-24

- 화면 분리(4단계) 세 번째 화면인 가계부의 3차(마지막)입니다. `index.html`의 [11] 지출 입력 폼(간편·상세, 카드·현금, 지출·수입, 카테고리, 통화 칩, 출금 지갑 카드, 약 550줄)을 기존 `js/presentation/expense-editor.js`와 합쳐 `SulsulTravel.ExpenseEditor` 하나로 묶었습니다. 폼 상태는 `SulsulTravel.ExpenseEditor.state`입니다(전역 `ExpenseFormState`와 지출 입력 전역 함수 36개를 없앴습니다). 셸의 창 닫기 확인·영수증 사진·AI 영수증 반영·Esc 키와 다른 화면 파일은 새 이름으로 부릅니다.
- AI 영수증 자동 입력이 있지도 않은 함수(`setExpenseCurrency`)를 확인한 뒤 숨은 통화 select의 값만 바꿨습니다. 영수증 통화가 이 여행의 통화 목록에 없으면 값이 비어 THB 350이 원화 350원으로 저장됐습니다. 이제 입력창의 통화 고르기로 칩·숨은 select에 더해 고르고 그 환율로 저장합니다.
- 카드·현금을 바꾸면 숨은 select만 바뀌고 지갑 카드의 선택 표시는 그대로여서, 화면에는 원화 카드가 골라진 채 USD 지갑으로 저장됐습니다. 지갑 카드를 함께 다시 그립니다.
- 결제수단이 없는 예전 원화 내역을 고치면 결제수단이 빈 값으로 저장됐습니다. 지갑 계산과 같은 규칙으로 읽어(원화 내역은 원화 지갑) 그대로 둡니다. 지금 목록에 없는 결제수단은 빈 값 대신 카드·현금에 맞는 기본 지갑을 고르고 안내합니다(예전에는 "잔액 부족 (0.00 < 5.00)" 같은 엉뚱한 안내가 떴습니다).
- 지출 입력창의 인라인 처리기 25곳을 `expense.*`·`shell.*`·`expenses.receiptFile` 동작으로 바꿨습니다(UI01 564 → 539곳). 지갑 카드는 버튼이 되어 키보드로도 고를 수 있고, 탭·토글·칩·카테고리에 `aria-pressed`를 둡니다. 결제수단·통화 값은 모두 escape합니다. `index.html`의 escape 없는 삽입은 348 → 316곳, `expense-editor.js`는 1 → 0곳입니다.
- 회귀 검사: `tests/expense-form.browser.cjs`(새 내역의 모든 토글·칩·지갑 카드와 저장, 사진 고르기·대표·확대·제외, 예전 결제수단 편집, AI 영수증 THB, 등록된 동작 이름, 320px). 기존 지출 편집기·사진 용량·뒤로가기 검사는 새 이름으로 부르고, 늦게 끝나는 사진 준비는 `SulsulTravel.ExpenseEditor.compressPhoto`를 바꿔 끼워 재현합니다. 위 결함 네 가지는 v2.1.2 코드에서 같은 조작으로 재현했습니다.
- 알려진 한계: 지출 삭제(`requestDeleteExpense`)와 영수증 사진·AI 처리([16])는 셸에 남습니다. 실제 휴대폰에서 확인하지 않았습니다.

## [v2.1.2] - 2026-11-24

- 화면 분리(4단계) 세 번째 화면인 가계부의 2차입니다. 초기 자산·예산 창([11.2])과 전세계 통화 선택 창([11.3])을 `js/presentation/budget-ui.js`(`SulsulTravel.BudgetUI`)로, 사용내역 통계([11-B], 도넛 차트 포함)를 `js/presentation/expense-analytics.js`(`SulsulTravel.ExpenseAnalytics`)로 옮겼습니다. 지출 카테고리 목록은 통계 파일에 하나만 두고 지출 입력창이 같이 씁니다.
- 초기 자산 창은 이제 저장하기 전까지 여행 자료를 바꾸지 않습니다. 예전에는 창에서 통화를 지우면 그 순간 화면의 여행 자료(초기 자산)가 바뀌었고, 기준 통화를 바꾼 뒤였다면 다른 통화 칸에 원화 예산 숫자가 들어간 채 남았습니다. 입력과 통화 목록은 창의 초안에만 두고, 저장을 누를 때 한 번에 씁니다.
- 초기 자산 창에서 기준 통화를 바꾸거나, 통화를 빼거나, 통화 선택 창에서 새 통화를 더해도 이미 입력한 금액이 남습니다. 예전에는 기준 통화를 바꾸면 입력한 금액이 저장된 값으로 되돌아갔습니다.
- 사용내역 통계의 카테고리 막대에 style 속성이 두 번 붙어 너비가 무시되고 모든 막대가 가득 찼습니다. 한 속성으로 합쳐 실제 비율대로 그립니다. 공유 사본에서 금액이 글자로 들어와도 숫자로 더합니다(예전에는 합계가 숫자를 이어 붙인 값으로 나왔습니다). 모르는 카테고리는 '기타'로 묶습니다.
- 두 창과 통계 창의 인라인 처리기 30곳을 `budget.*`·`analytics.*`·`shell.*` 동작으로 바꿨습니다(UI01 594 → 564곳). 통화 목록의 칸은 버튼이 되어 키보드로도 고를 수 있습니다. 쓰이지 않던 별칭 함수(`openAdjustInitialBalanceModal`·두 번째 `openEditBudgetPrompt`·`openAddCurrencyPrompt`·`openDeleteCurrencySelector`)를 지웠습니다.
- `index.html`의 escape 없는 삽입은 387 → 348곳, 새 파일 두 개는 0곳입니다.
- 회귀 검사: `tests/budget-analytics.browser.cjs`(초기 자산 입력·기준 통화 변경·직접 예산·저장, 저장 전 자료 불변, 통화 안전 삭제, 통화 검색·지역 필터·추가와 열린 창 갱신, 지출 입력창의 '다른 통화', 통계 세 보기와 막대 너비·글자 금액, 등록된 동작 이름, 320px). 같은 조작을 v2.1.1 코드에 해서 위 결함 네 가지가 실제로 재현되는 것을 확인했습니다.
- 알려진 한계: 지출 입력창은 다음 릴리스(v2.1.3)에서 `expense-editor.js`로 합칩니다. 실제 휴대폰에서 확인하지 않았습니다.

## [v2.1.1] - 2026-11-24

- 화면 분리(4단계) 세 번째 화면인 가계부의 1차입니다. 가계부 탭 본문(지갑 보드, 빠른 환율 계산기, 지출·환전 목록과 보기 전환, 환전 기록 삭제)을 `js/presentation/expenses-tab.js`(`SulsulTravel.ExpensesTab`)로, 환전 창과 환율 관리(실시간 갱신, 맞춤 환율, 아르헨티나 MEP 스위치)를 `js/presentation/exchange-ui.js`(`SulsulTravel.ExchangeUI`)로 옮겼습니다. 공용 환율 계산(`CURRENCY_INFO`·`getCurrencyRate`·`calculateTripWallets`)은 오늘 화면·지출 편집기도 쓰므로 셸에 남습니다.
- 여러 화면이 함께 쓰는 창 닫기를 `js/presentation/shell-actions.js`(`shell.closeModal`)로 등록했습니다. 강제로 닫지 않으므로 작성 중 확인과 연타 방지 규칙은 그대로입니다.
- 가계부 탭·환전 창·환율 관리 창과 그 목록의 인라인 처리기 49곳을 `expenses.*`·`exchange.*`·`shell.*` 동작으로 바꿨습니다(UI01 643 → 594곳).
- 목록에 그리던 여행 자료 값 일부(환전 날짜·통화 코드·지갑 이름 등)가 escape 없이 HTML로 들어가고 있었습니다. 공유 사본으로 들어온 자료도 이 목록에 그려지므로 옮기면서 모두 escape합니다. `index.html`의 escape 없는 삽입은 444 → 387곳, 새 파일 세 개는 0곳입니다.
- 지출 편집기 검사의 '저장 뒤 화면 오류' 주입이 실제로 걸렸는지(그때만 나오는 안내 문구) 확인합니다.
- 회귀 검사: `tests/expenses-tab.browser.cjs`(지갑·보기 전환과 escape, 빠른 계산기, 환전 계산·같은 통화 보정·저장·안전 삭제, 맞춤 환율·초기화·실시간 갱신(가짜 응답)·실패 안내·MEP 저장, 가계부의 다른 창과 지출 편집·삭제 버튼, 등록된 동작 이름, 320px).
- 알려진 한계: 초기 자산·통화 선택 창, 지출 입력창, 사용 통계는 다음 릴리스(가계부 2차)에서 옮깁니다. 실제 휴대폰에서 확인하지 않았습니다.

## [v2.1.0] - 2026-11-24

- 화면 분리(4단계)의 두 번째 화면입니다. 기록 탭(날짜 고르기, 하루 회고 글·사진, 사진 크게 보기·안전 삭제, 저장 대기 사진 재시도, 글·사진 초안 파일 보관)을 `index.html` 인라인 스크립트에서 `js/presentation/journal-tab.js`(`SulsulTravel.JournalTab`)로 옮겼습니다. 사용 방법과 저장 동작은 그대로입니다.
- 기록 탭의 버튼·입력·파일 선택 15곳을 `data-on-click`·`data-on-change`·`data-on-input`(`journal.*` 14개 동작)으로 바꿨습니다. 인라인 처리기 기준값 658 → 643곳.
- 셸의 다른 길(키보드 ←/→ 날짜 이동, 큰 계획 카드의 기록 열기, 오늘 화면의 '하루 회고 작성', AI 윤문 전 원문 저장)과 일정·순간 기록 화면의 다시 그리기는 `SulsulTravel.JournalTab`을 부릅니다.
- `SulsulTravel.JournalTab`은 얼리지 않습니다. 검사가 `render`를 바꿔 '저장 뒤 화면 오류'를 재현하기 때문입니다. `record-persistence` 검사는 이제 그 고장 주입이 실제로 몇 번 걸렸는지도 확인합니다(빗나가면 실패).
- 회귀 검사: `tests/journal-tab.browser.cjs`(날짜 버튼과 날짜별 작성 중 글, 일기 저장, 사진 추가·크게 보기·닫기·안전 삭제, AI 다듬기 전 원문 저장과 검토 창, 매거진·가계부·PDF 버튼, 키보드와 오늘 화면의 날짜 선택, 등록된 동작 이름, 320px 넘침). 기록 함수를 직접 부르던 브라우저 검사 9개를 새 이름으로 바꿨습니다.
- 알려진 한계: 실제 휴대폰에서 확인하지 않았습니다. 순간 기록 목록(`moment-journal.js`)과 오늘 화면(`companion-ui.js`)의 인라인 처리기는 다음 단계에서 옮깁니다.

## [v2.0.9] - 2026-11-24

- 화면 분리(4단계)의 첫 단계입니다. 준비물 화면을 `index.html` 인라인 스크립트에서 `js/presentation/checklist-tab.js`(`SulsulTravel.ChecklistTab`)로 옮겼습니다. `schedule-change-ui.js`에 있던 준비물 줄 그리기와 상세 보기도 함께 옮겼습니다.
- 화면 동작 위임 모듈 `js/presentation/ui-actions.js`(`SulsulTravel.UiActions`)를 더했습니다. 버튼은 인라인 `onclick` 문자열 대신 `data-on-click`·`data-on-change`·`data-on-input`에 동작 이름을 적고, 화면 파일이 `UiActions.define`으로 등록합니다. 등록되지 않은 이름은 오류로 드러납니다. 오늘 화면의 `data-action` 표식(CSS 순서용)과 섞이지 않도록 이름을 나눴습니다.
- 먹통이던 버튼을 고쳤습니다: 준비물 화면의 '카테고리별·D-Day 시점별' 보기 전환(v1.8.4부터 없는 함수 `setChecklistViewMode` 호출), 계획 → 예약 가이드의 준비물 체크(v1.1.7부터 없는 함수 `toggleTripChecklistItem` 호출, 체크해도 저장되지 않음), 예약 가이드의 '준비물 추가'(v1.1.7부터 없는 창 `modal-checklist-add`).
- '준비물 추가' 창(이름·분류·필수)을 만들고 준비물 화면에도 추가 버튼을 두었습니다. 준비물 상세 창에서 안전 삭제 확인을 거쳐 지울 수 있습니다. 보기 전용 공동 계획에서는 추가·체크·전체 완료·삭제가 저장되지 않고 화면도 저장된 상태로 돌아갑니다('전체 완료'는 이전에 권한 확인 없이 저장을 시도했습니다).
- 경계 검사에 UI01(인라인 이벤트 처리기 수 기준값, 늘리지 않는다. 현재 658곳)과 UI02(없는 함수를 부르는 인라인 처리기, 등록되지 않은 `data-on-*` 이름, 없는 창을 여는 `openModal`)를 더했습니다. UI02를 v2.0.8 코드에 돌리면 위 먹통 버튼 세 곳(4군데)을 찾습니다. 등록 목록은 정규식이 아니라 화면 파일을 Node `vm`에서 실제로 불러 읽습니다.
- 셸의 호환 검사(`SulsulShell.compatible`)가 새 모듈 두 개도 확인합니다. 구 워커가 섞인 배포본을 주면 복구 화면으로 막습니다.
- 설정 → 데이터 → 저장 공간의 '사진 보관소(브라우저)' 줄은 실제로는 앱 전체 브라우저 저장 공간(`navigator.storage.estimate()`)이었습니다. '브라우저 저장 공간(앱 전체)'로 바르게 표시합니다.
- 회귀 검사: `tests/checklist-tab.browser.cjs`(보기 전환, 분류·미완료·체크·전체 완료 저장, 예약 가이드 체크·추가, 추가·안전 삭제, 보기 전용 공동 계획, 화면의 모든 동작 이름 등록, 등록되지 않은 이름 오류, 320px 넘침·터치 영역·입력 글자 크기). `tests/boundary-lint.test.mjs`에 UI01·UI02 5건.
- 알려진 한계: 인라인 처리기는 아직 658곳 남아 있습니다(다음 화면부터 차례로 옮깁니다). 실제 휴대폰에서 확인하지 않았습니다.

## [v2.0.8] - 2026-11-23

- 여행 자료를 기기 문서(localStorage `st_trips_v2`) 대신 브라우저 저장소(IndexedDB `sulsul-travel-trips-v1`)에 둡니다(3단계 3b 마무리). 여행 하나가 레코드 하나이고, 저장할 때는 바뀐 여행만 씁니다. 기기 문서 한도(약 524만 자) 대신 브라우저 저장 공간을 쓰므로, 글이 많은 여행 30개(약 720만자)도 저장·재로드됩니다.
- 처음 열 때 한 번 옮깁니다. 원래 문서를 `sulsul-travel-migration-v1`에 보관한 뒤 한 거래로 복사하고, 다시 읽어 원문과 같은지 확인한 다음에만 새 저장소를 씁니다. 다르거나 보관에 실패하면 옮기지 않고 기기 문서로 계속 씁니다. 같은 ID의 여행이 두 개인 옛 자료도 잃지 않습니다.
- 옛 문서는 지우지 않고 끝에 줄바꿈 하나를 붙여 둡니다. 업데이트하는 동안 열려 있던 이전 버전 창은 저장을 거절당해 새 자료를 덮지 못합니다. 이전 버전 앱이 다시 열려 옛 문서를 바꾸면, 새 버전은 그 내용을 따로 보관하고 알립니다. 설정 → 데이터 → 저장 공간에서 전체 백업 형식으로 내려받을 수 있습니다. 옮긴 뒤 30일이 지나면 옛 문서를 지웁니다.
- 다른 창 충돌은 저장소의 버전 번호로 가릅니다. 바뀐 것이 없는 저장(부팅 정규화)은 쓰지 않아서, 두 번째 창을 열어도 첫 창의 다음 저장이 막히지 않습니다.
- IndexedDB를 열 수 없으면, 아직 옮긴 적이 없을 때만 기기 문서로 계속 씁니다. 옮긴 뒤에는 옛 문서로 돌아가지 않고 저장을 거절하며 알립니다.
- 저장 공간 화면은 여행 자료가 어느 저장소에 있는지와 크기를 보여 줍니다. 문서 한도 경고는 기기 문서를 쓸 때만 하고, IndexedDB를 쓸 때는 브라우저 저장 공간 사용률로 경고합니다.
- 백업 복원·Gist 복원·사진 최적화의 '그 사이 바뀌었는지' 확인을 문서 원문 비교에서 저장소 식별값(`TripRepository.token()`)으로 바꿨습니다. 사진 정리는 저장된 원문(`readRaw()`)을 기준으로 합니다. 셸·화면 파일에서 `st_trips_v2`를 직접 읽는 곳이 9곳 줄었습니다(경계 검사 허용 목록 22건 → 13건).
- 회귀 검사: `tests/trip-store-idb.browser.cjs`(이전·대조·표시, 구버전 창 거절, 두 창 충돌, 바뀐 여행만 쓰기, 한도 초과 자료, 구버전이 바꾼 옛 문서 보관, 30일 정리, IndexedDB 불가 시 대체·거절, 손상 문서, 대조 실패 취소, 앱 이전과 두 번째 창, 실제 v2.0.7 앱 재접속 — 8개 검사). 기존 브라우저 검사는 저장 결과를 `readRaw()`로 확인하고, 저장 실패 주입은 `tests/helpers/playwright.cjs`의 검사용 다리가 IndexedDB 저장에도 적용합니다.
- 알려진 한계: 실제 휴대폰(특히 iOS Safari)에서 확인하지 않았습니다. 30일 안에는 옛 문서 사본이 기기에 남습니다(삭제한 여행 포함). 사진 많은 공유 사본 파일 가져오기는 아직 사진 보관소를 거치지 않습니다.

## [v2.0.7] - 2026-11-23

- 여행 저장을 비동기 명령으로 바꿨습니다(3단계 중 3b의 첫 부분). 모든 저장은 `TripStore`(`js/infrastructure/storage/trip-store.js`)의 한 줄에서 차례대로 실행되고, 저장에 성공한 그 작업 안에서만 화면의 여행 목록(`State.trips`)이 바뀝니다. 저장 백엔드는 지금처럼 기기 문서(localStorage)입니다. 다음 단계에서 IndexedDB로 옮겨도 부르는 쪽 코드는 그대로입니다.
- 셸과 화면 파일의 저장 지점 약 60곳을 `await`로 바꿨습니다. 저장이 끝나기 전에 화면을 다시 그리거나 성공 안내를 띄우지 않습니다. 삭제 확인 창은 저장이 끝날 때까지 기다리고 그동안 다시 눌리지 않습니다. 가상 예제 추가를 연달아 눌러도 예제는 하나만 생깁니다.
- 여행을 더하거나 빼는 저장(추가·복제·삭제·공유 사본 가져오기)은 저장 직전 목록을 받아 새 목록을 만듭니다. 호출할 때 만든 목록을 넘기는 저장(지출·사진 최적화·백업 복원·공동 계획)은, 그 사이 다른 저장이 여행을 바꿨으면 거절해 앞 저장을 덮지 않습니다. 판단 기준은 여행 ID·revision 지문이므로 화면 구조 보정처럼 revision을 올리지 않는 저장은 막지 않습니다.
- 경계 검사에 ASYNC01을 더했습니다. 저장 명령과 그것을 부르는 함수를 기다리지 않거나, 비동기 함수의 결과(Promise)를 조건·대입에 쓰면 실패합니다. 전환 중 빠뜨린 두 곳(오늘 화면의 완료 처리 뒤 바로 다시 그리기, 부팅 때 공유 링크 가져오기를 기다리지 않음)을 이 규칙이 찾았습니다. 기다리지 않는 예외는 렌더 중 구조 보정 저장 한 곳뿐이고 허용 목록에 사유를 적었습니다.
- 회귀 검사: `tests/trip-store.test.mjs`(차례 실행, 느린 백엔드에서 연달아 맡긴 저장, 오래된 목록 거절과 보정 저장 허용, 실패 격리, AI 초안 중복 적용, 다른 창 충돌 8개)와 ASYNC01 fixture 검사를 추가했습니다. 저장 실패를 일부러 만드는 브라우저 검사 세 곳(일기 사진 삭제·여행 삭제·순간 기록 삭제)이 저장이 끝나기 전에 결과를 확인해, 실패 경로를 실제로 검사하지 못하던 것을 저장을 기다리도록 고쳤습니다.
- 바로잡음: `DEVELOPMENT.md`의 검사 명령 두 줄(`tools\lint-boundaries.cjs`·`tools\check-release.cjs`)이 v2.0.4에서 `\t`가 탭 문자로 바뀌어 그대로는 실행되지 않던 것을 고쳤습니다.

## [v2.0.6] - 2026-11-23

- 하루 회고·일정 기록·순간 기록 사진을 기기 문서(localStorage) 대신 브라우저의 사진 보관소(IndexedDB)에 둡니다. 이 브라우저의 문서 한도는 약 524만 자인데 압축한 사진 한 장이 원본·썸네일 합쳐 수십만 자를 차지해, 사진 15~25장이면 저장 공간이 가득 찼습니다. 합성 장기 여행(사진 22장, 1,374만 자)의 문서는 7,101자로 줄었습니다.
- 지출 사진과 같은 원칙입니다. 보관소의 사진을 되살렸을 때 문서의 사진과 글자 단위로 같은 사진만 문서에서 빼고, 그 자리에는 보관본 ID만 남깁니다. 앱을 열 때 보관본으로 다시 채우므로 화면·이야기·백업은 그대로입니다. 새 사진은 보관이 끝나는 순간부터, 이전 사진은 앱을 열 때 한 번 옮깁니다.
- 처음 옮기기 전에 원래 자료 전체를 별도 보관소에 한 번 저장합니다. 그 저장이 실패하면 아무 사진도 옮기지 않습니다. 보관본을 찾지 못한 사진은 자리와 ID를 그대로 두고 알리며, 그 상태로는 불완전한 백업 파일을 만들지 않습니다.
- 사진이 많은 백업을 새 기기에 복원할 때도 사진을 먼저 보관소에 옮긴 뒤 저장합니다.
- 설정 → 데이터에 **저장 공간과 백업**을 추가했습니다. 여행 문서 사용량, 기록 사진의 보관 상태, 사진 보관소 사용량, 영구 보관 여부와 요청 버튼, 마지막 백업 시각을 보여 줍니다. 백업한 지 14일이 지났거나 문서 저장 공간의 80%를 넘으면 하루 한 번 알립니다.
- 알려진 한계: 이전된 기기에서 구버전(v2.0.5 이하) 앱이 잠시 열리면 기록 사진이 빈칸으로 보입니다(참조는 지우지 않으며 새 버전에서 다시 보입니다). 사진이 많은 공유 사본 파일 가져오기는 아직 보관소를 거치지 않아 저장 공간 초과로 실패할 수 있습니다(기존 여행은 그대로). 앱을 열 때 모든 기록 사진을 메모리에 읽으므로 사진이 아주 많으면 시작이 느려질 수 있습니다(합성 22장 약 0.9초).
- 회귀 검사: `tests/record-media-store.test.mjs`(대조·원문 보관·보관본 없음)와 `tests/record-media.browser.cjs`(장기 여행·보관본 손실·빈 기기 복원·옛 문서 이전·실제 v2.0.5 앱 재접속)를 추가했습니다.

## [v2.0.5] - 2026-11-22

- 하루 회고·일정 기록·순간 기록(퀵 캡슐 포함)을 읽는 공통 기록 모델 `js/domain/travel-records.js`를 만들었습니다. 날짜·연결 일정·원문/승인문 판별을 여행 이야기에서 이 모델로 옮겼고, 이야기 출력은 그대로입니다.
- 화면마다 다르게 세던 기록 수를 맞췄습니다. 허브 누적 통계는 세 종류를 모두 셌지만 상세 목록은 하루 회고만 `Day archive:…` 같은 내부 키로 보였습니다. 공유 사본 가져오기 확인 창은 순간 기록을 빼고 셌고, 작업 화면 통계는 기록을 저장한 뒤 빈 회고까지 다시 셌습니다. 이제 모두 같은 모델로 세고, 상세 목록은 날짜와 종류로 보여 줍니다. 글·사진·기분·날씨가 모두 빈 항목은 기록으로 세지 않고 여행 이야기에도 넣지 않습니다.
- 여행 대표 사진 자동 선택이 하루 회고 사진만 보던 것을 세 종류 기록 중 가장 이른 사진으로 바꿨습니다. 안전한 이미지 주소만 씁니다.
- 시각을 비워 둔 순간 기록(순간 기록 편집기, 다른 날짜의 퀵 캡슐, AI 캡슐 일기)이 하나라도 있으면 기록을 포함한 공유 링크·파일 만들기가 실패하던 문제를 고쳤습니다. 시각은 지어내지 않고 빈 값으로 보냅니다.
- 하루 회고 글·사진, 일정 기록 저장·삭제, 순간 기록 저장·삭제를 공통 기록 명령 `commitTripRecord`로 옮겼습니다. 편집을 시작할 때의 기록과 비교하는 충돌 검사는 그대로이며, 다른 일정 변경은 저장을 막지 않습니다. 경계 검사 허용 목록이 27건에서 21건으로 줄었습니다.
- 회귀 검사: `tests/travel-records.test.mjs`(일정 삽입·이동·삭제·재계획·날짜 변경 뒤 기록의 날짜·원문·사진이 이야기·백업에서 같음)와 `tests/records-consistency.browser.cjs`(허브·상세 목록·작업 화면·공유 확인·기록 저장)를 추가했습니다.

## [v2.0.4] - 2026-11-22

- 셸에서 여행을 그 자리에서 고치고 `saveTrips()`를 부르던 기능 15곳을 공통 저장 경계로 옮겼습니다. 환전 추가·삭제, 통화 추가, 초기 자금·예산, 아르헨티나 MEP 환율, 준비물 전체 체크, 예약 체크, 여행 만들기·복제, 대표 사진 등록·삭제, 큰 계획 편집, 운남 코스 적용, GPS 스팟 추가, 기기 저장 버튼이 대상입니다. 저장에 실패하면 여행·입력·창을 그대로 두고, 이전처럼 성공 안내를 띄우지 않습니다.
- 환전 삭제 확인 창을 연 뒤 다른 화면에서 여행이 바뀌면 삭제를 거절하고 창을 남깁니다. 지울 환전은 위치가 아니라 ID로 찾습니다.
- 부르는 곳이 없던 `executeScheduleTuningLegacy`를 지웠습니다. revision을 두 번 올리던 옛 재배치 경로입니다.
- 개발 검사 추가: `tools/lint-boundaries.cjs`는 셸·presentation 파일의 새 직접 저장(WRITE01), 새 `window.__` 전역 상태(GLOBAL01), escape하지 않은 HTML 삽입의 증가(HTML01)를 막습니다. 현재 허용 목록은 `tools/boundary-allowlist.json`에 사유와 함께 둡니다. `tools/check-release.cjs`는 마지막 릴리스 태그 이후 배포 파일이 바뀌었는데 버전을 올리지 않으면 실패합니다. 두 검사는 `tools-verify.ps1`에서도 실행합니다. 릴리스 태그 `v2.0.2`·`v2.0.3`을 만들었습니다.

## [v2.0.3] - 2026-11-21

- 공유 링크를 거절하고 `현재 기본 앱 보기`를 누르거나 공유 사본을 가져온 뒤에도 주소의 `#share=`가 다시 나타나던 문제를 고쳤습니다. 뒤로가기 가드가 첫 터치나 뒤로가기 때 기본 기록 위에 가드를 다시 쌓으면서, 정리하지 않은 기본 기록의 옛 주소를 되살렸습니다. 이제 앱이 정한 주소를 기억해 두고 기본 기록으로 돌아올 때 먼저 맞춥니다. 공동 계획 초대(`#invite=`)와 룸코드 안내 주소도 같은 경로를 씁니다.
- 두 탭 저장 충돌 검사(`structural-reliability`)가 가끔 실패하던 원인은 저장 방어가 아니라 테스트였습니다. 헤드리스 Chrome에서 화면 밖 버튼을 `tap()`하면 스크롤 직후 터치가 옛 위치로 처리돼 첫 탭의 저장 버튼을 놓쳤습니다. 첫 탭 저장이 기록된 43회 모두 두 번째 탭의 오래된 저장은 거절됐습니다. 테스트는 `click()`으로 누르고 첫 저장이 실제로 기록됐는지 먼저 확인합니다.

## [v2.0.2] - 2026-11-21

- 퀵 캡슐이 오늘이 아니라 항상 여행 첫날에 저장되던 문제를 고쳤습니다. 기본 날짜는 현지 오늘이며 다른 날을 고를 수 있고, 그때는 지금 시각을 기록 시각으로 쓰지 않습니다.
- 퀵 캡슐을 별도 목록 대신 순간 기록으로 저장합니다. 기록 탭·여행 이야기·백업·사진 최적화에 함께 들어갑니다. 기존 캡슐과 자동 저장된 AI 일기는 실제 작성 시각의 날짜로 옮기고, AI 글에는 `AI 작성·검토 전`을 표시합니다.
- 캡슐 사진을 원본 그대로 여행 문서에 넣던 경로를 순간 기록과 같은 압축·IndexedDB 보관으로 바꿨습니다. 실제 검사에서 11.8MB 원본이 1280×960으로 저장되고 문서 증가는 65KB였습니다(수정 전 사진 1장 4.7MB).
- 저장에 실패해도 성공 안내를 띄우고 입력을 지우던 동작을 고쳤습니다. 실패하면 글과 사진을 창에 남기고 다시 시도할 수 있습니다.
- AI 캡슐 일기는 검토·승인한 뒤에만 새 순간 기록으로 저장합니다. 메모에 없는 내용을 지어내지 않도록 요청하고 캡슐 메모를 원문으로 함께 보관합니다.
- SOS 긴급 번호를 출처가 있는 국가별 자료(`js/destinations/emergency-contacts.js`)로 옮겼습니다. 오늘 도시의 국가로 번호를 고르며, 중국 여행에 대만 대표부와 구급 119가 나오던 문제와 남미 여러 나라를 번호 하나로 묶던 문제를 고쳤습니다. 확인하지 못한 국가는 번호를 추정하지 않고 영사콜센터를 안내합니다.
- 작은따옴표가 있는 프랑스어 증상 문구의 복사 버튼이 동작하지 않던 문제를 고쳤습니다.
- 스토리 매거진이 기록 본문을 빈칸으로 보이고 외화 금액을 원화로 합산하던 문제를 고쳤습니다. 매거진은 여행 이야기(PDF)와 같은 공통 모델을 사용합니다.
- 여행 이야기 PDF를 인쇄할 때 닫힌 매거진이 함께 인쇄되던 문제와, 오늘 화면에서 다음 일정의 길찾기 버튼이 첫 화면 아래로 밀리던 배치를 고쳤습니다.
- v2.0.1 이후 버전을 올리지 않고 자산을 바꿔 설치된 기기에 업데이트 복구 화면이 뜨던 상태를 새 버전 캐시로 정리합니다. [검토와 개선 계획](docs/architecture-review-v2.0.1-2026-11-21.md).

## [v2.0.1] - 2026-11-07

- 기존 최신 UX 개선을 현행 릴리스 기록에 반영했습니다. 현장 SOS 정보, 일정 순서 편집, 일정 페이스 안내, 음성 순간 기록, 여행 스토리 화면을 제공합니다.
- 시간 재정렬을 순차 덮어쓰기에서 변경 미리보기 방식으로 바꿨습니다. 완료·고정·기록 연결 일정은 보호하고 입력된 소요시간을 반영합니다. 미입력 일정은 선택한 간격으로 계산합니다.
- 일정 순서 변경과 시간 변경을 `commitTripCommand` 한 경로로 저장해 중복 쓰기를 제거하고, revision 충돌 시 최신 일정을 다시 확인하도록 합니다.
- 이동시간은 별도 일정/소요시간으로 입력된 경우에만 반영합니다.

## [v2.0.0] - 2026-11-03

- 새 사진은 용도별로 압축합니다. 기록·물건 사진은 1280px/약160KB, 썸네일은320px/약40KB를 목표로 하고 JPEG/WebP 중 작은 결과를 사용합니다. 글자·영수증은 글자 폭과 품질 하한을 우선하며 무조건800px로 축소하지 않습니다.
- 설정에 기존 사진의 절감량·기존/압축 후 확대 비교·개별 선택 적용을 추가했습니다. 이미 작거나10%미만 절감인 사진은 재압축하지 않습니다.
- 원문·사진 순서·대표 인덱스·일정 연결을 유지하고 저장 성공 후 이번 교체로 불필요해진 보관본만 정리합니다. 모든 여행과 미저장 초안의 참조를 보호합니다.
- 미리보기와 저장 사이의 문서/메모리/출처 변경을 거절하고 실패 시 원본·미리보기를 유지합니다. [정책·측정·제한](docs/photo-storage-optimization-v2.0.0.md).

## [v1.9.9] - 2026-11-03

- 비동기 지출 사진 복원을 기다리는 정상 초기화를 업데이트 실패로 오인해 복구 화면이 남던 문제를 운영 사이트에서 재현하고 수정했습니다. 초기화 진행·완료·실패 상태를 구분하며 실제 모듈 불일치 검사는 유지합니다.
- 새 페이지의 데이터 복원뿐 아니라 복구 화면 부재·실제 버튼 클릭·오프라인 재진입까지 검사합니다. v1.9.8의 지출 저장·사진 보관·모바일 뒤로가기 개선을 포함합니다.

## [v1.9.8] - 2026-11-03

- 누적 지출 사진이 전체 JSON 저장 한도를 넘는 문제를 실제 재현하고, 완료가 확인된 IndexedDB 사진 보관본만 JSON에서 분리하도록 변경했습니다. 새 페이지에서 사진을 복원하고 전체 백업·금융 포함 사본에는 실제 사진을 넣습니다.
- 사진 준비를 비동기 순차 처리하고 진행률·부분 실패·시간 초과를 안내합니다. 저장 중 표시·중복 실행 방어·여행/입력 변경 검사를 추가하고 실패 시 입력과 사진·초안 파일을 보존합니다.
- 지출 입력은 헤더·본문·저장 영역을 나눠 휴대폰의 긴 화면에서도 저장 버튼과 오류 안내를 유지합니다. 사진은 대표 썸네일로 표시하고 전체는 열어 봅니다.
- 미리보기와 저장의 중복 전체 사진 복사를 줄이고 지출 저장에서 숨은 전체 화면과 평생 통계 재생성을 제거했습니다. 저장 성공과 렌더 실패를 구분합니다.
- 뒤로가기는 사진 확대·열린 편집창·상세·내 여행 목록 순서로 복귀하고 마지막 화면에서 종료를 확인합니다. 직접 창 닫기를 제한하는 브라우저에서는 종료 방법을 안내하고 다음 뒤로가기를 허용합니다. [재현·구현·검증 제한](docs/expense-and-navigation-v1.9.8.md).

## [v1.9.7] - 2026-11-02

- 시간 범위를 시작 시각으로 정확히 읽고 끝의 +1일을 시작에 더하지 않도록 공통 파서로 연결했습니다. 개별 저장에서 모든 날짜를 자동 정렬하던 동작을 제거했습니다.
- 카드 사이/앞/뒤 삽입, 시간 미정 추가, 순서·날짜·위치 이동, 보류·제거·복구와 최근 수동 변경 되돌리기를 구현했습니다. 기본 화면에서는 조작을 접고 순서·위치 편집 모드에서 펼칩니다.
- 안정 ID 명령으로 같은 일정의 글·사진·원문을 보존합니다. 다른 도시 날짜로 옮겨도 원래 장소 도시를 유지합니다. 제거는 보관 상태이며 이후 추가된 기록까지 지우지 않습니다.
- 첫 직접 변경 직전의 현재 계획을 기준안으로 보관하고 최근 30개 변경은 필요한 계획 필드·위치만 이력에 기록합니다. 이미 수정된 자료를 출발 전 원본이라고 표시하지 않습니다.
- 용량 실패·다른 탭/여행 변경·Undo 충돌에서는 원본과 입력을 유지합니다. 숨겨진 전체 시간표 재생성을 줄이고 편집 날짜·스크롤을 보존합니다.
- 위치 입력으로 길어진 모바일 편집 폼의 저장 버튼을 고정 footer로 분리했습니다. [수정 전 재현](docs/live-itinerary-review-2026-11-02.md), [실제 구현과 검증 범위](docs/live-itinerary-v1.9.7.md).

## [v1.9.6] - 2026-11-01

- 일정 카드의 숨은 편집을 직접 버튼으로 노출하고 취소·복구·대체·삭제·지연 검토를 연결했습니다. 고정은 AI 자동 조정 보호이며 사용자의 수동 수정은 가능합니다.
- 취소한 일정은 예정 목록·다음 일정에서 제외하고 접힌 보관 목록에서 복구합니다. 대체는 원본 취소와 새 일정 추가를 함께 저장하여 원래 글·사진·일정 ID를 보존합니다.
- 선택 항목부터 남은 유연한 일정만 지연하며 완료·고정·기록·취소 일정과 다른 날짜를 유지합니다. 시간 범위·자정 이후 표기와 고정 시각을 넘는 경고를 검토 후 적용합니다. 취소·건너뛴 일정은 AI RePlan에서도 보호합니다.
- 헤더는 브랜드 이미지·이름·버전 / 통계·설정·추가 순서로 한 줄 배치합니다. 준비물 제목 터치로 전문을 열고 체크박스는 완료만 변경합니다. 여행 제목 전문 보기와 날짜 줄바꿈, 카드의 긴 제목도 보강했습니다.
- 수동 일정 편집의 시간 범위 손실과 카테고리 누락, 준비물 저장 실패 시 잘못 남던 완료 표시를 수정했습니다. [동작·검증·제한](docs/field-changes-v1.9.6.md).

## [v1.9.5] - 2026-10-12

- 모바일 CSS가 버전 배지를 숨기던 문제를 수정했습니다. 브랜드 아래에 버전과 누적 여행 통계를 배치하고 설정·추가·돌아가기 버튼의 터치 영역을 확보했습니다.
- 320px에서 64px까지 줄던 검색창을 전체 폭으로 분리했습니다. 정렬·필터·초기화·보기 전환은 다음 줄에 두고 국가·도시·컨셉은 접는 상세 필터로 제공합니다. 적용 개수와 해제 칩은 유지됩니다.
- 이전 기본 초안 안내를 접을 수 있도록 줄이고 관리 진입을 유지했습니다. 여행 제목의 키보드 진입, 검색·아이콘 버튼의 접근성 이름, 상태 선택 표시를 보강했습니다.
- 좁은 카드에서 삭제 버튼이 잘리지 않도록 하단을 줄바꿈하고 목록·격자의 버튼 크기를 맞췄습니다. 데스크톱 고정 메뉴는 실제 헤더 높이를 따라 배치됩니다.
- 최초 서비스워커 설치를 새 버전 업데이트로 알리던 안내를 수정했습니다. 실제 워커 교체 시의 작성 중 글 보호는 유지합니다. [원인·검토·검증](docs/mobile-header-v1.9.5.md).

## [v1.9.4] - 2026-10-12

- 실제 v1.9.2 워커의 `ignoreSearch` 캐시와 새 HTML이 섞여 `getJournalEntry`가 사라지는 오류를 재현하고, 로컬 JS/CSS 무결성 검사와 데이터 쓰기 전 업데이트 복구를 적용했습니다.
- 일정·순간 글이 저장됐는데 화면 오류로 실패로 표시하거나 AI 요청을 중단하던 경로를 분리했습니다. 하루·일정·순간 AI 승인 후에도 최초 원문과 사진을 보존합니다.
- 작성 중 워커 교체의 자동 새로고침을 제거하고, 열린 편집창·미저장 회고·사진·AI 검토가 있을 때 업데이트 재시작을 차단합니다.
- 하루 사진 삭제의 여행·날짜·사진 대상과 저장 실패 재시도를 보호하고, 미저장 회고에 AI 제안을 덮어쓰지 않습니다. 여행 기간 축소 시 유효한 일기 날짜를 선택합니다.
- 재계획으로 일정이 이동해도 이미 남긴 기록의 날짜와 문맥을 유지하고 여행기 출력에 반영합니다. [재현·검증·제한](docs/record-recovery-v1.9.4.md).

## [v1.9.3] - 2026-10-11

### 구조와 기록 보호
- AI 검증의 중복 선언을 제거하고 생성·승인에서 같은 계약을 사용합니다. 일수·시간·밀도·RePlan 범위와 완료·고정·기록 연결 일정을 보호합니다.
- 실행/검토 AI 작업의 소유권을 분리합니다. 다른 작업이 실행 또는 검토 중이면 기존 초안을 유지합니다.
- 일정 편집·일정/지출 삭제·초안 설정은 복사본 검증·저장 후 반영합니다. 로컬 생성도 초안 검토 후 승인하며 저장 실패는 입력창에 남깁니다.
- 저장 문서 원문 비교로 오래된 탭의 덮어쓰기를 거절합니다. 환율 설정 손상은 원문을 별도 보관하고 앱 시작을 유지합니다.
- 하루 회고·보조 일기·작성 중인 글/사진을 day ID와 원래 날짜로 연결하여 일정 재배치 후에도 보존합니다.
- 파일/Gist의 전체 백업 수집·파싱·미리보기·복원 경계를 통일합니다. Gist를 읽는 동안 로컬 편집이 발생하면 적용을 중단합니다.
- 기본 계획 공유는 개인 기록·사진·키를 제외한 자료만 검증합니다. 서비스워커는 현재 버전의 명시된 공개 앱 자산만 캐시하고 외부/API/인증 응답은 제외합니다.
- 필수 앱 파일 설치 실패 시 기존 오프라인 버전을 유지하고 배포 사이 코드 혼합을 막습니다. 보조 일기 삭제는 정확한 여행 ID를 비교해 다른 여행을 보호합니다.
- [구조 검토](docs/architecture-review-v1.9.2-2026-10-09.md)와 [구현 범위](docs/architecture-hardening-v1.9.3.md)에 IDB 원본 이전·화면 분리 등 후속 과제를 구분합니다.

## [v1.9.2] - 2026-10-08

- JSON 백업을 긴 data URL 다운로드에서 Blob 파일 준비·저장·명시적 휴대폰 저장/공유로 변경하고 진행·실패 상태를 화면에 표시한다.
- 복원 파일 선택을 명시적 버튼으로 연결하고, 여행·글·사진·지출 미리보기와 확인 후에만 현재 목록을 교체한다. 취소·읽기 실패·저장 공간 부족은 기존 자료를 보존하며 같은 파일 재선택과 재시도를 지원한다.
- 전체 백업 계약을 사본 공유와 분리한다. 구 name/timeline 별칭·BOM·평문 비교와 속성 없는 기본 서식을 지원하며 실행 HTML·잘못된 식별자·사진 주소는 거절한다. 내보내기와 읽기의 공통 크기 한도는 50MB다.
- IndexedDB의 최신 보조 일기와 사진 보관본을 백업에 포함한다. 여러 날짜의 일기가 처리 순서에 따라 누락되지 않도록 합치기 전 버전을 기준으로 검사한다. 복원 뒤 보조 저장소 정리가 실패해도 이전 일기가 되살아나지 않도록 새 로컬 revision을 부여한다.
- 손상된 여행 문서는 원문을 별도 보존한 뒤 정확한 원문 승인에서만 복원한다. 정상 공동 계획의 보기 전용 보호는 유지하며 검토 중 자료가 바뀌면 적용을 중단한다.

## [v1.9.1] - 2026-10-08

- 기존 브라우저에 남은 구 기본 초안을 허브·상세·설정에서 명확히 안내한다. 정확한 구 ID와 표식으로 구분하며 제목이 같은 개인 여행과 사본은 제외한다.
- 설정에서 해당 초안을 확인하고 선택 삭제할 수 있다. 저장 실패는 원본을 보존하며, 마지막 구 초안 삭제 뒤 가상 예제 선택을 다시 제안한다.
- 데이터 포함 공유 주소는 공유 당시의 사본이라는 안내와 기본 앱 이동을 제공한다. 앱 업데이트로 링크 내용이나 개인 여행을 덮어쓰지 않는다.

## [v1.9.0] - 2026-10-08
### Fixed
- 개인 계획을 공용 시드로 넣고 모든 신규 방문에 자동 등록하던 오류를 수정했다. 개인 항공편·날짜·지출·일기와 고정 경로를 앱 배포 자료에서 제거했다.
- 새 가상 타이베이·타이중 5일 예제는 최초 시작의 선택 제안 또는 설정의 추가 버튼에서만 등록된다. 글·금액·날짜·이동 시간은 가상임을 화면과 기록에 표시한다.
- 설정의 예제 초안 삭제는 예제 식별자와 표식을 함께 확인한다. 제목이 같은 개인 여행과 별도 사본은 유지하고, 삭제·거절한 예제는 다시 자동 추가하지 않는다.
- 마지막 여행 삭제 때 시드를 다시 넣는 경로와 빈 저장 문서에서 구버전 여행을 다시 이관하는 경로를 제거했다. 기존 기기의 구 예제는 개인 로컬 계획으로 보존한다.
- 배포는 공개 앱 파일만 생성한 public 디렉터리로 제한한다. 개발 문서·검사·첨부·SQL·개인 계획 참고 이미지가 운영 웹 경로로 제공되지 않도록 분리했다.
### Validation
- 새 온보딩 HTTP 회귀 9개로 선택·삭제·새로고침·개인 여행 보존·저장 실패·공유 링크·구버전 이관과 320~430px 화면을 확인했다. 공개 배포 출력 파일과 캐시 자산 계약을 검사했다.

## [v1.8.9] - 2026-10-07

### 개선
- 모바일 상단 도구를 접고 다음 일정의 길찾기·기록·완료를 통일했다. 날짜 선택을 줄이고 완료 일정은 펼쳐 볼 수 있게 했다. 비·이동 지연·휴식 이유를 선택한 날짜의 AI 일정 조정에 전달한다.
- 같은 날 여러 순간을 글 또는 사진으로 저장하고 일정에 선택 연결한다. 기존 하루 회고와 일정 기록은 보존한다. 순간 글도 AI 검토·원문 보존·승인 저장을 사용한다.
- 사진 보관본은 긴 변 최대 1600px로 비율을 유지하고 별도 448px 썸네일과 IndexedDB Blob을 만든다. JSON 사진 보관본도 유지하여 기존 백업과 공유를 호환한다. 저장 공간 한도는 남으며 실패한 순간 초안은 재시도할 수 있다.
- 시드·구버전·공유·AI 입력을 TripAdapter 계약으로 연결하고 전체 도시명과 안정적인 일정 ID를 보존한다. 허브·작업 화면·오늘·지출의 현지 날짜와 여행 상태 기준을 통일했다.
- 날짜별 일정의 예정/완료/건너뜀, 순간·일정 글·하루 회고를 여행 이야기 모델로 묶는다. PDF 미리보기와 Markdown/텍스트 저장에서 원문/승인문·사진을 선택하고 식비·교통 지출 분류를 통일한다.
- 여행별 탭·날짜·일정 보기·스크롤을 복원하며 모던/다크 보조 글색과 터치 영역을 개선한다.
- 선택형 Supabase 공동여행 연결 구조와 서버 권한·만료/취소 초대·revision 충돌 검토·오프라인 대기를 준비한다. 실제 공동편집에는 사용자의 서버 설정과 SQL 설치가 필요하며 사본 공유와 구분한다.

### 검증 범위
- 독립 단위 검사와 합성 여행·사진·AI 고정 응답을 사용하는 HTTP 브라우저 검사로 저장·복원·승인·출력·모바일 경계를 확인한다. 실제 휴대폰 카메라/키보드와 실제 협업 서버는 별도 확인 대상이다.

## [v1.8.8] - 2026-10-06

### Added
- **최신 여행 일정 최상단 자동 배치 및 정렬 엔진 고도화**:
  - **허브(Hub) 및 전역 일정 '최신순' 정렬 구현 (`compareTripsLatestFirst`)**:
    * 1순위: 여행 출발일(`startDate`) 기준 내림차순(DESC) 정렬로 최신 여행 일정이 언제나 최상단에 배치되도록 보장 (예: 2026-10-11 남미 마스터플랜 우선 배치).
    * 2순위: 일정 확정 여행(`startDate` 보유)이 날짜 미정(버킷리스트) 여행보다 우선 배치.
    * 3순위: 날짜가 동일하거나 미정인 경우 최근 수정/생성 타임스탬프(`updatedAt`, `createdAt`, `id` ms) 기준 최신순 정렬.
  - **허브 그리드 모드 히어로 대표 카드(Hero Featured Card) 최상단 노출 무결성 보장**:
    * 진행 중인 여행 또는 임박한 최신 예정 여행이 히어로 카드로 선정되었을 때, `filtered` 배열의 0번째 인덱스로 자동 재배치하여 1열짜리 카드가 히어로 카드보다 위에 렌더링되던 레이아웃 불일치 완벽 해결.
  - **라이프타임 분석 통계(Lifetime Analytics) 요약표 및 상세 모달 동기화**:
    * 통계 대시보드의 총 여정 비교표 및 여정 상세 목록도 `compareTripsLatestFirst`를 통해 최신 여행 일정이 최상단부터 순서대로 표시되도록 개선.
  - **앱 초기 기동(`initApp`) 시 최신 여행 기본 선택 보장**:
    * 저장소에서 로드된 `State.trips` 컬렉션을 기동 시 즉각 최신순으로 정렬하여 `getActiveTrip()`이 별도 파라미터 없이도 항상 최신 여행 일정을 기본 활성 여행으로 가리키도록 안정화.

## [v1.8.7] - 2026-10-05

### Added
- **2026 남미 22일 가성비 마스터플랜(v14 실제 항공권 & 아레키파 육로이동 완전 리플랜) 정규 등록**:
  - **실제 확정 항공권 반영**: 10/20 푸에르토나탈레스 ➔ 산티아고(15:38발 Sky/LATAM), 10/23 산티아고 ➔ 아리카(05:00발 Sky/LATAM), 10/29 쿠스코 ➔ 리마(14:30발 LATAM LA2024), 10/30 리마 ➔ 밴쿠버(06:55발 AC194), 11/01 밴쿠버 ➔ 인천(13:00발 AC063).
  - **아레키파(해발 2,325m) 육로 이동 & 이상적 고산 순응 코스 완비**: 아타카마 사막을 대체하여 칠레 아리카 ➔ 페루 타크나 산타로사 국경 원스톱 통과(시차 -2h 획득) ➔ 백색도시 아레키파 1박(산타 카탈리나 수녀원, 야나우아라 미스티 화산 전망대, 전통 피칸테리아) ➔ 크루즈 델 수르(Cruz del Sur) Cruzero VIP 1등석 160도 침대 야간버스 차내 1박 ➔ 10/25 오전 06:30 쿠스코 도착 완벽 동선.
  - **18박 숙소 마스터 & 밴쿠버 다운타운 1박(워터프런트)**: 귀국 전 10/31 밴쿠버 20:02 착륙 후 Canada Line 전철 25분 직통 다운타운 호텔 1박으로 공항 노숙을 방지하고 개스타운 야경 및 캐나다플레이스 산책 피날레 제공 (총 18박 숙박비 약 119만 원 / 2인 총 예산 865만 원).
  - **14대 핵심 사전 예약 타임어택 가이드 및 실전 지출 시드 갱신**: MEP 25% 우대 환율 카드 결제, 페루레일 17:20/14:30 최저가 슬롯, 마추픽추 서킷 2, 우만타이 호수 투어 반영.
- **현지 직통 서바이벌 스페인어 필수 10문장 모달 (`modal-survival-spanish`)**:
  - 남미 여행 현장에서 인터넷 없이 100% 오프라인으로 즉시 열 수 있는 전용 스페인어 모달 및 상단 액션 버튼(`회화`) 신설.
  - 약국(소로체 고산병약), 식당(고수 제외, 가스 없는 생수), 결제(계산서, MEP 신용카드), 쇼핑(가격 흥정), 길찾기(화장실, 공항/터미널), 숙소(예약 바우처), 에티켓(감사/실례) 등 10개 핵심 상황별 원문, 한글 발음, 활용 팁, 원터치 클립보드 복사 제공.
- **쇼케이스 여행 자동 자가 치유(Self-Healing Migration) v14 지원**:
  - 기존 로컬 스토리지에 캐시된 구버전 남미 예제 데이터를 v14 마스터플랜으로 자동 업그레이드.

## [v1.8.6] - 2026-09-27

### Fixed
- **여행 삭제·전체 복원 저장 경계**: 여행 삭제를 로컬 저장소에 먼저 기록하고 성공 후 화면 상태를 바꾸며, 실패하면 여행과 확인 창을 유지합니다. 삭제·전체 백업 복원 후에는 IndexedDB 보조 일기를 정리해 옛 기록이 다시 섞이지 않게 합니다.
- **여행 기록 PDF 집계 일치**: 일정별 일기와 하루 일기를 함께 집계해 PDF의 기록·사진 수가 실제 출력 내용과 일치하도록 수정했습니다.
- **Gemini 연결 점검과 상태 구분**: 연결 테스트가 첫 모델만 호출하던 문제를 고쳐 실제 AI와 같은 모델 폴백을 사용합니다. 등록된 키와 확인된 연결을 구분하고, 모델별 429 한도 응답에는 다음 후보 모델을 시도합니다.
- **개인정보 안내 정확도**: 실제 localStorage·IndexedDB 키와 Gemini, 지도, 환율, Gist, 여행 공유의 선택적 전송 흐름을 안내합니다. 실제로 없는 전체 초기화와 암호화 저장 안내, 무제한 무료 사용 문구를 제거했습니다.
- **백업과 공동편집 구분**: GitHub Gist를 다른 기기에서 수동 복원하는 개인 백업으로 표시합니다. 초대 코드가 아닌 여행 구분 코드와 사본 공유임을 분명히 하고 실시간 동기화 표현을 바로잡았습니다.
- **검증 계약 갱신**: 앱 버전을 하드코딩했던 테스트를 현재 버전 기반으로 바꾸고, 저장소 메타데이터·개인정보 고지를 검사하도록 보완했습니다.

## [v1.8.5] - 2026-09-26

### Fixed
- **환율 계산기 플로팅 버튼 제거 및 기존 진입점 유지**:
  - 잘못 배치된 별도 플로팅 버튼이 앱 로고와 상단 액션 아이콘을 가리는 문제를 해결.
  - 큰 계획 화면의 기존 `환율` 액션에서 같은 계산기 모달을 열도록 유지하고 통화 환산 기능은 그대로 보존.

## [v1.8.4] - 2026-09-25

### Added
- **6대 핵심 실전 UI/UX 편의 기능 탑재 (2026 남미 마스터플랜 최적화)**:
  1. **D-Day 타임어택 예약 관리 바 & 진행률 게이지 (Point 1)**:
     - 여행 출발일 기준 D-Day 실시간 자동 계산 (`출발 D-XX일`) 및 오픈 임박 타임어택 예약 가이드(`🚨 지금 즉시 예약`) 자동 식별.
     - 14대 핵심 예약 항목별 개별 체크박스 상태 보존(`trip.bookingStatuses`) 및 `0/14 완료 (0%)` 동적 프로그레스 바.
     - 빠른 상태 필터 칩 바(`전체`, `🚨 긴급 타임어택`, `📅 오픈 예정`, `✅ 완료됨`) 제공.
  2. **고도(Altitude) 프로필 & 안데스 고산병(Soroche) 안심 케어 카드 (Point 2)**:
     - 엘 타티오(4,320m), 우만타이(4,200m), 쿠스코(3,400m), 마라스/모라이(3,000m) 등 해발 고도 태그 일차별 자동 시각화.
     - 해발 2,500m 이상 진입 일차 상단에 코카차 음용, 다이아목스 복용 수칙, 수분 섭취, 산소통 요청을 안내하는 고산병 안심 케어 카드 자동 렌더링.
  3. **도시별·활동별 날씨 & 3단 레이어드 복장 가이드 배지 (Point 3)**:
     - 파타고니아 돌풍(체감 0~8°C, 하드쉘+경량패딩 3단 레이어드), 엘 타티오 새벽 급랭(영하 5°C, 롱패딩+핫팩), 아타카마 사막(일교차 20°C 자외선 차단), 안데스 스콜 대비 탈착식 윈드브레이커 등 기후 맞춤 복장 배지 및 일차별 가이드 바 탑재.
  4. **현지 통화 즉시 환산 플로팅 계산기 (Point 4)**:
     - 화면 우하단 고정 플로팅 계산기 버튼(`[💱]`) 및 모달(`modal-quick-currency`) 신설.
     - 6대 여행 통화(ARS, CLP, PEN, CAD, USD, EUR) 원터치 칩 전환 및 1초 만에 원화(KRW) / 달러(USD) 즉시 환산.
     - 아르헨티나 페소(ARS) 선택 시 MEP 카드 환율(1,200) vs 공식 환율(980) 즉시 토글 지원 및 금액 간편 증감(+1천, +1만, +5만, +10만, C) 제공.
  5. **이동 구간 원클릭 내비게이션 & 교통수단 세그먼트 카드 (Point 5)**:
     - 항공, 고속/직행버스, 파노라마 열차, 보트 투어 등 일정 내 이동 구간을 감지하여 시각적 `[출발지] ── ✈️ ──> [도착지]` 세그먼트 카드 렌더링.
     - 구글 지도 길찾기(`google.com/maps/dir`) 원클릭 연동으로 즉시 현지 이동 경로 및 소요 시간 확인.
  6. **체크리스트 D-Day 연동 & 스마트 패킹 매트릭스 (Point 6)**:
     - 카테고리 칩 필터(`[전체]`, `[🚨 필수]`, `[📄 서류]`, `[💳 금융]`, `[🧥 의류/방한]`, `[🥾 트레킹]`, `[💊 의약품]`, `[🔌 전자기기]`, `[위생]`, `[보안]`, `[잡화]`) 탑재.
     - `카테고리별 뷰` vs `D-Day 시점별 뷰`(`D-30 이전`, `D-7`, `D-1`, `현지 휴대`) 그룹핑 모드 스위처 제공.
     - `미완료만 보기` 토글 및 `전체 완료` 원터치 일괄 체크 기능 제공 (R-10 필수 DOM 보존).

## [v1.8.3] - 2026-09-25

### Added
- **2026 남미 22일 가성비 마스터플랜(v9) 정규 탑재 (아르헨티나 최적화 & 엘찰텐 1박)**:
  - 2026.10.11 ~ 11.01(22일간 2인 예산 9,467,000 KRW) 부에노스아이레스, 엘칼라파테, 엘찰텐(피츠로이 카프리 호수 1박), 푸에르토나탈레스(토레스델파이네), 산페드로데아타카마, 산티아고, 쿠스코, 마추픽추, 리마, 밴쿠버 4개국 10개 도시 실전 최적화 일정 수록.
  - 100여 개 30분 단위 상세 타임라인, 14대 긴급 필수 예약 가이드(타임어택 포함), 33개 필수/권장 체크리스트, 25개 거시 예산 시드 전면 수록.
  - `kb-travel.js` 및 `js/destinations/pack-south-america.js`의 목적지 지오데이터, 14개 구간 항공/육상 이동 경로 폴리라인, 30개 이상의 실제 스팟(구글 지도 쿼리 연동) 및 11개 시뮬레이션 프리셋 고도화.
  - 칠레 페소(CLP 940/USD) 및 캐나다 달러(CAD 1.36/USD) 신규 환율 통화 추가 지원.
- **예제 데이터 무중단 자동 업그레이드(Self-Healing) 엔진**:
  - 기존 브라우저 로컬스토리지에 저장된 구버전 예제 데이터를 감지하여 사용자 커스텀 일정 훼손 없이 v9 정밀 일정으로 안전 자동 동기화.

## [v1.8.2] - 2026-09-21

### Fixed
- **아이폰(iOS Safari) PWA 설치 가이드 개편**:
  - 사파리 단일 탭(상단 주소창 설정), 아이패드, 가로 모드 등에서 공유 버튼이 **오른쪽 상단**에 위치하는 사용자 환경을 반영하여 "오른쪽 상단 또는 화면 하단 중앙"으로 안내 문구 전면 개정.
  - iOS 접속 시 동작하지 않는 자동 설치 버튼 대신 iOS 전용 3단계 시각적 설치 안내 카드 표시.
  - 시작 가이드 및 설치 토스트 안내 문구 보정.
- **홈 화면 실행 시 흰 화면(White Screen) 크래시 완치**:
  - `registerServiceWorker()`에 `hadController` 가드를 도입하여 WebClip 최초 부팅 시 불필요한 `window.location.reload()` 호출로 인한 WebKit 렌더링 중단 차단.
  - `sw.js`의 `req.mode === 'navigate'` 처리를 Network-First + AppShell 캐시 폴백으로 재설계하고, 오프라인 시에도 절대 `undefined`를 반환하지 않는 안전 복구 HTML 응답 보장.
  - 선제 캐싱(`install` 이벤트)에 `Promise.allSettled`를 적용하여 개별 자산 실패 시에도 전체 캐시가 무효화되는 결함 해결.
  - 정적 자산 매칭에 `{ ignoreSearch: true }` 적용으로 쿼리스트링 차이로 인한 캐시 미스 방지.
- **PWA 메타 태그 및 부팅 보호 워치독**:
  - `<meta name="apple-mobile-web-app-title" content="술술트래블">` 추가로 홈 화면 아이콘명 정규화.
  - `<meta name="mobile-web-app-capable" content="yes">` 및 터치 아이콘 추가.
  - `manifest.webmanifest` 테마 및 배경색을 모던 웜 크림(`#F7F5F0`)으로 일치시켜 부팅 플래시 방지.
  - 4초 부팅 타임아웃 워치독(`sulsul-boot-watchdog`)을 신설하여 예기치 못한 로딩 지연 시 수동 새로고침 복구 바 제공.

## [v1.8.1] - 2026-09-14

- 지출·수입 카드 편집: 금액/결제수단/사진 변경과 지갑 재계산, 저장 실패·동시수정 방어.
- 간편입력 사진 첨부, 대표사진 56×56px 썸네일, 확대/대표 선택/삭제.
- 통계·촬영·앨범·+ 기록을 4열 동일 높이로 정리.
- 영수증 AI 폼 세션 보호, 명시적 KRW 수입 지갑 유지, 당시 환산액 보존. [구현 기록](docs/expense-editor-v1.8.1.md).

## [v1.8.0] - 2026-09-14

- 일정별 기록창: 완료 전·후 글/사진 저장, 최대 8장 중 대표사진 선택과 확대 보기.
- 일정 카드 대표사진을 60×80px로 고정하고 시간표 편집 버튼을 아래로 배치해 모바일 글 영역 확보.
- 기존 AI 승인 흐름에 일정 기록 윤문 연결: 원문 보존, 생성 후 수정 충돌과 저장 실패 방어.
- 일정 이동·삭제 후에도 기록 보존. 기록 탭·통계·PDF/HTML 및 선택 공유 연동.
- 새 기록 모듈 사전 캐시와 합성 브라우저 회귀 검사 추가. [구조와 검증 범위](docs/activity-records-v1.8.0.md).

## [v1.7.9] - 2026-09-14
### 저장·사본 공유·여행 상태 표시 보강
- 수동 일기 저장·방문 완료/고정 상태·사진 저장에서 실패 시 성공 표시나 미저장 상태 반영을 방지. 작성 중인 글은 날짜 전환에도 세션 내 유지하며 텍스트 파일로 보관 가능.
- 공유 스키마와 UI를 독립 모듈로 분리. 큰 계획 메타와 0원 예산 보존, 일기/사진·금융 내역은 선택 포함, JSON 여행 사본 파일 보내기/가져오기 제공.
- 2,000자를 넘는 링크와 localhost 링크는 복사하지 않고 파일 전송 안내. 수신 확인 후 저장, 실패 시 원본 유지, 같은 새 링크의 중복 가져오기 방지.
- 모던·라이트그레이·딥블랙의 여행 중 배지를 명시 상태 컴포넌트로 전환하고 대비 8.57:1 검증.
- PDF 보고서에 예정/방문 완료/건너뜀, 시간·상세 설명 표시. 없는 날씨·감정·날짜를 임의로 채우지 않고 출력 문자열/사진 주소 처리 보강.
- JSON/Gist 복원은 저장 완료 후 상태 전환. Gist는 개인 사본 백업임을 안내.
- 이번 업데이트는 통합 검토 A 단계의 보강이다. 복수·일정별 기록, 미디어 저장소 이전, 여행 전체 AI 에세이와 실시간 동행 공동편집은 후속 단계다.

## [v1.7.8] - 2026-09-13
### 🗺️ 글로벌 지오코딩 엔진 구축 & 인터랙티브 지도(Leaflet) 전 세계 국가·도시 정밀 연동 및 스페인 톨레도 쇄신
- **전 세계 140+개국 및 300+ 주요 도시 정밀 지오코딩 엔진 탑재 (`js/destinations/pack-default.js` & `window.SulsulGeo`)**:
  - 스페인 전역(마드리드, 톨레도/톨레토, 바르셀로나, 세비야, 그라나다, 론다, 발렌시아, 말라가, 코르도바, 산세바스티안 등) 및 전 대륙 주요 거점의 실측 위경도·국기·통화·영문명·랜드마크 가이드 사전을 구축.
  - 커스텀/일반 여행 생성 시 위경도를 아프리카 해상(`lat: 20.0, lng: 0.0`)으로 하드코딩하던 결함을 원천 척결하고, 실제 도시 및 국가 좌표를 100% 실시간 매핑.
- **구글 지도 길찾기 국가 한정 안전 쿼리 결합 (`getSafeGoogleMapsQuery`)**:
  - 국내 IP 환경에서 스페인 톨레도(Toledo) 검색 시 한국 내 상호(스페인 음식점 등)로 연결되던 문제를 영구 해결.
  - 모든 구글 지도 검색 링크에 국가명/영문 국가명을 의무 결합(`query="Toledo, Spain"` 또는 `query="스페인 톨레도"`)하여 현지 해외 목적지로 정확히 연결.
- **인터랙티브 지도 카메라 자동 영역 맞춤 (`State.map.fitBounds`)**:
  - 여행에 포함된 2개 이상의 도시 좌표를 감지하여 카메라가 해당 여행지 전체를 한눈에 최적 앵글로 담도록 자동 포커싱.
  - 월드뷰 리셋(`resetMapToWorldView`) 시에도 아프리카 기본 뷰가 아닌 현재 여정의 전체 거점 바운즈로 부드럽게 복귀.
- **도시 간 비행/이동 궤적 폴리라인 (`flightRoutes`) 자동 생성**:
  - 커스텀 여정에서도 등록된 도시 방문 순서에 맞춰 도시 간 점선 이동 궤적(`L.polyline`)을 자동 생성하여 지도상에 시각화.
- **국가별 공식 통화 및 현지 모의 GPS 프리셋 지능형 연동**:
  - 스페인 등 해외 여행 등록 시 기본 `KRW` 대신 해당 국가 공식 통화(`EUR` 등)가 지도 하단 바와 요약에 자동 표출.
  - 모의 GPS 프리셋(`simPresets`)의 서울시청 하드코딩을 제거하고 실제 현지 거점 좌표로 정확히 순간 이동.
- **도시명 오타 및 별칭 자동 자가 치유 (Self-Healing)**:
  - `톨레토` $\leftrightarrow$ `톨레도(Toledo)`, `세비아` $\leftrightarrow$ `세비야(Seville)` 등 대표적 오타 및 이명을 `resolveDestinationGeo` 및 `resolveCanonicalCountry`에서 지능형 매핑.
- **버전 5중 동기화**:
  - `v1.7.7` $\rightarrow$ `v1.7.8` (`index.html`, `sw.js`, `tests/index-static.test.mjs`, `CHANGELOG.md`, `술술트래블신록.md`).

## [v1.7.7] - 2026-09-13
### 🛡️ 전 앱 고대비(WCAG AAA 7:1+) 시인성 시스템 전면 수호 및 뱃지·태그·체크리스트 영구 가드 구축
- **체크리스트 `[필수]` 긴급 뱃지 & 준비율·동행 가독성 획기적 개선**:
  - 기존의 파스텔 핑크/에메랄드/인디고가 밝은 테마(모던, 라이트그레이)의 화이트 카드 위에서 흐릿하게 보이던 명도 대비 결함(1.8:1)을 해소하고, 고대비 규격(WCAG AAA 7:1+ 대비비)을 완벽히 충족하는 진한 다크 폰트 컬러와 시인성 높은 배경/테두리 스타일을 적용.
- **전역 CSS 파스텔 텍스트 시인성 세이프티 가드 구축 (`:root:not(.dark)`)**:
  - 로즈/레드(`text-rose-100~400`, `text-red-100~400`), 에메랄드/그린(`text-emerald-100~400`, `text-green-100~400`), 인디고/퍼플/바이올렛(`text-indigo-100~400`, `text-purple-100~400`, `text-violet-100~400`), 스카이/블루/시안/틸(`text-sky-100~400`, `text-blue-100~400`, `text-cyan-100~400`, `text-teal-100~400`), 앰버/옐로우 계열의 모든 파스텔 클래스가 라이트 모드에서 자동으로 고대비 다크 톤(Rose 800, Emerald 800, Indigo 800, Sky 800, Amber 800)과 `font-weight: 700`으로 렌더링되도록 방어벽 구축.
  - 암흑 사진 오버레이 및 다크 HUD 모달 컨테이너(`modal-schedule-tuning`, `bg-black`, `bg-slate-900`, `bg-[#080b12]` 등)는 스마트 선택자 격리로 제외하여 다크 서피스 위의 네온 텍스트 시인성 완벽 보존.
- **시맨틱 뱃지 디자인 토큰 (`.sulsul-badge-*`) 시스템 도입**:
  - `.sulsul-badge-rose`, `.sulsul-badge-emerald`, `.sulsul-badge-amber`, `.sulsul-badge-indigo`, `.sulsul-badge-sky` 통합 컴포넌트를 신설하여 `index.html`, `css/companion.css`, `css/utilities.css`에 3중 배포.
  - 라이트 모드(Modern, Lightgray)와 다크 모드(Deepblack) 전반에서 일관되고 선명한 콘트라스트 보장.
- **앱 전반 뱃지 전수 점검 및 리팩토링**:
  - 체크리스트 탭 필수 뱃지 & 여행 상세 모달 필수 체크리스트 뱃지.
  - 타임라인 스팟 카드 고정/방문완료/초안/익일 뱃지 및 상태 클래스 함수(`planBlockStatusClass`).
  - 일정 튜닝 버튼, GPS 레이더 뱃지, 가계부 결제수단/입금 뱃지, 실시간 환율 소스 뱃지, 구글 지도 길찾기 버튼 전면 리팩토링.
- **버전 5중 동기화**:
  - `v1.7.6` $\rightarrow$ `v1.7.7` (`index.html`, `sw.js`, `tests/index-static.test.mjs`, `CHANGELOG.md`, `술술트래블신록.md`).

## [v1.7.6] - 2026-09-13
### 🚀 여행 설정 & 초안 편집 스튜디오(방문 국가·도시 자유 편집 & 거점 자동 동기화) 전면 개편 및 가계부 카메라 즉시 촬영(140+개국 통화 & 한글 번역) 탑재
- **'새 초안 만들기' → '초안 편집'(여행 설정 & 초안 편집 스튜디오) 전면 개편**:
  - 기존의 읽기 전용 국가/도시 카드에서 탈피하여, '새 여행 만들기'와 동일한 8대 권역 빠른 필터 탭(전체/동아시아/동남아/남·중앙아시아/유럽/미주/대양주/중동·아프리카), 140+개국 칩, 방문 도시 보드, 소도시 직접 추가 인풋 완전 이식.
  - 기존 여행에 등록된 모든 설정값(국가, 도시, 기간, 시간, 컨셉, 프롬프트)을 완벽 보존한 상태로 초기화되며, 국가/도시 수정 시 거점별 체류 일수 배분(Hub Allocation)과 실시간 양방향 동기화.
  - 컴패니언 UI 내 버튼 텍스트를 직관적인 `초안 편집`(`<i class="fa-solid fa-pen-to-square"></i>`)으로 갱신.
- **데이터 안전 2단계 분기 선택권 보존**:
  - 기존 일정을 손상 없이 보존하면서 여행 메타데이터(국가/도시/기간/거점)만 업데이트하는 `[설정만 저장]`과 새 동선으로 전체 일정을 다시 빌드하는 `[새 초안 생성하기]` 분리 지원.
- **가계부 영수증 스캔 카메라 즉시 촬영 (`capture="environment"`) 2원화**:
  - 가계부 탭 액션 바와 지출 모달 스캔 배너 양쪽에 `[📸 즉시 촬영]`(`capture="environment"`)과 `[🖼️ 앨범]`(`accept="image/*"`) 버튼을 분리 제공.
  - 사진 보관함 탐색 없이 모바일 후면 카메라를 1터치로 즉시 띄워 영수증 촬영 지원.
- **Gemini Vision AI 외국어 영수증 한글 자동 번역 & 글로벌 140+개국 통화 지원**:
  - 영수증 내 외국어(일본어, 베트남어, 태국어, 중국어, 영어, 스페인어, 프랑스어, 이탈리아어 등) 상호명과 구매 품목 내역을 한국인 여행자가 직관적으로 이해할 수 있는 자연스러운 한국어로 자동 번역하여 지출 제목과 메모에 자동 기록 (`${receipt.merchant} · ${receipt.itemSummary}`).
  - 기존 6개국 통화 제한을 완전히 해제하여 전 세계 140+개국 ISO 4217 통화(THB, VND, JPY, EUR, USD, KRW 등)를 100% 인식하고 지출 통화에 자동 매칭.

## [v1.7.5] - 2026-09-13
### 🎨 술술 통합 셀렉션 칩 & 탭 디자인 시스템 (.sulsul-chip) 도입 및 3대 테마(Modern/Lightgray/Deepblack) 고대비 가독성·시인성(WCAG AAA) 전면 확립
- **권역 탭 흰색 글씨 시인성 저하 버그 원천 척결**:
  - CSS `[class*="bg-amber-"]` 와일드카드 선택자가 `dark:bg-amber-500` 및 `hover:bg-amber-50`을 오인 매칭하여 라이트 모드에서 버튼 배경을 강제로 연노랑(`#fef3c7`)으로 덮어쓰고 흰색 글씨(`text-white`)가 남아 발생하던 치명적 가독성 붕괴 현상을 의사 클래스 격리 규칙(`:not([class*="dark:"]):not([class*="hover:"])`)과 `.sulsul-chip` 전용 고대비 규칙으로 완벽히 근절.
  - 미선택 국가 칩이 가만히 있어도 연노랑 배경으로 오염되던 현상 100% 해소.
- **선택/미선택 칩·탭 통합 컴포넌트 시스템 구축 (`.sulsul-chip`, `.is-active`)**:
  - 권역 빠른 필터 탭(8종), 국가 선택 칩(140+개국), 선택된 방문 도시 칩, 여행 생성 컨셉 멀티 칩, 새 초안 스튜디오 컨셉 칩 전체에 일관된 단일 디자인 토큰 이식.
- **3대 컬러 모드별 완벽한 톤앤매너 & WCAG AAA (10:1 이상) 고대비 보장**:
  - **모던(Modern Archival)**: 비활성 시 깨끗한 오프화이트 카드(`#FFFFFF`/`#44403C`), 활성 시 술술 시그니처 딥 포레스트 그린(`#2C3A2E`) 배경에 아이보리 화이트(`#FFFDF9`) 텍스트 (대비비 12.8:1).
  - **라이트그레이(Light Gray)**: 비활성 시 슬레이트 보더(`#CBD5E1`), 활성 시 슬레이트 네이비(`#1E293B`) + 순백색(`#FFFFFF`) 텍스트 (대비비 13.5:1).
  - **딥 블랙(Deep Black)**: 비활성 시 흑요석 서피스(`#1A1D24`/`#D6D3D1`), 활성 시 샴페인 골드 그라디언트(`linear-gradient(135deg, #D4AF37, #B8860B)`) 배경에 칠흑 피치 블랙(`#080B12`) 텍스트 (대비비 10.5:1).
- **방문 도시 순서 뱃지(`.sulsul-chip-badge`) & 시간 프리셋 버튼 톤앤매너 정돈**:
  - 방문 도시 칩 내 순서 뱃지(1, 2, 3...)에 테마별 일체형 원형 알약을 적용하고, 도착/종료 시간 프리셋 버튼의 무분별한 앰버/로즈 호버를 중립 스톤 서피스로 정돈하여 시각적 파편화 종결.
- **버전 5중 동기화**:
  - `v1.7.4` $\rightarrow$ `v1.7.5` (`index.html`, `sw.js`, `tests/index-static.test.mjs`, `CHANGELOG.md`, `술술트래블신록.md`).

## [v1.7.4] - 2026-09-13
### 🎨 술술다이어리풍 푸터 가이드 간격 개선, 다국가 2단계 여정 생성 엔진 & '새 초안 만들기' 여행 설계 스튜디오 UI/UX 전면 개편
- **술술다이어리 스타일 에디토리얼 푸터 가이드 링크 간격 최적화**:
  - 술술다이어리 푸터 레이아웃을 계승하여 푸터 내 4개 정책/가이드 링크(`사용 가이드`, `기기 간 동기화`, `개인정보처리방침`, `변경 이력`)에 `display: flex !important; gap: 8px 18px !important;` 및 터치 패딩(`4px 6px`), 언더라인 오프셋(`4px`)을 부여하여 글자가 붙어 보이던 시각적 결함을 완벽 해소.
- **다국가/다도시 거시적 거점 & 세부 일정 2단계 분할 생성 엔진 (`allocateTripHubs`)**:
  - 3개국 이상(예: 홍콩·마카오·중국 6일) 복수 국가/도시 여행 선택 시 첫 번째 국가에만 일정이 편중되던 결함 척결.
  - 거시적 여정 설계(Macro Hub Allocation)를 통해 국가/거점별 체류 일수를 균등 분배(2일/2일/2일)하고, 거점 전환일 환승 스팟(페리, 강주아오 대교, 국경 출입국) 자동 배치.
  - 각 일자별 `hub`, `city`, `blockPlace` 메타데이터를 정밀 매핑하여 독립된 국가별 Plan Block 생성을 100% 보장.
- **'새 초안 만들기' 여행 설계 스튜디오 전면 개편 (`openTripDraftStudio`)**:
  - 기존의 지나치게 축약된 1줄 프롬프트 모달을 탈피하여, 여행 추가 시 설정된 모든 여행값(방문 국가/도시 태그, 일정 기간, 거점별 일수 조절 `[-] N일 [+]` 인터랙티브 스테퍼 & 균등 배분 버튼, 여행 컨셉 칩, 엔진 선택)을 자유롭게 수정·설계할 수 있는 **종합 여행 설계 스튜디오**로 대폭 업그레이드.
  - '설정만 저장(일정 유지)'과 '새 초안 생성하기' 2단계 분기 지원 및 큰 계획(Plan Tab) '새 초안 만들기' 클릭 시 스튜디오 즉시 연동.
- **버전 5중 동기화**:
  - `v1.7.3` $\rightarrow$ `v1.7.4` (`index.html`, `sw.js`, `tests/index-static.test.mjs`, `CHANGELOG.md`, `술술트래블신록.md`).

## [v1.7.3] - 2026-09-13
### 🌐 전 세계 국가 데이터베이스 대확장 (59개국 → 140+개국) & 8대 권역 세분화 및 여행지 직접 추가 기능 구현
- **전 세계 국가 데이터베이스 140개국 대확장 (`COUNTRY_DATABASE`)**:
  - 기존 59개국에서 전 세계 7대 대륙을 총망라한 140개국 이상으로 2.4배 대폭 확장(81개국 추가).
  - 남·중앙아시아(인도, 네팔, 몰디브, 스리랑카, 부탄, 우즈베키스탄, 카자흐스탄, 키르기스스탄, 타지키스탄, 조지아, 아르메니아, 아제르바이잔 등), 동남아(미얀마, 브루나이, 동티모르), 유럽(슬로베니아, 슬로바키아, 루마니아, 불가리아, 세르비아, 보스니아, 몬테네그로, 북마케도니아, 알바니아, 발트3국, 룩셈부르크, 몰타, 키프로스, 모나코, 안도라, 산마리노, 바티칸, 리히텐슈타인), 미주(에콰도르, 우루과이, 파라과이, 코스타리카, 파나마, 과테말라, 벨리즈, 온두라스, 엘살바도르, 니카라과, 자메이카, 도미니카공화국, 바하마, 푸에르토리코, 아루바, 퀴라소), 대양주(팔라우, 뉴칼레도니아, 프렌치 폴리네시아/타히티, 바누아투, 사모아, 쿡제도, 파푸아뉴기니), 중동·아프리카(사우디아라비아, 오만, 요르단, 이스라엘, 바레인, 쿠웨이트, 레바논, 모리셔스, 세이셸, 마다가스카르, 나미비아, 보츠와나, 짐바브웨, 잠비아, 에티오피아, 르완다, 튀니지, 알제리, 가나, 세네갈, 우간다 등) 완비.
  - 전 국가 ISO 3166-1 alpha-2 코드, 국기 이모지, ISO 4217 통화 및 통화명, 대표 인기 도시/관광 스팟, 한/영 별칭 탑재.
- **대륙 필터 8대 권역 체계 고도화**:
  - 기존 6개 탭에서 `전체`, `동아시아`, `동남아`, `남·중앙아시아`, `유럽`, `미주`, `대양주`, `중동·아프리카` 8개 탭으로 세분화.
  - 가로 스크롤 영역에서 8대 권역을 원터치로 매끄럽게 필터링할 수 있으며, 기존 `'other'` 지역 키도 하위 호환 처리.
- **전 세계 여행지 직접 추가 액션 (100% 커버리지 보장)**:
  - 검색 결과가 없는 특수 도서나 소도시, 미등재 목적지 검색 시 `['검색어' 직접 여행지로 추가]` 버튼을 제공.
  - 검색 결과가 있을 때도 목록 하단에 `[+ '검색어' 직접 추가]`를 제공하여, 임의의 여행지를 원클릭으로 `COUNTRY_DATABASE`에 등록하고 즉시 여행 생성에 반영.
- **신규 통화 35종 동기화 (`CURRENCY_INFO`)**:
  - 새로 추가된 국가들의 현지 통화(MMK, BND, MVR, BTN, KGS, TJS, BDT, PKR, AMD, AZN, BAM, MKD, ALL, BZD, HNL, NIO, BSD, AWG, ANG, CUP, XPF, VUV, WST, PGK, SCR, MGA, NAD, BWP, ZMW, ETB, RWF, DZD, GHS, XOF, UGX) 35종의 통화명, 기호, 기본 환율, 환전 스텝을 완벽 등록.
- **버전 5중 동기화**:
  - `v1.7.2` $\rightarrow$ `v1.7.3` (`index.html`, `sw.js`, `manifest.webmanifest`, `tests/index-static.test.mjs`, `CHANGELOG.md`, `술술트래블신록.md`).

## [v1.7.2] - 2026-09-13
### 🎨 술술다이어리풍 4대 여정 상태 좌측 그라데이션 및 하단 앰버 진행률 바, 후원 QR 모달 & 전용 가이드/개인정보처리방침 구축
- **술술다이어리 스타일 4대 여정 상태 좌측 그라데이션**:
  - 진행 중(에메랄드 `#10b981`), 예정(스카이블루 `#0284c7`), 완료(골드브론즈 `#d97706`), 버킷리스트(퍼플 `#8b5cf6`)에 따라 카드 좌측에 5px 컬러 액센트 보더(`border-left: 5px solid`)와 부드러운 수평 페이드 그라데이션 틴트(`::before`, 48% 너비)를 부여하여 여정 상태의 시각적 직관성을 획기적으로 향상.
- **하단 앰버 골드 진행률 바 (남은 여행 일정 시각화)**:
  - 술술다이어리의 잔여량 게이지 패턴(`.card-bar`)을 이식하여 카드 최하단에 앰버 골드 프로그레스 바(`trip-bottom-bar`, 4px)를 신설.
  - 진행 중인 여행의 일차/남은 일정, 예정 여행의 D-day 카운트다운 게이지, 완료 여행의 100% 달성 골드 바를 시각적으로 직관적이게 표현.
- **술술트래블 후원 QR 모달 & 링크 복사/열기**:
  - 술술다이어리에서 검증된 `donate-qr.png` 고해상도 자산과 네이버 블로그 후원 연동 링크(`https://blog.naver.com/PostList.naver?blogId=ysparkbc37&from=postList&categoryNo=15`)를 연계.
  - 원클릭 계좌이체 QR 뷰어, `[링크 복사]`(클립보드 API 복사 + 토스트 알림) 및 `[링크 열기]`(새 탭 오픈) 액션 완비.
- **에디토리얼 푸터 4종 가이드/정책 모달 & 저작권 고지**:
  - 메인 허브 하단에 에디토리얼 푸터(`hub-sulsul-footer`)를 신설하고 `☕ 술술트래블 후원` 버튼 및 가이드/정책 4종 링크 연동:
    - `[사용 가이드]` (`modal-user-guide` 및 `guide.html`)
    - `[기기 간 동기화]` (`modal-device-sync` 및 `sync.html`)
    - `[개인정보처리방침]` (`modal-privacy` 및 `privacy.html`)
    - `[변경 이력]` (`modal-version-history`)
  - 오프라인 100% 보장 서브 안내 및 *"Copyright © 2026 CoBa's Sulsul Travel. All rights reserved."* 공식 저작권 표기 완료.

## [v1.7.1] - 2026-09-13
### 🎨 모던 테마 옐로우/앰버 타이포그래피 시인성 고대비(WCAG AAA 7:1+) 강화 & 설정 모달 테마 선택 UI 가독성 전면 개선
- **모던 및 라이트그레이 테마 옐로우/앰버 텍스트 고대비 보정**:
  - 기존 CSS 고대비 오버라이드 룰(`:root[data-theme="light"]`)이 3-Way 테마 시스템 도입(`data-theme="modern"`, `data-theme="lightgray"`) 이후 미매칭되어, 연노란색/앰버 텍스트(`.text-amber-300`, `.text-amber-400`, `.text-yellow-*`)가 밝은 아이보리/크림 배경(`#F7F5F0`)에서 명도 대비 1.3:1 수준으로 흐릿하게 번져 보이던 시인성 결함을 완벽 척결.
  - 비(非)다크 모드(`:root:not(.dark):not([data-theme="deepblack"]):not([data-theme="dark"])`) 전체를 대상으로 `.text-amber-400`, `.text-yellow-400/500`은 묵직한 다크 브론즈 앰버(`color: #854d0e !important`, 대비비 8.5:1), `.text-amber-300/200/100`, `.text-yellow-300/200`은 깊이감 있는 웜 브론즈(`color: #92400e !important`, 대비비 > 7.5:1)로 매핑하여 WCAG AAA 최고 수준의 가독성 확보.
- **설정 모달 '모던' 테마 버튼 & 전용 배지 시인성 무결점 확립**:
  - 설정 모달 내 테마 선택 시 다크 세이지 그린(`#2C3A2E`) 배경의 `#btn-theme-modern` 버튼 활성화 상태에서 텍스트 색상이 어두운 잉크색으로 충돌하거나 묻히던 현상 영구 차단.
  - 전용 CSS 셀렉터(`#btn-theme-modern.is-theme-active *`, `:root[data-theme="modern"] #btn-theme-modern *`)에 `color: #ffffff !important`, `font-weight: 900 !important`를 명시하고, JS `updateThemeUi()`에서 `.setProperty('color', '#ffffff', 'important')`를 병행 적용하여 어떤 부모 스타일이나 상속에도 흔들림 없는 선명한 화이트 볼드 타이포그래피 보장.
  - `#settings-current-theme-badge`에 테마별 맞춤형 클래스를 신설하여 모던 테마 선택 시 세련된 다크 세이지(`text-[#2C3A2E] bg-[#2C3A2E]/10 border-[#2C3A2E]/30`) 배지로 자동 전환.
- **3대 테마 CSS 토큰 및 셀렉터 일원화**:
  - `:root[data-theme="modern"]`, `:root[data-theme="lightgray"]`, `:root[data-theme="deepblack"]` 및 `:root.dark`에 맞추어 CSS 변수와 버튼, 카드, 팁박스 셀렉터를 완벽 동기화.

## [v1.7.0] - 2026-09-13
### 🛡️ 여행 카드 모바일 스와이프 제스처 및 서랍 영구 척결, 정적 일체형 카드 일원화
- **불안정한 스와이프 제스처 엔진 완전 제거**:
  - 모바일 단말기에서 화면을 위아래로 스크롤할 때 엄지손가락의 미세한 대각선/수평 터치 움직임으로 인해 카드가 좌측(`translateX(-150px)`)으로 튕겨 나가며 깨진 것처럼 화면 밖으로 이탈하던 `ontouchstart`/`move`/`end` 및 스와이프 제스처 핸들러 일괄 영구 척결.
  - 카드가 옆으로 이동하거나 잘리는 현상을 원천 차단하고 단단한 정적 카드로 일원화.
- **중복 스와이프 서랍 제거 & 정적 카드 일원화**:
  - 카드 전면에 이미 4대 액션 버튼(`[📷 대표사진] [🌐 인터랙티브 지도] [📄 PDF 여행에세이] [🗑️ 삭제]`)이 영구 노출되어 있으므로, 카드 뒤편에 숨겨져 화면을 어지럽히고 오작동을 유발하던 중복 스와이프 서랍(`absolute inset-y-0 right-0`) 완전 제거.
- **직관적인 원터치 워크스페이스 진입**:
  - 카드 본체 어디를 터치해도 즉시 해당 여행의 워크스페이스로 깔끔하게 전환되며, 하단 4대 액션 버튼은 `event.stopPropagation()`으로 안전하게 격리되어 오작동 없이 동작.

## [v1.6.9] - 2026-09-13
### 🎨 안드로이드 PWA 스플래시 / 홈 화면 런처 아이콘 안전영역(Safe Zone) 최적화 & 로고 하단 잘림 완전 척결
- **안드로이드 적응형 아이콘(Adaptive Icon) 안전구역(Safe Zone 85%) 최적화**:
  - 모바일 PWA 앱 구동 스플래시 화면에서 스쿼클(Squircle) 마스크 및 서클 런처 모서리 곡선에 의해 하단 영문 로고(*"SULSUL TRAVEL"*)가 절단되던 현상 완전 해결.
  - 마스코트 카드 아크워크 및 텍스트를 Android 적응형 아이콘 권장 안전영역(직경 80~85%) 내에 정확히 안착(ContentSize 435 / 512px)시켜, 텍스트 하단 및 양옆 날개 여백을 45px 이상 확보.
- **양장본 양피지 텍스처 심리스 확장 블리딩**:
  - 카드 외곽 여백을 단색 플랫 채움이 아닌 마스터 원본의 천연 수채화 양피지 결 질감(TileFlipXY 및 블리딩)으로 확장하여, 어떠한 OEM 마스크(원형, 스쿼클, 물방울형 등)에서도 자연스럽고 일체감 높은 빈티지 북커버 미학 완성.
- **15대 전 규격 브랜드 아이콘 전면 리빌드 & 캐시 버스팅**:
  - `icons/icon-512.png`, `icons/icon-512-v115.png`, `icons/icon-maskable-512.png`, `icons/icon-maskable-512-v115.png`, `icons/sulsul_bear_mascot.png`, `icon-512.png` (512x512)
  - `icons/icon-192.png`, `icons/icon-192-v115.png`, `icons/icon-maskable-192.png`, `icons/icon-maskable-192-v115.png`, `icon-192.png` (192x192)
  - `icons/apple-touch-icon.png`, `icons/apple-touch-icon-v115.png`, `apple-touch-icon.png` (180x180)
  - `favicon.png` (64x64)
  - 웹 매니페스트(`manifest.webmanifest?v=1.6.9`), `id: sulsul-travel-pwa-v169`, 서비스워커 캐시(`st-shell-v1.6.9`) 갱신으로 모바일 단말기 즉시 재다운로드 보장.

## [v1.6.8] - 2026-09-13
### 📱 모바일 360px 가로 터짐 0px 불변 린터(R-16) 탑재, 3열 단일 라인 필터(국가·도시·컨셉) 및 여행 카드 4대 핵심 액션 정예화
- **상단 정밀 필터 1줄 3열(`grid-cols-3`) 통합 (`국가`, `도시`, `컨셉`)**:
  - 도시 드롭다운(`#hub-filter-city`)의 은닉을 해제하고, `[국가] [도시] [컨셉]` 3대 핵심 정밀 필터를 모바일(360px) 기준 단일 라인 3컬럼으로 통합 배치.
  - 국가 선택 시 해당 국가의 거점 도시들로 도시 목록이 자동 캐스케이딩 갱신(`updateHubFilterDropdowns`)되는 반응형 필터 체계 가동.
  - 텍스트 말줄임(`truncate`) 및 콤팩트 패딩을 적용하여 360px 초소형 뷰포트에서도 가로 폭 초과 없는 완벽한 정렬 달성.
- **여행 카드 4대 핵심 액션 정예화 및 중복/미사용 버튼 척결**:
  - 카드 본체 전체에 워크스페이스 진입 이벤트(`handleTripCardClick`)가 부여되어 있으므로, 모바일 우측 화면 밖으로 삐져나가 화면 틀어짐을 유발하던 중복 `[열기 >]` 버튼 완전 제거.
  - 사용 빈도가 낮고 가로 공간을 낭비하던 `[📋 복제]` 버튼을 배너, 스와이프 서랍, 카드 본체에서 일괄 제거.
  - 여행 카드 액션을 오직 핵심적인 **4대 원형 캡슐 버튼**으로 정예화:
    1. `[📷]` **대표 사진 등록** (`triggerTripCoverUpload`)
    2. `[🌐]` **지구본 / 인터랙티브 경로 지도** (`navigateToInteractiveMap`)
    3. `[📄]` **PDF 여행 에세이 리포트** (`openTripPdfReport`, 툴팁: *"PDF 여행 에세이 리포트"*)
    4. `[🗑️]` **여행 삭제** (`requestDeleteTrip`)
  - 지출/예산 블록과 4대 액션 버튼(각 36px 캡슐)의 총 너비를 ~240px 이내로 압축하여, 360px 모바일 화면에서도 1px의 잘림이나 오버플로 없이 쾌적하게 렌더링.
- **모바일 360px 무결점 가로 터짐 0px 불변 법칙 (R-16) 수립 & 자동 린터 탑재**:
  - `술술트래블신록.md` [실록 72호] 및 **[법칙 16] 모바일 360px 가로 터짐(Zero Horizontal Overflow) 불변의 법칙(R-16)** 헌법화.
  - `tools-verify.ps1`에 **Gate 5 (Headless Edge CDP 360px 모바일 실측 오버플로 & UI 무결성 검증기)**를 정식 도입하여, 360px 뷰포트에서 `scrollWidth > innerWidth`, 카드 요소 가로 터짐, 버튼 우측 잘림, 복제 버튼 잔존 시 사전 비행 검증을 즉각 중단하도록 방어벽 완비.
  - `tests/index-static.test.mjs`에 3열 필터, 카드 액션 정예화 정적 검사 추가.
- **버전 5중 동기화**:
  - `v1.6.7` → `v1.6.8` (`index.html`, `sw.js`, `tests/index-static.test.mjs`, `CHANGELOG.md`, `술술트래블신록.md`).

## [v1.6.7] - 2026-09-13
### 🎨 3대 컬러 테마 시스템, 메인 타이틀 & 카드 캡슐 액션 개편, 큰 계획 AI 일정 튜닝 분리 및 버전 기록 타임라인 쇄신
- **3대 컬러 테마 시스템 아키텍처 ("모던", "라이트그레이", "딥 블랙")**:
  - 기존 2단(라이트/다크) 테마를 확장하여 사용자가 선호하는 여행 저널 감성을 완벽히 만족시키는 3대 테마 시스템 확립:
    1. **모던 (Modern Vintage Archival)**: 앤틱 파치먼트 배경(`#F5EFEB`), 따뜻한 아이보리 카드(`#FFFDF9`), 빈티지 포레스트 그린(`#2C3A2E`), 앤틱 황동 골드(`#C8A27A`), 세피아 잉크(`#2B2118`). 고서 양장본 다이어리 감성 100% 구현.
    2. **라이트그레이 (Clean Minimalist)**: 눈이 편안한 애플 포그 미스트 그레이(`#F3F4F6`), 순백색 서피스(`#FFFFFF`), 딥 차콜(`#111827`), 쿨 슬레이트 보더(`#E5E7EB`).
    3. **딥 블랙 (Deep Obsidian)**: 깊은 흑요석 블랙(`#080B12`), 다크 차콜(`#16181D`), 찬란한 황금 악센트(`#D4AF37`), 소프트 화이트(`#EDEDED`).
  - 설정 모달(`#modal-settings`) 내 3단 세그먼트 셀렉터 탑재 및 로컬 스토리지 하위 호환 매핑(`light` $\rightarrow$ `modern`, `dark` $\rightarrow$ `deepblack`).
- **상단 메인 브랜드 타이틀 엣지 디자인 & 슬로건 일체화**:
  - 앱바 아래 어색하게 비어 있던 슬로건 박스(`sulsul-slogan-bar`)를 과감히 제거하여 첫 화면 스크롤 불필요 1화면 뷰포트 완성.
  - 상단 브랜드 영역에 빈티지 베어 마스코트 + 필기체 로고(*Sulsul Travel*) + **“A Deep Life Essay”** 서브타이틀(`font-serif tracking-wider text-xs`)을 일체화하여 매거진 북커버 미학 완성.
  - 우측 액션 클러스터: 알약형 버전 뱃지, 원형 통계 버튼, 원형 설정 버튼, 다크그린 캡슐 `+ 추가` 버튼으로 정돈.
- **여행 카드 캡슐 액션 필 버튼 & 아카이벌 미학 적용**:
  - 여행 카드 하단 액션 버튼 그룹을 목업 감성의 둥근 캡슐 필(`sulsul-capsule-btn`)로 전면 개편:
    - `[ 📷 ]` (대표 사진), `[ 📋 ]` (여정 복제), `[ 🌐 ]` (경로 지도), `[ 📄 PDF ]` (PDF 리포트), `[ 🗑️ ]` (여행 삭제)
    - `[ 열기 > ]` : 다크 포레스트 그린 솔리드 캡슐 버튼.
- **"우리들의 큰 계획" AI 초안 만들기 원인 규명 및 'AI 스마트 일정 튜닝' 전환**:
  - 22일 장기 여정에서 기존 단일 프롬프트 호출 시 출력 토큰 한계로 5일차 부근에서 잘려 나가던 원인을 규명.
  - 이미 일정이 등록된 여행(`spots.length > 0`)에서는 기본 액션을 **`[ ⚡ AI 스마트 일정 튜닝 ]`**(`openScheduleTuningModal('all')`)으로 전환하여 전체 일정 재배치, 교통 지연/기상 변수 대응을 안전하게 수행하도록 개선.
  - 빈 여행(`spots.length === 0`)에서는 최초 초안 생성(`modal-ai-trip`)을 유지하고, 필요 시 기존 일정을 재검토 후 새 초안을 작성할 수 있는 컨펌형 보조 버튼 제공.
- **버전 업데이트 기록 모달 (`modal-version-history`) Flexbox 축소 버그 척결**:
  - 직계 자식으로 배치되어 Flexbox flex-shrink에 의해 카드가 10~20px 납작한 띠로 찌그러지던 치명적 결함을 전용 스크롤 컨테이너(`overflow-y-auto min-h-0`) 및 `shrink-0`로 완전 해결.
  - 통일된 아카이벌 릴리즈 타임라인 컨셉으로 재구축.
- **버전 오도미터 순차 올림**:
  - `v1.6.6` $\rightarrow$ `v1.6.7`로 5대 코어 소스 동기화.

## [v1.6.6] - 2026-09-13
### 🗺️ 워크스페이스 상단 중복 기능 제거, 공유 버튼 글자 시인성 버그 완전 척결 및 모바일 UX 고도화
- **워크스페이스 상단 액션 바 중복 기능 제거**:
  - 플랜 3대 뷰(`companion-plan-nav`) 중 '지도·가이드' 탭과 동일한 화면을 호출하던 상단 액션 바의 인터랙티브 지도 버튼(`#ws-btn-header-map`)을 숨김(`hidden`) 처리하여 화면 공간을 절약하고 중복 동선을 깔끔하게 정리.
- **공유 버튼 글자 시인성 저하 원인 규명 및 완전 해결 (WCAG AAA 13.5:1)**:
  - **원인**: `css/companion.css`의 `:root[data-theme="light"] body .btn-gold * { color:#F7F5F0 !important; }` 규칙과 상단 바 오버라이드(`background: var(--surface) !important;`)가 충돌하여, 라이트 모드에서 흰색 카드 배경 위에 아이보리 흰색 폰트(`#F7F5F0`)가 강제 렌더링되던 문제.
  - **해결**: 공유 버튼 클래스를 `theme-card-subtle`로 전환하고, 폰트 색상을 명시적 `var(--ink)`(라이트 `#1E2B24` / 다크 `#EDEDED`)로 고정하여 라이트 모드 13.5:1, 다크 모드 11.8:1의 초고대비 가독성을 확립. 에메랄드 공유 노드 아이콘(`text-emerald-600`) 및 앰버 통계 파이차트 아이콘(`text-amber-500`)의 색채 생동감 회복.
  - **전역 점검**: 앱 내 모든 `.btn-gold` 및 버튼 대비 감사 완료(모달 CTA 버튼 등은 정상 초고대비 11:1 유지 확인).
- **모바일 여정 네비게이션 UX & 편의성 극대화**:
  - **가로 스크롤바 제거**: 거점 칩 리스트(`.companion-route`) 및 날짜 피커(`.companion-day-picker`)에서 Windows 브라우저의 투박한 회색 기본 스크롤바를 숨김(`scrollbar-width: none; -webkit-scrollbar: none;`) 처리하여 네이티브 앱 수준의 매끄러운 스와이프 인터랙션 완성.
  - **거점 칩 퀵 점프 & 포커스 링**: 거점 칩 터치 시 해당 도시 카드(`#companion-block-idx`)로 부드럽게 스크롤 이동(`scrollToPlanBlock`)하며 골드 포커스 링 애니메이션을 트리거하여 20일 이상의 장기 여정에서도 원하는 도시를 1초 만에 확인 가능.
  - **상단 바 수직 여백 최적화**: 모바일 뷰포트에서 액션 버튼 높이와 타이틀 크기를 정돈하여 첫 번째 일정 카드가 화면 상단에 빠르게 나타나도록 최적화.
- **버전 오도미터 순차 올림**:
  - `v1.6.5` $\rightarrow$ `v1.6.6`로 5대 코어 소스(`index.html`, `sw.js`, `tests/index-static.test.mjs`, `CHANGELOG.md`, `술술트래블신록.md`) 동기화.

## [v1.6.5] - 2026-09-13
### 🎨 책 읽는 빈티지 베어 마스코트 제미나이 워터마크 무결점 리터칭 및 앱 전역 아이콘/스플래시 쇄신
- **제미나이 AI 스파클(✦) 워터마크 무결점 디지털 리터칭**:
  - 새로 제공된 책 읽는 빈티지 베어 마스코트 일러스트(`media_1789250739939.jpg`) 우측 하단 두루마리 컬(curl) 부위에 위치하던 제미나이 AI 4각 스파클 워터마크를 완벽히 제거.
  - 좌측 대칭 두루마리 컬의 100% 무결점 원본 수채화 텍스처와 정밀 서브픽셀 정렬(Sub-pixel Shift Matching, $X=879, Y=906$)을 통해 만년필 브라운 외곽선과 수채화 물 번짐 그라디언트를 완전 복원하여 원본과 100% 분간 불가능한 고화질 마스터 이미지(`scratch/retouched_mascot_master.png`) 생성.
- **앱 및 PWA 전역 아이콘 12종 전면 쇄신**:
  - 리터칭된 고해상도 마스코트를 기반으로 고품질 바이큐빅 리샘플링을 적용하여 앱 헤더 마스코트(`icons/sulsul_bear_mascot.png`), PWA 512px/192px(`icon-512.png`, `icon-192.png`), Maskable 아이콘, Apple Touch Icon, Favicon 등 12종의 전체 브랜드 아이콘 자산을 일괄 쇄신.
- **버전 오도미터 순차 올림**:
  - `v1.6.4` $\rightarrow$ `v1.6.5`로 5대 코어 소스(`index.html`, `sw.js`, `tests/index-static.test.mjs`, `CHANGELOG.md`, `술술트래블신록.md`)를 동기화.

## [v1.6.4] - 2026-09-13
### 🧸 빈티지 베어 마스코트 & 필기체 영문 로고 탑재, 단일 라인 슬로건 최적화 및 앱 아이콘 전면 교체
- **빈티지 베어 마스코트 아이콘 및 필기체 영문 로고 탑재**:
  - 상단 앱바의 나침반 이모지(`🧭`)를 새로 제작된 고화질 아카이벌 저널 빈티지 베어 마스코트(`icons/sulsul_bear_mascot.png`)로 전면 교체.
  - 브랜드명을 클래식 캘리그라피 필기체 영문인 *“Sulsul Travel”* (`font-brand-script`, Google Fonts `Great Vibes` & `Dancing Script`)로 세련되게 렌더링하여 마스코트 일러스트 하단의 캘리그라피 서명과 완벽한 일체감 형성.
- **상단 슬로건 단일 라인 압축 & 모바일 여백 극대화**:
  - 3단 박스를 걷어내고 사용자 피드백에 맞춰 정갈한 단 한 줄의 에디토리얼 슬로건 라인(*“여행의 설렘이, 삶의 깊은 에세이로...”*)으로 슬림화하여, 모바일 환경에서 하단 필터 그룹 및 카드 목록의 가시성과 쾌적한 화면 비율을 확보.
- **앱 및 PWA 전역 아이콘 전면 교체**:
  - 새로 공유된 고해상도 수채화 빈티지 베어 일러스트를 기반으로 PWA 192px/512px, Maskable, Apple Touch Icon, Favicon 등 앱 전역 아이콘을 고품질 바이큐빅으로 리샘플링하여 일괄 쇄신.

## [v1.6.3] - 2026-09-13
### 📰 모던 에디토리얼 매거진 헤더 개편 & 앱 전역 타이포그래피 일관성 통일
- **모던 에디토리얼 매거진 헤더 레이아웃 신설**:
  - 구식의 중앙 정렬 반짝이 슬로건(✦“...”✦)을 완전히 걷어내고, 현대 프리미엄 여행 매거진 커버 스타일의 좌측 정렬 에디토리얼 헤더(`editorial-magazine-header`)로 전면 개편.
  - **Eyebrow / Category Label**: `YOUR TRAVEL NOTEBOOK` (대문자, 11px~12px, letter-spacing 0.08em, semi-bold, muted slate/sage `#6B7A70` / 다크 `#94A3B8`).
  - **Main Headline**: `여행의 설렘이,`<br>`삶의 깊은 에세이로.` (2줄 좌측 정렬, Pretendard Extrabold 800, 22px~26px, line-height 1.25, 딥 모던 슬레이트/포레스트 `#1E2B24` / 다크 `#EDEDED`, ✦/따옴표/물결표 일체 배제).
  - **Sub-copy**: `준비하는 설렘부터 오래 꺼내 볼 기억까지, 술술 트래블` (13px~14px, Pretendard Regular 400, 차분한 뉴트럴 그레이 `#64748B` / 다크 `#94A3B8`, mt-1.5).
  - **컨테이너 스타일링**: `px-5 pt-4 pb-5`, 둥근 테두리(`rounded-2xl`), 서피스 화이트(`bg-white dark:bg-[#16181d]`), 은은한 앰비언트 섀도우를 통한 완벽한 카드 일체감.
- **앱 전역 타이포그래피 일관성 통일 (혼잡한 글자톤 정리)**:
  - 상단 앱바 타이틀(`술술트래블`)과 여행 카드 제목(`스페인 여행`, `남미 4개국...`)에 적용되어 있던 `font-serif`를 전면 제거하고 현대적 산세리프(`Pretendard`, `font-extrabold`)로 일원화.
  - 배지/칩/날짜/버튼의 산세리프와 카드 제목의 세리프가 충돌하던 시각적 불협화음을 완전히 해소하여, 앱 전체의 글자톤을 깨끗하고 품격 있는 단일 타이포그래피 위계로 통일.

## [v1.6.2] - 2026-09-13
### ✒️ Archival Journal 프리미엄 디자인 시스템 & 브랜드 슬로건 에디토리얼 배너
- **브랜드 슬로건 배너 신설 및 헤더-필터 상단 여백 최적화**:
  - `Sulsul Travel` 헤더와 필터 그룹 사이 과도하게 벌어져 있던 수직 여백(`py-5 sm:py-6`)을 `pt-2 sm:pt-3`으로 정밀 압축.
  - 헤더 하단에 브랜드 슬로건 라인인 *“여행의 설렘이 당신 삶의 깊은 에세이로 남도록, 술술 트래블”* (`sulsul-slogan-bar`)을 기품 있는 에디토리얼 세리프 스타일로 신설하여 클래식 저널의 감성을 완성.
- **Archival Journal (고급 장서 & 클래식 트래블로그) 전면 디자인 시스템 확립**:
  - 저가형 고채도 그린/아웃도어 테크 톤을 완전 배제하고, 클래식 만년필과 최고급 호텔 문구류 감성의 세련된 컬러 토큰으로 전면 개편:
    - **라이트 모드**: 배경 웜 페이퍼 크림(`--bg: #F7F5F0`), 서피스 클린 아이보리 화이트(`--surface: #FFFFFF`), 섬세한 웜 보더(`--line: #E6E2D8`), 딥 세이지/빈티지 잉크 그린(`--accent: #2C3A2E`), 앤틱 브라스/뮤티드 골드(`--accent2: #C8A27A`), 딥 차콜 잉크 텍스트(`--ink: #1C1C1E`).
    - **다크 모드**: 배경 미드나잇 잉크 네이비(`--bg: #0F141C`), 서피스 딥 슬레이트(`--surface: #1C222D`), 샴페인 골드(`--accent: #D4AF37`), 소프트 세이지(`--accent2: #7E9A86`), 오프 화이트 텍스트(`--ink: #EDEDED`).
- **에디토리얼 서체 & 카드 액션 버튼 세련화**:
  - `Noto Serif KR` 구글 웹폰트를 도입하여 대제목, 여행 제목, 슬로건에 세련된 장서 스타일 세리프 서체(`font-serif tracking-tight`) 적용.
  - 여행 카드에 산만하게 튀던 파스텔 노랑 정사각 액션 버튼들을 미니멀 모노크롬 고스트 라인 아이콘(`w-8 h-8 rounded-xl bg-transparent hover:bg-black/5 dark:hover:bg-white/10 border border-[#e6e2d8] dark:border-stone-800`)으로 전면 교체.
  - 여행 카드에 4px~20px의 웜 앰비언트 레이어드 드롭 섀도우를 적용해 북 재킷 및 여권 아카이브 질감 극대화.

## [v1.6.1] - 2026-09-13
### 🗺️ 모바일 위성 지도 뷰포트 높이 복원 & 평생 통계 대시보드 섹션 배치 최적화
- **위성 지도 뷰포트 높이 붕괴 원인 분석 및 해결**:
  - `utilities.css`에 존재하지 않던 임의 Tailwind 유틸리티 클래스(`h-[270px]`, `max-h-[48vh]`)로 인해 Leaflet 부모 컨테이너가 `height: 0px`로 납작하게 붕괴되어 지도가 아예 렌더링되지 않던 문제 규명.
  - 전용 반응형 CSS (`#routemap-view-satellite`, `#routemap-leaflet-container`)를 정의하여 모바일(300px, 최대 48vh) 및 데스크톱(380~430px)에서 안정적인 높이 보장.
  - 탭 전환 시 다단계 `invalidateSize()`를 실행하여 순정 OpenStreetMap 타일이 즉각 선명하게 로딩되도록 최적화.
- **평생 여행 통계 대시보드 6대 섹션 재배치**:
  - 사용자 제안에 따라 모달 내 시각적 중요도와 스크롤 흐름을 고려하여 섹션 순서를 재정렬:
    1. **평생 여행 아카이브 요약 (6대 지표 그리드 & 인터랙티브 드릴다운)**
    2. **여정 진행 상태 분포 (세그먼트 프로그레스 바 & 범례)**
    3. **세계 및 대종단 비행 궤적 노선도 (`[지도 열기]` 바로가기 카드 - 상단 이동)**
    4. **방문 국가 아카이브 (국기 칩 & 방문 횟수)**
    5. **선호하는 여행 테마 및 컨셉 (태그 그리드)**
    6. **등록된 여정 한눈에 보기 (전체 비교 요약 테이블 - 하단 이동)**

## [v1.6.0] - 2026-09-13
### 📊 평생 여행 통계 드릴다운 대시보드 & 모바일 지도 뷰포트 전면 개선
- **통계 모달 상단 군더더기 서브 탭 제거 & 평생 통계 대시보드 일원화**:
  - `modal-analytics` 상단의 혼란스러웠던 `[평생 여행 발자취]` vs `[현재 여행 분석]` 듀얼 탭 스위처를 제거하고, 나의 모든 여정 누적 아카이브 & 통계 대시보드로 깔끔하게 단일화.
  - R-10 필수 DOM ID (`lifetime-analytics`, `top-analytics`)를 보존하여 하위 호환성 100% 유지.
- **6대 아카이브 요약 지표 인터랙티브 드릴다운 리스트 신설 (`stat-drilldown-container`)**:
  - `총 여정`: 등록된 전체 여행 목록(기간, 방문국/도시, 예산 집행 현황, 상태) 표시 및 터치 시 해당 워크스페이스 즉시 진입.
  - `방문 국가`: 방문한 모든 국가의 국기, 방문 횟수, 관련 여정 태그 표시 및 원클릭 노선도 연동.
  - `방문 도시`: 방문 도시별 소속 국가 및 방문 여정명 리스트 제공.
  - `여행 일수`: **어떤 여행에서 며칠을 보냈는지 체류 일수 순위 랭킹(1위~N위) 및 점유율(%) 프로그레스 바** 제공.
  - `누적 지출`: **어떤 여행에서 얼마나 썼는지 여정별 지출액 순위 랭킹 및 예산 소진율**, `[가계부 ➔]` 원클릭 진입 지원.
  - `기록 일기`: **어떤 여행에서 몇 편의 일기를 썼는지 여정별 기록 편수 및 작성된 일기 제목 목록**, `[다이어리 ➔]` 바로가기 지원.
- **노선도 모달(`modal-route-map`) 불필요한 인포그래픽 탭 제거 & 이전 통계 복귀 네비게이션**:
  - 과거 정적 샘플이었던 `[원본 가이드 인포그래픽]` 탭과 뷰어를 완전히 제거하여 `[관광 일러스트 노선도]`와 `[인터랙티브 위성 궤적]` 2대 동적 뷰로 정돈.
  - 통계 모달에서 노선도로 진입 시 `routeMapCallerModal`을 기억하여, 노선도 닫기(`✕` 또는 스크림) 시 이전 통계 화면으로 자동 복귀(통계 정보 초기화 방지).
  - 노선도 상단에 `[< 통계로 돌아가기]` 뒤로가기 버튼 제공.
- **모바일 지도 뷰포트 크기 및 터치 제어 전면 개선 (전체 지도창 일괄 적용)**:
  - 노선도 위성 궤적 지도: 모바일에서 화면 전체를 가리던 것을 `h-[270px] sm:h-[360px] md:h-[420px] max-h-[48vh]`로 적정 반응형 높이 제한하여 상하 스크롤 여백 확보 및 '터치 트랩' 완벽 해소.
  - 워크스페이스 내 `leaflet-route-map`: 모바일 `height: 280px;`, 데스크톱 `400px` 반응형 CSS 적용.
  - Carto 타일의 `API KEY REQUIRED` 워터마크를 제거하고 무제한 오픈 표준인 OpenStreetMap 공식 타일(`https://tile.openstreetmap.org/{z}/{x}/{y}.png`)로 전면 교체.
  - 모바일 터치 제어 안내 캡션 바(`🗺️ 두 손가락으로 지도 이동·확대 / 상하 여백을 터치하여 스크롤`) 제공.

## [v1.5.9] - 2026-09-13
### 🚀 허브 모바일 UX 4대 고도화 (시작 가이드 영구 닫기, 컴팩트 리스트 뷰, 카드 스와이프 액션·여정 복제, 통계 지도 연동)
- **상단 시작 가이드(PWA 배너) 영구 닫기(로컬스토리지) 및 설정 복원 연동**:
  - 기존 세션 스토리지 기반 닫기에서 `localStorage.setItem('st_hide_swb', '1')` 영구 보존으로 전환하여 새 탭 진입 시 불필요한 세로 공간(~65px) 낭비 완벽 차단.
  - 설정 모달(`modal-settings`) 내에 `[💡 시작 가이드 복원]` 바로가기 버튼을 신설하여 언제든 원클릭 복원 가능하도록 유기적 연결.
- **여행 카드 '컴팩트 리스트 뷰' 전면 개편 및 투톤 다크모드 완벽 지원**:
  - 검색창 우측 뷰 토글 버튼(`[격자 / 목록]`)의 목록 모드 카드 레이아웃을 전면 고도화.
  - 썸네일/이모지, D-day 뱃지, 여정명, 일정/일수, 국가/컨셉 태그, 슬림 예산 집행 바를 콤팩트하게 정돈하여 모바일 1화면에서 4~5개 여정을 한눈에 조망할 수 있는 최적의 정보 밀도 구현.
  - 투톤 테마(`dark:bg-[#16181d]`, `dark:border-stone-800`)를 완벽 적용하고 사용자 뷰 모드 설정을 `localStorage`에 자동 보존.
- **모바일 카드 스와이프 제스처 퀵 액션 서랍 & 여정 복제(`duplicateTrip`) 신설**:
  - 모바일 터치 스와이프(좌측 밀기) 제스처 엔진 탑재: 카드를 좌측으로 밀면 부드러운 스프링 애니메이션과 함께 **[ 📋 복제 ] [ 📄 PDF ] [ 🗑️ 삭제 ]** 3대 퀵 서랍 노출.
  - 클릭 한 번으로 기존 여행 일정을 사본으로 복제하는 `duplicateTrip` 신설 (Spot 및 Expense 고유 ID 자동 재생성으로 데이터 무결성 보장).
  - 탭/클릭 시에는 기존 워크스페이스 진입을 100% 보존하여 데스크톱 및 일반 모바일 터치 경험과의 완전한 하위 호환성 유지.
- **통계 모달 방문 국가 칩 ↔ 세계 및 대종단 비행 궤적 노선도 유기적 인터랙션 연동**:
  - 평생 통계 모달(`modal-analytics`) 내 방문 국가 칩(`[ 🇺🇸 미국 1회 ]`, `[ 🇪🇸 스페인 1회 ]` 등)을 클릭 시 전역 노선도(`modal-route-map`)로 즉시 점프.
  - 선택한 국가의 관련 여정과 방문 거점을 최상단으로 우선 정렬하고 하이라이트 배너를 자동 표시.
  - "등록된 여정 한눈에 보기" 비교표의 각 행 클릭 시 해당 여정 워크스페이스로 다이렉트 진입 지원.

## [v1.5.8] - 2026-09-13
### 📊 허브 헤더 정사각 액션 클러스터 통일, 2열 필터 압축 및 여정 비주얼 통계 대시보드 구축
- **헤더 우측 액션 클러스터 4개 정사각(Square) 규격 통일**:
  - 기존 앱 타이틀 옆에 애매하게 위치하던 버전 뱃지를 우측 액션 클러스터로 이동하여 `[v1.5.8]` 정사각 박스로 통일.
  - 전역 여정 통계 모달을 여는 `[📊 통계]` 버튼을 신설하여 설정(`[⚙️]`), 추가(`[+]`)와 동일한 `h-8 w-auto min-w-[32px] rounded-xl` 정사각 버튼 패밀리로 표준화.
- **불필요한 '등록된 여행 컬렉션' 헤더 행 완전 제거 및 필터 2열 최적화**:
  - 중복 생성 버튼과 타이틀이 포함되어 모바일 화면을 낭비하던 '등록된 여행 컬렉션' 헤더 행을 완전 제거.
  - 모바일 폭에 맞추어 필터를 `[ 🌎 국가 ▾ ]` 및 `[ 🏷️ 컨셉 ▾ ]` 2열(50%:50%)로 최적화하고, 정렬 드롭다운(`[ 최신순 ▾ ]`)을 검색창 우측으로 매끄럽게 통합.
  - 첫 화면에서 여행 카드가 즉각 노출되어 사용자의 탐색 편의성 극대화.
- **평생 여행 통계(`modal-analytics`) 비주얼 차트 & 표 대시보드 전면 구축**:
  - **여정 상태 세그먼트 바**: 준비 중(노랑), 여행 중(초록), 완료(보라) 비율을 한눈에 보는 컬러 게이지 및 범례 제공.
  - **방문 국가 칩 & 요약**: 총 방문 국가 수와 국기 이모지 기반 인터랙티브 국가 칩 리스트 제공.
  - **여정 컬렉션 비교 요약 테이블**: 각 여정별 여행명, 기간(박수), 방문지, 예산 대비 지출 집행률 프로그레스 바, 여정 상태를 정갈한 표 형태로 비교.
  - **인기 여행 테마 & 컨셉 그리드**: 등록된 여정들의 컨셉 태그별 빈도수를 시각적 뱃지로 집계 표현.

## [v1.5.7] - 2026-09-13
### 📱 허브 뷰 상단 여백 최적화(히어로 배너 제거) 및 정밀 필터 1줄 통합(국가·도시·컨셉 3컬럼화)
- **허브 뷰 상단 히어로 배너 제거 (수직 여백 ~140px 대폭 절약)**:
  - 모바일 화면에서 큰 영역을 차지하던 `YOUR TRAVEL NOTEBOOK / 여행은 끝나도 이야기는 계속...` 슬로건 영역을 제거.
  - 앱 첫 진입 즉시 여행 카드 컬렉션이 시야에 바로 들어오도록 모바일 화면 활용도 극대화.
- **정밀 필터 드롭다운 1줄 통합 (`[국가] [도시] [컨셉]` 3컬럼 그리드)**:
  - 기존 2줄(2x2 그리드)로 나뉘어 있던 필터를 1줄 3컬럼(`grid grid-cols-3`)으로 전면 재배치.
  - 모바일 폭(360px~390px)에 최적화되도록 기본 플레이스홀더를 `전체 국가` ➡️ `국가`, `전체 도시` ➡️ `도시`, `전체 컨셉` ➡️ `컨셉`으로 간결화.
- **정렬 드롭다운(`[최신 등록순 ▾]`) 목록 헤더 인라인 통합**:
  - 필터 박스에서 분리된 정렬 셀렉트를 하단 `등록된 여행 컬렉션` 섹션 헤더에 인라인으로 자연스럽게 배치.
  - 정렬 기능(`최신순`, `출발일순`, `예산순`)의 기능적 무결성을 100% 유지하면서 상단 필터 영역의 수직 높이를 ~40px 추가 절감.

## [v1.5.6] - 2026-09-12
### 💵 다통화 수입(Income) 지갑 미반영 및 지출 합산 버그 완치, 입금 지갑 스마트 분기 체계 구축
- **지갑 계산 엔진(`calculateTripWallets`) 수입(Income) 회계 처리 전면 정상화**:
  - 기존에 수입으로 기록한 항목이 지갑 수입으로 잡히지 않고 지출(`spent`)로 오합산되던 복식부기 결함을 완치.
  - 지갑별 `income` 집계 라인을 신설하여 `잔액 = 초기자금 + 수입 + 환전입금 - 환전출금 - 지출`의 실시간 다통화 가계부 수식 완성.
  - 지갑 카드 푸터에 `수입 +$100.00` 등 수입 발생 내역을 초록색으로 직관적 표기.
- **총 지출액 통계 지표에서 수입 항목 배제**:
  - 상단 대시보드 통계(`stat-ws-spent`), 메인 가계부 통계(`exp-total-spent`), PDF 리포트 등에서 수입 항목이 총 지출액에 합산되던 문제를 수정하여 실제 순수 지출만 정확히 집계.
- **수입 등록 시 [입금 지갑 / 수입 상세] 스마트 UI 및 외화 지갑 기본 선택 지원**:
  - 모달에서 '수입' 모드 선택 시 라벨을 '입금 지갑 / 수입 상세'로 자동 전환하고, 옵션을 `[USD 지갑] 잔액에 입금 (+충전)` 형태로 안내.
  - 외화(USD 등) 수입 시 한국 카드가 아닌 해당 외화 지갑(`wallet_curr`)으로 자동 기본 선택되어 사용자 혼선 원천 차단.
  - 지출/수입 내역 목록의 결제 뱃지를 `💵 USD 지갑 입금` / `🇰🇷 KRW 입금`으로 시인성 강화.
- **과거 외화 수입 내역 데이터 자동 치유(Auto-Healing)**:
  - 기존에 기본값 오류로 한국 카드(`wallet_krw`)로 저장되었던 외화 수입 내역을 로드 시 해당 외화 지갑(`wallet_curr`)으로 즉시 정상화.

## [v1.5.5] - 2026-09-12
### 🚀 지출 통화 보유통화 자동 한정, 모바일 전체화면 select 제거 및 원터치 칩·카드 UI 전면 개편
- **보유 통화(Active Currencies) 기반 지출 통화 자동 한정 1-터치 칩 바 (`#exp-form-curr-chips`)**:
  - 여행에서 실제 보유 중인 통화(예: KRW, USD 등 2~3개)만 자동 추출하여 모바일 원터치 칩으로 상단 금액란 아래에 제공.
  - 모바일 브라우저에서 화면 전체를 덮어버리는 투박한 OS 네이티브 select 라디오 창을 완전히 제거하고 터치 1번에 즉시 통화 전환.
  - 제3국 경유 등 새로운 외화 지출이 필요할 경우를 대비하여 `[+ 다른 통화]` 칩을 제공, 68개국 통화 검색 모달(`modal-add-currency`)과 양방향 연동.
- **출금 지갑 / 결제 상세 스마트 카드 칩 (`#exp-form-wallet-cards`) 개편**:
  - 모바일 전체화면 라디오 팝업을 유발하던 `exp-form-payment-source` 선택창을 터치형 카드 UI로 전환.
  - 각 지갑별 실시간 보유 잔액(예: ₩, $, €, ¥ 등)을 직관적으로 확인하며 원터치로 출금 지갑 지정 가능.
- **세부 일정 블록 편집 상태 4단 세그먼트 버튼(`plan-status-pill`) 전환**:
  - `modal-plan-block-edit`의 확정 상태 `<select>`를 `[초안] [검토 중] [확정] [완료]` 4대 세그먼트 버튼으로 전환하여 모바일 전체화면 select 팝업 0건 달성.
- **하위 호환성 및 DOM 안정성 보장**:
  - `exp-form-curr`, `exp-form-payment-source`, `plan-block-edit-status` 등 기존 select 엘리먼트를 DOM 내부에 `hidden`으로 유지하고 실시간 양방향 동기화하여 기존 자동화 테스트 및 AI 스캔 로직 무결점 보장.

## [v1.5.4] - 2026-09-12
### 🎯 가계부 탭 상시 활성화 버그 척결, 통화 삭제 안전 확인 팝업 & 3대 액션 바 개편
- **가계부 탭 상시 활성화(강제 하이라이트) CSS 버그 원천 척결**:
  - `companion.css`의 `#nav-tab-sync, #nav-tab-expenses` 전역 `!important` 배경/글자색 오버라이드 제거.
  - 큰 계획 등 타 메뉴 이용 중 가계부 탭이 비정상적으로 항상 활성 표시되던 문제를 완치하고, 실제 선택된 탭만 정확히 활성화되도록 정상화.
- **통화 삭제 시 실수 방지 전용 확인 팝업(`modal-confirm-delete`) 연동**:
  - 각 통화 카드의 휴지통(🗑️) 아이콘 터치 시 즉시 삭제되지 않고, 전용 안전 확인 모달 팝업을 띄워 사용자 재확인을 거치도록 강화.
  - 거래 내역 유무에 따라 맞춤 경고(기존 지출 유지 안내 등)를 제공하며 우발적 터치로 인한 지갑 증발 원천 차단.
  - `modal-confirm-delete`의 z-index(90) 및 라이트 모드 고대비 스타일(`btn-surface`)을 보강하여 모달 겹침과 시인성 문제 완벽 해결.
- **예산 편집창 하단 3대 액션 바([+ 통화 추가], [✕ 취소], [✓ 저장]) 정돈**:
  - 각 통화 카드에 개별 휴지통이 배치됨에 따라 하단에 중복되었던 '통화 삭제' 버튼을 제거.
  - 모바일 실기기 가로폭에 최적화된 3분할 그리드로 추가/취소/저장 액션을 직관적으로 재배치.

## [v1.5.3] - 2026-09-12
### 💰 가계부 초기 자산·예산 편집창 고도화: 통화 추가/삭제, 기준통화 단일 지정 & 라이트 모드 시인성 완치
- **기준 통화(Base Currency) 단일 라디오/체크 지정 체계 구축**:
  - 각 통화 카드별 단일 라디오 버튼을 제공하여 하나의 통화만 기준 통화(👑)로 지정 가능.
  - 기준 통화 변경 시 상단의 '설정된 초기 총 자산'과 '직접 지정할 총 예산'이 선택된 기준 통화 단위(₩, $, €, ¥ 등)로 실시간 재계산 및 연동.
  - 가계부 메인 화면 지표(총 예산, 현재 총 지출액, 남은 총 자산)와 대시보드 상단 통계가 여행 기준 통화 단위로 통일 표기되도록 전면 개선.
- **통화별 개별 삭제(휴지통 🗑️) 및 하단 통화 삭제 기능 탑재**:
  - 각 통화 카드 우측에 개별 삭제(🗑️) 버튼을 배치하여 불필요한 통화를 터치 한 번으로 즉시 정리 가능.
  - 하단 액션 바에도 `[🗑️ 통화 삭제]` 버튼을 배치하여 다통화 지갑 정리 편의성 극대화.
  - 안전 가드 적용: 여행의 '기준 통화'는 삭제 불가(🔒) 잠금 처리하며, 거래 내역이 이미 존재하는 통화는 삭제 전 확인 경고 팝업 제공.
- **상단 링크 제거 및 하단 4대 액션 바(추가/삭제/닫기/저장) 재구성**:
  - 기존 상단에 노출되던 파란색 `+ 새 통화 추가` 텍스트를 완전히 제거하여 시각적 군더더기 해소.
  - 하단을 `[+ 통화 추가]`, `[🗑️ 통화 삭제]`, `[✕ 닫기]`, `[💾 설정 저장 및 적용]` 4개 버튼의 2x2/4열 반응형 그리드로 정돈.
- **라이트 모드 하단 닫기/취소 버튼 시인성 결함(검은 사각형 뭉개짐) 완벽 해결**:
  - 라이트 모드에서 텍스트 색상이 ink(#1c1917)로 강제 치환되면서 어두운 버튼 배경과 겹쳐 글씨가 전혀 보이지 않던 버그를 고대비(WCAG AAA 7:1+) 테마 분리로 원천 해결.
- **여행 추가(`modal-create-trip`)부터 전 시스템 유기적 연동**:
  - 68개 전세계 통화 전체를 여행 생성 시 기준 통화로 직접 선택 가능하도록 `trip-form-curr` 셀렉트 옵션 전수 연동.
  - 새 여행 생성 시 지정한 기준 통화와 초기 자산이 지갑과 100% 정합 동기화.

## [v1.5.2] - 2026-09-12
### 💰 여행 가계부 UI 최적화: 아르헨 MEP 제거, 초기자금·총예산 완벽 일원화 & 전세계 통화 원터치 선택 모달 구축
- **가계부 메인 헤더 [🇦🇷 아르헨 MEP] 토글 스위치 제거 및 환율 관리 모달 이전**:
  - 메인 화면 가계부 상단에서 사용자 혼선을 유발하던 `[ 🇦🇷 아르헨 MEP ]` 토글 스위치를 완전히 제거하여 깨끗하고 직관적인 가계부 지표 뷰 제공.
  - 게이트키퍼(R-6, R-10: `chk-mep-rate`) 불변식을 100% 보존하기 위해, 해당 기능은 상단 환율 관리 모달(`modal-rates-manager`) 내 전용 고급 설정 카드로 이동 배치.
- **초기 현금 및 총 예산 설정 전용 모달 (`modal-initial-funds`) 구축**:
  - 기존의 단일 외화 텍스트 `prompt()`를 전격 폐지하고 바텀시트 전용 모달 신설.
  - 활성화된 통화별(KRW, USD, EUR, JPY 등) 보유 현금/자금을 실시간 환율과 함께 편리하게 입력.
  - 통화별 원화 환산액과 초기 총 자산이 실시간으로 합산 계산되며, `[초기 총 자산을 여행 총 예산으로 자동 적용]` 기본 옵션을 통해 첫 화면의 `총 예산`과 `남은 총 자산`이 완벽하게 일치하도록 일원화.
  - 메인 화면의 `[예산 변경]` 및 `[초기 현금·예산 설정]` 버튼 모두 이 통합 모달로 단일 연동.
- **전세계 68개국 여행 통화 지원 및 타이핑 없는 원터치 선택 모달 (`modal-add-currency`) 탑재**:
  - 기존 19개 한정 텍스트 타이핑 `prompt()`를 전면 퇴출.
  - 아시아, 유럽, 아메리카, 오세아니아, 중동/아프리카 대륙별 68개국 이상의 글로벌 여행 통화 레지스트리 구축.
  - 국문명(유로, 달러, 엔, 바트, 프랑 등), 영문 코드(EUR, USD, THB 등), 국가명(일본, 태국, 베트남 등) 실시간 검색 및 대륙별 필터 탭 제공.
  - 원하는 통화 카드를 터치하기만 하면 즉시 가계부 지갑이 생성되고 모달이 닫히는 원터치 UX 달성.
  - 초기 자금 설정 모달에서도 `[+ 새 통화 추가]`로 다이렉트 호출되어 신규 통화 추가 및 초기 자금 입력을 한 호흡으로 진행 가능.
- **실시간 환율 갱신 연동 & 환율 관리자 편의성 향상**:
  - 68개 전세계 통화가 `open.er-api.com` 실시간 API와 자동 연동되어 환율 갱신 지원.
  - 통화별 맞춤 환율 관리자(`modal-rates-manager`)에서 현재 여행에서 사용 중인 활성 통화가 최상단에 우선 정렬되도록 개선.

## [v1.5.1] - 2026-09-12
### 📱 모바일 화면 배치 깨짐(오버플로/좌측 잘림) 완벽 해결 및 여행 가계부 디자인·색감 전면 고급화
- **모바일 360px~430px 제로 오버플로(Zero-Overflow) 반응형 레이아웃 구축**:
  - `exp-form-amount` 금액 입력부 flex 컨테이너에 `min-w-0`를 적용하여 브라우저 기본 240px 너비 강제 고정 결함을 근절.
  - 우측 통화 셀렉트(`exp-form-curr`)를 `shrink-0 w-24 sm:w-28`로 안정화하여 360px 초소형 화면에서도 화면 안쪽 40px 안전 마진 내 100% 렌더링 보장.
  - 모달 컨테이너 `.sheet-box`에 `box-sizing: border-box; max-width: 100vw; overflow-x: hidden;` 가드를 적용하여 바텀 시트 좌측 타이틀('지출 기록 추가' $\rightarrow$ 'ㅣ출 기록 추가') 잘림 및 가로 스크롤 완전 해결.
  - 카테고리 10종 그리드를 `grid-cols-5 gap-y-3.5 gap-x-1 sm:gap-x-2`와 반응형 원형(모바일 44px, 데스크톱 48px)으로 배치하여 360px 기기에서도 완벽한 균등 정렬 구현.
- **술술트래블 시그니처 샴페인 골드 & 웜 린넨/옵시디언 럭셔리 에디토리얼 테마 전면 리디자인**:
  - **카테고리 원형 아이콘 (`.exp-cat-circle`) 테마 적응형 리디자인**:
    - 라이트 모드: 투박한 검은색 구멍을 제거하고 은은한 웜 샌드 아이보리 디스크(`background: #f8f6f0; border: 1.5px solid #e5e0d4`)로 전환, 선택 시 화사한 샴페인 골드 & 앰버 그라디언트 링(`linear-gradient(135deg, #fef3c7, #fde68a)`) 및 앰버 라벨(`#92400e`) 부각.
    - 다크 모드: 반투명 옵시디언 글래스 디스크 및 일렉트릭 샴페인 골드 글로우 링 적용.
  - **금액 & 통화 핀테크 럭셔리 카드 (`.exp-amount-card`)**:
    - 라이트 모드: 따뜻한 린넨 텍스처 그라디언트와 테두리 없는 대형 타이포그래피, 화이트 필 셀렉트 박스, 앰버 환율 배지(`≈ ₩0`).
    - 다크 모드: 딥 미드나이트 티타늄 그라디언트와 골드 환율 배지.
  - **애플/노션 스타일 소프트 세그먼트 컨트롤 (`.exp-pill-tray`, `.exp-pill-btn`)**:
    - `[카드 | 현금]`, `[지출 | 수입]`, `[간편입력 | 상세입력]`, `[지출구분 | 카테고리 | 수지]` 토글을 트레이 위에서 떠오르는 입체 화이트/네이비 카드로 현대화.
  - **트래블 컨시어지 AI 스캔 배너 (`.exp-scan-banner`)**:
    - 이질적이던 사이언 그린 대신 샴페인 골드 톤과 골드 스캔 버튼으로 우아한 여행 비서 느낌 연출.
  - **시맨틱 텍스트 & 인풋 클래스 (`.exp-heading`, `.exp-subtext`, `.exp-input`)**:
    - 라이트 모드(`--ink: #111827`, `--ink2: #374151`)와 다크 모드(`--ink: #ededed`, `--ink2: #a1a1aa`)에서 완벽한 가독성 보장.

## [v1.5.0] - 2026-09-12
### 📊 고도화된 여행 가계부(Travel Expense) UI/UX 전면 개편 & 통계 대시보드 구축
- **직관적인 다중 통화 지출 입력 인터페이스 (`#modal-expense`) 개편**:
  - `[간편입력]` (금액, 통화, 결제수단 카드/현금, 카테고리 1~2초 초고속 기록) vs `[상세입력]` (상세 메모, 결제 시간, 복수 사진 첨부) 상단 탭 분리 지원.
  - 상단 대형 결제 금액 헤더(`-15 USD ▼`) 및 실시간 인라인 원화(KRW) 환산 예상액(`≈ ₩20,177`) 자동 미리보기 제공.
  - 상단 듀얼 세그먼트 토글 탑재: `[💳 카드 | 💵 현금]` 결제수단 토글 및 `[🔴 지출 | 🟢 수입]` 거래구분 토글 지원.
  - 10대 시각적 원형 컬러 아이콘 카테고리 그리드(식사, 간식, 술, 음료, 숙소, 교통, 렌터카, 관광, 쇼핑, 기타) 완비.
- **미디어 첨부 및 대표 사진 지정 UX 탑재**:
  - 지출 등록 시 영수증, 음식, 현장 사진 복수 첨부 지원 (Canvas 최대 800px WebP/JPEG 자동 압축 저장).
  - 첨부 사진에 `[대표사진]` 배지 자동 부여 및 원터치 대표 사진 변경 기능 지원.
  - 지출 목록 카드(`renderExpensesList`)에 텍스트뿐만 아니라 52x52 대표 사진 썸네일 노출로 지출 기억 복기 지원.
- **Vision AI 기반 영수증/티켓 자동 입력 (Smart Scan) 연동 고도화**:
  - Gemini Vision AI OCR 판독 완료 시 상호명, 금액, 통화, 카테고리, 일자 자동 Pre-fill 및 시각적 하이라이트(그린 링) 효과 부여.
  - 스캔한 영수증 이미지를 지출 건의 대표 사진으로 100% 자동 첨부.
- **인터랙티브 시각화 통계 대시보드 (`#modal-expense-analytics`) 신설**:
  - 상단 총 지출 금액 볼드 노출 (`1,280,000 KRW`) 및 지출/수입 총 건수 요약 배너.
  - 순수 SVG 기반 인터랙티브 도넛 차트 렌더러 탑재 (중앙 지표: `지출 구분 85:15`, `카테고리 5가지` 등 터치 시 세부 확인).
  - 3대 분석 탭 완비: `[지출 구분]` (카드 vs 현금 비율), `[지출 카테고리]` (카테고리별 랭킹 및 점유율 %), `[지출 및 수입 구분]` (수지 현황 및 순지출).

## [v1.4.9] - 2026-09-11
### 💱 실시간 환율 갱신(Live FX Rate Refresh) & 통화별 맞춤 환율 관리 시스템 구축
- **원클릭 실시간 글로벌 시장 환율 갱신 엔진 (`open.er-api.com` API)**:
  - 가계부 헤더의 `[🔄 환율 갱신]` 버튼 클릭 시 18개국 전 세계 주요 통화의 최신 환율을 실시간으로 가져와 지갑 원화 환산 가치와 남은 총 자산을 즉시 동적 재계산.
  - 네트워크 단절이나 API 장애 상황에서도 앱이 중단되지 않고 로컬 캐시 환율 또는 내장 기본 환율로 안전하게 보호되는 그레이스풀 폴백(Graceful Fallback) 탑재.
- **마지막 갱신 시각 및 실시간 상태 안내 UI (`#exp-rates-timestamp`)**:
  - 가계부 헤더에 현재 적용 중인 환율 상태(기본 환율, 실시간 갱신 일시, 맞춤 설정 여부)를 직관적인 배지와 애니메이션으로 시각화.
- **통화별 맞춤 환율 관리 모달 (`#modal-rates-manager`) 신설**:
  - 여행자가 은행에서 주거래 우대 환율로 환전했거나 현지 사설 환전소 환율을 적용하고 싶을 때 직접 원하는 환율을 입력·저장할 수 있는 맞춤 관리 모달 제공.
  - 환율 산출 우선순위 계층(1순위: 아르헨티나 MEP 우대, 2순위: 사용자 맞춤 직접입력, 3순위: 실시간 API, 4순위: 기본 내장 환율)을 엄격히 준수.
- **환전 모달 실시간 환율 원터치 동기화 (`syncExchangeModalWithLiveRate`)**:
  - 환전 등록(`modal-exchange`) 화면에서 `[🔄 실시간 환율]` 버튼을 통해 현재 시장 기준 환율을 즉시 불러와 적용.

## [v1.4.8] - 2026-09-11
### 💱 여행 다통화 지갑(Multi-Currency Wallet) 및 유기적 환전·결제 가계부 관리 시스템 구축
- **다통화 지갑(Multi-Currency Wallet) 실시간 잔액 엔진 구축**:
  - 여행 중 원화(KRW), 달러(USD), 유로(EUR), 엔화(JPY), 위안(CNY) 등 다중 통화를 동시에 관리할 수 있는 통화별 지갑 시스템 구현.
  - 각 통화별 보유 잔액, 초기 자금, 환전 입출금, 지출 차감액을 실시간 동적 계산하여 데이터 왜곡 없이 완벽한 회계 정합성 보장.
  - 320px 모바일 완벽 수납 반응형 통화별 지갑 카드 그리드(`#exp-wallets-container`) 렌더링.
- **유기적 환전(Currency Exchange) 관리 모달(`modal-exchange`) 신설**:
  - 출금 통화(보내는 지갑)와 입금 통화(받는 지갑)를 선택하고 금액과 적용 환율을 입력하면 실시간으로 원화가 줄고 외화가 늘어나는 유기적 환전 엔진 구축.
  - 환전은 소비가 아닌 '자산 형태 전환'으로 취급되어 총 지출액을 왜곡하지 않고 총 여행 자산을 원형 보존.
  - 환전 취소/삭제 시 출금 통화와 입금 통화 잔액이 원상 복구되는 안전 롤백 메커니즘 탑재.
- **현지 지출 시 결제 수단/출금 지갑 스마트 연동(`modal-expense`)**:
  - 결제 통화 선택 시 `[현지 외화 지갑 잔액 차감]` vs `[한국 카드/원화(KRW) 결제 차감]` vs `[단순 기록(미차감)]` 선택 옵션 자동 연계.
  - 외화로 식사를 하더라도 한국 신용카드로 결제했으면 원화 통장에서 차감되고, 환전해 둔 외화 현금/트래블로그 잔액으로 결제했으면 외화 지갑 잔액에서 차감.
  - 지갑 잔액 부족 시 경고 안내 및 차감 후 잔액 실시간 프리뷰 배너 제공.
- **통화 간편 추가 & 출국 전 초기 외화 현금 자금 설정**:
  - 가계부 내 `[+ 통화 추가]`(`openAddCurrencyPrompt`)를 통해 18개국 통화 중 원하는 통화를 1초 만에 여행 지갑으로 활성화.
  - `[⚙️ 초기 현금 설정]`(`openAdjustInitialBalanceModal`)을 통해 여행 출발 전 이미 보유하고 있던 외화 현금을 손쉽게 초기 잔액으로 등록.

## [v1.4.7] - 2026-09-11
### 💳 여행 가계부 1급 탭 복원 및 다차원 자연 지출 업데이트 구축
- **메인 네비게이션 바(`companion-main-nav`) 5대 탭(가계부) 전격 복원**:
  - 기존 v1.3.0 개편 시 보조 메뉴로 축소되었던 `가계부`(`nav-tab-expenses`)를 1급 메인 탭(`큰 계획 · 오늘 · 가계부 · 기록 · 준비`)으로 전격 복원.
  - 320px~430px 초소형 모바일 화면에서도 `min-w-0 flex-1`, 52px 터치 타깃, 슬림 여백을 적용하여 5개 탭이 가로 스크롤이나 요소 겹침 없이 100% 완벽히 균등 배치되도록 최적화.
- **술술 통계 대시보드(`modal-analytics`) 즉시 연동 및 액션 버튼 신설**:
  - 통계 대시보드 내 `총 지출 / 목표 예산` 카드 터치 시 모달이 닫히며 즉시 가계부 탭으로 직행하는 상호작용(`closeModal; switchTab('expenses')`) 및 `[💳 가계부 바로가기 ➔]` 시각 힌트 제공.
  - 모달 하단 액션 바에 `[💳 가계부 관리]` 버튼을 신설하여 통계를 보며 곧바로 가계부로 전환 가능.
- **현장 "오늘"(`today`) 화면 1초 퀵 지출 버튼 탑재**:
  - `renderCompanionToday()`의 상단 및 `NEXT STOP` 액션 바에 `[💳 지출 기록]`(`openAddExpenseModal()`) 버튼을 추가하여 여행 중 커피/식사/교통비 결제 시 화면 이탈 없이 현장에서 즉시 1초 만에 지출 기록 가능.
- **가계부 탭 내 목표 예산 퀵 변경 & 전 세계 18개국 통화 자동 매칭**:
  - 가계부 화면 상단 `총 예산` 카드에 `[✏️ 예산 변경]`(`openEditBudgetPrompt`) 버튼을 탑재하여 전체 여행 설정을 열지 않고도 목표 예산을 즉시 수정 및 실시간 자동 반영.
  - 여행지 국가(스페인 $\rightarrow$ EUR, 윈난 $\rightarrow$ CNY, 남미 $\rightarrow$ USD 등)를 자동 감지하여 지출 등록 폼에 기본 결제 통화로 자동 매칭.
  - EUR, USD, JPY, CNY, GBP, CHF, ARS(MEP 우대 환율 연동), PEN, BRL, VND, THB 등 전 세계 주요 18개국 통화 실시간 원화 환산 딕셔너리 완비.

## [v1.4.6] - 2026-09-11
### 🤖 AI 일정 생성 타임아웃 확장 · JSON 모드 적용 및 스마트 로컬 엔진 폴백
- **Gemini AI 일정 생성 타임아웃 12초 하드 컷 중단 결함 완벽 해결**:
  - 기존 `callGeminiApiWithFallback`에 고정된 12초 타임아웃으로 인해, 다일정(5~22일 등) 일정 생성 시 API 응답 소요 시간(20~35초)을 견디지 못하고 3개 모델(`gemini-3.1-flash-lite`, `gemini-3.5-flash-lite`, `gemini-3.5-flash`)이 모두 `AbortError`로 중단되던 결함을 근절.
  - 생성 작업(`generateAiDraftPayload`) 전용으로 모델당 타임아웃을 30초(`timeoutMs: 30000`), 오케스트레이터 제한을 65초(`orchestratorTimeoutMs: 65000`)로 적응형 확장.
- **네이티브 JSON 모드(`response_mime_type: "application/json"`) 탑재**:
  - Gemini API 호출 시 `generationConfig`에 `response_mime_type: "application/json"`을 전달하여 모델이 순수 JSON만 반환하도록 강제.
  - 마크다운 코드 블록(```json ... ```) 및 후행 쉼표(trailing comma) 정돈을 지원하는 탄력적 JSON 파서(`parseJsonBlock`) 구축.
- **장기 여행 프롬프트 앵커 스팟 밀도 최적화 & 스팟 분 단위 자동 정규화**:
  - 8일 이상 장기 여행(예: 남미 22일 대종단) 시 하루 4~6개의 핵심 앵커 스팟으로 기획 밀도를 유연하게 조율하여 토큰 낭비 및 출력 단절을 예방.
  - AI가 `:15`, `:45` 등 비표준 분으로 응답하더라도 기각하지 않고 30분 단위(`:00`, `:30`)로 자동 반올림 정규화(`normalizeAiDraftDays`)하여 유효한 초안으로 보존.
- **무결점 스마트 로컬 엔진 자동 폴백(Smart Local Engine Fallback) 구축**:
  - API 키 유효성/할당량 초과, 타임아웃, 오프라인 네트워크 장애 등 어떠한 실패 환경에서도 사용자가 빈 화면이나 에러 토스트로 방치되지 않도록 즉시 내장 DKP 골든 코스 및 30분 일정 엔진(`generateAutoSpotsForTrip`)으로 무감청 전환.
  - AI 초안 검토 모달에 `스마트 로컬 추천 코스` 배너를 친절하게 안내하고 [일정 적용하기] 시 전체 일정이 100% 정상 저장되도록 보장.

## [v1.4.5] - 2026-09-11
### 📱 모바일 '+ 추가' 여행 생성창 가로 흔들림(Wobble) 근절 & 반응형 UI/UX 최적화
- **모바일 '+ 추가' 여행 생성 모달 가로 흔들림(Wobble/Jitter) 원천 박멸**:
  - 모바일 뷰포트(360px~390px)에서 '+ 추가'(`modal-create-trip`) 창 내부 스크롤 시 화면이 좌우로 미끄러지고 흔들리던 결함을 완벽 근절.
  - `.sheet-container .sheet-box.sheet-scroll-layout`, `#modal-create-trip .sheet-box`에 `overflow-x: hidden !important;`, `width: 100% !important;`, `max-width: min(680px, 100vw) !important;`, `box-sizing: border-box !important;` 격리 적용.
  - 모달 내부 스크롤 컨테이너(`.sheet-scroll-body`, `#modal-create-trip-scroll-body`)에 `overflow-x: hidden !important;`, `overscroll-behavior-x: none !important;`를 부여하여 대각선 스와이프에 의한 좌우 출렁임 완전 차단.
- **소도시 직접 추가 행 Flex 오버플로우 근절 & 콤팩트 규격화**:
  - 소도시 직접 추가 행의 `<input>`에 기본 너비 팽창을 방지하는 `min-w-0 flex-1 w-full` 수납 규칙 적용.
  - 모바일 환경에서 인풋 폰트 및 높이 강제 확장 현상을 보정하는 모달 전용 콤팩트 CSS 규칙(`min-height: 38px !important; font-size: 14px !important;`) 적용.
  - 플레이스홀더를 간결한 `"목록 외 소도시/근교 (예: 론다)"`로 최적화하여 360px 디바이스 가용 폭 내에 `[입력창] + [+ 도시 추가]` 버튼이 우측 잘림 없이 완벽 수납되도록 개선 (63px 오버플로우 $\rightarrow$ 0px 소멸).
- **목적지 보드 카드 및 헤더/배너 반응형 패딩 최적화**:
  - 모바일 3중 중첩 패딩(40px+28px+24px)을 12px(`0.75rem`)로 슬림화하여 360px 화면 기준 유효 작업 너비를 268px에서 336px(+68px, 25%↑)로 쾌적하게 확장.
  - 목적지 보드 카드(`#destination-board-cards`) 및 시차 안내 배너(`#trip-form-tz-banner`)에 `w-full max-w-full overflow-hidden`과 `flex-col sm:flex-row gap-1`을 적용하여 140px 오버플로우 원천 해소.
  - 대륙 탭 래퍼 및 통화/예산 행에 `truncate min-w-0`을 적용하여 가로 스크롤 발생 0건(`sBodyHasHScroll: false`) 달성.

## [v1.4.4] - 2026-09-11
### 🌏 국가 필터 내 도시 노출 결함 근절 & 지명 자가 치유(Self-Healing) 엔진 탑재
- **국가 필터 드롭다운 내 도시/성 오노출 결함 근절**:
  - 모바일 국가 선택 시트(`hub-filter-country`)에 국가가 아닌 도시/성 단위 지명(`다리`, `리장 (CNY)`, `샹그리아`, `운남 (CNY)`, `중국 연태 (CNY)`, `칭다오` 등)이 별도 국가로 노출되던 문제를 근본적으로 해결.
  - `updateHubFilterDropdowns()`가 오직 정규화된 표준 국가명(`COUNTRY_DATABASE`의 `canonicalName`)만 수집하도록 개편하여 도시가 국가 목록에 오염되는 현상을 원천 차단.
- **표준 국가 변환 엔진 (`resolveCanonicalCountry`) 및 도시 DB 대폭 확충**:
  - 임의의 지명/도시명/복합지명(`중국 연태`, `리장`, `다리`, `운남`, `칭다오` 등)이 입력되어도 상위 표준 국가(`중국`)와 소속 도시(`연태`, `리장` 등)를 정확히 분리·해석하는 전용 엔진 구현.
  - 중국 항목에 `다리`, `따리`, `리장`, `샹그릴라`, `샹그리아`, `운남`, `윈난`, `칭다오`, `청도`, `연태`, `옌타이`, `호도협`, `석림` 등 30여 개 대표 여행지를 전수 보강하고, 일본/베트남/미국/유럽 주요 도시 별칭 확충.
- **여행 데이터 자동 자가 치유(Self-Healing Migration) 탑재**:
  - 앱 초기화(`initApp()`) 시 사용자의 기존 로컬 스토리지 데이터를 전수 순회하여 `trip.countries` 내 도시/성 지명을 표준 국가로 승격하고 원래 도시는 `trip.cities`로 안전하게 보존·이전. 사용자의 기존 데이터가 즉시 깨끗하게 정상화됨.
- **허브 필터·카드 뱃지·통계 카운트 정합성 완벽 정상화**:
  - `renderTripCards()`에서 국가 필터(`중국`) 선택 시 소속 도시 여행이 누락 없이 100% 매칭되도록 보정.
  - 여행 카드에 `[🇨🇳 중국]`(국가 뱃지)과 `[📍리장]`(도시 뱃지)이 명확히 구분 표시되도록 분리하여 도시명 중복 및 국기 부조리 해소.
  - 워크스페이스 상단 및 통계 대시보드에서 `1개국 3도시`로 정확하게 집계되도록 보정.

## [v1.4.3] - 2026-09-11
### 🏷️ 모바일 헤더 버전 뱃지 상시 노출 복원 & 릴리즈 히스토리 최신화
- **모바일 헤더 버전 뱃지 상시 노출 복원**:
  - `css/companion.css`의 모바일 미디어쿼리(`@media (max-width: 767px)`)에서 `#app-ver-badge`가 `display: none`으로 숨겨져 사용자가 앱 버전 반영 여부를 알 수 없던 문제를 해결.
  - `#app-ver-badge`를 `display: inline-flex !important`로 지정하여 스마트폰 화면에서도 'Sulsul Travel' 브랜드 옆에 버전 뱃지가 항상 선명하게 표시되고, 클릭 시 버전 히스토리 모달이 즉시 열리도록 복원.
- **버전 릴리즈 히스토리 뷰어 최신화**:
  - `modal-version-history`에 누락되었던 `v1.4.3`, `v1.4.2`, `v1.4.1` 최신 릴리즈 카드를 전격 추가하고 모달 푸터 엔진 버전을 `v1.4.3`으로 갱신.
  - 사용자가 버전 뱃지나 설정 모달을 통해 모든 업데이트 내역을 한눈에 확인할 수 있도록 정보 투명성 확보.

## [v1.4.2] - 2026-09-11
### 🧹 상단 헤더 불필요 아이콘 완전 정돈 · 모바일 모달 흔들림 원천 박멸 · 여행 추가창 클린 선택기 고도화
- **상단 헤더 불필요/깨짐 아이콘 전면 제거 및 슬림 미니멀 정돈**:
  - 모바일 환경에서 텍스트 없이 빈 초록 사각형 박스로 깨져 보이던 `#ai-status-indicator`를 상단 헤더에서 완전히 제거하고, 환경설정 모달의 AI 탭(`panel-settings-ai`) 내부로 깔끔히 이전.
  - 상단 헤더의 불필요한 AI 비서(요술봉) 버튼을 정리하여 좌측 [Sulsul Travel 브랜드], 우측 [⚙️ 설정], [+ 추가] 2대 핵심 액션만 남겨 모바일 가로 공간 및 시각적 안정감 극대화.
- **모바일 환경설정 모달(AI·동기화 탭) 및 여행 추가창 흔들림(Jitter) 원천 차단**:
  - `css/companion.css`의 모바일 미디어쿼리(`@media (max-width: 767px)`) 내 `.sheet-scroll-layout`, `#modal-settings .sheet-box`, `#modal-create-trip .sheet-box`에 고정 높이 락(`height: min(86dvh, ...) !important; overflow: hidden !important;`)과 독립 스크롤 바디(`min-height: 0 !important; overflow-y: auto !important;`)를 강제 주입.
  - 탭 전환(`화면·테마` ↔ `AI·동기화`) 및 아코디언 토글 시 모달 박스 전체가 들썩거리던 레이아웃 변형을 100% 제거.
- **새 여행 추가창 클린 목적지 선택기 개선**:
  - 창 오픈 시 특정 국가(스페인)가 자동 강제 선택되던 프리셋을 제거하여 깨끗한 상태에서 원하는 국가를 선택하도록 개선.
  - 국가 선택 시 대표 도시 자동 선택을 배제하고, 사용자가 실제 방문할 도시를 순서대로 클릭하여 `①`, `②`, `③` 순번 뱃지를 붙이도록 직관성 강화.
  - 폼을 수정하지 않고 닫을 때 불필요하게 뜨던 이탈 경고 팝업 차단.

## [v1.4.1] - 2026-09-11
### 🌍 전 세계 국가·도시 스마트 필터 & 복수 선택 보드 탑재 · 설정창 흔들림 완벽 해소 · 새 여행 등록창 UI/UX 전면 개편
- **환경설정 모달(AI·동기화 탭) 화면 흔들림(Jitter) 100% 완전 박멸**:
  - `.sheet-scroll-layout` 표준 3단 아키텍처 적용 (`sheet-sticky-header` 고정 + `sheet-scroll-body` 독립 스크롤 `min-height: 0` + 모바일 안정 높이 락 `height: min(86dvh, ...)` + `scrollbar-gutter: stable` + `overscroll-behavior-y: contain` + `touch-action: pan-y`).
  - 아코디언 토글, 탭 전환, 터치 스크롤 시 화면 전체가 출렁이거나 덜컹거리던 레이아웃 스래싱(Layout Thrashing)을 완벽 차단.
- **새 여행 등록창(`modal-create-trip`) UI/UX 전면 개편**:
  - `.sheet-scroll-layout` 적용으로 상단 헤더와 하단 `[새 여행 등록하기]` 버튼을 뷰포트에 상시 고정.
  - 끝없이 길었던 단일 스크롤 입력을 `어디로 떠나시나요?(목적지·도시)`, `언제 떠나시나요?(일정·시간)`, `어떤 여행을 원하시나요?(스타일·AI설계)` 3대 감성 카드 섹션으로 정갈하게 분리.
- **전 세계 국가·도시 스마트 필터 & 국가별 방문 도시 복수 선택 시스템 구축**:
  - 전 세계 8개 권역 80+ 국가 및 400+ 대표 여행 도시 메타데이터를 망라하는 확장 `COUNTRY_DATABASE` 완성.
  - 대륙 탭(`전체`, `동아시아`, `동남아`, `유럽`, `미주`, `대양주·중동`)과 초성/한글/영문 실시간 검색창으로 전 세계 모든 국가를 즉각 탐색.
  - 국가 선택 시 해당 국가 전용 **방문 도시 멀티 칩 보드**가 펼쳐져 복수 도시 선택 시 `① 마드리드`, `② 세비야`, `③ 바르셀로나` 순번이 매겨져 지리적 동선 체계화.
  - 목록에 없는 소도시나 근교 마을도 즉시 등록할 수 있는 `+ 도시 추가` 인풋 지원.
  - 다국가 여행(예: 스페인 + 포르투갈) 시 국가별로 도시가 묶여 분리되고, 통화 및 시차/비행시간이 자동으로 완벽 연동.
  - 체계화된 방문 순서와 국가별 도시 메타데이터를 AI 생성 파이프라인에 전달하여 30분 단위 초밀도 추천 일정을 오차 없이 완성.

## [v1.4.0] - 2026-09-11
### 🏷️ 활성 필터 요약 칩 · AI 신호등 인디케이터 · 국가 국기 및 통화 비주얼 전면 강화
- **실시간 활성 필터 요약 칩 (`#hub-active-chips`)**: 상태, 검색어, 국가(국기 포함), 도시, 컨셉, 정렬 조건 활성화 시 감성 태그 칩 노출 및 `✕` 원클릭 개별 해제와 전체 초기화 지원.
- **AI 연결 상태 신호등 인디케이터 (`#ai-status-indicator`)**: 앱 상단 헤더 및 AI 설정창에 Gemini 연결 상태(🟢 정상 / 🟡 Fallback / 🔴 키 필요)를 실시간 반영하고 원클릭 AI 설정 탭 포커싱 제공.
- **전 세계 50+ 국가·통화 마스터 데이터베이스 (`COUNTRY_DATABASE`)**: 사용자 참조 전 세계 여행지 리스트 기반으로 국기 이모지, ISO 4217 통화 코드, 한글명, 주요 거점 매핑 데이터 구축.
- **여행 카드 및 국가 드롭다운 비주얼 혁신**: 모든 여행 카드에 국가 국기, 통화 뱃지(`[💶 EUR]` 등), 거점 도시 태그를 추가해 여권/보딩패스 감성 극대화.
- **새 여행 등록 모달 스마트 연동**: 방문 국가 선택/입력 시 기준 통화 자동 매칭 및 인기 여행지 원클릭 프리셋 지원.

## [v1.3.9] - 2026-09-11
### 🔍 허브 4대 필터 개편 & 설정창 UI/UX 전면 정돈
- **국가·도시·컨셉·필터 4대 분류 체계**: 여행 허브에 도시 필터를 정식 도입하고, 국가 선택 시 해당 국가의 도시만 동적 연동하는 스마트 필터링 구현.
- **모바일 2x2 그리드 레이아웃**: 모바일에서 텍스트 잘림과 터치 오류를 방지하도록 `grid-cols-2 sm:grid-cols-4`로 재배치하여 44px 이상의 쾌적한 터치 영역 확보.
- **설정 모달 3대 카테고리 탭 시스템**: 끝없이 길었던 설정창을 `🎨 화면·테마`, `🤖 AI·동기화`, `💾 데이터·관리` 3대 탭으로 분류해 모바일 시스템 설정 수준의 정갈한 정보 구조 확립.
- **화면 흔들림(Jitter) 근본 해결**: CSS 음수 마진/sticky 헤더 충돌을 제거하고 헤더 고정 + 본문 독립 스크롤(Flexbox)로 모달 렌더링 흔들림 100% 해소.

## [v1.3.8] - 2026-09-11
### 휴대폰을 위한 여행 노트
- 밝은 회녹색·흰색 바탕과 초록색 행동 버튼으로 개편하고 큰 계획·오늘·기록·준비 메뉴를 모바일 하단에 고정.
- 거점별 여정과 전체 시간표를 분리하고 도시 카드에서 큰 계획 편집·구간 AI 재생성으로 연결.
- 상세 날짜 선택, 선택일에 일정 추가, 완료 일정 접기, 다음 일정과 순간 기록 중심의 오늘 화면 적용.
- 44px 이상 핵심 터치 영역과 14~17px 일정 본문, 입력창 16px, 기기 안전 영역·키보드 대응 보완.
- 설치 팝업 자동 표시를 제거하고 기록·준비 화면의 문구와 편집 동작을 정리.
- Tailwind CSS를 사전 생성해 제공. 기존 아이콘·Leaflet·LZ-String도 고정 버전의 로컬 자산으로 제공해 CDN 단절 시 화면 붕괴를 방지.
- 외부 요청 차단 상태의 브라우저에서 320~1280px와 날짜별 편집·완료·뒤로가기·메뉴 전환 검증.

## [v1.3.7] - 2026-09-11
### 🗺️ 도시·큰 계획 정렬과 30분 일정 밀도 보정
1. **도시·일차 제목 적용**: AI 승인 시 스팟뿐 아니라 각 Day의 도시와 제목도 반영해 최초 도시명이 모든 카드에 남는 문제를 수정.
2. **큰 계획 재그룹화**: 최초 AI 생성과 기존 자동 초안의 승인 시 임시 `planBlockId`를 지우고 승인된 도시의 연속 구간 기준으로 큰 계획 카드를 다시 구성.
3. **일차 밀림 차단**: 응답 일수와 `dayNum` 순서를 입력 기간과 대조하고 사용자가 정한 날짜는 AI 응답으로 덮어쓰지 않도록 보호.
4. **일정 밀도·시간 검증**: 일반일 8~12개, 첫날·마지막 날 5~8개 일정을 요청하고 최소 밀도와 `:00`/`:30` 시간 규칙을 통과한 초안만 검토 화면에 표시.
5. **자동 재시도**: 일수·순서·밀도·시간 형식이 부족한 응답은 최대 3회까지 다시 생성한 뒤에도 실패하면 원본을 유지.

## [v1.3.6] - 2026-09-10
### ✏️ 큰 계획 편집과 AI 재생성 연결
1. **저장 후 AI 재생성**: 큰 계획 편집 화면에 해당 카드만 바로 다시 설계하는 행동을 추가하고 AI 제안 → 비교 → 승인 흐름으로 연결.
2. **편집 조건 우선 반영**: 카드 제목, 거점, 희망 기간, 숙소, 우선 경험, 위험·예약 메모를 선택 구간 AI 프롬프트에 전달.
3. **카드 행동 명확화**: 큰 계획 카드에 `세부 계획`, `편집`, `AI 재생성`을 글자로 표시해 모바일에서도 기능을 바로 찾도록 개선.
4. **실패 시 원본 보존**: API 키 누락, 오프라인, AI 실패 시 저장한 큰 계획과 기존 세부 일정을 유지하고 같은 카드에서 재시도 가능하도록 안내.
5. **자유여행 강제값 제거**: 국가나 테마가 비어 있을 때 `자유여행`을 임의 저장하지 않고 입력된 국가·도시·스타일을 우선 사용.

## [v1.3.5] - 2026-09-10
### 🤖 주요 도시 기반 AI 여행 생성 연결
1. **AI 자동 설계 실제 호출**: 새 여행 생성의 `AI 맞춤 일정` 체크 시 로컬 샘플 일정으로 대체하지 않고 Gemini 초안 생성 → 검토 → 승인 흐름을 실행.
2. **주요 도시 입력 추가**: 국가/지역과 분리된 도시·거점 입력을 추가하고 입력 순서를 AI 프롬프트와 초기 거점에 전달.
3. **국가·도시 파싱 개선**: 괄호 안 도시 목록과 쉼표 목록을 안전하게 분리해 `자유여행` 기본값으로 잘못 떨어지는 경로를 줄임.

## [v1.3.4] - 2026-09-10
### 💾 AI 여행기 저장 안정화
1. **저장 공간 초과 대응**: 사진이 많은 모바일 여행에서 localStorage가 가득 차도 승인한 AI 여행기 문장을 IndexedDB 보조 저장소에 보관.
2. **자동 복구**: 앱 재실행 시 보조 저장된 여행기 내용을 원래 여행 카드에 병합.
3. **원본 보호**: 기존 여행 데이터가 저장 실패로 덮어써지지 않도록 보조 저장 성공 후에만 적용 상태를 완료.

## [v1.3.3] - 2026-09-10
### 🔧 신규 사용자 무료 Gemini 연결
1. **무료 티어 우선 모델**: 신규 프로젝트 접근이 제한된 `gemini-2.5-pro` 대신 무료 티어가 명시된 `gemini-3.1-flash-lite`를 1순위로 사용.
2. **안정 폴백**: `gemini-3.5-flash-lite` → `gemini-3.5-flash` 순서로 재시도해 모델별 접근 제한과 일시 오류에 대응.
3. **상태 문구 정정**: AI 비서의 오래된 `Gemini 2.0 Flash 연동됨` 표시를 `Gemini 3.1 Flash-Lite 연동됨`으로 갱신.

## [v1.3.2] - 2026-09-10
### 🔧 Gemini 연결 안정화
1. **최신 모델 폴백**: 종료된 `gemini-2.0-flash`·`gemini-1.5-flash` 대신 `gemini-2.5-flash` → `gemini-2.5-flash-lite` → `gemini-2.5-pro` 순서로 호출.
2. **API 키 연결 테스트 동기화**: 설정 화면의 연결 확인이 실제 폴백 목록의 첫 모델을 사용하도록 수정.
3. **키 전송 방식 개선**: Gemini 요청에서 API 키를 URL 쿼리 대신 `x-goog-api-key` 헤더로 전달.

## [v1.3.1] - 2026-09-10
### ✏️ 큰 계획 구간 편집·범위 RePlan과 모바일 복귀 UX
1. **큰 계획 구간 상세 화면**: 큰 계획 카드를 누르면 고정 헤더와 하단 액션을 갖춘 모바일 상세 화면에서 해당 구간의 날짜별 일정을 확인·수정.
2. **큰 계획 편집**: 카드 제목, 거점, 시작·종료일, 숙소 기준, 우선 경험, 위험·예약 메모, 합의 상태를 `planBlockMeta`에 저장하고 기존 일정 데이터와 하위 호환 유지.
3. **선택 구간 RePlan**: `range:start:end` 범위를 일정 재조정 도메인에 추가하고, 구간 상세에서 해당 카드의 날짜만 즉시 재배치하거나 AI 초안으로 재생성.
4. **변경 범위 보호**: 완료·고정 스팟 보호와 함께 선택 구간 밖 날짜의 불변을 검증한 뒤 승인된 초안만 revision 경계를 통해 적용.
5. **완료 일정 보기**: 구간 상세의 예정 일정과 완료 일정을 분리하고 완료 카드는 접어서 현재 계획에 집중하면서 필요할 때 기록을 확인.
6. **모바일 뒤로가기**: History API를 연결해 휴대폰 뒤로가기 시 열린 모달을 먼저 닫고, 다음 뒤로가기에서 큰 계획 목록과 이전 스크롤 위치로 복귀.
7. **안전 영역과 고정 조작부**: `safe-area-inset-*`와 `100dvh`를 적용하고 일정 튜닝·검토·큰 계획 편집 창의 헤더와 하단 버튼을 고정. 접근성 확대를 막던 viewport 제한도 제거.

## [v1.3.0] - 2026-09-10
### 🧭 큰 계획에서 현장 RePlan과 여행 기록까지 이어지는 동반자 UI
1. **여행 단계 중심 4개 메뉴**: 워크스페이스를 `큰 계획 / 오늘 / 기록 / 준비`로 정리하고 기존 가계부·동행·백업은 관련 화면에서 계속 접근할 수 있도록 배치.
2. **거점 중심 큰 계획 카드**: 연속된 일정을 도시·거점 단위로 묶고 기간, 대표 경험, 완료·고정 보호 개수를 한눈에 확인한 뒤 세부 시간표로 이동.
3. **현장용 오늘 화면**: 다음 행동, 오늘 진행률, 방문 확인, 건너뜀, 순간 기록, 지도, RePlan을 모바일 우선 화면에 결합.
4. **승인형 RePlan**: 완료·고정 일정을 제외한 변경 전후를 비교하고 승인해야만 적용. 승인 전 원본 변경, 중복 적용, 저장 실패를 방지하는 revision 기반 저장 경계 적용.
5. **AI RePlan 보호 계약**: AI 입력에 현재 일정과 완료·고정 제약을 전달하고 결과 검증을 통과한 초안만 검토 화면에 노출. 오프라인·실패 시에도 휴리스틱 대안을 자동 적용하지 않고 별도 승인 화면으로 전환.
6. **세부 일정 편집 통합**: 기존 미커밋 작업의 스팟 수정·팁·고정 토글을 유지하고 RePlan 보호 규칙과 연결.
7. **캐시 격리**: 서비스 워커가 `st-shell-` 접두사의 이전 술술트래블 캐시만 정리하도록 범위를 제한.
8. **실사용 시간 형식 지원**: `08:00 - 11:00`, `21:00 ~`, 자정 넘김을 포함한 일정 시간을 RePlan 변경안에서 올바르게 이동.
9. **공유·보관 표현 정비**: 여행 사본 링크, 기기 저장, 선택적 Gist 백업의 경계를 명확히 하고 실시간 공동편집·영구 보관으로 오인될 문구와 가짜 룸코드 복제를 제거.

## [v1.2.9] - 2026-09-07
### 📱 모바일 뷰포트 레이아웃 정밀 개선 & 타이포그래피 줄내림·줄바꿈 방지 및 GPS 레이더 버그 완치
1. **글로벌 CJK 타이포그래피 안전 규격 (`word-break: keep-all; overflow-wrap: break-word;`) 일괄 적용**:
   - 모바일 실기기(360px~390px 좁은 뷰포트)에서 한글 음절 단위 끊김 현상(예: '포토일기'가 '포토일\n기'로 쪼개지거나, '시간표'가 '시\n간표'로 깨지는 왜곡)을 앱 전체 `body` 및 모든 인터랙티브 요소(`button`, `nav`, `.tab-title`)에 걸쳐 원천 차단.
2. **워크스페이스 메인 5대 탭 및 4대 서브탭 반응형 완벽 보존**:
   - 메인 탭 5종(`일정/지도`, `가계부`, `포토일기`, `준비물`, `공유/설정`) 및 서브탭 4종에 `shrink-0 whitespace-nowrap`을 일괄 적용.
   - 탭 전환 함수(`switchTab`, `switchPlanSubTab`) 실행 시 동적으로 `className`이 재할당되더라도 `shrink-0 whitespace-nowrap`이 절대 유실되지 않도록 견고하게 개선. 부드러운 가로 스크롤(`overflow-x-auto no-scrollbar`)과 완벽 결합.
3. **GPS 스팟 레이더 주변 랭킹 `undefined` 리터럴 렌더링 버그 근본 패치**:
   - 스팟 데이터에 `flag` 속성이 없을 때 JavaScript 템플릿 리터럴에서 `"undefined "` 문자열이 렌더링되던 버그 완치 (`s.icon || s.flag || '📍'`).
   - `pack-default.js` 스팟 생성 시에도 기본 `flag`를 안전하게 세팅.
   - 주변 스팟 알약(Pill) 클릭 시 해당 스팟 위치로 GPS 모의 시뮬레이션을 즉시 전환하는 인터랙티브 편의 기능 탑재.
4. **GPS 스팟 레이더 컨트롤 및 액션 버튼 모바일 반응형 정렬**:
   - 모의 GPS 선택 드롭다운과 `[내 위치 탐색]` 버튼을 모바일 1줄 가로 배치(`flex-1 min-w-0` + `shrink-0 whitespace-nowrap`)로 재정돈.
   - 스팟 카드 내 `[+ 오늘 일정에 추가]` 및 `[길찾기]` 버튼의 비대칭 세로 쏠림 현상을 가로 50:50 균등 배치로 정돈.
   - 상단 액션 바 및 일정 튜닝 모달 내 긴 버튼명을 모바일 해상도에 맞게 반응형으로 간소화(`[일정 튜닝]`, `[즉시 재배치]`, `[AI 재생성]`).

## [v1.2.8] - 2026-09-07
### 🌍 국가별 시차(Time Zone Offset) & 비행시간 스마트 자동 연동 엔진
1. **국가별 시차 및 비행 소요 시간 오프라인 매트릭스 (`detectDestinationTimezone`)**:
   - 일본/동아시아(시차 0h, 비행 2.5h), 중화권/대만/몽골(시차 -1h, 비행 3.5h), 동남아(시차 -2h, 비행 5h), 유럽 전역(시차 -7~8h, 비행 14h), 미 서부(시차 -16h, 비행 11.5h, 날짜변경선), 미 동부(시차 -13h, 비행 14.5h), 하와이(시차 -19h), 대양주(시차 +1h), 남미(시차 -14h) 등 12대 권역 시차 및 평균 비행소요시간(직항/경유) 내장 매트릭스 구축.
   - 외부 네트워크나 백엔드 없이도 100% 오프라인에서 여행지 입력 즉시 지능적 시차 및 비행시간 판별.
2. **출발지(한국 KST) vs 여행지(현지시각) 이원화 스케줄 역산**:
   - 사용자가 입력한 '현지 도착 시간'을 바탕으로, 시차와 비행소요시간을 정밀 역산하여 한국 시간 기준 집 출발, 인천공항 수속, 비행기 이륙 시간을 계산.
   - 타임라인 스팟 카드에 시간대(KST vs 현지시각)를 명시하여 현실 비행 스케줄과 완벽 일치.
3. **귀국편 '+1일(익일 도착)' 날짜 래핑 및 전용 뱃지**:
   - 장거리(유럽, 미주 등) 귀국 비행 시 한국 공항 도착 및 집 귀가 일정을 `+1일 익일` 뱃지 및 시간대로 표현하여 실제 날짜 넘어감 현상 정밀 반영.
   - 시간 연산 유틸리티(`timeToMinutes`, `minutesToTime`)에 `+1일` 인식 및 정렬 안정화 탑재.
4. **여행 등록 모달 실시간 스마트 안내 뱃지 (`#trip-form-tz-banner`)**:
   - 여행지명 또는 방문 국가 입력 시 시차 안내 및 예상 비행시간이 실시간 인터랙티브 뱃지로 자동 갱신.

## [v1.2.7] - 2026-09-07
### ⚡ 교통 이용시간 기반 실전 초안 생성 및 실시간 변수 대응 일정 튜닝 엔진
1. **교통 이용시간(도착/종료) 기반 실전 라이프사이클 초안 자동 생성**:
   - 새 여행 등록 모달(`modal-create-trip`)에 `현지 도착 시간`(`trip-form-arrival-time`, 기본 14:00) 및 `현지 종료(비행) 시간`(`trip-form-departure-time`, 기본 17:00) 입력 필드 및 원터치 시간 칩 탑재.
   - `generateAutoSpotsForTrip` 고도화:
     - **Day 1 (도착 라이프사이클)**: 집 출발 ➔ 공항 이동 ➔ 출국 수속/보안검색 ➔ 비행 이동 ➔ 현지 공항 착륙(도착시간) ➔ 숙소/호텔 이동 ➔ 체크인 & 짐 정리 ➔ 첫날 시그니처 디너 & 나이트워크 자동 연계.
     - **Day N (귀국 라이프사이클)**: 호텔 체크아웃 & 짐 보관 ➔ 기념품 쇼핑/마켓 ➔ 라스트 런치 ➔ 숙소 짐 픽업 & 공항 이동 ➔ 출국 수속 & 면세점 ➔ 비행기 탑승(종료시간) ➔ 귀국 입국 심사 ➔ 집 도착 짐 정리 및 휴식 완벽 지원.
     - **Day 2 ~ Day N-1**: 30분~1시간 단위 최적화된 테마별 관광, 미식, 카페 투어 일정 자동 구성.
2. **실시간 현장 변수 대응 및 AI 일정 재조정/튜닝 엔진 (`modal-schedule-tuning`)**:
   - 항공편/열차 연착(`+60분`), 극심한 교통 체증(`+120분`), 우천/기상 악화(실내 코스 전환), 체력 저하/힐링 휴식(`+90분`), 스팟 조기 관람(`-60분`) 등 원터치 현장 변수 프리셋 탑재.
   - 오프라인 즉시 일정 재배치(1초 미만 휴리스틱) 및 AI 스마트 재생성(오케스트레이터 및 `modal-ai-draft-review` 초안 검토 연계) 듀얼 모드 지원.
   - 타임라인 상단 액션 바 및 각 Day별 아코디언 헤더에 `[⚡ 일정 튜닝]` 버튼을 상시 배치하여 손쉬운 접근성 보장.
3. **방문 완료 스팟 불변 보호 원칙 및 원클릭 방문 체크**:
   - 타임라인 각 스팟 카드에 `[✔️ 방문 완료]` 체크 토글 버튼 제공.
   - 불변 원칙: 이미 방문 완료(`completed === true`) 처리된 스팟은 일정 튜닝 시 시간을 절대 변경하지 않고 고정 보존하며, 아직 방문하지 않은 미래 일정만 안전하게 순차 리밸런싱.
4. **글로벌 API 및 오프라인 회복력 강화**:
   - `window.SulsulTravel`에 `openScheduleTuningModal`, `executeScheduleTuning`, `rebalanceTripSchedule`, `toggleSpotCompleted` 전격 노출.

## [v1.2.6] - 2026-09-07
### 🛠️ 새 여행 등록 엔진 ReferenceError 픽스 및 전 세계 맞춤 여정 안정화
1. **새 여행 등록 버튼 먹통 긴급 해결**:
   - `submitCreateTrip()` 내부에서 미선언 변수(`isYN`)를 참조하여 발생하던 치명적 `ReferenceError` 버그 픽스.
   - 여행 등록 및 워크스페이스 전환 전 과정을 견고한 `try ... catch` 블록으로 방어하여 예외 발생 시에도 원인을 안내하도록 조치.
2. **전 세계 맞춤 여정 입력값 지능형 정규화**:
   - 국가/지역명 입력 시 괄호 표기(예: `몽골(울란바토르, 카라코룸...)`)를 스마트 분리하여 거점 대표명과 상세 도시 목록을 동시 추출.
   - 버킷리스트와 방문 국가로부터 도시 목록(`trip.cities`)을 자동 구성하여 워크스페이스 거점 수 통계와 DKP 퀵 버튼에 완벽 반영.
3. **목적지 국기 및 테마 자동 매칭**:
   - 몽골(`🇲🇳`), 일본(`🇯🇵`), 미국(`🇺🇸`), 프랑스(`🇫🇷`), 스페인(`🇪🇸`), 베트남(`🇻🇳`), 호주(`🇦🇺`) 등 전 세계 대표 목적지 국기 이모지 자동 매칭.
   - 몽골 전용 `preset-mongolia` 푸른 초원 딥블루 테마 프리셋 추가.
4. **일반 여행 전용 고품질 사전 체크리스트 기본 탑재**:
   - 중국 운남/남미 외 신규 맞춤 여행 등록 시 여권 유효기간, E-티켓, 바우처, 트래블로그/월렛 카드, 여행자 보험, 로밍/eSIM, 비상 상비약, 멀티 어댑터 등 필수 8대 체크리스트 자동 생성.

## [v1.2.5] - 2026-09-07
### 🖼️ 허브 카드 지도 중복 제거 & 대표 사진·히어로 카드 계층화
1. **지도 정보 중복 100% 제거**:
   - 카드 상단 우측 액션 버튼에서 중복 배치되었던 `[🌐]` 지도 아이콘을 제거하고, 하단 `[🗺️ 경로 지도]` 버튼으로 단일화하여 직관성 극대화.
2. **여행 대표 사진(Cover Photo) 전용 공간 및 정규화 엔진**:
   - 모든 여행에 남미 지도가 깔리던 획일적 배경 버그를 제거.
   - 16:9 와이드 비율 중앙 크롭 및 자동 압축 정규화(800x450, JPEG 0.82) 기반 `[📷 대표 사진]` 등록/변경 및 기본 테마 복원 기능 구현.
   - 다이어리에 등록된 여행 사진이 있을 경우 첫 번째 사진을 자동으로 대표 커버 후보로 연동.
   - 미등록 시 여행지별 맞춤 테마 프리셋(운남: 에메랄드 산악 그라디언트, 남미: 앰버 대종단 맵, 일반: 모던 럭셔리) 적용.
3. **대형 와이드 히어로 카드 vs 컴팩트 카드 계층화**:
   - `docs/ux-blueprint.md` 우선순위(진행 중 ✈️ $\rightarrow$ D-Day 임박)에 따라 1순위 대표 여정을 **대형 와이드 히어로 카드**로 부각.
   - 히어로 카드에 주요 여행 코스 스트립(`리마 ➔ 쿠스코 ➔ 우유니 ...`) 탑재.
   - 완주한 지난 여행 및 기타 여정은 공간 효율적인 **컴팩트 카드**로 정돈.

## [v1.2.4] - 2026-09-07
### AI 초안 검토와 원본 보호 오케스트레이션
1. 일정 생성, 여행기 윤문, 영수증 OCR 결과를 원본과 분리된 검토 화면에서 확인한 후 적용하도록 변경.
2. 기존 일정은 유지하고 시간·제목이 중복되지 않는 승인 항목만 병합. 여행기 원문은 `originalText`로 보존.
3. revision 비교, 작업 ID 멱등 처리, 취소·시간초과·중복 승인·저장 실패 복귀를 담당하는 UI 독립 오케스트레이터 추가.
4. `st_trips_v2` 접근을 저장소 어댑터로 감싸고 손상 원본 별도 백업, 저장 오류 전달 및 초안 원자 적용 계약 추가.
5. OCR 실패 시 임의 예제 지출 자동 입력을 제거하고 사용자가 직접 입력할 수 있도록 기존 폼 유지.
6. 아키텍처, 오케스트레이션, UI/UX 및 단계별 개발 모델 문서와 저장소·오케스트레이터·앱 셸 자동 계약 테스트 구축.
7. Edge `--dump-dom` 출력 의존성을 제거하고 임시 CDP 세션으로 앱 초기화·버전·런타임 오류를 확인하도록 사전 검증기 보강.

## [v1.2.3] - 2026-09-06
### 🌐 평생 세계 및 대종단 등록된 모든 여행 궤적 통합 표기 엔진
술술 오도미터 순차 올림 원칙(`v1.2.2` $\rightarrow$ `v1.2.3`)에 따른 사용자 피드백 대응 릴리즈.
1. **평생 여행 발자취 내 '세계 및 대종단 비행 궤적 노선도' 전 여행 통합 표기**:
   - 통계 대시보드의 **[평생 여행 발자취]** 탭에서 `세계 및 대종단 비행 궤적 노선도`의 `[지도 열기]` 클릭 시, 단일 여행만 표시되던 문제를 해결하고 등록된 모든 여행(`State.trips` - 중국 운남, 남미 4개국 등)의 전 세계 비행 궤적과 거점 핀을 멀티 컬러 팔레트로 하나의 Leaflet 인터랙티브 지도 위에 동시 시각화(`openGlobalRouteMapModal`).
2. **다중 여정 멀티 컬러 팔레트 & 전 세계 비행 궤적 시각화**:
   - 각 여행별 고유 시그니처 색상 부여: 남미(골드/앰버 `#f59e0b`), 중국 운남(에메랄드/민트 `#10b981`), 유럽/기타(스카이블루 `#0284c7`, 로즈, 퍼플 등).
   - 각 여행의 비행 궤적 점선 및 번호 핀을 전 세계 지도 위에 동시 렌더링하고, 아시아부터 남미까지 모든 좌표를 포괄하는 자동 전 세계 카메라 피팅(`fitBounds`) 구현.
   - 각 거점 핀 클릭 시 `[이 여정 열기]` 및 `[구글 지도 길찾기]` 버튼 제공.
3. **글로벌 통합 메트로 관광 일러스트 노선도 엔진 (`renderGlobalIllustratedRouteMap`)**:
   - 노선도 탭에서도 등록된 모든 여행의 거점을 순차 나열하고, 대륙 간 비행 환승 브릿지(`✈️ [중국 운남] ➔ [남미 4개국] 대륙 간 비행로 연결`)를 시각적으로 연결하여 평생의 여정을 한눈에 파악 가능.
4. **하단 대륙/여정 퀵 링크 바 및 원클릭 줌인 네비게이션**:
   - 하단 퀵 바에 `[🌐 전 세계 궤적]` 및 각 여행별 `[🇨🇳 중국 운남 7개 거점]`, `[🌎 남미 9개 거점]` 원클릭 줌인 버튼을 탑재하여 대륙 간 순간 이동 탐색 지원.
5. **워크스페이스 메인 지도 전체 궤적 토글 스위치 (`btn-toggle-all-trips-map`)**:
   - 워크스페이스 내 인터랙티브 지도 툴바에 `[🌐 전체 여행 궤적]` 토글 버튼 신설.
   - 단일 여행 집중 탐색 모드와 나의 평생 전 여정 동시 오버레이 모드를 원클릭으로 손쉽게 전환 가능.

## [v1.2.2] - 2026-09-06
### 🧭 여행별 인터랙티브 지도(Leaflet) 100% 매칭 & 상단 지구본 버튼 직접 연결 쇄신
술술 오도미터 순차 올림 원칙(`v1.2.1` $\rightarrow$ `v1.2.2`)에 따른 사용자 피드백 대응 릴리즈.
1. **상단 헤더 지구본 버튼(`[🌎]`) 인터랙티브 지도 직접 연결**:
   - 기존에 정적 이미지 팝업(`modal-route-map`)으로 하드코딩 연결되어 있던 헤더의 지도 버튼을 전용 네비게이션 함수(`navigateToInteractiveMap`)로 전환.
   - 클릭 시 워크스페이스 메인 `일정/지도` 탭 및 `인터랙티브 지도` 서브탭으로 즉각 전환 후 Leaflet 지도 컨테이너로 부드럽게 스크롤 이동(`scrollIntoView`) 및 사이즈 무결성 갱신(`invalidateSize`).
2. **중국 운남 등 여행별 지도 헤더 & 거점 카드 완전 동기화**:
   - 인터랙티브 지도 상단 헤더에 고정되어 있던 '남미 대종단' 텍스트를 제거하고, 여행지 플러그인 팩(DKP)과 연동하여 `🇨🇳 중국 운남 13일 황금 코스 인터랙티브 궤적` 또는 `🌎 남미 4개국 22일 대종단`으로 실시간 맞춤 렌더링.
   - 여행 전환 시 하단 상세 도시 카드(`#card-dynamic-city`)를 해당 여행지의 첫 번째 거점(중국 운남: 쿤밍, 남미: 쿠스코/LA)으로 자동 리셋하여 타 여행지 데이터 간섭 원천 배제.
3. **여행지별 지능형 아이콘 및 툴팁 체계 확립**:
   - 중국/아시아 여행: `fa-earth-asia text-emerald-500`
   - 미주/남미 여행: `fa-earth-americas text-amber-500`
   - 기타 전역: `fa-map-location-dot text-sky-500`
   - 툴팁 역시 `${trip.title} 인터랙티브 지도 보기`로 동적 적응.
4. **허브(Hub) 카드 및 통계 모달 지도 바로가기 통합**:
   - 허브의 각 여행 카드 우측 상단 및 하단 지도 버튼 클릭 시 해당 여행 워크스페이스를 열고 즉시 인터랙티브 지도로 진입하도록 통합.

## [v1.2.1] - 2026-09-06
### 📱 모바일 UI 오버플로우 방어, 핑크색 시인성 쇄신, 동적 관광 일러스트 노선도 & Gemini AI 연동 고도화
술술 오도미터 순차 올림 원칙(`v1.2.0` $\rightarrow$ `v1.2.1`)에 따른 사용자 피드백 긴급 대응 및 핵심 경험 혁신 릴리즈.
1. **모바일 뷰포트 오버플로우 및 줄바꿈 결함 원천 방어**:
   - 모의 GPS 테스트 드롭다운(`#select-sim-gps`)에 `w-full sm:w-auto max-w-full truncate min-w-0`를 적용하여 360~390px 화면에서 카드 경계를 뚫고 나가는 현상 완전 해결.
   - 4대 서브탭 바(`#plan-subtabs-nav`)에 `overflow-x-auto no-scrollbar` 및 버튼별 `shrink-0 whitespace-nowrap`을 적용하여 '8대 도시 가이드'가 3줄로 찌그러지던 현상 근절.
   - 글로벌 `.no-scrollbar` CSS 규칙을 명시하여 모바일 터치 스크롤 시 투박한 네이티브 회색 스크롤바 노출 원천 차단.
2. **핑크/라벤더 시인성 결함 쇄신 (WCAG AAA 7:1+ 초고대비 달성)**:
   - 거점 도시 가이드 고도 뱃지 및 지도 고도 표시가 라이트 테마에서 `text-purple-300`의 연한 색상으로 인해 글씨가 읽히지 않던 문제를 해결.
   - 라이트 모드에서는 `text-purple-950 bg-purple-100 border-purple-300 font-bold`, 다크 모드에서는 `dark:text-purple-300 dark:bg-purple-950/70`로 분기하여 주간 야외에서도 즉각 인지 가능한 최고 수준의 가독성 확보.
3. **동적 관광 일러스트 노선도(뱀 모양 메트로 스타일) 엔진 탑재**:
   - 단일 정적 이미지에 머물던 `modal-route-map`을 전 세계 모든 여행지를 지원하는 동적 3대 뷰어 체제로 전면 개편.
   - 사용자 제공 여행사 인포그래픽과 동일한 뱀 모양 메트로 스타일(Serpentine Metro Track) 여정 라인을 자동 생성 (`renderDynamicIllustratedRouteMap`).
   - 국가별 플래그 배너, 거점 도시 정거장, 핵심 랜드마크 아이콘, 이동 수단(✈️ 하늘길 항공 점선 vs 🚌 대지길 육로 실선) 시각화 및 원클릭 구글 지도/일정 바로가기 연동.
   - [🎨 관광 일러스트 노선도] / [🗺️ 인터랙티브 위성 궤적] / [🖼️ 원본 가이드 인포그래픽] 3대 탭 전환 지원.
   - AI 일정 생성(`generateAiItinerary`) 시 새로 생성된 동선이 노선도에 즉각 자동 반영.
4. **Gemini 2.0 Flash AI 연동 고도화 & 실시간 피드백 챗봇**:
   - 미지원 `gemini-2.5-flash` 지연 호출을 제거하고 검증된 `gemini-2.0-flash` 1차 호출 체계 확립.
   - API Key 파라미터 URL 인코딩(`encodeURIComponent`) 처리 및 Google API 에러(400 유효하지 않은 키, 429 무료 할당량 초과) 상세 파싱.
   - AI 채팅창 전송 즉시 '생각 중...' 스피너 표시 및 키 미입력/에러 발생 시 무의미한 오프라인 문자열 반복 대신 원클릭 [⚙️ API 키 등록] 버튼과 구체적인 해결 가이드 제시.
   - AI 채팅 모달 상단에 `🟢 Gemini 2.0 Flash 연동됨` / `🟠 오프라인 (키 미등록)` 실시간 상태 뱃지 장착.

## [v1.2.0] - 2026-09-06
### 🌎 실제 여행 검증 남미 3주 풀 코스(22일/21일) 120+ 스팟 탑재 & 스마트 자동 채우기
술술 오도미터 순차 올림 원칙(`v1.1.9` 자릿수 올림 $\rightarrow$ `v1.2.0`)에 따른 실전 여행 데이터 풀 패키지 탑재 릴리즈.
1. **사용자 실전 검증 남미 3주(22일/21일) 황금 여정 풀 스케줄 전면 탑재**:
   - 사용자가 직접 제작·검증한 `south_america_travel_plan.html` 실전 여행 일정(미국 LA 스탑오버, 페루 리마·이카·와카치나·쿠스코·성스러운 계곡·마추픽추, 아르헨티나 부에노스아이레스, 이과수 폭포 육로 30분 국경 통과, 브라질 리우데자네이루 등)의 30분 단위 정밀 타임라인 120여 개 스팟 전면 내장.
   - **22일 풀 코스(10/11 출발)**: `scheduleOct11Data` 기반 22일간의 완벽한 힐링/모험 황금 여정.
   - **21일 최적화 코스(10/12 출발)**: `scheduleOct12Data` 기반 시차 최적화 21일 코스 완벽 지원.
   - 각 스팟별 시간(`time`), 아이콘(`typeIcon`), 제목(`title`), 상세 설명(`desc`), 현지 실전 꿀팁(`tip`), 지출 통화(`curr`: USD, PEN, ARS, BRL, KRW), 카테고리(`cat`) 정밀 정규화.
2. **초기 샘플 가이드 빈 껍데기 버그 원천 해결 및 자가 치유(Self-Healing)**:
   - `kb-travel.js`에서 `saDays` 및 `saDays21`이 `window.KB_TRAVEL` 및 전역에 누락되어 빈 배열(`days: []`)로 로딩되던 초기화 결함을 완전 해결.
   - 기존에 생성된 빈 가이드 일정도 앱 실행 시 자동으로 22일 풀 코스 120+ 스팟으로 복구하는 Self-Healing 로직 구현.
3. **타임라인 스마트 제안 배너 & 원클릭 풀 코스 자동 채우기**:
   - 남미 여행 워크스페이스 진입 시, 일정이 비어있거나 초안 상태일 때 즉시 22일 풀 코스(10/11) 또는 21일 코스(10/12)를 덮어씌울 수 있는 스마트 배너 제공.
   - 환경설정 모달(`modal-settings`) 내 "22일 풀 예제 복원" 액션 지원.
   - DKP 남미 지식 팩(`pack-south-america.js`)의 `getGoldenItinerary(durationDays)`를 정밀 연동하여 21일/22일 황금 코스를 즉시 반환하도록 개선.
4. **불변 원칙 및 게이트 무결성 100% 통과**:
   - `tools-verify.ps1` 4대 게이트(필수 파일, 버전 동기화, R-1~R-10 불변 규칙, Microsoft Edge V8 런타임 검증) 100% PASS.

## [v1.1.9] - 2026-09-06
### 🎨 라이트 테마 팁 박스 초고대비(WCAG AAA 7:1+) 색감 쇄신 & 버전 뱃지 원클릭 릴리즈 히스토리 뷰어 탑재
술술 오도미터 순차 올림 원칙(`v1.1.8` → `v1.1.9`)에 따른 UI 시인성 극대화 및 사용자 친화적 버전 관리 릴리즈.
1. **라이트 테마 팁 박스 초고대비(WCAG AAA 7:1+) 색감 쇄신**:
   - 사용자 피드백(타임라인 스팟의 팁 박스에서 연노랑 배경 위 연노랑 텍스트로 인해 글자가 전혀 보이지 않던 결함)을 접수하여 전면 수정.
   - `.tip-box` 공통 클래스 및 고대비 규칙을 수립: 라이트 테마에서 배경 `#fef3c7`(연호박색), 테두리 `#fde68a`, 텍스트 `#78350f`(앰버 900, 대비 9:1 이상)로 강제 지정하여 실외 직사광선 아래에서도 100% 선명한 가독성 확보.
   - 타임라인 스팟 팁(`spot.tip`), 필수 예약 가이드 팁(`b.tip`), 특별 유의사항 타이틀(`sn.title`), 거점 도시 주의사항 팁(`d.caution`), 동적 서머리 스팟 팁(`s.tip`) 전체에 `.tip-box` 및 고대비 컬러 일괄 적용.
   - 다크 모드에서는 눈이 편안한 골드 톤(`text-amber-300`, `#fde68a`)과 은은한 반투명 앰버 배경(`rgba(245, 158, 11, 0.12)`)으로 자동 전환.
2. **버전 뱃지 원클릭 릴리즈 히스토리 뷰어 탑재 (`#modal-version-history`)**:
   - 상단 헤더의 버전 뱃지(`v1.1.9`) 클릭 시 전체 버전별 상세 변경 내역(Release Notes)을 직관적으로 열람할 수 있는 전용 모달 창 신설.
   - 버전 뱃지에 호버 효과(`cursor-pointer`, 보더/컬러 트랜지션) 및 툴팁(`title="버전 업데이트 기록 보기 (클릭)"`) 부여. 부모 요소(`switchView('hub')`)로의 이벤트 전파를 차단(`event.stopPropagation()`)하여 오작동 방지.
   - 환경설정 모달(`modal-settings`) 내 "7. 술술트래블 엔진 버전 & 릴리즈 히스토리" 카드를 추가하여 설정 창에서도 언제든 버전 기록을 열람 가능하도록 지원.
   - `v1.0.0`부터 `v1.1.9`까지의 모든 기능 추가, 아키텍처 개편, 버그 해결 내역을 담은 타임라인 UI 구현.
3. **불변 법칙 R-10 및 무결성 검증 100% 통과**:
   - 게이트키퍼 정규식(`id="app-ver-badge"[^>]*>v([^<]+)<`) 호환성 완벽 유지.
   - `window.SulsulTravel.openVersionHistoryModal` 전역 네임스페이스 노출 및 Headless Edge V8 무결성 검증 통과.

## [v1.1.8] - 2026-09-06
### 🧩 목적지 플러그인 지식 팩(DKP) 레지스트리 구축 & 모놀리스 코드 분리 아키텍처 개편
술술 오도미터 순차 올림 원칙(`v1.1.7` → `v1.1.8`)에 따른 개발 아키텍처 구조 혁신 릴리즈.
1. **목적지 지식 팩(Destination Knowledge Pack, DKP) 레지스트리 아키텍처 도입**:
   - 기존 `index.html` 단일 파일 내 하드코딩되어 있던 목적지별(남미, 운남 등) 데이터와 비즈니스 로직을 플러그인 형태의 독립 모듈로 완전 분리 (`js/destinations/` 디렉터리 신설).
   - `destination-registry.js`: 목적지 지식 팩 자동 매칭(`resolve(trip)`), 등록(`register(pack)`), 기본 팩 폴백(`setDefaultPack(pack)`)을 관장하는 중앙 레지스트리 엔진.
   - `pack-default.js`: 사용자 등록 여행지의 일자와 스팟 데이터를 실시간 분석하여 모의 GPS, 도시 요약, 필수 체크리스트를 자동 생성하는 범용 동적 폴백 팩.
   - `pack-south-america.js`: 16개 핵심 명소, 8대 도시, 12대 필수 예약, 항공/이동 경로 좌표를 캡슐화한 22일 남미 대종단 마스터 팩.
   - `pack-yunnan.js`: 11개 핵심 스팟, 5대 거점 도시, 알리페이/옥룡설산 특화 가이드, 12박 13일 황금 코스 자동 생성기를 내장한 중국 운남성 특화 팩.
2. **모놀리스 `index.html` 코드 다이어트 및 DKP 전역 연동**:
   - 지도 엔진(`initOrUpdateLeafletMap`, `focusCityOnMap`, `resetMapToWorldView`): 목적지별 하드코딩 분기(`isSA`, `isYN`)를 제거하고 `resolveTripPack(trip)` 기반 단일 파이프라인으로 통합.
   - GPS 레이더(`populateSimGpsOptions`, `renderGpsRadar`, `simulateGpsLocation`, `updateGpsRadarUI`): 레거시 `GPS_KNOWN_SPOTS`, `GPS_DEMO_PRESETS` 상수를 제거하고 활성 팩의 `geo.simPresets` 및 `geo.knownSpots`로부터 실시간 쿼리.
   - 신규 여행 생성(`submitCreateTrip`): DKP `getGoldenItinerary()` 및 `pack.geo.destinations`와 자동 연동되어 새로운 목적지 추가 시 한 줄의 메인 코드 수정 없이도 완벽 지원.
3. **No-Build / Zero-Backend & R-10 불변 법칙 100% 계승**:
   - `npm` 빌드 도구 없이 브라우저 로컬 더블클릭(`file:///`)과 `tools-serve.ps1`, GitHub Pages 어디서나 즉시 구동.
   - 불변 법칙 R-10의 27대 필수 DOM ID 보존 및 Service Worker(`st-shell-v1.1.8`) 오프라인 프리캐시 자산 등록 완료.

## [v1.1.7] - 2026-09-06
### 🌏 신규 여행(중국운남여행 등) 내 남미 레거시 데이터 침범 결함 원천 해결 & 워크스페이스 전역 완전 동적화
술술 오도미터 순차 올림 원칙(`v1.1.6` → `v1.1.7`)에 따른 멀티 트립 아키텍처 전역 동적화 릴리즈.
1. **신규 여행 생성 시 남미 레거시 데이터 누출(Leak) 원천 차단**:
   - 기존 프로토타입 시절 하드코딩되었던 남미(페루 쿠스코, 마추픽추, 파타고니아 등) 데이터가 신규 여행(예: 중국 운남성 등 비(非)남미 여행) 워크스페이스에 무조건 렌더링되던 아키텍처 결함 완전 해결.
   - 여행 목적지 분류기(`isSouthAmericaTrip`, `isYunnanTrip`)를 구축하여 목적지별 특화 모드와 일반 여행 동적 모드로 안전 분기.
2. **GPS 레이더(R-10 `#gps-radar-card`) 목적지 인식 동적화**:
   - 운남 여행 진입 시 "추천 기본 모의 위치 (쿠스코 광장)" 대신 "🇨🇳 추천 기본 모의 위치 (쿤밍 취호공원)" 및 운남 11대 핵심 스팟(취호공원, 석림, 리장고성, 옥룡설산, 호도협, 송찬림사 등)으로 시뮬레이션 프리셋 및 거리 계산 엔진 완전 교체.
   - 불변 법칙 R-10의 27대 필수 DOM ID(`gps-radar-card`, `select-sim-gps`)를 100% 보존하면서 쿠스코/페루 정보 누출 0건 보장.
3. **워크스페이스 3·4번 서브탭 목적지 동적 쇄신**:
   - 3번 탭: 남미 여행 시 `[12대 필수 예약]`, 비남미 여행 시 `[여행 필수 체크/예약]`으로 동적 전환. 운남 여행의 경우 알리페이/위챗페이 투어패스, 옥룡설산 빙천 대삭도 조기 추첨, 고속열차 예매 등 맞춤형 꿀팁 자동 제공.
   - 4번 탭: 남미 여행 시 `[8대 도시 가이드]`, 운남 여행 시 `[운남 5대 도시 가이드]`(쿤밍, 따리, 리장, 옥룡/호도협, 샹그릴라), 일반 여행 시 `[여행지 스팟 모아보기]`로 자동 전환.
4. **리플릿 지도 뷰어(Subtab 2) 목적지 중심 자동 동기화**:
   - 남미 좌표 `[-15.0, -65.0]` 대신 운남 여행 시 운남 중심 좌표 `[26.2, 100.5]`로 자동 센터링 및 줌 배율 최적화.
   - 상단 빠른 도시 바로가기 버튼(`kunming`, `dali`, `lijiang`, `shangrila`) 및 랜드마크 핀, 여행 경로선 동적 렌더링.
   - 도시 상세 카드 또한 알파카 스테이크/고산병 대신 운남 과교미선, 차마고도, 리장 고성 바인딩.
5. **중국 운남성 12박 13일 황금 코스 자동 생성 & 스마트 원클릭 배너**:
   - 쿤밍(취호/석림) → 대리(고성/얼하이호) → 여강(고성/옥룡설산/인상여강) → 호도협(상호도협 트레킹) → 샹그릴라(송찬림사/두커종) 완벽 코스 지원.
   - 30분 단위 상세 타임라인, 현지 소요 비용(CNY 위안화 및 실시간 환율 보정), 테마별 팁 자동 생성.
   - 빈 일정으로 생성된 운남 여행 진입 시 상단에 `[✨ 운남 12박 13일 추천 코스 한 번에 채우기]` 스마트 배너를 제공하여 원클릭 세팅 완결.

## [v1.1.6] - 2026-09-06
### 📱 모바일 1화면 최적화 통합 스마트 필터 허브 쇄신 (스크롤 0px & 잘림 현상 원천 해결)
술술 오도미터 순차 올림 원칙(`v1.1.5` → `v1.1.6`)에 따른 UI/UX 모바일 최적화 릴리즈.
1. **상태 필터 5대 탭 세그먼트 컨트롤 1줄 통합**:
   - 기존 `overflow-x-auto`로 인해 모바일(360px~390px) 화면에서 우측 `[버킷리스트]`가 잘리고 가로 스크롤바가 발생하던 결함 완전 해결.
   - iOS 스타일의 `grid grid-cols-5` 균등 5분할 세그먼트 컨트롤로 개편하여 `[전체] [진행] [예정] [완료] [버킷]`이 1줄에 100% 온전히 표시되도록 쇄신.
2. **검색 & 정밀 필터 단일 카드 허브 통합**:
   - 2단 분리되어 있던 상태 필터와 검색 카드를 단일 일체형 카드 구조로 통합.
   - 검색창 우측에 `[초기화 ↻]` 및 `[격자/목록 ▦]` 토글 버튼을 콤팩트하게 통합 배치.
   - 하단 3대 드롭다운(`[전체 국가 ▾]`, `[전체 컨셉 ▾]`, `[최신 등록순 ▾]`)을 `grid grid-cols-3` 3컬럼 그리드로 배치하여, 이전의 가로 스크롤바 및 잘림 현상을 0px로 완벽 해소.

## [v1.1.5] - 2026-09-06
### 🔒 개인 Gemini API 키 보안 잠금·비활성화 UX 쇄신 및 안드로이드 PWA WebAPK 아이콘 고유 파일명(`v115`) 배포
술술 오도미터 순차 올림 원칙(`v1.1.4` → `v1.1.5`)에 따른 정밀 보안·UI 개선 릴리즈.
1. **API 키 보안 프라이버시 전면 쇄신 (개인 키 노출 원천 차단)**:
   - 키 저장 시 즉시 `[✅ 등록 완료 (보안 잠금)]` 상태로 전환되며 입력창을 `disabled` 및 `readOnly`로 비활성화.
   - 텍스트를 마스킹(`••••••••••••••••••••••••`) 처리하고, 눈동자(표시/숨김) 버튼을 숨기며 자물쇠 아이콘(`🔒`) 고정.
   - 키 접두/접미사(예: `AQ.Ab8••••Gb5g`) 노출을 전면 폐기하고 `기기 보안 저장소 보관 중 (총 XX자 등록됨)` 텍스트로 대체하여 제3자의 엿보기/복사 위험 원천 차단.
   - `[키 변경]` 토글 액션을 통해 의도적인 수정 시에만 잠금 해제되며, `[취소]` 및 `[삭제]` 기능 제공.
   - `[⚡ 연결 테스트]`는 안전하게 보관된 키를 바탕으로 백그라운드에서 키 노출 없이 원터치 검증 지원.
2. **안드로이드 PWA WebAPK 아이콘 고정 문제 원인 규명 및 고유 파일명(`-v115`) 배포**:
   - 기존 설치된 Android PWA(WebAPK)는 앱 설치 시점의 APK 패키지 내부에 아이콘과 스플래시가 하드코딩되므로, 기존 앱 삭제 후 재설치해야 즉시 곰돌이 아이콘이 반영됨을 상세 가이드화.
   - Google WebAPK 민팅 서버의 쿼리스트링 무시 및 캐싱 이슈를 극복하기 위해 `icon-192-v115.png`, `icon-512-v115.png` 등 물리적 고유 파일명을 생성하고 `manifest.webmanifest`에 쿼리스트링 없는 순수 경로로 연결.
   - 보조 작업공간(`여행준비`) 내 누락되었던 `icons/` 디렉터리 및 루트 파비콘/아이콘 풀세트 동기화.
   - 이미 설치된 PWA 단독 앱 환경에서는 설정 모달 내 버튼이 `[✅ 설치됨]`으로 자동 변경되도록 UX 정밀화.

## [v1.1.4] - 2026-09-06
### 🎨 술술실록 & 레슨런드 기반 텍스트 가독성·초고대비(WCAG AAA) 쇄신 및 테마 버튼 텍스트 증발 결함 원천 해결
술술 오도미터 순차 올림 원칙(`v1.1.3` → `v1.1.4`) 및 술술다이어리 실록/레슨런드 헌법에 따라, 모바일 환경에서 발생하던 테마 전환 버튼 텍스트 증발(블랙 버튼 위 블랙 텍스트) 결함을 원천 수정하고, 골드 버튼 및 카드 텍스트의 시인성을 WCAG AAA 초고대비(대비 9:1 이상)로 전면 쇄신한 릴리즈.

#### 1. 🐞 테마 버튼 텍스트 증발 결함 원천 해결
- **원인 규명**: CSS 내 전역 `.text-white` 오버라이드 셀렉터가 라이트 모드에서 `bg-[#1d1d1f]` 활성 버튼의 텍스트 색상을 `var(--ink)`(검정)으로 강제 덮어씌워, 검은 버튼 위 검은 글자(1:1 대비)로 렌더링되어 "라이트 그레이" 글자가 완전히 보이지 않던 결함 해결.
- **조치**: 다크 배경 요소(`bg-[#111827]`, `bg-[#1d1d1f]` 등)에 대한 화이트 텍스트 보호 규칙을 수립하고, `updateThemeUi()`에서 DOM 요소에 직접 `style.color = '#ffffff'`와 `style.backgroundColor = '#111827'`를 바인딩하여 100% 가시성 보장.

#### 2. ⚡ 골드 버튼 (`.btn-gold`) 시인성 대폭 개선 (WCAG AAA 달성)
- 기존 라이트 모드 골드 배경(`#d7a643`) 위 화이트 텍스트(대비 2.1:1, 실외에서 흐릿함)를 피치 블랙(`color: #0b0c0e !important; font-weight: 900 !important;`)으로 전면 전환.
- 샴페인 골드 배경과 칠흑색 텍스트의 **대비율 9.2:1 (WCAG AAA)**을 확보하여 강한 햇빛 아래 모바일 화면에서도 모든 버튼 텍스트(`현재 여행 원클릭 공유 링크 복사`, `+ 추가`, `새 여행 만들기` 등)가 선명하게 돋보이도록 개선.

#### 3. 🛡️ 서브텍스트 및 보조 버튼 고대비 최적화
- **토큰 대비 강화**: 라이트 모드 서브텍스트 `--ink2`를 `#555555`에서 고대비 `#374151`(Slate 700, 8:1 대비)로 승격하여 설명문 가독성 대폭 향상.
- **예제 관리 버튼 강화**: 연분홍/연베이지 파스텔 톤의 [남미 22일 예제 삭제]와 [예제 다시 불러오기] 버튼을 `bg-rose-100 text-rose-900 font-black` 및 `bg-amber-100 text-amber-950 font-black`으로 변경하여 시인성 확보.

## [v1.1.3] - 2026-09-06
### 📊 통계 전용 모달 창 분리, 최상단 브랜드 헤더 불변 고정 & PWA 아이콘 캐시 무효화
술술 오도미터 순차 올림 원칙(`v1.1.2` → `v1.1.3`)에 따라, 어느 화면(허브/워크스페이스) 및 모바일 해상도에서도 깨지지 않는 최상단 브랜드 헤더 블록을 확립하고, 상단 통계(📊)를 클릭 시 열리는 전용 모달 창(`modal-analytics`)으로 분리하여 메인 화면의 가독성을 극대화하였으며, PWA 홈 앱 아이콘 캐시 무효화 및 스마트폰 갱신 가이드를 완비한 릴리즈.

#### 1. 🌟 최상단 브랜드 헤더 블록 불변 유지 및 모바일 반응형 정돈
- **좌측 브랜드 블록 보호**: `[곰돌이 엠블럼]` + `Sulsul Travel` + `[v1.1.3 뱃지]`를 고정 앵커로 잠가, 360~390px 좁은 모바일 화면에서도 줄바꿈이나 찌그러짐 없이 완벽한 럭셔리 브랜드 아이덴티티 유지.
- **균형 잡힌 우측 4대 액션 클러스터**:
  - 허브 화면: `[📊 통계] [✨ AI비서] [🎛️ 설정] [+ 추가]`
  - 워크스페이스 화면: `[📊 통계] [✨ AI비서] [🎛️ 설정] [‹ 허브]`
  - 화면 전환 시 버튼이 불필요하게 늘어나지 않고 항상 4개로 유지되어 모바일 레이아웃 깨짐을 원천 방지.
- **워크스페이스 슬림 메타 바 신설**:
  - 개별 여행 제목, D-Day 뱃지, 일정 기간을 워크스페이스 상단 슬림 바로 우아하게 분리하고 `[경로 지도]`, `[동행 공유]` 퀵 버튼 배치.

#### 2. 📊 술술 통계 전용 모달 창 (`#modal-analytics`) 신설
- **통계 뷰 분리**: 허브와 워크스페이스 상단을 크게 차지하던 거대한 인라인 통계 카드를 걷어내고, 헤더 `📊` 버튼 터치 시 열리는 슬라이드업 모달 시트로 전면 개편.
- **듀얼 탭 대시보드**:
  - `[🌍 평생 여행 발자취]`: 총 여정, 방문 국가, 방문 도시, 여행 일수, 누적 지출, 기록 일기 6대 지표 + 대륙/비행 궤적 지도 연동 (`lifetime-analytics`).
  - `[✈️ 현재 여정 분석]`: 목표 예산 대비 소진율 프로그레스 바, 지출/예산, 방문 국가/도시, 다이어리/사진 현황 (`top-analytics`).
- **메인 화면 가독성 극대화**: 허브 진입 시 거대한 통계 블록 없이 곧바로 여행 카드 컬렉션이 시원하게 노출.
- **게이트키퍼 규격 보존**: 필수 DOM ID 27종(`lifetime-analytics`, `top-analytics` 등) 100% 온전히 유지.

#### 3. 🧸 PWA 홈 앱 아이콘 캐시 무효화 & 스마트폰 OS 갱신 가이드
- `index.html`, `manifest.webmanifest`, `sw.js`의 모든 아이콘 경로에 버전 쿼리 파라미터(`?v=1.1.3`) 부여.
- 서비스 워커 캐시를 `st-shell-v1.1.3`으로 갱신하고 마스커블 아이콘 사전 캐싱 목록 편입.
- PWA 설치 안내 모달 및 환경설정에 **"모바일 OS(iOS/Android) 특성상 기존에 홈 화면에 추가했던 아이콘은 정적 비트맵으로 고정되므로, 기존 아이콘 삭제 후 [홈 화면에 추가] 1회 재등록 시 새 곰돌이 아이콘이 즉시 반영된다"**는 친절한 비주얼 가이드 배너 탑재.

## [v1.1.2] - 2026-09-06
### 🔑 Gemini API 키 저장 신뢰도 확보 & 전역 토스트·실시간 연결 테스트 엔진 탑재
술술 오도미터 순차 올림 원칙(`v1.1.1` → `v1.1.2`)에 따라, API 키 저장 시 발생하던 전역 토스트 미정의 크래시를 완벽히 해결하고, 저장 피드백·실시간 상태 뱃지·마스킹 프리뷰·눈 표시 토글·실시간 연결 테스트를 탑재하여 사용자가 API 키 연동 상태를 100% 신뢰할 수 있도록 개선한 릴리즈.

#### 1. 🍞 전역 토스트 알림 엔진 (`showToast`) 공식 탑재
- **버그 해결**: `index.html` 내 25개 호출처에서 참조하던 `showToast()`가 선언되어 있지 않아 발생하던 `ReferenceError: showToast is not defined` 원천 해결.
- **다크/라이트 투톤 테마 반응형 토스트**: 최상단 z-[9999] 플로팅 알림창으로 모달 위에서도 선명하게 시각적 피드백 제공.
- 테마 전환, 데이터 백업/복원, API 키 저장, PWA 설치 가이드 등 전 영역의 사용자 액션에 즉각적인 인터랙티브 알림 제공.

#### 2. 🛡️ Gemini API 키 관리 UI/UX 대폭 강화
- **실시간 연동 상태 뱃지 (`#gemini-key-status-badge`)**:
  - API 키 등록 여부에 따라 `[✅ API 키 등록됨]`(초록) vs `[⚠️ 미등록 (오프라인 모드)]`(그레이) 실시간 시각화.
- **등록 키 마스킹 프리뷰 (`#gemini-key-preview-text`)**:
  - 저장된 키의 앞/뒤 자리와 총 자릿수(예: `AIzaSy••••4a2Z (39자)`)를 표시하여 키가 잘 보관되어 있는지 한눈에 확인 가능.
- **키 표시/숨김 눈 아이콘 토글 (`#btn-toggle-gemini-key`)**:
  - 비밀번호 마스킹(`type="password"`)과 일반 텍스트(`type="text"`)를 자유롭게 오가며 오탈자나 잘림 현상을 직접 육안으로 점검 가능.
- **저장 버튼 인터랙티브 피드백**:
  - `[저장]` 클릭 시 `[✅ 저장됨!]` 초록 애니메이션과 함께 즉각적인 성공 토스트 출력.
- **⚡ 실시간 Gemini 연결 테스트 버튼 (`#btn-test-gemini-key`)**:
  - Google Gemini 2.0 Flash 엔드포인트로 경량 핑(Ping)을 전송하여 발급받은 키의 유효성과 구글 API 서버 연결 상태를 즉석에서 판별.

#### 3. 🔄 데이터 무결성 및 인바리언트 규격 유지
- 27대 필수 DOM ID(`cfg-gemini-key`, `app-ver-badge` 등) 100% 보존 및 `modal-cfg-gemini-key`와의 양방향 동기화.
- `index.html`, `sw.js`, `kb-travel.js`, `CHANGELOG.md`, `술술트래블신록.md` 5개 파일 오도미터 순차 올림 완벽 일치.

## [v1.1.1] - 2026-09-06
### 🧸 공식 앱 아이콘 쇄신: 황금 날개 곰돌이 캐리어 & 술술 여행 마스코트 전면 탑재
술술다이어리 오도미터 순차 올림 원칙(`v1.1.0` → `v1.1.1`)에 따라, 기존의 획일적인 비행기/나침반 심볼을 걷어내고 사용자 제안 스타일을 100% 반영한 사랑스러운 **"황금 날개 달린 곰돌이 여행 캐리어 마스코트"**로 앱 공식 아이콘 및 PWA 에셋을 전면 쇄신한 릴리즈.

#### 1. 🧸 공식 브랜드 마스코트 캐릭터 아이콘 탄생
- **캐릭터 아이덴티티**:
  - 여행의 설렘을 상징하는 **황금 천사 날개**와 사랑스러운 갈색 곰돌이 형태의 **여행 캐리어/백팩 트롤리**.
  - 배 부분에는 술술트래블의 정체성을 담은 **술(酒) 도자기 병**, 낭만적인 **낚싯대**, 그리고 기차 여행을 뜻하는 **지하철/열차** 와펜 스티커 장착.
  - 배경은 은하수가 수놓아진 신비로운 우주와 푸른 지구 지평선으로, 전 세계 모든 여정을 안내하는 앱의 정체성을 담았습니다.
- **PWA 및 브라우저 파비콘 전 영역 동기화**:
  - `icons/icon-512.png` & `icons/icon-maskable-512.png` (512x512 고화질)
  - `icons/icon-192.png` & `icons/icon-maskable-192.png` (192x192)
  - `icons/apple-touch-icon.png` (iOS Safari 전용 192x192)
  - 브라우저 탭 `<link rel="icon" type="image/png" href="icons/icon-192.png">` 파비콘 연동.
- **앱 상단 헤더 로고 엠블럼 교체**:
  - 기존 폰트어썸 나침반 아이콘 대신, 곰돌이 캐리어 공식 엠블럼(`icons/icon-192.png`)을 상단 헤더 로고로 배치하여 앱의 브랜드 일체감 극대화.

#### 2. 🛡️ 술술 오도미터 순차 올림 규격 (`v1.1.0` → `v1.1.1`)
- `index.html`, `sw.js`, `kb-travel.js`, `CHANGELOG.md`, `술술트래블신록.md` 5개 소스 100% 동기화.

## [v1.1.0] - 2026-09-06
### 🔑 Google Gemini AI 무료 API 키 발급 가이드 & AI Studio 원클릭 연동 탑재
술술다이어리 오도미터 자릿수 올림 원칙(`v1.0.9` → `v1.1.0`, 뒷자리 9 도달 시 앞자리 +1 올림)에 따라, 사용자가 신용카드 등록 없이 1분 만에 평생 무료로 Gemini API 키를 발급받을 수 있도록 직관적인 4단계 비주얼 가이드와 Google AI Studio 원클릭 바로가기를 환경설정창 및 워크스페이스에 전면 탑재한 마이너 판올림 릴리즈.

#### 1. 🔑 Google Gemini API 무료 발급 가이드 및 원클릭 바로가기 지원
- **Google AI Studio 원클릭 바로가기**:
  - 환경설정 모달(`#modal-settings`) 내에 `[Google AI Studio에서 무료 API 키 발급받기 (새 창)]` 버튼을 장착하여 터치 한 번으로 공식 발급 콘솔(`aistudio.google.com/app/apikey`)에 즉시 연결.
- **1분 만에 끝나는 초간단 4단계 발급 안내**:
  1. **구글 로그인**: 신용카드/결제 정보 등록 없이 일반 개인 Google 계정으로 100% 평생 무료 이용 가능.
  2. **키 생성**: 상단 `[Create API key]` 클릭.
  3. **키 복사**: 생성된 `AIzaSy...` 키 복사.
  4. **술술트래블 등록**: 키를 붙여넣고 `[저장]` 누르면 AI 30분 단위 일정 기획 및 포토 감성 윤문 기능 무제한 연동 완료.
- **보안 및 개인정보 보호 안내**:
  - 입력된 API 키는 외부 중앙 서버로 전송되지 않고 오직 사용자의 브라우저 로컬 저장소(`localStorage`)에만 안전하게 보관됨을 보증.
- **워크스페이스 연동 지원**:
  - 상세 워크스페이스의 [동기화/설정] 탭 내에도 `[무료 키 발급 (Google AI Studio)]` 버튼을 추가 배치하여 어디서든 편리하게 접근 가능.

#### 2. 🛡️ 술술 오도미터 자릿수 올림 규격 (`v1.0.9` → `v1.1.0`)
- Semantic Versioning 및 술술 릴리즈 헌장 규칙("제일 뒷자리 9 도달 시 앞자리 올림 리셋")에 따라 `v1.0.9` $\rightarrow$ `v1.1.0`으로 순차 전환.
- `index.html`, `sw.js`, `kb-travel.js`, `CHANGELOG.md`, `술술트래블신록.md` 5개 소스 100% 동기화 완료.

## [v1.0.9] - 2026-09-06
### 📱 모바일 뷰포트 헤더 슬림화 & PC-스마트폰 GitHub Gist 클라우드 동기화 엔진 구축
술술다이어리 오도미터 순차 올림 원칙(`v1.0.8` → `v1.0.9`)에 따라, 360px~393px 모바일 스마트폰 화면에서 발생하던 가로 스크롤 및 뷰포트 터짐 현상을 근본적으로 해결하고, PC와 스마트폰 간에 데이터를 자유롭게 주고받을 수 있는 GitHub Gist 2-way 동기화 엔진을 구축한 릴리즈.

#### 1. 📱 모바일 헤더 슬림화 & 4대 핵심 액션 버튼 정돈
- **모바일 뷰포트 헤더 슬림화**:
  - 우측 액션 클러스터를 모바일 최적 4대 필수 버튼인 **`[ 📊 통계 ]`**, **`[ ✨ AI비서 ]`**, **`[ 🎛️ 설정 ]`**, **`[ + 추가 ]`**로 정돈.
  - 테마 전환 버튼(`☀️/🌙`)과 PWA 구동 상태 표기를 `#modal-settings` 내부로 이관하여 헤더 가로 공간을 120px 이상 획기적으로 절약.
  - `updatePwaUiState()`가 헤더의 `#btn-native-install`을 동적으로 확장(`flex`)하여 발생하던 가로 터짐 결함을 원천 차단 (헤더 버튼은 상시 `hidden` 유지, 설정 모달의 `#settings-pwa-status` 뱃지로 상태 전환).
- **글로벌 비행 궤적 지도 인터랙티브 맵 분산 배치**:
  - 전역 헤더에 단독 버튼으로 노출되던 세계 지도 뷰어를 개별 여행 카드(리스트뷰/그리드뷰 양쪽의 `[🗺️ 경로 지도]` 버튼), 상세 워크스페이스 상단 대시보드, 그리고 환경설정 모달 내 메뉴로 합리적 재배치.
- **모바일 가로 오버플로우 방지 CSS 전역 적용**:
  - `html, body { overflow-x: hidden; width: 100%; max-width: 100vw; box-sizing: border-box; }` 스타일을 주입하여 스마트폰 환경에서 한 픽셀의 오차도 없이 좌우 밀림 현상 방지.

#### 2. ☁️ 하이브리드 듀얼 데이터 동기화 아키텍처 (Zero-Backend URL Share + GitHub Gist Sync)
- **동행자 공유 (Zero-Friction Companion Share)**:
  - 친구나 가족과 여행 일정을 함께 볼 때는 번거로운 GitHub 계정 가입이나 PAT 발급이 필요 없는 **100% 무설치 URL 압축 패킹 공유(`exportActiveTripShareLink`)**를 유지하여 카카오톡 링크 1번 터치로 상대방 기기에 즉각 여행 카드 복제.
- **내 PC ↔ 스마트폰 간 양방향 클라우드 동기화 (GitHub Gist Sync)**:
  - 사용자가 설정 모달(`modal-settings`)에 GitHub Personal Access Token (PAT)을 1회 등록해두면, Secret Gist를 통해 PC와 모바일 간에 100% 무료·무제한 양방향 데이터 백업/복원 지원.
  - `syncToGist()`: 현재 로컬의 모든 여행 데이터를 Secret Gist에 안전하게 암호화 업로드 (Gist ID 자동 생성 및 로컬 저장).
  - `syncFromGist()`: 원격 Gist의 최신 여행 데이터를 스마트폰이나 PC로 즉시 내려받아 로컬 스토어 갱신 및 뷰 리프레시.
  - 설정 모달 내 동기화 연결 상태 뱃지(`#gist-sync-status-badge`) 및 마지막 동기화 일시 표시.

#### 3. 🛡️ 술술 불변 법칙 (Invariant R-1 ~ R-15) 및 게이트키퍼 100% 통과
- `tools-verify.ps1`의 27개 필수 DOM ID (`app-ver-badge`, `btn-native-install`, `header-trip-name` 등) 무결성 100% 보존.
- Microsoft Edge V8 Headless 렌더링 런타임 에러 0건 검증 완료.

## [v1.0.8] - 2026-09-06
### 🎯 시인성 전면 쇄신 & Sulsul-Diary Two-Tone (라이트 그레이 & 딥 블랙) 테마 시스템 구축
술술다이어리 오도미터 순차 올림 원칙(`v1.0.7` → `v1.0.8`)에 따라, WCAG AA 4.5:1+ 고대비 시인성 표준을 100% 충족하도록 텍스트-배경 대비를 전면 쇄신하고, Sulsul-Diary 정통 2-Tone 컬러 테마(애플 포그 라이트 그레이 `#f5f5f7` 및 딥 오닉스 블랙 `#0b0c0e`) 엔진을 구축한 릴리즈.

### 🌟 신규 기능 및 개선 사항 (Added & Improved)
- **[UI/UX] Sulsul-Diary Two-Tone Theme System (라이트 그레이 & 딥 블랙) 엔진 구축**:
  - **Light Gray (Apple Fog Canvas)**: `--bg: #f5f5f7`, `--surface: #ffffff`, `--line: #d6d6d6`, `--ink: #1d1d1f` (Apple Space Black), `--ink2: #555555`, `--accent: #a2601b` (Whisky Gold).
  - **Deep Black (Deep Onyx Luxury)**: `--bg: #0b0c0e`, `--surface: #16181d`, `--line: rgba(255,255,255,0.08)`, `--ink: #ededed` (Off-white), `--ink2: #a1a1aa`, `--accent: #d4af37` (Champagne Gold).
  - `localStorage.getItem('st_theme')` 기반 영구 테마 보관 및 `<head>` 직행 스크립트로 깜빡임(FOUC) 100% 방지.
- **[헤더 & 설정] 원클릭 테마 토글 버튼 & 환경설정 테마 스위처 카드 탑재**:
  - 최상단 앱 헤더: `[v1.0.8]` 뱃지 옆에 `[☀️/🌙]` 원클릭 테마 전환 버튼(`#header-btn-theme`) 배치.
  - 설정창(`#modal-settings`): `[☀️ 라이트 그레이]` / `[🌙 딥 블랙]` 직관적 2구 선택 카드 구축.
  - 브라우저 상단 시스템바 `<meta name="theme-color">` 실시간 동기화.
- **[시인성 쇄신] WCAG AA/AAA 초고대비 UI 가독성 전면 개선**:
  - PWA 설치 안내 모달(`#modal-install-guide`): 어두운 그라디언트 내 다크 그레이 텍스트 및 노란색 폰트 시인성 실패 문제를 완벽 해소.
  - 고대비 전용 테마 배너(`.theme-banner`) 및 플랫폼 탭(`.tab-install-active` / `.tab-install-inactive`) 도입으로 명암비 최대 21:1 달성.
  - 상태 필터(`.hub-tab-active`), 네비게이션 탭(`.nav-tab-active`), 서브탭(`.subtab-active`)을 CSS 변수 기반 시맨틱 클래스로 일원화하여 두 톤 모두에서 선명한 텍스트 가독성 확보.
- **[무결성 검증] Gatekeeper 4단계 전 관문 통과 및 Headless Edge V8 런타임 무오류 달성**:
  - `tools-verify.ps1` 4개 게이트 및 27대 필수 DOM ID 100% 보존 통과.

## [v1.0.7] - 2026-09-06
### 🎯 술술다이어리 웜 크림 럭셔리 테마 이식 & 상단 헤더·필터·AI 여행 생성 및 서버리스 공유 아키텍처
술술다이어리 오도미터 순차 올림 원칙(`v1.0.6` → `v1.0.7`)에 따라, 술술다이어리의 웜 크림 아이보리 럭셔리 라이트 테마와 상단 레이아웃을 전격 이식하고 다차원 필터/검색, 컨셉 태그 및 버킷리스트 기반 AI 30분 맞춤 일정 자동 설계, 남미 예제 삭제/복원, 100% 서버리스 URL 데이터 패킹 공유 아키텍처를 완비한 릴리즈.

### 🌟 신규 기능 및 개선 사항 (Added & Improved)
- **[UI/UX] 술술다이어리 웜 크림 아이보리 에디토리얼 럭셔리 테마 전면 이식**:
  - 부드러운 웜 크림 캔버스(`#f7f6f2`), 순백 서피스(`#ffffff`), 섬세한 베이지 테두리(`#e8e2d5`), 딥 에스프레소 차콜 텍스트(`#1c1917`), 위스키 앰버 골드 시그니처 엑센트(`#a2601b`) 완비.
  - `Cormorant Garamond` 및 `Playfair Display` 세리프 타이포그래피 로고 장착.
- **[헤더 재배치] 사용자 요청 규격 최상단 헤더 액션 클러스터 재정렬**:
  - 좌측: `Sulsul Travel` 세리프 로고 + 인생 다이어리 서브타이틀.
  - 우측: `[v1.0.7]` 뱃지 $\rightarrow$ `[📊 통계]` $\rightarrow$ `[🗺️ 구글맵]` $\rightarrow$ `[🎛️ 설정]` $\rightarrow$ `[+ 추가]` 순서 완벽 정렬.
- **[필터 시스템] 대규모 여행 아카이브 확장을 위한 상태 탭 & 다차원 검색/필터 툴바**:
  - 상태 탭 바: `[전체 N]`, `[진행중 N]`, `[예정 N]`, `[완료 N]`, `[버킷리스트 N]` 실시간 카운팅 연동.
  - 정밀 필터 툴바: 실시간 텍스트 검색창(`#hub-search-input`), 방문 국가 드롭다운, 여행 컨셉 드롭다운, 정렬(최신/일정/예산) 및 필터 초기화 버튼.
  - 듀얼 보기 모드 전환: 카드 격자 뷰 $\leftrightarrow$ 술술다이어리 스타일 럭셔리 가로형 리스트 뷰 원클릭 전환.
- **[여행 생성 모달 고도화] 컨셉 멀티 칩, 버킷리스트 메모 및 AI 30분 맞춤 일정 자동 설계 탑재**:
  - 8대 여행 컨셉 멀티 칩 선택 UI (`🎒 배낭`, `👑 럭셔리`, `👨‍👩‍👧 가족`, `🍽️ 미식`, `💰 가성비`, `🏞️ 대자연`, `🏛️ 문화`, `🧘 힐링`).
  - 가고픈 여행지/버킷리스트 자유 메모창 제공.
  - AI 자동 설계 체크 시 여행 등록과 동시에 30분 단위 추천 스팟 코스 즉시 자동 생성 (`generateAutoSpotsForTrip`).
- **[설정창 신설] 남미 22일 가이드 예제 삭제/복원 & Google Gemini API 키 통합 관리**:
  - `[🗑️ 남미 22일 예제 가이드 삭제]`: 나만의 여행만 심플하게 관리할 수 있도록 초기 샘플 안전 제거.
  - `[✨ 남미 22일 예제 가이드 복원]`: 언제든 지식 베이스 원본 가이드로 22일 완성 샘플 즉각 복구.
- **[서버리스 아키텍처] Zero-Backend URL 압축 패킹 원클릭 동행 공유 (`exportTripAsShareUrl` / `checkUrlShareImportOnStartup`)**:
  - 외부 중앙 데이터베이스 서버 없이도 `LZ-String` 압축을 통해 단일 URL 해시(`#share=...`)로 여행 카드 전체를 패킹하여 카카오톡 전송 지원.
  - 수신자가 링크를 열면 브라우저 로컬 스토리지에 동일 여행 카드가 즉시 복제 및 등록.

---

## [v1.0.6] - 2026-09-06
### 🎯 술술다이어리 실록 & 레슨런드 기반 5대 핵심 아키텍처 개선 (API 키 정제, AI 타임아웃, 폼 Dirty 가드, 방향키 탐색, 빈상태 럭셔리 UX)
술술다이어리 오도미터 순차 올림 원칙(`v1.0.5` → `v1.0.6`)에 따라, 술술다이어리의 기술 실록(`술술실록.md`)과 축적된 교훈(`레슨런드_및_버전규칙.md`)을 면밀히 분석하여 모바일/데스크톱 크로스플랫폼 안정성을 극대화한 핵심 아키텍처 쇄신 릴리즈.

### 🌟 신규 기능 및 개선 사항 (Added & Improved)
- **[실록 4.3.9 차용] API 키 제로위드 공백 및 특수문자 전역 정제 (`cleanApiKey`)**:
  - 모바일 브라우저나 메신저에서 Gemini API 키 복사 시 눈에 보이지 않는 유령 문자(`\u200B`~`\u200D`, `\uFEFF`), 따옴표, 줄바꿈이 유입되어 발생하던 구글 AI `400 API_KEY_INVALID` 오류 원천 차단.
  - API 키 저장 시(`saveGeminiKey`), State 초기화 시, 텍스트/비전 API 호출 시 실시간 자동 정제 적용.
- **[실록 4.3.9 차용] AI 멀티 모델 빠른 전환 및 10초/12초 타임아웃 방어 (`AbortController`)**:
  - `fetch` 요청 시 무한 로딩 스피너 프리징을 방지하기 위해 `AbortController` 기반 모델당 10초(텍스트 생성) / 12초(비전 OCR) 하드 타임아웃 장착.
  - 구글 서버 지연 발생 시 즉시 요청을 중단하고 1초 만에 차순위 모델(`gemini-2.5-flash` → `gemini-2.0-flash` → `gemini-1.5-flash`)로 신속 폴백.
- **[실록 4.4.1 & 4.4.4 차용] 편집창 Dirty State 이탈 방어 (`isModalFormDirty` / `safeCloseModal`) & 350ms Scrim 연타 쓰로틀**:
  - 여행 생성, 스팟 등록, 가계부 지출 입력 중 사용자가 실수로 배경(Scrim)을 터치하거나 취소/ESC를 눌렀을 때 작성 중인 내용이 유실되지 않도록 확인 팝업(`confirm`) 발화.
  - 버튼 조작 중 미세한 터치 오차로 모달이 닫히는 현상을 차단하는 350ms 쿨다운 쓰로틀 가드 탑재.
- **[실록 4.4.4 차용] 데스크톱/태블릿 PC 키보드 좌우 방향키(`ArrowLeft` / `ArrowRight`) 탐색 지원**:
  - 입력창 포커스가 없는 상태에서 좌우 방향키 입력 시 22일 일차 다이어리를 매끄럽게 연속 탐색(Day 전환)하고 피드백 토스트 표시.
- **[실록 4.4.1 & 4.4.2 차용] 빈 상태(Empty State) 럭셔리 엠블럼 & Direct CTA 버튼 표준화**:
  - 여행 카드 목록 및 가계부 지출 목록이 0건일 때 썰렁한 1줄 텍스트 대신 다크 럭셔리 원형 엠블럼, 명확한 온보딩 가이드, 직관적 액션 버튼(`[+ 새 여행 만들기]`, `[✨ 샘플 복구]`, `[+ 첫 지출 등록하기]`, `[영수증 자동 스캔]`) 전면 강화.
  - 브라우저 로컬 스토리지 한도 초과 시 친절한 안내를 제공하는 스토리지 쿼터 방어 토스트 장착.

---

## [v1.0.5] - 2026-09-06
### 🎯 술술다이어리 기반 PWA 시작 시 원클릭 자동 설치 & 인앱 브라우저 탈출 및 다크 럭셔리 UI/UX 고도화
술술다이어리 오도미터 순차 올림 원칙(`v1.0.4` → `v1.0.5`)에 따라, 이미 검증된 술술다이어리의 PWA 설치 아키텍처와 다크 럭셔리(Dark Luxury) 톤앤매너를 술술트래블에 전격 이식한 메이저 UX 쇄신 릴리즈.

### 🌟 신규 기능 및 개선 사항 (Added & Improved)
- **앱 시작 시 스마트 PWA 설치 온보딩 (`checkStartupInstallOnboarding`)**:
  - 앱 첫 진입 시 미설치 사용자에게 자동으로 스마트 설치 모달을 띄워 브라우저 캐시 삭제 시 여행 기록 소실을 방지하고 즉각 설치를 유도.
  - Sulsul-Diary 호이스팅 감지 패턴(`isInstalled`, `isIOS`, `inApp`)을 완벽히 이식하여 TDZ 오류 방지.
- **원클릭 네이티브 설치 프롬프트 직결 (`triggerNativeInstall`)**:
  - Android 및 PC Chrome/Edge 환경에서 복잡한 수동 설명 대신 골드 액션 버튼(`[📲 지금 바로 홈 화면에 앱 설치하기]`) 원클릭으로 브라우저 공식 `beforeinstallprompt`를 즉각 실행.
  - 설치 완료 시 `✓ PWA 구동 중` 상태로 실시간 전환.
- **인앱 브라우저 감지 및 Android Chrome Intent 탈출 지원**:
  - 카카오톡, 네이버 앱, 인스타그램, 페이스북, 라인 등 PWA 설치가 차단되는 인앱 브라우저를 실시간 감지하여 경고 및 전용 탈출 링크 제공.
  - Android 사용자를 위한 1-클릭 크롬 브라우저 전환(`intent://...#Intent;scheme=https;package=com.android.chrome;end`) 및 주소 복사 버튼 탑재.
- **메인 허브 상단 스마트 웰컴 배너 (`#smart-welcome-banner`)**:
  - 미설치 시 허브 대시보드 상단에 샴페인 골드 그라데이션 배너 노출 (`💡 시작 가이드 | 홈 화면 설치 (저장소 영구 보호) | 📲 터치 한 번으로 홈 화면에 앱 설치하기 [앱 설치] [✕]`).
  - 설치 완료 시 또는 닫기 클릭 시 세션 스토리지 기반 자동 숨김 처리.
- **다크 럭셔리 (Dark Luxury) 톤앤매너 & 버튼 디자인 전면 고도화**:
  - 딥 옵시디언(`080b12`)과 샴페인 골드(`D4AF37`)를 결합한 `.btn-gold`, `.btn-surface`, `.pulse-gold` 입체 버튼 시스템 도입.
  - `#modal-install-guide`에 `🌟 WELCOME TO SULSUL TRAVEL` 럭셔리 헤더 배너 및 정밀 iOS 사파리 3단계 공유 SVG 아이콘 탑재.

---

## [v1.0.4] - 2026-09-06
### 🎯 3대 핵심 혁신 기능 전면 탑재: 실시간 GPS 스팟 레이더, Gemini Vision 영수증 OCR, 1-클릭 PDF 여행 보고서 & 포토북
술술다이어리 오도미터 순차 원칙(`v1.0.3` $\rightarrow$ `v1.0.4`)에 따라 로드맵 상의 3대 핵심 혁신 기능 전격 구현 릴리즈.

### 🌟 신규 기능 및 개선 사항 (Added & Improved)
- **오프라인 & 실시간 GPS 스팟 매칭 레이더 (`#gps-radar-card`)**:
  - `navigator.geolocation` API 및 하버사인(Haversine) 구면 삼각 거리 공식 연동.
  - 현재 GPS 위치 기준 가장 가까운 관광지/맛집/투어 스팟 실시간 탐색 및 거리/도보 소요 시간 계산 (예: `📍 180m 앞 (도보 2분)`).
  - 국내 및 실내에서도 남미 주요 거점(쿠스코 아르마스 광장, 마추픽추, 부에노스아이레스, 이과수, 리우 등)의 위치를 즉시 시뮬레이션할 수 있는 **남미 8대 거점 모의 GPS 시뮬레이터** 탑재.
  - [➕ 오늘 일정에 즉시 추가] 및 [🗺️ 구글 지도 길찾기] 원클릭 인터랙션 제공.
- **Gemini Vision 기반 영수증/티켓 사진 Multimodal OCR 자동 가계부**:
  - 다통화 가계부 및 지출 등록 모달에서 영수증, 비행기 티켓, 관광지 입장권 사진 촬영/업로드 지원.
  - HTML5 캔버스 이미지 정규화(최대 800px 최적화 압축) 및 Base64 인코딩.
  - `gemini-2.5-flash` $\rightarrow$ `gemini-2.0-flash` $\rightarrow$ `gemini-1.5-flash` 3-Tier Multimodal Vision Fallback 체인 구축.
  - 영수증에서 상호명, 카테고리, 결제 통화(`USD`, `KRW`, `ARS`, `PEN`, `CLP`, `BRL` 등), 결제 금액, 일자를 정밀 추출하여 가계부 입력 폼 자동 완성.
  - 오프라인 또는 API 키 미설정 시에도 즉시 체험 가능한 남미 스마트 모의 OCR Fallback 제공.
- **여행 완료 후 1-클릭 PDF 여행 보고서 및 포토북 내보내기 (`#modal-pdf-report`)**:
  - 워크스페이스 상단 및 허브에서 접근 가능한 인생 여행 완주 리포트 전용 모달 탑재.
  - 품격 있는 커버(여행명, 기간, 방문국 국기, 총 지출, 여행 모토), 종합 통계(카테고리별 지출, 아르헨티나 MEP 우대 환율 절감액), 일차별 타임라인 요약, 감성 일기 및 3:4 정규화 포토 갤러리 매거진 스타일 렌더링.
  - `@media print` 전용 A4 고해상도 인쇄 레이아웃 지원으로 브라우저 [인쇄 / PDF로 저장] 원클릭 출력.
  - 영구 보관용 독립형 HTML 보고서 파일 다운로드 기능 병행 제공.

---

## [v1.0.3] - 2026-09-06
### 💎 대규모 품질 및 UX 혁신: 모던 다크 럭셔리, Leaflet 드릴다운 지도, 안전 삭제 모달, 공통 클라우드 DB 연동
술술다이어리 오도미터 순차 원칙(`v1.0.2` $\rightarrow$ `v1.0.3`)에 따른 전면 품질 혁신 릴리즈.

### 🌟 신규 기능 및 개선 사항 (Added & Improved)
- **모던 다크 럭셔리(Modern Dark Luxury) 디자인 전면 쇄신**:
  - 딥 옵시디언(`080b12`) 캔버스, 세련된 서페이스 카드(`#0f1422`), 골드 앰버와 에메랄드 미세 액센트 적용.
  - 매끄러운 글래스모피즘(`backdrop-blur-xl bg-[#080b12]/90`) 적용 및 모바일 44px+ 터치 타깃 확보.
- **Pretendard 웹폰트 최신 CDN 연동 & 타이포그래피 무결성 보장**:
  - 100% 순수 UTF-8 인코딩 및 다중 시스템 폰트 폴백 스택 구축으로 텍스트 및 특수기호 깨짐 원천 방어.
  - 가독성을 극대화한 계층적 타이포그래피(제목, 메타, 본문 대비 강화).
- **파괴적 액션 방어: 2단계 안전 삭제 확인 모달 (`#modal-confirm-delete`)**:
  - 여행 카드, 스팟, 가계부 지출, 포토 삭제 시 즉시 지워지지 않고 대상명과 파괴 경고를 고지하는 전용 확인 모달 도입.
  - 사용자 실수에 의한 소중한 여행 기록 유실 원천 차단.
- **PWA 앱 설치 마스터 가이드 (`#modal-install-guide`) & 네이티브 설치 연동**:
  - iOS Safari(공유 $\rightarrow$ 홈 화면에 추가), Android Chrome/삼성인터넷, PC Edge/Chrome 3대 플랫폼별 시각 안내 탑재.
  - 브라우저 `beforeinstallprompt` 이벤트 연동으로 지원 기기에서 상단 [📲 앱 설치] 원클릭 버튼 자동 활성화.
- **동행자 실시간 공통 클라우드 DB 연동 & 룸코드(Room Code) 공유 (`#modal-share-room`)**:
  - 여행별 고유 룸코드(예: `SA-2026`) 발급 및 1클릭 카카오톡/초대 링크 복사 기능 구축.
  - 동행자가 링크 접속(`?room=...`) 시 해당 여행 다이어리에 즉시 자동 참여 및 `[👥 동행 공유 중]` 상태 연동.
- **Leaflet.js 기반 인터랙티브 세계 $\rightarrow$ 거점 도시 드릴다운 지도 (`#route-interactive-map`)**:
  - 세계 전체 비행 노선(인천 $\rightarrow$ LA $\rightarrow$ 리마 $\rightarrow$ 쿠스코 $\rightarrow$ 마추픽추 $\rightarrow$ 우유니 $\rightarrow$ 부에노스 $\rightarrow$ 이과수 $\rightarrow$ 리우) 골든 궤적 시각화.
  - 지도 마커 또는 상단 도시 알약 버튼 클릭 시 부드러운 카메라 줌인(`flyTo`) 및 거점 도시 스펙 인스펙터 연동.
  - 일정 내 모든 스팟 및 거점 도시에 **구글 지도(Google Maps) 실시간 길찾기 링크** 다이렉트 연동.

---

## [v1.0.2] - 2026-09-06
### 🚀 대규모 아키텍처 개편: 인생 여행 다이어리 & 멀티 트립 허브 (Lifetime Travel Hub)
단일 여행 뷰어에서 평생의 여행을 기록하고 관리하는 **"인생 여행 다이어리 (Lifetime Travel Diary)"** 멀티 트립 플랫폼으로 대대적 아키텍처 전환 완료 (술술 오도미터 버전 원칙에 따라 `v1.0.1` $\rightarrow$ `v1.0.2`로 순차 릴리즈).

### 🌟 신규 기능 (Added)
- **인생 여행 허브 대시보드 (`#view-hub`, `#lifetime-analytics`)**:
  - 누적 여행 수, 전 세계 방문 국가 수, 방문 도시 수, 평생 여행 총경비 실시간 집계.
  - 감성적인 트립 카드 그리드(`#trip-cards-grid`): 커버 이모지, 여행지, 일정(D-Day 또는 여행 완료), 총예산, 진행바, 태그 표시.
  - 간편한 트립 카드 삭제/관리 액션.
- **새 여행 만들기 (`#modal-create-trip`)**:
  - 여행 제목, 시작일/종료일, 기준 통화(7대 통화), 총 예산, 방문 국가 및 여행 스타일(힐링, 어드벤처, 문화탐방 등) 설정.
  - 등록 시 고유 ID 발급 및 인생 허브에 즉시 동기화.
- **AI 30분 단위 일정 자동 추천 & 신규 여행 연동**:
  - 신규 생성된 빈 여행 카드 진입 시 **Gemini AI 원클릭 추천 모달** 연동.
  - 설정된 국가·일정·스타일에 맞춰 일자별 30분 단위 추천 일정을 자동 생성하여 카드에 주입.
- **22일 남미 황금 대종단 마스터피스 맛보기 샘플 시드 (`trip_sa_showcase_22d`)**:
  - 최초 진입 사용자 및 모든 사용자가 즉시 경험할 수 있는 완성형 22일 남미 여행 쇼케이스 내장.
  - **22일 75개 이상의 30분~1시간 단위 초정밀 타임라인**: 10/11 LA 출발부터 페루(리마/이카/쿠스코/마추픽추), 볼리비아(라파스/우유니 2박3일), 칠레(아타카마), 아르헨티나(부에노스아이레스), 이과수 국립공원(아르헨/브라질 양측), 브라질(리우데자네이루)까지 전 구간 일정·소요경비·실전 팁 망라.
  - **12대 필수 예약 포털 다이렉트 가이드**: 마추픽추 공식 티켓, 잉카레일, 볼리비아 비자, 이과수 국립공원, 그리스도상 트레인 등 공식 사이트 바로가기 및 예약 팁 탑재.
  - **8대 핵심 도시 가이드**: 치안 등급, 환전 팁, 긴급 연락처, 필수 방문 스팟 안내.
  - **인터랙티브 동적 루트 맵**: 8개 거점 핀 클릭 시 해당 도시 정보 및 일자 바로가기 연결.
- **스토리지 스키마 업그레이드 (`st_trips_v2`)**:
  - 기존 `st_current_trip`에서 멀티 트립 구조로 데이터 무손실 자동 마이그레이션.
  - 쇼케이스 여행(`trip_sa_showcase_22d`) 불변 보존 회로 탑재.

---

## [v1.0.1] - 2026-09-06
### 🐛 긴급 버그 수정 (Critical Fixes)
- **모달(Bottom Sheet) 오버레이 레이어 뷰포트 점유 및 전체 클릭 먹통 버그 원천 해결**:
  - `modal-spot`, `modal-expense`, `modal-ai-trip`, `modal-ai-chat` 등 4개 모달 컨테이너가 닫힘 상태(`.sheet-closed`)일 때 `fixed inset-0 z-50` 영역 전체를 차지하여 하위의 모든 버튼("시간표", "전체 펼치기", "+ 스팟 추가", 탭 네비게이션) 클릭을 가로채던 결함 수정.
  - `.sheet-closed`에 `display: none !important; visibility: hidden !important; pointer-events: none !important;` 및 `transform: translateY(100vh)`를 부여하여 닫힘 상태에서 클릭 관통 및 오프스크린 완전 은폐 보장.
  - 데스크톱 중앙 정렬(`sm:items-center`) 시 모달 상단이 화면 하단에 삐져나오던 시각 결함 해결.
- **ESC 키 전역 모달 닫기 지원**:
  - 키보드 `Escape` 키 입력 시 열려 있는 모든 모달 시트를 즉시 안전하게 닫도록 이벤트 리스너 추가.
  - 모달 오픈 시 배경 스크롤 락(`overflow: hidden`), 닫힘 시 자동 해제 처리.
- **Day 일정 타임라인 "시간표" 버튼 인터랙션 강화**:
  - 일자별 "시간표" 버튼을 독립된 터치 타깃 버튼(`bg-[#1a233a] border border-[#283554] cursor-pointer`)으로 시각화 개선.
  - 일차 제목 클릭 시에도 타임라인 아코디언이 즉시 토글되도록 UX 향상.

---

## [v1.0.0] - 2026-09-06
### 🎉 공식 첫 런칭 (Initial Official Release)
**술술다이어리(Sulsul-Diary)**의 엔터프라이즈 프론트엔드 오케스트레이션 아키텍처를 차용한 100% 무서버(Zero-Backend), 오프라인 퍼스트(Offline-First) 여행 어시스턴트 & 데일리 다이어리 웹앱 공식 런칭.

### 🌟 신규 기능 (Added)
- **상단 실시간 종합 통계 대시보드 (Top Analytics Banner)**:
  - 총 예산 대비 지출액 및 소진율 실시간 프로그레스 바 (`#top-analytics`)
  - 여행 진행도 (D-Day 진행 바 및 일차 표시)
  - 방문 국가 & 도시 수 자동 집계
  - 데일리 다이어리 작성 편수 및 등록 사진 수 실시간 연동
- **30분 단위 스마트 일정 플래너 (Smart Itinerary Planner)**:
  - 10월 11일(22일 풀 플랜) & 10월 12일(21일 최적화 플랜) 남미 황금 코스 탑재
  - 일자별 30분~1시간 단위 타임라인 아코디언 (개별/전체 펼치기 지원)
  - 30분 단위 일정 수동 추가 및 삭제 기능
- **Gemini Multi-Model Fallback Engine**:
  - `gemini-2.5-flash` ➔ `gemini-2.0-flash` ➔ `gemini-1.5-flash` 3단계 자동 폴백 회로
  - 사용자 목적지·기간·테마 기반 30분 단위 추천 일정 자동 생성
  - 1:1 AI 여행 어시스턴트 실시간 챗봇 인터페이스
- **Smart Draft (`[초안]`) 시스템**:
  - AI가 추천한 일정 및 코스 항목에 `[초안]` 배지 자동 부여
  - 사용자가 확인 후 터치 한 번으로 확정(`isDraft: false`) 또는 자유로운 커스텀 수정
- **다통화 실시간 가계부 & 아르헨티나 MEP 우대 환율 스위치**:
  - 7대 통화 지원: KRW, USD, PEN(솔), ARS(페소), BRL(헤알), EUR, JPY
  - 외국인 관광객 신용카드 우대 환율(MEP) 원클릭 토글 스위치 탑재
  - 카테고리별(식비, 숙박, 교통, 투어, 쇼핑, 기타) 지출 내역 및 원화 자동 환산
- **3:4 캔버스 자동 정규화 포토 다이어리 & 감성 에세이 작가**:
  - 브라우저 Canvas API 기반 3:4 규격 리사이징 및 경량화(WebP/JPEG)로 로컬 스토리지 쿼터 방어
  - 키워드 기반 AI 감성 여행 에세이 자동 윤문 기능
- **스마트 패킹 & 여행 준비 체크리스트**:
  - 여권, ESTA, 고산병 약, 어댑터 등 남미 특화 체크리스트 내장 및 실시간 진행률 연동
- **내장 지식 베이스 (`kb-travel.js`)**:
  - LA 2일 + 페루(리마/이카/쿠스코/마추픽추) + 볼리비아(우유니) + 아르헨티나(부에노스아이레스) + 이과수 폭포 + 브라질(리우) 22일 풀 코스 시드 탑재

### 🏗️ 아키텍처 및 인프라 (Architecture)
- **Zero-Backend**: 외부 서버 없이 GitHub Pages 100% 무료 정적 웹 호스팅으로 배포
- **Offline-First PWA**:
  - `sw.js`: Stale-While-Revalidate 캐싱 전략 탑재
  - `manifest.webmanifest`: 192x192, 512x512, maskable, iOS apple-touch-icon 규격 충족
  - 로컬 스토리지 단일 진실 공급원(SSOT) 아키텍처
- **Dark Luxury Aesthetic**:
  - Deep Onyx (`#0b0f19`) 배경, Golden Amber 및 Emerald 포인트 컬러
  - OS 기본 3D 이모지를 배제하고 순수 벡터 스트로크 SVG 아이콘 시스템 적용

### ✅ 검증 (Verification)
- Headless Microsoft Edge V8 런타임 구동 검증 통과 (런타임 에러 0건)
- PWA 오프라인 캐시 및 홈 화면 설치 규격 통과
- GitHub Pages 원격 저장소(`https://github.com/ysparkbc37D/Sulsul-Travel.git`) 배포 완료
