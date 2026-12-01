import assert from 'node:assert/strict';
import test from 'node:test';
import { materialsByRules, parseClosingCard } from '../src/materials-card.js';
import { MATERIAL_CATALOG } from '../src/materials-catalog.js';
import { isClosingReport } from '../src/activation-dedupe.js';
import { quantityNumber } from '../src/store/materials.js';

// Card real do grupo de validacao (01/12/2026), com os ✅ e o BDESK na linha de baixo.
const wesley = `*BDESK:*
692453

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
✅ *OBS…*`;

test('closing card: BDESK on the next line, technician, materials text, cable fibers and fusion count', () => {
  assert.equal(isClosingReport(wesley), true);
  const card = parseClosingCard(wesley);
  assert.equal(card.bdesk, '692453');
  assert.equal(card.technician, 'Wesley Ferreira');
  assert.match(card.materialsText, /^100 metros de cb d 12 e feito 3 fusão em casa cto$/);
  assert.equal(card.cableFibers, 12);
  assert.equal(card.fusions, 6);
});

test('closing card without AI: cable meters with fibers and the fusion field become catalog items', () => {
  const items = materialsByRules(parseClosingCard(wesley), MATERIAL_CATALOG);
  assert.deepEqual(items, [{ material: 'CABO OPTICO TS AS80 12FO', quantity: '100' }, { material: 'PROTETOR EMENDA TERMOCONTRATIL', quantity: '6' }]);
  const other = parseClosingCard('BDESK: 900102\nTÉCNICO: Juversino\nMATERIAIS UTILIZADOS: 150m cabo 36, 2 caixas de emenda LR, 4 alças, alcool\nCABO MANUSEADO: 36\nQUANTIDADE DE FUSÃO: 72');
  assert.deepEqual(materialsByRules(other, MATERIAL_CATALOG).map((item) => `${item.quantity} ${item.material}`), ['150 CABO OPTICO TS AS80 36FO', '72 PROTETOR EMENDA TERMOCONTRATIL', '2 CAIXA EMENDA OPTICA LR 36FO', '4 ALCA PREFORMADA AS80 18-36FO OPDE 1021 9,6 A 10,6MM', '1 ALCOOL ISOPROPILICO LT']);
  assert.deepEqual([quantityNumber('150 mts'), quantityNumber('1,5'), quantityNumber('-')], [150, 1.5, null]);
});
