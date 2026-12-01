-- Note libre et lien (http/https) d'un article de liste.
alter table public.shopping_items add column if not exists note text, add column if not exists link text;
