# Conexões personalizadas

Para quem programa. Seu curso, faculdade ou trabalho usa uma plataforma que o Flick não conhece? Escreva um script que leia os prazos dela, e o Flick roda o script sozinho e mostra os prazos junto com o resto.

- Funciona no **app do Windows** (é ele que roda os scripts). Com o Supabase conectado, os prazos aparecem no celular também.
- O script pode ser em qualquer linguagem (Python, Node, PowerShell...). Ele só precisa **escrever o resultado na saída**.
- Os scripts ficam **no seu PC**, numa pasta sua. Nada vai para o GitHub nem para outras pessoas.

> **Atenção, segurança.** Uma conexão personalizada é um programa rodando no seu computador, com as suas permissões: ele pode ler e mudar os seus arquivos. **Só ative scripts que você escreveu ou que você leu e entendeu.** Nunca rode um script que alguém mandou "para você testar" sem ler. O Flick mostra o comando e pede confirmação antes de ativar, e pede de novo se o `conector.json` mudar, mas ele **não** confere o que o script faz.

---

## Começo rápido

1. No Flick: **ajustes → conexões → Conexão personalizada → abrir pasta**. Abre `Documentos\Flick\conectores`.
2. Copie para lá a pasta [`exemplos/conector-exemplo`](exemplos/conector-exemplo) deste repositório (precisa do [Python](https://www.python.org/downloads/) instalado).
3. Volte ao Flick: aparece **"Exemplo do Flick"** em conexões. Clique em **ativar**, leia o aviso e confirme.
4. Em alguns segundos aparecem dois prazos de exemplo. Pronto: agora é trocar o `coletar.py` pelo seu.

## Como é uma conexão

Uma pasta dentro de `Documentos\Flick\conectores`:

```
conectores/
  portal-da-faculdade/      ← o nome da pasta é o "id": minúsculas, números e hífen
    conector.json           ← o que rodar e de quanto em quanto tempo
    coletar.py              ← o seu script (e o que mais ele precisar)
```

O nome da pasta aparece como etiqueta nos prazos (`PORTAL-DA-FACULDADE`) e **não deve mudar depois**: é com ele (e com o `id` de cada prazo) que o Flick sabe que um prazo já existe. Nomes reservados: `gmail`, `gcal`, `notion`, `manual`.

### `conector.json`

```json
{
  "nome": "Portal da faculdade",
  "descricao": "Atividades e provas do portal.",
  "comando": ["python", "coletar.py"],
  "intervaloMin": 60,
  "tempoMaxMin": 10
}
```

| campo | obrigatório | o que é |
|---|---|---|
| `comando` | sim | programa e argumentos, como lista. Roda **dentro da pasta da conexão**. Um nome solto (`python`, `node`) é procurado no PATH; um caminho (`.venv/Scripts/python.exe`) é relativo à pasta |
| `nome` | não | nome que aparece no Flick (padrão: o nome da pasta) |
| `descricao` | não | aparece na hora de ativar |
| `intervaloMin` | não | de quanto em quanto tempo rodar sozinho (padrão 60, mínimo 5). `0` = só quando você apertar **sincronizar** |
| `tempoMaxMin` | não | passou disso, o Flick interrompe (padrão 10, máximo 30) |

### O resultado

O script escreve na saída (stdout) **uma linha** com o JSON abaixo. Pode escrever log antes: o Flick usa a **última linha que começa com `{`**. O log aparece no Flick em **ver saída**.

```json
{"prazos": [{"id": "a123", "titulo": "Trabalho de Algoritmos", "prazo": "2026-12-12T23:59:00-03:00", "tipo": "atividade"}]}
```

| campo | obrigatório | o que é |
|---|---|---|
| `id` | sim | identificador **único e estável** do prazo na plataforma (texto ou número). O mesmo prazo tem que vir sempre com o mesmo `id`, senão ele duplica |
| `titulo` | sim | |
| `prazo` | sim | data e hora ISO 8601, de preferência **com fuso** (`2026-12-12T23:59:00-03:00`). Só a data (`2026-12-12`) vale como meia-noite em UTC |
| `tipo` | não | `prova`, `atividade`, `assessment`, `evento`, `entrevista`, `aula`, `aniversario` ou `outro` (padrão) |
| `subtitulo` | não | ex.: o nome da matéria |
| `link` | não | só `http://` ou `https://` |
| `notas` | não | texto livre |
| `duracaoMin` | não | quanto tempo leva (padrão 60). O Flick usa para calcular o "comece até" |
| `prioridade` | não | `1` alta, `2` média (padrão), `3` baixa |
| `confirmar` | não | `true` quando a data é um chute (a plataforma não diz o prazo): o prazo aparece com "confirmar prazo" e o Flick não fica mudando a data |
| `feito` | não | `true` quando já foi entregue na plataforma: vira "feito" no Flick |

### O que o Flick faz com o resultado

- **Prazo novo** (`id` que ainda não existe): entra no Flick.
- **Prazo que já existe:** se mudou na plataforma, o Flick atualiza o título, a data (menos se `confirmar`), o link, o subtítulo e as notas. O tipo, a prioridade e a duração ficam como **você** deixou no Flick.
- **`feito: true`:** se estava pendente no Flick, vira feito.
- **Prazo que sumiu do resultado:** fica no Flick como está (o Flick não apaga nada sozinho).
- Prazos com problema (sem `id`, data inválida...) são pulados e aparecem como aviso; os outros entram normalmente.
- Saiu com código diferente de 0, passou do tempo ou não escreveu o resultado: nada muda, e o erro aparece na conexão.

## Senhas e login

**Nunca** escreva senha no script nem num arquivo da pasta. Use o cofre do sistema:

```python
import keyring  # pip install keyring
senha = keyring.get_password("meu-portal", "email@exemplo.com")
# na primeira vez, guarde rodando no terminal:
# keyring.set_password("meu-portal", "email@exemplo.com", "a senha")
```

No Windows, isso fica no **Gerenciador de Credenciais**. Plataformas com login pelo navegador (com captcha, por exemplo) podem usar o [Playwright](https://playwright.dev/python/) com um perfil salvo na pasta da conexão: o script abre a janela para você entrar só quando a sessão expira e `FLICK_MOTIVO` é `manual` (lembre de deixar `tempoMaxMin` folgado para isso).

**E os termos de uso:** leia só os **seus** dados, da **sua** conta, e respeite os termos da plataforma. Não use conexões para raspar conteúdo de outras pessoas.

## Dicas

- **Teste no terminal primeiro:** `python coletar.py` na pasta da conexão. Se a última linha for o JSON certo, vai funcionar no Flick.
- **Ambiente virtual:** com dependências, crie um `.venv` na pasta (`python -m venv .venv`) e use `"comando": [".venv/Scripts/python.exe", "coletar.py"]`.
- **Acentos:** o Flick roda o Python com UTF-8 (`PYTHONUTF8=1`). Em outras linguagens, escreva a saída em UTF-8.
- O Flick avisa o script que é ele que está rodando com a variável de ambiente `FLICK=1`, e diz por quê em `FLICK_MOTIVO`: `manual` (você apertou **sincronizar**) ou `automatico` (chegou a hora). Útil para login: só abra uma janela pedindo para entrar quando for `manual`; no automático, saia com erro dizendo "aperte sincronizar para entrar".
- Para desligar sem apagar: a chavinha ao lado da conexão. Para remover: apague a pasta (os prazos que já vieram ficam no Flick).
