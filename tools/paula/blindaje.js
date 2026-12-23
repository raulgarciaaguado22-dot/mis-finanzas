/* ═══════════════ BLINDAJE (solo en la app de Paula) ═══════════════
   La mitad del servidor está en Codigo.gs, apartado 12. */
function ridNuevo(){ return 'r'+Date.now().toString(36)+Math.random().toString(36).slice(2,12)+'0000'; }
function limiteCerrado(){ var P=PER[perIdx(hoy)]; return P&&!S.gestor?masDias(P.ini,-10):'0000'; }
/** Lo que no se puede guardar de ninguna manera. L = apuntes, sal = lo que se mueve en cada cuenta. */
function imposible(L,sal){
  for(var i=0;i<L.length;i++){
    if(L[i].f>hoy) return 'La fecha '+dmy(L[i].f)+' aún no ha llegado.';
    if(L[i].f<limiteCerrado()) return 'Ese mes ya está cerrado. Si falta algo, pídeselo a Raúl desde ⋯.';
  }
  var out='', hayBase=D.saldos.some(function(s){ return s.base; });
  if(hayBase) Object.keys(sal).forEach(function(k){ var c=saldoDe(k); if(out||!c||!(sal[k]<0)||c.imp+sal[k]>-0.005) return;
    var otras=D.saldos.filter(function(s){ return s.n!==k&&!s.conjunta&&s.imp+sal[k]>-0.005; }).map(function(s){ return s.n.replace(/^Cuenta /,''); });
    out='En '+k.replace(/^Cuenta /,'')+' solo hay '+eur(c.imp)+', no llega.'+(otras.length?' ¿Lo pagaste con '+otras.slice(0,3).join(' o ')+'? Cambia la cuenta.':'')+' Si pasaste dinero de una cuenta a otra, apúntalo antes.'; });
  return out;
}
/** Pagos de cada mes que aún no están apuntados, tal y como se apuntaron la última vez. */
function pagosPendientes(){
  var i=perIdx(hoy), P=PER[i]; if(!P) return []; var R=calc(P); if(R.espera) return [];
  return D.cats.map(function(c){
    var r=R.cat[c.n]; if(!r||['fijo','variable','ahorro'].indexOf(c.b)<0||!(r.pres-r.act>0.005)) return null;
    var H=D.movs.filter(function(m){ return m.fila&&m.cat===c.n&&m.amb!=='No cuenta'&&destinoMov(m).k==='cat'; }); if(!H.length) return null;
    var u=H[0], falta=Math.round((r.pres-r.act)*100)/100, por={}, max=0;
    H.forEach(function(m){ var k=perIdx(m.f); por[k]=(por[k]||0)+1; max=Math.max(max,por[k]); });
    var veces=r.pres/u.imp, imp=veces>1.9&&veces<4.1&&Math.abs(veces-Math.round(veces))<0.01?Math.min(u.imp,falta):max===1||Math.abs(u.imp-r.pres)<0.02?falta:0;
    return imp?{libro:'personal',f:hoy,tipo:u.tipo,cat:c.n,cta:u.cta,de:u.de||'',imp:imp,nota:'',per:'Paula',confianza:'alta',avisos:[]}:null;
  }).filter(Boolean);
}
function pagosHTML(){
  var L=S.pagos=pagosPendientes(); if(!L.length||(S.asisItems||[]).length) return '';
  return '<label style="margin-top:14px">¿Ya has pagado algo de esto? Tócalo y confírmalo</label><div class="ejs" style="margin-top:4px">'+
    L.map(function(x,i){ return '<button data-bl="pago" data-i="'+i+'" style="color:var(--txt);font-size:13.5px;padding:9px 12px">'+esc(emoji(x.cat)+' '+limpia(x.cat))+' · <b>'+eur(x.imp)+'</b></button>'; }).join('')+'</div>';
}
/** Un apunte del mismo importe en otra cuenta explica el descuadre: seguramente se eligió mal la cuenta. */
function pistaOtraCuenta(cuenta,dif){
  var desde=(saldoDe(cuenta)||{}).fecha||'0000', dst=esc(cuenta.replace(/^Cuenta /,'')), L=[];
  if(dif>0) D.movs.forEach(function(m){ if(m.fila&&m.tipo==='Gasto'&&m.f>=desde&&m.cta!==cuenta&&!m.de&&m.amb!=='No cuenta'&&Math.abs(m.imp-dif)<0.005) L.push(m); });
  return L.slice(0,3).map(function(m){ return '<div class="line"><div class="n"><b style="font-weight:500;white-space:normal">🎯 '+esc(m.nota||limpia(m.cat))+' ('+eur(m.imp)+' el '+dmy(m.f)+') está en '+esc(m.cta.replace(/^Cuenta /,''))+'. Si lo pagaste con '+dst+', <b>esto lo explica todo</b></b></div><div class="v"><button class="btn sm" data-bl="mover" data-fila="'+m.fila+'" data-cta="'+esc(cuenta)+'">Pasarlo a '+dst+'</button></div></div>'; }).join('');
}
function pieDescuadre(cuenta,dif,banco){
  return '<div class="row" style="gap:8px;margin-top:10px;flex-wrap:wrap"><button class="btn sm" data-bl="falta" data-cta="'+esc(cuenta)+'" data-dif="'+dif+'">'+(dif>0?'Apuntar un gasto de ':'Apuntar un ingreso de ')+eur(Math.abs(dif))+'</button>'+
    (S.gestor?'<button class="btn sm sec" data-forzar="'+esc(cuenta)+'">El banco tiene razón: poner '+eur(banco)+'</button>'
      :'<button class="btn sm sec" data-bl="ayuda" data-cta="'+esc(cuenta)+'" data-banco="'+banco+'">🙋 No lo sé, que lo mire Raúl</button>')+'</div>';
}
function bandaGestor(){ return S.gestor?'<div class="card" style="border-color:var(--warn);padding:10px 14px"><div class="lbl" style="margin:0"><b class="warn">🛠️ Estás en las cuentas de Paula como gestor.</b> Puedes corregir también meses cerrados.</div></div>':''; }
/** Avisos discretos de Inicio: activar notificaciones y comprobar con el banco de vez en cuando. */
function recordatorios(){
  var h='';
  if(!S.gestor&&avisosPosible()&&!avisosAqui()) h+='<div class="card" style="border-color:var(--acc)"><div class="row"><div><b>🔔 Avísame cuando se acabe el ocio</b><div class="lbl">Una notificación al 80 % y otra al agotarlo</div></div><button class="btn sm" id="av_activar">Activar</button></div></div>';
  var L=D.saldos.filter(function(s){ return !s.conjunta&&s.fecha&&/nomina|nocuenta/i.test(norm(s.n)); }), f=L.reduce(function(a,s){ return s.fecha<a?s.fecha:a; },'9999');
  if(L.length&&f<=masDias(hoy,-14)&&D.saldos.some(function(s){ return s.base; })) h+='<div class="card" data-tab="patrimonio" style="cursor:pointer"><div class="row"><div><b>🏦 ¿Coincide con tu banco?</b><div class="lbl">Hace '+(diasEntre(f,hoy)-1)+' días que no lo compruebas. Toca y pon lo que ves en ING: tardas un minuto</div></div><span class="chip">Ver</span></div></div>';
  return h;
}
/** Lo que puede pasar a sus ahorros sin quedarse corta: lo que le sobra de ocio por delante del ritmo de la semana. */
function puedeAhorrar(){
  var w=cifrasWidget(); if(!w||w.espera||w.semana_queda===undefined) return null;
  var P=PER[perIdx(hoy)], ini=masDias(w.semana_fin,-6); if(ini<P.ini) ini=P.ini;
  var dias=diasEntre(ini,w.semana_fin), quedan=diasEntre(hoy,w.semana_fin), nc=saldoDe(aj('ocio_cuenta','Cuenta NoCuenta ING'));
  return Math.max(0,Math.floor(Math.min(w.semana_queda-Math.max(0,w.semana_toca)*quedan/dias,nc?nc.imp:1e9)+0.001));
}
function tarjetaPuedes(){
  var i=perIdx(hoy); if(i<0) return ''; var R=calc(PER[i]), v=puedeAhorrar(); if(v===null) return '';
  var plan=Math.max(R.presAhorro||0,0), falta=Math.max(0,Object.keys(R.cat).reduce(function(a,k){ var c=R.cat[k]; return a+(c.b==='ahorro'?Math.max(0,c.pres-c.act):0); },0));
  return '<div class="card"><div class="row"><b>🐷 Ahorro de '+esc(PER[i].nombre.toLowerCase())+'</b><span class="chip '+(falta<0.005?'ok':'')+'">'+(falta<0.005?'✓ plan cumplido':'faltan '+eur(falta))+'</span></div>'+
    '<div class="line"><div class="n"><b>Ya has ahorrado</b><small>de '+eur(plan)+' presupuestados</small></div><div class="v ok">'+eur(R.ahorro)+'</div></div>'+
    '<div class="line"><div class="n"><b>Aún puedes ahorrar</b><small>'+(v>0?'te sobra de ocio esta semana al ritmo que llevas':'a tu ritmo de ocio aún no sobra nada; míralo al acabar la semana')+'</small></div><div class="v"><b>'+eur(v)+'</b></div></div></div>';
}
function pedirAyudaRaul(cta,banco){
  var t=prompt('¿Qué le digo a Raúl? Le mando también tus cuentas y los últimos apuntes para que lo arregle.',''); if(t===null) return;
  google.script.run.withSuccessHandler(function(r){ aviso(r&&r.ok?'✓ Avisado. Raúl lo mira':(r&&r.error)||'No se ha podido avisar',!(r&&r.ok),r&&r.ok?0:4000); })
    .withFailureHandler(function(e){ aviso('Error: '+e.message,true); }).pedirAyuda(S.token,t,cta||'',banco===undefined?'':+banco);
}
/** Cambia solo la cuenta (o confirma) de un apunte que ya está en la hoja. */
function recolocar(m,cta,msg){
  if(S.recoloca) return; S.recoloca=true;
  var fin=function(){ S.recoloca=false; };
  aviso('Guardando…');
  google.script.run.withSuccessHandler(function(r){ fin();
    if(!r||!r.ok){ if(r&&r.caducada){ S.token=null; return pintarLogin('La sesión ha caducado. Entra otra vez.'); } return aviso((r&&r.error)||'No se ha podido guardar',true,5000); }
    preparar(r.d); aviso(msg);
  }).withFailureHandler(function(e){ fin(); aviso('Error: '+e.message,true); })
    .editarMovimiento(S.token,m.fila,huellaJS(m.f,m.imp,m.cat),{f:m.f,tipo:m.tipo,cat:m.cat,cta:cta,imp:m.imp,per:'Paula',nota:String(m.nota||'').replace(/\s*\(revisar\)/ig,''),de:m.de===cta?'':(m.de||'')});
}
document.addEventListener('click',function(e){
  var t=e.target.closest&&e.target.closest('[data-bl]'); if(!t||!D) return; e.stopPropagation(); e.preventDefault();
  var d=t.dataset, m=d.fila?D.movs.filter(function(x){ return x.fila===+d.fila; })[0]:null;
  if(d.bl==='pago'){ var x=S.pagos[+d.i]; if(!x) return; S.asisItems=[Object.assign({},x)]; S.ultimoN=1; guardarLote(); S.modal='asisOk'; return render(); }
  if(d.bl==='mover'&&m) return recolocar(m,d.cta,'✓ Pasado a '+d.cta.replace(/^Cuenta /,'')+' y saldos al día');
  if(d.bl==='wok'&&m) return recolocar(m,m.cta,'✓ Confirmado');
  if(d.bl==='falta'){ var v=+d.dif; S.nuevo={tipo:v>0?'Gasto':'Ingreso',imp:String(Math.abs(v)).replace('.',','),cta:d.cta,f:hoy,cat:v>0?D.ocioCat:'Ingreso Otros'}; S.modal='add'; return render(); }
  if(d.bl==='ayuda') return pedirAyudaRaul(d.cta,d.banco);
},true);
/* alta del acceso de gestor: …/paula/?gestor */
function esAltaGestor(){ return /[?&]gestor\b/.test(location.search); }
function pintarAltaGestor(){
  $('#app').innerHTML='<div class="centro"><div style="width:100%;max-width:380px;padding:24px 0">'+logoAcceso(false)+'<h2 style="text-align:center;margin:6px 0 2px">Hola, Raúl 🛠️</h2>'+
    '<p class="lbl" style="text-align:center;margin:0 0 18px">Crea tu acceso para gestionar las cuentas de Paula.</p><div class="card">'+
    '<label>Código de un solo uso</label><input id="ge_c" autocapitalize="characters" autocorrect="off" autocomplete="off" spellcheck="false">'+
    '<label>Tu usuario (distinto del de Paula)</label><input id="ge_u" autocapitalize="off" autocorrect="off" autocomplete="username" spellcheck="false" maxlength="30">'+
    '<label>Tu contraseña</label><input id="ge_p" type="password" autocomplete="new-password"><label>Repítela</label><input id="ge_p2" type="password" autocomplete="new-password">'+
    '<p class="note">10 caracteres o más, con letras y números. Se guarda cifrada.</p><p class="bad" id="ge_e" role="alert" style="font-size:13px;margin:12px 0 0"></p>'+
    '<button class="btn" id="ge_ok" onclick="crearAltaGestor()">Crear mi acceso</button></div></div></div>';
}
function crearAltaGestor(){
  var v=function(i){ return $('#ge_'+i).value; }, mal=function(t){ $('#ge_e').textContent=t; boton('#ge_ok'); };
  if(v('p')!==v('p2')) return mal('Las dos contraseñas no son iguales'); boton('#ge_ok','Creando…');
  google.script.run.withSuccessHandler(function(r){ if(!r||!r.ok) return mal((r&&r.error)||'No se ha podido crear');
    try{ history.replaceState(null,'',location.pathname); }catch(e){} pintarLogin();
  }).withFailureHandler(function(e){ mal('Error: '+e.message); }).crearGestor(v('c'),v('u'),v('p'),infoDispositivo());
}
