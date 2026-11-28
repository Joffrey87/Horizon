-- ============================================================
-- BROUILLON — NON APPLIQUÉ. À valider par Joffrey avant tout `apply_migration`.
-- Listes partagées entre Joffrey et Honorine + « budget par article » : prix existant
-- (price_min / price_max) + part confort en € (confort_min / confort_max). Le niveau
-- Essentiel / Confort d'une ligne est CALCULÉ par l'app (confort ≤ 50 % du prix → Essentiel),
-- il n'est pas stocké.
--
-- Principe : une liste appartient à son créateur (user_id, inchangé) ; `shared = true`
-- la rend lisible ET modifiable (articles) par l'autre compte du foyer. Le lien entre
-- les deux comptes est la table `partages` existante (actif + onglet 'listes'), dans
-- les DEUX sens : Honorine voit/édite les listes partagées de Joffrey, et inversement.
-- Aucune donnée existante n'est modifiée : tout nouveau champ a une valeur par défaut.
-- ============================================================

-- 1) Colonnes ------------------------------------------------
alter table public.shopping_lists
  add column if not exists shared      boolean not null default false,  -- partagée avec l'autre compte du foyer
  add column if not exists avec_budget boolean not null default false;  -- budget par article : part confort, Essentiel / Confort, totaux

alter table public.shopping_items
  add column if not exists confort_min numeric check (confort_min is null or confort_min >= 0),  -- part « confort » du prix (€), ou bas de la fourchette
  add column if not exists confort_max numeric check (confort_max is null or confort_max >= 0);  -- haut de la fourchette ; null = montant unique

-- 2) Aide : l'autre compte est-il mon partenaire de foyer ? (partage actif avec onglet « listes »)
create or replace function public.partenaire_listes(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.partages p
     where p.actif and 'listes' = any (p.onglets)
       and ((p.owner_id = p_user and p.member_id = (select auth.uid()))
         or (p.member_id = p_user and p.owner_id = (select auth.uid())))
  );
$$;
revoke all on function public.partenaire_listes(uuid) from public;
grant execute on function public.partenaire_listes(uuid) to authenticated;

-- Une liste est-elle à moi, ou partagée avec moi ? (security definer : évite la récursion de policies)
create or replace function public.liste_accessible(p_list uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.shopping_lists l
     where l.id = p_list
       and (l.user_id = (select auth.uid()) or (l.shared and public.partenaire_listes(l.user_id)))
  );
$$;
revoke all on function public.liste_accessible(uuid) from public;
grant execute on function public.liste_accessible(uuid) to authenticated;

-- 3) Policies : listes ---------------------------------------
-- Lecture : les miennes + celles partagées avec moi. Création / modification / suppression : le propriétaire
-- seul (renommer, (dé)partager, supprimer) — cf. QAC 2.
drop policy if exists "own rows select" on public.shopping_lists;
create policy "own or shared select" on public.shopping_lists for select to authenticated
  using (user_id = (select auth.uid()) or (shared and public.partenaire_listes(user_id)));
-- insert / update / delete : policies « own rows » existantes inchangées (user_id = auth.uid()).

-- 4) Policies : articles -------------------------------------
-- Les deux comptes ajoutent, cochent, modifient et retirent les articles d'une liste accessible.
drop policy if exists "own rows select" on public.shopping_items;
drop policy if exists "own rows insert" on public.shopping_items;
drop policy if exists "own rows update" on public.shopping_items;
drop policy if exists "own rows delete" on public.shopping_items;
create policy "liste accessible select" on public.shopping_items for select to authenticated
  using (public.liste_accessible(list_id));
create policy "liste accessible insert" on public.shopping_items for insert to authenticated
  with check (user_id = (select auth.uid()) and public.liste_accessible(list_id));
create policy "liste accessible update" on public.shopping_items for update to authenticated
  using (public.liste_accessible(list_id)) with check (public.liste_accessible(list_id));
create policy "liste accessible delete" on public.shopping_items for delete to authenticated
  using (public.liste_accessible(list_id));

-- Un article ne change jamais d'auteur ; et un partenaire ne le déplace pas hors d'une liste accessible (déjà couvert par WITH CHECK).
create or replace function public.shopping_items_garde()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.user_id is distinct from old.user_id then
    raise exception 'Le propriétaire d''un article ne peut pas changer';
  end if;
  return new;
end $$;
drop trigger if exists shopping_items_garde on public.shopping_items;
create trigger shopping_items_garde before update on public.shopping_items
  for each row execute function public.shopping_items_garde();

-- Un partenaire ne doit pas pouvoir changer la liste elle-même (déjà bloqué : update/delete = propriétaire).
-- Si la liste est départagée (shared = false), les articles ajoutés par l'autre compte restent dans la liste de son propriétaire.

create index if not exists shopping_lists_shared_idx on public.shopping_lists(user_id) where shared;

-- ------------------------------------------------------------
-- 5) DONNÉES — à NE PAS exécuter sans le « oui » explicite de Joffrey (écritures Supabase)
-- ------------------------------------------------------------
-- a) Donner à Honorine l'onglet Listes (lien existant, actif) — équivalent à cocher « Listes » dans Paramètres → Partage :
--    update public.partages set onglets = array_append(onglets, 'listes')
--     where member_name = 'Honorine' and not ('listes' = any (onglets));
--    (le front de la branche feat/listes-partagees traite « listes » à part : elle écrit sous son propre compte.)
-- b) Partager les deux listes existantes de Joffrey :
--    update public.shopping_lists set shared = true
--     where user_id = '68a32837-708e-42f6-a493-5f61f7322120' and lower(name) in ('courses', 'travaux');
-- c) Activer le budget sur Travaux (et Achats si souhaité) :
--    update public.shopping_lists set avec_budget = true
--     where user_id = '68a32837-708e-42f6-a493-5f61f7322120' and lower(name) = 'travaux';
-- d) La liste d'achat d'Honorine : créée par elle dans l'app (user_id = son compte), aucune ligne à insérer ici.

-- ------------------------------------------------------------
-- RISQUES
--  1. Les policies d'articles passent de « user_id = moi » à « liste accessible » : un bug de fonction = fuite entre comptes.
--     À tester avec 2 sessions réelles (Joffrey/Honorine) + un 3e compte sans partage.
--  2. `partages` est aujourd'hui à sens unique (Joffrey → Honorine). `partenaire_listes` lit les deux sens ; si Joffrey
--     désactive le partage (actif = false), les listes partagées disparaissent chez Honorine ET ses listes chez lui.
--  3. Front : le store force user_id = owner_id pour tout membre en vue partagée et bloque ses écritures (hors Finances).
--     Honorine doit pouvoir écrire dans Listes avec SON user_id → exception pour shopping_* à coder + « Voir comme Honorine » à adapter.
--  4. trouverListeCourses() cherche une liste nommée « course » : avec deux utilisateurs, risque de doublon « Courses »
--     (celle d'Honorine vs partagée) → ne prendre que la liste partagée/à soi, sans ambiguïté.
--  5. Suppression de la liste par Joffrey = suppression pour Honorine (cascade) ; suppression du compte du créateur d'un article
--     supprime ses articles (on delete cascade sur user_id).
--  6. File hors ligne (src/lib/horsLigne) : les écritures en attente d'Honorine devront porter son user_id ; à vérifier.
--  7. Pas de colonne `niveau` : il est calculé côté app (milieux des fourchettes). Changer la règle (seuil 50 %) ne demande aucune migration.
--  8. Dépendance de déploiement : la migration doit passer AVANT le front (colonnes lues par select('*') = sans casse ; écritures de
--     shared / avec_budget / confort_* échoueraient sur l'ancienne base).
-- ------------------------------------------------------------
