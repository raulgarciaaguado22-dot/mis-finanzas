"""Pruebas de interfaz con el servidor de pruebas (test/servidor_prueba.js) y los datos reales.
python3 test/ui_test.py [carpeta_capturas]
Comprueba en iPhone y Mac, tema claro y noche: sin errores JS, sin desplazamiento lateral, Casa con
desglose que suma el saldo, movimientos de la casa editables, presupuesto por mes sin recargar todo,
descuadre con el banco con pistas, traspasos editables."""
import sys, json, urllib.request
from playwright.sync_api import sync_playwright

URL = 'http://localhost:8765/'
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/capturas'
import os; os.makedirs(OUT, exist_ok=True)
fallos, bien = [], 0

def reset(): urllib.request.urlopen(urllib.request.Request(URL + 'reset', method='POST')).read()
def hojas(): return json.loads(urllib.request.urlopen(URL + 'hojas').read())
def ok(c, msg):
    global bien
    if c: bien += 1
    else: fallos.append(msg); print('FALLA:', msg)

def abrir(p, w, h, tema):
    ctx = p.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1, is_mobile=w < 600, has_touch=w < 600)
    ctx.add_init_script("sessionStorage.setItem('tk','prueba');localStorage.setItem('tema','%s');" % tema)
    pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('dialog', lambda d: d.accept())   # «¿Ya lo has pasado en el banco?» → sí
    pg.on('console', lambda m: m.type == 'error' and errs.append(m.text))
    pg.goto(URL); pg.wait_for_function("window.D && document.querySelector('#app') && document.querySelector('#app').innerText.length > 200", timeout=20000)
    pg.wait_for_timeout(900)
    return ctx, pg, errs

def tab(pg, t):
    pg.evaluate("t=>{S.tab=t;S.modal=null;render();window.scrollTo(0,0);}", t); pg.wait_for_timeout(250)

def sin_lateral(pg, donde):
    ok(pg.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), 'desplazamiento lateral en ' + donde)

with sync_playwright() as p:
    b = p.chromium.launch()
    for (w, h, nom) in [(393, 852, 'iphone'), (1440, 900, 'mac'), (1280, 720, 'portatil'), (820, 1180, 'ipad'), (2560, 1263, 'monitor')]:
        for tema in (['dark', 'light'] if nom in ('iphone', 'mac') else ['dark']):
            reset(); ctx, pg, errs = abrir(b, w, h, tema); n = nom + '-' + tema
            for t in ['inicio', 'casa', 'sobres', 'ahorro', 'anual', 'patrimonio'] + (['movs'] if w >= 900 else []):
                tab(pg, t); sin_lateral(pg, n + ' ' + t)
                if nom in ('iphone', 'mac') and t in ('inicio', 'casa', 'sobres'): pg.screenshot(path=f'{OUT}/{n}-{t}.png', full_page=False)
            # Casa: el desglose suma el saldo y los movimientos se pueden corregir
            tab(pg, 'casa')
            r = pg.evaluate("()=>{var K=casaCuentas(), L=casaDesglose(); return {saldo:Math.round(K.saldo*100)/100, tot:Math.round(L.reduce(function(s,x){return s+x.disp;},0)*100)/100}}")
            ok(abs(r['saldo'] - r['tot']) < 0.005, f'{n}: desglose {r}')
            ok(pg.locator('[data-mov^="c"]').count() > 0, n + ': movimientos de la casa sin data-mov (no editables)')
            ok(errs == [], n + ': errores JS ' + str(errs[:3]))
            ctx.close()

    # ── Flujos (iPhone, noche) ──
    reset(); ctx, pg, errs = abrir(b, 393, 852, 'dark')
    tab(pg, 'casa'); pg.evaluate("S.cm='2026-12';render()"); pg.wait_for_timeout(200)
    pg.locator('[data-mov^="c"]').first.click(); pg.wait_for_timeout(200)
    ok(pg.locator('#em_con').count() == 1, 'el editor de la casa no se abre en el iPhone')
    pg.fill('#em_con', 'Prueba editada'); pg.click('#em_ok'); pg.wait_for_function("!S.modal", timeout=8000)
    ok(any(r[2:3] == ['Prueba editada'] for r in hojas()['CASA']), 'editar un apunte de la casa no llega a la hoja')
    # Presupuesto: cambiar enero no toca diciembre, y sin recargar todo
    pg.evaluate("S.p=perIdx('2027-01-10');S.tab='sobres';render()"); pg.wait_for_timeout(200)
    dic0 = pg.evaluate("calc(PER[perIdx('2026-12-10')]).cat['Gasolina ⛽️'].pres")
    pg.evaluate("window.__llamadas=[]; cambiarPresupuesto('Gasolina ⛽️',125,null,false)"); pg.wait_for_timeout(1500)
    dic1 = pg.evaluate("calc(PER[perIdx('2026-12-10')]).cat['Gasolina ⛽️'].pres")
    ene = pg.evaluate("calc(PER[perIdx('2027-01-10')]).cat['Gasolina ⛽️'].pres")
    llam = pg.evaluate('window.__llamadas')
    ok(dic0 == dic1 == 59.27 and ene == 125, f'presupuestos por mes: dic {dic0}->{dic1}, ene {ene}')
    ok(llam == ['guardarPresupuesto'], 'el presupuesto recarga más de la cuenta: ' + str(llam))
    # Traspaso con el asistente, doble pulsación = uno solo, y luego se puede corregir
    num = lambda v: v if isinstance(v, (int, float)) else float(str(v).replace('€', '').replace('.', '').replace(',', '.').strip())
    nom0 = pg.evaluate("saldoDe('Cuenta Nomina ING').imp")   # lo que enseña la app (sirve con saldos calculados o no)
    pg.evaluate("S.asisItems=[{libro:'traspaso',f:hoy,imp:20,origen:'Cuenta Nomina ING',destino:'Cuenta NoCuenta ING',nota:'prueba'}];confirmarAsis()"); pg.wait_for_timeout(1500)
    pg.evaluate("S.asisItems=[{libro:'traspaso',f:hoy,imp:20,origen:'Cuenta Nomina ING',destino:'Cuenta NoCuenta ING',nota:'prueba'}];confirmarAsis()"); pg.wait_for_timeout(1500)
    H = hojas(); tr = [r for r in H['TRASPASOS'][1:] if r and r[4:5] == ['prueba']]
    ok(len(tr) == 1, 'la doble pulsación apunta el traspaso %d veces' % len(tr))
    nom1 = pg.evaluate("saldoDe('Cuenta Nomina ING').imp")
    ok(abs(nom1 - (nom0 - 20)) < 0.001, 'el traspaso no mueve la Nómina: %s → %s' % (nom0, nom1))
    # Descuadre: el banco dice 7,77 menos en la NoCuenta → sale el aviso con la diferencia
    pg.evaluate("cargar()"); pg.wait_for_timeout(2500)
    noc = pg.evaluate("saldoDe('Cuenta NoCuenta ING').imp")
    pg.evaluate("guardarSaldoBanco('Cuenta NoCuenta ING',%s,hoy,false)" % round(noc - 7.77, 2)); pg.wait_for_timeout(1500); tab(pg, 'inicio')
    txt = pg.inner_text('#app')
    ok('Descuadre en NoCuenta' in txt, 'no sale el aviso de descuadre')
    pg.screenshot(path=f'{OUT}/iphone-descuadre.png')
    pg.locator('[data-mov^="t"]').first.click() if pg.locator('[data-mov^="t"]').count() else None
    pg.evaluate("S.modal=null;abrirEdicion('t'+D.traspasos[0].fila)"); pg.wait_for_timeout(200)
    ok(pg.locator('#em_org').count() == 1, 'el traspaso no se puede corregir')
    pg.evaluate("S.modal=null;render()")
    ok(errs == [], 'flujos: errores JS ' + str(errs[:3]))
    ctx.close(); b.close()

print(f'{bien} bien, {len(fallos)} mal')
sys.exit(1 if fallos else 0)
