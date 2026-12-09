"""Conexão de exemplo do Flick (veja CONECTORES.md).

Um script de verdade entraria num site, leria um arquivo ou chamaria uma API.
Este só inventa dois prazos, para você ver o formato. Rode no terminal para testar:

    python coletar.py

Regra única: a ÚLTIMA linha que começa com "{" é o resultado. O resto é log
(aparece no Flick em "ver saída").
"""
import json
from datetime import datetime, timedelta, timezone

agora = datetime.now(timezone.utc).astimezone()  # com fuso horário
amanha_23h59 = (agora + timedelta(days=1)).replace(hour=23, minute=59, second=0, microsecond=0)

print("procurando prazos...")  # log: pode escrever à vontade

prazos = [
    {
        "id": "exemplo-1",                     # obrigatório: único e estável (o mesmo prazo, o mesmo id, sempre)
        "titulo": "Trabalho de exemplo",       # obrigatório
        "prazo": amanha_23h59.isoformat(),     # obrigatório: data e hora com fuso
        "tipo": "atividade",                   # prova, atividade, assessment, evento, entrevista, aula, aniversario, outro
        "subtitulo": "Conexão de exemplo",
        "link": "https://github.com/p4rtysh/flick/blob/main/CONECTORES.md",
        "notas": "Apague a pasta conector-exemplo quando não quiser mais este prazo.",
        "duracaoMin": 90,
        "prioridade": 2,                       # 1 alta, 2 média, 3 baixa
    },
    {
        "id": "exemplo-2",
        "titulo": "Prova de exemplo (já feita)",
        "prazo": (agora - timedelta(days=1)).isoformat(),
        "tipo": "prova",
        "feito": True,                         # entregue lá na plataforma: vira "feito" no Flick
    },
]

print(f"achei {len(prazos)} prazo(s)")
print(json.dumps({"prazos": prazos}, ensure_ascii=False))
