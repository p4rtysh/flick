# Mexer no código do Flick

Este guia é para quem quer **programar** no Flick. Para só usar, baixe o instalador pronto: veja o [guia de instalação](INSTALAR.md).

O Flick é um código só (React + TypeScript + Vite) que vira:

- **app de Windows** com [Tauri](https://tauri.app) (Rust): ícone na bandeja, notificações do sistema, iniciar com o Windows, leitura do Gmail
- **app de celular** (Android e iPhone) como PWA, instalado pelo navegador

---

## 1. Preparar o PC (uma vez só)

Você precisa do **Git** (para baixar o código). O resto o script instala.

```powershell
git clone https://github.com/p4rtysh/flick.git
cd flick
powershell -ExecutionPolicy Bypass -File tools\preparar-pc.ps1
```

O script confere e instala o que faltar, usando o `winget` (o instalador de programas que já vem no Windows):

| O quê | Para quê |
|---|---|
| **Node.js LTS** | roda o Vite, os testes e o `npm` |
| **Rust** | monta o app do Windows (Tauri) |
| **Ferramentas de C++ da Microsoft** | o Rust precisa delas no Windows. O Windows pede permissão de administrador e a instalação leva uns minutos |

No fim ele roda o `npm install`. Pode rodar o script de novo quando quiser: o que já está instalado é pulado.

> **WebView2** (o "navegador" por dentro do app) já vem no Windows 10 atualizado e no 11.

<details>
<summary>Prefere instalar à mão?</summary>

1. **Node.js LTS**: https://nodejs.org
2. **Rust**: https://rustup.rs (baixe o `rustup-init.exe` e aceite o padrão)
3. **Microsoft C++ Build Tools**: https://visualstudio.microsoft.com/visual-cpp-build-tools/. No instalador, marque **"Desenvolvimento para desktop com C++"**.
4. Na pasta do projeto: `npm install`

</details>

## 2. Rodar

| Comando | O que faz |
|---|---|
| `npm run dev` | abre no navegador (http://localhost:5173). Bom para mexer no visual |
| `npm run app:dev` | abre como **app do Windows**. A primeira vez demora alguns minutos compilando o Rust |
| `npm test` | roda os testes |
| `npx tsc -b` | confere os tipos do TypeScript |
| `npm run app:build` | gera o **instalador** em `src-tauri\target\release\bundle\nsis\` (arquivo `Flick_<versão>_x64-setup.exe`) |

O app funciona de cara no **modo local**, com prazos de exemplo e dados guardados só no aparelho.

**Atualizar o código:** `git pull` e, se alguma biblioteca mudou, `npm install` (não faz mal rodar sempre). Se o `npm run app:dev` estiver aberto, ele recarrega sozinho.

**Montar e instalar no seu PC num clique:** `atualizar-flick.bat` faz `git pull`, monta e reinstala. Serve de plano B se o atualizador automático falhar.

## 3. Como as versões saem

A cada push na `main`, o GitHub (`.github/workflows/release.yml`) monta o instalador, assina com o segredo `TAURI_SIGNING_PRIVATE_KEY` e publica uma release com o `latest.json`. O Flick instalado procura versão nova ao abrir e a cada 2h (ou pela bandeja → Atualizar Flick) e se atualiza sozinho. Mudanças só em `tools/`, `supabase/`, `widget/` ou arquivos `.md` não geram versão.

O app publicado **não traz nenhum Supabase dentro**: cada pessoa usa o seu.

### Supabase no desenvolvimento

Não precisa de `.env`: o Supabase é escolhido **dentro do app** (ajustes → conexões → Sincronização). As tabelas ficam num arquivo só, [`supabase/flick.sql`](../supabase/flick.sql) (as migrações separadas estão em `supabase/migrations/`).

> O `.env` (copiado de `.env.example`) continua funcionando só para desenvolvimento: se existir, vira o Supabase padrão do seu `npm run dev`. **Nunca** coloque essas variáveis na Vercel nem no GitHub Actions.

### Publicar a sua versão do celular (Vercel, grátis)

O PWA precisa estar na internet com HTTPS:

1. Em https://vercel.com, **Add New → Project** e importe o repositório. O `vercel.json` já diz tudo (Vite, `npm run build`, pasta `dist`).
2. **Não** adicione variáveis de ambiente: cada pessoa conecta o próprio Supabase no app.
3. Cada push na `main` publica de novo sozinho. O ramo `updates` (só o `latest.json` do atualizador) não gera publicação.

## 4. Como as conexões funcionam por dentro

O **app do Windows é a central**: ele lê as contas de tempos em tempos enquanto o PC está ligado (aberto ou na bandeja). Com o Supabase ligado, os prazos aparecem no celular também. Tudo vira `ExternalItem` em `src/lib/integrations/sync.ts`, e o `external_id` evita duplicar: sincronizar duas vezes dá o mesmo resultado.

- **Gmail** (IMAP no Rust, `src-tauri/src/mail.rs`, com senha de app do Google): na 1ª vez, olha os últimos 14 dias da caixa de entrada (sem Promoções e Social). Depois, só o que chegou de novo. O que bater com o **detector de vagas** ou com as **regras** vira prazo marcado com "confirmar prazo". O prazo é lido do texto ("expira em 72 horas", "até 12/12 às 23h59"...); sem prazo escrito, fica 3 dias depois de chegar. Só lê (`BODY.PEEK`): nunca marca como lido. A senha fica no **Gerenciador de Credenciais do Windows** (`flick-gmail`).
- **Google Agenda** (link secreto iCal) e **agenda por link (.ics)**: eventos dos próximos 45 dias, incluindo os que se repetem. Mudou na agenda, muda no app; apagou, sai do app.
- **Notion** (API, com o segredo de uma integração interna): lê um ou mais bancos de tarefas.
- **Planilha (CSV)**: importação manual, funciona também no celular. Importar duas vezes não duplica.
- **Conexões personalizadas**: um script seu que devolve prazos em JSON. Veja [CONECTORES.md](../CONECTORES.md).
- O mesmo e-mail ou convite em duas contas vira um prazo só. Apagar um prazo que veio de uma conexão só o esconde, para ele não voltar na próxima leitura.

## 5. Onde fica cada coisa

```
src/
  App.tsx               escolhe modo local ou conta (Supabase)
  Shell.tsx             layout: celular (barra inferior) e PC (menu lateral + barra de título)
  pages/                Início, Detalhe, Novo prazo, Calendário, Regras, Ajustes...
  components/           cards, ícones em pixel art, campos de data/hora...
  lib/
    logic.ts            "comece até", carga da semana, sequência sem atraso, datas
    store.ts            dados: modo local (localStorage) e Supabase
    notifier.ts         decide quando avisar
    platform.ts         integração com o Windows (Tauri)
    integrations/       Gmail, Agenda, .ics, Notion, conexões personalizadas, sync
  styles/theme.css      cores dos temas claro, escuro e laranja
src-tauri/              app de Windows (Rust): janela, bandeja, cofre, IMAP do Gmail, conectores
supabase/               tabelas do banco (flick.sql + migrações)
widget/                 widget do iPhone (Scriptable)
tools/                  scripts de apoio (preparar o PC, prints do guia)
```

**Como o "comece até" é calculado:** prazo − duração − folga, onde a folga é igual à duração (no mínimo 1h), arredondando para a meia hora anterior. Ex.: trabalho de 2h que vence sexta às 23h59 → comece até sexta às 19h30. Fica em `startBy()`, no `src/lib/logic.ts`.

## 6. Próximas etapas

- [x] Gmail + Google Agenda com várias contas
- [x] Importar banco do Notion
- [x] Agenda por link (.ics), planilhas e conexões personalizadas
- [ ] Flick nativo no Linux
- [ ] Ler Gmail/Agenda num servidor (funciona com o PC desligado) + **push no iPhone** com o app fechado
- [ ] Cronômetro para comparar o tempo estimado com o tempo real
