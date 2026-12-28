import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import axios from 'axios';
import { Logger } from '@nestjs/common';

@Processor('ai-feedback')
export class AiFeedbackProcessor extends WorkerHost {
  private readonly logger = new Logger(AiFeedbackProcessor.name);

  async process(job: Job<any, any, string>): Promise<any> {
    const baseUrl = (process.env.AI_FEEDBACK_URL ?? process.env.PYTHON_AI_URL)
      ?.replace(/\/$/, '');
    if (!baseUrl) {
      throw new Error('AI_FEEDBACK_URL (or legacy PYTHON_AI_URL) is not configured');
    }

    try {
      if (job.name === 'train_conversion') {
        const feedbacks = job.data?.feedbacks;
        if (!Array.isArray(feedbacks)) {
          throw new Error('Invalid train_conversion job payload');
        }
        const res = await axios.post(
          `${baseUrl}/feedback/train_batch`,
          feedbacks,
          { timeout: 30000 },
        );
        this.logger.log(
          `Submitted ${feedbacks.length} authoritative DB feedback records for batch training: ${res.status}`,
        );
        if (Array.isArray(res.data?.recordResults)) {
          this.logger.log(
            `Feedback batch record audit: ${JSON.stringify(res.data.recordResults)}`,
          );
        }
        return res.data;
      }

      if (job.name !== 'new_feedback') {
        throw new Error(`Unsupported AI feedback job: ${job.name}`);
      }

      // Legacy queued jobs may have the old wrapper; normalize at the boundary.
      const feedback = job.data?.feedback ?? job.data;
      if (
        !feedback ||
        !Number.isSafeInteger(Number(feedback.userId)) ||
        typeof feedback.feature !== 'string'
      ) {
        throw new Error('Invalid new_feedback job payload');
      }

      const payload = {
        feedbackId: String(feedback.id ?? feedback.feedbackId ?? ''),
        userId: Number(feedback.userId),
        feature: feedback.feature,
        phase: feedback.phase ?? null,
        feedbackType: feedback.feedbackType ?? null,
        impactScore: feedback.impactScore ?? null,
        source: feedback.source ?? null,
        value: feedback.value ?? {},
        context: feedback.context ?? {},
        outputId: feedback.outputId ?? null,
        modelVersion: feedback.modelVersion ?? null,
        convertedToPurchase: !!feedback.convertedToPurchase,
        revenue: Number(feedback.revenue ?? 0),
        createdAt: feedback.createdAt
          ? new Date(feedback.createdAt).toISOString()
          : new Date().toISOString(),
      };

      const res = await axios.post(
        `${baseUrl}/feedback/train_incremental`,
        payload,
        { timeout: 10000 },
      );
      this.logger.log(
        `Ingested feedback ${payload.feedbackId || 'unknown'} for training: ${res.status}`,
      );
      return res.data;
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : String(e);
      this.logger.error(`ML feedback processing failed: ${message}`);
      throw e;
    }
  }
}
