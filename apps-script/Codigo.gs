/*************************************************************
 *  CONTROL FINANCIERO TOTAL · v2
 *  Backend de la aplicación (móvil + ordenador)
 *
 *  Hoja: "Control Financiero Total v2"
 *  Pega este archivo entero en Código.gs y no toques nada más.
 *************************************************************/

var TZ        = 'Europe/Madrid';
var SESION_MIN = 15;          // minutos que dura la sesión

/* ─────────────────────────────────────────────────────────
   1. PRIMERA VEZ: crear usuario y contraseña
   Escribe aquí tu usuario y contraseña, ejecuta
   configurarAcceso() UNA VEZ, y después BORRA los valores
   dejándolos como '' y vuelve a guardar.
   ───────────────────────────────────────────────────────── */
var USUARIO_INICIAL  = '';
var PASSWORD_INICIAL = '';

function configurarAcceso() {
  if (!USUARIO_INICIAL || !PASSWORD_INICIAL) {
    throw new Error('Escribe USUARIO_INICIAL y PASSWORD_INICIAL arriba, ejecuta de nuevo y después vacíalos.');
  }
  var p = PropertiesService.getScriptProperties();
  var sal = Utilities.getUuid();
  p.setProperties({
    usuario: USUARIO_INICIAL.trim(),
    sal: sal,
    hash: hash_(PASSWORD_INICIAL, sal),
    generacion: '1'
  });
  Logger.log('✓ Acceso configurado para "' + USUARIO_INICIAL.trim() + '".');
  Logger.log('✓ AHORA: vacía USUARIO_INICIAL y PASSWORD_INICIAL en el código y guarda.');
}

function hash_(txt, sal) {
  var b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, sal + '|' + txt, Utilities.Charset.UTF_8);
  return b.map(function (x) { return ('0' + (x & 0xFF).toString(16)).slice(-2); }).join('');
}

/* ─────────────────────────────────────────────────────────
   2. SESIONES
   ───────────────────────────────────────────────────────── */
/* Compatibilidad con el acceso de la versión anterior (AUTH_USER / AUTH_SALT / AUTH_HASH).
   Si tu usuario se creó con el código antiguo, la primera vez que entres se comprueba
   con la fórmula antigua y se pasa sola al formato nuevo. No hay que volver a configurarlo. */
function accesoAntiguo_(usuario, password) {
  var p = PropertiesService.getScriptProperties();
  var u = p.getProperty('AUTH_USER'), s = p.getProperty('AUTH_SALT'), h = p.getProperty('AUTH_HASH');
  if (!u || !s || !h) return false;
  if (String(usuario || '').trim().toLowerCase() !== u.toLowerCase()) return false;
  var viejo = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(password || '') + s)
    .map(function (b) { return ('0' + ((b < 0 ? b + 256 : b)).toString(16)).slice(-2); }).join('');
  if (viejo !== h) return false;
  var sal = Utilities.getUuid();
  p.setProperties({ usuario: u, sal: sal, hash: hash_(password, sal), generacion: p.getProperty('generacion') || '1' });
  return true;
}
function accesoConfigurado_() {
  var p = PropertiesService.getScriptProperties();
  return !!(p.getProperty('usuario') || (p.getProperty('AUTH_USER') && p.getProperty('AUTH_HASH')));
}

var MAX_FALLOS   = 8;    // intentos fallidos antes de bloquear
var BLOQUEO_MIN  = 15;   // minutos de bloqueo

function entrar(usuario, password, codigo) {
  var p = PropertiesService.getScriptProperties();
  var u = p.getProperty('usuario');
  if (!u && accesoAntiguo_(usuario, password)) u = p.getProperty('usuario');
  if (!u && p.getProperty('AUTH_USER')) u = p.getProperty('AUTH_USER');   // contará como fallo abajo
  if (!u) return { ok: false, error: 'Falta configurar el acceso. Ejecuta configurarAcceso() una vez.' };

  var c = CacheService.getScriptCache();
  if (c.get('bloqueo')) return { ok: false, error: 'Demasiados intentos fallidos. Espera ' + BLOQUEO_MIN + ' minutos.' };

  if (String(usuario).trim().toLowerCase() !== u.toLowerCase() || hash_(password, p.getProperty('sal')) !== p.getProperty('hash')) {
    var n = (parseInt(c.get('fallos') || '0', 10)) + 1;
    c.put('fallos', String(n), 3600);
    if (n >= MAX_FALLOS) { c.put('bloqueo', '1', BLOQUEO_MIN * 60); c.remove('fallos'); }
    Utilities.sleep(800);
    return { ok: false, error: 'Usuario o contraseña incorrectos' + (n >= MAX_FALLOS - 2 && n < MAX_FALLOS ? ' (te quedan ' + (MAX_FALLOS - n) + ' intentos)' : '') };
  }
  // Contraseña correcta. Si hay verificación en dos pasos, falta el código.
  if (dosPasosActivo_()) {
    if (!codigo) return { ok: false, pedirCodigo: true };
    if (!totpValido_(codigo)) {
      var k = (parseInt(c.get('fallos') || '0', 10)) + 1;
      c.put('fallos', String(k), 3600);
      if (k >= MAX_FALLOS) { c.put('bloqueo', '1', BLOQUEO_MIN * 60); c.remove('fallos'); }
      Utilities.sleep(800);
      return { ok: false, pedirCodigo: true, error: 'Ese código no es correcto' };
    }
  }
  c.remove('fallos');
  var token = Utilities.getUuid();
  CacheService.getUserCache().put('s_' + token,
    JSON.stringify({ gen: p.getProperty('generacion') || '1' }), SESION_MIN * 60);
  return { ok: true, token: token, minutos: SESION_MIN };
}

/* ─────────────────────────────────────────────────────────
   2b. VERIFICACIÓN EN DOS PASOS (código de 6 dígitos)
   Compatible con Google Authenticator, 1Password, iCloud Llaveros…
   Algoritmo TOTP estándar (RFC 6238), comprobado contra sus
   vectores oficiales.
   ───────────────────────────────────────────────────────── */
var B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function nuevoSecreto_() {
  var b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Utilities.getUuid());
  var s = '';
  for (var i = 0; i < 20; i++) s += B32.charAt((b[i] & 0xff) % 32);
  return s;
}

function base32Bytes_(s) {
  s = String(s).replace(/=+$/, '').toUpperCase();
  var bits = '', out = [];
  for (var i = 0; i < s.length; i++) {
    var v = B32.indexOf(s.charAt(i));
    if (v < 0) continue;
    bits += ('00000' + v.toString(2)).slice(-5);
  }
  for (var j = 0; j + 8 <= bits.length; j += 8) {
    var n = parseInt(bits.substr(j, 8), 2);
    out.push(n > 127 ? n - 256 : n);
  }
  return out;
}

function totpCodigo_(secreto, segundos) {
  var key = base32Bytes_(secreto), c = Math.floor(segundos / 30), msg = [];
  for (var i = 7; i >= 0; i--) { var r = c % 256; msg[i] = r > 127 ? r - 256 : r; c = Math.floor(c / 256); }
  var h = Utilities.computeHmacSignature(Utilities.MacAlgorithm.HMAC_SHA_1, msg, key);
  var off = h[h.length - 1] & 0x0f;
  var bin = ((h[off] & 0x7f) << 24) | ((h[off + 1] & 0xff) << 16) | ((h[off + 2] & 0xff) << 8) | (h[off + 3] & 0xff);
  return ('000000' + (bin % 1000000)).slice(-6);
}

/** Acepta el código actual y el de ±30 s, por si el reloj va justo. */
function totpValido_(codigo) {
  var sec = PropertiesService.getScriptProperties().getProperty('totp_secreto');
  if (!sec) return false;
  codigo = String(codigo || '').replace(/\D/g, '');
  if (codigo.length !== 6) return false;
  var t = Math.floor(Date.now() / 1000);
  for (var d = -1; d <= 1; d++) if (totpCodigo_(sec, t + d * 30) === codigo) return true;
  return false;
}

function dosPasosActivo_() { return PropertiesService.getScriptProperties().getProperty('totp_activo') === '1'; }

/** Paso 1: genera el secreto y devuelve el enlace para el autenticador. */
function prepararDosPasos(token) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  var p = PropertiesService.getScriptProperties();
  var sec = nuevoSecreto_();
  p.setProperty('totp_pendiente', sec);
  var etiqueta = encodeURIComponent('Mis Finanzas:' + (p.getProperty('usuario') || 'usuario'));
  return { ok: true, secreto: sec,
           uri: 'otpauth://totp/' + etiqueta + '?secret=' + sec + '&issuer=Mis%20Finanzas&digits=6&period=30' };
}

/** Paso 2: confirma con un código que el autenticador está bien configurado. */
function activarDosPasos(token, codigo) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  var p = PropertiesService.getScriptProperties();
  var sec = p.getProperty('totp_pendiente');
  if (!sec) return { ok: false, error: 'Empieza otra vez: no hay ninguna configuración a medias' };
  var guardado = p.getProperty('totp_secreto');
  p.setProperty('totp_secreto', sec);
  if (!totpValido_(codigo)) {
    if (guardado) p.setProperty('totp_secreto', guardado); else p.deleteProperty('totp_secreto');
    return { ok: false, error: 'Ese código no es correcto. Comprueba que lo copias del autenticador recién añadido.' };
  }
  p.setProperty('totp_activo', '1');
  p.deleteProperty('totp_pendiente');
  return { ok: true, d: leerTodo_() };
}

function desactivarDosPasos(token, password) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  var p = PropertiesService.getScriptProperties();
  if (hash_(password, p.getProperty('sal')) !== p.getProperty('hash')) return { ok: false, error: 'Contraseña incorrecta' };
  p.deleteProperty('totp_activo'); p.deleteProperty('totp_secreto'); p.deleteProperty('totp_pendiente');
  return { ok: true, d: leerTodo_() };
}

/* ─────────────────────────────────────────────────────────
   2c. DISPOSITIVOS DE CONFIANZA (Face ID / Touch ID)
   Tras entrar del todo una vez, el dispositivo guarda una clave
   larga. Face ID solo sirve para destapar esa clave en el propio
   móvil: la seguridad de verdad la siguen dando la contraseña y
   el código de 6 dígitos.
   ───────────────────────────────────────────────────────── */
var DISPOSITIVO_DIAS = 30;

function dispositivos_() {
  try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('dispositivos') || '[]'); }
  catch (e) { return []; }
}
function guardarDispositivos_(l) {
  PropertiesService.getScriptProperties().setProperty('dispositivos', JSON.stringify(l));
}

function registrarDispositivo(token, nombre) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  var p = PropertiesService.getScriptProperties();
  var clave = Utilities.getUuid() + Utilities.getUuid();
  var l = dispositivos_().filter(function (d) { return d.gen === (p.getProperty('generacion') || '1'); });
  l.push({ id: Utilities.getUuid().slice(0, 8), nombre: String(nombre || 'Dispositivo').slice(0, 40),
           hash: hash_(clave, p.getProperty('sal')), creado: new Date().toISOString(),
           gen: p.getProperty('generacion') || '1' });
  if (l.length > 10) l = l.slice(-10);
  guardarDispositivos_(l);
  return { ok: true, clave: clave, dias: DISPOSITIVO_DIAS };
}

function entrarConDispositivo(clave) {
  var p = PropertiesService.getScriptProperties(), c = CacheService.getScriptCache();
  if (c.get('bloqueo')) return { ok: false, error: 'Acceso bloqueado temporalmente.' };
  var h = hash_(clave, p.getProperty('sal')), gen = p.getProperty('generacion') || '1';
  var l = dispositivos_(), hoy = Date.now(), encontrado = null;
  l.forEach(function (d) {
    if (d.hash !== h || d.gen !== gen) return;
    if ((hoy - new Date(d.creado).getTime()) / 86400000 > DISPOSITIVO_DIAS) return;
    encontrado = d;
  });
  if (!encontrado) { Utilities.sleep(600); return { ok: false, error: 'Este dispositivo ya no está autorizado. Entra con tu contraseña.' }; }
  encontrado.ultimo = new Date().toISOString();
  guardarDispositivos_(l);
  var token = Utilities.getUuid();
  CacheService.getUserCache().put('s_' + token, JSON.stringify({ gen: gen }), SESION_MIN * 60);
  return { ok: true, token: token, minutos: SESION_MIN };
}

function listarDispositivos(token) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  var gen = PropertiesService.getScriptProperties().getProperty('generacion') || '1';
  return { ok: true, lista: dispositivos_().filter(function (d) { return d.gen === gen; })
    .map(function (d) { return { id: d.id, nombre: d.nombre, creado: d.creado, ultimo: d.ultimo || '' }; }) };
}

function revocarDispositivo(token, id) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  guardarDispositivos_(dispositivos_().filter(function (d) { return d.id !== id; }));
  return listarDispositivos(token);
}

function estadoSeguridad(token) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  var gen = PropertiesService.getScriptProperties().getProperty('generacion') || '1';
  return { ok: true, dosPasos: dosPasosActivo_(),
           dispositivos: dispositivos_().filter(function (d) { return d.gen === gen; }).length };
}

function sesionValida_(token) {
  if (!token) return false;
  var raw = CacheService.getUserCache().get('s_' + token);
  if (!raw) return false;
  var gen = PropertiesService.getScriptProperties().getProperty('generacion') || '1';
  if (JSON.parse(raw).gen !== gen) return false;
  CacheService.getUserCache().put('s_' + token, raw, SESION_MIN * 60);   // renovar
  return true;
}

function salir(token) { if (token) CacheService.getUserCache().remove('s_' + token); return { ok: true }; }

function cerrarTodosLosDispositivos(token) {
  if (!sesionValida_(token)) return { ok: false, error: 'Sesión caducada' };
  var p = PropertiesService.getScriptProperties();
  p.setProperty('generacion', String((parseInt(p.getProperty('generacion') || '1', 10)) + 1));
  p.deleteProperty('dispositivos');   // también deja de valer Face ID en todos ellos
  return { ok: true };
}

function cambiarPassword(token, actual, nueva) {
  if (!sesionValida_(token)) return { ok: false, error: 'Sesión caducada' };
  var p = PropertiesService.getScriptProperties();
  if (hash_(actual, p.getProperty('sal')) !== p.getProperty('hash')) return { ok: false, error: 'La contraseña actual no es correcta' };
  if (!nueva || String(nueva).length < 8) return { ok: false, error: 'La nueva contraseña debe tener al menos 8 caracteres' };
  var sal = Utilities.getUuid();
  p.setProperties({ sal: sal, hash: hash_(nueva, sal),
                    generacion: String((parseInt(p.getProperty('generacion') || '1', 10)) + 1) });
  return { ok: true };
}

/* ─────────────────────────────────────────────────────────
   3. SERVIR LA APP
   ───────────────────────────────────────────────────────── */
function doGet(e) {
  // La app instalable (PWA) llama aquí con ?api=1 solo para comprobar la conexión.
  if (e && e.parameter && e.parameter.api) {
    return json_({ ok: true, version: 2, hora: Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm'),
                   configurado: accesoConfigurado_() });
  }
  return HtmlService.createTemplateFromFile('App').evaluate()
    .setTitle('Mis Finanzas')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover')
    .addMetaTag('apple-mobile-web-app-capable', 'yes')
    .addMetaTag('apple-mobile-web-app-status-bar-style', 'black-translucent')
    .addMetaTag('mobile-web-app-capable', 'yes')
    .addMetaTag('theme-color', '#0b1220')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/* ─────────────────────────────────────────────────────────
   3b. API PARA LA APP INSTALABLE (PWA)
   La app de GitHub Pages habla con la hoja por aquí.
   Se usa Content-Type text/plain a propósito: así el navegador
   no hace petición previa (preflight) y no hay problemas de CORS.
   ───────────────────────────────────────────────────────── */
function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

/** Lista blanca: solo estas funciones se pueden llamar desde fuera. */
function apiFunciones_() {
  return {
    entrar: entrar,
    datosTodo: datosTodo,
    guardarMovimientos: guardarMovimientos,
    guardarCasa: guardarCasa,
    guardarPresupuesto: guardarPresupuesto,
    guardarSaldo: guardarSaldo,
    guardarFijoCasa: guardarFijoCasa,
    cambiarPassword: cambiarPassword,
    prepararDosPasos: prepararDosPasos,
    activarDosPasos: activarDosPasos,
    desactivarDosPasos: desactivarDosPasos,
    registrarDispositivo: registrarDispositivo,
    entrarConDispositivo: entrarConDispositivo,
    listarDispositivos: listarDispositivos,
    revocarDispositivo: revocarDispositivo,
    estadoSeguridad: estadoSeguridad,
    salir: salir,
    cerrarTodosLosDispositivos: cerrarTodosLosDispositivos
  };
}

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) return json_({ ok: false, error: 'Petición vacía' });
    var b = JSON.parse(e.postData.contents);
    var fns = apiFunciones_();
    if (!b.fn || !Object.prototype.hasOwnProperty.call(fns, b.fn)) return json_({ ok: false, error: 'Acción no permitida' });
    var r = fns[b.fn].apply(null, b.args || []);
    return json_(r === undefined ? { ok: true } : r);
  } catch (err) {
    return json_({ ok: false, error: 'Error en el servidor: ' + err.message });
  }
}

/* ─────────────────────────────────────────────────────────
   4. UTILIDADES DE HOJA
   ───────────────────────────────────────────────────────── */
function ss_()      { return SpreadsheetApp.getActiveSpreadsheet(); }
function hoja_(n)   { var h = ss_().getSheetByName(n); if (!h) throw new Error('Falta la hoja "' + n + '"'); return h; }
function datos_(n)  { var h = hoja_(n), u = h.getLastRow(); return u < 2 ? [] : h.getRange(2, 1, u - 1, h.getLastColumn()).getValues(); }
function txt_(v)    { return v === null || v === undefined ? '' : String(v).trim(); }

function num_(v) {
  if (typeof v === 'number') return v;
  var s = txt_(v).replace(/[€\s ]/g, '');
  if (!s) return 0;
  if (s.indexOf(',') > -1) s = s.replace(/\./g, '').replace(',', '.');
  var n = parseFloat(s);
  return isNaN(n) ? 0 : n;
}

/** Fecha -> 'aaaa-mm-dd' en la zona horaria correcta, sin desfases. */
function iso_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, TZ, 'yyyy-MM-dd');
  var s = txt_(v);
  if (!s) return '';
  var m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? m[0] : '';
}

/** 'aaaa-mm-dd' -> Date al mediodía, para que ningún huso lo mueva de día. */
function fecha_(iso) {
  var p = String(iso).split('-');
  return new Date(+p[0], +p[1] - 1, +p[2], 12, 0, 0);
}

/* ─────────────────────────────────────────────────────────
   5. LEER TODO
   ───────────────────────────────────────────────────────── */
function datosTodo(token) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (e) {}
  try {
    return { ok: true, d: leerTodo_() };
  } finally { try { lock.releaseLock(); } catch (e) {} }
}

function leerTodo_() {
  var aj = {};
  datos_('AJUSTES').forEach(function (r) { if (txt_(r[0])) aj[txt_(r[0])] = r[1]; });

  var cats = [];
  datos_('PRESUPUESTOS').forEach(function (r) {
    if (!txt_(r[0]) || txt_(r[4]).toUpperCase() === 'NO') return;
    cats.push({ n: txt_(r[0]), g: txt_(r[1]), b: txt_(r[2]) || 'variable', p: num_(r[3]) });
  });

  var saldos = [];
  datos_('SALDOS').forEach(function (r) {
    if (!txt_(r[0])) return;
    saldos.push({ n: txt_(r[0]), banco: txt_(r[1]), uso: txt_(r[2]), imp: num_(r[3]),
                  fecha: iso_(r[4]), conjunta: txt_(r[5]).toUpperCase() === 'SI' });
  });

  var movs = [];
  datos_('MOVIMIENTOS').forEach(function (r) {
    var f = iso_(r[0]); if (!f) return;
    movs.push({ f: f, amb: txt_(r[4]), tipo: txt_(r[5]), cat: txt_(r[6]),
                cta: txt_(r[7]), imp: num_(r[8]), per: txt_(r[9]), nota: txt_(r[10]) });
  });
  movs.sort(function (a, b) { return a.f < b.f ? 1 : a.f > b.f ? -1 : 0; });

  var periodos = [];
  datos_('CONFIG').forEach(function (r) {
    var ini = iso_(r[3]), fin = iso_(r[4]);
    if (!ini || !fin || !txt_(r[0])) return;
    periodos.push({ anio: num_(r[0]), mes: num_(r[1]), nombre: txt_(r[2]), ini: ini, fin: fin });
  });
  periodos.sort(function (a, b) { return a.ini < b.ini ? -1 : 1; });

  return {
    ajustes: aj, cats: cats, saldos: saldos, movs: movs, periodos: periodos,
    cuentas: listaCol_('LISTAS', 4),
    ambitos: listaCol_('LISTAS', 5),
    personas: listaCol_('LISTAS', 6),
    casa: leerCasa_(),
    patrimonio: leerPatrimonio_(),
    bancos: agruparBancos_(saldos),
    hoy: Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd')
  };
}

function listaCol_(hoja, col) {
  var out = [], v = datos_(hoja);
  for (var i = 0; i < v.length; i++) {
    var s = txt_(v[i][col - 1]);
    if (s && s !== 'Cuenta' && s !== 'Ámbito' && s !== 'Persona' && out.indexOf(s) < 0) out.push(s);
  }
  return out;
}

function agruparBancos_(saldos) {
  var orden = [], mapa = {};
  saldos.forEach(function (s) {
    var b = s.banco || 'Otros';
    if (!mapa[b]) { mapa[b] = { n: b, cuentas: [] }; orden.push(mapa[b]); }
    mapa[b].cuentas.push({ n: s.n, uso: s.uso });
  });
  return orden;
}

/* ── Libro de la casa ──────────────────────────────────────
   Tabla de gastos fijos: filas 12 a 23 (fila 24 = TOTAL)
     A activo · B gasto fijo · C periodicidad · D coste anual
     E objetivo mes · F Paula debe · G Paula aportado · H Paula pendiente
     I Raúl debe · J Raúl aportado · K Raúl pendiente
     L total aportado · M pendiente mes · N cuenta ahorro · O cuenta pago
   Registro manual: fila 43 cabecera, datos desde la 44
     B fecha · C concepto · D categoría · E tipo · F importe · G cuenta · I persona

   Los repartos (cuánto debe cada uno) salen de las fórmulas que ya
   tienes en la hoja; la app no los recalcula, solo los lee.
   ───────────────────────────────────────────────────────── */
var CASA_FILA_FIJOS     = 12;
var CASA_FILA_FIJOS_FIN = 23;
var CASA_FILA_REG       = 44;

function leerCasa_() {
  var h = hoja_('CASA'), ult = h.getLastRow();
  var fijos = [];
  h.getRange(CASA_FILA_FIJOS, 1, CASA_FILA_FIJOS_FIN - CASA_FILA_FIJOS + 1, 15).getValues()
   .forEach(function (r, i) {
     if (!txt_(r[1])) return;
     fijos.push({
       fila: CASA_FILA_FIJOS + i,
       activo: r[0] === true || txt_(r[0]).toUpperCase() === 'TRUE',
       n: txt_(r[1]), per: txt_(r[2]), anual: num_(r[3]), objetivo: num_(r[4]),
       debeP: num_(r[5]), debeR: num_(r[8]),
       ctaAhorro: txt_(r[13]), ctaPago: txt_(r[14])
     });
   });

  var reg = [];
  if (ult >= CASA_FILA_REG) {
    h.getRange(CASA_FILA_REG, 2, ult - CASA_FILA_REG + 1, 8).getValues().forEach(function (r) {
      var f = iso_(r[0]); if (!f) return;
      reg.push({ f: f, concepto: txt_(r[1]), cat: txt_(r[2]), tipo: txt_(r[3]),
                 imp: num_(r[4]), cta: txt_(r[5]), quien: txt_(r[7]).replace('Raul', 'Raúl') });
    });
  }
  reg.sort(function (a, b) { return a.f < b.f ? 1 : a.f > b.f ? -1 : 0; });

  return {
    fijos: fijos, registro: reg,
    categorias: ['Gasto Casa', 'Fondo de Emergencia'],
    cuentas: ['Cuenta NoCuenta ING Conjunta', 'Revolut Conjunta'],
    personas: ['Ambos', 'Raúl', 'Paula']
  };
}

/* ── Patrimonio ────────────────────────────────────────────
   Inversiones  filas 20-25   (A activo · B entidad · C aportado · D valor)
   Te deben     filas 31-32   (A concepto · B quién · C prestado · D devuelto)
   Vivienda     fila  36 D    · gastos de compra fila 37 D
   Lo que debes filas 45-46   (A concepto · B a quién · D importe)
                la fila 44 es la hipoteca y se calcula sola, no se lee
   La liquidez NO se lee de aquí: sale de la hoja SALDOS.
   ───────────────────────────────────────────────────────── */
function leerPatrimonio_() {
  var h = hoja_('PATRIMONIO'), v = h.getRange(20, 1, 27, 6).getValues();   // filas 20..46
  var en = function (fila) { return v[fila - 20]; };

  var inversiones = [], tedeben = [], deudas = [];
  for (var r = 20; r <= 25; r++) { var x = en(r); if (txt_(x[0])) inversiones.push({ n: txt_(x[0]), ent: txt_(x[1]), aportado: num_(x[2]), valor: num_(x[3]) }); }
  for (r = 31; r <= 32; r++)     { x = en(r); if (txt_(x[0])) tedeben.push({ n: txt_(x[0]), quien: txt_(x[1]), prestado: num_(x[2]), devuelto: num_(x[3]) }); }
  for (r = 45; r <= 46; r++)     { x = en(r); if (txt_(x[0])) deudas.push({ n: txt_(x[0]), aquien: txt_(x[1]), imp: num_(x[3]) }); }

  return {
    inversiones: inversiones, tedeben: tedeben, deudas: deudas,
    vivienda: { valor: num_(en(36)[3]), gastosCompra: num_(en(37)[3]) }
  };
}

/* ─────────────────────────────────────────────────────────
   6. ESCRIBIR
   ───────────────────────────────────────────────────────── */

/** Movimientos personales. Entran SIEMPRE arriba del todo. */
function guardarMovimientos(token, lista) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  if (!lista || !lista.length) return { ok: false, error: 'Nada que guardar' };
  var lock = LockService.getScriptLock();
  try { lock.waitLock(30000); } catch (e) { return { ok: false, error: 'La hoja está ocupada, prueba otra vez' }; }
  try {
    var h = hoja_('MOVIMIENTOS'), n = lista.length;
    h.insertRowsBefore(2, n);
    var filas = lista.map(function (m) {
      return [fecha_(m.f), '', '', '', m.amb || 'Personal', m.tipo, m.cat, m.cta,
              Math.abs(num_(m.imp)), m.per || 'Raúl', m.nota || ''];
    });
    h.getRange(2, 1, n, 11).setValues(filas);
    h.getRange(2, 1, n, 1).setNumberFormat('dd/mm/yyyy');
    h.getRange(2, 9, n, 1).setNumberFormat('#,##0.00" €"');
    rellenarFormulas_(h, n);
    SpreadsheetApp.flush();
    return { ok: true, n: n, d: leerTodo_() };
  } finally { try { lock.releaseLock(); } catch (e) {} }
}

/** Copia las fórmulas de Año/Periodo/Semana desde la primera fila que ya las tenga. */
function rellenarFormulas_(h, n) {
  var ref = null;
  for (var r = 2 + n; r <= Math.min(2 + n + 5, h.getLastRow()); r++) {
    var f = h.getRange(r, 2, 1, 3).getFormulasR1C1();
    if (f[0][0] || f[0][1] || f[0][2]) { ref = f; break; }
  }
  if (ref) h.getRange(2, 2, n, 3).setFormulasR1C1(repetir_(ref[0], n));
}
function repetir_(fila, n) { var o = []; for (var i = 0; i < n; i++) o.push(fila.slice()); return o; }

/** Libro de la casa. Totalmente independiente del libro personal. */
function guardarCasa(token, lista) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  if (!lista || !lista.length) return { ok: false, error: 'Nada que guardar' };
  var lock = LockService.getScriptLock();
  try { lock.waitLock(30000); } catch (e) { return { ok: false, error: 'La hoja está ocupada, prueba otra vez' }; }
  try {
    var h = hoja_('CASA'), fila = Math.max(h.getLastRow() + 1, CASA_FILA_REG);
    lista.forEach(function (m, i) {
      h.getRange(fila + i, 2, 1, 8).setValues([[
        fecha_(m.f), m.concepto, m.cat, m.tipo, Math.abs(num_(m.imp)), m.cta, '', m.quien
      ]]);
    });
    h.getRange(fila, 2, lista.length, 1).setNumberFormat('dd/mm/yyyy');
    h.getRange(fila, 6, lista.length, 1).setNumberFormat('#,##0.00" €"');
    SpreadsheetApp.flush();
    return { ok: true, n: lista.length, d: leerTodo_() };
  } finally { try { lock.releaseLock(); } catch (e) {} }
}

/** Presupuesto de una categoría. */
function guardarPresupuesto(token, categoria, importe, bloque) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  var h = hoja_('PRESUPUESTOS'), v = datos_('PRESUPUESTOS');
  for (var i = 0; i < v.length; i++) {
    if (txt_(v[i][0]) === txt_(categoria)) {
      h.getRange(i + 2, 4).setValue(num_(importe));
      if (bloque) h.getRange(i + 2, 3).setValue(bloque);
      SpreadsheetApp.flush();
      return { ok: true, d: leerTodo_() };
    }
  }
  h.appendRow([txt_(categoria), 'Variable', bloque || 'variable', num_(importe), 'SI']);
  SpreadsheetApp.flush();
  return { ok: true, d: leerTodo_() };
}

/** Saldo real de una cuenta. */
function guardarSaldo(token, cuenta, importe, fechaIso) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  var h = hoja_('SALDOS'), v = datos_('SALDOS');
  for (var i = 0; i < v.length; i++) {
    if (txt_(v[i][0]) === txt_(cuenta)) {
      h.getRange(i + 2, 4, 1, 2).setValues([[num_(importe), fecha_(fechaIso || Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'))]]);
      h.getRange(i + 2, 5).setNumberFormat('dd/mm/yyyy');
      SpreadsheetApp.flush();
      return { ok: true, d: leerTodo_() };
    }
  }
  return { ok: false, error: 'No existe la cuenta "' + cuenta + '" en SALDOS' };
}

/** Un ajuste cualquiera de la hoja AJUSTES. */
function guardarAjuste(token, clave, valor) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  var h = hoja_('AJUSTES'), v = datos_('AJUSTES');
  for (var i = 0; i < v.length; i++) {
    if (txt_(v[i][0]) === txt_(clave)) { h.getRange(i + 2, 2).setValue(valor); SpreadsheetApp.flush(); return { ok: true, d: leerTodo_() }; }
  }
  h.appendRow([txt_(clave), valor, '']);
  SpreadsheetApp.flush();
  return { ok: true, d: leerTodo_() };
}

/** Gasto fijo de la casa: cambia nombre, periodicidad, coste anual o si está activo.
 *  No toca las columnas de "debe / aportado / pendiente": esas son tus fórmulas. */
function guardarFijoCasa(token, fijo) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  var h = hoja_('CASA'), fila = num_(fijo.fila);
  if (!fila) {                                   // alta: primer hueco libre
    for (var r = CASA_FILA_FIJOS; r <= CASA_FILA_FIJOS_FIN; r++) {
      if (!txt_(h.getRange(r, 2).getValue())) { fila = r; break; }
    }
    if (!fila) return { ok: false, error: 'No queda hueco en la tabla de gastos fijos (filas 12 a 23)' };
  }
  if (fila < CASA_FILA_FIJOS || fila > CASA_FILA_FIJOS_FIN) return { ok: false, error: 'Fila fuera de la tabla' };
  h.getRange(fila, 1).setValue(fijo.activo !== false);
  h.getRange(fila, 2).setValue(txt_(fijo.n));
  h.getRange(fila, 3).setValue(txt_(fijo.per));
  h.getRange(fila, 4).setValue(num_(fijo.anual));
  h.getRange(fila, 4).setNumberFormat('#,##0.00" €"');
  SpreadsheetApp.flush();
  return { ok: true, d: leerTodo_() };
}

/* ─────────────────────────────────────────────────────────
   7. COMPROBAR QUE TODO ESTÁ EN SU SITIO
   Ejecuta esto una vez después de pegar el código.
   ───────────────────────────────────────────────────────── */
function comprobarTodo() {
  var faltan = [], L = [];
  ['MOVIMIENTOS', 'PLANTILLA MENSUAL', 'PANEL AHORRO', 'CASA', 'PATRIMONIO',
   'HIPOTECA', 'CONFIG', 'LISTAS', 'PRESUPUESTOS', 'SALDOS', 'AJUSTES'].forEach(function (n) {
    if (ss_().getSheetByName(n)) L.push('✓ ' + n); else { L.push('✗ FALTA ' + n); faltan.push(n); }
  });

  var p = PropertiesService.getScriptProperties();
  L.push(p.getProperty('usuario') ? '✓ Acceso configurado para "' + p.getProperty('usuario') + '"'
       : p.getProperty('AUTH_USER') ? '✓ Acceso de la versión anterior para "' + p.getProperty('AUTH_USER') + '" (se actualiza solo al entrar)'
                                  : '✗ FALTA ejecutar configurarAcceso()');
  L.push(dosPasosActivo_() ? '✓ Verificación en dos pasos activada'
                           : '· Verificación en dos pasos sin activar (se activa desde la app)');
  var nd = dispositivos_().length;
  L.push(nd ? '✓ ' + nd + ' dispositivo' + (nd === 1 ? '' : 's') + ' de confianza' : '· Ningún dispositivo con Face ID');
  L.push(USUARIO_INICIAL || PASSWORD_INICIAL
    ? '⚠ Vacía USUARIO_INICIAL y PASSWORD_INICIAL en el código'
    : '✓ Las credenciales no están escritas en el código');

  try {
    var h = ss_().getFiles ? null : null;
    L.push(ss_().getSpreadsheetTimeZone() === TZ
      ? '✓ Zona horaria ' + TZ
      : '⚠ Zona horaria de la hoja: ' + ss_().getSpreadsheetTimeZone() + ' (debería ser ' + TZ + ')');
  } catch (e) {}

  if (!faltan.length) {
    try {
      var d = leerTodo_();
      L.push('✓ ' + d.movs.length + ' movimientos personales');
      L.push('✓ ' + d.casa.registro.length + ' apuntes en el libro de la casa');
      L.push('✓ ' + d.casa.fijos.length + ' gastos fijos de la casa');
      L.push('✓ ' + d.cats.length + ' categorías con presupuesto');
      L.push('✓ ' + d.saldos.length + ' cuentas con saldo');
      L.push('✓ ' + d.periodos.length + ' periodos en CONFIG');
      if (d.movs.length) L.push('  Último movimiento: ' + d.movs[0].f + ' · ' + d.movs[0].cat + ' · ' + d.movs[0].imp + ' €');
    } catch (e) { L.push('✗ ERROR al leer: ' + e.message); }
  }

  var txt = L.join('\n');
  Logger.log(txt);
  try { SpreadsheetApp.getUi().alert('Comprobación', txt, SpreadsheetApp.getUi().ButtonSet.OK); } catch (e) {}
  return txt;
}

/** Menú propio dentro de la hoja. */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('⚙️ Mis Finanzas')
    .addItem('Comprobar que todo está bien', 'comprobarTodo')
    .addItem('Abrir la aplicación', 'abrirApp')
    .toUi();
}

function abrirApp() {
  var url = ScriptApp.getService().getUrl();
  if (!url) { SpreadsheetApp.getUi().alert('Primero despliega la app: Implementar → Nueva implementación → Aplicación web.'); return; }
  SpreadsheetApp.getUi().showModalDialog(
    HtmlService.createHtmlOutput('<p style="font:15px -apple-system,sans-serif">Ábrela aquí:</p>' +
      '<p><a href="' + url + '" target="_blank" style="font:15px -apple-system,sans-serif">' + url + '</a></p>').setHeight(120),
    'Mis Finanzas');
}
