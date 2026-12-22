// Imitación de Apps Script para probar Codigo.gs en Node con los datos de la hoja.
// Uso: const G = require('./gas_mock')(dirDatos); G.call('interpretar', ['tok', 'texto']);
// dirDatos: carpeta con <HOJA>.json ({values:[[...]]}) — NUNCA dentro del repositorio (datos personales).
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');

module.exports = function (dir, opciones) {
  opciones = opciones || {};
  const hojas = {};
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith('.json')) continue;
    const v = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')).values || [];
    hojas[f.replace(/\.json$/, '')] = v.map(r => r.slice());
  }
  const escrito = [];   // registro de escrituras: {hoja, fila, col, valor}
  function Hoja(nombre) {
    const filas = hojas[nombre];
    const celda = (r, c) => { const f = filas[r - 1]; return f && f[c - 1] !== undefined ? f[c - 1] : ''; };
    const poner = (r, c, v) => { while (filas.length < r) filas.push([]); const f = filas[r - 1]; while (f.length < c) f.push(''); f[c - 1] = v; escrito.push({ hoja: nombre, fila: r, col: c, valor: v }); };
    const ultFila = () => { for (let i = filas.length; i > 0; i--) if ((filas[i - 1] || []).some(x => x !== '' && x !== null && x !== undefined)) return i; return 0; };
    const ultCol = () => filas.reduce((m, f) => { for (let i = f.length; i > 0; i--) if (f[i - 1] !== '' && f[i - 1] != null) return Math.max(m, i); return m; }, 0);
    function Rango(r, c, nr, nc) {
      nr = nr || 1; nc = nc || 1;
      const R = {
        getValues: () => { const o = []; for (let i = 0; i < nr; i++) { const f = []; for (let j = 0; j < nc; j++) f.push(celda(r + i, c + j)); o.push(f); } return o; },
        getValue: () => celda(r, c),
        getSheet: () => ({ getName: () => nombre }),
        getFormulas: () => R.getValues().map(f => f.map(() => '')),
        getFormulasR1C1: () => R.getValues().map(f => f.map(() => '')),
        setValues: v => { v.forEach((f, i) => f.forEach((x, j) => poner(r + i, c + j, x))); return R; },
        setValue: v => { for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) poner(r + i, c + j, v); return R; },
        setFormulasR1C1: () => R, setFormula: () => R, setFormulas: () => R, clearContent: () => { for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) poner(r + i, c + j, ''); return R; },
        setNumberFormat: () => R, setFontWeight: () => R, setBackground: () => R, setFontColor: () => R,
        getRow: () => r, getColumn: () => c, getNumRows: () => nr, getNumColumns: () => nc
      };
      return R;
    }
    return {
      getName: () => nombre,
      getRange: (r, c, nr, nc) => {
        if (typeof r === 'string') {                       // «A1:C3» sencillo
          const m = r.match(/^([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/), col = s => s.split('').reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0);
          const c1 = col(m[1]), r1 = +m[2], c2 = m[3] ? col(m[3]) : c1, r2 = m[4] ? +m[4] : r1;
          return Rango(r1, c1, r2 - r1 + 1, c2 - c1 + 1);
        }
        return Rango(r, c, nr, nc);
      },
      getLastRow: ultFila, getLastColumn: () => Math.max(ultCol(), 1),
      getMaxRows: () => Math.max(filas.length, 1000), getMaxColumns: () => 26,
      insertRowsBefore: (r, n) => { for (let i = 0; i < n; i++) filas.splice(r - 1, 0, []); escrito.push({ hoja: nombre, insertar: r, n: n }); },
      insertRowBefore: r => { filas.splice(r - 1, 0, []); escrito.push({ hoja: nombre, insertar: r, n: 1 }); },
      deleteRow: r => { filas.splice(r - 1, 1); escrito.push({ hoja: nombre, borrar: r }); },
      appendRow: v => { const r = ultFila() + 1; while (filas.length < r) filas.push([]); filas[r - 1] = v.slice(); escrito.push({ hoja: nombre, fila: r, anadir: true }); },
      getName: () => nombre,
      deleteRows: (r, n) => { filas.splice(r - 1, n); escrito.push({ hoja: nombre, borrar: r, n: n }); },
      setFrozenRows: () => {}, setColumnWidth: () => {}, setColumnWidths: () => {}, hideSheet: () => {}
    };
  }
  const libro = {
    getSheetByName: n => hojas[n] ? Hoja(n) : null,
    insertSheet: n => { hojas[n] = []; return Hoja(n); },
    getSheets: () => Object.keys(hojas).map(Hoja),
    getSpreadsheetTimeZone: () => 'Europe/Madrid', getId: () => 'TEST', getUrl: () => 'https://docs.google.com/test'
  };
  const props = Object.assign({}, opciones.props || {}), cache = {};
  const Propiedades = {
    getProperty: k => props[k] === undefined ? null : props[k], setProperty: (k, v) => { props[k] = String(v); },
    deleteProperty: k => { delete props[k]; }, getProperties: () => Object.assign({}, props),
    setProperties: o => Object.assign(props, o)
  };
  const fmt = (d, tz, f) => {
    const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).formatToParts(d);
    const g = t => (p.find(x => x.type === t) || {}).value;
    return f.replace('yyyy', g('year')).replace('MM', g('month')).replace('dd', g('day')).replace('HH', g('hour') === '24' ? '00' : g('hour')).replace('mm', g('minute')).replace('ss', g('second'));
  };
  const ctx = {
    console, JSON, Math, Date: opciones.hoy ? fechaFija(opciones.hoy) : Date,
    SpreadsheetApp: { getActiveSpreadsheet: () => libro, openById: () => libro, flush: () => {}, getUi: () => { throw new Error('sin UI'); } },
    PropertiesService: { getScriptProperties: () => Propiedades, getUserProperties: () => Propiedades },
    CacheService: { getScriptCache: () => ({ get: k => cache[k] || null, put: (k, v) => { cache[k] = String(v); }, remove: k => { delete cache[k]; }, removeAll: ks => ks.forEach(k => delete cache[k]) }) },
    LockService: { getScriptLock: () => ({ waitLock: () => {}, tryLock: () => true, releaseLock: () => {} }) },
    Utilities: {
      formatDate: fmt, getUuid: () => crypto.randomUUID(), sleep: () => {},
      computeDigest: (a, s) => Array.from(crypto.createHash('sha256').update(Array.isArray(s) ? Buffer.from(s) : String(s)).digest()).map(b => b > 127 ? b - 256 : b),
      computeHmacSha256Signature: (v, k) => Array.from(crypto.createHmac('sha256', Buffer.isBuffer(k) || Array.isArray(k) ? Buffer.from(k) : String(k)).update(Array.isArray(v) ? Buffer.from(v) : String(v)).digest()).map(b => b > 127 ? b - 256 : b),
      computeHmacSignature: (alg, v, k) => Array.from(crypto.createHmac('sha1', Buffer.from(k)).update(Buffer.from(v)).digest()).map(b => b > 127 ? b - 256 : b),
      base64Encode: b => Buffer.from(b).toString('base64'), base64Decode: s => Array.from(Buffer.from(s, 'base64')).map(b => b > 127 ? b - 256 : b), newBlob: s => ({ getBytes: () => Array.from(Buffer.from(String(s))) }),
      DigestAlgorithm: { SHA_256: 'sha256' }, MacAlgorithm: { HMAC_SHA_1: 'sha1' }, Charset: { UTF_8: 'utf8' }
    },
    MailApp: { sendEmail: m => { if (opciones.correo) opciones.correo(m); }, getRemainingDailyQuota: () => 100 },
    Session: { getActiveUser: () => ({ getEmail: () => '' }), getEffectiveUser: () => ({ getEmail: () => 'test@example.com' }) },
    UrlFetchApp: { fetch: opciones.fetch || (() => { throw new Error('sin red en pruebas'); }) },
    ScriptApp: { getService: () => ({ getUrl: () => 'https://script.google.com/test' }), AuthMode: {}, AuthorizationStatus: {}, getAuthorizationInfo: () => ({ getAuthorizationStatus: () => 'NOT_REQUIRED' }) },
    HtmlService: { createHtmlOutput: () => ({}), createTemplateFromFile: () => ({}), XFrameOptionsMode: {} },
    ContentService: { createTextOutput: s => ({ setMimeType: () => s, getContent: () => s }), MimeType: { JSON: 'json' } },
    DriveApp: opciones.DriveApp
  };
  vm.createContext(ctx);
  let codigo = fs.readFileSync(path.join(__dirname, '..', opciones.app || process.env.APP || '', 'apps-script', 'Codigo.gs'), 'utf8');
  if (opciones.transformarCodigo) codigo = opciones.transformarCodigo(codigo);
  vm.runInContext(codigo, ctx, { filename: 'Codigo.gs' });
  // En pruebas la sesión siempre vale (el acceso se prueba aparte)
  if (!opciones.sesionReal) vm.runInContext('sesionValida_ = function (t) { return !!t; };', ctx);
  return {
    ctx, hojas, escrito, props, cache,
    call: (fn, args) => JSON.parse(JSON.stringify(ctx[fn].apply(null, args || []), (k, v) => v)),
    run: code => vm.runInContext(code, ctx)
  };
};

function fechaFija(iso) {
  const base = new Date(iso + 'T12:00:00+01:00').getTime(), real = Date.now();
  class D extends Date { constructor(...a) { if (a.length) super(...a); else super(base + (Date.now() - real)); } static now() { return base + (Date.now() - real); } }
  return D;
}

// Clave de atajo válida para pruebas: devuelve la clave en claro (se crea con la función real).
module.exports.claveAtajo = function (G) {
  const r = G.call('crearClaveAtajo', ['tok', 'pruebas', {}]);
  return r.clave;
};
