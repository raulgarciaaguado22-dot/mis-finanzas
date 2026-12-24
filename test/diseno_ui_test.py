"""Diseño claro: inicio con fichas, columnas, fondos, gesto y entrada. HOY=2026-12-23 node test/servidor_prueba.js /ruta/datos 8765  y  python3 test/diseno_ui_test.py"""
import urllib.request
from playwright.sync_api import sync_playwright
bien=mal=0
def ok(c,m):
    global bien,mal
    if c: bien+=1
    else: mal+=1; print('FALLA:',m)
with sync_playwright() as pw:
    b=pw.chromium.launch()
    for w,h,n,t in [(393,852,'iphone','light'),(375,667,'mini','dark'),(820,1180,'ipad','light'),(1024,768,'ipadh','dark'),(1280,720,'portatil','light'),(1440,900,'mac','dark'),(1920,1080,'monitor','light')]:
        urllib.request.urlopen(urllib.request.Request('http://localhost:8765/reset',data=b'')).read()
        c=b.new_context(viewport={'width':w,'height':h},is_mobile=w<600,has_touch=w<600); c.add_init_script("sessionStorage.setItem('tk','x');if(!localStorage.tema)localStorage.setItem('tema','%s')"%t)
        p=c.new_page(); er=[]; p.on('pageerror',lambda e:er.append(str(e))); p.on('console',lambda m:m.type=='error' and er.append(m.text)); p.goto('http://localhost:8765/'); p.wait_for_function("window.D&&document.querySelector('#app').innerText.length>200"); p.wait_for_timeout(700); ev=p.evaluate
        lat=lambda d: ok(ev('document.documentElement.scrollWidth<=innerWidth+1'),n+' lateral '+d)
        ir=lambda x:(ev("t=>{S.tab=t;S.modal=null;render();scrollTo(0,0)}",x),p.wait_for_timeout(500))
        # las fichas enseñan las cifras de siempre
        tx=p.inner_text('#app'); C=ev("""()=>{var R=calc(PER[S.p]),X=patrimonio(),K=casaCuentas(),a=D.saldos.filter(s=>!s.conjunta&&/trade|naranja|ahorro/i.test(s.n)).reduce((s,x)=>s+x.imp,0);return [R.semQueda!==undefined?R.semQueda:R.ocioQueda,R.ingresos,R.gastos,R.ahorro,R.balance,R.nomina,X.neto,K.saldo,a].map(eur)}""")
        ok(all(x in tx for x in C),n+' cifras del inicio '+str([x for x in C if x not in tx])); ok(p.locator('.fi').count()==12,n+' doce fichas '+str(p.locator('.fi').count())); ok('NaN' not in p.inner_html('#app') and 'undefined' not in tx,n+' sin huecos raros')
        for s in ['inicio','movs','sobres','casa','ahorro','anual','patrimonio']:
            ir(s); lat(s)
            ok(ev("()=>[...document.querySelectorAll('.card,.dn-mes,.top')].every(e=>{var r=e.getBoundingClientRect();return !r.width||(r.left>=-1&&r.right<=innerWidth+1)})"),n+' dentro de la pantalla '+s)
            a=ev("()=>{var q=t=>t.replace(/\\s+/g,'');var v=q(document.querySelector('.vista').textContent);return v.length}"); d=ev("t=>{var f=(esPC()&&VIEWS_PC[t])||VIEWS[t],e=document.createElement('div');e.innerHTML=f();return e.textContent.replace(/\\s+/g,'').length}",s); ok(a==d,n+f' nada se pierde al repartir {s} {a} {d}')
        # cada ficha lleva a su sitio
        for k,z in [('dinero','sobres'),('ahorro','ahorro'),('casa','casa'),('patri','patrimonio')]: ir('inicio'); p.locator(f'.fi-{k} .fi-n').click(); p.wait_for_timeout(200); ok(ev('S.tab')==z,n+' ficha '+k)
        ir('inicio'); p.locator('.top [data-tab=movs]').click(); p.wait_for_timeout(200); ok(ev('S.tab')=='movs',n+' lupa'); ir('inicio')
        m=ev('S.p'); p.locator('.dn-mes [data-p="-1"]').click(); p.wait_for_timeout(300); ok(ev('S.p')==m-1 and 'NaN' not in p.inner_html('#app'),n+' mes anterior'); p.locator('.dn-mes [data-p="1"]').click(); p.wait_for_timeout(300); p.locator('.dn-mes .per-ed').click(); p.wait_for_timeout(300); ok(p.locator('.sheet').count()==1,n+' fechas del mes'); ir('inicio')
        # fichas a su gusto, y se recuerda
        p.locator('.top [data-dnf=abre]').click(); p.wait_for_timeout(500); lat('ventana de fichas'); p.locator('[data-dnf=ver][data-k=gasto]').click(); p.locator('[data-dnf=baja][data-k=ocio]').click(); p.locator('.sheet .btn[data-close]').click(); p.wait_for_timeout(400)
        ok(p.locator('.fi-gasto').count()==0 and 'fi-dinero' in p.locator('.fi').first.get_attribute('class'),n+' quitar y ordenar'); p.reload(); p.wait_for_function("window.D&&document.querySelector('.fi')"); p.wait_for_timeout(300); ok(p.locator('.fi').count()==11,n+' se recuerda'); ev("localStorage.setItem('dn_fichas','{\"a\":1}');render()"); ok(p.locator('.fi').count()==12,n+' aguanta datos rotos'); ev("localStorage.removeItem('dn_fichas');render()")
        p.locator('#btnCuenta').click(); p.wait_for_timeout(400); p.locator('[data-dna=menta]').click(); p.wait_for_timeout(200); ok(ev("document.documentElement.dataset.amb")=='menta' and p.locator('.dn-amb .on').inner_text().strip()=='Menta',n+' fondo'); lat('cuenta'); p.locator('[data-dna=""]').click(); ir('inicio')
        if w<900:
            r=p.locator('.tabs').bounding_box(); f=p.locator('#fab').bounding_box(); ok(r['x']+r['width']<=f['x']+1 and f['x']+f['width']<=w,n+' barra y + sin pisarse')
            p.locator('#fab').click(); p.wait_for_timeout(400); ok(p.locator('.sheet').count()==1,n+' el + abre'); ir('inicio')
            p.locator('#as_libre').click(); p.wait_for_timeout(400); ok(p.locator('.sheet textarea').count()==1,n+' sin IA'); ir('inicio'); p.locator('#as_open').click(); p.wait_for_timeout(500); ok(p.locator('.ag.on').count()==1,n+' agente'); ev('agCerrar()'); p.wait_for_timeout(400); ir('inicio')
        else: ok(p.locator('#fab').is_hidden() and p.locator('.tabs button[data-tab]').count()==7,n+' barra lateral'); p.locator('#as_libre_pc').click(); p.wait_for_timeout(300); ok(p.locator('.sheet textarea').count()==1,n+' sin IA lateral'); ir('inicio')
        if w<600:
            cdp=c.new_cdp_session(p)
            def desliza(x0,x1,y=430,y1=None,k=8):
                T=lambda e,x,yy: cdp.send('Input.dispatchTouchEvent',{'type':e,'touchPoints':[] if e=='touchEnd' else [{'x':x,'y':yy}]}); T('touchStart',x0,y)
                for i in range(1,k+1): T('touchMove',x0+(x1-x0)*i/k,y+((y1 or y)-y)*i/k); p.wait_for_timeout(16)
                T('touchEnd',0,0); p.wait_for_timeout(600)
            desliza(300,90); ok(ev('S.tab')=='sobres',n+' deslizar a la siguiente'); desliza(90,300); ok(ev('S.tab')=='inicio',n+' y volver'); desliza(90,300); ok(ev('S.tab')=='inicio' and ev("document.querySelector('.vista').style.transform")=='',n+' en el borde rebota')
            desliza(200,180,500,250); ok(ev('S.tab')=='inicio' and ev('scrollY')>100,n+' subir y bajar sigue igual'); ev('scrollTo(0,0)'); desliza(200,235); ok(ev('S.tab')=='inicio',n+' un roce no cambia')
        ok(er==[],n+' errores '+str(er[:3])); c.close()
        # entrada
        c=b.new_context(viewport={'width':w,'height':h},is_mobile=w<600,has_touch=w<600); c.add_init_script("localStorage.setItem('tema','%s')"%t); p=c.new_page(); er=[]; p.on('pageerror',lambda e:er.append(str(e))); p.goto('http://localhost:8765/'); p.wait_for_selector('#l_u'); p.wait_for_timeout(1500)
        ok(p.evaluate("()=>{var r=document.querySelector('.ac-tarjeta').getBoundingClientRect(),s=document.querySelector('.ac-tema').getBoundingClientRect();return r.top>0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth&&s.right<=innerWidth}"),n+' entrada dentro'); ok(p.locator('.ac-logo:visible').count()==1,n+' un solo logo'); p.locator('.ac-tema').click(); p.wait_for_timeout(200); ok(er==[],n+' entrada sin errores '+str(er)); c.close()
print(f'{bien} superadas, {mal} fallidas'); raise SystemExit(bool(mal))
