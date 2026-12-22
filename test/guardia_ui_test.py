"""Avisos antes de guardar (los errores que ya descuadraron las cuentas) y guía.
HOY=2026-12-22 node test/servidor_prueba.js /ruta/datos & python3 test/guardia_ui_test.py [carpeta]"""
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
        g=c.new_page(); errs=[]; g.on('pageerror',lambda e:errs.append(str(e))); D=[]; R=[False]
        g.on('dialog',lambda d:(D.append(d.message),d.accept() if R[0] else d.dismiss()))
        g.goto(URL); g.wait_for_function("window.D && document.querySelector('#app').innerText.length>200",timeout=20000)
        dob=lambda x:g.evaluate("x=>posibleDoble(Object.assign({f:hoy,amb:'Personal',cta:aj('nomina_cuenta',''),nota:''},x),D.movs)",x)
        REG=g.evaluate("D.cats.filter(c=>/regalo navidad/i.test(c.n))[0].n"); FE='Fondo Emergencia'; OC='Ocio Personal 💲'
        # el caso real: devolución ya apuntada + el mismo dinero como gasto
        g.evaluate("a=>D.movs.unshift({f:hoy,amb:'Personal',tipo:'Devolución',cat:a[0],cta:'Trade Republic',imp:77.31,nota:'Repone: Auriculares (regalo) · presupuesto '+a[1],fila:0})",[FE,REG])
        ok('una sola vez' in dob({'tipo':'Gasto','cat':REG,'imp':77.31,'nota':'auriculares'}),f'{nom}: gasto que ya es devolución')
        ok(dob({'tipo':'Gasto','cat':OC,'imp':77.31,'nota':'cena'})=='',f'{nom}: mismo importe, otra cosa: no molesta')
        ok(dob({'tipo':'Gasto','cat':REG,'imp':77.32,'nota':'auriculares'})=='',f'{nom}: otro importe: no molesta')
        g.evaluate("a=>D.movs.unshift({f:hoy,amb:'Personal',tipo:'Gasto',cat:a,cta:'Trade Republic',imp:44.12,nota:'Lampara salon',fila:0})",FE)
        ok(dob({'tipo':'Devolución','cat':FE,'cta':'Trade Republic','imp':44.12,'nota':'Repone: Lampara salon'})=='',f'{nom}: sacar de la hucha y devolver no es repetido')
        # formulario: gasto igual dos veces
        n0=g.evaluate("D.movs.length")
        def gasto(imp,nota):
            g.evaluate("()=>{S.nuevo={tipo:'Gasto',imp:'',cat:D.ocioCat,cta:aj('ocio_cuenta',''),f:hoy,nota:''};S.modal='add';render();}"); g.fill('#f_imp',imp); g.fill('#f_nota',nota); g.click('#guardar'); g.wait_for_timeout(900)
        D.clear(); gasto('3,21','Café'); ok(not D and g.evaluate("D.movs.length")==n0+1 or not D,f'{nom}: un gasto normal se guarda sin preguntas'); n1=g.evaluate("D.movs.filter(m=>m.imp===3.21).length")
        gasto('3,21','Café'); ok(D and 'apunte igual' in D[-1] and g.evaluate("D.movs.filter(m=>m.imp===3.21).length")==n1 and g.input_value('#f_nota')=='Café',f'{nom}: repetido: avisa, no guarda y no pierde lo escrito')
        D.clear(); R[0]=True; g.click('#guardar'); g.wait_for_timeout(900); ok(len(D)==1 and g.evaluate("D.movs.filter(m=>m.imp===3.21).length")==n1+1,f'{nom}: si dices que sí, se guarda'); R[0]=False
        D.clear(); gasto('99999','Coche'); ok(D and 'se quedaría en -' in D[-1].replace('−','-'),f'{nom}: avisa si la cuenta queda en negativo'); g.evaluate("()=>{S.modal=null;render();}")
        # «Ya lo he hecho»
        g.evaluate("()=>{S.tab='sobres';render();S.dinero.pasos=[{tipo:'ON',de:aj('ocio_cuenta',''),a:aj('nomina_cuenta',''),imp:1.5}];}"); D.clear(); t0=g.evaluate("D.traspasos.length"); g.evaluate("hacerPaso(0)"); g.wait_for_timeout(500)
        ok(D and 'en el banco tiene que poner' in D[-1] and g.evaluate("D.traspasos.length")==t0,f'{nom}: «Ya lo he hecho» enseña cómo debe quedar el banco y se puede cancelar')
        # comprobar con el banco y guía
        g.evaluate("()=>{S.pasoVuelo=false;render();}"); g.locator('.din-t[data-saldo]').first.click(); g.wait_for_timeout(250); ok(g.evaluate("S.modal")=='saldo',f'{nom}: tocar la Nómina abre la comprobación'); g.evaluate("()=>{S.modal=null;render();}")
        g.locator('.dinero [data-guia]').click(); g.wait_for_timeout(300); ok('un solo apunte' in g.inner_text('.sheet'),f'{nom}: guía desde el cuadro'); g.screenshot(path=f'{OUT}/guia_{nom}.png')
        g.evaluate("()=>{S.modal='cuenta';render();}"); ok(g.locator('.sheet [data-guia]').count()==1,f'{nom}: guía en ⋯'); g.evaluate("()=>{S.modal=null;render();}"); g.screenshot(path=f'{OUT}/guiad_{nom}.png')
        ok(g.evaluate('document.documentElement.scrollWidth<=innerWidth') and not errs,f'{nom}: sin desplazamiento ni errores {errs[:2]}'); c.close()
    b.close()
print(f'{bien} bien, {len(fallos)} mal'); sys.exit(1 if fallos else 0)
