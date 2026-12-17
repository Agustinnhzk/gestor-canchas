/**
 * Datos de demo: "Complejo El Potrero" con una semana de turnos alrededor de hoy.
 * Determinista (misma fecha → mismos datos), así cada presentación arranca igual.
 */

import {
  type ConfigTarifas,
  type Ocupacion,
  PLANTILLA_POR_DEFECTO,
  buscarConflictos,
  cotizarTurno,
  diaDeSemana,
  diasAFecha,
  fechaADias,
} from '@canchas/core';
import {
  type BaseDeDatos,
  type MedioPago,
  auditoria,
  canchas,
  clientes,
  espera,
  pagos,
  predio,
  productos,
  turnos,
  usuarios,
  uuidv7,
} from '@canchas/db';
import { sql } from 'drizzle-orm';
import { ID_PREDIO } from '../servicios.js';
import { cargarResultado, crearTorneo, programarRonda } from '../torneos.js';
import { asc, eq as igual } from 'drizzle-orm';
import { jugadores as tJugadores, partidos as tPartidos, equipos as tEquipos, torneos as tTorneos, eventos as tEventos, acreditaciones as tAcred, arbitros as tArbitros, designaciones as tDesig } from '@canchas/db';
import { hashearPin } from '../sesion.js';

/** IDs fijos: las sesiones abiertas sobreviven a "Reiniciar datos". */
export const USUARIOS_DEMO = {
  admin: { id: '019a0000-0000-7000-8000-000000000001', nombre: 'Lucas', pin: '1234' },
  empleada: { id: '019a0000-0000-7000-8000-000000000002', nombre: 'Sofía', pin: '5678' },
} as const;

export const TARIFAS_DEMO: ConfigTarifas = {
  nocturnaActiva: true,
  reglaCruce: 'prorrateo',
  franjasNocturnas: [
    { nombre: 'Verano', temporada: { desde: '11-01', hasta: '02-28' }, desde: '20:30' },
    { nombre: 'Invierno', temporada: { desde: '05-01', hasta: '08-31' }, desde: '18:00' },
    { nombre: 'Media estación', temporada: { desde: '03-01', hasta: '10-31' }, desde: '19:30' },
  ],
};

const CLIENTES = [
  ['Pablo Ruiz', '3415551234'], ['Martín García', '3415552201'], ['Lucía Martínez', '3415553310'],
  ['Diego Sosa', '3415554420'], ['Nicolás Ledesma', '3415555531'], ['Franco Pérez', '3415556642'],
  ['Matías Domínguez', '3415557753'], ['Julieta Romero', '3415558864'], ['Tomás Benítez', '3415559975'],
  ['Agustina Acosta', '3415560086'], ['Gonzalo Medina', '3415561197'], ['Federico Herrera', '3415562208'],
  ['Ramiro Aguirre', '3415563319'], ['Valentín Ríos', '3415564420'],
] as const;

/** PRNG mulberry32: datos variados pero reproducibles. */
function aleatorio(semilla: number) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function sembrarDemo(db: BaseDeDatos, hoy: string, opciones: { reiniciar?: boolean } = {}): void {
  const yaHay = db.select({ n: sql<number>`count(*)` }).from(predio).get()?.n ?? 0;
  if (yaHay && !opciones.reiniciar) return;

  db.transaction(() => {
    for (const t of [tAcred, tDesig, tArbitros, tEventos, tPartidos, tJugadores, auditoria, espera, pagos, tEquipos, tTorneos, productos, turnos, clientes, canchas, usuarios, predio]) db.delete(t).run();

    db.insert(predio)
      .values({
        id: ID_PREDIO,
        nombre: 'Complejo El Potrero',
        subtitulo: 'Fútbol 5 · 6 · 7 · 9',
        caracteristica: '341',
        direccion: 'Av. del Potrero 1500, Rosario',
        aperturaDesde: '09:00',
        aperturaHasta: '00:00',
        duracionTurnoMin: 60,
        tarifas: TARIFAS_DEMO,
        plantillaWhatsapp: PLANTILLA_POR_DEFECTO,
      })
      .run();

    for (const [rol, u] of [['admin', USUARIOS_DEMO.admin], ['empleado', USUARIOS_DEMO.empleada]] as const) {
      db.insert(usuarios).values({ id: u.id, nombre: u.nombre, rol, pinHash: hashearPin(u.pin) }).run();
    }

    const c = {
      c1: uuidv7(), c2: uuidv7(), c3: uuidv7(), c4: uuidv7(), c12: uuidv7(),
    };
    const lista = [
      { id: c.c1, nombre: 'Cancha 1', tipo: 'F5', precioHora: 24000, precioHoraNocturna: 28000, planoX: 20, planoY: 20, orden: 1 },
      { id: c.c2, nombre: 'Cancha 2', tipo: 'F5', precioHora: 24000, precioHoraNocturna: 28000, planoX: 180, planoY: 20, orden: 2 },
      { id: c.c3, nombre: 'Cancha 3', tipo: 'F7', precioHora: 30000, precioHoraNocturna: 36000, planoX: 340, planoY: 20, orden: 3 },
      { id: c.c4, nombre: 'Cancha 4', tipo: 'F5', precioHora: 24000, precioHoraNocturna: 28000, planoX: 20, planoY: 160, orden: 4 },
      { id: c.c12, nombre: 'Canchas 1 y 2 unidas', tipo: 'F7', precioHora: 34000, precioHoraNocturna: 40000, componentes: [c.c1, c.c2], planoX: 200, planoY: 160, orden: 5 },
    ] as const;
    for (const cancha of lista) db.insert(canchas).values({ ...cancha, componentes: 'componentes' in cancha ? [...cancha.componentes] : [] }).run();
    const disponibilidad = lista.map((x) => ({ id: x.id, nombre: x.nombre, componentes: 'componentes' in x ? [...x.componentes] : [] }));

    const nombres = new Map<string, string>();
    const idsClientes = CLIENTES.map(([nombre, telefono]) => {
      const id = uuidv7();
      nombres.set(id, nombre);
      db.insert(clientes).values({ id, nombre, telefono, aceptaPromos: telefono.endsWith('1') }).run();
      return id;
    });

    const rnd = aleatorio(fechaADias(hoy));
    const ocupadas: Ocupacion[] = [];
    const hoyN = fechaADias(hoy);
    const ausencias = new Map<string, number>();

    const agregar = (o: {
      canchaId: string; fecha: string; inicio: string; duracionMin: number;
      tipo: 'turno' | 'torneo' | 'escuelita'; etiqueta?: string; clienteId?: string;
    }) => {
      if (buscarConflictos(o, ocupadas, disponibilidad).length) return null;
      const cancha = lista.find((x) => x.id === o.canchaId)!;
      const dia = fechaADias(o.fecha);
      const precio =
        o.tipo === 'turno'
          ? cotizarTurno({ precioHora: cancha.precioHora, precioHoraNocturna: cancha.precioHoraNocturna }, TARIFAS_DEMO, o).total
          : o.tipo === 'escuelita' ? 15000 : 0;
      let estado: 'reservado' | 'finalizado' | 'ausente' = 'reservado';
      if (dia < hoyN) estado = o.tipo === 'turno' && rnd() < 0.08 ? 'ausente' : 'finalizado';
      const id = uuidv7();
      db.insert(turnos)
        .values({
          id, canchaId: o.canchaId, clienteId: o.clienteId ?? null, fecha: o.fecha, inicio: o.inicio,
          duracionMin: o.duracionMin, tipo: o.tipo, estado, precio, etiqueta: o.etiqueta ?? null,
          recordatorioEnviado: dia < hoyN || (dia === hoyN && rnd() < 0.5), creadoPor: USUARIOS_DEMO.empleada.id,
        })
        .run();
      ocupadas.push({ id, canchaId: o.canchaId, fecha: o.fecha, inicio: o.inicio, duracionMin: o.duracionMin, tipo: o.tipo, estado });
      if (estado === 'ausente' && o.clienteId) ausencias.set(o.clienteId, (ausencias.get(o.clienteId) ?? 0) + 1);

      // Pagos: los jugados se cobraron completos; algunos futuros tienen seña.
      const medios: MedioPago[] = ['efectivo', 'transferencia', 'mercado-pago'];
      const quien = o.clienteId ? nombres.get(o.clienteId)! : (o.etiqueta ?? '');
      const pagar = (monto: number, fecha: string, hora: string, sena = false) =>
        db.insert(pagos).values({
          id: uuidv7(), turnoId: id, concepto: `${sena ? 'Seña' : 'Turno'} ${quien} · ${cancha.nombre} ${o.inicio}`, monto,
          medio: medios[Math.floor(rnd() * medios.length)]!, usuarioId: rnd() < 0.5 ? USUARIOS_DEMO.admin.id : USUARIOS_DEMO.empleada.id,
          fecha, hora,
        }).run();
      if (precio > 0 && estado === 'finalizado') pagar(precio, o.fecha, o.inicio);
      else if (precio > 0 && estado === 'reservado' && o.tipo === 'turno' && rnd() < 0.35) pagar(Math.round(precio * 0.2 / 1000) * 1000, diasAFecha(Math.min(dia, hoyN)), '12:30', true);
      return id;
    };

    // Torneo de ejemplo: Liga de verano con 3 fechas jugadas y la 4.ª programada el próximo sábado.
    sembrarTorneo(db, hoy, [c.c4, c.c3], rnd);
    for (const t of db.select().from(turnos).all()) {
      ocupadas.push({ id: t.id, canchaId: t.canchaId, fecha: t.fecha, inicio: t.inicio, duracionMin: t.duracionMin, tipo: t.tipo, estado: t.estado });
    }

    for (let d = -3; d <= 6; d++) {
      const fecha = diasAFecha(hoyN + d);
      const dow = diaDeSemana(fecha);
      // Escuelita martes y jueves.
      if (dow === 2 || dow === 4) agregar({ canchaId: c.c2, fecha, inicio: '19:00', duracionMin: 60, tipo: 'escuelita', etiqueta: 'Escuelita Los Pibes' });
      // Un turno de F7 en las canchas unidas, algunos días.
      if (rnd() < 0.4) agregar({ canchaId: c.c12, fecha, inicio: '22:00', duracionMin: 60, tipo: 'turno', clienteId: idsClientes[Math.floor(rnd() * idsClientes.length)]! });

      const fuerte = dow === 5 || dow === 6 || dow === 4;
      for (const cancha of [c.c1, c.c2, c.c3, c.c4]) {
        for (let h = 17; h <= 23; h++) {
          const p = h >= 20 ? (fuerte ? 0.8 : 0.55) : h >= 18 ? 0.35 : 0.15;
          if (rnd() < p) {
            agregar({
              canchaId: cancha, fecha, inicio: `${h}:00`, duracionMin: 60, tipo: 'turno',
              clienteId: idsClientes[Math.floor(rnd() * idsClientes.length)]!,
            });
          }
        }
      }
    }

    for (const [id, n] of ausencias) db.update(clientes).set({ ausencias: n }).where(sql`${clientes.id} = ${id}`).run();

    // Cantina: productos con stock (uno bajo y uno agotado para que se vea el aviso) y ventas de hoy.
    const prod: Record<string, string> = {};
    PRODUCTOS_DEMO.forEach(([nombre, categoria, precio, stock, minimo], i) => {
      const id = uuidv7();
      prod[nombre] = id;
      db.insert(productos).values({ id, nombre, categoria, precio, stock, stockMinimo: minimo, orden: i }).run();
    });
    for (const [nombre, cantidad, medio, hora] of [
      ['Gaseosa 500 ml', 6, 'efectivo', '18:05'],
      ['Alquiler de pecheras', 1, 'efectivo', '20:10'],
      ['Agua 500 ml', 4, 'mercado-pago', '21:40'],
      ['Gatorade', 2, 'transferencia', '22:15'],
    ] as const) {
      const p = PRODUCTOS_DEMO.find((x) => x[0] === nombre)!;
      const concepto = cantidad > 1 ? `${cantidad} × ${nombre}` : nombre;
      db.insert(pagos).values({ id: uuidv7(), turnoId: null, concepto, monto: p[2] * cantidad, medio, usuarioId: USUARIOS_DEMO.empleada.id, fecha: hoy, hora, productoId: prod[nombre]!, cantidad }).run();
    }
    // Una venta suelta sin producto (sigue existiendo para cosas fuera de la lista).
    db.insert(pagos).values({ id: uuidv7(), turnoId: null, concepto: 'Pelota prestada (seña)', monto: 2000, medio: 'efectivo', usuarioId: USUARIOS_DEMO.empleada.id, fecha: hoy, hora: '19:30' }).run();

    // Lista de espera.
    const manana = diasAFecha(fechaADias(hoy) + 1);
    db.insert(espera).values([
      { id: uuidv7(), fecha: hoy, inicio: '21:00', duracionMin: 60, tipoCancha: 'F5', nombre: 'Nicolás Fernández', telefono: '3415559012', notas: 'Si se libera cualquier F5, avisarle', creadoPor: USUARIOS_DEMO.empleada.id },
      { id: uuidv7(), fecha: manana, inicio: '20:00', duracionMin: 90, canchaId: c.c3, nombre: 'Gonzalo Medina', telefono: '3415553344', creadoPor: USUARIOS_DEMO.admin.id },
    ]).run();
  });
}

const PRODUCTOS_DEMO: [string, string, number, number | null, number][] = [
  ['Agua 500 ml', 'Bebidas', 1200, 30, 10],
  ['Gaseosa 500 ml', 'Bebidas', 1500, 24, 8],
  ['Gatorade', 'Bebidas', 2200, 6, 6],
  ['Cerveza lata', 'Bebidas', 2500, 0, 12],
  ['Alfajor', 'Kiosco', 900, 40, 10],
  ['Barrita de cereal', 'Kiosco', 800, 18, 5],
  ['Alquiler de pecheras', 'Alquileres', 3000, null, 0],
  ['Alquiler de pelota', 'Alquileres', 2000, null, 0],
];

const EQUIPOS_DEMO: [string, string, string, string][] = [
  ['Los Pibes FC', '#C62828', '#FFFFFF', 'Juan Pérez'],
  ['La Vieja Escuela', '#1D5A9E', '#F2C230', 'Carlos Ibáñez'],
  ['Deportivo Asado', '#94590C', '#FFFFFF', 'Martín Gómez'],
  ['Rayo Barrial', '#33443A', '#62D27D', 'Lucas Ferreyra'],
  ['Atlético Fernet', '#111111', '#B3261E', 'Diego Paz'],
  ['Real Madrugada', '#0D47A1', '#FFFFFF', 'Ezequiel Luna'],
];
const NOMBRES_J = ['Facundo', 'Brian', 'Leandro', 'Mauro', 'Emiliano', 'Joaquín', 'Iván', 'Gastón', 'Hernán', 'Cristian', 'Maximiliano', 'Sebastián'];
const APELLIDOS_J = ['Sosa', 'Villalba', 'Correa', 'Juárez', 'Molina', 'Ojeda', 'Ramírez', 'Cabrera', 'Godoy', 'Vera', 'Ponce', 'Toledo'];

function sembrarTorneo(db: BaseDeDatos, hoy: string, canchasTorneo: string[], rnd: () => number): void {
  const id = crearTorneo(db, {
    nombre: 'Liga de verano',
    formato: 'liga',
    trofeo: 'copa',
    modalidad: 'F5',
    idaVuelta: false,
    duracionPartidoMin: 50,
    puntos: { victoria: 3, empate: 1, derrota: 0 },
    desempates: ['diferencia-gol', 'goles-favor', 'entre-si', 'fair-play'],
    sanciones: { amarillasParaSuspension: 3, partidosPorAcumulacion: 1, partidosPorRoja: 2 },
    premios: 'Campeón: juego de camisetas + 4 horas de cancha. Goleador: trofeo.',
    precioInscripcion: 60_000,
    usarCredenciales: true,
    equipos: EQUIPOS_DEMO.map(([nombre, colorPrimario, colorSecundario, capitan], i) => {
      const [cn, ca] = capitan.split(' ') as [string, string];
      return {
        nombre, colorPrimario, colorSecundario, capitan,
        jugadores: [
          { nombre: cn, apellido: ca, dorsal: i === 0 ? 9 : 5 },
          ...Array.from({ length: 6 }, (_, k) => ({
            nombre: NOMBRES_J[(i * 3 + k) % NOMBRES_J.length]!,
            apellido: APELLIDOS_J[(i * 5 + k * 7) % APELLIDOS_J.length]!,
            dorsal: k + 1 + (k >= 4 ? 5 : 0),
          })),
        ],
      };
    }),
  });

  const jugadoresDe = (equipoId: string) => db.select().from(tJugadores).where(igual(tJugadores.equipoId, equipoId)).orderBy(asc(tJugadores.dorsal)).all();
  const equipos = db.select().from(tEquipos).where(igual(tEquipos.torneoId, id)).all();
  const capitan = (nombreEquipo: string) => jugadoresDe(equipos.find((e) => e.nombre === nombreEquipo)!.id).find((j) => j.dorsal === (nombreEquipo === 'Los Pibes FC' ? 9 : 5))!;
  const perez = capitan('Los Pibes FC');
  const gomez = capitan('Deportivo Asado');

  const partidos = db.select().from(tPartidos).where(igual(tPartidos.torneoId, id)).orderBy(asc(tPartidos.ronda), asc(tPartidos.llave)).all();
  for (const p of partidos.filter((x) => x.ronda <= 3)) {
    const golesL = Math.floor(rnd() * 4);
    const golesV = Math.floor(rnd() * 3);
    const eventos: { jugadorId: string; tipo: 'gol' | 'amarilla' | 'roja' }[] = [];
    const goleador = (equipoId: string) => {
      const js = jugadoresDe(equipoId);
      // Juan Pérez hace la mitad de los goles de su equipo: así hay un goleador claro.
      return equipoId === perez.equipoId && rnd() < 0.6 ? perez.id : js[Math.floor(rnd() * js.length)]!.id;
    };
    for (let g = 0; g < golesL; g++) eventos.push({ jugadorId: goleador(p.localId!), tipo: 'gol' });
    for (let g = 0; g < golesV; g++) eventos.push({ jugadorId: goleador(p.visitanteId!), tipo: 'gol' });
    // Martín Gómez ve amarilla en cada partido: con 3 queda suspendido para la fecha 4.
    if (p.localId === gomez.equipoId || p.visitanteId === gomez.equipoId) eventos.push({ jugadorId: gomez.id, tipo: 'amarilla' });
    if (rnd() < 0.5) eventos.push({ jugadorId: jugadoresDe(p.localId!)[2]!.id, tipo: 'amarilla' });
    cargarResultado(db, id, p.id, { golesLocal: golesL, golesVisitante: golesV, eventos });
  }

  // Próximo sábado (o hoy si es sábado).
  const hoyN = fechaADias(hoy);
  const sabado = diasAFecha(hoyN + ((6 - diaDeSemana(hoy) + 7) % 7));
  programarRonda(db, id, { ronda: 4, fecha: sabado, canchas: canchasTorneo, desde: '18:00', hasta: '21:00' }, USUARIOS_DEMO.admin.id);

  // Inscripciones: todos pagaron menos Real Madrugada.
  const inicio = diasAFecha(hoyN - 21);
  for (const e of equipos.filter((x) => x.nombre !== 'Real Madrugada')) {
    db.insert(pagos).values({ id: uuidv7(), turnoId: null, equipoId: e.id, concepto: `Inscripción ${e.nombre} · Liga de verano`, monto: 60_000, medio: rnd() < 0.5 ? 'transferencia' : 'efectivo', usuarioId: USUARIOS_DEMO.admin.id, fecha: inicio, hora: '19:00' }).run();
  }

  // Árbitros: la misma terna dirige cada fecha; a las 3 jugadas ya se les pagó.
  const terna = ['Ricardo Benítez', 'Pablo Acosta', 'Silvina Ruiz'].map((nombre) => {
    const aid = uuidv7();
    db.insert(tArbitros).values({ id: aid, torneoId: id, nombre }).run();
    return aid;
  });
  for (let ronda = 1; ronda <= 4; ronda++) {
    terna.forEach((arbitroId, k) => {
      const honorario = k === 0 ? 18_000 : 15_000;
      let pagoId: string | null = null;
      if (ronda <= 3) {
        pagoId = uuidv7();
        const nombre = ['Ricardo Benítez', 'Pablo Acosta', 'Silvina Ruiz'][k]!;
        db.insert(pagos).values({ id: pagoId, turnoId: null, concepto: `Árbitro ${nombre} · Fecha ${ronda} · Liga de verano`, monto: -honorario, medio: 'efectivo', usuarioId: USUARIOS_DEMO.admin.id, fecha: diasAFecha(hoyN - 21 + ronda * 7 - 7), hora: '16:30' }).run();
      }
      db.insert(tDesig).values({ id: uuidv7(), torneoId: id, ronda, arbitroId, honorario, pagoId }).run();
    });
  }
  void tTorneos;
}
