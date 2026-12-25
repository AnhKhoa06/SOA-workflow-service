import { Body, Controller, Get, Headers, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { WorkflowService } from './workflow.service';
import { AuthCredentialsDto } from './dto/workflow.dto';

@ApiTags('0. Hệ thống & Xác thực (Auth Service :3000)')
@Controller('api')
export class AuthProxyController {
  constructor(private readonly service: WorkflowService) {}

  @Get('health')
  @ApiOperation({
    summary: 'Kiểm tra trạng thái kết nối tới 4 dịch vụ (3000, 3001, 3002, 3003)',
  })
  health() {
    return this.service.getHealth();
  }

  @Post('auth/login')
  @ApiOperation({
    summary: 'Đăng nhập qua Auth Service (tự động mã hóa Base64 mật khẩu)',
  })
  login(@Body() dto: AuthCredentialsDto) {
    return this.service.login(dto);
  }

  @Post('auth/register')
  @ApiOperation({
    summary: 'Đăng ký tài khoản mới qua Auth Service',
  })
  register(@Body() dto: AuthCredentialsDto) {
    return this.service.register(dto);
  }

  @Post('auth/verify')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Kiểm tra tính hợp lệ của JWT token qua POST localhost:3000/auth',
  })
  verify(@Headers('authorization') auth: string) {
    return this.service.verifyToken(auth);
  }
}
