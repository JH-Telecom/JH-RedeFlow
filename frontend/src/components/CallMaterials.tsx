import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Boxes } from "lucide-react";
import { api, type Call, type MaterialUsage } from "../api";

// Materiais da baixa no chamado (01/12/2026): o que foi lancado no Consumo de materiais para este BDESK/OS. So para
// chamado encerrado (Finalizado ou Baixar). Sem lancamento: aviso e atalho para lancar.
export function CallMaterials({ call }: { call: Call }) {
  const [rows, setRows] = useState<MaterialUsage[] | null>(null);
  const [error, setError] = useState(false);
  const show = call.status === "Finalizado" || call.status === "Baixar";
  useEffect(() => {
    if (!show) return;
    let active = true;
    api.callMaterials(call.id).then((data) => { if (active) setRows(data.rows); }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [call.id, show]);
  if (!show || error || rows === null) return null;
  const order = call.bdesk || call.orderNumber;
  const launch = `/materiais?ordem=${encodeURIComponent(order)}&lancar=1&tecnico=${encodeURIComponent(call.technicianName || "")}`;
  return (
    <section className={`panel call-materials${rows.length ? " is-ok" : ""}`} aria-label="Materiais da baixa">
      <header>
        <span className="call-materials-icon"><Boxes size={16} aria-hidden="true" /></span>
        <strong>{rows.length ? `Baixa de materiais: ${rows.length} item(ns)` : "Sem baixa de materiais"}</strong>
        <Link to={rows.length ? `/materiais?ordem=${encodeURIComponent(order)}` : launch} className="link-button">{rows.length ? "Ver no Consumo de materiais" : "Lançar materiais"}</Link>
      </header>
      {rows.length > 0 && (
        <ul>
          {rows.map((row) => <li key={row.id}><b>{row.quantity || "–"}</b> {row.material}{row.source === "automatico" ? <small> · automático</small> : null}</li>)}
        </ul>
      )}
    </section>
  );
}
