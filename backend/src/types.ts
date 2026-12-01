export type PermissionCode =
  | 'dashboard.view'
  | 'users.view'
  | 'users.create'
  | 'users.edit'
  | 'roles.view'
  | 'roles.manage'
  | 'technicians.view'
  | 'technicians.create'
  | 'technicians.edit'
  | 'supervisors.view'
  | 'supervisors.create'
  | 'supervisors.edit'
  | 'calls.view'
  | 'calls.create'
  | 'calls.edit'
  | 'calls.assign'
  | 'calls.finish'
  | 'calls.cancel'
  | 'calls.delete'
  | 'calls.reopen'
  | 'calls.view_logs'
  | 'calls.add_observation'
  | 'activations.view'
  | 'activations.decide'
  | 'imports.view'
  | 'imports.create'
  | 'settings.manage';

export type Role = {
  id: string;
  name: string;
  description: string;
  permissions: PermissionCode[];
  /** Abas do menu (caminhos, ex. "/igp") ocultas e bloqueadas para este cargo. */
  hiddenTabs?: string[];
};

export type User = {
  id: string;
  name: string;
  email: string;
  roleId: string;
  active: boolean;
  createdAt: string;
  mustChangePassword?: boolean;
  role?: Role;
};

export type SystemSettings = {
  autoRefresh: boolean;
  refreshIntervalSeconds: number;
  slaAlertHours: number;
  defaultRegion: string;
};

export type AuthUser = User & { role: Role };

export type Supervisor = {
  id: string;
  userId?: string;
  name: string;
  region: string;
  active: boolean;
  technicianCount: number;
};

export type TechnicianEmploymentStatus = 'Trabalhando' | 'Demitido';

export type Technician = {
  id: string;
  supervisorId?: string;
  name: string;
  registration: string;
  supervisorName?: string;
  region: string;
  shift: string;
  currentStatus: 'Disponivel' | 'Em campo' | 'Indisponivel';
  active: boolean;
  employmentStatus?: TechnicianEmploymentStatus;
  activeOverride?: boolean;
  teamRole: 'Tecnico' | 'Auxiliar';
  leadTechnicianId?: string | null;
  leadTechnicianName?: string;
  /** Status do dia (Ativo, Folga, Falta, Ativar às 13:00...). Ver duty-status.ts. */
  dutyStatus?: string | null;
  /** Observacao do status (ex.: "chega 9h"). */
  statusNote?: string | null;
  statusUpdatedAt?: string | null;
};

// GIGA+: chamado tratado pelo outro escritorio (GIGA+). Chega nos mesmos grupos, mas nao e da Rede SP:
// fica encerrado para a fila e fora dos indicadores (Visao geral, relatorios, prazo, IGP).
export type CallStatus = 'Aberto' | 'Atribuido' | 'Atrelado' | 'Deslocamento' | 'Em campo' | 'Finalizado' | 'Cancelado' | 'Baixar' | 'GIGA+';

export type Call = {
  id: string;
  orderNumber: string;
  bdesk: string;
  officeTrack: string;
  client: string;
  type: string;
  reason: string;
  region: string;
  city: string;
  address?: string;
  bairro?: string;
  ofsStatus?: string;
  olt: string;
  slotPon: string;
  status: CallStatus;
  atrelada?: string;
  technicianId?: string;
  technicianName?: string;
  supervisorName?: string;
  /** Tecnico de apoio na ordem (opcional). Na fila aparece no lugar do supervisor. */
  supportTechnicianId?: string;
  supportTechnicianName?: string;
  openedAt: string;
  /** Data/Hora do Evento informada no card de acionamento, quando houver. */
  eventAt?: string;
  assignedAt?: string;
  executedAt?: string | null;
  result?: string;
  cancellationReason?: string;
  /** Cluster do OFS (balde CLUSTER_C08...), ex.: "C08". Nao bate com a Giga: so vale quando nao ha cluster da Giga nem regiao conhecida. */
  cluster?: string;
  /** Da planilha da Giga (Analitico de Redes), quando a ordem ja esta nela: cluster oficial ("C08") e abertura/fechamento usados no IGP. */
  gigaCluster?: string;
  gigaOpenedAt?: string;
  gigaClosedAt?: string;
  // Chamado do outro escritorio (GIGA+), guardado mesmo depois de virar Finalizado (24/11/2026): fora da area SP nos
  // indicadores, mas contando nas outras areas (GRU, Alto Tiete, ABC) para acompanhar o trabalho deles.
  gigaPlus?: boolean;
  /** Pausa (01/12/2026): inicio da pausa atual (nulo = nao pausado), motivo e minutos das pausas ja encerradas. */
  pausedAt?: string | null;
  pauseReason?: string | null;
  pausedMinutes?: number;
  /** Fechamento no OFS (formulario "Fechamento"), lido pelo Coletor OFS. */
  closingReason?: string;
  closingSubreason?: string;
  cableType?: string;
  notes: string;
  lastObservationAt?: string;
  source?: string;
  sourceIdentity?: string;
  sourceIdentifiers?: string[];
  sourceFileId?: string;
  sourceFileName?: string;
  sourceReferenceDate?: string;
  sourceFingerprint?: string;
  sourceProcessedAt?: string;
};

export type EditableCallFields = Omit<Pick<Call, 'orderNumber' | 'bdesk' | 'officeTrack' | 'client' | 'type' | 'reason' | 'region' | 'city' | 'address' | 'bairro' | 'ofsStatus' | 'olt' | 'slotPon' | 'status' | 'technicianId' | 'openedAt' | 'executedAt' | 'result' | 'notes' | 'closingReason' | 'closingSubreason' | 'cableType' | 'gigaPlus' | 'pausedAt' | 'pauseReason' | 'pausedMinutes'>, 'technicianId'> & { technicianId?: string | null; supportTechnicianId?: string | null; cancellationReason?: string | null };

export type CallObservationAttachment = { id: string; fileName: string; mimeType: string; sizeBytes: number; createdAt: string };
export type CallObservationAttachmentInput = Omit<CallObservationAttachment, 'id' | 'createdAt'> & { contentBase64: string };
export type StoredCallObservationAttachment = CallObservationAttachment & { observationId: string; contentBase64: string };
export type CallObservation = { id: string; callId: string; userId: string; userName: string; text: string; createdAt: string; attachments: CallObservationAttachment[] };
export type CallAuditLog = { id: string; callId: string; userId: string; userName: string; action: string; field: string; previousValue: string; newValue: string; createdAt: string };

export type ActivationStatus = 'Pendente' | 'Processando' | 'Aceito' | 'Recusado';
export type ActivationAnalysis = {
  eh_acionamento: boolean;
  tipo_registro: string | null;
  tipo_card: string | null;
  categoria: string | null;
  origem: string | null;
  prioridade: string | null;
  tecnico: string | null;
  auxiliar: string | null;
  telefone: string | null;
  bdesk: string | null;
  ticket: string | null;
  trecho?: string | null;
  office_track: string | null;
  os_ot: string | null;
  os_casa_cliente: string | null;
  contrato: string | null;
  sn: string | null;
  olt: string | null;
  slot_pon: string[] | null;
  placa_pon: string | null;
  tipo_falha: string | null;
  motivo: string | null;
  afetados: number | null;
  data_hora_evento: string | null;
  tratativa_realizada: string | null;
  localizacao: string[] | null;
  id_cto: string | null;
  loc_cto: string | null;
  materiais_utilizados: string | null;
  tecnico_rede: string | null;
  cope_rede: string | null;
  observacoes: string | null;
  raw_text: string;
  atrelada?: string | null;
  clientes_afetados?: NocAddressRecord[];
  endereco_principal?: string | null;
  bairro_principal?: string | null;
  // Regiao escolhida pela IA a partir dos enderecos (address-ai.ts), quando a OLT nao tem regiao.
  regiao_ia?: { regiao: string; confianca: number; motivo: string } | null;
  cep_principal?: string | null;
  atreladas?: string[];
};
export type NocAddressRecord = { raw: string; nome: string | null; contrato: string | null; cep: string | null; endereco: string | null; complemento: string | null; bairro: string | null; endereco_base: string | null; endereco_normalizado: string | null; bairro_normalizado: string | null; cep_normalizado: string | null; cidade?: string | null };
export type Activation = {
  id: string;
  source: string;
  originalMessage: string;
  receivedAt: string;
  status: ActivationStatus;
  extractedData: Record<string, string>;
  analysis?: ActivationAnalysis;
  confirmedData?: Record<string, string>;
  decisionBy?: string;
  decisionAt?: string;
  createdCallId?: string;
  rejectionReason?: string;
  // O card ja estava no sistema (mesmo texto ou mesma OS pendente/aceita): nao foi criado de novo.
  duplicate?: boolean;
};

export type ImportStatus = 'Previsualizada' | 'Confirmada' | 'Falhou';
export type ImportRecord = { id: string; fileName: string; fileType: 'csv' | 'xlsx'; sheetName: string; columns: string[]; preview: Record<string, string>[]; totalRows: number; validRows: number; errors: string[]; status: ImportStatus; importedBy: string; createdAt: string };
export type ManualProductionActivity = { type: string; pending: number; enRoute: number; started: number; concluded: number; cancelled: number; suspended: number; total: number };
export type ManualProductionTechnician = { name: string; pending: number; enRoute: number; started: number; concluded: number; cancelled: number; suspended: number; total: number };
export type ManualProductionOrder = { order: string; technician: string; inicio: string; tempo: string };
export type ManualProductionRecord = { activityType: string; technician: string; status: string; order: string; inicio: string; tempo: string };
export type ManualProductionData = { activities: ManualProductionActivity[]; technicians: ManualProductionTechnician[]; orders: ManualProductionOrder[]; records?: ManualProductionRecord[]; updatedAt: string };
export type ManualDailyBase = { businessDate: string; fileName: string; data: ManualProductionData; uploadedBy: string; updatedAt: string };
export type SlaBreakdown = { onTime: number; late: number; outlier: number };
export type DashboardActiveCall = { id: string; orderNumber: string; type: string; region: string; status: CallStatus; technicianName?: string; openedAt: string };
export type DashboardMetrics = {
  receivedToday: number; open: number; unassigned: number; inProgress: number; finished: number; cancelled: number; pendingActivations: number;
  byStatus: { label: string; value: number }[]; byRegion: { label: string; value: number }[]; byNeighborhood: { label: string; value: number }[]; byTechnician: { label: string; value: number }[]; byType: { label: string; value: number }[];
  // Fila ativa agora (independe do periodo; respeita o escopo de supervisor)
  activeTotal: number;
  activeUnassigned: number;
  activeSla: SlaBreakdown;
  oldestActive: DashboardActiveCall[];
  activeByTechnician: { label: string; value: number }[];
  // Abertos no periodo (data de abertura) e finalizados do periodo pela regra 6h/9h (Data Fim - Data de Abertura)
  openedInPeriod: number;
  closedSla: SlaBreakdown & { mttrHours: number | null };
  // Serie diaria do periodo (ou ultimos 14 dias), na data de Sao Paulo
  daily: { date: string; opened: number; finished: number }[];
};