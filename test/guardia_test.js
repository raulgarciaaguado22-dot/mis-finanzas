// El atajo y la voz avisan en el resumen si ese dinero ya está apuntado. Uso: node … /ruta/datos
const M=require('./gas_mock'), dir=process.argv[2]||'/home/claude/data'; let mal=0; const ok=(c,m)=>{ console.log((c?'bien  ':'MAL   ')+m); if(!c) mal++; };
const G=M(dir,{hoy:'2026-12-22'}), i=t=>G.call('interpretar',['tk',t]).items[0];
const a=i('12,34 euros de gasolina repsol'); ok(!(a.avisos||[]).some(x=>/igual|ya están/.test(x)),'la primera vez no molesta');
G.call('apuntar',['tk',[a]]); const b=i('12,34 euros de gasolina repsol'); ok((b.avisos||[]).some(x=>/apunte igual/.test(x)),'la segunda avisa: '+(b.avisos||[]).join(' · '));
ok(!(i('12,35 euros de gasolina repsol').avisos||[]).some(x=>/igual/.test(x)),'otro importe: no molesta');
// Sacar del ahorro crea la deuda; corregir o borrar la mantiene al día
const deu=()=>G.run('leerDeudasAhorro_()'), n0=deu().length, F='Fondo Emergencia', TR='Trade Republic', mv=n=>G.run('leerTodo_().movs').filter(m=>m.nota===n)[0], hu=m=>G.run(`huella_('${m.f}',${m.imp},${JSON.stringify(m.cat)})`);
G.call('guardarMovimientos',['tk',[{f:'2026-12-22',tipo:'Gasto',cat:F,cta:TR,imp:80,per:'Raúl',nota:'Lámpara salón'}]]); let q=deu().slice(-1)[0];
ok(deu().length===n0+1&&q.n==='Lámpara salón'&&q.imp===80&&q.devuelto===0&&q.cta===TR,'gasto del fondo: crea la deuda de 80 €');
let m=mv('Lámpara salón'); G.call('editarMovimiento',['tk',m.fila,hu(m),{...m,imp:90}]); q=deu().slice(-1)[0]; ok(deu().length===n0+1&&q.imp===90,'si corriges el gasto a 90, la deuda es de 90');
const rp=G.call('reponerDeuda',['tk',q.fila,30]); ok(rp.ok&&deu().slice(-1)[0].devuelto===30,'«Repuesto» 30: devuelto 30');
m=G.run('leerTodo_().movs').filter(x=>/^Repone: Lámpara/.test(x.nota))[0]; G.call('editarMovimiento',['tk',m.fila,hu(m),{...m,imp:20}]); ok(deu().slice(-1)[0].devuelto===20,'si corriges la devolución a 20, devuelto 20');
m=G.run('leerTodo_().movs').filter(x=>/^Repone: Lámpara/.test(x.nota))[0]; G.call('borrarMovimiento',['tk',m.fila,hu(m)]); ok(deu().slice(-1)[0].devuelto===0,'si la borras, vuelve a estar pendiente');
m=mv('Lámpara salón'); G.call('borrarMovimiento',['tk',m.fila,hu(m)]); ok(deu().length===n0,'si borras el gasto, desaparece la deuda');
G.call('guardarMovimientos',['tk',[{f:'2026-12-22',tipo:'Gasto',cat:'Muebles Casa',cta:TR,imp:50,per:'Raúl',nota:'Silla'},{f:'2026-12-22',tipo:'Gasto',cat:'Ocio Personal 💲',cta:'Cuenta NoCuenta ING',imp:5,per:'Raúl',nota:'Bar'}]]); ok(deu().length===n0,'muebles y ocio no crean deuda');
console.log(mal?mal+' FALLAN':'todo bien'); process.exit(mal?1:0);
