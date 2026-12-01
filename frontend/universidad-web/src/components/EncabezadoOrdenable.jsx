import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";

// Encabezado de columna que ordena al hacer clic (asc -> desc -> asc ...)
// Usa los mismos estilos que la tabla de Usuarios (GestionUsuarios.css)
export default function EncabezadoOrdenable({ columna, orden, onOrdenar, children }) {
  const activa = orden.columna === columna;
  const Icono = !activa ? ArrowUpDown : orden.direccion === "asc" ? ArrowUp : ArrowDown;

  return (
    <th
      aria-sort={
        activa ? (orden.direccion === "asc" ? "ascending" : "descending") : "none"
      }
    >
      <button
        type="button"
        className="usuarios-orden"
        onClick={() => onOrdenar(columna)}
      >
        {children}
        <Icono size={14} />
      </button>
    </th>
  );
}
