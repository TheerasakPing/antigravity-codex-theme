# รายงานตรวจสอบและแก้ไขภาษาไทย (Thai Localization Audit)

วันที่ตรวจสอบ: 12 ธันวาคม 2026
รุ่นฐาน: Antigravity Codex Theme v1.5.11
Branch: `integration/upstream-v1.5.11-phase-1-6`

## เป้าหมาย

กำหนด `th-TH` เป็นภาษาเริ่มต้นสำหรับการติดตั้งใหม่และกรณีที่ไม่มีการกำหนดภาษาไว้ ตรวจสอบให้ UI, ข้อความสถานะ, คำแนะนำ, เมนูติดตั้ง และเอกสารไม่แสดงภาษาจีนโดยไม่ตั้งใจ รักษาการรองรับ `zh-CN` สำหรับผู้ใช้ที่เลือกภาษาจีนเอง

## ขอบเขตที่ตรวจ

- Runtime: Quota UI, Activity View, Usage Analytics, Session Status, Telemetry, Settings และ Prompt Suggestions
- Daemon: ข้อความสถานะที่ส่งไปยัง Telemetry Renderer และคำสั่ง Prompt Suggestions
- Installer: ชื่อและคำอธิบายโมดูล
- Locale dictionaries: `core/i18n.json` และ `core/locales/th-TH.json`
- เอกสารหลัก: `README.md` และเอกสารการพัฒนา

## การแก้ไขในรอบนี้

1. แก้เงื่อนไขภาษาใน Quota, Activity View และ Usage Analytics ให้เลือกภาษาจีนเฉพาะเมื่อ `locale === 'zh-CN'` เท่านั้น ไม่ใช้การเปิดโมดูล i18n เป็นตัวตัดสินภาษา
2. เพิ่มคำแปลไทยสำหรับ Usage Analytics, Activity View, โควตา, สถานะ และข้อความแจ้งปัญหา พร้อมรองรับรูปแบบวันที่และวันในสัปดาห์แบบไทย
3. แก้ข้อความสถานะเซสชันและ Telemetry ให้ใช้ข้อความภาษาไทยเมื่อ `th-TH`
4. ปรับ Prompt Suggestions ให้ระบุชัดเจนว่าต้องตอบตามภาษาของบทสนทนาปัจจุบัน และเพิ่มข้อกำหนดสำหรับข้อความภาษาไทย
5. แปลชื่อโมดูลในตัวติดตั้งเป็นภาษาไทย
6. ปรับ README เป็นภาษาไทย และตรวจสอบลิงก์ภาพประกอบ/เอกสาร
7. ลบรายการคำแปลที่เสียหายจากการแปลงอักขระ และเพิ่ม Regression Tests สำหรับป้องกันการกลับมาแสดงข้อความจีนใน UI ภาษาไทย

## ผลตรวจพจนานุกรม

- คีย์ใน `core/i18n.json`: 2,509
- รายการใน `core/locales/th-TH.json`: 2,800
- คีย์ต้นทางที่ไม่มีคำแปลไทย: 0
- รายการคำแปลที่มีเครื่องหมายคำถามซ้ำจากปัญหา Encoding: 0

คำแปล `zh-CN` ยังคงอยู่ในชุดภาษาสำหรับผู้ใช้ที่เลือกภาษาจีนโดยเจตนา ไม่ใช่ข้อความที่ควรแสดงในโหมด `th-TH` ส่วนข้อความจีนที่ใช้ตรวจจับรูปแบบ UI ต้นทางของ Antigravity จะไม่ถูกนำมาแสดงเป็นข้อความภาษาไทย

## Regression Tests

รันทดสอบด้วย:

```bash
node --test tests/i18n-audit.test.mjs tests/locale.test.mjs
node --test tests/quota-ui.test.mjs tests/activity-view.test.mjs
node --test tests/usage-analytics-ui.test.mjs tests/status-machine.test.mjs
node --test tests/prompt-suggestions.test.mjs
node --test tests/protobuf-telemetry.test.mjs tests/sqlite-metrics.test.mjs
```

ก่อน Commit/Push ต้องรันชุดทดสอบทั้งหมด:

```bash
node --test tests/*.test.mjs
node install.mjs build-manifest
node install.mjs pack
git diff --check
```

## ขอบเขตการยืนยัน

- ชุดทดสอบทั้งหมด: 290 tests, ผ่าน 288, ข้าม 2, ล้มเหลว 0
- Package: `antigravity-codex-theme-v1.5.11.zip` ตรวจสอบไฟล์ Core 50 ไฟล์ผ่าน
- Installed runtime: `1.5.11-stable-5031bc08`; `verify` ผ่านและ CDP พร้อมใช้งาน
- `doctor`: 17 checks ผ่าน, 0 warnings, 0 errors; Core integrity clean และไม่พบ Daemon ซ้ำ
- Live DOM scan: ไม่พบอักขระ CJK ใน Settings, Usage & Analytics, Quota, Session Status และ Analytics navigation
- Activity View ปิดอยู่ในค่าปัจจุบัน แต่ Regression Test ตรวจหน้าจอภาษาไทยและยืนยันว่าไม่มี CJK แล้ว

การตรวจแบบ Static และ Regression Tests ยืนยันการเลือก locale และข้อความที่โมดูลสร้างขึ้น ส่วนการตรวจ DOM จริงให้บันทึกหน้าที่เปิดตรวจและผลการสแกนแยกต่างหาก ไม่ถือว่าการไม่พบอักษรจีนในหน้าเดียวเป็นหลักฐานว่าทุกหน้าใน Antigravity ไม่มีข้อความจีนทั้งหมด

## หลักการรักษาความเข้ากันได้

- ไม่ลบ `zh-CN` dictionary หรือการตรวจจับข้อความต้นทางที่จำเป็นต่อการทำงานกับ Antigravity ภาษาจีน
- ไม่แก้ไขไฟล์ติดตั้งหลักของ Antigravity
- เก็บข้อมูลและการตั้งค่าของผู้ใช้ไว้ใน `user/`
- เปลี่ยนเฉพาะข้อความที่ส่วนเสริมเป็นผู้สร้างหรือควบคุมได้

## ผลตรวจล่าสุด

ผลตรวจล่าสุด: หน้าหลัก, Codex Theme และ Usage Analytics ไม่พบอักษรจีนในข้อความหรือ Attributes ที่มองเห็น (0 จุด)

Activity View ตรวจผ่าน Regression Test โดยยังคงปิดโมดูลไว้ตามค่าตั้งค่าปัจจุบัน

ทดสอบทั้งหมด 290 รายการ: ผ่าน 288, ข้าม 2, ล้มเหลว 0

คีย์คำแปลไทย 2,800 รายการ; คีย์ต้นทางที่ไม่มีคำแปล 0; ค่าที่เสียหายจาก Encoding 0
