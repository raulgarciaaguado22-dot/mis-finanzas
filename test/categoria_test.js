// Categoría nueva con presupuesto: no cambia ningún mes pasado y la entienden app, atajo y cálculo.
// Uso: node test/categoria_test.js /ruta/datos   (en memoria)
const M=require('./gas_mock'), dir=process.argv[2]||'/home/claude/data'; let mal=0;
const ok=(c,m)=>{ console.log((c?'bien  ':'MAL   ')+m); if(!c) mal++; }, r2=x=>Math.round(x*100)/100;
const mes=G=>G.run('(function(){var R=CALC_.mes(leerTodo_());return {resto:R.resto,cat:R.cat,nomina:R.nomina};})()');
const pres=(G,n,f)=>G.run(`(function(){var d=leerTodo_();return CALC_.pres(${JSON.stringify(n)},'${f}',{cats:d.cats,ajustes:d.ajustes,hoy:d.hoy,periodos:d.periodos});})()`);
const N='Gimnasio 💪', G=M(dir,{hoy:'2026-12-22'}), G1=M(dir,{hoy:'2026-12-23'});
for (const g of [G,G1]) {
  const a=mes(g), antes=g.run('leerTodo_().cats').map(c=>[c.n,pres(g,c.n,'2026-10-10'),pres(g,c.n,'2026-12-05'),pres(g,c.n,'2027-01-05')].join());
  const r=g.call('crearCategoria',['tk',N,'variable',35.5,'2027-01',false]), b=mes(g);
  ok(r.ok&&r.d.cats.some(c=>c.n===N&&c.b==='variable'&&c.p===35.5),'se crea con su presupuesto');
  ok(pres(g,N,'2026-10-10')===0&&pres(g,N,'2026-12-05')===0,'octubre y diciembre siguen a 0');
  ok(pres(g,N,'2027-01-05')===35.5&&pres(g,N,'2027-02-10')===35.5,'enero y febrero: 35,50 €');
  ok(b.cat[N]&&b.cat[N].pres===35.5&&r2(a.resto-b.resto)===35.5,'el ocio del mes baja exactamente 35,50 €');
  ok(JSON.stringify(antes)===JSON.stringify(g.run('leerTodo_().cats').filter(c=>c.n!==N).map(c=>[c.n,pres(g,c.n,'2026-10-10'),pres(g,c.n,'2026-12-05'),pres(g,c.n,'2027-01-05')].join())),'ningún otro presupuesto cambia, en ningún mes');
}
const n0=G.run('leerTodo_().cats.length');
for (const [x,b,i,m,q] of [['gimnasio','variable',5,'2027-01','repetida sin emoji'],['Gasolina','fijo',5,'2027-01','ya existente'],['','fijo',5,'2027-01','vacía'],['💪','fijo',5,'2027-01','solo emoji'],['a;b=3','fijo',5,'2027-01','con ; ='],['=SUMA(A1)','fijo',5,'2027-01','fórmula'],['Padel','hack',5,'2027-01','tipo inventado'],['Padel','fijo',-5,'2027-01','importe negativo'],['Padel','fijo',5,'x','mes malo'],['x'.repeat(41),'fijo',5,'2027-01','muy larga']]) ok(!G.call('crearCategoria',['tk',x,b,i,m,false]).ok,'rechaza: '+q);
ok(!G.call('crearCategoria',['','Padel','fijo',5,'2027-01',false]).ok&&G.run('leerTodo_().cats.length')===n0,'sin sesión no; y ningún rechazo deja restos');
ok(G.call('crearCategoria',['tk','Curso Inglés','fijo',60,'2027-01',true]).ok&&pres(G,'Curso Inglés','2027-01-05')===60&&pres(G,'Curso Inglés','2027-02-10')===0,'«solo este mes»: febrero queda a 0');
ok(G.call('crearCategoria',['tk','Viaje Roma ✈️','ahorro',25,'2027-01',false]).ok,'también de ahorro');
const g=G.call('guardarMovimientos',['tk',[{f:'2026-12-22',tipo:'Gasto',cat:N,cta:'Cuenta Nomina ING',imp:20,per:'Raúl',nota:'cuota'}]]); ok(g.ok&&mes(G).cat[N].act===20,'un gasto cuenta en su presupuesto');
for (const t of ['20 euros de gimnasio','15 en curso de inglés']) { const r=G.call('interpretar',['tk',t]); ok(r.ok&&r.items[0]&&/Gimnasio|Curso Inglés/.test(r.items[0].cat),`el asistente y el atajo la entienden: «${t}» → ${r.items&&r.items[0]&&r.items[0].cat}`); }
ok(G.hojas.LISTAS.some(r=>r[1]===N&&r[2]==='Variable'),'aparece también en la hoja LISTAS');
console.log(mal?mal+' FALLAN':'todo bien'); process.exit(mal?1:0);
