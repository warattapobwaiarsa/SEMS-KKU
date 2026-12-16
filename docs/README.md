# SEMS Documentation Index (สารบัญเอกสารโครงการ)

ระบบบริหารจัดการการประเมินทุนการศึกษา (Scholarship Evaluation Management System: SEMS)

---

## 📁 โครงสร้างโฟลเดอร์เอกสาร

```
docs/
├── 00-project/          # ขอบเขตโครงงาน (Scope)
├── 03-architecture/     # สถาปัตยกรรมและเทคโนโลยีที่ใช้ (Tech Stack)
├── 06-data/             # ข้อมูลตัวอย่าง แม่แบบนำเข้า (Excel, CSV, JSON) และไฟล์ระบบเดิม
├── 07-testing/          # แผนและเอกสารทดสอบระบบ
└── README.md            # สารบัญเอกสาร (ไฟล์นี้)
```

> **Database Schema:** ใช้ [`backend/prisma/schema.prisma`](../backend/prisma/schema.prisma) เป็นแหล่งข้อมูลหลัก (Single Source of Truth)

---

## 📑 รายละเอียดเอกสารแต่ละหมวดหมู่

### 📂 `00-project/` (ข้อมูลโครงการและขอบเขต)

* [sems-scope.md](00-project/sems-scope.md) — **ขอบเขตโครงงาน (Scope 1.3):** ขอบเขตระบบล่าสุด รวมการจัดการประเภททุนและเกณฑ์, กำหนด Target Score และตัวเลือกคะแนน, กำหนดผู้ประเมินประจำรอบ, การเปิดรอบซ้ำ (Reopen), การจัดสรรทุน (Quota & Dropdown), และประวัตินักศึกษาข้ามรอบ

---

### 📂 `03-architecture/` (สถาปัตยกรรมและการออกแบบ)

* [sems-tech-stack.md](03-architecture/sems-tech-stack.md) — **Tech Stack & Architecture Principles:** เทคโนโลยีที่เลือกใช้ (Next.js, NestJS, PostgreSQL, Prisma), หลักการสถาปัตยกรรม และแนวทางการรักษาความปลอดภัย

---

### 📂 `06-data/` (ข้อมูลตัวอย่างและแม่แบบนำเข้า)

* [README.md](06-data/README.md) — **Data Dictionary & Guide:** พจนานุกรมคอลัมน์ทั้ง 38 ฟิลด์และแนวทางการนำเข้าข้อมูล
* [new-import-data-sample.xlsx](06-data/new-import-data-sample.xlsx) — **Excel Import Template:** ไฟล์ Excel เฉพาะชีต `Data` สำหรับนำเข้าระบบ
* [evaluators-import-sample.xlsx](06-data/evaluators-import-sample.xlsx) — **Evaluator Import Template:** ไฟล์ตัวอย่างสำหรับนำเข้าผู้ประเมิน
* [import-data-sample.csv](06-data/import-data-sample.csv) — **CSV Data:** ข้อมูลตัวอย่างแบบ CSV (UTF-8 with BOM)
* [import-data-sample.json](06-data/import-data-sample.json) — **JSON Sample Data:** ข้อมูลตัวอย่างแบบ JSON สำหรับ Seed Data / ตัวอย่างการใช้งาน
* `legacy/1.ผู้ช่วยศาสตราจารย์กฤษณรัช  นิติสิริ.xlsx` — **Legacy Original Spreadsheet:** สเปรดชีตระบบเดิม (เก็บเป็นข้อมูลอ้างอิง)

---

### 📂 `07-testing/` (แผนและเอกสารทดสอบ)

* [uat-test-plan.md](07-testing/uat-test-plan.md) — **UAT Test Plan:** ขั้นตอนและกรณีทดสอบการยอมรับระบบสำหรับ Admin และ Evaluator
* [uat-applicants-sample.xlsx](07-testing/uat-applicants-sample.xlsx) — **UAT Applicant Data:** ข้อมูลจำลอง 4 แถวสำหรับทดสอบ Import (ผ่าน 3 แถว, ไม่ผ่าน 1 แถว)
