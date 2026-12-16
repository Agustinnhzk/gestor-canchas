CREATE TABLE `espera` (
	`id` text PRIMARY KEY NOT NULL,
	`fecha` text NOT NULL,
	`inicio` text NOT NULL,
	`duracion_min` integer NOT NULL,
	`cancha_id` text,
	`tipo_cancha` text,
	`nombre` text NOT NULL,
	`telefono` text NOT NULL,
	`notas` text,
	`estado` text DEFAULT 'esperando' NOT NULL,
	`creado_por` text,
	`creado_en` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`actualizado_en` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`cancha_id`) REFERENCES `canchas`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`creado_por`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `espera_fecha_idx` ON `espera` (`fecha`);--> statement-breakpoint
CREATE TABLE `productos` (
	`id` text PRIMARY KEY NOT NULL,
	`nombre` text NOT NULL,
	`categoria` text DEFAULT 'Bebidas' NOT NULL,
	`precio` integer NOT NULL,
	`stock` integer,
	`stock_minimo` integer DEFAULT 0 NOT NULL,
	`activo` integer DEFAULT true NOT NULL,
	`orden` integer DEFAULT 0 NOT NULL,
	`creado_en` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`actualizado_en` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`eliminado_en` text
);
--> statement-breakpoint
ALTER TABLE `pagos` ADD `producto_id` text REFERENCES productos(id);--> statement-breakpoint
ALTER TABLE `pagos` ADD `cantidad` integer;