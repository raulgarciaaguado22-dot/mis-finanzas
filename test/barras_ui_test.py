"""Barras de lo que queda (ocio de la semana y del mes, y cada presupuesto).
HOY=2026-12-22 node test/servidor_prueba.js /ruta/datos & python3 test/barras_ui_test.py [carpeta]"""
import sys,os,re,urllib.request
from playwright.sync_api import sync_playwright
URL='http://localhost:8765/'; OUT=sys.argv[1] if len(sys.argv)>1 else '/tmp/capturas'; os.makedirs(OUT,exist_ok=True); fallos,bien=[],0
def ok(c,m):
    global bien
    if c: bien+=1
    else: fallos.append(m); print('FALLA:',m)
W="calc(PER[perIdx(hoy)])"
with sync_playwright() as p:
    b=p.chromium.launch()
    for w,h,nom,tema in [(393,852,'iphone','dark'),(820,1180,'ipad','light'),(1440,900,'mac','light')]:
        urllib.request.urlopen(urllib.request.Request(URL+'reset',method='POST')).read()
        c=b.new_context(viewport={'width':w,'height':h},is_mobile=w<900,has_touch=w<900); c.add_init_script("sessionStorage.setItem('tk','prueba');localStorage.setItem('tema','%s')"%tema)
        g=c.new_page(); errs=[]; g.on('pageerror',lambda e:errs.append(str(e))); g.on('dialog',lambda d:d.accept())
        g.goto(URL); g.wait_for_function("window.D && document.querySelector('#app').innerText.length>200",timeout=20000); g.wait_for_timeout(2500)
        ancho=lambda i:float(re.search(r'width:\s*([\d.]+)',g.locator('.fq').nth(i).locator('.bar i').get_attribute('style')).group(1))
        anillo=lambda:g.locator('.fi-ocio .dn-an circle.p').get_attribute('style'); sem=lambda:float(re.search(r'--v:([\d.]+)',anillo()).group(1))      # la semana es un anillo
        R=g.evaluate("()=>{var R=%s;return {q:R.semQueda,t:R.semA[R.semNow-1],mq:R.ocioQueda,mt:R.resto}}"%W)
        ok(g.locator('.fq').count()==4,f'{nom}: mes, fijos, variables y ahorro ({g.locator(".fq").count()})')
        ok(abs(sem()-(1-R['q']/R['t'])*100)<.1 and abs(ancho(0)-(1-R['mq']/R['mt'])*100)<.1,f'{nom}: las barras miden lo gastado')
        g.screenshot(path=f'{OUT}/barras_{nom}.png',full_page=True)
        def gasto(imp):
            g.evaluate("()=>{S.nuevo={tipo:'Gasto',imp:'',cat:D.ocioCat,cta:aj('ocio_cuenta',''),f:hoy,nota:''};S.modal='add';render();}"); g.fill('#f_imp',f'{imp:.2f}'.replace('.',',')); g.fill('#f_nota',f'p{imp}'); g.click('#guardar'); g.wait_for_timeout(1500)
        a0=sem(); gasto(R['q']-R['t']*.15)
        ok(abs(sem()-85)<.2 and sem()>a0 and '#ef9a1a' in anillo(),f'{nom}: al gastar se llena y se pone ámbar')
        gasto(R['t']*.15+4); ok('te has pasado' in g.locator('.fi-ocio .de').inner_text() and '4,00' in g.locator('#ini_ocio').inner_text() and sem()==100 and '--bad' in anillo(),f'{nom}: si te pasas lo dice y sale roja')
        g.evaluate("()=>{S.tab='sobres';render();}"); g.wait_for_timeout(600)
        n=g.evaluate("(()=>{var R=%s;return Object.values(R.cat).filter(c=>c.pres>0).length})()"%W)
        ok(g.locator('tr.trbar').count()==n and n>5,f'{nom}: una barra por presupuesto ({g.locator("tr.trbar").count()}/{n})')
        g.screenshot(path=f'{OUT}/barras_pres_{nom}.png',full_page=True)
        g.locator('tr.trbar').first.click(); g.wait_for_timeout(300); ok(g.evaluate("!!S.modal"),f'{nom}: tocar la barra abre el presupuesto'); g.evaluate("()=>{S.modal=null;render();}")
        for t in ('inicio','sobres'):
            g.evaluate("t=>{S.tab=t;render();}",t); ok(g.evaluate("document.documentElement.scrollWidth<=innerWidth"),f'{nom}: {t} sin desplazamiento lateral')
        for i in range(max(0,g.evaluate("S.p")-3),g.evaluate("PER.length")): g.evaluate("i=>{S.p=i;S.tab='inicio';render();S.tab='sobres';render();}",i)
        ok(not errs,f'{nom}: sin errores en otros meses {errs[:2]}')
print(f'{bien} bien, {len(fallos)} mal'); sys.exit(1 if fallos else 0)
