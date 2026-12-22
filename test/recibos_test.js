// Recibos de la casa: día aprendido, quién falta, «cobrado» = un gasto en el libro, avisos y su cifrado.
// Uso: node test/recibos_test.js /ruta/datos   (en memoria: no toca tus datos; las cifras se leen de ellos)
const M = require('./gas_mock'), crypto = require('crypto'), dir = process.argv[2] || '/home/claude/data';
let fallos = 0; const ok = (c, m) => { console.log((c ? 'bien  ' : 'MAL   ') + m); if (!c) fallos++; };
const r2 = x => Math.round(x * 100) / 100, CJ = 'Cuenta NoCuenta ING Conjunta';
const rec = (G, mes) => G.run(`CALC_.recibos(leerTodo_(), '${mes}')`), de = (L, re) => L.filter(x => re.test(x.n))[0];
const saldo = G => G.run(`leerTodo_().saldos.filter(function(s){ return s.n==='${CJ}'; })[0].imp`);
const libro = G => r2(G.run(`leerTodo_().casa.registro.filter(function(r){ return r.cta==='${CJ}'; }).reduce(function(a,r){ return a+(r.tipo==='Gasto'?-r.imp:r.imp); },0)`));
const avisos = G => G.run('CALC_.avisos(leerTodo_())');
const aporta = (G, f, sin) => { const L = []; rec(G, '2027-01').forEach(x => { [['Raúl', x.debeR], ['Paula', x.debeP]].forEach(q => {
  if (q[1] > 0 && !(sin && sin(x.n, q[0]))) L.push({ f, concepto: x.n, cat: x.recibo ? 'Gasto Casa' : 'Fondo de Emergencia', tipo: x.recibo ? 'Ingreso' : 'Ahorro', imp: q[1], cta: CJ, quien: q[0] }); }); });
  return G.call('guardarCasa', ['tk', L]); };

{ // mes ya cobrado con lo que hay en el libro, sin marcar nada
  const G = M(dir, { hoy: '2026-12-21' }), L = rec(G, '2026-12');
  ok(L.filter(x => x.estado === 'pendiente').length === 0 && de(L, /luz/i).estado === 'cobrado', 'diciembre: los recibos ya apuntados salen cobrados solos');
  ok(L.every(x => x.estado !== 'cobrado' || Math.abs(x.pag - G.run(`leerTodo_().casa.registro.filter(function(r){return r.tipo==='Gasto'&&r.fila===${x.ult ? x.ult.fila : 0}})[0].imp`)) < 0.005), 'lo pagado es el importe del libro');
  const suma = r2(L.reduce((a, x) => a + x.sobre, 0)); ok(suma <= saldo(G) + 0.005, 'lo guardado por recibo no pasa del saldo de la cuenta');
}
{ // día aprendido: el del medio de los 3 últimos cobros
  const G = M(dir, { hoy: '2026-12-22' }), L = rec(G, '2027-01');
  L.filter(x => x.estado === 'pendiente').forEach(x => {
    const g = {}; G.run('leerTodo_().casa.registro').forEach(r => { if (r.tipo === 'Gasto' && G.run(`(function(){CALC_.recibos(leerTodo_(),'2027-01');return 1})()`)) { const k = r.f.slice(0, 7); if (r.concepto.toLowerCase().includes(x.n.split(' ')[0].toLowerCase()) && (!g[k] || r.imp > g[k].imp)) g[k] = r; } });
    if (/seguro/i.test(x.n)) return;
    const d = Object.keys(g).sort().slice(-3).map(k => +g[k].f.slice(8)).sort((a, b) => a - b); ok(+x.fecha.slice(8) === d[Math.floor((d.length - 1) / 2)], `${x.n}: cobros los días ${d.join(', ')} → ${x.fecha}`);
  });
  ok(de(L, /agua/i).estado === 'otromes' && de(rec(G, '2027-02'), /agua/i).estado === 'pendiente', 'agua (cada dos meses): enero no toca, febrero sí');
  // impuestos con fechas del ayuntamiento (AJUSTES recibo_fechas)
  const cal = G.run('ajustesHoja_().recibo_fechas'), anual = re => G.run('leerCasa_().fijos').filter(f => re.test(f.n))[0].anual;
  for (const [re, m1, m2] of [[/ibi/i, '2027-07', '2027-10'], [/basura/i, '2027-06', '2027-09']]) {
    const a = de(rec(G, m1), re), b = de(rec(G, m2), re), c = de(L, re);
    ok(cal && a.estado === 'pendiente' && b.estado === 'pendiente' && c.estado === 'otromes' && c.fecha === a.fecha, `${a.n}: dos pagos, ${a.fecha} y ${b.fecha}`);
    ok(Math.abs(a.imp + b.imp - anual(re)) < 0.011, `${a.n}: los dos pagos suman el coste anual`);
    ok(de(rec(G, '2027-11'), re).fecha.slice(0, 4) === '2028', `${a.n}: después, al año siguiente`);
  }
  ok(de(rec(G, '2026-11'), /ibi/i).estado === 'cobrado' && de(rec(G, '2026-10'), /basura/i).estado === 'otromes', 'el IBI pagado al comprar sigue cobrado en noviembre; no reclama plazos de 2026');
  { const J = M(dir, { hoy: '2027-07-01' }), i = de(rec(J, '2027-07'), /ibi/i); ok(avisos(J).some(a => /IBI/.test(a.t) && /orientativa/.test(a.b)), 'el 1/7 avisa del IBI y dice que la fecha es orientativa');
    J.call('cobrarRecibo', ['tk', i.n, '2027-07-01', '200']); const q = rec(J, '2027-08'); ok(de(rec(J, '2027-07'), /ibi/i).estado === 'cobrado' && de(q, /ibi/i).fecha.slice(5, 7) === '10', 'cobrado el primero, el siguiente es octubre'); }
  ok(de(L, /comunidad/i).estado === 'nunca', 'comunidad: sin cobros no se inventa el día');
}
{ // falta uno, faltan los dos y todo en orden
  const G = M(dir, { hoy: '2027-01-19' });
  aporta(G, '2026-12-30', (n, q) => /luz/i.test(n) && q === 'Paula');
  const x = de(rec(G, '2027-01'), /luz/i), a = avisos(G)[0];
  ok(x.faR === 0 && x.faP === x.debeP, 'lo aportado el 30/12 cuenta para enero; de la luz solo falta Paula');
  ok(/^🏡 Hoy se cobra Luz de Casa$/u.test(a.t) && /Falta Paula por aportar/.test(a.b) && !/Raúl/.test(a.b), 'aviso: «' + a.t + ' — ' + a.b + '»');
  G.call('guardarCasa', ['tk', [{ f: '2027-01-18', concepto: x.n, cat: 'Gasto Casa', tipo: 'Ingreso', imp: x.debeP, cta: CJ, quien: 'Paula' }]]);
  ok(/^Todo aportado y en orden/.test(avisos(G)[0].b), 'cuando aporta: «' + avisos(G)[0].t + ' — ' + avisos(G)[0].b + '»');
  G.run(`(function(){ var h=hoja_('SALDOS'); datos_('SALDOS').forEach(function(r,i){ if(r[0]==='${CJ}'){ h.getRange(i+2,8).setValue(${saldo(G)}-3); h.getRange(i+2,9).setValue('2027-01-18 10:00'); } }); })()`);
  ok(/no cuadra con el banco: 3,00 €/.test(avisos(G)[0].b), 'si la cuenta no cuadra con el banco, lo dice');
}
{ // botón «cobrado»: un gasto, una vez, y las cuentas al céntimo
  const G = M(dir, { hoy: '2027-01-19' }); aporta(G, '2027-01-01');
  const s0 = saldo(G), l0 = libro(G), m0 = G.run('leerTodo_().movs.length'), x0 = de(rec(G, '2027-01'), /luz/i);
  const r = G.call('cobrarRecibo', ['tk', x0.n, '2027-01-19', '41,37']);
  const x = de(rec(G, '2027-01'), /luz/i);
  ok(r.ok && x.estado === 'cobrado' && x.pag === 41.37, 'queda cobrado con el importe del banco');
  ok(r2(s0 - saldo(G)) === 41.37 && r2(l0 - libro(G)) === 41.37 && r2(x0.sobre - x.sobre) === 41.37, 'cuenta conjunta, libro y dinero de la luz bajan 41,37 € exactos');
  ok(G.run('leerTodo_().movs.length') === m0, 'tu libro personal no se toca');
  const r2x = G.call('cobrarRecibo', ['tk', x0.n, '2027-01-19', '41,37']);
  ok(!r2x.ok && /Ya estaba cobrado/.test(r2x.error) && r2(s0 - saldo(G)) === 41.37, 'segundo toque: no lo apunta dos veces');
  ok(avisos(G).length === 0, 'ya cobrado: no avisa');
  ok(de(rec(G, '2027-02'), /luz/i).imp === 41.37, 'el mes siguiente prevé el último importe');
  const c = G.run(`leerTodo_().casa.registro.filter(function(q){ return q.f==='2027-01-19'&&q.tipo==='Gasto'; })[0]`);
  G.call('borrarCasa', ['tk', c.fila, G.run(`huella_('${c.f}',${c.imp},'${c.cat}')`)]);
  ok(de(rec(G, '2027-01'), /luz/i).estado === 'pendiente' && saldo(G) === s0, 'si borras el gasto, vuelve a estar pendiente y el saldo vuelve a su sitio');
  const v = de(rec(G, '2027-01'), /vida Paula/i); G.call('cobrarRecibo', ['tk', v.n, '2027-01-11', String(v.imp).replace('.', ',')]);
  ok(G.run(`leerTodo_().casa.registro.filter(function(q){ return q.f==='2027-01-11'; })[0].quien`) === 'Paula', 'el seguro de Paula se apunta a su nombre');
  for (const [a, m] of [[['tk', 'No existe', '2027-01-19', '1'], 'recibo inventado'], [['tk', x0.n, '2027-01-25', '5'], 'fecha futura'], [['tk', x0.n, '2027-01-19', '-5'], 'importe negativo'], [['tk', x0.n, 'x', '5'], 'fecha mala'], [['', x0.n, '2027-01-19', '5'], 'sin sesión']])
    ok(!G.call('cobrarRecibo', a).ok, 'rechaza: ' + m);
}
{ // 3 días antes solo si falta algo; 3 después si no está marcado
  const A = M(dir, { hoy: '2026-12-29' }); ok(avisos(A).length === 1 && /^El 01\/01 se cobran/.test(avisos(A)[0].t), '3 días antes, si falta dinero: ' + avisos(A)[0].t);
  aporta(A, '2026-12-28'); const q = avisos(A); ok(!q.length || !/Falta/.test(q[0].b), '3 días antes y todo aportado: no pide dinero a nadie' + (q.length ? ' (' + q[0].b + ')' : ''));
  ok(/^¿Se ha cobrado ya/.test(avisos(M(dir, { hoy: '2027-01-22' }))[0].t), '3 días después sin marcar: pregunta');
}
{ // envío: cifrado que solo abre el dispositivo, firma válida, correo si no llega, una vez al día
  const ua = crypto.createECDH('prime256v1'); ua.generateKeys(); const auth = crypto.randomBytes(16), env = [], correos = []; let cod = 201;
  const G = M(dir, { hoy: '2027-01-19', correo: m => correos.push(m), fetch: (u, o) => { env.push([u, o]); return { getResponseCode: () => cod }; } });
  const sub = { endpoint: 'https://web.push.apple.com/abc', keys: { p256dh: ua.getPublicKey('base64url'), auth: auth.toString('base64url') } };
  ok(!G.call('avisosActivar', ['', sub]).ok, 'activar exige sesión');
  ok(!G.call('avisosActivar', ['tk', { ...sub, endpoint: 'https://malo.example/x' }]).ok && !G.call('avisosActivar', ['tk', { ...sub, endpoint: 'https://web.push.apple.com.malo.es/x' }]).ok, 'solo acepta servicios de notificaciones conocidos');
  const falso = Buffer.from(ua.getPublicKey()); falso[40] ^= 1; ok(!G.call('avisosActivar', ['tk', { ...sub, keys: { ...sub.keys, p256dh: falso.toString('base64url') } }]).ok, 'rechaza una clave que no es de la curva');
  ok(G.call('avisosActivar', ['tk', sub]).ok && G.call('avisosActivar', ['tk', sub]).ok && JSON.parse(G.props.AVISO_SUBS).length === 1, 'activar dos veces no duplica el dispositivo');
  G.run('avisoRecibosDiario()'); G.run('avisoRecibosDiario()');
  ok(env.length === 1 && correos.length === 0, 'una notificación al día y sin correo si ha llegado');
  const b = Buffer.from(env[0][1].payload.map(x => x & 255)), h = (k, m) => crypto.createHmac('sha256', k).update(m).digest();
  const sal = b.subarray(0, 16), yo = b.subarray(21, 86), ct = b.subarray(86), prk = h(sal, h(h(auth, ua.computeSecret(yo)), Buffer.concat([Buffer.from('WebPush: info\0'), ua.getPublicKey(), yo, Buffer.from([1])])));
  const dc = crypto.createDecipheriv('aes-128-gcm', h(prk, Buffer.from('Content-Encoding: aes128gcm\0\x01')).subarray(0, 16), h(prk, Buffer.from('Content-Encoding: nonce\0\x01')).subarray(0, 12));
  dc.setAuthTag(ct.subarray(-16)); const claro = Buffer.concat([dc.update(ct.subarray(0, -16)), dc.final()]);
  ok(claro[claro.length - 1] === 2 && /^🏡 Hoy se cobra Luz de Casa$/u.test(JSON.parse(claro.subarray(0, -1)).t), 'el dispositivo descifra el aviso (Node, implementación independiente)');
  const [, t, k] = env[0][1].headers.Authorization.match(/^vapid t=(\S+), k=(\S+)$/), pb = Buffer.from(k, 'base64url'), P = t.split('.');
  const pub = crypto.createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: pb.subarray(1, 33).toString('base64url'), y: pb.subarray(33).toString('base64url') } });
  ok(crypto.verify('sha256', Buffer.from(P[0] + '.' + P[1]), { key: pub, dsaEncoding: 'ieee-p1363' }, Buffer.from(P[2], 'base64url')), 'firma VAPID válida');
  ok(JSON.parse(Buffer.from(P[1], 'base64url')).aud === 'https://web.push.apple.com' && G.call('datosTodo', ['tk']).d.avisoClave === k, 'firma para Apple y la app recibe la misma clave pública');
  ok(!JSON.stringify(G.call('datosTodo', ['tk'])).includes(JSON.parse(G.props.AVISO_CLAVE).priv), 'la clave privada no sale del servidor');
  let bien = 0; for (let i = 0; i < 40; i++) { const m = [...crypto.randomBytes(i * 7)], c = [...crypto.randomBytes(16)], n = [...crypto.randomBytes(12)], q = crypto.createCipheriv('aes-128-gcm', Buffer.from(c), Buffer.from(n)); const e = Buffer.concat([q.update(Buffer.from(m)), q.final(), q.getAuthTag()]); if (Buffer.from(G.run(`gcm_(${JSON.stringify(c)},${JSON.stringify(n)},${JSON.stringify(m)})`)).equals(e)) bien++; } ok(bien === 40, 'cifrado igual que el de Node en 40 casos al azar');
  cod = 410; delete G.props.AVISO_DIA; G.run('avisoRecibosDiario()');
  ok(correos.length === 1 && /Hoy se cobra Luz/.test(correos[0].subject) && G.props.AVISO_SUBS === '[]', 'si el dispositivo ya no existe: se quita y llega por correo');
}
console.log(fallos ? fallos + ' FALLAN' : 'todo bien'); process.exit(fallos ? 1 : 0);
