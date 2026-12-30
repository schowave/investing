CREATE TABLE `data_checks` (
	`stock_id` text NOT NULL,
	`source` text NOT NULL,
	`state` text NOT NULL,
	`checked_at` text NOT NULL,
	`period` text NOT NULL,
	`shares` real,
	`dividend` real,
	`note` text NOT NULL,
	CONSTRAINT `data_checks_pk` PRIMARY KEY(`stock_id`, `source`),
	CONSTRAINT `fk_data_checks_stock_id_stocks_id_fk` FOREIGN KEY (`stock_id`) REFERENCES `stocks`(`id`)
);
--> statement-breakpoint
ALTER TABLE `stocks` ADD `provider_shares` real;--> statement-breakpoint
ALTER TABLE `stocks` ADD `provider_quarter` text;--> statement-breakpoint
ALTER TABLE `stocks` ADD `last_report` text;