<?php
declare(strict_types=1);

require_once __DIR__ . '/../conexion.php';
require_once __DIR__ . '/core/Response.php';
require_once __DIR__ . '/core/Auth.php';

$usuario = Auth::requerirSesion();
$metodo  = $_SERVER['REQUEST_METHOD'];
$id      = isset($_GET['id']) ? (int) $_GET['id'] : null;
$body    = json_decode(file_get_contents('php://input'), true) ?? [];

$rolActual = $usuario['rol'] instanceof Rol
    ? $usuario['rol']->value
    : strtolower((string) ($usuario['rol'] ?? ''));

switch ($metodo) {
    case 'GET':
        $sql    = 'SELECT p.*, s.nombre_completo FROM pagos p JOIN socios s ON s.id_socio = p.socio_id';
        $params = [];
        $tipos  = '';

        if ($rolActual === 'socio') {
            if (empty($usuario['id_socio'])) {
                Response::error('Tu cuenta de socio no está vinculada a un perfil.', 403);
            }
            $sql     .= ' WHERE p.socio_id = ?';
            $params[] = (int) $usuario['id_socio'];
            $tipos    = 'i';
        } elseif (!empty($_GET['socio_id'])) {
            $sql     .= ' WHERE p.socio_id = ?';
            $params[] = (int) $_GET['socio_id'];
            $tipos    = 'i';
        }

        $sql .= ' ORDER BY p.id DESC';
        $stmt = mysqli_prepare($conexion, $sql);
        if (!$stmt) {
            Response::error('Error al preparar consulta de pagos.', 500);
        }
        if ($params) {
            mysqli_stmt_bind_param($stmt, $tipos, ...$params);
        }
        mysqli_stmt_execute($stmt);
        Response::exito(mysqli_stmt_get_result($stmt)->fetch_all(MYSQLI_ASSOC));
        break;

    case 'POST':
        if (!in_array($rolActual, ['admin', 'recepcion'], true)) {
            Response::error('No tienes permiso para realizar esta acción.', 403);
        }

        $socioId    = (int) ($body['socio_id'] ?? 0);
        $monto      = (int) ($body['monto'] ?? 0);
        $metodoPago = trim((string) ($body['metodo'] ?? ''));
        $fecha      = trim((string) ($body['fecha_pago'] ?? date('Y-m-d')));

        if ($socioId <= 0 || $monto <= 0 || $metodoPago === '') {
            Response::error('socio_id, monto (>0) y metodo son obligatorios.', 422);
        }

        mysqli_begin_transaction($conexion);
        try {
            $stmt = mysqli_prepare(
                $conexion,
                'INSERT INTO pagos (socio_id, monto, metodo, fecha_pago) VALUES (?, ?, ?, ?)'
            );
            if (!$stmt) {
                throw new Exception('Error al preparar inserción de pago.');
            }
            mysqli_stmt_bind_param($stmt, 'iiss', $socioId, $monto, $metodoPago, $fecha);
            mysqli_stmt_execute($stmt);
            $nuevoId = mysqli_insert_id($conexion);

            $stmt2 = mysqli_prepare($conexion, "UPDATE socios SET estado = 'Activo' WHERE id_socio = ?");
            if (!$stmt2) {
                throw new Exception('Error al preparar actualización de estado del socio.');
            }
            mysqli_stmt_bind_param($stmt2, 'i', $socioId);
            mysqli_stmt_execute($stmt2);

            if (mysqli_stmt_affected_rows($stmt2) === 0) {
                $check = mysqli_prepare($conexion, 'SELECT id_socio FROM socios WHERE id_socio = ? LIMIT 1');
                mysqli_stmt_bind_param($check, 'i', $socioId);
                mysqli_stmt_execute($check);
                if (mysqli_stmt_get_result($check)->num_rows === 0) {
                    throw new Exception('El socio indicado no existe.');
                }
            }

            mysqli_commit($conexion);
            Response::exito(['id' => $nuevoId], 'Pago registrado. Socio activado.', 201);
        } catch (Throwable $e) {
            mysqli_rollback($conexion);
            Response::error('No se pudo registrar el pago: ' . $e->getMessage(), 400);
        }
        break;

    case 'DELETE':
        if ($rolActual !== 'admin') {
            Response::error('No tienes permiso para realizar esta acción.', 403);
        }

        if (!$id) {
            Response::error('Falta ?id=', 422);
        }

        $stmt = mysqli_prepare($conexion, 'DELETE FROM pagos WHERE id = ?');
        if (!$stmt) {
            Response::error('Error al preparar anulación de pago.', 500);
        }
        mysqli_stmt_bind_param($stmt, 'i', $id);
        mysqli_stmt_execute($stmt);

        if (mysqli_stmt_affected_rows($stmt) === 0) {
            Response::error('Pago no encontrado.', 404);
        }

        Response::exito(null, 'Pago anulado.');
        break;

    default:
        Response::error('Método no soportado.', 405);
}
