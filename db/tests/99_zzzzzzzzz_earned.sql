-- 0156: pages people found in search stay in search (almash REQ-112)
select test.suite('pages people found');
delete from app.gsc_page_totals where true; delete from app.seo_earned where true;
insert into app.gsc_page_totals (path, clicks, impressions, ctr, position, window_start, window_end) values
  ('/brands/gildan/hoodies/in/barrie-on-ca', 1, 3, 0.3, 60, '2026-11-01', '2026-11-28'), ('/brands/gildan/hoodies', 0, 5, 0, 20, '2026-11-01', '2026-11-28'),
  ('/brands/a4/hoodies', 0, 4, 0, 2, '2026-11-01', '2026-11-28'), ('/brands/a4', 0, 900, 0, 41, '2026-11-01', '2026-11-28'), ('/catalog?type=hoodie', 7, 9, 0.7, 2, '2026-11-01', '2026-11-28');
select test.eq('a click, or 5 showings at place 20 or better; no filter address', app.seo_earned_paths(), array['/brands/gildan/hoodies/in/barrie-on-ca', '/brands/gildan/hoodies']);
delete from app.gsc_page_totals where true;
select test.eq('they stay when search shows them no more', cardinality(app.seo_earned_paths()), 2);
select test.ok('a browser cannot read them', not has_function_privilege('anon', 'app.seo_earned_paths()', 'execute') and not has_table_privilege('authenticated', 'app.seo_earned', 'select'));
