// Batería de frases del atajo/asistente: cada frase debe dar exactamente lo esperado.
// Uso: node test/frases_test.js /ruta/datos   (datos fuera del repositorio)
const M = require('./gas_mock'), G = M(process.argv[2] || '/home/claude/data', { hoy: '2026-12-20' }), K = M.claveAtajo(G);
const N = 'Cuenta Nomina ING', O = 'Cuenta NoCuenta ING', TR = 'Trade Republic', NA = 'Cuenta Naranja ING', CJ = 'Cuenta NoCuenta ING Conjunta';
// esperado: lista de movimientos; cada uno con los campos que importan
const CASOS = [
  ['traspaso de la cuenta NoCuenta a Trade Republic, con nota de Ahorro Extra de 50€', [{ libro: 'personal', tipo: 'Ahorro', cat: 'Ahorro Trade Republic 📈', cta: TR, de: O, imp: 50, nota: 'Ahorro Extra' }]],
  ['traspaso de 50€ de la NoCuenta a Trade Republic nota Ahorro Extra', [{ libro: 'personal', tipo: 'Ahorro', cta: TR, de: O, imp: 50, nota: 'Ahorro Extra' }]],
  ['he pasado 100 de la nocuenta al fondo de emergencia en trade republic', [{ libro: 'personal', tipo: 'Ahorro', cat: 'Fondo Emergencia', cta: TR, de: O, imp: 100 }]],
  ['he pasado 45,25 a trade republic para el seguro del coche', [{ libro: 'personal', tipo: 'Ahorro', cat: 'Seguro de Coche 🚘', cta: TR, imp: 45.25 }]],
  ['traspaso de 20 de trade republic a la naranja', [{ libro: 'traspaso', origen: TR, destino: NA, imp: 20 }]],
  ['transferencia de 30 euros a myinvestor', [{ libro: 'personal', tipo: 'Inversión', cta: 'MyInvestor', imp: 30 }]],
  ['he pasado mi parte de la casa', null],
  ['traspaso de 50 euros de la nocuenta a trade republic', [{ libro: 'personal', tipo: 'Ahorro', cat: 'Ahorro Trade Republic 📈', cta: TR, de: O, imp: 50 }]],
  ['he pasado 20 de la nómina a la nocuenta', [{ libro: 'traspaso', origen: N, destino: O, imp: 20 }]],
  ['paso 15 de la nocuenta a la nómina', [{ libro: 'traspaso', origen: O, destino: N, imp: 15 }]],
  ['traspaso 100 de trade republic a la nómina', [{ libro: 'personal', tipo: 'Gasto', cat: 'Fondo Emergencia', cta: TR, de: N, imp: 100 }]],
  ['he sacado 40 del cajero', [{ libro: 'traspaso', origen: N, destino: 'Efectivo', imp: 40 }]],
  ['he ingresado 150 de efectivo en la nómina', [{ libro: 'traspaso', origen: 'Efectivo', destino: N, imp: 150 }]],
  ['traspaso 30 a la naranja desde la nocuenta', [{ libro: 'personal', tipo: 'Ahorro', cta: NA, de: O, imp: 30 }]],
  ['traspaso de 200 a trade republic', [{ libro: 'personal', tipo: 'Ahorro', cta: TR, imp: 200 }]],
  ['12,50 en mercadona', [{ libro: 'personal', tipo: 'Gasto', imp: 12.5 }]],
  ['gasolina 40 con la nómina', [{ libro: 'personal', tipo: 'Gasto', cta: N, imp: 40 }]],
  ['cine 8,73', [{ libro: 'personal', tipo: 'Gasto', cat: 'Ocio Personal 💲', cta: O, imp: 8.73 }]],
  ['me han hecho un bizum de 20 euros', [{ libro: 'personal', tipo: 'Ingreso', imp: 20 }]],
  ['luz 40,10 de la conjunta', [{ libro: 'casa', tipo: 'Gasto', quien: 'Ambos', imp: 40.1, cta: CJ }]],
  ['hemos pagado la comunidad 90', [{ libro: 'casa', tipo: 'Gasto', quien: 'Ambos', imp: 90 }]],
  ['seguro de vida de paula 26,50 de la conjunta', [{ libro: 'casa', tipo: 'Gasto', quien: 'Paula', imp: 26.5 }]],
  ['seguro de vida 28,40 de la conjunta', [{ libro: 'casa', tipo: 'Gasto', quien: 'Raúl', imp: 28.4 }]],
  ['paula ha aportado 600 de la hipoteca', [{ libro: 'casa', tipo: 'Ingreso', quien: 'Paula', imp: 600 }]],
  ['ahorro 50 en el fondo de emergencia', [{ libro: 'personal', tipo: 'Ahorro', cat: 'Fondo Emergencia', imp: 50 }]],
];
let ok = 0, mal = 0;
for (const [frase, esp] of CASOS) {
  const it = G.run('(function(t){ var d = contextoInterp_(); return JSON.parse(JSON.stringify(entender_(t, d, "2026-12-20").items)); })')(frase);
  G.call('atajoTexto', [K, frase, true]);   // y el atajo no falla con ella
  if (esp === null) { if (it.length && it.every(x => x.libro !== 'traspaso')) ok++; else { mal++; console.log('FALLA «' + frase + '»'); } continue; }
  let fallo = it.length !== esp.length ? 'nº movimientos ' + it.length : '';
  esp.forEach((e, i) => { for (const k in e) if (!fallo && (it[i] || {})[k] !== e[k]) fallo = k + ': ' + JSON.stringify((it[i] || {})[k]) + ' ≠ ' + JSON.stringify(e[k]); });
  if (fallo) { mal++; console.log('FALLA «' + frase + '» → ' + fallo); } else ok++;
}
console.log(ok + ' bien, ' + mal + ' mal');
process.exit(mal ? 1 : 0);
