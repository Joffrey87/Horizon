-- ============================================================
-- Entraînement : séances reprises du carnet papier (type 'carnet').
-- Elles ne sont ni des séances A ni des séances B du programme de l'app :
-- elles alimentent « Progression » mais pas l'Historique ni la séance conseillée.
-- ============================================================
alter table public.training_sessions drop constraint if exists training_sessions_session_type_check;
alter table public.training_sessions
  add constraint training_sessions_session_type_check check (session_type in ('A', 'B', 'carnet'));
