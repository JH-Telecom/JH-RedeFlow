// Prazo por tipo de chamado (12/11/2026). Regra JH: ate 6h no prazo, acima de 6h fora do prazo, acima de 9h outlier.
// Links (NOC TX) tem outro prazo: 15 dias da abertura (sem faixa de outlier separada: passou de 15 dias, esta fora).
// Por isso NOC TX tambem nao entra no IGP de redes.
export const LINK_SLA_DAYS = 15;
const norm = (value: string | undefined) => String(value ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
export const isLinkCall = (type: string | undefined) => /NOC\s*TX/.test(norm(type));

export type SlaLimits = { onTimeHours: number; outlierHours: number; soonMinutes: number; label: string };
const STANDARD: SlaLimits = { onTimeHours: 6, outlierHours: 9, soonMinutes: 120, label: '6h' };
const LINK: SlaLimits = { onTimeHours: LINK_SLA_DAYS * 24, outlierHours: LINK_SLA_DAYS * 24, soonMinutes: 24 * 60, label: `${LINK_SLA_DAYS} dias` };
export function slaLimits(type?: string): SlaLimits {
  return isLinkCall(type) ? LINK : STANDARD;
}

// Pausa do chamado (01/12/2026): o mesario pausa a ordem e o relogio de prazo da FILA para (anel, "vencendo", aviso de
// prazo no WhatsApp, imagem de atualizacao). Relatorios, TME e IGP continuam com o tempo cheio (abertura ate Data Fim).
export const PAUSE_REASONS = ['Curto circuito', 'Aguardando cliente', 'Aguardando NOC/Giga', 'Falta de material/apoio', 'Condição climática/risco', 'Outro'] as const;
const PAUSABLE = new Set(['Aberto', 'Atribuido', 'Atrelado', 'Deslocamento', 'Em campo']);
type PauseFields = { status: string; openedAt: string; pausedAt?: string | null; pausedMinutes?: number };
export const isCallPaused = (call: PauseFields) => Boolean(call.pausedAt) && PAUSABLE.has(call.status);
export const canPauseStatus = (status: string) => PAUSABLE.has(status);
export function pausedMinutesOf(call: PauseFields, now = Date.now()) {
  const running = isCallPaused(call) ? Math.max(0, (now - Date.parse(call.pausedAt!)) / 60_000) : 0;
  return (call.pausedMinutes || 0) + (Number.isFinite(running) ? running : 0);
}
/** Minutos do prazo da fila: da abertura ate agora, sem o tempo pausado. */
export function slaElapsedMinutes(call: PauseFields, now = Date.now()) {
  return Math.max(0, (now - Date.parse(call.openedAt)) / 60_000 - pausedMinutesOf(call, now));
}
