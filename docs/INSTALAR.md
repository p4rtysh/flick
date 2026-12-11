# Como usar o Flick

O Flick junta os seus prazos (trabalhos, provas, cursos, entrevistas, compromissos) num lugar só e avisa antes de cada um.
Ele é grátis, e **os seus dados ficam com você**: no seu computador ou num banco de dados grátis que é só seu.

Este guia tem três partes. Só a primeira é obrigatória:

1. [Instalar no computador (Windows)](#1-instalar-no-computador-windows) ou [usar pelo navegador](#ou-usar-pelo-navegador)
2. [Ver os mesmos prazos no PC e no celular](#2-ver-os-mesmos-prazos-no-pc-e-no-celular-opcional) (opcional, uns 10 minutos)
3. [Instalar no celular](#3-instalar-no-celular-android-ou-iphone) (Android ou iPhone)

No fim: [ligar Gmail, Google Agenda e Notion](#4-ligar-gmail-google-agenda-e-notion-opcional) e [quando algo dá errado](#quando-algo-dá-errado).

---

## 1. Instalar no computador (Windows)

1. Abra **https://github.com/p4rtysh/flick/releases/latest**.
2. Em **Assets**, baixe o arquivo que termina em **`_x64-setup.exe`** (por exemplo `Flick_0.1.6_x64-setup.exe`).
3. Abra o arquivo baixado. Não precisa ser administrador.
4. Se aparecer **"O Windows protegeu o computador"**: clique em **Mais informações → Executar assim mesmo**.
   > Isso aparece porque o Flick é um projeto pessoal e não tem um certificado pago da Microsoft. O código é aberto: qualquer pessoa pode ver o que ele faz.
5. Pronto! O Flick abre com alguns **prazos de exemplo** para você ver como funciona. Apague-os quando quiser.

**Primeiros passos:**
- Em **ajustes**, escreva **seu nome** (o Flick te cumprimenta no início) e escolha o tema: claro, escuro ou laranja.
- Clique em **+ novo flick** para criar o seu primeiro prazo.
- O **X** da janela não fecha o Flick: ele vai para a **bandeja** (perto do relógio) e continua avisando. Para sair de vez: botão direito no ícone da bandeja → **Sair**.
- O Flick se **atualiza sozinho**: quando sair uma versão nova, aparece "✦ nova atualização disponível! ✦".

### Ou: usar pelo navegador

Não usa Windows (ou não quer instalar)? Abra **https://flickapp-kappa.vercel.app** no navegador. Funciona igual, com duas diferenças: a leitura do Gmail, da Google Agenda e do Notion só existe no app do Windows, e os avisos só saem com a aba aberta.

---

## 2. Ver os mesmos prazos no PC e no celular (opcional)

Sem isso, o Flick funciona, mas cada aparelho tem os seus prazos. Para o PC e o celular verem os mesmos, o Flick usa o **Supabase**: um banco de dados na internet, **grátis e só seu**. Ninguém mais (nem quem fez o Flick) vê os seus dados.

Você faz isso **uma vez só**, no primeiro aparelho:

1. No Flick: **ajustes → conexões → Sincronização → conectar**.
2. Clique em **"é a minha primeira vez: criar meu Supabase"**. Aparece este passo a passo:

   ![Tela de criar o Supabase](img/conectar-primeira-vez.png)

3. **Crie uma conta e um projeto** em [supabase.com](https://supabase.com/dashboard/new). Pode entrar com o GitHub ou com e-mail. No projeto:
   - **Name:** qualquer um (ex.: `meu-flick`);
   - **Database Password:** clique em **Generate a password** (você não vai precisar dela no Flick);
   - **Region:** a mais perto de você (no Brasil, **South America (São Paulo)**);
   - clique em **Create new project** e espere uns 2 minutos.
4. **Crie as tabelas do Flick:** abra o [arquivo flick.sql](https://raw.githubusercontent.com/p4rtysh/flick/main/supabase/flick.sql), selecione tudo (Ctrl+A) e copie. No Supabase, menu da esquerda → **SQL Editor**, cole e clique em **Run**. Deve aparecer **"Success. No rows returned"**.
5. **Desligue a confirmação por e-mail:** menu da esquerda → **Authentication → Sign In / Providers → Email**, desligue **"Confirm email"** e clique em **Save**.
6. **Copie o endereço e a chave:** menu da esquerda → **Project Settings → API Keys**.
   - copie o **Project URL** (algo como `https://abcdefgh.supabase.co`) e cole em "endereço do projeto";
   - copie a chave **publishable** (começa com `sb_publishable_`) e cole em "chave pública".
   > **Nunca** use a chave **secret** (ou `service_role`): ela dá acesso total ao banco. O Flick recusa essa chave.
7. Clique em **testar e conectar**. Se der certo, aparece a tela de entrar:

   ![Tela de entrar](img/entrar.png)

8. Clique em **criar conta**, use o seu e-mail e uma senha (mínimo 6 letras). Nas próximas vezes, é só **entrar**.
   > Na primeira vez, o Flick oferece **levar os prazos que você já criou** para a conta.

**Recomendado:** depois de criar a sua conta, volte ao Supabase em **Authentication → Sign In / Providers** e desligue **"Allow new users to sign up"**. Assim ninguém mais consegue criar conta no seu banco.

### Nos outros aparelhos: só colar um código

Não precisa repetir nada disso. No aparelho que já está conectado:

1. **ajustes → conexões → Sincronização → ajustar → copiar código para outro aparelho.**

   ![Copiar o código](img/copiar-codigo.png)

2. Mande o código para você mesma(o) (WhatsApp, e-mail, bloco de notas...). Ele começa com `flick1:`.
3. No aparelho novo: **ajustes → conexões → Sincronização → conectar** e cole o código no primeiro campo. O Flick conecta sozinho:

   ![Colar o código](img/conectar-codigo.png)

4. Entre com o mesmo e-mail e senha.

> O código tem o endereço do seu Supabase e a chave **pública**, não a sua senha. Mesmo assim, não espalhe: quem tem o código pode tentar criar uma conta no seu banco (por isso a recomendação de desligar "Allow new users to sign up").

---

## 3. Instalar no celular (Android ou iPhone)

O Flick do celular é um site que vira app (um "PWA"): fica com ícone na tela de início e abre em tela cheia.

**Android (Chrome):**
1. Abra **https://flickapp-kappa.vercel.app** no **Chrome**.
2. Toque em **ajustes** (embaixo, à direita), desça até **aplicativo → Instalar o Flick** e toque em **instalar**.
   Se o botão não aparecer: menu **⋮** do Chrome → **Adicionar à tela inicial** → **Instalar**.

   ![Instalar no Android](img/celular-instalar.png)

**iPhone (Safari, iOS 16.4 ou mais novo):**
1. Abra **https://flickapp-kappa.vercel.app** no **Safari**.
2. Toque em **Compartilhar** (o quadrado com a seta) → **Adicionar à Tela de Início**. Se aparecer, deixe ligado **"Abrir como App Web"**.
3. Abra o Flick **pelo ícone novo** (não pelo Safari).

**Depois de instalar:**
- Conecte o Supabase com o código (veja [Nos outros aparelhos](#nos-outros-aparelhos-só-colar-um-código)) e entre na sua conta.
- Em **ajustes → notificações**, toque em **permitir avisos**.

   ![Conectar no celular](img/celular-conectar.png)

### Widget na tela de início do iPhone (opcional)

O iPhone só deixa apps da App Store terem widget, então o widget do Flick roda no **Scriptable** (grátis, App Store). Ele precisa do Supabase conectado.

1. Instale o **Scriptable**.
2. No Safari, abra `https://flickapp-kappa.vercel.app/widget.js`, selecione tudo e copie.
3. No Scriptable, toque em **+**, cole, renomeie para **Flick** e toque no botão de rodar (o triângulo). Ele pede o **código do Flick** (no app: **ajustes → conexões → Sincronização → ajustar → copiar código**) e depois o seu e-mail e senha. Tudo fica guardado no Keychain do iPhone.
4. Na tela de início: segure → **Editar → Adicionar Widget → Scriptable** → escolha o tamanho → toque no widget → **Script: Flick**.

Ele mostra os próximos prazos pendentes e se atualiza sozinho (o iPhone decide quando, em geral a cada 15–30 minutos).

---

## 4. Ligar Gmail, Google Agenda e Notion (opcional)

Isso só funciona no **app do Windows**: é ele que lê as suas contas, a cada 10 minutos, enquanto o PC está ligado. Com o Supabase conectado, o que ele encontra aparece no celular também.

Tudo fica em **ajustes → conexões**, e o próprio Flick explica cada passo na tela:
- **Gmail** (com uma "senha de app" do Google): e-mails de processos seletivos e os que batem com as suas **regras** viram prazos. O Flick **só lê**: não apaga, não responde e nem marca como lido. A senha fica no **Gerenciador de Credenciais do Windows**, nunca num arquivo.
- **Google Agenda** (com o "endereço secreto no formato iCal"): os seus eventos aparecem no Flick.
- **Agenda por link (.ics)**: qualquer outro calendário que tenha um link de assinatura, como Outlook, Apple (iCloud), Moodle e muitos portais de faculdade. Cole o link (começa com `https://` ou `webcal://`) e os eventos entram como os da Google Agenda. Em "onde acho esse link?" o Flick mostra o caminho no Outlook, na Apple e no Moodle. Esse link funciona como uma senha da agenda: não compartilhe.
- **Notion**: importa um banco de tarefas.
- **Conexão personalizada** (para quem programa): um script seu que lê a plataforma do seu curso ou trabalho. Veja o [guia de conexões personalizadas](../CONECTORES.md).

### Importar uma planilha (funciona no PC e no celular)

Tem os prazos numa planilha do Excel ou do Google Planilhas? Em **ajustes → conexões → Importar planilha**:
1. Na planilha, deixe na primeira linha os nomes das colunas (por exemplo: **Tarefa · Prazo · Hora · Matéria**) e salve como **CSV** (Excel: Arquivo → Salvar como → CSV; Google Planilhas: Arquivo → Fazer download → .csv).
2. Escolha o arquivo no Flick. Ele adivinha qual coluna é o quê; se errar, é só trocar.
3. Escolha **só de hoje em diante** ou **tudo** (os que já passaram entram como feitos) e aperte **importar**.

Datas como `12/12/2026`, `12/12/26`, `12/12` ou `2026-12-12` funcionam. Sem hora, o prazo fica às 23h59. Importar a mesma planilha de novo não duplica nada.

---

## Quando algo dá errado

**"Seu Supabase dormiu"**

![Supabase dormiu](img/supabase-dormiu.png)

Projetos grátis do Supabase **pausam depois de 1 semana sem uso**. Os seus prazos continuam guardados. Clique em **abrir o Supabase**, entre no seu projeto, clique em **Restore project**, espere alguns minutos e toque em **conferir de novo**. Usando o Flick toda semana, isso não acontece.

**"Conectou, mas as tabelas do Flick não existem ainda"**: faltou o passo 4 da [parte 2](#2-ver-os-mesmos-prazos-no-pc-e-no-celular-opcional) (rodar o `flick.sql`).

**"O Supabase ainda pede confirmação por e-mail"**: faltou o passo 5 (desligar "Confirm email").

**Esqueci a senha:** no Supabase, **Authentication → Users**, clique no seu usuário e defina uma senha nova.

**Não chegam avisos no celular:** no iPhone, os avisos só funcionam com o Flick aberto pelo ícone da tela de início. Confira também se você tocou em **permitir avisos** em ajustes.

**Quero parar de sincronizar neste aparelho:** **ajustes → conexões → Sincronização → ajustar → usar só este aparelho.** Os seus prazos continuam guardados no Supabase.

Achou um problema? Abra um *issue* em https://github.com/p4rtysh/flick/issues.
