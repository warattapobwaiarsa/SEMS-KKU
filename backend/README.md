# SEMS Backend API (ระบบบริการ REST API หลังบ้าน)

> **บริการ REST API สำหรับระบบบริหารจัดการการประเมินทุนการศึกษา มหาวิทยาลัยขอนแก่น (SEMS-KKU)**  
> พัฒนาด้วย NestJS, TypeScript, Prisma ORM และฐานข้อมูล PostgreSQL

---

## 🚀 ภาพรวมระบบ (Overview)

**SEMS Backend API** รับผิดชอบตรรกะทางธุรกิจ, การยืนยันตัวตนผ่าน KKU Single Sign-On (ไม่เก็บรหัสผ่านในระบบ), การควบคุมสิทธิ์ตามบทบาท (RBAC), การบันทึกและคำนวณคะแนนประเมิน, การควบคุมสถานะรอบทุนและการจัดสรรทุน, การนำเข้า/ส่งออก Excel และ Audit Logging สำหรับ SEMS-KKU โดยอ่านค่าการเชื่อมต่อ KKU SSO จาก Environment Variables (`KKU_SSO_ENV`, `KKU_SSO_APP_ID`, `KKU_SSO_CLIENT_ID`, `KKU_SSO_CLIENT_SECRET`, `KKU_SSO_REDIRECT_URL`)

---

## 🛠️ สแตกเทคโนโลยีและไลบรารีหลัก (Tech Stack & Dependencies)

* **เฟรมเวิร์ก:** [NestJS](https://nestjs.org/) (TypeScript)
* **ORM:** [Prisma](https://www.prisma.io/)
* **ฐานข้อมูล:** PostgreSQL 16
* **การตรวจสอบความถูกต้องของข้อมูล (Validation):** `class-validator`, `class-transformer`
* **ความปลอดภัย (Security):** Session/RBAC guards และการเข้ารหัส AES-256-GCM ด้วย Node.js crypto
* **การทดสอบ (Testing):** Jest

---

## 📁 โครงสร้างโฟลเดอร์ (Directory Structure)

```text
backend/
├── prisma/
│   ├── schema.prisma        # โมเดลฐานข้อมูลและความสัมพันธ์ (Entities & Relations)
│   └── migrations/          # ประวัติการทำ Database Migration
├── src/
│   ├── prisma/              # PrismaService และ PrismaModule
│   ├── app.controller.ts    # คอนโทรลเลอร์ราก (Root Controller)
│   ├── app.module.ts        # โมดูลหลัก (Root Module)
│   ├── app.service.ts       # เซอร์วิสหลัก (Root Service)
│   └── main.ts              # จุดเริ่มต้นการรันระบบ (Bootstrap & Global Pipes)
└── package.json
```

---

## ⚙️ ขั้นตอนการติดตั้งและเริ่มต้นระบบ (Getting Started)

### 1. สิ่งที่ต้องเตรียม (Prerequisites)
ตรวจสอบให้แน่ใจว่าได้เปิดใช้งานฐานข้อมูล PostgreSQL เรียบร้อยแล้ว (สามารถเปิดผ่าน Docker Compose จาก Root โฟลเดอร์ได้):
```bash
docker compose up -d
```

### 2. ตั้งค่าสภาพแวดล้อม (Environment Setup)
ตั้งค่าจากไดเรกทอรีรากของ Monorepo โดยคัดลอกไฟล์ `.env.example` ที่ Root เป็น `.env` และกำหนดค่าให้ตรงกับ Docker Compose:
```bash
# รันจากไดเรกทอรีรากของ Repository
cp .env.example .env
```
อย่า commit ไฟล์ `.env` หรือเปิดเผยค่าความลับในไฟล์ดังกล่าว

### 3. ติดตั้ง Dependencies
ติดตั้ง Dependencies จากไดเรกทอรีรากเพื่อให้ npm จัดการ Workspace:
```bash
npm install
```

### 4. ซิงค์ฐานข้อมูลด้วย Prisma Migration & Generate Client
รันคำสั่งจากไดเรกทอรีราก:
```bash
# สร้าง Prisma Client และอัปเดตฐานข้อมูลสำหรับ Development
npm run prisma:generate
npm run prisma:migrate

# (ทางเลือกเสริม) เปิดดูและจัดการข้อมูลผ่าน Prisma Studio UI
npx prisma studio
```

### 5. เริ่มต้นรันเซิร์ฟเวอร์ (Start Application)
```bash
# โหมดพัฒนา (Watch mode - รีโหลดอัตโนมัติเมื่อโค้ดเปลี่ยน)
npm run dev:backend

# คอมไพล์และรันในโหมด Production
npm run build:backend
npm run start:prod --workspace=backend
```

ระบบ REST API จะพร้อมให้บริการที่ `http://localhost:4000` (หรือพอร์ตที่ระบุไว้ในคอนฟิก)

---

## 🧪 การรันชุดทดสอบ (Testing)

```bash
# รัน Backend Unit Tests จากไดเรกทอรีราก
npm run test --workspace=backend

# รัน Unit Tests แบบเฝ้าดูการเปลี่ยนแปลง (Watch mode)
npm run test:watch --workspace=backend

# ตรวจสอบเปอร์เซ็นต์ความครอบคลุมของการทดสอบ (Coverage)
npm run test:cov --workspace=backend
```

ขณะนี้ Backend มี Unit Tests แต่ยังไม่มีคำสั่งหรือโฟลเดอร์ E2E Tests แยกต่างหาก

---

## 🛡️ แนวปฏิบัติด้านความปลอดภัยและ PDPA

* **การควบคุมสิทธิ์ตามบทบาท (RBAC):** ตรวจสอบและบังคับใช้สิทธิ์ระหว่าง `Admin` และ `Evaluator` อย่างเคร่งครัดในระดับ Controller และ Route Guard
* **การปกป้องข้อมูลส่วนบุคคล:** ข้อมูลเลขประจำตัวประชาชนต้องได้รับการเข้ารหัสด้วย AES-256-GCM ก่อนจัดเก็บลงฐานข้อมูลเสมอ
* **การบันทึกประวัติ (Audit Trail):** บันทึกการกระทำสำคัญ เช่น การล็อกอิน, การเปลี่ยนสิทธิ์, การส่งออกข้อมูลรายงาน, และการเปิด/ปิดรอบทุน ลงตาราง Audit Log เสมอ
* **ห้ามเปิดเผย Secrets:** ห้าม Commit ข้อมูล `.env` หรือ Credential ที่เป็นความลับขึ้นสู่ Git Repository
