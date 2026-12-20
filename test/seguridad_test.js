// Pruebas de seguridad del servidor (sin red): entradas malas, claves malas, fórmulas inyectadas, campos raros.
const M = require('./gas_mock'), G = M(process.argv[2] || '/home/claude/data', { hoy: '2026-12-20' }), K = M.claveAtajo(G);
let ok = 0, mal = 0; const t = (c, m) => { if (c) ok++; else { mal++; console.log('FALLA: ' + m); } };
// 1) Sin sesión no se lee ni se escribe nada
const S = M(process.argv[2] || '/home/claude/data', { hoy: '2026-12-20', sesionReal: true });
for (const fn of ['datosTodo', 'guardarMovimientos', 'editarTraspaso', 'borrarTraspaso', 'guardarPresupuesto', 'guardarSaldo', 'haCambiado', 'editarCasa', 'apuntar'])
  t((S.call(fn, ['token-falso', [], 1, 1]) || {}).caducada === true, fn + ' responde sin sesión');
// 2) Clave de atajo falsa o rara
for (const k of ['', 'mf_123', 'x'.repeat(80), null]) {
  t(/no vale/.test(G.call('atajoTexto', [k, '10 en el cine']).texto || ''), 'atajoTexto con clave mala');
  t(G.call('atajoEditar', [k, null, 'importe', '1']).ok === false, 'atajoEditar con clave mala');
  t(G.call('atajoOpciones', [k, 'cuenta']).ok === false, 'atajoOpciones con clave mala');
  t(G.call('atajoWidget', [k]).ok === false, 'atajoWidget con clave mala');
}
// 3) Campos raros en el resumen del atajo
G.call('atajoTexto', [K, '10 en el cine']);
for (const c of ['constructor', '__proto__', 'toString', 'hasOwnProperty']) t(G.call('atajoEditar', [K, null, c, 'x']).ok === false, 'campo ' + c + ' aceptado');
t(G.call('atajoEditar', [K, null, 'cuenta', 'Banco Inventado']).ok === false, 'cuenta inventada aceptada');
t(G.call('atajoEditar', [K, null, 'importe', '-5e9']).ok === false, 'importe absurdo aceptado');
// 4) Fórmulas inyectadas: no llegan como fórmula a la hoja
G.call('atajoEditar', [K, null, 'nota', '=IMPORTXML("http://x","//a")']);
G.call('atajoConfirmar', [K, null, true]);
const fila = G.hojas.MOVIMIENTOS[1];
t(!String(fila[10]).startsWith('='), 'una nota con = se guarda como fórmula: ' + fila[10]);
t(G.call('guardarMovimientos', ['tk', [{ f: '2026-12-20', tipo: 'Gasto', cat: 'Ocio Personal 💲', cta: 'Cuenta NoCuenta ING', imp: 1, de: '=HACK()' }]]).ok === false, 'cuenta «de» inventada aceptada');
t(G.call('editarTraspaso', ['tk', 2, 'x', { f: '2026-12-20', imp: 1, de: 'A', a: 'B' }]).ok === false, 'traspaso con cuentas inventadas aceptado');
t(G.call('guardarPresupuesto', ['tk', 'Gasolina ⛽️', 10, 'hack', '2027-01']).ok === false, 'bloque de presupuesto inventado aceptado');
t(G.call('guardarPresupuesto', ['tk', 'Gasolina ⛽️', 10, null, '2027-01;=x']).ok === false, 'mes con basura aceptado');
// 5) La lista blanca del servidor web no deja llamar a funciones internas
const ap = G.run('Object.keys(apiFunciones_())');
t(!ap.some(f => /_$/.test(f) || /^(auditarDatos|comprobarTodo|probarAgente|configurarAcceso|permitirAvisos|revisarWidget|probarFrasesVoz)$/.test(f)), 'la API web expone funciones de mantenimiento: ' + ap.join(','));
const r = G.run('doPost({postData:{contents:JSON.stringify({fn:"configurarAcceso",args:[]})}})');
t(/no permitida/.test(JSON.stringify(r)), 'doPost deja llamar a configurarAcceso');
console.log(ok + ' bien, ' + mal + ' mal'); process.exit(mal ? 1 : 0);
