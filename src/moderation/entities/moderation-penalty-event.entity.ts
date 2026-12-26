import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/** Immutable audit ledger for penalty additions and daily recovery entries. */
@Entity('moderation_penalty_events')
@Index('UQ_moderation_penalty_events_event_key', ['eventKey'], { unique: true })
@Index('IDX_moderation_penalty_events_user_occurred', ['userId', 'occurredAt'])
export class ModerationPenaltyEvent {
  @PrimaryGeneratedColumn()
  id: number;

  // Stable across retries and alternate processing paths.
  @Column({ type: 'varchar', length: 191 })
  eventKey: string;

  @Column({ type: 'int' })
  userId: number;

  // penalty_added | recovery_applied | recovery_completed
  @Column({ type: 'varchar', length: 32 })
  eventType: string;

  @Column({ type: 'varchar', length: 20, nullable: true })
  severity: string | null;

  @Column({ type: 'decimal', precision: 12, scale: 6, default: 0 })
  penaltyAmount: string;

  @Column({ type: 'decimal', precision: 12, scale: 6, default: 0 })
  recoveredAmount: string;

  @Column({ type: 'decimal', precision: 12, scale: 6, default: 0 })
  activePenaltyAfter: string;

  @Column({ type: 'int', unsigned: true, default: 0 })
  cycleNumber: number;

  @Column({ type: 'varchar', length: 64, nullable: true })
  source: string | null;

  // Opaque reference only; never store message content here.
  @Column({ type: 'varchar', length: 191, nullable: true })
  referenceId: string | null;

  @Column({ type: 'datetime', precision: 3 })
  occurredAt: Date;

  @CreateDateColumn({ type: 'datetime', precision: 3 })
  createdAt: Date;
}
