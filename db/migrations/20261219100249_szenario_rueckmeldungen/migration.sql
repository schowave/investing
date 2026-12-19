CREATE TABLE `scenario_feedback` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`strategy` text NOT NULL,
	`feature` text NOT NULL,
	`scenario` text,
	`version` text NOT NULL,
	`author` text NOT NULL,
	`verdict` text NOT NULL,
	`text` text NOT NULL,
	`created_at` text NOT NULL,
	`status` text DEFAULT 'offen' NOT NULL,
	`answer` text,
	`answered_at` text
);
--> statement-breakpoint
CREATE INDEX `scenario_feedback_strategy` ON `scenario_feedback` (`strategy`,`feature`);--> statement-breakpoint
CREATE INDEX `scenario_feedback_status` ON `scenario_feedback` (`status`);