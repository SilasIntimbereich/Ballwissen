-- Purge squads, scheduled challenges and results outside the supported tournament set.
delete from public.daily_attempts a
where exists (
  select 1
  from public.daily_attempt_teams at
  join public.arcade_teams t on t.id=at.team_id
  where at.attempt_id=a.id
    and t.tournament_year not in (2010,2014,2018,2022,2026)
);

delete from public.daily_challenges d
where exists (
  select 1 from public.arcade_teams t
  where t.id=d.team_id
    and t.tournament_year not in (2010,2014,2018,2022,2026)
);

delete from public.normal_game_sessions s
where exists (
  select 1 from public.arcade_teams t
  where t.id=s.team_id
    and t.tournament_year not in (2010,2014,2018,2022,2026)
);

delete from public.normal_game_results r
where exists (
  select 1 from public.arcade_teams t
  where t.id=r.team_id
    and t.tournament_year not in (2010,2014,2018,2022,2026)
);

delete from public.daily_excluded_teams
where tournament_year not in (2010,2014,2018,2022,2026);

delete from public.daily_excluded_squads
where tournament_year not in (2010,2014,2018,2022,2026);

do $
begin
  if to_regclass('public.game_results') is not null then
    delete from public.game_results
    where tournament_year not in (2010,2014,2018,2022,2026);
  end if;
end;
$;

delete from public.arcade_teams
where tournament_year not in (2010,2014,2018,2022,2026);
