// ============================================================
// PELADA DO TUPI — site público
// Filtro de período, rankings, 3 gráficos (Chart.js) e histórico.
// ============================================================

const Estado = {
  jogadores: [],
  rodadas: [],       // todas, mais recente primeiro
  periodo: 'todos',  // 'todos' ou ano (número)
  ranking: 'efetivo',
  graficos: {},
};

// ---------- Inicialização ----------

document.addEventListener('DOMContentLoaded', iniciar);

async function iniciar() {
  aplicarTemaSalvo();
  document.getElementById('btn-tema').addEventListener('click', alternarTema);

  try {
    const { jogadores, rodadas } = await Dados.carregarTudo();
    Estado.jogadores = jogadores;
    Estado.rodadas = rodadas;
    montarFiltroPeriodo();
    montarAbasRanking();
    renderizarTudo();
  } catch (e) {
    document.getElementById('grade-rodadas').innerHTML =
      `<p class="mensagem erro">Erro ao carregar dados: ${e.message}</p>`;
  }
}

// ---------- Tema claro/escuro ----------

function aplicarTemaSalvo() {
  const tema = localStorage.getItem('tupi-tema') || 'claro';
  document.documentElement.dataset.tema = tema;
}

function alternarTema() {
  const atual = document.documentElement.dataset.tema;
  const novo = atual === 'claro' ? 'escuro' : 'claro';
  document.documentElement.dataset.tema = novo;
  localStorage.setItem('tupi-tema', novo);
  renderizarGraficos(); // re-renderiza para pegar as cores do tema
}

// ---------- Filtro de período ----------

function montarFiltroPeriodo() {
  const anos = Dados.anosDisponiveis(Estado.rodadas);
  const filtro = document.getElementById('filtro-periodo');
  filtro.innerHTML = '';
  const opcoes = [{ valor: 'todos', rotulo: 'Todos os tempos' }];
  for (const ano of anos.reverse()) opcoes.push({ valor: String(ano), rotulo: String(ano) });
  for (const op of opcoes) {
    const btn = document.createElement('button');
    btn.className = 'aba' + (Estado.periodo === op.valor ? ' ativa' : '');
    btn.textContent = op.rotulo;
    btn.dataset.periodo = op.valor;
    btn.addEventListener('click', () => {
      Estado.periodo = op.valor;
      filtro.querySelectorAll('.aba').forEach((b) => b.classList.toggle('ativa', b === btn));
      renderizarTudo();
    });
    filtro.appendChild(btn);
  }
}

function rodadasDoPeriodo() {
  if (Estado.periodo === 'todos') return Estado.rodadas;
  return Estado.rodadas.filter((r) => String(r.ano) === Estado.periodo);
}

// ---------- Rankings ----------

function montarAbasRanking() {
  document.getElementById('abas-ranking').addEventListener('click', (ev) => {
    const btn = ev.target.closest('.aba');
    if (!btn) return;
    Estado.ranking = btn.dataset.ranking;
    document.querySelectorAll('#abas-ranking .aba').forEach((b) => b.classList.toggle('ativa', b === btn));
    renderizarRanking();
  });
}

const CABECALHOS = {
  efetivo: 'Aproveitamento Efetivo',
  geral: 'Aproveitamento Geral',
  presencas: 'Maiores Presenças',
};

function renderizarRanking() {
  const rodadas = rodadasDoPeriodo();
  const stats = Dados.calcularEstatisticas(rodadas);
  const corte = Dados.cortePresencas(rodadas);
  const rankings = Dados.ordenarRankings(stats, corte);
  const lista = rankings[Estado.ranking];

  document.getElementById('rotulo-periodo').textContent =
    Estado.periodo === 'todos' ? '(todos os tempos)' : `(${Estado.periodo})`;

  // Aviso do critério de corte — visível apenas na aba Aproveitamento Geral
  const aviso = document.getElementById('aviso-corte');
  if (Estado.ranking === 'geral') {
    aviso.textContent =
      `⚖️ O Aproveitamento Geral só considera jogadores com pelo menos ${corte} presenças ` +
      `(≥ 30% das ${rodadas.length} rodadas do período, mínimo 7).`;
    aviso.classList.remove('escondido');
  } else {
    aviso.classList.add('escondido');
  }

  const tbody = document.querySelector('#tabela-ranking tbody');
  tbody.innerHTML = '';

  if (!lista.length) {
    const tr = document.createElement('tr');
    tr.innerHTML = `<td colspan="5" class="mensagem">Nenhum jogador atingiu o critério de ${corte} presenças neste período.</td>`;
    tbody.appendChild(tr);
    return;
  }

  lista.forEach((s, i) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td class="posicao">${i + 1}</td>
      <td>${s.nome}</td>
      <td class="num">${s.presencas}</td>
      <td class="num">${s.vitorias}</td>
      <td class="num">${Dados.fmtPct(s.aproveitamento)}</td>`;
    tbody.appendChild(tr);
  });
}

// ---------- Gráficos ----------

function coresDoTema() {
  const escuro = document.documentElement.dataset.tema === 'escuro';
  return {
    texto: escuro ? '#e8eaf0' : '#1b1d23',
    suave: escuro ? '#9aa1b1' : '#6b7280',
    grade: escuro ? '#2c3040' : '#e3e5ea',
    time1: '#2563eb',
    time2: '#dc2626',
    time3: '#f59e0b',
    primaria: escuro ? '#22c55e' : '#16a34a',
  };
}

function renderizarGraficos() {
  const rodadas = rodadasDoPeriodo();
  const stats = Dados.calcularEstatisticas(rodadas);
  const c = coresDoTema();

  const baseOptions = {
    responsive: true,
    plugins: { legend: { display: false } },
    scales: {
      x: { ticks: { color: c.texto, autoSkip: true }, grid: { color: c.grade } },
      y: { ticks: { color: c.texto }, grid: { color: c.grade }, beginAtZero: true },
    },
  };

  Object.values(Estado.graficos).forEach((g) => g.destroy());
  Estado.graficos = {};

  // 1) Vitórias por jogador (top 10) — só quem jogou ao menos 1 vez (tem vitória)
  const vitorias = [...stats]
    .filter((s) => s.vitorias > 0)
    .sort((a, b) => b.vitorias - a.vitorias || a.nome.localeCompare(b.nome, 'pt-BR'))
    .slice(0, 10);
  Estado.graficos.vitorias = new Chart(document.getElementById('grafico-vitorias'), {
    type: 'bar',
    data: {
      labels: vitorias.map((s) => s.nome),
      datasets: [{ data: vitorias.map((s) => s.vitorias), backgroundColor: c.primaria, borderRadius: 6 }],
    },
    options: baseOptions,
  });

  // 2) Jogadores mais frequentes (presenças ÷ total de rodadas do período, %)
  const totalRodadas = rodadas.length;
  const frequencia = [...stats]
    .filter((s) => s.presencas > 0)
    .map((s) => ({ ...s, frequencia: s.presencas / totalRodadas }))
    .sort((a, b) => b.frequencia - a.frequencia || a.nome.localeCompare(b.nome, 'pt-BR'))
    .slice(0, 10);
  Estado.graficos.frequencia = new Chart(document.getElementById('grafico-frequencia'), {
    type: 'bar',
    data: {
      labels: frequencia.map((s) => s.nome),
      datasets: [{
        data: frequencia.map((s) => Math.round(s.frequencia * 1000) / 10),
        backgroundColor: c.time2,
        borderRadius: 6,
      }],
    },
    options: {
      ...baseOptions,
      plugins: {
        ...baseOptions.plugins,
        tooltip: {
          callbacks: {
            label: (ctx) => {
              const s = frequencia[ctx.dataIndex];
              return `${ctx.parsed.y}% (${s.presencas} de ${totalRodadas} rodadas)`;
            },
          },
        },
      },
      scales: {
        ...baseOptions.scales,
        y: {
          ...baseOptions.scales.y,
          max: 100,
          ticks: { ...baseOptions.scales.y.ticks, callback: (v) => v + '%' },
        },
      },
    },
  });

  // 3) Aproveitamento por jogador (top 10, com presença)
  const aproveitamento = [...stats]
    .filter((s) => s.presencas > 0)
    .sort((a, b) => b.aproveitamento - a.aproveitamento || b.vitorias - a.vitorias)
    .slice(0, 10);
  Estado.graficos.aproveitamento = new Chart(document.getElementById('grafico-aproveitamento'), {
    type: 'bar',
    data: {
      labels: aproveitamento.map((s) => s.nome),
      datasets: [{
        data: aproveitamento.map((s) => Math.round(s.aproveitamento * 1000) / 10),
        backgroundColor: c.time1,
        borderRadius: 6,
      }],
    },
    options: {
      ...baseOptions,
      scales: {
        ...baseOptions.scales,
        y: {
          ...baseOptions.scales.y,
          max: 100,
          ticks: { ...baseOptions.scales.y.ticks, callback: (v) => v + '%' },
        },
      },
    },
  });
}

// ---------- Histórico de rodadas ----------

function renderizarHistorico() {
  const grade = document.getElementById('grade-rodadas');
  const rodadas = rodadasDoPeriodo();
  grade.innerHTML = '';

  if (!rodadas.length) {
    grade.innerHTML = '<p class="mensagem">Nenhuma rodada no período.</p>';
    return;
  }

  for (const r of rodadas) {
    const card = document.createElement('article');
    card.className = 'rodada-card';

    const selo = r.empate
      ? '<span class="selo selo-empate">Empate</span>'
      : (r.vencedor
          ? `<span class="selo selo-vitoria">Vitória do Time ${r.vencedor}</span>`
          : '<span class="selo">Sem resultado</span>');

    const timesHtml = [1, 2, 3].map((t) => {
      const jogadores = r.times[t];
      const itens = jogadores.map((j) => {
        const vencedor = !r.empate && r.vencedor === t;
        return `<li class="${vencedor ? 'vencedor' : ''}" title="${vencedor ? 'venceu' : ''}">${j.nome}</li>`;
      }).join('');
      return `<div class="mini-time t${t}">
        <div class="nome-time">Time ${t} (${jogadores.length})</div>
        <ul>${itens}</ul>
      </div>`;
    }).join('');

    const obs = r.observacoes
      ? `<div class="observacoes">💬 ${r.observacoes}</div>`
      : '';

    card.innerHTML = `
      <div class="rodada-data"><span>${Dados.fmtData(r.dataISO)}</span>${selo}</div>
      ${timesHtml}${obs}`;
    grade.appendChild(card);
  }
}

// ---------- Render geral ----------

function renderizarTudo() {
  renderizarRanking();
  renderizarGraficos();
  renderizarHistorico();
}