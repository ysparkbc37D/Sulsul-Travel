/* 구글 지도 단축 링크(maps.app.goo.gl · goo.gl/maps) 리다이렉트 해석 API (v3.0.6).
 * - Node.js 기본 런타임, 외부 의존성 0개, API 키 불필요.
 * - 최초 URL과 모든 리다이렉트 Location 홉에 HTTPS + Google 도메인 화이트리스트를 재검증하여 SSRF를 차단한다.
 * - 응답 본문은 읽지 않고 즉시 취소(cancel)하며 사용자 URL·좌표를 로그에 남기지 않는다. */

const MAX_HOPS = 5;
const HOP_TIMEOUT_MS = 4000;
const MAX_URL_LEN = 1024;
const GOOGLE_HOST_RE = /^(?:www\.|maps\.)?google\.[a-z]{2,3}(?:\.[a-z]{2})?$/i;
const COORD_PAIR_RE = /^\s*(-?\d{1,2}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/;
const PRIVATE_HOST_RE = /^(?:localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(?:1[6-9]|2\d|3[01])\.|0\.|\[?::1\]?|\[?fc|\[?fd|\[?fe80)/i;

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    }
  });
}

function validateGoogleMapsUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim() || rawUrl.length > MAX_URL_LEN) return null;
  let url;
  try { url = new URL(rawUrl.trim()); }
  catch (_) { return null; }
  if (url.protocol !== 'https:') return null;
  if (url.username || url.password) return null;
  if (url.port && url.port !== '443') return null;
  const host = url.hostname.toLowerCase();
  if (PRIVATE_HOST_RE.test(host) || /^\d+\.\d+\.\d+\.\d+$/.test(host)) return null;
  if (host === 'maps.app.goo.gl') return url;
  if (host === 'goo.gl' && /^\/maps\b/i.test(url.pathname)) return url;
  if (GOOGLE_HOST_RE.test(host) && (host.startsWith('maps.') || /^\/maps\b/i.test(url.pathname))) return url;
  return null;
}

function validCoords(lat, lng) {
  const la = Number(lat), lo = Number(lng);
  if (!Number.isFinite(la) || !Number.isFinite(lo) || Math.abs(la) > 90 || Math.abs(lo) > 180) return null;
  return { lat: Math.round(la * 100000) / 100000, lng: Math.round(lo * 100000) / 100000 };
}

function parseCoordsPair(raw) {
  const m = String(raw || '').match(COORD_PAIR_RE);
  return m ? validCoords(m[1], m[2]) : null;
}

function safeDecode(raw) {
  const text = String(raw || '').replace(/\+/g, ' ');
  try { return decodeURIComponent(text).trim().slice(0, 80); }
  catch (_) { return text.trim().slice(0, 80); }
}

function extractPlaceFromUrl(url) {
  const href = url.href;
  let coords = null;
  const pinMatches = [...href.matchAll(/!3d(-?\d{1,2}(?:\.\d+)?)!4d(-?\d{1,3}(?:\.\d+)?)/g)];
  if (pinMatches.length) {
    const last = pinMatches[pinMatches.length - 1];
    coords = validCoords(last[1], last[2]);
  }
  if (!coords) {
    const atMatch = href.match(/@(-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)/);
    if (atMatch) coords = validCoords(atMatch[1], atMatch[2]);
  }
  let query = '';
  for (const key of ['q', 'query', 'll', 'destination', 'center']) {
    const val = url.searchParams.get(key);
    if (!val) continue;
    const fromParam = parseCoordsPair(val);
    if (!coords && fromParam) coords = fromParam;
    else if (!query && !fromParam) query = val.trim().slice(0, 80);
  }
  let spotName = '';
  const placeMatch = url.pathname.match(/\/place\/([^/]+)/i);
  if (placeMatch) {
    const decoded = safeDecode(placeMatch[1]);
    if (decoded && !parseCoordsPair(decoded)) spotName = decoded;
  }
  if (!spotName && query) spotName = query;
  return { coords, spotName, query: query || spotName };
}

export async function POST(request) {
  let payload;
  try { payload = await request.json(); }
  catch (_) { return json({ ok: false, error: '잘못된 요청 형식입니다.' }, 400); }

  let current = validateGoogleMapsUrl(payload?.url);
  if (!current) {
    return json({ ok: false, error: '허용된 구글 지도 HTTPS 링크만 해석할 수 있습니다.' }, 400);
  }

  try {
    for (let hop = 0; hop < MAX_HOPS; hop++) {
      const parsed = extractPlaceFromUrl(current);
      if (parsed.coords) {
        return json({ ok: true, resolvedUrl: current.href, ...parsed }, 200);
      }
      const res = await fetch(current.href, {
        method: 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(HOP_TIMEOUT_MS),
        headers: { 'User-Agent': 'SulsulTravel-LinkResolver/1.0' }
      });
      await res.body?.cancel?.().catch(() => {});
      const location = res.headers.get('location');
      if (res.status >= 300 && res.status < 400 && location) {
        let resolvedNext;
        try { resolvedNext = new URL(location, current).href; }
        catch (_) { return json({ ok: false, error: '올바르지 않은 리다이렉트 주소입니다.' }, 400); }
        const checked = validateGoogleMapsUrl(resolvedNext);
        if (!checked) {
          return json({ ok: false, error: '구글 지도 외의 주소로의 이동은 허용하지 않습니다.' }, 400);
        }
        current = checked;
        continue;
      }
      break;
    }

    const parsed = extractPlaceFromUrl(current);
    if (!parsed.coords && !parsed.spotName && !parsed.query) {
      return json({ ok: false, error: '링크에서 위치나 장소 정보를 찾지 못했습니다.' }, 422);
    }
    return json({ ok: true, resolvedUrl: current.href, ...parsed }, 200);
  } catch (err) {
    console.error('[resolve-map-link]', err?.name || 'error');
    const isTimeout = err?.name === 'TimeoutError' || err?.name === 'AbortError';
    return json({
      ok: false,
      error: isTimeout ? '링크 확인 시간이 초과되었습니다.' : '링크를 확인하는 중 오류가 발생했습니다.'
    }, isTimeout ? 504 : 502);
  }
}

export { validateGoogleMapsUrl, extractPlaceFromUrl };
