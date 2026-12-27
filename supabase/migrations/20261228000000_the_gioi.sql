-- Loa Thành: the worlds players have made, kept where every machine of theirs finds them.
--
-- Everything lies in the schema `loa`, which the Data API does not serve. The page reaches it only through the functions of
-- `public` at the end, thin and `security invoker`; those of `loa` they call run with the rights of their owner, and each asks
-- first who is there. A guest without a name (anonymous sign-in) has the role `authenticated` like anybody else, so being signed
-- in opens nothing: what counts is being a member of the world.
--
-- Errors carry a word for the page as their message and the HTTP status in the code (PTxyz, see PostgREST):
--   PT401 chua-vao       nobody is signed in
--   PT404 khong-co       no such world, or none of yours (the two are not told apart)
--   PT409 khong-giu      somebody else plays it now, this machine no longer may write
--   PT409 lech           what is sent does not follow from what lies here
--   PT422 day | to | sai too many worlds, too large, or nonsense

create schema if not exists loa;
revoke all on schema loa from public;

-- ---------------------------------------------------------------- tables

create table loa.worlds (
  id uuid primary key,
  name text not null check (char_length(name) between 1 and 24),
  preset text not null check (preset in ('lapQuoc', 'thaiBinh', 'bienAi')),
  -- whoever knows it may come in and stay; 50 bits, so it cannot be guessed
  code text not null unique check (code ~ '^[2-9a-hj-km-np-z]{10}$'),
  -- number of the newest save, 0 before the first
  head bigint not null default 0,
  -- how it stood then: level of the fire, day, hours lived in it
  fire smallint not null default 0,
  day integer not null default 1,
  hours real not null default 0,
  created_at timestamptz not null default now(),
  played_at timestamptz not null default now()
);

create table loa.members (
  world_id uuid not null references loa.worlds (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  -- 'chu' made it and may take it away, 'ban' builds along
  role text not null check (role in ('chu', 'ban')),
  joined_at timestamptz not null default now(),
  primary key (world_id, user_id)
);
create index members_user_id_idx on loa.members (user_id);

create table loa.snapshots (
  world_id uuid not null references loa.worlds (id) on delete cascade,
  seq bigint not null,
  -- the text of the game, gzip; a citadel of ten days takes 32 KB
  body bytea not null check (octet_length(body) between 1 and 300000),
  saved_at timestamptz not null default now(),
  -- since when this one has been written over: a new one is begun every ten minutes
  begun_at timestamptz not null default now(),
  primary key (world_id, seq)
);
-- packed already
alter table loa.snapshots alter column body set storage external;

-- Who plays a world now. Only one machine at a time writes, or two would undo each other's work.
create table loa.leases (
  world_id uuid primary key references loa.worlds (id) on delete cascade,
  -- one window of one browser
  session uuid not null,
  -- goes up by one whenever it changes hands: whoever still writes under an old number is turned away
  term bigint not null default 1,
  until timestamptz not null
);

-- Where each turn at the seat began. A machine whose last answer was lost finds out by it whether its save had arrived.
create table loa.turns (
  world_id uuid not null references loa.worlds (id) on delete cascade,
  term bigint not null,
  head bigint not null,
  primary key (world_id, term)
);

-- No policies and no grants: nobody gets at the tables themselves, not even if the schema were served by mistake.
alter table loa.worlds enable row level security;
alter table loa.members enable row level security;
alter table loa.snapshots enable row level security;
alter table loa.leases enable row level security;
alter table loa.turns enable row level security;
revoke all on all tables in schema loa from public, anon, authenticated;

-- ---------------------------------------------------------------- what is asked again and again

/** who is there; nobody is an error */
create function loa.me() returns uuid language plpgsql stable set search_path = '' as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'chua-vao' using errcode = 'PT401'; end if;
  return u;
end $$;

/** the role of whoever is there in this world; no member is an error, and the same one as for no world */
create function loa.role_in(p_world uuid) returns text language plpgsql stable security definer set search_path = '' as $$
declare r text;
begin
  select m.role into r from loa.members m where m.world_id = p_world and m.user_id = loa.me();
  if r is null then raise exception 'khong-co' using errcode = 'PT404'; end if;
  return r;
end $$;

create function loa.new_code() returns text language sql volatile set search_path = '' as $$
  -- 32 signs without 0 1 i l o; the first bytes of a random uuid carry fixed bits only in the 7th and 9th
  select string_agg(substr('23456789abcdefghjkmnpqrstuvwxyz2', (get_byte(b.v, i) & 31) + 1, 1), '')
  from (select uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid()) as v) b, unnest(array[0, 1, 2, 3, 4, 5, 16, 17, 18, 19]) i
$$;

-- ---------------------------------------------------------------- what can be done with a world

/** Makes one, or finds it made already: the page may ask twice if no answer came. Gives its code. */
create function loa.make(p_id uuid, p_name text, p_preset text) returns text language plpgsql security definer set search_path = '' as $$
declare u uuid := loa.me(); c text;
begin
  select w.code into c from loa.worlds w join loa.members m on m.world_id = w.id where w.id = p_id and m.user_id = u;
  if c is not null then return c; end if;
  -- one after the other for each player, or many asked for at once would all be counted as the last one allowed
  perform pg_advisory_xact_lock(hashtextextended(u::text, 0));
  if (select count(*) from loa.members m where m.user_id = u and m.role = 'chu') >= 12 then raise exception 'day' using errcode = 'PT422'; end if;
  begin
    insert into loa.worlds (id, name, preset, code) values (p_id, btrim(p_name), p_preset, loa.new_code()) returning code into c;
  exception
    when unique_violation then raise exception 'khong-co' using errcode = 'PT404';
    when check_violation or not_null_violation then raise exception 'sai' using errcode = 'PT422';
  end;
  insert into loa.members (world_id, user_id, role) values (p_id, u, 'chu');
  return c;
end $$;

/** In by the code, and it stays in one's list. */
create function loa.enter(p_code text) returns uuid language plpgsql security definer set search_path = '' as $$
declare u uuid := loa.me(); w uuid;
begin
  select id into w from loa.worlds where code = lower(regexp_replace(coalesce(p_code, ''), '[^0-9A-Za-z]', '', 'g')) for update;
  if w is null then raise exception 'khong-co' using errcode = 'PT404'; end if;
  if exists (select 1 from loa.members m where m.world_id = w and m.user_id = u) then return w; end if;
  if (select count(*) from loa.members m where m.world_id = w) >= 16 or (select count(*) from loa.members m where m.user_id = u) >= 40 then
    raise exception 'day' using errcode = 'PT422';
  end if;
  insert into loa.members (world_id, user_id, role) values (w, u, 'ban') on conflict do nothing;
  return w;
end $$;

/** All of mine, the last played first. `p_session`: this window, which does not count as somebody else. */
create function loa.mine(p_session uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', w.id, 'name', w.name, 'preset', w.preset, 'code', w.code, 'head', w.head, 'fire', w.fire, 'day', w.day, 'hours', w.hours,
    'at', floor(extract(epoch from w.played_at) * 1000), 'mine', m.role = 'chu', 'men', (select count(*) from loa.members q where q.world_id = w.id),
    'busy', coalesce(l.until > now() and l.session <> p_session, false)) order by w.played_at desc), '[]'::jsonb)
  from loa.members m join loa.worlds w on w.id = m.world_id left join loa.leases l on l.world_id = w.id
  where m.user_id = loa.me()
$$;

/**
 * Asks for the right to play and to write. One statement, so of two that ask at once only one gets it. `term` is null when
 * somebody else has it. Whoever holds it already keeps his number. `then`: the newest save when the turn `p_was` was over, or
 * the newest of all while it still lasts; null if nobody remembers.
 */
create function loa.take(p_world uuid, p_session uuid, p_was bigint) returns jsonb language plpgsql security definer set search_path = '' as $$
declare t bigint; h bigint; n bigint;
begin
  perform loa.role_in(p_world);
  insert into loa.leases as l (world_id, session, until) values (p_world, p_session, now() + interval '45 seconds')
  on conflict (world_id) do update
    set term = l.term + (l.session <> excluded.session)::int, session = excluded.session, until = excluded.until
    where l.session = excluded.session or l.until <= now()
  returning term into t;
  select w.head into h from loa.worlds w where w.id = p_world;
  if t is not null then
    insert into loa.turns (world_id, term, head) values (p_world, t, h) on conflict do nothing;
    delete from loa.turns where world_id = p_world and term < t - 200;
  end if;
  select l.term into n from loa.leases l where l.world_id = p_world;
  return jsonb_build_object('term', t, 'head', h, 'then',
    case when p_was = n then h else (select q.head from loa.turns q where q.world_id = p_world and q.term = p_was + 1) end);
end $$;

/** Still here. False: it has gone to somebody else. */
create function loa.stay(p_world uuid, p_session uuid, p_term bigint) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  perform loa.role_in(p_world);
  update loa.leases set until = now() + interval '45 seconds' where world_id = p_world and session = p_session and term = p_term;
  return found;
end $$;

/** Goes, and whoever waits need not wait any longer. */
create function loa.leave_seat(p_world uuid, p_session uuid, p_term bigint) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform loa.role_in(p_world);
  update loa.leases set until = '-infinity' where world_id = p_world and session = p_session and term = p_term;
end $$;

/** The newest save, base64. */
create function loa.fetch(p_world uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform loa.role_in(p_world);
  return (select jsonb_build_object('seq', s.seq, 'body', translate(encode(s.body, 'base64'), E'\n', ''))
    from loa.worlds w join loa.snapshots s on s.world_id = w.id and s.seq = w.head where w.id = p_world);
end $$;

/**
 * Puts it away. Only for whoever holds the seat under the newest number, and only on top of the save he had before (`p_base`).
 * Gives the number of the new one. The last ten that lie ten minutes or more apart are kept.
 */
create function loa.put(p_world uuid, p_session uuid, p_term bigint, p_base bigint, p_body text, p_name text, p_fire integer, p_day integer, p_hours real)
returns bigint language plpgsql security definer set search_path = '' as $$
declare h bigint; b bytea; since timestamptz;
begin
  perform loa.role_in(p_world);
  -- held until the end: nobody takes the seat between the question and the writing
  perform 1 from loa.leases where world_id = p_world and session = p_session and term = p_term for update;
  if not found then raise exception 'khong-giu' using errcode = 'PT409'; end if;
  select head into h from loa.worlds where id = p_world for update;
  if h <> p_base then raise exception 'lech' using errcode = 'PT409'; end if;
  if length(p_body) > 400000 then raise exception 'to' using errcode = 'PT422'; end if;
  begin
    b := decode(p_body, 'base64');
    -- the save before this one gives way to it, unless it has stood for its ten minutes
    delete from loa.snapshots where world_id = p_world and seq = h and begun_at > now() - interval '10 minutes' returning begun_at into since;
    insert into loa.snapshots (world_id, seq, body, begun_at) values (p_world, h + 1, b, coalesce(since, now()));
    update loa.worlds set head = h + 1, name = btrim(p_name), fire = p_fire, day = p_day, hours = p_hours, played_at = now() where id = p_world;
  exception when check_violation or not_null_violation or invalid_parameter_value or numeric_value_out_of_range then
    raise exception 'sai' using errcode = 'PT422';
  end;
  delete from loa.snapshots where world_id = p_world and seq <= (select seq from loa.snapshots where world_id = p_world order by seq desc offset 10 limit 1);
  -- a page that closes gets up first and sends its last save after: the seat stays free then
  update loa.leases set until = now() + interval '45 seconds' where world_id = p_world and until > '-infinity';
  return h + 1;
end $$;

/** Takes it away for good if one has made it, out of one's own list if not. */
create function loa.drop_it(p_world uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if loa.role_in(p_world) = 'chu' then delete from loa.worlds where id = p_world;
  else delete from loa.members where world_id = p_world and user_id = loa.me(); end if;
end $$;

-- ---------------------------------------------------------------- what the page may call

create function public.tg_make(p_id uuid, p_name text, p_preset text) returns text language sql set search_path = '' as $$ select loa.make(p_id, p_name, p_preset) $$;
create function public.tg_enter(p_code text) returns uuid language sql set search_path = '' as $$ select loa.enter(p_code) $$;
create function public.tg_mine(p_session uuid) returns jsonb language sql set search_path = '' as $$ select loa.mine(p_session) $$;
create function public.tg_take(p_world uuid, p_session uuid, p_was bigint default null) returns jsonb language sql set search_path = '' as $$ select loa.take(p_world, p_session, p_was) $$;
create function public.tg_stay(p_world uuid, p_session uuid, p_term bigint) returns boolean language sql set search_path = '' as $$ select loa.stay(p_world, p_session, p_term) $$;
create function public.tg_leave(p_world uuid, p_session uuid, p_term bigint) returns void language sql set search_path = '' as $$ select loa.leave_seat(p_world, p_session, p_term) $$;
create function public.tg_fetch(p_world uuid) returns jsonb language sql set search_path = '' as $$ select loa.fetch(p_world) $$;
create function public.tg_put(p_world uuid, p_session uuid, p_term bigint, p_base bigint, p_body text, p_name text, p_fire integer, p_day integer, p_hours real)
  returns bigint language sql set search_path = '' as $$ select loa.put(p_world, p_session, p_term, p_base, p_body, p_name, p_fire, p_day, p_hours) $$;
create function public.tg_drop(p_world uuid) returns void language sql set search_path = '' as $$ select loa.drop_it(p_world) $$;

-- Postgres lets everybody run a new function; here only whoever is signed in, and only these.
revoke execute on all functions in schema loa from public, anon, authenticated;
revoke execute on function public.tg_make(uuid, text, text), public.tg_enter(text), public.tg_mine(uuid), public.tg_take(uuid, uuid, bigint), public.tg_stay(uuid, uuid, bigint),
  public.tg_leave(uuid, uuid, bigint), public.tg_fetch(uuid), public.tg_put(uuid, uuid, bigint, bigint, text, text, integer, integer, real), public.tg_drop(uuid) from public, anon;
grant usage on schema loa to authenticated;
grant execute on function loa.make(uuid, text, text), loa.enter(text), loa.mine(uuid), loa.take(uuid, uuid, bigint), loa.stay(uuid, uuid, bigint), loa.leave_seat(uuid, uuid, bigint),
  loa.fetch(uuid), loa.put(uuid, uuid, bigint, bigint, text, text, integer, integer, real), loa.drop_it(uuid) to authenticated;
grant execute on function public.tg_make(uuid, text, text), public.tg_enter(text), public.tg_mine(uuid), public.tg_take(uuid, uuid, bigint), public.tg_stay(uuid, uuid, bigint),
  public.tg_leave(uuid, uuid, bigint), public.tg_fetch(uuid), public.tg_put(uuid, uuid, bigint, bigint, text, text, integer, integer, real), public.tg_drop(uuid) to authenticated;
