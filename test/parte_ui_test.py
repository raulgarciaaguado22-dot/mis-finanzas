"""Tu parte de la casa en un solo movimiento (botón y gasto normal).
HOY=2026-12-22 node test/servidor_prueba.js /ruta/datos & python3 test/parte_ui_test.py [carpeta]"""
import sys,os,urllib.request
from playwright.sync_api import sync_playwright
URL='http://localhost:8765/'; OUT=sys.argv[1] if len(sys.argv)>1 else '/tmp/capturas'; os.makedirs(OUT,exist_ok=True); fallos,bien=[],0
def ok(c,m):
    global bien
    if c: bien+=1
    else: fallos.append(m); print('FALLA:',m)
FA="m=>Math.round(recibosCasa(m).reduce((a,x)=>a+x.faR,0)*100)/100"; CJ="D.saldos.filter(s=>/NoCuenta.*Conjunta/.test(s.n))[0].imp"
with sync_playwright() as p:
    b=p.chromium.launch()
    for w,h,nom,tema in [(393,852,'iphone','dark'),(1440,900,'mac','light')]:
        def abrir():
            urllib.request.urlopen(urllib.request.Request(URL+'reset',method='POST')).read()
            c=b.new_context(viewport={'width':w,'height':h},is_mobile=w<600,has_touch=w<600); c.add_init_script("sessionStorage.setItem('tk','prueba');localStorage.setItem('tema','%s')"%tema)
            g=c.new_page(); g.errs=[]; g.dlg=[]; g.on('pageerror',lambda e:g.errs.append(str(e))); g.on('dialog',lambda d:(g.dlg.append(d.message),d.accept()))
            g.goto(URL); g.wait_for_function("window.D && document.querySelector('#app').innerText.length>200",timeout=20000); return g
        g=abrir(); f0=g.evaluate(FA,'2027-01'); c0=g.evaluate(CJ); n0=g.evaluate("D.movs.length")
        ok(g.evaluate("S.cm")=='2027-01',f'{nom}: Casa se abre en enero (diciembre no tiene recibos por cobrar)')
        g.evaluate("()=>{S.tab='casa';render();}"); g.locator('[data-parte^="Raúl"]').scroll_into_view_if_needed(); g.screenshot(path=f'{OUT}/parte_{nom}.png')
        g.locator('[data-parte^="Raúl"]').click(); g.wait_for_timeout(300); g.screenshot(path=f'{OUT}/parte_modal_{nom}.png')
        ok(all(x in g.inner_text('.sheet') for x in ('Enero','HIPOTECA','Imprevistos')),f'{nom}: enseña el reparto')
        g.fill('#pt_imp','785,00'); g.click('#pt_ok'); g.wait_for_function("!S.modal",timeout=9000); g.wait_for_timeout(300)
        ok(g.evaluate(FA,'2027-01')==0 and abs(g.evaluate(CJ)-c0-785)<.005 and g.evaluate("D.movs.length")==n0+1,f'{nom}: un solo gasto y todo repartido')
        ok(g.locator('[data-parte^="Raúl"]').count()==0 and '✓ Raúl' in g.inner_text('#app'),f'{nom}: sale como hecho, sin botón')
        g.screenshot(path=f'{OUT}/parte_hecha_{nom}.png')
        ok(g.evaluate("document.documentElement.scrollWidth<=innerWidth") and not g.errs,f'{nom}: sin desplazamiento ni errores {g.errs}')
        # gasto normal «Gastos Casa»
        g=abrir(); G="D.cats.filter(c=>/^gastos casa/i.test(c.n))[0].n"
        def gasto():
            g.evaluate("()=>{S.nuevo={tipo:'Gasto',imp:'',cat:%s,cta:aj('nomina_cuenta',''),f:hoy,nota:''};S.modal='add';render();}"%G); t=g.inner_text('.sheet'); g.fill('#f_imp','785'); g.click('#guardar'); g.wait_for_timeout(1500); return t
        ok('se reparte solo' in gasto(),f'{nom}: el formulario dice que se reparte solo'); ok(g.evaluate(FA,'2027-01')==0 and g.evaluate(FA,'2027-02')==f0,f'{nom}: apuntar el gasto reparte enero')
        g.dlg.clear(); gasto(); ok(g.dlg and 'mes siguiente' in g.dlg[0] and g.evaluate(FA,'2027-02')==0,f'{nom}: el segundo avisa y cuenta para febrero'); ok(not g.errs,f'{nom}: sin errores {g.errs}')
print(bien,'bien',len(fallos),'fallan'); sys.exit(1 if fallos else 0)
