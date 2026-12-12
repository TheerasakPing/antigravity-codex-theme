<div align="center">

# Antigravity Codex Theme

**ธีม Codex สำหรับ Google Antigravity — ภาษาไทยเป็นค่าเริ่มต้น**

ส่วนเสริมสำหรับปรับแต่งธีม ฟอนต์ สถานะเซสชัน โควตาโมเดล และเวิร์กโฟลว์ โดยทำงานแยกจากตัวโปรแกรมหลัก ไม่แก้ไขไฟล์ติดตั้งของ Antigravity

[![CI](https://img.shields.io/github/actions/workflow/status/TheerasakPing/antigravity-codex-theme/ci.yml?branch=main&label=CI)](https://github.com/TheerasakPing/antigravity-codex-theme/actions)
![Version](https://img.shields.io/static/v1?label=version&message=v1.5.11&color=2B7FFF)

version v1.5.11
![Node](https://img.shields.io/static/v1?label=Node.js&message=%3E%3D22.13.0&color=339933)
![License](https://img.shields.io/static/v1?label=license&message=MIT&color=10B981)

</div>

## ความสามารถ

| หมวด | รายละเอียด |
|---|---|
| ธีมและฟอนต์ | ธีมสว่าง `codex-pure-white` / มืด `codex-dark`; เลือกฟอนต์แยก UI, แชต และโค้ด |
| ภาษา | ภาษาไทยเป็นค่าเริ่มต้น; รองรับ English และ zh-CN เมื่อผู้ใช้เลือกเอง |
| โควตา | แสดงโควตา 5 ชั่วโมง / 7 วัน และเวลารีเซ็ต |
| Usage Analytics | วิเคราะห์ Token, Cache, ความเร็ว, โมเดล, โปรเจกต์ และคำขอ |
| Session Status | แสดงสถานะพร้อม ทำงาน รอเชื่อมต่อใหม่ และผิดพลาด |
| Activity View | รวมแชตที่ต้องติดตาม แชตยังไม่อ่าน งานเบื้องหลัง และรายการปักหมุด |
| Prompt Suggestions | คาดการณ์ข้อความถัดไปในช่องพิมพ์ กด Tab หรือ → เพื่อเติม |
| Phase 1–6 | Prompt Library, Workspace Profiles, Command Palette, Bookmarks & Export, Compatibility Inspector และ Configuration History |

## ติดตั้ง

ข้อกำหนด: Google Antigravity (ทดสอบกับ 2.40.0.0) และ Node.js 22.13.0 ขึ้นไป

```bash
git clone https://github.com/TheerasakPing/antigravity-codex-theme.git
cd antigravity-codex-theme
node install.mjs install
node install.mjs doctor
node install.mjs verify
```

โฟลเดอร์ติดตั้งเริ่มต้นคือ `~/.gemini/antigravity/codex-theme` ไม่ต้องใช้สิทธิ์ Root และไม่แก้ไฟล์โปรแกรมหลัก

## คำสั่งดูแล

| คำสั่ง | การทำงาน |
|---|---|
| `node install.mjs doctor` | ตรวจสภาพแวดล้อม Daemon, CDP และความสมบูรณ์ไฟล์ |
| `node install.mjs verify` | ตรวจ Runtime ที่ทำงานอยู่ |
| `node install.mjs relaunch` | เริ่ม Antigravity ใหม่และตรวจ Runtime |
| `node install.mjs update --check` | ตรวจสอบรุ่นอัปเดต |
| `node install.mjs rollback` | ย้อนกลับ Core สำรอง |
| `node install.mjs uninstall` | ถอนส่วนเสริม |
| `node install.mjs build-manifest` | สร้าง Hash Manifest |
| `node install.mjs pack` | สร้างและตรวจสอบ ZIP |

เลือกติดตั้งเฉพาะโมดูลได้ด้วย `node install.mjs install --only theme,i18n,metrics,analytics`

## ภาพตัวอย่าง

![ธีมสว่างและมืด](assets/light-dark-themes.png)

![แผงตั้งค่า](assets/settings-panel.png)

![โควตาโมเดล](assets/quota-display.png)

![Usage Analytics](assets/usage-analytics.png)

![Activity View](assets/activity-view.png)

![Prompt Suggestions](assets/prompt-suggestions.png)

## เครื่องมือจัดการงาน Phase 1–6

1. **Prompt Library & Template Manager** — จัดเก็บ ค้นหา และใช้ Prompt ซ้ำ
2. **Workspace Profiles** — บันทึกและสลับการตั้งค่าตาม Workspace
3. **Command Palette & Shortcut Manager** — ค้นหาคำสั่งและจัดการคีย์ลัด
4. **Message Bookmark & Export** — ปักหมุดข้อความและส่งออก
5. **Module Compatibility Inspector** — ตรวจสอบความเข้ากันได้ของโมดูล
6. **Configuration History** — ดูประวัติและย้อนคืนการตั้งค่า

รายละเอียด: [แผน Phase 1–6](docs/PHASE-1-6-IMPLEMENTATION.md) และ [Thai Localization Audit](docs/THAI-LOCALIZATION.md)

## ข้อมูลผู้ใช้และความเป็นส่วนตัว

ข้อมูลส่วนตัวแยกอยู่ใน `user/` เช่น `config.json`, `prompts.json`, `workspace-profiles.json`, `bookmarks.json` และ `config-history.json` การอัปเดต Core ไม่ควรเขียนทับข้อมูลเหล่านี้

Remote Analytics ใช้ SSH แบบอ่านอย่างเดียวไปยัง Host ที่ผู้ใช้กำหนด ส่วนเสริมทำงานในขอบเขตของตนเองและไม่แก้ไขไฟล์ติดตั้งหลัก

## ทดสอบและสร้างแพ็กเกจ

```bash
node --test tests/*.test.mjs
node install.mjs build-manifest
node install.mjs pack
```

หลังแก้ไขไฟล์ใน `core/` ให้รันทดสอบ สร้าง Manifest และตรวจสอบ ZIP ก่อนติดตั้ง

## เครดิตและสัญญาอนุญาต

พัฒนาต่อยอดจาก [nkjDSLcvanv/antigravity-codex-theme](https://github.com/nkjDSLcvanv/antigravity-codex-theme) ขอบคุณผู้ร่วมพัฒนาผ่าน Pull Request และผู้รายงานปัญหาทุกท่าน เผยแพร่ภายใต้ [MIT License](LICENSE)

## English Overview

A standalone extension for Google Antigravity with Codex themes, local fonts, Thai-first localization, quota indicators, session telemetry, usage analytics, Activity View, prompt suggestions, and six workflow-management features. It does not modify the Antigravity application bundle.
