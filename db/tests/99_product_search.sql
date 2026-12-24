-- Product search (0102): the words people type find the product, whatever its maker calls it.
select test.suite('product search');
select test.ok(q || ' finds ' || n, app.product_found(n, b, t, q)) from (values
  ('hoodie', 'Core Fleece Pullover Hooded Sweatshirt', 'Port & Company', 'hoodie'), ('Hoodies', 'Core Fleece Pullover Hooded Sweatshirt', 'Port & Company', 'hoodie'),
  ('gildan hoodie', 'Heavy Blend Hooded Sweatshirt', 'Gildan', 'hoodie'), ('t shirt', 'Very Important Tee', 'District', 't-shirt'),
  ('T-Shirts', 'Very Important Tee', 'District', 't-shirt'), ('tshirt', 'Very Important Tee', 'District', 't-shirt'), ('hat', 'Garment Washed Cap', 'Port Authority', 'hat-dad'),
  ('long sleeve', 'Essential Long Sleeve T-Shirt', 'Port & Company', 'long-sleeve'), ('  ', 'Tote Bag', 'Port Authority', 'tote-bag')) x(q, n, b, t);
select test.eq('a mug search finds no hoodie', app.product_found('Heavy Blend Hooded Sweatshirt', 'Gildan', 'hoodie', 'mug'), false);
select test.eq('every word must be there', app.product_found('Heavy Blend Hooded Sweatshirt', 'Gildan', 'hoodie', 'nike hoodie'), false);
select test.eq('a % is no wildcard', app.product_found('Heavy Blend Hooded Sweatshirt', 'Gildan', 'hoodie', 'gil%zz'), false);
select test.eq('the list and its count agree', (select jsonb_array_length(r -> 'rows') from (select app.products_list('{"q":"hoodie","limit":200}') r) x), (select (app.products_list('{"q":"hoodie","limit":200}') ->> 'total')::int));
