-- 술술트래블 확장 5단계: 라운지 놀이터(댓글·지역 모닥불·신고·차단·운영·여행 관측소) 및 익명 사용 통계.
-- 기존 backend/supabase-travel.sql -> backend/supabase-lounge.sql 적용 후 추가로 실행한다.
-- private 스키마는 Data API Exposed schemas에 절대 추가하지 않는다.
begin;

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- 1. 공개 엽서 댓글
create table if not exists public.public_essay_comments (
  id uuid primary key default gen_random_uuid(),
  essay_id uuid not null references public.public_essays(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (length(btrim(body)) between 1 and 300),
  is_hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists public_essay_comments_essay_idx on public.public_essay_comments(essay_id, created_at asc);
create index if not exists public_essay_comments_user_idx on public.public_essay_comments(user_id, created_at desc);

-- 2. 지역별 모닥불(채팅)
create table if not exists public.region_campfire_messages (
  id uuid primary key default gen_random_uuid(),
  region_id text not null check (region_id ~ '^[a-zA-Z0-9가-힣:_-]{2,80}$'),
  user_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (length(btrim(body)) between 1 and 300),
  is_hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists region_campfire_messages_region_idx on public.region_campfire_messages(region_id, created_at desc);
create index if not exists region_campfire_messages_user_idx on public.region_campfire_messages(user_id, created_at desc);

-- 3. 사용자 차단 목록
create table if not exists public.lounge_user_blocks (
  blocker_id uuid not null references auth.users(id) on delete cascade,
  blocked_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index if not exists lounge_user_blocks_blocker_idx on public.lounge_user_blocks(blocker_id, created_at desc);

-- 4. 신고 기록 (본인 신고만 조회)
create table if not exists public.lounge_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users(id) on delete cascade,
  target_type text not null check (target_type in ('essay', 'comment', 'campfire', 'user')),
  target_id text not null check (length(btrim(target_id)) between 1 and 120),
  reason text not null check (reason in ('spam', 'abuse', 'privacy', 'other')),
  detail text not null default '' check (length(detail) <= 200),
  status text not null default 'open' check (status in ('open', 'reviewed', 'dismissed')),
  created_at timestamptz not null default now()
);
create index if not exists lounge_reports_reporter_idx on public.lounge_reports(reporter_id, created_at desc);
create index if not exists lounge_reports_status_idx on public.lounge_reports(status, created_at desc);

-- 5. 운영자 테이블 (private 스키마 전용)
create table if not exists private.lounge_moderators (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'moderator' check (role in ('moderator', 'admin')),
  created_at timestamptz not null default now()
);

-- 6. 여행 관측소 (축제·계절/날씨·항공/이동 체크 팁)
create table if not exists public.travel_observatory_items (
  id uuid primary key default gen_random_uuid(),
  region_id text not null default '' check (region_id = '' or region_id ~ '^[a-zA-Z0-9가-힣:_-]{2,80}$'),
  kind text not null check (kind in ('festival', 'weather', 'fare')),
  title text not null check (length(btrim(title)) between 1 and 100),
  summary text not null check (length(btrim(summary)) between 1 and 240),
  season_month smallint check (season_month is null or season_month between 1 and 12),
  source_label text not null default '' check (length(source_label) <= 60),
  source_url text not null default '' check (source_url = '' or source_url ~ '^https://'),
  starts_on date,
  ends_on date,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists travel_observatory_items_region_idx on public.travel_observatory_items(region_id, is_active, starts_on);

-- 7. 익명 사용 통계 카운터 (사용자·지역명·본문·기기 식별 컬럼을 아예 두지 않는다)
create table if not exists public.anonymous_usage_counters (
  event_day date not null,
  event_name text not null check (event_name in (
    'first_region_recorded',
    'visit_recorded',
    'essay_saved',
    'gravity_map_opened',
    'lounge_opened'
  )),
  event_count bigint not null default 0 check (event_count >= 0),
  updated_at timestamptz not null default now(),
  primary key (event_day, event_name)
);

-- RLS 활성화 및 최소 권한 (직접 INSERT/UPDATE/DELETE 전면 금지)
alter table public.public_essay_comments enable row level security;
alter table public.region_campfire_messages enable row level security;
alter table public.lounge_user_blocks enable row level security;
alter table public.lounge_reports enable row level security;
alter table private.lounge_moderators enable row level security;
alter table public.travel_observatory_items enable row level security;
alter table public.anonymous_usage_counters enable row level security;

revoke all on public.public_essay_comments, public.region_campfire_messages, public.lounge_user_blocks, public.lounge_reports, public.travel_observatory_items, public.anonymous_usage_counters from public, anon, authenticated;
revoke all on private.lounge_moderators from public, anon, authenticated;

grant select (id, essay_id, user_id, body, created_at) on public.public_essay_comments to anon, authenticated;
grant select (id, region_id, user_id, body, created_at) on public.region_campfire_messages to anon, authenticated;
grant select (blocker_id, blocked_id, created_at) on public.lounge_user_blocks to authenticated;
grant select (id, reporter_id, target_type, target_id, reason, detail, status, created_at) on public.lounge_reports to authenticated;
grant select (id, region_id, kind, title, summary, season_month, source_label, source_url, starts_on, ends_on, is_active, created_at) on public.travel_observatory_items to anon, authenticated;

drop policy if exists public_essay_comments_read on public.public_essay_comments;
create policy public_essay_comments_read on public.public_essay_comments
  for select to anon, authenticated
  using (
    is_hidden = false
    and (select private.lounge_is_public_user(user_id))
    and not exists (
      select 1 from public.lounge_user_blocks b
      where (select auth.uid()) is not null and b.blocker_id = (select auth.uid()) and b.blocked_id = user_id
    )
  );

drop policy if exists region_campfire_messages_read on public.region_campfire_messages;
create policy region_campfire_messages_read on public.region_campfire_messages
  for select to anon, authenticated
  using (
    is_hidden = false
    and (select private.lounge_is_public_user(user_id))
    and not exists (
      select 1 from public.lounge_user_blocks b
      where (select auth.uid()) is not null and b.blocker_id = (select auth.uid()) and b.blocked_id = user_id
    )
  );

drop policy if exists lounge_user_blocks_read on public.lounge_user_blocks;
create policy lounge_user_blocks_read on public.lounge_user_blocks
  for select to authenticated
  using ((select auth.uid()) = blocker_id);

drop policy if exists lounge_reports_read on public.lounge_reports;
create policy lounge_reports_read on public.lounge_reports
  for select to authenticated
  using ((select auth.uid()) = reporter_id);

drop policy if exists travel_observatory_items_read on public.travel_observatory_items;
create policy travel_observatory_items_read on public.travel_observatory_items
  for select to anon, authenticated
  using (is_active = true);

-- 보조: 운영자 여부 확인 (private.lounge_moderators 전용)
create or replace function private.lounge_is_moderator()
returns boolean language sql stable security definer set search_path = '' as $$
  select (select auth.uid()) is not null and exists (
    select 1 from private.lounge_moderators m where m.user_id = (select auth.uid())
  );
$$;
revoke all on function private.lounge_is_moderator() from public, anon, authenticated;

-- RPC 1: 공개 엽서 댓글 목록 (읽기 전용)
create or replace function private.lounge_list_comments(p_essay_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  with me as (select (select auth.uid()) as uid)
  select coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', c.id,
      'essay_id', c.essay_id,
      'user_id', c.user_id,
      'author_name', p.display_name,
      'body', c.body,
      'created_at', c.created_at
    ) order by c.created_at asc)
    from public.public_essay_comments c
    join public.travel_profiles p on p.user_id = c.user_id and p.is_public = true
    cross join me
    where c.essay_id = p_essay_id
      and c.is_hidden = false
      and not exists (
        select 1 from public.lounge_user_blocks b
        where me.uid is not null and b.blocker_id = me.uid and b.blocked_id = c.user_id
      )
  ), '[]'::jsonb);
$$;

-- RPC 2: 지역별 모닥불 메시지 목록 (읽기 전용)
create or replace function private.lounge_list_campfire(p_region_id text, p_limit integer default 30)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  caller uuid := (select auth.uid());
  safe_region text := btrim(coalesce(p_region_id, ''));
  lim integer := least(greatest(coalesce(p_limit, 30), 1), 50);
begin
  if safe_region = '' or safe_region !~ '^[a-zA-Z0-9가-힣:_-]{2,80}$' then
    raise exception 'INVALID_REGION' using errcode = '22023';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', m.id,
      'region_id', m.region_id,
      'user_id', m.user_id,
      'author_name', p.display_name,
      'body', m.body,
      'created_at', m.created_at
    ) order by m.created_at desc)
    from (
      select * from public.region_campfire_messages cm
      where cm.region_id = safe_region
        and cm.is_hidden = false
        and not exists (
          select 1 from public.lounge_user_blocks b
          where caller is not null and b.blocker_id = caller and b.blocked_id = cm.user_id
        )
      order by cm.created_at desc
      limit lim
    ) m
    join public.travel_profiles p on p.user_id = m.user_id and p.is_public = true
  ), '[]'::jsonb);
end;
$$;

-- RPC 3: 여행 관측소 목록 (읽기 전용)
create or replace function private.lounge_list_observatory(p_region_id text default '', p_kind text default 'all', p_limit integer default 20)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', o.id,
      'region_id', o.region_id,
      'kind', o.kind,
      'title', o.title,
      'summary', o.summary,
      'season_month', o.season_month,
      'source_label', o.source_label,
      'source_url', o.source_url,
      'starts_on', o.starts_on,
      'ends_on', o.ends_on
    ) order by o.starts_on asc nulls last, o.created_at desc)
    from (
      select * from public.travel_observatory_items i
      where i.is_active = true
        and (coalesce(btrim(p_region_id), '') = '' or i.region_id = '' or i.region_id = btrim(p_region_id))
        and (coalesce(p_kind, 'all') = 'all' or i.kind = p_kind)
      order by i.starts_on asc nulls last, i.created_at desc
      limit least(greatest(coalesce(p_limit, 20), 1), 40)
    ) o
  ), '[]'::jsonb);
$$;

-- RPC 4: 댓글 작성 (인증 전용)
create or replace function private.lounge_add_comment(p_essay_id uuid, p_body text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := (select auth.uid());
  safe_body text;
  out_row public.public_essay_comments%rowtype;
begin
  if caller is null then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  safe_body := private.lounge_clean_text(p_body, 300);
  if length(safe_body) < 1 then raise exception 'INVALID_TEXT' using errcode = '22023'; end if;
  perform 1 from public.public_essays e
    join public.travel_profiles p on p.user_id = e.user_id and p.is_public = true
    where e.id = p_essay_id;
  if not found then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  insert into public.public_essay_comments(essay_id, user_id, body)
    values (p_essay_id, caller, safe_body)
    returning * into out_row;
  return jsonb_build_object('id', out_row.id, 'essay_id', out_row.essay_id, 'user_id', out_row.user_id, 'body', out_row.body, 'created_at', out_row.created_at);
end;
$$;

-- RPC 5: 댓글 삭제 (본인 또는 운영자)
create or replace function private.lounge_delete_comment(p_comment_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare caller uuid := (select auth.uid());
begin
  if caller is null then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  delete from public.public_essay_comments
    where id = p_comment_id and (user_id = caller or private.lounge_is_moderator());
  return jsonb_build_object('id', p_comment_id, 'status', 'deleted');
end;
$$;

-- RPC 6: 지역 모닥불 메시지 작성 (인증 전용)
create or replace function private.lounge_post_campfire(p_region_id text, p_body text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := (select auth.uid());
  safe_region text := btrim(coalesce(p_region_id, ''));
  safe_body text;
  out_row public.region_campfire_messages%rowtype;
begin
  if caller is null then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if safe_region = '' or safe_region !~ '^[a-zA-Z0-9가-힣:_-]{2,80}$' then
    raise exception 'INVALID_REGION' using errcode = '22023';
  end if;
  safe_body := private.lounge_clean_text(p_body, 300);
  if length(safe_body) < 1 then raise exception 'INVALID_TEXT' using errcode = '22023'; end if;
  insert into public.region_campfire_messages(region_id, user_id, body)
    values (safe_region, caller, safe_body)
    returning * into out_row;
  return jsonb_build_object('id', out_row.id, 'region_id', out_row.region_id, 'user_id', out_row.user_id, 'body', out_row.body, 'created_at', out_row.created_at);
end;
$$;

-- RPC 7: 모닥불 메시지 삭제 (본인 또는 운영자)
create or replace function private.lounge_delete_campfire(p_message_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare caller uuid := (select auth.uid());
begin
  if caller is null then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  delete from public.region_campfire_messages
    where id = p_message_id and (user_id = caller or private.lounge_is_moderator());
  return jsonb_build_object('id', p_message_id, 'status', 'deleted');
end;
$$;

-- RPC 8: 사용자 차단 (인증 전용)
create or replace function private.lounge_block_user(p_target_user_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare caller uuid := (select auth.uid());
begin
  if caller is null then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if p_target_user_id is null or p_target_user_id = caller then
    raise exception 'INVALID_TARGET' using errcode = '22023';
  end if;
  insert into public.lounge_user_blocks(blocker_id, blocked_id)
    values (caller, p_target_user_id)
    on conflict do nothing;
  return jsonb_build_object('blocked_id', p_target_user_id, 'status', 'blocked');
end;
$$;

-- RPC 9: 사용자 차단 해제 (인증 전용)
create or replace function private.lounge_unblock_user(p_target_user_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare caller uuid := (select auth.uid());
begin
  if caller is null then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  delete from public.lounge_user_blocks where blocker_id = caller and blocked_id = p_target_user_id;
  return jsonb_build_object('blocked_id', p_target_user_id, 'status', 'unblocked');
end;
$$;

-- RPC 10: 신고 접수 (인증 전용)
create or replace function private.lounge_report_content(p_target_type text, p_target_id text, p_reason text, p_detail text default '')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := (select auth.uid());
  safe_target text := btrim(coalesce(p_target_id, ''));
  safe_detail text;
  out_id uuid;
begin
  if caller is null then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if p_target_type not in ('essay', 'comment', 'campfire', 'user')
     or p_reason not in ('spam', 'abuse', 'privacy', 'other')
     or length(safe_target) < 1 or length(safe_target) > 120 then
    raise exception 'INVALID_REPORT' using errcode = '22023';
  end if;
  safe_detail := private.lounge_clean_text(p_detail, 200);
  insert into public.lounge_reports(reporter_id, target_type, target_id, reason, detail)
    values (caller, p_target_type, safe_target, p_reason, safe_detail)
    returning id into out_id;
  return jsonb_build_object('id', out_id, 'status', 'open');
end;
$$;

-- RPC 11: 신고 처리 (운영자 전용)
create or replace function private.lounge_moderate_report(p_report_id uuid, p_status text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not private.lounge_is_moderator() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if p_status not in ('reviewed', 'dismissed') then raise exception 'INVALID_STATUS' using errcode = '22023'; end if;
  update public.lounge_reports set status = p_status where id = p_report_id;
  return jsonb_build_object('id', p_report_id, 'status', p_status);
end;
$$;

-- RPC 12: 익명 사용 통계 사건 카운터 증가 (지역명·본문·사용자 ID 절대 미수집)
create or replace function private.lounge_increment_usage_event(p_event_name text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  today_kst date := (now() at time zone 'Asia/Seoul')::date;
begin
  if p_event_name is null or p_event_name not in (
    'first_region_recorded',
    'visit_recorded',
    'essay_saved',
    'gravity_map_opened',
    'lounge_opened'
  ) then
    raise exception 'INVALID_EVENT' using errcode = '22023';
  end if;
  insert into public.anonymous_usage_counters(event_day, event_name, event_count, updated_at)
    values (today_kst, p_event_name, 1, now())
    on conflict (event_day, event_name) do update
      set event_count = public.anonymous_usage_counters.event_count + 1,
          updated_at = now();
  return jsonb_build_object('ok', true, 'event_name', p_event_name);
end;
$$;

-- Data API에는 invoker 래퍼만 공개한다.
create or replace function public.lounge_list_comments(p_essay_id uuid)
returns jsonb language sql security invoker set search_path = '' as $$ select private.lounge_list_comments(p_essay_id); $$;
create or replace function public.lounge_list_campfire(p_region_id text, p_limit integer default 30)
returns jsonb language sql security invoker set search_path = '' as $$ select private.lounge_list_campfire(p_region_id, p_limit); $$;
create or replace function public.lounge_list_observatory(p_region_id text default '', p_kind text default 'all', p_limit integer default 20)
returns jsonb language sql security invoker set search_path = '' as $$ select private.lounge_list_observatory(p_region_id, p_kind, p_limit); $$;
create or replace function public.lounge_add_comment(p_essay_id uuid, p_body text)
returns jsonb language sql security invoker set search_path = '' as $$ select private.lounge_add_comment(p_essay_id, p_body); $$;
create or replace function public.lounge_delete_comment(p_comment_id uuid)
returns jsonb language sql security invoker set search_path = '' as $$ select private.lounge_delete_comment(p_comment_id); $$;
create or replace function public.lounge_post_campfire(p_region_id text, p_body text)
returns jsonb language sql security invoker set search_path = '' as $$ select private.lounge_post_campfire(p_region_id, p_body); $$;
create or replace function public.lounge_delete_campfire(p_message_id uuid)
returns jsonb language sql security invoker set search_path = '' as $$ select private.lounge_delete_campfire(p_message_id); $$;
create or replace function public.lounge_block_user(p_target_user_id uuid)
returns jsonb language sql security invoker set search_path = '' as $$ select private.lounge_block_user(p_target_user_id); $$;
create or replace function public.lounge_unblock_user(p_target_user_id uuid)
returns jsonb language sql security invoker set search_path = '' as $$ select private.lounge_unblock_user(p_target_user_id); $$;
create or replace function public.lounge_report_content(p_target_type text, p_target_id text, p_reason text, p_detail text default '')
returns jsonb language sql security invoker set search_path = '' as $$ select private.lounge_report_content(p_target_type, p_target_id, p_reason, p_detail); $$;
create or replace function public.lounge_moderate_report(p_report_id uuid, p_status text)
returns jsonb language sql security invoker set search_path = '' as $$ select private.lounge_moderate_report(p_report_id, p_status); $$;
create or replace function public.lounge_increment_usage_event(p_event_name text)
returns jsonb language sql security invoker set search_path = '' as $$ select private.lounge_increment_usage_event(p_event_name); $$;

-- 기본 PUBLIC EXECUTE 제거 후 최소 권한 부여
revoke all on function
  private.lounge_list_comments(uuid),
  private.lounge_list_campfire(text, integer),
  private.lounge_list_observatory(text, text, integer),
  private.lounge_add_comment(uuid, text),
  private.lounge_delete_comment(uuid),
  private.lounge_post_campfire(text, text),
  private.lounge_delete_campfire(uuid),
  private.lounge_block_user(uuid),
  private.lounge_unblock_user(uuid),
  private.lounge_report_content(text, text, text, text),
  private.lounge_moderate_report(uuid, text),
  private.lounge_increment_usage_event(text),
  public.lounge_list_comments(uuid),
  public.lounge_list_campfire(text, integer),
  public.lounge_list_observatory(text, text, integer),
  public.lounge_add_comment(uuid, text),
  public.lounge_delete_comment(uuid),
  public.lounge_post_campfire(text, text),
  public.lounge_delete_campfire(uuid),
  public.lounge_block_user(uuid),
  public.lounge_unblock_user(uuid),
  public.lounge_report_content(text, text, text, text),
  public.lounge_moderate_report(uuid, text),
  public.lounge_increment_usage_event(text)
from public, anon, authenticated;

grant execute on function
  private.lounge_list_comments(uuid),
  private.lounge_list_campfire(text, integer),
  private.lounge_list_observatory(text, text, integer),
  private.lounge_increment_usage_event(text),
  public.lounge_list_comments(uuid),
  public.lounge_list_campfire(text, integer),
  public.lounge_list_observatory(text, text, integer),
  public.lounge_increment_usage_event(text)
to anon, authenticated;

grant execute on function
  private.lounge_add_comment(uuid, text),
  private.lounge_delete_comment(uuid),
  private.lounge_post_campfire(text, text),
  private.lounge_delete_campfire(uuid),
  private.lounge_block_user(uuid),
  private.lounge_unblock_user(uuid),
  private.lounge_report_content(text, text, text, text),
  private.lounge_moderate_report(uuid, text),
  public.lounge_add_comment(uuid, text),
  public.lounge_delete_comment(uuid),
  public.lounge_post_campfire(text, text),
  public.lounge_delete_campfire(uuid),
  public.lounge_block_user(uuid),
  public.lounge_unblock_user(uuid),
  public.lounge_report_content(text, text, text, text),
  public.lounge_moderate_report(uuid, text)
to authenticated;

notify pgrst, 'reload schema';
commit;
