// === ESTADO GLOBAL DO JOGO DE RELAÇÕES (PIXEL FACTORIO) ===
let nodes = [];
let edges = []; // { id, from, to, kind: 'pipe' | 'conveyor' }
let currentTool = 'move';
let pendingSource = null;
let draggingNode = null;
let dragOffset = { x: 0, y: 0 };
let showGhostTransitive = false;
let activeIssueHighlight = null;
let tutorialOpen = false;
let tutorialIndex = 0;
let tutorialPhase = 'intro'; // 'intro' (grande) | 'demo' (mini, eng faz) | 'ask_ready' (grande) | 'practice' (mini, trava estrita)
let demoStep = 0;
let missionOpen = false;
let missionIndex = 0;
let nodeCounter = 1;
let animPhase = 0;
let unlockedLesson = parseInt(localStorage.getItem('bdf_unlocked_lesson') || '0', 10);
let unlockedMission = parseInt(localStorage.getItem('bdf_unlocked_mission') || '0', 10);
let stageStartTime = Date.now();
let stageActionsCount = 0;
let stageCompletionRecorded = false;
let soundEnabled = true;
let audioCtx = null;
let showHasseDiagram = false;
let particles = [];
let lastParticleSpawn = 0;
const agv = { x: 240, y: 568, dir: 1, pauseTicks: 0, visitedStop: -1 };

function playSfx(type) {
  if (!soundEnabled) return;
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const now = audioCtx.currentTime;
    const beep = (freq, dur, wave = 'square', gainVal = 0.06, delay = 0) => {
      const osc = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(freq, now + delay);
      g.gain.setValueAtTime(gainVal, now + delay);
      g.gain.exponentialRampToValueAtTime(0.001, now + delay + dur);
      osc.connect(g);
      g.connect(audioCtx.destination);
      osc.start(now + delay);
      osc.stop(now + delay + dur);
    };
    if (type === 'pickup') { beep(520, 0.06, 'square', 0.05, 0); beep(780, 0.09, 'square', 0.05, 0.06); }
    else if (type === 'connect') { beep(440, 0.05, 'triangle', 0.06, 0); beep(660, 0.08, 'triangle', 0.06, 0.05); }
    else if (type === 'loop') { beep(600, 0.05, 'sine', 0.06, 0); beep(880, 0.08, 'sine', 0.06, 0.05); }
    else if (type === 'error') { beep(190, 0.12, 'sawtooth', 0.06, 0); beep(140, 0.16, 'sawtooth', 0.06, 0.1); }
    else if (type === 'win') { [523, 659, 784, 1046].forEach((f, i) => beep(f, 0.14, 'square', 0.05, i * 0.09)); }
    else { beep(480, 0.04, 'square', 0.03, 0); }
  } catch (e) {}
}

function toggleSound() {
  soundEnabled = !soundEnabled;
  const btn = document.getElementById('btn-sound');
  if (btn) btn.textContent = soundEnabled ? '🔊 Som: ON' : '🔇 Som: OFF';
  if (soundEnabled) playSfx('click');
}

// === PERSONAGEM JOGÁVEL NA FÁBRICA (ESTILO FACTORIO) ===
let playerMode = true;
const REACH_RADIUS = 115;
const DEPOT_POS = { x: 100, y: 563 };
const MISSION_DEPOT_POS = { x: 220, y: 1020 };
const MISSION_ROBOT_HOME = { x: 1860, y: 920 };
let player = { x: 240, y: 565, vx: 0, vy: 0, facing: 1, walking: false, walkStep: 0 };
let cam = { x: 0, y: 0 };
let drone = { x: 400, y: 260, t: 0 };

const MISSION_WALLS = [
  // Borda externa
  { x: 0, y: 0, w: 2200, h: 24 },
  { x: 0, y: 1256, w: 2200, h: 24 },
  { x: 0, y: 0, w: 24, h: 1280 },
  { x: 2176, y: 0, w: 24, h: 1280 },
  // Divisórias superiores (portas em y=220..340)
  { x: 680, y: 24, w: 24, h: 196 }, { x: 680, y: 340, w: 24, h: 190 },
  { x: 1476, y: 24, w: 24, h: 196 }, { x: 1476, y: 340, w: 24, h: 190 },
  // Paredes do corredor superior (portas: 280..440, 1010..1170, 1760..1920)
  { x: 24, y: 530, w: 256, h: 24 }, { x: 440, y: 530, w: 570, h: 24 },
  { x: 1170, y: 530, w: 590, h: 24 }, { x: 1920, y: 530, w: 256, h: 24 },
  // Paredes do corredor inferior (portas: 280..440, 1010..1170, 1760..1920)
  { x: 24, y: 726, w: 256, h: 24 }, { x: 440, y: 726, w: 570, h: 24 },
  { x: 1170, y: 726, w: 590, h: 24 }, { x: 1920, y: 726, w: 256, h: 24 },
  // Divisórias inferiores (portas em y=940..1060)
  { x: 680, y: 750, w: 24, h: 190 }, { x: 680, y: 1060, w: 24, h: 196 },
  { x: 1476, y: 750, w: 24, h: 190 }, { x: 1476, y: 1060, w: 24, h: 196 }
];

const MISSION_ROOMS = [
  { name: 'SETOR 100 • INSUMOS',     x: 24,   y: 24,  w: 656, h: 506 },
  { name: 'SETOR 200 • REATOR',      x: 704,  y: 24,  w: 772, h: 506 },
  { name: 'SETOR 300/400 • B100',    x: 1500, y: 24,  w: 676, h: 506 },
  { name: 'CORREDOR CENTRAL',        x: 24,   y: 554, w: 2152, h: 172 },
  { name: 'ALMOXARIFADO (DEPÓSITO)', x: 24,   y: 750, w: 656, h: 506 },
  { name: 'CASA DE BOMBAS',          x: 704,  y: 750, w: 772, h: 506 },
  { name: 'SALA CLP / LABORATÓRIO',  x: 1500, y: 750, w: 676, h: 506 }
];

function isExpandedFactory() {
  return missionOpen || tutorialOpen;
}

function getWorldBounds() {
  return isExpandedFactory() ? { w: 2200, h: 1280 } : { w: 1100, h: 640 };
}

function getDepotPos() {
  return isExpandedFactory() ? MISSION_DEPOT_POS : DEPOT_POS;
}

function getCurrentRoomName(px, py) {
  const r = MISSION_ROOMS.find(rm => px >= rm.x && px <= rm.x + rm.w && py >= rm.y && py <= rm.y + rm.h);
  return r ? r.name : 'CORREDOR';
}
let keysPressed = {};
let walkTarget = null;
let pendingReachAction = null;
let carriedMachineType = null; // null ou 'tank' | 'reactor' | 'conveyor_station' | 'separator' | 'pump'
let nearbyTarget = null; // { kind: 'node'|'depot', node?, x, y, label }

// === PERSONAGEM DO ROBÔ GUIA CL-P8 (ANDA NA DEMO E FICA NO CANTO) ===
const ROBOT_HOME = { x: 1020, y: 505 };
let robot = { x: ROBOT_HOME.x, y: ROBOT_HOME.y, facing: -1, walking: false, walkStep: 0, waypoints: [] };

const NODE_META = {
  tank:             { icon: '🛢️', color: '#38bdf8', prefix: 'TK',   sub: 'Tanque' },
  reactor:          { icon: '⚛️', color: '#f87171', prefix: 'R',    sub: 'Reator CSTR' },
  conveyor_station: { icon: '📦', color: '#fbbf24', prefix: 'CONV', sub: 'Esteira NaOH' },
  separator:        { icon: '🧪', color: '#c084fc', prefix: 'SEP',  sub: 'Decantador' },
  pump:             { icon: '⚙️', color: '#34d399', prefix: 'P',    sub: 'Bomba' }
};

const TUTORIAL_LESSONS = [
  {
    title: 'Reflexividade (Setor 100 • Insumos)',
    introDesc: 'Olá, Engenheiro! Eu sou o robô CL-P8 e estamos no SETOR 100 (Insumos). Controles: use WASD, Setas ou clique no chão para andar; chegue perto de uma máquina e aperte [E] para consertar! Agora vamos à 1ª propriedade: REFLEXIVIDADE (toda máquina tem auto-laço (a,a) ∈ R).',
    demoBefore: 'Olhe o Setor 100: R-200 já tem um loop verde, mas TK-101 e TK-300 estão sem! Clique em "Próximo" e observe EU andando até lá para ligar a recirculação.',
    demoAction: () => {
      robot.waypoints = [
        { x: 180, y: 270, onArrive: () => { addEdge('TK-101', 'TK-101', 'pipe'); renderAll(); } },
        { x: 540, y: 270, onArrive: () => { addEdge('TK-300', 'TK-300', 'pipe'); renderAll(); } },
        { x: 580, y: 440 }
      ];
    },
    demoAfter: 'Pronto! Eu adicionei os auto-laços em TK-101 e TK-300. Veja que o LED "Reflexiva" no painel à direita ficou VERDE!',
    practiceHint: (tool) => tool !== 'toggle-loop'
      ? '👉 Passo 1: Clique no botão piscando "🔄 Auto-Laço" na barra inferior!'
      : '👉 Passo 2: Agora clique nas máquinas piscando (TK-101 e TK-300) para ligar o auto-laço!',
    checkDone: (a) => a.isReflexive,
    doneText: '✅ PERFEITO! Você deixou todas as máquinas do Setor 100 com auto-laço: Relação REFLEXIVA!',
    setup: () => {
      nodes = [
        { id: 'TK-101', label: 'TK-101', sub: 'Óleo Vegetal', x: 180, y: 210, type: 'tank' },
        { id: 'R-200',  label: 'R-200',  sub: 'Reator CSTR',  x: 360, y: 210, type: 'reactor' },
        { id: 'TK-300', label: 'TK-300', sub: 'Decantador',   x: 540, y: 210, type: 'separator' }
      ];
      edges = [
        { id: 'e1', from: 'TK-101', to: 'R-200',  kind: 'pipe' },
        { id: 'e2', from: 'R-200',  to: 'TK-300', kind: 'pipe' },
        { id: 'l1', from: 'R-200',  to: 'R-200',  kind: 'pipe' }
      ];
      showGhostTransitive = false;
      activeIssueHighlight = 'reflexive';
    }
  },
  {
    title: 'Simetria vs. Antissimetria (Setor 200 • Reator)',
    introDesc: 'Bem-vindo ao SETOR 200 (Ala do Reator)! Vamos entender SIMETRIA e ANTISSIMETRIA: quando dois equipamentos têm tubos de ida e volta (R-200 ↔ TK-201), isso viola a antissimetria — em dutos químicos, contra-fluxo causa contaminação!',
    demoBefore: 'Veja os tubos piscando em VERMELHO entre R-200 e TK-201 aqui no Setor 200! Clique em "Próximo" e observe eu indo lá remover o retorno.',
    demoAction: () => {
      robot.waypoints = [
        { x: 1090, y: 270, onArrive: () => { edges = edges.filter(e => e.id !== 's2'); renderAll(); } },
        { x: 1360, y: 450 }
      ];
    },
    demoAfter: 'Feito! Removi o retorno TK-201 → R-200. Sem ida e volta entre máquinas distintas, o LED "Antissimétrica" acendeu em VERDE!',
    practiceHint: (tool) => tool !== 'delete'
      ? '👉 Passo 1: Clique no botão piscando "🗑️ Apagar" na barra inferior!'
      : '👉 Passo 2: Agora clique em um dos tubos VERMELHOS entre R-200 e TK-201 para removê-lo!',
    checkDone: (a) => a.isAntisymmetric,
    doneText: '✅ EXCELENTE! Contra-fluxo eliminado no Setor 200: agora a planta é ANTISSIMÉTRICA!',
    setup: () => {
      nodes = [
        { id: 'R-200',  label: 'R-200',  sub: 'Reator CSTR',    x: 920,  y: 220, type: 'reactor' },
        { id: 'TK-201', label: 'TK-201', sub: 'Trocador Calor', x: 1260, y: 220, type: 'tank' },
        { id: 'TK-300', label: 'TK-300', sub: 'Decantador',     x: 1090, y: 380, type: 'separator' }
      ];
      edges = [
        { id: 's1', from: 'R-200',  to: 'TK-201', kind: 'pipe' },
        { id: 's2', from: 'TK-201', to: 'R-200',  kind: 'pipe' },
        { id: 's3', from: 'R-200',  to: 'TK-300', kind: 'pipe' }
      ];
      showGhostTransitive = false;
      activeIssueHighlight = 'antisymmetric';
    }
  },
  {
    title: 'Transitividade / Warshall (Setor 300/400)',
    introDesc: 'Agora estamos no SETOR 300/400 (Purificação & B100)! Vamos à 3ª propriedade: TRANSITIVIDADE! Se o fluido sai de A para B e de B para C, na relação de precedência deve existir o atalho direto A → C. O Algoritmo de Warshall calcula tudo automaticamente!',
    demoBefore: 'Veja as linhas ROXAS tracejadas aqui no Setor 300/400: são atalhos faltantes! Clique em "Próximo" que eu vou rodar o Fecho de Warshall.',
    demoAction: () => {
      robot.waypoints = [
        { x: 1840, y: 320, onArrive: () => { applyTransitiveClosure(false); renderAll(); } },
        { x: 2050, y: 445 }
      ];
    },
    demoAfter: 'Pronto! O Algoritmo de Warshall conectou todos os atalhos faltantes e o LED "Transitiva" acendeu em VERDE!',
    practiceHint: () => '👉 Passo único: Clique no botão piscando "⚡ Fecho Warshall" no painel à direita!',
    checkDone: (a) => a.isTransitive,
    doneText: '✅ CONCLUÍDO! Algoritmo de Warshall fechou 100% da TRANSITIVIDADE no Setor 300/400!',
    setup: () => {
      nodes = [
        { id: 'TK-101', label: 'TK-101', sub: 'Óleo',       x: 1620, y: 280, type: 'tank' },
        { id: 'R-200',  label: 'R-200',  sub: 'Reator',     x: 1770, y: 175, type: 'reactor' },
        { id: 'TK-300', label: 'TK-300', sub: 'Decantador', x: 1920, y: 280, type: 'separator' },
        { id: 'TK-402', label: 'TK-402', sub: 'B100 Final', x: 2060, y: 175, type: 'tank' }
      ];
      edges = [
        { id: 't1', from: 'TK-101', to: 'R-200',  kind: 'pipe' },
        { id: 't2', from: 'R-200',  to: 'TK-300', kind: 'pipe' },
        { id: 't3', from: 'TK-300', to: 'TK-402', kind: 'pipe' }
      ];
      showGhostTransitive = true;
      activeIssueHighlight = 'transitive';
    }
  },
  {
    title: 'Ordem Parcial vs. Total (Sala de Controle CLP)',
    introDesc: 'Por fim, chegamos à SALA DE CONTROLE CLP & LABORATÓRIO! ORDEM PARCIAL = Reflexiva + Antissimétrica + Transitiva (ramos paralelos). Quando ligamos tudo em uma cadeia linear única sem ramos incomparáveis, vira ORDEM TOTAL!',
    demoBefore: 'No painel da Sala CLP a planta está em ORDEM PARCIAL. Clique em "Próximo" que eu vou até o Console SCADA-Core converter em ORDEM TOTAL!',
    demoAction: () => {
      robot.waypoints = [
        { x: 1860, y: 1010, onArrive: () => { makeTotalOrder(false); renderAll(); } },
        { x: 2040, y: 1160 }
      ];
    },
    demoAfter: 'Veja no topo: "ORDEM TOTAL"! Todos os pares de equipamentos agora são comparáveis entre si!',
    practiceHint: () => '👉 Passo único: Clique no botão piscando "📏 Ordem Total" no painel à direita!',
    checkDone: (a) => a.isTotalOrder,
    doneText: '🏆 PARABÉNS! Você concluiu todas as lições pela fábrica! Agora pode encarar o Modo Missão!',
    setup: () => {
      nodes = [
        { id: 'TK-101', label: 'TK-101', sub: 'Óleo',       x: 1620, y: 860,  type: 'tank' },
        { id: 'TK-102', label: 'TK-102', sub: 'Metanol',    x: 1620, y: 1090, type: 'tank' },
        { id: 'R-200',  label: 'R-200',  sub: 'Reator',     x: 1840, y: 890,  type: 'reactor' },
        { id: 'TK-300', label: 'TK-300', sub: 'Decantador', x: 2040, y: 890,  type: 'separator' },
        { id: 'TK-401', label: 'TK-401', sub: 'B100 Final', x: 2040, y: 1090, type: 'tank' }
      ];
      edges = [
        { id: 'o1', from: 'TK-101', to: 'R-200',  kind: 'pipe' },
        { id: 'o2', from: 'TK-102', to: 'R-200',  kind: 'pipe' },
        { id: 'o3', from: 'R-200',  to: 'TK-300', kind: 'pipe' },
        { id: 'o4', from: 'TK-300', to: 'TK-401', kind: 'pipe' }
      ];
      addAllSelfLoops(false);
      applyTransitiveClosure(false);
      showGhostTransitive = false;
      activeIssueHighlight = null;
    }
  }
];

const svg = document.getElementById('factory-svg');
const nodesLayer = document.getElementById('nodes-layer');
const edgesLayer = document.getElementById('edges-layer');
const ghostLayer = document.getElementById('ghost-layer');
const particlesLayer = document.getElementById('particles-layer');
const itemsLayer = document.getElementById('items-layer');
const agvLayer = document.getElementById('agv-layer');
const playerLayer = document.getElementById('player-layer');
const robotLayer = document.getElementById('robot-layer');
const previewLine = document.getElementById('preview-line');

function svgPoint(evt) {
  const pt = svg.createSVGPoint();
  pt.x = evt.clientX;
  pt.y = evt.clientY;
  return pt.matrixTransform(svg.getScreenCTM().inverse());
}

// === PRESET PADRÃO DA PLANTA DE BIODIESEL ===
function resetPlantPreset(doRender = true) {
  nodes = [
    { id: 'TK-101',   label: 'TK-101',   sub: 'Óleo Vegetal',   x: 135, y: 140, type: 'tank' },
    { id: 'TK-102',   label: 'TK-102',   sub: 'Metanol',        x: 135, y: 300, type: 'tank' },
    { id: 'CONV-100', label: 'CONV-100', sub: 'Esteira NaOH',   x: 135, y: 455, type: 'conveyor_station' },
    { id: 'TK-103',   label: 'TK-103',   sub: 'Prep. Metóxido', x: 380, y: 360, type: 'tank' },
    { id: 'R-200',    label: 'R-200',    sub: 'Reator CSTR',    x: 420, y: 175, type: 'reactor' },
    { id: 'TK-201',   label: 'TK-201',   sub: 'Pulmão Térmico', x: 420, y: 475, type: 'tank' },
    { id: 'TK-300',   label: 'TK-300',   sub: 'Decantador',     x: 690, y: 245, type: 'separator' },
    { id: 'COL-401',  label: 'COL-401',  sub: 'Lavagem Ácida',  x: 955, y: 175, type: 'separator' },
    { id: 'TK-402',   label: 'TK-402',   sub: 'Biodiesel B100', x: 955, y: 385, type: 'tank' }
  ];
  edges = [
    { id: 'e1', from: 'TK-101',   to: 'R-200',   kind: 'pipe' },
    { id: 'e2', from: 'TK-102',   to: 'TK-103',  kind: 'pipe' },
    { id: 'e3', from: 'CONV-100', to: 'TK-103',  kind: 'conveyor' },
    { id: 'e4', from: 'TK-103',   to: 'R-200',   kind: 'pipe' },
    { id: 'e5', from: 'R-200',    to: 'TK-300',  kind: 'pipe' },
    { id: 'e6', from: 'R-200',    to: 'TK-201',  kind: 'pipe' },
    { id: 'e7', from: 'TK-300',   to: 'COL-401', kind: 'pipe' },
    { id: 'e8', from: 'COL-401',  to: 'TK-402',  kind: 'pipe' },
    { id: 'l1', from: 'TK-103',   to: 'TK-103',  kind: 'pipe' },
    { id: 'l2', from: 'R-200',    to: 'R-200',   kind: 'pipe' }
  ];
  pendingSource = null;
  activeIssueHighlight = null;
  if (doRender) renderAll();
}

function clearAll() {
  nodes = [];
  edges = [];
  pendingSource = null;
  activeIssueHighlight = null;
  renderAll();
}

// === FERRAMENTAS ===
function setTool(tool, btnEl) {
  currentTool = tool;
  pendingSource = null;
  previewLine.setAttribute('visibility', 'hidden');
  document.querySelectorAll('.hot-btn').forEach(b => b.classList.remove('active'));
  if (btnEl) btnEl.classList.add('active');

  const hints = {
    'move': '✋ Modo Mover: Arraste máquinas na grade ou passe o mouse para inspecionar.',
    'add-node': '🏭 Modo + Máquina: Clique em qualquer espaço vazio da grade para construir.',
    'add-pipe': '🛢️ Modo + Tubo: Clique na ORIGEM e depois no DESTINO (2x na mesma = auto-laço).',
    'add-conveyor': '📦 Modo + Esteira: Clique na ORIGEM e depois no DESTINO para criar esteira.',
    'add-cable': '⚡ Modo + Cabo: Clique na ORIGEM e depois no DESTINO para cabo de sinal/CLP.',
    'toggle-loop': '🔄 Modo Auto-Laço: Clique em uma máquina para ligar/desligar recirculação (a,a).',
    'delete': '🗑️ Modo Apagar: Clique em qualquer máquina, tubo, esteira ou cabo para remover.'
  };
  document.getElementById('mode-hint').textContent = hints[tool] || '';
  renderAll();
}

// === INTERAÇÃO NO MAPA ===
svg.addEventListener('mousedown', (evt) => {
  const targetNodeEl = evt.target.closest('.node-group');
  if (targetNodeEl) {
    const nodeId = targetNodeEl.dataset.id;
    if (currentTool === 'move') {
      const pt = svgPoint(evt);
      const node = nodes.find(n => n.id === nodeId);
      if (node) {
        draggingNode = node;
        dragOffset = { x: pt.x - node.x, y: pt.y - node.y };
      }
    }
    return;
  }

  // Clique no fundo vazio: no modo Mover faz o personagem andar até lá; no modo + Máquina constrói (se tiver no inventário)!
  if (evt.target.id === 'floor-bg' || evt.target.closest('.sector-zones') || evt.target.closest('#scenery-layer') || evt.target.closest('#mission-scenery-layer')) {
    closeContextMenu();
    const pt = svgPoint(evt);
    const depot = getDepotPos();
    const bounds = getWorldBounds();
    // Se clicou perto do Depósito, anda até ele e abre o menu de pegar máquina
    if (playerMode && Math.hypot(pt.x - depot.x, pt.y - depot.y) < 85) {
      ensureReachAndRun(depot.x + 95, depot.y, 'DEPÓSITO', () => {
        openDepotMenu();
      });
      return;
    }
    if (currentTool === 'move' && playerMode) {
      walkTarget = { x: Math.max(40, Math.min(bounds.w - 40, pt.x)), y: Math.max(40, Math.min(bounds.h - 40, pt.y)) };
      pendingReachAction = null;
      return;
    }
    if (currentTool === 'add-node') {
      if (playerMode && !carriedMachineType) {
        document.getElementById('mode-hint').textContent = '🎒 Inventário vazio! Vá até o DEPÓSITO (consulte o mapa!) e aperte [E] para pegar uma máquina!';
        walkTarget = { x: depot.x + 95, y: depot.y };
        pendingReachAction = () => openDepotMenu();
        return;
      }
      const tx = Math.max(60, Math.min(bounds.w - 60, Math.round(pt.x / 16) * 16));
      const ty = Math.max(60, Math.min(bounds.h - 60, Math.round(pt.y / 16) * 16));
      ensureReachAndRun(tx, ty, 'local da obra', () => {
        const typeKey = (playerMode && carriedMachineType) ? carriedMachineType : document.getElementById('new-node-type').value;
        const meta = NODE_META[typeKey];
        let newId = `${meta.prefix}-${500 + nodeCounter++}`;
        while (nodes.some(n => n.id === newId)) newId = `${meta.prefix}-${500 + nodeCounter++}`;
        nodes.push({ id: newId, label: newId, sub: meta.sub, x: tx, y: ty, type: typeKey });
        if (playerMode) {
          carriedMachineType = null;
          updateInventoryUI();
        }
        renderAll();
      });
    }
  }
});

svg.addEventListener('mousemove', (evt) => {
  const pt = svgPoint(evt);
  if (draggingNode) {
    draggingNode.x = Math.max(55, Math.min(1045, pt.x - dragOffset.x));
    draggingNode.y = Math.max(55, Math.min(605, pt.y - dragOffset.y));
    renderAll();
    return;
  }
  if (pendingSource && (currentTool === 'add-pipe' || currentTool === 'add-conveyor' || currentTool === 'add-cable')) {
    const src = nodes.find(n => n.id === pendingSource);
    if (src) {
      previewLine.setAttribute('x1', src.x);
      previewLine.setAttribute('y1', src.y);
      previewLine.setAttribute('x2', pt.x);
      previewLine.setAttribute('y2', pt.y);
      const col = currentTool === 'add-conveyor' ? '#fbbf24' : (currentTool === 'add-cable' ? '#a3e635' : '#38bdf8');
      previewLine.setAttribute('stroke', col);
      previewLine.setAttribute('visibility', 'visible');
    }
  }
});

window.addEventListener('mouseup', () => { draggingNode = null; });

function togglePlayerMode() {
  playerMode = !playerMode;
  const btn = document.getElementById('btn-player-mode');
  if (btn) {
    btn.textContent = playerMode ? '🚶 Personagem: ON' : '🖱️ Cursor Livre';
    btn.className = playerMode ? 'px-btn px-btn-green' : 'px-btn';
  }
  walkTarget = null;
  pendingReachAction = null;
}

function ensureReachAndRun(tx, ty, label, actionFn) {
  if (!playerMode) {
    actionFn();
    return;
  }
  const dist = Math.hypot(player.x - tx, player.y - ty);
  if (dist <= REACH_RADIUS) {
    actionFn();
  } else {
    walkTarget = { x: tx, y: ty };
    pendingReachAction = actionFn;
    document.getElementById('mode-hint').textContent = `🚶 Andando até ${label} para executar ação... (ou use WASD / Setas)`;
  }
}

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
  if (k === 'shift') keysPressed['shift'] = true;
  if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
    keysPressed[k] = true;
    walkTarget = null;
    pendingReachAction = null;
    closeContextMenu();
  }
  if (k === 'e' && nearbyTarget && playerMode) {
    if (nearbyTarget.kind === 'depot') openDepotMenu();
    else if (nearbyTarget.kind === 'agv') inspectAgvReport();
    else openMachineContextMenu(nearbyTarget.node);
  }
  if (k === 'escape') closeContextMenu();
});
window.addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();
  keysPressed[k] = false;
  if (k === 'shift') keysPressed['shift'] = false;
});

function updateInventoryUI() {
  const badge = document.getElementById('inv-badge');
  const st = document.getElementById('inv-status');
  if (!badge || !st) return;
  if (carriedMachineType) {
    const meta = NODE_META[carriedMachineType];
    st.textContent = `1x ${meta.sub}`;
    badge.classList.add('has-item');
  } else {
    st.textContent = 'Vazia';
    badge.classList.remove('has-item');
  }
}

function closeContextMenu() {
  const cm = document.getElementById('context-menu');
  if (cm) cm.classList.add('hidden');
}

function positionContextMenu(svgX, svgY) {
  const cm = document.getElementById('context-menu');
  const pt = svg.createSVGPoint();
  pt.x = svgX; pt.y = svgY;
  const screenPt = pt.matrixTransform(svg.getScreenCTM());
  cm.style.left = `${Math.min(window.innerWidth - 265, Math.max(12, screenPt.x + 48))}px`;
  cm.style.top = `${Math.min(window.innerHeight - 280, Math.max(60, screenPt.y - 60))}px`;
  cm.classList.remove('hidden');
}

function closeDepotShop() {
  const modal = document.getElementById('depot-shop-modal');
  if (modal) modal.classList.add('hidden');
}

function openDepotMenu() {
  closeContextMenu();
  const shelves = document.getElementById('shop-shelves');
  shelves.innerHTML = '';
  for (const [key, meta] of Object.entries(NODE_META)) {
    const slot = document.createElement('button');
    slot.className = 'shelf-slot';
    slot.innerHTML = `
      <svg viewBox="-46 -46 92 78" width="76" height="64" shape-rendering="crispEdges">
        ${buildMachineSprite(key, meta.color)}
      </svg>
      <strong>${meta.sub}</strong>
      <small>[PEGAR ${meta.prefix}]</small>
    `;
    slot.onclick = () => {
      carriedMachineType = key;
      updateInventoryUI();
      playSfx('pickup');
      closeDepotShop();
      setTool('add-node', document.querySelector('.hot-btn[data-tool="add-node"]'));
      document.getElementById('mode-hint').textContent = `🎒 Pegou ${meta.sub}! Ande até o local desejado e clique para instalar.`;
    };
    shelves.appendChild(slot);
  }
  document.getElementById('depot-shop-modal').classList.remove('hidden');
}

function openMachineContextMenu(node) {
  document.getElementById('ctx-title').textContent = `🔧 ${node.label} (${node.sub})`;
  const box = document.getElementById('ctx-actions');
  const hasLoop = edges.some(e => e.from === node.id && e.to === node.id);
  const relEdges = edges.filter(e => (e.from === node.id || e.to === node.id) && e.from !== e.to);

  box.innerHTML = '';
  const mkBtn = (label, cls, fn) => {
    const b = document.createElement('button');
    b.className = 'ctx-btn ' + (cls || '');
    b.textContent = label;
    b.onclick = () => { fn(); closeContextMenu(); };
    box.appendChild(b);
  };

  mkBtn(hasLoop ? '🔄 Desligar Auto-Laço (a,a)' : '🔄 Ligar Auto-Laço (a,a)', '', () => toggleSelfLoop(node.id));
  mkBtn('🛢️ Conectar Tubo daqui →', '', () => {
    setTool('add-pipe', document.querySelector('.hot-btn[data-tool="add-pipe"]'));
    pendingSource = node.id;
    document.getElementById('mode-hint').textContent = `Origem: ${node.id} — Agora clique na máquina de DESTINO!`;
    renderAll();
  });
  mkBtn('📦 Conectar Esteira daqui →', '', () => {
    setTool('add-conveyor', document.querySelector('.hot-btn[data-tool="add-conveyor"]'));
    pendingSource = node.id;
    document.getElementById('mode-hint').textContent = `Origem: ${node.id} — Agora clique na máquina de DESTINO!`;
    renderAll();
  });
  mkBtn('⚡ Conectar Cabo CLP daqui →', '', () => {
    setTool('add-cable', document.querySelector('.hot-btn[data-tool="add-cable"]'));
    pendingSource = node.id;
    document.getElementById('mode-hint').textContent = `Origem: ${node.id} — Agora clique na máquina de DESTINO!`;
    renderAll();
  });

  for (const e of relEdges) {
    mkBtn(`✂️ Remover ${e.from} → ${e.to}`, 'danger', () => {
      edges = edges.filter(ed => ed.id !== e.id);
      renderAll();
    });
  }

  mkBtn('🗑️ Desmontar Máquina', 'danger', () => {
    nodes = nodes.filter(n => n.id !== node.id);
    edges = edges.filter(e => e.from !== node.id && e.to !== node.id);
    renderAll();
  });

  positionContextMenu(node.x, node.y);
}

function handleNodeClick(nodeId, evt) {
  evt.stopPropagation();
  const targetNode = nodes.find(n => n.id === nodeId);
  if (!targetNode) return;

  if (currentTool === 'delete') {
    ensureReachAndRun(targetNode.x, targetNode.y, nodeId, () => {
      nodes = nodes.filter(n => n.id !== nodeId);
      edges = edges.filter(e => e.from !== nodeId && e.to !== nodeId);
      renderAll();
    });
    return;
  }
  if (currentTool === 'toggle-loop') {
    ensureReachAndRun(targetNode.x, targetNode.y, nodeId, () => {
      toggleSelfLoop(nodeId);
    });
    return;
  }
  if (currentTool === 'add-pipe' || currentTool === 'add-conveyor' || currentTool === 'add-cable') {
    const kind = currentTool === 'add-pipe' ? 'pipe' : (currentTool === 'add-conveyor' ? 'conveyor' : 'cable');
    ensureReachAndRun(targetNode.x, targetNode.y, nodeId, () => {
      if (!pendingSource) {
        pendingSource = nodeId;
        document.getElementById('mode-hint').textContent =
          `Origem: ${nodeId} — Agora clique no DESTINO (ou em ${nodeId} de novo para auto-laço).`;
        renderAll();
      } else {
        addEdge(pendingSource, nodeId, kind);
        pendingSource = null;
        previewLine.setAttribute('visibility', 'hidden');
        renderAll();
      }
    });
    return;
  }
  if (currentTool === 'move' && playerMode && !tutorialOpen) {
    ensureReachAndRun(targetNode.x, targetNode.y, nodeId, () => {
      openMachineContextMenu(targetNode);
    });
    return;
  }
  inspectNode(nodeId);
}

function handleEdgeClick(edgeId, evt) {
  evt.stopPropagation();
  const e = edges.find(ed => ed.id === edgeId);
  if (!e) return;
  if (currentTool === 'delete') {
    const n1 = nodes.find(n => n.id === e.from);
    const n2 = nodes.find(n => n.id === e.to);
    const mx = n1 && n2 ? (n1.x + n2.x) / 2 : player.x;
    const my = n1 && n2 ? (n1.y + n2.y) / 2 : player.y;
    ensureReachAndRun(mx, my, `${e.from}→${e.to}`, () => {
      edges = edges.filter(ed => ed.id !== edgeId);
      playSfx('click');
      renderAll();
    });
    return;
  }
  const tipo = e.kind === 'pipe' ? 'Tubulação Pressurizada' : (e.kind === 'conveyor' ? 'Esteira Transportadora' : 'Cabo de Sinal / CLP');
  document.getElementById('inspector-box').innerHTML =
    `<strong>Conexão:</strong> ${e.from} → ${e.to}<br>` +
    `<strong>Tipo:</strong> ${tipo}<br>` +
    `<strong>Par:</strong> (${e.from}, ${e.to}) ∈ R`;
}

function addEdge(from, to, kind = 'pipe') {
  if (edges.some(e => e.from === from && e.to === to)) return;
  stageActionsCount++;
  edges.push({ id: 'e_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), from, to, kind });
  const isConflict = from !== to && edges.some(e => e.from === to && e.to === from);
  playSfx(isConflict ? 'error' : 'connect');
}

function toggleSelfLoop(nodeId) {
  stageActionsCount++;
  const idx = edges.findIndex(e => e.from === nodeId && e.to === nodeId);
  if (idx >= 0) {
    edges.splice(idx, 1);
    playSfx('click');
  } else {
    edges.push({ id: 'loop_' + nodeId + '_' + Date.now(), from: nodeId, to: nodeId, kind: 'pipe' });
    playSfx('loop');
  }
  renderAll();
}

function inspectNode(nodeId) {
  const n = nodes.find(nd => nd.id === nodeId);
  if (!n) return;
  const outList = edges.filter(e => e.from === nodeId).map(e => e.to);
  const inList = edges.filter(e => e.to === nodeId).map(e => e.from);
  const hasLoop = edges.some(e => e.from === nodeId && e.to === nodeId);
  document.getElementById('inspector-box').innerHTML =
    `<strong>Máquina:</strong> ${n.label} (${n.sub})<br>` +
    `<strong>Auto-Laço:</strong> ${hasLoop ? '✅ Ativo' : '❌ Sem loop'}<br>` +
    `<strong>Saídas:</strong> ${outList.join(', ') || 'nenhuma'}<br>` +
    `<strong>Entradas:</strong> ${inList.join(', ') || 'nenhuma'}`;
}

// === ANÁLISE DE RELAÇÕES EM TEMPO REAL ===
function analyzeRelation() {
  const n = nodes.length;
  const ids = nodes.map(nd => nd.id);
  const hasEdge = (a, b) => edges.some(e => e.from === a && e.to === b);

  const missingLoops = ids.filter(id => !hasEdge(id, id));
  const isReflexive = n > 0 && missingLoops.length === 0;

  const missingReturns = [];
  for (const e of edges) {
    if (e.from !== e.to && !hasEdge(e.to, e.from)) missingReturns.push([e.from, e.to]);
  }
  const isSymmetric = n > 0 && missingReturns.length === 0;

  const antisymConflicts = [];
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      if (hasEdge(ids[i], ids[j]) && hasEdge(ids[j], ids[i])) antisymConflicts.push([ids[i], ids[j]]);
    }
  }
  const isAntisymmetric = n > 0 && antisymConflicts.length === 0;

  const missingTransitive = [];
  for (const a of ids) {
    for (const b of ids) {
      if (!hasEdge(a, b)) continue;
      for (const c of ids) {
        if (hasEdge(b, c) && !hasEdge(a, c)) {
          if (!missingTransitive.some(([x, y]) => x === a && y === c)) missingTransitive.push([a, c]);
        }
      }
    }
  }
  const isTransitive = n > 0 && missingTransitive.length === 0;

  let allComparable = n > 0;
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      if (!hasEdge(ids[i], ids[j]) && !hasEdge(ids[j], ids[i])) {
        allComparable = false;
        break;
      }
    }
    if (!allComparable) break;
  }

  const isPartialOrder = isReflexive && isAntisymmetric && isTransitive;
  const isTotalOrder = isPartialOrder && allComparable;
  const isEquivalence = isReflexive && isSymmetric && isTransitive;
  const isPreOrder = isReflexive && isTransitive;

  return {
    isReflexive, missingLoops,
    isSymmetric, missingReturns,
    isAntisymmetric, antisymConflicts,
    isTransitive, missingTransitive,
    isPartialOrder, isTotalOrder, isEquivalence, isPreOrder
  };
}

// === AÇÕES RÁPIDAS ===
function addAllSelfLoops(doRender = true) {
  stageActionsCount++;
  for (const n of nodes) {
    if (!edges.some(e => e.from === n.id && e.to === n.id)) {
      edges.push({ id: 'loop_' + n.id + '_' + Date.now(), from: n.id, to: n.id, kind: 'pipe' });
    }
  }
  if (doRender) renderAll();
}

function toggleGhostTransitive() {
  showGhostTransitive = !showGhostTransitive;
  playSfx('click');
  renderAll();
}

function toggleHasseDiagram() {
  showHasseDiagram = !showHasseDiagram;
  const btn = document.getElementById('btn-hasse');
  if (btn) {
    btn.textContent = showHasseDiagram ? '📐 Hasse: ATIVO (Clique p/ Normal)' : '📐 Ver Diagrama de Hasse (Aula 29)';
    btn.classList.toggle('active-hasse', showHasseDiagram);
  }
  playSfx('click');
  renderAll();
}

function applyTransitiveClosure(doRender = true) {
  stageActionsCount++;
  const ids = nodes.map(n => n.id);
  const m = ids.length;
  const reach = Array.from({ length: m }, (_, i) =>
    Array.from({ length: m }, (_, j) => edges.some(e => e.from === ids[i] && e.to === ids[j]))
  );
  for (let k = 0; k < m; k++) {
    for (let i = 0; i < m; i++) {
      for (let j = 0; j < m; j++) {
        if (reach[i][k] && reach[k][j]) reach[i][j] = true;
      }
    }
  }
  for (let i = 0; i < m; i++) {
    for (let j = 0; j < m; j++) {
      if (reach[i][j] && !edges.some(e => e.from === ids[i] && e.to === ids[j])) {
        edges.push({ id: `w_${ids[i]}_${ids[j]}`, from: ids[i], to: ids[j], kind: 'pipe' });
      }
    }
  }
  showGhostTransitive = false;
  if (doRender) renderAll();
}

function makeTotalOrder(doRender = true) {
  if (nodes.length === 0) return;
  stageActionsCount++;
  const sorted = [...nodes].sort((a, b) => (a.x - b.x) || (a.y - b.y));
  edges = [];
  for (let i = 0; i < sorted.length; i++) {
    edges.push({ id: `to_loop_${i}`, from: sorted[i].id, to: sorted[i].id, kind: 'pipe' });
    for (let j = i + 1; j < sorted.length; j++) {
      edges.push({ id: `to_${i}_${j}`, from: sorted[i].id, to: sorted[j].id, kind: 'pipe' });
    }
  }
  if (doRender) renderAll();
}

function highlightIssue(prop) {
  activeIssueHighlight = activeIssueHighlight === prop ? null : prop;
  if (prop === 'transitive') showGhostTransitive = true;
  renderAll();
}

// === RENDERIZAÇÃO PIXEL-ART ===
function renderAll() {
  clearSpotlights();
  const analysis = analyzeRelation();
  renderEdges(analysis);
  renderGhostEdges(analysis);
  renderNodes(analysis);
  renderHUD(analysis);
  updateTutorialUI(analysis);
}

function renderGhostEdges(analysis) {
  ghostLayer.innerHTML = '';
  if (!showGhostTransitive && activeIssueHighlight !== 'transitive') return;
  for (const [a, c] of analysis.missingTransitive) {
    const n1 = nodes.find(n => n.id === a);
    const n2 = nodes.find(n => n.id === c);
    if (!n1 || !n2) continue;
    const dx = n2.x - n1.x, dy = n2.y - n1.y;
    const dist = Math.hypot(dx, dy) || 1;
    const sx = n1.x + (dx / dist) * 46, sy = n1.y + (dy / dist) * 30;
    const ex = n2.x - (dx / dist) * 48, ey = n2.y - (dy / dist) * 32;
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', `M ${sx} ${sy} L ${ex} ${ey}`);
    path.setAttribute('stroke', '#c084fc');
    path.setAttribute('stroke-width', '3');
    path.setAttribute('stroke-dasharray', '6 5');
    path.setAttribute('fill', 'none');
    path.setAttribute('marker-end', 'url(#arrow-ghost)');
    ghostLayer.appendChild(path);
  }
}

function getEdgeEndpoints(e, hasReverse) {
  const n1 = nodes.find(n => n.id === e.from);
  const n2 = nodes.find(n => n.id === e.to);
  if (!n1 || !n2) return null;
  const dx = n2.x - n1.x, dy = n2.y - n1.y;
  const dist = Math.hypot(dx, dy) || 1;
  const ux = dx / dist, uy = dy / dist;
  const nx = -uy, ny = ux;
  const offset = hasReverse ? 11 : 0;
  return {
    sx: n1.x + ux * 44 + nx * offset,
    sy: n1.y + uy * 28 + ny * offset,
    ex: n2.x - ux * 46 + nx * offset,
    ey: n2.y - uy * 30 + ny * offset
  };
}

function renderEdges(analysis) {
  edgesLayer.innerHTML = '';
  const conflictSet = new Set(analysis.antisymConflicts.flatMap(([a, b]) => [`${a}|${b}`, `${b}|${a}`]));

  const hasseSkip = new Set();
  if (showHasseDiagram) {
    for (const e of edges) {
      if (e.from === e.to) { hasseSkip.add(e.id); continue; }
      const hasIntermediate = nodes.some(b =>
        b.id !== e.from && b.id !== e.to &&
        edges.some(e1 => e1.from === e.from && e1.to === b.id) &&
        edges.some(e2 => e2.from === b.id && e2.to === e.to)
      );
      if (hasIntermediate) hasseSkip.add(e.id);
    }
  }

  for (const e of edges) {
    if (hasseSkip.has(e.id)) continue;
    const n1 = nodes.find(n => n.id === e.from);
    const n2 = nodes.find(n => n.id === e.to);
    if (!n1 || !n2) continue;

    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    const isConflict = conflictSet.has(`${e.from}|${e.to}`);
    let edgeCls = 'edge-group' + (isConflict ? ' edge-conflict' : '');
    if (tutorialOpen && tutorialPhase === 'practice' && tutorialIndex === 1 && isConflict && currentTool === 'delete') {
      edgeCls += ' tut-allowed';
    }
    g.setAttribute('class', edgeCls);
    g.dataset.id = e.id;
    g.addEventListener('click', (evt) => handleEdgeClick(e.id, evt));

    if (e.from === e.to) {
      // Auto-laço ortogonal em Pixel-Art (ângulos retos de tubulação industrial)
      const d = `M ${n1.x + 10} ${n1.y - 28} L ${n1.x + 10} ${n1.y - 52} L ${n1.x + 48} ${n1.y - 52} L ${n1.x + 48} ${n1.y - 8} L ${n1.x + 32} ${n1.y - 8}`;
      const casing = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      casing.setAttribute('d', d); casing.setAttribute('fill', 'none');
      casing.setAttribute('stroke', '#0b0d11'); casing.setAttribute('stroke-width', '10');
      casing.setAttribute('stroke-linejoin', 'miter');
      casing.setAttribute('class', 'edge-casing');

      const inner = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      inner.setAttribute('d', d); inner.setAttribute('fill', 'none');
      inner.setAttribute('stroke', '#34d399'); inner.setAttribute('stroke-width', '4.5');
      inner.setAttribute('stroke-linejoin', 'miter');
      inner.setAttribute('class', 'pipe-flow');

      // Flanges pixeladas e seta discreta interna no auto-laço
      const fl = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      fl.setAttribute('x', n1.x + 6); fl.setAttribute('y', n1.y - 34);
      fl.setAttribute('width', '8'); fl.setAttribute('height', '6');
      fl.setAttribute('fill', '#64748b'); fl.setAttribute('stroke', '#0b0d11'); fl.setAttribute('stroke-width', '1');

      const chev = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      chev.setAttribute('d', `M ${n1.x + 25} ${n1.y - 55} L ${n1.x + 31} ${n1.y - 52} L ${n1.x + 25} ${n1.y - 49}`);
      chev.setAttribute('fill', 'none'); chev.setAttribute('stroke', '#ecfdf5'); chev.setAttribute('stroke-width', '1.8');
      chev.setAttribute('opacity', '0.75');

      g.appendChild(casing); g.appendChild(inner); g.appendChild(fl); g.appendChild(chev);
      edgesLayer.appendChild(g);
      continue;
    }

    const hasReverse = edges.some(other => other.from === e.to && other.to === e.from);
    const pts = getEdgeEndpoints(e, hasReverse);
    const d = `M ${pts.sx} ${pts.sy} L ${pts.ex} ${pts.ey}`;
    const angDeg = Math.atan2(pts.ey - pts.sy, pts.ex - pts.sx) * 180 / Math.PI;

    const casing = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    casing.setAttribute('d', d); casing.setAttribute('fill', 'none');
    casing.setAttribute('stroke', e.kind === 'conveyor' ? '#27272a' : (e.kind === 'cable' ? '#1a2e05' : '#0f172a'));
    casing.setAttribute('stroke-width', e.kind === 'conveyor' ? '16' : (e.kind === 'cable' ? '8' : '13'));
    casing.setAttribute('class', 'edge-casing');

    const flow = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    flow.setAttribute('d', d); flow.setAttribute('fill', 'none');
    if (isConflict) {
      flow.setAttribute('stroke', '#ef4444');
      flow.setAttribute('stroke-width', '5');
    } else if (e.kind === 'conveyor') {
      flow.setAttribute('stroke', '#f59e0b');
      flow.setAttribute('stroke-width', '8');
      flow.setAttribute('class', 'conveyor-treads');
    } else if (e.kind === 'cable') {
      flow.setAttribute('stroke', '#a3e635');
      flow.setAttribute('stroke-width', '3.5');
      flow.setAttribute('class', 'pipe-flow');
    } else {
      flow.setAttribute('stroke', '#38bdf8');
      flow.setAttribute('stroke-width', '5');
      flow.setAttribute('class', 'pipe-flow');
    }

    g.appendChild(casing); g.appendChild(flow);

    // Setas bem discretas DENTRO do duto/esteira/cabo indicando o sentido do fluxo
    for (const frac of [0.33, 0.67]) {
      const cx = pts.sx + (pts.ex - pts.sx) * frac;
      const cy = pts.sy + (pts.ey - pts.sy) * frac;
      const chev = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      chev.setAttribute('d', 'M -3 -3 L 3 0 L -3 3');
      chev.setAttribute('fill', 'none');
      chev.setAttribute('stroke', isConflict ? '#fee2e2' : (e.kind === 'conveyor' ? '#18181b' : '#f8fafc'));
      chev.setAttribute('stroke-width', e.kind === 'cable' ? '1.5' : '2');
      chev.setAttribute('opacity', '0.72');
      chev.setAttribute('transform', `translate(${cx.toFixed(1)}, ${cy.toFixed(1)}) rotate(${angDeg.toFixed(1)})`);
      g.appendChild(chev);
    }

    // Hitbox larga invisível para facilitar clique em tubos/esteiras/cabos!
    const hitbox = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    hitbox.setAttribute('d', d);
    hitbox.setAttribute('fill', 'none');
    hitbox.setAttribute('stroke', 'transparent');
    hitbox.setAttribute('stroke-width', '26');
    g.appendChild(hitbox);

    // Detalhes pixel-art nas pontas e meio (flanges / roletes / caixas de junção / válvula)
    if (e.kind === 'pipe' && !isConflict) {
      for (const [px, py] of [[pts.sx, pts.sy], [pts.ex, pts.ey]]) {
        const fl = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        fl.setAttribute('x', px - 5); fl.setAttribute('y', py - 5);
        fl.setAttribute('width', '10'); fl.setAttribute('height', '10');
        fl.setAttribute('fill', '#64748b'); fl.setAttribute('stroke', '#0b0d11'); fl.setAttribute('stroke-width', '1.5');
        g.appendChild(fl);
      }
      const mx = (pts.sx + pts.ex) / 2, my = (pts.sy + pts.ey) / 2;
      const valve = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      valve.setAttribute('x', mx - 4); valve.setAttribute('y', my - 4);
      valve.setAttribute('width', '8'); valve.setAttribute('height', '8');
      valve.setAttribute('fill', '#d97706'); valve.setAttribute('stroke', '#0b0d11'); valve.setAttribute('stroke-width', '1.5');
      g.appendChild(valve);
    } else if (e.kind === 'conveyor' && !isConflict) {
      for (const [px, py] of [[pts.sx, pts.sy], [pts.ex, pts.ey]]) {
        const roller = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        roller.setAttribute('cx', px); roller.setAttribute('cy', py); roller.setAttribute('r', '7');
        roller.setAttribute('fill', '#52525b'); roller.setAttribute('stroke', '#0b0d11'); roller.setAttribute('stroke-width', '1.5');
        g.appendChild(roller);
      }
    } else if (e.kind === 'cable' && !isConflict) {
      for (const [px, py] of [[pts.sx, pts.sy], [pts.ex, pts.ey]]) {
        const jbox = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        jbox.setAttribute('x', px - 4); jbox.setAttribute('y', py - 4);
        jbox.setAttribute('width', '8'); jbox.setAttribute('height', '8');
        jbox.setAttribute('fill', '#84cc16'); jbox.setAttribute('stroke', '#0b0d11'); jbox.setAttribute('stroke-width', '1.5');
        g.appendChild(jbox);
      }
    }

    edgesLayer.appendChild(g);
  }
}

function buildMachineSprite(type, color) {
  // Desenhos Pixel-Art individuais para cada tipo de máquina
  if (type === 'reactor') {
    return `
      <!-- Pés de sustentação -->
      <rect x="-26" y="16" width="8" height="10" fill="#475569" stroke="#0b0d11" stroke-width="1.5"/>
      <rect x="18" y="16" width="8" height="10" fill="#475569" stroke="#0b0d11" stroke-width="1.5"/>
      <!-- Motor do Agitador no topo -->
      <rect x="-10" y="-44" width="20" height="10" fill="#64748b" stroke="#0b0d11" stroke-width="1.5"/>
      <rect x="-3" y="-34" width="6" height="8" fill="#94a3b8"/>
      <!-- Vaso do Reator CSTR -->
      <rect x="-28" y="-26" width="56" height="44" fill="#334155" stroke="#0b0d11" stroke-width="2" class="node-frame"/>
      <rect x="-22" y="-30" width="44" height="6" fill="#475569" stroke="#0b0d11" stroke-width="1.5"/>
      <!-- Jaqueta Térmica / Serpentina -->
      <rect x="-32" y="-14" width="6" height="24" fill="#ef4444" stroke="#0b0d11" stroke-width="1.5"/>
      <rect x="26" y="-14" width="6" height="24" fill="#ef4444" stroke="#0b0d11" stroke-width="1.5"/>
      <!-- Visor da Reação (Núcleo Quente) -->
      <rect x="-14" y="-16" width="28" height="22" fill="#0f172a" stroke="#64748b" stroke-width="1.5"/>
      <rect x="-11" y="-6" width="22" height="10" fill="#f97316"/>
      <rect x="-7" y="-12" width="4" height="4" fill="#fde047"/>
      <rect x="4" y="-10" width="4" height="4" fill="#fde047"/>
      <!-- Manômetro PT-201 -->
      <circle cx="18" cy="-22" r="5" fill="#f8fafc" stroke="#0b0d11" stroke-width="1.5"/>
      <line x1="18" y1="-22" x2="21" y2="-24" stroke="#ef4444" stroke-width="1.5"/>
    `;
  }
  if (type === 'conveyor_station') {
    return `
      <!-- Base da Esteira -->
      <rect x="-34" y="6" width="68" height="16" fill="#3f3f46" stroke="#0b0d11" stroke-width="2" class="node-frame"/>
      <!-- Roletes -->
      <circle cx="-24" cy="14" r="4" fill="#a1a1aa" stroke="#0b0d11" stroke-width="1.2"/>
      <circle cx="-8" cy="14" r="4" fill="#a1a1aa" stroke="#0b0d11" stroke-width="1.2"/>
      <circle cx="8" cy="14" r="4" fill="#a1a1aa" stroke="#0b0d11" stroke-width="1.2"/>
      <circle cx="24" cy="14" r="4" fill="#a1a1aa" stroke="#0b0d11" stroke-width="1.2"/>
      <!-- Funil / Caixa de Catalisador NaOH -->
      <polygon points="-24,-24 24,-24 16,6 -16,6" fill="#d97706" stroke="#0b0d11" stroke-width="2"/>
      <rect x="-14" y="-18" width="28" height="10" fill="#fef08a" stroke="#0b0d11" stroke-width="1.5"/>
    `;
  }
  if (type === 'separator') {
    return `
      <!-- Pés -->
      <rect x="-22" y="10" width="6" height="16" fill="#475569" stroke="#0b0d11" stroke-width="1.5"/>
      <rect x="16" y="10" width="6" height="16" fill="#475569" stroke="#0b0d11" stroke-width="1.5"/>
      <!-- Vaso Decantador Cônico -->
      <rect x="-24" y="-28" width="48" height="30" fill="#3b3054" stroke="#0b0d11" stroke-width="2" class="node-frame"/>
      <polygon points="-24,2 24,2 6,22 -6,22" fill="#2e2444" stroke="#0b0d11" stroke-width="2"/>
      <!-- Visor Bifásico (Biodiesel em cima, Glicerina embaixo) -->
      <rect x="-10" y="-20" width="20" height="22" fill="#0f172a" stroke="#94a3b8" stroke-width="1.5"/>
      <rect x="-8" y="-18" width="16" height="10" fill="#fbbf24"/>
      <rect x="-8" y="-8" width="16" height="8" fill="#78350f"/>
    `;
  }
  if (type === 'pump') {
    return `
      <!-- Base -->
      <rect x="-30" y="12" width="60" height="8" fill="#334155" stroke="#0b0d11" stroke-width="1.5"/>
      <!-- Motor Elétrico Aletado -->
      <rect x="-26" y="-12" width="28" height="24" fill="#059669" stroke="#0b0d11" stroke-width="2" class="node-frame"/>
      <line x1="-22" y1="-6" x2="-4" y2="-6" stroke="#064e3b" stroke-width="2"/>
      <line x1="-22" y1="0" x2="-4" y2="0" stroke="#064e3b" stroke-width="2"/>
      <line x1="-22" y1="6" x2="-4" y2="6" stroke="#064e3b" stroke-width="2"/>
      <!-- Voluta Centrífuga -->
      <circle cx="14" cy="0" r="14" fill="#10b981" stroke="#0b0d11" stroke-width="2"/>
      <circle cx="14" cy="0" r="5" fill="#064e3b"/>
      <rect x="10" y="-22" width="8" height="10" fill="#64748b" stroke="#0b0d11" stroke-width="1.5"/>
    `;
  }
  // Padrão: Tanque Cilíndrico Industrial (tank)
  return `
    <!-- Pés -->
    <rect x="-22" y="16" width="7" height="10" fill="#475569" stroke="#0b0d11" stroke-width="1.5"/>
    <rect x="15" y="16" width="7" height="10" fill="#475569" stroke="#0b0d11" stroke-width="1.5"/>
    <!-- Corpo do Tanque -->
    <rect x="-26" y="-26" width="52" height="44" fill="#273549" stroke="#0b0d11" stroke-width="2" class="node-frame"/>
    <rect x="-20" y="-32" width="40" height="6" fill="#3b4f6b" stroke="#0b0d11" stroke-width="1.5"/>
    <!-- Anéis estruturais -->
    <line x1="-26" y1="-10" x2="26" y2="-10" stroke="#1e293b" stroke-width="2"/>
    <line x1="-26" y1="6" x2="26" y2="6" stroke="#1e293b" stroke-width="2"/>
    <!-- Visor de Nível -->
    <rect x="-7" y="-18" width="14" height="28" fill="#0f172a" stroke="#64748b" stroke-width="1.5"/>
    <rect x="-5" y="-6" width="10" height="14" fill="${color}"/>
  `;
}

function renderNodes(analysis) {
  nodesLayer.innerHTML = '';
  const missingLoopSet = new Set(analysis.missingLoops);
  const needLoopSpotlight = tutorialOpen && (
    (tutorialPhase === 'demo' && tutorialIndex === 0) ||
    (tutorialPhase === 'practice' && tutorialIndex === 0 && currentTool === 'toggle-loop')
  );

  for (const n of nodes) {
    const meta = NODE_META[n.type] || NODE_META.tank;
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    let cls = 'node-group';
    if (pendingSource === n.id) cls += ' selected';
    if (activeIssueHighlight === 'reflexive' && missingLoopSet.has(n.id)) cls += ' issue-missing-loop';
    if (needLoopSpotlight && missingLoopSet.has(n.id)) cls += ' spotlight-node tut-allowed';

    g.setAttribute('class', cls);
    g.dataset.id = n.id;
    g.setAttribute('transform', `translate(${n.x}, ${n.y})`);
    g.addEventListener('click', (evt) => handleNodeClick(n.id, evt));
    g.addEventListener('mouseenter', () => {
      if (!draggingNode && currentTool === 'move') inspectNode(n.id);
    });

    // Sprite Pixel-Art do equipamento + Placa de identificação embaixo
    g.innerHTML = buildMachineSprite(n.type, meta.color) + `
      <rect x="-42" y="25" width="84" height="22" fill="#0f172a" stroke="${meta.color}" stroke-width="1.5"/>
      <text x="0" y="35" text-anchor="middle" fill="#f8fafc" font-family="JetBrains Mono" font-size="10" font-weight="700">${n.label}</text>
      <text x="0" y="44" text-anchor="middle" fill="#94a3b8" font-family="JetBrains Mono" font-size="7.5">${n.sub}</text>
    `;
    nodesLayer.appendChild(g);
  }
}

// === PERSONAGEM NO MAPA (COLISÃO SÓLIDA, VELOCIDADE NATURAL & PROMPT [E]) ===
function collidesWithSolid(px, py, ignoreEntities = false) {
  const pr = 12;
  // Colisão sólida com todas as máquinas
  for (const n of nodes) {
    if (Math.abs(px - n.x) < (44 + pr) && Math.abs(py - n.y) < (28 + pr)) {
      return true;
    }
  }
  if (!ignoreEntities) {
    // Colisão física com Robô CL-P8 e AGV-SAMPLER
    if (Math.hypot(px - robot.x, py - robot.y) < 26) return true;
    if (Math.abs(px - agv.x) < 28 && Math.abs(py - agv.y) < 18) return true;
  }
  if (isExpandedFactory()) {
    // Colisão com paredes da fábrica (estilo Among Us)
    for (const w of MISSION_WALLS) {
      if (px > w.x - pr && px < w.x + w.w + pr && py > w.y - pr && py < w.y + w.h + pr) {
        return true;
      }
    }
    // Balcão do Depósito no Almoxarifado (140..300, 984..1056)
    if (px > 140 - pr && px < 300 + pr && py > 984 - pr && py < 1056 + pr) {
      return true;
    }
  } else {
    // Colisão sólida com o Depósito (x: 32..168, y: 534..592)
    if (px > 32 - pr && px < 168 + pr && py > 534 - pr && py < 592 + pr) {
      return true;
    }
  }
  return false;
}

function movePlayerWithCollision(dx, dy) {
  const bounds = getWorldBounds();
  const nx = Math.max(30, Math.min(bounds.w - 30, player.x + dx));
  if (!collidesWithSolid(nx, player.y)) player.x = nx;
  else player.vx = 0;
  const ny = Math.max(40, Math.min(bounds.h - 30, player.y + dy));
  if (!collidesWithSolid(player.x, ny)) player.y = ny;
  else player.vy = 0;
}

function updatePlayerMovement() {
  if (!playerMode) {
    playerLayer.innerHTML = '';
    nearbyTarget = null;
    return;
  }
  const baseSpeed = isExpandedFactory() ? 4.8 : 3.8;
  const speed = keysPressed['shift'] ? baseSpeed * 1.4 : baseSpeed;
  let ix = 0, iy = 0;
  if (keysPressed['w'] || keysPressed['arrowup']) iy -= 1;
  if (keysPressed['s'] || keysPressed['arrowdown']) iy += 1;
  if (keysPressed['a'] || keysPressed['arrowleft']) ix -= 1;
  if (keysPressed['d'] || keysPressed['arrowright']) ix += 1;

  if (ix !== 0 || iy !== 0) {
    const len = Math.hypot(ix, iy);
    const tx = (ix / len) * speed;
    const ty = (iy / len) * speed;
    player.vx += (tx - player.vx) * 0.35;
    player.vy += (ty - player.vy) * 0.35;
    movePlayerWithCollision(player.vx, player.vy);
    if (ix !== 0) player.facing = ix > 0 ? 1 : -1;
    player.walking = true;
    player.walkStep += 0.24;
  } else if (walkTarget) {
    const dx = walkTarget.x - player.x;
    const dy = walkTarget.y - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= (pendingReachAction ? REACH_RADIUS - 20 : 10)) {
      walkTarget = null;
      player.vx = 0;
      player.vy = 0;
      player.walking = false;
      if (pendingReachAction) {
        const fn = pendingReachAction;
        pendingReachAction = null;
        fn();
      }
    } else {
      const prevX = player.x, prevY = player.y;
      const tx = (dx / dist) * speed;
      const ty = (dy / dist) * speed;
      player.vx += (tx - player.vx) * 0.38;
      player.vy += (ty - player.vy) * 0.38;
      movePlayerWithCollision(player.vx, player.vy);
      if (Math.hypot(player.x - prevX, player.y - prevY) < 0.25) {
        walkTarget = null;
        player.vx = 0;
        player.vy = 0;
      }
      if (Math.abs(dx) > 1) player.facing = dx > 0 ? 1 : -1;
      player.walking = true;
      player.walkStep += 0.24;
    }
  } else {
    // Inércia suave ao parar
    player.vx *= 0.72;
    player.vy *= 0.72;
    if (Math.hypot(player.vx, player.vy) > 0.15) {
      movePlayerWithCollision(player.vx, player.vy);
      player.walking = true;
      player.walkStep += 0.14;
    } else {
      player.vx = 0;
      player.vy = 0;
      player.walking = false;
    }
  }

  // Empurrão físico se o AGV-SAMPLER encostar no jogador parado
  if (Math.abs(player.x - agv.x) < 28 && Math.abs(player.y - agv.y) < 18) {
    const pushY = player.y <= agv.y ? -4 : 4;
    if (!collidesWithSolid(player.x, player.y + pushY, true)) player.y += pushY;
  }

  // Detecta máquina ou Depósito mais próximo para exibir "[E] Opções"
  nearbyTarget = null;
  let bestD = 105;
  for (const n of nodes) {
    const d = Math.hypot(player.x - n.x, player.y - n.y);
    if (d < bestD) {
      bestD = d;
      nearbyTarget = { kind: 'node', node: n, x: n.x, y: n.y, label: n.label };
    }
  }
  const depot = getDepotPos();
  const dDepot = Math.hypot(player.x - depot.x, player.y - depot.y);
  if (dDepot < 110 && dDepot < bestD) {
    bestD = dDepot;
    nearbyTarget = { kind: 'depot', x: depot.x, y: depot.y, label: 'DEPÓSITO' };
  }
  const dAgv = Math.hypot(player.x - agv.x, player.y - agv.y);
  if (dAgv < 85 && dAgv < bestD) {
    nearbyTarget = { kind: 'agv', x: agv.x, y: agv.y, label: 'AGV-SAMPLER' };
  }

  const legOffset = player.walking ? Math.sin(player.walkStep) * 3 : 0;
  const bob = player.walking ? Math.abs(Math.cos(player.walkStep)) * 1.8 : 0;
  const promptSvg = (nearbyTarget && (!tutorialOpen || tutorialPhase === 'practice')) ? `
    <g transform="translate(${nearbyTarget.x}, ${nearbyTarget.y - 46})">
      <rect x="-56" y="-12" width="112" height="20" fill="#0f172a" stroke="#34d399" stroke-width="2"/>
      <text x="0" y="2" text-anchor="middle" fill="#6ee7b7" font-family="JetBrains Mono" font-size="9" font-weight="700">[E] Opções (${nearbyTarget.label})</text>
    </g>
  ` : '';

  playerLayer.innerHTML = promptSvg + `
    <g transform="translate(${player.x.toFixed(1)}, ${player.y.toFixed(1)})">
      <circle cx="0" cy="0" r="${REACH_RADIUS}" fill="rgba(251, 191, 36, 0.04)" stroke="#fbbf24" stroke-width="1.5" stroke-dasharray="6,6" opacity="0.45"/>
      <ellipse cx="0" cy="18" rx="12" ry="4" fill="rgba(0,0,0,0.55)"/>
      <g transform="translate(0, ${(-bob).toFixed(1)}) scale(${player.facing}, 1)">
        <rect x="-7" y="${8 + legOffset}" width="5" height="9" fill="#1e3a8a" stroke="#0b0d11" stroke-width="1"/>
        <rect x="2" y="${8 - legOffset}" width="5" height="9" fill="#1e3a8a" stroke="#0b0d11" stroke-width="1"/>
        <rect x="-9" y="-5" width="18" height="14" fill="#ea580c" stroke="#0b0d11" stroke-width="1.5"/>
        <rect x="-5" y="-5" width="3" height="14" fill="#fde047"/>
        <rect x="2" y="-5" width="3" height="14" fill="#fde047"/>
        <rect x="-7" y="-17" width="14" height="12" fill="#fdba74" stroke="#0b0d11" stroke-width="1.5"/>
        <rect x="0" y="-14" width="6" height="4" fill="#38bdf8"/>
        <rect x="-9" y="-23" width="18" height="6" fill="#fbbf24" stroke="#0b0d11" stroke-width="1.5"/>
        <rect x="-6" y="-25" width="12" height="3" fill="#fde047"/>
      </g>
      <rect x="-34" y="-38" width="68" height="12" fill="#0f172a" stroke="#fbbf24" stroke-width="1"/>
      <text x="0" y="-29" text-anchor="middle" fill="#fde047" font-family="JetBrains Mono" font-size="7.5" font-weight="700">ENG. VOCÊ</text>
    </g>
  `;
}

function updateRobotMovement() {
  if (robot.waypoints.length > 0) {
    const wp = robot.waypoints[0];
    const dx = wp.x - robot.x;
    const dy = wp.y - robot.y;
    const dist = Math.hypot(dx, dy);
    const rSpeed = 4.0;
    if (dist <= 6) {
      robot.x = wp.x;
      robot.y = wp.y;
      robot.waypoints.shift();
      if (wp.onArrive) wp.onArrive();
    } else {
      const rx = (dx / dist) * rSpeed;
      const ry = (dy / dist) * rSpeed;
      if (!collidesWithSolid(robot.x + rx, robot.y, true)) robot.x += rx;
      if (!collidesWithSolid(robot.x, robot.y + ry, true)) robot.y += ry;
      if (Math.abs(dx) > 0.5) robot.facing = dx > 0 ? 1 : -1;
      robot.walking = true;
      robot.walkStep += 0.22;
    }
  } else {
    robot.walking = false;
  }

  const bob = robot.walking ? Math.abs(Math.sin(robot.walkStep)) * 2 : 0;
  robotLayer.innerHTML = `
    <g transform="translate(${robot.x.toFixed(1)}, ${robot.y.toFixed(1)})">
      <ellipse cx="0" cy="18" rx="13" ry="4" fill="rgba(0,0,0,0.55)"/>
      <g transform="translate(0, ${(-bob).toFixed(1)}) scale(${robot.facing}, 1)">
        <!-- Esteiras / Rodas do Robô -->
        <rect x="-11" y="10" width="22" height="7" fill="#1e293b" stroke="#0b0d11" stroke-width="1.5"/>
        <circle cx="-6" cy="13.5" r="2.5" fill="#64748b"/>
        <circle cx="6" cy="13.5" r="2.5" fill="#64748b"/>
        <!-- Corpo Metálico -->
        <rect x="-10" y="-4" width="20" height="14" fill="#334155" stroke="#0b0d11" stroke-width="1.5"/>
        <rect x="-5" y="0" width="10" height="6" fill="#0f172a"/>
        <rect x="-3" y="2" width="4" height="2" fill="#fbbf24"/>
        <!-- Cabeça + Visor Ciano -->
        <rect x="-9" y="-17" width="18" height="12" fill="#475569" stroke="#0b0d11" stroke-width="1.5"/>
        <rect x="-5" y="-14" width="11" height="5" fill="#0f172a"/>
        <rect x="-3" y="-13" width="3" height="3" fill="#38bdf8"/>
        <rect x="2" y="-13" width="3" height="3" fill="#38bdf8"/>
        <!-- Antena -->
        <rect x="-1" y="-23" width="2" height="6" fill="#94a3b8"/>
        <rect x="-3" y="-25" width="6" height="3" fill="#38bdf8"/>
      </g>
      <rect x="-34" y="-39" width="68" height="12" fill="#0f172a" stroke="#38bdf8" stroke-width="1"/>
      <text x="0" y="-30" text-anchor="middle" fill="#38bdf8" font-family="JetBrains Mono" font-size="7.5" font-weight="700">ROBÔ CL-P8</text>
    </g>
  `;
}

// === LOOP DE ANIMAÇÃO DE ITENS NAS ESTEIRAS E TUBOS (ESTILO FACTORIO) ===
function animateFactoryItems() {
  animPhase = (animPhase + 0.008) % 1;
  itemsLayer.innerHTML = '';
  updatePlayerMovement();
  updateRobotMovement();
  updateFactoryCamera();
  updateAGVPatrol();
  updateParticles();
  if (isExpandedFactory()) {
    updateMissionWorldAnimations();
    updateMinimap();
  }

  for (const e of edges) {
    if (e.from === e.to) continue;
    if (showHasseDiagram && nodes.some(b =>
      b.id !== e.from && b.id !== e.to &&
      edges.some(e1 => e1.from === e.from && e1.to === b.id) &&
      edges.some(e2 => e2.from === b.id && e2.to === e.to)
    )) continue;
    const hasReverse = edges.some(other => other.from === e.to && other.to === e.from);
    const pts = getEdgeEndpoints(e, hasReverse);
    if (!pts) continue;

    // Desenha 2 itens/gotas se movendo continuamente na esteira/tubo
    for (let k = 0; k < 2; k++) {
      const t = (animPhase + k * 0.5) % 1;
      const ix = pts.sx + (pts.ex - pts.sx) * t;
      const iy = pts.sy + (pts.ey - pts.sy) * t;

      const item = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      const size = e.kind === 'conveyor' ? 8 : (e.kind === 'cable' ? 4 : 5);
      item.setAttribute('x', ix - size / 2);
      item.setAttribute('y', iy - size / 2);
      item.setAttribute('width', size);
      item.setAttribute('height', size);
      item.setAttribute('fill', e.kind === 'conveyor' ? '#fef08a' : (e.kind === 'cable' ? '#d9f99d' : '#bae6fd'));
      item.setAttribute('stroke', '#0f172a');
      item.setAttribute('stroke-width', '1');
      item.setAttribute('pointer-events', 'none');
      itemsLayer.appendChild(item);
    }
  }
  requestAnimationFrame(animateFactoryItems);
}

function inspectAgvReport() {
  const a = analyzeRelation();
  playSfx('pickup');
  const setor = agv.x < 700 ? 'Setor 100 (Insumos)' : (agv.x < 1480 ? 'Setor 200 (Reator)' : 'Setor 300/400 (B100)');
  document.getElementById('inspector-box').innerHTML =
    `<strong>🤖 AGV-SAMPLER (Telemetria):</strong><br>` +
    `<strong>Última Amostra:</strong> ${setor}<br>` +
    `<strong>Auto-laços faltando:</strong> ${a.missingLoops.length ? a.missingLoops.join(', ') : '✅ Nenhum'}<br>` +
    `<strong>Contra-fluxos:</strong> ${a.antisymConflicts.length ? '🚨 ' + a.antisymConflicts.map(p => p.join('↔')).join(', ') : '✅ Nenhum'}`;
  document.getElementById('mode-hint').textContent = `🤖 AGV-SAMPLER analisou ${setor}! Veja o relatório no Inspetor à direita.`;
}

function updateAGVPatrol() {
  if (!agvLayer) return;
  const expanded = isExpandedFactory();
  const minX = expanded ? 160 : 220;
  const maxX = expanded ? 2040 : 1030;
  const stops = expanded ? [360, 1090, 1840] : [290, 560, 880];
  agv.y = expanded ? 640 : 568;
  if (agv.pauseTicks > 0) {
    agv.pauseTicks--;
  } else {
    agv.x += agv.dir * (expanded ? 1.8 : 1.15);
    if (agv.x >= maxX) { agv.x = maxX; agv.dir = -1; agv.visitedStop = -1; }
    if (agv.x <= minX) { agv.x = minX; agv.dir = 1; agv.visitedStop = -1; }
    stops.forEach((sx, idx) => {
      if (agv.visitedStop !== idx && Math.abs(agv.x - sx) < 2) {
        agv.visitedStop = idx;
        agv.pauseTicks = 55;
      }
    });
  }
  const beaconColor = agv.pauseTicks > 0 ? '#38bdf8' : '#f59e0b';
  const vialColor = agv.x < 700 ? '#38bdf8' : (agv.x < 1480 ? '#f87171' : '#34d399');
  const statusTxt = agv.pauseTicks > 0 ? 'COLETANDO AMOSTRA...' : 'AGV-SAMPLER';
  agvLayer.innerHTML = `
    <g transform="translate(${agv.x.toFixed(1)}, ${agv.y}) scale(${agv.dir}, 1)">
      <ellipse cx="0" cy="11" rx="20" ry="4" fill="#000" opacity="0.35"/>
      <rect x="-18" y="-2" width="36" height="11" fill="#f59e0b" stroke="#0b0d11" stroke-width="1.5"/>
      <rect x="-14" y="-8" width="16" height="6" fill="#475569" stroke="#0b0d11" stroke-width="1"/>
      <rect x="-11" y="-13" width="6" height="5" fill="${vialColor}" stroke="#0b0d11" stroke-width="1"/>
      <rect x="4" y="-7" width="8" height="5" fill="#bae6fd" stroke="#0b0d11" stroke-width="1"/>
      <rect x="-4" y="-12" width="5" height="4" fill="${beaconColor}"/>
      <circle cx="-11" cy="10" r="4" fill="#0f172a" stroke="#94a3b8" stroke-width="1.5"/>
      <circle cx="11" cy="10" r="4" fill="#0f172a" stroke="#94a3b8" stroke-width="1.5"/>
    </g>
    <text x="${agv.x.toFixed(1)}" y="${agv.y - 18}" text-anchor="middle" fill="${agv.pauseTicks > 0 ? '#38bdf8' : '#fbbf24'}" font-family="JetBrains Mono" font-size="7" font-weight="700">${statusTxt}</text>
  `;
}

function updateFactoryCamera() {
  if (!isExpandedFactory()) return;
  const camW = 960, camH = 560;
  const targetX = Math.max(0, Math.min(2200 - camW, player.x - camW / 2));
  const targetY = Math.max(0, Math.min(1280 - camH, player.y - camH / 2));
  cam.x += (targetX - cam.x) * 0.14;
  cam.y += (targetY - cam.y) * 0.14;
  svg.setAttribute('viewBox', `${cam.x.toFixed(1)} ${cam.y.toFixed(1)} ${camW} ${camH}`);
}

function updateMissionWorldAnimations() {
  const animLayer = document.getElementById('mission-anim-layer');
  if (!animLayer) return;
  const t = Date.now() * 0.001;
  const analysis = analyzeRelation();
  const fanAngle = (t * 220) % 360;
  const craneX = 1100 + Math.sin(t * 0.35) * 820;

  // DRONE-02 funcional: voa até máquina com falha (conflito/sem loop) para escanear com laser!
  const faultId = (analysis.antisymConflicts[0] && analysis.antisymConflicts[0][0]) || analysis.missingLoops[0];
  const faultNode = faultId ? nodes.find(n => n.id === faultId) : null;
  if (faultNode) {
    drone.x += (faultNode.x - drone.x) * 0.03;
    drone.y += (faultNode.y - 68 - drone.y) * 0.03;
  } else {
    drone.t += 0.015;
    drone.x += ((1100 + Math.cos(drone.t) * 780) - drone.x) * 0.06;
    drone.y += ((260 + Math.sin(drone.t * 2) * 110) - drone.y) * 0.06;
  }

  const blinkOn = Math.floor(t * 3) % 2 === 0;
  const alertColor = !analysis.isAntisymmetric ? (blinkOn ? '#ef4444' : '#7f1d1d')
    : (analysis.isPartialOrder ? '#22c55e' : (blinkOn ? '#f59e0b' : '#78350f'));
  const armAngle = edges.length > 0 ? Math.sin(t * 2.2) * 28 : 0;
  const flameH = 14 + Math.sin(t * 14) * 5;

  // Turbinas, Chama da Caldeira, Braço Robótico B100, Ponte Rolante, LEDs CLP, Drone Inspetor Funcional e Sirenes
  animLayer.innerHTML = `
    <!-- Chama animada da Caldeira Auxiliar (Casa de Bombas) -->
    <g transform="translate(875, 900)">
      <rect x="-26" y="-20" width="52" height="32" fill="#0f172a" stroke="#475569" stroke-width="2"/>
      <rect x="-18" y="${10 - flameH}" width="12" height="${flameH}" fill="#f97316"/>
      <rect x="-4" y="${10 - flameH * 1.15}" width="12" height="${flameH * 1.15}" fill="#fbbf24"/>
      <rect x="8" y="${10 - flameH * 0.85}" width="10" height="${flameH * 0.85}" fill="#ef4444"/>
    </g>
    <!-- Braço Robótico B100 funcional na Expedição -->
    <g transform="translate(2052, 438)">
      <rect x="-14" y="-8" width="28" height="16" fill="#334155" stroke="#0b0d11" stroke-width="2"/>
      <g transform="rotate(${armAngle.toFixed(1)})">
        <rect x="-4" y="-34" width="8" height="30" fill="#fbbf24" stroke="#0b0d11" stroke-width="1.5"/>
        <rect x="-8" y="-40" width="16" height="8" fill="#10b981" stroke="#0b0d11" stroke-width="1"/>
      </g>
      <text x="0" y="20" text-anchor="middle" fill="#34d399" font-family="JetBrains Mono" font-size="7" font-weight="700">BRAÇO-01</text>
    </g>
    <!-- Turbinas de Resfriamento (Casa de Bombas) -->
    <g transform="translate(1150, 920)">
      <circle r="38" fill="#0f172a" stroke="#475569" stroke-width="3"/>
      <g transform="rotate(${fanAngle.toFixed(0)})">
        <rect x="-5" y="-30" width="10" height="60" fill="#38bdf8" opacity="0.8"/>
        <rect x="-30" y="-5" width="60" height="10" fill="#38bdf8" opacity="0.8"/>
      </g>
      <circle r="8" fill="#1e293b" stroke="#94a3b8" stroke-width="2"/>
    </g>
    <g transform="translate(1310, 920)">
      <circle r="32" fill="#0f172a" stroke="#475569" stroke-width="3"/>
      <g transform="rotate(${(-fanAngle * 1.2).toFixed(0)})">
        <rect x="-4" y="-25" width="8" height="50" fill="#34d399" opacity="0.8"/>
        <rect x="-25" y="-4" width="50" height="8" fill="#34d399" opacity="0.8"/>
      </g>
      <circle r="7" fill="#1e293b" stroke="#94a3b8" stroke-width="2"/>
    </g>
    <!-- LEDs piscantes dos Racks CLP (Sala CLP) -->
    ${[0, 1, 2, 3, 4].map(i => `
      <rect x="1552" y="${855 + i * 26}" width="10" height="6" fill="${(i + Math.floor(t * 4)) % 2 === 0 ? '#22c55e' : '#38bdf8'}"/>
      <rect x="1642" y="${855 + i * 26}" width="10" height="6" fill="${(i + Math.floor(t * 5)) % 3 === 0 ? '#fbbf24' : '#38bdf8'}"/>
    `).join('')}
    <!-- Sirenes de Status das Salas -->
    <circle cx="660" cy="48" r="9" fill="${alertColor}" opacity="0.9"/>
    <circle cx="1450" cy="48" r="9" fill="${alertColor}" opacity="0.9"/>
    <circle cx="2150" cy="48" r="9" fill="${alertColor}" opacity="0.9"/>
    <!-- Ponte Rolante (Overhead Crane) no Corredor Central -->
    <g transform="translate(${craneX.toFixed(1)}, 556)" opacity="0.82">
      <rect x="-42" y="0" width="84" height="14" fill="#d97706" stroke="#000" stroke-width="2"/>
      <rect x="-12" y="14" width="24" height="18" fill="#fbbf24" stroke="#000" stroke-width="1.5"/>
      <text x="0" y="10" text-anchor="middle" fill="#000" font-family="JetBrains Mono" font-size="7" font-weight="700">PONTE ROLANTE</text>
    </g>
    <!-- Drone Inspetor Funcional com Laser de Scan -->
    <g transform="translate(${drone.x.toFixed(1)}, ${drone.y.toFixed(1)})">
      <polygon points="0,6 -16,58 16,58" fill="${faultNode ? '#ef4444' : '#38bdf8'}" opacity="${blinkOn ? '0.28' : '0.12'}"/>
      <ellipse cx="0" cy="24" rx="14" ry="5" fill="#000" opacity="0.3"/>
      <rect x="-14" y="-6" width="28" height="12" rx="4" fill="#334155" stroke="${faultNode ? '#ef4444' : '#38bdf8'}" stroke-width="1.5"/>
      <circle cx="-12" cy="-8" r="6" fill="none" stroke="#94a3b8" stroke-width="1.5" stroke-dasharray="4 2"/>
      <circle cx="12" cy="-8" r="6" fill="none" stroke="#94a3b8" stroke-width="1.5" stroke-dasharray="4 2"/>
      <circle cx="0" cy="0" r="3" fill="${faultNode ? '#ef4444' : (blinkOn ? '#38bdf8' : '#22c55e')}"/>
      <text x="0" y="-16" text-anchor="middle" fill="${faultNode ? '#fca5a5' : '#7dd3fc'}" font-family="JetBrains Mono" font-size="7" font-weight="700">${faultNode ? 'SCAN: ' + faultNode.id + '!' : 'DRONE-02 OK'}</text>
    </g>
  `;
}

function updateMinimap() {
  const miniSvg = document.getElementById('minimap-svg');
  const roomLbl = document.getElementById('minimap-room-lbl');
  if (!miniSvg) return;
  if (roomLbl) roomLbl.textContent = getCurrentRoomName(player.x, player.y);

  const analysis = analyzeRelation();
  const conflictIds = new Set(analysis.antisymConflicts.flat());
  const missingLoopIds = new Set(analysis.missingLoops);
  const depot = getDepotPos();

  const roomsSvg = MISSION_ROOMS.map(r =>
    `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="#17202c" stroke="#334155" stroke-width="8"/>`
  ).join('');
  const nodesSvg = nodes.map(n => {
    const hasErr = conflictIds.has(n.id) || missingLoopIds.has(n.id);
    return `<circle cx="${n.x}" cy="${n.y}" r="26" fill="${hasErr ? '#ef4444' : '#38bdf8'}" stroke="#fff" stroke-width="6"/>`;
  }).join('');

  miniSvg.innerHTML = `
    ${roomsSvg}
    <rect x="${depot.x - 45}" y="${depot.y - 30}" width="90" height="60" fill="#f59e0b"/>
    ${nodesSvg}
    <circle cx="${agv.x}" cy="${agv.y}" r="22" fill="#fbbf24"/>
    <circle cx="${robot.x}" cy="${robot.y}" r="26" fill="#60a5fa"/>
    <circle cx="${player.x}" cy="${player.y}" r="36" fill="#22c55e" stroke="#fff" stroke-width="10"/>
  `;
}

function updateParticles() {
  if (!particlesLayer) return;
  const now = Date.now();
  const analysis = analyzeRelation();
  if (now - lastParticleSpawn > 240 && particles.length < 18) {
    lastParticleSpawn = now;
    const reactor = nodes.find(n => n.id === 'R-200') || nodes[0];
    if (reactor) {
      if (!analysis.isAntisymmetric) {
        particles.push({
          x: reactor.x + (Math.random() - 0.5) * 36,
          y: reactor.y - 24,
          vy: -0.6 - Math.random() * 0.5,
          life: 1,
          color: Math.random() > 0.5 ? '#ef4444' : '#f59e0b',
          size: 5
        });
      } else if (analysis.isPartialOrder) {
        particles.push({
          x: reactor.x + (Math.random() - 0.5) * 44,
          y: reactor.y - 24,
          vy: -0.45 - Math.random() * 0.35,
          life: 1,
          color: Math.random() > 0.5 ? '#22c55e' : '#38bdf8',
          size: 4
        });
      }
    }
  }
  particles = particles.filter(p => {
    p.y += p.vy;
    p.life -= 0.02;
    return p.life > 0;
  });
  particlesLayer.innerHTML = particles.map(p =>
    `<rect x="${p.x.toFixed(1)}" y="${p.y.toFixed(1)}" width="${p.size}" height="${p.size}" fill="${p.color}" opacity="${p.life.toFixed(2)}"/>`
  ).join('');
}

function renderHUD(a) {
  document.getElementById('stats-counts').textContent = `${nodes.length} nós • ${edges.length} arestas`;

  const setLed = (id, ok) => {
    const el = document.getElementById(id);
    el.className = 'led ' + (nodes.length === 0 ? '' : (ok ? 'ok' : 'fail'));
  };

  setLed('led-reflexive', a.isReflexive);
  document.getElementById('det-reflexive').textContent = nodes.length === 0 ? 'Mapa vazio' :
    (a.isReflexive ? '✅ Todos têm auto-laço.' : `❌ Faltam ${a.missingLoops.length} nó(s)`);

  setLed('led-symmetric', a.isSymmetric);
  document.getElementById('det-symmetric').textContent = nodes.length === 0 ? 'Mapa vazio' :
    (a.isSymmetric ? '✅ Toda linha tem retorno.' : `❌ ${a.missingReturns.length} sem retorno`);

  setLed('led-antisymmetric', a.isAntisymmetric);
  document.getElementById('det-antisymmetric').textContent = nodes.length === 0 ? 'Mapa vazio' :
    (a.isAntisymmetric ? '✅ Sem contra-fluxo.' : `❌ Conflito: ${a.antisymConflicts.map(p => p.join('↔')).join(', ')}`);

  setLed('led-transitive', a.isTransitive);
  document.getElementById('det-transitive').textContent = nodes.length === 0 ? 'Mapa vazio' :
    (a.isTransitive ? '✅ Fechada transitivamente.' : `❌ Faltam ${a.missingTransitive.length} atalho(s)`);

  const pill = document.getElementById('classification-pill');
  const box = document.getElementById('class-box');
  pill.className = 'px-status-badge';

  if (nodes.length === 0) {
    pill.textContent = 'MAPA VAZIO';
    box.innerHTML = 'Clique em <strong>Planta Padrão</strong> ou construa máquinas.';
  } else if (a.isTotalOrder) {
    pill.textContent = 'ORDEM TOTAL';
    pill.classList.add('is-total');
    box.innerHTML = '🏆 <strong>Ordem Total:</strong> Cadeia linear completa onde todos os pares são comparáveis.';
  } else if (a.isPartialOrder) {
    pill.textContent = 'ORDEM PARCIAL';
    pill.classList.add('is-partial');
    box.innerHTML = '✅ <strong>Ordem Parcial:</strong> Reflexiva + Antissimétrica + Transitiva.';
  } else if (a.isEquivalence) {
    pill.textContent = 'EQUIVALÊNCIA';
    pill.classList.add('is-equiv');
    box.innerHTML = '🟣 <strong>Equivalência:</strong> Reflexiva + Simétrica + Transitiva.';
  } else if (a.isPreOrder) {
    pill.textContent = 'PRÉ-ORDEM';
    box.innerHTML = '🟡 <strong>Pré-Ordem:</strong> Reflexiva + Transitiva.';
  } else {
    pill.textContent = 'RELAÇÃO GENÉRICA';
    const faltam = [];
    if (!a.isReflexive) faltam.push('Reflexiva');
    if (!a.isAntisymmetric) faltam.push('Antissimétrica');
    if (!a.isTransitive) faltam.push('Transitiva');
    box.innerHTML = `⚙️ Falta p/ Ordem Parcial: <strong>${faltam.join(', ')}</strong>.`;
  }

  const matCont = document.getElementById('matrix-container');
  if (nodes.length === 0) {
    matCont.innerHTML = '<div style="color:#64748b;font-size:0.7rem;">Sem vértices.</div>';
    return;
  }
  let html = '<table class="mr-table"><tr><th></th>' + nodes.map(n => `<th>${n.label}</th>`).join('') + '</tr>';
  for (const r of nodes) {
    html += `<tr><th>${r.label}</th>`;
    for (const c of nodes) {
      const val = edges.some(e => e.from === r.id && e.to === c.id) ? 1 : 0;
      html += `<td class="${val ? 'one' : 'zero'}">${val}</td>`;
    }
    html += '</tr>';
  }
  html += '</table>';
  matCont.innerHTML = html;
}

// === TUTORIAL RPG (GRANDE INATIVO -> DEMO DO ENGENHEIRO -> PERGUNTA PRONTO -> PRÁTICA TRAVADA) ===
function clearSpotlights() {
  document.querySelectorAll('.spotlight-btn').forEach(el => el.classList.remove('spotlight-btn'));
  document.querySelectorAll('.tut-allowed').forEach(el => el.classList.remove('tut-allowed'));
  document.body.classList.remove('tut-strict-lock');
}

function placePlayerSafely() {
  walkTarget = null;
  pendingReachAction = null;
  const tutSpawns = [
    { x: 360, y: 440 },
    { x: 1090, y: 470 },
    { x: 1840, y: 445 },
    { x: 1840, y: 815 }
  ];
  const candidates = tutorialOpen
    ? [tutSpawns[tutorialIndex] || tutSpawns[0]]
    : (missionOpen
      ? [
          { x: 360, y: 640 }, { x: 640, y: 640 }, { x: 1090, y: 640 },
          { x: 1450, y: 640 }, { x: 1840, y: 640 }
        ]
      : [
          { x: 245, y: 565 }, { x: 340, y: 565 }, { x: 460, y: 565 }, { x: 580, y: 565 },
          { x: 700, y: 565 }, { x: 245, y: 100 }, { x: 520, y: 100 }, { x: 780, y: 100 }
        ]);
  for (const c of candidates) {
    if (!collidesWithSolid(c.x, c.y)) {
      player.x = c.x;
      player.y = c.y;
      if (isExpandedFactory()) {
        cam.x = Math.max(0, Math.min(2200 - 960, player.x - 480));
        cam.y = Math.max(0, Math.min(1280 - 560, player.y - 280));
      }
      return;
    }
  }
  player.x = isExpandedFactory() ? 360 : 245;
  player.y = isExpandedFactory() ? 640 : 565;
  if (isExpandedFactory()) {
    cam.x = Math.max(0, Math.min(2200 - 960, player.x - 480));
    cam.y = Math.max(0, Math.min(1280 - 560, player.y - 280));
  }
}

function syncFactorySceneMode() {
  const expanded = isExpandedFactory();
  const tutScenery = document.getElementById('scenery-layer');
  const misScenery = document.getElementById('mission-scenery-layer');
  const minimap = document.getElementById('factory-minimap');
  if (tutScenery) tutScenery.classList.toggle('hidden', expanded);
  if (misScenery) misScenery.classList.toggle('hidden', !expanded);
  if (minimap) minimap.classList.toggle('hidden', !expanded);
  if (expanded) {
    const tutRobotHomes = [
      { x: 580, y: 440 },
      { x: 1360, y: 450 },
      { x: 2050, y: 445 },
      { x: 2040, y: 1160 }
    ];
    const rHome = tutorialOpen ? (tutRobotHomes[tutorialIndex] || MISSION_ROBOT_HOME) : MISSION_ROBOT_HOME;
    robot.x = rHome.x;
    robot.y = rHome.y;
    robot.waypoints = [];
    agv.x = 320;
    agv.y = 640;
  } else {
    svg.setAttribute('viewBox', '0 0 1100 640');
    robot.x = ROBOT_HOME.x;
    robot.y = ROBOT_HOME.y;
    robot.waypoints = [];
    agv.x = 240;
    agv.y = 568;
  }
}

function expandMissionNodesToFactoryRooms() {
  for (const n of nodes) {
    if (n.x < 300) {
      n.x = Math.round(160 + n.x * 0.95);
    } else if (n.x < 600) {
      n.x = Math.round(780 + (n.x - 300) * 1.55);
    } else {
      n.x = Math.round(1580 + (n.x - 600) * 1.15);
    }
    n.y = Math.round(150 + (n.y - 140) * 1.15);
  }
}

function openLesson(idx) {
  missionOpen = false;
  tutorialOpen = true;
  tutorialIndex = idx;
  tutorialPhase = 'intro';
  demoStep = 0;
  syncFactorySceneMode();
  setTool('move', document.querySelector('.hot-btn[data-tool="move"]'));
  TUTORIAL_LESSONS[tutorialIndex].setup();
  placePlayerSafely();
  renderAll();
}

function positionEngineerSmart(panel) {
  const corners = [
    { cls: 'pos-bl', x0: 0, x1: 490, y0: 410, y1: 640 },
    { cls: 'pos-br', x0: 610, x1: 1100, y0: 410, y1: 640 },
    { cls: 'pos-tr', x0: 610, x1: 1100, y0: 0, y1: 230 },
    { cls: 'pos-tl', x0: 0, x1: 490, y0: 0, y1: 230 }
  ];
  let best = corners[0], bestCount = 999;
  for (const c of corners) {
    const cnt = nodes.filter(n => n.x >= c.x0 && n.x <= c.x1 && n.y >= c.y0 && n.y <= c.y1).length;
    if (cnt < bestCount) { bestCount = cnt; best = c; }
  }
  panel.classList.remove('pos-bl', 'pos-br', 'pos-tr', 'pos-tl');
  panel.classList.add(best.cls);
}

function allowTarget(el) {
  if (el) {
    el.classList.add('tut-allowed');
    el.classList.add('spotlight-btn');
  }
}

function positionBigPointer() {
  const ptr = document.getElementById('big-pointer');
  if (!tutorialOpen || tutorialPhase !== 'practice') {
    ptr.classList.add('hidden');
    return;
  }
  // Prioridade: botão piscando -> máquina piscando -> tubo em conflito
  const target =
    document.querySelector('.spotlight-btn') ||
    document.querySelector('.node-group.spotlight-node') ||
    document.querySelector('.edge-group.tut-allowed');

  if (!target) {
    ptr.classList.add('hidden');
    return;
  }
  const rect = target.getBoundingClientRect();
  ptr.style.left = `${rect.left + rect.width / 2}px`;
  ptr.style.top = `${Math.max(8, rect.top - 58)}px`;
  ptr.classList.remove('hidden');
}

function enterFromMenu(mode, idx = 0) {
  document.getElementById('start-menu').classList.add('hidden');
  const autoFs = document.getElementById('chk-auto-fullscreen');
  if (autoFs && autoFs.checked && !document.fullscreenElement) {
    document.documentElement.requestFullscreen().catch(() => {});
  }
  if (mode === 'mission') {
    tutorialOpen = false;
    missionOpen = true;
    openMission(idx);
  } else {
    missionOpen = false;
    tutorialOpen = true;
    openLesson(idx);
  }
}

function openStartMenu() {
  clearSpotlights();
  document.getElementById('big-pointer').classList.add('hidden');
  showSubMenu('main');
  document.getElementById('start-menu').classList.remove('hidden');
}

function showSubMenu(view) {
  document.getElementById('menu-main-view').classList.toggle('hidden', view !== 'main');
  document.getElementById('menu-tut-view').classList.toggle('hidden', view !== 'tutorial');
  document.getElementById('menu-mis-view').classList.toggle('hidden', view !== 'mission');

  if (view === 'tutorial') {
    const grid = document.getElementById('menu-tut-grid');
    grid.innerHTML = TUTORIAL_LESSONS.map((L, idx) => {
      const locked = idx > unlockedLesson;
      const done = idx < unlockedLesson;
      const cls = 'menu-item' + (locked ? ' locked' : (done ? ' completed' : ''));
      const statusTxt = locked ? '🔒 Conclua a anterior' : (done ? '✅ Concluída' : '▶ Disponível');
      return `<button class="${cls}" ${locked ? 'disabled' : `onclick="enterFromMenu('lesson', ${idx})"`}>
        <span class="mi-tag">LIÇÃO ${idx + 1} • ${statusTxt}</span>
        <strong>${L.title}</strong>
      </button>`;
    }).join('');
  } else if (view === 'mission') {
    const grid = document.getElementById('menu-mis-grid');
    grid.innerHTML = MISSIONS.map((M, idx) => {
      const locked = idx > unlockedMission;
      const done = idx < unlockedMission;
      const cls = 'menu-item' + (locked ? ' locked' : (done ? ' completed' : ''));
      const bestTime = localStorage.getItem('bdf_best_time_' + idx);
      const bestStars = parseInt(localStorage.getItem('bdf_best_stars_' + idx) || '0', 10);
      const starsStr = bestStars > 0 ? '⭐'.repeat(bestStars) + '☆'.repeat(3 - bestStars) : '';
      const recordTxt = bestTime ? ` • ⏱️ ${bestTime}s ${starsStr}` : '';
      const statusTxt = locked ? '🔒 Conclua a anterior' : (done ? `✅ Concluída${recordTxt}` : '▶ Disponível');
      return `<button class="${cls}" ${locked ? 'disabled' : `onclick="enterFromMenu('mission', ${idx})"`}>
        <span class="mi-tag">MISSÃO ${idx + 1} • ${statusTxt}</span>
        <strong>${M.title.replace(/^Missão \d+:\s*/, '')}</strong>
      </button>`;
    }).join('');
  }
}

function toggleFullscreen() {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen().catch(() => {});
  } else {
    document.exitFullscreen().catch(() => {});
  }
}

document.addEventListener('fullscreenchange', () => {
  const btn = document.getElementById('btn-fullscreen');
  if (btn) btn.textContent = document.fullscreenElement ? '⛶ Sair Tela Cheia' : '⛶ Tela Cheia';
  setTimeout(positionBigPointer, 120);
});
window.addEventListener('resize', positionBigPointer);

const MISSIONS = [
  {
    title: 'Missão 1: Vazamento & Contra-Fluxo no Metóxido',
    problem: 'ALERTA! Um vazamento rompeu a tubulação TK-103 → R-200, TK-101 perdeu sua agitação e ligaram por engano um retorno perigoso R-200 → TK-101! Corrija tudo para salvar a batelada.',
    setup: () => {
      nodes = [
        { id: 'TK-101', label: 'TK-101', sub: 'Óleo Vegetal',   x: 150, y: 180, type: 'tank' },
        { id: 'TK-103', label: 'TK-103', sub: 'Prep. Metóxido', x: 150, y: 400, type: 'tank' },
        { id: 'R-200',  label: 'R-200',  sub: 'Reator CSTR',    x: 450, y: 270, type: 'reactor' },
        { id: 'TK-300', label: 'TK-300', sub: 'Decantador',     x: 750, y: 270, type: 'separator' }
      ];
      edges = [
        { id: 'm1_1', from: 'TK-101', to: 'R-200',  kind: 'pipe' },
        { id: 'm1_2', from: 'R-200',  to: 'TK-101', kind: 'pipe' }, // Contra-fluxo!
        { id: 'm1_3', from: 'R-200',  to: 'TK-300', kind: 'pipe' },
        { id: 'm1_l1', from: 'TK-103', to: 'TK-103', kind: 'pipe' },
        { id: 'm1_l2', from: 'R-200',  to: 'R-200',  kind: 'pipe' },
        { id: 'm1_l3', from: 'TK-300', to: 'TK-300', kind: 'pipe' }
      ];
      showGhostTransitive = false;
      activeIssueHighlight = 'antisymmetric';
    },
    goals: (a) => [
      { text: 'Remover contra-fluxo (Antissimétrica)', ok: a.isAntisymmetric },
      { text: 'Religar tubo TK-103 → R-200', ok: edges.some(e => e.from === 'TK-103' && e.to === 'R-200') },
      { text: 'Auto-laço em todas (Reflexiva)', ok: a.isReflexive }
    ],
    doneText: '✅ Batelada salva! Fluxo seguro e reflexivo restabelecido.'
  },
  {
    title: 'Missão 2: Expansão com Nova Máquina & Esteira NaOH',
    problem: 'A produção dobrou! Vá até o DEPÓSITO (canto inferior esquerdo), aperte [E] para pegar uma nova máquina no inventário, instale no Setor 100, ligue uma ESTEIRA dela até TK-103 e deixe tudo em ORDEM PARCIAL.',
    setup: () => {
      nodes = [
        { id: 'TK-101', label: 'TK-101', sub: 'Óleo Vegetal',   x: 150, y: 170, type: 'tank' },
        { id: 'TK-103', label: 'TK-103', sub: 'Prep. Metóxido', x: 380, y: 340, type: 'tank' },
        { id: 'R-200',  label: 'R-200',  sub: 'Reator CSTR',    x: 620, y: 240, type: 'reactor' },
        { id: 'TK-300', label: 'TK-300', sub: 'Decantador',     x: 880, y: 240, type: 'separator' }
      ];
      edges = [
        { id: 'm2_1', from: 'TK-101', to: 'R-200',  kind: 'pipe' },
        { id: 'm2_2', from: 'TK-103', to: 'R-200',  kind: 'pipe' },
        { id: 'm2_3', from: 'R-200',  to: 'TK-300', kind: 'pipe' }
      ];
      showGhostTransitive = true;
      activeIssueHighlight = null;
    },
    goals: (a) => [
      { text: 'Adicionar ≥ 1 nova máquina (≥ 5 nós)', ok: nodes.length >= 5 },
      { text: 'Passar Esteira até TK-103', ok: edges.some(e => e.kind === 'conveyor' && e.to === 'TK-103' && e.from !== 'TK-103') },
      { text: 'Classificar como ORDEM PARCIAL', ok: a.isPartialOrder }
    ],
    doneText: '✅ Expansão concluída! Nova esteira integrada em Ordem Parcial.'
  },
  {
    title: 'Missão 3: Malha Térmica Bidirecional (Equivalência)',
    problem: 'Precisamos reaproveitar calor! Conecte R-200, TK-201 e COL-401 com tubos de IDA E VOLTA (Simétrica), ative os auto-laços e feche a transitividade até formar uma RELAÇÃO DE EQUIVALÊNCIA!',
    setup: () => {
      nodes = [
        { id: 'R-200',   label: 'R-200',   sub: 'Reator CSTR',    x: 240, y: 270, type: 'reactor' },
        { id: 'TK-201',  label: 'TK-201',  sub: 'Trocador Calor', x: 540, y: 170, type: 'tank' },
        { id: 'COL-401', label: 'COL-401', sub: 'Lavagem Quente', x: 820, y: 270, type: 'separator' }
      ];
      edges = [
        { id: 'm3_1', from: 'R-200',  to: 'TK-201',  kind: 'pipe' },
        { id: 'm3_2', from: 'TK-201', to: 'COL-401', kind: 'pipe' }
      ];
      showGhostTransitive = false;
      activeIssueHighlight = 'symmetric';
    },
    goals: (a) => [
      { text: 'Todas com auto-laço (Reflexiva)', ok: a.isReflexive },
      { text: 'Ida e volta em todas (Simétrica)', ok: a.isSymmetric },
      { text: 'Fechar atalhos (Equivalência)', ok: a.isEquivalence }
    ],
    doneText: '✅ Malha térmica 100% balanceada em Relação de Equivalência!'
  },
  {
    title: 'Missão 4: Auditoria de Contaminação & Cabo CLP',
    problem: 'CRÍTICO! TK-300 está devolvendo glicerina para R-200 e TK-402 está voltando para COL-401! Apague os contra-fluxos, passe um CABO CLP ("+ Cabo") de R-200 para TK-300 e deixe tudo em ORDEM PARCIAL.',
    setup: () => {
      nodes = [
        { id: 'TK-101',  label: 'TK-101',  sub: 'Óleo',       x: 140, y: 260, type: 'tank' },
        { id: 'R-200',   label: 'R-200',   sub: 'Reator',     x: 380, y: 260, type: 'reactor' },
        { id: 'TK-300',  label: 'TK-300',  sub: 'Decantador', x: 620, y: 260, type: 'separator' },
        { id: 'COL-401', label: 'COL-401', sub: 'Lavagem',    x: 840, y: 180, type: 'separator' },
        { id: 'TK-402',  label: 'TK-402',  sub: 'B100 Final', x: 950, y: 370, type: 'tank' }
      ];
      edges = [
        { id: 'm4_1', from: 'TK-101',  to: 'R-200',   kind: 'pipe' },
        { id: 'm4_2', from: 'R-200',   to: 'TK-300',  kind: 'pipe' },
        { id: 'm4_3', from: 'TK-300',  to: 'R-200',   kind: 'pipe' }, // Contaminação!
        { id: 'm4_4', from: 'TK-300',  to: 'COL-401', kind: 'pipe' },
        { id: 'm4_5', from: 'COL-401', to: 'TK-402',  kind: 'pipe' },
        { id: 'm4_6', from: 'TK-402',  to: 'COL-401', kind: 'pipe' }  // Contaminação!
      ];
      showGhostTransitive = true;
      activeIssueHighlight = 'antisymmetric';
    },
    goals: (a) => [
      { text: 'Eliminar contra-fluxos (Antissimétrica)', ok: a.isAntisymmetric },
      { text: 'Ter ≥ 1 Cabo CLP ("+ Cabo") ativo', ok: edges.some(e => e.kind === 'cable') },
      { text: 'Classificar como ORDEM PARCIAL', ok: a.isPartialOrder }
    ],
    doneText: '✅ Auditoria aprovada! Contaminação eliminada e telemetria CLP ativa.'
  },
  {
    title: 'Missão 5: Desafio Final — Linha Contínua (Ordem Total)',
    problem: 'DESAFIO FINAL! A planta tem ramos paralelos e está desconectada no Setor 400. Organize as 6 máquinas em sequência única sem ramos incomparáveis para atingir ORDEM TOTAL!',
    setup: () => {
      nodes = [
        { id: 'TK-101',  label: 'TK-101',  sub: 'Óleo',       x: 130, y: 170, type: 'tank' },
        { id: 'TK-103',  label: 'TK-103',  sub: 'Metóxido',   x: 130, y: 380, type: 'tank' },
        { id: 'R-200',   label: 'R-200',   sub: 'Reator',     x: 400, y: 270, type: 'reactor' },
        { id: 'TK-300',  label: 'TK-300',  sub: 'Decantador', x: 640, y: 270, type: 'separator' },
        { id: 'COL-401', label: 'COL-401', sub: 'Lavagem',    x: 860, y: 180, type: 'separator' },
        { id: 'TK-402',  label: 'TK-402',  sub: 'B100 Final', x: 960, y: 380, type: 'tank' }
      ];
      edges = [
        { id: 'm5_1', from: 'TK-101', to: 'R-200',  kind: 'pipe' },
        { id: 'm5_2', from: 'TK-103', to: 'R-200',  kind: 'pipe' },
        { id: 'm5_3', from: 'R-200',  to: 'TK-300', kind: 'pipe' }
      ];
      showGhostTransitive = false;
      activeIssueHighlight = null;
    },
    goals: (a) => [
      { text: 'Manter ≥ 6 máquinas na linha', ok: nodes.length >= 6 },
      { text: 'Atingir ORDEM TOTAL completa', ok: a.isTotalOrder }
    ],
    doneText: '🏆 MESTRE DA AUTOMAÇÃO! Todas as 5 missões reais da planta concluídas!'
  }
];

function openMission(idx) {
  missionIndex = idx;
  missionOpen = true;
  tutorialOpen = false;
  stageStartTime = Date.now();
  stageActionsCount = 0;
  stageCompletionRecorded = false;
  clearSpotlights();
  syncFactorySceneMode();
  setTool('move', document.querySelector('.hot-btn[data-tool="move"]'));
  MISSIONS[missionIndex].setup();
  expandMissionNodesToFactoryRooms();
  placePlayerSafely();
  renderAll();
}

function nextMission() {
  openMission((missionIndex + 1) % MISSIONS.length);
}

function formatMetricsHtml(analysis) {
  const secs = ((Date.now() - stageStartTime) / 1000).toFixed(1);
  const rel = analysis.isTotalOrder ? 'Ordem Total' : (analysis.isPartialOrder ? 'Ordem Parcial' : (analysis.isEquivalence ? 'Equivalência' : 'Validada'));
  return `
    <div class="metrics-grid">
      <div class="metric-card"><div class="metric-val">⏱️ ${secs}s</div><div class="metric-lbl">Tempo</div></div>
      <div class="metric-card"><div class="metric-val">🔧 ${stageActionsCount}</div><div class="metric-lbl">Ações</div></div>
      <div class="metric-card"><div class="metric-val">📊 ${rel}</div><div class="metric-lbl">Classificação</div></div>
    </div>
  `;
}

function updateMissionUI(analysis, panel, backdrop) {
  panel.classList.remove('hidden');
  document.getElementById('big-pointer').classList.add('hidden');

  const M = MISSIONS[missionIndex];
  const goals = M.goals(analysis);
  const allDone = goals.every(g => g.ok);

  document.getElementById('tut-step-badge').textContent = `MISSÃO ${missionIndex + 1}/${MISSIONS.length}`;
  document.getElementById('tut-title').textContent = M.title;

  const stEl = document.getElementById('tut-status-msg');
  const nav = document.getElementById('tut-nav');

  if (allDone) {
    if (!stageCompletionRecorded) {
      stageCompletionRecorded = true;
      playSfx('win');
      const secs = parseFloat(((Date.now() - stageStartTime) / 1000).toFixed(1));
      const stars = secs < 25 ? 3 : (secs < 50 ? 2 : 1);
      const prevTime = parseFloat(localStorage.getItem('bdf_best_time_' + missionIndex) || '999999');
      const prevStars = parseInt(localStorage.getItem('bdf_best_stars_' + missionIndex) || '0', 10);
      if (secs < prevTime) localStorage.setItem('bdf_best_time_' + missionIndex, secs.toFixed(1));
      if (stars > prevStars) localStorage.setItem('bdf_best_stars_' + missionIndex, String(stars));
      if (missionIndex + 1 > unlockedMission) {
        unlockedMission = missionIndex + 1;
        localStorage.setItem('bdf_unlocked_mission', String(unlockedMission));
      }
    }
    const bestTime = localStorage.getItem('bdf_best_time_' + missionIndex) || '-';
    const bestStars = parseInt(localStorage.getItem('bdf_best_stars_' + missionIndex) || '1', 10);
    const starsHtml = `<div style="font-size:1.35rem;margin-bottom:6px;letter-spacing:4px;">${'⭐'.repeat(bestStars)}${'☆'.repeat(3 - bestStars)} <span style="font-size:0.75rem;color:#94a3b8;letter-spacing:0;">(Recorde: ${bestTime}s)</span></div>`;
    // ROBÔ APARECE EM TELA CHEIA COM MÉTRICAS E PERGUNTA SE DESEJA SEGUIR!
    panel.className = 'eng-guide mode-big';
    backdrop.classList.remove('hidden');
    document.getElementById('tut-desc').textContent = `${M.doneText} Deseja seguir para a próxima missão?`;
    document.getElementById('tut-action-box').innerHTML = starsHtml + formatMetricsHtml(analysis);
    stEl.textContent = '🏆 Missão concluída e desbloqueio salvo!';
    stEl.className = 'tut-status-msg done';

    const isLast = missionIndex === MISSIONS.length - 1;
    nav.innerHTML = `
      <button class="px-btn px-btn-sm" onclick="openMission(${missionIndex})">🔄 Repetir</button>
      <button class="px-btn px-btn-sm" onclick="openStartMenu()">🏠 Menu</button>
      ${isLast ? '' : `<button class="px-btn px-btn-sm px-btn-green" onclick="nextMission()">▶ Próxima Missão</button>`}
    `;
  } else {
    panel.className = 'eng-guide mode-mini';
    backdrop.classList.add('hidden');
    document.getElementById('tut-desc').textContent = M.problem;
    const checklistHtml = goals.map(g => `${g.ok ? '✅' : '⏳'} ${g.text}`).join(' &nbsp;|&nbsp; ');
    document.getElementById('tut-action-box').innerHTML = checklistHtml;
    stEl.textContent = '🔧 Ande (WASD/Setas) e aperte [E] perto das máquinas!';
    stEl.className = 'tut-status-msg';
    nav.innerHTML = `
      <button class="px-btn px-btn-sm" onclick="openMission(${missionIndex})">🔄 Reiniciar</button>
      <button class="px-btn px-btn-sm" onclick="openStartMenu()">🏠 Menu</button>
    `;
  }
}

function updateTutorialUI(analysis) {
  const panel = document.getElementById('engineer-guide');
  const backdrop = document.getElementById('eng-backdrop');

  if (missionOpen) {
    updateMissionUI(analysis, panel, backdrop);
    return;
  }

  if (!tutorialOpen) {
    panel.classList.add('hidden');
    backdrop.classList.add('hidden');
    document.getElementById('big-pointer').classList.add('hidden');
    return;
  }
  panel.classList.remove('hidden');

  const L = TUTORIAL_LESSONS[tutorialIndex];
  const badge = document.getElementById('tut-step-badge');
  const title = document.getElementById('tut-title');
  const desc = document.getElementById('tut-desc');
  const actionBox = document.getElementById('tut-action-box');
  const stEl = document.getElementById('tut-status-msg');
  const nav = document.getElementById('tut-nav');

  badge.textContent = `LIÇÃO ${tutorialIndex + 1}/${TUTORIAL_LESSONS.length}`;
  title.textContent = L.title;
  stEl.className = 'tut-status-msg';

  if (tutorialPhase === 'intro') {
    panel.className = 'eng-guide mode-big';
    backdrop.classList.remove('hidden');
    desc.textContent = L.introDesc;
    actionBox.textContent = '👀 Primeiro eu vou te mostrar na prática como funciona na fábrica.';
    stEl.textContent = '';
    nav.innerHTML = `
      <button class="px-btn px-btn-sm" onclick="prevTutorial()" ${tutorialIndex === 0 ? 'disabled style="opacity:0.4"' : ''}>◀ Lição Ant.</button>
      <button class="px-btn px-btn-sm px-btn-amber" onclick="advanceTutorial()">Próximo (Ver Demo) ▶</button>
    `;
  } else if (tutorialPhase === 'demo') {
    panel.className = 'eng-guide mode-mini';
    positionEngineerSmart(panel);
    backdrop.classList.add('hidden');
    if (demoStep === 0) {
      desc.textContent = L.demoBefore;
      actionBox.textContent = '🤖 Modo Demonstração: Observe o mapa da fábrica!';
      stEl.textContent = 'Clique em "Próximo" para eu executar a solução.';
      nav.innerHTML = `<button class="px-btn px-btn-sm px-btn-amber" onclick="advanceTutorial()">Próximo (Executar) ▶</button>`;
    } else {
      desc.textContent = L.demoAfter;
      actionBox.textContent = '✅ Veja no painel à direita o LED da propriedade acender!';
      stEl.textContent = 'Demonstração concluída!';
      stEl.classList.add('done');
      nav.innerHTML = `<button class="px-btn px-btn-sm px-btn-green" onclick="advanceTutorial()">Próximo ▶</button>`;
    }
  } else if (tutorialPhase === 'ask_ready') {
    panel.className = 'eng-guide mode-big';
    backdrop.classList.remove('hidden');
    desc.textContent = 'Você viu como eu fiz na planta! Agora vou liberar apenas os botões certos na ordem certa para você praticar sem errar.';
    actionBox.textContent = '❓ Você está pronto para tentar fazer sozinho agora?';
    stEl.textContent = '';
    nav.innerHTML = `
      <button class="px-btn px-btn-sm" onclick="repeatDemo()">🔄 Ver Demo de Novo</button>
      <button class="px-btn px-btn-sm px-btn-green" onclick="startPractice()">🎮 Sim, Estou Pronto!</button>
    `;
  } else if (tutorialPhase === 'practice') {
    backdrop.classList.add('hidden');
    const done = L.checkDone(analysis);
    if (done) {
      if (!stageCompletionRecorded) {
        stageCompletionRecorded = true;
        playSfx('win');
        if (tutorialIndex + 1 > unlockedLesson) {
          unlockedLesson = tutorialIndex + 1;
          localStorage.setItem('bdf_unlocked_lesson', String(unlockedLesson));
        }
      }
      // ROBÔ EM TELA CHEIA AO CONCLUIR LIÇÃO COM MÉTRICAS!
      panel.className = 'eng-guide mode-big';
      backdrop.classList.remove('hidden');
      desc.textContent = `${L.doneText} Deseja seguir para a próxima lição?`;
      actionBox.innerHTML = formatMetricsHtml(analysis);
      stEl.textContent = '🎉 Lição concluída!';
      stEl.classList.add('done');
      const isLast = tutorialIndex === TUTORIAL_LESSONS.length - 1;
      nav.innerHTML = `
        <button class="px-btn px-btn-sm" onclick="openStartMenu()">🏠 Menu</button>
        ${isLast
          ? `<button class="px-btn px-btn-sm px-btn-amber" onclick="finishTutorial()">🚨 Ir para Modo Missão!</button>`
          : `<button class="px-btn px-btn-sm px-btn-green" onclick="nextTutorial()">▶ Próxima Lição</button>`}
      `;
    } else {
      panel.className = 'eng-guide mode-mini';
      // TRAVA ESTRITA: só permite clicar no passo certo da ordem certa!
      document.body.classList.add('tut-strict-lock');
      desc.textContent = 'Sua vez! Siga exatamente o destaque dourado:';
      actionBox.textContent = L.practiceHint(currentTool);
      stEl.textContent = '⏳ Aguardando sua ação...';
      nav.innerHTML = `<button class="px-btn px-btn-sm" onclick="repeatDemo()">🔄 Rever Demo</button>`;

      if (tutorialIndex === 0) {
        if (currentTool !== 'toggle-loop') allowTarget(document.querySelector('.hot-btn[data-tool="toggle-loop"]'));
      } else if (tutorialIndex === 1) {
        if (currentTool !== 'delete') allowTarget(document.querySelector('.hot-btn[data-tool="delete"]'));
      } else if (tutorialIndex === 2) {
        allowTarget(document.getElementById('btn-warshall'));
      } else if (tutorialIndex === 3) {
        allowTarget(document.getElementById('btn-total'));
      }
    }
  }
  requestAnimationFrame(positionBigPointer);
}

function advanceTutorial() {
  const L = TUTORIAL_LESSONS[tutorialIndex];
  if (tutorialPhase === 'intro') {
    tutorialPhase = 'demo';
    demoStep = 0;
    L.setup();
  } else if (tutorialPhase === 'demo') {
    if (demoStep === 0) {
      L.demoAction();
      demoStep = 1;
    } else {
      tutorialPhase = 'ask_ready';
    }
  }
  renderAll();
}

function repeatDemo() {
  tutorialPhase = 'demo';
  demoStep = 0;
  setTool('move', document.querySelector('.hot-btn[data-tool="move"]'));
  TUTORIAL_LESSONS[tutorialIndex].setup();
  renderAll();
}

function startPractice() {
  tutorialPhase = 'practice';
  stageStartTime = Date.now();
  stageActionsCount = 0;
  stageCompletionRecorded = false;
  setTool('move', document.querySelector('.hot-btn[data-tool="move"]'));
  TUTORIAL_LESSONS[tutorialIndex].setup();
  placePlayerSafely();
  renderAll();
}

function finishTutorial() {
  tutorialOpen = false;
  clearSpotlights();
  document.getElementById('engineer-guide').classList.add('hidden');
  document.getElementById('eng-backdrop').classList.add('hidden');
  // Reinicia a animação dos créditos Star Wars do começo
  const crawl = document.getElementById('sw-crawl-content');
  crawl.style.animation = 'none';
  crawl.offsetHeight; // reflow
  crawl.style.animation = '';
  document.getElementById('credits-crawl-overlay').classList.remove('hidden');
}

function closeCreditsToMission() {
  document.getElementById('credits-crawl-overlay').classList.add('hidden');
  openMission(0);
}

function closeCreditsToMenu() {
  document.getElementById('credits-crawl-overlay').classList.add('hidden');
  openStartMenu();
}

function toggleTutorial() {
  tutorialOpen = !tutorialOpen;
  if (tutorialOpen) openLesson(tutorialIndex);
  else {
    clearSpotlights();
    updateTutorialUI(analyzeRelation());
  }
}

function prevTutorial() {
  openLesson((tutorialIndex - 1 + TUTORIAL_LESSONS.length) % TUTORIAL_LESSONS.length);
}

function nextTutorial() {
  openLesson((tutorialIndex + 1) % TUTORIAL_LESSONS.length);
}

// Inicialização: abre no Menu Inicial com planta pronta no fundo
window.addEventListener('DOMContentLoaded', () => {
  resetPlantPreset(true);
  requestAnimationFrame(animateFactoryItems);
});

function inspectAgvReport() {
  const a = analyzeRelation();
  playSfx('pickup');
  const setor = agv.x < 700 ? 'Setor 100 (Insumos)' : (agv.x < 1480 ? 'Setor 200 (Reator)' : 'Setor 300/400 (B100)');
  document.getElementById('inspector-box').innerHTML =
    `<strong>🤖 AGV-SAMPLER (Telemetria):</strong><br>` +
    `<strong>Última Amostra:</strong> ${setor}<br>` +
    `<strong>Auto-laços faltando:</strong> ${a.missingLoops.length ? a.missingLoops.join(', ') : '✅ Nenhum'}<br>` +
    `<strong>Contra-fluxos:</strong> ${a.antisymConflicts.length ? '🚨 ' + a.antisymConflicts.map(p => p.join('↔')).join(', ') : '✅ Nenhum'}`;
  document.getElementById('mode-hint').textContent = `🤖 AGV-SAMPLER analisou ${setor}! Veja o relatório no Inspetor à direita.`;
}

function updateAGVPatrol() {
  if (!agvLayer) return;
  const expanded = isExpandedFactory();
  const minX = expanded ? 160 : 220;
  const maxX = expanded ? 2040 : 1030;
  const stops = expanded ? [360, 1090, 1840] : [290, 560, 880];
  agv.y = expanded ? 640 : 568;
  if (agv.pauseTicks > 0) {
    agv.pauseTicks--;
  } else {
    agv.x += agv.dir * (expanded ? 1.8 : 1.15);
    if (agv.x >= maxX) { agv.x = maxX; agv.dir = -1; agv.visitedStop = -1; }
    if (agv.x <= minX) { agv.x = minX; agv.dir = 1; agv.visitedStop = -1; }
    stops.forEach((sx, idx) => {
      if (agv.visitedStop !== idx && Math.abs(agv.x - sx) < 2) {
        agv.visitedStop = idx;
        agv.pauseTicks = 55;
      }
    });
  }
  const beaconColor = agv.pauseTicks > 0 ? '#38bdf8' : '#f59e0b';
  const vialColor = agv.x < 700 ? '#38bdf8' : (agv.x < 1480 ? '#f87171' : '#34d399');
  const statusTxt = agv.pauseTicks > 0 ? 'COLETANDO AMOSTRA...' : 'AGV-SAMPLER';
  agvLayer.innerHTML = `
    <g transform="translate(${agv.x.toFixed(1)}, ${agv.y}) scale(${agv.dir}, 1)">
      <ellipse cx="0" cy="11" rx="20" ry="4" fill="#000" opacity="0.35"/>
      <rect x="-18" y="-2" width="36" height="11" fill="#f59e0b" stroke="#0b0d11" stroke-width="1.5"/>
      <rect x="-14" y="-8" width="16" height="6" fill="#475569" stroke="#0b0d11" stroke-width="1"/>
      <rect x="-11" y="-13" width="6" height="5" fill="${vialColor}" stroke="#0b0d11" stroke-width="1"/>
      <rect x="4" y="-7" width="8" height="5" fill="#bae6fd" stroke="#0b0d11" stroke-width="1"/>
      <rect x="-4" y="-12" width="5" height="4" fill="${beaconColor}"/>
      <circle cx="-11" cy="10" r="4" fill="#0f172a" stroke="#94a3b8" stroke-width="1.5"/>
      <circle cx="11" cy="10" r="4" fill="#0f172a" stroke="#94a3b8" stroke-width="1.5"/>
    </g>
    <text x="${agv.x.toFixed(1)}" y="${agv.y - 18}" text-anchor="middle" fill="${agv.pauseTicks > 0 ? '#38bdf8' : '#fbbf24'}" font-family="JetBrains Mono" font-size="7" font-weight="700">${statusTxt}</text>
  `;
}

function updateFactoryCamera() {
  if (!isExpandedFactory()) return;
  const camW = 960, camH = 560;
  const targetX = Math.max(0, Math.min(2200 - camW, player.x - camW / 2));
  const targetY = Math.max(0, Math.min(1280 - camH, player.y - camH / 2));
  cam.x += (targetX - cam.x) * 0.14;
  cam.y += (targetY - cam.y) * 0.14;
  svg.setAttribute('viewBox', `${cam.x.toFixed(1)} ${cam.y.toFixed(1)} ${camW} ${camH}`);
}

function updateMissionWorldAnimations() {
  const animLayer = document.getElementById('mission-anim-layer');
  if (!animLayer) return;
  const t = Date.now() * 0.001;
  const analysis = analyzeRelation();
  const fanAngle = (t * 220) % 360;
  const craneX = 1100 + Math.sin(t * 0.35) * 820;

  // DRONE-02 funcional: voa até máquina com falha (conflito/sem loop) para escanear com laser!
  const faultId = (analysis.antisymConflicts[0] && analysis.antisymConflicts[0][0]) || analysis.missingLoops[0];
  const faultNode = faultId ? nodes.find(n => n.id === faultId) : null;
  if (faultNode) {
    drone.x += (faultNode.x - drone.x) * 0.03;
    drone.y += (faultNode.y - 68 - drone.y) * 0.03;
  } else {
    drone.t += 0.015;
    drone.x += ((1100 + Math.cos(drone.t) * 780) - drone.x) * 0.06;
    drone.y += ((260 + Math.sin(drone.t * 2) * 110) - drone.y) * 0.06;
  }

  const blinkOn = Math.floor(t * 3) % 2 === 0;
  const alertColor = !analysis.isAntisymmetric ? (blinkOn ? '#ef4444' : '#7f1d1d')
    : (analysis.isPartialOrder ? '#22c55e' : (blinkOn ? '#f59e0b' : '#78350f'));
  const armAngle = edges.length > 0 ? Math.sin(t * 2.2) * 28 : 0;
  const flameH = 14 + Math.sin(t * 14) * 5;

  // Turbinas, Chama da Caldeira, Braço Robótico B100, Ponte Rolante, LEDs CLP, Drone Inspetor Funcional e Sirenes
  animLayer.innerHTML = `
    <!-- Chama animada da Caldeira Auxiliar (Casa de Bombas) -->
    <g transform="translate(875, 900)">
      <rect x="-26" y="-20" width="52" height="32" fill="#0f172a" stroke="#475569" stroke-width="2"/>
      <rect x="-18" y="${10 - flameH}" width="12" height="${flameH}" fill="#f97316"/>
      <rect x="-4" y="${10 - flameH * 1.15}" width="12" height="${flameH * 1.15}" fill="#fbbf24"/>
      <rect x="8" y="${10 - flameH * 0.85}" width="10" height="${flameH * 0.85}" fill="#ef4444"/>
    </g>
    <!-- Braço Robótico B100 funcional na Expedição -->
    <g transform="translate(2052, 438)">
      <rect x="-14" y="-8" width="28" height="16" fill="#334155" stroke="#0b0d11" stroke-width="2"/>
      <g transform="rotate(${armAngle.toFixed(1)})">
        <rect x="-4" y="-34" width="8" height="30" fill="#fbbf24" stroke="#0b0d11" stroke-width="1.5"/>
        <rect x="-8" y="-40" width="16" height="8" fill="#10b981" stroke="#0b0d11" stroke-width="1"/>
      </g>
      <text x="0" y="20" text-anchor="middle" fill="#34d399" font-family="JetBrains Mono" font-size="7" font-weight="700">BRAÇO-01</text>
    </g>
    <!-- Turbinas de Resfriamento (Casa de Bombas) -->
    <g transform="translate(1150, 920)">
      <circle r="38" fill="#0f172a" stroke="#475569" stroke-width="3"/>
      <g transform="rotate(${fanAngle.toFixed(0)})">
        <rect x="-5" y="-30" width="10" height="60" fill="#38bdf8" opacity="0.8"/>
        <rect x="-30" y="-5" width="60" height="10" fill="#38bdf8" opacity="0.8"/>
      </g>
      <circle r="8" fill="#1e293b" stroke="#94a3b8" stroke-width="2"/>
    </g>
    <g transform="translate(1310, 920)">
      <circle r="32" fill="#0f172a" stroke="#475569" stroke-width="3"/>
      <g transform="rotate(${(-fanAngle * 1.2).toFixed(0)})">
        <rect x="-4" y="-25" width="8" height="50" fill="#34d399" opacity="0.8"/>
        <rect x="-25" y="-4" width="50" height="8" fill="#34d399" opacity="0.8"/>
      </g>
      <circle r="7" fill="#1e293b" stroke="#94a3b8" stroke-width="2"/>
    </g>
    <!-- LEDs piscantes dos Racks CLP (Sala CLP) -->
    ${[0, 1, 2, 3, 4].map(i => `
      <rect x="1552" y="${855 + i * 26}" width="10" height="6" fill="${(i + Math.floor(t * 4)) % 2 === 0 ? '#22c55e' : '#38bdf8'}"/>
      <rect x="1642" y="${855 + i * 26}" width="10" height="6" fill="${(i + Math.floor(t * 5)) % 3 === 0 ? '#fbbf24' : '#38bdf8'}"/>
    `).join('')}
    <!-- Sirenes de Status das Salas -->
    <circle cx="660" cy="48" r="9" fill="${alertColor}" opacity="0.9"/>
    <circle cx="1450" cy="48" r="9" fill="${alertColor}" opacity="0.9"/>
    <circle cx="2150" cy="48" r="9" fill="${alertColor}" opacity="0.9"/>
    <!-- Ponte Rolante (Overhead Crane) no Corredor Central -->
    <g transform="translate(${craneX.toFixed(1)}, 556)" opacity="0.82">
      <rect x="-42" y="0" width="84" height="14" fill="#d97706" stroke="#000" stroke-width="2"/>
      <rect x="-12" y="14" width="24" height="18" fill="#fbbf24" stroke="#000" stroke-width="1.5"/>
      <text x="0" y="10" text-anchor="middle" fill="#000" font-family="JetBrains Mono" font-size="7" font-weight="700">PONTE ROLANTE</text>
    </g>
    <!-- Drone Inspetor Funcional com Laser de Scan -->
    <g transform="translate(${drone.x.toFixed(1)}, ${drone.y.toFixed(1)})">
      <polygon points="0,6 -16,58 16,58" fill="${faultNode ? '#ef4444' : '#38bdf8'}" opacity="${blinkOn ? '0.28' : '0.12'}"/>
      <ellipse cx="0" cy="24" rx="14" ry="5" fill="#000" opacity="0.3"/>
      <rect x="-14" y="-6" width="28" height="12" rx="4" fill="#334155" stroke="${faultNode ? '#ef4444' : '#38bdf8'}" stroke-width="1.5"/>
      <circle cx="-12" cy="-8" r="6" fill="none" stroke="#94a3b8" stroke-width="1.5" stroke-dasharray="4 2"/>
      <circle cx="12" cy="-8" r="6" fill="none" stroke="#94a3b8" stroke-width="1.5" stroke-dasharray="4 2"/>
      <circle cx="0" cy="0" r="3" fill="${faultNode ? '#ef4444' : (blinkOn ? '#38bdf8' : '#22c55e')}"/>
      <text x="0" y="-16" text-anchor="middle" fill="${faultNode ? '#fca5a5' : '#7dd3fc'}" font-family="JetBrains Mono" font-size="7" font-weight="700">${faultNode ? 'SCAN: ' + faultNode.id + '!' : 'DRONE-02 OK'}</text>
    </g>
  `;
}

function updateMinimap() {
  const miniSvg = document.getElementById('minimap-svg');
  const roomLbl = document.getElementById('minimap-room-lbl');
  if (!miniSvg) return;
  if (roomLbl) roomLbl.textContent = getCurrentRoomName(player.x, player.y);

  const analysis = analyzeRelation();
  const conflictIds = new Set(analysis.antisymConflicts.flat());
  const missingLoopIds = new Set(analysis.missingLoops);
  const depot = getDepotPos();

  const roomsSvg = MISSION_ROOMS.map(r =>
    `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="#17202c" stroke="#334155" stroke-width="8"/>`
  ).join('');
  const nodesSvg = nodes.map(n => {
    const hasErr = conflictIds.has(n.id) || missingLoopIds.has(n.id);
    return `<circle cx="${n.x}" cy="${n.y}" r="26" fill="${hasErr ? '#ef4444' : '#38bdf8'}" stroke="#fff" stroke-width="6"/>`;
  }).join('');

  miniSvg.innerHTML = `
    ${roomsSvg}
    <rect x="${depot.x - 45}" y="${depot.y - 30}" width="90" height="60" fill="#f59e0b"/>
    ${nodesSvg}
    <circle cx="${agv.x}" cy="${agv.y}" r="22" fill="#fbbf24"/>
    <circle cx="${robot.x}" cy="${robot.y}" r="26" fill="#60a5fa"/>
    <circle cx="${player.x}" cy="${player.y}" r="36" fill="#22c55e" stroke="#fff" stroke-width="10"/>
  `;
}

function updateParticles() {
  if (!particlesLayer) return;
  const now = Date.now();
  const analysis = analyzeRelation();
  if (now - lastParticleSpawn > 240 && particles.length < 18) {
    lastParticleSpawn = now;
    const reactor = nodes.find(n => n.id === 'R-200') || nodes[0];
    if (reactor) {
      if (!analysis.isAntisymmetric) {
        particles.push({
          x: reactor.x + (Math.random() - 0.5) * 36,
          y: reactor.y - 24,
          vy: -0.6 - Math.random() * 0.5,
          life: 1,
          color: Math.random() > 0.5 ? '#ef4444' : '#f59e0b',
          size: 5
        });
      } else if (analysis.isPartialOrder) {
        particles.push({
          x: reactor.x + (Math.random() - 0.5) * 44,
          y: reactor.y - 24,
          vy: -0.45 - Math.random() * 0.35,
          life: 1,
          color: Math.random() > 0.5 ? '#22c55e' : '#38bdf8',
          size: 4
        });
      }
    }
  }
  particles = particles.filter(p => {
    p.y += p.vy;
    p.life -= 0.02;
    return p.life > 0;
  });
  particlesLayer.innerHTML = particles.map(p =>
    `<rect x="${p.x.toFixed(1)}" y="${p.y.toFixed(1)}" width="${p.size}" height="${p.size}" fill="${p.color}" opacity="${p.life.toFixed(2)}"/>`
  ).join('');
}
