import { Body, Controller, Get, HttpCode, Post, UseGuards } from '@nestjs/common';
import { AuthGuard, AuthUser, CurrentUser } from '../common/auth.guard';
import { CredentialsDto } from './auth.dto';
import { AuthService } from './auth.service';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('signup') signup(@Body() b: CredentialsDto) {
    return this.auth.signup(b.email, b.password);
  }

  @Post('login') @HttpCode(200) login(@Body() b: CredentialsDto) {
    return this.auth.login(b.email, b.password);
  }

  @Get('me') @UseGuards(AuthGuard) me(@CurrentUser() u: AuthUser) {
    return u;
  }
}
