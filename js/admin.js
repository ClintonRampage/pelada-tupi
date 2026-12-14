// ============================================================
// PELADA DO TUPI — painel do dono (admin.html)
// Login com senha (verificada na Edge Function), montagem dos
// times por arrastar-e-soltar (com toque no celular), salvamento
// via Edge Function salvar-rodada.
// ============================================================

const FUNCAO_URL = `${SUPABASE_URL}/functions/v1/salvar-rodada`;
const CHAVE_SESSAO = 'tupi-admin-sessao'; // sessionStorage: token de sessão local

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => [...document.querySelectorAll(sel)];

// ------------------------------------------------------------
// Estado
// ------------------------------------------------------------
const Estado = {
  todosJogadores: [], // [{ id, nome }]
  rodadaAtual: null,  // rodada carregada do servidor (ou null = nova)
  pool: [],           // [{ jogador_id, nome }] fora dos times
  times: { 1: [], 2: [], 3: [] }, // [{ jogador_id, nome }]
  selecionado: null,  // { jogador_id, nome, de } p/ toque no celular
  arrastando: null,   // { jogador_id, nome, de } p/ drag and drop
};

// ------------------------------------------------------------
// Mensagens
// ------------------------------------------------------------
function msg(el, texto, tipo) {
  el.textContent = texto;
  el.classList.remove('escondido');
  el.classList.toggle('ok', tipo === 'ok');
  el.classList.toggle('erro', tipo === 'erro');
}

function limparMsg(el) {
  el.textContent = '';
  el.classList.add('escondido');
}

// ------------------------------------------------------------
// Chamadas à Edge Function
// ------------------------------------------------------------
async function chamarFuncao(acao, senha, corpo = {}) {
  const resp = await fetch(FUNCAO_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY },
    body: JSON.stringify({ acao, senha, ...corpo }),
  });
  const dados = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(dados.erro || `Falha na função (${resp.status})`);
  }
  return dados;
}

function senhaSalva() {
  return sessionStorage.getItem(CHAVE_SESSAO) || '';
}

// ------------------------------------------------------------
// Login / logout
// ------------------------------------------------------------
async function verificarSenha(senha) {
  await chamarFuncao('verificar', senha);
  sessionStorage.setItem(CHAVE_SESSAO, senha);
}

function entrarNoPainel() {
  $('#tela-senha').classList.add('escondido');
  $('#tela-admin').classList.remove('escondido');
  iniciarPainel();
}

function sairDoPainel() {
  sessionStorage.removeItem(CHAVE_SESSAO);
  location.reload();
}

$('#form-senha').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const btn = ev.target.querySelector('button[type="submit"]');
  const senha = $('#senha').value;
  btn.disabled = true;
  try {
    await verificarSenha(senha);
    entrarNoPainel();
  } catch (e) {
    msg($('#msg-senha'), e.message.includes('401') || e.message.includes('incorreta')
      ? 'Senha incorreta.' : `Erro: ${e.message}`, 'erro');
  } finally {
    btn.disabled = false;
    $('#senha').value = '';
  }
});

$('#btn-sair').addEventListener('click', sairDoPainel);

// ------------------------------------------------------------
// Tema (mesma chave do site público)
// ------------------------------------------------------------
function aplicarTema(tema) {
  document.documentElement.setAttribute('data-tema', tema);
  localStorage.setItem('tupi-tema', tema);
}

$('#btn-tema').addEventListener('click', () => {
  const atual = document.documentElement.getAttribute('data-tema');
  aplicarTema(atual === 'escuro' ? 'claro' : 'escuro');
});

aplicarTema(localStorage.getItem('tupi-tema') || 'claro');

// ------------------------------------------------------------
// Inicialização do painel
// ------------------------------------------------------------
async function iniciarPainel() {
  try {
    const { jogadores, rodadas } = await Dados.carregarTudo();
    Estado.todosJogadores = jogadores;
    popularSelectRodadas(rodadas);
    render();
  } catch (e) {
    msg($('#msg-admin'), `Erro ao carregar dados: ${e.message}`, 'erro');
  }
}

function popularSelectRodadas(rodadas) {
  const sel = $('#sel-rodada');
  sel.innerHTML = '<option value="">— nova rodada pela data —</option>';
  for (const rd of rodadas) {
    const opt = document.createElement('option');
    opt.value = rd.id;
    opt.textContent = `${Dados.fmtData(rd.dataISO)} (${rd.membros.length} jogadores)`;
    sel.appendChild(opt);
  }
}

// ------------------------------------------------------------
// Carregar rodada (nova ou existente)
// ------------------------------------------------------------
async function carregarRodada() {
  limparMsg($('#msg-admin'));
  const selRodada = $('#sel-rodada');
  const idExistente = selRodada.value;
  const dataEscolhida = $('#sel-data').value;

  let rodada = null;
  if (idExistente) {
    const { rodadas } = await Dados.carregarTudo();
    rodada = rodadas.find((r) => r.id === idExistente) || null;
    if (!rodada) throw new Error('Rodada não encontrada.');
    $('#sel-data').value = rodada.dataISO;
  } else if (dataEscolhida) {
    const { rodadas } = await Dados.carregarTudo();
    rodada = rodadas.find((r) => r.dataISO === dataEscolhida) || null;
  } else {
    throw new Error('Escolha a data de uma nova rodada ou selecione uma existente.');
  }

  Estado.rodadaAtual = rodada;

  if (rodada) {
    // Carrega membros já distribuídos
    Estado.times = { 1: [], 2: [], 3: [] };
    for (const m of rodada.membros) Estado.times[m.time].push({ jogador_id: m.jogador_id, nome: m.nome });
    $('#obs').value = rodada.observacoes || '';
    $('#sel-vencedor').value = rodada.vencedor ? String(rodada.vencedor) : '';
    msg($('#msg-admin'), `Editando a rodada de ${Dados.fmtData(rodada.dataISO)}. Alterações substituem os dados anteriores.`, 'ok');
  } else {
    Estado.times = { 1: [], 2: [], 3: [] };
    $('#obs').value = '';
    $('#sel-vencedor').value = '';
    msg($('#msg-admin'), `Nova rodada: ${Dados.fmtData(dataEscolhida)}. Monte os times e salve.`, 'ok');
  }

  atualizarPool();
  render();
}

$('#btn-carregar').addEventListener('click', () => carregarRodada().catch((e) => msg($('#msg-admin'), e.message, 'erro')));

// ------------------------------------------------------------
// Pool e contagem
// ------------------------------------------------------------
function atualizarPool() {
  const emTime = new Set();
  for (const t of [1, 2, 3]) for (const m of Estado.times[t]) emTime.add(m.jogador_id);
  Estado.pool = Estado.todosJogadores.filter((j) => !emTime.has(j.id));
}

function render() {
  // pool
  const ulPool = $('#pool');
  ulPool.innerHTML = '';
  for (const j of Estado.pool) ulPool.appendChild(criarCardJogador(j, 'pool'));

  // times
  for (const t of [1, 2, 3]) {
    const ul = document.querySelector(`.lista-jogadores[data-time="${t}"]`);
    ul.innerHTML = '';
    for (const m of Estado.times[t]) ul.appendChild(criarCardJogador(m, t));
  }

  // contagem
  const total = [1, 2, 3].reduce((s, t) => s + Estado.times[t].length, 0);
  const contagens = [1, 2, 3].map((t) => Estado.times[t].length).join(' / ');
  $('#info-contagem').textContent = `Total: ${total} · T1: ${Estado.times[1].length} · T2: ${Estado.times[2].length} · T3: ${Estado.times[3].length}`;
  $('#btn-excluir').classList.toggle('escondido', !Estado.rodadaAtual);

  marcarSelecionado();
}

function criarCardJogador(jogador, de) {
  const li = document.createElement('li');
  li.className = 'jogador';
  li.draggable = true;
  li.dataset.jogadorId = jogador.jogador_id;
  li.dataset.de = de; // 'pool' | '1' | '2' | '3'
  li.textContent = jogador.nome;

  if (de !== 'pool') {
    const btn = document.createElement('button');
    btn.className = 'remover';
    btn.textContent = '✕';
    btn.title = 'Devolver ao pool';
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      moverJogador(jogador, de, 'pool');
    });
    li.appendChild(btn);
  }

  // --- Drag and drop (desktop) ---
  li.addEventListener('dragstart', (ev) => {
    Estado.arrastando = { ...jogador, de };
    li.classList.add('arrastando');
    ev.dataTransfer.setData('text/plain', jogador.jogador_id);
    ev.dataTransfer.effectAllowed = 'move';
  });
  li.addEventListener('dragend', () => {
    Estado.arrastando = null;
    li.classList.remove('arrastando');
    $$('.zona-time, #pool').forEach((z) => z.classList.remove('arrastando-sobre'));
  });

  // --- Toque (mobile): selecionar e depois tocar no destino ---
  li.addEventListener('click', () => {
    if (Estado.selecionado && Estado.selecionado.jogador_id === jogador.jogador_id) {
      Estado.selecionado = null; // desmarca
    } else {
      Estado.selecionado = { ...jogador, de };
    }
    marcarSelecionado();
  });

  return li;
}

function marcarSelecionado() {
  $$('.jogador').forEach((el) => {
    el.classList.toggle('selecionado', Estado.selecionado && el.dataset.jogadorId === Estado.selecionado.jogador_id);
  });
}

// Zonas de destino: as três zonas de time + o pool recebem soltar/toque
for (const zona of [...$$('.zona-time'), $('#pool')]) {
  zona.addEventListener('dragover', (ev) => {
    ev.preventDefault();
    ev.dataTransfer.dropEffect = 'move';
    zona.classList.add('arrastando-sobre');
  });
  zona.addEventListener('dragleave', () => zona.classList.remove('arrastando-sobre'));
  zona.addEventListener('drop', (ev) => {
    ev.preventDefault();
    zona.classList.remove('arrastando-sobre');
    if (!Estado.arrastando) return;
    const destino = zona === $('#pool') ? 'pool' : zona.dataset.time;
    moverJogador(Estado.arrastando, Estado.arrastando.de, destino);
    Estado.arrastando = null;
  });
  // Fallback de toque: se algo estiver selecionado, tocar na zona move o jogador
  zona.addEventListener('click', () => {
    if (!Estado.selecionado) return;
    const destino = zona === $('#pool') ? 'pool' : zona.dataset.time;
    moverJogador(Estado.selecionado, Estado.selecionado.de, destino);
    Estado.selecionado = null;
    marcarSelecionado();
  });
}

function moverJogador(jogador, de, destino) {
  if (de === destino) return;

  // Remove da origem
  if (de === 'pool') {
    // nada a remover do pool (ele é recalculado)
  } else {
    Estado.times[de] = Estado.times[de].filter((m) => m.jogador_id !== jogador.jogador_id);
  }

  // Adiciona ao destino
  const nome = jogador.nome;
  const jogadorId = jogador.jogador_id || jogador.id;
  if (destino === 'pool') {
    // pool é derivado: basta sair do time
  } else if (!Estado.times[destino].some((m) => m.jogador_id === jogadorId)) {
    Estado.times[destino].push({ jogador_id: jogadorId, nome });
  }

  Estado.selecionado = null;
  atualizarPool();
  render();
}

$('#btn-limpar').addEventListener('click', () => {
  Estado.times = { 1: [], 2: [], 3: [] };
  Estado.selecionado = null;
  atualizarPool();
  render();
});

// ------------------------------------------------------------
// Salvar
// ------------------------------------------------------------
$('#btn-salvar').addEventListener('click', async () => {
  const btn = $('#btn-salvar');
  const data = $('#sel-data').value;
  if (!data) return msg($('#msg-admin'), 'Escolha a data da rodada.', 'erro');

  const membros = [];
  for (const t of [1, 2, 3]) for (const m of Estado.times[t]) membros.push({ jogador_id: m.jogador_id, time: t });
  if (membros.length < 2) return msg($('#msg-admin'), 'Coloque pelo menos 2 jogadores nos times.', 'erro');

  const vencedorSel = $('#sel-vencedor').value;
  const payload = {
    data,
    membros,
    vencedor: vencedorSel ? Number(vencedorSel) : null, // vazio = empate
    observacoes: $('#obs').value.trim(),
  };

  btn.disabled = true;
  try {
    await chamarFuncao('salvar', senhaSalva(), payload);
    msg($('#msg-admin'), `Rodada de ${Dados.fmtData(data)} salva com sucesso!`, 'ok');
    // Recarrega select e estado local
    const { rodadas } = await Dados.carregarTudo();
    popularSelectRodadas(rodadas);
    const salva = rodadas.find((r) => r.dataISO === data);
    Estado.rodadaAtual = salva || null;
    if (salva) {
      $('#sel-rodada').value = salva.id;
      Estado.times = { 1: [], 2: [], 3: [] };
      for (const m of salva.membros) Estado.times[m.time].push({ jogador_id: m.jogador_id, nome: m.nome });
      $('#obs').value = salva.observacoes || '';
      $('#sel-vencedor').value = salva.vencedor ? String(salva.vencedor) : '';
      atualizarPool();
      render();
    }
  } catch (e) {
    const texto = e.message.includes('401') || e.message.includes('incorreta')
      ? 'Senha incorreta — faça login novamente.'
      : e.message;
    msg($('#msg-admin'), texto, 'erro');
  } finally {
    btn.disabled = false;
  }
});

// ------------------------------------------------------------
// Excluir rodada existente
// ------------------------------------------------------------
$('#btn-excluir').addEventListener('click', async () => {
  if (!Estado.rodadaAtual) return;
  const ok = confirm(`Excluir a rodada de ${Dados.fmtData(Estado.rodadaAtual.dataISO)} e todos os seus dados?`);
  if (!ok) return;

  const btn = $('#btn-excluir');
  btn.disabled = true;
  try {
    await chamarFuncao('excluir', senhaSalva(), { rodada_id: Estado.rodadaAtual.id });
    msg($('#msg-admin'), 'Rodada excluída.', 'ok');
    Estado.rodadaAtual = null;
    Estado.times = { 1: [], 2: [], 3: [] };
    $('#obs').value = '';
    $('#sel-vencedor').value = '';
    $('#sel-rodada').value = '';
    const { rodadas } = await Dados.carregarTudo();
    popularSelectRodadas(rodadas);
    atualizarPool();
    render();
  } catch (e) {
    msg($('#msg-admin'), e.message, 'erro');
  } finally {
    btn.disabled = false;
  }
});

// ------------------------------------------------------------
// Sessão existente? (volta direto ao painel)
// ------------------------------------------------------------
(async () => {
  const senha = senhaSalva();
  if (!senha) return;
  try {
    await chamarFuncao('verificar', senha);
    entrarNoPainel();
  } catch {
    sessionStorage.removeItem(CHAVE_SESSAO);
  }
})();
