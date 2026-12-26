/* 평생 여행 통계 대시보드 모달과 6대 지표 드릴다운 (v2.1.9, 계획 4단계 11차).
 * index.html의 #modal-analytics 열기/탭 전환(openAnalyticsModal·switchAnalyticsTab·toggleAnalyticsView)과
 * renderLifetimeAnalytics·toggleStatDrilldown·closeStatDrilldown·renderStatDrilldown(약 540줄)을 옮겼다.
 * 셸 함수(getActiveTrip·compareTripsLatestFirst·resolveCountryInfo·getCurrencyRate·escapeHtml·
 * openModal·closeModal·openTripWorkspace·switchTab·navigateToInteractiveMap·openPdfReportModal)와
 * 전역 State·CURRENCY_INFO는 부를 때 찾는다.
 * 모든 여행 자료 값은 escapeHtml 또는 textContent로 넣고, 동작은 data-on-click="lifetimeAnalytics.*"로 잇는다.
 * 불러올 때는 등록만 하고 문서를 건드리지 않는다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const iconHtml = name => T.TravelSpirit.iconHtml(name);
  const $ = id => document.getElementById(id);

  let currentDrilldownMetric = null;

  const DRILLDOWN_META = Object.freeze({
    trips: { icon: 'plane', title: '여행' },
    countries: { icon: 'globe', title: '방문 국가' },
    cities: { icon: 'city', title: '방문 도시' },
    days: { icon: 'calendar', title: '오래 머문 여행' },
    expenses: { icon: 'purse', title: '많이 쓴 여행' },
    diaries: { icon: 'book', title: '여행마다 남긴 기록' }
  });
  // 상태 막대와 범례의 차례. 다녀왔거나 여행 중인 것을 진하게, 아직인 것을 옅게 칠한다.
  const STAGES = Object.freeze([['completed', '완료'], ['ongoing', '여행중'], ['planned', '예정'], ['bucketlist', '버킷']]);

  function tripCountries(trip) {
    if (Array.isArray(trip?.countries) && trip.countries.length > 0) return trip.countries.filter(Boolean);
    return trip?.country ? [trip.country] : [];
  }

  function tripDurationDays(trip) {
    let dur = Number(trip?.durationDays) || (Array.isArray(trip?.days) ? trip.days.length : 0);
    if (!dur && trip?.startDate && trip?.endDate) {
      const diff = Math.ceil((new Date(trip.endDate) - new Date(trip.startDate)) / 86400000) + 1;
      if (Number.isFinite(diff)) dur = Math.max(1, diff);
    }
    return dur;
  }

  function tripSpentKrw(trip) {
    let spent = 0;
    (trip?.expenses || []).forEach(e => {
      if (e && e.type !== 'income') {
        const val = e.krw !== undefined
          ? Number(e.krw)
          : (e.amountKrw !== undefined ? Number(e.amountKrw) : (Number(e.amount) || 0));
        if (Number.isFinite(val)) spent += val;
      }
    });
    return spent;
  }

  function tripBudgetKrw(trip) {
    const explicit = Number(trip?.budgetKrw);
    if (Number.isFinite(explicit) && explicit > 0) return Math.round(explicit);
    const raw = Number(trip?.budget);
    if (!Number.isFinite(raw) || raw <= 0) return 0;
    const curr = (trip?.currency && CURRENCY_INFO[trip.currency]) ? trip.currency : 'KRW';
    if (curr === 'KRW') return Math.round(raw);
    const rate = getCurrencyRate(curr);
    return Number.isFinite(rate) && rate > 0 ? Math.round(raw * rate) : Math.round(raw);
  }

  function tripStage(trip) {
    const stage = T.TripAdapter.resolveTripStage(trip);
    return ['ongoing', 'planned', 'completed', 'bucketlist'].includes(stage) ? stage : 'planned';
  }

  const stageLabel = stage => STAGES.find(([id]) => id === stage)?.[1] || '예정';
  const stageMarkHtml = stage => `<span class="travel-status" data-status="${escapeHtml(stage === 'bucketlist' ? 'bucket' : stage)}">${escapeHtml(stageLabel(stage))}</span>`;

  const formatManwon = krw => T.CurrencyWallets.formatManwon(krw);
  const wonText = krw => `₩${krw.toLocaleString()}`;
  const shortWon = krw => krw >= 1000000 ? `₩${formatManwon(krw)}` : wonText(krw);
  const noneHtml = text => `<p class="ui-none">${escapeHtml(text)}</p>`;

  function switchTabPanel(tab) {
    const workspace = tab === 'workspace';
    $('btn-tab-stat-lifetime')?.setAttribute('aria-pressed', String(!workspace));
    $('btn-tab-stat-workspace')?.setAttribute('aria-pressed', String(workspace));
    $('stat-panel-workspace')?.classList.toggle('hidden', !workspace);
    $('stat-panel-lifetime')?.classList.toggle('hidden', workspace);
  }

  function open(defaultTab) {
    render();
    const inTrip = State.currentView === 'workspace' && Boolean(getActiveTrip());
    const tabs = $('stat-tabs-wrapper');
    if (tabs) tabs.hidden = !inTrip;
    switchTabPanel(inTrip && defaultTab === 'workspace' ? 'workspace' : 'lifetime');
    openModal('modal-analytics');
    T.ExchangeUI.ensureFreshRates();
  }

  function openTrip(tripId, targetTab) {
    if (!tripId) return;
    closeModal('modal-analytics', true);
    openTripWorkspace(tripId);
    if (targetTab) switchTab(targetTab);
  }

  function syncCardExpanded(activeMetric) {
    document.querySelectorAll('.stat-lt-card').forEach(el => el.setAttribute('aria-expanded', String(Boolean(activeMetric) && el.dataset.metric === activeMetric)));
  }

  function closeDrilldown() {
    currentDrilldownMetric = null;
    const container = $('stat-drilldown-container');
    if (container) container.classList.add('hidden');
    syncCardExpanded(null);
  }

  function toggleDrilldown(metric) {
    if (!Object.prototype.hasOwnProperty.call(DRILLDOWN_META, metric)) {
      closeDrilldown();
      return;
    }
    if (currentDrilldownMetric === metric) {
      closeDrilldown();
      return;
    }
    currentDrilldownMetric = metric;
    renderDrilldown(metric);
  }

  function render() {
    const trips = State.trips || [];
    const totalTrips = trips.length;
    let totalDays = 0;
    let totalExpensesKrw = 0;
    let totalDiaries = 0;
    const countriesMap = {};
    const citiesSet = new Set();
    const conceptsMap = {};
    const statusCounts = { ongoing: 0, planned: 0, completed: 0, bucketlist: 0 };

    trips.forEach(t => {
      totalDays += tripDurationDays(t);
      tripCountries(t).forEach(c => {
        countriesMap[c] = (countriesMap[c] || 0) + 1;
      });
      (t.cities || []).forEach(ct => { if (ct) citiesSet.add(ct); });
      (t.concepts || []).forEach(cp => {
        if (cp) conceptsMap[cp] = (conceptsMap[cp] || 0) + 1;
      });

      const st = tripStage(t);
      statusCounts[st]++;

      totalExpensesKrw += tripSpentKrw(t);

      // 세 종류 기록을 공통 기록 모델로 센다. 빈 항목은 기록이 아니다.
      totalDiaries += T.TravelRecords.summary(t).count + (!t.journals && Array.isArray(t.diaries) ? t.diaries.length : 0);
    });

    const ltTripsEl = $('stat-lt-trips');
    if (ltTripsEl) ltTripsEl.textContent = `${totalTrips}개`;
    const ltCountriesEl = $('stat-lt-countries');
    if (ltCountriesEl) ltCountriesEl.textContent = `${Object.keys(countriesMap).length}개국`;
    const ltCitiesEl = $('stat-lt-cities');
    if (ltCitiesEl) ltCitiesEl.textContent = `${citiesSet.size}개`;
    const ltDaysEl = $('stat-lt-days');
    if (ltDaysEl) ltDaysEl.textContent = `${totalDays}일`;

    const ltExpensesEl = $('stat-lt-expenses');
    if (ltExpensesEl) ltExpensesEl.textContent = shortWon(totalExpensesKrw);
    const ltDiariesEl = $('stat-lt-diaries');
    if (ltDiariesEl) ltDiariesEl.textContent = `${totalDiaries}편`;
    const badgeCountEl = $('badge-trips-count');
    if (badgeCountEl) badgeCountEl.textContent = String(totalTrips);

    // 1. 여행 상태: 막대는 비율만 보이고, 이름과 수는 아래 글에 적는다.
    const statusBar = $('stat-lt-status-bar'), statusLegend = $('stat-lt-status-legend'), ratio = $('stat-lt-status-ratio-txt');
    if (statusBar && statusLegend) {
      statusBar.innerHTML = STAGES.filter(([id]) => statusCounts[id]).map(([id]) => `<i data-stage="${escapeHtml(id)}" style="flex-grow:${Number(statusCounts[id])}"></i>`).join('');
      statusLegend.innerHTML = totalTrips
        ? STAGES.map(([id, label]) => `<span data-stage="${escapeHtml(id)}"><i aria-hidden="true"></i>${escapeHtml(label)} <b>${Number(statusCounts[id])}</b></span>`).join('')
        : noneHtml('등록된 여행이 없습니다.');
      if (ratio) ratio.textContent = totalTrips ? `${totalTrips}개 가운데 ${statusCounts.completed}개를 다녀왔습니다` : '';
    }

    // 2. 다닌 나라. 누르면 그 나라의 여행이 앞에 오는 노선도를 연다.
    const countriesGrid = $('stat-lt-countries-grid'), countriesSummary = $('stat-lt-countries-summary');
    if (countriesGrid) {
      const entries = Object.entries(countriesMap).sort((a, b) => b[1] - a[1]);
      if (countriesSummary) countriesSummary.textContent = entries.length ? `${entries.length}개국` : '';
      countriesGrid.innerHTML = entries.map(([name, count]) => `<button type="button" class="spirit-chip" data-on-click="routeMap.focusCountry" data-country="${escapeHtml(name)}">${T.TravelSpirit.emblemHtml(resolveCountryInfo(name)?.flag || '', 'globe')} ${escapeHtml(name)} <b>${Number(count)}회</b></button>`).join('') || noneHtml('아직 등록된 방문 국가가 없습니다.');
    }

    // 3. 여행마다 쓴 돈. 줄 어디를 눌러도 그 여행이 열리고, 키보드로는 이름 단추에 닿는다.
    const tripsTbody = $('stat-lt-trips-tbody');
    if (tripsTbody) {
      tripsTbody.innerHTML = [...trips].sort(compareTripsLatestFirst).map(t => {
        const start = String(t.startDate || ''), end = String(t.endDate || '');
        const dates = start && end ? `${start.slice(5)} ~ ${end.slice(5)}` : start ? `${start.slice(5)}~` : '날짜 미정';
        const note = [dates, `${tripDurationDays(t)}일`, tripCountries(t).join(', ')].filter(Boolean).join(' · ');
        const budget = tripBudgetKrw(t), spent = tripSpentKrw(t);
        const barHtml = budget > 0 ? `<span class="spirit-bar" data-over="${spent > budget ? 1 : 0}" aria-hidden="true"><i style="width:${Number(Math.min(100, Math.round(spent / budget * 100)))}%"></i></span>` : '';
        return `<tr data-on-click="lifetimeAnalytics.openTrip" data-trip-id="${escapeHtml(t.id)}">
            <td><button type="button" class="stat-trip" data-on-click="lifetimeAnalytics.openTrip" data-trip-id="${escapeHtml(t.id)}"><strong>${escapeHtml(t.title)}</strong><small>${escapeHtml(note)}</small></button></td>
            <td><b>₩${escapeHtml(formatManwon(spent))}</b> <small>/ ${escapeHtml(budget > 0 ? `₩${formatManwon(budget)}` : '예산 없음')}</small>${barHtml}</td>
            <td>${stageMarkHtml(tripStage(t))}</td>
          </tr>`;
      }).join('') || '<tr><td colspan="3" class="ui-none">등록된 여행이 없습니다.</td></tr>';
    }

    // 4. 여행에 붙인 태그
    const conceptsGrid = $('stat-lt-concepts-grid');
    if (conceptsGrid) {
      conceptsGrid.innerHTML = Object.entries(conceptsMap).sort((a, b) => b[1] - a[1]).map(([tag, count]) => `<span class="ui-mark">${escapeHtml(tag)} <b>${Number(count)}</b></span>`).join('') || noneHtml('여행에 태그를 붙이면 어떤 여행을 자주 떠나는지 보입니다.');
    }

    T.VisitMapUI?.renderAnalyticsSection?.();

    if (currentDrilldownMetric) {
      renderDrilldown(currentDrilldownMetric);
    }
  }

  // 펼친 목록의 한 줄: 차례나 국기, 이름, 오른쪽 값, 아래 설명과 막대
  const flagHtml = country => T.TravelSpirit.emblemHtml(country ? resolveCountryInfo(country)?.flag || '' : '', 'globe');
  const rankHtml = index => `<span class="stat-rank">${Number(index + 1)}</span>`;
  const lineHtml = ({ leadHtml, title, tailHtml = '', value, notes = [], pct = null }) => `${leadHtml}<span class="share-row-name">${escapeHtml(title)} ${tailHtml}</span><strong>${escapeHtml(value)}</strong>${notes.filter(Boolean).map(note => `<small class="stat-note">${escapeHtml(note)}</small>`).join('')}${pct === null ? '' : `<span class="share-bar" aria-hidden="true"><i style="width:${Number(pct)}%"></i></span>`}`;
  const tripRowHtml = (trip, tab, partsHtml) => `<button type="button" class="share-row" data-on-click="lifetimeAnalytics.openTrip" data-trip-id="${escapeHtml(trip.id)}" data-tab="${escapeHtml(tab)}">${partsHtml}</button>`;

  // 이름마다 몇 번 나왔고 어느 여행에 나왔는지 모은다. 많이 나온 것이 앞에 온다.
  function tally(trips, namesOf) {
    const map = new Map();
    trips.forEach(trip => namesOf(trip).filter(Boolean).forEach(name => {
      const seen = map.get(name) || { name, count: 0, country: tripCountries(trip)[0] || '', titles: new Set() };
      seen.count++;
      seen.titles.add(trip.title);
      map.set(name, seen);
    }));
    return [...map.values()].sort((a, b) => b.count - a.count);
  }

  const DRILLDOWN_VIEWS = {
    trips(trips) {
      const rows = [...trips].sort(compareTripsLatestFirst).map((trip, index) => {
        const dates = trip.startDate && trip.endDate ? `${trip.startDate} ~ ${trip.endDate}` : trip.startDate || '날짜 미정', budget = tripBudgetKrw(trip);
        return tripRowHtml(trip, '', lineHtml({ leadHtml: rankHtml(index), title: trip.title, tailHtml: stageMarkHtml(tripStage(trip)), value: wonText(tripSpentKrw(trip)), notes: [`${dates} · ${tripDurationDays(trip)}일`, [tripCountries(trip).join(', '), budget > 0 && `예산 ₩${formatManwon(budget)}`].filter(Boolean).join(' · ')] }));
      });
      return { badge: `${trips.length}개`, none: '등록된 여행이 없습니다.', rowsHtml: rows.join('') };
    },
    countries(trips) {
      const list = tally(trips, tripCountries);
      return { badge: `${list.length}개국`, none: '방문한 나라가 없습니다.', rowsHtml: list.map(item => `<button type="button" class="share-row" data-on-click="routeMap.focusCountry" data-country="${escapeHtml(item.name)}">${lineHtml({ leadHtml: `<span class="stat-rank">${flagHtml(item.name)}</span>`, title: item.name, value: `${item.count}회`, notes: [[...item.titles].join(' · ')] })}</button>`).join('') };
    },
    cities(trips) {
      const list = tally(trips, trip => trip.cities || []);
      return { badge: `${list.length}곳`, none: '방문한 도시가 없습니다.', rowsHtml: list.map(item => `<div class="share-row">${lineHtml({ leadHtml: `<span class="stat-rank">${flagHtml(item.country)}</span>`, title: item.name, value: `${item.count}회`, notes: [[...item.titles].join(' · ')] })}</div>`).join('') };
    },
    days(trips) {
      const list = trips.map(trip => ({ trip, days: tripDurationDays(trip) })).sort((a, b) => b.days - a.days), total = list.reduce((sum, item) => sum + item.days, 0);
      return { badge: `모두 ${total}일`, none: '일정이 있는 여행이 없습니다.', rowsHtml: total ? list.map((item, index) => { const pct = Number((item.days / total * 100).toFixed(1)); return tripRowHtml(item.trip, '', lineHtml({ leadHtml: rankHtml(index), title: item.trip.title, value: `${item.days}일`, notes: [`전체의 ${pct}%`], pct })); }).join('') : '' };
    },
    expenses(trips) {
      const list = trips.map(trip => ({ trip, spent: tripSpentKrw(trip), budget: tripBudgetKrw(trip) })).sort((a, b) => b.spent - a.spent);
      return { badge: `모두 ${shortWon(list.reduce((sum, item) => sum + item.spent, 0))}`, none: '지출을 적은 여행이 없습니다.', rowsHtml: list.map((item, index) => { const pct = item.budget > 0 ? Math.min(100, Math.round(item.spent / item.budget * 100)) : null; return tripRowHtml(item.trip, 'expenses', lineHtml({ leadHtml: rankHtml(index), title: item.trip.title, value: wonText(item.spent), notes: [pct === null ? '예산 없음' : `예산 ₩${formatManwon(item.budget)} · 소진율 ${pct}%`], pct })); }).join('') };
    },
    diaries(trips) {
      // 통계 카드와 같은 기록 모델에서 날짜순으로 보여 준다(하루 회고·일정 기록·순간 기록).
      const list = trips.map(trip => {
        const legacy = !trip.journals && Array.isArray(trip.diaries) ? trip.diaries : [];
        const entries = [
          ...T.TravelRecords.chronological(T.TravelRecords.summary(trip).records).map(record => `${record.occurredDate || '날짜 미상'} · ${T.TravelRecords.KIND_LABELS[record.kind]}: ${(record.text || record.originalText || '').slice(0, 30) || (record.photoCount ? `사진 ${record.photoCount}장` : '기록')}`),
          ...legacy.map((diary, index) => `${diary.date || `Day ${index + 1}`}: ${diary.title || diary.content?.slice(0, 30) || '일기 기록'}`)
        ];
        return { trip, entries };
      }).sort((a, b) => b.entries.length - a.entries.length), total = list.reduce((sum, item) => sum + item.entries.length, 0);
      return { badge: `모두 ${total}편`, none: '아직 남긴 기록이 없습니다.', rowsHtml: total ? list.map((item, index) => tripRowHtml(item.trip, 'journal', lineHtml({ leadHtml: rankHtml(index), title: item.trip.title, value: `${item.entries.length}편`, notes: item.entries.slice(0, 3) }))).join('') : '' };
    }
  };

  function renderDrilldown(metric) {
    const container = $('stat-drilldown-container'), content = $('stat-drilldown-content');
    if (!container || !content) return;
    if (!Object.prototype.hasOwnProperty.call(DRILLDOWN_META, metric)) { closeDrilldown(); return; }
    const view = DRILLDOWN_VIEWS[metric](State.trips || []);
    syncCardExpanded(metric);
    container.classList.remove('hidden');
    $('stat-drilldown-icon').innerHTML = iconHtml(DRILLDOWN_META[metric].icon);
    $('stat-drilldown-title').textContent = DRILLDOWN_META[metric].title;
    $('stat-drilldown-badge').textContent = view.badge;
    content.innerHTML = view.rowsHtml || noneHtml(view.none);
  }

  T.UiActions.define('lifetimeAnalytics', {
    open: element => open(element.dataset.tab || 'lifetime'),
    tab: element => switchTabPanel(element.dataset.tab),
    drilldown: element => toggleDrilldown(element.dataset.metric),
    closeDrilldown: () => closeDrilldown(),
    openTrip: element => openTrip(element.dataset.tripId, element.dataset.tab || ''),
    goWorkspaceExpenses: () => { closeModal('modal-analytics', true); switchTab('expenses'); },
    goWorkspaceMap: () => { closeModal('modal-analytics', true); navigateToInteractiveMap(); },
    goWorkspaceReport: () => { closeModal('modal-analytics', true); T.ReportUI.openModal(); }
  });

  T.LifetimeAnalytics = Object.freeze({
    open,
    switchTab: switchTabPanel,
    render,
    toggleDrilldown,
    closeDrilldown,
    renderDrilldown,
    openTrip,
    tripBudgetKrw
  });
})(typeof window !== 'undefined' ? window : globalThis);
