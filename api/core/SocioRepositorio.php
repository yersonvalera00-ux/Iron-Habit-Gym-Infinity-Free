<?php
/** Acceso a datos de `socios` (consultas preparadas; lanza mysqli_sql_exception ante fallos). */
final class SocioRepositorio
{
    private const NUMERICOS = ['peso', 'estatura', 'grasa', 'musculo'];

    /** @param array<string,mixed> $d salida completa de SocioValidador::validar($d) */
    public static function crear(mysqli $db, array $d): int
    {
        $stmt = mysqli_prepare(
            $db,
            'INSERT INTO socios (nombre_completo, telefono, email, membresia, fecha_ingreso, estado, peso, estatura, grasa, musculo, antecedentes)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        );
        mysqli_stmt_bind_param(
            $stmt,
            'ssssssdddds',
            $d['nombre_completo'], $d['telefono'], $d['email'], $d['membresia'], $d['fecha_ingreso'], $d['estado'],
            $d['peso'], $d['estatura'], $d['grasa'], $d['musculo'], $d['antecedentes']
        );
        mysqli_stmt_execute($stmt);
        $id = (int) mysqli_insert_id($db);
        mysqli_stmt_close($stmt);
        return $id;
    }

    public static function existe(mysqli $db, int $id): bool
    {
        $stmt = mysqli_prepare($db, 'SELECT 1 FROM socios WHERE id_socio = ? LIMIT 1');
        mysqli_stmt_bind_param($stmt, 'i', $id);
        mysqli_stmt_execute($stmt);
        $ok = mysqli_stmt_get_result($stmt)->num_rows > 0;
        mysqli_stmt_close($stmt);
        return $ok;
    }

    /** @param array<string,mixed> $datos salida de SocioValidador::validar($d, true) (claves ya en lista blanca) */
    public static function actualizar(mysqli $db, int $id, array $datos): void
    {
        $sets = [];
        $valores = [];
        $tipos = '';
        foreach ($datos as $col => $val) {
            $sets[] = "$col = ?";
            $valores[] = $val;
            $tipos .= in_array($col, self::NUMERICOS, true) ? 'd' : 's';
        }
        $valores[] = $id;
        $tipos .= 'i';
        $stmt = mysqli_prepare($db, 'UPDATE socios SET ' . implode(', ', $sets) . ' WHERE id_socio = ?');
        mysqli_stmt_bind_param($stmt, $tipos, ...$valores);
        mysqli_stmt_execute($stmt);
        mysqli_stmt_close($stmt);
    }
}
