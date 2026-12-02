import { useCallback, useEffect, useMemo, useState } from "react";
import {
  RefreshCw,
  Wallet,
  TriangleAlert,
  CircleCheck,
  Users,
  Plus,
  HandCoins,
  Percent,
  Receipt,
  Eye,
  Pencil,
  RotateCcw,
  Tag,
  X,
} from "lucide-react";

import {
  obtenerResumenGeneral,
  obtenerEstudiantes,
  obtenerPrecios,
  sincronizarDeudasEstudiante,
  obtenerDeudasEstudiante,
  obtenerComprobantesEstudiante,
  crearDeudaManual,
  aplicarDescuentoDeuda,
  cobrarDeuda,
  fijarTarifaCurso,
  quitarTarifaCurso,
} from "../services/api";
import SelectorBuscable from "./SelectorBuscable";
import ComprobanteModal from "./ComprobanteModal";
import {
  soles,
  fechaCorta,
  fechaHora,
  textoVencimiento,
  ETIQUETA_ESTADO,
} from "../utils/dinero";
import "./GestionUsuarios.css";
import "./Finanzas.css";

const METODOS_CAJA = ["EFECTIVO", "TARJETA", "TRANSFERENCIA", "YAPE"];
const CONCEPTOS = [
  { valor: "PENSION", nombre: "Pensión" },
  { valor: "MATRICULA", nombre: "Matrícula" },
  { valor: "OTRO", nombre: "Otro concepto" },
];

const TITULOS = {
  cobrar: "Cobrar en caja",
  descuento: "Aplicar descuento",
  deuda: "Nueva deuda",
  tarifa: "Precio del curso",
};

export default function GestionFinanzas({ token }) {
  const [vista, setVista] = useState("deudas");
  const [general, setGeneral] = useState(null);
  const [estudiantes, setEstudiantes] = useState([]);
  const [precios, setPrecios] = useState([]);

  const [estudianteId, setEstudianteId] = useState("");
  const [deudas, setDeudas] = useState([]);
  const [comprobantes, setComprobantes] = useState([]);

  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [mensaje, setMensaje] = useState("");

  const [modal, setModal] = useState(null);
  const [form, setForm] = useState({});
  const [guardando, setGuardando] = useState(false);
  const [errorModal, setErrorModal] = useState("");
  const [comprobanteVer, setComprobanteVer] = useState(null);

  const cargarBase = useCallback(async () => {
    const [datosGeneral, datosEstudiantes, datosPrecios] = await Promise.allSettled([
      obtenerResumenGeneral(token),
      obtenerEstudiantes(token),
      obtenerPrecios(token),
    ]);

    if (datosGeneral.status === "fulfilled") {
      setGeneral(datosGeneral.value);
    } else {
      setError(datosGeneral.reason?.message || "No se pudo cargar el resumen financiero.");
    }
    if (datosEstudiantes.status === "fulfilled") {
      setEstudiantes(Array.isArray(datosEstudiantes.value) ? datosEstudiantes.value : []);
    }
    if (datosPrecios.status === "fulfilled") {
      setPrecios(Array.isArray(datosPrecios.value) ? datosPrecios.value : []);
    }
  }, [token]);

  useEffect(() => {
    cargarBase();
  }, [cargarBase]);

  const cargarEstudiante = useCallback(
    async (id) => {
      if (!id) {
        setDeudas([]);
        setComprobantes([]);
        return;
      }

      setCargando(true);
      setError("");
      setAviso("");
      try {
        let lista;
        try {
          // Genera las cuotas de las matriculas que todavia no las tienen
          lista = await sincronizarDeudasEstudiante(token, id);
        } catch (err) {
          setAviso(`No se pudieron generar las cuotas desde la matrícula: ${err.message}`);
          lista = await obtenerDeudasEstudiante(token, id);
        }
        const listaComprobantes = await obtenerComprobantesEstudiante(token, id);
        setDeudas(Array.isArray(lista) ? lista : []);
        setComprobantes(Array.isArray(listaComprobantes) ? listaComprobantes : []);
      } catch (err) {
        setDeudas([]);
        setComprobantes([]);
        setError(err.message);
      } finally {
        setCargando(false);
      }
    },
    [token],
  );

  useEffect(() => {
    cargarEstudiante(estudianteId);
  }, [estudianteId, cargarEstudiante]);

  async function refrescar() {
    await cargarEstudiante(estudianteId);
    obtenerResumenGeneral(token).then(setGeneral).catch(() => {});
  }

  const opcionesEstudiantes = useMemo(
    () =>
      estudiantes.map((e) => ({
        valor: String(e.id),
        titulo: `${e.nombres} ${e.apellidos}`,
        detalle: `ID ${e.id} · ${e.codigo} · DNI ${e.dni}`,
      })),
    [estudiantes],
  );

  const estudianteElegido = estudiantes.find((e) => String(e.id) === String(estudianteId));
  const nombreEstudiante = estudianteElegido
    ? `${estudianteElegido.nombres} ${estudianteElegido.apellidos}`
    : "";

  const saldoEstudiante = deudas.reduce((suma, d) => suma + Number(d.saldo || 0), 0);

  function abrirModal(tipo, datos = {}, valoresIniciales = {}) {
    setModal({ tipo, ...datos });
    setForm(valoresIniciales);
    setErrorModal("");
    setMensaje("");
  }

  function cerrarModal() {
    if (!guardando) {
      setModal(null);
    }
  }

  function cambiar(campo, valor) {
    setForm((anterior) => ({ ...anterior, [campo]: valor }));
  }

  async function confirmar(evento) {
    evento.preventDefault();
    setGuardando(true);
    setErrorModal("");

    try {
      if (modal.tipo === "cobrar") {
        const resultado = await cobrarDeuda(token, {
          deudaId: modal.deuda.id,
          monto: Number(form.monto),
          metodo: form.metodo,
        });
        setComprobanteVer(resultado.comprobante);
        setMensaje("Pago registrado correctamente.");
        await refrescar();
      } else if (modal.tipo === "descuento") {
        await aplicarDescuentoDeuda(token, modal.deuda.id, {
          monto: Number(form.monto),
          motivo: form.motivo.trim(),
        });
        setMensaje("Descuento aplicado correctamente.");
        await refrescar();
      } else if (modal.tipo === "deuda") {
        await crearDeudaManual(token, {
          estudianteId,
          concepto: form.concepto,
          descripcion: form.descripcion.trim(),
          periodo: form.periodo.trim(),
          monto: Number(form.monto),
          fechaVencimiento: form.fechaVencimiento,
        });
        setMensaje("Deuda registrada correctamente.");
        await refrescar();
      } else if (modal.tipo === "tarifa") {
        await fijarTarifaCurso(token, modal.curso.cursoId, Number(form.precio));
        setPrecios(await obtenerPrecios(token));
        setMensaje("Precio actualizado. Se aplica a las próximas matrículas.");
      }
      setModal(null);
    } catch (err) {
      setErrorModal(err.message);
    } finally {
      setGuardando(false);
    }
  }

  async function restablecerTarifa(curso) {
    if (!window.confirm(`¿Volver al precio por créditos para ${curso.codigo}?`)) {
      return;
    }
    setMensaje("");
    setError("");
    try {
      await quitarTarifaCurso(token, curso.cursoId);
      setPrecios(await obtenerPrecios(token));
      setMensaje("Se restableció el precio por créditos.");
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <section className="gestion-usuarios">
      <div className="usuarios-cabecera">
        <div>
          <span className="usuarios-etiqueta">FINANZAS</span>
          <h1>Gestión financiera</h1>
          <p>Cobros, deudas, descuentos y precios de los cursos.</p>
        </div>

        <button
          type="button"
          className="usuarios-boton-secundario"
          onClick={() => {
            cargarBase();
            cargarEstudiante(estudianteId);
          }}
        >
          <RefreshCw size={18} />
          Actualizar
        </button>
      </div>

      <div className="usuarios-resumen fin-resumen">
        <div>
          <Wallet size={23} />
          <span>Por cobrar</span>
          <strong>{soles(general?.totalPorCobrar ?? 0)}</strong>
        </div>
        <div className={(general?.deudasVencidas ?? 0) > 0 ? "fin-alerta" : ""}>
          <TriangleAlert size={23} />
          <span>Vencido ({general?.deudasVencidas ?? 0} cuotas)</span>
          <strong>{soles(general?.totalVencido ?? 0)}</strong>
        </div>
        <div>
          <CircleCheck size={23} />
          <span>Cobrado</span>
          <strong>{soles(general?.totalCobrado ?? 0)}</strong>
        </div>
        <div>
          <Users size={23} />
          <span>Estudiantes con deuda</span>
          <strong>{general?.estudiantesConDeuda ?? 0}</strong>
        </div>
      </div>

      <div className="fin-tabs">
        <button
          type="button"
          className={vista === "deudas" ? "activo" : ""}
          onClick={() => setVista("deudas")}
        >
          <Wallet size={17} />
          Deudas por estudiante
        </button>
        <button
          type="button"
          className={vista === "tarifas" ? "activo" : ""}
          onClick={() => setVista("tarifas")}
        >
          <Tag size={17} />
          Precios de cursos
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

        {vista === "deudas" ? (
          <>
            <div className="fin-selector">
              <label htmlFor="fin-estudiante">Estudiante</label>
              <SelectorBuscable
                id="fin-estudiante"
                opciones={opcionesEstudiantes}
                valor={estudianteId}
                onChange={setEstudianteId}
                placeholder="Buscar estudiante por nombre, código o DNI..."
                vacio="No se encontraron estudiantes"
              />
            </div>

            {aviso && <p className="fin-aviso">{aviso}</p>}

            {!estudianteId ? (
              <p className="usuarios-vacio">
                Elige un estudiante para ver sus cuotas, cobrarle o aplicarle descuentos.
              </p>
            ) : cargando ? (
              <p className="usuarios-vacio">Cargando deudas...</p>
            ) : (
              <>
                <div className="fin-barra">
                  <h2>
                    {nombreEstudiante} · Saldo pendiente {soles(saldoEstudiante)}
                  </h2>
                  <button
                    type="button"
                    className="usuarios-boton-principal"
                    onClick={() =>
                      abrirModal("deuda", {}, {
                        concepto: "PENSION",
                        descripcion: "",
                        periodo: "",
                        monto: "",
                        fechaVencimiento: "",
                      })
                    }
                  >
                    <Plus size={18} />
                    Nueva deuda
                  </button>
                </div>

                {deudas.length === 0 ? (
                  <p className="usuarios-vacio">
                    Este estudiante no tiene deudas. Sus cuotas aparecen al matricularse.
                  </p>
                ) : (
                  <div className="usuarios-tabla-contenedor">
                    <table className="usuarios-tabla">
                      <thead>
                        <tr>
                          <th>Concepto</th>
                          <th>Vence</th>
                          <th>Monto</th>
                          <th>Pagado</th>
                          <th>Saldo</th>
                          <th>Estado</th>
                          <th>Acciones</th>
                        </tr>
                      </thead>
                      <tbody>
                        {deudas.map((deuda) => (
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
                                <div className="usuarios-acciones">
                                  <button
                                    type="button"
                                    title="Cobrar"
                                    onClick={() =>
                                      abrirModal("cobrar", { deuda }, {
                                        monto: String(deuda.saldo),
                                        metodo: "EFECTIVO",
                                      })
                                    }
                                  >
                                    <HandCoins size={17} />
                                  </button>
                                  <button
                                    type="button"
                                    title="Aplicar descuento"
                                    onClick={() =>
                                      abrirModal("descuento", { deuda }, { monto: "", motivo: "" })
                                    }
                                  >
                                    <Percent size={17} />
                                  </button>
                                </div>
                              ) : (
                                <span>—</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {comprobantes.length > 0 && (
                  <>
                    <div className="fin-barra">
                      <h2>
                        <Receipt size={18} style={{ verticalAlign: "-3px" }} /> Comprobantes emitidos
                      </h2>
                    </div>
                    <div className="usuarios-tabla-contenedor">
                      <table className="usuarios-tabla">
                        <thead>
                          <tr>
                            <th>Número</th>
                            <th>Fecha</th>
                            <th>Detalle</th>
                            <th>Pagado</th>
                            <th>Medio</th>
                            <th>Ver</th>
                          </tr>
                        </thead>
                        <tbody>
                          {comprobantes.map((comprobante) => (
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
                    </div>
                  </>
                )}
              </>
            )}
          </>
        ) : precios.length === 0 ? (
          <p className="usuarios-vacio">No hay cursos con precio para mostrar.</p>
        ) : (
          <>
            <p className="fin-aviso" style={{ background: "#19325a", color: "#9cc4ff" }}>
              Si un curso no tiene precio propio, cuesta créditos × precio por crédito.
              Cambiar un precio afecta solo a las próximas matrículas.
            </p>
            <div className="usuarios-tabla-contenedor">
              <table className="usuarios-tabla">
                <thead>
                  <tr>
                    <th>Código</th>
                    <th>Curso</th>
                    <th>Créditos</th>
                    <th>Precio</th>
                    <th>Tipo</th>
                    <th>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {precios.map((curso) => (
                    <tr key={curso.cursoId}>
                      <td>
                        <strong>{curso.codigo}</strong>
                      </td>
                      <td>{curso.nombre}</td>
                      <td>{curso.creditos}</td>
                      <td>
                        <strong>{soles(curso.precio)}</strong>
                      </td>
                      <td>{curso.personalizado ? "Precio propio" : "Por créditos"}</td>
                      <td>
                        <div className="usuarios-acciones">
                          <button
                            type="button"
                            title="Cambiar precio"
                            onClick={() =>
                              abrirModal("tarifa", { curso }, { precio: String(curso.precio) })
                            }
                          >
                            <Pencil size={17} />
                          </button>
                          {curso.personalizado && (
                            <button
                              type="button"
                              title="Volver al precio por créditos"
                              onClick={() => restablecerTarifa(curso)}
                            >
                              <RotateCcw size={17} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {modal && (
        <div className="usuarios-modal-fondo">
          <div
            className="usuarios-modal"
            role="dialog"
            aria-modal="true"
            aria-label={TITULOS[modal.tipo]}
          >
            <button
              className="usuarios-modal-cerrar"
              onClick={cerrarModal}
              disabled={guardando}
              aria-label="Cerrar"
            >
              <X size={20} />
            </button>

            <form onSubmit={confirmar} className="usuarios-formulario">
              <h3>{TITULOS[modal.tipo]}</h3>

              {(modal.tipo === "cobrar" || modal.tipo === "descuento") && (
                <>
                  <p>{modal.deuda.descripcion || modal.deuda.concepto}</p>
                  <p className="fin-saldo-modal">
                    Saldo pendiente: <strong>{soles(modal.deuda.saldo)}</strong>
                  </p>
                </>
              )}

              {modal.tipo === "tarifa" && (
                <p>
                  {modal.curso.codigo} - {modal.curso.nombre} ({modal.curso.creditos} créditos)
                </p>
              )}

              {modal.tipo === "deuda" && (
                <>
                  <p>Estudiante: {nombreEstudiante}</p>
                  <label htmlFor="fin-concepto">Concepto</label>
                  <select
                    id="fin-concepto"
                    value={form.concepto}
                    onChange={(e) => cambiar("concepto", e.target.value)}
                  >
                    {CONCEPTOS.map((c) => (
                      <option key={c.valor} value={c.valor}>
                        {c.nombre}
                      </option>
                    ))}
                  </select>

                  <label htmlFor="fin-descripcion">Descripción</label>
                  <input
                    id="fin-descripcion"
                    type="text"
                    maxLength={150}
                    placeholder="Ej. Pensión de marzo"
                    value={form.descripcion}
                    onChange={(e) => cambiar("descripcion", e.target.value)}
                    required
                  />

                  <label htmlFor="fin-periodo">Periodo</label>
                  <input
                    id="fin-periodo"
                    type="text"
                    maxLength={20}
                    placeholder="Ej. 2026-II"
                    value={form.periodo}
                    onChange={(e) => cambiar("periodo", e.target.value)}
                  />

                  <label htmlFor="fin-vencimiento">Fecha de vencimiento</label>
                  <input
                    id="fin-vencimiento"
                    type="date"
                    value={form.fechaVencimiento}
                    onChange={(e) => cambiar("fechaVencimiento", e.target.value)}
                    required
                  />
                </>
              )}

              {modal.tipo === "cobrar" && (
                <>
                  <label htmlFor="fin-metodo-caja">Medio de pago</label>
                  <select
                    id="fin-metodo-caja"
                    value={form.metodo}
                    onChange={(e) => cambiar("metodo", e.target.value)}
                  >
                    {METODOS_CAJA.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </>
              )}

              {modal.tipo === "tarifa" ? (
                <>
                  <label htmlFor="fin-precio">Precio del curso (S/)</label>
                  <input
                    id="fin-precio"
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={form.precio}
                    onChange={(e) => cambiar("precio", e.target.value)}
                    required
                  />
                </>
              ) : (
                <>
                  <label htmlFor="fin-monto">
                    {modal.tipo === "descuento" ? "Monto del descuento (S/)" : "Monto (S/)"}
                  </label>
                  <input
                    id="fin-monto"
                    type="number"
                    step="0.01"
                    min="0.01"
                    max={modal.deuda ? modal.deuda.saldo : undefined}
                    value={form.monto}
                    onChange={(e) => cambiar("monto", e.target.value)}
                    required
                  />
                </>
              )}

              {modal.tipo === "descuento" && (
                <>
                  <label htmlFor="fin-motivo">Motivo</label>
                  <input
                    id="fin-motivo"
                    type="text"
                    maxLength={150}
                    placeholder="Ej. Beca por rendimiento"
                    value={form.motivo}
                    onChange={(e) => cambiar("motivo", e.target.value)}
                    required
                  />
                </>
              )}

              {errorModal && (
                <p className="usuarios-error" role="alert">
                  {errorModal}
                </p>
              )}

              <div className="usuarios-formulario-acciones">
                <button type="button" onClick={cerrarModal} disabled={guardando}>
                  Cancelar
                </button>
                <button type="submit" disabled={guardando}>
                  {guardando ? "Guardando..." : "Confirmar"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ComprobanteModal
        comprobante={comprobanteVer}
        estudiante={nombreEstudiante}
        onCerrar={() => setComprobanteVer(null)}
      />
    </section>
  );
}
