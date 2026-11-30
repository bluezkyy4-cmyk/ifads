---
tags: [agentic, mirror, alert, realtime, observer]
---

# Alert and Notification Rule (Mirror)

> **Root source-of-truth:** `alert.md` — page นี้เป็น wiki mirror สำหรับ cross-link

## Canonical Alert Routing — Mandatory Review

- ก่อนแก้ Alert ต้องอ่าน section นี้และ Flow Integrity Contract ใน [[fire-mission-processing|Fire Mission Processing Rule]]. CFF ใหม่ที่ยังไม่มี execution context ใช้ Destination FDC; เมื่อมี canonical `Mission + Firing Unit + Firing Point` แล้ว operational event ต้องใช้ context ที่ mutation ตรวจสอบจริงและ route ไป direct `FiringUnit.fireStationId`.
- ห้ามย้อนใช้ Destination FDC ตอนรับ CFF, current selector ที่ไม่ได้ persist, ผู้สร้าง FP หรือ context เก่าเมื่อ event มี execution context. ภารกิจเดียวส่งให้หน่วย/พื้นที่ใดดำเนินการก็ได้ และ recipient ต้องตาม exact context ของ event นั้น.
- DUAL วาง CFF/Observer ตาม delivery จริงทั้ง MIRROR/CONTROL: direct `ACTION` ที่ delivery station เท่ากับ canonical action stationและไม่ใช่ proxy ต้องเป็น full-page blocking alert โดยไม่ขึ้นกับ LEFT/RIGHT selector. `WATCH`/proxy ไม่ขึ้นทั้งหน้า; ถ้า delivery station เปิดอยู่ใน LEFT/RIGHT ให้ใช้ panel ของสถานีผู้รับนั้น และ fallback ไป canonical action context เฉพาะเมื่อ delivery station ไม่ได้เปิด. Full-page owner ACTION suppress sourceเดียวกันใน sideจน ACK. พื้นที่กลางใช้ canonical group scope เช่น Mass Fire group summary.

## Alert Classes

- **Persistent acknowledgement:** persist alert/acknowledgement ต่อบัญชี, เรียงเก่าไปใหม่, ไม่ auto-dismiss และกลับมาหลัง refresh/reconnect จนกว่าจะรับทราบ. กด panel/backdrop หรือ Enter/Space/Escape ได้โดย interaction ต้องไม่ทะลุไปด้านหลัง. ใช้ optimistic fade 150 ms และคืน alert เข้าคิวพร้อม error เมื่อ ACK ล้มเหลว.
- **Ephemeral operational flash:** ใช้กับ signal ที่มี canonical state รองรับ, ไม่ persist, หายเองได้และไม่ block control.
- HUB/DUAL รวม CFF/Observer/Fire Order/หลักฐาน/READY/HOLD/FIRE ใน persistent Command Alert Deck; Gun ใช้ persistent Fire Order/หลักฐาน/EOM/ยกเลิก EOM/Active FP stack. HUB/DUAL ห้าม FIRE flash ซ้ำ ส่วน Classic/XO flash ที่ไม่อยู่ใน deck ยังคง ephemeral. Gun คง flash หลักฐานเขียว 10 ครั้งสำหรับ target ปัจจุบันและเหลืองนีออน 1 ครั้งสำหรับ target อื่น.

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
- HUB persistent card ใช้ portal, focus trap, alertdialog semantics, safe-area, 375px และ reduced-motion ตาม [[responsive-web|Responsive Web Rule]]. DUAL direct owner ACTION ใช้ global portal/focus trap แบบเดียวกัน; WATCH/proxy/unit-context ใช้ contained alert semantics และ pointer blocking เฉพาะ sideโดยไม่มี global focus trap.
- CFF ก่อนมี execution context ใช้ Destination FDC. Observer event หลังมี context ของภารกิจปกติใช้ Direct FDC ของ exact Unit+FP; Mass Fire ใช้ persisted `massFire.higherFireStationId` เป็น ACTION เพราะเป็น FDC ผู้ควบคุมภารกิจ แล้วกระจาย WATCH ตาม chain ไป ancestor/subtree. Staff Fire Order/หลักฐานเป็นข้อยกเว้นที่ส่ง `EXACT` เฉพาะ Direct FDC ของ Unit. ผล FIRE ที่เกิดขึ้นแล้วใช้ Direct FDC ของ exact Firing Unit เป็น routing context แต่ FDC ทุกระดับรับแบบ `WATCH/รับทราบ` เท่านั้น ห้ามสร้าง `ACTION/รับปฏิบัติ`. ADMIN/COMMANDER ยังคง global เฉพาะ policy ที่ไม่ใช่ EXACT และ HCO global เฉพาะ operational alert เดิม. การเพิ่ม/ถอด Owner หรือเปลี่ยน station hierarchy ต้อง refresh pending queue.
- FIRE-confirmed ใช้ red command surface; CFF/Observer-to-FDO ใช้ green command surface. สีต้องมี text/icon/border ประกอบ.
- Persist alert ใน transaction เดียวกับ canonical write; emit หลัง commit. Socket delivery failure ห้ามย้อน canonical FIRE.
- FIRE จาก Gun ต้อง commit/rollback `GunlineCommand.FIRED`, `MissionFireEvent` และ `ObserverFireAlert` ใน transaction เดียวกัน; ห้ามคง command เป็น FIRED หาก canonical event หรือ alert สร้างไม่สำเร็จ เพราะ FDO จะไม่เห็นนัดนั้นและ Gun จะลองใหม่ไม่ได้.

## FDC Chain of Command Delivery

- CFF และ Observer action ใช้สถานีปลายทางเป็น `ปฏิบัติ`; ancestor และ subtree ของปลายทางเป็น `เฝ้าฟัง`. Alert เข้าที่แม่จึงลงทุกสาย แต่ alert เข้าที่ลูกขึ้นเฉพาะ ancestor chain และไม่เข้ากิ่ง sibling. Staff Fire Order/หลักฐานส่ง `EXACT` เฉพาะ Direct FDC ของ Unit และไม่สร้าง delivery ให้ Higher/sibling/กิ่งอื่น. Staff FIRE เป็น acknowledgement-only: ทุก FDC delivery เป็น `เฝ้าฟัง`, ไม่สร้าง Lower ACTION proxy และใช้ acknowledgement ต่อบัญชี.
- Gunline READY/HOLD ใช้ policy เฉพาะ: Mass Fire unit card ส่ง exact ไป Direct FDC ของหน่วย, group card ส่งจาก Higher FDC ขึ้น ancestor เท่านั้น; ภารกิจหน่วยเดียวส่งจาก Destination FDC ขึ้น ancestor เท่านั้น. ห้ามกระจาย READY/HOLD ลง subtree หรือกิ่ง sibling.
- Owner ทุกคนในสถานีใช้ acknowledgement ระดับสถานีร่วมกัน. COMPUTER รับทราบได้เฉพาะสถานีตน; FDO รับทราบแทนสถานีอื่นได้เมื่อทั้งสองสถานีอยู่ใน recipient set เดียวกัน พร้อมเก็บผู้กด/สถานีผู้กด/mode/revision ใน audit. Staff FIRE เป็นข้อยกเว้นและใช้ personal acknowledgement; หนึ่งบัญชีรับหนึ่ง delivery ต่อ exact FIRE event แม้ถือหลาย FDC.
- DUAL แสดง direct owner ACTION เป็น full-page blocking alert ทั้งหน้า; WATCH/proxy ไม่ขึ้นทั้งหน้าและแสดงใน panel ของ delivery station เมื่อ panel นั้นเปิดอยู่ โดย fallback ไป canonical action context เมื่อ delivery station ไม่ได้เปิด. ขณะ owner ACTION ยัง pending ต้อง suppress sourceเดียวกันใน side; sibling ที่ไม่อยู่ใน recipient set ไม่แสดง.
- FIRE flash แบบชั่วคราวยังหายเองใน 5 วินาทีและไม่ต้อง acknowledgement; ฝั่ง FDC ใช้ `WATCH/เฝ้าฟัง` เท่านั้นและ emit ไม่เกินหนึ่งครั้งต่อบัญชีต่อ exact FIRE event. Gun/XO/Observer mapped recipient เดิมไม่เปลี่ยน.

## ดูเพิ่มเติม / See Also

- [[fire-mission-processing|Fire Mission Processing Rule]]
- [[responsive-web|Responsive Web Rule]]
- [[fontset|FDC Font Set]]

## HUB / DUAL Command Alert Deck

- รวม CFF, Observer action, Fire Order, หลักฐาน, READY, HOLD และ FIRE ในคิวเดียว เรียงเก่าสุดก่อน แสดง card ซ้อน 3 ชั้นพร้อม `+N ALERTS`; กด card หน้า หรือพื้นที่ backdrop/overlay ตรงไหนก็รับทราบรายการหน้าและ optimistic fade 150 ms โดยไม่ click-through และยังไม่มี auto-dismiss. การเปิด/ACK alert ห้าม remount workspace หรือเปลี่ยน selection, tab, mode และ scroll state ของหน้าหลัก.
- HUB อยู่กลาง viewport มี background fade/blur และ block workspace. card หน้าทุกชนิดใช้ `720 × 270px`; mobile กว้างตาม viewport และสูง `250px` พร้อม internal scroll. FDC-facing alert route ตาม Chain of Command และข้อยกเว้น EXACT ข้างต้น.
- DUAL side deck อยู่ภายใน LEFT/RIGHT โดย card หน้าเต็มความกว้างใน gutter `12px` และสูงไม่เกิน `260px`; ไม่ล้ำ Chart/อีกฝั่งและ block pointer เฉพาะ side. CFF/Observer direct owner ACTION ใช้ global full-page deck ที่ portal เหนือ DUAL ทั้งหมด ส่วน WATCH/proxy ใช้ side deck ของ delivery station ที่เปิดอยู่และ fallback ไป canonical action context เมื่อจำเป็น. Gunline `scope=UNIT` อยู่ panel exact Unit+FP และ `scope=GROUP` ที่ backend authorize อยู่พื้นที่กลางแม้ LEFT/RIGHT เลือก Lower. ใช้ workspace state ที่ persist ไว้เหมือนกันทั้ง MIRROR/CONTROL และห้าม reset เมื่อเปิด/ACK; context ซ้ำให้ side ที่ focus รับเพียงฝั่งเดียว.
- READY/HOLD ของ FDO เป็น state card ต่อ `Mission + Unit + FP + Shot`: eligible gun ใด HOLD ให้ HOLD ทันที, ทุก eligible gun READY/FIRED จึง READY, นอกนั้นเป็น PENDING และถอน card. DUAL แสดง unit card ใน panel exact Lower FDC; Higher/พื้นที่กลางแสดง group card ใบเดียวเมื่อทุก member READY หรือทันทีเมื่อ member ใด HOLD. Unit/group ACK แยกกัน.
- Higher Group FIRE สร้าง FIRE event/alert exact แยกสมาชิกทั้งสองหลัง atomic transaction commit แล้วเท่านั้น โดย reuse routing ของแต่ละ Unit+FP ไป Gun/FDC/Observer; ห้าม emit partial และ idempotent retry ห้ามสร้าง alert ซ้ำ.
- FIRE คงเป็น card แยกต่อ `Mission + Unit + FP + Shot + Phase`; revision ใหม่ต้อง reopen หลัง acknowledgement เก่า. Staff card เป็น `WATCH/รับทราบ` เพียงชนิดเดียว, deduplicate ต่อบัญชี, ไม่สร้าง DUAL Lower ACTION proxy และไม่แสดง gun-status block. HUB/DUAL ไม่ render FIRE flash ซ้ำ และ Gun User alert/interaction ไม่เปลี่ยน.
- Alert ทุกชนิดแสดง `ถึง/จาก Call sign - นามหน่วย` ตาม mapping กลาง. ห้าม fallback เป็น ID/username/display name; legacy payload hydrate จาก relation/snapshot โดยไม่เพิ่ม schema.
- สีต้องมี icon/text/border ประกอบ: incoming เขียวนีออน, dispatch ฟ้า, READY เขียวอ่อน, HOLD เหลืองนีออน, FIRE แดง. Pending API กู้คิวหลัง refresh/reconnect; Classic/Observer ไม่เปลี่ยน.
- หน้า Gun สร้าง persistent alert ทุก issue/re-issue Fire Order, dispatch/re-dispatch หลักฐาน, EOM, ยกเลิก EOM และ set/change/clear Active FP; route exact `Scenario + Unit + Gun Number + Active FP`, เรียงเก่าสุดก่อน และเฉพาะ card หน้าเท่านั้นที่รับ interaction. ห้ามรับ event ของ mapping/FP อื่น. สำหรับ Mass Fire การสร้าง/ยกเลิก EOM ต้องสร้าง alert แยกตาม exact context ของ member ทั้ง 2 หน่วยใน transaction เดียวกับ lifecycle write.
- Gun ใช้ global Command Alert เดียวกับ FDO/Observer: backdrop สีดำ block ทั้ง viewport, card กลาง `720 × 270px` บน desktop/สูง `250px` บน mobile, safe-area, ซ้อนสูงสุด 3 ชั้นและ `+N ALERTS`. แตะ card/backdrop หรือกด Enter/Space/Escape เพื่อ ACK พร้อม focus trap, body scroll lock, fade `150 ms` และ restore พร้อม error เมื่อ ACK ล้มเหลว.
- ห้ามสร้าง alert จาก polling, manual SYNC, chart/entity refresh, raw Firing Sheet หรือ READY/FIRE ของตนเอง. Target List `NEW`/unread คงแยกจาก acknowledgement; target ปัจจุบัน flash เขียวและสลับนัดล่าสุด ส่วน target อื่น flash เหลืองนีออนและไม่สลับ โดย command alert ต้องอยู่เหนือ flash ขณะ pending.
- EOM ใช้แดงและ kicker `END OF MISSION`; Fire Order/หลักฐาน/ยกเลิก EOM/Active FP ใช้ฟ้า โดยยกเลิก EOM ใช้ `END OF MISSION CANCELLED` และ Active FP ใช้ `FIRING POINT UPDATE` พร้อม primary `FP <ชื่อ>`. Persist ใน transaction เดียวกับ canonical write, emit หลัง commit, socket เป็น fast path และ pending API กู้คิวหลัง refresh/reconnect โดยไม่ backfill เหตุการณ์เก่า.

## Authentication Session Replacement

- Login conflict ไม่ใช่ operational alert และห้ามเข้าคิว Scenario. แสดงเป็น blocking confirmation modal บนเครื่องใหม่ก่อน revoke session เดิม.
- หลังยืนยัน backend ต้อง revoke ก่อนสร้าง session ใหม่ แล้ว emit `auth:session-replaced` ตรง user room เพื่อให้เครื่องเดิมล้าง token, disconnect socket และกลับหน้า Login พร้อมข้อความสั้น.
- ห้าม auto-confirm, auto-dismiss หรือเปิดเผย token/IP/user-agent เต็มในข้อความ conflict.

## Exact-context Staff Alert Routing (2026-11-26)

- Fire Order, evidence และ FIRE staff alert เป็น `scope=UNIT` พร้อม exact Mission+Unit+FP; DUAL route ด้วย Unit+FP ก่อน delivery station ในทั้ง MIRROR/CONTROL. FIRE เป็น acknowledgement-only `WATCH`, ไม่รับ requested Lower เป็น ACTION proxy และปิดด้วย personal acknowledgement.
- Fire Order/evidence ใช้ Direct FDC ของ Unit เป็น action station และส่ง `EXACT` เฉพาะ Lower ผู้รับ; Higher เปิด exact Lower ใน DUAL ได้ผ่าน panel proxy แต่ Higher/sibling/กิ่งอื่นไม่รับ delivery. WATCH/ACK ไม่เพิ่ม authorization. Group summary คง `scope=GROUP` ที่ Higher FDC และ member events แยก context.
- Persist ใน transaction เดียวกับ canonical write, emit หลัง commit และ deduplicate source+revision โดยไม่ fallback ข้าม panel.

## Execution-aware Alert Identity (`#N`) — 2026-11-27

- หลังมี `executionId` ให้รวมค่านี้ใน source key และ pending reconciliation; acknowledgement/status ของ `#1` ห้ามกระทบ `#2`.
- แสดง `Target Number #N` จาก persisted command/execution โดย `#N` เป็น plain contrast text ไม่มีกรอบ.
- READY/HOLD/FIRE/evidence alert ต้อง query command ของ execution เดียวกันและห้ามเลือก latest execution แบบเงียบ ๆ.
