// ============================================================
// PELADA DO TUPI — Edge Function "salvar-rodada"
//
// Ações (corpo JSON):
//   { acao: "verificar", senha }
//   { acao: "salvar",    senha, data, membros:[{jogador_id|nome, time}], vencedor, observacoes }
//   { acao: "excluir",   senha, rodada_id }
//
// A senha é comparada com o segredo ADMIN_PASSWORD (nunca exposto ao front).
// As gravações usam a chave service_role (injetada pelo runtime), que ignora RLS.
// ============================================================

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ADMIN_PASSWORD = Deno.env.get("ADMIN_PASSWORD");

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, apikey, authorization",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}

// Chamada autenticada à REST API com a service_role (ignora RLS).
async function rest(
  path: string,
  options: { method?: string; body?: unknown; prefer?: string } = {},
): Promise<Response> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    apikey: SERVICE_ROLE_KEY,
    Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
  };
  if (options.prefer) headers["Prefer"] = options.prefer;

  return await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    method: options.method ?? "GET",
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
}

// ------------------------------------------------------------
// Ações
// ------------------------------------------------------------

async function verificar(senha: string): Promise<Response> {
  if (!ADMIN_PASSWORD) return json({ erro: "ADMIN_PASSWORD não configurado no servidor." }, 500);
  if (!senha || senha !== ADMIN_PASSWORD) {
    return json({ erro: "Senha incorreta." }, 401);
  }
  return json({ ok: true });
}

async function salvar(c: Record<string, unknown>): Promise<Response> {
  const data = String(c.data ?? "").trim();
  const membros = Array.isArray(c.membros) ? c.membros as Array<Record<string, unknown>> : [];
  const vencedorRaw = c.vencedor;
  const observacoes = c.observacoes == null ? null : String(c.observacoes);

  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) {
    return json({ erro: "Data inválida (use AAAA-MM-DD)." }, 400);
  }
  if (membros.length === 0) {
    return json({ erro: "Nenhum jogador na rodada." }, 400);
  }

  // vencedor: 1 | 2 | 3 | null (null = empate)
  let vencedor: number | null = null;
  if (vencedorRaw !== null && vencedorRaw !== undefined && vencedorRaw !== "") {
    const n = Number(vencedorRaw);
    if (![1, 2, 3].includes(n)) return json({ erro: "Vencedor deve ser 1, 2, 3 ou vazio (empate)." }, 400);
    vencedor = n;
  }
  const empate = vencedor === null;

  // 1) Upsert da rodada pela data (resolve/cria e devolve o id).
  const rodResp = await rest("rodadas?on_conflict=data", {
    method: "POST",
    prefer: "resolution=merge-duplicates,return=representation",
    body: { data, observacoes },
  });
  if (!rodResp.ok) {
    return json({ erro: `Falha ao gravar a rodada: ${await rodResp.text()}` }, 500);
  }
  const [rodada] = (await rodResp.json()) as Array<{ id: string }>;
  const rodadaId = rodada.id;

  // 2) Substitui os membros: apaga os anteriores e insere os novos.
  const delResp = await rest(`rodada_membros?rodada_id=eq.${rodadaId}`, {
    method: "DELETE",
    prefer: "return=minimal",
  });
  if (!delResp.ok) {
    return json({ erro: `Falha ao limpar membros: ${await delResp.text()}` }, 500);
  }

  // Resolve cada jogador: aceita jogador_id direto ou nome (busca/cria).
  const novos = [];
  for (const m of membros) {
    let jogadorId = m.jogador_id ? String(m.jogador_id) : null;
    if (!jogadorId && m.nome) {
      const nome = String(m.nome).trim();
      const busca = await rest(`jogadores?nome=eq.${encodeURIComponent(nome)}&select=id`, { prefer: "return=representation" });
      if (!busca.ok) return json({ erro: `Falha ao buscar jogador: ${await busca.text()}` }, 500);
      const encontrados = (await busca.json()) as Array<{ id: string }>;
      if (encontrados.length > 0) {
        jogadorId = encontrados[0].id;
      } else {
        const cria = await rest("jogadores", { method: "POST", prefer: "return=representation", body: { nome } });
        if (!cria.ok) return json({ erro: `Falha ao criar jogador: ${await cria.text()}` }, 500);
        const [novo] = (await cria.json()) as Array<{ id: string }>;
        jogadorId = novo.id;
      }
    }
    if (!jogadorId) return json({ erro: "Cada membro precisa de jogador_id ou nome." }, 400);

    const time = Number(m.time);
    if (![1, 2, 3].includes(time)) return json({ erro: "Cada membro precisa de time 1, 2 ou 3." }, 400);
    novos.push({ rodada_id: rodadaId, jogador_id: jogadorId, time });
  }

  const memResp = await rest("rodada_membros", {
    method: "POST",
    prefer: "return=minimal",
    body: novos,
  });
  if (!memResp.ok) {
    return json({ erro: `Falha ao gravar membros: ${await memResp.text()}` }, 500);
  }

  // 3) Upsert do resultado (empate = vencedor nulo).
  const resResp = await rest("rodada_resultado?on_conflict=rodada_id", {
    method: "POST",
    prefer: "resolution=merge-duplicates,return=minimal",
    body: { rodada_id: rodadaId, vencedor, empate },
  });
  if (!resResp.ok) {
    return json({ erro: `Falha ao gravar resultado: ${await resResp.text()}` }, 500);
  }

  return json({ ok: true, rodada_id: rodadaId });
}

async function excluir(c: Record<string, unknown>): Promise<Response> {
  const rodadaId = String(c.rodada_id ?? "").trim();
  if (!rodadaId) return json({ erro: "rodada_id ausente." }, 400);

  // Apaga a rodada; membros e resultado caem em cascata (ON DELETE CASCADE).
  const resp = await rest(`rodadas?id=eq.${encodeURIComponent(rodadaId)}`, {
    method: "DELETE",
    prefer: "return=minimal",
  });
  if (!resp.ok) {
    return json({ erro: `Falha ao excluir: ${await resp.text()}` }, 500);
  }
  return json({ ok: true });
}

// ------------------------------------------------------------
// Roteador
// ------------------------------------------------------------

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: CORS });
  }
  if (req.method !== "POST") {
    return json({ erro: "Use POST." }, 405);
  }

  let corpo: Record<string, unknown>;
  try {
    corpo = await req.json();
  } catch {
    return json({ erro: "Corpo JSON inválido." }, 400);
  }

  const { acao, senha } = corpo as { acao?: string; senha?: string };

  // Todas as ações exigem senha válida.
  const auth = await verificar(String(senha ?? ""));
  if (!auth.ok) return auth;

  try {
    switch (acao) {
      case "verificar":
        return json({ ok: true });
      case "salvar":
        return await salvar(corpo);
      case "excluir":
        return await excluir(corpo);
      default:
        return json({ erro: `Ação desconhecida: ${acao}.` }, 400);
    }
  } catch (e) {
    return json({ erro: e instanceof Error ? e.message : String(e) }, 500);
  }
});
