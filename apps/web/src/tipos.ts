/** Respuestas de la API (ver apps/api/README.md). */

export type Rol = 'admin' | 'empleado';
export interface Usuario {
  id: string;
  nombre: string;
  rol: Rol;
}

export type EstadoTurno = 'reservado' | 'en-juego' | 'finalizado' | 'cancelado' | 'ausente';
export type TipoOcupacion = 'turno' | 'torneo' | 'escuelita' | 'bloqueo';

export interface Turno {
  id: string;
  canchaId: string;
  cancha: string;
  fecha: string;
  inicio: string;
  duracionMin: number;
  tipo: TipoOcupacion;
  estado: EstadoTurno;
  precio: number;
  pagado: number;
  saldo: number;
  etiqueta: string | null;
  notas: string | null;
  recordatorioEnviado: boolean;
  clienteId: string | null;
  clienteNombre: string | null;
  clienteTelefono: string | null;
  clienteAusencias: number | null;
}

export interface Cancha {
  id: string;
  nombre: string;
  tipo: 'F5' | 'F6' | 'F7' | 'F9' | 'F11';
  precioHora: number;
  precioHoraNocturna: number | null;
  componentes: string[];
  planoX: number;
  planoY: number;
  planoRotacion: number;
  orden: number;
  activa: boolean;
}

export interface Agenda {
  fecha: string;
  canchas: Cancha[];
  turnos: Turno[];
  recordatoriosPendientes: number;
}

export interface FranjaNocturna {
  nombre: string;
  temporada: { desde: string; hasta: string };
  dias?: number[];
  desde: string;
  hastaMadrugada?: string;
}

export interface Predio {
  id: string;
  nombre: string;
  subtitulo: string | null;
  logo: string | null;
  caracteristica: string;
  direccion: string | null;
  aperturaDesde: string;
  aperturaHasta: string;
  duracionTurnoMin: number;
  tarifas: { nocturnaActiva: boolean; franjasNocturnas: FranjaNocturna[]; reglaCruce: 'hora-inicio' | 'prorrateo' };
  plantillaWhatsapp: string;
  carpetaRespaldo: string | null;
}

export interface Cliente {
  id: string;
  nombre: string;
  telefono: string;
  email: string | null;
  ausencias: number;
  aceptaPromos: boolean;
}

export interface FichaCliente extends Cliente {
  historial: { id: string; fecha: string; inicio: string; estado: EstadoTurno; precio: number; cancha: string }[];
  totalTurnos: number;
}

export type MedioPago = 'efectivo' | 'transferencia' | 'mercado-pago' | 'tarjeta' | 'cuenta-corriente';

export interface Caja {
  fecha: string;
  usuarioId: string | null;
  movimientos: {
    id: string;
    turnoId: string | null;
    concepto: string;
    monto: number;
    medio: MedioPago;
    hora: string;
    anulado: boolean;
    motivoAnulacion: string | null;
    usuarioId: string;
    usuario: string;
  }[];
  totales: Record<MedioPago, number>;
  total: number;
}

export interface EstadoLicencia {
  demo: boolean;
  /** Código de esta PC (solo en el programa instalado). */
  equipo: string | null;
  licencia: { plan: 'basico' | 'pro'; modulos: ('torneos' | 'caja')[]; soporte: string; soporteHasta: string; predio: string } | null;
  features: Record<string, boolean>;
}

export interface Salud {
  ok: boolean;
  version: string;
  demo: boolean;
  hoy: string;
  hora: string;
}

export interface Cotizacion {
  total: number;
  minutosDiurnos: number;
  minutosNocturnos: number;
  corte: string | null;
  detalle: string;
}

// ---------- Torneos ----------

export type FormatoTorneo = 'liga' | 'copa' | 'grupos';
export type TipoEvento = 'gol' | 'amarilla' | 'roja';

export interface ResumenTorneo {
  id: string;
  nombre: string;
  formato: FormatoTorneo;
  trofeo: 'copa' | 'escudo' | 'medalla';
  modalidad: string;
  estado: 'en-curso' | 'finalizado';
  equipos: number;
  partidos: number;
  jugados: number;
  usarCredenciales: boolean;
}

export interface EquipoTorneo {
  id: string;
  nombre: string;
  colorPrimario: string;
  colorSecundario: string;
  capitan: string | null;
  jugadores: number;
  inscripcion: { pagoId: string; monto: number; fecha: string } | null;
}

export interface Arbitro {
  id: string;
  nombre: string;
  telefono: string | null;
}

export interface Designacion {
  id: string;
  ronda: number;
  arbitroId: string;
  nombre: string;
  honorario: number;
  pagado: boolean;
}

export interface PartidoTorneo {
  id: string;
  fase: 'liga' | 'grupos' | 'playoff';
  grupo: string | null;
  ronda: number;
  llave: number;
  nombreRonda: string;
  localId: string | null;
  visitanteId: string | null;
  local: string | null;
  visitante: string | null;
  jugado: boolean;
  golesLocal: number | null;
  golesVisitante: number | null;
  penalesLocal: number | null;
  penalesVisitante: number | null;
  fecha: string | null;
  inicio: string | null;
  cancha: string | null;
  eventos: { jugadorId: string; equipoId: string; tipo: TipoEvento; jugador: string }[];
}

export interface FilaTablaVista {
  equipo: string;
  nombre: string;
  pj: number; pg: number; pe: number; pp: number; gf: number; gc: number; dg: number; pts: number;
  forma: ('G' | 'E' | 'P')[];
}

export interface VistaTorneo {
  torneo: ResumenTorneo & {
    idaVuelta: boolean;
    duracionPartidoMin: number;
    puntosVictoria: number;
    puntosEmpate: number;
    premios: string | null;
    precioInscripcion: number | null;
    amarillasParaSuspension: number;
    partidosPorRoja: number;
  };
  equipos: EquipoTorneo[];
  arbitros: Arbitro[];
  designaciones: Designacion[];
  partidos: PartidoTorneo[];
  tablas: { grupo: string | null; filas: FilaTablaVista[] }[];
  goleadores: { jugadorId: string; jugador: string; equipo: string; goles: number }[];
  libres: { ronda: number; grupo: string | null; nombre: string }[];
  suspendidos: { jugadorId: string; jugador: string; equipo: string; partidosSuspendido: number }[];
}

export interface Plantel {
  equipo: EquipoTorneo;
  torneo: { id: string; nombre: string };
  jugadores: { id: string; nombre: string; apellido: string; dni: string | null; dorsal: number | null; activo: boolean; partidosSuspendido: number; credencial: string; codigoCorto: string }[];
}

export interface ResultadoAcreditacion {
  valida: boolean;
  habilitado?: boolean;
  mensaje: string;
  jugador?: { nombre: string; apellido: string; dorsal: number | null };
  equipo?: { nombre: string; colorPrimario: string; colorSecundario: string };
  torneo?: string;
}

export type EstadoStock = 'sin-control' | 'ok' | 'bajo' | 'agotado';

export interface Producto {
  id: string;
  nombre: string;
  categoria: string;
  precio: number;
  stock: number | null;
  stockMinimo: number;
  activo: boolean;
  estadoStock: EstadoStock;
}

export interface ResumenCantina {
  fecha: string;
  vendidos: { productoId: string; nombre: string; cantidad: number; monto: number }[];
  reponer: Producto[];
}

export interface PedidoEspera {
  id: string;
  fecha: string;
  inicio: string;
  duracionMin: number;
  canchaId: string | null;
  cancha: string | null;
  tipoCancha: string | null;
  nombre: string;
  telefono: string;
  notas: string | null;
  estado: 'esperando' | 'avisado';
  canchasLibres: { id: string; nombre: string }[];
}
