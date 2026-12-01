import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { Boxes, FileSpreadsheet, Pencil, Plus, RefreshCw, Trash2, Upload, X } from "lucide-react";
import { api, type MaterialFilters, type MaterialLine, type MaterialUsage } from "../api";
import { readSheetMaterials } from "../lib/materials-sheet";

// Consumo de materiais (01/12/2026): a aba CONSUMO REDE EXTERNA da planilha "CONTROLE DE MATERIAIS O&M" no sistema.
// Cada linha = tecnico + data + ordem (BDESK) + material + quantidade. O material vem do catalogo (aba 00. BD), mas
// aceita texto livre. 100 por pagina; Excel com o filtro atual.

const session = () => { try { return JSON.parse(localStorage.getItem("jh-redeflow-session") || "null")?.user?.role?.permissions as string[] | undefined; } catch { return undefined; } };
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
const brDate = (iso: string | null) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "–");
const SOURCE_LABEL = { planilha: "Planilha", manual: "Lançado aqui", automatico: "Automático" } as const;
type DraftLine = { material: string; quantity: string };

function LaunchForm({ technicians, initial, onClose, onSaved }: { technicians: string[]; initial?: { orderRef?: string; technician?: string }; onClose: () => void; onSaved: (count: number) => void }) {
  const [technician, setTechnician] = useState(initial?.technician ?? "");
  const [usedOn, setUsedOn] = useState(today());
  const [orderRef, setOrderRef] = useState(initial?.orderRef ?? "");
  const [lines, setLines] = useState<DraftLine[]>([{ material: "", quantity: "" }]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const setLine = (index: number, patch: Partial<DraftLine>) => setLines((current) => current.map((line, position) => (position === index ? { ...line, ...patch } : line)));
  async function save(event: FormEvent) {
    event.preventDefault();
    const filled = lines.filter((line) => line.material.trim());
    if (!orderRef.trim()) { setError("Informe a ordem (BDESK)."); return; }
    if (!filled.length) { setError("Escolha pelo menos um material."); return; }
    setSaving(true);
    setError("");
    try {
      await api.addMaterials(filled.map((line) => ({ technician, usedOn, orderRef, material: line.material, quantity: line.quantity })));
      onSaved(filled.length);
    } catch (err) { setError(err instanceof Error ? err.message : "Não foi possível salvar."); setSaving(false); }
  }
  return (
    <form className="panel mt-form" onSubmit={(event) => void save(event)} aria-label="Lançar materiais">
      <header className="mt-form-head"><h2>Lançar materiais de uma ordem</h2><button type="button" className="icon-button" onClick={onClose} aria-label="Fechar"><X size={16} /></button></header>
      <div className="mt-form-grid">
        <label>Técnico<input list="mt-technicians" value={technician} onChange={(event) => setTechnician(event.target.value)} placeholder="Nome do técnico" /></label>
        <label>Data<input type="date" value={usedOn} onChange={(event) => setUsedOn(event.target.value)} /></label>
        <label>Ordem (BDESK)<input value={orderRef} onChange={(event) => setOrderRef(event.target.value)} placeholder="Ex.: 692453" inputMode="numeric" autoFocus /></label>
      </div>
      <datalist id="mt-technicians">{technicians.map((name) => <option key={name} value={name} />)}</datalist>
      <div className="mt-lines">
        {lines.map((line, index) => (
          <div className="mt-line" key={index}>
            <label>Material<input list="mt-catalog" value={line.material} onChange={(event) => setLine(index, { material: event.target.value })} placeholder="Comece a digitar (ex.: cabo 12)" /></label>
            <label className="mt-qty">Quantidade<input value={line.quantity} onChange={(event) => setLine(index, { quantity: event.target.value })} placeholder="Ex.: 100" /></label>
            {lines.length > 1 && <button type="button" className="icon-button" onClick={() => setLines((current) => current.filter((_, position) => position !== index))} aria-label="Tirar este material"><X size={15} /></button>}
          </div>
        ))}
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="mt-form-actions">
        <button type="button" className="secondary-button compact" onClick={() => setLines((current) => [...current, { material: "", quantity: "" }])}><Plus size={14} aria-hidden="true" /> Outro material</button>
        <span />
        <button type="button" className="secondary-button compact" onClick={onClose} disabled={saving}>Cancelar</button>
        <button type="submit" className="primary-button compact" disabled={saving}>{saving ? "Salvando..." : "Salvar"}</button>
      </div>
    </form>
  );
}

function EditRow({ row, onDone }: { row: MaterialUsage; onDone: (changed: boolean) => void }) {
  const [draft, setDraft] = useState<MaterialLine>({ technician: row.technician, usedOn: row.usedOn, orderRef: row.orderRef, material: row.material, quantity: row.quantity });
  const [saving, setSaving] = useState(false);
  async function save() {
    setSaving(true);
    try { await api.updateMaterial(row.id, draft); onDone(true); }
    catch (err) { window.alert(err instanceof Error ? err.message : "Não foi possível salvar."); setSaving(false); }
  }
  return (
    <tr className="mt-editing">
      <td><input type="date" value={draft.usedOn ?? ""} onChange={(event) => setDraft({ ...draft, usedOn: event.target.value || null })} aria-label="Data" /></td>
      <td><input list="mt-technicians" value={draft.technician} onChange={(event) => setDraft({ ...draft, technician: event.target.value })} aria-label="Técnico" /></td>
      <td><input value={draft.orderRef} onChange={(event) => setDraft({ ...draft, orderRef: event.target.value })} aria-label="Ordem" /></td>
      <td><input list="mt-catalog" value={draft.material} onChange={(event) => setDraft({ ...draft, material: event.target.value })} aria-label="Material" /></td>
      <td><input value={draft.quantity} onChange={(event) => setDraft({ ...draft, quantity: event.target.value })} aria-label="Quantidade" /></td>
      <td>{SOURCE_LABEL[row.source]}</td>
      <td className="mt-actions"><button type="button" className="primary-button compact" onClick={() => void save()} disabled={saving}>Salvar</button><button type="button" className="secondary-button compact" onClick={() => onDone(false)} disabled={saving}>Cancelar</button></td>
    </tr>
  );
}

export function MaterialsPage() {
  const permissions = session() ?? [];
  const canEdit = permissions.includes("calls.edit");
  const canImport = permissions.includes("settings.manage");
  const [params] = useSearchParams();
  const fromCall = { orderRef: params.get("ordem") || undefined, technician: params.get("tecnico") || undefined };
  const [filters, setFilters] = useState<MaterialFilters>(() => (fromCall.orderRef ? { ordem: fromCall.orderRef } : {}));
  const [applied, setApplied] = useState<MaterialFilters>(() => (fromCall.orderRef ? { ordem: fromCall.orderRef } : {}));
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ rows: MaterialUsage[]; total: number } | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState("");
  const [launching, setLaunching] = useState(() => params.get("lancar") === "1" && canEdit);
  const [editing, setEditing] = useState<string | null>(null);
  const [catalog, setCatalog] = useState<string[]>([]);
  const [technicians, setTechnicians] = useState<string[]>([]);
  const [importing, setImporting] = useState("");
  const fileInput = useRef<HTMLInputElement | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try { setData(await api.materials(applied, page)); setError(""); }
    catch (err) { setError(err instanceof Error ? err.message : "Não foi possível carregar os materiais."); }
    finally { setLoading(false); }
  }, [applied, page]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    api.materialCatalog().then((result) => setCatalog(result.catalog.map((item) => item.description))).catch(() => undefined);
    api.technicians().then((result) => setTechnicians(result.technicians.filter((tech) => tech.employmentStatus !== "Demitido").map((tech) => tech.name).sort((a, b) => a.localeCompare(b, "pt-BR")))).catch(() => undefined);
  }, []);
  const say = (text: string) => { setNotice(text); window.setTimeout(() => setNotice(""), 4000); };
  const apply = (event?: FormEvent) => { event?.preventDefault(); setPage(1); setApplied({ ...filters }); };
  const clear = () => { setFilters({}); setApplied({}); setPage(1); };
  const pages = data ? Math.max(1, Math.ceil(data.total / 100)) : 1;

  async function remove(row: MaterialUsage) {
    if (!window.confirm(`Excluir ${row.quantity || ""} ${row.material} da ordem ${row.orderRef || "sem ordem"}?`)) return;
    try { await api.deleteMaterial(row.id); say("Lançamento excluído."); void load(); }
    catch (err) { setError(err instanceof Error ? err.message : "Não foi possível excluir."); }
  }
  async function exportExcel() {
    try {
      const all: MaterialUsage[] = [];
      for (let current = 1; current <= 20; current += 1) {
        const chunk = await api.materials(applied, current, 1000);
        all.push(...chunk.rows);
        if (all.length >= chunk.total || !chunk.rows.length) break;
      }
      const XLSX = await import("xlsx");
      const sheet = XLSX.utils.json_to_sheet(all.map((row) => ({ "TÉCNICO": row.technician, DATA: brDate(row.usedOn), ORDEM: row.orderRef, MATERIAL: row.material, "CÓDIGO": row.materialCode || "", QUANTIDADE: row.quantity, ORIGEM: SOURCE_LABEL[row.source] })));
      const book = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(book, sheet, "CONSUMO REDE EXTERNA");
      XLSX.writeFile(book, `consumo-materiais-${today()}.xlsx`);
    } catch (err) { setError(err instanceof Error ? err.message : "Não foi possível exportar."); }
  }
  async function importSheet(file: File) {
    try {
      setImporting("Lendo a planilha...");
      const lines = await readSheetMaterials(file);
      if (!lines.length) { setImporting(""); setError('Não achei a aba "CONSUMO REDE EXTERNA" com linhas preenchidas.'); return; }
      if (!window.confirm(`Importar ${lines.length.toLocaleString("pt-BR")} linhas da aba CONSUMO REDE EXTERNA?\n\nO que veio de uma importação anterior é trocado por esta (os lançamentos feitos aqui não são apagados).`)) { setImporting(""); return; }
      let done = 0;
      for (let index = 0; index < lines.length; index += 1000) {
        setImporting(`Importando ${done.toLocaleString("pt-BR")} de ${lines.length.toLocaleString("pt-BR")}...`);
        done += (await api.importMaterials(lines.slice(index, index + 1000), index === 0)).imported;
      }
      setImporting("");
      say(`${done.toLocaleString("pt-BR")} linhas importadas da planilha.`);
      setPage(1);
      void load();
    } catch (err) { setImporting(""); setError(err instanceof Error ? err.message : "Não foi possível importar a planilha."); }
  }

  return (
    <div className="dv-dashboard mt-page">
      <div className="page-heading dv-heading">
        <div>
          <span className="section-kicker">OPERAÇÃO</span>
          <h1>Consumo de materiais</h1>
          <p>O que cada técnico usou em cada ordem (a aba CONSUMO REDE EXTERNA da planilha de materiais).</p>
        </div>
        <div className="cq-heading-actions">
          {canImport && <button type="button" className="secondary-button compact" onClick={() => fileInput.current?.click()} disabled={Boolean(importing)}><Upload size={15} aria-hidden="true" /> {importing || "Importar planilha"}</button>}
          <input ref={fileInput} type="file" accept=".xlsx,.xls" hidden onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) void importSheet(file); }} />
          <button type="button" className="secondary-button compact" onClick={() => void exportExcel()} disabled={!data?.total}><FileSpreadsheet size={15} aria-hidden="true" /> Exportar Excel</button>
          <button type="button" className="secondary-button compact" onClick={() => void load()} disabled={loading}><RefreshCw size={15} aria-hidden="true" /> Atualizar</button>
          {canEdit && <button type="button" className="primary-button compact" onClick={() => setLaunching(true)}><Plus size={15} aria-hidden="true" /> Lançar materiais</button>}
        </div>
      </div>
      {notice && <div className="save-message" role="status">{notice}</div>}
      {error && <div className="form-error" role="alert">{error}</div>}
      <datalist id="mt-catalog">{catalog.map((item) => <option key={item} value={item} />)}</datalist>
      <datalist id="mt-technicians">{technicians.map((name) => <option key={name} value={name} />)}</datalist>
      {launching && <LaunchForm technicians={technicians} initial={fromCall} onClose={() => setLaunching(false)} onSaved={(count) => { setLaunching(false); say(`${count} material(is) lançado(s).`); setPage(1); void load(); }} />}

      <form className="panel mt-filters" onSubmit={apply} aria-label="Filtros">
        <label>De<input type="date" value={filters.de ?? ""} onChange={(event) => setFilters({ ...filters, de: event.target.value })} /></label>
        <label>Até<input type="date" value={filters.ate ?? ""} onChange={(event) => setFilters({ ...filters, ate: event.target.value })} /></label>
        <label>Técnico<input list="mt-technicians" value={filters.tecnico ?? ""} onChange={(event) => setFilters({ ...filters, tecnico: event.target.value })} placeholder="Nome" /></label>
        <label>Ordem<input value={filters.ordem ?? ""} onChange={(event) => setFilters({ ...filters, ordem: event.target.value })} placeholder="BDESK" /></label>
        <label>Material<input list="mt-catalog" value={filters.material ?? ""} onChange={(event) => setFilters({ ...filters, material: event.target.value })} placeholder="Ex.: cabo" /></label>
        <div className="mt-filter-actions"><button type="submit" className="primary-button compact">Filtrar</button><button type="button" className="secondary-button compact" onClick={clear}>Limpar</button></div>
      </form>

      <section className="panel mt-table-panel">
        {!data ? <div className="dv-empty">{error ? "" : "Carregando..."}</div> : !data.rows.length ? (
          <div className="dv-empty"><Boxes size={22} aria-hidden="true" /><br />{Object.values(applied).some(Boolean) ? "Nenhum lançamento com esses filtros." : canImport ? "Nenhum lançamento ainda. Importe a planilha ou lance os materiais de uma ordem." : "Nenhum lançamento ainda."}</div>
        ) : <>
          <div className="mt-table-wrap">
            <table className="mt-table">
              <thead><tr><th scope="col">Data</th><th scope="col">Técnico</th><th scope="col">Ordem</th><th scope="col">Material</th><th scope="col">Quantidade</th><th scope="col">Origem</th>{canEdit && <th scope="col"><span className="sr-only">Ações</span></th>}</tr></thead>
              <tbody>
                {data.rows.map((row) => editing === row.id ? <EditRow key={row.id} row={row} onDone={(changed) => { setEditing(null); if (changed) { say("Lançamento salvo."); void load(); } }} /> : (
                  <tr key={row.id}>
                    <td className="mt-nowrap">{brDate(row.usedOn)}</td>
                    <td>{row.technician || <span className="mt-muted">–</span>}</td>
                    <td className="mt-nowrap">{row.orderRef || <span className="mt-muted">–</span>}</td>
                    <td>{row.material}{row.materialCode && <small>{row.materialCode}</small>}</td>
                    <td className="mt-nowrap">{row.quantity || "–"}</td>
                    <td><span className={`mt-source is-${row.source}`}>{SOURCE_LABEL[row.source]}</span></td>
                    {canEdit && <td className="mt-actions"><button type="button" className="icon-button" onClick={() => setEditing(row.id)} aria-label={`Editar ${row.material}`}><Pencil size={14} /></button><button type="button" className="icon-button" onClick={() => void remove(row)} aria-label={`Excluir ${row.material}`}><Trash2 size={14} /></button></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-pager">
            <span>{((page - 1) * 100 + 1).toLocaleString("pt-BR")}–{Math.min(page * 100, data.total).toLocaleString("pt-BR")} de {data.total.toLocaleString("pt-BR")} lançamentos</span>
            <button type="button" className="secondary-button compact" onClick={() => setPage(page - 1)} disabled={page <= 1 || loading}>Anterior</button>
            <span>Página {page} de {pages}</span>
            <button type="button" className="secondary-button compact" onClick={() => setPage(page + 1)} disabled={page >= pages || loading}>Próxima</button>
          </div>
        </>}
      </section>
    </div>
  );
}
