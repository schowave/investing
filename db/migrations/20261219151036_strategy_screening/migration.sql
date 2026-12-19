CREATE TABLE `strategy_screening` (
	`strategy` text NOT NULL,
	`stock_id` text NOT NULL,
	`date` text NOT NULL,
	`metric` real,
	`doubtful` text,
	CONSTRAINT `strategy_screening_pk` PRIMARY KEY(`strategy`, `stock_id`),
	CONSTRAINT `fk_strategy_screening_stock_id_stocks_id_fk` FOREIGN KEY (`stock_id`) REFERENCES `stocks`(`id`)
);
--> statement-breakpoint
CREATE INDEX `strategy_screening_metric` ON `strategy_screening` (`strategy`,`metric`);