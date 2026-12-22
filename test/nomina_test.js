// Mes siguiente completo: al apuntar la nómina todo cuadra solo. Uso: node test/nomina_test.js /ruta/datos  (en memoria)
const M=require('./gas_mock'), fs=require('fs'), vm=require('vm'), dir=process.argv[2]||'/home/claude/data';
let mal=0; const ok=(c,m)=>{ console.log((c?'bien  ':'MAL   ')+m); if(!c) mal++; }, r2=x=>Math.round(x*100)/100;
// Las funciones del cuadro son de la app: se cargan de App.html y se les dan los datos del servidor
const html=fs.readFileSync(__dirname+'/../apps-script/App.html','utf8');
const f=n=>{ const i=html.indexOf('\nfunction '+n+'('); let k=html.indexOf('{',i),d=0,j=k; for(;;j++){ if(html[j]==='{')d++; if(html[j]==='}'&&--d===0)break; } return html.slice(i,j+1); };
const plan=(G)=>{ const d=JSON.parse(JSON.stringify(G.run('leerTodo_()'))), cal=G.run(`(function(){ var R=CALC_.mes(leerTodo_()); return JSON.stringify(R); })()`);
  const c={D:d,A:d.ajustes,PER:d.periodos,S:{},hoy:d.hoy,CAT:{},R:JSON.parse(cal),eur:x=>x.toFixed(2),esc:x=>x,limpia:x=>x,adelantos:()=>({pend:0}),aj:(k,v)=>d.ajustes[k]!==undefined&&d.ajustes[k]!==''?d.ajustes[k]:v,parseFloat,Math,String,Object};
  vm.createContext(c); vm.runInContext(['saldoDe','perIdx','mesDe','colchonApuntes','colchonHoy','dineroPlan'].map(f).join('\n'),c); return Object.assign(vm.runInContext('dineroPlan(R)',c),{R:c.R}); };
const NOM='Cuenta Nomina ING', NOC='Cuenta NoCuenta ING';
const G=M(dir,{hoy:'2027-01-28'}), per=G.run('leerTodo_().periodos').filter(p=>p.mes===2&&p.anio===2027)[0];
const cat=G.run("leerTodo_().cats").filter(c=>c.b==='ingreso'&&/trabajo/i.test(c.n))[0].n, colch=G.run("leerTodo_().cats").filter(c=>/colch/i.test(c.n))[0].n;
const D0=per.ini; const run=D0<='2027-01-28'?G:M(dir,{hoy:D0});
const mov=L=>{ const r=run.call('guardarMovimientos',['tk',L]); if(!r.ok) throw new Error(r.error); };
let X=plan(run); const antes=r2(X.T);
ok(X.R.espera&&X.pasos.length===0&&X.exceso===0&&X.R.resto===0, 'antes de apuntar la nómina: espera, sin ocio negativo ni traspasos');
ok(X.M===antes&&Math.abs(X.U)<0.005, `el resto del mes anterior es todo lo que hay (${X.M} €) y no sobra ni falta nada`);
mov([{f:D0,tipo:'Ingreso',cat,cta:NOM,imp:3300,per:'Raúl',nota:'prueba'}]); X=plan(run);
ok(!X.R.espera&&Math.abs(X.U)<0.005, `al apuntar la nómina cuadra solo: sin asignar ${X.U} €`);
const hacer=()=>{ X.pasos.forEach(p=>run.call('agenteConfirmar',['tk',[]])); };
ok(X.pasos.every(p=>p.imp<=(p.de===NOM?X.N:X.O)+0.005), 'los traspasos que pide se pueden hacer: '+X.pasos.map(p=>p.de.replace('Cuenta ','')+' → '+p.a.replace('Cuenta ','')+' '+p.imp).join(', '));
const N0=X.N-X.pasos.filter(p=>p.de===NOM).reduce((a,p)=>a+p.imp,0)+X.pasos.filter(p=>p.a===NOM).reduce((a,p)=>a+p.imp,0), O0=X.T-N0-(X.E||0);
if(!X.exceso) ok(Math.abs(N0-X.P-X.M)<0.05&&Math.abs(O0-X.Q)<0.05, `después de hacerlos: Nómina ${r2(N0)} = presupuestos ${X.P} + resto ${X.M}; NoCuenta ${r2(O0)} = ocio ${X.Q}`);
const M0=X.M; mov([{f:D0,tipo:'Gasto',cat:colch,cta:NOM,imp:1.5,per:'Raúl',nota:'p'},{f:D0,tipo:'Gasto',cat:'Gasolina ⛽️',cta:NOM,imp:20,per:'Raúl',nota:'p'},{f:D0,tipo:'Gasto',cat:'Ocio Personal 💲',cta:NOC,imp:7.25,per:'Raúl',nota:'p'},{f:D0,tipo:'Ingreso',cat:'Ingreso 2 🤑',cta:NOC,imp:100,per:'Raúl',nota:'p'}]); X=plan(run);
ok(Math.abs(X.U)<0.005&&r2(M0-X.M)===1.5, `tras gastos e ingreso extra sigue cuadrando (${X.U} €) y el colchón baja lo gastado`);
ok(run.call('guardarColchon',['tk',2,per.anio+'-02']).ok&&r2(plan(run).M-X.M)===2, 'corrección a mano: vale para su mes');
ok(!run.call('guardarColchon',['tk',2,'x']).ok&&!run.call('guardarColchon',['tk','2','2027-02']).ok&&!run.call('guardarColchon',['',2,'2027-02']).ok, 'rechaza mes malo, texto y sin sesión');
const E=M(dir,{hoy:'2026-12-22'}); E.hojas&&0; ok(Math.abs(plan(E).U)<0.005||!plan(E).R.ingresos, `el mes actual cuadra (${plan(E).M} de resto, ${plan(E).U})`);
console.log(mal?mal+' FALLAN':'todo bien'); process.exit(mal?1:0);
