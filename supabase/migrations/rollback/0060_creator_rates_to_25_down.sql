-- Undo 0060: the 0053 ladder, 12% to 40%.
update public.creator_tier_levels as t set rate = v.rate, updated_at = now()
from (values (1, 12), (2, 14), (3, 16), (4, 18), (5, 20), (6, 22), (7, 24),
             (8, 26), (9, 28), (10, 30), (11, 33), (12, 35), (13, 37), (14, 40)) as v(level, rate)
where t.level = v.level;
