// Auditoría contable de Mis Finanzas con los datos reales (copia en memoria; no escribe nada).
// Uso: node test/auditoria.js /ruta/datos [AAAA-MM-DD]
// Cada línea: ✓ (bien) · ⚠️ (revisar, con el detalle) · ✗ (error que descuadra).
const M = require('./gas_mock'), dir = process.argv[2] || '/home/claude/data', hoy = process.argv[3] || '2026-12-21';
const G = M(dir, { hoy });
let mal = 0, avisos = 0;
const r2 = x => Math.round(x * 100) / 100;
const ok = (c, m, det) => { console.log((c ? '✓  ' : '✗  ') + m + (det ? '\n     ' + det : '')); if (!c) mal++; };
const aviso = (m, det) => { console.log('⚠️  ' + m + (det ? '\n     ' + det : '')); avisos++; };
const d = G.run('leerTodo_()');
const cats = {}; d.cats.forEach(c => { cats[c.n] = c; });
const ctas = new Set(d.saldos.map(s => s.n));
const TIPOS = ['Ingreso', 'Gasto', 'Ahorro', 'Inversión', 'Devolución'];

console.log('── Libro personal (MOVIMIENTOS) ──');
const malos = [], negAnt = [], pers = d.movs.filter(m => m.amb !== 'Casa');
pers.forEach(m => {
  const e = [];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(m.f || '')) e.push('fecha');
  if (TIPOS.indexOf(m.tipo) < 0) e.push('tipo «' + m.tipo + '»');
  if (!cats[m.cat]) e.push('categoría «' + m.cat + '» no está en PRESUPUESTOS');
  if (!(m.imp > 0) && m.f >= '2026-11-28') e.push('importe ' + m.imp);
  if (!(m.imp > 0) && m.f < '2026-11-28') negAnt.push(m.f + ' ' + m.tipo + ' ' + m.cat + ' ' + m.imp + ' (' + m.cta + ')');
  if (Math.abs(r2(m.imp) - m.imp) > 1e-9) e.push('más de 2 decimales');
  if (m.de && !ctas.has(m.de)) e.push('«De / a» ' + m.de + ' no está en SALDOS');
  if (m.f >= '2026-11-28' && !ctas.has(m.cta)) e.push('cuenta «' + m.cta + '» no está en SALDOS');
  if (e.length) malos.push(m.f + ' ' + m.tipo + ' ' + m.cat + ' ' + m.imp + ' (' + m.cta + '): ' + e.join(', '));
});
ok(!malos.length, `${pers.length} apuntes con fecha, tipo, categoría, cuenta e importe válidos`, malos.slice(0, 15).join('\n     '));
if (negAnt.length) aviso(`${negAnt.length} apuntes antiguos (meses ya cerrados) con importe negativo`, negAnt.join('\n     '));
const vistos = {}, dup = [];
pers.forEach(m => { const k = [m.f, m.tipo, m.cat, m.cta, m.imp, m.nota || ''].join('|'); if (vistos[k]) dup.push(k); vistos[k] = 1; });
if (dup.length) aviso(`${dup.length} posibles duplicados (mismo día, tipo, categoría, cuenta, importe y nota)`, dup.join('\n     ')); else ok(true, 'sin apuntes duplicados');
const dest = G.run(`(function(){ var d=leerTodo_(), c={cats:d.cats,ajustes:d.ajustes,hoy:d.hoy,periodos:d.periodos};
  return d.movs.filter(function(m){ return m.amb!=='Casa'; }).map(function(m){ var t=CALC_.destino(m,c); return t.aviso?m.f+' '+m.tipo+' '+m.cat+' '+m.imp+' → '+t.aviso:null; }).filter(Boolean); })()`);
const abiertos = dest.filter(x => x.slice(0, 10) >= '2026-11-28');
ok(!abiertos.length, 'todo lo del mes en curso cuenta en el presupuesto que le toca', abiertos.join('\n     '));
if (dest.length - abiertos.length) aviso(`${dest.length - abiertos.length} apuntes antiguos (meses ya cerrados) en una categoría que no es de su tipo`, dest.filter(x => abiertos.indexOf(x) < 0).join('\n     '));

console.log('── Saldos de las cuentas ──');
d.saldos.forEach(s => {
  ok(s.calc, `${s.n}: ${s.imp} € = partida ${s.base} € (${s.fecha}) + apuntes ${s.apuntes} €`);
  if (s.banco !== null && s.banco !== undefined && s.banco !== '' && Math.abs(s.banco - s.imp) > 0.004) aviso(`${s.n}: el banco dijo ${s.banco} € y la app calcula ${s.imp} €`);
  if (s.imp < -0.004) aviso(`${s.n} en negativo (${s.imp} €): falta un apunte de entrada o sobra una salida`);
});
const w = G.run('CALC_.cifras(leerTodo_())'), nc = d.saldos.filter(s => /^Cuenta NoCuenta ING$/.test(s.n))[0];
// con la nómina recién cobrada el ocio aún no se ha pasado a la NoCuenta: solo se exige cuando ya se ha repartido
if (r2(G.run('CALC_.mes(leerTodo_()).nomina')) < 0.5) ok(Math.abs(w.mes_queda - nc.imp) < 0.005, `ocio que te queda (${r2(w.mes_queda)} €) = lo que hay en la NoCuenta (${nc.imp} €)`);

console.log('── Libro de la casa (CASA) ──');
const reg = d.casa.registro, fijos = new Set(d.casa.fijos.map(f => f.n));
const regMal = reg.filter(r => !/^\d{4}-\d{2}-\d{2}$/.test(r.f || '') || !(r.imp > 0) || ['Ingreso', 'Gasto', 'Ahorro'].indexOf(r.tipo) < 0 || (r.fijo && !fijos.has(r.fijo)));
ok(!regMal.length, `${reg.length} apuntes de la casa válidos (fecha, tipo, importe y gasto fijo)`, regMal.map(r => r.fila + ' ' + r.concepto).join('\n     '));
const cj = d.saldos.filter(s => s.conjunta && /NoCuenta/.test(s.n))[0];
const sumaCasa = r2(reg.reduce((a, r) => a + (r.tipo === 'Gasto' ? -r.imp : r.imp), 0));
ok(Math.abs(sumaCasa - cj.imp) < 0.005, `la suma del registro de la casa (${sumaCasa} €) = saldo de la cuenta conjunta (${cj.imp} €)`);

console.log('── Deudas con el ahorro y préstamo a Paula ──');
const deu = G.run('leerDeudasAhorro_()');
deu.forEach(q => {
  const rep = r2(pers.filter(m => m.tipo === 'Devolución' && new RegExp('^Repone: ' + q.n.replace(/[()]/g, '.')).test(m.nota || '')).reduce((a, m) => a + m.imp, 0));
  const pend = r2(q.imp - q.devuelto);
  ok(pend >= 0 && Math.abs(rep - q.devuelto) < 0.005, `${q.n}: sacado ${q.imp} €, devuelto ${q.devuelto} € (apuntes «Repone» ${rep} €), pendiente ${pend} €`);
});
ok(true, `pendiente de reponer al ahorro: ${r2(deu.reduce((a, q) => a + q.imp - q.devuelto, 0))} €`);
const pc = d.ajustes.prestamo_categoria, devP = r2(pers.filter(m => m.cat === pc && m.tipo === 'Ingreso').reduce((a, m) => a + m.imp, 0));
const prest = parseFloat(String(d.ajustes.prestamo_prestado).replace(',', '.'));
ok(true, `préstamo a Paula: prestado ${prest} €, devuelto ${devP} €, pendiente ${r2(prest - devP)} €`);

console.log('── Hipoteca y coche ──');
// como el banco: cuota y los intereses de cada mes redondeados al céntimo; cuotas pagadas = meses con cuota en la CASA
const num = v => parseFloat(String(v).replace(',', '.')), H = { cap: num(d.ajustes.hipoteca_capital), tin: num(d.ajustes.hipoteca_tin), n: num(d.ajustes.hipoteca_meses) };
const iM = H.tin / 1200, cuota = r2(H.cap * iM / (1 - Math.pow(1 + iM, -H.n)));
const mesesHip = new Set(reg.filter(x => x.tipo === 'Gasto' && x.concepto.toLowerCase() === String(d.ajustes.hipoteca_categoria).toLowerCase()).map(x => x.f.slice(0, 7)));
// 1.ª cuota: más días de intereses (AJUSTES hipoteca_int_cuota1) y por eso más cara; el resto, cuota fija
const cuotas1 = reg.filter(x => x.tipo === 'Gasto' && x.concepto.toLowerCase() === String(d.ajustes.hipoteca_categoria).toLowerCase()).sort((a, b) => a.f < b.f ? -1 : 1);
let P = H.cap; [...mesesHip].sort().forEach((m, k) => { const int = k === 0 && d.ajustes.hipoteca_int_cuota1 ? num(d.ajustes.hipoteca_int_cuota1) : r2(P * iM); P = r2(P - r2((k === 0 ? cuotas1[0].imp : cuota) - int)); });
ok(mesesHip.size > 0, `hipoteca: ${mesesHip.size} cuotas pagadas, pendiente ${P} € (tu mitad ${r2(P * num(d.ajustes.hipoteca_tu_pct) / 100)} €)`);
const int3 = r2(P * iM);
ok(true, `próxima cuota: ${cuota} € = ${int3} € de intereses + ${r2(cuota - int3)} € de capital`);
const co = G.run(`CALC_.coche(ajustesHoja_(), '${hoy}')`);
ok(co.pend > 0, `préstamo del coche hoy: ${co.pend} € (cuota ${d.ajustes.coche_cuota} € el día ${d.ajustes.coche_dia}, TIN ${d.ajustes.coche_tin || '—'} %)`);

console.log('── Traspasos ──');
const trMal = d.traspasos.filter(t => !t.f || !(t.imp > 0) || !ctas.has(t.de) || !ctas.has(t.a) || t.de === t.a);
ok(!trMal.length, `${d.traspasos.length} traspasos con fecha, importe y cuentas válidas`, trMal.map(t => t.f + ' ' + t.de + ' → ' + t.a + ' ' + t.imp).join('\n     '));

console.log('── Presupuestos por mes ──');
const meses = G.run(`(function(){ var d=leerTodo_(); return d.periodos.map(function(p){ return p.anio+'-'+(p.mes<10?'0':'')+p.mes; }); })()`);
const base = Object.keys(d.ajustes).filter(k => /^presupuesto_base_\d{4}-\d{2}$/.test(k)).map(k => k.slice(-7)).sort();
ok(base.length > 0, `presupuestos guardados de ${base.join(', ')}; los meses anteriores usan el de ${base[0]}`);
const R = G.run('CALC_.mes(leerTodo_())');
ok(Math.abs(R.ingresos - R.gastos - R.ahorro - R.devol - R.balance) < 0.005, `mes en curso: ingresos ${r2(R.ingresos)} − gastos ${r2(R.gastos)} − ahorro ${r2(R.ahorro)} − reposiciones ${r2(R.devol)} = balance ${r2(R.balance)} €`);

console.log(`\n${mal ? mal + ' ERRORES' : 'Sin errores'} · ${avisos} avisos para revisar`);
process.exit(mal ? 1 : 0);
