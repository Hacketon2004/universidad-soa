// Descarga un archivo CSV que Excel abre directamente (separador ";" y tildes correctas)
export function descargarCsv(nombreArchivo, filas) {
  const contenido = filas
    .map((fila) => fila.map(celdaCsv).join(";"))
    .join("\r\n");

  // "\uFEFF" le indica a Excel que el archivo esta en UTF-8 (para las tildes)
  const archivo = new Blob(["\uFEFF" + contenido], {
    type: "text/csv;charset=utf-8;",
  });

  const enlace = document.createElement("a");
  enlace.href = URL.createObjectURL(archivo);
  enlace.download = nombreArchivo;
  enlace.click();
  URL.revokeObjectURL(enlace.href);
}

function celdaCsv(valor) {
  const texto = valor === null || valor === undefined ? "" : String(valor);
  // Si el texto tiene ; comillas o saltos de linea, se encierra entre comillas
  return /[;"\r\n]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
}
