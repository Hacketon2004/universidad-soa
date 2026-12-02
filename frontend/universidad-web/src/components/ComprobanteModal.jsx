import { X, Printer } from "lucide-react";
import { soles, fechaHora } from "../utils/dinero";
import "./Finanzas.css";
import "./Impresion.css";

// Muestra un comprobante de pago en una ventana y permite imprimirlo o guardarlo como PDF
export default function ComprobanteModal({ comprobante, estudiante, onCerrar }) {
  if (!comprobante) {
    return null;
  }

  return (
    <>
      <div className="usuarios-modal-fondo">
        <div
          className="usuarios-modal"
          role="dialog"
          aria-modal="true"
          aria-label="Comprobante de pago"
        >
          <button
            className="usuarios-modal-cerrar"
            onClick={onCerrar}
            aria-label="Cerrar"
          >
            <X size={20} />
          </button>

          <div className="fin-comprobante">
            <h3>Comprobante de pago</h3>
            <dl>
              <dt>Número</dt>
              <dd>{comprobante.numero}</dd>
              <dt>Fecha</dt>
              <dd>{fechaHora(comprobante.emitidoEn)}</dd>
              {estudiante && (
                <>
                  <dt>Estudiante</dt>
                  <dd>{estudiante}</dd>
                </>
              )}
              <dt>Detalle</dt>
              <dd>{comprobante.descripcion || comprobante.concepto}</dd>
              <dt>Medio de pago</dt>
              <dd>{comprobante.metodo}</dd>
              <dt>Saldo restante</dt>
              <dd>{soles(comprobante.saldoRestante)}</dd>
              <dt>Monto pagado</dt>
              <dd className="fin-total">{soles(comprobante.montoPagado)}</dd>
            </dl>
          </div>

          <div className="usuarios-formulario-acciones">
            <button type="button" onClick={onCerrar}>
              Cerrar
            </button>
            <button
              type="button"
              className="fin-boton-imprimir"
              onClick={() => window.print()}
            >
              <Printer size={16} style={{ verticalAlign: "-3px" }} /> Imprimir / PDF
            </button>
          </div>
        </div>
      </div>

      {/* Solo aparece al imprimir o guardar como PDF */}
      <div className="zona-impresion">
        <h1>Universidad Privada Nueva Generación</h1>
        <p className="impresion-subtitulo">
          Comprobante de pago · {comprobante.numero}
        </p>

        <div className="impresion-datos">
          {estudiante && <span>Estudiante: {estudiante}</span>}
          <span>Fecha: {fechaHora(comprobante.emitidoEn)}</span>
          <span>Medio de pago: {comprobante.metodo}</span>
        </div>

        <table>
          <thead>
            <tr>
              <th>Detalle</th>
              <th>Monto pagado</th>
              <th>Saldo restante</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>{comprobante.descripcion || comprobante.concepto}</td>
              <td>{soles(comprobante.montoPagado)}</td>
              <td>{soles(comprobante.saldoRestante)}</td>
            </tr>
          </tbody>
        </table>

        <p className="impresion-pie">
          Emitido el {fechaHora(comprobante.emitidoEn)}
          <br />
          Documento informativo generado por el Sistema de Gestión Académica.
        </p>
      </div>
    </>
  );
}
