update public.creator_tier_levels as t set rate = v.rate, updated_at = now()
from (values (1, 10), (2, 11), (3, 12), (4, 13), (5, 14), (6, 15), (7, 16),
             (8, 17), (9, 18), (10, 19), (11, 21), (12, 22), (13, 23), (14, 25)) as v(level, rate)
where t.level = v.level;
