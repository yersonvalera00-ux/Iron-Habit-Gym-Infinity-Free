<?php
declare(strict_types=1);

/**
 * SERVICIO: SOCIOS (requiere sesión + permisos RBAC)
 * GET    /api/socios.php              lista (?pagina=&limite=)   admin, recepcion | socio: solo el suyo
 * GET    /api/socios.php?id=5         un socio                   admin, recepcion | socio: ignora ?id y recibe el suyo
 * POST   /api/socios.php              crea                       admin, recepcion
 * PUT    /api/socios.php?id=5         actualiza                  admin, recepcion
 * DELETE /api/socios.php?id=5         elimina                    solo admin
 */
require_once __DIR__ . '/../conexion.php';
require_once __DIR__ . '/core/Response.php';
require_once __DIR__ . '/core/Auth.php';
require_once __DIR__ . '/core/SocioValidador.php';
require_once __DIR__ . '/core/SocioRepositorio.php';

$u = Auth::requerirSesion();

$metodo = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$id     = isset($_GET['id']) ? (int) $_GET['id'] : null;
$raw    = file_get_contents('php://input');
$body   = (is_string($raw) && $raw !== '') ? (json_decode($raw, true) ?? []) : [];
$body   = is_array($body) ? $body : [];

try {
    switch ($metodo) {
        case 'GET':
            if ($u['rol'] === Rol::Socio) {
                if (empty($u['id_socio'])) {
                    Response::error('Tu cuenta aún no está vinculada a un socio. Pide al administrador que la vincule.', 403);
                }
                $stmt = mysqli_prepare($conexion, 'SELECT * FROM socios WHERE id_socio = ? LIMIT 1');
                mysqli_stmt_bind_param($stmt, 'i', $u['id_socio']);
                mysqli_stmt_execute($stmt);
                $fila = mysqli_stmt_get_result($stmt)->fetch_assoc();
                mysqli_stmt_close($stmt);

                Response::exito([
                    'socios' => $fila ? [$fila] : [],
                    'total'  => $fila ? 1 : 0,
                    'pagina' => 1,
                    'limite' => 1,
                ]);
            }

            Auth::exigirPermiso($u, 'socios.ver');

            if ($id) {
                $stmt = mysqli_prepare($conexion, 'SELECT * FROM socios WHERE id_socio = ? LIMIT 1');
                mysqli_stmt_bind_param($stmt, 'i', $id);
                mysqli_stmt_execute($stmt);
                $socio = mysqli_stmt_get_result($stmt)->fetch_assoc();
                mysqli_stmt_close($stmt);

                if (!$socio) {
                    Response::error('Socio no encontrado.', 404);
                }
                Response::exito($socio);
            }

            $limite = min(max((int) ($_GET['limite'] ?? 50), 1), 100);
            $pagina = max((int) ($_GET['pagina'] ?? 1), 1);
            $offset = ($pagina - 1) * $limite;

            $stmt = mysqli_prepare($conexion, 'SELECT * FROM socios ORDER BY id_socio DESC LIMIT ? OFFSET ?');
            mysqli_stmt_bind_param($stmt, 'ii', $limite, $offset);
            mysqli_stmt_execute($stmt);
            $lista = mysqli_stmt_get_result($stmt)->fetch_all(MYSQLI_ASSOC);
            mysqli_stmt_close($stmt);

            $resTotal = mysqli_query($conexion, 'SELECT COUNT(*) AS t FROM socios');
            $total    = (int) (mysqli_fetch_assoc($resTotal)['t'] ?? 0);

            Response::exito([
                'socios' => $lista,
                'total'  => $total,
                'pagina' => $pagina,
                'limite' => $limite,
            ]);

        case 'POST':
            Auth::exigirPermiso($u, 'socios.crear');
            $datos   = SocioValidador::validar($body);
            $nuevoId = SocioRepositorio::crear($conexion, $datos);
            Response::json([
                'exito'   => true,
                'datos'   => ['id' => $nuevoId],
                'mensaje' => 'Socio registrado correctamente.',
                'id'      => $nuevoId,
            ], 201);

        case 'PUT':
            Auth::exigirPermiso($u, 'socios.editar');
            if (!$id) {
                Response::error('Falta ?id=', 422);
            }
            $datos = SocioValidador::validar($body, true);
            if (!$datos) {
                Response::error('No se enviaron campos para actualizar.', 422);
            }
            if (!SocioRepositorio::existe($conexion, $id)) {
                Response::error('Socio no encontrado.', 404);
            }
            SocioRepositorio::actualizar($conexion, $id, $datos);
            Response::exito(null, 'Socio actualizado correctamente.');

        case 'DELETE':
            Auth::requerirRol(Rol::Admin);
            if (!$id) {
                Response::error('Falta ?id=', 422);
            }
            mysqli_begin_transaction($conexion);
            try {
                $stmt = mysqli_prepare($conexion, 'UPDATE usuarios SET id_socio = NULL WHERE id_socio = ?');
                mysqli_stmt_bind_param($stmt, 'i', $id);
                mysqli_stmt_execute($stmt);
                mysqli_stmt_close($stmt);

                $stmt = mysqli_prepare($conexion, 'DELETE FROM socios WHERE id_socio = ?');
                mysqli_stmt_bind_param($stmt, 'i', $id);
                mysqli_stmt_execute($stmt);
                $borrados = mysqli_stmt_affected_rows($stmt);
                mysqli_stmt_close($stmt);

                mysqli_commit($conexion);
            } catch (mysqli_sql_exception $e) {
                mysqli_rollback($conexion);
                if ((int) $e->getCode() === 1451) {
                    Response::error('No se puede eliminar: el socio tiene pagos u otros registros asociados.', 409);
                }
                throw $e;
            }
            if ($borrados === 0) {
                Response::error('Socio no encontrado.', 404);
            }
            Response::exito(null, 'Socio eliminado correctamente.');

        default:
            Response::error('Método no soportado.', 405);
    }
} catch (InvalidArgumentException $e) {
    Response::error($e->getMessage(), 422);
} catch (mysqli_sql_exception $e) {
    if ((int) $e->getCode() === 1062) {
        Response::error('Ya existe un socio registrado con ese correo electrónico.', 409);
    }
    Response::interno($e, 'socios');
} catch (Throwable $e) {
    Response::interno($e, 'socios');
}
