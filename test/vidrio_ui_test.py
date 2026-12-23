"""Liquid Glass: barra, gestos y ventanas. HOY=AAAA-MM-DD node test/servidor_prueba.js /ruta/datos 8765  y  python3 test/vidrio_ui_test.py"""
from playwright.sync_api import sync_playwright
fallos=[]; bien=0
def ok(c,m):
    global bien
    if c: bien+=1
    else: fallos.append(m); print('FALLA:',m)
TOQUE="""([sel,dx,dy,pasos,fin])=>new Promise(async ok=>{var e=document.querySelector(sel),r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+Math.min(r.height/2,12);
 var ev=(t,x,y)=>e.dispatchEvent(new PointerEvent(t,{bubbles:true,cancelable:true,isPrimary:true,pointerId:1,pointerType:'touch',clientX:x,clientY:y}));
 ev('pointerdown',x,y);for(var i=1;i<=pasos;i++){ev('pointermove',x+dx*i/pasos,y+dy*i/pasos);await new Promise(f=>setTimeout(f,16));}
 window.__medio=[document.querySelector('.gota').style.transform,(document.querySelector('.sheet>div')||{style:{}}).style.transform]; ev(fin||'pointerup',x+dx,y+dy);ok();})"""
GOTA="()=>{var g=document.querySelector('.gota').getBoundingClientRect(),b=document.querySelector('.tabs button.on').getBoundingClientRect();return Math.abs(g.left+g.width/2-b.left-b.width/2)<2&&Math.abs(g.top+g.height/2-b.top-b.height/2)<4}"
with sync_playwright() as pw:
    b=pw.chromium.launch()
    for w,h,n,mov in [(393,852,'iphone','no-preference'),(375,667,'mini','reduce'),(1440,900,'mac','no-preference'),(960,800,'tableta','no-preference')]:
        c=b.new_context(viewport={'width':w,'height':h},has_touch=w<600,is_mobile=w<600,reduced_motion=mov); c.add_init_script("sessionStorage.setItem('tk','x')")
        p=c.new_page(); er=[]; p.on('pageerror',lambda e:er.append(str(e))); p.goto('http://localhost:8765/'); p.wait_for_function("window.D&&document.querySelector('.gota')"); p.wait_for_timeout(900)
        for t in ['sobres','casa','ahorro','anual','patrimonio','inicio']:
            p.locator(f'.tabs button[data-tab={t}]').click(); p.wait_for_timeout(1250); ok(p.evaluate('S.tab')==t and p.evaluate(GOTA),n+' gota en '+t); ok(p.evaluate("document.documentElement.scrollWidth<=innerWidth+1"),n+' lateral '+t)
            ok(p.evaluate("document.getAnimations().filter(a=>a.effect.target&&a.effect.target.closest('.vista')&&a.playState==='running'&&a.effect.getTiming().iterations!==Infinity).length")==0,n+' animaciones acabadas '+t)
        p.evaluate("render()"); ok(p.locator('.vista.entra').count()==0,n+' refrescar no anima')
        p.evaluate("scrollTo(0,500)"); p.wait_for_timeout(700); ok(abs(p.evaluate("document.querySelector('.top').getBoundingClientRect().top"))<=31,n+' cabecera fija')
        if w<900: ok(p.evaluate("document.documentElement.classList.contains('encoge')") and p.evaluate(GOTA),n+' barra encogida'); p.evaluate("scrollTo(0,300)"); p.wait_for_timeout(600); ok(not p.evaluate("document.documentElement.classList.contains('encoge')"),n+' barra vuelve')
        p.evaluate("scrollTo(0,0)"); p.wait_for_timeout(300)
        # ventana: se abre, se cierra y no deja restos
        p.click('#btnCuenta'); p.wait_for_timeout(600); ok(p.locator('#app .sheet').count()==1,n+' ventana'); bb=p.locator('.sheet>div').bounding_box(); ok(bb['x']>=0 and bb['x']+bb['width']<=w and bb['y']+bb['height']<=h,n+' ventana dentro')
        p.locator('.sheet .nav[data-close]').click(); p.wait_for_timeout(60); ok(p.evaluate("!S.modal&&!document.querySelector('.sale [id]')"),n+' despedida sin ids'); p.wait_for_timeout(500); ok(p.locator('.sheet').count()==0,n+' sin restos')
        if w<900:
            d=p.evaluate("document.querySelector('.tabs').offsetWidth")/6
            p.evaluate(TOQUE,['.tabs button[data-tab=inicio]',d*3,0,8]); p.wait_for_timeout(700); ok('scale' in p.evaluate('__medio[0]') and p.evaluate('S.tab')=='ahorro' and p.evaluate(GOTA),n+' arrastrar la gota '+p.evaluate('S.tab'))
            p.evaluate(TOQUE,['.tabs button[data-tab=ahorro]',d*.3,0,4]); p.wait_for_timeout(700); ok(p.evaluate('S.tab')=='ahorro' and p.evaluate(GOTA),n+' la gota vuelve')
            p.evaluate("S.modal='cuenta';render()"); p.wait_for_timeout(600); p.evaluate(TOQUE,['.sheet .asa',0,40,20]); p.wait_for_timeout(500); ok(p.evaluate("S.modal")=='cuenta' and '40px' in p.evaluate('__medio[1]') and p.evaluate("document.querySelector('.sheet>div').style.transform")=='',n+' tirón corto')
            p.evaluate(TOQUE,['.sheet .asa',0,200,10]); p.wait_for_timeout(600); ok(p.evaluate("!S.modal&&!document.querySelector('.sheet')"),n+' cerrar tirando')
        t=p.evaluate("()=>{var a=performance.now();for(var i=0;i<20;i++){S.tab=i%2?'inicio':'sobres';render();}return (performance.now()-a)/20}"); ok(t<60,n+f' render lento {t:.0f} ms'); print(n,f'{t:.1f} ms por cambio')
        ok(er==[],n+' errores '+str(er[:3])); c.close()
    b.close()
print(f'{bien} superadas, {len(fallos)} fallidas'); raise SystemExit(bool(fallos))
