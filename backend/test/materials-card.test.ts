import assert from 'node:assert/strict';
import test from 'node:test';
import { isMaterialsCard, materialsByRules, parseClosingCard } from '../src/materials-card.js';
import { MATERIAL_CATALOG } from '../src/materials-catalog.js';
import { isClosingReport } from '../src/activation-dedupe.js';
import { analyzeOperationalMessage } from '../src/integrations/wuzapi/semantic.js';
import { quantityNumber } from '../src/store/materials.js';

// Cards reais do grupo de validacao (01/12/2026): cada tecnico escreve de um jeito.
const cards = {
  wesley: `*BDESK:*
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
✅ *OBS…*`,
  materiaisNaTratativa: `- ✅ TÉCNICO: Marcelo Camargo e Marcos Antônio

        ✅AUXILIAR:
- *✅ Francisco

*- ✅BDESK:
         BDESK:     692291
CAUSA DA FALHA:  carga alta

- ✅ TRATATIVA REALIZADA. lançamento de cabo 12 metragem 250m 1 CTO 1/16


- ✅ Endereço kani yochimoto n48 ou localização.
-
-
- ✅MATERIAL UTILIZADOS:
-

*✅ CABO MANUSEADO:*12


✅ QUANTIDADE DE FUSÃO:  24

*✅ OBS:`,
  resumoDaBaixa: `Resumo final
📋 RESUMO DA BAIXA

👷 Técnico: Vitor Rafael

👷🏻auxiliar: Wesley Martins

📌 Ordem:
Contrato
🎫 BDESK:
692481

⚠️ Evento:
👥 Afetação: 10
🕒 Data Evento:  30/11/2026
18:16

🛠️ Causa da falha fibra quebrada no tubo luse

✅ Tratativa: refeito a fusão e troca de Splinter

📍 Localização: rua tineciro icibaci 2474

🔧 Qtd. fusão: 3
📝 Observação:
📸 Fotos enviadas:

🔌 Cabos manuseados: 12

📦 Materiais:
3 Tubete
1 Splinter 1x16`,
  bedsk: `✅  TÉCNICO: Adriano  Jose /   Victor Manoel

✅AUXILIAR:

 SUPERVISOR:

BEDSK : 692414

✅  CAUSA da falha : fusão degradada

✅  TRATATIVA :  refeita as fusões no ponto certo

✅  LOCALIZACAO : estrada dom João Nery,1869

✅  MATERIAIS
 UTILIZADOS: 2  tubetes ,

✅ CABO MANUSEADO:72

✅ QUANTIDADE DE FUSÃO  2 fusão`,
  resumoCurto: `Resumo final
📋 RESUMO DA BAIXA

👷 Técnico:  Lucas

👷🏻auxiliar: paulo vinicius ,

📌 Ordem:
Contrato
🎫 BDESK: 691574


⚠️ Evento: fibra quebrada na rota

🛠️ Causa da falha fibra quebrada

✅ Tratativa: refeito as fusoes

📍 Localização: av paulista

🔧 Qtd. fusão: 2
📝 Observação:
📸 Fotos enviadas:

🔌 Cabos manuseados: 12

📦 Materiais:
2 tubetes`,
  lista: `BDESK: 692108


✅ TÉCNICO:  Wesley Ferreira

✅AUXILIAR:


✅ CAUSA:  linha de o pipa

✅  TRATATIVA :
Foi lançado 150 mts d cb d 12 entre uma cto a outra e trocado o Splinter de 1x16
✅  LOCALIZACAO  :

Rua primavera 103
✅  MATERIAIS UTILIZADOS:
2 protetor de emenda
150 mts d cb d 12
6 alça
1 Splinter de 1x16
✅ CABO MANUSEADO: 12


✅ QUANTIDADE DE FUSÃO:
2

✅ OBS…`,
  semQuantidade: `✅  TÉCNICO: Victor Manoel

✅OS/BDESK 692337

✅  CAUSA FALHA: pragas urbanas

✅  TRATATIVA REALIZADA: troca de splinter

✅  LOCALIZACAO:

✅  MATERIAIS UTILIZADOS:
Tampa de cto
Splinter 1/16
1protetor de emenda

✅ TIPO DE CABO:12`,
};
const items = (text: string) => materialsByRules(parseClosingCard(text), MATERIAL_CATALOG).map((item) => `${item.quantity} ${item.material}`);

test('closing cards: every real format is a closing card (never an activation) with BDESK, technician and counts', () => {
  for (const [name, text] of Object.entries(cards)) {
    assert.equal(isClosingReport(text) || isMaterialsCard(text), true, `${name}: card de baixa`);
    assert.equal(isClosingReport(text), true, `${name}: o filtro de acionamentos trata como baixa`);
    assert.equal(analyzeOperationalMessage(text).eh_acionamento && !isClosingReport(text), false, `${name}: nao vira acionamento`);
  }
  const parsed = Object.fromEntries(Object.entries(cards).map(([name, text]) => [name, parseClosingCard(text)]));
  assert.deepEqual(Object.values(parsed).map((card) => card.bdesk), ['692453', '692291', '692481', '692414', '691574', '692108', '692337']);
  assert.deepEqual(Object.values(parsed).map((card) => card.technician), ['Wesley Ferreira', 'Marcelo Camargo e Marcos Antônio', 'Vitor Rafael', 'Adriano Jose / Victor Manoel', 'Lucas', 'Wesley Ferreira', 'Victor Manoel']);
  assert.deepEqual(Object.values(parsed).map((card) => [card.cableFibers, card.fusions]), [[12, 6], [12, 24], [12, 3], [72, 2], [12, 2], [12, 2], [12, null]]);
});

test('closing cards without AI: materials from the list, from the treatment when the list is empty, synonyms and counts', () => {
  assert.deepEqual(items(cards.wesley), ['100 CABO OPTICO TS AS80 12FO', '6 PROTETOR EMENDA TERMOCONTRATIL']);
  assert.deepEqual(items(cards.materiaisNaTratativa), ['250 CABO OPTICO TS AS80 12FO', '24 PROTETOR EMENDA TERMOCONTRATIL', '1 CT- 1X16 SC/APC']);
  assert.deepEqual(items(cards.resumoDaBaixa), ['3 PROTETOR EMENDA TERMOCONTRATIL', '1 SPLITTER BALANCEADO 1X16 SC APC']);
  assert.deepEqual(items(cards.bedsk), ['2 PROTETOR EMENDA TERMOCONTRATIL']);
  assert.deepEqual(items(cards.resumoCurto), ['2 PROTETOR EMENDA TERMOCONTRATIL']);
  assert.deepEqual(items(cards.lista), ['150 CABO OPTICO TS AS80 12FO', '2 PROTETOR EMENDA TERMOCONTRATIL', '6 ALCA PREFORMADA AS80 - 12FO 6,80 A 7,40MM', '1 SPLITTER BALANCEADO 1X16 SC APC']);
  assert.deepEqual(items(cards.semQuantidade), ['1 PROTETOR EMENDA TERMOCONTRATIL', '1 SPLITTER BALANCEADO 1X16 SC APC', '1 TAMPA PROTECAO CTO ISP PRESLEY DTC301']);
  const other = parseClosingCard('BDESK: 900102\nTÉCNICO: Juversino\nMATERIAIS UTILIZADOS: 150m cabo 36, 2 caixas de emenda LR, 4 alças, alcool\nCABO MANUSEADO: 36\nQUANTIDADE DE FUSÃO: 72');
  assert.deepEqual(materialsByRules(other, MATERIAL_CATALOG).map((item) => `${item.quantity} ${item.material}`), ['150 CABO OPTICO TS AS80 36FO', '72 PROTETOR EMENDA TERMOCONTRATIL', '2 CAIXA EMENDA OPTICA LR 36FO', '4 ALCA PREFORMADA AS80 18-36FO OPDE 1021 9,6 A 10,6MM', '1 ALCOOL ISOPROPILICO LT']);
  assert.deepEqual([quantityNumber('150 mts'), quantityNumber('1,5'), quantityNumber('-')], [150, 1.5, null]);
});
