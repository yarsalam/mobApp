-- Package 8: persist the AI output and model version for each feedback item.
-- Apply manually after confirming the target database. No automatic DB sync.
ALTER TABLE `ai_feedback`
  ADD COLUMN `outputId` varchar(64) NULL,
  ADD COLUMN `modelVersion` varchar(100) NULL;

-- A user may update their rating for the same AI output; retries update the
-- same row rather than creating duplicate feedback records.
CREATE UNIQUE INDEX `uq_ai_feedback_output_user_feature`
  ON `ai_feedback` (`outputId`, `userId`, `feature`);
