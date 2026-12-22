// «Devolución <cuenta>»: lo que devuelves gasta ese presupuesto; solo lo que se pasa sale del ocio. Uso: node … /ruta/datos
const M=require('./gas_mock'), dir=process.argv[2]||'/home/claude/data'; let mal=0; const ok=(c,m)=>{ console.log((c?'bien  ':'MAL   ')+m); if(!c) mal++; }, r2=x=>Math.round(x*100)/100, N='Devolución Trade Republic';
const mes=(G,f)=>G.run(`(function(){var d=leerTodo_();${f?`d.hoy='${f}';`:''}var R=CALC_.mes(d);return {resto:R.resto,devol:R.devol,cat:R.cat};})()`);
const G=M(dir,{hoy:'2026-12-22'}), dic=M(dir,{hoy:'2026-12-20'}), d0=mes(dic), a=mes(G);
const dev=(imp)=>G.call('guardarMovimientos',['tk',[{f:'2026-12-22',tipo:'Devolución',cat:'Fondo Emergencia',cta:'Trade Republic',imp,per:'Raúl',nota:'prueba'}]]);
G.call('crearCategoria',['tk',N,'variable',200,'2027-01',true]); const b=mes(G); ok(r2(a.resto-b.resto)===200,'el presupuesto aparta 200 € del ocio');
dev(150); let c=mes(G); ok(c.cat[N].act===150&&c.resto===b.resto&&c.devol===0,'devolver 150 gasta el presupuesto y no toca el ocio');
dev(80); c=mes(G); ok(c.cat[N].act===230&&r2(b.resto-c.resto)===30,'lo que se pasa (30) sale del ocio');
dic.call('crearCategoria',['tk',N,'variable',200,'2027-01',true]); const d1=mes(dic); ok(d0.resto===d1.resto&&d0.devol===d1.devol,'diciembre no cambia');
console.log(mal?mal+' FALLAN':'todo bien'); process.exit(mal?1:0);
