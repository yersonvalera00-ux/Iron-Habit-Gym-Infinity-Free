<?php
declare(strict_types=1);

// POST /api/registro.php  { "nombre", "email", "password" }
require_once __DIR__ . '/helpers.php';
exigirPost();

$d        = leerJson();
$nombre   = (string) ($d['nombre'] ?? '');
$email    = (string) ($d['email'] ?? '');
$password = (string) ($d['password'] ?? '');

try {
    $id = Auth::registrar($conexion, $nombre, $email, $password, Rol::Socio);
    $cliente = Auth::iniciarSesion([
        'id'       => $id,
        'nombre'   => trim($nombre),
        'email'    => strtolower(trim($email)),
        'rol'      => Rol::Socio->value,
        'id_socio' => null,
    ]);

    responder(201, true, 'Registro exitoso.', [
        'id'      => $id,
        'rol'     => Rol::Socio->value,
        'usuario' => $cliente,
    ]);
} catch (InvalidArgumentException $e) {
    responder(422, false, $e->getMessage());
} catch (DomainException $e) {
    responder(409, false, $e->getMessage());
} catch (Throwable $e) {
    Response::interno($e, 'registro');
}
