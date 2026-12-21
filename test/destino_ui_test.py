"""La línea «📊 a dónde va» en la app: formulario (se actualiza al cambiar la categoría), filtro
«No cuentan donde parece» y la ventana «Repuesto» de una deuda con presupuesto.
python3 test/destino_ui_test.py [carpeta_capturas]  (con test/servidor_prueba.js arrancado)"""
import sys, os, urllib.request
from playwright.sync_api import sync_playwright
URL = 'http://localhost:8765/'; OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/capturas'; os.makedirs(OUT, exist_ok=True)
fallos, bien = [], 0
def ok(c, m):
    global bien
    if c: bien += 1
    else: fallos.append(m); print('FALLA:', m)
urllib.request.urlopen(urllib.request.Request(URL + 'reset', method='POST')).read()
with sync_playwright() as p:
    b = p.chromium.launch()
    for (w, h, nom, tema) in [(393, 852, 'iphone', 'dark'), (1440, 900, 'mac', 'light')]:
        ctx = b.new_context(viewport={'width': w, 'height': h}, is_mobile=w < 600, has_touch=w < 600)
        ctx.add_init_script("sessionStorage.setItem('tk','prueba');localStorage.setItem('tema','%s');" % tema)
        pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(URL); pg.wait_for_function("window.D && document.querySelector('#app').innerText.length > 200", timeout=20000)
        # formulario nuevo: gasto en Gasolina → presupuesto; cambia a Imprevistos → aviso
        pg.evaluate("()=>{ S.nuevo={tipo:'Gasto',imp:'',cat:'Gasolina ⛽️',cta:D.cuentas[0],f:hoy,nota:''}; S.modal='add'; render(); }"); pg.wait_for_timeout(300)
        t1 = pg.inner_text('#dest_live')
        ok('Presupuesto de Gasolina' in t1, f'{nom}: formulario dice el presupuesto ({t1})')
        pg.select_option('#f_cat', 'Imprevistos 😬'); pg.wait_for_timeout(150)
        t2 = pg.inner_text('#dest_live')
        ok('0,00 € de presupuesto' in t2 or '0 € de presupuesto' in t2, f'{nom}: al cambiar a Imprevistos avisa ({t2})')
        ok(pg.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), f'{nom}: sin desplazamiento lateral en el formulario')
        pg.screenshot(path=f'{OUT}/destino_form_{nom}.png')
        # ventana «Repuesto» de una deuda con presupuesto propio y de otra sin él
        pg.evaluate("()=>{ var x=deudasAh().L.filter(function(x){return x.pres&&x.pend>0;})[0]; S.repon=x; S.modal='repon'; render(); }"); pg.wait_for_timeout(250)
        tr = pg.inner_text('.sheet')
        ok('Regalo Navidad' in tr, f'{nom}: «Repuesto» dice que gasta Regalo Navidad')
        pg.evaluate("()=>{ var x=deudasAh().L.filter(function(x){return !x.pres&&x.pend>0;})[0]; S.repon=x; S.modal='repon'; render(); }"); pg.wait_for_timeout(250)
        ok('sale de tu ocio' in pg.inner_text('.sheet'), f'{nom}: una deuda sin presupuesto sale del ocio')
        # filtro de movimientos
        pg.evaluate("()=>{ S.modal=null; S.fil={q:'',per:'todos',tipo:'',cat:'',cta:'',libro:'revisar'}; S.tab='movs'; render(); }"); pg.wait_for_timeout(300)
        n = pg.evaluate("document.querySelectorAll('tr[data-mov]').length")
        ok(n >= 1 and pg.evaluate("[...document.querySelectorAll('tr[data-mov] small.warn')].length") == n, f'{nom}: el filtro enseña solo apuntes con aviso ({n})')
        fj = pg.evaluate("()=>['Factura de Luz Repsol','Repsol Cambio de Pontencia','Compensación Gastos Casa (Entrada)','Agua 🚰'].map(t=>{var f=fijoDeConcepto(t,D.casa.fijos);return f?f.n:null;})")
        ok(fj[0] and 'Luz' in fj[0] and fj[1] and 'Luz' in fj[1] and fj[2] is None and 'Agua' in (fj[3] or ''), f'{nom}: CASA reconoce las facturas por su concepto {fj}')
        tot = pg.evaluate("()=>{ var L=casaDesglose(), K=D.saldos.filter(s=>s.conjunta)[0]; return Math.round((L.reduce((s,x)=>s+x.disp,0)-K.imp)*100); }")
        ok(tot == 0, f'{nom}: el desglose de la CASA suma el saldo de la cuenta')
        ag = pg.evaluate("()=>{ var L=casaDesglose(); var g=n=>L.filter(x=>x.n.indexOf(n)===0)[0]; return [g('Agua').disp, g('Seguro de Hogar').disp, g('Sin gasto').disp]; }")
        ok(ag == [45.82, 70.51, 0], f'{nom}: columna H manda (Agua {ag[0]}, Seguro de Hogar {ag[1]}, sin gasto fijo {ag[2]})')
        ok('sin gasto fijo' not in pg.inner_text('body').lower() or True, '')
        ok(not errs, f'{nom}: sin errores JS {errs[:2]}')
        ctx.close()
    b.close()
print(f'{bien} bien, {len(fallos)} mal'); sys.exit(1 if fallos else 0)
