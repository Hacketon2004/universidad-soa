import { useCallback, useEffect, useState } from "react";
import {
  RefreshCw,
  Wallet,
  TriangleAlert,
  CalendarClock,
  ListChecks,
  CreditCard,
  Receipt,
  Eye,
  X,
} from "lucide-react";

import {
  obtenerMisDeudas,
  obtenerMiResumenFinanzas,
  obtenerMisComprobantes,
  pagarCuota,
} from "../services/api";
import EncabezadoOrdenable from "./EncabezadoOrdenable";
import Paginacion from "./Paginacion";
import ComprobanteModal from "./ComprobanteModal";
import useTablaOrdenada from "../hooks/useTablaOrdenada";
import {
  soles,
  fechaCorta,
  fechaHora,
  textoVencimiento,
  ETIQUETA_ESTADO,
} from "../utils/dinero";
import "./GestionUsuarios.css";
import "./Finanzas.css";

const METODOS = [
  { valor: "TARJETA", nombre: "Tarjeta de crédito o débito" },
  { valor: "YAPE", nombre: "Yape" },
  { valor: "TRANSFERENCIA", nombre: "Transferencia bancaria" },
];

function valorColumna(fila, columna) {
  return fila[columna];
}

export default function MisFinanzas({ token, nombre }) {
  const [deudas, setDeudas] = useState([]);
  const [resumen, setResumen] = useState(null);
  const [comprobantes, setComprobantes] = useState([]);
  const [vista, setVista] = useState("cuotas");
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");

  const [deudaPago, setDeudaPago] = useState(null);
  const [metodo, setMetodo] = useState("TARJETA");
  const [monto, setMonto] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [errorModal, setErrorModal] = useState("");
  const [comprobanteVer, setComprobanteVer] = useState(null);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError("");
    try {
      // Primero las deudas: al pedirlas se generan las cuotas de las matriculas nuevas
      const listaDeudas = await obtenerMisDeudas(token);
      const [datosResumen, listaComprobantes] = await Promise.all([
        obtenerMiResumenFinanzas(token),
        obtenerMisComprobantes(token),
      ]);
      setDeudas(Array.isArray(listaDeudas) ? listaDeudas : []);
      setResumen(datosResumen);
      setComprobantes(Array.isArray(listaComprobantes) ? listaComprobantes : []);
    } catch (err) {
      setDeudas([]);
      setResumen(null);
      setComprobantes([]);
      setError(err.message);
    } finally {
      setCargando(false);
    }
  }, [token]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const tablaDeudas = useTablaOrdenada(deudas, valorColumna);
  const tablaComprobantes = useTablaOrdenada(comprobantes, valorColumna);

  function abrirPago(deuda) {
    setDeudaPago(deuda);
    setMonto(String(deuda.saldo));
    setMetodo("TARJETA");
    setErrorModal("");
    setMensaje("");
  }

  function cerrarPago() {
    if (!guardando) {
      setDeudaPago(null);
    }
  }

  async function confirmarPago(evento) {
    evento.preventDefault();

    const valor = Number(monto);
    if (!(valor > 0)) {
      setErrorModal("Ingresa un monto mayor a cero.");
      return;
    }
    if (valor > Number(deudaPago.saldo) + 0.001) {
      setErrorModal("El monto no puede ser mayor al saldo pendiente.");
      return;
    }

    setGuardando(true);
    setErrorModal("");
    try {
      const resultado = await pagarCuota(token, {
        deudaId: deudaPago.id,
        monto: valor,
        metodo,
      });
      setDeudaPago(null);
      setComprobanteVer(resultado.comprobante);
      setMensaje("Tu pago se registró correctamente.");
      await cargar();
    } catch (err) {
      setErrorModal(err.message);
    } finally {
      setGuardando(false);
    }
  }

  const hayVencidas = (resumen?.deudasVencidas ?? 0) > 0;

  return (
    <section className="gestion-usuarios">
      <div className="usuarios-cabecera">
        <div>
          <span className="usuarios-etiqueta">FINANZAS</span>
          <h1>Mis pagos</h1>
          <p>Consulta tus cuotas, págalas y descarga tus comprobantes.</p>
        </div>

        <button
          type="button"
          className="usuarios-boton-secundario"
          onClick={cargar}
          disabled={cargando}
        >
          <RefreshCw size={18} />
          Actualizar
        </button>
      </div>

      <div className="usuarios-resumen fin-resumen">
        <div>
          <Wallet size={23} />
          <span>Total por pagar</span>
          <strong>{soles(resumen?.totalPendiente ?? 0)}</strong>
        </div>
        <div className={hayVencidas ? "fin-alerta" : ""}>
          <TriangleAlert size={23} />
          <span>Monto vencido</span>
          <strong>{soles(resumen?.totalVencido ?? 0)}</strong>
        </div>
        <div>
          <CalendarClock size={23} />
          <span>Próximo vencimiento</span>
          <strong>{fechaCorta(resumen?.proximoVencimiento)}</strong>
        </div>
        <div>
          <ListChecks size={23} />
          <span>Cuotas pendientes</span>
          <strong>{resumen?.deudasPendientes ?? 0}</strong>
        </div>
      </div>

      <div className="fin-tabs">
        <button
          type="button"
          className={vista === "cuotas" ? "activo" : ""}
          onClick={() => setVista("cuotas")}
        >
          <Wallet size={17} />
          Mis cuotas
        </button>
        <button
          type="button"
          className={vista === "comprobantes" ? "activo" : ""}
          onClick={() => setVista("comprobantes")}
        >
          <Receipt size={17} />
          Comprobantes
        </button>
      </div>

      <div className="usuarios-panel">
        {mensaje && (
          <p className="usuarios-exito" role="status">
            {mensaje}
          </p>
        )}

        {error && (
          <p className="usuarios-error" role="alert">
            {error}
          </p>
        )}

        {cargando ? (
          <p className="usuarios-vacio">Cargando tus pagos...</p>
        ) : error ? null : vista === "cuotas" ? (
          deudas.length === 0 ? (
            <p className="usuarios-vacio">
              Todavía no tienes cuotas. Cuando te matricules en un curso, aquí
              aparecerán sus cuotas de pago.
            </p>
          ) : (
            <div className="usuarios-tabla-contenedor">
              <table className="usuarios-tabla">
                <thead>
                  <tr>
                    <EncabezadoOrdenable columna="descripcion" orden={tablaDeudas.orden} onOrdenar={tablaDeudas.ordenarPor}>
                      Concepto
                    </EncabezadoOrdenable>
                    <EncabezadoOrdenable columna="fechaVencimiento" orden={tablaDeudas.orden} onOrdenar={tablaDeudas.ordenarPor}>
                      Vence
                    </EncabezadoOrdenable>
                    <EncabezadoOrdenable columna="montoFinal" orden={tablaDeudas.orden} onOrdenar={tablaDeudas.ordenarPor}>
                      Monto
                    </EncabezadoOrdenable>
                    <EncabezadoOrdenable columna="montoPagado" orden={tablaDeudas.orden} onOrdenar={tablaDeudas.ordenarPor}>
                      Pagado
                    </EncabezadoOrdenable>
                    <EncabezadoOrdenable columna="saldo" orden={tablaDeudas.orden} onOrdenar={tablaDeudas.ordenarPor}>
                      Saldo
                    </EncabezadoOrdenable>
                    <EncabezadoOrdenable columna="estado" orden={tablaDeudas.orden} onOrdenar={tablaDeudas.ordenarPor}>
                      Estado
                    </EncabezadoOrdenable>
                    <th>Acción</th>
                  </tr>
                </thead>
                <tbody>
                  {tablaDeudas.visibles.map((deuda) => (
                    <tr key={deuda.id}>
                      <td>
                        {deuda.descripcion || deuda.concepto}
                        {deuda.periodo && (
                          <small className="fin-sub">Periodo {deuda.periodo}</small>
                        )}
                      </td>
                      <td>
                        {fechaCorta(deuda.fechaVencimiento)}
                        <small className={`fin-sub ${deuda.estado === "VENCIDA" ? "vencida" : ""}`}>
                          {textoVencimiento(deuda)}
                        </small>
                      </td>
                      <td>
                        {soles(deuda.montoFinal)}
                        {Number(deuda.descuento) > 0 && (
                          <small className="fin-sub">
                            Descuento {soles(deuda.descuento)}
                            {deuda.motivoDescuento ? ` · ${deuda.motivoDescuento}` : ""}
                          </small>
                        )}
                      </td>
                      <td>{soles(deuda.montoPagado)}</td>
                      <td>
                        <strong>{soles(deuda.saldo)}</strong>
                      </td>
                      <td>
                        <span className={`usuarios-estado fin-${deuda.estado.toLowerCase()}`}>
                          {ETIQUETA_ESTADO[deuda.estado] ?? deuda.estado}
                        </span>
                      </td>
                      <td>
                        {Number(deuda.saldo) > 0 ? (
                          <button
                            type="button"
                            className="fin-boton-pagar"
                            onClick={() => abrirPago(deuda)}
                          >
                            <CreditCard size={16} />
                            Pagar
                          </button>
                        ) : (
                          <span>—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <Paginacion
                pagina={tablaDeudas.pagina}
                totalPaginas={tablaDeudas.totalPaginas}
                total={tablaDeudas.total}
                desde={tablaDeudas.desde}
                hasta={tablaDeudas.hasta}
                onCambiar={tablaDeudas.setPagina}
              />
            </div>
          )
        ) : comprobantes.length === 0 ? (
          <p className="usuarios-vacio">
            Aún no tienes comprobantes. Se generan cada vez que realizas un pago.
          </p>
        ) : (
          <div className="usuarios-tabla-contenedor">
            <table className="usuarios-tabla">
              <thead>
                <tr>
                  <EncabezadoOrdenable columna="numero" orden={tablaComprobantes.orden} onOrdenar={tablaComprobantes.ordenarPor}>
                    Número
                  </EncabezadoOrdenable>
                  <EncabezadoOrdenable columna="emitidoEn" orden={tablaComprobantes.orden} onOrdenar={tablaComprobantes.ordenarPor}>
                    Fecha
                  </EncabezadoOrdenable>
                  <EncabezadoOrdenable columna="descripcion" orden={tablaComprobantes.orden} onOrdenar={tablaComprobantes.ordenarPor}>
                    Detalle
                  </EncabezadoOrdenable>
                  <EncabezadoOrdenable columna="montoPagado" orden={tablaComprobantes.orden} onOrdenar={tablaComprobantes.ordenarPor}>
                    Pagado
                  </EncabezadoOrdenable>
                  <EncabezadoOrdenable columna="metodo" orden={tablaComprobantes.orden} onOrdenar={tablaComprobantes.ordenarPor}>
                    Medio
                  </EncabezadoOrdenable>
                  <th>Comprobante</th>
                </tr>
              </thead>
              <tbody>
                {tablaComprobantes.visibles.map((comprobante) => (
                  <tr key={comprobante.id}>
                    <td>
                      <strong>{comprobante.numero}</strong>
                    </td>
                    <td>{fechaHora(comprobante.emitidoEn)}</td>
                    <td>{comprobante.descripcion || comprobante.concepto}</td>
                    <td>{soles(comprobante.montoPagado)}</td>
                    <td>{comprobante.metodo}</td>
                    <td>
                      <div className="usuarios-acciones">
                        <button
                          type="button"
                          title="Ver comprobante"
                          onClick={() => setComprobanteVer(comprobante)}
                        >
                          <Eye size={17} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <Paginacion
              pagina={tablaComprobantes.pagina}
              totalPaginas={tablaComprobantes.totalPaginas}
              total={tablaComprobantes.total}
              desde={tablaComprobantes.desde}
              hasta={tablaComprobantes.hasta}
              onCambiar={tablaComprobantes.setPagina}
            />
          </div>
        )}
      </div>

      {deudaPago && (
        <div className="usuarios-modal-fondo">
          <div
            className="usuarios-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Pagar cuota"
          >
            <button
              className="usuarios-modal-cerrar"
              onClick={cerrarPago}
              disabled={guardando}
              aria-label="Cerrar"
            >
              <X size={20} />
            </button>

            <form onSubmit={confirmarPago} className="usuarios-formulario">
              <h3>Pagar cuota</h3>
              <p>{deudaPago.descripcion || deudaPago.concepto}</p>
              <p className="fin-saldo-modal">
                Saldo pendiente: <strong>{soles(deudaPago.saldo)}</strong>
              </p>

              <label htmlFor="fin-metodo">Medio de pago</label>
              <select
                id="fin-metodo"
                value={metodo}
                onChange={(e) => setMetodo(e.target.value)}
                disabled={guardando}
              >
                {METODOS.map((m) => (
                  <option key={m.valor} value={m.valor}>
                    {m.nombre}
                  </option>
                ))}
              </select>

              <label htmlFor="fin-monto">Monto a pagar (S/)</label>
              <input
                id="fin-monto"
                type="number"
                step="0.01"
                min="0.01"
                max={deudaPago.saldo}
                value={monto}
                onChange={(e) => setMonto(e.target.value)}
                disabled={guardando}
                required
              />
              <small>
                Puedes pagar la cuota completa o una parte. Esto es una simulación
                académica: no se realiza ningún cargo real.
              </small>

              {errorModal && (
                <p className="usuarios-error" role="alert">
                  {errorModal}
                </p>
              )}

              <div className="usuarios-formulario-acciones">
                <button type="button" onClick={cerrarPago} disabled={guardando}>
                  Cancelar
                </button>
                <button type="submit" disabled={guardando}>
                  {guardando ? "Procesando..." : "Confirmar pago"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ComprobanteModal
        comprobante={comprobanteVer}
        estudiante={nombre}
        onCerrar={() => setComprobanteVer(null)}
      />
    </section>
  );
}
