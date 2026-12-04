---
tags: [agentic, mirror, alert, realtime, observer]
---

# Alert and Notification Rule (Mirror)

> **Root source-of-truth:** `alert.md` — page นี้เป็น wiki mirror สำหรับ cross-link

## Canonical Alert Routing — Mandatory Review

- ก่อนแก้ Alert ต้องอ่าน section นี้และ Flow Integrity Contract ใน [[fire-mission-processing|Fire Mission Processing Rule]]. CFF ใหม่ที่ยังไม่มี execution context ใช้ Destination FDC; เมื่อมี canonical `Mission + Firing Unit + Firing Point` แล้ว operational event ต้องใช้ context ที่ mutation ตรวจสอบจริงและ route ไป direct `FiringUnit.fireStationId`.
- ห้ามย้อนใช้ Destination FDC ตอนรับ CFF, current selector ที่ไม่ได้ persist, ผู้สร้าง FP หรือ context เก่าเมื่อ event มี execution context. ภารกิจเดียวส่งให้หน่วย/พื้นที่ใดดำเนินการก็ได้ และ recipient ต้องตาม exact context ของ event นั้น.
- DUAL วาง alert ทั้ง MIRROR/CONTROL โดยไม่ใช้ `focusedSide`: exact Unit+FP → Unit → delivery FDC → action FDC. ถ้าทั้งสอง side เลือก exact context เดียวกันให้แสดงทั้งคู่และใช้ ACK ร่วม. Direct owner `ACTION` ยังคง full-page blocking; `WATCH`/proxy อยู่ panel ของตน, Full-page owner ACTION suppress sourceเดียวกันใน sideจน ACK และพื้นที่กลางใช้ canonical group scope.

## Alert Classes

- **Persistent acknowledgement:** persist alert/acknowledgement ต่อบัญชี, เรียงเก่าไปใหม่, ไม่ auto-dismiss และกลับมาหลัง refresh/reconnect จนกว่าจะรับทราบ. กด panel/backdrop หรือ Enter/Space/Escape ได้โดย interaction ต้องไม่ทะลุไปด้านหลัง. ใช้ optimistic fade 150 ms และคืน alert เข้าคิวพร้อม error เมื่อ ACK ล้มเหลว.
- **Ephemeral operational flash:** ใช้กับ signal ที่มี canonical state รองรับ, ไม่ persist, หายเองได้และไม่ block control.
- HUB/DUAL รวม CFF/Observer/Fire Order/หลักฐาน/READY/HOLD/FIRE ใน persistent Command Alert Deck; Gun ใช้ persistent Fire Order/หลักฐาน/EOM/ยกเลิก EOM/Active FP stack. HUB/DUAL ห้าม FIRE flash ซ้ำ ส่วน Classic/XO flash ที่ไม่อยู่ใน deck ยังคง ephemeral. Gun คง flash หลักฐานเขียว 10 ครั้งสำหรับ target ปัจจุบันและเหลืองนีออน 1 ครั้งสำหรับ target อื่น.

## Observer FIRE-confirmed

- Gun หรือ FDO/ADMIN สร้างหนึ่ง persistent alert หลัง canonical `MissionFireEvent` สำเร็จ; กรณีหลายกระบอกต้องครบ eligible group ก่อน ไม่แจ้งซ้ำรายกระบอก.
- Recipient ต้อง match active `Scenario + Observer` mapping ของ CFF เท่านั้น.
- ข้อความหลัก `นัดที่ XX ยิงไปแล้ว` พร้อม Target/CFF เป็นข้อมูลรอง และเรียงคิวเก่าไปใหม่.
- Socket เป็น fast path; pending API reconcile เมื่อ reconnect/กลับเข้า foreground. รับทราบหนึ่ง device ต้อง sync ไป device อื่นของบัญชีเดียวกัน.
- `observer:fire-alert` เป็น fast path และ `mission:fire-confirmed` ต้อง trigger pending reconcile ทันทีเป็น recovery path. ฉากหลัง block interaction แต่ห้าม ACK; รับทราบเฉพาะแตะการ์ดหน้า หรือ Enter/Space/Escape เพื่อกันการหายจากการแตะ control อื่นโดยไม่ตั้งใจ.
- Persistent alert API ต้องอนุญาต pending read และ acknowledgement write แก่ role ผู้รับโดยตรง ขณะที่ method/route อื่นยัง fail-closed.
- `mission:fire-confirmed` ใช้ refresh state เท่านั้น ห้ามสร้าง toast ซ้ำ และไม่ backfill FIRE เก่าก่อน migration.
- หน้า Observer เปิด modal เฉพาะ FIRE alert ที่ `missionId + Firing Unit + Firing Point` ตรงกับ Target/execution ที่กำลังดู. Alert ของ Target หรือ `#` อื่นต้องไม่ block งานปัจจุบัน แต่แสดง tag แดง `ใหม่ · N` บนปุ่ม CFF list, แถว CFF และ execution picker; เลือก context นั้นแล้วจึงเปิด modal เดิม. การเลือก Target ไม่ใช่ acknowledgement และ tag หายเมื่อ ACK สำเร็จเท่านั้น. Payload เก่าไม่มี Unit/FP ให้ fallback ด้วย `missionId`.
- Observer CFF list ใช้ canonical `fireSignal + executionSummaries` แสดง tag แดง `รอส่งผลการแก้` สำหรับทุก CFF ที่ยังมี execution ค้างผล. Tag นี้ไม่ผูก acknowledgement: กดรับทราบ alert หรือเปิด CFF แล้วห้ามล้าง; ล้างเมื่อบันทึกผลจนไม่มี `ACTION_REQUIRED` เท่านั้น.

## UI and Reliability

- Operational alert ทุก surface แสดงเนื้อหาหลักเพียง 4 บรรทัดตามลำดับ: `ชื่อเหตุการณ์และเลขนัด`, `หมายเลขเป้าหมาย`, `ถึง Call sign - นามหน่วย`, `จาก Call sign - นามหน่วย`; English kicker และ `1 / N` คงเป็น header metadata ได้ และ ACK error แสดงเพิ่มชั่วคราวได้.
- FDC Chain of Command alert ต้องมี badge ในหัว card พร้อม icon: `ปฏิบัติ` ใช้ขอบทึบสำหรับสถานีปลายทาง และ `เฝ้าฟัง` ใช้ขอบเส้นประสำหรับสถานีที่รับทราบตามสาย. Badge ห้ามเพิ่มเป็นบรรทัดที่ห้าของเนื้อหา.
- ตัด detail เดิม, Scenario/FDC context และ gun-status block ออกจาก alert. ห้าม fallback party เป็น technical ID, username หรือ display name; field ที่ขาดใช้ `ไม่ระบุ`.
- `CORRECTION_SAVED` ใช้ชื่อ `ผู้ตรวจการณ์ส่งผลการแก้นัดที่ X`; typography hierarchy ให้ Target เด่นสุด, `จาก` ใช้สีประจำ alert พร้อมขนาด/น้ำหนักเด่นกว่า และ `ถึง` ใช้ขาวโทนกลางเป็นข้อความรอง (Day mode ใช้ neutral dark). Mapping คือ CFF/Observer → ถึง Fire Station / จาก Observer, Fire Order/หลักฐาน/EOM → ถึง Firing Unit / จาก Fire Station, Active FP → ถึง Firing Unit / จาก direct `FiringUnit.fireStationId` ก่อน และ fallback ไป FDC ของ actor เฉพาะเมื่อมี assignment เดียวที่ยืนยันได้ มิฉะนั้นเป็น `ไม่ระบุ`, READY/HOLD/FIRE ระดับหน่วย → ถึง Fire Station / จาก Firing Unit, READY/HOLD ระดับ group → ถึง Higher Fire Station / จาก `Higher call sign - massFireUnitName` และ FIRE-confirmed → ถึง Observer / จาก Firing Unit.
- HUB persistent card ใช้ portal, focus trap, alertdialog semantics, safe-area, 375px และ reduced-motion ตาม [[responsive-web|Responsive Web Rule]]. DUAL direct owner ACTION ใช้ global portal/focus trap แบบเดียวกัน; WATCH/proxy/unit-context ใช้ contained alert semantics และ pointer blocking เฉพาะ sideโดยไม่มี global focus trap.
- CFF ก่อนมี execution context ใช้ Destination FDC แล้วส่งขึ้น Higher ancestors เท่านั้น. Observer event หลังมี context ของภารกิจปกติใช้ Direct FDC ของ exact Unit+FP แล้วส่งขึ้น Higher ancestors. Mass Fire ใช้ persisted `massFire.higherFireStationId` เป็น ACTION และส่ง WATCH เฉพาะ explicit Lower branch ของ exact Unit+FP ที่ทำให้เกิด eventพร้อมเส้นทางขึ้น Higher; ห้ามลงอีกขา/sibling/descendant อื่น. Staff Fire Order/หลักฐานส่ง `EXACT` เฉพาะ Direct FDC ของ Unit. ผล FIRE ใช้ Direct FDC ของ exact Firing Unit เป็น routing contextแต่ทุก FDC recipientรับ `WATCH/รับทราบ` เท่านั้น. ADMIN/COMMANDER ยังคง global เฉพาะ policy ที่ไม่ใช่ EXACT และ HCO global เฉพาะ operational alert เดิม.
- FIRE-confirmed ใช้ red command surface; CFF/Observer-to-FDO ใช้ green command surface. สีต้องมี text/icon/border ประกอบ.
- Evidence row ที่ครอบคลุมหลาย actual shots ต้อง READY/FIRE และสร้าง `MissionFireEvent`/FIRE alert แยกทีละนัดหลัง eligible guns ของนัดนั้นครบ; ห้าม batch alert ของนัดอนาคตจาก FIRE ครั้งแรก.
- Persist alert ใน transaction เดียวกับ canonical write; emit หลัง commit. Socket delivery failure ห้ามย้อน canonical FIRE.
- FIRE จาก Gun ต้อง commit/rollback `GunlineCommand.FIRED`, `MissionFireEvent` และ `ObserverFireAlert` ใน transaction เดียวกัน; ห้ามคง command เป็น FIRED หาก canonical event หรือ alert สร้างไม่สำเร็จ เพราะ FDO จะไม่เห็นนัดนั้นและ Gun จะลองใหม่ไม่ได้.

## FDC Chain of Command Delivery

- CFF/Observer action ส่งเฉพาะ action station, Higher ancestors และ explicit Lower branch ที่ event ระบุ. Higher ห้าม broadcast ลงลูกทุกสาย; branch ที่ไม่สัมพันธ์กับ action FDC ต้อง fail-closed. Staff Fire Order/หลักฐานส่ง `EXACT` เฉพาะ Direct FDC ของ Unit. Staff FIRE เป็น acknowledgement-only: ทุก FDC delivery เป็น `เฝ้าฟัง`, ไม่สร้าง Lower ACTION proxy และใช้ acknowledgement ต่อบัญชี.
- Gunline READY/HOLD ใช้ policy เฉพาะ: ภารกิจหน่วยเดียวใช้ Direct FDC ของ exact Firing Unit ขึ้น ancestor; Mass Fire unit cardส่ง exact ไป Direct FDC ของหน่วย และ group cardส่งจาก Higher FDC ขึ้น ancestor. ห้ามกระจาย READY/HOLD ลง sibling/อีกขา.
- Owner ทุกคนในสถานีใช้ acknowledgement ระดับสถานีร่วมกัน. COMPUTER รับทราบได้เฉพาะสถานีตน; FDO รับทราบแทนสถานีอื่นได้เมื่อทั้งสองสถานีอยู่ใน recipient set เดียวกัน พร้อมเก็บผู้กด/สถานีผู้กด/mode/revision ใน audit. Staff FIRE เป็นข้อยกเว้นและใช้ personal acknowledgement; หนึ่งบัญชีรับหนึ่ง delivery ต่อ exact FIRE event แม้ถือหลาย FDC.
- `FireStationOwner.createdAt` เป็น ownership epoch ของ Alert. Event ก่อนเวลาเพิ่ม Owner ห้ามเข้า realtime, pending หรือ ACK authorization ทั้ง HUB/DUAL; ถอดแล้วเพิ่มกลับเริ่ม epoch ใหม่. Refresh, requested panel และ proxy ห้ามดึงกิจกรรมก่อน epoch กลับมา. Event หลัง assignment ใช้ hierarchy เดิม; ADMIN/COMMANDER global delivery ไม่เปลี่ยน.
- FDO ที่มี authority ต่อ FDC หรือ Higher ancestor เพิ่ม/ถอด approved FDO/COMPUTER จาก Owner set ได้โดยไม่ต้องเป็น direct Owner ของสถานีลูกและไม่ต้องเหลือตนเองเป็น Owner เพียงคนเดียว. การถอด Owner ต้อง refresh pending/realtime eligibility ของบัญชีนั้นทันที; ถ้าเพิ่มกลับให้เริ่ม ownership epoch ใหม่ตามกฎข้างต้น.
- DUAL แสดง direct owner ACTION เป็น full-page blocking alert ทั้งหน้า; WATCH/proxy ไม่ขึ้นทั้งหน้าและแสดงใน panel ของ delivery station เมื่อ panel นั้นเปิดอยู่ โดย fallback ไป canonical action context เมื่อ delivery station ไม่ได้เปิด. ขณะ owner ACTION ยัง pending ต้อง suppress sourceเดียวกันใน side; sibling ที่ไม่อยู่ใน recipient set ไม่แสดง.
- FIRE flash แบบชั่วคราวยังหายเองใน 5 วินาทีและไม่ต้อง acknowledgement; ฝั่ง FDC ใช้ `WATCH/เฝ้าฟัง` เท่านั้นและ emit ไม่เกินหนึ่งครั้งต่อบัญชีต่อ exact FIRE event. Gun/XO/Observer mapped recipient เดิมไม่เปลี่ยน.

## Alert Sound

- Alert realtime ที่ผ่าน recipient routing และกำลังเข้าพื้นผิวของผู้ใช้ต้องมีเสียงแจ้งเตือนจาก shared Alert Sound system. ค่าเริ่มต้นใช้ตัวเลือก `03 ดิจิทัล`; ผู้ใช้เลือกได้ 10 เสียง, เปิด/ปิด, ปรับระดับ และกดลองฟังได้จากปุ่มรูปลำโพงใน header ของทุก role/surface. Preference เก็บเฉพาะ browser/device ด้วย `localStorage`; ห้ามเพิ่ม field ลง payload, mission หรือ server state.
- เสียงต้องเล่นหนึ่งครั้งต่อ stable source alert + revision โดยไม่ผูกกับ `deliveryFireStationId`, panel, focused side หรือ portal จึงห้ามดังซ้ำเมื่อ alert เดียวกันแสดงทั้งสองฝั่ง DUAL, แสดงทั้ง WATCH/ACTION delivery หรือ render ซ้ำจาก shared surface. Revision ใหม่ของ alert เดิมมีสิทธิ์ดังใหม่.
- เล่นเสียงเฉพาะ socket event ใหม่ที่ผ่าน routing ของ surface ปัจจุบัน. การโหลด pending queue จาก REST ตอน mount, refresh, reconnect, visibility restore, login ใหม่ หรือเพิ่ม user เข้า FDC ห้ามเล่นเสียงย้อนหลัง; acknowledgement, dismiss และ refresh event ห้ามสร้างเสียงใหม่.
- Web Audio ต้อง unlock จาก user gesture ตามข้อจำกัดของ browser. หาก browser ยังไม่อนุญาต autoplay ให้ข้ามเสียงครั้งนั้นโดยไม่ block alert, ไม่ delay acknowledgement และไม่ queue เสียงมาดังย้อนหลัง. Preview เล่นได้เฉพาะเมื่อผู้ใช้กดปุ่มทดลองและต้องไม่เปลี่ยนสถานะเปิด/ปิดโดยอัตโนมัติ.
- เสียงเป็น presentation เสริมเท่านั้น: ห้ามใช้แทน card, badge, ข้อความ, `aria-live`, focus handling หรือ persistent acknowledgement และห้ามเพิ่ม socket listener/polling เพื่อเสียงโดยเฉพาะ.

## Firing Plan execution alert

- Firing Plan execution ใช้ centered non-blocking Alert deck แยกจาก blocking mission command deck เพราะเป็น planning/advisory workflow; ห้ามสร้าง Fire Mission, Fire Order, Gunline command หรือ delivery ตามสาย FDC จาก alert นี้.
- Execution snapshot แตกเป็น stream แยกต่อ exact `Target + Firing Unit + Firing Point`; impact time/ลำดับนัดของ target เดียวกันใช้ร่วมกัน แต่ fire-command time ของแต่ละ stream เท่ากับ impact time ลบ TOF ของคู่นั้น. Card ต้องแสดง Unit, FP และ TOF ของ stream อย่างชัดเจน ห้ามรวมเวลาสั่งยิงของหลายคู่เป็นค่าเดียว.
- Card เรียงตาม next event ข้ามทุก pair stream และทุกแผนใน Scenario โดยใช้ server-derived clock. ลำดับเสียง/ข้อความต่อหนึ่ง pair-shot คือ `T−15 … T−1 → ยิง → 0 … 4`; เสียงดังเฉพาะ live transition ใหม่ที่ `T−15` และ `ยิง` โดยไม่ backfill จาก REST/reconnect/visibility restore.
- Completed card เป็น persistent personal acknowledgement: บัญชีหนึ่งรับทราบแล้วให้ทุก device ของบัญชีนั้นปิด แต่ห้ามปิดของ staff บัญชีอื่น. Ongoing status ใช้ non-interrupting live region; เฉพาะ FIRE/complete transition เท่านั้นที่ใช้ assertive cue.

## ดูเพิ่มเติม / See Also

- [[fire-mission-processing|Fire Mission Processing Rule]]
- [[responsive-web|Responsive Web Rule]]
- [[fontset|FDC Font Set]]

## HUB / DUAL Command Alert Deck

- รวม CFF, Observer action, Fire Order, หลักฐาน, READY, HOLD และ FIRE ในคิวเดียว เรียงเก่าสุดก่อน แสดง card ซ้อน 3 ชั้นพร้อม `+N ALERTS`; กด card หน้า หรือพื้นที่ backdrop/overlay ตรงไหนก็รับทราบรายการหน้าและ optimistic fade 150 ms โดยไม่ click-through และยังไม่มี auto-dismiss. การเปิด/ACK alert ห้าม remount workspace หรือเปลี่ยน selection, tab, mode และ scroll state ของหน้าหลัก.
- HUB อยู่กลาง viewport มี background fade/blur และ block workspace. card หน้าทุกชนิดใช้ `720 × 270px`; mobile กว้างตาม viewport และสูง `250px` พร้อม internal scroll. FDC-facing alert route ตาม Chain of Command และข้อยกเว้น EXACT ข้างต้น.
- DUAL side deck อยู่ภายใน LEFT/RIGHT และไม่ผูก `focusedSide`: placement ใช้ exact Unit+FP → Unit → delivery FDC → action FDC. CFF/Observer direct owner ACTION ใช้ global full-page deck; WATCH/proxy ใช้ panel ของตน. Gunline `scope=UNIT` อยู่ทุก panel ที่ตรง exact Unit+FP และ `scope=GROUP` อยู่พื้นที่กลาง. MIRROR/CONTROL ใช้ workspace state ที่ persist ไว้เหมือนกัน; context ซ้ำต้องแสดงทั้งสอง side และ ACK ครั้งเดียวปิด alert ร่วมกัน.
- READY/HOLD ของ FDO เป็น state card ต่อ `Mission + Unit + FP + Shot`: eligible gun ใด HOLD ให้ HOLD ทันที, ทุก eligible gun READY/FIRED จึง READY, นอกนั้นเป็น PENDING และถอน card. DUAL แสดง unit card ใน panel exact Lower FDC; Higher/พื้นที่กลางแสดง group card ใบเดียวเมื่อทุก member READY หรือทันทีเมื่อ member ใด HOLD. Unit/group ACK แยกกัน.
- Higher Group FIRE สร้าง FIRE event/alert exact แยกสมาชิกทั้งสองหลัง atomic transaction commit แล้วเท่านั้น โดย reuse routing ของแต่ละ Unit+FP ไป Gun/FDC/Observer; ห้าม emit partial และ idempotent retry ห้ามสร้าง alert ซ้ำ.
- FIRE คงเป็น card แยกต่อ `Mission + Unit + FP + Shot + Phase`; revision ใหม่ต้อง reopen หลัง acknowledgement เก่า. Staff card เป็น `WATCH/รับทราบ` เพียงชนิดเดียว, deduplicate ต่อบัญชี, ไม่สร้าง DUAL Lower ACTION proxy และไม่แสดง gun-status block. HUB/DUAL ไม่ render FIRE flash ซ้ำ และ Gun User alert/interaction ไม่เปลี่ยน.
- Alert ทุกชนิดแสดง `ถึง/จาก Call sign - นามหน่วย` ตาม mapping กลาง. ห้าม fallback เป็น ID/username/display name; legacy payload hydrate จาก relation/snapshot โดยไม่เพิ่ม schema.
- สีต้องมี icon/text/border ประกอบ: incoming เขียวนีออน, dispatch ฟ้า, READY เขียวอ่อน, HOLD เหลืองนีออน, FIRE/EOM แดง. Pending API กู้คิวหลัง refresh/reconnect; Classic/Observer ไม่เปลี่ยน.
- CONTROL ใช้ปุ่ม `ส่งหลักฐานยิง` และแบบกลุ่ม `ส่งหลักฐานยิงรวม`; exact `Mission + Unit + FP + execution` ที่มี evidence รอส่ง/stale/recheck ใช้เขียวนีออนสลับดำโดยไม่ขยับ geometry และ reduced motion ใช้ cue คงที่. MIRROR คง `ดูแผ่นบันทึกการยิง` และไม่มี action ส่ง.
- หน้า Gun สร้าง persistent alert ทุก issue/re-issue Fire Order, dispatch/re-dispatch หลักฐาน, EOM, ยกเลิก EOM และ set/change/clear Active FP; route exact `Scenario + Unit + Gun Number + Active FP`, เรียงเก่าสุดก่อน และเฉพาะ card หน้าเท่านั้นที่รับ interaction. ห้ามรับ event ของ mapping/FP อื่น. สำหรับ Mass Fire การสร้าง/ยกเลิก EOM ต้องสร้าง alert แยกตาม exact context ของ member ทั้ง 2 หน่วยใน transaction เดียวกับ lifecycle write.
- Mass Fire group cancel ที่ยืนยันแล้วต้องลบ alert/acknowledgement และ Gun command/evidence ของ member Unit+FP ทั้งสอง atomically กับ sheet/record cleanup และ emit refresh หลัง commit เพื่อไม่เหลือ pending card ของข้อมูลที่ถูกลบ.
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

## Split Platoon FDC Isolation

- Alert ทุกชนิดของหน่วยหมวด resolve จาก exact `FiringUnit.fireStationId`. Owner ที่ผูกเฉพาะ `มว.1` ห้ามเห็น socket, pending queue, reconnect recovery หรือ acknowledgement ของ `มว.2`; sibling FDC ไม่เป็น WATCH recipient ของกันและกัน.
- Higher FDC ใน ancestor chain ยังคงรับ WATCH ตาม delivery policy. ถ้าบัญชีเดียวถูกกำหนดเป็น Owner ของทั้งสอง child FDC บัญชีนั้นรับทั้งสองชุดโดยเจตนา แต่ delivery/acknowledgement ต้องแยกตาม child `fireStationId`.
- การสร้าง Owner พร้อม split ใช้เวลา assignment ใหม่เป็น ownership epoch จึงห้าม backfill Alert เก่ามายัง child FDC. Backfill legacy split clone Owner ของ source FDC ด้วย assignment time ปัจจุบันและไม่แก้ historical Alert/Acknowledgement.
