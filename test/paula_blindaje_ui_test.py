"""Blindaje en pantalla, con una copia de sus datos. APP=paula HOY=AAAA-MM-DD node test/servidor_prueba.js /ruta/datos 8766  y  python3 test/paula_blindaje_ui_test.py"""
import os, urllib.request
from playwright.sync_api import sync_playwright
URL='http://localhost:8766/'; OUT='/tmp/cap_paula'; os.makedirs(OUT,exist_ok=True); fallos=[]; bien=0
def ok(c,m):
    global bien
    if c: bien+=1
    else: fallos.append(m); print('FALLA:',m)
def reset(): urllib.request.urlopen(urllib.request.Request(URL+'reset',method='POST')).read()
with sync_playwright() as pw:
    b=pw.chromium.launch()
    for w,h,n,tema in [(393,852,'iphone','dark'),(1440,900,'mac','light')]:
        reset(); c=b.new_context(viewport={'width':w,'height':h},is_mobile=w<600,has_touch=w<600); c.add_init_script("sessionStorage.setItem('pau_tk','x');localStorage.setItem('pau_tema','%s')"%tema)
        p=c.new_page(); er=[]; dl=[]; p.on('pageerror',lambda e:er.append(str(e)))
        def dia(d): dl.append(d.message); d.accept('no me cuadra' if d.type=='prompt' else None) if d.type=='prompt' else d.accept()
        p.on('dialog',dia); p.goto(URL); p.wait_for_timeout(2500)
        sal=lambda q: p.evaluate("q=>saldoDe(q).imp",q); N=lambda: p.evaluate("D.movs.length"); nom,oc,nar='Cuenta Nomina ING','Cuenta NoCuenta ING','Cuenta Naranja ING'
        lat=lambda: p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        p.screenshot(path=f'{OUT}/b-{n}-inicio.png',full_page=True); ok(lat(),n+' lateral')
        # pagos del mes en un toque
        p.evaluate("abrirAsistente(false)"); p.wait_for_timeout(300); p.screenshot(path=f'{OUT}/b-{n}-asis.png'); L=p.evaluate("S.pagos.map(x=>[x.cat,x.imp,x.cta,x.tipo])"); print(L); ok(len(L)>0,'propone pagos')
        s0=sal(nom); x=L[[i for i,q in enumerate(L) if 'Coche' in q[0] and q[3]=='Gasto'][0]]; p.locator('[data-bl="pago"]',has_text='Finanzación').click(); p.wait_for_timeout(300); p.screenshot(path=f'{OUT}/b-{n}-pago.png'); p.click('#as_ok'); p.wait_for_timeout(1500)
        ok(abs(sal(nom)-(s0-x[1]))<.005,'pago confirmado: baja la Nómina'); p.evaluate("S.modal=null;abrirAsistente(false)"); p.wait_for_timeout(200); ok(p.locator('[data-bl="pago"]',has_text='Finanzación').count()==0,'ya no lo propone')
        # reenvío: no se repite
        n0=N(); p.evaluate("S.modal=null;render();FALLIDOS=[{fn:'apuntar',args:[[{libro:'personal',f:hoy,tipo:'Gasto',cat:D.ocioCat,cta:'Cuenta NoCuenta ING',imp:3.21,nota:'dos veces'}],'riddeprueba01'],txt:'a'},{fn:'apuntar',args:[[{libro:'personal',f:hoy,tipo:'Gasto',cat:D.ocioCat,cta:'Cuenta NoCuenta ING',imp:3.21,nota:'dos veces'}],'riddeprueba01'],txt:'b'}];reintentarFallidos()"); p.wait_for_timeout(2500); ok(N()==n0+1,f'reenviar no duplica {n0}->{N()}')
        # imposible dejar en negativo
        n0=N(); dl.clear(); p.evaluate("S.modal='add';S.nuevo={tipo:'Gasto',f:hoy,cta:'Cuenta NoCuenta ING',cat:D.ocioCat};render()"); p.fill('#f_imp','9000'); p.click('#guardar'); p.wait_for_timeout(900); ok(N()==n0 and any('no llega' in q for q in dl),'negativo parado '+str(dl)); 
        dl.clear(); p.fill('#f_imp','5'); p.fill('#f_fecha','2026-10-02'); p.click('#guardar'); p.wait_for_timeout(600); ok(N()==n0 and any('cerrado' in q for q in dl),'mes cerrado parado'); dl.clear(); p.fill('#f_fecha','2027-06-01'); p.click('#guardar'); p.wait_for_timeout(600); ok(N()==n0 and any('no ha llegado' in q for q in dl),'futuro parado')
        # el error de ayer: un gasto en otra cuenta. La app lo encuentra y lo arregla
        p.evaluate("S.modal=null;google.script.run.withSuccessHandler(r=>{preparar(r.d);render()}).guardarMovimientos(S.token,[{f:hoy,tipo:'Gasto',cat:'Gasolina ⛽️',cta:'Cuenta Naranja ING',imp:37.45,nota:'Repsol'}])"); p.wait_for_timeout(1200)
        s0=sal(nom); na=sal(nar); p.evaluate("v=>guardarSaldoBanco('Cuenta Nomina ING',v,hoy,false)",round(s0-37.45,2)); p.wait_for_timeout(1300); p.evaluate("S.tab='inicio';render();scrollTo(0,0)"); p.wait_for_timeout(200); p.screenshot(path=f'{OUT}/b-{n}-descuadre.png',full_page=n=='iphone'); tx=p.inner_text('#app')
        ok('esto lo explica todo' in tx and 'El banco tiene razón' not in tx,'encuentra la cuenta equivocada'); p.locator('[data-bl="mover"]').first.click(); p.wait_for_timeout(1500); ok(abs(sal(nom)-(s0-37.45))<.005 and abs(sal(nar)-(na+37.45))<.005,'lo pasa a su cuenta'); ok('Descuadre' not in p.inner_text('#app'),'descuadre resuelto solo')
        # un gasto olvidado
        s0=sal(nom); p.evaluate("v=>guardarSaldoBanco('Cuenta Nomina ING',v,hoy,false)",round(s0-7.77,2)); p.wait_for_timeout(1300); p.locator('[data-bl="ayuda"]').first.click(); p.wait_for_timeout(700); p.locator('[data-bl="falta"]').click(); p.wait_for_timeout(300); ok(p.input_value('#f_imp')=='7,77' and p.input_value('#f_cta')==nom,'gasto olvidado ya relleno'); p.click('#guardar'); p.wait_for_timeout(1500); ok('Descuadre' not in p.inner_text('#app') and abs(sal(nom)-(s0-7.77))<.005,'gasto olvidado cuadra')
        # Apple Pay por confirmar
        p.evaluate("google.script.run.withSuccessHandler(r=>{preparar(r.d);render()}).guardarMovimientos(S.token,[{f:hoy,tipo:'Gasto',cat:D.ocioCat,cta:'Cuenta NoCuenta ING',imp:4.5,nota:'Cafetería Sol 📲 (revisar)'}])"); p.wait_for_timeout(1200)
        if n=='mac': p.click('#wl_ver'); p.wait_for_timeout(200)
        p.screenshot(path=f'{OUT}/b-{n}-pay.png'); p.locator('[data-bl="wok"]').first.click(); p.wait_for_timeout(1500); ok(p.evaluate("walletRevisar().length")==0,'pago confirmado en un toque')
        # todo sigue cuadrando: Nómina + NoCuenta + efectivo repartido al céntimo
        ok(p.evaluate("Math.abs(dineroPlan(calc(PER[S.p])).U)<0.01"),'todo repartido: '+str(p.evaluate("dineroPlan(calc(PER[S.p])).U")))
        p.evaluate("S.modal=null;S.tab='ahorro';render();scrollTo(0,0)"); p.wait_for_timeout(200); p.screenshot(path=f'{OUT}/b-{n}-ahorro.png'); ok('Aún puedes ahorrar' in p.inner_text('#app') and lat(),'ahorro')
        # presupuesto imposible
        dl.clear(); p.on('dialog',lambda d:None); p.evaluate("window.confirm=t=>{window.__c=t;return false};S.tab='sobres';render();cambiarPresupuesto('Vacaciones',5000,null,true)"); p.wait_for_timeout(300); ok('no te queda ocio' in (p.evaluate("window.__c")or'') and p.evaluate("calc(PER[S.p]).resto")>-.01,'presupuesto de más avisado')
        p.evaluate("S.modal='cuenta';render()"); p.wait_for_timeout(200); p.screenshot(path=f'{OUT}/b-{n}-cuenta.png'); ok('Pedir ayuda a Raúl' in p.inner_text('.sheet'),'botón de ayuda')
        p.evaluate("S.modal=null;S.gestor=true;S.tab='inicio';render()"); ok('como gestor' in p.inner_text('#app'),'banda de gestor'); ok(er==[],'JS '+str(er[:3])); c.close()
    c=b.new_context(viewport={'width':393,'height':852}); p=c.new_page(); p.goto(URL+'?gestor'); p.wait_for_timeout(1200); p.screenshot(path=OUT+'/b-gestor.png'); ok('Hola, Raúl' in p.inner_text('body'),'alta de gestor'); c.close(); b.close()
print(f'{bien} superadas, {len(fallos)} fallidas'); raise SystemExit(bool(fallos))
