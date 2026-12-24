"""Cuadros y temporalidades. HOY=2026-12-23 node test/servidor_prueba.js /ruta/datos 8765  y  python3 test/cuadros_ui_test.py"""
import urllib.request
from playwright.sync_api import sync_playwright
bien=0; mal=0
def ok(c,m):
    global bien,mal
    if c: bien+=1
    else: mal+=1; print('FALLA:',m)
with sync_playwright() as pw:
    b=pw.chromium.launch()
    for w,h,n,t in [(393,852,'iphone','light'),(375,667,'mini','dark'),(820,1180,'ipad','light'),(1440,900,'mac','dark')]:
        urllib.request.urlopen(urllib.request.Request('http://localhost:8765/reset',data=b'')).read()
        c=b.new_context(viewport={'width':w,'height':h},is_mobile=w<600,has_touch=w<600); c.add_init_script("sessionStorage.setItem('tk','x');localStorage.setItem('tema','%s')"%t)
        p=c.new_page(); er=[]; p.on('pageerror',lambda e:er.append(str(e))); p.goto('http://localhost:8765/'); p.wait_for_function("window.D&&document.querySelector('#app').innerText.length>200")
        ev=p.evaluate; ir=lambda x:(ev("t=>{S.tab=t;S.modal=null;render();scrollTo(0,0)}",x),p.wait_for_timeout(600))
        def lat(d): ok(ev('document.documentElement.scrollWidth<=innerWidth+1'),n+' lateral '+d)
        def sm(): p.wait_for_function("!S.modal",timeout=8000); p.wait_for_timeout(500)
        pn0=ev("patrimonio().neto"); ir('ahorro')
        # crear un pendiente a medias
        p.click('[data-cunuevo=d]'); p.wait_for_timeout(400); lat('nuevo pendiente'); p.click('#cu_ok'); ok('nombre' in p.inner_text('#m_err'),n+' pide el nombre')
        p.fill('#cu_n','Sofá prueba'); p.fill('#cu_imp','200'); p.click('#cu_mas'); p.wait_for_timeout(250); p.fill('#cu_g0','Luis'); p.fill('#cu_v0','250'); ok('más que el total' in p.inner_text('#cu_tuya'),n+' avisa del reparto'); p.click('#cu_igual'); p.wait_for_timeout(250)
        ok(p.input_value('#cu_v0')=='100' and p.input_value('#cu_n')=='Sofá prueba' and p.input_value('#cu_g0')=='Luis',n+' partes iguales'); p.click('#cu_ok'); sm()
        ok(p.locator('.dev:has-text("Sofá prueba")').count()==1 and 'Luis te devuelve 100,00' in p.inner_text('#app'),n+' sale en la lista'); ok(abs(ev("patrimonio().neto")-pn0+100)<.02,n+' patrimonio baja solo tu parte')
        # repone Luis y luego yo
        p.click('.dev:has-text("Sofá prueba") [data-repon]'); p.wait_for_timeout(400); p.click('[data-repq="Luis"]'); p.wait_for_timeout(200); p.click('#rp_ok' if p.locator('#rp_ok').count() else '.sheet .btn:not(.sec)'); sm()
        ok(ev("deudasAh().L.filter(x=>x.n==='Sofá prueba')[0].devuelto")==100,n+' repone Luis '+str(ev("JSON.stringify(deudasAh().L.filter(x=>x.n==='Sofá prueba')[0])")))
        ok(abs(ev("patrimonio().neto")-pn0+100)<.02,n+' que pague Luis no cambia el patrimonio')
        p.click('.dev:has-text("Sofá prueba") [data-repon]'); p.wait_for_timeout(400); p.click('[data-repq="yo"]'); p.wait_for_timeout(200); p.click('#rp_ok' if p.locator('#rp_ok').count() else '.sheet .btn:not(.sec)'); sm()
        p.click('.dev:has-text("Sofá prueba") [data-cufin]'); p.wait_for_timeout(400); ok('Todavía' not in p.inner_text('.sheet'),n+' sin aviso si está devuelto'); p.click('#cu_finok'); sm()
        ok(p.locator('.dev.cu-fin:has-text("Sofá prueba")').count()==1,n+' terminado y atenuado')
        p.click('.dev.cu-fin:has-text("Sofá prueba") .n'); p.wait_for_timeout(400); ok('Terminado · 23 dic 2026' in p.inner_text('.sheet') and p.locator('.sheet [data-mov]').count()==2,n+' ficha con sus movimientos'); p.click('#cu_reabrir'); sm(); ok(p.locator('.dev.cu-fin:has-text("Sofá prueba")').count()==0,n+' reabrir')
        if p.locator('#cu_todos').count(): p.click('#cu_todos'); p.wait_for_function("!document.querySelector('#cu_todos')"); ok(ev("deudasAh().L.every(x=>x.fin||x.pend>0)"),n+' terminar todos')
        # préstamo
        p.click('[data-cunuevo=p]'); p.wait_for_timeout(400); lat('nuevo préstamo'); p.click('[data-cudebo="1"]'); p.wait_for_timeout(200); ok('te lo ha prestado' in p.inner_text('.sheet'),n+' me han prestado'); p.click('[data-cudebo="0"]'); p.wait_for_timeout(200)
        p.fill('#cu_n','Moto prueba'); p.fill('#cu_quien','Luis'); p.fill('#cu_imp','300'); p.fill('#cu_cuota','50'); pn1=ev("patrimonio().neto"); p.click('#cu_ok'); sm(); ok(abs(ev("patrimonio().neto")-pn1)<.02,n+' prestar no cambia el patrimonio')
        p.click('.card:has-text("Moto prueba") [data-cupago]'); p.wait_for_timeout(400); ok(p.input_value('#cu_pi')=='50',n+' propone la cuota'); p.click('#cu_pok'); p.wait_for_function("!S.modal"); p.wait_for_function("prestamos()[0].dev===50"); p.wait_for_timeout(700); ok(abs(ev("patrimonio().neto")-pn1)<.02,n+' ni que te lo devuelva')
        ok(ev("(()=>{var V=evPatrimonio(evDias('2026-11-28')),X=patrimonio(),u=k=>V[k][V[k].length-1];return ['neto','deben','deudas','liq'].every(k=>Math.abs(u(k)-X[k])<.011)})()"),n+' la evolución acaba en la cifra de hoy')
        p.click('.card:has-text("Moto prueba") [data-cuver]'); p.wait_for_timeout(400); p.click('#cu_borrar'); p.wait_for_timeout(300); p.click('#cu_borrar'); p.wait_for_function("document.querySelector('#m_err')&&document.querySelector('#m_err').innerText.length>5"); ok(True,n+' con movimientos no se borra')
        p.click('#cu_editar'); p.wait_for_timeout(300); p.fill('#cu_n','Moto Luis'); p.click('#cu_ok'); sm(); ok(ev("prestamos()[0].n==='Moto Luis'&&prestamos()[0].dev===50"),n+' renombrar conserva las cuentas')
        # terminar con pendiente avisa y deja de contar
        p.click('.card:has-text("Moto Luis") [data-cuver]'); p.wait_for_timeout(400); p.click('.sheet [data-cufin]'); p.wait_for_timeout(400); ok('250,00' in p.inner_text('.ocio-pasar.neg'),n+' avisa de lo que queda'); p.click('#cu_finok'); sm(); ok(abs(ev("patrimonio().neto")-pn1+250)<.02,n+' deja de contar')
        # al año siguiente pasan a Terminados
        ev("()=>{window.H0=hoy;hoy='2027-01-28';render()}"); p.wait_for_timeout(400); tx=p.inner_text('#app'); ok('TERMINADOS OTROS AÑOS' in tx.upper() and p.locator('.cu-fin').count()==0 and p.locator('[data-cuver]:has-text("Moto Luis")').count()==1,n+' año siguiente'); ev("()=>{hoy=H0;render()}")
        # tabla por temporalidades: suma y rangos
        m=p.locator('[data-evm]')
        for r,k in [('6',6),('12',12),('24',24),('T',99)]:
            m.locator(f'[data-rg="{r}"]').click(); p.wait_for_timeout(150); f=m.locator('[data-mesd]').count(); ok(f==min(k,ev("PER.filter(p=>p.ini<=hoy).length")),n+f' {r}: {f} filas'); lat('rango '+r)
        ok(ev("(()=>{var V=PER.filter(p=>p.ini<=hoy),T=flujoAhorro(V[0].ini,V[V.length-1].fin),s=0;V.forEach(p=>s+=flujoAhorro(p.ini,p.fin).tot);return Math.abs(s-T.tot)<.05})()"),n+' los meses suman el total')
        ok(ev("PER.filter(p=>p.ini<=hoy).every(p=>{var R=calc(p),x=flujoAhorro(p.ini,p.fin);return Math.abs(x.ap+x.coche-R.ahorro)<.02||(console.log(p.nombre,x.ap+x.coche,R.ahorro),false)})"),n+' lo aportado es lo del mes')
        m.locator('[data-rg="F"]').click(); p.wait_for_timeout(200); p.fill('#rg_a','2026-10-01'); p.fill('#rg_b','2026-11-15'); p.click('#rg_ok'); p.wait_for_timeout(200); ok('1 oct 2026 → 15 nov 2026' in m.inner_text(),n+' fechas concretas'); lat('fechas')
        ok(ev("(()=>{var R=rgDias('ahorro'),x=flujoAhorro(R.ini,R.fin);return x.movs.every(z=>z.f>='2026-10-01'&&z.f<='2026-11-15')})()"),n+' solo esos días'); m.locator('[data-mesd]').first.click(); p.wait_for_timeout(200); ok(m.locator('.det').count()==1,n+' detalle del mes'); lat('detalle')
        p.reload(); p.wait_for_function("window.D&&document.querySelector('#app').innerText.length>200"); ir('ahorro'); ok(p.locator('[data-evm] [data-rg="F"][aria-pressed=true]').count()==1,n+' recuerda el rango')
        ir('anual')
        for r in ['6','12','24','T','A']: p.locator(f'[data-rg="{r}"]').click(); p.wait_for_timeout(200); ok('NaN' not in p.inner_html('#app') and p.locator('[data-gr=anual]').count()==1,n+' año '+r); lat('año '+r)
        p.click('[data-an="-1"]'); p.wait_for_timeout(300); ok('Año 2025' in p.inner_text('#app'),n+' año anterior'); p.click('[data-an="1"]'); p.wait_for_timeout(300)
        ok(p.locator('.cu-reg:has-text("Moto Luis"):has-text("23 dic 2026")').count()==1,n+' registro de terminados'); p.locator('.cu-reg:has-text("Moto Luis")').click(); p.wait_for_timeout(300); ok(p.locator('.sheet').count()==1,n+' ficha desde el año')
        for z in ['casa','patrimonio','inicio']: ir(z); lat(z)
        ok(er==[],n+' errores '+str(er[:3])); c.close()
print(f'{bien} superadas, {mal} fallidas'); raise SystemExit(bool(mal))
