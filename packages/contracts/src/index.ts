/**
 * Contratos de entrada de la API. La web usa los mismos esquemas para validar
 * formularios antes de enviar, así los mensajes de error son idénticos.
 */

import { z } from 'zod';
import { esFechaValida, esHoraValida } from '@canchas/core';

// ---------- Primitivos ----------

export const zFecha = z.string().refine(esFechaValida, 'Fecha inválida (formato AAAA-MM-DD)');
export const zHora = z.string().refine(esHoraValida, 'Hora inválida (formato HH:mm)');
export const zId = z.string().min(1).max(64);
export const zMonto = z.number().int('El monto va en pesos enteros').nonnegative();
const texto = (max: number) => z.string().trim().max(max);

export const TIPOS_CANCHA = ['F5', 'F6', 'F7', 'F9', 'F11'] as const;
export const MEDIOS_PAGO = ['efectivo', 'transferencia', 'mercado-pago', 'tarjeta', 'cuenta-corriente'] as const;
export const TIPOS_OCUPACION = ['turno', 'torneo', 'escuelita', 'bloqueo'] as const;

// ---------- Sesión ----------

export const SesionEntrada = z.object({
  usuarioId: zId,
  pin: z.string().regex(/^\d{4,6}$/, 'El PIN tiene de 4 a 6 números'),
});

// ---------- Predio y tarifas ----------

const zMesDia = z.string().regex(/^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, 'Formato MM-DD');

export const FranjaNocturna = z.object({
  nombre: texto(30).min(1),
  temporada: z.object({ desde: zMesDia, hasta: zMesDia }),
  dias: z.array(z.number().int().min(0).max(6)).max(7).optional(),
  desde: zHora,
  hastaMadrugada: zHora.optional(),
});

export const ConfigTarifas = z.object({
  nocturnaActiva: z.boolean(),
  franjasNocturnas: z.array(FranjaNocturna).max(12),
  reglaCruce: z.enum(['hora-inicio', 'prorrateo']),
});

const LOGO_MAX = 300_000; // ~220 KB de imagen en data URL

export const PredioParche = z
  .object({
    nombre: texto(60).min(1),
    subtitulo: texto(80).nullable(),
    logo: z
      .string()
      .max(LOGO_MAX, 'El logo es demasiado pesado (máx. ~220 KB)')
      .regex(/^data:image\/(png|jpeg|webp|svg\+xml);base64,/, 'El logo tiene que ser PNG, JPG, WEBP o SVG')
      .nullable(),
    caracteristica: z.string().regex(/^[1-9]\d{1,3}$/, 'Característica sin 0, ej. 341'),
    direccion: texto(120).nullable(),
    aperturaDesde: zHora,
    aperturaHasta: zHora,
    duracionTurnoMin: z.number().int().min(30).max(180).multipleOf(15),
    tarifas: ConfigTarifas,
    plantillaWhatsapp: texto(500).min(10),
    carpetaRespaldo: texto(300).nullable(),
  })
  .partial();

// ---------- Instalación inicial ----------

export const InstalacionEntrada = z.object({
  predio: z.object({
    nombre: texto(60).min(1, 'Ingresá el nombre del predio'),
    caracteristica: z.string().regex(/^[1-9]\d{1,3}$/, 'Característica sin 0, ej. 341'),
  }),
  admin: z.object({
    nombre: texto(40).min(1, 'Ingresá tu nombre'),
    pin: z.string().regex(/^\d{4,6}$/, 'El PIN tiene de 4 a 6 números'),
  }),
});

// ---------- Canchas ----------

export const CanchaEntrada = z.object({
  nombre: texto(40).min(1, 'Ingresá el nombre de la cancha'),
  tipo: z.enum(TIPOS_CANCHA),
  precioHora: zMonto,
  precioHoraNocturna: zMonto.nullable().optional(),
  componentes: z.array(zId).max(4).default([]),
  planoX: z.number().int().min(0).max(5000).optional(),
  planoY: z.number().int().min(0).max(5000).optional(),
  planoRotacion: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]).optional(),
  orden: z.number().int().min(0).max(999).optional(),
});
export const CanchaParche = CanchaEntrada.partial().extend({ activa: z.boolean().optional() });

// ---------- Turnos ----------

const zDuracion = z.number().int().min(15).max(240).multipleOf(15, 'La duración va de a 15 minutos');

export const ClienteRapido = z.object({
  telefono: z.string().trim().min(6, 'Ingresá un teléfono válido').max(30),
  nombre: texto(80).min(1, 'Ingresá un nombre'),
  email: z.email('Email inválido').optional(),
});

export const TurnoEntrada = z
  .object({
    canchaId: zId,
    fecha: zFecha,
    inicio: zHora,
    duracionMin: zDuracion,
    tipo: z.enum(TIPOS_OCUPACION).default('turno'),
    cliente: ClienteRapido.optional(),
    etiqueta: texto(60).optional(),
    notas: texto(300).optional(),
    /** Solo para torneo, escuelita o bloqueo: los turnos comunes se cotizan con las tarifas. */
    precio: zMonto.optional(),
  })
  .superRefine((t, ctx) => {
    if (t.tipo === 'turno' && !t.cliente) {
      ctx.addIssue({ code: 'custom', path: ['cliente'], message: 'Un turno necesita teléfono y nombre del cliente' });
    }
    if (t.tipo !== 'turno' && !t.etiqueta) {
      ctx.addIssue({ code: 'custom', path: ['etiqueta'], message: 'Indicá el nombre (torneo, escuelita o motivo del bloqueo)' });
    }
    if (t.tipo === 'turno' && t.precio !== undefined) {
      ctx.addIssue({ code: 'custom', path: ['precio'], message: 'El precio de un turno sale de las tarifas' });
    }
  });

export const TurnoParche = z
  .object({ canchaId: zId, fecha: zFecha, inicio: zHora, duracionMin: zDuracion, notas: texto(300) })
  .partial()
  .refine((p) => Object.keys(p).length > 0, 'No hay cambios');

export const CambioEstadoTurno = z.object({
  estado: z.enum(['en-juego', 'finalizado', 'cancelado', 'ausente']),
});

export const RangoFechas = z
  .object({ desde: zFecha, hasta: zFecha })
  .refine((r) => r.desde <= r.hasta, 'La fecha "desde" no puede ser posterior a "hasta"');

// ---------- Caja ----------

export const PagoEntrada = z.object({
  monto: zMonto.positive('El monto tiene que ser mayor a 0'),
  medio: z.enum(MEDIOS_PAGO),
  concepto: texto(80).optional(),
});

export const VentaEntrada = PagoEntrada.extend({ concepto: texto(80).min(1, 'Indicá qué se vendió') });

export const AnulacionEntrada = z.object({ motivo: texto(200).min(3, 'Indicá el motivo de la anulación') });

// ---------- Cantina (módulo Caja) ----------

export const ProductoEntrada = z.object({
  nombre: texto(40).min(1, 'Ingresá el nombre del producto'),
  categoria: texto(30).min(1).default('Bebidas'),
  precio: zMonto.positive('El precio tiene que ser mayor a 0'),
  /** null = sin control de stock. */
  stock: z.number().int().min(0, 'El stock no puede ser negativo').nullable().default(null),
  stockMinimo: z.number().int().min(0).default(0),
});
export const ProductoParche = z
  .object({
    nombre: texto(40).min(1),
    categoria: texto(30).min(1),
    precio: zMonto.positive('El precio tiene que ser mayor a 0'),
    stockMinimo: z.number().int().min(0),
    activo: z.boolean(),
    /** Pasar de "con control" a "sin control" o al revés. */
    controlarStock: z.boolean(),
  })
  .partial()
  .refine((p) => Object.keys(p).length > 0, 'No hay cambios');

/** Reposición (+) o ajuste por rotura/consumo (−). Siempre con motivo. */
export const AjusteStock = z.object({
  cantidad: z.number().int().refine((n) => n !== 0, 'La cantidad no puede ser 0').refine((n) => Math.abs(n) <= 10_000, 'Cantidad demasiado grande'),
  motivo: texto(80).min(3, 'Indicá el motivo (reposición, rotura…)'),
});

export const VentaCantinaEntrada = z.object({
  items: z.array(z.object({ productoId: zId, cantidad: z.number().int().min(1).max(500) })).min(1, 'Agregá al menos un producto').max(50),
  medio: z.enum(MEDIOS_PAGO),
});

// ---------- Lista de espera ----------

export const EsperaEntrada = z
  .object({
    fecha: zFecha,
    inicio: zHora,
    duracionMin: zDuracion,
    canchaId: zId.optional(),
    tipoCancha: z.enum(TIPOS_CANCHA).optional(),
    nombre: texto(80).min(1, 'Ingresá un nombre'),
    telefono: z.string().trim().min(6, 'Ingresá un teléfono válido').max(30),
    notas: texto(200).optional(),
  })
  .refine((e) => !(e.canchaId && e.tipoCancha), { path: ['tipoCancha'], message: 'Elegí una cancha o un tipo, no los dos' });

export const EstadoEsperaEntrada = z.object({ estado: z.enum(['esperando', 'avisado', 'resuelto', 'descartado']) });

// ---------- Usuarios ----------

export const UsuarioEntrada = z.object({
  nombre: texto(40).min(1),
  rol: z.enum(['admin', 'empleado']),
  pin: z.string().regex(/^\d{4,6}$/, 'El PIN tiene de 4 a 6 números'),
});
export const UsuarioParche = UsuarioEntrada.partial().extend({ activo: z.boolean().optional() });

// ---------- Torneos ----------

const zColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Color inválido');
export const DESEMPATES = ['diferencia-gol', 'goles-favor', 'entre-si', 'fair-play'] as const;

export const JugadorEntrada = z.object({
  nombre: texto(40).min(1, 'Ingresá el nombre del jugador'),
  apellido: texto(40).min(1, 'Ingresá el apellido del jugador'),
  dni: z.string().regex(/^\d{7,9}$/, 'DNI de 7 a 9 números').optional(),
  dorsal: z.number().int().min(0).max(99).optional(),
});
export const JugadorParche = JugadorEntrada.partial().extend({ activo: z.boolean().optional() });

export const EquipoEntrada = z.object({
  nombre: texto(40).min(1, 'Todos los equipos necesitan nombre'),
  colorPrimario: zColor,
  colorSecundario: zColor,
  capitan: texto(60).optional(),
  telefonoCapitan: texto(30).optional(),
  jugadores: z.array(JugadorEntrada).max(30).default([]),
});

export const TorneoEntrada = z
  .object({
    nombre: texto(60).min(1, 'Ingresá el nombre del torneo'),
    formato: z.enum(['liga', 'copa', 'grupos']),
    trofeo: z.enum(['copa', 'escudo', 'medalla']).default('copa'),
    modalidad: z.enum(TIPOS_CANCHA),
    idaVuelta: z.boolean().default(false),
    duracionPartidoMin: z.number().int().min(20).max(120).default(50),
    puntos: z.object({ victoria: z.number().int().min(1).max(5), empate: z.number().int().min(0).max(3), derrota: z.number().int().min(0).max(1) }).default({ victoria: 3, empate: 1, derrota: 0 }),
    desempates: z.array(z.enum(DESEMPATES)).max(4).default(['diferencia-gol', 'goles-favor', 'entre-si', 'fair-play']),
    sanciones: z
      .object({ amarillasParaSuspension: z.number().int().min(0).max(10), partidosPorAcumulacion: z.number().int().min(0).max(5), partidosPorRoja: z.number().int().min(0).max(10) })
      .default({ amarillasParaSuspension: 5, partidosPorAcumulacion: 1, partidosPorRoja: 1 }),
    cantidadGrupos: z.number().int().min(2).max(8).optional(),
    clasificanPorGrupo: z.number().int().min(1).max(4).optional(),
    premios: texto(300).optional(),
    /** Lo que paga cada equipo para anotarse. */
    precioInscripcion: zMonto.positive('La inscripción tiene que ser mayor a 0').optional(),
    usarCredenciales: z.boolean().default(false),
    equipos: z.array(EquipoEntrada).min(2, 'Hacen falta al menos 2 equipos').max(32),
  })
  .superRefine((t, ctx) => {
    const nombres = t.equipos.map((e) => e.nombre.trim().toLowerCase());
    if (new Set(nombres).size !== nombres.length) ctx.addIssue({ code: 'custom', path: ['equipos'], message: 'Hay dos equipos con el mismo nombre' });
    if (t.formato === 'grupos' && !t.cantidadGrupos) ctx.addIssue({ code: 'custom', path: ['cantidadGrupos'], message: 'Indicá la cantidad de grupos' });
  });

export const TorneoParche = z
  .object({
    nombre: texto(60).min(1),
    premios: texto(300).nullable(),
    precioInscripcion: zMonto.positive('La inscripción tiene que ser mayor a 0').nullable(),
    usarCredenciales: z.boolean(),
  })
  .partial()
  .refine((p) => Object.keys(p).length > 0, 'No hay cambios');

export const ArbitroEntrada = z.object({
  nombre: texto(80).min(1, 'Ingresá el nombre del árbitro'),
  telefono: z.string().trim().max(30).optional(),
});

/** Los árbitros que dirigen una fecha completa y lo que cobra cada uno. */
export const DesignarArbitros = z.object({
  arbitros: z
    .array(z.object({ arbitroId: zId, honorario: zMonto.min(0) }))
    .max(10)
    .refine((a) => new Set(a.map((x) => x.arbitroId)).size === a.length, 'Hay un árbitro repetido'),
});

/** Cobrar una inscripción o pagarle a un árbitro: solo hace falta el medio. */
export const MedioEntrada = z.object({ medio: z.enum(MEDIOS_PAGO) });

export const ProgramarFecha = z.object({
  ronda: z.number().int().min(1),
  fecha: zFecha,
  canchas: z.array(zId).min(1, 'Elegí al menos una cancha'),
  desde: zHora,
  hasta: zHora,
});

export const ResultadoEntrada = z.object({
  golesLocal: z.number().int().min(0).max(99),
  golesVisitante: z.number().int().min(0).max(99),
  penalesLocal: z.number().int().min(0).max(50).optional(),
  penalesVisitante: z.number().int().min(0).max(50).optional(),
  eventos: z.array(z.object({ jugadorId: zId, tipo: z.enum(['gol', 'amarilla', 'roja']) })).max(200).default([]),
});

export const AcreditarEntrada = z.object({ codigo: z.string().trim().min(5).max(200) });

// ---------- Licencia y demo ----------

export const LicenciaEntrada = z.object({ codigo: z.string().trim().min(10).max(4000) });

export const PlanDemo = z.object({
  plan: z.enum(['basico', 'pro']),
  modulos: z.array(z.enum(['torneos', 'caja'])).max(2),
});

export type TSesionEntrada = z.infer<typeof SesionEntrada>;
export type TPredioParche = z.infer<typeof PredioParche>;
export type TCanchaEntrada = z.infer<typeof CanchaEntrada>;
export type TTurnoEntrada = z.infer<typeof TurnoEntrada>;
export type TTurnoParche = z.infer<typeof TurnoParche>;
export type TPagoEntrada = z.infer<typeof PagoEntrada>;
export type TPlanDemo = z.infer<typeof PlanDemo>;
export type TTorneoEntrada = z.infer<typeof TorneoEntrada>;
export type TResultadoEntrada = z.infer<typeof ResultadoEntrada>;
export { z };
