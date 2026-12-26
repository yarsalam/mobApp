import {
  Controller,
  ForbiddenException,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  Req,
  Query,
  ParseIntPipe,
} from '@nestjs/common';
import { UsersService } from './users.service';
import { UpdateUserDto } from './dto/update-user.dto';
import { FilterUsersDto } from './dto/FilterUsersDto';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';
import { UserImageAccessService } from 'src/user_images/access/user-image-access.service';

@Controller('users')
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly userImageAccessService: UserImageAccessService,
  ) {}

  @UseGuards(JwtAuthGuard)
  @Get('all')
  async findAllUsersExceptMe(@Req() req) {
    const viewerId = this.authenticatedUserId(req);
    const users = await this.usersService.findAllUsersExceptMe(viewerId);

    return Promise.all(
      users.map(async (user) => {
        const visibleImages =
          await this.userImageAccessService.filterVisibleImages(
            user.userImages ?? [],
            user.id,
            viewerId,
          );

        return {
          id: user.id,
          nickname: user.nickname,
          gender: user.gender,
          city: user.city,
          province: user.province,
          nationality: user.nationality,
          education: user.education,
          employment: user.employment,
          height: user.height,
          weight: user.weight,
          marital: user.marital,
          aboutme: user.aboutme,
          hobbies_self: user.hobbies_self,
          values_self: user.values_self,
          isCompleted: user.isCompleted,
          isFaceVerified: user.isFaceVerified,
          userImages: visibleImages.map((image) => ({
            url: image.url,
            isMain: image.isMain,
          })),
        };
      }),
    );
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateUserDto: UpdateUserDto,
    @Req() req,
  ) {
    if (id !== this.authenticatedUserId(req)) {
      throw new ForbiddenException('فقط می‌توانید پروفایل خود را ویرایش کنید');
    }
    return this.usersService.update(id, updateUserDto);
  }

  @UseGuards(JwtAuthGuard)
  @Post('filter')
  async filterUsers(
    @Body() filterDto: FilterUsersDto,
    @Req() req,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const viewerId = this.authenticatedUserId(req);
    const users = await this.usersService.filterUsers(
      filterDto,
      viewerId,
      page ? +page : 0,
      limit ? +limit : 10,
    );

    return Promise.all(
      users.map(async (user) => {
        const visibleImages =
          await this.userImageAccessService.filterVisibleImages(
            user.userImages ?? [],
            user.id,
            viewerId,
          );
        const avatarImage =
          visibleImages.find((image) => image.isMain) ?? visibleImages[0];

        return {
          id: user.id,
          nickname: user.nickname,
          gender: user.gender,
          city: user.city,
          province: user.province,
          nationality: user.nationality,
          education: user.education,
          employment: user.employment,
          height: user.height,
          weight: user.weight,
          marital: user.marital,
          aboutme: user.aboutme,
          hobbies_self: user.hobbies_self,
          values_self: user.values_self,
          isCompleted: user.isCompleted,
          isFaceVerified: user.isFaceVerified,
          avatar: avatarImage?.url ??
            (user.gender === 'women'
              ? '/images/defaults/avatar-woman.jpg'
              : '/images/defaults/avatar-man.jpg'),
        };
      }),
    );
  }

  @UseGuards(JwtAuthGuard)
  @Post('filter/count')
  async filterUsersCount(@Body() filterDto: FilterUsersDto, @Req() req) {
    const count = await this.usersService.countFilteredUsers(
      filterDto,
      req.user.sub,
    );
    return { count };
  }

  @Get('explore')
  @UseGuards(JwtAuthGuard) // ← اضافه شد — باید لاگین باشه
  async exploreUsers(
    @Req() req,
    @Query('page', ParseIntPipe) page: number,
    @Query('limit', ParseIntPipe) limit: number,
  ) {
    const viewerId = this.authenticatedUserId(req);
    const users = await this.usersService.exploreUsers(viewerId, page, limit);

    return Promise.all(
      users.map(async (user) => {
        const visibleImages =
          await this.userImageAccessService.filterVisibleImages(
            user.userImages ?? [],
            user.id,
            viewerId,
          );

        return {
          id: user.id,
          nickname: user.nickname,
          gender: user.gender,
          city: user.city,
          province: user.province,
          nationality: user.nationality,
          education: user.education,
          employment: user.employment,
          height: user.height,
          weight: user.weight,
          marital: user.marital,
          aboutme: user.aboutme,
          hobbies_self: user.hobbies_self,
          values_self: user.values_self,
          isCompleted: user.isCompleted,
          isFaceVerified: user.isFaceVerified,
          userImages: visibleImages.map((image) => ({
            url: image.url,
            isMain: image.isMain,
          })),
        };
      }),
    );
  }

  @Get('recent-similar')
  @UseGuards(JwtAuthGuard) // ← اضافه شد
  async getRecentSimilarUsers(
    @Req() req, // ← اضافه شد
    @Query('limit') limit?: number,
    @Query('daysAgo') daysAgo?: number,
  ) {
    // userId از JWT می‌خونیم، نه از query param
    const userId = req.user.sub;
    return this.usersService.findRecentSimilarUsers(
      userId,
      limit ? +limit : 5,
      daysAgo ? +daysAgo : 30,
    );
  }

  @Get('profile/:id')
  @UseGuards(JwtAuthGuard)
  async getUserProfile(
    @Param('id', ParseIntPipe) id: number,
    @Req() req,
  ) {
    const viewerId = this.authenticatedUserId(req);
    const user = await this.usersService.findFullProfile(id);

    const visibleImages =
      await this.userImageAccessService.filterVisibleImages(
        user.userImages ?? [],
        user.id,
        viewerId,
      );

    // Never serialize User or UserImage entities.
    return {
      id: user.id,
      nickname: user.nickname,
      gender: user.gender,
      lastActive: user.lastActive,
      tier: user.tier,
      isFaceVerified: user.isFaceVerified,
      city: user.city,
      province: user.province,
      marital: user.marital,
      education: user.education,
      employment: user.employment,
      height: user.height,
      weight: user.weight,
      nationality: user.nationality,
      religion: user.religion,
      aboutme: user.aboutme,
      partner_about: user.partner_about,
      userImages: visibleImages.map((image) => ({
        url: image.url,
        isMain: image.isMain,
      })),
    };
  }

  private authenticatedUserId(req: { user?: { sub?: string | number } }): number {
    const userId = Number(req.user?.sub);
    if (!Number.isSafeInteger(userId) || userId <= 0) {
      throw new ForbiddenException('شناسه کاربر احراز هویت‌شده معتبر نیست');
    }
    return userId;
  }

  @Patch('me/suspend')
  @UseGuards(JwtAuthGuard)
  async suspendMyAccount(@Req() req) {
    return this.usersService.suspendAccount(this.authenticatedUserId(req));
  }

  @Patch('me/resign')
  @UseGuards(JwtAuthGuard)
  async resignMyAccount(@Req() req) {
    return this.usersService.resignAccount(this.authenticatedUserId(req));
  }

  // Keep the legacy routes, but never allow an authenticated user to mutate
  // another account by substituting a different ID in the URL.
  @Patch(':id/suspend')
  @UseGuards(JwtAuthGuard)
  async suspendAccount(@Param('id', ParseIntPipe) id: number, @Req() req) {
    if (id !== this.authenticatedUserId(req)) {
      throw new ForbiddenException('فقط می‌توانید حساب خود را تعلیق کنید');
    }
    return this.usersService.suspendAccount(id);
  }

  @Patch(':id/resign')
  @UseGuards(JwtAuthGuard)
  async resignAccount(@Param('id', ParseIntPipe) id: number, @Req() req) {
    if (id !== this.authenticatedUserId(req)) {
      throw new ForbiddenException('فقط می‌توانید حساب خود را غیرفعال کنید');
    }
    return this.usersService.resignAccount(id);
  }
}
