# Conciliación de Recargas y Abonos de Corredores Complementarios

Compara, semana a semana, lo que el sistema registra como vendido en cada área de los corredores complementarios con lo que efectivamente se abonó, para ubicar diferencias.

## Áreas

**Área**:
Cada una de las fuentes de venta que se concilian por separado: **Red de Recargas**, **Recargas Virtuales** y **Venta de Recargas OB**. Cada área tiene su propia pestaña y sus propias **Cargas**.
_Avoid_: Tipo, módulo

**Red de Recargas**:
**Área** de las recargas vendidas en la red de comercios (Fullcarga, Niubiz, Cell Power, Tambo), cuyas **Entidades** son retailers.
_Avoid_: Red

**Recargas Virtuales**:
**Área** de las recargas vendidas por canales bancarios (tapeadas y no tapeadas), cuyas **Entidades** son bancos.
_Avoid_: RV Bancos, Recargas Virtuales (Bancos), RVB

**Venta de Recargas OB**:
**Área** de la venta de pasajes y recargas realizada por los operadores de bus, cuyas **Entidades** son los operadores.
_Avoid_: Operadores de Bus, Venta OB

**Resumen**:
Vista que reúne las tres **Áreas** y compara su **Venta del sistema** total con la suma de sus **Abonos**.

**Entidad**:
Quien vende y abona dentro de un **Área**: un operador, un retailer o un banco.
_Avoid_: Empresa, cliente

## RV Indicadores

**RV Indicadores**:
Vista de consulta que reparte todas las recargas virtuales entre **RV-COSAC** y **RV-CC**. No es un **Área**: no lleva **Abonos** ni **Cargas**.

**RV-CC**:
Recargas virtuales de los corredores complementarios: las tapeadas en ellos más las no tapeadas de su operación. Es la misma **Venta del sistema** del área **Recargas Virtuales**.

**RV-COSAC**:
Recargas virtuales del COSAC: las tapeadas en él más las no tapeadas de su operación.

**Yape / Plin**:
Billetera con que se pagó la recarga. Yape corresponde al BCP; Plin, a Interbank, BBVA y Scotiabank.

## Conciliación

**Semana**:
Periodo de lunes a domingo, identificado por su número de semana del año (SEM). Es la unidad en que se concilia: los **Abonos** se comparan por semana, no por día.
La SEM 1 empieza el primer lunes del año y cada semana pertenece al año de su lunes: la SEM 1 de 2026 va del 05/01 al 11/01, y del 01/01 al 04/01/2026 es la SEM 52 de 2025. No es la semana ISO. Un año tiene 52 o 53 semanas.
_Avoid_: Periodo, corte, semana ISO

**Semana en curso**:
La **Semana** que todavía no termina; su venta y sus **Abonos** son parciales, así que una **Diferencia** en ella no se considera un problema.

**Venta del sistema**:
Lo que el sistema registra como vendido por una **Entidad** o un **Área** en un día o una **Semana**.
_Avoid_: Venta, recaudo

**Abono**:
Importe que una **Entidad** depositó para cubrir la venta de una **Semana**. Puede pagarse después de que la semana termina.
_Avoid_: Pago, depósito

**Carga**:
Un archivo con los **Abonos** de una **Semana** y un **Área**, subido por un usuario. Por cada semana y área solo una carga está activa; las anteriores quedan como reemplazadas o anuladas.
_Avoid_: Subida, importación

**Diferencia**:
**Abonos** menos **Venta del sistema** de una **Semana**. Positiva: se abonó de más; negativa: falta abonar.
_Avoid_: Descuadre, saldo

**Cuadra**:
Una **Semana** cuadra cuando su **Diferencia** es de un céntimo o menos.

**Sin abonos**:
Estado de una **Semana** que aún no tiene una **Carga** activa en un **Área**; toda su **Venta del sistema** queda como **Diferencia**.
_Avoid_: Pendiente, vacío
