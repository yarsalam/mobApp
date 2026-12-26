import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

@Entity('ai_image')
export class AiImage {
  @PrimaryGeneratedColumn()
  id: number;

  @Index()
  @Column()
  userId: number;

  @Index()
  @Column({ type: 'int', nullable: true })
  userImageId?: number;

  @Column()
  url: string;

  @Column({ nullable: true })
  path: string;

  @Column({ nullable: true })
  filename: string;

  @Column({ nullable: true })
  size: string;

  @Column({ type: 'float', nullable: true })
  qualityScore?: number;

  @Column({ type: 'float', nullable: true })
  engagementImpact?: number;

  @CreateDateColumn()
  createdAt: Date;
}
