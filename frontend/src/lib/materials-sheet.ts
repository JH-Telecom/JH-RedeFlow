import type { MaterialLine } from "../api";

// Le a aba CONSUMO REDE EXTERNA da planilha "CONTROLE DE MATERIAIS O&M" (TECNICO, DATA, ORDEM, material, QUANTIDADE).
// Na planilha, as linhas seguintes da mesma ordem vem sem data e as vezes sem tecnico: herdam da linha de cima.
// DATA vem como numero do Excel (45849) ou texto "11/25/26" (mes/dia/ano); ORDEM grande vem como numero.

export function excelDate(value: unknown): string | null {
  if (typeof value === "number" && Number.isFinite(value) && value > 20000 && value < 80000) {
    return new Date(Math.round((value - 25569) * 86_400_000)).toISOString().slice(0, 10);
  }
  const text = String(value ?? "").trim();
  const us = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (us) { const year = us[3].length === 2 ? `20${us[3]}` : us[3]; return `${year}-${us[1].padStart(2, "0")}-${us[2].padStart(2, "0")}`; }
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : null;
}
const cell = (value: unknown) => (typeof value === "number" ? (Number.isInteger(value) ? String(value) : String(value)) : String(value ?? "")).replace(/\s+/g, " ").trim();
const orderCell = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? (Number.isInteger(value) ? String(value) : String(Math.round(value))) : cell(value));

export function sheetRowsToMaterials(rows: unknown[][]): MaterialLine[] {
  const lines: MaterialLine[] = [];
  type Previous = { technician: string; usedOn: string | null; orderRef: string };
  let previous = null as Previous | null;
  for (const row of rows.slice(1)) {
    const material = cell(row[3]);
    if (!material) continue;
    let technician = cell(row[0]);
    let usedOn = excelDate(row[1]);
    const orderRef = orderCell(row[2]);
    if (previous && (orderRef === previous.orderRef || !orderRef)) {
      technician ||= previous.technician;
      usedOn ||= previous.usedOn;
    } else if (previous && technician === previous.technician) usedOn ||= previous.usedOn;
    lines.push({ technician: technician.slice(0, 160), usedOn, orderRef: (orderRef || previous?.orderRef || "").slice(0, 120), material: material.slice(0, 200), quantity: cell(row[4]).slice(0, 60) });
    previous = { technician, usedOn, orderRef: orderRef || previous?.orderRef || "" };
  }
  return lines;
}

export async function readSheetMaterials(file: File): Promise<MaterialLine[]> {
  const XLSX = await import("xlsx");
  const book = XLSX.read(await file.arrayBuffer(), { type: "array" });
  const name = book.SheetNames.find((sheet) => sheet.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().includes("CONSUMO REDE EXTERNA"));
  if (!name) return [];
  return sheetRowsToMaterials(XLSX.utils.sheet_to_json(book.Sheets[name], { header: 1, defval: "", raw: true }) as unknown[][]);
}
