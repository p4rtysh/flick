# Gera src/components/catData.ts com o gatinho em pixels (sem fundo): versão completa e só o rostinho
import json, runpy, io, contextlib
with contextlib.redirect_stdout(io.StringIO()):
    ns = runpy.run_path('build.py')
grid, body, G = ns['grid'], ns['body'], ns['G']
def hexs(c): return '%02x%02x%02x' % c[:3]
def encode(rows):
    pal, out = [], []
    for row in rows:
        s = ''
        for c in row:
            if c is None: s += '.'
            else:
                h = hexs(c)
                if h not in pal: pal.append(h)
                s += chr(48 + pal.index(h)) if pal.index(h) < 10 else chr(97 + pal.index(h) - 10)
        out.append(s)
    # recorta linhas/colunas vazias
    ys = [i for i, r in enumerate(out) if r.strip('.')]
    out = out[ys[0]:ys[-1] + 1]
    xs = [i for r in out for i, ch in enumerate(r) if ch != '.']
    out = [r[min(xs):max(xs) + 1] for r in out]
    return pal, out
full = encode(grid)
# rostinho: linhas 10–31 do gatinho + florzinha rosa na orelha
head_rows = [list(body[r][6:32]) for r in range(8, 32)]
ex, ey = 11 - 6, 10 - 8
for (x, y, h) in [(ex, ey-2, (232, 80, 138)), (ex-1, ey-1, (232, 80, 138)), (ex+1, ey-1, (232, 80, 138)), (ex, ey-1, (255, 209, 102)), (ex, ey, (232, 80, 138))]:
    if 0 <= y < len(head_rows): head_rows[y][x] = h
head = encode(head_rows)
ts = '// Gerado por design/icone/export_ts.py: o gatinho do Flick em pixels.\n'
ts += 'export type CatArt = { palette: string[]; rows: string[] }\n'
for name, (pal, rows) in (('CAT_FULL', full), ('CAT_HEAD', head)):
    ts += f'export const {name}: CatArt = {{\n  palette: {json.dumps(pal)},\n  rows: [\n' + ''.join(f'    {json.dumps(r)},\n' for r in rows) + '  ],\n}\n'
open('/home/claude/flick-repo/src/components/catData.ts', 'w').write(ts)
print('full', len(full[1][0]), 'x', len(full[1]), ' head', len(head[1][0]), 'x', len(head[1]))
