"""Añadir presupuesto a una categoría nueva desde Presupuesto.
HOY=<día> node test/servidor_prueba.js /ruta/datos & python3 test/categoria_ui_test.py [carpeta]"""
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
        g=c.new_page(); errs=[]; g.on('pageerror',lambda e:errs.append(str(e))); g.goto(URL); g.wait_for_function("window.D && document.querySelector('#app').innerText.length>200",timeout=20000)
        g.evaluate("()=>{S.tab='sobres';render();}"); r0=g.evaluate("calc(PER[S.p]).resto")
        g.click('#nuevoSobre'); g.wait_for_timeout(250); ok(g.is_visible('#n_n'),f'{nom}: ofrece crear una nueva')
        ok(float(g.evaluate("getComputedStyle(document.querySelector('#n_n')).fontSize").replace('px',''))>=16,f'{nom}: sin zoom')
        g.click('#crearS'); g.wait_for_timeout(150); ok(g.evaluate('S.modal')=='nuevoSobre',f'{nom}: sin importe no guarda')
        g.fill('#n_n','Gasolina'); g.fill('#n_p','10'); g.click('#crearS'); g.wait_for_function('!S.cargando'); g.wait_for_timeout(150)
        ok('Ya existe' in g.inner_text('#toastFijo') and g.input_value('#n_n')=='Gasolina' and g.is_enabled('#crearS'),f'{nom}: avisa si ya existe y no pierde lo escrito')
        g.fill('#n_n','Gimnasio 💪'); g.fill('#n_p','35,50'); g.screenshot(path=f'{OUT}/cat_{nom}.png'); g.click('#crearS'); g.wait_for_function('!S.modal&&!S.cargando',timeout=15000)
        ok('Gimnasio' in g.inner_text('#app') and abs(r0-g.evaluate("calc(PER[S.p]).resto")-35.5)<0.005,f'{nom}: sale en la tabla y el ocio baja 35,50')
        ok(g.evaluate("(()=>{var X=dineroPlan(calc(PER[S.p]));return Math.abs(X.U)<0.005})()"),f'{nom}: «Tu dinero ahora» sigue cuadrando')
        g.locator('tr[data-edit="Gimnasio 💪"] td').first.click(); g.wait_for_timeout(200); ok(g.evaluate('S.modal')=='edit',f'{nom}: se edita como las demás'); g.fill('#e_p','40'); g.click('#guardarE'); g.wait_for_timeout(600); ok(g.evaluate("calc(PER[S.p]).cat['Gimnasio 💪'].pres")==40,f'{nom}: cambio guardado')
        g.click('#nuevoSobre'); g.select_option('#n_cat','Vacaciones'); g.wait_for_timeout(100); ok(not g.is_visible('#n_n'),f'{nom}: con una existente no pide nombre'); g.fill('#n_p','12'); g.click('#crearS'); g.wait_for_timeout(600); ok(g.evaluate("calc(PER[S.p]).cat['Vacaciones'].pres")==12,f'{nom}: asignar a una existente sigue igual')
        g.evaluate("()=>{S.p--;render();}"); ok('Gimnasio' not in g.inner_text('#app'),f'{nom}: el mes anterior no cambia')
        ok(g.evaluate('document.documentElement.scrollWidth<=innerWidth') and not errs,f'{nom}: sin desplazamiento ni errores {errs[:2]}'); c.close()
    b.close()
print(f'{bien} bien, {len(fallos)} mal'); sys.exit(1 if fallos else 0)
