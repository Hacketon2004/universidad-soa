const API_URL = "/api";

// ===============================
// AUTENTICACION
// ===============================

export async function iniciarSesion(correo, password) {
  const respuesta = await fetch(`${API_URL}/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ correo, password }),
  });

  const datos = await respuesta.json();

  if (!respuesta.ok) {
    throw new Error(datos.mensaje || "Correo o contrasena incorrectos");
  }

  return datos;
}

// ===============================
// GESTION DE USUARIOS
// ===============================

export async function obtenerUsuarios(token) {
  const respuesta = await fetch("/api/usuarios", {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!respuesta.ok) {
    if (respuesta.status === 403) {
      throw new Error("No tienes permisos para consultar los usuarios");
    }

    throw new Error("No se pudo obtener la lista de usuarios");
  }

  return await respuesta.json();
}

/* ==========================================
   COMPATIBILIDAD CON BACKEND ANTERIOR
   ========================================== */

let backendPaginadoDisponible = null;

async function obtenerUsuariosCompatibles(
  token,
  {
    pagina = 0,
    tamanio = 5,
    busqueda = "",
    rol = "",
    estado = "",
    ordenarPor = "nombre",
    direccion = "asc",
  } = {},
  signal,
) {
  const respuesta = await fetch(`${API_URL}/usuarios`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
    },
    signal,
  });

  if (respuesta.status === 401) {
    throw new Error("Tu sesión expiró. Vuelve a iniciar sesión.");
  }

  if (respuesta.status === 403) {
    throw new Error("No tienes permisos para consultar los usuarios.");
  }

  if (!respuesta.ok) {
    throw new Error("No se pudo obtener la lista de usuarios.");
  }

  const usuarios = await respuesta.json();

  if (!Array.isArray(usuarios)) {
    throw new Error("El servidor devolvió un formato de usuarios no válido.");
  }

  // Normalizar los parámetros de paginación.
  pagina = Math.max(0, Math.trunc(Number(pagina) || 0));
  tamanio = Math.max(1, Math.min(Math.trunc(Number(tamanio) || 5), 100));

  // Estadísticas generales, independientes de los filtros.
  const totalUsuarios = usuarios.length;

  const totalInactivos = usuarios.filter(
    (usuario) => usuario.activo === false,
  ).length;

  const totalActivos = totalUsuarios - totalInactivos;

  const texto = busqueda.trim().toLowerCase();

  const rolesValidos = ["ADMINISTRADOR", "SECRETARIA", "DOCENTE", "ESTUDIANTE"];

  // Búsqueda incremental y filtros dinámicos.
  const filtrados = usuarios.filter((usuario) => {
    const coincideBusqueda =
      !texto ||
      [usuario.nombre, usuario.correo, usuario.rol].some((valor) =>
        String(valor ?? "")
          .toLowerCase()
          .includes(texto),
      );

    const coincideRol = !rolesValidos.includes(rol) || usuario.rol === rol;

    const estadoNormalizado = estado.toLowerCase();

    const coincideEstado =
      estadoNormalizado === "activo"
        ? usuario.activo !== false
        : estadoNormalizado === "inactivo"
          ? usuario.activo === false
          : true;

    return coincideBusqueda && coincideRol && coincideEstado;
  });

  // Ordenamiento ascendente y descendente.
  const camposPermitidos = [
    "nombre",
    "correo",
    "rol",
    "activo",
    "fechaCreacion",
    "fechaModificacion",
  ];

  const campo = camposPermitidos.includes(ordenarPor) ? ordenarPor : "nombre";

  const sentido = direccion.toLowerCase() === "desc" ? -1 : 1;

  function compararValores(a, b) {
    if (a === b) return 0;
    if (a == null) return -1;
    if (b == null) return 1;

    if (typeof a === "boolean" && typeof b === "boolean") {
      return Number(a) - Number(b);
    }

    if (campo === "fechaCreacion" || campo === "fechaModificacion") {
      const fechaA = Date.parse(a);
      const fechaB = Date.parse(b);

      if (Number.isFinite(fechaA) && Number.isFinite(fechaB)) {
        return fechaA - fechaB;
      }
    }

    const valorA = String(a);
    const valorB = String(b);

    return valorA < valorB ? -1 : valorA > valorB ? 1 : 0;
  }

  filtrados.sort((a, b) => {
    // Priorizar usuarios activos.
    const prioridadA = a.activo === false ? 1 : 0;
    const prioridadB = b.activo === false ? 1 : 0;

    if (prioridadA !== prioridadB) {
      return prioridadA - prioridadB;
    }

    const resultado = compararValores(a[campo], b[campo]) * sentido;

    if (resultado !== 0) return resultado;

    // Desempate estable por identificador.
    const idA = String(a.id ?? "");
    const idB = String(b.id ?? "");

    return idA < idB ? -1 : idA > idB ? 1 : 0;
  });

  // Paginación de los resultados filtrados.
  const totalElementos = filtrados.length;

  const totalPaginas = Math.ceil(totalElementos / tamanio);

  const paginaActual = Math.min(pagina, Math.max(0, totalPaginas - 1));

  const inicio = paginaActual * tamanio;

  const contenido = filtrados
    .slice(inicio, inicio + tamanio)
    .map((usuario) => ({
      ...usuario,
      fechaCreacion: usuario.fechaCreacion ?? null,
      fechaModificacion: usuario.fechaModificacion ?? null,
      creadoPor: usuario.creadoPor ?? null,
      modificadoPor: usuario.modificadoPor ?? null,
    }));

  // Misma estructura que devuelve Spring Boot.
  return {
    contenido,
    totalElementos,
    totalPaginas,
    paginaActual,
    tamanio,
    totalUsuarios,
    totalActivos,
    totalInactivos,
  };
}

/* ==========================================
   CONSULTA PAGINADA DE USUARIOS
   ========================================== */

export async function obtenerUsuariosPaginados(
  token,
  {
    pagina = 0,
    tamanio = 5,
    busqueda = "",
    rol = "",
    estado = "",
    ordenarPor = "nombre",
    direccion = "asc",
  } = {},
  signal,
) {
  const opciones = {
    pagina,
    tamanio,
    busqueda,
    rol,
    estado,
    ordenarPor,
    direccion,
  };

  // Si ya detectamos un backend anterior,
  // evitamos repetir solicitudes que generan error 405.
  if (backendPaginadoDisponible === false) {
    return obtenerUsuariosCompatibles(token, opciones, signal);
  }

  const parametros = new URLSearchParams({
    pagina: String(pagina),
    tamanio: String(tamanio),
    busqueda,
    rol,
    estado,
    ordenarPor,
    direccion,
  });

  const respuesta = await fetch(`${API_URL}/usuarios/paginados?${parametros}`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
    },
    signal,
  });

  // Compatibilidad con versiones anteriores del backend.
  if (respuesta.status === 404 || respuesta.status === 405) {
    const datos = await obtenerUsuariosCompatibles(token, opciones, signal);

    backendPaginadoDisponible = false;

    return datos;
  }

  if (respuesta.status === 401) {
    throw new Error("Tu sesión expiró. Vuelve a iniciar sesión.");
  }

  if (respuesta.status === 403) {
    throw new Error("No tienes permisos para consultar los usuarios.");
  }

  if (!respuesta.ok) {
    throw new Error("No se pudo obtener la lista de usuarios.");
  }

  const datos = await respuesta.json();

  backendPaginadoDisponible = true;

  return datos;
}

async function solicitudAdministrativa(ruta, metodo, token, datos) {
  const respuesta = await fetch(`/api/usuarios${ruta}`, {
    method: metodo,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(datos ? { "Content-Type": "application/json" } : {}),
    },
    ...(datos ? { body: JSON.stringify(datos) } : {}),
  });

  const resultado = await respuesta.json().catch(() => ({}));

  if (!respuesta.ok) {
    throw new Error(
      resultado.mensaje ||
        `No se pudo completar la operacion (${respuesta.status})`,
    );
  }

  return resultado;
}

export function crearUsuario(token, datos) {
  return solicitudAdministrativa("", "POST", token, datos);
}

export function editarUsuario(token, id, datos) {
  return solicitudAdministrativa(
    `/${encodeURIComponent(id)}`,
    "PUT",
    token,
    datos,
  );
}

export function cambiarEstadoUsuario(token, id, activo) {
  return solicitudAdministrativa(
    `/${encodeURIComponent(id)}/estado`,
    "PATCH",
    token,
    { activo },
  );
}

export function restablecerPasswordUsuario(token, id, nuevaPassword) {
  return solicitudAdministrativa(
    `/${encodeURIComponent(id)}/password`,
    "PATCH",
    token,
    { nuevaPassword },
  );
}

// ===============================
// GESTION DE ESTUDIANTES
// ===============================

async function solicitudEstudiantes(ruta, metodo, token, datos) {
  const respuesta = await fetch(`/api/estudiantes${ruta}`, {
    method: metodo,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(datos ? { "Content-Type": "application/json" } : {}),
    },
    ...(datos ? { body: JSON.stringify(datos) } : {}),
  });

  const resultado = await respuesta.json().catch(() => ({}));

  if (!respuesta.ok) {
    const detalle = resultado.errores
      ? ": " + Object.values(resultado.errores).join(", ")
      : "";
    throw new Error(
      (resultado.mensaje || `Error en estudiantes: ${respuesta.status}`) +
        detalle,
    );
  }

  return resultado;
}

export function obtenerEstudiantes(token) {
  return solicitudEstudiantes("", "GET", token);
}

export function crearEstudiante(token, datos) {
  return solicitudEstudiantes("", "POST", token, datos);
}

export function editarEstudiante(token, id, datos) {
  return solicitudEstudiantes(
    `/${encodeURIComponent(id)}`,
    "PUT",
    token,
    datos,
  );
}

export function obtenerMiFicha(token, usuarioId) {
  return solicitudEstudiantes(
    `/usuario/${encodeURIComponent(usuarioId)}`,
    "GET",
    token
  );
}


export function cambiarEstadoEstudiante(token, id, activo) {
  return solicitudEstudiantes(
    `/${encodeURIComponent(id)}/estado`,
    "PATCH",
    token,
    { activo },
  );
}

// ===============================
// GESTION DE MATRICULAS
// ===============================

async function solicitudMatricula(ruta, metodo, token, datos) {
  const respuesta = await fetch(`${API_URL}/matriculas${ruta}`, {
    method: metodo,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(datos ? { "Content-Type": "application/json" } : {}),
    },
    ...(datos ? { body: JSON.stringify(datos) } : {}),
  });

  const resultado = await respuesta.json().catch(() => ({}));

  if (!respuesta.ok) {
    if (respuesta.status === 401) {
      throw new Error("Tu sesion expiro. Vuelve a iniciar sesion.");
    }

    if (respuesta.status === 403) {
      throw new Error("No tienes permisos para gestionar matriculas.");
    }

    throw new Error(
      resultado.mensaje ||
        `No se pudo completar la operacion (${respuesta.status})`,
    );
  }

  return resultado;
}

export function obtenerMatriculasPorEstudiante(token, estudianteId) {
  return solicitudMatricula(
    `/estudiante/${encodeURIComponent(estudianteId)}`,
    "GET",
    token,
  );
}

export function obtenerMisMatriculas(token) {
  return solicitudMatricula("/mias", "GET", token);
}

export function matricularme(token, cursoId) {
  return solicitudMatricula("/mias", "POST", token, { cursoId });
}

export function obtenerReporteMatriculas(token, periodo) {
  const filtro = periodo ? `?periodo=${encodeURIComponent(periodo)}` : "";
  return solicitudMatricula(`/reporte${filtro}`, "GET", token);
}

export function obtenerPeriodosMatricula(token) {
  return solicitudMatricula("/periodos", "GET", token);
}

export function registrarMatricula(token, datos) {
  return solicitudMatricula("", "POST", token, datos);
}

export function anularMatricula(token, id) {
  return solicitudMatricula(`/${encodeURIComponent(id)}/anular`, "PUT", token);
}

// ===============================
// GESTION DE CURSOS
// ===============================

async function solicitudCursos(ruta, metodo, token, datos) {
  const respuesta = await fetch(`${API_URL}/cursos${ruta}`, {
    method: metodo,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(datos ? { "Content-Type": "application/json" } : {}),
    },
    ...(datos ? { body: JSON.stringify(datos) } : {}),
  });

  const resultado = await respuesta.json().catch(() => ({}));

  if (!respuesta.ok) {
    if (respuesta.status === 401) {
      throw new Error("Tu sesion expiro. Vuelve a iniciar sesion.");
    }

    if (respuesta.status === 403) {
      throw new Error("No tienes permisos para esta accion sobre cursos.");
    }

    throw new Error(
      resultado.message ||
        resultado.mensaje ||
        `No se pudo completar la operacion (${respuesta.status})`,
    );
  }

  return resultado;
}

export function obtenerCursos(token) {
  return solicitudCursos("", "GET", token);
}

export function obtenerCurso(token, id) {
  return solicitudCursos(`/${encodeURIComponent(id)}`, "GET", token);
}

export function obtenerCursosPorCiclo(token, ciclo) {
  return solicitudCursos(`/ciclo/${encodeURIComponent(ciclo)}`, "GET", token);
}

export function obtenerCursosPorDocente(token, docenteId) {
  return solicitudCursos(
    `/docente/${encodeURIComponent(docenteId)}`,
    "GET",
    token,
  );
}

export function consultarCursosDisponibles(token, datos) {
  return solicitudCursos("/disponibles", "POST", token, datos);
}

export function crearCurso(token, datos) {
  return solicitudCursos("", "POST", token, datos);
}

export function editarCurso(token, id, datos) {
  return solicitudCursos(`/${encodeURIComponent(id)}`, "PUT", token, datos);
}

export function asignarDocenteCurso(token, id, datos) {
  return solicitudCursos(
    `/${encodeURIComponent(id)}/docente`,
    "PUT",
    token,
    datos,
  );
}

export function cancelarCurso(token, id, datos) {
  return solicitudCursos(
    `/${encodeURIComponent(id)}/cancelar`,
    "POST",
    token,
    datos,
  );
}

export function darDeBajaCurso(token, id) {
  return solicitudCursos(`/${encodeURIComponent(id)}`, "DELETE", token);
}

// ===============================
// FINANZAS
// ===============================

async function solicitudFinanzas(ruta, metodo, token, datos) {
  const respuesta = await fetch(`${API_URL}/finanzas${ruta}`, {
    method: metodo,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(datos ? { "Content-Type": "application/json" } : {}),
    },
    ...(datos ? { body: JSON.stringify(datos) } : {}),
  });

  const resultado = await respuesta.json().catch(() => ({}));

  if (!respuesta.ok) {
    if (respuesta.status === 401) {
      throw new Error("Tu sesion expiro. Vuelve a iniciar sesion.");
    }

    if (respuesta.status === 403) {
      throw new Error("No tienes permisos para esta accion en finanzas.");
    }

    throw new Error(
      resultado.mensaje ||
        resultado.message ||
        `No se pudo completar la operacion (${respuesta.status})`,
    );
  }

  return resultado;
}

// Estudiante: solo ve y paga lo suyo
export function obtenerMisDeudas(token) {
  return solicitudFinanzas("/mis/deudas", "GET", token);
}

export function obtenerMiResumenFinanzas(token) {
  return solicitudFinanzas("/mis/resumen", "GET", token);
}

export function obtenerMisComprobantes(token) {
  return solicitudFinanzas("/mis/comprobantes", "GET", token);
}

export function pagarCuota(token, datos) {
  return solicitudFinanzas("/mis/pagos", "POST", token, datos);
}

// Precio de cada curso (lo ve cualquier usuario autenticado)
export function obtenerPrecios(token) {
  return solicitudFinanzas("/precios", "GET", token);
}

// Secretaria y administrador
export function obtenerResumenGeneral(token) {
  return solicitudFinanzas("/resumen-general", "GET", token);
}

export function sincronizarDeudasEstudiante(token, estudianteId) {
  return solicitudFinanzas(
    `/estudiantes/${encodeURIComponent(estudianteId)}/sincronizar`,
    "POST",
    token,
  );
}

export function obtenerDeudasEstudiante(token, estudianteId) {
  return solicitudFinanzas(
    `/deudas/estudiante/${encodeURIComponent(estudianteId)}`,
    "GET",
    token,
  );
}

export function obtenerComprobantesEstudiante(token, estudianteId) {
  return solicitudFinanzas(
    `/comprobantes/estudiante/${encodeURIComponent(estudianteId)}`,
    "GET",
    token,
  );
}

export function crearDeudaManual(token, datos) {
  return solicitudFinanzas("/deudas", "POST", token, datos);
}

export function aplicarDescuentoDeuda(token, deudaId, datos) {
  return solicitudFinanzas(
    `/deudas/${encodeURIComponent(deudaId)}/descuento`,
    "POST",
    token,
    datos,
  );
}

export function cobrarDeuda(token, datos) {
  return solicitudFinanzas("/pagos", "POST", token, datos);
}

export function fijarTarifaCurso(token, cursoId, precio) {
  return solicitudFinanzas(
    `/tarifas/${encodeURIComponent(cursoId)}`,
    "PUT",
    token,
    { precio },
  );
}

export function quitarTarifaCurso(token, cursoId) {
  return solicitudFinanzas(
    `/tarifas/${encodeURIComponent(cursoId)}`,
    "DELETE",
    token,
  );
}
