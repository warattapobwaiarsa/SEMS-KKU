import { validate } from 'class-validator';
import { CreateUserDto, UpdateUserDto } from './dto/user.dto';
import { UserRole } from '../generated/prisma/client';

describe('user DTO validation', () => {
  it('accepts a valid admin or evaluator account', async () => {
    const dto = Object.assign(new CreateUserDto(), {
      name: 'Test Evaluator',
      email: 'evaluator@kku.ac.th',
      password: 'password123',
      role: UserRole.EVALUATOR,
    });

    expect(await validate(dto)).toEqual([]);
  });

  it('rejects short passwords', async () => {
    const dto = Object.assign(new CreateUserDto(), {
      name: 'Test Evaluator',
      email: 'evaluator@kku.ac.th',
      password: '1234567',
      role: UserRole.EVALUATOR,
    });

    expect(await validate(dto)).not.toEqual([]);
  });

  it('rejects invalid email addresses', async () => {
    const dto = Object.assign(new CreateUserDto(), {
      name: 'Test User',
      email: 'not-an-email',
      password: 'password123',
      role: UserRole.ADMIN,
    });

    expect(await validate(dto)).not.toEqual([]);
  });

  it('does not expose account expiry in update DTO', () => {
    const dto = new UpdateUserDto();
    expect(Object.prototype.hasOwnProperty.call(dto, 'expiresAt')).toBe(false);
  });
});
