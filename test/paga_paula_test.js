// Paula devuelve algo sacado de tus ahorros: vuelve a la hucha y no toca tu mes. Uso: node … /ruta/datos (con la nómina ya apuntada)
const M=require('./gas_mock'), dir=process.argv[2]; let mal=0; const ok=(c,m)=>{ console.log((c?'bien  ':'MAL   ')+m); if(!c) mal++; }, r2=x=>Math.round(x*100)/100;
const DEU=[['Taladro prueba','Trade Republic',80,40,40,40,'','',''],['Bici prueba','Trade Republic',60,0,0,60,'','','']];
const nuevo=()=>{ const G=M(dir,{hoy:'2026-12-22'}); DEU.forEach(r=>G.run(`hoja_('DEUDAS AHORRO').appendRow(${JSON.stringify(r)})`)); return G; };
const st=G=>G.run(`(function(){var d=leerTodo_(),R=CALC_.mes(d),s={};d.saldos.forEach(function(x){s[x.n]=x.imp});return {resto:R.resto,queda:R.resto-R.ocio,devol:R.devol,fijo:R.fijo,vari:R.variable,aho:R.ahorro,sem:R.semA[0],s:s,D:d.deudasAhorro}})()`), D=(G,n)=>st(G).D.filter(x=>x.n===n)[0];
const TR='Trade Republic', NOM='Cuenta Nomina ING', igual=(a,b)=>['resto','queda','devol','fijo','vari','aho','sem'].every(k=>Math.abs(a[k]-b[k])<.005)&&Object.keys(a.s).every(k=>k===TR||Math.abs(a.s[k]-b.s[k])<.005);
let G=nuevo(), a=st(G), q=D(G,'Taladro prueba'); let r=G.call('reponerDeuda',['tk',q.fila,'40',true]), b=st(G);
ok(r.ok&&igual(a,b),'pagado por Paula: no cambia presupuesto, ocio, semana ni Nómina'); ok(r2(b.s[TR]-a.s[TR])===40&&D(G,'Taladro prueba').devuelto===80,'sube Trade Republic y la deuda queda a cero');
const m=()=>G.run('leerTodo_().movs').filter(x=>/pagado por Paula$/.test(x.nota)&&/Taladro/.test(x.nota))[0], hu=x=>G.run(`huella_('${x.f}',${x.imp},'${x.cat}')`);
ok(m().nota==='Repone: Taladro prueba · pagado por Paula','la nota lo dice'); let x=m(); G.call('editarMovimiento',['tk',x.fila,hu(x),{...x,imp:30}]); b=st(G); ok(igual(a,b)&&r2(b.s[TR]-a.s[TR])===30&&D(G,'Taladro prueba').devuelto===70,'al corregirlo, la deuda y la cuenta se corrigen');
x=m(); G.call('borrarMovimiento',['tk',x.fila,hu(x)]); b=st(G); ok(igual(a,b)&&r2(b.s[TR]-a.s[TR])===0&&D(G,'Taladro prueba').devuelto===40,'al borrarlo, vuelve a deberse');
G=nuevo(); a=st(G); G.call('reponerDeuda',['tk',D(G,'Taladro prueba').fila,'40']); b=st(G); ok(!igual(a,b)&&r2(b.s[NOM]-a.s[NOM])===-40,'si lo pones tú, sigue saliendo de tu Nómina y de tu mes');
G=nuevo(); x=G.run('leerTodo_().movs')[0]; const antes=st(G); G.call('reponerDeuda',['tk',D(G,'Taladro prueba').fila,'40']);
x=G.run('leerTodo_().movs').filter(y=>y.nota==='Repone: Taladro prueba')[0]; G.call('editarMovimiento',['tk',x.fila,hu(x),{...x,nota:x.nota+' · pagado por Paula'}]); b=st(G); ok(igual(antes,b)&&D(G,'Taladro prueba').devuelto===80,'corregir uno mal puesto (añadir la nota): el mes vuelve a como estaba');
for (const t of ['Paula me ha devuelto 40 euros del taladro','me ha dado Paula 40 euros del taladro','paula me ha pasado 60 euros de la bici','bizum de Paula de 60 euros por la bici']) { G=nuevo(); a=st(G); r=G.call('interpretar',['tk',t]); const it=(r.items||[])[0]||{}; const p=G.call('apuntar',['tk',r.items]); b=st(G); ok(it.deuda&&it.paula&&p.ok&&igual(a,b)&&r2(b.s[TR]-a.s[TR])===it.imp,`frase: «${t}»`); }
G=nuevo(); r=G.call('interpretar',['tk','repongo 40 euros del taladro']); ok(r.items[0].deuda&&!r.items[0].paula,'«repongo 40 del taladro»: lo pones tú');
G=nuevo(); r=G.call('interpretar',['tk','Paula me ha pagado la cuota del prestamo 200 euros']); ok(r.items[0].tipo==='Ingreso'&&/Prestamo Paula/.test(r.items[0].cat)&&!r.items[0].deuda,'la cuota del préstamo sigue siendo la cuota');
console.log(mal?mal+' FALLAN':'todo bien'); process.exit(mal?1:0);
