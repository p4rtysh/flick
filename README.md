<p align="center">
  <img src="design/icone/icon-1024.png" alt="Gatinho do Flick" width="120">
</p>

<h1 align="center">Flick</h1>

<p align="center">
  <b>Todos os seus prazos num lugar só, com aviso antes de cada um.</b><br>
  Trabalhos, provas, cursos, entrevistas, compromissos e o resto da vida.<br>
  Grátis, de código aberto, e os seus dados ficam com você.
</p>

<p align="center">
  <a href="https://github.com/p4rtysh/flick/releases/latest"><b>Baixar para Windows</b></a>
  &nbsp;·&nbsp;
  <a href="https://flickapp-kappa.vercel.app"><b>Abrir no celular ou no navegador</b></a>
  &nbsp;·&nbsp;
  <a href="docs/INSTALAR.md"><b>Guia passo a passo</b></a>
</p>

<p align="center">
  <img src="docs/img/inicio-pc.png" alt="Tela inicial do Flick no computador" width="640">
  &nbsp;
  <img src="docs/img/inicio-celular.png" alt="Tela inicial do Flick no celular, no tema escuro" width="190">
</p>

> No Valorant, "flick" é reagir em milissegundos quando o inimigo aparece na tela. Aqui é a mesma ideia: reagir rápido às suas tarefas.

## O que o Flick faz

- **Avisa antes de cada prazo**, no PC e no celular: dias antes, no "hora de começar" e num resumo do dia. Tem horário de silêncio.
- **Diz quando começar.** Você conta quanto tempo a tarefa leva e o Flick calcula o "comece até", com folga.
- **Mostra a sua semana** num gráfico, para ver de longe qual dia está pesado.
- **Busca prazos sozinho** (no app do Windows): e-mails de processos seletivos no **Gmail**, eventos da **Google Agenda** ou de qualquer agenda com link (Outlook, iCloud, Moodle...), e tarefas do **Notion**. E importa **planilhas** do Excel ou do Google Planilhas (essa funciona no celular também).
- **Pomodoro com tomatinho**, sequência de dias **"em dia"**, sons fofinhos e três temas: claro rosa, escuro e laranja. Outros temas ainda estão em desenvolvimento.

## Como começar

Escolha onde quer usar. O [guia passo a passo](docs/INSTALAR.md) explica tudo com prints e não precisa saber programar.

| Onde | Como |
|---|---|
| **Windows** | Baixe o arquivo que termina em `_x64-setup.exe` na [página de versões](https://github.com/p4rtysh/flick/releases/latest) e abra. Ele se atualiza sozinho. [Passo a passo →](docs/INSTALAR.md#1-instalar-no-computador-windows) |
| **Celular** (Android ou iPhone) | Abra [flickapp-kappa.vercel.app](https://flickapp-kappa.vercel.app) e instale pela tela do navegador. [Passo a passo →](docs/INSTALAR.md#3-instalar-no-celular-android-ou-iphone) |
| **Navegador** | Abra [flickapp-kappa.vercel.app](https://flickapp-kappa.vercel.app). Funciona sem instalar nada. [Passo a passo →](docs/INSTALAR.md#ou-usar-pelo-navegador) |

O Flick já abre com alguns **prazos de exemplo** para você ver como funciona. Apague quando quiser.

## Seus dados são seus

- Sem conta nenhuma, tudo fica **só no seu aparelho**.
- Para o PC e o celular verem os mesmos prazos, você liga um **Supabase seu** (um banco de dados grátis na internet). Ninguém mais vê os seus prazos, nem quem fez o Flick. [Como fazer](docs/INSTALAR.md#2-ver-os-mesmos-prazos-no-pc-e-no-celular-opcional).
- O Gmail é **só lido**: o Flick não apaga, não responde e nem marca como lido. As senhas ficam no cofre do sistema.

## Para devs

O Flick é feito com React + TypeScript (um código só para o PC e o celular), [Tauri](https://tauri.app) no app do Windows e Supabase para sincronizar.

- **Quer mexer no código?** Veja **[como preparar o PC e rodar o projeto](docs/DESENVOLVER.md)**. Um script instala tudo o que falta com um comando só.
- **Quer ligar a plataforma do seu curso ou trabalho?** Escreva um script seu e ele vira prazos no Flick: **[conexões personalizadas](CONECTORES.md)**.
- Achou um problema ou tem uma ideia? Abra um [*issue*](https://github.com/p4rtysh/flick/issues).

## Licença

[MIT](LICENSE): pode usar, copiar e modificar, mantendo o aviso de licença. :p
