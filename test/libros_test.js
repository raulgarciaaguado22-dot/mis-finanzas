// Cada apunte mueve sus saldos y, al borrarlo, quedan como estaban (al céntimo), en los tres libros.
// Y lo de la casa no toca las cuentas personales, ni al revés.
const M = require('./gas_mock'), G = M(process.argv[2] || '/home/claude/data', { hoy: '2026-12-20' });
let ok = 0, mal = 0; const t = (c, m) => { if (c) ok++; else { mal++; console.log('FALLA: ' + m); } };
const S = () => { const o = {}; G.call('datosTodo', ['tk']).d.saldos.forEach(s => o[s.n] = s.imp); return o; };
const N = 'Cuenta Nomina ING', O = 'Cuenta NoCuenta ING', TR = 'Trade Republic', CJ = 'Cuenta NoCuenta ING Conjunta';
const igual = (a, b, txt) => { for (const k in a) t(Math.abs(a[k] - b[k]) < 0.005, txt + ' · ' + k + ' ' + a[k] + ' ≠ ' + b[k]); };
const s0 = S(), hoy = '2026-12-20';
// Personal: ahorro desde la NoCuenta
G.call('apuntar', ['tk', [{ libro: 'personal', f: hoy, tipo: 'Ahorro', cat: 'Ahorro Trade Republic 📈', cta: TR, de: O, imp: 33.33, nota: 'prueba' }]]);
let s1 = S(); t(Math.abs(s1[O] - (s0[O] - 33.33)) < 0.005 && Math.abs(s1[TR] - (s0[TR] + 33.33)) < 0.005 && s1[N] === s0[N] && s1[CJ] === s0[CJ], 'ahorro desde NoCuenta mueve mal: ' + JSON.stringify([s1[O], s1[TR], s1[N]]));
let d = G.call('datosTodo', ['tk']).d, m = d.movs.find(x => x.nota === 'prueba');
t(m && m.de === O, 'no se guarda la otra cuenta');
// Editar: ahora sale de la Nómina y son 20
G.call('editarMovimiento', ['tk', m.fila, m.f + '|33.33|' + m.cat, { f: hoy, tipo: 'Ahorro', cat: m.cat, cta: TR, imp: 20, nota: 'prueba', de: N }]);
s1 = S(); t(Math.abs(s1[O] - s0[O]) < 0.005 && Math.abs(s1[N] - (s0[N] - 20)) < 0.005 && Math.abs(s1[TR] - (s0[TR] + 20)) < 0.005, 'editar no recoloca los saldos');
d = G.call('datosTodo', ['tk']).d; m = d.movs.find(x => x.nota === 'prueba');
G.call('borrarMovimiento', ['tk', m.fila, m.f + '|20.00|' + m.cat]); igual(s0, S(), 'borrar personal');
// Retirada de una hucha a la Nómina
G.call('apuntar', ['tk', [{ libro: 'personal', f: hoy, tipo: 'Gasto', cat: 'Fondo Emergencia', cta: TR, de: N, imp: 15, nota: 'ret' }]]);
s1 = S(); t(Math.abs(s1[TR] - (s0[TR] - 15)) < 0.005 && Math.abs(s1[N] - (s0[N] + 15)) < 0.005, 'retirada mueve mal');
d = G.call('datosTodo', ['tk']).d; m = d.movs.find(x => x.nota === 'ret'); G.call('borrarMovimiento', ['tk', m.fila, m.f + '|15.00|' + m.cat]); igual(s0, S(), 'borrar retirada');
// Casa: un gasto mueve la conjunta y nada más; editar y borrar lo devuelven
G.call('apuntar', ['tk', [{ libro: 'casa', f: hoy, tipo: 'Gasto', cat: 'Gasto Casa', cta: CJ, imp: 12.34, concepto: 'Luz prueba', quien: 'Ambos' }]]);
s1 = S(); t(Math.abs(s1[CJ] - (s0[CJ] - 12.34)) < 0.005 && s1[N] === s0[N] && s1[O] === s0[O], 'gasto de casa mueve mal');
d = G.call('datosTodo', ['tk']).d; let c = d.casa.registro.find(x => x.concepto === 'Luz prueba');
G.call('editarCasa', ['tk', c.fila, c.f + '|12.34|Gasto Casa', { f: hoy, concepto: 'Luz prueba', cat: 'Gasto Casa', tipo: 'Ingreso', imp: 10, cta: CJ, quien: 'Paula' }]);
s1 = S(); t(Math.abs(s1[CJ] - (s0[CJ] + 10)) < 0.005, 'editar casa no recoloca la conjunta: ' + s1[CJ]);
G.call('borrarCasa', ['tk', c.fila, c.f + '|10.00|Gasto Casa']); igual(s0, S(), 'borrar casa');
// Traspaso
G.call('apuntar', ['tk', [{ libro: 'traspaso', f: hoy, imp: 7.5, origen: N, destino: O, nota: 'tp' }]]);
s1 = S(); t(Math.abs(s1[N] - (s0[N] - 7.5)) < 0.005 && Math.abs(s1[O] - (s0[O] + 7.5)) < 0.005, 'traspaso mueve mal');
d = G.call('datosTodo', ['tk']).d; const tr = d.traspasos.find(x => x.nota === 'tp');
G.call('borrarTraspaso', ['tk', tr.fila, tr.f + '|7.50|' + N + '>' + O]); igual(s0, S(), 'borrar traspaso');
console.log(ok + ' bien, ' + mal + ' mal'); process.exit(mal ? 1 : 0);
