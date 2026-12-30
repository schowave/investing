CREATE TABLE `tradable_isins` (
	`portfolio_id` integer NOT NULL,
	`isin` text NOT NULL,
	CONSTRAINT `tradable_isins_pk` PRIMARY KEY(`portfolio_id`, `isin`),
	CONSTRAINT `fk_tradable_isins_portfolio_id_portfolios_id_fk` FOREIGN KEY (`portfolio_id`) REFERENCES `portfolios`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
DROP TABLE `tradable_stocks`;
--> statement-breakpoint
-- Der alte Stand kannte nur die Aktien, deren ISIN beim Laden bekannt war: vergessen, der nächste Abgleich lädt das Universum ganz.
DELETE FROM `tradable_loaded`;
