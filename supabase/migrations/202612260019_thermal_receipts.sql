begin;

-- Thermal fee receipts. A receipt is a snapshot taken when a payment is saved,
-- so it now also keeps what the printed parent copy shows: the campus, the
-- student's code and father's or guardian's name, the voucher total, what was
-- paid on the voucher before this payment and the due date. Receipts saved
-- earlier keep their snapshot unchanged; the receipt prints what it has.
-- Copied from 202612200007 with those fields added.
create or replace function public.school_make_receipt(p_school text,p_payment text,p_actor uuid,p_time timestamptz)
returns jsonb language plpgsql set search_path=public,pg_temp as $$
declare result jsonb; num text;
begin
  num := 'R' || public.school_compact_number(nextval('public.school_receipt_sequence'));
  select jsonb_build_object('number',num,'paymentId',p.id,'feeId',f.id,'voucher',f.scan_code,
    'studentName',s.name,'className',c.name,'roll',s.roll,'month',f.month,'amount',p.amount,
    'reference',coalesce(p.reference,''),'date',p.date,'recordedAt',p_time,'cashier',coalesce(p_actor::text,'Historical record'),
    'schoolAddress',b.address,'schoolPhone',b.phone,'schoolEmail',b.email,
    'campus',coalesce(b.name,''),'studentCode',s.scan_code,
    'fatherName',coalesce(s.father_name,''),'guardian',coalesce(s.guardian,''),
    'feeAmount',f.amount,'dueDate',f.due_date,
    'paidBefore',(select coalesce(sum(x.amount),0) from public.school_fee_payments x
      where x.school_id=p_school and x.fee_id=f.id and x.id<>p.id),
    'balance',greatest(0,f.amount-(select coalesce(sum(x.amount),0) from public.school_fee_payments x where x.school_id=p_school and x.fee_id=f.id)),
    'otherDues',coalesce((select sum(greatest(0,ff.amount-coalesce((select sum(pp.amount) from public.school_fee_payments pp
      where pp.school_id=p_school and pp.fee_id=ff.id),0))) from public.school_fees ff
      where ff.school_id=p_school and ff.student_id=s.id and ff.id<>f.id),0))
    into result from public.school_fee_payments p join public.school_fees f on f.school_id=p.school_id and f.id=p.fee_id
    join public.school_students s on s.school_id=f.school_id and s.id=f.student_id
    join public.school_classes c on c.school_id=s.school_id and c.id=s.class_id
    left join public.school_branches b on b.school_id=c.school_id and b.id=c.branch_id
    where p.school_id=p_school and p.id=p_payment;
  if result is null then raise exception 'Payment not found'; end if;
  insert into public.school_payment_receipts(school_id,payment_id,fee_id,number,recorded_at,actor_id,snapshot)
    values(p_school,p_payment,result->>'feeId',num,p_time,p_actor,result);
  return result;
end $$;

revoke all on function public.school_make_receipt(text,text,uuid,timestamptz) from public,anon,authenticated;
grant execute on function public.school_make_receipt(text,text,uuid,timestamptz) to service_role;

commit;
