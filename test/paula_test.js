// App de Paula en memoria. node test/paula_test.js /ruta/datos_paula   (datos fuera del repositorio)
const M = require('./gas_mock'), dir = process.argv[2] || '/home/claude/paula_datos';
let mal = 0; const ok = (c, m) => { console.log((c ? 'bien  ' : 'MAL   ') + m); if (!c) mal++; };
const G = M(dir, { hoy: '2026-12-29', app: 'paula' }), d0 = G.call('datosTodo', ['t']);
ok(d0.ok && d0.d.movs.length === 0 && d0.d.casa.fijos.length === 0, 'abre vacía y sin CASA');
ok(!G.hojas.CASA, 'no crea la hoja CASA');
ok(!['guardarCasa', 'aportarCasa', 'cobrarRecibo', 'editarCasa', 'borrarCasa', 'guardarFijoCasa'].some(f => G.run('Object.keys(apiFunciones_())').includes(f)), 'el servidor no admite acciones de CASA');
const s = n => G.run('leerTodo_()').saldos.find(x => x.n === n).imp;
ok(G.call('guardarSaldo', ['t', 'Cuenta Nomina ING', 50, '2026-12-27']).ok && s('Cuenta Nomina ING') === 50, 'primer saldo: se acepta sin descuadre');
for (const [f, tipo, cat, cta, imp] of [
  ['me han pagado la nómina 1500', 'Ingreso', 'Ingreso 1', 'Nomina', 1500], ['he pasado 600 a la cuenta de la casa', 'Gasto', 'Gastos Casa', 'Nomina', 600],
  ['mi parte de la casa 610', 'Gasto', 'Gastos Casa', 'Nomina', 610], ['cine 8,73 con la nocuenta', 'Gasto', 'Ocio', 'NoCuenta', 8.73],
  ['cena 20', 'Gasto', 'Ocio', 'NoCuenta', 20], ['200 del préstamo de Raúl', 'Gasto', 'Préstamo Raúl', 'Nomina', 200], ['200 del préstamo de mi padre', 'Gasto', 'Préstamo Papá', 'Nomina', 200], ['he pagado la cuota a mi padre 200', 'Gasto', 'Préstamo Papá', 'Nomina', 200], ['le he pagado a raúl 200 del préstamo', 'Gasto', 'Préstamo Raúl', 'Nomina', 200],
  ['40 de gasolina', 'Gasto', 'Gasolina', 'Nomina', 40],
  ['he metido 100 en la naranja', 'Ahorro', 'Ahorro ING', 'Naranja', 100], ['raúl me ha devuelto 27,89 del alcampo', 'Ingreso', 'Adelantos', 'Nomina', 27.89],
  ['luz 63,20', 'Gasto', 'Gastos Casa', 'Nomina', 63.2], ['45 en mercadona', 'Gasto', 'Comida Casa', 'Nomina', 45], ['traspaso de 100 a trade republic', 'Ahorro', 'Ahorro Trade', 'Trade', 100],
  ['luz 63 con la conjunta', 'Gasto', 'Gastos Casa', 'Nomina', 63]]) {
  const x = G.call('interpretar', ['t', f]).items[0] || {};
  ok(x.libro === 'personal' && x.tipo === tipo && String(x.cat).startsWith(cat) && x.cta.includes(cta) && x.imp === imp && x.per === 'Paula', `«${f}» → ${x.libro} ${x.tipo} ${x.cat} ${x.cta} ${x.imp} ${x.per}`);
}
const dos = G.call('interpretar', ['t', 'me han pagado la nómina 1500 y cena 20']).items; ok(dos.length === 2 && dos[1].tipo === 'Gasto' && dos[1].cat.startsWith('Ocio'), 'nómina y cena en la misma frase');
ok(d0.d.bancos.map(b => b.n).join() === 'ING,Trade Republic,Revolut,En mano', 'las cuentas salen por banco');
const r = G.call('guardarMovimientos', ['t', [{ f: '2026-12-29', tipo: 'Ingreso', cat: 'Ingreso 1 (Trabajo) 🤑', cta: 'Cuenta Nomina ING', imp: 1500, nota: 'n' }, { f: '2026-12-29', tipo: 'Gasto', cat: 'Gastos Casa 🏠', cta: 'Cuenta Nomina ING', imp: 600, nota: 'c' }]]);
ok(r.ok && s('Cuenta Nomina ING') === 950, 'guarda la nómina y la casa: Nómina ' + s('Cuenta Nomina ING'));
ok(G.hojas.MOVIMIENTOS[1][9] === 'Paula', 'la persona es Paula');
const m = r.d.movs.find(x => x.nota === 'c'), h = m.f + '|' + m.imp.toFixed(2) + '|' + m.cat;
let e = G.call('editarMovimiento', ['t', m.fila, h, { f: m.f, tipo: 'Gasto', cat: m.cat, cta: m.cta, imp: 650, nota: 'c' }]);
ok(e.ok && s('Cuenta Nomina ING') === 900, 'editar «Gastos Casa»: ' + (e.error || s('Cuenta Nomina ING')));
e = G.call('borrarMovimiento', ['t', m.fila, m.f + '|650.00|' + m.cat]); ok(e.ok && s('Cuenta Nomina ING') === 1550, 'borrar «Gastos Casa»: ' + (e.error || s('Cuenta Nomina ING')));
ok(G.call('guardarFondo', ['t', 3000]).ok && G.run('leerTodo_()').ajustes.fondo_objetivo === 3000 && !G.call('guardarFondo', ['', 1]).ok && !G.call('guardarFondo', ['t', '=1']).ok, 'objetivo del fondo');
ok(G.call('guardarPresupuesto', ['t', 'Gastos Casa 🏠', 600, null, '2027-01', false]).ok, 'presupuesto');
ok(G.call('crearCategoria', ['t', 'Gimnasio 💪', 'variable', 35, '2027-01', false]).ok, 'categoría nueva');
const a = G.call('agente', ['t', [{ rol: 'yo', texto: 'cena 20' }], {}]); ok(a.ok && a.motor === 'reglas', 'el agente sin clave apunta con reglas, sin gastar');
G.run('agentePartes_(leerTodo_(),{},"2026-12-29")'); G.run('avisoRecibosDiario()'); ok(true, 'aviso diario sin errores');
// Ámbito «No cuenta»: se ve, pero no suma
G.hojas.MOVIMIENTOS.splice(1, 0, ['2026-12-29', '', '', '', 'No cuenta', 'Gasto', 'Gastos Casa 🏠', 'Cuenta Nomina ING', 77, 'Paula', 'dup', '']);
const n0 = s('Cuenta Nomina ING'), g0 = G.run("CALC_.mes(leerTodo_()).gastos"); G.hojas.MOVIMIENTOS[1][4] = 'Personal'; const n1 = s('Cuenta Nomina ING'), g1 = G.run("CALC_.mes(leerTodo_()).gastos");
ok(Math.abs(n0 - n1 - 77) < 0.005 && Math.abs(g1 - g0 - 77) < 0.005 && G.run('leerTodo_()').movs.some(m => m.nota === 'dup'), 'un apunte «No cuenta» no mueve saldo ni gastos');
// alta de Paula con el código de un solo uso, y entrada de verdad
const X = M(dir, { hoy: '2026-12-29', app: 'paula', sesionReal: true }), cod = () => X.run("leerAjuste_('codigo_alta')"), PW = ['prueba', 'larga', 2468].join('-');
ok(!X.call('crearAcceso', ['', 'paula', PW, '']).ok, 'sin código generado no deja crear acceso');
X.run('generarAlta()'); const c0 = cod(); ok(/^\w{4}-\w{4}-\w{4}$/.test(c0), 'genera el código');
ok(!X.call('crearAcceso', ['AAAA-BBBB-CCCC', 'paula', PW, '']).ok && !X.call('crearAcceso', [c0, 'paula', 'corta1', '']).ok && !X.call('crearAcceso', [c0, 'pa ula', PW, '']).ok && !X.call('crearAcceso', [c0, 'paula', PW, '=1+1']).ok, 'rechaza código, contraseña, usuario y correo malos');
ok(X.call('accesoEstado', []).configurado === false && X.call('crearAcceso', [c0.toLowerCase(), 'paula', PW, 'p@example.com']).ok && X.call('accesoEstado', []).configurado, 'crea el acceso');
ok(!cod() && !X.call('crearAcceso', [c0, 'otra', PW, '']).ok, 'el código no vale dos veces');
ok(!X.call('entrar', ['paula', 'otra-cosa-99', '', '']).ok && X.call('entrar', ['raul', PW, '', '']).ok === false, 'no entra con datos malos');
const en = X.call('entrar', ['paula', PW, '', '']); ok(en.ok && en.token && X.call('datosTodo', [en.token]).ok, 'entra con los suyos'); ok(X.call('datosTodo', ['x']).caducada, 'sin sesión no hay datos'); ok(X.run('correoAvisos_()') === 'p@example.com', 'los avisos van a su correo');
{ const V = M(dir, { hoy: '2026-12-29', app: 'paula' }); V.call('guardarSaldo', ['t', 'Cuenta Nomina ING', 100, '2026-12-29']); const P0 = V.call('datosTodo', ['t']).d, pp = P0.periodos.find(p => p.ini <= P0.hoy && p.fin >= P0.hoy); V.call('guardarMovimientos', ['t', [{ f: '2026-12-29', tipo: 'Ingreso', cat: 'Ingreso 1 (Trabajo) 🤑', cta: 'Cuenta Nomina ING', imp: 1000, nota: 'n' }]]); const D1 = V.call('datosTodo', ['t']).d; ok(D1.restos[pp.ini] === 100, 'lo que quedaba antes de cobrar se suma a repartir: ' + D1.restos[pp.ini]); }
{ const V = M(dir, { hoy: '2026-12-29', app: 'paula' }); const g = V.call('datosTodo', ['t']).d.cats.find(c => /^Regalos y/.test(c.n)).n; V.call('guardarSaldo', ['t', 'Revolut', 60, '2026-12-29']); let q = V.call('guardarMovimientos', ['t', [{ f: '2026-12-29', tipo: 'Gasto', cat: g, cta: 'Cuenta Nomina ING', de: 'Revolut', imp: 300, nota: 'aparto' }]]); const rv = () => V.run('leerTodo_()').saldos.find(x => x.n === 'Revolut').imp; ok(q.ok && rv() === 360, 'apartar 300 en Revolut: ' + rv()); q = V.call('guardarMovimientos', ['t', [{ f: '2026-12-29', tipo: 'Gasto', cat: g, cta: 'Revolut', imp: 40, nota: 'regalo' }]]); ok(q.ok && rv() === 320, 'gastar 40 de lo apartado: ' + rv()); }
console.log(mal ? mal + ' FALLAN' : 'todo bien'); process.exit(mal ? 1 : 0);
