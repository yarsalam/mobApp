-- Package 7: record image requeue actions in the existing Admin audit log.
-- Review the live schema before execution; keep DB_SYNC=false.

ALTER TABLE `user_image_moderation_audits`
  MODIFY COLUMN `action`
  ENUM('approved', 'rejected', 'requeued')
  NOT NULL;

-- Rollback:
-- ALTER TABLE `user_image_moderation_audits`
--   MODIFY COLUMN `action` ENUM('approved', 'rejected') NOT NULL;
