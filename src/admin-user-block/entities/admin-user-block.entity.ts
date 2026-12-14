import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { User } from 'src/users/entities/user.entity';

@Entity('admin_user_blocks')
@Index('IDX_admin_user_blocks_user_status', ['userId', 'status'])
@Index('IDX_admin_user_blocks_status_ends_at', ['status', 'endsAt'])
export class AdminUserBlock {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column()
  userId!: number;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'userId' })
  user!: User;

  @Column({ type: 'varchar', length: 16 })
  actorType!: 'admin' | 'system';

  // Admin database is separate; this is an audit identifier, not a User FK.
  @Column({ type: 'int', nullable: true })
  actorId!: number | null;

  @Column({ type: 'varchar', length: 32 })
  source!: string;

  @Column({ type: 'text' })
  reason!: string;

  @Column({ type: 'datetime', precision: 3 })
  startsAt!: Date;

  // NULL means indefinite.
  @Column({ type: 'datetime', precision: 3, nullable: true })
  endsAt!: Date | null;

  @Column({ type: 'varchar', length: 16, default: 'active' })
  status!: 'active' | 'expired' | 'revoked';

  @Column({ type: 'varchar', length: 128, unique: true })
  operationId!: string;

  @CreateDateColumn({ type: 'datetime', precision: 3 })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'datetime', precision: 3 })
  updatedAt!: Date;
}
