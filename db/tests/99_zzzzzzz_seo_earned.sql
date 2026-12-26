-- Pages people found stay in search (almash REQ-112): the daily read keeps them for good, a weak page never comes in.
select test.suite('99 seo earned');
insert into app.gsc_page_totals (path, clicks, impressions, position, window_start, window_end) values
  ('/brands/found/dtf', 1, 2, 60, current_date - 28, current_date), ('/brands/seen/dtf', 0, 5, 20, current_date - 28, current_date),
  ('/brands/far/dtf', 0, 900, 21, current_date - 28, current_date), ('/catalog?page=2', 9, 90, 3, current_date - 28, current_date);
select test.ok('a click or five showings near the top', app.seo_earned_paths() @> array['/brands/found/dtf', '/brands/seen/dtf']);
select test.ok('not a page far down, and no filter address', not app.seo_earned_paths() && array['/brands/far/dtf', '/catalog?page=2']);
delete from app.gsc_page_totals where path like '/brands/%';
select test.ok('it stays when the next read has it no more', app.seo_earned_paths() @> array['/brands/found/dtf']);
select test.eq('no browser role may read the list', (select count(*) from unnest(array['anon', 'authenticated']) r where has_function_privilege(r, 'app.seo_earned_paths()', 'execute')), 0::bigint);
