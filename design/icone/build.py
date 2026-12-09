from PIL import Image, ImageDraw
import json
cat = [[tuple(p) if p else None for p in row] for row in json.load(open(__file__.replace('build.py', 'cat.json')))]
N = len(cat)
# 1) remove as estrelinhas soltas do desenho original (mantém a ponta da cauda)
def is_sparkle(r, c):
    return (3 <= r <= 7 and 2 <= c <= 8) or (17 <= r <= 21 and 32 <= c <= 38) or (35 <= r <= 39 and 1 <= c <= 7)
for r in range(N):
    for c in range(N):
        if cat[r][c] and is_sparkle(r, c): cat[r][c] = None
# 2) pinta o corpo de branco (tudo que o "balde de tinta" de fora não alcança)
outside = [[False]*N for _ in range(N)]
stack = [(0, 0)]
while stack:
    r, c = stack.pop()
    if not (0 <= r < N and 0 <= c < N) or outside[r][c] or cat[r][c]: continue
    outside[r][c] = True
    stack += [(r+1, c), (r-1, c), (r, c+1), (r, c-1)]
WHITE = (255, 255, 255)
body = [[cat[r][c] or (None if outside[r][c] else WHITE) for c in range(N)] for r in range(N)]
ys = [r for r in range(N) for c in range(N) if body[r][c]]; xs = [c for r in range(N) for c in range(N) if body[r][c]]
print('cat bbox', min(xs), max(xs), min(ys), max(ys))

G = 48  # grade do ícone
grid = [[None]*G for _ in range(G)]
def put(x, y, col):
    if 0 <= x < G and 0 <= y < G: grid[y][x] = col
cw, ch = max(xs) - min(xs) + 1, max(ys) - min(ys) + 1
dx, dy = (G - cw) // 2 - min(xs), G - ch - 4 - min(ys)
for r in range(N):
    for c in range(N):
        if body[r][c]: put(c + dx, r + dy, body[r][c])

def hexc(h): return tuple(int(h[i:i+2], 16) for i in (0, 2, 4))
def stamp(art, x0, y0, pal, outline=None):
    fill = set()
    for j, row in enumerate(art):
        for i, ch in enumerate(row):
            if ch != '.': put(x0+i, y0+j, hexc(pal[ch])); fill.add((x0+i, y0+j))
    if outline:
        for (x, y) in list(fill):
            for nx, ny in ((x+1, y), (x-1, y), (x, y+1), (x, y-1)):
                if (nx, ny) not in fill and 0 <= nx < G and 0 <= ny < G and grid[ny][nx] is None: put(nx, ny, hexc(outline))

FLOWER = ['.pp.pp.', 'ppppppp', '.ppcpp.', 'ppppppp', '.pp.pp.']
SMALL = ['.p.', 'pcp', '.p.']
LEAF = ['l.', 'll', '.l']
BOLT = ['...yyy', '..yyy.', '.yyy..', 'yyyyyy', '...yy.', '..yy..', '.yy...', 'yy....']
pink = {'p': 'F7A8C8', 'c': 'FFD166'}
white = {'p': 'FFFFFF', 'c': 'F7A1C9'}
lil = {'p': 'D6BDF2', 'c': 'FFD166'}
leaf = {'l': '6BD17A'}
earx, eary = 11 + dx, 10 + dy   # ponta da orelha esquerda do gatinho

stamp(BOLT, 36, 4, {'y': 'FFD166'}, outline='E39B17')
stamp(FLOWER, 2, 3, pink, outline='E8508A')
stamp(SMALL, earx - 1, eary - 1, white, outline='E8A0BF')          # florzinha na orelha
stamp(FLOWER, 1, 38, white, outline='E8A0BF'); stamp(LEAF, 7, 43, leaf, outline='3E9E4C')
stamp(SMALL, 1, 22, lil, outline='9B7BC8')
stamp(FLOWER, 39, 39, lil, outline='9B7BC8'); stamp(LEAF, 37, 44, leaf, outline='3E9E4C')
stamp(SMALL, 27, 4, pink, outline='E8508A')
stamp(SMALL, 44, 22, white, outline='E8A0BF')

# 3) desenha: fundo rosa com cantos arredondados + arte em pixels
S, cell = 1024, 20
pad = (S - G*cell) // 2
img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
d = ImageDraw.Draw(img)
d.rounded_rectangle([0, 0, S-1, S-1], radius=200, fill=hexc('FFE6EF'), outline=hexc('F0B8CC'), width=24)
for y in range(G):
    for x in range(G):
        if grid[y][x]: d.rectangle([pad+x*cell, pad+y*cell, pad+(x+1)*cell-1, pad+(y+1)*cell-1], fill=grid[y][x])
img.save('icon-1024.png')
# versão "sangrada" (quadrado cheio): o iPhone e o Android arredondam sozinhos
full = Image.new('RGBA', (S, S), hexc('FFE6EF') + (255,))
fd = ImageDraw.Draw(full)
for y in range(G):
    for x in range(G):
        if grid[y][x]: fd.rectangle([pad+x*cell, pad+y*cell, pad+(x+1)*cell-1, pad+(y+1)*cell-1], fill=grid[y][x])
full.save('icon-full-1024.png')

# ---------- versão mini (16–32 px): só o rostinho, 1 pixel do desenho = 1 pixel da tela ----------
def mini():
    S = 32
    m = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(m)
    d.rounded_rectangle([0, 0, S-1, S-1], radius=7, fill=hexc('FFD3E3'), outline=hexc('E8A0BF'), width=1)
    px = m.load()
    r0, r1, c0, c1 = 10, 31, 6, 31
    ox, oy = 3, 9
    for r in range(r0, r1 + 1):
        for c in range(c0, c1 + 1):
            col = body[r][c]
            x, y = ox + c - c0, oy + r - r0
            if col and 0 <= x < S and 0 <= y < S and px[x, y][3] > 0: px[x, y] = col + (255,)
    # florzinha na orelha
    ex, ey = ox + 11 - c0, oy + 10 - r0
    for (x, y, h) in [(ex, ey-2, 'E8508A'), (ex-1, ey-1, 'E8508A'), (ex+1, ey-1, 'E8508A'), (ex, ey-1, 'FFD166'), (ex, ey, 'E8508A')]:
        if 0 <= x < S and 0 <= y < S: px[x, y] = hexc(h) + (255,)
    # raiozinho
    bolt = ['..yyy', '.yyy.', 'yyyyy', '..yy.', '.yy..', 'yy...']
    bx, by = 24, 2
    cells = {(bx+i, by+j) for j, row in enumerate(bolt) for i, ch in enumerate(row) if ch == 'y'}
    for (x, y) in cells:
        for nx, ny in ((x+1, y), (x-1, y), (x, y+1), (x, y-1)):
            if (nx, ny) not in cells: px[nx, ny] = hexc('E39B17') + (255,)
    for (x, y) in cells: px[x, y] = hexc('FFD166') + (255,)
    m.save('icon-32.png')
    m.resize((16, 16), Image.LANCZOS).save('icon-16.png')
    m.resize((256, 256), Image.NEAREST).save('icon-32-preview.png')
mini()
