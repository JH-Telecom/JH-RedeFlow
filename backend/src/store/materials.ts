import { randomUUID } from 'node:crypto';
import { getSupabaseAdmin, isSupabaseConfigured } from '../integrations/supabase/client.js';
import { MATERIAL_CATALOG } from '../materials-catalog.js';

// Consumo de materiais (01/12/2026): a aba CONSUMO REDE EXTERNA da planilha no sistema. Cada linha = tecnico + data +
// ordem (numero do BDESK) + material + quantidade. isTest = lancamentos da automacao em TESTE (nunca se misturam com
// os reais). Sem banco (preview), tudo em memoria.
export type MaterialSource = 'planilha' | 'manual' | 'automatico';
export type MaterialUsage = { id: string; technician: string; usedOn: string | null; orderRef: string; material: string; materialCode: string | null; quantity: string; quantityValue: number | null; source: MaterialSource; isTest: boolean; note: string; createdBy: string; createdAt: string };
export type MaterialUsageInput = { technician: string; usedOn: string | null; orderRef: string; material: string; quantity: string; source?: MaterialSource; note?: string };
export type MaterialTestOrder = { id: string; orderRef: string; technician: string; finishedAt: string; description: string; createdAt: string };
export type MaterialCatalogItem = { code: string | null; description: string };
export type MaterialFilters = { isTest?: boolean; from?: string; to?: string; technician?: string; order?: string; material?: string; page?: number; pageSize?: number };

const memory: MaterialUsage[] = [];
const testOrdersMemory: MaterialTestOrder[] = [];
const missing = (message: string) => (/material_(usage|catalog|test_orders)/.test(message) ? 'Falta a migração do Consumo de materiais no banco (202612010002_materials).' : message);
const db = () => getSupabaseAdmin();

/** Primeiro numero da quantidade ("150 mts" -> 150, "1,5" -> 1.5). */
export function quantityNumber(text: string) {
  const match = String(text ?? '').match(/\d+(?:[.,]\d+)?/);
  return match ? Number(match[0].replace(',', '.')) : null;
}
const normalizeText = (value: string) => value.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();

export async function listMaterialCatalog(): Promise<MaterialCatalogItem[]> {
  if (!isSupabaseConfigured()) return [...MATERIAL_CATALOG].sort((a, b) => a.description.localeCompare(b.description, 'pt-BR'));
  const { data, error } = await db().from('material_catalog').select('code, description').eq('active', true).order('description');
  if (error) throw new Error(missing(error.message));
  return (data || []) as MaterialCatalogItem[];
}
const codeFor = (catalog: MaterialCatalogItem[], material: string) => catalog.find((item) => normalizeText(item.description) === normalizeText(material))?.code ?? null;

type Row = { id: string; technician: string; used_on: string | null; order_ref: string; material: string; material_code: string | null; quantity: string; quantity_value: number | string | null; source: MaterialSource; is_test: boolean; note: string | null; created_by: string | null; created_at: string };
const toUsage = (row: Row): MaterialUsage => ({ id: row.id, technician: row.technician, usedOn: row.used_on, orderRef: row.order_ref, material: row.material, materialCode: row.material_code, quantity: row.quantity, quantityValue: row.quantity_value === null ? null : Number(row.quantity_value), source: row.source, isTest: row.is_test, note: row.note || '', createdBy: row.created_by || '', createdAt: row.created_at });
const like = (value: string) => `%${value.replace(/[%_\\]/g, (char) => `\\${char}`)}%`;

export async function listMaterialUsage(filters: MaterialFilters = {}): Promise<{ rows: MaterialUsage[]; total: number }> {
  // Tela: 100 por pagina. Exportar Excel pede ate 1000 por vez.
  const pageSize = Math.min(1000, Math.max(1, filters.pageSize ?? 100));
  const page = Math.max(1, filters.page ?? 1);
  const isTest = Boolean(filters.isTest);
  if (!isSupabaseConfigured()) {
    const has = (value: string, term?: string) => !term || normalizeText(value).includes(normalizeText(term));
    const rows = memory.filter((row) => row.isTest === isTest && (!filters.from || (row.usedOn ?? '') >= filters.from) && (!filters.to || (row.usedOn ?? '') <= filters.to) && has(row.technician, filters.technician) && has(row.orderRef, filters.order) && has(row.material, filters.material))
      .sort((a, b) => (b.usedOn ?? '').localeCompare(a.usedOn ?? '') || b.createdAt.localeCompare(a.createdAt));
    return { rows: rows.slice((page - 1) * pageSize, page * pageSize), total: rows.length };
  }
  let query = db().from('material_usage').select('*', { count: 'exact' }).eq('is_test', isTest);
  if (filters.from) query = query.gte('used_on', filters.from);
  if (filters.to) query = query.lte('used_on', filters.to);
  if (filters.technician) query = query.ilike('technician', like(filters.technician));
  if (filters.order) query = query.ilike('order_ref', like(filters.order));
  if (filters.material) query = query.ilike('material', like(filters.material));
  const { data, error, count } = await query.order('used_on', { ascending: false, nullsFirst: false }).order('created_at', { ascending: false }).range((page - 1) * pageSize, page * pageSize - 1);
  if (error) throw new Error(missing(error.message));
  return { rows: ((data || []) as Row[]).map(toUsage), total: count ?? 0 };
}

export async function materialUsageForOrders(orderRefs: string[], isTest: boolean): Promise<MaterialUsage[]> {
  if (!orderRefs.length) return [];
  if (!isSupabaseConfigured()) return memory.filter((row) => row.isTest === isTest && orderRefs.includes(row.orderRef));
  const { data, error } = await db().from('material_usage').select('*').eq('is_test', isTest).in('order_ref', orderRefs).order('created_at');
  if (error) throw new Error(missing(error.message));
  return ((data || []) as Row[]).map(toUsage);
}

export async function addMaterialUsage(inputs: MaterialUsageInput[], actor: string, isTest = false): Promise<MaterialUsage[]> {
  if (!inputs.length) return [];
  if (!isTest) invalidateMaterialRefs();
  const catalog = await listMaterialCatalog();
  const now = new Date().toISOString();
  const rows = inputs.map((input) => ({ technician: input.technician.trim(), used_on: input.usedOn || null, order_ref: input.orderRef.trim(), material: input.material.trim(), material_code: codeFor(catalog, input.material), quantity: input.quantity.trim(), quantity_value: quantityNumber(input.quantity), source: input.source ?? 'manual', is_test: isTest, note: input.note?.trim() || null, created_by: actor }));
  if (!isSupabaseConfigured()) {
    const created = rows.map((row) => toUsage({ ...row, id: randomUUID(), created_at: now } as Row));
    memory.unshift(...created);
    return created;
  }
  const saved: MaterialUsage[] = [];
  for (let index = 0; index < rows.length; index += 500) {
    const { data, error } = await db().from('material_usage').insert(rows.slice(index, index + 500)).select('*');
    if (error) throw new Error(missing(error.message));
    saved.push(...((data || []) as Row[]).map(toUsage));
  }
  return saved;
}

export async function updateMaterialUsage(id: string, patch: Partial<MaterialUsageInput>): Promise<MaterialUsage | null> {
  invalidateMaterialRefs();
  const catalog = patch.material !== undefined ? await listMaterialCatalog() : [];
  const changes: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.technician !== undefined) changes.technician = patch.technician.trim();
  if (patch.usedOn !== undefined) changes.used_on = patch.usedOn || null;
  if (patch.orderRef !== undefined) changes.order_ref = patch.orderRef.trim();
  if (patch.material !== undefined) { changes.material = patch.material.trim(); changes.material_code = codeFor(catalog, patch.material); }
  if (patch.quantity !== undefined) { changes.quantity = patch.quantity.trim(); changes.quantity_value = quantityNumber(patch.quantity); }
  if (patch.note !== undefined) changes.note = patch.note?.trim() || null;
  if (!isSupabaseConfigured()) {
    const row = memory.find((item) => item.id === id);
    if (!row) return null;
    Object.assign(row, { technician: changes.technician ?? row.technician, usedOn: changes.used_on !== undefined ? changes.used_on : row.usedOn, orderRef: changes.order_ref ?? row.orderRef, material: changes.material ?? row.material, materialCode: changes.material_code !== undefined ? changes.material_code : row.materialCode, quantity: changes.quantity ?? row.quantity, quantityValue: changes.quantity_value !== undefined ? changes.quantity_value : row.quantityValue, note: changes.note !== undefined ? changes.note || '' : row.note });
    return { ...row };
  }
  const { data, error } = await db().from('material_usage').update(changes).eq('id', id).select('*');
  if (error) throw new Error(missing(error.message));
  return data?.length ? toUsage(data[0] as Row) : null;
}

export async function deleteMaterialUsage(id: string): Promise<boolean> {
  invalidateMaterialRefs();
  if (!isSupabaseConfigured()) { const index = memory.findIndex((row) => row.id === id); if (index >= 0) memory.splice(index, 1); return index >= 0; }
  const { data, error } = await db().from('material_usage').delete().eq('id', id).select('id');
  if (error) throw new Error(missing(error.message));
  return Boolean(data?.length);
}

// Importar a planilha: o primeiro lote (replace) apaga o que veio da planilha antes (so os reais, nunca os manuais nem
// os de teste), para dar para importar de novo sem duplicar.
export async function importMaterialSheet(inputs: MaterialUsageInput[], replace: boolean, actor: string): Promise<number> {
  if (replace) {
    if (!isSupabaseConfigured()) { for (let index = memory.length - 1; index >= 0; index -= 1) if (memory[index].source === 'planilha' && !memory[index].isTest) memory.splice(index, 1); }
    else { const { error } = await db().from('material_usage').delete().eq('source', 'planilha').eq('is_test', false); if (error) throw new Error(missing(error.message)); }
  }
  return (await addMaterialUsage(inputs.map((input) => ({ ...input, source: 'planilha' as const })), actor)).length;
}

// ---- Teste da automacao ----
type TestRow = { id: string; order_ref: string; technician: string; finished_at: string; description: string | null; created_at: string };
const toTestOrder = (row: TestRow): MaterialTestOrder => ({ id: row.id, orderRef: row.order_ref, technician: row.technician, finishedAt: row.finished_at, description: row.description || '', createdAt: row.created_at });

export async function listMaterialTestOrders(): Promise<MaterialTestOrder[]> {
  if (!isSupabaseConfigured()) return [...testOrdersMemory];
  const { data, error } = await db().from('material_test_orders').select('*').order('created_at', { ascending: false }).limit(100);
  if (error) throw new Error(missing(error.message));
  return ((data || []) as TestRow[]).map(toTestOrder);
}

export async function createMaterialTestOrders(orders: { orderRef: string; technician: string; description: string }[]): Promise<MaterialTestOrder[]> {
  const existing = new Set((await listMaterialTestOrders()).map((order) => order.orderRef));
  const fresh = orders.filter((order) => !existing.has(order.orderRef));
  if (!fresh.length) return [];
  if (!isSupabaseConfigured()) {
    const created = fresh.map((order) => ({ id: randomUUID(), orderRef: order.orderRef, technician: order.technician, finishedAt: new Date().toISOString(), description: order.description, createdAt: new Date().toISOString() }));
    testOrdersMemory.unshift(...created);
    return created;
  }
  const { data, error } = await db().from('material_test_orders').insert(fresh.map((order) => ({ order_ref: order.orderRef, technician: order.technician, description: order.description }))).select('*');
  if (error) throw new Error(missing(error.message));
  return ((data || []) as TestRow[]).map(toTestOrder);
}

export async function clearMaterialTests(): Promise<void> {
  if (!isSupabaseConfigured()) { testOrdersMemory.splice(0); for (let index = memory.length - 1; index >= 0; index -= 1) if (memory[index].isTest) memory.splice(index, 1); return; }
  const usage = await db().from('material_usage').delete().eq('is_test', true);
  if (usage.error) throw new Error(missing(usage.error.message));
  const orders = await db().from('material_test_orders').delete().neq('order_ref', '');
  if (orders.error) throw new Error(missing(orders.error.message));
}

// Card reenviado: os lancamentos automaticos da mesma ordem sao trocados pelos novos (os manuais ficam).
export async function deleteAutomaticUsage(orderRef: string, isTest: boolean): Promise<void> {
  if (!isSupabaseConfigured()) { for (let index = memory.length - 1; index >= 0; index -= 1) if (memory[index].orderRef === orderRef && memory[index].isTest === isTest && memory[index].source === 'automatico') memory.splice(index, 1); return; }
  const { error } = await db().from('material_usage').delete().eq('order_ref', orderRef).eq('is_test', isTest).eq('source', 'automatico');
  if (error) throw new Error(missing(error.message));
}

// ---- Chamado com ou sem baixa de materiais (01/12/2026) ----
// A ordem da planilha e o BDESK (692453) ou a OS (501053046330102); as vezes duas juntas ("407981 / 407878").
// Compara por pedacos numericos/alfanumericos de 4+ caracteres, em maiusculas.
export function orderRefTokens(ref: string | null | undefined) {
  return String(ref ?? '').toUpperCase().split(/[^0-9A-Z]+/).filter((token) => token.length >= 4);
}
let refsCache: { refs: Set<string>; at: number } | null = null;
export function invalidateMaterialRefs() { refsCache = null; }
export async function materialOrderRefs(): Promise<Set<string>> {
  if (refsCache && Date.now() - refsCache.at < 60_000) return refsCache.refs;
  let list: string[];
  if (!isSupabaseConfigured()) list = memory.filter((row) => !row.isTest).map((row) => row.orderRef);
  else {
    const { data, error } = await db().rpc('material_order_refs');
    if (error) throw new Error(missing(/material_order_refs/.test(error.message) ? 'Falta a migração 202612010004_material_order_refs no banco.' : error.message));
    list = Array.isArray(data) ? data as string[] : [];
  }
  const refs = new Set(list.flatMap(orderRefTokens));
  refsCache = { refs, at: Date.now() };
  return refs;
}
export function callHasMaterials(call: { bdesk?: string; orderNumber?: string }, refs: Set<string>) {
  return [...orderRefTokens(call.bdesk), ...orderRefTokens(call.orderNumber)].some((token) => refs.has(token));
}
