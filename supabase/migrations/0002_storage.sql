create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  source text not null check (length(trim(source)) between 1 and 30),
  occurred_on date not null,
  merchant text not null check (length(trim(merchant)) between 1 and 100),
  amount_krw bigint not null check (amount_krw between -9007199254740991 and 9007199254740991),
  category text not null check (category in
    ('식비','카페·간식','교통','쇼핑','생활·마트','주거·통신','의료·건강','문화·여가','교육','여행','기타')),
  subscription_kind text check (subscription_kind in ('영상','음악','AI·소프트웨어','클라우드','쇼핑멤버십','기타'))
);
create index on public.transactions (user_id, source, occurred_on);

create table public.insights (
  user_id uuid not null references auth.users(id) on delete cascade,
  month text not null check (month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  body jsonb not null check (jsonb_typeof(body) = 'object'
    and body ?& array['summary', 'tips']
    and jsonb_typeof(body->'summary') = 'string' and jsonb_typeof(body->'tips') = 'array'),
  created_at timestamptz not null default now(),
  primary key (user_id, month)
);

create table public.ai_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('upload', 'insight')),
  status text not null check (status in ('processing', 'succeeded', 'failed')),
  started_at timestamptz not null default now()
);
create unique index ai_attempts_one_processing on public.ai_attempts (user_id) where status = 'processing';
create index on public.ai_attempts (user_id, kind, started_at);

alter table public.transactions enable row level security;
alter table public.insights enable row level security;
alter table public.ai_attempts enable row level security;
revoke all on public.transactions, public.insights, public.ai_attempts from public, anon, authenticated;
grant select, delete on public.transactions, public.insights to authenticated;
grant select, update (status) on public.ai_attempts to authenticated;

create schema finsight_private;
revoke all on schema finsight_private from public, anon, authenticated;

-- 소유자가 서버 증명의 SHA-256 지문만 등록한다. 등록 전에는 쓰기를 거절한다.
create table finsight_private.storage_config (
  singleton boolean primary key default true check (singleton),
  proof_sha256 text not null check (proof_sha256 ~ '^[0-9a-f]{64}$')
);
revoke all on finsight_private.storage_config from public, anon, authenticated;

create function finsight_private.is_storage_server() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from finsight_private.storage_config
     where proof_sha256 = encode(sha256(convert_to(
       nullif(current_setting('request.headers', true), '')::json ->> 'x-finsight-storage', 'UTF8'
     )), 'hex')
  )
$$;
revoke all on function finsight_private.is_storage_server() from public, anon, authenticated;
grant execute on function finsight_private.is_storage_server() to authenticated;

create policy read_transactions on public.transactions for select to authenticated
  using (user_id = (select auth.uid()));
create policy delete_transactions on public.transactions for delete to authenticated
  using (user_id = (select auth.uid()));
create policy read_insights on public.insights for select to authenticated
  using (user_id = (select auth.uid()) and (select finsight_private.is_storage_server()));
create policy delete_insights on public.insights for delete to authenticated
  using (user_id = (select auth.uid()));
create policy read_attempts on public.ai_attempts for select to authenticated
  using (user_id = (select auth.uid()));
create policy fail_attempt on public.ai_attempts for update to authenticated
  using (user_id = (select auth.uid()) and status = 'processing')
  with check (user_id = (select auth.uid()) and status = 'failed');

-- 빈 계정에서도 동일한 행을 잠근다. 시작·완료·삭제 모두 이 잠금을 먼저 얻는다.
create function finsight_private.lock_member(require_server boolean) returns uuid
language plpgsql set search_path = '' as $$
declare
  member uuid := auth.uid();
begin
  if require_server and not finsight_private.is_storage_server() then
    raise insufficient_privilege using message = 'storage_server_required';
  end if;
  perform 1 from auth.users where id = member for no key update;
  if not found then raise insufficient_privilege using message = 'member_required'; end if;
  return member;
end;
$$;

create function finsight_private.partial_overlap(member uuid, card text, first_day date, last_day date, unread integer)
returns boolean language sql stable set search_path = '' as $$
  select unread > 0 and exists (
    select 1 from public.transactions where user_id = member and source = card
      and occurred_on between first_day and last_day
  )
$$;

create function public.start_ai_attempt(
  p_kind text, p_plan text, p_source text default null, p_from date default null,
  p_to date default null, p_unread integer default 0
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  member uuid := finsight_private.lock_member(true);
  started timestamptz := clock_timestamp();
  month_start timestamptz := date_trunc('month', started at time zone 'Asia/Seoul') at time zone 'Asia/Seoul';
  tries integer;
  successes integer;
  attempt_id uuid;
  overlap boolean;
begin
  if p_kind is null or p_kind not in ('upload', 'insight') or p_plan is null or p_plan not in ('free', 'pro') then
    raise sqlstate 'PT400' using message = 'invalid_attempt';
  end if;
  if p_kind = 'upload' and (p_source is null or length(trim(p_source)) not between 1 and 30
    or p_from is null or p_to is null or p_from > p_to or p_unread is null or p_unread < 0) then
    raise sqlstate 'PT400' using message = 'invalid_statement';
  end if;

  update public.ai_attempts set status = 'failed' where user_id = member and status = 'processing'
    and started_at <= started - interval '6 minutes';
  if p_kind = 'insight' and p_plan <> 'pro' then return jsonb_build_object('status', 'pro_required'); end if;
  if exists (select 1 from public.ai_attempts where user_id = member and status = 'processing') then
    return jsonb_build_object('status', 'busy');
  end if;

  select count(*), count(*) filter (where status = 'succeeded') into tries, successes
    from public.ai_attempts where user_id = member and kind = p_kind and started_at >= month_start;
  if tries >= 10 then return jsonb_build_object('status', 'attempt_limit'); end if;
  if successes >= (case p_plan when 'free' then 1 else 5 end) then
    return jsonb_build_object('status', 'usage_limit');
  end if;

  overlap := p_kind = 'upload' and finsight_private.partial_overlap(member, p_source, p_from, p_to, p_unread);
  insert into public.ai_attempts(user_id, kind, status, started_at)
    values (member, p_kind, case when overlap then 'failed' else 'processing' end, started)
    returning id into attempt_id;
  if overlap then return jsonb_build_object('status', 'overlap'); end if;
  return jsonb_build_object('status', 'started', 'id', attempt_id);
end;
$$;

create function finsight_private.finish_attempt(member uuid, attempt uuid, expected_kind text)
returns void language plpgsql set search_path = '' as $$
begin
  update public.ai_attempts set status = 'succeeded'
    where user_id = member and id = attempt and kind = expected_kind and status = 'processing'
      and started_at > clock_timestamp() - interval '6 minutes';
  if not found then raise sqlstate 'PT409' using message = 'attempt_inactive'; end if;
end;
$$;

create function public.replace_transactions(
  p_attempt uuid, p_source text, p_from date, p_to date, p_unread integer, p_rows jsonb
) returns void language plpgsql security definer set search_path = '' as $$
declare
  member uuid := finsight_private.lock_member(true);
  inserted integer;
begin
  perform finsight_private.finish_attempt(member, p_attempt, 'upload');
  if p_from is null or p_to is null or p_from > p_to or p_unread is null or p_unread < 0
    or jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 5000 then
    raise sqlstate 'PT400' using message = 'invalid_statement';
  end if;
  if finsight_private.partial_overlap(member, p_source, p_from, p_to, p_unread) then
    raise sqlstate 'PT409' using message = 'overlap';
  end if;

  delete from public.transactions where user_id = member and source = p_source and occurred_on between p_from and p_to;
  insert into public.transactions(user_id, source, occurred_on, merchant, amount_krw, category, subscription_kind)
    select member, p_source, r.occurred_on, r.merchant, r.amount_krw, r.category, r.subscription_kind
    from jsonb_to_recordset(p_rows) as r(occurred_on date, merchant text, amount_krw bigint, category text, subscription_kind text)
    where r.occurred_on between p_from and p_to;
  get diagnostics inserted = row_count;
  if inserted <> jsonb_array_length(p_rows) then raise sqlstate 'PT400' using message = 'invalid_statement'; end if;
end;
$$;

create function public.save_insight(p_attempt uuid, p_month text, p_body jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  member uuid := finsight_private.lock_member(true);
begin
  perform finsight_private.finish_attempt(member, p_attempt, 'insight');
  insert into public.insights(user_id, month, body, created_at) values (member, p_month, p_body, clock_timestamp())
    on conflict (user_id, month) do update set body = excluded.body, created_at = excluded.created_at;
end;
$$;

create function public.delete_analysis_data() returns void
language plpgsql security definer set search_path = '' as $$
declare
  member uuid := finsight_private.lock_member(false);
begin
  update public.ai_attempts set status = 'failed' where user_id = member and status = 'processing';
  delete from public.transactions where user_id = member;
  delete from public.insights where user_id = member;
end;
$$;

revoke all on function finsight_private.lock_member(boolean),
  finsight_private.partial_overlap(uuid, text, date, date, integer),
  finsight_private.finish_attempt(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.start_ai_attempt(text, text, text, date, date, integer),
  public.replace_transactions(uuid, text, date, date, integer, jsonb),
  public.save_insight(uuid, text, jsonb), public.delete_analysis_data() from public, anon, authenticated;
grant execute on function public.start_ai_attempt(text, text, text, date, date, integer),
  public.replace_transactions(uuid, text, date, date, integer, jsonb),
  public.save_insight(uuid, text, jsonb), public.delete_analysis_data() to authenticated;
