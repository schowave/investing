CREATE TABLE `manual_input_history` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`stock_id` text NOT NULL,
	`key` text NOT NULL,
	`value` real,
	`note` text DEFAULT '' NOT NULL,
	`set_at` text NOT NULL,
	CONSTRAINT `fk_manual_input_history_stock_id_stocks_id_fk` FOREIGN KEY (`stock_id`) REFERENCES `stocks`(`id`)
);
--> statement-breakpoint
CREATE INDEX `manual_input_history_stock_key` ON `manual_input_history` (`stock_id`,`key`);