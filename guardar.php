<?php
declare(strict_types=1);

// =============================================================
// GUARDAR SOCIO — Iron Habit Gym (Formulario multipart/FormData)
// Solo admin y recepcion.
// =============================================================
require_once __DIR__ . '/conexion.php';
require_once __DIR__ . '/api/core/Response.php';
require_once __DIR__ . '/api/core/Auth.php';
require_once __DIR__ . '/api/core/SocioValidador.php';
require_once __DIR__ . '/api/core/SocioRepositorio.php';

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') {
    Response::error('Método no permitido.', 405);
}

Auth::requerirRol(Rol::Admin, Rol::Recepcion);

try {
    $datos = SocioValidador::validar([
        'nombre_completo' => $_POST['nombre_completo'] ?? '',
        'telefono'        => $_POST['telefono'] ?? '',
        'email'           => $_POST['email'] ?? '',
        'membresia'       => $_POST['membresia'] ?? '',
        'fecha_ingreso'   => $_POST['fecha'] ?? ($_POST['fecha_ingreso'] ?? ''),
        'estado'          => $_POST['estado'] ?? '',
        'peso'            => $_POST['peso'] ?? null,
        'estatura'        => $_POST['estatura'] ?? null,
        'grasa'           => $_POST['grasa'] ?? null,
        'musculo'         => $_POST['musculo'] ?? null,
        'antecedentes'    => $_POST['antecedentes'] ?? '',
    ]);

    $nuevoId = SocioRepositorio::crear($conexion, $datos);

    Response::json([
        'exito'   => true,
        'datos'   => ['id' => $nuevoId],
        'mensaje' => 'Socio registrado correctamente en la base de datos.',
        'id'      => $nuevoId,
    ], 201);
} catch (InvalidArgumentException $e) {
    Response::error($e->getMessage(), 422);
} catch (mysqli_sql_exception $e) {
    if ((int) $e->getCode() === 1062) {
        Response::error('Ya existe un socio registrado con ese correo electrónico.', 409);
    }
    Response::interno($e, 'guardar');
} catch (Throwable $e) {
    Response::interno($e, 'guardar');
}
