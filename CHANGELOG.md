# Registro de cambios

Los cambios de cada versión del sistema de conciliación, de la más nueva a la más antigua.

## Cómo se numeran las versiones

Cada versión tiene la forma **MAYOR.MENOR.PARCHE** ([versionado semántico](https://semver.org/lang/es/)):

- **PARCHE** (0.2.0 → 0.2.1): corrige errores sin cambiar cómo se usa el sistema.
- **MENOR** (0.2.x → 0.3.0): agrega funciones nuevas sin romper las anteriores.
- **MAYOR** (0.x → 1.0.0): cambios que obligan a actualizar otras partes a la vez, como la API o el paquete Oracle. La 1.0.0 será la primera versión en producción.

La versión se escribe solo en `package.json`. Para publicar una:

1. Anota los cambios abajo, bajo un título con la nueva versión y la fecha.
2. Con todo en commit, ejecuta `npm version patch`, `npm version minor` o `npm version major`. Eso sube el número, crea el commit y la etiqueta `vX.Y.Z` en git.
3. Compila con `npm run build`.

En el login, debajo de la versión, aparece el **build**: cantidad de commits, identificador del commit y fecha de compilación (por ejemplo `Build 12 · a1b2c3d · 17/12/2026`). Si el identificador lleva **+**, se compiló con cambios sin commit; eso no debería verse en producción.

## [Sin publicar]

### Nuevo

- Pestaña **RV Indicadores**: recargas virtuales por semana y por día, repartidas entre RV-COSAC y RV-CC, con el detalle de Plin y Yape y el porcentaje de cada grupo sobre el monto total. Es solo de consulta: no lleva abonos. Con **Descargar Excel** se bajan las semanas mostradas, en una hoja por semana y otra por día. RV-COSAC va en gris y RV-CC en rojo; Plin y Yape llevan el color de su marca. La tabla por semana incluye el **clearing** en la última columna.
- Pestaña **Tendencias**: gráficos por semana de todo el año: la venta por área, Yape y Plin, y el clearing. Las semanas incompletas o sin datos salen marcadas.
- Después de iniciar sesión se elige el sistema: **Abonos Corredores Complementarios** abre las pestañas de siempre; **Abonos COSAC** muestra una página en construcción. Para volver a la selección está **Cambiar de sistema** en el menú del usuario.

### Cambios

- La columna DEL / AL de las tablas muestra las dos fechas en una sola línea.
- Las pestañas del menú ya no llevan el ícono de estado; el estado de cada semana sigue en las tablas.
- Las pestañas del menú están separadas por una línea y la que está abierta tiene fondo celeste.
- En **Red de Recargas** y **Recargas Virtuales**, cada operador y cada banco lleva un tono suave del color de su marca en el encabezado de las tablas.
- En **Venta de Recargas OB**, los colores de CTGA, CJMF y CPAB son más suaves, como en las demás tablas.
- El cuadro de venta, abonos y diferencia es más pequeño, está centrado y ya no lleva el mensaje bajo la diferencia.
- Las semanas se numeran como en el negocio: la SEM 1 empieza el primer lunes del año (en 2026, del 05/01 al 11/01). Antes se usaba la semana ISO, con lo que en 2026 cada semana tenía un número más. Los días del 01/01 al 04/01/2026 son la SEM 52 de 2025.
- Los abonos ya subidos conservan sus fechas y cambian de número: lo que se cargó como "Semana 48" (abonos del 24/11 al 27/11) ahora es la SEM 47. Los archivos nuevos deben usar la numeración nueva.
- Las instrucciones de las plantillas de abonos explican la numeración.

### Correcciones

- Recargas Virtuales: las cantidades TAP y NO TAP de cada banco salían iguales, porque se contaban todas las operaciones del banco. Los montos estaban bien.
- Las semanas que todavía no tienen ventas muestran "No hay información" en lugar de un aviso de error.

## [0.2.0] - 2026-12-17

### Nuevo

- Descarga en Excel de los abonos subidos de una semana, con el mismo formato que el archivo original. El enlace está junto al monto de abonos.
- Cada semana de la tabla muestra su estado: cuadra, falta abonar, se abonó de más, sin abonos subidos o semana en curso.
- En el Resumen se indica qué pestaña tiene faltantes o abonos sin subir, con un enlace para ir directamente a ella.
- Botón **Semana actual** para volver a la semana en curso.
- Al abrir el detalle de una semana, la página se desplaza hasta él.
- Mientras carga por primera vez se muestra la forma de la página en lugar de un espacio en blanco.
- El nombre de la pestaña del navegador indica la vista abierta.
- En el login se ve la versión y el número de build.

### Cambios

- Todas las fechas muestran el día de la semana (por ejemplo, Lun 12/10/2026).
- Los montos totales llevan el símbolo S/.
- La diferencia es abonos menos venta del sistema: es positiva cuando se abonó de más y negativa cuando falta abonar.
- Los indicadores de venta, abonos y diferencia muestran la semana buscada o la que se elija en la tabla, y ahora ocupan una franja compacta.
- Se quitaron las columnas de abonos y diferencia de las tablas.
- La búsqueda de semana está en un menú desplegable en la barra superior.
- La navegación ocupa una sola barra, y el cierre de sesión está en el menú del usuario.
- El contenido tiene márgenes laterales y las tablas anchas se ajustan a la pantalla sin desplazamiento horizontal desde 1280 px.
- Nuevo diseño del login: panel de marca a la izquierda y formulario a la derecha, con opción para ver la contraseña.
- Los errores de conexión se muestran en un solo aviso, con un mensaje claro y un botón para reintentar.

## [0.1.0] - 2026-12-16

### Nuevo

- Tablas semanales de venta del sistema para Red de Recargas, Recargas Virtuales y Venta de Recargas OB, más el Resumen.
- Carga de abonos desde archivos Excel, con historial de cargas y anulación.
- Conexión con la API de conciliación.
