<?php
declare(strict_types=1);

// POST /api/registro.php  { "nombre", "email", "password" }
require_once __DIR__ . '/helpers.php';
exigirPost();

$d        = leerJson();
$nombre   = trim((string) ($d['nombre'] ?? ''));
$email    = strtolower(trim((string) ($d['email'] ?? '')));
$password = (string) ($d['password'] ?? '');

try {
    $conexion->begin_transaction();

    // 1. Registrar el usuario con la validación estándar de Auth
    $id = Auth::registrar($conexion, $nombre, $email, $password, Rol::Socio);

    // 2. Buscar si ya existe una ficha en socios con ese correo
    $idSocio = null;
    $stmtBuscar = $conexion->prepare(
        "SELECT id_socio FROM socios WHERE LOWER(TRIM(email)) = ? LIMIT 1"
    );
    if (!$stmtBuscar) {
        throw new RuntimeException('Error preparando consulta de socios: ' . $conexion->error);
    }
    $stmtBuscar->bind_param('s', $email);
    $stmtBuscar->execute();
    $filaSocio = $stmtBuscar->get_result()->fetch_assoc();
    $stmtBuscar->close();

    if ($filaSocio) {
        $idSocio = (int) $filaSocio['id_socio'];
    } else {
        // 3. Si no existe ficha en socios, crearla automáticamente en estado Pendiente
        $telefonoDefault  = 'Sin registrar';
        $membresiaDefault = 'Sin plan';
        $estadoDefault    = 'Pendiente';
        $fechaIngreso     = date('Y-m-d');

        $stmtCrear = $conexion->prepare(
            "INSERT INTO socios (nombre_completo, telefono, email, membresia, fecha_ingreso, estado)
             VALUES (?, ?, ?, ?, ?, ?)"
        );
        if (!$stmtCrear) {
            throw new RuntimeException('Error preparando inserción de socio: ' . $conexion->error);
        }
        $stmtCrear->bind_param(
            'ssssss',
            $nombre,
            $telefonoDefault,
            $email,
            $membresiaDefault,
            $fechaIngreso,
            $estadoDefault
        );
        $stmtCrear->execute();
        $idSocio = (int) $conexion->insert_id;
        $stmtCrear->close();
    }

    // 4. Vincular id_socio en la tabla usuarios
    $stmtVincular = $conexion->prepare(
        "UPDATE usuarios SET id_socio = ? WHERE id = ?"
    );
    if (!$stmtVincular) {
        throw new RuntimeException('Error preparando vinculación de usuario: ' . $conexion->error);
    }
    $stmtVincular->bind_param('ii', $idSocio, $id);
    $stmtVincular->execute();
    $stmtVincular->close();

    $conexion->commit();

    // 5. Iniciar sesión ya con el id_socio real asignado
    $cliente = Auth::iniciarSesion([
        'id'       => $id,
        'nombre'   => $nombre,
        'email'    => $email,
        'rol'      => Rol::Socio->value,
        'id_socio' => $idSocio,
    ]);

    responder(201, true, 'Registro exitoso.', [
        'id'      => $id,
        'rol'     => Rol::Socio->value,
        'usuario' => $cliente,
    ]);
} catch (InvalidArgumentException $e) {
    if ($conexion->errno === 0) {
        $conexion->rollback();
    }
    responder(422, false, $e->getMessage());
} catch (DomainException $e) {
    if ($conexion->errno === 0) {
        $conexion->rollback();
    }
    responder(409, false, $e->getMessage());
} catch (Throwable $e) {
    $conexion->rollback();
    Response::interno($e, 'registro');
}