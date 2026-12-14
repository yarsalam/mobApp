import {
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { CreateMessageDto } from './dto/create-message.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { Message } from './entities/message.entity';
import { NotificationService } from 'src/notification/notification.service';
import {
  AppNotification,
  NotificationType,
} from 'src/notification/entities/notification.entity';
import { GroupedMessageDto } from './dto/grouped-message.dto';
import { User } from 'src/users/entities/user.entity';
import { UserImageAccessService } from 'src/user_images/access/user-image-access.service';
import { formatToJalali } from 'src/helpers/date.utils';
import { UserEventService } from 'src/user-event/user-event.service';
import { ModerationService } from 'src/moderation/moderation.service';
import { PaywallException } from 'src/payments/paywall/paywall.exception';
import { RevenueScorerService } from 'src/suggestion/scoring/revenue-scorer.service';
import { FeatureStoreService } from 'src/feature-store/feature-store.service';
import { RelationStatusService } from 'src/relation-status/relation-status.service';
import { ChatGateway } from './chat.gateway';
import { Repository, IsNull, In } from 'typeorm';
import { PaywallDecisionService } from 'src/payments/paywall/paywall-decision.service';
import { EventType } from 'src/user-event/type/event-type.enum';
import { PersonalityService } from 'src/personality/personality.service';

@Injectable()
export class MessageService {
  private readonly logger = new Logger(MessageService.name);

  constructor(
    @InjectRepository(Message)
    private readonly messageRepo: Repository<Message>,

    @InjectRepository(AppNotification)
    private readonly notifRepo: Repository<AppNotification>,

    @InjectRepository(User)
    private readonly userRepo: Repository<User>,

    private readonly chatGateway: ChatGateway,

    private readonly notificationService: NotificationService,
    private readonly userEventService: UserEventService,
    private readonly moderationService: ModerationService,
    private readonly paywallDecisionService: PaywallDecisionService,
    private readonly revenueScorer: RevenueScorerService,
    private readonly featureStore: FeatureStoreService,
    private readonly relationStatus: RelationStatusService,
    private readonly personalityService: PersonalityService,
    private readonly userImageAccessService: UserImageAccessService,
  ) {}

  async sendMessage(fromUserId: number, dto: CreateMessageDto) {
    const [sender, receiver] = await Promise.all([
      this.userRepo.findOne({
        where: { id: fromUserId },
        select: ['id', 'status'],
      }),
      this.userRepo.findOne({
        where: { id: dto.to_id },
        select: ['id', 'status'],
      }),
    ]);

    if (!sender || sender.status !== 'active') {
      throw new ForbiddenException('حساب شما فعال نیست.');
    }
    if (!receiver || receiver.status !== 'active') {
      throw new ForbiddenException('کاربر مورد نظر در دسترس نیست.');
    }

    const relation = await this.relationStatus.getEffectiveRelation(
      fromUserId,
      dto.to_id,
    );
    if (relation.isBlocked) {
      throw new ForbiddenException('کاربر شما را بلاک کرده است');
    }

    const { operationId, ...messageData } = dto;

    const moderationResult = await this.moderationService.moderateMessage(
      dto.content,
      fromUserId,
      dto.to_id,
      undefined,
      dto.acceptModerationWarning === true,
      operationId,
      'commit',
    );

    if (
      moderationResult.action === 'pending' ||
      moderationResult.flags?.includes('moderation_unavailable')
    ) {
      throw new ServiceUnavailableException({
        statusCode: HttpStatus.SERVICE_UNAVAILABLE,
        code: 'MODERATION_UNAVAILABLE',
        message:
          moderationResult.warning ??
          'بررسی امنیتی موقتاً در دسترس نیست؛ پیام تا تکمیل بررسی ارسال نمی‌شود.',
        retryable: true,
      });
    }

    if (
      moderationResult.severity === 'medium' &&
      dto.acceptModerationWarning !== true
    ) {
      throw new ConflictException({
        statusCode: HttpStatus.CONFLICT,
        code: 'MODERATION_CONFIRMATION_REQUIRED',
        message:
          moderationResult.warning ??
          'این پیام محتوای نامناسب دارد. آیا مسئولیت ارسال آن را می‌پذیرید؟',
        severity: moderationResult.severity,
        requiresConfirmation: true,
      });
    }

    if (moderationResult.action === 'block') {
      throw new HttpException(
        {
          statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'MESSAGE_BLOCKED_BY_MODERATION',
          message:
            moderationResult.warning ??
            'پیام شما به دلیل محتوای نامناسب ارسال نشد.',
          severity: moderationResult.severity,
        },
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    let isFree = false;

    try {
      const decision = await this.paywallDecisionService.checkAndConsume(
        fromUserId,
        1,
        'send_message',
      );

      isFree =
        decision.reason === 'vip' || decision.reason === 'cold_phase_trusted';
    } catch (error) {
      if (error instanceof PaywallException) {
        throw error;
      }

      throw new Error('خطا در بررسی دسترسی ارسال پیام');
    }

    const message = this.messageRepo.create({
      ...messageData,
      from_id: fromUserId,
      is_free: isFree,
      moderationStatus:
        moderationResult.severity === 'low' ? 'approved' : 'flagged',
    });

    const saved = await this.messageRepo.save(message);
    // 📊 آپدیت Personality
    void this.messageRepo
      .find({
        where: { from_id: fromUserId },
        order: { created_at: 'DESC' },
        take: 20,
      })
      .then((recentMessages) => {
        const texts = recentMessages.map((m) => m.content);
        this.personalityService
          .updateFromMessages(fromUserId, texts)
          .catch(() => {});
      });
    // Room name normalized
    const room = ChatGateway.getRoomName(saved.from_id, saved.to_id);
    this.chatGateway.emitNewMessage(room, saved);

    await Promise.all([
      this.userEventService.log({
        userId: fromUserId,
        type: EventType.MESSAGE_SENT,
        targetUserId: dto.to_id,
        metadata: {
          length: dto.content.length,
          isFree: saved.is_free,
          moderated: true,
          moderationSeverity: moderationResult.severity,
        },
      }),
      this.notificationService.createNotification({
        user_id: dto.to_id,
        type: NotificationType.MESSAGE,
        message: 'شما یک پیام جدید دارید.',
        related_id: saved.id,
      }),
    ]);
    return {
      ...saved,
      moderation: {
        severity: moderationResult.severity,
        warning: moderationResult.warning ?? null,
        acknowledged: dto.acceptModerationWarning === true,
      },
    };
  }

  async getInbox(userId: number, isFree?: boolean) {
    const query = this.messageRepo
      .createQueryBuilder('message')
      .where('message.to_id = :userId', { userId })
      .andWhere('message.deleted_to = false');

    if (isFree !== undefined) {
      query.andWhere('message.is_free = :isFree', { isFree });
    }

    return query.orderBy('message.created_at', 'DESC').getMany();
  }

  async getSent(userId: number, isFree?: boolean) {
    const query = this.messageRepo
      .createQueryBuilder('message')
      .where('message.from_id = :userId', { userId })
      .andWhere('message.deleted_from = false');

    if (isFree !== undefined) {
      query.andWhere('message.is_free = :isFree', { isFree });
    }

    return query.orderBy('message.created_at', 'DESC').getMany();
  }

  async markAsRead(messageId: number, userId: number) {
    const result = await this.messageRepo.update(
      {
        id: messageId,
        to_id: userId,
      },
      {
        read_at: new Date(),
      },
    );

    if (!result.affected) {
      throw new NotFoundException('پیام یافت نشد');
    }

    return { success: true };
  }

  async deleteFromInbox(messageId: number, userId: number) {
    const message = await this.messageRepo.findOneBy({
      id: messageId,
      to_id: userId,
    });
    if (!message) throw new NotFoundException();
    message.deleted_to = true;
    return this.messageRepo.save(message);
  }

  async deleteFromSent(messageId: number, userId: number) {
    const message = await this.messageRepo.findOneBy({
      id: messageId,
      from_id: userId,
    });
    if (!message) throw new NotFoundException();
    message.deleted_from = true;
    message.deleted_to = true;
    return this.messageRepo.save(message);
  }

  private async getAuthorizedAvatar(
    owner: User,
    ownerId: number,
    viewerId: number,
  ): Promise<string> {
    const visibleImages =
      await this.userImageAccessService.filterVisibleImages(
        owner.userImages ?? [],
        ownerId,
        viewerId,
      );
    const avatar =
      visibleImages.find((image) => image.isMain) ?? visibleImages[0];

    return avatar?.url ??
      (owner.gender === 'women'
        ? '/images/defaults/avatar-woman.jpg'
        : '/images/defaults/avatar-man.jpg');
  }

  async getSentGroupedByUser(userId: number): Promise<GroupedMessageDto[]> {
    const messages = await this.messageRepo.find({
      where: { from_id: userId, deleted_from: false },
      order: { created_at: 'DESC' },
      relations: ['to', 'to.userImages'],
    });

    if (!messages.length) return [];

    // رفع N+1: جمع‌آوری یکجا و Map کردن
    const userIds = [...new Set(messages.map((msg) => msg.to_id))];
    const users = await this.userRepo.find({
      where: { id: In(userIds) },
      select: ['id', 'status'],
    });
    const userStatusMap = new Map(users.map((u) => [u.id, u.status]));

    const result: GroupedMessageDto[] = [];

    for (const toId of userIds) {
      const userMessages = messages.filter((msg) => msg.to_id === toId);
      const freeMessages = userMessages.filter((msg) => msg.is_free);
      const paidMessages = userMessages.filter((msg) => !msg.is_free);
      const lastFreeMessage = freeMessages[0];
      const lastPaidMessage = paidMessages[0];
      const targetStatus = userStatusMap.get(toId);

      const flags = this.getUserFlagsSync(targetStatus);
      const avatar = await this.getAuthorizedAvatar(userMessages[0].to, toId, userId);

      if (freeMessages.length > 0 && lastFreeMessage) {
        const { date, time } = formatToJalali(lastFreeMessage.created_at);
        result.push({
          userId: toId,
          name: userMessages[0].to.nickname,
          avatar,
          lastMessageSnippet:
            lastFreeMessage.content.slice(0, 20) +
            (lastFreeMessage.content.length > 20 ? '...' : ''),
          isFree: true,
          unread: false,
          lastFreeMessageDate: date,
          lastFreeMessageTime: time,
          unreadFreeMessagesCount: 0,
          ...flags,
        });
      }

      if (paidMessages.length > 0 && lastPaidMessage) {
        const { date, time } = formatToJalali(lastPaidMessage.created_at);
        result.push({
          userId: toId,
          name: userMessages[0].to.nickname,
          avatar,
          lastMessageSnippet:
            lastPaidMessage.content.slice(0, 20) +
            (lastPaidMessage.content.length > 20 ? '...' : ''),
          isFree: false,
          unread: false,
          lastPaidMessageDate: date,
          lastPaidMessageTime: time,
          unreadPaidMessagesCount: 0,
          ...flags,
        });
      }
    }

    return result;
  }

  async getInboxGroupedByUser(userId: number): Promise<GroupedMessageDto[]> {
    const messages = await this.messageRepo.find({
      where: { to_id: userId, deleted_to: false },
      order: { created_at: 'DESC' },
      relations: ['from', 'from.userImages'],
    });

    if (!messages.length) return [];

    // رفع N+1
    const userIds = [...new Set(messages.map((msg) => msg.from_id))];
    const users = await this.userRepo.find({
      where: { id: In(userIds) },
      select: ['id', 'status'],
    });
    const userStatusMap = new Map(users.map((u) => [u.id, u.status]));

    const result: GroupedMessageDto[] = [];

    for (const fromId of userIds) {
      const userMessages = messages.filter((msg) => msg.from_id === fromId);
      const freeMessages = userMessages.filter((msg) => msg.is_free);
      const paidMessages = userMessages.filter((msg) => !msg.is_free);
      const lastFreeMessage = freeMessages[0];
      const lastPaidMessage = paidMessages[0];
      const targetStatus = userStatusMap.get(fromId);

      const flags = this.getUserFlagsSync(targetStatus);
      const avatar = await this.getAuthorizedAvatar(userMessages[0].from, fromId, userId);

      if (freeMessages.length > 0 && lastFreeMessage) {
        const { date, time } = formatToJalali(lastFreeMessage.created_at);
        result.push({
          userId: fromId,
          name: userMessages[0].from.nickname,
          avatar,
          lastMessageSnippet:
            lastFreeMessage.content.slice(0, 20) +
            (lastFreeMessage.content.length > 20 ? '...' : ''),
          isFree: true,
          unread: freeMessages.some((m) => !m.read_at),
          lastFreeMessageDate: date,
          lastFreeMessageTime: time,
          unreadFreeMessagesCount: freeMessages.filter((m) => !m.read_at)
            .length,
          ...flags,
        });
      }

      if (paidMessages.length > 0 && lastPaidMessage) {
        const { date, time } = formatToJalali(lastPaidMessage.created_at);
        result.push({
          userId: fromId,
          name: userMessages[0].from.nickname,
          avatar,
          lastMessageSnippet:
            lastPaidMessage.content.slice(0, 20) +
            (lastPaidMessage.content.length > 20 ? '...' : ''),
          isFree: false,
          unread: paidMessages.some((m) => !m.read_at),
          lastPaidMessageDate: date,
          lastPaidMessageTime: time,
          unreadPaidMessagesCount: paidMessages.filter((m) => !m.read_at)
            .length,
          ...flags,
        });
      }
    }

    return result;
  }

  // sync version برای رفع N+1 در grouped queries
  private getUserFlagsSync(status?: string) {
    return {
      isSuspended: status === 'suspended',
      isResigned: status === 'resigned',
      isAdminBlocked: status === 'admin_blocked',
    };
  }

  async getUserMessages(userId: number) {
    const messages = await this.messageRepo.find({
      where: { from_id: userId },
      order: { created_at: 'DESC' },
      take: 200,
    });
    return messages.map((m) => m.content);
  }

  async getConversation(
    userId: number,
    targetId: number,
    page = 0,
    limit = 20,
  ): Promise<Message[]> {
    return this.messageRepo
      .createQueryBuilder('m')
      .leftJoinAndSelect('m.from', 'from')
      .leftJoinAndSelect('m.to', 'to')
      .where(
        `
      (
        m.from_id = :userId
        AND m.to_id = :targetId
        AND m.deleted_from = false
      )
      OR
      (
        m.from_id = :targetId
        AND m.to_id = :userId
        AND m.deleted_to = false
      )
      `,
        { userId, targetId },
      )
      .orderBy('m.created_at', 'DESC')
      .skip(page * limit)
      .take(limit)
      .getMany();
  }

  async editMessage(
    messageId: number,
    userId: number,
    content: string,
    acceptModerationWarning = false,
    operationId?: string,
  ) {
    const message = await this.messageRepo.findOne({
      where: { id: messageId, from_id: userId, read_at: IsNull() },
    });
    if (!message) {
      throw new NotFoundException('پیام یافت نشد یا امکان ویرایش وجود ندارد');
    }

    // 🔴 بررسی ماژریشن محتوای جدید
    const moderationResult = await this.moderationService.moderateMessage(
      content,
      message.from_id,
      message.to_id,
      undefined,
      acceptModerationWarning,
      operationId,
      'commit',
    );

    if (
      moderationResult.action === 'pending' ||
      moderationResult.flags?.includes('moderation_unavailable')
    ) {
      throw new ServiceUnavailableException({
        statusCode: HttpStatus.SERVICE_UNAVAILABLE,
        code: 'MODERATION_UNAVAILABLE',
        message: 'بررسی امنیتی در دسترس نیست؛ ویرایش پیام انجام نشد.',
        retryable: true,
      });
    }

    if (
      moderationResult.severity === 'medium' &&
      moderationResult.action !== 'block' &&
      !acceptModerationWarning
    ) {
      throw new ConflictException({
        statusCode: HttpStatus.CONFLICT,
        code: 'MODERATION_CONFIRMATION_REQUIRED',
        message: 'این ویرایش دارای هشدار محتوایی متوسط است؛ تأیید صریح لازم است.',
        severity: moderationResult.severity,
        requiresConfirmation: true,
      });
    }

    if (moderationResult.action === 'block') {
      this.logger.warn(
        `Edited message blocked by moderation: user ${message.from_id} -> ${message.to_id}, severity: ${moderationResult.severity}`,
      );
      throw new HttpException(
        'پیام شما به دلیل محتوای نامناسب قابل ویرایش نیست.',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    // ذخیره محتوای جدید با وضعیت ماژریشن به‌روزرسانی‌شده
    message.content = content;
    message.moderationStatus =
      moderationResult.severity === 'low' ? 'approved' : 'flagged';

    const saved = await this.messageRepo.save(message);

    // لاگ رویداد (اختیاری—می‌توانید اضافه کنید)
    this.userEventService
      .log({
        userId,
        type: EventType.PROFILE_UPDATE,
        metadata: {
          messageId: saved.id,
          edited: true,
          moderationSeverity: moderationResult.severity,
        },
      })
      .catch((err) =>
        this.logger.error('Failed to log message edit event', err),
      );

    return saved;
  }

  async reportMessage(messageId: number, userId: number) {
    const message = await this.messageRepo.findOne({
      where: [
        { id: messageId, to_id: userId },
        { id: messageId, from_id: userId },
      ],
    });
    if (!message) throw new NotFoundException('پیام یافت نشد');

    // بررسی گزارش تکراری
    const existingReportEvent = await this.userEventService.findReportEvent(
      userId,
      messageId,
    );

    if (existingReportEvent) {
      throw new ConflictException('این پیام قبلاً توسط شما گزارش شده است.');
    }

    await this.userEventService.log({
      userId,
      type: EventType.MESSAGE_REPORTED,
      targetUserId: message.from_id,
      metadata: {
        messageId,
        reportedBy: userId,
        reportedAt: new Date().toISOString(),
      },
    });
    return { success: true };
  }

  async getTotalUnreadCount(userId: number): Promise<number> {
    return this.messageRepo.count({
      where: { to_id: userId, read_at: IsNull(), deleted_to: false },
    });
  }

  async deleteAllMessages(userId: number) {
    await Promise.all([
      this.messageRepo.update(
        { to_id: userId, deleted_to: false },
        { deleted_to: true },
      ),
      this.messageRepo.update(
        { from_id: userId, deleted_from: false },
        { deleted_from: true, deleted_to: true },
      ),
    ]);
    return { success: true };
  }

  async deleteConversation(userId: number, targetUserId: number) {
    await Promise.all([
      this.messageRepo.update(
        { to_id: userId, from_id: targetUserId, deleted_to: false },
        { deleted_to: true },
      ),
      this.messageRepo.update(
        { from_id: userId, to_id: targetUserId, deleted_from: false },
        { deleted_from: true, deleted_to: true },
      ),
    ]);
    return { success: true };
  }

  async deleteSingleMessage(messageId: number, userId: number) {
    const message = await this.messageRepo.findOne({
      where: {
        id: messageId,
        from_id: userId,
      },
    });

    if (!message) {
      throw new NotFoundException(
        'پیام یافت نشد یا امکان حذف وجود ندارد (ممکن است خوانده شده باشد یا متعلق به شما نباشد).',
      );
    }

    message.deleted_from = true;
    message.deleted_to = true;
    await this.messageRepo.save(message);

    // لاگ رویداد
    await this.userEventService
      .log({
        userId,
        type: EventType.MESSAGE_DELETED,
        targetUserId: message.to_id,
        metadata: { messageId },
      })
      .catch((err) => this.logger.error('Failed to log delete event', err));

    return { success: true, messageId };
  }

  async markAllAsRead(userId: number, targetUserId: number) {
    await this.messageRepo.update(
      { from_id: targetUserId, to_id: userId, read_at: IsNull() },
      { read_at: new Date() },
    );
    return { success: true };
  }
}
