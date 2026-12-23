"""Gráficos. APP=paula HOY=AAAA-MM-DD node test/servidor_prueba.js /ruta/datos 8766  y  python3 test/paula_graficos_ui_test.py"""
import os
from playwright.sync_api import sync_playwright
OUT='/tmp/cap_paula'; os.makedirs(OUT,exist_ok=True); fallos=[]; bien=0
def ok(c,m):
    global bien
    if c: bien+=1
    else: fallos.append(m); print('FALLA:',m)
with sync_playwright() as pw:
    b=pw.chromium.launch()
    for w,h,n,tema in [(393,852,'iphone','dark'),(820,1180,'ipad','light'),(1280,720,'portatil','light'),(1568,1000,'mac','dark')]:
        c=b.new_context(viewport={'width':w,'height':h},device_scale_factor=2 if n=='mac' else 1,has_touch=w<600); c.add_init_script("sessionStorage.setItem('pau_tk','x');localStorage.setItem('pau_tema','%s')"%tema)
        p=c.new_page(); er=[]; p.on('pageerror',lambda e:er.append(str(e))); p.goto('http://localhost:8766/'); p.wait_for_timeout(2500)
        g=p.locator('[data-gr=evol]'); ok(g.count()==1,n+' evolución'); lat=lambda: p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        ejes=[x.strip() for x in g.locator('.yc-t span').all_inner_texts()]; v=[float(x.replace('.','').replace(',','.').replace(' €','').replace('\xa0€','')) for x in ejes]; ok(4<=len(v)<=7 and len({round(v[i+1]-v[i],6) for i in range(len(v)-1)})==1 and v[1]%50==0,f'{n} escala redonda {ejes}')
        ok(p.evaluate("[...document.querySelectorAll('.gr .yc-t span')].every(s=>s.getBoundingClientRect().left>=s.closest('.card').getBoundingClientRect().left+4)"),n+' números dentro')
        # las alturas dicen la verdad
        ok(p.evaluate("(()=>{var g=GRAF.evol,E=escalaRedonda(Math.max(...g.filas.flatMap(f=>f.v))),t=E.paso*E.n;return [...document.querySelectorAll('[data-gr=evol] .yc-g')].every((c,i)=>[...c.querySelectorAll('.yc-b i:not(.meta)')].every((b,j)=>Math.abs(parseFloat(b.style.height)-Math.max(g.filas[i].v[j]/t*100,g.filas[i].v[j]>0?.8:0))<.02))})()"),n+' alturas')
        g.scroll_into_view_if_needed(); p.wait_for_timeout(700); p.screenshot(path=f'{OUT}/g-{n}-barras.png')
        g.locator('[data-gtipo=linea]').click(); p.wait_for_timeout(700); ok(g.locator('.gr-lin path').count()==3 and g.locator('.yc-b u').count()==3*g.locator('.yc-g').count(),n+' líneas')
        ok(p.evaluate("(()=>{var s=document.querySelector('[data-gr=evol] .gr-lin').getBoundingClientRect(),u=document.querySelector('[data-gr=evol] .yc-b u').getBoundingClientRect(),d=document.querySelector('[data-gr=evol] .gr-lin path').getAttribute('d').slice(1).split(' ');return Math.hypot(s.left+s.width*d[0]/100-(u.left+u.width/2),s.top+s.height*parseFloat(d[1])/100-(u.top+u.height/2))<1.5})()"),n+' puntos sobre la línea')
        cols=g.locator('.yc-g'); (cols.nth(1).tap if w<600 else cols.nth(1).hover)(); p.wait_for_timeout(250); tip=cols.nth(1).locator('.yc-tip'); ok(tip.is_visible() and 'Balance' in tip.inner_text(),n+' cifras al tocar'); bb=tip.bounding_box(); ok(bb['x']>=0 and bb['x']+bb['width']<=w,n+' cifras dentro'); p.screenshot(path=f'{OUT}/g-{n}-linea.png')
        g.locator('[data-gser=ingresos]').click(); g.locator('[data-gser=gastos]').click(); p.wait_for_timeout(200); ok(g.locator('.gr-lin path:not(.area)').count()==1,n+' solo ahorro'); p.mouse.move(2,2); p.screenshot(path=f'{OUT}/g-{n}-ahorro.png'); g.locator('[data-gser=ahorro]').click(); ok(g.locator('.gr-lin path').count()==3,n+' nunca vacío')
        ok(lat(),n+' lateral'); ok(p.locator('[data-gr=semanas] .yc-g').count()==5,n+' semanas')
        p.evaluate("S.tab='anual';S.anio=2026;render();scrollTo(0,0)"); p.wait_for_timeout(600); ok(p.locator('[data-gr=anual].linea').count()==1 and lat(),n+' año recuerda líneas'); p.screenshot(path=f'{OUT}/g-{n}-anual.png')
        p.evaluate("S.anio=2027;render()"); ok(p.locator('[data-gr=anual] .yc-g').count()==12 and p.locator('[data-gr=anual] .yc-b i').count()==3,n+' meses futuros vacíos'); ok(p.locator('[data-gr=anual].barras').count()==1,n+' un solo mes: barras'); ok(er==[],n+' JS '+str(er[:2])); c.close()
    b.close()
print(f'{bien} superadas, {len(fallos)} fallidas'); raise SystemExit(bool(fallos))
