/* 여행 저장소 연결과 저장 명령 (v2.7.1, js/app/main.js에서 나눔).
 * TripRepository를 만들고, 여행을 바꾸는 모든 화면이 부르는 명령(commitTrip·commitTripRecord·commitTripsCommand·saveTrips)을 둔다.
 * 고전 스크립트라 여기서 선언한 이름은 예전과 같은 전역이다. main.js보다 먼저 실행되므로 State·showToast는 불러올 때가 아니라 부를 때만 쓴다. */
// 지출 사진과 기록 사진은 IDB 보관본과 대조된 것만 문서에서 빼고(project), 읽을 때 채운다(hydrate).
// 저장은 TripStore의 줄을 지난다(비동기). 저장 결과는 그 작업 안에서 State.trips에 반영되므로 부르는 쪽은 await만 한다.
// 여행 자료는 IndexedDB(sulsul-travel-trips-v1)에 둔다(v2.0.8). 처음 열 때 기기 문서(st_trips_v2)를 옮긴다.
// IndexedDB를 쓸 수 없으면 아직 옮긴 적이 없을 때만 기기 문서로 계속 쓴다. 옮긴 뒤에는 옛 문서로 돌아가지 않는다.
const tripStorageOptions = {
  beforeWrite:options=>guardSharedTravelWrite(options),
  serialize:trips=>SulsulTravel.recordMediaStore.project(SulsulTravel.expensePhotoRepository.project(trips)),
  restore:trips=>SulsulTravel.recordMediaStore.hydrate(SulsulTravel.expensePhotoRepository.hydrate(trips))
};
const TripRepository = window.SulsulTravel.IdbTripRepository && window.SulsulTravel.TripStore ? new window.SulsulTravel.TripStore(
  new window.SulsulTravel.IdbTripRepository(localStorage,tripStorageOptions),{
    getTrips:()=>State.trips,setTrips:trips=>{State.trips=trips;},
    fallback:new window.SulsulTravel.LegacyTripRepository(localStorage,tripStorageOptions),
    canFallback:()=>localStorage.getItem(window.SulsulTravel.IdbTripRepository.ADOPTED_KEY)!=='indexeddb'
  }) : null;
// 새 사진은 보관이 끝날 때 대조 목록에 들어가 첫 저장부터 문서에서 빠진다(MediaRepository.onStored).
// 옛 문서의 사진은 부팅 때 한 번 대조·보관하고 initApp의 정규화 저장에서 함께 반영한다. 뒤늦은 백그라운드 저장은 하지 않는다.
// 백그라운드 저장은 사진 최적화·백업 복원·Gist 복원이 기준으로 잡은 원문을 바꿔 거짓 충돌을 만들기 때문이다.
async function prepareRecordMediaAtBoot(raw) {
  const store = SulsulTravel.recordMediaStore;
  const primed = await store.prime(raw);
  if (!raw || !primed.inline) return {...primed, patches: []};
  let parsed;
  try { parsed = JSON.parse(raw); } catch (_) { return {...primed, patches: []}; }
  const adopted = await store.adopt(store.hydrate(parsed), {raw});
  return {...primed, patches: adopted.archived, adoptError: adopted.error || ''};
}
const JournalOverflowRepository = window.SulsulTravel.JournalOverflowRepository ? new window.SulsulTravel.JournalOverflowRepository() : null;

// 메모리의 State를 직접 고친 경로(부팅 정규화·렌더 중 구조 보정)의 저장. 실패하면 마지막 저장본으로 되돌린다.
async function saveTrips({ bump = true } = {}) {
  // 사진 원본을 확인하지 못한 부팅·렌더의 자동 정리는 원문을 다시 쓰지 않는다.
  if (!bump && SulsulTravel.expensePhotoRepository.missingReferences().length) return false;
  try {
    await TripRepository.saveAll(current => current, {
      bumpTripId: bump ? State.activeTripId : null,
      restoreOnFailure: true
    });
    return true;
  } catch (err) {
    if(err?.code==='STORAGE_CONFLICT') {
      showToast(err.message,7000);return false;
    }
    if(err?.code==='READ_ONLY_TRIP') {
      await TripRepository.reload();
      showToast(err.message,6000);return false;
    }
    console.error('[Storage] QuotaExceededError or write failed:', err);
    showToast('로컬 저장 공간이 부족합니다. 오래된 사진이나 데이터를 정리해주세요.', { mark: 'alert' });
    return false;
  }
}

function isStorageWriteFailure(error) {
  return error?.code !== 'STORAGE_CONFLICT' && (error?.name === 'QuotaExceededError' || /quota|storage|write/i.test(String(error?.message || error || '')));
}

// 저장에 성공하면 true. State.trips는 저장소가 그 저장 작업 안에서 바꾼다.
async function commitTripCommand({tripId, expectedRevision, change}) {
  try {
    await TripRepository.commit({tripId,expectedRevision,change});
    return true;
  } catch(error) {
    showToast(commitFailureMessage(error),7000);
    return false;
  }
}

function commitFailureMessage(error) {
  return error?.code==='STORAGE_CONFLICT'||error?.code==='REVISION_CONFLICT'||error?.code==='READ_ONLY_TRIP'
    ?error.message:'저장하지 못했습니다. 기존 내용과 편집 초안을 유지합니다. 저장 공간을 확인하고 다시 시도해 주세요.';
}

// 바로 적용하는 조작(토글·확인 후 삭제 등)은 저장이 실행되는 순간의 revision으로 여행 하나를 고친다.
// change는 저장소가 만든 복사본을 받는다. 저장에 성공해야 State가 바뀐다.
async function commitTrip(tripId, change) {
  const trip=State.trips.find(item=>item.id===tripId);
  if(!trip){showToast('여행을 찾지 못했습니다. 목록을 새로 열어 주세요.',5000);return false;}
  return commitTripCommand({tripId,expectedRevision:undefined,change});
}

// 기록 하나(하루 회고·일정 기록·순간 기록)를 쓰는 명령. 충돌은 여행 revision이 아니라 편집을 시작할 때의
// 그 기록과 지금 기록이 같은지로 판단한다(호출한 화면이 확인). 그래서 다른 일정·기록의 변경은 저장을 막지 않는다.
// write는 저장소가 만든 복사본을 받는다. 실패하면 예외를 그대로 던지고 State는 바꾸지 않는다. 안내는 호출한 화면이 한다.
async function commitTripRecord(tripId, write) {
  const trip=State.trips.find(item=>item.id===tripId);
  if(!trip)throw new Error('여행을 찾지 못했습니다. 글 파일로 먼저 보관해 주세요.');
  await TripRepository.commit({tripId,expectedRevision:undefined,change:write});
  return State.trips.find(item=>item.id===tripId);
}

// 여행을 더하거나 빼는 명령. 새 목록을 저장한 뒤에만 State와 활성 여행을 바꾼다.
// nextTrips는 저장 직전 목록을 받아 새 목록을 만드는 함수가 안전하다(배열이면 그 사이 다른 저장이 끝났을 때 거절된다).
async function commitTripsCommand(nextTrips, {bumpTripId=null, activeTripId}={}) {
  try {
    await TripRepository.saveAll(nextTrips,{bumpTripId});
    if(activeTripId!==undefined)State.activeTripId=activeTripId;
    return true;
  } catch(error) {
    showToast(commitFailureMessage(error),7000);
    return false;
  }
}

async function restoreJournalOverflowEntries() {
  try {
    const entries = await JournalOverflowRepository.loadAll();
    const next = SulsulTravel.TravelBackup.mergeOverflow(State.trips, entries);
    if (JSON.stringify(next) !== JSON.stringify(State.trips)) {
      State.trips = next;
      SulsulTravel.HubView.render();
      renderActiveTripWorkspace();
      showToast('저장 공간이 부족해도 보관된 여행기 내용을 복구했습니다.', { mark: 'pencil', ms: 4500 });
    }
  } catch (error) {
    console.warn('[Storage] journal overflow restore skipped:', error?.message || error);
  }
}

async function saveJournalOverflowEntry(trip, dayIndex, journal, revision) {
  const pinned = SulsulTravel.TripAdapter.pinJournalIdentity(trip, journal, Number(dayIndex));
  return JournalOverflowRepository.save({
    tripId: trip.id,
    dayIndex: Number(dayIndex),
    dayId: pinned.dayId,
    date: pinned.date,
    journal: pinned,
    revision
  });
}
