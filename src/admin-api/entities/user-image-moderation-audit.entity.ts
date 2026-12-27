import { Entity, PrimaryGeneratedColumn, Column, Index } from 'typeorm';

@Entity('user_image_moderation_audits')
@Index('idx_image_moderation_audit_image', ['imageId'])
@Index('idx_image_moderation_audit_owner', ['ownerUserId'])
@Index('idx_image_moderation_audit_admin', ['adminId'])
@Index('idx_image_moderation_audit_created', ['createdAt'])
export class UserImageModerationAudit {
  @PrimaryGeneratedColumn({
    type: 'bigint',
    unsigned: true,
  })
  id: string;

  @Column({
    name: 'image_id',
    type: 'bigint',
    unsigned: true,
    nullable: true,
  })
  imageId: string | null;

  @Column({
    name: 'owner_user_id',
    type: 'bigint',
    unsigned: true,
  })
  ownerUserId: string;

  @Column({
    name: 'admin_id',
    type: 'bigint',
    unsigned: true,
  })
  adminId: string;

  @Column({
    type: 'enum',
    enum: ['approved', 'rejected', 'requeued'],
  })
  action: 'approved' | 'rejected' | 'requeued';

  @Column({
    name: 'previous_status',
    type: 'varchar',
    length: 20,
  })
  previousStatus: string;

  @Column({
    name: 'new_status',
    type: 'varchar',
    length: 20,
  })
  newStatus: string;

  @Column({
    type: 'text',
    nullable: true,
  })
  reason: string | null;

  @Column({
    name: 'created_at',
    type: 'timestamp',
    default: () => 'CURRENT_TIMESTAMP',
  })
  createdAt: Date;
}
