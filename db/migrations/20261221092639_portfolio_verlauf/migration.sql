CREATE TABLE `benchmark_prices` (
	`symbol` text NOT NULL,
	`date` text NOT NULL,
	`close` real NOT NULL,
	CONSTRAINT `benchmark_prices_pk` PRIMARY KEY(`symbol`, `date`)
);
--> statement-breakpoint
CREATE TABLE `holding_costs` (
	`portfolio_id` integer NOT NULL,
	`stock_id` text NOT NULL,
	`cost_eur` real NOT NULL,
	CONSTRAINT `holding_costs_pk` PRIMARY KEY(`portfolio_id`, `stock_id`),
	CONSTRAINT `fk_holding_costs_portfolio_id_portfolios_id_fk` FOREIGN KEY (`portfolio_id`) REFERENCES `portfolios`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_holding_costs_stock_id_stocks_id_fk` FOREIGN KEY (`stock_id`) REFERENCES `stocks`(`id`)
);
