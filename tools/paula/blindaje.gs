/* ─────────────────────────────────────────────────────────
   12. BLINDAJE · lo que impide descuadrar las cuentas de Paula
   Todo lo que se guarda, edita o borra (a mano, asistente, agente, atajo) pasa por aquí:
   · El mismo apunte enviado dos veces (doble toque, mala cobertura) se guarda una sola vez.
   · Ninguna cuenta puede quedar en negativo ni se admiten fechas que aún no han llegado.
   · Los meses cerrados no se tocan (solo Raúl, con su acceso de gestor).
   · Al apuntar la nómina, el mes empieza solo ese día.
   Cada mañana revisar_ repasa la hoja, arregla lo que puede y, si algo no cuadra, avisa a Raúl.
   ───────────────────────────────────────────────────────── */
var GRACIA_ = 10;            // días de margen para apuntar algo del mes anterior
var EN_GUARDA_ = false;      // ya se ha comprobado en esta ejecución

function periodoDe_(d, f) { return d.periodos.filter(function (p) { return f >= p.ini && f <= p.fin; })[0] || null; }
function cerrado_(d, f, token) { var p = periodoDe_(d, d.hoy); return !!p && f < sumaDias_(p.ini, -GRACIA_) && !esGestor_(token); }
var MES_CERRADO_ = 'Ese mes ya está cerrado y no se puede cambiar. Si hay un error, pídeselo a Raúl desde ⋯';
/** ¿Alguna cuenta se quedaría en negativo? efs = lo que va a moverse en cada cuenta. */
function negativa_(d, efs) {
  if (!d.saldos.some(function (s) { return s.base; })) return null;   // recién estrenada: aún no hay saldos puestos
  var t = {}, out = null; efs.forEach(function (e) { t[e.c] = (t[e.c] || 0) + e.v; });
  d.saldos.forEach(function (s) { if (!out && t[s.n] < -0.004 && s.imp + t[s.n] < -0.004) out = { ok: false, negativa: s.n,
    error: 'En ' + nombreCorto_(s.n) + ' solo hay ' + eur_(s.imp) + ' y harían falta ' + eur_(r2_(-t[s.n])) + '. Elige la cuenta con la que pagaste o apunta antes el traspaso' }; });
  return out;
}
function efectosItem_(x) {           // el agente manda origen/destino; el resto, cuenta y «de»
  var imp = importe_(x.imp) || 0, o = txt_(x.origen), q = txt_(x.destino);
  if (x.libro === 'traspaso' || (!txt_(x.cta) && (o || q))) return [{ c: o, v: -imp }, { c: q, v: imp }].filter(function (e) { return e.c; });
  return efectosMov_({ f: iso_(x.f), tipo: x.tipo, cta: x.cta, imp: imp, de: x.de, nota: x.nota });
}
function guarda_(d, items, token) {
  var efs = [];
  for (var i = 0; i < items.length; i++) {
    var x = items[i] || {}, f = iso_(x.f);
    if (!f) continue;                                             // lo rechaza después quien guarda, con su mensaje
    if (f > d.hoy) return { ok: false, error: 'La fecha es de un día que aún no ha llegado' };
    if (cerrado_(d, f, token)) return { ok: false, error: MES_CERRADO_ };
    efs = efs.concat(efectosItem_(x));
  }
  return negativa_(d, efs);
}
/** Envuelve a quien guarda: comprueba, guarda una sola vez y, si es la nómina, coloca el mes. */
function segura_(token, items, rid, fn) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  if (EN_GUARDA_ || !Array.isArray(items)) return fn();
  var pr = PropertiesService.getScriptProperties(), ca = CacheService.getScriptCache(), vistos = String(pr.getProperty('RIDS') || '').split(',').filter(String);
  rid = /^[a-z0-9]{8,40}$/.test(String(rid || '')) ? String(rid) : '';
  if (rid && vistos.indexOf(rid) >= 0) return { ok: true, repetido: true, n: 0, saldos: [], d: datosFinal_() };
  if (rid && ca.get('rid_' + rid)) return { ok: false, error: 'Ese apunte se está guardando ahora mismo. Espera unos segundos' };
  if (rid) ca.put('rid_' + rid, '1', 60);
  try {
    var d = leerTodo_(), mal = guarda_(d, items, token), r; if (mal) return mal;
    EN_GUARDA_ = true; try { r = fn(); } finally { EN_GUARDA_ = false; }
    if (!r || !r.ok) return r;
    if (rid) pr.setProperty('RIDS', [rid].concat(vistos).slice(0, 80).join(','));
    var nom = items.filter(function (y) { return y && y.tipo === 'Ingreso' && /trabajo|n[oó]mina/i.test(y.cat); })[0], c = nom ? cobro_(token, d, nom) : null;
    if (c) { r.mes = c.nombre; if (r.d) r.d = c.d; }
    return r;
  } finally { if (rid) ca.remove('rid_' + rid); }
}
function guardarMovimientos(token, lista, rid) { return segura_(token, lista, rid, function () { return guardarMovimientosBase_(token, lista); }); }
function apuntar(token, items, rid) { return segura_(token, items, rid, function () { return apuntarBase_(token, items); }); }
function agenteConfirmar(token, items, rid) { return segura_(token, items, rid, function () { return agenteConfirmarBase_(token, items); }); }

/** El mes va de nómina a nómina: si cobras otro día, el mes nuevo empieza el día que has cobrado. d = datos de antes de apuntarla. */
function cobro_(token, d, x) {
  var f = iso_(x.f), i = -1; d.periodos.forEach(function (p, k) { if (f >= p.ini && f <= p.fin) i = k; });
  if (i < 0) return null;
  var p = d.periodos[i], sig = d.periodos[i + 1], q = null;
  var hay = d.movs.some(function (m) { return m.tipo === 'Ingreso' && m.cat === x.cat && m.f >= p.ini && m.f <= p.fin && m.amb !== 'No cuenta'; });
  if (hay && sig && f >= sumaDias_(sig.ini, -15)) q = sig; else if (!hay && f > sumaDias_(p.ini, 3) && f <= sumaDias_(p.ini, 10)) q = p;
  if (!q || q.ini === f) return null;
  var r = cambiarPeriodo(token, q.anio, q.mes, f, q.fin);
  return r && r.ok ? { d: r.d, nombre: q.nombre } : null;
}
function filaMov_(fila) {
  var h = hoja_('MOVIMIENTOS'); fila = Math.floor(Number(fila)); if (!(fila >= 2) || fila > h.getLastRow()) return null;
  var r = h.getRange(fila, 1, 1, 12).getValues()[0];
  return { f: iso_(r[0]), tipo: txt_(r[5]), cat: txt_(r[6]), cta: txt_(r[7]), imp: num_(r[8]), nota: txt_(r[10]), de: txt_(r[11]) };
}
function editarMovimiento(token, fila, huella, m) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  var a = filaMov_(fila), n = m || {}, f = iso_(n.f), d = leerTodo_();
  if (a && f) {
    if (cerrado_(d, a.f, token) || cerrado_(d, f, token)) return { ok: false, error: MES_CERRADO_ };
    if (f > d.hoy) return { ok: false, error: 'La fecha es de un día que aún no ha llegado' };
    var mal = negativa_(d, efectosMov_(a, -1).concat(efectosMov_({ f: f, tipo: n.tipo, cta: n.cta, imp: importe_(n.imp) || 0, de: n.de === undefined ? a.de : n.de, nota: n.nota }))); if (mal) return mal;
  }
  var r = editarMovimientoBase_(token, fila, huella, m);
  if (r.ok && a && /\(revisar\)/i.test(a.nota)) aprenderTarjeta_(a, txt_(n.cta));
  return r;
}
function borrarMovimiento(token, fila, huella) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  var a = filaMov_(fila), d = leerTodo_();
  if (a && cerrado_(d, a.f, token)) return { ok: false, error: MES_CERRADO_ };
  return (a && negativa_(d, efectosMov_(a, -1))) || borrarMovimientoBase_(token, fila, huella);
}
function editarTraspaso(token, fila, huella, m) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  var d = leerTodo_(), a = d.traspasos.filter(function (t) { return t.fila === Number(fila); })[0], n = m || {}, f = iso_(n.f), imp = importe_(n.imp) || 0;
  if (a && f) {
    if (cerrado_(d, a.f, token) || cerrado_(d, f, token)) return { ok: false, error: MES_CERRADO_ };
    if (f > d.hoy) return { ok: false, error: 'La fecha es de un día que aún no ha llegado' };
    var mal = negativa_(d, [{ c: a.de, v: a.imp }, { c: a.a, v: -a.imp }, { c: txt_(n.de), v: -imp }, { c: txt_(n.a), v: imp }]); if (mal) return mal;
  }
  return editarTraspasoBase_(token, fila, huella, m);
}
function borrarTraspaso(token, fila, huella) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  var d = leerTodo_(), a = d.traspasos.filter(function (t) { return t.fila === Number(fila); })[0];
  if (a && cerrado_(d, a.f, token)) return { ok: false, error: MES_CERRADO_ };
  return (a && negativa_(d, [{ c: a.de, v: a.imp }, { c: a.a, v: -a.imp }])) || borrarTraspasoBase_(token, fila, huella);
}
/** El presupuesto de un mes terminado queda como estaba. */
function guardarPresupuesto(token, categoria, importe, bloque, mes, solo) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  if (mes && !esGestor_(token)) { var d = leerTodo_(), p = d.periodos.filter(function (x) { return clavePeriodo_(x) === String(mes); })[0]; if (p && p.fin < d.hoy) return { ok: false, error: MES_CERRADO_ }; }
  return guardarPresupuestoBase_(token, categoria, importe, bloque, mes, solo);
}
/** «El banco tiene razón» borra la pista de un error: solo puede hacerlo Raúl. */
function guardarSaldo(token, cuenta, importe, fechaIso, forzar) {
  if (forzar === true && sesionValida_(token) && !esGestor_(token)) return { ok: false, error: 'Esto lo tiene que mirar Raúl. Avísale desde ⋯' };
  return guardarSaldoBase_(token, cuenta, importe, fechaIso, forzar);
}

/* ── Asistente: de dónde sale cada gasto ──────────────── */
/** Si hay dinero apartado para esa categoría en otra cuenta (regalos en Revolut), el gasto sale de ahí. */
function apartado_(it, texto) {
  if (!it || !it.items || cuentaDelTexto_(norm_(texto))) return it;
  try {
    var pot = {}; datos_('MOVIMIENTOS').slice(0, 400).forEach(function (r) {
      if (txt_(r[5]) !== 'Gasto' || txt_(r[4]) === 'No cuenta') return; var c = txt_(r[6]), a = txt_(r[7]), de = txt_(r[11]), v = num_(r[8]); pot[c] = pot[c] || {};
      if (de && de !== a) pot[c][de] = (pot[c][de] || 0) + v; else if (!de) pot[c][a] = (pot[c][a] || 0) - v;
    });
    it.items.forEach(function (x) { if (x.libro !== 'personal' || x.tipo !== 'Gasto' || x.de) return; var o = pot[x.cat] || {}; Object.keys(o).forEach(function (a) { if (o[a] >= x.imp - 0.004) x.cta = a; }); });
  } catch (e) { console.error('apartado_: ' + e.message); }
  return it;
}
/* Apple Pay: al corregir o confirmar un pago «(revisar)», se aprende de qué cuenta es esa tarjeta. */
function tarjetasVistas_() { try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('TARJ_VISTAS') || '[]'); } catch (e) { return []; } }
function tarjetaVista_(comercio, imp, tarjeta) {
  var L = tarjetasVistas_(); L.unshift({ c: comercio, i: imp, t: celda_(txt_(tarjeta) || 'Tarjeta sin nombre', 80) });
  PropertiesService.getScriptProperties().setProperty('TARJ_VISTAS', JSON.stringify(L.slice(0, 25)));
}
function aprenderTarjeta_(a, cta) {
  try {
    var t = tarjetasVistas_().filter(function (x) { return Math.abs(x.i - a.imp) < 0.005 && a.nota.indexOf(x.c) === 0; })[0]; if (!t) return;
    var h = tarjetasHoja_(), v = datos_(HOJA_TARJETAS); v.forEach(function (r, i) { if (norm_(r[0]) === norm_(t.t) && txt_(r[1]) !== cta) h.getRange(i + 2, 2).setValue(cta); });
  } catch (e) { console.error('aprenderTarjeta_: ' + e.message); }
}

/* ── Acceso de gestor para Raúl ───────────────────────────
   Un usuario aparte, con su propia contraseña, para arreglar las cuentas desde su móvil o su ordenador.
   Se crea con un código de un solo uso. No sirve para cambiar la contraseña ni la seguridad de Paula. */
function esGestor_(token) { try { return JSON.parse(CacheService.getScriptCache().get('s_' + token) || '{}').g === 1; } catch (e) { return false; } }
function gestorCorrecto_(usuario, password) {
  var p = PropertiesService.getScriptProperties(), u = p.getProperty('gestor_usuario'), m = String(p.getProperty('gestor_hash') || '').match(/^v2\$(\d+)\$([0-9a-f]+)$/);
  return !!u && !!m && String(usuario).trim().toLowerCase() === u.toLowerCase() && iguales_(hashPassword_(password, p.getProperty('gestor_sal'), +m[1]), m[2]);
}
function guardarGestor_(u, password) {
  var sal = Utilities.getUuid() + Utilities.getUuid();
  PropertiesService.getScriptProperties().setProperties({ gestor_usuario: u, gestor_sal: sal, gestor_hash: 'v2$' + RONDAS_HASH + '$' + hashPassword_(password, sal, RONDAS_HASH) });
}
/** Desde el editor: deja en AJUSTES el código con el que Raúl crea (o vuelve a crear) su acceso de gestor. */
function generarGestor() {
  var abc = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Utilities.getUuid()), c = '';
  for (var i = 0; i < 12; i++) c += (i && i % 4 === 0 ? '-' : '') + abc.charAt((b[i] & 255) % abc.length);
  ponerAjuste_(mapaAjustes_(), 'codigo_gestor', c, 'Código de un solo uso para que Raúl cree su acceso de gestor. Se borra solo al usarlo');
  console.log('Código guardado en AJUSTES (codigo_gestor).');
}
function crearGestor(codigo, usuario, password, info) {
  var c = CacheService.getScriptCache(), n = parseInt(c.get('gestor_fallos') || '0', 10);
  if (n >= 10) return { ok: false, error: 'Demasiados intentos. Espera 15 minutos.' };
  var lock = LockService.getScriptLock(); try { lock.waitLock(20000); } catch (e) { return { ok: false, error: 'Ocupado, prueba otra vez' }; }
  try {
    var lim = function (x) { return String(x || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }, bueno = lim(leerAjuste_('codigo_gestor'));
    if (bueno.length < 12 || !iguales_(lim(codigo), bueno)) { c.put('gestor_fallos', String(n + 1), 900); return { ok: false, error: 'El código no es correcto o ya se ha usado' }; }
    var u = String(usuario || '').trim(), p = PropertiesService.getScriptProperties();
    if (!/^[\wñáéíóúü.-]{3,30}$/i.test(u)) return { ok: false, error: 'El usuario debe tener de 3 a 30 letras o números, sin espacios' };
    if (u.toLowerCase() === String(p.getProperty('usuario') || '').toLowerCase()) return { ok: false, error: 'Ese es el usuario de Paula. Elige otro' };
    var fallo = passwordDebil_(password, u); if (fallo) return { ok: false, error: fallo };
    guardarGestor_(u, password); ponerAjuste_(mapaAjustes_(), 'codigo_gestor', '', '');
    registrar_('Acceso de gestor creado', 'usuario ' + u, texto_(info, 200));
    return { ok: true };
  } finally { try { lock.releaseLock(); } catch (e) {} }
}
function cambiarPassword(token, actual, nueva, codigo, info) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  if (!esGestor_(token)) return cambiarPasswordBase_(token, actual, nueva, codigo, info);
  var c = CacheService.getScriptCache(), u = PropertiesService.getScriptProperties().getProperty('gestor_usuario');
  if (c.get('bloqueo')) return { ok: false, error: 'Acceso bloqueado temporalmente. Espera ' + BLOQUEO_MIN + ' minutos.' };
  if (!gestorCorrecto_(u, String(actual || ''))) { contarFallo_(c, 'contraseña actual del gestor', texto_(info, 200)); return { ok: false, error: 'La contraseña actual no es correcta' }; }
  var fallo = passwordDebil_(String(nueva || ''), u); if (fallo) return { ok: false, error: fallo };
  guardarGestor_(u, String(nueva)); registrar_('Contraseña del gestor cambiada', '', texto_(info, 200));
  return { ok: true, token: token, minutos: SESION_MIN };
}
var SOLO_PAULA_ = { ok: false, error: 'Esto solo puede cambiarlo Paula desde su acceso' };
function prepararDosPasos(token, c) { return esGestor_(token) ? SOLO_PAULA_ : prepararDosPasosBase_(token, c); }
function activarDosPasos(token, c, i) { return esGestor_(token) ? SOLO_PAULA_ : activarDosPasosBase_(token, c, i); }
function desactivarDosPasos(token, p, c, i) { return esGestor_(token) ? SOLO_PAULA_ : desactivarDosPasosBase_(token, p, c, i); }

/* ── Raúl ─────────────────────────────────────────────── */
function correoRaul_() {
  var yo = ''; try { yo = Session.getEffectiveUser().getEmail(); } catch (e) {}
  return yo || PropertiesService.getScriptProperties().getProperty('correo_dueno') || '';
}
function correoARaul_(asunto, texto) {
  var a = correoRaul_(); if (!a) { console.error('sin correo de Raúl'); return false; }
  MailApp.sendEmail({ to: a, name: 'Finanzas de Paula', subject: asunto, body: texto + '\n\nHoja: ' + ss_().getUrl() + '\n\nPuedes corregirlo en la hoja o pedírselo a Claude copiando este correo.' });
  return true;
}
function fotoCuentas_(d) {
  return 'CUENTAS SEGÚN LA APP\n' + d.saldos.map(function (s) { return '· ' + nombreCorto_(s.n) + ': ' + eur_(s.imp); }).join('\n') +
    '\n\nÚLTIMOS APUNTES\n' + d.movs.slice(0, 12).map(function (m) { return '· fila ' + m.fila + ' · ' + m.f + ' · ' + m.tipo + ' ' + eur_(m.imp) + ' · ' + sinEmoji_(m.cat) + ' · ' + nombreCorto_(m.cta) + (m.de ? ' ↔ ' + nombreCorto_(m.de) : '') + (m.nota ? ' · ' + m.nota : ''); }).join('\n');
}
/** Botón «Pedir ayuda a Raúl» (⋯): le llega un correo con todo lo necesario para arreglarlo sin preguntar. */
function pedirAyuda(token, mensaje, cuenta, banco) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  var ca = CacheService.getScriptCache(), n = +(ca.get('ayuda_n') || 0); if (n >= 6) return { ok: false, error: 'Ya le has avisado varias veces. Dale un rato' };
  var d = leerTodo_(), s = d.saldos.filter(function (x) { return x.n === cuenta; })[0], b = importe_(banco, true);
  var t = 'Paula necesita que mires sus cuentas.\n\n' + (txt_(mensaje) ? '«' + texto_(mensaje, 300) + '»\n\n' : '') +
    (s && b !== null ? 'NO CUADRA ' + nombreCorto_(s.n) + ': la app dice ' + eur_(s.imp) + ' y el banco ' + eur_(b) + ' (diferencia ' + eur_(r2_(s.imp - b)) + ').\n\n' : '') + fotoCuentas_(d);
  if (!correoARaul_('🙋 Paula necesita ayuda con sus finanzas', t)) return { ok: false, error: 'No se ha podido avisar' };
  ca.put('ayuda_n', String(n + 1), 3600); registrar_('Ayuda pedida a Raúl', s ? nombreCorto_(s.n) : '', '');
  return { ok: true };
}

/* ── Vigilante de cada mañana (activador diario) ───────── */
/** Arregla las fórmulas rotas de Año/Periodo/Semana y devuelve la lista de lo que no puede arreglar solo. */
function revisar_() {
  var h = hoja_('MOVIMIENTOS'), v = datos_('MOVIMIENTOS'), L = [], arregladas = 0;
  var cats = columna_('PRESUPUESTOS', 1), ctas = columna_('LISTAS', 4).concat(columna_('SALDOS', 1)), hoy = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  v.forEach(function (r, i) {
    var vacia = !txt_(r[0]) && !txt_(r[5]) && !txt_(r[8]); if (vacia) return;
    var f = iso_(r[0]), q = 'MOVIMIENTOS fila ' + (i + 2);
    if (!f) return L.push(q + ': falta la fecha o no es válida');
    if (!(num_(r[8]) > 0)) L.push(q + ': el importe no es válido');
    if (TIPOS_PERSONAL.indexOf(txt_(r[5])) < 0) L.push(q + ': el tipo «' + txt_(r[5]) + '» no existe');
    if (cats.indexOf(txt_(r[6])) < 0) L.push(q + ': la categoría «' + txt_(r[6]) + '» no existe');
    if (ctas.indexOf(txt_(r[7])) < 0) L.push(q + ': la cuenta «' + txt_(r[7]) + '» no existe');
    if (txt_(r[11]) && ctas.indexOf(txt_(r[11])) < 0) L.push(q + ': la otra cuenta «' + txt_(r[11]) + '» no existe');
    if (f > hoy) L.push(q + ': la fecha es de un día que aún no ha llegado');
    if (!(num_(r[1]) > 2000) || !(num_(r[2]) >= 1) || !(num_(r[3]) >= 1)) { h.getRange(i + 2, 2, 1, 3).setFormulasR1C1([FORMULAS_MOV_]); arregladas++; }
  });
  if (arregladas) { SpreadsheetApp.flush(); registrar_('Revisión diaria', arregladas + ' fila(s) con fórmulas arregladas', ''); }
  var d = leerTodo_(), p = periodoDe_(d, d.hoy), vis = {};
  d.saldos.forEach(function (s) {
    if (s.imp < -0.004) L.push(nombreCorto_(s.n) + ' está en negativo: ' + eur_(s.imp));
    if (s.banco !== null && s.banco !== undefined && Math.abs(s.banco - s.imp) > 0.004) L.push(nombreCorto_(s.n) + ' no cuadra: app ' + eur_(s.imp) + ', banco ' + eur_(s.banco));
  });
  d.movs.forEach(function (m) {
    if (m.amb === 'No cuenta' || !p || m.f < p.ini) return;
    var k = [m.f, m.tipo, m.cat, m.cta, m.imp, norm_(m.nota)].join('|'); if (vis[k]) L.push('Posible repetido: filas ' + vis[k] + ' y ' + m.fila + ' (' + sinEmoji_(m.cat) + ' ' + eur_(m.imp) + ')'); vis[k] = m.fila;
  });
  escribirSaldosHoy_(d);
  return { problemas: L, arregladas: arregladas, d: d };
}
function avisoRecibosDiario() {
  var p = PropertiesService.getScriptProperties(), hoy = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  if (p.getProperty('AVISO_DIA') === hoy) return;          // una vez al día, aunque se ejecute dos
  p.setProperty('AVISO_DIA', hoy);
  var R = revisar_(), firma = R.problemas.join('|');
  if (firma && p.getProperty('REV_FIRMA') !== firma) correoARaul_('⚠️ Finanzas de Paula: hay algo que revisar', 'La revisión de esta mañana ha encontrado:\n\n· ' + R.problemas.slice(0, 20).join('\n· ') + '\n\n' + fotoCuentas_(R.d));
  p.setProperty('REV_FIRMA', firma.slice(0, 8000));
  var w = CALC_.cifras(R.d);
  if (w && !w.espera && w.semana_n) {                       // semana nueva: lo que toca y lo que sobró
    var k = w.cobro + '|' + w.semana_n;
    if (p.getProperty('REV_SEMANA') !== k) {
      p.setProperty('REV_SEMANA', k);
      var i = w.semana_n - 2, sobra = i >= 0 ? r2_(w.sem_toca[i] - w.sem_gastado[i]) : 0;
      if (w.semana_toca > 0) avisoEnviar_({ v: 'inicio', t: '🍿 Semana nueva: tienes ' + eur_(w.semana_queda), b: sobra >= 5 ? '¡Bien! La pasada te sobraron ' + eur_(sobra) + '. ¿Guardas algo en la hucha?' : 'Es tu ocio hasta el ' + w.semana_fin.slice(8) + '/' + w.semana_fin.slice(5, 7) + '. ¡A por ella!' });
    }
  }
  console.log('revisión diaria: ' + R.problemas.length + ' problema(s), ' + R.arregladas + ' arreglo(s)\n' + R.problemas.join('\n'));
}
/** Solo desde el editor: enseña lo que ve el vigilante, sin enviar nada. */
function verRevision() { var R = revisar_(); console.log((R.problemas.length ? 'PROBLEMAS:\n' + R.problemas.join('\n') : 'Todo en orden') + '\nCorreo de Raúl: ' + (correoRaul_() ? 'sí' : 'NO') + ' · dispositivos con avisos: ' + avisoSubs_().length); }
