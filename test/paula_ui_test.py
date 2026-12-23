"""App de Paula en pantalla. APP=paula HOY=2026-12-22 node test/servidor_prueba.js /ruta/datos_paula 8766  y  python3 test/paula_ui_test.py [capturas]"""
import sys, os, json, urllib.request
from playwright.sync_api import sync_playwright
URL='http://localhost:8766/'; OUT=sys.argv[1] if len(sys.argv)>1 else '/tmp/cap_paula'; os.makedirs(OUT,exist_ok=True)
fallos=[]; bien=0
def ok(c,m):
    global bien
    if c: bien+=1
    else: fallos.append(m); print('FALLA:',m)
def reset(): urllib.request.urlopen(urllib.request.Request(URL+'reset',method='POST')).read()
def abrir(b,w,h,tema,ses=True):
    c=b.new_context(viewport={'width':w,'height':h},is_mobile=w<600,has_touch=w<600)
    c.add_init_script(("sessionStorage.setItem('pau_tk','x');" if ses else "localStorage.setItem('pau_alta','1');")+"localStorage.setItem('pau_tema','%s');"%tema)
    p=c.new_page(); er=[]; p.on('pageerror',lambda e:er.append(str(e))); p.on('dialog',lambda d:d.accept('3000') if d.type=='prompt' else d.accept())
    p.on('console',lambda m:m.type=='error' and er.append(m.text)); p.goto(URL)
    p.wait_for_timeout(2500); return c,p,er
def tab(p,t): p.evaluate("t=>{S.tab=t;S.modal=null;render();scrollTo(0,0)}",t); p.wait_for_timeout(200)
with sync_playwright() as pw:
    b=pw.chromium.launch()
    for w,h,n in [(393,852,'iphone'),(1440,900,'mac'),(820,1180,'ipad'),(1280,720,'portatil')]:
        for tema in ['dark','light']:
            reset(); c,p,er=abrir(b,w,h,tema)
            for lleno in (0,1):
                if lleno:
                    p.evaluate("""()=>{ google.script.run.withSuccessHandler(r=>{window.__r=r;preparar(r.d);render()}).guardarMovimientos(S.token,[
                      {f:hoy,tipo:'Ingreso',cat:'Ingreso 1 (Trabajo) 🤑',cta:'Cuenta Nomina ING',imp:1500,nota:'Nómina'},{f:hoy,tipo:'Gasto',cat:'Gastos Casa 🏠',cta:'Cuenta Nomina ING',imp:600,nota:'Casa'},
                      {f:hoy,tipo:'Gasto',cat:'Ocio Personal 💲',cta:'Cuenta NoCuenta ING',imp:20,nota:'Cena'},{f:hoy,tipo:'Ahorro',cat:'Fondo Emergencia',cta:'Trade Republic',imp:100,nota:'Fondo'}]) }"""); p.wait_for_timeout(700)
                for t in ['inicio','sobres','ahorro','anual','patrimonio','movs']:
                    tab(p,t); tx=p.inner_text('#app')
                    ok(p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),f'{n} {t} lateral')
                    ok('NaN' not in tx and 'undefined' not in tx and 'Infinity' not in tx,f'{n} {t} cifras rotas')
                    ok('Paula te' not in tx and 'libro de la casa' not in tx.lower() and 'conjunta' not in tx.lower(),f'{n} {t} textos de Raúl')
                    if n in('iphone','mac') and (tema=='dark' or t=='inicio'): p.screenshot(path=f'{OUT}/{n}-{tema}-{lleno}-{t}.png',full_page=n=='iphone')
            ok(p.locator('[data-tab="casa"]').count()==0,n+' sale Casa'); ok(er==[],n+' JS '+str(er[:3])); c.close()
    # todos los diálogos y los flujos
    reset(); c,p,er=abrir(b,393,852,'dark'); ok('Hola, Paula' in p.inner_text('#app'),'primeros pasos'); 
    p.click('[data-tab="patrimonio"] >> nth=0'); p.wait_for_timeout(200); p.locator('[data-saldo="Cuenta Nomina ING"]').click(); p.fill('#s_imp','123,45'); p.click('#guardarS'); p.wait_for_timeout(900)
    ok(p.evaluate("saldoDe('Cuenta Nomina ING').imp")==123.45,'poner saldo'); ok('Descuadre' not in p.inner_text('#app'),'sin descuadre al empezar')
    tab(p,'inicio'); ok('✅ 1' in p.inner_text('#app'),'paso 1 marcado')
    p.evaluate("S.tab='sobres';S.nc=null;S.modal='nuevoSobre';render()"); p.select_option('#n_cat','Gastos Casa 🏠'); p.fill('#n_p','600'); p.click('#crearS'); p.wait_for_timeout(900)
    ok(p.evaluate("calc(PER[S.p]).cat['Gastos Casa 🏠'].pres")==600,'presupuesto desde la app'); tab(p,'inicio'); ok('✅ 2' in p.inner_text('#app'),'paso 2 marcado')
    for q,v in [('Cuenta NoCuenta ING',100),('Trade Republic',300)]: p.evaluate("([q,v])=>{google.script.run.withSuccessHandler(r=>{preparar(r.d);render()}).guardarSaldo(S.token,q,v,hoy)}",[q,v]); p.wait_for_timeout(500)
    p.evaluate("abrirAsistente(false)"); p.wait_for_timeout(200); p.screenshot(path=OUT+'/asis.png'); p.fill('#as_txt','me han pagado la nómina 1500 y cena 20'); p.click('#as_go'); p.wait_for_timeout(700)
    p.screenshot(path=OUT+'/asisOk.png'); ok('🏡 Casa' not in p.inner_text('.sheet'),'selector de casa'); p.click('#as_ok'); p.wait_for_timeout(1500)
    ok(p.evaluate("D.movs.length")==2 and p.evaluate("D.movs.every(m=>m.per==='Paula')"),'asistente guarda'); 
    p.evaluate("S.tab='inicio';S.modal='add';S.nuevo={tipo:'Gasto',f:hoy};render()"); p.wait_for_timeout(200); p.screenshot(path=OUT+'/add.png'); ok(p.locator('[data-libro]').count()==0,'botón de casa'); p.fill('#f_imp','5'); p.click('#guardar'); p.wait_for_timeout(1200)
    ok(p.evaluate("D.movs.length")==3,'alta manual')
    p.evaluate("S.modal=null;abrirEdicion('m'+D.movs.filter(m=>m.imp===5)[0].fila)"); p.wait_for_timeout(200); p.fill('#em_imp','7') if p.locator('#em_imp').count() else ok(False,'sin #em_imp'); p.click('#em_ok'); p.wait_for_timeout(1200); ok(p.evaluate("D.movs.some(m=>m.imp===7)"),'editar')
    tab(p,'ahorro'); p.click('text=Cambiar el objetivo'); p.wait_for_timeout(900); ok(p.evaluate("D.fnd.objetivo")==3000,'objetivo del fondo')
    ok(p.evaluate("hipoteca().pagadas")==2 and abs(p.evaluate("hipoteca().saldo")-298407.83)<0.02,'hipoteca: '+str(p.evaluate("[hipoteca().pagadas,hipoteca().saldo,hipoteca().pagado]")))
    n0=p.evaluate("patrimonio().neto"); tab(p,'patrimonio'); tx=p.inner_text('#app'); ok('1.224,15' in tx and '5.700,00' in tx,'deudas con Raúl y papá')
    ok(abs(p.evaluate("patrimonio().otras")-6924.15)<0.005,'suman 6.924,15')
    for c2 in ['Préstamo Raúl 💶','Préstamo Papá 💶']:
        p.evaluate("c=>{google.script.run.withSuccessHandler(r=>{preparar(r.d);render()}).guardarMovimientos(S.token,[{f:hoy,tipo:'Gasto',cat:c,cta:'Cuenta Nomina ING',imp:200,nota:'cuota'}])}",c2); p.wait_for_timeout(700)
    tx=p.inner_text('#app'); ok('1.024,15' in tx and '5.500,00' in tx,'bajan al pagar'); ok(abs(p.evaluate("patrimonio().neto")-n0)<0.005,'pagar una cuota no cambia el patrimonio neto'); p.screenshot(path=OUT+'/deudas.png',full_page=True)
    for m in ['cuenta','guia','seguridad','siriAp','applepay']:
        p.evaluate("m=>{S.modal=m;render()}",m); p.wait_for_timeout(150); tx=p.inner_text('#app'); ok('undefined' not in tx,m); p.screenshot(path=f'{OUT}/m-{m}.png')
    p.evaluate("S.modal=null;render();agAbrir()"); p.wait_for_timeout(900); p.screenshot(path=OUT+'/agente.png')
    ok(er==[],'flujos JS '+str(er[:4])); c.close()
    for w,h,n in [(393,852,'iphone'),(1440,900,'mac')]:
        c,p,er=abrir(b,w,h,'dark',False); p.screenshot(path=f'{OUT}/{n}-login.png'); ok('Finanzas de Paula' in p.inner_text('body'),'login'); ok(er==[],'login JS'+str(er)); c.close()
    b.close()
print(bien,'superadas,',len(fallos),'fallidas'); sys.exit(bool(fallos))
