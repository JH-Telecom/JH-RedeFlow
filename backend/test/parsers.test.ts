import assert from 'node:assert/strict';
import test from 'node:test';
import XLSX from 'xlsx';
import { parseImport } from '../src/imports/parser.js';
import { extractOperationalData, parseIncomingMessage } from '../src/integrations/wuzapi/client.js';
import { analyzeOperationalMessage, sanitizeAiAnalysis } from '../src/integrations/wuzapi/semantic.js';
import { clearManualOltRegion, consolidateNocAddresses, identifyAtreladas, resolveOltRegion, setManualOltRegion } from '../src/integrations/wuzapi/noc-consolidation.js';
import { listOltRegionMappings, saveOltRegionMappings } from '../src/store.js';

test('normalizes a nested WuzAPI message', () => {
  const result = parseIncomingMessage({
    event: {
      Info: { ID: 'msg-1', Chat: 'group-rede' },
      Message: { extendedTextMessage: { text: 'ORDEM: RF-10' } },
    },
  });

  assert.equal(result.id, 'msg-1');
  assert.equal(result.source, 'group-rede');
  assert.equal(result.message, 'ORDEM: RF-10');
});

test('normalizes the group id from a WuzAPI message key', () => {
  const result = parseIncomingMessage({
    event: {
      Info: { ID: 'msg-2' },
      key: { remoteJid: '120363422003961917@g.us' },
      Message: { conversation: 'ORDEM: RF-11' },
    },
  });

  assert.equal(result.chatId, '120363422003961917@g.us');
});

test('infers group messages from a group JID when IsGroup is omitted', () => {
  const result = parseIncomingMessage({
    type: 'MessageEvent',
    event: {
      Info: { ID: 'msg-inferred-group', Chat: '120363422003961917@g.us', Sender: '551199999999@s.whatsapp.net' },
      Message: { conversation: 'VALIDAR COM NOC ACESSO\nBDESK: 648969' },
    },
  });

  assert.equal(result.isGroup, true);
  assert.equal(result.message, 'VALIDAR COM NOC ACESSO\nBDESK: 648969');
});

test('normalizes sender, recipient, timestamp, message type and quoted text', () => {
  const result = parseIncomingMessage({
    event: {
      Info: { ID: 'msg-metadata', Chat: 'group-rede', Sender: '551199999999@s.whatsapp.net', To: 'bot@s.whatsapp.net', IsGroup: true, IsFromMe: false, Timestamp: '2026-09-21T14:03:00Z', PushName: 'Operador' },
      Message: { extendedTextMessage: { text: 'ACIONAMENTO FIELD', contextInfo: { quotedMessage: { conversation: 'mensagem anterior' } } } },
    },
  });

  assert.equal(result.from, '551199999999@s.whatsapp.net');
  assert.equal(result.to, 'bot@s.whatsapp.net');
  assert.equal(result.timestamp, '2026-09-21T14:03:00Z');
  assert.equal(result.senderName, 'Operador');
  assert.equal(result.quotedMessage, 'mensagem anterior');
  assert.equal(result.isFromMe, false);
});

test('extracts the operational text from an extended-text quoted message', () => {
  const result = parseIncomingMessage({
    type: 'Message',
    event: {
      Info: { ID: 'msg-quoted-activation', Chat: '120363422003961917@g.us', IsGroup: true, IsFromMe: false },
      Message: {
        extendedTextMessage: {
          text: 'Validado e encerrado',
          contextInfo: {
            quotedMessage: {
              extendedTextMessage: { text: 'VALIDAR COM NOC ACESSO\nBDESK: 648948\nOLT: VIP-SZN-SPO-OHW-01' },
            },
          },
        },
      },
    },
  });

  assert.equal(result.message, 'Validado e encerrado');
  assert.match(result.quotedMessage || '', /VALIDAR COM NOC ACESSO/);
});

test('analyzes the exact direct WuzAPI envelope from Render logs', () => {
  const result = parseIncomingMessage({
    event: {
      Info: {
        Chat: '120363422003961917@g.us',
        Sender: '230086028566614@lid',
        IsFromMe: false,
        IsGroup: true,
        ID: '3EB08D25A58373F2326496',
        Type: 'text',
        Timestamp: '2026-09-21T13:07:53-03:00',
      },
      Message: {
        conversation: 'VALIDAR COM NOC ACESSO\nOLT: VIP-SZN-SPO-OHW-01\nSLOT/PON: 02/13\nDATA/HORA DO EVENTO: 21/09/2026 10:21\nAFETADOS: 19\nBDESK: 648948\nTarefa Office Track: 602141494090102',
      },
    },
    type: 'Message',
  });

  assert.equal(result.eventType, 'Message');
  assert.equal(result.chatId, '120363422003961917@g.us');
  assert.equal(result.isGroup, true);
  assert.equal(analyzeOperationalMessage(result).eh_acionamento, true);
});

test('semantically analyzes NOC access data without confusing address, date or Office Track fields', () => {
  const result = analyzeOperationalMessage(`⚠️VALIDAR COM NOC ACESSO⚠️
- OLT: * VIP-SZN-SPO-OHW-01
- SLOT/PON: * 06/00, 05/14, 05/13
- Tipo de Falha: * -
- Data/Hora do Evento: * 21/09/2026 11:03
- Contrato(s) Exemplos:
NOME: REINALDO BATISTA FIALHO
CONTRATO: 4492580
- Afetados: * 132
- BDESK: * 648969
- Tarefa Office Track: 602117355170102
- Endereços:
CEP: 08411-570
RUA PARATI, 59 VILA MARILENA, SAO PAULO - SP

CEP: 08663-125
RUA EXPEDITO, 30 CASA 2, SUZANO - SP
- COPE REDE: NICOLLI`);

  assert.equal(result.eh_acionamento, true);
  assert.equal(result.tipo_card, 'ACESSO');
  assert.equal(result.olt, 'VIP-SZN-SPO-OHW-01');
  assert.deepEqual(result.slot_pon, ['06/00', '05/14', '05/13']);
  assert.equal(result.data_hora_evento, '21/09/2026 11:03');
  assert.equal(result.office_track, '602117355170102');
  assert.equal(result.contrato, '4492580');
  assert.equal(result.afetados, 132);
  assert.equal(result.localizacao?.length, 2);
  assert.equal(result.cope_rede, 'NICOLLI');
});

test('consolidates the supplied NOC addresses by recurring base, neighborhood and CEP', () => {
  const result = consolidateNocAddresses([
    'Nome: TERESINHA PEREIRA RAMOS | Contrato: 6910911.1\nCEP: 08452-540\nEndereço: RUA RUA CABO DAS TORMENTAS, 254 APARTAMENTO:53 / BLOCO:07 JARDIM LOURDES, SAO PAULO - SP\nComp/Ref: .',
    'Nome: JOSEANE SILVA BARRETO RODRIGUES | Contrato: 4463650.4\nCEP: 08452-540\nEndereço: RUA RUA CABO DAS TORMENTAS, 254 APARTAMENTO:31 / BLOCO:BL B JARDIM LOURDES, SAO PAULO - SP\nComp/Ref: NO CASO O CLIENTE INFORMA QUE LÁ É O NUMERO 70.',
    'Nome: RYAN CORREA SANTOS | Contrato: 6862472.1\nCEP: 08452-540\nEndereço: RUA CABO DAS TORMENTAS, 254 APARTAMENTO:41 BLOCO 2 / BLOCO:BL B JARDIM LOURDES, SAO PAULO - SP\nComp/Ref: NÃO INFORMADA',
    'Nome: BIANCA ALVES DOS SANTOS | Contrato: 4565221.3\nCEP: 08452-540\nEndereço: RUA DAS TORMENTAS, 254 FTTA - 0419 - COND. RESERVA DOM JOAO NERY I Nº-254 CD, BL_I-TERREO-GU2-FH01-P32-L5.2-R01-C09 BL, 33 JARDIM LOURDES, SAO PAULO - SP\nComp/Ref: N/A',
  ]);
  assert.equal(result.clientes.length, 4);
  assert.equal(result.enderecoPrincipal, 'RUA CABO DAS TORMENTAS, 254');
  assert.equal(result.bairroPrincipal, 'JARDIM LOURDES');
  assert.equal(result.cepPrincipal, '08452-540');
  assert.equal(result.clientes[1].contrato, '4463650.4');
  assert.match(result.clientes[1].complemento || '', /NUMERO 70/);
});

test('consolidates equal streets with different units and deterministic neighborhood rules', () => {
  const sameAddress = consolidateNocAddresses(['CEP: 01000-000\nEndereço: Rua X, 100 Apt 1, Bairro A, Sao Paulo - SP', 'CEP: 01000-000\nEndereço: Rua X, 100 Apt 2, Bairro A, Sao Paulo - SP', 'CEP: 01000-000\nEndereço: Rua X, 100 Apt 3, Bairro A, Sao Paulo - SP']);
  assert.equal(sameAddress.enderecoPrincipal, 'RUA X, 100');
  const neighborhoods = consolidateNocAddresses(['CEP: 01000-000\nEndereço: Rua X, 100, Bairro A, Sao Paulo - SP', 'CEP: 01000-000\nEndereço: Rua X, 100, Bairro A, Sao Paulo - SP', 'CEP: 01000-000\nEndereço: Rua X, 100, Bairro B, Sao Paulo - SP']);
  assert.equal(neighborhoods.bairroPrincipal, 'BAIRRO A');
  const tie = consolidateNocAddresses(['CEP: 01000-000\nEndereço: Rua X, 100, Bairro A, Sao Paulo - SP', 'CEP: 01000-000\nEndereço: Rua Y, 200, Bairro B, Sao Paulo - SP']);
  assert.equal(tie.bairroPrincipal, 'BAIRRO A');
  const incomplete = consolidateNocAddresses(['CEP: 01000-000\nEndereço: Rua X, 100, Bairro A, Sao Paulo - SP', 'Nome: Sem endereco']);
  assert.equal(incomplete.enderecoPrincipal, 'RUA X, 100');
});

test('consolidates NOC addresses with numbered street names and underscore placeholders', () => {
  const result = consolidateNocAddresses([
    'Nome: PAULINA CARVALHO NASCIMENTO | Contrato: 4476867.3\nCEP: 08473-690\nEndereço: RUA 3 IRMAOS, 47 . FU VILA IOLANDA II, SAO PAULO - SP\nComp/Ref: N/A',
    'Nome: MARIA EDUARDA FREITAS PENA | Contrato: 4742329.3\nCEP: 08473-690\nEndereço: RUA TRÊS IRMÃOS, 34 CASA:34 VILA IOLANDA II, SAO PAULO - SP\nComp/Ref: EM CIMA DA PIZZARIA',
    'Nome: LUZILENE SILVA CAROLINO | Contrato: 4497056.2\nCEP: 08473-690\nEndereço: RUA 3 IRMAOS, 9 NAO_INFORMADO VILA IOLANDA II, SAO PAULO - SP\nComp/Ref: N/A',
    'Nome: ADAIR DOS SANTOS LENZ | Contrato: 4457992.3\nCEP: 08473-690\nEndereço: RUA 3 IRMAOS, 12 NAO_INFORMADO VILA IOLANDA II, SAO PAULO - SP\nComp/Ref: N/A',
    'Nome: CARINA APARECIDA ALVES BATISTA | Contrato: 4495682.2\nCEP: 08473-690\nEndereço: RUA 3 IRMAOS, 14 TRAVESSA DA INACIO MONTEIRO VILA IOLANDA II, SAO PAULO - SP\nComp/Ref: N/A',
  ]);

  assert.equal(result.enderecoPrincipal, 'RUA 3 IRMAOS, 47');
  assert.equal(result.bairroPrincipal, 'VILA IOLANDA II');
  assert.deepEqual(result.clientes.map((client) => client.bairro), Array(5).fill('VILA IOLANDA II'));
});

test('parses NOC address blocks that start with contract and customer before CEP', () => {
  const analysis = analyzeOperationalMessage(`⚠️VALIDAR COM NOC ACESSO⚠️
- OLT: * VIP-CQT-SPO-OHW-01
- SLOT/PON: * 05/10
- Tipo de Falha: * Parcial
- Data/Hora do Evento: * 29/09/2026 10:47
- Contrato(s) Exemplo(s): * 4434699 | 6122077 | 4515016 | 4503780 | 6527402
- Afetados: * 10
- BDESK: * 653091
- Tarefa Office Track: 602159272440102
- Técnico Rede: JH TELECOM
- Endereços:
4434699 MARIA DE FATIMA BENICIO BRAGA ARAUJO
CEP: 08.343-200
RUA LA VIOLETEIRA, 122 CASA 1 JARDIM DA CONQUISTA, SAO PAULO - SP

6122077 MARIA LUCINEIDE BEZERRA DA SILVA
CEP: 08.343-200
TRAVESSA LA VIOLETEIRA, 145 JARDIM DA CONQUISTA ZONA LESTE, SAO PAULO - SP

4515016 ANDRÉIA SANTOS DA SILVA
CEP: 08.343-200
RUA LA VIOLETEIRA, 112 NAO_INFORMADO JARDIM DA CONQUISTA, SAO PAULO - SP

4503780 HIAGO VINICIUS MARCONDES PINTO
CEP: 08.343-200
RUA LA VIOLETEIRA, 98 NAO_INFORMADO JARDIM DA CONQUISTA, SAO PAULO - SP

6527402 MAIARA DA SILVA MOURA
CEP: 08.343-200
TRAVESSA LA VIOLETEIRA, 96 JARDIM DA CONQUISTA ZONA LESTE, SAO PAULO - SP

- COPE REDE: paloma.tostes@alloha.com`);

  assert.equal(analysis.localizacao?.length, 5);
  assert.equal(analysis.endereco_principal, 'RUA LA VIOLETEIRA, 122');
  assert.equal(analysis.bairro_principal, 'JARDIM DA CONQUISTA');
  assert.equal(analysis.clientes_afetados?.length, 5);
});

test('normalizes FIELD addresses with CLT prefix and duplicated street type', () => {
  const analysis = analyzeOperationalMessage(`⚠️VALIDAR COM NOC ACESSO⚠️
- OLT: * VIP-GRU-3-SPO-ONK-02
- SLOT/PON: * SLOT:5|PON:7
- Tipo de Falha: * Caixa atenuada
- BDESK: * 12515882
- Endereço: CLT_RUA RUA LISBOA, 76 PARQUE CONTINENTAL II, GUARULHOS - SP`);

  assert.equal(analysis.endereco_principal, 'RUA LISBOA, 76');
  assert.equal(analysis.bairro_principal, 'PARQUE CONTINENTAL II');
});

test('deduplicates repeated street types in NOC addresses', () => {
  const cases = [
    ['RUA RUA LISBOA, 76 PARQUE CONTINENTAL II, GUARULHOS - SP', 'RUA LISBOA, 76'],
    ['AVENIDA AVENIDA CENTRAL, 10 CENTRO, GUARULHOS - SP', 'AVENIDA CENTRAL, 10'],
    ['TRAVESSA TRAVESSA DAS FLORES, 20 VILA NOVA, GUARULHOS - SP', 'TRAVESSA DAS FLORES, 20'],
  ];

  for (const [rawAddress, expectedAddress] of cases) {
    const analysis = analyzeOperationalMessage(`⚠️VALIDAR COM NOC ACESSO⚠️\n- OLT: * VIP-TESTE-01\n- Endereços:\n${rawAddress}`);
    assert.equal(analysis.endereco_principal, expectedAddress);
  }
});

test('does not include an apartment block letter in the NOC neighborhood', () => {
  const analysis = analyzeOperationalMessage(`⚠️VALIDAR COM NOC ACESSO⚠️
- OLT: * VIP-SRF-SPO-OHW-01
- SLOT/PON: * 02/14
- Tipo de Falha: * Parcial
- BDESK: * 653068
- Tarefa Office Track: 602144565080102
- Endereços:
Nome: WESLEY PATRICK PASSOS DE ANDRADE SILVA | Contrato: 4478053.2
CEP: 08310-560
RUA LEONICE ALVES RODRIGUES, 733 A PARQUE SAO RAFAEL, SAO PAULO - SP
------------------------------

Nome: CAIO SILVA ALENCAR | Contrato: 6778174.1
CEP: 08310-550
RUA RUA RUI DE AVEIRO, 16 CASA:0 PARQUE SAO RAFAEL, SAO PAULO - SP
------------------------------

Nome: LADJANE DE SOUZA NASCIMENTO | Contrato: 4579854.2
CEP: 08310-550
RUA RUI DE AVEIRO, 5 B CS PARQUE SAO RAFAEL, SAO PAULO - SP
- COPE REDE: kaua.silva@alloha.com`);

  assert.equal(analysis.bairro_principal, 'PARQUE SAO RAFAEL');
  assert.deepEqual(analysis.clientes_afetados?.map((client) => client.bairro), Array(3).fill('PARQUE SAO RAFAEL'));
});

test('identifies atreladas through technical identifiers and matching consolidated location', () => {
  const current = { olt: 'OLT-01', placa_pon: '06', slot_pon: ['00'], bdesk: null, office_track: 'OS-10', contrato: null, endereco_principal: 'RUA X, 100', bairro_principal: 'BAIRRO A' } as const;
  const ids = identifyAtreladas(current, [{ id: 'activation-1', analysis: { ...current, raw_text: '', eh_acionamento: true, tipo_registro: null, tipo_card: null, categoria: null, origem: null, prioridade: null, tecnico: null, auxiliar: null, telefone: null, bdesk: null, ticket: null, office_track: 'OS-10', os_ot: null, os_casa_cliente: null, contrato: null, sn: null, olt: 'OLT-01', slot_pon: ['00'], placa_pon: '06', tipo_falha: null, motivo: null, afetados: null, data_hora_evento: null, tratativa_realizada: null, localizacao: null, id_cto: null, loc_cto: null, materiais_utilizados: null, tecnico_rede: null, cope_rede: null, observacoes: null } }]);
  assert.deepEqual(ids, ['activation-1']);
});

test('removes placeholder neighborhood text and keeps the most recurrent valid neighborhood', () => {
  const result = consolidateNocAddresses([
    'CEP: 01000-000\nEndereço: Rua X, 100, NÃO INFORMADO COLOMBIA, Sao Paulo - SP',
    'CEP: 01000-000\nEndereço: Rua Y, 200, COLOMBIA, Sao Paulo - SP',
    'CEP: 01000-000\nEndereço: Rua Z, 300, COLOMBIA, Sao Paulo - SP',
    'CEP: 01000-000\nEndereço: Rua A, 400, JARDIM XYZ, Sao Paulo - SP',
  ]);
  assert.equal(result.bairroPrincipal, 'COLOMBIA');
});

test('ignores NOC address placeholders after the city and keeps the most recurring neighborhood', () => {
  const analysis = analyzeOperationalMessage(`⚠️VALIDAR COM NOC ACESSO⚠️
- OLT: * VIP-GRU-1-SPO-ONK-03
- SLOT/PON: * 08/09
- Tipo de Falha: * Total
- Data/Hora do Evento: * 29/09/2026 09:35
- Contrato(s) Exemplo(s): * CONTRATO 4547751 | CONTRATO 6669285 | CONTRATO 4659404 | CONTRATO 5539889 | CONTRATO 6736602
- Afetados: * 23
- BDESK: * 653021
- Tarefa Office Track: 602051221710102
- Endereços:
CEP: 07252-312
RUA DO CAMINHO VELHO, 525 , BLOCOS 2, APARTAMENTO 202 JARDIM NOVA CIDADE, GUARULHOS - SP
N/A

CEP: 07252-312
ESTRADA DO CAMINHO VELHO, 525 APARTAMENTO:106 / BLOCO:BL 2A JARDIM NOVA CIDADE, GUARULHOS - SP
NÃO INFORMADA

CEP: 07252-312
RUA DO CAMINHO VELHO, 525 FTTA - 0009 - COND. SANTA MONICA PARQUE CD 1 BL 407 AP JARDIM NOVA CIDADE, GUARULHOS - SP
N/A

CEP: 07252-312
ESTRADA DO CAMINHO VELHO, 525 APARTAMENTO:303 / BLOCO:BL 3B JARDIM NOVA CIDADE, GUARULHOS - SP
NÃO INFORMADA

CEP: 07252-312
ESTRADA DO CAMINHO VELHO, 525 APARTAMENTO:507 / BLOCO:BL 2B JARDIM NOVA CIDADE, GUARULHOS - SP
EM FRENTE A GARAGEM DO TERMINAL PIMENTASA
- COPE REDE: NICOLLI`);

  assert.equal(analysis.endereco_principal, 'ESTRADA DO CAMINHO VELHO, 525');
  assert.equal(analysis.bairro_principal, 'JARDIM NOVA CIDADE');
  assert.deepEqual(analysis.clientes_afetados?.map((client) => client.bairro), Array(5).fill('JARDIM NOVA CIDADE'));
});

test('resolves the OLT region from the default table with manual override priority', () => {
  const defaultResolution = resolveOltRegion('VIP-ITA-SPO-OHW-01');
  assert.equal(defaultResolution.region, 'ITAIM PAULISTA');
  assert.equal(defaultResolution.source, 'default');

  setManualOltRegion('VIP-ITA-SPO-OHW-01', 'REGIAO TESTE');
  assert.equal(resolveOltRegion('VIP-ITA-SPO-OHW-01').region, 'REGIAO TESTE');
  assert.equal(resolveOltRegion('VIP-ITA-SPO-OHW-01').source, 'manual');

  clearManualOltRegion('VIP-ITA-SPO-OHW-01');
  assert.equal(resolveOltRegion('VIP-ITA-SPO-OHW-01').region, 'ITAIM PAULISTA');
});

test('settings can override a default OLT region and add a custom OLT', async () => {
  const original = await listOltRegionMappings();
  try {
    const updated = original.map(({ olt, region }) => ({ olt, region: olt === 'VIP-ITA-SPO-OHW-01' ? 'GUARULHOS 1' : region }));
    updated.push({ olt: 'CUSTOM-OLT-01', region: 'MOGI 1' });
    const saved = await saveOltRegionMappings(updated);

    assert.equal(resolveOltRegion('VIP-ITA-SPO-OHW-01').region, 'GUARULHOS 1');
    assert.equal(resolveOltRegion('CUSTOM-OLT-01').region, 'MOGI 1');
    assert.ok(saved.some((mapping) => mapping.olt === 'VIP-ITA-SPO-OHW-01' && mapping.defaultRegion === 'ITAIM PAULISTA'));
    assert.ok(saved.some((mapping) => mapping.olt === 'CUSTOM-OLT-01' && !mapping.defaultRegion));
  } finally {
    await saveOltRegionMappings(original.map(({ olt, region }) => ({ olt, region })));
  }
});

test('does not classify ordinary group conversation as an activation', () => {
  assert.equal(analyzeOperationalMessage('Bom dia, equipe. Reuniao as 14h.').eh_acionamento, false);
});

// 01/12/2026: mensagens reais do grupo que viraram card so por citar "field"/"NOC" (algumas foram aceitas).
test('group chat that only mentions field/NOC/BDESK is not a card; short real cards with 2 labeled fields still are', () => {
  for (const chat of [
    'Tem um field de ontem!',
    'Válida o field prfv @53369750212724',
    '*Geisiane Palombo - COP Redes* feito, FIELDs cancelados',
    'Essa não é o field que o Robson tá tratando???',
    'Só validar com noc e enviar a baixa',
    'esse BDESK-612141565170102 de diadema esta em rota com o JUVERCINO , porem o francinaldo informou aqui que estava atuando pelo Field',
    'bom dia ! devido a chuva de ontem , iniciamos a sexta com 4 pendencias da data anterior.\nBDESK-611218490080102 ( ferraz ).\nField 12697491 ( ferraz ).',
    'Referente a minha OS Field Rede se encontra ok\nNecessário técnico casa cliente no local para efetuar troca dos cabo drop',
  ]) assert.equal(analyzeOperationalMessage(chat).eh_acionamento, false, chat);
  for (const card of [
    'MANUTENÇÃO EMERGENCIAL OLT: VIP-SZN-SPO-OHW-02 SLOT:4 PON:0 Bairro: Jundiapeba Cidade: mogi das cruzes Afetados: 128 Aviso criado com sucesso! (231760)',
    '- OLT: VIP-GRU-4-SPO-ONK-01\n- PLACA/PON: SLOT: 2 PON: 9',
    '### Registro Corretiva ###\nOFS: ATRIX-438017\nCidade: FERRAZ DE VASCONCELOS - SP\nMotivo abertura: ATENUADO',
    '⚠️VALIDAR COM NOC TX⚠️\n⚠️ACIONAMENTO DE EVENTO BACKBONE ⚠️\n- *TICKET:* 674758 » SP::RUP::SAO_PAULO_GZ2<>SAO_PAULO_GZ1::METRO::VIP\n- *ABERTO EM:* 05/11/2026 16:56:14\n- *TIPO:* RUPTURA',
  ]) assert.equal(analyzeOperationalMessage(card).eh_acionamento, true, card);
});

test('normalizes WuzAPI event string with message data envelope', () => {
  const result = parseIncomingMessage({
    event: 'Message',
    data: {
      Info: {
        ID: 'msg-envelope',
        Chat: '120363422003961917@g.us',
        Sender: '551199999999@s.whatsapp.net',
        IsGroup: true,
      },
      Message: { conversation: 'ORDEM: RF-ENVELOPE' },
    },
  });

  assert.equal(result.eventType, 'Message');
  assert.equal(result.id, 'msg-envelope');
  assert.equal(result.chatId, '120363422003961917@g.us');
  assert.equal(result.sender, '551199999999@s.whatsapp.net');
  assert.equal(result.isGroup, true);
  assert.equal(result.message, 'ORDEM: RF-ENVELOPE');
});

test('extracts operational fields from an activation message', () => {
  const result = extractOperationalData(
    'NOC TX\nORDEM: RF-10\nBDESK: BD-20\nMOTIVO: perda de sinal\nOLT: OLT-01\nSLOT/PON: 3/7',
  );

  assert.equal(result.orderNumber, 'RF-10');
  assert.equal(result.bdesk, 'BD-20');
  assert.equal(result.type, 'NOC TX');
  assert.equal(result.reason, 'perda de sinal');
  assert.equal(result.olt, 'OLT-01');
  assert.equal(result.slotPon, '3/7');
});

test('extracts the real formatted NOC activation payload', () => {
  const result = extractOperationalData(`⚠️VALIDAR COM NOC ACESSO⚠️

- OLT: * VIP-GRU-2-SPO-ONK-02
- SLOT/PON: * 04/13
- Tipo de Falha: * Total
- Data/Hora do Evento: * 18/09/2026 09:48
- Contrato(s) Exemplo(s): * SLOT/PON: 04/13
- Afetados: * 15
- BDESK: * 647460
- Tarefa Office Track: 601111496220102
- Técnico Rede: JH TELECOM
- Endereços:
Nome: JONATHAN ALVES GOES | Contrato: 4554909.2
CEP: 07162-480
Endereço: RUA CANTO DO BURITI, 48 2 CS CIDADE SOBERANA, GUARULHOS - SP
------------------------------
- COPE REDE: kaua.silva@alloha.com`);

  assert.equal(result.orderNumber, '601111496220102');
  assert.equal(result.officeTrack, '601111496220102');
  assert.equal(result.bdesk, '647460');
  assert.equal(result.type, 'NOC ACESSO');
  assert.equal(result.reason, 'Total');
  assert.equal(result.olt, 'VIP-GRU-2-SPO-ONK-02');
  assert.equal(result.slotPon, '04/13');
  assert.equal(result.affectedCount, '15');
  assert.equal(result.technician, 'JH TELECOM');
  assert.equal(result.cope, 'kaua.silva@alloha.com');
  assert.match(result.addresses, /JONATHAN ALVES GOES/);
});

test('extracts a FIELD activation payload', () => {
  const result = extractOperationalData(`⚠️ACIONAMENTO FIELD⚠️

INFO CASA CLIENTE
- TÉCNICO: MARCOS VINICIUS SERRA ANDRADE
- TELEFONE: +5585991527230
- MOTIVO: CAIXA ATENUADA
- O.S. CASA CLIENTE: 12472057
- CONTRATO: 6478782

INFO GERÊNCIA
- S/N: ALCLFC202C48
- OLT: VIP-MG2-ALT-ONK-01
- PLACA/PON: SLOT: 3 | PON: 15

INFO REDE EXTERNA
- ID/CTO: -
- LOC CTO: https://maps.app.goo.gl/bfJ1jCMfP8DYytnC7
- AFETAÇÃO: 2
- OS OT: 12473446
- TÉCNICO REDE: 0`);

  assert.equal(result.type, 'ACIONAMENTO FIELD');
  assert.equal(result.customerOrder, '12472057');
  assert.equal(result.officeTrack, '12473446');
  assert.equal(result.orderNumber, '12473446');
  assert.equal(result.reason, 'CAIXA ATENUADA');
  assert.equal(result.slotPon, '3 / 15');
  assert.equal(result.affectedCount, '2');
  assert.equal(result.phone, '+5585991527230');
  assert.equal(result.ctoLocation, 'https://maps.app.goo.gl/bfJ1jCMfP8DYytnC7');
});

test('extracts a backbone NOC TX activation payload', () => {
  const result = extractOperationalData(`⚠️VALIDAR COM NOC TX⚠️
⚠️ACIONAMENTO DE EVENTO BACKBONE ⚠️
- TICKET: 647361 » SP::RUP::SAO_PAULO_SPN<>COTIA_SPN::DWDM::ALLOHA
- ABERTO EM: 18/09/2026 06:15:00
- TIPO: RUPTURA
- OBSERVAÇÕES: TRECHO DOWN DWDM
- OfficeTrack: 601014419540102
- Técnico Rede: JH TELECOM REDES`);

  assert.equal(result.type, 'NOC TX');
  assert.equal(result.ticket, '647361 » SP::RUP::SAO_PAULO_SPN<>COTIA_SPN::DWDM::ALLOHA');
  assert.equal(result.officeTrack, '601014419540102');
  assert.equal(result.orderNumber, '601014419540102');
  assert.equal(result.reason, 'RUPTURA');
  assert.equal(result.observations, 'TRECHO DOWN DWDM');
  assert.equal(result.openedAt, '18/09/2026 06:15:00');
});

test('parses CSV rows and reports empty files', () => {
  const workbook = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet([
    ['ORDEM', 'STATUS'],
    ['RF-10', 'Aberto'],
  ]);
  XLSX.utils.book_append_sheet(workbook, sheet, 'BASE');
  const content = XLSX.write(workbook, { type: 'base64', bookType: 'csv' });
  const parsed = parseImport('base.csv', content);

  assert.equal(parsed.fileType, 'csv');
  assert.equal(parsed.sheetName, 'Sheet1');
  assert.deepEqual(parsed.columns, ['ORDEM', 'STATUS']);
  assert.deepEqual(parsed.rows, [{ ORDEM: 'RF-10', STATUS: 'Aberto' }]);
  assert.deepEqual(parsed.errors, []);

  const empty = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(empty, XLSX.utils.aoa_to_sheet([]), 'EMPTY');
  const emptyContent = XLSX.write(empty, { type: 'base64', bookType: 'csv' });
  assert.deepEqual(parseImport('empty.csv', emptyContent).errors, ['A planilha nao possui linhas de dados.']);
});

test('CSV keeps accented headers and Brazilian dates exactly as written', () => {
  const csv = 'Ordem de Serviço,Data,Fim,Endereço\n"RF-10","03/11/26","14:30","Rua São João, 10"\n';
  for (const content of [Buffer.from(csv, 'utf8'), Buffer.from(`﻿${csv}`, 'utf8'), Buffer.from(csv, 'latin1')]) {
    const parsed = parseImport('ofs.csv', content.toString('base64'));
    assert.deepEqual(parsed.columns, ['Ordem de Serviço', 'Data', 'Fim', 'Endereço']);
    assert.deepEqual(parsed.rows, [{ 'Ordem de Serviço': 'RF-10', Data: '03/11/26', Fim: '14:30', Endereço: 'Rua São João, 10' }]);
  }
});

test('AI card answer with numbers does not break activation registration', () => {
  const card = '⚠️ACIONAMENTO FIELD⚠️\n\nINFO CASA CLIENTE\n\n- TÉCNICO: JOAO TESTE\n\n- MOTIVO: CAIXA ATENUADA\n\n- O.S. CASA CLIENTE: 12719813\n\n- CONTRATO: 6953236\n\nINFO GERÊNCIA\n\n- OLT: VIP-ITA-SPO-OHW-01\n\n- PLACA/PON: SLOT: 6 PON: 12\n\nINFO REDE EXTERNA\n\n- AFETAÇÃO: 2\n\n- OS OT: 12721727';
  const fallback = analyzeOperationalMessage({ text: card } as never);
  const clean = sanitizeAiAnalysis({ eh_acionamento: true, contrato: 6953236, os_ot: 12721727, office_track: 12721727, slot_pon: [6, 12], afetados: '2', olt: { x: 1 }, inventado: 'x', raw_text: 'y' }, fallback);
  assert.equal(clean.contrato, '6953236');
  assert.equal(clean.os_ot, '12721727');
  assert.deepEqual(clean.slot_pon, ['6', '12']);
  assert.equal(clean.afetados, 2);
  assert.equal('olt' in clean, false);
  assert.equal('inventado' in clean, false);
  assert.equal('raw_text' in clean, false);
  const merged = { ...fallback, ...clean };
  assert.doesNotThrow(() => identifyAtreladas(merged, [{ id: 'a', analysis: { ...merged, contrato: 6953236 as unknown as string } }]));
});
