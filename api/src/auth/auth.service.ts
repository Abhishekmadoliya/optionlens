import {
  ConflictException,
  Injectable,
  Logger,
  OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { Repository } from 'typeorm';
import { DEMO_USER, config } from '../config';
import { User } from '../strategies/strategy.entity';

@Injectable()
export class AuthService implements OnModuleInit {
  private readonly log = new Logger(AuthService.name);
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly jwt: JwtService,
  ) {}

  async onModuleInit(): Promise<void> {
    if (!config.seedDemo) return;
    if (!(await this.users.findOne({ where: { email: DEMO_USER.email } }))) {
      await this.signup(DEMO_USER.email, DEMO_USER.password);
      this.log.log(`Seeded demo user ${DEMO_USER.email}`);
    }
  }

  async signup(email: string, password: string) {
    const e = email.trim().toLowerCase();
    if (await this.users.findOne({ where: { email: e } }))
      throw new ConflictException('Email already registered');
    const user = await this.users.save(
      this.users.create({ email: e, passwordHash: await bcrypt.hash(password, 10) }),
    );
    return this.token(user);
  }

  async login(email: string, password: string) {
    const user = await this.users.findOne({ where: { email: email.trim().toLowerCase() } });
    const ok = user ? await bcrypt.compare(password, user.passwordHash) : false;
    if (!user || !ok) throw new UnauthorizedException('Wrong email or password');
    return this.token(user);
  }

  private async token(user: User) {
    return {
      token: await this.jwt.signAsync({ sub: user.id, email: user.email }),
      user: { id: user.id, email: user.email },
    };
  }
}
