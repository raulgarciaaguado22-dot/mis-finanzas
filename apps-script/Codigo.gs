/*************************************************************
 *  CONTROL FINANCIERO TOTAL · v2
 *  Backend de la aplicación (móvil + ordenador)
 *
 *  Hoja: "Control Financiero Total v2"
 *  Pega este archivo entero en Código.gs y no toques nada más.
 *************************************************************/

var TZ        = 'Europe/Madrid';
var SESION_MIN = 15;          // minutos sin actividad antes de cerrar la sesión
var SESION_MAX_H = 8;         // horas máximas de una sesión aunque se use
var MAX_FALLOS   = 8;         // intentos fallidos antes de bloquear
var BLOQUEO_MIN  = 15;        // minutos de bloqueo
var RONDAS_HASH  = 1000;      // vueltas del cifrado de la contraseña
var DISPOSITIVO_DIAS = 30;    // caducidad de Face ID en un dispositivo
var HOJA_REGISTRO = 'REGISTRO SEGURIDAD';

/* ─────────────────────────────────────────────────────────
   1. PRIMERA VEZ: crear usuario y contraseña
   Solo si no tienes usuario todavía. Escribe aquí tu usuario y
   contraseña, ejecuta configurarAcceso() UNA VEZ desde el editor y
   después BORRA los valores dejándolos como '' y vuelve a guardar.
   Para cambiar la contraseña usa la app: ⋯ → Seguridad.
   ───────────────────────────────────────────────────────── */
var USUARIO_INICIAL  = '';
var PASSWORD_INICIAL = '';

/* Nota de seguridad: las funciones de mantenimiento (configurarAcceso,
   comprobarTodo, abrirApp) no devuelven nada a quien las llame: escriben solo
   en el registro de ejecución, que únicamente ve el dueño del script. */
function configurarAcceso() {
  if (!USUARIO_INICIAL || !PASSWORD_INICIAL) {
    throw new Error('Escribe USUARIO_INICIAL y PASSWORD_INICIAL arriba, ejecuta de nuevo y después vacíalos.');
  }
  var fallo = passwordDebil_(PASSWORD_INICIAL, USUARIO_INICIAL);
  if (fallo) throw new Error(fallo);
  var p = PropertiesService.getScriptProperties();
  p.setProperties({ usuario: USUARIO_INICIAL.trim(), generacion: String(Date.now()) });
  guardarPassword_(PASSWORD_INICIAL);
  borrarAccesoAntiguo_();
  registrar_('Acceso creado o restablecido', 'usuario ' + USUARIO_INICIAL.trim(), 'editor');
  avisar_('Acceso restablecido desde el editor', ['Se ha creado o restablecido el usuario y la contraseña de tu app de finanzas',
    'desde el editor de Apps Script. Todas las sesiones abiertas se han cerrado.']);
  Logger.log('✓ Acceso configurado para "' + USUARIO_INICIAL.trim() + '".');
  Logger.log('✓ AHORA: vacía USUARIO_INICIAL y PASSWORD_INICIAL en el código y guarda.');
}

/* ─────────────────────────────────────────────────────────
   2. CIFRADO Y COMPARACIONES
   ───────────────────────────────────────────────────────── */
function hex_(bytes) {
  return bytes.map(function (x) { return ('0' + (x & 0xFF).toString(16)).slice(-2); }).join('');
}

/** Huella simple: solo para claves largas y aleatorias (dispositivos). */
function hash_(txt, sal) {
  return hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, sal + '|' + txt, Utilities.Charset.UTF_8));
}

/** Huella de la contraseña: HMAC-SHA256 repetido muchas veces para frenar ataques. */
function hashPassword_(password, sal, rondas) {
  var clave = Utilities.newBlob(sal + '|pw').getBytes();
  var h = Utilities.computeHmacSha256Signature(Utilities.newBlob(String(password)).getBytes(), clave);
  for (var i = 1; i < rondas; i++) h = Utilities.computeHmacSha256Signature(h, clave);
  return hex_(h);
}

/** Compara sin delatar por el tiempo en qué carácter falla. */
function iguales_(a, b) {
  a = String(a || ''); b = String(b || '');
  var d = a.length ^ b.length;
  for (var i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return d === 0;
}

function guardarPassword_(password) {
  var sal = Utilities.getUuid() + Utilities.getUuid();
  PropertiesService.getScriptProperties().setProperties({
    sal: sal, hash: 'v2$' + RONDAS_HASH + '$' + hashPassword_(password, sal, RONDAS_HASH)
  });
}

/** Comprueba la contraseña. Si estaba guardada con un formato antiguo y es
 *  correcta, la pasa sola al formato nuevo. */
function passwordCorrecta_(password) {
  var p = PropertiesService.getScriptProperties();
  var guardado = p.getProperty('hash'), sal = p.getProperty('sal');
  if (guardado && sal) {
    var m = guardado.match(/^v2\$(\d+)\$([0-9a-f]+)$/);
    if (m) return iguales_(hashPassword_(password, sal, +m[1]), m[2]);
    if (iguales_(hash_(password, sal), guardado)) { guardarPassword_(password); return true; }   // formato v1
    return false;
  }
  return false;
}

/* Acceso creado con el código antiguo (AUTH_USER / AUTH_SALT / AUTH_HASH).
   La primera vez que entres se comprueba con la fórmula antigua, se pasa al
   formato nuevo y se borran los datos viejos. */
function accesoAntiguo_(usuario, password) {
  var p = PropertiesService.getScriptProperties();
  var u = p.getProperty('AUTH_USER'), s = p.getProperty('AUTH_SALT'), h = p.getProperty('AUTH_HASH');
  if (!u || !s || !h) return false;
  if (String(usuario || '').trim().toLowerCase() !== u.toLowerCase()) return false;
  var viejo = hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(password || '') + s));
  if (!iguales_(viejo, h)) return false;
  p.setProperties({ usuario: u, generacion: p.getProperty('generacion') || String(Date.now()) });
  guardarPassword_(password);
  borrarAccesoAntiguo_();
  registrar_('Acceso actualizado', 'contraseña pasada al formato nuevo', '');
  return true;
}

function borrarAccesoAntiguo_() {
  var p = PropertiesService.getScriptProperties(), todo = p.getProperties();
  Object.keys(todo).forEach(function (k) {
    if (/^AUTH_/.test(k) || /^SES_/.test(k)) p.deleteProperty(k);   // datos y sesiones del código antiguo
  });
}

function accesoConfigurado_() {
  var p = PropertiesService.getScriptProperties();
  return !!(p.getProperty('usuario') || (p.getProperty('AUTH_USER') && p.getProperty('AUTH_HASH')));
}

/** Reglas mínimas de una contraseña. Devuelve el motivo si no vale, o '' si vale. */
function passwordDebil_(nueva, usuario) {
  nueva = String(nueva || '');
  if (nueva.length < 10) return 'La contraseña debe tener al menos 10 caracteres';
  if (nueva.length > 128) return 'La contraseña es demasiado larga';
  if (!/[a-zA-ZñÑ]/.test(nueva) || !/\d/.test(nueva)) return 'Mezcla letras y números';
  if (usuario && nueva.toLowerCase().indexOf(String(usuario).toLowerCase()) >= 0) return 'No puede contener tu usuario';
  if (/^(.)\1+$/.test(nueva) || /1234567|abcdefg|qwerty|password|contrase/i.test(nueva)) return 'Es demasiado fácil de adivinar';
  return '';
}

/* ─────────────────────────────────────────────────────────
   3. REGISTRO DE SEGURIDAD Y AVISOS POR CORREO
   Todo lo importante queda apuntado en la pestaña
   "REGISTRO SEGURIDAD" de la hoja, y lo grave te llega por Gmail.
   ───────────────────────────────────────────────────────── */
function correoAvisos_() {
  var a = '';
  try { a = String(leerAjuste_('aviso_email') || ''); } catch (e) {}
  if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(a)) return a;
  var yo = '';
  try { yo = Session.getEffectiveUser().getEmail(); } catch (e) {}
  return yo || PropertiesService.getScriptProperties().getProperty('correo_dueno') || '';
}

function registrar_(evento, detalle, dispositivo) {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet(), h = ss.getSheetByName(HOJA_REGISTRO);
    if (!h) {
      h = ss.insertSheet(HOJA_REGISTRO);
      h.getRange(1, 1, 1, 4).setValues([['Fecha', 'Evento', 'Detalle', 'Dispositivo']]).setFontWeight('bold');
      h.setFrozenRows(1);
      h.setColumnWidth(1, 150); h.setColumnWidth(2, 220); h.setColumnWidth(3, 320); h.setColumnWidth(4, 260);
    }
    h.insertRowBefore(2);
    h.getRange(2, 1, 1, 4).setValues([[new Date(), texto_(evento, 80), texto_(detalle, 300), texto_(dispositivo, 200)]]);
    h.getRange(2, 1).setNumberFormat('dd/mm/yyyy HH:mm:ss');
    if (h.getLastRow() > 2001) h.deleteRows(2002, h.getLastRow() - 2001);   // guarda los 2.000 más recientes
  } catch (e) { console.error('registro: ' + e.message); }
}

function avisar_(asunto, lineas) {
  try {
    var cuando = Utilities.formatDate(new Date(), TZ, "d 'de' MMMM 'de' yyyy, HH:mm");
    var cuerpo = lineas.concat(['', 'Fecha: ' + cuando,
      '', 'Si no has sido tú, entra cuanto antes en la app, cambia la contraseña y pulsa',
      '"Cerrar sesión en todos los dispositivos". Todo queda apuntado en la pestaña',
      '"' + HOJA_REGISTRO + '" de tu hoja.', '', '— Mis Finanzas']).join('\n');
    var para = correoAvisos_();
    if (!para) { console.error('aviso: no hay correo de destino'); return; }
    MailApp.sendEmail({ to: para, subject: '🔒 Mis Finanzas · ' + asunto, body: cuerpo, name: 'Mis Finanzas' });
  } catch (e) { console.error('aviso: ' + e.message); }
}


/* ─────────────────────────────────────────────────────────
   4. SESIONES
   Se guardan en la caché del script (no dependen de quién llame) y
   caducan a los 15 minutos sin uso o a las 8 horas en cualquier caso.
   ───────────────────────────────────────────────────────── */
function generacion_() { return PropertiesService.getScriptProperties().getProperty('generacion') || '1'; }

function nuevaSesion_() {
  var token = Utilities.getUuid() + Utilities.getUuid().replace(/-/g, '');
  CacheService.getScriptCache().put('s_' + token,
    JSON.stringify({ gen: generacion_(), ini: Date.now() }), SESION_MIN * 60);
  return token;
}

function sesionValida_(token) {
  if (!token || typeof token !== 'string' || token.length < 40 || token.length > 100) return false;
  var c = CacheService.getScriptCache(), raw = c.get('s_' + token);
  if (!raw) return false;
  var s; try { s = JSON.parse(raw); } catch (e) { return false; }
  if (s.gen !== generacion_() || Date.now() - (s.ini || 0) > SESION_MAX_H * 3600000) {
    c.remove('s_' + token); return false;
  }
  c.put('s_' + token, raw, SESION_MIN * 60);   // renovar por uso
  return true;
}

function salir(token) {
  if (typeof token === 'string' && token) CacheService.getScriptCache().remove('s_' + token);
  return { ok: true };
}

function contarFallo_(c, motivo, info) {
  var n = (parseInt(c.get('fallos') || '0', 10)) + 1;
  c.put('fallos', String(n), 3600);
  registrar_('Intento fallido', motivo + ' (' + n + ' de ' + MAX_FALLOS + ')', info);
  if (n >= MAX_FALLOS) {
    c.put('bloqueo', '1', BLOQUEO_MIN * 60); c.remove('fallos');
    registrar_('Acceso bloqueado', BLOQUEO_MIN + ' minutos tras ' + MAX_FALLOS + ' intentos fallidos', info);
    avisar_('Acceso bloqueado por intentos fallidos', [
      'Alguien ha fallado ' + MAX_FALLOS + ' veces seguidas al entrar en tu app de finanzas.',
      'El acceso con contraseña queda bloqueado ' + BLOQUEO_MIN + ' minutos.',
      'Si tienes Face ID activado, puedes seguir entrando con él durante el bloqueo.']);
  }
  Utilities.sleep(800);
  return n;
}

/* ─────────────────────────────────────────────────────────
   5. ENTRAR
   ───────────────────────────────────────────────────────── */
function entrar(usuario, password, codigo, info) {
  var p = PropertiesService.getScriptProperties();
  usuario = String(usuario || '').slice(0, 100); password = String(password || '').slice(0, 200);
  info = texto_(info, 200);
  var u = p.getProperty('usuario');
  if (!u && accesoAntiguo_(usuario, password)) u = p.getProperty('usuario');
  if (!u && p.getProperty('AUTH_USER')) u = p.getProperty('AUTH_USER');   // contará como fallo abajo
  if (!u) return { ok: false, error: 'Falta configurar el acceso. Ejecuta configurarAcceso() una vez.' };

  var c = CacheService.getScriptCache();
  if (c.get('bloqueo')) return { ok: false, error: 'Demasiados intentos fallidos. Espera ' + BLOQUEO_MIN + ' minutos.' };

  if (usuario.trim().toLowerCase() !== u.toLowerCase() || !passwordCorrecta_(password)) {
    var n = contarFallo_(c, 'usuario o contraseña', info);
    return { ok: false, error: 'Usuario o contraseña incorrectos' +
             (n >= MAX_FALLOS - 2 && n < MAX_FALLOS ? ' (te quedan ' + (MAX_FALLOS - n) + ' intentos)' : '') };
  }
  if (dosPasosActivo_()) {
    if (!codigo) return { ok: false, pedirCodigo: true };
    if (!totpValido_(codigo)) {
      contarFallo_(c, 'código de 6 dígitos', info);
      return { ok: false, pedirCodigo: true, error: 'Ese código no es correcto o ya se ha usado' };
    }
  }
  c.remove('fallos');
  registrar_('Entrada', dosPasosActivo_() ? 'contraseña + código' : 'contraseña', info);
  return { ok: true, token: nuevaSesion_(), minutos: SESION_MIN };
}

/* ─────────────────────────────────────────────────────────
   6. VERIFICACIÓN EN DOS PASOS (código de 6 dígitos)
   Compatible con Google Authenticator, 1Password, iCloud Llaveros…
   Algoritmo TOTP estándar (RFC 6238), comprobado contra sus
   vectores oficiales. Cada código solo vale una vez.
   ───────────────────────────────────────────────────────── */
var B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function nuevoSecreto_() {
  var b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Utilities.getUuid());
  var s = '';
  for (var i = 0; i < 32; i++) s += B32.charAt((b[i] & 0xff) % 32);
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

/** Acepta el código actual y el de ±30 s. Un código ya usado no vuelve a valer.
 *  Con `secreto` se comprueba contra ese (alta del autenticador) sin gastar nada. */
function totpValido_(codigo, secreto) {
  var p = PropertiesService.getScriptProperties();
  var sec = secreto || p.getProperty('totp_secreto');
  if (!sec) return false;
  codigo = String(codigo || '').replace(/\D/g, '');
  if (codigo.length !== 6) return false;
  var t = Math.floor(Date.now() / 1000), ultimo = parseInt(p.getProperty('totp_ultimo') || '0', 10);
  for (var d = -1; d <= 1; d++) {
    var paso = Math.floor((t + d * 30) / 30);
    if (iguales_(totpCodigo_(sec, t + d * 30), codigo)) {
      if (secreto) return true;
      if (paso <= ultimo) return false;          // reutilizado
      p.setProperty('totp_ultimo', String(paso));
      return true;
    }
  }
  return false;
}

function dosPasosActivo_() { return PropertiesService.getScriptProperties().getProperty('totp_activo') === '1'; }

/** Paso 1: genera un secreto nuevo. Si ya hay doble factor, exige el código actual,
 *  para que nadie con una sesión robada pueda llevárselo a su propio móvil. */
function prepararDosPasos(token, codigoActual) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  if (dosPasosActivo_() && !totpValido_(codigoActual)) return { ok: false, pedirCodigo: true, error: 'Escribe el código actual de tu autenticador' };
  var p = PropertiesService.getScriptProperties();
  var sec = nuevoSecreto_();
  p.setProperty('totp_pendiente', sec);
  var etiqueta = encodeURIComponent('Mis Finanzas:' + (p.getProperty('usuario') || 'usuario'));
  return { ok: true, secreto: sec,
           uri: 'otpauth://totp/' + etiqueta + '?secret=' + sec + '&issuer=Mis%20Finanzas&digits=6&period=30' };
}

/** Paso 2: confirma con un código del autenticador recién añadido. */
function activarDosPasos(token, codigo, info) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  var p = PropertiesService.getScriptProperties();
  var sec = p.getProperty('totp_pendiente');
  if (!sec) return { ok: false, error: 'Empieza otra vez: no hay ninguna configuración a medias' };
  if (!totpValido_(codigo, sec)) return { ok: false, error: 'Ese código no es correcto. Cópialo del autenticador recién añadido.' };
  p.setProperties({ totp_secreto: sec, totp_activo: '1',
                    totp_ultimo: String(Math.floor(Date.now() / 1000 / 30)) });
  p.deleteProperty('totp_pendiente');
  registrar_('Doble factor activado', '', texto_(info, 200));
  avisar_('Verificación en dos pasos activada', ['Se ha activado la verificación en dos pasos en tu app de finanzas.',
    'A partir de ahora, al entrar te pedirá también el código de 6 dígitos de tu autenticador.']);
  return { ok: true, d: leerTodo_() };
}

/** Desactivar pide la contraseña Y el código actual. */
function desactivarDosPasos(token, password, codigo, info) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  if (!passwordCorrecta_(String(password || ''))) return { ok: false, error: 'Contraseña incorrecta' };
  if (!totpValido_(codigo)) return { ok: false, error: 'El código de 6 dígitos no es correcto' };
  var p = PropertiesService.getScriptProperties();
  ['totp_activo', 'totp_secreto', 'totp_pendiente', 'totp_ultimo'].forEach(function (k) { p.deleteProperty(k); });
  registrar_('Doble factor DESACTIVADO', '', texto_(info, 200));
  avisar_('Verificación en dos pasos DESACTIVADA', ['Se ha desactivado la verificación en dos pasos de tu app de finanzas.',
    'Tu cuenta queda protegida solo con la contraseña.']);
  return { ok: true, d: leerTodo_() };
}

/* ─────────────────────────────────────────────────────────
   7. DISPOSITIVOS DE CONFIANZA (Face ID / Touch ID)
   Tras entrar del todo una vez, el dispositivo guarda una clave
   larga. Face ID solo destapa esa clave en el propio móvil: la
   seguridad de verdad la dan la contraseña y el código.
   ───────────────────────────────────────────────────────── */
function dispositivos_() {
  try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('dispositivos') || '[]'); }
  catch (e) { return []; }
}
function guardarDispositivos_(l) {
  PropertiesService.getScriptProperties().setProperty('dispositivos', JSON.stringify(l));
}

function registrarDispositivo(token, nombre) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  var clave = Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid();
  var sal = Utilities.getUuid(), gen = generacion_();
  nombre = texto_(nombre || 'Dispositivo', 40);
  var l = dispositivos_().filter(function (d) { return d.gen === gen; });
  l.push({ id: Utilities.getUuid().slice(0, 8), nombre: nombre, sal: sal, hash: hash_(clave, sal),
           creado: new Date().toISOString(), gen: gen });
  if (l.length > 10) l = l.slice(-10);
  guardarDispositivos_(l);
  registrar_('Face ID activado', nombre, nombre);
  avisar_('Nuevo dispositivo con Face ID', ['Se ha autorizado un dispositivo para entrar con Face ID / Touch ID:', '', '   ' + nombre,
    '', 'Puedes revocarlo desde la app: ⋯ → Seguridad → Dispositivos autorizados.']);
  return { ok: true, clave: clave, dias: DISPOSITIVO_DIAS };
}

/** Funciona también durante un bloqueo por contraseñas fallidas: las claves de
 *  dispositivo son imposibles de adivinar, así que un atacante no puede usarlo
 *  para dejarte fuera. */
function entrarConDispositivo(clave, info, codigo) {
  if (typeof clave !== 'string' || clave.length < 60 || clave.length > 200) { Utilities.sleep(600); return { ok: false, error: 'Este dispositivo ya no está autorizado. Entra con tu contraseña.' }; }
  var gen = generacion_(), l = dispositivos_(), hoy = Date.now(), encontrado = null;
  l.forEach(function (d) {
    if (d.gen !== gen || !d.sal) return;
    if ((hoy - new Date(d.creado).getTime()) / 86400000 > DISPOSITIVO_DIAS) return;
    if (iguales_(hash_(clave, d.sal), d.hash)) encontrado = d;
  });
  if (!encontrado) { Utilities.sleep(600); return { ok: false, error: 'Este dispositivo ya no está autorizado. Entra con tu contraseña.' }; }
  // Con el doble factor activo, Face ID tampoco basta: también hace falta el código de 6 dígitos.
  if (dosPasosActivo_()) {
    var c = CacheService.getScriptCache();
    if (c.get('bloqueo')) return { ok: false, error: 'Demasiados intentos fallidos. Espera ' + BLOQUEO_MIN + ' minutos.' };
    if (!codigo) return { ok: false, pedirCodigo: true, dispositivo: true };
    if (!totpValido_(codigo)) {
      contarFallo_(c, 'código de 6 dígitos (Face ID)', texto_(info, 200));
      return { ok: false, pedirCodigo: true, dispositivo: true, error: 'Ese código no es correcto o ya se ha usado' };
    }
    c.remove('fallos');
  }
  encontrado.ultimo = new Date().toISOString();
  guardarDispositivos_(l);
  registrar_('Entrada con Face ID', encontrado.nombre + (dosPasosActivo_() ? ' + código' : ''), texto_(info, 200));
  return { ok: true, token: nuevaSesion_(), minutos: SESION_MIN };
}

function listarDispositivos(token) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  var gen = generacion_();
  return { ok: true, lista: dispositivos_().filter(function (d) { return d.gen === gen; })
    .map(function (d) { return { id: d.id, nombre: d.nombre, creado: d.creado, ultimo: d.ultimo || '' }; }) };
}

function revocarDispositivo(token, id) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  var quitado = null;
  guardarDispositivos_(dispositivos_().filter(function (d) { if (d.id === id) { quitado = d; return false; } return true; }));
  if (quitado) registrar_('Dispositivo revocado', quitado.nombre, '');
  return listarDispositivos(token);
}

function estadoSeguridad(token) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  var gen = generacion_();
  return { ok: true, dosPasos: dosPasosActivo_(), correo: correoAvisos_(),
           dispositivos: dispositivos_().filter(function (d) { return d.gen === gen; }).length };
}

/* ─────────────────────────────────────────────────────────
   8. CERRAR TODO Y CAMBIAR LA CONTRASEÑA
   ───────────────────────────────────────────────────────── */
function cerrarTodosLosDispositivos(token, info) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  var p = PropertiesService.getScriptProperties();
  p.setProperty('generacion', String(Date.now()));
  p.deleteProperty('dispositivos');
  registrar_('Sesión cerrada en todos los dispositivos', 'Face ID revocado en todos', texto_(info, 200));
  avisar_('Sesión cerrada en todos los dispositivos', ['Se han cerrado todas las sesiones abiertas de tu app de finanzas',
    'y se ha revocado Face ID en todos los dispositivos.']);
  return { ok: true };
}

/** Cambia la contraseña. Pide la actual y, si hay doble factor, el código.
 *  Cierra todas las demás sesiones, revoca Face ID y te avisa por Gmail.
 *  Devuelve una sesión nueva para que sigas dentro en este dispositivo. */
function cambiarPassword(token, actual, nueva, codigo, info) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  info = texto_(info, 200);
  var p = PropertiesService.getScriptProperties(), c = CacheService.getScriptCache();
  if (c.get('bloqueo')) return { ok: false, error: 'Acceso bloqueado temporalmente. Espera ' + BLOQUEO_MIN + ' minutos.' };
  if (!passwordCorrecta_(String(actual || ''))) {
    contarFallo_(c, 'contraseña actual al cambiarla', info);
    return { ok: false, error: 'La contraseña actual no es correcta' };
  }
  nueva = String(nueva || '');
  var fallo = passwordDebil_(nueva, p.getProperty('usuario'));
  if (fallo) return { ok: false, error: fallo };
  if (passwordCorrecta_(nueva)) return { ok: false, error: 'La nueva contraseña tiene que ser distinta de la actual' };
  if (dosPasosActivo_() && !totpValido_(codigo)) return { ok: false, pedirCodigo: true, error: 'El código de 6 dígitos no es correcto' };

  guardarPassword_(nueva);
  p.setProperty('generacion', String(Date.now()));   // cierra el resto de sesiones
  p.deleteProperty('dispositivos');                  // y revoca Face ID
  borrarAccesoAntiguo_();
  c.remove('fallos');
  registrar_('Contraseña cambiada', 'sesiones cerradas y Face ID revocado en todos los dispositivos', info);
  avisar_('Tu contraseña se ha cambiado', [
    'Se ha cambiado la contraseña de tu app de finanzas.',
    '',
    'Por seguridad, se han cerrado las sesiones del resto de dispositivos y se ha',
    'revocado Face ID en todos. Vuelve a activarlo desde ⋯ → Seguridad si lo usas.',
    '',
    'Dispositivo desde el que se cambió: ' + (info || 'no indicado')]);
  return { ok: true, token: nuevaSesion_(), minutos: SESION_MIN };
}

/** Texto limpio: sin saltos raros y con longitud máxima. */
function texto_(v, max) {
  return String(v === null || v === undefined ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max || 200);
}

/* ─────────────────────────────────────────────────────────
   3. SERVIR LA APP
   ───────────────────────────────────────────────────────── */
function doGet(e) {
  // La app instalable (PWA) llama aquí con ?api=1 solo para comprobar la conexión.
  if (e && e.parameter && e.parameter.api) {
    return json_({ ok: true, version: 8, configurado: accesoConfigurado_() });
  }
  return HtmlService.createTemplateFromFile('App').evaluate()
    .setTitle('Mis Finanzas')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover')
    .addMetaTag('apple-mobile-web-app-capable', 'yes')
    .addMetaTag('apple-mobile-web-app-status-bar-style', 'black-translucent')
    .addMetaTag('mobile-web-app-capable', 'yes')
    .addMetaTag('theme-color', '#0b1220')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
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
    cobrarRecibo: cobrarRecibo,
    aportarCasa: aportarCasa,
    avisosActivar: avisosActivar,
    avisosProbar: avisosProbar,
    guardarWidget: guardarWidget,
    guardarPresupuesto: guardarPresupuesto,
    crearCategoria: crearCategoria,
    guardarSaldo: guardarSaldo,
    guardarColchon: guardarColchon,
    guardarFijoCasa: guardarFijoCasa,
    interpretar: interpretar,
    apuntar: apuntar,
    reponerDeuda: reponerDeuda,
    guardarCuadro: guardarCuadro,
    terminarCuadros: terminarCuadros,
    borrarCuadro: borrarCuadro,
    editarMovimiento: editarMovimiento,
    borrarMovimiento: borrarMovimiento,
    editarCasa: editarCasa,
    borrarCasa: borrarCasa,
    crearClaveAtajo: crearClaveAtajo,
    listarAtajos: listarAtajos,
    revocarAtajo: revocarAtajo,
    atajoTexto: atajoTexto,
    atajoConfirmar: atajoConfirmar,
    atajoVoz: atajoVoz,
    atajoPago: atajoPago,
    walletQuitar: walletQuitar,
    cambiarPeriodo: cambiarPeriodo,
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
    cerrarTodosLosDispositivos: cerrarTodosLosDispositivos,
    agente: agente,
    agenteConfirmar: agenteConfirmar,
    agenteEstado: agenteEstado,
    editarTraspaso: editarTraspaso,
    borrarTraspaso: borrarTraspaso,
    haCambiado: haCambiado,
    atajoEditar: atajoEditar,
    atajoOpciones: atajoOpciones,
    atajoWidget: atajoWidget
  };
}

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) return json_({ ok: false, error: 'Petición vacía' });
    if (e.postData.contents.length > 200000) return json_({ ok: false, error: 'Petición demasiado grande' });
    var b = JSON.parse(e.postData.contents);
    var fns = apiFunciones_();
    if (typeof b.fn !== 'string' || !Object.prototype.hasOwnProperty.call(fns, b.fn)) return json_({ ok: false, error: 'Acción no permitida' });
    var args = Array.isArray(b.args) ? b.args.slice(0, 6) : [];
    // Formato sencillo para Siri / Atajos: {"fn":"atajoTexto","clave":"…","texto":"…"}
    var plano = !args.length && /^(atajoTexto|atajoConfirmar|atajoVoz|atajoEditar|atajoOpciones|atajoWidget)$/.test(b.fn);   // atajo «Apuntar»: responde con texto para enseñarlo tal cual
    if (b.fn === 'atajoVoz' && !args.length) { args = [b.clave, b.texto]; b.voz = true; }
    if (b.fn === 'atajoTexto' && !args.length) args = [b.clave, b.texto];
    if (b.fn === 'atajoConfirmar' && !args.length) args = [b.clave, b.id, b.rapido === true || b.rapido === 'si'];
    if (b.fn === 'atajoEditar' && !args.length) args = [b.clave, b.id, b.campo, b.valor, b.n];
    if (b.fn === 'atajoOpciones' && !args.length) args = [b.clave, b.campo, b.n];
    if (b.fn === 'atajoWidget' && !args.length) args = [b.clave];
    var pagoAtajo = b.fn === 'atajoPago' && !args.length;           // pago del Wallet: el atajo solo enseña el texto
    if (plano && b.formato !== 'json') {
      var rt = fns[b.fn].apply(null, args);
      // voz = true (o "si"): frases para «Leer texto» del atajo, sin emojis ni símbolos
      var conVoz = b.voz === true || /^(si|sí|true|1)$/i.test(String(b.voz || ''));
      return ContentService.createTextOutput(String((rt && (conVoz && rt.voz || (b.menu && rt.menu) || rt.texto)) || 'No se ha podido completar.'));
    }
    if (pagoAtajo) args = [b.clave, { importe: b.importe, comercio: b.comercio, tarjeta: b.tarjeta, nombre: b.nombre, prueba: b.prueba }];
    var r = fns[b.fn].apply(null, args);
    if (pagoAtajo) return ContentService.createTextOutput(String((r && r.texto) || 'No se ha podido apuntar.'));
    return json_(r === undefined ? { ok: true } : r);
  } catch (err) {
    console.error('doPost: ' + (err && err.stack || err));
    return json_({ ok: false, error: 'No se ha podido completar. Inténtalo de nuevo.' });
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
    var d = leerTodo_();
    guardarHistorico_(d);           // valor de inversiones y vivienda, para la evolución del patrimonio
    escribirSaldosHoy_(d);          // SALDOS!J: el saldo de hoy según tus apuntes, para verlo también en la hoja
    guardarContexto_(d);            // el atajo y el asistente sin IA quedan listos y rápidos
    recalcularWidget_(d);           // y el widget del iPhone con las cifras exactas, aunque la app sea una versión antigua
    return { ok: true, d: d };
  } finally { try { lock.releaseLock(); } catch (e) {} }
}

/* Velocidad: leer la hoja entera cuesta. Cuando una función llama a otras que también devolverían
   los datos (apuntar, agente, Siri), solo se leen una vez, al final. */
var ANIDADO_ = 0;
function datosFinal_() { return ANIDADO_ > 0 ? null : leerTodo_(); }
function anidado_(fn) { ANIDADO_++; try { return fn(); } finally { ANIDADO_--; } }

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
    saldos.push({ n: txt_(r[0]), ent: txt_(r[1]), uso: txt_(r[2]), imp: num_(r[3]),
                  fecha: iso_(r[4]), conjunta: txt_(r[5]).toUpperCase() === 'SI', app: iso_(r[6]),
                  banco: txt_(r[7]) === '' ? null : num_(r[7]), fBanco: txt_(r[8]) });
  });

  var movs = [];
  datos_('MOVIMIENTOS').forEach(function (r, i) {
    var f = iso_(r[0]); if (!f) return;
    movs.push({ fila: i + 2, f: f, amb: txt_(r[4]), tipo: txt_(r[5]), cat: txt_(r[6]),
                cta: txt_(r[7]), imp: Math.round(num_(r[8]) * 100) / 100, per: txt_(r[9]), nota: txt_(r[10]), de: txt_(r[11]) });
  });
  movs.sort(function (a, b) { return a.f < b.f ? 1 : a.f > b.f ? -1 : 0; });

  var periodos = [];
  datos_('CONFIG').forEach(function (r) {
    var ini = iso_(r[3]), fin = iso_(r[4]);
    if (!ini || !fin || !txt_(r[0])) return;
    periodos.push({ anio: num_(r[0]), mes: num_(r[1]), nombre: txt_(r[2]), ini: ini, fin: fin });
  });
  periodos.sort(function (a, b) { return a.ini < b.ini ? -1 : 1; });
  if (periodos.length && asegurarPeriodos_(periodos)) return leerTodo_();

  var casaL = leerCasa_(), trasL = leerTraspasos_();
  var hoyIso = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  if (saldosCalcOn_(aj)) aplicarCalculo_(saldos, efectosDe_(movs, casaL.registro, trasL), (periodos.filter(function (p) { return hoyIso >= p.ini && hoyIso <= p.fin; })[0] || {}).ini);

  return {
    ajustes: aj, cats: cats, saldos: saldos, movs: movs, periodos: periodos,
    deudasAhorro: leerDeudasAhorro_(),
    prestamos: leerPrestamos_(),
    terminados: terminadosFijos_(aj),
    traspasos: trasL,
    cuentas: listaCol_('LISTAS', 4),
    ambitos: listaCol_('LISTAS', 5),
    personas: listaCol_('LISTAS', 6),
    casa: casaL,
    patrimonio: leerPatrimonio_(),
    hist: leerHistorico_(),
    bancos: agruparBancos_(saldos),
    agenteClave: agenteClave_(aj),
    walletPend: walletPend_(),
    avisoClave: avisoClave_().pub,
    editado: parseInt(PropertiesService.getScriptProperties().getProperty('ult_edicion_hoja') || '0', 10),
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
    var b = s.ent || 'Otros';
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
    h.getRange(CASA_FILA_REG, 2, ult - CASA_FILA_REG + 1, 9).getValues().forEach(function (r, i) {
      var f = iso_(r[0]); if (!f) return;
      reg.push({ fila: CASA_FILA_REG + i, f: f, concepto: txt_(r[1]), cat: txt_(r[2]), tipo: txt_(r[3]),
                 imp: Math.round(num_(r[4]) * 100) / 100, cta: txt_(r[5]), quien: txt_(r[7]).replace('Raul', 'Raúl'), fijo: txt_(r[6]), ap: mesParte_(r[8]) });   // H: a qué gasto fijo va, si el concepto no lo dice   // al céntimo, como el banco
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
/** Lo que has sacado de tus ahorros y tienes que reponer (pestaña DEUDAS AHORRO). */
var HOJA_DEUDAS = 'DEUDAS AHORRO';
/** Mantiene DEUDAS AHORRO al día con los apuntes. antes/despues = {tipo, cat, cta, imp, nota} o null (nuevo / borrado).
 *  · Gasto del Fondo de Emergencia o de tu ahorro = deuda nueva por devolver; si lo corriges o borras, la deuda también.
 *    (Las huchas con destino propio, como el seguro del coche o los muebles, se gastan sin devolverlas.)
 *  · «Repone: X» corregido o borrado = se corrige lo devuelto de X (al crearlo ya lo suma reponerDeuda). */
function deudaPorApunte_(antes, despues) {
  var h = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(HOJA_DEUDAS); if (!h) return;
  var saca = function (m) { return !!m && m.tipo === 'Gasto' && /fondo emergencia|ahorro ing|ahorro trade/.test(norm_(m.cat)); };
  var nombre = function (m) { return texto_(m.nota, 80) || 'Sacado de ' + limpiaNombre_(m.cat); };
  var filas = h.getLastRow() < 2 ? [] : h.getRange(2, 1, h.getLastRow() - 1, 9).getValues();
  var buscar = function (n, imp) { for (var i = filas.length - 1; i >= 0; i--) if (txt_(filas[i][0]) === txt_(n) && (imp === undefined || Math.abs(num_(filas[i][2]) - imp) < 0.005)) return i; return -1; };
  var repone = function (m) { var x = m && m.tipo === 'Devolución' && String(m.nota || '').match(/^Repone: (.+?)( · (?:presupuesto|pagado por) .+)?$/); return x ? x[1] : ''; };
  if (antes) [[antes, -1], [despues, 1]].forEach(function (q) {
    var n = repone(q[0]), i = n ? buscar(n) : -1; if (i < 0) return;
    filas[i][4] = Math.max(0, r2_(num_(filas[i][4]) + q[1] * q[0].imp)); h.getRange(i + 2, 5).setValue(filas[i][4]);
  });
  var k = saca(antes) ? buscar(nombre(antes), antes.imp) : -1;
  if (saca(despues)) {
    if (k >= 0) h.getRange(k + 2, 1, 1, 3).setValues([[celda_(nombre(despues), 80), txt_(despues.cta), despues.imp]]);
    else if (!saca(antes)) {
      var f = h.getLastRow() + 1;
      h.getRange(f, 1, 1, 9).setValues([[celda_(nombre(despues), 80), txt_(despues.cta), despues.imp, 0, 0, '=C' + f + '-E' + f, 'Se creó sola al apuntar el gasto', '', '']]);
      h.getRange(f, 3, 1, 4).setNumberFormat('#,##0.00" €"');
      var rep = repartoTexto_(despues.reparto, despues.imp); olvidarContexto_();
      if (prepararDeudas_(h)) { h.getRange(f, 10, 1, 3).setNumberFormat('@'); h.getRange(f, 10, 1, 3).setValues([['', rep, despues.f || '']]); h.getRange(f, 4).setValue(repartoLeer_(rep).Paula || 0); }
    }
  } else if (k >= 0 && num_(filas[k][4]) < 0.005) h.deleteRow(k + 2);
}
function leerDeudasAhorro_() {
  var h = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(HOJA_DEUDAS);
  if (!h || h.getLastRow() < 2) return [];
  return h.getRange(2, 1, h.getLastRow() - 1, Math.min(12, h.getMaxColumns())).getValues().map(function (r, i) {
    var otros = repartoLeer_(r[10]); if (!Object.keys(otros).length && num_(r[3]) > 0) otros = { Paula: num_(r[3]) };
    return { fila: i + 2, n: txt_(r[0]), cta: txt_(r[1]), imp: num_(r[2]), paula: otros.Paula || 0, otros: otros, devuelto: num_(r[4]),
             nota: txt_(r[6]), fdev: r[7] instanceof Date ? iso_(r[7]) : txt_(r[7]), pres: txt_(r[8]), fin: iso_(r[9]), ini: iso_(r[11]) };
  }).filter(function (x) { return x.n && x.imp > 0; });
}

/** Repones (todo o parte de) una deuda con tu ahorro: suma lo devuelto en la
 *  pestaña DEUDAS AHORRO y apunta la Devolución en MOVIMIENTOS. */
/** La nota de una devolución enlazada a una deuda. */
/** paula: true (Paula) o el nombre de quien pone el dinero. */
function quienPaga_(v) { return v === true ? 'Paula' : typeof v === 'string' ? nombreCuadro_(v, 30) : ''; }
function notaDeuda_(q, paula) { return 'Repone: ' + txt_(q.n) + (quienPaga_(paula) ? ' · pagado por ' + quienPaga_(paula) : q.pres ? ' · presupuesto ' + q.pres : ''); }
function reponerDeuda(token, fila, importe, paula) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  olvidarContexto_();
  fila = Math.floor(Number(fila));
  var imp = importe_(importe);
  if (!imp) return { ok: false, error: 'Importe no válido' };
  var h = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(HOJA_DEUDAS);
  if (!h || fila < 2 || fila > h.getLastRow()) return { ok: false, error: 'Esa deuda no existe' };
  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (e) { return { ok: false, error: 'La hoja está ocupada, prueba otra vez' }; }
  var r, pend;
  try {
    r = h.getRange(fila, 1, 1, 9).getValues()[0];
    pend = Math.round((num_(r[2]) - num_(r[4])) * 100) / 100;
    if (!txt_(r[0]) || pend <= 0.005) return { ok: false, error: 'Esa deuda ya está devuelta' };
    if (h.getMaxColumns() >= 10 && txt_(h.getRange(fila, 10).getValue())) return { ok: false, error: 'Ese pendiente está terminado. Reábrelo para seguir reponiendo.' };
    if (imp > pend + 0.005) return { ok: false, error: 'Solo quedan ' + eur_(pend) + ' por devolver' };
    h.getRange(fila, 5).setValue(Math.round((num_(r[4]) + imp) * 100) / 100);
    h.getRange(fila, 8).setValue(new Date()).setNumberFormat('dd/mm/yyyy');
  } finally { try { lock.releaseLock(); } catch (e) {} }
  var cats = columna_('PRESUPUESTOS', 1), cat = cats.filter(function (c) { return /fondo emergencia/i.test(c); })[0] || 'Fondo Emergencia';
  // Columna I «Lo paga el presupuesto de»: si tiene una categoría, la devolución gasta ese presupuesto del mes
  // (p. ej. un regalo que se repone con Regalo Navidad); si está vacía, sale de tu ocio como siempre.
  var pres = txt_(r[8]); if (pres && cats.indexOf(pres) < 0) pres = '';
  var rm = guardarMovimientos(token, [{ f: Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'), tipo: 'Devolución', cat: cat,
                                        cta: txt_(r[1]) || 'Trade Republic', imp: imp, per: 'Raúl',
                                        nota: notaDeuda_({ n: r[0], pres: pres }, paula) }]);
  registrar_('Deuda con el ahorro repuesta', txt_(r[0]) + ' · ' + eur_(imp), '');
  return rm.ok ? rm : { ok: false, error: 'Se ha marcado como devuelto, pero no se ha podido apuntar el movimiento: ' + rm.error };
}

/* ═══ CUADROS: pendientes de reponer y préstamos propios ═══
   · Pendiente de reponer = fila de DEUDAS AHORRO. J: terminado el · K: reparto («Paula=60;Luis=20») · L: sacado el.
   · Préstamo = fila de PRESTAMOS. Lo prestado y lo devuelto NO se guardan: salen de los movimientos cuya nota es
     «Préstamo: <nombre>», así que corregir o borrar un apunte lo recalcula solo. D y E son solo lo anterior a la app.
   · Los que lleva la app (préstamo del piso, hipoteca, coche…) guardan su fin en AJUSTES cuadros_terminados.
   Terminar un cuadro no borra nada: guarda la fecha. */
var HOJA_PRESTAMOS = 'PRESTAMOS', CAT_PRESTAMOS = 'Préstamos 🤝', CUADROS_FIJOS_ = ['piso', 'cuentas', 'hipoteca', 'coche'];
var CAB_PRESTAMOS_ = ['Nombre', 'Sentido (Me deben / Debo)', 'Quién', 'Prestado antes de la app', 'Devuelto antes de la app', 'Cuota al mes', 'Cuenta', 'Desde', 'Lo paga el presupuesto de', 'Nota', 'Terminado el'];
function nombreCuadro_(s, max) { return texto_(s, max || 60).replace(/[·=;<>"\\]/g, ' ').replace(/^[+\-@']+/, '').replace(/\s+/g, ' ').trim(); }
function claveCuadro_(s) { return norm_(s).replace(/[^a-z0-9]+/g, ' ').trim(); }
/** «Paula=60;Luis=20,5» → {Paula: 60, Luis: 20.5} */
function repartoLeer_(t) {
  var o = {}; txt_(t).split(';').forEach(function (x) { var p = x.split('='), n = nombreCuadro_(p[0], 30), v = num_(p[1]); if (n && v > 0) o[n] = r2_(v); }); return o;
}
/** Valida el reparto con otras personas (máx. 8 y nunca más que el total). null = no vale. */
function repartoTexto_(o, total) {
  if (!o || typeof o !== 'object') return '';
  var s = 0, L = Object.keys(o).slice(0, 8).map(function (k) { var n = nombreCuadro_(k, 30), v = importe_(o[k]); if (!n || !v) return ''; s += v; return n + '=' + String(v).replace('.', ','); }).filter(String);
  return s > total + 0.005 ? null : L.join(';');
}
function prepararDeudas_(h) {
  try {
    var falta = 12 - h.getMaxColumns(); if (falta > 0) h.insertColumnsAfter(h.getMaxColumns(), falta);
    if (!txt_(h.getRange(1, 12).getValue())) h.getRange(1, 10, 1, 3).setValues([['Terminado el', 'Reparto con otros', 'Sacado el']]);
    return true;
  } catch (e) { console.error('prepararDeudas_: ' + e.message); return false; }
}
function hojaPrestamos_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), h = ss.getSheetByName(HOJA_PRESTAMOS);
  if (!h) { h = ss.insertSheet(HOJA_PRESTAMOS); h.getRange(1, 1, 1, CAB_PRESTAMOS_.length).setValues([CAB_PRESTAMOS_]).setFontWeight('bold'); h.setFrozenRows(1); }
  return h;
}
function leerPrestamos_() {
  var h = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(HOJA_PRESTAMOS);
  if (!h || h.getLastRow() < 2) return [];
  return h.getRange(2, 1, h.getLastRow() - 1, 11).getValues().map(function (r, i) {
    return { fila: i + 2, n: txt_(r[0]), debo: /^debo/i.test(txt_(r[1])), quien: txt_(r[2]), base: num_(r[3]), ya: num_(r[4]), cuota: num_(r[5]),
             cta: txt_(r[6]), ini: iso_(r[7]), pres: txt_(r[8]), nota: txt_(r[9]), fin: iso_(r[10]) };
  }).filter(function (x) { return x.n; });
}
function terminadosFijos_(aj) {
  var o = {}; txt_(aj.cuadros_terminados).split(';').forEach(function (x) { var p = x.split('='); if (CUADROS_FIJOS_.indexOf(p[0]) >= 0 && /^\d{4}-\d{2}-\d{2}$/.test(p[1])) o[p[0]] = p[1]; }); return o;
}
/** La categoría de los préstamos (no toca el presupuesto del mes). La crea la primera vez. */
function catPrestamos_() {
  if (columna_('PRESUPUESTOS', 1).indexOf(CAT_PRESTAMOS) >= 0) return;
  hoja_('PRESUPUESTOS').appendRow([CAT_PRESTAMOS, 'Préstamo', 'traspaso', 0, 'SI']);
  hoja_('LISTAS').appendRow(['', CAT_PRESTAMOS, 'Préstamo']);
}
function filaPrestamo_(h, x) {
  h.getRange(x.fila, 8).setNumberFormat('@'); h.getRange(x.fila, 11).setNumberFormat('@');
  h.getRange(x.fila, 1, 1, 11).setValues([[celda_(x.n, 60), x.debo ? 'Debo' : 'Me deben', celda_(x.quien, 40), x.base || 0, x.ya || 0, x.cuota || 0, x.cta || '', x.ini || '', x.pres || '', celda_(x.nota, 200), x.fin || '']]);
}
/** Un apunte «Préstamo: X» en la categoría de préstamos sin cuadro todavía: se crea solo (Gasto = te deben, Ingreso = debes). */
function prestamoPorApunte_(m) {
  var n = m.cat === CAT_PRESTAMOS && String(m.nota || '').match(/^Préstamo: ([^·]+)/); if (!n) return;
  var k = claveCuadro_(n[1]), h = hojaPrestamos_();
  if (!k || leerPrestamos_().some(function (x) { return claveCuadro_(x.n) === k; })) return;
  olvidarContexto_();
  filaPrestamo_(h, { fila: h.getLastRow() + 1, n: nombreCuadro_(n[1]), debo: m.tipo === 'Ingreso', quien: nombreCuadro_(n[1], 40), cta: m.cta, ini: m.f, nota: 'Se creó solo al apuntarlo' });
}
/** Cambia el nombre en las notas de los apuntes enlazados. */
function renombrarEnlaces_(pre, viejo, nuevo) {
  var h = hoja_('MOVIMIENTOS'), n = h.getLastRow() - 1; if (n < 1) return;
  var v = h.getRange(2, 6, n, 6).getValues(), a = pre + viejo;
  v.forEach(function (r, i) { var s = String(r[5]); if (!pre && !(r[0] === 'Gasto' && /fondo emergencia|ahorro/i.test(r[1]))) return; if (s === a || s.indexOf(a + ' · ') === 0) h.getRange(i + 2, 11).setValue(pre + nuevo + s.slice(a.length)); });
}
function enlazados_(pre, n) {
  var h = hoja_('MOVIMIENTOS'), u = h.getLastRow() - 1, a = pre + n; if (u < 1) return 0;
  return h.getRange(2, 11, u, 1).getValues().filter(function (r) { var s = String(r[0]); return s === a || s.indexOf(a + ' · ') === 0; }).length;
}
/** Crea o corrige un cuadro. q.clase 'd' (pendiente de reponer) o 'p' (préstamo); q.fila 0 = nuevo; q.antes = nombre que tenía.
 *  q.mueve (solo al crear): 'no' = ya está apuntado o es de antes · 'gasto' = el dinero sale ahora · una cuenta = sale de la hucha hacia ella. */
function guardarCuadro(token, q) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  q = q || {}; olvidarContexto_();
  var d = q.clase === 'd', n = nombreCuadro_(q.n), imp = importe_(q.imp), fila = Math.floor(Number(q.fila) || 0), f = fechaValida_(q.ini) ? String(q.ini) : '';
  if (!d && q.clase !== 'p') return { ok: false, error: 'Tipo no válido' };
  if (claveCuadro_(n).length < 2) return { ok: false, error: 'Ponle un nombre' };
  if (!f) return { ok: false, error: 'Fecha no válida' };
  var ctas = columna_('SALDOS', 1), cats = columna_('PRESUPUESTOS', 1), cta = txt_(q.cta), pres = txt_(q.pres), mueve = txt_(q.mueve) || 'no';
  if (ctas.indexOf(cta) < 0) return { ok: false, error: 'Elige una cuenta de la lista' };
  if (pres && cats.indexOf(pres) < 0) return { ok: false, error: 'Ese presupuesto no existe' };
  if (mueve !== 'no' && mueve !== 'gasto' && (ctas.indexOf(mueve) < 0 || mueve === cta || !d)) return { ok: false, error: 'Elige a dónde fue el dinero' };
  var L = d ? leerDeudasAhorro_() : leerPrestamos_(), x = fila ? L.filter(function (y) { return y.fila === fila && y.n === txt_(q.antes); })[0] : null;
  if (fila && !x) return { ok: false, error: 'La hoja ha cambiado. Recarga los datos y vuelve a intentarlo.' };
  if (L.some(function (y) { return y !== x && claveCuadro_(y.n) === claveCuadro_(n); })) return { ok: false, error: 'Ya hay uno que se llama «' + n + '». Ponle otro nombre para no mezclarlos.' };
  var cuota = importe_(q.cuota) || 0, rep = '', lock = LockService.getScriptLock(), h;
  if (d) {
    if (!imp) return { ok: false, error: 'Escribe cuánto has sacado' };
    rep = repartoTexto_(q.otros, imp); if (rep === null) return { ok: false, error: 'Lo que ponen los demás suma más que el total' };
    if (x && imp < x.devuelto - 0.005) return { ok: false, error: 'Ya has repuesto ' + eur_(x.devuelto) + ': no puede ser menos' };
    h = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(HOJA_DEUDAS); if (!h || !prepararDeudas_(h)) return { ok: false, error: 'No encuentro la hoja DEUDAS AHORRO' };
  } else {
    if (!txt_(q.quien)) return { ok: false, error: 'Escribe de quién es el préstamo' };
    if (!x && !imp) return { ok: false, error: 'Escribe el importe' };
    catPrestamos_(); h = hojaPrestamos_();
  }
  if (!x && mueve !== 'no') {                                 // el movimiento crea el cuadro y mueve los saldos
    var catF = cats.filter(function (y) { return /fondo emergencia/i.test(y); })[0] || 'Fondo Emergencia';
    var r = anidado_(function () { return guardarMovimientos_([d ? { f: f, tipo: 'Gasto', cat: catF, cta: cta, imp: imp, nota: n, de: mueve === 'gasto' ? '' : mueve, reparto: q.otros }
      : { f: f, tipo: q.debo === true ? 'Ingreso' : 'Gasto', cat: CAT_PRESTAMOS, cta: cta, imp: imp, nota: 'Préstamo: ' + n }], true); });
    if (!r.ok) return r;
    x = (d ? leerDeudasAhorro_() : leerPrestamos_()).filter(function (y) { return y.n === n; }).pop();
    if (!x) return { ok: false, error: 'El movimiento se ha guardado, pero no el cuadro. Recarga los datos.', d: leerTodo_() };
    imp = d ? imp : 0;
  }
  try { lock.waitLock(20000); } catch (e) { return { ok: false, error: 'La hoja está ocupada, prueba otra vez' }; }
  try {
    var nueva = !x; fila = x ? x.fila : h.getLastRow() + 1;
    if (d) {
      if (nueva) h.getRange(fila, 1, 1, 9).setValues([['', '', '', 0, 0, '=C' + fila + '-E' + fila, '', '', '']]);
      h.getRange(fila, 1, 1, 4).setValues([[celda_(n, 60), cta, imp, repartoLeer_(rep).Paula || 0]]);
      h.getRange(fila, 7).setValue(celda_(q.nota, 200)); h.getRange(fila, 9).setValue(pres);
      h.getRange(fila, 3, 1, 4).setNumberFormat('#,##0.00" €"'); h.getRange(fila, 10, 1, 3).setNumberFormat('@');
      h.getRange(fila, 11, 1, 2).setValues([[rep, f]]);
      if (x && x.n !== n) { renombrarEnlaces_('Repone: ', x.n, n); renombrarEnlaces_('', x.n, n); }
    } else {
      filaPrestamo_(h, { fila: fila, n: n, debo: x ? x.debo : q.debo === true, quien: nombreCuadro_(q.quien, 40), base: nueva ? imp : (x.base > 0 && imp ? imp : x.base),
                         ya: nueva ? Math.min(importe_(q.ya) || 0, imp) : x.ya, cuota: cuota, cta: cta, ini: f, pres: pres, nota: q.nota, fin: x ? x.fin : '' });
      if (x && x.n !== n) renombrarEnlaces_('Préstamo: ', x.n, n);
    }
    SpreadsheetApp.flush();
  } finally { try { lock.releaseLock(); } catch (e) {} }
  registrar_(nueva ? 'Cuadro creado' : 'Cuadro guardado', (d ? 'Reponer: ' : 'Préstamo: ') + n, '');
  var dd = leerTodo_(); guardarContexto_(dd); recalcularWidget_(dd);
  return { ok: true, d: dd };
}
/** Marca como terminados (con su fecha) o reabre (f vacía). lista = [{c: 'd'|'p'|'f', fila, n, f}] */
function terminarCuadros(token, lista) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  if (!Array.isArray(lista) || !lista.length || lista.length > 60) return { ok: false, error: 'Nada que marcar' };
  olvidarContexto_();
  var hoy = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'), D = leerDeudasAhorro_(), P = leerPrestamos_(), hacer = [];
  for (var i = 0; i < lista.length; i++) {
    var q = lista[i] || {}, f = txt_(q.f);
    if (f && (!fechaValida_(f) || f > hoy)) return { ok: false, error: 'La fecha no puede ser posterior a hoy' };
    if (q.c === 'f') { if (CUADROS_FIJOS_.indexOf(q.n) < 0) return { ok: false, error: 'Cuadro no válido' }; hacer.push({ c: 'f', n: q.n, f: f }); continue; }
    var x = (q.c === 'd' ? D : q.c === 'p' ? P : []).filter(function (y) { return y.fila === Number(q.fila) && y.n === txt_(q.n); })[0];
    if (!x) return { ok: false, error: 'La hoja ha cambiado. Recarga los datos y vuelve a intentarlo.' };
    hacer.push({ c: q.c, n: x.n, fila: x.fila, f: f });
  }
  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (e) { return { ok: false, error: 'La hoja está ocupada, prueba otra vez' }; }
  try {
    var hd = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(HOJA_DEUDAS), aj = mapaAjustes_(), T = terminadosFijos_({ cuadros_terminados: (aj.cuadros_terminados || {}).valor }), fijo = false;
    if (hacer.some(function (x) { return x.c === 'd'; }) && !prepararDeudas_(hd)) return { ok: false, error: 'No se ha podido preparar la hoja DEUDAS AHORRO' };
    hacer.forEach(function (x) {
      if (x.c === 'f') { fijo = true; if (x.f) T[x.n] = x.f; else delete T[x.n]; return; }
      var cel = (x.c === 'd' ? hd : hojaPrestamos_()).getRange(x.fila, x.c === 'd' ? 10 : 11); cel.setNumberFormat('@'); cel.setValue(x.f);
    });
    if (fijo) ponerAjuste_(aj, 'cuadros_terminados', Object.keys(T).map(function (k) { return k + '=' + T[k]; }).join(';'), 'Cuadros de la app marcados como terminados (los pone la app): nombre=fecha');
    SpreadsheetApp.flush();
  } finally { try { lock.releaseLock(); } catch (e) {} }
  registrar_('Cuadros terminados o reabiertos', hacer.map(function (x) { return x.n + (x.f ? ' ✓ ' + x.f : ' reabierto'); }).join(' · '), '');
  var d = leerTodo_(); guardarContexto_(d);
  return { ok: true, d: d };
}
/** Borra un cuadro creado por error. Con devoluciones apuntadas no se borra: se marca como terminado. */
function borrarCuadro(token, c, fila, n) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  olvidarContexto_(); n = txt_(n); fila = Math.floor(Number(fila));
  var d = c === 'd', x = (d ? leerDeudasAhorro_() : c === 'p' ? leerPrestamos_() : []).filter(function (y) { return y.fila === fila && y.n === n; })[0];
  if (!x) return { ok: false, error: 'La hoja ha cambiado. Recarga los datos y vuelve a intentarlo.' };
  var k = enlazados_(d ? 'Repone: ' : 'Préstamo: ', n);
  if (k || (d && x.devuelto > 0.005)) return { ok: false, error: 'Tiene ' + (k === 1 ? 'un movimiento apuntado' : (k || 'varios') + ' movimientos apuntados') + ': márcalo como terminado, o borra antes esos movimientos.' };
  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (e) { return { ok: false, error: 'La hoja está ocupada, prueba otra vez' }; }
  try { (d ? SpreadsheetApp.getActiveSpreadsheet().getSheetByName(HOJA_DEUDAS) : hojaPrestamos_()).deleteRow(fila); SpreadsheetApp.flush(); } finally { try { lock.releaseLock(); } catch (e) {} }
  registrar_('Cuadro borrado', n, '');
  var dd = leerTodo_(); guardarContexto_(dd);
  return { ok: true, d: dd };
}

/* Lenguaje natural: «le he prestado 200 a Luis», «Luis me ha devuelto 50», «mi padre me ha prestado 300»,
   «he devuelto 100 del préstamo de mi padre», «he sacado 120 de Trade para la lavadora, a medias con Luis». */
var DEVUELVE_RE_ = /\b(devuelt[oa]s?|devuelve|devolvio|devolvi|devuelvo|devolver|prestamo|cuota|me debia|me debe|le debia|le debo)\b/;
/** Quita «a medias con Luis (y Marta)» de una retirada del ahorro y devuelve con quién se reparte. */
function repartoDelTexto_(texto) {
  var m = String(texto).match(/,?\s*(?:y )?(?:es |va |vamos )?(?:a medias|a partes iguales|entre (?:los )?(?:dos|tres|cuatro)|repartid[oa]) con (?:mi |mis )?([a-záéíóúñ]+)((?:\s*,\s*[a-záéíóúñ]+)*)(?:\s+y\s+(?:mi )?([a-záéíóúñ]+))?/i);
  if (!m || !/\b(saco|sacado|saque|retiro|retirado|retire|cojo|cogido|tiro|tirado|uso|usado|use)\b/.test(norm_(texto))) return null;
  var L = [m[1]].concat((m[2] || '').split(',')).concat([m[3] || '']).map(function (s) { s = s.trim(); return s.charAt(0).toUpperCase() + s.slice(1); }).filter(String);
  return { texto: texto.replace(m[0], ' '), con: L };
}
function personaDelTexto_(texto, re) {
  var m = String(texto).match(re); if (!m) return '';
  var p = m[1].trim(); if (/^(la|el|los|las|una?|casa|cuenta|nomina|nómina|trade|ahorro|fondo|medias|plazos|devolver)$/i.test(p)) return '';
  return p.charAt(0).toUpperCase() + p.slice(1);
}
function enlazarPrestamos_(it, texto, d) {
  var cat = (d.cats || []).filter(function (c) { return c.n === CAT_PRESTAMOS; })[0], x = it.items[0];
  if (!cat || it.items.length !== 1 || x.libro !== 'personal' || x.deuda) return;
  var t = norm_(texto), A = d.ajustes || {}, cta = cuentaDelTexto_(t), piso = !(d.terminados || {}).piso && PRESTAMO_PAULA_RE_.test(t);
  var pon = function (tipo, c, nombre, cuenta, aviso) {
    x.tipo = tipo; x.cat = c; x.nota = 'Préstamo: ' + nombre; x.nx = 1; x.cta = cuenta; x.de = ''; x.confianza = 'alta'; x.avisos = aviso ? [aviso] : [];
  };
  // 1) ¿habla de un préstamo que ya existe?
  var mejor = null, pts = 0;
  (d.prestamos || []).forEach(function (q) {
    if (q.fin) return;
    var pal = function (s) { return norm_(s).split(' ').filter(function (w) { return w.length > 2 && VACIAS_.indexOf(w) < 0 && (' ' + t.replace(/[.,]/g, ' ') + ' ').indexOf(' ' + w + ' ') >= 0; }); };
    var per = pal(q.quien), n = per.length + pal(q.n).filter(function (w) { return per.indexOf(w) < 0; }).length * 2;
    if (n > pts && !(piso && n < 2)) { pts = n; mejor = q; }
  });
  var yo = /\b(he|hemos) (devuelto|pagado|pasado|hecho)\b|\b(devuelvo|devolvi|pago|pague)\b/.test(t), presta = /\bprestad[oa]\b|\bprest(o|e|a|an)\b|\b(le he|me ha|me han|le) (dejado|dejo)\b/.test(t);
  if (mejor && !presta && DEVUELVE_RE_.test(t)) {
    if (mejor.debo) return pon('Gasto', mejor.pres || A.ocio_categoria || x.cat, mejor.n, cta || mejor.cta || x.cta, 'Pago del préstamo «' + mejor.n + '»');
    if (!yo) return pon('Ingreso', CAT_PRESTAMOS, mejor.n, cta || mejor.cta || x.cta, 'Devolución del préstamo «' + mejor.n + '»');
    return;
  }
  if (!presta || piso) return;
  // 2) préstamo nuevo (o más dinero para uno que ya está)
  if (/\bme (ha|han) (prestado|dejado)\b|\bme (presta|prestan|presto|dejo|deja)\b/.test(t)) {
    var de = personaDelTexto_(texto, /(?:^|\b(?:mi|de|que|y)\s+)([A-Za-zÁÉÍÓÚÑáéíóúñ]+)\s+me\s+(?:ha|han|prest|dej)/i) || personaDelTexto_(texto, /(?:€|euros?|\d)\s+(?:de\s+)?(?:mi\s+)?([A-Za-zÁÉÍÓÚÑáéíóúñ]{3,})/i);
    if (mejor && mejor.debo) de = mejor.n;
    if (de) pon('Ingreso', CAT_PRESTAMOS, de, cta || A.nomina_cuenta || x.cta, 'Lo que te presta ' + de + ': queda en Ahorro › Préstamos');
    return;
  }
  if (PRESTAR_PAULA_RE_.test(t) && !(d.terminados || {}).piso) return;                // lo de Paula para la casa sigue igual
  var a = personaDelTexto_(texto, /\ba\s+(?:mi\s+)?([A-Za-zÁÉÍÓÚÑáéíóúñ]{3,})/i);
  if (mejor && !mejor.debo) a = mejor.n;
  if (a) pon('Gasto', CAT_PRESTAMOS, a, cta || A.nomina_cuenta || x.cta, 'Préstamo a ' + a + ': no gasta tu mes y queda en Ahorro › Préstamos');
}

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

/* HISTORICO: lo del patrimonio que no sale de los apuntes. Una fila solo cuando algo cambia.
   A fecha · B valor de las inversiones · C te deben (sin el préstamo del piso) · D valor de la vivienda · E otras deudas (sin coche ni hipoteca) */
function leerHistorico_() {
  var h = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('HISTORICO');
  if (!h || h.getLastRow() < 2) return [];
  return h.getRange(2, 1, h.getLastRow() - 1, 5).getValues().map(function (r) {
    return { f: iso_(r[0]), inv: num_(r[1]), deben: num_(r[2]), viv: num_(r[3]), otras: num_(r[4]) };
  }).filter(function (x) { return x.f; });
}
function guardarHistorico_(d) {
  try {
    var P = d.patrimonio, suma = function (L, f) { return r2_(L.reduce(function (s, x) { return s + f(x); }, 0)); };
    var v = [suma(P.inversiones, function (x) { return x.valor; }), suma(P.tedeben.slice(1), function (x) { return x.prestado - x.devuelto; }), P.vivienda.valor,
             suma(P.deudas.filter(function (x) { return !/coche/i.test(x.n); }), function (x) { return x.imp; })];
    var L = d.hist, u = L[L.length - 1];
    if (u && [u.inv, u.deben, u.viv, u.otras].every(function (x, i) { return Math.abs(x - v[i]) < 0.005; })) return;
    if (!v[0] && !v[2]) return;                                        // hoja a medio cargar: no se guarda un cero falso
    var libro = SpreadsheetApp.getActiveSpreadsheet(), h = libro.getSheetByName('HISTORICO');
    if (!h) { h = libro.insertSheet('HISTORICO'); h.getRange(1, 1, 1, 5).setValues([['Fecha', 'Inversiones (valor)', 'Te deben (sin el préstamo del piso)', 'Vivienda (valor)', 'Otras deudas']]); }
    var fila = u && u.f === d.hoy ? h.getLastRow() : h.getLastRow() + 1;   // varios cambios el mismo día: se queda el último
    h.getRange(fila, 1).setNumberFormat('@'); h.getRange(fila, 1, 1, 5).setValues([[d.hoy].concat(v)]);
    if (fila === L.length + 1 && u) L.pop();
    L.push({ f: d.hoy, inv: v[0], deben: v[1], viv: v[2], otras: v[3] });
  } catch (e) {}
}

/* ─────────────────────────────────────────────────────────
   6. ESCRIBIR
   ───────────────────────────────────────────────────────── */

/* ── Validación de todo lo que llega de fuera ───────────────
   Nada se escribe en la hoja sin pasar por aquí: tipos permitidos,
   categorías y cuentas que existen, importes razonables, fechas
   válidas y textos sin fórmulas escondidas. */
var MAX_IMPORTE = 1000000;
var TIPOS_PERSONAL = ['Ingreso', 'Gasto', 'Ahorro', 'Inversión', 'Devolución'];
var TIPOS_CASA = ['Ingreso', 'Gasto', 'Ahorro'];
var PERIODICIDADES = ['Mensual', 'Bimensual', 'Trimestral', 'Semestral', 'Anual'];

/** Texto seguro para una celda: limpio, con tope de longitud y sin que se
 *  pueda colar una fórmula (=, +, -, @ al principio). */
function celda_(v, max) {
  var s = texto_(v, max);
  return /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
}

function importe_(v, permitirNegativo) {
  var n = typeof v === 'number' ? v : num_(v);
  if (!isFinite(n)) return null;
  if (!permitirNegativo) n = Math.abs(n);
  if (Math.abs(n) > MAX_IMPORTE) return null;
  return Math.round(n * 100) / 100;
}

function fechaValida_(iso) {
  var m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  var y = +m[1], mo = +m[2], d = +m[3];
  if (y < 2000 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  var f = new Date(y, mo - 1, d, 12, 0, 0);
  return f.getMonth() === mo - 1 ? f : null;            // descarta 31 de febrero y similares
}

function columna_(hoja, col) {
  return datos_(hoja).map(function (r) { return txt_(r[col - 1]); }).filter(String);
}

function leerAjuste_(clave) {
  var v = datos_('AJUSTES');
  for (var i = 0; i < v.length; i++) if (txt_(v[i][0]) === clave) return v[i][1];
  return null;
}

/* ─────────────────────────────────────────────────────────
   6b. ESCRIBIR
   ───────────────────────────────────────────────────────── */

/** Movimientos personales. Entran SIEMPRE arriba del todo y mueven el saldo de su cuenta. */
function guardarMovimientos(token, lista) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  return guardarMovimientos_(lista, true);
}
function guardarMovimientos_(lista, moverSaldo) {
  if (!Array.isArray(lista) || !lista.length) return { ok: false, error: 'Nada que guardar' };
  if (lista.length > 50) return { ok: false, error: 'Demasiados movimientos de golpe (máximo 50)' };

  var cats = columna_('PRESUPUESTOS', 1), cuentas = columna_('LISTAS', 4).concat(columna_('SALDOS', 1));
  var filas = [];
  for (var i = 0; i < lista.length; i++) {
    var m = lista[i] || {}, f = fechaValida_(m.f), imp = importe_(m.imp);
    if (!f) return { ok: false, error: 'Fecha no válida' };
    if (!imp) return { ok: false, error: 'Importe no válido' };
    if (TIPOS_PERSONAL.indexOf(m.tipo) < 0) return { ok: false, error: 'Tipo no válido' };
    if (cats.indexOf(txt_(m.cat)) < 0) return { ok: false, error: 'La categoría "' + texto_(m.cat, 40) + '" no existe' };
    if (cuentas.indexOf(txt_(m.cta)) < 0) return { ok: false, error: 'La cuenta "' + texto_(m.cta, 40) + '" no existe' };
    var de = esParteCasa_(m) ? '' : txt_(m.de);      // a la casa ya llega con el reparto
    if (de && (cuentas.indexOf(de) < 0 || de === txt_(m.cta))) return { ok: false, error: 'La cuenta "' + texto_(de, 40) + '" no vale como cuenta de origen o destino' };
    filas.push([f, '', '', '', 'Personal', m.tipo, catOriginal_(m.cat), txt_(m.cta), imp,
                celda_(m.per || 'Raúl', 30), celda_(m.nota, 200), de]);
  }

  var lock = LockService.getScriptLock();
  try { lock.waitLock(30000); } catch (e) { return { ok: false, error: 'La hoja está ocupada, prueba otra vez' }; }
  try {
    var h = hoja_('MOVIMIENTOS'), n = filas.length;
    h.insertRowsBefore(2, n);
    h.getRange(2, 1, n, 12).setValues(filas);
    if (txt_(h.getRange(1, 12).getValue()) === '') h.getRange(1, 12).setValue('De / a (otra cuenta)');
    h.getRange(2, 1, n, 1).setNumberFormat('dd/mm/yyyy');
    h.getRange(2, 9, n, 1).setNumberFormat('#,##0.00" €"');
    rellenarFormulas_(h, n);
    filas.forEach(function (r, i) {
      var a = { tipo: r[5], cat: r[6], cta: r[7], imp: r[8], nota: r[10], f: iso_(r[0]), reparto: (lista[i] || {}).reparto };
      deudaPorApunte_(null, a); prestamoPorApunte_(a);
    });
    SpreadsheetApp.flush();
  } finally { try { lock.releaseLock(); } catch (e) {} }
  var mov = moverSaldo ? saldosAplicar_([].concat.apply([], filas.map(function (r) {
    return efectosMov_({ f: iso_(r[0]), tipo: r[5], cta: r[7], imp: r[8], de: r[11], nota: r[10] });
  }))) : [];
  filas.forEach(function (r) { if (esParteCasa_({ tipo: r[5], cat: r[6] })) repartirParteCasa_('Raúl', iso_(r[0]), r[8]); });
  widgetTrasApunte_(lista.map(function (m) { return { f: m.f, tipo: m.tipo, cat: catOriginal_(m.cat), imp: importe_(m.imp), nota: m.nota }; }), 'personal');
  return { ok: true, n: filas.length, saldos: mov, d: datosFinal_() };
}

/* ── Editar y borrar apuntes desde la app ────────────────────
   La app manda la fila y una "huella" (fecha|importe|categoría) de lo que
   está viendo. Si la fila ya no coincide (la hoja ha cambiado), no se toca. */
/** Nombre de la categoría tal y como está escrito en MOVIMIENTOS (con sus espacios),
 *  para que las fórmulas de tus plantillas lo sigan sumando. */
var CAT_ORIG_ = null;   // se rellena una vez por ejecución
function catOriginal_(cat) {
  var limpio = txt_(cat);
  if (!CAT_ORIG_) {
    CAT_ORIG_ = {};
    try {
      var h = hoja_('MOVIMIENTOS'), n = Math.min(h.getLastRow() - 1, 2000);
      if (n > 0) h.getRange(2, 7, n, 1).getValues().forEach(function (r) {
        var s = String(r[0]); if (s && s !== s.trim() && !CAT_ORIG_[s.trim()]) CAT_ORIG_[s.trim()] = s;
      });
    } catch (e) {}
  }
  return CAT_ORIG_[limpio] || limpio;
}

function huella_(fecha, imp, cat) { return iso_(fecha) + '|' + (Math.round(num_(imp) * 100) / 100).toFixed(2) + '|' + txt_(cat); }

function editarMovimiento(token, fila, huella, m) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  m = m || {};
  var f = fechaValida_(m.f), imp = importe_(m.imp);
  if (!f) return { ok: false, error: 'Fecha no válida' };
  if (!imp) return { ok: false, error: 'Importe no válido' };
  if (TIPOS_PERSONAL.indexOf(m.tipo) < 0) return { ok: false, error: 'Tipo no válido' };
  var cats = columna_('PRESUPUESTOS', 1), cuentas = columna_('LISTAS', 4).concat(columna_('SALDOS', 1));
  if (cats.indexOf(txt_(m.cat)) < 0) return { ok: false, error: 'Esa categoría no existe' };
  if (cuentas.indexOf(txt_(m.cta)) < 0) return { ok: false, error: 'Esa cuenta no existe' };
  if (m.de && (cuentas.indexOf(txt_(m.de)) < 0 || txt_(m.de) === txt_(m.cta))) return { ok: false, error: 'La otra cuenta no vale' };
  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (e) { return { ok: false, error: 'La hoja está ocupada, prueba otra vez' }; }
  try {
    var h = hoja_('MOVIMIENTOS'); fila = Math.floor(Number(fila));
    if (fila < 2 || fila > h.getLastRow()) return { ok: false, error: 'Ese apunte ya no existe. Recarga los datos.' };
    var r = h.getRange(fila, 1, 1, 12).getValues()[0];
    var deN = esParteCasa_(m) ? '' : m.de === undefined ? txt_(r[11]) : txt_(m.de);
    if (huella_(r[0], r[8], r[6]) !== String(huella)) return { ok: false, error: 'La hoja ha cambiado desde que la cargaste. Recarga los datos y vuelve a intentarlo.' };
    h.getRange(fila, 1).setValue(f).setNumberFormat('dd/mm/yyyy');
    h.getRange(fila, 6, 1, 7).setValues([[m.tipo, catOriginal_(m.cat), txt_(m.cta), imp, celda_(m.per || r[9] || 'Raúl', 30), celda_(m.nota, 200), deN]]);
    h.getRange(fila, 9).setNumberFormat('#,##0.00" €"');
    var des = { tipo: m.tipo, cat: txt_(m.cat), cta: txt_(m.cta), imp: imp, nota: txt_(m.nota), f: iso_(f) };
    deudaPorApunte_({ tipo: txt_(r[5]), cat: txt_(r[6]), cta: txt_(r[7]), imp: num_(r[8]), nota: txt_(r[10]) }, des); prestamoPorApunte_(des);
    SpreadsheetApp.flush();
  } finally { try { lock.releaseLock(); } catch (e) {} }
  saldosAplicar_(efectosMov_({ f: iso_(r[0]), tipo: txt_(r[5]), cta: txt_(r[7]), imp: num_(r[8]), de: r[11], nota: r[10] }, -1)
    .concat(efectosMov_({ f: iso_(f), tipo: m.tipo, cta: txt_(m.cta), imp: imp, de: deN, nota: m.nota })));
  var aE = { tipo: txt_(r[5]), cat: txt_(r[6]) }, bE = { tipo: m.tipo, cat: txt_(m.cat) }, dif = Math.abs(num_(r[8]) - imp) >= 0.005 || iso_(r[0]) !== iso_(f);
  if ((esParteCasa_(aE) !== esParteCasa_(bE)) || (esParteCasa_(aE) && dif)) {
    var habia = esParteCasa_(aE) && quitarParteCasa_('Raúl', iso_(r[0]), num_(r[8]));
    if (esParteCasa_(bE) && (habia || !esParteCasa_(aE))) repartirParteCasa_('Raúl', iso_(f), imp);   // los apuntes antiguos sin reparto no se tocan
  }
  registrar_('Movimiento editado', 'fila ' + fila + ' · ' + m.tipo + ' ' + eur_(imp) + ' ' + txt_(m.cat), '');
  var dE = leerTodo_(); recalcularWidget_(dE);
  return { ok: true, d: dE };
}

function borrarMovimiento(token, fila, huella) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (e) { return { ok: false, error: 'La hoja está ocupada, prueba otra vez' }; }
  var r;
  try {
    var h = hoja_('MOVIMIENTOS'); fila = Math.floor(Number(fila));
    if (fila < 2 || fila > h.getLastRow()) return { ok: false, error: 'Ese apunte ya no existe. Recarga los datos.' };
    r = h.getRange(fila, 1, 1, 12).getValues()[0];
    if (huella_(r[0], r[8], r[6]) !== String(huella)) return { ok: false, error: 'La hoja ha cambiado desde que la cargaste. Recarga los datos y vuelve a intentarlo.' };
    h.deleteRow(fila);
    deudaPorApunte_({ tipo: txt_(r[5]), cat: txt_(r[6]), cta: txt_(r[7]), imp: num_(r[8]), nota: txt_(r[10]) }, null);
    SpreadsheetApp.flush();
  } finally { try { lock.releaseLock(); } catch (e) {} }
  saldosAplicar_(efectosMov_({ f: iso_(r[0]), tipo: txt_(r[5]), cta: txt_(r[7]), imp: num_(r[8]), de: r[11], nota: r[10] }, -1));
  if (esParteCasa_({ tipo: txt_(r[5]), cat: txt_(r[6]) })) quitarParteCasa_('Raúl', iso_(r[0]), num_(r[8]));
  registrar_('Movimiento borrado', iso_(r[0]) + ' · ' + txt_(r[5]) + ' ' + eur_(num_(r[8])) + ' · ' + txt_(r[6]) + ' · ' + txt_(r[10]), '');
  var dB = leerTodo_(); recalcularWidget_(dB);
  return { ok: true, d: dB };
}

/** Lo que un apunte de la casa hace al saldo de su cuenta conjunta (aportación o ahorro entran, gasto sale).
 *  Solo toca la cuenta de la casa: tu parte personal va por tu libro («Gastos Casa»). */
function efectosCasa_(m, signo) {
  var imp = Math.abs(num_(m.imp)) * (signo || 1), c = txt_(m.cta), f = iso_(m.f);
  if (!c || !imp || !f) return [];
  return [{ c: c, v: txt_(m.tipo) === 'Gasto' ? -imp : imp, f: f }];
}

function editarCasa(token, fila, huella, m) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  m = m || {};
  var C = leerCasa_(), f = fechaValida_(m.f), imp = importe_(m.imp);
  if (!f) return { ok: false, error: 'Fecha no válida' };
  if (!imp) return { ok: false, error: 'Importe no válido' };
  if (TIPOS_CASA.indexOf(m.tipo) < 0) return { ok: false, error: 'Tipo no válido' };
  if (C.categorias.indexOf(m.cat) < 0 || C.cuentas.indexOf(m.cta) < 0 || C.personas.indexOf(m.quien) < 0) return { ok: false, error: 'Categoría, cuenta o persona no válida' };
  if (!texto_(m.concepto, 80)) return { ok: false, error: 'Falta el concepto' };
  // Gasto fijo al que va (columna H): uno de la tabla de gastos fijos o vacío («según el concepto»)
  var fijoCasa = String(m.fijo || '');
  if (fijoCasa && !(C.fijos || []).some(function (x) { return x.n === fijoCasa; })) return { ok: false, error: 'Gasto fijo no válido' };
  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (e) { return { ok: false, error: 'La hoja está ocupada, prueba otra vez' }; }
  try {
    var h = hoja_('CASA'); fila = Math.floor(Number(fila));
    if (fila < CASA_FILA_REG || fila > h.getLastRow()) return { ok: false, error: 'Ese apunte ya no existe. Recarga los datos.' };
    var r = h.getRange(fila, 2, 1, 8).getValues()[0];
    if (huella_(r[0], r[4], r[2]) !== String(huella)) return { ok: false, error: 'La hoja ha cambiado desde que la cargaste. Recarga los datos y vuelve a intentarlo.' };
    h.getRange(fila, 2, 1, 6).setValues([[f, celda_(m.concepto, 80), m.cat, m.tipo, imp, m.cta]]);
    h.getRange(fila, 9).setValue(m.quien);
    if (m.fijo !== undefined) h.getRange(fila, 8).setValue(fijoCasa);
    h.getRange(fila, 2).setNumberFormat('dd/mm/yyyy'); h.getRange(fila, 6).setNumberFormat('#,##0.00" €"');
    SpreadsheetApp.flush();
  } finally { try { lock.releaseLock(); } catch (e) {} }
  saldosAplicar_(efectosCasa_({ f: r[0], tipo: r[3], cta: r[5], imp: r[4] }, -1).concat(efectosCasa_({ f: f, tipo: m.tipo, cta: m.cta, imp: imp })));
  registrar_('Apunte de casa editado', 'fila ' + fila + ' · ' + m.tipo + ' ' + eur_(imp) + ' · ' + texto_(m.concepto, 60), '');
  return { ok: true, d: leerTodo_() };
}

function borrarCasa(token, fila, huella) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (e) { return { ok: false, error: 'La hoja está ocupada, prueba otra vez' }; }
  var r;
  try {
    var h = hoja_('CASA'); fila = Math.floor(Number(fila));
    if (fila < CASA_FILA_REG || fila > h.getLastRow()) return { ok: false, error: 'Ese apunte ya no existe. Recarga los datos.' };
    r = h.getRange(fila, 2, 1, 8).getValues()[0];
    if (huella_(r[0], r[4], r[2]) !== String(huella)) return { ok: false, error: 'La hoja ha cambiado desde que la cargaste. Recarga los datos y vuelve a intentarlo.' };
    // En CASA no se borra la fila (debajo puede haber fórmulas): se vacía el apunte.
    h.getRange(fila, 2, 1, 8).clearContent();
    SpreadsheetApp.flush();
  } finally { try { lock.releaseLock(); } catch (e) {} }
  saldosAplicar_(efectosCasa_({ f: r[0], tipo: r[3], cta: r[5], imp: r[4] }, -1));
  registrar_('Apunte de casa borrado', iso_(r[0]) + ' · ' + txt_(r[3]) + ' ' + eur_(num_(r[4])) + ' · ' + txt_(r[1]), '');
  return { ok: true, d: leerTodo_() };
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
/* ── Tu parte de la casa en un solo movimiento ──────────────────
   «Gastos Casa» en tu libro = un traspaso de la Nómina a la cuenta de la casa. Al apuntarlo (app, atajo, voz o agente) se
   reparte solo entre los gastos fijos y queda escrito en CASA!J el mes al que corresponde («Enero 2027 · traspaso»):
   el de la fecha (de nómina a nómina) o, si ese mes ya estaba completo, el siguiente. */
var MESES_ = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
function mesParte_(t) {
  var m = txt_(t).match(/^([A-Za-z]+) (\d{4}) · traspaso/), i = m ? MESES_.indexOf(m[1]) : -1;
  return i < 0 ? '' : m[2] + '-' + ('0' + (i + 1)).slice(-2);
}
function esParteCasa_(m) { return !!m && m.tipo === 'Gasto' && /^gastos casa/.test(norm_(m.cat)); }
/** Un traspaso Nómina → cuenta de la casa ES tu parte: se guarda como «Gastos Casa» para que cuente en el presupuesto y se reparta. */
function traspasoEsParte_(x) {
  if (!x || x.libro !== 'traspaso' || !/n[oó]mina/i.test(txt_(x.origen)) || !/nocuenta.*conjunta/i.test(txt_(x.destino))) return x;
  var g = columna_('PRESUPUESTOS', 1).filter(function (n) { return /^gastos casa/.test(norm_(n)); })[0];
  return g ? { libro: 'personal', f: x.f, tipo: 'Gasto', cat: g, cta: txt_(x.origen), imp: x.imp, nota: x.nota || 'Mi parte de la casa' } : x;
}
/** Lo que falta por aportar una persona: {mes, L:[{n, imp}], tot}. Mira el mes de la fecha y, si ya está completo, el siguiente. */
function parteCasaFalta_(d, quien, f) {
  var P = d.periodos.filter(function (p) { return f >= p.ini && f <= p.fin; })[0]; if (!P) return null;
  for (var k = 0; k < 12; k++) {
    var n = P.anio * 12 + P.mes - 1 + k, mes = Math.floor(n / 12) + '-' + ('0' + (n % 12 + 1)).slice(-2), tot = 0;
    var L = CALC_.recibos(d, mes).map(function (x) { return { n: x.n, imp: quien === 'Paula' ? x.faP : x.faR, fondo: !x.recibo, cta: x.f.ctaPago }; }).filter(function (x) { return x.imp > 0; });
    L.forEach(function (x) { tot += x.imp; });
    if (L.length) return { mes: mes, L: L, tot: r2_(tot), k: k };
  }
  return null;
}
/** Reparte imp. Si sobra, va a Imprevistos; si falta, se cubren los gastos por orden y el resto queda pendiente. */
function repartirParteCasa_(quien, f, imp) {
  var d = leerTodo_(), F = parteCasaFalta_(d, quien, f); if (!F) return null;
  var q = r2_(imp), filas = [], et = MESES_[+F.mes.slice(5) - 1] + ' ' + F.mes.slice(0, 4) + ' · traspaso de ' + eur_(imp), cta = d.casa.cuentas[0];
  var fila = function (n, v, fondo) { return [fechaValida_(f), n, fondo ? 'Fondo de Emergencia' : 'Gasto Casa', fondo ? 'Ahorro' : 'Ingreso', v, cta, '', quien, et]; };
  F.L.forEach(function (x) { var v = Math.min(q, x.imp); if (v < 0.005) return; filas.push(fila(x.n, r2_(v), x.fondo)); q = r2_(q - v); });
  if (q >= 0.005) {
    var ya = filas.filter(function (r) { return r[3] === 'Ahorro'; })[0];
    if (ya) ya[4] = r2_(ya[4] + q);
    else filas.push(fila((d.casa.fijos.filter(function (x) { return /imprevist/i.test(x.n); })[0] || { n: 'Imprevistos' }).n, q, true));
  }
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var h = hoja_('CASA'), n = Math.max(h.getLastRow() + 1, CASA_FILA_REG);
    h.getRange(n, 2, filas.length, 9).setValues(filas);
    h.getRange(n, 2, filas.length, 1).setNumberFormat('dd/mm/yyyy');
    h.getRange(n, 6, filas.length, 1).setNumberFormat('#,##0.00" €"');
    SpreadsheetApp.flush();
  } finally { try { lock.releaseLock(); } catch (e) {} }
  registrar_('Parte de la casa repartida', quien + ' · ' + eur_(imp) + ' · ' + et, '');
  return { mes: F.mes, n: filas.length };
}
/** Al corregir o borrar «Gastos Casa»: quita su reparto (misma fecha e importe del traspaso) para que no queden dos cuentas distintas. */
function quitarParteCasa_(quien, f, imp) {
  var h = hoja_('CASA'), ult = h.getLastRow(); if (ult < CASA_FILA_REG) return false;
  // De abajo arriba: el último reparto de ese día y ese importe, hasta que se repita un gasto (ahí empieza otro)
  var R = h.getRange(CASA_FILA_REG, 2, ult - CASA_FILA_REG + 1, 9).getValues(), et = '', vistos = {}, L = [], fin = ' de ' + eur_(imp);
  for (var i = R.length - 1; i >= 0; i--) {
    var r = R[i], e = txt_(r[8]), c = txt_(r[1]);
    if (!mesParte_(e) || e.slice(-fin.length) !== fin || iso_(r[0]) !== f || txt_(r[7]).replace('Raul', 'Raúl') !== quien || (et && e !== et)) continue;
    if (vistos[c]) break;
    et = e; vistos[c] = 1; L.push(CASA_FILA_REG + i);
  }
  if (!L.length) return false;
  L.forEach(function (n) { h.deleteRow(n); });
  SpreadsheetApp.flush();
  return true;
}
/** Botón «Pasar la parte» de la Casa. Raúl: un gasto «Gastos Casa» que sale de la Nómina (se reparte solo). Paula: solo el libro de la casa. */
function aportarCasa(token, quien, importe, fecha) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  var f = fechaValida_(fecha), imp = importe_(importe);
  if (!f) return { ok: false, error: 'Fecha no válida' };
  if (!imp || imp < 0 || /^\s*-/.test(String(importe))) return { ok: false, error: 'Importe no válido' };
  if (quien !== 'Raúl' && quien !== 'Paula') return { ok: false, error: 'Persona no válida' };
  var d = leerTodo_(); if (iso_(f) > d.hoy) return { ok: false, error: 'Ese día aún no ha llegado' };
  if (quien === 'Paula') { if (!repartirParteCasa_('Paula', iso_(f), imp)) return { ok: false, error: 'Los próximos meses ya están completos' }; return { ok: true, d: leerTodo_() }; }
  var c = d.cats.filter(function (x) { return /^gastos casa/.test(norm_(x.n)); })[0]; if (!c) return { ok: false, error: 'No encuentro la categoría «Gastos Casa»' };
  var F = parteCasaFalta_(d, 'Raúl', iso_(f)); if (!F) return { ok: false, error: 'Los próximos meses ya están completos' };
  return guardarMovimientos(token, [{ f: iso_(f), tipo: 'Gasto', cat: c.n, cta: txt_(d.ajustes.nomina_cuenta) || 'Cuenta Nomina ING', imp: imp, per: 'Raúl', nota: 'Mi parte de la casa · ' + MESES_[+F.mes.slice(5) - 1] }]);
}
function guardarCasa(token, lista) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  if (!Array.isArray(lista) || !lista.length) return { ok: false, error: 'Nada que guardar' };
  if (lista.length > 50) return { ok: false, error: 'Demasiados movimientos de golpe (máximo 50)' };
  var C = leerCasa_(), filas = [];
  for (var i = 0; i < lista.length; i++) {
    var m = lista[i] || {}, f = fechaValida_(m.f), imp = importe_(m.imp);
    if (!f) return { ok: false, error: 'Fecha no válida' };
    if (!imp) return { ok: false, error: 'Importe no válido' };
    if (TIPOS_CASA.indexOf(m.tipo) < 0) return { ok: false, error: 'Tipo no válido' };
    if (C.categorias.indexOf(m.cat) < 0) return { ok: false, error: 'Categoría no válida' };
    if (C.cuentas.indexOf(m.cta) < 0) return { ok: false, error: 'Cuenta no válida' };
    if (C.personas.indexOf(m.quien) < 0) return { ok: false, error: 'Persona no válida' };
    if (!texto_(m.concepto, 80)) return { ok: false, error: 'Falta el concepto' };
    filas.push([f, celda_(m.concepto, 80), m.cat, m.tipo, imp, m.cta, '', m.quien]);
  }
  var lock = LockService.getScriptLock();
  try { lock.waitLock(30000); } catch (e) { return { ok: false, error: 'La hoja está ocupada, prueba otra vez' }; }
  try {
    var h = hoja_('CASA'), fila = Math.max(h.getLastRow() + 1, CASA_FILA_REG);
    h.getRange(fila, 2, filas.length, 8).setValues(filas);
    h.getRange(fila, 2, filas.length, 1).setNumberFormat('dd/mm/yyyy');
    h.getRange(fila, 6, filas.length, 1).setNumberFormat('#,##0.00" €"');
    SpreadsheetApp.flush();
  } finally { try { lock.releaseLock(); } catch (e) {} }
  var movC = saldosAplicar_([].concat.apply([], filas.map(function (r) { return efectosCasa_({ f: r[0], tipo: r[3], cta: r[5], imp: r[4] }); })));
  widgetTrasApunte_(lista, 'casa');
  return { ok: true, n: filas.length, saldos: movC, d: datosFinal_() };
}

/** «Marcar como cobrado»: apunta el gasto del recibo en el libro de la casa. Si ese recibo ya tiene
 *  un gasto ese mes no apunta otro (doble toque, o ya apuntado con el atajo). */
function cobrarRecibo(token, nombre, fecha, importe) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  var f = fechaValida_(fecha), imp = importe_(importe);
  if (!f) return { ok: false, error: 'Fecha no válida' };
  if (!imp || imp < 0 || /^\s*-/.test(String(importe))) return { ok: false, error: 'Importe no válido' };
  var iso = iso_(f), lock = LockService.getScriptLock();
  try { lock.waitLock(30000); } catch (e) { return { ok: false, error: 'La hoja está ocupada, prueba otra vez' }; }
  try {
    var d = leerTodo_();
    if (iso > d.hoy) return { ok: false, error: 'Ese día aún no ha llegado' };
    var x = CALC_.recibos(d, iso.slice(0, 7)).filter(function (q) { return q.n === String(nombre) && q.recibo; })[0];
    if (!x) return { ok: false, error: 'Ese recibo no existe' };
    if (x.estado === 'cobrado') return { ok: false, error: 'Ya estaba cobrado ese mes: ' + eur_(x.pag) + ' el ' + x.fecha.split('-').reverse().join('/') };
    var r = guardarCasa(token, [{ f: iso, concepto: x.n, cat: 'Gasto Casa', tipo: 'Gasto', imp: imp, cta: x.f.ctaPago,
                                  quien: x.debeR && x.debeP ? 'Ambos' : x.debeP ? 'Paula' : 'Raúl' }]);
    if (r.ok) registrar_('Recibo cobrado', x.n + ' · ' + eur_(imp) + ' · ' + iso, '');
    return r;
  } finally { try { lock.releaseLock(); } catch (e) {} }
}

/* ── Avisos de recibos ───────────────────────────────────────
   avisoRecibosDiario la ejecuta un activador cada mañana. Envía una notificación a los dispositivos que
   Raúl haya activado (Web Push, cifrada para cada uno) y, si no llega a ninguno, un correo.
   Las claves y los dispositivos se guardan en las propiedades del script, nunca en el código ni en la hoja. */
function avisoRecibosDiario() {
  var p = PropertiesService.getScriptProperties(), hoy = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  if (p.getProperty('AVISO_DIA') === hoy) return;          // una vez al día, aunque se ejecute dos
  var L = CALC_.avisos(leerTodo_());
  p.setProperty('AVISO_DIA', hoy);
  L.forEach(function (a) { a.t = '🏡 ' + a.t; avisoMandar_(a); });
  console.log('avisos de recibos: ' + L.length);
}
/** Notificación y, si no llega a ningún dispositivo, correo. */
function avisoMandar_(a) {
  if (avisoEnviar_(a)) return;
  var para = correoAvisos_();
  if (para) MailApp.sendEmail({ to: para, name: 'Mis Finanzas', subject: a.t, body: a.b + '.\n\nhttps://raulgarciaaguado22-dot.github.io/mis-finanzas/\n\n— Mis Finanzas' });
}
/* Ocio de la semana al 80 %: un aviso por semana, en cuanto un apunte (app, atajo, voz o Apple Pay) lo pasa.
   w = cifras del widget; si no son las exactas (exacto = false) se recalculan antes de avisar. */
var OCIO_AVISO_ = 0.8;
function avisoOcio_(w, exacto) {
  try {
    var p = PropertiesService.getScriptProperties(), hoy = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
    var pasa = function (x) { return !x.espera && +x.semana_llevas > 0.004 && +x.semana_llevas >= OCIO_AVISO_ * (+x.semana_toca) - 0.004; };
    var clave = function (x) { return x.cobro + '|' + x.semana_n; };
    if (!exacto) {
      var alDia = String(w.semana_fin || '') >= hoy;            // la pestaña puede ser de la semana pasada
      if (alDia && (!pasa(w) || p.getProperty('AVISO_OCIO') === clave(w))) return;
      w = CALC_.cifras(leerTodo_());
    }
    if (!w) return;
    if (!pasa(w)) { if (p.getProperty('AVISO_OCIO') === clave(w)) p.deleteProperty('AVISO_OCIO'); return; }   // si borras el gasto, podrá avisar otra vez
    if (p.getProperty('AVISO_OCIO') === clave(w)) return;
    p.setProperty('AVISO_OCIO', clave(w));
    var q = r2_(w.semana_queda), toca = +w.semana_toca, f = String(w.semana_fin).split('-');
    avisoMandar_({ v: 'inicio', t: q > 0.004 ? '🍿 Te queda poco ocio esta semana' : '🍿 Ya no te queda ocio esta semana',
      b: 'Llevas ' + eur_(w.semana_llevas) + ' de ' + eur_(Math.max(0, toca)) + (toca > 0 ? ' (' + Math.floor(w.semana_llevas / toca * 100 + 0.01) + ' %)' : '') + '. ' +
         (q > 0.004 ? 'Te quedan ' + eur_(q) + ' hasta el ' + f[2] + '/' + f[1] : q < -0.004 ? 'Te has pasado ' + eur_(-q) : 'Hasta el ' + f[2] + '/' + f[1] + ' no queda nada') +
         '. ' + (w.mes_queda > 0 ? 'En todo el mes te quedan ' + eur_(w.mes_queda) : 'Tampoco queda ocio este mes') });
  } catch (e) { console.error('aviso de ocio: ' + e.message); }
}
function avisosActivar(token, s) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  s = s || {}; var k = s.keys || {}, url = String(s.endpoint || '');
  // solo los servicios de notificaciones de Apple, Google, Mozilla y Microsoft
  if (url.length > 1000 || !/^https:\/\/(web\.push\.apple\.com|fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.notify\.windows\.com)\/[^\s]+$/.test(url)) return { ok: false, error: 'Este navegador no admite avisos' };
  try { if (deB64_(k.p256dh).length !== 65 || deB64_(k.auth).length !== 16) throw 0; p256Punto_(deB64_(k.p256dh)); } catch (e) { return { ok: false, error: 'Dispositivo no válido' }; }
  var L = avisoSubs_().filter(function (x) { return x.u !== url; });
  L.push({ u: url, k: String(k.p256dh), a: String(k.auth) });
  avisoGuardar_(L.slice(-6));
  registrar_('Avisos de recibos activados', L.length + ' dispositivo(s)', '');
  return { ok: true };
}
function avisosProbar(token) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  return avisoEnviar_({ t: 'Mis Finanzas', b: 'Los avisos funcionan en este dispositivo' }) ? { ok: true } : { ok: false, error: 'No ha llegado a ningún dispositivo. Quítalos y vuelve a activarlos' };
}
function avisoSubs_() { try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('AVISO_SUBS') || '[]'); } catch (e) { return []; } }
function avisoGuardar_(L) { PropertiesService.getScriptProperties().setProperty('AVISO_SUBS', JSON.stringify(L)); }
/** Envía a todos los dispositivos; quita los que ya no existen. Devuelve cuántos lo han aceptado. */
function avisoEnviar_(a) {
  var n = 0, L = avisoSubs_(), quedan = L.filter(function (s) {
    try {
      var c = UrlFetchApp.fetch(s.u, { method: 'post', muteHttpExceptions: true, contentType: 'application/octet-stream',
        headers: { TTL: '43200', Urgency: 'high', 'Content-Encoding': 'aes128gcm', Authorization: vapid_(s.u) },
        payload: conSigno_(cifrarAviso_(JSON.stringify(a), s)) }).getResponseCode();
      if (c >= 200 && c < 300) n++; else console.error('aviso: respuesta ' + c);
      return c !== 404 && c !== 410;
    } catch (e) { console.error('aviso: ' + e.message); return true; }
  });
  if (quedan.length !== L.length) avisoGuardar_(quedan);
  return n;
}
function avisoClave_() {
  var p = PropertiesService.getScriptProperties(), g = p.getProperty('AVISO_CLAVE');
  if (g) return JSON.parse(g);
  var d = azar_(32), k = { priv: aB64_(d), pub: aB64_(p256Bytes_(p256Por_(aNum_(d), P256_.G))) };
  p.setProperty('AVISO_CLAVE', JSON.stringify(k));
  return k;
}
function vapid_(url) {
  var K = avisoClave_(), t = function (o) { return aB64_(utf8_(JSON.stringify(o))); };
  var m = t({ typ: 'JWT', alg: 'ES256' }) + '.' + t({ aud: url.match(/^https:\/\/[^\/]+/)[0], exp: Math.floor(Date.now() / 1000) + 43200, sub: 'https://raulgarciaaguado22-dot.github.io/mis-finanzas/' });
  return 'vapid t=' + m + '.' + aB64_(firmar_(utf8_(m), deB64_(K.priv))) + ', k=' + K.pub;
}
// Bytes 0-255 ↔ los bytes con signo de Apps Script, base64 para web y números grandes
function sinSigno_(b) { return b.map(function (x) { return x & 255; }); }
function conSigno_(b) { return b.map(function (x) { return x > 127 ? x - 256 : x; }); }
function utf8_(s) { return sinSigno_(Utilities.newBlob(s).getBytes()); }
function aB64_(b) { return Utilities.base64Encode(conSigno_(b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function deB64_(s) { s = String(s).replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, ''); while (s.length % 4) s += '='; return sinSigno_(Utilities.base64Decode(s)); }
function hmac_(clave, b) { return sinSigno_(Utilities.computeHmacSha256Signature(conSigno_(b), conSigno_(clave))); }
function azar_(n) { return sinSigno_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid())).slice(0, n); }
function aNum_(b) { return BigInt('0x' + b.map(function (x) { return ('0' + x.toString(16)).slice(-2); }).join('')); }
function deNum_(n, l) { var h = n.toString(16), o = []; while (h.length < l * 2) h = '0' + h; for (var i = 0; i < h.length; i += 2) o.push(parseInt(h.substr(i, 2), 16)); return o; }
// Curva P-256 (la que exigen las notificaciones web; Apps Script no la trae)
var P256_ = (function () {
  var p = BigInt('0xffffffff00000001000000000000000000000000ffffffffffffffffffffffff');
  return { p: p, a: p - BigInt(3), b: BigInt('0x5ac635d8aa3a93e7b3ebbd55769886bc651d06b0cc53b0f63bce3c3e27d2604b'),
    n: BigInt('0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551'),
    G: [BigInt('0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296'), BigInt('0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5')] };
})();
function mod_(x, m) { var r = x % m; return r < BigInt(0) ? r + m : r; }
function inv_(x, m) { var a = mod_(x, m), b = m, u = BigInt(1), v = BigInt(0), q, t; while (a > BigInt(1)) { q = b / a; t = b - q * a; b = a; a = t; t = v - q * u; v = u; u = t; } return mod_(u, m); }
function p256Suma_(A, B) {
  if (!A) return B; if (!B) return A;
  var p = P256_.p, l;
  if (A[0] === B[0]) { if (mod_(A[1] + B[1], p) === BigInt(0)) return null; l = (BigInt(3) * A[0] * A[0] + P256_.a) * inv_(BigInt(2) * A[1], p); }
  else l = (B[1] - A[1]) * inv_(B[0] - A[0], p);
  l = mod_(l, p); var x = mod_(l * l - A[0] - B[0], p);
  return [x, mod_(l * (A[0] - x) - A[1], p)];
}
function p256Por_(k, P) { var R = null, s = mod_(k, P256_.n).toString(2); for (var i = 0; i < s.length; i++) { R = p256Suma_(R, R); if (s[i] === '1') R = p256Suma_(R, P); } return R; }
function p256Bytes_(P) { return [4].concat(deNum_(P[0], 32), deNum_(P[1], 32)); }
function p256Punto_(b) {
  var x = aNum_(b.slice(1, 33)), y = aNum_(b.slice(33)), p = P256_.p;
  if (b[0] !== 4 || x >= p || y >= p || mod_(y * y - x * x * x - P256_.a * x - P256_.b, p) !== BigInt(0)) throw new Error('punto no válido');
  return [x, y];
}
function firmar_(m, priv) {
  var n = P256_.n, z = aNum_(sinSigno_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, conSigno_(m))));
  for (;;) {
    var k = mod_(aNum_(hmac_(priv, m.concat(azar_(32)))), n); if (k === BigInt(0)) continue;
    var r = mod_(p256Por_(k, P256_.G)[0], n), s = mod_(inv_(k, n) * (z + r * aNum_(priv)), n);
    if (r !== BigInt(0) && s !== BigInt(0)) return deNum_(r, 32).concat(deNum_(s, 32));
  }
}
/** Cifrado de Web Push (RFC 8291): solo el dispositivo puede leer el texto. sal y priv fijos solo en pruebas. */
function cifrarAviso_(texto, s, sal, priv) {
  sal = sal || azar_(16); priv = priv || azar_(32);
  var ua = deB64_(s.k), yo = p256Bytes_(p256Por_(aNum_(priv), P256_.G)), comun = deNum_(p256Por_(aNum_(priv), p256Punto_(ua))[0], 32);
  var ikm = hmac_(hmac_(deB64_(s.a), comun), utf8_('WebPush: info').concat([0], ua, yo, [1]));
  var prk = hmac_(sal, ikm), info = function (t) { return utf8_('Content-Encoding: ' + t).concat([0, 1]); };
  var cek = hmac_(prk, info('aes128gcm')).slice(0, 16), nonce = hmac_(prk, info('nonce')).slice(0, 12);
  return sal.concat([0, 0, 16, 0, 65], yo, gcm_(cek, nonce, utf8_(texto).concat([2])));
}
function aes_(clave) {
  var S = [], x = 1, y = 1, i, d2 = function (a) { return (a << 1 ^ (a & 128 ? 27 : 0)) & 255; };
  do { x = x ^ d2(x); y ^= y << 1; y ^= y << 2; y ^= y << 4; y &= 255; if (y & 128) y ^= 9; S[x] = (y ^ (y << 1 | y >> 7) ^ (y << 2 | y >> 6) ^ (y << 3 | y >> 5) ^ (y << 4 | y >> 4)) & 255 ^ 99; } while (x !== 1);
  S[0] = 99;
  var W = clave.slice(), rc = 1;
  for (i = 16; i < 176; i += 4) {
    var t = W.slice(i - 4, i);
    if (i % 16 === 0) { t = [S[t[1]] ^ rc, S[t[2]], S[t[3]], S[t[0]]]; rc = d2(rc); }
    for (var j = 0; j < 4; j++) W[i + j] = W[i - 16 + j] ^ t[j];
  }
  return function (b) {
    var e = b.map(function (v, k) { return v ^ W[k]; });
    for (var r = 1; r <= 10; r++) {
      var o = e.map(function (_, k) { return S[e[(k + 4 * (k % 4)) % 16]]; });
      if (r < 10) o = o.map(function (v, k) { var c = k - k % 4, q = k % 4, a1 = o[c + (q + 1) % 4]; return d2(v ^ a1) ^ a1 ^ o[c + (q + 2) % 4] ^ o[c + (q + 3) % 4]; });
      e = o.map(function (v, k) { return v ^ W[r * 16 + k]; });
    }
    return e;
  };
}
function gcm_(clave, nonce, m) {
  var E = aes_(clave), H = aNum_(E([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])), R = BigInt('0xe1000000000000000000000000000000'), U0 = BigInt(0), U1 = BigInt(1);
  var bloque = function (i) { return E(nonce.concat([0, 0, i >> 8, i & 255])); }, c = [], i;
  for (i = 0; i < m.length; i += 16) { var k = bloque(2 + i / 16); m.slice(i, i + 16).forEach(function (v, j) { c.push(v ^ k[j]); }); }
  var g = U0, por = function (x) { var z = U0, v = H; for (var b = 127; b >= 0; b--) { if (x >> BigInt(b) & U1) z ^= v; v = v & U1 ? v >> U1 ^ R : v >> U1; } return z; };
  var d = c.slice(); while (d.length % 16) d.push(0);
  d = d.concat([0, 0, 0, 0, 0, 0, 0, 0], deNum_(BigInt(c.length * 8), 8));
  for (i = 0; i < d.length; i += 16) g = por(g ^ aNum_(d.slice(i, i + 16)));
  var t = bloque(1), G = deNum_(g, 16);
  return c.concat(G.map(function (v, j) { return v ^ t[j]; }));
}

/* ── Presupuestos por mes ────────────────────────────────────
   Cada mes guarda los presupuestos con los que empezó (AJUSTES «presupuesto_base_AAAA-MM») y sus
   cambios propios («presupuesto_AAAA-MM»: Categoría=importe[@fecha]). La pestaña PRESUPUESTOS es lo que
   tendrán los meses que aún no has tocado. Al cambiar un presupuesto viendo un mes:
   · los meses anteriores se congelan tal y como estaban (no cambian nunca más sin querer);
   · «este mes y los siguientes»: cambia ese mes y lo que tendrán los meses siguientes;
   · «solo este mes»: cambia solo ese mes.
   Devuelve solo lo que ha cambiado (sin volver a leer toda la hoja), para que la app vaya rápida. */
var BLOQUES_PRES_ = ['fijo', 'variable', 'ahorro'];
function clavePeriodo_(P) { return P.anio + '-' + (P.mes < 10 ? '0' : '') + P.mes; }
function presLeer_(s) {
  var o = {};
  String(s || '').split(';').forEach(function (x) {
    var i = x.lastIndexOf('='); if (i < 0) return;
    var n = x.slice(0, i).trim(), r = x.slice(i + 1).split('@'), v = num_(r[0].trim());
    if (n) o[n] = { v: v, f: (r[1] || '').trim() };
  });
  return o;
}
function presEscribir_(o) {
  return Object.keys(o).map(function (n) { return n + '=' + String(Math.round(o[n].v * 100) / 100).replace('.', ',') + (o[n].f ? '@' + o[n].f : ''); }).join(';');
}
/** AJUSTES como {clave: {fila, valor}}; ponerAjuste_ cambia o añade una fila. */
function mapaAjustes_() {
  var o = {}; datos_('AJUSTES').forEach(function (r, i) { if (txt_(r[0])) o[txt_(r[0])] = { fila: i + 2, valor: r[1] }; });
  return o;
}
function ponerAjuste_(aj, clave, valor, que) {
  var h = hoja_('AJUSTES');
  if (aj[clave]) h.getRange(aj[clave].fila, 2).setValue(valor);
  else { var f = h.getLastRow() + 1; h.getRange(f, 1, 1, 3).setValues([[clave, valor, que || '']]); aj[clave] = { fila: f, valor: valor }; }
  aj[clave].valor = valor;
}
/** Categoría nueva con su presupuesto. Se añade a PRESUPUESTOS y a LISTAS; en los meses ya empezados queda a 0
 *  (así no cambia ninguno pasado) y el importe se pone con las mismas reglas que cualquier otro presupuesto. */
function crearCategoria(token, nombre, bloque, importe, mes, solo) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  var n = String(nombre || '').replace(/\s+/g, ' ').trim(), imp = importe_(importe), i = BLOQUES_PRES_.indexOf(bloque);
  var clave = function (x) { return norm_(x).replace(/[^a-z0-9]/g, ''); };
  if (n.length > 40 || clave(n).length < 2) return { ok: false, error: 'Pon un nombre de 2 a 40 letras' };
  if (/[;=@<>"'\\]/.test(n) || /^[+\-]/.test(n)) return { ok: false, error: 'El nombre no puede llevar ; = @ < > ni comillas' };
  if (i < 0) return { ok: false, error: 'Elige el tipo de gasto' };
  if (imp === null || imp > 100000 || /^\s*-/.test(String(importe))) return { ok: false, error: 'Importe no válido' };
  if (!/^\d{4}-\d{2}$/.test(String(mes))) return { ok: false, error: 'Mes no válido' };
  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (e) { return { ok: false, error: 'La hoja está ocupada, prueba otra vez' }; }
  try {
    var ya = datos_('PRESUPUESTOS').filter(function (r) { return clave(txt_(r[0])) === clave(n); })[0];
    if (ya) return { ok: false, error: 'Ya existe «' + txt_(ya[0]) + '»' + (txt_(ya[4]).toUpperCase() === 'NO' ? ' (está desactivada en la hoja PRESUPUESTOS)' : ': búscala en la lista') };
    var g = ['Fijo', 'Variable', 'Ahorro'][i], h = hoja_('PRESUPUESTOS');
    h.appendRow([n, g, bloque, 0, 'SI']);
    try { h.getRange(h.getLastRow(), 4).setNumberFormat('#,##0.00" €"'); } catch (e) {}
    hoja_('LISTAS').appendRow(['', n, g]);
    var aj = mapaAjustes_();
    Object.keys(aj).forEach(function (k) {
      var m = k.match(/^presupuesto_base_(\d{4}-\d{2})$/); if (!m || !txt_(aj[k].valor)) return;
      ponerAjuste_(aj, k, txt_(aj[k].valor) + ';' + n + '=' + String(solo !== true && m[1] > mes ? imp : 0).replace('.', ','));
    });
    ponerAjuste_(aj, 'categorias_nuevas', [txt_((aj.categorias_nuevas || {}).valor), n].filter(String).join(';'), 'Categorías creadas desde la app: al decir su nombre en el atajo o el asistente se usan estas');
    var r = guardarPresupuesto(token, n, imp, null, mes, solo === true);
    if (!r.ok) return r;
    registrar_('Categoría creada', n + ' · ' + g, '');
    return { ok: true, cat: r.cat, d: datosFinal_() };
  } finally { try { lock.releaseLock(); } catch (e) {} }
}

function guardarPresupuesto(token, categoria, importe, bloque, mes, solo) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  olvidarContexto_();
  var imp = importe_(importe);
  if (imp === null || imp > 100000) return { ok: false, error: 'Importe no válido' };
  if (bloque && BLOQUES_PRES_.indexOf(bloque) < 0) return { ok: false, error: 'Tipo de sobre no válido' };
  if (mes && !/^\d{4}-\d{2}$/.test(String(mes))) return { ok: false, error: 'Mes no válido' };
  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (e) { return { ok: false, error: 'La hoja está ocupada, prueba otra vez' }; }
  try {
    var h = hoja_('PRESUPUESTOS'), v = datos_('PRESUPUESTOS'), fila = -1, glob = {};
    v.forEach(function (r, i) {
      if (txt_(r[0]) === txt_(categoria)) fila = i + 2;
      if (txt_(r[0]) && txt_(r[4]).toUpperCase() !== 'NO' && BLOQUES_PRES_.indexOf(txt_(r[2]) || 'variable') >= 0) glob[txt_(r[0])] = { v: num_(r[3]) };
    });
    if (fila < 0) return { ok: false, error: 'Esa categoría no existe' };
    var cat = txt_(v[fila - 2][0]), aj = mapaAjustes_(), cambios = {};
    var hoy = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'), desde = iso_((aj.ocio_semanas_desde || {}).valor) || '2026-11-28';
    var per = [];
    datos_('CONFIG').forEach(function (r) { var a = iso_(r[3]), b = iso_(r[4]); if (a && b && txt_(r[0])) per.push({ anio: num_(r[0]), mes: num_(r[1]), nombre: txt_(r[2]), ini: a, fin: b }); });
    per.sort(function (a, b) { return a.ini < b.ini ? -1 : 1; });
    var M = per.filter(function (P) { return clavePeriodo_(P) === mes; })[0] || per.filter(function (P) { return hoy >= P.ini && hoy <= P.fin; })[0];
    if (!M) return { ok: false, error: 'No encuentro ese mes en CONFIG' };
    var congelar = function (P) {
      var k = 'presupuesto_base_' + clavePeriodo_(P); if (aj[k] && txt_(aj[k].valor)) return;
      var val = presEscribir_(glob);
      ponerAjuste_(aj, k, val, 'Presupuestos con los que empezó ' + P.nombre + ' ' + P.anio + ': se quedan así aunque cambies los de otros meses');
      cambios[k] = val;
    };
    per.forEach(function (P) { if (P.ini >= desde && P.ini < M.ini) congelar(P); });
    if (M.ini <= hoy || solo === true) congelar(M);
    var kb = 'presupuesto_base_' + clavePeriodo_(M), fijo = !!(aj[kb] && txt_(aj[kb].valor));
    if (fijo) {
      var km = 'presupuesto_' + clavePeriodo_(M), o = presLeer_(aj[km] && aj[km].valor), base = presLeer_(aj[kb].valor);
      var enCurso = hoy > M.ini && hoy <= M.fin;
      if (base[cat] && Math.abs(base[cat].v - imp) < 0.005 && !enCurso) delete o[cat];
      else o[cat] = { v: imp, f: enCurso ? hoy : '' };
      var val2 = presEscribir_(o);
      ponerAjuste_(aj, km, val2, 'Presupuestos cambiados solo en ' + M.nombre + ' ' + M.anio + '. Formato: Categoría=importe@fecha del cambio');
      cambios[km] = val2;
    }
    if (solo !== true) h.getRange(fila, 4).setValue(imp);
    if (bloque) h.getRange(fila, 3).setValue(bloque);
    SpreadsheetApp.flush();
    registrar_('Presupuesto cambiado', cat + ' · ' + eur_(imp) + ' · ' + M.nombre + ' ' + M.anio + (solo === true ? ' (solo ese mes)' : ' (y siguientes)'), '');
    return { ok: true, ajustes: cambios, cat: { n: cat, p: solo === true ? num_(v[fila - 2][3]) : imp, b: bloque || txt_(v[fila - 2][2]) } };
  } finally { try { lock.releaseLock(); } catch (e) {} }
}

/* ── Saldos vivos ────────────────────────────────────────────
   Cada apunte mueve el saldo de su cuenta en SALDOS, venga de donde venga (formulario,
   asistente sin IA, agente, Apple Pay, editar o borrar). Solo cuentan los apuntes con fecha
   igual o posterior a la del saldo que diste del banco (columna E): lo anterior ya está
   dentro de ese saldo. La fecha del banco no se toca; la columna G dice hasta cuándo lo
   ha puesto al día la app. AJUSTES agente_saldos_auto = NO lo apaga. */
var AJ_SALDOS_ = null;   // AJUSTES leídos una vez por ejecución
/** Una devolución a tus ahorros que paga Paula: entra en la hucha y no sale de ninguna cuenta ni presupuesto tuyos. */
var PAGA_PAULA_ = ' · pagado por Paula', PAGA_PAULA_RE_ = / · pagado por [^·]+$/;   // vale para cualquier persona con la que repartas
function efectosMov_(m, signo) {
  if (!AJ_SALDOS_) { AJ_SALDOS_ = {}; try { datos_('AJUSTES').forEach(function (r) { if (txt_(r[0])) AJ_SALDOS_[txt_(r[0])] = r[1]; }); } catch (e) {} }
  var aj = AJ_SALDOS_;
  var nom = txt_(aj.nomina_cuenta) || 'Cuenta Nomina ING', ocio = txt_(aj.ocio_cuenta) || 'Cuenta NoCuenta ING';
  var imp = Math.abs(num_(m.imp)) * (signo || 1), c = txt_(m.cta), f = iso_(m.f), de = txt_(m.de), out = [];
  if (!c || !imp || !f) return out;
  if (de === c) de = '';
  // «de» (columna L de MOVIMIENTOS) es la otra cuenta del movimiento: de dónde sale un ahorro,
  // a dónde va lo que sacas de una hucha o de dónde vuelve un adelanto. Vacía = lo de siempre.
  if (m.tipo === 'Gasto') { out.push({ c: c, v: -imp, f: f }); if (de) out.push({ c: de, v: imp, f: f }); }
  else if (m.tipo === 'Ingreso') { out.push({ c: c, v: imp, f: f }); if (de) out.push({ c: de, v: -imp, f: f }); }
  else if (m.tipo === 'Devolución' && PAGA_PAULA_RE_.test(txt_(m.nota))) out.push({ c: c, v: imp, f: f });
  else if (de) { out.push({ c: c, v: imp, f: f }); out.push({ c: de, v: -imp, f: f }); }   // ahorro desde otra cuenta (p. ej. la NoCuenta)
  else if (c === nom || c === ocio) out.push({ c: c, v: -imp, f: f });   // «ahorro» que es una compra (Muebles Casa)
  else { out.push({ c: c, v: imp, f: f }); out.push({ c: nom, v: -imp, f: f }); }   // ahorro que entra en su hucha desde la Nómina
  return out;
}
function saldosAutoActivo_() {
  var on = true;
  try { datos_('AJUSTES').forEach(function (r) { if (txt_(r[0]) === 'agente_saldos_auto') on = txt_(r[1] || 'SI').toUpperCase() !== 'NO'; }); } catch (e) {}
  return on;
}
/** Aplica [{c, v, f}] a SALDOS. Devuelve [{cuenta, antes, despues}]. */
function saldosAplicar_(efs) {
  if (!efs || !efs.length) return [];
  if (saldosCalcOn_(ajustesHoja_())) return saldosTrasCambio_(efs);
  if (!saldosAutoActivo_()) return [];
  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (e) { return []; }
  try {
    var h = hoja_('SALDOS'), v = datos_('SALDOS'), hoyF = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'), out = [];
    for (var i = 0; i < v.length; i++) {
      var n = txt_(v[i][0]), desde = iso_(v[i][4]), delta = 0, ult = iso_(v[i][6]);
      efs.forEach(function (e) { if (e.c === n && (!desde || e.f >= desde)) { delta += e.v; if (e.f > ult) ult = e.f; } });
      delta = Math.round(delta * 100) / 100;
      if (!delta) continue;
      var antes = num_(v[i][3]), nuevo = Math.round((antes + delta) * 100) / 100;
      h.getRange(i + 2, 4).setValue(nuevo).setNumberFormat('#,##0.00" €"');
      h.getRange(i + 2, 7).setValue(ult > hoyF ? ult : hoyF);
      // Había un descuadre con el banco (columna H) y este cambio lo arregla: queda cuadrado
      if (txt_(v[i][7]) !== '' && Math.abs(nuevo - num_(v[i][7])) < 0.005) h.getRange(i + 2, 8, 1, 2).setValues([['', '']]);
      out.push({ cuenta: n, antes: antes, despues: nuevo });
    }
    SpreadsheetApp.flush();
    return out;
  } finally { try { lock.releaseLock(); } catch (e) {} }
}

/* ═══ Saldos calculados con tus apuntes ═══
   Con «saldos_calculados = SI» en AJUSTES, la columna D de SALDOS es el SALDO DE PARTIDA: lo que había al
   empezar el día de la columna E (la última vez que se comprobó con el banco). El saldo de hoy se calcula
   siempre: partida + todo lo apuntado desde ese día (movimientos personales, libro de la casa y traspasos),
   venga de la app, del atajo, de la voz o escrito a mano en la hoja. Nada se suma ni se resta en la hoja,
   así que no se puede descuadrar por un apunte hecho a mano. La columna J enseña el saldo de hoy. */
/** AJUSTES leídos de la hoja en esta ejecución (nunca de la caché: un interruptor no puede llegar tarde). */
function ajustesHoja_() {
  if (!AJ_SALDOS_) { AJ_SALDOS_ = {}; try { datos_('AJUSTES').forEach(function (r) { if (txt_(r[0])) AJ_SALDOS_[txt_(r[0])] = r[1]; }); } catch (e) {} }
  return AJ_SALDOS_;
}
function saldosCalcOn_(aj) { return txt_((aj || {}).saldos_calculados).toUpperCase() === 'SI'; }
function efectosDe_(movs, casaReg, tras) {
  var out = [], aj = ajustesHoja_(), ccta = txt_(aj.coche_cuenta), ccat = txt_(aj.coche_categoria) || 'Coche 🚙';
  (movs || []).forEach(function (m) {
    efectosMov_(m).forEach(function (e) { out.push(e); });
    // la cuota del coche que apuntas desde otra cuenta es dinero que pasa a la cuenta del coche (Revolut)
    if (ccta && m.tipo === 'Gasto' && txt_(m.cat) === ccat && txt_(m.cta) !== ccta) out.push({ c: ccta, v: Math.abs(num_(m.imp)), f: iso_(m.f) });
  });
  // y cada día de cuota el banco la cobra de esa cuenta
  // (si un mes la apuntaste ya como gasto en esa misma cuenta, ese apunte es el cobro: no se cuenta dos veces)
  if (ccta) {
    var yaMes = {}; (movs || []).forEach(function (m) { if (m.tipo === 'Gasto' && txt_(m.cat) === ccat && txt_(m.cta) === ccta) yaMes[iso_(m.f).slice(0, 7)] = 1; });
    try { CALC_.coche(aj, Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd')).cuotas.forEach(function (q) { if (!yaMes[q.f.slice(0, 7)]) out.push({ c: ccta, v: -q.imp, f: q.f }); }); } catch (e) {}
  }
  (casaReg || []).forEach(function (r) { efectosCasa_(r).forEach(function (e) { out.push(e); }); });
  (tras || []).forEach(function (t) { if (t.de && t.a && t.imp) out.push({ c: t.de, v: -t.imp, f: t.f }, { c: t.a, v: t.imp, f: t.f }); });
  return out;
}
/** Lo apuntado en una cuenta desde una fecha (incluida). */
function sumaDesde_(efs, cuenta, desde) {
  var d = 0; efs.forEach(function (e) { if (e.c === cuenta && (!desde || e.f >= desde)) d += e.v; });
  return Math.round(d * 100) / 100;
}
// ini = primer día del mes financiero: s.ini es lo que había en la cuenta antes de cobrar (resto del mes anterior)
function aplicarCalculo_(saldos, efs, ini) {
  saldos.forEach(function (s) { s.base = s.imp; s.apuntes = sumaDesde_(efs, s.n, s.fecha); s.imp = Math.round((s.base + s.apuntes) * 100) / 100; s.calc = true;
    if (ini) s.ini = Math.round((s.imp - sumaDesde_(efs, s.n, ini)) * 100) / 100; });
}
/** SALDOS!J = saldo de hoy según los apuntes (solo para verlo en la hoja; la app lo calcula ella). */
function escribirSaldosHoy_(d) {
  try {
    if (!saldosCalcOn_(d.ajustes)) return;
    var h = hoja_('SALDOS'), v = datos_('SALDOS'), col = [];
    v.forEach(function (r) { var s = d.saldos.filter(function (x) { return x.n === txt_(r[0]); })[0]; col.push([s ? s.imp : '']); });
    if (txt_(h.getRange(1, 10).getValue()) !== 'Saldo hoy (según tus apuntes)') h.getRange(1, 10).setValue('Saldo hoy (según tus apuntes)');
    if (col.length) h.getRange(2, 10, col.length, 1).setValues(col).setNumberFormat('#,##0.00" €"');
    // préstamo del coche a hoy, para PATRIMONIO
    var pc = CALC_.coche(ajustesHoja_(), d.hoy).pend, ha = hoja_('AJUSTES'), va = datos_('AJUSTES'), fila = -1;
    va.forEach(function (r, i) { if (txt_(r[0]) === 'coche_pendiente_hoy') fila = i + 2; });
    if (fila < 0) ha.appendRow(['coche_pendiente_hoy', pc, 'Préstamo del coche pendiente hoy (lo calcula la app con coche_pendiente, coche_fecha, coche_tin y la cuota; no lo toques)']);
    else ha.getRange(fila, 2).setValue(pc);
  } catch (e) {}
}
/** Tras guardar, editar o borrar un apunte: no se toca la columna D. Devuelve cómo quedan las cuentas
 *  afectadas, marca «al día» y quita el aviso de descuadre si ahora cuadra con el banco. */
function saldosTrasCambio_(efs) {
  var d = leerTodo_(), out = [], hoyF = d.hoy, h = hoja_('SALDOS'), v = datos_('SALDOS');
  var porCta = {}; efs.forEach(function (e) { porCta[e.c] = Math.round(((porCta[e.c] || 0) + e.v) * 100) / 100; });
  d.saldos.forEach(function (s) {
    if (!(s.n in porCta)) return;
    var i = -1; v.forEach(function (r, k) { if (txt_(r[0]) === s.n) i = k; }); if (i < 0) return;
    h.getRange(i + 2, 7).setValue(hoyF);
    if (txt_(v[i][7]) !== '' && Math.abs(s.imp - num_(v[i][7])) < 0.005) h.getRange(i + 2, 8, 1, 2).setValues([['', '']]);
    var delta = s.fecha ? efs.filter(function (e) { return e.c === s.n && e.f >= s.fecha; }).reduce(function (a, e) { return a + e.v; }, 0) : porCta[s.n];
    out.push({ cuenta: s.n, antes: Math.round((s.imp - delta) * 100) / 100, despues: s.imp });
  });
  escribirSaldosHoy_(d);
  SpreadsheetApp.flush();
  return out;
}
/** UNA VEZ, desde el editor: activa los saldos calculados sin cambiar ninguna cifra de hoy.
 *  Para cada cuenta, partida = saldo actual − lo apuntado desde su fecha; así el saldo calculado
 *  sale exactamente el mismo que ahora. Escribe el resultado en el registro de ejecución. */
function activarSaldosCalculados() {
  var d = leerTodo_();
  if (saldosCalcOn_(d.ajustes)) { console.log('Ya estaban activados.'); return; }
  var efs = efectosDe_(d.movs, d.casa.registro, d.traspasos), h = hoja_('SALDOS'), v = datos_('SALDOS'), antes = {};
  v.forEach(function (r, i) {
    var n = txt_(r[0]); if (!n) return;
    var hoyS = num_(r[3]), f = iso_(r[4]), base = Math.round((hoyS - sumaDesde_(efs, n, f)) * 100) / 100;
    antes[n] = hoyS;
    h.getRange(i + 2, 4).setValue(base).setNumberFormat('#,##0.00" €"');
  });
  h.getRange(1, 4, 1, 2).setValues([['Saldo de partida (al empezar el día de la fecha)', 'Fecha (comprobado con el banco)']]);
  AJ_SALDOS_ = null; olvidarContexto_();
  hoja_('AJUSTES').appendRow(['saldos_calculados', 'SI', 'SI: el saldo de cada cuenta se calcula con tus apuntes desde su saldo de partida (SALDOS D-E). Nada se suma a mano']);
  SpreadsheetApp.flush();
  var d2 = leerTodo_(), mal = 0;
  d2.saldos.forEach(function (s) { var ok = Math.abs(s.imp - antes[s.n]) < 0.005; if (!ok) mal++; console.log((ok ? '✓ ' : '✗ ') + s.n + ': antes ' + antes[s.n] + ' · ahora ' + s.imp + ' (partida ' + s.base + ' + apuntes ' + s.apuntes + ')'); });
  escribirSaldosHoy_(d2);
  console.log(mal ? '⚠️ ' + mal + ' cuentas cambian: revisa' : 'Saldos calculados activados: ninguna cifra ha cambiado.');
}

/** Si quedan menos de 90 días de periodos en CONFIG, añade 12 más (del 28 al 27, como los de siempre).
 *  Devuelve true si ha escrito algo. */
var MESES_CONFIG_ = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
function asegurarPeriodos_(P) {
  var ult = P[P.length - 1], lim = Utilities.formatDate(new Date(Date.now() + 90 * 864e5), TZ, 'yyyy-MM-dd');
  if (ult.fin >= lim) return false;
  var lock = LockService.getScriptLock(), tengo = false;
  try { tengo = lock.tryLock(5000); } catch (e) {}
  try {
    var h = hoja_('CONFIG'), fila = 0, v = h.getRange(1, 1, h.getLastRow(), 5).getValues();
    for (var i = 0; i < v.length; i++) if (num_(v[i][0]) === ult.anio && num_(v[i][1]) === ult.mes) fila = i + 1;
    if (!fila) return false;
    var serie = function (y, m, d) { return (Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 864e5; };
    var filas = [], y = ult.anio, m = ult.mes, iniS = serie(+ult.fin.slice(0, 4), +ult.fin.slice(5, 7), +ult.fin.slice(8, 10)) + 1;
    for (var k = 0; k < 12; k++) {
      m++; if (m > 12) { m = 1; y++; }
      var finS = serie(y, m, 27), r = fila + 1 + k;
      filas.push([y, m, MESES_CONFIG_[m - 1], iniS, finS, '=E' + r + '-D' + r + '+1']);
      iniS = finS + 1;
    }
    h.getRange(fila + 1, 1, 12, 6).setValues(filas);
    h.getRange(fila + 1, 4, 12, 2).setNumberFormat('dd/mm/yyyy');
    SpreadsheetApp.flush();
    registrar_('Periodos añadidos', '12 meses más en CONFIG, hasta el 27/' + ('0' + m).slice(-2) + '/' + y, '');
    return true;
  } finally { if (tengo) try { lock.releaseLock(); } catch (e) {} }
}

/* ── Fechas de un mes de nómina ──────────────────────────────
   Cambia cuándo empieza y acaba un periodo de CONFIG. El de antes acaba el día anterior
   al nuevo inicio y el de después empieza el día siguiente al nuevo final, así que nunca
   quedan huecos ni días repetidos. Cada periodo afectado debe quedar con 7 días o más.
   Los apuntes no se tocan: su periodo y su semana salen de la fecha, así que se recolocan solos. */
function cambiarPeriodo(token, anio, mes, iniIso, finIso) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  var ini = fechaValida_(iniIso), fin = fechaValida_(finIso);
  if (!ini || !fin) return { ok: false, error: 'Fecha no válida' };
  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (e) { return { ok: false, error: 'Ocupado, prueba otra vez' }; }
  try {
    var h = hoja_('CONFIG'), n = h.getLastRow(), v = h.getRange(1, 1, n, 5).getValues(), P = [];
    for (var i = 0; i < n; i++) {
      var a = num_(v[i][0]), m = num_(v[i][1]), d0 = iso_(v[i][3]), d1 = iso_(v[i][4]);
      if (a >= 2000 && m >= 1 && m <= 12 && d0 && d1) P.push({ fila: i + 1, anio: a, mes: m, nombre: txt_(v[i][2]), ini: d0, fin: d1 });
    }
    P.sort(function (x, y) { return x.ini < y.ini ? -1 : 1; });
    var k = -1;
    P.forEach(function (x, j) { if (x.anio === num_(anio) && x.mes === num_(mes)) k = j; });
    if (k < 0) return { ok: false, error: 'No encuentro ese mes en CONFIG' };
    var I = iso_(ini), F = iso_(fin), ant = P[k - 1], sig = P[k + 1];
    var dias = function (a, b) { return Math.round((Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10)) - Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10))) / 864e5) + 1; };
    var mas = function (iso, n) { var t = new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) + n * 864e5); return t.toISOString().slice(0, 10); };
    if (dias(I, F) < 7) return { ok: false, error: P[k].nombre + ' tiene que durar al menos 7 días' };
    if (ant && dias(ant.ini, mas(I, -1)) < 7) return { ok: false, error: ant.nombre + ' se quedaría con menos de 7 días' };
    if (sig && dias(mas(F, 1), sig.fin) < 7) return { ok: false, error: sig.nombre + ' se quedaría con menos de 7 días' };
    var serie = function (iso) { return (Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) - Date.UTC(1899, 11, 30)) / 864e5; };
    var pon = function (fila, col, iso) { h.getRange(fila, col).setValue(serie(iso)).setNumberFormat('dd/mm/yyyy'); };
    var antes = P[k].ini + ' → ' + P[k].fin;
    if (I === P[k].ini && F === P[k].fin) return { ok: true, sinCambios: true, d: leerTodo_() };
    if (I !== P[k].ini) { pon(P[k].fila, 4, I); if (ant) pon(ant.fila, 5, mas(I, -1)); }
    if (F !== P[k].fin) { pon(P[k].fila, 5, F); if (sig) pon(sig.fila, 4, mas(F, 1)); }
    SpreadsheetApp.flush();
    registrar_('Fechas de mes cambiadas', P[k].nombre + ' ' + P[k].anio + ': ' + antes + ' ahora ' + I + ' → ' + F);
  } finally { try { lock.releaseLock(); } catch (e) {} }
  return { ok: true, d: leerTodo_() };
}

/** Saldo real de una cuenta. */
/** Pones lo que dice el banco. Si la cuenta la lleva al día la app y no coincide, NO se pisa:
 *  se guarda aparte (columnas H-I de SALDOS) y la app te enseña el descuadre y dónde puede estar.
 *  Cuando corriges el movimiento que faltaba o sobraba, el descuadre desaparece solo.
 *  forzar = «el banco tiene razón»: el saldo pasa a ser el del banco. */
function guardarSaldo(token, cuenta, importe, fechaIso, forzar) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  var imp = importe_(importe, true), f = fechaValida_(fechaIso || Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'));
  if (imp === null) return { ok: false, error: 'Importe no válido' };
  if (!f) return { ok: false, error: 'Fecha no válida' };
  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (e) { return { ok: false, error: 'La hoja está ocupada, prueba otra vez' }; }
  var res = null;
  try {
    var h = hoja_('SALDOS'), v = datos_('SALDOS');
    var dC = leerTodo_(), calc = saldosCalcOn_(dC.ajustes), efsC = calc ? efectosDe_(dC.movs, dC.casa.registro, dC.traspasos) : [];
    for (var i = 0; i < v.length; i++) {
      if (txt_(v[i][0]) !== txt_(cuenta)) continue;
      var sC = dC.saldos.filter(function (x) { return x.n === txt_(cuenta); })[0];
      var app = calc && sC ? sC.imp : num_(v[i][3]), dif = Math.round((app - imp) * 100) / 100, vivo = !!txt_(v[i][6]);
      // con saldos calculados se guarda la PARTIDA: lo del banco menos lo ya apuntado desde esa fecha
      var guardar = calc ? Math.round((imp - sumaDesde_(efsC, txt_(cuenta), iso_(f))) * 100) / 100 : imp;
      if (txt_(h.getRange(1, 8).getValue()) === '') h.getRange(1, 8, 1, 2).setValues([['Saldo del banco (si no cuadra)', 'Visto el']]);
      if (forzar === true || !vivo || Math.abs(dif) < 0.005) {
        h.getRange(i + 2, 4, 1, 2).setValues([[guardar, f]]);
        h.getRange(i + 2, 4).setNumberFormat('#,##0.00" €"'); h.getRange(i + 2, 5).setNumberFormat('dd/mm/yyyy');
        h.getRange(i + 2, 7).setValue(Math.abs(dif) < 0.005 && vivo ? Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd') : '');
        h.getRange(i + 2, 8, 1, 2).setValues([['', '']]);
        if (forzar === true && Math.abs(dif) >= 0.005) registrar_('Saldo ajustado al banco', txt_(cuenta) + ' · la app decía ' + eur_(app) + ' · banco ' + eur_(imp), '');
        res = { ok: true, cuadra: Math.abs(dif) < 0.005, antes: app };
      } else {
        h.getRange(i + 2, 8, 1, 2).setValues([[imp, Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm')]]);
        h.getRange(i + 2, 8).setNumberFormat('#,##0.00" €"');
        registrar_('Descuadre con el banco', txt_(cuenta) + ' · app ' + eur_(app) + ' · banco ' + eur_(imp) + ' · diferencia ' + eur_(dif), '');
        res = { ok: true, descuadre: dif, app: app, banco: imp };
      }
      SpreadsheetApp.flush();
      break;
    }
  } finally { try { lock.releaseLock(); } catch (e) {} }
  if (!res) return { ok: false, error: 'Esa cuenta no existe en SALDOS' };
  res.d = leerTodo_();
  escribirSaldosHoy_(res.d);
  return res;
}

/** Cambia un ajuste que ya existe en la hoja AJUSTES. */
function guardarAjuste(token, clave, valor) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  olvidarContexto_();
  var h = hoja_('AJUSTES'), v = datos_('AJUSTES');
  for (var i = 0; i < v.length; i++) {
    if (txt_(v[i][0]) === txt_(clave)) {
      h.getRange(i + 2, 2).setValue(typeof valor === 'number' && isFinite(valor) ? valor : celda_(valor, 200));
      SpreadsheetApp.flush();
      return { ok: true, d: leerTodo_() };
    }
  }
  return { ok: false, error: 'Ese ajuste no existe' };
}

/** Corrección a mano del colchón de la Nómina (AJUSTES nomina_colchon_ajuste). No mueve dinero ni apunta nada. */
function guardarColchon(token, ajuste, mes) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  if (typeof ajuste !== 'number' || !isFinite(ajuste) || Math.abs(ajuste) > 100000) return { ok: false, error: 'Importe no válido' };
  if (!/^\d{4}-\d{2}$/.test(String(mes))) return { ok: false, error: 'Mes no válido' };
  return guardarAjuste(token, 'nomina_colchon_ajuste', mes + ': ' + Math.round(ajuste * 100) / 100);   // vale solo ese mes
}

/** Gasto fijo de la casa: cambia nombre, periodicidad, coste anual o si está activo.
 *  No toca las columnas de "debe / aportado / pendiente": esas son tus fórmulas. */
function guardarFijoCasa(token, fijo) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  olvidarContexto_();
  fijo = fijo || {};
  var nombre = texto_(fijo.n, 60), anual = importe_(fijo.anual);
  if (!nombre) return { ok: false, error: 'Ponle un nombre' };
  if (anual === null || anual > 100000) return { ok: false, error: 'Coste anual no válido' };
  if (PERIODICIDADES.indexOf(fijo.per) < 0) return { ok: false, error: 'Periodicidad no válida' };
  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (e) { return { ok: false, error: 'La hoja está ocupada, prueba otra vez' }; }
  try {
    var h = hoja_('CASA'), fila = Math.floor(num_(fijo.fila));
    if (!fila) {                                   // alta: primer hueco libre
      for (var r = CASA_FILA_FIJOS; r <= CASA_FILA_FIJOS_FIN; r++) {
        if (!txt_(h.getRange(r, 2).getValue())) { fila = r; break; }
      }
      if (!fila) return { ok: false, error: 'No queda hueco en la tabla de gastos fijos (filas 12 a 23)' };
    }
    if (fila < CASA_FILA_FIJOS || fila > CASA_FILA_FIJOS_FIN) return { ok: false, error: 'Fila fuera de la tabla' };
    h.getRange(fila, 1, 1, 4).setValues([[fijo.activo !== false, celda_(nombre, 60), fijo.per, anual]]);
    h.getRange(fila, 4).setNumberFormat('#,##0.00" €"');
    SpreadsheetApp.flush();
    return { ok: true, d: leerTodo_() };
  } finally { try { lock.releaseLock(); } catch (e) {} }
}

/* ─────────────────────────────────────────────────────────
   9. ASISTENTE: apuntar escribiendo o hablando
   Entiende frases como "ayer 12,50 en Mercadona con Revolut y 40
   de gasolina". Aprende de tu historial qué categoría y qué cuenta
   usas para cada cosa. Nunca apunta nada sin que lo confirmes.
   ───────────────────────────────────────────────────────── */
var MESES_ = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto',
              'septiembre', 'octubre', 'noviembre', 'diciembre'];
var DIAS_ = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
var VACIAS_ = ('he ha han hemos has me te se le lo la los las el un una unos unas de del al a en con por para ' +
  'y o que mi mis tu su sus es era fue este esta eso esto hoy ayer anteayer dia euros euro eur pavos cuenta ' +
  'tarjeta pago pagado pague pagar gastado gaste gasto gastar comprado compre cobrado cobre ingresado ' +
  'ingreso recibido metido meto puesto pongo apuntar apunta apuntame anota anotar movimiento ' +
  'ing pasado pasada ultimo ultima mas tambien ademas total cada dos sobre unos casi solo ' +
  'nocuenta naranja revolut trade republic tr conjunta myinvestor kraken bizum transferencia ' +
  'devuelto devuelve devuelvo invertido invierto aportado aporto ahorrado ahorro guardado apartado cobrado cobran costado ' +
  'hecho hice mandado mande enviado envie hizo mando envio paso pase').split(' ');

/** Minúsculas, sin tildes ni emojis. */
function norm_(s) {
  return String(s === null || s === undefined ? '' : s).toLowerCase().normalize('NFD')
    .replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9€.,/\s-]/g, ' ').replace(/\s+/g, ' ').trim();
}
function limpiaNombre_(s) { return String(s || '').replace(/[^\wÀ-ÿ\s().-]/g, '').replace(/\s+/g, ' ').trim(); }

/* Reglas de partida (el historial manda por encima cuando ya sabe algo). */
/** Paula te devuelve el préstamo de la casa: «Paula me ha pagado lo de todos los meses», «…la cuota del préstamo». */
var PRESTAMO_PAULA_RE_ = /\bpaula\b.{0,40}\b(pagado|paga|pago|devuelto|devuelve|pasado|ingresado|transferido|hecho un bizum)\b.{0,60}\b(prestamo|todos los meses|cada mes|lo del mes|la cuota|su cuota|mensualidad)\b|\b(prestamo|cuota) de paula\b|\bpaula\b.{0,30}\bprestamo\b|\bprestamo\b.{0,30}\bpaula\b/;
/** Tú le prestas dinero a Paula para la casa (así lo apuntas: Ahorro · Ahorro Para Casa). */
var PRESTAR_PAULA_RE_ = /\b(le he prestado|he prestado|prestado|le presto|presto|le preste|preste|le he dejado|le dejo)\b.{0,25}\b(a )?paula\b/;
var REGLAS_ = [
  [/\bingreso_dos\b/, 'ingreso 2', 'Ingreso', 30],
  [/\b(nomina|sueldo|salario|paga extra|ingreso_uno)\b/, 'ingreso 1', 'Ingreso'],
  [/\b(suscripcion|suscripciones|spotify|netflix|hbo|max|disney|prime video|amazon prime|icloud|youtube premium|chatgpt|claude pro|together price|apple one|movistar plus|dazn|filmin)\b/, 'suscripciones', 'Gasto'],
  [PRESTAR_PAULA_RE_, 'ahorro para casa', 'Ahorro', 40],
  [PRESTAMO_PAULA_RE_, 'prestamo paula', 'Ingreso', 40],
  [/\b(he pagado|pague|pagado|adelantado|adelanto|adelante)\b.{0,40}\bpor (paula|mi (madre|padre|hermano|hermana|abuela|abuelo)|[a-z]+ que me lo devuelve)\b|\b(me lo devolvera|me lo devuelve|para que me lo devuelva)\b/, 'adelantos que se compensan', 'Gasto', 30],
  [/\b(paula|[a-z]+) me (ha |han )?(devuelto|devuelve|ha pasado|ha hecho un bizum)\b(?!.{0,40}\bprestamo\b)/, 'adelantos que se compensan', 'Ingreso', 30],
  [/\bintereses?\b/, 'intereses', 'Ingreso'],
  [/\bpaula\b.{0,40}\b(devuelt|devuelve|prestamo|cuota)|\bprestamo\b.{0,20}\bpaula\b/, 'prestamo paula', 'Ingreso'],
  [/\b(gasolina|gasolinera|repsol|cepsa|galp|diesel|gasoil|carburante|repostar|repostado|reposte)\b/, 'gasolina', 'Gasto'],
  [/\bseguro (del? )?coche\b/, 'seguro de coche', null],
  [/\bimpuesto\b.{0,20}\b(vehiculo|coche|circulacion)/, 'pago impuesto de vehiculos', 'Gasto'],
  [/\b(itv|taller|neumaticos?|ruedas|cuota del coche|letra del coche|prestamo del coche|parking|aparcamiento|peaje)\b/, 'coche', 'Gasto'],
  [/\b(mercadona|lidl|lidel|ahorramas|carrefour|alcampo|aldi|eroski|dia market|supermercado|super|la compra|hacer la compra)\b/, 'comida casa', 'Gasto'],
  [/\bcronos\b/, 'cronos'], [/\bofipol\b/, 'ofipol'], [/\bspartan\b/, 'academia spartan'],
  [/\bpsicos\b/, 'academia mundo psicos'], [/\binglespol\b|\bingles\b/, 'inglespol'],
  [/\boposita ?test\b/, 'oposita test'], [/\b(test pmm|pmm)\b/, 'test pmm'],
  [/\b(vacaciones|hotel|vuelo|vuelos|airbnb|booking)\b/, 'vacaciones'],
  [/\b(fiestas|verbena|pueblo)\b/, 'fiestas pueblo'],
  [/\bnavidad\b/, 'regalo navidad'],
  [/\b(regalo|regalos|cumpleanos|cumple)\b/, 'regalos y cumpleanos'],
  [/\b(renta|hacienda|irpf)\b/, 'declaracion de la renta'],
  [/\bimprevistos?\b/, 'imprevistos'],
  [/\bfondo de emergencia\b|\bfondo emergencia\b/, 'fondo emergencia', 'Ahorro'],
  [/\bmacbook\b/, 'ahorro para macbook', 'Ahorro'],
  [/\bmuebles?\b/, 'muebles casa', null],
  [/\bhabitacion\b/, 'proyecto habitacion', null],
  [/\bmyinvestor\b/, 'myinvestor', 'Inversión'],
  [/\bkraken\b/, 'kraken btc', 'Inversión'],
  [/\b(btc|bitcoin|cripto|criptomonedas?)\b/, 'revolut x btc', 'Inversión'],
  [/\b(cine|bar|bares|cerveza|cervezas|copa|copas|cafe|cafes|cena|cenar|cenado|cene|cenamos|comimos|almuerzo|desayuno|comer fuera|restaurante|glovo|ubereats|uber eats|just eat|burger|mcdonalds?|kfc|taco bell|telepizza|pizza|concierto|entradas?|discoteca|tapas|vermut|ocio|chino|kebab|amazon|aliexpress|shein|temu)\b/, 'ocio personal', 'Gasto'],
  [/\b(luz|electricidad|iberdrola|endesa|naturgy)\b/, 'luz'], [/\b(agua|canal de isabel)\b/, 'agua'],
  [/\b(internet|fibra|digi)\b/, 'internet'],
  [/\bcomunidad\b/, 'comunidad'], [/\bibi\b/, 'ibi'], [/\bbasuras?\b/, 'impuesto de basuras'],
  [/\bhipoteca\b/, 'hipoteca'],
  [/\bseguro de vida\b.{0,15}\bpaula\b/, 'seguro de vida paula'], [/\bseguro de vida\b/, 'seguro de vida raul'],
  [/\bseguro (de )?(hogar|casa)\b/, 'seguro de hogar']
];

var CUENTAS_TXT_ = [
  [/\b(no ?cuenta)\b(?! conjunta)/, 'Cuenta NoCuenta ING'],
  [/\b(cuenta )?naranja\b/, 'Cuenta Naranja ING'],
  [/\b(trade republic|trade|tr)\b/, 'Trade Republic'],
  [/\brevolut\b(?! conjunta)/, 'Revolut'],
  [/\bmyinvestor\b/, 'MyInvestor'],
  [/\bkraken\b/, 'Kraken'],
  [/\b(cuenta (de la )?nomina|desde la nomina|con la nomina|en la nomina)\b/, 'Cuenta Nomina ING'],
  [/\bcuenta (de )?ahorro\b/, 'Cuenta Ahorro']
];

/* ── Widget del iPhone ────────────────────────────────────────────────
   El widget lee con Google Sheets una pestaña pequeña, WIDGET (clave | valor). La app escribe aquí
   las cifras exactas del ocio cada vez que calcula; cada apunte nuevo (también desde el atajo o
   Apple Pay) deja el último movimiento y, si es de ocio, lo descuenta al momento. */
var HOJA_WIDGET = 'WIDGET';
var CLAVES_WIDGET_ = ['semana_queda', 'semana_toca', 'semana_llevas', 'semana_n', 'semanas', 'semana_fin',
  'mes_queda', 'mes_total', 'mes_gastado', 'periodo', 'cobro', 'nocuenta',
  'ultimo_texto', 'ultimo_importe', 'ultimo_tipo', 'ultimo_cat', 'ultimo_fecha', 'actualizado', 'sem_toca', 'sem_gastado'];
function hojaWidget_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), h = ss.getSheetByName(HOJA_WIDGET);
  if (!h) {
    h = ss.insertSheet(HOJA_WIDGET, ss.getSheets().length);
    h.getRange(1, 1, CLAVES_WIDGET_.length, 1).setValues(CLAVES_WIDGET_.map(function (k) { return [k]; }));
    h.getRange(1, 3).setValue('No toques esta pestaña: la escribe la app para el widget del iPhone.');
    h.setColumnWidth(1, 140); h.setColumnWidth(2, 260);
  }
  return h;
}
function leerWidget_(h) {
  var v = h.getRange(1, 1, CLAVES_WIDGET_.length, 2).getValues(), o = {};
  v.forEach(function (r) { if (r[0]) o[String(r[0])] = r[1]; });
  return o;
}
function escribirWidget_(cambios) {
  try {
    var h = hojaWidget_(), o = leerWidget_(h);
    Object.keys(cambios).forEach(function (k) { if (CLAVES_WIDGET_.indexOf(k) >= 0) o[k] = cambios[k]; });
    o.actualizado = new Date().toISOString();
    h.getRange(1, 1, CLAVES_WIDGET_.length, 2).setNumberFormat('@')
     .setValues(CLAVES_WIDGET_.map(function (k) { return [k, o[k] === undefined || o[k] === null ? '' : String(o[k])]; }));
  } catch (e) { console.error('widget: ' + e.message); }
}
var r2_ = function (n) { return Math.round((+n || 0) * 100) / 100; };
/** Desde la app: las cifras exactas, tal y como las enseña en Presupuesto. */
function guardarWidget(token, w) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  if (!w || typeof w !== 'object') return { ok: false, error: 'Nada que guardar' };
  escribirWidget_(normalizarWidget_(w));
  avisoOcio_(normalizarWidget_(w), false);
  return { ok: true };
}
/** El servidor calcula las cifras exactas igual que la app (mismo código, copiado por tools/gen_calc.py).
 *  Se usa tras apuntar desde fuera de la app: atajo «Apuntar» y Apple Pay. */
function recalcularWidget_(d) {
  try {
    d = d || leerTodo_();
    var w = CALC_.cifras(d); if (!w) return;
    var c = normalizarWidget_(w);
    // El último movimiento es siempre el primer apunte de tu libro (los nuevos van arriba): si borras o
    // cambias uno, el widget lo refleja en la siguiente actualización.
    var m = (d.movs || []).filter(function (x) { return x.fila; }).sort(function (a, b) { return a.fila - b.fila; })[0];
    var cs = (((d.casa || {}).registro) || []).filter(function (x) { return x.f; })
             .sort(function (a, b) { return a.f < b.f ? 1 : a.f > b.f ? -1 : (b.fila || 0) - (a.fila || 0); })[0];
    if (cs && (!m || String(cs.f).slice(0, 10) > String(m.f).slice(0, 10))) {     // lo último fue de la casa
      c.ultimo_texto = texto_('🏠 ' + (cs.concepto || 'Casa'), 60); c.ultimo_importe = r2_(cs.imp); c.ultimo_tipo = 'Casa · ' + (cs.tipo || '');
      c.ultimo_cat = cs.cat || ''; c.ultimo_fecha = String(cs.f).slice(0, 10);
    } else if (m) { c.ultimo_texto = texto_(m.nota || limpiaNombre_(m.cat || ''), 60); c.ultimo_importe = r2_(m.imp); c.ultimo_tipo = m.tipo || '';
             c.ultimo_cat = limpiaNombre_(m.cat || ''); c.ultimo_fecha = String(m.f || '').slice(0, 10); }
    else { c.ultimo_texto = ''; c.ultimo_importe = ''; c.ultimo_tipo = ''; c.ultimo_cat = ''; c.ultimo_fecha = ''; }
    escribirWidget_(c);
    avisoOcio_(w, true);
  }
  catch (e) { console.error('widget (recalcular): ' + e.message); }
}
/** Mantenimiento (solo desde el editor): compara lo que calcula la app ahora mismo con lo que tiene la
 *  pestaña WIDGET y la deja al día (solo esa pestaña). */
function revisarWidget() {
  var d = leerTodo_(), w = CALC_.cifras(d), h = leerWidget_(hojaWidget_());
  console.log('Hoy: ' + d.hoy + '\nAPP (cálculo de la app):\n' + JSON.stringify(w, null, 1) + '\nPESTAÑA WIDGET:\n' + JSON.stringify(h, null, 1));
  recalcularWidget_(d);
  console.log('WIDGET puesta al día:\n' + JSON.stringify(leerWidget_(hojaWidget_()), null, 1));
  escribirSaldosHoy_(d);   // SALDOS!J y el préstamo del coche de hoy (PATRIMONIO) también al día
  console.log('Saldos de hoy: ' + d.saldos.map(function (x) { return x.n + ' ' + x.imp; }).join(' · ') + ' · coche ' + CALC_.coche(ajustesHoja_(), d.hoy).pend);
}
function normalizarWidget_(w) {
  var c = {};
  ['semana_queda', 'semana_toca', 'semana_llevas', 'mes_queda', 'mes_total', 'mes_gastado', 'nocuenta'].forEach(function (k) { if (isFinite(+w[k])) c[k] = r2_(w[k]); });
  ['semana_n', 'semanas'].forEach(function (k) { if (isFinite(+w[k])) c[k] = Math.max(0, Math.min(6, Math.floor(+w[k]))); });
  ['semana_fin', 'cobro'].forEach(function (k) { if (/^\d{4}-\d{2}-\d{2}$/.test(String(w[k] || ''))) c[k] = String(w[k]); });
  if (w.periodo) c.periodo = texto_(w.periodo, 30);
  ['sem_toca', 'sem_gastado'].forEach(function (k) { if (Array.isArray(w[k])) c[k] = w[k].slice(0, 6).map(function (v) { return r2_(v); }).join(';'); });
  return c;
}
/** Tras guardar apuntes: el último y, si es ocio, lo descuenta ya (la app lo recalcula exacto al abrirla). */
function widgetTrasApunte_(lista, libro) {
  if (!lista || !lista.length) return;
  try {
    var m = lista[lista.length - 1], cambios = {
      ultimo_texto: texto_((libro === 'casa' ? '🏠 ' + (m.concepto || 'Casa') : (m.nota || limpiaNombre_(m.cat || ''))), 60),
      ultimo_importe: r2_(m.imp), ultimo_tipo: libro === 'casa' ? 'Casa · ' + (m.tipo || '') : (m.tipo || ''),
      ultimo_cat: libro === 'casa' ? (m.cat || '') : limpiaNombre_(m.cat || ''), ultimo_fecha: String(m.f || '').slice(0, 10)
    };
    var d = 0;
    if (libro !== 'casa') {
      var ocioCat = norm_(txt_(leerAjustesRapido_().ocio_categoria) || 'Ocio Personal');
      lista.forEach(function (x) {
        if (norm_(x.cat || '') !== ocioCat) return;
        if (x.tipo === 'Gasto') d -= +x.imp || 0; else if (x.tipo === 'Ingreso') d += +x.imp || 0;
      });
      if (d) {
        var o = leerWidget_(hojaWidget_());
        if (o.semana_queda !== '') cambios.semana_queda = r2_(+o.semana_queda + d);
        if (o.semana_llevas !== '') cambios.semana_llevas = r2_(+o.semana_llevas - d);
        if (o.mes_queda !== '') cambios.mes_queda = r2_(+o.mes_queda + d);
        if (o.mes_gastado !== '') cambios.mes_gastado = r2_(+o.mes_gastado - d);
        var k = +o.semana_n, sg = String(o.sem_gastado || '').split(';');
        if (k >= 1 && sg.length >= k && sg[k - 1] !== '') { sg[k - 1] = r2_(+sg[k - 1] - d); cambios.sem_gastado = sg.join(';'); }
      }
    }
    escribirWidget_(cambios);
    if (d) avisoOcio_(leerWidget_(hojaWidget_()), false);
  } catch (e) { console.error('widget: ' + e.message); }
}
function leerAjustesRapido_() {
  var c = CacheService.getScriptCache().get(CTX_INTERP_);
  if (c) { try { return JSON.parse(c).ajustes || {}; } catch (e) {} }
  try { return contextoInterp_().ajustes || {}; } catch (e) { return {}; }
}

/* ── Velocidad del atajo y del asistente sin IA ──────────────────────────
   Para entender una frase no hace falta leer toda la hoja: basta con las categorías, las cuentas,
   la tabla de CASA, las deudas con el ahorro y lo aprendido del historial. Se guarda en la caché
   (6 h) y se renueva cada vez que abres la app o cambias presupuestos, ajustes o la tabla de CASA. */
var CTX_INTERP_ = 'ctx_interp_v1';
function guardarContexto_(d) {
  var ctx = { cats: d.cats, ajustes: d.ajustes, cuentas: d.cuentas, hoy: d.hoy, periodos: d.periodos,
              saldos: (d.saldos || []).map(function (x) { return { n: x.n }; }),
              casa: { cuentas: (d.casa || {}).cuentas, categorias: (d.casa || {}).categorias, personas: (d.casa || {}).personas, fijos: (d.casa || {}).fijos },
              deudasAhorro: d.deudasAhorro || [], prestamos: d.prestamos || [], terminados: d.terminados || {}, _saber: aprender_(d) };
  try { CacheService.getScriptCache().put(CTX_INTERP_, JSON.stringify(ctx), 21600); } catch (e) {}
  return ctx;
}
function contextoInterp_() {
  try { var raw = CacheService.getScriptCache().get(CTX_INTERP_); if (raw) return JSON.parse(raw); } catch (e) {}
  return guardarContexto_(leerTodo_());
}
function olvidarContexto_() { try { CacheService.getScriptCache().remove(CTX_INTERP_); } catch (e) {} }

/** Lo que el historial sabe: palabra → categoría, y por categoría su cuenta y tipo habituales. */
function aprender_(d) {
  var palabras = {}, ctaPorCat = {}, tipoPorCat = {};
  var movs = (d.movs || []).slice(0, 600);
  movs.forEach(function (m) {
    if (m.amb === 'Casa' || /^(Préstamo|Repone): /.test(m.nota || '')) return;   // el nombre de una persona no es una categoría
    var c = m.cat;
    (ctaPorCat[c] = ctaPorCat[c] || {})[m.cta] = (ctaPorCat[c][m.cta] || 0) + 1;
    (tipoPorCat[c] = tipoPorCat[c] || {})[m.tipo] = (tipoPorCat[c][m.tipo] || 0) + 1;
    norm_(m.nota).split(' ').forEach(function (w) {
      if (w.length < 3 || /^\d/.test(w) || VACIAS_.indexOf(w) >= 0 || MESES_.indexOf(w) >= 0) return;
      (palabras[w] = palabras[w] || {})[c] = (palabras[w][c] || 0) + 1;
    });
  });
  function masFrecuente(o) { var k = null, n = -1; for (var x in o) if (o[x] > n) { n = o[x]; k = x; } return k; }
  var cta = {}, tipo = {};
  for (var c in ctaPorCat) cta[c] = masFrecuente(ctaPorCat[c]);
  for (var t in tipoPorCat) tipo[t] = masFrecuente(tipoPorCat[t]);
  return { palabras: palabras, cta: cta, tipo: tipo };
}

function isoDe_(f) { return Utilities.formatDate(f, TZ, 'yyyy-MM-dd'); }
function diaDe_(iso) { var p = iso.split('-'); return new Date(+p[0], +p[1] - 1, +p[2], 12); }
function sumaDias_(iso, n) { var f = diaDe_(iso); f.setDate(f.getDate() + n); return isoDe_(f); }

/** Borra un trozo del texto conservando las posiciones (lo cambia por espacios). */
function tapar_(t, ini, fin) { return t.slice(0, ini) + new Array(fin - ini + 1).join(' ') + t.slice(fin); }

/** Busca una fecha en el texto. Devuelve {iso, texto sin la fecha} o iso nulo. */
function buscarFecha_(t, hoy) {
  var m, iso = null;
  var hoyF = diaDe_(hoy);
  if ((m = /\b(antes de ayer|anteayer)\b/.exec(t))) { iso = sumaDias_(hoy, -2); }
  else if ((m = /\bayer\b/.exec(t))) { iso = sumaDias_(hoy, -1); }
  else if ((m = /(?<!\b(?:a|para) )\b(?:el |este )?(lunes|martes|miercoles|jueves|viernes|sabado|domingo)(?: pasado)?\b/.exec(t))) {
    var obj = DIAS_.indexOf(m[1]), dif = (hoyF.getDay() - obj + 7) % 7;
    iso = sumaDias_(hoy, -(dif === 0 ? 7 : dif));
  }
  else if ((m = new RegExp('\\b(?:el )?(?:dia )?(\\d{1,2}) de (' + MESES_.join('|') + ')(?: de(?:l)? (\\d{4}))?\\b').exec(t))) {
    iso = fechaDia_(+m[1], MESES_.indexOf(m[2]) + 1, m[3] ? +m[3] : null, hoy);
  }
  else if ((m = /\b(\d{1,2})[\/-](\d{1,2})(?:[\/-](\d{2,4}))?\b/.exec(t))) {
    var y = m[3] ? (+m[3] < 100 ? 2000 + +m[3] : +m[3]) : null;
    iso = fechaDia_(+m[1], +m[2], y, hoy);
  }
  else if ((m = /\b(?:el )(?:dia )?(\d{1,2})\b(?!\s*(?:€|euros?|eur\b|con \d|[.,]\d))/.exec(t))) {
    var mesHoy = hoyF.getMonth() + 1, d = +m[1];
    iso = fechaDia_(d, mesHoy, hoyF.getFullYear(), hoy);
    if (iso && iso > hoy) iso = fechaDia_(d, mesHoy === 1 ? 12 : mesHoy - 1, mesHoy === 1 ? hoyF.getFullYear() - 1 : hoyF.getFullYear(), hoy);
  }
  else if ((m = /\bhoy\b/.exec(t))) { iso = hoy; }
  if (m) t = tapar_(t, m.index, m.index + m[0].length);
  return { iso: iso, t: t };
}

function fechaDia_(d, mes, anio, hoy) {
  var y = anio || +hoy.slice(0, 4);
  var f = new Date(y, mes - 1, d, 12);
  if (f.getMonth() !== mes - 1) return null;
  var iso = isoDe_(f);
  if (!anio && iso > hoy) { f.setFullYear(y - 1); iso = isoDe_(f); }
  return iso;
}

/** Importes con su posición. Admite 12 · 12,50 · 12.50 · 1.234,56 · 12 con 50 · 12€. */
function buscarImportes_(t) {
  var re = /(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)(?: con (\d{1,2})\b)?(\s*(?:€|euros?\b|eur\b|pavos\b))?/g, m, l = [];
  while ((m = re.exec(t))) {
    var s = m[1], v;
    if (/\.\d{3}/.test(s) && !/,\d{1,2}$/.test(s) || /\.\d{3}(?:\.|,|$)/.test(s)) v = parseFloat(s.replace(/\./g, '').replace(',', '.'));
    else v = parseFloat(s.replace(',', '.'));
    if (m[2]) v = parseFloat(String(Math.floor(v)) + '.' + (m[2].length === 1 ? m[2] + '0' : m[2]));
    if (!isFinite(v) || v <= 0) continue;
    l.push({ v: Math.round(v * 100) / 100, ini: m.index, fin: m.index + m[0].length, euro: !!m[3] });
  }
  // Con «euros» en la frase, un número sin unidad solo cuenta si empieza otro apunte:
  // «20 euros cena y 10 en gasolina» sí; «2 cafés por 5 euros» no.
  if (l.some(function (x) { return x.euro; })) l = l.filter(function (x) {
    // Fuera solo los que cuentan cosas: «2 cafés», «4 entradas», «3 personas».
    var sig = (/^\s+([a-z]+)/.exec(t.slice(x.fin)) || [])[1] || '';
    return x.euro || !sig || !/s$/.test(sig) || /^(mas|tres|seis|dos|pues|despues|ademas)$/.test(sig);
  });
  return l;
}

/** Trocea el texto en un trozo por importe. */
function trocear_(t, imps) {
  if (imps.length <= 1) return [{ txt: t, imp: imps[0] }];
  var sep = /\s*(?:,|;|\+|\n|\by\b|\bmas\b|\bademas\b|\btambien\b|\bluego\b|\bdespues\b)\s*/g, cortes = [], m;
  while ((m = sep.exec(t))) cortes.push({ ini: m.index, fin: m.index + m[0].length });
  var trozos = [], desde = 0;
  for (var k = 0; k < imps.length; k++) {
    var hasta = t.length;
    if (k < imps.length - 1) {
      var a = imps[k].fin, b = imps[k + 1].ini;
      var entre = cortes.filter(function (c) { return c.ini >= a && c.fin <= b; });
      // descripción detrás del importe ("12 de gasolina y 30 de cine") → corta en el último separador;
      // si no hay separador, a mitad del hueco
      var c = entre.length ? entre[entre.length - 1] : { ini: Math.floor((a + b) / 2), fin: Math.floor((a + b) / 2) };
      hasta = c.ini;
      trozos.push({ txt: t.slice(desde, hasta), imp: imps[k], sig: c.fin });
      desde = c.fin;
    } else trozos.push({ txt: t.slice(desde), imp: imps[k] });
  }
  return trozos;
}

function catPorClave_(cats, clave) {
  for (var i = 0; i < cats.length; i++) if (norm_(cats[i].n).indexOf(clave) === 0) return cats[i].n;
  for (var j = 0; j < cats.length; j++) if (norm_(cats[j].n).indexOf(clave) >= 0) return cats[j].n;
  return null;
}

function tipoDelTexto_(t) {
  if (PRESTAR_PAULA_RE_.test(t)) return 'Ahorro';
  if (PRESTAMO_PAULA_RE_.test(t)) return 'Ingreso';            // lo que Paula te devuelve del préstamo entra, aunque digas dónde lo metes
  // Sacar dinero de una hucha / cuenta de ahorro para gastarlo = retirada (se apunta como gasto de esa hucha)
  if (/\b(saco|sacado|saque|retiro|retirado|retire|cojo|cogido|tiro|tirado|uso|usado|use)\b.{0,25}\b(de|del) (la |el |mi )?(fondo|hucha|ahorro|naranja|trade republic|trade|seguro del coche|dinero del seguro)/.test(t)) return 'Retirada';
  // Bizum: «me han hecho / me ha pasado un bizum», «bizum de Paula» = entra; «he hecho / le mandé un bizum», «bizum a Pedro» = sale
  if (/\b(me (han|ha) (hecho|mandado|enviado|pasado)|me (hizo|mando|envio|paso)|recibido|he recibido)\b.{0,15}\bbizum\b/.test(t) ||
      /\bbizum de (?!\d)[a-z]/.test(t)) return 'Ingreso';
  if (/\b(he hecho|hice|he mandado|mande|he enviado|envie|le (he )?(hecho|mandado|enviado|pasado|hice|mande|envie|pase))\b.{0,15}\bbizum\b/.test(t) ||
      /\bbizum\b.{0,25}\ba (?!la nomina|la nocuenta|la cuenta|mi )[a-z]/.test(t)) return 'Gasto';
  if (/\b(me han cobrado|me cobran|me cobraron|me ha cobrado|cobro de)\b/.test(t)) return 'Gasto';
  if (/\b(repongo|repuesto|reponer|repuse|he repuesto)\b/.test(t) ||
      /\b(devuelvo|he devuelto|devuelto|devolucion)\b.{0,60}\b(ahorro|fondo|naranja|trade|hucha)\b/.test(t)) return 'Devolución';
  if (/\b(invertido|invierto|invertir|inversion|he comprado (acciones|btc|bitcoin|etf|fondos?))\b/.test(t)) return 'Inversión';
  if (/\b(ahorro|ahorrado|ahorrar|ahorro|he metido|meto|apartado|aparto|guardado|guardo|traspaso a|aportado al|aporto al|hucha)\b/.test(t)) return 'Ahorro';
  if (/\b(cobrado|cobro|cobre|me han pagado|me pagan|me han ingresado|me ingresan|he recibido|recibido|me han hecho un bizum|me han devuelto|me devuelven|me ha devuelto|devolucion de|intereses)\b/.test(t) ||
      /\b(cobrado|cobro|cobre|llegado|entrado|ingresado|me han pagado) (la |el )?nomina\b|\bnomina de (enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)\b|^nomina\b/.test(t)) return 'Ingreso';
  if (/\b(pase|pasado|paso|transferi|transferido|traspaso|traspasado|meto|metido|meti|aparto|aparte)\b.{0,40}\b(a|al|en) (la |el |mi )?(cuenta )?(naranja|trade republic|trade|myinvestor|hucha|fondo|ahorro)\b/.test(t)) return 'Ahorro';
  if (/\b(gastado|gaste|gasto|pagado|pague|comprado|compre|compra|me ha costado|cuesta|cobrado por|me han cobrado|cargo)\b/.test(t)) return 'Gasto';
  return null;
}

function cuentaDelTexto_(t) {
  for (var i = 0; i < CUENTAS_TXT_.length; i++) if (CUENTAS_TXT_[i][0].test(t)) return CUENTAS_TXT_[i][1];
  return null;
}

/** Nota corta con lo que queda del trozo. */
function notaDe_(original, trozo) {
  var ws = trozo.replace(/[\d.,€]+/g, ' ').split(/\s+/).filter(function (w) {
    return w && w.length > 1 && VACIAS_.indexOf(w) < 0 && !/^(y|o|mas|ademas|tambien|luego|despues|con)$/.test(w);
  });
  // recuperar las palabras con su forma original (tildes, mayúsculas)
  var orig = String(original).split(/\s+/), salida = [];
  ws.forEach(function (w) {
    for (var i = 0; i < orig.length; i++) if (norm_(orig[i]) === w) { salida.push(orig[i].replace(/[.,;:!?¿¡]+$/, '')); return; }
    salida.push(w);
  });
  var s = salida.join(' ').slice(0, 60).trim();
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
}

/** «… y como nota pones bingo», «nota: cena de empresa», «con la nota regalo de Ana»: lo que dices tras
 *  «nota» va tal cual a la nota. Se cambia en el texto por una marca (zznotaN) que viaja con su trozo. */
var NOTA_RE_ = /(?:\by\s+)?(?:\b(?:pon(?:le|me|es)?|a[ñn]ade|escribe)\s+)?(?:\b(?:como|de|con|con la|en la|en|la|por)\s+)?\b(?:nota|notas|concepto)\b(?:\s+de(?=\s+[a-zA-ZÁÉÍÓÚáéíóúñÑ]))?[\s:,]*(?:(?:pon|pones|ponle|pongas|que ponga|que pone|que diga|di|dice|es|sea)\s+)?/i;
var NOTA_FIN_RE_ = /\s*(?:[.;\n]|,\s*(?=\d)|\s+y\s+(?:luego\s+|otro\s+|otra\s+|tambi[eé]n\s+)?(?=\d)|\s+(?:de|por|son|que son|que es)\s+(?=\d[\d.,]*\s*(?:€|euros?|eur)(?![a-z]))|\s+(?=\d[\d.,]*\s*(?:€|euros?|eur)\s*$))/i;
function notasExplicitas_(texto) {
  var resto = String(texto || ''), out = '', notas = [];
  for (var i = 0; i < 9; i++) {
    var m = NOTA_RE_.exec(resto); if (!m) break;
    var tras = resto.slice(m.index + m[0].length), f = NOTA_FIN_RE_.exec(tras);
    var nota = (f ? tras.slice(0, f.index) : tras).replace(/^[\s«»"'“”]+|[\s«»"'“”.,;:!?]+$/g, '');
    if (!nota) { out += resto.slice(0, m.index + m[0].length); resto = tras; continue; }
    notas.push(celda_(nota.charAt(0).toUpperCase() + nota.slice(1), 200));
    out += resto.slice(0, m.index) + ' zznota' + (notas.length - 1) + ' ';
    resto = f ? tras.slice(f.index) : '';
  }
  return { texto: out + resto, notas: notas };
}
/** La nota dictada de un trozo (o null) y el trozo sin la marca. */
function notaDelTrozo_(s, NX) {
  var m = /zznota(\d)/.exec(s);
  return { nota: m ? NX.notas[+m[1]] : null, s: s.replace(/\s*zznota\d\s*/g, ' ') };
}

/** El dictado del iPhone escribe los números con letras («un euro», «doce con cincuenta», «ciento veinte»).
 *  Se pasan a cifras solo cuando son un importe o una fecha: delante de euros/con/coma/en/de…,
 *  o cuando el número tiene más de una palabra. «Los dos», «entre los dos» o «una vez» no se tocan. */
var NUM_PAL_ = { cero: 0, un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9,
  diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19,
  veinte: 20, veintiun: 21, veintiuno: 21, veintiuna: 21, veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25,
  veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29, treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60,
  setenta: 70, ochenta: 80, noventa: 90, cien: 100, ciento: 100, doscientos: 200, doscientas: 200, trescientos: 300, trescientas: 300,
  cuatrocientos: 400, cuatrocientas: 400, quinientos: 500, quinientas: 500, seiscientos: 600, seiscientas: 600,
  setecientos: 700, setecientas: 700, ochocientos: 800, ochocientas: 800, novecientos: 900, novecientas: 900, mil: 1000 };
function numerosEnLetras_(t) {
  var w = String(t || '').split(' '), out = [], i = 0;
  var esNum = function (x) { return Object.prototype.hasOwnProperty.call(NUM_PAL_, x); };
  while (i < w.length) {
    if (!esNum(w[i])) { out.push(w[i]); i++; continue; }
    var j = i, palabras = [];
    while (j < w.length) {
      if (esNum(w[j])) { palabras.push(w[j]); j++; continue; }
      // «treinta y cinco»: la y solo une decenas con unidades
      if (w[j] === 'y' && palabras.length && /^(treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa)$/.test(palabras[palabras.length - 1]) &&
          j + 1 < w.length && NUM_PAL_[w[j + 1]] >= 1 && NUM_PAL_[w[j + 1]] <= 9) { j++; continue; }
      break;
    }
    var sig = w[j] || '', ant = out.length ? out[out.length - 1] : '';
    var soloUno = palabras.length === 1 && /^(un|uno|una)$/.test(palabras[0]);
    var importe = /^(euros?|eur|€|pavos|con|coma|centimos?)$/.test(sig) || ant === 'con' || ant === 'coma';
    var vale = !/^(los|las|entre|ingreso|nomina|mis|sus|tus)$/.test(ant) &&
               (importe || (!soloUno && (palabras.length > 1 || /^(en|de|del|al|a|para|por|y|,)?$/.test(sig))));
    if (!vale) {
      if (palabras.length > 1 && /^(los|las|entre|ingreso|nomina|mis|sus|tus)$/.test(ant)) { out.push(palabras[0]); i = i + 1; continue; }
      out = out.concat(palabras); i = j; continue;
    }
    var total = 0, cur = 0;
    palabras.forEach(function (p) { var v = NUM_PAL_[p]; if (v === 1000) { total += (cur || 1) * 1000; cur = 0; } else cur += v; });
    out.push(String(total + cur)); i = j;
  }
  return out.join(' ')
    .replace(/\bmy ?inves?tor\b/g, 'myinvestor').replace(/\btrade ?republi(c|ca|k)\b/g, 'trade republic')
    .replace(/\b(vizum|bisum|bizzum|bizums)\b/g, 'bizum').replace(/\brevolu(t|d)\b/g, 'revolut').replace(/\bcraken\b/g, 'kraken')
    .replace(/\b(\d+) coma (\d{1,2})\b/g, '$1,$2')
    .replace(/\b(\d+) (euros?|eur|€) con (\d{1,2})( centimos?)?\b/g, '$1,$3 euros')
    .replace(/\b(\d+) con (\d{1,2}) centimos?\b/g, '$1 con $2');
}

/** El corazón del asistente: texto libre → lista de apuntes propuestos. */
function interpretarTexto_(texto, d, hoy) {
  var NX = notasExplicitas_(texto); texto = NX.texto;
  var original = String(texto || '').slice(0, 500);
  var t = numerosEnLetras_(norm_(original));
  if (!t) return { items: [], dudas: ['No he recibido ningún texto'] };
  var cats = (d.cats || []).filter(function (c) { return c.n; });
  var saber = d._saber || aprender_(d);
  var C = d.casa || {}, ctasCasa = C.cuentas || ['Cuenta NoCuenta ING Conjunta'];

  var fg = buscarFecha_(t, hoy); t = fg.t;
  var fechaGlobal = fg.iso || hoy;
  // Con varios importes, la cuenta y el tipo de la frase entera solo valen si se dicen antes del primero
  // («con la nómina: 10 en X y 20 en Y»); si no, cada trozo usa los suyos y el «ahorro» de uno no se contagia.
  var imps0 = buscarImportes_(t), cab = imps0.length > 1 ? t.slice(0, imps0[0].ini) : t;
  var ctaGlobal = cuentaDelTexto_(cab);
  var tipoGlobal = tipoDelTexto_(cab);
  var casaGlobal = /\b(conjunta|cuenta (de )?casa|cuenta comun|bote|libro de (la )?casa|aportacion|aporto|aportado|aporta|hemos pagado|pagamos|entre los dos|a medias)\b/.test(t);

  t = t.replace(/\bingreso (2|dos)\b/g, 'ingreso_dos').replace(/\bingreso (1|uno)\b/g, 'ingreso_uno');
  var imps = buscarImportes_(t), avisoCuota = null;
  if (!imps.length && PRESTAMO_PAULA_RE_.test(t)) {          // «lo de todos los meses» sin importe = la cuota de AJUSTES
    var cuota = parseFloat(String((d.ajustes || {}).prestamo_cuota || '').replace(',', '.'));
    if (cuota > 0) { t += ' ' + String(cuota).replace('.', ',') + ' euros'; imps = buscarImportes_(t); avisoCuota = 'Importe: la cuota mensual del préstamo (' + eur_(cuota) + ')'; }
  }
  // «He pasado mi parte de la casa» no necesita importe: sale de la tabla de CASA
  var parte = parteCasa_(t, d, fechaGlobal, imps);
  if (parte) return parte;
  if (!imps.length) return { items: [], dudas: ['No veo ningún importe. Dime cuánto, por ejemplo: "12,50 en Mercadona".'] };

  var items = [], dudas = [];
  trocear_(t, imps).forEach(function (tr) {
    var s = tr.txt, imp = tr.imp.v, avisos = [];
    var nd = notaDelTrozo_(s, NX); s = nd.s;
    var notaDicha = nd.nota, palabrasNota = notaDicha ? ' ' + norm_(notaDicha) : '';
    var fs = buscarFecha_(s, hoy), f = fs.iso || fechaGlobal; s = fs.t;
    var sinNum = s.replace(/(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)(?: con \d{1,2})?\s*(€|euros?|eur|pavos)?/g, ' ');
    // «con la nómina», «desde la NoCuenta»… dicen la cuenta, no la categoría: fuera antes de puntuar palabras
    var sinCta = (sinNum + palabrasNota).replace(/\b(con|desde|de|del|en|a|al|por) (la |el |mi )?(cuenta (de (la )?)?)?(nomina|no ?cuenta|naranja|revolut|trade republic|trade|myinvestor|kraken|efectivo|tarjeta)\b/g, ' ');
    // Cada trozo va a su libro. La marca de casa de la frase entera solo se aplica a los
    // trozos que no dicen una cuenta personal (p. ej. "luz 63 y agua 20 con la conjunta").
    var marcaCasa = /\(cuenta conjunta\)\s*$/.test(original);
    var cuentaPersonal = cuentaDelTexto_(s);
    var conceptoCasa = /\b(hipoteca|comunidad|ibi|basuras?|seguro (de )?(hogar|casa)|seguro de vida|luz|agua|internet|fibra)\b/.test(s);
    var esCasa = /\b(conjunta|cuenta (de )?casa|cuenta comun|bote|aportacion|aporto|aportado|aporta|hemos pagado|pagamos|entre los dos|a medias)\b/.test(s) ||
                 (conceptoCasa && /\bpaula\b.{0,25}\b(ha puesto|puesto|pone|ha pasado|pasado|ha ingresado|ingresado|ha transferido|transferido|ha metido|metido|aporta|ha aportado)\b/.test(s)) ||
                 (conceptoCasa && /\b(he puesto|pongo|meto|he metido|mi parte)\b/.test(s)) ||
                 marcaCasa || (casaGlobal && !cuentaPersonal && !esDePersonal_(s));

    if (esCasa) {
      var fijo = fijoDelTexto_(s, C.fijos);
      var tipoC = /\b(aport|ingres|he puesto|ha puesto|metido|transferido|pasado)/.test(s) ? 'Ingreso'
                : /\b(al fondo|ahorro|apartado)\b/.test(s) || (fijo && /imprevist/i.test(fijo.n) && !/\b(pagado|pague|gasto|gastado|recibo|factura)\b/.test(s)) ? 'Ahorro' : 'Gasto';
      // Las aportaciones las hace cada uno; los gastos de la casa son de los dos (Ambos),
      // salvo el seguro de vida, que es de cada uno.
      var quien = tipoC === 'Gasto'
        ? (fijo && /seguro de vida/i.test(norm_(fijo.n)) ? (/paula/.test(norm_(fijo.n)) ? 'Paula' : 'Raúl') : 'Ambos')
        : /\bpaula\b/.test(s) ? 'Paula' : /\b(hemos|los dos|ambos|entre los dos|a medias|pagamos)\b/.test(s) ? 'Ambos' : 'Raúl';
      var ctaC = /\brevolut\b/.test(s) ? (ctasCasa.filter(function (x) { return /revolut/i.test(x); })[0] || ctasCasa[0]) : ctasCasa[0];
      var catC = /\bfondo\b/.test(s) && (C.categorias || []).indexOf('Fondo de Emergencia') >= 0 ? 'Fondo de Emergencia' : ((C.categorias || [])[0] || 'Gasto Casa');
      if ((C.personas || []).indexOf(quien) < 0) quien = (C.personas || ['Raúl'])[0];
      items.push({ libro: 'casa', f: f, tipo: tipoC, cat: catC, cta: ctaC, imp: imp,
                   concepto: notaDicha || (fijo ? fijo.n : (notaDe_(original, sinNum.replace(/\b(conjunta|casa|bote|aportacion|aporto|aportado|aporta|hemos|pagamos|entre|los|dos|medias|paula|raul)\b/g, ' ')) || 'Gasto de casa')),
                   quien: quien, nx: notaDicha ? 1 : 0, confianza: fijo ? 'alta' : 'media', avisos: avisos });
      return;
    }

    // categoría: reglas + historial
    var puntos = {}, tipoRegla = {};
    var sReg = s.replace(/\b(con|desde|de|del|en|a|al|por) (la |el |mi )?(cuenta (de (la )?)?)?nomina\b/g, ' ');   // «con la nómina» es la cuenta, no un ingreso
    REGLAS_.forEach(function (r) {
      if (r[0].test(sReg)) { var c = catPorClave_(cats, r[1]); if (c) { puntos[c] = (puntos[c] || 0) + (r[3] || 4); if (r[2] && !tipoRegla[c]) tipoRegla[c] = r[2]; } }
    });
    // Las categorías que has creado tú en la app mandan cuando dices su nombre (el historial aún no las conoce)
    var limpioN = function (x) { return ' ' + norm_(x).replace(/[^a-z0-9]+/g, ' ').replace(/\b(de|del|la|el|los|las|para|en)\b/g, ' ').replace(/\s+/g, ' ').trim() + ' '; }, fraseN = limpioN(sReg);
    txt_((d.ajustes || {}).categorias_nuevas).split(';').forEach(function (n) {
      n = n.trim(); if (n && limpioN(n).trim() && catBloque_(cats, n) && fraseN.indexOf(limpioN(n)) >= 0) puntos[n] = (puntos[n] || 0) + 20 + n.length;
    });
    sinCta.split(' ').forEach(function (w) {
      var h = saber.palabras[w]; if (!h) return;
      var tot = 0; for (var c in h) tot += h[c];
      for (var c2 in h) puntos[c2] = (puntos[c2] || 0) + Math.min(5, h[c2]) * (h[c2] / tot) * 1.5;
    });
    var cat = null, mejor = 0;
    for (var c in puntos) if (puntos[c] > mejor) { mejor = puntos[c]; cat = c; }

    var tipo = tipoDelTexto_(s) || tipoGlobal, retirada = false;
    // «Traspaso de 200 a la cuenta de Trade Republic»: llevar dinero a una cuenta de ahorro o inversión es un
    // ahorro (o inversión) que sale de la Nómina, aunque tu historial asocie la palabra «traspaso» a otra cosa.
    var ctaDest = cuentaDelTexto_(s), aHucha = ctaDest && /Trade|Naranja|MyInvestor|Kraken/.test(ctaDest) &&
        /\b(traspas\w*|transfer\w*|pase|paso|pasado|pasar|mand\w*|envi\w*|meto|metido|meti|aparto|apartado|ahorro|ahorrado)\b/.test(s) &&
        !/\b(saco|sacado|saque|retiro|retirado|me ha (pagado|devuelto|hecho)|me han|devolucion|devuelve|prestamo)\b/.test(s);
    if (aHucha && tipo !== 'Ingreso' && tipo !== 'Retirada' && tipo !== 'Devolución') {
      tipo = /MyInvestor|Kraken/.test(ctaDest) ? 'Inversión' : 'Ahorro';
      if (!cat || catBloque_(cats, cat) !== 'ahorro') {
        var claveH = /Naranja/.test(ctaDest) ? 'ahorro ing' : /MyInvestor/.test(ctaDest) ? 'myinvestor' : /Kraken/.test(ctaDest) ? 'kraken' : 'ahorro trade republic';
        cat = catPorClave_(cats, claveH) || cat; mejor = Math.max(mejor, 3);
      }
    }
    if (tipo === 'Retirada') { retirada = true; tipo = 'Gasto'; }
    // Pagar algo con el dinero de una hucha (p. ej. «he pagado el seguro del coche») también es retirada
    if (!retirada && tipo === 'Gasto' && cat && catBloque_(cats, cat) === 'ahorro' && !/muebles/i.test(cat) &&
        /\b(he pagado|pague|pagado|me han cobrado|me cobran|cobrado|recibo|cargo)\b/.test(s)) retirada = true;
    if (!retirada && cat && tipoRegla[cat] && (!tipo || (tipo === 'Gasto' && /^(Inversión|Ahorro)$/.test(tipoRegla[cat])))) tipo = tipoRegla[cat];
    // El seguro del coche se ahorra cada mes (≈50 €) y se paga una vez al año: un importe grande es el pago, no el ahorro
    if (!retirada && cat && /seguro de coche/i.test(cat) && !/\b(ahorro|ahorrado|meto|metido|aparto|apartado|paso|pasado)\b/.test(s)) {
      var pm = 0; cats.forEach(function (c) { if (c.n === cat) pm = +c.p || 0; });
      if (pm && imp > pm * 3) { retirada = true; tipo = 'Gasto'; }
    }
    if (retirada && cat && catBloque_(cats, cat) !== 'ahorro') {
      var porCta = /naranja/.test(s) ? 'ahorro ing' : /trade/.test(s) ? 'ahorro trade republic' : /seguro/.test(s) ? 'seguro de coche' : 'fondo emergencia';
      cat = catPorClave_(cats, porCta) || cat;
    }
    if (retirada && !cat) cat = catPorClave_(cats, /naranja/.test(s) ? 'ahorro ing' : 'fondo emergencia');
    if (!tipo && cat) tipo = saber.tipo[cat] || (/^(ingreso|traspaso)$/.test(catBloque_(cats, cat)) ? 'Ingreso' : catBloque_(cats, cat) === 'ahorro' ? 'Ahorro' : 'Gasto');
    tipo = tipo || 'Gasto';
    // La categoría tiene que casar con el tipo: un gasto no va a una categoría de ingresos ni al revés
    // (p. ej. «he hecho un bizum a Pedro»: la palabra bizum suele salir en ingresos de tu historial).
    if (cat && tipo === 'Gasto' && catBloque_(cats, cat) === 'ingreso') { cat = null; mejor = 0; }
    if (cat && tipo === 'Ingreso' && !/^(ingreso|traspaso)$/.test(catBloque_(cats, cat))) { cat = null; mejor = 0; }
    if (cat && /^(Ahorro|Inversión|Devolución)$/.test(tipo) && catBloque_(cats, cat) !== 'ahorro') { cat = null; mejor = 0; }
    if (!cat) {
      var ctaVista = cuentaDelTexto_(s) || ctaGlobal || '';
      var porCuenta = /Naranja/.test(ctaVista) ? 'ahorro ing' : /Trade/.test(ctaVista) ? (tipo === 'Inversión' ? 'trade republic' : 'ahorro trade republic')
                    : /MyInvestor/.test(ctaVista) ? 'myinvestor' : /Kraken/.test(ctaVista) ? 'kraken' : '';
      if (porCuenta && /^(Ahorro|Inversión|Devolución)$/.test(tipo) && catPorClave_(cats, porCuenta)) { cat = catPorClave_(cats, porCuenta); mejor = 2; }
      else {
        var porTipo = { 'Ingreso': 'ingreso otros', 'Ahorro': 'ahorro ing', 'Inversión': 'trade republic', 'Devolución': 'ahorro ing' };
        cat = catPorClave_(cats, porTipo[tipo] || 'ocio personal') || cats[0].n;
        avisos.push('No estoy seguro de la categoría');
      }
    }
    var ctaDeCat = /revolut/i.test(cat) ? 'Revolut' : /kraken/i.test(cat) ? 'Kraken' : /myinvestor/i.test(cat) ? 'MyInvestor' : /trade republic/i.test(cat) ? 'Trade Republic' : null;
    if (ctaDeCat && (d.cuentas || []).indexOf(ctaDeCat) < 0) ctaDeCat = null;
    var cta = cuentaDelTexto_(s) || ctaGlobal || saber.cta[cat] || ctaDeCat ||
              (catBloque_(cats, cat) === 'ocio' ? (d.ajustes || {}).ocio_cuenta : (d.ajustes || {}).nomina_cuenta) ||
              (d.cuentas || [])[0];
    if (retirada) avisos.push('Retirada de «' + limpiaNombre_(cat) + '»: cuenta como gasto y queda para reponer');
    items.push({ libro: 'personal', f: f, tipo: tipo, cat: cat, cta: cta, imp: imp,
                 nota: notaDicha || String(notaDe_(original.replace(/\s*zznota\d\s*/g, ' '), sinNum) || limpiaNombre_(cat)).replace(/ingreso_dos/i, 'Ingreso 2').replace(/ingreso_uno/i, 'Ingreso 1'), per: 'Raúl', nx: notaDicha ? 1 : 0,
                 confianza: mejor >= 3 ? 'alta' : mejor >= 1 ? 'media' : 'baja', avisos: avisos });
  });
  if (avisoCuota && items.length) dudas.push(avisoCuota);
  return { items: items, dudas: dudas };
}

/** «He pasado mi parte de la casa (784,40)» / «Paula ha pasado su parte de la casa»: una aportación por
 *  cada gasto fijo activo con lo que le toca a cada uno según la tabla de CASA (sus fórmulas), y en tu
 *  libro personal el gasto «Gastos Casa» que sale de la Nómina. Igual que lo apuntas a mano. */
function parteCasa_(t, d, f, imps) {
  // «785 gastos casa», «he pasado 785 a la casa», «traspaso de la nómina a la conjunta»: un solo importe y desde la Nómina
  var paso = imps.length === 1 && !/\b(paula|revolut|naranja|trade|efectivo|nocuenta)\b/.test(t) &&
    (/\bgastos (de (la )?)?casa\b/.test(t) || (/\b(pasad[oa]|paso|traspas\w*|transf\w*|metido|ingresado)\b/.test(t) && /\ba (la )?(cuenta )?(de (la )?)?(casa|conjunta)\b/.test(t)));
  if (!paso && !/\b(mi|su|la) parte (de (la )?casa|de los gastos( de (la )?casa)?|del mes de (la )?casa)\b|\bparte de la casa\b|\b(aportacion|aportaciones) (de|del mes|de la casa)\b/.test(t)) return null;
  var C = d.casa || {}, fijos = (C.fijos || []).filter(function (x) { return x.activo; });
  if (!fijos.length) return null;
  var paula = /\bpaula\b/.test(t) && !/\bmi parte\b/.test(t);
  var quien = paula ? 'Paula' : 'Raúl', cta = (C.cuentas || ['Cuenta NoCuenta ING Conjunta'])[0];
  if ((C.personas || []).indexOf(quien) < 0) return null;
  var items = [], tot = 0, catFondo = (C.categorias || []).indexOf('Fondo de Emergencia') >= 0 ? 'Fondo de Emergencia' : null;
  fijos.forEach(function (x) {
    var v = Math.round((paula ? x.debeP : x.debeR) * 100) / 100; if (!(v > 0)) return;
    var fondo = /imprevist/i.test(x.n) && catFondo;
    items.push({ libro: 'casa', f: f, tipo: fondo ? 'Ahorro' : 'Ingreso', cat: fondo ? catFondo : ((C.categorias || [])[0] || 'Gasto Casa'),
                 cta: cta, imp: v, concepto: x.n, quien: quien, confianza: 'alta', avisos: [] });
    tot += v;
  });
  tot = Math.round(tot * 100) / 100;
  var dicho = imps.length ? imps[0].v : tot, dudas = [];
  if (Math.abs(dicho - tot) > 0.05) dudas.push('Has dicho ' + eur_(dicho) + ' pero según la tabla de CASA ' + (paula ? 'a Paula' : 'te') + ' toca ' + eur_(tot) + '. Lo reparto con la tabla.');
  if (!paula) {
    var cats = d.cats || [], cg = null; cats.forEach(function (c) { if (!cg && /^gastos casa/i.test(norm_(c.n))) cg = c.n; });
    var A = d.ajustes || {};
    if (cg) items.unshift({ libro: 'personal', f: f, tipo: 'Gasto', cat: cg, cta: txt_(A.nomina_cuenta) || 'Cuenta Nomina ING', imp: dicho,
                            nota: 'Mi parte de la casa', per: 'Raúl', confianza: 'alta', avisos: [] });
  }
  if (!paula && items[0] && items[0].libro === 'personal') {      // al guardarlo se reparte solo (repartirParteCasa_)
    var F = null; try { F = parteCasaFalta_(d, 'Raúl', f); } catch (e) {}
    if (F && !imps.length) items[0].imp = F.tot;
    if (F) { items[0].nota = 'Mi parte de la casa · ' + MESES_[+F.mes.slice(5) - 1]; dudas = Math.abs(items[0].imp - F.tot) > 1 ? ['Te toca ' + eur_(F.tot) + ' y has dicho ' + eur_(items[0].imp)] : []; }
    items = [items[0]];
  }
  return { items: items, dudas: dudas };
}

/** El gasto fijo de la casa del que habla el texto: el que más palabras suyas aparecen («seguro de vida de Paula»
 *  es el seguro de vida de Paula, no el de hogar). Empate en el seguro de vida sin nombre = el tuyo. */
var SINONIMOS_FIJOS_ = { luz: 'luz|electricidad|repsol|iberdrola|endesa|naturgy', agua: 'agua|canal', internet: 'internet|fibra|digi|wifi',
  basuras: 'basuras?', comunidad: 'comunidad', hipoteca: 'hipoteca|cuota del piso', ibi: 'ibi', imprevistos: 'imprevistos?|fondo' };
function fijoDelTexto_(s, fijos) {
  var mejor = null, pts = 0;
  (fijos || []).forEach(function (x) {
    var ws = norm_(x.n).split(' ').filter(function (w) { return w.length > 2 && !/^(del|las|los|una|casa)$/.test(w); }), n = 0;   // «casa» sale en todo: no distingue
    ws.forEach(function (w) { if (new RegExp('\\b(' + (SINONIMOS_FIJOS_[w] || w) + ')\\b').test(s)) n++; });
    if (!n) return;
    var p = n + n / ws.length + (/raul/.test(norm_(x.n)) ? 0.01 : 0);    // empate: el tuyo
    if (p > pts) { pts = p; mejor = x; }
  });
  return mejor;
}

/** ¿El trozo habla de algo claramente personal (cine, gasolina, nómina…) y no de la casa? */
var CLAVES_CASA_ = ['luz', 'agua', 'internet', 'comunidad', 'ibi', 'impuesto de basuras', 'hipoteca', 'seguro de vida', 'seguro de hogar', 'muebles casa', 'comida casa'];
function esDePersonal_(s) {
  return REGLAS_.some(function (r) { return r[0].test(s) && CLAVES_CASA_.indexOf(r[1].replace(/ (paula|raul)$/, '')) < 0; });
}

function catBloque_(cats, n) { for (var i = 0; i < cats.length; i++) if (cats[i].n === n) return cats[i].b; return ''; }

function eur_(n) { return (Math.round(n * 100) / 100).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ' €'; }

/* ── Voz: frases naturales para que el atajo las lea en alto ── */
var MESES_VOZ_ = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
function sinEmoji_(s) { return String(s || '').replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}\u{2190}-\u{21FF}\u{2700}-\u{27BF}]/gu, '').replace(/[«»"·]/g, ' ').replace(/\s+/g, ' ').trim(); }
function eurosVoz_(n) {
  var v = Math.round(Math.abs(+n || 0) * 100), e = Math.floor(v / 100), c = v % 100;
  return (e === 1 ? 'un euro' : e + ' euros') + (c ? ' con ' + c : '');
}
function cuentaVoz_(c) {
  c = String(c || '');
  return /nomina/i.test(norm_(c)) ? 'la Nómina' : /conjunta/i.test(c) ? 'la cuenta conjunta' : /nocuenta/i.test(norm_(c)) ? 'la NoCuenta' :
         /naranja/i.test(c) ? 'la Naranja' : /^efectivo$/i.test(c) ? 'efectivo' : sinEmoji_(c.replace(/^Cuenta /, '').replace(/ ING$/, ''));
}
function cuandoVoz_(f, hoy) {
  if (f === hoy) return 'hoy';
  if (f === sumaDias_(hoy, -1)) return 'ayer';
  return 'el ' + (+f.slice(8, 10)) + ' de ' + MESES_VOZ_[+f.slice(5, 7) - 1];
}
function vozItems_(items, hoy) {
  var art = { Gasto: 'un gasto', Ingreso: 'un ingreso', Ahorro: 'un ahorro', 'Inversión': 'una inversión', 'Devolución': 'una devolución', Traspaso: 'un traspaso' };
  var frases = items.map(function (x) { return fraseVoz_(x) + (x.nx && (x.nota || x.concepto) ? ', con la nota ' + sinEmoji_(x.nota || x.concepto) : ''); });
  function fraseVoz_(x) {
    if (x.libro === 'traspaso') return 'un traspaso de ' + eurosVoz_(x.imp) + ' de ' + cuentaVoz_(x.origen) + ' a ' + cuentaVoz_(x.destino) + ', ' + cuandoVoz_(x.f, hoy);
    if (x.libro === 'casa') return (art[x.tipo] || x.tipo) + ' de la casa de ' + eurosVoz_(x.imp) + ' en ' + sinEmoji_(x.concepto) + (x.quien ? ', de ' + x.quien : '');
    if (/^(Ahorro|Inversión)$/.test(x.tipo) && !/nomina|nómina/i.test(x.cta))
      return (art[x.tipo] || x.tipo) + ' de ' + eurosVoz_(x.imp) + ' de la Nómina a ' + cuentaVoz_(x.cta).replace(/^(la|el) /, '') + ', en ' + sinEmoji_(limpiaNombre_(x.cat)) + ', ' + cuandoVoz_(x.f, hoy);
    return (art[x.tipo] || x.tipo) + ' de ' + eurosVoz_(x.imp) + ' en ' + sinEmoji_(limpiaNombre_(x.cat)) + ', con ' + cuentaVoz_(x.cta) + ', ' + cuandoVoz_(x.f, hoy);
  }
  if (frases.length > 6) {
    var tot = items.reduce(function (s, x) { return s + (+x.imp || 0); }, 0);
    return frases.length + ' movimientos que suman ' + eurosVoz_(tot) + '. El primero es ' + frases[0];
  }
  var ORD = ['Primero', 'Segundo', 'Tercero', 'Cuarto', 'Quinto', 'Sexto'];
  return frases.length === 1 ? frases[0] : frases.length + ' movimientos. ' + frases.map(function (f, i) { return ORD[i] + ', ' + f; }).join('. ');
}
/** Tras apuntar: lo que te queda de ocio, leído de la pestaña WIDGET (ya recalculada). */
function ocioVoz_() {
  try {
    var o = leerWidget_(hojaWidget_()), q = parseFloat(o.semana_queda), m = parseFloat(o.mes_queda);
    if (!isFinite(q)) return '';
    return (q < 0 ? ' Esta semana te has pasado ' + eurosVoz_(q) + ' de ocio' : ' Te quedan ' + eurosVoz_(q) + ' de ocio esta semana') +
           (isFinite(m) ? ' y ' + eurosVoz_(m) + ' en el mes.' : '.');
  } catch (e) { return ''; }
}

function resumenItems_(items, hoy) {
  return items.map(function (x) {
    var cuando = x.f === hoy ? 'hoy' : x.f === sumaDias_(hoy, -1) ? 'ayer' : x.f.slice(8, 10) + '/' + x.f.slice(5, 7);
    return (x.libro === 'casa' ? '🏠 ' + x.tipo + ' en la casa' : x.tipo) + ' · ' + eur_(x.imp) + ' · ' +
           limpiaNombre_(x.libro === 'casa' ? x.concepto : x.cat) + ' · ' + x.cta.replace(/^Cuenta /, '') + ' · ' + cuando +
           (x.libro === 'casa' ? ' · ' + x.quien : (x.nota ? ' · «' + x.nota + '»' : ''));
  }).join('\n');
}

/** Resumen para leer de un vistazo (alerta del atajo y pantalla del modo voz): un bloque por movimiento,
 *  una línea por dato, con un icono que dice qué es cada cosa. */
function pantallaItems_(items, hoy) {
  var ic = { Gasto: '➖', Ingreso: '➕', Ahorro: '🐷', 'Inversión': '📈', 'Devolución': '↩️', Traspaso: '🔁' };
  var cuando = function (f) { return !f ? '' : f === hoy ? 'Hoy' : f === sumaDias_(hoy, -1) ? 'Ayer' : f.slice(8, 10) + '/' + f.slice(5, 7) + '/' + f.slice(0, 4); };
  var cta = function (c) { return String(c || '').replace(/^Cuenta /, ''); };
  return items.map(function (x, i) {
    var n = items.length > 1 ? (i + 1) + ') ' : '', l = [];
    if (x.libro === 'traspaso') {
      l.push(n + '🔁 Traspaso · ' + eur_(x.imp));
      l.push('🏦 ' + nombreCorto_(x.origen).replace(/^Nomina$/, 'Nómina') + ' → ' + nombreCorto_(x.destino).replace(/^Nomina$/, 'Nómina'));
    } else if (x.libro === 'casa') {
      l.push(n + '🏠 ' + x.tipo + ' de la casa · ' + eur_(x.imp));
      l.push('📂 ' + limpiaNombre_(x.concepto || x.cat));
      if (x.quien) l.push('👤 ' + x.quien);
      l.push('🏦 ' + cta(x.cta));
    } else {
      l.push(n + (ic[x.tipo] || '•') + ' ' + x.tipo + ' · ' + eur_(x.imp));
      l.push('📂 ' + limpiaNombre_(x.cat));
      // Ahorro o inversión hacia otra cuenta: el dinero sale de la Nómina (así lo cuentan los saldos)
      var nm = function (c) { return cta(c).replace(/^Nomina ING$/, 'Nómina').replace(/ ING$/, ''); };
      l.push('🏦 ' + (x.de ? (x.tipo === 'Gasto' ? nm(x.cta) + ' → ' + nm(x.de) : nm(x.de) + ' → ' + nm(x.cta))
                         : /^(Ahorro|Inversión)$/.test(x.tipo) && !/nomina|nómina/i.test(x.cta) ? 'Nómina → ' + nm(x.cta) : cta(x.cta)));
    }
    l.push('📅 ' + cuando(x.f));
    if (x.nota && x.libro !== 'casa' && !(x.libro === 'traspaso' && !x.nx)) l.push('📝 ' + x.nota);
    if (x.deudaN) l.push('↩️ Repone en Ahorro: «' + x.deudaN + '»');
    var dd = destinoItem_(x); if (dd) l.push(dd.aviso ? '⚠️ ' + dd.aviso : '📊 ' + dd.txt);
    (x.avisos || []).forEach(function (a) { l.push('⚠️ ' + a); });
    return l.join('\n');
  }).join('\n\n');
}
/** A qué parte del mes va un apunte, con la misma regla que la app (destinoMov, copiada en CALC_). */
function destinoItem_(x) {
  if (x.libro === 'traspaso') return { txt: 'Entre tus cuentas: no toca tu presupuesto' };
  if (x.libro === 'casa') return { txt: 'Libro de la casa: no toca tu presupuesto' };
  try {
    var ctx = contextoInterp_(), nota = x.nota || '';
    if (x.deuda) {
      var q = (ctx.deudasAhorro || []).filter(function (y) { return y.fila === x.deuda; })[0];
      if (q) nota = notaDeuda_(q, x.paula);
    }
    return CALC_.destino({ tipo: x.tipo, cat: x.cat, cta: x.cta, nota: nota, f: x.f, amb: 'Personal' }, ctx);
  } catch (e) { return null; }
}
/** Tras apuntar: lo que queda de ocio, para la pantalla. */
function ocioPantalla_() {
  try {
    var o = leerWidget_(hojaWidget_()), q = parseFloat(o.semana_queda), m = parseFloat(o.mes_queda);
    if (!isFinite(q)) return '';
    return '\n🎉 Ocio: ' + (q < 0 ? 'te has pasado ' + eur_(-q) + ' esta semana' : 'te quedan ' + eur_(q) + ' esta semana') + (isFinite(m) ? ' · ' + eur_(m) + ' en el mes' : '');
  } catch (e) { return ''; }
}

/** Desde la app: interpreta sin guardar. */
function interpretar(token, texto) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  if (typeof texto !== 'string' || !texto.trim()) return { ok: false, error: 'Escribe o di qué ha pasado' };
  var d = contextoInterp_(), hoy = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  var r = entender_(texto, d, hoy);
  if (!r.items.length) return { ok: false, error: r.dudas[0] || 'No lo he entendido' };
  return { ok: true, items: r.items, resumen: resumenItems_(r.items, hoy),
           voz: 'He entendido ' + vozItems_(r.items, hoy) + '.' + (r.dudas && r.dudas.length ? ' Ojo: ' + sinEmoji_(r.dudas.join('. ')) + '.' : '') + ' ¿Lo apunto?' };
}

/** Guarda lo confirmado: lo de la casa en CASA y lo personal en MOVIMIENTOS. */
function apuntar(token, items) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  if (!Array.isArray(items) || !items.length) return { ok: false, error: 'Nada que apuntar' };
  if (items.length > 50) return { ok: false, error: 'Demasiados apuntes de golpe (máximo 50)' };
  items = items.map(traspasoEsParte_);
  var conDeuda = items.filter(function (x) { return x && x.deuda && x.libro !== 'casa' && x.libro !== 'traspaso' && x.tipo === 'Devolución'; });
  for (var cd = 0; cd < conDeuda.length; cd++) {         // reponerDeuda marca la deuda y apunta la devolución
    var rd = reponerDeuda(token, conDeuda[cd].deuda, conDeuda[cd].imp, conDeuda[cd].paula);
    if (!rd.ok) return rd;
  }
  if (conDeuda.length) {
    items = items.filter(function (x) { return conDeuda.indexOf(x) < 0; });
    if (!items.length) return { ok: true, n: conDeuda.length, saldos: [] };
  }
  var casa = items.filter(function (x) { return x && x.libro === 'casa'; });
  var tras = items.filter(function (x) { return x && x.libro === 'traspaso'; });
  var pers = items.filter(function (x) { return x && x.libro !== 'casa' && x.libro !== 'traspaso'; });
  var r = { ok: true, n: 0 }, sal = [], hecho = [];
  // Los traspasos se validan antes de guardar nada: dos cuentas tuyas distintas e importe válido
  var ctas = columna_('SALDOS', 1);
  for (var i = 0; i < tras.length; i++) {
    var x0 = tras[i];
    if (ctas.indexOf(txt_(x0.origen)) < 0 || ctas.indexOf(txt_(x0.destino)) < 0 || txt_(x0.origen) === txt_(x0.destino)) return { ok: false, error: 'Un traspaso necesita dos cuentas tuyas distintas' };
    if (!importe_(x0.imp) || !fechaValida_(x0.f)) return { ok: false, error: 'Traspaso con importe o fecha no válidos' };
  }
  // Compatibilidad: si viene «Gastos Casa» no se guardan aparte sus aportaciones, porque se reparte solo
  if (pers.some(esParteCasa_)) casa = casa.filter(function (x) { return x.quien !== 'Raúl' || x.tipo === 'Gasto'; });
  if (casa.length) {
    r = anidado_(function () { return guardarCasa(token, casa.map(function (x) { return { f: x.f, concepto: x.concepto, cat: x.cat, tipo: x.tipo, imp: x.imp, cta: x.cta, quien: x.quien }; })); });
    if (!r.ok) return { ok: false, error: r.error, d: datosFinal_() };
    hecho.push('casa');
  }
  if (pers.length) {
    var r2 = anidado_(function () { return guardarMovimientos(token, pers.map(function (x) { return { f: x.f, tipo: x.tipo, cat: x.cat, cta: x.cta, imp: x.imp, per: 'Raúl', nota: x.nota, de: x.de || '', reparto: x.reparto }; })); });
    if (!r2.ok) return { ok: false, error: hecho.length ? 'Lo de la casa se ha guardado, pero lo personal no: ' + r2.error : r2.error, d: datosFinal_() };
    sal = r2.saldos || []; hecho.push('personal');
  }
  if (tras.length) {
    var t3 = tras.map(function (x) { return { f: x.f, origen: txt_(x.origen), destino: txt_(x.destino), imp: importe_(x.imp), nota: x.nota }; });
    var r3 = agenteGuardarTraspasos_(t3);
    if (!r3.ok) return { ok: false, error: (hecho.length ? 'Lo demás se ha guardado, pero el traspaso no: ' : '') + r3.error, d: datosFinal_() };
    sal = sal.concat(agenteMoverSaldos_((r3.items || []).map(function (x) { x.libro = 'traspaso'; return x; })));
    if (r3.repetidos) return { ok: true, n: items.length - r3.repetidos, repetidos: r3.repetidos, saldos: sal, d: datosFinal_() };
  }
  return { ok: true, n: items.length, saldos: sal, d: datosFinal_() };
}

/* ─────────────────────────────────────────────────────────
   10. SIRI Y ATAJOS
   Una clave larga, que creas desde la app y puedes revocar, deja
   al atajo interpretar y apuntar movimientos. No permite leer tus
   saldos ni tus datos. Se anula si cambias la contraseña.
   ───────────────────────────────────────────────────────── */
function atajos_() { try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('atajos') || '[]'); } catch (e) { return []; } }
function guardarAtajos_(l) { PropertiesService.getScriptProperties().setProperty('atajos', JSON.stringify(l)); }

function crearClaveAtajo(token, nombre, info) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  var clave = 'mf_' + Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  var sal = Utilities.getUuid(), gen = generacion_();
  nombre = texto_(nombre || 'Siri', 40);
  var l = atajos_().filter(function (a) { return a.gen === gen; });
  l.push({ id: Utilities.getUuid().slice(0, 8), nombre: nombre, sal: sal, hash: hash_(clave, sal), creado: new Date().toISOString(), gen: gen });
  if (l.length > 5) l = l.slice(-5);
  guardarAtajos_(l);
  registrar_('Clave de Siri creada', nombre, texto_(info, 200));
  avisar_('Nueva clave para Siri / Atajos', ['Se ha creado una clave para apuntar movimientos con Siri o Atajos:', '', '   ' + nombre,
    '', 'Solo sirve para apuntar, no para ver tus datos. Puedes revocarla en ⋯ → Seguridad.']);
  return { ok: true, clave: clave, url: ScriptApp.getService().getUrl() };
}

function listarAtajos(token) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  var gen = generacion_();
  return { ok: true, lista: atajos_().filter(function (a) { return a.gen === gen; })
    .map(function (a) { return { id: a.id, nombre: a.nombre, creado: a.creado, ultimo: a.ultimo || '' }; }) };
}

function revocarAtajo(token, id) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  var q = null;
  guardarAtajos_(atajos_().filter(function (a) { if (a.id === id) { q = a; return false; } return true; }));
  if (q) registrar_('Clave de Siri revocada', q.nombre, '');
  return listarAtajos(token);
}

function atajoValido_(clave) {
  if (typeof clave !== 'string' || clave.length < 60 || clave.length > 100) return null;
  var gen = generacion_(), l = atajos_(), ok = null;
  l.forEach(function (a) { if (a.gen === gen && iguales_(hash_(clave, a.sal), a.hash)) ok = a; });
  if (!ok) return null;
  var c = CacheService.getScriptCache(), k = 'at_' + ok.id, n = parseInt(c.get(k) || '0', 10) + 1;
  c.put(k, String(n), 3600);
  if (n > 120) return null;                 // máximo 120 usos por hora
  ok.ultimo = new Date().toISOString(); guardarAtajos_(l);
  return ok;
}

/** Paso 1 del atajo: "esto es lo que he entendido, ¿lo apunto?". */
function atajoTexto(clave, texto, prueba) {   // prueba: la llamada viene de «Probar» en la app; no deja nada pendiente
  var a = atajoValido_(clave);
  if (!a) { Utilities.sleep(600); return { ok: false, texto: '❌ Esta clave ya no vale. Crea otra en la app: ⋯ → Seguridad → «🎙️ Apuntar con Siri».' }; }
  // Cada vez que se dicta algo nuevo, lo pendiente de antes deja de valer: si ahora no se entiende y se pulsa OK,
  // no se apunta por error lo de la vez anterior.
  if (prueba !== true) CacheService.getScriptCache().remove('pa_ult_' + a.id);
  texto = String(texto || '').trim().slice(0, 1500);
  if (!texto) return { ok: false, texto: '❌ No he oído nada. Vuelve a intentarlo.' };
  // Lo entiende el asistente SIN IA (reglas + lo que ha aprendido de tu historial): gratis, no gasta
  // nada de la API de Claude. Es el mismo que el botón ＋ de la app.
  var d = contextoInterp_(), hoy = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  var it = entender_(texto, d, hoy);
  if (!it.items.length) {
    return { ok: false, voz: /importe/i.test(it.dudas[0] || '') ? 'No he oído cuánto es. Dímelo otra vez con el importe.' : sinEmoji_(it.dudas[0] || 'No lo he entendido.') + ' Dímelo otra vez.',
      texto: '❓ ' + (it.dudas[0] || 'No lo he entendido.') +
      '\n\nPulsa Cancelar y dímelo otra vez con el importe, por ejemplo: «12,50 en Mercadona con la nómina».' };
  }
  var r = { items: it.items, avisos: it.dudas || [], resumen: pantallaItems_(it.items, hoy) };
  var id = Utilities.getUuid().replace(/-/g, ''), c = CacheService.getScriptCache();
  if (prueba === true) id = 'prueba';
  else c.put('pa_' + id, JSON.stringify({ at: a.id, items: r.items, reglas: true }), 600);
  if (prueba !== true) c.put('pa_ult_' + a.id, id, 600);  // el último resumen de esta clave: el atajo confirma sin pasar el id
  var extra = (r.avisos && r.avisos.length ? '\n⚠️ ' + r.avisos.join('\n⚠️ ') : '') +
              '';
  var cab = r.items.length > 1 ? 'He entendido ' + r.items.length + ' movimientos:\n\n' : '';
  return { ok: true, id: id, n: r.items.length,
           pantalla: cab + r.resumen + extra,
           voz: 'He entendido ' + vozItems_(r.items, hoy) + '.' + (r.avisos && r.avisos.length ? ' Ojo: ' + sinEmoji_(r.avisos.join('. ')) + '.' : '') + ' ¿Lo apunto?',
           texto: '¿Apunto esto?\n\n' + cab + (r.resumen || '') + extra + '\n\nPulsa OK para apuntarlo o Cancelar si algo no está bien.',
           menu: '¿Apunto esto?\n\n' + cab + (r.resumen || '') + extra + '\n\nPulsa ✅ para apuntarlo o toca lo que quieras cambiar.' };
}

function nombreCorto_(c) { return String(c || '').replace(/^Cuenta /, '').replace(/ ING$/, ''); }

/** Dinero que pasa de una cuenta tuya a otra, sin IA. Entiende todas tus cuentas:
 *  · entre cuentas del día a día (Nómina, NoCuenta, efectivo, Revolut) o entre dos de ahorro → traspaso (pestaña TRASPASOS);
 *  · del día a día a una de ahorro (Trade Republic, Naranja, MyInvestor, Kraken) → Ahorro / Inversión que sale de esa cuenta;
 *  · de una de ahorro al día a día → retirada de la hucha (cuenta como gasto y queda para reponer).
 *  «Traspaso de 50 de la NoCuenta a Trade Republic nota Ahorro Extra», «pasé 20 de la nómina a la nocuenta», «saqué 40 del cajero». */
var CUENTAS_TRASPASO_ = [
  ['(cuenta )?(no ?cuenta|cuenta de ocio)(?! conjunta)', 'ocio'],
  ['(cuenta )?(de (la )?)?nomina', 'nomina'],
  ['efectivo|metalico|en mano|la hucha de casa', 'efectivo'],
  ['(cuenta )?naranja', 'Cuenta Naranja ING'],
  ['(cuenta )?(de )?(trade republic|trade)', 'Trade Republic'],
  ['revolut(?! conjunta)', 'Revolut'],
  ['my ?investor', 'MyInvestor'],
  ['kraken', 'Kraken']
];
var AHORRO_CTAS_ = /^(Trade Republic|Cuenta Naranja ING|MyInvestor|Kraken)$/;
function traspasoDelTexto_(texto, d, hoy) {
  var NX = notasExplicitas_(texto), notaDicha = NX.notas[0] || null;
  var t = numerosEnLetras_(norm_(NX.texto).replace(/\s*zznota\d\s*/g, ' '));
  if (!/\b(pase|pasado|paso|pasar|transferi|transferido|transfiero|transferencia|traspaso|traspasado|traspase|traspasar|movido|muevo|movi|mover|ingrese|ingresado|ingreso|meto|metido|meti|saco|sacado|saque|mando|mandado|mande|envio|enviado|envie|llevo|llevado)\b/.test(t)) return null;
  if (/\b(conjunta|cuenta (de (la )?)?casa|cuenta comun|mi parte)\b/.test(t)) return null;       // lo de la casa va por su libro
  if (PRESTAMO_PAULA_RE_.test(t) || PRESTAR_PAULA_RE_.test(t)) return null;
  var A = d.ajustes || {}, NOM = txt_(A.nomina_cuenta) || 'Cuenta Nomina ING', OCIO = txt_(A.ocio_cuenta) || 'Cuenta NoCuenta ING';
  var existen = (d.saldos || []).map(function (x) { return x.n; }).concat(d.cuentas || []);
  var real = function (k) { var c = k === 'nomina' ? NOM : k === 'ocio' ? OCIO : k === 'efectivo' ? 'Efectivo' : k; return existen.indexOf(c) >= 0 ? c : null; };
  var busca = function (prep) {
    for (var i = 0; i < CUENTAS_TRASPASO_.length; i++) {
      var m = t.match(new RegExp('\\b' + prep + ' (la |el |mi |una |un )?(' + CUENTAS_TRASPASO_[i][0] + ')\\b'));
      if (m) return { c: real(CUENTAS_TRASPASO_[i][1]), pos: m.index };
    }
    return null;
  };
  var mo = busca('(de|desde|del)'), md = busca('(a|al|hacia|en|para|con destino a)');
  var o = mo && mo.c, de = md && md.c;
  if (/\b(saco|sacado|saque)\b/.test(t) && /\bcajero\b/.test(t)) { o = o && o !== 'Efectivo' ? o : NOM; de = real('efectivo'); }
  else if (/\bcajero\b/.test(t) && /\b(ingrese|ingresado|ingreso|meto|metido|meti)\b/.test(t) && !o) o = real('efectivo');
  if (!o && de && /\b(ingrese|ingresado|ingreso|meto|metido|meti)\b/.test(t) && /\befectivo|metalico|cajero\b/.test(t)) o = real('efectivo');
  if (!o && de === real('efectivo')) return null;
  if (!o && de && de !== NOM && /\b(traspaso|traspasado|traspase|traspasar|pase|pasado|paso|pasar|transferi|transferido|transfiero|transferencia|movido|muevo|movi|mover|mando|mandado|mande|envio|enviado|envie)\b/.test(t)) o = NOM;   // sin decir de dónde: de la Nómina
  if (!o || !de || o === de) return null;
  var imps = buscarImportes_(t); if (imps.length !== 1) return null;
  var f = buscarFecha_(t, hoy).iso || hoy, imp = imps[0].v;
  var nota = notaDicha || ('Traspaso ' + nombreCorto_(o) + ' → ' + nombreCorto_(de));
  var aho = function (c) { return AHORRO_CTAS_.test(c); };
  var cats = (d.cats || []).filter(function (c) { return c.n; });
  // ¿Dice a qué hucha va (fondo, seguro del coche, muebles, MacBook…)? Si no, la de esa cuenta.
  var hucha = function (cuenta, inversion) {
    var dicho = null;
    REGLAS_.forEach(function (r) { if (!dicho && r[0].test(t + (notaDicha ? ' ' + norm_(notaDicha) : ''))) { var c = catPorClave_(cats, r[1]); if (c && catBloque_(cats, c) === 'ahorro') dicho = c; } });
    if (dicho) return dicho;
    var k = /Naranja/.test(cuenta) ? 'ahorro ing' : /MyInvestor/.test(cuenta) ? 'myinvestor' : /Kraken/.test(cuenta) ? 'kraken' : inversion ? 'trade republic' : 'ahorro trade republic';
    return catPorClave_(cats, k);
  };
  if (!aho(o) && aho(de)) {                                   // ahorro (o inversión) que sale de una cuenta del día a día
    var inv = /MyInvestor|Kraken/.test(de) || /\b(invierto|invertido|inversion|invertir)\b/.test(t);
    var cat = hucha(de, inv); if (!cat) return null;
    return { libro: 'personal', f: f, tipo: inv ? 'Inversión' : 'Ahorro', cat: cat, cta: de, de: o, imp: imp, nota: notaDicha || 'Traspaso desde ' + nombreCorto_(o).replace(/^Nomina$/, 'Nómina'),
             per: 'Raúl', nx: notaDicha ? 1 : 0, confianza: 'alta', avisos: [] };
  }
  if (aho(o) && !aho(de)) {                                   // sacar de una hucha para el día a día = retirada
    var catR = /seguro|fondo|muebles|macbook|habitacion/.test(t) ? hucha(o, false) : catPorClave_(cats, /Naranja/.test(o) ? 'ahorro ing' : /MyInvestor/.test(o) ? 'myinvestor' : /Kraken/.test(o) ? 'kraken' : 'fondo emergencia');
    if (!catR) return null;
    return { libro: 'personal', f: f, tipo: 'Gasto', cat: catR, cta: o, de: de, imp: imp, nota: notaDicha || 'Sacado a ' + nombreCorto_(de).replace(/^Nomina$/, 'Nómina'),
             per: 'Raúl', nx: notaDicha ? 1 : 0, confianza: 'alta',
             avisos: ['Retirada de «' + limpiaNombre_(catR) + '»: cuenta como gasto y queda para reponer',
                      'Si con este dinero pagas algo desde ' + nombreCorto_(de).replace(/^Nomina$/, 'la Nómina') + ', ese pago no lo apuntes como gasto: ya cuenta aquí'] };
  }
  return { libro: 'traspaso', f: f, tipo: 'Traspaso', imp: imp, origen: o, destino: de, nota: nota, nx: notaDicha ? 1 : 0 };
}

/** Lo que dice el texto, venga de donde venga (app, atajo escrito, voz, pruebas): un solo intérprete para todo. */
/** El atajo y la voz también avisan en el resumen si ese dinero ya está apuntado (lee solo los últimos 80 movimientos). */
function avisarDobles_(it, d) {
  try {
    var h = hoja_('MOVIMIENTOS'), n = Math.min(80, h.getLastRow() - 1); if (n < 1) return;
    var movs = h.getRange(2, 1, n, 12).getValues().map(function (r) {
      return { f: iso_(r[0]), amb: txt_(r[4]), tipo: txt_(r[5]), cat: txt_(r[6]), cta: txt_(r[7]), imp: num_(r[8]), nota: txt_(r[10]) };
    });
    it.items.forEach(function (x) {
      if (x.libro !== 'personal') return;
      var q = x.deuda && (d.deudasAhorro || []).filter(function (y) { return y.fila === x.deuda; })[0];
      var a = CALC_.doble({ f: x.f, amb: 'Personal', tipo: x.tipo, cat: x.cat, cta: x.cta, imp: x.imp, nota: q ? notaDeuda_(q, x.paula) : x.nota || '' }, movs, d);
      if (a) (x.avisos = x.avisos || []).push(a);
    });
  } catch (e) { console.error('avisarDobles_: ' + e.message); }
}
function entender_(texto, d, hoy) {
  var rep = repartoDelTexto_(texto); if (rep) texto = rep.texto;
  var tr = traspasoDelTexto_(texto, d, hoy);
  var it = tr ? { items: [tr], dudas: [] } : interpretarTexto_(texto, d, hoy);
  if (rep && it.items && it.items.length === 1 && it.items[0].tipo === 'Gasto') {
    var x0 = it.items[0], cada = r2_(x0.imp / (rep.con.length + 1)); x0.reparto = {}; rep.con.forEach(function (n) { x0.reparto[n] = cada; });
    (x0.avisos = x0.avisos || []).push('A medias con ' + rep.con.join(' y ') + ': te devuelve' + (rep.con.length > 1 ? 'n ' + eur_(cada) + ' cada uno' : ' ' + eur_(cada)));
  }
  if (it.items && it.items.length) { enlazarDeudas_(it, texto, d); enlazarPrestamos_(it, texto, d); regaloConPresupuesto_(it, d); avisarDobles_(it, d); }
  return it;
}
/** «Regalo» a secas: si la categoría de regalos elegida tiene 0 € ese mes y otra de regalos sí tiene
 *  presupuesto (p. ej. Regalo Navidad), va a esa. Pasa por encima de lo aprendido del historial. */
function regaloConPresupuesto_(it, d) {
  var regalos = (d.cats || []).filter(function (c) { return /regal/i.test(c.n) && (c.b === 'variable' || c.b === 'fijo'); });
  if (regalos.length < 2) return;
  it.items.forEach(function (x) {
    if (x.libro !== 'personal' || x.tipo !== 'Gasto' || !/regal/i.test(x.cat || '')) return;
    var pres = function (n) { try { return CALC_.pres(n, x.f, d); } catch (e) { return 0; } };
    if (pres(x.cat) > 0) return;
    var mejor = regalos.filter(function (c) { return c.n !== x.cat && pres(c.n) > 0; })
                       .sort(function (a, b) { return pres(b.n) - pres(a.n); })[0];
    if (mejor) x.cat = mejor.n;
  });
}
/** «Repongo 40 de las entradas del concierto»: si la frase nombra una deuda con el ahorro (pestaña
 *  DEUDAS AHORRO), al guardar se marca como repuesta allí además de apuntar la devolución. */
/** «<quien> me ha devuelto…» (se escribe para Paula y se cambia por el nombre de cada persona del reparto). */
var REPONE_OTRO_ = /\bpaula\b.{0,40}\b(devuelto|devuelve|devolvio|dado|pagado|pasado|ingresado|transferido|puesto|repuesto|repone|bizum)\b|\b(ha|han) (dado|devuelto|pagado|pasado|repuesto|hecho un bizum) paula\b|\b(pagado|repuesto|devuelto|dado) por paula\b|\b(devolucion|bizum) de paula\b/.source;
function enlazarDeudas_(it, texto, d) {
  var tn = norm_(texto);
  // «Paula me ha devuelto los 131 del robot»: nombra una deuda pendiente, así que la repone ella
  var paga = function (n) {
    n = norm_(n).split(' ')[0]; if (!n || (n === 'paula' && PRESTAMO_PAULA_RE_.test(tn))) return false;
    return new RegExp(REPONE_OTRO_.replace(/paula/g, n)).test(tn);
  };
  var paula = paga('Paula'), gente = {}; (d.deudasAhorro || []).forEach(function (q) { Object.keys(q.otros || {}).forEach(function (n) { if (!q.fin && n !== 'Paula' && paga(n)) gente[n] = 1; }); });
  var otro = Object.keys(gente)[0] || ''; paula = paula || otro;
  it.items.forEach(function (x) {
    if (x.libro !== 'personal' || (x.tipo !== 'Devolución' && !(paula && x.tipo !== 'Ahorro' && x.tipo !== 'Inversión'))) return;
    var mejor = null, pts = 0;
    (d.deudasAhorro || []).forEach(function (q) {
      var pend = Math.round(((+q.imp || 0) - (+q.devuelto || 0)) * 100) / 100; if (pend <= 0.005 || q.fin || (otro && !(q.otros || {})[otro])) return;
      var n = norm_(q.n).split(' ').filter(function (w) { return w.length > 3 && VACIAS_.indexOf(w) < 0 && tn.indexOf(w) >= 0; }).length;
      if (n > pts) { pts = n; mejor = q; mejor._pend = pend; }
    });
    if (mejor) {
      x.deuda = mejor.fila; x.deudaN = mejor.n;
      if (paula) {
        x.paula = otro || true; x.tipo = 'Devolución'; x.cta = mejor.cta || 'Trade Republic'; x.de = ''; x.avisos = [];
        x.cat = (d.cats || []).map(function (c) { return c.n; }).filter(function (n) { return /fondo emergencia/i.test(n); })[0] || x.cat;
      }
      if (x.imp > mejor._pend + 0.005) (it.dudas = it.dudas || []).push('De «' + mejor.n + '» solo quedan ' + eur_(mejor._pend) + ' por reponer');
    }
  });
}

/** Modo voz del atajo: una conversación. El atajo solo escucha, manda lo que ha oído y lee la respuesta;
 *  aquí se decide todo. Con algo pendiente, «sí» lo apunta, «no» lo descarta y una frase con importe
 *  («no, son 12 euros») se vuelve a entender. Mientras la conversación sigue, la respuesta termina en
 *  pregunta («?»): el atajo vuelve a escuchar. Sin «?» al final, el atajo termina. */
var SI_VOZ_RE_ = /^(si|sip|vale|ok|okey|okay|claro|correcto|apunta|apuntalo|apuntala|apuntado|dale|perfecto|eso es|venga|adelante|confirmo|confirma|de acuerdo|hecho|bien)\b/;
var NO_VOZ_RE_ = /^(no|nop|cancela|cancelalo|cancelar|nada|dejalo|olvidalo|para|borra|borralo|mejor no)\b/;
function atajoVoz(clave, texto) {
  var r0 = atajoVozBase_(clave, texto); if (!r0.pantalla) r0.pantalla = r0.voz; return r0;
}
function atajoVozBase_(clave, texto) {
  var a = atajoValido_(clave);
  if (!a) { Utilities.sleep(600); return { ok: false, voz: 'Esta clave ya no vale. Crea otra en la app, en Seguridad.' }; }
  texto = String(texto || '').trim().slice(0, 1500);
  var t = norm_(texto).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t) return { ok: false, voz: 'No te he oído. ¿Me lo repites?' };
  var c = CacheService.getScriptCache(), pend = c.get('pa_ult_' + a.id);
  var conImporte = buscarImportes_(numerosEnLetras_(norm_(notasExplicitas_(texto).texto))).length > 0;
  if (pend && conImporte && /^(y|tambien|ademas|anade|agrega|suma|mas|otro|otra|apunta tambien)\b/.test(t)) return vozAnadir_(clave, a, pend, texto);
  if (pend && !conImporte) {
    if (SI_VOZ_RE_.test(t)) { var rc = atajoConfirmar(clave); return { ok: rc.ok, voz: rc.voz || sinEmoji_(rc.texto || 'No se ha podido apuntar.'), pantalla: rc.pantalla || rc.texto }; }
    if (NO_VOZ_RE_.test(t)) { c.remove('pa_' + pend); c.remove('pa_ult_' + a.id); return { ok: true, voz: 'Vale, no apunto nada.' }; }
    return { ok: false, voz: 'No te he entendido. Di sí para apuntarlo, o no para dejarlo. ¿Lo apunto?' };
  }
  if (!conImporte && NO_VOZ_RE_.test(t)) return { ok: true, voz: 'Vale, no apunto nada.' };
  var r = atajoTexto(clave, texto);
  if (r.ok) return { ok: true, voz: String(r.voz || '').replace(/¿Lo apunto\?\s*$/, '¿Lo apunto? Di sí o no.'), pantalla: r.pantalla + '\n\n¿Lo apunto? Di «sí» o «no».' };
  return { ok: false, voz: sinEmoji_(String(r.voz || r.texto || 'No lo he entendido.')).replace(/\s*D[ií]melo otra vez[^.]*\.?\s*$/, '') + ' ¿Me lo repites?' };
}

/** Mantenimiento (solo desde el editor): pasa frases dictadas por el intérprete con TUS datos y tu historial
 *  y escribe en el registro lo que entendería. No guarda nada ni devuelve nada. */
function probarFrasesVoz() {
  var d = contextoInterp_(), hoy = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  ['un euro en Mercadona nota prueba', 'doce con cincuenta en gasolina', 'he hecho un bizum de veinte euros a Pedro por la cena',
   'Paula me ha hecho un bizum de veintisiete con ochenta y nueve', 'me ha llegado la nómina de mil ochocientos cincuenta euros',
   'he pasado doscientos euros a Trade Republic para ahorro', 'he metido lo del seguro del coche cincuenta con setenta y cinco',
   'Paula me ha pagado doscientos euros del préstamo y lo he metido en Trade Republic', 'le he prestado trescientos euros a Paula para la casa',
   'he pasado cincuenta euros de la nómina a la no cuenta', 'he sacado cuarenta euros del cajero', 'cien euros al fondo de emergencia',
   'he sacado sesenta euros del fondo de emergencia para el dentista', 'treinta euros en My Investor', 'cincuenta euros a Kraken',
   'pagamos entre los dos sesenta y tres euros de luz', 'Paula ha puesto seiscientos euros de la hipoteca', 'he pasado mi parte de la casa',
   'Netflix trece con noventa y nueve', 'ayer treinta euros en Zara', 'devolución de Amazon veinticinco con noventa y nueve',
   'veinte euros en la cena y diez en gasolina y cinco euros bizum a Domingo nota bingo',
   'un bizum de veinte euros a Paula y un traspaso de doscientos euros a cuenta Trade Republic',
   'un traspaso de doscientos euros a la cuenta de Trade Republic', 'traspaso de cincuenta euros a la no cuenta', 'traspaso de cien euros a la naranja'
  ].forEach(function (t) {
    var it = entender_(t, d, hoy);
    console.log('🎙 ' + t + '\n' + (it.items.length ? pantallaItems_(it.items, hoy) : '❌ ' + (it.dudas || [''])[0]) + '\n🔊 ' +
                (it.items.length ? 'He entendido ' + vozItems_(it.items, hoy) : ''));
  });
}

/** «Y también 200 a Trade Republic»: entiende lo nuevo y lo junta con lo que estaba pendiente de confirmar. */
function vozAnadir_(clave, a, pend, texto) {
  var c = CacheService.getScriptCache(), raw = c.get('pa_' + pend), viejo = raw ? JSON.parse(raw) : null;
  var limpio = String(texto).replace(/^\s*(y\s+(tambien|también|ademas|además)|y|tambien|también|ademas|además|añade|anade|agrega|suma|más|mas|otro|otra|apunta\s+(tambien|también))[\s,:]+/i, '');
  var r = atajoTexto(clave, limpio);
  if (!r.ok) return { ok: false, voz: sinEmoji_(String(r.voz || r.texto || 'No lo he entendido.')).replace(/\s*D[ií]melo otra vez[^.]*\.?\s*$/, '') + ' Lo de antes sigue pendiente. ¿Lo apunto?' };
  if (!viejo || viejo.at !== a.id) return { ok: true, voz: String(r.voz || '').replace(/¿Lo apunto\?\s*$/, '¿Lo apunto? Di sí o no.'), pantalla: r.pantalla + '\n\n¿Lo apunto? Di «sí» o «no».' };
  var nuevoId = c.get('pa_ult_' + a.id), nuevo = JSON.parse(c.get('pa_' + nuevoId) || 'null');
  if (!nuevo) return { ok: false, voz: 'No he podido juntarlo. Dímelo todo otra vez.' };
  var junto = { at: a.id, items: viejo.items.concat(nuevo.items), reglas: viejo.reglas && nuevo.reglas };
  c.put('pa_' + nuevoId, JSON.stringify(junto), 600);
  c.remove('pa_' + pend);
  var hoy = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  return { ok: true, voz: 'Ahora son ' + vozItems_(junto.items, hoy) + '. ¿Lo apunto? Di sí o no.',
           pantalla: 'Ahora son ' + junto.items.length + ' movimientos:\n\n' + pantallaItems_(junto.items, hoy) + '\n\n¿Lo apunto? Di «sí» o «no».' };
}

/* ── Corregir el resumen antes de apuntar (atajo v3) ─────────────────────
   El atajo enseña el resumen con un menú: ✅ Apuntar / ✏️ Importe / 📂 Categoría / 🏦 Cuenta / 📝 Nota /
   📅 Fecha / 🔁 Tipo. Cada cambio llega aquí, se valida como todo lo demás y vuelve el resumen nuevo.
   n = número del movimiento (si hay varios; por defecto el 1). */
var CAMPOS_ATAJO_ = { importe: 'imp', imp: 'imp', categoria: 'cat', cat: 'cat', cuenta: 'cta', cta: 'cta', nota: 'nota',
  concepto: 'nota', fecha: 'f', f: 'f', tipo: 'tipo', quien: 'quien', persona: 'quien', de: 'de', origen: 'de', destino: 'a', a: 'a' };
function pendienteAtajo_(a, id) {
  var c = CacheService.getScriptCache();
  id = String(id || c.get('pa_ult_' + a.id) || '').replace(/[^a-f0-9]/g, '');
  var raw = id && c.get('pa_' + id), p = raw ? JSON.parse(raw) : null;
  return p && p.at === a.id ? { id: id, p: p } : null;
}
function opcionesAtajo_(x, campo, d) {
  var C = d.casa || {}, personales = (d.saldos || []).filter(function (s) { return !s.conjunta && !/conjunta/i.test(s.n); }).map(function (s) { return s.n; });
  if (campo === 'cat') return x.libro === 'casa' ? (C.fijos || []).map(function (f) { return f.n; }).concat(['Fondo de Emergencia', 'Otro gasto de casa'])
                                                 : (d.cats || []).filter(function (c) {          // solo las que casan con el tipo
      if (!c.n) return false;
      if (x.tipo === 'Ingreso') return c.b === 'ingreso' || c.b === 'traspaso';
      if (/^(Ahorro|Inversión|Devolución)$/.test(x.tipo)) return c.b === 'ahorro';
      return c.b !== 'ingreso';
    }).map(function (c) { return c.n; });
  if (campo === 'cta' || campo === 'de' || campo === 'a') return x.libro === 'casa' ? (C.cuentas || []) : personales;
  if (campo === 'tipo') return x.libro === 'casa' ? TIPOS_CASA : x.libro === 'traspaso' ? ['Traspaso'] : TIPOS_PERSONAL;
  if (campo === 'quien') return C.personas || ['Ambos', 'Raúl', 'Paula'];
  return [];
}
function eleccion_(lista, v) {
  v = txt_(v); if (!v) return null;
  if (lista.indexOf(v) >= 0) return v;
  var n = norm_(v); for (var i = 0; i < lista.length; i++) if (norm_(lista[i]) === n) return lista[i];
  for (var j = 0; j < lista.length; j++) if (norm_(lista[j]).indexOf(n) === 0) return lista[j];
  return null;
}
/** Lista para «Elegir de la lista» del atajo: una opción por línea (texto plano). */
function atajoOpciones(clave, campo, n) {
  var a = atajoValido_(clave); if (!a) return { ok: false, texto: '' };
  var q = pendienteAtajo_(a); if (!q) return { ok: false, texto: '' };
  var x = q.p.items[Math.max(0, Math.min(q.p.items.length - 1, (parseInt(n, 10) || 1) - 1))];
  var ko = norm_(campo), L = opcionesAtajo_(x, (Object.prototype.hasOwnProperty.call(CAMPOS_ATAJO_, ko) && CAMPOS_ATAJO_[ko]) || 'cat', contextoInterp_());
  return { ok: true, lista: L, texto: L.join('\n') };
}
function atajoEditar(clave, id, campo, valor, n) {
  var a = atajoValido_(clave);
  if (!a) { Utilities.sleep(600); return { ok: false, texto: '❌ Esta clave ya no vale.' }; }
  var q = pendienteAtajo_(a, id);
  if (!q) return { ok: false, texto: 'No hay nada pendiente (o han pasado más de 10 minutos). Dímelo otra vez.' };
  var items = q.p.items, k = Math.max(0, Math.min(items.length - 1, (parseInt(n, 10) || 1) - 1)), x = items[k];
  var kc = norm_(campo), c = Object.prototype.hasOwnProperty.call(CAMPOS_ATAJO_, kc) ? CAMPOS_ATAJO_[kc] : null, d = contextoInterp_(), hoy = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'), err = null;
  if (!c) err = 'No sé cambiar «' + texto_(campo, 20) + '»';
  else if (c === 'imp') {
    // Solo un importe limpio («12,40», «1.200», «12.4») o dicho con letras («doce con cuarenta»): nada de signos ni exponentes
    var sv = String(valor == null ? '' : valor).replace(/€|euros?/gi, '').trim(), v = null;
    if (/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+([.,]\d{1,2})?$/.test(sv)) v = importe_(/^\d+\.\d{1,2}$/.test(sv) ? Number(sv) : Number(sv.replace(/\./g, '').replace(',', '.')));
    else { var bi = buscarImportes_(numerosEnLetras_(norm_(sv)) + ' euros'); if (bi.length === 1 && /^[a-z\s]+$/.test(norm_(sv))) v = importe_(bi[0].v); }
    if (!v) err = 'Ese importe no vale'; else x.imp = v;
  }
  else if (c === 'f') {
    var fv = String(valor || '').trim(), iso = /^\d{4}-\d{2}-\d{2}/.test(fv) ? fv.slice(0, 10) : (buscarFecha_(numerosEnLetras_(norm_(fv)), hoy).iso || iso_(fv));
    if (!iso || !fechaValida_(iso)) err = 'Esa fecha no vale'; else x.f = iso;
  }
  else if (c === 'nota') { var t = texto_(valor, x.libro === 'casa' ? 80 : 200); if (x.libro === 'casa') { if (!t) err = 'El concepto no puede ir vacío'; else x.concepto = t; } else { x.nota = t; x.nx = 1; } }
  else {
    var e = eleccion_(opcionesAtajo_(x, c, d), valor);
    if (!e) err = 'Esa opción no está en la lista';
    else if (c === 'cat' && x.libro === 'casa') {
      if (e === 'Fondo de Emergencia') { x.cat = 'Fondo de Emergencia'; }
      else { x.cat = 'Gasto Casa'; x.concepto = e === 'Otro gasto de casa' ? (x.concepto || 'Gasto de casa') : e; if (/seguro de vida/i.test(norm_(e)) && x.tipo === 'Gasto') x.quien = /paula/i.test(norm_(e)) ? 'Paula' : 'Raúl'; }
    }
    else if (c === 'cat') x.cat = e;
    else if (c === 'cta') { if (x.libro === 'traspaso') x.origen = e; else x.cta = e; if (x.de === x.cta) x.de = ''; }
    else if (c === 'de') { if (x.libro === 'traspaso') x.origen = e; else x.de = e === x.cta ? '' : e; }
    else if (c === 'a') { if (x.libro === 'traspaso') x.destino = e; else x.cta = e; }
    else if (c === 'tipo') { x.tipo = e; if (x.libro === 'casa' && e === 'Gasto' && x.quien !== 'Paula' && !/seguro de vida/i.test(norm_(x.concepto))) x.quien = 'Ambos'; }
    else if (c === 'quien') x.quien = e;
  }
  if (x.libro === 'traspaso' && x.origen === x.destino) err = 'Origen y destino no pueden ser la misma cuenta';
  if (!err) { x.avisos = (x.avisos || []).filter(function (w) { return !/No estoy seguro/.test(w); }); q.p.items[k] = x; CacheService.getScriptCache().put('pa_' + q.id, JSON.stringify(q.p), 600); }
  var cab = items.length > 1 ? 'Son ' + items.length + ' movimientos:\n\n' : '';
  return { ok: !err, texto: (err ? '⚠️ ' + err + '\n\n' : '✏️ Cambiado.\n\n') + cab + pantallaItems_(q.p.items, hoy) };
}
/** Tras apuntar, el atajo (ya con la notificación enseñada) pide poner el widget al día: así no se espera a esto. */
function atajoWidget(clave) {
  if (!atajoValido_(clave)) return { ok: false, texto: '' };
  recalcularWidget_();
  return { ok: true, texto: 'ok' };
}

/** Paso 2 del atajo: lo apunta (el último resumen de esa clave si no llega el id). */
function atajoConfirmar(clave, id, rapido) {
  var a = atajoValido_(clave);
  if (!a) { Utilities.sleep(600); return { ok: false, texto: '❌ Esta clave ya no vale.' }; }
  var c = CacheService.getScriptCache();
  id = String(id || c.get('pa_ult_' + a.id) || '').replace(/[^a-f0-9]/g, '');
  var raw = id && c.get('pa_' + id);
  if (!raw) return { ok: false, voz: 'No había nada pendiente de apuntar. Dímelo otra vez.', texto: 'No hay nada pendiente de apuntar (o han pasado más de 10 minutos). Dímelo otra vez.' };
  var p = JSON.parse(raw);
  if (p.at !== a.id) return { ok: false, texto: '❌ No se ha podido apuntar.' };
  c.remove('pa_' + id); c.remove('pa_ult_' + a.id);
  var tk = nuevaSesion_(), r;                             // sesión interna de un solo uso
  try {
    r = anidado_(function () {
      return apuntar(tk, p.items);                         // apuntar ya repone las deudas enlazadas
    });
  } finally { salir(tk); }
  if (!r || !r.ok) return { ok: false, texto: '❌ No se ha podido apuntar: ' + ((r && r.error) || '') };
  registrar_('Apuntado con Siri', p.items.length + ' movimiento(s)', a.nombre);
  if (rapido !== true) recalcularWidget_();               // el atajo v3 lo pide aparte, después de enseñarte que está apuntado
  var tot = p.items.reduce(function (s, x) { return s + (+x.imp || 0); }, 0);
  var hoyC = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  return { ok: true, voz: 'Apuntado.' + ocioVoz_(),
           pantalla: '✅ Apuntado' + (p.items.length > 1 ? ' (' + p.items.length + ' movimientos · ' + eur_(tot) + ')' : '') + '\n\n' + pantallaItems_(p.items, hoyC) + '\n' + ocioPantalla_(),
           texto: '✓ Apuntado' + (p.items.length > 1 ? ' (' + p.items.length + ' movimientos)' : '') + ' · ' + eur_(tot) + (r.saldos && r.saldos.length ? ' · saldos al día' : '') };
}

/* ─────────────────────────────────────────────────────────
   10b. PAGOS CON APPLE PAY (automatización «Transacción» de Atajos)
   Cada pago con una tarjeta del Wallet llama aquí con la clave de
   Atajos: importe, comercio y tarjeta. Se apunta solo (sin IA, gratis):
   · Cuenta: hoja TARJETAS (nombre en el Wallet → cuenta y libro). Una
     tarjeta nueva se añade sola a esa hoja para que pongas su cuenta.
   · Categoría: la de tus apuntes anteriores en ese comercio; si no, las
     reglas del asistente; si no, la más usada con esa cuenta.
   · Si algo no es seguro, la nota lleva «(revisar)» y la app te lo pide.
   · Mismo pago dos veces en 3 minutos: se apunta una sola vez.
   · Si Apple no pasa el importe, queda pendiente en la app.
   ───────────────────────────────────────────────────────── */
var HOJA_TARJETAS = 'TARJETAS';

function tarjetasHoja_() {
  var ss = ss_(), h = ss.getSheetByName(HOJA_TARJETAS);
  if (!h) {
    h = ss.insertSheet(HOJA_TARJETAS);
    h.getRange(1, 1, 1, 4).setValues([['Tarjeta en el Wallet', 'Cuenta', 'Libro (personal / casa)', 'Notas']]).setFontWeight('bold');
    h.setFrozenRows(1);
    try { h.setColumnWidths(1, 4, 230); } catch (e) {}
  }
  return h;
}

/** Nombre de la tarjeta → { cuenta, libro, segura }. Las nuevas se apuntan en TARJETAS. */
function walletTarjeta_(nombre, d) {
  var n = celda_(txt_(nombre) || 'Tarjeta sin nombre', 80), h = tarjetasHoja_();
  var ctas = d.saldos.map(function (s) { return s.n; }).concat(d.cuentas || []).filter(function (c, i, a) { return c && a.indexOf(c) === i; });
  var u = h.getLastRow(), filas = u < 2 ? [] : h.getRange(2, 1, u - 1, 3).getValues();
  for (var i = 0; i < filas.length; i++) {
    if (norm_(filas[i][0]) !== norm_(n)) continue;
    var c = txt_(filas[i][1]);
    var lib = /casa/i.test(txt_(filas[i][2])) ? 'casa' : 'personal';
    return { cuenta: ctas.indexOf(c) >= 0 ? c : '', libro: lib, segura: ctas.indexOf(c) >= 0 };
  }
  // Tarjeta nueva: se intenta adivinar por el nombre (solo si una cuenta encaja claramente)
  var tn = norm_(n).split(' ').filter(function (w) { return w.length > 2; });
  var punt = ctas.map(function (c) {                       // cuántas palabras de la tarjeta tiene cada cuenta
    var cw = norm_(c).split(' '); return { c: c, p: tn.filter(function (w) { return cw.indexOf(w) >= 0; }).length, extra: cw.length };
  }).filter(function (x) { return x.p > 0; }).sort(function (a, b) { return b.p - a.p || a.extra - b.extra; });
  var g = '';
  if (punt.length === 1) g = punt[0].c;
  else if (punt.length > 1 && (punt[0].p > punt[1].p || punt[0].extra < punt[1].extra) &&
           (/conj/i.test(n) === /conjunta/i.test(punt[0].c))) g = punt[0].c;
  var libro = /conjunta/i.test(g) ? 'casa' : 'personal';
  h.appendRow([n, g, libro, 'Añadida sola el ' + Utilities.formatDate(new Date(), TZ, 'dd/MM/yyyy') + (g ? '. Comprueba la cuenta.' : '. Escribe aquí su cuenta.')]);
  return { cuenta: g, libro: libro, segura: false };
}

/** Categoría para un pago en un comercio: { cat, segura }. */
function walletCategoria_(comercio, cuenta, imp, d, hoy) {
  var c = norm_(comercio), w = c.split(' ').filter(function (x) { return x.length >= 4; })[0] || '';
  var cnt = {}, especial = {};                     // Adelantos y traspasos son excepciones: no se aprenden
  (d.cats || []).forEach(function (x) { if (x.b === 'traspaso' || x.b === 'ingreso') especial[x.n] = 1; });
  if (c) (d.movs || []).slice(0, 500).forEach(function (m) {
    if (m.tipo !== 'Gasto' || !m.nota || especial[m.cat]) return;
    var nn = norm_(m.nota);
    if (nn.indexOf(c) >= 0 || (w && nn.indexOf(w) >= 0)) cnt[m.cat] = (cnt[m.cat] || 0) + 1;
  });
  var mejor = Object.keys(cnt).sort(function (a, b) { return cnt[b] - cnt[a]; })[0];
  if (mejor) return { cat: mejor, segura: true };
  try {
    var r = interpretarTexto_(num2_(imp) + ' en ' + comercio, d, hoy);
    var it = r.items[0];
    if (it && it.libro !== 'casa' && it.tipo === 'Gasto' && it.cat && !especial[it.cat] && it.confianza === 'alta') return { cat: it.cat, segura: true };
  } catch (e) {}
  var porCta = {};
  (d.movs || []).slice(0, 300).forEach(function (m) { if (m.tipo === 'Gasto' && m.cta === cuenta) porCta[m.cat] = (porCta[m.cat] || 0) + 1; });
  var hab = Object.keys(porCta).sort(function (a, b) { return porCta[b] - porCta[a]; })[0];
  var ocio = (d.cats.filter(function (x) { return /^ocio personal/i.test(x.n); })[0] || d.cats[0] || {}).n;
  return { cat: hab || ocio, segura: false };
}

function walletPend_() { try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('wallet_pend') || '[]'); } catch (e) { return []; } }
function walletGuardarPend_(l) { PropertiesService.getScriptProperties().setProperty('wallet_pend', JSON.stringify(l.slice(-20))); }

/** La app quita un pago pendiente cuando lo has completado o descartado. */
function walletQuitar(token, id) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  walletGuardarPend_(walletPend_().filter(function (x) { return x.id !== id; }));
  return { ok: true, pend: walletPend_() };
}

/** Lo llama la automatización «Transacción» de Atajos. Devuelve un texto para la notificación. */
function atajoPago(clave, p) {
  var a = atajoValido_(clave);
  if (!a) { Utilities.sleep(600); return { ok: false, texto: '⚠️ La clave del atajo ya no vale. Crea otra en la app: ⋯ → Seguridad.' }; }
  p = p || {};
  if (p.prueba) return { ok: true, texto: '✓ Conexión correcta: tus pagos con Apple Pay se apuntarán en Mis Finanzas.' };
  var bruto = String(p.importe === undefined || p.importe === null ? '' : p.importe);
  var devolucion = /-\s*\d|\d\s*-|^\s*\(/.test(bruto);                      // importe negativo = devolución del comercio
  var imp = importe_(bruto.replace(/[^\d,.]/g, ''));
  var comercio = celda_(txt_(p.comercio) || txt_(p.nombre) || 'Pago con tarjeta', 80);
  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (e) {}
  try {
    var d = leerTodo_(), hoy = d.hoy;
    var t = walletTarjeta_(p.tarjeta, d);
    var cuenta = t.cuenta || txt_(d.ajustes.wallet_cuenta_defecto) || txt_(d.ajustes.nomina_cuenta) || 'Cuenta Nomina ING';
    if (!(imp > 0)) {                                                  // Apple a veces no manda el importe
      var l = walletPend_();
      l.push({ id: Utilities.getUuid().slice(0, 8), f: hoy, hora: Utilities.formatDate(new Date(), TZ, 'HH:mm'), comercio: comercio, cuenta: cuenta, libro: t.libro });
      walletGuardarPend_(l);
      registrar_('Wallet: pago sin importe', comercio, a.nombre);
      return { ok: false, texto: '⚠️ Apple no ha pasado el importe del pago en ' + comercio + '. Lo tienes en la app para completarlo.' };
    }
    var ck = 'wp_' + hash_(norm_(p.tarjeta) + '|' + norm_(comercio) + '|' + imp.toFixed(2), 'wallet').slice(0, 40), cache = CacheService.getScriptCache();
    if (cache.get(ck)) return { ok: true, repetido: true, texto: '✓ Ya estaba apuntado: ' + eur_(imp) + ' en ' + comercio + '.' };
    var item, revisar = !t.segura, cat;
    if (devolucion) {
      revisar = true;
      cat = t.libro === 'casa' ? 'Gasto Casa' : ((d.cats.filter(function (x) { return x.n === 'Ingreso Otros'; })[0] || {}).n || 'Ingreso Otros');
      item = t.libro === 'casa'
        ? { libro: 'casa', f: hoy, tipo: 'Ingreso', cat: cat, concepto: 'Devolución ' + comercio + ' 📲', imp: imp, destino: cuenta, quien: 'Ambos' }
        : { libro: 'personal', f: hoy, tipo: 'Ingreso', cat: cat, imp: imp, origen: '', destino: cuenta, nota: 'Devolución ' + comercio + ' 📲 (revisar)' };
    } else if (t.libro === 'casa') {
      item = { libro: 'casa', f: hoy, tipo: 'Gasto', cat: 'Gasto Casa', concepto: comercio + ' 📲', imp: imp, origen: cuenta, quien: 'Ambos' };
      cat = 'Gasto Casa';
    } else {
      var k = walletCategoria_(comercio, cuenta, imp, d, hoy);
      cat = k.cat; revisar = revisar || !k.segura;
      item = { libro: 'personal', f: hoy, tipo: 'Gasto', cat: cat, imp: imp, origen: cuenta, destino: '',
               nota: comercio + ' 📲' + (revisar ? ' (revisar)' : '') };
    }
    var tk = nuevaSesion_(), r;
    try { r = agenteConfirmar(tk, [item]); } finally { salir(tk); }
    if (!r || !r.ok) return { ok: false, texto: '⚠️ No se ha podido apuntar ' + eur_(imp) + ' en ' + comercio + ': ' + ((r && r.error) || 'error') + '. Apúntalo en la app.' };
    recalcularWidget_(r.d);                               // el widget del iPhone, exacto al momento (los datos ya están leídos)
    cache.put(ck, '1', 180);
    registrar_('Wallet: pago apuntado', eur_(imp) + ' · ' + comercio + ' · ' + cuenta, a.nombre);
    return { ok: true, texto: (devolucion ? '↩️ Devolución de ' : '✓ ') + eur_(imp) + ' en ' + comercio + ' → ' + cat.replace(/\s+$/, '') + ' · ' + cuenta.replace(/^Cuenta /, '') +
             (t.libro === 'casa' ? ' (casa)' : '') + (revisar ? '\nRevísalo en la app: ' + (!t.segura ? 'tarjeta nueva, pon su cuenta en la hoja TARJETAS.' : 'no estoy seguro de la categoría.') : '') };
  } finally { try { lock.releaseLock(); } catch (e) {} }
}

/* ─────────────────────────────────────────────────────────
   7. COMPROBAR QUE TODO ESTÁ EN SU SITIO
   Ejecuta esto una vez después de pegar el código.
   ───────────────────────────────────────────────────────── */
/** Semana del periodo (1-5): la 1 va del día de cobro al primer domingo. Igual que en la app. */
function semanaDe_(f, p) {
  var U = function (s) { return Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)); };
  var dow = new Date(U(p.ini)).getUTCDay(), iso = ((dow + 6) % 7) + 1, dom1 = U(p.ini) + ((7 - iso) % 7) * 864e5, t = U(f);
  if (t <= dom1) return 1;
  return Math.min(5, 1 + Math.ceil((t - dom1) / (7 * 864e5)));
}

/** Solo el dueño (desde el editor o con su cuenta de Google): las funciones de mantenimiento
 *  no deben poder lanzarse desde la página pública con google.script.run. */
function soloDueno_() {
  try {
    var yo = Session.getEffectiveUser().getEmail(), quien = Session.getActiveUser().getEmail();
    if (quien && quien === yo) return true;
  } catch (e) {}
  Logger.log('Solo el dueño puede ejecutar esto desde el editor.');
  return false;
}

/** Revisión de los datos de la hoja. Ejecútala desde el editor: escribe el informe en el registro
 *  de ejecución y no devuelve nada (no sirve de nada llamarla desde la web). */
function auditarDatos() {
  if (!soloDueno_()) return;
  var L = [], aviso = function (t) { L.push('⚠️ ' + t); }, bien = function (t) { L.push('✓ ' + t); };
  var hoy = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  var d = leerTodo_(), cats = {}, ctas = {};
  d.cats.forEach(function (c) { cats[c.n] = c; });
  datos_('PRESUPUESTOS').forEach(function (r) { if (txt_(r[0])) cats[txt_(r[0])] = cats[txt_(r[0])] || { n: txt_(r[0]), b: txt_(r[2]) }; });
  d.saldos.forEach(function (x) { ctas[x.n] = 1; });
  (d.cuentas || []).forEach(function (c) { ctas[c] = 1; });
  try { hoja_('LISTAS').getRange('D5:D60').getValues().forEach(function (r) { if (txt_(r[0])) ctas[txt_(r[0])] = 1; }); } catch (e) {}

  // CONFIG: periodos seguidos, sin huecos ni solapes, y con margen hacia delante
  var P = d.periodos, hu = 0;
  for (var i = 1; i < P.length; i++) {
    var esp = Utilities.formatDate(new Date(fecha_(P[i - 1].fin).getTime() + 864e5), TZ, 'yyyy-MM-dd');
    if (P[i].ini !== esp) { hu++; aviso('CONFIG: entre ' + P[i - 1].nombre + ' ' + P[i - 1].anio + ' (acaba ' + P[i - 1].fin + ') y ' + P[i].nombre + ' ' + P[i].anio + ' (empieza ' + P[i].ini + ') hay hueco o solape'); }
    if (P[i].ini > P[i].fin) aviso('CONFIG: ' + P[i].nombre + ' ' + P[i].anio + ' acaba antes de empezar');
  }
  if (!hu) bien('CONFIG: ' + P.length + ' periodos seguidos, del ' + P[0].ini + ' al ' + P[P.length - 1].fin);
  var finUlt = P[P.length - 1].fin;
  if (finUlt < Utilities.formatDate(new Date(Date.now() + 120 * 864e5), TZ, 'yyyy-MM-dd')) aviso('CONFIG: los periodos se acaban el ' + finUlt + ' (añade más)');

  // MOVIMIENTOS
  var h = hoja_('MOVIMIENTOS'), n = h.getLastRow() - 1, v = n > 0 ? h.getRange(2, 1, n, 11).getValues() : [];
  var fo = n > 0 ? h.getRange(2, 2, n, 3).getFormulas() : [], vis = {}, prob = { fecha: [], tipo: [], cat: [], cta: [], imp: [], form: [], per: [], dup: [], fut: [], esp: [], sem: [] };
  var tipos = { 'Gasto': 1, 'Ingreso': 1, 'Ahorro': 1, 'Inversión': 1, 'Devolución': 1 }, filas = 0;
  v.forEach(function (r, k) {
    var fila = k + 2;
    if (!txt_(r[0]) && !txt_(r[6]) && !txt_(r[8])) return;
    filas++;
    var f = iso_(r[0]);
    if (!f) { prob.fecha.push(fila); return; }
    if (f > hoy) prob.fut.push(fila + ' (' + f + ')');
    if (!tipos[txt_(r[5])]) prob.tipo.push(fila + ' «' + txt_(r[5]) + '»');
    if (!cats[txt_(r[6])]) prob.cat.push(fila + ' «' + txt_(r[6]) + '»');
    if (String(r[6]) !== txt_(r[6])) prob.esp.push(fila);
    if (!ctas[txt_(r[7])]) prob.cta.push(fila + ' «' + txt_(r[7]) + '»');
    var cb = cats[txt_(r[6])] && cats[txt_(r[6])].b;
    if (!(num_(r[8]) > 0) && !(num_(r[8]) < 0 && cb === 'ahorro' && txt_(r[5]) === 'Gasto')) prob.imp.push(fila + ' (' + r[8] + ')');
    var pp = null; d.periodos.forEach(function (p) { if (f >= p.ini && f <= p.fin) pp = p; });
    if (pp && (num_(r[1]) !== pp.anio || num_(r[2]) !== pp.mes || num_(r[3]) !== semanaDe_(f, pp))) prob.sem.push(fila + ' (hoja ' + r[1] + '/' + r[2] + '/s' + r[3] + ', debería ' + pp.anio + '/' + pp.mes + '/s' + semanaDe_(f, pp) + ')');
    if (!fo[k][0] || !fo[k][1] || !fo[k][2]) prob.form.push(fila);
    if (!d.periodos.some(function (p) { return f >= p.ini && f <= p.fin; })) prob.per.push(fila + ' (' + f + ')');
    var key = [f, txt_(r[5]), txt_(r[6]), txt_(r[7]), num_(r[8]).toFixed(2), txt_(r[10])].join('|');
    if (vis[key]) prob.dup.push(vis[key] + '=' + fila); else vis[key] = fila;
  });
  var nombres = { fecha: 'sin fecha válida', fut: 'con fecha futura', tipo: 'con tipo raro', cat: 'con categoría que no está en PRESUPUESTOS', esp: 'con espacios de más en la categoría',
                  cta: 'con cuenta desconocida', imp: 'con importe 0 o no numérico', form: 'sin fórmulas de Año/Periodo/Semana', sem: 'con año, mes o semana distintos a los de la app', per: 'fuera de los periodos de CONFIG', dup: 'repetidos (misma fecha, tipo, categoría, cuenta, importe y nota)' };
  Object.keys(prob).forEach(function (k) { if (prob[k].length) aviso('MOVIMIENTOS: ' + prob[k].length + ' ' + nombres[k] + ': ' + prob[k].slice(0, 12).join(', ') + (prob[k].length > 12 ? '…' : '')); });
  bien('MOVIMIENTOS: ' + filas + ' apuntes revisados');

  // CASA (registro)
  var cprob = [];
  d.casa.registro.forEach(function (r) {
    if (!(r.imp > 0)) cprob.push(r.fila + ' importe ' + r.imp);
    if (['Gasto', 'Ingreso', 'Ahorro'].indexOf(r.tipo) < 0) cprob.push(r.fila + ' tipo «' + r.tipo + '»');
    if (r.f > hoy) cprob.push(r.fila + ' fecha futura ' + r.f);
  });
  if (cprob.length) aviso('CASA: ' + cprob.slice(0, 15).join(' · ')); else bien('CASA: ' + d.casa.registro.length + ' apuntes del registro sin problemas');

  // SALDOS, AJUSTES, PRESUPUESTOS
  var sv = {}; d.saldos.forEach(function (x) { if (sv[x.n]) aviso('SALDOS: «' + x.n + '» está repetida'); sv[x.n] = 1; if (x.n !== 'Efectivo' && !x.fecha) aviso('SALDOS: «' + x.n + '» sin fecha'); });
  bien('SALDOS: ' + d.saldos.length + ' cuentas');
  var ak = {}; datos_('AJUSTES').forEach(function (r) { var k = txt_(r[0]); if (!k) return; if (ak[k]) aviso('AJUSTES: «' + k + '» está repetida (se usa la última)'); ak[k] = 1; });
  var pk = {}; datos_('PRESUPUESTOS').forEach(function (r) { var k = txt_(r[0]); if (!k) return; if (pk[k]) aviso('PRESUPUESTOS: «' + k + '» está repetida'); pk[k] = 1;
    if (['ocio', 'ingreso', 'fijo', 'variable', 'ahorro', 'traspaso'].indexOf(txt_(r[2])) < 0) aviso('PRESUPUESTOS: «' + k + '» con bloque raro «' + txt_(r[2]) + '»'); });
  // Propiedades del script (sesiones, claves…)
  var props = PropertiesService.getScriptProperties().getProperties(), tam = 0, nk = 0;
  Object.keys(props).forEach(function (k) { nk++; tam += k.length + String(props[k]).length; });
  (tam > 400000 ? aviso : bien)('Propiedades del script: ' + nk + ' claves, ' + Math.round(tam / 1024) + ' KB (límite 500 KB)');
  // (Los activadores no se cuentan aquí: hacerlo pediría a Google un permiso nuevo solo para esto.)
  var celdas = 0; ss_().getSheets().forEach(function (s) { celdas += s.getMaxRows() * s.getMaxColumns(); });
  (celdas > 8e6 ? aviso : bien)('Celdas de la hoja: ' + celdas + ' (límite 10 millones)');
  Logger.log('INFORME\n' + L.join('\n'));
}

function comprobarTodo() {
  try { var yo = Session.getEffectiveUser().getEmail(); if (yo) PropertiesService.getScriptProperties().setProperty('correo_dueno', yo); } catch (e) {}
  var permisos = '';
  try {
    var st = ScriptApp.getAuthorizationInfo(ScriptApp.AuthMode.FULL).getAuthorizationStatus();
    permisos = st === ScriptApp.AuthorizationStatus.NOT_REQUIRED ? '✓ Permisos concedidos (incluido enviar avisos por Gmail)'
             : '✗ FALTAN PERMISOS: pulsa Ejecutar y luego "Revisar permisos" y acepta todo';
  } catch (e) { permisos = '· No se han podido comprobar los permisos'; }
  if (permisos.charAt(0) === '✗') {
    var faltanP = [];
    ['spreadsheets', 'script.send_mail', 'userinfo.email', 'script.container.ui', 'script.external_request', 'drive', 'script.scriptapp']
      .forEach(function (s) {
        try {
          var i = ScriptApp.getAuthorizationInfo(ScriptApp.AuthMode.FULL, ['https://www.googleapis.com/auth/' + s]);
          if (i.getAuthorizationStatus() === ScriptApp.AuthorizationStatus.REQUIRED) faltanP.push(s);
        } catch (e) { faltanP.push(s + '?'); }
      });
    permisos += '\n   Sin conceder: ' + (faltanP.join(', ') || 'ninguno de los habituales');
  }
  var faltan = [], L = [];
  L.push(permisos);
  ['MOVIMIENTOS', 'PLANTILLA MENSUAL', 'PANEL AHORRO', 'CASA', 'PATRIMONIO',
   'HIPOTECA', 'CONFIG', 'LISTAS', 'PRESUPUESTOS', 'SALDOS', 'AJUSTES'].forEach(function (n) {
    if (ss_().getSheetByName(n)) L.push('✓ ' + n); else { L.push('✗ FALTA ' + n); faltan.push(n); }
  });

  var p = PropertiesService.getScriptProperties();
  var hp = p.getProperty('hash') || '';
  L.push(/^v2\$/.test(hp) ? '✓ Contraseña guardada con cifrado reforzado' : '· Contraseña con cifrado antiguo: se refuerza sola la próxima vez que entres');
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
}

/** Ejecútala una vez desde el editor si comprobarTodo dice que faltan permisos:
 *  fuerza a Google a pedir los permisos que falten. No envía ningún correo. */
function permitirAvisos() {
  var quedan = MailApp.getRemainingDailyQuota();
  var yo = Session.getEffectiveUser().getEmail();          // permiso: ver tu dirección de correo
  if (yo) PropertiesService.getScriptProperties().setProperty('correo_dueno', yo);
  try { SpreadsheetApp.getUi(); }                           // permiso: ventanas y menú dentro de la hoja
  catch (e) { if (/permis|autoriz|authoriz/i.test(e.message)) throw e; }
  Logger.log('✓ Permisos concedidos. Los avisos irán a ' + (yo || '(sin correo)') + '. Correos disponibles hoy: ' + quedan);
}

/** Menú propio dentro de la hoja. */
/** Cuando cambias algo a mano en la hoja: el asistente vuelve a leerla y la app abierta se recarga sola
 *  (pregunta cada poco con haCambiado). Disparador simple: no necesita permisos nuevos. */
function onEdit(e) {
  try {
    CacheService.getScriptCache().remove(CTX_INTERP_);
    PropertiesService.getScriptProperties().setProperty('ult_edicion_hoja', String(Date.now()));
    var n = e && e.range ? e.range.getSheet().getName() : '';
    if (/^(MOVIMIENTOS|CASA|TRASPASOS|SALDOS)$/.test(n)) escribirSaldosHoy_(leerTodo_());   // saldo de hoy al momento
  } catch (err) {}
}
/** La app pregunta si la hoja ha cambiado a mano desde que cargó los datos (ms). Barato: no lee la hoja. */
function haCambiado(token, desde) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  var t = parseInt(PropertiesService.getScriptProperties().getProperty('ult_edicion_hoja') || '0', 10);
  return { ok: true, cambio: t > (Number(desde) || 0), t: t };
}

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

/* ─────────────────────────────────────────────────────────
   11. AGENTE (Claude o Gemini)
   Entiende lo que le cuentas, propone los apuntes con un resumen
   y solo escribe cuando confirmas. Las claves de la IA viven en
   Propiedades del script (Configuración del proyecto → Propiedades
   del script), nunca en el código:
     ANTHROPIC_API_KEY   clave de la Claude Console
     GEMINI_API_KEY      (opcional) clave de Google AI Studio
     AGENTE_MOTOR        claude | gemini   (si falta: el que tenga clave)
   El modelo se cambia en AJUSTES: agente_modelo_claude / agente_modelo_gemini.
   ───────────────────────────────────────────────────────── */
var AGENTE_MAX_DIA = 300;           // llamadas a la IA por día, como freno de gasto
var CTA_CONJUNTA = 'Cuenta NoCuenta ING Conjunta';

function agenteCfg_(aj) {
  var p = PropertiesService.getScriptProperties();
  var kc = p.getProperty('ANTHROPIC_API_KEY') || '', kg = p.getProperty('GEMINI_API_KEY') || '';
  var motor = (p.getProperty('AGENTE_MOTOR') || '').toLowerCase();
  if (motor !== 'claude' && motor !== 'gemini') motor = kc ? 'claude' : kg ? 'gemini' : '';
  aj = aj || {};
  return {
    motor: motor,
    clave: motor === 'claude' ? kc : motor === 'gemini' ? kg : '',
    modelo: motor === 'gemini' ? (txt_(aj.agente_modelo_gemini) || 'gemini-flash-latest')
                               : (txt_(aj.agente_modelo_claude) || 'claude-haiku-5-5'),
    saldosAuto: txt_(aj.agente_saldos_auto || 'SI').toUpperCase() !== 'NO',
    ahorro: txt_(aj.agente_ahorro || 'SI').toUpperCase() !== 'NO',
    esfuerzo: ({ bajo: 'low', low: 'low', medio: 'medium', medium: 'medium', alto: 'high', high: 'high' })[txt_(aj.agente_esfuerzo || 'bajo').toLowerCase()] || 'low',
    topeMes: (function (v) { var x = parseFloat(String(v === undefined || v === null || v === '' ? 1 : v).replace(',', '.')); return isNaN(x) ? 1 : x; })(aj.agente_tope_mes_usd),
    precios: agentePrecios_(aj)
  };
}

/** Lo que el agente sabe de tu sistema: reglas, cuentas, categorías y datos de ahora. */
function agentePrompt_(d, ctx, hoy) { var p = agentePartes_(d, ctx, hoy); return p.fijo + '\n\n' + p.vivo; }

/** El prompt en dos partes para ahorrar:
 *  · fijo: reglas, categorías, cuentas y la tabla de la casa. Casi nunca cambia → se guarda en la
 *    caché de Claude y en las siguientes preguntas cuesta un 10 %.
 *  · vivo: fecha, saldos, situación del periodo y últimos apuntes. Cambia → va aparte, compacto. */
function agentePartes_(d, ctx, hoy) {
  var c = ctx || {}, llev = {};
  (c.categorias || []).forEach(function (x) { if (x && x.cat) llev[x.cat] = x.llevas; });
  var cats = d.cats.map(function (x) { return '- ' + x.n + ' [' + x.g + '·' + x.b + (x.p ? '·' + num2_(x.p) : '') + ']'; }).join('\n');
  var ctas = d.saldos.map(function (x) { return '- ' + x.n + (x.uso ? ': ' + x.uso : ''); }).join('\n');
  var fijos = (d.casa.fijos || []).filter(function (f) { return f.activo; })
    .map(function (f) { return '- ' + f.n + ': Raúl ' + num2_(f.debeR) + ' · Paula ' + num2_(f.debeP); }).join('\n');
  var H = agenteHabituales_(d), nomCats = d.cats.map(function (x) { return x.n; });
  var ctasOk = d.saldos.map(function (x) { return x.n; }).concat(d.cuentas || []);
  var hab = nomCats.map(function (n) {
    var t = Object.keys(H[n] || {}).filter(function (k) { return ctasOk.indexOf(H[n][k]) >= 0; });
    return t.length ? '- ' + n + ': ' + t.map(function (k) { return k + ' ' + H[n][k]; }).join(' · ') : '';
  }).filter(String).join('\n');
  var fijo = [
    'Eres el agente de finanzas de Raúl en su app «Mis Finanzas». Español de España, de tú, breve.',
    'Conviertes lo que cuenta (gastos, ingresos, traspasos, aportaciones a la casa, devoluciones de Paula) en apuntes exactos para que todo cuadre al céntimo, y respondes dudas sobre sus números con los datos dados.',
    'Fechas relativas («ayer», «el viernes») desde HOY (abajo). Sin fecha = hoy.',
    'REGLAS',
    '1. Dos libros separados: «personal» (MOVIMIENTOS) y «casa» (conjunta con Paula, hoja CASA). Nunca mezcles.',
    '2. Mes financiero de nómina a nómina.',
    '3. Cuentas con nombre EXACTO de la lista. Gasto: origen = con qué pagó. Ingreso: destino = dónde entra. Ahorro/Inversión: origen (normalmente la Nómina) y destino la cuenta de ahorro (Fondo Emergencia → Trade Republic); si el «ahorro» es una compra (Muebles Casa), sin destino. Devolución = reponer lo sacado de una hucha: origen quien paga, destino la hucha.',
    '4. Traspaso entre cuentas suyas que no es gasto ni ahorro (ocio de la Nómina a la NoCuenta, mover dinero): libro «traspaso» con origen y destino. No cuenta en presupuesto.',
    '5. Dinero que solo pasa por su cuenta (paga algo de Paula y se lo devuelve, compras con efectivo que ingresará): categoría «Adelantos que se compensan 🔁» (Gasto al pagar, Ingreso al volver). Compra compartida: su parte a su categoría real, la de Paula a Adelantos.',
    '6. Casa: aportaciones = Ingreso por concepto (Hipoteca, Seguro de Hogar, Comunidad…), quien Raúl o Paula, cuenta Cuenta NoCuenta ING Conjunta; la de Raúl sale de la Nómina salvo que diga otra. «He pagado mi parte de la casa» = desglosa con la tabla CASA (importes de Raúl). Recibos cobrados en la conjunta = Gasto, quien Ambos. Categorías casa: «Gasto Casa» o «Fondo de Emergencia».',
    '7. Ocio: desde Cuenta NoCuenta ING, categoría «Ocio Personal 💲». Cenas con amigos → categoría de cenas.',
    '8. Si no dice la cuenta, usa la CUENTA HABITUAL de esa categoría (tabla de abajo) y NO preguntes: Raúl ve la propuesta y la corrige si hace falta. Las categorías de ahorro no son cuentas: su dinero va a su cuenta habitual. Nunca inventes importes ni categorías; pregunta solo si falta el importe o hay dos lecturas de verdad distintas.',
    '9. Importe positivo en euros con punto (31.05). Categorías EXACTAS de la lista, con emojis y espacios.',
    '10. «respuesta»: 1-2 frases con lo entendido o la respuesta. No repitas los apuntes. No digas «hecho», «anotado» ni «registrado»: es una propuesta que Raúl confirma con un botón.',
    '',
    'CATEGORÍAS PERSONALES [grupo·bloque·presupuesto €]',
    cats,
    '',
    'CUENTAS',
    ctas,
    '',
    'CASA · aportación mensual por concepto (€)',
    fijos || '(sin datos)',
    '',
    'CUENTA HABITUAL POR CATEGORÍA (tipo: cuenta)',
    hab || '(sin historial)'
  ].join('\n');
  var sit = [];
  [['periodo', 'Periodo'], ['ingresos', 'Ingresos'], ['gastos', 'Gastos'], ['ahorro', 'Ahorro'], ['ocioDisponible', 'Ocio del periodo'],
   ['ocioGastado', 'Ocio gastado'], ['ocioTeQueda', 'Ocio que queda'], ['presupuestoSinGastar', 'Presupuesto sin gastar'],
   ['adelantosPorCompensar', 'Adelantos por compensar'], ['pendienteReponerAhorros', 'Pendiente de reponer a ahorros']].forEach(function (k) {
    if (c[k[0]] !== undefined && c[k[0]] !== null && c[k[0]] !== '') sit.push(k[1] + ': ' + (typeof c[k[0]] === 'number' ? num2_(c[k[0]]) : String(c[k[0]]).slice(0, 80)));
  });
  var gastado = Object.keys(llev).filter(function (k) { return llev[k]; }).map(function (k) { return k + ' ' + num2_(llev[k]); }).join(' · ');
  var saldos = d.saldos.map(function (x) { return x.n + ' ' + num2_(x.imp) + (x.fecha ? ' (' + x.fecha + ')' : ''); }).join(' · ');
  var prest = (d.prestamos || []).filter(function (x) { return !x.fin; }).map(function (x) { return '«' + x.n + '» (' + (x.debo ? 'Raúl debe a ' : 'le debe a Raúl ') + x.quien + ')'; }).join(' · ');
  var deudas = (d.deudasAhorro || []).filter(function (x) { return x.imp - x.devuelto > 0.005 && !x.fin; })
    .map(function (x) { return x.n + ' ' + num2_(x.imp - x.devuelto) + Object.keys(x.otros || {}).map(function (n) { return ' (' + n + ' debe ' + num2_(x.otros[n]) + ')'; }).join(''); }).join(' · ');
  var ult = d.movs.slice(0, 12).map(function (m) { return m.f + '|' + m.tipo + '|' + m.cat + '|' + m.cta + '|' + num2_(m.imp) + (m.nota ? '|' + String(m.nota).slice(0, 40) : ''); }).join('\n');
  var ultCasa = (d.casa.registro || []).slice(0, 6).map(function (m) { return m.f + '|' + m.tipo + '|' + m.concepto + '|' + m.quien + '|' + num2_(m.imp); }).join('\n');
  var vivo = [
    'HOY: ' + hoy + ' (' + ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'][new Date(hoy + 'T12:00:00').getDay()] + ')',
    'SALDOS: ' + saldos,
    'PERIODO ACTUAL: ' + (sit.join(' · ') || '(sin datos)'),
    'GASTADO POR CATEGORÍA: ' + (gastado || '(nada)'),
    'PENDIENTE DE REPONER A AHORROS: ' + (deudas || 'nada') + (deudas ? '. Al reponer: Devolución a Fondo Emergencia, destino la hucha y nota exacta «Repone: <nombre de la deuda>»; si lo pone otra persona, añade « · pagado por <persona>»' : ''),
    'PRÉSTAMOS: ' + (prest || 'ninguno') + '. Prestar = Gasto y que se lo devuelvan = Ingreso; que le presten = Ingreso; todo en la categoría «' + CAT_PRESTAMOS + '» y nota exacta «Préstamo: <nombre>». Pagar lo que debe = Gasto en la categoría que lo paga, con esa misma nota.',
    'ÚLTIMOS APUNTES PERSONALES (fecha|tipo|categoría|cuenta|€|nota):',
    ult || '(ninguno)',
    'ÚLTIMOS APUNTES CASA (fecha|tipo|concepto|quién|€):',
    ultCasa || '(ninguno)'
  ].join('\n');
  return { fijo: fijo, vivo: vivo };
}

/** Cuenta habitual de cada categoría según tu historial (la más usada en los últimos 300 apuntes).
 *  Para Gasto es con qué pagas; para Ingreso, dónde entra; para Ahorro/Inversión, dónde se guarda. */
function agenteHabituales_(d) {
  var cnt = {};
  (d.movs || []).slice(0, 300).forEach(function (m) {
    if (!m.cat || !m.cta) return;
    var k = m.cat + '\u0001' + m.tipo; cnt[k] = cnt[k] || {}; cnt[k][m.cta] = (cnt[k][m.cta] || 0) + 1;
  });
  var out = {};
  Object.keys(cnt).forEach(function (k) {
    var best = Object.keys(cnt[k]).sort(function (a, b) { return cnt[k][b] - cnt[k][a]; })[0];
    var p = k.split('\u0001'); out[p[0]] = out[p[0]] || {}; out[p[0]][p[1]] = best;
  });
  return out;
}

/** Si el mensaje no menciona ninguna fecha, todo va con la fecha de hoy (la IA a veces se despista). */
function agenteFechas_(items, texto, hoy) {
  var t = String(texto || '').toLowerCase();
  var hayFecha = /\b(ayer|anteayer|antes de ayer|anoche|ma[ñn]ana|lunes|martes|mi[ée]rcoles|jueves|viernes|s[áa]bado|domingo|semana|mes pasado|d[íi]a \d|el \d{1,2}\b|\d{1,2}\/\d{1,2}|hace \d|hace un|hace dos|hace tres|enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)/.test(t);
  if (!hayFecha) (items || []).forEach(function (x) { x.f = hoy; });
  return items;
}

function num2_(n) { n = Number(n) || 0; return (Math.round(n * 100) / 100).toFixed(2).replace(/\.00$/, ''); }

/** Esquema de la respuesta (el mismo para Claude y Gemini). */
function agenteEsquema_() {
  return {
    type: 'object',
    properties: {
      respuesta: { type: 'string', description: 'Texto breve para Raúl' },
      apuntes: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            libro: { type: 'string', enum: ['personal', 'casa', 'traspaso'] },
            fecha: { type: 'string', description: 'AAAA-MM-DD' },
            tipo: { type: 'string', enum: ['Ingreso', 'Gasto', 'Ahorro', 'Inversión', 'Devolución'] },
            categoria: { type: 'string' },
            concepto: { type: 'string', description: 'Solo casa: Hipoteca 🏡, Luz 💡…' },
            importe: { type: 'number' },
            origen: { type: 'string', description: 'Cuenta de la que sale el dinero' },
            destino: { type: 'string', description: 'Cuenta a la que entra el dinero' },
            quien: { type: 'string', enum: ['Raúl', 'Paula', 'Ambos'] },
            nota: { type: 'string' }
          },
          required: ['libro', 'fecha', 'importe']
        }
      },
      preguntas: { type: 'array', items: { type: 'string' } }
    },
    required: ['respuesta', 'apuntes', 'preguntas']
  };
}

function agenteClaude_(cfg, sistema, conv) {
  var msgs = conv.map(function (m) { return { role: m.rol === 'yo' ? 'user' : 'assistant', content: m.texto }; });
  var partes = typeof sistema === 'string' ? { fijo: sistema, vivo: '' } : sistema;
  // Ahorro: el bloque fijo (herramienta + reglas + listas) va a la caché 5 min (las siguientes
  // preguntas lo pagan al 10 %); sin «pensar» y con esfuerzo bajo, que es extraer datos, no razonar.
  var system = [{ type: 'text', text: partes.fijo, cache_control: { type: 'ephemeral' } }];
  if (partes.vivo) system.push({ type: 'text', text: partes.vivo });
  var cuerpo = {
    model: cfg.modelo, max_tokens: 1500, system: system, messages: msgs,
    tools: [{ name: 'responder', description: 'Respuesta para Raúl con los apuntes propuestos', input_schema: agenteEsquema_() }],
    tool_choice: { type: 'tool', name: 'responder' }
  };
  if (cfg.ahorro) { cuerpo.thinking = { type: 'disabled' }; cuerpo.output_config = { effort: cfg.esfuerzo }; }
  var r = UrlFetchApp.fetch('https://api.anthropic.com/v1/messages', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'x-api-key': cfg.clave, 'anthropic-version': '2023-06-01' },
    payload: JSON.stringify(cuerpo)
  });
  var code = r.getResponseCode(), b = {};
  try { b = JSON.parse(r.getContentText()); } catch (e) {}
  if (code === 400 && cfg.ahorro && /thinking|effort|output_config/i.test(JSON.stringify(b.error || ''))) {
    return agenteClaude_({ motor: cfg.motor, clave: cfg.clave, modelo: cfg.modelo, ahorro: false }, partes, conv);   // modelo sin esas opciones
  }
  if (code !== 200) throw new Error(code === 401 ? 'La clave de Claude no es válida' :
                                    code === 429 ? 'Has llegado al límite de uso de Claude; espera un poco' :
                                    (b.error && b.error.message) || ('Claude ha respondido ' + code));
  agenteUso_(cfg, b.usage || {});
  var t = (b.content || []).filter(function (x) { return x.type === 'tool_use'; })[0];
  if (!t) throw new Error('Claude no ha devuelto apuntes');
  return t.input;
}

/** Lleva la cuenta de lo que gasta el agente, por mes (en las propiedades del script).
 *  Precios por millón de tokens en AJUSTES (por defecto, Claude Haiku 5.5). */
function agenteUso_(cfg, u) {
  try {
    var mes = Utilities.formatDate(new Date(), TZ, 'yyyy-MM'), k = 'AGENTE_USO_' + mes;
    var p = PropertiesService.getScriptProperties(), a = {};
    try { a = JSON.parse(p.getProperty(k) || '{}'); } catch (e) {}
    var cw = u.cache_creation_input_tokens || 0, cr = u.cache_read_input_tokens || 0, inp = u.input_tokens || 0, out = u.output_tokens || 0;
    var pr = cfg.precios || agentePrecios_({});
    var usd = (inp * pr.entrada + cw * pr.escritura + cr * pr.lectura + out * pr.salida) / 1e6;
    a.n = (a.n || 0) + 1; a.in = (a.in || 0) + inp; a.cw = (a.cw || 0) + cw; a.cr = (a.cr || 0) + cr; a.out = (a.out || 0) + out;
    a.usd = Math.round(((a.usd || 0) + usd) * 1e6) / 1e6;
    p.setProperty(k, JSON.stringify(a));
    return { usd: usd, inp: inp, cw: cw, cr: cr, out: out };
  } catch (e) { console.error('agenteUso_: ' + e.message); return null; }
}
function agenteUsoMes_() {
  var k = 'AGENTE_USO_' + Utilities.formatDate(new Date(), TZ, 'yyyy-MM');
  try { return JSON.parse(PropertiesService.getScriptProperties().getProperty(k) || '{}'); } catch (e) { return {}; }
}
function agentePrecios_(aj) {
  function n(v, d) { var x = parseFloat(String(v === undefined || v === null || v === '' ? d : v).replace(',', '.')); return isNaN(x) ? d : x; }
  return { entrada: n(aj.agente_precio_entrada, 0.10), salida: n(aj.agente_precio_salida, 0.50),
           escritura: n(aj.agente_precio_cache_escritura, 0.125), lectura: n(aj.agente_precio_cache_lectura, 0.01) };
}

function agenteGemini_(cfg, sistema, conv) {
  var contents = conv.map(function (m) { return { role: m.rol === 'yo' ? 'user' : 'model', parts: [{ text: m.texto }] }; });
  var r = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(cfg.modelo) + ':generateContent', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'x-goog-api-key': cfg.clave },
    payload: JSON.stringify({
      systemInstruction: { parts: [{ text: sistema }] }, contents: contents,
      generationConfig: { temperature: 0.2, responseMimeType: 'application/json', responseSchema: agenteEsquemaGemini_(agenteEsquema_()) }
    })
  });
  var code = r.getResponseCode(), b = {};
  try { b = JSON.parse(r.getContentText()); } catch (e) {}
  if (code !== 200) throw new Error(code === 400 && /API key/i.test(r.getContentText()) ? 'La clave de Gemini no es válida' :
                                    code === 429 ? 'Has llegado al límite gratuito de Gemini; espera un poco' :
                                    (b.error && b.error.message) || ('Gemini ha respondido ' + code));
  var txt = (((b.candidates || [])[0] || {}).content || {}).parts;
  txt = txt && txt[0] && txt[0].text;
  if (!txt) throw new Error('Gemini no ha devuelto respuesta');
  return JSON.parse(txt);
}
/** Gemini no acepta «description» dentro de enum ni algunos campos: se limpian. */
function agenteEsquemaGemini_(s) {
  if (Array.isArray(s)) return s.map(agenteEsquemaGemini_);
  if (!s || typeof s !== 'object') return s;
  var o = {};
  Object.keys(s).forEach(function (k) { o[k] = agenteEsquemaGemini_(s[k]); });
  return o;
}

/** Comprueba y completa cada apunte propuesto. No se fía de nada de lo que llega. */
function agenteNormalizar_(res, d, hoy) {
  var out = [], avisos = [];
  var catsP = d.cats.map(function (c) { return c.n; });
  var ctas = d.saldos.map(function (s) { return s.n; }).concat(d.cuentas || []);
  var catsCasa = (d.casa.categorias || ['Gasto Casa', 'Fondo de Emergencia']);
  var H = agenteHabituales_(d);
  var busca = function (lista, v) {
    v = txt_(v); if (!v) return '';
    if (lista.indexOf(v) >= 0) return v;
    var n = function (s) { return String(s).toLowerCase().replace(/[^a-z0-9áéíóúñü ]/g, '').replace(/\s+/g, ' ').trim(); };
    for (var i = 0; i < lista.length; i++) if (n(lista[i]) === n(v)) return lista[i];
    return null;
  };
  (res.apuntes || []).slice(0, 50).forEach(function (a, i) {
    var n = i + 1, imp = importe_(a.importe), f = fechaValida_(a.fecha) ? String(a.fecha) : (a.fecha ? null : hoy);
    var libro = ['personal', 'casa', 'traspaso'].indexOf(a.libro) >= 0 ? a.libro : 'personal';
    var org = busca(ctas, a.origen), dst = busca(ctas, a.destino);
    // «Fondo Emergencia» es una categoría, no una cuenta: si pone una categoría o deja la cuenta vacía, usa la habitual.
    // Un nombre de cuenta inventado («Banco Falso») se sigue rechazando.
    var esCat = function (v) { return !!busca(catsP, v); };
    var orgMal = org === null && esCat(a.origen), dstMal = dst === null && esCat(a.destino);
    if (libro === 'personal' && (orgMal || dstMal || (!org && !dst && org !== null && dst !== null))) {
      var hcat = busca(catsP, a.categoria), hab = hcat && H[hcat] && (H[hcat][a.tipo] || H[hcat][Object.keys(H[hcat])[0]]);
      if (hab && ctas.indexOf(hab) >= 0) {
        if (a.tipo === 'Gasto') { if (orgMal || !org) org = hab; if (dstMal) dst = ''; }
        else { if (dstMal || !dst) dst = hab; if (orgMal) org = ''; }
      } else { if (orgMal) org = ''; if (dstMal) dst = ''; }
    }
    if (!imp) return avisos.push('Apunte ' + n + ': importe no válido, no lo incluyo.');
    if (!f) return avisos.push('Apunte ' + n + ': fecha no válida, no lo incluyo.');
    if (org === null || dst === null) return avisos.push('Apunte ' + n + ': la cuenta «' + texto_(org === null ? a.origen : a.destino, 40) + '» no existe, no lo incluyo.');
    var x = { libro: libro, f: f, imp: imp, origen: org || '', destino: dst || '', nota: celda_(a.nota || '', 200) };
    if (libro === 'traspaso') {
      if (!org || !dst || org === dst) return avisos.push('Apunte ' + n + ': un traspaso necesita cuenta de origen y de destino distintas.');
      x.tipo = 'Traspaso';
    } else if (libro === 'casa') {
      x.tipo = TIPOS_CASA.indexOf(a.tipo) >= 0 ? a.tipo : null;
      x.cat = busca(catsCasa, a.categoria || (x.tipo === 'Gasto' ? 'Gasto Casa' : 'Gasto Casa'));
      x.concepto = celda_(a.concepto || a.categoria || '', 80);
      x.quien = ['Raúl', 'Paula', 'Ambos'].indexOf(a.quien) >= 0 ? a.quien : (x.tipo === 'Gasto' ? 'Ambos' : 'Raúl');
      x.cta = (x.tipo === 'Gasto' ? x.origen : x.destino) || CTA_CONJUNTA;
      if (d.casa.cuentas.indexOf(x.cta) < 0) x.cta = CTA_CONJUNTA;
      if (x.tipo === 'Gasto' && !x.origen) x.origen = x.cta;
      if (x.tipo !== 'Gasto' && !x.destino) x.destino = x.cta;
      if (x.tipo !== 'Gasto' && x.quien === 'Raúl' && !x.origen) x.origen = txt_(d.ajustes.nomina_cuenta) || 'Cuenta Nomina ING';
      if (!x.tipo) return avisos.push('Apunte ' + n + ': tipo no válido para la casa.');
      if (!x.cat) return avisos.push('Apunte ' + n + ': categoría de la casa no válida.');
      if (!x.concepto) return avisos.push('Apunte ' + n + ': falta el concepto de la casa.');
    } else {
      x.tipo = TIPOS_PERSONAL.indexOf(a.tipo) >= 0 ? a.tipo : null;
      x.cat = busca(catsP, a.categoria);
      if (!x.tipo) return avisos.push('Apunte ' + n + ': tipo no válido.');
      if (!x.cat) return avisos.push('Apunte ' + n + ': la categoría «' + texto_(a.categoria, 40) + '» no existe, no lo incluyo.');
      if (x.tipo === 'Gasto') { if (!x.origen) return avisos.push('Apunte ' + n + ': falta con qué cuenta pagaste.'); x.cta = x.origen; }
      else if (x.tipo === 'Ingreso') { if (!x.destino) return avisos.push('Apunte ' + n + ': falta en qué cuenta entró.'); x.cta = x.destino; }
      else { x.cta = x.destino || x.origen; if (!x.cta) return avisos.push('Apunte ' + n + ': falta la cuenta.'); }
    }
    out.push(x);
  });
  return { items: out, avisos: avisos };
}

/** Cómo quedan los saldos si confirmas: dinero que sale del origen y entra en el destino. */
function agenteSaldos_(items, d) {
  var mapa = {}, orden = [];
  d.saldos.forEach(function (s) { mapa[s.n] = { cuenta: s.n, antes: s.imp, despues: s.imp, desde: s.fecha }; });
  var fx = '';
  var mueve = function (c, v) { if (!c || !mapa[c] || (mapa[c].desde && fx < mapa[c].desde)) return; mapa[c].despues = Math.round((mapa[c].despues + v) * 100) / 100; if (orden.indexOf(c) < 0) orden.push(c); };
  items.forEach(function (x) {
    fx = x.f || '';
    if (x.libro === 'traspaso') { mueve(x.origen, -x.imp); mueve(x.destino, x.imp); return; }
    if (x.tipo === 'Gasto') { mueve(x.origen, -x.imp); return; }
    if (x.tipo === 'Ingreso' && x.libro === 'personal') { mueve(x.destino, x.imp); if (vuelveDe_(x)) mueve(x.origen, -x.imp); return; }
    // Ahorro, Inversión, Devolución y aportaciones a la casa: sale del origen (si es suyo) y entra en el destino
    mueve(x.origen, -x.imp); mueve(x.destino, x.imp);
  });
  return orden.map(function (c) { return { cuenta: mapa[c].cuenta, antes: mapa[c].antes, despues: mapa[c].despues }; });
}

function agenteResumen_(items) {
  return items.map(function (x) {
    var cuando = x.f.split('-').reverse().slice(0, 2).join('/');
    if (x.libro === 'traspaso') return '🔁 Traspaso · ' + eur_(x.imp) + ' · ' + x.origen.replace(/^Cuenta /, '') + ' → ' + x.destino.replace(/^Cuenta /, '') + ' · ' + cuando + (x.nota ? ' · «' + x.nota + '»' : '');
    if (x.libro === 'casa') return '🏠 ' + x.tipo + ' casa · ' + eur_(x.imp) + ' · ' + limpiaNombre_(x.concepto) + ' · ' + x.quien + ' · ' + cuando;
    return x.tipo + ' · ' + eur_(x.imp) + ' · ' + limpiaNombre_(x.cat) + ' · ' + x.cta.replace(/^Cuenta /, '') + ' · ' + cuando + (x.nota ? ' · «' + x.nota + '»' : '');
  }).join('\n');
}

/** Conversación: devuelve la respuesta y los apuntes propuestos (sin guardar nada). */
function agente(token, conversacion, contexto) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  if (!Array.isArray(conversacion) || !conversacion.length) return { ok: false, error: 'Escríbeme algo' };
  var conv = conversacion.slice(-8).map(function (m) {                // solo lo reciente: menos tokens
    return { rol: m && m.rol === 'yo' ? 'yo' : 'agente', texto: String((m && m.texto) || '').slice(0, 1500) };
  }).filter(function (m) { return m.texto.trim(); });
  while (conv.length && conv[0].rol !== 'yo') conv.shift();          // la IA exige empezar por el usuario
  if (!conv.length || conv[conv.length - 1].rol !== 'yo') return { ok: false, error: 'Escríbeme algo' };
  var d = leerTodo_(), hoy = d.hoy, cfg = agenteCfg_(d.ajustes);

  if (!cfg.motor) return agenteReglas_(conv, d, hoy, cfg, '');

  var uso = agenteUsoMes_();
  if (cfg.topeMes > 0 && (uso.usd || 0) >= cfg.topeMes)                 // tope de gasto del mes: sigue con reglas
    return agenteReglas_(conv, d, hoy, cfg, '💶 Has llegado al tope de gasto de la IA de este mes (' + cfg.topeMes + ' $, en AJUSTES). Apunto con reglas: ');
  var c = CacheService.getScriptCache(), kd = 'ag_' + hoy, nd = parseInt(c.get(kd) || '0', 10) + 1;
  c.put(kd, String(nd), 21600);
  if (nd > AGENTE_MAX_DIA) return { ok: false, error: 'Has llegado al máximo de ' + AGENTE_MAX_DIA + ' mensajes por hoy (freno de gasto).' };

  var res;
  try {
    var partes = agentePartes_(d, contexto, hoy);
    res = cfg.motor === 'claude' ? agenteClaude_(cfg, partes, conv) : agenteGemini_(cfg, partes.fijo + '\n\n' + partes.vivo, conv);
  } catch (e) {
    registrar_('Agente: error', String(e.message || e).slice(0, 200), '');
    if (/no es válida|caducad/i.test(e.message || '')) {          // clave caducada: no te quedas sin apuntar
      var k = agenteClave_(d.ajustes);
      return agenteReglas_(conv, d, hoy, cfg, '🔑 La clave de ' + (k ? k.nombre : 'la IA') + ' ha caducado o no es válida. Habla con Claude para renovarla. Mientras, apunto con reglas: ');
    }
    return { ok: false, error: e.message || String(e) };
  }
  var nrm = agenteNormalizar_(res || {}, d, hoy);
  agenteFechas_(nrm.items, conv[conv.length - 1].texto, hoy);
  return {
    ok: true, motor: cfg.motor, modelo: cfg.modelo,
    respuesta: texto_(res.respuesta || '', 1500),
    preguntas: (res.preguntas || []).slice(0, 6).map(function (p) { return texto_(p, 300); }),
    items: nrm.items, avisos: nrm.avisos, resumen: agenteResumen_(nrm.items),
    saldos: agenteSaldos_(nrm.items, d), saldosAuto: cfg.saldosAuto,
    uso: (function () { var u = agenteUsoMes_(); return { n: u.n || 0, usd: u.usd || 0, tope: cfg.topeMes }; })()
  };
}

/** Sin IA (o con la clave caducada): el intérprete de reglas de siempre. */
function agenteReglas_(conv, d, hoy, cfg, prefijo) {
  var r0 = interpretarTexto_(conv[conv.length - 1].texto, d, hoy);
  var it0 = r0.items.map(function (x) {
    var y = { libro: x.libro === 'casa' ? 'casa' : 'personal', f: x.f, tipo: x.tipo, imp: x.imp, cat: x.cat, cta: x.cta, nota: x.nota || '',
              concepto: x.concepto, quien: x.quien };
    if (y.libro === 'casa') { y.origen = x.tipo === 'Gasto' ? x.cta : ''; y.destino = x.tipo === 'Gasto' ? '' : x.cta; }
    else if (x.tipo === 'Ingreso') { y.destino = x.cta; y.origen = ''; } else { y.origen = x.cta; y.destino = ''; }
    return y;
  });
  return { ok: true, motor: 'reglas', respuesta: (prefijo || '') + (it0.length ? 'Esto es lo que he entendido (sin IA conectada, solo con reglas):' : (r0.dudas[0] || 'No lo he entendido. La IA aún no está conectada.')),
           items: it0, avisos: [], preguntas: [], resumen: agenteResumen_(it0), saldos: agenteSaldos_(it0, d), saldosAuto: cfg.saldosAuto };
}

/** Guarda lo que confirmas: personal → MOVIMIENTOS, casa → CASA, traspasos → TRASPASOS,
 *  y mueve los saldos de SALDOS si está activado (agente_saldos_auto = SI). */
function agenteConfirmar(token, items) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  if (!Array.isArray(items) || !items.length) return { ok: false, error: 'Nada que apuntar' };
  if (items.length > 50) return { ok: false, error: 'Demasiados apuntes de golpe (máximo 50)' };
  var d = leerTodo_(), hoy = d.hoy, cfg = agenteCfg_(d.ajustes);
  // Se vuelve a validar todo, como si llegara de fuera
  var bruto = items.map(function (x) {
    return { libro: x.libro, fecha: x.f, tipo: x.tipo === 'Traspaso' ? '' : x.tipo, categoria: x.libro === 'casa' ? x.cat : x.cat,
             concepto: x.concepto, importe: x.imp, origen: x.origen, destino: x.destino, quien: x.quien, nota: x.nota };
  });
  var nrm = agenteNormalizar_({ apuntes: bruto }, d, hoy);
  if (nrm.avisos.length) return { ok: false, error: nrm.avisos[0] };
  var L = nrm.items.map(traspasoEsParte_);
  var pers = L.filter(function (x) { return x.libro === 'personal'; });
  var casa = L.filter(function (x) { return x.libro === 'casa'; });
  if (pers.some(esParteCasa_)) casa = casa.filter(function (x) { return x.quien !== 'Raúl' || x.tipo === 'Gasto'; });   // se reparte solo
  var tras = L.filter(function (x) { return x.libro === 'traspaso'; });
  var hecho = [];
  if (casa.length) {
    var r1 = anidado_(function () { return guardarCasa(token, casa.map(function (x) { return { f: x.f, concepto: x.concepto, cat: x.cat, tipo: x.tipo, imp: x.imp, cta: x.cta, quien: x.quien }; })); });
    if (!r1.ok) return { ok: false, error: r1.error, d: datosFinal_() }; hecho = hecho.concat(casa);
  }
  // «Repone: X» del agente: también se suma a lo devuelto de X
  var abiertas = leerDeudasAhorro_();
  pers = pers.filter(function (x) {
    var m = x.tipo === 'Devolución' && String(x.nota || '').match(/^Repone: ([^·]+?)(?: · pagado por ([^·]+))?$/), q = m && abiertas.filter(function (y) { return !y.fin && y.n === m[1].trim() && y.imp - y.devuelto >= x.imp - 0.005; })[0];
    if (!q || x.f !== hoy) return true;
    var rr = anidado_(function () { return reponerDeuda(token, q.fila, x.imp, m[2] || false); }); if (rr.ok) hecho.push(x); return !rr.ok;
  });
  if (pers.length) {
    var r2 = guardarMovimientos_(pers.map(function (x) { return { f: x.f, tipo: x.tipo, cat: x.cat, cta: x.cta, imp: x.imp, per: 'Raúl', nota: x.nota, de: deDelAgente_(x, d) }; }), cfg.saldosAuto);
    if (!r2.ok) return agenteParcial_(token, hecho, cfg, 'Lo personal no se ha guardado: ' + r2.error);
    hecho = hecho.concat(pers);
  }
  if (tras.length) {
    var r3 = agenteGuardarTraspasos_(tras);
    if (!r3.ok) return agenteParcial_(token, hecho, cfg, r3.error);
    hecho = hecho.concat(tras);
  }
  var mov = cfg.saldosAuto ? agenteMoverSaldos_(hecho) : [];
  registrar_('Agente: apuntes guardados', hecho.length + ' apuntes · ' + eur_(hecho.reduce(function (s, x) { return s + x.imp; }, 0)), '');
  return { ok: true, n: hecho.length, saldos: mov, d: datosFinal_() };
}
function agenteParcial_(token, hecho, cfg, error) {
  var mov = cfg.saldosAuto && hecho.length ? agenteMoverSaldos_(hecho) : [];
  return { ok: false, error: error + (hecho.length ? ' (los ' + hecho.length + ' anteriores sí se han guardado)' : ''), saldos: mov, d: datosFinal_() };
}

function agenteGuardarTraspasos_(tras) {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), h = ss.getSheetByName('TRASPASOS');
  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (e) { return { ok: false, error: 'La hoja está ocupada, prueba otra vez' }; }
  try {
    if (!h) {
      h = ss.insertSheet('TRASPASOS');
      h.getRange(1, 1, 1, 6).setValues([['Fecha', 'De', 'A', 'Importe', 'Nota', 'Apuntado']]).setFontWeight('bold');
      h.setFrozenRows(1);
    }
    if (txt_(h.getRange(1, 6).getValue()) === '') h.getRange(1, 6).setValue('Apuntado');
    // Mismo traspaso (fecha, cuentas, importe y nota) apuntado hace menos de 15 minutos = doble pulsación: no se repite.
    var ahora = new Date(), recientes = h.getLastRow() > 1 ? h.getRange(2, 1, Math.min(h.getLastRow() - 1, 30), 6).getValues() : [];
    var clave = function (f, o, d, imp, n) { return iso_(f) + '|' + txt_(o) + '|' + txt_(d) + '|' + (Math.round(num_(imp) * 100) / 100).toFixed(2) + '|' + txt_(n); };
    var vistos = {};
    recientes.forEach(function (r) { var t = r[5] instanceof Date ? r[5].getTime() : Date.parse(txt_(r[5])); if (t && ahora.getTime() - t < 15 * 60000) vistos[clave(r[0], r[1], r[2], r[3], r[4])] = 1; });
    var nuevos = tras.filter(function (x) { var k = clave(x.f, x.origen, x.destino, x.imp, x.nota); if (vistos[k]) return false; vistos[k] = 1; return true; });
    if (!nuevos.length) return { ok: true, n: 0, repetidos: tras.length };
    var filas = nuevos.map(function (x) { return [fecha_(iso_(x.f) || x.f), x.origen, x.destino, x.imp, celda_(x.nota, 200), ahora]; });
    h.insertRowsBefore(2, filas.length);
    h.getRange(2, 1, filas.length, 6).setValues(filas);
    h.getRange(2, 1, filas.length, 1).setNumberFormat('dd/mm/yyyy');
    h.getRange(2, 4, filas.length, 1).setNumberFormat('#,##0.00" €"');
    h.getRange(2, 6, filas.length, 1).setNumberFormat('dd/mm/yyyy hh:mm');
    SpreadsheetApp.flush();
    return { ok: true, n: nuevos.length, items: nuevos, repetidos: tras.length - nuevos.length };
  } finally { try { lock.releaseLock(); } catch (e) {} }
}

/** Traspasos entre tus cuentas (pestaña TRASPASOS), para verlos, corregirlos y buscar descuadres. */
function leerTraspasos_() {
  var h = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('TRASPASOS');
  if (!h || h.getLastRow() < 2) return [];
  return h.getRange(2, 1, Math.min(h.getLastRow() - 1, 400), 5).getValues().map(function (r, i) {
    return { fila: i + 2, f: iso_(r[0]), de: txt_(r[1]), a: txt_(r[2]), imp: num_(r[3]), nota: txt_(r[4]) };
  }).filter(function (x) { return x.f && x.imp; });
}
function traspasoFila_(h, fila, huella) {
  fila = Math.floor(Number(fila));
  if (fila < 2 || fila > h.getLastRow()) return null;
  var r = h.getRange(fila, 1, 1, 5).getValues()[0];
  return huella_(r[0], r[3], txt_(r[1]) + '>' + txt_(r[2])) === String(huella) ? r : null;
}
/** Corrige un traspaso: deshace su efecto en los saldos y aplica el nuevo. */
function editarTraspaso(token, fila, huella, m) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  m = m || {};
  var f = fechaValida_(m.f), imp = importe_(m.imp), ctas = columna_('SALDOS', 1);
  if (!f) return { ok: false, error: 'Fecha no válida' };
  if (!imp) return { ok: false, error: 'Importe no válido' };
  if (ctas.indexOf(txt_(m.de)) < 0 || ctas.indexOf(txt_(m.a)) < 0 || txt_(m.de) === txt_(m.a)) return { ok: false, error: 'Elige dos cuentas distintas' };
  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (e) { return { ok: false, error: 'La hoja está ocupada, prueba otra vez' }; }
  var h = hoja_('TRASPASOS'), r;
  try {
    r = traspasoFila_(h, fila, huella);
    if (!r) return { ok: false, error: 'La hoja ha cambiado desde que la cargaste. Recarga los datos y vuelve a intentarlo.' };
    h.getRange(fila, 1, 1, 5).setValues([[f, txt_(m.de), txt_(m.a), imp, celda_(m.nota, 200)]]);
    h.getRange(fila, 1).setNumberFormat('dd/mm/yyyy'); h.getRange(fila, 4).setNumberFormat('#,##0.00" €"');
    SpreadsheetApp.flush();
  } finally { try { lock.releaseLock(); } catch (e) {} }
  var fo = iso_(r[0]), fn = iso_(f);
  saldosAplicar_([{ c: txt_(r[1]), v: num_(r[3]), f: fo }, { c: txt_(r[2]), v: -num_(r[3]), f: fo }, { c: txt_(m.de), v: -imp, f: fn }, { c: txt_(m.a), v: imp, f: fn }]);
  registrar_('Traspaso editado', 'fila ' + fila + ' · ' + eur_(imp) + ' ' + txt_(m.de) + ' → ' + txt_(m.a), '');
  return { ok: true, d: leerTodo_() };
}
function borrarTraspaso(token, fila, huella) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (e) { return { ok: false, error: 'La hoja está ocupada, prueba otra vez' }; }
  var h = hoja_('TRASPASOS'), r;
  try {
    r = traspasoFila_(h, fila, huella);
    if (!r) return { ok: false, error: 'La hoja ha cambiado desde que la cargaste. Recarga los datos y vuelve a intentarlo.' };
    h.deleteRow(Math.floor(Number(fila)));
    SpreadsheetApp.flush();
  } finally { try { lock.releaseLock(); } catch (e) {} }
  var fo = iso_(r[0]);
  saldosAplicar_([{ c: txt_(r[1]), v: num_(r[3]), f: fo }, { c: txt_(r[2]), v: -num_(r[3]), f: fo }]);
  registrar_('Traspaso borrado', fo + ' · ' + eur_(num_(r[3])) + ' ' + txt_(r[1]) + ' → ' + txt_(r[2]), '');
  return { ok: true, d: leerTodo_() };
}

/** Un adelanto que vuelve desde otra cuenta tuya (p. ej. efectivo que ingresas en la Nómina): sale de esa cuenta. */
function vuelveDe_(x) {
  return !!(x.origen && x.origen !== x.destino && /Adelantos que se compensan/i.test(x.cat || ''));
}
/** La otra cuenta de un apunte personal del agente (columna L): ahorro desde una cuenta que no es la Nómina,
 *  retirada de una hucha hacia otra cuenta, adelanto que vuelve desde el efectivo. */
function deDelAgente_(x, d) {
  var nom = txt_((d.ajustes || {}).nomina_cuenta) || 'Cuenta Nomina ING';
  if (x.tipo === 'Gasto') return x.destino && x.destino !== x.cta ? x.destino : '';
  if (x.tipo === 'Ingreso') return vuelveDe_(x) ? x.origen : '';
  return x.origen && x.origen !== x.cta && x.origen !== nom ? x.origen : '';
}
/** Solo los traspasos: lo personal mueve sus saldos al guardarse (efectosMov_) y lo de la casa, su cuenta conjunta (efectosCasa_). */
function agenteMoverSaldos_(items, d) {
  var efs = [];
  items.forEach(function (x) {
    if (x.libro !== 'traspaso') return;
    efs.push({ c: x.origen, v: -x.imp, f: x.f || '' }); efs.push({ c: x.destino, v: x.imp, f: x.f || '' });
  });
  return saldosAplicar_(efs);
}

/** Para la app: qué motor hay conectado. */
function agenteEstado(token) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  var aj = {}; datos_('AJUSTES').forEach(function (r) { if (txt_(r[0])) aj[txt_(r[0])] = r[1]; });
  var cfg = agenteCfg_(aj);
  return { ok: true, motor: cfg.motor || 'reglas', modelo: cfg.motor ? cfg.modelo : '', saldosAuto: cfg.saldosAuto, clave: agenteClave_(aj),
           uso: cfg.motor ? { mes: Utilities.formatDate(new Date(), TZ, 'yyyy-MM'), n: agenteUsoMes_().n || 0, usd: agenteUsoMes_().usd || 0, tope: cfg.topeMes } : null };
}

/** Caducidad de la clave de la IA. La fecha de alta se apunta sola la primera vez que el
 *  servidor ve una clave nueva (por su huella, nunca la clave). Al cambiar la clave, la
 *  cuenta empieza de nuevo. AJUSTES agente_clave_dias: 30 por defecto; 0 = no caduca.
 *  Tres días antes te manda un correo (una sola vez por clave). */
function agenteClave_(aj) {
  try {
    var cfg = agenteCfg_(aj);
    if (!cfg.motor || !cfg.clave) return null;
    var dias = parseInt(aj && aj.agente_clave_dias !== '' && aj.agente_clave_dias != null ? aj.agente_clave_dias : 30, 10);
    if (isNaN(dias)) dias = 30;
    var p = PropertiesService.getScriptProperties();
    var huella = Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, cfg.clave)).slice(0, 16);
    var desde = p.getProperty('AGENTE_CLAVE_DESDE');
    var hoyS = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
    if (p.getProperty('AGENTE_CLAVE_HUELLA') !== huella || !desde) {
      desde = hoyS;
      p.setProperties({ AGENTE_CLAVE_HUELLA: huella, AGENTE_CLAVE_DESDE: desde });
    }
    var nombre = cfg.motor === 'claude' ? 'Claude' : 'Gemini';
    if (dias <= 0) return { motor: cfg.motor, nombre: nombre, desde: desde, caduca: '', quedan: null };
    var f = new Date(desde + 'T12:00:00'); f.setDate(f.getDate() + dias);
    var caduca = Utilities.formatDate(f, TZ, 'yyyy-MM-dd');
    var quedan = Math.round((new Date(caduca + 'T12:00:00') - new Date(hoyS + 'T12:00:00')) / 86400000);
    if (quedan <= 3 && p.getProperty('AGENTE_CLAVE_AVISADA') !== huella) {
      var para = correoAvisos_();
      if (para) {
        var fc = caduca.split('-').reverse().join('/');
        MailApp.sendEmail({ to: para, name: 'Mis Finanzas', subject: '🔑 Mis Finanzas · Renueva la clave de ' + nombre,
          body: ['La clave de ' + nombre + ' del agente de tu app caduca el ' + fc + '.', '',
                 'Abre un chat con Claude y dile: «renueva la clave del agente de mis finanzas».', '',
                 'Mientras tanto la app sigue funcionando: si la clave caduca, el agente apunta con reglas.', '', '— Mis Finanzas'].join('\n') });
        p.setProperty('AGENTE_CLAVE_AVISADA', huella);
      }
    }
    return { motor: cfg.motor, nombre: nombre, desde: desde, caduca: caduca, quedan: quedan };
  } catch (e) { console.error('agenteClave_: ' + e.message); return null; }
}

/** Ejecútala UNA vez desde el editor tras poner la clave: pide el permiso de conexión externa
 *  y comprueba que la clave funciona. No gasta casi nada (una frase). */
function probarAgente() {
  if (!soloDueno_()) return;
  var aj = {}; datos_('AJUSTES').forEach(function (r) { if (txt_(r[0])) aj[txt_(r[0])] = r[1]; });
  var cfg = agenteCfg_(aj);
  if (!cfg.motor) { Logger.log('Falta la clave: Configuración del proyecto → Propiedades del script → ANTHROPIC_API_KEY'); return; }
  var r = cfg.motor === 'claude'
    ? agenteClaude_(cfg, 'Responde con apuntes vacíos y respuesta «ok».', [{ rol: 'yo', texto: 'prueba' }])
    : agenteGemini_(cfg, 'Responde con apuntes vacíos y respuesta «ok».', [{ rol: 'yo', texto: 'prueba' }]);
  Logger.log('Motor ' + cfg.motor + ' (' + cfg.modelo + ') responde: ' + JSON.stringify(r).slice(0, 200));
  var k = agenteClave_(aj);
  Logger.log(k && k.caduca ? 'La clave caduca el ' + k.caduca + ' (quedan ' + k.quedan + ' días). La app te lo recordará.' : 'La clave no tiene caducidad apuntada.');
}

/** Ejecútala desde el editor para medir: manda 3 frases de prueba en modo ahorro y en modo normal
 *  y apunta en el registro lo que entiende y lo que cuesta cada una. No guarda nada en la hoja.
 *  Cuesta en total menos de 1 céntimo. */
function medirAgente() {
  if (!soloDueno_()) return;
  var d = leerTodo_(), hoy = d.hoy, base = agenteCfg_(d.ajustes);
  if (!base.motor) { Logger.log('Falta la clave'); return; }
  var frases = ['Ayer cené 31,05 en Las Bravas con la nómina y pasé 50 al fondo de emergencia',
                'Paula me ha devuelto 27,89 del Alcampo',
                'He pagado 20 de gasolina'];
  [true, false].forEach(function (ahorro) {
    var cfg = JSON.parse(JSON.stringify(base)); cfg.ahorro = ahorro;
    var tot = 0;
    frases.forEach(function (f) {
      var partes = agentePartes_(d, {}, hoy), antes = agenteUsoMes_().usd || 0, t0 = Date.now();
      var r = agenteClaude_(cfg, partes, [{ rol: 'yo', texto: f }]);
      var gasto = (agenteUsoMes_().usd || 0) - antes; tot += gasto;
      var n = agenteNormalizar_(r || {}, d, hoy); agenteFechas_(n.items, f, hoy);
      Logger.log((ahorro ? 'AHORRO' : 'NORMAL') + ' · ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s · ' + (gasto * 100).toFixed(4) + ' céntimos $ · «' + f + '» → ' +
        n.items.map(function (x) { return x.f + ' ' + x.tipo + ' ' + x.imp + ' ' + x.cat + ' (' + (x.origen || '') + '→' + (x.destino || '') + ')'; }).join(' | ') +
        (r.preguntas && r.preguntas.length ? ' · pregunta: ' + r.preguntas.join(' / ') : '') + ' · «' + String(r.respuesta || '').slice(0, 90) + '»');
    });
    Logger.log((ahorro ? 'AHORRO' : 'NORMAL') + ' total 3 frases: ' + (tot * 100).toFixed(4) + ' céntimos de $  →  1.000 mensajes ≈ ' + (tot / 3 * 1000).toFixed(2) + ' $');
  });
  var u = agenteUsoMes_();
  Logger.log('HOY para el agente: ' + hoy); Logger.log('Este mes: ' + u.n + ' llamadas · ' + (u.usd || 0).toFixed(4) + ' $ · caché leída ' + (u.cr || 0) + ' tokens');
}

/** Ejecútala una vez desde el editor: solo pide el permiso de «conectar con un servicio externo»
 *  (necesario para hablar con Claude o Gemini). No envía ningún dato tuyo. */
function permitirAgente() {
  if (!soloDueno_()) return;
  var r = UrlFetchApp.fetch('https://api.anthropic.com/v1/models', { method: 'get', muteHttpExceptions: true });
  Logger.log('Permiso de conexión externa concedido (respuesta ' + r.getResponseCode() + ', 401 es normal sin clave).');
}

// ===CALC-GENERADO=== (no lo toques a mano: lo copia tools/gen_calc.py desde App.html)
var CALC_ = (function () {
  var D, A, CAT, PER, hoy, S = {};
  function eur(n) { return (Math.round(n * 100) / 100).toFixed(2).replace('.', ',') + ' €'; }
var SIN_FIJO={luz:'luz|electricidad|repsol|iberdrola|endesa|naturgy|potencia',agua:'agua|canal',internet:'internet|fibra|digi|wifi',basuras:'basuras?',hipoteca:'hipoteca|cuota del piso',ibi:'ibi',imprevistos:'imprevistos?'};
function U(s){ var p=s.split('-'); return Date.UTC(+p[0],+p[1]-1,+p[2]); }
function aj(k,def){ var v=A[k]; return (v===undefined||v===''||v===null)?def:v; }
function ajn(k,def){ var v=parseFloat(String(A[k]).replace(',','.')); return isFinite(v)?v:def; }
function avisosRecibos(){
  var A2=recibosAbiertos(), R=[], dia=new Date(U(hoy)).getUTCDay();
  function nombres(L){ var n=L.map(function(x){ return limpia(x.n); }); return n.length>1?n.slice(0,-1).join(', ')+(/^h?i(?!e)/i.test(n[n.length-1])?' e ':' y ')+n[n.length-1]:n[0]; }
  function el(f){ return f.slice(8)+'/'+f.slice(5,7); }
  var H=A2.filter(function(x){ return x.fecha===hoy; });
  if(H.length){ var P=problemasRecibos(H), t=H.reduce(function(a,x){ return a+x.imp; },0);
    R.push({t:'Hoy se cobra'+(H.length>1?'n ':' ')+nombres(H)+' de Casa',
            b:(P.length?'⚠️ '+P.join('. '):'Todo aportado y en orden')+'. Previsto: '+eur(t)+(dia===0||dia===6?'. Es fin de semana: puede pasar el lunes':'')+(H.some(function(x){ return x.orient; })?'. Fecha orientativa del ayuntamiento':'')}); }
  var L3=A2.filter(function(x){ return x.fecha===masDias(hoy,3); }), P3=L3.length?problemasRecibos(L3):[];
  if(P3.length) R.push({t:'El '+el(L3[0].fecha)+' se cobra'+(L3.length>1?'n ':' ')+nombres(L3)+' de Casa',b:'⚠️ '+P3.join('. ')});
  var T=A2.filter(function(x){ return x.fecha===masDias(hoy,-3); });
  if(T.length) R.push({t:'¿Se ha cobrado ya '+nombres(T)+'?',b:'Se esperaba el '+el(T[0].fecha)+'. Míralo en el banco y márcalo como cobrado en Casa'});
  return R;
}
function calc(p){
  var PM=presMes(p), PB=presBase(p);
  function pr(n){ return PM[n]!==undefined?PM[n]:presOrig(PB,n); }
  var ms=D.movs.filter(function(m){ return m.f>=p.ini&&m.f<=p.fin&&m.amb!=='Casa'; });
  var R={ms:ms,ingresos:0,fijo:0,variable:0,otros:0,ahorro:0,ocio:0,retiradas:0,devol:0,sem:[0,0,0,0,0],cat:{}};
  function add(n,v,b){ if(!R.cat[n]) R.cat[n]={n:n,b:b,act:0,pres:pr(n),mes:PM[n]!==undefined}; R.cat[n].act+=v; }
  D.cats.forEach(function(c){ if(['fijo','variable','ahorro'].indexOf(c.b)>=0 && pr(c.n)>0) add(c.n,0,c.b); });
  ms.forEach(function(m){
    var d=destinoMov(m);                 // una sola regla para la app, el atajo y el widget
    if(d.k==='ingreso'){ R.ingresos+=m.imp; return; }
    if(d.k==='devol'){ R.devol+=m.imp; return; }
    if(d.k==='ocio'){ R.ocio+=m.imp; R.sem[semana(m.f,p)-1]+=m.imp; return; }
    if(d.k==='hucha'){ R.retiradas+=m.imp; return; }
    if(d.k!=='cat') return;              // adelantos, casa y lo que no toca el mes
    if(d.ah){ R.ahorro+=m.imp; add(d.cat,m.imp,'ahorro'); return; }
    if(d.b==='fijo'){ R.fijo+=m.imp; add(d.cat,m.imp,'fijo'); }
    else if(d.b==='variable'){ R.variable+=m.imp; add(d.cat,m.imp,'variable'); }
    else { R.otros+=m.imp; add(d.cat,m.imp,'otros'); }
  });
  function sum(b){ return D.cats.filter(function(c){return c.b===b;}).reduce(function(s,c){return s+pr(c.n);},0); }
  R.presFijo=sum('fijo'); R.presVar=sum('variable'); R.presAhorro=sum('ahorro');
  if(p.ini>=String(aj('ocio_semanas_desde','2026-11-28'))) ocioSemanas(p,R,PM);
  else {                                   // meses de antes del cambio: como se calculaban entonces
    R.resto=R.ingresos-R.presFijo-R.presVar-R.ahorro-R.devol; R.base=R.resto; R.extras=[]; R.extSem=[0,0,0,0,0];
    R.semA=[0,0,0,0,0].map(function(){ return R.resto/5; }); R.semNow=(hoy>=p.ini&&hoy<=p.fin)?semana(hoy,p):0;
  }
  R.espera=esperaNomina(p,ms);
  if(R.espera){ R.base=0; R.resto=0; R.extras=[]; R.extSem=[0,0,0,0,0]; R.semA=[0,0,0,0,0]; R.semQueda=0; }
  R.semPres  = R.base/(R.semW||5);
  R.gastos   = R.fijo+R.variable+R.otros+R.ocio+R.retiradas;
  R.balance  = R.ingresos-R.gastos-R.ahorro-R.devol;
  R.nomina   = R.ingresos-R.fijo-R.variable-R.otros-R.ahorro-R.devol-R.resto;
  R.ocioQueda= R.resto-R.ocio;
  R.tasa     = R.ingresos>0?R.ahorro/R.ingresos:0;
  ocioBanco(p,R);
  return R;
}
function cifrasWidget(){
  var i=perIdx(hoy); if(i<0) return null;
  var p=PER[i], R=calc(p); if(!R.semA) return null;
  var k=R.semNow||semana(hoy,p), W=R.semW||5;
  var dow=new Date(U(p.ini)).getUTCDay(), iso=((dow+6)%7)+1, dom1=U(p.ini)+((7-iso)%7)*864e5;
  var fin=new Date(dom1+(k-1)*7*864e5).toISOString().slice(0,10); if(k>=W||fin>p.fin) fin=p.fin;
  return { semana_queda:R.semQueda, semana_toca:R.semA[k-1], semana_llevas:R.sem[k-1], semana_n:k, semanas:W, semana_fin:fin,
           mes_queda:R.resto-R.ocio, mes_total:R.resto, mes_gastado:R.ocio, periodo:p.nombre, cobro:masDias(p.fin,1),
           nocuenta:R.nc?R.nc.saldo:'', espera:!!R.espera, sem_toca:R.semA.slice(0,W), sem_gastado:R.sem.slice(0,W) };
}
function cuotasCoche(hasta){
  var P=ajn('coche_pendiente',0), tin=ajn('coche_tin',0), q=ajn('coche_cuota',0), dia=ajn('coche_dia',17);
  var f0=aj('coche_fecha',''), d0=f0?new Date(String(f0).length>10?f0:String(f0)+'T12:00:00'):null;
  var out=[], r2=function(x){ return Math.round(x*100)/100; };
  if(!d0||isNaN(d0)||!q) return {pend:P,cuotas:out};
  var y=d0.getFullYear(), m=d0.getMonth()+1, ff=function(y,m){ return y+'-'+(m<10?'0':'')+m+'-'+(dia<10?'0':'')+dia; };
  out.push({f:ff(y,m),imp:q,pend:P,ya:true});
  for(var k=0;k<600&&P>0.004;k++){
    m++; if(m>12){ m=1; y++; }
    var f=ff(y,m); if(f>hasta) break;
    var it=r2(P*tin/1200), c=Math.min(P,r2(q-it));
    P=r2(P-c); out.push({f:f,imp:r2(c+it),int:it,cap:c,pend:P});
  }
  return {pend:P,cuotas:out};
}
function destinoMov(m){
  var c=CAT[m.cat], b=c&&c.b, t=m.tipo, n=limpia(m.cat||'');
  if(m.amb==='Casa') return {k:'fuera',txt:'Libro de la casa: no toca tu presupuesto'};
  if(t==='Ingreso'){
    if(b==='ingreso') return {k:'ingreso',txt:'Ingreso del mes: suma a tu dinero del mes'};
    if(c&&c.g==='Préstamo') return {k:'fuera',txt:'Préstamo: no suma a tu mes',aviso:/^Préstamo: ./.test(m.nota||'')?'':'Pon en la nota «Préstamo: nombre» para que cuente en su cuadro de Ahorro'};
    if(b==='traspaso') return {k:'fuera',txt:'No cuenta en el mes: dinero que solo pasa por tu cuenta'};
    return {k:'fuera',txt:'No cuenta en el mes',aviso:'Ingreso en «'+n+'», que no es de ingresos: no suma a ningún presupuesto'};
  }
  if(t==='Devolución'){
    if(/ · pagado por [^·]+$/.test(m.nota||'')) return {k:'fuera',txt:'Lo paga '+String(m.nota).split(' · pagado por ').pop()+': vuelve a tus ahorros y no toca tu presupuesto'};
    var pm=String(m.nota||'').match(/· presupuesto (.+)$/), pc=pm&&pm[1].trim();
    if(!pc) pc=presDevolucion(m);
    if(pc&&CAT[pc]) return {k:'cat',cat:pc,b:CAT[pc].b,txt:'Gasta el presupuesto de '+limpia(pc)};
    if(b!=='ahorro') return {k:'devol',txt:'Sale de tu ocio',aviso:'Devolución a «'+n+'», que no es una hucha'};
    return {k:'devol',txt:'Repones la hucha '+n+': sale de tu ocio'};
  }
  if(t==='Ahorro'||t==='Inversión'){
    var r={k:'cat',cat:m.cat,b:'ahorro',ah:true,txt:'Ahorro del mes: '+n};
    if(b!=='ahorro') r.aviso='«'+n+'» no es una categoría de ahorro';
    return r;
  }
  if(t!=='Gasto') return {k:'fuera',txt:'No toca tu presupuesto'};
  if(c&&c.g==='Préstamo') return {k:'fuera',txt:'Préstamo: no gasta tu mes',aviso:/^Préstamo: ./.test(m.nota||'')?'':'Pon en la nota «Préstamo: nombre» para que cuente en su cuadro de Ahorro'};
  if(b==='traspaso') return {k:'fuera',txt:'No cuenta en el mes: adelanto que se compensa'};
  if(m.cat===D.ocioCat) return {k:'ocio',txt:'Tu ocio de la semana'};
  if(b==='ahorro'&&/colch/i.test(m.cat)) return {k:'hucha',txt:'Sale del colchón de la Nómina; no gasta el mes ni hay que devolverlo'};
  if(b==='ahorro') return {k:'hucha',txt:'Sale de la hucha '+n+' (queda para reponer); no gasta el mes'};
  if(b==='fijo'||b==='variable') return {k:'cat',cat:m.cat,b:b,txt:'Presupuesto de '+n+(/^gastos casa/i.test(n)?'; se reparte solo entre los gastos de la Casa':'')};
  return {k:'cat',cat:m.cat,b:'otros',txt:'Sale de tu ocio',aviso:'Gasto en «'+n+'», que no tiene presupuesto: sale de tu ocio'};
}
function esperaNomina(p,ms){
  if(p.ini<'2026-12-22'||hoy<p.ini||hoy>p.fin) return false;
  var re=/trabajo|n[oó]mina/i, C=D.cats.filter(function(c){ return c.b==='ingreso'&&re.test(c.n); });
  return C.length>0&&!ms.some(function(m){ return m.tipo==='Ingreso'&&C.some(function(c){ return c.n===m.cat; }); });
}
function fijoDeApunte(r){
  if(r.fijo) return r.fijo;
  var f=fijoDeConcepto(r.concepto,D.casa.fijos);
  return f&&(!/fondo/i.test(norm(r.cat))||/imprevist/i.test(f.n))?f.n:'';
}
function fijoDeConcepto(t,fijos){
  var s=normPal(t), mejor=null, pts=0;
  fijos.forEach(function(x){
    var ws=normPal(x.n).split(' ').filter(function(w){ return w.length>2&&!/^(del|las|los|una|casa)$/.test(w); }), n=0;   // «casa» sale en todo: no distingue
    ws.forEach(function(w){ if(new RegExp('\\b('+(SIN_FIJO[w]||w)+')\\b').test(s)) n++; });
    if(!n) return; var p=n+n/ws.length+(/raul/.test(normPal(x.n))?0.01:0); if(p>pts){ pts=p; mejor=x; }
  });
  return mejor;
}
function limpia(s){ return String(s).replace(/\p{Extended_Pictographic}️?/gu,'').trim(); }
function masDias(iso,n){ return new Date(U(iso)+n*864e5).toISOString().slice(0,10); }
function norm(s){ return String(s==null?'':s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]/g,''); }
function normPal(s){ return String(s==null?'':s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]+/g,' ').trim(); }
function ocioBanco(p,R){
  var cta=aj('ocio_cuenta','Cuenta NoCuenta ING'), s=saldoDe(cta);
  if(!s || !(hoy>=p.ini&&hoy<=p.fin)) return;
  var K={cta:cta, saldo:Math.round(s.imp*100)/100, fecha:s.fecha, app:s.app||'', ocio:0, otros:[], tOtros:0, entradas:0, fuera:[], tFuera:0};
  R.ms.forEach(function(m){
    var esOcio=m.cat===D.ocioCat&&m.tipo==='Gasto';
    if(m.cta===cta){
      if(m.tipo==='Ingreso'){ K.entradas+=m.imp; return; }
      if(esOcio){ K.ocio+=m.imp; return; }
      K.otros.push(m); K.tOtros+=m.imp;
    } else if(esOcio){ K.fuera.push(m); K.tFuera+=m.imp; }
  });
  K.inicio=Math.round((K.saldo+K.ocio+K.tOtros-K.entradas)*100)/100;
  K.plan=Math.round((R.resto-R.ocio)*100)/100;          // lo que el presupuesto deja para ocio
  K.pasar=Math.round((K.plan-K.saldo)*100)/100;         // > 0: falta pasarlo de la Nómina; < 0: sobra en la cuenta
  R.nc=K; R.ocioQueda=K.saldo;
}
function ocioSemanas(p,R,PM){
  var PB=presBase(p);
  function orig(n){ return presOrig(PB,n); }
  function efec(n){ return PM[n]!==undefined?PM[n]:orig(n); }
  function nm(m){ return (m.nota||limpia(m.cat)).replace(/\s*\(.*$/,'').replace(/:.*$/,'').slice(0,40); }
  var X=[], base=0, cats={};
  R.ms.forEach(function(m){
    var d=destinoMov(m), w=semana(m.f,p);
    if(d.k==='ingreso'){ if(w===1) base+=m.imp; else X.push({w:w,f:m.f,imp:m.imp,t:'Ingreso extra: '+nm(m)}); return; }
    if(d.k==='devol'){ X.push({w:w,f:m.f,imp:-m.imp,t:'Repones tu hucha: '+limpia(m.cat)}); return; }
    if(d.k!=='cat') return;              // adelantos, retiradas de huchas, el propio ocio
    (cats[d.cat]=cats[d.cat]||[]).push(m);
  });
  // lo que cada categoría se pasa de su presupuesto, en la semana en que se pasa
  Object.keys(cats).forEach(function(n){
    var L=cats[n].slice().sort(function(a,b){ return a.f<b.f?-1:a.f>b.f?1:0; }), lim=efec(n), acu=0;
    L.forEach(function(m){
      var antes=Math.max(acu-lim,0); acu+=m.imp; var ex=Math.max(acu-lim,0)-antes;
      if(ex>0.004) X.push({w:semana(m.f,p),f:m.f,imp:-ex,t:limpia(n)+' se pasa del presupuesto'+(lim>0?' ('+eur(lim)+')':'')});
    });
  });
  // presupuestos cambiados solo este mes
  var bp=['fijo','variable','ahorro'];
  D.cats.forEach(function(c){
    if(bp.indexOf(c.b)<0) return;
    base-=orig(c.n);
    if(PM[c.n]===undefined) return;
    var d=Math.round((orig(c.n)-PM[c.n])*100)/100, f=PM['@'+c.n];
    if(!d) return;
    if(!f||f<=p.ini) base+=d;
    else X.push({w:semana(f,p),f:f,imp:d,t:limpia(c.n)+(d>0?': sobra del presupuesto ('+eur(orig(c.n))+' → '+eur(PM[c.n])+')':': sube el presupuesto ('+eur(orig(c.n))+' → '+eur(PM[c.n])+')')});
  });
  X.sort(function(a,b){ return a.f<b.f?-1:a.f>b.f?1:0; });
  var ext=[0,0,0,0,0]; X.forEach(function(x){ ext[x.w-1]+=x.imp; });
  var r2=function(v){ return Math.round(v*100)/100; };
  R.base=r2(base); R.extras=X; R.extSem=ext.map(r2);
  R.resto=r2(base+ext.reduce(function(a,b){return a+b;},0));
  var W=semana(p.fin,p);                                   // semanas que tiene de verdad este periodo (un mes corto puede tener 4)
  var now=(hoy>=p.ini&&hoy<=p.fin)?semana(hoy,p):(hoy>p.fin?6:0), pot=base, A=[];
  for(var k=1;k<=5;k++){
    if(k>W){ A.push(0); continue; }
    if(now&&k>now){ A.push(A[now-1]); continue; }          // semanas que vienen: lo mismo que esta (si gastas lo que toca)
    pot+=ext[k-1]; A.push(r2(pot/(W-k+1))); pot-=R.sem[k-1];
  }
  R.semA=A; R.semNow=now; R.semW=W;
  if(now>=1&&now<=5){ R.semQueda=r2(A[now-1]-R.sem[now-1]); }
}
function perIdx(f){ for(var i=0;i<PER.length;i++) if(f>=PER[i].ini&&f<=PER[i].fin) return i; return -1; }
function posibleDoble(x,movs){
  var pal=function(t){ return normPal(t||'').split(' ').filter(function(w){ return w.length>3&&!/^(repone|presupuesto|devolucion|trade|republic|cuenta|regalo|ahorro|gasto|para|desde|prueba|cuadre)$/.test(w); }); };
  var ah=function(m){ return /^(Devolución|Ahorro|Inversión)$/.test(m.tipo); }, dx=destinoMov(x), px=pal(x.nota), out='';
  movs.some(function(m){
    if(m.amb==='Casa'||Math.abs(m.imp-x.imp)>=0.005||m.f<masDias(x.f,-10)||m.f>masDias(x.f,10)) return false;
    if(m.tipo===x.tipo&&m.cat===x.cat&&m.f===x.f&&(!m.nota||!x.nota||norm(m.nota)===norm(x.nota))){ out='Ya hay un apunte igual ese día: '+m.tipo+' de '+eur(m.imp)+' en '+limpia(m.cat)+'. Si es el mismo, no lo apuntes otra vez.'; return true; }
    var g=x.tipo==='Gasto'?x:m.tipo==='Gasto'?m:null, a=ah(x)?x:ah(m)?m:null; if(!g||!a) return false;
    var dg=destinoMov(g), dm=destinoMov(m); if(dg.k==='hucha') return false;      // sacarlo de la hucha y devolverlo sí son dos movimientos
    if((dx.cat&&dx.cat===dm.cat)||pal(m.nota).some(function(w){ return px.indexOf(w)>=0; })){
      out='Esos '+eur(x.imp)+' ya están apuntados como '+m.tipo+(m.nota?' («'+String(m.nota).replace(/ · presupuesto .*$/,'')+'»)':'')+'. Si el dinero solo ha salido una vez, apúntalo una sola vez.'; return true; }
    return false;
  });
  return out;
}
function presBase(p){
  var o={}, k='presupuesto_base_'+p.anio+'-'+(p.mes<10?'0':'')+p.mes, txt=String(A[k]||'').trim();
  if(!txt){   // meses de antes de que existiera el congelado: usan el primer presupuesto guardado que venga
              // después (era el que tenían). Así cambiar los de un mes nuevo no toca los antiguos.
    var sig=Object.keys(A).filter(function(x){ return /^presupuesto_base_\d{4}-\d{2}$/.test(x)&&x>k&&String(A[x]||'').trim(); }).sort()[0];
    if(sig) txt=String(A[sig]);
  }
  txt.split(';').forEach(function(x){
    var i=x.lastIndexOf('='); if(i<0) return;
    var n=x.slice(0,i).trim(), v=parseFloat(x.slice(i+1).split('@')[0].trim().replace(/\./g,'').replace(',','.'));
    if(n&&isFinite(v)) o[n]=v;
  });
  return o;
}
function presDe(n,f){
  var i=(PER&&PER.length)?perIdx(f||hoy):-1;
  if(i<0) return (CAT[n]&&CAT[n].p)||0;
  var p=PER[i], PM=presMes(p); return PM[n]!==undefined?PM[n]:presOrig(presBase(p),n);
}
function presDevolucion(m){
  if(!m.cta||(m.f&&m.f<'2026-12-22')) return '';
  var c=D.cats.filter(function(x){ return ['fijo','variable','ahorro'].indexOf(x.b)>=0&&norm(limpia(x.n))===norm('devolucion '+m.cta); })[0];
  return c?c.n:'';
}
function presMes(p){
  var k='presupuesto_'+p.anio+'-'+(p.mes<10?'0':'')+p.mes, o={};
  String(A[k]||'').split(';').forEach(function(x){
    var i=x.lastIndexOf('='); if(i<0) return;
    var n=x.slice(0,i).trim(), r=x.slice(i+1).split('@'), v=parseFloat(r[0].trim().replace(/\./g,'').replace(',','.'));
    if(n&&isFinite(v)){ o[n]=v; var f=(r[1]||'').trim(); if(/^\d{4}-\d{2}-\d{2}$/.test(f)) o['@'+n]=f; }
  });
  return o;
}
function presOrig(PB,n){ return PB[n]!==undefined?PB[n]:((CAT[n]||{}).p||0); }
function problemasRecibos(L){
  var P=[], r2=function(v){ return Math.round(v*100)/100; };
  [['Raúl','faR'],['Paula','faP']].forEach(function(q){
    var F=L.filter(function(x){ return x[q[1]]>0; }), t=F.reduce(function(a,x){ return a+x[q[1]]; },0);
    if(t>0) P.push('Falta '+q[0]+' por aportar '+eur(t)+' ('+F.map(function(x){ return limpia(x.n); }).join(', ')+')');
  });
  L.forEach(function(x){ if(!x.faR&&!x.faP&&x.sobre<x.imp-0.005) P.push('Lo aportado para '+limpia(x.n)+' ('+eur(Math.max(0,x.sobre))+') no llega a los '+eur(x.imp)+' previstos'); });
  var ctas={}; L.forEach(function(x){ ctas[x.f.ctaPago]=(ctas[x.f.ctaPago]||0)+x.imp; });
  Object.keys(ctas).forEach(function(c){
    var s=saldoDe(c); if(!s) return;
    if(s.imp<ctas[c]-0.005) P.push('En la cuenta hay '+eur(s.imp)+' y hacen falta '+eur(ctas[c]));
    if(s.banco!=null&&Math.abs(s.imp-s.banco)>=0.005) P.push('La cuenta no cuadra con el banco: '+eur(Math.abs(r2(s.imp-s.banco)))+' de diferencia');
  });
  return P;
}
function recibosAbiertos(){
  var m=hoy.slice(0,7);
  return [-1,0,1].reduce(function(a,n){ return a.concat(recibosCasa(sumaMes(m,n))); },[]).filter(function(x){
    return x.estado==='pendiente'&&!D.casa.registro.some(function(r){ return r.tipo==='Gasto'&&r.f>x.fecha&&fijoDeApunte(r)===x.n; });
  }).filter(function(x,i,L){ return L.findIndex(function(y){ return y.n===x.n&&y.fecha===x.fecha; })===i; });
}
function recibosCasa(mes){
  var r2=function(v){ return Math.round(v*100)/100; }, nm=function(s){ return +s.slice(0,4)*12+ +s.slice(5,7)-1; };
  var CADA={mensual:1,bimensual:2,trimestral:3,semestral:6,anual:12}, M=nm(mes), MH=nm(hoy);
  var per=PER.filter(function(p){ return p.anio*12+p.mes-1===M; })[0], de={};
  // recibo_fechas: «IBI 🏠=07-01*60,10-15*40;…» → mes-día y qué parte del coste anual se paga ese día
  var CAL={}; String(aj('recibo_fechas','')||'').split(';').forEach(function(x){
    var i=x.indexOf('='); if(i<0) return;
    var L=x.slice(i+1).split(',').map(function(q){ var m=q.trim().match(/^(\d{2}-\d{2})\*(\d+(?:\.\d+)?)$/); return m&&{d:m[1],p:+m[2]}; }).filter(Boolean);
    if(L.length) CAL[x.slice(0,i).trim()]=L;
  });
  D.casa.registro.forEach(function(r){ var k=fijoDeApunte(r); if(k) (de[k]=de[k]||[]).push(r); });
  return D.casa.fijos.map(function(f,ix){
    var L=de[f.n]||[], X={ix:ix,n:f.n,f:f,mes:mes,cada:CADA[norm(f.per)]||1,recibo:!/imprevist/i.test(f.n),pag:0,sobre:0,apR:0,apP:0,estado:'',fecha:''}, H={};
    var dR=r2(f.debeR), dP=r2(f.debeP); X.debeR=dR; X.debeP=dP;
    L.forEach(function(r){
      if(r.tipo!=='Gasto'){
        X.sobre+=r.imp;
        if(r.ap?r.ap===mes:per&&r.f>=per.ini&&r.f<=per.fin){      // r.ap: mes escrito en el reparto automático
          var pR=r.quien==='Raúl'?1:r.quien==='Paula'?0:dR/((dR+dP)||1); X.apR+=r.imp*pR; X.apP+=r.imp*(1-pR);
        }
        return;
      }
      X.sobre-=r.imp; var k=r.f.slice(0,7);
      if(k===mes) X.pag+=r.imp;
      if(k<=mes&&(!H[k]||r.imp>H[k].imp)) H[k]=r;      // si hubo dos cargos ese mes, el recibo es el mayor
    });
    X.sobre=r2(X.sobre); X.pag=r2(X.pag); X.apR=r2(X.apR); X.apP=r2(X.apP);
    X.faR=Math.max(0,r2(dR-X.apR)); X.faP=Math.max(0,r2(dP-X.apP)); if(X.faR<=0.011) X.faR=0; if(X.faP<=0.011) X.faP=0;
    X.toca=!!per&&per.ini<=hoy&&M>=MH;                 // meses pasados y los que aún no han empezado no avisan
    if(!X.recibo) return X;
    if(H[mes]){ X.estado='cobrado'; X.ult=H[mes]; X.fecha=H[mes].f; return X; }
    if(CAL[f.n]){                                      // impuestos: fechas del ayuntamiento, no lo aprendido (AJUSTES recibo_fechas)
      var pagado=L.reduce(function(a,r){ return r.tipo==='Gasto'&&r.f>a?r.f:a; },D.casa.registro.reduce(function(a,r){ return r.f<a?r.f:a; },hoy));
      var F=[0,1].reduce(function(a,k){ return a.concat(CAL[f.n].map(function(c){ return {f:(+mes.slice(0,4)+k)+'-'+c.d,p:c.p}; })); },[])
        .filter(function(c){ return c.f>pagado&&c.f.slice(0,7)>=mes; }).sort(function(a,b){ return a.f<b.f?-1:1; })[0];
      if(F){ X.fecha=F.f; X.imp=r2(f.anual*F.p/100); X.orient=true; X.estado=F.f.slice(0,7)===mes?'pendiente':'otromes'; return X; }
    }
    var ks=Object.keys(H).sort(), n=ks.length;
    if(!n){ X.estado='nunca'; X.imp=r2(f.objetivo*X.cada); return X; }
    var ult=nm(ks[n-1]), dias=ks.slice(-3).map(function(k){ return +H[k].f.slice(8); }).sort(function(a,b){ return a-b; });
    X.imp=r2(n>1?H[ks[n-1]].imp:Math.max(H[ks[0]].imp,f.objetivo*X.cada));
    X.d1=dias[0]; X.d2=dias[dias.length-1];
    var pasa=M<=MH?M-ult>=X.cada:(M-ult)%X.cada===0, mv=X.cada>1&&(!pasa||M<=MH)?sumaMes(ks[n-1],X.cada):mes;
    var fin=new Date(Date.UTC(+mv.slice(0,4),+mv.slice(5,7),0)).getUTCDate();
    X.fecha=mv+'-'+('0'+Math.min(dias[Math.floor((dias.length-1)/2)],fin)).slice(-2);
    X.estado=pasa?'pendiente':'otromes';
    return X;
  }).filter(function(X){ return X.f.activo; });
}
function saldoDe(n){ return (D.saldos||[]).filter(function(s){ return s.n===n; })[0]||null; }
function semana(f,p){
  var dow=new Date(U(p.ini)).getUTCDay(), iso=((dow+6)%7)+1;
  var dom1=U(p.ini)+((7-iso)%7)*864e5, t=U(f);
  if(t<=dom1) return 1;
  return Math.min(5, 1+Math.ceil((t-dom1)/(7*864e5)));
}
function sumaMes(mes,n){ var k=+mes.slice(0,4)*12+ +mes.slice(5,7)-1+n; return Math.floor(k/12)+'-'+('0'+(k%12+1)).slice(-2); }
function textoDestino(m){
  var d=destinoMov(m);
  if(d.k==='cat'&&!d.ah&&!d.aviso){
    var lim=presDe(d.cat,m.f), pi=PER.length?perIdx(m.f||hoy):-1, ci=PER.length?perIdx(hoy):-1;
    if(lim>0) d.txt+=' ('+eur(lim)+' ese mes)';
    else if(pi>=0&&ci>=0&&pi<ci) d.txt+=' (mes cerrado)';   // los meses viejos no guardaron sus presupuestos: no se avisa
    else d.aviso='«'+limpia(d.cat)+'» tiene 0 € de presupuesto ese mes: el gasto sale de tu ocio';
  }
  return d;
}
  function cargar(d) { D = d; A = d.ajustes || {}; hoy = d.hoy; CAT = {}; (d.cats || []).forEach(function (c) { CAT[c.n] = c; });
    PER = (d.periodos || []).slice().sort(function (a, b) { return a.ini < b.ini ? -1 : 1; }); D.ocioCat = aj('ocio_categoria', 'Ocio Personal 💲'); }
  // Los datos pasan por JSON igual que cuando llegan a la app: las fechas de la hoja (objetos Date) se
  // convierten en texto como allí; si no, «ocio_semanas_desde» no se compara bien y sale otro modelo de ocio.
  return { cifras: function (d) { cargar(JSON.parse(JSON.stringify(d))); return cifrasWidget(); },
    // a qué parte del mes va un apunte (resúmenes del atajo y de la voz): solo hacen falta categorías y ajustes
    destino: function (m, ctx) { cargar(JSON.parse(JSON.stringify({ cats: ctx.cats || [], ajustes: ctx.ajustes || {}, hoy: ctx.hoy, periodos: ctx.periodos || [] }))); return textoDestino(m); },
    // presupuesto de una categoría en el mes de una fecha (el intérprete elige con él la categoría de regalos)
    pres: function (n, f, ctx) { cargar(JSON.parse(JSON.stringify({ cats: ctx.cats || [], ajustes: ctx.ajustes || {}, hoy: ctx.hoy, periodos: ctx.periodos || [] }))); return presDe(n, f); },
    // préstamo del coche: pendiente y cuotas hasta una fecha (saldos de Revolut y PATRIMONIO)
    coche: function (aj, hasta) { cargar(JSON.parse(JSON.stringify({ cats: [], ajustes: aj || {}, hoy: hasta, periodos: [] }))); return cuotasCoche(hasta); },
    // el mes en curso tal como lo calcula la app (pruebas y mantenimiento)
    mes: function (d) { cargar(JSON.parse(JSON.stringify(d))); var i = perIdx(hoy); return i < 0 ? null : calc(PER[i]); },
    // recibos de la casa de un mes y avisos de hoy
    recibos: function (d, mes) { cargar(JSON.parse(JSON.stringify(d))); return recibosCasa(mes); },
    avisos: function (d) { cargar(JSON.parse(JSON.stringify(d))); return avisosRecibos(); },
    // ¿ese dinero ya está apuntado?
    doble: function (m, movs, ctx) { cargar(JSON.parse(JSON.stringify({ cats: ctx.cats || [], ajustes: ctx.ajustes || {}, hoy: ctx.hoy, periodos: ctx.periodos || [] }))); return posibleDoble(m, movs); },
    funciones: ["U", "aj", "ajn", "avisosRecibos", "calc", "cifrasWidget", "cuotasCoche", "destinoMov", "esperaNomina", "fijoDeApunte", "fijoDeConcepto", "limpia", "masDias", "norm", "normPal", "ocioBanco", "ocioSemanas", "perIdx", "posibleDoble", "presBase", "presDe", "presDevolucion", "presMes", "presOrig", "problemasRecibos", "recibosAbiertos", "recibosCasa", "saldoDe", "semana", "sumaMes", "textoDestino"] };
})();
// ===FIN-CALC-GENERADO===
