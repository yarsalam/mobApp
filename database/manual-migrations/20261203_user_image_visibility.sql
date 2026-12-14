-- Yarsalam: per-image visibility and selected-user access.
-- Review the actual database schema before execution.
-- DB_SYNC must remain false.
-- Existing images intentionally default to private.

ALTER TABLE `user_images`
  ADD COLUMN `visibility`
  ENUM('private', 'public', 'chat_contacts', 'selected_users')
  NOT NULL DEFAULT 'private'
  AFTER `moderationStatus`;

CREATE TABLE `user_image_selected_users` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `user_image_id` INT NOT NULL,
  `user_id` INT NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_user_image_selected_user` (`user_image_id`, `user_id`),
  KEY `idx_user_image_selected_users_user` (`user_id`),
  CONSTRAINT `fk_user_image_selected_users_image`
    FOREIGN KEY (`user_image_id`)
    REFERENCES `user_images` (`id`)
    ON DELETE CASCADE,
  CONSTRAINT `fk_user_image_selected_users_user`
    FOREIGN KEY (`user_id`)
    REFERENCES `user` (`id`)
    ON DELETE CASCADE
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;

-- Rollback (manual; review before execution):
-- DROP TABLE `user_image_selected_users`;
-- ALTER TABLE `user_images` DROP COLUMN `visibility`;
