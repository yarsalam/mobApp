-- Package 7: persist image-safety analysis state.
-- Review the target schema and take a backup before applying.
-- Keep DB_SYNC=false; this migration is intentionally manual.

ALTER TABLE `user_images`
  ADD COLUMN `aiAnalysisStatus` VARCHAR(20) NOT NULL DEFAULT 'pending',
  ADD COLUMN `aiSafetyStatus` VARCHAR(20) NOT NULL DEFAULT 'unknown',
  ADD COLUMN `aiAnalysisResult` JSON NULL,
  ADD COLUMN `aiAnalyzedAt` TIMESTAMP NULL,
  ADD COLUMN `aiQualityScore` FLOAT NULL;

ALTER TABLE `ai_image`
  ADD COLUMN `userImageId` INT NULL,
  ADD UNIQUE INDEX `uq_ai_image_user_image` (`userImageId`);

-- Existing rows remain with unknown/pending analysis state.
-- Rollback (manual; review before execution):
-- ALTER TABLE `ai_image` DROP INDEX `uq_ai_image_user_image`, DROP COLUMN `userImageId`;
-- ALTER TABLE `user_images`
--   DROP COLUMN `aiQualityScore`,
--   DROP COLUMN `aiAnalyzedAt`,
--   DROP COLUMN `aiAnalysisResult`,
--   DROP COLUMN `aiSafetyStatus`,
--   DROP COLUMN `aiAnalysisStatus`;
