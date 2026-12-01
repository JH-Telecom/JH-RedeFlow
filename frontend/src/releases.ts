// Novidades do sistema (modal "O que há de novo" e Meu perfil > Novidades).
// Para anunciar algo novo: acrescente uma versao NO TOPO da lista, com id novo (data AAAA-MM-DD; se sair mais de uma
// no mesmo dia, AAAA-MM-DD-2). Cada login ve o modal uma vez por versao.
// permission: so aparece para quem tem a permissao (ex.: "settings.view"). Sem permission, aparece para todos.

export type ReleaseIcon = "sparkles" | "bell" | "list" | "chrome" | "database" | "whatsapp" | "chart" | "user" | "shield" | "wrench" | "map";
export type ReleaseItem = { icon: ReleaseIcon; title: string; text: string; tag?: "Novo" | "Melhoria" | "Correção"; permission?: string };
export type Release = { id: string; label: string; items: ReleaseItem[] };

export const RELEASES: Release[] = [
  {
    id: "2026-12-01",
    label: "01/12",
    items: [
      { icon: "list", tag: "Novo", title: "Consumo de materiais", text: "A aba CONSUMO REDE EXTERNA da planilha de materiais agora fica no sistema (Operação > Consumo de materiais): lance o que cada técnico usou em cada ordem, filtre e exporte em Excel.", permission: "calls.view" },
      { icon: "list", tag: "Novo", title: "Pausar chamado", text: "Nas filas, o botão Pausar (abaixo do tempo) para o relógio de prazo do chamado com um motivo: curto circuito, aguardando cliente, NOC/Giga, material ou clima. Retomar volta a contar. Relatórios, TME e IGP continuam com o tempo cheio.", permission: "calls.edit" },
    ],
  },
  {
    id: "2026-11-27",
    label: "27/11",
    items: [
      { icon: "user", tag: "Novo", title: "Crie o seu tema", text: "Em Meu perfil > Tema > Temas da equipe, escolha a cor de destaque, a da lateral e o fundo, e veja o sistema mudando na hora. O tema já fica disponível para toda a equipe usar, sem precisar publicar." },
      { icon: "chart", tag: "Novo", title: "Acompanhamento da IA", text: "Em Administração, veja se o Jota H está respondendo, quem usa, onde erra, e ensine regras que valem na próxima pergunta.", permission: "settings.manage" },
    ],
  },
  {
    id: "2026-11-18",
    label: "18/11",
    items: [
      { icon: "sparkles", tag: "Melhoria", title: "Sistema mais rápido para abrir", text: "Cada tela agora baixa só quando você abre a aba, e enquanto carrega aparece o formato da tela no lugar de \"Carregando...\"." },
      { icon: "list", tag: "Novo", title: "Anel de prazo na fila", text: "Nos chamados abertos e em atendimento, o anel enche até o limite do prazo e avisa quanto falta (\"Faltam 40min\", \"Outlier em 2h\")." },
      { icon: "user", tag: "Melhoria", title: "Fila mais fácil no celular", text: "No celular, a ordem e o prazo ficam lado a lado no topo de cada cartão, e o status e a observação ocupam a largura toda." },
      { icon: "chart", tag: "Novo", title: "Linha do dia dos técnicos", text: "Em Carga dos técnicos, uma faixa por técnico mostra os chamados de hoje, do início à conclusão ou até agora, e quem está livre." },
      { icon: "bell", tag: "Novo", title: "Aviso de chamado aberto por outra pessoa", text: "No detalhe do chamado aparece quem mais está com ele aberto ou editando, e um aviso para recarregar se alguém salvou antes de você." },
      { icon: "wrench", tag: "Novo", title: "Resumo da madrugada", text: "No Roteirizador, o resumo da última madrugada: quantos chamados foram aceitos, enviados ao técnico no OFS e quais deram erro.", permission: "imports.view" },
    ],
  },
  {
    id: "2026-11-12",
    label: "12/11",
    items: [
      { icon: "list", tag: "Melhoria", title: "Links (NOC TX) com prazo de 15 dias", text: "Chamados NOC TX (Links) agora têm prazo de 15 dias: não aparecem mais como fora do prazo ou outlier depois de 6h na fila, no Modo TV, nos avisos e nos relatórios. Os demais tipos continuam com 6h." },
      { icon: "chart", tag: "Novo", title: "Pontuação IGP e planilha da Giga", text: "Em Indicadores › Pontuação IGP: importe o \"JH (NN).xlsx\" da Giga e veja a pontuação do IGP ACESSO com as mesmas regras dela (pontos, faixa e bonificação), a evolução e a conciliação (ordens só na Giga, só no sistema e com fechamento diferente). O IGP passa a usar o cluster e o fechamento oficiais da Giga.", permission: "dashboard.view" },
      { icon: "wrench", tag: "Correção", title: "Horário de fim dos chamados", text: "Fim depois da meia-noite não volta mais um dia, e a coleta do OFS volta a corrigir o horário de fim dos chamados em que alguém só mudou o status.", permission: "dashboard.view" },
      { icon: "chart", tag: "Melhoria", title: "IGP igual à Giga", text: "O IGP conta Acesso (NOC ACESSO e Acionamento FIELD) e Backbone (NOC TX) como a Giga conta, com a regra de 6h/9h. O prazo de 15 dias dos Links vale na fila e nos avisos.", permission: "dashboard.view" },
      { icon: "list", tag: "Novo", title: "Fila Sem região", text: "Em Operação › Sem região ficam os chamados com a região \"Não informada\". Escolha a região e salve (vale até para chamado encerrado). Dá para corrigir de uma vez todos os chamados da mesma OLT.", permission: "calls.view" },
      { icon: "user", tag: "Melhoria", title: "Status do dia dos técnicos", text: "Em Técnicos, a coluna Status agora tem os status da escala (Ativo, Folga, Falta, Ativar às 13:00, Interjornada, Atestado, Vindo na base, Ativar às 22:00, Saiu de rota, Frota, Férias) e há uma coluna Obs. Filtre por Ativo e use \"Copiar imagem\" para mandar a atualização no WhatsApp.", permission: "technicians.view" },
      { icon: "sparkles", tag: "Novo", title: "Jota H, o assistente de dados", text: "Clique no robô no canto inferior direito, em qualquer tela, e pergunte em português (\"quantos chamados entraram hoje por região?\"). Ele responde com a tabela, direto do banco e só leitura. A IA só recebe a sua pergunta, nunca os dados. Dá para avaliar cada resposta com 👍 ou 👎.", permission: "dashboard.view" },
      { icon: "chrome", tag: "Novo", title: "Roteirizador da madrugada", text: "Das 00h às 06h, a extensão do computador da coleta move no OFS os chamados sem técnico para o técnico de plantão da região. Escala, liga/desliga, modo teste e o que o robô fez ficam em Administração › Roteirizador. Precisa da extensão 1.10.0.", permission: "imports.view" },
    ],
  },
  {
    id: "2026-11-11",
    label: "11/11",
    items: [
      { icon: "whatsapp", tag: "Melhoria", title: "Identificador do WhatsApp: liga e desliga livre", text: "Na extensão 1.9.5, qualquer pessoa liga e desliga o identificador (*Cargo - Nome:*) no popup, e vale na hora. Nome, cargo e onde continuam só para o Administrador. Atualize a extensão em Configurações." },
      { icon: "list", tag: "Melhoria", title: "Menu com animação", text: "As seções do menu lateral (Operação, Indicadores...) agora abrem e fecham com um efeito suave." },
      { icon: "bell", tag: "Melhoria", title: "Notificações melhores", text: "O ponto vermelho do sino some depois que você abre e só volta com algo novo (tem também \"Marcar tudo como lido\"). E dá para receber os avisos no Windows: no sino, \"Ativar avisos no navegador\" (funciona com o sistema aberto, mesmo minimizado)." },
      { icon: "bell", tag: "Novo", title: "Histórico de acionamentos recusados", text: "Em Acionamentos, aba Recusados: os últimos 100 com quem recusou, quando e o motivo. Recusou por engano? \"Aceitar mesmo assim\" cria o chamado e deixa uma observação contando a recusa.", permission: "activations.view" },
      { icon: "sparkles", tag: "Melhoria", title: "Pesquisa melhorada", text: "A pesquisa da fila acha por quase tudo do chamado (status do OFS, PON, apoio, observações...) e aceita várias palavras em qualquer ordem. E toda lista suspensa do sistema (técnico, status, região...) agora tem um campo Pesquisar." },
      { icon: "shield", tag: "Novo", title: "Status do sistema", text: "Página que mostra se o servidor, o banco, a coleta do OFS, o WhatsApp e o backup estão funcionando. Abre sem login (link no rodapé e em Administração), então dá para conferir mesmo quando o login não entra." },
      { icon: "sparkles", tag: "Novo", title: "Chaves dos POPs", text: "Nova tela em Administração: quem está com cada chave de POP e desde quando, com foto da pessoa tirada na retirada e o histórico de retiradas e devoluções. Já começa com a situação da planilha." },
      { icon: "sparkles", tag: "Novo", title: "Atalhos: Esc volta e Enter salva", text: "Esc volta para a tela anterior (do chamado para a fila) e fecha janelas. Enter salva: nos campos do chamado e nas observações (Shift+Enter quebra a linha). Se houver algo não salvo, o sistema pergunta antes de sair." },
      { icon: "user", tag: "Melhoria", title: "Técnico do OFS prevalece", text: "Se o técnico do chamado for diferente do Recurso do OFS, a coleta troca pelo do OFS. Balde do OFS (CLUSTER_) e chamado encerrado não são alterados." },
      { icon: "chart", tag: "Novo", title: "Visão dos supervisores", text: "Nova tela em Indicadores: entrantes do mês e da semana (GIGA+ incluído), média por dia, TME, entrantes por região, por horário e por dia, com filtros de período, região e tipo." },
      { icon: "user", tag: "Melhoria", title: "Supervisor vê todos os chamados", text: "Enquanto os técnicos não são divididos entre os supervisores, o supervisor vê todos os chamados, não só os da própria equipe." },
      { icon: "user", tag: "Novo", title: "Técnico de apoio", text: "No detalhe do chamado tem o campo Técnico de apoio (opcional). Quando preenchido, a fila mostra \"Apoio: Nome\" embaixo do técnico, no lugar do supervisor." },
      { icon: "database", tag: "Novo", title: "Backup diário do banco no Google Drive", text: "Todo dia às 03:00 o sistema guarda uma cópia de todas as tabelas no Google Drive, por 90 dias. Configure em Configurações > Backup do banco.", permission: "settings.manage" },
      { icon: "whatsapp", tag: "Correção", title: "Menção (@) com o identificador", text: "Na extensão 1.9.4, mensagem que marca alguém com @ continua marcando depois que o *Cargo - Nome:* entra na frente, e um Enter só já envia. Atualize a extensão em Configurações e recarregue o WhatsApp Web." },
      { icon: "bell", tag: "Melhoria", title: "Sem acionamento repetido", text: "Card com a mesma OS de um chamado que já existe não vira acionamento de novo (o mesmo BDESK pode ser outro chamado e entra normalmente). E dois aceites ao mesmo tempo não criam mais dois chamados.", permission: "activations.view" },
      { icon: "wrench", tag: "Correção", title: "Ordem dos cards de backbone com \"OfficeTrack/OS\"", text: "Cards de backbone que trazem a ordem como \"OfficeTrack/OS:\" agora têm a ordem reconhecida, em vez de usar o número do ticket." },
    ],
  },
  {
    id: "2026-11-10",
    label: "10/11",
    items: [
      { icon: "bell", tag: "Novo", title: "Aviso de acionamento no canto da tela", text: "Acionamento novo aparece no canto inferior direito com os botões Aceitar e Recusar, sem precisar sair da tela em que você está.", permission: "activations.view" },
      { icon: "list", tag: "Melhoria", title: "Selos embaixo da ordem", text: "Risco de estourar o prazo, atrelada e reincidente agora ficam numa linha própria, logo abaixo do número da ordem na fila." },
      { icon: "wrench", tag: "Correção", title: "Regra do atrelado", text: "Um chamado só vira atrelado quando o outro ainda está aberto (ou pendente no OFS), usando a data do evento e o horário de São Paulo." },
      { icon: "user", tag: "Novo", title: "Técnico preenchido pelo OFS", text: "Chamado sem técnico que o OFS concluiu recebe o técnico do OFS (mesmo com o nome escrito um pouco diferente) e já é encerrado." },
      { icon: "list", tag: "Melhoria", title: "GIGA+ fica aberto até o OFS concluir", text: "Chamados GIGA+ continuam abertos, aceitando observações para os gestores, e só fecham quando o OFS concluir. Continuam fora dos indicadores." },
      { icon: "sparkles", tag: "Novo", title: "SN da ONU no chamado", text: "O número de série aparece no detalhe do chamado: vem do card (FIELD) ou a extensão procura o contrato no AutoISP. Deixe o AutoISP aberto e logado no computador da coleta." },
      { icon: "whatsapp", tag: "Novo", title: "Galeria de temas do WhatsApp", text: "Na extensão, em Temas > Da equipe: publique os seus temas e baixe os que os colegas criaram." },
      { icon: "whatsapp", tag: "Melhoria", title: "Cargo e nome nas mensagens", text: "O identificador do WhatsApp sai como *Cargo - Nome:* e o nome continua fixo mesmo se o login da extensão cair." },
      { icon: "chrome", tag: "Melhoria", title: "Coleta do OFS mais resistente", text: "Se o servidor estiver reiniciando, a extensão tenta enviar a coleta de novo sozinha, em vez de mostrar erro 502." },
      { icon: "database", tag: "Novo", title: "Uso do banco em Configurações", text: "Painel com o tráfego do banco no dia. Perto do limite, o sistema entra em modo econômico sozinho para não cair.", permission: "settings.manage" },
      { icon: "chart", tag: "Melhoria", title: "Sistema mais leve", text: "A fila e as buscas consultam bem menos o banco, então as telas respondem mais rápido." },
    ],
  },
  {
    id: "2026-11-09",
    label: "09/11",
    items: [
      { icon: "list", tag: "Novo", title: "Aba GIGA+ na fila", text: "Chamados atendidos pelo outro escritório têm o status GIGA+ e uma aba própria, separada de Todos." },
      { icon: "list", tag: "Novo", title: "Copiar ordem e BDESK com um clique", text: "Clique no número do chamado ou no BDESK na fila para copiar." },
      { icon: "list", tag: "Novo", title: "Observação direto da fila", text: "A fila mostra a última observação de cada chamado (autor e texto) e dá para escrever uma nova ali mesmo." },
      { icon: "chart", tag: "Melhoria", title: "Imagens para compartilhar", text: "Fontes maiores; listas com mais de 20 linhas viram partes numeradas, cada uma com seu botão de copiar. A lista de técnicos também vira imagem." },
      { icon: "wrench", tag: "Novo", title: "Corrigir data de fim sem reabrir", text: "Dá para ajustar a data de fim de um chamado fechado sem reabri-lo, e a sincronização com o OFS mantém a correção." },
      { icon: "bell", tag: "Novo", title: "Aviso de Casa Cliente no WhatsApp", text: "OLTs da lista avisam o grupo quando entra um acionamento de Casa Cliente, com link para acompanhar o chamado." },
      { icon: "chrome", tag: "Novo", title: "Extensão nova", text: "Popup com abas, ferramentas do WhatsApp e download/atualização da extensão direto em Configurações." },
      { icon: "list", tag: "Melhoria", title: "Listas de 100 em 100", text: "Toda lista e tabela mostra no máximo 100 linhas por página, para nada travar." },
      { icon: "shield", tag: "Novo", title: "Privacidade e termos", text: "Política de Privacidade, Termos de Uso e o botão Baixar meus dados em Meu perfil." },
    ],
  },
  {
    id: "2026-11-06",
    label: "06/11",
    items: [
      { icon: "user", tag: "Novo", title: "Meu perfil e Pessoas", text: "Foto, banner (aceita GIF), apelido, status e 7 temas de cor claros e escuros. A aba Pessoas mostra a equipe e quem está online." },
      { icon: "chart", tag: "Novo", title: "Relatórios", text: "Finalizados com atraso, produtividade por técnico e supervisor, motivos de fechamento, comparação de períodos, gargalos e relatório mensal em PDF." },
      { icon: "bell", tag: "Novo", title: "Alertas e menções", text: "Aviso antes do prazo, escalonamento automático, coleta do OFS parada e @menções que chegam no sininho." },
      { icon: "list", tag: "Novo", title: "Atalhos da fila", text: "/ para buscar, setas ou j/k para andar e Enter para abrir o chamado." },
      { icon: "wrench", tag: "Novo", title: "Checklist ao finalizar", text: "Cada tipo de chamado pede o seu checklist antes de finalizar. Técnicos têm a tela Meus chamados no celular." },
    ],
  },
];

export const LATEST_RELEASE_ID = RELEASES[0]?.id ?? "";
