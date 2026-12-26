import {
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { User } from 'src/users/entities/user.entity';
import { UserImage } from './user_image.entity';

@Entity('user_image_selected_users')
@Unique('uq_user_image_selected_user', ['image', 'user'])
@Index('idx_user_image_selected_users_user', ['user'])
export class UserImageSelectedUser {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => UserImage, (image) => image.selectedUsers, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'user_image_id' })
  image: UserImage;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @CreateDateColumn({ type: 'timestamp' })
  created_at: Date;
}
