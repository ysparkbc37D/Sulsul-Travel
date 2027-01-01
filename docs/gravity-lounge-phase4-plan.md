# 확장 4단계 설계 기준: 계정 · 공개 라운지 중력맵 (2027-01-01 확정)

> 사용자 결정 반영 (v3.1.0 로컬 중력맵 선행 구현 시점):
> 1. **구현 순서**: 계정·서버 없이 내 기록만으로 동작하는 **로컬 '내 중력맵'**(`TravelGravity.buildGravityMapModel`, `GravityMapUI`)을 먼저 배포·검증한다.
> 2. **계정·라운지 백엔드**: 기존 공동 계획 자산(`backend/supabase-travel.sql`, `js/infrastructure/collaboration/supabase-travel-service.js`)을 확장·재사용한다.
> 3. **유료 구조**: **트래블 단독 무료/유료 구조**로 설계하되, 추후 술술 플러스 등 패밀리 통합이 가능하도록 권한·구독 판정 경계를 분리한다.

## 1. 프라이버시 경계 (절대 규칙)

- 비공개 기록(`State.trips[].journals`, `activityRecords`, `momentEntries`, `expenses`, `visibility === 'private'` 에세이)은 서버 공개 테이블·중력 집계에 **절대** 업로드·포함하지 않는다.
- 공개 라운지·중력맵은 **사용자가 명시적으로 공개 동의한 데이터**(공개 프로필 닉네임, 공개 에세이 엽서, 공개 끌림 신호, 공개 찜)만 별도 테이블에 분리 저장한다.
- 정확한 좌표·집 근처는 흐리게(시·군·구 또는 도시 단위로 절사) 처리하고, 실시간 위치는 절대 서버에 보내지 않는다.
- 멤버십·공개 권한·유료 여부 판정은 **서버(RLS / SECURITY DEFINER RPC)**만 수행한다.

## 2. 데이터 계약 재사용 (`backend/supabase-travel.sql` 확장 방향)

현재 `travel_documents`, `travel_memberships`, `travel_invites`, `travel_changes`는 그대로 두고 아래 테이블/RPC를 신규 마이그레이션으로 추가하는 방향을 권장한다.

| 객체(초안) | 역할 |
| --- | --- |
| `public.travel_profiles` | 공개 표시 이름(최대 24자), 한 줄 취향, 가입 시각 (이메일·실명 미노출) |
| `public.public_region_signals` | `(user_id, region_id)` 단위 공개 동의 방문·또 가고 싶다·추천·찜 (좌표 없음) |
| `public.public_essays` | 공개 범위가 `public`으로 승인된 에세이 엽서 사본 (제목·한 줄·대표 사진·태그) |
| `public.public_region_gravity` (VIEW 또는 RPC) | `region_id`별 공개 방문·에세이·재방문·찜 집계 (질량·태그 분포) |
| `private.travel_entitlements` | 트래블 단독 무료/유료 권한 판정 저장소 (추후 통합 어댑터 연결 가능) |

## 3. 프런트엔드 연결 계약

`GravityMapUI`의 SVG 궤도 렌더러는 `{ scope, size, center, rings, counts, planets, overflow, allRanked, tasteProfile, basisLabel }` 계약만 받는다.

- **로컬 모드(v3.1.0)**: `TravelGravity.buildGravityMapModel(timeline, essayState)`가 내 기록만으로 모델을 생성한다.
- **라운지 모드(4단계 예정)**: 서버 RPC(`get_public_gravity_map`) 응답을 같은 행성·궤도 형태로 매핑하고, 행성 클릭 시 공개 엽서 피드 + 두 사람 간 공통 끌림(`"끌리는 곳 N곳 겹쳐요"`)을 읽기 전용 + 반응부터 연다.

## 4. 유료 구조 경계 (트래블 단독 → 통합 가능)

- 기능 게이트는 앱 곳곳에 흩뿌리지 않고 단일 `Entitlements` 경계(`tier: 'free' | 'plus'`, 판정은 서버 응답 기반)를 통해 조회한다.
- **무료 유지**: 내 방문 지도, 발자국 남기기, 독립 에세이·엽서, 로컬 내 중력맵, 읽기 전용 라운지 탐색.
## 5. 구현 상태 (v3.1.1)

- `backend/supabase-lounge.sql`: 5개 테이블 + 9개 RPC(`SECURITY DEFINER` private + `SECURITY INVOKER` public 래퍼) + RLS(직접 쓰기 전면 금지) 초안 작성 완료(실제 Supabase 프로젝트 적용·2계정 실DB 검증은 운영 설정 후 진행).
- `js/domain/travel-entitlements.js`: 트래블 단독 무료/유료 경계(`free` / `travel_plus`, 추후 `family_bundle` 통합 지원, 서버 검증 응답만 신뢰).
- `js/domain/travel-lounge.js` + `js/infrastructure/collaboration/supabase-lounge-service.js`: 공개 동의 페이로드 필터(비공개·지인용·예시·커스텀 장소·좌표·사진·HTML 차단), 라운지 궤도 모델 변환, `끌리는 곳 N곳 겹쳐요`, 읽기 전용/인증 전용 REST 어댑터.
- `js/presentation/gravity-map-ui.js`: `#modal-gravity-map` 내 `내 중력맵` / `라운지` 탭 통합, 서버 미연결 시 `[예시]` 라운지 미리보기(집계 0건 유지), 연결 시 공개 엽서 피드·반응·궤도 위 사람들·공개 설정/에세이 게시 패널 제공.
- 개인정보 고지(`index.html` `#modal-privacy`, `privacy.html`)에 `st_lounge_profile_v1` 및 `선택형 공개 라운지` 통신 항목 반영 완료.
