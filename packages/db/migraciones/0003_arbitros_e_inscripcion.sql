CREATE TABLE `arbitros` (
	`id` text PRIMARY KEY NOT NULL,
	`torneo_id` text NOT NULL,
	`nombre` text NOT NULL,
	`telefono` text,
	`creado_en` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`actualizado_en` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`eliminado_en` text,
	FOREIGN KEY (`torneo_id`) REFERENCES `torneos`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `arbitros_torneo_idx` ON `arbitros` (`torneo_id`);--> statement-breakpoint
CREATE TABLE `designaciones` (
	`id` text PRIMARY KEY NOT NULL,
	`torneo_id` text NOT NULL,
	`ronda` integer NOT NULL,
	`arbitro_id` text NOT NULL,
	`honorario` integer NOT NULL,
	`pago_id` text,
	`creado_en` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`actualizado_en` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`torneo_id`) REFERENCES `torneos`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`arbitro_id`) REFERENCES `arbitros`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`pago_id`) REFERENCES `pagos`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `designaciones_unica` ON `designaciones` (`torneo_id`,`ronda`,`arbitro_id`);--> statement-breakpoint
ALTER TABLE `pagos` ADD `equipo_id` text REFERENCES equipos(id);--> statement-breakpoint
ALTER TABLE `torneos` ADD `precio_inscripcion` integer;--> statement-breakpoint
ALTER TABLE `torneos` ADD `usar_credenciales` integer DEFAULT false NOT NULL;--> statement-breakpoint
-- Los torneos que ya existían usaban credenciales: se mantienen activadas.
UPDATE `torneos` SET `usar_credenciales` = 1;