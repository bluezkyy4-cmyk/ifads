---
tags: [agentic, responsive, ui, display-surface]
source: session
---

# Responsive Web Rule — Display Surface Lock

## HUB / DUAL Command Alert Deck

- HUB alert deck ใช้ centered modal surface ที่ block viewport; card หน้าทุกประเภทใช้ `720 × 270px`, mobile กว้างตาม viewport และสูง `250px`, รองรับ safe-area/landscape/375px โดย body ของ card เป็น scroll owner เมื่อเนื้อหาสูงเกินพื้นที่.
- DUAL ใช้ deck แบบ contained เต็มความกว้างภายใน gutter `12px` ของ side workspace และสูงไม่เกิน `260px` สำหรับ WATCH/proxy และ action ที่ไม่ได้เป็น direct owner delivery โดยไม่ล้ำ Firing Chart หรืออีก side. ข้อยกเว้นคือ direct `ACTION` ที่ delivery station ตรง canonical action station และไม่ใช่ proxy: ต้อง portal เป็น full-page blocking deck เหนือ DUAL ทั้งหมด พร้อม global focus trap/body scroll lock เพราะเป็นงานที่ส่งตรงถึง FDC ซึ่งผู้ใช้ปัจจุบันเป็น Owner.
- Card ซ้อนสูงสุด 3 ชั้น, card หน้าเท่านั้นที่รับ pointer/keyboard. เนื้อหาหลักเรียง title+เลขนัด, target, ถึง, จาก และต้อง wrap/scroll ภายใน card โดยไม่เปลี่ยน geometry; animation ต้องปิดภายใต้ `prefers-reduced-motion`.

## DUAL Special Correction Surface

- Surface อยู่ center column ของ DUAL แทน Firing Chart เมื่อ shared toggle เปิด: M17 ใช้พื้นที่หลักทั้งหมดระหว่าง fixed input strip กับ footer `Compute All Guns` เพียงปุ่มเดียว; Unit/frame controls เป็น overlay ภายในการ์ด M17 และ `Apply Both Units` อยู่ใน result modal หลัง compute สำเร็จ.
- Paired source/result panels ของสอง Unit ซ่อนไว้ใน full-board phase นี้เพื่อลดพื้นที่ซ้ำ; hidden per-Unit compute workflows ยังเป็นเจ้าของ calculation state เดิม. ต่ำกว่า `1440px` center surface เป็น internal vertical scroll ownerและห้ามสร้าง page-level horizontal overflow.
- CFF LIST ของ LEFT/RIGHT ใช้ selected row ปกติเท่านั้น; ห้ามแสดงป้าย overlay หรือกรอบเตือน `SELECT LEFT/RIGHT CFF` และ `MATCH LEFT/RIGHT CFF`. การตรวจ CFF เดียวกันยังคงอยู่ใน shared-mode readiness โดยไม่เพิ่มพื้นที่หรือข้อความในแถวรายการ.
- Mode, Unit visibility, ปุ่ม `ภย./ปม.`, Compute/Apply และ action หลักต้องมี touch target อย่างน้อย `44px`; active state ใช้ทั้งข้อความและสี. ข้อยกเว้นตาม display lock ที่ผู้ใช้กำหนดคือ input ของ Linear Target/Special Sheaf บน desktop สูง `22px` เพื่อคืนพื้นที่ plot และต้องกลับเป็น `44px` ที่ mobile. DUAL M17 ไม่แสดงปุ่มหรือหัวข้อ `PLOT LEFT / PLOT RIGHT`; `ภย.` อยู่ล่างซ้ายและ `ปม.` อยู่ล่างขวาของการ์ด ขณะที่การเลือก Unit rail ทำจากก้านใน M17 โดยตรง. M17 SVG ต้องใช้ความกว้างและความสูงที่เหลือทั้งหมดของ bounded center board ห้ามดัน LEFT/RIGHT workspace ออกจาก grid.
- Header เหนือ board ต้องจองความสูงเท่ากันใน Converged/Linear Target/Special Sheaf เพื่อให้ M17 มี geometry เท่ากันทุก mode. Wheel zoom ใช้ center-based scale ช่วง `0.6–3.0`, คงค่าขณะสลับ mode และ reset เมื่อ Unit/FP/CFF context เปลี่ยน. การซ่อน Unit เป็น display-only และต้องเหลืออย่างน้อยหนึ่ง Unit ที่มองเห็น.
- Unit visibility ใช้ปุ่มเดียวต่อฝั่งในรูป `ชื่อหน่วย · ซ่อน/แสดง` อยู่มุมบนซ้าย/ขวาภายในการ์ดและจัดข้อความกึ่งกลาง โดยต้องเว้นช่องกลางสำหรับค่ามุม active rail 4 หลักเหนือวง M17. สถานะแสดงใช้พื้นสี Unit เต็มกับตัวอักษรดำ; สถานะซ่อนใช้พื้นดำกับกรอบ/ข้อความสี Unit และต้องเหลืออย่างน้อยหนึ่ง Unit ที่มองเห็น. แสดงเลขมุมเฉพาะ rail ที่เลือก; rail อื่นคงเป็น reference โดยไม่มี label. `1 Square = 5M` ใช้ขนาด label และวางกึ่งกลางล่างภายในการ์ดโดยไม่จอง footer row แยก.
- Linear Target/Special Sheaf ใน AOL (`ภย.`) ไม่แสดง Target Attitude line; line นี้แสดงเมื่อเลือก GTL (`ปม.`) เท่านั้น. Gun number ใช้วงกลมสี Unit แต่ burst/aimpoint คง `L1/R1`; หากวงกลมชนกันให้ fan เฉพาะ label พร้อม leader lineโดยไม่เปลี่ยนพิกัด gun.
- เมื่อ label ของ point ชนกัน ให้คงพิกัด point จริงและย้ายเฉพาะ label พร้อม leader line. Hover คู่ปืน/burst/aimpoint ใดให้คู่เดียวเต็ม opacity และ fade คู่ที่เหลือ โดย grid/background/rail ไม่ fade; ห้ามพึ่ง hover เป็นทางเดียวในการอ่านค่าหรือสั่งงานบน mobile.
- Result modal ใช้ two-unit summary บน desktop, stack หนึ่งคอลัมน์บน mobile, body เป็น internal scroll owner และ sticky footer respect safe-area. Modal ต้องแสดง firing-data evidence ของปืนที่เลือกและคงเปิดหลัง atomic Apply พร้อมสถานะ `APPLIED`.
- เมื่อเลือก rail `GTL` ให้ถือเป็น plotting frame หลักของ workspace และส่งสถานะนี้เข้า projection ของทั้ง LEFT/RIGHT; ห้ามเปลี่ยนเพียงแกนภาพโดยปล่อย calculation engine ของแต่ละ Unit ไว้ใน AOL.
- `Converged + GTL` ต้องสร้าง aimpoint กลางเดียวและแสดงเส้นจากปืนทุกกระบอกของทั้งสอง Unit เข้าหาศูนย์กลาง. `Special Sheaf + GTL` ต้องแสดง burst ของทุกกระบอกและลากแก้ได้บน shared board.
- ก่อนบันทึก burst ที่ลาก ให้แปลง range/lateral จาก active shared GTL frame กลับเป็น GTL ของ Unit เจ้าของปืนนั้น เพื่อไม่ให้ burst ของอีกฝั่งกระโดดหรือหมุนผิดแกน.

Rule กลางสำหรับงาน UI/display ทุกครั้ง ก่อนออกแบบหรือแก้ frontend ต้องล็อกคำตอบว่า **ทำออกมาแสดงผลที่ไหน** เพื่อแยก Desktop, Mobile Browser, Tablet, route, modal, panel, table, chart, และ user role ให้ชัดก่อนลงมือ

Surface-specific notes เช่น `responsive/obs.md` เป็นรายละเอียดเฉพาะหน้า/role; page นี้เป็น rule กลางที่ต้องอ่านก่อนเมื่อ task แตะ responsive browser หรือ display surface

## Trigger

อ่านไฟล์นี้ก่อนเมื่อ task แตะ:

- Frontend display surface, layout, modal, panel, table, chart, sidebar, sticky footer/header
- Responsive browser behavior, desktop/mobile/tablet split, viewport overflow, safe-area, touch control
- API output, response shape, export, หรือ debug output ที่กระทบสิ่งที่ user เห็นใน UI
- งานแก้ UI ที่มีโอกาสกระทบมากกว่าหนึ่ง surface เช่น Hub, Classic, `/gunline`, `/observer`, CFF modal, TPQ modal, chart preview, หรือ fullscreen table

## Display Surface Lock

ก่อนงาน UI/display ใด ๆ ต้องล็อกคำตอบเหล่านี้:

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

## Design Change Parity — Standing Rule

- ทุกงานปรับ design, color, typography หรือ interaction state ต้องตรวจผลกับ HUB, DUAL และทุก consumer ของ component/semantic class เดียวกัน รวม Desktop, Tablet, Mobile, portrait/landscape ที่เกี่ยวข้อง และ Day/Night; ภาพตัวอย่างเป็นจุดเริ่มตรวจ ไม่ใช่ขอบเขตโดยอัตโนมัติ.
- ใช้ shared token/class ให้ surface และ breakpoint รับ behavior เดียวกันก่อน แล้วเพิ่ม override เฉพาะจุดเมื่อ layout, touch target หรือ contrast ต้องต่าง. ห้าม duplicate สี/hover เป็นราย viewport โดยไม่มีเหตุผล.
- Fine pointer ต้องมี hover/focus-visible ที่คง semantic ของปุ่มเดิม; touch device ต้องมี pressed/selected feedback ที่ไม่พึ่ง hover. Disabled state ต้องไม่รับ hover และต้องสื่อด้วย attribute/opacity/cursor ร่วมกัน.
- การตรวจรับอย่างน้อยต้องครอบคลุม HUB + DUAL, Night + Day และ responsive breakpoint ที่ component เปลี่ยน geometry. ถ้ามี surface/device ที่ตรวจไม่ได้ ต้องบันทึกข้อจำกัดไว้ใน log แทนการอนุมานว่าเหมือนกัน.
- CORRECTION summary ใช้ shared component เดียวใน HUB/DUAL โดยแสดงหัวข้อไทย `ตัวแก้`, ใช้สีข้อความ/ไอคอนเดียวกับหัวข้อ `SAFETY-T` และใช้พื้น header tactical-green shade ที่เข้มกว่า raised surface เล็กน้อยทั้ง Night/Day. Selector record ใช้พื้นเขียวนีออน ตัวอักษรดำ ข้อความกึ่งกลาง ไม่มี dropdown chevron และคง native select/focus-visible; touch/coarse pointer ต้องสูงอย่างน้อย `44px`. ต้องรักษา tactical-green surface พร้อม outer border สีเดียวกับกรอบมาตรฐานของ SAFETY-T ผ่าน shared panel-border token โดยไม่มี corner frame/glow, readable Lazy Z, metadata และ RK/TK/DK ให้ตรงกัน. Registration metadata คงพื้น dark, หัวข้อไทย neon-green และ data white ทุก theme. Lazy Z ใช้พื้น tactical-dark คงที่ ข้อมูลหลักสีเขียวนีออน ข้อความผลต่างกับเส้นสีขาว ไม่มีกรอบของตัวเอง และรับพื้นที่คืนจาก action ที่ตัดออกโดยไม่เพิ่มความสูง panel; RK/TK/DK ใช้กรอบรวมสีเขียวปกติหนึ่งชั้นกับ divider บางโดยไม่มีกล่องย่อยหรือ glow และมีความสูงคงที่ `26px` เท่ากันทั้งสามช่อง. CORRECTION summary ไม่แสดงปุ่ม DELETE. Structured diagram data ต้อง render palette เดียวกันทุก surface; persisted SVG เป็น legacy fallback ที่ normalize เพื่อให้อ่านได้โดยไม่ migrate record.
- Modal `ถ่ายทอดตัวแก้` ของ Precision Registration ใช้ single surface ขนาด `92vw × 88dvh` บน desktop และ fullscreen ต่ำกว่า `768px`; desktop เป็นตารางเส้นดำสามคอลัมน์ `ต้นทาง → วิธีคำนวณ → ปลายทาง` โดยไม่ซ้อน card/table หรือกล่อง neon ย่อย และจัดแถว Lazy Z, ตร.เฉลี่ย, firing data และ RK/TK/DK ของสองฝั่งให้ตรงกัน. ต่ำกว่า `1024px` แต่ละแถว reflow ตามลำดับ source→calculation→destination และหมุนลูกศรตาม flow; ต่ำกว่า `768px` ใช้ fullscreen. Modal body เป็น scroll owner, footerรองรับ safe-area และ action ≥44px; แผนภาพมี text summary สำหรับ screen reader และไม่เกิด page-level horizontal scroll. HUB วาง actionใต้ RK/TK/DK; DUAL แสดง actionเฉพาะ CONTROL ใน header ของ PRIMARY COMPUTATION และ MIRROR ต้องไม่แสดง action.

## Baseline Definitions

- **Desktop = dense command workspace**: ใช้ table/grid/side-by-side/dense tactical layout ได้เมื่ออ่านเทียบหลายค่าและพื้นที่พอ
- **Mobile = field-use touch surface**: ใช้ one-column flow, compact list, drawer/sidebar, large primary values, sticky action footer, และ controls ที่แตะได้จริง
- **Tablet = adaptive middle state**: ใช้ desktop density ได้เฉพาะเมื่อไม่มี overflow และ touch target ยังพอ; ถ้าไม่แน่ใจให้เอนเข้าทาง mobile pattern

## Reference Viewport Preservation

- เมื่อผู้ใช้สั่ง “ทำ responsiveness” ให้ตีความว่าแก้ layout สำหรับ viewport อื่น โดยห้ามเปลี่ยน geometry, density, typography, control size หรือ visual hierarchy ของ reference viewport ที่ผู้ใช้กำลังรับรอง เว้นแต่ผู้ใช้สั่งแก้ reference viewport โดยตรง
- ต้องระบุ reference viewport เป็น CSS viewport ไม่ใช่ physical/Retina resolution ก่อนลงมือ และครอบ responsive overrides ด้วย breakpoint ที่ไม่ match reference viewport
- งานที่ไม่ระบุค่าใหม่ใช้ `1440px` ขึ้นไปเป็น desktop reference baseline; responsive overrides เริ่มต่ำกว่า `1440px`
- การตรวจรับต้องเปรียบเทียบ reference viewport ก่อน/หลัง และตรวจ target viewport แยกกัน ห้ามอ้างว่า responsive สำเร็จจากการดู reference viewport เพียงจอเดียว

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

## HUB Unit Picker

- HUB Firing Unit ใช้ปุ่มเต็มแถวเปิด modal รายการหน่วย ไม่ใช้ native DDL; DUAL ยังใช้ DDL แยกฝั่งตาม workflow เดิม
- Trigger และรายการใน modal ต้องมี touch target อย่างน้อย 44px, keyboard focus ชัด, modal scroll ภายในเมื่อรายการยาว และรองรับ safe-area บน mobile
- ชื่อหน่วยยาวต้อง wrap ภายในปุ่ม/รายการโดยไม่สร้าง page-level horizontal overflow; selected row แสดงทั้งสีและเครื่องหมาย ไม่พึ่งสีอย่างเดียว
- Unit ที่เลือกจาก HUB picker หรือ DUAL DDL ต้องเปิด detail-only modal ก่อน apply context. Desktop ใช้พื้นที่ไม่เกิน `80vw × 88dvh`; ต่ำกว่า `768px` ใช้ fullscreen พร้อม safe-area, internal form scroll และ footer 44px. Nested modal ต้องคืน focus ไปยังรายการ/DDL เดิม และการปิดโดยไม่ยืนยันห้ามเปลี่ยน Unit.
- Full UNIT DETAIL modal ที่กว้างกว่า `1100px` แบ่งพื้นที่ `Section 20% / Record 20% / Detail 60%` โดยไม่นับ gap ระหว่าง panel; ที่ `≤1100px` คงการเรียงลงแนวตั้งเต็มความกว้าง.
- Firing Unit detail ใช้ identity 5 คอลัมน์บนจอกว้างและ Gun Layout/table เป็น single surface; ที่จอแคบ identity reflow และตารางปืนเลื่อนแนวนอนภายใน surface เท่านั้น โดย control แบบ touch มีความสูงอย่างน้อย `44px`.

## Firing Point Editor

- Modal `Firing Points` ไม่แสดง Firing Unit DDL. ชื่อ FP เต็มแถวและพิกัด/ความสูงเป็น 3 ช่องเท่ากันบนจอกว้าง; `≤980px` ใช้สองคอลัมน์โดยชื่อกับ Altitude เต็มแถว และ `≤560px` เรียงหนึ่งคอลัมน์. Unit context มาจาก HUB/DUAL ที่เปิด modal และห้ามสร้าง horizontal overflow.

## Primary Computation EOM Action

- HUB/DUAL วาง `ยกเลิก EOM` ใน trailing header group ก่อน Expand; ต่ำกว่า desktop baseline ให้ header wrap โดยข้อความและไอคอนไม่ชนกัน และที่ touch breakpoints ปุ่มสูงอย่างน้อย `44px`. Expand ยังคงเป็น action สุดท้ายและเป็นสี่เหลี่ยมจัตุรัส.

## Primary Computation State Feedback

- HUB/DUAL ใช้ shared feedback เดียวกันทุก Desktop/Tablet/Mobile และ Day/Night: actual Firing Table load แสดง `COMPUTING` + cyan pulse, synchronous success แสดง `UPDATED` + green flash ประมาณ 1 วินาที, issued-ready แสดง `READY` green แบบคงที่ และ EOM แสดงแดง.
- Status badge ต้องอยู่ใน header trailing group, มี icon + text, wrap ได้โดยไม่ดัน Expand/Cancel EOM ออกจาก panel. Touch breakpoint ใช้ความสูงอย่างน้อย `44px`; reduced motion หยุด animation แต่คง cue แบบ static.
- DUAL CONTROL แสดง transient state ของ computation ที่ตนเป็นเจ้าของ; MIRROR แสดงเฉพาะ issued lifecycle เพื่อไม่รายงานการคำนวณที่ไม่ได้เกิดในฝั่งนั้น. ห้ามเปลี่ยน payload, snapshot หรือ computation timing เพื่อสร้าง animation.
- `GUNLINE STATUS` สถานะ READY ใช้ green border/text แบบไม่มี text glow. CFF list ค่า `FFE/GRD` ใช้ green text แบบคมทั้ง HUB/DUAL; selected row ใช้ black foreground บน green fill ตาม selection semantic เดิม.
- Shared firing-unit trigger ของ HUB/DUAL ใช้ข้อความ `เลือกหน่วยยิง` บน neon-red/black เมื่อ required และเปลี่ยนเป็นชื่อหน่วยบน neon-green/black หลังเลือก; CONTROL ใช้ modal picker เดียวกัน ส่วน MIRROR แสดง state เดียวกันแบบ read-only. ต้องคง touch target อย่างน้อย `44px` ที่ responsive breakpoint, wrap ชื่อยาวภายใน control และใช้ label/state text ร่วมกับสี.
- Observer CFF drawer ใช้ selected row neon-green/black, issued badge green/black และ EOM badge neon-red/black. Modal `การปฏิบัติต่อไป` ต้องคงข้อความตัวเลือกที่ยังไม่เลือกให้อ่านได้บนพื้นมืด, selected action ปกติเป็น green/black และ selected EOM เป็น red/black ทั้ง 2×2 mobile และ 4-column desktop.

## Primary Computation Top Control Row

- เมื่อ Firing Unit selector อยู่ภายนอก `PRIMARY COMPUTATION` ให้ control ภายใน 5 ช่อง (`ส่วนบรรจุ`, `มุมยิง`, `ชนิดกระสุน`, `ชนวน`, `ตัวแก้พิเศษ`) span เต็ม panel เท่ากันบน desktop โดยไม่เหลือ track ว่าง. ค่าในแต่ละ control จัดกึ่งกลางกล่อง และ DUAL ใช้ grid/คำชุดเดียวกัน.
- Tablet ที่กว้างกว่า `767px` คง 5 ช่องเต็มแถวเมื่อพื้นที่ panel พอ; mobile `≤767px` reflow เป็น 2 คอลัมน์และให้ control สุดท้าย span เต็มแถว. ทุก control ใช้ touch target อย่างน้อย `44px` ที่ touch breakpoint และห้ามสร้าง horizontal overflow.

## FDO HUB Tablet Flow

- FDO normal HUB ที่ต่ำกว่า `1200px` ต้องเรียง Unit selector และทุก Panel ลงเป็นคอลัมน์เดียวตาม workflow order โดย HUB surface เป็น vertical scroll owner ระหว่าง header/footer. Column wrappers ต้องไม่สร้าง nested track ที่ยุบ `CFF/TGT LIST` หรือ `PRIMARY COMPUTATION`; ทั้งสองต้องเป็น independent rows ของ scroll flow. ต้องเลื่อนถึง `GUNLINE STATUS`, คง internal scroll ของรายการ, touch target `44px`, safe-area ต่ำกว่า `768px` และห้ามเปลี่ยน desktop reference `≥1440px`.

## HUB/DUAL CFF Attention

- `NEW CFF` อยู่ใน identity cell เดิมของ CFF LIST และห้ามเพิ่มคอลัมน์หรือทำให้หน้าเกิด horizontal overflow. การกระพริบใช้ neon-green overlay ที่ไม่ขยับ geometry; Reduced Motion ต้องคง tag และ static neon-green cue ทั้ง night/day.
- Global CFF request alert ใช้ centered command card สีเขียวนีออนบน scrim เขียว-ดำที่ยังเห็น surface เดิมอย่างลดเฉด และ portal อยู่เหนือ modalโดยไม่ปิดหรือ reset surface ด้านหลัง. ให้ pulse เฉพาะไอคอนสัญญาณกับ header; เนื้อหาหลัก 4 บรรทัด `title / target / ถึง / จาก` ไม่กระพริบและไม่แสดง Scenario. Pointer click ที่ใดก็ได้หรือ Enter/Space/Escape รับทราบ alert ปัจจุบันเท่านั้นและห้าม interaction แรกทะลุไป control ด้านหลัง; Reduced Motion ใช้ static glow.
- Queue แสดงเก่าไปใหม่ทีละรายการ, respect safe-area และใช้ internal wrapping ที่ 375px/landscape โดยไม่มี horizontal overflow. Glow กระพริบด้วย opacity/box-shadow ที่ไม่ทำให้ข้อความหาย; Reduced Motion ใช้กรอบเหลืองนีออนค้างและข้อความยังเป็นสถานะหลัก.

## FDC FIRE Confirmation and Evidence Attention

- FIRE ของ FDC ใน HUB, DUAL side และ DUAL Mass Fire ใช้ modal กลาง viewportร่วมกัน; desktop กว้างไม่เกิน `560px`, mobile กว้างตาม viewportและ action stackหนึ่งคอลัมน์. แสดง Target, Unit/group, shot และ phase ก่อนยืนยัน.
- Modal ใช้ `role=dialog`, `aria-modal`, focus trap/return, Escape, body scroll lock และปุ่มอย่างน้อย `44px`; ปุ่มยกเลิกเป็น initial focus. ระหว่าง request ห้ามปิดหรือกดซ้ำ และ server errorอยู่ใน modalด้วย `role=alert`.
- ปุ่ม `ส่งหลักฐานยิง` และ `ส่งหลักฐานยิงรวม` ใช้ exact Unit+FP+execution attention state. Pulse เขียวนีออนสลับดำต้องไม่เปลี่ยนขนาด/ตำแหน่ง; Day/Night ต้องอ่านได้และ `prefers-reduced-motion` ใช้กรอบ/glowคงที่. MIRROR คงปุ่มดูอย่างเดียวและไม่ pulse action.

## Verification

- Docs-only rule change: ตรวจ link/path ด้วย `rg "responsive-web" AGENTS.md CLAUDE.md TC/wiki/Agentic/schema.md TC/wiki/index.md responsive/README.md`
- UI implementation ที่แตะ mobile: ตรวจ 375px mobile width, mobile browser safe-area/touch target, และ no horizontal scroll
- UI implementation ที่แตะ desktop: ตรวจ dense layout ไม่ทำให้ modal/table overflow โดยไม่ตั้งใจ
- ถ้างาน spacing-sensitive หรือ modal/table overflow เคยเป็นประเด็น ให้ทำ mobile visual pass หลัง build

## Firing Chart Markers And Observer Post

- POL readout ของ Firing Chart เป็น shared overlay เดียวกันใน HUB, DUAL, Classic และ fullscreen: desktop ใช้กรอบสูงสุด `300×126px`, ลดขนาดภายใน viewport แคบกว่า `420px` และห้ามสร้าง horizontal overflow. พื้นเป็น tactical dark; Direction ใช้ cyan, Deflection ใช้ prominent neon green และ Chart Range ใช้ yellow เฉพาะ label/value บนพื้นมืด ห้ามใช้ solid-yellow card. Label, value และหน่วยต้องคงบรรทัดเดียว, ไม่มี text glow และ geometry constants สำหรับ placement/collision ต้องตรงกับขนาด DOM.
- Observer ใช้สามเหลี่ยมโปร่งสีขาวชี้ขึ้น `20×20px` พร้อมจุดกลางรัศมี `1px` และ label/altitude สีขาว เป็นมาตรฐานถาวรทุก Firing Chart surface.
- Marker คงขนาดเป็นพิกเซลเท่ากับ crosshair เดิมระหว่าง responsive resize/zoom, ไม่เพิ่ม page overflow และไม่เปลี่ยน hit radius, selection, hide/show หรือ mission-line interaction.
- DUAL ใช้สีเขียว/ฟ้าเฉพาะ FP ที่ active ของ LEFT/RIGHT; FP อื่นทั้งหมดเป็นสีเทาแบบ HUB แม้ hover/selected โดยยังใช้ line-width highlight เดิม.
- DUAL Firing Chart แสดง CFF ที่เลือกของ LEFT และ RIGHT พร้อมกันด้วยแดงนีออนแบบ static glow; CFF เดียวกันต้อง deduplicate, hover marker อื่นห้ามลด selected glow และ per-user hidden preference ยังคงซ่อน marker ได้.
- Observer Post list/row ใช้ความกว้างเต็ม panel; copy ยืดและ action อยู่ท้ายแถว พร้อม internal wrap ที่ viewport แคบโดยไม่สร้าง horizontal overflow.

## CFF Detail Single Surface

- HUB/DUAL CFF Detail modal และ Classic CFF detail rail ใช้พื้นเดียว ไม่มี Panel/Card ซ้อน; field และ section แบ่งด้วยเส้นบางต่อเนื่อง และ footer action แยกด้วยเส้นหนึ่งเส้น.
- HUB/DUAL ใช้ summary data/handlers เดิมแบบ embedded. ต่ำกว่า `768px` field grid เรียงหนึ่งคอลัมน์, modal fullscreen พร้อม safe-area/internal scroll และ control/action สำคัญสูงอย่างน้อย `44px`.
- Visibility, clear ACTIVE coordinate และ Edit อยู่ใน action group เดียวกัน; clear ใช้ icon พร้อม accessible label/confirmation, desktop คง dense action และ touch breakpoint ขยายเป็นอย่างน้อย `44×44px`.

## Legacy Record Modal — HUB / DUAL / Classic

- โหมด Adjust ของ `บันทึกผลการยิง` ใช้สีพื้น/ขอบ/ข้อความ/ปุ่ม olive จาก HUB และมุมเหลี่ยม; ใช้ Chakra Petch ตาม semantic type scale. ตัวเลขไม่ตัดขึ้นบรรทัดใหม่และคง contrast ของ saved rows.
- Header ต้องแสดง context `Unit · FP` ของ Record set แบบ compact และไม่ wrap จนดัน action ออกจาก viewport; context นี้เป็น ownership cue ของ exact pair ไม่ใช่ selector ภายใน modal. M17/TPQ ใช้ cue เดียวกันใน title/header และ mobile ต้องไม่มี horizontal overflow.
- หน้าต่างหลักเป็น single surface ไม่มีกรอบหรือพื้นการ์ดแยก panel. ฝั่งเจ้าหน้าที่เริ่มโดยซ่อน `ผลการตรวจ` และให้ `ผลการแก้` ใช้พื้นที่เต็ม; ปุ่ม header เปิด/ปิด `ผลการตรวจ` อย่างชัดเจน. เมื่อเปิด บน Desktop เหนือ `1100px` วางผลการตรวจ/ผลการแก้คู่กันสัดส่วน `25:43` เต็มความสูง คั่นด้วยเส้นแนวตั้งหนึ่งเส้น; summary และ footer ใช้เส้นแนวนอน. คงเส้นช่องตารางสำหรับอ่านข้อมูล และปุ่ม toggle ต้องสูงอย่างน้อย `44px` ตาม header action เดิม.
- ที่ `1100px` ลงมาเรียงตารางแนวตั้งและเปลี่ยนเส้นแบ่ง panel เป็นแนวนอน มี scroll ภายใน modal และแต่ละตาราง, sticky table headers, safe-area และปุ่ม/ช่องกรอกอย่างน้อย `44px`; ไม่มี modal-level horizontal overflow. จอที่กว้างแต่ใช้ coarse pointer ใช้ touch targets ชุดเดียวกัน.
- แผนภาพไม่มีพื้นที่สงวนในหน้าต่างหลัก: ปุ่ม `แสดงตำบลกลุ่มระเบิด` เปิด modal ซ้อน กว้าง `min(960px, 92vw)` สูง `88dvh`; ที่ `1100px` ลงมากว้าง `calc(100vw - 16px)` สูง `96dvh` พร้อม safe-area. กริดรักษาสัดส่วนจัตุรัส และ readout/helper ใช้ semantic type scale แยกจากกฎย่อฟอนต์ตาราง. จอสูงไม่เกิน `600px` ให้เลื่อนใน body โดยคงพื้นที่เนื้อหาสูงอย่างน้อย `480px` เพื่อไม่ย่อแผนภาพจนอ่านยาก.
- Table scroll regions รับ keyboard focus ได้; modal ใช้ focus trap, Escape และ return focus ของ Modal เดิม. Icon actions และช่องกรอกมี accessible names.
- Modal บนสุดเท่านั้นที่รับ focus/Escape; ปิดแผนภาพกลับมาที่ draft, edit state และ scroll เดิมโดยไม่มี mutation. ปิดหน้าต่างหลัก เปลี่ยน CFF หรือออกจาก Adjust ให้ปิดแผนภาพด้วย.
- จำกัดสไตล์ด้วย `.adjust-fire-legacy` และ `.adjust-fire-burst-modal` เฉพาะ Legacy Adjust; ไม่เปลี่ยนสไตล์หรือข้อมูลของ Observer, M17, TPQ36, Precision และ Record Evidence.

## Entity Relationship Viewer

- ADMIN/FDO ใช้ modal เดิม; COMMANDER ใช้ dedicated surface ที่ `/commander/scenario/:id/entity`. Desktop ใช้ Graph และ mobile ต่ำกว่า `768px` เริ่มด้วย List พร้อม safe-area.
- HUB/DUAL Entity modal รวม summary counts, search, filter และ Graph/List switch ใน header: desktop `>=1440px` เรียงบรรทัดเดียว; ต่ำกว่า `1440px` ย่อ label เป็น icon พร้อม accessible name และ search เปิดเป็น compact mode; ที่ `<=900px` header wrap เป็น title row + control row; mobile ใช้ touch target อย่างน้อย `44px`, summary 6 ช่อง และห้ามสร้าง page-level horizontal overflow. Classic/Commander คง toolbar ใน body เดิม.
- Node เป็น fixed operational HUD สูง `56px` แสดงไม่เกินสองบรรทัด. ข้อความยาวใช้ ellipsis พร้อม `title/aria-label`; badge `O` และ `NEW` ลอยมุมขวาบนแบบ absolute ไม่เพิ่มความสูงหรือกิน grid track.
- ค่าพิกัดใน node subtitle และ Detail value แสดงตัวเลข `EEEE NNNN` โดยไม่เติม prefix `GRID`; Detail Panel คง label `GRID` แยกจากค่าเพื่อรักษาความหมายและลดข้อความซ้ำ.
- Desktop คง detail rail ทางขวาเป็น panel แยก. Graph/List ทางซ้ายใช้ `ResizeObserver` กระจายสี่คอลัมน์ให้เต็มความกว้างที่เหลือโดยไม่ทิ้งโซนว่างภายใน canvas; เมื่อพื้นที่ต่ำกว่าความกว้างขั้นต่ำจึงใช้ internal horizontal scroll. Input/action สูงอย่างน้อย `44px`, มี inline error/aria-live และเปลี่ยนเป็น one-column form บน mobile.
- `UNIT → FP` เป็น active-state edge จาก `activeFiringPointId`; FP เดียวรับหลาย Unit edges ได้. FP detail แสดง `ACTIVE UNITS`, จำนวน และ `ACTIVE/STANDBY` โดยไม่ใช้ creator Unit เป็น visual relationship.
- เมื่อ TARGET/CFF หรือ Observer active ให้แสดงเฉพาะ Unit/FP ที่อยู่ใน issued Fire Order ราย TGT. Unit ที่ออกจาก FP แล้วใช้เส้นประแดงนีออนเฉพาะช่วง `Unit → FP` และเฉพาะระหว่าง target/observer selection, hover หรือ focus; ใช้ dash pattern และ accessible description ร่วมกับสี พร้อม dedupe เส้น Unit–FP ประวัติคู่เดียวกัน. Mobile List ใช้ node path ชุดเดียวกันโดยไม่เพิ่ม horizontal overflow.
- Hover path preview ใช้เฉพาะอุปกรณ์ `(hover: hover) and (pointer: fine)`; touch device ต้องไม่เกิด hover ค้างหรือ first-tap conflict. Keyboard focus มี preview เดียวกันพร้อม focus ring และ click/tap ยังคงเป็น persistent selection.
- เมื่อมี persistent selection แล้ว ให้ปิด node hover/focus path preview ของ node อื่นและคง path ที่เลือกจนกว่าจะ deselect; focus ring ของ control ยังต้องมองเห็น และ History association preview ของ TGT ที่เลือกไม่ถูกปิด.
- เมื่อเปิด ENTITY จาก HUB/DUAL และเลือก TGT ให้ Detail rail แยก body ที่ scroll ได้จาก sticky activation footer. HUB ใช้ปุ่มเต็มแถว `ACTIVATE IN HUB`; DUAL ใช้ปุ่ม LEFT/RIGHT สองคอลัมน์บน desktop และเรียงเต็มแถวบน mobile. ปุ่ม/History relation controls สูงอย่างน้อย `44px`, footer เว้น safe-area และต้องไม่บัง History.
- เมื่อเลือก node `ORPHAN`, Detail title row แสดง danger action `CLEAR NODE` ใน surface เดิม; action ซ่อนเฉพาะ projection ของ user/scenario ปัจจุบันและใช้ toast `UNDO` 5 วินาที. ปุ่มและ Undo สูงอย่างน้อย `44px`, title/action wrap ได้ที่ 375px โดยไม่มี horizontal overflow, รองรับ Day/Night, focus-visible และ reduced motion. Graph/List, summary count และเส้น incident ต้องอัปเดตทันทีโดยไม่สร้าง panel/card เพิ่ม.
- History row ที่ match current issued Unit/FP เป็น keyboard/touch control พร้อม selected state; fine-pointer hover และ focus preview exact branch เดียว. Stale History ลดเฉดแต่ยังอ่านได้และไม่แสดง affordance ที่กดได้.
- Realtime refresh ห้าม reset filter, selection หรือ dirty draft; node ใหม่ใช้ server time แสดง `NEW` 5 นาทีและต้องหายโดยไม่ reload.
- Graph มี zoom bar คงที่เหนือ scroll owner: `−`, เปอร์เซ็นต์/reset, `+`, `FIT`; touch target อย่างน้อย `44px`, zoom `50–160%` และ FIT ไม่ขยายเกิน `100%`. การเลื่อนแนวตั้งต้องพา exact active path เข้ามาใน viewport โดยใช้ animation-frame/ขนาด container จริง, คง zoom/scroll เมื่อ realtime refresh และไม่เพิ่ม page-level overflow; List view ไม่เปลี่ยน.

## Admin Member Management Modal

- ADMIN หลัง login ใช้ Scenario List ที่ `/` เป็น home surface; ปุ่ม `ADMIN` ทั้ง Scenario List และ HUB/DUAL header เปิด Member Management เป็น modal โดยไม่เปลี่ยน route หรือ reset Scenario context.
- Member Management body เป็น single surface: status toolbar, member rows และ empty/loading state ใช้เส้นแนวนอนแบ่งลำดับ ห้ามสร้าง summary card หรือ nested panel ต่อ account.
- HUB/DUAL `ADMIN` action แสดง numeric neon-green pending badge เมื่อมีบัญชี `PENDING`; ซ่อนเมื่อเป็นศูนย์. Badge ต้องไม่ดัน header geometry, ไม่เรืองแสงตัวอักษร และยังมองเห็นเมื่อ mobile ซ่อน label ของ action.
- Account lifecycle ส่ง `admin:users-changed` แบบ metadata-only ไปยัง approved ADMIN user rooms; HUB ใช้ socket connection เดิม refresh count/list โดยไม่เปิด connection ใหม่หรือส่ง account detail ผ่าน socket.
- Desktop ใช้ modal สูงสุด `92vw × 88dvh` และให้รายการสมาชิกเป็น scroll owner ภายใน. ต่ำกว่า `768px` ใช้ `100vw × 100dvh`, safe-area และ footer เรียงแนวตั้งโดยไม่มี page-level horizontal scroll.
- Backdrop ต้องเป็นสีดำและล็อก body scroll; ใช้ focus trap, Escape, backdrop close และคืน focus จาก shared modal stack. Dialog approve/reject/suspend ที่เปิดซ้อนต้องเป็น modal ชั้นบนและห้ามปลดล็อกพื้นหลังจนกว่าจะปิดทุกชั้น.
- Action และปุ่มปิดมี touch target อย่างน้อย `44px`. `ADVANCED ADMIN` เป็น secondary action ใน footer สำหรับไป `/admin`; เครื่องมือ Firing Table/Device/User mapping เดิมยังคงอยู่ใน route ดังกล่าว.

## Gunline FIRE And Observer Signal

- role `GUN` ที่ `/gunline` ไม่มีปุ่มเลือก FP; header ใช้ FDO Active FP และต้อง wrap ข้อความ `รอ FDO ACTIVE FP` ที่ 375px โดยไม่เบียดปุ่ม Target List/ออก. เมื่อไม่มี Active FP ให้ Target List แสดง wait state เป็นข้อความและไม่พึ่งสี
- role `GUN` มีปุ่ม `SYNC` ใน trailing group ขวาบนก่อน `ออก`; ปุ่มใช้ Lucide refresh icon + text, สูงอย่างน้อย 44px, แสดง disabled/loading ระหว่างดึงข้อมูล, รองรับ reduced motion และต้องไม่ทำให้ header ล้นที่ 375px. ปุ่มดึง canonical `/api/gunline` แบบ no-cache โดยคง target/record และ READY/FIRE state เดิม
- HUB/DUAL `GUNLINE STATUS` ใช้ header toggle `ควบคุมปืน` เพื่อเปิดการกด `READY ↔ HOLD` แทน Gun User และถอด RESET/FIRE จาก header. DUAL ต้องคง toggle ให้เห็นทั้ง CONTROL/MIRROR; MIRROR, context ไม่ครบ และ EOM ใช้ disabled semantics พร้อม tooltip/accessible reason แทนการซ่อน. Footer เป็น `HOLD / FIRE` สองคอลัมน์เท่ากัน โดย HOLD ใช้เหลืองนีออน/ตัวอักษรดำและ FIRE ใช้แดงนีออน/ตัวอักษรดำ; blocked state ต้องยังอ่านได้และไม่พึ่งสีอย่างเดียว.
- Gun card ลดความสูง desktop ลงประมาณ 20% แต่ต่ำกว่า `1440px` หรือ coarse pointer ต้องรักษา touch target อย่างน้อย `44px`. ปืนที่ต้องยิงใช้ขอบทึบเขียวนีออน ปืนบรรจุรอใช้ขอบเส้นประเขียวนีออน โดยคง solid/dashed เป็นตัวสื่อความหมายร่วมกับสี; N guns ยังคงเป็น N equal columns พร้อม internal overflow โดยไม่มี page-level horizontal scroll. Day ใช้ green semantic ที่อ่านเส้นได้บนพื้นสว่าง.
- เมื่อ actual shot ยังไม่มี Gun Evidence Dispatch ให้แถวปืนคง disabled semantics/cursor และแสดงข้อความ `รอส่งหลักฐานนัดที่ N ไปหมู่ปืน ก่อนเปิด READY` ใน body ด้วย Chakra Petch label token; ข้อความต้อง wrap ภายใน panel และไม่ทำให้ HUB/DUAL หรือ viewport 375px ล้น.
- เมื่อรับ `mission:fire-alert` ที่ตรงกับบริบทของหน้าจอ ให้ใช้ full-viewport red flash 10 ครั้งใน 5 วินาทีบน Gun, XO, HUB/DUAL/Classic และ Commander scenario. Overlay กลุ่มนี้ต้อง portaled เหนือ modal, `pointer-events: none`, respect safe-area และแสดง `FIRE + target + shot + source`; Reduced Motion ใช้ static red frame 5 วินาทีและ red FIRE มี priority เหนือ green/neon yellow evidence flash.
- Observer ใช้ persistent red command card จาก `observer:fire-alert` แทน flash ชั่วคราว: แสดง `นัดที่ XX ยิงไปแล้ว / Target-CFF / ถึง Observer / จาก Firing Unit`, portal เหนือ modal, focus trap และกด panel/backdrop หรือ Enter/Space/Escape เพื่อรับทราบโดยไม่ click-through. Card ไม่ auto-dismiss, reconcile คิวเก่าไปใหม่จาก server หลัง refresh/reconnect, wrap ที่ 375px และ motion มีเฉพาะ signal/header; Reduced Motion ใช้ static glow.
- ข้อมูล operational ที่ส่งเข้า Gun ใช้ persistent global Command Alert สำหรับ Fire Order issue/re-issue, evidence dispatch/re-dispatch, EOM/ยกเลิก EOM และ Active FP set/change/clear โดย route exact `Scenario + Unit + Gun + Active FP`. Surface ใช้ backdrop สีดำ block ทั้ง viewport, respect safe-area, wrap ที่ 375px, oldest-first, รับ interaction เฉพาะ card หน้าและ fade `150 ms`; reduced motion ใช้ static frame. Snapshot refresh/poll/SYNC ห้ามสร้าง event ซ้ำ.
- role `GUN` ที่ `/gunline` ใช้ full-viewport green flash 10 ครั้งใน 5 วินาทีเมื่อหลักฐานใหม่เป็น target ปัจจุบัน พร้อมสลับไป record นัดล่าสุด. หลักฐานของ target อื่นใน FP ปัจจุบันใช้ neon yellow flash 1 ครั้งใน 0.5 วินาที, ไม่สลับ target, แสดง numeric unread badge ที่ปุ่ม Target List และ tag `NEW` ข้างหมายเลข target จนผู้ใช้เลือก target นั้น. Badge/tag ต้องใช้ Chakra Petch semantic sizes, ไม่เบียด DF/QE หรือสร้าง horizontal overflow ที่ 375px; unread ของ FP อื่นซ่อนไว้จนเลือก FP. Overlay ต้อง `pointer-events: none`, อยู่เหนือ modal, respect safe-area และเปลี่ยนเป็น static frame ตามสีภายใต้ `prefers-reduced-motion`; green current-target alert มี priority เหนือ neon yellow alert และ XO ไม่แสดง behavior นี้.
- เมื่อ role `GUN` มี active record เป็น `ช.เวลา` ให้ทั้งการ์ด `ชนวน / ช.เวลา` และการ์ด `ว.` ของ record นัดเดียวกับ DF/QE ใช้ surface เดียวกับการ์ด DF/QE (`lime-400` background, `lime-300` border, black label/value) พร้อม static green glow รอบนอก; ค่า `ว.` ใน Record และ tag `ช.เวลา` ใน Target List ใช้ `lime-300`. ห้ามใช้ animation วนซ้ำ, ห้ามสลับ target และต้องวาง tag ร่วมกับ `NEW` โดยไม่เบียด DF/QE หรือทำให้จอ 375px ล้น; XO ไม่แสดง glow/tag นี้.
- สำหรับ Gun ที่ `บรรจุแต่ไม่ยิง` ให้การ์ด `ชนวน` และ `ว.` ตรงกับ neon yellow/neon yellow surface ของ DF/QE แบบ exact (พื้น, ขอบ, label, value) และให้สถานะนี้ override time-fuze green cue; ใช้ text/ARIA ร่วมด้วย ห้ามพึ่งสีเพียงอย่างเดียว.
- `แผ่นบันทึกการยิง` ของ role `GUN` ใช้ near-full viewport modal และ semantic table 9 คอลัมน์บน single surface. ให้ table container เป็น scroll owner ทั้งแนวนอน/แนวตั้ง, sticky header และ sticky คอลัมน์ `บรรทัดที่`; ตัวเลือกแถวมี touch target ไม่ต่ำกว่า 44px. ห้ามให้ table width ดัน page/root modal ล้นที่ 375px และ 812×375; ไม่บังคับหมุนจอ. `ว.` แสดงเฉพาะ Record `ช.เวลา`; summary ใต้ตารางแยกยอดตาม `Shell + Fuze` และต้องเตือนเมื่อ legacy FIRE history ไม่ครบ.
- ปุ่มเปิด `แผ่นบันทึกการยิง` อยู่ใน fixed Footer เต็มแถวเหนือ READY/FIRE; content inset ต้องเผื่อความสูง Footer และ safe-area. EOM ซ่อนเฉพาะ READY/FIRE แต่คงปุ่ม Record ไว้; แถว EOM ในตารางเป็นลำดับถัดไปและไม่จำหน่ายกระสุน.
- Footer role `GUN` คงชื่อ action `READY/HOLD` และ `FIRE/FIRED` บรรทัดแรก. เมื่อ `READY/HOLD` disabled ให้บรรทัดรองแสดง `รอคำสั่งจากศูนย์อำนวยการยิง` แทน progress; เมื่อปุ่มยิง disabled ให้แสดงเพียง `FIRE` หรือ `FIRED` หลังยิงแล้ว โดยไม่มีบรรทัดรอง. ข้อความ READY ต้อง wrap ภายในปุ่มครึ่งจอที่ 375px/landscape โดยไม่สร้าง horizontal overflow และ disabled contrast ต้องยังอ่านได้.
- เมื่อ target ปัจจุบันของ role `GUN` มี canonical EOM ตรง exact Unit + Active FP ให้คงหน้าเดิมและใช้ persistent red frame/glow แบบ `pointer-events:none` พร้อมป้าย `จภ. / EOM` ไม่พึ่งสีอย่างเดียว. Target List, SYNC, DF/QE, รายละเอียด และ Record ยังเปิดได้; ซ่อน footer READY/HOLD/FIRE ทั้งชุดและคืนพื้นที่ bottom padding ที่สงวนไว้ให้ footer. Glow ต้องไม่บัง modal/sidebar, ไม่สร้าง overflow ที่ 375px และหาย realtime เมื่อเลือก target อื่นหรือยกเลิก EOM. Tag `EOM` ใน Target List ต้องไม่แสดงร่วมกับ `NEW/ช.เวลา` จนแถวล้น; XO ไม่เปลี่ยน
- แถวปืนใน Firing Unit เพิ่ม DDL `Gun User` เป็นคอลัมน์ท้ายและใช้ internal horizontal scroll เมื่อพื้นที่ไม่พอ; ห้ามสร้าง page-level overflow. จอ touch/ต่ำกว่า `1100px` DDL สูงอย่างน้อย `44px` และค่า read-only ต้อง wrap ได้.
- DDL `Gun User` ต้องแสดง approved GUN global pool ครบทุก Scenario; รายการที่มีตำแหน่งเดิมต้องต่อท้าย `Scenario / Unit / GUN #` และการเลือกเพื่อย้ายต้องเปิด confirmation ที่บอกต้นทางกับปลายทาง. หน้าอนุมัติ/แก้ไขสมาชิก GUN ห้ามแสดง Scenario mapping control และใช้ข้อความชี้ไป UNIT DETAIL แทน.
- Issue Fire Order modal คง geometry เดิมที่ reference viewport `>=1440px`; ต่ำกว่า `768px` ให้ element rows reflow เป็นคอลัมน์เดียว, controls สูงอย่างน้อย `44px`, และไม่สร้าง page-level horizontal overflow. Lot/Charge คงสองคอลัมน์จนถึง `479px` และ stack เมื่อแคบกว่านั้น.
- Modal `เลือก Gun` ของ XO แสดงหนึ่ง card ต่อกระบอกพร้อม DDL ใต้ปุ่มเลือก Gun; 375px ใช้หนึ่งคอลัมน์และตั้งแต่ `sm` ใช้สองคอลัมน์. เปลี่ยน DDL ต้องไม่ปิด modal หรือเปลี่ยน Gun ที่กำลังดู.
- Observer ไม่แสดง banner `WAITING FIRE`, `FIRE RECEIVED` หรือ `WAITING NEXT FIRE`. ปุ่ม `บันทึกผลการยิง` แสดง `รอ FIRE ORDER`, `รอ FIRE นัดที่ N`, `นัดที่ N ยิงมาแล้ว` หรือ `ยิงครบแล้ว · เลือกจบภารกิจ`; เมื่อมี FIRE-confirmed shot/action ที่ยังไม่เปิดดูให้ปุ่ม pulse จนกดเปิด Record modal; shot/action ใหม่เริ่ม pulse ใหม่ และ reduced-motion ใช้ static glow. ใช้ text + color, `aria-live`, wrap ได้ และไม่สร้าง horizontal overflow ที่ 375px.
- เมื่อ mission ที่เลือก `END_OF_MISSION` ให้ซ่อน summary button แล้วแสดง label พื้นแดง `จบภารกิจ` เต็มแถวแบบ static โดยไม่มี viewport glow, box-shadow, text-shadow หรือ pulse; ข้อความยังเป็นตัวระบุหลัก ไม่พึ่งสีอย่างเดียว.
- Footer หน้า Observer ใช้สองแถวเต็มความกว้าง: แถวบน `แผ่นบันทึกการยิง` และแถวล่าง `ส่งคำขอยิงใหม่`; ไม่แสดงปุ่ม `แก้ไขคำขอยิง`. ต้องเผื่อ content inset ตามความสูง footer + safe-area, คง touch target อย่างน้อย `44px` และห้ามสร้าง horizontal overflow ที่ 375px.
- แถบ `WARNING ORDER` ใน summary หน้า Observer ใช้พื้น/ขอบแดงและตัวอักษรดำทุกประเภท โดยจำกัด scope เฉพาะ summary นี้ ไม่เปลี่ยน shared CFF modal หรือหน้าฝั่ง FDO.
- หากพิกัด ACTIVE ของ Observer ไม่มี Easting หรือ Northing ให้เปิด modal เตือน `กรุณาใส่พิกัดที่อยู่ของตนเอง` หลัง login และส่งต่อไปยัง modal แยก `รายการพิกัดที่อยู่ของ ผตน.{ชื่อย่อ}`. ผู้ใช้ปิดคำเตือนหรือรายการพิกัดได้ด้วยปุ่มปิด, backdrop หรือ Escape เพื่อกลับไปดูหน้า Observer; การปิดไม่สร้างพิกัดและ Grid CFF ยังคงส่งไม่ได้จนมี Easting/Northing ที่ใช้ได้. ตำแหน่งแรกที่บันทึกให้ backend ตั้ง ACTIVE ตาม canonical behavior และคงหน้ารายการไว้ให้ผู้ใช้ตรวจสอบก่อนปิด. ทั้งสอง modal ต้องใช้ shared focus trap/body lock, reflow หนึ่งคอลัมน์ที่ 375px และ action สูงอย่างน้อย `44px`.
- หน้า operational ใหม่ไม่แสดง switch `ยิง / ไม่ยิง`; `จบภารกิจ` และ `บันทึกหลักฐานฯ` อยู่ใน modal `การปฏิบัติต่อไป`. Record `ไม่ยิง` เดิมยังแสดงและแก้ไขได้จาก `ประวัติ` ตาม canonical data เดิม โดยคง CountStepper 0, ไม่ส่ง Gun และไม่จำหน่ายกระสุน.
- ปุ่มเปิด Record modal ยังกดได้ระหว่างรอ FIRE เพื่อดูสถานะปัจจุบันหรือเปิด `ประวัติ`. Record เดิมในหน้าประวัติเปิด read-only ก่อนและ footer แสดงปุ่มเต็มแถว `แก้ไข`; หลังแตะต้องเปิดทุก control ที่เห็นและเปลี่ยน footer เป็น `บันทึก / ยกเลิก`. ทุกปุ่มสูงอย่างน้อย `44px`, ห่างกันอย่างน้อย `8px`; ยกเลิกคืน snapshot โดยไม่ยิง request.
- Modal `บันทึกผลการยิง` ของ Observer ใช้ progressive single-column flow ทุก viewport: ขั้นผลการตรวจแสดงเฉพาะ input ของ actual shot ปัจจุบัน และการยืนยัน form ที่ว่างทั้งชุดต้องบันทึกแกนที่ใช้งานเป็น `0` โดยไม่เพิ่ม validation step; ขั้น `การปฏิบัติต่อไป` เป็น nested modal; ขั้นผลการแก้แสดงเฉพาะ correction ที่แก้ไขได้โดยไม่แสดง observation summary หรือ switch ส่งแก้. ใช้เส้นแบ่ง single-surface, Chakra Petch และ controls อย่างน้อย `44px`; ห้ามสร้าง horizontal overflow ที่ 375px และห้ามเปลี่ยน FDO/HUB/DUAL/Classic.
- ขั้นผลการแก้ส่งทุกแกนที่ axis policy อนุญาตเสมอและแปลงช่องว่างเป็น zero canonical; แกนที่ `ช.เวลา` ปิดไว้คง `null`. ตารางแสดงชื่อแกนกับ correction เท่านั้น ไม่มี header `แกน` หรือคอลัมน์ `ส่งแก้ ON/OFF`; หน้า `ประวัติ` ไม่อยู่ใน scope นี้.
- ใต้ correction ทางทิศแสดงสูตรเบื้องต้นจากผลตรวจเดิมเป็นข้อความแดงนีออนกึ่งกลาง เช่น `ซ้าย 5 × ฟตม. 2.8 → ขวา 10`; ใช้ Round Half to Even ชุดเดียวกับ draft และการแก้ correction ด้วยมือห้าม reverse-sync กลับไปเปลี่ยนผลตรวจ.
- แถว `กส. / ชนวน / นัด` แสดงเป็นบรรทัดแรกของขั้นผลการแก้ โดย label จัดกึ่งกลางตรงกับ control และใช้ compact stepper ที่ไม่ทำให้เกิด horizontal overflow. บรรทัดถัดมาเป็นหัวข้อ `ส่งผลการแก้`. `ยิงซ้ำ` ล็อก กส./ชนวนจากหลักฐานยิงก่อนหน้าและแก้ได้เฉพาะจำนวนนัด; action อื่นแก้ทั้งสามค่าได้ตามเดิม.
- ขั้นผลการตรวจแสดงหัวข้อกึ่งกลาง `บันทึกผลการตรวจนัดที่ X` สีเขียวนีออนและขีดเส้นใต้เฉพาะ `ผลการตรวจ`; ปุ่ม `ประวัติ` อยู่ใน shell header ชิดซ้ายของปุ่ม `ปิด`. สถานะขั้นและเลขนัดยังประกาศผ่าน `aria-live` แบบ visually hidden.
- หน้าประวัติ Observer แตก grouped command เฉพาะ presentation เป็นหนึ่งแถวต่อ actual shot พร้อมจำนวน `①`; ห้ามแตก persisted command/Firing Sheet/Gun evidence. หน้าปฏิบัติงานไม่สร้างแถว correction ล่วงหน้า แต่เปิดผลตรวจของ actual shot ที่ Gun ยิงแล้วทีละนัด.
- correction count N ต้องสร้าง observation slot N นัดเหมือนฝั่ง FDO โดยยัง persist correction เป็น command เดียว. นัดกลางบันทึกผลตรวจแล้วรอ FIRE นัดถัดไป; เฉพาะนัดสุดท้ายจึงเปิดขั้น `การปฏิบัติต่อไป`.
- เลขในหน้าประวัติยึด actual shot ของรายการที่บันทึกจริง ส่วน correction ใหม่เริ่มที่ `nextRoundStart` หลังปลาย correction span ล่าสุดเสมอ. ขั้นผลการแก้ใช้ผลตรวจของนัดที่เพิ่งยืนยันเป็นฐานคำนวณ แต่ไม่แสดงหรือ reverse-sync กลับไปแก้ผลตรวจ และห้ามสร้าง draft ถัดไปก่อนผลตรวจครบทั้งกลุ่ม.
- Modal Observer แสดงทีละหนึ่ง Record และมี step label `ผลการตรวจ → การปฏิบัติต่อไป → ผลการแก้`; ทั้งสาม workflow surface ใช้ `80vw × 60dvh` ทุก viewport พร้อม internal scroll และ footer ที่ respect safe-area. ปุ่ม `ประวัติ` เปิดรายการเดิมในหน้ารองแบบ read-only ก่อนแก้ไข; การกลับต้องคืน workflow ปัจจุบันโดยไม่ reset draft.
- หลังผลตรวจนัดสุดท้าย Modal Observer เปิด `การปฏิบัติต่อไป`: AF ใช้ segmented toggle `ปรับการยิง / ยิงซ้ำ / ยิงหาผล / จบภารกิจ` แบบ 2×2 ที่ 375px พร้อมปุ่มพื้นดำ `บันทึกหลักฐานฯ` ซึ่งเปิดได้ตลอดและแสดง empty state เมื่อยังไม่มีนัดที่ใช้คำนวณ; FFE แสดงเพียง `ยิงซ้ำ / จบภารกิจ` สองคอลัมน์และไม่แสดง calculator. Warning Order ที่ไม่ใช้ผลตรวจ เช่น SUP/IS/ISMK/FPF เปิด modal หลัง FIRE-confirmed ครบโดยแสดง `จบภารกิจ` ปุ่มเดียวเต็มแถวและไม่แสดง calculator. Modal นี้ไม่แสดง `กส. / ชนวน / นัด`. Focus trap/Escape ต้องอยู่ modal บนสุดและทุก action สูงอย่างน้อย 44px.
- ต่ำกว่า `768px` ยังคง modal `80vw × 60dvh` ตาม operational contract พร้อม internal scroll และ safe-area footer; ห้ามคืน layout สอง panel หรือเปิด actual-shot modal ซ้อนอีกชั้น. Modal ซ้อนอนุญาตเฉพาะขั้น `การปฏิบัติต่อไป` และ `บันทึกหลักฐานฯ`; focus/Escape ต้องอยู่ชั้นบนสุด.
- Modal `คำนวณหลักฐานกะกำหนด` ใช้ component และ behavior เดียวกันทั้ง FDO/Observer: ตารางแสดงเฉพาะ actual shot ที่มี FIRE confirmation ของ Unit+FP ปัจจุบัน มี checkbox สูงอย่างน้อย `44px` และช่องกรอกผลการตรวจ inline. `ช.ไว` เลือก 1–4 นัดพร้อม `ซ้าย/ขวา/0`; `ช.เวลา` เลือก 4 นัดพอดีพร้อม `แตกอากาศ/กระทบแตก` และ สกต. ต้อง scroll ภายใน modal โดยไม่สร้าง page overflow ที่ 375px.
- ทิศผลการตรวจของแต่ละนัดใน modal นี้ใช้ปุ่มสลับคำ `ซ้าย → ขวา → 0` แทน native select. แถว record ตัด vertical padding ให้แน่นที่สุดโดยคง control และ checkbox สูงอย่างน้อย `44px`; ห้ามลด hit target เพื่อแลกกับความหนาแน่น.
- การ save ใน calculator ต้องบันทึก observation-only ของนัดที่เลือกและแสดงผลใหม่ใน Record list ของทั้ง FDO/Observer แต่ห้ามเปลี่ยน correction row ที่ยิงแล้ว. ผลคำนวณเติมเฉพาะ draft ผลการแก้ใหม่; saved correction เปิด calculator ไม่ได้ และสถานะ disabled ต้องสื่อด้วยข้อความ/attribute ไม่พึ่งสีอย่างเดียว.

## Shared CFF Form

- HUB, Classic และ Observer ใช้ CFF form เดียวกันโดยไม่มีตัวเลือก Firing Unit. Desktop fine pointer ใช้ control สูง `40px` และ primary action `44px`; touch/mobile ใช้อย่างน้อย `44px` พร้อม reflow หนึ่งคอลัมน์เมื่อพื้นที่ไม่พอ.
- Observer ใช้ presentation ของ shared CFF form แบบ single surface: Transmission 1–3 คั่นด้วยเส้นแทน card ซ้อน, มี scroll owner ภายในเพียงจุดเดียว และ footer action สีเขียวนีออนต้องมองเห็นตลอด. หน้ายืนยันใช้ประโยควิทยุ plain text แยกตาม Transmission และแสดงเฉพาะ Transmission ที่ใช้จริง พร้อมตรึง `ย้อนกลับ / ยืนยันส่ง CFF` ไว้ที่ footer; HUB/Classic คง presentation เดิม.
- Transmission 1 ของ Observer แสดงต้นทางและ Warning Order เป็น read-only label และเลือกปลายทางด้วย `Call Sign · นามหน่วย`; `Adjust Fire` เริ่มที่ required placeholder `เลือกวิธีปรับการยิง` และเลือกได้จาก `ปรับการยิงปกติ`, `ยิงหาหลักฐานประณีต`, `ปรับการยิง M17`, `ปรับการยิงด้วย AN/TPQ - 36`. Transmission 2 ใช้ segmented location method และจัด field ตาม Grid/Polar/Shift; Transmission 3 เรียง Target Description, Size/Projectile/Fuze และ Method/Remark/Danger Close. Warning Order กลุ่ม suppression ใช้ surface และ footer เดียวกันแต่แสดงเฉพาะ field canonical ของโหมดนั้น.
- ต่ำกว่า `720px` field ของ Observer CFF reflow เป็นหนึ่งคอลัมน์ ขณะที่ location method toggle ยังเรียงต่อเนื่องและ wrap ได้; ห้ามสร้าง page-level overflow. ทุก control/action สูงอย่างน้อย `44px`, selected method ต้องมีทั้งสีและ `aria-pressed`, modal ต้องมี focus trap/Escape และรองรับ reduced motion.
- ค่าใน input, select, read-only data และข้อมูลในหน้ายืนยันของ Observer CFF จัดกึ่งกลาง; field label และข้อความอธิบายยังชิดซ้ายเพื่อรักษาลำดับการอ่าน.
- Required field ที่ยังว่างใช้ label `*`, `aria-required`/`aria-invalid`, ข้อความ error และกรอบ/glow สีแดงแบบคงที่; ห้ามพึ่งสีอย่างเดียว. Read-only DIR ใช้ความสูงเดียวกับ input และห้ามสร้าง horizontal overflow.
- หลัง commit CFF หรือ TGT ใช้ shared success modal แสดงเลขจริงและรายละเอียดสั้น โดยทั้ง panel/backdrop/ปุ่มปิด/Escape ปิดได้, ไม่มี auto-dismiss, มี focus trap/ARIA และต้องไม่ overflow ที่ 375px. การปิด TGT modal จึงค่อยดำเนิน Firing Sheet flow ต่อ.

## ดูเพิ่มเติม / See Also

- [[fontset|FDC Font Set]]
- [[schema|Agentic Schema — Repository Operating Schema]]
- [[gunapp|Gun App — Phase 2A]]
- [[fire-mission-processing|Fire Mission Processing Rule]]
# ENTITY activity timestamp and history (2026-11-15)

- Each relationship node reserves the lower-right corner for a compact relative activity time; the upper-right remains exclusively for `NEW` and `O` badges.
- Relative time progresses `NOW` → minutes → hours → days → months and exposes the absolute DTG through the native title.
- Detail HISTORY stays inside the existing right rail on desktop and the stacked detail surface on narrow screens. Load/retry controls retain a minimum 44 px target.
- HISTORY records use a single compact line without per-row separators: event/context copy truncates with a full-value tooltip while relative time remains fixed at the right. Do not expose storage labels such as `BACKFILLED`; render operational text (`CFF : TGT…`, Unit/FP entry, or Fire Order issued) and keep the section-top divider.

## Firing Sheet Gun Dispatch

- Record header Cell 128–143 ใช้ shared tactical-green surface แทนพื้นเหลือง/น้ำตาลทั้ง HUB/DUAL/Classic; Night ใช้ deep green และ Day ใช้ tonal green โดยคงข้อความอ่านได้, ไม่มี glow และห้ามเปลี่ยน A–U grid, cell number, print geometry หรือ scroll behavior ทุก viewport.
- Desktop fine-pointer เพิ่ม screen-only action column กว้างคงที่ `42px` ต่อจาก U ภายใน CSS Grid เดียวกับ worksheet; แสดงเฉพาะไอคอนขนาดเล็กพร้อม `title`/`aria-label` และห้ามให้ข้อความสถานะขยายคอลัมน์. ไม่เพิ่ม canonical worksheet cell หรือเปลี่ยน A–U/cell number.
- Action cell ใช้ row track เดียวกับ record โดยตรง จึงห้ามใช้ overlay หรือ row offset แยก. ต่ำกว่า `768px` หรือ coarse pointer ให้ซ่อนคอลัมน์นี้และคืนความกว้างเต็มแก่ A–U.
- ต่ำกว่า `768px` หรือ coarse pointer ใช้ horizontal action dock ภายใน modal พร้อมปุ่มสูงอย่างน้อย `44px`, safe-area และ internal scroll; ห้ามสร้าง page-level horizontal overflow.
- สถานะต้องสื่อด้วย icon + accessible label/tooltip (`ส่ง`, `ส่งแล้ว`, `ส่งใหม่`, `FIRED`) ไม่พึ่งสีอย่างเดียว และต้องรองรับ reduced motion.
- การส่งและ background refresh ต้องรักษา Sheet/FP/Record ที่เปิดอยู่; network error ชั่วคราวห้ามทำให้ worksheet หรือ action state หาย.
- Gun/HUB สำหรับ grouped Adjust Fire ต้องแสดง `READY`/`FIRE` พร้อมเลข actual shot และจำนวนที่เหลือในปุ่มหรือข้อความรอง โดย wrap ได้ที่ 375px, touch target อย่างน้อย `44px`, และห้ามแสดง progress แบบ row index ที่ทำให้เข้าใจว่าเป็นหลายหลักฐาน.
- ถ้า `shotSpan.count=1` ให้ซ่อนข้อความ `เหลือ 1` และแสดงเพียงเลขนัด; ถ้ามากกว่า 1 ให้จำนวนที่เหลือนับ current shot รวมและลดตาม actual-shot group.

## Member Management Edit Surface

- `MEMBER MANAGEMENT` ต้องมี Edit สำหรับทุก account และเปิดเป็น nested modal ที่ล็อกพื้นหลังด้วย modal stack เดิม; body เป็น scroll owner และ footer action ต้องเข้าถึงได้ทุกความสูงจอ
- Desktop edit modal กว้างไม่เกิน `900px`; ต่ำกว่า `768px` ใช้ความกว้างเต็ม viewport พร้อม safe-area, form reflow เป็นหนึ่งคอลัมน์ และ controls สูงอย่างน้อย `44px`
- Editable account fields ต้องแยกจาก read-only audit metadata ชัดเจน; password เดิม/hash/token ห้ามแสดง และช่อง reset password เป็น optional พร้อมคำอธิบาย
- Role mapping แสดงตาม Assigned Role เท่านั้น: GUN/XO ใช้ Scenario + Firing Unit (+ Gun Number สำหรับ GUN), OBSERVER ใช้ Scenario และ identity ของบัญชี โดยไม่บังคับ match Observer อื่น

## Observer Mission Alert Surface

- ADMIN, COMMANDER และ FDO เจ้าของ FDC ใช้ blocking command card เดียวกันสำหรับ CFF ใหม่และ mission-operation event จาก Observer; แสดงเฉพาะ title+เลขนัด, TGT/CFF, ถึง Fire Station และจาก Observer โดย wrap ได้. `CORRECTION_SAVED` ใช้ `ผู้ตรวจการณ์ส่งผลการแก้นัดที่ X` และไม่แสดง detail/Scenario/gun status.
- Card คง Neon Green system surface, Chakra Petch, safe-area และ focus trap เดิม; 375px ต้องไม่มี horizontal overflow. คลิกพื้นผิวหรือ Enter/Space/Escape ใช้รับทราบได้ แต่ห้ามแสดงข้อความชี้นำ `คลิกที่ใดก็ได้เพื่อรับทราบ`.
- เมื่อมีหลายรายการให้แสดงเฉพาะลำดับคิว `รายการที่ 1 จาก N`; เมื่อเหลือรายการเดียวและไม่มี loading/error ห้ามสงวน hint row ว่าง.

## Unit Activity Log

- HUB เปิด Log จาก header ถัดจาก Firing Table; Classic ใช้ tab ถัดจาก Firing Table; Commander เปิดจาก header. DUAL ใช้การ์ดสุดท้ายของแต่ละฝั่งสลับ `LOG`/`SAFETY-T`, default เป็น Log และ scope ตาม Unit ของ LEFT/RIGHT โดยไม่แชร์ selection.
- Desktop dialog ใช้ `92vw × 88dvh`; ต่ำกว่า `768px` ใช้ fullscreen `100vw × 100dvh` พร้อม safe-area. Toolbar wrap ได้และทุก control สูงอย่างน้อย `44px`.
- Record เป็น single surface และคงหนึ่งบรรทัด: timestamp, actor, Unit, FP, Target, Observer, Action. Table เป็นเจ้าของ horizontal scroll ภายใน (`nowrap`) และห้ามสร้าง page-level overflow.
- Live search debounce ก่อนส่ง backend filter; cursor pagination ปกติครั้งละ 50 ส่วน DUAL compact เริ่มครั้งละ 20. Header sticky, row separator บาง, semantic color ต้องไม่พึ่งสีอย่างเดียว และค่าที่ ellipsis ต้องมี `title`/accessible label แสดงเต็ม.
- Header และ cell ทุกคอลัมน์จัดกึ่งกลาง. Action เป็นข้อความล้วนไม่มี badge border/background; Target ที่ติดกันใช้สีเดียวกันและสลับ neon yellow/Cyan เฉพาะเมื่อ Target เปลี่ยนจากแถวก่อนหน้า โดย `—` เป็น neutral.
- DUAL card ปกติใช้ adaptive compact fields `Timestamp | Target | Observer | Action`; เมื่อขยาย panel instance เดิมจึงคืนครบ 7 fields. Search และ Refresh อยู่ใน header, body เป็น single records surface และ search, scroll, pagination, socket state ต้องไม่ reset จากการสลับหรือขยาย. Mobile controls สูงอย่างน้อย 44px.
- DUAL ให้ LEFT/RIGHT สลับ `FIRING POINT | OBSERVER POST` ได้อิสระ และ CFF/TGT ใช้ per-user eye control ซ่อน marker ใน Chart กลางโดยไม่ซ่อน record. Context toolbar ใช้สามแถว `เลือกศอย. / เลือก Owner / เลือกหน่วยยิง` ทางซ้ายและ Mode ทางขวาคร่อมสามแถว; Destination FDC จำต่อ scenario/user และ scope `NEW CFF` glow กับ CFF/Observer alert ด้วย exact FDC เท่านั้น. FDC selector ของ FDO แสดงเฉพาะ owned root กับ Lower descendants โดยไม่แสดง Higher/sibling; ADMIN เห็นทุก FDC. Persisted station ที่หลุด authority ต้องล้าง Unit/FP/mission/target/charge ของ side นั้นก่อน render. Operational alert ของ Fire Order/หลักฐาน/READY/FIRE route ตาม Unit ของ side.
- UNIT DETAIL > FDC > Detail เรียงแนวตั้งเป็น 4 card shells ทุก viewport: `รายละเอียดสถานี`, `เพิ่มผู้ใช้เข้าสถานี`, `เพิ่มหน่วยยิงเข้าสถานี`, `เลือกหน่วยรอง`. ภายในแต่ละ card เป็น flat single surface ใช้เส้นคั่น record; ห้ามเพิ่ม nested card/panel, quick-add modal, helper header หรือ `LIVE UPDATE` เดิม. Card 2 เลือก approved FDO/COMPUTER ได้หลาย Owner โดย User หนึ่งคนอยู่ได้หนึ่ง FDC ต่อ Scenario; Card 3 เลือก direct Firing Unit; Card 4 `Choose Lower Level` เลือกสถานี FDC.
- สถานีที่บันทึกแล้วให้ Card 2/3 เพิ่มทันทีและถอดทันทีหลังยืนยัน โดยคง local draft ของ Call Sign/ชื่อหน่วย; ตอนสร้างสถานีใหม่ให้ Owner/Firing Unit เป็น draft จนบันทึก และปิด Card 4 จนมี station id. Card 4 แสดง subtree ครบทุกระดับพร้อม FDC, Owner ทุกคน และ direct Firing Unit ทุกหน่วยใน formation เดิม. Desktop คงหนึ่ง station record ต่อหนึ่งบรรทัดด้วย responsive columns/ellipsis/title; ต่ำกว่า `768px` ให้ metadata stack ภายใน record เดิมโดยไม่สร้าง surface ใหม่หรือ page-level overflow.
- ADMIN จัดการทุก station subtree; FDO จัดการสถานีที่ตนเป็น Owner และทุกระดับใต้สถานีนั้น; COMPUTER อ่าน hierarchy อย่างเดียว แต่จัดการ direct Firing Unit ใน operational scope ของตนได้. Reparent/MOVE/detach ต้องยืนยันและป้องกัน cycle/stale update; controls บน mobile/coarse pointer สูงอย่างน้อย `44px` และจำกัด indentation.
- ปุ่ม `TREE` เปิด read-only single canvas ของทั้ง Scenario: หนึ่ง FDC ต่อหนึ่ง node และ edge เป็น `Higher FDC → Lower FDC` โดยตรง; User แสดงเฉพาะ Owner footer ไม่เป็น graph node. Layout คำนวณ span แยกต่อ subtree, วาง Higher FDC กึ่งกลางเหนือกลุ่ม Lower ของตน และห้ามลาก connector รวม/cross ไปยัง sibling branch; FDC ที่แยก `มว.1/มว.2` ต้องอยู่ใต้ FDC แม่ exact ของกองร้อยนั้น. Node ไม่แสดง type label `FDC STATION`. Node degree 0 อยู่ในแถบ `UNLINKED` ใต้ระดับลึกสุดพร้อมหัว connector ว่าง. FDC selectorใช้ focus/center โดยไม่ซ่อน node อื่น; GRAPH/OUTLINE, zoom/reset/FIT และ ancestor+subtree highlight ต้องคงอยู่.
- Footer ขวาล่างของ FDC node แสดง `ROLE · Display Name` สูงสุด 2 บรรทัด; Owner มากกว่า 2 คนใช้บรรทัดสาม `MORE (+N)` แบบขีดเส้นใต้ เปิด accessible modal `360×320px` ที่ body scroll ได้. Mobile จำกัดความกว้างตาม viewport gutter, touch target อย่างน้อย 44px และไม่มี page-level horizontal overflow.
- HUB ใช้ union ของ Owner ของ Destination FDC และ Owner ของทุกสถานีใน Lower Level station subtree เพื่อแสดง CFF/Observer alert แบบ deduplicate; DUAL ใช้ exact FDC ของแต่ละ side และ explicit Owner สำหรับ workspace MIRROR โดยเปิดเฉพาะ ADMIN/FDO.
- DUAL WATCH/proxy command alert อยู่ใน side workspace ของ delivery station เมื่อสถานีผู้รับเปิดอยู่ใน LEFT/RIGHT และ fallback ไป canonical action context เมื่อ delivery stationไม่ได้เปิด; `position:absolute`, ไม่ล้ำ Chart/อีก side และ block pointer เฉพาะ side. Direct owner ACTION ใช้ global Command Alert surface ที่ portal เหนือ viewport และ block ทั้งหน้า. Card หน้าทุกชนิดใช้ geometry/เนื้อหา 4 บรรทัดเดียวกัน; แตะ overlay เพื่อรับทราบแบบ optimistic fade `150 ms` โดยไม่ click-through และการเปิด/ACK ห้าม reset workspace state.
- หน้า Gun ใช้ global Command Alert surface เดียวกับ FDO/Observer: desktop card กลาง `720 × 270px`, ต่ำกว่า `768px` สูง `250px` และไม่เกิน viewport gutter. แสดง Fire Order/หลักฐาน/EOM/ยกเลิก EOM/Active FP ซ้อนสูงสุด 3 ชั้นพร้อม overflow count; card หลังไม่รับ pointer/keyboard. Backdrop block pointer ทั้งหน้า พร้อม focus trap และ body scroll lock.
- Flash หลักฐาน Gun เป็น full viewport แบบ `pointer-events:none`: target ปัจจุบันเขียว 10 ครั้ง, target อื่นเหลืองนีออน 1 ครั้ง; flash label ต้อง wrap ใน 375px และ command alert ต้องอยู่เหนือ flash ขณะ pending. `prefers-reduced-motion` ใช้ static frameแทน animation.

## DUAL Runtime Performance Contract

## HUB Firing Plan surface

- `TARGET & CFF SUMMARY | FIRING PLAN` is one compact segmented control inside the active panel header, remembered per User + Scenario; HUB แสดง decorative emoji หน้า control ตาม surface ที่เลือก (`🎯` Summary / `🗓️` Firing Plan), label เดิมยังเป็น accessible name และข้อความต้อง ellipsis ภายในปุ่มโดยไม่ดัน header ล้น. It must not occupy a separate full-width surface above the panel. Observer never receives the toggle and DUAL is unchanged.
- Firing Plan uses the canonical HUB panel frame, shared modal shell, Chakra Petch scale and the global tactical/neon-green family without yellow presentation. Every form label outside a textbox/read-only box/choice box and every computed-result heading uses neon green, while textbox and computed-result data use the global white input-value semantic. All textbox/read-only/choice surfaces remain black in Day and Night; Primary and Special Correction use the same hierarchy. Cyan remains exclusive to active computation and red to danger/error/stale states, which override the normal label color. It must not remap global tokens or carry a local page palette. Every state includes text/icon/shape in addition to color.
- Firing Plan uses a true `100vw × 100dvh` editor at every breakpoint. `DETAIL | TGT LIST | COMPUTATION` occupy one off-canvas left Drawer rather than a permanent column or stacked section; the timeline owns the full workspace when the Drawer is closed. Desktop/Tablet cap the Drawer at `400px`, Mobile makes it full-width with safe-area padding, and target/tick selection opens the appropriate tab automatically. Do not render a separate `เปิด PANEL` Header action or chevron. The single-line Header shows plan name / compact Unit+FP pair summary / date / H-hour / start / end / total duration; the neon-green plan-name block toggles the Drawer, labels are neon green, values are white, and the line owns horizontal overflow without wrapping. The scrim closes/cancels/deselects, and reduced-motion removes Drawer animation.
- `DETAIL` starts directly with its field grid and must not repeat `PLAN PARAMETERS`, the plan name, or instructional copy above the form. Firing rate is hidden and fixed at `3`; `เวลา น.` occupies that field position and persists the H-hour reference inside the plan window.
- `DETAIL` and Computation use the shared label/input/value hierarchy and 44 px controls. Read-only and disabled states remain structurally visible; numeric values use tabular figures. Mobile forms reflow to one column without page-level horizontal overflow.
- The target picker keeps every target on one physical row at every breakpoint: type, target number, description and grid/altitude use separate contrast tiers, truncate independently, and expose the full row through its accessible name/title. It must not return to stacked two-line cards on mobile.
- Start/end inputs keep their absolute value in white and expose the computed red H-hour helper (`น±นาที`) directly below the field in every breakpoint.
- `COMPUTATION` uses the fixed six-line scan order from the Firing Plan rule and a sticky full-width `คำนวณข้อมูลยิง` footer. Control changes still recompute with the canonical 350 ms debounce; the explicit action provides a direct keyboard/touch path and persists the same isolated planning snapshot without creating Fire Order or Worksheet data.
- Multi-pair Firing Plan keeps the pair manager and target-assignment checkboxes in the Drawer with `44px` controls and explicit Unit/FP labels. Computation uses horizontally scrollable pair tabs without compressing text. Below one shared target bracket, each assigned pair stacks its own Unit/FP header, ammunition total, TOF and fixed-width shot table; the timeline owns horizontal overflow and the pair stack owns vertical height so tables never overlap or shrink below their canonical columns on Desktop, Tablet or Mobile.
- The selected target's start tick, requested duration, clamped notice and delete action belong to the `COMPUTATION` rail beneath target identity/status. They must not create a second editor row below the timeline; the right workspace remains scale-only.
- Timeline is a flat single surface without a static border around the internal scroll workspace and without a repeated title, plan summary, or explanatory legend. Keyboard focus uses an inset green ring so accessibility feedback does not recreate an outer frame. Above the scale, target-number boxes occupy the upper detached row and persisted H-hour labels (`น-10 … น … น+10`) occupy the row nearest the scale. Base grid/ticks are faded gray and target brackets are neon green. Bracket edges and the baseline must reuse the same tick coordinates so strokes overlay exactly with no visual offset. Minor ticks, major ticks and bracket ends each extend below the intersection by exactly the same distance that their own line extends above it; red shot crosses remain centered on the unchanged baseline. Selection must not add a white outline around a target-number box. The `56px` total-unit-ammunition circle (`shotCount × gunCount`) sits alone in the Below band with 8 px clearance from the longest lower line; the `ตารางเวลาสั่งยิง` heading follows after 12 px and keeps 8 px clearance above the per-target table. Table rows display the sequential per-target shot count.
- Target-number boxes use one exact major-minute slot in a detached Above band. Keep a visible gap from the bracket/grid and render no vertical connector between the box and fishbone scale. Evidence-ready targets use neon green + black with a ready icon; every non-ready/stale/error state uses neon red + black with an alert icon. The status box may overflow its bracket visually but must remain inside the timeline scroll owner and never create page-level overflow.
- Timeline owns horizontal scroll and never expands the page. Its scrollbar is docked to the footer of the right workspace; mouse-wheel input over the scale moves horizontally while overflow remains and releases normal scroll at either boundary. Tick hit areas remain 44px and keyboard-focusable at the scale intersection without rendering a visible plus glyph; drag-to-snap always has a click/keyboard editor alternative. Red shot crosses reuse the baseline/tick coordinates and center exactly on their intersection.
- Empty timeline background, passive scale lines, and relative-time labels deselect the current target on click/tap; target boxes, tick buttons, ammunition circles, shot-table headings, tables, and the scrollbar keep their own behavior. `Escape` while the timeline scroll owner is focused performs the same deselection at every breakpoint.
- Every target displays one aligned three-column table below its bracket with sequential `นัดที่`, 20-second `เวลากระสุนตก`, and derived `เวลาสั่งยิง = เวลากระสุนตก − Table F time of flight`. Table F time of flight is rounded once to the nearest whole second with Round Half to Even, and that same value is shown in Computation and used for all command times. The timeline may grow vertically and remains the only horizontal scroll owner; tables must not overlap adjacent targets or force page/modal overflow. Missing TOF displays an unavailable command time and directs the user to `COMPUTATION`; it must never invent a fallback TOF.
- Target shot tables keep one shared compact fixed geometry (`288 px` total; `52 / 118 / 118 px` columns; `32 px` header; `30 px` rows) at every breakpoint while retaining the canonical readable typography tokens. Small screens must preserve those measurements inside the timeline scroll owner rather than shrink or independently reflow a table.
- The Firing Plan charge picker uses live low/high-angle range metadata in one dense row on desktop. At `<768px` or coarse pointer it reflows the charge identity above two equal range columns, keeps controls at least `44px`, and uses modal-internal scrolling without page overflow.
- Firing Plan textbox/read-only/choice controls use a black surface with white values at every breakpoint. Nested choice triggers omit downward-chevron glyphs while preserving whole-control click/tap, keyboard focus, `aria-haspopup="dialog"`, and the existing 44 px target.
- Record actions, fields, tabs, scale tick hit areas and close controls keep at least 44px touch targets, visible focus, Day/Night contrast and reduced-motion behavior. Destructive actions use the shared confirmation modal, not `window.confirm`; mobile Planning Special Correction reflows per gun rather than forcing a wide table.
- The editor footer is the single control surface for Firing Plan simulation and live execution. Desktop keeps status, speed, transport and activation controls on one scan line; Tablet/Mobile wrap them into full-width groups with `44px` targets and safe-area padding without covering the Drawer or timeline scrollbar.
- Live current-time feedback uses one cyan line inside the timeline scroll owner and auto-follow near the viewport center. Manual wheel/pointer scrolling suspends follow and exposes a visible `ตามเวลาปัจจุบัน` control. The non-blocking execution Alert deck stays centered above the workspace, remains independently actionable on 375px/mobile, and never installs a full-screen backdrop or body-scroll lock.

- Live computation snapshot ห้ามใส่ timestamp หรือ field ที่เปลี่ยนทุก render; เติม `capturedAt` เฉพาะตอน Save/Issue/API submission. การส่ง state จาก LEFT/RIGHT ขึ้น Mass Fire parent ต้องใช้ stable fingerprint และ parent ห้าม `setState` เมื่อ fingerprint เดิม.
- Firing Chart highlight ของ selected FP/CFF เป็น static glow; ห้ามใช้ interval pulse สำหรับ persistent selection. Canvas backing buffer resize เฉพาะเมื่อ CSS size หรือ DPR เปลี่ยน และ redraw ปกติใช้ `clearRect` โดยไม่ assign `canvas.width/height` ซ้ำ.
- DUAL mount เฉพาะ `LOG` หรือ `SAFETY-T` ที่กำลังเปิด และไม่ mount hidden Classic worksheet-sync computation. Log compact โหลด 20 records ต่อหน้าเพื่อลด DOM โดย query ที่ควบคุมจาก header ของ side ยังคงอยู่เมื่อสลับกลับ.
- Gunline status รับ socket เฉพาะ exact `Scenario + Mission + Unit + FP`, coalesce event ซ้ำ และ poll 5 วินาทีเฉพาะเมื่อ realtime offline. `gunline:commands:updated` กับ Met resource events ห้ามบังคับ reload scenario+missions ก้อนใหญ่.
- Scenario และ missions แยก refresh policy ตาม owner resource, ใช้ conditional GET/ETag และ scenario core request ใช้ `includeMissions=false`; API default ต้อง backward-compatible. Firing-table catalog ส่ง range metadata และ frontend ใช้ shared catalog/detail promise cache เพื่อไม่ให้ LEFT/RIGHT โหลด Table F/G ซ้ำ.
- Acceptance baseline ของ DUAL idle คือไม่มี continuous React/canvas loop, renderer CPU ต้องกลับสู่ idle หลัง interaction และ warm click feedback ควรต่ำกว่า `100 ms`; reduced-motion ต้องไม่มี timer animation ที่หลงเหลือ.

## DUAL FDC Workspace Toolbar And Login Takeover

- DUAL context toolbar ใช้สัดส่วนความกว้างทั้ง side `30% label / 40% DDL-value / 30% MIRROR-CONTROL`. Destination FDC, Owner และ Unit เป็นสามแถวทางซ้ายของ Mode โดยใช้ label `เลือก ศอย. / เจ้าหน้าที่ / หน่วยยิง`; `MIRROR | CONTROL + status` คร่อมสามแถว. FDC Owner คนเดียว auto-select และเข้า MIRROR; หลาย Owner เริ่ม CONTROL และ MIRROR disabled จนเลือก Owner. Realtime ถอด Owner ที่เลือกต้องล้าง Owner ของ side และกลับ CONTROL.
- MIRROR ใช้สถานะใน Mode control, read-only semantics และ disabled controls ของแต่ละ panel เป็นตัวสื่อสิทธิ์เพียงชุดเดียว; ห้ามเพิ่ม overlay/banner `MIRROR · READ ONLY` หรือข้อความอธิบายซ้ำเหนือ workspace เพราะบังพื้นที่ปฏิบัติงาน. การถอด banner เป็น presentation-only และห้ามเปิดสิทธิ์ควบคุมหรือส่งหลักฐาน.
- ต่ำกว่า `768px` ยังคงโครงสองคอลัมน์นี้; selector แต่ละแถวสูงอย่างน้อย `44px`, Mode สูงรวมอย่างน้อย 3 แถว, status ใช้ ellipsis พร้อม `title` และห้ามสร้าง page-level horizontal overflow.
- Login takeover ใช้ shared accessible modal, body scroll lock, focus trap และ actions ขั้นต่ำ `44px`; conflict copy แสดงเพียง device label กับเวลาใช้งานล่าสุด ห้ามเปิดเผย token, IP หรือ user-agent เต็ม.

## DUAL Primary Computation

- FDC ยังเป็น DDL เพื่อเปลี่ยน source workspace; Unit คง read-only. Method ใน header เป็นข้อความลอยไม่มี label/กรอบ และ computation values ใช้ single-line black blocks ขอบ olive บาง. CONTROL duplicate visual contract ของ MIRROR แต่คง native edit controls และ visible focus state; MIRROR คง read-only.
- Correction selector กับ RK/TK/DK อยู่ใน parent row เดียวและแบ่งสูงครึ่งต่อครึ่ง. สามแถวบนจัดข้อความกึ่งกลาง; CONTROL ซ่อน checkbox และคำรวม `RK/TK/DK` ด้านหน้าโดยคง row interaction. หลังเลือกส่วนบรรจุแล้ว Correction selection ต้องใช้ prominent neon-green/black แบบเดียวกันทั้งค่า `ไม่ใช้ตัวแก้` และ record ตัวแก้ทุกชนิด; เมื่อ `RK/TK/DK` active ให้ทั้งแถวใช้ surface เดียวกัน และ MIRROR/read-only ต้องคง parity. `ตัวแก้พิเศษ` ใช้พื้นเขียวนีออน/ตัวดำเมื่อ ON และพื้นแดงนีออน/ตัวดำเมื่อ OFF ทั้ง CONTROL/MIRROR พร้อมข้อความสถานะเดิม. Base block อื่นไม่มี glow; Correction กับ firing outputs ที่ active ใช้ prominent semantic พื้นเขียวนีออนและตัวหนังสือดำ โดย firing-output glow ต้อง latch ค้างหลัง compute สำเร็จแม้ `UPDATED` จะสิ้นสุด และ reset เฉพาะเมื่อ context เปลี่ยน/ข้อมูลไม่พร้อม ส่วนสถานะ EOM/required/error คงสีสถานะเดิม. Output desktop เรียงแปดช่องในบรรทัดเดียว `ระยะเรขา / ระยะเปิดตาราง / เวลาชนวน / เวลาแล่น / มุมทิศเรขา / ตัวแก้มุมเยื้อง / ท.ที่ใช้ยิง / มุมยิง`; ช่องที่ไม่ถูกเน้นยังใช้ label เขียวนีออนและ data ขาวนีออน. Viewport แคบ reflow พร้อมคืน touch targetไม่น้อยกว่า `44px` และไม่สร้าง page-level overflow.
- Block `CHG` ที่เลือก canonical table/charge แล้วใช้ semantic กลาง `.fdc-charge-selected` เป็นพื้นเขียวนีออน/ตัวอักษรดำทั้ง block เสมอทั้ง CONTROL/MIRROR, Day/Night และ issued read-only; ค่า placeholder ที่ยังไม่ได้เลือกยังคง required state และ geometry เดิม.
- เมื่อ issued snapshot ใช้ Special Correction ให้แทน correction stack ทั้งแถวด้วย per-gun black computation block ที่ stretch เต็มความสูงว่าง. `#N` เป็น micro tag แบบ absolute ชิดซ้ายและกึ่งกลางแนวตั้งของ block โดยไม่กินสองบรรทัดหลัก; content กลางเรียง `ท. ####` / `ย. ###` สองบรรทัดโดย label/value ตรงคอลัมน์กัน และค่า `ย.` บรรทัดล่างต้องจัดศูนย์กลางตรงกับค่า `ท.` บรรทัดบนแม้จำนวนหลักต่างกัน; label และ `#N` เป็นสีขาว, data ทั้งสองบรรทัดเป็น exact `#acf03e`, และทุก block ใช้กรอบ exact `#acf03e` ครบสี่ด้านพร้อม gap แยกชัดเจน. ห้ามเหลือ track ว่างใต้ strip หรือปล่อยข้อความล้น block.
- Center panel ของ DUAL ใช้ segmented toggle `FIRING CHART / M17` แทน title ของ panel ในทั้งสอง view โดยคงไอคอน Chart, Conduct Safety, mode toggle และ Expand ตามบริบท; ห้ามแสดง title `FIRING CHART` ซ้ำหรือ context label `INPUT · LEFT/RIGHT`. M17 เปิดได้เมื่อ live/applied/issued Dual Special Correction มีหลักฐานครบ. หลัง issue ให้ M17 เป็น read-only grouping view (ห้ามแก้ mode/input/burst หรือ Compute ซ้ำ) แต่ยังสลับ frame/visibility/zoom เพื่อทบทวนการจัดกลุ่มกระสุนได้; mobile ให้ toggle สูงอย่างน้อย `44px` กว้างเต็ม title slot และ header wrap โดยไม่เกิด horizontal overflow.
- Footer มีปุ่ม `ดูแผ่นบันทึกการยิง` สีเขียวนีออนเต็มแถวเพียงปุ่มเดียวใน MIRROR; modal ใช้ scroll owner เดิมและห้ามแสดง dispatch action.

## DUAL Compact Side Allocation

- Wide reference เรียง `Context → FP/Observer → CFF/TGT → Primary Computation → Gunline Status → Log/Safety-T` ด้วยสัดส่วนสูง `10/15/15/25/15/20`. ต่ำกว่า `1440px` ใช้ content-driven rows และ scroll owner ภายใน DUAL surface แทนการบีบข้อมูล.
- FP และ CFF records ลดความสูง desktop ประมาณ 30%; FP copy เป็น single line. Touch breakpoint คืน action/record target ขั้นต่ำ `44px`.
- Primary Computation ใช้ parent grid 4 tracks: Controls, compact correction stack, Outputs และ Footer. Compact correction stack แบ่ง Correction กับ RK/TK/DK เป็น 2 tracks เท่ากัน จึงสูงอย่างละครึ่งแถวหลัก. Controls, outputs และ footer actions stretch เต็ม cell โดยไม่เหลือพื้นที่ว่างท้าย panel.
- Gunline Status ใช้ exact Unit + FP + Mission ของ side และสร้าง dynamic equal columns ตามจำนวน status records ในหนึ่งแถว (`4 guns = 4 columns`, `6 guns = 6 columns`). แต่ละ card คง label/status สองบรรทัดและความกว้างขั้นต่ำ 44px; overflow ภายในเท่านั้น. ระหว่างรอ correction evidence ให้แสดง `รอรับหลักฐานยิง` แบบ single-line/ellipsis ใน header โดยไม่เพิ่มแถวใน body; context ไม่ครบต้องคง empty state โดยไม่แสดงชื่อ field เชิงเทคนิค. CONTROL คง ADMIN/FDO actions และ MIRROR read-only. Footer `ONLINE / USERS / MET / NO MET` ถูกซ่อนเฉพาะ DUAL.
- Empty-state ของ Primary Computation, Gunline Status, Fire Mission Processing และ Safety-T ใช้ shared waiting surface และต้อง stretch เต็ม panel body ทั้ง HUB/DUAL; ห้ามหดตามความกว้างข้อความหรือคง yellow block ไว้ด้านซ้าย. ข้อความ wrap ภายใน full-width surface โดยไม่สร้าง overflow ที่ Desktop/Tablet/Mobile.

## FDC Firing Unit Assignment Surface

- `UNIT DETAIL > FDC > รายละเอียดสถานี` แยก direct Firing Unit ออกจาก inherited Firing Unit ใน Lower Level subtree. Leaf FDC ต้องมี direct unit อย่างน้อย 1 หน่วย; Higher FDC มี direct unit เป็นศูนย์ได้เมื่อ subtree มี effective unit. ห้ามเลือกหน่วยที่ assign ให้ FDC อื่น. รายการใช้ `Call Sign` กับชื่อหน่วย, ellipsis/title เมื่อยาว และ remove/select control สูงอย่างน้อย `44px` บน mobile/coarse pointer.
- Card 3 เป็น binding surface เดียวสำหรับ direct assignment: inline selector แสดงเฉพาะ unit ที่ยังไม่ถูก assign, เลือกแล้วบันทึกทันที; ปุ่มถอดต้องยืนยันและล้างเฉพาะ `fireStationId` binding โดยไม่ลบ Firing Unit. inherited unit สรุปด้วยไอคอน hierarchyและชี้ไปดู FDC ต้นทาง/รายละเอียดเต็มใน Card 4; ไม่ใช้ quick-add modal หรือปุ่มเพิ่มจากแถวรายการสถานี.
- FDC graph node แสดง effective Firing Unit ที่มุมขวาบนไม่เกิน 2 บรรทัด: หน่วยแรกเป็น `Call Sign · ชื่อหน่วย` พร้อมสัญลักษณ์ inherited เมื่อมาจาก Lower, หน่วยเพิ่มเติมใช้ `MORE (+N)` เปิด accessible modal ที่ scroll ภายใน. พื้นที่นี้ต้องไม่ทับ type, station identity หรือ Owner footer และ OUTLINE ใช้ presentation เดียวกัน.
- FDC station graph node ใช้ tactical-green surface ใน Night และ tonal-green surface ใน Day; ห้ามใช้ yellow full fill กับทุกระดับ. Hover/focus/selected ใช้ green tint/edge พร้อม `aria-pressed`, และข้อความ type/station/unit/owner ต้องอ่านได้โดยไม่ใช้ glow.
- แสดง `NO FIRING UNIT` เฉพาะ FDC ที่ไม่มี effective unit ทั้ง direct และ inherited โดยไม่สร้าง horizontal overflow; day/night ต้องคง contrast และใช้ Chakra Petch tokens เดิม.

## DUAL Mass Fire Footer

- Footer อยู่ใน surface เดียวกับ Firing Chart และมี primary action `ออกคำสั่งยิงพร้อมกัน 2 หน่วย` เต็มความกว้างโดยไม่มี status card หรือ readiness line แยก. เมื่อพร้อมใช้พื้น neon green กับตัวอักษรดำ; disabled reason คงอยู่ใน accessible label/title แต่ไม่เพิ่มข้อความบนจอ.
- `prefers-reduced-motion` ต้องหยุด pulse แต่คงสีและข้อความพร้อมใช้งาน. Issued state ใช้ Footer เดิมเป็นสองแถวโดยไม่สร้าง surface ซ้อน: แถวบนเปิด Firing Sheet กับยกเลิกทั้ง group และแถวล่างเป็น `FIRE` เต็มความกว้าง.
- แถวบนให้ `เปิด Firing Sheet รวม` เป็นพื้น neon green/ตัวอักษรดำ และ `ยกเลิกทั้งกลุ่ม` เป็นพื้น neon red/ตัวอักษรดำ แบ่ง `50% / 50%`; แถวล่าง `FIRE` ใช้ neon red/ตัวอักษรดำเมื่อพร้อมและ dark muted เมื่อ disabled. ทุก viewport คง gap 8px, focus-visible, loading/reason ผ่าน title/aria และ touch targetอย่างน้อย 44px.
- `ยกเลิกทั้งกลุ่ม` ต้องเปิด accessible destructive modal ก่อนลบ โดยระบุชัดว่า Firing Sheet `LEFT + RIGHT + HIGHER`, Record of Fire, FIRE history และหลักฐานยิงจะถูกลบถาวร. Modal desktop กว้างไม่เกิน `560px`, action สูงอย่างน้อย `48px`; ที่ `<=520px` detail/action stack หนึ่งคอลัมน์, focus เริ่มที่ `กลับ`, ปิดไม่ได้ระหว่าง request และแสดง error ภายใน modal โดยไม่พึ่ง toast อย่างเดียว.
- เมื่อ Mass Fire เป็น EOM ให้ทั้ง LEFT/RIGHT แสดง EOM จาก canonical row ของ Unit+FP ตนเองพร้อมกัน. Header action ใช้ข้อความ `ยกเลิก EOM ทั้งกลุ่ม`, มี confirmation ที่ระบุผลต่อ 2 หน่วย และซ่อน action จาก Lower FDO/COMPUTER ที่ไม่ใช่ Owner ของ Higher FDC; geometry/touch target ใช้กติกา Primary Computation เดิมทุก viewport.
- Mass Fire Order modal ใช้ surface เดียวและเรียง Fire Order elements `1-10` ตาม canonical order. LEFT/RIGHT อยู่ในแถวราบและคั่นด้วย divider; ห้ามใช้ member cards. ต่ำกว่า 768px ใช้ fullscreen safe-area, form reflow หนึ่งคอลัมน์ และ control สูงอย่างน้อย 44px โดยไม่มี page-level horizontal overflow.
- Element 2 ของ Mass Fire `ADJUST FIRE` ใช้ DDL รวมเพียงช่องเดียวสำหรับปืนของ LEFT/RIGHT; option ต้องระบุ Side + Unit + Gun User ชัดเจน, helper text wrap ได้ และสรุป CHG ของสองหน่วยเรียงสองคอลัมน์บน desktop/หนึ่งคอลัมน์ต่ำกว่า 768px โดยไม่เพิ่ม horizontal overflow.

## Mass Fire Firing Sheet Scroll Surface

- Body ต้องเติม blank tracks ให้ครบอย่างน้อย 13 แถวและให้ทุก track สูงเท่ากัน เพื่อไม่เกิดพื้นที่ดำโล่งหรือ row ยืดตามจำนวนข้อมูล; แถวเกิน 13 จึงใช้ internal scroll.
- Lower member action column ต้องรักษาความกว้างและตำแหน่งเดิมแม้ปุ่มยัง disabled; แสดงเหตุผลที่อ่านได้และบน mobile ใช้ dock/touch target อย่างน้อย 44px โดยไม่ทำให้ grid เปลี่ยนความกว้างเมื่อพร้อมส่ง.
- เปลี่ยน layout เฉพาะ Firing Sheet ที่มี `fireOrder.massFire.groupId`; Normal Firing Sheet ต้องคง geometry เดิม.
- Cell 1–143 รวม record header Cell 128–143 อยู่ใน fixed grid ด้านบน, record body เริ่ม Cell 144 เป็น scroll owner แนวตั้งภายใน, footer Cell 352–361 ตรึงด้านล่าง.
- Record row ใช้คอลัมน์ A–U และ action column เดิม; ปุ่มส่งหลักฐานต้องอยู่กึ่งกลางแถวเดียวกับ round. Mobile/coarse pointer ใช้ action dock 44px ตามกฎเดิม.
- 13 แถวแรกใช้หมายเลข Cell canonical. แถวที่เกินพื้นที่ใช้ badge `R14+` และ internal scroll เท่านั้น ห้ามเพิ่ม page-level horizontal overflow.
- Socket refresh ต้องอัปเดต rows โดยไม่ปิด modal, reset sheet selection หรือบังคับ scroll กลับด้านบน.
- Mass Fire modal header มีแท็บ `LEFT / RIGHT / HIGHER` เป็น horizontal internal scroll เมื่อพื้นที่แคบ; ทุกแท็บสูงอย่างน้อย 44px, active ใช้ทั้งข้อความ/เส้นขอบ/สี และ socket refresh ต้องรักษาแท็บเดิมถ้ายังมีอยู่. Higher read-only เสมอ ส่วน action column ของ Lower แสดงตาม dispatch permission.

## Normal Firing Sheet Execution Tabs

- เมื่อ Normal Firing Sheet มี Fire Order execution ให้แสดง `Target #N` selector ใน modal header แม้มีเพียง `#1`; หลาย execution เรียงต่อในแถบเดียวกัน. จอกว้างอยู่บรรทัดเดียวกับ header actions; จอแคบใช้ internal horizontal scroll โดยไม่ผลักปุ่มปิดหรือสร้าง page-level overflow.
- `#N` เป็นข้อความสีตัด ไม่มี badge/กรอบภายใน; tab control ภายนอกยังต้องมี focus-visible และ touch target อย่างน้อย `44px`.
- Realtime refresh ต้องรักษา tab/scroll ของ execution ที่เลือก และ Gunline sidebar ต้องรักษา selected command record ด้วยกติกาเดียวกัน.

## Cell 110 Observer Message Surface

- Composer/confirm ใช้ single surface และ body เป็น scroll owner. Desktop กว้างไม่เกินประมาณ 820px/สูงไม่เกิน 88dvh; ต่ำกว่า 768px ใช้ 100vw × 100dvh พร้อม safe-area.
- Form เป็น label/control สองคอลัมน์บน desktop และหนึ่งคอลัมน์บน mobile. Input, select, stepper และ footer actions มี touch targetอย่างน้อย 44px โดยไม่มี page-level horizontal overflow.
- Cell 110 icon อยู่ใน worksheet geometry เดิม ไม่เพิ่มคอลัมน์หรือเปลี่ยน A–U mapping; state ใช้สีร่วมกับ icon/title ไม่ใช้สีอย่างเดียว.

## ADMIN Clear Targets Surface

- ปุ่ม destructive `เคลียเป้าหมาย` อยู่ถัดจาก `+CFF`; desktop HUB แสดง icon+label แบบ compact, DUAL แสดง icon-only พร้อม `aria-label/title` เพื่อไม่เบียด header. ต่ำกว่า `768px` control ต้องมี touch target อย่างน้อย `44×44px`.
- Confirmation modal ใช้ centered bounded surface บน desktop และ fullscreen `100vw × 100dvh` พร้อม safe-area บน mobile. Body เป็น scroll owner, actions ไม่บัง input และไม่มี page-level horizontal overflow.
- ใช้ semantic neon red สำหรับ warning/confirm แยกจาก primary neon green, แสดงสรุปจำนวนที่จะลบและข้อมูลที่คงไว้, บังคับพิมพ์ชื่อ Scenario ตรงกัน. Focus-visible, Escape/focus return และ reduced-motion ต้องใช้ behavior ของ shared Modal.
- หลัง realtime `targets:cleared` ห้าม remount/reset DUAL/HUB shell; ล้างเฉพาะ target-owned selection และคง Unit/FP/FDC/panel state เดิม.

## Platoon Split Modal

- Modal แยกหมวดเป็น single surface สองส่วน `มว.1 / มว.2` บน desktop และ stack เป็นหนึ่งคอลัมน์ต่ำกว่า `768px`; mobile ใช้ `100vw × 100dvh`, safe-area และ body/modal scroll owner โดยไม่มี page-level horizontal overflow.
- Owner ของแต่ละ FDC เลือกแบบ multi-select แยกกัน, touch target อย่างน้อย `44px`, ใช้ label/role ร่วมกับ checkbox และมี loading/error/disabled text โดยไม่พึ่งสี. Day/Night ต้องอ่านได้และใช้ Chakra Petch tokens เดิม.

## Observer Firing Chart On iPad

- Observer `MAP` และ `SYNC` ต้องอยู่ใน action group เดียวกัน. iPad landscape แสดงร่วม header ได้; iPad portrait และจอไม่เกิน `820px` ย้าย action group เป็นแถวเต็มความกว้างโดยไม่บีบข้อมูลผู้ตรวจการณ์หรือสร้าง horizontal overflow.
- Firing Chart viewer/picker ใช้ modal สูงไม่เกิน viewport, chart เป็น flex/overflow owner, footer พิกัดคงมองเห็น และทุก action มี touch target อย่างน้อย `44px`. Picker footer เรียง `Easting | Northing | ใช้พิกัดนี้` บน iPad และ reflow เป็นสองแถวบน mobile แคบ.
- ภายใน chart เท่านั้นให้ lock browser touch gesture แล้วใช้ drag pan กับ two-finger pinch zoom; controls `− / reset / +` ต้องมองเห็นเสมอ, touch target อย่างน้อย `44px` และแสดงระดับ `50–600%`. การลากห้าม trigger การเลือกพิกัด และ keyboard ต้องเลื่อน/ย่อขยายได้โดยไม่บังคับใช้ gesture.
- Layer Drawer ของ Observer Firing Chart dock ทางซ้ายกว้าง `236–280px` บน desktop/iPad และเป็น scroll owner แยกจาก chart; ทุก row และ action สูงอย่างน้อย `44px`, มี text/icon/focus-visible สำหรับสถานะซ่อน/แสดงและห้ามพึ่งสีอย่างเดียว. จอไม่เกิน `720px` ให้ Drawer เป็น overlay ด้านซ้ายกว้างไม่เกิน `82vw` แทนการบีบ chart และต้องปิดกลับไป pan/เลือกพิกัดได้โดยไม่มี page-level overflow.
- Observer CFF บน iPad ใช้ความกว้างไม่เกิน `96vw`, สูง `94dvh`, body เป็น internal scroll owner และ footer ส่งคำขอยิงคงอยู่. Transmission header กับปุ่มเลือกแผนที่อยู่บรรทัดเดียวเมื่อกว้างพอและ stack ต่ำกว่า `721px`.
