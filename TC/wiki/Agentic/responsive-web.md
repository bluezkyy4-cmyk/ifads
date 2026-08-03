---
tags: [agentic, responsive, ui, display-surface]
source: session
---

# Responsive Web Rule — Display Surface Lock

Rule กลางสำหรับงาน UI/display ทุกครั้ง ก่อนออกแบบหรือแก้ frontend ต้องล็อกคำตอบว่า **ทำออกมาแสดงผลที่ไหน** เพื่อแยก Desktop, Mobile Browser, Tablet, route, modal, panel, table, chart, และ user role ให้ชัดก่อนลงมือ

Surface-specific notes เช่น `responsive/obs.md` เป็นรายละเอียดเฉพาะหน้า/role; page นี้เป็น rule กลางที่ต้องอ่านก่อนเมื่อ task แตะ responsive browser หรือ display surface

## Trigger

อ่านไฟล์นี้ก่อนเมื่อ task แตะ:

- Frontend display surface, layout, modal, panel, table, chart, sidebar, sticky footer/header
- Responsive browser behavior, desktop/mobile/tablet split, viewport overflow, safe-area, touch control
- API output, response shape, export, หรือ debug output ที่กระทบสิ่งที่ user เห็นใน UI
- งานแก้ UI ที่มีโอกาสกระทบมากกว่าหนึ่ง surface เช่น Hub, Classic, `/gunline`, `/observer`, CFF modal, TPQ modal, chart preview, หรือ fullscreen table

## Display Surface Lock

ก่อนงาน UI/display ใด ๆ Agent ต้องล็อกคำตอบเหล่านี้:

- แสดงผลที่ route/page/modal/panel/table/chart ไหน
- ผู้ใช้หลักคือ FDC, Gun, Observer, Admin หรือหลาย role
- ต้องรองรับ Desktop Browser, Mobile Browser, Tablet หรือทั้งหมด
- ถ้าเป็น mobile ต้องรองรับ portrait, landscape หรือทั้งคู่
- Desktop ใช้ table/grid/dense layout ได้หรือไม่
- Mobile ต้องใช้ stack, compact list, sidebar/drawer, sticky footer, หรือ pattern อื่น
- Output format ที่ user เห็นคือ label, value, row, table cell, chart label, modal footer, toast, API-rendered field, หรือ export
- จุดใดห้ามเปลี่ยน backend, payload, permission, workflow, persisted state, หรือ issued snapshot

ถ้า user ระบุ surface ชัดแล้ว ให้สรุป assumption สั้น ๆ แล้วทำงานต่อ ไม่ต้องถามซ้ำ

ถ้าข้อมูลขาดและมีผลต่อ layout, interaction, desktop/mobile split, หรือสิ่งที่ user เห็น ให้ถามก่อนวาง implementation plan หรือแก้จริง

Backend-only หรือ doctrine-only task ที่ไม่เปลี่ยนสิ่งที่ user เห็น ไม่ต้องถาม Display Surface Lock

## Baseline Definitions

- **Desktop = dense command workspace**: ใช้ table/grid/side-by-side/dense tactical layout ได้เมื่ออ่านเทียบหลายค่าและพื้นที่พอ
- **Mobile = field-use touch surface**: ใช้ one-column flow, compact list, drawer/sidebar, large primary values, sticky action footer, และ controls ที่แตะได้จริง
- **Tablet = adaptive middle state**: ใช้ desktop density ได้เฉพาะเมื่อไม่มี overflow และ touch target ยังพอ; ถ้าไม่แน่ใจให้เอนเข้าทาง mobile pattern

## Mobile Browser Baseline

- ไม่มี horizontal scroll ที่ 375px width
- Touch target หลักอย่างน้อย 44px และไม่พึ่ง hover-only interaction
- Header/footer/fixed action ต้อง respect safe-area padding
- Sticky footer ใช้เมื่อ action สำคัญต้องกดระหว่าง field-use เช่น `READY/HOLD`, `FIRE`, `CFF`, `แก้ไข`, `บันทึก`
- Desktop table ต้องมี mobile equivalent เป็น compact list/stack หรือ scroll container ที่ตั้งใจไว้ ไม่ใช่ล้นจอ
- Modal บน mobile ต้องใช้ viewport height อย่างระวัง มี internal scroll ที่ชัด และปุ่ม action ไม่บัง form fields

## Desktop Browser Baseline

- ใช้ dense table/grid ได้เมื่อช่วย scan และ compare หลายค่า
- ห้ามบังคับ mobile ใช้ layout เดียวกับ desktop ถ้าทำให้ล้นหรือแตะยาก
- Fullscreen/modal/table ที่มีข้อมูลแน่นต้องมี explicit viewport ownership เช่น outer `overflow-hidden`, inner `min-h-0`, และ content area `overflow-auto`
- Desktop layout ที่เปลี่ยน column/row ต้องมี responsive fallback ระบุไว้ก่อนส่งงาน

## Verification

- Docs-only rule change: ตรวจ link/path ด้วย `rg "responsive-web" AGENTS.md CLAUDE.md TC/wiki/Agentic/schema.md TC/wiki/index.md responsive/README.md`
- UI implementation ที่แตะ mobile: ตรวจ 375px mobile width, mobile browser safe-area/touch target, และ no horizontal scroll
- UI implementation ที่แตะ desktop: ตรวจ dense layout ไม่ทำให้ modal/table overflow โดยไม่ตั้งใจ
- ถ้างาน spacing-sensitive หรือ modal/table overflow เคยเป็นประเด็น ให้ทำ mobile visual pass หลัง build

## ดูเพิ่มเติม / See Also

- [[fontset|FDC Font Set]]
- [[schema|Agentic Schema — Repository Operating Schema]]
- [[gunapp|Gun App — Phase 2A]]
- [[fire-mission-processing|Fire Mission Processing Rule]]
