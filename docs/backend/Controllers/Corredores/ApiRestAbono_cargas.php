<?php

namespace App\Controllers\Corredores;

use App\Controllers\BaseController;
use App\Models\Corredores\ApiRestAbono_cargas_model;
use CodeIgniter\HTTP\ResponseInterface;
use DateTime;
use Throwable;

/**
 * Abonos subidos por XLS. Mismo contrato que ApiRestAbono_opebus: POST con JSON
 * y respuesta { estado, msj, result }.
 *
 * estado:  1 ok | 0 sin registros | -1 campo vacío | -2 campo faltante o JSON inválido
 *         -3 método no permitido | -4 valor inválido | -5 error interno
 *         -6 regla de negocio (mensaje de Oracle ORA-20xxx, apto para mostrar al usuario)
 */
class ApiRestAbono_cargas extends BaseController
{
    private const TIPOS      = ['RED', 'RVB', 'OB'];
    private const MAX_FILAS  = 5000;

    protected ApiRestAbono_cargas_model $apiModel;

    public function __construct()
    {
        $this->apiModel = new ApiRestAbono_cargas_model();
    }

    // ---------------------------------------------------------------- Consultas

    /** { tipo ('' = las tres), fechainicio, fechafin } -> total de abonos por semana */
    public function getAbonosSemanalByDate(): ResponseInterface
    {
        return $this->procesarConsultaPorTipoYFecha('getAbonosSemanalByDate');
    }

    /** { tipo ('' = las tres), fechainicio, fechafin } -> abonos por semana y entidad */
    public function getAbonosEntidadByDate(): ResponseInterface
    {
        return $this->procesarConsultaPorTipoYFecha('getAbonosEntidadByDate');
    }

    /** { fechainicio, fechafin } -> Resumen: abonos por semana, una columna por pestaña */
    public function getResumenAbonosByDate(): ResponseInterface
    {
        return $this->procesarConsultaPorTipoYFecha('getResumenAbonosByDate', false);
    }

    /** { tipo ('' = las tres), fechainicio, fechafin } -> cargas de las semanas del rango */
    public function getHistorialCargas(): ResponseInterface
    {
        return $this->procesarConsultaPorTipoYFecha('getHistorialCargas');
    }

    /** { tipo, anio, semana } -> carga activa de la semana (para el aviso de reemplazo) */
    public function getCargaActiva(): ResponseInterface
    {
        $data = $this->leerJson(['tipo', 'anio', 'semana']);
        if ($data instanceof ResponseInterface) {
            return $data;
        }

        $error = $this->validarTipo($data['tipo'], false) ?? $this->validarSemana($data['anio'], $data['semana']);
        if ($error !== null) {
            return $error;
        }

        return $this->ejecutar('getCargaActiva', $data, function () use ($data) {
            return $this->apiModel->getCargaActiva(strtoupper(trim($data['tipo'])), (int) $data['anio'], (int) $data['semana']);
        });
    }

    /** { tipo, anio, semana } -> filas de la carga activa de la semana (descarga del Excel de abonos) */
    public function getDetalleCarga(): ResponseInterface
    {
        $data = $this->leerJson(['tipo', 'anio', 'semana']);
        if ($data instanceof ResponseInterface) {
            return $data;
        }

        $error = $this->validarTipo($data['tipo'], false) ?? $this->validarSemana($data['anio'], $data['semana']);
        if ($error !== null) {
            return $error;
        }

        return $this->ejecutar('getDetalleCarga', $data, function () use ($data) {
            return $this->apiModel->getDetalleCarga(strtoupper(trim($data['tipo'])), (int) $data['anio'], (int) $data['semana']);
        });
    }

    // ---------------------------------------------------------------- Carga

    /**
     * {
     *   tipo, anio, semana, nombrearchivo, hash (SHA-256 hex), usuario,
     *   filas: [ { entidad, fechaabono (DD/MM/YYYY), nrooperacion, importe, fila } ]
     * }
     */
    public function registrarCarga(): ResponseInterface
    {
        $data = $this->leerJson(['tipo', 'anio', 'semana', 'nombrearchivo', 'hash', 'usuario', 'filas']);
        if ($data instanceof ResponseInterface) {
            return $data;
        }

        $error = $this->validarTipo($data['tipo'], false)
            ?? $this->validarSemana($data['anio'], $data['semana'])
            ?? $this->validarTexto($data['nombrearchivo'], 'Nombre de archivo', 255)
            ?? $this->validarTexto($data['usuario'], 'Usuario', 100);
        if ($error !== null) {
            return $error;
        }

        if (! preg_match('/^[0-9a-f]{64}$/i', (string) $data['hash'])) {
            return $this->respuesta(-4, 'Hash de archivo inválido');
        }

        $filas = $data['filas'];
        if (! is_array($filas) || $filas === []) {
            return $this->respuesta(-1, 'El archivo no tiene filas de abonos');
        }
        if (count($filas) > self::MAX_FILAS) {
            return $this->respuesta(-4, 'El archivo supera el máximo de ' . self::MAX_FILAS . ' filas');
        }
        foreach ($filas as $i => $fila) {
            $error = $this->validarFila($fila, $i);
            if ($error !== null) {
                return $error;
            }
        }

        return $this->ejecutar('registrarCarga', [
            'tipo'          => $data['tipo'],
            'anio'          => $data['anio'],
            'semana'        => $data['semana'],
            'nombrearchivo' => $data['nombrearchivo'],
            'usuario'       => $data['usuario'],
            'filas'         => count($filas),
        ], function () use ($data, $filas) {
            return [$this->apiModel->registrarCarga(
                strtoupper(trim($data['tipo'])),
                (int) $data['anio'],
                (int) $data['semana'],
                trim($data['nombrearchivo']),
                strtolower($data['hash']),
                trim($data['usuario']),
                $filas
            )];
        });
    }

    /** { idcarga, usuario, motivo } */
    public function anularCarga(): ResponseInterface
    {
        $data = $this->leerJson(['idcarga', 'usuario', 'motivo']);
        if ($data instanceof ResponseInterface) {
            return $data;
        }

        if (! ctype_digit((string) $data['idcarga'])) {
            return $this->respuesta(-4, 'Id de carga inválido');
        }
        $error = $this->validarTexto($data['usuario'], 'Usuario', 100)
            ?? $this->validarTexto($data['motivo'], 'Motivo', 500);
        if ($error !== null) {
            return $error;
        }

        return $this->ejecutar('anularCarga', $data, function () use ($data) {
            return [$this->apiModel->anularCarga((int) $data['idcarga'], trim($data['usuario']), trim($data['motivo']))];
        });
    }

    // ---------------------------------------------------------------- Internos

    /** Con $conTipo = false el SP solo recibe el rango de fechas (no se pide el campo tipo). */
    private function procesarConsultaPorTipoYFecha(string $metodoModelo, bool $conTipo = true): ResponseInterface
    {
        $data = $this->leerJson($conTipo ? ['tipo', 'fechainicio', 'fechafin'] : ['fechainicio', 'fechafin']);
        if ($data instanceof ResponseInterface) {
            return $data;
        }

        $error = $conTipo ? $this->validarTipo($data['tipo'], true) : null;
        if ($error !== null) {
            return $error;
        }

        $fechaInicio = trim((string) $data['fechainicio']);
        $fechaFin    = trim((string) $data['fechafin']);
        $dtInicio    = $this->crearFecha($fechaInicio);
        $dtFin       = $this->crearFecha($fechaFin);

        if ($dtInicio === null || $dtFin === null) {
            return $this->respuesta(-4, 'Formato de fecha inválido. Se requiere DD/MM/YYYY');
        }
        if ($dtInicio > $dtFin) {
            return $this->respuesta(-4, 'La fecha de inicio no puede ser mayor a la fecha fin');
        }

        if (! $conTipo) {
            return $this->ejecutar($metodoModelo, $data, function () use ($metodoModelo, $fechaInicio, $fechaFin) {
                return $this->apiModel->{$metodoModelo}($fechaInicio, $fechaFin);
            });
        }

        $tipo = strtoupper(trim((string) $data['tipo']));

        return $this->ejecutar($metodoModelo, $data, function () use ($metodoModelo, $tipo, $fechaInicio, $fechaFin) {
            return $this->apiModel->{$metodoModelo}($tipo, $fechaInicio, $fechaFin);
        });
    }

    /**
     * Ejecuta la llamada al modelo y arma la respuesta. Los errores ORA-20xxx son reglas de
     * negocio y su mensaje se devuelve al usuario; el resto se registra y se oculta.
     */
    private function ejecutar(string $metodo, array $log, callable $llamada): ResponseInterface
    {
        try {
            $result = $llamada();

            write_log_movil('OK', "CONCILIACION - {$metodo}: " . json_encode($log));

            return empty($result)
                ? $this->respuesta(0, 'No se encontraron registros')
                : $this->respuesta(1, 'Consulta exitosa', $result);
        } catch (Throwable $e) {
            if (preg_match('/ORA-20\d{3}:\s*([^\n]+)/', $e->getMessage(), $m)) {
                write_log_movil('ERROR', "CONCILIACION - {$metodo}: " . trim($m[1]));

                return $this->respuesta(-6, trim($m[1]));
            }

            log_message('error', "[ApiRestAbono_cargas::{$metodo}] " . $e->getMessage());
            write_log_movil('ERROR', "CONCILIACION - {$metodo}: " . $e->getMessage());

            return $this->response
                ->setStatusCode(ResponseInterface::HTTP_INTERNAL_SERVER_ERROR)
                ->setJSON(['estado' => -5, 'msj' => 'Error interno al procesar la solicitud', 'result' => []]);
        }
    }

    /** Lee el JSON del POST; devuelve el arreglo o la respuesta de error si falta algo. */
    private function leerJson(array $campos)
    {
        if (! $this->request->is('post')) {
            return $this->response
                ->setStatusCode(ResponseInterface::HTTP_METHOD_NOT_ALLOWED)
                ->setJSON(['estado' => -3, 'msj' => 'Método HTTP no permitido', 'result' => []]);
        }

        $data = $this->request->getJSON(true);
        if (! is_array($data)) {
            return $this->respuesta(-2, 'Campo faltante o JSON inválido');
        }
        foreach ($campos as $campo) {
            if (! array_key_exists($campo, $data)) {
                return $this->respuesta(-2, "Campo faltante: {$campo}");
            }
        }

        return $data;
    }

    private function validarTipo($tipo, bool $permitirTodos): ?ResponseInterface
    {
        $tipo = strtoupper(trim((string) $tipo));
        if ($tipo === '' && $permitirTodos) {
            return null;
        }

        return in_array($tipo, self::TIPOS, true) ? null : $this->respuesta(-4, 'Tipo de abono inválido (RED, RVB u OB)');
    }

    private function validarSemana($anio, $semana): ?ResponseInterface
    {
        if (! ctype_digit((string) $anio) || (int) $anio < 2020 || (int) $anio > 2100) {
            return $this->respuesta(-4, 'Año inválido');
        }
        if (! ctype_digit((string) $semana) || (int) $semana < 1 || (int) $semana > 53) {
            return $this->respuesta(-4, 'Semana inválida (1 a 53)');
        }

        return null;
    }

    private function validarTexto($valor, string $nombre, int $max): ?ResponseInterface
    {
        $texto = trim((string) $valor);
        if ($texto === '') {
            return $this->respuesta(-1, "{$nombre} vacío");
        }

        return mb_strlen($texto) > $max ? $this->respuesta(-4, "{$nombre} supera {$max} caracteres") : null;
    }

    private function validarFila($fila, int $indice): ?ResponseInterface
    {
        $ref = is_array($fila) && isset($fila['fila']) ? 'Fila ' . $fila['fila'] : 'Fila ' . ($indice + 2);

        if (! is_array($fila) || ! isset($fila['entidad'], $fila['fechaabono'], $fila['importe'], $fila['fila'])) {
            return $this->respuesta(-2, "{$ref}: faltan campos (entidad, fechaabono, importe, fila)");
        }
        if (trim((string) $fila['entidad']) === '' || mb_strlen(trim((string) $fila['entidad'])) > 30) {
            return $this->respuesta(-4, "{$ref}: entidad inválida");
        }
        if ($this->crearFecha(trim((string) $fila['fechaabono'])) === null) {
            return $this->respuesta(-4, "{$ref}: fecha de abono inválida, se requiere DD/MM/YYYY");
        }
        if (! is_numeric($fila['importe']) || (float) $fila['importe'] <= 0) {
            return $this->respuesta(-4, "{$ref}: importe inválido");
        }
        if (mb_strlen(trim((string) ($fila['nrooperacion'] ?? ''))) > 50) {
            return $this->respuesta(-4, "{$ref}: número de operación supera 50 caracteres");
        }
        if (! ctype_digit((string) $fila['fila'])) {
            return $this->respuesta(-4, "{$ref}: número de fila inválido");
        }

        return null;
    }

    private function respuesta(int $estado, string $msj, array $result = []): ResponseInterface
    {
        return $this->response->setJSON(['estado' => $estado, 'msj' => $msj, 'result' => $result]);
    }

    /** Verifica que la cadena cumpla exactamente con DD/MM/YYYY y sea una fecha real. */
    private function crearFecha(string $fecha, string $formato = 'd/m/Y'): ?DateTime
    {
        $dt = DateTime::createFromFormat('!' . $formato, $fecha);

        return ($dt !== false && $dt->format($formato) === $fecha) ? $dt : null;
    }
}
