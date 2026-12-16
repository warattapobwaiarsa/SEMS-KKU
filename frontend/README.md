# SEMS-KKU Frontend

Frontend ของระบบ SEMS-KKU พัฒนาด้วย Next.js App Router, React และ TypeScript อยู่ใน npm workspace `frontend/`

## เริ่มต้นใช้งาน

ตั้งค่าไฟล์ `.env` ที่ไดเรกทอรีรากตาม `.env.example` และติดตั้ง Dependencies จาก Root ก่อน จากนั้นใช้คำสั่งต่อไปนี้จากไดเรกทอรีรากของ Repository:

```bash
npm run dev:frontend
```

เปิด [http://localhost:3000](http://localhost:3000) ในเบราว์เซอร์

## คำสั่งที่ใช้บ่อย

```bash
npm run build:frontend
npm run lint:frontend
npm run test --workspace=frontend
```

## โครงสร้างหน้าหลัก

- `src/app/(admin)/admin/` — หน้าจัดการรอบทุน เกณฑ์ ผู้ใช้งาน ผลประเมิน และการจัดสรรทุน
- `src/app/(evaluator)/evaluator/` — หน้ารอบทุนและแบบประเมินสำหรับ Evaluator
- `src/app/login/` — หน้าเข้าสู่ระบบ
- `src/components/` — UI components และส่วนประกอบของแต่ละ feature
- `src/services/` — การเรียก Backend API

หน้าเริ่มต้นจริงคือ `src/app/page.tsx` ซึ่งนำผู้ใช้ไปยังหน้าตามบทบาทหรือหน้าเข้าสู่ระบบ
