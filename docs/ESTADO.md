# Mis Finanzas · estado (23/12/2026)

Sin importes ni datos personales: este repositorio es público.

**Publicado:** app v61 (`sw.js`), servidor Apps Script versión 54. Repositorio y editor iguales.

**Hecho (22-23/12)**
- Parte de la casa: un solo gasto «Gastos Casa» (o traspaso Nómina → conjunta) se reparte en CASA. La columna J guarda el mes («Enero 2027 · traspaso de …»); si el mes ya está completo, va al siguiente. `repartirParteCasa_`, `quitarParteCasa_`, `aportarCasa`.
- Aviso al 80 % del ocio de la semana, una vez por semana (`avisoOcio_`, propiedad AVISO_OCIO). Notificación; si no llega a ningún dispositivo, correo.
- Barras que se llenan según el gasto: verde, ámbar desde el 80 %, roja si se pasa (`barGasto`, `filaQueda`). Ahorro en morado.
- Reponer ahorros: «Yo, de este mes» o «Me lo ha dado Paula». Lo de Paula lleva la nota «Repone: X · pagado por Paula»: sube la hucha y no toca Nómina, ocio ni presupuesto. PATRIMONIO!D32 lo suma solo.
- Devoluciones a una cuenta con presupuesto «Devolución <cuenta>» gastan ese presupuesto (`presDevolucion`).
- Guardias antes de apuntar, deudas del ahorro automáticas, recibos de la casa, categorías nuevas, colchón editable.

**En curso:** nada.

**Siguiente paso exacto:** ninguno; esperar la próxima petición.

**Pendiente de Raúl:** en febrero, revisar los presupuestos Regalo Navidad y Colchón Nómina (se repiten cada mes); confirmar si domicilian IBI y basuras.

**Publicar:** `tools/gen_calc.py` y `tools/build_index.py` → pruebas → subir la caché en `sw.js` → push y comprobar con `git ls-remote` → pegar los dos archivos en el editor → versión nueva → `revisarWidget`.

**Trampas**
- `paula/` se genera con `tools/build_paula.py`: es otra app, con otra hoja. No publicarla al tocar solo la de Raúl; al volver a generarla, pasar `test/paula_test.js` con sus datos.
- Toda función nueva que llame la app va en `apiFunciones_`; todo botón nuevo, en el selector del listener.
- Las pruebas necesitan una copia de las hojas en JSON (fuera del repositorio).
- `efectosMov_` (servidor), `efectosEn` y `saldosDe…` (app) repiten las mismas reglas de saldos: cambiar las tres.
