<?php
/** Validación de servidor para socios (nunca confiar en el cliente). */
final class SocioValidador
{
    public const ESTADOS    = ['Activo', 'Pendiente', 'Vencido'];
    public const MEMBRESIAS = ['m1', 'm2', 'm3'];

    /** Fecha estricta Y-m-d (rechaza 2026-02-31). */
    public static function fechaValida(string $f): bool
    {
        $dt = DateTime::createFromFormat('!Y-m-d', $f);
        return $dt !== false && $dt->format('Y-m-d') === $f;
    }

    private static function texto(array $d, string $k): string
    {
        return (isset($d[$k]) && is_scalar($d[$k])) ? trim((string) $d[$k]) : '';
    }

    private static function numero(array $d, string $k, float $min, float $max, string $etq, array &$errores, array &$out, bool $parcial): void
    {
        if ($parcial && !array_key_exists($k, $d)) {
            return;
        }
        $raw = $d[$k] ?? null;
        if ($raw === null || (is_string($raw) && trim($raw) === '')) {
            $out[$k] = null;
            return;
        }
        if (!is_numeric($raw) || (float) $raw < $min || (float) $raw > $max) {
            $errores[] = "$etq debe estar entre $min y $max.";
            return;
        }
        $out[$k] = (float) $raw;
    }

    /**
     * @param bool $parcial true en actualizaciones: solo valida los campos presentes.
     * @return array<string,mixed> datos saneados (claves = columnas de `socios`)
     * @throws InvalidArgumentException con todos los errores concatenados
     */
    public static function validar(array $d, bool $parcial = false): array
    {
        $out = [];
        $errores = [];
        $tiene = static fn (string $k): bool => array_key_exists($k, $d);

        if (!$parcial || $tiene('nombre_completo')) {
            $v = self::texto($d, 'nombre_completo');
            if ($v === '' || mb_strlen($v) > 150 || !preg_match('/^[\p{L}\s\'\-]+$/u', $v)) {
                $errores[] = 'Nombre inválido (solo letras y espacios, máx. 150).';
            } else {
                $out['nombre_completo'] = preg_replace('/\s+/', ' ', $v);
            }
        }

        if (!$parcial || $tiene('telefono')) {
            $v = self::texto($d, 'telefono');
            if (!preg_match('/^[0-9]{10}$/', $v)) {
                $errores[] = 'El teléfono debe tener exactamente 10 dígitos.';
            } else {
                $out['telefono'] = $v;
            }
        }

        if (!$parcial || $tiene('email')) {
            $v = strtolower(self::texto($d, 'email'));
            if (!filter_var($v, FILTER_VALIDATE_EMAIL) || strlen($v) > 150) {
                $errores[] = 'Correo electrónico inválido.';
            } else {
                $out['email'] = $v;
            }
        }

        if (!$parcial || $tiene('membresia')) {
            $v = self::texto($d, 'membresia') ?: 'm1';
            if (!in_array($v, self::MEMBRESIAS, true)) {
                $errores[] = 'Membresía no válida.';
            } else {
                $out['membresia'] = $v;
            }
        }

        if (!$parcial || $tiene('fecha_ingreso')) {
            $v = self::texto($d, 'fecha_ingreso') ?: date('Y-m-d');
            if (!self::fechaValida($v)) {
                $errores[] = 'Fecha de ingreso inválida (formato AAAA-MM-DD).';
            } else {
                $out['fecha_ingreso'] = $v;
            }
        }

        if (!$parcial || $tiene('estado')) {
            $v = self::texto($d, 'estado') ?: 'Pendiente';
            if (!in_array($v, self::ESTADOS, true)) {
                $errores[] = 'Estado no válido (Activo, Pendiente o Vencido).';
            } else {
                $out['estado'] = $v;
            }
        }

        self::numero($d, 'peso',     1,  500, 'El peso (kg)',        $errores, $out, $parcial);
        self::numero($d, 'estatura', 50, 260, 'La estatura (cm)',    $errores, $out, $parcial);
        self::numero($d, 'grasa',    0,  100, 'El % de grasa',       $errores, $out, $parcial);
        self::numero($d, 'musculo',  0,  100, 'El % de masa muscular', $errores, $out, $parcial);

        if (!$parcial || $tiene('antecedentes')) {
            $v = self::texto($d, 'antecedentes');
            if (mb_strlen($v) > 1000) {
                $errores[] = 'Los antecedentes no pueden superar 1000 caracteres.';
            } else {
                $out['antecedentes'] = $v;
            }
        }

        if ($errores) {
            throw new InvalidArgumentException(implode(' ', $errores));
        }
        return $out;
    }
}
