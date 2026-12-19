import { validate } from 'class-validator';
import { CreateUserDto, UpdateUserDto } from './dto/user.dto';
import { UserRole } from '@prisma/client';

describe('user DTO validation', () => {
  it('accepts a valid admin or evaluator account without password', async () => {
    const dto = Object.assign(new CreateUserDto(), {
      name: 'Test Evaluator',
      email: 'evaluator@kku.ac.th',
      role: UserRole.EVALUATOR,
    });

    expect(await validate(dto)).toEqual([]);
  });

  it('rejects missing name or email', async () => {
    const dto = Object.assign(new CreateUserDto(), {
      email: 'evaluator@kku.ac.th',
      role: UserRole.EVALUATOR,
    });

    expect(await validate(dto)).not.toEqual([]);
  });

  it('rejects invalid email addresses', async () => {
    const dto = Object.assign(new CreateUserDto(), {
      name: 'Test User',
      email: 'not-an-email',
      role: UserRole.ADMIN,
    });

    expect(await validate(dto)).not.toEqual([]);
  });

  it('does not expose account expiry or password in update DTO', () => {
    const dto = new UpdateUserDto();
    expect(Object.prototype.hasOwnProperty.call(dto, 'expiresAt')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(dto, 'password')).toBe(false);
  });
});
