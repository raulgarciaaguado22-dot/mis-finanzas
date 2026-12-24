# Mis Finanzas · estado (24/12/2026)

Sin importes ni datos personales: este repositorio es público.

**Publicado:** app v67 (`sw.js`), servidor Apps Script versión 57. `Codigo.gs` igual en los dos sitios; el editor lleva el `App.html` de `74e55c5` (v65), que solo se usa si se abre /exec.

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

**Hecho (24/12): cuadros y temporalidades (v65)**
- Bloque «CUADROS» en `App.html` y `Codigo.gs` (`guardarCuadro`, `terminarCuadros`, `borrarCuadro`). Un cuadro terminado se ve atenuado hasta el 31/12 de su año, luego pasa a «Terminados otros años» y siempre queda en Año › Cuadros. Se puede reabrir.
- DEUDAS AHORRO: J «Terminado el», K «Reparto con otros» (`Paula=60;Luis=20`; vacía = columna D), L «Sacado el» (si está, su parte pendiente cuenta en «Te deben»; por eso HISTORICO no debe repetirla).
- PRESTAMOS: un préstamo por fila. Lo prestado y devuelto NO se guardan: salen de los movimientos con nota `Préstamo: <nombre>` y categoría «Préstamos 🤝» (bloque traspaso). D y E son solo lo de antes de la app.
- Los fijos (`piso`, `cuentas`, `hipoteca`, `coche`) guardan su fecha en AJUSTES `cuadros_terminados`.
- Intérprete: `enlazarPrestamos_` («le he prestado 200 a X», «X me ha devuelto 50»), `repartoDelTexto_` («a medias con X»), `enlazarDeudas_` vale para cualquier persona del reparto.
- Temporalidades: `rgDias(id)`/`rgHTML(id,R)`, guardadas en `localStorage` `rg_ahorro` y `rg_anual`. Ahorro recorta a los días exactos; Año usa meses de nómina completos. `flujoAhorro(a,b)` es la única cuenta de aportado, sacado, repuesto…
- Pruebas: `test/cuadros_test.js` y `test/cuadros_ui_test.py`. `build_paula.py` puesto al día; `paula/` sin regenerar.

**Hecho (24/12, noche): diseño claro, como Nido (v66-v67)**
- Solo aspecto: `Codigo.gs` y los cálculos no cambian. Dos bloques «DISEÑO CLARO» en `App.html` (CSS y JS), después de LIQUID GLASS; `build_paula.py` los quita.
- Inicio con fichas (`DN_F`, `DN_V`): anillo del ocio de la semana, dinero, ahorros, casa, patrimonio… Orden y fichas visibles en `localStorage` `dn_fichas`; fondo en `dn_amb`.
- `dnCabecera` sustituye la cabecera; `dnDespues` retoca la barra y `dnColumnas` reparte Presupuesto, Casa, Ahorro y Patrimonio en columnas (≥1100 px) moviendo las mismas tarjetas.
- iPhone: se cambia de pestaña deslizando (no sobre tablas ni gráficos) y el botón + va al lado de la barra.
- Entrada sobria, tipo app financiera: la línea del logo cruza la pantalla (`dnLinea`), por encima de `ladoAcceso` y `shellAcceso`. Raúl no quiere dibujos infantiles ahí (probó una hucha y la descartó).
- `gastosInicio` y `avisosInicio` salen de `vInicioPC` para usarse en las dos portadas.
- Prueba: `test/diseno_ui_test.py` (siete pantallas).

**En curso:** nada.

**Siguiente paso exacto:** ninguno; esperar la próxima petición.

**Pendiente de Raúl:** en febrero, revisar los presupuestos Regalo Navidad y Colchón Nómina (se repiten cada mes); confirmar si domicilian IBI y basuras.

**Publicar:** `tools/gen_calc.py` y `tools/build_index.py` → pruebas → subir la caché en `sw.js` → push y comprobar con `git ls-remote` → pegar los dos archivos en el editor → versión nueva → `revisarWidget`.

**Trampas**
- `paula/` se genera con `tools/build_paula.py`: es otra app, con otra hoja. No publicarla al tocar solo la de Raúl; al volver a generarla, pasar `test/paula_test.js` con sus datos.
- Toda función nueva que llame la app va en `apiFunciones_`; todo botón nuevo, en el selector del listener.
- Las pruebas necesitan una copia de las hojas en JSON (fuera del repositorio).
- `efectosMov_` (servidor), `efectosEn` y `saldosDe…` (app) repiten las mismas reglas de saldos: cambiar las tres.
