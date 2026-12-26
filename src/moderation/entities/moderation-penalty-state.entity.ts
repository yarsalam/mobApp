import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * Current temporary moderation penalty state for one user.
 * Base User.trustScore is deliberately not modified by this model.
 */
@Entity('moderation_penalty_states')
@Index('UQ_moderation_penalty_states_user_id', ['userId'], { unique: true })
export class ModerationPenaltyState {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int' })
  userId: number;

  // MySQL DECIMAL values are returned as strings by the driver.
  @Column({ type: 'decimal', precision: 12, scale: 6, default: 0 })
  activePenalty: string;

  // Fixed recovery baseline for the current 30-day cycle.
  @Column({ type: 'decimal', precision: 12, scale: 6, default: 0 })
  cyclePenaltyBaseline: string;

  @Column({ type: 'datetime', precision: 3, nullable: true })
  cycleStartedAt: Date | null;

  @Column({ type: 'int', unsigned: true, default: 0 })
  cycleNumber: number;

  @Column({ type: 'datetime', precision: 3, nullable: true })
  lastViolationAt: Date | null;

  // Set after the recovery notification is durably created.
  @Column({ type: 'datetime', precision: 3, nullable: true })
  recoveryNotificationSentAt: Date | null;

  @CreateDateColumn({ type: 'datetime', precision: 3 })
  createdAt: Date;

  @UpdateDateColumn({ type: 'datetime', precision: 3 })
  updatedAt: Date;
}
