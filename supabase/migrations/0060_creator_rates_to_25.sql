-- ============================================================
-- Creator rates capped at 25% (owner, 2026-12-18: "40% wala remove krdo commission vo hum bs 25% tak denge").
-- Back to the 0031 ladder: same 14 levels, ranks and sales thresholds; 10% at level 1, 25% at Crown (level 14),
-- and levels past Crown stay at 25%. Only NEW commission rows read these rates (each row snapshots its rate);
-- history is untouched. Rollback: rollback/0060_creator_rates_to_25_down.sql (the 0053 ladder, 12% to 40%).
-- ============================================================
update public.creator_tier_levels as t set rate = v.rate, updated_at = now()
from (values (1, 10), (2, 11), (3, 12), (4, 13), (5, 14), (6, 15), (7, 16),
             (8, 17), (9, 18), (10, 19), (11, 21), (12, 22), (13, 23), (14, 25)) as v(level, rate)
where t.level = v.level;
