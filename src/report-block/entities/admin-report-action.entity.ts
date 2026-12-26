import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('admin_report_actions')
@Index('UQ_admin_report_actions_actor_operation', ['actorId', 'operationId'], {
  unique: true,
})
@Index('IDX_admin_report_actions_report_created', ['reportId', 'createdAt'])
export class AdminReportAction {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: 'varchar', length: 128 })
  actorId!: string;

  @Column({ type: 'varchar', length: 96 })
  operationId!: string;

  @Column({ type: 'int' })
  reportId!: number;

  @Column({ type: 'varchar', length: 16 })
  actionType!: 'confirm' | 'reject';

  @Column({ type: 'char', length: 64 })
  requestHash!: string;

  @Column({ type: 'varchar', length: 16, default: 'completed' })
  status!: 'completed';

  @Column({ type: 'json' })
  result!: Record<string, unknown>;

  @CreateDateColumn({ type: 'datetime', precision: 3 })
  createdAt!: Date;
}
