// ============================================================
// PELADA DO TUPI — acesso público aos dados (somente leitura)
// Usado por app.js (site público) e admin.js (painel).
// ============================================================

const SUPABASE_URL = 'https://lvsgedcyjhidcduizjzf.supabase.co';
const SUPABASE_KEY = 'sb_publishable_MV3gMrT0JvR7Kz_1ibBkPg_e_ZJCTbW'; // chave pública (publishable)

const Dados = {
  async _get(tabela, query) {
    const resp = await fetch(`${SUPABASE_URL}/rest/v1/${tabela}?${query}`, {
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` },
    });
    if (!resp.ok) {
      const texto = await resp.text();
      throw new Error(`Erro ao ler ${tabela}: ${resp.status} ${texto}`);
    }
    return resp.json();
  },

  /**
   * Carrega tudo e monta a lista de rodadas:
   * [{ id, data (Date), dataISO, observacoes, vencedor, empate,
   *    membros: [{ jogador_id, nome, time }],
   *    times: {1:[{nome,...}], 2:[...], 3:[...]} }]
   */
  async carregarTudo() {
    const [jogadores, rodadas, membros, resultados] = await Promise.all([
      this._get('jogadores', 'select=id,nome&order=nome'),
      this._get('rodadas', 'select=id,data,observacoes&order=data'),
      this._get('rodada_membros', 'select=rodada_id,jogador_id,time,jogadores(nome)'),
      this._get('rodada_resultado', 'select=rodada_id,vencedor,empate'),
    ]);

    const resPorRodada = Object.fromEntries(resultados.map((r) => [r.rodada_id, r]));
    const memPorRodada = {};
    for (const m of membros) {
      (memPorRodada[m.rodada_id] ??= []).push({
        jogador_id: m.jogador_id,
        nome: m.jogadores ? m.jogadores.nome : '?',
        time: m.time,
      });
    }

    const lista = rodadas.map((r) => {
      const res = resPorRodada[r.id] ?? {};
      const mem = (memPorRodada[r.id] ?? []).sort((a, b) => a.time - b.time || a.nome.localeCompare(b.nome, 'pt-BR'));
      const times = { 1: [], 2: [], 3: [] };
      for (const m of mem) times[m.time].push(m);
      return {
        id: r.id,
        dataISO: r.data,
        data: new Date(r.data + 'T12:00:00'), // meio-dia evita deslocamento de fuso
        ano: Number(r.data.slice(0, 4)),
        observacoes: r.observacoes || '',
        vencedor: res.vencedor ?? null,
        empate: res.empate === true,
        membros: mem,
        times,
      };
    });

    lista.sort((a, b) => b.data - a.data); // mais recente primeiro
    return { jogadores, rodadas: lista };
  },

  /** Anos distintos presentes nas rodadas, do mais antigo ao mais novo. */
  anosDisponiveis(rodadas) {
    return [...new Set(rodadas.map((r) => r.ano))].sort((a, b) => a - b);
  },

  /**
   * Estatísticas por jogador dentro de um conjunto de rodadas.
   * Retorna [{ nome, presencas, vitorias, aproveitamento }]
   */
  calcularEstatisticas(rodadasFiltradas) {
    const stats = new Map();
    for (const rd of rodadasFiltradas) {
      for (const m of rd.membros) {
        let s = stats.get(m.nome);
        if (!s) stats.set(m.nome, (s = { nome: m.nome, presencas: 0, vitorias: 0 }));
        s.presencas++;
        if (!rd.empate && rd.vencedor === m.time) s.vitorias++;
      }
    }
    const lista = [...stats.values()].map((s) => ({
      ...s,
      aproveitamento: s.presencas > 0 ? s.vitorias / s.presencas : 0,
    }));
    return lista;
  },

  /**
   * Nº mínimo de presenças para entrar no Aproveitamento Geral:
   * máx(arredondar(30% das rodadas do período), 7).
   */
  cortePresencas(rodadasDoPeriodo) {
    return Math.max(Math.round(rodadasDoPeriodo.length * 0.3), 7);
  },

  ordenarRankings(stats, minimoPresencas = 0) {
    const porNome = (a, b) => a.nome.localeCompare(b.nome, 'pt-BR');
    return {
      efetivo: [...stats].sort((a, b) => b.vitorias - a.vitorias || b.aproveitamento - a.aproveitamento || porNome(a, b)),
      geral: [...stats].filter((s) => s.presencas >= minimoPresencas).sort((a, b) => b.aproveitamento - a.aproveitamento || b.vitorias - a.vitorias || porNome(a, b)),
      presencas: [...stats].sort((a, b) => b.presencas - a.presencas || porNome(a, b)),
    };
  },

  fmtData(isoOuDate) {
    const d = typeof isoOuDate === 'string' ? new Date(isoOuDate + 'T12:00:00') : isoOuDate;
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  },

  fmtPct(x) {
    return `${(x * 100).toFixed(1).replace('.', ',')}%`;
  },
};
