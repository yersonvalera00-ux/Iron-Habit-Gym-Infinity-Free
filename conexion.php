<?php
// =============================================================
// CONEXIÓN A BASE DE DATOS — Iron Habit Gym (Consolidado)
// =============================================================

if (file_exists(__DIR__ . '/config.php')) {
    require_once __DIR__ . '/config.php';
}

if (!function_exists('env')) {
    function env(string $key, mixed $default = null): mixed
    {
        $val = $_ENV[$key] ?? getenv($key);
        return ($val !== false && $val !== null && $val !== '') ? $val : $default;
    }
}

$servidor   = env('DB_HOST', 'sql204.infinityfree.com');
$usuario    = env('DB_USER', env('DB_USERNAME', 'if0_43529717'));
$password   = env('DB_PASS', env('DB_PASSWORD', 'Yf001405Vs'));
$base_datos = env('DB_NAME', env('DB_DATABASE', 'if0_43529717_ironhabit'));

mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);

try {
    $conexion = mysqli_connect($servidor, $usuario, $password, $base_datos);
    mysqli_set_charset($conexion, 'utf8mb4');
} catch (Throwable $e) {
    http_response_code(500);
    header('Content-Type: application/json; charset=utf-8');
    $debug = filter_var(env('APP_DEBUG', false), FILTER_VALIDATE_BOOLEAN);
    echo json_encode([
        'exito'   => false,
        'datos'   => null,
        'mensaje' => $debug
            ? 'Conexión fallida: ' . $e->getMessage()
            : 'Error interno de conexión con la base de datos.'
    ], JSON_UNESCAPED_UNICODE);
    exit;
}
