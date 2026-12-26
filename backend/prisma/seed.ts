import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, UserRole } from '../src/generated/prisma/client';
import { hashPassword } from '../src/common/crypto.util';

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL,
});
const prisma = new PrismaClient({ adapter });

async function main() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'ปฏิเสธการรัน seed บน production: seed สร้างบัญชีทดสอบที่มีรหัสผ่านเริ่มต้น ห้ามใช้กับข้อมูลจริง',
    );
  }

  console.log('🌱 Starting database seeding (Users only)...');
  const defaultPassword = process.env.SEED_DEFAULT_PASSWORD || 'Sems@2026!';
  const defaultPasswordHash = await hashPassword(defaultPassword);

  const admin = await prisma.user.upsert({
    where: { email: 'admin@kku.ac.th' },
    update: {
      name: 'ผู้ดูแลระบบ ทุนการศึกษา (Admin)',
      role: UserRole.ADMIN,
      isActive: true,
      passwordHash: defaultPasswordHash,
    },
    create: {
      email: 'admin@kku.ac.th',
      name: 'ผู้ดูแลระบบ ทุนการศึกษา (Admin)',
      role: UserRole.ADMIN,
      isActive: true,
      passwordHash: defaultPasswordHash,
    },
  });

  const evaluator1 = await prisma.user.upsert({
    where: { email: 'evaluator1@kku.ac.th' },
    update: {
      name: 'ศ.ดร. สุรชัย ใจมั่น (กรรมการประเมินทุน 1)',
      role: UserRole.EVALUATOR,
      isActive: true,
      passwordHash: defaultPasswordHash,
    },
    create: {
      email: 'evaluator1@kku.ac.th',
      name: 'ศ.ดร. สุรชัย ใจมั่น (กรรมการประเมินทุน 1)',
      role: UserRole.EVALUATOR,
      isActive: true,
      passwordHash: defaultPasswordHash,
    },
  });

  const evaluator2 = await prisma.user.upsert({
    where: { email: 'evaluator2@kku.ac.th' },
    update: {
      name: 'ผศ.ดร. วิภาดา เกียรติสกุล (กรรมการประเมินทุน 2)',
      role: UserRole.EVALUATOR,
      isActive: true,
      passwordHash: defaultPasswordHash,
    },
    create: {
      email: 'evaluator2@kku.ac.th',
      name: 'ผศ.ดร. วิภาดา เกียรติสกุล (กรรมการประเมินทุน 2)',
      role: UserRole.EVALUATOR,
      isActive: true,
      passwordHash: defaultPasswordHash,
    },
  });

  const evaluator3 = await prisma.user.upsert({
    where: { email: 'evaluator3@kku.ac.th' },
    update: {
      name: 'รศ.ดร. นพดล เจริญพร (กรรมการประเมินทุน 3)',
      role: UserRole.EVALUATOR,
      isActive: true,
      passwordHash: defaultPasswordHash,
    },
    create: {
      email: 'evaluator3@kku.ac.th',
      name: 'รศ.ดร. นพดล เจริญพร (กรรมการประเมินทุน 3)',
      role: UserRole.EVALUATOR,
      isActive: true,
      passwordHash: defaultPasswordHash,
    },
  });

  console.log('✅ Users ready:', {
    admin: admin.email,
    evaluator1: evaluator1.email,
    evaluator2: evaluator2.email,
    evaluator3: evaluator3.email,
  });

  console.log(
    '🎉 Seeding completed! Database is clean and ready for custom setup.',
  );
}

main()
  .catch((e) => {
    console.error('❌ Seeding failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
