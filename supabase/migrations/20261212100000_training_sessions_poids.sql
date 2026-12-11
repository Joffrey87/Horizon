-- Poids du corps (kg) pesé le jour de la séance, saisi au bilan (facultatif).
alter table public.training_sessions
  add column if not exists body_weight_kg numeric(5, 1) check (body_weight_kg is null or (body_weight_kg > 20 and body_weight_kg < 400));
