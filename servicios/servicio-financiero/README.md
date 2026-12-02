# servicio-financiero

Microservicio financiero del sistema universitario SOA. Java 21 + Spring Boot 4.1.2 + MongoDB. Puerto 8084.
Se accede por el API Gateway: `/api/finanzas/**`.

## Que hace

- Calcula el **precio de cada curso**: tarifa propia o `creditos x precio por credito`.
- Cuando un estudiante se matricula, genera sus **cuotas** (por defecto 3, una por mes) leyendo la matricula real del servicio de matricula. No hace falta que matricula llame a finanzas.
- El estudiante ve sus deudas, **paga una cuota** y obtiene su **comprobante**.
- Secretaria/Administrador cobran en caja, aplican descuentos, crean deudas manuales (pension, otros) y definen tarifas.
- Si una matricula se anula, se eliminan sus cuotas que no tengan pagos.

## Integracion con otros servicios

| Servicio | Para que lo usa | Variable |
|---|---|---|
| Estudiantes | Saber que estudiante es el usuario que inicio sesion | `ESTUDIANTE_URL` (8082) |
| Matricula | Leer las matriculas (`/mias` o `/estudiante/{id}`) | `MATRICULA_URL` (8085) |
| Cursos | Leer creditos, codigo y nombre del curso | `CURSO_URL` (8083) |
| Autenticacion | Validar el token JWT | `AUTH_URL` (8081) |

Reenvia el token del usuario a esos servicios. No modifica sus datos.

## Configuracion

| Variable | Defecto | Descripcion |
|---|---|---|
| `MONGODB_URI` | `mongodb://localhost:27017/financiero_db` | Base de datos |
| `PRECIO_POR_CREDITO` | `150` | Precio por credito (S/) |
| `CUOTAS_POR_CURSO` | `3` | Cuotas en que se divide cada curso |

Fecha de la primera cuota: 7 dias despues de la matricula; las demas, una por mes.

## Endpoints

### Estudiante (rol ESTUDIANTE) — `/api/finanzas/mis`

| Metodo | Ruta | Descripcion |
|---|---|---|
| GET | `/deudas?estado=` | Sus deudas (genera las cuotas de matriculas nuevas) |
| GET | `/resumen` | Total pendiente, vencido y proximo vencimiento |
| POST | `/pagos` | Paga una cuota: `{ "deudaId", "monto", "metodo" }` |
| GET | `/pagos` | Sus pagos |
| GET | `/comprobantes` | Sus comprobantes |

Reglas: solo puede pagar deudas suyas, no puede pagar mas que el saldo y debe pagar antes las cuotas anteriores del mismo curso.
El pago es una **simulacion academica**: no hay pasarela de pago real.

### Precios (cualquier usuario autenticado)

| Metodo | Ruta | Descripcion |
|---|---|---|
| GET | `/api/finanzas/precios` | Cursos con su precio y si es tarifa propia |

### Secretaria y Administrador

| Metodo | Ruta | Descripcion |
|---|---|---|
| POST | `/deudas` | Crear deuda manual (pension, otros) |
| GET | `/deudas/{id}` | Ver una deuda |
| GET | `/deudas/estudiante/{estudianteId}?estado=` | Deudas de un estudiante |
| POST | `/deudas/{id}/descuento` | Aplicar descuento: `{ "monto", "motivo" }` |
| POST | `/estudiantes/{estudianteId}/sincronizar` | Generar cuotas pendientes desde sus matriculas |
| GET | `/estudiantes/{estudianteId}/resumen` | Resumen del estudiante |
| GET | `/resumen-general` | Totales por cobrar, vencido y cobrado |
| POST | `/pagos` | Cobrar en caja |
| GET | `/pagos/estudiante/{estudianteId}` | Pagos de un estudiante |
| GET | `/comprobantes/{numero}` | Ver un comprobante |
| GET | `/comprobantes/estudiante/{estudianteId}` | Comprobantes de un estudiante |
| PUT | `/tarifas/{cursoId}` | Fijar precio propio: `{ "precio": 450 }` |
| DELETE | `/tarifas/{cursoId}` | Volver al precio por creditos |

Cambiar una tarifa afecta solo a las matriculas nuevas; las cuotas ya generadas no cambian.

## Estados de una deuda

Se calculan al consultar: `PAGADA` (saldo 0), `VENCIDA` (fecha pasada), `PARCIAL` (pago parcial) o `PENDIENTE`.

## Ejemplo

```
POST /api/finanzas/mis/pagos
{ "deudaId": "6afdcf710e6e9be0c29af15c", "monto": 150.00, "metodo": "YAPE" }
```
Respuesta `201`: `{ "pago": {...}, "comprobante": { "numero": "CMP-2026-A1B2C3D4", ... } }`
