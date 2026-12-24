"""Gráficos y evolución. HOY=AAAA-MM-DD node test/servidor_prueba.js /ruta/datos 8765  y  python3 test/evolucion_ui_test.py [capturas]"""
import os,sys
from playwright.sync_api import sync_playwright
OUT=sys.argv[1] if len(sys.argv)>1 else '/tmp/cap_evol'; os.makedirs(OUT,exist_ok=True); fallos=[]; bien=0
def ok(c,m):
    global bien
    if c: bien+=1
    else: fallos.append(m); print('FALLA:',m)
with sync_playwright() as pw:
    b=pw.chromium.launch()
    for w,h,n,tema in [(393,852,'iphone','dark'),(375,667,'mini','light'),(820,1180,'ipad','light'),(1440,900,'mac','dark'),(1280,720,'portatil','light')]:
        c=b.new_context(viewport={'width':w,'height':h},device_scale_factor=2 if w<600 else 1,has_touch=w<600,is_mobile=w<600)
        c.add_init_script("sessionStorage.setItem('tk','x');localStorage.setItem('tema','%s')"%tema)
        p=c.new_page(); er=[]; p.on('pageerror',lambda e:er.append(str(e))); p.on('console',lambda m:m.type=='error' and er.append(m.text)); p.goto('http://localhost:8765/'); p.wait_for_function("window.D&&document.querySelector('#app').innerText.length>200"); p.wait_for_timeout(900)
        ir=lambda t:(p.evaluate("t=>{S.tab=t;S.modal=null;render();scrollTo(0,0)}",t),p.wait_for_timeout(700))
        lat=lambda d: ok(p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),n+' lateral '+d)
        ok(p.locator('[data-gr=evol] .yc-g').count()>1 and p.locator('[data-gr=semanas] .yc-g').count()==5,n+' inicio'); lat('inicio'); p.screenshot(path=f'{OUT}/{n}-inicio.png',full_page=w<600)
        p.locator('[data-gr=evol] [data-gtipo=linea]').click(); ok(p.locator('[data-gr=evol] .gr-lin path').count()==3,n+' líneas'); p.locator('[data-gr=evol] [data-gtipo=barras]').click()
        ir('anual'); ok(p.locator('[data-gr=anual]').count()==1,n+' año'); lat('año'); p.screenshot(path=f'{OUT}/{n}-anual.png')
        # el último punto es la cifra de la pantalla; hacia atrás, partida + apuntes = saldo
        ok(p.evaluate("""()=>D.saldos.filter(s=>s.calc).every(s=>Math.abs(evEfectos(s.n).filter(e=>e.f>=s.fecha).reduce((a,e)=>a+e.v,0)-s.apuntes)<0.006)"""),n+' los efectos cuadran con el servidor')
        ok(p.evaluate("""()=>{var V=evPatrimonio(evDias('2026-11-28')),X=patrimonio(),u=k=>V[k][V[k].length-1],c=(a,b)=>Math.abs(a-b)<0.011;return c(u('neto'),X.neto)&&c(u('liq'),X.liq)&&c(u('inv'),X.inv)&&c(u('deben'),X.deben)&&c(u('deudas'),X.deudas)}"""),n+' patrimonio de hoy')
        for t,k in [('ahorro','aho'),('patrimonio','pat')]:
            ir(t); g=p.locator(f'[data-ev={k}]'); ok(g.count()==1,n+' '+t); lat(t); p.screenshot(path=f'{OUT}/{n}-{t}.png',full_page=False)
            for r in ['1M','3M','6M','1A','T']:
                g.locator(f'[data-evr="{r}"]').click(); ok(g.locator('[aria-pressed=true][data-evr]').get_attribute('data-evr')==r and 'NaN' not in g.inner_html(),n+f' {t} {r}'); lat(t+r)
            a=g.locator('.ev-dedo'); a.scroll_into_view_if_needed(); bb=a.bounding_box(); antes=g.locator('.ev-cif').inner_text()
            p.mouse.move(bb['x']+bb['width']*.3,bb['y']+80); p.wait_for_timeout(100); ok(g.locator('.ev-pto').is_visible() and g.locator('.ev-cif').inner_text()!=antes,n+' señalar '+t); p.screenshot(path=f'{OUT}/{n}-{t}-dedo.png')
            p.mouse.move(2,2); p.wait_for_timeout(100); ok(g.locator('.ev-cif').inner_text()==antes,n+' soltar '+t)
            ok(p.evaluate("k=>{var r=document.querySelector('[data-ev='+k+']').getBoundingClientRect();return [...document.querySelectorAll('[data-ev='+k+'] .yc-t span,[data-ev='+k+'] .ev-x span')].every(s=>{var q=s.getBoundingClientRect();return q.left>=r.left+4&&q.right<=r.right-4})}",k),n+' rótulos dentro '+t)
            x=p.evaluate("k=>{var L=[...document.querySelectorAll('[data-ev='+k+'] .ev-x span')].map(s=>s.getBoundingClientRect());return L.every((r,i)=>!i||r.left>=L[i-1].right)}",k); ok(x,n+' fechas sin pisarse '+t)
        ok(p.evaluate("()=>{var P=PER.filter(p=>hoy>=p.ini&&hoy<=p.fin)[0],s=D.movs.filter(m=>m.tipo==='Devolución'&&m.f>=P.ini&&m.f<=P.fin).reduce((a,m)=>a+m.imp,0);return flujoAhorro(P.ini,P.fin).rep>=s-0.01}"),n+' repuesto del mes')
        for s in ['liq','inv','deben','deudas','neto']: p.locator(f'[data-evs={s}]').click(); ok('NaN' not in p.locator('[data-ev=pat]').inner_html(),n+' serie '+s)
        ir('ahorro'); m=p.locator('[data-evm]'); nn=lambda:m.locator('.yc-g').count(); n6=nn(); m.locator('[data-rg="12"]').click(); n12=nn(); m.locator('[data-rg="T"]').click(); ok(n6==6 and n12==12 and nn()>=12,n+f' meses {n6} {n12} {nn()}'); lat('meses'); m.scroll_into_view_if_needed(); p.wait_for_timeout(900); p.screenshot(path=f'{OUT}/{n}-meses.png')
        ok(er==[],n+' errores '+str(er[:3])); c.close()
    b.close()
print(f'{bien} superadas, {len(fallos)} fallidas'); raise SystemExit(bool(fallos))
