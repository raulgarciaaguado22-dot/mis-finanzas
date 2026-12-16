# Revisión completa del proyecto · lo que queda (palabra para seguir: «revisión»)

Empezada el 15/12/2026. El código de la revisión está en la rama `revision` (sin publicar).

## Hecho y ya en vivo (hoja)
- Fórmulas Año/Periodo/Semana de MOVIMIENTOS reescritas (B2:D420): usan INT(fecha) y CONFIG filas 16-200.
  Arregla el último día de cada mes y las filas 54-55 (tenían valores escritos a mano, la 55 con semana mal).
- Espacios de más quitados: MOVIMIENTOS G12, G34, G35 y LISTAS B28 (Cenas 🎁), B29 (Regalo Navidad 🎄).
- CONFIG 2027 y 2028 corregidos (estaban desplazados un mes; Enero 2027 duraba 2 meses).
- Copia: «Copias de seguridad › 3 · Correcciones de datos › 2026-12-15 21.45 · Antes de la revisión completa».

## Hecho en código (rama `revision`, falta probar todo y publicar)
- `soloDueno_()`: probarAgente, medirAgente, permitirAgente y auditarDatos solo se ejecutan por el dueño
  (antes cualquiera podía lanzarlas desde la página pública y gastar crédito de Claude).
- `auditarDatos()`: revisa todas las hojas; ahora compara año/mes/semana de la hoja con la app,
  trata como normales los negativos de huchas (retiradas) y cuenta los activadores.
- `asegurarPeriodos_()`: si quedan < 90 días de periodos en CONFIG, añade 12 más (28→27).
  Se renombró la lista a `MESES_CONFIG_` porque `MESES_` ya existía (chocaban).
- App: si hoy cae fuera de todos los periodos, abre el último (antes abría el primero, dic 2025).
- App: el ocio se reparte entre las semanas reales del periodo (`R.semW`; un mes corto puede tener 4).

## Falta
1. Arreglar el test `corto_ui.py` («la tabla enseña 4 semanas» cuenta también la cabecera: contar solo filas `td`).
2. Regresión completa (todos los *_ui.py y *_test.js de /home/claude/test).
3. Ejecutar `auditarDatos` en el editor con el código nuevo: comprobar que `soloDueno_` deja ejecutarla
   desde el editor y que no hay filas con año/mes/semana distintos.
4. Publicar: servidor (versión nueva en Apps Script) y app (GitHub Pages, subir caché de sw.js).
5. Pendiente de revisar todavía: libro de la CASA a fondo, hoja PATRIMONIO/HIPOTECA frente a la app,
   y la vista «Año» con meses antiguos (usan los presupuestos de hoy y salen negativos: noviembre −55 €).
