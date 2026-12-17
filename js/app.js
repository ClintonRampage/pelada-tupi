// ============================================================
// PELADA DO TUPI — site público
// Contador da pelada, destaque, Hall da Zoeira, números,
// rankings, 3 gráficos (Chart.js) e histórico das rodadas.
// ============================================================

const Estado = {
  jogadores: [],
  rodadas: [],       // todas, mais recente primeiro
  periodo: 'todos',  // 'todos' ou ano (número)
  ranking: 'efetivo',
  graficos: {},
};

const MEDALHAS = ['🥇', '🥈', '🥉'];
const EMOJIS_PREMIO = ['⚽', '🎉', '👑', '🍺', '🥳', '💚'];

function escaparHtml(texto) {
  return String(texto ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

/** Emoji-chips de personagem (lore) ao lado do nome do jogador. */
function chipsLore(nome) {
  const chips = LORE_JOGADORES[nome];
  if (!chips) return '';
  return chips
    .map((c) => `<span class="lore-chip" title="${escaparHtml(c.titulo)}">${c.emoji}</span>`)
    .join('');
}

function movimentoReduzido() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Chuvinha de emojis saindo de um elemento (respeita prefers-reduced-motion). */
function soltarConfete(origem) {
  if (movimentoReduzido()) return;
  const rect = origem.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  for (let i = 0; i < 18; i++) {
    const part = document.createElement('span');
    part.className = 'confete-pelada';
    part.textContent = EMOJIS_PREMIO[Math.floor(Math.random() * EMOJIS_PREMIO.length)];
    part.setAttribute('aria-hidden', 'true');
    part.style.left = `${cx}px`;
    part.style.top = `${cy}px`;
    part.style.fontSize = `${1 + Math.random() * 0.8}rem`;
    part.style.setProperty('--dx', `${Math.round((Math.random() - 0.5) * 320)}px`);
    part.style.setProperty('--dy', `${Math.round(10 + Math.random() * 110)}px`);
    part.style.setProperty('--rot', `${Math.round((Math.random() - 0.5) * 540)}deg`);
    part.style.animationDelay = `${Math.round(Math.random() * 70)}ms`;
    document.body.appendChild(part);
    setTimeout(() => part.remove(), 1400);
  }
}

// ---------- Inicialização ----------

document.addEventListener('DOMContentLoaded', iniciar);

async function iniciar() {
  aplicarTemaSalvo();
  document.getElementById('btn-tema').addEventListener('click', alternarTema);
  renderizarContadorPelada();
  renderizarPersonagens();

  try {
    const { jogadores, rodadas } = await Dados.carregarTudo();
    Estado.jogadores = jogadores;
    Estado.rodadas = rodadas;
    montarFiltroPeriodo();
    montarAbasRanking();
    renderizarTudo();
  } catch (e) {
    document.getElementById('grade-rodadas').innerHTML =
      `<p class="mensagem erro">Erro ao carregar dados: ${escaparHtml(e.message)}</p>`;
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

// ---------- Contador da próxima pelada ----------

function renderizarContadorPelada() {
  const alvo = document.getElementById('contador-pelada');
  if (!alvo) return;
  const c = Resenha.contagemPelada();

  if (c.hoje) {
    alvo.innerHTML = `
      <button type="button" class="contador-card hoje" data-confete title="Clica aí! 😎">
        <span class="contador-emoji" aria-hidden="true">⚽</span>
        <span class="contador-texto">
          <span class="contador-titulo">🔥 HOJE TEM PELADA!</span>
          <span class="contador-sub">Bota o colete, chama a resenha e bora!</span>
        </span>
      </button>`;
  } else {
    const frase = c.dias === 1 ? 'Falta 1 dia para a pelada' : `Faltam ${c.dias} dias para a pelada`;
    const dataFmt = c.data.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' });
    alvo.innerHTML = `
      <div class="contador-card">
        <span class="contador-emoji" aria-hidden="true">⏳</span>
        <span class="contador-texto">
          <span class="contador-titulo">${frase}</span>
          <span class="contador-sub">Próxima pelada: ${escaparHtml(dataFmt)}</span>
        </span>
      </div>`;
  }

  alvo.querySelectorAll('[data-confete]').forEach((el) => {
    el.addEventListener('click', () => soltarConfete(el));
  });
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

// ---------- Destaque da última pelada ----------

function renderizarDestaque() {
  const alvo = document.getElementById('destaque-ultima');
  if (!alvo) return;
  const r = rodadasDoPeriodo()[0]; // lista já vem da mais recente para a mais antiga

  if (!r) {
    alvo.innerHTML = '';
    alvo.classList.add('escondido');
    return;
  }
  alvo.classList.remove('escondido');

  const dataFmt = Dados.fmtData(r.dataISO);
  let resultadoHtml;

  if (r.empate) {
    resultadoHtml = `
      <div class="destaque-vencedor">🤝 Deu empate!</div>
      <div class="destaque-detalhe">Ninguém venceu: todo mundo saiu com presença e ninguém levou 'v'.</div>`;
  } else if (r.vencedor) {
    const nomes = (r.times[r.vencedor] || []).map((j) => escaparHtml(j.nome)).join(' · ');
    resultadoHtml = `
      <div class="destaque-vencedor">👑 Time ${r.vencedor} venceu!</div>
      <div class="destaque-nomes">${nomes}</div>`;
  } else {
    resultadoHtml = '<div class="destaque-vencedor">🤔 Resultado não registrado</div>';
  }

  const resenha = r.observacoes
    ? `<div class="destaque-resenha"><span class="obs-rotulo">💬 Resenha do dia</span>${escaparHtml(r.observacoes)}</div>`
    : '<div class="destaque-resenha vazia">💬 Sem resenha registrada dessa vez.</div>';

  alvo.innerHTML = `
    <div class="destaque-card">
      <div class="destaque-topo">
        <span class="destaque-selo">🏆 Destaque da última pelada</span>
        <span class="destaque-data">${dataFmt} · ${r.membros.length} em campo</span>
      </div>
      ${resultadoHtml}
      ${resenha}
    </div>`;
}

// ---------- Hall da Zoeira ----------

function renderizarHall() {
  const alvo = document.getElementById('hall-zoeira');
  if (!alvo) return;
  const premios = Resenha.calcularPremios(rodadasDoPeriodo());

  if (!premios.length) {
    alvo.innerHTML = '<p class="mensagem">Nenhuma rodada no período — sem prêmios por enquanto. 👻</p>';
    return;
  }

  alvo.innerHTML = premios.map((p) => {
  const interativo = p.id === 'rei';
    return `
      <article class="premio-card premio-${p.id}" data-premio="${p.id}"${interativo ? ' role="button" tabindex="0" title="Clica aí! 😎"' : ''}>
        <div class="premio-emoji" aria-hidden="true">${p.emoji}</div>
        <div class="premio-titulo">${escaparHtml(p.titulo)}</div>
        <div class="premio-nomes">${escaparHtml(Resenha.listarNomes(p.nomes))}</div>
        <div class="premio-valor">${escaparHtml(p.valor)}</div>
        <div class="premio-detalhe">${escaparHtml(p.detalhe)}</div>
        <div class="premio-desc">${escaparHtml(p.descricao)}</div>
      </article>`;
  }).join('');

  const rei = alvo.querySelector('[data-premio="rei"]');
  if (rei) {
    rei.addEventListener('click', () => soltarConfete(rei));
    rei.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        soltarConfete(rei);
      }
    });
  }
}

// ---------- Números da Pelada ----------

function renderizarNumeros() {
  const alvo = document.getElementById('numeros-pelada');
  if (!alvo) return;
  const rodadas = rodadasDoPeriodo();
  const { peladas, empates } = Resenha.contarJogos(rodadas);
  const { lista: duplas, extras } = Resenha.calcularDuplas(rodadas);

  const duplasHtml = duplas.length
    ? `<ol class="duplas-lista">
        ${duplas.map((d) => `
          <li class="dupla-item">
            <span class="dupla-pos" aria-label="${d.posicao}º lugar">${MEDALHAS[d.posicao - 1] || `${d.posicao}º`}</span>
            <span class="dupla-nomes">${escaparHtml(d.a)} + ${escaparHtml(d.b)}</span>
            <span class="dupla-vitorias">${d.vitorias} ${d.vitorias === 1 ? 'vitória' : 'vitórias'}</span>
          </li>`).join('')}
      </ol>
      ${extras ? `<p class="dupla-extras">e mais ${extras} ${extras === 1 ? 'dupla empatada' : 'duplas empatadas'}…</p>` : ''}`
    : '<p class="mensagem">Sem rodadas com vencedor nesse período.</p>';

  alvo.innerHTML = `
    <div class="numeros-topo">
      <div class="numero-item">
        <div class="numero-valor">${peladas}</div>
        <div class="numero-rotulo">⚽ ${peladas === 1 ? 'Pelada' : 'Peladas'}</div>
      </div>
      <div class="numero-item">
        <div class="numero-valor">${empates}</div>
        <div class="numero-rotulo">🤝 ${empates === 1 ? 'Empate' : 'Empates'}</div>
      </div>
    </div>
    <div class="duplas-bloco">
      <h3>👯 Duplas mais vencedoras</h3>
      ${duplasHtml}
    </div>`;
}

// ---------- Personagens da Pelada (lore) ----------

function renderizarPersonagens() {
  const alvo = document.getElementById('personagens-pelada');
  if (!alvo) return;
  alvo.innerHTML = LORE_GRUPOS.map((g) => `
    <div class="personagem-grupo">
      <div class="personagem-emoji" aria-hidden="true">${g.emoji}</div>
      <div>
        <div class="personagem-titulo">${escaparHtml(g.titulo)}</div>
        <div class="personagem-nomes">${escaparHtml(Resenha.listarNomes(g.nomes))}</div>
        <div class="personagem-desc">${escaparHtml(g.descricao)}</div>
      </div>
    </div>`).join('');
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
      `⚖️ Regra da casa: o Aproveitamento Geral só considera jogadores com pelo menos ${corte} presenças ` +
      `(≥ 30% das ${rodadas.length} rodadas do período, mínimo 7). Quem jogou pouco fica de fora pra não distorcer a média.`;
    aviso.classList.remove('escondido');
  } else {
    aviso.classList.add('escondido');
  }

  const tbody = document.querySelector('#tabela-ranking tbody');
  tbody.innerHTML = '';

  if (!rodadas.length) {
    const tr = document.createElement('tr');
    tr.innerHTML = '<td colspan="5" class="mensagem">Nenhuma rodada nesse período. Chama o presidente! 👔</td>';
    tbody.appendChild(tr);
    return;
  }

  if (!lista.length) {
    const tr = document.createElement('tr');
    tr.innerHTML = `<td colspan="5" class="mensagem">Oxe! Ninguém bateu o corte de ${corte} presenças nesse período. Bora jogar mais!</td>`;
    tbody.appendChild(tr);
    return;
  }

  lista.forEach((s, i) => {
    const tr = document.createElement('tr');
    if (i < 3) tr.className = `podio podio-${i + 1}`;
    const pos = i < 3
      ? `<span class="medalha" title="${i + 1}º lugar">${MEDALHAS[i]}</span>`
      : i + 1;
    tr.innerHTML = `
      <td class="posicao">${pos}</td>
      <td class="celula-jogador">${escaparHtml(s.nome)}${chipsLore(s.nome)}</td>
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

// Mini-plugin inline: valor de cada barra — dentro (branco) se a barra for
// alta demais para o rótulo acima, caso contrário acima (cor do tema).
function pluginRotulos(fmt) {
  return {
    id: 'rotulos-valores',
    afterDatasetsDraw(chart) {
      const ctx = chart.ctx;
      const tema = coresDoTema();
      const meta = chart.getDatasetMeta(0);
      ctx.save();
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      meta.data.forEach((bar, i) => {
        const texto = fmt(chart.data.datasets[0].data[i]);
        const altura = Math.abs(bar.base - bar.y);
        if (altura > 34) {
          ctx.fillStyle = '#fff';
          ctx.textBaseline = 'top';
          ctx.fillText(texto, bar.x, bar.y + 6);
        } else {
          ctx.fillStyle = tema.texto;
          ctx.textBaseline = 'bottom';
          ctx.fillText(texto, bar.x, bar.y - 4);
        }
      });
      ctx.restore();
    },
  };
}

function renderizarGraficos() {
  const rodadas = rodadasDoPeriodo();
  const stats = Dados.calcularEstatisticas(rodadas);
  const c = coresDoTema();

  const baseOptions = {
    responsive: true,
    maintainAspectRatio: false,
    layout: { padding: { top: 22 } },
    plugins: { legend: { display: false } },
    scales: {
      x: { ticks: { color: c.texto, autoSkip: false }, grid: { color: c.grade } },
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
    plugins: [pluginRotulos((v) => String(Math.round(v)))],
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
    plugins: [pluginRotulos((v) => v + '%')],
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

  // 3) Aproveitamento por jogador (top 10, com o mesmo corte de presenças
  //    do ranking geral — evita aproveitamento distorcido por quem joga pouco)
  const corte = Dados.cortePresencas(rodadas);
  const aproveitamento = [...stats]
    .filter((s) => s.presencas >= corte)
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
    plugins: [pluginRotulos((v) => v + '%')],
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
    grade.innerHTML = '<p class="mensagem">Nenhuma rodada nesse período. Chama o presidente! 👔</p>';
    return;
  }

  rodadas.forEach((r, idx) => {
    const card = document.createElement('article');
    card.className = 'rodada-card';
    card.style.animationDelay = `${Math.min(idx * 25, 250)}ms`;

    const selo = r.empate
      ? '<span class="selo selo-empate">🤝 Empate</span>'
      : (r.vencedor
          ? `<span class="selo selo-vitoria">Vitória do Time ${r.vencedor}</span>`
          : '<span class="selo">Sem resultado</span>');

    const timesHtml = [1, 2, 3].map((t) => {
      const jogadores = r.times[t];
      const timeCampeao = !r.empate && r.vencedor === t;
      const itens = jogadores.map((j) => {
        const venceu = timeCampeao;
        return `<li class="${venceu ? 'vencedor' : ''}"${venceu ? ' title="venceu"' : ''}>${escaparHtml(j.nome)}${chipsLore(j.nome)}</li>`;
      }).join('');
      return `<div class="mini-time t${t}${timeCampeao ? ' campeao' : ''}">
        <div class="nome-time">Time ${t} (${jogadores.length})${timeCampeao ? ' <span class="coroa" title="Time vencedor">👑</span>' : ''}</div>
        <ul>${itens}</ul>
      </div>`;
    }).join('');

    const obs = r.observacoes
      ? `<div class="observacoes"><span class="obs-rotulo">💬 Resenha do dia</span>${escaparHtml(r.observacoes)}</div>`
      : '';

    card.innerHTML = `
      <div class="rodada-data"><span>${Dados.fmtData(r.dataISO)}</span>${selo}</div>
      ${timesHtml}${obs}`;
    grade.appendChild(card);
  });
}

// ---------- Render geral ----------

function renderizarTudo() {
  renderizarDestaque();
  renderizarHall();
  renderizarNumeros();
  renderizarRanking();
  renderizarGraficos();
  renderizarHistorico();
}
