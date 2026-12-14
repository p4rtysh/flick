# Flick: contexto para o Claude

O Flick é uma central de prazos pessoal e de código aberto (MIT): junta faculdade, cursos, processos seletivos e compromissos num lugar só e avisa no PC (Windows, Tauri) e no celular (PWA). Cada pessoa usa o app com os **próprios dados**: o modo local (só no aparelho) ou o **próprio Supabase**. O app publicado não traz nenhum Supabase dentro.

Escreva em **português do Brasil**, em linguagem simples. Leia este arquivo inteiro antes de mexer no código e **atualize-o** quando uma decisão, regra ou armadilha nova aparecer. Preferências pessoais de quem mantém o projeto ficam no `CLAUDE.local.md` (fora do Git).

- Coisas de gosto (sons, cores, desenhos, textos): mostre amostras antes de colocar no app. Ex.: `design/sons/amostras.html`. Sons/imagens da internet só com licença livre (ideal CC0).
- Ache a causa antes de corrigir. Diga com honestidade o que foi testado e o que não deu pra testar.
- **Nada de dados pessoais no repositório:** nada de e-mails, nomes ou links de contas reais em código, testes ou comentários (use `exemplo.um@gmail.com` etc.). Ele é público. Antes de commitar, procure **qualquer** endereço de e-mail no que vai subir (ex.: `git grep -nE "[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[a-z]{2,}"`) e confira se todos são de exemplo.

## Regras que NUNCA quebram

- **Nada de Electron.** O app do PC é Tauri.
- **Tudo grátis, sem cartão** (Supabase free, Vercel free, GitHub Actions em repo público).
- **Nunca commitar `.env`** nem segredos. Nunca usar a chave `service_role` do Supabase no app (só a anon + RLS).
- **Gmail só leitura** (`BODY.PEEK`, nunca marca como lido). Senhas (Gmail e, no futuro, as das conexões personalizadas) ficam no **Gerenciador de Credenciais do Windows** (`keyring`), nunca em arquivo.
- **Nada de fontes piratas** (ex.: Anna's Archive) e **nada de raspar site contra os termos** (ex.: catálogo do Skoob). Os dados da própria conta da pessoa são ok.
- O repositório **precisa continuar público**: o atualizador baixa o `latest.json` sem login (repo privado = "Could not fetch a valid release JSON").

## Arquitetura

```
Fontes ──► Núcleo (TypeScript) ──► Onde roda
Gmail: IMAP no Rust (src-tauri/src/mail.rs), várias contas, detector de vagas
Google Agenda: link iCal · Notion: API REST (vários bancos)
            │
            ▼
src/lib/integrations/sync.ts  → tudo vira ExternalItem; external_id evita duplicar (sincronizar 2x = mesmo resultado)
src/lib/logic.ts, series.ts, repeat.ts, search.ts, courses.ts, books.ts → lógica pura, testada
src/lib/store.ts → interface Store: LocalStore (localStorage) | SupabaseStore (Postgres + RLS)
src/lib/AppContext.tsx → estado global, sync a cada settings.syncMinutes (padrão 2)
            │
            ▼
PC: Tauri 2 (src-tauri): bandeja, notificações, iniciar com o Windows, controle de mídia (SMTC), cofre, atualizador
Celular: PWA na Vercel (iPhone: "Abrir como Web App" + permissão de aviso pedida num toque) + widget Scriptable (widget/)
```

- Stack: React 19 + TypeScript + Vite, Tauri 2 (Rust), Supabase, Python (requests, keyring, playwright), Vitest.
- Telas em `src/pages/`, componentes em `src/components/`, estilos em `src/styles/` (`theme.css` tem as variáveis por tema: sempre defina a cor nos três temas).
- Tipos centrais em `src/lib/types.ts` (`Item`, `ItemType`, `Settings`, `DEFAULT_SETTINGS`).

## Decisões e armadilhas já descobertas

- **Ajustes entre aparelhos:** nunca regravar `Settings` inteiro com uma cópia da memória. Use `saveSettings(patch)` ou `saveSettings((latest) => patch)` (função para listas como `rules`): a store lê a versão mais recente e aplica só o que mudou. (Bug antigo: o celular apagava as regras criadas no PC.)
- **Dados que não dependem do Supabase** (contas Google, bancos do Notion, cache de e-mail) ficam no localStorage **e** num arquivo do app (`src/lib/vault.ts` → comandos `vault_read`/`vault_write`, `conexoes.json` na pasta de dados). Motivo: o localStorage do `npm run app:dev` e o do app instalado são diferentes.
- **Conexões são por conta do Flick** (`src/lib/connections.ts`): `flick.google`/`flick.notion`/`flick.mailcache` pertencem ao dono em `flick.connOwner` (id do Supabase ou `local`). Ao abrir outra conta, o pacote de quem saiu vai para `flick.conn.<id>` e o de quem entrou volta (`switchConnectionsTo` no início do `AppProvider`). Bug antigo: depois de trocar de conta, a outra via (e sincronizava) os e-mails da anterior. Conexões de antes dessa separação ficam em `flick.conn.sem-dono` até a pessoa confirmar em Contas. Sobras daquele bug: Contas mostra um cartão para apagar de vez os prazos de Gmail/Agenda de contas não conectadas ali (`orphanItems` + `deleteForever`), **só no PC**: no celular não há conexões guardadas, então tudo pareceria sobra.
- **Conexões** é o nome da seção em Ajustes que junta tudo de onde vêm os prazos (Gmail, Agenda, Notion, Spotify; depois link .ics qualquer, planilha e **conexões personalizadas**). Nada de instituição específica no app: nenhuma faculdade, curso ou plataforma vem pronta.
- **Origem (`Source`)**: `gmail | gcal | notion | manual` são as prontas (`isBuiltinSource`); qualquer outro texto é o id de uma conexão personalizada (ou dado antigo) e aparece com `sourceLabel`. Conexão personalizada pode contar a situação da entrega no subtítulo ("enviada", "enviada com atraso", "feedback · nota 9.5") e o `itemStatus` mostra igual ao portal.
- **Planejado: conexões personalizadas (para devs).** Uma pasta por conexão com um script e um `conector.json` (nome, ícone, intervalo, campos de login). O Flick do PC roda o script no horário, guarda as senhas no cofre do sistema e entrega por variável de ambiente; o script devolve a lista de prazos em JSON. Botão "testar conexão"; aviso de que o script roda com acesso total; guia `CONECTORES.md` com modelo em Python e as regras (só dados da própria conta, nada de raspar contra os termos). Celular não roda script nem Gmail: deixar claro no guia.
- **Supabase de cada pessoa** (`src/lib/cloud.ts` + `components/CloudSetup.tsx`): endereço + chave **pública** colados em Conexões → Sincronização (ou "trocar o Supabase deste aparelho" na tela de entrar), guardados em `flick.supabase` (também no `conexoes.json` no PC). `checkCloudInput` **recusa a chave secreta** (`sb_secret_` ou JWT `service_role`); `testCloud` confere o projeto e se as tabelas existem. "Copiar código" gera `flick1:<base64>` para colar no outro aparelho. O cliente é criado em `initCloud()` no `main.tsx`, **depois** do `restoreVault`; trocar o Supabase recarrega a página. `VITE_SUPABASE_*` ainda vale para quem monta o próprio app, mas o release.yml **nunca** passa esses segredos.
- **Tabelas num arquivo só:** `supabase/flick.sql` (gerado das migrações 001–009, em ordem). Mudou/criou migração? Gere de novo o `flick.sql`.
- **Outra instalação do Flick no mesmo PC** (ex.: identificador antigo): `vault_find_others` (Rust) procura `conexoes.json` nas pastas vizinhas; Conexões oferece trazer (`importConnections`): cada pacote volta para a mesma conta do Flick de onde veio. O cartão de "apagar prazos de contas não conectadas" fica escondido até essa pergunta ser respondida (senão ofereceria apagar prazos de verdade).
- **Celular:** `deviceOS` e `isStandalone` (`platform.ts`) escolhem o passo a passo certo (iPhone/Android). Android/Chrome: `beforeinstallprompt` vira o botão "instalar" em Ajustes → aplicativo.
- **Público diverso, não só universitários.** Padrões e exemplos neutros: o único curso padrão é "Por conta própria" (`DEFAULT_COURSES`); regras, placeholders e exemplos não falam de faculdade.
- **README é a vitrine para quem só quer usar** (o que faz, prints `docs/img/inicio-*.png`, onde baixar). Coisa de programador vai para `docs/DESENVOLVER.md`; `tools/preparar-pc.ps1` instala Node, Rust e C++ pelo `winget` e roda o `npm install` (salvo em UTF-8 **com BOM**, senão o PowerShell 5.1 estraga os acentos).
- **Guia para quem só quer usar:** `docs/INSTALAR.md` (linguagem simples, prints em `docs/img`). Mudou uma tela que aparece no guia? Refaça os prints com `tools/prints-guia.mjs` (Edge sem janela + `vite preview` na porta 4174; o Supabase é simulado, nada real aparece). Site da versão do celular: https://flickapp-kappa.vercel.app (projeto Vercel novo, sem variáveis de ambiente).
- **Supabase "dormindo":** projetos grátis pausam depois de ~1 semana sem uso e respondem **540**. `CloudSleep` (em `App.tsx`) confere ao abrir, a cada 10 min e ao voltar a internet, e mostra o aviso com o link do projeto (`dashboardUrl`).
- **Conectar o Supabase:** sem Supabase, a tela mostra primeiro "colar o código" (`flick1:`), e o passo a passo de criar fica atrás de "é a minha primeira vez". O widget do iPhone (`widget/flick-widget.js`) também pede o código na primeira vez (fica no Keychain); a Vercel **não** tem variáveis `VITE_SUPABASE_*`.
- **Conexões personalizadas** (fase 3): pastas em `Documentos/Flick/conectores/<id>/` com `conector.json`; o Rust (`src-tauri/src/connectors.rs`) roda o comando sem janela, com tempo máximo, e passa `FLICK=1` e `FLICK_MOTIVO=manual|automatico`; o TS (`src/lib/integrations/custom.ts`) lê a última linha `{"prazos":[...]}` e a sincronização grava. Aprovação = o texto do `conector.json` aprovado (mudou → pede de novo); estado em `flick.custom` (pacote de conexões da conta). Formato e regras para quem programa: `CONECTORES.md`; exemplo em `exemplos/conector-exemplo`. Entregue na plataforma (`feito`) conta como no prazo (`completed_at` ≤ prazo), senão quebraria a sequência "em dia". A mesma conexão nunca roda duas vezes ao mesmo tempo.
- **Agenda por link (.ics)** (`src/lib/integrations/ics.ts`, lista em `flick.ics`, que faz parte do pacote de conexões e do cofre): os eventos entram como `source 'gcal'` com `account = 'ics:<id>'`, então repetições, "termina em" e evento apagado saindo funcionam igual à Google Agenda. `orphanItems` ignora contas `ics:`. Só no app do PC (o navegador bloqueia por CORS); por isso a permissão HTTP do Tauri libera `https://*` e `http://*`.
- **Importar planilha (CSV)** (`src/lib/csv.ts`, tela `ImportCsv` em `Accounts.tsx`, funciona também no celular): detecta `;`/`,`/tab e Windows-1252 (Excel BR); prazos viram `source 'manual'` com `external_id 'csv:<hash(título|data)>'` e `importItems` no contexto pula os que já existem (importar 2x não duplica). Os que já passaram entram como feitos no prazo ou ficam de fora (escolha na tela).
- **Nada da conta fica no aparelho depois de sair.** `flick.settings` é dos ajustes do **modo sem conta**; a conta guarda no aparelho só o tema (`flick.theme`). Bug antigo (09/12/2026): a conta copiava os ajustes para `flick.settings` e, ao sair, o modo sem conta mostrava nome, cursos, regras e Spotify da pessoa. `cleanLeakedSettingsOnce` apaga essa cópia uma vez; `forgetAccountOnDevice` limpa Spotify e pomodoro ao sair. Ao criar um cache novo de algo da conta, use uma chave própria e apague no sair.
- **Arrastar e soltar no Windows** só funciona com `dragDropEnabled: false` na janela (`tauri.conf.json`).
- **Horários:** sempre 24h com `src/components/TimeInput.tsx` (o `<input type="time">` segue o formato do Windows, que pode ser AM/PM).
- **Datas:** sempre dd/mm/aaaa com `src/components/DateInput.tsx` (nunca `<input type="date">` direto). Aceita 8/12, 08/12/26, 08122026; sem ano e já passou = ano que vem (menos em campo com `max`, que olha pra trás); `optional` deixa apagar. O calendarinho abre o seletor do sistema (`showPicker`) num `type=date` escondido. O valor continua "AAAA-MM-DD".
- **Iniciar com o Windows:** o app instalado se registra ao abrir (`setAutostart` no load); o modo dev não mexe no registro.
- Coisas novas em `Settings` não precisam de migração (é um JSON). Colunas novas em `items` precisam de migração SQL em `supabase/migrations/NNN_nome.sql` + ajuste no `LocalStore`/`blank()`, e **cada pessoa roda a migração à mão** no SQL Editor do próprio Supabase: avise no README/notas da versão.
- **Sons fofinhos** (`src/lib/sounds.ts`): gerados com Web Audio (sem arquivos de som), escolhidos em `design/sons/amostras.html`: concluir = plim, fim do foco = caixinha de música, fim da pausa = despertador fofo, clique = apertar e soltar. Ajustes: `settings.sounds` e `settings.clickSound` (ausente = ligado). O clique toca em qualquer botão/link pelo `installClickSound` (escuta global); botões de concluir ficam de fora com `.check` ou `data-no-click` (já têm o plim). O som de clique do Uppbeat usado como referência **não** pode entrar no repo (licença proíbe redistribuir e não cobre apps); o nosso imita o formato dele. O navegador só toca som depois de um clique, por isso o contexto de áudio é destravado no primeiro toque; o som do fim do pomodoro depende disso.
- Itens repetidos são materializados (`external_id` `rep:<id>|<iso>`); edição de série usa `seriesRules` nos ajustes.
- **"Termina em"** (séries da Agenda sem fim): `settings.seriesEnds` (chave da série → último dia). A sincronização não traz as repetições depois do fim e esconde (`ignorado`) as que já existiam; tirar o fim devolve as futuras. Cartão na tela do flick (`SeriesEndBox` em `Detail.tsx`), só para séries `gcal` com mais de uma repetição.
- **E-mails das contas ficam escondidos na tela** (`••••••••@gmail.com`), aparecem só ao clicar: `HiddenEmail` em `Accounts.tsx`. Não mostre e-mail completo em telas novas (ex.: regras mostram só o apelido da conta). Texto que vem de fora (subtítulo de evento: a agenda principal do Google tem o e-mail como nome) passa por `hideEmails` (`src/lib/privacy.ts`). `accountLabel` de conta não conectada devolve `null` (nada do e-mail).
- **Coisas que rodam sem parar gastam processador mesmo com o app parado** (achado em 14/12/2026: o "tocando agora" gastava ~17% de um núcleo com música tocando). Animação infinita: use `transform`/`opacity`, nunca `height`/`width` (recalcula a página a cada quadro). Consulta repetida (`NowPlaying`, a cada 2 s): não mande dado grande que não mudou (a capa só vem quando a música muda: `media_now(known)`), não chame `setState` se nada mudou e não rode com a janela escondida/minimizada.
- **Memória:** ~250 MB com a janela aberta é o piso do WebView2 (a parte do Flick, JS + dados, é 6–14 MB; medido em 14/12/2026). Na bandeja/minimizado o Rust pede `MemoryUsageTargetLevel LOW` ao WebView2 (`save_memory` em `lib.rs`) e volta ao normal no `show_main`: caiu de 174 para ~45 MB (coluna do Gerenciador = "conjunto de trabalho privado"; os bytes privados quase não mudam, não meça por eles). Placa de vídeo desligada no WebView2 (`--disable-gpu` em `additionalBrowserArgs` no `tauri.conf.json`, junto com os padrões do wry): janela aberta de ~185 para ~130 MB, processador igual ou menor. Por isso **nenhuma animação infinita suave** (sem GPU ela gasta processador: o aviso de atualização piscando para sempre levou a 3,6%); use poucas repetições ou `steps()`. Esconder a janela sempre por `hide_main`/comando `hide_to_tray`, nunca `w.hide()` direto.
- **React:** irmãos com a mesma `key` (ex.: dois cartões com `key={item.id}`) deixam cópias velhas na tela. Use prefixos (`'fim-' + item.id`).

## Como entregar uma mudança

1. `npx tsc -b` e `npm test` (95+ testes) passando. Para Rust: `cd src-tauri && cargo check`.
2. Mudança visual: confira com um print (build + `vite preview` + Playwright, modo local com dados de exemplo no localStorage).
3. Commit pequeno com mensagem em português explicando o quê e o porquê, e `git push` na `main`.
4. O push dispara `.github/workflows/release.yml` (Windows): monta, assina (segredo `TAURI_SIGNING_PRIVATE_KEY`), publica a release `v0.1.N` com `latest.json` e copia o `latest.json` pro ramo `updates`. A Vercel publica a versão do celular sozinha.
5. No PC aparece "✦ nova atualização disponível! ✦" no canto da janela (ou bandeja → Atualizar Flick; Ajustes → Versão do Flick mostra o resultado/erro). Mudanças só em `tools/`, `supabase/`, `widget/` ou `*.md` não geram release.

Plano B no PC: `atualizar-flick.bat` (git pull + build local + instala).

## Comandos úteis

- `npm run dev` (navegador, modo local) · `npm run app:dev` (Tauri) · `npm run build` · `npm test`
