"""Genera el atajo «Apuntar» v3 (sin firmar) para Atajos de iPhone/Mac.
  · ✍️ Escribir: pides el texto, ves el resumen y lo CORRIGES antes de apuntar (importe, categoría, cuenta,
    nota, fecha, tipo, cuál de varios). Al apuntar enseña el aviso al momento y pone el widget al día después.
  · 🔊 Con voz: la conversación de siempre (la lleva el servidor con atajoVoz).
La clave NO va dentro: se pide al importar (pregunta de importación). Uso:
  python3 tools/atajo/hacer_atajo_v3.py salida.shortcut
Después hay que firmarlo en el Mac:  shortcuts sign -m anyone -i sin-firmar.shortcut -o Apuntar.shortcut"""
import plistlib, sys, uuid

URL = 'https://script.google.com/macros/s/AKfycbxwwoXymzEF0fCS0EtC_SubjhOr4t3RtWvitRBkOndDva_112iqvTuvZjEBXgtbmtXs-g/exec'
A = []          # acciones
PREG = []       # preguntas de importación
OBJ = '\ufffc'

def U(): return str(uuid.uuid4()).upper()
def var(n): return {'Type': 'Variable', 'VariableName': n}
def salida(uid, nombre): return {'Type': 'ActionOutput', 'OutputUUID': uid, 'OutputName': nombre}
def txt(*partes):
    """Texto con variables: partes = 'texto' o ('var', nombre) o ('out', uuid, nombre)."""
    s, adj = '', {}
    for p in partes:
        if isinstance(p, str): s += p
        else:
            adj['{%d, 1}' % len(s)] = var(p[1]) if p[0] == 'var' else salida(p[1], p[2]); s += OBJ
    return {'Value': {'string': s, 'attachmentsByRange': adj}, 'WFSerializationType': 'WFTextTokenString'}
def adj(v): return {'Value': v, 'WFSerializationType': 'WFTextTokenAttachment'}
def act(ident, params=None, uid=None):
    p = dict(params or {})
    if uid: p['UUID'] = uid
    A.append({'WFWorkflowActionIdentifier': 'is.workflow.actions.' + ident, 'WFWorkflowActionParameters': p})
    return uid
def poner(nombre, entrada): act('setvariable', {'WFVariableName': nombre, 'WFInput': adj(entrada)})
def texto(nombre, *partes):
    u = U(); act('gettext', {'WFTextActionText': txt(*partes)}, u); poner(nombre, salida(u, 'Texto')); return u
def post(campos, nombre_salida):
    """POST JSON al servidor. campos: [(clave, partes_de_texto)]. Guarda la respuesta en una variable."""
    items = [{'WFItemType': 0, 'WFKey': txt(k), 'WFValue': txt(v)} for k, v in campos]
    u = U()
    act('downloadurl', {'WFURL': txt(('var', 'URL')), 'WFHTTPMethod': 'POST', 'WFHTTPBodyType': 'JSON',
                        'WFJSONValues': {'Value': {'WFDictionaryFieldValueItems': items}, 'WFSerializationType': 'WFDictionaryFieldValue'},
                        'ShowHeaders': False}, u)
    u2 = U(); act('gettext', {'WFTextActionText': txt(('out', u, 'Contenido de la URL'))}, u2)   # como texto
    poner(nombre_salida, salida(u2, 'Texto'))
def si_contiene(nombre, cadena, entonces, sino=None):
    g = U()
    act('conditional', {'GroupingIdentifier': g, 'WFControlFlowMode': 0, 'WFCondition': 99,
                        'WFConditionalActionString': cadena, 'WFInput': {'Type': 'Variable', 'Variable': adj(var(nombre))}})
    entonces()
    if sino:
        act('conditional', {'GroupingIdentifier': g, 'WFControlFlowMode': 1}); sino()
    act('conditional', {'GroupingIdentifier': g, 'WFControlFlowMode': 2})
def menu(prompt, opciones):
    """opciones: [(titulo, funcion)]"""
    g = U(); titulos = [o[0] for o in opciones]
    act('choosefrommenu', {'GroupingIdentifier': g, 'WFControlFlowMode': 0, 'WFMenuPrompt': prompt, 'WFMenuItems': titulos})
    for t, f in opciones:
        act('choosefrommenu', {'GroupingIdentifier': g, 'WFControlFlowMode': 1, 'WFMenuItemTitle': t, 'WFMenuItemAttributedTitle': t})
        f()
    act('choosefrommenu', {'GroupingIdentifier': g, 'WFControlFlowMode': 2})
def repetir(n, cuerpo):
    g = U(); act('repeat.count', {'GroupingIdentifier': g, 'WFControlFlowMode': 0, 'WFRepeatCount': n}); cuerpo()
    act('repeat.count', {'GroupingIdentifier': g, 'WFControlFlowMode': 2})
def parar(): act('exit')
def aviso(titulo, *cuerpo): act('notification', {'WFNotificationActionTitle': txt(*titulo) if isinstance(titulo, list) else titulo, 'WFNotificationActionBody': txt(*cuerpo), 'WFNotificationActionSound': True})
def preguntar(nombre, prompt, tipo='Text', defecto=None):
    u = U(); p = {'WFAskActionPrompt': prompt, 'WFInputType': tipo}
    if defecto: p['WFAskActionDefaultAnswer'] = txt(*defecto)
    act('ask', p, u); poner(nombre, salida(u, 'Entrada proporcionada'))

# ── Configuración: la clave se pega al importar ──
u_clave = U(); act('gettext', {'WFTextActionText': ''}, u_clave)
PREG.append({'ActionIndex': len(A) - 1, 'Category': 'Parameter', 'DefaultValue': '', 'ParameterKey': 'WFTextActionText',
             'Text': 'Pega tu clave de Mis Finanzas (app › ⋯ › Seguridad › «Apuntar con Siri»). Empieza por mf_'})
poner('Clave', salida(u_clave, 'Texto'))
texto('URL', URL)
texto('N', '1')

def editar(campo, valor_partes):
    post([('fn', 'atajoEditar'), ('clave', ('var', 'Clave')), ('campo', campo), ('valor', valor_partes), ('n', ('var', 'N')), ('menu', 'si')], 'Resumen')

def elegir_de_lista(campo, prompt):
    post([('fn', 'atajoOpciones'), ('clave', ('var', 'Clave')), ('campo', campo), ('n', ('var', 'N'))], 'Lista')
    us = U(); act('text.split', {'WFTextSeparator': 'New Lines', 'text': txt(('var', 'Lista'))}, us)
    uc = U(); act('choosefromlist', {'WFChooseFromListActionPrompt': prompt, 'WFInput': adj(salida(us, 'Texto dividido'))}, uc)
    poner('Elegido', salida(uc, 'Elemento seleccionado'))
    editar(campo, ('var', 'Elegido'))

def modo_escribir():
    preguntar('Dicho', '¿Qué apunto? (gasto, ingreso, ahorro, traspaso, casa…)')
    post([('fn', 'atajoTexto'), ('clave', ('var', 'Clave')), ('texto', ('var', 'Dicho')), ('menu', 'si')], 'Resumen')
    # Si no lo ha entendido, lo dice y termina
    si_contiene('Resumen', '¿Apunto esto?', lambda: None, lambda: (act('showresult', {'Text': txt(('var', 'Resumen'))}), parar()))
    def vuelta():
        def apuntar():
            post([('fn', 'atajoConfirmar'), ('clave', ('var', 'Clave')), ('rapido', 'si')], 'Hecho')
            aviso('Mis Finanzas', ('var', 'Hecho'))
            post([('fn', 'atajoWidget'), ('clave', ('var', 'Clave'))], 'W')     # el widget, cuando ya lo has visto
            parar()
        def importe():
            preguntar('Valor', 'Importe correcto (€)', 'Number'); editar('importe', ('var', 'Valor'))
        def nota():
            preguntar('Valor', 'Nota (o concepto si es de la casa)'); editar('nota', ('var', 'Valor'))
        def fecha():
            u = U(); act('ask', {'WFAskActionPrompt': 'Fecha del movimiento', 'WFInputType': 'Date'}, u)
            uf = U(); act('format.date', {'WFDateFormatStyle': 'Custom', 'WFDateFormat': 'yyyy-MM-dd', 'WFDate': txt(('out', u, 'Entrada proporcionada'))}, uf)
            poner('Valor', salida(uf, 'Fecha con formato')); editar('fecha', ('var', 'Valor'))
        def cual():
            preguntar('N', 'Si hay varios movimientos, ¿cuál quieres cambiar? (1, 2, 3…)', 'Number', [('var', 'N')])
        menu(txt(('var', 'Resumen')), [
            ('✅ Apuntar', apuntar),
            ('💶 Cambiar importe', importe),
            ('📂 Cambiar categoría', lambda: elegir_de_lista('categoria', 'Categoría')),
            ('🏦 Cambiar cuenta', lambda: elegir_de_lista('cuenta', 'Cuenta')),
            ('↔️ Cambiar de dónde sale', lambda: elegir_de_lista('de', 'Sale de')),
            ('📝 Cambiar nota', nota),
            ('📅 Cambiar fecha', fecha),
            ('🔁 Cambiar tipo', lambda: elegir_de_lista('tipo', 'Tipo')),
            ('🔢 Elegir cuál (si son varios)', cual),
            ('❌ Cancelar', parar),
        ])
    repetir(15, vuelta)

def modo_voz():
    def vuelta():
        ud = U(); act('dictatetext', {}, ud); poner('Dicho', salida(ud, 'Texto dictado'))
        post([('fn', 'atajoVoz'), ('clave', ('var', 'Clave')), ('texto', ('var', 'Dicho')), ('formato', 'json')], 'Resp')
        uv = U(); act('getvalueforkey', {'WFDictionaryKey': 'voz', 'WFInput': adj(var('Resp'))}, uv); poner('Decir', salida(uv, 'Valor del diccionario'))
        up = U(); act('getvalueforkey', {'WFDictionaryKey': 'pantalla', 'WFInput': adj(var('Resp'))}, up); poner('Pantalla', salida(up, 'Valor del diccionario'))
        aviso(['🎙 «', ('var', 'Dicho'), '»'], ('var', 'Pantalla'))
        act('speaktext', {'WFText': txt(('var', 'Decir'))})
        si_contiene('Decir', '?', lambda: None, parar)
    repetir(8, vuelta)

menu('Mis Finanzas · ¿cómo apunto?', [('✍️ Escribir (puedo corregirlo antes)', modo_escribir), ('🔊 Con voz', modo_voz)])

wf = {
    'WFWorkflowActions': A, 'WFWorkflowImportQuestions': PREG, 'WFWorkflowClientVersion': '2605.0.5',
    'WFWorkflowMinimumClientVersion': 900, 'WFWorkflowMinimumClientVersionString': '900',
    'WFWorkflowIcon': {'WFWorkflowIconStartColor': 4292093695, 'WFWorkflowIconGlyphNumber': 59511},
    'WFWorkflowTypes': ['NCWidget', 'WatchKit'], 'WFWorkflowInputContentItemClasses': ['WFStringContentItem'],
    'WFWorkflowOutputContentItemClasses': [], 'WFWorkflowHasShortcutInputVariables': False,
    'WFQuickActionSurfaces': [], 'WFWorkflowHasOutputFallback': False,
}
# Comprobaciones: bloques bien cerrados, salidas que existen, sin clave dentro
uuids = {a['WFWorkflowActionParameters'].get('UUID') for a in A}
abiertos = {}
for a in A:
    p = a['WFWorkflowActionParameters']
    if 'GroupingIdentifier' in p:
        m = p.get('WFControlFlowMode'); g = p['GroupingIdentifier']
        if m == 0: abiertos[g] = 1
        elif m == 2: assert abiertos.pop(g, None), 'bloque cerrado sin abrir'
datos = plistlib.dumps(wf, fmt=plistlib.FMT_BINARY)
assert not abiertos, 'bloques sin cerrar'
import re
for u in re.findall(r"'OutputUUID': '([0-9A-F-]{36})'", repr(wf)): assert u in uuids, 'salida inexistente ' + u
assert b'mf_' not in datos.replace('Empieza por mf_'.encode('utf-16-be'), b'').replace(b'Empieza por mf_', b''), 'hay una clave dentro'
open(sys.argv[1] if len(sys.argv) > 1 else 'Apuntar sin firmar.shortcut', 'wb').write(datos)
print('atajo generado:', len(A), 'acciones')
