"""Primera entrada de Paula. SESION_REAL=1 APP=paula node test/servidor_prueba.js <datos con codigo_alta=ABCD-EFGH-JKLM> 8767"""
import sys
from playwright.sync_api import sync_playwright
mal=[]; ok=lambda c,m:(print('bien  ' if c else 'MAL   ',m), c or mal.append(m)); PW='-'.join(['prueba','larga','2468'])
with sync_playwright() as pw:
    b=pw.chromium.launch(); c=b.new_context(viewport={'width':393,'height':852},is_mobile=True,has_touch=True); p=c.new_page(); er=[]; p.on('pageerror',lambda e:er.append(str(e)))
    p.goto('http://localhost:8767/'); p.wait_for_selector('#al_c',timeout=9000); p.wait_for_timeout(300); p.screenshot(path='/tmp/cap_paula/alta.png',full_page=True); ok(True,'sale «Crea tu acceso»')
    ok(p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),'sin desplazamiento lateral')
    def pon(cod,u,a,r): [p.fill('#al_'+k,v) for k,v in dict(c=cod,u=u,p=a,p2=r,m='p@example.com').items()]; p.click('#al_ok'); p.wait_for_timeout(700)
    pon('ABCD-EFGH-JKLM','paula',PW,'x'); ok('no son iguales' in p.inner_text('#al_e'),'contraseñas distintas')
    pon('MALO','paula',PW,PW); ok('no es correcto' in p.inner_text('#al_e'),'código malo')
    pon('ABCD-EFGH-JKLM','paula',PW,PW); p.wait_for_selector('#l_u'); p.wait_for_timeout(500); p.fill('#l_u','paula'); p.fill('#l_p',PW); p.click('#l_go'); p.wait_for_timeout(5000)
    ok('Hola, Paula' in p.inner_text('#app'),'entra y ve sus primeros pasos'); p.reload(); p.wait_for_timeout(3000); ok(p.locator('#al_c').count()==0,'no vuelve a salir'); ok(er==[],'sin errores JS '+str(er)); b.close()
sys.exit(bool(mal))
