-- 연결 번호는 한 번의 동의를 식별한다. 재동의해도 거래의 카드·이벤트 키는 유지된다.
create table public.card_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null check (provider = 'virtual'),
  card_ref text not null check (card_ref in ('example-card','example-transit')),
  scope text[] not null check (cardinality(scope) > 0 and scope <@ array['approvals','cancellations']),
  agreed_at timestamptz not null default clock_timestamp(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  last_collected_at timestamptz,
  sync_cursor integer not null default 0 check (sync_cursor >= 0),
  unique(user_id, provider, card_ref)
);
alter table public.card_connections enable row level security;
revoke all on public.card_connections from public, anon, authenticated;
grant select on public.card_connections to authenticated;
create policy read_own_cards on public.card_connections for select to authenticated
  using (user_id = (select auth.uid()));

alter table public.transactions
  add column sync_card text,
  add column card_event_key text,
  add check ((sync_card is null) = (card_event_key is null));
create unique index transactions_card_event on public.transactions(user_id, sync_card, card_event_key)
  where card_event_key is not null;

create function public.connect_virtual_card(p_terms text, p_card_ref text default 'example-card') returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  member uuid := finsight_private.lock_member(true);
  connection uuid;
begin
  perform 1 from public.profiles where user_id = member and terms_version = p_terms;
  if not found then raise insufficient_privilege; end if;
  select id into connection from public.card_connections where user_id = member and provider = 'virtual'
    and card_ref = p_card_ref and revoked_at is null and expires_at > clock_timestamp()
    and scope @> array['approvals','cancellations'];
  if found then return connection; end if;

  insert into public.card_connections(user_id, provider, card_ref, scope, expires_at)
    values(member, 'virtual', p_card_ref, array['approvals','cancellations'], clock_timestamp() + interval '30 days')
    on conflict (user_id, provider, card_ref) do update set id = excluded.id, scope = excluded.scope,
      agreed_at = excluded.agreed_at, expires_at = excluded.expires_at, revoked_at = null,
      last_collected_at = null, sync_cursor = 0
    returning id into connection;
  return connection;
end;
$$;

create function public.disconnect_card(p_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare member uuid := finsight_private.lock_member(false);
begin
  update public.card_connections set revoked_at = coalesce(revoked_at, clock_timestamp())
    where user_id = member and id = p_id;
  return found;
end;
$$;

-- 작업 전용 JWT의 서명된 app_metadata와 기존 서버 저장 증명을 둘 다 확인한다.
create function finsight_private.require_card_worker() returns void
language plpgsql stable set search_path = '' as $$
begin
  if not finsight_private.is_storage_server() or
     (nullif(current_setting('request.jwt.claims', true),'')::jsonb #> '{app_metadata,finsight_card_worker}')
       is distinct from 'true'::jsonb then raise insufficient_privilege; end if;
end;
$$;

create function finsight_private.card_collectible(c public.card_connections, terms text) returns boolean
language sql volatile set search_path = '' as $$
  select c.provider = 'virtual' and c.scope @> array['approvals','cancellations']
    and c.revoked_at is null and c.expires_at > clock_timestamp()
    and exists(select 1 from public.profiles p where p.user_id = c.user_id and p.terms_version = terms)
$$;

create function public.list_sync_cards(p_after uuid, p_terms text) returns table(id uuid)
language plpgsql security definer set search_path = '' as $$
begin
  perform finsight_private.require_card_worker();
  return query select c.id from public.card_connections c where (p_after is null or c.id > p_after)
    and finsight_private.card_collectible(c, p_terms) order by c.id limit 100;
end;
$$;

create function public.read_sync_card(p_id uuid, p_terms text) returns table(id uuid, card_ref text, cursor integer)
language plpgsql security definer set search_path = '' as $$
begin
  perform finsight_private.require_card_worker();
  return query select c.id, c.card_ref, c.sync_cursor from public.card_connections c
    where c.id = p_id and finsight_private.card_collectible(c, p_terms);
end;
$$;

create function public.apply_card_collection(p_id uuid, p_cursor integer, p_next integer, p_rows jsonb,
  p_status text, p_terms text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare c public.card_connections;
begin
  perform finsight_private.require_card_worker();
  -- 저장·해제·전체 삭제는 모두 회원 행을 먼저 잠근다. 제공자 응답을 기다리는 동안은 잠그지 않는다.
  perform 1 from auth.users u join public.card_connections cc on cc.user_id = u.id
    where cc.id = p_id for no key update of u;
  select * into c from public.card_connections where id = p_id for update;
  if not found or not finsight_private.card_collectible(c, p_terms) then return false; end if;
  -- 같은 동의에 대한 제공자 철회는 앞선 수집이 커서를 이동했어도 반영한다.
  if p_status in ('expired','revoked') then
    update public.card_connections set revoked_at = clock_timestamp() where id = p_id;
    return true;
  end if;
  if c.sync_cursor is distinct from p_cursor then return false; end if;
  if p_status is distinct from 'active' or p_next is null or p_next < p_cursor
    or jsonb_typeof(p_rows) is distinct from 'array' then raise exception 'invalid_collection'; end if;

  insert into public.transactions(user_id, source, sync_card, card_event_key, occurred_on, merchant, amount_krw, category, subscription_kind)
    select c.user_id, case c.card_ref when 'example-transit' then '가상 교통 카드' else '가상 연결 카드' end, c.provider || '/' || c.card_ref, e.event_key, e.occurred_on, e.merchant, e.amount_krw, e.category, e.subscription_kind
    from jsonb_to_recordset(p_rows) as e(event_key text, occurred_on date, merchant text, amount_krw bigint, category text, subscription_kind text)
    on conflict (user_id, sync_card, card_event_key) where card_event_key is not null do nothing;
  update public.card_connections set sync_cursor = p_next, last_collected_at = clock_timestamp() where id = c.id;
  return true;
end;
$$;

revoke all on function finsight_private.require_card_worker(),
  finsight_private.card_collectible(public.card_connections, text) from public, anon, authenticated;
revoke all on function public.connect_virtual_card(text,text), public.disconnect_card(uuid), public.list_sync_cards(uuid,text),
  public.read_sync_card(uuid,text), public.apply_card_collection(uuid,integer,integer,jsonb,text,text) from public, anon, authenticated;
grant execute on function public.connect_virtual_card(text,text), public.disconnect_card(uuid), public.list_sync_cards(uuid,text),
  public.read_sync_card(uuid,text), public.apply_card_collection(uuid,integer,integer,jsonb,text,text) to authenticated;

-- 파일 교체는 같은 별칭의 자동 수집 행을 보존한다. 전체 삭제는 동의와 거래를 함께 지운다.
create or replace function finsight_private.partial_overlap(member uuid, card text, first_day date, last_day date, unread integer)
returns boolean language sql stable set search_path = '' as $$
  select unread > 0 and exists (
    select 1 from public.transactions where card_event_key is null and user_id = member and source = card
      and occurred_on between first_day and last_day
  )
$$;

create or replace function public.replace_transactions(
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

  delete from public.transactions where card_event_key is null and user_id = member and source = p_source and occurred_on between p_from and p_to;
  insert into public.transactions(user_id, source, occurred_on, merchant, amount_krw, category, subscription_kind)
    select member, p_source, r.occurred_on, r.merchant, r.amount_krw, r.category, r.subscription_kind
    from jsonb_to_recordset(p_rows) as r(occurred_on date, merchant text, amount_krw bigint, category text, subscription_kind text)
    where r.occurred_on between p_from and p_to;
  get diagnostics inserted = row_count;
  if inserted <> jsonb_array_length(p_rows) then raise sqlstate 'PT400' using message = 'invalid_statement'; end if;
end;
$$;

create or replace function public.delete_analysis_data() returns void
language plpgsql security definer set search_path = '' as $$
declare
  member uuid := finsight_private.lock_member(false);
begin
  update public.ai_attempts set status = 'failed' where user_id = member and status = 'processing';
  delete from public.card_connections where user_id = member;
  delete from public.transactions where user_id = member;
  delete from public.insights where user_id = member;
end;
$$;
