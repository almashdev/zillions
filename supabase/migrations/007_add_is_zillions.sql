-- Add is_zillions column to tenants table
-- This was added to the TypeScript types but never to the actual schema.
-- This is what was causing all new tenant inserts (decorator signup) to fail
-- with "column is_zillions does not exist".

alter table tenants
  add column if not exists is_zillions boolean not null default false;

-- Mark the root Zillions tenant
update tenants set is_zillions = true where slug = 'zillions';
