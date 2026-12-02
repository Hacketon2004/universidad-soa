const formatoSoles = new Intl.NumberFormat("es-PE", {
  style: "currency",
  currency: "PEN",
});

// 450 -> "S/ 450.00"
export function soles(valor) {
  const numero = Number(valor);
  return Number.isFinite(numero) ? formatoSoles.format(numero) : "—";
}

// "2026-12-05" -> "05/12/2026" (sin pasar por Date para que la zona horaria no cambie el dia)
export function fechaCorta(iso) {
  if (!iso) return "—";
  const [anio, mes, dia] = String(iso).slice(0, 10).split("-");
  return anio && mes && dia ? `${dia}/${mes}/${anio}` : "—";
}

export function fechaHora(iso) {
  if (!iso) return "—";
  const fecha = new Date(iso);
  return Number.isNaN(fecha.getTime()) ? "—" : fecha.toLocaleString("es-PE");
}

export function textoVencimiento(deuda) {
  if (!deuda || deuda.estado === "PAGADA") return "";
  const dias = Number(deuda.diasParaVencer);
  if (!Number.isFinite(dias)) return "";
  if (dias < 0) return `Venció hace ${-dias} día${-dias === 1 ? "" : "s"}`;
  if (dias === 0) return "Vence hoy";
  return `Vence en ${dias} día${dias === 1 ? "" : "s"}`;
}

export const ETIQUETA_ESTADO = {
  PENDIENTE: "Pendiente",
  PARCIAL: "Pago parcial",
  VENCIDA: "Vencida",
  PAGADA: "Pagada",
};
