<?php
declare(strict_types=1);

/**
 * SERVICIO CENTRAL DE AUTENTICACIÓN — Iron Habit Gym
 * POST /api/auth.php?accion=registro  { nombre, email, password } -> rol 'socio' + inicia sesión
 * POST /api/auth.php?accion=login     { email, password }
 * POST /api/auth.php?accion=logout
 * GET  /api/auth.php?accion=me        -> usuario, rol, id_socio y permisos
 */
require_once __DIR__ . '/../conexion.php';
require_once __DIR__ . '/core/Response.php';
require_once __DIR__ . '/core/Auth.php';

$accion = $_GET['accion'] ?? '';
$metodo = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$raw    = file_get_contents('php://input');
$body   = (is_string($raw) && $raw !== '') ? (json_decode($raw, true) ?? []) : [];
$body   = is_array($body) ? $body : [];

try {
    switch ("$metodo:$accion") {
        case 'POST:registro':
            $nombre = (string) ($body['nombre'] ?? '');
            $email  = (string) ($body['email'] ?? '');
            $pass   = (string) ($body['password'] ?? '');

            $nuevoId = Auth::registrar($conexion, $nombre, $email, $pass, Rol::Socio);

            // Auto-login inmediato tras registrarse
            $cliente = Auth::iniciarSesion([
                'id'       => $nuevoId,
                'nombre'   => trim($nombre),
                'email'    => strtolower(trim($email)),
                'rol'      => Rol::Socio->value,
                'id_socio' => null,
            ]);

            Response::exito($cliente, 'Registro exitoso.', 201);

        case 'POST:login':
            $email = strtolower(trim((string) ($body['email'] ?? '')));
            $pass  = (string) ($body['password'] ?? '');

            if ($email === '' || $pass === '') {
                Response::error('Correo y contraseña son obligatorios.', 400);
            }

            $u = Auth::autenticar($conexion, $email, $pass);
            if (!$u) {
                Response::error('Credenciales incorrectas.', 401);
            }

            $cliente = Auth::iniciarSesion($u);
            Response::exito($cliente, 'Autenticación satisfactoria.');

        case 'POST:logout':
            Auth::cerrarSesion();
            Response::exito(null, 'Sesión cerrada.');

        case 'GET:me':
            $u = Auth::requerirSesion();
            Response::exito(Auth::paraCliente($u));

        default:
            Response::error('Ruta o método no soportado. Usa ?accion=registro|login|logout|me', 404);
    }
} catch (InvalidArgumentException $e) {
    Response::error($e->getMessage(), 422);
} catch (DomainException $e) {
    Response::error($e->getMessage(), 409);
} catch (Throwable $e) {
    Response::interno($e, 'auth');
}
