# Flick ♥

> No Valorant, "flick" é reagir em milissegundos quando o inimigo aparece na tela. Aqui é a mesma ideia: reagir rápido às suas tarefas.

Central pessoal de prazos: trabalhos, provas, cursos, processos seletivos, eventos e o resto da vida.
Um código só (React + TypeScript) que vira:

- **app de Windows** com [Tauri](https://tauri.app): leve, com ícone na bandeja, notificações do sistema e opção de iniciar com o Windows
- **app de celular** (Android e iPhone) como PWA, instalado pelo navegador

Funciona de cara no **modo local**, com prazos de exemplo e dados guardados só no aparelho. Para o PC e o celular verem os mesmos prazos, cada pessoa conecta **o próprio Supabase** (grátis) dentro do app.

## 👉 Só quer usar o Flick?

Siga o **[guia de instalação](docs/INSTALAR.md)**: baixar, instalar, sincronizar com o celular e o que fazer quando algo dá errado. Não precisa saber programar.

O resto desta página é para quem quer **mexer no código**. Quer ligar a plataforma do seu curso ou trabalho com um script seu? Veja **[conexões personalizadas](CONECTORES.md)**.

---

## 1. O que instalar no Windows (uma vez só)

1. **Node.js LTS**: https://nodejs.org
2. **Rust**: https://rustup.rs (baixe o `rustup-init.exe` e aceite o padrão)
3. **Microsoft C++ Build Tools**: https://visualstudio.microsoft.com/visual-cpp-build-tools/
   No instalador, marque **"Desenvolvimento para desktop com C++"**.
4. **WebView2**: já vem no Windows 10 atualizado e no 11. Se faltar, o instalador do app baixa sozinho.

Depois, abra o terminal na pasta do projeto e rode:

```bash
npm install
```

## 2. Rodar

| Comando | O que faz |
|---|---|
| `npm run dev` | abre no navegador (http://localhost:5173). Bom para mexer no visual |
| `npm run app:dev` | abre como **app do Windows**. A primeira vez demora alguns minutos compilando o Rust |
| `npm test` | roda os testes (detector, agenda, Notion) |
| `npm run app:build` | gera o **instalador** em `src-tauri/target/release/bundle/nsis/Flick_0.1.0_x64-setup.exe` |

Depois de instalar:
- o **X** da janela fecha **para a bandeja** (perto do relógio). O app continua rodando e avisando
- para sair de vez: clique com o botão direito no ícone da bandeja → **Sair**
- em **ajustes → aplicativo** você liga ou desliga "Iniciar com o Windows"

### Atualizar para a versão mais nova

```bash
git pull
npm install   # só quando avisarem que mudou alguma biblioteca (não faz mal rodar sempre)
```

Se o `npm run app:dev` estiver aberto, ele recarrega sozinho depois do `git pull`.

## 3. Notificações

- **No PC:** os avisos saem enquanto o app está aberto ou na bandeja. Use o botão **"testar notificação"** em ajustes
- Avisos que existem: as antecedências de cada tipo (ex.: prova 7d, 2d e 1d antes), o **"hora de começar"** (calculado pela duração), o **resumo diário** e **"novo prazo do Gmail"**. Durante o horário de silêncio, nada é enviado
- **No iPhone:** por enquanto, só com o app aberto. O aviso com o app fechado (push de verdade) é a próxima etapa

## 4. Sincronizar PC e celular (Supabase, gratuito)

Não precisa de `.env`: o Supabase é escolhido **dentro do app** (ajustes → conexões → Sincronização), e cada pessoa usa o seu. O passo a passo para criar o projeto está no [guia de instalação](docs/INSTALAR.md#2-ver-os-mesmos-prazos-no-pc-e-no-celular-opcional); as tabelas ficam num arquivo só, [`supabase/flick.sql`](supabase/flick.sql) (as migrações separadas estão em `supabase/migrations/`).

> O `.env` (copiado de `.env.example`) continua funcionando só para desenvolvimento: se existir, vira o Supabase padrão do seu `npm run dev`. **Nunca** coloque essas variáveis na Vercel nem no GitHub Actions: o app publicado não deve trazer o Supabase de ninguém.

## 5. Publicar a versão do celular (Vercel, gratuito)

O PWA precisa estar na internet com HTTPS:

1. Em https://vercel.com, **Add New → Project** e importe este repositório. O `vercel.json` já diz tudo (Vite, `npm run build`, pasta `dist`).
2. **Não** adicione variáveis de ambiente: cada pessoa conecta o próprio Supabase no app.
3. Cada push na `main` publica de novo sozinho. O ramo `updates` (só o `latest.json` do atualizador) não gera publicação.

### Widget na tela de início (Scriptable)

O iPhone só deixa apps nativos terem widget. Então o widget do Flick roda no **Scriptable** (grátis, App Store):

1. Instale o **Scriptable**
2. No Safari, abra `https://flickapp-kappa.vercel.app/widget.js` (ou o endereço do seu próprio deploy), selecione tudo e copie
3. No Scriptable, toque em **+**, cole, renomeie para **Flick** e toque no ▶. Ele pede o **código do Flick** (no app: ajustes → conexões → Sincronização → ajustar → copiar código) e depois o seu e-mail e senha. Tudo fica no Keychain do iPhone
4. Na tela de início: segure → **Editar → Adicionar Widget → Scriptable** → escolha o tamanho → toque no widget → **Script: Flick**

Ele mostra os próximos prazos pendentes e atualiza sozinho (o iPhone decide quando, em geral a cada 15–30 min).

## Abrir pelo atalho (sem terminal)

Uma vez, na pasta do Flick:

```powershell
npm run app:build
```

Demora uns 10 minutos na primeira vez. No fim, ele cria o instalador em
`src-tauri\target\release\bundle\nsis\Flick_0.1.0_x64-setup.exe`. Dê dois cliques, instale (não pede administrador)
e o Flick aparece no **menu Iniciar** (e, se quiser, na área de trabalho). Daí é só clicar.

**Atualizações:** dê dois cliques em `atualizar-flick.bat` (na pasta do Flick). Ele baixa a versão nova, monta e reinstala sozinho.
O `npm run app:dev` continua servindo para testar mudanças na hora.

## 6. Conectar Gmail e Google Agenda (várias contas, sem Google Cloud)

O **app do Windows é a central**: ele lê as contas a cada 10 minutos, enquanto o PC está ligado (aberto ou na bandeja). Com o Supabase ligado, os prazos aparecem no iPhone também.

Em **ajustes → conexões → conectar conta Google**, para cada conta:

**Gmail: senha de app**
1. Em https://myaccount.google.com/security, ligue a **verificação em duas etapas** (obrigatório para a senha de app)
2. Abra https://myaccount.google.com/apppasswords, digite o nome **Flick** e clique em **Criar**
3. Copie as **16 letras** e cole no app. Ele testa o login na hora
   - A senha fica guardada no **Gerenciador de Credenciais do Windows** (procure "Gerenciador de Credenciais" no menu Iniciar → *Credenciais do Windows* → `flick-gmail`), nunca em arquivo comum
   - A senha de app dá acesso à caixa inteira, mas o Flick **só lê**, e nem marca os e-mails como lidos
   - Para cortar o acesso a qualquer momento: apague a senha em *apppasswords* ou desconecte a conta no app

**Agenda: link secreto iCal (opcional)**
1. No computador, abra o **Google Agenda → ⚙ Configurações**
2. À esquerda, clique na agenda → **Integrar agenda**
3. Copie o **Endereço secreto no formato iCal** e cole no app (um link por linha, se forem várias agendas)
   - Esse link é como uma senha da agenda: não compartilhe. Se vazar, use **Redefinir** ali mesmo

**O que o app faz com cada conta:**
- **Gmail:** na 1ª vez, olha os últimos 14 dias da caixa de entrada (sem Promoções e Social). Depois, só o que chegou de novo. O que bater com o **detector de vagas** ou com as suas **regras** vira prazo, marcado com **"confirmar prazo"**. O prazo é lido do texto ("expira em 72 horas", "até 12/12 às 23h59"...). Se não houver prazo escrito, fica 3 dias depois de chegar
- **Agenda:** eventos dos próximos 45 dias, incluindo os que se repetem (aula toda terça, por exemplo). Se mudarem na agenda, mudam no app. Se forem apagados, saem do app. O Google pode levar alguns minutos para atualizar o link iCal
- **Sem duplicados:** o mesmo e-mail ou convite em duas contas vira um prazo só
- Cada conta tem um **apelido**, e os cards mostram a origem: `GMAIL · vagas`. Nas **regras**, dá para limitar uma regra a uma conta só
- Apagar um prazo que veio de uma integração só o esconde, para ele não voltar na próxima leitura

## 7. Importar o Notion

1. Em https://www.notion.so/my-integrations → **Nova integração** (interna). Copie o **segredo** (`ntn_...`)
2. No seu banco de tarefas: **•••** (canto superior direito) → **Conexões** → adicione a integração
3. No app: **ajustes → conexões → Notion → conectar**. Cole o segredo e o link do banco (**Compartilhar → Copiar link**) e clique em **carregar banco**
4. Confira as colunas que o app escolheu sozinho (título, data, concluído, matéria) e escolha:
   - **só de hoje em diante** (recomendado, já que o banco parou no meio do ano), ou
   - **tudo**: os antigos entram como "feitos", para não aparecerem atrasados nem quebrarem sua sequência "em dia"
5. **importar**. Se quiser que tarefas novas do Notion continuem vindo, ligue **"continuar buscando novidades"**

## Estrutura

```
src/
  App.tsx               escolhe modo local ou conta (Supabase)
  Shell.tsx             layout: celular (barra inferior) e PC (menu lateral + barra de título)
  pages/                Início, Detalhe, Novo prazo, Calendário, Regras, Ajustes
  components/
    PixelIcon.tsx       ícones em pixel art (grade de "#")
    Pattern.tsx         estampa do fundo
    ui.tsx              cards, semana, selo "em dia", chips...
  lib/
    logic.ts            "comece até", carga da semana, sequência sem atraso, datas
    store.ts            dados: modo local (localStorage) e Supabase
    notifier.ts         decide quando avisar
    platform.ts         integração com o Windows (Tauri)
    integrations/
      detector.ts       detector de vagas + leitura de prazos no texto (com testes)
      google.ts         contas Google (senha de app no cofre do Windows)
      gmail.ts          lê e-mails novos (IMAP, pelo Rust)
      calendar.ts       lê os links iCal das agendas (com testes)
      notion.ts         lê o banco do Notion (com testes)
      sync.ts           junta tudo sem duplicar
  styles/theme.css      cores dos temas claro, escuro e laranja
src-tauri/              app de Windows (Rust): janela, bandeja, iniciar com o Windows, IMAP do Gmail (src/mail.rs)
supabase/migrations/    tabelas do banco
```

**Como o "comece até" é calculado:** prazo − duração − folga, onde a folga é igual à duração (no mínimo 1h), arredondando para a meia hora anterior. Ex.: trabalho de 2h que vence sexta às 23h59 → comece até sexta às 19h30. Dá para ajustar em `startBy()`, no `lib/logic.ts`.

## Próximas etapas

- [x] Gmail + Google Agenda com várias contas
- [x] Importar banco do Notion
- [ ] Ler Gmail/Agenda num servidor (funciona com o PC desligado) + **push no iPhone** com o app fechado
- [ ] Cronômetro para comparar o tempo estimado com o tempo real

## Atualização automática (PC)

O GitHub monta o instalador a cada push (`.github/workflows/release.yml`) e publica uma release
com o `latest.json`. O Flick procura versão nova ao abrir e a cada 2h (ou pela bandeja → Atualizar Flick)
e se instala sozinho. Segredo do repositório: `TAURI_SIGNING_PRIVATE_KEY`. O app publicado não traz nenhum Supabase dentro: cada pessoa usa o seu. O `atualizar-flick.bat` continua funcionando como plano B (monta no PC).

## Licença

[MIT](LICENSE): pode usar, copiar e modificar, mantendo o aviso de licença.
