CREATE TABLE `acreditaciones` (
	`id` text PRIMARY KEY NOT NULL,
	`torneo_id` text NOT NULL,
	`jugador_id` text NOT NULL,
	`fecha` text NOT NULL,
	`hora` text NOT NULL,
	`habilitado` integer NOT NULL,
	`usuario_id` text,
	`creado_en` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`torneo_id`) REFERENCES `torneos`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`jugador_id`) REFERENCES `jugadores`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `equipos` (
	`id` text PRIMARY KEY NOT NULL,
	`torneo_id` text NOT NULL,
	`nombre` text NOT NULL,
	`color_primario` text NOT NULL,
	`color_secundario` text NOT NULL,
	`capitan` text,
	`telefono_capitan` text,
	`orden` integer DEFAULT 0 NOT NULL,
	`creado_en` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`actualizado_en` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`torneo_id`) REFERENCES `torneos`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `equipos_torneo_idx` ON `equipos` (`torneo_id`);--> statement-breakpoint
CREATE TABLE `eventos` (
	`id` text PRIMARY KEY NOT NULL,
	`partido_id` text NOT NULL,
	`jugador_id` text NOT NULL,
	`equipo_id` text NOT NULL,
	`tipo` text NOT NULL,
	`creado_en` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`partido_id`) REFERENCES `partidos`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`jugador_id`) REFERENCES `jugadores`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`equipo_id`) REFERENCES `equipos`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `eventos_partido_idx` ON `eventos` (`partido_id`);--> statement-breakpoint
CREATE TABLE `jugadores` (
	`id` text PRIMARY KEY NOT NULL,
	`equipo_id` text NOT NULL,
	`nombre` text NOT NULL,
	`apellido` text NOT NULL,
	`dni` text,
	`dorsal` integer,
	`activo` integer DEFAULT true NOT NULL,
	`creado_en` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`actualizado_en` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`equipo_id`) REFERENCES `equipos`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `jugadores_equipo_idx` ON `jugadores` (`equipo_id`);--> statement-breakpoint
CREATE TABLE `partidos` (
	`id` text PRIMARY KEY NOT NULL,
	`torneo_id` text NOT NULL,
	`fase` text NOT NULL,
	`grupo` text,
	`ronda` integer NOT NULL,
	`llave` integer NOT NULL,
	`local_id` text,
	`visitante_id` text,
	`origen_local` text,
	`origen_visitante` text,
	`jugado` integer DEFAULT false NOT NULL,
	`goles_local` integer,
	`goles_visitante` integer,
	`penales_local` integer,
	`penales_visitante` integer,
	`turno_id` text,
	`creado_en` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`actualizado_en` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`torneo_id`) REFERENCES `torneos`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`local_id`) REFERENCES `equipos`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`visitante_id`) REFERENCES `equipos`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`turno_id`) REFERENCES `turnos`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `partidos_torneo_idx` ON `partidos` (`torneo_id`,`ronda`);--> statement-breakpoint
CREATE TABLE `torneos` (
	`id` text PRIMARY KEY NOT NULL,
	`nombre` text NOT NULL,
	`formato` text NOT NULL,
	`trofeo` text DEFAULT 'copa' NOT NULL,
	`modalidad` text NOT NULL,
	`ida_vuelta` integer DEFAULT false NOT NULL,
	`duracion_partido_min` integer DEFAULT 50 NOT NULL,
	`puntos_victoria` integer DEFAULT 3 NOT NULL,
	`puntos_empate` integer DEFAULT 1 NOT NULL,
	`puntos_derrota` integer DEFAULT 0 NOT NULL,
	`desempates` text NOT NULL,
	`amarillas_para_suspension` integer DEFAULT 5 NOT NULL,
	`partidos_por_acumulacion` integer DEFAULT 1 NOT NULL,
	`partidos_por_roja` integer DEFAULT 1 NOT NULL,
	`cantidad_grupos` integer,
	`clasifican_por_grupo` integer,
	`premios` text,
	`libres` text DEFAULT '[]' NOT NULL,
	`estado` text DEFAULT 'en-curso' NOT NULL,
	`creado_en` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`actualizado_en` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`eliminado_en` text
);
--> statement-breakpoint
ALTER TABLE `predio` ADD `secreto_qr` text;--> statement-breakpoint
ALTER TABLE `predio` ADD `carpeta_respaldo` text;