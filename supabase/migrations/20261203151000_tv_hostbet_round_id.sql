-- «Ставка ведущего»: id раунда в каждой ставке — по нему телевизор открывает повтор «как на сайте».
do $$
declare f regprocedure; d text;
begin
  foreach f in array array['private.tv_hostbet_frame(timestamptz)'::regprocedure, 'private.tv_hostbet_special(timestamptz)'::regprocedure] loop
    d := pg_get_functiondef(f);
    if position('''replay'', private.tv_show_replay(r)' in d) = 0 then raise exception '% : fragment not found', f; end if;
    execute replace(d, '''replay'', private.tv_show_replay(r)', '''round_id'', r.id, ''replay'', private.tv_show_replay(r)');
  end loop;
end $$;
