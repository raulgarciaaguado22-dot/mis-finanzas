// Aviso al 80 % del ocio de la semana: una vez por semana y por cualquier vía. Uso: node … /ruta/datos (con la nómina ya apuntada)
const M=require('./gas_mock'), crypto=require('crypto'), dir=process.argv[2]; let mal=0; const ok=(c,m)=>{ console.log((c?'bien  ':'MAL   ')+m); if(!c) mal++; }, r2=x=>Math.round(x*100)/100;
const OC='Ocio Personal 💲', CTA='Cuenta NoCuenta ING';
function nuevo(hoy,push){ const env=[], cor=[], G=M(dir,{hoy,correo:m=>cor.push(m),fetch:(u,o)=>{env.push(o);return {getResponseCode:()=>201};}});
  if(push){ const e=crypto.createECDH('prime256v1'); e.generateKeys(); G.call('avisosActivar',['tk',{endpoint:'https://web.push.apple.com/a',keys:{p256dh:e.getPublicKey('base64url'),auth:crypto.randomBytes(16).toString('base64url')}}]); }
  return {G,env,cor,w:()=>G.run('CALC_.cifras(leerTodo_())'),gasta:(imp,f)=>G.call('guardarMovimientos',['tk',[{f:f||hoy,tipo:'Gasto',cat:OC,cta:CTA,imp:r2(imp),per:'Raúl',nota:'prueba'}]])}; }
let A=nuevo('2026-12-22'), w=A.w(); A.G.call('datosTodo',['tk']); const al80=w.semana_toca*0.8-w.semana_llevas;
ok(al80>3&&A.cor.length===0,`ahora lleva ${w.semana_llevas} de ${w.semana_toca}: no avisa`);
A.gasta(al80-1); A.G.call('datosTodo',['tk']); ok(A.cor.length===0,'por debajo del 80 %: no avisa');
A.gasta(1.01); ok(A.cor.length===1&&/poco ocio/.test(A.cor[0].subject)&&/80 %/.test(A.cor[0].body),'al llegar al 80 %: avisa al momento ('+(A.cor[0]||{}).body.split('\n')[0]+')');
A.gasta(1); A.G.call('datosTodo',['tk']); A.G.call('guardarWidget',['tk',A.w()]); A.G.run('recalcularWidget_()'); ok(A.cor.length===1,'más gastos y recargas la misma semana: no repite');
let m=A.G.run('leerTodo_().movs').filter(x=>x.nota==='prueba'&&x.imp>2)[0]; A.G.call('borrarMovimiento',['tk',m.fila,A.G.run(`huella_('${m.f}',${m.imp},'${m.cat}')`)]); A.gasta(m.imp); ok(A.cor.length===2,'si borras el gasto y lo vuelves a pasar: avisa otra vez');
A=nuevo('2026-12-22'); A.gasta(A.w().semana_toca+5); ok(A.cor.length===1&&/Ya no te queda/.test(A.cor[0].subject)&&/pasado/.test(A.cor[0].body),'si te pasas de golpe, lo dice: '+(A.cor[0]||{}).body.split('\n')[0]);
A=nuevo('2026-12-22',true); A.gasta(al80+1); ok(A.env.length===1&&A.cor.length===0,'con el iPhone activado: notificación y sin correo');
const P=A.G.props.AVISO_OCIO; const B=nuevo('2026-12-29',true); B.G.props.AVISO_OCIO=P; let x=B.w(); B.gasta(x.semana_toca*0.85-x.semana_llevas); ok(x.semana_n===2&&B.env.length===1,'la semana siguiente vuelve a avisar');
for (const t of ['atajo','atajo rápido']) { A=nuevo('2026-12-22',true); const c=A.G.call('crearClaveAtajo',['tk','iPhone']); const k=c.clave; if(!k){ ok(false,'clave de atajo: '+JSON.stringify(c)); continue; }
  A.G.run(`atajoTexto('${k}','${String(r2(al80+1)).replace('.',',')} euros en cañas')`); A.G.run(`atajoConfirmar('${k}','',${t!=='atajo'})`); ok(A.env.length===1,t+': también avisa'); }
A=nuevo('2026-12-22'); A.G.call('guardarMovimientos',['tk',[{f:'2026-12-22',tipo:'Gasto',cat:'Gasolina ⛽',cta:'Cuenta Nomina ING',imp:5,per:'Raúl',nota:'x'}]]); ok(A.cor.length===0,'un gasto que no es de ocio no avisa');
A.G.call('guardarWidget',['tk',{semana_llevas:99,semana_toca:100,semana_queda:1,semana_n:1,cobro:'2027-01-28',semana_fin:'2026-12-27'}]); ok(A.cor.length===0,'cifras inventadas desde fuera: se recalculan y no avisa');
console.log(mal?mal+' FALLAN':'todo bien'); process.exit(mal?1:0);
