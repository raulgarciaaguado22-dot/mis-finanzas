"""Copia en Codigo.gs las funciones de cálculo de App.html que hacen falta para el widget,
para que el servidor calcule el ocio igual que la app (sin abrirla). Se ejecuta antes de publicar."""
import re, sys
APP = open('apps-script/App.html', encoding='utf-8').read()
GS_PATH = 'apps-script/Codigo.gs'
GS = open(GS_PATH, encoding='utf-8').read()
script = APP[APP.index('<script>'):]
def fuente(nombre):
    m = re.search(r'\nfunction ' + re.escape(nombre) + r'\(', script)
    if not m: return None
    i = m.start() + 1; j = script.index('{', i); n = 0; k = j
    while True:
        c = script[k]
        if c == '{': n += 1
        elif c == '}':
            n -= 1
            if n == 0: return script[i:k+1]
        elif c in '"\'':
            q = c; k += 1
            while script[k] != q:
                if script[k] == '\\': k += 1
                k += 1
        elif c == '/' and script[k+1] == '/':
            k = script.index('\n', k) - 1
        k += 1
todas = set(re.findall(r'\nfunction ([A-Za-z_$][\w$]*)\(', script))
NO = {'render', 'aviso', 'esc', 'eur', 'eur0', 'enviarWidget', 'preparar', 'marcarConflictos', 'fechaCorta', 'pc'}
pend, hechas = ['cifrasWidget', 'textoDestino', 'cuotasCoche', 'avisosRecibos', 'posibleDoble'], {}
while pend:
    f = pend.pop()
    if f in hechas or f in NO: continue
    src = fuente(f)
    if not src: sys.exit('no encuentro ' + f)
    hechas[f] = src
    for ident in set(re.findall(r'\b([A-Za-z_$][\w$]*)\s*\(', src)):
        if ident in todas and ident not in hechas and ident != f: pend.append(ident)
cuerpo = '\n'.join(hechas[k] for k in sorted(hechas))
bloque = ('// ===CALC-GENERADO=== (no lo toques a mano: lo copia tools/gen_calc.py desde App.html)\n'
 'var CALC_ = (function () {\n'
 '  var D, A, CAT, PER, hoy, S = {};\n'
 '  function eur(n) { return (Math.round(n * 100) / 100).toFixed(2).replace(\'.\', \',\') + \' €\'; }\n'
 + re.search(r'\nvar SIN_FIJO=.*', script).group(0)[1:] + '\n'
 + cuerpo + '\n'
 '  function cargar(d) { D = d; A = d.ajustes || {}; hoy = d.hoy; CAT = {}; (d.cats || []).forEach(function (c) { CAT[c.n] = c; });\n'
 '    PER = (d.periodos || []).slice().sort(function (a, b) { return a.ini < b.ini ? -1 : 1; }); D.ocioCat = aj(\'ocio_categoria\', \'Ocio Personal 💲\'); }\n'
 '  // Los datos pasan por JSON igual que cuando llegan a la app: las fechas de la hoja (objetos Date) se\n  // convierten en texto como allí; si no, «ocio_semanas_desde» no se compara bien y sale otro modelo de ocio.\n  return { cifras: function (d) { cargar(JSON.parse(JSON.stringify(d))); return cifrasWidget(); },\n'
 '    // a qué parte del mes va un apunte (resúmenes del atajo y de la voz): solo hacen falta categorías y ajustes\n'
 '    destino: function (m, ctx) { cargar(JSON.parse(JSON.stringify({ cats: ctx.cats || [], ajustes: ctx.ajustes || {}, hoy: ctx.hoy, periodos: ctx.periodos || [] }))); return textoDestino(m); },\n'
 '    // presupuesto de una categoría en el mes de una fecha (el intérprete elige con él la categoría de regalos)\n'
 '    pres: function (n, f, ctx) { cargar(JSON.parse(JSON.stringify({ cats: ctx.cats || [], ajustes: ctx.ajustes || {}, hoy: ctx.hoy, periodos: ctx.periodos || [] }))); return presDe(n, f); },\n'
 '    // préstamo del coche: pendiente y cuotas hasta una fecha (saldos de Revolut y PATRIMONIO)\n'
 '    coche: function (aj, hasta) { cargar(JSON.parse(JSON.stringify({ cats: [], ajustes: aj || {}, hoy: hasta, periodos: [] }))); return cuotasCoche(hasta); },\n'
 '    // el mes en curso tal como lo calcula la app (pruebas y mantenimiento)\n'
 '    mes: function (d) { cargar(JSON.parse(JSON.stringify(d))); var i = perIdx(hoy); return i < 0 ? null : calc(PER[i]); },\n'
 '    // recibos de la casa de un mes y avisos de hoy\n'
 '    recibos: function (d, mes) { cargar(JSON.parse(JSON.stringify(d))); return recibosCasa(mes); },\n'
 '    avisos: function (d) { cargar(JSON.parse(JSON.stringify(d))); return avisosRecibos(); },\n'
 '    // ¿ese dinero ya está apuntado?\n'
 '    doble: function (m, movs, ctx) { cargar(JSON.parse(JSON.stringify({ cats: ctx.cats || [], ajustes: ctx.ajustes || {}, hoy: ctx.hoy, periodos: ctx.periodos || [] }))); return posibleDoble(m, movs); },\n'
 '    funciones: ' + str(sorted(hechas)).replace("'", '"') + ' };\n'
 '})();\n// ===FIN-CALC-GENERADO===\n')
if '// ===CALC-GENERADO===' in GS:
    a = GS.index('// ===CALC-GENERADO==='); b = GS.index('// ===FIN-CALC-GENERADO===\n') + len('// ===FIN-CALC-GENERADO===\n')
    GS = GS[:a] + bloque + GS[b:]
else:
    GS = GS.rstrip('\n') + '\n\n' + bloque
open(GS_PATH, 'w', encoding='utf-8').write(GS)
print('funciones copiadas:', ', '.join(sorted(hechas)))
