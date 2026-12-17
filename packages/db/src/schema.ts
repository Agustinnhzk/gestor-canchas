/**
 * Schema SQLite del gestor de canchas.
 *
 * Convenciones (ver docs/adr/0004-base-de-datos.md):
 * - IDs UUIDv7 generados en la app: se pueden crear datos offline sin colisiones.
 * - Fechas del dominio como texto local del predio ('YYYY-MM-DD', 'HH:mm').
 * - Marcas de tiempo técnicas en ISO 8601 UTC.
 * - Montos en pesos enteros.
 * - Borrado lógico (`eliminado_en`) en todo lo que se sincroniza.
 */

import { sql } from 'drizzle-orm';
import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import type { ConfigTarifas, Desempate, EstadoTurno, Fase, FormatoTorneo, Origen, TipoEvento, TipoOcupacion } from '@canchas/core';

const marcas = {
  creadoEn: text('creado_en').notNull().default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`),
  actualizadoEn: text('actualizado_en').notNull().default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`),
};

/** Configuración del predio (una sola fila, id = 'predio'). */
export const predio = sqliteTable('predio', {
  id: text('id').primaryKey(),
  nombre: text('nombre').notNull(),
  subtitulo: text('subtitulo'),
  /** Logo como data URL (la app es offline: no depende de archivos externos). */
  logo: text('logo'),
  /** Característica telefónica sin 0, ej. '341'. */
  caracteristica: text('caracteristica').notNull(),
  direccion: text('direccion'),
  aperturaDesde: text('apertura_desde').notNull().default('09:00'),
  aperturaHasta: text('apertura_hasta').notNull().default('00:00'),
  duracionTurnoMin: integer('duracion_turno_min').notNull().default(60),
  tarifas: text('tarifas', { mode: 'json' }).$type<ConfigTarifas>().notNull(),
  plantillaWhatsapp: text('plantilla_whatsapp').notNull(),
  /** Código de licencia firmado (ver @canchas/core licencias). */
  licencia: text('licencia'),
  /** Clave (hex) para firmar las credenciales QR de los jugadores. Se genera sola. */
  secretoQr: text('secreto_qr'),
  /** Carpeta extra donde copiar los respaldos (pendrive, Google Drive sincronizado…). */
  carpetaRespaldo: text('carpeta_respaldo'),
  ...marcas,
});

export type RolUsuario = 'admin' | 'empleado';

export const usuarios = sqliteTable('usuarios', {
  id: text('id').primaryKey(),
  nombre: text('nombre').notNull(),
  rol: text('rol').$type<RolUsuario>().notNull(),
  /** scrypt: 'salt:hash' en hex. */
  pinHash: text('pin_hash').notNull(),
  activo: integer('activo', { mode: 'boolean' }).notNull().default(true),
  ...marcas,
});

export type TipoCancha = 'F5' | 'F6' | 'F7' | 'F9' | 'F11';

export const canchas = sqliteTable('canchas', {
  id: text('id').primaryKey(),
  nombre: text('nombre').notNull(),
  tipo: text('tipo').$type<TipoCancha>().notNull(),
  precioHora: integer('precio_hora').notNull(),
  precioHoraNocturna: integer('precio_hora_nocturna'),
  /** IDs de las canchas físicas que la forman (cancha compuesta). */
  componentes: text('componentes', { mode: 'json' }).$type<string[]>().notNull().default(sql`'[]'`),
  /** Posición en el plano del predio. */
  planoX: integer('plano_x').notNull().default(20),
  planoY: integer('plano_y').notNull().default(20),
  planoRotacion: integer('plano_rotacion').notNull().default(0),
  orden: integer('orden').notNull().default(0),
  activa: integer('activa', { mode: 'boolean' }).notNull().default(true),
  ...marcas,
  eliminadoEn: text('eliminado_en'),
});

export const clientes = sqliteTable(
  'clientes',
  {
    id: text('id').primaryKey(),
    nombre: text('nombre').notNull(),
    /** Teléfono normalizado de 10 dígitos (área + número). */
    telefono: text('telefono').notNull(),
    email: text('email'),
    ausencias: integer('ausencias').notNull().default(0),
    aceptaPromos: integer('acepta_promos', { mode: 'boolean' }).notNull().default(false),
    notas: text('notas'),
    ...marcas,
    eliminadoEn: text('eliminado_en'),
  },
  (t) => [uniqueIndex('clientes_telefono_uq').on(t.telefono)],
);

export const turnos = sqliteTable(
  'turnos',
  {
    id: text('id').primaryKey(),
    canchaId: text('cancha_id')
      .notNull()
      .references(() => canchas.id),
    clienteId: text('cliente_id').references(() => clientes.id),
    fecha: text('fecha').notNull(),
    inicio: text('inicio').notNull(),
    duracionMin: integer('duracion_min').notNull(),
    tipo: text('tipo').$type<TipoOcupacion>().notNull(),
    estado: text('estado').$type<EstadoTurno>().notNull(),
    /** Precio calculado al reservar (no cambia si después cambian las tarifas). */
    precio: integer('precio').notNull(),
    /** Etiqueta libre: nombre del torneo, de la escuelita, motivo de bloqueo. */
    etiqueta: text('etiqueta'),
    notas: text('notas'),
    recordatorioEnviado: integer('recordatorio_enviado', { mode: 'boolean' }).notNull().default(false),
    creadoPor: text('creado_por').references(() => usuarios.id),
    ...marcas,
    eliminadoEn: text('eliminado_en'),
  },
  (t) => [index('turnos_fecha_idx').on(t.fecha), index('turnos_cancha_fecha_idx').on(t.canchaId, t.fecha)],
);

/** Productos de la cantina (módulo Caja). stock null = sin control (ej. alquiler de pecheras). */
export const productos = sqliteTable('productos', {
  id: text('id').primaryKey(),
  nombre: text('nombre').notNull(),
  categoria: text('categoria').notNull().default('Bebidas'),
  precio: integer('precio').notNull(),
  stock: integer('stock'),
  stockMinimo: integer('stock_minimo').notNull().default(0),
  activo: integer('activo', { mode: 'boolean' }).notNull().default(true),
  orden: integer('orden').notNull().default(0),
  ...marcas,
  eliminadoEn: text('eliminado_en'),
});

export type EstadoEspera = 'esperando' | 'avisado' | 'resuelto' | 'descartado';

/** Lista de espera: gente que quería un horario ocupado. canchaId null = cualquier cancha de ese tipo. */
export const espera = sqliteTable(
  'espera',
  {
    id: text('id').primaryKey(),
    fecha: text('fecha').notNull(),
    inicio: text('inicio').notNull(),
    duracionMin: integer('duracion_min').notNull(),
    canchaId: text('cancha_id').references(() => canchas.id),
    /** Si no eligió cancha: el tipo que busca (F5, F7…). */
    tipoCancha: text('tipo_cancha'),
    nombre: text('nombre').notNull(),
    telefono: text('telefono').notNull(),
    notas: text('notas'),
    estado: text('estado').$type<EstadoEspera>().notNull().default('esperando'),
    creadoPor: text('creado_por').references(() => usuarios.id),
    ...marcas,
  },
  (t) => [index('espera_fecha_idx').on(t.fecha)],
);

export type MedioPago = 'efectivo' | 'transferencia' | 'mercado-pago' | 'tarjeta' | 'cuenta-corriente';

export const pagos = sqliteTable(
  'pagos',
  {
    id: text('id').primaryKey(),
    turnoId: text('turno_id').references(() => turnos.id),
    concepto: text('concepto').notNull(),
    monto: integer('monto').notNull(),
    medio: text('medio').$type<MedioPago>().notNull(),
    usuarioId: text('usuario_id')
      .notNull()
      .references(() => usuarios.id),
    /** Fecha local del predio, para agrupar la caja del día. */
    fecha: text('fecha').notNull(),
    hora: text('hora').notNull(),
    /** Venta de cantina: qué producto y cuántos (para devolver el stock si se anula). */
    productoId: text('producto_id').references(() => productos.id),
    cantidad: integer('cantidad'),
    /** Inscripción de un equipo a un torneo. */
    equipoId: text('equipo_id').references(() => equipos.id),
    anulado: integer('anulado', { mode: 'boolean' }).notNull().default(false),
    motivoAnulacion: text('motivo_anulacion'),
    ...marcas,
  },
  (t) => [index('pagos_fecha_idx').on(t.fecha), index('pagos_turno_idx').on(t.turnoId)],
);

/** Registro de auditoría: solo se inserta, nunca se modifica. */
export const auditoria = sqliteTable(
  'auditoria',
  {
    id: text('id').primaryKey(),
    usuarioId: text('usuario_id').references(() => usuarios.id),
    accion: text('accion').notNull(),
    entidad: text('entidad').notNull(),
    entidadId: text('entidad_id'),
    antes: text('antes', { mode: 'json' }),
    despues: text('despues', { mode: 'json' }),
    creadoEn: marcas.creadoEn,
  },
  (t) => [index('auditoria_entidad_idx').on(t.entidad, t.entidadId)],
);

// ---------------------------------------------------------------------------
// Torneos
// ---------------------------------------------------------------------------

export type TrofeoTorneo = 'copa' | 'escudo' | 'medalla';

export const torneos = sqliteTable('torneos', {
  id: text('id').primaryKey(),
  nombre: text('nombre').notNull(),
  formato: text('formato').$type<FormatoTorneo>().notNull(),
  trofeo: text('trofeo').$type<TrofeoTorneo>().notNull().default('copa'),
  modalidad: text('modalidad').$type<TipoCancha>().notNull(),
  idaVuelta: integer('ida_vuelta', { mode: 'boolean' }).notNull().default(false),
  duracionPartidoMin: integer('duracion_partido_min').notNull().default(50),
  puntosVictoria: integer('puntos_victoria').notNull().default(3),
  puntosEmpate: integer('puntos_empate').notNull().default(1),
  puntosDerrota: integer('puntos_derrota').notNull().default(0),
  desempates: text('desempates', { mode: 'json' }).$type<Desempate[]>().notNull(),
  amarillasParaSuspension: integer('amarillas_para_suspension').notNull().default(5),
  partidosPorAcumulacion: integer('partidos_por_acumulacion').notNull().default(1),
  partidosPorRoja: integer('partidos_por_roja').notNull().default(1),
  cantidadGrupos: integer('cantidad_grupos'),
  clasificanPorGrupo: integer('clasifican_por_grupo'),
  premios: text('premios'),
  /** Lo que paga cada equipo para anotarse (null = sin inscripción). */
  precioInscripcion: integer('precio_inscripcion'),
  /** Credenciales con QR para acreditar jugadores (opcional por torneo). */
  usarCredenciales: integer('usar_credenciales', { mode: 'boolean' }).notNull().default(false),
  /** Equipos libres por fecha (cantidad impar): [{ronda, grupo, equipo}]. */
  libres: text('libres', { mode: 'json' }).$type<{ ronda: number; grupo: string | null; equipo: string }[]>().notNull().default(sql`'[]'`),
  estado: text('estado').$type<'en-curso' | 'finalizado'>().notNull().default('en-curso'),
  ...marcas,
  eliminadoEn: text('eliminado_en'),
});

export const equipos = sqliteTable(
  'equipos',
  {
    id: text('id').primaryKey(),
    torneoId: text('torneo_id').notNull().references(() => torneos.id),
    nombre: text('nombre').notNull(),
    colorPrimario: text('color_primario').notNull(),
    colorSecundario: text('color_secundario').notNull(),
    capitan: text('capitan'),
    telefonoCapitan: text('telefono_capitan'),
    orden: integer('orden').notNull().default(0),
    ...marcas,
  },
  (t) => [index('equipos_torneo_idx').on(t.torneoId)],
);

export const jugadores = sqliteTable(
  'jugadores',
  {
    id: text('id').primaryKey(),
    equipoId: text('equipo_id').notNull().references(() => equipos.id),
    nombre: text('nombre').notNull(),
    apellido: text('apellido').notNull(),
    /** Dato personal (Ley 25.326): nunca se muestra en vistas públicas ni va en el QR. */
    dni: text('dni'),
    dorsal: integer('dorsal'),
    activo: integer('activo', { mode: 'boolean' }).notNull().default(true),
    ...marcas,
  },
  (t) => [index('jugadores_equipo_idx').on(t.equipoId)],
);

export const partidos = sqliteTable(
  'partidos',
  {
    id: text('id').primaryKey(),
    torneoId: text('torneo_id').notNull().references(() => torneos.id),
    fase: text('fase').$type<Fase>().notNull(),
    grupo: text('grupo'),
    ronda: integer('ronda').notNull(),
    llave: integer('llave').notNull(),
    localId: text('local_id').references(() => equipos.id),
    visitanteId: text('visitante_id').references(() => equipos.id),
    origenLocal: text('origen_local', { mode: 'json' }).$type<Origen | null>(),
    origenVisitante: text('origen_visitante', { mode: 'json' }).$type<Origen | null>(),
    jugado: integer('jugado', { mode: 'boolean' }).notNull().default(false),
    golesLocal: integer('goles_local'),
    golesVisitante: integer('goles_visitante'),
    penalesLocal: integer('penales_local'),
    penalesVisitante: integer('penales_visitante'),
    /** Turno de la agenda que reserva la cancha para este partido. */
    turnoId: text('turno_id').references(() => turnos.id),
    ...marcas,
  },
  (t) => [index('partidos_torneo_idx').on(t.torneoId, t.ronda)],
);

export const eventos = sqliteTable(
  'eventos',
  {
    id: text('id').primaryKey(),
    partidoId: text('partido_id').notNull().references(() => partidos.id),
    jugadorId: text('jugador_id').notNull().references(() => jugadores.id),
    equipoId: text('equipo_id').notNull().references(() => equipos.id),
    tipo: text('tipo').$type<TipoEvento>().notNull(),
    creadoEn: marcas.creadoEn,
  },
  (t) => [index('eventos_partido_idx').on(t.partidoId)],
);

export const acreditaciones = sqliteTable('acreditaciones', {
  id: text('id').primaryKey(),
  torneoId: text('torneo_id').notNull().references(() => torneos.id),
  jugadorId: text('jugador_id').notNull().references(() => jugadores.id),
  fecha: text('fecha').notNull(),
  hora: text('hora').notNull(),
  habilitado: integer('habilitado', { mode: 'boolean' }).notNull(),
  usuarioId: text('usuario_id').references(() => usuarios.id),
  creadoEn: marcas.creadoEn,
});

export type Predio = typeof predio.$inferSelect;
export type Torneo = typeof torneos.$inferSelect;
export type Equipo = typeof equipos.$inferSelect;
export type Jugador = typeof jugadores.$inferSelect;
export type Partido = typeof partidos.$inferSelect;
export type Usuario = typeof usuarios.$inferSelect;
export type Cancha = typeof canchas.$inferSelect;
export type Cliente = typeof clientes.$inferSelect;
export type Turno = typeof turnos.$inferSelect;
export type Pago = typeof pagos.$inferSelect;
export type RegistroAuditoria = typeof auditoria.$inferSelect;

/** Árbitros de un torneo. */
export const arbitros = sqliteTable(
  'arbitros',
  {
    id: text('id').primaryKey(),
    torneoId: text('torneo_id').notNull().references(() => torneos.id),
    nombre: text('nombre').notNull(),
    telefono: text('telefono'),
    ...marcas,
    eliminadoEn: text('eliminado_en'),
  },
  (t) => [index('arbitros_torneo_idx').on(t.torneoId)],
);

/**
 * Árbitros designados para una fecha (ronda) del torneo, con lo que se les paga.
 * Cuando se les paga, el egreso queda en la caja (pagoId).
 */
export const designaciones = sqliteTable(
  'designaciones',
  {
    id: text('id').primaryKey(),
    torneoId: text('torneo_id').notNull().references(() => torneos.id),
    ronda: integer('ronda').notNull(),
    arbitroId: text('arbitro_id').notNull().references(() => arbitros.id),
    honorario: integer('honorario').notNull(),
    pagoId: text('pago_id').references(() => pagos.id),
    ...marcas,
  },
  (t) => [uniqueIndex('designaciones_unica').on(t.torneoId, t.ronda, t.arbitroId)],
);
