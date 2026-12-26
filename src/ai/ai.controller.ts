import {
  BadRequestException,
  Body,
  Controller,
  Post,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AiService } from './ai.service';
import { PredictDto } from './dto/predict.dto';
import { EmbedDto } from './dto/embed.dto';
import { CompareDto } from './dto/compare.dto';
import { TrainDto } from './dto/train.dto';

@Controller('ai')
export class AiController {
  constructor(private readonly aiService: AiService) {}

  @Post('recommend')
  @UseGuards(JwtAuthGuard)
  async recommend(
    @Req() req: { user: { sub?: number | string; purpose?: string } },
    @Body()
    body: {
      candidateIds: number[];
    },
  ) {
    if (req.user?.purpose === 'registration') {
      throw new UnauthorizedException('تکمیل ثبت‌نام برای استفاده از پیشنهادها الزامی است');
    }

    const userId = Number(req.user?.sub);
    if (!Number.isSafeInteger(userId) || userId <= 0) {
      throw new UnauthorizedException('شناسه کاربر معتبر نیست');
    }

    if (
      !Array.isArray(body.candidateIds) ||
      body.candidateIds.some(
        (id) => !Number.isSafeInteger(id) || id <= 0,
      )
    ) {
      throw new BadRequestException('فهرست کاربران پیشنهادی معتبر نیست');
    }

    return this.aiService.recommend(
      userId,
      body.candidateIds,
    );
  }

  @Post('embed')
  @UseGuards(JwtAuthGuard)
  async embed(@Body() body: EmbedDto) {
    return this.aiService.embedText(body.text);
  }

  @Post('compare')
  async compare(@Body() body: CompareDto) {
    return this.aiService.compareTexts(body.text1, body.text2);
  }

  @Post('predict')
  async predict(@Body() body: PredictDto) {
    const { userA, userB } = body;
    return this.aiService.predict({ userA, userB });
  }

  @Post('train')
  async train(@Body() body: TrainDto) {
    return this.aiService.train(body.modelName, body.datasetPath);
  }
}
