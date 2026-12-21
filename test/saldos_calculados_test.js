// Saldos calculados con los apuntes (SALDOS D = partida, E = fecha).
// · Activar no cambia ninguna cifra.  · Apuntar por la app, escribir a mano en la hoja, editar y borrar
//   mueven el saldo sin tocar la columna D.  · Poner el saldo del banco fija la partida o avisa del descuadre.
// Uso: node test/saldos_calculados_test.js /ruta/datos   (en memoria: no toca tus datos)
const M = require('./gas_mock'), dir = process.argv[2] || '/home/claude/data';
let fallos = 0; const ok = (c, m) => { console.log((c ? 'bien  ' : 'MAL   ') + m); if (!c) fallos++; };
const G = M(dir, { hoy: '2026-12-21' }), tk = G.run('nuevaSesion_()');
const TR = 'Trade Republic', NOM = 'Cuenta Nomina ING', NC = 'Cuenta NoCuenta ING', CJ = 'Cuenta NoCuenta ING Conjunta';
const saldos = () => G.run(`(function(){ var o={}; leerTodo_().saldos.forEach(function(s){ o[s.n]=s.imp; }); return o; })()`);
const colD = () => G.run(`(function(){ var o={}; datos_('SALDOS').forEach(function(r){ o[txt_(r[0])]=num_(r[3]); }); return o; })()`);
const cifras = () => JSON.stringify(G.run('CALC_.cifras(leerTodo_())'));
const r2 = x => Math.round(x * 100) / 100;

const antes = saldos(), cifAntes = cifras();
G.run('activarSaldosCalculados()');
const desp = saldos();
ok(Object.keys(antes).every(k => Math.abs(antes[k] - desp[k]) < 0.005), 'activar: ningún saldo cambia ' + JSON.stringify(desp));
ok(cifras() === cifAntes, 'activar: el ocio y el widget dan lo mismo');
G.run('activarSaldosCalculados()');
ok(Object.keys(antes).every(k => Math.abs(antes[k] - saldos()[k]) < 0.005), 'activar dos veces no cambia nada');

// 1) por la app: 30 € de ahorro de la Nómina a Trade Republic
let D0 = colD(), s0 = saldos();
const r = G.run(`guardarMovimientos(${JSON.stringify(tk)}, [{f:'2026-12-21', tipo:'Ahorro', cat:'Fondo Emergencia', cta:'Trade Republic', imp:30, per:'Raúl', nota:'prueba'}])`);
let s1 = saldos();
ok(r.ok && r2(s1[TR] - s0[TR]) === 30 && r2(s1[NOM] - s0[NOM]) === -30, `app: TR +30 (${s1[TR]}), Nómina −30 (${s1[NOM]})`);
ok(JSON.stringify(colD()) === JSON.stringify(D0), 'app: la columna D no se toca');
ok(Array.isArray(r.saldos) && r.saldos.some(x => x.cuenta === TR && r2(x.despues - x.antes) === 30), 'app: devuelve cómo quedan las cuentas (antes → después)');

// 2) a mano en la hoja: intereses de 2,10 € en Trade Republic (fila nueva arriba)
G.run(`(function(){ var h=hoja_('MOVIMIENTOS'); h.insertRowsBefore(2,1); h.getRange(2,1,1,11).setValues([[new Date(2026,11,21,12),'','','','Personal','Ingreso','INTERESES - Efectivo Trade Republic','Trade Republic',2.10,'Raúl','Intereses']]); })()`);
let s2 = saldos();
ok(r2(s2[TR] - s1[TR]) === 2.1, `a mano: los intereses suben Trade Republic al momento (${s2[TR]})`);
G.run(`onEdit({ range: hoja_('MOVIMIENTOS').getRange(2,1) })`);
const J = G.run(`(function(){ var v=datos_('SALDOS'), o={}; v.forEach(function(r){ o[txt_(r[0])]=num_(r[9]); }); return o; })()`);
ok(Math.abs(J[TR] - s2[TR]) < 0.005, `a mano: la columna J de SALDOS se pone al día (${J[TR]})`);

// 3) editar y borrar por la app
const fila = G.run(`leerTodo_().movs.filter(function(m){ return m.nota==='prueba'; })[0]`);
const hu = G.run(`huella_('${fila.f}', ${fila.imp}, ${JSON.stringify(fila.cat)})`);
G.run(`editarMovimiento(${JSON.stringify(tk)}, ${fila.fila}, ${JSON.stringify(hu)}, {f:'2026-12-21', tipo:'Ahorro', cat:'Fondo Emergencia', cta:'Trade Republic', imp:45, per:'Raúl', nota:'prueba'})`);
let s3 = saldos();
ok(r2(s3[TR] - s2[TR]) === 15 && r2(s3[NOM] - s2[NOM]) === -15, `editar 30 → 45: TR +15 (${s3[TR]})`);
const f2 = G.run(`leerTodo_().movs.filter(function(m){ return m.nota==='prueba'; })[0]`);
G.run(`borrarMovimiento(${JSON.stringify(tk)}, ${f2.fila}, huella_('${f2.f}', ${f2.imp}, ${JSON.stringify(f2.cat)}))`);
let s4 = saldos();
ok(r2(s4[TR] - s0[TR]) === 2.1 && r2(s4[NOM] - s0[NOM]) === 0, `borrar: vuelve a como estaba (+ los intereses): TR ${s4[TR]}, Nómina ${s4[NOM]}`);
ok(JSON.stringify(colD()) === JSON.stringify(D0), 'editar y borrar: la columna D sigue sin tocarse');

// 4) casa y traspasos también cuentan
const sc = saldos()[CJ];
G.run(`guardarCasa(${JSON.stringify(tk)}, [{f:'2026-12-21', concepto:'Luz 💡', cat:'Gasto Casa', tipo:'Gasto', imp:12.34, cta:${JSON.stringify(CJ)}, quien:'Ambos'}])`);
ok(r2(saldos()[CJ] - sc) === -12.34, 'casa: un gasto baja la conjunta');
const sn = saldos();
G.run(`apuntar(${JSON.stringify(tk)}, [{libro:'traspaso', f:'2026-12-21', origen:${JSON.stringify(NOM)}, destino:${JSON.stringify(NC)}, imp:5, nota:'prueba traspaso'}])`);
const st = saldos();
ok(r2(st[NOM] - sn[NOM]) === -5 && r2(st[NC] - sn[NC]) === 5, 'traspaso: Nómina −5, NoCuenta +5');

// 5) poner el saldo del banco: si cuadra fija la partida; si no, avisa sin pisar
const tr = saldos()[TR];
const g1 = G.run(`guardarSaldo(${JSON.stringify(tk)}, 'Trade Republic', ${tr}, '2026-12-21')`);
ok(g1.ok && g1.cuadra && Math.abs(saldos()[TR] - tr) < 0.005, `banco igual (${tr}): cuadra y el saldo no cambia`);
const g2 = G.run(`guardarSaldo(${JSON.stringify(tk)}, 'Trade Republic', ${r2(tr + 7)}, '2026-12-21')`);
ok(g2.ok && Math.abs(g2.descuadre + 7) < 0.005 && Math.abs(saldos()[TR] - tr) < 0.005, 'banco distinto: avisa del descuadre (−7) y no pisa el calculado');
G.run(`guardarSaldo(${JSON.stringify(tk)}, 'Trade Republic', ${r2(tr + 7)}, '2026-12-21', true)`);
ok(Math.abs(saldos()[TR] - r2(tr + 7)) < 0.005, '«el banco tiene razón»: el saldo pasa a ser el del banco');
G.run(`guardarMovimientos(${JSON.stringify(tk)}, [{f:'2026-12-21', tipo:'Gasto', cat:'Fondo Emergencia', cta:'Trade Republic', imp:1, per:'Raúl', nota:'después del banco'}])`);
ok(Math.abs(saldos()[TR] - r2(tr + 6)) < 0.005, 'y lo que apuntas después sigue moviéndolo (−1)');
console.log(fallos ? fallos + ' FALLAN' : 'todo bien');
process.exit(fallos ? 1 : 0);
