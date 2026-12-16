CREATE TABLE `auditoria` (
	`id` text PRIMARY KEY NOT NULL,
	`usuario_id` text,
	`accion` text NOT NULL,
	`entidad` text NOT NULL,
	`entidad_id` text,
	`antes` text,
	`despues` text,
	`creado_en` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `auditoria_entidad_idx` ON `auditoria` (`entidad`,`entidad_id`);--> statement-breakpoint
CREATE TABLE `canchas` (
	`id` text PRIMARY KEY NOT NULL,
	`nombre` text NOT NULL,
	`tipo` text NOT NULL,
	`precio_hora` integer NOT NULL,
	`precio_hora_nocturna` integer,
	`componentes` text DEFAULT '[]' NOT NULL,
	`plano_x` integer DEFAULT 20 NOT NULL,
	`plano_y` integer DEFAULT 20 NOT NULL,
	`plano_rotacion` integer DEFAULT 0 NOT NULL,
	`orden` integer DEFAULT 0 NOT NULL,
	`activa` integer DEFAULT true NOT NULL,
	`creado_en` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`actualizado_en` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`eliminado_en` text
);
--> statement-breakpoint
CREATE TABLE `clientes` (
	`id` text PRIMARY KEY NOT NULL,
	`nombre` text NOT NULL,
	`telefono` text NOT NULL,
	`email` text,
	`ausencias` integer DEFAULT 0 NOT NULL,
	`acepta_promos` integer DEFAULT false NOT NULL,
	`notas` text,
	`creado_en` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`actualizado_en` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`eliminado_en` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `clientes_telefono_uq` ON `clientes` (`telefono`);--> statement-breakpoint
CREATE TABLE `pagos` (
	`id` text PRIMARY KEY NOT NULL,
	`turno_id` text,
	`concepto` text NOT NULL,
	`monto` integer NOT NULL,
	`medio` text NOT NULL,
	`usuario_id` text NOT NULL,
	`fecha` text NOT NULL,
	`hora` text NOT NULL,
	`anulado` integer DEFAULT false NOT NULL,
	`motivo_anulacion` text,
	`creado_en` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`actualizado_en` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`turno_id`) REFERENCES `turnos`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `pagos_fecha_idx` ON `pagos` (`fecha`);--> statement-breakpoint
CREATE INDEX `pagos_turno_idx` ON `pagos` (`turno_id`);--> statement-breakpoint
CREATE TABLE `predio` (
	`id` text PRIMARY KEY NOT NULL,
	`nombre` text NOT NULL,
	`subtitulo` text,
	`logo` text,
	`caracteristica` text NOT NULL,
	`direccion` text,
	`apertura_desde` text DEFAULT '09:00' NOT NULL,
	`apertura_hasta` text DEFAULT '00:00' NOT NULL,
	`duracion_turno_min` integer DEFAULT 60 NOT NULL,
	`tarifas` text NOT NULL,
	`plantilla_whatsapp` text NOT NULL,
	`licencia` text,
	`creado_en` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`actualizado_en` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `turnos` (
	`id` text PRIMARY KEY NOT NULL,
	`cancha_id` text NOT NULL,
	`cliente_id` text,
	`fecha` text NOT NULL,
	`inicio` text NOT NULL,
	`duracion_min` integer NOT NULL,
	`tipo` text NOT NULL,
	`estado` text NOT NULL,
	`precio` integer NOT NULL,
	`etiqueta` text,
	`notas` text,
	`recordatorio_enviado` integer DEFAULT false NOT NULL,
	`creado_por` text,
	`creado_en` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`actualizado_en` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`eliminado_en` text,
	FOREIGN KEY (`cancha_id`) REFERENCES `canchas`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`cliente_id`) REFERENCES `clientes`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`creado_por`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `turnos_fecha_idx` ON `turnos` (`fecha`);--> statement-breakpoint
CREATE INDEX `turnos_cancha_fecha_idx` ON `turnos` (`cancha_id`,`fecha`);--> statement-breakpoint
CREATE TABLE `usuarios` (
	`id` text PRIMARY KEY NOT NULL,
	`nombre` text NOT NULL,
	`rol` text NOT NULL,
	`pin_hash` text NOT NULL,
	`activo` integer DEFAULT true NOT NULL,
	`creado_en` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`actualizado_en` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
