"""«Tu dinero ahora»: el colchón baja con sus gastos y se puede editar; presupuestar de más no es «falta por apuntar».
HOY=<día> node test/servidor_prueba.js /ruta/datos & python3 test/colchon_ui_test.py [carpeta_capturas]"""
import sys, os, urllib.request
from playwright.sync_api import sync_playwright
URL='http://localhost:8765/'; OUT=sys.argv[1] if len(sys.argv)>1 else '/tmp/capturas'; os.makedirs(OUT,exist_ok=True)
fallos,bien=[],0
def ok(c,m):
    global bien
    if c: bien+=1
    else: fallos.append(m); print('FALLA:',m)
PLAN="()=>{var X=dineroPlan(calc(PER[S.p]));return {N:X.N,O:X.O,M:X.M,P:X.P,Q:X.Q,U:X.U,ex:X.exceso,pasos:X.pasos.length,mal:X.pasos.filter(p=>p.imp>({[X.nomN]:X.N,[X.ocioN]:X.O,Efectivo:X.E})[p.de]+0.005).length}}"
with sync_playwright() as p:
    b=p.chromium.launch()
    for (w,h,nom,tema) in [(393,852,'iphone','dark'),(1440,900,'mac','light')]:
        urllib.request.urlopen(urllib.request.Request(URL+'reset',method='POST')).read()
        c=b.new_context(viewport={'width':w,'height':h},is_mobile=w<600,has_touch=w<600); c.add_init_script("sessionStorage.setItem('tk','prueba');localStorage.setItem('tema','%s')"%tema)
        g=c.new_page(); errs=[]; g.on('pageerror',lambda e:errs.append(str(e)))
        g.goto(URL); g.wait_for_function("window.D && document.querySelector('#app').innerText.length>200",timeout=20000); g.wait_for_timeout(600)
        g.evaluate("()=>{S.tab='sobres';render();}"); g.wait_for_timeout(300)
        x=g.evaluate(PLAN); print(nom,x)
        suma=g.evaluate("()=>Math.round(D.movs.filter(m=>/colch/i.test(m.cat)).reduce((a,m)=>a+(m.tipo==='Gasto'?-1:1)*m.imp,0)*100)/100")
        ok(x['M']==suma or abs(x['U'])<0.005, f'{nom}: el colchón es lo que queda de él ({suma}) o el resto del mes anterior')
        ok(x['mal']==0, f'{nom}: ningún paso saca más de lo que hay en la cuenta')
        t=g.inner_text('#app'); ok('sin apuntar' not in t and 'por apuntar' not in t, f'{nom}: no dice que falten apuntes')
        ok((x['ex']>=.5)==('más de lo que has cobrado' in t), f'{nom}: avisa si los presupuestos superan lo cobrado')
        g.locator('.dinero').first.screenshot(path=f'{OUT}/col_{nom}.png')
        # editar para que cuadre
        g.locator('[data-colchon]').click(); g.wait_for_timeout(250)
        ok(float(g.evaluate("getComputedStyle(document.querySelector('#cl_imp')).fontSize").replace('px',''))>=16, f'{nom}: sin zoom')
        if g.locator('#cl_cuadra').count(): g.click('#cl_cuadra')
        else:                                   # ya cuadra: se cambia a otro importe, se comprueba y se vuelve a dejar
            g.fill('#cl_imp','7,25'); g.click('#cl_ok'); g.wait_for_function("!S.modal&&!S.cargando",timeout=15000)
            ok(g.evaluate(PLAN)['M']==7.25, f'{nom}: guarda el importe a mano'); g.locator('[data-colchon]').click(); g.wait_for_timeout(250); g.click('#cl_cuadra')
        g.screenshot(path=f'{OUT}/colm_{nom}.png')
        g.click('#cl_ok'); g.wait_for_function("!S.modal&&!S.cargando",timeout=15000)
        y=g.evaluate(PLAN); ok(abs(y['U'])<0.005 and y['N']==x['N'], f"{nom}: cuadra exacto y la Nómina no cambia ({y['M']}, {y['U']})")
        g.reload(); g.wait_for_function("window.D && document.querySelector('#app').innerText.length>200",timeout=20000); g.evaluate("()=>{S.tab='sobres';render();}")
        ok(g.evaluate(PLAN)['M']==y['M'], f'{nom}: se guarda')
        # un gasto del colchón después: baja la cuenta y el colchón, y sigue cuadrando
        g.evaluate("()=>new Promise(r=>google.script.run.withSuccessHandler(q=>{preparar(q.d);render();r();}).guardarMovimientos(S.token,[{f:hoy,tipo:'Gasto',cat:D.cats.filter(c=>/colch/i.test(c.n))[0].n,cta:aj('nomina_cuenta',''),imp:2,per:'Raúl',nota:'prueba'}]))")
        z=g.evaluate(PLAN); ok(round(y['N']-z['N'],2)==2 and round(y['M']-z['M'],2)==2 and abs(z['U'])<0.005, f'{nom}: gastar del colchón no descuadra')
        g.locator('[data-colchon]').click(); g.fill('#cl_imp','abc'); g.click('#cl_ok'); g.wait_for_timeout(200); ok(g.evaluate("S.modal")=='colchon', f'{nom}: no acepta un importe malo'); g.evaluate("()=>{S.modal=null;render();}")
        ok(g.evaluate('document.documentElement.scrollWidth<=innerWidth'), f'{nom}: sin desplazamiento lateral'); ok(not errs, f'{nom}: sin errores JS {errs[:2]}'); c.close()
    b.close()
print(f'{bien} bien, {len(fallos)} mal'); sys.exit(1 if fallos else 0)
