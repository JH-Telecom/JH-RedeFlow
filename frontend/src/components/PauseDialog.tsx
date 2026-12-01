import { useState, type FormEvent } from "react";
import { api, type Call } from "../api";
import { PAUSE_REASONS } from "../lib/sla";
import { AdminModal } from "./ui";

// Pausar o chamado (01/12/2026): o mesario escolhe o motivo e o relogio de prazo da fila para ate retomar.
// Vale so na fila e nos avisos de prazo; relatorios, TME e IGP continuam com o tempo cheio.
export function PauseDialog({ call, onClose, onSaved }: { call: Call; onClose: () => void; onSaved: (call: Call) => void }) {
  const [reason, setReason] = useState<string>("");
  const [detail, setDetail] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const needsDetail = reason === "Outro";
  async function save(event: FormEvent) {
    event.preventDefault();
    if (!reason) { setError("Escolha o motivo da pausa."); return; }
    if (needsDetail && !detail.trim()) { setError("Escreva o motivo da pausa."); return; }
    setSaving(true);
    setError("");
    try { onSaved((await api.pauseCall(call.id, reason, detail.trim() || undefined)).call); }
    catch (err) { setError(err instanceof Error ? err.message : "Não foi possível pausar o chamado."); setSaving(false); }
  }
  return (
    <AdminModal title={`Pausar o chamado ${call.orderNumber}`} onClose={() => { if (!saving) onClose(); }}>
      <form className="pause-dialog" onSubmit={(event) => void save(event)}>
        <p className="pause-hint">O tempo na fila para enquanto estiver pausado (não conta para o prazo da fila nem para os avisos). Relatórios, TME e IGP continuam com o tempo cheio.</p>
        <fieldset className="pause-reasons">
          <legend>Motivo</legend>
          {PAUSE_REASONS.map((item) => (
            <label key={item} className={reason === item ? "is-selected" : ""}>
              <input type="radio" name="pause-reason" value={item} checked={reason === item} onChange={() => setReason(item)} />
              {item}
            </label>
          ))}
        </fieldset>
        <label className="pause-detail">
          {needsDetail ? "Qual o motivo?" : "Detalhe (opcional)"}
          <input value={detail} maxLength={200} onChange={(event) => setDetail(event.target.value)} placeholder={needsDetail ? "Escreva o motivo" : "Ex.: cliente volta às 14h"} autoFocus={needsDetail} />
        </label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="pause-actions">
          <button type="button" className="secondary-button compact" onClick={onClose} disabled={saving}>Cancelar</button>
          <button type="submit" className="primary-button compact" disabled={saving || !reason}>{saving ? "Pausando..." : "Pausar"}</button>
        </div>
      </form>
    </AdminModal>
  );
}
