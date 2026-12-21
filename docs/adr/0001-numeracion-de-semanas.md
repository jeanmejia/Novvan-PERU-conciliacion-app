# Semanas numeradas desde el primer lunes del año, no ISO

La SEM 1 empieza el primer lunes del año y cada semana pertenece al año de su lunes. Así, la SEM 1 de 2026 va del 05/01 al 11/01 y del 01/01 al 04/01/2026 es la SEM 52 de 2025. Es la numeración que usa el negocio. Antes el sistema usaba la semana ISO, en la que la SEM 1 de 2026 empieza el 29/12/2025; en 2026 eso dejaba cada semana un número por encima del que usa el negocio.

La regla se calcula en dos lugares que deben coincidir: en la app (`semNumber`, `lunesSemana` y `anioSemana` en `src/lib/utils.ts`) y en Oracle (`F_SEMANA_CC`, `F_ANIO_SEMANA_CC` y `F_ABONO_LUNES` en `PKG_CONCILIACION_CC`). `PKG_AGG_CC` usa la función de Oracle para el campo SEMANA de las tablas de ventas. La app agrupa las ventas por fecha y no depende de ese campo.

## Decisión sobre las cargas ya guardadas

Se conservaron las fechas de cada carga y se cambió su número. La carga que venía como "Semana 48", con abonos del 24/11 al 27/11, sigue asociada al 23/11–29/11/2026, que ahora es la SEM 47. La otra opción era mantener el número 48 y mover la carga al 30/11–06/12, pero entonces esos abonos quedarían pagando ventas posteriores a su propia fecha. La fecha del abono es el dato real; el número de semana es solo una etiqueta.
