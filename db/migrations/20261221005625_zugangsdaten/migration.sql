CREATE TABLE `user_credentials` (
	`user_id` integer NOT NULL,
	`broker` text NOT NULL,
	`sealed` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT `user_credentials_pk` PRIMARY KEY(`user_id`, `broker`)
);
