// Pendientes de reponer, préstamos propios y terminados. Uso: node test/cuadros_test.js /ruta/datos [AAAA-MM-DD]
const M=require('./gas_mock'), dir=process.argv[2], hoy=process.argv[3]||'2026-12-23'; let mal=0,n=0; const ok=(c,m)=>{ n++; if(!c){ mal++; console.log('MAL   '+m); } }, r2=x=>Math.round(x*100)/100;
let G; const nuevo=()=>{ G=M(dir,{hoy}); }, L=()=>JSON.parse(G.run('JSON.stringify(leerTodo_())')), s=(d,k)=>d.saldos.find(x=>x.n===k).imp, di=(a,b,k)=>r2(s(b,k)-s(a,k));
const NOM='Cuenta Nomina ING', TR='Trade Republic', OC='Cuenta NoCuenta ING';
const crear=q=>G.call('guardarCuadro',['t',Object.assign({fila:0,ini:hoy,mueve:'no',nota:'',pres:'',otros:{}},q)]);
const di2=t=>{ const r=G.call('interpretar',['t',t]); return r.ok?r.items:[{err:r.error}]; }, ap=items=>{ const r=G.call('apuntar',['t',items]); if(!r.ok) console.log('   ',r.error); return r.ok; };
const mes=()=>G.run("JSON.stringify((function(){var R=CALC_.mes(leerTodo_());return [R.ingresos,R.gastos,R.ahorro,R.resto,R.ocio]})())");

nuevo(); let a=L(), m0=mes();
// pendiente con reparto y movimiento
let r=crear({clase:'d',n:'Lavadora prueba',imp:120,cta:TR,mueve:'gasto',otros:{Luis:40,Paula:'20,50'}}); ok(r.ok,'crear pendiente '+r.error); let b=L(), q=b.deudasAhorro.find(x=>x.n==='Lavadora prueba');
ok(q&&q.imp===120&&q.otros.Luis===40&&q.otros.Paula===20.5&&q.paula===20.5&&q.ini===hoy&&!q.fin,'fila completa '+JSON.stringify(q)); ok(di(a,b,TR)===-120&&di(a,b,NOM)===0,'baja solo Trade'); ok(b.deudasAhorro.filter(x=>x.n==='Lavadora prueba').length===1,'una sola fila'); ok(b.movs.length===a.movs.length+1,'un solo movimiento');
ok(JSON.parse(mes())[3]===JSON.parse(m0)[3]&&JSON.parse(mes())[4]===JSON.parse(m0)[4],'no toca el ocio del mes');
ok(!crear({clase:'d',n:'lavadora  PRUEBA',imp:5,cta:TR}).ok,'nombre repetido'); ok(!crear({clase:'d',n:'Otra',imp:50,cta:TR,otros:{Luis:60}}).ok,'reparto mayor que el total'); ok(!crear({clase:'d',n:'Otra',imp:50,cta:'Banco Falso'}).ok,'cuenta falsa'); ok(!crear({clase:'x',n:'Otra',imp:50,cta:TR}).ok,'clase falsa'); ok(!crear({clase:'d',n:'=1+1',imp:0,cta:TR}).ok,'sin importe');
// lo repone Luis hablando, y luego yo
let it=di2('Luis me ha devuelto 40 de la lavadora'); ok(it[0].deudaN==='Lavadora prueba'&&it[0].paula==='Luis','Luis repone '+JSON.stringify(it[0])); let c=L(); ok(ap(it),'apunta'); let d=L(); ok(di(c,d,TR)===40&&di(c,d,NOM)===0,'entra en Trade y no sale de la Nómina'); ok(d.movs.some(x=>x.nota==='Repone: Lavadora prueba · pagado por Luis'),'nota con Luis'); ok(d.deudasAhorro.find(x=>x.n==='Lavadora prueba').devuelto===40,'suma lo devuelto');
ok(JSON.parse(mes())[3]===JSON.parse(m0)[3],'lo de Luis no toca el mes');
it=di2('repongo 59,50 de la lavadora'); ok(it[0].deuda&&!it[0].paula,'repongo yo'); ap(it); let e=L(); ok(di(d,e,TR)===59.5&&di(d,e,NOM)===-59.5,'sale de la Nómina');
q=e.deudasAhorro.find(x=>x.n==='Lavadora prueba'); ok(!G.call('borrarCuadro',['t','d',q.fila,q.n]).ok,'con devoluciones no se borra');
// cambiar el nombre conserva los enlaces
r=crear({clase:'d',fila:q.fila,antes:q.n,n:'Lavadora nueva',imp:120,cta:TR,otros:{Luis:40}}); ok(r.ok,'renombrar '+r.error); e=L(); ok(e.movs.filter(x=>x.nota.indexOf('Repone: Lavadora nueva')===0).length===2&&!e.movs.some(x=>/Lavadora prueba/.test(x.nota)),'las notas cambian'); ok(!crear({clase:'d',fila:q.fila,antes:'Lavadora nueva',n:'Lavadora nueva',imp:50,cta:TR}).ok,'no menos de lo repuesto');
// terminar, bloquear y reabrir
ok(G.call('terminarCuadros',['t',[{c:'d',fila:q.fila,n:'Lavadora nueva',f:hoy}]]).ok,'terminar'); ok(L().deudasAhorro.find(x=>x.n==='Lavadora nueva').fin===hoy,'fecha guardada'); ok(!G.call('reponerDeuda',['t',q.fila,5,false]).ok,'terminado no admite devoluciones'); ok(!(di2('repongo 5 de la lavadora')[0]||{}).deuda,'ni hablando'); ok(!G.call('terminarCuadros',['t',[{c:'d',fila:q.fila,n:'Lavadora nueva',f:'2030-01-01'}]]).ok,'sin fechas futuras'); ok(!G.call('terminarCuadros',['t',[{c:'d',fila:q.fila,n:'Otro',f:hoy}]]).ok,'comprueba el nombre');
G.call('terminarCuadros',['t',[{c:'d',fila:q.fila,n:'Lavadora nueva',f:''}]]); ok(!L().deudasAhorro.find(x=>x.n==='Lavadora nueva').fin,'reabrir');
G.call('terminarCuadros',['t',[{c:'f',n:'piso',f:hoy}]]); ok(L().terminados.piso===hoy,'piso terminado'); G.call('terminarCuadros',['t',[{c:'f',n:'piso',f:''}]]); ok(!L().terminados.piso,'piso reabierto'); ok(!G.call('terminarCuadros',['t',[{c:'f',n:'hack',f:hoy}]]).ok,'fijo desconocido');
// sacar hacia otra cuenta
nuevo(); a=L(); ok(crear({clase:'d',n:'Viaje prueba',imp:80,cta:TR,mueve:OC}).ok,'a otra cuenta'); b=L(); ok(di(a,b,TR)===-80&&di(a,b,OC)===80,'pasa a la NoCuenta'); q=b.deudasAhorro.find(x=>x.n==='Viaje prueba'); ok(crear({clase:'d',n:'Solo nota',imp:33,cta:TR}).ok&&di(b,L(),TR)===0,'recordatorio sin mover saldos'); q=L().deudasAhorro.find(x=>x.n==='Solo nota'); ok(G.call('borrarCuadro',['t','d',q.fila,q.n]).ok&&!L().deudasAhorro.some(x=>x.n==='Solo nota'),'borrar el que no tiene nada');
// retirada hablada a medias
it=di2('he sacado 120 de trade republic para la secadora a medias con Luis'); ok(it.length===1&&it[0].libro==='personal'&&it[0].tipo==='Gasto'&&it[0].cta===TR&&it[0].reparto&&it[0].reparto.Luis===60,'a medias '+JSON.stringify(it[0])); ap(it); q=L().deudasAhorro.slice(-1)[0]; ok(q.imp===120&&q.otros.Luis===60,'pendiente con reparto '+JSON.stringify(q));
it=di2('he sacado 90 del fondo de emergencia para el sofa a medias con Luis y Marta'); ok(it[0].reparto&&it[0].reparto.Marta===30&&it[0].reparto.Luis===30,'entre tres '+JSON.stringify(it[0]));

// préstamos propios, con la app
nuevo(); a=L(); m0=mes(); ok(crear({clase:'p',n:'Moto de Luis',quien:'Luis',imp:300,cta:NOM,mueve:'gasto',cuota:50}).ok,'crear préstamo'); b=L(); q=b.prestamos[0]; ok(b.prestamos.length===1&&!q.debo&&q.base===0&&q.cuota===50&&q.quien==='Luis','fila del préstamo '+JSON.stringify(q)); ok(di(a,b,NOM)===-300,'sale de la Nómina'); ok(mes()===m0,'no toca el mes');
it=di2('Luis me ha devuelto 50 euros'); ok(it[0].tipo==='Ingreso'&&it[0].nota==='Préstamo: Moto de Luis'&&/Préstamos/.test(it[0].cat),'devolución hablada '+JSON.stringify(it[0])); c=L(); ap(it); d=L(); ok(di(c,d,NOM)===50&&d.prestamos.length===1&&mes()===m0,'entra y no suma al mes');
it=di2('cena con Luis 30 euros'); ok(it[0].tipo==='Gasto'&&!/^Préstamo/.test(it[0].nota)&&!/Préstamo/.test(it[0].cat),'una cena con Luis no es del préstamo '+JSON.stringify(it[0])); it=di2('Luis me ha pagado 12 de la cena'); ok(!/^Préstamo/.test(it[0].nota),'ni que me pague la cena '+it[0].nota);
ok(!G.call('borrarCuadro',['t','p',q.fila,q.n]).ok,'con movimientos no se borra');
// hablando desde cero
it=di2('le he prestado 200 a Marta'); ok(it[0].tipo==='Gasto'&&it[0].nota==='Préstamo: Marta','prestar '+JSON.stringify(it[0])); ap(it); ok(L().prestamos.some(x=>x.n==='Marta'&&!x.debo&&x.quien==='Marta'),'cuadro creado solo');
it=di2('mi padre me ha prestado 500 euros'); ok(it[0].tipo==='Ingreso'&&it[0].nota==='Préstamo: Padre','me prestan '+JSON.stringify(it[0])); c=L(); ap(it); d=L(); ok(d.prestamos.some(x=>x.n==='Padre'&&x.debo)&&di(c,d,NOM)===500,'debo');
it=di2('he devuelto 100 a mi padre'); ok(it[0].tipo==='Gasto'&&it[0].nota==='Préstamo: Padre'&&/Ocio/.test(it[0].cat),'pago lo que debo '+JSON.stringify(it[0]));
it=di2('le he prestado 50 más a Marta'); ok(it[0].nota==='Préstamo: Marta','más dinero al mismo '+it[0].nota); const np=L().prestamos.length; ap(it); ok(L().prestamos.length===np,'sin duplicar el cuadro');
// lo de Paula y la casa sigue igual
it=di2('Paula me ha devuelto la cuota del préstamo'); ok(it[0].imp===200&&/Prestamo Paula/.test(it[0].cat)&&it[0].tipo==='Ingreso','préstamo del piso '+JSON.stringify(it[0])); it=di2('le he prestado 100 a Paula'); ok(/Ahorro Para Casa/.test(it[0].cat),'prestar a Paula para la casa '+it[0].cat); it=di2('luz 40 y agua 20 a medias con Paula con la conjunta'); ok(it.every(x=>x.libro==='casa'),'casa a medias');
// corregir y borrar el movimiento se refleja solo
d=L(); let mv=d.movs.find(x=>x.nota==='Préstamo: Marta'&&x.imp===200); const hu=G.run('huella_("'+mv.f+'",'+mv.imp+',"'+mv.cat+'")'); ok(G.call('borrarMovimiento',['t',mv.fila,hu]).ok,'borrar apunte del préstamo');
// ataques
r=crear({clase:'p',n:'=IMPORTXML("x")·;x',quien:'+33',imp:1,cta:NOM}); ok(r.ok,'nombre raro '+r.error); q=L().prestamos.slice(-1)[0]; ok(!/^[=+\-@]/.test(q.n)&&!/[·;<>"=]/.test(q.n)&&!/^\+/.test(q.quien),'sin fórmulas '+q.n+'|'+q.quien);
G=M(dir,{hoy,sesionReal:true}); ok(['guardarCuadro','terminarCuadros','borrarCuadro'].every(f=>{ const z=G.call(f,['falso',f==='guardarCuadro'?{clase:'d'}:[{c:'f',n:'piso',f:hoy}]]); return !z.ok&&z.caducada; }),'sin sesión no');
// agente
nuevo(); crear({clase:'d',n:'Tele prueba',imp:100,cta:TR,otros:{Luis:50}}); r=G.call('agenteConfirmar',['t',[{libro:'personal',f:hoy,tipo:'Devolución',cat:'Fondo Emergencia',origen:'',destino:TR,imp:50,nota:'Repone: Tele prueba · pagado por Luis'}]]); ok(r.ok&&L().deudasAhorro.find(x=>x.n==='Tele prueba').devuelto===50,'el agente también suma lo devuelto '+(r.error||'')); ok(L().movs.filter(x=>/Tele prueba · pagado/.test(x.nota)).length===1,'una sola vez');
// hoja antigua de 9 columnas
G=M(dir,{hoy}); G.hojas['DEUDAS AHORRO']=G.hojas['DEUDAS AHORRO'].map(f=>f.slice(0,9)); q=L().deudasAhorro[0]; ok(q.otros.Paula>0&&q.fin===''&&q.ini==='','hoja sin columnas nuevas');
console.log((n-mal)+' bien, '+mal+' mal'); process.exit(mal?1:0);
