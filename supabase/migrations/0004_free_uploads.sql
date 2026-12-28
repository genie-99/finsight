-- 카드와 계좌 명세서를 하나씩 올릴 수 있도록 무료 업로드를 월 2회로 늘린다. 나머지 동작과 권한은 0002와 같다.
create or replace function public.start_ai_attempt(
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
  if successes >= (case p_plan when 'free' then 2 else 5 end) then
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
