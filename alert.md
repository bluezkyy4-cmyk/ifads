# Alert and Notification Rule

## Trigger

- สร้างหรือแก้ alert, notification, toast, badge, glow, popup หรือ realtime acknowledgement
- เปลี่ยน socket event, recipient routing, pending queue, deduplication หรือ reconnect behavior
- เปลี่ยน FIRE, CFF, Observer, Gun, XO, FDO หรือ Commander alert surface

## Canonical Alert Routing — กฎบังคับที่ต้องทบทวนก่อนแก้ Alert

- ก่อนแก้ระบบ Alert ทุกครั้ง ต้องทบทวน section นี้และ `Flow Integrity Contract` ใน `FireMissionProcessing.md`; ห้ามออกแบบจากภาพหน้าจอหรือ `FireMission.destinationFireStationId` เพียงค่าเดียว.
- CFF ใหม่ที่ยังไม่มี execution context ใช้ Destination FDC ของ CFF. ตั้งแต่มี canonical `Mission + Firing Unit + Firing Point` จาก setup/Fire Order/round/command แล้ว Alert การปฏิบัติทั้งหมดต้องใช้ context ที่ mutation นั้นตรวจสอบจริง และใช้ direct `FiringUnit.fireStationId` เป็นสถานีปฏิบัติ.
- เมื่อ execution context มีอยู่ ห้ามย้อนกลับไปใช้ Destination FDC ตอนรับ CFF, ผู้สร้าง FP, current selector ที่ไม่ได้ persist หรือ context เก่าของภารกิจ. หาก Unit ไม่มี Direct FDC ให้เป็น `UNASSIGNED FDC`; ห้ามเดากิ่งอื่น.
- ภารกิจเดียวกันส่งให้หน่วยยิงใดหรือพื้นที่ใดดำเนินการก็ได้ ดังนั้น recipient ต้องเปลี่ยนตาม exact execution context ของ event นั้น ไม่ผูกตายกับหน่วยที่รับคำขอครั้งแรก.
- DUAL แยก placement ด้วย delivery จริง: direct `ACTION` ที่ `deliveryFireStationId` เท่ากับ canonical action station และไม่ใช่ proxy หมายถึงผู้ใช้เป็น Owner ของ FDC ผู้รับ ต้องแสดงเป็น full-page blocking alert ทั้งหน้าโดยไม่ขึ้นกับ LEFT/RIGHT selector. `WATCH` และ proxy ACTION ไม่ขึ้นทั้งหน้า; ถ้า `deliveryFireStationId` เปิดอยู่ใน LEFT/RIGHT ให้ใช้ panel ของสถานีผู้รับนั้น และ fallback ไป canonical action station (`destinationFireStationId`) เฉพาะเมื่อ delivery station ไม่ได้เปิด. MIRROR และ CONTROL ใช้กฎเดียวกัน.
- Full-page owner ACTION ต้อง portal ที่ `document.body`, block workspace ทั้ง DUAL, ใช้ focus trap/scroll lock และรับทราบได้ด้วย interaction มาตรฐาน. ระหว่าง owner ACTION ยัง pending ให้ suppress WATCH/proxy ของ source เดียวกันใน side; หลัง ACK จึงให้ delivery ที่ยัง pending ของแต่ละ side แสดงใน panel ของตนได้.
- Center/พื้นที่กลางของ DUAL ใช้ canonical group scope เช่น Mass Fire group summary; ห้ามใช้แทน full-page owner ACTION และห้ามใช้ชดเชย routing context ที่ผิดหรือขาด.

## Alert Classes

### Persistent acknowledgement alert

- ใช้กับข้อมูลที่ผู้รับต้องรับทราบและห้ามหายเพราะ timeout, refresh, reconnect หรือเปลี่ยนอุปกรณ์
- ต้อง persist alert และ acknowledgement ต่อบัญชีบน server, เรียงคิวเก่าไปใหม่ และ deduplicate ด้วย stable alert ID
- กด panel/backdrop ที่ใดก็ได้ หรือใช้ Enter/Space/Escape เพื่อรับทราบรายการปัจจุบัน; interaction แรกต้องไม่ทะลุไป control ด้านหลัง
- การปิดใช้ optimistic acknowledgement: เริ่ม request ทันที, fade และถอด card จาก UI ภายใน 150 ms; ถ้า request ล้มเหลวต้องคืน alert เดิมเข้าคิว แสดง error และให้ลองใหม่ได้
- ห้าม auto-dismiss และห้ามแสดงข้อความชี้นำให้คลิก หาก interaction ชัดเจนจาก surface เดิม

Persistent alerts ปัจจุบัน:

- CFF ใหม่และ mission-operation event จาก Observer ไปยัง FDO/ADMIN/COMMANDER
- FIRE-confirmed alert จาก Gun หรือ FDO/ADMIN ไปยัง Observer เจ้าของ CFF
- HUB Command Alert Deck สำหรับ CFF/Observer/Fire Order/หลักฐาน/READY/HOLD/FIRE; DUAL ใช้ full-page deck สำหรับ direct owner ACTION และ side-contained deck สำหรับ WATCH/proxy/unit-context event; Gun ใช้ stack สำหรับ Fire Order/หลักฐาน/EOM/ยกเลิก EOM/Active FP

### Ephemeral operational flash

- ใช้กับ signal ที่มี canonical state อื่นรองรับอยู่แล้วและไม่ต้องบังคับ acknowledgement
- หายเองได้, ไม่ persist และต้องไม่ block control
- Classic/XO/Commander FIRE flash ที่ไม่ได้อยู่ใน Command Alert Deck ยังอยู่ในกลุ่มนี้. HUB/DUAL ห้าม render FIRE flash ซ้ำกับ persistent FIRE card. Gun คง flash หลักฐานสีเขียว 10 ครั้งสำหรับ target ปัจจุบันและเหลืองนีออน 1 ครั้งสำหรับ target อื่นควบคู่ global Command Alert; flash ไม่แทน acknowledgement.

## Observer FIRE-confirmed Alert

- สร้างหนึ่ง alert ต่อ canonical `MissionFireEvent`; ห้ามสร้างต่อการกด FIRE รายกระบอก
- Gun หลายกระบอกต้องครบ eligible gun group ก่อน ส่วน FDO/ADMIN group FIRE สร้างหลัง transaction สำเร็จ
- Recipient ต้อง match active `Scenario + Observer` mapping ของ CFF เท่านั้น; Observer อื่นและ Scenario อื่นห้ามรับ
- ข้อความหลักใช้ `นัดที่ XX ยิงไปแล้ว` และแสดง Target/CFF เป็นข้อมูลรอง
- คิวต้องกลับมาหลัง refresh/reconnect/visibility restore จนกว่าบัญชีนั้นจะรับทราบ
- รับทราบจาก tab/device หนึ่งต้องปิดรายการเดียวกันใน tab/device อื่นผ่าน user-room event
- `mission:fire-confirmed` ยังคงใช้ refresh canonical mission state แต่ห้ามสร้าง toast หรือ alert ซ้ำ
- ไม่ backfill FIRE event เก่าก่อน migration เพื่อไม่ให้เกิด historical alert flood

## UI and Accessibility

- ใช้ Chakra Petch และ semantic typography/color tokens ตาม `fontset.md`
- เนื้อหาหลักของ operational alert ทุก surface ต้องมีเพียง 4 บรรทัดตามลำดับ: `ชื่อเหตุการณ์และเลขนัด`, `หมายเลขเป้าหมาย`, `ถึง Call sign - นามหน่วย`, `จาก Call sign - นามหน่วย`. English kicker และลำดับคิว `1 / N` คงไว้เป็น header metadata ได้; error จากการรับทราบล้มเหลวแสดงเพิ่มชั่วคราวได้.
- หัว card ของ alert ที่ส่งผ่าน FDC Chain of Command ต้องมี badge สถานะพร้อม icon โดยใช้คำว่า `ปฏิบัติ` สำหรับสถานีปลายทางและขอบทึบ หรือ `เฝ้าฟัง` สำหรับสถานีที่รับทราบตามสายการบังคับบัญชาและขอบเส้นประ. Badge เป็น header metadata และห้ามเพิ่มเป็นบรรทัดที่ห้าของเนื้อหา.
- ห้าม render detail เดิม, Scenario/FDC context, technical ID, username, display name หรือ gun-status block ในเนื้อหา alert. ถ้าข้อมูล Call sign/นามหน่วยขาด ให้ใช้ `ไม่ระบุ` เฉพาะ field นั้นและห้าม fallback ไป identity ชนิดอื่น.
- `CORRECTION_SAVED` ใช้ชื่อ `ผู้ตรวจการณ์ส่งผลการแก้นัดที่ X`; typography hierarchy ให้หมายเลขเป้าหมายเป็น primary numeric value, `จาก` ใช้สีประจำ alert พร้อมขนาด/น้ำหนักที่เด่นกว่า และ `ถึง` ใช้ขาวโทนกลางเป็นข้อความรอง. Day mode ใช้ neutral dark แทนเพื่อคง contrast.
- Mapping ของ party ต้องตามทิศทางข้อความ: CFF/Observer action → ถึง Fire Station / จาก Observer; Fire Order/หลักฐาน/EOM → ถึง Firing Unit / จาก Fire Station; Active FP → ถึง Firing Unit / จาก direct `FiringUnit.fireStationId` ของ Unit นั้นก่อนเสมอ และ fallback ไป FDC ของ actor ได้เฉพาะเมื่อ actor มี assignment เดียวที่ยืนยันได้ มิฉะนั้นใช้ `ไม่ระบุ`; READY/HOLD/FIRE ระดับหน่วย → ถึง Fire Station / จาก Firing Unit; READY/HOLD ระดับ Mass Fire group → ถึง Higher Fire Station / จาก `Call sign ของ Higher FDC - massFireUnitName`; FIRE-confirmed → ถึง Observer / จาก Firing Unit.
- HUB persistent command card ต้อง portal เหนือ workspace, focus trap, `role="alertdialog"`, `aria-modal="true"` และมี accessible title/description. DUAL direct owner ACTION ใช้ global semantics/focus trap แบบเดียวกัน; WATCH/proxy/unit-context ใช้ contained `role="alert"` และ pointer blocking เฉพาะ side โดยไม่มี global focus trap
- รองรับ safe-area, 375px และ landscape โดยไม่มี horizontal overflow; touch target อย่างน้อย 44px
- สีต้องมี icon/text/border ประกอบ ห้ามสื่อความหมายด้วยสีอย่างเดียว
- motion ใช้เฉพาะ signal/header และต้องปิด animation ภายใต้ `prefers-reduced-motion`
- FIRE-confirmed สำหรับ Observer ใช้ red command surface; alert จาก Observer/CFF ไป staff ใช้ green command surface

## FDC Chain of Command Delivery

- ใช้กับ CFF, mission-operation event จาก Observer และ FIRE ที่มี FDC ปลายทาง. CFF ก่อนมี execution context ใช้ Destination FDC. Event หลังมี execution context ของภารกิจปกติใช้ Direct FDC ของ exact Unit+FP; ถ้า exact context เป็นสมาชิก Mass Fire ให้ใช้ persisted `massFire.higherFireStationId` ซึ่งเป็น FDC ผู้ควบคุมภารกิจเป็นสถานี `ปฏิบัติ` โดยไม่ยึด Destination FDC เดิมหรือ Direct FDC ของ adjusting/member Unit. สถานีแม่ทุกระดับและสถานีลูกทั้ง subtree ของ action station รับ `เฝ้าฟัง`. ข้อยกเว้น: Staff Fire Order/หลักฐานส่ง `EXACT` ไป Direct FDC ของ Unit ผู้รับเท่านั้น; ส่วนผล FIRE ที่เกิดขึ้นแล้วใช้ Direct FDC ของ exact Firing Unit เป็น routing context แต่ทุก FDC recipient รับแบบ `เฝ้าฟัง/รับทราบ` เท่านั้น ห้ามสร้าง `ปฏิบัติ/รับปฏิบัติ`.
- Gunline READY/HOLD ใช้ policy เฉพาะแทน chain ทั่วไป: card ระดับหน่วยของ Mass Fire ส่ง exact ไป Direct FDC ของหน่วยนั้นเท่านั้น ส่วน card สรุประดับ group ส่งจาก Higher FDC ขึ้น ancestor chain โดยห้ามกระจายลง Lower FDC หรือกิ่ง sibling. ภารกิจหน่วยเดียวส่งจาก Destination FDC ขึ้น ancestor chain โดยไม่ลง subtree.
- ถ้า alert เข้าสถานีแม่ ให้ลูกทุกสายใต้สถานีแม่นั้นรับ `เฝ้าฟัง`. ถ้า alert เข้าสถานีลูก ให้ส่งขึ้นเฉพาะ ancestor chain และลงเฉพาะ subtree ของลูกนั้น; ห้ามกระจายเข้ากิ่งพี่น้องหรือ subtree ของกิ่งพี่น้อง.
- Owner ทุกคนของสถานีได้รับ delivery เดียวกัน แต่ acknowledgement เป็นระดับสถานี: Owner คนใดรับทราบแล้วต้องปิด card ของสถานีนั้นสำหรับ Owner คนอื่นทั้งหมด. เก็บผู้กด, สถานีของผู้กด, delivery mode และ revision ไว้ใน audit record. ข้อยกเว้นคือ Staff FIRE ซึ่งเป็นข้อมูลผลการยิงหลังเกิดเหตุ: acknowledgement เป็นต่อบัญชีและหนึ่งบัญชีต้องได้รับเพียงหนึ่ง delivery ต่อ exact FIRE event แม้ถือหลาย FDC.
- COMPUTER รับทราบได้เฉพาะสถานีของตน. FDO รับทราบแทนสถานีอื่นได้เมื่อทั้งสถานีของ FDO และสถานีเป้าหมายอยู่ใน recipient set ของ alert เดียวกัน; ห้าม proxy ข้าม sibling branch ที่ไม่ได้รับ alert.
- ADMIN และ COMMANDER เป็น global `เฝ้าฟัง`; HCO เป็น global `เฝ้าฟัง` เฉพาะ operational alert เดิมที่ HCO มีสิทธิ์เห็น. ผู้ใช้ global ใช้ acknowledgement ต่อบัญชี ไม่รวมกับ station acknowledgement.
- FIRE signal แบบชั่วคราวยังหายเองภายใน 5 วินาทีและไม่ต้อง acknowledgement; ฝั่ง FDC ใช้ badge/ขอบ `เฝ้าฟัง` เท่านั้นและ emit ไม่เกินหนึ่งครั้งต่อบัญชีต่อ exact FIRE event. Gun/XO/Observer mapped recipient เดิมไม่เปลี่ยน.

## Delivery and Failure Rules

- Persist alert ใน transaction เดียวกับ canonical write แล้วค่อย emit socket หลัง commit
- สำหรับ FIRE จาก Gun ต้องรวมการเปลี่ยน `GunlineCommand` เป็น `FIRED`, การสร้าง `MissionFireEvent` และ `ObserverFireAlert` ไว้ใน transaction เดียวกัน; ถ้าขั้นใดล้มเหลวต้อง rollback สถานะ Gun เพื่อให้กด FIRE ซ้ำได้ ห้ามคง `FIRED` ที่ FDO มองไม่เห็น
- Socket เป็น fast path; pending API เป็น recovery path สำหรับ reconnect, background tab และ delivery failure
- Role allowlist ต้องเปิดทั้ง pending read และ acknowledgement write ของ persistent alert ให้ผู้รับตาม role; route อื่นยังคง fail-closed
- Stable ID ต้องทำให้ socket event, API reconciliation และ retry merge เป็นรายการเดียว
- Delete parent Mission/Fire Event ต้อง cascade alert และ acknowledgement ตาม schema
- Socket delivery failure หลัง commit ห้ามย้อน canonical FIRE; หาก Observer identity เก่าหรือไม่ถูกต้องให้ skip alert และคง FIRE result

## Verification

- ทดสอบ exact recipient, multi-gun completion, FDO/ADMIN FIRE, deduplication, queue order และ idempotent acknowledgement
- ทดสอบ refresh/reconnect, visibility restore, cross-tab acknowledgement และ API error recovery
- ทดสอบ role allowlist ของ pending/acknowledgement และยืนยันว่า method หรือ alert route อื่นยังถูกปฏิเสธ
- ทดสอบ pointer/Enter/Space/Escape, focus trap, click-through prevention, 375px และ reduced motion

## HUB / DUAL Command Alert Deck

- รวม CFF, action จาก Observer, Fire Order issued, หลักฐานที่ส่งไป Gun, READY, HOLD และ FIRE ในคิว persistent เดียวกันและเรียง **เก่าสุดก่อน**. แสดง card ซ้อนสูงสุด 3 ชั้นและ `+N ALERTS`; กด card หน้า หรือพื้นที่ backdrop/overlay ตรงไหนก็รับทราบรายการหน้าแล้ว optimistic fade 150 ms โดย interaction แรกห้ามทะลุไป control ด้านหลัง. การเปิด/ACK alert ห้าม remount workspace หรือเปลี่ยน selection, tab, mode และ scroll state ของหน้าหลัก.
- HUB แสดง deck กลาง viewport พร้อม background fade/blur ที่ block workspace ทั้งจอ. card หน้าทุกชนิดใช้ขนาดเดียวกัน `720 × 270px`; mobile ใช้ความกว้างตาม viewport และสูง `250px` โดย body เป็น scroll owner เมื่อพื้นที่ไม่พอ. FDC-facing alert ใช้ recipient ตาม `FDC Chain of Command Delivery`; ADMIN/COMMANDER ยังรับ global. operational event ต้อง match Scenario และ FDC ปลายทางของ mission ก่อนกระจายตาม hierarchy.
- DUAL ใช้ visual deck เดียวกันสอง surface: direct owner ACTION เป็น global full-page deck เหนือ workspace ทั้งหมด; WATCH/proxy/unit-context ใช้ contained deck ภายใน LEFT/RIGHT โดย card หน้าเต็มความกว้างใน gutter `12px` และสูงไม่เกิน `260px`. Contained backdrop ไม่ล้ำ Firing Chart/อีก side และ block pointer เฉพาะ side ส่วน global backdrop block ทั้ง DUAL.
- การจับคู่ `scope=UNIT` ใน DUAL ใช้ Unit+FP ที่ panel เลือกอยู่จาก workspace state โดยตรงทั้ง `MIRROR` และ `CONTROL`; การเปิดหรือรับทราบ alert ห้าม reset state นี้ และไม่ต้อง fallback ไป panel อื่นเมื่อ context ตรงอยู่แล้ว.
- CFF/Observer direct `ACTION` ที่ส่งถึง FDC ซึ่งผู้ใช้ปัจจุบันเป็น Owner ต้องเป็น full-page blocking alert ทั้ง DUAL แม้ LEFT/RIGHT กำลังเปิด Lower หรือ context อื่น. `WATCH` และ proxy ACTION ห้ามขึ้นทั้งหน้า; เมื่อ delivery station ตรงกับ FDC ของ LEFT/RIGHT ให้แสดงใน panel ของสถานีผู้รับนั้น และ fallback ไป canonical action station/exact context เฉพาะเมื่อ delivery station ไม่ได้เปิดอยู่. คง pending หากไม่มี panel ที่ตรง. Full-page owner ACTION ต้อง suppress source เดียวกันใน side จนรับทราบเพื่อไม่ duplicate. Gunline `scope=UNIT` ใช้ LEFT/RIGHT panel ที่ตรง exact Unit+FP; Gunline `scope=GROUP` ที่ backend authorize แล้วแสดงพื้นที่กลาง. ถ้าสอง side เลือก context เดียวกันให้แสดงเพียง side ที่กำลัง focus. DUAL เปิดได้เฉพาะ ADMIN/FDO.
- READY/HOLD ของ FDO เป็น state card เดียวต่อ `Mission + Unit + FP + Shot` และคำนวณเฉพาะปืนที่ต้องยิงตาม issued Fire Order: `HOLD` ชนะทันทีเมื่อมี eligible gun อย่างน้อยหนึ่งกระบอก HOLD, `READY` เกิดเมื่อ eligible guns ทุกกระบอกเป็น READY/FIRED และกรณีอื่นเป็น `PENDING` ซึ่งไม่แสดง card. การเปลี่ยน state อัปเดต revision; `PENDING` ต้องถอน card ที่ค้างอยู่.
- ใน DUAL Mass Fire ให้แต่ละ Lower FDC เห็น card ระดับหน่วยใน panel ของตนเมื่อหน่วยตน READY หรือ HOLD. Higher FDC/พื้นที่กลางเห็น card สรุป group เพียงหนึ่งใบเมื่อทุกหน่วยใน `massFire.members` READY; ถ้าหน่วยใด HOLD ให้แสดง group HOLD ทันทีโดยไม่รออีกฝั่ง. การรับทราบระดับหน่วยและระดับ group แยกกัน.
- เมื่อ Higher ยืนยัน Group FIRE สำเร็จ ให้สร้าง FIRE event/alert แยกตาม exact `Mission + Unit + FP + Shot` ของสมาชิกทั้งสองหลัง transaction commit เท่านั้น เพื่อให้ Gun/FDC/Observer ใช้ routing เดิมของแต่ละหน่วย. ห้าม emit ฝั่งใดล่วงหน้าเมื่ออีกฝั่งยัง commit ไม่สำเร็จ และ idempotent retry ห้ามสร้าง alert ซ้ำ.
- FIRE ยังคงเป็น card แยกต่อ `Mission + Unit + FP + Shot + Phase`; UI ไม่แสดง gun-status block และ revision ใหม่กว่าค่าที่รับทราบต้องกลับมาแสดงอีกครั้ง. Card ฝั่ง FDC เป็น `เฝ้าฟัง/รับทราบ` เพียงชนิดเดียว, acknowledgement ต่อบัญชี, ไม่สร้าง DUAL Lower proxy `ปฏิบัติ`, และ deduplicate ให้เหลือหนึ่ง delivery ต่อบัญชีต่อ card. กฎนี้เปลี่ยนเฉพาะ staff alert; Alert และ interaction ของ Gun User คงเดิม.
- Alert ทุกชนิดใช้ party contract `ถึง/จาก Call sign - นามหน่วย` ตาม mapping กลางข้างต้น. ห้าม render technical ID, username หรือ display name เป็น fallback; payload เก่า hydrate จาก relation/snapshot โดยไม่ migration schema.
- FIRE flash เดิมใน HUB/DUAL ต้องไม่ render ร่วมกับ persistent FIRE card. Socket เป็น fast path และ pending API ต้องคืนคิวเดิมหลัง refresh/reconnect โดยไม่ auto-dismiss.
- ใช้สีพร้อม icon/text/border: incoming CFF/Observer เขียวนีออน, Fire Order/หลักฐานฟ้า, READY เขียวอ่อน, HOLD เหลืองนีออน และ FIRE แดง. Classic และ Observer surface ไม่เปลี่ยนจากกฎนี้.

## Gun Global Command Alert

- หน้า Gun สร้าง persistent alert ทุกครั้งที่มีการ issue/re-issue Fire Order, dispatch/re-dispatch หลักฐาน, จบภารกิจ, ยกเลิกจบภารกิจ หรือ set/change/clear Active FP ที่ส่งมาถึง mapping ปัจจุบัน. สำหรับ Mass Fire การสร้าง/ยกเลิก EOM ต้องสร้าง alert แยกตาม exact context ของ member ทั้ง 2 หน่วยใน transaction เดียวกับ lifecycle write. ไม่ backfill เหตุการณ์เก่าก่อน deploy ยกเว้น migration repair ที่ระบุเป้าหมายชัดเจน.
- Recipient ต้อง match exact `Scenario + Unit + Gun Number + Active FP`; alert ของ Gun อื่น, Unit อื่น, FP อื่น หรือ Scenario อื่นห้ามเข้าคิว. Active FP clear ใช้ `firingPointId = null` และส่งได้เฉพาะเมื่อ canonical Active FP ถูก clear แล้ว.
- ห้ามสร้าง Gun alert จาก background polling, manual SYNC, chart/entity refresh, raw Firing Sheet write หรือ READY/FIRE ที่ Gun คนนั้นเป็นผู้กดเอง. Target List `NEW`/unread คงเป็นอีก signal หนึ่งและไม่ถูกล้างจาก acknowledgement ของ Alert.
- Fire Order/หลักฐานใช้ฟ้า, EOM ใช้แดง, ยกเลิก EOM และ Active FP ใช้ฟ้า. Active FP ใช้บรรทัด primary `FP <ชื่อ>` แทนหมายเลขเป้าหมาย.
- หลักฐานของ target ปัจจุบันยัง flash เขียว 10 ครั้งและสลับไปนัดล่าสุดอัตโนมัติ; target อื่น flash เหลืองนีออน 1 ครั้ง, เพิ่ม `NEW` ที่ปุ่ม/Target List และไม่สลับ target.
- Gun ต้องใช้ global `CommandAlertDeck` surface เดียวกับ FDO/Observer: backdrop สีดำ block ทั้ง viewport, Alert อยู่กึ่งกลาง, desktop `720 × 270px`, mobile สูง `250px` พร้อม safe-area. แสดงซ้อนสูงสุด 3 ชั้นและ `+N ALERTS`; Alert กลางต้องอยู่เหนือ flash หลักฐานขณะยัง pending.
- คิวเรียงเก่าสุดก่อนและรับ interaction เฉพาะ card หน้า. แตะ card/backdrop หรือกด Enter/Space/Escape เพื่อรับทราบ พร้อม focus trap, body scroll lock และ optimistic fade `150 ms`; ACK ล้มเหลวต้องคืน card พร้อม error. socket เป็น fast path และ pending API ต้องกู้คิวหลัง refresh/reconnect/visibility restore.
- Kicker ของ EOM คือ `END OF MISSION`, ยกเลิก EOM คือ `END OF MISSION CANCELLED` และ Active FP คือ `FIRING POINT UPDATE`; ห้ามใช้ `FIRE CONFIRMED` กับ EOM.
- Alert ต้อง persist ใน transaction เดียวกับ canonical Fire Order/dispatch/EOM/Active FP write แล้ว emit หลัง commit. ถ้า persist ล้มเหลว canonical write ต้อง rollback; socket ล้มหลัง commit ห้ามย้อน canonical state.

## Authentication Session Replacement

- Login conflict ไม่ใช่ operational alert และห้ามเข้าคิว Scenario. แสดงเป็น blocking confirmation modal บนเครื่องใหม่ก่อน revoke session เดิม.
- หลังยืนยัน backend ต้อง revoke ก่อนสร้าง session ใหม่ แล้ว emit `auth:session-replaced` ตรง user room เพื่อให้เครื่องเดิมล้าง token, disconnect socket และกลับหน้า Login พร้อมข้อความสั้น.
- ห้าม auto-confirm, auto-dismiss หรือเปิดเผย token/IP/user-agent เต็มในข้อความ conflict.

## Exact-context Staff Alert Routing (2026-11-26)

- Staff alert ของ `FIRE_ORDER_ISSUED`, `EVIDENCE_DISPATCHED` และ `GUN_FIRE_PROGRESS` เป็น `scope=UNIT` และต้องมี exact `missionId + firingUnitId + firingPointId`; DUAL เลือก panel จาก Unit+FP ก่อน delivery station เพื่อไม่ให้ alert ข้ามฝั่ง และใช้กติกาเดียวกันทั้ง MIRROR/CONTROL. `GUN_FIRE_PROGRESS` เป็น acknowledgement-only: Direct FDC ของ Firing Unit ใช้กำหนด routing context แต่ทุก FDC delivery ต้องเป็น `WATCH`, ไม่รับ requested Lower เป็น ACTION proxy และปิดด้วย personal acknowledgement.
- `FIRE_ORDER_ISSUED` และ `EVIDENCE_DISPATCHED` ใช้ Direct FDC ของ Unit เป็น `routing.actionFireStationId` และ `deliveryPolicy=EXACT`; Higher ที่เปิด exact Lower ใน DUAL ยังเห็น/ACK ผ่าน proxy ของ panel นั้นได้ แต่สถานี Higher และกิ่งอื่นไม่ถูกสร้าง delivery. การเห็น/รับทราบ alert ไม่สร้าง authorization.
- Mass Fire group READY/HOLD/FIRE summary คง `scope=GROUP` ที่ Higher FDC; unit-member card/dispatch/FIRE แยก exact context ของแต่ละ member. ห้ามลด group card เป็น Unit cardหรือกระจายลง sibling Lower.
- Persist alert กับ canonical mutation ใน transaction เดียวและ emit หลัง commit; realtime/pending recovery ต้อง deduplicate source+revision โดยไม่ fallback ไป panel อื่น.

## Execution-aware Alert Identity (`#N`) — 2026-11-27

- เมื่อ Fire Order context มี `executionId` แล้ว alert source key และ pending reconciliation ต้องรวม execution นั้นด้วย. Alert ของ `#1` ห้าม suppress, acknowledge หรือเปลี่ยนสถานะ alert ของ `#2`.
- Primary label ใช้ `Target Number #N` จาก persisted command/execution เช่น `AA1054 #2`; `#N` เป็น plain contrast text ไม่มี badge/กรอบ.
- READY/HOLD/FIRE และ evidence alert ต้อง query Gunline command ของ execution เดียวกัน. การ reconcile จาก polling/socket ห้าม fallback ไป latest execution ของ exact Unit+FP แบบเงียบ ๆ.
