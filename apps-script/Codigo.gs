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
function entrarConDispositivo(clave, info) {
  if (typeof clave !== 'string' || clave.length < 60 || clave.length > 200) { Utilities.sleep(600); return { ok: false, error: 'Este dispositivo ya no está autorizado. Entra con tu contraseña.' }; }
  var gen = generacion_(), l = dispositivos_(), hoy = Date.now(), encontrado = null;
  l.forEach(function (d) {
    if (d.gen !== gen || !d.sal) return;
    if ((hoy - new Date(d.creado).getTime()) / 86400000 > DISPOSITIVO_DIAS) return;
    if (iguales_(hash_(clave, d.sal), d.hash)) encontrado = d;
  });
  if (!encontrado) { Utilities.sleep(600); return { ok: false, error: 'Este dispositivo ya no está autorizado. Entra con tu contraseña.' }; }
  encontrado.ultimo = new Date().toISOString();
  guardarDispositivos_(l);
  registrar_('Entrada con Face ID', encontrado.nombre, texto_(info, 200));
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
    return json_({ ok: true, version: 3, configurado: accesoConfigurado_() });
  }
  return HtmlService.createTemplateFromFile('App').evaluate()
    .setTitle('Mis Finanzas')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover')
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
    if (e.postData.contents.length > 200000) return json_({ ok: false, error: 'Petición demasiado grande' });
    var b = JSON.parse(e.postData.contents);
    var fns = apiFunciones_();
    if (typeof b.fn !== 'string' || !Object.prototype.hasOwnProperty.call(fns, b.fn)) return json_({ ok: false, error: 'Acción no permitida' });
    var args = Array.isArray(b.args) ? b.args.slice(0, 6) : [];
    var r = fns[b.fn].apply(null, args);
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

/** Movimientos personales. Entran SIEMPRE arriba del todo. */
function guardarMovimientos(token, lista) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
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
    filas.push([f, '', '', '', 'Personal', m.tipo, txt_(m.cat), txt_(m.cta), imp,
                celda_(m.per || 'Raúl', 30), celda_(m.nota, 200)]);
  }

  var lock = LockService.getScriptLock();
  try { lock.waitLock(30000); } catch (e) { return { ok: false, error: 'La hoja está ocupada, prueba otra vez' }; }
  try {
    var h = hoja_('MOVIMIENTOS'), n = filas.length;
    h.insertRowsBefore(2, n);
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
    return { ok: true, n: filas.length, d: leerTodo_() };
  } finally { try { lock.releaseLock(); } catch (e) {} }
}

/** Presupuesto de una categoría que ya existe. */
function guardarPresupuesto(token, categoria, importe, bloque) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  var imp = importe_(importe);
  if (imp === null || imp > 100000) return { ok: false, error: 'Importe no válido' };
  if (bloque && ['fijo', 'variable', 'ahorro'].indexOf(bloque) < 0) return { ok: false, error: 'Tipo de sobre no válido' };
  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (e) { return { ok: false, error: 'La hoja está ocupada, prueba otra vez' }; }
  try {
    var h = hoja_('PRESUPUESTOS'), v = datos_('PRESUPUESTOS');
    for (var i = 0; i < v.length; i++) {
      if (txt_(v[i][0]) === txt_(categoria)) {
        h.getRange(i + 2, 4).setValue(imp);
        if (bloque) h.getRange(i + 2, 3).setValue(bloque);
        SpreadsheetApp.flush();
        return { ok: true, d: leerTodo_() };
      }
    }
    return { ok: false, error: 'Esa categoría no existe' };
  } finally { try { lock.releaseLock(); } catch (e) {} }
}

/** Saldo real de una cuenta. */
function guardarSaldo(token, cuenta, importe, fechaIso) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
  var imp = importe_(importe, true), f = fechaValida_(fechaIso || Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'));
  if (imp === null) return { ok: false, error: 'Importe no válido' };
  if (!f) return { ok: false, error: 'Fecha no válida' };
  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (e) { return { ok: false, error: 'La hoja está ocupada, prueba otra vez' }; }
  try {
    var h = hoja_('SALDOS'), v = datos_('SALDOS');
    for (var i = 0; i < v.length; i++) {
      if (txt_(v[i][0]) === txt_(cuenta)) {
        h.getRange(i + 2, 4, 1, 2).setValues([[imp, f]]);
        h.getRange(i + 2, 5).setNumberFormat('dd/mm/yyyy');
        SpreadsheetApp.flush();
        return { ok: true, d: leerTodo_() };
      }
    }
    return { ok: false, error: 'Esa cuenta no existe en SALDOS' };
  } finally { try { lock.releaseLock(); } catch (e) {} }
}

/** Cambia un ajuste que ya existe en la hoja AJUSTES. */
function guardarAjuste(token, clave, valor) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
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

/** Gasto fijo de la casa: cambia nombre, periodicidad, coste anual o si está activo.
 *  No toca las columnas de "debe / aportado / pendiente": esas son tus fórmulas. */
function guardarFijoCasa(token, fijo) {
  if (!sesionValida_(token)) return { ok: false, caducada: true };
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
   7. COMPROBAR QUE TODO ESTÁ EN SU SITIO
   Ejecuta esto una vez después de pegar el código.
   ───────────────────────────────────────────────────────── */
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
