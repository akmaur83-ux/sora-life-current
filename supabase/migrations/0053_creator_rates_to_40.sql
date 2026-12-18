-- ============================================================
-- Creator rate ladder up to 40% (owner, 2026-12-18: "maximum 40% de sakte hain to sab increase kro, max
-- level pe 40 kro and baki apne hisab se adjust krdo"). Same 14 levels, ranks and sales thresholds; every
-- rate goes up, the top level pays 40%, and levels past Crown stay at 40%.
-- Only NEW commission rows read these rates (each row snapshots its rate); history is untouched.
-- Rollback: rollback/0053_creator_rates_to_40_down.sql (the 0031 ladder, 10% to 25%).
-- ============================================================
update public.creator_tier_levels as t set rate = v.rate, updated_at = now()
from (values (1, 12), (2, 14), (3, 16), (4, 18), (5, 20), (6, 22), (7, 24),
             (8, 26), (9, 28), (10, 30), (11, 33), (12, 35), (13, 37), (14, 40)) as v(level, rate)
where t.level = v.level;
