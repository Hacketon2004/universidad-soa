import { useMemo, useState } from "react";

// Ordena y pagina una lista en el navegador.
// filas: arreglo de datos. obtenerValor(fila, columna): valor por el que se ordena.
export default function useTablaOrdenada(filas, obtenerValor, porPagina = 10) {
  const [orden, setOrden] = useState({ columna: null, direccion: "asc" });
  const [pagina, setPagina] = useState(1);

  const ordenadas = useMemo(() => {
    if (!orden.columna) {
      return filas;
    }
    const signo = orden.direccion === "asc" ? 1 : -1;
    return [...filas].sort(
      (a, b) =>
        signo *
        comparar(obtenerValor(a, orden.columna), obtenerValor(b, orden.columna))
    );
  }, [filas, orden, obtenerValor]);

  const total = ordenadas.length;
  const totalPaginas = Math.max(1, Math.ceil(total / porPagina));
  // Si se borran filas y la pagina queda fuera de rango, se muestra la ultima
  const paginaActual = Math.min(pagina, totalPaginas);
  const inicio = (paginaActual - 1) * porPagina;
  const visibles = ordenadas.slice(inicio, inicio + porPagina);

  function ordenarPor(columna) {
    setOrden((anterior) =>
      anterior.columna === columna
        ? { columna, direccion: anterior.direccion === "asc" ? "desc" : "asc" }
        : { columna, direccion: "asc" }
    );
    setPagina(1);
  }

  return {
    visibles,
    ordenadas,
    orden,
    ordenarPor,
    pagina: paginaActual,
    totalPaginas,
    setPagina,
    total,
    desde: total === 0 ? 0 : inicio + 1,
    hasta: inicio + visibles.length,
  };
}

function comparar(a, b) {
  const vacioA = a === null || a === undefined || a === "";
  const vacioB = b === null || b === undefined || b === "";
  if (vacioA && vacioB) return 0;
  if (vacioA) return 1;
  if (vacioB) return -1;
  if (typeof a === "number" && typeof b === "number") {
    return a - b;
  }
  return String(a).localeCompare(String(b), "es", {
    numeric: true,
    sensitivity: "base",
  });
}
