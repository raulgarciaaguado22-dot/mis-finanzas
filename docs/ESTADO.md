# Mis Finanzas · estado (23/12/2026)

Sin importes ni datos personales: este repositorio es público.

**Publicado:** app v64 (`sw.js`), servidor Apps Script versión 56. Repositorio y editor iguales.

**Hecho (22-23/12)**
- Parte de la casa: un solo gasto «Gastos Casa» (o traspaso Nómina → conjunta) se reparte en CASA. La columna J guarda el mes («Enero 2027 · traspaso de …»); si el mes ya está completo, va al siguiente. `repartirParteCasa_`, `quitarParteCasa_`, `aportarCasa`.
- Aviso al 80 % del ocio de la semana, una vez por semana (`avisoOcio_`, propiedad AVISO_OCIO). Notificación; si no llega a ningún dispositivo, correo.
- Barras que se llenan según el gasto: verde, ámbar desde el 80 %, roja si se pasa (`barGasto`, `filaQueda`). Ahorro en morado.
- Reponer ahorros: «Yo, de este mes» o «Me lo ha dado Paula». Lo de Paula lleva la nota «Repone: X · pagado por Paula»: sube la hucha y no toca Nómina, ocio ni presupuesto. PATRIMONIO!D32 lo suma solo.
- Devoluciones a una cuenta con presupuesto «Devolución <cuenta>» gastan ese presupuesto (`presDevolucion`).
- Guardias antes de apuntar, deudas del ahorro automáticas, recibos de la casa, categorías nuevas, colchón editable.

**Hecho (23/12, tarde): gráficos**
- Los gráficos de la app de Paula pasan a `App.html` (un solo componente: `grafico`, `tarjetaEvolucion`, `graficoSemanas`); `tools/paula/graficos.*` ya no existen.
- Evolución (bloque «EVOLUCIÓN» de `App.html`, solo Raúl): ahorro y patrimonio día a día (1 m, 3 m, 6 m, 1 año, todo) y ahorro por meses. Se reconstruye hacia atrás desde el saldo de hoy; el último punto es siempre la cifra de la pantalla.
- Pestaña HISTORICO: valor de inversiones, vivienda, otras deudas y lo que le deben; una fila solo cuando cambia (`guardarHistorico_`). AJUSTES `evolucion_ahorro_desde` y `evolucion_patrimonio_desde` marcan dónde empieza cada línea.
- Pruebas: `test/evolucion_test.js` y `test/evolucion_ui_test.py`.
- `paula/` NO se ha regenerado: al hacerlo solo cambian detalles de los gráficos (etiquetas de una letra en móvil).

**Hecho (23/12, noche): Liquid Glass**
- Bloques «LIQUID GLASS» de `App.html` (CSS y JS), solo Raúl; `build_paula.py` los quita. Todo cuelga de la clase `lg` en `<html>`.
- `render()` llama a `vidrioAntes()`/`vidrioDespues()`: la gota viaja, el contenido entra según la dirección y la ventana cerrada sale con una copia sin ids. Solo se anima al cambiar de pestaña, mes o año.
- Gestos: arrastrar por la barra de pestañas y tirar de una ventana hacia abajo. La barra encoge al bajar. La cabecera ahora sí se queda fija.
- Desenfoque solo en lo que flota (barra, botón +, ventanas, agente): en las tarjetas gastaría demasiado. `translateZ` en un elemento con `backdrop-filter` puede anular el desenfoque.
- No usar la clase `mini` en `<html>`: ya existe para botones pequeños.
- Cuentas agrupadas por banco en Patrimonio (la clave `banco` estaba repetida en `leerTodo_`; la entidad es `ent`).
- Prueba: `test/vidrio_ui_test.py`.
- v64 (24/12): solo cambia la app; el servidor 56 lleva el App.html de `d96b18b`. Clase `anade` = botón azul de «Añadir …».

**En curso:** nada.

**Siguiente paso exacto:** ninguno; esperar la próxima petición.

**Pendiente de Raúl:** en febrero, revisar los presupuestos Regalo Navidad y Colchón Nómina (se repiten cada mes); confirmar si domicilian IBI y basuras.

**Publicar:** `tools/gen_calc.py` y `tools/build_index.py` → pruebas → subir la caché en `sw.js` → push y comprobar con `git ls-remote` → pegar los dos archivos en el editor → versión nueva → `revisarWidget`.

**Trampas**
- `paula/` se genera con `tools/build_paula.py`: es otra app, con otra hoja. No publicarla al tocar solo la de Raúl; al volver a generarla, pasar `test/paula_test.js` con sus datos.
- Toda función nueva que llame la app va en `apiFunciones_`; todo botón nuevo, en el selector del listener.
- Las pruebas necesitan una copia de las hojas en JSON (fuera del repositorio).
- `efectosMov_` (servidor), `efectosEn` y `saldosDe…` (app) repiten las mismas reglas de saldos: cambiar las tres.
