-- ============================================================
-- BROUILLON — NON APPLIQUÉ. À valider par Joffrey avant tout `apply_migration`.
-- Finances › Vacances : séjours, catégories (propres à un séjour), dépenses, avec partage Joffrey / Honorine.
-- Même principe que les listes partagées : un séjour appartient à son créateur (user_id) ; il est lisible ET
-- modifiable par l'autre compte du foyer quand un partage actif ouvre l'onglet « finances » (table `partages`,
-- dans les DEUX sens). Aucune table existante n'est modifiée.
-- ============================================================

-- 1) Aide : l'autre compte est-il mon partenaire de foyer pour Finances ?
create or replace function public.partenaire_finances(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.partages p
     where p.actif and 'finances' = any (p.onglets)
       and ((p.owner_id = p_user and p.member_id = (select auth.uid()))
         or (p.member_id = p_user and p.owner_id = (select auth.uid())))
  );
$$;
revoke all on function public.partenaire_finances(uuid) from public;
grant execute on function public.partenaire_finances(uuid) to authenticated;

-- 2) Tables --------------------------------------------------
create table if not exists public.vac_sejours (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,   -- créateur
  nom         text not null check (length(btrim(nom)) > 0),                 -- le lieu : « Crète »
  debut       date not null,
  fin         date not null check (fin >= debut),
  budget      numeric(14,2) check (budget is null or budget >= 0),          -- € ; null = pas de budget
  icone       text,                                                          -- clé d'icône (plage, montagne, …)
  image_path  text,                                                          -- objet du bucket « vacances » ; prioritaire sur l'icône
  created_at  timestamptz not null default now()
);

create table if not exists public.vac_categories (
  id          uuid primary key default gen_random_uuid(),
  sejour_id   uuid not null references public.vac_sejours(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  nom         text not null check (length(btrim(nom)) > 0),
  budget      numeric(14,2) check (budget is null or budget >= 0),
  ordre       int not null default 0,
  unique (sejour_id, nom)
);

create table if not exists public.vac_depenses (
  id               uuid primary key default gen_random_uuid(),
  sejour_id        uuid not null references public.vac_sejours(id) on delete cascade,
  categorie_id     uuid not null references public.vac_categories(id) on delete cascade,
  user_id          uuid not null references auth.users(id) on delete cascade,   -- qui l'a saisie (ne change jamais)
  libelle          text not null check (length(btrim(libelle)) > 0),            -- obligatoire ; libre, distinct de l'opération bancaire
  montant          numeric(14,2) not null check (montant > 0),                  -- toujours en € (= montant_origine × taux)
  date             date not null,
  pour             text not null check (pour in ('couple', 'honorine', 'joffrey')),
  paye_par         text not null check (paye_par in ('joffrey', 'honorine')),
  devise           text not null default 'EUR',
  montant_origine  numeric(14,2) not null check (montant_origine > 0),          -- = montant si EUR
  taux             numeric(14,6) not null default 1 check (taux > 0),           -- 1 unité de devise = taux €
  operation_id     uuid references public.fin_transactions(id) on delete set null,  -- opération bancaire d'origine (jamais modifiée)
  ordre            int not null default 0,
  created_at       timestamptz not null default now()
);
-- Un import découpé = plusieurs dépenses avec le même operation_id ; la somme = l'opération est vérifiée par l'app
-- (pas de contrainte SQL : la somme se contrôle sur plusieurs lignes à la fois).
create index if not exists vac_sejours_user_idx     on public.vac_sejours(user_id, debut desc);
create index if not exists vac_categories_sejour_idx on public.vac_categories(sejour_id);
create index if not exists vac_depenses_sejour_idx  on public.vac_depenses(sejour_id);
create index if not exists vac_depenses_cat_idx     on public.vac_depenses(categorie_id);
create index if not exists vac_depenses_op_idx      on public.vac_depenses(operation_id) where operation_id is not null;

-- 3) Accès : un séjour est-il à moi, ou partagé avec moi ? (security definer : évite la récursion de policies)
create or replace function public.sejour_accessible(p_sejour uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.vac_sejours s
     where s.id = p_sejour
       and (s.user_id = (select auth.uid()) or public.partenaire_finances(s.user_id))
  );
$$;
revoke all on function public.sejour_accessible(uuid) from public;
grant execute on function public.sejour_accessible(uuid) to authenticated;

-- 4) RLS -----------------------------------------------------
alter table public.vac_sejours    enable row level security;
alter table public.vac_categories enable row level security;
alter table public.vac_depenses   enable row level security;

-- Séjours : les deux comptes lisent et modifient ; la création est à son nom ; la suppression revient au créateur.
create policy "sejour select" on public.vac_sejours for select to authenticated
  using (user_id = (select auth.uid()) or public.partenaire_finances(user_id));
create policy "sejour insert" on public.vac_sejours for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "sejour update" on public.vac_sejours for update to authenticated
  using (user_id = (select auth.uid()) or public.partenaire_finances(user_id))
  with check (user_id = (select auth.uid()) or public.partenaire_finances(user_id));
create policy "sejour delete" on public.vac_sejours for delete to authenticated
  using (user_id = (select auth.uid()));

-- Catégories et dépenses : tout ce qui touche un séjour accessible, par les deux comptes.
create policy "categories select" on public.vac_categories for select to authenticated using (public.sejour_accessible(sejour_id));
create policy "categories insert" on public.vac_categories for insert to authenticated
  with check (user_id = (select auth.uid()) and public.sejour_accessible(sejour_id));
create policy "categories update" on public.vac_categories for update to authenticated
  using (public.sejour_accessible(sejour_id)) with check (public.sejour_accessible(sejour_id));
create policy "categories delete" on public.vac_categories for delete to authenticated using (public.sejour_accessible(sejour_id));

create policy "depenses select" on public.vac_depenses for select to authenticated using (public.sejour_accessible(sejour_id));
create policy "depenses insert" on public.vac_depenses for insert to authenticated
  with check (user_id = (select auth.uid()) and public.sejour_accessible(sejour_id));
create policy "depenses update" on public.vac_depenses for update to authenticated
  using (public.sejour_accessible(sejour_id)) with check (public.sejour_accessible(sejour_id));
create policy "depenses delete" on public.vac_depenses for delete to authenticated using (public.sejour_accessible(sejour_id));

-- Garde-fous : le créateur d'une ligne ne change jamais ; une catégorie et une dépense restent dans leur séjour ;
-- une dépense ne peut viser qu'une catégorie du MÊME séjour ; une opération bancaire ne peut être liée que par son titulaire
-- ou son partenaire (pas d'opération d'un tiers).
create or replace function public.vac_garde()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if new.user_id is distinct from old.user_id or new.sejour_id is distinct from old.sejour_id then
      raise exception 'Le propriétaire et le séjour d''une ligne ne peuvent pas changer';
    end if;
  end if;
  if tg_table_name = 'vac_depenses' then
    if not exists (select 1 from public.vac_categories c where c.id = new.categorie_id and c.sejour_id = new.sejour_id) then
      raise exception 'La catégorie n''appartient pas à ce séjour';
    end if;
    if new.operation_id is not null and not exists (
      select 1 from public.fin_transactions t
       where t.id = new.operation_id
         and (t.user_id = (select auth.uid()) or public.partenaire_finances(t.user_id))
    ) then
      raise exception 'Opération bancaire inaccessible';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists vac_categories_garde on public.vac_categories;
create trigger vac_categories_garde before insert or update on public.vac_categories for each row execute function public.vac_garde();
drop trigger if exists vac_depenses_garde on public.vac_depenses;
create trigger vac_depenses_garde before insert or update on public.vac_depenses for each row execute function public.vac_garde();

-- 5) Images de séjour : Supabase Storage ---------------------
-- Choix proposé : les icônes sont une simple clé texte (aucun stockage) ; une image personnelle est un objet d'un bucket PRIVÉ
-- « vacances », rangé sous « <sejour_id>/<nom>.jpg » (l'app la réduit à ~320 px avant l'envoi), lu par URL signée.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('vacances', 'vacances', false, 1048576, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "vacances images select" on storage.objects for select to authenticated
  using (bucket_id = 'vacances' and public.sejour_accessible(((storage.foldername(name))[1])::uuid));
create policy "vacances images insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'vacances' and public.sejour_accessible(((storage.foldername(name))[1])::uuid));
create policy "vacances images update" on storage.objects for update to authenticated
  using (bucket_id = 'vacances' and public.sejour_accessible(((storage.foldername(name))[1])::uuid));
create policy "vacances images delete" on storage.objects for delete to authenticated
  using (bucket_id = 'vacances' and public.sejour_accessible(((storage.foldername(name))[1])::uuid));

-- ------------------------------------------------------------
-- RISQUES / POINTS À VÉRIFIER
--  1. Un bug de sejour_accessible / partenaire_finances = fuite entre comptes : tester avec 2 sessions réelles + un 3e compte sans partage.
--  2. `partages` est à sens unique aujourd'hui (Joffrey → Honorine) ; ces fonctions lisent les deux sens, comme partenaire_listes.
--     Si le partage est désactivé (actif = false), Honorine ne voit plus les séjours de Joffrey ET inversement.
--  3. Lier une opération : le trigger vérifie qu'elle appartient à moi ou à mon partenaire ; elle n'est jamais modifiée.
--     Supprimer l'opération bancaire met operation_id à null (la dépense reste).
--  4. Front : le store force user_id = owner_id pour tout membre en vue partagée et bloque ses écritures hors Finances ;
--     Honorine doit écrire ces tables avec SON user_id (même exception que pour shopping_*).
--  5. Découpage d'une opération : somme des sous-lignes = opération, contrôlée par l'app seulement.
--  6. Dépense multi-devises : montant (€) = montant_origine × taux, figé à la saisie ; un taux ultérieur ne réécrit pas l'historique.
--  7. Supprimer un séjour supprime ses catégories, dépenses ; les images du bucket sont à nettoyer côté app (pas de cascade Storage).
