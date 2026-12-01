import { ChevronLeft, ChevronRight } from "lucide-react";

// Barra de paginacion: "Mostrando 1 - 10 de 23" y botones anterior/siguiente
// Usa los mismos estilos que la tabla de Usuarios (GestionUsuarios.css)
export default function Paginacion({ pagina, totalPaginas, total, desde, hasta, onCambiar }) {
  if (total === 0) {
    return null;
  }

  return (
    <div className="usuarios-paginacion">
      <span>
        Mostrando {desde} - {hasta} de {total}
      </span>

      <div className="usuarios-paginacion-controles">
        <button
          type="button"
          className="usuarios-boton-secundario"
          onClick={() => onCambiar(pagina - 1)}
          disabled={pagina <= 1}
          aria-label="Página anterior"
        >
          <ChevronLeft size={18} />
        </button>

        <span className="usuarios-pagina-actual">
          {pagina} / {totalPaginas}
        </span>

        <button
          type="button"
          className="usuarios-boton-secundario"
          onClick={() => onCambiar(pagina + 1)}
          disabled={pagina >= totalPaginas}
          aria-label="Página siguiente"
        >
          <ChevronRight size={18} />
        </button>
      </div>
    </div>
  );
}
