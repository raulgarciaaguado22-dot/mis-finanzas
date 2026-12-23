// Pestaña HISTORICO: una fila solo cuando cambia algo. Uso: node test/evolucion_test.js /ruta/datos [AAAA-MM-DD]
const M=require('./gas_mock'), dir=process.argv[2], hoy=process.argv[3]||'2026-12-23'; let mal=0; const ok=(c,m)=>{ console.log((c?'bien  ':'MAL   ')+m); if(!c) mal++; };
const G=M(dir,{hoy}), n=()=>(G.hojas.HISTORICO||[]).filter(r=>r&&r[0]).length, g=()=>G.run("var d_=leerTodo_(); guardarHistorico_(d_); JSON.stringify(d_.hist)");
delete G.hojas.HISTORICO; g(); ok(n()===2,'crea la pestaña con cabecera y una fila'); g(); g(); ok(n()===2,'sin cambios no escribe');
G.run("hoja_('PATRIMONIO').getRange(20,4).setValue(2000)"); let h=JSON.parse(g()); ok(n()===2&&h.length===1,'cambio el mismo día: se queda el último'); ok(Math.abs(h[0].inv-G.run("leerPatrimonio_().inversiones.reduce(function(s,x){return s+x.valor},0)"))<0.005,'guarda el valor nuevo');
G.hojas.HISTORICO[1][0]='2026-01-05'; G.run("hoja_('PATRIMONIO').getRange(20,4).setValue(2100)"); h=JSON.parse(g()); ok(n()===3&&h.length===2&&h[1].f===hoy,'cambio otro día: fila nueva');
const B=G.run("JSON.stringify(leerTodo_().bancos.map(function(b){return b.n}))"); ok(!/Otros/.test(B)&&JSON.parse(B).length>1,'cuentas agrupadas por banco: '+B);
process.exit(mal?1:0);
