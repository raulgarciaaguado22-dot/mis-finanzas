// Préstamo del coche: baja solo cada día de cuota (sistema francés) y la cuota sale de Revolut.
// Uso: node test/coche_test.js /ruta/datos   (en memoria: no toca tus datos)
const M = require('./gas_mock'), dir = process.argv[2] || '/home/claude/data';
let fallos = 0; const ok = (c, m) => { console.log((c ? 'bien  ' : 'MAL   ') + m); if (!c) fallos++; };
const rev = G => G.run("leerTodo_().saldos.filter(function(s){ return s.n==='Revolut'; })[0].imp");
const pend = (G, h) => G.run(`CALC_.coche(ajustesHoja_(), '${h}').pend`);
{ const G = M(dir, { hoy: '2026-12-21' });
  ok(pend(G, '2026-12-21') === 3028.86, 'hoy quedan 3.028,86 € (dato del banco tras la cuota del 17/12)');
  ok(Math.abs(rev(G) - 0.05) < 0.005, 'Revolut: 215,54 € − la cuota del 17/12 (215,49 €) = 0,05 €');
  ok(pend(G, '2027-01-16') === 3028.86 && pend(G, '2027-01-17') === 2818.27, 'el 17/01 baja a 2.818,27 € (4,90 € de intereses + 210,59 € de capital)'); }
{ const G = M(dir, { hoy: '2027-01-20' }), tk = G.run('nuevaSesion_()');
  G.run(`guardarMovimientos(${JSON.stringify(tk)}, [{f:'2027-01-05', tipo:'Gasto', cat:'Coche 🚙', cta:'Cuenta Nomina ING', imp:215.5, per:'Raúl', nota:'Coche Ene'}])`);
  ok(Math.abs(rev(G) - 0.06) < 0.005, 'enero: apuntas la cuota desde la Nómina (+215,50 a Revolut) y el 17 se cobra (−215,49): Revolut 0,06 €'); }
{ const G = M(dir, { hoy: '2027-01-20' }), tk = G.run('nuevaSesion_()');
  G.run(`guardarMovimientos(${JSON.stringify(tk)}, [{f:'2027-01-17', tipo:'Gasto', cat:'Coche 🚙', cta:'Revolut', imp:215.49, per:'Raúl', nota:'Coche Ene'}])`);
  ok(Math.abs(rev(G) - (0.05 - 215.49)) < 0.005, 'si la apuntas directamente en Revolut, el cobro no se cuenta dos veces'); }
console.log(fallos ? fallos + ' FALLAN' : 'todo bien'); process.exit(fallos ? 1 : 0);
