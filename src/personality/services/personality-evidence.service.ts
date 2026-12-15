import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { Message } from '../../message/entities/message.entity';
import { SupportTicket, TicketCategory } from '../../ai-support/entities/ticket.entity';
import { TicketMessage, MessageType } from '../../ai-support/entities/ticket-message.entity';
import { AssistantMessage } from '../../ai-assistant/entities/assistant-message.entity';

export type PersonalityTextSourceScope = 'profile' | 'messages' | 'support_tickets' | 'assistant_prompts';

export interface PersonalityEvidenceDocument {
  sourceType:
    | 'self_introduction'
    | 'profile_hobby'
    | 'profile_value'
    | 'chat_message'
    | 'support_ticket_description'
    | 'support_ticket_message'
    | 'assistant_prompt';
  sourceId: string;
  sourceCreatedAt: string | null;
  sourceTimeKind: 'created_at' | 'updated_at';
  extractedAt: string;
  text: string;
}

const EXCLUDED_TICKET_CATEGORIES = [
  TicketCategory.REPORT,
  TicketCategory.BILLING,
];

@Injectable()
export class PersonalityEvidenceService {
  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Message)
    private readonly messageRepo: Repository<Message>,
    @InjectRepository(SupportTicket)
    private readonly ticketRepo: Repository<SupportTicket>,
    @InjectRepository(TicketMessage)
    private readonly ticketMessageRepo: Repository<TicketMessage>,
    @InjectRepository(AssistantMessage)
    private readonly assistantMessageRepo: Repository<AssistantMessage>,
  ) {}

  private cleanText(value: unknown): string {
    if (typeof value !== 'string') return '';
    return value
      .normalize('NFKC')
      .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+[.][A-Z]{2,}/gi, '[ایمیل حذف شد]')
      .replace(/https?:[/][/][^\s]+/gi, '[پیوند حذف شد]')
      .replace(/[+0-9۰-۹٠-٩][+0-9۰-۹٠-٩(). -]{7,}[0-9۰-۹٠-٩]/g, '[شماره حذف شد]')
      .replace(/[ي]/g, 'ی')
      .replace(/[ك]/g, 'ک')
      .replace(/[\r\n\t]+/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim()
      .slice(0, 1200);
  }

  private toIso(value: Date | string | null | undefined): string | null {
    if (!value) return null;
    const date = value instanceof Date ? value : new Date(value);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }

  async collect(
    userId: number,
    requestedScopes: PersonalityTextSourceScope[],
  ): Promise<PersonalityEvidenceDocument[]> {
    const scopes = new Set(requestedScopes);
    const extractedAt = new Date().toISOString();
    const documents: PersonalityEvidenceDocument[] = [];

    if (scopes.has('profile')) {
      const user = await this.userRepo.findOne({
        where: { id: userId },
        select: ['id', 'aboutme', 'hobbies_self', 'values_self', 'createdAt', 'updatedAt'],
      });
      if (user) {
        const profileDate = this.toIso(user.updatedAt ?? user.createdAt);
        const addProfileField = (
          sourceType: PersonalityEvidenceDocument['sourceType'],
          field: string,
          value: unknown,
        ) => {
          const text = this.cleanText(value);
          if (text.length < 12) return;
          documents.push({
            sourceType,
            sourceId: `user:${userId}:${field}`,
            sourceCreatedAt: profileDate,
            sourceTimeKind: 'updated_at',
            extractedAt,
            text,
          });
        };

        addProfileField('self_introduction', 'aboutme', user.aboutme);
        (Array.isArray(user.hobbies_self) ? user.hobbies_self : []).forEach(
          (value, index) => addProfileField('profile_hobby', `hobbies_self:${index}`, value),
        );
        (Array.isArray(user.values_self) ? user.values_self : []).forEach(
          (value, index) => addProfileField('profile_value', `values_self:${index}`, value),
        );
      }
    }

    if (scopes.has('messages')) {
      const messages = await this.messageRepo
        .createQueryBuilder('message')
        .where('message.from_id = :userId', { userId })
        .andWhere('message.deleted_from = false')
        .andWhere('message.moderationStatus = :moderationStatus', {
          moderationStatus: 'approved',
        })
        .orderBy('message.created_at', 'DESC')
        .take(40)
        .getMany();

      for (const message of messages.reverse()) {
        const text = this.cleanText(message.content);
        if (text.length < 12) continue;
        documents.push({
          sourceType: 'chat_message',
          sourceId: `message:${message.id}`,
          sourceCreatedAt: this.toIso(message.created_at),
          sourceTimeKind: 'created_at',
          extractedAt,
          text,
        });
      }
    }

    if (scopes.has('assistant_prompts')) {
      const prompts = await this.assistantMessageRepo
        .createQueryBuilder('assistantMessage')
        .innerJoin('assistantMessage.conversation', 'conversation')
        .innerJoin('conversation.user', 'owner')
        .where('owner.id = :userId', { userId })
        .andWhere('assistantMessage.sender = :sender', { sender: 'user' })
        .orderBy('assistantMessage.createdAt', 'DESC')
        .take(40)
        .getMany();

      for (const prompt of prompts.reverse()) {
        const text = this.cleanText(prompt.content);
        if (text.length < 12) continue;
        documents.push({
          sourceType: 'assistant_prompt',
          sourceId: `assistant-message:${prompt.id}`,
          sourceCreatedAt: this.toIso(prompt.createdAt),
          sourceTimeKind: 'created_at',
          extractedAt,
          text,
        });
      }
    }

    if (scopes.has('support_tickets')) {
      const tickets = await this.ticketRepo
        .createQueryBuilder('ticket')
        .where('ticket.userId = :userId', { userId })
        .andWhere('ticket.category NOT IN (:...excluded)', {
          excluded: EXCLUDED_TICKET_CATEGORIES,
        })
        .orderBy('ticket.createdAt', 'DESC')
        .take(20)
        .getMany();

      for (const ticket of tickets) {
        const text = this.cleanText([ticket.title, ticket.description].filter(Boolean).join('. '));
        if (text.length < 12) continue;
        documents.push({
          sourceType: 'support_ticket_description',
          sourceId: `support-ticket:${ticket.id}`,
          sourceCreatedAt: this.toIso(ticket.createdAt),
          sourceTimeKind: 'created_at',
          extractedAt,
          text,
        });
      }

      const ticketMessages = await this.ticketMessageRepo
        .createQueryBuilder('ticketMessage')
        .innerJoin('ticketMessage.ticket', 'ticket')
        .where('ticket.userId = :userId', { userId })
        .andWhere('ticketMessage.senderId = :userId', { userId })
        .andWhere('ticketMessage.type = :type', { type: MessageType.USER })
        .andWhere('ticketMessage.isAIGenerated = false')
        .andWhere('ticket.category NOT IN (:...excluded)', {
          excluded: EXCLUDED_TICKET_CATEGORIES,
        })
        .orderBy('ticketMessage.createdAt', 'DESC')
        .take(40)
        .getMany();

      for (const message of ticketMessages.reverse()) {
        const text = this.cleanText(message.content);
        if (text.length < 12) continue;
        documents.push({
          sourceType: 'support_ticket_message',
          sourceId: `ticket-message:${message.id}`,
          sourceCreatedAt: this.toIso(message.createdAt),
          sourceTimeKind: 'created_at',
          extractedAt,
          text,
        });
      }
    }

    // Keep prompt size bounded and prefer stable self-description before recent writings.
    const profileSources = documents.filter((document) =>
      ['self_introduction', 'profile_hobby', 'profile_value'].includes(document.sourceType),
    );
    const authoredSources = documents
      .filter((document) =>
        !['self_introduction', 'profile_hobby', 'profile_value'].includes(document.sourceType),
      )
      .sort((a, b) =>
        (b.sourceCreatedAt ?? '').localeCompare(a.sourceCreatedAt ?? ''),
      );
    const bounded: PersonalityEvidenceDocument[] = [];
    let remainingCharacters = 12_000;
    for (const document of [...profileSources, ...authoredSources]) {
      if (bounded.length >= 60 || remainingCharacters <= 0) break;
      const text = document.text.slice(0, remainingCharacters);
      if (text.length < 12) continue;
      bounded.push({ ...document, text });
      remainingCharacters -= text.length;
    }

    return bounded;
  }
}
