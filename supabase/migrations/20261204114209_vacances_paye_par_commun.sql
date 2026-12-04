-- Vacances : « Payé par » accepte aussi Commun (compte joint).
-- Aucune donnée existante n'est modifiée : on élargit seulement le CHECK.
alter table public.vac_depenses drop constraint if exists vac_depenses_paye_par_check;
alter table public.vac_depenses add constraint vac_depenses_paye_par_check
  check (paye_par in ('joffrey', 'honorine', 'commun'));
