-- Allow manually created orders without a product catalogue reference.
-- product_id becomes nullable so decorators/admin can record offline orders
-- with free-text product descriptions.
alter table order_items alter column product_id drop not null;

-- Also allow shipping_address to be an empty object for manual orders.
-- (No change needed; jsonb NOT NULL already allows '{}')

-- Lower the default platform_fee_pct to 7% to match the website.
alter table tenants alter column platform_fee_pct set default 7.00;
