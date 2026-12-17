// ============================================================
// PELADA DO TUPI — resenha: lore do grupo + prêmios calculados
// Carregado apenas no site público (index.html), depois de dados.js.
// Tudo é calculado no navegador a partir das rodadas do período.
// ============================================================

// ---------- Lore (personagens da pelada) ----------
// Para adicionar alguém: inclua o nome em `nomes` de um grupo existente
// ou crie um grupo novo. Os emojis/títulos viram chips ao lado do nome
// no ranking e nas rodadas, além do card "Personagens da Pelada".
const LORE_GRUPOS = [
  {
    emoji: '👔',
    titulo: 'Presidente da Pelada',
    nomes: ['Felippe'],
    descricao: 'O presidente da pelada.',
  },
  {
    emoji: '🥤',
    titulo: 'Clube da Coca-Cola',
    nomes: ['Netinho', 'Ramon'],
    descricao: 'Membros honorários do clube.',
  },
  {
    emoji: '🤠',
    titulo: 'Xerife da Defesa',
    nomes: ['Netinho'],
    descricao: 'Manda na zaga.',
  },
  {
    emoji: '🤷',
    titulo: 'Zaga ou ataque?',
    nomes: ['Ramon'],
    descricao: 'O mistério continua: ninguém sabe ao certo onde ele rende mais.',
  },
  {
    emoji: '🏃',
    titulo: 'Fogem da resenha',
    nomes: ['Lemuel', 'Emerson'],
    descricao: 'Sempre vão embora logo após a pelada, antes da resenha.',
  },
  {
    emoji: '🎶',
    titulo: 'Pagodeiros oficiais',
    nomes: ['Lucas', 'Samuel'],
    descricao: 'Puxam o pagode na resenha.',
  },
];

// Mapa nome do jogador -> lista de chips [{ emoji, titulo }]
const LORE_JOGADORES = (() => {
  const mapa = {};
  for (const g of LORE_GRUPOS) {
    for (const nome of g.nomes) {
      (mapa[nome] ??= []).push({ emoji: g.emoji, titulo: g.titulo });
    }
  }
  return mapa;
})();

const Resenha = {
  /** Lista de nomes em português: "A", "A e B", "A, B e C". */
  listarNomes(nomes) {
    if (!nomes || !nomes.length) return '';
    if (nomes.length === 1) return nomes[0];
    return nomes.slice(0, -1).join(', ') + ' e ' + nomes[nomes.length - 1];
  },

  /**
   * Prêmios do Hall da Zoeira para o conjunto de rodadas (já filtrado pelo período).
   * Retorna [{ id, emoji, titulo, nomes: [], valor, detalhe, descricao }].
   * Empates no critério aparecem com os nomes juntos.
   */
  calcularPremios(rodadas) {
    if (!rodadas.length) return [];

    const porNome = (a, b) => a.nome.localeCompare(b.nome, 'pt-BR');
    const stats = Dados.calcularEstatisticas(rodadas);
    const cronologicas = [...rodadas].sort((a, b) => a.data - b.data);
    const totalRodadas = rodadas.length;
    const premios = [];

    // 👑 Rei da Pelada — mesma ordem do ranking Aproveitamento Efetivo
    const rankings = Dados.ordenarRankings(stats, Dados.cortePresencas(rodadas));
    const rei = rankings.efetivo[0];
    if (rei) {
      premios.push({
        id: 'rei',
        emoji: '👑',
        titulo: 'Rei da Pelada',
        nomes: [rei.nome],
        valor: `${rei.vitorias} ${rei.vitorias === 1 ? 'vitória' : 'vitórias'} · ${Dados.fmtPct(rei.aproveitamento)}`,
        detalhe: `em ${rei.presencas} ${rei.presencas === 1 ? 'jogo' : 'jogos'}`,
        descricao: 'O cara que mais venceu na pelada. Respeita.',
      });
    }

    // 🛡️ Presença de Ferro — mais presenças
    const maxPres = Math.max(...stats.map((s) => s.presencas));
    const ferros = stats.filter((s) => s.presencas === maxPres).sort(porNome);
    premios.push({
      id: 'ferro',
      emoji: '🛡️',
      titulo: 'Presença de Ferro',
      nomes: ferros.map((s) => s.nome),
      valor: `${maxPres} de ${totalRodadas} ${totalRodadas === 1 ? 'rodada' : 'rodadas'}`,
      detalhe: maxPres === totalRodadas && totalRodadas > 1
        ? '100% — nem uma falta!'
        : `${Math.round((maxPres / totalRodadas) * 100)}% de presença`,
      descricao: 'Presença garantida toda quinta.',
    });

    // 🔥 Em Chamas — maior sequência de rodadas seguidas jogando
    const sequencia = new Map();
    for (const s of stats) sequencia.set(s.nome, { atual: 0, max: 0 });
    for (const r of cronologicas) {
      const presentes = new Set(r.membros.map((m) => m.nome));
      for (const s of stats) {
        const st = sequencia.get(s.nome);
        st.atual = presentes.has(s.nome) ? st.atual + 1 : 0;
        if (st.atual > st.max) st.max = st.atual;
      }
    }
    const maxSequencia = Math.max(...[...sequencia.values()].map((s) => s.max));
    if (maxSequencia >= 2) {
      const nomes = stats
        .filter((s) => sequencia.get(s.nome).max === maxSequencia)
        .map((s) => s.nome)
        .sort((a, b) => a.localeCompare(b, 'pt-BR'));
      premios.push({
        id: 'chamas',
        emoji: '🔥',
        titulo: 'Em Chamas',
        nomes,
        valor: `${maxSequencia} rodadas seguidas`,
        detalhe: 'sem faltar nenhuma no meio do caminho',
        descricao: 'Pegou fogo e não largou mais o campo.',
      });
    }

    // 🎩 Coringa — quem mais trocou de time entre aparições consecutivas
    const trocas = new Map();
    for (const s of stats) {
      let anterior = null;
      let mudancas = 0;
      for (const r of cronologicas) {
        const membro = r.membros.find((m) => m.nome === s.nome);
        if (!membro) continue;
        if (anterior !== null && membro.time !== anterior) mudancas++;
        anterior = membro.time;
      }
      trocas.set(s.nome, mudancas);
    }
    const maxTrocas = Math.max(...trocas.values());
    if (maxTrocas >= 1) {
      const nomes = stats
        .filter((s) => trocas.get(s.nome) === maxTrocas)
        .map((s) => s.nome)
        .sort((a, b) => a.localeCompare(b, 'pt-BR'));
      premios.push({
        id: 'coringa',
        emoji: '🎩',
        titulo: 'Coringa',
        nomes,
        valor: `${maxTrocas} ${maxTrocas === 1 ? 'troca' : 'trocas'} de time`,
        detalhe: 'vive trocando de camisa',
        descricao: 'Trocou de time mais que roupa — circula pelas três camisas.',
      });
    }

    // 🍀 Pé Quente — melhor aproveitamento nas últimas 5 rodadas do período
    const ultimas = rodadas.slice(0, Math.min(5, rodadas.length)); // rodadas já vem da mais recente p/ mais antiga
    const minimoJogos = Math.min(2, ultimas.length);
    const recentes = Dados.calcularEstatisticas(ultimas).filter((s) => s.presencas >= minimoJogos);
    if (recentes.length) {
      const melhor = [...recentes].sort(
        (a, b) => b.aproveitamento - a.aproveitamento || b.vitorias - a.vitorias || porNome(a, b),
      )[0];
      const pctMelhor = Dados.fmtPct(melhor.aproveitamento);
      const nomes = recentes
        .filter((s) => Dados.fmtPct(s.aproveitamento) === pctMelhor)
        .map((s) => s.nome)
        .sort((a, b) => a.localeCompare(b, 'pt-BR'));
      premios.push({
        id: 'quente',
        emoji: '🍀',
        titulo: 'Pé Quente',
        nomes,
        valor: `${pctMelhor} de aproveitamento`,
        detalhe: `nas últimas ${ultimas.length} ${ultimas.length === 1 ? 'rodada' : 'rodadas'} (mín. ${minimoJogos} ${minimoJogos === 1 ? 'jogo' : 'jogos'})`,
        descricao: 'Está em boa fase: ninguém rendeu mais no período recente.',
      });
    }

    // 👻 Fantasma — mais faltas entre quem já jogou ao menos 1 vez no período
    const faltas = stats.map((s) => ({
      nome: s.nome,
      faltas: totalRodadas - s.presencas,
      presencas: s.presencas,
    }));
    const maxFaltas = Math.max(...faltas.map((f) => f.faltas));
    if (maxFaltas >= 1) {
      const empatados = faltas
        .filter((f) => f.faltas === maxFaltas)
        .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
      const presencasUnicas = new Set(empatados.map((f) => f.presencas));
      const p = empatados[0].presencas;
      premios.push({
        id: 'fantasma',
        emoji: '👻',
        titulo: 'Fantasma',
        nomes: empatados.map((f) => f.nome),
        valor: `${maxFaltas} ${maxFaltas === 1 ? 'falta' : 'faltas'} em ${totalRodadas} ${totalRodadas === 1 ? 'rodada' : 'rodadas'}`,
        detalhe: presencasUnicas.size === 1
          ? `apareceu só ${p} ${p === 1 ? 'vez' : 'vezes'}`
          : 'deu o ar da graça pouquíssimas vezes',
        descricao: 'Quem mais desapareceu no período. A saudade é grande (ou não).',
      });
    }

    return premios;
  },

  /**
   * Duplas mais vencedoras: em cada rodada com vencedor, cada par de jogadores
   * do time campeão soma +1 (empates não contam).
   * Retorna Top 3 com empates no corte juntos (limitado a 5 duplas):
   * { lista: [{ a, b, vitorias, posicao }], extras }.
   */
  calcularDuplas(rodadas) {
    const contagem = new Map();
    for (const r of rodadas) {
      if (r.empate || !r.vencedor) continue;
      const vencedores = r.membros
        .filter((m) => m.time === r.vencedor)
        .map((m) => m.nome)
        .sort((a, b) => a.localeCompare(b, 'pt-BR'));
      for (let i = 0; i < vencedores.length; i++) {
        for (let j = i + 1; j < vencedores.length; j++) {
          const chave = vencedores[i] + '\u0000' + vencedores[j];
          contagem.set(chave, (contagem.get(chave) || 0) + 1);
        }
      }
    }

    const todas = [...contagem.entries()]
      .map(([chave, vitorias]) => {
        const [a, b] = chave.split('\u0000');
        return { a, b, vitorias };
      })
      .sort((x, y) => y.vitorias - x.vitorias
        || x.a.localeCompare(y.a, 'pt-BR')
        || x.b.localeCompare(y.b, 'pt-BR'));

    if (!todas.length) return { lista: [], extras: 0 };

    const corte = todas[Math.min(2, todas.length - 1)].vitorias;
    const classificadas = todas.filter((d) => d.vitorias >= corte);
    const lista = classificadas.slice(0, 5);
    const extras = classificadas.length - lista.length;
    const valores = [...new Set(lista.map((d) => d.vitorias))];
    const comPosicao = lista.map((d) => ({ ...d, posicao: valores.indexOf(d.vitorias) + 1 }));
    return { lista: comPosicao, extras };
  },

  /** Quantidade de peladas e empates no período. */
  contarJogos(rodadas) {
    return {
      peladas: rodadas.length,
      empates: rodadas.filter((r) => r.empate).length,
    };
  },

  /**
   * Contagem para a próxima pelada (toda quinta-feira).
   * Retorna { hoje: boolean, dias: number, data: Date }.
   */
  contagemPelada(agora = new Date()) {
    const hoje = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate());
    const diaSemana = hoje.getDay(); // 4 = quinta-feira
    if (diaSemana === 4) return { hoje: true, dias: 0, data: hoje };
    const dias = (4 - diaSemana + 7) % 7;
    const data = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + dias);
    return { hoje: false, dias, data };
  },
};
