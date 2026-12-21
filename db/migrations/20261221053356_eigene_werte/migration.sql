CREATE TABLE `input_overrides` (
	`user_id` integer NOT NULL,
	`stock_id` text NOT NULL,
	`key` text NOT NULL,
	`value` real NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT `input_overrides_pk` PRIMARY KEY(`user_id`, `stock_id`, `key`),
	CONSTRAINT `fk_input_overrides_stock_id_stocks_id_fk` FOREIGN KEY (`stock_id`) REFERENCES `stocks`(`id`)
);
