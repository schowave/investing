CREATE TABLE `assessments` (
	`stock_id` text PRIMARY KEY,
	`assessed_on` text NOT NULL,
	CONSTRAINT `fk_assessments_stock_id_stocks_id_fk` FOREIGN KEY (`stock_id`) REFERENCES `stocks`(`id`)
);
