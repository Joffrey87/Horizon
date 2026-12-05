-- Vacances : case « Aller/Retour » sur une dépense Transport.
-- Valeur par défaut false : aucune ligne existante n'est modifiée.
alter table public.vac_depenses
  add column if not exists aller_retour boolean not null default false;
