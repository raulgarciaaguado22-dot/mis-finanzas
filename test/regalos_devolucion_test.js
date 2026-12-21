// Dónde cuenta cada apunte y devoluciones de deudas con el ahorro.
// · Una deuda con «Lo paga el presupuesto de» (col. I de DEUDAS AHORRO) gasta ese presupuesto, no el ocio.
// · Una devolución sin presupuesto sigue saliendo del ocio.
// (Sin importes ni conceptos tuyos en el código: la deuda y las cifras se leen de tus datos.)
// · App, atajo y voz enlazan la deuda igual y enseñan a qué presupuesto va.
// Uso: node test/regalos_devolucion_test.js /ruta/datos   (trabaja en memoria: no toca tus datos)
const M = require('./gas_mock'), dir = process.argv[2] || '/home/claude/data';
let fallos = 0; const ok = (c, m) => { console.log((c ? 'bien  ' : 'MAL   ') + m); if (!c) fallos++; };
const RN = 'Regalo Navidad 🎄';
// la deuda con presupuesto propio (columna I) que tenga algo pendiente
const DP = M(dir, { hoy: '2026-12-21' }).run("leerDeudasAhorro_().filter(function(q){ return q.pres && q.imp-q.devuelto>0.005; })[0]");
const IMP = Math.round(Math.min(DP.imp - DP.devuelto, 100) * 100) / 100;
function mes(G) { return G.run(`(function(){ var R=CALC_.mes(leerTodo_()); var c=R.cat[${JSON.stringify(RN)}]||{act:0,pres:0};
  return { rn:c.act, pres:c.pres, devol:R.devol, queda:R.resto-R.ocio }; })()`); }

for (const hoy of ['2026-12-21', '2027-01-10']) {
  const G = M(dir, { hoy }), K = M.claveAtajo(G);
  const tk = G.run('nuevaSesion_()');
  const a = mes(G);
  const r = G.run(`reponerDeuda(${JSON.stringify(tk)}, ${DP.fila}, ${IMP})`);
  const b = mes(G);
  const nota = G.run(`leerTodo_().movs.filter(function(m){ return m.tipo==='Devolución'; })[0].nota`);
  ok(r && r.ok, `${hoy}: «Repuesto» de una deuda con presupuesto se guarda`);
  ok(nota.endsWith('· presupuesto ' + DP.pres), `${hoy}: la nota lleva el presupuesto («${nota}»)`);
  ok(Math.abs(b.rn - a.rn - IMP) < 0.01, `${hoy}: Regalo Navidad gastado +${IMP} (${a.rn} → ${b.rn}, presupuesto ${b.pres})`);
  ok(Math.abs(b.devol - a.devol) < 0.01, `${hoy}: no cuenta como «repones tu hucha»`);
  const esperado = Math.round(Math.max(0, IMP - Math.max(0, b.pres - a.rn)) * 100) / 100;   // lo que se pasa del presupuesto sale del ocio
  ok(Math.abs((a.queda - b.queda) - esperado) < 0.01, `${hoy}: el ocio baja solo lo que se pasa del presupuesto (${esperado} €)`);
}

// Las devoluciones sin presupuesto del mes siguen saliendo del ocio
{
  const G = M(dir, { hoy: '2026-12-21' });
  const R = G.run(`(function(){ var d=leerTodo_(), R=CALC_.mes(d), sin=R.ms.filter(function(m){ return m.tipo==='Devolución' && !/· presupuesto /.test(m.nota||''); }).reduce(function(a,m){ return a+m.imp; },0);
    return { devol:R.devol, sin:sin }; })()`);
  ok(Math.abs(R.devol - R.sin) < 0.01, `diciembre: las devoluciones sin presupuesto (${R.sin} €) salen del ocio (${R.devol} €)`);
}

// Paridad: atajo, voz y asistente de la app enlazan la deuda y dicen a qué presupuesto va
{
  const G = M(dir, { hoy: '2027-01-10' }), K = M.claveAtajo(G), tk = G.run('nuevaSesion_()');
  const frase = 'devuelvo ' + String(IMP).replace('.', ',') + ' euros de ' + DP.n.replace(/\(.*?\)/g, '').toLowerCase() + ' al ahorro';
  const t = G.run(`atajoTexto(${JSON.stringify(K)}, ${JSON.stringify(frase)})`);
  ok(t.ok && t.texto.indexOf('Repone en Ahorro: «' + DP.n) >= 0, 'atajo: enlaza la deuda por su nombre');
  ok(/📊 Gasta el presupuesto de Regalo Navidad/.test(t.texto), 'atajo: el resumen dice que gasta Regalo Navidad');
  const i = G.run(`interpretar(${JSON.stringify(tk)}, ${JSON.stringify(frase)})`);
  ok(i.ok && i.items[0].deuda === DP.fila, 'app: el asistente enlaza la misma deuda');
  const c = G.run(`atajoConfirmar(${JSON.stringify(K)})`);
  const dd = G.run(`leerDeudasAhorro_().filter(function(x){ return x.fila===${DP.fila}; })[0]`);
  ok(c.ok && Math.abs(dd.devuelto - DP.devuelto - IMP) < 0.005, 'atajo: al confirmar marca la deuda como devuelta');
  const mv = G.run(`leerTodo_().movs.filter(function(m){ return m.tipo==='Devolución'; })`);
  ok(/presupuesto Regalo Navidad/.test(mv[0].nota), 'atajo: apunta una sola devolución, con su presupuesto');
}

// Resúmenes: cada apunte dice a dónde va, y avisa de los que no cuentan donde parece
{
  const G = M(dir, { hoy: '2026-12-21' });
  const d = x => G.run(`destinoItem_(${JSON.stringify(Object.assign({ libro: 'personal', f: '2026-12-21' }, x))})`);
  const casos = [
    [{ tipo: 'Gasto', cat: 'Gasolina ⛽️' }, /^Presupuesto de Gasolina/, null],
    [{ tipo: 'Gasto', cat: 'Ocio Personal 💲' }, /^Tu ocio/, null],
    [{ tipo: 'Gasto', cat: 'Imprevistos 😬' }, null, /0 € de presupuesto/],
    [{ tipo: 'Gasto', cat: 'Fondo Emergencia' }, /^Sale de la hucha/, null],
    [{ tipo: 'Gasto', cat: 'Adelantos que se compensan 🔁' }, /adelanto/, null],
    [{ tipo: 'Ingreso', cat: 'Ingreso Otros' }, /^Ingreso del mes/, null],
    [{ tipo: 'Ingreso', cat: 'Gasolina ⛽️' }, null, /no es de ingresos/],
    [{ tipo: 'Ahorro', cat: 'Fondo Emergencia' }, /^Ahorro del mes/, null],
    [{ tipo: 'Ahorro', cat: 'Gasolina ⛽️' }, null, /no es una categoría de ahorro/],
    [{ tipo: 'Devolución', cat: 'Fondo Emergencia' }, /sale de tu ocio/, null],
    [{ libro: 'casa', tipo: 'Gasto', cat: 'Luz' }, /casa/, null],
    [{ libro: 'traspaso' }, /Entre tus cuentas/, null],
  ];
  casos.forEach(([x, txt, av]) => {
    const r = d(x) || {};
    ok(txt ? txt.test(r.txt || '') && !r.aviso : av.test(r.aviso || ''), `resumen ${x.libro === 'casa' || x.libro === 'traspaso' ? x.libro : x.tipo + ' · ' + x.cat}: ${r.aviso ? '⚠️ ' + r.aviso : r.txt}`);
  });
}
// «Regalo» a secas va a la categoría de regalos que tenga presupuesto ese mes; y CASA: gasto fijo de la columna H
{
  const frase = 'regalo para mi madre 25 euros con la nomina';
  const ene = M(dir, { hoy: '2027-01-10' }), dic = M(dir, { hoy: '2026-12-21' });
  const ce = ene.run(`interpretar(nuevaSesion_(), ${JSON.stringify(frase)})`).items[0].cat;
  const cd = dic.run(`interpretar(nuevaSesion_(), ${JSON.stringify(frase)})`).items[0].cat;
  ok(ce === RN, `enero: «regalo» va a Regalo Navidad, que tiene presupuesto → ${ce}`);
  ok(cd === 'Regalos y Cumpleaños 🎁', `diciembre (ninguna tiene presupuesto): no se cambia → ${cd}`);
  const t = ene.run(`atajoTexto(${JSON.stringify(M.claveAtajo(ene))}, ${JSON.stringify(frase)})`);
  ok(/📂 Regalo Navidad/.test(t.texto) && /📊 Presupuesto de Regalo Navidad \(\d[\d.,]* € ese mes\)/.test(t.texto), 'atajo: el resumen dice Regalo Navidad y su presupuesto');
  const tk = dic.run('nuevaSesion_()');
  const fila = dic.run(`leerCasa_().registro.filter(function(r){ return r.concepto==='Recibo fianza Agua'; })[0]`);
  ok(fila && fila.fijo === 'Imprevistos 😬', 'CASA: la fianza del agua lee «Imprevistos» de la columna H');
  const base = { f: fila.f, tipo: fila.tipo, cat: fila.cat, cta: fila.cta, imp: fila.imp, concepto: fila.concepto, quien: fila.quien };
  const malo = dic.run(`editarCasa(${JSON.stringify(tk)}, ${fila.fila}, huella_(diaDe_('${fila.f}'), ${fila.imp}, '${fila.cat}'), ${JSON.stringify(Object.assign({}, base, { fijo: 'Inventado' }))})`);
  ok(!malo.ok && /no válido/.test(malo.error), 'CASA: no deja poner un gasto fijo que no existe');
}
// Presupuestos congelados: los meses de antes del congelado usan el primer presupuesto guardado después
// (diciembre); cambiar un presupuesto para enero «y siguientes» no toca los meses anteriores.
{
  const G = M(dir, { hoy: '2026-12-21' }), tk = G.run('nuevaSesion_()');
  const p = (cat, f) => G.run(`CALC_.pres(${JSON.stringify(cat)}, '${f}', leerTodo_())`);
  const oct0 = p('Cronos 📚', '2026-10-15'), dic0 = p('Cronos 📚', '2026-12-21');
  G.run(`guardarPresupuesto(${JSON.stringify(tk)}, 'Cronos 📚', 77, '', '2027-01', false)`);
  ok(p('Cronos 📚', '2027-01-10') === 77, 'enero «y siguientes»: enero pasa a 77 €');
  ok(p('Cronos 📚', '2026-10-15') === oct0 && p('Cronos 📚', '2026-12-21') === dic0, `octubre (${oct0}) y diciembre (${dic0}) no cambian`);
  ok(p('Cronos 📚', '2027-03-10') === 77, 'los meses que aún no tienen presupuesto siguen el nuevo');
}
console.log(fallos ? fallos + ' FALLAN' : 'todo bien');
process.exit(fallos ? 1 : 0);
