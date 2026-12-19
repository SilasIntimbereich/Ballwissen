-- Purge squads, scheduled challenges and results outside the supported tournament set.
-- Delete complete Daily attempts before deleting their schedules. The second predicate
-- also catches attempts that have not yet written a daily_attempt_teams row.
delete from public.daily_attempts a
where exists (
  select 1
  from public.daily_attempt_teams at
  join public.arcade_teams t on t.id=at.team_id
  where at.attempt_id=a.id
    and t.tournament_year not in (2010,2014,2018,2022,2026)
)
or exists (
  select 1
  from public.daily_challenges d
  join public.arcade_teams t on t.id=d.team_id
  where d.challenge_date=a.challenge_date
    and d.mode=a.mode
    and t.tournament_year not in (2010,2014,2018,2022,2026)
);

-- These child rows normally cascade with their attempt. Keep the cleanup explicit
-- for installations where the historical FK definition differs.
delete from public.daily_attempt_teams at
where exists (
  select 1
  from public.arcade_teams t
  where t.id=at.team_id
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

-- arcade_team_answers is removed by its ON DELETE CASCADE FK.
delete from public.arcade_teams
where tournament_year not in (2010,2014,2018,2022,2026);
