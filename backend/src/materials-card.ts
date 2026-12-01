import { askLlmJson, llmConfigured } from './llm.js';
import type { MaterialCatalogItem } from './store/materials.js';

// Card de baixa do tecnico no grupo de validacao (01/12/2026): "BDESK: 692453 / TÉCNICO: ... / MATERIAIS UTILIZADOS:
// 100 metros de cb d 12 e feito 3 fusão em casa cto / CABO MANUSEADO: 12 / QUANTIDADE DE FUSÃO: 6". A automacao (em
// TESTE) le o card, acha o chamado pelo BDESK e lanca os materiais no Consumo de materiais. O texto dos materiais e
// livre: a IA casa com o catalogo; sem IA (ou se ela falhar), regras simples para cabo e fusoes.

export type ClosingCard = { bdesk: string | null; technician: string | null; materialsText: string; cableFibers: number | null; fusions: number | null };
export type CardMaterial = { material: string; quantity: string };

const plain = (text: string) => text.replace(/\*/g, '').replace(/[✅✔☑️]/gu, '\n');
const norm = (value: string) => value.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
// Valor do rotulo na mesma linha ou na seguinte ("BDESK:\n692453").
function labeled(text: string, label: RegExp) {
  const match = text.match(new RegExp(`${label.source}\\s*[:=-]?[ \\t]*([^\\n]*)(?:\\n\\s*([^\\n]*))?`, 'i'));
  if (!match) return null;
  const sameLine = (match[1] || '').trim();
  return sameLine || (match[2] || '').trim() || null;
}

export function parseClosingCard(raw: string): ClosingCard {
  const text = plain(raw);
  const bdeskText = labeled(text, /BDESK/) || '';
  const bdesk = bdeskText.match(/\d{5,}/)?.[0] ?? null;
  const technician = (labeled(text, /T[ÉE]CNICO(?!\s+REDE)/) || '').replace(/\s+/g, ' ').trim() || null;
  const section = text.match(/MATERIA(?:L|IS)\s+UTILIZAD[OA]S?\s*:?\s*([\s\S]*?)(?=\n\s*(?:CABO\s+MANUSEADO|QUANTIDADE\s+DE\s+FUS|OBS|LOCALIZA|TRATATIVA|CAUSA)\b|$)/i);
  const materialsText = (section?.[1] || '').replace(/\s+/g, ' ').trim();
  const fibers = text.match(/CABO\s+MANUSEADO\s*:?\s*(\d{1,3})/i);
  const fusions = text.match(/QUANTIDADE\s+DE\s+FUS[ÃA]O(?:ES|ÕES)?\s*:?\s*(\d{1,4})/i);
  return { bdesk, technician, materialsText, cableFibers: fibers ? Number(fibers[1]) : null, fusions: fusions ? Number(fusions[1]) : null };
}

const findCatalog = (catalog: MaterialCatalogItem[], pattern: RegExp) => catalog.find((item) => pattern.test(norm(item.description)))?.description ?? null;
const cableFor = (catalog: MaterialCatalogItem[], fibers: number | null) => (fibers ? findCatalog(catalog, new RegExp(`^CABO OPTICO TS AS80 ${fibers}FO$`)) : null);

// Regras sem IA: cabo ("100 metros de cb d 12", "150m cabo 36"), fusoes (protetor de emenda) e alguns itens comuns.
export function materialsByRules(card: ClosingCard, catalog: MaterialCatalogItem[]): CardMaterial[] {
  const items = new Map<string, string>();
  const text = norm(card.materialsText);
  const cable = text.match(/(\d+)\s*(?:M|MT|MTS|METROS?)\b(?:\s+DE)?\s*(?:CB|CABO)?(?:\s+(?:D|DE))?\s*(\d{2})?/);
  if (cable) {
    const name = cableFor(catalog, cable[2] ? Number(cable[2]) : card.cableFibers);
    if (name) items.set(name, cable[1]);
  }
  if (card.fusions) { const name = findCatalog(catalog, /^PROTETOR EMENDA TERMOCONTRATIL$/); if (name) items.set(name, String(card.fusions)); }
  const count = (pattern: RegExp) => { const match = text.match(pattern); return match ? match[1] : null; };
  const rules: [RegExp, RegExp][] = [
    [/(\d+)\s*(?:CAIXAS?\s+(?:DE\s+)?EMENDA|CEO)\s*(?:OPTICA\s*)?MINI/, /^CAIXA EMENDA OPTICA MINI 12FO$/],
    [/(\d+)\s*(?:CAIXAS?\s+(?:DE\s+)?EMENDA|CEO)\s*(?:OPTICA\s*)?LR/, /^CAIXA EMENDA OPTICA LR 36FO$/],
    // Alca do tamanho do cabo manuseado (12, 36 ou 72 fibras).
    [/(\d+)\s*AL[CÇ]AS?/, card.cableFibers && card.cableFibers > 36 ? /^ALCA PREFORMADA AS80 48-72FO/ : card.cableFibers && card.cableFibers > 12 ? /^ALCA PREFORMADA AS80 18-36FO/ : /^ALCA PREFORMADA AS80 - 12FO/],
    [/(\d+)\s*SPLITT?ER\s*(?:BALANCEADO\s*)?1\s*X\s*16/, /^SPLITTER BALANCEADO 1X16 SC APC$/],
    [/(\d+)\s*SPLITT?ER\s*(?:BALANCEADO\s*)?1\s*X\s*8/, /^SPLITTER BALANCEADO 1X8 SC APC$/],
    [/(\d+)\s*(?:FECHOS?)/, /^FECHO ACO INOXIDAVEL 3\/4$/],
    [/(\d+)\s*(?:M|MTS|METROS?)?\s*(?:DE\s+)?FITA\s+(?:DE\s+)?A[CÇ]O/, /^FITA ACO INOX 3\/4$/],
    [/(\d+)\s*(?:ABRACADEIRAS?|ENFORCA\s*GATOS?)/, /^ABRACADEIRA NYLON MEDIA DTC099$/],
  ];
  for (const [pattern, catalogPattern] of rules) {
    const quantity = count(pattern);
    const name = quantity ? findCatalog(catalog, catalogPattern) : null;
    if (quantity && name && !items.has(name)) items.set(name, quantity);
  }
  if (/ALCOOL/.test(text)) { const name = findCatalog(catalog, /^ALCOOL ISOPROPILICO LT$/); if (name && !items.has(name)) items.set(name, '1'); }
  return [...items].map(([material, quantity]) => ({ material, quantity }));
}

export function materialsPrompt(card: ClosingCard, rawText: string, catalog: MaterialCatalogItem[]) {
  return `Voce le o card de baixa de um tecnico de rede de fibra optica e lista os materiais usados, casando com o CATALOGO.
Responda SOMENTE um JSON: {"itens":[{"material":"descricao EXATA do catalogo","quantidade":"numero"}]}
Regras:
- Use so descricoes que existem no catalogo, escritas exatamente igual. Se nao tiver certeza do item, deixe de fora.
- Cabo: "100 metros de cb d 12" = CABO OPTICO TS AS80 12FO, quantidade 100 (metros). Sem o numero de fibras no texto, use o CABO MANUSEADO (${card.cableFibers ?? 'nao informado'}).
- Fusoes: a QUANTIDADE DE FUSAO (${card.fusions ?? 'nao informada'}) vira PROTETOR EMENDA TERMOCONTRATIL com essa quantidade. Fusao citada so na tratativa nao conta se o campo existir.
- Nao repita o mesmo material. Quantidade so numero (metros para cabo e fita, unidades para o resto).
- Sem material nenhum: {"itens":[]}.
CATALOGO:
${catalog.map((item) => `- ${item.description}`).join('\n')}
CARD:
${rawText.slice(0, 3000)}`;
}

export async function materialsFromCard(rawText: string, catalog: MaterialCatalogItem[]): Promise<{ card: ClosingCard; items: CardMaterial[]; method: 'ia' | 'regras' }> {
  const card = parseClosingCard(rawText);
  if (llmConfigured()) {
    try {
      const answer = await askLlmJson(materialsPrompt(card, rawText, catalog), { temperature: 0, timeoutMs: 20_000, label: 'Materiais' });
      const parsed = JSON.parse(answer.text.slice(answer.text.indexOf('{'), answer.text.lastIndexOf('}') + 1)) as { itens?: { material?: unknown; quantidade?: unknown }[] };
      const byName = new Map(catalog.map((item) => [norm(item.description), item.description]));
      const items = new Map<string, string>();
      for (const item of parsed.itens || []) {
        const name = byName.get(norm(String(item.material ?? '')));
        const quantity = String(item.quantidade ?? '').match(/\d+(?:[.,]\d+)?/)?.[0];
        if (name && quantity && !items.has(name)) items.set(name, quantity);
      }
      return { card, items: [...items].map(([material, quantity]) => ({ material, quantity })), method: 'ia' };
    } catch (error) {
      console.warn(`[Materiais] IA falhou, usando as regras: ${error instanceof Error ? error.message : error}`);
    }
  }
  return { card, items: materialsByRules(card, catalog), method: 'regras' };
}
