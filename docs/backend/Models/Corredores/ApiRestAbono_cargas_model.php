<?php

namespace App\Models\Corredores;

use App\Models\BaseModel;
use RuntimeException;

/**
 * Abonos subidos por XLS (Red de recargas, RV Bancos y Operadores de bus).
 * Llama a los SP de abonos de CONCILIACION.PKG_CONCILIACION_CC; todos terminan en un REF CURSOR.
 */
class ApiRestAbono_cargas_model extends BaseModel
{
    private const PKG = 'CONCILIACION.PKG_CONCILIACION_CC.';

    /** Tamaño máximo (en bytes) de cada bloque de filas enviado a SP_AGREGAR_DETALLE (límite VARCHAR2 en PL/SQL: 32767). */
    private const BLOQUE_MAX = 30000;

    // ---------------------------------------------------------------- Consultas

    /** Total de abonos por semana. $tipo = '' trae las tres pestañas (para el Resumen). */
    public function getAbonosSemanalByDate(string $tipo, string $fechaInicio, string $fechaFin): array
    {
        return $this->ejecutarSp('SP_GET_ABONOS_SEMANAL_BYDATE', [
            'ptipo'        => $tipo,
            'pfechainicio' => $fechaInicio,
            'pfechafin'    => $fechaFin,
        ]);
    }

    /** Abonos por semana y entidad (operador, retailer o banco). */
    public function getAbonosEntidadByDate(string $tipo, string $fechaInicio, string $fechaFin): array
    {
        return $this->ejecutarSp('SP_GET_ABONOS_ENTIDAD_BYDATE', [
            'ptipo'        => $tipo,
            'pfechainicio' => $fechaInicio,
            'pfechafin'    => $fechaFin,
        ]);
    }

    /** Resumen: una fila por semana con ABONOS_OB, ABONOS_RED, ABONOS_RVB (NULL = pestaña sin carga) y ABONOS_TOTAL. */
    public function getResumenAbonosByDate(string $fechaInicio, string $fechaFin): array
    {
        return $this->ejecutarSp('SP_GET_RES_ABONOS_BD', [
            'pfechainicio' => $fechaInicio,
            'pfechafin'    => $fechaFin,
        ]);
    }

    public function getHistorialCargas(string $tipo, string $fechaInicio, string $fechaFin): array
    {
        return $this->ejecutarSp('SP_GET_HISTORIAL_CARGAS', [
            'ptipo'        => $tipo,
            'pfechainicio' => $fechaInicio,
            'pfechafin'    => $fechaFin,
        ]);
    }

    /** Carga activa de una semana, o [] si la semana no tiene abonos. */
    public function getCargaActiva(string $tipo, int $anio, int $semana): array
    {
        return $this->ejecutarSp('SP_GET_CARGA_ACTIVA', [
            'ptipo'   => $tipo,
            'panio'   => $anio,
            'psemana' => $semana,
        ]);
    }

    /** Filas de la carga activa de una semana, en el orden del archivo; [] si la semana no tiene abonos. */
    public function getDetalleCarga(string $tipo, int $anio, int $semana): array
    {
        return $this->ejecutarSp('SP_GET_DETALLE_CARGA', [
            'ptipo'   => $tipo,
            'panio'   => $anio,
            'psemana' => $semana,
        ]);
    }

    // ---------------------------------------------------------------- Carga

    /**
     * Guarda un archivo completo: crea la carga PENDIENTE, agrega las filas por bloques y la activa.
     * Si algo falla después de crearla, la descarta y relanza el error (la semana conserva sus abonos anteriores).
     *
     * @param array $filas Filas ya validadas: entidad, fechaabono (DD/MM/YYYY), nrooperacion, importe, fila
     * @return array ID_CARGA, FILAS, MONTO_TOTAL, ID_CARGA_ANTERIOR
     */
    public function registrarCarga(string $tipo, int $anio, int $semana, string $nombreArchivo, string $hash, string $usuario, array $filas): array
    {
        $inicio = $this->ejecutarEscritura('SP_INICIAR_CARGA', [
            'ptipo'          => $tipo,
            'panio'          => $anio,
            'psemana'        => $semana,
            'pnombrearchivo' => $nombreArchivo,
            'phasharchivo'   => $hash,
            'pusuario'       => $usuario,
        ]);
        $idCarga = (int) $inicio['ID_CARGA'];

        try {
            foreach ($this->bloquesDeFilas($filas) as $bloque) {
                $this->ejecutarEscritura('SP_AGREGAR_DETALLE', [
                    'pidcarga' => $idCarga,
                    'pfilas'   => $bloque,
                ]);
            }

            return $this->ejecutarEscritura('SP_CERRAR_CARGA', ['pidcarga' => $idCarga]);
        } catch (\Throwable $e) {
            try {
                $this->ejecutarSp('SP_DESCARTAR_CARGA', ['pidcarga' => $idCarga]);
            } catch (\Throwable $ignorado) {
                // Si tampoco se puede descartar, SP_INICIAR_CARGA la limpiará al día siguiente
            }
            throw $e;
        }
    }

    public function anularCarga(int $idCarga, string $usuario, string $motivo): array
    {
        return $this->ejecutarEscritura('SP_ANULAR_CARGA', [
            'pidcarga' => $idCarga,
            'pusuario' => $usuario,
            'pmotivo'  => $motivo,
        ]);
    }

    // ---------------------------------------------------------------- Internos

    /**
     * Une las filas en bloques de texto para SP_AGREGAR_DETALLE:
     * una línea por fila, campos separados por '|': ENTIDAD|FECHA|NRO_OPERACION|IMPORTE|FILA
     */
    private function bloquesDeFilas(array $filas): array
    {
        $limpiar = static function ($v): string {
            return trim(str_replace(['|', "\r", "\n"], ' ', (string) $v));
        };

        $bloques = [];
        $actual  = '';
        foreach ($filas as $f) {
            $linea = implode('|', [
                $limpiar($f['entidad']),
                $limpiar($f['fechaabono']),
                $limpiar($f['nrooperacion'] ?? ''),
                number_format((float) $f['importe'], 2, '.', ''),
                (int) $f['fila'],
            ]);

            if ($actual !== '' && strlen($actual) + 1 + strlen($linea) > self::BLOQUE_MAX) {
                $bloques[] = $actual;
                $actual    = '';
            }
            $actual .= ($actual === '' ? '' : "\n") . $linea;
        }
        if ($actual !== '') {
            $bloques[] = $actual;
        }

        return $bloques;
    }

    /** Ejecuta un SP de escritura y devuelve su única fila; si no hay resultado, lanza el error de Oracle. */
    private function ejecutarEscritura(string $procedimiento, array $valores): array
    {
        $result = $this->ejecutarSp($procedimiento, $valores);
        if ($result === []) {
            throw new RuntimeException($this->ultimoErrorOracle());
        }

        return $result[0];
    }

    /**
     * Ejecuta PKG_CONCILIACION_CC.<procedimiento> con los valores en orden (todos como texto)
     * y un REF CURSOR de salida al final, igual que ejecutarSpPorRangoFecha() de ApiRestAbono_opebus_model.
     */
    private function ejecutarSp(string $procedimiento, array $valores): array
    {
        $params = [];
        foreach ($valores as $nombre => $valor) {
            $texto    = (string) $valor;
            $params[] = [
                'name'   => ':' . $nombre,
                'value'  => $texto,
                'type'   => SQLT_CHR,
                'length' => max(strlen($texto), 1),
            ];
        }
        $params[] = [
            'name'   => ':refcursor',
            'value'  => $this->new_cursor(),
            'type'   => OCI_B_CURSOR,
            'length' => -1,
        ];

        $result = $this->stored_procedure(self::PKG . $procedimiento, $params);

        return is_array($result) ? $result : [];
    }

    /** Mensaje del último error de Oracle (sentencia, cursor o conexión). */
    private function ultimoErrorOracle(): string
    {
        foreach ([$this->stmt_id ?? null, $this->curs_id ?? null, $this->conn_id ?? null] as $recurso) {
            if (is_resource($recurso)) {
                $error = @oci_error($recurso);
                if (is_array($error) && ! empty($error['message'])) {
                    return $error['message'];
                }
            }
        }

        return 'La base de datos no devolvió resultado.';
    }
}
