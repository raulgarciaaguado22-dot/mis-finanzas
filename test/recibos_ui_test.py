"""Recibos de la casa en pantalla: lista del mes, quién falta, botón «cobrado», tarjeta de Inicio y avisos.
HOY=2027-01-19 node test/servidor_prueba.js /ruta/datos & python3 test/recibos_ui_test.py [carpeta_capturas]"""
import sys, os, urllib.request
from playwright.sync_api import sync_playwright
URL = 'http://localhost:8765/'; OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/capturas'; os.makedirs(OUT, exist_ok=True)
fallos, bien = [], 0
def ok(c, m):
    global bien
    if c: bien += 1
    else: fallos.append(m); print('FALLA:', m)
SALDO = "Math.round(D.saldos.filter(s=>s.n==='Cuenta NoCuenta ING Conjunta')[0].imp*100)"
with sync_playwright() as p:
    b = p.chromium.launch()
    for (w, h, nom, tema) in [(393, 852, 'iphone', 'dark'), (820, 1180, 'ipad', 'light'), (1280, 720, 'portatil', 'dark'), (1440, 900, 'mac', 'light'), (2560, 1263, 'monitor', 'dark')]:
        urllib.request.urlopen(urllib.request.Request(URL + 'reset', method='POST')).read()
        ctx = b.new_context(viewport={'width': w, 'height': h}, is_mobile=w < 600, has_touch=w < 600)
        ctx.add_init_script("sessionStorage.setItem('tk','prueba');localStorage.setItem('tema','%s');" % tema)
        pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(URL); pg.wait_for_function("window.D && document.querySelector('#app').innerText.length > 200", timeout=20000); pg.wait_for_timeout(900)
        t = pg.inner_text('#app')
        ok('se cobra hoy' in t and 'Falta Raúl por aportar' in t and 'Falta Paula por aportar' in t, f'{nom}: Inicio avisa del recibo de hoy y de quién falta')
        ok(pg.evaluate('document.documentElement.scrollWidth <= innerWidth'), f'{nom}: Inicio sin desplazamiento lateral')
        if nom in ('iphone', 'mac'): pg.screenshot(path=f'{OUT}/rec_inicio_{nom}.png')
        pg.evaluate("()=>{ S.tab='casa'; render(); }"); pg.wait_for_timeout(300)
        luz = pg.locator('.env[data-fijo]', has=pg.locator('b', has_text='Luz'))
        tl = luz.inner_text().replace('\xa0', ' ')
        ok('se cobra hoy' in tl and pg.evaluate("()=>{ var x=recibosCasa(S.cm).filter(x=>/luz/i.test(x.n))[0]; return 'Falta por aportar: Raúl '+eur(x.debeR)+' y Paula '+eur(x.debeP); }").replace('\xa0', ' ') in tl, f'{nom}: la luz dice quién falta')
        pg.evaluate("()=>{ [...document.querySelectorAll('h1')].filter(x=>/^Recibos/.test(x.textContent))[0].scrollIntoView(); }")
        pg.screenshot(path=f'{OUT}/rec_casa_{nom}.png')
        s0 = pg.evaluate(SALDO)
        luz.locator('[data-cobro]').click(); pg.wait_for_timeout(300)
        ok(pg.input_value('#co_imp') == pg.evaluate("()=>recibosCasa(S.cm).filter(x=>/luz/i.test(x.n))[0].imp.toFixed(2).replace('.',',')") and pg.input_value('#co_f') == '2027-01-19', f'{nom}: propone importe y día')
        ok(float(pg.evaluate("getComputedStyle(document.querySelector('#co_imp')).fontSize").replace('px', '')) >= 16, f'{nom}: sin zoom al tocar el importe')
        if nom in ('iphone', 'mac'): pg.screenshot(path=f'{OUT}/rec_modal_{nom}.png')
        pg.fill('#co_imp', '41,37'); pg.click('#co_ok'); pg.wait_for_function("!S.modal && !S.cargando", timeout=15000); pg.wait_for_timeout(200)
        ok('cobrado el 19 ene' in luz.inner_text() and '41,37' in luz.inner_text() and luz.locator('[data-cobro]').count() == 0, f'{nom}: queda cobrado y sin botón')
        ok(s0 - pg.evaluate(SALDO) == 4137, f'{nom}: la cuenta baja 41,37 € exactos')
        ok(pg.evaluate("()=>Math.round((casaDesglose().reduce((s,x)=>s+x.disp,0)-casaCuentas().saldo)*100)") == 0, f'{nom}: el desglose sigue sumando el saldo')
        luz.locator('[data-mov]').click(); pg.wait_for_timeout(250); ok(pg.evaluate("S.modal") == 'editMov', f'{nom}: el cobro se puede corregir'); pg.evaluate("()=>{S.modal=null;render();}")
        ok('Avisos de recibos' not in pg.inner_text('#app'), f'{nom}: los avisos no salen en Casa')
        pg.evaluate("()=>{S.modal='cuenta';render();}"); pg.wait_for_timeout(300)
        ok('Avisos de recibos' in pg.inner_text('.sheet') and pg.locator('.sheet #av_activar').count() == 1, f'{nom}: los avisos están en el menú de tres puntos')
        if nom == 'iphone': pg.screenshot(path=f'{OUT}/rec_menu.png')
        pg.evaluate("()=>{S.modal=null;render();}")
        for k in (-1, -1, 1, 1, 1): pg.evaluate("k=>document.querySelector('[data-cm=\"'+k+'\"]').click()", k)
        ok('recibos de febrero 2027' in pg.inner_text('#app').lower() and pg.evaluate("document.querySelectorAll('[data-cobro]').length") == 0, f'{nom}: en un mes futuro no se puede marcar')
        ok(pg.evaluate('document.documentElement.scrollWidth <= innerWidth'), f'{nom}: Casa sin desplazamiento lateral')
        pg.evaluate("()=>{ S.tab='inicio'; render(); }"); pg.wait_for_timeout(200); ok('se cobra hoy' not in pg.inner_text('#app'), f'{nom}: ya cobrado, desaparece de Inicio')
        ok(not errs, f'{nom}: sin errores JS {errs[:2]}'); ctx.close()
    # Al tocar el aviso se abre Casa
    ctx = b.new_context(viewport={'width': 393, 'height': 852}); ctx.add_init_script("sessionStorage.setItem('tk','prueba')"); pg = ctx.new_page()
    pg.goto(URL + '?ver=casa'); pg.wait_for_function("window.D && document.querySelector('#app').innerText.length > 200", timeout=20000); ok(pg.evaluate('S.tab') == 'casa', 'al tocar el aviso se abre Casa')
    b.close()
print(f'{bien} bien, {len(fallos)} mal'); sys.exit(1 if fallos else 0)
