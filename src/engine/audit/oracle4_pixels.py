# ORÁCULO 4b: clasifica por PÍXELES la imagen del tablero en cada centro de casilla y lo compara con lo declarado en el JSON del mapa
import json,os,sys
from PIL import Image
import statistics as st
A='/home/claude/aos_dl/assets/';W='/home/claude/aos_work/'
def fn(i): return A+[f for f in os.listdir(A) if f.startswith(i)][0]
def cls(p):
    r,g,b=p
    if b>r+25 and b>g+5: return 'agua'
    if g>r+6 and g>b+12: return 'verde'
    mx,mn=max(p),min(p)
    if mx-mn<28 and mx<170: return 'gris'
    if r>b-10 and abs(r-b)<40 and mx<175 and g<r-5: return 'gris'   # morado grisáceo
    if mx>225 and mn>205: return 'blanco'
    if mx>195 and mx-mn<30: return 'verde'   # casilla con recuadro de coste
    if g>=b+30 and r>=b+30: return 'verde'   # verde oliva (Francia)
    return 'otro'
bad=0
for k in 'rustbelt southern western germany france poland hungary finland barbados stlucia'.split():
    j=json.load(open(W+k+'.json')); im=Image.open(fn(j['img'])).convert('RGB')
    if j.get('rot',0)==90: im=im.transpose(Image.ROTATE_90)
    def samp(xy,rad=70):
        x,y=xy;px=[]
        for dx in range(-rad,rad+1,14):
            for dy in range(-rad,rad+1,14):
                X,Y=int(x+dx),int(y+dy)
                if 0<=X<im.width and 0<=Y<im.height: px.append(im.getpixel((X,Y)))
        return tuple(int(st.median(c[i] for c in px)) for i in range(3)) if px else (0,0,0)
    res=[]
    for key,v in j['cells'].items():
        c=cls(samp(v['xy'],45))
        exp={'plain':('verde','blanco'),'river':('verde','agua','otro'),'water':('agua',),'mount':('gris','otro'),'dgreen':('verde','otro','gris','blanco')}.get(v['t'],('verde',))
        if c not in exp: res.append(f"{key} declarada {v['t']} pero la imagen es {c} {samp(v['xy'],45)}")
    for c in j['cities']:
        s=cls(samp(c['xy'],30))
        if s in ('verde',) and not c.get('terminal'): res.append(f"ciudad {c['name']} ({c['c']},{c['k']}) está sobre píxeles verdes")
    for t in j['towns']:
        s=cls(samp(t['xy'],30))
        if s in ('agua','gris'): res.append(f"pueblo {t['name']} sobre píxeles {s}")
    bad+=len(res); print(k,len(res)); [print('  ',r) for r in res[:14]]
print('VIOLACIONES_PIXELES',bad)
