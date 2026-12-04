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

const NODE_META = {
  tank:             { icon: '🛢️', color: '#38bdf8', prefix: 'TK',   sub: 'Tanque' },
  reactor:          { icon: '⚛️', color: '#f87171', prefix: 'R',    sub: 'Reator CSTR' },
  conveyor_station: { icon: '📦', color: '#fbbf24', prefix: 'CONV', sub: 'Esteira NaOH' },
  separator:        { icon: '🧪', color: '#c084fc', prefix: 'SEP',  sub: 'Decantador' },
  pump:             { icon: '⚙️', color: '#34d399', prefix: 'P',    sub: 'Bomba' }
};

const TUTORIAL_LESSONS = [
  {
    title: 'Reflexividade (Recirculação)',
    introDesc: 'Olá! Eu sou o Engenheiro de Automação da planta de biodiesel. Vamos aprender a 1ª propriedade: REFLEXIVIDADE! Uma relação é reflexiva quando TODA máquina tem um auto-laço (a,a) ∈ R — ou seja, recirculação ou controle local.',
    demoBefore: 'Olhe a fábrica agora: o reator R-200 já tem um loop verde, mas TK-101 e TK-300 estão sem! Clique em "Próximo" para eu ligar a recirculação neles.',
    demoAction: () => { addAllSelfLoops(false); },
    demoAfter: 'Pronto! Eu adicionei os auto-laços em TK-101 e TK-300. Veja que o LED "Reflexiva" no painel à direita ficou VERDE!',
    practiceHint: (tool) => tool !== 'toggle-loop'
      ? '👉 Passo 1: Clique no botão piscando "🔄 Auto-Laço" na barra inferior!'
      : '👉 Passo 2: Agora clique nas máquinas piscando (TK-101 e TK-300) para ligar o auto-laço!',
    checkDone: (a) => a.isReflexive,
    doneText: '✅ PERFEITO! Você deixou todas as máquinas com auto-laço: Relação REFLEXIVA!',
    setup: () => {
      nodes = [
        { id: 'TK-101', label: 'TK-101', sub: 'Óleo Vegetal', x: 180, y: 310, type: 'tank' },
        { id: 'R-200',  label: 'R-200',  sub: 'Reator CSTR',  x: 450, y: 310, type: 'reactor' },
        { id: 'TK-300', label: 'TK-300', sub: 'Decantador',   x: 720, y: 310, type: 'separator' }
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
    title: 'Simetria vs. Antissimetria',
    introDesc: 'Agora vamos entender SIMETRIA e ANTISSIMETRIA! Quando dois equipamentos têm tubos de ida e volta (R-200 ↔ TK-201), isso é simétrico, mas viola a antissimetria — em dutos químicos, contra-fluxo causa contaminação!',
    demoBefore: 'Veja os tubos piscando em VERMELHO entre R-200 e TK-201: é um conflito de antissimetria! Clique em "Próximo" para eu apagar o tubo de retorno.',
    demoAction: () => { edges = edges.filter(e => e.id !== 's2'); },
    demoAfter: 'Feito! Removi o retorno TK-201 → R-200. Sem ida e volta entre máquinas distintas, o LED "Antissimétrica" acendeu em VERDE!',
    practiceHint: (tool) => tool !== 'delete'
      ? '👉 Passo 1: Clique no botão piscando "🗑️ Apagar" na barra inferior!'
      : '👉 Passo 2: Agora clique em um dos tubos VERMELHOS entre R-200 e TK-201 para removê-lo!',
    checkDone: (a) => a.isAntisymmetric,
    doneText: '✅ EXCELENTE! Contra-fluxo eliminado: agora a planta é ANTISSIMÉTRICA!',
    setup: () => {
      nodes = [
        { id: 'R-200',  label: 'R-200',  sub: 'Reator CSTR',    x: 340, y: 270, type: 'reactor' },
        { id: 'TK-201', label: 'TK-201', sub: 'Trocador Calor', x: 640, y: 270, type: 'tank' },
        { id: 'TK-300', label: 'TK-300', sub: 'Decantador',     x: 490, y: 470, type: 'separator' }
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
    title: 'Transitividade (Warshall)',
    introDesc: 'Vamos à 3ª propriedade: TRANSITIVIDADE! Se o fluido sai de A para B e de B para C, na relação de precedência também deve existir o atalho direto A → C. O Algoritmo de Warshall calcula todos esses atalhos automaticamente!',
    demoBefore: 'Veja as linhas ROXAS tracejadas no mapa: são os atalhos que faltam para fechar a transitividade. Clique em "Próximo" para eu rodar o Fecho de Warshall!',
    demoAction: () => { applyTransitiveClosure(false); },
    demoAfter: 'Pronto! O Algoritmo de Warshall conectou todos os atalhos faltantes e o LED "Transitiva" acendeu em VERDE!',
    practiceHint: () => '👉 Passo único: Clique no botão piscando "⚡ Fecho Warshall" no painel à direita!',
    checkDone: (a) => a.isTransitive,
    doneText: '✅ CONCLUÍDO! Algoritmo de Warshall fechou 100% da TRANSITIVIDADE!',
    setup: () => {
      nodes = [
        { id: 'TK-101', label: 'TK-101', sub: 'Óleo',       x: 160, y: 310, type: 'tank' },
        { id: 'R-200',  label: 'R-200',  sub: 'Reator',     x: 430, y: 200, type: 'reactor' },
        { id: 'TK-300', label: 'TK-300', sub: 'Decantador', x: 700, y: 310, type: 'separator' },
        { id: 'TK-402', label: 'TK-402', sub: 'B100 Final', x: 940, y: 310, type: 'tank' }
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
    title: 'Ordem Parcial vs. Ordem Total',
    introDesc: 'Por fim, a classificação! ORDEM PARCIAL = Reflexiva + Antissimétrica + Transitiva (nossa planta tem ramos paralelos como TK-101 e TK-102). Quando ligamos tudo em uma cadeia linear única sem ramos incomparáveis, vira ORDEM TOTAL!',
    demoBefore: 'Atualmente a planta é uma ORDEM PARCIAL. Clique em "Próximo" para eu ordenar todos os equipamentos em uma cadeia linear completa (ORDEM TOTAL)!',
    demoAction: () => { makeTotalOrder(false); },
    demoAfter: 'Veja no topo: "ORDEM TOTAL"! Todos os pares de equipamentos agora são comparáveis entre si!',
    practiceHint: () => '👉 Passo único: Clique no botão piscando "📏 Ordem Total" no painel à direita!',
    checkDone: (a) => a.isTotalOrder,
    doneText: '🏆 PARABÉNS! Você concluiu todas as lições! Agora pode usar o Modo Livre (Sandbox)!',
    setup: () => {
      resetPlantPreset(false);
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
const itemsLayer = document.getElementById('items-layer');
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

  if (currentTool === 'add-node' && (evt.target.id === 'floor-bg' || evt.target.closest('.sector-zones'))) {
    const pt = svgPoint(evt);
    const typeKey = document.getElementById('new-node-type').value;
    const meta = NODE_META[typeKey];
    let newId = `${meta.prefix}-${500 + nodeCounter++}`;
    while (nodes.some(n => n.id === newId)) newId = `${meta.prefix}-${500 + nodeCounter++}`;
    nodes.push({
      id: newId,
      label: newId,
      sub: meta.sub,
      x: Math.max(60, Math.min(1040, Math.round(pt.x / 16) * 16)),
      y: Math.max(60, Math.min(600, Math.round(pt.y / 16) * 16)),
      type: typeKey
    });
    renderAll();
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

function handleNodeClick(nodeId, evt) {
  evt.stopPropagation();
  if (currentTool === 'delete') {
    nodes = nodes.filter(n => n.id !== nodeId);
    edges = edges.filter(e => e.from !== nodeId && e.to !== nodeId);
    renderAll();
    return;
  }
  if (currentTool === 'toggle-loop') {
    toggleSelfLoop(nodeId);
    return;
  }
  if (currentTool === 'add-pipe' || currentTool === 'add-conveyor' || currentTool === 'add-cable') {
    const kind = currentTool === 'add-pipe' ? 'pipe' : (currentTool === 'add-conveyor' ? 'conveyor' : 'cable');
    if (!pendingSource) {
      pendingSource = nodeId;
      document.getElementById('mode-hint').textContent =
        `Origem: ${nodeId} — Agora clique na máquina de DESTINO (ou em ${nodeId} de novo para auto-laço).`;
      renderAll();
    } else {
      addEdge(pendingSource, nodeId, kind);
      pendingSource = null;
      previewLine.setAttribute('visibility', 'hidden');
      renderAll();
    }
    return;
  }
  inspectNode(nodeId);
}

function handleEdgeClick(edgeId, evt) {
  evt.stopPropagation();
  if (currentTool === 'delete') {
    edges = edges.filter(e => e.id !== edgeId);
    renderAll();
    return;
  }
  const e = edges.find(ed => ed.id === edgeId);
  if (e) {
    const tipo = e.kind === 'pipe' ? 'Tubulação Pressurizada' : (e.kind === 'conveyor' ? 'Esteira Transportadora' : 'Cabo de Sinal / CLP');
    document.getElementById('inspector-box').innerHTML =
      `<strong>Conexão:</strong> ${e.from} → ${e.to}<br>` +
      `<strong>Tipo:</strong> ${tipo}<br>` +
      `<strong>Par:</strong> (${e.from}, ${e.to}) ∈ R`;
  }
}

function addEdge(from, to, kind = 'pipe') {
  if (edges.some(e => e.from === from && e.to === to)) return;
  edges.push({ id: 'e_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), from, to, kind });
}

function toggleSelfLoop(nodeId) {
  const idx = edges.findIndex(e => e.from === nodeId && e.to === nodeId);
  if (idx >= 0) edges.splice(idx, 1);
  else edges.push({ id: 'loop_' + nodeId + '_' + Date.now(), from: nodeId, to: nodeId, kind: 'pipe' });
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
  for (const n of nodes) {
    if (!edges.some(e => e.from === n.id && e.to === n.id)) {
      edges.push({ id: 'loop_' + n.id + '_' + Date.now(), from: n.id, to: n.id, kind: 'pipe' });
    }
  }
  if (doRender) renderAll();
}

function toggleGhostTransitive() {
  showGhostTransitive = !showGhostTransitive;
  renderAll();
}

function applyTransitiveClosure(doRender = true) {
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

  for (const e of edges) {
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
      inner.setAttribute('class', 'pipe-flow'); inner.setAttribute('marker-end', 'url(#arrow-loop)');

      g.appendChild(casing); g.appendChild(inner);
      edgesLayer.appendChild(g);
      continue;
    }

    const hasReverse = edges.some(other => other.from === e.to && other.to === e.from);
    const pts = getEdgeEndpoints(e, hasReverse);
    const d = `M ${pts.sx} ${pts.sy} L ${pts.ex} ${pts.ey}`;

    const casing = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    casing.setAttribute('d', d); casing.setAttribute('fill', 'none');
    casing.setAttribute('stroke', e.kind === 'conveyor' ? '#3f3f46' : (e.kind === 'cable' ? '#1a2e05' : '#0f172a'));
    casing.setAttribute('stroke-width', e.kind === 'conveyor' ? '15' : (e.kind === 'cable' ? '8' : '12'));
    casing.setAttribute('class', 'edge-casing');

    const flow = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    flow.setAttribute('d', d); flow.setAttribute('fill', 'none');
    if (isConflict) {
      flow.setAttribute('stroke', '#f87171');
      flow.setAttribute('stroke-width', '5');
      flow.setAttribute('marker-end', 'url(#arrow-warn)');
    } else if (e.kind === 'conveyor') {
      flow.setAttribute('stroke', '#fbbf24');
      flow.setAttribute('stroke-width', '7');
      flow.setAttribute('class', 'conveyor-treads');
      flow.setAttribute('marker-end', 'url(#arrow-conv)');
    } else if (e.kind === 'cable') {
      flow.setAttribute('stroke', '#a3e635');
      flow.setAttribute('stroke-width', '3.5');
      flow.setAttribute('class', 'pipe-flow');
      flow.setAttribute('marker-end', 'url(#arrow-cable)');
    } else {
      flow.setAttribute('stroke', '#38bdf8');
      flow.setAttribute('stroke-width', '4.5');
      flow.setAttribute('class', 'pipe-flow');
      flow.setAttribute('marker-end', 'url(#arrow-pipe)');
    }

    g.appendChild(casing); g.appendChild(flow);

    // Hitbox larga invisível para facilitar clique em tubos/esteiras/cabos!
    const hitbox = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    hitbox.setAttribute('d', d);
    hitbox.setAttribute('fill', 'none');
    hitbox.setAttribute('stroke', 'transparent');
    hitbox.setAttribute('stroke-width', '26');
    g.appendChild(hitbox);

    // Flanges pixeladas nas pontas das tubulações
    if (e.kind === 'pipe' && !isConflict) {
      const f1 = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      f1.setAttribute('x', pts.sx - 4); f1.setAttribute('y', pts.sy - 4);
      f1.setAttribute('width', '8'); f1.setAttribute('height', '8');
      f1.setAttribute('fill', '#64748b'); f1.setAttribute('stroke', '#0b0d11'); f1.setAttribute('stroke-width', '1');
      g.appendChild(f1);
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

// === LOOP DE ANIMAÇÃO DE ITENS NAS ESTEIRAS E TUBOS (ESTILO FACTORIO) ===
function animateFactoryItems() {
  animPhase = (animPhase + 0.008) % 1;
  itemsLayer.innerHTML = '';

  for (const e of edges) {
    if (e.from === e.to) continue;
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

function openLesson(idx) {
  missionOpen = false;
  tutorialOpen = true;
  tutorialIndex = idx;
  tutorialPhase = 'intro';
  demoStep = 0;
  setTool('move', document.querySelector('.hot-btn[data-tool="move"]'));
  TUTORIAL_LESSONS[tutorialIndex].setup();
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
  document.getElementById('start-menu').classList.remove('hidden');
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
    problem: 'A produção dobrou! Adicione uma NOVA MÁQUINA no Setor 100 ("+ Máquina"), ligue uma ESTEIRA ("+ Esteira") dela até o TK-103 e deixe a planta inteira em ORDEM PARCIAL (Reflexiva + Antissimétrica + Transitiva).',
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
  clearSpotlights();
  setTool('move', document.querySelector('.hot-btn[data-tool="move"]'));
  MISSIONS[missionIndex].setup();
  renderAll();
}

function nextMission() {
  openMission((missionIndex + 1) % MISSIONS.length);
}

function updateMissionUI(analysis, panel, backdrop) {
  panel.classList.remove('hidden');
  panel.className = 'eng-guide mode-mini';
  positionEngineerSmart(panel);
  backdrop.classList.add('hidden');
  document.getElementById('big-pointer').classList.add('hidden');

  const M = MISSIONS[missionIndex];
  const goals = M.goals(analysis);
  const allDone = goals.every(g => g.ok);

  document.getElementById('tut-step-badge').textContent = `MISSÃO ${missionIndex + 1}/${MISSIONS.length}`;
  document.getElementById('tut-title').textContent = M.title;
  document.getElementById('tut-desc').textContent = M.problem;

  const checklistHtml = goals.map(g => `${g.ok ? '✅' : '⏳'} ${g.text}`).join('<br>');
  document.getElementById('tut-action-box').innerHTML = checklistHtml;

  const stEl = document.getElementById('tut-status-msg');
  stEl.textContent = allDone ? M.doneText : '🔧 Use a barra inferior e o painel direito para resolver!';
  stEl.className = 'tut-status-msg' + (allDone ? ' done' : '');

  const nav = document.getElementById('tut-nav');
  if (allDone) {
    const isLast = missionIndex === MISSIONS.length - 1;
    nav.innerHTML = isLast
      ? `<button class="px-btn px-btn-sm px-btn-amber" onclick="openStartMenu()">🏠 Voltar ao Menu</button>`
      : `<button class="px-btn px-btn-sm px-btn-green" onclick="nextMission()">Próxima Missão ▶</button>`;
  } else {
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
    panel.className = 'eng-guide mode-mini';
    positionEngineerSmart(panel);
    backdrop.classList.add('hidden');
    const done = L.checkDone(analysis);
    if (done) {
      desc.textContent = L.doneText;
      actionBox.textContent = '🎉 Missão cumprida!';
      stEl.textContent = 'Você dominou este conceito!';
      stEl.classList.add('done');
      const isLast = tutorialIndex === TUTORIAL_LESSONS.length - 1;
      nav.innerHTML = isLast
        ? `<button class="px-btn px-btn-sm px-btn-amber" onclick="finishTutorial()">🚨 Ir para Modo Missão!</button>`
        : `<button class="px-btn px-btn-sm px-btn-green" onclick="nextTutorial()">Próxima Lição ▶</button>`;
    } else {
      // TRAVA ESTRITA: só permite clicar no passo certo da ordem certa!
      document.body.classList.add('tut-strict-lock');
      desc.textContent = 'Sua vez! Siga exatamente o destaque dourado (o resto está bloqueado para facilitar):';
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
  setTool('move', document.querySelector('.hot-btn[data-tool="move"]'));
  TUTORIAL_LESSONS[tutorialIndex].setup();
  renderAll();
}

function finishTutorial() {
  openMission(0);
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
