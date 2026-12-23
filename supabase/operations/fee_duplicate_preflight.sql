-- Duplicate voucher preflight.
--
-- One voucher per student per month is a rule the application enforces, but no
-- database constraint has ever held it, so a school may already carry
-- duplicates. Run this before adding the unique constraint in a later
-- migration. It only reports; it changes nothing.
--
-- Reconcile every row this returns first. Keep the voucher that carries the
-- payments and remove the empty one through the fee collection workflow.

select f.student_id,
  s.name as student_name,
  c.name as class_name,
  f.month,
  count(*) as vouchers,
  sum(case when paid.total > 0 then 1 else 0 end) as vouchers_with_payments,
  sum(paid.total) as total_paid,
  jsonb_agg(jsonb_build_object('id', f.id, 'scanCode', f.scan_code,
    'amount', f.amount, 'dueDate', f.due_date, 'paid', paid.total)
    order by f.id) as detail
from public.school_fees f
join public.school_students s on s.school_id = f.school_id and s.id = f.student_id
join public.school_classes c on c.school_id = s.school_id and c.id = s.class_id
cross join lateral (
  select coalesce(sum(p.amount), 0) as total
  from public.school_fee_payments p
  where p.school_id = f.school_id and p.fee_id = f.id) paid
group by f.student_id, s.name, c.name, f.month
having count(*) > 1
order by c.name, s.name, f.month;
