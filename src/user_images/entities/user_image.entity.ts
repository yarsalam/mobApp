import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { User } from 'src/users/entities/user.entity';
import { ImageVisibility } from '../enums/image-visibility.enum';
import { UserImageSelectedUser } from './user-image-selected-user.entity';

@Entity('user_images')
export class UserImage {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 255 })
  filename: string;

  @Column({ type: 'varchar', length: 255 })
  path: string;

  @Column({ type: 'varchar', length: 255 })
  url: string;

  @Column({
    type: 'enum',
    enum: ImageVisibility,
    default: ImageVisibility.PRIVATE,
  })
  visibility: ImageVisibility;

  @OneToMany(() => UserImageSelectedUser, (selection) => selection.image)
  selectedUsers: UserImageSelectedUser[];

  @Column({ type: 'boolean', default: false })
  approved: boolean;

  @ManyToOne(() => User, (user) => user.userImages, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'boolean', default: false })
  isMain: boolean;

  @Column({ default: 0 })
  views: number;

  @Column({ default: 0 })
  likes: number;

  @Column({ type: 'float', nullable: true })
  engagementScore?: number;

  @Column({ type: 'float', nullable: true })
  aiQualityScore?: number | null;

  @Column({ type: 'int', nullable: true })
  faceCount?: number | null;

  @Column({ type: 'float', nullable: true })
  smileScore?: number;

  @Column({
    type: 'enum',
    enum: ['pending', 'approved', 'flagged', 'rejected'],
    default: 'pending',
  })
  moderationStatus: string;

  @Column({ type: 'varchar', length: 20, default: 'pending' })
  aiAnalysisStatus: 'pending' | 'processing' | 'completed' | 'failed';

  @Column({ type: 'varchar', length: 20, default: 'unknown' })
  aiSafetyStatus: 'unknown' | 'clear' | 'flagged' | 'unavailable';

  @Column({ type: 'json', nullable: true })
  aiAnalysisResult?: Record<string, any> | null;

  @Column({ type: 'timestamp', nullable: true })
  aiAnalyzedAt?: Date | null;

  @Column({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  created_at: Date;

  @Column({
    type: 'timestamp',
    default: () => 'CURRENT_TIMESTAMP',
    onUpdate: 'CURRENT_TIMESTAMP',
  })
  updated_at: Date;
}
