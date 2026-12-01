import { askLlmJson, llmConfigured } from './llm.js';
import type { MaterialCatalogItem } from './store/materials.js';

// Card de baixa do tecnico no grupo de validacao (01/12/2026). A automacao (em TESTE) le o card, acha o chamado pelo
// BDESK e lanca os materiais no Consumo de materiais. Cada tecnico escreve de um jeito; formatos vistos:
//   - "BDESK:\n692453 / ✅ TÉCNICO: ... / ✅ MATERIAIS UTILIZADOS: 100 metros de cb d 12 / ✅ CABO MANUSEADO: 12 /
//     ✅ QUANTIDADE DE FUSÃO:\n6" (BDESK repetido, "BEDSK", "MATERIAIS\n UTILIZADOS", fusao sem dois-pontos);
//   - "📋 RESUMO DA BAIXA / 👷 Técnico: / 🎫 BDESK:\n692481 / 🔧 Qtd. fusão: 3 / 🔌 Cabos manuseados: 12 /
//     📦 Materiais:\n3 Tubete\n1 Splinter 1x16";
//   - materiais em branco e o que foi usado so na tratativa ("lançamento de cabo 12 metragem 250m 1 CTO 1/16").
// O texto dos materiais e livre: a IA casa com o catalogo; sem IA (ou se ela falhar), regras para os itens comuns.

export type ClosingCard = { bdesk: string | null; technician: string | null; materialsText: string; treatmentText: string; cableFibers: number | null; fusions: number | null };
export type CardMaterial = { material: string; quantity: string };

// Emojis viram quebra de linha (separam rotulos colados: "cto ✅ CABO MANUSEADO"); asteriscos do negrito somem.
const plain = (text: string) => text.replace(/\*/g, '').replace(/[\p{Extended_Pictographic}\p{Emoji_Modifier}\u{FE0F}\u{200D}✔☑]/gu, '\n');
const norm = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
// Inicio de um rotulo do card (para saber onde termina o campo anterior).
const NEXT_LABEL = /\n[ \t-]*(?:CABOS?\s+MANUSEAD|TIPO\s+DE\s+CABO|QUANTIDADE\s+DE\s+FUS|QTD\.?\s*(?:DE\s*)?FUS|OBS|LOCALIZA|ENDERE[CÇ]O|TRATATIVA|CAUSA|FOTOS|T[ÉE]CNICO|AUXILIAR|SUPERVISOR|B(?:DESK|EDSK)|EVENTO|AFETA|DATA|ORDEM|CONTRATO|MATERIA)/i;
function section(text: string, label: RegExp) {
  const match = text.match(label);
  if (!match || match.index === undefined) return '';
  const rest = text.slice(match.index + match[0].length);
  const end = rest.search(NEXT_LABEL);
  return (end >= 0 ? rest.slice(0, end) : rest).replace(/^[\s:.\-]+/, '');
}
// Lista ("2 tubetes\n150 mts d cb d 12") vira uma linha separada por " ; " para as regras e a IA.
const flat = (value: string) => value.split('\n').map((line) => line.replace(/^[\s\-•.]+|[\s,;.]+$/g, '').trim()).filter((line) => line && !/^[-–—.]+$/.test(line)).join(' ; ');

export function isMaterialsCard(raw: string) {
  const text = norm(plain(raw));
  if (/VALIDAR\s+COM\s+NOC|ACIONAMENTO\s+(?:FIELD|DE\s+EVENTO)|EVENTO\s+BACKBONE|TAREFA\s+(?:OFS|OFFICE)/.test(text)) return false;
  const markers = [/RESUMO DA BAIXA/, /TRATATIVA/, /CAUSA/, /MATERIA(?:L|IS)/, /CABOS? MANUSEAD|TIPO DE CABO/, /(?:QUANTIDADE DE|QTD\.?\s*(?:DE\s*)?)\s*FUS/, /LOCALIZA/];
  return /B(?:DESK|EDSK)/.test(text) && markers.filter((marker) => marker.test(text)).length >= 3;
}

export function parseClosingCard(raw: string): ClosingCard {
  const text = plain(raw);
  // "BDESK:\n692453", "BDESK:\n BDESK: 692291", "BEDSK : 692414", "🎫 BDESK: 691574".
  const bdesk = text.match(/B(?:DESK|EDSK)\s*[:=-]?\s*(?:B(?:DESK|EDSK)\s*[:=-]?\s*)?-?\s*(\d{5,})/i)?.[1] ?? null;
  const technician = section(text, /T[ÉE]CNICOS?(?!\s+REDE)\s*:?/i).split('\n')[0].replace(/\s+/g, ' ').trim() || null;
  const materialsText = flat(section(text, /MATERIA(?:L|IS)(?:\s+UTILIZAD[OA]S?)?\s*:?/i));
  const treatmentText = flat(section(text, /TRATATIVA(?:\s+REALIZADA)?\s*[.:]?/i));
  const fibers = text.match(/(?:CABOS?\s+MANUSEAD[OA]S?|TIPO\s+DE\s+CABO)\s*:?\s*(\d{1,3})/i);
  const fusions = text.match(/(?:QUANTIDADE\s+DE\s+|QTD\.?\s*(?:DE\s*)?)FUS[ÃA]?O?(?:ES|ÕES)?\s*:?\s*(\d{1,4})/i);
  return { bdesk, technician, materialsText, treatmentText, cableFibers: fibers ? Number(fibers[1]) : null, fusions: fusions ? Number(fusions[1]) : null };
}

const findCatalog = (catalog: MaterialCatalogItem[], pattern: RegExp) => catalog.find((item) => pattern.test(norm(item.description)))?.description ?? null;
const cableFor = (catalog: MaterialCatalogItem[], fibers: number | null) => (fibers ? findCatalog(catalog, new RegExp(`^CABO OPTICO TS AS80 ${fibers}FO$`)) : null);

// Regras sem IA. Materiais em branco: usa o texto da tratativa.
export function materialsByRules(card: ClosingCard, catalog: MaterialCatalogItem[]): CardMaterial[] {
  const items = new Map<string, string>();
  const text = norm(card.materialsText.replace(/[;,]/g, ' ').trim() ? card.materialsText : card.treatmentText);
  const put = (catalogPattern: RegExp, quantity: string | null | undefined) => { const name = quantity ? findCatalog(catalog, catalogPattern) : null; if (name && quantity && !items.has(name)) items.set(name, quantity); };
  // Cabo: "100 metros de cb d 12", "150 mts d cb d 12", "150m cabo 36", "cabo 12 metragem 250m".
  const meters = text.match(/(\d+)\s*(?:M|MT|MTS|METROS?)\b(?:\s+(?:DE|D))?\s*(?:CB|CABO)?(?:\s+(?:D|DE))?\s*(\d{2})?/);
  const cableFirst = text.match(/(?:CB|CABO)\s*(?:D|DE)?\s*(\d{2})\b\D{0,25}?(\d+)\s*(?:M|MT|MTS|METROS?)\b/);
  if (cableFirst) put(new RegExp(`^CABO OPTICO TS AS80 ${cableFirst[1]}FO$`), cableFirst[2]);
  else if (meters) { const name = cableFor(catalog, meters[2] ? Number(meters[2]) : card.cableFibers); if (name) items.set(name, meters[1]); }
  // Protetor de emenda: "3 tubete", "2 protetor de emenda"; sem isso, a quantidade de fusao.
  const protectors = text.match(/(\d+)\s*(?:TUBETES?|PROTETOR(?:ES)?(?:\s+DE)?\s+EMENDA)/)?.[1] ?? (card.fusions ? String(card.fusions) : null);
  put(/^PROTETOR EMENDA TERMOCONTRATIL$/, protectors);
  // Item listado sem numero ("Splinter 1/16", "Tampa de cto") conta 1.
  const count = (pattern: RegExp) => { const match = text.match(pattern); return match ? match[1] || '1' : null; };
  const strap = card.cableFibers && card.cableFibers > 36 ? /^ALCA PREFORMADA AS80 48-72FO/ : card.cableFibers && card.cableFibers > 12 ? /^ALCA PREFORMADA AS80 18-36FO/ : /^ALCA PREFORMADA AS80 - 12FO/;
  const rules: [RegExp, RegExp][] = [
    [/(\d*)\s*(?:CAIXAS?\s+(?:DE\s+)?EMENDA|CEO)\s*(?:OPTICA\s*)?MINI/, /^CAIXA EMENDA OPTICA MINI 12FO$/],
    [/(\d*)\s*(?:CAIXAS?\s+(?:DE\s+)?EMENDA|CEO)\s*(?:OPTICA\s*)?LR/, /^CAIXA EMENDA OPTICA LR 36FO$/],
    [/(\d*)\s*AL[CÇ]AS?\b/, strap],
    // "Splinter de 1x16", "splitter 1/16": o balanceado SC APC (o de fusao so se escrever fusao).
    [/(\d*)\s*SPLI[NT]+ER\s*(?:BALANCEADO\s*)?(?:DE\s*)?1\s*[X/]\s*16(?!\s*FUS)/, /^SPLITTER BALANCEADO 1X16 SC APC$/],
    [/(\d*)\s*SPLI[NT]+ER\s*(?:BALANCEADO\s*)?(?:DE\s*)?1\s*[X/]\s*16\s*FUS/, /^SPLITTER BALANCEADO 1X16 FUSAO$/],
    [/(\d*)\s*SPLI[NT]+ER\s*(?:BALANCEADO\s*)?(?:DE\s*)?1\s*[X/]\s*8(?!\s*FUS)/, /^SPLITTER BALANCEADO 1X8 SC APC$/],
    // "Tampa de cto": na planilha e a TAMPA PROTECAO CTO ISP PRESLEY DTC301 (50 lancamentos no historico).
    [/(\d*)\s*TAMPAS?\s*(?:DE\s*|DA\s*)?(?:PROTECAO\s*)?(?:DE\s*|DA\s*)?CTO/, /^TAMPA PROTECAO CTO/],
    // "1 CTO 1/16": na planilha e o "CT- 1X16 SC/APC"; CTO 1x8 e a "CTO AS8 24F - SPL 1X8 SC/APC".
    [/(\d+)\s*CTO\s*(?:DE\s*)?1\s*[X/]\s*16/, /^CT- 1X16 SC\/APC$/],
    [/(\d+)\s*CTO\s*(?:DE\s*)?1\s*[X/]\s*8/, /^CTO AS8 24F - SPL 1X8 SC\/APC$/],
    [/(\d+)\s*(?:FECHOS?)/, /^FECHO ACO INOXIDAVEL 3\/4$/],
    [/(\d+)\s*(?:M|MTS|METROS?)?\s*(?:DE\s+)?FITA\s+(?:DE\s+)?A[CÇ]O/, /^FITA ACO INOX 3\/4$/],
    [/(\d+)\s*(?:ABRACADEIRAS?|ENFORCA\s*GATOS?)/, /^ABRACADEIRA NYLON MEDIA DTC099$/],
  ];
  for (const [pattern, catalogPattern] of rules) put(catalogPattern, count(pattern));
  if (/ALCOOL/.test(text)) put(/^ALCOOL ISOPROPILICO LT$/, '1');
  return [...items].map(([material, quantity]) => ({ material, quantity }));
}

export function materialsPrompt(card: ClosingCard, rawText: string, catalog: MaterialCatalogItem[]) {
  return `Voce le o card de baixa de um tecnico de rede de fibra optica e lista os materiais usados, casando com o CATALOGO.
Responda SOMENTE um JSON: {"itens":[{"material":"descricao EXATA do catalogo","quantidade":"numero"}]}
Regras:
- Use so descricoes que existem no catalogo, escritas exatamente igual. Se nao tiver certeza do item, deixe de fora.
- Os materiais ficam no campo MATERIAIS (ou "Materiais utilizados"). Se ele estiver vazio, procure na TRATATIVA.
- Cabo: "100 metros de cb d 12", "150 mts d cb d 12", "cabo 12 metragem 250m" = CABO OPTICO TS AS80 12FO com os metros. Sem o numero de fibras, use o CABO MANUSEADO (${card.cableFibers ?? 'nao informado'}).
- "tubete" e "protetor de emenda" = PROTETOR EMENDA TERMOCONTRATIL. Se o card nao listar tubetes/protetores, use a QUANTIDADE DE FUSAO (${card.fusions ?? 'nao informada'}).
- "splinter"/"spliter" = splitter. "Splinter 1x16" ou "1/16" sem dizer fusao = SPLITTER BALANCEADO 1X16 SC APC (1x8 = SPLITTER BALANCEADO 1X8 SC APC).
- "CTO 1/16" = CT- 1X16 SC/APC; "CTO 1x8" = CTO AS8 24F - SPL 1X8 SC/APC. "Tampa de cto" = TAMPA PROTECAO CTO ISP PRESLEY DTC301.
- Item listado sem numero ("Splinter 1/16") = quantidade 1. O numero de fibras tambem pode vir como "TIPO DE CABO".
- Alca: do tamanho do cabo manuseado (12 = ALCA PREFORMADA AS80 - 12FO; 36 = 18-36FO; 72 = 48-72FO).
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
