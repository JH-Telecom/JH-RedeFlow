import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, ClipboardCopy, FlaskConical, RefreshCw, Trash2, XCircle } from "lucide-react";
import { api, type MaterialTestEvent, type MaterialTestOrder, type MaterialUsage } from "../api";

// Materiais - automacao (TESTE), 01/12/2026: o card de baixa mandado no GRUPO DE TESTE do WhatsApp e lido (IA, ou
// regras sem IA), o BDESK acha o chamado de teste e os materiais entram sozinhos. Nada aqui mistura com os
// lancamentos reais nem com os indicadores. Atualiza a cada 15 s enquanto a tela esta aberta.

const SAMPLES: Record<string, string> = {
  "900101": `*BDESK:*
900101

✅ *TÉCNICO:*  Wesley Ferreira

✅*AUXILIAR:*

✅ *CAUSA:*  carga alta

✅ *TRATATIVA :*
Foi lançado 100 mts de cabo d 12 e feito 3 fusão em casa cto
✅ *LOCALIZACAO  :*
Rua macabu 404

✅ *MATERIAIS UTILIZADOS:*
100 metros de cb d 12 e feito
 3 fusão em casa cto ✅ *CABO MANUSEADO:* 12

✅ *QUANTIDADE DE FUSÃO:*

6
✅ *OBS:* teste da automação`,
  "900102": `*BDESK:* 900102

✅ *TÉCNICO:* Juversino Santos Martins
✅ *AUXILIAR:* Cícero

✅ *CAUSA:* atenuação na caixa de emenda

✅ *TRATATIVA :*
Substituída a caixa de emenda e refeitas as fusões

✅ *LOCALIZACAO :*
Rua Paulista, 776

✅ *MATERIAIS UTILIZADOS:*
150 metros de cabo 36, 2 caixas de emenda LR, 4 alças, 8 abraçadeiras e álcool
✅ *CABO MANUSEADO:* 36

✅ *QUANTIDADE DE FUSÃO:* 72
✅ *OBS:* teste da automação`,
  "900103": `*BDESK:*
900103

✅ *TÉCNICO:* Maicon Torres dos Santos

✅ *CAUSA:* CTO sem sinal

✅ *TRATATIVA :*
Troca do splitter da CTO e lançamento de cabo

✅ *LOCALIZACAO :*
Rua Antonio Teles, 61

✅ *MATERIAIS UTILIZADOS:*
1 splitter 1x8, 60m de cabo 12, 2 fechos e 1 caixa de emenda mini

✅ *CABO MANUSEADO:* 12

✅ *QUANTIDADE DE FUSÃO:* 4
✅ *OBS:* teste da automação`,
};
const time = (iso: string) => new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

export function MaterialsTestPage() {
  const [data, setData] = useState<{ orders: MaterialTestOrder[]; usage: MaterialUsage[]; events: MaterialTestEvent[]; testChat: string } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [card, setCard] = useState("");
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [copied, setCopied] = useState("");
  const [openEvent, setOpenEvent] = useState<string | null>(null);

  const load = useCallback(async () => {
    try { setData(await api.materialsTest()); setError(""); }
    catch (err) { setError(err instanceof Error ? err.message : "Não foi possível carregar o teste."); }
  }, []);
  useEffect(() => { void load(); const timer = window.setInterval(() => { if (document.visibilityState === "visible") void load(); }, 15_000); return () => window.clearInterval(timer); }, [load]);

  async function run(task: () => Promise<unknown>) {
    setBusy(true);
    try { await task(); await load(); }
    catch (err) { setError(err instanceof Error ? err.message : "Não foi possível concluir."); }
    finally { setBusy(false); }
  }
  async function copy(order: string) {
    try { await navigator.clipboard.writeText(SAMPLES[order]); setCopied(order); window.setTimeout(() => setCopied(""), 2000); }
    catch { setCard(SAMPLES[order]); }
  }

  const usageOf = (order: string) => (data?.usage ?? []).filter((row) => row.orderRef === order);
  return (
    <div className="dv-dashboard mt-page">
      <div className="page-heading dv-heading">
        <div>
          <span className="section-kicker">ADMINISTRAÇÃO · TESTE</span>
          <h1>Materiais: automação (teste)</h1>
          <p>Mande um card de baixa no grupo de teste do WhatsApp: o sistema lê o BDESK e os materiais e lança sozinho no chamado de teste.</p>
        </div>
        <div className="cq-heading-actions">
          <button type="button" className="secondary-button compact" onClick={() => void load()}><RefreshCw size={15} aria-hidden="true" /> Atualizar</button>
          <button type="button" className="secondary-button compact" onClick={() => { if (window.confirm("Apagar os chamados de teste e tudo o que a automação lançou neles?")) void run(() => api.clearMaterialTests()); }} disabled={busy}><Trash2 size={15} aria-hidden="true" /> Limpar teste</button>
          <button type="button" className="primary-button compact" onClick={() => void run(() => api.createMaterialTestOrders())} disabled={busy}><FlaskConical size={15} aria-hidden="true" /> Criar chamados de teste</button>
        </div>
      </div>
      <div className="mt-test-banner" role="note"><b>TESTE</b> Só lê o grupo de teste{data ? ` (${data.testChat})` : ""}, só cards de baixa, e só de chamados do nosso sistema (BDESK de chamado nosso ou dos chamados de teste abaixo); baixa de outra equipe, como a de MOP da Giga, é ignorada. Os lançamentos daqui ficam marcados como teste: não entram no Consumo de materiais real nem nos indicadores.</div>
      {error && <div className="form-error" role="alert">{error}</div>}

      {!data ? <div className="dv-empty">Carregando...</div> : !data.orders.length ? (
        <div className="panel dv-empty">Nenhum chamado de teste ainda. Clique em <b>Criar chamados de teste</b> (cria os BDESK 900101, 900102 e 900103, finalizados e sem materiais).</div>
      ) : (
        <div className="mt-test-orders">
          {data.orders.map((order) => {
            const rows = usageOf(order.orderRef);
            return (
              <article key={order.id} className={`panel mt-test-order${rows.length ? " is-filled" : ""}`}>
                <header>
                  <div><span className="mt-test-bdesk">BDESK {order.orderRef}</span><strong>{order.technician}</strong><small>{order.description} · finalizado {time(order.finishedAt)}</small></div>
                  <span className={`mt-test-status${rows.length ? " is-ok" : ""}`}>{rows.length ? <><CheckCircle2 size={14} aria-hidden="true" /> {rows.length} material(is)</> : "Aguardando card"}</span>
                </header>
                {rows.length ? (
                  <table className="mt-table"><thead><tr><th scope="col">Material</th><th scope="col">Quantidade</th><th scope="col">Como</th></tr></thead>
                    <tbody>{rows.map((row) => <tr key={row.id}><td>{row.material}</td><td>{row.quantity}</td><td>{row.note || row.source}</td></tr>)}</tbody></table>
                ) : <p className="mt-muted">Ainda sem materiais.</p>}
                {SAMPLES[order.orderRef] && <button type="button" className="secondary-button compact" onClick={() => void copy(order.orderRef)}><ClipboardCopy size={14} aria-hidden="true" /> {copied === order.orderRef ? "Card copiado" : "Copiar card de exemplo"}</button>}
              </article>
            );
          })}
        </div>
      )}

      <section className="panel mt-test-simulate">
        <h2>Testar sem o WhatsApp</h2>
        <p className="mt-muted">Cole um card de baixa e clique em Ler card: faz exatamente o que o grupo de teste faria.</p>
        <textarea value={card} onChange={(event) => setCard(event.target.value)} rows={8} placeholder="Cole aqui o card de baixa (BDESK, TÉCNICO, MATERIAIS UTILIZADOS...)" aria-label="Card de baixa" />
        <div className="mt-form-actions">
          {result && <span className={result.ok ? "mt-result is-ok" : "mt-result"}>{result.message}</span>}
          <span />
          <button type="button" className="primary-button compact" disabled={busy || card.trim().length < 10} onClick={() => void run(async () => { setResult(await api.simulateMaterialCard(card)); })}>Ler card</button>
        </div>
      </section>

      <section className="panel mt-test-log">
        <h2>Cards recebidos (últimos 7 dias)</h2>
        {!data?.events.length ? <p className="mt-muted">Nenhum card recebido ainda.</p> : (
          <ul>
            {data.events.map((event) => (
              <li key={event.id} className={event.ok ? "is-ok" : "is-fail"}>
                <span className="mt-log-icon">{event.ok ? <CheckCircle2 size={15} aria-label="certo" /> : <XCircle size={15} aria-label="falhou" />}</span>
                <span className="mt-log-text">
                  {event.summary}
                  <button type="button" className="link-button" onClick={() => setOpenEvent(openEvent === event.id ? null : event.id)}>{openEvent === event.id ? "esconder" : "detalhes"}</button>
                  {openEvent === event.id && <span className="mt-log-details">
                    {event.details.items?.length ? <ul>{event.details.items.map((item) => <li key={item.material}>{item.quantity} · {item.material}</li>)}</ul> : null}
                    {event.details.text && <pre>{event.details.text}</pre>}
                  </span>}
                </span>
                <time>{time(event.createdAt)}</time>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
