#!/bin/sh
# The store database tests on a scratch Postgres (0062 to 0082). Usage: sh scripts/test-store-growth-db.sh "psql -h ... -U postgres"
P="${1:-psql}"; D=store_growth_test; $P -qc "drop database if exists $D" -c "create database $D" || exit 1
for f in scripts/pg/store-decor-stubs.sql supabase/migrations/0062_creator_stores.sql supabase/migrations/0071_store_levels_decor.sql scripts/pg/shops-stubs.sql supabase/migrations/0074_shops.sql scripts/pg/shops-test.sql supabase/migrations/0075_owner_margin.sql supabase/migrations/0076_open_at_once.sql scripts/pg/shops-open-test.sql scripts/pg/store-growth-test.sql; do
  $P -d $D -v ON_ERROR_STOP=1 -qAt -f "$f" > /tmp/sg.out 2>&1 || { echo "FAILED in $f"; grep -E "ERROR|FAIL" /tmp/sg.out | head -5; exit 1; }; done; tail -1 /tmp/sg.out; $P -qc "drop database $D"
