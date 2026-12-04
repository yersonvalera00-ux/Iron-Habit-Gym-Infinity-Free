<?php
declare(strict_types=1);

require_once __DIR__ . '/../conexion.php';
require_once __DIR__ . '/core/Response.php';
require_once __DIR__ . '/core/Auth.php';

function exigirPost(): void
{
    if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') {
        Response::error('Método no permitido.', 405);
    }
}

function leerJson(): array
{
    $raw = file_get_contents('php://input');
    if (!is_string($raw) || trim($raw) === '') {
        return [];
    }
    $data = json_decode($raw, true);
    return is_array($data) ? $data : [];
}

function responder(int $httpCode, bool $exito, string $mensaje, array $extra = []): never
{
    $payload = array_merge([
        'exito'   => $exito,
        'datos'   => $extra['usuario'] ?? ($extra ?: null),
        'mensaje' => $mensaje,
    ], $extra);

    Response::json($payload, $httpCode);
}
