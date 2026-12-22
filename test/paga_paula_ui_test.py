"""«Repuesto» → quién pone el dinero. HOY=2026-12-22 node test/servidor_prueba.js /ruta/datos & python3 test/paga_paula_ui_test.py [carpeta]"""
import sys,os,urllib.request
from playwright.sync_api import sync_playwright
URL='http://localhost:8765/'; OUT=sys.argv[1] if len(sys.argv)>1 else '/tmp/capturas'; os.makedirs(OUT,exist_ok=True); fallos,bien=[],0
def ok(c,m):
    global bien
    if c: bien+=1
    else: fallos.append(m); print('FALLA:',m)
with sync_playwright() as p:
    b=p.chromium.launch()
    for w,h,nom,tema in [(393,852,'iphone','dark'),(1440,900,'mac','light')]:
        urllib.request.urlopen(urllib.request.Request(URL+'reset',method='POST')).read()
        c=b.new_context(viewport={'width':w,'height':h},is_mobile=w<600,has_touch=w<600); c.add_init_script("sessionStorage.setItem('tk','prueba');localStorage.setItem('tema','%s')"%tema)
        g=c.new_page(); errs=[]; g.on('pageerror',lambda e:errs.append(str(e))); g.on('dialog',lambda d:d.accept())
        g.goto(URL); g.wait_for_function("window.D && document.querySelector('#app').innerText.length>200",timeout=20000); g.wait_for_timeout(1800)
        E="(()=>{var R=calc(PER[perIdx(hoy)]);return [R.resto,R.ocio,R.nomina,saldoDe(aj('nomina_cuenta','')).imp].map(v=>Math.round(v*100)/100)})()"; T="saldoDe('Trade Republic').imp"
        a=g.evaluate(E); t0=g.evaluate(T); d=g.evaluate("deudasAh().abiertas[0]"); g.evaluate("()=>{S.tab='ahorro';render();}"); g.locator(f'[data-repon="{d["fila"]}"]').click(); g.wait_for_timeout(300)
        ok(g.locator('[data-repq]').count()==2,f'{nom}: pregunta quién pone el dinero')
        g.fill('#rp_imp','10'); g.locator('[data-repq="yo"]').click(); ok('Sale de tu Nómina' in g.inner_text('#rp_txt') and g.input_value('#rp_imp')=='10',f'{nom}: «yo» explica de dónde sale')
        g.locator('[data-repq="paula"]').click(); ok('No toca tu presupuesto' in g.inner_text('#rp_txt') and g.input_value('#rp_imp')=='10',f'{nom}: «Paula» lo explica y no pierde el importe'); g.screenshot(path=f'{OUT}/repon_{nom}.png')
        g.click('#rp_ok'); g.wait_for_function("!S.modal",timeout=9000); g.wait_for_timeout(500)
        ok(g.evaluate(E)==a and round(g.evaluate(T)-t0,2)==10 and round(d['pend']-g.evaluate("n=>deudasAh().L.filter(x=>x.fila===n)[0].pend",d['fila']),2)==10,f'{nom}: el mes no cambia, Trade Republic sube 10 y la deuda baja 10')
        ok(g.evaluate("document.documentElement.scrollWidth<=innerWidth") and not errs,f'{nom}: sin errores {errs[:1]}')
print(f'{bien} bien, {len(fallos)} mal'); sys.exit(1 if fallos else 0)
