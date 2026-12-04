<?php
declare(strict_types=1);

// POST /api/login.php  { "email", "password" }
require_once __DIR__ . '/helpers.php';
exigirPost();

$d        = leerJson();
$email    = strtolower(trim((string) ($d['email'] ?? '')));
$password = (string) ($d['password'] ?? '');

if ($email === '' || $password === '') {
    responder(400, false, 'Correo y contraseña son obligatorios.');
}

try {
    $u = Auth::autenticar($conexion, $email, $password);
    if (!$u) {
        responder(401, false, 'Credenciales incorrectas.');
    }

    $cliente = Auth::iniciarSesion($u);
    responder(200, true, 'Autenticación satisfactoria.', [
        'usuario' => $cliente,
    ]);
} catch (Throwable $e) {
    Response::interno($e, 'login');
}
