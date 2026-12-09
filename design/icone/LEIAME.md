# Ícone do Flick

Gatinho do README do GitHub (`gatitoio.png`) com florzinhas e um raio, em pixel art.

- `cat.json`: o gatinho original em grade 44×44 (cor de cada pixel)
- `build.py`: monta o ícone (flores, raio, fundo) e a versão mini 32×32
- Para mudar: edite `build.py` (posições em `stamp(...)`) e rode `python design/icone/build.py`
  (precisa de `pip install pillow`). Depois rode `npx tauri icon design/icone/icon-1024.png`
