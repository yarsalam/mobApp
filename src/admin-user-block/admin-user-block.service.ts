import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { DataSource, EntityManager } from 'typeorm';
import { createHash } from 'crypto';

import { AdminUserBlock } from './entities/admin-user-block.entity';
import { AdminUserBlockAction } from './entities/admin-user-block-action.entity';
import { UserEventService } from 'src/user-event/user-event.service';
import { EventType } from 'src/user-event/type/event-type.enum';
import { User } from 'src/users/entities/user.entity';

export interface AdminUserBlockActionInput {
  blockId: number;
  actorId: number;
  reason: string;
  operationId: string;
}

export interface ExtendAdminUserBlockInput extends AdminUserBlockActionInput {
  newEndsAt: Date;
}

export interface CreateAdminUserBlockInput {
  userId: number;
  actorType: 'admin' | 'system';
  actorId: number | null;
  source: string;
  reason: string;
  startsAt?: Date;
  endsAt: Date | null;
  operationId: string;
  metadata?: Record<string, unknown> | null;
}

@Injectable()
export class AdminUserBlockService {
  private readonly logger = new Logger(AdminUserBlockService.name);
  private expiryJobRunning = false;

  constructor(
    private readonly dataSource: DataSource,
    private readonly userEventService: UserEventService,
  ) {}

  async createBlock(input: CreateAdminUserBlockInput): Promise<{
    block: AdminUserBlock;
    created: boolean;
  }> {
    this.validateCreateInput(input);
    return this.dataSource.transaction((manager) =>
      this.createBlockWithManager(manager, input),
    );
  }

  async createBlockWithManager(
    manager: EntityManager,
    input: CreateAdminUserBlockInput,
  ): Promise<{ block: AdminUserBlock; created: boolean }> {
    this.validateCreateInput(input);

    const blocks = manager.getRepository(AdminUserBlock);
    const actions = manager.getRepository(AdminUserBlockAction);
    const users = manager.getRepository(User);
    const now = new Date();
    const startsAt = input.startsAt ?? now;

    // Serialize block creation per user, including when no block exists yet.
    const user = await users.findOne({
      where: { id: input.userId },
      lock: { mode: 'pessimistic_write' },
    });

    if (!user) {
      throw new Error(`User ${input.userId} was not found`);
    }

    const duplicate = await blocks.findOne({
      where: { operationId: input.operationId },
    });

    if (duplicate) {
      const sameRequest =
        duplicate.userId === input.userId &&
        duplicate.actorType === input.actorType &&
        duplicate.actorId === input.actorId &&
        duplicate.source === input.source &&
        duplicate.reason === input.reason &&
        (input.startsAt === undefined ||
          duplicate.startsAt.getTime() === input.startsAt.getTime()) &&
        (duplicate.endsAt?.getTime() ?? null) ===
          (input.endsAt?.getTime() ?? null);

      if (!sameRequest) {
        throw new Error('operationId was already used with different block data');
      }

      return { block: duplicate, created: false };
    }

    // Replay a previously suppressed request without creating another block.
    const priorAction = await actions.findOne({
      where: { operationId: input.operationId },
    });

    if (priorAction) {
      const priorMetadata = priorAction.metadata ?? {};
      const sameSuppressedRequest =
        priorAction.actionType === 'suppressed' &&
        priorAction.actorType === 'system' &&
        priorAction.actorId === null &&
        priorMetadata.requestedSource === input.source &&
        priorMetadata.requestedReason === input.reason &&
        priorMetadata.requestedEndsAt ===
          (input.endsAt?.toISOString() ?? null) &&
        priorMetadata.requestedStartsAt ===
          (input.startsAt?.toISOString() ?? null);

      if (!sameSuppressedRequest) {
        throw new Error('operationId was already used with different block data');
      }

      const priorBlock = await blocks.findOne({
        where: { id: priorAction.adminUserBlockId },
      });

      if (!priorBlock) {
        throw new Error('Suppressed block action references a missing block');
      }

      if (priorBlock.userId !== input.userId) {
        throw new Error('operationId was already used for a different user');
      }

      return { block: priorBlock, created: false };
    }

    // Do not create overlapping system blocks for an already-blocked user.
    if (input.actorType === 'system') {
      const active = await blocks
        .createQueryBuilder('block')
        .setLock('pessimistic_write')
        .where('block.userId = :userId', { userId: input.userId })
        .andWhere('block.status = :status', { status: 'active' })
        .andWhere('(block.endsAt IS NULL OR block.endsAt > :now)', { now })
        .orderBy('block.id', 'DESC')
        .getOne();

      if (active) {
        await actions.save(
          actions.create({
            adminUserBlockId: active.id,
            actorType: 'system',
            actorId: null,
            actionType: 'suppressed',
            reason: 'An active admin block already exists; no additional block was created.',
            previousEndsAt: active.endsAt,
            newEndsAt: active.endsAt,
            operationId: input.operationId,
            metadata: {
              ...(input.metadata ?? {}),
              requestedSource: input.source,
              requestedReason: input.reason,
              requestedEndsAt: input.endsAt?.toISOString() ?? null,
              requestedStartsAt: input.startsAt?.toISOString() ?? null,
            },
          }),
        );

        return { block: active, created: false };
      }
    }

    const block = await blocks.save(
      blocks.create({
        userId: input.userId,
        actorType: input.actorType,
        actorId: input.actorId,
        source: input.source,
        reason: input.reason,
        startsAt,
        endsAt: input.endsAt,
        status: 'active',
        operationId: input.operationId,
      }),
    );

    await actions.save(
      actions.create({
        adminUserBlockId: block.id,
        actorType: input.actorType,
        actorId: input.actorId,
        actionType: 'created',
        reason: input.reason,
        previousEndsAt: null,
        newEndsAt: input.endsAt,
        operationId: input.operationId,
        metadata: input.metadata ?? null,
      }),
    );

    if (input.actorType === 'system') {
      const eventKey =
        'admin-auto-block:' +
        createHash('sha256').update(input.operationId).digest('hex');

      await this.userEventService.logWithManager(manager, {
        userId: input.userId,
        type: EventType.USER_AUTO_BLOCKED,
        idempotencyKey: eventKey,
        metadata: {
          adminUserBlockId: block.id,
          actorType: 'system',
          actorId: null,
          source: input.source,
          reason: input.reason,
          startsAt: startsAt.toISOString(),
          endsAt: input.endsAt?.toISOString() ?? null,
          operationId: input.operationId,
        },
      });
    }

    return { block, created: true };
  }

  async extendBlock(input: ExtendAdminUserBlockInput): Promise<AdminUserBlock> {
    return this.applyAdminAction(input, 'extended', input.newEndsAt);
  }

  async makeBlockIndefinite(
    input: AdminUserBlockActionInput,
  ): Promise<AdminUserBlock> {
    return this.applyAdminAction(input, 'made_indefinite', null);
  }

  async revokeBlock(
    input: AdminUserBlockActionInput,
  ): Promise<AdminUserBlock> {
    return this.applyAdminAction(input, 'revoked', null);
  }

  private async applyAdminAction(
    input: AdminUserBlockActionInput,
    actionType: 'extended' | 'made_indefinite' | 'revoked',
    requestedEndsAt: Date | null,
  ): Promise<AdminUserBlock> {
    if (!Number.isSafeInteger(input.blockId) || input.blockId <= 0) {
      throw new Error('A valid positive blockId is required');
    }
    if (!Number.isSafeInteger(input.actorId) || input.actorId <= 0) {
      throw new Error('A valid positive admin actorId is required');
    }
    if (typeof input.reason !== 'string' || !input.reason.trim()) {
      throw new Error('A non-empty reason is required');
    }
    if (
      typeof input.operationId !== 'string' ||
      !input.operationId.trim() ||
      input.operationId.length > 128
    ) {
      throw new Error('operationId must contain 1 to 128 characters');
    }
    if (
      actionType === 'extended' &&
      (!(requestedEndsAt instanceof Date) ||
        Number.isNaN(requestedEndsAt.getTime()))
    ) {
      throw new Error('A valid newEndsAt date is required');
    }

    return this.dataSource.transaction(async (manager) => {
      const blocks = manager.getRepository(AdminUserBlock);
      const actions = manager.getRepository(AdminUserBlockAction);

      const previousAction = await actions.findOne({
        where: { operationId: input.operationId },
      });

      if (previousAction) {
        const metadata = previousAction.metadata ?? {};
        const sameRequest =
          previousAction.adminUserBlockId === input.blockId &&
          previousAction.actorType === 'admin' &&
          previousAction.actorId === input.actorId &&
          previousAction.actionType === actionType &&
          previousAction.reason === input.reason.trim() &&
          metadata.requestedEndsAt ===
            (requestedEndsAt?.toISOString() ?? null);

        if (!sameRequest) {
          throw new Error('operationId was already used with different admin action data');
        }

        const previousBlock = await blocks.findOne({
          where: { id: input.blockId },
        });
        if (!previousBlock) {
          throw new Error('Admin block referenced by prior action was not found');
        }
        return previousBlock;
      }

      const block = await blocks.findOne({
        where: { id: input.blockId },
        lock: { mode: 'pessimistic_write' },
      });

      // Recheck after acquiring the block lock to serialize concurrent retries.
      const actionAfterLock = await actions.findOne({
        where: { operationId: input.operationId },
        lock: { mode: 'pessimistic_write' },
      });

      if (actionAfterLock) {
        const metadata = actionAfterLock.metadata ?? {};
        const sameRequest =
          actionAfterLock.adminUserBlockId === input.blockId &&
          actionAfterLock.actorType === 'admin' &&
          actionAfterLock.actorId === input.actorId &&
          actionAfterLock.actionType === actionType &&
          actionAfterLock.reason === input.reason.trim() &&
          metadata.requestedEndsAt ===
            (requestedEndsAt?.toISOString() ?? null);

        if (!sameRequest) {
          throw new Error('operationId was already used with different admin action data');
        }

        if (!block) {
          throw new Error('Admin block referenced by prior action was not found');
        }

        return block;
      }

      if (!block) {
        throw new Error('Admin block not found');
      }
      if (block.status !== 'active') {
        throw new Error('Only active admin blocks can be changed');
      }

      const now = new Date();
      if (block.endsAt && block.endsAt.getTime() <= now.getTime()) {
        throw new Error('Expired admin blocks cannot be changed');
      }

      const previousEndsAt = block.endsAt;

      if (actionType === 'extended') {
        if (!previousEndsAt) {
          throw new Error('Indefinite admin blocks cannot be extended');
        }
        if (!requestedEndsAt || requestedEndsAt.getTime() <= previousEndsAt.getTime()) {
          throw new Error('New expiry must be later than the current expiry');
        }
        block.endsAt = requestedEndsAt;
      } else if (actionType === 'made_indefinite') {
        if (!previousEndsAt) {
          throw new Error('Admin block is already indefinite');
        }
        block.endsAt = null;
      } else {
        block.status = 'revoked';
      }

      const savedBlock = await blocks.save(block);

      await actions.save(
        actions.create({
          adminUserBlockId: block.id,
          actorType: 'admin',
          actorId: input.actorId,
          actionType,
          reason: input.reason.trim(),
          previousEndsAt,
          newEndsAt: block.endsAt,
          operationId: input.operationId,
          metadata: {
            requestedEndsAt: requestedEndsAt?.toISOString() ?? null,
          },
        }),
      );

      return savedBlock;
    });
  }

  async hasActiveBlock(userId: number, now = new Date()): Promise<boolean> {
    const block = await this.dataSource
      .getRepository(AdminUserBlock)
      .createQueryBuilder('block')
      .select(['block.id'])
      .where('block.userId = :userId', { userId })
      .andWhere('block.status = :status', { status: 'active' })
      .andWhere('block.startsAt <= :now', { now })
      .andWhere('(block.endsAt IS NULL OR block.endsAt > :now)', { now })
      .getOne();

    return Boolean(block);
  }

  async findActiveBlock(
    userId: number,
    now = new Date(),
  ): Promise<AdminUserBlock | null> {
    if (!Number.isSafeInteger(userId) || userId <= 0) {
      throw new Error('A valid user ID is required');
    }

    return this.dataSource
      .getRepository(AdminUserBlock)
      .createQueryBuilder('block')
      .where('block.userId = :userId', { userId })
      .andWhere('block.status = :status', { status: 'active' })
      .andWhere('block.startsAt <= :now', { now })
      .andWhere('(block.endsAt IS NULL OR block.endsAt > :now)', { now })
      .orderBy('block.startsAt', 'DESC')
      .addOrderBy('block.id', 'DESC')
      .getOne();
  }

  @Cron('*/1 * * * *')
  async expireDueBlocks(): Promise<void> {
    if (this.expiryJobRunning) return;

    this.expiryJobRunning = true;

    try {
      const now = new Date();
      const dueBlocks = await this.dataSource
        .getRepository(AdminUserBlock)
        .createQueryBuilder('block')
        .select(['block.id'])
        .where('block.status = :status', { status: 'active' })
        .andWhere('block.endsAt IS NOT NULL')
        .andWhere('block.endsAt <= :now', { now })
        .orderBy('block.id', 'ASC')
        .take(100)
        .getMany();

      for (const due of dueBlocks) {
        try {
          await this.dataSource.transaction(async (manager) => {
            const blocks = manager.getRepository(AdminUserBlock);
            const actions = manager.getRepository(AdminUserBlockAction);

            const block = await blocks.findOne({
              where: { id: due.id },
              lock: { mode: 'pessimistic_write' },
            });

            if (
              !block ||
              block.status !== 'active' ||
              !block.endsAt ||
              block.endsAt.getTime() > Date.now()
            ) {
              return;
            }

            const previousEndsAt = block.endsAt;
            block.status = 'expired';
            await blocks.save(block);

            const operationId =
              `admin-block-expire:${block.id}:${previousEndsAt.getTime()}`;

            const existingAction = await actions.findOne({
              where: { operationId },
            });

            if (!existingAction) {
              await actions.save(
                actions.create({
                  adminUserBlockId: block.id,
                  actorType: 'system',
                  actorId: null,
                  actionType: 'expired',
                  reason: 'Scheduled expiry',
                  previousEndsAt,
                  newEndsAt: previousEndsAt,
                  operationId,
                  metadata: null,
                }),
              );
            }
          });
        } catch (error) {
          this.logger.error(
            `Admin block expiry failed for id=${due.id}: ${
              error instanceof Error ? error.message : String(error)
            }`,
          );
        }
      }
    } catch (error) {
      this.logger.error(
        `Admin block expiry job failed: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    } finally {
      this.expiryJobRunning = false;
    }
  }

  private validateCreateInput(input: CreateAdminUserBlockInput): void {
    if (!Number.isSafeInteger(input.userId) || input.userId <= 0) {
      throw new Error('A valid positive userId is required');
    }

    if (
      input.actorType !== 'admin' &&
      input.actorType !== 'system'
    ) {
      throw new Error('Invalid actorType');
    }

    if (
      input.actorType === 'admin' &&
      (!Number.isSafeInteger(input.actorId) || (input.actorId ?? 0) <= 0)
    ) {
      throw new Error('A valid admin actorId is required');
    }

    if (input.actorType === 'system' && input.actorId !== null) {
      throw new Error('System actorId must be null');
    }

    if (!input.source?.trim() || input.source.length > 32) {
      throw new Error('source must contain 1 to 32 characters');
    }

    if (!input.reason?.trim()) {
      throw new Error('A non-empty reason is required');
    }

    if (
      typeof input.operationId !== 'string' ||
      input.operationId.trim().length === 0 ||
      input.operationId.length > 128
    ) {
      throw new Error('operationId must contain 1 to 128 characters');
    }

    const startsAt = input.startsAt ?? new Date();

    if (Number.isNaN(startsAt.getTime())) {
      throw new Error('Invalid startsAt');
    }

    if (
      input.endsAt !== null &&
      (!(input.endsAt instanceof Date) ||
        Number.isNaN(input.endsAt.getTime()) ||
        input.endsAt.getTime() <= startsAt.getTime())
    ) {
      throw new Error('endsAt must be later than startsAt or null');
    }

    if (input.actorType === 'system' && input.endsAt === null) {
      throw new Error('System-generated blocks must have a finite expiry');
    }
  }
}
