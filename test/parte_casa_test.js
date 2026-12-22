// Un solo movimiento «Gastos Casa» se reparte en la Casa, en el mes que toca. Uso: node … /ruta/datos  (en memoria)
const M=require('./gas_mock'), dir=process.argv[2]||'/home/claude/data'; let mal=0; const ok=(c,m)=>{ console.log((c?'bien  ':'MAL   ')+m); if(!c) mal++; }, r2=x=>Math.round(x*100)/100;
const CJ='Cuenta NoCuenta ING Conjunta', NOM='Cuenta Nomina ING', rec=(G,m)=>G.run(`CALC_.recibos(leerTodo_(),'${m}')`), fa=(G,m,k)=>r2(rec(G,m).reduce((a,x)=>a+x[k||'faR'],0)), sal=(G,n)=>G.run(`leerTodo_().saldos.filter(function(s){return s.n==='${n}'})[0].imp`);
const nC=G=>G.run('leerTodo_().casa.registro.length'), libro=G=>r2(G.run(`leerTodo_().casa.registro.filter(function(r){return r.cta==='${CJ}'}).reduce(function(a,r){return a+(r.tipo==='Gasto'?-r.imp:r.imp)},0)`));
const G=M(dir,{hoy:'2026-12-22'}), GC=G.run("leerTodo_().cats").filter(c=>/^gastos casa/i.test(c.n))[0].n, hu=m=>G.run(`huella_('${m.f}',${m.imp},${JSON.stringify(m.cat)})`);
const f0=fa(G,'2027-01'), c0=sal(G,CJ), n0=sal(G,NOM), k0=nC(G), dic=JSON.stringify(rec(G,'2026-12').map(x=>[x.apR,x.apP])), i0=rec(G,'2027-01').length;
const imp=r2(f0+0.59), g=(q,f,i)=>q.call('guardarMovimientos',['tk',[{f,tipo:'Gasto',cat:GC,cta:NOM,imp:i,per:'Raúl',nota:'casa'}]]);
ok(g(G,'2026-12-22',imp).ok&&fa(G,'2027-01')===0,`un gasto de ${imp}: toda la parte de Raúl de enero queda puesta`);
ok(r2(sal(G,CJ)-c0)===imp&&r2(n0-sal(G,NOM))===imp,'sale de la Nómina y entra en la casa lo mismo, al céntimo');
ok(Math.abs(libro(G)-sal(G,CJ))<0.005,'el libro de la casa sigue siendo el saldo de la cuenta');
ok(JSON.stringify(rec(G,'2026-12').map(x=>[x.apR,x.apP]))===dic,'diciembre no se duplica ni cambia');
const im=rec(G,'2027-01').filter(x=>!x.recibo)[0]; ok(r2(im.apR-im.debeR)===0.59,'los céntimos de más van a Imprevistos');
ok(rec(G,'2027-01').some(x=>x.faP>0),'lo de Paula sigue pendiente');
g(G,'2027-01-05',f0); ok(fa(G,'2027-02')===0&&r2(rec(G,'2027-01').reduce((a,x)=>a+x.apR,0))===imp,'otro igual en el mismo mes: cuenta para febrero, no duplica enero');
let m=G.run('leerTodo_().movs').filter(x=>x.cat===GC&&x.f==='2027-01-05')[0]; G.call('borrarMovimiento',['tk',m.fila,hu(m)]); ok(fa(G,'2027-02')===f0&&fa(G,'2027-01')===0&&r2(sal(G,CJ)-c0)===imp,'si lo borras, se va su reparto y nada más');
m=G.run('leerTodo_().movs').filter(x=>x.cat===GC&&x.f==='2026-12-22')[0]; G.call('editarMovimiento',['tk',m.fila,hu(m),{...m,imp:100}]); ok(r2(fa(G,'2027-01'))===r2(f0-100)&&r2(sal(G,CJ)-c0)===100,'si lo corriges a 100: se reparte 100 y el resto sigue pendiente');
g(G,'2026-12-22',r2(f0-100)); ok(fa(G,'2027-01')===0&&r2(sal(G,CJ)-c0)===f0,'si completas el resto, enero queda hecho');
m=G.run('leerTodo_().movs').filter(x=>x.cat===GC&&x.f==='2026-12-22'&&x.imp===100)[0]; G.call('borrarMovimiento',['tk',m.fila,hu(m)]); ok(r2(fa(G,'2027-01'))===100&&r2(sal(G,CJ)-c0)===r2(f0-100),'dos pasos el mismo día: al borrar uno solo se va el suyo');
g(G,'2026-12-22',100); ok(fa(G,'2027-01')===0&&Math.abs(libro(G)-sal(G,CJ))<0.005,'y al volver a ponerlo cuadra otra vez');
const P=fa(G,'2027-01','faP'), nn=sal(G,NOM); ok(G.call('aportarCasa',['tk','Paula',String(P).replace('.',','),'2026-12-22']).ok&&fa(G,'2027-01','faP')===0&&sal(G,NOM)===nn,'la parte de Paula: entra en la casa y no toca tu Nómina');
for (const [a,q] of [[['','Raúl','5','2026-12-22'],'sin sesión'],[['tk','Otro','5','2026-12-22'],'persona inventada'],[['tk','Raúl','-5','2026-12-22'],'negativo'],[['tk','Raúl','5','2026-12-30'],'fecha futura']]) ok(!G.call('aportarCasa',a).ok,'rechaza: '+q);
for (const t of ['he pasado mi parte de la casa','he pasado '+String(imp).replace('.',',')+' euros de mi parte de la casa','785 euros de gastos casa con la nomina','785 gastos casa','he pasado 785 euros a la casa','traspaso de 785 euros a la cuenta de la casa','785 euros de traspaso de la nomina a la conjunta']) {
  const A=M(dir,{hoy:'2026-12-22'}), k=nC(A), s=sal(A,CJ), r=A.call('interpretar',['tk',t]); const x=r.items&&r.items[0]; const p=x&&A.call('apuntar',['tk',r.items]);
  ok(r.items&&r.items.length===1&&x.cat===GC&&p.ok&&fa(A,'2027-01')<=0.001&&nC(A)>k&&r2(sal(A,CJ)-s)===x.imp,`atajo: «${t}» → ${x&&x.imp} € repartidos una vez`); }
for (const fn of ['apuntar','agenteConfirmar']) { const A=M(dir,{hoy:'2026-12-22'}), s=sal(A,CJ), n=sal(A,NOM), r=A.call(fn,['tk',[{libro:'traspaso',tipo:'Traspaso',f:'2026-12-22',origen:NOM,destino:CJ,imp,nota:''}]]);
  ok(r.ok&&fa(A,'2027-01')===0&&r2(sal(A,CJ)-s)===imp&&r2(n-sal(A,NOM))===imp,`traspaso Nómina → casa (${fn}): igual, una sola vez`); }
console.log(mal?mal+' FALLAN':'todo bien'); process.exit(mal?1:0);
