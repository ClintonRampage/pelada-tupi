# Guia de Publicação — Pelada do Tupi

Este guia leva o sistema ao ar em duas etapas:

1. **Supabase** — publicar a Edge Function `salvar-rodada` (onde a senha vive)
2. **GitHub Pages** — publicar o site (a parte pública)

O banco de dados e a migração do histórico **já estão feitos** — não precisa repetir nada disso.

---

## Parte 1 — Publicar a Edge Function (Supabase)

A Edge Function não pode ser publicada pelo dashboard; é preciso do **Supabase CLI** no seu computador.

### 1.1 Instalar o Supabase CLI

Abra o **PowerShell** e rode (escolha uma opção):

```powershell
# Opção A — via npm (você já tem Node/npm)
npm install -g supabase

# Opção B — via winget
winget install Supabase.CLI
```

Depois feche e abra o PowerShell de novo e confirme:

```powershell
supabase --version
```

Se aparecer um número de versão, está instalado.

### 1.2 Fazer login no Supabase

```powershell
supabase login
```

Isso abre o navegador; autorize e volte.

### 1.3 Definir a senha como segredo

```powershell
supabase secrets set ADMIN_PASSWORD="tI69-Sl0u-qDzH-jame" --project-ref lvsgedcyjhidcduizjzf
```

### 1.4 Publicar a função

No PowerShell, entre na pasta do projeto:

```powershell
cd "C:\Users\Clinton\Documents\Projeto Padrão"
supabase functions deploy salvar-rodada --project-ref lvsgedcyjhidcduizjzf --no-verify-jwt
```

> O `--no-verify-jwt` é necessário porque o site chama a função com a chave pública (anon) e a própria função confere a senha `ADMIN_PASSWORD`.

Se aparecer `Function salvar-rodada deployed`, está no ar.

### 1.5 Testar a função

Abra no PowerShell:

```powershell
Invoke-RestMethod -Method Post -Uri "https://lvsgedcyjhidcduizjzf.supabase.co/functions/v1/salvar-rodada" `
  -Headers @{ apikey = "sb_publishable_MV3gMrT0JvR7Kz_1ibBkPg_e_ZJCTbW"; "Content-Type" = "application/json" } `
  -Body '{"acao":"verificar","senha":"tI69-Sl0u-qDzH-jame"}'
```

Deve responder `ok` sem erro.

---

## Parte 2 — Publicar o site (GitHub Pages)

### 2.1 Criar o repositório no GitHub

1. Acesse https://github.com/new
2. Nome sugerido: `pelada-tupi`
3. Deixe **Public**
4. **Não** marque "Add a README" (o projeto já tem arquivos)
5. Clique em **Create repository**

### 2.2 Enviar os arquivos

Ainda no PowerShell, dentro da pasta do projeto:

```powershell
cd "C:\Users\Clinton\Documents\Projeto Padrão"
git init
git add index.html admin.html css js supabase schema.sql migracao.sql GUIA-PUBLICACAO.md
git commit -m "Site da pelada do Tupi: Supabase + GitHub Pages"
git branch -M main
git remote add origin https://github.com/SEU-USUARIO/pelada-tupi.git
git push -u origin main
```

(Troque `SEU-USUARIO` pelo seu usuário do GitHub. O GitHub vai pedir login — use o **Git Credential Manager** que abre no navegador.)

### 2.3 Ativar o GitHub Pages

1. No repositório, vá em **Settings → Pages**
2. Em **Build and deployment → Source**, escolha **Deploy from a branch**
3. Branch: `main`, pasta: `/ (root)`
4. Clique em **Save**

Aguarde 1–2 minutos e o site estará em:

```
https://SEU-USUARIO.github.io/pelada-tupi/
```

- Site público: `index.html` (URL acima)
- Painel do dono: `https://SEU-USUARIO.github.io/pelada-tupi/admin.html`

---

## Parte 3 — Teste real

Na quinta-feira **17/12**:

1. Abra o `admin.html`, entre com a senha
2. Confirme que a data 2026-12-17 aparece e o pool carrega
3. Monte os 3 times arrastando, escolha o vencedor e salve
4. Atualize o `index.html` e veja a rodada aparecer nos rankings e gráficos

Se algo der errado, abra o console do navegador (F12) e me mande a mensagem de erro.

---

## Observações

- **Nenhuma senha ou chave secreta está nos arquivos do site.** O site só usa a chave pública; a senha de escrita vive apenas como segredo no Supabase.
- Para trocar a senha no futuro: `supabase secrets set ADMIN_PASSWORD="nova senha" --project-ref lvsgedcyjhidcduizjzf` (a função recarrega sozinha em instantes).
- Os arquivos `supabase/`, `schema.sql` e `migracao.sql` são só referência/histórico — nada neles é lido pelo site em tempo de execução.
