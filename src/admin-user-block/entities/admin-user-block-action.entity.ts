import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { AdminUserBlock } from './admin-user-block.entity';

@Entity('admin_user_block_actions')
@Index('IDX_admin_user_block_actions_block_created', [
  'adminUserBlockId',
  'createdAt',
])
export class AdminUserBlockAction {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column()
  adminUserBlockId!: number;

  @ManyToOne(() => AdminUserBlock, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'adminUserBlockId' })
  adminUserBlock!: AdminUserBlock;

  @Column({ type: 'varchar', length: 16 })
  actorType!: 'admin' | 'system';

  @Column({ type: 'int', nullable: true })
  actorId!: number | null;

  @Column({ type: 'varchar', length: 24 })
  actionType!:
    | 'created'
    | 'extended'
    | 'made_indefinite'
    | 'revoked'
    | 'expired'
    | 'suppressed';

  @Column({ type: 'text', nullable: true })
  reason!: string | null;

  @Column({ type: 'datetime', precision: 3, nullable: true })
  previousEndsAt!: Date | null;

  @Column({ type: 'datetime', precision: 3, nullable: true })
  newEndsAt!: Date | null;

  @Column({ type: 'varchar', length: 128, unique: true })
  operationId!: string;

  @Column({ type: 'json', nullable: true })
  metadata!: Record<string, unknown> | null;

  @CreateDateColumn({ type: 'datetime', precision: 3 })
  createdAt!: Date;
}
