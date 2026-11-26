---
tags: [agentic, mirror, alert, realtime, observer]
---

# Alert and Notification Rule (Mirror)

> **Root source-of-truth:** `alert.md` — page นี้เป็น wiki mirror สำหรับ cross-link

## Alert Classes

- **Persistent acknowledgement:** persist alert/acknowledgement ต่อบัญชี, เรียงเก่าไปใหม่, ไม่ auto-dismiss และกลับมาหลัง refresh/reconnect จนกว่าจะรับทราบ. กด panel/backdrop หรือ Enter/Space/Escape ได้โดย interaction ต้องไม่ทะลุไปด้านหลัง. ใช้ optimistic fade 150 ms และคืน alert เข้าคิวพร้อม error เมื่อ ACK ล้มเหลว.
- **Ephemeral operational flash:** ใช้กับ signal ที่มี canonical state รองรับ, ไม่ persist, หายเองได้และไม่ block control.
- HUB/DUAL รวม CFF/Observer/Fire Order/หลักฐาน/READY/HOLD/FIRE ใน persistent Command Alert Deck; Gun ใช้ persistent Fire Order/หลักฐาน/EOM/ยกเลิก EOM/Active FP stack. HUB/DUAL ห้าม FIRE flash ซ้ำ ส่วน Classic/XO flash ที่ไม่อยู่ใน deck ยังคง ephemeral. Gun คง flash หลักฐานเขียว 10 ครั้งสำหรับ target ปัจจุบันและเหลือง 1 ครั้งสำหรับ target อื่น.

## Observer FIRE-confirmed

- Gun หรือ FDO/ADMIN สร้างหนึ่ง persistent alert หลัง canonical `MissionFireEvent` สำเร็จ; กรณีหลายกระบอกต้องครบ eligible group ก่อน ไม่แจ้งซ้ำรายกระบอก.
- Recipient ต้อง match active `Scenario + Observer` mapping ของ CFF เท่านั้น.
- ข้อความหลัก `นัดที่ XX ยิงไปแล้ว` พร้อม Target/CFF เป็นข้อมูลรอง และเรียงคิวเก่าไปใหม่.
- Socket เป็น fast path; pending API reconcile เมื่อ reconnect/กลับเข้า foreground. รับทราบหนึ่ง device ต้อง sync ไป device อื่นของบัญชีเดียวกัน.
- Persistent alert API ต้องอนุญาต pending read และ acknowledgement write แก่ role ผู้รับโดยตรง ขณะที่ method/route อื่นยัง fail-closed.
- `mission:fire-confirmed` ใช้ refresh state เท่านั้น ห้ามสร้าง toast ซ้ำ และไม่ backfill FIRE เก่าก่อน migration.

## UI and Reliability

- Operational alert ทุก surface แสดงเนื้อหาหลักเพียง 4 บรรทัดตามลำดับ: `ชื่อเหตุการณ์และเลขนัด`, `หมายเลขเป้าหมาย`, `ถึง Call sign - นามหน่วย`, `จาก Call sign - นามหน่วย`; English kicker และ `1 / N` คงเป็น header metadata ได้ และ ACK error แสดงเพิ่มชั่วคราวได้.
- FDC Chain of Command alert ต้องมี badge ในหัว card พร้อม icon: `ปฏิบัติ` ใช้ขอบทึบสำหรับสถานีปลายทาง และ `เฝ้าฟัง` ใช้ขอบเส้นประสำหรับสถานีที่รับทราบตามสาย. Badge ห้ามเพิ่มเป็นบรรทัดที่ห้าของเนื้อหา.
- ตัด detail เดิม, Scenario/FDC context และ gun-status block ออกจาก alert. ห้าม fallback party เป็น technical ID, username หรือ display name; field ที่ขาดใช้ `ไม่ระบุ`.
- `CORRECTION_SAVED` ใช้ชื่อ `ผู้ตรวจการณ์ส่งผลการแก้นัดที่ X`; typography hierarchy ให้ Target เด่นสุด, `จาก` ใช้สีประจำ alert พร้อมขนาด/น้ำหนักเด่นกว่า และ `ถึง` ใช้ขาวโทนกลางเป็นข้อความรอง (Day mode ใช้ neutral dark). Mapping คือ CFF/Observer → ถึง Fire Station / จาก Observer, Fire Order/หลักฐาน/EOM → ถึง Firing Unit / จาก Fire Station, Active FP → ถึง Firing Unit / จาก direct `FiringUnit.fireStationId` ก่อน และ fallback ไป FDC ของ actor เฉพาะเมื่อมี assignment เดียวที่ยืนยันได้ มิฉะนั้นเป็น `ไม่ระบุ`, READY/HOLD/FIRE ระดับหน่วย → ถึง Fire Station / จาก Firing Unit, READY/HOLD ระดับ group → ถึง Higher Fire Station / จาก `Higher call sign - massFireUnitName` และ FIRE-confirmed → ถึง Observer / จาก Firing Unit.
- HUB persistent card ใช้ portal, focus trap, alertdialog semantics, safe-area, 375px และ reduced-motion ตาม [[responsive-web|Responsive Web Rule]]. DUAL ใช้ contained alert semantics และ pointer blocking เฉพาะ side โดยไม่มี global focus trap.
- FDC-facing alert ส่งให้สถานีปลายทาง, ancestor ทุกระดับ และ subtree ทั้งหมดของปลายทางเท่านั้น; ห้ามเข้ากิ่งพี่น้อง. ADMIN/COMMANDER ยังคง global และ HCO global เฉพาะ operational alert เดิม. การเพิ่ม/ถอด Owner หรือเปลี่ยน station hierarchy ต้อง refresh pending queue.
- FIRE-confirmed ใช้ red command surface; CFF/Observer-to-FDO ใช้ green command surface. สีต้องมี text/icon/border ประกอบ.
- Persist alert ใน transaction เดียวกับ canonical write; emit หลัง commit. Socket delivery failure ห้ามย้อน canonical FIRE.
- FIRE จาก Gun ต้อง commit/rollback `GunlineCommand.FIRED`, `MissionFireEvent` และ `ObserverFireAlert` ใน transaction เดียวกัน; ห้ามคง command เป็น FIRED หาก canonical event หรือ alert สร้างไม่สำเร็จ เพราะ FDO จะไม่เห็นนัดนั้นและ Gun จะลองใหม่ไม่ได้.

## FDC Chain of Command Delivery

- CFF, Observer action, Fire Order, หลักฐาน และ FIRE ใช้สถานีปลายทางเป็น `ปฏิบัติ`; ancestor และ subtree ของปลายทางเป็น `เฝ้าฟัง`. Alert เข้าที่แม่จึงลงทุกสาย แต่ alert เข้าที่ลูกขึ้นเฉพาะ ancestor chain และไม่เข้ากิ่ง sibling.
- Gunline READY/HOLD ใช้ policy เฉพาะ: Mass Fire unit card ส่ง exact ไป Direct FDC ของหน่วย, group card ส่งจาก Higher FDC ขึ้น ancestor เท่านั้น; ภารกิจหน่วยเดียวส่งจาก Destination FDC ขึ้น ancestor เท่านั้น. ห้ามกระจาย READY/HOLD ลง subtree หรือกิ่ง sibling.
- Owner ทุกคนในสถานีใช้ acknowledgement ระดับสถานีร่วมกัน. COMPUTER รับทราบได้เฉพาะสถานีตน; FDO รับทราบแทนสถานีอื่นได้เมื่อทั้งสองสถานีอยู่ใน recipient set เดียวกัน พร้อมเก็บผู้กด/สถานีผู้กด/mode/revision ใน audit.
- DUAL แสดง delivery ของสถานีผู้ล็อกอินใน deck กลางก่อน. หลังรับทราบแล้วจึงแสดง proxy card ใน panel ของสถานีที่เลือกและมีสิทธิ์; sibling ที่ไม่อยู่ใน recipient set ไม่แสดง.
- FIRE flash แบบชั่วคราวยังหายเองใน 5 วินาทีและไม่ต้อง acknowledgement แต่ใช้ badge/ขอบตาม delivery mode.

## ดูเพิ่มเติม / See Also

- [[fire-mission-processing|Fire Mission Processing Rule]]
- [[responsive-web|Responsive Web Rule]]
- [[fontset|FDC Font Set]]

## HUB / DUAL Command Alert Deck

- รวม CFF, Observer action, Fire Order, หลักฐาน, READY, HOLD และ FIRE ในคิวเดียว เรียงเก่าสุดก่อน แสดง card ซ้อน 3 ชั้นพร้อม `+N ALERTS`; กด card หน้า หรือพื้นที่ backdrop/overlay ตรงไหนก็รับทราบรายการหน้าและ optimistic fade 150 ms โดยไม่ click-through และยังไม่มี auto-dismiss.
- HUB อยู่กลาง viewport มี background fade/blur และ block workspace. card หน้าทุกชนิดใช้ `720 × 270px`; mobile กว้างตาม viewport และสูง `250px` พร้อม internal scroll. FDC-facing alert route ตาม Chain of Command ข้างต้น.
- DUAL ใช้ deck เดียวกันภายใน LEFT/RIGHT เท่านั้น โดย card หน้าเต็มความกว้างใน gutter `12px` และสูงไม่เกิน `260px` เท่ากันทุกชนิด; ไม่ล้ำ Chart/อีกฝั่งและ block pointer เฉพาะ side. Alert ทั่วไปใช้ center-first และ eligible proxy panel ตาม Chain of Command; Gunline `scope=UNIT` ต้องอยู่ panel exact Unit+FP เสมอ ส่วน `scope=GROUP` ต้องอยู่ deck กลางเสมอ. ถ้าสอง side เลือก context เดียวกันให้ side ที่ focus รับเพียงฝั่งเดียว.
- READY/HOLD ของ FDO เป็น state card ต่อ `Mission + Unit + FP + Shot`: eligible gun ใด HOLD ให้ HOLD ทันที, ทุก eligible gun READY/FIRED จึง READY, นอกนั้นเป็น PENDING และถอน card. DUAL แสดง unit card ใน panel exact Lower FDC; Higher/พื้นที่กลางแสดง group card ใบเดียวเมื่อทุก member READY หรือทันทีเมื่อ member ใด HOLD. Unit/group ACK แยกกัน.
- Higher Group FIRE สร้าง FIRE event/alert exact แยกสมาชิกทั้งสองหลัง atomic transaction commit แล้วเท่านั้น โดย reuse routing ของแต่ละ Unit+FP ไป Gun/FDC/Observer; ห้าม emit partial และ idempotent retry ห้ามสร้าง alert ซ้ำ.
- FIRE คงเป็น card แยกต่อ `Mission + Unit + FP + Shot + Phase`; revision ใหม่ต้อง reopen หลัง acknowledgement เก่า. Staff card ไม่แสดง gun-status block, HUB/DUAL ไม่ render FIRE flash ซ้ำ และ Gun User alert/interaction ไม่เปลี่ยน.
- Alert ทุกชนิดแสดง `ถึง/จาก Call sign - นามหน่วย` ตาม mapping กลาง. ห้าม fallback เป็น ID/username/display name; legacy payload hydrate จาก relation/snapshot โดยไม่เพิ่ม schema.
- สีต้องมี icon/text/border ประกอบ: incoming เขียวนีออน, dispatch ฟ้า, READY เขียวอ่อน, HOLD ส้ม, FIRE แดง. Pending API กู้คิวหลัง refresh/reconnect; Classic/Observer ไม่เปลี่ยน.
- หน้า Gun สร้าง persistent alert ทุก issue/re-issue Fire Order, dispatch/re-dispatch หลักฐาน, EOM, ยกเลิก EOM และ set/change/clear Active FP; route exact `Scenario + Unit + Gun Number + Active FP`, เรียงเก่าสุดก่อน และเฉพาะ card หน้าเท่านั้นที่รับ interaction. ห้ามรับ event ของ mapping/FP อื่น. สำหรับ Mass Fire การสร้าง/ยกเลิก EOM ต้องสร้าง alert แยกตาม exact context ของ member ทั้ง 2 หน่วยใน transaction เดียวกับ lifecycle write.
- Gun ใช้ global Command Alert เดียวกับ FDO/Observer: backdrop สีดำ block ทั้ง viewport, card กลาง `720 × 270px` บน desktop/สูง `250px` บน mobile, safe-area, ซ้อนสูงสุด 3 ชั้นและ `+N ALERTS`. แตะ card/backdrop หรือกด Enter/Space/Escape เพื่อ ACK พร้อม focus trap, body scroll lock, fade `150 ms` และ restore พร้อม error เมื่อ ACK ล้มเหลว.
- ห้ามสร้าง alert จาก polling, manual SYNC, chart/entity refresh, raw Firing Sheet หรือ READY/FIRE ของตนเอง. Target List `NEW`/unread คงแยกจาก acknowledgement; target ปัจจุบัน flash เขียวและสลับนัดล่าสุด ส่วน target อื่น flash เหลืองและไม่สลับ โดย command alert ต้องอยู่เหนือ flash ขณะ pending.
- EOM ใช้แดงและ kicker `END OF MISSION`; Fire Order/หลักฐาน/ยกเลิก EOM/Active FP ใช้ฟ้า โดยยกเลิก EOM ใช้ `END OF MISSION CANCELLED` และ Active FP ใช้ `FIRING POINT UPDATE` พร้อม primary `FP <ชื่อ>`. Persist ใน transaction เดียวกับ canonical write, emit หลัง commit, socket เป็น fast path และ pending API กู้คิวหลัง refresh/reconnect โดยไม่ backfill เหตุการณ์เก่า.

## Authentication Session Replacement

- Login conflict ไม่ใช่ operational alert และห้ามเข้าคิว Scenario. แสดงเป็น blocking confirmation modal บนเครื่องใหม่ก่อน revoke session เดิม.
- หลังยืนยัน backend ต้อง revoke ก่อนสร้าง session ใหม่ แล้ว emit `auth:session-replaced` ตรง user room เพื่อให้เครื่องเดิมล้าง token, disconnect socket และกลับหน้า Login พร้อมข้อความสั้น.
- ห้าม auto-confirm, auto-dismiss หรือเปิดเผย token/IP/user-agent เต็มในข้อความ conflict.

## Exact-context Staff Alert Routing (2026-11-26)

- Fire Order, evidence และ FIRE staff alert เป็น `scope=UNIT` พร้อม exact Mission+Unit+FP; DUAL route ด้วย Unit+FP ก่อน delivery station.
- Unit alert ใช้ Unit FDC เป็น action station และส่ง UPWARD; WATCH/ACK ไม่เพิ่ม authorization. Group summary คง `scope=GROUP` ที่ Higher FDC และ member events แยก context.
- Persist ใน transaction เดียวกับ canonical write, emit หลัง commit และ deduplicate source+revision โดยไม่ fallback ข้าม panel.
