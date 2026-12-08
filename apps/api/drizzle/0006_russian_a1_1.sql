-- Russian's first level becomes a1.1. Card ids keep their ru-a1- prefix: every device's reviews
-- point at them. An account that already has Russian a1.1 keeps both levels, since lesson and
-- topic numbers would collide.
CREATE TEMP TABLE `ru_a1_users` AS
SELECT `user_id` FROM `lesson` WHERE `language` = 'ru' AND `level` = 'a1'
UNION SELECT `user_id` FROM `word` WHERE `language` = 'ru' AND `level` = 'a1'
UNION SELECT `user_id` FROM `grammar_topic` WHERE `language` = 'ru' AND `level` = 'a1'
UNION SELECT `user_id` FROM `grammar_card` WHERE `language` = 'ru' AND `level` = 'a1'
UNION SELECT `user_id` FROM `reading` WHERE `language` = 'ru' AND `level` = 'a1'
EXCEPT SELECT `user_id` FROM `lesson` WHERE `language` = 'ru' AND `level` = 'a1.1'
EXCEPT SELECT `user_id` FROM `word` WHERE `language` = 'ru' AND `level` = 'a1.1'
EXCEPT SELECT `user_id` FROM `grammar_topic` WHERE `language` = 'ru' AND `level` = 'a1.1'
EXCEPT SELECT `user_id` FROM `grammar_card` WHERE `language` = 'ru' AND `level` = 'a1.1'
EXCEPT SELECT `user_id` FROM `reading` WHERE `language` = 'ru' AND `level` = 'a1.1';
--> statement-breakpoint
UPDATE `lesson` SET `level` = 'a1.1' WHERE `language` = 'ru' AND `level` = 'a1' AND `user_id` IN (SELECT `user_id` FROM `ru_a1_users`);
--> statement-breakpoint
UPDATE `word` SET `level` = 'a1.1' WHERE `language` = 'ru' AND `level` = 'a1' AND `user_id` IN (SELECT `user_id` FROM `ru_a1_users`);
--> statement-breakpoint
UPDATE `grammar_topic` SET `level` = 'a1.1' WHERE `language` = 'ru' AND `level` = 'a1' AND `user_id` IN (SELECT `user_id` FROM `ru_a1_users`);
--> statement-breakpoint
UPDATE `grammar_card` SET `level` = 'a1.1' WHERE `language` = 'ru' AND `level` = 'a1' AND `user_id` IN (SELECT `user_id` FROM `ru_a1_users`);
--> statement-breakpoint
UPDATE `reading` SET `level` = 'a1.1' WHERE `language` = 'ru' AND `level` = 'a1' AND `user_id` IN (SELECT `user_id` FROM `ru_a1_users`);
--> statement-breakpoint
UPDATE `content_state` SET `version` = `version` + 1 WHERE `user_id` IN (SELECT `user_id` FROM `ru_a1_users`);
--> statement-breakpoint
DROP TABLE `ru_a1_users`;
