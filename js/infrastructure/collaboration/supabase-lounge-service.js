/* 확장 4단계 공개 라운지·중력맵 Supabase REST 어댑터 (v3.1.1, SulsulTravel.LoungeService).
 * - 기존 SupabaseTravelService의 설정 키(st_collaboration_config_v1)·세션 키(st_collaboration_session_v1)·validateConfig를 그대로 재사용한다.
 * - 생성자·설정 조회·로컬 동의 설정 읽기 시 네트워크 요청 0건.
 * - 유료 권한(tier)은 로컬에 저장·신뢰하지 않고 항상 서버 RPC(lounge_get_my_entitlement) 응답만 사용한다. */
(function (root) {
  'use strict';

  const T = root.SulsulTravel = root.SulsulTravel || {};
  const LOUNGE_PREFS_KEY = 'st_lounge_profile_v1';
  const LOUNGE_BLOCKS_KEY = 'st_lounge_blocks_v1';
  const collab = () => root.SulsulTravel?.Collaboration || (typeof require === 'function' ? require('./supabase-travel-service.js') : null);
  const loungeDomain = () => root.SulsulTravel?.TravelLounge || (typeof require === 'function' ? require('../../domain/travel-lounge.js') : null);
  const entitlementsDomain = () => root.SulsulTravel?.TravelEntitlements || (typeof require === 'function' ? require('../../domain/travel-entitlements.js') : null);
  const playgroundDomain = () => root.SulsulTravel?.TravelPlayground || (typeof require === 'function' ? require('../../domain/travel-playground.js') : null);
  const telemetryDomain = () => root.SulsulTravel?.UsageTelemetry || (typeof require === 'function' ? require('../../domain/usage-telemetry.js') : null);

  function defaultPrefs() {
    return { displayName: '', isPublic: false, shareVisited: true, shareWishlist: true };
  }

  class SupabaseLoungeService {
    constructor({
      storage = root.localStorage,
      fetchImpl = root.fetch?.bind(root),
      online = () => root.navigator?.onLine !== false,
      now = () => Date.now()
    } = {}) {
      this.storage = storage;
      this.fetchImpl = fetchImpl;
      this.online = online;
      this.now = now;
    }

    _keys() {
      return collab()?.KEYS || { config: 'st_collaboration_config_v1', session: 'st_collaboration_session_v1' };
    }

    _error(code, message, status = 0) {
      const Err = collab()?.CollaborationError || Error;
      return Err === Error ? Object.assign(new Error(message), { code, status }) : new Err(code, message, status);
    }

    _read(key, fallback) {
      try { return JSON.parse(this.storage?.getItem(key) || 'null') ?? fallback; }
      catch (_) { return fallback; }
    }

    _write(key, value) {
      this.storage?.setItem(key, JSON.stringify(value));
    }

    configuration() {
      const personal = this._read(this._keys().config, null);
      if (personal?.url && personal?.publicKey) return personal;
      const supplied = root.SulsulCollaborationConfig;
      if (supplied?.url && supplied?.publicKey) return { url: supplied.url, publicKey: supplied.publicKey };
      return null;
    }

    configured() {
      try {
        const cfg = this.configuration();
        if (!cfg) return false;
        collab().validateConfig(cfg);
        return true;
      } catch (_) {
        return false;
      }
    }

    _context() {
      if (!this.configured()) throw this._error('NOT_CONFIGURED', '라운지 서버가 연결되지 않았습니다.');
      return collab().validateConfig(this.configuration());
    }

    _assertContext(context) {
      const current = this.configuration();
      const valid = current ? collab().validateConfig(current) : null;
      if (!valid || valid.url !== context.url || valid.publicKey !== context.publicKey) {
        throw this._error('PROJECT_CHANGED', '작업 중 서버 설정이 변경되었습니다. 다시 시도해 주세요.');
      }
    }

    currentSession() {
      const cfg = this.configured() ? this._context() : null;
      if (!cfg) return null;
      const session = this._read(this._keys().session, null);
      if (session?.projectUrl === cfg.url && session.access_token && session.userId) return session;
      return null;
    }

    getPrefs() {
      const raw = this._read(LOUNGE_PREFS_KEY, null);
      if (!raw || typeof raw !== 'object') return defaultPrefs();
      return {
        displayName: String(raw.displayName || '').trim().slice(0, 24),
        isPublic: Boolean(raw.isPublic),
        shareVisited: raw.shareVisited !== false,
        shareWishlist: raw.shareWishlist !== false
      };
    }

    savePrefs(prefs = {}) {
      const prev = this.getPrefs();
      const next = {
        displayName: String(prefs.displayName ?? prev.displayName).trim().slice(0, 24),
        isPublic: Boolean(prefs.isPublic ?? prev.isPublic),
        shareVisited: Boolean(prefs.shareVisited ?? prev.shareVisited),
        shareWishlist: Boolean(prefs.shareWishlist ?? prev.shareWishlist)
      };
      this._write(LOUNGE_PREFS_KEY, next);
      return next;
    }

    async _request(path, { method = 'POST', body, token = '', context = this._context() } = {}) {
      this._assertContext(context);
      if (!this.online()) throw this._error('OFFLINE', '인터넷 연결이 필요합니다.');
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15000);
      let response, payload = null;
      try {
        response = await this.fetchImpl(context.url + path, {
          method,
          headers: {
            apikey: context.publicKey,
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {})
          },
          ...(body === undefined ? {} : { body: JSON.stringify(body) }),
          signal: controller.signal
        });
        try { payload = await response.json(); } catch (error) { if (controller.signal.aborted) throw error; }
      } catch (_) {
        throw this._error('NETWORK', '라운지 서버에 연결하지 못했습니다.');
      } finally {
        clearTimeout(timer);
      }
      this._assertContext(context);
      if (!response.ok) {
        const code = response.status === 401 ? 'AUTH_REQUIRED' : response.status === 403 ? 'FORBIDDEN' : response.status === 429 ? 'RATE_LIMIT' : 'SERVER_ERROR';
        const message = code === 'AUTH_REQUIRED'
          ? '로그인이 필요한 기능입니다. 공동 여행 설정에서 임시 로그인을 먼저 연결해 주세요.'
          : code === 'FORBIDDEN'
            ? '이 작업을 수행할 권한이 없습니다.'
            : code === 'RATE_LIMIT'
              ? '요청이 많습니다. 잠시 후 다시 시도해 주세요.'
              : '라운지 서버 요청을 처리하지 못했습니다.';
        throw this._error(code, message, response.status);
      }
      return payload;
    }

    _requireAuthToken(context) {
      const session = this._read(this._keys().session, null);
      if (!session?.access_token || !session?.userId || session.projectUrl !== context.url || (session.expires_at && session.expires_at <= this.now() / 1000 + 30)) {
        throw this._error('AUTH_REQUIRED', '이 기능은 임시 로그인 후 사용할 수 있습니다.');
      }
      return session.access_token;
    }

    async fetchGravityMap({ scope = 'all', limit = 24 } = {}) {
      const context = this._context();
      const session = this.currentSession();
      const token = (session && (!session.expires_at || session.expires_at > this.now() / 1000 + 30)) ? session.access_token : '';
      return this._request('/rest/v1/rpc/lounge_get_gravity_map', {
        body: { p_scope: scope, p_limit: Math.min(40, Math.max(1, Number(limit) || 24)) },
        token,
        context
      });
    }

    async fetchRegionDetail(regionId) {
      const context = this._context();
      const session = this.currentSession();
      const token = (session && (!session.expires_at || session.expires_at > this.now() / 1000 + 30)) ? session.access_token : '';
      return this._request('/rest/v1/rpc/lounge_get_region_detail', {
        body: { p_region_id: String(regionId || '') },
        token,
        context
      });
    }

    async fetchGravityOverlap(targetUserId) {
      const context = this._context();
      const token = this._requireAuthToken(context);
      return this._request('/rest/v1/rpc/lounge_get_gravity_overlap', {
        body: { p_target_user_id: String(targetUserId || '') },
        token,
        context
      });
    }

    async saveProfile({ displayName, tasteLine = '', isPublic = false } = {}) {
      const context = this._context();
      const token = this._requireAuthToken(context);
      const payload = loungeDomain().buildPublicProfilePayload({ displayName, tasteLine, isPublic });
      const res = await this._request('/rest/v1/rpc/lounge_upsert_profile', {
        body: {
          p_display_name: payload.displayName,
          p_taste_line: payload.tasteLine,
          p_is_public: payload.isPublic
        },
        token,
        context
      });
      this.savePrefs({ displayName: payload.displayName, isPublic: payload.isPublic });
      return res;
    }

    async syncPublicSignals(timeline, opts = {}) {
      const context = this._context();
      const token = this._requireAuthToken(context);
      const prefs = this.getPrefs();
      const signals = loungeDomain().buildPublicSignalsPayload(timeline, {
        includeVisited: opts.includeVisited ?? prefs.shareVisited,
        includeWishlist: opts.includeWishlist ?? prefs.shareWishlist
      });
      return this._request('/rest/v1/rpc/lounge_sync_public_signals', {
        body: { p_signals: signals },
        token,
        context
      });
    }

    async publishPublicEssay(essay, region = null) {
      const context = this._context();
      const token = this._requireAuthToken(context);
      const payload = loungeDomain().buildPublicEssayPayload(essay, region);
      return this._request('/rest/v1/rpc/lounge_publish_essay', {
        body: { p_essay: payload },
        token,
        context
      });
    }

    async unpublishEssay(clientEssayId) {
      const context = this._context();
      const token = this._requireAuthToken(context);
      return this._request('/rest/v1/rpc/lounge_unpublish_essay', {
        body: { p_client_essay_id: String(clientEssayId || '') },
        token,
        context
      });
    }

    async toggleReaction(essayId, kind) {
      const context = this._context();
      const token = this._requireAuthToken(context);
      if (!['heart', 'revisit', 'bookmark'].includes(kind)) {
        throw this._error('INVALID_REACTION', '지원하지 않는 반응 종류입니다.');
      }
      return this._request('/rest/v1/rpc/lounge_toggle_reaction', {
        body: { p_essay_id: String(essayId || ''), p_kind: kind },
        token,
        context
      });
    }

    async fetchMyEntitlement() {
      const ent = entitlementsDomain();
      if (!this.configured()) return ent.resolveEntitlement(null);
      const context = this._context();
      const session = this.currentSession();
      if (!session || (session.expires_at && session.expires_at <= this.now() / 1000 + 30)) {
        return ent.resolveEntitlement(null);
      }
      try {
        const res = await this._request('/rest/v1/rpc/lounge_get_my_entitlement', {
          body: {},
          token: session.access_token,
          context
        });
        return ent.resolveEntitlement({ ...res, verified: true });
      } catch (_) {
        return ent.resolveEntitlement(null);
      }
    }

    // ── 5단계 놀이터: 댓글·모닥불·차단·신고·관측소·익명 사용 통계 ──
    getBlockedIds() {
      const raw = this._read(LOUNGE_BLOCKS_KEY, []);
      return Array.isArray(raw) ? raw.filter(id => typeof id === 'string' && id.trim()) : [];
    }

    addLocalBlock(targetUserId) {
      const id = String(targetUserId || '').trim();
      if (!id) return this.getBlockedIds();
      const next = [...new Set([...this.getBlockedIds(), id])];
      this._write(LOUNGE_BLOCKS_KEY, next);
      return next;
    }

    removeLocalBlock(targetUserId) {
      const id = String(targetUserId || '').trim();
      const next = this.getBlockedIds().filter(item => item !== id);
      this._write(LOUNGE_BLOCKS_KEY, next);
      return next;
    }

    async listComments(essayId) {
      const context = this._context();
      const session = this.currentSession();
      const token = (session && (!session.expires_at || session.expires_at > this.now() / 1000 + 30)) ? session.access_token : '';
      return this._request('/rest/v1/rpc/lounge_list_comments', { body: { p_essay_id: String(essayId || '') }, token, context });
    }

    async addComment(essayId, body) {
      const context = this._context();
      const token = this._requireAuthToken(context);
      const safeBody = playgroundDomain().validateMessage(body, '댓글');
      return this._request('/rest/v1/rpc/lounge_add_comment', { body: { p_essay_id: String(essayId || ''), p_body: safeBody }, token, context });
    }

    async deleteComment(commentId) {
      const context = this._context();
      const token = this._requireAuthToken(context);
      return this._request('/rest/v1/rpc/lounge_delete_comment', { body: { p_comment_id: String(commentId || '') }, token, context });
    }

    async listCampfire(regionId, limit = 30) {
      const context = this._context();
      const session = this.currentSession();
      const token = (session && (!session.expires_at || session.expires_at > this.now() / 1000 + 30)) ? session.access_token : '';
      return this._request('/rest/v1/rpc/lounge_list_campfire', { body: { p_region_id: String(regionId || ''), p_limit: Math.min(50, Math.max(1, Number(limit) || 30)) }, token, context });
    }

    async postCampfire(regionId, body) {
      const context = this._context();
      const token = this._requireAuthToken(context);
      const safeBody = playgroundDomain().validateMessage(body, '모닥불 메시지');
      return this._request('/rest/v1/rpc/lounge_post_campfire', { body: { p_region_id: String(regionId || ''), p_body: safeBody }, token, context });
    }

    async deleteCampfire(messageId) {
      const context = this._context();
      const token = this._requireAuthToken(context);
      return this._request('/rest/v1/rpc/lounge_delete_campfire', { body: { p_message_id: String(messageId || '') }, token, context });
    }

    async blockUser(targetUserId) {
      const id = String(targetUserId || '').trim();
      if (!id) throw this._error('INVALID_TARGET', '차단할 사용자를 확인해 주세요.');
      this.addLocalBlock(id);
      if (this.configured() && this.currentSession()) {
        const context = this._context();
        const token = this._requireAuthToken(context);
        return this._request('/rest/v1/rpc/lounge_block_user', { body: { p_target_user_id: id }, token, context });
      }
      return { blocked_id: id, status: 'blocked_local' };
    }

    async unblockUser(targetUserId) {
      const id = String(targetUserId || '').trim();
      this.removeLocalBlock(id);
      if (this.configured() && this.currentSession()) {
        const context = this._context();
        const token = this._requireAuthToken(context);
        return this._request('/rest/v1/rpc/lounge_unblock_user', { body: { p_target_user_id: id }, token, context });
      }
      return { blocked_id: id, status: 'unblocked_local' };
    }

    async reportContent({ targetType, targetId, reason, detail = '' } = {}) {
      const context = this._context();
      const token = this._requireAuthToken(context);
      const payload = playgroundDomain().validateReport({ targetType, targetId, reason, detail });
      return this._request('/rest/v1/rpc/lounge_report_content', {
        body: { p_target_type: payload.targetType, p_target_id: payload.targetId, p_reason: payload.reason, p_detail: payload.detail },
        token,
        context
      });
    }

    async listObservatory({ regionId = '', kind = 'all', limit = 20 } = {}) {
      const context = this._context();
      const session = this.currentSession();
      const token = (session && (!session.expires_at || session.expires_at > this.now() / 1000 + 30)) ? session.access_token : '';
      return this._request('/rest/v1/rpc/lounge_list_observatory', {
        body: { p_region_id: String(regionId || ''), p_kind: String(kind || 'all'), p_limit: Math.min(40, Math.max(1, Number(limit) || 20)) },
        token,
        context
      });
    }

    async sendUsageEvent(eventName) {
      const tel = telemetryDomain();
      if (!tel || !Object.prototype.hasOwnProperty.call(tel.EVENTS, eventName)) {
        throw this._error('INVALID_EVENT', '허용되지 않은 통계 사건입니다.');
      }
      if (!this.configured() || !this.online()) return { ok: false, skipped: true };
      const context = this._context();
      return this._request('/rest/v1/rpc/lounge_increment_usage_event', {
        body: { p_event_name: String(eventName) },
        token: '',
        context
      });
    }
  }

  const api = Object.freeze({ SupabaseLoungeService, LOUNGE_PREFS_KEY, LOUNGE_BLOCKS_KEY });
  T.LoungeService = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
