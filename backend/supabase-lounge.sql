-- 술술트래블 확장 4단계: 공개 라운지·중력맵·공개 에세이·유료 권한 경계.
-- 기존 backend/supabase-travel.sql이 적용된 Supabase 프로젝트에 추가로 실행한다.
-- private 스키마는 Data API Exposed schemas에 절대 추가하지 않는다.
begin;

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- 1. 공개 프로필 (이메일·실명 미노출, 기본 비공개)
create table if not exists public.travel_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (length(btrim(display_name)) between 1 and 24),
  taste_line text not null default '' check (length(taste_line) <= 120),
  is_public boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists travel_profiles_public_idx on public.travel_profiles(is_public, updated_at desc);

-- 2. 공개 동의 지역 신호 (좌표·상세장소·한 줄·사진·여행ID 컬럼을 아예 두지 않는다)
create table if not exists public.public_region_signals (
  user_id uuid not null references auth.users(id) on delete cascade,
  region_id text not null check (region_id ~ '^[a-zA-Z0-9가-힣:_-]{2,80}$'),
  region_name text not null check (length(btrim(region_name)) between 1 and 60),
  path_label text not null default '' check (length(path_label) <= 120),
  flag text not null default '' check (length(flag) <= 12),
  is_domestic boolean not null default false,
  tags text[] not null default '{}',
  visited boolean not null default false,
  visit_count smallint not null default 0 check (visit_count between 0 and 99),
  revisit boolean not null default false,
  recommend boolean not null default false,
  wishlisted boolean not null default false,
  wishlist_reason text not null default '' check (length(wishlist_reason) <= 80),
  updated_at timestamptz not null default now(),
  primary key (user_id, region_id)
);
create index if not exists public_region_signals_region_idx on public.public_region_signals(region_id, user_id);
create index if not exists public_region_signals_user_idx on public.public_region_signals(user_id, updated_at desc);

-- 3. 공개 동의 에세이 엽서 (비공개·지인용·예시 글은 저장하지 않는다)
create table if not exists public.public_essays (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  client_essay_id text not null check (client_essay_id ~ '^[a-zA-Z0-9:_-]{2,120}$'),
  region_id text not null check (region_id ~ '^[a-zA-Z0-9가-힣:_-]{2,80}$'),
  region_name text not null default '' check (length(region_name) <= 60),
  flag text not null default '' check (length(flag) <= 12),
  title text not null check (length(btrim(title)) between 1 and 120),
  one_line text not null default '' check (length(one_line) <= 200),
  excerpt text not null check (length(btrim(excerpt)) between 1 and 1200),
  tags text[] not null default '{}',
  essay_date text not null default '' check (essay_date = '' or essay_date ~ '^\d{4}-\d{2}-\d{2}$'),
  reaction_count integer not null default 0 check (reaction_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, client_essay_id)
);
create index if not exists public_essays_region_idx on public.public_essays(region_id, created_at desc);
create index if not exists public_essays_user_idx on public.public_essays(user_id, updated_at desc);

-- 4. 공개 에세이 반응 (로그인 사용자 자신의 반응만 조회)
create table if not exists public.public_essay_reactions (
  essay_id uuid not null references public.public_essays(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('heart', 'revisit', 'bookmark')),
  created_at timestamptz not null default now(),
  primary key (essay_id, user_id, kind)
);
create index if not exists public_essay_reactions_user_idx on public.public_essay_reactions(user_id, essay_id);

-- 5. 서버 전용 유료 권한 판정 저장소 (트래블 단독 / 추후 패밀리 통합 확장 가능)
create table if not exists private.travel_entitlements (
  user_id uuid primary key references auth.users(id) on delete cascade,
  tier text not null default 'free' check (tier in ('free', 'travel_plus')),
  source text not null default 'standalone' check (source in ('standalone', 'family_bundle', 'promo')),
  expires_at timestamptz,
  updated_at timestamptz not null default now()
);

-- RLS 활성화 및 최소 권한 (직접 INSERT/UPDATE/DELETE 전면 금지)
alter table public.travel_profiles enable row level security;
alter table public.public_region_signals enable row level security;
alter table public.public_essays enable row level security;
alter table public.public_essay_reactions enable row level security;
alter table private.travel_entitlements enable row level security;

revoke all on public.travel_profiles, public.public_region_signals, public.public_essays, public.public_essay_reactions from public, anon, authenticated;
revoke all on private.travel_entitlements from public, anon, authenticated;

grant select (user_id, display_name, taste_line, is_public, updated_at) on public.travel_profiles to anon, authenticated;
grant select (user_id, region_id, region_name, path_label, flag, is_domestic, tags, visited, visit_count, revisit, recommend, wishlisted, wishlist_reason, updated_at) on public.public_region_signals to anon, authenticated;
grant select (id, user_id, client_essay_id, region_id, region_name, flag, title, one_line, excerpt, tags, essay_date, reaction_count, created_at, updated_at) on public.public_essays to anon, authenticated;
grant select (essay_id, user_id, kind, created_at) on public.public_essay_reactions to authenticated;

create or replace function private.lounge_is_public_user(p_user_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.travel_profiles p
    where p.user_id = p_user_id and p.is_public = true
  );
$$;
revoke all on function private.lounge_is_public_user(uuid) from public, anon;
grant execute on function private.lounge_is_public_user(uuid) to anon, authenticated;

drop policy if exists travel_profiles_read on public.travel_profiles;
create policy travel_profiles_read on public.travel_profiles
  for select to anon, authenticated
  using (is_public = true or (select auth.uid()) = user_id);

drop policy if exists public_region_signals_read on public.public_region_signals;
create policy public_region_signals_read on public.public_region_signals
  for select to anon, authenticated
  using ((select private.lounge_is_public_user(user_id)) or (select auth.uid()) = user_id);

drop policy if exists public_essays_read on public.public_essays;
create policy public_essays_read on public.public_essays
  for select to anon, authenticated
  using ((select private.lounge_is_public_user(user_id)) or (select auth.uid()) = user_id);

drop policy if exists public_essay_reactions_read on public.public_essay_reactions;
create policy public_essay_reactions_read on public.public_essay_reactions
  for select to authenticated
  using ((select auth.uid()) = user_id);

-- 입력 HTML/스크립트 방어 보조 함수
create or replace function private.lounge_clean_text(p_value text, p_max integer)
returns text language plpgsql immutable set search_path = '' as $$
declare v text := btrim(coalesce(p_value, ''));
begin
  if v ~* '<\s*\/?\s*(script|style|iframe|img|svg|object|embed|link|meta|base|form|input|button)\b'
     or v ~* '\bon[a-z]+\s*=' then
    raise exception 'INVALID_TEXT' using errcode = '22023';
  end if;
  return left(v, p_max);
end;
$$;
revoke all on function private.lounge_clean_text(text, integer) from public, anon, authenticated;

-- 6. RPC 1: 공개 중력맵 집계 (읽기 전용, 비공개·미동의 사용자 제외)
create or replace function private.lounge_get_gravity_map(p_scope text default 'all', p_limit integer default 24)
returns jsonb language sql stable security definer set search_path = '' as $$
  with valid_scope as (
    select case when p_scope in ('all', 'domestic', 'overseas', 'wishlist') then p_scope else 'all' end as scope,
           least(greatest(coalesce(p_limit, 24), 1), 40) as lim
  ),
  sig_agg as (
    select s.region_id,
           max(s.region_name) as region_name,
           max(s.path_label) as path_label,
           max(s.flag) as flag,
           bool_or(s.is_domestic) as is_domestic,
           count(distinct s.user_id) as traveler_count,
           coalesce(sum(least(s.visit_count, 5)), 0) as visit_sum,
           count(*) filter (where s.revisit) as revisit_count,
           count(*) filter (where s.recommend) as recommend_count,
           count(*) filter (where s.wishlisted) as wishlist_count,
           array_agg(distinct tag) filter (where tag is not null and tag <> '') as tag_list
    from public.public_region_signals s
    join public.travel_profiles p on p.user_id = s.user_id and p.is_public = true
    left join lateral unnest(s.tags) as tag on true
    group by s.region_id
  ),
  essay_agg as (
    select e.region_id,
           max(e.region_name) as region_name,
           max(e.flag) as flag,
           count(*) as essay_count,
           count(distinct e.user_id) as author_count
    from public.public_essays e
    join public.travel_profiles p on p.user_id = e.user_id and p.is_public = true
    group by e.region_id
  ),
  merged as (
    select coalesce(sa.region_id, ea.region_id) as region_id,
           coalesce(nullif(sa.region_name, ''), nullif(ea.region_name, ''), coalesce(sa.region_id, ea.region_id)) as region_name,
           coalesce(sa.path_label, '') as path_label,
           coalesce(nullif(sa.flag, ''), nullif(ea.flag, ''), '') as flag,
           coalesce(sa.is_domestic, coalesce(sa.region_id, ea.region_id) ~ '^kr-') as is_domestic,
           greatest(coalesce(sa.traveler_count, 0), coalesce(ea.author_count, 0)) as traveler_count,
           coalesce(sa.visit_sum, 0) as visit_sum,
           coalesce(sa.revisit_count, 0) as revisit_count,
           coalesce(sa.recommend_count, 0) as recommend_count,
           coalesce(sa.wishlist_count, 0) as wishlist_count,
           coalesce(ea.essay_count, 0) as essay_count,
           coalesce(sa.tag_list[1:4], '{}'::text[]) as top_tags,
           (coalesce(sa.visit_sum, 0) * 2
            + coalesce(sa.revisit_count, 0) * 4
            + coalesce(sa.recommend_count, 0) * 3
            + coalesce(sa.wishlist_count, 0) * 2
            + coalesce(ea.essay_count, 0) * 4) as mass
    from sig_agg sa
    full outer join essay_agg ea on ea.region_id = sa.region_id
  ),
  filtered as (
    select m.*
    from merged m, valid_scope vs
    where m.mass > 0
      and (
        vs.scope = 'all'
        or (vs.scope = 'domestic' and m.is_domestic = true)
        or (vs.scope = 'overseas' and m.is_domestic = false)
        or (vs.scope = 'wishlist' and m.wishlist_count > 0)
      )
    order by m.mass desc, m.essay_count desc, m.traveler_count desc, m.region_name asc
    limit (select lim from valid_scope)
  )
  select jsonb_build_object(
    'planets', coalesce((select jsonb_agg(to_jsonb(f)) from filtered f), '[]'::jsonb),
    'total_public_profiles', (select count(*) from public.travel_profiles where is_public = true)
  );
$$;

-- 7. RPC 2: 두 사람 간 공통 끌림 지역 수 및 목록 (인증 전용)
create or replace function private.lounge_get_gravity_overlap(p_target_user_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  with me as (
    select (select auth.uid()) as uid
  ),
  target_ok as (
    select p.user_id
    from public.travel_profiles p
    where p.user_id = p_target_user_id and p.is_public = true
  ),
  shared as (
    select s1.region_id, s1.region_name, s1.flag
    from public.public_region_signals s1
    join public.public_region_signals s2 on s2.region_id = s1.region_id
    join me on me.uid is not null and s1.user_id = me.uid
    join target_ok t on t.user_id = s2.user_id
    where (s1.visited or s1.revisit or s1.recommend or s1.wishlisted)
      and (s2.visited or s2.revisit or s2.recommend or s2.wishlisted)
    order by s1.region_name asc
    limit 20
  )
  select jsonb_build_object(
    'target_user_id', p_target_user_id,
    'overlap_count', (select count(*) from shared),
    'shared_regions', coalesce((select jsonb_agg(to_jsonb(sh)) from shared sh), '[]'::jsonb)
  );
$$;

-- 8. RPC 3: 지역 상세 (공개 엽서 목록 + 궤도 위 사람들 + 공통 끌림 수)
create or replace function private.lounge_get_region_detail(p_region_id text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  caller uuid := (select auth.uid());
  safe_region text := btrim(coalesce(p_region_id, ''));
begin
  if safe_region = '' or safe_region !~ '^[a-zA-Z0-9가-힣:_-]{2,80}$' then
    raise exception 'INVALID_REGION' using errcode = '22023';
  end if;
  return jsonb_build_object(
    'region_id', safe_region,
    'essays', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', e.id,
        'user_id', e.user_id,
        'client_essay_id', e.client_essay_id,
        'author_name', p.display_name,
        'region_id', e.region_id,
        'region_name', e.region_name,
        'flag', e.flag,
        'title', e.title,
        'one_line', e.one_line,
        'excerpt', e.excerpt,
        'tags', e.tags,
        'essay_date', e.essay_date,
        'reaction_count', e.reaction_count,
        'my_reactions', coalesce((
          select jsonb_agg(r.kind)
          from public.public_essay_reactions r
          where caller is not null and r.essay_id = e.id and r.user_id = caller
        ), '[]'::jsonb)
      ) order by e.created_at desc)
      from (
        select * from public.public_essays
        where region_id = safe_region
        order by created_at desc
        limit 20
      ) e
      join public.travel_profiles p on p.user_id = e.user_id and p.is_public = true
    ), '[]'::jsonb),
    'travelers', coalesce((
      select jsonb_agg(jsonb_build_object(
        'user_id', p.user_id,
        'display_name', p.display_name,
        'taste_line', p.taste_line,
        'visited', s.visited,
        'revisit', s.revisit,
        'wishlisted', s.wishlisted,
        'overlap_count', case
          when caller is null or caller = p.user_id then 0
          else (
            select count(*)
            from public.public_region_signals m
            join public.public_region_signals o on o.region_id = m.region_id
            where m.user_id = caller and o.user_id = p.user_id
          )
        end
      ) order by s.revisit desc, s.updated_at desc)
      from (
        select * from public.public_region_signals
        where region_id = safe_region
        order by revisit desc, updated_at desc
        limit 16
      ) s
      join public.travel_profiles p on p.user_id = s.user_id and p.is_public = true
    ), '[]'::jsonb)
  );
end;
$$;

-- 9. RPC 4: 공개 프로필 저장 (인증 전용)
create or replace function private.lounge_upsert_profile(p_display_name text, p_taste_line text, p_is_public boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := (select auth.uid());
  safe_name text;
  safe_taste text;
begin
  if caller is null then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  safe_name := private.lounge_clean_text(p_display_name, 24);
  if length(safe_name) < 1 then raise exception 'INVALID_PROFILE' using errcode = '22023'; end if;
  safe_taste := private.lounge_clean_text(p_taste_line, 120);
  insert into public.travel_profiles(user_id, display_name, taste_line, is_public, updated_at)
  values (caller, safe_name, safe_taste, coalesce(p_is_public, false), now())
  on conflict (user_id) do update
    set display_name = excluded.display_name,
        taste_line = excluded.taste_line,
        is_public = excluded.is_public,
        updated_at = now();
  return jsonb_build_object('user_id', caller, 'display_name', safe_name, 'taste_line', safe_taste, 'is_public', coalesce(p_is_public, false));
end;
$$;

-- 10. RPC 5: 공개 동의 지역 신호 동기화 (최대 100개, 좌표·사적 필드 거부)
create or replace function private.lounge_sync_public_signals(p_signals jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := (select auth.uid());
  item jsonb;
  rid text;
  rname text;
  plabel text;
  rflag text;
  rreason text;
  vcount integer;
  rtags text[];
  synced integer := 0;
begin
  if caller is null then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if p_signals is null or jsonb_typeof(p_signals) <> 'array' or jsonb_array_length(p_signals) > 100 then
    raise exception 'INVALID_SIGNALS' using errcode = '22023';
  end if;
  delete from public.public_region_signals where user_id = caller;
  for item in select value from jsonb_array_elements(p_signals) loop
    if jsonb_typeof(item) <> 'object' then raise exception 'INVALID_SIGNALS' using errcode = '22023'; end if;
    if item ? 'coords' or item ? 'lat' or item ? 'lng' or item ? 'spotName' or item ? 'oneLine' or item ? 'photo' then
      raise exception 'PRIVATE_FIELD_FORBIDDEN' using errcode = '22023';
    end if;
    rid := btrim(coalesce(item->>'regionId', ''));
    if rid !~ '^[a-zA-Z0-9가-힣:_-]{2,80}$' then raise exception 'INVALID_REGION' using errcode = '22023'; end if;
    rname := private.lounge_clean_text(item->>'regionName', 60);
    if length(rname) < 1 then raise exception 'INVALID_REGION' using errcode = '22023'; end if;
    plabel := private.lounge_clean_text(item->>'pathLabel', 120);
    rflag := left(coalesce(item->>'flag', ''), 12);
    rreason := private.lounge_clean_text(item->>'wishlistReason', 80);
    vcount := least(greatest(coalesce((item->>'visitCount')::integer, 0), 0), 99);
    rtags := coalesce((
      select array_agg(left(btrim(val), 20))
      from (select jsonb_array_elements_text(coalesce(item->'tags', '[]'::jsonb)) as val limit 6) t
      where btrim(val) <> ''
    ), '{}'::text[]);
    insert into public.public_region_signals(
      user_id, region_id, region_name, path_label, flag, is_domestic, tags,
      visited, visit_count, revisit, recommend, wishlisted, wishlist_reason, updated_at
    ) values (
      caller, rid, rname, plabel, rflag, coalesce((item->>'isDomestic')::boolean, false), rtags,
      coalesce((item->>'visited')::boolean, false), vcount,
      coalesce((item->>'revisit')::boolean, false),
      coalesce((item->>'recommend')::boolean, false),
      coalesce((item->>'wishlisted')::boolean, false),
      rreason, now()
    );
    synced := synced + 1;
  end loop;
  return jsonb_build_object('synced', synced);
end;
$$;

-- 11. RPC 6: 공개용 에세이 엽서 게시/수정 (인증 전용)
create or replace function private.lounge_publish_essay(p_essay jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := (select auth.uid());
  cid text;
  rid text;
  rname text;
  rflag text;
  etitle text;
  eone text;
  eexcerpt text;
  edate text;
  etags text[];
  out_id uuid;
begin
  if caller is null then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if p_essay is null or jsonb_typeof(p_essay) <> 'object' then
    raise exception 'INVALID_ESSAY' using errcode = '22023';
  end if;
  cid := btrim(coalesce(p_essay->>'clientEssayId', ''));
  rid := btrim(coalesce(p_essay->>'regionId', ''));
  if cid !~ '^[a-zA-Z0-9:_-]{2,120}$' or rid !~ '^[a-zA-Z0-9가-힣:_-]{2,80}$' then
    raise exception 'INVALID_ESSAY' using errcode = '22023';
  end if;
  rname := private.lounge_clean_text(p_essay->>'regionName', 60);
  rflag := left(coalesce(p_essay->>'flag', ''), 12);
  etitle := private.lounge_clean_text(p_essay->>'title', 120);
  eone := private.lounge_clean_text(p_essay->>'oneLine', 200);
  eexcerpt := private.lounge_clean_text(p_essay->>'excerpt', 1200);
  edate := btrim(coalesce(p_essay->>'essayDate', ''));
  if edate <> '' and edate !~ '^\d{4}-\d{2}-\d{2}$' then edate := ''; end if;
  if length(etitle) < 1 or length(eexcerpt) < 1 then
    raise exception 'INVALID_ESSAY' using errcode = '22023';
  end if;
  etags := coalesce((
    select array_agg(left(btrim(val), 20))
    from (select jsonb_array_elements_text(coalesce(p_essay->'tags', '[]'::jsonb)) as val limit 6) t
    where btrim(val) <> ''
  ), '{}'::text[]);
  insert into public.public_essays(
    user_id, client_essay_id, region_id, region_name, flag, title, one_line, excerpt, tags, essay_date, updated_at
  ) values (
    caller, cid, rid, rname, rflag, etitle, eone, eexcerpt, etags, edate, now()
  )
  on conflict (user_id, client_essay_id) do update
    set region_id = excluded.region_id,
        region_name = excluded.region_name,
        flag = excluded.flag,
        title = excluded.title,
        one_line = excluded.one_line,
        excerpt = excluded.excerpt,
        tags = excluded.tags,
        essay_date = excluded.essay_date,
        updated_at = now()
  returning id into out_id;
  return jsonb_build_object('id', out_id, 'client_essay_id', cid, 'status', 'published');
end;
$$;

-- 12. RPC 7: 공개 에세이 내리기 (인증 전용)
create or replace function private.lounge_unpublish_essay(p_client_essay_id text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := (select auth.uid());
  cid text := btrim(coalesce(p_client_essay_id, ''));
begin
  if caller is null then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  delete from public.public_essays where user_id = caller and client_essay_id = cid;
  return jsonb_build_object('client_essay_id', cid, 'status', 'unpublished');
end;
$$;

-- 13. RPC 8: 공개 에세이 반응 토글 (원자적 카운트 갱신)
create or replace function private.lounge_toggle_reaction(p_essay_id uuid, p_kind text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := (select auth.uid());
  active_now boolean;
  total_count integer;
begin
  if caller is null then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if p_kind is null or p_kind not in ('heart', 'revisit', 'bookmark') then
    raise exception 'INVALID_REACTION' using errcode = '22023';
  end if;
  perform 1 from public.public_essays e
  join public.travel_profiles p on p.user_id = e.user_id and p.is_public = true
  where e.id = p_essay_id for update of e;
  if not found then raise exception 'NOT_FOUND' using errcode = '22023'; end if;

  if exists (
    select 1 from public.public_essay_reactions
    where essay_id = p_essay_id and user_id = caller and kind = p_kind
  ) then
    delete from public.public_essay_reactions
    where essay_id = p_essay_id and user_id = caller and kind = p_kind;
    active_now := false;
  else
    insert into public.public_essay_reactions(essay_id, user_id, kind)
    values (p_essay_id, caller, p_kind);
    active_now := true;
  end if;

  select count(*) into total_count from public.public_essay_reactions where essay_id = p_essay_id;
  update public.public_essays set reaction_count = total_count where id = p_essay_id;
  return jsonb_build_object('essay_id', p_essay_id, 'kind', p_kind, 'active', active_now, 'reaction_count', total_count);
end;
$$;

-- 14. RPC 9: 호출자 자신의 유료 권한 조회 (서버만 판정)
create or replace function private.lounge_get_my_entitlement()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  caller uuid := (select auth.uid());
  row_data private.travel_entitlements%rowtype;
begin
  if caller is null then
    return jsonb_build_object('tier', 'free', 'source', 'standalone', 'expires_at', null);
  end if;
  select * into row_data from private.travel_entitlements where user_id = caller;
  if not found or row_data.tier <> 'travel_plus' or (row_data.expires_at is not null and row_data.expires_at <= now()) then
    return jsonb_build_object('tier', 'free', 'source', 'standalone', 'expires_at', null);
  end if;
  return jsonb_build_object('tier', row_data.tier, 'source', row_data.source, 'expires_at', row_data.expires_at);
end;
$$;

-- Data API에는 invoker 래퍼만 공개한다.
create or replace function public.lounge_get_gravity_map(p_scope text default 'all', p_limit integer default 24)
returns jsonb language sql security invoker set search_path = '' as $$ select private.lounge_get_gravity_map(p_scope, p_limit); $$;
create or replace function public.lounge_get_region_detail(p_region_id text)
returns jsonb language sql security invoker set search_path = '' as $$ select private.lounge_get_region_detail(p_region_id); $$;
create or replace function public.lounge_get_gravity_overlap(p_target_user_id uuid)
returns jsonb language sql security invoker set search_path = '' as $$ select private.lounge_get_gravity_overlap(p_target_user_id); $$;
create or replace function public.lounge_upsert_profile(p_display_name text, p_taste_line text, p_is_public boolean)
returns jsonb language sql security invoker set search_path = '' as $$ select private.lounge_upsert_profile(p_display_name, p_taste_line, p_is_public); $$;
create or replace function public.lounge_sync_public_signals(p_signals jsonb)
returns jsonb language sql security invoker set search_path = '' as $$ select private.lounge_sync_public_signals(p_signals); $$;
create or replace function public.lounge_publish_essay(p_essay jsonb)
returns jsonb language sql security invoker set search_path = '' as $$ select private.lounge_publish_essay(p_essay); $$;
create or replace function public.lounge_unpublish_essay(p_client_essay_id text)
returns jsonb language sql security invoker set search_path = '' as $$ select private.lounge_unpublish_essay(p_client_essay_id); $$;
create or replace function public.lounge_toggle_reaction(p_essay_id uuid, p_kind text)
returns jsonb language sql security invoker set search_path = '' as $$ select private.lounge_toggle_reaction(p_essay_id, p_kind); $$;
create or replace function public.lounge_get_my_entitlement()
returns jsonb language sql security invoker set search_path = '' as $$ select private.lounge_get_my_entitlement(); $$;

-- 기본 PUBLIC EXECUTE 제거 후 최소 권한 부여
revoke all on function
  private.lounge_get_gravity_map(text, integer),
  private.lounge_get_region_detail(text),
  private.lounge_get_gravity_overlap(uuid),
  private.lounge_upsert_profile(text, text, boolean),
  private.lounge_sync_public_signals(jsonb),
  private.lounge_publish_essay(jsonb),
  private.lounge_unpublish_essay(text),
  private.lounge_toggle_reaction(uuid, text),
  private.lounge_get_my_entitlement(),
  public.lounge_get_gravity_map(text, integer),
  public.lounge_get_region_detail(text),
  public.lounge_get_gravity_overlap(uuid),
  public.lounge_upsert_profile(text, text, boolean),
  public.lounge_sync_public_signals(jsonb),
  public.lounge_publish_essay(jsonb),
  public.lounge_unpublish_essay(text),
  public.lounge_toggle_reaction(uuid, text),
  public.lounge_get_my_entitlement()
from public, anon, authenticated;

grant execute on function
  private.lounge_get_gravity_map(text, integer),
  private.lounge_get_region_detail(text),
  public.lounge_get_gravity_map(text, integer),
  public.lounge_get_region_detail(text)
to anon, authenticated;

grant execute on function
  private.lounge_get_gravity_overlap(uuid),
  private.lounge_upsert_profile(text, text, boolean),
  private.lounge_sync_public_signals(jsonb),
  private.lounge_publish_essay(jsonb),
  private.lounge_unpublish_essay(text),
  private.lounge_toggle_reaction(uuid, text),
  private.lounge_get_my_entitlement(),
  public.lounge_get_gravity_overlap(uuid),
  public.lounge_upsert_profile(text, text, boolean),
  public.lounge_sync_public_signals(jsonb),
  public.lounge_publish_essay(jsonb),
  public.lounge_unpublish_essay(text),
  public.lounge_toggle_reaction(uuid, text),
  public.lounge_get_my_entitlement()
to authenticated;

notify pgrst, 'reload schema';
commit;
