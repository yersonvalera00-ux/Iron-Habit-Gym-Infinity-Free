<?php
declare(strict_types=1);

/**
 * Roles canónicos del sistema. El valor (->value) es lo que se guarda en
 * usuarios.rol y en $_SESSION['rol'].
 */
enum Rol: string
{
    case Admin     = 'admin';
    case Recepcion = 'recepcion';
    case Socio     = 'socio';

    /** Alias de compatibilidad con nombres anteriores en BD o código */
    private const ALIAS = [
        'administrador' => 'admin',
        'recepcionista' => 'recepcion',
        'recepción'     => 'recepcion',
        'cliente'       => 'socio',
    ];

    /** Convierte texto a Rol; null si no es un rol válido. */
    public static function desdeTexto(?string $valor): ?self
    {
        if ($valor === null) {
            return null;
        }
        $v = strtolower(trim($valor));
        return self::tryFrom(self::ALIAS[$v] ?? $v);
    }

    /** Alias retrocompatible para código previo */
    public static function normalizar(?string $valor): ?self
    {
        return self::desdeTexto($valor);
    }

    public function etiqueta(): string
    {
        return match ($this) {
            self::Admin     => 'Administrador',
            self::Recepcion => 'Recepción',
            self::Socio     => 'Socio',
        };
    }

    public function esAdmin(): bool
    {
        return $this === self::Admin;
    }

    public function esPersonal(): bool
    {
        return $this !== self::Socio;
    }

    public function esUno(self ...$roles): bool
    {
        return in_array($this, $roles, true);
    }

    /** @return list<string> */
    public function permisos(): array
    {
        return match ($this) {
            self::Admin     => ['*'],
            self::Recepcion => [
                'socios.ver',
                'socios.crear',
                'socios.editar',
                'pagos.ver',
                'pagos.crear',
                'membresias.ver',
                'membresias.gestionar',
            ],
            self::Socio     => [
                'perfil.ver',
                'socios.ver_propio',
                'pagos.ver_propio',
                'pagos.ver_propios',
                'membresias.ver_propias',
                'rutinas.ver_propias',
            ],
        };
    }

    public function puede(string $permiso): bool
    {
        $p = $this->permisos();
        return in_array('*', $p, true) || in_array($permiso, $p, true);
    }
}
