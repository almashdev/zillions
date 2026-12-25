-- 0111 A job's words leave out a colour the item does not have (REQ-035): "Tote (), DTF" and "No provider lists Tote in . Add it" were
-- saved for an item made from a quote, which has no colour.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $f$
declare v_def text := pg_get_functiondef(p_sig);
begin
  if position(p_old in v_def) = 0 then raise exception 'patch_fn: text not found in %', p_sig; end if;
  execute replace(v_def, p_old, p_new);
end $f$;

select pg_temp.patch_fn('app.job_item_text(zil.order_items)'::regprocedure, $o$ || ' (' || i.color || '), ' || $o$, $n$ || coalesce(' (' || nullif(btrim(i.color), '') || ')', '') || ', ' || $n$);
select pg_temp.patch_fn('app.job_route(uuid,uuid,text,uuid,uuid)'::regprocedure, $o$ || ' in ' || i.color || ' in stock.'$o$, $n$ || coalesce(' in ' || nullif(btrim(i.color), ''), '') || ' in stock.'$n$);
select pg_temp.patch_fn('app.job_route(uuid,uuid,text,uuid,uuid)'::regprocedure, $o$ || ' in ' || i.color || '. Add it$o$, $n$ || coalesce(' in ' || nullif(btrim(i.color), ''), '') || '. Add it$n$);

-- the ones already saved
update zil.fulfilment_events set note = replace(replace(replace(note, ' (), ', ', '), ' in . Add it', '. Add it'), ' in  in stock.', ' in stock.') where note like '% (), %' or note like '% in . Add it%' or note like '% in  in stock.%';
update zil.fulfilment_jobs set issue_note = replace(replace(issue_note, ' in . Add it', '. Add it'), ' in  in stock.', ' in stock.') where issue_note like '% in . Add it%' or issue_note like '% in  in stock.%';
update app.todo set detail = replace(replace(replace(detail, ' (), ', ', '), ' in . Add it', '. Add it'), ' in  in stock.', ' in stock.') where detail like '% (), %' or detail like '% in . Add it%' or detail like '% in  in stock.%';

update app.schema_marker set version = 111, applied_at = now();
