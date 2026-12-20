// Devolución «Repone: …» de una deuda con el ahorro: debe gastar el presupuesto de regalos del mes, no el ocio.
// Uso: node test/regalos_devolucion_test.js /ruta/datos (trabaja sobre una copia en memoria; no toca tus datos)
const M = require('./gas_mock'), dir = process.argv[2] || '/home/claude/data';
const CAT = 'Regalos y Cumpleaños 🎁';
const G = M(dir, { hoy: '2026-12-20', transformarCodigo: s => s.replace('return { cifras: function',
  'return { calc: function (p) { return calc(p); }, cargar: function (d) { cargar(JSON.parse(JSON.stringify(d))); }, perIdx: perIdx, perActual: function () { return PER[perIdx(hoy)]; }, cifras: function') });
const K = M.claveAtajo(G);
function resumen() {
  return G.run(`(function(){ CALC_.cargar(leerTodo_()); var R=CALC_.calc(CALC_.perActual()); var c=R.cat[${JSON.stringify(CAT)}]||{act:0,pres:0};
    return { regalosAct:c.act, regalosPres:c.pres, devol:R.devol, ocio:R.ocio, variable:R.variable }; })()`);
}
const antes = resumen();
const r = G.run(`guardarMovimientos(${JSON.stringify(K)}, [{f:'2026-12-20', tipo:'Devolución', cat:'Fondo Emergencia', cta:'Trade Republic', imp:100, per:'Raúl', nota:'Repone: Airpods Paula'}])`);
const despues = resumen();
let fallos = 0; const ok = (c, m) => { console.log((c ? 'bien  ' : 'MAL   ') + m); if (!c) fallos++; };
ok(r && r.ok, 'se guarda la devolución');
ok(Math.abs((despues.regalosAct - antes.regalosAct) - 100) < 0.01, `regalos gastados +100 (antes ${antes.regalosAct}, después ${despues.regalosAct})`);
ok(Math.abs(despues.devol - antes.devol) < 0.01, 'no resta del ocio como devolución');
ok(Math.abs(despues.ocio - antes.ocio) < 0.01, 'el ocio no cambia');
console.log(fallos ? fallos + ' FALLAN' : 'todo bien');
process.exit(fallos ? 1 : 0);
