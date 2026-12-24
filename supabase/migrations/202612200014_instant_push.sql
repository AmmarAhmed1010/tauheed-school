-- Instant push, with the schedule kept only as a retry.
--
-- Push used to be sent only by the nightly cron, so exactly one drain ran at a
-- time and a claim that lasted the length of the query was enough. Now every
-- write that queues a message drains the outbox after it has answered, so two
-- teachers saving registers at the same moment drain at the same moment.
-- `for update skip locked` holds a row only while school_push_due runs; once it
-- returns, the rows are unsettled and unlocked again, and a second drain would
-- send every one of them a second time. So a claim now leases the row.
--
-- The lease grows with the attempt count, because the failure worth surviving
-- is a push service that is down for a while, not one that refuses a single
-- message. Retrying hard would burn every attempt inside a minute and give up
-- long before the afternoon run that is meant to be the net.
--
-- A message is abandoned once it is twelve hours old however many attempts are
-- left: an absence told to a parent the next morning is worse than silence.
begin;

alter table public.school_push_outbox add column if not exists claimed_at timestamptz;

create or replace function public.school_push_due(p_school text, p_limit integer default 50)
returns jsonb language plpgsql set search_path = public, pg_temp as $$
declare claimed bigint[];
begin
  -- Too old to be worth delivering, whatever its attempt count says.
  update public.school_push_outbox set settled_at = now(),
    last_error = coalesce(last_error, 'Abandoned after 12 hours')
    where school_id = p_school and settled_at is null
      and created_at < now() - interval '12 hours';
  select coalesce(array_agg(id), '{}'::bigint[]) into claimed from (
    select id from public.school_push_outbox
    where school_id = p_school and settled_at is null and attempts < 20
      and (claimed_at is null
        or claimed_at < now() - least(interval '2 minutes' * attempts, interval '1 hour'))
    order by id limit least(greatest(coalesce(p_limit,50),1),200) for update skip locked) due;
  if cardinality(claimed) = 0 then return jsonb_build_object('items','[]'::jsonb); end if;
  update public.school_push_outbox set attempts = attempts + 1, claimed_at = now()
    where id = any(claimed);
  -- Anything that has now used up its attempts is settled as failed, so the
  -- outbox cannot grow without bound.
  update public.school_push_outbox set settled_at = now(),
    last_error = coalesce(last_error,'Gave up after 20 attempts')
    where id = any(claimed) and attempts >= 20 and settled_at is null;
  return jsonb_build_object('items', coalesce((
    select jsonb_agg(jsonb_build_object('id',o.id,'title',o.title,'body',o.body,
      'payload',o.payload,'tokens',coalesce((
        select jsonb_agg(distinct d.token) from public.school_push_devices d
        where d.school_id = p_school
          and d.user_id in (select r.user_id from public.school_push_recipients(p_school,o.audience) r)),
        '[]'::jsonb)) order by o.id)
    from public.school_push_outbox o where o.id = any(claimed)), '[]'::jsonb));
end $$;

-- Records a failure without settling the message, so the next drain tries it
-- again once the lease has run out. school_push_settle is for messages that are
-- finished with, successfully or not; using it for a failure retired the
-- message on its first bad night and no retry ever happened.
create function public.school_push_fail(p_school text, p_ids bigint[], p_error text)
returns jsonb language sql set search_path = public, pg_temp as $$
  with held as (
    update public.school_push_outbox set last_error = p_error
    where school_id = p_school and id = any(p_ids) and settled_at is null returning 1)
  select jsonb_build_object('held', (select count(*) from held));
$$;

revoke all on function public.school_push_fail(text,bigint[],text) from public, anon, authenticated;
grant execute on function public.school_push_fail(text,bigint[],text) to service_role;

commit;
