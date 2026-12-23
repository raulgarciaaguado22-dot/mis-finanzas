"""Genera la app de Paula (paula/) desde la de Raúl: misma app, sin el libro de la CASA, con su servidor, su
aspecto y sus claves de almacenamiento. No edites paula/ a mano: cambia apps-script/ y vuelve a ejecutar esto.
Uso: python3 tools/build_paula.py   (antes, si tocaste el cálculo: tools/gen_calc.py y tools/build_index.py)"""
import os, re, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = lambda *a: os.path.join(R, *a)
leer = lambda *a: open(P(*a), encoding='utf-8').read()
def guardar(t, *a): open(P(*a), 'w', encoding='utf-8').write(t)
NOMBRE = 'Finanzas de Paula'
VER = 9          # súbelo cuando cambie solo la app de Paula
API = open(P('paula', 'servidor.txt')).read().strip() if os.path.exists(P('paula', 'servidor.txt')) else ''

class T:
    def __init__(s, t): s.t = t
    def una(s, a, b, n=1):            # falla si la app de origen ha cambiado en ese punto
        if s.t.count(a) != n: sys.exit('build_paula: esperaba %d y hay %d: %s' % (n, s.t.count(a), a[:90]))
        s.t = s.t.replace(a, b); return s
    def linea(s, trozo, nueva):       # cambia la línea entera que contiene el trozo
        L = s.t.split('\n'); k = [i for i, x in enumerate(L) if trozo in x]
        if len(k) != 1: sys.exit('build_paula: %d líneas con: %s' % (len(k), trozo[:90]))
        if nueva is None: L.pop(k[0])
        else: L[k[0]] = nueva
        s.t = '\n'.join(L); return s
    def funcion(s, nombre, nueva):    # cambia una función de primer nivel (acaba en «\n}\n»)
        i = s.t.find('\nfunction ' + nombre + '('); j = s.t.find('\n}\n', i)
        if i < 0 or j < 0: sys.exit('build_paula: no encuentro la función ' + nombre)
        s.t = s.t[:i + 1] + (nueva or '') + s.t[j + (2 if nueva else 3):]; return s
    def todas(s, a, b): s.t = s.t.replace(a, b); return s

COLORES = [('#3b82f6', '#a855f7'), ('#8b5cf6', '#ec4899'), ('#06b6d4', '#f59e0b'), ('#4f8cff', '#a855f7'), ('#6d6bf8', '#c94fe0'), ('#9b5cf6', '#ec4899'),
           ('--acc:#60a5fa;--pur:#a78bfa', '--acc:#c084fc;--pur:#60a5fa'), ('--acc:#2563eb;--pur:#7c3aed', '--acc:#9333ea;--pur:#2563eb')]

# sin colchón: lo que quedaba en Nómina + NoCuenta + efectivo antes de cobrar (d.restos, del servidor) se suma a la nómina y se reparte
RESTO = [("  R.base=r2(base); R.extras=X;", "  R.previo=esperaNomina(p,R.ms)?0:+((D.restos||{})[p.ini]||0); base+=R.previo;\n  R.base=r2(base); R.extras=X;"),
         ("-R.ahorro-R.devol-R.resto;", "-R.ahorro-R.devol-R.resto+(R.previo||0);"),
         # dinero apartado (gasto de la Nómina con «a: Revolut»): ya contó al apartarlo; gastarlo desde allí solo baja esa cuenta
         ("  if(b==='fijo'||b==='variable') return {k:'cat',cat:m.cat,b:b,", "  if((D.movs||[]).some(function(q){ return q.tipo==='Gasto'&&q.cat===m.cat&&q.de&&q.de===m.cta&&q.cta!==m.cta&&q.amb!=='No cuenta'&&q.f<=m.f; })) return {k:'fuera',txt:'Sale de lo que ya apartaste para '+n+': no vuelve a gastar el presupuesto'};\n  if(b==='fijo'||b==='variable') return {k:'cat',cat:m.cat,b:b,")]

# ═══ App ═══
def app(t):
    a = T(t)
    for x, y in COLORES: a.todas(x, y)
    a.todas("per:'Raúl'", "per:'Paula'").una("m.per=x.per||'Raúl'", "m.per=x.per||'Paula'")
    # sin libro de la casa
    a.una('margin:0 auto;display:grid;grid-template-columns:repeat(6,1fr)}', 'margin:0 auto;display:grid;grid-template-columns:repeat(5,1fr)}')
    a.una("['casa','🏡','Casa'],", '').una("['Secciones','1 – 7']", "['Secciones','1 – 6']")
    a.linea('data-libro="casa">Esto es de la casa', "      '</div></div>';").una("'<button class=\"btn\" id=\"guardar\"'+(S.cargando?' disabled':'')+'>'+(S.cargando?'Guardando…':'Guardar movimiento')+'</button>'+\n      '</div></div>';",
          "'<button class=\"btn\" id=\"guardar\"'+(S.cargando?' disabled':'')+'>'+(S.cargando?'Guardando…':'Guardar movimiento')+'</button></div></div>';")
    a.linea('''data-alibro="'+i+'|personal"''', None).linea('''data-alibro="'+i+'|casa"''', None)
    a.una("""'<div class="row"><div class="seg" style="flex:1;grid-template-columns:1fr 1fr;max-width:260px">'+""", """'<div class="row"><b>'+(emoji(x.cat)||'•')+' '+esc(limpia(x.cat))+'</b>'+""")
    a.una("opt('todos','Personal y casa',Fl.libro)+opt('personal','Solo personal',Fl.libro)+opt('casa','Solo casa',Fl.libro)", "opt('todos','Todo',Fl.libro)+opt('personal','Solo movimientos',Fl.libro)")
    a.una('<small>personales</small>', '<small>con estos filtros</small>', 3)
    a.una(', de tu cuenta y de la casa. Te enseño', '. Te enseño')
    a.una("nP+' en tu cuenta personal'", "nP+(nP>1?' apuntes':' apunte')")
    a.una("'Paula me ha devuelto 200'];", "'He pasado 600 a la cuenta de la casa'];")
    a.una("'Paula me ha devuelto 27,89 del Alcampo'", "'Raúl me ha devuelto 27,89 del Alcampo'").una("'He pagado mi parte de la casa de enero'", "'He pasado 600 € de mi parte de la casa'")
    a.una('traspasos entre cuentas, lo de la casa… Te', 'traspasos entre cuentas… Te')
    a.una('adelantos («pagué 30 por Paula» / «Paula me devuelve…»)', 'adelantos («pagué 30 por Raúl» / «Raúl me devuelve…»)')
    a.una('la casa («he pasado mi parte de la casa», «Paula ha puesto la hipoteca», recibos de la conjunta)', 'tu parte de la casa («he pasado 600 a la casa»)')
    a.una('<br><b>🏡 Recibos de la casa:</b> por la mañana el día que se cobran, 3 días antes si falta dinero y 3 días después si no lo has marcado.', '')
    a.linea("['🏡 Tu parte de la casa','Una sola", "  ['🏡 Tu parte de la casa','Lo que pasas cada mes a la cuenta de la casa apúntalo como gasto en «Gastos Casa». No apuntes además cada recibo de la casa.'],")
    a.una("'; se reparte solo entre los gastos de la Casa'", "''")
    a.una("'Cuadrando la casa…'", "'Cuadrando tus cuentas…'")
    a.una('Personal y casa por separado, presupuesto de nómina a nómina', 'Presupuesto de nómina a nómina').una('🏡</b>Casa</div>', '🍿</b>Ocio</div>')
    a.una('<b>Dos libros</b><small>Lo tuyo y lo de casa nunca se mezclan</small>', '<b>Solo tuya</b><small>Tus cuentas y tus presupuestos, aparte</small>')
    # ahorro: sin la columna del préstamo de Raúl
    a.una('<th>Paula</th>', '').una("""'</td><td>'+(x.paula?eur0(x.paula):'—')+'</td><td>'+(x.int?""", """'</td><td>'+(x.int?""").una("""<td><b>'+eur0(sum('paula'))+'</b></td>""", '')
    a.una("""'. De esto, <b>Paula te devuelve '+eur(DA.paula)+'</b> (lo tienes en Patrimonio → Te deben); tu parte son '+eur(Math.max(0,tuya))+'. Al""", """'. Al""")
    a.una("""' · ritmo '+eur(F.mensual)+'/mes</div></div>';""", """' · ritmo '+eur(F.mensual)+'/mes</div><button class="linkb" onclick="editarFondo()">✏️ Cambiar el objetivo</button></div>';""")
    a.una("(i===0?devTotal:x.devuelto)", "x.devuelto").una("var d=i===0?devTotal:x.devuelto;", "var d=x.devuelto;")
    a.una("D.patrimonio.tedeben.slice(1).reduce", "D.patrimonio.tedeben.reduce").una("'Paula te debe (cuadrar cuentas)'", "'Te deben dinero'")
    # seguro del coche: cuenta todo lo apuntado más lo que ya había apartado antes de usar la app
    a.una("var coche=0, mov=D.movs.filter(function(m){ return m.amb!=='Casa'&&m.f>=ini; });\n  mov.forEach(", "var coche=ajn('seguro_coche_inicial',0), mov=D.movs.filter(function(m){ return m.amb!=='Casa'&&m.f>=ini; });\n  D.movs.filter(function(m){ return m.amb!=='Casa'; }).forEach(")
    a.una("<small>aportado desde '+dcorta(ini)+'</small>", "<small>lo apartado menos lo pagado</small>")
    # hipoteca: las cuotas se cuentan por el calendario (día 1 de cada mes)
    a.linea("var vistos={};", "  var p0=String(aj('hipoteca_primera','2026-11-01')); if(p0.length>10) p0=masDias(new Date(+new Date(p0)+432e5).toISOString().slice(0,10),0); var pagadas=hoy<p0?0:Math.min(n,(+hoy.slice(0,4)-+p0.slice(0,4))*12+(+hoy.slice(5,7)-+p0.slice(5,7))+(hoy.slice(8)>=p0.slice(8)?1:0));")
    a.linea("D.casa.registro.forEach(function(r){ if(r.tipo==='Gasto'&&norm(r.concepto)===norm(h.cat)) vistos", None).linea("var pagado=0; D.casa.registro", None)
    a.una("var pagadas=Object.keys(vistos).length, saldo=", "var saldo=")
    a.una("  return {cuota:cuota,pagadas:pagadas,saldo:saldo", "  var pagado=intT+capT;\n  return {cuota:cuota,pagadas:pagadas,saldo:saldo")
    a.una("'según el libro de la casa'", "'las cuotas cobradas hasta hoy'").una('Cuenta las cuotas pagadas desde la cuenta conjunta (libro de la casa).', 'Las cuotas se cuentan solas, el día 1 de cada mes.')
    # primeros pasos, hasta que haya apuntes
    a.una("var h=avisoFallidos()+avisoCobro()", "var h=avisoFallidos()+primerosPasos()+avisoCobro()", 2)
    a.una('\nfunction vInicio(){', '''
function primerosPasos(){
  var sal=D.saldos.some(function(s){ return Math.abs(s.imp)>0.004; }), pre=D.cats.some(function(c){ return c.b!=='ingreso'&&c.p>0; })||Object.keys(A).some(function(k){ return /^presupuesto_\\d/.test(k)&&A[k]; }), con=D.movs.length>0;
  if(con&&sal) return '';
  function f(ok,t,s,at){ return '<div class="line" '+at+' style="cursor:pointer"><div class="n"><b>'+(ok?'✅ ':'')+t+'</b><small>'+s+'</small></div><div class="v">›</div></div>'; }
  if(con) return '<div class="card" style="border-color:var(--acc)"><b>👋 Hola, Paula. Tus movimientos ya están aquí</b>'+
    f(false,'Falta poner el saldo de tus cuentas','lo que dice el banco ahora; toca cada cuenta','data-tab="patrimonio"')+
    '<div class="note" style="margin-top:8px">Hasta entonces, «Tu dinero ahora» y tus ahorros salen a 0 €.</div></div>';
  return '<div class="card" style="border-color:var(--acc)"><b>👋 Hola, Paula. Tres pasos y lista</b>'+
    f(sal,'1 · Pon el saldo de tus cuentas','lo que dice el banco hoy; toca cada cuenta','data-tab="patrimonio"')+
    f(pre,'2 · Rellena tus presupuestos','gastos fijos, variables y ahorro de cada mes','data-tab="sobres"')+
    f(false,'3 · Apunta tu próxima nómina','con ella se reparte el mes y sale tu ocio de cada semana','onclick="abrirAsistente(false)"')+
    '<div class="note" style="margin-top:8px">Tu mes va del 28 al 27. Si cobras otro día, toca las fechas de arriba.</div></div>';
}
function editarFondo(){
  var t=prompt('¿Cuánto quieres tener en tu fondo de emergencia? (€)',String(D.fnd.objetivo).replace('.',',')); if(t===null) return;
  var v=num(t); if(!(v>0)) return aviso('Pon un importe mayor que 0',true);
  enviar('guardarFondo',[v],'✓ Objetivo del fondo: '+eur0(v));
}
function vInicio(){''')
    # Ámbito «No cuenta» (columna E de MOVIMIENTOS): el apunte se ve, pero no suma en ningún sitio
    a.t = re.sub(r"\b([mx])\.amb(===|!==)'Casa'", r"\1.amb\2'No cuenta'", a.t)
    a.una("D.movs.filter(function(m){ return m.amb==='No cuenta'; }).forEach(function(m){\n    var c=null;", "[].forEach(function(m){\n    var c=null;")
    a.una("txt:'Libro de la casa: no toca tu presupuesto'}", "txt:'Anulado: se ve, pero no cuenta en ningún sitio'}")
    a.una("(casa?' <span class=\"chip warn\">casa</span>':'')", "(casa?' <span class=\"chip warn\">no cuenta</span>':'')").una("(m.amb==='No cuenta'&&m.libro!=='casa'?'rojo-f':'')", "(m.amb==='No cuenta'?'nocta':'')")
    a.una("if(m.libro==='casa'||m.libro==='traspaso') return; if(m.tipo==='Ingreso') tot.ing", "if(m.amb==='No cuenta'||m.libro==='traspaso') return; if(m.tipo==='Ingreso') tot.ing")
    a.una(":root{color-scheme:dark}\n", ":root{color-scheme:dark}\ntr.nocta td{opacity:.55}tr.nocta td b{text-decoration:line-through}\n")
    a.una("m.libro==='casa'?'Casa':'Personal'", "m.amb||'Personal'")
    # su primer mes con la app empezó el 21/12/2026
    a.una("p.ini<'2026-12-22'", "p.ini<'2026-12-21'")
    for x, y in RESTO: a.una(x, y)
    a.una("ret=x.tipo==='Gasto'&&c.b==='ahorro';", "ret=x.tipo==='Gasto';").una("ret?'Lo pasas a'", "ret?'¿Lo apartas en otra cuenta?'").una("'— no va a otra cuenta'", "'— No, está gastado'")
    a.funcion('colchonApuntes', None).una("  var M=colchonHoy();\n", "  var M=0;\n").funcion('colchonHoy', None)
    a.linea('data-colchon="1"', None).linea("if(d.colchon)", None)
    a.una("    '<div class=\"din-sec\">Para qué es cada euro</div>'+", "    (R.previo?'<div class=\"note\" style=\"margin-top:10px\">A repartir este mes: '+eur(R.ingresos)+' cobrados '+(R.previo<0?'−':'+')+' '+eur(Math.abs(R.previo))+' que '+(R.previo<0?'faltaban':'quedaban')+' del mes anterior = <b>'+eur(R.ingresos+R.previo)+'</b></div>':'')+\n    '<div class=\"din-sec\">Para qué es cada euro</div>'+")
    a.una('piden tus presupuestos y el colchón', 'piden tus presupuestos').una('presupuestos y colchón piden más de lo que tienes. Si la cuenta coincide con tu banco no falta ningún apunte: ajusta el colchón o un presupuesto', 'los presupuestos piden más de lo que tienes. Comprueba que cada cuenta coincide con tu banco')
    a.una(" más el resto del mes anterior, '+eur(X.M)+'.'", ".'")
    a.una("lo que cobraste en la semana 1 − presupuestos", "lo que cobraste en la semana 1'+(R.previo?' + '+eur(R.previo)+' del mes anterior':'')+' − presupuestos")
    # préstamos (PATRIMONIO 45-46): lo pendiente baja con cada gasto en «Préstamo <quién>»
    a.una("\nfunction patrimonio(){", '''
function cuotasDe(x){ return D.movs.filter(function(m){ return m.amb!=='No cuenta'&&m.tipo==='Gasto'&&norm(m.cat)==='prestamo'+norm(x.aquien); }).sort(function(a,b){ return a.f<b.f?-1:a.f>b.f?1:0; }); }
function cuentaCuotas(x,pend,quedan){
  var L=cuotasDe(x), r=x.prestado-x.ya, P=PER[perIdx(hoy)], nm=function(p){ return p?p.nombre+' '+p.anio:''; };
  var u=L.length?perDe(L[L.length-1].f,PER):null, esta=P&&L.some(function(m){ return m.f>=P.ini&&m.f<=P.fin; }), fin='';
  if(quedan&&(u||P)){ var k=u?u.anio*12+u.mes-1+quedan:P.anio*12+P.mes-2+quedan; fin=MES[k%12].toLowerCase()+' de '+Math.floor(k/12); }
  var h=L.map(function(m,i){ r=Math.max(0,Math.round((r-m.imp)*100)/100);
    return '<div class="line"><div class="n"><b>'+(i+1)+'ª cuota · '+esc(nm(perDe(m.f,PER)))+'</b><small>'+dmy(m.f)+' · quedaron '+eur(r)+'</small></div><div class="v ok">'+eur(m.imp)+'</div></div>'; }).reverse().join('');
  return '<details class="cuadre"><summary>📒 Cuotas devueltas <span class="chip">'+L.length+'</span></summary>'+
    (P&&pend>0?'<div class="line"><div class="n"><b>Cuota de '+esc(P.nombre.toLowerCase())+'</b></div><div class="v '+(esta?'ok':'warn')+'">'+(esta?'✓ pagada':'por pagar · '+eur(Math.min(x.cuota||pend,pend)))+'</div></div>':'')+h+
    (fin?'<div class="note">Con una cuota al mes terminas en '+fin+'.</div>':'')+'</details>';
}
function deudaViva(x){
  if(!(x.prestado>0)) return {pend:x.imp};
  var dev=x.ya+cuotasDe(x).reduce(function(s,m){ return s+m.imp; },0);
  dev=Math.round(dev*100)/100; return {pend:Math.max(0,Math.round((x.prestado-dev)*100)/100),dev:dev};
}
function filaDeuda(x){
  var v=deudaViva(x); if(v.dev===undefined) return '<div class="line"><div class="n"><b>'+esc(x.n)+'</b></div><div class="v">'+eur(v.pend)+'</div></div>';
  var q=x.cuota>0?Math.ceil(v.pend/x.cuota-1e-9):0;
  return '<div class="line"><div class="n"><b>'+esc(x.n)+'</b><small>'+eur(x.prestado)+' prestados · '+eur(v.dev)+' devueltos'+(v.pend<0.005?' · ✓ terminado':q?' · quedan '+q+' cuota'+(q>1?'s':'')+' de '+eur(x.cuota):'')+'</small></div><div class="v">'+eur(v.pend)+'</div></div>'+bar(v.dev,x.prestado,true)+cuentaCuotas(x,v.pend,q);
}
function patrimonio(){''')
    a.una(".reduce(function(s,x){return s+x.imp;},0)+D.coche.pendiente;", ".reduce(function(s,x){return s+deudaViva(x).pend;},0)+D.coche.pendiente;")
    a.una(".map(function(x){ return fila(x.n,x.imp); }).join('')+'</div>';", ".map(filaDeuda).join('')+'<div class=\"note\">Apunta cada cuota como gasto en su categoría («Préstamo Raúl», «Préstamo Papá») y lo que debes baja solo.</div></div>';")
    # primera vez: Paula crea su usuario y su contraseña con el código de un solo uso de su hoja (AJUSTES, codigo_alta)
    a.una('\nfunction pintarLogin(msg, pedirCodigo){', '''
var ALTA_VISTA=false;
function mirarAlta(){
  if(ALTA_VISTA) return; ALTA_VISTA=true;
  try{ if(localStorage.getItem('alta')) return; }catch(e){}
  google.script.run.withSuccessHandler(function(r){
    if(!r||!r.ok) return;
    if(r.configurado){ try{ localStorage.setItem('alta','1'); }catch(e){} return; }
    if(!S.token) pintarAlta();
  }).withFailureHandler(function(){}).accesoEstado();
}
function pintarAlta(){
  $('#app').innerHTML='<div class="centro"><div style="width:100%;max-width:380px;padding:24px 0">'+logoAcceso(false)+'<h2 style="text-align:center;margin:6px 0 2px">Hola, Paula 👋</h2>'+
    '<p class="lbl" style="text-align:center;margin:0 0 18px">Crea tu acceso. Solo se hace una vez.</p><div class="card">'+
    '<label>Código de activación</label><input id="al_c" autocapitalize="characters" autocorrect="off" autocomplete="off" spellcheck="false">'+
    '<label>Tu usuario</label><input id="al_u" autocapitalize="off" autocorrect="off" autocomplete="username" spellcheck="false" maxlength="30">'+
    '<label>Tu contraseña</label><input id="al_p" type="password" autocomplete="new-password">'+
    '<label>Repítela</label><input id="al_p2" type="password" autocomplete="new-password">'+
    '<label>Tu correo (para avisos y seguridad)</label><input id="al_m" type="email" autocapitalize="off" autocomplete="email">'+
    '<p class="note">10 caracteres o más, con letras y números. Nadie más la ve: se guarda cifrada.</p>'+
    '<p class="bad" id="al_e" role="alert" style="font-size:13px;margin:12px 0 0"></p><button class="btn" id="al_ok" onclick="crearAlta()">Crear mi acceso</button></div></div></div>';
}
function crearAlta(){
  var v=function(i){ return $('#al_'+i).value; }, mal=function(t){ $('#al_e').textContent=t; boton('#al_ok'); };
  if(v('p')!==v('p2')) return mal('Las dos contraseñas no son iguales');
  boton('#al_ok','Creando…');
  google.script.run.withSuccessHandler(function(r){
    if(!r||!r.ok) return mal((r&&r.error)||'No se ha podido crear');
    try{ localStorage.setItem('alta','1'); }catch(e){}
    pintarLogin(); setTimeout(function(){ var u=$('#l_u'); if(u) u.value=''; },0);
  }).withFailureHandler(function(e){ mal('Error: '+e.message); }).crearAcceso(v('c'),v('u'),v('p'),v('m'),infoDispositivo());
}
function pintarLogin(msg, pedirCodigo){
  mirarAlta();''')
    graficos(a)
    blindar_app(a)
    # almacenamiento propio: la app de Raúl vive en la misma dirección web
    a.t = re.sub(r"((?:local|session)Storage\.(?:get|set|remove)Item\(')", r"\1pau_", a.t)
    a.todas('Mis Finanzas', NOMBRE)
    return a.t

# ═══ Servidor ═══
def servidor(t):
    s = T(t)
    s.todas("per: 'Raúl'", "per: 'Paula'").todas("m.per || 'Raúl'", "m.per || 'Paula'").una("m.per || r[9] || 'Raúl'", "m.per || r[9] || 'Paula'")
    s.funcion('leerCasa_', "function leerCasa_() { return { fijos: [], registro: [], categorias: [], cuentas: [], personas: ['Paula'] }; }   // la app de Paula no lleva el libro de la casa")
    s.linea('function esParteCasa_(m)', "function esParteCasa_() { return false; }   // «Gastos Casa» es un gasto normal: aquí no se reparte")
    s.funcion('parteCasa_', 'function parteCasa_() { return null; }')
    for f in ['guardarCasa', 'cobrarRecibo', 'aportarCasa', 'guardarFijoCasa', 'editarCasa', 'borrarCasa']: s.una('    %s: %s,\n' % (f, f), '')
    s.una('    guardarColchon: guardarColchon,\n', '    guardarColchon: guardarColchon,\n    guardarFondo: guardarFondo,\n')
    s.una('    entrar: entrar,\n', '    entrar: entrar,\n    accesoEstado: accesoEstado,\n    crearAcceso: crearAcceso,\n')
    s.una('\nfunction accesoConfigurado_() {', '''
/** Desde el editor, UNA vez: da los permisos y deja en AJUSTES el código con el que Paula crea su acceso. */
function generarAlta() {
  if (accesoConfigurado_()) { console.log('Paula ya tiene su acceso creado.'); return; }
  var abc = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Utilities.getUuid()), c = '';
  for (var i = 0; i < 12; i++) c += (i && i % 4 === 0 ? '-' : '') + abc.charAt((b[i] & 255) % abc.length);
  ponerAjuste_(mapaAjustes_(), 'codigo_alta', c, 'Código de un solo uso para que Paula cree su acceso. Se borra solo al usarlo');
  Session.getEffectiveUser().getEmail(); MailApp.getRemainingDailyQuota();
  console.log('Código guardado en AJUSTES (codigo_alta).');
}
/** Desde el editor: apunta 1 céntimo, comprueba fórmulas y saldo, y lo borra. */
function probarApunte() {
  if (!soloDueno_()) return;
  var tk = nuevaSesion_(), antes = leerTodo_(), cta = 'Cuenta NoCuenta ING', sal = function (d) { return d.saldos.filter(function (s) { return s.n === cta; })[0].imp; };
  var r = guardarMovimientos(tk, [{ f: antes.hoy, tipo: 'Gasto', cat: 'Ocio Personal 💲', cta: cta, imp: 0.01, nota: 'Prueba (se borra sola)' }]);
  SpreadsheetApp.flush();
  var v = hoja_('MOVIMIENTOS').getRange(2, 1, 1, 12).getDisplayValues()[0];
  console.log('guardar ' + (r.ok ? 'bien' : r.error) + ' · fila: ' + v.join(' | ') + ' · saldo ' + sal(antes) + ' → ' + sal(r.d));
  var b = borrarMovimiento(tk, 2, huella_(antes.hoy, 0.01, 'Ocio Personal 💲'));
  console.log('borrar ' + (b.ok ? 'bien' : b.error) + ' · quedan ' + leerTodo_().movs.length + ' apuntes · saldo ' + sal(leerTodo_()));
  salir(tk);
}
function accesoEstado() { return { ok: true, configurado: accesoConfigurado_() }; }
function crearAcceso(codigo, usuario, password, correo, info) {
  var c = CacheService.getScriptCache(), n = parseInt(c.get('alta_fallos') || '0', 10);
  if (n >= 10) return { ok: false, error: 'Demasiados intentos. Espera 15 minutos.' };
  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (e) { return { ok: false, error: 'Ocupado, prueba otra vez' }; }
  try {
    if (accesoConfigurado_()) return { ok: false, error: 'El acceso ya está creado. Recarga la página y entra.' };
    var lim = function (x) { return String(x || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }, bueno = lim(leerAjuste_('codigo_alta'));
    if (bueno.length < 12 || !iguales_(lim(codigo), bueno)) { c.put('alta_fallos', String(n + 1), 900); return { ok: false, error: 'El código de activación no es correcto' }; }
    var u = String(usuario || '').trim(), m = String(correo || '').trim();
    if (!/^[\\wñáéíóúü.-]{3,30}$/i.test(u)) return { ok: false, error: 'El usuario debe tener de 3 a 30 letras o números, sin espacios' };
    if (m && (!/^[\\w.+-]+@[\\w-]+(\\.[\\w-]+)+$/.test(m) || /^[+-]/.test(m) || m.length > 100)) return { ok: false, error: 'Revisa el correo' };
    var fallo = passwordDebil_(password, u); if (fallo) return { ok: false, error: fallo };
    var aj = mapaAjustes_();
    if (m) ponerAjuste_(aj, 'aviso_email', m, 'Correo al que llegan los avisos de la app');
    guardarPassword_(password);
    PropertiesService.getScriptProperties().setProperties({ usuario: u, generacion: String(Date.now()) });
    ponerAjuste_(aj, 'codigo_alta', '', '');
    registrar_('Acceso creado', 'usuario ' + u, texto_(info, 200));
    return { ok: true };
  } finally { try { lock.releaseLock(); } catch (e) {} }
}
function accesoConfigurado_() {''')
    s.una('\nfunction guardarColchon(', '''
function guardarFondo(token, valor) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  if (typeof valor !== 'number' || !isFinite(valor) || valor <= 0 || valor > MAX_IMPORTE) return { ok: false, error: 'Importe no válido' };
  return guardarAjuste(token, 'fondo_objetivo', Math.round(valor * 100) / 100);
}
function guardarColchon(''')
    s.una('    if (esCasa) {', '    if (esCasa && ctasCasa.length) {')
    # hoja sin apuntes: las fórmulas de Año / Periodo / Semana no se pueden copiar de otra fila
    s.una("  if (ref) h.getRange(2, 2, n, 3).setFormulasR1C1(repetir_(ref[0], n));", "  h.getRange(2, 2, n, 3).setFormulasR1C1(repetir_(ref ? ref[0] : FORMULAS_MOV_, n));")
    per = '(CONFIG!R16C4:R200C4<=INT(RC1))*(CONFIG!R16C5:R200C5>=INT(RC1))'
    ini = 'INDEX(CONFIG!R16C4:R200C4;MATCH(1;%s;0))' % per
    dom = '(%s+MOD(7-WEEKDAY(%s;2);7))' % (ini, ini)
    forms = ['=IF(RC1="";"";IFERROR(INDEX(CONFIG!R16C%d:R200C%d;MATCH(1;%s;0));%s(INT(RC1))))' % (c, c, per, f) for c, f in ((1, 'YEAR'), (2, 'MONTH'))]
    forms.append('=IF(RC1="";"";IFERROR(MIN(CONFIG!R9C2;IF(INT(RC1)<=%s;1;1+CEILING((INT(RC1)-%s)/7;1)));""))' % (dom, dom))
    s.una('\nfunction rellenarFormulas_(', '\nvar FORMULAS_MOV_ = [' + ',\n  '.join("'" + f + "'" for f in forms) + '];\nfunction rellenarFormulas_(')
    # lo que se dice al apuntar
    s.linea('var PRESTAMO_PAULA_RE_ =', 'var PRESTAMO_PAULA_RE_ = /(?!)/;').linea('var PRESTAR_PAULA_RE_ =', 'var PRESTAR_PAULA_RE_ = /(?!)/;')
    s.linea("[PRESTAR_PAULA_RE_, 'ahorro para casa'", r"  [/\b(prestamo|cuota) (de |a |con |para )?raul\b|\braul\b.{0,30}\bprestamo\b|\bprestamo\b.{0,30}\braul\b/, 'prestamo raul', 'Gasto', 40]," + "\n" + r"  [/\b(prestamo|cuota) (de |del |a |al |con |para )?(mi )?(padre|papa)\b|\b(padre|papa)\b.{0,30}\bprestamo\b|\bprestamo\b.{0,30}\b(padre|papa)\b/, 'prestamo papa', 'Gasto', 40],")
    s.linea("[/\\bseguro (del? )?coche\\b/, 'seguro de coche', null],", r"  [/\bseguro (del? )?coche\b/, 'seguro de coche', null]," + "\n" + r"  [/\b(financiacion|cuota|letra|prestamo) (del? )?coche\b/, 'financiacion coche', 'Gasto', 12],")
    s.linea("[PRESTAMO_PAULA_RE_, 'prestamo paula'", r"  [/\b(gastos|mi parte)( de)?( la)? casa\b|\b(a|para|en) (la )?(cuenta )?(de (la )?)?(casa|conjunta)\b/, 'gastos casa', 'Gasto', 12],")
    s.linea(r"\bprestamo\b.{0,20}\bpaula\b/, 'prestamo paula', 'Ingreso'],", None)
    s.una(r'\bpor (paula|mi (madre', r'\bpor (raul|mi (madre').una(r'[/\b(paula|[a-z]+) me (ha |han )?(devuelto', r'[/\b(raul|[a-z]+) me (ha |han )?(devuelto')
    s.linea("'seguro de vida paula'], [", "  [/\\b(luz|electricidad|agua|internet|fibra|comunidad|ibi|basuras?|hipoteca|seguro de vida|seguro (de )?(hogar|casa))\\b/, 'gastos casa', 'Gasto', 3],")
    s.una("var tipo = tipoDelTexto_(s) || tipoGlobal,", "var tipo = tipoDelTexto_(s) || (cat && tipoRegla[cat]) || tipoGlobal,")   # «la nómina 1500 y cena 20»
    s.una("saldos.push({ n: txt_(r[0]), banco: txt_(r[1]),", "saldos.push({ n: txt_(r[0]), ent: txt_(r[1]),").una("var b = s.banco || 'Otros';", "var b = s.ent || 'Otros';")
    s.una("aquien: txt_(x[1]), imp: num_(x[3]) }", "aquien: txt_(x[1]), imp: num_(x[3]), prestado: num_(x[2]), ya: num_(x[4]), cuota: num_(x[5]) }")
    s.una("m.amb === 'Casa'", "m.amb === 'No cuenta'").todas("m.amb!=='Casa'", "m.amb!=='No cuenta'").todas("m.amb==='Casa'", "m.amb==='No cuenta'")
    s.una("txt:'Libro de la casa: no toca tu presupuesto'}", "txt:'Anulado: se ve, pero no cuenta en ningún sitio'}")
    s.una("  (movs || []).forEach(function (m) {\n    efectosMov_(m)", "  (movs || []).forEach(function (m) {\n    if (m.amb === 'No cuenta') return;\n    efectosMov_(m)")
    s.una("p.ini<'2026-12-22'", "p.ini<'2026-12-21'")
    for x, y in RESTO: s.una(x, y)
    s.una("  if (saldosCalcOn_(aj)) aplicarCalculo_(saldos, efectosDe_(movs, casaL.registro, trasL),", "  var restos = {}, efsT = efectosDe_(movs, casaL.registro, trasL);\n  if (saldosCalcOn_(aj)) aplicarCalculo_(saldos, efsT,")
    s.una("\n  return {\n    ajustes: aj, cats: cats,", '''  if (saldosCalcOn_(aj)) periodos.forEach(function (p) {
    if (p.ini < '2026-12-21' || p.ini > hoyIso) return;
    var v = 0; saldos.forEach(function (s) { if ([txt_(aj.nomina_cuenta) || 'Cuenta Nomina ING', txt_(aj.ocio_cuenta) || 'Cuenta NoCuenta ING', 'Efectivo'].indexOf(s.n) >= 0) v += s.imp - sumaDesde_(efsT, s.n, p.ini); });
    restos[p.ini] = Math.round(v * 100) / 100;
  });

  return {
    restos: restos, ajustes: aj, cats: cats,''')
    # agente (solo si algún día se le pone clave)
    s.linea("'Eres el agente de finanzas de Raúl", "    'Eres el agente de finanzas de Paula en su app «Finanzas de Paula». Español de España, de tú, breve.',")
    s.una('traspasos, aportaciones a la casa, devoluciones de Paula)', 'traspasos)')
    s.linea("'1. Dos libros separados:", "    '1. Libro siempre «personal» (o «traspaso» entre sus cuentas). Vive con Raúl; la cuenta de la casa no se lleva aquí.',")
    s.una('(paga algo de Paula y se lo devuelve', '(paga algo de Raúl y se lo devuelve').una('su parte a su categoría real, la de Paula a Adelantos', 'su parte a su categoría real, la de Raúl a Adelantos')
    s.linea("'6. Casa: aportaciones = Ingreso", "    '6. Lo que pasa a la cuenta de la casa = Gasto de «Gastos Casa 🏠» desde la Nómina.',")
    s.una('NO preguntes: Raúl ve', 'NO preguntes: Paula ve').una('propuesta que Raúl confirma', 'propuesta que Paula confirma')
    s.linea("'CASA · aportación mensual por concepto", None).linea("fijos || '(sin datos)',", None)
    s.linea("'ÚLTIMOS APUNTES CASA", None).linea("ultCasa || '(ninguno)'", None).una("    ult || '(ninguno)',", "    ult || '(ninguno)'")
    s.una("enum: ['personal', 'casa', 'traspaso']", "enum: ['personal', 'traspaso']").una("enum: ['Raúl', 'Paula', 'Ambos']", "enum: ['Paula']")
    s.una("Texto breve para Raúl", "Texto breve para Paula").una("Respuesta para Raúl", "Respuesta para Paula")
    s.una("'Libro (personal / casa)'", "'Libro (siempre personal)'").una("var lib = /casa/i.test(txt_(filas[i][2])) ? 'casa' : 'personal';", "var lib = 'personal';").una("var libro = /conjunta/i.test(g) ? 'casa' : 'personal';", "var libro = 'personal';")
    s.una("'PANEL AHORRO', 'CASA', 'PATRIMONIO'", "'PANEL AHORRO', 'PATRIMONIO'")
    s.una("'; se reparte solo entre los gastos de la Casa'", "''")
    blindar(s)
    s.todas('github.io/mis-finanzas/', 'github.io/mis-finanzas/paula/').todas('Mis Finanzas', NOMBRE).una('Hoja: "Control Financiero Total v2"', 'Hoja: "Control Financiero · Paula"')
    return s.t

def blindar_app(a):
    a.una("if(tk){ S.token=tk; cargar(); }", "if(esAltaGestor()){ pintarAltaGestor(); } else if(tk){ S.token=tk; cargar(); }")
    a.una("  D=d; A=d.ajustes||{}; hoy=d.hoy;", "  D=d; A=d.ajustes||{}; hoy=d.hoy; if(d.gestor!==undefined) S.gestor=d.gestor;")
    # cada apunte lleva su número: si se reenvía, el servidor no lo repite
    a.una("function alInstante(fn,args,v,okMsg,ok,ko){\n", "function alInstante(fn,args,v,okMsg,ok,ko){\n  if(/^(apuntar|guardarMovimientos|agenteConfirmar)$/.test(fn)&&args.length<2) args=args.concat([ridNuevo()]);\n")
    a.una(".agenteConfirmar(S.token,it);", ".agenteConfirmar(S.token,it,ridNuevo());")
    a.una("      render(); if(ok) ok(r); return;", "      render(); if(r.mes) aviso('✓ Nómina apuntada: '+r.mes+' empieza hoy',false,4000); if(ok) ok(r); return;")
    a.una("return esc(x.txt||'Apunte'); }).join(' · ')+'. No llegaron a tu hoja (sin conexión o error).</p>'", "return esc(x.txt||'Apunte')+(x.err?' ('+esc(x.err)+')':''); }).join(' · ')+'. No están en tu hoja. Si reintentas, no se repiten.</p>'")
    # lo imposible no se pregunta: se para
    a.una(" W.push('La cuenta '+k.replace(/^Cuenta /,'')+' se quedaría en '+eur(v)+'. ¿Seguro que lo pagaste con esa cuenta?'); });", " W.neg=1; });\n  var no=imposible(L.concat(tras||[]),sal); if(no){ alert('✋ No se puede apuntar así\\n\\n'+no); return false; }")
    a.linea('''El banco tiene razón: poner '+eur(banco)''', "    pistaOtraCuenta(cuenta,dif)+pieDescuadre(cuenta,dif,banco);")
    a.una(":'<div class=\"mut\" style=\"font-size:13px\">No veo ningún apunte que lo explique solo", ":pistaOtraCuenta(cuenta,dif)?'':'<div class=\"mut\" style=\"font-size:13px\">No veo ningún apunte que lo explique solo")
    # Inicio: gestor y recordatorios
    a.una("$('#app').innerHTML = top + ((esPC()", "$('#app').innerHTML = top + bandaGestor() + ((esPC()")
    a.una("avisoFallidos()+primerosPasos()+", "avisoFallidos()+primerosPasos()+recordatorios()+", 2)
    # Apple Pay: confirmar en un toque
    a.una("    R.slice(0,6).map(movLine).join('')+", "    R.slice(0,6).map(function(m){ return movLine(m)+(m.fila?'<div class=\"row\" style=\"justify-content:flex-end;padding-bottom:10px\"><span class=\"lbl\">'+esc(limpia(m.cat))+' · '+esc(m.cta.replace(/^Cuenta /,''))+'</span><button class=\"btn sm\" data-bl=\"wok\" data-fila=\"'+m.fila+'\">✓ Está bien</button></div>':''); }).join('')+")
    # asistente: pagos del mes sin apuntar
    a.una("      '<div class=\"ejs\">'+ejs.map(", "      pagosHTML()+'<div class=\"ejs\">'+ejs.map(")
    a.una("  var h='<div class=\"card hero\"><div class=\"lbl\">🐷 Ahorro real hoy</div>", "  var h=tarjetaPuedes()+'<div class=\"card hero\"><div class=\"lbl\">🐷 Ahorro real hoy</div>")
    a.una("      avisosHTML()+\n", "      avisosHTML()+\n      (S.gestor?'':'<button class=\"btn sec\" data-bl=\"ayuda\">🙋 Pedir ayuda a Raúl</button>')+\n")
    # un presupuesto que deja el ocio en negativo se avisa antes de guardarlo
    a.una("  S.modal=null; render(); aviso('✓ Presupuesto de '+limpia(n)", "  var Rn=calc(M); if(!Rn.espera&&Rn.resto<-0.005&&hoy>=M.ini&&!confirm('⚠️ Con este presupuesto repartes '+eur(-Rn.resto)+' más de lo que tienes en '+M.nombre+' y no te queda ocio.\\n\\n¿Lo guardo así?')){ A=D.ajustes=antes.aj; CAT[n].p=antes.p; CAT[n].b=antes.b; D.cats.forEach(function(c){ if(c.n===n){ c.p=antes.p; c.b=antes.b; } }); return render(); }\n  S.modal=null; render(); aviso('✓ Presupuesto de '+limpia(n)")
    a.una("/* ═══════════════ arranque ═══════════════ */", leer('tools', 'paula', 'blindaje.js') + "\n/* ═══════════════ arranque ═══════════════ */")

def graficos(a):
    # un solo componente de gráficos: tools/paula/graficos.js
    a.funcion('graficoAnual', None).funcion('grafBarras', None)
    a.una("/* ── Gráfico de barras agrupadas en SVG ── */\n", "")
    a.linea(".graf{width:100%", leer('tools', 'paula', 'graficos.css').rstrip('\n'))
    a.linea(".leyenda{display:flex", None).linea(".leyenda i{", None)
    a.una("/* ═══════════════ arranque ═══════════════ */", leer('tools', 'paula', 'graficos.js') + "\n/* ═══════════════ arranque ═══════════════ */")
    def tramo(ini, fin, nuevo):
        if a.t.count(ini) != 1: sys.exit('build_paula: gráfico, hay %d: %s' % (a.t.count(ini), ini[:60]))
        i = a.t.index(ini); j = a.t.index(fin, i) + len(fin); a.t = a.t[:i] + nuevo + a.t[j:]
    tramo("    '<div class=\"sem\">'+R.sem.map(function(v,i){", "}).join('')+'</div></div>'+", "    graficoSemanas(R,sNow)+'</div>'+")
    tramo("      '<div class=\"sem\" style=\"height:150px\">'+R.sem.map(function(v,i){", "}).join('')+'</div>'+", "      graficoSemanas(R,sNow)+")
    tramo("    '<div class=\"card\"><div class=\"row\"><b>📈 Evolución · últimos '", "],et,220)+'</div>'+", "    tarjetaEvolucion()+")
    tramo("  // evolución de los últimos 12 periodos\n", "va.push(Ri.ahorro); }\n", "")
    a.una("  h+='<h1>Lo que queda de tus presupuestos</h1>", "  h=h.replace(/<div class=\"cols\"><div>$/,'')+tarjetaEvolucion()+'<div class=\"cols\"><div>';\n  h+='<h1>Lo que queda de tus presupuestos</h1>")
    a.una("Mes a mes · toca o pasa por un mes para ver sus cifras", "Mes a mes · toca un mes para ver sus cifras y un nombre para ocultarlo")

def blindar(s):
    # 12 · blindaje: cada función que guarda pasa a llamarse …Base_ y la sustituye la de tools/paula/blindaje.gs
    for f in ['guardarMovimientos', 'apuntar', 'agenteConfirmar', 'editarMovimiento', 'borrarMovimiento', 'editarTraspaso', 'borrarTraspaso', 'guardarPresupuesto', 'guardarSaldo',
              'cambiarPassword', 'prepararDosPasos', 'activarDosPasos', 'desactivarDosPasos']:
        s.una('\nfunction %s(token' % f, '\nfunction %sBase_(token' % f)
    s.funcion('avisoOcio_', leer('tools', 'paula', 'ocio.gs').rstrip('\n')).funcion('avisoRecibosDiario', None)
    s.una("    accesoEstado: accesoEstado,\n", "    accesoEstado: accesoEstado,\n    crearGestor: crearGestor,\n    pedirAyuda: pedirAyuda,\n")
    s.una("function nuevaSesion_() {", "function nuevaSesion_(gestor) {").una("JSON.stringify({ gen: generacion_(), ini: Date.now() })", "JSON.stringify({ gen: generacion_(), ini: Date.now(), g: gestor ? 1 : 0 })")
    s.una("  if (usuario.trim().toLowerCase() !== u.toLowerCase()", "  if (gestorCorrecto_(usuario, password)) { c.remove('fallos'); registrar_('Entrada de Raúl (gestor)', 'contraseña', info); return { ok: true, token: nuevaSesion_(true), minutos: SESION_MIN }; }\n  if (usuario.trim().toLowerCase() !== u.toLowerCase()")
    s.una("gen: gen });\n  if (l.length > 10)", "gen: gen, g: esGestor_(token) ? 1 : 0 });\n  if (l.length > 10)")
    s.una("(dosPasosActivo_() ? ' + código' : ''), texto_(info, 200));\n  return { ok: true, token: nuevaSesion_(), minutos: SESION_MIN };", "(dosPasosActivo_() ? ' + código' : ''), texto_(info, 200));\n  return { ok: true, token: nuevaSesion_(encontrado.g === 1), minutos: SESION_MIN };")
    s.una("    var d = leerTodo_();\n    escribirSaldosHoy_(d);", "    var d = leerTodo_(); d.gestor = esGestor_(token);\n    escribirSaldosHoy_(d);")
    s.una("if (forzar === true || !vivo || Math.abs(dif) < 0.005) {", "if (forzar === true || (!vivo && Math.abs(app) < 0.005 && !num_(v[i][3])) || Math.abs(dif) < 0.005) {")   # solo el primer saldo se acepta sin comparar
    # Apple Pay: un pago ya hecho se apunta siempre; si la cuenta no cuadra, se pide revisar
    s.una("var item, revisar = !t.segura, cat;", "var sc = d.saldos.filter(function (x) { return x.n === cuenta; })[0], item, revisar = !t.segura || (!!sc && !devolucion && sc.imp - imp < -0.004), cat;")
    s.una("try { r = agenteConfirmar(tk, [item]); } finally { salir(tk); }", "try { EN_GUARDA_ = true; r = agenteConfirmar(tk, [item]); } finally { EN_GUARDA_ = false; salir(tk); }")
    s.una("    cache.put(ck, '1', 180);", "    cache.put(ck, '1', 180); tarjetaVista_(comercio, imp, p.tarjeta);")
    # asistente: su compra de comida va por la cuenta conjunta (ya apartada), así que un súper con su tarjeta es ocio
    s.una("mercadona|lidl|lidel|ahorramas|carrefour|alcampo|aldi|eroski|dia market|supermercado|super|la compra|hacer la compra)\\b/, 'comida casa'", "comida (de |para )?(la )?casa|compra (de |para )(la )?casa|compra conjunta)\\b/, 'comida casa'")
    s.una("[/\\b(cine|bar|", "[/\\b(mercadona|lidl|ahorramas|carrefour|alcampo|aldi|eroski|supermercado|super|la compra|cine|bar|")
    s.una("enlazarDeudas_(it, texto, d); regaloConPresupuesto_(it, d);", "enlazarDeudas_(it, texto, d); regaloConPresupuesto_(it, d); apartado_(it, texto);")
    s.t = s.t.rstrip('\n') + '\n\n' + leer('tools', 'paula', 'blindaje.gs')

if __name__ == '__main__':
    A = app(leer('apps-script', 'App.html')); guardar(A, 'paula', 'apps-script', 'App.html')
    guardar(servidor(leer('apps-script', 'Codigo.gs')), 'paula', 'apps-script', 'Codigo.gs')
    i = T(app(leer('index.html')))
    i.t = re.sub(r"var API_DEF = '[^']*'", "var API_DEF = '%s'" % API, i.t)
    nq = i.t.count('<button class="btn sec" id="btnServidor">Cambiar la direcci\\u00f3n del servidor</button>'); i.t = i.t.replace('<button class="btn sec" id="btnServidor">Cambiar la direcci\\u00f3n del servidor</button>', '')   # podría dejarla sin app
    if nq != 1: sys.exit('build_paula: botón de la dirección del servidor: %d' % nq)
    guardar(i.t, 'paula', 'index.html')
    m = T(leer('manifest.webmanifest')).todas('Mis Finanzas', NOMBRE).una('Control de gastos, ahorro, casa y patrimonio', 'Gastos, presupuestos, ahorro y patrimonio de Paula'); guardar(m.t, 'paula', 'manifest.webmanifest')
    # el service worker de cada app solo limpia sus propias copias
    w = T(leer('sw.js')).todas('Mis Finanzas', NOMBRE).una("'finanzas-v", "'paula-%s-v" % VER).una('ks.filter(k => k !== CACHE)', "ks.filter(k => k !== CACHE && k.startsWith('paula-'))").todas("'casa'", "'inicio'")
    guardar(w.t, 'paula', 'sw.js')
    print('paula/ generada' + ('' if API else ' (FALTA paula/servidor.txt con la dirección /exec)'))
