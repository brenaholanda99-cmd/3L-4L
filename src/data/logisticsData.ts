export type QuizAxisId = 'fundamentos' | 'operacao' | 'legislacao' | 'dados';

export type PlTierId = '1PL' | '2PL' | '3PL' | '4PL' | '5PL';

export interface PlModelProfile {
  id: PlTierId;
  shortLabel: string;
  title: string;
  roleTag: string;
  summary: string;
  assetOwnership: string;
  capexLevel: string;
  operationalControl: string;
  legalRiskProfile: string;
  idealFor: string;
  example: string;
  advantages: string[];
  risks: string[];
  flowSteps: {
    actor: string;
    role: string;
    highlight?: boolean;
  }[];
}

export interface QuizAxis {
  id: QuizAxisId;
  title: string;
  shortTitle: string;
  description: string;
}

export interface QuizQuestion {
  id: string;
  axis: QuizAxisId;
  difficulty: 'Básico' | 'Intermediário' | 'Avançado';
  focusLayer: string;
  prompt: string;
  hint: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  explanation: string;
  sourceLabel: string;
  sourceDetail: string;
}

export interface TrueFalseQuestion {
  id: string;
  axis: QuizAxisId;
  focusLayer: string;
  statement: string;
  isTrue: boolean;
  explanation: string;
  sourceLabel: string;
}

export interface TiebreakerQuestion {
  id: string;
  prompt: string;
  unit: string;
  correctValue: number;
  step: number;
  explanation: string;
  sourceLabel: string;
}

export interface VerifiedStat {
  id: string;
  metric: string;
  label: string;
  context: string;
  source: string;
}

export interface LegalMilestone {
  year: string;
  title: string;
  summary: string;
  impactOnOutsourcing: string;
}

export const WPS_PRESENTATION_URL =
  'https://us.wps.com/cms/docs/d/cbMa4m9AYl1b8Mkh?platform=pc&refer=copylink&sa=601.1359';

export const WPS_PRESENTATION_TITLE = 'Terceirização e Quarteirização na Logística.pptx';

export const PL_MODELS: PlModelProfile[] = [
  {
    id: '1PL',
    shortLabel: '1PL · Logística Própria',
    title: 'First-Party Logistics (Operação Interna)',
    roleTag: 'Execução 100% verticalizada',
    summary:
      'A própria empresa fabricante ou varejista possui frota, armazéns e equipe registrada em folha para transportar e distribuir suas mercadorias.',
    assetOwnership: 'Frota, centros de distribuição e sistemas pertencem à contratante',
    capexLevel: 'Muito Alto (imobilização de capital em caminhões e galpões)',
    operationalControl: 'Máximo sobre rotas, motoristas e atendimento',
    legalRiskProfile: 'Vínculo empregatício direto; sem intermediação de terceiros',
    idealFor: 'Operações regionais enxutas ou cargas altamente críticas que exigem frota dedicada',
    example: 'Indústria regional de bebidas que entrega com caminhões e motoristas próprios.',
    advantages: [
      'Controle direto da qualidade de entrega e da marca na ponta final',
      'Zero dependência estratégica de prestadores externos',
    ],
    risks: [
      'Imobilização elevada de capital (Capex) em ativos físicos que se depreciam',
      'Baixa flexibilidade para absorver picos sazonais (como Black Friday)',
    ],
    flowSteps: [
      { actor: 'Empresa Embarcadora', role: 'Fábrica + Frota + Armazém Próprio', highlight: true },
      { actor: 'Equipe Interna', role: 'Motoristas e separadores CLT diretos' },
      { actor: 'Cliente Final', role: 'Recebimento direto da marca' },
    ],
  },
  {
    id: '2PL',
    shortLabel: '2PL · Serviços Pontuais',
    title: 'Second-Party Logistics (Transporte ou Armazém Isolado)',
    roleTag: 'Contratação transacional por trecho ou espaço',
    summary:
      'A empresa contrata prestadores tradicionais apenas para funções específicas e isoladas, como frete ponto A ao ponto B ou locação simples de galpão.',
    assetOwnership: 'O prestador detém caminhões ou espaço de armazenagem específico',
    capexLevel: 'Médio-Baixo (reduz frota própria, mas exige gestão interna)',
    operationalControl: 'Compartilhado por contrato simples de frete ou diária',
    legalRiskProfile: 'Responsabilidade subsidiária sobre obrigações do transportador',
    idealFor: 'Empresas com baixa complexidade de rede que precisam apenas escoar carga',
    example: 'Comércio que contrata uma transportadora apenas para levar paletes de SP ao RJ.',
    advantages: [
      'Dispensa compra de caminhões para rotas específicas de longa distância',
      'Contratação rápida por tabela de frete ou metro quadrado armazenado',
    ],
    risks: [
      'Falta de integração entre estoque, separação e transporte',
      'Sobrecarga da equipe interna para coordenar múltiplos fornecedores isolados',
    ],
    flowSteps: [
      { actor: 'Empresa Embarcadora', role: 'Coordena estoque e pedidos internamente' },
      { actor: 'Transportadora / Armazém (2PL)', role: 'Executa frete ou guarda pontual', highlight: true },
      { actor: 'Cliente Final', role: 'Entrega sem integração sistêmica ampla' },
    ],
  },
  {
    id: '3PL',
    shortLabel: '3PL · Terceirização Logística',
    title: 'Third-Party Logistics (Operador Logístico Integrado)',
    roleTag: 'Terceirização da execução física integrada',
    summary:
      'Modelo clássico de terceirização logística: um Operador Logístico assume múltiplos processos físicos integrados — armazenagem, gestão de estoque, picking/packing, cross-docking e transporte.',
    assetOwnership: 'O Operador 3PL possui armazéns, frota e sistemas (WMS/TMS)',
    capexLevel: 'Baixo para a contratante (converte Capex em Opex variável)',
    operationalControl: 'Medido por SLAs operacionais e contratos de nível de serviço',
    legalRiskProfile: 'Relação trilateral; responsabilidade subsidiária da tomadora (Lei 13.429/17)',
    idealFor: 'Empresas que desejam focar no core business e escalar operações físicas',
    example: 'Varejista que entrega todo o armazenamento e expedição do e-commerce a um operador 3PL.',
    advantages: [
      'Foco total no core business (produto, vendas e estratégia comercial)',
      'Escalabilidade rápida em picos sazonais e acesso a WMS/TMS consolidados',
    ],
    risks: [
      'Distanciamento do atendimento físico ao cliente final (falha do 3PL afeta a marca)',
      'Complexidade de gestão quando a empresa passa a contratar dezenas de 3PLs distintos',
    ],
    flowSteps: [
      { actor: 'Empresa Tomadora', role: 'Define estratégia e regras de SLA' },
      { actor: 'Operador Logístico (3PL)', role: 'Armazenagem + Picking + Transporte', highlight: true },
      { actor: 'Subcontratados eventuais', role: 'Agregados / rotas secundárias' },
      { actor: 'Cliente Final', role: 'Recebe o pedido expedido pelo 3PL' },
    ],
  },
  {
    id: '4PL',
    shortLabel: '4PL · Quarteirização Logística',
    title: 'Fourth-Party Logistics (Integrador / Torre de Controle)',
    roleTag: 'Terceirização da gestão de terceiros (Lead Logistics Provider)',
    summary:
      'Na quarteirização logística, a empresa contrata um gestor estratégico neutro (4PL) — normalmente sem caminhões ou galpões próprios — para coordenar, auditar e otimizar toda a rede de operadores 3PL e transportadoras.',
    assetOwnership: 'Foco em inteligência, Torre de Controle e software (asset-light)',
    capexLevel: 'Baixo em ativos físicos; investimento concentrado em governança e TI',
    operationalControl: 'Ponto único de contato (Single Point of Contact) e visão ponta a ponta',
    legalRiskProfile: 'Cadeia longa exige auditoria rígida de compliance trabalhista (evitar calotes)',
    idealFor: 'Grandes indústrias e varejistas multicanal com dezenas de operadores 3PL',
    example: 'Montadora ou grande varejista que contrata um 4PL para gerenciar 25 transportadoras e 6 centros 3PL.',
    advantages: [
      'Neutralidade na escolha dos melhores 3PLs por rota e custo-benefício',
      'Redução de custos ocultos de gestão interna e consolidação de KPIs em Torre de Controle',
    ],
    risks: [
      'Dependência estratégica elevada (lock-in) caso o integrador falhe ou encerre contrato',
      'Perda de visibilidade direta na ponta se a governança e a auditoria forem frágeis',
    ],
    flowSteps: [
      { actor: 'Empresa Contratante', role: 'Relação com 1 Ponto Único de Contato' },
      { actor: 'Gestor Quarteirizado (4PL)', role: 'Torre de Controle · BI · Auditoria · Roteirização', highlight: true },
      { actor: 'Rede de Operadores (3PL / 2PL)', role: 'Execução física de galpões e fretes' },
      { actor: 'Cliente Final', role: 'Entrega otimizada de ponta a ponta' },
    ],
  },
  {
    id: '5PL',
    shortLabel: '5PL · Rede Digital & Big Data',
    title: 'Fifth-Party Logistics (Orquestração Digital de Redes)',
    roleTag: 'Agregação massiva de demanda e automação por IA',
    summary:
      'Evolução voltada ao e-commerce massivo e redes digitais: o provedor 5PL consolida volumes de múltiplos embarcadores em plataformas digitais, usando IA, Big Data e automação para negociar capacidade global.',
    assetOwnership: 'Plataformas digitais, algoritmos preditivos e ecossistemas conectados',
    capexLevel: 'Variável por transação / assinatura de rede',
    operationalControl: 'Automatizado por algoritmos, leilões de frete e visibilidade em nuvem',
    legalRiskProfile: 'Exige conformidade digital, LGPD e rastreabilidade contratual de ponta a ponta',
    idealFor: 'Marketplaces, ecossistemas de e-commerce global e cadeias omnichannel digitais',
    example: 'Plataforma logística digital que consolida cargas de milhares de lojistas para negociar fretes aéreos e rodoviários.',
    advantages: [
      'Poder de barganha coletivo por agregação de grandes volumes',
      'Roteirização preditiva e resposta dinâmica a gargalos em tempo real',
    ],
    risks: [
      'Alta complexidade tecnológica e dependência de integração sistêmica contínua',
      'Padronização excessiva pode não atender nichos industriais muito específicos',
    ],
    flowSteps: [
      { actor: 'Múltiplos Embarcadores', role: 'Demanda consolidada na nuvem' },
      { actor: 'Orquestrador Digital (5PL)', role: 'IA · Big Data · Leilão de Capacidade', highlight: true },
      { actor: 'Operadores 4PL / 3PL / Modais', role: 'Aéreo, marítimo e rodoviário integrados' },
      { actor: 'Consumidor Omnichannel', role: 'Rastreamento preditivo em tempo real' },
    ],
  },
];

export const QUIZ_AXES: QuizAxis[] = [
  {
    id: 'fundamentos',
    title: 'Fundamentos & Modelos (1PL–5PL)',
    shortTitle: 'Modelos 1PL–5PL',
    description: 'Estrutura da cadeia de suprimentos, papéis dos operadores e distinção entre 3PL e 4PL.',
  },
  {
    id: 'operacao',
    title: 'Terceirização vs. Quarteirização',
    shortTitle: 'Prática & Gestão',
    description: 'Vantagens estratégicas, ativos físicos, neutralidade, efeito colchão e riscos operacionais.',
  },
  {
    id: 'legislacao',
    title: 'Legislação & Riscos Trabalhistas',
    shortTitle: 'Legislação & STF',
    description: 'Lei nº 13.429/2017, Súmula 331 do TST, ADPF 324, RE 958.252 e responsabilidade subsidiária.',
  },
  {
    id: 'dados',
    title: 'Indicadores Reais no Brasil',
    shortTitle: 'Dados do Mercado',
    description: 'Números verificados do ILOS, ABOL, CNI e DIEESE sobre custos logísticos, PIB e trabalho.',
  },
];

export const QUIZ_QUESTIONS: QuizQuestion[] = [
  // Eixo 1: Fundamentos & Modelos (1PL-5PL)
  {
    id: 'q1',
    axis: 'fundamentos',
    difficulty: 'Básico',
    focusLayer: 'Modelo 3PL',
    prompt:
      'Na classificação internacional de serviços logísticos (Party Logistics), qual modelo representa a terceirização logística clássica, na qual um operador assume processos físicos integrados como armazenagem, picking/packing e transporte?',
    hint: 'Pense no operador logístico tradicional que possui galpões, frotas e sistemas WMS/TMS próprios.',
    options: [
      '1PL (First-Party Logistics)',
      '2PL (Second-Party Logistics)',
      '3PL (Third-Party Logistics)',
      '4PL (Fourth-Party Logistics)',
    ],
    correctIndex: 2,
    explanation:
      'O modelo 3PL (Third-Party Logistics) caracteriza a terceirização logística integrada: o operador logístico executa múltiplas atividades físicas (armazenagem, separação de pedidos, gestão de estoques e transporte) usando infraestrutura e sistemas próprios.',
    sourceLabel: 'Conceito Padrão Supply Chain · ABOL / Tecnovia',
    sourceDetail:
      '1PL refere-se à logística própria; 2PL a serviços pontuais isolados; 3PL ao Operador Logístico executor; 4PL ao integrador estratégico (quarteirização).',
  },
  {
    id: 'q2',
    axis: 'fundamentos',
    difficulty: 'Básico',
    focusLayer: 'Modelo 4PL',
    prompt:
      'Qual característica distingue de forma mais precisa um provedor 4PL (quarteirização logística) de um operador 3PL tradicional?',
    hint: 'Observe quem detém os caminhões e armazéns e quem atua como o “cérebro” integrador da rede.',
    options: [
      'O 4PL é obrigado por lei a possuir frota própria maior que a do 3PL.',
      'O 4PL atua como integrador estratégico e torre de controle, geralmente sem ativos físicos próprios, gerenciando múltiplos 3PLs.',
      'O 4PL executa exclusivamente entregas urbanas de última milha com motoboys próprios.',
      'O 4PL substitui totalmente o setor de vendas e marketing da empresa contratante.',
    ],
    correctIndex: 1,
    explanation:
      'O provedor 4PL (Fourth-Party Logistics ou Lead Logistics Provider) funciona como integrador estratégico da cadeia de suprimentos. Em regra, ele é asset-light (não possui frotas ou armazéns próprios) e foca em tecnologia, torre de controle e gestão coordenada de diversos 3PLs.',
    sourceLabel: 'Supply Chain 4PL · UNESP / Prolog / Tecnovia',
    sourceDetail:
      'Enquanto o 3PL foca na execução física operacional, o 4PL concentra-se no planejamento, auditoria e coordenação integrada dos prestadores.',
  },
  {
    id: 'q3',
    axis: 'fundamentos',
    difficulty: 'Intermediário',
    focusLayer: 'Cadeia 1PL–5PL',
    prompt:
      'Uma indústria de alimentos mantém caminhões próprios e motoristas registrados em folha para abastecer supermercados locais, mas decide contratar uma empresa externa apenas para fazer fretes interestaduais pontuais do ponto A ao ponto B, sem gestão de estoque. Esses dois modelos correspondem, respectivamente, a:',
    hint: 'Compare operação interna verticalizada com contratação isolada de transporte.',
    options: [
      '1PL e 2PL',
      '2PL e 4PL',
      '3PL e 5PL',
      '1PL e 4PL',
    ],
    correctIndex: 0,
    explanation:
      'A operação feita com frota e equipe próprias caracteriza o 1PL (logística própria). Já a contratação isolada e transacional de transporte ponto a ponto ou armazenagem simples sem integração sistêmica ampla caracteriza o 2PL.',
    sourceLabel: 'Classificação Party Logistics · Intelipost / Logística e Gestão',
    sourceDetail:
      'Muitas empresas brasileiras combinam 1PL em rotas locais críticas com 2PL ou 3PL para trechos regionais ou sazonais.',
  },
  {
    id: 'q4',
    axis: 'fundamentos',
    difficulty: 'Intermediário',
    focusLayer: 'Modelo 5PL',
    prompt:
      'Com o avanço do e-commerce massivo e das plataformas digitais, consolidou-se o conceito de 5PL (Fifth-Party Logistics). Qual é a principal proposta desse nível na cadeia de suprimentos?',
    hint: 'Envolve agregação de demanda de vários clientes, Big Data e inteligência artificial em escala digital.',
    options: [
      'Retornar à verticalização total, comprando navios e aeronaves para uso exclusivo de uma única fábrica.',
      'Agregar volumes de múltiplos embarcadores em redes digitais, usando IA e Big Data para otimizar e negociar capacidade logística global.',
      'Substituir contratos formais por entregas informais sem rastreamento eletrônico.',
      'Limitar a operação logística apenas à conferência manual de notas fiscais na portaria.',
    ],
    correctIndex: 1,
    explanation:
      'O 5PL orquestra redes inteiras de suprimentos em ambiente digital, consolidando grandes volumes de múltiplos clientes para ganhar poder de barganha junto a transportadores aéreos, marítimos e rodoviários por meio de Big Data, IA e automação.',
    sourceLabel: 'Evolução 1PL–5PL · ABOL / Ecossistemas Digitais',
    sourceDetail:
      'O 5PL estende a lógica de integração do 4PL para ecossistemas multiponto voltados ao comércio eletrônico e redes globais.',
  },

  // Eixo 2: Terceirização vs. Quarteirização na Prática
  {
    id: 'q5',
    axis: 'operacao',
    difficulty: 'Básico',
    focusLayer: 'Conceito Duplo',
    prompt:
      'Na literatura de administração, logística e direito do trabalho no Brasil, o termo “quarteirização” aparece sob duas perspectivas complementares. Quais são elas?',
    hint: 'Uma delas refere-se à gestão estratégica (4PL/Facilities) e a outra à repassagem da execução em cascata.',
    options: [
      'Fusão societária entre concorrentes e abertura de capital em bolsa.',
      'Contratação de gestora especializada para coordenar os terceirizados (modelo 4PL/Facilities) OU subcontratação em cadeia pela própria terceirizada.',
      'Redução da jornada de trabalho em 25% e pagamento exclusivo por comissão.',
      'Substituição obrigatória de trabalhadores humanos por robôs em armazéns alfandegados.',
    ],
    correctIndex: 1,
    explanation:
      'Na gestão logística e de facilities, quarteirizar significa contratar uma quarta empresa gestora (como um 4PL) para administrar toda a rede de terceirizados. No debate trabalhista, também descreve a subcontratação em cascata, quando a terceirizada repassa a execução a outra empresa.',
    sourceLabel: 'Administração & Direito · CRCSC / Conteúdo Jurídico',
    sourceDetail:
      'Ambas as acepções exigem governança rigorosa: no 4PL busca-se eficiência e ponto único de contato; na subcontratação em cascata cresce a preocupação com fiscalização na ponta.',
  },
  {
    id: 'q6',
    axis: 'operacao',
    difficulty: 'Intermediário',
    focusLayer: 'Neutralidade 4PL',
    prompt:
      'Por que o fato de um provedor 4PL normalmente não possuir caminhões ou armazéns próprios é apontado como uma vantagem competitiva para a empresa contratante?',
    hint: 'Pense em imparcialidade na hora de selecionar qual transportadora ou operador 3PL atenderá cada rota.',
    options: [
      'Porque isenta o provedor 4PL de assinar contratos de nível de serviço (SLA).',
      'Porque garante neutralidade na escolha dos operadores 3PL com melhor custo-benefício, evitando viés para preencher ativos ociosos próprios.',
      'Porque impede o uso de softwares como WMS e TMS na operação.',
      'Porque transfere automaticamente a propriedade das mercadorias transportadas ao 4PL.',
    ],
    correctIndex: 1,
    explanation:
      'Como o 4PL geralmente não tem frota ou galpões fixos para rentabilizar, ele atua com neutralidade: seleciona, substitui e combina os operadores 3PL e transportadoras mais eficientes para cada corredor logístico segundo KPIs e custos reais.',
    sourceLabel: 'Gestão 4PL · Prolog / Tecnovia',
    sourceDetail:
      'Essa imparcialidade exige transparência contratual e governança de dados para prevenir conflitos de interesse caso o 4PL pertença a um grupo com ativos próprios.',
  },
  {
    id: 'q7',
    axis: 'operacao',
    difficulty: 'Intermediário',
    focusLayer: 'Riscos do Modelo',
    prompt:
      'Uma grande indústria entrega toda a coordenação de seus 20 transportadores e centros de distribuição a um único integrador 4PL, desmobilizando sua equipe interna de planejamento logístico. Qual é o principal risco estratégico dessa decisão?',
    hint: 'Avalie o que acontece se o parceiro único falir, perder capacidade técnica ou houver ruptura contratual.',
    options: [
      'Excesso de caminhões próprios parados no pátio da fábrica.',
      'Dependência excessiva (lock-in) e perda de know-how interno caso o integrador falhe ou rompa o contrato.',
      'Aumento imediato da quantidade de contratos individuais gerenciados pela diretoria.',
      'Impossibilidade legal de emitir notas fiscais eletrônicas de transporte.',
    ],
    correctIndex: 1,
    explanation:
      'Embora a quarteirização simplifique a rotina ao criar um ponto único de contato (Single Point of Contact), ela gera alta dependência estratégica (lock-in) e distanciamento da operação real. Sem governança interna mínima, a empresa fica vulnerável se o 4PL colapsar.',
    sourceLabel: 'Riscos da Quarteirização · CRCSC / Supply Chain',
    sourceDetail:
      'Além do lock-in, o custo inicial de implementação de um 4PL costuma ser elevado, tornando o modelo mais viável para operações complexas de médio e grande porte.',
  },
  {
    id: 'q8',
    axis: 'operacao',
    difficulty: 'Avançado',
    focusLayer: 'Capex vs. Controle',
    prompt:
      'Ao migrar de uma operação 1PL (frota própria) para uma operação 3PL terceirizada no e-commerce, qual troca gerencial ocorre de imediato na estrutura da empresa contratante?',
    hint: 'Considere a relação entre imobilização de capital (Capex) e visibilidade direta da última milha.',
    options: [
      'Aumenta a imobilização de capital em caminhões e diminui a escalabilidade sazonal.',
      'Reduz o Capex em ativos físicos e amplia a escalabilidade, mas diminui o controle direto sobre a experiência física de entrega.',
      'Elimina qualquer impacto reputacional para a marca caso o pedido atrase na casa do cliente.',
      'Obriga a empresa a registrar todos os motoristas do operador logístico em sua própria folha CLT.',
    ],
    correctIndex: 1,
    explanation:
      'A terceirização (3PL) converte investimentos fixos (Capex) em custos operacionais variáveis (Opex) e absorve oscilações sazonais. Contudo, o cliente final responsabiliza a marca vendedora por atrasos ou avarias cometidos pelo operador terceirizado.',
    sourceLabel: '3PL na Prática · Tecnovia / ABOL',
    sourceDetail:
      'Por isso, contratos 3PL dependem de SLAs claros, indicadores de entrega no prazo (OTIF) e integração de sistemas de rastreamento.',
  },

  // Eixo 3: Legislação & Riscos Trabalhistas
  {
    id: 'q9',
    axis: 'legislacao',
    difficulty: 'Básico',
    focusLayer: 'Lei nº 13.429/2017',
    prompt:
      'No Brasil, a Lei nº 13.429/2017 (que alterou a Lei nº 6.019/1974) trouxe uma previsão direta sobre a quarteirização no art. 4º-A, § 1º. O que esse dispositivo passou a autorizar expressamente?',
    hint: 'Verifique se a empresa prestadora de serviços pode apenas usar empregados próprios ou também contratar outras empresas.',
    options: [
      'Proibiu terminantemente que uma empresa prestadora subcontrate outra empresa em qualquer setor.',
      'Autorizou a empresa prestadora de serviços a contratar trabalhadores próprios OU subcontratar outras empresas para a realização dos serviços.',
      'Extinguiu a responsabilidade da empresa tomadora em caso de não pagamento de salários.',
      'Restringiu a terceirização exclusivamente a serviços de limpeza e vigilância patrimonial.',
    ],
    correctIndex: 1,
    explanation:
      'O art. 4º-A, § 1º da Lei nº 6.019/1974 (incluído pela Lei nº 13.429/2017) dispõe expressamente que a empresa prestadora de serviços contrata, remunera e dirige o trabalho de seus trabalhadores, ou pode subcontratar outras empresas para a realização desses serviços — dando respaldo legal à quarteirização.',
    sourceLabel: 'Lei nº 13.429/2017 · Art. 4º-A, § 1º',
    sourceDetail:
      'A lei também consolidou que é lícita a terceirização de quaisquer atividades, inclusive a atividade principal (atividade-fim) da empresa tomadora.',
  },
  {
    id: 'q10',
    axis: 'legislacao',
    difficulty: 'Intermediário',
    focusLayer: 'STF · ADPF 324 / RE 958.252',
    prompt:
      'Em 30 de agosto de 2018, ao julgar conjuntamente a ADPF 324 e o RE 958.252 (Tema 725 de repercussão geral), qual tese vinculante o Supremo Tribunal Federal (STF) fixou sobre a terceirização no Brasil?',
    hint: 'A decisão superou a antiga vedação da Súmula 331 do TST sobre atividade-fim, mas preservou uma garantia ao trabalhador.',
    options: [
      'Proibiu a terceirização na atividade-fim em indústrias e transportadoras privadas.',
      'Declarou lícita a terceirização em qualquer atividade (meio ou fim), independentemente do objeto social, mantida a responsabilidade subsidiária da contratante.',
      'Determinou responsabilidade solidária automática em todos os contratos logísticos lícitos.',
      'Anulou a Lei nº 13.429/2017 e restabeleceu a proibição integral da subcontratação.',
    ],
    correctIndex: 1,
    explanation:
      'O STF fixou que é lícita a terceirização ou qualquer outra forma de divisão do trabalho entre pessoas jurídicas distintas, independentemente do objeto social das empresas envolvidas (seja atividade-meio ou atividade-fim), mantida a responsabilidade subsidiária da contratante.',
    sourceLabel: 'STF · ADPF 324 e RE 958.252 (Tema 725)',
    sourceDetail:
      'Com essa decisão, os incisos da Súmula 331 do TST que proibiam terceirizar atividade-fim foram superados na prática judicial.',
  },
  {
    id: 'q11',
    axis: 'legislacao',
    difficulty: 'Intermediário',
    focusLayer: 'Responsabilidade Trabalhista',
    prompt:
      'Em um contrato lícito de terceirização ou quarteirização logística, o que significa dizer que a empresa tomadora (embarcadora) possui “responsabilidade subsidiária” pelas obrigações trabalhistas?',
    hint: 'Pense na ordem de cobrança judicial quando a empresa contratada deixa de pagar salários ou verbas rescisórias.',
    options: [
      'A tomadora é cobrada antes mesmo de a empresa terceirizada ser acionada ou executada.',
      'A tomadora só é obrigada a quitar os débitos trabalhistas caso a prestadora (e eventuais subcontratadas) não pague e não possua bens suficientes.',
      'A tomadora divide exatamente 50% de toda a folha salarial mensal junto com a terceirizada.',
      'A tomadora fica totalmente livre de qualquer cobrança judicial, mesmo em caso de calote trabalhista.',
    ],
    correctIndex: 1,
    explanation:
      'Na responsabilidade subsidiária, o devedor principal é a empresa prestadora empregadora; somente após frustrada a execução contra ela é que a empresa tomadora responde pelos débitos trabalhistas do período da prestação de serviços.',
    sourceLabel: 'Lei nº 6.019/74 (Art. 5º-A, § 5º) · STF Tema 725',
    sourceDetail:
      'Em cadeias quarteirizadas, a falta de auditoria documental (FGTS, INSS, folha) eleva o risco de a tomadora arcar com passivos ocultos.',
  },
  {
    id: 'q12',
    axis: 'legislacao',
    difficulty: 'Avançado',
    focusLayer: 'Fraude & Subordinação',
    prompt:
      'Mesmo após a liberação da terceirização na atividade-fim pelo STF e pela Lei 13.429/2017, em qual situação a Justiça do Trabalho continua reconhecendo fraude e vínculo de emprego direto com a empresa tomadora?',
    hint: 'Analise os elementos clássicos da relação de emprego (art. 3º da CLT) exercidos diretamente pela tomadora sobre o trabalhador terceirizado.',
    options: [
      'Quando a empresa terceirizada utiliza uniforme com a logomarca própria da prestadora.',
      'Quando ficam comprovadas subordinação direta e pessoalidade entre os gestores da tomadora e o trabalhador da terceirizada/quarteirizada.',
      'Quando o contrato comercial prevê metas mensais de SLA e indicadores de entrega no prazo.',
      'Quando a terceirizada presta serviços de armazenagem para mais de um cliente simultaneamente.',
    ],
    correctIndex: 1,
    explanation:
      'A licitude da terceirização e da quarteirização pressupõe autonomia gerencial da contratada. Se a empresa tomadora dá ordens diretas, aplica punições, controla ponto e exige pessoalidade (tratando o terceiro como empregado interno), configura-se fraude trabalhista e vínculo direto.',
    sourceLabel: 'CLT Art. 3º · Jurisprudência Trabalhista Pós-ADPF 324',
    sourceDetail:
      'Na quarteirização, a gestão deve ocorrer por metas e SLAs contratuais com o 4PL/3PL, jamais por subordinação hierárquica direta ao trabalhador da ponta.',
  },

  // Eixo 4: Indicadores Reais no Brasil
  {
    id: 'q13',
    axis: 'dados',
    difficulty: 'Intermediário',
    focusLayer: 'Custos Logísticos / PIB',
    prompt:
      'Segundo os estudos recentes do ILOS (Instituto de Logística e Supply Chain) divulgados em parceria com a ABOL, qual patamar os custos logísticos no Brasil atingiram em relação ao PIB em 2025 e qual é a projeção para 2026?',
    hint: 'O percentual subiu bastante em comparação aos 10,4% registrados em 2014 devido a infraestrutura e juros sobre estoques.',
    options: [
      '4,2% do PIB em 2025 e 4,5% em 2026.',
      '8,0% do PIB em 2025 e 7,5% em 2026.',
      '15,5% do PIB em 2025 (~R$ 1,96 trilhão) e projeção de 16,1% do PIB em 2026 (~R$ 2,2 trilhões).',
      '28,0% do PIB em 2025 e 31,0% em 2026.',
    ],
    correctIndex: 2,
    explanation:
      'De acordo com o levantamento do ILOS e da ABOL, os custos logísticos brasileiros encerraram 2025 em 15,5% do PIB (~R$ 1,96 trilhão), com projeção de alcançar 16,1% do PIB (~R$ 2,2 trilhões) em 2026 — impulsionados pelo frete (~9% do PIB) e pelo custo de estoque/juros (5% a 5,6% do PIB).',
    sourceLabel: 'ILOS & ABOL · Custos Logísticos no Brasil (2025–2026)',
    sourceDetail:
      'Em 2014, esses custos equivaliam a 10,4% do PIB. O avanço reforça a urgência de modelos eficientes de terceirização (3PL) e integração (4PL).',
  },
  {
    id: 'q14',
    axis: 'dados',
    difficulty: 'Intermediário',
    focusLayer: 'Terceirização no Transporte',
    prompt:
      'Conforme levantamentos do ILOS sobre o perfil de contratação do transporte rodoviário de cargas pelas grandes empresas no Brasil, qual é a proporção aproximada de empresas que recorrem a transportadoras terceirizadas?',
    hint: 'A imensa maioria das grandes companhias evita imobilizar capital em frotas próprias completas.',
    options: [
      'Cerca de 25% usam transportadoras terceirizadas e 75% usam frota própria.',
      'Cerca de 50% usam frota própria e 50% contratam apenas autônomos.',
      'Cerca de 85% utilizam transportadoras terceirizadas, contra cerca de 8% com frota própria e 7% com caminhoneiros autônomos.',
      'Apenas 12% utilizam transportadoras terceirizadas devido à proibição legal.',
    ],
    correctIndex: 2,
    explanation:
      'Os dados do ILOS mostram forte adesão à terceirização no transporte: cerca de 85% das grandes empresas utilizam transportadoras terceirizadas, enquanto apenas cerca de 8% operam com frota própria e 7% recorrem diretamente a autônomos.',
    sourceLabel: 'ILOS · Perfil do Transporte nas Grandes Empresas',
    sourceDetail:
      'Além disso, segundo o ILOS, a logística consome em média 9,5% da receita líquida das empresas (chegando a 19,8% em materiais de construção).',
  },
  {
    id: 'q15',
    axis: 'dados',
    difficulty: 'Avançado',
    focusLayer: 'Receita dos Operadores (ABOL)',
    prompt:
      'De acordo com o estudo “Perfil dos Operadores Logísticos” (ABOL / ILOS), em um setor que movimenta cerca de R$ 247 bilhões e reúne aproximadamente 1.500 operadores no Brasil, qual atividade responde pela maior fatia da receita (~65%)?',
    hint: 'Compare transporte, armazenagem (~27%) e serviços de valor agregado (~8%).',
    options: [
      'Armazenagem e climatização (~65%).',
      'Transporte de cargas (~65%), seguido por armazenagem (~27%) e serviços de valor agregado (~8%).',
      'Consultoria tributária e jurídica (~65%).',
      'Logística reversa e descarte de embalagens (~65%).',
    ],
    correctIndex: 1,
    explanation:
      'O estudo da ABOL/ILOS aponta que o transporte continua sendo o núcleo principal de receita dos operadores logísticos no Brasil (~65%), enquanto a armazenagem responde por cerca de 27% e serviços adicionais/valor agregado (picking, packing, cross-docking, logística reversa) somam ~8%.',
    sourceLabel: 'ABOL & ILOS · Perfil dos Operadores Logísticos',
    sourceDetail:
      'O setor de Operadores Logísticos gera cerca de 2,8 milhões de empregos diretos e indiretos no país.',
  },
  {
    id: 'q16',
    axis: 'dados',
    difficulty: 'Intermediário',
    focusLayer: 'Perspectivas CNI & DIEESE',
    prompt:
      'No debate socioeconômico brasileiro sobre terceirização e subcontratações em cadeia (quarteirização), como se contrapõem os dados divulgados pela CNI (Confederação Nacional da Indústria) e pelo DIEESE?',
    hint: 'A CNI enfatiza competitividade industrial e insegurança jurídica; o DIEESE analisa rotatividade, salários e segurança ocupacional.',
    options: [
      'Ambos defendem que menos de 10% das indústrias brasileiras utilizam serviços terceirizados.',
      'A CNI aponta que 70% a 80% das indústrias usam terceirização para competitividade (pedindo segurança jurídica), enquanto o DIEESE alerta para maior rotatividade, salários médios menores e riscos ocupacionais sem fiscalização.',
      'O DIEESE defende a quarteirização irrestrita para reduzir salários, enquanto a CNI pede a proibição de contratos com 3PLs.',
      'A CNI afirma que a terceirização elimina 100% dos custos orçamentários de apoio nas fábricas.',
    ],
    correctIndex: 1,
    explanation:
      'Os levantamentos da CNI mostram que cerca de 70% a 80% das indústrias brasileiras terceirizam atividades (alocando ~18–19% do orçamento a serviços de apoio) e apontam a insegurança jurídica como entrave. Já o DIEESE, com base em RAIS/IBGE, destaca maior turnover, remuneração média menor e maior exposição a acidentes quando a fiscalização se fragmenta na cadeia.',
    sourceLabel: 'CNI & DIEESE · Mercado de Trabalho e Indústria',
    sourceDetail:
      'Conciliar eficiência logística (CNI/ABOL) com compliance e condições dignas de trabalho (DIEESE/TST) é o grande desafio da governança 3PL/4PL.',
  },
];

export const VERIFIED_STATS: VerifiedStat[] = [
  {
    id: 's1',
    metric: '16,1% do PIB',
    label: 'Projeção de custos logísticos no Brasil (2026)',
    context: 'Equivalente a ~R$ 2,2 trilhões (em 2025 fechou em 15,5% do PIB / ~R$ 1,96 trilhão, ante 10,4% em 2014).',
    source: 'ILOS / ABOL',
  },
  {
    id: 's2',
    metric: 'R$ 247 bi',
    label: 'Faturamento dos Operadores Logísticos no país',
    context: 'Cerca de 1.500 operadores que geram ~2,8 milhões de empregos (65% transporte, 27% armazenagem, 8% valor agregado).',
    source: 'ABOL / ILOS',
  },
  {
    id: 's3',
    metric: '85%',
    label: 'Grandes empresas que usam transportadoras terceirizadas',
    context: 'Apenas ~8% mantêm frota própria integral e ~7% contratam autônomos; logística consome em média 9,5% da receita líquida.',
    source: 'ILOS',
  },
  {
    id: 's4',
    metric: '70%–80%',
    label: 'Indústrias brasileiras com serviços terceirizados',
    context: 'Cerca de 18%–19% dos orçamentos industriais vão para soluções de apoio; DIEESE alerta para maior turnover na ponta sem compliance.',
    source: 'CNI & DIEESE',
  },
];

export const LEGAL_MILESTONES: LegalMilestone[] = [
  {
    year: '1993–2016',
    title: 'Súmula 331 do TST',
    summary:
      'Permitida a terceirização apenas em atividades-meio (limpeza, vigilância, conservação); terceirizar atividade-fim gerava vínculo direto com a tomadora.',
    impactOnOutsourcing: 'Restringia cadeias integradas e gerava alta litigiosidade sobre o que era atividade-meio na logística.',
  },
  {
    year: '2017',
    title: 'Lei nº 13.429/2017 (alterou Lei 6.019/74)',
    summary:
      'Regulamentou a terceirização de quaisquer atividades (inclusive atividade-fim) e previu expressamente a subcontratação (quarteirização) no art. 4º-A, § 1º.',
    impactOnOutsourcing: 'Deu base legal explícita tanto para operadores 3PL quanto para cadeias subcontratadas e modelos de gestão 4PL.',
  },
  {
    year: '2018',
    title: 'STF — ADPF 324 e RE 958.252 (Tema 725)',
    summary:
      'Em 30/08/2018, o Plenário do STF declarou lícita a terceirização ou divisão do trabalho em qualquer atividade, mantida a responsabilidade subsidiária da contratante.',
    impactOnOutsourcing: 'Consolidou segurança jurídica para redes 3PL/4PL, mantendo punição à fraude (subordinação direta e pessoalidade).',
  },
];

export const ABNT_REFERENCES: string[] = [
  'ABOL — ASSOCIAÇÃO BRASILEIRA DE OPERADORES LOGÍSTICOS; ILOS. Perfil dos Operadores Logísticos no Brasil. São Paulo: ABOL, 2026.',
  'BRASIL. Decreto-Lei nº 5.452, de 1º de maio de 1943. Aprova a Consolidação das Leis do Trabalho (CLT). Diário Oficial da União, Rio de Janeiro, 9 ago. 1943.',
  'BRASIL. Lei nº 6.019, de 3 de janeiro de 1974. Dispõe sobre o trabalho temporário nas empresas urbanas e sobre as relações de trabalho na empresa de prestação de serviços a terceiros. Diário Oficial da União, Brasília, DF, 4 jan. 1974.',
  'BRASIL. Lei nº 13.429, de 31 de março de 2017. Altera dispositivos da Lei nº 6.019, de 3 de janeiro de 1974, e dispõe sobre as relações de trabalho na empresa de prestação de serviços a terceiros. Diário Oficial da União, Brasília, DF, 31 mar. 2017.',
  'BRASIL. Supremo Tribunal Federal (Plenário). Arguição de Descumprimento de Preceito Fundamental 324 (ADPF 324) e Recurso Extraordinário 958.252 (Tema 725 de Repercussão Geral). Relatores: Min. Roberto Barroso e Min. Luiz Fux. Julgado em 30 ago. 2018.',
  'BRASIL. Tribunal Superior do Trabalho. Súmula nº 331. Contrato de prestação de serviços. Legalidade. Brasília, DF: TST, 2011.',
  'CNI — CONFEDERAÇÃO NACIONAL DA INDÚSTRIA. Sondagem Especial: Terceirização na Indústria Brasileira. Brasília, DF: CNI, 2018.',
  'DIEESE — DEPARTAMENTO INTERSINDICAL DE ESTATÍSTICA E ESTUDOS SOCIOECONÔMICOS. Terceirização e precarização das condições de trabalho: Nota Técnica nº 172. São Paulo: DIEESE, 2017.',
  'ILOS — INSTITUTO DE LOGÍSTICA E SUPPLY CHAIN. Custos Logísticos e o Impacto nas Empresas Brasileiras (2025–2026). Rio de Janeiro: ILOS, 2026.',
  `TERCEIRIZAÇÃO e Quarteirização na Logística. Apresentação de slides (WPS Docs). Disponível em: ${WPS_PRESENTATION_URL}.`,
];

export const TRUE_FALSE_QUESTIONS: TrueFalseQuestion[] = [
  {
    id: 'vf1',
    axis: 'fundamentos',
    focusLayer: 'Modelo 1PL vs 3PL',
    statement:
      'No modelo 1PL (First-Party Logistics), a própria empresa fabricante ou varejista mantém frota, armazéns e motoristas internos para distribuir suas mercadorias.',
    isTrue: true,
    explanation:
      'Verdadeiro. O 1PL representa a logística 100% própria e verticalizada, com ativos e funcionários pertencentes à própria empresa embarcadora.',
    sourceLabel: 'Classificação Party Logistics · ABOL / Intelipost',
  },
  {
    id: 'vf2',
    axis: 'fundamentos',
    focusLayer: 'Modelo 4PL',
    statement:
      'Para ser classificado como operador 4PL (quarteirização logística), o provedor é obrigado a possuir sua própria frota de caminhões e grandes galpões de armazenagem.',
    isTrue: false,
    explanation:
      'Falso. O provedor 4PL atua como integrador estratégico e torre de controle (asset-light), normalmente sem ativos físicos pesados, coordenando múltiplos operadores 3PL.',
    sourceLabel: 'Conceito 4PL · Prolog / Tecnovia',
  },
  {
    id: 'vf3',
    axis: 'fundamentos',
    focusLayer: 'Modelo 2PL vs 3PL',
    statement:
      'A contratação isolada de uma transportadora apenas para levar uma carga do ponto A ao ponto B, sem integração com estoque ou separação de pedidos, caracteriza o modelo 2PL.',
    isTrue: true,
    explanation:
      'Verdadeiro. O 2PL corresponde a serviços pontuais e transacionais de transporte ou armazenagem simples, enquanto o 3PL integra múltiplos processos físicos e sistemas (WMS/TMS).',
    sourceLabel: 'Evolução 1PL–5PL · Logística e Gestão',
  },
  {
    id: 'vf4',
    axis: 'fundamentos',
    focusLayer: 'Modelo 5PL',
    statement:
      'O modelo 5PL (Fifth-Party Logistics) é voltado exclusivamente para pequenas lojas de bairro que fazem entregas locais a pé ou de bicicleta.',
    isTrue: false,
    explanation:
      'Falso. O 5PL foca em redes digitais complexas e e-commerce massivo, consolidando volumes de vários clientes com apoio de Big Data e inteligência artificial para negociar capacidade global.',
    sourceLabel: 'Ecossistemas 5PL · ABOL / Supply Chain',
  },
  {
    id: 'vf5',
    axis: 'operacao',
    focusLayer: 'Neutralidade do 4PL',
    statement:
      'Por não depender de rentabilizar galpões ou frotas próprias, o gestor quarteirizado (4PL) tende a escolher operadores 3PL e transportadoras com maior neutralidade e foco em custo-benefício.',
    isTrue: true,
    explanation:
      'Verdadeiro. A ausência de ativos fixos reduz o conflito de interesses e permite ao 4PL selecionar os melhores parceiros de execução para cada rota e SLA.',
    sourceLabel: 'Gestão 4PL · Tecnovia / UNESP',
  },
  {
    id: 'vf6',
    axis: 'operacao',
    focusLayer: 'Efeito na Marca (3PL)',
    statement:
      'Quando uma empresa terceiriza suas entregas com um operador 3PL, atrasos ou avarias na casa do cliente final não afetam a imagem da marca vendedora, pois o cliente reclama apenas do operador logístico.',
    isTrue: false,
    explanation:
      'Falso. Na percepção do consumidor final, a responsabilidade pela experiência de entrega recai diretamente sobre a marca que vendeu o produto, exigindo SLAs rígidos e monitoramento.',
    sourceLabel: 'Riscos do 3PL · Tecnovia / ABOL',
  },
  {
    id: 'vf7',
    axis: 'operacao',
    focusLayer: 'Dependência (Lock-in)',
    statement:
      'Um dos principais riscos estratégicos da quarteirização (4PL) é a dependência excessiva (lock-in) caso a empresa contratante desmobilize totalmente sua inteligência logística interna.',
    isTrue: true,
    explanation:
      'Verdadeiro. Delegar toda a governança e os dados da rede a um único integrador pode gerar vulnerabilidade severa em caso de ruptura contratual ou falência do parceiro.',
    sourceLabel: 'Riscos da Quarteirização · CRCSC / Supply Chain',
  },
  {
    id: 'vf8',
    axis: 'operacao',
    focusLayer: 'Capex para Opex',
    statement:
      'Migrar da logística própria (1PL) para a terceirização (3PL) obriga a empresa contratante a imobilizar mais capital (Capex) na compra de caminhões e centros de distribuição.',
    isTrue: false,
    explanation:
      'Falso. A terceirização (3PL) reduz a imobilização de capital fixo (Capex) ao transferir a infraestrutura ao operador logístico, convertendo custos fixos em despesas operacionais variáveis (Opex).',
    sourceLabel: 'Finanças na Logística · ABOL / ILOS',
  },
  {
    id: 'vf9',
    axis: 'legislacao',
    focusLayer: 'Lei nº 13.429/2017',
    statement:
      'O art. 4º-A, § 1º da Lei nº 6.019/1974 (incluído pela Lei nº 13.429/2017) autoriza expressamente que a empresa prestadora de serviços subcontrate outras empresas para realizar os serviços contratados.',
    isTrue: true,
    explanation:
      'Verdadeiro. Esse dispositivo deu respaldo legal explícito à subcontratação em cadeia (quarteirização) no ordenamento jurídico brasileiro.',
    sourceLabel: 'Lei nº 13.429/2017 · Art. 4º-A, § 1º',
  },
  {
    id: 'vf10',
    axis: 'legislacao',
    focusLayer: 'STF Tema 725',
    statement:
      'Na decisão da ADPF 324 e do RE 958.252 (Tema 725), o Supremo Tribunal Federal manteve a proibição de terceirizar a atividade-fim das empresas privadas brasileiras.',
    isTrue: false,
    explanation:
      'Falso. Em 30/08/2018, o STF declarou lícita a terceirização em qualquer etapa produtiva — tanto na atividade-meio quanto na atividade-fim — superando a restrição anterior da Súmula 331 do TST.',
    sourceLabel: 'STF · ADPF 324 e RE 958.252 (Tema 725)',
  },
  {
    id: 'vf11',
    axis: 'legislacao',
    focusLayer: 'Responsabilidade Subsidiária',
    statement:
      'Mesmo na terceirização lícita, a empresa tomadora dos serviços mantém responsabilidade subsidiária e pode ser acionada se a prestadora não pagar os direitos trabalhistas.',
    isTrue: true,
    explanation:
      'Verdadeiro. Tanto a Lei nº 13.429/2017 quanto a tese do STF no Tema 725 mantiveram a responsabilidade subsidiária da contratante em caso de inadimplemento da prestadora.',
    sourceLabel: 'Lei nº 6.019/74 · STF Tema 725',
  },
  {
    id: 'vf12',
    axis: 'legislacao',
    focusLayer: 'Fraude Trabalhista',
    statement:
      'Após a Reforma Trabalhista e a decisão do STF, a Justiça do Trabalho não pode mais reconhecer vínculo empregatício direto com a empresa tomadora, mesmo se houver subordinação direta e pessoalidade.',
    isTrue: false,
    explanation:
      'Falso. Quando há fraude — caracterizada por ordens diretas, controle de ponto e pessoalidade exercidos pela tomadora sobre o trabalhador terceirizado — a Justiça do Trabalho reconhece o vínculo direto.',
    sourceLabel: 'CLT Art. 3º · Jurisprudência Pós-ADPF 324',
  },
  {
    id: 'vf13',
    axis: 'dados',
    focusLayer: 'Custos Logísticos / PIB',
    statement:
      'De acordo com levantamentos do ILOS e da ABOL, os custos logísticos no Brasil fecharam 2025 em 15,5% do PIB (~R$ 1,96 trilhão), com projeção de alcançar 16,1% do PIB em 2026.',
    isTrue: true,
    explanation:
      'Verdadeiro. Em comparação aos 10,4% do PIB registrados em 2014, os custos logísticos brasileiros subiram pressionados por gargalos de infraestrutura, frete (~9% do PIB) e juros sobre estoques.',
    sourceLabel: 'ILOS & ABOL · Custos Logísticos 2025–2026',
  },
  {
    id: 'vf14',
    axis: 'dados',
    focusLayer: 'Transporte nas Grandes Empresas',
    statement:
      'Pesquisas do ILOS apontam que mais de 70% das grandes empresas brasileiras operam exclusivamente com frota própria de caminhões, recorrendo pouco a transportadoras terceirizadas.',
    isTrue: false,
    explanation:
      'Falso. Segundo o ILOS, cerca de 85% das grandes empresas utilizam transportadoras terceirizadas, enquanto apenas ~8% mantêm frota própria integral e ~7% contratam autônomos.',
    sourceLabel: 'ILOS · Perfil do Transporte no Brasil',
  },
  {
    id: 'vf15',
    axis: 'dados',
    focusLayer: 'Receita dos Operadores (ABOL)',
    statement:
      'No mercado brasileiro de Operadores Logísticos (~R$ 247 bilhões de faturamento), o transporte responde por cerca de 65% da receita, a armazenagem por ~27% e os serviços de valor agregado por ~8%.',
    isTrue: true,
    explanation:
      'Verdadeiro. Os dados da ABOL em parceria com o ILOS mostram cerca de 1.500 operadores gerando ~2,8 milhões de empregos, com forte concentração de receita em transporte e armazenagem.',
    sourceLabel: 'ABOL & ILOS · Perfil dos Operadores Logísticos',
  },
  {
    id: 'vf16',
    axis: 'dados',
    focusLayer: 'CNI vs DIEESE',
    statement:
      'Estudos do DIEESE indicam que trabalhadores terceirizados costumam ter menor rotatividade (turnover) e salários médios maiores do que os empregados contratados diretamente pelas empresas tomadoras.',
    isTrue: false,
    explanation:
      'Falso. Com base em dados da RAIS e do IBGE, o DIEESE aponta exatamente o oposto: maior rotatividade, remuneração média inferior e maior exposição a riscos ocupacionais quando falta fiscalização na cadeia.',
    sourceLabel: 'DIEESE · Relações de Trabalho e Terceirização',
  },
];

export const TIEBREAKER_QUESTIONS: TiebreakerQuestion[] = [
  {
    id: 'tb1',
    prompt:
      'Segundo pesquisas do ILOS com grandes indústrias e varejistas no Brasil, qual percentual da receita líquida das empresas é consumido, em média, pelos custos logísticos? (Vence quem chegar mais perto do valor real)',
    unit: '%',
    correctValue: 9.5,
    step: 0.1,
    explanation:
      'Segundo levantamento do ILOS, os custos logísticos consomem em média 9,5% da receita líquida das empresas brasileiras (variando de cerca de 3% em tecnologia/telecom até 19,8% em materiais de construção).',
    sourceLabel: 'ILOS · Custos Logísticos na Receita Líquida',
  },
  {
    id: 'tb2',
    prompt:
      'De acordo com o estudo Perfil dos Operadores Logísticos (ABOL / ILOS), quantos bilhões de reais o setor de Operadores Logísticos fatura anualmente no Brasil? (Vence quem chegar mais perto)',
    unit: 'R$ bi',
    correctValue: 247,
    step: 1,
    explanation:
      'O setor de Operadores Logísticos no Brasil fatura na casa dos R$ 247 bilhões por ano, reunindo cerca de 1.500 operadores e gerando aproximadamente 2,8 milhões de empregos diretos e indiretos.',
    sourceLabel: 'ABOL & ILOS · Perfil dos Operadores Logísticos',
  },
  {
    id: 'tb3',
    prompt:
      'Conforme os dados do ILOS e da ABOL, qual foi a projeção do peso total dos custos logísticos brasileiros em relação ao PIB para o ano de 2026? (Vence quem chegar mais perto)',
    unit: '% do PIB',
    correctValue: 16.1,
    step: 0.1,
    explanation:
      'A projeção divulgada pelo ILOS/ABOL para 2026 aponta custos logísticos totais de 16,1% do PIB brasileiro (cerca de R$ 2,2 trilhões), após fechar 2025 em 15,5% do PIB.',
    sourceLabel: 'ILOS & ABOL · Custos Logísticos no Brasil (2026)',
  },
  {
    id: 'tb4',
    prompt:
      'Segundo o ILOS, considerando o mercado de transporte das grandes empresas no Brasil, qual percentual aproximado utiliza transportadoras terceirizadas? (Vence quem chegar mais perto)',
    unit: '%',
    correctValue: 85,
    step: 1,
    explanation:
      'Cerca de 85% das grandes empresas no Brasil utilizam transportadoras terceirizadas, contra cerca de 8% que mantêm frota própria integral e 7% que recorrem a caminhoneiros autônomos.',
    sourceLabel: 'ILOS · Perfil de Terceirização do Transporte',
  },
];

