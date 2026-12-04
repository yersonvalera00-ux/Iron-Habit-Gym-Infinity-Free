<?php
declare(strict_types=1);

/**
 * Formato de respuesta único para toda la API:
 * { "exito": bool, "datos": mixed, "mensaje": string }
 */
final class Response
{
    public static function json(array $payload, int $httpCode = 200): never
    {
        http_response_code($httpCode);
        header('Content-Type: application/json; charset=utf-8');
        header('X-Content-Type-Options: nosniff');
        echo json_encode($payload, JSON_UNESCAPED_UNICODE);
        exit;
    }

    public static function exito(mixed $datos = null, string $mensaje = 'OK', int $codigo = 200): never
    {
        self::json([
            'exito'   => true,
            'datos'   => $datos,
            'mensaje' => $mensaje,
        ], $codigo);
    }

    public static function error(string $mensaje, int $codigo = 400): never
    {
        self::json([
            'exito'   => false,
            'datos'   => null,
            'mensaje' => $mensaje,
        ], $codigo);
    }

    public static function interno(Throwable $e, string $contexto = 'api'): never
    {
        error_log("[IronHabit][$contexto] " . $e->getMessage());
        self::error('Error interno del servidor.', 500);
    }
}
