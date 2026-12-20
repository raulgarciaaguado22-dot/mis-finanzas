"""Genera index.html (la app instalable en GitHub Pages) desde apps-script/App.html.
Solo cambia el transporte: quita <base>, añade las metas de la PWA, el puente fetch con Apps Script,
el botón para cambiar la dirección del servidor y el service worker. No edites index.html a mano."""
import os, re, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = lambda *a: os.path.join(R, *a)
app = open(P('apps-script', 'App.html'), encoding='utf-8').read()
cab = open(P('tools', 'plantilla_index', 'cabecera.html'), encoding='utf-8').read()
puente = open(P('tools', 'plantilla_index', 'puente.html'), encoding='utf-8').read()
sw = open(P('tools', 'plantilla_index', 'sw.html'), encoding='utf-8').read()
def una(a, b, s):
    if s.count(a) != 1: sys.exit('build_index: no encuentro (o hay varios) ' + a[:60])
    return s.replace(a, b)
s = una('<base target="_top">\n', '', app)
s = una('<meta charset="utf-8">\n', '<meta charset="utf-8">\n' + cab, s)
s = una('<script>\n"use strict";\n', '<script>\n"use strict";\n' + puente, s)
s = una("""'<button class="btn sec" id="btnRecargar">Recargar datos de la hoja</button></div></div>';""",
        """'<button class="btn sec" id="btnRecargar">Recargar datos de la hoja</button>'+\n      '<button class="btn sec" id="btnServidor">Cambiar la direcci\\u00f3n del servidor</button></div></div>';""", s)
s = una("#seg_pw,#cp_ok');", "#seg_pw,#cp_ok,#btnServidor');", s)
s = una("  if(t.id==='btnRecargar'){ S.modal=null; return cargar(); }\n",
        "  if(t.id==='btnRecargar'){ S.modal=null; return cargar(); }\n  if(t.id==='btnServidor'){ S.modal=null; return pintarConfig(); }\n", s)
s = una("  if(tk){ S.token=tk; cargar(); } else { pintarLogin(); }", "  if(!API_URL){ pintarConfig(); } else if(tk){ S.token=tk; cargar(); } else { pintarLogin(); }", s)
s = una('})();\n</script>\n</body>', '})();\n' + sw + '</body>', s)
open(P('index.html'), 'w', encoding='utf-8').write(s)
print('index.html generado')
