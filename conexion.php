<?php
// =============================================================
// CONEXIÓN A BASE DE DATOS — Iron Habit Gym
// Archivo compartido por todos los scripts PHP del proyecto
// =============================================================

require_once __DIR__ . '/config.php';

$servidor   = env('DB_HOST', 'sql204.infinityfree.com');
$usuario    = env('DB_USER', env('DB_USERNAME', 'if0_43529717'));
$password   = env('DB_PASS', env('DB_PASSWORD', 'Yf001405Vs'));
$base_datos = env('DB_NAME', env('DB_DATABASE', 'if0_43529717_ironhabit'));

$conexion = @mysqli_connect($servidor, $usuario, $password, $base_datos);

if (!$conexion) {
    $debug = filter_var(env('APP_DEBUG', false), FILTER_VALIDATE_BOOLEAN);
    die(json_encode([
        "exito"   => false,
        "mensaje" => $debug
            ? "Conexión fallida: " . mysqli_connect_error()
            : "Error interno de conexión con la base de datos."
    ]));
}

// Aseguramos que los datos se lean y guarden en UTF-8
mysqli_set_charset($conexion, "utf8");