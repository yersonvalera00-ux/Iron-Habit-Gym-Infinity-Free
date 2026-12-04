<?php
declare(strict_types=1);

require_once __DIR__ . '/Response.php';
require_once __DIR__ . '/Rol.php';

/**
 * Autenticación, sesión PHP y control de acceso (RBAC).
 *
 * - Compatible con proxies HTTPS de InfinityFree/Cloudflare.
 * - Soporta tanto password_hash como columna heredada contrasena (migración transparente).
 * - Revalida rol, estado e id_socio contra MySQL en cada petición protegida.
 */
final class Auth
{
    public const PASSWORD_MIN = 8;

    public static function esHttps(): bool
    {
        if (!empty($_SERVER['HTTPS']) && strtolower((string) $_SERVER['HTTPS']) !== 'off') {
            return true;
        }
        if ((string) ($_SERVER['SERVER_PORT'] ?? '') === '443') {
            return true;
        }
        if (strtolower((string) ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '')) === 'https') {
            return true;
        }
        return str_contains((string) ($_SERVER['HTTP_CF_VISITOR'] ?? ''), '"https"');
    }

    /** Inicia la sesión PHP con cookie endurecida (idempotente). */
    public static function iniciarSesionPHP(): void
    {
        if (session_status() !== PHP_SESSION_NONE) {
            return;
        }
        session_set_cookie_params([
            'lifetime' => 0,
            'path'     => '/',
            'domain'   => '',
            'secure'   => self::esHttps(),
            'httponly' => true,
            'samesite' => 'Lax',
        ]);
        session_start();
    }

    /**
     * Abre la sesión autenticada y regenera el ID de sesión (anti session fixation).
     * Devuelve el arreglo seguro para el cliente.
     */
    public static function iniciarSesion(array $u): array
    {
        $rol = Rol::desdeTexto(isset($u['rol']) ? (string) $u['rol'] : null) ?? Rol::Socio;

        self::iniciarSesionPHP();
        session_regenerate_id(true);

        $idSocio = ($rol === Rol::Socio && !empty($u['id_socio'])) ? (int) $u['id_socio'] : null;

        $_SESSION = [];
        $_SESSION['usuario_id']     = (int) $u['id'];
        $_SESSION['usuario_nombre'] = (string) ($u['nombre'] ?? '');
        $_SESSION['usuario_email']  = (string) ($u['email'] ?? '');
        $_SESSION['rol']            = $rol->value;
        $_SESSION['usuario_rol']    = $rol->value; // compatibilidad
        $_SESSION['id_socio']       = $idSocio;
        $_SESSION['is_logged_in']   = true;

        if (!empty($u['avatar'])) {
            $_SESSION['avatar'] = (string) $u['avatar'];
        }

        $actual = [
            'id'       => (int) $u['id'],
            'nombre'   => (string) ($u['nombre'] ?? ''),
            'email'    => (string) ($u['email'] ?? ''),
            'rol'      => $rol,
            'id_socio' => $idSocio,
            'avatar'   => !empty($u['avatar']) ? (string) $u['avatar'] : null,
        ];

        $cliente = self::paraCliente($actual);
        $_SESSION['usuario']     = $cliente;
        $_SESSION['active_user'] = $cliente;

        return $cliente;
    }

    /** Alias retrocompatible para código previo */
    public static function guardarUsuarioEnSesion(array $u): array
    {
        return self::iniciarSesion($u);
    }

    public static function cerrarSesion(): void
    {
        self::iniciarSesionPHP();
        $_SESSION = [];
        if (ini_get('session.use_cookies')) {
            $p = session_get_cookie_params();
            setcookie(session_name(), '', [
                'expires'  => time() - 42000,
                'path'     => $p['path'],
                'domain'   => $p['domain'],
                'secure'   => $p['secure'],
                'httponly' => $p['httponly'],
                'samesite' => $p['samesite'] ?: 'Lax',
            ]);
        }
        session_destroy();
    }

    /** Usuario según la sesión PHP (sin tocar BD). null si no hay sesión válida. */
    public static function usuarioActual(): ?array
    {
        self::iniciarSesionPHP();
        if (empty($_SESSION['usuario_id'])) {
            return null;
        }
        $rolRaw = $_SESSION['rol'] ?? ($_SESSION['usuario_rol'] ?? null);
        $rol = Rol::desdeTexto(is_string($rolRaw) ? $rolRaw : null);
        if ($rol === null) {
            return null;
        }
        return [
            'id'       => (int) $_SESSION['usuario_id'],
            'nombre'   => (string) ($_SESSION['usuario_nombre'] ?? ''),
            'email'    => (string) ($_SESSION['usuario_email'] ?? ''),
            'rol'      => $rol,
            'id_socio' => !empty($_SESSION['id_socio']) ? (int) $_SESSION['id_socio'] : null,
            'avatar'   => !empty($_SESSION['avatar']) ? (string) $_SESSION['avatar'] : null,
        ];
    }

    /** Representación segura para el frontend (JSON). */
    public static function paraCliente(array $u): array
    {
        $rolObj = $u['rol'] instanceof Rol ? $u['rol'] : (Rol::desdeTexto((string) ($u['rol'] ?? '')) ?? Rol::Socio);
        $out = [
            'id'           => (int) $u['id'],
            'nombre'       => (string) ($u['nombre'] ?? ''),
            'email'        => (string) ($u['email'] ?? ''),
            'rol'          => $rolObj->value,
            'rol_etiqueta' => $rolObj->etiqueta(),
            'id_socio'     => !empty($u['id_socio']) ? (int) $u['id_socio'] : null,
            'permisos'     => $rolObj->permisos(),
        ];
        if (!empty($u['avatar'])) {
            $out['avatar'] = (string) $u['avatar'];
        }
        return $out;
    }

    /** 401 si no hay sesión válida o la cuenta fue desactivada / eliminada. */
    public static function requerirSesion(): array
    {
        $u = self::usuarioActual();
        if ($u === null) {
            Response::error('No autenticado. Inicia sesión primero.', 401);
        }
        return self::revalidar($u);
    }

    /** 401 sin sesión, 403 si el rol no está entre los permitidos. */
    public static function requerirRol(Rol|string ...$roles): array
    {
        $u = self::requerirSesion();
        $permitidos = array_map(
            static fn (Rol|string $r): ?Rol => $r instanceof Rol ? $r : Rol::desdeTexto($r),
            $roles
        );
        if (!in_array($u['rol'], $permitidos, true)) {
            Response::error('No tienes permiso para realizar esta acción.', 403);
        }
        return $u;
    }

    public static function requerirPermiso(string $permiso): array
    {
        $u = self::requerirSesion();
        self::exigirPermiso($u, $permiso);
        return $u;
    }

    public static function exigirPermiso(array $u, string $permiso): void
    {
        $rolObj = $u['rol'] instanceof Rol ? $u['rol'] : Rol::desdeTexto((string) $u['rol']);
        if (!$rolObj || !$rolObj->puede($permiso)) {
            Response::error('No tienes permiso para realizar esta acción.', 403);
        }
    }

    public static function puede(string $permiso): bool
    {
        $u = self::usuarioActual();
        return $u !== null && $u['rol']->puede($permiso);
    }

    /**
     * Verifica credenciales contra MySQL.
     * Soporta password_hash y migra automáticamente si solo existe contrasena.
     */
    public static function autenticar(mysqli $conexion, string $email, string $password): ?array
    {
        $email = strtolower(trim($email));
        $stmt = mysqli_prepare(
            $conexion,
            'SELECT id, nombre, email, password_hash, contrasena, avatar, rol, estado, id_socio FROM usuarios WHERE email = ? LIMIT 1'
        );
        mysqli_stmt_bind_param($stmt, 's', $email);
        mysqli_stmt_execute($stmt);
        $res = mysqli_stmt_get_result($stmt);
        $u = $res ? mysqli_fetch_assoc($res) : null;
        mysqli_stmt_close($stmt);

        $hashActual = '';
        if ($u) {
            $hashActual = trim((string) (!empty($u['password_hash']) ? $u['password_hash'] : ($u['contrasena'] ?? '')));
        }

        // Hash ficticio constante para igualar tiempos de respuesta
        $hashDummy = '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi';
        $valido = password_verify($password, $hashActual !== '' ? $hashActual : $hashDummy);

        if (!$u || !$valido || strtolower(trim((string) ($u['estado'] ?? ''))) !== 'activo') {
            return null;
        }

        // Si el usuario venía de columna legacy 'contrasena', migramos el hash a 'password_hash'
        if (empty($u['password_hash']) && $hashActual !== '') {
            $nuevoHash = password_needs_rehash($hashActual, PASSWORD_DEFAULT)
                ? password_hash($password, PASSWORD_DEFAULT)
                : $hashActual;
            $up = mysqli_prepare($conexion, 'UPDATE usuarios SET password_hash = ? WHERE id = ?');
            mysqli_stmt_bind_param($up, 'si', $nuevoHash, $u['id']);
            mysqli_stmt_execute($up);
            mysqli_stmt_close($up);
        }

        return $u;
    }

    /**
     * Registro público: siempre crea rol 'socio' y estado 'Activo'.
     * @throws InvalidArgumentException datos inválidos
     * @throws DomainException          correo duplicado
     */
    public static function registrar(
        mysqli $conexion,
        string $nombre,
        string $email,
        string $password,
        Rol $rol = Rol::Socio
    ): int {
        $nombre = trim($nombre);
        $email  = strtolower(trim($email));

        if ($nombre === '' || mb_strlen($nombre) > 150) {
            throw new InvalidArgumentException('Nombre obligatorio (máx. 150 caracteres).');
        }
        if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 150) {
            throw new InvalidArgumentException('Correo electrónico inválido.');
        }
        if (strlen($password) < self::PASSWORD_MIN) {
            throw new InvalidArgumentException('La contraseña debe tener al menos ' . self::PASSWORD_MIN . ' caracteres.');
        }

        $hash   = password_hash($password, PASSWORD_DEFAULT);
        $rolTxt = $rol->value;

        try {
            $stmt = mysqli_prepare(
                $conexion,
                "INSERT INTO usuarios (nombre, email, password_hash, rol, estado) VALUES (?, ?, ?, ?, 'Activo')"
            );
            mysqli_stmt_bind_param($stmt, 'ssss', $nombre, $email, $hash, $rolTxt);
            mysqli_stmt_execute($stmt);
            $nuevoId = (int) mysqli_insert_id($conexion);
            mysqli_stmt_close($stmt);
            return $nuevoId;
        } catch (mysqli_sql_exception $e) {
            if ((int) $e->getCode() === 1062) {
                throw new DomainException('Ese correo ya está registrado.');
            }
            throw $e;
        }
    }

    /** Relee nombre/rol/estado/id_socio de la BD en cada petición; invalida si ya no es válida. */
    private static function revalidar(array $u): array
    {
        $db = $GLOBALS['conexion'] ?? null;
        if (!($db instanceof mysqli)) {
            return $u;
        }
        $id = (int) $u['id'];
        $stmt = mysqli_prepare($db, 'SELECT nombre, email, rol, estado, id_socio, avatar FROM usuarios WHERE id = ? LIMIT 1');
        mysqli_stmt_bind_param($stmt, 'i', $id);
        mysqli_stmt_execute($stmt);
        $res = mysqli_stmt_get_result($stmt);
        $fila = $res ? mysqli_fetch_assoc($res) : null;
        mysqli_stmt_close($stmt);

        $rol = $fila ? Rol::desdeTexto((string) $fila['rol']) : null;
        if ($rol === null || strtolower(trim((string) ($fila['estado'] ?? ''))) !== 'activo') {
            self::cerrarSesion();
            Response::error('Sesión no válida. Inicia sesión nuevamente.', 401);
        }

        $u['nombre']   = (string) ($fila['nombre'] ?? $u['nombre']);
        $u['email']    = (string) ($fila['email'] ?? $u['email']);
        $u['rol']      = $rol;
        $u['id_socio'] = ($rol === Rol::Socio && !empty($fila['id_socio'])) ? (int) $fila['id_socio'] : null;
        $u['avatar']   = !empty($fila['avatar']) ? (string) $fila['avatar'] : null;

        $_SESSION['usuario_nombre'] = $u['nombre'];
        $_SESSION['usuario_email']  = $u['email'];
        $_SESSION['rol']            = $rol->value;
        $_SESSION['usuario_rol']    = $rol->value;
        $_SESSION['id_socio']       = $u['id_socio'];
        $_SESSION['avatar']         = $u['avatar'];

        return $u;
    }
}
