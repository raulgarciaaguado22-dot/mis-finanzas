// Préstamo del coche: baja solo cada día de cuota (sistema francés) y la cuota sale de su cuenta (Revolut).
// Las cifras se leen de AJUSTES y SALDOS de tus datos: el código no lleva importes tuyos.
// Uso: node test/coche_test.js /ruta/datos   (en memoria: no toca tus datos)
const M = require('./gas_mock'), dir = process.argv[2] || '/home/claude/data';
let fallos = 0; const ok = (c, m) => { console.log((c ? 'bien  ' : 'MAL   ') + m); if (!c) fallos++; };
const r2 = x => Math.round(x * 100) / 100, n = v => parseFloat(String(v).replace(',', '.'));
const G0 = M(dir, { hoy: '2026-12-21' }), A = G0.run('ajustesHoja_()');
const P0 = n(A.coche_pendiente), q = n(A.coche_cuota), tin = n(A.coche_tin), cta = String(A.coche_cuenta);
const f0 = String(A.coche_fecha).replace(/^'/, '').slice(0, 10), dia = String(A.coche_dia).padStart(2, '0');
const sig = (() => { let [y, m] = f0.split('-').map(Number); m++; if (m > 12) { m = 1; y++; } return y + '-' + String(m).padStart(2, '0') + '-' + dia; })();
const ant = sig.slice(0, 8) + String(+dia - 1).padStart(2, '0'), pos = sig.slice(0, 8) + String(+dia + 3).padStart(2, '0');
const rev = G => G.run(`leerTodo_().saldos.filter(function(s){ return s.n===${JSON.stringify(cta)}; })[0]`);
const pend = (G, h) => G.run(`CALC_.coche(ajustesHoja_(), '${h}').pend`);
const s0 = rev(G0), cuentaAntes = s0.fecha <= f0 ? 1 : 0;   // la cuota de coche_fecha ya cobrada si es posterior a su saldo de partida
ok(pend(G0, '2026-12-21') === P0, 'hoy queda lo que dice AJUSTES (dato del banco tras la cuota de ' + f0 + ')');
ok(Math.abs(s0.imp - r2(s0.base - cuentaAntes * q)) < 0.005, 'la cuenta del coche descuenta la cuota cobrada después de su saldo de partida');
const it = r2(P0 * tin / 1200);
ok(pend(G0, ant) === P0 && pend(G0, sig) === r2(P0 - r2(q - it)), 'el día de la siguiente cuota baja solo lo que es capital (cuota − intereses)');
{ const G = M(dir, { hoy: pos }), tk = G.run('nuevaSesion_()');
  G.run(`guardarMovimientos(${JSON.stringify(tk)}, [{f:'${sig.slice(0, 8)}05', tipo:'Gasto', cat:${JSON.stringify(A.coche_categoria)}, cta:'Cuenta Nomina ING', imp:${q}, per:'Raúl', nota:'prueba'}])`);
  ok(Math.abs(rev(G).imp - r2(s0.base - cuentaAntes * q)) < 0.005, 'si apuntas la cuota desde la Nómina, entra en la cuenta del coche y el día de cuota sale: queda igual'); }
{ const G = M(dir, { hoy: pos }), tk = G.run('nuevaSesion_()');
  G.run(`guardarMovimientos(${JSON.stringify(tk)}, [{f:'${sig}', tipo:'Gasto', cat:${JSON.stringify(A.coche_categoria)}, cta:${JSON.stringify(cta)}, imp:${q}, per:'Raúl', nota:'prueba'}])`);
  ok(Math.abs(rev(G).imp - r2(s0.base - (cuentaAntes + 1) * q)) < 0.005, 'si la apuntas directamente en esa cuenta, el cobro no se cuenta dos veces'); }
console.log(fallos ? fallos + ' FALLAN' : 'todo bien'); process.exit(fallos ? 1 : 0);
