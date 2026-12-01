-- Pausa do chamado (01/12/2026): o mesario pausa a ordem por um motivo (curto circuito, aguardando cliente...) e o
-- relogio de prazo da fila para. paused_at = inicio da pausa atual (nulo = nao pausado); paused_minutes = total das
-- pausas ja encerradas. Vale so na fila e nos avisos de prazo; relatorios, TME e IGP continuam com o tempo cheio.
ALTER TABLE public.calls
  ADD COLUMN IF NOT EXISTS paused_at timestamptz,
  ADD COLUMN IF NOT EXISTS pause_reason text,
  ADD COLUMN IF NOT EXISTS paused_minutes integer NOT NULL DEFAULT 0;
