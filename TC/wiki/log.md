# Change Log

## 2026-12-04 | backend/frontend/docs | preserve platoon gun roster in Mass Fire validation

- แก้ Mass Fire pre-issue validation ให้ query `gunMvvs` พร้อม `gunCount` ก่อนตรวจ applied DUAL Special Correction; child `ร้อย.ป. มว.2` จึงใช้ physical roster `#4–#6` ตรงกับผลที่ Compute/Apply แล้ว แทน fallback ผิดเป็น `#1–#3`.
- เพิ่ม error detail แบบ expected/actual roster และ regression tests ครอบคลุม มว.1 `#1–#3`, มว.2 `#4–#6`, ลำดับผลที่สลับได้ และ frontend shared roster projection.
- Validation: actual current มว.2 Unit/batch ตรงกันที่ `#4–#6`; backend targeted tests ผ่าน `3/3`, frontend full suite ผ่าน `455/455`, production build, yellow-family color audit, backend syntax check และ targeted `git diff --check` ผ่าน. Build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-12-04 | frontend/backend/docs | destructive Mass Fire Firing Sheet cancellation

- เปลี่ยน DUAL `ยกเลิกทั้งกลุ่ม` จากการ block เมื่อมี Record of Fire/FIRE history เป็น accessible destructive confirmation ที่แจ้งขอบเขต `LEFT + RIGHT + HIGHER`, Record of Fire, FIRE history และหลักฐานยิงก่อนลบถาวร; mobile stack และ error อยู่ใน modal เดียวกัน.
- Backend ลบ exact canonical Unit+FP ของสมาชิกสองฝั่งแบบ serializable atomic transaction ครอบคลุม 3 Firing Sheets, Record-of-Fire rounds, FIRE events, Gun dispatch/commands และ operational alerts พร้อมคืน deleted ids/counts, worksheet sync และ emit realtime invalidation; คง observation-only round, CFF/Target/Unit/FP/source correction/MET/audit และ context อื่น.
- เพิ่ม regression test สำหรับ exact-context selection รวม legacy round ที่ไม่มี `massFireGroupId`; อัปเดตกฎ Fire Mission Processing, Firing Sheet, Clear Data, Alert และ Responsive Web ให้เป็น canonical behavior เดียวกัน.
- Validation: Mass Fire targeted tests ผ่าน `13/13`, frontend full suite ผ่าน `454/454`, production build, yellow-family color audit, backend syntax check และ targeted `git diff --check` ผ่าน. Backend full suite รอบแรกผ่าน `328/328`; ระหว่างตรวจซ้ำมี untracked `backend/test/firingPlanExecution.test.js` จากงานอื่นเพิ่มเข้ามาและทำให้รอบล่าสุด fail `1` เคสด้วย missing `../src/services/firingPlanExecution` (นอกขอบเขตและไม่ได้แก้). Build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-12-03 | backend/frontend/docs | Observer EOM after non-record FIRE

- แก้ AA1004-equivalent `SUPPRESSION`: หลัง FIRE-confirmed ของ exact Unit+FP ระบบเปิด `การปฏิบัติต่อไป` พร้อม `จบภารกิจ` ปุ่มเดียว โดยไม่บังคับผลตรวจหรือผลแก้; CFF list แสดง `รอ จภ.` และปุ่มสรุปแสดง `ยิงครบแล้ว · เลือกจบภารกิจ`.
- Backend แยก `canSubmitEndOfMission` ออกจาก correction gate, อนุญาต canonical zero-ammo EOM หลังยิงครบ และยังคง sync FDO/Firing Sheet/alert เดิม. AF/FFE ยังคงต้องบันทึก observation ครบชุดก่อน จภ.
- Validation: backend targeted tests ผ่าน 40/40, frontend utility tests ผ่าน 451/451, production build และ targeted diff check ผ่าน. Build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size; fixture tests คง expected alert-delivery warning จาก mock ที่ไม่มี hierarchy table.

## 2026-12-03 | frontend/docs | dismissible Observer coordinate reminder

- เปลี่ยนคำเตือนพิกัดหลัง Observer login จาก blocking gate เป็น reminder ที่ปิดได้ด้วยปุ่มปิด, backdrop หรือ Escape; modal รายการพิกัดปิดกลับหน้า Observer ได้เช่นกันแม้ยังไม่มี ACTIVE position.
- การปิดไม่สร้างหรือเดาพิกัด และไม่เปลี่ยน validation เดิม: Grid CFF ยังคงส่งไม่ได้จนมี Easting/Northing ที่ใช้ได้. พื้นผิวจำกัดเฉพาะ Observer responsive route ทุก viewport และ Day/Night.
- Validation: frontend tests ผ่าน 448/448, production build และ targeted git diff check ผ่าน; build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-12-03 | frontend/docs | compact correction factors and expand Lazy Z

- ตัดปุ่ม `DELETE` ออกจาก HUB CORRECTION summary โดยไม่เปลี่ยน API, payload, persisted correction หรือ workflow การคำนวณ.
- กำหนดแถว `RK / TK / DK` เป็น single surface สูง `26px` เท่ากันทั้งสามช่อง และคืนพื้นที่แนวตั้งที่เหลือให้ Lazy Z ภายใน panel geometry เดิม; ปุ่ม `ถ่ายทอดตัวแก้` ยังคงเดิม.
- ใช้กฎ responsive/shared surface เดียวกันใน Day/Night และ breakpoint เดิม พร้อมคง Chakra Petch, semantic color และ internal overflow ownership.
- Validation: frontend tests `448/448`, production build และ `git diff --check` ผ่าน; build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-12-02 | frontend/backend/data/docs | destination-owned transferred correction

- แก้ Precision Registration Transfer ให้ record ใหม่เป็น operational correction ของหน่วยปลายทางจริงทั้ง database owner, `firingConditions`, `correctionIdentity`, snapshot identity และ UCARET/GFT; คงหน่วยต้นทางเฉพาะ provenance/history โดยไม่คำนวณ ballistic evidence ใหม่.
- รวมกฎ resolve/filter owner กลางแล้วใช้ร่วมกันใน HUB, DUAL, Classic และ Special Correction; ownerless/ข้ามหน่วยไม่ปรากฏใน selector และเปลี่ยน Unit แล้ว stale correction selection ถูก clear.
- เพิ่ม defensive display สำหรับ legacy transferred record ให้เลือก destination GFT label ก่อน stale source identity และเพิ่ม identity-only reconciliation script.
- ซ่อม local transferred record `d8e3119a-cbea-4123-b985-b7587bbc034b` จาก `ร้อย.ป.472 CHG 6 RG 4600 EL 273` เป็น `ร้อย.ป.473 CHG 6 RG 4600 EL 330`; dry-run พบ 1, apply 1, verify 1, mismatch 0.
- Validation: backend transfer tests `10/10`, backend full suite `321/321`, frontend correction-identity tests `3/3`, frontend full suite `448/448`, production build และ `git diff --check` ผ่าน; identity-only dry-run หลังซ่อมได้ `changed: 0`. Build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-12-02 | frontend/backend/data/docs | preserve source TK and rebuild destination TI/DK

- แก้ canonical Precision Registration transfer ที่เคยคำนวณ TK ใหม่จาก DHD TI ต้นทาง: ให้คง TK ต้นทาง แล้วสร้าง `DHD TI ปลายทาง = TI @ ELEV ปลายทาง × TK ต้นทาง`; total TI และ Lazy Z ปลายทางจึงอ้างหลักฐานชุดเดียวกัน.
- เปลี่ยน DK ให้ใช้ `total DF ต้นทาง − Drift @ ELEV ปลายทาง` โดยอ่าน TI/Drift จาก Table F ที่ EL ดิบของ Lazy Z ปลายทางก่อนปัด; กรณีนอกตารางให้ DHD TI/Drift/DK เป็น unavailable โดยไม่ extrapolate.
- เคสจริง AA1008 จาก ร้อย.ป.472 ไป ร้อย.ป.473 ได้ `Lazy Z 5420`, `EL 330`, `RK 1.178`, `TK 1.064`, `TI @ ELEV 20.7`, `DHD TI 22.0`, `ΔTI +1.3`, `Drift 8` และ `DK ขวา 12`; supersede ค่า interim `TK 0.889 / DHD TI 18.4 / Drift 7 / DK ขวา 11` ใน entry ก่อนหน้า.
- Modal single-surface เพิ่มบล็อก audit สูตร RK/TI/DK ในคอลัมน์กลางและอัปเดต Lazy Z/ข้อมูลยิงปลายทางให้แสดงค่า derived จริง พร้อม responsive stack, accessible formula label และ Chakra Petch/theme เดิมตาม `ui-ux-pro-max` review.
- เพิ่ม guarded reconciliation สำหรับ transferred correction เดิมและ regression tests ครอบคลุม preview, persisted snapshot, out-of-table guardrail และ source immutability.
- Reconcile ฐานข้อมูลจริงแล้ว `1` transferred correction และตรวจซ้ำแบบ dry-run ได้ `changed: 0`; AA1008 persist เป็น DHD TI `22.0`, TI @ ELEV `20.7`, TK `1.064`, Drift `8`, total DF `ขวา 4` และ DK `ขวา 12` ทั้ง canonical data, snapshot และ audit metadata. Validation ผ่าน backend tests `321/321`, frontend tests `445/445`, production build, color audit, syntax check และ `git diff --check`; build คง warning เดิมเรื่อง Browserslist data กับ bundle chunk size.
- เพิ่มสมการ DK แบบอ่านทิศทางครบเป็น `ขวา 4 − ขวา 8 = ขวา 12` และ accessible label เดียวกัน; footer modal เหลือปุ่มข้อความ `สร้างตัวแก้ใหม่` ปุ่มเดียวเต็มความกว้างโดยไม่มี icon ข้างข้อความ. Validation ผ่าน transfer tests `10/10`, frontend tests `445/445`, production build และ `git diff --check`.

## 2026-12-02 | frontend/backend/docs | transfer Precision Registration correction by source evidence

- เปลี่ยนแนวคิดจาก “ย้ายหลักฐานตามบริบทปลายทาง” เป็น `ถ่ายทอดตัวแก้`: หน่วยรับระบุเฉพาะ ownership และ ตร.เฉลี่ย โดยไม่ผูก Active FP, AOL, mission status หรือ Common Survey.
- กำหนด UCARET/GFT identity ให้คง Charge กับ RG ของหลักฐานต้นทางและเปลี่ยน Unit/EL เท่านั้น เช่นกรณีนอกตาราง `ร้อย.ป.472 CHG 6 RG 7590 EL 605 → ร้อย.ป.473 CHG 6 RG 7590 EL —`; EL ใหม่อ่านจาก Table F ที่ Lazy Z ใหม่ และใช้ `—` โดยไม่ extrapolate เมื่ออยู่นอกตาราง.
- สูตร canonical ใช้ `ΔMVV = ปลาย − ต้น`, Table F column 10/11 ที่ DHD RG ต้นทาง, `RG หลังแก้ ตร.`, คูณ RK ต้นทางเป็น Lazy Z และหา RK ใหม่; TK ใช้ DHD TI ต้นทางเทียบ TI @ ELEV ของ Lazy Z ปลายทาง ส่วน DK ยังคงอ้าง Drift/Total DF ของหลักฐานต้นทาง.
- แก้ TI ฝั่งปลายทางไม่ให้คัดลอก `TI @ ELEV` ต้นทาง: เมื่อ Lazy Z ปลายทางยังอยู่ใน Table F ระบบใช้ EL ดิบที่ derive ได้เปิด `fuze_setting_graze` ใหม่ ปัด TI ที่ 0.1 แล้วคำนวณ `TOT TI CORR/TK` ใหม่; เคสจริง AA1008 `Lazy Z 5420 → EL 330 → TI @ ELEV 20.7`, `18.4 − 20.7 = −2.3`, `TK 0.889`. การบันทึกตัวแก้ใช้ EL/TI/TK ชุดเดียวกับ preview; กรณีนอกตารางแสดง EL/TI เป็น `—` โดยไม่คัดลอกค่าต้นทาง.
- ซ่อม saved transfer ของ AA1008 จาก ร้อย.ป.472 ไป ร้อย.ป.473 แบบ guarded repair โดยคง source/ownership/created record เดิม แล้วแทนเฉพาะ derived destination evidence เป็น `EL 330`, `TI @ ELEV 20.7`, `TOT TI CORR −2.3`, `TK 0.889`; เปิด correction เดิมใหม่จึงไม่ย้อนกลับไปค่า stale.
- แก้ sign convention ของการถ่ายทอดให้ Table F เป็นเจ้าของเครื่องหมาย: ใช้ `|ΔMVV| × signed factor` แล้วนำ signed effect ไปเพิ่ม/ลด DHD RG โดยตรง เช่น `−37.16 × +19.100 = +710 m` และ `4600 + (710) = 5310 m`; ไม่แสดงรูป `4600 − (−710)` อีก.
- ปรับ modal เป็น single surface แบบ `ต้นทาง → วิธีคำนวณ → ปลายทาง` ด้วย grid line สีดำชุดเดียว ไม่มี card/table ซ้อนหรือกล่อง neon ย่อย; ทุกแถวของสองฝั่งตรงกัน ได้แก่ Lazy Z, ตร.เฉลี่ย, `ส่วนบรรจุ/ระยะ/มุมสูง/เวลาชนวน` และ `RK/TK/DK` พร้อมสถานะ EL นอกตารางและ mobile flow แนวตั้ง.
- แผนภาพ Lazy Z ทั้งต้นทาง/ปลายทางใช้ geometry กลางชุดเดียว: แสดงเฉพาะค่าหลักกับ `ΔRG/ΔTI` ซึ่งวางตามแนวเส้นเอียง และตัดคำซ้ำ `RG`, `ELEV`, `TI @ ELEV`, `DHD TI` ภายในภาพออก โดยคงคำอธิบายเต็มใน accessible label.
- ใช้ `ui-ux-pro-max` ตรวจ directional hierarchy, responsive flow, contrast, touch target และ accessibility โดยยึด Chakra Petch/semantic token ของระบบเหนือ font/palette ทั่วไปจาก skill.
- เพิ่ม regression tests ครอบคลุม MVV เพิ่ม/ลด/ศูนย์, raw precision, การไม่พึ่ง FP/AOL, source RG นอก Table F, destination Lazy Z นอก Table F, destination TI/TK lookup และ immutable source correction; เคส 472→473 ที่อยู่นอกตารางยืนยัน `Table F 32.04`, `−1190`, `8780`, `Lazy Z 8940`, `DHD TI 34.8`, `TI @ ELEV —`, `EL —` และเคส AA1008 ที่อยู่ในตารางยืนยัน `5420 / EL 330 / TI 20.7 / TK 0.889`.
- Validation ผ่าน frontend tests `445/445`, backend tests `321/321`, targeted transfer tests `10/10`, production build และ `git diff --check`; build คง warningเดิมเรื่อง Browserslist data กับ bundle chunk size. Browser visual QA ไม่พร้อมใช้งานเพราะ browser access hostไม่ได้เปิด แต่ layout ผ่าน compile และ responsive static review.

## 2026-12-02 | frontend/docs | resize and recolor Firing Chart POL readout

- ปรับ shared POL popup ของ Firing Chart จาก `236×112px` เป็น `300×126px` ให้ข้อมูล Direction/Deflection/Chart Range อ่านง่ายขึ้นและวางสามช่องขนาดเท่ากัน โดย geometry สำหรับ placement/collision ใช้ขนาดใหม่ตรงกับ DOM.
- เปลี่ยน solid-yellow Chart Range เป็น tactical dark card แล้วใช้สีตามความหมาย: Direction cyan, Deflection prominent neon green และ Chart Range yellow เฉพาะ label/value; ค่าและหน่วยอยู่บรรทัดเดียวและไม่มี text glow.
- เพิ่ม responsive sizing สำหรับ viewport ไม่เกิน `420px`, จำกัด popup ไม่ให้กว้างเกิน chart และใช้ component/CSS เดียวกันใน HUB, DUAL, Classic, fullscreen และ Day/Night.
- ใช้ `ui-ux-pro-max` ตรวจ visual hierarchy, semantic color, typography และ cross-surface parity โดยยึด Chakra Petch กับ token ของระบบ.
- Visual QA ผ่าน HUB Firing Chart: title/value/unit ไม่ wrap, ทั้งสาม card มีขนาดเท่ากันและ popup อยู่ภายใน chart. Validation ผ่าน frontend tests `444/444`, production build และ `git diff --check`; build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size. Yellow-family audit ถูก block ด้วย fallback `#f2efc4` 4 จุดใน registration-transfer CSS ที่มีอยู่ใน dirty worktreeและอยู่นอก scope งาน POL รอบนี้.

## 2026-12-01 | frontend/docs | latch Primary Computation output glow

- แยก transient `UPDATED` feedback ออกจาก block highlight: ข้อความ/กรอบ panel ยังจบหลัง `1.1s` แต่ firing-data output ที่คำนวณสำเร็จแล้วคง neon-green surface/border glow ไว้โดยไม่จางกลับ.
- เพิ่ม latched state ใน shared `PrimaryComputation` จึงใช้ร่วมกันทั้ง HUB/DUAL และทุก viewport; reset เมื่อเปลี่ยน Mission/Firing Point/Firing Unit, กลับสู่ required/incomplete state หรือ component context ถูกเปลี่ยน ส่วน issued `READY` ยังใช้ glow คงที่และ EOM ยัง override เป็นแดง.
- ถอด text-shadow จาก output value ที่ active เพื่อให้เรืองเฉพาะพื้น/กรอบและตัวอักษรยังคม พร้อมอัปเดตกฎ schema, typography และ responsive parity.
- ใช้ `ui-ux-pro-max` ตรวจ motion meaning, persistent state, reduced-motion และ cross-surface parity โดยยึด Chakra Petch กับ semantic tokens ของระบบเหนือ palette/font ทั่วไปจาก skill.
- Validation ผ่าน frontend tests `444/444`, production build และ `git diff --check`; build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size. Yellow-family audit ถูก block ด้วย fallback `#f2efc4` 4 จุดใน registration-transfer CSS ที่มีอยู่ใน dirty worktree และอยู่นอก scope การแก้ glow รอบนี้.

## 2026-12-01 | frontend/docs | align active Primary Computation correction blocks

- เปลี่ยน Correction selection หลังเลือกส่วนบรรจุให้ใช้ prominent neon-green surface กับตัวอักษรดำแบบเดียวกันทั้ง `ไม่ใช้ตัวแก้` และ record ตัวแก้ที่เลือก พร้อมยกระดับแถว `RK/TK/DK` ที่ active เป็น semantic เดียวกันแทน green tint เดิม.
- ใช้ state class ร่วมกันใน HUB/DUAL, CONTROL/MIRROR, editable/read-only และ Day/Night; คง red override ของ EOM และไม่มี text glow จึงไม่ทำให้สถานะอันตรายหรือ lifecycle สับสนกับ selected correction.
- อัปเดตกฎ typography/responsive ให้การเลือกตัวแก้และ correction-factor line รักษา parity ทุก surface/device โดยยังคง native select, `aria-pressed` และ black-on-green contrast `13.52:1`.
- ใช้ `ui-ux-pro-max` ตรวจ semantic color, interaction state, contrast และ cross-surface parity โดยยึด Chakra Petch กับ token ของระบบเหนือ palette/font ทั่วไปจาก skill.
- Validation ผ่าน frontend tests `444/444`, yellow-family color audit, production build และ `git diff --check`; build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-12-01 | frontend/backend/database/docs | add advisory Firing Plan live execution

- เพิ่ม `FiringPlanExecution` revision snapshot และ acknowledgement ต่อบัญชี พร้อม API activate/cancel/list/acknowledge, realtime sync และ lock การแก้แผน/เป้าหมาย/ตัวแก้พิเศษระหว่างทำงาน โดยคง boundary ว่าไม่สร้าง Fire Mission, Fire Order, Firing Sheet, Gunline command หรือบันทึกกระสุน.
- เพิ่ม timeline pre-roll อย่างน้อย 1 นาที, cyan current-time line, auto-follow/manual resume และ footer สำหรับจำลอง `1×/5×/10×/30×`, play/pause/restart/stop, เปิดใช้งานและยกเลิก พร้อม confirmation และ immutable revision ใหม่ทุกครั้งที่เปิดใช้งาน.
- เพิ่ม centered non-blocking Alert deck สำหรับหลายแผน เรียงตามเหตุเร่งด่วน ใช้ลำดับ `T−15 … T−1 → ยิง → 0 … 4`, แสดงข้อมูลยิง/ข้อมูลรายปืน, เล่น shared sound ที่ T−15/FIRE โดยไม่ backfill และเก็บ completed card จนบัญชีนั้นรับทราบ.
- กรณีเปิดช้าให้เป้าหมายปัจจุบันเริ่มนัด 1 หลังเตรียมเต็ม 15 วินาที, คงเวลาเป้าหมายถัดไป และ block เมื่อช่วงใหม่ชนกัน; simulation ใช้ state engine/Alert เดียวกันแต่ไม่ persist หรือ emit งาน operational.
- ใช้ `ui-ux-pro-max` ตรวจ hierarchy, semantic color, contrast, responsive footer/alert, reduced motion และ accessibility โดยยึด Chakra Petch กับ semantic tokens ของระบบ. Validation ผ่าน frontend tests `444/444`, backend tests `310/310`, Prisma validate/generate/migrate deploy (`45` migrations), color audit, production build และ desktop visual QA ของ simulation/current-time/Alert; build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-12-01 | frontend/database/docs | separate DHD TI from Table F TI at elevation

- แก้ความเข้าใจจากรายการก่อนหน้า: `DHD TI` เป็นค่าชนวนจริงหลังนำหลักฐานกะกำหนด จภ. มาปรับ ส่วน `TI @ ELEV` เป็นค่ามาตรฐานที่ interpolate จาก Table F ด้วย DHD Elevation จึงห้ามอ่านจาก Cell เดียวกันหรือบังคับให้เท่ากัน.
- AA1007 ใช้ DHD TI `34.8` จาก Cell `229`; Table F CHG 6 ที่ DHD Elev `605` ให้ TI @ ELEV `35.7`, TOT TI correction `-0.9` และ TK `0.975`.
- แยก source metadata/badge เป็น Firing Sheet Cell สำหรับ DHD TI และ `TABLE F · EL` สำหรับ TI @ ELEV พร้อม legacy fallback สำหรับ saved correction เก่า.
- ใช้ `ui-ux-pro-max` ตรวจ source hierarchy/tooltip/contrast โดยคง geometry, Chakra Petch, Day/Night และ HUB/DUAL surface เดิม.
- Validation ผ่าน frontend tests `444/444`, production build, database audit ของ Registration Correction ทั้งหมด และ `git diff --check`; AA1007 เป็น evidence-EOM case เดียวและถูกซ่อมเป็น `34.8 / 35.7 / -0.9 / 0.975` แล้ว. Build คง warning เดิมเรื่อง Browserslist data กับ bundle chunk size.

## 2026-12-01 | frontend/database/docs | stop Precision Registration before evidence EOM

- แก้ Precision Registration worksheet resolver ให้ใช้ EOM label กลางและหยุดก่อนทั้ง `จภ.` กับ `บันทึกหลักฐานฯ/จภ.` จึงไม่อ่าน Fire Data ที่ mirror อยู่ในแถวปิดภารกิจมาแทนแถวยิงจริงสุดท้าย.
- เพิ่ม regression จาก AA1007: Elev `605` ต้องอ้างฐาน Cell `208`, TI Cell `213` ค่า `35.7`; ห้ามอ้างฐาน Cell `224` / TI Cell `229` ค่า `34.8` ของแถว EOM.
- ซ่อม saved Registration Correction ของ AA1007 เฉพาะ record ที่มี guard ตรงกับ source เดิม ให้ `DHD TI` และ `TI @ ELEV` เป็น `35.7` พร้อมย้าย source metadata กลับไปยังแถวยิงจริง โดยคง correction id และ worksheet input เดิม.
- Validation ผ่าน frontend tests `436/436`, actual-sheet resolver audit ของ AA1007, production build และ `git diff --check`; build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-12-01 | frontend/docs | recolor Precision Registration detail modal

- เปลี่ยน Precision Registration detail modal ที่ใช้ร่วมกันใน HUB/DUAL จากกรอบ/หัวข้อ olive-yellow เป็น tactical-green surface, green frame/divider/title/label และ neon-green สำหรับ segmented selection กับปุ่ม `บันทึกตัวแก้`; ถอด text glow และเพิ่ม `aria-pressed`/focus-visible ให้ control.
- คง yellow semantic เฉพาะ firing-data value ใน worksheet/Lazy Z และคง cyan สำหรับเส้น diagram เพื่อให้โครงสร้าง, interaction และข้อมูลยิงแยกกันชัด; เพิ่ม token Day/Night ชุดเดียวกันและ touch target 44px บน mobile/coarse pointer.
- ใช้ `ui-ux-pro-max` ตรวจ hierarchy, contrast, color-only state และ responsive parity โดยยึด Chakra Petch กับ semantic token ของระบบเหนือ palette/font ทั่วไปจาก skill.
- Visual QA ผ่าน HUB modal ทั้ง Night/Day และคืนหน้าจอเป็น Night พร้อมเปิด Precision Registration ไว้ตามเดิม; contrast ต่ำสุด `6.38:1` ใน Day muted text และ active black-on-green `13.52:1`.
- Validation ผ่าน frontend tests `435/435`, production build, color audit และ `git diff --check`; build คง warning เดิมเรื่อง Browserslist data กับ bundle chunk size.

## 2026-12-01 | frontend/docs | align Firing Plan shot crosses to scale

- เอาเครื่องหมาย `+` ที่มองเห็นออกจาก `above the scale` และเปลี่ยนคำแนะนำใน empty state เป็นการเลือกขีดเวลาบนสเกล โดยไม่กระทบ workflow เลือกเป้าหมาย.
- ย้ายพื้นที่คลิกของแต่ละ tick มาที่จุดตัดสเกลและคง hit area `44×44px`, accessible name, keyboard navigation และ focus ring ไว้ แม้ไม่มี plus glyph.
- ย้ายกากบาทแดงของทุกนัดจากแถวใต้สเกลขึ้นมากึ่งกลาง `vertical tick × horizontal baseline` ด้วยพิกัดแกนเดียวกับ baseline/target bracket จึงไม่เหลื่อมหรือคลาดครึ่งเส้น.
- ใช้ `ui-ux-pro-max` ตรวจ chart clutter, direct interaction, touch target และ focus accessibility โดยคง Chakra Petch กับ semantic tokens ของระบบ. Visual QA ผ่าน Night/Day และคืนหน้าจอเป็น Night หลังตรวจ.
- Validation ผ่าน frontend tests `428/428`, production build, color audit และ `git diff --check`; build คง warning เดิมเรื่อง Browserslist data กับ bundle chunk size.

## 2026-12-01 | frontend/backend/database/docs | Firing Plan H-hour scale

- เอาช่องอัตราการยิงออกจาก `DETAIL` และล็อกค่าทั้ง frontend projection, API/service และฐานข้อมูลไว้ที่ `3` นัด/นาที; migration ปรับแผนเดิมและเพิ่ม check constraint ไม่ให้เก็บค่าอื่น.
- เพิ่ม `เวลา น.` เป็น timestamp กลางของแผนที่บันทึกจริงและต้องอยู่ภายในห้วงเริ่ม–สิ้นสุด; migration เติมค่าแผนเดิมด้วย midpoint แบบนาทีเต็ม และ helper รองรับห้วงเวลาข้ามเที่ยงคืน.
- แสดง offset ใต้ `เวลาเริ่ม`/`เวลาสิ้นสุด` เป็นแดงนีออน (`น-10`, `น`, `น+10`) โดยค่า absolute ภายใน textbox ยังเป็นสีขาว และเปลี่ยน major timeline label เป็นสเกล H-hour เดียวกัน.
- เปลี่ยน baseline/tick ของตารางก้างปลาเป็นเทาจาง แล้ววาดช่วงเป้าหมายเขียวนีออนด้วยพิกัด tick/baseline ชุดเดียวกันทั้งเส้นนอนและขอบเริ่ม–จบ เพื่อให้เส้นทับตรงกันโดยไม่เหลื่อม.
- ใช้ `ui-ux-pro-max` ตรวจ direct labeling, label/input/helper hierarchy, chart salience, semantic color และ Day/Night parity โดยคง Chakra Petch กับ token ของระบบ. Visual QA ผ่านทั้ง Night/Day และคืนหน้าจอเป็น Night หลังตรวจ; contrast ของ relative red ผ่าน `6.86:1` Night และ `8.38:1` Day.
- Validation ผ่าน Firing Plan frontend tests `8/8`, frontend tests `428/428`, backend schedule tests `7/7`, backend tests `306/306`, Prisma validate/migration status `44` รายการ, route load, production build, color audit, database audit และ `git diff --check`. Build คง warning เดิมเรื่อง Browserslist data กับ bundle chunk size.

## 2026-12-01 | frontend/docs | Firing Plan neon-green and white input hierarchy

- เปลี่ยน Firing Plan ทั้ง HUB panel, editor/choice/special/confirm modal, form, timeline และ scrollbar ให้ใช้ tactical/neon-green presentation โดยไม่มี yellow token ใน Firing Plan stylesheet; คง cyan เฉพาะ `COMPUTING` และ red สำหรับ error/destructive/shot marks.
- แยก hierarchy ตามภาพอ้างอิง: field label ใช้ muted green, ค่าใน input/select/read-only field ใช้ white และ computed value นอก textbox ใช้ neon green. เพิ่ม global semantic `--fdc-input-value-*`; Day mode ใช้ dark-green input surface เพื่อให้ข้อความขาวอ่านได้โดยไม่เปลี่ยนพื้น tonal-green ของหน้าหลัก.
- ทำให้ shared Modal รับ frame/accent/title/header ผ่าน optional CSS custom properties โดยค่าเริ่มต้นของ modal อื่นไม่เปลี่ยน จากนั้นกำหนด green semantic เฉพาะ Firing Plan; กรอบ HUB panel และ selected timeline ใช้ dark-green mapping ใน Day เพื่อรักษา contrast.
- ใช้ `ui-ux-pro-max` ตรวจ label/value hierarchy, focus/touch target, semantic state, Day/Night contrast และ visual parity โดยคง Chakra Petch และ design tokens ของ repository เหนือคำแนะนำ font/palette ทั่วไปจาก skill.
- Contrast ผ่าน WCAG AA: Night label `7.39:1`, Night textbox value `19.23:1`, Day label `6.38:1`, Day textbox value `10.43:1` และ Day selected timeline `6.82:1`. Visual QA ผ่านทั้ง Night/Day และคืนหน้าจอเป็น Night หลังตรวจ.
- Validation ผ่าน frontend tests `426/426`, production build, color audit และ `git diff --check`; build คง warning เดิมเรื่อง Browserslist data กับ bundle chunk size.

## 2026-11-30 | frontend/docs | replace Firing Plan UX/UI with system design

- แทน presentation เดิมของ Firing Plan ทั้ง HUB panel, editor modal, target picker, Computation และ Planning Special Correction ด้วย shared `HubPanel`/`Modal`, Chakra Petch และ semantic tokens ของระบบ โดยคง business logic, API, persistence และสูตรคำนวณเดิม.
- ลบ local Firing Plan palette/token remap และ text glow; ใช้ yellow สำหรับ base surface/value, neon green สำหรับ active/selected/primary/success, cyan สำหรับ `COMPUTING` และ red สำหรับ error/destructive พร้อม icon/text ไม่พึ่งสีอย่างเดียว.
- เปลี่ยนการลบแผน/engagement จาก native `window.confirm` เป็น confirmation modal ของระบบที่ focus ปุ่มยกเลิกก่อน, รองรับ keyboard/focus stack และ disabled state ระหว่างดำเนินการ.
- ปรับ responsive contract: desktop สองคอลัมน์, tablet stacked, mobile fullscreen + safe-area, timeline scroll ภายในตัวเอง และ Planning Special Correction แปลงตารางเป็น per-gun cards พร้อม touch target อย่างน้อย 44px.
- ลบ `FiringPlanDemoPanel.jsx/.css` ที่ไม่ถูกใช้งานแล้ว และอัปเดตกฎใน `firingplan.md`, wiki mirror กับ `responsive-web.md` ให้เป็น contract ของระบบเดียวกัน.
- ใช้ `ui-ux-pro-max` ตรวจ hierarchy, semantic color, focus/touch target, modal overflow และ responsive behavior โดยให้ design tokens ของ repository มีลำดับเหนือ palette/font ทั่วไปจาก skill.
- Validation ผ่าน Firing Plan tests `6/6`, frontend tests `426/426`, color audit, production build และ `git diff --check`; visual QA ผ่าน Night desktop และ iPhone SE สำหรับ panel, Detail/TGT List/Computation, timeline, Special Correction mobile cards และ delete confirmation. Build คง warning เดิมเรื่อง Browserslist data กับ bundle chunk size.

## 2026-11-30 | frontend/docs | move Firing Plan target controls into Computation

- ย้าย target identity context, `ขีดเริ่ม`, `ยิงนาน (นาที)`, clamped notice และปุ่มลบของ engagement ที่เลือกจากแถวใต้ timeline เข้าแท็บ `COMPUTATION` ใน rail ซ้าย.
- ฝั่ง timeline เหลือเฉพาะสเกล, target bracket, total-round circle, จุดยิงและเวลายิง; ไม่สร้าง editor row หรือ nested surface ใต้สเกล.
- Control ใน rail ใช้กริดสอง input + destructive action, label ชัดเจน, touch target 44px และ disabled state ระหว่างบันทึก โดยคง API/computation workflow เดิม.
- ย้าย horizontal scrollbar ไปชิด footer ของ right workspace และรองรับ mouse wheel เพื่อเลื่อน timeline แนวนอน; เมื่อถึงขอบซ้าย/ขวาจะคืน wheel ให้ modal/page scroll ตามปกติ.
- ตัด header ซ้ำในแท็บ `DETAIL` (`PLAN PARAMETERS`, ชื่อแผน และคำอธิบาย) เพื่อให้ rail เริ่มที่ field grid ทันที; ชื่อแผนยังอยู่ใน input และ modal title เดิม.
- ใช้ `ui-ux-pro-max` ตรวจ form grouping, destructive-action separation และ responsive rail density โดยคง Chakra Petch กับ semantic tokens ของ repository.
- Validation ผ่าน frontend tests `424/424`, color audit, production build และ visual QA ของ Night desktop สำหรับ `DETAIL`, `COMPUTATION` และ footer scrollbar. Wheel handler ผ่าน compile/code review; ไม่ได้จับภาพผล wheel รอบสุดท้ายเพราะ Chrome มีการใช้งานพร้อมกัน. Build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-30 | frontend/docs | Firing Plan single-surface timeline and header mode switch

- ย้ายตัวสลับ `TARGET & CFF SUMMARY / FIRING PLAN` จาก toggle ก้อนใหญ่เหนือ panel ไปเป็น segmented control แบบ compact ใน header ของ panel ที่กำลังแสดง โดยคง preference ต่อ User+Scenario และไม่เปลี่ยน Observer/DUAL.
- ลด editor timeline เป็น single surface: ตัด `FIRING TIMELINE`, ชื่อแผน, สรุปหน่วย/อัตรา/ระยะเวลา และ legend ออกจากฝั่งขวา; หมายเลขเป้าหมายอยู่เหนือขีด bracket เขียวนีออนแบบโปร่ง และยอดนัดรวมกลับมาอยู่ในวงกลมใต้ bracket ส่วนจุดยิง `×` กับเวลายิงคงอยู่บนสเกลเดียวกัน.
- ถอด lane/card ซ้อนจากภาพ timeline; ขีดใหญ่รายนาทียังคงขีดย่อยตามอัตราการยิงระหว่างกัน และ marker editor ใช้ divider ภายใน surface เดียวแทนกรอบ card ซ้อน.
- ใช้ `ui-ux-pro-max` ตรวจ direct labeling, focus/touch target, restrained chart density และ responsive behavior โดยคง Chakra Petch กับ semantic tokens ของ repository แทน font/palette ทั่วไปจาก skill.
- Validation ผ่าน frontend tests `424/424`, color audit, production build และ visual QA ของ Night desktop timeline. Header switch ผ่าน compile/code review; ไม่ได้ตรวจภาพหลังปิด modal รวมถึง Day/mobile เพราะ Chrome มีการใช้งานพร้อมกันระหว่างตรวจรับ. Build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-30 | frontend/docs | Firing Plan hierarchy, compute action and shot timing

- ปรับเฉพาะ Firing Plan surface โดยไม่แก้ global typography หรือ color tokens: แยก visual hierarchy ด้วย Chakra Petch, neutral surfaces และจำกัด neon green ไว้ที่ active tab, selection, primary action และ success state.
- ขยาย editor modal เป็น `90vw`; ย้ายข้อมูลแผนตั้งแต่ชื่อแผนถึงระยะเวลาไว้ใน rail ซ้าย พร้อม header tabs `DETAIL / TGT LIST / COMPUTATION` และให้ timeline อยู่ฝั่งขวา โดย mobile ยังคง fullscreen/stacked layout.
- เพิ่มปุ่ม `COMPUTE FIRING DATA` ที่มองเห็นได้ใน Computation tab โดยคง auto-compute/debounced persistence เดิม และแสดงสถานะ compute/error ด้วยข้อความควบคู่สี.
- เพิ่มเวลายิงของแต่ละนัดบน timeline จากสูตร `เวลาจุดตัด - เวลาแล่น`; เวลาแล่นใช้ผล Table F ใน computation snapshot และแสดง placeholder เมื่อยังไม่มีค่าแทนการสมมติข้อมูล.
- ใช้ `ui-ux-pro-max` ตรวจ typography hierarchy, restrained semantic color, focus/touch target และ responsive parity. Validation ผ่าน frontend tests `424/424`, color audit และ production build; build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-30 | frontend/docs | Special Correction pending-strip color repair

- แก้ `PRIMARY COMPUTATION` เมื่อเปิด Special Correction: ถอด yellow fill และ yellow text glow จากแถบรายปืน `NEED APPLY`; ใช้ tactical-green surface, neon-green status text และ theme-aware border/label แทน.
- คง yellow เฉพาะ firing-data value และเปลี่ยน lateral cyan เป็น semantic token เพื่ออ่านได้ทั้ง Day/Night; shared CSS ทำให้ HUB/DUAL และ responsive consumers ใช้สีเดียวกันโดยไม่เปลี่ยน workflow หรือ computation logic.
- ใช้ `ui-ux-pro-max` ตรวจ semantic color, contrast, color-not-only และ cross-surface parity; คง Chakra Petch ตาม `fontset.md`.
- Validation ผ่าน production build, color audit และ `git diff --check`; `NEED APPLY` contrast ที่จุด gradient เข้มสุดผ่าน WCAG AA: Night `9.52:1`, Day `6.52:1`.

## 2026-11-30 | backend/database/docs | align Firing Plan engagement schema

- แก้ Prisma schema drift ที่ผูก `FiringPlanEngagement` เข้ากับ `Observer` โดยไม่ตั้งใจ จน generated client พยายามอ่านคอลัมน์ `firing_plan_engagements.observerId` ที่ migration และฐานข้อมูลไม่มี.
- ตัด relation/field `Observer` และ `observerId` ออกจาก engagement แล้วกำหนด inverse relation ที่ `Position.firingPlanEngagements` ให้ตรงกับ contract เดิม: หนึ่ง engagement เลือกเป้าหมายจาก `FireMission` หรือ `Position` เท่านั้น.
- ไม่เพิ่ม migration ชดเชยเพราะฐานข้อมูลถูกต้องอยู่แล้ว; format/validate/generate Prisma Client ใหม่, ตรวจ migration status 42 รายการว่า up to date, query Firing Plan พร้อม engagements ผ่าน PostgreSQL จริง และทดสอบ `firingPlan.create()` พร้อม include ภายใน transaction ที่ rollback สำเร็จโดยไม่มีข้อมูล probe ค้าง.
- Validation ผ่าน backend tests `305/305`, route load และ generated-client schema audit.

## 2026-11-30 | frontend/docs | neon-green Firing Plan palette

- เปลี่ยน Firing Plan ทั้ง HUB panel, toggle, record, modal, form, timeline, engagement, target picker, computation rail และ planning special workspace จาก yellow/blue/cyan-heavy palette เป็น tactical green surface + neon-green interaction system.
- Primary CTA, selected tab/engagement, plus controls, total-round circle, focus/hover/pressed states ใช้ shared prominent green tokens; คงแดงเฉพาะ destructive/error/shot-cross และคง cyan เฉพาะสถานะจริง `COMPUTING` ตาม Primary Computation state machine.
- เพิ่ม local semantic token remap สำหรับ Night/Day โดยไม่กระทบ panel อื่น, typography, geometry, workflow หรือ API. ใช้ `ui-ux-pro-max` ตรวจ color-not-only, contrast, 44px targets และ interaction-state parity.

## 2026-11-30 | frontend/backend/database/docs | production HUB Firing Plan

- แทน demo เดิมด้วย Firing Plan แบบ Scenario-persisted ใน HUB: toggle ร่วมพื้นที่ `TARGET & CFF SUMMARY`, record list เรียง upcoming/past, modal metadata, timeline ก้างปลาที่มี major/minor tick ตามอัตรายิง, visible plus ทุก tick, drag-to-snap และ circled total rounds.
- เพิ่ม Prisma models/migration สำหรับ plan, engagement และ planning-only Special Correction batch; ใช้ integer tick, endpoint-inclusive shot count, requested/effective duration projection, rate/duration bounds, same-unit schedule conflict และระยะห่างเป้าหมายอย่างน้อย 1 นาที.
- เพิ่ม REST API พร้อม Scenario/FDC authority, read-only role support, last-write-wins auto-save, source fingerprint/STALE projection, isolated Primary Computation controls/output และ planning Special Correction modes/sources/per-gun results โดยไม่เขียน Mission, Fire Order, Firing Sheet หรือ Gunline.
- บล็อกการลบ Unit/FP/CFF/manual target ที่ยังถูก plan อ้างถึง; `Clear Targets` ลบ Firing Plans ก่อนใน transaction เดียวกันและรายงาน `summary.firingPlans`. แผนใหม่ที่ไม่มีเป้าหมายถูกลบเมื่อปิด และการลบ engagement สุดท้ายถามลบทั้งแผน.
- Responsive editor ใช้ two-column desktop, fullscreen/nested picker บน mobile, horizontal scroll ภายใน timeline, 44px controls, Chakra Petch, Day/Night tokens, focus/disabled semantics และ reduced-motion parity. Toggle จำต่อ User+Scenario; Observer ไม่มี toggle และ DUAL ไม่เปลี่ยน.
- เพิ่มกฎ `firingplan.md` + wiki mirror พร้อมอัปเดต schema, responsive, cleanup, Fire Mission Processing และ index. Validation: Prisma schema valid/client generated, backend schedule tests 6/6, frontend tests 423/423 และ production buildผ่าน; build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-30 | frontend/docs | selectable realtime Alert sounds

- เพิ่ม shared Alert Sound system แบบ Web Audio โดยไม่เพิ่ม audio asset, network request, backend payload หรือ listener/polling ใหม่; มีเสียงปิ๊ง 10 แบบ พร้อมเปิด/ปิด ปรับระดับ และกดลองฟัง. กำหนดค่าเริ่มต้นทั้งระบบเป็นตัวเลือก `03 ดิจิทัล` โดยยังคง preference ที่ผู้ใช้เลือกและบันทึกไว้เองแล้ว.
- เพิ่มปุ่มตั้งค่าเสียงใน Scenario List, HUB, DUAL, Classic, Admin, Gun/XO, Observer และ Commander Entity; modal ใช้ Chakra Petch, semantic colors, keyboard focus, touch target และ responsive 1/2-column layout เดียวกันทั้ง Day/Night.
- ต่อเสียงเฉพาะ socket event ใหม่ที่ผ่าน routing ของ surface ปัจจุบันสำหรับ CFF/Observer/Operational/Gun/FIRE; pending REST load ตอน mount/refresh/reconnect/visibility restore ไม่เล่นเสียงย้อนหลัง. Stable alert + revision เดียวกันดังครั้งเดียวโดยไม่ผูก delivery station จึงไม่ดังซ้ำจาก DUAL หลาย panel หรือ WATCH/ACTION delivery.
- ค่าเสียงเก็บเฉพาะ browser/device ใน `localStorage`; Web Audio unlock จาก user gesture และข้ามอย่างปลอดภัยเมื่อ browser ยัง block autoplay โดยไม่รบกวน card/ACK. ใช้ `ui-ux-pro-max` ตรวจ modal hierarchy, 44px touch targets, keyboard/focus, responsive และ Day/Night parity.
- Validation ผ่าน frontend tests `408/408` และ production build; build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-30 | frontend/backend/docs | CFF Higher-chain isolation and DUAL branch placement

- เปลี่ยน `NEW CFF` attention จาก Destination subtree เป็น exact Destination + Higher ancestor chain ให้ตรงกับ persistent CFF Alert; Owner ของ Lower/descendant/sibling ไม่เห็น cue ของกิ่งอื่น และ DUAL ตรวจทั้ง recipient station กับ Owner จริงโดยไม่อิง focused side.
- แก้ CFF pending ของ Higher FDO ไม่ให้สร้าง requested Lower `ACTION` proxy ซ้ำกับ owned Higher `WATCH`; Higher ACK เฉพาะ delivery ของตนและไม่ปิด ACTION ของ Lower Owner.
- วาง CFF Higher WATCH ที่ panel ของ Destination branch ก่อน delivery FDC และ suppress delivery ซ้ำของ source เดียวกัน จึงทำให้ CFF ไป มว.2 แสดงเฉพาะ panel มว.2 ไม่ขึ้น มว.1; direct Owner ACTION ยังคง full-page ตามเดิม.
- เพิ่ม ancestor traversal แบบ cycle-safe และ regression tests สำหรับ Higher, มว.1, มว.2, sibling, multi-owner, DUAL proxy และ source deduplication. Validation ผ่าน frontend tests `404/404`, backend tests `296/296` และ production build; build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-30 | frontend/docs | neon-green Gunline assignment borders

- เปลี่ยนกรอบ Gunline Status ของปืนที่ต้องยิง (เส้นทึบ) และปืนบรรจุรอ (เส้นประ) จาก yellow/olive เป็น shared neon-green computation semantic ทั้ง HUB/DUAL และ Day/Night.
- คงรูปแบบ solid/dashed, สถานะ READY/NOT READY/HOLD/FIRED, geometry, touch target, control permission และ Gunline workflow เดิม จึงยังแยกความหมายได้โดยไม่พึ่งสีเพียงอย่างเดียว.
- ใช้ `ui-ux-pro-max` ตรวจ semantic color, color-not-only และ responsive parity โดยคง Chakra Petch และไม่เพิ่ม glow ใหม่.
- Validation ผ่าน `gunlineSimulation.test.js` 5/5, production build, color audit, `git diff --check` และตรวจภาพจริงใน DUAL ทั้ง Night/Day; คืนหน้าจอผู้ใช้เป็น Night หลังตรวจเสร็จ.

## 2026-11-30 | frontend/docs | tactical-green Firing Sheet record header

- เปลี่ยนพื้นหัวตาราง Record ของ Firing Sheet (Cell 128–143 / `.worksheet-header`) จาก yellow/brown raised surface เป็น semantic tactical green: Night ใช้ deep green และ Day ใช้ tonal green พร้อมคง contrast ของข้อความและไม่เพิ่ม glow.
- ใช้ selector กลางชุดเดียวกับ Normal/Mass Fire worksheet จึงครอบคลุม HUB, DUAL, Classic, Desktop/Tablet/Mobile และ Day/Night โดยไม่เปลี่ยน A–U grid, cell number, data mapping, computation, API, persistence, print geometry หรือ scroll behavior.
- ใช้ `ui-ux-pro-max` ตรวจ dense-table contrast และ responsive parity โดยคง Chakra Petch และ semantic token ของ repository.
- Validation ผ่าน frontend tests `397/397`, production build, yellow-family audit, `git diff --check` และ browser visual verification ของ Firing Sheet ใน DUAL ทั้ง Night/Day; ปิด modal และคืนหน้าจอเป็น DUAL Night แล้ว. Build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-30 | frontend/docs | Thai Primary controls and Firing Point action colors

- ปรับ Firing Point action ทั้ง HUB/DUAL เป็นภาษาไทย: `แก้ไข` ใช้ blue family, `ใช้งาน` ใช้ green outline/tint และ `ใช้งานอยู่` ใช้ full neon-green/black; เพิ่ม `aria-pressed` และแก้ specificity ไม่ให้ row hover ดึงปุ่มกลับเป็นสีเหลือง.
- ปรับ control row บนสุดของ `PRIMARY COMPUTATION` ให้ใช้คำไทย `ส่วนบรรจุ`, `มุมยิง`, `ชนิดกระสุน`, `ชนวน`, `ตัวแก้พิเศษ`, ค่า charge เป็น `บจ. N` และสถานะเป็น `เปิด/ปิด`; localize charge picker ที่เกี่ยวข้องด้วยคำชุดเดียวกัน.
- เมื่อ Firing Unit selector อยู่ภายนอก panel ให้ 5 controls span เต็มความกว้างเท่ากันและจัดค่ากึ่งกลางกล่อง. Tablet คง 5 ช่องเมื่อกว้างกว่า `767px`; mobile reflow 2 คอลัมน์และให้ช่องสุดท้าย span เต็มแถว. ครอบคลุม HUB/DUAL, editable/read-only และ Day/Night โดยไม่เปลี่ยน computation, workflow, API หรือ persisted mission data.
- ใช้ `ui-ux-pro-max` ตรวจ semantic color, focus/hover, contrast และ responsive parity โดยคง Chakra Petch. Validation ผ่าน frontend tests `396/396`, production build, yellow-family audit, `git diff --check` และ browser visual verification ของ HUB/DUAL; คืนหน้าจอทดสอบเป็น DUAL แล้ว. Build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-30 | frontend/docs | firing-unit selection and Observer lifecycle colors

- ปรับปุ่มเลือกหน่วยยิงที่ใช้ร่วมกันทั้ง HUB และ DUAL: เมื่อยังไม่เลือกแสดง `เลือกหน่วยยิง` บนพื้นแดงนีออนพร้อมตัวอักษรดำ; เมื่อเลือกแล้วเปลี่ยนเป็นพื้นเขียวนีออนพร้อมชื่อหน่วยและตัวอักษรดำ. ฝั่ง DUAL CONTROL ใช้ modal selector ชุดเดียวกับ HUB และ DUAL MIRROR แสดงสถานะแบบ read-only ให้ตรงกัน.
- ปรับ Observer CFF drawer ให้ record ที่เลือกใช้พื้นเขียวนีออน/ตัวอักษรดำโดยไม่มี yellow glow, `FIRE ORDER ISSUED` ใช้ green lifecycle state และ `EOM` ใช้พื้นแดงนีออน/ตัวอักษรดำเพื่อแยก terminal state อย่างชัดเจน.
- แก้ข้อความใน modal `การปฏิบัติต่อไป` ที่เคยดำจนอ่านไม่ออก: ตัวเลือกปกติอ่านได้บนพื้นมืด, ตัวเลือกที่เลือกเป็นเขียวนีออน และ `จบภารกิจ` ที่เลือกเป็นแดงนีออน; ปุ่มเปิด modal เปลี่ยนจากเหลืองเป็นเขียวนีออน.
- คง Chakra Petch, focus/hover/disabled semantics, Day/Night และ responsive parity โดยไม่เปลี่ยน computation, API, payload หรือ persisted mission data. ใช้ `ui-ux-pro-max` ตรวจ contrast, state hierarchy และ color-not-only; validation ผ่าน frontend tests `394/394`, production build, yellow-family audit, `git diff --check` และ browser visual verification สำหรับ HUB/DUAL selection transition แล้วคืนค่าข้อมูลทดสอบเป็นเดิม.

## 2026-11-30 | frontend/docs | green waiting, hierarchy, Target List and interaction states

- เปลี่ยน FDC hierarchy station nodes จากพื้นเหลืองทึบเป็น dark tonal green พร้อม neon-green accent edge และข้อความแยกชั้นโดยไม่มี text glow; active tab `FDC / FIRE STATION` ใช้ neon-green surface กับ foreground สีดำครบทั้ง eyebrow, title, description, icon และ count.
- เปลี่ยน shared waiting states ของ `FIRE MISSION PROCESSING`, `PRIMARY COMPUTATION`, `SAFETY - T` และ `GUNLINE STATUS` ใน HUB/DUAL เป็น green waiting surface พร้อมยืด empty state ให้เต็ม panel; ไม่เปลี่ยน workflow, calculation, API หรือ persisted state.
- เปลี่ยน Target List modal record ที่เลือกจาก yellow block/glow เป็น full neon-green + black foreground และเปลี่ยน hover/focus ของ record ที่ยังไม่เลือกเป็น green tint; ครอบคลุม Night/Day และ responsive modal เดียวกันทุก mode.
- ถอด yellow hover ออกจาก Correction selector, ทำ CFF/Target summary divider เป็นเส้นเหลืองนีออน 1px เส้นเดียว และคง semantic สีเหลืองไว้เฉพาะ firing-data/warning divider ตามบทบาท.
- ใช้ `ui-ux-pro-max` ตรวจ selected/waiting hierarchy, contrast และ state parity โดยคง Chakra Petch. Validation: frontend tests `393/393`, production build, yellow-family audit, `git diff --check` และ browser visual verification ผ่านสำหรับ HUB/DUAL waiting states, Unit Detail, FDC hierarchy และ Target List ทั้ง Night/Day; build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-30 | frontend/docs | remove DUAL CFF pairing cue

- เอาป้าย `SELECT RIGHT CFF`, `SELECT LEFT CFF`, `MATCH RIGHT CFF`, `MATCH LEFT CFF` และกรอบ cue/mismatch ออกจาก CFF LIST ทั้งสองฝั่งของ DUAL; แถวรายการกลับมาใช้ selected state ปกติโดยไม่มี overlay หรือพื้นที่แทรก.
- คงกฎ exact `Unit + FP + CFF`, การตรวจว่าทั้งสองฝั่งเลือก CFF เดียวกัน และ readiness guard ก่อนเปิด DUAL Special Correction เดิมทั้งหมด; ไม่มีการเปลี่ยน computation, API, payload หรือ persisted state.
- ใช้ `ui-ux-pro-max` ตรวจ information hierarchy ของ dense dashboard โดยคง Chakra Petch และ semantic selected row ของระบบเดิม. Validation: frontend tests `393/393`, production build, yellow-family audit, browser visual verification ใน DUAL ที่ LEFT=`AA1061` และ RIGHT=`AA1062` (mismatch จริง) และ `git diff --check` ผ่าน; build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-30 | frontend/docs | Primary Computation feedback and crisp green readiness

- เพิ่ม feedback state ให้ shared `PRIMARY COMPUTATION` ทั้ง HUB/DUAL: actual Firing Table load แสดง `COMPUTING` + cyan border pulse, synchronous recalculation แสดง `UPDATED` + neon-green flash 1.1 วินาที, issued state แสดง `READY` green คงที่ และ EOM คงแดง. DUAL MIRROR ไม่สร้าง transient compute ปลอมและใช้ issued lifecycle เท่านั้น.
- จำกัด glow ไว้ที่ border/surface, เพิ่ม icon + `aria-live` text เพื่อไม่พึ่งสี และปิด animation ภายใต้ `prefers-reduced-motion`; ไม่เปลี่ยน calculation, timing, payload, issued snapshot หรือ persisted state.
- ปรับ `GUNLINE STATUS` READY เป็น neon-green border/text แบบไม่มี text glow และเปลี่ยน `FFE/GRD` ใน CFF list เป็น green text แบบคมไม่มี glow ทั้ง HUB/DUAL; selected row ยังคง green fill + black foreground. Day ใช้ tonal green/cyan ที่ผ่าน contrast.
- ใช้ `ui-ux-pro-max` ตรวจ loading/success feedback, color-not-only และ reduced motion โดยคง Chakra Petch ตาม repo. Yellow-family audit พบ warm literal 2 จุดใน Target Clear surface ที่มีอยู่ใน working tree จึง normalize เป็น semantic token แล้ว audit ผ่าน. Validation: frontend tests `393/393`, production build และ `git diff --check` ผ่าน; browser visual verification ถูก block เพราะ live Scenario ตอบ `โหลด Scenario ไม่ได้ Internal server error`, จึงตรวจ source/cascade/responsive contract แทน. Build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-30 | frontend/docs | neon-green navigation and HUB/DUAL selectors

- แยก interaction semantic ออกจาก yellow data/warning semantic: App Header, Classic sidebar, display mode, Unit Detail, generic navigation tabs, HUB preview และ Admin status tabs ใช้ shared `--fdc-nav-*` neon-green family ทั้ง Night/Day; modal ที่เปิดอยู่ส่ง active state กลับปุ่ม Header พร้อม `aria-pressed`.
- เปลี่ยน `Hip Shoot` เป็น full neon-green action ทั้ง HUB/DUAL และเปลี่ยน toggle `CFF / TGT` ที่ใช้ร่วมกันทั้งสอง surface เป็น active พื้นเขียว/ตัวดำ พร้อม hover/focus/selected state ที่ไม่พึ่งสีอย่างเดียว.
- ถอด global yellow hover ออกจากปุ่ม action ใน CFF Detail และ Primary Computation: edit คง blue family, save/positive คง green family, Fire Order/cancel/destructive คง red family และ neutral คง olive/neutral ทั้ง HUB/DUAL, Night/Day และ responsive layout ที่ใช้ class กลางเดียวกัน.
- เปลี่ยน selected Record ใน `CFF/TGT LIST` จาก yellow surface/glow เป็น full neon-green surface + black foreground โดยไม่มี yellow glow; unselected hover ใช้ green tint และ `aria-current` เดิมยังประกาศสถานะ.
- เปลี่ยน Special Correction source ที่เลือก, `FIRE DATA` และ Apply-ready จาก yellow interaction เป็น full neon-green/black; source ที่ applied แต่ไม่ active ใช้ green tint และ source toggle เพิ่ม `aria-pressed`/accessible `APPLIED` state.
- เพิ่ม standing rule `Design Change Parity` ใน canonical Frontend SOP, `AGENTS.md` และ responsive rule: งาน design ต้องตรวจ HUB, DUAL, shared consumers, Desktop/Tablet/Mobile และ Day/Night โดยภาพตัวอย่างไม่ใช่ขอบเขตอัตโนมัติ.
- คงสีเหลืองสำหรับ firing data, HOLD และ warning; คง danger/error/EOM เป็นแดง และไม่เปลี่ยน calculation, modal workflow, layout, API หรือ persisted state.
- Validation: frontend tests `392/392`, production build, yellow-family audit และ `git diff --check` ผ่าน; browser visual verification ผ่าน HUB/DUAL ทั้ง Night/Day สำหรับ selected Record, Special Correction source และ `FIRE DATA`, แล้วคืนหน้าจอเป็น HUB Night. Responsive device layouts ใช้ shared selectors เดียวกันและไม่มี media override สีแยก.

## 2026-11-30 | frontend | restrained Primary Computation yellow

- คืน presentation ของ `PRIMARY COMPUTATION` สถานะ linked-ready เป็น dark tonal surface: ใช้ yellow family เฉพาะ label/value/border และลด outer/block glow จาก solid accent เป็น controlled alpha; Correction และ firing outputs ไม่ใช้พื้น `#FFD400` ทึบแล้ว.
- Day ใช้ `yellow-surface/surface-raised` กับ foreground ที่ผ่าน WCAG AA แทน accent fill; คง CHG neon-green, Special Correction ON/OFF, inactive blocks, layout, calculation, Fire Order workflow และ persisted state เดิม.

## 2026-11-30 | frontend | neon-green Firing Unit selection

- เปลี่ยนเฉพาะ hover/selected state ของ HUB modal `เลือกหน่วยยิง / FIRING UNIT` จาก yellow accent เป็น semantic neon-green `prominent` family พร้อม dark foreground, green focus ring และ controlled glow; คง check icon กับ `aria-selected` เพื่อไม่พึ่งสีอย่างเดียว.
- คง layout, touch target, keyboard/focus behavior, firing-unit selection logic, API และ persisted scenario state เดิม; รองรับทั้ง Night/Day และ reduced-motion ตาม modal contract.
- Frontend full suite ผ่าน `392/392`, production build, yellow-family audit และ `git diff --check` ผ่าน; คู่สี neon-green/dark foreground มี contrast อย่างน้อย `13.52:1`.

## 2026-11-30 | frontend/docs | remove redundant DUAL MIRROR read-only overlay

- เอา overlay `MIRROR · READ ONLY` และข้อความอธิบาย Workspace ออกจาก DUAL ทั้ง LEFT/RIGHT เพื่อไม่ให้บัง Firing Point panel; ลบ CSS ที่ไม่ใช้งานและไม่เหลือ grid gap เพราะ surface เดิมเป็น absolute overlay.
- คง `aria-readonly`, MIRROR mode state, disabled controls และ permission guards สำหรับการควบคุม/ส่งหลักฐานเดิมทั้งหมด. ใช้ `ui-ux-pro-max` ตรวจ information hierarchy โดยให้ Mode control เป็นสถานะเดียวที่มองเห็นและไม่เปลี่ยน Chakra Petch หรือ workflow.
- Frontend full suite ผ่าน `392/392`, production build, browser visual verification ใน MIRROR จริง และ `git diff --check` ผ่าน; build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-30 | frontend/native/specs/docs | global tonal yellow family

- แทนระบบเหลืองสีเดียวด้วย scale `50–950` จากฐาน `#FFD400` และ semantic ตามบทบาท `text/value/border/surface/raised/focus/accent/hover/pressed/on-yellow`; Night/Day ใช้ shade คนละชุดและจำกัด alpha เฉพาะ glow/wash/state layer.
- ย้าย Tailwind/CSS/React/SVG/canvas chart และ Gunline WPF ไปใช้ semantic เดียวกัน พร้อมคืนมิติ Day surfaces, คง success green `#ACF03E`, และปรับแถว CFF/TGT ที่ active (`AA1059 / Observer / FFE / GRD`) จากพื้นเหลืองสดเต็มแถบเป็น raised surface + accent edge + value text.
- ซ่อม current `design-md` specs จาก role ก่อน global collapse แล้ว remap warm family เป็น scale ใหม่; เพิ่ม read-only yellow-family audit ที่ตรวจ legacy token, warm literal, duplicate YAML key และ `{colors.*}` reference โดยถอด auto-fix ที่เดาบทบาทไม่ได้.
- อัปเดต `fontset.md`/wiki mirror และ Safety changelog; ไม่มีการเปลี่ยน calculation, geometry, payload, permission, database หรือ persisted Safety state.
- Validation: frontend tests `392/392`, production build, yellow-family audit และ XAML/SVG XML validation ผ่าน; build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-30 | frontend/docs | DUAL center title toggle and Unit visibility controls

- ย้าย segmented toggle `FIRING CHART / M17` ไปแทน title ของ center panel ทั้งสอง view โดยคงไอคอน Chart, Conduct Safety, M17 mode toggle และ Expand ตามบริบท; ตัด title `FIRING CHART` ที่ซ้ำและ `INPUT · LEFT/RIGHT` ออกจาก header.
- รวมชื่อ Unit กับ action เป็นปุ่มเดียว `ชื่อหน่วย · ซ่อน/แสดง` ทั้ง LEFT/RIGHT และจัดข้อความกึ่งกลาง. สถานะแสดงใช้สี Unit เต็มกับตัวอักษรดำ; สถานะซ่อนใช้พื้นดำกับกรอบ/ข้อความสี Unit พร้อม guard ให้เหลืออย่างน้อยหนึ่ง Unit และ touch target `44px`.
- เพิ่ม reusable custom title slot ให้ `HubPanel` พร้อม accessible dialog label และ responsive full-width segmented toggle บน mobile. ใช้ `ui-ux-pro-max` ตรวจ hierarchy/state/accessibility โดยคง Chakra Petch และสี Unit เดิมตาม repository contract.
- Frontend full suite ผ่าน `392/392`, production build และ browser visual verification ผ่านทั้ง Firing Chart, M17, visible/hidden state และการคืนสถานะแสดงสอง Unit; dev server ต้อง restart หนึ่งครั้งเพื่อ reload Tailwind config ที่เปลี่ยนพร้อมงานสีใน working tree. Build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-29 | frontend/backend/database/docs | Firing Sheet Cell 110 observer message

- เพิ่ม Cell 110 action `ข่าวถึงผู้ตรวจการณ์`: ปุ่มปากกาเปิด composer แบบ single surface สำหรับ Unit, change request, rounds และ target read-only พร้อม confirm ก่อนส่ง; unsent เป็น soft neon red แต่ไม่ block การยิง.
- เพิ่ม canonical `FiringSheet.observerMessage` JSONB และ endpoint scoped ด้วย exact Firing Sheet authority. Normal ส่งตาม `Mission + Unit + FP`; Mass Fire เขียน message เดียวกันแบบ transaction ลง Higher/LEFT/RIGHT sheets และ deduplicate ตอน Observer projection.
- HUB/DUAL CONTROL ใช้ Firing Sheet ที่กำลังเปิดจริง; DUAL MIRROR อ่านอย่างเดียว. หลังส่ง refresh sheets โดยไม่ปิด Firing Sheet หลัก. Observer แสดงข่าวใต้ Fuze เฉพาะ target/execution ที่สัมพันธ์และรับ realtime refreshโดยไม่เปิดเผย worksheet payload.
- เพิ่ม responsive/day/night/focus/reduced-motion styles, backend/frontend pure utility tests และ migration `20261129000100_firing_sheet_observer_message` ซึ่ง apply กับ local database แล้ว. Prisma generate, backend full suite `275/275`, frontend full utility suite `389/389`, production build และ `git diff --check` ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-29 | frontend/docs | selected CHG global neon semantic

- ยก Block `CHG` ที่มี canonical table/charge selection แล้วเป็น semantic กลาง `.fdc-charge-selected`: พื้นเขียวนีออนและตัวอักษร/ไอคอนสีดำทั้ง block เสมอ; placeholder ที่ยังไม่เลือกคง required state เดิม.
- ผูกกฎเดียวกันครบ Classic, HUB และ DUAL ทั้ง editable, locked และ issued read-only พร้อม final cascade override สำหรับ Day/Night จึงไม่ถูก compact selector เฉพาะหน้าทับกลับเป็นพื้นดำ.
- บันทึก contract ใน `fontset.md`, wiki mirror และ `responsive-web.md`; ใช้ `ui-ux-pro-max` ตรวจ semantic contrast โดยคง Chakra Petch/geometry เดิม. Frontend full suite ผ่าน `385/385`, production build และ `git diff --check` ผ่าน; browser visual verification ผ่าน DUAL CHG 6 ทั้ง Night/Day และคืนหน้าจอเป็น Night Modeแล้ว. Build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-29 | frontend/docs | issued gun tag vertical alignment

- ย้าย Tag `#1–#6` ของ issued Special Correction per-gun blocks จากมุมซ้ายบนมาชิดซ้ายกึ่งกลางแนวตั้งทั้ง LEFT/RIGHT โดยคงสองบรรทัด `ท./ย.`, สี data `#acf03e` และ geometry ของ strip เดิม.
- ใช้ `ui-ux-pro-max` ตรวจ compact tag hierarchy และคง Chakra Petch/tabular figures ตาม `fontset.md`; production build, browser visual verification และ `git diff --check` ผ่าน.

## 2026-11-29 | frontend/docs | issued per-gun vertical value alignment

- ตรึง numeric track ของ issued Special Correction per-gun blocks ให้ `ท.` และ `ย.` ใช้ความกว้างเดียวกัน และจัดตัวเลขกึ่งกลาง ทำให้ค่าบรรทัดล่างอยู่ศูนย์กลางตรงกับค่าบรรทัดบนทั้ง LEFT/RIGHT โดยไม่เปลี่ยน Tag `#N` หรือสีข้อมูล.
- ใช้ `ui-ux-pro-max` ตรวจ data alignment และคง Chakra Petch/tabular figures ตาม `fontset.md`; production build, browser visual verification และ `git diff --check` ผ่าน.

## 2026-11-29 | frontend/docs | issued per-gun data color parity

- ปรับ data `ท.` และ `ย.` ใน issued Special Correction per-gun blocks ทั้ง LEFT/RIGHT ให้ใช้ exact neon green `#acf03e` เดียวกับกรอบ โดยคง label และ `#N` เป็นสีขาวและไม่เปลี่ยน geometry/typography.
- ใช้ `ui-ux-pro-max` ตรวจ contrast hierarchy และยึด Chakra Petch/DUAL desktop surface ตาม `fontset.md` กับ `responsive-web.md`; production build, browser visual verification และ `git diff --check` ผ่าน.

## 2026-11-29 | frontend/database/doctrine | whole-mil DFT, compact firing blocks, and Chart/M17 toggle

- ยืนยันจาก TC 3-09.81 Ch.9 Table 9-9 ว่า Table F Drift ต้องอ่าน/express nearest `1 mil`. ปรับ Direct Special Correction ให้เก็บ interpolation 0.1 mil เป็น `driftRaw` เพื่อ audit แต่ express `DRIFT`, `DK`, `TOT DF CORR` และ `DF TO FIRE` ด้วย Round Half to Even ที่ whole mil ก่อน freeze หลักฐานยิง.
- Repair AA1059 ตามคำสั่งเดิมซ้ำแบบ scoped transaction: 472 ใช้ DFT `+7` ทุกกระบอก; 473 ใช้ `+8,+8,+8,+8,+9,+8`. ค่า raw `8.5` ของ 473 #6 ปัด Half-to-Even เป็น `8` ทำให้ DF เปลี่ยน `4634 → 4633`; เขียนกลับครบ batch, 12 dedicated sheets, 3 Mass Fire sheets, setup/mission snapshots และ Gunline แล้ว verification ผ่าน `problems=[]`.
- ปรับ issued per-gun block เป็นสองบรรทัดกึ่งกลาง `ท.` / `ย.`, ย้าย `#N` เป็น micro tag มุมซ้ายบน และใช้กรอบ `#acf03e` ทุก block. เพิ่ม segmented toggle `FIRING CHART / M17`; live Special Correction แก้ไข/Compute ได้ตามเดิม ส่วน applied/issued M17 เป็น read-only grouping view.
- ใช้ `ui-ux-pro-max` ตรวจ hierarchy/overflow แล้วเลือกคงระบบ dark tactical เดิมและ Chakra Petch ตาม `fontset.md` (ไม่ใช้ font ที่ skill แนะนำซึ่งขัด repository). Frontend full suite ผ่าน `385/385`, production build, browser verification ของ issued blocks/Chart↔M17 และ database transaction verification ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-29 | frontend/database/docs | AA1059 historical Drift repair and full-height To Fire blocks

- ตามคำสั่งให้แก้หลักฐานย้อนหลัง จึง repair AA1059 เฉพาะ issued pair `ร้อย.ป.472 + FP 472` และ `ร้อย.ป.473 + FP 473`: interpolate Table F drift ที่ Entry Range รายปืนด้วย Round Half to Even แล้วเขียน `DFT`, `DF TO FIRE`, worksheet Cell 63/106 กลับลง 12 Special sheets, Mass Fire member/higher sheets 3 แผ่น, batch results, issued setup/legacy snapshots และ Gunline initial evidence ใน Serializable transaction เดียว. ไม่แตะ batch ทดลองหรือ CFF อื่น.
- ผลที่ถูก supersede ด้วย whole-mil rule ด้านบน: ร้อย.ป.472 #1–#6 เป็น `4609, 4611, 4612, 4619, 4620, 4628`; ร้อย.ป.473 #1–#6 แก้จาก `4616, 4624, 4623, 4628, 4629, 4634` เป็น `4616, 4624, 4623, 4628, 4629, 4633`. Verification หลังเขียนผ่านทุก projectionโดยไม่พบ mismatch.
- เพิ่ม dry-run-first repair script `backend/scripts/backfill-aa1059-special-drift.js` เพื่อ audit/replay exact mission โดย fail closed หากจำนวน Unit, batch, gun, sheet หรือ command ไม่ตรงชุด issued เดิม.
- ปรับ DUAL Primary Special Correction strip ให้แทน correction stack เต็มความสูงที่ว่าง และเปลี่ยน #1–#6 เป็น black computation blocks แยกช่องพร้อมกรอบเขียวนีออนครบสี่ด้าน; geometry ของทั้ง panel และ responsive fallback เดิมไม่เปลี่ยน.
- Validation: transaction verification ไม่พบ mismatch, frontend full suite ผ่าน `385/385`, production build, repair-script syntax และ `git diff --check` ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-29 | frontend/database-audit/docs | AA1059 issued Special Correction state and Table F drift

- ตรวจฐานข้อมูลจริงของ AA1059 พบ Fire Order ของ ร้อย.ป.472/473 freeze `specialCorrectionEnabled=true`, paired batch และ 6+6 gun rows ครบ แต่ DUAL `PRIMARY COMPUTATION` ยังอ่าน live toggle ที่ reset แล้วแทน issued snapshot จึงแสดง OFF/normal correction ผิดบริบท. แก้ให้ issued Fire Order เป็น source of truth และ restore per-gun strip จาก immutable `specialCorrectionFireData` ทั้ง CONTROL/MIRROR.
- ตรวจ 12 gun rows พบ `totalDfCorrection=0` และ `DF TO FIRE=CHT DF` ทุกกระบอกทั้งที่ source เป็น `NO CORR`. แก้ direct Special Correction ให้ `NO CORR` ปิดเฉพาะ Registration/Met source แต่ยังใช้ Table F drift: `TOT DF CORR=DFT`, `DF TO FIRE=CHT DF+DFT`; `REG CORR` ยังคง `DFT+DK`. ใช้ Round Half to Even และเก็บ DFT/total/final รายกระบอกใน batch ใหม่.
- ยืนยัน AA1059 เดิมเป็น immutable audit snapshot จึงไม่ rewrite ย้อนหลัง; ตัวอย่าง ร้อย.ป.472 #1 เดิม `4602+0=4602` แต่สูตรที่ถูกต้องจาก CHG 6/Table F @ 4830m คือ `4602+6.9=4609`. Batch ที่ Compute ใหม่จึงจะได้หลักฐานแก้แล้วก่อน reissue.
- อัปเดต Met Section, Fire Mission Processing และ Ch.18 พร้อมอ้าง TC 3-09.81 Ch.12 Table 12-10. ใช้ `ui-ux-pro-max` ตรวจ issued/read-only state distinction โดยคง Chakra Petch และ geometry เดิม. Validation: frontend `385/385` tests และ production build ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-29 | backend/frontend/docs | DUAL Special Correction per-gun issued evidence

- เปลี่ยน Special Correction worksheet ให้บันทึก per-gun rows ติดกันทุกกระบอกด้วย stride 16 โดยไม่เว้นบรรทัด. สำหรับ DUAL Mass Fire, member sheet เรียงปืนของ Unit ตนเองต่อเนื่อง และ Higher summary ใช้ `6 rows Unit แรก + 1 blank/separator + 6 rows Unit ที่สอง` พร้อม cumulative ammo แยกต่อ Unit.
- ยกระดับ `computationSnapshot.specialCorrectionFireData` เป็น schema version 2: เก็บ exact Unit+FP+CFF/pair/batch identity, mode/source/geometry, firing conditions/inputs, correction/source evidence และ audit evidence เต็มรายปืน. ตอน issue backend rebuild canonical snapshot จาก applied database pair และตรวจ roster ก่อน persist Fire Order/Firing Sheets จึงไม่เชื่อ compact client payload เป็นหลักฐานสุดท้าย.
- ขยาย Special Correction row 2 ของ `PRIMARY COMPUTATION` เต็มความกว้าง; `#N / To Fire / DF / QE` ใช้กล่องดำ, label สีขาว และค่า DF/QE เขียวนีออนตามระบบ Chakra Petch เดิม. ใช้ `ui-ux-pro-max` ตรวจ contrast/state clarity โดยไม่เปลี่ยนสูตรคำนวณ.
- อัปเดต Fire Mission Processing, Fire Order, Firing Sheet และ Ch.18 ให้เป็น contract เดียวกัน. Validation: frontend tests `383/383`, backend tests `271/271`, targeted Mass Fire tests `12/12`, production build, syntax check และ `git diff --check` ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-29 | frontend/docs | DUAL M17 compact in-card controls

- ย้าย Unit identity/visibility เป็นสองบรรทัดที่มุมบนซ้าย/ขวาภายในการ์ด M17, ย้าย shared frame selector เป็น `ภย.` ล่างซ้ายและ `ปม.` ล่างขวา และคงการซ่อนเป็น display-only พร้อม guard ห้ามซ่อนทั้งสอง Unit.
- ซ่อน Target Attitude line ใน AOL, แสดงค่ามุม 4 หลักเฉพาะ active rail เหนือวง, เพิ่มวงกลมสี Unit รอบเลขปืน และคง `L1/R1` สำหรับ burst/aimpoint โดย label ที่ชนกันยัง fan โดยไม่ย้ายพิกัดจริง.
- ย้าย `1 Square = 5M` เป็น label ขนาดใหญ่ขึ้นภายในการ์ดและตัด footer row ว่างเดิม; controls รองรับ focus/keyboard/touch `44px` และ mobile 375px โดยไม่เพิ่ม API/schema หรือเปลี่ยนสูตรคำนวณ.
- ใช้แนวทาง `ui-ux-pro-max` กำกับ state clarity/accessibility โดยคง Chakra Petch. Validation: frontend tests `382/382`, paired backend tests `3/3`, production build และ `git diff --check` ผ่าน.

## 2026-11-29 | frontend/docs | DUAL Special Correction M17 workspace and result modal

- ปรับ center workspace ของ DUAL Special Correction ให้ M17 ใช้พื้นที่หลักเท่ากันทั้ง Converged/Linear Target/Special Sheaf พร้อม fixed Unit header, shared `ภย./มุมภาคพื้นยิง` neon toggle, display-only `ซ่อน/แสดง`, wheel zoom `0.6–3.0` และตัด index/rail label ซ้ำภายใน board.
- แยก visual identity ตาม physical LEFT/RIGHT: gun label เป็นเลข, burst/aimpoint คง `L1/R1`, Linear burst กับ GTL links เป็นแดงนีออน, hover คู่เดียวแล้ว fade คู่ที่เหลือ และ fan เฉพาะ label ที่ชนกันโดยไม่ย้ายพิกัด plot.
- ตั้ง DUAL Linear default เป็น Length `400m` / Lethal Radius `30m`; desktop input สูงครึ่งเดิมและคืน `44px` บน mobile. Footer เหลือ `Compute All Guns` ปุ่มเดียว; compute สำเร็จเปิด combined two-Unit modal ที่มี per-gun firing-data evidence และ `Apply Both Units` แบบ atomic พร้อมสถานะ `APPLIED`.
- ไม่เปลี่ยน backend schema/formula/API. Validation: frontend tests ผ่าน `381/381`, paired backend tests `3/3`, production build และ `git diff --check` ผ่าน; browser automation host ไม่พร้อม จึงตรวจ responsive ownership จาก source contract แทน.

## 2026-11-29 | frontend/docs | Special Correction ON/OFF neon state

- เพิ่ม class state ชัดเจนให้ `ตัวแก้พิเศษ`: ON ใช้พื้นเขียวนีออน ตัวหนังสือดำ; OFF ใช้พื้นแดงนีออน ตัวหนังสือดำ ทั้ง HUB/DUAL, CONTROL/MIRROR และ Day/Night.
- แก้ CSS cascade ที่ DUAL compact selector ทับ semantic state จนพื้น ON ยังเป็นสีดำ โดยยกสีพื้น/ขอบ/foreground/glow ของ ON/OFF เป็น final semantic override และเพิ่ม background-color fallback.
- คงข้อความ `ON/OFF`, `aria-pressed`, disabled opacity และ geometry เดิม จึงไม่สื่อสถานะด้วยสีอย่างเดียวและไม่เปลี่ยน calculation/payload.
- ใช้แนวทาง `ui-ux-pro-max` กำกับ contrast/state clarity พร้อมคง Chakra Petch. Validation: frontend tests ผ่าน `378/378`, production build และ targeted `git diff --check` ผ่าน.

## 2026-11-27 | frontend/docs | Prominent block neon semantic

- เปลี่ยน block ที่ถูกเน้นใน DUAL `PRIMARY COMPUTATION` ทั้ง CONTROL/MIRROR ให้เป็นพื้นเขียวนีออน ตัวหนังสือ/ไอคอนสีดำ และ glow รอบทั้ง surface; ช่องปกติยังคง label เขียวนีออนกับ data ขาวนีออน.
- เพิ่ม semantic tokens และ `.fdc-prominent-block` เป็นกฎกลาง: คำสั่ง `เน้นเด่น/เน้นบล็อก` ใช้รูปแบบนี้ทั้ง Day/Night โดยไม่ทับสถานะ EOM, required, error, danger หรือ disabled.
- ใช้แนวทาง `ui-ux-pro-max` กำกับ contrast และ semantic color พร้อมคง Chakra Petch. Validation: frontend tests ผ่าน `372/372`, production build และ targeted `git diff --check` ผ่าน.

## 2026-11-27 | frontend/docs | DUAL Primary Computation Thai neon output

- จัดข้อความสามแถวบนของ `PRIMARY COMPUTATION` หน้า DUAL ให้อยู่กึ่งกลางเหมือนกันทั้ง CONTROL และ MIRROR; ตัด checkbox กับคำรวม `RK/TK/DK` ด้านหน้าของแถว CONTROL โดยคงการกดเลือกแถวเดิม.
- เปลี่ยน label output เป็นภาษาไทยครบทั้งแถว ใช้ label เขียวนีออนและ data ขาวนีออนแบบ scoped เฉพาะ DUAL Primary Computation ทั้ง Day/Night โดยไม่แตะ calculation, payload หรือ Footer.
- ใช้แนวทาง `ui-ux-pro-max` กำกับ centered alignment, contrast และ read-only parity พร้อมคง Chakra Petch. Validation: frontend tests ผ่าน `372/372`, production build และ targeted `git diff --check` ผ่าน.

## 2026-11-27 | frontend/docs | Gunline waiting roster before Fire Order

- แก้ GUNLINE STATUS ของ HUB/DUAL ให้แสดง `GUN 1–N` จาก `FiringUnit.gunCount` ทันทีเมื่อเลือก Unit แม้ยังไม่มี Fire Order; แสดงสถานะ `WAITING` และ header `รอ FIRE ORDER` โดย HOLD/FIRE/ควบคุมปืนยัง disabled.
- ช่วงรอไม่เรียก `/gunline/status` จึงไม่แสดง error `ไม่พบ Fire Order ของ Unit/FP ที่เลือก` และไม่ตกเป็น `NO GUNLINE DEVICE`; เมื่อ exact Fire Order ปรากฏจึงโหลด canonical command/status ตาม Mission+Unit+FP เดิม.
- ใช้แนวทาง `ui-ux-pro-max` กำกับ waiting/disabled state โดย reuse gun row surface เดิม. Validation: frontend tests `372/372`, production build และ live HUB/DUAL browser verification ผ่าน.

## 2026-11-27 | frontend/docs | Special Correction selected Unit/FP context

- แก้ regression ที่ `SpecialCorrectionPanel` ยังอ่านหน่วยยิงจาก `cff.firingUnit` และส่ง GET ด้วย `firingPointId` ตัวเดียว ทำให้ backend ตอบ `SPECIAL_CORRECTION_CONTEXT_REQUIRED` แล้ว UI ล้าง batch/geometry จน panel ว่าง.
- เปลี่ยน source of truth เป็นคู่ Unit+FP ที่เลือกใน HUB/DUAL workspace เท่านั้น; HUB ส่ง `activeFiringUnitId` เข้าสู่ panel, geometry ใช้ shared FP ที่เลือกได้โดยไม่อิง administrative owner และ list/save/apply/computed update ส่ง exact pair พร้อมกัน. Context ไม่ครบจะไม่เรียก API และ legacy batch ถูกกรองไม่ให้ restore ข้ามคู่.
- ย้าย cleanup ของ legacy opposite-mode records/sheets ให้ทำหลัง dedicated batch บันทึกสำเร็จ และจำกัด cleanup เฉพาะ exact Mission+Unit+FP เพื่อป้องกันข้อมูลหายเมื่อ save ล้มเหลวหรือมีหลาย execution context.
- ใช้แนวทาง `ui-ux-pro-max` ตรวจ empty/error state และรักษา UI เดิมโดยไม่เพิ่ม nested surface. Validation: frontend tests `370/370`, production build, live HUB browser test กับ CFF ที่ไม่มี Firing Unit และ selected `ร้อย.ป.472 + FP 472` ผ่าน; M17 board กับ Special Correction แสดงปืน `#1–#6` และค่า Adjust ครบ.

## 2026-11-27 | frontend/docs | DUAL Primary Computation visual parity

- ปรับ `PRIMARY COMPUTATION` เฉพาะหน้า DUAL ให้ CONTROL และ MIRROR ใช้ black surface, olive border, state glow, typography และ compact geometry ชุดเดียวกัน โดย CONTROL ยังแก้ค่าได้และ MIRROR ยัง read-only; Footer ของแต่ละ mode คง action เดิม.
- รวม Correction selector กับ RK/TK/DK ไว้ใน parent row เดียวและแบ่งสูงครึ่งต่อครึ่ง; mobile คืน touch target อย่างน้อย `44px`. ปรับ Special Correction เป็นข้อความ `ตัวแก้พิเศษ ON/OFF` และทำ Adjust Fire method control ให้ดูเป็น header text โดยคง keyboard focus.
- ใช้แนวทาง `ui-ux-pro-max` กำกับ visual consistency, read-only distinction, focus และ touch accessibility โดยคง Chakra Petch. Validation: frontend tests `363/363`, production build และ targeted `git diff --check` ผ่าน; live browser host ไม่พร้อมจึงตรวจ source/responsive contract แทน.

## 2026-11-27 | frontend/backend/docs | FDC Detail four-card station management

- ออกแบบ `Unit Detail > FDC > Detail` ใหม่เป็น 4 card shells เรียงแนวตั้งทุก viewport: รายละเอียดสถานี, ผู้ใช้, หน่วยยิง และหน่วยรอง; ภายในแต่ละ card เป็น flat single surface ใช้ divider โดยตัด quick-add modal และส่วน UI ซ้ำออก.
- Owner และ direct Firing Unit ของสถานีที่มีอยู่บันทึกทันทีจาก inline selector; การถอดต้องยืนยัน. เพิ่ม API detach ที่ล้างเฉพาะ `fireStationId` binding พร้อม authority/optimistic conflict/leaf-scope guard โดยไม่ลบ canonical Firing Unit หรือหลักฐานปฏิบัติการ.
- Card 4 เลือก FDC เป็น Lower Level และแสดง full subtree ตาม formation เดิม พร้อม FDC, Owner ทุกคน และ direct Firing Unit ทุกหน่วย; desktop คงหนึ่ง record ต่อหนึ่งบรรทัด ส่วน mobile stack metadata ใน record เดิม. Creation mode เก็บ Owner/Unit เป็น draft และปิด hierarchy จนบันทึกสถานี.
- รองรับ Day/Night, Chakra Petch, focus/busy state และ touch target อย่างน้อย `44px`; แนวทาง `ui-ux-pro-max` ใช้กำกับ density, accessible controls และ responsive metadata โดยไม่เพิ่ม nested surface.
- Validation: targeted FDC backend tests `11/11`, backend full tests `263/263`, frontend full tests `363/363`, backend syntax, production frontend build และ targeted `git diff --check` ผ่าน. Build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-27 | frontend/backend/database/docs | Entity ORPHAN CLEAR NODE

- เพิ่ม `CLEAR NODE` ใน Entity Detail สำหรับ node `ORPHAN` ที่เลือกเท่านั้น; ซ่อนเฉพาะ projection และ incident lines ของ user/scenario ปัจจุบัน ไม่ลบ canonical Unit, FP, TGT/CFF, Observer, setup, Fire Order หรือ Entity history. Healthy node ซ่อนไม่ได้ และ node กลับมาเองเมื่อ reference ถูกซ่อม.
- เพิ่ม preference `EntityNodeDismissal` แบบ unique `userId + scenarioId + nodeKey`, API สำหรับ `ADMIN/FDO/COMPUTER/COMMANDER`, same-user realtime sync และ toast `UNDO` 5 วินาที. Apply migration `20261127000100_entity_node_dismissals` กับฐานข้อมูล local สำเร็จ.
- UI คง Entity เป็น single surface เดิม, action/Undo สูงอย่างน้อย `44px`, รองรับ Day/Night, focus-visible, reduced motion และ reflow ที่ 375px โดยไม่เพิ่ม nested card/panel. แนวทาง `ui-ux-pro-max` ใช้กำกับ touch target, danger hierarchy และ reversible Undo.
- Validation: Prisma validate/generate/migrate deploy/status, backend tests `259/259`, frontend tests `357/357`, backend syntax checks, production build และ targeted `git diff --check` ผ่าน. Build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-26 | backend/docs | Mass Fire dispatched evidence recovery

- ตรวจข้อมูลจริง AA1054 พบ dispatch นัด 2 และ DF/QE ถูกเขียนใน `gunEvidenceRows` ครบ แต่ raw Mass Fire worksheet/command `recordRows` ยังมีเฉพาะ initial row ทำให้ READY gate ปฏิเสธก่อนอ่าน dispatch.
- แก้ Gunline presentation และ evidence gate ให้ merge/fallback immutable dispatch record ตาม `shotSpan`; dispatch ใหม่บันทึก record เข้า `recordRows` ด้วย. AA1054 หลังแก้ resolve นัด 2 เป็น DF `0574`, QE `649` และ gate ตอบ `GUN_EVIDENCE_DISPATCH` โดยไม่ต้องส่งซ้ำ.
- Validation: targeted Gun evidence/Gunline tests `33/33`, backend tests `234/234`, source syntax, real database read-back และ `git diff --check` ผ่าน.

## 2026-11-26 | backend/frontend/docs | Mass Fire evidence recovery and equal worksheet rows

- เพิ่ม background computation สำหรับ correction ของ Mass Fire member จาก issued snapshot ของ exact Unit+FP และ persist `MissionRound.computed` พร้อม source signature; เมื่อ correction/context เปลี่ยน projection จะไม่ใช้ DF/QE เก่า.
- คง action column ของ Lower member ไว้เสมอ: ถ้ายังไม่มี DF/QE ปุ่มส่งหลักฐานแสดงแบบ disabled พร้อมเหตุผล และ enable ผ่าน realtime refresh หลังคำนวณสำเร็จ; Higher ยังคง read-only.
- เติม record body ให้ครบ 13 tracks ความสูงเท่ากัน และใช้ internal scroll เมื่อเกิน 13 แถว เพื่อคืนรูปแบบ Firing Sheet ที่กระชับโดยไม่เกิดพื้นที่ว่างยืดผิดสัดส่วน.
- Validation: backend tests `233/233`, frontend tests `339/339`, targeted Mass Fire/Gun evidence tests `24/24` และ production frontend build ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-23 | backend/frontend/docs | Mass Fire independent Firing Sheets and Cell 144 scroll

- เปลี่ยน Mass Fire Firing Sheets เป็นลำดับ `LEFT member → RIGHT member → Higher summary`; member sheet แสดงเฉพาะ exact Unit+FP ของตน และ Higher วาง LEFT/RIGHT ติดกันโดยแยก cumulative ammo (`⑥ / ⑥`) ไม่สะสมข้ามหน่วย.
- เพิ่ม dynamic projection จาก canonical MissionRounds สำหรับ sheet เดิมโดยไม่ migration. `ยิงซ้ำ` create/update/delete sync สอง exact contexts แบบ atomic ผ่าน group/action id; EOM ไม่เพิ่มยอดและ ammo boundary คำนวณแยก Unit.
- เฉพาะ Mass Fire ตรึง Cell 1–143/record header และ footer Cell 352–361 แล้วให้ body ตั้งแต่ Cell 144 เลื่อนภายใน; แถวเกิน 13 ใช้ `R14+`. Gun evidence อ่าน projected rows ได้แม้เกิน physical worksheet rows.
- อัปเดต Firing Sheet, Ammo Count, Fire Mission Processing และ responsive rules. ตรวจข้อมูลจริง AA1053 แล้วแก้ legacy `⑥ / ⑫` เป็น `⑥ / ⑥` พร้อม virtual companion repeat `㉔ / ㉔` โดยไม่เขียนฐานข้อมูล. Validation: backend tests `218/218`, frontend tests `330/330`, targeted Mass Fire/Gun evidence tests `33/33` และ production frontend build ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-23 | frontend/backend/docs | DUAL render, listener and payload performance

- ตัด render loop หลักของ DUAL โดยเอา volatile `capturedAt` ออกจาก live computation snapshot, เติมเวลาเฉพาะ Save/Issue และใช้ stable Mass Fire fingerprint พร้อม parent state bailout.
- เปลี่ยน Firing Chart selected highlight เป็น static glow, ยกเลิก interval 350 ms และ resize canvas backing buffer เฉพาะเมื่อขนาด/DPR เปลี่ยน; mount เฉพาะ LOG หรือ SAFETY-T ที่เปิดและไม่ mount worksheet-sync computation ซ่อนใน DUAL.
- Gunline listener จำกัด exact Scenario/Mission/Unit/FP, coalesce refresh และ poll เฉพาะ offline; ScenarioContext แยก refresh policy เพื่อไม่โหลด scenario+missions จาก Gunline/Met ทุก event พร้อม conditional ETag และ `includeMissions=false`.
- เพิ่ม Firing Table catalog `rangeMeta`, shared promise cache สำหรับ catalog/detail และ DUAL Log page 20 เพื่อลด request, payload และ DOM ซ้ำ โดย API default/persisted state/permission/workflow เดิมไม่เปลี่ยน.
- Validation: frontend tests `330/330`, backend tests `214/214`, production build และ runtime DUAL ผ่าน; renderer idle sample `0% CPU` (ก่อนแก้ประมาณ `100%`) และ warm mission click resolve `63 ms`. Build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-23 | frontend/backend/database/docs | Four-digit Firing Sheet DIR and DEFL

- เพิ่ม canonical formatter สำหรับ absolute mils ใน Firing Sheet ทุกประเภท: Round Half to Even, normalize วงรอบ `0000–6399` และ zero-pad 4 หลัก. ใช้กับ DIR Cell 30/46, Primary CHT DF/DF Cell 89/106 และ record `base + 6 / base + 8`; correction magnitude เช่น `base + 7` ไม่เปลี่ยน.
- ใช้ normalization ทั้ง frontend generation/read projection, backend Mass Fire builder และ Firing Sheet create/update API จึงครอบ Normal, Mass Fire, M17, TPQ-36 และ Special Correction โดยไม่เปลี่ยน API shape.
- เพิ่ม backfill แบบ dry-run/apply และ apply กับฐานข้อมูลปัจจุบัน: scan 26 sheets, ซ่อม 5 sheets, verification เหลือ 0. Mass Fire `AA1052` ได้ Higher `Cell 150=0053`, `152=0064`, `182=0553`, `184=0559` และ Member Primary/record ตรงกัน.
- Validation: backend tests `202/202`, frontend tests `314/314`, targeted mil/Mass Fire tests `7/7`, production build, database read-back, idempotent backfill dry-run และ `git diff --check` ผ่าน. Build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-23 | frontend/backend/docs | HUB-DUAL Gunline simulation controls

- เพิ่ม toggle `จำลองปืน` ใน GUNLINE STATUS ซึ่งจำค่าต่อ user/scenario/HUB-DUAL side; ADMIN และ FDO/COMPUTER เจ้าของ FDC สามารถสลับปืนรายกระบอก `READY ↔ HOLD` โดย backend ตรวจ FDC ownership/subtree และ exact Mission/Unit/FP/shot. MIRROR ยังคง read-only.
- ย้าย action เป็น Footer `HOLD / FIRE` ครึ่งต่อครึ่ง, เพิ่ม bulk HOLD แบบ transaction, เก็บ HOLD ใน actual-shot metadata โดยคง compatibility ของ top-level command และถอด RESET ออกจาก UI โดยไม่ลบ endpoint เดิม. FIRE ยังคงใช้ได้เมื่อปิด Simulation.
- แยก shot assignment ออกจาก evidence gate เพื่อแสดงปืนที่ต้องยิงด้วยขอบทึบและปืนบรรจุรอด้วยขอบเส้นประอย่างถูกต้อง; ลด gun card desktop 20%, คง touch target 44px บน tablet/mobile และใช้เหลืองนีออน/แดงนีออนพร้อมข้อความสถานะ.
- เพิ่ม regression tests สำหรับ assignment ที่ไม่ขึ้นกับ evidence, HOLD progress และ preference key/row classification; อัปเดต Fire Mission Processing และ responsive HUB contracts.
- Validation: backend tests `200/200`, frontend tests `312/312`, production build, syntax checks และ targeted `git diff --check` ผ่าน. Build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size; live browser host ไม่พร้อมจึงตรวจ visual ด้วย source/responsive contract แทน.

## 2026-11-23 | backend/frontend/database/docs | Higher Mass Fire evidence and equal Footer actions

- เปลี่ยน Higher Mass Fire Firing Sheet ให้แสดง frozen computation evidence ของสมาชิกทั้งสองหน่วยในแถว LEFT/RIGHT ของตนเองที่ cell 150–157 และ 182–189 โดยคง field ที่ snapshot ไม่มีเป็นช่องว่าง, ยอดสะสมแบบวงกลมที่ 158/190 และ ammo type ที่ 159/191.
- ซ่อม Higher Sheet ปัจจุบันจาก Member Sheet ต้นทางแบบเติมเฉพาะช่องว่างสำเร็จ 14 cells โดยไม่ทับค่าเดิม; ร้อย.ป.472 และ ร้อย.ป.473 แสดง CHT DF, correction, DF, range, site, elevation และ QE แล้ว.
- ปรับ issued-state Footer ให้ปุ่ม `เปิด Firing Sheet รวม` และ `ยกเลิกทั้งกลุ่ม` แบ่งความกว้างเท่ากัน `50% / 50%` พร้อม gap 8px ทั้ง desktop และ mobile; แนวทาง UI/UX audit คง data density, contrast, focus และ touch target เดิม.
- Validation: backend tests `199/199`, frontend tests `312/312`, Mass Fire regression `3/3`, production build, database read-back และ `git diff --check` ผ่าน. Build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-23 | frontend/docs | Mass Fire summary sheet access and issued actions

- แก้ `เปิด Firing Sheet รวม` ใน DUAL ให้โหลด sheet จาก exact `Mission + Mass Fire groupId + role HIGHER` แทนการพึ่ง active-Mission cache; เปิดแบบ read-only และถ้าไม่พบ Higher จะแสดงข้อผิดพลาดโดยไม่ fallback ไป Lower member sheet.
- ปรับ issued-state Footer ให้ปุ่ม Firing Sheet เป็นพื้น neon green/ตัวอักษรดำ และปุ่มยกเลิกทั้งกลุ่มเป็นพื้น neon red/ตัวอักษรดำ พร้อม hover/focus/disabled state, touch target 44px และ static glow โดยไม่มี continuous animation.
- เพิ่ม pure resolver regression ครอบคลุม exact sheet, Higher group role, missing-group no-fallback และ exact DUAL firing point; อัปเดต Firing Sheet rule hub, wiki mirror และ responsive contract.
- Validation: frontend tests `309/309`, Mass Fire backend regression `3/3`, production build, `git diff --check`, source-contract checks และ UI/UX loading/animation accessibility audit ผ่าน. Build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-23 | frontend/docs | Mass Fire single-surface refinement

- รวม Mass Fire action เป็น Footer เต็มความกว้างใน Firing Chart surface เดิม ตัด Unit/status/readiness line ออกจากหน้าจอ และให้ ready state เป็น neon green พร้อมตัวอักษรดำ; reduced-motion และ accessible disabled reason ยังคงอยู่.
- ปรับ Mass Fire Order modal เป็นฟอร์มพื้นเดียวเรียง Fire Order elements `1-10`; LEFT/RIGHT ใช้แถวราบกับ divider แทน member cards, แยก Adjusting Element/CHG ต่อหน่วย และคง Common Survey/Common Azimuth gate กับ payload เดิม.
- Responsive contract คง Chakra Petch, focus state, control ขั้นต่ำ `44px`, fullscreen mobile และไม่มี horizontal overflow.
- Validation: frontend tests `306/306`, production build และ targeted whitespace/source-contract checks ผ่าน; visual browser host ไม่พร้อมใช้งาน. Build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-23 | frontend/backend/database/docs | DUAL two-unit Mass Fire

- เพิ่ม required `นามหน่วยยิง` ใน Unit Detail ของ Higher FDC และ migration `mass_fire_unit_name`; DUAL Firing Chart footer ตรวจ Target เดียวกัน, CONTROL, distinct Unit/FP, Higher subtree, CHG และ EOM แล้ว pulse neon green พร้อม readiness reason.
- เพิ่ม Fire Order modal รวมที่รองรับ Adjust Fire/Fire for Effect และ Warning Order อื่น, แยก CHG/Adjusting Element ต่อหน่วย, Special Instructions พร้อม mils และ explicit Common Survey/Common Azimuth confirmation. Backend issue สอง setup, commands, alerts และ 3 Firing Sheets แบบ serializable transaction/idempotent request.
- Higher sheet เรียง LEFT/RIGHT ที่ cell 148/180, ปล่อย computation ว่าง และสะสม count ที่ 158/190; Lower sheet แสดง computation เฉพาะตน, own count วงกลม และ other-unit count ไม่วงกลม. Normal worksheet auto-sync ห้าม overwrite Mass Fire projection.
- Cancellation เป็น group operation และ block หลังมี Record of Fire. เพิ่ม reduced-motion/mobile-safe UI, doctrine/system contract mirrors และ Safety changelog โดยไม่เปลี่ยน Safety-T geometry/config.
- Validation: frontend tests `306/306`, backend tests `198/198`, Mass Fire regression `3/3`, Prisma validate/generate, migration deploy, backend syntax checks และ production build ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-22 | backend/frontend/docs | Higher FDC inherited firing-unit scope

- แก้ Unit Detail ของ Higher FDC ให้แสดง effective Firing Unit จาก Lower Level subtree แยกจาก direct assignment พร้อมไอคอน hierarchy, ข้อความ `ดึงจากหน่วยรอง` และ FDC ต้นทาง; แถว FDC มี `เพิ่มหน่วยยิง` สำหรับ assign unit ที่ยังว่างทันที และ Higher FDC บันทึก direct assignment เป็นศูนย์ได้เมื่อมี inherited unit.
- TREE node แสดง effective unit มุมขวาบนไม่เกินสองบรรทัด ใช้ Unit แรก + `MORE (+N)` และคงสัญลักษณ์ inherited; responsive layout ใช้ Chakra Petch, icon+text, touch target และ reflow โดยไม่สร้าง horizontal overflow.
- แก้ Fire Order/Mission Setup authority gate ให้ Owner ของ Higher FDC ใช้ Firing Unit ทุกหน่วยใน subtree ของตนกับภารกิจที่ส่งไป Lower FDC ใต้การควบคุมได้ แต่ Owner ระดับ Lower ยังข้าม sibling subtree ไม่ได้. ยืนยันกับข้อมูลจริงว่า `นอย.พัน / ศอย.พัน` ใช้ `ร้อย.ป.473` กับภารกิจปลายทาง `ร้อย.ป.472` ได้.
- เพิ่ม regression tests สำหรับ inherited scope/source, TREE projection, Higher-owner sibling-unit authority และ Higher FDC ที่ไม่มี direct unit. Validation: frontend tests `302/302`, backend tests `192/192`, production build และ syntax checks ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-22 | frontend/backend/docs | Firing Point Unit-context and lay fallback

- เอาช่อง `Firing Unit *` ออกจาก modal `Firing Points`; ตอนเพิ่มใช้ Unit context ที่ยืนยันจาก HUB/DUAL ภายใน และตอนแก้ไขไม่ส่ง `firingUnitId` จึงไม่ย้าย administrative ownership โดยไม่ตั้งใจ.
- จัดฟอร์มใหม่เป็นชื่อ FP เต็มแถวกับ Easting/Northing/Altitude ที่ reflow 3/2/1 คอลัมน์ตาม viewport โดยคง Chakra Petch, internal modal scroll และไม่สร้าง horizontal overflow.
- แก้ AOL/DF ที่ขึ้น `—` ทั้งที่ Unit มีข้อมูล: FP ใหม่ inherit ค่า Unit, FP เก่า fallback ตาม Unit context ใน HUB/DUAL และตอน Active เติมค่า lay ที่ขาดโดยไม่ทับค่า FP ที่มีอยู่; Safety AOL ยังคงมี priority และ DF ตอน Active ยังคง `4400`.
- เพิ่ม pure lay resolver tests ครอบคลุม Unit fallback, FP precedence และ Safety activation precedence. Validation: frontend tests `300/300`, backend tests `190/190`, production build และ targeted `git diff --check` ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-22 | frontend/docs | Firing Sheet repeat and fuze-transition cells

- แก้ worksheet record command cell (`base + 4`) ให้ `ยิงซ้ำ` แสดง `ยซ. <จำนวนต่อกระบอกแบบเลขวงกลม>` แทน Unit label และให้แถวนัดแรกที่เปลี่ยนชนวนแสดงชนวนใหม่เพียงครั้งเดียว; สำหรับ `AA1050` ได้ `Cell 244 = ช.เวลา` และ `Cell 276 = ยซ. ③`.
- Normalize ค่าแก้ว่าง/zero/directional zero เช่น `สูงขึ้น 0` เป็น `-` เฉพาะ display โดย computation ยังคง zero fallback และไม่เปลี่ยน `MissionRound`, shot span, firing scope หรือยอดจำหน่ายกระสุน.
- เพิ่ม pure display utility และ regression tests ครอบคลุม zero correction, Fuze transition, repeat counts `①/③/㉚` และ mapping `AA1050`; ใช้แนวทาง `ui-ux-pro-max` รักษา data density/contrast เดิมโดยไม่เพิ่ม surface หรือเปลี่ยน typography.
- Validation: frontend tests 289/289, targeted worksheet tests 5/5, production build และ `git diff --check` ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-22 | frontend/docs | Gun global command alert parity

- เปลี่ยน Gun incoming operational alert จาก compact card มุมจอเป็น global `CommandAlertDeck` surface เดียวกับ FDO/Observer: backdrop สีดำ block ทั้ง viewport, card กลาง `720 × 270px` บน desktop/สูง `250px` บน mobile, safe-area, focus trap, body scroll lock และรับทราบได้จาก card/backdrop/Enter/Space/Escape.
- คงคิวเก่าสุดก่อน, ซ้อนสูงสุด 3 ชั้นพร้อม `+N ALERTS`, optimistic ACK fade `150 ms` และคืน card พร้อม inline error เมื่อ ACK ล้มเหลว; pending queue ยัง recover หลัง refresh/reconnect/กลับ foreground และล้าง alert mapping เดิมทันทีเมื่อ Gun mapping เปลี่ยน.
- แก้ tone/kicker ให้ EOM เป็นแดง `END OF MISSION`, ยกเลิก EOM เป็นฟ้า `END OF MISSION CANCELLED` และ Active FP เป็นฟ้า `FIRING POINT UPDATE`; Command Alert อยู่เหนือ flash หลักฐาน ขณะที่ routing exact `Scenario + Unit + Gun + Active FP`, `NEW` badge และกฎ flash/auto-switch เดิมไม่เปลี่ยน.
- ลบ compact operational stack renderer/CSS/helper ที่เลิกใช้ และปรับ `alert.md`, wiki mirror, Gun app และ responsive contract ให้ตรงกับ surface ใหม่. ใช้แนวทาง `ui-ux-pro-max` สำหรับ blocking hierarchy, touch/keyboard interaction, safe-area และ reduced-motion โดยคง Chakra Petch token เดิม.
- Validation: frontend tests 281/281, backend tests 183/183, Prisma schema valid, production build และ whitespace checks ผ่าน. Build คงคำเตือนเดิมเรื่อง Browserslist data กับ bundle chunk size; live visual inspection ไม่พร้อมเพราะ browser access host ตอบ unavailable.

## 2026-11-22 | frontend/backend/docs | Persistent Gun incoming-data alerts

- ขยาย Gun Operational Alert Stack ให้รับทุก Fire Order issue/re-issue, evidence dispatch/re-dispatch, EOM/ยกเลิก EOM และ Active FP set/change/clear โดย route exact `Scenario + Unit + Gun + Active FP`; ไม่สร้างจาก polling, manual SYNC, chart/entity refresh, raw Firing Sheet หรือ READY/FIRE ของ Gun เอง.
- ย้ายการสร้าง alert เข้า transaction เดียวกับ canonical Fire Order/dispatch/EOM/Active FP write และ emit หลัง commit; เพิ่ม EOM red tone, Active FP primary `FP <ชื่อ>`, sender จาก Fire Station Owner ที่ยืนยันได้ และ oldest-first stack ที่รับ interaction เฉพาะ card หน้า/ACK fade `150 ms`.
- คืน green full-screen flash 10 ครั้งและ auto-select นัดล่าสุดให้ target ปัจจุบัน; target อื่น flash เหลืองนีออน 1 ครั้ง, คง `NEW` ที่ Target List และไม่สลับ target. เพิ่ม reduced-motion/static fallback และ exact-FP pending recovery หลัง refresh/reconnect.
- เพิ่ม regression coverage สำหรับ Fire Order reissue identity, EOM/Active FP payload, exact active-FP routing, queue order และ EOM title. Validation: backend tests 183/183, frontend tests 281/281, Prisma schema valid, production build และ targeted whitespace checks ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data กับ bundle chunk size. Live visual inspection ไม่พร้อมเพราะ browser access host ตอบ unavailable.

## 2026-11-22 | frontend/docs | Observer sequential firing-result modal refinement

- ทำให้ workflow `ผลการตรวจ → การปฏิบัติต่อไป → ผลการแก้` ใช้ modal `80vw × 60dvh` ทุก viewport พร้อม internal scroll และ footer ภายใน surface; ขั้นผลตรวจแสดง `บันทึกผลการตรวจนัดที่ X` กึ่งกลาง สีเขียวนีออน และขีดเส้นใต้คำว่า `ผลการตรวจ`.
- จัดขั้นผลการแก้ใหม่เป็น `กส. / ชนวน / นัด` บรรทัดแรก ตามด้วย `ส่งผลการแก้`; ตัด header `แกน` และคอลัมน์ `ส่งแก้ ON/OFF` เฉพาะ operational workflow โดยส่งทุกแกนที่ชนวนอนุญาตและ normalize ช่องว่างเป็น zero canonical. หน้า `ประวัติ` และ FDO ไม่เปลี่ยน.
- เพิ่มสูตรทางทิศสีแดงนีออนใต้ control จากผลตรวจเดิมและ ฟตม. ด้วย Round Half to Even เช่น `ซ้าย 5 × ฟตม. 2.8 → ขวา 10`; การแก้ correction ไม่ย้อนเปลี่ยน observation.
- Validation: frontend tests 277/277, targeted Observer adjustment tests 18/18, production build และ targeted whitespace checks ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data กับ bundle chunk size. Live visual inspection ไม่พร้อมเพราะ browser access host ตอบ unavailable.

## 2026-11-22 | frontend/backend/schema/docs | FDC alert Chain of Command roles

- กระจาย CFF, Observer action, Fire Order, หลักฐาน, READY และ FIRE จากสถานีปลายทางขึ้น ancestor ทุกระดับและลง subtree ของปลายทาง โดยไม่ข้ามไป sibling branch; สถานีปลายทางเป็น `ปฏิบัติ` ส่วนสถานีที่รับทราบตามสายเป็น `เฝ้าฟัง`.
- เพิ่ม acknowledgement ระดับสถานีพร้อม revision/audit: Owner คนหนึ่งรับทราบแล้วปิดให้ Owner ทุกคนในสถานี, COMPUTER รับทราบได้เฉพาะสถานีตน และ FDO proxy ได้เฉพาะสถานีที่อยู่ใน recipient set เดียวกัน. ADMIN/COMMANDER คง global watch และ HCO watch เฉพาะ operational alert เดิม.
- เพิ่ม badge icon ที่หัว card โดย `ปฏิบัติ` ใช้ขอบทึบและ `เฝ้าฟัง` ใช้ขอบเส้นประโดยไม่เพิ่มบรรทัดที่ห้าของเนื้อหา; DUAL แสดงสถานีตนตรงกลางก่อน แล้วจึงแสดง eligible proxy station ใน panel และ FIRE flash 5 วินาทีใช้ visual role เดียวกัน.
- เพิ่ม migration `20261122000300_fdc_alert_station_acknowledgements` และ backfill acknowledgement เดิมเป็นระดับสถานี; apply กับฐานข้อมูล local แล้ว.
- Validation: backend tests 180/180, frontend tests 273/273, Prisma schema valid/migrations up to date, production build และ whitespace checks ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data กับ bundle chunk size.

## 2026-11-22 | frontend/docs | Anywhere acknowledgement and visible HUB alert stack

- เปลี่ยน HUB/DUAL Command Alert Deck ให้ click/tap ตรง card หรือพื้นที่ backdrop/contained overlay ใดก็รับทราบรายการหน้า พร้อม block interaction ไม่ให้ทะลุไป workspace และคง optimistic fade `150 ms`/ACK recovery เดิม.
- ทำชั้นซ้อน HUB ให้เห็นชัดขึ้นด้วยระยะเหลื่อม `20/40px` และป้าย `+1/+2` บน rear cards; ยังคงแสดงสูงสุด 3 ชั้น, front card geometry `720 × 270px`, mobile `250px` และ DUAL geometry เดิม.
- Validation: frontend tests 270/270, production build และ targeted `git diff --check` ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data กับ bundle chunk size.

## 2026-11-22 | frontend/backend/schema/docs | Unified FDC graph and multi-owner stations

- เปลี่ยน FDC hierarchy เป็นกราฟเดียวทั้ง Scenario: node สถานีรวม Owner หลายคนไว้ใน footer ขวาล่าง, แสดงสองบรรทัดแรกและ `MORE (+N)` เพื่อเปิด modal รายชื่อทั้งหมด; relationship ที่ยังไม่เชื่อมวางในแถบ `UNLINKED` ใต้ชั้นลึกสุดและมีหัวต่อรอ higher level.
- ย้ายการจัด Owner เข้า `รายละเอียดสถานี` ด้วย `Match to User` แบบหลายบัญชี โดยยังบังคับหนึ่ง User ต่อหนึ่ง FDC ในแต่ละ Scenario; `Choose Lower Level` ยังคงสร้าง Chain of Command และกราฟรวมความสัมพันธ์ User/FDC โดยไม่สร้าง self-loop ภายในสถานีเดียวกัน.
- เพิ่ม `FireStationOwner` พร้อม migration/backfill จาก `matchedUserId`, endpoint เปลี่ยน Owner แบบ atomic/stale-safe และ compatibility projection สำหรับข้อมูลเดิม; Scenario, station list, hierarchy, CFF/Observer routing ใช้ union ของ Owner subtree และ deduplicate ผู้รับ.
- DUAL เพิ่ม Owner selector แยก LEFT/RIGHT: สถานี Owner คนเดียวเลือกอัตโนมัติและเข้า MIRROR, หลาย Owner เริ่ม CONTROL จนเลือก Owner ชัดเจน; realtime removal ล้าง Owner และกลับ CONTROL.
- Apply migration กับฐานข้อมูล local แล้วและตรวจ Scenario/station/hierarchy endpoints ได้ HTTP 200. Validation: backend tests 177/177, frontend tests 261/261, Prisma schema valid/migrations up to date และ production build ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data กับ bundle chunk size และ live visual inspection ไม่พร้อมเพราะ browser access host ไม่ตอบสนอง.

## 2026-11-20 | frontend/docs | FDC station hierarchy editor and read-only graph

- ย้าย `Match to User` และ `Choose Lower Level` ทุกชั้นเข้า `รายละเอียดสถานี`; สถานีเดิมยันทันทีพร้อม confirmation/optimistic conflict, ADMIN จัดการได้ทั้งหมด, FDO เฉพาะ authority subtree และ COMPUTER อ่านอย่างเดียว. Hierarchy refresh แยกจาก Scenario load และรักษา Call Sign/ชื่อหน่วย draft ระหว่าง realtime update.
- เปลี่ยน `TREE` เป็น read-only top-down SVG graph ทุกสถานี มี station filter, GRAPH/OUTLINE, zoom/reset/FIT, connector `MATCHED USER`/`CONTROLS`, ancestor+subtree highlight และ relationship detail. ใช้ Chakra Petch tokens, internal graph scrolling, reduced-motion และ touch target ขั้นต่ำ 44px โดยไม่เพิ่ม frontend dependency หรือ backend API/schema.
- เพิ่ม deterministic graph layout/path/detail tests และ realtime Scenario refresh จาก `fdc-hierarchy:updated`. Validation: frontend tests 259/259, backend hierarchy tests 3/3, Prisma schema valid/migrations up to date และ production build ผ่าน; live visual inspection ไม่พร้อมเพราะ browser access host ไม่ตอบสนอง และ build คงคำเตือนเดิมเรื่อง Browserslist data กับ bundle chunk size.

## 2026-11-20 | frontend/backend/schema/docs | FDC hierarchy and Computer role parity

- เพิ่ม Scenario-scoped FDC Chain of Command สำหรับ role FDO/COMPUTER: หนึ่ง child มี FDO parent ได้หนึ่งคน, COMPUTER เป็น leaf, กัน cycle/stale reparent และจำกัด FDO ให้แก้เฉพาะ authority subtree ของตน ส่วน ADMIN แก้ได้ทั้งหมด.
- เปลี่ยน canonical Fire Station association เป็น `matchedUserId` พร้อม UI `Match to User`; เพิ่มหน้า `TREE` เต็ม Unit Detail workspace และ action `Choose Lower Level`, responsive desktop/mobile, confirmation ก่อนย้าย/ถอด และ realtime refresh. COMPUTER ที่สร้าง FDC match ตนเองอัตโนมัติ.
- ส่ง pending CFF/Observer alerts ไป matched user และ approved FDO/COMPUTER ทั้ง subtree โดยคง ADMIN/COMMANDER global; generalize workspace เป็น FDC workspace เพื่อให้ DUAL ของ FDO mirror HUB/CLASSIC workspace ของ COMPUTER ได้.
- ให้ COMPUTER ทำงาน operational เท่ากับ FDO บน HUB/CLASSIC รวม Fire Order, Gun dispatch/status, Scenario/Unit/Target operations; DUAL และการแก้ Match/hierarchy ยังคงเฉพาะ ADMIN/FDO ตามสิทธิ์ที่กำหนด.
- เพิ่ม migration `20261120000200_fdc_hierarchy`, backend/frontend unit coverage และอัปเดต Fire Mission Processing, Fire Order, Alert, Responsive Web rules. Validation: backend tests 175/175, frontend tests 255/255, Prisma validation และ production build ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data กับ bundle chunk size.
- หลังพบหน้า Scenario ตอบ `Internal server error` จากฐานข้อมูล local ที่ยังไม่ apply migration ได้รัน `prisma migrate deploy` สำเร็จ; health endpoint ตอบ 200, relation query ของ Scenario ผ่าน และ `prisma migrate status` ยืนยัน schema up to date.

## 2026-11-20 | frontend/backend/docs | Four-line alert content and typography hierarchy

- ลด operational alert ทุก surface เหลือเนื้อหาหลัก 4 บรรทัด `ชื่อเหตุการณ์+เลขนัด / หมายเลขเป้าหมาย / ถึง Call sign - นามหน่วย / จาก Call sign - นามหน่วย`; ตัด detail, Scenario/FDC context และ gun-status block ออกจาก card โดยคง English kicker, queue count และ temporary ACK error.
- `CORRECTION_SAVED` แสดง `ผู้ตรวจการณ์ส่งผลการแก้นัดที่ X`; เพิ่ม recipient payload ตามทิศทาง CFF/Observer → Fire Station, Fire Order/หลักฐาน → Firing Unit, READY/FIRE → Fire Station และ FIRE-confirmed → Observer. ทั้ง sender/recipient ห้าม fallback ไป technical ID, username หรือ display name.
- ปรับ typography hierarchy ให้ Target เด่นสุด, `จาก` ใช้สีประจำ alert/ขนาด/น้ำหนักสูงกว่า และ `ถึง` ใช้ขาวโทนกลางเป็นข้อความรอง; Day mode ใช้ neutral dark และ contrast ของข้อความล่างไม่น้อยกว่า 4.5:1 โดยคง Chakra Petch ตาม `fontset.md`.
- ใช้ geometry เดิมที่ทำให้ HUB ทุกชนิดเท่ากันและ DUAL contained อยู่ใน panel ของตน พร้อม optimistic close `150 ms`. Validation: backend tests 171/171, frontend tests 250/250, Prisma validation และ production build ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data กับ bundle chunk size.

## 2026-11-20 | frontend/backend/docs | Standardized alert geometry and sender identity

- ทำให้ HUB command alert ทุกชนิดใช้ card หน้า `720 × 270px` (mobile สูง `250px`) และ DUAL แสดงใน panel ของตนแบบเต็มความกว้างใน gutter `12px` สูงไม่เกิน `260px`; queue ด้านหลังยังย่อชั้นได้โดยไม่เปลี่ยน routing/workflow.
- ลดการปิดเป็น optimistic fade `150 ms` สำหรับ HUB/DUAL/Gun/Observer alert และ FIRE flash ที่กดปิดได้; เมื่อ ACK ล้มเหลวจะคืน card เดิมเข้าคิวและแจ้ง error.
- เพิ่ม sender contract `จาก Call sign - นามหน่วย` โดย CFF/Observer ใช้ Observer, Fire Order/หลักฐานใช้ Fire Station และ READY/FIRE/fire-confirmed ใช้ Firing Unit; ห้าม UI fallback เป็น ID หรือ display name และ hydrate legacy payload จาก relation/snapshot โดยไม่ migration schema.
- ใช้ Chakra Petch tokens, touch target และ reduced-motion ตาม UI/UX skill และ Responsive Web Rule. Validation: backend tests 170/170, frontend tests 246/246, Prisma validation และ production build ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data กับ bundle chunk size.

## 2026-11-20 | frontend/backend/docs | HUB and DUAL Command Alert Deck

- รวม CFF, Observer action, Initial Fire Order, หลักฐาน, READY และ FIRE เป็น persistent queue เดียวที่เรียงเก่าสุดก่อน; HUB แสดง card deck กลางจอพร้อม background fade/blur และ block workspace จนรับทราบ card หน้า.
- DUAL ใช้ visual deck เดียวกันแต่ contained ภายใน LEFT/RIGHT เท่านั้น ไม่ล้ำ Firing Chart/อีกฝั่ง; route CFF/Observer ตาม Scenario+Destination FDC, operational alert ตาม Scenario+Unit/FP และ context ที่ match สองฝั่งแสดงเฉพาะ side ที่ focus.
- เพิ่ม persistent staff `FIRE_ORDER_ISSUED`, ตัด HUB FIRE flash ที่ซ้ำกับ persistent FIRE card, รองรับ stack 3 ชั้น, overflow count, 0.5-second fade, keyboard/focus, safe-area, day/night และ reduced motion โดยไม่เปลี่ยน canonical Fire Order/READY/FIRE workflow.
- Validation: frontend tests 236/236, backend tests 167/167, backend syntax check และ production build ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data กับ bundle chunk size.

## 2026-11-19 | frontend/backend/docs | Confirmed Unit selection and Observer coordinate clearing

- เพิ่ม detail-only Unit modal ต่อจาก HUB picker และ DUAL Unit DDL โดยยังไม่เปลี่ยน context จนกด `ยืนยัน`; modal reuse ฟอร์ม UNIT DETAIL เดิม, รักษา realtime draft และรองรับ Save/Cancel/Confirm โดย Confirm ระหว่างแก้ไขจะบันทึกก่อน apply Unit.
- เพิ่มปุ่มเคลียร์พิกัด ACTIVE ใน Observer Post ของ HUB/DUAL พร้อม endpoint ที่ล้าง `activePositionId` และ location mirror แต่เก็บ `ObserverPosition` ทุก record เพื่อเลือกกลับมาใช้ได้; Chart และ Scenario refresh แบบ realtime.
- Modal ใช้ desktop `80vw × 88dvh`, mobile fullscreen/safe-area และ touch target อย่างน้อย 44px โดยไม่เปลี่ยน Unit/FP workflow หรือ database schema.
- Validation: frontend tests 230/230, backend tests 165/165, backend syntax check, production build และ targeted `git diff --check` ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-18 | Gunline | Simplify disabled FIRE label
- ปรับปุ่มยิงฝั่ง role `GUN`: ก่อนอนุญาตยิงให้ปุ่ม disabled แสดงเพียง `FIRE`; หลังยิงแล้วแสดงเพียง `FIRED`. ตัดข้อความรอศูนย์ฯ และ progress ออกจากปุ่มยิงเฉพาะสถานะ disabled โดยคงข้อความรอศูนย์ฯ บน READY/HOLD.
- ไม่เปลี่ยน READY/FIRE gate, backend, payload หรือ shot progress เมื่อปุ่มยิง enabled.
- Validation: targeted progress tests 8/8, frontend tests 210/210, production build และ `git diff --check` ผ่าน. Isolated Chrome ยืนยัน 375×812 และ 812×375 ว่า READY disabled ยังแสดงข้อความรอ, FIRE disabled แสดงเพียง `FIRE`, ปุ่มสูง 64px และไม่มี horizontal overflow; regression test ยืนยันสถานะยิงแล้วแสดง `FIRED`.

## 2026-11-18 | Gunline | Disabled actions wait for FDC
- ปรับ Footer role `GUN` ให้ปุ่ม `READY/HOLD` และ `FIRE/FIRED` ที่ disabled แสดง `รอคำสั่งจากศูนย์อำนวยการยิง` เป็นบรรทัดรองแทน progress พร้อม accessible name; ปุ่มที่ enabled ยังคงแสดงนัดปัจจุบัน/นัดคงเหลือ และไม่เปลี่ยน backend gate หรือ workflow.
- ใช้ semantic Chakra Petch type tokens และข้อความ wrap ภายในปุ่มครึ่งจอ เพื่อรองรับ portrait/landscape โดยคงชื่อ action บรรทัดแรก.
- Validation: targeted progress tests 7/7, frontend tests 209/209, production build และ `git diff --check` ผ่าน. Isolated Chrome ยืนยัน 375×812 และ 812×375 ว่าปุ่ม disabled ทั้งคู่แสดงข้อความรอครบ, สูง 64px และไม่มี horizontal overflow; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-18 | GUNLINE STATUS | Require dispatched evidence before READY
- เพิ่ม evidence gate กลางให้ `READY / NOT READY / FIRE`: Initial Fire Order ใช้เป็นหลักฐานของชุดเริ่มแรกได้ แต่ correction/ยิงซ้ำ/ยิงหาผลภายหลังต้องมี immutable Gun dispatch ที่ครอบคลุม actual shot ปัจจุบันก่อน; Firing Sheet ที่คำนวณแต่ยังไม่ส่งหลักฐานไม่สามารถเปลี่ยนสถานะปืนได้.
- HUB แสดงเหตุผลรอส่งหลักฐานใน panel และ backend revalidate ทั้งปุ่ม ADMIN/FDO กับหน้า Gun เพื่อกันการข้ามขั้นผ่าน API; ไม่เปลี่ยน Fire Order payload, schema หรือจำนวนกระสุน.
- Validation: targeted Gunline/dispatch/FIRE tests 37/37, backend tests 127/127, frontend tests 195/195, production build, syntax check และ `git diff --check` ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-18 | AA1031 | Repeat Fire inherits Initial Fire Order scope
- แก้ `ยิงซ้ำ` ที่เป็น correction แถวแรกให้ fallback ไปยัง firing scope ของ Initial Fire Order ทั้ง frontend worksheet และ backend backfill; Direct FFE BATTERY 4 ปืน + ยิงซ้ำ 3 จึงเพิ่ม 12 นัด.
- ซ่อมข้อมูล AA1031 เฉพาะ cell 158 จาก `⑦` เป็น `⑯` หลังตรวจว่า diff มีเพียง cell เดียว; ไม่แก้ worksheet อีก 6 รายการที่ dry-run ตรวจพบโดยไม่ได้รับคำสั่ง.
- Validation: backend tests 125/125, frontend tests 192/192, production build และ `git diff --check` ผ่าน; dry-run หลังซ่อมไม่พบ AA1031 ค้างและเหลือ worksheet อื่น 6 รายการโดยไม่มี unresolved record.

## 2026-11-18 | Gunline | Separate per-gun FFE shots from Unit total
- แก้ initial Gunline projection ไม่ให้นำ Firing Sheet cell 121 ซึ่งเป็นยอดรวมทั้ง Unit ไปเป็นจำนวน actual shots ต่อปืน; Direct FFE `1 นัด` ของ Unit 4 ปืนจึงแสดง 1 นัดต่อ Gun ขณะที่ FDO ยังคงจำหน่ายรวม 4 นัด.
- เพิ่ม `roundsPerGun` ใน command snapshot, initial `shotSpan` แบบ explicit, legacy projection fallback และ regression coverage สำหรับ FFE 1×4, 2×4 และ Adjust Fire เดิม โดยไม่เปลี่ยน schema/API/Fire Order payload.
- Validation: backend tests 118/118, frontend tests 191/191, production build, syntax check และ `git diff --check` ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-18 | HUB Gunline Status | Compact two-line gun labels
- ยุบข้อความบนกล่อง Gunline Status เหลือสองบรรทัด `GUN N` และ `READY / NOT READY`, ตัดข้อความ progress ภายในกล่อง และคง `FIRED` สำหรับสถานะยิงแล้ว; ไม่เปลี่ยน READY/FIRE workflow, API หรือ reference layout.
- Validation: frontend tests 191/191, production build และ `git diff --check` ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-18 | Fire For Effect | Per-gun READY and total ammunition
- HUB GUNLINE STATUS แสดง G1–Gn จาก Unit `gunCount` แม้ไม่มี Gun User mapping และให้ ADMIN/FDO สลับ READY/NOT READY รายกระบอกของ actual shot ปัจจุบัน โดยตรวจ exact mission/Unit/FP, Active FP, eligibility, EOM และ FIRED ฝั่ง server.
- `ยิงหาผล N นัด` ส่งครบทุกกระบอกของ Unit และเก็บ `ammo.count=N` เป็นจำนวนต่อกระบอก; FDO Record/Firing Sheet จำหน่ายรวม `N × gunCount`, ขณะที่ทุกกระบอกต้อง READY/FIRE ครบก่อนสร้าง actual-shot event เดียว.
- เพิ่ม regression coverage สำหรับ 4/6 gun slots, FFE READY gate และ FFE ammunition multiplication. Validation: backend tests 114/114, frontend tests 191/191, production build, syntax check และ `git diff --check` ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-18 | Computation | Guard empty Unit/FP context
- แก้ `resolveMissionFiringContext` ไม่ให้อ่าน `activeFiringPoint` จาก `null` เมื่อ CFF/หน้าจอยังไม่มี Unit และ FP ที่ resolve ได้; empty context คืนสถานะว่างตามปกติแทน Scenario render crash.
- เพิ่ม regression test ครอบคลุม mission ที่ไม่มี Unit/FP context. Validation: targeted resolver tests 7/7, frontend tests 190/190, production build และ `git diff --check` ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-18 | AA1030 | Resolve new CFF from current Unit and Active FP
- แก้ worksheet computation context ให้ CFF ใหม่ที่ไม่มี `cff.firingUnit` ใช้ Unit ที่เลือกใน HUB + Active FP; หลังออก Fire Order แล้วใช้ issued snapshot/setup เป็น immutable context และ hydrate firing data จาก exact FP.
- เชื่อม current HUB context เข้า hidden worksheet auto-sync เพื่อให้ Observer round refresh คำนวณ DF/QE และ rebuild Firing Sheet เดิมได้ โดยคง backend dispatch safety gate เดิม.
- เพิ่ม regression tests สำหรับ new CFF, issued context หลังสลับ Unit/FP และ legacy setup ที่ snapshot ไม่มี Unit. Validation: frontend tests 189/189, production build และ `git diff --check` ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-18 | ENTITY | Compact modal-header controls
- ย้าย summary `UNIT/FP/TGT-CFF/OBSERVER/UNLINKED/ORPHAN`, search, relationship filters และ `GRAPH/LIST` จาก body ไปอยู่ใน header ของ ENTITY modal เฉพาะ HUB/DUAL โดย portal เข้า shared Modal header slot และยังใช้ Viewer state ชุดเดิม; Classic/Commander ไม่เปลี่ยน.
- Desktop `>=1440px` เรียงใน header บรรทัดเดียว; viewport ต่ำกว่านั้นใช้ icon/compact search และที่ `<=900px` wrap เป็นสองแถว พร้อม 44px touch targets, focus/aria labels และไม่เพิ่ม page-level overflow.
- Validation: frontend tests 186/186 และ production build ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-18 | UNIT DETAIL | Fixed-height three-panel workflow
- ปรับ UNIT DETAIL desktop เป็น `90vw × 90dvh` และ mobile full viewport; Panel รายการกับรายละเอียด scroll ภายในแยกกันพร้อม footer คงที่ โดยปุ่ม `เพิ่มหน่วยยิง/สถานี/ผู้ตรวจการณ์` กินเต็มความกว้าง Panel 2.
- คลิก record เปิดรายละเอียด read-only ก่อน, selected row เรืองเฉพาะ surface, เอาปุ่มแก้ไขออกจาก record และคงปุ่มลบ compact; Panel 3 ใช้ footer `แก้ไข` หรือ `บันทึก / ยกเลิก` ครึ่งต่อครึ่ง และรองรับ server refresh ของ record ที่เลือก.
- JSX parser และ targeted `git diff --check` ผ่าน; production build ถูก block โดยงานเดิมใน `EntityRelationshipViewer.jsx` ที่ import `Binoculars` ซึ่ง `lucide-react@0.395.0` ไม่มี export.

## 2026-11-17 | ENTITY | Lock selected path against node hover
- เมื่อ click/tap เลือก Entity node แล้ว ให้ persistent selection เป็น active path สูงสุดและ ignore hover/focus preview จาก node อื่นจนกว่าจะ deselect; ล้าง transient node state ทันทีตอนเลือกเพื่อไม่ให้เส้นกับ Detail rail สลับบริบท.
- คง History association hover/focus ของ TGT ที่เลือกไว้ เพื่อ preview exact Unit/FP branch ตาม workflow เดิม; ก่อนเลือก node ยังใช้ fine-pointer hover และ keyboard focus preview ได้ปกติ.
- Validation: Entity relationship tests 26/26, frontend tests 186/186, production build และ `git diff --check` ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-17 | Gunline | Columnar Record, per-ammo expenditure, and footer access
- ปรับ `แผ่นบันทึกการยิง` ฝั่ง Gun เป็น semantic table 9 คอลัมน์ `บรรทัดที่ / ประเภทการยิง / กส. / ชนวน / จำนวน / ว. / DF / QE / จำหน่ายสะสม` บน near-full viewport modal; ทุกช่องกึ่งกลาง มีเส้นแบ่ง, sticky header/คอลัมน์แรก และ internal x/y scroll.
- นับจำหน่ายเฉพาะ per-gun actual shot ที่เป็น `FIRED`, normalize และแยกยอดตาม `Shell + Fuze`, รองรับ partial grouped shot span, และแสดงทั้งยอดสะสมรายแถว/สรุปแยกชนิด. FIRE legacy/stale ที่ไม่มี Record ชนิดตรงกันจะขึ้นคำเตือนและไม่ถูกเดาไปปนกับชนิดล่าสุด; ไม่แก้ schema/API/inventory.
- ย้ายปุ่ม `แผ่นบันทึกการยิง` ไป Footer เต็มแถวเหนือ READY/FIRE; EOM ยังเปิด Record ได้และต่อแถวสุดท้าย `จบภารกิจ` โดยไม่เพิ่มกระสุน. สถานะ `บรรจุแต่ไม่ยิง` ทำให้ `ชนวน/ว.` ใช้ neon yellow/neon yellow surface exact เดียวกับ DF/QE และ override time-fuze green cue.
- Validation: frontend 186/186, backend 111/111, production build และ `git diff --check` ผ่าน. Isolated Chrome ยืนยัน 375×812/812×375 ว่า modal ไม่ดัน root ล้น, table เลื่อนภายใน, AA1028 สรุป `รบ./ช.ไว = 7`, AA1026 แสดง EOM + unmatched FIRE warning, และ AA1011 มี `DF/QE/ชนวน/ว.` เหลืองนีออนตรงกันที่ `#FFD400`.

## 2026-11-17 | Fire Order | Unit, Gun User, and ammunition defaults
- Issue Fire Order draft ใหม่ default Element 1 เป็น Unit ที่เลือกผ่าน canonical `BATTERY` และ Element 6 เป็น `1`; ค่า SOP ไม่สามารถทับ default สองจุดนี้.
- Element 2 `Adjusting Element` เปลี่ยนเป็น DDL เฉพาะ active Gun User assignments ของ Unit ปัจจุบัน, แสดง `#N DisplayName`, เลือกปืนเลขต่ำสุดอัตโนมัติ และ block Adjust Fire ถ้าไม่มีปืนที่ match; payload ยังเก็บเพียง `#N`.
- Lot/Charge ของ adjustment และ effect แยกเป็น `งวดงาน` default `ก` กับ read-only `ส่วนบรรจุ` จาก computation CHG; รวมกลับเป็น canonical payload เดิม. เพิ่ม mobile reflow และ 44px controls โดยไม่เปลี่ยน reference layout `>=1440px`.
- Validation: frontend tests 186/186, production build ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-17 | HUB/DUAL CFF LIST | Persistent NEW CFF attention
- เพิ่ม tag `NEW CFF` และ neon yellow pulse ที่ CFF record ใน operational HUB/DUAL เมื่อ canonical mission ยัง `PENDING`, ไม่มี target number และไม่มี issued Fire Order ทั้ง mission/setup; คง cue หลัง reload และไม่แสดงใน TGT LIST, Observer mode หรือ Classic.
- Fire Order ครั้งแรกจาก Unit/FP ใดดับ cue ผ่าน `fireorder:issued` realtime refresh; การแก้ CFF เดิมไม่สร้าง state ซ้ำ และ cancel หลังเคย issued ไม่คืน `NEW CFF` เพราะ target number ยังยืนยัน lifecycle เดิม.
- ใช้เหลืองนีออนสว่าง `#FFD400`, tag ตัวอักษรดำ, row glow ที่ไม่เปลี่ยน geometry, day/night contrast และ Reduced Motion แบบ static cue. Validation: frontend tests 177/177, production build และ `git diff --check` ผ่าน; browser access host ไม่พร้อมจึงตรวจ visual browser pass ไม่ได้.

## 2026-11-17 | Gunline | Match time-fuze cue to DF/QE green
- เปลี่ยนการ์ด `ชนวน / ช.เวลา` และช่อง `ว.` ให้ใช้ surface เดียวกับ DF/QE: พื้น `lime-400` (`#a3e635`), ขอบ `lime-300` (`#bef264`) และตัวอักษรดำ พร้อมคง static glow รอบนอก. ค่า `ว.` ใน Record และ tag `ช.เวลา` ของ Target List ใช้ `lime-300`.
- คง static cue, ข้อความ และ accessible label เดิม จึงไม่เพิ่ม animation และไม่ใช้สีเป็นตัวระบุเพียงอย่างเดียว.
- Validation: frontend tests 171/171, production build และ `git diff --check` ผ่าน. Isolated Chrome ยืนยันทั้งสองการ์ดได้พื้น `rgb(163, 230, 53)`, ขอบ `rgb(190, 242, 100)`, label `rgba(0, 0, 0, 0.7)`, value สีดำ และไม่มี horizontal overflow.

## 2026-11-17 | Gunline | Hide EOM firing controls and rename Record
- เมื่อ target ปัจจุบันของ role `GUN` เป็น `จภ. / EOM` ให้ซ่อน footer `READY/HOLD/FIRE` ทั้งชุดและคืนพื้นที่ด้านล่าง โดยยังคงกรอบแดง, Target List, SYNC, DF/QE, รายละเอียด และ Record ไว้; backend guard เดิมยังปฏิเสธ status mutation หลัง EOM.
- เปลี่ยนชื่อปุ่มและ modal เฉพาะหน้า Gun จาก `บันทึกผลการยิง` เป็น `แผ่นบันทึกการยิง`; ไม่เปลี่ยนชื่อใน FDO/Observer/HUB/DUAL/Classic.
- เมื่อ active record เป็น `ช.เวลา` ให้เน้นสีเขียวค้างทั้งช่อง `ชนวน / ช.เวลา` และช่อง `ว.` รวม label/value/border/glow พร้อม accessible label; ไม่ใช้ animation วนซ้ำ.
- ปรับ modal `แผ่นบันทึกการยิง` เป็น single surface เรียง Record ลงมาและคั่นด้วยเส้นแทน card; Record ที่ใช้ `ช.เวลา` แสดง `ว.` ของนัดนั้นในแถวเดียวกัน.
- Validation: targeted Gun EOM/time-fuze tests 17/17, backend tests 109/109, frontend tests 171/171, production build และ `git diff --check` ผ่าน. Isolated Chrome ที่ 375×812 ยืนยัน EOM ไม่มี footer, bottom padding คืนเป็น 16px, Record เปิดได้, single surface/เส้นแบ่งทำงาน, `ช.เวลา` เน้นเขียวทั้ง `ชนวน` และ `ว.`, แถว Record แสดง `ว. 23.6`, และ `scrollWidth=375`.

## 2026-11-17 | Gunline | Non-blocking EOM red glow
- เปลี่ยน EOM ของ role `GUN` จาก full-screen red overlay ที่ล็อกหน้า เป็นกรอบ/เรืองแดงค้างแบบ `pointer-events:none` พร้อมป้าย `จภ. / EOM` ใน header; หน้า DF/QE และรายละเอียดเดิมยังมองเห็นครบ.
- Target List, SYNC และ Record ยังเปิดใช้งานได้ระหว่าง EOM. ปิดเฉพาะ READY/HOLD/FIRE และคง backend `409 GUNLINE_END_OF_MISSION` เพื่อกัน mutation หลังจบภารกิจ; XO ไม่เปลี่ยน.
- เพิ่ม pure UI-state regression test ยืนยันว่า EOM ไม่ block screen/Record แต่ยัง block status mutation.
- Validation: targeted EOM/sync tests 19/19, backend tests 109/109, frontend tests 170/170, production build และ `git diff --check` ผ่าน. Isolated Chrome ที่ 375×812 บน `Joegun / AA1026` ยืนยัน glow active, ไม่มี full-screen overlay, `pointer-events:none`, Record modal เปิดได้, READY/FIRE disabled และ `scrollWidth=375`.

## 2026-11-17 | Gunline | Manual no-cache SYNC control
- เพิ่มปุ่ม `SYNC` ขวาบนของหน้า role `GUN` ก่อนปุ่มออก ใช้ Lucide refresh icon + text, touch target 44px, disabled/loading state, reduced-motion fallback และ success feedback โดยไม่เพิ่มให้ XO.
- Manual SYNC เข้า refresh queue เดิมแต่บังคับ no-cache fetch ของ `/gunline/me` และ `/gunline/commands`; backend ตอบสอง endpoint ด้วย `Cache-Control: no-store`. Target/record ที่เปิด, READY/FIRE และ immutable dispatch ไม่ถูกเปลี่ยน.
- ตรวจข้อมูลจริงของ `Joegun`, target `AA1027`, นัด 8: FDO worksheet และ Gun immutable dispatch ตรงกันที่ `DF 3719 / QE 309 / ช.ไว`; FIRE ยืนยันแล้ว จึงไม่แก้ persisted evidence.
- Validation: targeted sync tests 18/18, backend tests 98/98, frontend tests 148/148, production build, syntax check และ `git diff --check` ผ่าน. Isolated Chrome ที่ viewport 375×812 ยืนยัน `scrollWidth=375`, ปุ่ม SYNC `95×44px`, ปุ่มออกยังอยู่ใน viewport และ success toast แสดงหลังแตะ. Build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-17 | Gunline | Reconcile FDO and Observer evidence
- แก้ Gun realtime coverage ให้ฟัง round add/update/delete และ Firing Sheet update เพิ่มจาก command, Fire Order, assignment, mission, chart และ entity events เดิม เพื่อรับการเปลี่ยนหลักฐานจาก FDO/Observer ครบขึ้น.
- เพิ่ม visible-tab reconciliation `/api/gunline` ทุก 5 วินาทีแม้ socket ยัง ONLINE เพื่อซ่อมกรณี event หลุด; ใช้ refresh queue เดิมจึง coalesce request, กัน response เก่า และไม่ reset target/record เมื่อ snapshot ไม่เปลี่ยน.
- Backend ส่ง `firing-sheet:updated` หลัง create/update สำเร็จ. คงกฎ explicit first dispatch, immutable dispatched snapshot หลัง FIRE และไม่สลับไป target อื่นอัตโนมัติ.
- Validation: targeted Gun sync tests 17/17, backend tests 98/98, frontend tests 147/147, production build, syntax check และ `git diff --check` ผ่าน. Build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-17 | Gunline | Persistent full-red EOM state
- เพิ่ม `endOfMission` ใน Gun command projection จาก canonical EOM row ที่ตรง exact Mission + Firing Unit + Active FP; ไม่ใช้ global mission status จึงไม่ทำให้ปืนผิดหน่วย/ผิดที่ตั้งยิงขึ้น EOM.
- หน้า role `GUN` แสดง full-viewport red state ค้างพร้อม `จภ. / END OF MISSION` และ target number, ล็อก READY/HOLD/FIRE/Record, ปิด Record modal ที่ค้าง และยังเปิด Target List เพื่อเลือก target อื่นได้. Target List แสดง tag `EOM`; XO ไม่เปลี่ยน.
- Gun ฟัง `mission:status` เพื่อเข้า/ออก EOM realtime และ backend ปฏิเสธ `received/ready/hold/fire` ระหว่าง EOM ด้วย `409 GUNLINE_END_OF_MISSION` เพื่อปิด race จาก client เก่า.
- Validation: backend tests 95/95, frontend tests 144/144, production build, syntax check และ `git diff --check` ผ่าน. Build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size; browser access host ไม่พร้อม จึงตรวจ mobile layout จาก responsive CSS/build แทน visual browser pass.

## 2026-11-17 | ENTITY | Graph zoom and active-path scroll follow
- เพิ่ม control `− / 100% / + / FIT` แบบ fixed bar เหนือ Graph internal scroll รองรับ zoom `50–160%`, รักษาจุดกึ่งกลาง viewport ขณะ zoom และใช้ FIT เพื่อเห็น canvas ทั้งหมดโดยไม่ขยายเกิน 100%; List view และ canonical Entity data ไม่เปลี่ยน.
- เมื่อ scroll แนวตั้ง node ที่อยู่ใน exact selected/hovered/focused path และหลุด viewport จะ follow เข้ามา พร้อมจัด active group แบบ compact ต่อคอลัมน์และคำนวณ SVG edge ใหม่. Node ที่กำลัง hover/focus คงตำแหน่งใต้ pointer และ active nodes วาดเหนือ dimmed nodes.
- แยก layout/follow/fit เป็น pure utility พร้อม regression tests; zoom/scroll/filter/selection คงอยู่เมื่อ Scenario realtime refresh และ controls ใช้ Lucide icon, focus state, reduced-motion และ touch target 44px ตาม responsive/font contract.
- Validation: frontend tests 142/142, production build และ `git diff --check` ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-17 | Primary Computation | Exact-pair EOM cancellation
- เพิ่มปุ่ม `ยกเลิก EOM` ที่ header ของ `PRIMARY COMPUTATION` ใน HUB และ DUAL สำหรับ ADMIN/FDO โดยแสดงเฉพาะ exact Mission+Unit+FP ที่มี canonical EOM; action อยู่ก่อน Expand, มี confirmation/loading state และ touch target ตาม responsive contract.
- เพิ่ม atomic `DELETE /missions/:id/end-of-mission` ลบเฉพาะ EOM lifecycle row ของคู่ที่เลือก โดยคง Fire Order, setup, Record, FIRE events, Gun dispatch/evidence/status และ artifacts อื่น. หากยังมี EOM คู่อื่น mission คง `END_OF_MISSION`; คู่สุดท้ายคืน `previousMissionStatus` พร้อม legacy fallback.
- เพิ่ม pure lifecycle/context utilities และ regression tests ทั้ง backend/frontend; scenario reload, realtime events และ worksheet sync ใช้เส้นทางเดิมหลังยกเลิก. Validation: backend 91/91, frontend 137/137, production build และ `git diff --check` ผ่าน.

## 2026-11-17 | Observer Record | Exact shot pairing and post-FIRE edit mode
- แก้ off-by-one ของ Observer Record: FIRE นัด `N-1` ปลดล็อกแถวผลแก้ `N` และคลิกแถวต้องโหลด `ผลตรวจ N-1 | ผลแก้ N` จาก correction source เดียวกับ summary; กรณี FIRE 1–8 จึงแสดงแถว 2–9.
- Record เดิมเปิด read-only พร้อมปุ่ม `แก้ไข`; หลังแตะจึงเปิด controls และแบ่ง footer เป็น `บันทึก / ยกเลิก` ครึ่งต่อครึ่ง. Cancel คืน snapshot โดยไม่เรียก API; draft ใหม่ยังใช้ปุ่มบันทึกเต็มแถว. UI ยึด touch target 44px และ gap 8px.
- เพิ่ม Observer paired-record transaction เพื่อบันทึก observation/correction พร้อมกันและอนุญาต administrative amendment หลัง FIRE เฉพาะแกนผลตรวจ/ผลแก้. Record/Firing Sheet sync และมี `postFireAmendment`; shot identity, Gun snapshot, FireEvent และ READY/FIRE history ยังคง immutable.
- กำหนด canonical default ทางระยะเป็น `เพิ่ม` และ backend ปฏิเสธค่ามากกว่า 0 ที่ไม่มีด้าน เพื่อไม่ให้ UI แสดง `เพิ่ม` แต่บันทึก `null` แล้ว worksheet fallback เป็น `ลด`.
- ซ่อมข้อมูลจริงตามคำยืนยัน: คง AA1024 นัด 8 เป็น `ลด 25` และเปลี่ยนเฉพาะนัด 9 จาก `side=null / 25` เป็น `เพิ่ม 25` ผ่าน paired-record API. สำรองก่อนแก้ไว้ที่ `/tmp/fdc-aa1024-shot9-before-20261117.json`; sync Auto Worksheet แล้ว Cell 242 แสดง `เพิ่ม 25` และแถว 9 เป็น `DF 4547 / QE 385`.
- Validation: backend 83/83, frontend 128/128, production build, syntax check และ actual AA1024 projection ผ่าน; projection แสดงแถว 2–9 โดยแถว 8=`ลด 25`, แถว 9=`เพิ่ม 25`. Browser plugin host ไม่พร้อม จึงใช้ isolated headless Chrome ตรวจ/กระตุ้น worksheet sync แทน.

## 2026-11-16 | Record Evidence | Manual observations by FIRE-confirmed shot
- ปรับ `คำนวณหลักฐานกะกำหนด` ของ FDO และ Observer ให้ใช้ actual shot จาก `MissionFireEvent` ของ Unit+FP เดียวกัน แล้วเลือกนัดและกรอกผลการตรวจเอง; นัดที่ไม่มี correction record แต่ยิงแล้วจึงยังแสดงและบันทึกได้ ส่วนนัดที่ยังไม่ FIRE ถูกปฏิเสธทั้ง UI และ backend.
- เพิ่ม atomic batch API สำหรับ observation 1–4 นัด โดย upsert เฉพาะ observation-only record (`ammo.count=0`) และไม่แก้ correction/computed/จำนวนกระสุนของ record ที่บันทึกหรือยิงไว้แล้ว. FDO/Observer ใช้ canonical observation เดียวกันและค่าบันทึกล่าสุดชนะ.
- `ช.ไว` รองรับ `ซ้าย/ขวา/0` และตัวหารตามจำนวนที่เลือกจริง; `ช.เวลา` บังคับ 4 นัดและ infer เงื่อนไขจากแตกอากาศ/กระทบแตก. ผลคำนวณเติมเฉพาะ draft ผลการแก้ใหม่ และปิด calculator สำหรับ saved correction.
- UI ใช้ inline controls และ checkbox touch target 44px ภายใน surface เดิมตาม responsive/font contract; เพิ่ม fire-signal arrays และ regression tests ครอบรายการ fired/pending shot รวมถึง shot ที่ไม่มี correction.
- Validation: backend 83/83, frontend 126/126 และ production build ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle size.

## 2026-11-16 | Observer Record | Restore modal for fired shots without corrections
- แก้ modal `บันทึกผลการยิง` ฝั่ง Observer ที่ล้มเป็นหน้าว่างเมื่อรายการ actual shot มีนัดที่ไม่มี correction record ตาม behavior ใหม่ โดยทำ correction summary ให้รองรับ `round=null` และแสดง `ไม่มีผลการแก้` ตามเดิม.
- ตรวจ flow จริงบน `/observer`: เปิด modal ของ AA1024 ได้, แสดง Record 5 นัด และนัดที่ไม่มี correction เปิดเป็นแถว `ยิงแล้ว / ไม่มีผลการแก้` โดยไม่มี runtime exception ใหม่.
- Validation: frontend tests 126/126 และ production build ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle size.

## 2026-11-16 | Observer Record | Progressive Input disclosure
- ซ่อน Input ทั้งก้อนเมื่อเปิด modal `บันทึกผลการยิง` ให้เห็น Record กับ footer ก่อน; เพิ่มปุ่ม footer `เพิ่มผลการแก้` เพื่อเปิด fresh draft และเปลี่ยนเป็น `บันทึกผลการแก้` ขณะ Input เปิด.
- หลัง save สำเร็จ Input ย่อกลับอัตโนมัติ; แตะ saved Record row ยังเปิด Input สำหรับแก้ command เดิม. คง `END OF MISSION`, FIRE gate, payload, grouped evidence และ Firing Sheet เดิม.
- ใช้ footer เดิมแบบ responsive/touch-first จึงคงความสูงปุ่มอย่างน้อย 44px และไม่เพิ่ม horizontal overflow ที่ 375px.

## 2026-11-16 | Observer Record | Split visible shot rows and remove round banner
- แยก grouped correction เฉพาะรายการ Record ของ modal Observer เป็นหนึ่งบรรทัดต่อ actual shot เช่น `3 - 4 / ②` แสดง `3 / ①` และ `4 / ①`; ทั้งสองบรรทัดยังอ้าง `MissionRound` เดียว จึงไม่แตก Firing Sheet, dispatch หรือหลักฐาน Gun.
- เอาโซน read-only `ผลการแก้ นัดที่ / นัดที่` เหนือ Input ออก ให้เริ่มตรง `ประเภทการยิง / นัด`; จำกัดการเปลี่ยนแปลงเฉพาะ `/observer` และคง payload/backend/FDO surfaces เดิม.
- ย้ายเลขนัดไปหัวตารางคู่: `ผลการตรวจ` แสดงนัดที่ผ่านมา และ `ผลการแก้` แสดงช่วงนัดถัดไปซึ่งอัปเดตทันทีตามจำนวนที่ผู้ใช้ปรับ.
- เพิ่ม regression test สำหรับ display projection ของ grouped command และตรวจ frontend test/build พร้อม targeted diff check.

## 2026-11-16 | Adjust Fire | Grouped evidence with per-shot FIRE and observation
- เปลี่ยนคำสั่ง correction หลายนัดให้คงเป็น `MissionRound`/Firing Sheet หนึ่งแถวพร้อม `shotSpan`; actual shots ในช่วงใช้ immutable evidence และ recipient Gun set เดียวกัน แต่ Gun/HUB ต้อง READY/FIRE แยกทีละนัดพร้อมเลขนัดจริงและจำนวนที่เหลือ.
- สร้าง `MissionFireEvent` ทุก actual shot และให้ Observer บันทึก observation-only `ammo.count=0` แยกรายยิง; ระหว่างกลางกลุ่มล็อก correction ใหม่จนบันทึกผลตรวจของนัดสุดท้าย. Observation ไม่ส่งไป Gun.
- `ยิงซ้ำ` reuse exact prior dispatch snapshot/recipients; group ถูกล็อกแก้/ลบหลังมี FIRE นัดแรก. ใช้ semantics เดียวกันกับ Normal, M17 และ AN/TPQ-36 โดยไม่เปลี่ยนรูป Firing Sheet หนึ่งแถวต่อคำสั่ง.
- รัน maintenance แบบ conservative กับข้อมูลเดิม: regroup 12 single-shot rows เป็น 5 grouped commands และลบ material rows ซ้ำ 7 แถวใน AA1011, AA1014, AA1016 และ AA1019; AA1018 ถูกข้ามเพราะมี dispatch/FIRE history. Backup ก่อนแก้อยู่ที่ `/var/folders/83/8td9lg8n4h78fwld81swstsw0000gn/T/fdc-regroup-multi-shot-rounds-1794828548892.json`; dry-run ซ้ำไม่พบกลุ่มค้าง.
- Validation: backend tests 81/81, frontend tests 116/116 และ production build ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle size.

## 2026-11-16 | Firing Sheet | Restore Repeat Fire evidence dispatch
- คืน eligibility และปุ่ม `ส่งหลักฐาน` ให้ saved normal Adjust Fire record `ยิงซ้ำ` เมื่อ worksheet row ของ shot นั้นมี DF/QE แม้ไม่มี correction; dispatch เป็น shot ใหม่และไม่ทับหลักฐานนัดก่อนหน้า.
- คงการปฏิเสธ draft, observation-only, `จบภารกิจ`, M17, TPQ-36 และ Special Correction รวมถึง permission ADMIN/FDO, Unit/FP scope, immutable snapshot, READY/FIRE และ shot-specific recheck เดิม.
- เพิ่ม backend regression tests ครอบ Repeat Fire ที่ไม่มี correction และ EOM ที่ยังส่งไม่ได้; ไม่เปลี่ยน API, schema, payload contract หรือ layout ของ Firing Sheet.
- Validation: backend tests 78/78, frontend tests 115/115, production build, syntax checks และ `git diff --check` ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle size.

## 2026-11-16 | Record of Fire | Isolate Record and FIRE gate by Unit + FP
- เปลี่ยน canonical Record identity เป็น `Mission + Firing Point + Firing Unit`; Normal Adjust, M17 และ AN/TPQ-36 เริ่ม `roundSeq`/FIRE gate ใหม่เมื่อเปลี่ยนคู่ และ restore ชุดเดิมเมื่อกลับคู่เดิม. Observer derive คู่จาก Fire Order ปัจจุบันและเห็นชุดเดียวกับ FDO.
- เพิ่ม owner `firingPointId/firingUnitId` ใน `MissionRound`, unique key ของ `MissionFireEvent` ที่รวม Unit, pair-scoped projection/create/edit/split/delete, Gun dispatch/rewind และ context cue ใน record modal; ป้องกัน record/evidence ของ Unit หรือ FP อื่นปะปนกัน.
- เพิ่ม migration และ backfill แบบ evidence-first. ฐานข้อมูลปัจจุบันย้าย 103/103 records ใน 17 missions สำเร็จจาก Gun dispatch/setup/Fire Order/CFF active FP; verification ไม่พบ missing owner, duplicate sequence หรือ dispatch mismatch. Migration ซ่อม Gunline อีกชุดที่ค้างอยู่ไม่ได้ถูกนำมารันร่วมโดยอัตโนมัติ.
- Validation: Prisma validate/generate, backend 77/77, frontend 108 top-level / 115 total, production build, syntax checks และ targeted diff checks ผ่าน. Build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle size.

## 2026-11-16 | Gunline | Repair missing targets after Fire Order Unit change
- ตรวจข้อมูลจริงพบ `AA1024` ของ `ผตน.11` มี Gunline command ครบ แต่ Gun #1–#2 ยังเก็บ relational `firingUnitId` ของหน่วยเก่า แม้ `commandData.firingUnitId` ถูกอัปเดตเป็นหน่วยใน Fire Order ล่าสุดแล้ว; `/api/gunline/commands` กรองด้วย relational field จึงซ่อน `AA1024` จาก Target List ของหน่วยที่ได้รับคำสั่งจริงและเหลือเพียง `AA1001`.
- ปรับ Gunline command upsert ให้อัปเดต ownership fields `scenarioId / missionId / firingUnitId / firingPointId / gunNumber` พร้อม snapshot ทุกครั้ง เพื่อให้ re-issue หรือการเปลี่ยน Unit ของ Mission + FP เดิมย้าย command ไป Unit ล่าสุดอย่างครบถ้วน.
- เพิ่ม migration ซ่อม command เดิมโดยเทียบ `command_data.firingUnitId` กับ Unit ที่อยู่ใน Scenario เดียวกัน และเพิ่ม regression test สำหรับ stale relational ownership.
- รัน repair กับฐานข้อมูลปัจจุบันแล้ว: `AA1024` ของ Gun #1–#4 มี relational/snapshot Unit ตรงกัน และ query ตาม scope ของ Gun #1 คืนทั้ง `AA1001` กับ `AA1024`. Targeted Gunline tests 8/8, syntax check และ `git diff --check` ผ่าน; full backend suite ปัจจุบันผ่าน 68/74 โดยมี 6 failures ใน fire-confirmation/evidence/observer suites ที่อยู่นอก ownership path นี้.

## 2026-11-16 | Observer | Simplify correction save button
- ปรับเฉพาะปุ่มบันทึกใน modal `บันทึกผลการยิง` ของ Observer ให้แสดงข้อความเดียว `บันทึกผลการแก้` โดยตัดข้อความรองสถานะ FIRE และเลขนัดออกทั้ง visible label และ accessible name.
- คง loading feedback, สี ready/waiting, disabled gate, การแก้ record เดิม, ปุ่มเปิด modal และสถานะพร้อมเลขนัดด้านนอกไว้ตามเดิม; ไม่เปลี่ยน API, payload, permission หรือ persisted state.
- Validation: frontend tests 100 top-level / 107 total, production build และ targeted `git diff --check` ผ่าน. ข้อความสั้นลงภายใน touch target เดิม `min-h-14` จึงไม่เพิ่ม overflow ที่ 375px; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle size.

## 2026-11-16 | Adjust Fire | One shot per Record row
- เปลี่ยน POST/PUT ของ normal `MissionRound` ให้จำนวนมากกว่า 1 แตกเป็นหนึ่ง row ต่อนัดแบบ atomic เช่น `6 - 7 / count 2` กลายเป็น `6 / count 1` และ `7 / count 1`; frontend เดิมจึงแสดงแยกบรรทัดและแต่ละแถวแก้ผลการตรวจได้อิสระ.
- รักษา observation-only `count=0`, computed/correction/ammo fields และจำนวนกระสุนรวม; ไม่เพิ่ม schema. Socket event ส่งทั้ง first round และ `rounds[]` เพื่อให้ consumer เดิมยัง refresh ได้.
- เพิ่ม batch tests สำหรับ explicit range, start label expansion, single-shot และ zero-count observation. Backend tests 59 top-level / 64 total ผ่าน.
- รัน maintenance แบบตรวจ dispatch ก่อนแก้ข้อมูล: legacy multi-shot 7 records ไม่มี Gun dispatch ถูกแยกเป็น 16 single-shot records รวม AA1016 `6 - 7` เป็นแถว `6` และ `7`; หลังตรวจไม่เหลือ `ammo.count > 1` และจัด `roundSeq/roundLabel` ของ correction rows ใน mission ที่เกี่ยวข้องให้ต่อเนื่อง.
- Validation: frontend tests 100 top-level / 107 total, production build และ targeted `git diff --check` ผ่าน. Build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle size.

## 2026-11-16 | Record Evidence | Dynamic quick-fuze denominator
- ปรับ `คำนวนหลักฐานกะกำหนด` โหมด `ช.ไว` ให้ค่าเฉลี่ยทางทิศหารด้วยจำนวน records/นัดที่เลือกจริง: เลือก 1/2/3/4 ใช้ตัวหาร 1/2/3/4 และแสดงตัวส่วนเดียวกันในสมการ.
- รวม calculation กลางให้ modal ของ Observer และ FDO ใช้ผลชุดเดียวกัน; คงเพดาน selection 4 นัด, Round Half to Even, ทางระยะ และเงื่อนไข `ช.เวลา` 4 นัดเดิม.
- เพิ่ม tests ครอบ denominator 1–4 และ record ที่มีหลายนัด; ไม่เปลี่ยน API, schema, payload หรือข้อมูลที่บันทึกไว้เดิม.
- Validation: frontend tests 100 top-level / 107 total, targeted calculation tests, production build และ targeted `git diff --check` ผ่าน. Build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle size.

## 2026-11-16 | Gunline | Align shot ammunition and fuze setting
- ตรวจข้อมูลจริง `AA1018` พบว่า Gun แสดง DF/QE ของนัดที่ 11 ซึ่งเป็น `TIME` แต่ detail card ยังอ่าน `QUICK` จาก issued Fire Order และแสดง `ใน ยผ.` แทนค่า `ว. 17.8` ของแถวนั้น.
- ปรับ Gun Adjust Fire ให้ `จำนวน / กส. / ชนวน / ว.` อ่าน active record นัดเดียวกับ DF/QE; glow อ่าน active record และ Target List tag อ่าน latest record โดยคง Unit/Lot/Charge/TOF จาก issued Fire Order.
- เพิ่ม `shell`, `fuze`, `fuzeSetting` ใน Gunline record projection และ dispatch snapshot; legacy snapshot ที่ไม่มีค่า `ว.` fallback exact worksheet row ขณะที่ snapshot ใหม่คง immutable precedence.
- เพิ่ม backend/frontend regression tests สำหรับ record-over-command precedence, legacy ammo parsing, time-fuze setting snapshot และ legacy fallback.
- Validation: backend tests 56, frontend tests 102, production build และ `git diff --check` ผ่าน; read-only AA1018 projection ยืนยันนัดที่ 11 เป็น `DF 5784 / QE 366 / ① / รบ. / TIME / ว. 17.8`.

## 2026-11-16 | Observer | Paired observation and correction input
- ปรับเฉพาะ Input ของ modal `/observer` `บันทึกผลการยิง` ให้แสดง `ผลการตรวจ | ผลการแก้` คู่กันสำหรับทางทิศ/ทางระยะ/สกต.; Record list ยังเป็นสรุปผลการแก้ และไม่เปลี่ยน layout ฝั่ง FDO/HUB/DUAL/Classic.
- รองรับการกรอกย้อนกลับทั้งสองฝั่ง: ทางทิศใช้ OT Factor กลับด้านซ้าย/ขวาและ Round Half to Even, ทางระยะ map `หน้า/หลัง ↔ เพิ่ม/ลด`, สกต. map `สูง/ต่ำ ↔ ต่ำลง/สูงขึ้น`, และศูนย์ทางทิศเป็น `ไม่แก้`. ถ้าไม่มี OT Factor จะคงค่าต้นทางและแจ้งใน Input; ทางระยะที่เว้นว่างบันทึกเป็น `0` โดยไม่มี side.
- เก็บผลการตรวจทั้ง canonical `corrections.observed*` ให้ FDO อ่านได้และ `observerObserved*` สำหรับ round-trip ของ Observer พร้อมใช้ `recordKind=combined` เมื่อมีผลการตรวจ บน `MissionRound` เดิม โดยไม่เพิ่ม API/schema/permission.
- เพิ่ม pure tests สำหรับ forward/reverse, zero, missing OT, clear, half-even tie, range default zero และ shared FDO fields; อัปเดต Fire Mission Processing root/wiki mirror กับ responsive contracts.
- Validation: frontend tests 91 top-level / 98 total, production build และ targeted `git diff --check` ผ่าน. Browser CUA host ไม่พร้อมใช้งาน จึงไม่มี visual browser pass; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle size.

## 2026-11-16 | Observer | Move FIRE waiting state into record buttons
- เอา banner `WAITING FIRE / FIRE RECEIVED / WAITING NEXT FIRE` ออกจากหน้า Observer summary และ modal `บันทึกผลการยิง`; ตัด helper warning ที่ซ้ำใต้ Input.
- ปุ่มเปิด `บันทึกผลการยิง` แสดงข้อความรอง `รอ FIRE ORDER`, `รอ FIRE นัดที่ N` หรือ `รับ FIRE แล้ว · นัดที่ N` พร้อม semantic neon yellow/green state และยังเปิด modal ได้ระหว่างรอเพื่อดู/แก้ record เดิม.
- ปุ่ม `บันทึกการปรับแก้` ใน modal แสดงสถานะในตัวปุ่ม: draft ใหม่ถูก disabled ระหว่างรอ, พร้อมบันทึกเมื่อรับ FIRE และ record เดิมยังแก้ได้โดยไม่ถูก gate ของนัดใหม่ล็อก. คง server-side FIRE gate, socket/toast, API, schema, payload และฐานข้อมูลเดิม.
- Validation: frontend tests 78 top-level / 85 total และ production build ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle size.
- อัปเดต Fire Mission Processing root/wiki mirror และ responsive contracts ให้ตรงกับ button-state behavior ใหม่.

## 2026-11-16 | Gunline | Hide Firing Sheet correction details
- ตัดกล่อง `หลักฐานที่ส่งจาก Firing Sheet` และค่าแก้ทางทิศ/ทางระยะ/สกต. ออกจากหน้า `/gunline` เพื่อให้ Gun เห็นเฉพาะข้อมูลปฏิบัติที่ต้องใช้ยิงและลดความสับสน.
- คง dispatch metadata, record นัดล่าสุด, DF/QE, READY/FIRE, green/neon yellow flash, Target List badge และ `NEW` tag ตามเดิม; ไม่เปลี่ยน backend, API, schema, payload หรือ Firing Sheet workflow.
- อัปเดต Fire Mission Processing root/wiki mirror ให้ระบุชัดว่า correction metadata ใช้ภายใน projection ได้แต่ห้ามแสดงเป็นกล่องรายละเอียดบนหน้า Gun.
- Validation: frontend tests 78 top-level / 85 total ผ่าน, production build และ targeted `git diff --check` ผ่าน. Browser CUA host ไม่พร้อม จึงตรวจด้วย build/static source assertions แทน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle size.

## 2026-11-16 | Gunline | New firing evidence alert
- เพิ่ม detection ฝั่ง role `GUN` จาก successful `/gunline/commands` snapshots: command ใหม่, `recordRows[].shotNumber` ใหม่ หรือ dispatch version/signature ใหม่แจ้งครั้งเดียว; initial load, record edit/delete ทั่วไป, status change และ duplicate refresh ไม่แจ้งซ้ำ.
- หลักฐานของ target ปัจจุบันเลือก record นัดล่าสุดทันทีและ full-viewport green flash 10 ครั้งใน 5 วินาที. หลักฐาน target อื่นใน FP ปัจจุบัน neon yellow flash 1 ครั้งใน 0.5 วินาที, ไม่สลับ target และเพิ่ม session-local unread แยก target; green alert มี priority. XO ไม่ใช้ behavior นี้.
- ปุ่ม Target List แสดง numeric unread badge เฉพาะ FP ที่เลือก; row แสดง `NEW` ข้างหมายเลข target และล้างเฉพาะเมื่อผู้ใช้เลือก target นั้น. Unread ของ FP อื่นยังเก็บแต่ซ่อนจนเลือก FP, ไม่ replay flash ตอนสลับ FP และ reset เมื่อ reload/login หรือ mapping เปลี่ยน.
- Overlay ไม่ block controls, respect safe-area, ใช้ `aria-live` และ static color-frame fallback สำหรับ `prefers-reduced-motion`; badge/tag ใช้ Chakra Petch semantic label size และรักษา DF/QE grid ที่ 375px.
- เพิ่ม pure tests สำหรับ latest shot, resent dispatch, duplicate/edit/delete suppression, multi-target batch, unread dedup/prune และ explicit per-target clear. Validation: frontend tests 74 top-level / 81 total ผ่าน, production build และ targeted `git diff --check` ผ่าน. Browser CUA host ไม่พร้อม จึงตรวจ responsive ด้วย build/static CSS แทน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle size.
- อัปเดต Fire Mission Processing root/wiki mirror และ Responsive Web rule ให้ตรงกับ Gunline behavior ใหม่; ไม่เปลี่ยน backend, API, schema, payload หรือ permission.

## 2026-11-16 | Observer | Exclude FDO observation-only rows from correction records
- ตรวจ AA1018 พบว่า `MissionRound` ชนิด `observation` ของ FDO ถูก Observer นำไปรวมในลำดับผลการแก้ จึงดันรายการที่ควรเป็นนัด `2, 3` ให้แสดงเป็น `2, 3, 4` และทำให้ FDO/Observer เห็นเลขนัดไม่ตรงกัน.
- เพิ่ม Observer record projection ที่นับและเปิดแก้เฉพาะ `correction`, `combined` และ legacy record ที่ไม่มี `recordKind`; `observation` ของ FDO ไม่แสดงใน Record list และไม่เลื่อนเลขผลการแก้ถัดไป.
- Record Evidence ยังคงได้รับ observation-only row พร้อมเลขนัดเดิม เพื่อไม่ทำข้อมูลหลักฐานกะกำหนดหายหรือเปลี่ยนความหมาย. ไม่แก้/ลบข้อมูล AA1018 เดิม และไม่เปลี่ยน API, schema, payload หรือ permission.
- Validation: frontend tests 70 top-level / 77 total ผ่าน และ production build กับ targeted `git diff --check` ผ่าน. Fixture แบบ AA1018 ให้ Observer records `2, 3`, next `4`, evidence labels `2, 1, 3`. Browser CUA host ไม่พร้อมใช้งาน จึงไม่มี visual browser pass ใน session นี้; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle size.
- อัปเดต Fire Mission Processing root/wiki mirror และ Observer responsive contract ให้ตรงกับ projection ใหม่.

## 2026-11-16 | Adjust Fire | Zero correction plots and selectable zero evidence
- ตีความผลการแก้ที่บันทึกแล้วซึ่งว่างหรือเป็น `-`/`—` เป็นผลตรวจ `0` และแสดงตำบลระเบิดที่พิกัดกึ่งกลางของ modal `ตำบลกลุ่มระเบิด`; marker ศูนย์ไม่รับ visual stagger จึงอยู่ `ทางทิศ 0 / ทางระยะ 0` จริง พร้อมคำอธิบาย `ตรงแนว / เป้าหมาย`.
- ผลการตรวจ `0`, `-`, `—` หรือว่างใน source ของ `คำนวนหลักฐานกะกำหนด` normalize เป็น `0`, เลือกได้และนับเป็นหนึ่งนัดทั้ง shared calculator ของ Observer และ FDO. ไม่แก้ record ต้นทางและไม่สร้าง persisted explosion point.
- คงการตัด `ยิงซ้ำ`/`จบภารกิจ` และ first-round correction ออกจาก fallback; ไม่เปลี่ยน M17, AN/TPQ-36, API, schema, payload หรือ permission.
- Validation: frontend tests 70 ผ่าน, production build และ targeted `git diff --check` ผ่าน. Headless Chrome ด้วย mocked API ตรวจ HUB/Classic/DUAL ที่ 1440px และ HUB ที่ 375/768px: marker อยู่ `translate(50 50)`, zero evidence enable/เลือกเป็น `1/4`, ไม่มี page error และไม่มี mutation ระหว่างตรวจ. Build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle size.
- อัปเดต Fire Mission Processing root/wiki mirror ให้ตรงกับ zero semantics ใหม่.

## 2026-11-15 | Observer | Record footer actions
- ตัดปุ่มลบออกจาก modal `บันทึกผลการยิง` เฉพาะหน้า `/observer`, เปลี่ยนชื่อ action หลักเป็น `บันทึกการปรับแก้` และจัด footer เป็นสองช่องร่วมกับ `END OF MISSION`.
- รวม body เป็น single surface เต็ม modal และใช้เส้นแนวนอนแบ่ง Record/Input/read-only/footer แทน section card ที่มีกรอบและพื้นหลังแยก.
- ไม่เปลี่ยน API/payload/permission และไม่กระทบปุ่มหรือ flow ลบของ HUB/DUAL/Classic.

## 2026-11-15 | Observer | Record Evidence calculation workflow
- เพิ่มประเภทการยิงฝั่ง `/observer` ที่แสดงชื่อ `คำนวนหลักฐานกะกำหนด`; เมื่อเลือกแล้วปุ่มเต็มความกว้าง enable และ pulse เฉพาะกรอบ ก่อนเปิด calculator เดียวกับ FDO.
- แยก Record Evidence calculator เป็น shared component เพื่อให้ FDO และ Observer ใช้สูตร, Round Half to Even, OT Factor, Q/TIME conditions และ source presentation ชุดเดียวกัน. ค่าใหม่เติม draft โดยไม่ auto-save; การแก้ saved round PUT ทันทีผ่าน Observer OWN route เดิม.
- แก้ source builder ให้แตก `roundLabel/count` แบบหลายลูกเป็นแถวละหนึ่งนัด: ช่วง `5 - 6 - 7` แสดงเป็น `นัด 5`, `นัด 6`, `นัด 7` แยกกัน จำนวนแถวละ 1 และผลตรวจที่ยังว่างแสดง `—` แบบ disabled แทนการถูกกรองออก.
- เพิ่ม responsive modal ที่ใช้ internal scroll, `96dvh`, safe-area และ touch target 44px โดยไม่เปลี่ยน backend schema/API หรือ permission.
- Validation: frontend tests 67 ผ่าน (รวม explicit range, count expansion และ observation-only source), production build และ targeted diff checks ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle size.

## 2026-11-15 | UI | Admin Scenario landing and member modal
- เปลี่ยน post-login home ของ ADMIN จาก `/admin` เป็น Scenario List ที่ `/`; role อื่นและ route `/admin` เดิมไม่เปลี่ยน.
- ปุ่ม `ADMIN` ใน Scenario List และ HUB/DUAL header เปิด Member Management modal กลางพร้อม black backdrop, body scroll lock, focus trap, Escape/backdrop close และ focus return. Desktop ใช้ `92vw × 88dvh`; mobile ใช้ fullscreen `dvh` พร้อม safe-area และ internal scroll.
- ย้าย approve/reject/suspend dialog ของสมาชิกมาใช้ shared modal stack เพื่อให้ nested modal จัด focus/scroll lock ถูกต้อง และเพิ่ม `ADVANCED ADMIN` สำหรับไปเครื่องมือ Firing Tables/Devices/User mappings เดิม.
- ไม่เปลี่ยน API, database schema, payload หรือ permission; ใช้ Chakra Petch และ theme tokens เดิม.
- Validation: frontend tests 64 ผ่าน, production build และ `git diff --check` ผ่าน. Browser CUA host ไม่พร้อมใช้งาน จึงยังไม่ได้เก็บ visual pass จากเบราว์เซอร์ใน session นี้; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle size.

## 2026-11-15 | UI | Single-surface record modal and separate plot dialog
- ปรับ Legacy Adjust modal `บันทึกผลการยิง` ใน HUB/DUAL/Classic ให้เป็นพื้นเขียวเข้ม HUB เดียวและมุมเหลี่ยม ใช้เส้นแบ่ง summary/ผลการตรวจ/ผลการแก้แทนกรอบการ์ด. Desktop เหนือ 1100px ใช้สองตารางสัดส่วน 25:43; จอเล็กเรียงแนวตั้งและคง internal scroll, sticky headers และ touch targets เดิม.
- ย้ายแผนภาพออกจากพื้นที่ตารางไป modal `ตำบลกลุ่มระเบิด` เปิดซ้อนผ่าน `แสดงตำบลกลุ่มระเบิด`; หน้าต่างหลักยัง mounted จึงคง draft, edit state และ scroll. ใช้ focus trap/Escape/return focus ของ Modal เดิม และ reset สถานะเมื่อปิดหน้าต่างหลัก เปลี่ยน CFF หรือออกจาก Adjust.
- Modal แผนภาพใช้ palette เดียวกัน กริดจัตุรัส และ semantic Chakra Petch tokens; รองรับ safe-area และจอแนวนอนเตี้ยด้วย scroll ภายใน. ใช้ข้อมูลและ handlers เดิม ไม่มีการเปลี่ยนสูตร, API, payload หรือสิทธิ์ และการเปิด/ปิดไม่เขียนข้อมูล.
- Validation: production build และ targeted `git diff --check` ผ่าน. ทดสอบ headless Chrome ด้วย mocked API ใน HUB/Classic/DUAL; ตรวจ viewport 375/768/1440/1920px และ 844×390, เส้นแบ่ง/overflow/สัดส่วนกริด, draft/edit/scroll preservation, focus trap/return focus, Escape/close/backdrop, เปิดหน้าต่างหลักใหม่แล้วแผนภาพปิด และ row save/delete callbacks ผ่าน. ไม่มีการใช้ฐานข้อมูลจริงในการทดสอบ UI; build มีคำเตือนเดิมเรื่อง Browserslist data และ bundle size.
- อัปเดต Fire Mission Processing root/wiki mirror และ responsive rules ให้ตรงกับ layout และ lifecycle ใหม่.

## 2026-11-15 | UI | Remove ready-state copy from ENTITY activation footer
- ตัดข้อความ `พร้อมใช้งานความสัมพันธ์ที่เลือก` ออกจาก Footer ของ Detail Panel เมื่อ activation พร้อมใช้งาน; คงข้อความช่วยเหลือเฉพาะ disabled/error state และคงปุ่ม HUB/DUAL เดิม.

## 2026-11-15 | UI | Activate HUB and DUAL context from ENTITY
- เพิ่ม activation footer เฉพาะ TARGET/CFF ใน ENTITY modal: normal HUB ใช้ `ACTIVATE IN HUB`; DUAL ใช้ `ACTIVATE LEFT PANEL` / `ACTIVATE RIGHT PANEL` และเปลี่ยน focus ตามฝั่งที่กด. Commander กับ Classic ไม่ได้รับ action นี้.
- ผูก History ด้วย canonical Unit/FP IDs: relationship เดียว auto-select, หลาย relationship ต้องเลือกแถว History; fine-pointer hover และ keyboard focus preview กิ่งเดียว ส่วน stale/cancelled Fire Order อ่านได้แต่เลือกไม่ได้.
- Normal HUB reuse Active FP workflow เดิมรวม AOL/DF 4400/Safety แล้วเปิด TGT LIST/เลือก Mission; DUAL เปลี่ยนเฉพาะ browser-scoped side context ไม่เรียก global activation. Modal ปิดหลังสำเร็จและคงเปิดพร้อม error เมื่อไม่สำเร็จ.
- ปรับ Detail rail เป็น scroll body + safe-area footer, touch target อย่างน้อย 44px และ DUAL actions stack บน mobile. เพิ่ม pure tests สำหรับ exact association/history, stale records, validation และ destination-specific DUAL update.
- Validation: frontend tests 64 ผ่านและ production build ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle size.

## 2026-11-15 | Runtime fix | Scenario load after chart visibility and Observer ordering
- พบฐานข้อมูล local ยังไม่ได้ใช้ migration `20261115000300_chart_visibility_observer_order` และ Prisma Client เก่าไม่รู้จัก `Observer.sortOrder` / `chartVisibilityPreference`; query ของ Scenario ที่ใช้ลำดับ Observer ใหม่จึงล้มเหลว.
- Apply migration ที่มีอยู่ด้วย `prisma migrate deploy`, generate Prisma Client ใหม่ และ restart backend ผ่าน nodemon เพื่อใช้ client ใหม่. ไม่มีการ reset/delete ฐานข้อมูลหรือเปลี่ยนสิทธิ์ผู้ใช้.
- Validation: migrations ทั้ง 15 รายการ up to date; อ่าน Scenario list และรายละเอียดด้วย query ชุดเดียวกับ route ได้ครบ 4 Scenario / 10 Observer, อ่าน chart visibility ได้, backend/proxy health ตอบปกติ และ observer access/order tests ผ่าน 7 รายการ.

## 2026-11-15 | UI | Legacy record modal hierarchy and HUB palette
- ปรับ modal บันทึกผลการยิงของ HUB/DUAL/Classic เฉพาะ Legacy Adjust: ใช้พื้นเขียวเข้ม/เส้นขอบ olive/ข้อความจาก HUB และมุมเหลี่ยมตาม feedback ล่าสุดของผู้ใช้. ลดสีรายคอลัมน์และชนวน, ยกเลิกแสงเรือง และคงความชัดของ saved rows; ผลการแก้ ซ้าย/เพิ่ม/สูงขึ้น ใช้ olive, ขวา/ลด/ต่ำลง ใช้แดง พร้อมเครื่องหมายเลือกและ accessible labels.
- แยกหัวข้อผลการตรวจ/ผลการแก้ชัดขึ้น, จัดระดับปุ่มแก้ไข/บันทึก/ลบ, ใช้ semantic Chakra Petch tokens, numeric fields ไม่ตัดบรรทัด, sticky table headers และ keyboard-focusable scroll regions. Modal ใช้ focus trap, Escape และ return focus จาก component เดิม.
- Desktop ตั้งแต่ 1800px ใช้สาม panel คู่กัน; 1101–1799px วางสองตารางคู่กันและแผนภาพด้านล่าง; 1100px ลงมาเรียงแนวตั้งพร้อม safe-area/internal scroll และเป้าหมายสัมผัส 44px. คงข้อมูลและสถานะแผนภาพเมื่อซ่อน/แสดง และคง EOM เป็นแถวแดงเรียบ.
- แก้ render blockers ที่พบระหว่างตรวจทั้งสาม surface: ย้าย activeMetRecord ให้ Classic ใช้ได้ และกำหนด default editForm ว่างให้ DUAL read-only CFF Details. ไม่เปลี่ยน API, payload, permissions, สูตร หรือ handlers ของการบันทึก.
- Validation: frontend tests 58 ผ่าน; production build ผ่าน (คำเตือนเดิมเรื่อง Browserslist และ bundle size). ตรวจ Chrome ด้วย API fixtures ที่ 375/768/1440/1920px, เปิด modal จาก HUB/DUAL/Classic, saved/edit/draft/save/delete/EOM, สีหลัง toggle, Cell No., ซ่อน/แสดงแผนภาพ, keyboard trap/Escape, day-theme contrast และ touch targets. ใช้ฐานข้อมูลจำลองใน browser เท่านั้น. Contrast ของข้อความใน palette ใหม่ไม่น้อยกว่า 4.64:1; diff checks ผ่าน.
- อัปเดต Fire Mission Processing root/wiki mirror และ responsive rule; รักษางานเดิมใน workspace. สไตล์ใหม่ไม่ครอบ Observer, M17, TPQ36, Precision หรือ Record Evidence.

## 2026-11-14 | UI | Entity hover and focus path preview
- เพิ่ม transient path preview ให้ Graph/List: fine-pointer hover และ keyboard focus แสดง node glow, exact end-to-end edges และลดเฉด node อื่นเหมือน click โดยไม่เปลี่ยน persistent selection, Detail Panel, draft หรือ `aria-pressed`; pointer/focus ออกแล้วกลับ path ที่คลิกไว้.
- ล็อก path ระหว่าง inline edit และจำกัด pointer preview ด้วย `(hover: hover) and (pointer: fine)` เพื่อไม่ให้ touch device เกิด hover ค้างหรือ first-tap conflict; keyboard focus ring และ tap selection เดิมยังคงอยู่.
- เพิ่ม pure interaction-precedence test และอัปเดต Fire Mission Processing root/mirror กับ responsive rules. Validation: frontend tests 36, production build และ `git diff --check` ผ่าน; build มีคำเตือนเดิมเรื่อง Browserslist data และ bundle size.

## 2026-11-14 | UI | Composite Target/CFF end-to-end Entity paths
- รวม CFF กับ Target เป็น logical `TARGET/CFF` node เดียวใน Graph/List โดยแสดง Target Number และ CFF number/Warning Order สองบรรทัด; relationship เหลือสี่คอลัมน์ `UNIT → FP → TARGET/CFF ← OBSERVER` โดยไม่เปลี่ยน API หรือ schema.
- ทุก selection แสดง exact end-to-end branch ทั้งสองฝั่ง: Unit ถึง Observer, Observer ถึง Unit และ FP/TARGET-CFF ถึงต้นทางที่สัมพันธ์จริง โดยไม่ไหลไป target พี่น้อง.
- รวม Observer, Warning Order และข้อมูลเป้าหมายไว้ใน composite inline editor. คง detail/edit panel ด้านขวา และให้ Graph/List ด้านซ้ายวัดความกว้างจริงเพื่อกระจายสี่คอลัมน์เต็ม canvas โดยไม่เหลือโซนว่าง; summary strip ไม่มี track ว่างจากคอลัมน์ CFF เดิม.
- Validation: frontend tests 35 ผ่าน; production build และ `git diff --check` ตรวจใน session เดียวกัน.

## 2026-11-14 | UI | Directional Entity relationship selection
- เปลี่ยน Entity node selection จาก undirected connected-component traversal เป็น directional path: UNIT/OBSERVER กระจายถึง TGT, FP/CFF แสดงครบเฉพาะกิ่ง และ TGT ย้อนเฉพาะ Unit/FP กับ Observer/CFF ที่สัมพันธ์จริงโดยไม่ไหลไป TGT พี่น้อง.
- Graph highlight ด้วย exact edge id; Graph/List ใช้ node path เดียวกัน ขณะที่ search/filter คง behavior เดิม. เพิ่ม screen-reader path summary โดยไม่เปลี่ยน layout, API, database, permission หรือ inline edit.
- เพิ่ม pure resolver tests ครอบคลุมหลาย FP/Unit, Observer หลาย CFF, shared TGT, intermediate branch และ manual target.
- Validation: frontend tests 35, production frontend build และ `git diff --check` ผ่าน; build มีคำเตือนเดิมเรื่อง Browserslist data และ bundle size.

## 2026-11-14 | Software/UI | COMMANDER Entity inline editing and realtime node status
- เพิ่ม application role `COMMANDER` แยกจาก XO พร้อม registration/approval/login routing, สิทธิ์อ่านทุก Scenario และ dedicated routes `/commander` กับ `/commander/scenario/:id/entity`; ไม่เพิ่มสิทธิ์ Fire Order, computation, Safety หรือ XO workflow และถอด Entity entry ออกจาก XO.
- เพิ่ม inline `EDIT / SAVE / CANCEL` ใน Entity detail rail สำหรับ ADMIN/FDO/COMMANDER ครอบคลุม Unit, FP, Observer active position, CFF, logical TGT และ manual TGT; system ID/status/target number/derived links ยัง read-only. Observer coordinate update sync active ObserverPosition กับ compatibility mirror ใน transaction เดียว.
- ลด node เหลือสองบรรทัดและสูง 56px, ตัด type label ที่ซ้ำหัวคอลัมน์, แสดง `O`/`NEW` เป็น absolute tag มุมขวาบนไม่กินพื้นที่ node. `NEW` ใช้ server `createdAt` 5 นาทีทุกเครื่อง; เพิ่ม nullable `Position.createdAt` โดยไม่ backfill target เก่า.
- Realtime refresh คง filter/selection และ dirty fields พร้อม rebase ช่องที่ยังไม่แตะและแจ้ง remote update; orphan แก้ไม่ได้. อัปเดต Fire Mission Processing root/mirror, responsive rules และ Agentic schema.
- Apply migration `20261114000100_commander_entity_edit` กับฐานข้อมูล local แล้ว. Validation: frontend tests 31, backend tests 36, production frontend build, Prisma schema validation และ `git diff --check` ผ่าน; build มีคำเตือนเดิมเรื่อง Browserslist data และ bundle size.

## 2026-11-14 | Software | Observer OWN-only access and correction button colors
- จำกัด Observer ให้ใช้เฉพาะ CFF ของ active mapped Observer ใน Scenario เดียวกัน รวม legacy nested Observer ID; missing/conflicting identity ถูกปฏิเสธ. บัญชีที่ผูก Observer เดียวกันใช้ OWN ร่วมกัน. ข้อกำหนดนี้แทนที่ Scenario-wide Observer adjustment records เมื่อ 2026-11-12.
- เพิ่ม authenticated API allowlist, ownership guards สำหรับ read/write/rounds/EOM, server-side filtering ของ list/snapshot/count และ response projection ที่ไม่แนบรายงานเทคนิค. Foreign/missing mission IDs ตอบ 404, API รายงาน/aggregate ที่อยู่นอกหน้า Observer ตอบ 403. Round mutations ของ Observer รักษา computed data เดิมฝั่ง server; ไม่เปลี่ยนสิทธิ์ของ role อื่นหรือ schema.
- แยก Observer refresh/presence/user rooms ออกจาก Scenario payload broadcasts. Socket connect/join ตรวจ role/status จากฐานข้อมูล; admin remap/disable ถอน room เดิมและแจ้ง access-changed เฉพาะบัญชี. Frontend ใช้คิวโหลด mapping, reset context ตาม ownership, ปิด modal/draft เมื่อหมดสิทธิ์ และไม่รับ response จาก scope เก่า.
- Modal บันทึกผลการยิงของ Observer ใช้สีเขียวเดียวกันสำหรับ ซ้าย/เพิ่ม/สูงขึ้น และสีแดงเดียวกันสำหรับ ขวา/ลด/ต่ำลง โดยคง labels, typography และ selection behavior เดิม.
- Validation: backend tests 34 และ frontend tests 26 ผ่าน; production frontend build ผ่าน (มีคำเตือนเดิมเรื่อง Browserslist และ bundle size). ตรวจ Chrome ด้วยข้อมูลจำลองและ API routes จริงบน in-memory fixture ที่ CSS viewport 375px/1440px: OWN-only list, สีปุ่มทั้งสองชุด, remap ขณะ snapshot ค้าง, ownership loss ขณะเปิด modal และ disabled mapping ผ่าน. ไม่ใช้หรือเปลี่ยนฐานข้อมูลจริงในการทดสอบ.
- ปรับ Fire Mission Processing rule และ wiki mirror พร้อม responsive/obs.md ให้ตรงกับสิทธิ์ใหม่; รักษางานเดิมที่แก้ค้างไว้ใน workspace.

## 2026-11-14 | UI | Fire Mission Entity relationship viewer
- เพิ่ม `ENTITY` ข้าง `UNIT DETAIL` ใน HUB/DUAL/Classic สำหรับ `ADMIN/FDO` และข้าง `GUN/FP` สำหรับ `XO`; role อื่นไม่เห็น entry point และ viewer เป็น read-only ไม่มี edit/delete/link/unlink action.
- ปรับ relationship model ให้ TGT เป็น nexus สองสาย: `UNIT → FP → TGT` จาก Firing Unit/Firing Point/setup และ `OBSERVER → CFF → TGT` จากเจ้าของ CFF/target projection ทำให้ Commander ตรวจได้ทั้งหน่วยยิงที่รับเป้าหมายและผู้ตรวจการณ์ที่ส่ง CFF โดยไม่สร้าง schema หรือ database record เพิ่ม.
- เพิ่ม Graph/List โดยวาง TGT เป็น nexus กลางระหว่าง firing path และ CFF provenance path, connected-path highlight, detail rail, search, `ALL/CONNECTED/UNLINKED`, `MANUAL · UNLINKED`, `ORPHAN`, live ScenarioContext refresh และ modal `92vw × 88dvh`; mobile fullscreen safe-area เริ่มที่ List พร้อม internal scroll และ touch target 44px.
- เพิ่ม pure relationship builder และ regression tests สำหรับ 1:N Unit/FP, CFF/TGT หลาย FP, Observer source, manual target และ orphan references; ไม่เปลี่ยน API, payload, permission middleware, calculation หรือ persisted state.

## 2026-11-12 | UI | Scenario action strip and shared presence footer
- เปลี่ยน Scenario AppHeader จาก action ที่มองเป็นปุ่มแยกกรอบให้เป็นแถบยาวต่อเนื่องคั่นด้วยเส้น รวม mode/theme/logout โดยคง semantic button, title, aria, focus-visible และ action เดิมทั้งหมด.
- ย้าย socket presence ออกจาก header ลง status footer เดียวกับ `ONLINE / MET / NO MET`; แสดง username + role, รองรับรายการยาวด้วย internal scroll และ day/night theme.
- เปิด status footer ชุดเดียวกันใน HUB, DUAL และ CLASSIC พร้อม touch target/safe-area สำหรับจอแคบ โดยไม่เปลี่ยน socket, API, permission, calculation หรือ persisted state.

## 2026-11-12 | Software/UI | Shared FP order and richer Firing Unit picker
- ย้ายลำดับ Firing Point จาก browser localStorage ไปเป็น `FiringPoint.sortOrder` ระดับ Scenario พร้อม migration/backfill, transactional reorder endpoint และ real-time mutation event; HUB บันทึกเมื่อปล่อย drag ส่วน DUAL, Chart, Gunline และ XO อ่านลำดับ canonical เดียวกันทุก user/device และ FP ใหม่ต่อท้าย.
- เพิ่ม pure validation สำหรับ reorder เพื่อ reject duplicate/unknown ids และ preserve FP ที่ถูกสร้างพร้อมกัน; migration ถูก apply กับฐานข้อมูลปัจจุบันแล้ว โดย 4 Scenario / 15 FP มีลำดับต่อเนื่องครบ.
- ปรับ HUB Firing Unit trigger/modal ให้แสดงชื่อหน่วย / Call Sign และบรรทัดรองโทน muted `AZ / DF / GUNS / MVV` จากข้อมูลจริง รองรับ night/day โดยไม่เปลี่ยน selection, API payload หรือ Fire Mission Processing context.

## 2026-11-12 | UI | Group HUB/DUAL panel header actions
- รวมปุ่มและ action-like addon ของ Panel header ใน HUB/DUAL เป็น trailing group ชิดขวาเรียงติดกับ expand/minimize โดยคงลำดับ action และให้ปุ่มขยายเป็นปุ่มสุดท้าย.
- ล็อกปุ่ม expand/minimize เป็นสี่เหลี่ยมจัตุรัส `24×24px` บน dense desktop และ `44×44px` ที่ touch breakpoint/expanded surface พร้อมคง focus ring, aria และ interaction เดิม; ไม่มี API, payload, permission, calculation หรือ persisted state เปลี่ยนแปลง.

## 2026-11-12 | Software | Reverse observation from Observer correction
- Legacy Adjust Fire modal derive ผลตรวจนัดก่อนหน้าจาก saved correction ของ Observer อัตโนมัติ: ทางทิศกลับด้าน หาร OT Factor และปัด Round Half to Even ใกล้ 1 mil; ทางระยะแสดงเฉพาะ `หน้า/หลัง` จาก `เพิ่ม/ลด`; ค่า `ไม่แก้/0` แสดง `0` โดยไม่มีด้าน และไม่เดาค่าตำบลกระสุน.
- ค่าที่ derive เป็น client draft พร้อม source signature เท่านั้น ไม่เปลี่ยน API/schema/payload/socket; saved observation หรือค่าที่ผู้ใช้แตะเองมีสิทธิ์สูงกว่า และ source ที่แก้/ลบจะกระทบเฉพาะ auto-derived row.
- เพิ่ม pure utility และ regression tests สำหรับทิศ, OT Factor, label ช่วง, half-to-even, หน้า/หลัง, zero, invalid factor และ lifecycle rows; จำกัด behavior ที่ Legacy Adjust Fire ของ HUB/DUAL/Classic.
- แก้ React hook-order regression ที่ทำให้ Scenario render ล้มหลังข้อมูลโหลด และเปลี่ยน precedence เป็นรายช่อง: saved observation ที่มีค่าเดิมยังชนะ แต่ช่องว่าง/`-` แสดงค่าคำนวณย้อนกลับได้โดยไม่ persist หรือทับ record; เพิ่ม regression tests สำหรับ saved partial observation.

## 2026-11-12 | Software | Pair-level Fire Order cancel from HUB TGT LIST
- แยกปุ่มลบ CFF-derived row ใน HUB `TGT LIST` ออกจาก full CFF delete: ปุ่มส่ง `missionId + Active firingPointId` ไปยัง Fire Order cancel endpoint จึงลบเฉพาะ setup/worksheet/Met-Special artifacts ของคู่นั้น ขณะที่ CFF ยังอยู่ใน `CFF LIST` และ Fire Order ของ FP อื่นยังคงอยู่.
- จำกัดปุ่ม pair cancel ให้ `ADMIN/FDO`; `COMPUTER/HCO` ยังใช้ full CFF delete เดิมใน `CFF LIST`, manual target ยังลบ Position เดิม และ Firing Chart ยังใช้ full CFF delete ส่วนข้อความยืนยันของ TGT ระบุชัดว่า CFF จะไม่ถูกลบ.
- ป้องกันการลบ TGT ของ mission ที่ไม่ได้กำลังเปิดจากการล้าง worksheet selection ของ active mission และเพิ่ม regression test สำหรับ CFF ที่มี issued Fire Order สอง FP.

## 2026-11-12 | Software | Scenario-wide Observer adjustment records
- เอา Observer ownership check ออกจาก workflow `บันทึกผลการยิง` ของ `/observer`: Observer ที่มี active mapping ใน Scenario เดียวกันสามารถเปิด editor, เพิ่ม/แก้/ลบ MissionRound และบันทึก END OF MISSION ให้ CFF แบบ ADJUST FIRE ทุกภารกิจได้.
- Backend เปลี่ยน round create/update/delete และ status EOM จาก mapped-observer ownership เป็น same-scenario access; การแก้ CFF ต้นฉบับยังคงจำกัดเฉพาะ Observer เจ้าของเดิม และไม่มี schema/payload เปลี่ยนแปลง.

## 2026-11-12 | UI | HUB/DUAL expandable panels and burst-panel visibility
- เพิ่มปุ่ม expand/minimize ขวาสุดให้ operational panel ทุกตัวใน normal HUB และ DUAL; ใช้ panel instance เดิมใน accessible dialog layer ขนาด desktop `92vw × 88dvh` และ mobile fullscreen พร้อม body-lock, focus trap, Escape/backdrop close, focus return และ nested modal stacking โดยไม่สร้าง polling/socket/chart/computation ซ้ำ.
- ยกเว้น Observer, Classic, Unit selector, panel ที่อยู่ใน modal และ Firing Plan demo; action เดิมทั้งหมดคงอยู่ และไม่มี API, payload, permission, calculation, Fire Order/Safety snapshot หรือ persisted state เปลี่ยนแปลง.
- เพิ่มปุ่มซ่อน/แสดง `ตำบลระเบิด` ขวาสุดใน modal `บันทึกผลการยิง`; เมื่อซ่อน `ผลการตรวจ` และ `ผลการแก้` ขยายรับพื้นที่ในสัดส่วน `5:9` โดยข้อมูล record และ explosion plots ไม่ถูกล้าง. Frontend tests 9 รายการและ production build ผ่าน.

## 2026-11-12 | UI | Responsive HUB Primary Computation with locked desktop baseline
- ล็อก HUB reference surface ที่ CSS viewport `1440px` ขึ้นไปไว้เหมือนเดิม และเพิ่ม scoped responsive overrides เฉพาะ normal HUB Primary Computation สำหรับ controls, correction, output values, Adjust Fire header และ footer actions ต่ำกว่า breakpoint โดยไม่แตะ DUAL, Classic, detail modal, Observer mode หรือ manual Chart Data.
- ช่วง `1200–1439px` ใช้ grid แบบ compact พร้อม internal scroll owner; ต่ำกว่า `1200px` ให้ normal HUB เรียง page flow เป็นคอลัมน์เดียวและใช้ touch target อย่างน้อย 44px; mobile ใช้ controls/outputs สองคอลัมน์และ stack correction/actions. ไม่มี API, payload, computation, reactivity, permission หรือ persisted state เปลี่ยนแปลง.
- เพิ่มกฎ Reference Viewport Preservation ใน responsive rule และบันทึก surface contract ที่ `responsive/hub.md`.

## 2026-11-11 | UI | Observer profile modal single surface
- ปรับ modal ข้อมูลผู้ตรวจการณ์ให้เป็นพื้นผิวต่อเนื่องเดียว โดยตัดกรอบ card และสีพื้นซ้อนของข้อมูลประจำตัว ฟอร์มพิกัด และรายการพิกัดออก ใช้ระยะห่างกับเส้นแบ่งภายในแทน พร้อมคงเส้นเขียวนีออน ไอคอน และข้อความสำหรับตำแหน่ง `ACTIVE`; ไม่มี API, payload, permission หรือ mission behavior เปลี่ยนแปลง.

## 2026-11-11 | Software | Observer self profile and multiple active positions
- ทำแถบ identity/grid บน `/observer` ให้กดเปิดตัวจัดการข้อมูลของตนเอง แก้ Call Sign, ชื่อ/ตำแหน่ง, ชื่อย่อ และเพิ่ม/แก้ named coordinates ได้หลายจุดด้วยฟอร์ม touch-first ที่ใช้ Grid input 4 หลักเดิม.
- เพิ่ม `ObserverPosition` และ `activePositionId`; migration backfill พิกัดเดิมเป็น `ตำแหน่งเดิม`, ตำแหน่งแรก auto-active และปุ่ม `ACTIVE` สลับจุดใช้งานโดย mirror Grid/Alt ไป fields เดิมเพื่อคง Chart/Polar/Shift compatibility.
- จำกัด API ด้วย authenticated Observer mapping, snapshot `positionId + Grid/Alt` ลง CFF ใหม่โดยไม่เปลี่ยน CFF เก่า, เพิ่ม unit tests สำหรับ profile/grid/mirror และอัปเดต Fire Mission Processing กับ `responsive/obs.md`.

## 2026-11-11 | Software | Observer approval creates its own identity
- เอาช่องเลือก `Observer` ออกจาก modal `APPROVE USER`; การอนุมัติ role `OBSERVER` เลือกเฉพาะ Scenario และไม่ต้อง match กับ Observer ที่มีอยู่.
- Backend สร้าง Observer identity ใหม่จาก username/display name ภายใน transaction เดียวกับการอนุมัติ แล้วผูกบัญชีกับ identity ใหม่นั้น เพื่อให้หน้า Observer ใช้งานได้โดยไม่แย่ง mapping ของผู้ตรวจการณ์รายอื่น; flow ของ GUN/XO และ schema เดิมไม่เปลี่ยน.

## 2026-11-11 | UI | HUB Unit picker neon trigger
- เอาลูกศรออกจากปุ่มเลือก Firing Unit ของ HUB, จัดชื่อหน่วยกึ่งกลาง และเพิ่ม persistent neon-green border/text/glow ทั้ง night/day theme โดยไม่เปลี่ยน modal, Unit selection handler หรือ workflow.

## 2026-11-11 | Software | HUB Firing Unit modal picker
- เปลี่ยน HUB Firing Unit จาก native DDL เป็นปุ่มเต็มแถวตาม selected Unit; กดแล้วเปิด modal รายการหน่วย พร้อม selected check, keyboard focus, touch target 44px+, internal scroll และตัวเลือก `ไม่เลือกหน่วยยิง` เพื่อคง blank-state workflow เดิม.
- ใช้ handler/localStorage/context reset เดิมทั้งหมด จึงไม่เปลี่ยน Unit selection semantics, API, payload, permission หรือ persisted setup; DUAL LEFT/RIGHT ยังคง DDL แยกฝั่ง.

## 2026-11-11 | Software | Fire Order Unit to Fire follows selected Unit
- แก้ modal `ออกคำสั่งการยิงเริ่มแรก` ให้ตัวเลือก `BATTERY` ในข้อ `1. Unit to Fire` แสดงชื่อย่อของ Firing Unit ที่เลือกจริง เช่น `ร้อย.ป.471` เป็น `ร้อย.471` แทน label คงที่ `ร้อย.472`; ตัวเลือกหมวด คู่ และรายกระบอกยังเหมือนเดิม.
- HUB, DUAL และ Classic resolve Unit จาก override/computation/setup ก่อน CFF legacy, ใช้ Unit เดียวกันโหลด Fire Order SOP และ scope draft ด้วย `missionId + firingPointId + firingUnitId`; payload `unitToFire` ยังคง canonical และไม่มี API/schema/permission เปลี่ยน.

## 2026-11-11 | Software | Preserve zero-deflection record evidence
- แก้ modal `บันทึกหลักฐานกะกำหนด` ให้รายการผลตรวจทางทิศที่บันทึกค่า `0` ยังคงแสดงเป็นรายนัด เลือกได้ และนับเป็นหนึ่งนัดในการพิจารณา แทนการถูกตัดออกเหมือนค่าว่าง.
- ค่า `0` มีส่วนร่วมในการคำนวณเป็นศูนย์ตามจริง ขณะที่ช่องว่างหรือค่าที่ไม่ถูกต้องยังไม่ถูกนำมาแสดงหรือคำนวณ; ไม่มี API, schema, permission หรือ workflow เปลี่ยน.

## 2026-11-11 | Software | Unit Detail modal width
- ขยาย Unit Detail modal ใน HUB/DUAL เป็น 80% ของ viewport และยกเลิก `max-w-6xl` ที่เคยจำกัดความกว้างบนจอใหญ่.
- คง mobile responsive override เดิมให้ modal ใช้ความกว้างเต็มพื้นที่ปลอดภัยบนจอแคบ; ไม่มี business logic, API หรือข้อมูลเปลี่ยน.

## 2026-11-10 | Software | Unit detail, Fire Order stability, and four-digit grid input
- Unit Detail ใช้ Unit id เป็น edit identity, refresh form จาก server record ล่าสุด, normalize `gunMvvs` ตามหมายเลขปืน, เปิด edit ได้ทั้งแถว และเพิ่ม top-down Gun Layout จาก range/lateral offsets จริงโดยปืนหลักเป็น origin และ AOL ชี้ขึ้น.
- HUB Unit DDL initialize จาก localStorage ครั้งเดียวต่อ scenario/user และล้างเฉพาะเมื่อ Unit ถูกลบ; Fire Order draft scope ด้วย `missionId + firingPointId`, pair เดียวกันที่ server ออกแล้ว lock form และยกเลิก direct reload ซ้ำหลัง submit/legacy socket event.
- เพิ่ม shared Grid Coordinate input/parser: manual E/N รับเลขสูงสุด 4 หลัก, blur/Enter เติมศูนย์ด้านขวา, optional empty คงว่าง และ backend ตอบ 400 เมื่อเกินกฎ; ใช้กับ Scenario, CFF, Observer, FP, Hip Shoot, Chart position forms, TPQ และ Observer mobile.
- เพิ่ม regression tests กฎ grid; backend tests และ frontend production build ผ่าน. Browser interaction หลาย session และ visual pass 375px ยังไม่ได้รันในรอบนี้.

## 2026-11-10 | Software | HUB Firing Unit selector and shared FP activation
- เพิ่ม Firing Unit DDL แบบไม่มีกรอบเหนือ HUB `FIRING POINT`, จำค่าตาม scenario/user และไม่ fallback ไป CFF, Unit แรก หรือ Unit ที่มี active FP เมื่อยังไม่ได้เลือก
- Unit ที่เลือกเป็น context เดียวของ FP activation, Primary Computation, Safety, Chart label, Mission setup และ Fire Order; เปลี่ยน Unit แล้วล้าง selection/transient ของ CFF/target แต่คงรายการ FP ส่วนกลางทั้งหมด
- Backend activation ยอมจับคู่ Unit กับ FP ใดก็ได้ใน scenario เดียวกัน และ setup/Fire Order บันทึก Unit จาก computation จริง; snapshot Unit อื่นถูกมองว่า stale
- ซ่อน Unit selector ซ้ำใน Primary Computation, ปิด ACTIVE/+FP/Hip Shoot จนเลือก Unit และเพิ่ม responsive single-column behavior บนจอ 375px
- Chart ของ HUB แสดง FP ที่ไม่ active เป็น crosshair สีเทาเสมอและเหลือเฉพาะเลขลำดับมุมซ้ายบน; hover/selection ไม่คืนสี Unit และไม่แสดงชื่อหน่วยหรือความสูงของจุดที่ไม่ active ส่วน DUAL คงสีแยกฝั่งเดิม
- ตัด global Firing Unit marker layer ออกจาก HUB Chart Preview/Fullscreen/Conduct Safety และเปลี่ยนสี FP ให้เป็น status-only: active ใช้เขียวนีออนคงที่ `#a3e635`, non-active ใช้สีเทา โดยไม่อ่าน Unit ผู้สร้าง FP; Observer/target และ DUAL ไม่เปลี่ยน
- เพิ่มสิทธิ์ `FDO` (รวม `ADMIN`) ใน DUAL CFF Details ให้เปิดและใช้งานหน้าบันทึกผลการยิงแบบตรวจการณ์ (`ผลการตรวจ / ผลการแก้ / plot`) ผ่าน handler เดิม รวมถึงเลือก modal M17/AN/TPQ-36 ตามวิธีปรับการยิงโดยไม่กระทบ context อีกฝั่ง; backend MissionRound เดิมรองรับ FDO อยู่แล้ว

## 2026-11-10 | Software | Registration LAN bypass and client-IP rate limiting
- แก้คอขวดที่ frontend proxy ทำให้ผู้สมัครทุกคนแชร์ limiter key `::1`: Vite ส่ง forwarded client IP และ Express เชื่อเฉพาะ trusted proxy ก่อนใช้ `req.ip`
- การสมัครจาก private client IP ผ่าน private/localhost Origin bypass rate limit; public/ngrok หรือ request ที่ไม่มี Origin จำกัดเฉพาะ payload ที่ validation ผ่านที่ 30 ครั้งต่อ IP ใน 15 นาที
- เปลี่ยน Redis key เป็น `fdc:auth:register:v2:*` เพื่อไม่รับ lock เดิม, คง public Redis fail-closed และเพิ่มเวลารอจริงใน response/UI เมื่อถูกจำกัด
- เพิ่ม regression tests สำหรับ LAN/public classification, IPv4/IPv6, spoofed forwarded header, memory limit และ Redis unavailable; ไม่มี DB schema หรือ approval workflow เปลี่ยน
- ตรวจผ่าน Vite proxy จริงแล้ว LAN audit เห็น `127.0.0.1` แทน `::1` และตอบ `lan-bypass`; public malformed 35 ครั้งไม่กินโควตา, valid ครั้งที่ 1-30 ผ่าน limiter และครั้งที่ 31 ตอบ `429` พร้อม `Retry-After: 900`; backend/frontend tests, production build และ `git diff --check` ผ่าน

## 2026-11-10 | Software | User registration and admin approval
- เพิ่ม public registration ด้วย role เดิมที่ขอได้ทุกระดับยกเว้น `ADMIN`; บัญชีใหม่เป็น `PENDING` และ login ไม่ได้จนกว่าจะอนุมัติ
- เพิ่มวงจรสถานะ `PENDING / APPROVED / REJECTED / SUSPENDED`, review note, reviewer/timestamp, audit events และการ revoke session ทันทีเมื่อ reject/suspend; middleware ตรวจ role/status ล่าสุดจากฐานข้อมูลทุก request
- เพิ่มหน้า Login แบบ `LOGIN / REGISTER`, ลบกล่องรหัสผ่านตัวอย่าง, และส่ง ADMIN ไป `/admin`; หน้า Admin มี User Approval พร้อม filter/count และ mapping แบบ transaction สำหรับ GUN/XO/OBSERVER
- เพิ่ม rate limit สมัครแบบ in-memory สำหรับ LAN และ Redis fail-closed สำหรับ public deployment พร้อม environment configuration; migration รักษาบัญชีเดิมเป็น `APPROVED`
- ตรวจ API lifecycle จริงครบ register, pending login, approve, approved login, suspend, suspended login, self guard และ GUN mapping rollback/transaction; ทดสอบ UI desktop และ iPhone SE 375px ไม่พบ page overflow
- `prisma validate/generate`, backend tests, frontend tests, frontend production build และ `git diff --check` ผ่านในรอบส่งมอบ

## 2026-11-10 | Software | Scenario real-time synchronization
- เพิ่ม `entity:changed` payload ที่มี `eventId`, scenario/entity/action ชัดเจนหลัง mutation สำเร็จ และเพิ่ม acknowledgement ให้ `join:scenario`; Redis room routing เดิมยังเป็นเส้นทาง multi-backend
- Frontend ใช้ Socket.IO connection เดียวต่อแท็บ พร้อม serialized refresh queue ที่ batch/dedupe 120 ms, follow-up เมื่อ event มาระหว่างโหลด และ guard response เก่าข้าม scenario
- หลัง join/reconnect/กลับมา visible จะโหลด snapshot ล่าสุด; socket offline ใช้ polling 5 วินาทีเฉพาะ visible tab และหยุดเมื่อ reconnect
- เชื่อม Scenario, missions, Gunline/XO list/detail และ modal-derived state เข้ากับ API authoritative refresh; Safety pending auto-save ถูกยกเลิกเมื่อ server Safety state ใหม่ถูก apply เพื่อป้องกัน draft เก่าเขียนทับกลับ
- เพิ่ม automated tests สำหรับ mutation event payload/emission และ refresh queue batching/dedupe/in-flight follow-up; frontend production build ผ่าน
- ข้อจำกัดการตรวจรอบนี้: ยังไม่ได้รัน browser interaction แบบสาม session/หลายเครื่อง และยังไม่ได้ทำ Redis multi-backend integration test จริง; ตรวจได้เฉพาะ automated unit tests, source review และ production build

## 2026-11-09 | Maintenance | Direct-command repository workflow
- คืน operating model ให้ผู้ช่วยหลักทำงานตามคำสั่งโดยตรง โดยคง standing rules และ product source ปัจจุบันไว้
- ถอน operating infrastructure และกฎประวัติรายโฟลเดอร์ที่เพิ่มภายหลัง initial import
- ลบรายงานและหลักฐานที่ผูกกับระบบเดิม พร้อมปรับ index และประวัติฟีเจอร์ให้ไม่ชี้ไปไฟล์ที่เลิกใช้

## 2026-11-09 | Software | Neutral inactive HUB FP markers
- เมื่อ HUB มี explicit active FP แล้ว จุด FP อื่นที่ idle ใช้สี neutral dim แทนเหลืองนีออน/ครีมตาม Unit จึงไม่ดูเหมือน ACTIVE ค้างจาก DUAL
- จุด active ยังคงสี/ป้าย Unit และ hover/selection ยังมองเห็น; สีเขียว/ฟ้าของ DUAL และ consumers ที่ไม่ส่ง explicit active FP ไม่เปลี่ยน
- เป็น display-only change ไม่มี API, DB, persisted activation, Safety, targeting หรือสูตรคำนวณเปลี่ยน

## 2026-11-09 | Software | HUB active FP isolation after DUAL
- แก้ HUB Chart Preview, fullscreen Chart และรายการ FP ให้เน้นเฉพาะ canonical `hubActiveFiringPoint` ของ HUB context ปัจจุบัน ไม่เรืองทุก `activeFiringPointId` ที่ persist แยกราย Unit
- DUAL ยังคงใช้ LEFT/RIGHT highlighted FP และจำ selection ใน browser ตามเดิม; การสลับ DUAL → HUB ไม่ลบ DUAL selection และไม่เรียก activation API
- เป็น display-only fix ไม่มีการเปลี่ยน API, DB, Safety, target, สูตรคำนวณ หรือ persisted activation; browser interaction retest ยังไม่ถูกรัน

## 2026-11-09 | Software | DUAL Safety-T simultaneous reactivity
- เพิ่ม auto-execute controller แยกใน LEFT/RIGHT workspace นอก Detail modal; ใช้ Unit + shared FP + Primary CHG + RK/signature ของฝั่งตัวเองและ debounce 350 ms
- เก็บ execution ที่เพิ่งคำนวณเป็น side-local override ที่ตรวจ Unit/FP/CHG/signature ทำให้สองฝั่งแสดง SAFE/UNSAFE box pulse พร้อมกันได้โดยไม่ขึ้นกับ Chart focus หรือการเปิด Detail
- DUAL execute บันทึก snapshot เดิมแต่ไม่เขียน shared `formationCharge`; HUB/Classic คง behavior เดิม และไม่มีการเปลี่ยนสูตร Safety, geometry, API หรือ DB schema
- เพิ่ม persistence queue และ context/unmount guards ป้องกัน request เก่าหรือ Detail ที่ปิดแล้วเขียนทับ execution ใหม่; production build และการตรวจ source ผ่าน
- ข้อจำกัด: canonical DB key ยังเป็น scenario + FP + CHG; กรณีสอง Unit ใช้ FP+CHG เดียวกัน local override แยกได้ใน session ปัจจุบัน แต่หลัง reload ยังขึ้นกับ snapshot ล่าสุดจนกว่าจะมี schema workspace key

## 2026-11-09 | Diagnostic | DUAL Safety preview/runtime
- ตรวจแบบ read-only พบว่า DUAL `SafetyTPreview` ไม่ execute snapshot; auto-execute อยู่ใน `SafetyPanel` ที่ mount เมื่อเปิด Detail จึงค้าง `VERIFYING` ก่อนเปิด modal
- Safety resolver ยังบังคับ legacy `point.firingUnitId === unit.id` ซึ่งขัดกับ DUAL shared FP และ snapshot ปัจจุบัน key แค่ `scenario + FP + CHG` จึงเขียนทับกันเมื่อ LEFT/RIGHT ใช้คู่เดียวกัน
- `MIN/MAX ALT` ปัจจุบันเป็น deterministic dummy 200/300 series ไม่ได้มาจาก target altitude; การเปลี่ยนจะกระทบ VI/SI/QE และอยู่นอกขอบเขตการตรวจครั้งนี้
- ไม่มี product code, API, DB, doctrine หรือสูตร Safety ถูกแก้

## 2026-11-09 | Software | DUAL Unit + active FP pairing
- แก้ DUAL ACTIVE ให้เปลี่ยนเฉพาะ `firingPointId` ของฝั่งและคง Unit DDL เดิม ไม่สลับไป `point.firingUnitId` legacy เช่นหน่วย 472
- เปลี่ยน Unit ที่ใช้ได้แล้วคง FP เดิม, LEFT/RIGHT ใช้ Unit หรือ FP ซ้ำกันได้, และ restore ตรวจ Unit/FP แยกกัน; ต้องเลือก Unit ก่อนกด ACTIVE
- Primary Computation รับ context Unit ที่เลือก + พิกัด FP ที่เลือกผ่าน side-local point copy; Chart active crosshair ใช้ชื่อ Unit จาก DUAL context ไม่ใช้ legacy owner
- ไม่เปลี่ยน HUB/CLASSIC activation, API, DB หรือ Safety geometry; `npm run build` และ `git diff --check` ผ่าน
- ข้อจำกัด: persisted setup ยัง keyed ด้วย `missionId + firingPointId`; Mission+FP เดียวกันสองฝั่งยังไม่แยก workspace ใน DB และรอบนี้ยังไม่ได้ทดสอบ interaction ผ่าน browser จริง

## 2026-11-09 | Software | Active FP unit-name label
- Chart preview แสดงชื่อหน่วยมุมขวาบน crosshair เฉพาะ FP ที่ ACTIVE; หมายเลข FP และพฤติกรรม marker เดิมคงอยู่
- ไม่เพิ่มเส้นเชื่อม FP→target ไม่เปลี่ยนการคำนวณ, Safety, API หรือฐานข้อมูล
- หลัง source review เพิ่มการจำกัดชื่อให้อยู่ในขอบ canvas และแยกตำแหน่งจากเลข FP ที่มุมขวาบน; final source review ผ่าน แต่ยังไม่ยืนยันภาพ desktop/mobile ใน browser

## 2026-11-09 | Software | DUAL FP list visibility
- DUAL FP card แสดง `scenario.firingPoints` ทุกจุดตลอด ไม่กรองตาม Unit DDL หรือสถานะ ACTIVE; หมายเลขแถวและข้อมูล unit/Grid/Alt/AOL/DF เดิมยังอยู่
- ไม่เปลี่ยนการกด ACTIVE/EDIT, computation, Safety, API หรือฐานข้อมูล; HUB/CLASSIC คงพฤติกรรมเดิม
- `npm run build`, `git diff --check` และการตรวจ source ผ่าน; browser retest ไม่มีผลยืนยัน จึงยังไม่ยืนยัน interaction

## 2026-11-06 | Software | HUB DUAL side-local FP and full-width panels
- แยก DUAL ACTIVE FP ต่อ LEFT/RIGHT จาก global HUB active: ใช้ shared FP records แต่ EDIT/ACTIVE ใน DUAL ไม่เปลี่ยน global activation; จำ unit/FP ใน browser ต่อ scenario/user และตรวจสมาชิกเมื่อโหลดใหม่
- ปรับ FP/CFF/TGT rows และ Primary/Safety-T placeholders ให้เต็ม card, ลบข้อความท้าย workspace, และทำ Safety-T header สูงเท่าการ์ดอื่นโดย metadata เลื่อนแนวนอนที่ฟอนต์อ่านได้
- Build ผ่าน; ไม่มี DB/API หรือ Safety geometry changes
- การตรวจพบว่า Firing Sheet ของ DUAL อาจอ่าน global mission; แก้ให้ modal โหลด/เลือกเฉพาะ mission + FP ของฝั่งที่กด และไม่ fallback ข้าม FP
- การตรวจรอบถัดไปพบ renderer อาจ overlay correction จาก global mission ทับ saved cells; DUAL modal จึงใช้ saved cells ตรง ๆ และส่ง mission ของฝั่งให้ renderer
- ตรวจ 1440/375px ไม่พบ horizontal page overflow และ header Safety-T สูง 31/44px; พบ EDIT บนมือถือกว้าง 41px จึงเพิ่ม minimum width เป็น 44px ก่อน retest
- หลังผู้ใช้แจ้ง FU จาก global HUB ยังขึ้นใน DUAL และ FP ไม่ครบ: DUAL Chart ซ่อน FU entity/normal active marker, แสดง FP ทุกจุดด้วยสีหน่วย และ FP card แสดง records ทั้งหมดก่อนเลือก unit
- Chrome retest ยืนยัน Chart DUAL เห็น FP #1–#6 ครบตาม records 6 จุด, ไม่มี FU popup, EDIT 44×44px/ACTIVE 57×44px ที่ 375px และ document ไม่ล้น; ยังไม่ได้กด ACTIVE/EDIT หรือทดสอบ reload
- การตรวจ source พบเลข FP ใน list หลังกรองหน่วยรีเซ็ตต่างจาก Chart; แก้ให้เลขแถวอิงลำดับ scenario-wide เดียวกับ Chart

## 2026-11-06 | Software | HUB DUAL review fixes
- คืนปุ่ม `Initial Data` และ `Firing Sheet` ใน footer ของ Primary Computation DUAL; ปรับ Safety-T header metadata ให้ย่อขนาดก่อนและเลื่อนได้หากยังไม่พอ โดยไม่ตัดค่า
- ตั้งฐานตัวอักษร Safety-T/Chart micro label เป็น 11px ตาม fontset; Safety-T ยัง scale ทั้ง diagram ตามพื้นที่ และ Chart ลดความถี่ label อย่างสม่ำเสมอเมื่อ grid แน่น
- `npm run build` ผ่านหลัง follow-up; browser retest ไม่มีผลยืนยัน และยังไม่ได้ยืนยัน populated Safety-T หรือ two-unit workflow

## 2026-11-05 | Software | HUB DUAL layout refinement
- จัด side cards เป็น Firing Unit → Firing Point → CFF/TGT → Primary Computation → Safety-T; เพิ่ม `+FP`/`Hip Shoot` พร้อมส่ง unit/CHG เริ่มต้นจากฝั่งที่กด โดยไม่สลับ FP ที่เลือกหลังบันทึก
- ย่อ Primary Computation controls, ซ่อน selector หน่วยซ้ำ, และจัด mobile controls เป็นสองคอลัมน์โดยไม่เพิ่ม scrollbar ภายใน; Safety-T ย้าย metadata เข้า header และย่อ diagram ตามความกว้าง panel จริงเพื่อคง footer limits ในพื้นที่เดียวกัน
- Shared Chart เน้น FP ที่เลือกของ LEFT/RIGHT ด้วยเขียว/ฟ้าและคงสี target เดียว; ซ่อน ONLINE/MET/NO MET footer เฉพาะ DUAL
- อัปเดต Fire Mission Processing และ Safety root/mirror rules; `npm run build` และการตรวจ source ผ่าน ไม่มี schema/geometry changes และไม่มีผลต่อ Proposal

## 2026-11-05 | Software | HUB DUAL View
- เพิ่ม display mode `DUAL` ระหว่าง HUB และ CLASSIC พร้อมหน้าสามส่วน 30/40/30: firing unit ซ้าย, Firing Chart กลาง, firing unit ขวา; จอแคบเรียงเป็นแนวตั้ง
- แยก unit, Firing Point, CFF/TGT selection, Primary Computation และ Safety-T runtime ต่อฝั่ง; chart interaction ใช้ LEFT/RIGHT focus และ Safety Area ใช้ร่วมกัน
- ผูก Compute และ Fire Order modal/delete กับ Mission + Firing Point ของฝั่งที่เรียก โดยไม่เพิ่ม DB schema; เพิ่ม Safety rules และ changelog side-scoped
- จำกัด Fire Order compatibility fallback ที่ไม่มี FP ให้ใช้ได้เมื่อมี setup เดียว; DUAL-side selected unit เป็น source ของ computation และ SOP defaults; อัปเดต root/mirror Fire Mission Processing rules
- Production build และ regression ของ Fire Order fallback ผ่าน; การตรวจ source ผ่านหลังแก้ 3 รายการ (legacy Fire Order isolation, side-unit SOP defaults, shared header actions)
- ตรวจ DUAL บน desktop browser ได้ แต่ authenticated scenario มี firing unit เดียวและ API คืน 401; จึงยังไม่ยืนยัน live two-unit workflow หรือ viewport แคบ

## 2026-11-03 | Proposal | v4
- ปรับบทนำและ10หัวข้อตามหลักการและเหตุผลล่าสุด37จุด รวม6ย่อหน้าในตาราง คง8ตาราง28องค์ประกอบ; เน้นข้อมูลร่วม ความถูกต้องของผลการคำนวณ การติดตามการปฏิบัติและที่มาของหลักฐาน
- ไม่มีการเพิ่มสูตรหรือรายละเอียดปฏิบัติการ และไม่มีตัวเลขผลทดลองที่แต่งเพิ่ม
- ตรวจOOXML ภาษาไทย/Complex Script ตัวหนา/ตัวเอียงและกฎหน้ากระดาษ; แก้semanticbolddriftก่อนส่งออก ตรวจภาพ12หน้าครบและWordจริง12หน้า ยืนยันย่อหน้า1.5ซม./Single และตารางWorkflowครบ
- เผยแพร่ [Proposal v4](../../proposals/I-FADs_Proposal_v4.docx) โดยไม่ทับ v3 และ hash ต้นทางคงเดิม

## 2026-11-03 | QA | Generic software and document checks
- ผู้ใช้ยอมรับขอบเขตซอฟต์แวร์ทั่วไปแทนการรันคำนวณ/กระบวนการยิง เปิดเฉพาะ frontend Vite5177 และทดสอบใน Chrome Incognito ด้วย API/proxy/socket ที่แยกไป loopback port1 ไม่เปิด backend หรือใช้บัญชีจริง
- พบ 3 ปัญหาทั่วไป: ไม่แนะนำเมื่อฟอร์มว่าง, transport failure แสดงเป็น credentials error และ label ไม่เชื่อม input; ยังไม่ได้แก้โค้ด
- ตรวจ client redirect /admin→/login และภาพ375×667 โดยไม่อ้าง server permission/มือถือจริง/accessibility ทั้งหมด; transport failure ที่เห็นคือ ERR_UNSAFE_PORT ไม่ใช่backend outage
- ตรวจ Proposal 5 ฉบับและ archive 122 รายการตรง hash/manifest/CRC ลิงก์ปัจจุบัน resolve ได้ และเอกสารเดิมไม่เปลี่ยน
- ปิดหน้าต่างทดสอบและหยุด Vite ที่เปิดเองแล้ว งานนี้เป็นการตรวจเฉพาะขอบเขต ไม่มีผลพัฒนาที่รับรองใหม่จึงไม่ส่งออก Proposal รุ่นใหม่

## 2026-11-03 | maintenance | Flat Proposal document list
- ตามคำสั่งผู้ใช้ วาง DOCX ทั้ง 5 เวอร์ชันโดยตรงใน `proposals/` ที่ root และนำโฟลเดอร์ I-FADs/versions ออกจากพื้นที่นี้
- เก็บไฟล์เดิมทั้งหมดใน `qa/I-FADs_proposal_archive_2026-11-03.zip` ตรวจ SHA-256 ของทุกไฟล์ใน archive ก่อนย้ายและนำโฟลเดอร์ซ้อนออก คงเอกสาร DOCX ทุกไบต์
- ปรับกฎหลักและ index ให้ตรงกับรูปแบบใหม่; ทางเข้าจาก wiki เดิมยังเปิด DOCX ได้

## 2026-10-29 | content | Proposal v3 latest section drafts and formatting
- สร้าง [[proposals/I-FADs/v3/I-FADs_Proposal_v3.docx|Proposal v3]] โดยใช้ร่างข้อ 1–9 ที่ปรับในบทสนทนาล่าสุด ข้อ 1 เปลี่ยนเป็น “ที่มาและความสำคัญ” ข้อ 5 ใช้ชื่อ “การใช้งานและกลุ่มผู้ใช้” และคงข้อ 10 ตาม v2 ที่บันทึกไว้
- หัวข้อหลักครบ 10 ข้อ หัวข้อ 4 มี 8 หัวข้อย่อย ตารางรวม 8 ตาราง คงย่อหน้าว่างเดิม 4 ตำแหน่งตามบทบาท และสำรองต้นทางใน `v3/qa/source-v2.docx`
- ใช้ A4 แนวตั้ง ขอบบน/ซ้าย 1.5 นิ้ว ล่าง/ขวา 1 นิ้ว Angsana New 16 pt, Single, เยื้องเนื้อหา 1.5 ซม. รักษาภาษาไทย/Complex Script และ header/footer ตามต้นทาง
- ตรวจภาพเรนเดอร์ครบ 11 หน้า และเปิดใน Microsoft Word ซึ่งจัดเป็น 11 หน้าเช่นกัน ตรวจย่อหน้าเนื้อหาจริงได้ First line 1.5 cm, Single, ก่อน/หลัง 0 pt ตรวจ XML ไม่พบตัวเอียงเปิดอยู่และไม่มี Thai run ที่ขาด w:cs
- v2 ไม่ถูกแก้ไขจากงานครั้งนี้ ไม่มีการแก้ซอฟต์แวร์หรือเพิ่มสูตร/ขั้นตอนปฏิบัติการ

## 2026-10-29 | content | Proposal v2 with approved architecture descriptions
- สร้าง [[proposals/I-FADs/v2/I-FADs_Proposal_v2.docx|Proposal v2]] จาก v1.2 ฉบับที่ผู้ใช้แก้เหลือ 10 หัวข้อ โดยสำรองต้นทางไว้ใน `v2/qa/source-v1_2.docx`
- เพิ่มคำอธิบาย 4 Layer และองค์ประกอบ 28 รายการตามถ้อยคำที่ผู้ใช้ยืนยันไว้ในหัวข้อ 4 ขยายคำอธิบายระดับภาพรวมเรื่องภารกิจยิง หลักฐานการยิง และตัวแก้ในแนวคิด หลักการและเหตุผล วัตถุประสงค์ และการใช้ประโยชน์ ไม่เพิ่มสูตรหรือวิธีปฏิบัติการ
- แก้ข้อความอ้างถึงหัวข้อทดสอบเดิมที่ถูกตัดออก คงสถานะว่ายังไม่มีผลทดลองเชิงปริมาณเพิ่มเติม
- คงรูปแบบ A4, Angsana New 16 pt, Single, เยื้องเนื้อหา 1.5 ซม. และบรรทัดว่างเดิม ตรวจภาพเรนเดอร์ครบ 8 หน้า เปิดตรวจจริงใน Word ซึ่งจัดเป็น 9 หน้า และตรวจ dialog ย่อหน้าว่า First line 1.5 cm / Single
- ต้นทางที่ผู้ใช้บันทึกล่าสุดไม่มีเลขหน้าใน header จึงรักษา header/footer ตามต้นทาง ไม่เพิ่มเลขหน้าใหม่ ไม่แก้ซอฟต์แวร์หรือภาพแผนผัง

## 2026-10-29 | content | completed architecture terminology interview
- ผู้ใช้ยืนยัน “Safety Area — เขตปลอดภัย” ครบองค์ประกอบทั้งสี่ Layer และด้านขวาของแผนผัง
- สร้าง [[synthesis/layered-architecture-approved-wording|ชุดถ้อยคำ Layered Architecture]] รวบรวมคำที่ยืนยันตามลำดับภาพ โดยคงการแยกผลการคำนวณ/ผลหลังดำเนินภารกิจใน HUB และแยก MET Correction ส่วนคำนวณจากส่วนข้อมูล
- เชื่อมใน index และ [[Agentic/system-development-approach|Session Notes]] ยังไม่แก้ Proposal ภาพแผนผัง หรือระบบซอฟต์แวร์

## 2026-10-29 | query | MET Correction side component terminology confirmed
- ผู้ใช้ยืนยันองค์ประกอบด้านขวา “MET Correction — ข้อมูลตัวแก้จากข่าวสภาพอากาศ” บันทึกใน [[Agentic/system-development-approach|Session Notes]] แล้วทบทวนถ้อยคำ Safety Area ต่อ ยังไม่แก้ DOCX หรือระบบ

## 2026-10-29 | query | Firing Table side component terminology confirmed
- ผู้ใช้ยืนยันองค์ประกอบด้านขวา “Firing Table — ตารางยิง” บันทึกใน [[Agentic/system-development-approach|Session Notes]] แล้วทบทวนถ้อยคำ MET Correction ด้านขวาต่อ ยังไม่แก้ DOCX หรือระบบ

## 2026-10-29 | query | Data Layer wording completed
- ผู้ใช้ยืนยัน “Safety Data — ข้อมูลเขตปลอดภัย” บันทึกใน [[Agentic/system-development-approach|Session Notes]] ครบองค์ประกอบทั้งสี่ Layer ตามแผนผัง
- ทบทวนคำเรียกองค์ประกอบด้านขวาของแผนผังต่อ เริ่ม Firing Table ยังไม่แก้ DOCX หรือระบบ

## 2026-10-29 | query | MET Data terminology confirmed
- ผู้ใช้ยืนยัน “MET Data — ข้อมูลข่าวสภาพอากาศ” บันทึกใน [[Agentic/system-development-approach|Session Notes]] แล้วทบทวนถ้อยคำ Safety Data ต่อ ยังไม่แก้ DOCX หรือระบบ

## 2026-10-29 | query | Firing Table Data terminology confirmed
- ผู้ใช้ยืนยัน “Firing Table Data — ข้อมูลตารางยิง” บันทึกใน [[Agentic/system-development-approach|Session Notes]] แล้วทบทวนถ้อยคำ MET Data ต่อ ยังไม่แก้ DOCX หรือระบบ

## 2026-10-29 | query | Record Data terminology confirmed
- ผู้ใช้ยืนยัน “Record Data — ข้อมูลบันทึกผลการยิง” บันทึกใน [[Agentic/system-development-approach|Session Notes]] แล้วทบทวนถ้อยคำ Firing Table Data ต่อ ยังไม่แก้ DOCX หรือระบบ

## 2026-10-29 | query | Mission Data terminology confirmed
- ผู้ใช้ยืนยัน “Mission Data — ข้อมูลภารกิจ” บันทึกใน [[Agentic/system-development-approach|Session Notes]] แล้วทบทวนถ้อยคำ Record Data ต่อ ยังไม่แก้ DOCX หรือระบบ

## 2026-10-29 | query | Unit / Position Data terminology confirmed
- ผู้ใช้ยืนยัน “Unit / Position Data — ข้อมูลหน่วยและที่ตั้ง” บันทึกใน [[Agentic/system-development-approach|Session Notes]] แล้วทบทวนถ้อยคำ Mission Data ต่อ ยังไม่แก้ DOCX หรือระบบ

## 2026-10-29 | query | Scenario Data terminology confirmed
- ผู้ใช้ยืนยัน “Scenario Data — ข้อมูลสถานการณ์” บันทึกใน [[Agentic/system-development-approach|Session Notes]] แล้วทบทวนถ้อยคำ Unit / Position Data ต่อ ยังไม่แก้ DOCX หรือระบบ

## 2026-10-29 | query | Computation Layer wording completed
- ผู้ใช้ยืนยัน “Safety Computation — การคำนวณเขตปลอดภัย” บันทึกใน [[Agentic/system-development-approach|Session Notes]] ครบ Computation Layer แล้วทบทวนถ้อยคำ Scenario Data ต่อ ยังไม่แก้ DOCX หรือระบบ

## 2026-10-29 | query | M17 Adjust Fire terminology confirmed
- ผู้ใช้ยืนยัน “M17 Adjust Fire — การปรับการยิงด้วยแผ่นเรขา M17” บันทึกใน [[Agentic/system-development-approach|Session Notes]] แล้วทบทวนถ้อยคำ Safety Computation ต่อ ยังไม่แก้ DOCX หรือระบบ

## 2026-10-29 | query | Special Correction terminology confirmed
- ผู้ใช้ยืนยัน “Special Correction — การคำนวณตัวแก้พิเศษ” บันทึกใน [[Agentic/system-development-approach|Session Notes]] แล้วทบทวนถ้อยคำ M17 Adjust Fire ต่อ ยังไม่แก้ DOCX หรือระบบ

## 2026-10-29 | query | MET Correction terminology confirmed
- ผู้ใช้ยืนยัน “MET Correction — การคำนวณตัวแก้จากข่าวสภาพอากาศ” บันทึกใน [[Agentic/system-development-approach|Session Notes]] แล้วทบทวนถ้อยคำ Special Correction ต่อ ยังไม่แก้ DOCX หรือระบบ

## 2026-10-29 | query | Registration Correction terminology confirmed
- ผู้ใช้ยืนยัน “Registration Correction — การคำนวณตัวแก้จากการยิงหาหลักฐาน” บันทึกใน [[Agentic/system-development-approach|Session Notes]] แล้วทบทวนถ้อยคำ MET Correction ต่อ ยังไม่แก้ DOCX หรือระบบ

## 2026-10-29 | query | Workflow Layer wording completed
- ผู้ใช้ยืนยัน “Record of Fire — การบันทึกผลการยิง” บันทึกใน [[Agentic/system-development-approach|Session Notes]] ครบ Workflow Layer ตามแผนผัง
- เริ่ม Computation Layer โดยใช้คำ Fire Data Computation เดิมที่ยืนยันแล้ว และทบทวนถ้อยคำ Registration Correction ต่อ ยังไม่แก้ DOCX หรือระบบ

## 2026-10-29 | query | Issue Fire Order terminology confirmed
- ผู้ใช้เลือก “Issue Fire Order — การออกคำสั่งการยิง” บันทึกใน [[Agentic/system-development-approach|Session Notes]] แล้วทบทวนถ้อยคำ Record of Fire ต่อ ยังไม่แก้ DOCX หรือระบบ

## 2026-10-29 | query | Safety Check terminology confirmed
- ผู้ใช้เลือก “Safety Check — การตรวจสอบเขตปลอดภัย” บันทึกใน [[Agentic/system-development-approach|Session Notes]] แล้วทบทวนถ้อยคำ Issue Fire Order ต่อ ยังไม่แก้ DOCX หรือระบบ

## 2026-10-29 | query | Fire Data Computation terminology confirmed
- ผู้ใช้ยืนยัน “Fire Data Computation — การคำนวณหลักฐานการยิง” บันทึกใน [[Agentic/system-development-approach|Session Notes]] แล้วทบทวนถ้อยคำ Safety Check ต่อ ยังไม่แก้ DOCX หรือระบบ

## 2026-10-29 | query | Call for Fire terminology confirmed
- ผู้ใช้ยืนยัน “Call for Fire — การรับคำขอยิง” บันทึกใน [[Agentic/system-development-approach|Session Notes]] แล้วทบทวนถ้อยคำ Fire Data Computation ต่อ ยังไม่แก้ DOCX หรือระบบ

## 2026-10-29 | query | Firing Point Selection terminology confirmed
- ผู้ใช้ยืนยัน “Firing Point Selection — การเลือกที่ตั้งยิง” บันทึกใน [[Agentic/system-development-approach|Session Notes]] แล้วทบทวนถ้อยคำ Call for Fire ต่อ ยังไม่แก้ DOCX หรือระบบ

## 2026-10-29 | query | Presentation Layer wording completed
- ผู้ใช้ยืนยัน “Safe Panel — ส่วนแสดงข้อมูลเขตปลอดภัย” บันทึกใน [[Agentic/system-development-approach|Session Notes]] ครบองค์ประกอบ Presentation Layer ตามแผนผัง
- เริ่มทบทวนชื่อ Firing Point Selection ใน Workflow Layer ในระดับถ้อยคำ ยังไม่แก้ DOCX หรือระบบ

## 2026-10-29 | query | MET Workspace terminology confirmed
- ผู้ใช้เลือก “ส่วนจัดการข่าวสภาพอากาศ” เป็นคำเรียก MET Workspace บันทึกใน [[Agentic/system-development-approach|Session Notes]] แล้วทบทวนถ้อยคำ Safe Panel ต่อ ยังไม่แก้ DOCX หรือระบบ

## 2026-10-29 | query | Target List terminology confirmed
- ผู้ใช้เลือก “บัญชีเป้าหมาย” เป็นคำเรียก Target List บันทึกใน [[Agentic/system-development-approach|Session Notes]] และทบทวนคำเรียก MET Workspace ต่อ ยังไม่แก้ DOCX หรือระบบ

## 2026-10-29 | query | Firing Chart wording
- บันทึกขอบเขตคำอธิบาย Firing Chart ตามผู้ใช้: ตำแหน่งและพิกัดของที่ตั้งยิงต่าง ๆ และเป้าหมาย ใน [[Agentic/system-development-approach|Session Notes]]
- เกลาคำสั้น ๆ และเดินหน้าถ้อยคำ Target List ตามแผนผัง ยังไม่แก้ DOCX หรือระบบ

## 2026-10-29 | query | concise architecture wording and CLASSIC confirmation
- ผู้ใช้ให้ทบทวนองค์ประกอบตามแผนผัง Layered ด้วยคำอธิบายสั้น ๆ เน้นปรับคำ บันทึกการแยกผลสองประเภทของ HUB และข้อความ CLASSIC ที่ผู้ใช้ยืนยันใน [[Agentic/system-development-approach|Session Notes]]
- เสนอถ้อยคำสำหรับ Firing Chart เป็นลำดับถัดไป ยังไม่แก้ DOCX หรือระบบ

## 2026-10-29 | query | clarify HUB result terminology
- ผู้ใช้ระบุข้อมูลที่ต้องการเน้นว่า “ผลการยิงและที่มาของข้อมูล” บันทึกใน [[Agentic/system-development-approach|Session Notes]] ตามถ้อยคำเดิม
- ถามแยกความหมายระหว่างผลที่บันทึกหลังดำเนินภารกิจกับผลการคำนวณในหลักฐาน เพื่อไม่ให้ร่างรายงานอ้างสิ่งหนึ่งแทนอีกสิ่งหนึ่ง ยังไม่แก้ DOCX หรือระบบ

## 2026-10-29 | query | HUB overview information confirmed
- ผู้ใช้กำหนดข้อมูลหลักของ HUB เป็นสถานะการดำเนินภารกิจยิงและหลักฐานการยิง บันทึกคำที่ยืนยันใน [[Agentic/system-development-approach|Session Notes]] โดยไม่แทนความหมายด้วยความครบถ้วนของเอกสารอย่างเดียว
- คำถามต่อไปแยกขอบเขตข้อมูลหลักฐานที่แสดงและการตรวจสอบย้อนกลับในระดับคำอธิบายหน้าจอ ยังไม่แก้ DOCX หรือระบบ

## 2026-10-29 | query | HUB presentation purpose confirmed
- ผู้ใช้เลือกให้คำอธิบาย HUB เน้นหน้าติดตามภาพรวมสำหรับผู้บังคับบัญชาและผู้ตรวจสอบ บันทึกใน [[Agentic/system-development-approach|Session Notes]]
- เดินหน้าคำถามเรื่องข้อมูลที่ควรให้น้ำหนักบนหน้าภาพรวม โดยยังไม่แก้ DOCX หรือ UI และไม่ถือว่าจุดเน้นที่เลือกยืนยันความสามารถทุกส่วนแล้ว

## 2026-10-29 | query | resume HUB architecture interview
- ตรวจ Proposal v1.2 ที่ผู้ใช้แก้ล่าสุด พบหัวข้อหลักเหลือ 10 ข้อ โดยนำหัวข้อผลการทดสอบ/หลักฐานประกอบออก
- ผู้ใช้เรียก grill-me เพื่อทบทวนคำอธิบายสถาปัตยกรรม เริ่ม HUB และขอร่างคำตอบประกอบทุกคำถาม บันทึกทิศทางใน [[Agentic/system-development-approach|Session Notes]]
- เริ่มถามจุดเน้นของนิยาม HUB ในระดับซอฟต์แวร์และการตรวจสอบข้อมูล ยังไม่แก้ DOCX หรือเพิ่มรายละเอียดเชิงปฏิบัติการ/สูตรคำนวณ

## 2026-10-29 | proposal | I-FADs v1.2 match executive-summary indent
- ผู้ใช้แจ้งว่าการย่อหน้า 1.5 นิ้วลึกเกินไป ให้ใช้ระยะเท่ากับย่อหน้าแรกใต้บทสรุปผู้บริหาร ตรวจจากไฟล์ v1.1 ที่ผู้ใช้บันทึกล่าสุดพบค่า 851 twips หรือประมาณ 1.5 ซม.
- สร้าง [[proposals/I-FADs/v1.2/I-FADs_Proposal_v1_2.docx|Proposal v1.2]] โดยใช้ค่าดังกล่าวกับตำแหน่งเยื้องบรรทัดแรก ทั้งค่าตรงและ styles ที่สืบทอด คง line spacing 1.0 และข้อความ/รูปแบบอื่นของผู้ใช้ เก็บ snapshot ต้นทางและ manifest ใน directory v1.2
- ตรวจภาพครบ 8 หน้าและเปิด Microsoft Word ยืนยันระยะย่อหน้าที่เลือกแสดงประมาณ 1.5 ซม. พร้อมเทียบเนื้อหากับต้นทาง ผลตรวจอยู่ใน `v1.2/qa/`
- แก้ [[Agentic/docx-formatting-rules|กฎ DOCX]] ให้ระยะ 1.5 ซม. ตามตัวอย่างแทนคำสั่ง 1.5 นิ้วเดิม และเชื่อมฉบับล่าสุดใน index โดยไม่เขียนทับไฟล์ต้นทาง

## 2026-10-29 | proposal | I-FADs v1.1 first-line indentation and single spacing
- ผู้ใช้ขอให้ทุกตำแหน่งที่มีการย่อหน้าใช้ first-line indent 1.5 นิ้ว และ line spacing 1.0 พร้อมเลือกใช้ฉบับที่กำลังแก้ใน Word และบันทึกก่อนดำเนินการ
- สร้าง [[proposals/I-FADs/v1.1/I-FADs_Proposal_v1_1.docx|Proposal v1.1]] จากสำเนาไฟล์ที่ผู้ใช้บันทึกเวลา 12:29 น. เก็บต้นทางใน `v1.1/qa/user-saved-source.docx`; คงข้อความที่ผู้ใช้แก้ไว้ทั้งหมด 108 ย่อหน้าและ 3 ตาราง ไม่คืนข้อความหรือ page break ที่ผู้ใช้ลบจาก v1
- ปรับค่าระยะเยื้องบรรทัดแรกที่มีอยู่เป็น 2160 twips (1.5 นิ้ว/3.81 ซม.) ทั้งค่าตรงและ styles ที่สืบทอด และตั้ง line spacing เป็น 240 แบบ auto (Single/1.0) คงการจัดแนว Thai Distributed และระยะก่อน/หลังตามไฟล์ผู้ใช้ รวมถึงตำแหน่งไม่เยื้องและ hanging indent
- ตรวจ OOXML และเทียบข้อความกับสำเนาต้นทาง ตรวจภาพครบ 8 หน้า และเปิดใน Microsoft Word ยืนยันในกล่อง Paragraph ว่า First line 3.81 cm และ Line spacing Single ผลตรวจอยู่ใน `v1.1/qa/`
- ปรับ [[Agentic/docx-formatting-rules|กฎ DOCX]] ตามระยะเยื้องใหม่ และเชื่อมไฟล์ใน index; ไม่เขียนทับไฟล์ที่ผู้ใช้กำลังแก้หรือเปลี่ยนค่าเริ่มต้นของ Word

## 2026-10-29 | proposal | I-FADs Proposal v1 formatting and project name
- สร้าง [[proposals/I-FADs/v1/I-FADs_Proposal_v1.docx|Proposal v1]] ใน `TC/wiki/proposals/I-FADs/v1/` จากรายงานฉบับเดิม โดยคงเนื้อหา 11 หัวข้อ ตาราง 3 ตาราง และโครงสร้างย่อหน้าเดิม ปรับชื่อเป็น `Intregated Field Artillery Fire Direction System : I - FADs` ตามคำสั่งผู้ใช้
- ใช้ [[Agentic/docx-formatting-rules|กฎ DOCX]]: A4 แนวตั้ง ขอบบน/ซ้าย 1.5 นิ้ว ล่าง/ขวา 1 นิ้ว Angsana New 16 pt ทั้งฉบับ ระยะบรรทัด 1.0 ปิดตัวเอียงทั้งข้อความ/styles และย้ายฟิลด์เลขหน้าจาก footer ไป header โดยรักษาการนับหน้าเดิม
- รักษาแนวย่อหน้า เยื้อง ตัวหนา บรรทัดว่างจริง และภาษาไทย/Complex Script; เพิ่ม `w:cs` ใน runs ที่มีภาษาไทยเพื่อแก้การตัดกลางคำที่พบใน Microsoft Word โดยไม่แทรกช่องว่างหรือแก้ข้อความ
- ตรวจเทียบเนื้อหากับต้นทาง ตรวจ OOXML และตรวจภาพเรนเดอร์ครบ 9 หน้า พร้อมเปิดตรวจใน Microsoft Word จริง (9 หน้า) รวมการตัดคำ ตาราง และเลขหน้า เก็บหลักฐานใน directory `qa/` ของ v1
- เก็บตัวสร้าง `build_proposal_v1.py` และ `build-manifest.json` สำหรับตรวจย้อนกลับ เชื่อมไฟล์ใน index และบันทึกชื่อโครงการใน [[Agentic/system-development-approach|Session Notes]]; ไม่แก้ไฟล์รายงานเดิมหรือระบบซอฟต์แวร์

## 2026-10-29 | content | persistent project DOCX formatting rules
- สร้าง [[Agentic/docx-formatting-rules|DOCX Formatting Rules]] จากข้อกำหนดผู้ใช้ ครอบคลุม A4, ขอบกระดาษ, Angsana New 16 pt, ระยะบรรทัด, ตัวเอียง/ตัวหนา, ภาษาไทย/Complex Script, บรรทัดว่างจริง, การตัดคำ และเลขหน้า
- คงข้อยกเว้นรายงานประเมินแยกต่างหาก และระบุว่ากฎอ้างอิงข้อ 7 กับต้นฉบับ Proposal/V23 ยังไม่ได้รับ ห้ามสมมติข้อกำหนดที่ขาด
- เพิ่ม trigger ใน [[Agentic/schema|canonical schema]] ก่อนเชื่อมกฎใน [[Agentic/00-overview|standing-rules hub]] และ index
- กฎใช้กับเอกสารของโปรเจกต์ต่อเนื่องตามคำสั่งผู้ใช้ ไม่เปลี่ยนค่าเริ่มต้น Word ทั้งระบบ และยังไม่ได้ปรับไฟล์ `.docx` เดิมใน session นี้

## 2026-10-29 | report | expanded software innovation report and DOCX export
- จัดทำ [[reports/software-innovation/FDC_Software_Innovation_Report.docx|รายงานนวัตกรรมซอฟต์แวร์ FDC ฉบับเต็ม]] จากร่าง 11 หัวข้อ เกลาภาษาและขยายความตามคำขอ โดยคงภาพรวมหลายบทบาทและเกณฑ์คุณค่า 5 ด้าน
- เพิ่มบทสรุปผู้บริหาร ตารางหน้าที่สี่ชั้น ตารางกลุ่มผู้ใช้ และตารางสถานะหลักฐาน แยกความสามารถตามคำอธิบาย ประโยชน์ที่มุ่งหวัง และแนวคิดอนาคต ไม่เพิ่มผลทดลอง ต้นทุน การรับรอง หรือภาพหน้าจอจำลอง
- ตรวจความตรงตามหลักฐานและภาษา แล้วปรับข้อความเรื่องชื่อผลงาน ช่องทางเดิม และสถานะผลประเมินให้ตรงข้อมูลต้นทาง
- สร้างต้นฉบับข้อมูล `reports/software-innovation/report-content.json` และตัวสร้าง `build_report.py` พร้อม `fonts.conf` สำหรับเรนเดอร์ภาษาไทยผ่าน bundled runtime ตรวจภาพครบ 9 หน้าใน `qa2/` แล้ว
- เชื่อมรายงานใน index; การเปลี่ยนแปลงทั้งหมดอยู่ใน TC/wiki ไม่แก้ระบบซอฟต์แวร์หรือ TC/raw

## 2026-10-29 | content | consolidated software innovation outline with 11 topics
- สร้าง [[synthesis/software-innovation-outline-11-topics|ร่างเนื้อหานวัตกรรมซอฟต์แวร์ 11 หัวข้อ]] จากคำตอบทีละหัวข้อ โดยคงภาพรวมหลายบทบาท สถาปัตยกรรม 4 ชั้น และเกณฑ์คุณค่า 5 ด้าน
- ตรวจเนื้อหารวมแล้วและปรับคำอธิบายผู้ใช้แต่ละส่วนให้ตรงคำตอบผู้ใช้ ข้อจำกัดอินเทอร์เน็ตและแนวคิดอนาคตแยกจากความสามารถปัจจุบัน ไม่มีรายละเอียดพัฒนาหรือขั้นตอนปฏิบัติการเพิ่มเติม
- เชื่อมร่างปัจจุบันใน index, [[qa/innovation-award-preparation|บันทึกสัมภาษณ์]] และ [[Agentic/system-development-approach|Session Notes]] โดยเก็บร่างเก่าเป็นประวัติ ไม่มีผลทดลองหรือต้นทุนใหม่เพิ่ม

## 2026-10-29 | query | presentation topic 11 current limitation and future concepts
- บันทึกข้อจำกัดปัจจุบันตามผู้ใช้ว่าต้องเข้าถึงอินเทอร์เน็ต และเก็บแนวคิดการต่อยอดที่ผู้ใช้ระบุใน [[Agentic/system-development-approach|Session Notes]] โดยแยกจากความสามารถรุ่นปัจจุบัน
- เริ่มรวบรวมร่างคำตอบทั้ง 11 หัวข้อในระดับภาพรวม ไม่เพิ่มวิธีพัฒนาหรือขั้นตอนดำเนินการตามแนวคิดอนาคต และไม่เติมผลทดลอง/ต้นทุนที่ยังไม่มีหลักฐาน

## 2026-10-29 | query | presentation topic 10 demonstrated screens as evidence
- ผู้ใช้ระบุว่ามีหน้าจอที่เคยสาธิต และจะนำภาพส่วนต่าง ๆ มาอธิบายตามกรอบ Layered Architecture with Modular Components
- บันทึกใน [[Agentic/system-development-approach|Session Notes]] โดยแยกแหล่งจัดทำภาพออกจากการมีชุดภาพสำเร็จ และไม่ใช้ภาพหน้าจอเป็นผลรับรองโครงสร้างภายใน ความถูกต้อง หรือประสิทธิภาพ

## 2026-10-28 | query | presentation topic 9 role-specific interface
- ผู้ใช้เลือกการจัดหน้าจอและข้อมูลตามบทบาท ให้เข้าถึงส่วนงานของตนได้ชัดเจนเป็นจุดเด่นด้านความสะดวก
- บันทึกใน [[Agentic/system-development-approach|Session Notes]] โดยแยกแนวทางออกแบบออกจากผลประเมินความสะดวกของผู้ใช้จริงที่ยังไม่มีข้อมูลเพิ่ม

## 2026-10-28 | query | presentation topic 8 unit roles and responsibilities
- ผู้ใช้เลือกโครงสร้างผู้ใช้ หน้าที่ และความรับผิดชอบในหน่วยเป็นแกนอธิบายความสอดคล้องกับภารกิจ
- บันทึกใน [[Agentic/system-development-approach|Session Notes]] และร่างคำอธิบายระดับภาพรวมของบทบาท ส่วนงาน และข้อมูลที่เกี่ยวข้อง โดยไม่เพิ่มขั้นตอนปฏิบัติการหรือข้อกล่าวอ้างการรับรองระบบ

## 2026-10-28 | query | presentation topic 7 software originality
- ผู้ใช้ระบุว่าผลงานเป็นซอฟต์แวร์ที่ออกแบบและพัฒนาขึ้นใหม่ โดยใช้เครื่องมือหรือไลบรารีทั่วไปประกอบ
- บันทึกใน [[Agentic/system-development-approach|Session Notes]] และร่างแนวคำตอบความริเริ่มที่แยกสิ่งที่ทีมออกแบบจากเครื่องมือมาตรฐาน โดยไม่กล่าวอ้างความใหม่เป็นรายแรกหรือความเหนือกว่าระบบอื่นที่ยังไม่ได้เปรียบเทียบ

## 2026-10-28 | query | presentation topic 6 shared software and data value
- ผู้ใช้เลือกข้อมูลและซอฟต์แวร์ชุดเดียวที่ใช้ประโยชน์ร่วมกันได้หลายบทบาทเป็นแกนความคุ้มค่า
- บันทึกข้อสรุปต่อจากคำตอบแรกใน [[Agentic/system-development-approach|Session Notes]] และร่างถ้อยคำประโยชน์รวมต่อหน่วยเทียบกับภาระพัฒนา/ดูแล โดยไม่เติมผลประหยัดหรือยอดเงินที่ยังไม่มีหลักฐาน

## 2026-10-28 | query | presentation topic 6 broader software value
- ผู้ใช้ขอให้ขยายมุมความคุ้มค่านอกเหนือจากอุปกรณ์เดิมและการจัดหาเพิ่ม
- บันทึกใน [[Agentic/system-development-approach|Session Notes]] และเตรียมแนวคำตอบด้านประโยชน์หลายบทบาท ภาระงานข้อมูล การส่งมอบ และต้นทุนดูแลตลอดการใช้งาน โดยยังไม่มีแกนใหม่หรือผลประหยัดที่ผู้ใช้ยืนยัน

## 2026-10-28 | query | presentation topic 5 user groups and intended benefits
- บันทึกกลุ่มเป้าหมายตามคำตอบผู้ใช้ใน [[Agentic/system-development-approach|Session Notes]] เป็นระดับผู้บังคับบัญชา และระดับเจ้าหน้าที่ผู้ใช้ 3 ส่วน ได้แก่ ผู้ตรวจการณ์หน้า ศูนย์อำนวยการยิง และส่วนยิง
- เรียบเรียงเฉพาะคำอธิบายการใช้ประโยชน์ระดับภาพรวมจากข้อมูลผู้ใช้ โดยคงสถานะความรวดเร็ว/ความถูกต้อง/การลดความคลาดเคลื่อนเป็นประโยชน์ที่มุ่งหวัง ยังไม่มีผลประเมินใหม่หรือการรับรองระบบ

## 2026-10-28 | query | presentation topic 4 current system and logical architecture
- ผู้ใช้ยืนยันขอบเขตซอฟต์แวร์รุ่นปัจจุบันทั้งชุด พร้อมใช้ `Layered Architecture with Modular Components` อธิบายเสริม และแยกแผนอนาคตไว้หัวข้อข้อจำกัด/การพัฒนาต่อ
- บันทึกใน [[Agentic/system-development-approach|Session Notes]] และยึดกรอบเชิงตรรกะ 4 ชั้นเดิม โดยไม่เปลี่ยนเป็นข้อกล่าวอ้างว่าตรวจยืนยันโค้ดหรือความพร้อมทุกโมดูลแล้ว

## 2026-10-28 | query | presentation topic 3 objectives
- ผู้ใช้เลือกการเชื่อมโยงข้อมูลและการทำงานของผู้ใช้หลายบทบาทให้เป็นระบบเป็นวัตถุประสงค์นำ และบันทึกใน [[Agentic/system-development-approach|Session Notes]]
- ร่างวัตถุประสงค์สนับสนุนด้านการบันทึก/ตรวจสอบข้อมูล และการติดตามสถานะ/กำกับงาน โดยคงสถานะเป็นผลที่มุ่งหวัง ยังไม่ใช่ผลประเมินความสำเร็จ

## 2026-10-28 | query | presentation topic 2 rationale
- บันทึกคำตอบหัวข้อหลักการและเหตุผลใน [[Agentic/system-development-approach|Session Notes]]: การประสานงานล่าช้าจากขั้นตอนคำนวณด้วยมือ/ส่งต่อหลักฐาน และข้อจำกัดของผู้บังคับบัญชาในการตรวจความถูกต้อง
- ร่างเนื้อหาระดับภาพรวมด้านข้อมูลและการทำงานร่วมกัน โดยระบุ human error เป็นความเสี่ยงตามคำรายงาน ไม่อ้างอัตราความผิดพลาด ผลลดเวลา หรือผลสำเร็จของซอฟต์แวร์ที่ยังไม่ได้วัด

## 2026-10-28 | query | presentation topic 1 multi-role collaboration emphasis
- ผู้ใช้เลือกให้น้ำหนักแนวคิดนวัตกรรมซอฟต์แวร์ที่การทำงานร่วมกันของผู้ใช้หลายบทบาท
- บันทึกใน [[Agentic/system-development-approach|Session Notes]] โดยคงขอบเขตทั้งระบบ ชื่อและข้อความแนะนำยังเป็นร่าง ไม่ใช่ผลรับรองคุณค่าทั้ง 5 ด้าน

## 2026-10-28 | query | guided software innovation presentation answers
- ผู้ใช้ให้ดำเนินทีละหัวข้อพร้อมคำถามและคำตอบแนะนำ โดยระบุชัดว่าเป็นนวัตกรรมด้านซอฟต์แวร์และใช้เกณฑ์ 5 ด้านเดิมกำกับ
- บันทึกแนวทางใน [[Agentic/system-development-approach|Session Notes]] เริ่มหัวข้อชื่อและแนวคิดของผลงาน โดยชื่อที่เสนอเป็นร่างรอผู้ใช้เลือก

## 2026-10-28 | query | reset presentation scope and recover architecture context
- ผู้ใช้แก้ทิศทางจากร่างเฉพาะส่วนตรวจเอกสารเป็นภาพรวมระบบทั้งโครงการ และขอสโคปข้อมูลคร่าว ๆ ของ 11 หัวข้อ ยังไม่ให้ล็อกบทพูดหรือจำนวนสไลด์ใหม่
- ตรวจพบแนวทาง Software Architecture 4 ชั้นวันที่ 24 มิถุนายน และศัพท์สำหรับสื่อวันที่ 16–17 สิงหาคมใน [[Agentic/system-development-approach|Session Notes]]; ยังไม่พบหลักฐานยืนยัน Enterprise Architecture ครบชุดหรือไฟล์สไลด์เดิมใน TC/raw และ TC/wiki
- บันทึกทิศทางใหม่และทำเครื่องหมาย [[synthesis/innovation-presentation-brief|ร่างสาระสำคัญเดิม]] กับ [[synthesis/innovation-pitch-5min|บทพูดเดิม]] ว่าไม่ใช่ขอบเขตหลัก เก็บประวัติและข้อมูลส่วนย่อยไว้

## 2026-10-28 | content | five-minute innovation pitch script
- สร้าง [[synthesis/innovation-pitch-5min|บทพูดและข้อความ 5 สไลด์]] พร้อมแนวตอบข้อทักท้วง โดยจัดสรรเวลา 50+55+50+70+45 วินาที รวม 4:30 นาที เผื่อ 30 วินาที ยังไม่ได้จับเวลาพูดจริง
- การตรวจหลักฐานทบทวนร่างแล้ว ปรับถ้อยคำเป็นกลุ่มผู้ใช้เป้าหมายหลักเพื่อไม่สับสนกับผู้ใช้งานจริง คงสถานะผู้ตอบรับ 3–5 คนและต้นทุนประมาณการ
- เชื่อมร่างกับ index, [[synthesis/innovation-presentation-brief|สาระสำคัญ]] และ [[qa/innovation-award-preparation|บันทึกสัมภาษณ์]]; เป็นบทพูดและข้อความบนสไลด์ ยังไม่ได้สร้างไฟล์ PPTX

## 2026-10-28 | query | resume innovation presentation with existing evidence
- ผู้ใช้ขอกลับมาทำงานนำเสนอและยืนยันว่าไม่มีผลทดลองผู้ใช้หรือต้นทุนจริงเพิ่ม ให้ใช้สถานะเดิมในการร่าง
- ปรับสถานะ [[qa/innovation-award-preparation|บันทึกสัมภาษณ์]], [[synthesis/innovation-presentation-brief|ร่างสาระสำคัญ]] และ [[Agentic/system-development-approach|Session Notes]] ให้กลับมาดำเนินต่อ โดยคงประวัติการพักงาน
- ตรวจคำกล่าวอ้างและร่างบทพูด 5 ช่วง จัดสรรเวลาซ้อม 4:30 นาทีและเผื่อ 30 วินาที ไม่อ้างว่าได้จับเวลาพูดจริงแล้ว

## 2026-10-28 | frontend | Remove CFF/TGT detail icons
- เอาปุ่มไอคอนรายละเอียดออกจากทุกแถว CFF/TGT และปรับ grid เหลือพื้นที่สำหรับปุ่มแสดง/ซ่อนและลบ โดย Summary อยู่ใน Panel เดิม

## 2026-10-28 | frontend | Restore inline target summary
- นำ Firing Plan รุ่นสาธิตออกจาก HUB และคืน Target & CFF Summary ในตำแหน่งเดิมตามรายการ CFF ที่เลือก พร้อมคืนสัดส่วน grid เดิม คง popup รายละเอียด `!` และรายงานอ่านอย่างเดียวที่มีอยู่
- โหมดแก้ไขใน Panel ผูกกับ CFF ที่เป็นเจ้าของร่าง; ยืนยันก่อนสลับรายการขณะแก้ไขและก่อนทิ้งร่างเมื่อเริ่มแก้ไข CFF อื่น คงร่างไว้หากยกเลิก ไม่มีการบันทึกข้อมูลระหว่างทดสอบ
- frontend build และ diff check ผ่าน ตรวจ Desktop: เลือกรายการ, แก้ไข/ยกเลิก, popup รายละเอียด และยืนยัน/ยกเลิกการเปลี่ยนรายการ รวมถึงสลับผ่าน TARGET LIST แล้วกลับไปร่างเดิม; ตรวจ 375×667 พบ layout HUB เดิมยังล้นแนวนอนและตัดข้อความบางส่วน

- ค้นคำ tricker ไม่พบ ผู้ใช้ยืนยันว่าหมายถึง trigger; พบคำ trigger ในคำอธิบายงานวิจัย แต่ไม่มี trigger สำหรับเรียกใช้งาน skill

## 2026-10-27 | frontend | Correct edited table cell markup
- ตรวจบรรทัด 87 ตามคำขอ พบ input ที่ผู้ใช้เพิ่มวางเป็นลูกของ tr โดยตรง จึงเติม td ครอบและจัด indentation ให้เป็นโครงสร้างตารางที่ถูกต้อง โดยคง attribute ของ input เดิม

## 2026-10-27 | frontend | Quantity column before row action
- เพิ่มคอลัมน์ “จำนวน” ก่อนปุ่ม “เพิ่ม” ในรายงาน TGT แสดง placeholder — ต่อแถว และขยายความกว้างขั้นต่ำตารางรองรับหกคอลัมน์

## 2026-10-27 | frontend | Target report row button placeholders
- เพิ่มคอลัมน์ท้ายตารางเป็นปุ่ม “เพิ่ม” ต่อแถวแบบ disabled ตามขอบเขต UI ตัวอย่าง ไม่มี action หรือการนำข้อมูลไปลงสเกล ขยาย Modal และตารางรองรับคอลัมน์ใหม่

## 2026-10-27 | frontend | Target report point and unit columns
- เปลี่ยนหัว FP เป็น “ที่ตั้งยิง” เพิ่มคอลัมน์ “หน่วยที่จะยิง” จากหน่วยใน setup/เจ้าของที่ตั้งยิง พร้อม fallback จาก snapshot หรือ CFF ในบริบทที่ตรงกัน หากไม่พบใช้ —
- ขยาย Modal และกำหนดความกว้างตารางขั้นต่ำเพื่อให้เลื่อนภายในบนจอแคบ ตรวจ helper เรื่องหน่วยแยกตามคู่/ที่ตั้ง, legacy, ค่าว่าง และตารางสี่คอลัมน์ผ่าน; frontend build / diff check ผ่าน ตรวจ Desktop ว่าหัวคอลัมน์และชื่อหน่วยปรากฏครบ

## 2026-10-27 | frontend | Remove target value annotations
- เอาข้อความกำกับแหล่งข้อมูล/สถานะใต้ ว.แล่น เช่น “ยังไม่มีค่า” และ “Snapshot ที่บันทึก” ออก เหลือเฉพาะค่าตัวเลขหรือ —

## 2026-10-27 | frontend | Simplify target report heading
- เปลี่ยนหัวรายงานเป็น TGT LIST และลบข้อความ “อ่านอย่างเดียว · N รายการ” ตามคำขอ โดยคงปุ่ม X ไว้ตามข้อความแก้ไขล่าสุด

## 2026-10-27 | frontend | Open read-only target report directly from plus
- ปุ่ม + ใน Firing Plan รุ่นสาธิตของ HUB เปิด TGT LIST — อ่านอย่างเดียวโดยตรงผ่าน modal navigation เดิม ไม่มีการส่งค่าขีดหรือเวลาไปยังรายงาน และไม่มีการเลือกเป้าหมายกลับมาลงสเกล
- frontend build / diff check ผ่าน ตรวจ Chrome กด + ขีดย่อยแล้วแสดงรายงานหมายเลข/FP/ว.แล่น และ Escape กลับสเกลพร้อมคืน focus ปุ่มเดิม

## 2026-10-27 | frontend | Separate read-only target value report
- เพิ่ม TARGET LIST → “หมายเลข / ว.แล่น” เปิดรายงานอ่านอย่างเดียว แสดงหมายเลขเป้าหมาย, FP และ ว.แล่นหน่วยวินาทีจากค่าที่บันทึกเดิม พร้อมแหล่งข้อมูล/สถานะไม่มีค่า แยก mission-FP และไม่รวมหมายเลขซ้ำ ไม่มีปุ่มเพิ่มลงสเกลหรือ callback เปลี่ยน active mission
- อ่าน issued snapshot ของคู่ก่อนข้อมูลที่บันทึกของ FP ไม่ fallback ข้าม FP; รองรับ legacy mission และ manual targets ที่ไม่มีค่าโดยแสดง — ไม่มี API/schema ใหม่หรือการคำนวณค่าเพิ่มเติม
- frontend build / diff check ผ่าน ตรวจ source isolation, snapshot priority, ค่าว่าง, ศูนย์, หมายเลขซ้ำ, manual target และ render ที่ไม่มี input/action ผ่าน ตรวจ Desktop กับ 375×667 รวมรายการที่มี ว.แล่น, internal scroll และปุ่มปิด แล้วคืนหน้าจอ Desktop

## 2026-10-27 | frontend | Classroom activity cards on the demo ruler
- แทนรายการ dummy เดิมด้วยกิจกรรมการเรียนทั่วไป 3 รายการและช่องหมายเหตุ กด + ที่ขีดแล้วเลือก “เพิ่ม” เพื่อวางการ์ดชื่อ/หมายเหตุตรงตำแหน่งนั้นได้ทันที มีปุ่มลบการ์ด ไม่มีข้อมูล TGT, Unit, TOF หรือจำนวนการยิงใน flow กิจกรรม
- เก็บกิจกรรมแยกตาม Record เฉพาะในหน่วยความจำ รองรับ draft/save/discard ในโหมดสร้างและแก้ไข วางการ์ดใกล้กันคนละแถว และแสดงรายการนอกช่วงแยกเมื่อย่อสเกล
- frontend build และ diff check ผ่าน ตรวจ helper/render เรื่องการ์ดซ้ำ/ใกล้กัน/ขอบเขต/การเก็บค่าใน Record ผ่าน; ตรวจ Chrome เพิ่มชื่อและหมายเหตุที่ขีดย่อย เปิดแผนเดิมอีกครั้งยังอยู่ แผนอีกตัวไม่มีกิจกรรมดังกล่าว และลบได้ ตรวจ Desktop กับ 375×667 แล้วล้างการ์ดทดสอบและคืนหน้าจอ Desktop

## 2026-10-27 | frontend | Dummy quantity fields and row buttons
- เพิ่มช่องจำนวนแบบ text ต่อแถว รับเฉพาะตัวเลขจำนวนเต็มไม่ติดลบและล้างค่าได้ เก็บค่าแยกตามแถวเฉพาะในหน่วยความจำและล้างเมื่อปิดฟอร์มหลัก
- เพิ่มปุ่ม “เพิ่ม” แบบ disabled ต่อแถวเป็น UI ตัวอย่าง ขยาย Modal และให้ตารางเลื่อนแนวนอนภายในบนจอแคบ
- ตรวจ frontend build และ git diff --check ผ่าน

## 2026-10-27 | frontend | Dummy list table layout
- เปลี่ยนรายการสมมติใน Modal หลังปุ่ม + เป็นตาราง 4 คอลัมน์ หมายเลข / Unit / ว.แล่น / จำนวน ใช้ DEMO-001–003 และ UNIT-A–C พร้อม placeholder ในสองคอลัมน์ท้าย เป็นตารางดูอย่างเดียว
- frontend build และ diff check ผ่าน; ตรวจ Chrome ว่าปุ่ม + เปิดตารางและแสดงหัวคอลัมน์/แถว dummy ครบ

## 2026-10-27 | frontend | Open fictional list from timeline buttons
- ปุ่ม + ทุกขีดเปิด Modal TGT List สำหรับแสดงรายการสมมติ A/B/C แบบอ่านอย่างเดียว ใช้ Modal stack เดิมรองรับ Escape และคืน focus ไปยังปุ่มเดิม ไม่มีการเลือกเป้าหมายหรือผูกข้อมูลจริงเข้ากับสเกล
- frontend build ผ่าน; ตรวจ Chrome กดปุ่มขีดย่อยแล้วแสดงรายการ ปิดด้วย Escape กลับฟอร์มเดิมและคืน focus ถูกต้อง

## 2026-10-27 | frontend | Smaller add placeholders at every tick
- ลดปุ่ม + และไอคอนลงครึ่งหนึ่งตามคำขอ (desktop 14px / จอสัมผัส 22px) และแสดงใต้ทุกขีดรวมขีดย่อย โดยเว้นแถวตัวเลขเวลาให้ปุ่มเรียงตรงกัน; ยังคง disabled

## 2026-10-27 | frontend | Place add placeholders below clock labels
- ย้ายปุ่ม + จากหัวตารางมาใต้ตัวเลขเวลาทุกขีดหลัก ขนาด 28px บน desktop และ 44px สำหรับจอสัมผัส; ขยายความสูงสเกลรองรับปุ่ม โดยยังเป็น UI disabled ตามขอบเขตเดิม

## 2026-10-27 | frontend | Timeline add button placeholder
- เพิ่มปุ่มไอคอน + ข้างหัวตารางก้างปลาสมมติ ตามคำขอให้เพิ่มเฉพาะ UI ก่อน; แสดง disabled พร้อมชื่อสำหรับ screen reader และ tooltip โดยยังไม่มี action

## 2026-10-27 | frontend | Remove ruler subtitle
- นำข้อความ “N นาที · ขีดย่อย 2 ขีดต่อช่วงนาที” ข้างหัวตารางก้างปลาออกตามคำขอ และลบ CSS ของข้อความดังกล่าว

## 2026-10-27 | frontend | Date picker, clock ruler labels, and sign toggles
- D Day ว่างเป็นปุ่มเลือกวันที่ เปิด native calendar และมี fallback เป็น date input; จัดหัวคอลัมน์กึ่งกลางเหนือ control ของตัวเอง และนำข้อความอธิบายสูตร/ข้อความรอกรอกห้วงเวลาออก
- Start/End ใช้ปุ่มกดสลับ +/− โดยตรงแทน dropdown; Duration และสเกลปรับทันที สเกลแสดง HHMM จาก T Time + Start และรองรับการข้ามเที่ยงคืน โดยยังมีขีดย่อยสองขีดต่อช่วงนาที
- ตรวจ helper/render: เวลาบวก/ลบ ข้ามเที่ยงคืน input ว่าง/ผิดรูปแบบ จำนวนขีดและ label 0920–0923 ผ่าน; frontend build ผ่าน ตรวจ Chrome ว่า T Time 0930, Start −10, End −7 ได้ 3 นาที เปิดปฏิทินเลือกวันที่ได้ และหัวคอลัมน์อยู่กึ่งกลาง ล้าง draft ทดสอบแล้ว

## 2026-10-27 | frontend | Start/End minute offsets and automatic duration
- แทนช่อง Duration ที่กรอกเองด้วย Start/End แต่ละช่องเลือกเครื่องหมาย +/− แล้วกรอกจำนวนเต็มนาทีล้วน ไม่บังคับสองหลักหรือ HH:MM; อ้างอิง D Day/T Time ของรุ่นสาธิต และแสดง Duration = signed End − signed Start แบบ read-only ทันที
- คงฟอร์มแถวเดียว/พื้นผิวเดียว ขยาย Modal Desktop รองรับช่องใหม่ และเลื่อนเฉพาะแถวฟอร์มบนจอแคบ; สเกลเปลี่ยนตาม Duration ทันที มีขีดย่อยสองขีดต่อช่วงนาที เก็บ Start/End กับ Record ในหน่วยความจำ รองรับตัวอย่างเดิมที่มีเฉพาะ Duration โดยเริ่ม +0
- ค่าว่าง/ไม่ใช่จำนวนเต็ม/เกิน safe integer, End ≤ Start และห้วงเวลาเกิน 1440 นาทีไม่สามารถบันทึกหรือวาดสเกล; ไม่เพิ่ม backend/API หรือการเชื่อมเป้าหมาย
- ตรวจ signed-offset และ boundary 16 กรณี รวมคืนค่าจาก Record และจำนวนขีดของสเกล; frontend build ผ่าน ตรวจ UI Desktop และ 375×667 โดย Start −2 / End +1 ได้ Duration 3 ทันที ล้าง draft ทดสอบและคืนหน้าจอ Desktop แล้ว

## 2026-10-27 | frontend | Firing Plan modal single-row form
- นำ metadata cards, banner ตัวอย่าง และช่องกรอกผู้สร้างออกจาก Modal; จัด `Firing Plan / D Day / T Time / Duration (Min)` เป็น 4 ช่องแถวเดียวบน surface เดียว ทั้งสร้าง/แก้ไข/ดูรายละเอียด
- วันและเวลาเป็นข้อมูลแสดงผลของ Record ในหน่วยความจำ ผู้สร้างใช้บัญชีปัจจุบันอัตโนมัติ; แสดงวัน/เวลาในรายการด้วย DTG formatter เดิม ไม่มี API หรือการเชื่อมเป้าหมาย และคงสเกลตาม Duration เดิม
- จอแคบเลื่อนเฉพาะแถวฟอร์มเพื่อรักษา single line ตามคำขอ และ footer ยึดด้านล่าง modal; ตรวจ UI Desktop และ 375×667 รวม Tab ไปยัง T Time/Duration, เพิ่มข้อมูลวันที่ 27/10/2026 เวลา 10:30 ระยะเวลา 3 นาที และแสดง DTG ตรงกัน ตรวจ frontend build และ whitespace

## 2026-10-27 | frontend | Teaching ruler duration and HUB panel sizing
- รุ่นสาธิต Firing Plan เริ่มช่องนาทีว่าง วาดสเกลทันทีเมื่อกรอกจำนวนเต็ม 1–1440 นาที มีขีดหลักทุกนาทีและขีดย่อย 2 ขีดต่อช่วง; เก็บระยะเวลาแยกตาม Record ในหน่วยความจำ ค่าว่าง/ไม่ถูกต้องไม่วาดสเกลและไม่ให้บันทึก ไม่มี API หรือการเชื่อมเป้าหมาย
- ปรับ TGT/CFF และ Firing Plan ให้ใช้กรอบ/หัวข้อแบบ HUB ลด padding และปุ่มบน Desktop เมาส์เป็น 28px คง 44px บนจอสัมผัส; แบ่งความสูง FP / CFF-TGT / Firing Plan เท่ากัน โดยรายการ scroll ภายในและ footer เพิ่มตัวอย่างเต็มความกว้าง
- ตรวจ build และ render ขีดที่ 1, 3, 12, 1440 นาที รวมค่าว่าง/ศูนย์/ลบ/ทศนิยม/เกินขอบเขต; ตรวจ UI Desktop ของทั้ง CFF/TGT และ Firing Plan, สเกล 3 นาที, และการเพิ่มตัวอย่าง 1 นาทีบน 375×667 พร้อม footer/scroll ใน modal ปิดแท็บทดสอบแล้ว
- คงขอบเขต HUB หลายคอลัมน์เดิม ไม่เปลี่ยนหน้า Observer/Classic, backend หรือการประมวลผลภารกิจ; อัปเดตกฎ root/wiki ให้ตรงกับรุ่นสาธิตและขนาด Panel ล่าสุด

## 2026-10-27 | frontend | HUB summary popup and static teaching examples
- ย้าย TARGET & CFF SUMMARY ใน HUB ปกติไป popup จากปุ่ม `!` ใน CFF/TGT list โดยคง editor และ callback เดิม; manual TGT ใช้รายละเอียด read-only และไม่เปลี่ยน active mission
- เพิ่ม Firing Plan รุ่นสาธิตตามขอบเขตที่ผู้ใช้ยืนยัน: Record ตัวอย่าง, ปุ่มรายละเอียด/ลบ, footer สีน้ำเงิน และ modal เพิ่ม/แก้ไขชื่อกับผู้สร้าง มีตารางบทเรียนสมมติคงที่แยกจากข้อมูลระบบ รายการเก็บเฉพาะในหน่วยความจำ ไม่มี backend/API หรือการคำนวณแผนยิง
- เพิ่ม responsive เฉพาะรายการและ popup, Chakra Petch tokens, touch targets 44px, focus/Escape/return-focus แบบ opt-in และแก้ shared modal scroll lock; ป้องกัน draft ถูก refresh ทับและกันยกเลิก/เปลี่ยนหน้าต่างระหว่างบันทึกใน popup
- ตรวจ frontend build, whitespace และ UI ใน Chrome: เพิ่ม/ดูข้อมูลตัวอย่าง, เปิด Summary/ยกเลิกแก้ไข, Manual TGT read-only, Escape คืน focus, popup ที่ 375×667 และ 667×375 พร้อม internal scroll/footer; ไม่ทดสอบบันทึกหรือลบข้อมูล CFF จริง
- ตรวจตัวอย่างเพิ่มเติมที่ 768×1024 และโหมดกลางวัน/กลางคืน ปรับพื้นหลัง DTG เฉพาะรุ่นสาธิตให้สี segment เดิมยังอ่านชัด; reload แล้วไม่มี JavaScript error ใหม่ เหลือคำเตือน React Router/Socket เดิม
- HUB ทั้งหน้ายังคงโครงหลายคอลัมน์เดิม; รอบนี้ไม่ได้ปรับ responsive ของ panel อื่นหรือหน้า Classic/Observer

## 2026-10-27 | query | presentation paused and development handoff
- บันทึกคำตอบข้อ 20 ว่าเวลานำเสนอไม่เกิน 5 นาที ไม่นับช่วงตอบคำถาม
- ผู้ใช้ขอพักงานนำเสนอและเปลี่ยนไปพัฒนาระบบ จึงเปลี่ยนสถานะ [[qa/innovation-award-preparation|บันทึกสัมภาษณ์]] และ [[synthesis/innovation-presentation-brief|ร่างเนื้อหา]] เป็นพักงาน พร้อมบันทึกใน [[Agentic/system-development-approach|Session Notes]]
- ยังไม่ปรับบทพูดหรือสร้างสไลด์ต่อ งานพัฒนาระบบรอผู้ใช้ระบุส่วนและพฤติกรรมที่ต้องการเปลี่ยน

## 2026-10-27 | content | innovation presentation brief draft
- สร้าง [[synthesis/innovation-presentation-brief|Innovation Presentation Brief]] จากคำตอบถึงข้อ 19 รวมหลักการและเหตุผล วัตถุประสงค์ ผู้ใช้/ผู้รับประโยชน์ และสถานะหลักฐานตาม 5 เกณฑ์
- ร่างครอบคลุมด้านการตรวจสอบย้อนหลังและการค้นเอกสาร แยกความสามารถที่รายงานออกจากผลใช้งานจริง และไม่ใช้ผลด้านเอกสารรับรองความเร็วหรือความแม่นยำในการคำนวณทั้งระบบ
- ตรวจเนื้อหาร่างแล้ว เพิ่มลิงก์ใน index และ [[qa/innovation-award-preparation|บันทึกสัมภาษณ์]]; ข้อ 20 เรื่องเวลานำเสนอยังรอคำตอบ

## 2026-10-27 | query | innovation interview answers 16 to 19
- บันทึกสถานะผู้ดูแลหลักคนเดียว และความต้องการใช้หรือทดลองจากผู้บังคับบัญชา/เจ้าของงานที่ยืนยันด้วยวาจาแต่ยังไม่มีเอกสาร
- บันทึกผู้ตรวจนอกทีมที่ตอบรับทดลองงานค้นเอกสารจำนวน 3–5 คน โดยยังไม่ใช่ผู้ทดลองเสร็จแล้วและยังไม่มีผลประเมิน
- อัปเดต [[qa/innovation-award-preparation|Innovation Award Preparation]] และ [[Agentic/system-development-approach|System Development Approach]]; ส่งข้อ 20 เรื่องเวลานำเสนอ ยังรอคำตอบ

## 2026-10-27 | query | innovation interview answer 15
- บันทึกสถานะต้นทุนว่ามีเพียงยอดประมาณ ยังไม่ได้รวบรวมรายละเอียดหรือหลักฐาน และยังไม่แจ้งจำนวนเงิน/ช่วงเวลา
- อัปเดต [[Agentic/system-development-approach|System Development Approach]] และ [[qa/innovation-award-preparation|Innovation Award Preparation]] โดยยังไม่กล่าวอ้างผลความคุ้มค่าจากตัวเลข
- ส่งข้อ 16 เรื่องผู้ดูแลเอกสารอ้างอิงและช่วยผู้ใช้หลังส่งมอบหรือย้ายหน้าที่; ยังรอคำตอบ

## 2026-10-27 | query | innovation interview answers 13 and 14
- บันทึกว่าคู่เทียบที่เคยใช้มีเฉพาะวิธีค้นแฟ้มหรือไฟล์เดิมของหน่วย ยังไม่มีผลวัดให้ตรวจหรือข้อเปรียบเทียบกับระบบอื่น
- บันทึกจุดต่างตามรายงานผู้ใช้ว่าแต่ละบันทึกเชื่อมเอกสารอ้างอิงเฉพาะรายการใน [[Agentic/system-development-approach|System Development Approach]] และอัปเดต [[qa/innovation-award-preparation|Innovation Award Preparation]]
- คงข้อจำกัดว่าเป็นคำรายงานรุ่นสาธิต ไม่ใช่หลักฐานความใหม่เป็นรายแรก; ส่งข้อ 15 เรื่องข้อมูลต้นทุน ยังรอคำตอบ

## 2026-10-27 | query | innovation interview answers 10 to 12
- บันทึกข้อจำกัดเดิมว่าต้องค้นและเปิดเทียบหลายแฟ้มหรือหลายไฟล์ และความสามารถรุ่นสาธิตที่เปิดตรงถึงหน้า/หัวข้ออ้างอิงได้ตามรายงานผู้ใช้ โดยยังไม่ได้ตรวจยืนยันหรือมีผลใช้งานเองจากคนนอกทีม
- เพิ่มร่างหลักการและเหตุผลใน [[qa/innovation-award-preparation|Innovation Award Preparation]] และบันทึกข้อสรุปใน [[Agentic/system-development-approach|System Development Approach]]
- เลือกเวลาค้นถึงแหล่งอ้างอิงที่ถูกต้องเทียบกับวิธีเดิมเป็นตัวชี้วัดหลักด้านเอกสาร ยังไม่มีค่าเป้าหมายหรือผลวัด; ส่งข้อ 13 เรื่องทางเลือกที่เคยเปรียบเทียบ ยังรอคำตอบ

## 2026-10-27 | query | innovation interview answer 9
- บันทึกว่าวิธีเดิมใช้แฟ้มหรือไฟล์ที่มีการระบุแหล่งอ้างอิงอยู่แล้วใน [[Agentic/system-development-approach|System Development Approach]] และปรับ [[qa/innovation-award-preparation|Innovation Award Preparation]]
- ระบุว่าการนำเสนอห้ามอ้างว่าวิธีเดิมไม่มีแหล่งอ้างอิง และยังต้องยืนยันข้อจำกัดกับคุณค่าที่ระบบเพิ่มขึ้น
- ส่งข้อ 10 เรื่องข้อจำกัดจริงของการตรวจจากแฟ้มหรือไฟล์เดิม; ยังรอคำตอบ

## 2026-10-27 | query | innovation interview answer 8
- บันทึกการเลือก “ตรวจย้อนกลับถึงแหล่งข้อมูลและเอกสารอ้างอิงได้ชัดเจน” เป็นผลลัพธ์หลักที่ต้องการของกลุ่มผู้ตรวจสอบหลักฐาน
- เพิ่มวัตถุประสงค์ร่างใน [[Agentic/system-development-approach|System Development Approach]] และปรับ [[qa/innovation-award-preparation|Innovation Award Preparation]] โดยยังไม่เติมค่าเป้าหมายหรือกล่าวอ้างผลสำเร็จ
- ส่งข้อ 9 เรื่องวิธีเดิมที่ผู้ตรวจใช้ตามหาแหล่งข้อมูลและเอกสารอ้างอิง; ยังรอคำตอบ

## 2026-10-27 | query | innovation interview answers 6 and 7
- บันทึกว่าเกณฑ์ 5 ด้านมาจากคำชี้แจงของหน่วย/ผู้จัด ยังไม่มีประกาศหรือแบบคะแนนฉบับเต็ม
- บันทึกการเลือกนายทหารหรือเจ้าหน้าที่ผู้ตรวจสอบหลักฐานเป็นกลุ่มเป้าหมายหลักใน [[qa/innovation-award-preparation|Innovation Award Preparation]] และ [[Agentic/system-development-approach|System Development Approach]]
- การตรวจเรื่องเล่าย้ำให้แยกกลุ่มเป้าหมายจากผู้ใช้จริง และแยกบทบาทผู้จัดทำเอกสารกับผู้บังคับบัญชาที่รับรายงาน; ส่งข้อ 8 เรื่องผลลัพธ์หลัก ยังรอคำตอบ

## 2026-10-27 | query | innovation interview answers 4 and 5
- บันทึกสถานะตามคำตอบข้อ 4 ว่าเคยสาธิตให้ดู แต่ผู้ชมนอกทีมยังไม่ได้ใช้ระบบด้วยตนเอง; ไม่กล่าวอ้างการใช้งานจริงหรือการยอมรับจากผู้ใช้
- บันทึกคำตอบข้อ 5 ว่าเหลือเวลาก่อนส่งผลงานหรือนำเสนอมากกว่า 30 วัน โดยยังไม่กำหนดวันที่แทนผู้ใช้
- อัปเดต [[Agentic/system-development-approach|System Development Approach]] และ [[qa/innovation-award-preparation|Innovation Award Preparation]]; ส่งข้อ 6 เรื่องที่มาเกณฑ์ ชื่อเวที และน้ำหนักคะแนน ยังรอคำตอบ

## 2026-10-27 | query | innovation interview answer 3
- บันทึกคำตอบ “2 3” ใน [[qa/innovation-award-preparation|Innovation Award Preparation]] และ [[Agentic/system-development-approach|System Development Approach]] ว่าผู้ใช้รายงานทั้งประสบการณ์ตนเองและปัญหาซ้ำของเจ้าหน้าที่ผู้จัดทำข้อมูล
- การตรวจหลักฐานย้ำว่ายังไม่ใช่คำยืนยันอิสระสองกลุ่มหรือคำรับรองจากผู้บังคับบัญชา เพราะยังไม่ได้รับตัวอย่างหรือคำยืนยันต้นฉบับ
- ส่งข้อ 4 เรื่องการใช้งานด้วยตนเองของคนนอกทีมพัฒนา; ยังรอคำตอบ

## 2026-10-27 | query | innovation interview answer 2
- บันทึกคำตอบข้อ 2 ใน [[qa/innovation-award-preparation|Innovation Award Preparation]] และ [[Agentic/system-development-approach|System Development Approach]] เป็นข้อกังวลที่ผู้ใช้รายงานเรื่องที่มา/ความถูกต้องของข้อมูลและการเข้าใจภาพรวม
- การตรวจหลักฐานย้ำว่าการย้อนถึงแหล่งข้อมูลไม่ใช่การรับรองความถูกต้องของผลทั้งหมด และยังไม่ควรสรุปว่าวิธีเดิมใช้ข้อมูลผิด
- ส่งข้อ 3 เพื่อแยกแหล่งยืนยันปัญหาระหว่างผู้ตรวจงาน เจ้าหน้าที่ ประสบการณ์ตนเอง และการคาดการณ์; ยังรอคำตอบ

## 2026-10-27 | query | innovation interview answer 1
- บันทึกคำตอบข้อ 1 เรื่องความแม่นยำ ความเร็ว และความยากในการตรวจหลักฐานโดยผู้บังคับบัญชาใน [[qa/innovation-award-preparation|Innovation Award Preparation]] และ [[Agentic/system-development-approach|System Development Approach]]
- ระบุสถานะเป็นมุมมองผู้ใช้ที่ยังไม่มีผลประเมินประกอบ ไม่แปลงเป็นข้อกล่าวอ้างผลสำเร็จ
- ส่งข้อ 2 เพื่อระบุอุปสรรคตรวจเอกสารและเหตุการณ์จริง; ยังรอคำตอบ

## 2026-10-27 | query | innovation award preparation and evidence review
- สร้าง [[qa/innovation-award-preparation|Innovation Award Preparation]] บันทึกโจทย์ผู้ใช้ เกณฑ์ 5 ด้าน ผลตรวจหลักฐาน ขอบเขตผู้รับประโยชน์ที่ยังต้องยืนยัน และโครงเนื้อหานำเสนอ
- ตรวจหลักฐานและเรื่องเล่านำเสนอแบบ read-only ภายใน TC; ผลตรวจยังไม่พบชุดประเมินผู้ใช้ ต้นทุนรวม หรือเกณฑ์ประกวดฉบับจริงในชุดที่ตรวจ
- เริ่ม grill-me ทีละข้อ; คำถามแรกเรื่องปัญหาหลักยังรอคำตอบ ไม่ยืนยันผลสำเร็จหรือเติมตัวเลขแทนผู้ใช้
- เพิ่มลิงก์ใน index; ไม่เปลี่ยนโค้ดระบบหรือ TC/raw

## 2026-08-17 | architecture | end-user terminology
- กำหนดคำแสดงผลสำหรับสื่อ End User: `DF` = `มุมทิศ`, `QE` = `มุมยิง`, และ `MET Message` = `ข่าวสภาพอากาศ`
- ปรับนิยาม Gunline Interface ให้ใช้ `มุมทิศ (DF) / มุมยิง (QE)` และกำหนดให้แสดงคำไทยเป็นหลักหลังอธิบายตัวย่อครั้งแรก

## 2026-08-16 | architecture | presentation terminology
- กำหนดคำศัพท์มาตรฐานสำหรับแผนภาพและเอกสาร Architecture: `Gunline` = `ส่วนยิง`, `MET Message` = `ข่าวสภาพอากาศ`, และ `MET Record` = `การบันทึกข่าวสภาพอากาศ`
- เพิ่มนิยาม `Gunline Interface`, `Gunline Command`, `Gunline Status` และ `Meteorological Correction` ใน Session note เพื่อให้ใช้คำไทยสอดคล้องกัน
- กำหนดให้เอกสาร Architecture ใช้คำว่า `ส่วนยิง` แทน `แนวปืน`

## 2026-08-03 | repository | initial GitHub publication prep
- เพิ่ม `.gitignore` สำหรับ environment secrets, dependencies, build output, local tool state, runtime databases และ OS metadata
- เพิ่ม `backend/.env.example` พร้อมค่าพัฒนาแบบปลอดภัย โดยไม่เผยแพร่ `backend/.env`
- ตรวจ frontend production build, JavaScript syntax ฝั่ง backend และ Prisma schema ผ่าน

## 2026-07-29 | ui/xo | target and charge selector
- เพิ่มปุ่มเต็มความกว้าง `เป้าหมาย | ส่วนบรรจุ` ใน XO sticky footer เหนือปุ่ม `HIP SHOOT` และ `M17`
- เพิ่ม modal เลือกเป้าหมายจาก CFF ทุก record ใน mapped Scenario รวมรายการที่ยังไม่มี Fire Order/Gunline command และเลือกส่วนบรรจุจาก Firing Table/command ที่มีอยู่
- การเลือก CFF สลับ mission ที่ XO กำลังดูและ bind command อัตโนมัติเมื่อมี command ตรง Gun#/FP; ถ้ายังไม่มีจะแสดง `รอคำสั่งยิง`; M17 อ่าน projection จาก selected CFF mission โดยตรง
- ส่วนบรรจุส่งเป็น transient `primaryCharge` ให้ Hip Shoot/Safety เท่านั้น ไม่ persist กลับ Fire Order หรือ mission และไม่ override M17 backend projection
- รองรับ mobile safe area, ชดเชยพื้นที่ footer, touch target อย่างน้อย 44px; ตรวจ frontend production build ผ่าน โดยเหลือ Vite warning เดิมเรื่อง chunk มากกว่า 500 kB
- ตรวจฐานข้อมูล mapping ของ `xo1`: พบ CFF 5 รายการ (`CFF #1–#5`) และ Gunline commands 16 รายการใน mapped Scenario/Firing Unit

## 2026-07-29 | auth/xo | create XO operational account
- สร้างบัญชี role `XO`: username `xo1`, display name `XO ร้อย.ป.472`
- ผูกบัญชีกับ Scenario `ร้อย.ป.472` และ Firing Unit `Bravo / ร้อย.ป.472`; mapping active
- ตรวจ password hash ด้วย bcrypt สำเร็จ

## 2026-07-29 | ui/xo | XO command surface with Hip Shoot and M17
- เพิ่ม role `XO`, `xo_user_mappings`, migration และ Admin `XO Users` สำหรับ map ผู้ใช้ต่อ Scenario + Firing Unit
- เพิ่ม route `/xo` แสดง Gunline command surface, สลับ Gun# ของหน่วย, ดูสถานะ/Record rows โดยไม่ให้ XO กด READY/FIRE แทนเครื่องปืน
- เพิ่ม mode `HIP SHOOT` ที่ reuse canonical FP/Safety flow และ `M17` แบบ read-only จาก backend projection
- จำกัด XO writes ตาม mapped Scenario + Firing Unit; อัปเดต Hip Shoot/M17/Safety standing rules และ Safety changelog
- ใช้ migration สำเร็จ; ตรวจ Prisma validate/generate, frontend production build, XO API smoke test 12 commands ครบ Gun 1–4 และ M17 projection

## 2026-07-29 | auth | concurrent sessions
- เปลี่ยน `AUTH_REPLACE_SESSIONS_ON_LOGIN=false` เพื่อให้ user เดียว Login พร้อมกันหลายเครื่อง/หลาย Browser ได้
- เปลี่ยน default session policy ให้ยกเลิก session เก่าเฉพาะเมื่อกำหนด flag เป็น `true` อย่างชัดเจน

## 2026-07-29 | frontend/ngrok | API warning bypass header
- เพิ่ม `ngrok-skip-browser-warning: true` ใน Axios API client สำหรับทุก request ที่ Frontend ส่ง
- Header ครอบคลุม API หลัง Frontend โหลดแล้ว; หน้าเตือน Ngrok Free ของ top-level browser navigation ยังต้องกด `Visit Site` หรือใช้แผน paid
- เพิ่ม `woodcock-golden-wrongly.ngrok-free.app` ใน Vite `server.allowedHosts` เพื่อให้ dev server รับ Host จาก Ngrok โดยไม่เปิด wildcard
- เพิ่ม dev flag `CORS_ALLOW_NGROK=true` ให้ Backend รับเฉพาะ HTTPS origin ใต้ `.ngrok-free.app` และปรับ Vite `allowedHosts` เป็น suffix เดียวกัน เพื่อรองรับ URL tunnel ที่เปลี่ยน

## 2026-07-11 | safety | manual GTL/AOL source and Safety Box verdict
- เพิ่ม Safety AOL/GTL source แบบ `AUTO` / `MANUAL` ต่อ Firing Point โดยเก็บใน `gtlModeByPoint` และ `manualGtlAolByPoint`
- Manual AOL เป็นแกน GTL จริงสำหรับ regenerate Safety Box; AUTO ยังใช้ FP → Safety Center ปัดเต็ม 100
- เพิ่ม Safety-T verdict states: `SAFE`, `UNSAFE`, `VERIFYING`, `INVALID GTL`, และ `NO SAFETY BOX`

## 2026-07-10 | fix/tpq36 | fire type toggle single-line
- ขยาย segmented toggle ช่อง `ประเภท` ใน Modal `AN/TPQ-36 ADJUST FIRE — บันทึกผลการยิง` ให้ label ทั้ง 4 ค่าอยู่บรรทัดเดียว
- ปรับ desktop type column และ mobile Block 2 upper line ให้ช่อง `ประเภท` มีพื้นที่มากขึ้นโดยไม่เปลี่ยน payload/backend
- ตรวจผ่าน `cd frontend && npm run build`; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-07-03 | fix/tpq36 | AA1023 frontend method recognition
- เพิ่ม shared frontend resolver สำหรับ Adjust Fire method ให้ `ScenarioPage`, `HubSurface`, และ `useMissionComputation` ใช้กฎเดียวกัน
- Resolver อ่าน active pair Fire Order, active pair setup, mission setup list, mission `fireOrder`, mission `computedData`, และ `cff.adjustFireMethod`; รองรับ alias `AN/TPQ-36`, `AN_TPQ_36`, `AN-TPQ-36`, `antpq`, `tpq36`
- AA1023 ที่ persist `an-tpq-36` แล้วต้องเปิด Modal `AN/TPQ-36 ADJUST FIRE — บันทึกผลการยิง` ไม่ตกกลับ legacy/M17 modal

## 2026-07-03 | fix/cff | Transmission 1 desktop row mobile stack
- ปรับ `CALL FOR FIRE` Transmission 1 ให้ desktop/window browser คง 5 field ในบรรทัดเดียวสำหรับ `ADJUST FIRE`
- แก้ mobile browser ให้ stack เป็น 1 field ต่อ 1 row เฉพาะ breakpoint `max-width: 640px` และถอด rule เดิมที่ stack ตั้งแต่ `860/1024px`
- ตรวจผ่าน `cd frontend && npm run build`; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-07-03 | ui/tpq36 | mobile record modal tighter blocks
- ปรับ Mobile Browser ของ Modal `AN/TPQ-36 ADJUST FIRE — บันทึกผลการยิง` ให้กระชับใน 2 block: `Block 1 Record` และ `Block 2 Input`
- `Block 2 Input` ใช้ upper line `ประเภท` + stepper-only `จำนวนนัด`, lower line เป็น numeric input `E/N`, upper footer `แก้ไข / บันทึก / ยกเลิก`, และ footer ปุ่มเต็มกว้าง `บันทึกผลการยิง`
- คง desktop table, backend projection/save payload, `MissionRound`, และ Chart Preview TPQ behavior เดิม

## 2026-07-03 | ui/tpq36 | coordinate-only record input
- ปรับ Modal `AN/TPQ-36 ADJUST FIRE — บันทึกผลการยิง` ให้ column พิกัดแสดง/กรอกเฉพาะ `E | N` และเอา `ALT` ออกจาก UI ทั้ง desktop/mobile
- คง backend projection/save payload เดิมเพื่อให้ Chart Preview และ round persistence ไม่เสีย พร้อม preserve `burstAltitude` เดิมถ้ามี
- อัปเดต `antpq36adjustfiringmode.md`, mirror, และ `CFF.md`
- ตรวจผ่าน `cd frontend && npm run build`; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-07-03 | content | responsive web display-surface rule
- เพิ่ม [[Agentic/responsive-web|Responsive Web Rule — Display Surface Lock]] เป็น rule กลางสำหรับถาม/ล็อกว่า UI/display จะแสดงผลที่ route/page/modal/panel ไหน และแยก Desktop/Mobile/Tablet ก่อนออกแบบหรือแก้ frontend
- เพิ่ม standing-rule trigger ใน `TC/wiki/Agentic/schema.md`, `AGENTS.md`, และ `CLAUDE.md` สำหรับ responsive browser, desktop-mobile layout, modal/table overflow, และ user-visible API output
- อัปเดต [[index|index.md]] และ `responsive/README.md`; ไม่แตะ `frontend/` หรือ `backend/`

## 2026-07-03 | fix/cff | mobile transmission 1 stack
- แก้ `CALL FOR FIRE` Transmission 1 บน mobile browser ให้แตกเป็น 1 field ต่อ 1 row จริง โดยย้าย column count ออกจาก JSX utility class ไปให้ CSS responsive คุม
- เพิ่ม rule สำหรับหน้าจอไม่เกิน 1024px และ touch device เพื่อไม่ให้ `grid-cols-5/grid-cols-4` ทำให้ mobile ยังอยู่บรรทัดเดียว
- ตรวจผ่าน `cd frontend && npm run build`; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-07-03 | ui/tpq36 | mobile compact record modal
- ปรับ Mobile Browser ของ Modal `AN/TPQ-36 ADJUST FIRE — บันทึกผลการยิง` เป็น 2 block: `Block 1 Record` และ `Block 2 Input`
- ซ่อน desktop table บน mobile; เพิ่ม record list compact, input upper/lower line, action footer, และปุ่ม `บันทึกผลการยิง` เต็มกว้าง
- ตรวจผ่าน `cd frontend && npm run build`; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-07-03 | ui/cff | transmission 1 single-row fields
- ปรับ `CALL FOR FIRE` Transmission 1 ให้ `ปลายทาง / FDC`, `DE / Observer`, `Warning Order`, `ประเภทการปรับการยิง`, และ `หน่วยยิง` อยู่บรรทัดเดียวกันใน `ADJUST FIRE`
- เปลี่ยน `ประเภทการปรับการยิง` เป็น column แยก ไม่ span รวมกับ `Warning Order`; mobile ยัง stack 1 column
- ตรวจผ่าน `cd frontend && npm run build`; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-07-02 | ui/tpq36 | stable record table shots count
- ปรับ TPQ record table เป็น `นัด | ประเภท | พิกัดตำบลระเบิด | นัดที่จะยิง | ปุ่มจัดการ`
- เพิ่ม `นัดที่จะยิง` จาก `shotsCount/ammo.count`, ให้ `จบภารกิจ` เป็นช่องว่างและ count `0`
- ปรับ TPQ record แรกให้เริ่มที่ `นัด = 2` และลด flicker จาก preview recalculation ระหว่างแก้ไข
- ตรวจผ่าน `node --check backend/src/services/tpq36AdjustFiring.js` และ `cd frontend && npm run build`; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-07-02 | ui/cff | warning order adjust method inline
- ปรับ `CALL FOR FIRE` เฉพาะ `ADJUST FIRE` ให้ DDL `ประเภทการปรับการยิง` แสดงข้าง `Warning Order` ใน Transmission 1
- เพิ่ม responsive layout สำหรับ window browser และ mobile browser โดย mobile stack เป็น 1 column เพื่อไม่ให้ล้นจอ
- คง `cff.adjustFireMethod`, option, preview/confirm และ Primary Computation seed behavior เดิม
- ตรวจผ่าน `cd frontend && npm run build`; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-07-02 | ui/tpq36 | record display single-line row
- ปรับ saved record display ใน Modal `AN/TPQ-36 ADJUST FIRE — บันทึกผลการยิง` เป็น flat single-line table row
- ปรับปุ่มใน cell `Action` ให้เรียงเป็น row เดียวแบบ `inline-flex nowrap`
- ตรวจผ่าน `cd frontend && npm run build`; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-07-01 | ui/tpq36 | compact record modal table
- ตัด summary block `CFF TGT / FP / GTL / RG` และ helper text ออกจาก Modal `AN/TPQ-36 ADJUST FIRE — บันทึกผลการยิง`
- ปรับ table TPQ เหลือ `นัด | TYPE | พิกัดตำบลระเบิด | Action`, รวม `ALT` ใน cell พิกัด และจัดทุกองค์ประกอบกลาง cell
- เพิ่ม action `แก้ไข / บันทึก / ลบ`; saved TPQ row เปิดแก้ไขและบันทึกทับผ่าน endpoint round update เดิม
- อัปเดต `CFF.md`, `antpq36adjustfiringmode.md`, และ mirror
- ตรวจผ่าน `cd frontend && npm run build`; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-07-01 | fix/firing-sheet | shifted saved body repair
- เพิ่ม repair normalization สำหรับ saved `FiringSheet.cellValues` ที่เคยถูก footer-marker bug shift ค่า body ไป `+1`
- Repair จำกัดเฉพาะ source `Cell 122` ถึง `Cell 352` ให้กลับหนึ่งช่อง เพื่อคืน `Cell 121` และ record cells เช่น `Cell 159`; ไม่แตะ footer `Cell 353+`
- อัปเดต `firingsheet.md` และ [[Agentic/firing-sheet|Firing Sheet]]

## 2026-07-01 | ui/tpq36 | fire type controls in record modal
- ปรับ Modal `AN/TPQ-36 ADJUST FIRE — บันทึกผลการยิง` ให้ TYPE เป็นปุ่ม segmented `ปรับการยิง / ยิงหาผล / ยิงซ้ำ / จบภารกิจ`
- `ยิงหาผล` ใช้พิกัดตำบลระเบิด `E/N/ALT` เพื่อคำนวณและ plot เหมือน `ปรับการยิง`; `ยิงซ้ำ`/`จบภารกิจ` ยังเป็น lifecycle row ไม่ plot burst
- การ save `จบภารกิจ` จาก row set mission status เป็น `END_OF_MISSION`; อัปเดต `CFF.md`, `antpq36adjustfiringmode.md`, และ mirror
- ตรวจผ่าน `cd frontend && npm run build`; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-07-01 | ui/cff | adjust-fire method DDL
- เปลี่ยน `ประเภทการปรับการยิง` ใน `CALL FOR FIRE` เฉพาะ `ADJUST FIRE` จาก segmented toggle เป็น DDL `<select>`
- คง field เดิม `cff.adjustFireMethod`, option ชุดเดิม, preview/confirm, และ Primary Computation seed behavior
- อัปเดต `CFF.md`; ตรวจผ่าน `cd frontend && npm run build`; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-07-01 | feature/adjust-fire | AN/TPQ-36 burst-grid workflow
- เพิ่ม `AN/TPQ-36` ใน `PRIMARY COMPUTATION` adjust-fire method และ persist เป็น `adjustFireMethod = "an-tpq-36"` โดยไม่ใช้ M17 direct CHT rule และไม่แสดง `Lazy Z`
- เพิ่ม backend projection `tpq36-adjust-firing` สำหรับ reverse correction จาก burst grid กลับเข้า target ด้วย GTL และ persist ผ่าน `MissionRound.corrections.adjustSource = "AN_TPQ_36"`
- เพิ่ม TPQ modal `บันทึกผลการยิง` สำหรับกรอกพิกัดตำบลระเบิด `E/N/ALT`, preview correction, save row, delete row, และ EOM canonical
- เพิ่ม Chart Preview overlay สำหรับ TPQ burst point และ relation line target → burst
- สร้าง `antpq36adjustfiringmode.md` และ mirror `TC/wiki/Agentic/antpq36adjustfiringmode.md`; อัปเดต Fire Mission Processing docs/index
- เพิ่ม AN/TPQ-36 เข้า standing-rule trigger ใน `TC/wiki/Agentic/schema.md`, `AGENTS.md`, และ `CLAUDE.md`
- ตรวจผ่าน `node --check backend/src/services/tpq36AdjustFiring.js`, `node --check backend/src/routes/missions.js`, และ `cd frontend && npm run build`; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-07-01 | ui/cff | adjust-fire method seed from CFF
- เพิ่ม DDL `ประเภทการปรับการยิง` ใน `CALL FOR FIRE` สำหรับ `ADJUST FIRE` และบันทึกค่าเป็น `cff.adjustFireMethod`
- ค่า CFF ใช้ seed `PRIMARY COMPUTATION` ของ Active FP ก่อนมี setup/fire order เท่านั้น; setup และ issued snapshot ยังเป็น source-of-truth หลัง FDO เลือกหรือออก Fire Order
- อัปเดต `FireMissionProcessing.md`, `TC/wiki/Agentic/fire-mission-processing.md`, และ `CFF.md`
- ตรวจผ่าน `cd frontend && npm run build`; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-07-01 | fix/runtime | Vite WS proxy EPIPE noise
- ปรับ `frontend/vite.config.js` ให้ custom Vite logger suppress benign `ws proxy socket error` สำหรับ `EPIPE` / `ECONNRESET` / `ECONNABORTED`
- ขยาย uncaught socket reset guard ให้ครอบคลุมทั้ง read/write socket reset เพื่อไม่ให้ dev server แสดง stack trace จากการปิด WebSocket ระหว่าง reconnect/refresh
- ตรวจผ่าน `node --check frontend/vite.config.js` และ `cd frontend && npm run build`

## 2026-07-01 | fix/auth | replace stale sessions on login
- ปรับ `/api/auth/login` ให้ revoke active session เก่าของ username เดียวกันก่อนออก token ใหม่ โดยควบคุมด้วย `AUTH_REPLACE_SESSIONS_ON_LOGIN`
- ลดอาการเครื่องหนึ่ง logout แล้วอีกเครื่องยังติด token/session เก่า; multi-user ยังรองรับผ่านคนละ user account และ Gun/Observer mapping เดิม
- เคลียร์ active stale session ใน local DB หลังตรวจพบ session ค้าง

## 2026-07-01 | fix/runtime | LAN CORS origin
- ปรับ backend CORS ให้รองรับ frontend ที่เปิดผ่าน LAN เช่น `http://192.168.1.4:5173` โดยเพิ่ม `CORS_ALLOW_PRIVATE_NETWORK` และ `CORS_PRIVATE_NETWORK_PORTS`
- ใช้ CORS origin guard เดียวกันกับ Socket.IO handshake เพื่อให้ HTTP login และ realtime connection ทำงานจากเครื่อง client ในวง LAN เดียวกัน
- origin ที่ไม่อนุญาตจะตอบ `403` แทนการตกเป็น `500 Internal server error` ใน error middleware

## 2026-07-01 | ui/gunline | adjust fire multi-shot status
- ปรับหน้า `/gunline` ให้การเลือก record ในภารกิจ `ADJUST FIRE` เปลี่ยนเฉพาะ header นัดและ DF/QE โดย detail block หลักยังคง `หน่วยยิง`, `จำนวน`, `กส.`, `งวดงาน`, `บจ.`, `ชนวน`, `ว.`, `ว.แล่น`
- เพิ่ม `recordFireType` และ per-shot `shotStatuses` ใน `GunlineCommand.commandData` เพื่อให้ READY/HOLD/FIRE แยกราย shot โดยไม่เพิ่ม migration
- กำหนด record `ยิงหาผล` ให้ DF/QE เป็นสีเขียวและ FIRE ได้หลัง READY สำหรับทุก gun ที่ได้รับ command ส่วน adjust shot ปกติยังใช้ Adjusting Element guard เดิม
- อัปเดต [[Agentic/gunapp|Gun App — Phase 2A]]

## 2026-07-01 | backend/frontend | production multi-user stability
- เพิ่ม shared Prisma client, global async error handling, controlled `EADDRINUSE` startup error, graceful shutdown, และ Redis-backed Socket.IO adapter สำหรับ scale-out (`REDIS_URL`; production ต้องมี Redis เว้นแต่ตั้ง `ALLOW_SINGLE_INSTANCE=true`)
- เพิ่ม `AuthSession` และ `AuditLog` พร้อม JWT `sid`, session validation/revoke/logout APIs, session-aware socket auth, scenario access guard ตอน `join:scenario`, และ generic `entity:changed` / `sync:required` broadcast หลัง mutation สำเร็จ
- ปรับ frontend ให้ API/socket URL config ผ่าน env, socket เป็น per-token พร้อม cleanup/reconnect/rejoin, presence list, และสถานะ ONLINE/SYNC/OFFLINE โดยคง Last Write Wins และ domain guard เดิม
- เพิ่ม Redis service ใน `docker-compose.yml`; ตรวจผ่าน `npx prisma validate`, backend `node --check`, `npm run build`, migration deploy, auth/session smoke test, และ controlled `EADDRINUSE` test

## 2026-07-01 | ui/observer | record row filled correction values
- ปรับแถว `Record` ใน modal `บันทึกผลการยิง` ของ `/observer` ให้แสดง filled correction value พร้อมตัวเลขจริง เช่น `ซ้าย 20`, `เพิ่ม 100`, และ `สูงขึ้น 10`
- คง row-click-to-edit, footer sticky `บันทึกผลการยิง`/`ลบ`/`END OF MISSION`, `MissionRound` payload, backend route, schema, และ Observer permission guard เดิม
- อัปเดต `responsive/obs.md`, `FireMissionProcessing.md`, และ mirror [[Agentic/fire-mission-processing|Fire Mission Processing]]

## 2026-07-01 | fix/firing-sheet | legacy normalization guard
- แยก Firing Sheet legacy normalization ให้ global pre-Cell-119 shift ใช้เฉพาะ marker ต้น sheet/record (`120`, `143`, `147`) ไม่ใช้ footer marker
- จำกัด temporary footer layout normalization ให้ shift เฉพาะ footer keys ตั้งแต่ `Cell 354` เพื่อไม่ให้ค่า current-layout เช่น `Cell 121` เลื่อนไป `Cell 122` หรือ record value เช่น `Cell 159` เลื่อนไป `Cell 160`
- อัปเดต `firingsheet.md` และ [[Agentic/firing-sheet|Firing Sheet]] ให้บันทึก guard นี้เป็น rule

## 2026-07-01 | ui/observer | vertical record rows locked footer
- ปรับ modal `บันทึกผลการยิง` ของ `/observer` ให้แบ่ง `Record` และ `Input` ชัดเจน โดย Record rows เรียงลงแนวตั้ง นัดแรกอยู่บนสุด และแตะ row เพื่อโหลดข้อมูลเข้า Input
- ถอด action ในแต่ละ record row ออก; footer sticky ของ modal มี `บันทึกผลการยิง`, `ลบ`, และ `END OF MISSION` โดย `ลบ` ทำงานกับ selected record เท่านั้น
- Record row แสดง `<นัดที่> <กส./ชนวน> <จำนวนนัดวงกลม> <ซ้าย/ขวา/ไม่แก้> <เพิ่ม/ลด> <สูงขึ้น/ต่ำลง>` และ reuse `formatFuzeLabel()`/`formatCircledNumber()` โดยไม่เปลี่ยน backend, schema, route, หรือ permission guard

## 2026-07-01 | ui/gunline | logout confirmation modal
- ปรับปุ่ม `ออก` ของหน้า `/gunline` ให้เปิด modal ยืนยันก่อน logout จริง เพื่อกันการแตะพลาดบนโทรศัพท์
- ใช้ modal กลางจอพร้อม black shade และปุ่ม `ยกเลิก` / `ออกจากระบบ` โดยไม่เปลี่ยน backend, auth flow, READY/HOLD/FIRE หรือ command status flow
- อัปเดต [[Agentic/gunapp|Gun App — Phase 2A]]

## 2026-07-01 | ui/observer | single-line correction record remap
- ปรับ modal `บันทึกผลการยิง` ของ `/observer` ให้ saved record แต่ละ row เป็น single-line `ผลการแก้` พร้อม label/value สีตัด และ action เฉพาะ `แก้ไข`/`ลบ`
- Remap editor เป็น `ผลการแก้ นัดที่` แบบ read-only computed range เช่น `2 - 3 - 4`, `ประเภทการยิง` toggle, `นัด` stepper, `กส./ชนวน`, และ numeric correction controls `แก้ทางทิศ/ทางระยะ/สกต.`
- คง `MissionRound` payload, backend route, schema, และ Observer permission guard เดิม; อัปเดต `responsive/obs.md`, `FireMissionProcessing.md`, และ mirror

## 2026-06-30 | ui/observer | correction-only record modal
- ปรับ modal `บันทึกผลการยิง` ของ `/observer` ให้เป็น `ผลการแก้` only โดยเรียง input เป็น `นัดที่`, `ประเภท/กส./ชนวน/นัด`, `แก้ทางทิศ/แก้ทางระยะ`, และ `แก้ตำบลกระสุน`
- คง `MissionRound` payload เดิมสำหรับ `corrections.*` และ `ammo.*`; ไม่เปลี่ยน backend, API, schema, หรือ Observer permission guard
- ปรับ saved rounds ใน modal ให้เป็น compact divider list สำหรับเลือกแก้/ลบ record เดิม และ non-own `ADJUST FIRE` ยังเปิดดู read-only ไม่มี mutation controls
- อัปเดต `responsive/obs.md`, `FireMissionProcessing.md`, และ `TC/wiki/Agentic/fire-mission-processing.md`

## 2026-06-30 | ui/observer | observer-record ownership
- เปลี่ยนนิยาม `own CFF` ของ `/observer` จาก `createdById` เป็น CFF ที่มี `cff.observerId` หรือ legacy `cff.observer.id` ตรงกับ `ObserverUserMapping.observerId`
- ปรับ backend Observer guard ให้ edit CFF, add/update/delete rounds, และ EOM ได้เฉพาะ CFF ที่ observer record match; direct API ที่ไม่ match ได้ `403`
- ปรับ `/observer` summary ให้ `WARNING ORDER` ใช้สีเต็ม grid block, `Target Location Method` แสดง filled value อย่างเดียว, และ `ADJUST FIRE` เปิด modal `บันทึกผลการยิง` ได้ โดย non-own เป็น read-only
- อัปเดต `responsive/obs.md` เพื่อบันทึก behavior ใหม่ของ ownership, record modal, และ summary grid

## 2026-06-30 | ui/observer | target number inline warning order row
- ปรับ `/observer` summary Line 0 ให้แสดง `Target Number : <target>` อยู่ในบรรทัดเดียวกัน พร้อม status badge ใน row เดียว
- ย้าย `WARNING ORDER` ออกจาก row `TO/FROM` มาเป็น full-width row แยกถัดลงมา โดยคงสีตัดเด่นและ wrap ข้อความยาวได้
- อัปเดต `responsive/obs.md`; ไม่เปลี่ยน backend, API, permission, sidebar, footer หรือ modal flow

## 2026-06-30 | ui/hub | CFF list remains source inbox after fire order
- ปรับ Hub `CFF LIST` ให้คงทุก CFF request หลัง issue Fire Order เพื่อให้ FP อื่นเลือก CFF เดิมไปออก Fire Order ของตัวเองได้
- คง `TGT LIST` เป็นรายการ CFF targets ที่มี Fire Order ของ Active FP แล้วรวม manual target positions โดยอิง `MissionFiringPointSetup.controls.issuedFireOrder`
- อัปเดต `FireMissionProcessing.md`, `TC/wiki/Agentic/fire-mission-processing.md`, และ `CFF.md`
- ตรวจผ่าน `cd frontend && npm run build`; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-06-30 | ui/observer | remove access row
- เอาแถบ `Access` / `READ ONLY` ออกจาก `/observer` summary grid เพื่อให้ surface สั้นลงและไม่เพิ่มบรรทัดเกิน Line 0-6
- คง permission เดิมทั้งหมด: other CFF ยัง read-only ผ่าน disabled actions และ backend guard

## 2026-06-30 | ui/observer | centered summary grid blocks
- จัด `/observer` summary grid block ให้ label, value, status badge, warning order และ action อยู่กึ่งกลางของแต่ละ cell/row
- ปรับปุ่ม `บันทึกผลการยิง` ใน summary ให้จัดกลางภายใน final action row โดยไม่เปลี่ยน sidebar, footer, modal, API หรือ permission
- อัปเดต `responsive/obs.md` เพื่อบันทึก centered grid-cell behavior

## 2026-06-30 | ui/observer | summary grid block layout
- ปรับ `/observer` summary จาก row label/value สองคอลัมน์เป็น grid block ภายใน single surface เดียว โดยใช้ `SummaryGridLine` และ `SummaryGridCell`
- Line 1 แยกเป็น cell `TO`, `FROM`, `WARNING ORDER`; Line 3 แยก cell ตามวิธี `GRID/POLAR/SHIFT` และ `SHIFT` มี Line 3.1 สำหรับ `L/R`, `ADD/DROP`, `U/D`
- คง CFF sidebar, footer, modal, backend permission, API และ payload เดิม พร้อมอัปเดต `responsive/obs.md`

## 2026-06-30 | ui/observer | single surface CFF summary
- ปรับ `/observer` main summary ให้เป็น Single Surface จริง ไม่มี `Field` card grid หรือการ์ดย่อยซ้อนใน `TARGET & CFF SUMMARY`
- เรียง selected CFF ตาม Line 0-6: `Target Number`, `To/From/Warning Order`, `วิธีระบุที่ตั้งเป้าหมาย / Target Location Method`, องค์ประกอบ GRID/POLAR/SHIFT, `Target Description`, `Size`, `Fuze`
- ย่อ `บันทึกผลการยิง` modal ให้ responsive มากขึ้นด้วย record list/divider layout และ form ที่แตกเป็นหนึ่งคอลัมน์บนมือถือ โดยไม่เปลี่ยน backend, API, payload หรือ permission
- อัปเดต `responsive/obs.md` เพื่อบันทึก Single Surface contract และ record modal behavior

## 2026-06-30 | ui/observer | CFF-only observer sidebar
- ถอด `TGT LIST` toggle และ target-selection summary branch ออกจาก `/observer` responsive sidebar ให้เหลือ `CFF LIST` อย่างเดียว
- ปรับ `ObserverListPanel` ให้เลือกเฉพาะ CFF และอัปเดต `TARGET & CFF SUMMARY` จาก selected CFF โดยไม่เปลี่ยน backend, API, permission หรือ CFF payload
- อัปเดต `responsive/obs.md` ให้ระบุว่า Observer sidebar เป็น CFF-only และยังคง centered `Warning Order` กับ footer `CFF / แก้ไข / บันทึก` เดิม

## 2026-06-30 | ui/hub | CFF and TGT list fire-flow semantics
- สลับนิยาม Hub `CFF LIST` / `TGT LIST` ให้ `CFF LIST` เป็น pending Call For Fire queue ของ Active FP และ `TGT LIST` เป็น CFF targets ที่มี Fire Order ของ Active FP แล้วรวม manual target positions
- คง source-of-truth ที่ `MissionFiringPointSetup` คู่ `missionId + firingPointId` เพื่อให้ CFF เดียวกันยิงจากหลาย FP ได้โดยไม่ reuse Fire Order ผิด FP
- อัปเดต `FireMissionProcessing.md`, `TC/wiki/Agentic/fire-mission-processing.md`, และ `CFF.md`
- ตรวจผ่าน `cd frontend && npm run build`; Vite ยังมี warning เรื่อง chunk ใหญ่กว่า 500 kB

## 2026-06-30 | ui/gunline | mobile target list left sidebar
- ย้าย `TARGET LIST` ของหน้า `/gunline` ออกจาก body ไปเป็น left sidebar เปิดด้วยปุ่ม hamburger ซ้ายสุดของ Header
- Sidebar ใช้ Target List เดิมตาม FP filter มี black scrim และปิดทันทีเมื่อเลือก target โดยไม่เปลี่ยน backend, schema, READY/HOLD/FIRE, FP modal หรือ Record modal
- อัปเดต [[Agentic/gunapp|Gun App — Phase 2A]]

## 2026-06-30 | ui/observer | centered warning order and sidebar list
- ปรับ `Warning Order` modal ของ `/observer` ให้อยู่กึ่งกลางจอทั้ง mobile/desktop โดยไม่เปลี่ยน behavior ของ `CALL FOR FIRE`, edit, record หรือ logout modal
- เพิ่มปุ่ม 3 ขีดซ้ายของ Observer header และ left sidebar สำหรับ toggle `CFF LIST / TGT LIST`
- ย้ายรายการ `CFF LIST / TGT LIST` ออกจาก main content ไปอยู่ใน sidebar เป็น selector หลัก และให้ main content เริ่มที่ `TARGET & CFF SUMMARY`
- อัปเดต `responsive/obs.md` เพื่อบันทึก behavior ของ Observer sidebar และ centered Warning Order

## 2026-06-30 | ui/observer | responsive call for fire modal
- ปรับ `CALL FOR FIRE` modal ของ `/observer` ให้ใช้ sheet สูงขึ้นและ scroll ภายใน modal ได้ แทนการบีบด้วย `h-[78dvh]` และ `overflow-hidden`
- เพิ่ม scoped CSS ใต้ `observer-cff-sheet` ให้ Transmission 1/2/3, Grid/Polar/Shift, Target Description/Projectile/Fuze และ Suppression controls แตกเป็น mobile flow พร้อม touch target อย่างน้อย 44px
- อัปเดต `responsive/obs.md` เพื่อบันทึก behavior ของ Observer Call For Fire responsive modal โดยไม่เปลี่ยน backend, payload, permission หรือ CFFForm submit logic

## 2026-06-30 | ui/observer | responsive header footer behavior
- ปรับหน้า `/observer` ให้ header ใช้รูปแบบ Gunline: `<observer.callSign> <observer.shortName/name> <scenario.name>` และบรรทัด `ต. <พิกัด> ความสูง <altitude>`
- เอาการ์ด `Unit Detail` ออกจาก OBS responsive surface เพื่อให้ `CFF LIST / TGT LIST` เป็น content แรกใต้ header
- ลด footer เหลือ `CFF`, `แก้ไข`, `บันทึก` และจำกัด `บันทึก` ให้เปิด modal `บันทึกผลการยิง` เฉพาะ own `ADJUST FIRE`
- เพิ่มเอกสาร root `responsive/obs.md` และ link index `responsive/README.md` สำหรับบันทึก behavior ของ Observer responsive web

## 2026-06-30 | fix/frontend | vite socket proxy reset guard
- เพิ่ม Vite proxy สำหรับ `/socket.io` ไป backend `3001` พร้อม `ws: true` เพื่อให้ `socket.io-client` ไม่ชนกับ Vite dev server
- เพิ่ม proxy error handler และ dev-only uncaught reset guard สำหรับ `ECONNRESET`/socket reset เพื่อลดอาการ frontend process crash ระหว่าง backend restart หรือ network reset

## 2026-06-30 | ui/observer | mobile-first observer window
- ปรับหน้า `/observer` จาก Hub-style wrapper เป็น mobile-first/touch-first surface แยกเองแบบ Gunline โดยไม่เพิ่ม Bootstrap dependency
- เพิ่ม sticky header, Unit Detail read-only, segmented `CFF LIST` / `TGT LIST`, `TARGET & CFF SUMMARY`, และ fixed bottom action bar สำหรับ `CFF`, แก้ไข, บันทึกผลการยิง, `EOM`
- ใช้ `ScenarioProvider` เป็น data/socket layer เดิม แต่ไม่ render Classic/Hub controls; own CFF เท่านั้นที่เห็น action แก้ไข/record/EOM ส่วน CFF อื่นเป็น read-only
- เพิ่ม scoped CSS `observer-cff-sheet` ให้ CFF bottom sheet มี touch target อย่างน้อย 44px และยังใช้ FDC token/Chakra Petch เดิม
- ตรวจผ่าน `cd frontend && npm run build`, `cd backend && npx prisma validate`, และ `cd backend && node --check src/routes/observer.js src/routes/missions.js`

## 2026-06-30 | ui/gunline | selected record drives mobile DF QE
- ปรับ modal `บันทึกผลการยิง` ของหน้า `/gunline` ให้ record แสดงเป็น single line รูปแบบ `นัดที่ <n> <ชนิด> <จำนวน> DF <xxxx> QE <xxxx>`
- ปรับ Gunline payload ให้ `นัดที่ 2+` ใช้จำนวนจาก `MissionRound.ammo.count` ของ observer record โดย fallback เป็น worksheet count เฉพาะข้อมูลเก่า
- เมื่อเลือก record แล้ว การ์ด DF/QE หลักบนหน้า `/gunline` แสดงค่าของ record ที่เลือก โดยไม่เปลี่ยน READY/HOLD/FIRE workflow
- อัปเดต [[Agentic/gunapp|Gun App — Phase 2A]]

## 2026-06-30 | ops/observer | runtime migration and dev server restore
- ตรวจพบ `/observer` เชื่อมต่อไม่ได้เพราะ backend dev process ค้างโดยไม่มี child server และ migration `20260630000100_observer_user_mapping` ยังไม่ถูก apply กับ `fdc_db`
- รัน `npx prisma migrate deploy` สำเร็จ, restart backend ที่ `3001`, restart frontend ที่ `5173`, และตรวจ `/api/observer/admin/users` กับ `/observer` ได้ `200`

## 2026-06-30 | feature/observer | observer user window and permission split
- เพิ่ม role `OBSERVER` พร้อม `ObserverUserMapping` สำหรับผูก `userId -> scenarioId -> observerId -> active` และเพิ่ม `/api/observer/me` กับ Admin endpoints สำหรับสร้าง/แก้/ปิดใช้งาน Observer Users
- เพิ่ม backend guard ให้ Observer อ่านได้เฉพาะ scenario ที่ผูกไว้, ส่ง CFF ได้เฉพาะ observer record ของตัวเอง, และแก้ CFF/round/EOM ได้เฉพาะ CFF ที่ user นั้นสร้าง
- เพิ่มหน้า `/observer` แบบ Hub-style read-only workspace: Unit Detail เฉพาะ Observer tab, CFF LIST/TGT LIST ทุก record ใน scenario, TARGET & CFF SUMMARY, และ CFF form ที่ lock DE/Observer ตาม mapping
- เพิ่ม Admin tab `Observer Users` และ redirect login/route guard: `GUN -> /gunline`, `OBSERVER -> /observer`, role ปกติยังเข้า Hub/Classic ตามเดิม

## 2026-06-30 | fix/gunline | adjust fire record modal includes initial shot
- ปรับ Gunline command payload ให้ `recordRows` ของ `ADJUST FIRE` รวมคำสั่งยิงเริ่มแรกเป็น `นัดที่ 1` โดยอ่านจาก initial Firing Sheet cells เช่น `Cell 106` สำหรับ `DF`
- เลื่อน record row จากพื้นที่ `Cell 144 + stride 16` ให้เริ่มแสดงเป็น `นัดที่ 2, 3, ...` เพื่อให้ modal `บันทึกผลการยิง` เห็นทั้งนัดเริ่มแรกและนัดที่ปรับถัดไป
- อัปเดต [[Agentic/gunapp|Gun App — Phase 2A]]

## 2026-06-30 | ui/gunline | mobile adjust fire record button and shot number
- ย้ายปุ่ม `บันทึกผลการยิง` ของหน้า `/gunline` สำหรับ `ADJUST FIRE` ไปอยู่ใต้ detail card ใบสุดท้าย แทนตำแหน่งขวาบนของ panel
- ปรับ Record modal ให้เปิดกลางหน้าจอพร้อม black shade โดยไม่เปลี่ยน FP modal
- ปรับ header `ADJUST FIRE` ให้แสดงเลขนัดเสมอ เริ่มที่ `นัดที่ 1` และเปลี่ยนตาม `recordRows[].shotNumber` ที่เลือก
- อัปเดต [[Agentic/gunapp|Gun App — Phase 2A]]

## 2026-06-30 | ui/gunline | mobile target list and fire responsibility color
- ปรับหน้า `/gunline` ให้ Target List แสดงแต่ละ record เป็น single line `Target | DF | QE` และใช้ underline สำหรับ selected row
- ปรับการ์ด DF/QE ให้ใช้สีพื้นหลังตามหน้าที่ของปืน: เขียว = ตั้งหลักฐานและต้องยิง, เหลืองนีออน = ตั้งหลักฐานแต่ไม่ต้องยิง, ไม่มี target = พื้นเข้ม/กลาง
- เอา block ข้อความ `FIRE เฉพาะปืน ...` ออกจากหน้าหลักของ Mobile Web โดยยังคง backend authorization เดิมใน `/api/gunline/commands/:id/fire`
- อัปเดต [[Agentic/gunapp|Gun App — Phase 2A]]

## 2026-06-30 | feature/gunline | mobile web primary path
- เพิ่มหน้า `/gunline` ใน web application สำหรับ role `GUN` เพื่อใช้โทรศัพท์ผ่าน browser แทนการพัฒนา Windows App ต่อเป็นทางหลัก
- ใช้ `/api/gunline` เดิมสำหรับ mapping, commands, received, ready, hold และ fire โดยไม่เพิ่ม schema และไม่แก้ computation/Fire Order workflow
- เพิ่ม socket emit `gunline:commands:updated` จาก status update ของ Gunline command เพื่อให้ mobile refresh ได้ทันที พร้อม polling fallback เดิม
- อัปเดต [[Agentic/gunapp|Gun App — Phase 2A]] ให้ระบุว่า Mobile Web เป็น primary path และ `gunline-app/` WPF เป็น legacy/fallback

## 2026-06-26 | feature/gunline | adjust fire authorization and record modal
- เพิ่มข้อมูล `isAdjustFire`, `adjustingElement`, `adjustingGunNumber`, `fireAllowedForGun`, `fireBlockedReason` และ `recordRows` ใน Gunline command payload โดยไม่เพิ่ม schema
- ปรับ `/api/gunline/commands/:id/fire` ให้ตรวจว่า command ต้อง `READY` และถ้าเป็น `ADJUST FIRE` ต้องเป็นปืนที่ตรงกับ Adjusting Element ก่อนจึงตั้ง `FIRED`
- เพิ่มปุ่มและ modal `บันทึกการยิง` ใน Gunline App สำหรับ `ADJUST FIRE` โดยอ่าน record row จาก Firing Sheet ล่าสุดแบบ read-only และเลือกแล้วแทน detail block บนหน้าหลัก
- อัปเดต [[Agentic/gunapp|Gun App — Phase 2A]]

## 2026-06-26 | ui/gunline | modal shade and fp auto close
- ปรับ Gunline App modal overlay ให้เป็น black shade ชัดเจนสำหรับ modal ที่เปิดผ่าน `ShowModal(...)`
- ปรับ FP modal ให้ปิดทันทีหลังเลือก FP รวมถึงกรณีแตะ FP เดิมซ้ำบน touchscreen โดยไม่เปลี่ยน Fire Order, backend workflow หรือ command status flow
- อัปเดต [[Agentic/gunapp|Gun App — Phase 2A]]

## 2026-06-26 | ui/gunline | header tof and touch refinement
- ปรับ Gunline App panel ขวาให้ header แสดงรูปแบบ `AA1019 : ยิงหาผล` เป็นข้อความกลางจอ ไม่มี badge/card ซ้อน และเอา `GUN G1` ออกจาก detail block
- เพิ่ม `unitToFireLabel`, `roundsToFireLabel`, และ `methodFullLabel` ใน Gunline command payload โดยไม่เพิ่ม schema เพื่อแสดง `หน่วยยิง` และ `จำนวน` เป็นเลขวงกลม
- แก้ `ว.แล่น` ของ Gunline App ให้ใช้ source เดียวกับ Firing Sheet Cell 117 จาก `computationSnapshot.values.tableReadings.F.tof` ก่อน แล้ว fallback ไป `computedData.tableReadings.tof`
- เพิ่ม touch-first handler ใน Gunline App ให้ target row และปุ่มหลักแตะครั้งเดียวทำงาน พร้อม short throttle ป้องกัน action ซ้ำจาก touch + mouse event
- อัปเดต [[Agentic/gunapp|Gun App — Phase 2A]] และ graphic preview

## 2026-06-26 | ui/gunline | target list and firing-sheet detail order
- ปรับ Gunline App Panel ซ้ายเป็น single surface ไม่มี FP/grid/ALT subheader และใช้ underline สำหรับ selected target row
- ปรับ Panel ขวาให้ target header แสดง target number ตรง, ลบเวลา `CMD`, และใช้ badge Method ไทยย่อแทน status text
- เพิ่ม `commandData.warningOrder`, `methodBadge`, และ `worksheetDetails` ใน `/api/gunline` เพื่อแสดงรายละเอียดตามลำดับ Firing Sheet cell 95-104, 116-117 และ adjust-only 118-119 โดยไม่เพิ่ม schema
- อัปเดต [[Agentic/gunapp|Gun App — Phase 2A]] และ graphic preview

## 2026-06-25 | feature/gunline | HUB gunline reset status
- เพิ่มปุ่ม `RESET` ที่ header ขวาของ HUB `GUNLINE STATUS` สำหรับ reset สถานะ Gunline command ของ active mission + active firing unit หลัง confirm
- เพิ่ม `POST /api/gunline/status/reset` สำหรับ `ADMIN`/`FDO` เพื่อเปลี่ยนสถานะรวม `FIRED` กลับเป็น `NOT_READY` โดยไม่ลบ command และไม่แก้ Fire Order/Record of Fire/computation
- ให้ HUB ส่ง `missionId` เข้า `/api/gunline/status` เพื่อให้ tile grid แสดงสถานะของ active mission เดียวกับปุ่ม `RESET` โดย caller เก่าที่ไม่ส่ง `missionId` ยังใช้ latest command behavior เดิม
- อัปเดต [[Agentic/gunapp|Gun App — Phase 2A]]

## 2026-06-25 | fix/gunline | HUB gunline grid contained
- ปรับ HUB `GUNLINE STATUS` ให้ grid/tile อยู่ในกรอบ panel โดยลด tile min-height และ lock body/list ให้ scroll ภายใน
- อัปเดต [[Agentic/gunapp|Gun App — Phase 2A]]

## 2026-06-25 | ui/gunline | HUB gunline summary removed
- เอา summary line `GUNLINE` และ `READY / FIRED / TOTAL` ออกจาก HUB `GUNLINE STATUS`
- คงเฉพาะ tile grid รายกระบอก และอัปเดต [[Agentic/gunapp|Gun App — Phase 2A]]

## 2026-06-25 | fix/gunline-dev | local source mirror per gun machine
- ปรับ `Run-Gunline-Watch.ps1` จากการ override `BaseOutputPath/BaseIntermediateOutputPath` เป็นการ sync source จาก share ไป local mirror ต่อเครื่องที่ `%LOCALAPPDATA%\FDC\GunlineDev\<COMPUTERNAME>\source`
- ให้ `dotnet build` และการ run app ทำจาก local mirror ทั้งหมด เพื่อแก้ `NETSDK1005` และลดการ lock ข้ามเครื่องบน shared `bin/obj`
- อัปเดต `Gunline.Dev.bat` และ [[Agentic/gunapp|Gun App — Phase 2A]] ให้ตรงกับพฤติกรรม local source mirror

## 2026-06-25 | fix/gunline-dev | local build output per gun machine
- ปรับ `Run-Gunline-Watch.ps1` ให้หลายเครื่องปืนเปิด dev watcher พร้อมกันได้ โดยอ่าน source จาก share เดียวกันแต่แยก build/run output ไปที่ `%LOCALAPPDATA%\FDC\GunlineDev\<COMPUTERNAME>\`
- เพิ่ม MSBuild properties สำหรับ local `BaseOutputPath` และ `BaseIntermediateOutputPath` เพื่อลดการ lock ข้ามเครื่องบน shared `bin/obj`
- อัปเดต `Gunline.Dev.bat` และ [[Agentic/gunapp|Gun App — Phase 2A]] ให้ระบุว่า source อยู่บน share แต่ build output อยู่ local ต่อเครื่อง

## 2026-06-25 | fix/gunline-dev | stop locked app before build
- ปรับ `Run-Gunline-Watch.ps1` ให้ปิด process `Fdc.Gunline.App` ที่ค้างอยู่ก่อน `dotnet build` เพื่อแก้ `MSB3061 Unable to delete ... Access is denied` จากไฟล์ `.exe/.dll` ถูก lock
- อัปเดต [[Agentic/gunapp|Gun App — Phase 2A]] ให้บันทึกกติกา dev watcher ต้องปิด app เก่าก่อน build และต้อง restart watcher เมื่อแก้ไฟล์ runner เอง

## 2026-06-25 | ui/gunline | HUB gunline 4-column status tiles
- ปรับ HUB `GUNLINE STATUS` เป็น grid 4 column ต่อแถว โดย wrap กระบอกที่เกิน 4 และไม่ล้น panel
- Tile แสดงเฉพาะ `G<n>` กับสถานะ `READY` เขียว, `FIRED` แดง, หรือ `NOT READY` เทา โดยใช้ข้อมูลเดิมจาก Gun App `/api/gunline/status`
- อัปเดต [[Agentic/gunapp|Gun App — Phase 2A]]

## 2026-06-25 | docs-ui/gunline | gunapp page and header fp target list cleanup
- สร้าง [[Agentic/gunapp|Gun App — Phase 2A]] เป็นหน้าเฉพาะสำหรับรายละเอียดเครื่องปืน, FP modal, Target List, READY/HOLD/FIRE และ dev watcher
- เพิ่มลิงก์ `Gun App — Phase 2A` ใน [[Agentic/00-overview|Agentic Overview]] และ [[index|FDC Wiki Index]]
- ปรับ Gunline App header ให้แสดงชื่อ FP ตามรูปแบบ `Gun#<n> <ชื่อหน่วย> | <ชื่อ FP> <พิกัด 8 หลัก> ALT <สูง>` พร้อมสีแยกบริบท และปรับ Target List ซ้ายให้ไม่มี subheader พร้อมจัดค่าแต่ละ column กึ่งกลาง

## 2026-06-25 | feature/gunline | ready hold fire status flow
- เพิ่ม Gunline API `hold` และ `fire` สำหรับ Phase 2A โดยใช้ status เดิมใน `GunlineCommand`: `NOT_READY`, `READY`, `FIRED`
- ปรับ Gunline App ให้ Header แสดง `Gun#<n> <ชื่อหน่วย> | <พิกัด 8 หลัก> ALT <สูง>`, ลดขนาด DF/QE และเปลี่ยน footer เป็น `READY/HOLD` + `FIRE`
- ปรับ HUB `Gunline Status` ให้แสดงสถานะ `FIRED` และ `NO CMD` จาก backend แทนการบีบทุกสถานะที่ไม่ใช่ READY เป็น NOT READY

## 2026-06-25 | fix/gunline-dev | build output isolation
- แก้ `Run-Gunline-Watch.ps1` ไม่ให้ output ของ `dotnet build` ถูกส่งกลับเป็นค่า return ของ `Build-GunlineApp` จนปนกับ path ของ `.exe` และทำให้ `Split-Path` ล้ม

## 2026-06-25 | ui/gunline | window fp modal target list redesign
- ปรับ Gunline App จาก fullscreen/borderless เป็นหน้าต่างปกติขนาดเริ่มต้น `1180x720` ที่ resize และปิดจาก title bar ได้
- ลด Header ให้เหลือ `Gunline Gun#<n> <ชื่อหน่วย>` และย้าย FP selector ไปเป็น modal เปิดจากปุ่ม `FP`
- เปลี่ยน `COMMAND LIST` เป็น `TARGET LIST` โดยกรองรายการตาม FP ที่ match กับ command/CFF และแสดง `Target Number | DF | QE`
- ย้าย log panel ด้านล่างไปเป็น modal เปิดจากปุ่ม `LOG` ข้างปุ่ม `ออก`

## 2026-06-25 | fix/gunline-dev | SMB watch forced rebuild
- ปรับ `Run-Gunline-Watch.ps1` ให้ตรวจ source ด้วย content hash polling แทนการพึ่ง timestamp อย่างเดียว และ restart ด้วย `dotnet build --no-incremental` ก่อนเปิด exe ที่ build แล้ว
- เพิ่มข้อความเตือนใน `Gunline.bat` ว่าเป็น normal run mode ไม่มี auto rebuild และเพิ่มข้อความชัดเจนใน `Gunline.Dev.bat` ว่าเป็น DEV WATCH

## 2026-06-25 | ui/gunline | header gun unit firing point context
- ปรับ `/api/gunline/me` และ `/api/gunline/commands` ให้ส่งรายการ Firing Point ของหน่วยยิงพร้อม active flag สำหรับใช้แสดงผลบนเครื่องปืน
- ปรับ Header ของ Gunline App เป็น `Gunline Gun#<n> <ชื่อหน่วย> | <FP> <พิกัด 8 หลัก> ALT <สูง>` และให้ FP selector เป็น display-only ไม่เปลี่ยน Fire Order, active FP, computation หรือ workflow หลัก

## 2026-06-25 | dev/gunline | Mac-to-Windows auto restart runner
- เพิ่ม `Gunline.Dev.bat` และ `Run-Gunline-Watch.ps1` สำหรับเครื่องปืนให้เปิดค้างครั้งเดียว แล้ว polling source จาก SMB share เพื่อ restart app เมื่อ `.xaml/.cs/.csproj` เปลี่ยน
- เพิ่ม dev auto-login ผ่าน environment variables เฉพาะ process (`FDC_GUNLINE_DEV_MASTER_IP`, `FDC_GUNLINE_DEV_USERNAME`, `FDC_GUNLINE_DEV_PASSWORD`) โดยไม่บันทึก password ลงไฟล์ถาวร
- อัปเดต README และ session note ให้แยก dev watch จากโหมด run ปกติ

## 2026-06-24 | fix/gunline-ui | DF QE value visibility
- ปรับกล่อง DF/QE ใน Gunline App ให้ใช้ `Viewbox` สำหรับตัวเลข เพื่อให้ค่าที่ใช้ยิงมองเห็นชัดในกล่องใหญ่ของเครื่องปืน

## 2026-06-24 | fix/gunline | active latest command display
- ปรับ Gunline App ให้เลือก active command ล่าสุดอัตโนมัติ เพื่อให้หน้าจอหลักแสดง DF/QE ของ Fire Order ล่าสุดแทนการค้าง selection เดิม
- เพิ่ม local log `SYNC/ACTIVE` แสดง active command พร้อม DF/QE เพื่อช่วยตรวจสอบการรับค่าที่เครื่องปืน

## 2026-06-24 | fix/gunline | cffNumber JSON tolerance
- แก้ Phase 2A Gunline App ให้รับ `commandData.cffNumber` ได้ทั้ง number/string/null เพื่อให้ command เก่าใน DB ไม่ทำให้ polling/SSE ล้ม
- ปรับ backend Gunline command ใหม่ให้ส่ง `cffNumber` เป็น string โดยไม่เปลี่ยน endpoint, schema หรือ workflow หลัก

## 2026-06-24 | docs/terminology | Phase 2A เครื่องปืน terminology
- บันทึกคำเรียก `เครื่องปืน` ให้หมายถึง Windows machine ปลายทางที่ประจำอยู่กับปืนแต่ละกระบอกใน Phase 2A

## 2026-06-24 | feature/architecture | Phase 2A Windows Gun App prototype
- เพิ่ม backend `GUN` role, Gunline device mapping, Gunline command/status records, `/api/gunline` API, SSE realtime และ polling fallback สำหรับเครื่องประจำปืน
- เพิ่ม Admin UI ส่วน `Gunline Devices` เพื่อ map user → scenario + unit + gun no. และเพิ่มปุ่ม Admin ใน HUB header
- เพิ่ม HUB `Gunline Status` panel ใต้ Safety-T เพื่อแสดง readiness รายปืนพร้อม DF/QE จาก Fire Order ที่ออกแล้ว
- สร้าง `gunline-app/` เป็น WPF .NET 10 solution แยก `Fdc.Gunline.App` และ `Fdc.Gunline.Agent` สำหรับ Phase 2A receiver/confirmation app
- อัปเดต [[Agentic/system-development-approach|System Development Approach — Session Notes]] ให้ Phase 2A ล่าสุดเป็น Master IP + ID/Password, admin mapping, ไม่มี camera/motor/direct DB ในรอบนี้

## 2026-06-24 | docs/architecture | Phase 2 Gun Line big picture
- อัปเดต [[Agentic/system-development-approach|System Development Approach — Session Notes]] ให้บันทึก Phase 2 เป็น `Gun Line Automation Layer`
- เพิ่ม Session Q&A behavior: หัวข้อ Big Picture/architecture ต้องถามตอบแบบ submit ก่อนสรุป และมีตัวเลือก `ไม่รู้เรียกว่าอะไร`
- บันทึก Phase roadmap: Phase 1 FDC Computation Core, Phase 2 Gun Line Automation Layer, Phase 3 Drone Forward Observer Layer
- บันทึก draft Phase 2A `Gun App Prototype` และ Phase 2B `Motor Bridge` พร้อม sensor/camera verification และ E-Stop/manual override

## 2026-06-24 | docs/agentic | System development session note
- สร้าง [[Agentic/system-development-approach|System Development Approach — Session Notes]] สำหรับจดข้อสรุป Session เรื่องแนวทางพัฒนาระบบและ Big Picture
- เพิ่ม Obsidian Wiki check protocol เพื่อกำหนดว่าก่อนคุยหัวข้อที่เกี่ยวข้องต้องอ่าน Wiki/Agentic rule page ใดก่อน
- ลิงก์หน้าใหม่จาก [[index|FDC Wiki Index]] และ [[Agentic/00-overview|Agentic Overview]]

## 2026-06-24 | fix/rule | Special Correction Fire Order snapshot lock
- ปรับ Hub `PRIMARY COMPUTATION` ให้หลังออก Fire Order แล้วใช้ `computationSnapshot.specialCorrectionFireData` เป็น source เดียวของ Special Correction `To Fire`
- ถ้า issued snapshot มี rows จะไม่ fallback ไป current workflow/applied batch; ถ้า snapshot หายจะแสดง `ISSUED SNAPSHOT MISSING`
- อัปเดต `FireOrder.md`, `firingsheet.md`, และ Agentic mirrors ให้ระบุ immutable Fire Data evidence ต่อคู่ `CFF + Firing Point`

## 2026-06-24 | ui/rule | Firing Sheet Cell 353/354 merge
- Merge footer `Cell 353` และ `Cell 354` เป็น `Cell 353` span `C / E` โดยใช้ค่า `Unit - FP` เดิมจาก `Cell 353`
- เลื่อน footer ด้านขวาเป็น `Cell 354` label `วัน และ เวลา`, `Cell 355` DTG value, `Cell 356` survey label, `Cell 357` survey value, `Cell 358` height label, `Cell 359` height value, `Cell 360` target label, และ `Cell 361` target value พร้อม legacy normalization
- อัปเดต `firingsheet.md` และ mirror `TC/wiki/Agentic/firing-sheet.md` ให้ตรงกับ runtime mapping

## 2026-06-23 | ui/rule | Firing Sheet DTG label Cell 354 to 355
- ย้าย footer label `วัน และ เวลา` จาก `Cell 354` ไป `Cell 355`; `Cell 354` เป็น blank split cell ที่ `D / E`
- คง DTG value ที่ `Cell 356` และไม่เปลี่ยน footer cells ด้านขวา
- อัปเดต `firingsheet.md` และ mirror `TC/wiki/Agentic/firing-sheet.md` ให้ตรงกับ runtime mapping

## 2026-06-23 | fix/rule | Special Correction MET+VE DA4200 source
- แก้ `SPECIAL CORRECTION > MET CORR > MET + VE` ให้ final Fire Data ใช้ DA4200 evidence เป็น source เดียว: Cell `237` สำหรับ `TOT RG CORR`, Cell `113` สำหรับ `TOT DF CORR`, และ Cell `314` สำหรับ `TOT FZ CORR`
- `ENTRY RG` ใช้ `CHT RG + round(Cell 237, nearest 10m)`, `ELEV` ใช้ Table F ที่ `ENTRY RG`, และ `QE` ใช้ `ELEV + SI`
- เลิกใช้ `/compute/concurrent-met` Step 9/Step 10 เป็น final firing source ของ Special Correction MET+VE; legacy batch ที่ไม่มี Cell 237 evidence จะ stale/ต้อง Compute ใหม่

## 2026-06-23 | ui/rule | Firing Sheet DTG Cell 355 to 356
- ย้าย footer DTG value จาก `Cell 355` ไป `Cell 356`; `Cell 355` เป็น blank split cell ที่ `E / F`
- เพิ่ม legacy normalization ให้ saved sheet ที่ยังเก็บ DTG ที่ `Cell 355` แสดงที่ `Cell 356`
- อัปเดต `firingsheet.md` และ mirror `TC/wiki/Agentic/firing-sheet.md` ให้ตรงกับ runtime mapping

## 2026-06-23 | ui/rule | Firing Sheet Cell 355 split
- Split footer `Cell 355` จากช่วง `E / H` เป็น `Cell 355` DTG value ที่ `E / F` และ `Cell 356` blank ที่ `F / H`
- เลื่อน footer ด้านขวาเป็น `Cell 357` survey label, `Cell 358` survey value, `Cell 359` height label, `Cell 360` height value, `Cell 361` target label, และ `Cell 362` target value พร้อม legacy normalization
- อัปเดต `firingsheet.md` และ mirror `TC/wiki/Agentic/firing-sheet.md` ให้ตรงกับ runtime mapping

## 2026-06-23 | ui/rule | Firing Sheet Cell 359/360 merge
- Merge footer `Cell 359` และ `Cell 360` เป็น `Cell 359` span `M / O` โดยใช้ค่าความสูงเดิมจาก `Cell 359`
- เลื่อน footer target number เป็น `Cell 360` label `หมายเลขเป้าหมาย` และ `Cell 361` value พร้อม legacy normalization สำหรับ saved sheet ที่ยังเก็บ value ที่ `Cell 362` หรือ `Cell 363`
- อัปเดต `firingsheet.md` และ mirror `TC/wiki/Agentic/firing-sheet.md` ให้ตรงกับ runtime mapping

## 2026-06-23 | ui/rule | Firing Sheet Cell 361/362 merge
- Merge footer `Cell 361` และ `Cell 362` เป็น `Cell 361` span `O / Q` โดยใช้ข้อความเดิมจาก `Cell 362`: `หมายเลขเป้าหมาย`
- เลื่อน target number value กลับเป็น `Cell 362` ที่ `Q / U` พร้อม legacy normalization สำหรับ saved sheet ช่วง temporary layout ที่ยังเก็บ value ที่ `Cell 363`
- อัปเดต `firingsheet.md` และ mirror `TC/wiki/Agentic/firing-sheet.md` ให้ตรงกับ runtime mapping

## 2026-06-23 | fix/ui | Hub Special Correction Apply lock after Fire Order
- ล็อกปุ่ม `Apply` ใน Hub `SPECIAL CORRECTION` เมื่อ CFF + Active FP นั้นออก `Fire Order` แล้ว
- แสดงข้อความ `Fire Order issued. Fire Data cannot be modified.` และ guard callback ไม่ให้ apply batch หลังออกคำสั่งยิง

## 2026-06-23 | ui/rule | Firing Sheet Cell 360 footer split
- Split footer `Cell 360` จากช่วง `N / P` เป็น `Cell 360` blank ที่ `N / O` และ `Cell 361` blank ที่ `O / P`
- เลื่อน footer target number เป็น `Cell 362` label `หมายเลขเป้าหมาย` และ `Cell 363` value พร้อม legacy normalization สำหรับ saved sheet ที่ยังเก็บ target number ที่ `Cell 362`
- อัปเดต `firingsheet.md` และ mirror `TC/wiki/Agentic/firing-sheet.md` ให้ตรงกับ runtime mapping

## 2026-06-23 | ui/rule | Firing Sheet Cell 359 footer split
- Split footer `Cell 359` จากช่วง `M / P` เป็น `Cell 359` ค่า `ความสูง` ที่ `M / N` และ `Cell 360` blank ที่ `N / P`
- เลื่อน footer target number เป็น `Cell 361` label `หมายเลขเป้าหมาย` และ `Cell 362` value พร้อม legacy normalization สำหรับ saved sheet ที่ยังเก็บ target number ที่ `Cell 361`
- อัปเดต `firingsheet.md` และ mirror `TC/wiki/Agentic/firing-sheet.md` ให้ตรงกับ runtime mapping

## 2026-06-23 | ui | CFF LIST WO METHOD spacing
- ปรับ Hub `CFF LIST` ให้ช่อง `WO` และ `METHOD` มีพื้นที่ขั้นต่ำมากขึ้น โดยไม่เปลี่ยน order, data, sorting, visible toggle, delete button หรือ `TGT LIST`

## 2026-06-23 | ui/rule | Firing Sheet Cell 133 CHT DF mapping
- คง Firing Sheet header `Cell 133` ให้แสดง `ทข` เท่านั้น และเพิ่ม tooltip/detail ว่า `ทข = CHT DF (Chart Deflection)`
- เติม Special Correction per-gun overlay ให้เขียน `CHT DF` ที่ `start + 2` เช่น Gun #1 Cell 149, Gun #2 Cell 181
- อัปเดต `firingsheet.md` และ mirror `TC/wiki/Agentic/firing-sheet.md` ให้บันทึก mapping นี้เป็น rule

## 2026-06-23 | feature/rule | Special Correction Fire Data worksheet snapshot
- เพิ่ม Fire Order snapshot `computationSnapshot.specialCorrectionFireData` สำหรับ applied Special Correction batch เพื่อให้ Firing Sheet ใช้ Fire Data รายปืนจาก DB snapshot ไม่ recompute ใหม่
- กำหนด per-gun worksheet mapping ใน `คำสั่งยิงขั้นต่อไป`: Gun #1 เริ่ม Cell 147, Gun #2 Cell 179, stride 32 พร้อม `RG/SI/ELEV/DF/TOT DF/QE`
- ปรับ rule docs ให้ใช้คำ display `Fire Data` สำหรับหลักฐานยิง โดยไม่เปลี่ยนคำว่า `Firing Sheet` หรือ internal fields

## 2026-06-22 | ui/rule | Hub Special Correction POS DDL and SUBS QE
- ปรับ Hub Special Correction `SUBS MET` ให้ `POS CORR` DDL แสดง `CONC#x | DF | VE | FZ` โดยไม่ใส่คำว่า `POS` ใน option/selected text และแยกสีตัวเลข
- ปรับ To Fire รายปืนใน Hub Special Correction ให้เรียง `RG | DF | QE` และ align ตรงกันทุก record
- กำหนด final `QE` ของ Special Correction `SUBS MET` ให้ round nearest `1 mil` ด้วย Round Half to Even ก่อนบันทึก/restore

## 2026-06-22 | ui | Hub Special Correction single-surface strip
- ปรับ applied `To Fire` strip ใน Hub `PRIMARY COMPUTATION` เป็น single surface ทั้งแถว ไม่มี card ซ้อนในแต่ละปืน
- ให้แต่ละปืนคั่นด้วย divider บาง ๆ และแสดง `DF/QE` เป็น text inline เพื่อลด overflow

## 2026-06-22 | ui | Hub Special Correction strip containment
- ปรับ applied `To Fire` strip ใน Hub `PRIMARY COMPUTATION` ให้ block อยู่ใน grid ไม่ล้ำออกนอก row
- ลด gap/padding และเปลี่ยน neon glow เป็น inset glow เพื่อยัง highlight เขียวแต่ไม่ล้นกรอบ

## 2026-06-22 | ui | Hub Special Correction applied strip highlight
- ปรับ applied `To Fire` strip ใน Hub `PRIMARY COMPUTATION` ให้ `# / To Fire` อยู่บรรทัดเดียวกัน
- เปลี่ยนกรอบ/glow ของ applied per-gun block เป็นเขียวนีออนให้เข้ากับ output highlight อื่น

## 2026-06-22 | fix/ui | Hub Special Correction Apply gate
- ปรับ Hub `PRIMARY COMPUTATION` ให้ `Fire Order` disabled จนกว่า Special Correction batch จะถูก `Apply`
- ปรับ line 2 รายปืนให้แสดง applied `To Fire / DF / QE` เป็นกล่อง highlight และแสดง `Need Apply` เมื่อยังไม่ได้ Apply

## 2026-06-22 | fix | Hub REG CORR saved selection restore
- แก้ Hub `SPECIAL CORRECTION > REG CORR` ให้กลับเข้า CFF แล้วเติม Precision Registration ที่เคย Compute/save ไว้กลับเข้า DDL
- ปรับ dedicated Special Correction batch matcher ให้ match source แบบ tolerant ตอน DDL ยังว่าง แต่ไม่ทับค่าที่ผู้ใช้เลือกไว้แล้ว

## 2026-06-22 | ui | Hub DDL selected option restore
- ปรับ custom DDL ใน Hub ให้เมื่อเปิดรายการแล้ว scroll ไปยัง option ที่เลือกไว้ทันที
- ครอบคลุม `HubCommentSelect`, `CHG` modal list, Special Correction Met Message DDL, และ REG/POS selector โดยไม่เปลี่ยน selected state/source id

## 2026-06-22 | fix/ui | Special Correction MET+VE temperature normalization
- เพิ่ม helper normalize Met temperature กลาง: raw `>=1000` = Kelvin x10, raw `100-999` = Kelvin เพื่อให้ `296` ได้ประมาณ `103%` ไม่ใช่ `10%`
- แก้ Special Correction `MET + VE` ให้ save evidence ของ raw temp / airTempPercent / normalization source และ mark batch เก่าที่ normalize ผิดเป็น `NEED COMPUTE`
- รวม `Fire Data` รายปืนกับ `MET WORKSHEET` เป็น toggle ใน modal `MISSION / SETUP · #gun`

## 2026-06-22 | fix/rule | Special Correction MET+VE elevation source
- แก้ `SPECIAL CORRECTION > MET CORR > MET + VE` ให้ final `ELEV/QE` ใช้ Table F ที่ `ENTRY RG` เท่านั้น
- `/compute/concurrent-met` Step 10 elevation เก็บเป็น worksheet evidence ได้ แต่ไม่เป็น firing `ELEV` ของ Special Correction MET+VE
- ถ้า lookup Table F ที่ `ENTRY RG` ไม่ได้ ให้หยุด compute พร้อม error รายปืน ไม่ fallback ไป endpoint elevation

## 2026-06-22 | db/rule | Special Correction dedicated persistence
- เพิ่ม dedicated DB model สำหรับ Special Correction: `tb_spc_correction_batches`, `tb_spc_correction_gun_results`, source detail tables, และ `tb_spc_correction_applications`
- ปรับ `Compute` ให้บันทึก snapshot ลง dedicated tables และ `Apply` ให้เลือก saved batch โดย set `FireMission.isSpecialCorrection=true`
- เก็บ legacy `MetCorrectionRecord.mode startsWith("special-")` เป็น fallback/backfill ชั่วคราว ไม่ลบทิ้งใน migration แรก

## 2026-06-22 | fix | Hub Special Correction saved batch matching
- แก้ restore ของ Hub Special Correction ให้หา saved batch จาก source policy แบบ tolerant แทน exact key อย่างเดียว
- เพิ่ม fallback สำหรับ batch เก่าที่ไม่มี `correctionPolicy` ครบ เช่น REG source, MET+VE met message, และ SUBS MET concurrent/met message
- ป้องกันการสลับ `NO CORR / REG CORR / MET CORR` แล้วขึ้น `NEED COMPUTE` ทั้งที่มี batch ที่เคย Compute ไว้แล้ว

## 2026-06-22 | ui/rule | Hub Special Correction Apply
- เพิ่ม `Apply` ให้ Hub Special Correction เพื่อเลือก saved batch ที่ match กับ `missionId + specialMode + correctionPolicy` เป็นตัวแก้ที่ใช้จริง
- ปรับ `POS CORR` DDL ใน `SUBS MET` ให้แสดง `CONC # / POS DF / VE / FZ` และอัปเดต POS metrics ตาม record ที่เลือกทันที
- ให้ `PRIMARY COMPUTATION` แสดง per-gun `To Fire DF/QE` จาก applied batch และ highlight CORR source ที่ถูก apply

## 2026-06-22 | ui | Hub Special Correction SUBS MET source lines
- ปรับ Hub `SPECIAL CORRECTION > MET CORR > SUBS MET` ให้ `POS CORR` และ `MET MESSAGE` เป็นบรรทัด `label / DDL / action` ที่ align กัน
- เอา selected summary text นอก DDL ออก และเพิ่มปุ่ม `Met Message` เพื่อเปิด read-only DA3677 detail ของข่าวที่เลือก

## 2026-06-22 | ui/rule | Special Correction compute persistence and Hub cleanup
- ยืนยัน Special Correction `Compute` เป็น compute+save snapshot สำหรับ Classic/Hub และ display final `To Fire` จาก saved batch
- ปรับ Hub `SPECIAL CORRECTION` ให้ header รายปืนใช้ `Gun`, stale `To Fire` แสดง `NEED COMPUTE` แทนเลขเดิม, และ `SUBS MET` จัด POS source/Met source เป็น compact single-line
- อัปเดต [[TC-3-09.81/ch18-special-correction|Ch.18 Special Correction]], root `metsection.md`, และ [[Agentic/metsection|Agentic Met Section Rule]]

## 2026-06-22 | fix/rule | Special Correction DK sign
- แก้ parser ของ `DK` ใน Special Correction ให้ `ขวา 4` / `R 4` normalize เป็น `-4` และ `ซ้าย 4` / `L 4` เป็น `+4`
- Mission/Setup ของ `REG CORR` จะใช้ DK display จาก registration source ก่อน numeric snapshot เพื่อกัน batch เก่าที่บันทึก sign ผิด
- อัปเดต root `CorrectionChoice.md` และ [[Agentic/correction-choice|Agentic Correction Choice Rule]]

## 2026-06-22 | fix/rule | Special Correction MET+VE range source
- แก้ `SPECIAL CORRECTION > MET CORR > MET + VE` ให้อ่าน `TOTAL RG CORR` จาก `/compute/concurrent-met` Step 9 (`steps[9].output.totalRangeCorr`) แทน field top-level ที่ไม่มีจริง
- ให้ `To Fire RG / ENTRY RG = CHT RG + TOTAL RG CORR` และให้ `ELEV/QE` ใช้หลักฐาน range เดียวกัน
- อัปเดต root `metsection.md`, [[Agentic/metsection|Agentic Met Section Rule]], และ [[TC-3-09.81/ch18-special-correction|Ch.18 Special Correction]]

## 2026-06-19 | fix/ui | REG CORR Mission Setup cleanup
- ปรับ Mission/Setup ของ Special Correction `REG CORR` ให้ tile ระยะเหลือ label `ENTRY RG` เท่านั้น
- ตัดบรรทัด visible formula/audit `REG RG ... x RK ...` และ `RG Δ AUDIT ...` ออกจากหลักฐานรายปืน
- Normalize sign ของ `DK / DRIFT / TOT DF CORR` ตามกฎ `L/ซ้าย = +`, `R/ขวา = -`

## 2026-06-19 | fix/rule | REG CORR Mission Setup evidence source
- แก้ Special Correction `REG CORR` ให้ `To Fire RG` ใช้ `ENTRY RG = CHT RG x RK` เป็น source โดยตรง และเก็บ `TOT RG CORR` เป็น audit delta เท่านั้น
- ปรับ Mission/Setup evidence ของ `REG CORR` ให้แสดงสูตร `CHT RG x RK = ENTRY RG` และย้าย `TOT RG CORR` ออกจาก primary grid
- แตก deflection evidence เป็น `DK / DRIFT / TOT DF CORR` โดย `TOT DF CORR = DRIFT + DK`

## 2026-06-18 | fix/rule | REG CORR range evidence clarification
- เพิ่มหลักฐาน `RK`, `ENTRY RG`, และสูตร `CHT RG x RK = ENTRY RG` ลง Special Correction REG CORR final data/metadata
- ปรับ Mission/Setup evidence ให้ `REG CORR` แสดง `ENTRY RG CHT×RK` และยังคง `TOT RG CORR` เป็นค่า delta เช่น `+280`
- อัปเดต [[TC-3-09.81/ch18-special-correction|Ch.18 Special Correction]], root `metsection.md`, และ [[Agentic/metsection|Agentic Met Section Rule]]

## 2026-06-18 | fix/rule | Hub Special Correction REG CORR evidence
- เพิ่มปุ่ม `Lazy Z` ใน Hub `SPECIAL CORRECTION > REG CORR` เพื่อเปิด saved Precision Registration detail เดิม
- แสดง `RK / TK / DK` จริงจาก registration source และ block `Compute` ถ้า factors ไม่ครบ
- แก้ REG CORR firing evidence ให้ใช้ `DF TO FIRE = CHT DF + DRIFT + DK` โดย `DRIFT` มาจาก Table F ที่ firing range หลัง apply `RK`
- อัปเดต [[TC-3-09.81/ch18-special-correction|Ch.18 Special Correction]], root `metsection.md`, และ [[Agentic/metsection|Agentic Met Section Rule]]

## 2026-06-18 | fix | Special Correction source toggle guard
- แก้ Hub `SPECIAL CORRECTION` source toggle ไม่ให้ `NO CORR` / `MET CORR` ถูก saved batch restore เด้งกลับเป็น `REG CORR`
- เพิ่ม manual policy guard ให้ source selection และ mark `To Fire` เป็น `NEED COMPUTE` เมื่อ source policy ที่เลือกไม่ตรงกับ saved batch

## 2026-06-18 | ui | Special Correction per-gun Fire Data button
- เพิ่มปุ่ม `Fire Data` เป็น column สุดท้ายของ record รายปืนใน Hub `SPECIAL CORRECTION`
- เพิ่มปุ่ม `Fire Data` รายแถวใน Classic Special Correction table เพื่อเปิด Mission/Setup evidence ของปืนกระบอกนั้นโดยตรง

## 2026-06-18 | fix/rule | Special Correction MET+VE table source
- แก้ `SPECIAL CORRECTION > MET + VE` ให้ใช้ Primary Computation firing conditions (`weaponType`, `CHG`, curve) เป็น source ของ Table F/B/K/G
- เพิ่ม preflight รายปืนก่อน compute: Table F/B/K/G, Table K range, Table B ceiling row, และ Met Message line ต้องครบ; ไม่มี fallback line `03`
- อัปเดต `metsection.md`, [[Agentic/metsection|Agentic Met Section Rule]], และ [[TC-3-09.81/ch18-special-correction|Ch.18 Special Correction]]

## 2026-06-18 | ui/rule | Hub Special Correction CHG match display
- เพิ่ม CHG strip บน header ของ Hub `SPECIAL CORRECTION` เพื่อแสดง `PRIMARY CHG` และ `SOURCE CHG`
- `REG CORR` และ `SUBS MET` จะ block `Compute` พร้อม `CHG MISMATCH` เมื่อ source CHG ไม่ตรง Primary CHG
- อัปเดต [[TC-3-09.81/ch18-special-correction|Ch.18 Special Correction]]

## 2026-06-18 | fix/rule | Hub Special Correction context scope
- แก้ Hub `Special Correction` toggle ให้ scope ตามคู่ `missionId + activeFiringPointId`
- เปลี่ยน CFF/TGT หรือเลือก manual target position แล้ว reset เป็น OFF เว้นแต่ issued Fire Order snapshot ของคู่ปัจจุบันระบุว่าใช้ Special Correction
- clear workflow/preview state เมื่อ reset เพื่อไม่ให้ panel ขวา carry batch เก่าข้าม target
- อัปเดต root/mirror Fire Mission Processing rule

## 2026-06-18 | fix/rule | Revert CFF observation scope and move fire-for-effect controls to M17
- Reverted the wrong legacy CFF Summary `ผลการตรวจ` changes: no circled shot number, no `ยิงหาผล` toggle, and no `จบภารกิจ` footer in that observation pane.
- Restored normal worksheet record ammo count so only `ยิงซ้ำ` expands by `unitToFireGunCount`; M17 `ยิงหาผล` count now applies only through M17 Panel 3 Firing Sheet overlay.
- Added M17 Panel 1 `นัด` circled-number display, fixed-position `ยิงหาผล` toggle, and M17 Panel 1 footer `จบภารกิจ` persistence through canonical `MissionRound`.
- Updated `m17adjustfiringmode.md`, `firingsheet.md`, `Ammocount.md`, `FireMissionProcessing.md`, and Agentic mirrors/shared pages.

## 2026-06-18 | ui/rule | CFF observation fire-for-effect and ammo count
- ปรับ legacy CFF Summary modal `บันทึกผลการยิง` ฝั่ง `ผลการตรวจ`: column `นัด` แสดงเลขวงกลมและมี toggle `ยิงหาผล` ที่ persist ผ่าน `MissionRound`
- เพิ่มปุ่ม `จบภารกิจ` ใน footer ฝั่ง `ผลการตรวจ` โดยใช้ canonical EOM เดียวกับ Record of Fire และ guard ไม่ให้ซ้ำ
- ปรับ Firing Sheet ammo count ให้ row `fireType = "ยิงหาผล"` ที่เข้า worksheet source data แล้วนับ `ammo.count * unitToFireGunCount`
- อัปเดต root `FireMissionProcessing.md`, `firingsheet.md`, `Ammocount.md`, และ Agentic mirrors/shared pages

## 2026-06-18 | ui | M17 record cell text centering
- ปรับ Panel 1 M17 Adjust record modal ให้ `นัด`, `ซ้าย/ขวา`, `เพิ่ม/ลด`, และค่าตัวเลขวางกึ่งกลาง cell สม่ำเสมอ
- แยก display-mode correction cell เป็น centered inline pair โดยไม่แตะ edit-mode grid/input geometry

## 2026-06-18 | fix/rule | M17 draft label and zero input editing
- ตัด visible `DRAFT` ออกจาก Panel 1 และ Panel 3 ใน M17 Adjust record modal โดยยังคง slot ซ่อนเพื่อไม่ให้ row height ขยับ
- แก้ input ผลการแก้ทางทิศ/ระยะให้ลบเลข `0` ได้ระหว่าง edit และค่อย normalize empty selected side เป็น `0` ที่ preview/save boundary
- อัปเดต root `m17adjustfiringmode.md` และ [[Agentic/m17adjustfiringmode|Agentic M17 Adjust Firing Mode Rule]]

## 2026-06-18 | ui/rule | Primary CHG restore guard
- เพิ่ม dirty guard ให้ `PRIMARY COMPUTATION` CHG selection เพื่อกัน silent refresh/stale setup เขียนทับ selection ที่ผู้ใช้เพิ่งเลือก
- `controls.setSelectedTableKey` ใน Hub path เป็น user-intent setter; context เปลี่ยนหรือ save setup สำเร็จจึง reset dirty state
- อัปเดต root/mirror Fire Mission Processing rule

## 2026-06-18 | safety | GTL Fan-Box Envelope v2 top-wide cells
- เปลี่ยน Safety corridor generator ให้ใช้ angular side boundaries `d = K * r` เพื่อให้ขอบ far/top กว้างกว่า near/bottom ตามระยะ
- เปลี่ยน diagram layout เป็น `gtl-fan-box-envelope-v2` และ bump Safety Block signature เป็น `safety-block-v13`
- อัปเดต root `SafetyRule.md`, [[Agentic/safety/safety-rule|Safety Rule mirror]], และ [[Agentic/safety/changelog|Safety changelog]]

## 2026-06-17 | safety | GTL Fan-Box Envelope
- เปลี่ยน Safety corridor/Diagram จาก rectangular unfold เป็น `GTL Fan-Box Envelope`
- กล่อง Safety ตอนนี้เก็บ near/far left/right edge และ render เป็น quadrilateral/fan-box ที่เปิด/หุบตาม Safety Area จริง
- bump Safety Block signature เป็น `safety-block-v12` เพื่อ stale snapshot เก่าและ auto execute ใหม่
- อัปเดต root `SafetyRule.md`, [[Agentic/safety/safety-rule|Safety Rule mirror]], และ [[Agentic/safety/changelog|Safety changelog]]

## 2026-06-17 | safety | Chart-to-Diagram-to-Safety-T source alignment
- แก้ right-panel Safety Diagram ให้ unfold จาก raw Chart corridor geometry (`r0/r1/leftD/rightD`) ไม่ใช้ displayed `L/R` มา reshape กล่อง
- เพิ่ม Diagram range span เป็น source coverage ของ Safety-T เพื่อให้ `MAX QE`, `MIN QE`, `MIN TI` ครอบตาม boundary ที่เห็นใน Diagram
- bump Safety Block signature เป็น `safety-block-v11` เพื่อ stale snapshot v10 และ auto execute ใหม่
- อัปเดต root `SafetyRule.md`, [[Agentic/safety/safety-rule|Safety Rule mirror]], และ [[Agentic/safety/changelog|Safety changelog]]

## 2026-06-17 | ui/rule | HUB manual target CHART DATA readout
- เมื่อมี Active FP และเลือก manual target position จาก HUB `TGT LIST` หรือ Chart Preview ให้ panel กลางแสดง `CHART DATA` แทน `PRIMARY COMPUTATION`
- `CHART DATA` เป็น read-only แสดงเฉพาะ `CHART RANGE`, `DIRECTION`, และ `DEFLECTION` จาก Active FP ไป manual target
- ไม่สร้าง CFF/FireMission/MissionFiringPointSetup, ไม่เปลี่ยน active mission/computation, และอัปเดต root/mirror Fire Mission Processing rule

## 2026-06-17 | ui | Adjust Fire burst toggle and link calculate
- ปรับ Modal `บันทึกผลการยิง` ให้ `สูงกระสุนแตก` แสดง toggle คำเต็ม `แตกอากาศ / กระทบแตก` โดยไม่เปลี่ยนค่า internal `อ/ท`
- เปลี่ยนปุ่ม `CAL` เป็น icon link สำหรับโยงผลตรวจไปผลแก้นัดถัดไป และย่อ header กระสุนเป็น `กส.`

## 2026-06-17 | fix | Chart position save empty altitude
- แก้ position create/update endpoint ให้ `altitude` ว่าง default เป็น `0` เพื่อให้ Chart Preview บันทึก manual target ได้เมื่อไม่ได้กรอกความสูง
- คง validation ของ `type`, `easting`, และ `northing` เดิม

## 2026-06-17 | ui/rule | MET DA4200 cell number toggle
- เพิ่ม `CELL NO` toggle ใน header ของ MET Correction Detail / DA4200 sheet โดย default เป็น `OFF`
- ใช้ toggle เดียวกันกับทั้ง MET workspace saved worksheet modal และ Hub `correction-detail` modal; `CONC MET / SUBS MET` tabs ยังอยู่
- การซ่อน/แสดงกระทบเฉพาะ cell-number badges ไม่เปลี่ยน calculation, mapping, payload, หรือ evidence
- อัปเดต root `metsection.md` และ [[Agentic/metsection|Agentic Met Section Rule]]

## 2026-06-17 | ui/rule | Initial Fire Data after Fire Order
- แก้ `PRIMARY COMPUTATION` ให้ปุ่ม `INITIAL FIRE DATA` ยังเปิดดูได้หลังออก Fire Order หรือจบภารกิจ
- เปิด detail ด้วย issued computation snapshot เมื่อมี Fire Order เพื่อให้ข้อมูลตรงกับหลักฐานที่ยิงจริง
- อัปเดต root/mirror Fire Mission Processing rule

## 2026-06-17 | ui/rule | HUB TGT LIST manual target select visibility
- เพิ่ม `Position.visible` สำหรับ manual target positions และให้ HUB `TGT LIST` ซ่อน/แสดง manual target แบบ persist ได้
- manual target row ใน HUB `TGT LIST` เลือก/highlight บน Chart Preview และเปิด selected object comment box โดยไม่เปลี่ยน active CFF mission
- hidden manual target ไม่ถูกวาด/hit-test บน chart แต่ยังอยู่ใน `TGT LIST` เพื่อเปิดกลับได้
- อัปเดต root `FireMissionProcessing.md` และ [[Agentic/fire-mission-processing|Agentic Fire Mission Processing]]

## 2026-06-17 | ui/rule | Firing Sheet cell number default off
- เปลี่ยน Firing Sheet worksheet header toggle `CELL NO` ให้ default เป็น `OFF`
- คงปุ่ม header ขวาบนและ behavior show/hide cell-number badges เดิมโดยไม่แตะ mapping, snapshot, schema, หรือ persistence
- อัปเดต root `firingsheet.md` และ [[Agentic/firing-sheet|Agentic Firing Sheet Rule]]

## 2026-06-17 | ui/rule | HUB TGT LIST manual chart targets
- ให้ manual target positions ที่ plot จาก `FIRING CHART PREVIEW` (`scenario.positions`, `type=TARGET`) แสดงเป็น record ใน HUB `TGT LIST`
- CFF rows ยังใช้ visibility/delete cleanup เดิม ส่วน manual target rows ลบ position record เดิมผ่าน existing scenario position endpoint
- อัปเดต root `FireMissionProcessing.md` และ [[Agentic/fire-mission-processing|Agentic Fire Mission Processing]]

## 2026-06-17 | safety | Safety-T final DF interval coverage
- แก้ Safety-T block coverage ให้ใช้ final DF interval จาก endpoints ของ Corridor Range Line
- คง DF row จาก Diagram visible DF points + AOF center เท่านั้น แต่กู้ `MAX QE` ใน segment เล็ก เช่น `4507-4505`
- bump Safety Block signature เป็น `safety-block-v10` เพื่อ stale snapshot v9 และ auto execute ใหม่
- อัปเดต root `SafetyRule.md`, [[Agentic/safety/safety-rule|Safety Rule mirror]], และ [[Agentic/safety/changelog|Safety changelog]]

## 2026-06-17 | ui/rule | Primary CHG range underline
- เปลี่ยน CHG in-range indicator ใน modal จาก marker text `✓ RG` เป็น underline บาง ๆ ภายใน record ที่ match
- คง tooltip/aria ความหมาย `RG Matched`, header `Chart Range` highlight, และสีเขียวอ่อนของ angle ที่ match
- อัปเดต root/mirror Fire Mission Processing rule

## 2026-06-17 | ui/rule | Primary CHG compact range marker
- ลด CHG in-range indicator ใน modal จาก column หน้า record เป็น marker สั้นหลังชื่อ CHG `✓ RG`
- คง tooltip/ความหมาย `RG Matched`, header `Chart Range` highlight, และสีเขียวอ่อนของ angle ที่ match
- อัปเดต root/mirror Fire Mission Processing rule

## 2026-06-17 | safety | Safety-T visible DF row restore
- แก้ Safety-T ให้ DF row กลับมาใช้เฉพาะ DF points ที่ Diagram แสดง และ AOF center `DF` point
- Corridor Range Line endpoints ใช้เฉพาะคำนวณ coverage ของ `MAX QE`, `MIN QE`, `MIN TI` ไม่สร้าง DF cell เพิ่ม
- bump Safety Block signature เป็น `safety-block-v9` เพื่อ stale snapshot เก่าที่ใช้ endpoint-union
- อัปเดต root `SafetyRule.md`, [[Agentic/safety/safety-rule|Safety Rule mirror]], และ [[Agentic/safety/changelog|Safety changelog]]

## 2026-06-17 | safety | Safety-T endpoint control points
- แก้ Safety-T ให้ DF control cells มาจาก union ของ Diagram side-stack points และ Corridor Range Line endpoints
- ทำให้ exposed shoulder `MAX RG` segment สร้าง `MAX QE` block ได้ แม้ endpoint นั้นไม่ได้เป็น side label ใน Diagram
- bump Safety Block signature เป็น `safety-block-v8` เพื่อ stale snapshot เก่าและ auto execute ใหม่
- อัปเดต root `SafetyRule.md`, [[Agentic/safety/safety-rule|Safety Rule mirror]], และ [[Agentic/safety/changelog|Safety changelog]]

## 2026-06-17 | safety | chart-true AZ/DF source alignment
- ล็อก Safety AZ/DF ให้มาจาก shared chart-true direction model จาก endpoint จริงของ corridor
- เพิ่ม endpoint offset/base DF ให้ Corridor Range Line row เพื่อให้ Safety Block และ Safety-T ไม่ต้อง nearest-match จาก AZ
- ตัด fallback nearest DF mapping ออกจาก Safety Block table/Safety-T coverage path
- อัปเดต root `SafetyRule.md`, [[Agentic/safety/safety-rule|Safety Rule mirror]], และ [[Agentic/safety/changelog|Safety changelog]]

## 2026-06-17 | safety | AOL source clarification
- ระบุชัดว่า Safety AOL/GTL direction มาจาก bearing FP/gun → Safety Center ที่ปัดเต็ม 100 เท่านั้น
- projection ใช้กำหนดแค่ endpoint ของเส้น GTL และห้าม reset AOL เป็น `0`
- invalid rounded AOL ต้อง clear/skip corridor ไม่ fallback ไป persisted AOL หรือ `0`
- อัปเดต root `SafetyRule.md`, [[Agentic/safety/safety-rule|Safety Rule mirror]], และ [[Agentic/safety/changelog|Safety changelog]]

## 2026-06-16 | safety | GTL projected aim point
- รวมแกน visual และ compute ให้ใช้ Rounded GTL Ray เดียวกัน
- เปลี่ยน Safety Center เป็น polygon centroid ของ sorted safety corners และ fallback เป็น average center เฉพาะกรณี polygon invalid
- เส้น GTL ที่เห็นบน Chart จบที่ projected GTL Aim Point บน rounded ray ไม่ใช่จบที่ Safety Center โดยตรง
- อัปเดต root `SafetyRule.md`, [[Agentic/safety/safety-rule|Safety Rule mirror]], และ [[Agentic/safety/changelog|Safety changelog]]

## 2026-06-16 | safety | Safety-T segment envelope
- แก้ Safety-T ให้ assign `MAX QE`, `MIN QE`, และ `MIN TI` ทีละ adjacent DF segment จาก executed range-line row ที่ครอบ segment นั้นจริง
- ตัด bounded-gap fill ออกจาก source หลัก เพื่อไม่ให้ block ข้างเคียงเติมช่องที่ตัวเองไม่ได้ครอบ
- กำหนด controlling value ต่อ segment: `MAX QE` ใช้ค่าต่ำกว่า, `MIN QE` ใช้ค่าสูงกว่า, `MIN TI` ใช้ row เดียวกับ controlling `MIN RG`
- อัปเดต root `SafetyRule.md`, [[Agentic/safety/safety-rule|Safety Rule mirror]], และ [[Agentic/safety/changelog|Safety changelog]]

## 2026-06-16 | safety | right-panel L/R visual scale
- แก้ right-panel Safety Diagram ให้วาดความกว้างกล่องจาก displayed `L/R` mil offsets (`leftDiff/rightDiff`) ไม่ใช้ raw `leftD/rightD`
- คง Chart overlay และ saved corridor geometry เป็น raw GTL coordinates เดิม
- ทำให้กล่อง `L 0116` แคบกว่า `L 0124` ตามตัวเลขที่ operator อ่านจริง

## 2026-06-16 | safety | Safety-T bounded gap fill
- เติมช่องแหว่งภายใน row `MAX QE`, `MIN QE`, `MIN TI` เมื่อช่องนั้นถูกคั่นด้วย block ที่ถูกต้องทั้งซ้ายและขวา
- แก้เคส `MAX QE` ขาดช่วงกลาง envelope แม้ DF row มี safe interval ต่อเนื่อง

## 2026-06-16 | safety | Safety-T diagram DF row restore
- แก้ Safety-T ให้ DF row กลับไปใช้ final DF (`= ####`) จาก side stack ใน Safety Diagram
- ใช้ Corridor Range Lines เฉพาะเพื่อเลือกช่วง center-to-center ที่ `MAX QE`, `MIN QE`, `MIN TI` ต้องคร่อม
- ป้องกัน chart-true boundary endpoints แตก DF row เป็น cell เยอะเกินจน Safety-T เพี้ยน

## 2026-06-16 | safety | chart-true direction scale
- แก้ Safety Diagram/Range Lines ให้คำนวณ `AZ/DF/L/R` จาก `atan2(d, r) * 6400 / (2π)` แทน fixed `×10`
- คง geometry กล่องใน Chart/Diagram เป็น raw `r0/r1/leftD/rightD` เดิม
- bump Safety Block signature เป็น `safety-block-v6` เพื่อ stale snapshot เก่าที่ใช้ fixed-scale model
- อัปเดต root `SafetyRule.md`, [[Agentic/safety/safety-rule|Safety Rule mirror]], และ [[Agentic/safety/changelog|Safety changelog]]

## 2026-06-16 | safety | shape offset x10 display scale
- แก้ Safety Diagram/Range Lines ให้แปลง `leftD/rightD` เป็น mil ด้วย `×10` ก่อนใช้แสดง `L/R`, `AZ`, `DF`
- คง geometry ของกล่องและ Chart corridor เป็น raw `leftD/rightD` เดิม ไม่เปลี่ยนรูปทรง
- bump Safety Block signature เป็น `safety-block-v5` เพื่อ stale snapshot เก่าที่ใช้ scale x1
- อัปเดต root `SafetyRule.md`, [[Agentic/safety/safety-rule|Safety Rule mirror]], และ [[Agentic/safety/changelog|Safety changelog]]

## 2026-06-16 | ui/rule | Primary CHG range highlight
- เปลี่ยน CHG in-range indicator จาก highlight ทั้ง record เป็น marker หน้า record `✓ RG Matched`
- คง highlight ค่า `Chart Range` ใน header เมื่อมี chart ที่อยู่ในระยะยิง และคงสีเขียวอ่อนของ label/value angle ที่ match
- อัปเดต root/mirror Fire Mission Processing rule

## 2026-06-14 | safety | visible DFT controls envelope
- แก้ Safety diagram/Safety-T ให้ใช้เฉพาะ Cell 12 `DFT` ที่แสดงจริงในการสร้าง final DF envelope
- ตัด hidden `rawDrift` จาก row ที่ DFT เป็น `—` เพื่อไม่ให้ safe envelope แคบหรือเลื่อนผิดจาก Safety Block
- อัปเดต root `SafetyRule.md`, [[Agentic/safety/safety-rule|Safety Rule mirror]], และ [[Agentic/safety/changelog|Safety changelog]]

## 2026-06-14 | ui/rule | Primary CHG selected display
- แก้ปุ่ม `CHG` ใน `PRIMARY COMPUTATION` ให้แสดง `Select` เฉพาะก่อนเลือก charge และแสดง `CHG X` หลังเลือกแล้ว
- คง behavior กดได้ทั้งกล่องและเปิด modal `Select Chart | Chart Range : <CHT RANGE>`

## 2026-06-14 | safety | visual GTL exact centroid
- แก้เส้น GTL ที่มองเห็นใน Safety Chart ให้ลากจาก Firing Point ไปจบที่ centroid จริงของ safety corners โดยไม่ใช้มุมที่ปัดแล้ว
- คงกฎคำนวณ corridor/AOL เป็น centroid bearing ที่ปัดเต็ม 100 mils
- อัปเดต root `SafetyRule.md`, [[Agentic/safety/safety-rule|Safety Rule mirror]], และ [[Agentic/safety/changelog|Safety changelog]]

## 2026-06-14 | safety | modal header formation line
- ย้าย `Location / Grid / Alt / CHG / AOL` ไปอยู่ใน header ของ Hub Safety detail modal ข้าง `▶ SAFETY`
- ซ่อน formation line เดิมใน body ของ SafetyPanel เมื่อเปิดจาก Hub เพื่อไม่ให้แสดงซ้ำ
- อัปเดต root `SafetyRule.md`, [[Agentic/safety/safety-rule|Safety Rule mirror]], และ [[Agentic/safety/changelog|Safety changelog]]

## 2026-06-14 | ui/rule | Primary target gate and CHG modal
- เพิ่ม target gate ของ `PRIMARY COMPUTATION`: ถ้าไม่มี active target/CFF ให้แสดงเฉพาะ `SELECT TARGET FOR FIRE MISSION PROCESSING`
- เปลี่ยน `CHG` จาก selector กว้างเป็น compact button ที่กดได้ทั้งกล่อง แสดงเฉพาะ `CHG` / `Select` และเปิด modal `Select Chart | Chart Range : <CHT RANGE>`
- modal CHG แสดง range แยก `Low Angle` / `High Angle` จาก Table F curve 0/1 จัดคอลัมน์ตรงกันทุก record และคง default CHG gate เดิมหลังเลือก target

## 2026-06-14 | safety | remove manual AOL
- ตัดระบบ Safety manual AOL ออกจาก UI/runtime ให้กลับไปใช้ centroid GTL ปัดเต็ม 100 เสมอ
- strip field เก่า `aolModeByPoint` และ `manualAolByPoint` เมื่อ save Safety config รอบถัดไป
- อัปเดต root `SafetyRule.md`, [[Agentic/safety/safety-rule|Safety Rule mirror]], และ [[Agentic/safety/changelog|Safety changelog]]

## 2026-06-14 | ui/rule | Primary CHG gate
- เพิ่ม default gate ของ `PRIMARY COMPUTATION`: ก่อนเลือก `CHG` enable เฉพาะ `Firing Unit` และ `CHG`; glow เฉพาะ `CHG` กับ `CHT RG/CHT RANGE`
- เปลี่ยน `CHG` เป็น custom selector ที่แสดง range `min-max` จาก Table F เป็นสีเทาอ่อน
- อัปเดต `FireMissionProcessing.md` และ [[Agentic/fire-mission-processing|Agentic Fire Mission Processing]]

## 2026-06-14 | safety | Manual AOL drives GTL
- แก้ Safety `MANUAL` AOL ให้ลากเส้น GTL และสร้าง corridor boxes ตาม AOL ที่กรอก ไม่ลากเข้า centroid
- ย้ำ `AUTO` mode ให้คำนวณ GTL/corridor จาก centroid ปัจจุบันเสมอ ไม่ใช้ persisted/manual diagram เก่า
- ปรับ Classic/Hub diagram recompute path ให้ส่ง active AOL เข้า `computeSafetyDiagram`
- อัปเดต root `SafetyRule.md`, [[Agentic/safety/safety-rule|Safety Rule mirror]], และ [[Agentic/safety/changelog|Safety changelog]]

## 2026-06-14 | safety | AOL redraw and recalculate on change
- ปรับ Safety AOL `AUTO/MANUAL` ให้ redraw diagram labels และ recalculate Safety Block/Safety-T ทันทีหลัง save โดยใช้ local AOL override ไม่ต้องรอ scenario reload
- reset auto-execute guard เมื่อ AOL เปลี่ยน เพื่อให้ stale Safety Block auto-execute ด้วยค่า AOL ใหม่
- อัปเดต root `SafetyRule.md`, [[Agentic/safety/safety-rule|Safety Rule mirror]], และ [[Agentic/safety/changelog|Safety changelog]]

## 2026-06-14 | ui/rule | Primary Initial Fire Data action placement
- ย้ายปุ่มเปิด detail ของ `PRIMARY COMPUTATION` จาก header ลงในพื้นที่ว่างใต้แถว `RK/TK/DK` ของ correction selector
- เปลี่ยน label ปุ่มเป็น `INITIAL FIRE DATA` แทน `DETAIL` / `Initiate Fire Data`
- อัปเดต `FireMissionProcessing.md` และ [[Agentic/fire-mission-processing|Agentic Fire Mission Processing]]

## 2026-06-14 | fix/rule | Cancel Fire Order clears Record of Fire
- แก้ `DELETE /missions/:id/fire-order` ให้ลบ `MissionRound` และส่ง `deletedRoundIds`/`worksheetSyncRequired` เมื่อ Fire Order ที่ยกเลิกเป็น Fire Order สุดท้ายของ mission
- ถ้ายังมี Fire Order ของ FP อื่นอยู่ route จะคง `MissionRound` และส่ง warning เพราะ record ยังไม่มี per-FP owner ใน schema ปัจจุบัน
- อัปเดต root/mirror `cleardata.md`, `FireMissionProcessing.md`, และ `firingsheet.md`

## 2026-06-14 | safety | AOL Auto/Manual mode
- เพิ่ม Safety AOL mode แบบ per Firing Point: `AUTO` ใช้ FP → Safety Area centroid ปัดเต็ม 100 mils, `MANUAL` ใช้ค่า operator ปัดเต็ม 100 mils
- ปรับ Classic Safety, Hub active FP, และ Safety header ให้ manual AOL ไม่ถูก centroid overwrite จนกว่าจะกลับเป็น `AUTO`
- อัปเดต root `SafetyRule.md`, [[Agentic/safety/safety-rule|Safety Rule mirror]], และ [[Agentic/safety/changelog|Safety changelog]]

## 2026-06-14 | fix/rule | Existing action cleanup binding
- ผูก cleanup/audit เข้ากับปุ่ม action เดิม: round delete ส่ง `worksheetSyncRequired`, Fire Order/CFF delete ส่ง `deletedCounts`/warnings/orphan candidates, และ direct Met delete guard references ด้วย `409 MET_RECORD_IN_USE`
- frontend reload mission/sheets แล้ว trigger worksheet rebuild จาก builder เดิมหลังลบ saved round โดยไม่ partial clear row และไม่ overwrite Special/M17 snapshot sheets
- อัปเดต root/mirror `cleardata.md`, `FireMissionProcessing.md`, `firingsheet.md`, และ `metsection.md`

## 2026-06-14 | docs/rule | Clear Data / DB bloat audit
- สร้าง root `cleardata.md` เป็น rule/analysis page สำหรับ Delete Record, stale Worksheet/Firing Sheet, cleanup owner map, และ DB bloat risk
- เพิ่ม mirror [[Agentic/cleardata|Clear Data / DB Bloat Audit Rule]] พร้อม checklist และ cleanup discipline
- อัปเดต [[Agentic/schema|Agentic Schema]], `AGENTS.md`, `CLAUDE.md`, [[Agentic/00-overview|Agentic Overview]], และ [[index|FDC Wiki Index]]

## 2026-06-14 | data/import | Bulk Table K CHG 1-5/3P/4P
- เพิ่ม/ปรับ `Table K` source CSV สำหรับ `CHG 1`, `CHG 2`, `CHG 3`, `CHG 3P`, `CHG 4`, `CHG 4P`, และ `CHG 5`
- Map `CHG 3s` เป็น `CHG 3P` และ `CHG4s` เป็น `CHG 4P`; ใช้ explicit `Curve` โดย rows ก่อน `HA` = `0`, หลัง `HA` = `1`
- คง `CHG 6` และ `CHG 7` Table K เดิม; อัปเดต root `firetableimport.md` และ [[Agentic/firetableimport|Agentic Fire Table Import Rule]] ให้ Table K ครบทุก supported M1 charge

## 2026-06-14 | ui/rule | MET Message header removal
- ลบ visible header `MET MESSAGE INDEX` และ `DA FORM 3677` ออกจาก MET MESSAGE workspace ใน MET modal
- คง split panel, record list, detail panel, และ panel footers เดิม
- อัปเดต root `metsection.md` และ [[Agentic/metsection|Agentic Met Section Rule]]

## 2026-06-14 | ui/rule | MET modal CHG and hover
- เพิ่ม `CHG` ใน saved worksheet record rows ของ MET modal ทุก mode: `CONC`, `MET+VE`, และ `SUB`
- เพิ่มความสว่างของ hover effect ใน MET modal record rows และ Met Message rows ให้เห็น row ที่ชี้อยู่ชัดขึ้น
- อัปเดต root `metsection.md` และ [[Agentic/metsection|Agentic Met Section Rule]]

## 2026-06-14 | safety | Safety Block VI sign fix
- แก้ Safety Block Cell 7 `VI` ให้ใช้ `selected safety ALT - firing unit ALT` ให้ตรงกับ Primary Computation `targetAltitude - gunAltitude`
- bump Safety Block signature เป็น `safety-block-v4` เพื่อให้ snapshot เก่าที่ทำ VI/QE ผิดกลายเป็น stale และ auto execute ใหม่
- อัปเดต root `SafetyRule.md`, [[Agentic/safety/safety-rule|Safety Rule mirror]], และ [[Agentic/safety/changelog|Safety changelog]]

## 2026-06-12 | fix/rule | Primary Correction factor-only output
- ปรับ `PRIMARY COMPUTATION` ให้ correction ที่ใช้ยิงจริงเป็น `RK/TK/DK` เสมอ รวม Precision, Met To Target, และ Met + VE
- ซ่อน `TOT CORR` จาก Primary row และ Hub `CORRECTION` report แต่คง field total corrections ใน record payload
- อัปเดต `FireMissionProcessing.md` และ [[Agentic/fire-mission-processing|Agentic Fire Mission Processing]]

## 2026-06-12 | ui/rule | POS CORR numeric DDL and MET modal ordering
- เปลี่ยน `POS CORR` DDL ใน Hub `CORRECTION` panel ให้แสดง `CHG 7 | DF R 8.9 | VE -33.2 | FZ +0.1` โดยแยกสีตัวเลข และยังคง comment box value ขวาสุดสีเทาอ่อน
- MET modal record lists เรียงใหม่สุดอยู่บนสุด ทั้ง worksheet records และ DA Form 3677 Met Message records
- เมื่อ `Compute`/save worksheet ใน MET modal สำเร็จ ต้องเปิด worksheet detail ของ record ที่เพิ่งคำนวณทันที
- อัปเดต root `metsection.md` และ [[Agentic/metsection|Agentic Met Section Rule]]

## 2026-06-12 | safety | Safety-T unsafe red pulse
- เพิ่ม unsafe verdict ใน Safety-T เมื่อ `DEFL/QE` อยู่นอก safe envelope
- `DEFL OUT` pulse สีแดงที่ DF boundary ใกล้สุด; `QE LOW/HIGH` pulse สีแดงที่ interval พร้อม `MIN QE/MAX QE` ที่คุมค่า
- ข้อความ reason เป็น strip สั้น ไม่ glow และไม่เปลี่ยน geometry/snapshot/persisted data
- อัปเดต root `SafetyRule.md`, [[Agentic/safety/safety-rule|Safety Rule mirror]], และ [[Agentic/safety/changelog|Safety changelog]]

## 2026-06-12 | ui/rule | Hub Correction comment-aware DDL
- เปลี่ยน `POS CORR` และ `Met Message` DDL ใน Hub `CORRECTION` panel เป็น custom selector เพื่อแสดง main value ด้านซ้าย และ comment box value ด้านขวาสุดสีเทาอ่อน
- `POS CORR` อ่าน comment จาก saved Concurrent worksheet `computeMeta.comment`; `Met Message` อ่าน comment จาก `metData.comment`
- อัปเดต root `metsection.md` และ [[Agentic/metsection|Agentic Met Section Rule]]

## 2026-06-12 | ui/rule | POS CORR DDL comment display
- เพิ่ม comment จาก saved Concurrent worksheet (`computeMeta.comment`) ต่อท้าย option ใน `POS CORR` DDL ของ Hub `CORRECTION` panel
- รูปแบบยังคง `CHG N | POS DF ... | POS VE ... | POS FZ ...` และ append comment เมื่อมีค่า
- อัปเดต root `metsection.md` และ [[Agentic/metsection|Agentic Met Section Rule]]

## 2026-06-12 | feature/rule | CORRECTION panel POS CORR selector
- เปลี่ยน Hub `CORRECTION` panel > `Met To Target` ให้เลือก saved Concurrent Met เป็น `POS CORR` แทนการคำนวณ CONC สดจาก `CONC MET` message
- `POS CORR` DDL แสดง `CHG N | POS DF <display> | POS VE <display> | POS FZ <display>` และ `SUBS MET` selector เปลี่ยนเป็น `Met Message`
- Compute path สร้างเฉพาะ Subsequent/Met-to-target record จาก selected POS CORR + raw Met Message; delete Met To Target ไม่ลบ POS CORR source
- อัปเดต `metsection.md`, [[Agentic/metsection|Agentic Met Section Rule]], `FireMissionProcessing.md`, และ [[Agentic/fire-mission-processing|Fire Mission Processing Rule]]

## 2026-06-12 | data/import | CHG 7 Table K
- เพิ่ม `105mm_Charge7_TableK.csv` เป็น source CSV ใหม่ 27 rows สำหรับ `CHT RG,HEIGHT_TRAJECTORY_BASE_M,Curve`
- ใช้ explicit `Curve`: low-angle rows `curve = 0`, high-angle rows `curve = 1`
- อัปเดต root `firetableimport.md` และ [[Agentic/firetableimport|Agentic Fire Table Import Rule]] ให้ Table K ครอบคลุม `CHG 1`, `CHG 6`, และ `CHG 7`

## 2026-06-12 | feature/rule | Hub Special Correction correction-source selector
- เพิ่ม source selector ใต้ Hub `SPECIAL CORRECTION`: `NO CORR / REG CORR / MET CORR` พร้อม subtype `MET + VE / SUBS MET`
- `NO CORR` ไม่ใช้ RG/DF/FZ correction, `REG CORR` ใช้ Precision Registration `RK/TK/DK`, `MET + VE` คำนวณจาก raw Met Message รายปืน, และ `SUBS MET` ใช้ saved Concurrent POS source + raw Met Message
- ปรับ `MET + VE` ใน Special Correction ให้หา met line จาก `CHT RG -> Table K -> Table B` และบันทึก correction policy ลง snapshot สำหรับ restore
- อัปเดต [[TC-3-09.81/ch18-special-correction|Ch.18 Special Correction]], root `metsection.md`, และ [[Agentic/metsection|Agentic Met Section Rule]]

## 2026-06-12 | fix/rule | Primary Correction selector stale restore guard
- แก้ `PRIMARY COMPUTATION` Correction DDL ที่เลือกแล้วเด้งกลับ default จาก stale setup/computedData reload
- เพิ่ม dirty guard ให้ local correction selection ชนะ stale restore จนกว่า mission/FP/setup/fireOrder context เปลี่ยนจริง
- อัปเดต `FireMissionProcessing.md` และ [[Agentic/fire-mission-processing|Agentic Fire Mission Processing]]

## 2026-06-12 | safety | Safety-T live CHG + box-only glow
- ให้ Hub Safety-T live preview ใช้ Primary Computation CHG ก่อน saved charge และ auto execute/load snapshot ของ `Firing Point + CHG` ใหม่เมื่อ CHG เปลี่ยน
- เพิ่ม CHG เข้า fire-solution highlight gate เพื่อกัน highlight ผิด snapshot
- ปรับ highlight ให้เรืองเฉพาะกล่อง ไม่ใส่ text glow/shadow บนตัวเลข
- อัปเดต root `SafetyRule.md`, [[Agentic/safety/safety-rule|Safety Rule mirror]], และ [[Agentic/safety/changelog|Safety changelog]]

## 2026-06-11 | safety | Safety-T fire-value highlight
- เพิ่ม Safety-T live highlight จาก Primary Computation `DEFL ที่ใช้ยิง` และ `QE`
- ถ้า DEFL อยู่ใน adjacent DF interval และ QE อยู่ในช่วง `MIN QE` ถึง `MAX QE` ของ interval นั้น จะ pulse สีเขียวที่ DF endpoints, `MAX QE`, และ `MIN QE`
- อัปเดต root `SafetyRule.md`, [[Agentic/safety/safety-rule|Safety Rule mirror]], และ [[Agentic/safety/changelog|Safety changelog]]

## 2026-06-11 | data/import | CHG 1 Table K
- เพิ่ม `105mm_Charge1_TableK.csv` เป็น source CSV ใหม่ 10 rows สำหรับ `CHT RG,HEIGHT_TRAJECTORY_BASE_M,Curve`
- ใช้ explicit `Curve`: low-angle rows `curve = 0`, high-angle rows `curve = 1`
- อัปเดต root `firetableimport.md` และ [[Agentic/firetableimport|Agentic Fire Table Import Rule]] ให้ Table K ครอบคลุม `CHG 1` และ `CHG 6`

## 2026-06-11 | safety | Safety-T live RK refresh
- เพิ่ม Hub Safety-T preview auto-execute เมื่อ Primary Computation RK context เปลี่ยนและ snapshot ของ `Firing Point + CHG` missing/stale
- ใช้ path เดียวกับ Classic Safety Block Execute เพื่อบันทึก snapshot ใหม่ใน `safety_block_executions` แล้ว refresh scenario ให้ Safety-T เปลี่ยนตาม RK อัตโนมัติ
- อัปเดต root `SafetyRule.md`, [[Agentic/safety/safety-rule|Safety Rule mirror]], และ [[Agentic/safety/changelog|Safety changelog]]

## 2026-06-11 | compute/rule | MET+VE met line from Table K/B
- เปลี่ยน MET+VE compute ให้หา `metLineNumber` จาก `CHT RG -> Table K HEIGHT_TRAJECTORY_BASE_M -> Table B MET_LINE` แทน hidden fallback `LINE NO 03`
- Table K ใช้ interpolation ตาม curve ของ worksheet; Table B ใช้ ceiling row แรกที่ `HEIGHT_TRAJECTORY_BASE_M >= ค่า K`
- บันทึก evidence ใน `computeMeta.metLineSource = "tableK-tableB"` และ `computeMeta.metLineLookup`; ถ้า Table B/K หายหรือ lookup ไม่ได้ให้หยุด compute ด้วย error ชัดเจน
- อัปเดต root `metsection.md` และ [[Agentic/metsection|Agentic Met Section Rule]]

## 2026-06-11 | data/import | CHG 6 Table K
- เพิ่ม `105mm_Charge6_TableK.csv` เป็น source CSV ใหม่ 22 rows สำหรับ `CHT RG,HEIGHT_TRAJECTORY_BASE_M,Curve`
- เพิ่ม seed parser/import สำหรับ `tableType = K` และเปิด Firing Table viewer tab/labels สำหรับ Table K
- อัปเดต root `firetableimport.md` และ [[Agentic/firetableimport|Agentic Fire Table Import Rule]]

## 2026-06-11 | data/import | M1 Table B import
- เพิ่ม `105mm_Charge{1,2,3,3P,4,4P,5,6,7}_TableB.csv` เป็น source CSV แบบ static 16 rows สำหรับ `MET_LINE,HEIGHT_TRAJECTORY_BASE_M`
- เพิ่ม seed parser/import สำหรับ `tableType = B` และเปิด Firing Table viewer tab/labels สำหรับ Table B
- อัปเดต root `firetableimport.md` และ [[Agentic/firetableimport|Agentic Fire Table Import Rule]]

## 2026-06-11 | ui | Met Message DDL comments
- เปลี่ยน DDL เลือก `Met Message` ใน `MetCorrectionPanel` เป็น custom dropdown เพื่อแสดง `metData.comment` ของแต่ละ record เป็น secondary text สีเทาอ่อน
- คง selector value เป็น Met Message id เดิม ไม่เปลี่ยน API/schema/save payload
- อัปเดต root `metsection.md` และ [[Agentic/metsection|Agentic Met Section Rule]]

## 2026-06-11 | fix | MET+VE save 413 PayloadTooLargeError (root cause)
- พบสาเหตุจริงที่ MET+VE/Subsequent `บันทึกไม่ได้`: backend ใช้ `express.json()` default limit 100kb แต่ MET record payload (`computeResult` + `computeMeta`) ฝัง DA4200 evidence + Lazy Z `diagramSvg` ทำให้ body เกิน 100kb → POST `/met-records` ตอบ `413 PayloadTooLargeError` (body เป็น HTML จึงไม่มี `.error` ให้ frontend แสดง)
- วัดจริงใน DB: subsequent record ใหญ่สุด ~109,622 bytes, concurrent ~99,360, metVE ~71,838; diagramSvg ถูกฝังซ้ำ 3 ที่ใน `computeMeta` (`totalCorrections`, `metVeTotals`, `lazyZSnapshot`)
- แก้: `backend/src/index.js` ตั้ง `express.json({ limit: '10mb' })` + `express.urlencoded({ limit: '10mb' })`; reproduce 413 ก่อนแก้และยืนยันหายหลังแก้ (เหลือ 401 auth เท่านั้น = body ผ่าน parser แล้ว)
- หมายเหตุ: สอง fix ก่อนหน้าวันนี้ (save visibility, save stability) แก้ render-loop/null-handling ไม่ใช่ payload size จึงไม่หาย
- อัปเดต root `metsection.md` และ [[Agentic/metsection|Agentic Met Section Rule]]

## 2026-06-11 | fix | MET+VE save visibility
- ล็อก MET workspace modal/right pane เป็น bounded `h-full/min-h-0/overflow-hidden` เพื่อให้ footer `Compute`/save ของ `MET+VE` ไม่หลุดใต้ viewport หลังเพิ่ม `COMPUTER MET MESSAGE` footer
- เปลี่ยน hidden DA4200 reporter จาก `display:none` เป็น offscreen mounted reporter และเพิ่ม watchdog ถ้า reporter ไม่ส่งค่ากลับมา
- หลัง save สำเร็จให้เปิด worksheet detail ของ Met record ที่เพิ่งสร้างทันทีเพื่อยืนยันว่า record ถูกบันทึกแล้ว
- อัปเดต root `metsection.md` และ [[Agentic/metsection|Agentic Met Section Rule]]

## 2026-06-11 | fix | MET+VE save stability
- แก้ DA4200 total-correction reporter ไม่ให้ใช้ volatile `lazyZSnapshot.savedAt` / SVG ใน change signature เพื่อตัด save/re-render loop ของ `MET+VE`
- ปรับ Met Record save path ให้ถือ `null` response เป็น failure และส่งต่อ backend error แทนการแสดง success ผิดพลาด
- อัปเดต root `metsection.md` และ [[Agentic/metsection|Agentic Met Section Rule]]

## 2026-06-11 | ui | Met Message Index panel footers
- ปรับ modal `MET MESSAGE INDEX` ให้ footer แยกตาม panel: left record-list panel มี `เพิ่ม Met Message`
- เพิ่มปุ่ม `Copy` ใน footer ของ right `COMPUTER MET MESSAGE` detail panel โดย copy packed rows แบบเดียวกับ DA Form 3677 form
- อัปเดต root `metsection.md` และ [[Agentic/metsection|Agentic Met Section Rule]]

## 2026-06-11 | ui | Met Message per-panel footers
- ย้ายปุ่ม `Copy` เข้า footer ของ panel `COMPUTER MET MESSAGE`
- แยก form actions เป็น panel footer: `COMPUTER MET MESSAGE` สำหรับ copy และ `LINE DETAIL` สำหรับ `ล้าง` / `สุ่มค่า` / `บันทึก`
- อัปเดต root `metsection.md` และ [[Agentic/metsection|Agentic Met Section Rule]]

## 2026-06-11 | ui | Met Message random scope and clipboard copy
- จำกัด `สุ่มค่า` ของ DA Form 3677 / Met Message ให้เติม line detail เฉพาะ line no `00`-`06`
- เพิ่มปุ่ม `Copy to clipboard` ที่ action row และ copy packed rows แบบ `xxxxxx xxxxxx` สำหรับ A/B, C/D, แล้วตามด้วย lines `00`-`06`
- อัปเดต root `metsection.md` และ [[Agentic/metsection|Agentic Met Section Rule]]

## 2026-06-10 | fire mission processing | CFF/TGT Unit-FP fire order ownership
- ปรับ rule ให้ CFF/TGT หนึ่งหมายเลขเป้าหมายออก Fire Order ได้หลายที่ตั้งยิง โดยแยก canonical ด้วย `missionId + firingPointId`
- เพิ่มกติกา `MissionFiringPointSetup.controls.issuedFireOrder` เป็น source หลักของ Active FP และให้ `mission.fireOrder` เป็น latest/legacy compatibility
- อัปเดต `FireMissionProcessing.md`, `TC/wiki/Agentic/fire-mission-processing.md`, `firingsheet.md`, และ `TC/wiki/Agentic/firing-sheet.md`; `npm run build` ผ่าน โดยยังมี Vite chunk warning เดิม

## 2026-06-10 | compute/rule | MET live CAS fallback
- เพิ่ม fallback คำนวณ CAS สดใน `MET + VE` และ `SUBSEQUENT MET` จาก `VI`, worksheet range, และ Table G `CSF+/CSF-` เมื่อ selected CFF/target ไม่มี carried CAS
- CAS precedence คือ carried CAS -> computed live CAS -> Registration fallback และ DA4200 Cell 85 แสดง CAS source ใน comment box
- อัปเดต `metsection.md` และ [[Agentic/metsection|Agentic Met Section Rule]]

## 2026-06-10 | ui | Chart Preview selected label scale normalization
- คืน coordinate tag บน canvas ของ left-click selected point แบบ compact tactical
- ยกเลิก behavior ที่ทำให้ชื่อ plot และเลขความสูงของ selected object ขยาย/มี halo ตอนคลิก โดยยังคง selected marker highlight

## 2026-06-10 | ui | Chart Preview selected point duplicate label removal
- ลบ label box/เลขพิกัดบน canvas ของ left-click selected point เพื่อไม่ให้ซ้ำกับ `GRID E N` ใน comment box
- คง marker/crosshair และปุ่ม `บันทึก` ของ selected point ไว้ โดยไม่เปลี่ยน coordinate math หรือ save flow

## 2026-06-10 | ui/rule | MET+VE FP to TGT range basis
- ปรับ `MET + VE` worksheet ให้เลือก `FIRING UNIT`, `FP`, `TGT LIST`, และ `MET MESSAGE` ก่อน compute
- `TGT LIST` ใช้ CFF target list และ CHT RG ของ DA4200 Cell `3/87/89` ใช้ระยะ `selected FP -> selected TGT` เป็นหลัก โดย saved range เป็น fallback เฉพาะ legacy/incomplete geometry
- อัปเดต `metsection.md` และ [[Agentic/metsection|Agentic Met Section Rule]]

## 2026-06-10 | ui | Chart Preview selected labels restored
- คืน annotation/ตัวเลขบน canvas ของ selected object ให้แสดงต่อขณะเปิด selected detail box
- เพิ่ม `GRID E N` แบบ read-only ในหัว target/position comment box เพื่อให้เลขพิกัดยังเห็นชัดหลังเปิดกล่อง

## 2026-06-10 | ui | Chart Preview selected entity label toggle
- เมื่อคลิกจุด plot แล้ว selected detail box แสดงอยู่ ให้ซ่อน annotation/ตัวเลขเดิมของจุดนั้นบน canvas โดยคง marker/crosshair ไว้
- ใช้ behavior เดียวกันทั้ง Chart Preview ปกติและ Safety Preview เพื่อลด label ซ้อนทับ

## 2026-06-10 | ui/rule | MET MESSAGE detail de-duplication
- ตัดคำอธิบายซ้ำใต้ group label ใน `COMPUTER MET MESSAGE` detail ให้เหลือ label + packed value โดยใช้สีตัดกันแทน
- อัปเดต `metsection.md` และ [[Agentic/metsection|Agentic Met Section Rule]]

## 2026-06-10 | ui | Chart Preview compact point comment inputs
- ลด target comment box หลัง left-click selected point ให้เหลือ input เฉพาะ `ชื่อ`, `E`, `N`, และ `สูง`
- ปรับความกว้าง target/position comment box เป็น compact layout เดียวกัน โดยไม่เปลี่ยน save payload หรือ coordinate math

## 2026-06-10 | ui/rule | MET MESSAGE single-line records
- ปรับ `MET MESSAGE` workspace ให้แบ่งพื้นที่ 70/30: ซ้ายเป็น single-line record list พร้อม comment/edit/delete, ขวาเป็น selected `COMPUTER MET MESSAGE`
- อัปเดต `metsection.md` และ [[Agentic/metsection|Agentic Met Section Rule]]

## 2026-06-10 | ui | Chart Preview solid tactical comment boxes
- เปลี่ยน target/position comment box และ selected object comment box ให้ใช้พื้น `bg-fdc-panel` ทึบแทนพื้นโปร่งแสง
- เพิ่ม border/ring/shadow แบบ tactical เพื่อแยกกล่องจาก grid โดยไม่เปลี่ยนพิกัดหรือ save flow

## 2026-06-10 | ui | Chart Preview selected point comment footer
- เปลี่ยน left-click selected point overlay ให้เหลือปุ่ม `บันทึก` ปุ่มเดียว และซ่อน overlay เมื่อเปิด comment box
- ย้าย action ของ target/position comment box ไปไว้ footer เป็นปุ่มข้อความ `บันทึก` / `ยกเลิก` แทน icon ✓ / ✕

## 2026-06-10 | ui | Chart Preview selected point button density
- ขยายความกว้างปุ่มยืนยัน/ยกเลิกของ left-click selected point และลดความสูงให้เป็น control แนวนอนเตี้ย
- ลด padding ของกล่องปุ่มเป็น 2px และเลื่อนตำแหน่งปุ่มขึ้นใกล้ marker เพื่อลดระยะเลื่อนเมาส์

## 2026-06-10 | ui | Chart Preview selected point action persistence
- ปรับปุ่มยืนยัน/ยกเลิกของ left-click selected point ให้แสดงค้างจนกดใช้งาน ไม่หายระหว่างเลื่อนเมาส์จาก marker ไปที่ปุ่ม
- ขยาย hit target และ spacing ของปุ่ม selected point เป็น tactical dark/cyan/red control เพื่อลด miss-click

## 2026-06-10 | ui/rule | Primary Computation CHG selector labels
- เปลี่ยน label `Mission CHG` ใน `PRIMARY COMPUTATION` เป็น `CHG`
- ปรับ DDL CHG ใน Hub/Detail ให้แสดงชื่อสั้น `CHG 1` ถึง `CHG 7` โดยไม่เปลี่ยนค่า charge/table key จริง
- อัปเดต `FireMissionProcessing.md` และ [[Agentic/fire-mission-processing|Agentic Fire Mission Processing]]

## 2026-06-10 | ui/rule | MET detail toggle mode colors
- ปรับ detail toggle `CONC MET / SUBS MET` ให้ใช้สีประจำ mode เดียวกับ MET workspace: CONC = lime, SUB/SUBS = sky
- อัปเดต `metsection.md` และ [[Agentic/metsection|Agentic Met Section Rule]]

## 2026-06-10 | ui | Chart Preview selected coordinate padding
- เพิ่ม padding ของ selected coordinate label บน canvas ให้เลขพิกัดไม่ชิด/ล้นกรอบ
- ขยับปุ่มยืนยัน/ยกเลิกของ left-click point ลงใต้ label และซ่อน hover `GRID` tooltip ระหว่างเลือกจุดเพื่อลดการซ้อนทับ

## 2026-06-10 | ui/rule | MET workspace header cleanup
- ลบ `MET INDEX`, per-mode record-list headers (`CONCURRENT MET`, `RECORDS n`), และ duplicate record header ภายใน MET Correction Detail sheet
- ปรับ MET left mode index เป็น underline toggle เรียงรายการด้วยสี mode เดิมและ active transition ยื่นขวาเล็กน้อย
- เปลี่ยน MET worksheet modal title ให้รวม record mode + DTG เช่น `CORRECTION DETAIL — MET TO TARGET : SUBS MET 1018090669`
- อัปเดต `metsection.md` และ [[Agentic/metsection|Agentic Met Section Rule]]

## 2026-06-10 | ui | Chart Preview tactical object comment box bounds
- ปรับ selected object Comment Box ให้กลับเป็น tactical dark surface พร้อม cyan/lime contrast แทน light neutral
- ผูก top/right padding และขนาดกล่องกับ grid frame เพื่อให้อยู่ใน grid ไม่ล้นออกนอกกรอบ grid

## 2026-06-10 | ui | Chart Preview selected object comment box
- ย้าย selected object overlay ใน `FiringChart` ไปเป็น Comment Box ฝั่งขวาของ Chart Preview ด้วย top/right inset เท่ากัน
- ปรับพื้นหลังเป็น light neutral contrast กับ chart และจัด title/grid/action ให้อยู่กึ่งกลางแนวตั้งและแนวนอน

## 2026-06-10 | ui/rule | MET worksheet record detail modal
- เปลี่ยน saved MET worksheet record click ให้เปิด DA4200 เป็น modal overlay เหนือ MET workspace แทนการแทนที่ record browser ฝั่งขวา
- ปรับ modal ให้ใช้ Correction Detail layout และ `MetCorrectionDetail` renderer เดียวกับปุ่ม Detail ของ Correction ไม่ใช้ wrapper เฉพาะ MET
- ปิด sheet modal แล้วกลับสู่ MET record list/filter เดิม และยังคง flow `สร้าง Worksheet` เดิม
- อัปเดต `metsection.md` และ [[Agentic/metsection|Agentic Met Section Rule]]

## 2026-06-10 | fix/rule | DA4200 Cell 89 Entry RG table entry
- ปรับ DA4200 Cell 89 `ENTRY RG` ให้แสดง raw พร้อม table entry ที่ปัดเป็น 100 เช่น `6870(6900)` โดยค่าในวงเล็บใช้สีตัดเหมือน Cell 245 entry
- เปลี่ยน Table F และ Table I lookup ที่อ้าง Entry RG ให้ใช้ค่า rounded-to-100 จาก Cell 89 แทน raw value
- เพิ่ม evidence/comment box ให้แสดงทั้ง raw Entry RG และ table entry rounded-to-100
- อัปเดต `metsection.md` และ [[Agentic/metsection|Agentic Met Section Rule]]

## 2026-06-10 | fix/rule | CONC POS FUZE export from DA4200 cell 307
- แก้ export path ของ Concurrent Met ให้ refresh live `concurrentMetValues` จาก DA4200 sheet รอบล่าสุดก่อน save/autosave
- แก้ reporter ให้ส่งค่า cell 307 ซ้ำได้เมื่อ compute run ใหม่มีตัวเลขเท่าเดิม เพื่อไม่ให้ autosave ค้างหลัง silent compute
- ย้ำ rule ว่า `POS FZ` ของ Concurrent record ต้องมาจาก DA4200 Cell 307 ไม่ fallback ไปค่า stale จาก compute result/backend
- อัปเดต `metsection.md` และ [[Agentic/metsection|Agentic Met Section Rule]]

## 2026-06-10 | ui/rule | Subsequent Met selector prop temp input
- เพิ่มช่อง `TEMP` ข้าง DDL `CONCURRENT MET` ใน Subsequent Met selector row โดยผูกกับ propellant temperature input เดิมที่ใช้คำนวณ Table E
- แก้ Subsequent compute path ให้บันทึก `metData.propellantTempF` จากช่อง `TEMP` เพื่อให้ DA4200 Cell 210 และ Table E Cell 219 ใช้ค่าที่กรอกจริง
- แก้ TotalCorrections reporter ให้ส่งค่าใหม่ทุก compute run แม้ตัวเลขซ้ำ เพื่อไม่ให้ SUBSEQUENT MET autosave ค้างหลัง silent compute
- อัปเดต `metsection.md` และ [[Agentic/metsection|Agentic Met Section Rule]]

## 2026-06-10 | fix/rule | SUBS MET cell 230 sign from cell 228
- แก้ DA4200 `COMPUTATION OF VE (SUBSEQUENT MET)` Cell 230 ให้ใช้ `abs(Cell 226) x abs(Cell 228)` และยึดเครื่องหมายจาก filled value ของ Cell 228
- อัปเดต `metsection.md` และ [[Agentic/metsection|Agentic Met Section Rule]]

## 2026-06-10 | data | CHG 6 Table J replacement
- แทน `105mm_Charge6_TableJ.csv` ด้วยชุด Table J CHG 6 ที่ผู้ใช้ให้มา
- Header ใช้ `FS,MV DEC,MV INC,HW,TW,DEN DEC,DEN INC,TEMP DEC,TEMP INC,WT DEC,WT INC`
- Validate source CSV ได้ 59 data rows (`FS 0-58`) และไม่มี Curve column; seed parser default `curve=0`

## 2026-06-10 | fix/rule | DA4200 Cell 245 Table J floor entry
- ปรับ DA4200 `MET FUZE CORRECTION` Cell 245 ให้แสดง `ADJ TI` จริงพร้อม entry ที่ตัดเศษลง เช่น `FS@ADJ EL(363) = 25.8(25)`
- Table J fuze correction lookup ใช้ entry จำนวนเต็มจาก Cell 245 ด้วย floor-only rule ไม่ใช้ค่า decimal ไป interpolate
- Product cells ของ MET FUZE CORRECTION แสดงผลเป็นทศนิยม 3 ตำแหน่ง และคงเครื่องหมายตาม Unit Correction
- อัปเดต `metsection.md` และ [[Agentic/metsection|Agentic Met Section Rule]]

## 2026-06-10 | fix/rule | Table J source-order display lock
- Supersedes confusing Table J display order: Table J source order is authoritative across DB object order, Firing Table viewer, export/debug display, and docs
- ปรับ Firing Table viewer ให้แสดง Table J เป็น `FS, MV DEC, MV INC, HW, TW, DEN DEC, DEN INC, TEMP DEC, TEMP INC, WT DEC, WT INC`
- ปรับ `parseJ` object insertion order ให้ `fs_dens_*` มาก่อน `fs_temp_*` โดยไม่สลับค่า
- เพิ่ม serializer ใน `/api/firing-tables/:id` ให้ Table J detail response เรียง key ตาม source order แม้ DB JSON storage ไม่รับประกัน key order

## 2026-06-10 | data | CHG 7 Table J replacement
- แทน `105mm_Charge7_TableJ.csv` ด้วยชุด Table J CHG 7 ที่ผู้ใช้ให้มา
- Header ใช้ `FS,MV DEC,MV INC,HW,TW,DEN DEC,DEN INC,TEMP DEC,TEMP INC,WT DEC,WT INC`
- Validate source CSV ได้ 67 data rows (`FS 0-66`) และไม่มี Curve column; seed parser default `curve=0`

## 2026-06-10 | fix/rule | Table J header-only Air Density/Air Temp order
- Supersedes prior Table J data-swap repair entries: Table J correction is header-only, no value-column swap
- แก้ Table J CSV headers ให้ columns 6-7 เป็น Air Density decrease/increase และ columns 8-9 เป็น Air Temp decrease/increase ทุก CHG
- ปรับ `seed.js`, DA4200 Table J fallback, `firetableimport.md`, [[Agentic/firetableimport|Agentic Fire Table Import Rule]], `metsection.md`, [[Agentic/metsection|Agentic Met Section Rule]], และ [[TC-3-09.81/ch07-firing-tables|Ch.7 Firing Tables]]

## 2026-06-10 | fix/rule | Table J Air Temp/Density data swap repair
- แก้ Table J seed/import ให้สลับ data ของ Air Temp/Air Density จริง ไม่ใช่สลับเฉพาะ header/display
- ปรับ DA4200 raw Table J fallback ให้ตีความ source header ที่สลับกับ data ได้ตรงกับ normalized DB fields
- Repair DB ด้วย `backend npm run db:seed`
- อัปเดต `metsection.md` และ [[Agentic/metsection|Agentic Met Section Rule]]

## 2026-06-10 | fix/rule | DA4200 Table J Air Temp and Density mapping
- Superseded by entry above: source Table J had Air Temp/Air Density value columns reversed under the headers, so import must repair data, not only follow/display headers
- เพิ่ม DA4200 Table J normalizer ให้รองรับ raw CSV headers หลัง data repair
- Repair DB ด้วย `backend npm run db:seed`
- อัปเดต `metsection.md` และ [[Agentic/metsection|Agentic Met Section Rule]]

## 2026-06-10 | ui/rule | Subsequent Met Gauge Point FP source
- เพิ่ม `FP` selector ให้ Subsequent Met ข้าง `CONCURRENT MET` และ `GAUGE POINT CFF`
- บังคับเลือก source Concurrent, Gauge Point CFF, และ FP ครบก่อนแสดงผล/คำนวณ worksheet
- ปรับ Gauge Point range ให้คำนวณจาก `FP -> Gauge Point` เป็นหลัก โดย saved CHT RG เป็น fallback เมื่อ geometry ไม่ครบ
- อัปเดต `metsection.md` และ [[Agentic/metsection|Agentic Met Section Rule]]

## 2026-06-10 | ui/rule | Subsequent Met source selectors
- ปรับ Subsequent Met selector row ให้มี `CONCURRENT MET`, `GAUGE POINT CFF`, และ `MET MESSAGE` ในแถวเดียวกัน
- ย้าย Gauge Point CFF DDL ขึ้นมาอยู่ข้าง Concurrent MET DDL และลบ selector ซ้ำใน summary
- ซ่อน output/worksheet reporter ของ Subsequent Met จนเลือก source Concurrent และ Gauge Point CFF ครบ
- อัปเดต `metsection.md` และ [[Agentic/metsection|Agentic Met Section Rule]]

## 2026-06-10 | fix/rule | MET record creation sequence names
- ปรับชื่อ saved MET worksheet ใน MET workspace ให้ใช้ลำดับสร้างต่อ mode: record เก่าสุดเป็น `#1` แล้วไล่ `#2`, `#3`
- แยกชื่อ MET ออกจากเลข Registration; source line แสดงเป็น `REG ...` / `SRC ...` ไม่ใช้ `#` เปล่าที่สับสนกับชื่อ MET
- ปรับ Subsequent Met Concurrent-source dropdown ให้เรียงและนับเลขจากลำดับสร้างเดียวกับ MET record browser
- บันทึก `computeMeta.metSequence` / `metName` สำหรับ record ใหม่ และ derive sequence ให้ record เก่าจาก `savedAt`
- อัปเดต `metsection.md` และ [[Agentic/metsection|Agentic Met Section Rule]]

## 2026-06-10 | ui/rule | MET record inline comments
- เพิ่มช่อง `COMMENT` แบบ inline ให้ทุก saved MET worksheet record และ Met Message record ใน MET workspace record browser
- บันทึก worksheet comment ลง `MetCorrectionRecord.computeMeta.comment` และ Met Message comment ลง `metData.comment` ผ่าน update record เดิม ไม่เพิ่ม schema และไม่กระทบ DA4200 computation/source provenance
- อัปเดต `metsection.md` และ [[Agentic/metsection|Agentic Met Section Rule]]

## 2026-06-10 | fix/rule | Registration CAS carry into MET
- ปรับ Precision Registration / Lazy Z save path ให้ carry `siteData.cas` จาก live computation ไปกับ Registration Correction snapshot/source/siteData
- เพิ่ม CAS ใน Precision Registration Inputs และ saved Lazy Z preview เพื่อเห็น provenance ก่อนนำไปใช้ใน MET
- อัปเดต MET/DA4200 fallback ให้ Cell 85 อ่าน CAS จาก saved Registration snapshot ได้ครบ รวมถึง `snapshot.source.cas` และ `snapshot.diagramData.siteData.cas`
- อัปเดต `metsection.md` และ [[Agentic/metsection|Agentic Met Section Rule]]

## 2026-06-10 | exercise | CHG 7 Site / SI calculation set
- สร้าง [[exercises/site-si-chg7-100|Exercise — CHG 7 Site / SI Calculation]] จำนวน 100 ข้อ โดยให้ `ALT GUN`, `ALT Target`, และ `Range` สำหรับหา `พย. (SI)`
- สร้าง [[exercises/site-si-chg7-100-answer-key|Answer Key — CHG 7 Site / SI Calculation]] พร้อม `VI`, `angleSI`, `CSF`, `CAS`, และ `SI/พย.`
- Validate ชุดโจทย์ให้มี `VI +` 50 ข้อ และ `VI -` 50 ข้อ; ใช้ CHG 7 Table G low-angle exact range rows `6000-9500 m`

## 2026-06-09 | data/rule | Fire Table import normalization
- เพิ่ม `firetableimport.md` และ [[Agentic/firetableimport|Agentic Fire Table Import Rule]] สำหรับ CSV naming, seed/import, Table G Curve, Table J column correction, ILLUM import, และ Primary Computation guard
- Normalize M56 CSV filenames จาก legacy `TableTE/TH/TI/TJ` เป็น `TableE/H/I/J` สำหรับ charge tables
- ปรับ seed/import ให้ filename-driven สำหรับ 105mm M1 charges และ ILLUM M314A3 Table A; Table G high-angle persist `curve=1`; Table J normalize source columns 6/7 กับ 8/9 ก่อนเข้า DB

## 2026-06-09 | data | 105mm CHG 7 Table G reverse CSF
- แทนค่า `CSF_plus` / `CSF_minus` ของ `105mm_Charge7_TableG.csv` ช่วง low-angle range 6000-9500 ด้วยค่า reverse avg จากตาราง SI/VI ที่ให้มา
- สูตรฐาน: `∠SI = (VI / (RG/1000)) × 1.0186`, `CAS = SI - ∠SI`, `CSF = CAS / |∠SI|`; ค่าเฉลี่ยรวม `VI=0` เป็น `CSF=0` ตามคำสั่ง
- seed path เก็บค่า reverse CSF ชุดนี้เป็น string ทศนิยม 3 หลัก เพื่อรักษา trailing zero ใน DB JSON (`0.050`, `0.040`, ฯลฯ)

## 2026-06-09 | fix | HUB Chart Preview Fire Order FP origin
- แก้ `FIRING CHART PREVIEW` ให้ CFF target ใช้ FP origin จาก issued Fire Order snapshot/setup ก่อน saved setup และใช้ legacy `mission.computedData.config.firingPointId` เป็น fallback สุดท้าย
- ป้องกัน Chart Range/DF ใน preview คลาดจาก `PRIMARY COMPUTATION DETAIL` หลังออกคำสั่งยิงเริ่มแรก
- อัปเดต `FireMissionProcessing.md` และ [[Agentic/fire-mission-processing|Agentic Fire Mission Processing]]

## 2026-06-09 | ui/rule | MET workspace single modal
- รวม MET workflow ให้ใช้ modal/state เดียวจากทั้ง Hub และ Classic
- Left index ของ MET เป็น `CONC`, `MET+VE`, `SUB`, และ `MET MESSAGE`; ฝั่งขวาแสดง records ของ mode ที่เลือก หรือ DA Form 3677 records เมื่อเลือก `MET MESSAGE`
- ปุ่ม `สร้าง Worksheet` เข้า calculator ของ mode ที่เลือกทันที ไม่แสดง mode picker ซ้ำ; saved DA4200 record เปิดดูใน workspace เดิมแทน modal ซ้อน
- อัปเดต `metsection.md` และ [[Agentic/metsection|Agentic Met Section Rule]]

## 2026-06-08 | ui/rule | CHG required before Fire Order
- ปรับ `PRIMARY COMPUTATION` ให้ `Mission CHG`/`Charge` default ว่างสำหรับ CFF/setup ใหม่ ไม่ auto-select charge ตัวแรก
- ช่อง CHG ที่ยังไม่เลือกจะ glow/กระพริบสีเขียว และปุ่ม `Fire Order` ถูก disabled พร้อม guard ใน Fire Order issue path จนกว่าจะเลือก CHG จริง
- อัปเดต `FireMissionProcessing.md` และ [[Agentic/fire-mission-processing|Agentic Fire Mission Processing]]

## 2026-06-08 | ui/rule | Firing Sheet uses correction records only
- ปรับ Worksheet / Firing Sheet และ Record of Fire preview ให้ใช้เฉพาะ CFF Adjust Fire Record ฝั่ง `ผลการแก้`
- `recordKind = observation` (`ผลการตรวจ-only`) ไม่สร้าง row ใน Firing Sheet; `correction` / `combined` ยังเข้า sheet ได้ และ legacy ที่ไม่มี `recordKind` ถือเป็น `combined`
- ค่าแก้ว่าง, `0`, หรือ `ไม่แก้` แสดงเป็น `-`
- อัปเดต `firingsheet.md` และ [[Agentic/firing-sheet|Agentic Firing Sheet Rule]]

## 2026-06-08 | data | 105mm CHG 7 Table A
- เพิ่ม `105mm_Charge7_TableA.csv` สำหรับ `CHG 7` Table A จำนวน 6 line: `00` ถึง `05`
- อัปเดต backend seed ให้ upsert `m56-105mm-chg7-A` และ upsert ข้อมูลเข้า database ปัจจุบันทันที

## 2026-06-08 | fix | HUB Chart Preview target-only edit/delete
- จำกัดปุ่มลบ DB ใน `FIRING CHART PREVIEW` ให้แสดงเฉพาะ target entities: CFF target (`tgt:*`) และ manual target position (`pos:*`, `type=TARGET`)
- เพิ่มปุ่ม `แก้ไข` ข้างปุ่มลบใน selected target overlay: CFF target เปิด Hub CFF edit flow, manual target position เปิด position edit modal เดิม
- อัปเดต `FireMissionProcessing.md` และ [[Agentic/fire-mission-processing|Agentic Fire Mission Processing]] ให้ระบุว่า `GP`/`OP`/`KP`, FP/FU/Observer ห้ามลบจาก chart preview

## 2026-06-08 | fix | HUB Chart Preview object record delete
- ปรับปุ่มลบ object ใน `FIRING CHART PREVIEW` ให้ CFF target ลบ CFF record ด้วย cleanup endpoint เดียวกับ `CFF LIST/TGT LIST`
- manual position record ทุกชนิดที่มี id `pos:*` (`TARGET`/`GP`/`OP`/`KP`) ลบ record ผ่าน endpoint `scenario.positions` ได้
- ยังไม่ลบ FP/FU/Observer โดยตรงจาก chart preview; จำกัดปุ่มลบให้ตรงกับสิทธิ์ backend

## 2026-06-08 | ui/rule | HUB TGT LIST record delete
- เพิ่มปุ่มลบราย record ใน HUB `TGT LIST`
- ปุ่มลบ reuse CFF delete cleanup เดิมของ mission นั้น เพื่อ cleanup CFF/Fire Order/setup/worksheet/records ตาม rule เดิม ไม่ใช่ลบเฉพาะแถว UI
- อัปเดต `FireMissionProcessing.md` และ [[Agentic/fire-mission-processing|Agentic Fire Mission Processing]] ให้ระบุว่า delete ใช้ได้จากทั้ง `CFF LIST` และ `TGT LIST`

## 2026-06-08 | ui/rule | HUB Chart Preview plotted entity removal
- เพิ่ม behavior ใน `FIRING CHART PREVIEW` ให้เลือก plotted entity แล้วลบออกจาก preview ได้
- CFF target ลบแบบ non-destructive โดย set `cff.targetVisible=false`; manual position (`POS`) ใช้ delete position เดิมพร้อม confirmation
- อัปเดต `FireMissionProcessing.md` และ [[Agentic/fire-mission-processing|Agentic Fire Mission Processing]] ว่าห้ามลบ FP/FU/Observer โดยตรงจาก chart preview

## 2026-06-08 | ui/rule | HUB CFF LIST / TGT LIST toggle
- เพิ่ม toggle `CFF LIST / TGT LIST` ใน HUB CFF panel
- `CFF LIST` ยังคงกรองเฉพาะ CFF ที่ Active FP ออก `Fire Order` ไว้แล้ว ส่วน `TGT LIST` แสดง CFF targets ทั้งหมดแบบ compact พร้อม FP/WO/Method
- อัปเดต `FireMissionProcessing.md` และ [[Agentic/fire-mission-processing|Agentic Fire Mission Processing]] ให้ถือว่า toggle นี้เป็น behavior มาตรฐานของ HUB CFF panel

## 2026-06-07 | ui/rule | HUB CFF LIST active FP fire-order filter
- ปรับ HUB `CFF LIST` ให้แสดงเฉพาะ CFF ที่ Active FP ปัจจุบันออก `Fire Order` ไว้แล้ว
- ใช้ Fire Order snapshot/setup เป็นหลักในการระบุ FP และ fallback ด้วย `missionFiringPointSetups` สำหรับข้อมูลเก่าที่ไม่มี FP ใน Fire Order
- อัปเดต `FireMissionProcessing.md` และ [[Agentic/fire-mission-processing|Agentic Fire Mission Processing]] ให้ชี้ว่า CFF ทั้งหมดดูผ่าน `Target List` ส่วน `CFF LIST` เป็นรายการเฉพาะ Active FP

## 2026-06-07 | ui/rule | HUB Target List modal
- เพิ่ม HUB header action `Target List` ถัดจาก `Unit Detail` เพื่อเปิดบัญชีหมายจาก CFF/missions เดิม
- เพิ่ม modal `TARGET LIST` แบบ 2 panel: ซ้ายเป็นรายการ CFF แยก row ตาม DTG, ขวาเป็น detail summary แบบ read-only
- กำหนด rule ใน `FireMissionProcessing.md` และ [[Agentic/fire-mission-processing|Agentic Fire Mission Processing]] ว่า Target List ไม่เพิ่ม backend schema/API, ใช้ `mission.targetNumber` หลังออก Fire Order, และแสดง `NO FP` เมื่อยังไม่ bind firing point

## 2026-06-05 | fix/content | ร้อย.ป.472 polar plot round 2 expanded
- ขยาย [[exercises/polar-plot-r472-t1-t2-round2|Exercise — ร้อย.ป.472 Polar Plot Round 2]] จาก 20 ข้อเป็น 40 ข้อ แบ่ง ต.1 20 ข้อ และ ต.2 20 ข้อ
- อัปเดต [[exercises/polar-plot-r472-t1-t2-round2-answer-key|Answer Key — ร้อย.ป.472 Polar Plot Round 2]] ให้ครบ 40 ข้อ พร้อม target grid, `Gun Az`, `Chart RG (m)`, และ `CHT DF`
- Validate เงื่อนไข `Direction 6000-1000`, `Distance 1000-1800 m`, full hundreds/full tens และไม่ซ้ำคู่ Direction/Distance กับ polar set เดิม

## 2026-06-05 | exercise | ร้อย.ป.472 polar plot round 2
- สร้าง [[exercises/polar-plot-r472-t1-t2-round2|Exercise — ร้อย.ป.472 Polar Plot Round 2]] จำนวน 20 ข้อ แบ่ง ต.1 10 ข้อ และ ต.2 10 ข้อ
- สร้าง [[exercises/polar-plot-r472-t1-t2-round2-answer-key|Answer Key — ร้อย.ป.472 Polar Plot Round 2]] แยกจากโจทย์ พร้อม target grid, `Gun Az`, `Chart RG (m)`, และ `CHT DF`
- คุมเงื่อนไข `Direction 6000-1000`, `Distance 1000-1800 m`, full hundreds/full tens และไม่ซ้ำคู่ Direction/Distance กับ polar set เดิม

## 2026-06-05 | fix/content | Observer Shift fresh number set
- ล้างชุดตัวเลขเดิมใน [[exercises/observer-shift-known-point-20|Exercise — Observer Shift From Known Point]] แล้วแทนด้วย OSKP-01 ถึง OSKP-40 ชุดใหม่
- ใช้ RP labels ใหม่ `RP-1` ถึง `RP-8` และตรวจว่า problem rows ไม่ซ้ำกับชุดเดิม
- คำนวณ [[exercises/observer-shift-known-point-20-answer-key|Answer Key — Observer Shift From Known Point]] ใหม่ตามสูตร `ระยะจาก ต. ไป RP × Lateral mils / 1000`

## 2026-06-05 | fix | LLHC 88 85 AOL and Common DF
- ปรับ [[exercises/plotting-board-llhc-88-85-40|แผ่นเรขา LLHC 88 85 — 40 ข้อ]] ให้แต่ละข้อมี AOL อยู่ในช่วง wrap `6300 - 0500`
- ปรับ [[exercises/plotting-board-llhc-88-85-40-answer-key|Answer Key — แผ่นเรขา LLHC 88 85]] ให้ใช้ Common DF `4400`
- คำนวณ `CHT DF = normalize(4400 + AOL - Gun Az)` ใหม่ครบ 40 ข้อ

## 2026-06-05 | fix | Observer Shift RP problem format
- ปรับ [[exercises/observer-shift-known-point-20|Exercise — Observer Shift From Known Point]] ให้โจทย์ใช้หัวตาราง `RP`, `มุมภาค RP`, `ระยะ`, `ทิศทาง`, `Lateral (mils)`, `TGT RG`, และ `ผลการแก้ทางดิ่ง (U/D)`
- ปรับ [[exercises/observer-shift-known-point-20-answer-key|Answer Key — Observer Shift From Known Point]] ให้ label ตรงกับรูปแบบโจทย์
- คงสูตร `LEFT/RIGHT = ระยะจาก ต. ไป RP × Lateral mils / 1000`

## 2026-06-05 | exercise | LLHC 88 85 plotting board drill
- สร้าง [[exercises/plotting-board-llhc-88-85-40|แผ่นเรขา LLHC 88 85 — 40 ข้อ]]
- สร้าง [[exercises/plotting-board-llhc-88-85-40-answer-key|Answer Key — แผ่นเรขา LLHC 88 85]]
- เงื่อนไข: ร้อยปืนใน `90008600 - 95008900`; ต.1/ต.2 ใน `90009200 - 96009400` และห่างกันอย่างน้อย `2,000 m`; RP/จล. ใน `92009500 - 95009700`; `LLHC 88 85`
- Basis: `1 coordinate unit = 10 m`; range ปัด nearest 10 m; ใช้ `AHD/AOL 0000` และ common deflection `3200` เพราะโจทย์ไม่ได้ให้ AOL/Base DF
- อัปเดต [[index|index.md]] — เพิ่ม exercise + answer key links

## 2026-06-05 | fix/content | Observer Shift known point range multiplier
- ปรับ [[exercises/observer-shift-known-point-20|Exercise — Observer Shift From Known Point]] ให้ `LEFT/RIGHT` ใช้ `RG to KP × Deviation mils / 1000` ไม่ใช้ `New TGT RG`
- คำนวณเฉลย [[exercises/observer-shift-known-point-20-answer-key|Answer Key — Observer Shift From Known Point]] ใหม่ให้ OSKP-01 ถึง OSKP-20 ตาม rule ที่แก้
- เพิ่ม OSKP-21 ถึง OSKP-40 พร้อมเฉลย และคง `ADD/DROP = New TGT RG − RG to KP`, `UP/DOWN` เป็น correction ทางดิ่ง

## 2026-06-05 | fix | Classic chart grid label visual alignment
- ปรับ Classic `FiringChart` ให้ grid line และเลข easting/northing ใช้ world-coordinate anchors เดียวกัน เพื่อให้พิกัดอย่าง `9200 9300` อยู่บนเส้น grid จริง
- เปลี่ยน northing labels เป็น `textBaseline = middle` และกำหนด baseline ของ easting labels ชัดเจน โดยไม่แตะ coordinate parser หรือ mission data
- เพิ่ม Classic grid frame alignment กับหลัก 100m เมื่อ LLHC มีเศษเมตร เพื่อให้ label `92/93` ตรงกับเส้น `9200/9300` เหมือน safety/preview path
- แก้ Classic redraw ให้ใช้ aligned frame เดียวกับ hover/click ไม่ใช่ frame ดิบ เพื่อไม่ให้เส้นแนวนอนคลาดจาก readout

## 2026-06-04 | fix | Classic chart mission line origin
- ปรับ Classic `FiringChart` ให้เส้น GTL/mission line หา origin จาก mission-linked `FiringPoint` setup ก่อน fallback ไป `FiringUnit`
- เพิ่ม linked FP origin เข้า chart fit bounds เพื่อไม่ให้เส้นถูก clip เมื่อ setup ใช้ FP คนละจุดกับ active unit snapshot

## 2026-06-04 | content | ร้อย.ป.472 grid coordinates from firing point
- สร้าง [[exercises/grid-coordinate-fp-data-r472-30|Exercise — ร้อย.ป.472 Grid Coordinates From Firing Point: 30 Targets]] เป็นโจทย์พิกัด 8 หลักให้ จนท. อ่าน Direction และ `CHT RG` จากที่ตั้งยิง
- สร้าง [[exercises/grid-coordinate-fp-data-r472-30-answer-key|Answer Key — ร้อย.ป.472 Grid Coordinates From Firing Point]] แยกจากโจทย์ พร้อม `Gun Az`, `CHT RG (m)`, และ `CHT DF`
- คุมเงื่อนไขทุกข้อให้อยู่ใน Direction จากปืน `6000-1600` และระยะ `7000-9000 m`

## 2026-06-04 | ui/rule | Firing Sheet cell number remap
- ปรับ Firing Sheet worksheet ให้ assign หมายเลขประจำ cell จาก rendered layout ที่ remap แล้ว โดยทุก rendered cell มี badge และ hidden spacer ไม่กินเลข
- กำหนด record rows ให้ใช้ `16` visible cells ต่อแถว และผูกช่อง `ใน ยผ.` กับ `Cell 118` ตาม layout remap ปัจจุบัน
- ลดขนาด label/value/cell badge ด้วย responsive clamp และ ellipsis/nowrap เพื่อไม่ให้ตัวอักษรล้น cell
- อัปเดต root `firingsheet.md` และ [[Agentic/firing-sheet|Agentic Firing Sheet Rule]]

## 2026-06-04 | fix | Shift from known point gun evidence
- เพิ่มคอลัมน์ `Gun Az`, `CHT RG (m)`, และ `CHT DF` ใน [[exercises/shift-known-point-r472-t1-t2-answer-key|Answer Key — ร้อย.ป.472 Shift From Known Point]]
- ใช้ active FP `รด.1 = 9298 8663`, `Base DF 4400`, `AOL 0000` เป็นหลักฐานปืนของ ร้อย.ป.472
- Validate ครบ 20 แถวจาก target grid ในเฉลย

## 2026-06-04 | fix/rule | M17 center-based adjustment plotting
- เปลี่ยน backend M17 Adjust projection ให้ plottable adjustment row ทุกแถว plot จาก target center โดยตรง ไม่สะสม offset จาก previous plotted point
- ปรับ GTL correction summary, Cell 003 source, and hover transition metadata ให้ใช้ `CENTER -> row` และ center-to-current correction
- อัปเดต root `m17adjustfiringmode.md` และ [[Agentic/m17adjustfiringmode|Agentic M17 Adjust Firing Mode Rule]] ให้เลิกใช้ sequential/previous-to-current plotting rule

## 2026-06-04 | fix | Observer Shift vertical correction column
- เพิ่มคอลัมน์ `UP/DOWN (m)` ใน [[exercises/observer-shift-known-point-20|Exercise — Observer Shift From Known Point]] ตาม shift CFF vertical correction
- อัปเดต [[exercises/observer-shift-known-point-20-answer-key|Answer Key — Observer Shift From Known Point]] ให้ call shift elements ลงท้ายด้วย `UP/DOWN`
- คืน OSKP-12 ถึง OSKP-20 ตามค่าตารางล่าสุดของผู้ใช้ แล้วคำนวณเฉลยใหม่ให้ตรง

## 2026-06-04 | fix | Observer Shift high range-difference examples
- ปรับ [[exercises/observer-shift-known-point-20|Exercise — Observer Shift From Known Point]] ให้ OSKP-12 ถึง OSKP-20 เป็นกลุ่ม high range-difference examples
- อัปเดต [[exercises/observer-shift-known-point-20-answer-key|Answer Key — Observer Shift From Known Point]] ให้ `LEFT/RIGHT` และ `ADD/DROP` ตรงกับระยะเป้าหมายใหม่ชุด high-difference

## 2026-06-04 | content | observer shift from known point exercise
- สร้าง [[exercises/observer-shift-known-point-20|Exercise — Observer Shift From Known Point: 20 Examples]] สำหรับผู้ตรวจการณ์คำนวณ shift elements จาก RG to KP, Direction, deviation mils, และ New TGT RG โดยไม่ผูกกับ ต.1/ต.2
- สร้าง [[exercises/observer-shift-known-point-20-answer-key|Answer Key — Observer Shift From Known Point]] แยกจากโจทย์ พร้อม `LEFT/RIGHT`, `ADD/DROP`, และ call shift elements
- อัปเดต [[index|index.md]] เพิ่มรายการแบบฝึกและเฉลยชุด Observer Shift From Known Point

## 2026-06-04 | content | ร้อย.ป.472 shift from known point exercise
- สร้าง [[exercises/shift-known-point-r472-t1-t2|Exercise — ร้อย.ป.472 Shift From Known Point: ต.1 / ต.2]] จาก Known Point `9200 9700` ให้ ต.1 และ ต.2 เป็นผู้ขออย่างละ 10 ตัวอย่าง
- สร้าง [[exercises/shift-known-point-r472-t1-t2-answer-key|Answer Key — ร้อย.ป.472 Shift From Known Point]] แยกจากโจทย์ พร้อม target grid และ check OT direction/range
- อัปเดต [[index|index.md]] เพิ่มรายการแบบฝึกและเฉลยชุด Shift From Known Point

## 2026-06-04 | fix | Adjusting Element fuze and worksheet initial adjust count
- จำกัด Fire Order Element 2 `Fuze (adj)` ในหน้า Issue Fire Order และ Fire Order SOP ให้เหลือ `ช.ไว`, `ช.เวลา`, `ช.วีที` พร้อม normalize legacy `MTSQ/PROX`
- ปรับ `Rounds in adj` ให้ validate เป็นจำนวนเต็ม, แสดงเลขวงกลมใน worksheet, และให้ Cell 77 ของ `ADJUST FIRE` เป็นคำสั่งยิงเริ่มแรก เช่น `ร้อย.472 #2 ① รบ. ช.ไว` โดยไม่ใส่ `GFT`
- ปรับ Cell 120 ของ initial `ADJUST FIRE` ให้นับจากกระบอกปรับ 1 กระบอก และเพิ่มเลขวงกลมจาก `Method of Fire for Effect` ในช่อง `ใน ยผ.`
- อัปเดต root `FireOrder.md`, `firingsheet.md`, `Ammocount.md`, `FireMissionProcessing.md`, และ Agentic mirror/shared pages ที่เกี่ยวข้อง

## 2026-06-04 | ui/rule | M17 cross-panel record hover
- เพิ่ม shared hover state ใน M17 Adjust record modal เพื่อให้ hover record ใน Panel 1 หรือ Panel 3 แล้ว highlight record เดียวกันทั้งสอง panel พร้อมกัน
- ใช้ key ร่วมจาก `roundId` สำหรับ saved rows และ `row.id` สำหรับ draft rows โดยไม่เปลี่ยน backend projection หรือ persistence
- อัปเดต root `m17adjustfiringmode.md` และ [[Agentic/m17adjustfiringmode|Agentic M17 Adjust Firing Mode Rule]]

## 2026-06-03 | ui | M17 equal record row height
- ล็อก body record row height ของ numbered table ใน Panel 1 และ Panel 3 ของ M17 Adjust record modal ให้ใช้ค่าเดียวกัน
- ใช้ shared CSS variable เพื่อให้ saved/edit/draft rows และ Panel 3 solution rows มี rhythm เท่ากัน

## 2026-06-03 | ui/rule | M17 floating correction controls and row hover
- ปรับ Panel 1 ของ M17 Adjust record modal ให้ปุ่ม `ซ้าย/ขวา` และ `เพิ่ม/ลด` เป็น floating text ไม่มี boxed side button
- หลัง saved row แล้ว numeric input ของ Panel 1 เปลี่ยนเป็น text-only value slot โดยยัง reserve geometry เดิม ไม่ให้ row/column ขยับ
- กำหนด body row height ของ Panel 1/3 ให้เท่ากัน และเพิ่ม full-row hover highlight: Panel 1 ใช้ OTL green, Panel 3 ใช้ GTL red
- อัปเดต root `m17adjustfiringmode.md` และ [[Agentic/m17adjustfiringmode|Agentic M17 Adjust Firing Mode Rule]]

## 2026-06-03 | ui/backend/rule | M17 blank correction value means zero
- ปรับ Panel 1 ของ M17 Adjust record modal ให้เมื่อเลือก `ซ้าย/ขวา` หรือ `เพิ่ม/ลด` แล้วไม่ใส่ตัวเลข ให้ normalize เป็นค่า `0`
- Frontend preview/save ส่ง side-only correction เป็น `ซ้าย 0`, `ขวา 0`, `เพิ่ม 0`, หรือ `ลด 0`
- Backend projection normalize draft/saved side-only correction เป็น `0` ด้วย เพื่อไม่ fallback เป็นค่า saved เดิมหรือมองเป็น missing data
- อัปเดต root `m17adjustfiringmode.md` และ [[Agentic/m17adjustfiringmode|Agentic M17 Adjust Firing Mode Rule]]

## 2026-06-03 | ui/rule | M17 remove EDIT status label
- ตัดคำว่า `EDIT` ออกจากการแสดงผลใน M17 Adjust record modal โดยยังคง reserve พื้นที่ status เพื่อไม่ให้ Panel 1 row ขยับตอนเข้า edit
- ปรับ label ของ draft-override ให้ไม่แสดง `EDIT`; `DRAFT` ยังใช้ได้สำหรับ draft rows
- อัปเดต root `m17adjustfiringmode.md` และ [[Agentic/m17adjustfiringmode|Agentic M17 Adjust Firing Mode Rule]]

## 2026-06-03 | ui/rule | M17 Panel 1 fixed edit toggles
- ปรับ Panel 1 ของ `M17 ADJUST FIRING — บันทึกผลการยิง` ให้ edit/add ใช้ inline editor ตำแหน่ง fixed ไม่เกิด layout shift
- เปลี่ยน correction ทางทิศเป็น word toggle `ซ้าย/ขวา` และ correction ทางระยะเป็น word toggle `เพิ่ม/ลด` พร้อม numeric input ใน cell เดิม
- Reserve action-button slot และ status line ในแต่ละ row เพื่อให้เข้า edit mode แล้ว row height, column, และปุ่มไม่ขยับ
- อัปเดต root `m17adjustfiringmode.md` และ [[Agentic/m17adjustfiringmode|Agentic M17 Adjust Firing Mode Rule]]

## 2026-06-03 | ui/rule | M17 record modal no font glow
- ปิด text glow/text-shadow ทั้งหมดใน `M17 ADJUST FIRING — บันทึกผลการยิง` โดยให้ font ใช้สีและน้ำหนักตัดพื้นหลังแทน
- คง panel/background/border glow เป็น structural emphasis ได้ แต่ไม่ให้ตัวหนังสือเรืองแสง
- อัปเดต root `m17adjustfiringmode.md` และ [[Agentic/m17adjustfiringmode|Agentic M17 Adjust Firing Mode Rule]]

## 2026-06-03 | ui/rule | M17 Firing Sheet return path
- ปรับปุ่ม `แผ่นบันทึกการยิง` จาก M17 Adjust record modal ให้เปิด Firing Sheet ซ้อนบน M17 modal ที่ยัง mounted อยู่
- เมื่อปิด Firing Sheet จะกลับไปยัง `M17 ADJUST FIRING — บันทึกผลการยิง` state เดิม โดยไม่ reset draft/scroll/local modal state
- อัปเดต root `m17adjustfiringmode.md`, [[Agentic/m17adjustfiringmode|Agentic M17 Adjust Firing Mode Rule]], root `firingsheet.md`, และ [[Agentic/firing-sheet|Agentic Firing Sheet Rule]]

## 2026-06-03 | ui/rule | M17 Cell 007 numeric comparison display
- ปรับ Cell 007 ใน Panel 3 ของ M17 Adjust record modal ให้แสดงตัวเลขล้วนรูปแบบ `ELEV (QE)` เช่น `722.6 (742.6)` โดยตัด label `QE` ในวงเล็บออก
- อัปเดต root `m17adjustfiringmode.md` และ [[Agentic/m17adjustfiringmode|Agentic M17 Adjust Firing Mode Rule]]

## 2026-06-03 | ui/rule | M17 record modal panel width rebalance
- ปรับ M17 Adjust record modal เป็นสัดส่วน Panel 1/2/3 = `30% / 30% / 40%`
- อัปเดต root `m17adjustfiringmode.md` และ [[Agentic/m17adjustfiringmode|Agentic M17 Adjust Firing Mode Rule]]

## 2026-06-03 | ui/backend/rule | M17 Panel 3 ELEV QE selection
- เพิ่ม `SI` และ `QE` ใน `firingSolutionContext.initialEvidence` ของ M17 Adjust เพื่อให้ Header Strip Panel 3 แสดง `ELEV | SI | QE` จาก backend projection
- เพิ่ม toggle `ELEV / QE` ใน Header Strip Panel 3 default เป็น `ELEV`; Cell 007 แสดง `ELEV(QE)` และปุ่ม `แผ่นบันทึกการยิง` export selected vertical evidence ลง Cell `ย`
- อัปเดต root `m17adjustfiringmode.md`, [[Agentic/m17adjustfiringmode|Agentic M17 Adjust Firing Mode Rule]], root `firingsheet.md`, และ [[Agentic/firing-sheet|Agentic Firing Sheet Rule]]

## 2026-06-03 | ui/rule | M17 rail endpoint cleanup
- เอาจุด/marker ที่ปลายเส้น rail ของ M17 plotting board ออก ให้เหลือเฉพาะ plain OTL/GTL line segments
- คง active rail สว่างและ inactive rail จางตาม behavior เดิม
- อัปเดต root `m17adjustfiringmode.md` และ [[Agentic/m17adjustfiringmode|Agentic M17 Adjust Firing Mode Rule]]

## 2026-06-03 | ui/rule | M17 inactive rail dim state
- ปรับ M17 plotting board ให้ rail ของ mode ที่ไม่ได้เลือกจางลงเป็น reference เท่านั้น
- Active rail ยังสว่างตาม mode ปัจจุบัน และ plotted adjustment points ยังคงสีตาม active OTL/GTL
- อัปเดต root `m17adjustfiringmode.md` และ [[Agentic/m17adjustfiringmode|Agentic M17 Adjust Firing Mode Rule]]

## 2026-06-03 | ui/rule | M17 dual OTL GTL rails
- ปรับ M17 plotting board ให้แสดง rail ทั้ง OTL สีเขียวและ GTL สีแดงพร้อมกันจากขอบ disk ถึงหลัก `100m`
- เอาหัวลูกศรออกจาก plotting index marker/rail rendering
- สี plotted adjustment points ยังตาม active mode: OTL เขียว, GTL แดง โดยไม่เปลี่ยน backend projection หรือ persistence
- อัปเดต root `m17adjustfiringmode.md` และ [[Agentic/m17adjustfiringmode|Agentic M17 Adjust Firing Mode Rule]]

## 2026-06-03 | ui/rule | M17 active frame plotting rail
- เพิ่ม active-frame rail บน M17 plotting board จากขอบ disk ถึงหลัก `100m` ตามแกน OTL/GTL ปัจจุบัน
- ปรับสี plotted adjustment points และ hover transition line ใน M17 Adjust ให้ตาม mode: OTL สีเขียว, GTL สีแดง
- Scope เฉพาะ frontend rendering ของ M17 Adjust; ไม่เปลี่ยน backend projection, coordinates, `MissionRound`, หรือ persistence
- อัปเดต root `m17adjustfiringmode.md` และ [[Agentic/m17adjustfiringmode|Agentic M17 Adjust Firing Mode Rule]]

## 2026-06-03 | ui/rule | M17 Panel 3 DF/QE evidence export
- เพิ่ม semantic evidence glow ให้คอลัมน์ `DF` และ `QE` ใน Panel 3 ของ M17 Adjust record modal โดยไม่ผูกกับเลข cell-counter แบบ hard-code
- ปุ่ม `แผ่นบันทึกการยิง` ใน Panel 3 export ทุก row ที่เห็นใน Panel 3 ไป overlay ค่า `DF`/`QE` ลง Firing Sheet record rows ผ่าน `FiringSheet.cellValues`
- Export รองรับ saved + draft rows เป็น worksheet snapshot เท่านั้น ไม่สร้างหรือ update `MissionRound`
- อัปเดต root `m17adjustfiringmode.md`, [[Agentic/m17adjustfiringmode|Agentic M17 Adjust Firing Mode Rule]], root `firingsheet.md`, และ [[Agentic/firing-sheet|Agentic Firing Sheet Rule]]

## 2026-06-03 | ui/rule | HUB Firing Chart fullscreen preview frame
- ปรับปุ่ม `Full Screen` ของ Hub `FIRING CHART PREVIEW` ให้เปิด fullscreen chart ด้วย locked preview frame เดียวกับ panel preview
- Fullscreen chart ใช้ grid เต็มพื้นที่ modal, pan/zoom/interaction เหมือน preview, และไม่ fallback ไป normal chart fit
- Suppress warning `พิกัดบางจุดอยู่ต่ำกว่า/ซ้ายกว่า LLHC` ใน locked preview/fullscreen frame เพราะ frame นี้เลื่อนได้
- อัปเดต `SafetyRule.md`, [[Agentic/safety/safety-rule|Agentic Safety Rule]], [[Agentic/safety/changelog|Safety changelog]], `FireMissionProcessing.md`, และ [[Agentic/fire-mission-processing|Agentic Fire Mission Processing Rule]]

## 2026-06-03 | ui | M17 Panel 3 remove Column 008
- เอา Column 008 / `WARN` ออกจาก Panel 3 DF/QE numbered table ใน M17 Adjust record modal
- ปรับ colgroup เป็น 7 columns ให้จบที่ `QE` และคง row warnings ไว้เป็น hover/title metadata แทนคอลัมน์ที่มองเห็น
- อัปเดต root `m17adjustfiringmode.md` และ [[Agentic/m17adjustfiringmode|Agentic M17 Adjust Firing Mode Rule]]

## 2026-06-03 | ui/rule | HUB preview and Safety-T action cleanup
- ย้าย `Conduct Safety Area` จาก `FIRING CHART PREVIEW` ไปอยู่ header ของ `Safety - T` ข้าง `Detail`
- ตัดปุ่ม `Execute` ออกจาก Hub `Safety - T` โดยคง Classic Safety manual Execute และ shared auto-execute
- จำกัด Hub `FIRING CHART PREVIEW` ให้ `Chart` mode มีเฉพาะ `Full Screen`; แสดง toggle `Chart / M17` และปุ่ม `บันทึกผลการยิง` เฉพาะ DDL `M17 Adjust Fire`
- อัปเดต `SafetyRule.md`, [[Agentic/safety/safety-rule|Agentic Safety Rule]], [[Agentic/safety/changelog|Safety changelog]], `FireMissionProcessing.md`, และ [[Agentic/fire-mission-processing|Agentic Fire Mission Processing Rule]]

## 2026-06-03 | ui | M17 full-width OTL GTL frame toggle
- ปรับปุ่ม `OTL` / `GTL` ใน Panel 2 ของ M17 Adjust record modal ให้เป็น toggle 50/50 เต็มความกว้าง Panel 2
- ใช้สีตาม frame: `OTL` palette เขียว และ `GTL` palette แดง ทั้ง base/hover/active state
- อัปเดต root `m17adjustfiringmode.md` และ [[Agentic/m17adjustfiringmode|Agentic M17 Adjust Firing Mode Rule]]

## 2026-06-03 | ui | M17 lead-left centered single-line strips
- ปรับ Header Strip Panel 2/3 ของ M17 Adjust record modal ให้ `AA1008` / `DF/QE` ชิดซ้ายตามปกติ
- จัด metric ที่เหลือให้อยู่กลางพื้นที่ header และแสดงเป็น label-value pair แบบ single-line พร้อม underline rail เดิม
- อัปเดต root `m17adjustfiringmode.md` และ [[Agentic/m17adjustfiringmode|Agentic M17 Adjust Firing Mode Rule]]

## 2026-06-03 | ui | M17 centered header metric stacks
- จัด Header Strip Panel 2/3 ของ M17 Adjust record modal ให้ metric เป็น label-over-value stack อยู่กึ่งกลาง
- คง underline rail design เดิม, separator `|`, hard neon yellow lead block, และ single-line fixed header row
- อัปเดต root `m17adjustfiringmode.md` และ [[Agentic/m17adjustfiringmode|Agentic M17 Adjust Firing Mode Rule]]

## 2026-06-03 | ui | M17 underline rail evidence strips
- เปลี่ยน Header Strip Panel 2/3 ของ M17 Adjust record modal จาก pale filled value เป็น transparent value text พร้อม underline rail
- Panel 2 rail เปลี่ยนตาม active frame: OTL เขียว, GTL แดง; Panel 3 ใช้ neon yellow rail สำหรับ initial evidence
- คง hard neon yellow lead block, muted label, separator `|`, และ single-line alignment โดยไม่แตะ backend/projection/persistence
- อัปเดต root `m17adjustfiringmode.md` และ [[Agentic/m17adjustfiringmode|Agentic M17 Adjust Firing Mode Rule]]

## 2026-06-03 | ui | M17 hard block evidence strips
- ปรับ Header Strip Panel 2/3 ของ M17 Adjust record modal เป็น FDC Evidence Strip: hard neon yellow lead block, muted label, square filled value
- Panel 2 ใช้ value fill ตาม active mode: OTL เขียว, GTL แดง; Panel 3 ใช้ neon yellow/neutral สำหรับ initial evidence
- ตัด `หลักฐานยิงเริ่มแรก` ออกจาก Panel 3 Header Strip และย่อ `100/CHT RG` เป็น `100/RG` เฉพาะ display
- อัปเดต root `m17adjustfiringmode.md` และ [[Agentic/m17adjustfiringmode|Agentic M17 Adjust Firing Mode Rule]]

## 2026-06-03 | ui | M17 active table header glow
- เพิ่ม glow ให้ Header Table Cell ใน Panel 1 และ Panel 3 ของ M17 Adjust record modal ตาม active frame
- เปลี่ยนสีเส้นตารางของ panel active เป็นเขียว/แดงให้ตัดกับ behavior เรืองแสง และวาง override หลัง base table CSS เพื่อไม่โดนทับ
- อัปเดต root `m17adjustfiringmode.md` และ [[Agentic/m17adjustfiringmode|Agentic M17 Adjust Firing Mode Rule]]

## 2026-06-03 | ui | M17 panel glow seam smoothing
- ปรับ glow ของ M17 Adjust record modal จาก outer shadow ชนกัน เป็น inset glow พร้อม seam overlay ตาม active frame
- ลดรอยต่อกระตุกระหว่าง Panel 1-2 ใน OTL และ Panel 2-3 ใน GTL ให้เนียนขึ้นโดยไม่เพิ่ม card/frame ซ้อน

## 2026-06-03 | ui | M17 Panel 3 floating firing sheet button
- ปรับปุ่ม `แผ่นบันทึกการยิง` ใน Panel 3 ของ M17 Adjust record modal ให้เป็นปุ่มลอยเต็มความกว้าง panel
- เอา footer frame/grid border รอบปุ่มออก และเพิ่ม padding-bottom ให้ table scroll ไม่ถูกปุ่มทับ
- อัปเดต root `m17adjustfiringmode.md` และ [[Agentic/m17adjustfiringmode|Agentic M17 Adjust Firing Mode Rule]]

## 2026-06-03 | fix | M17 Header Strip glow cascade
- แก้ Header Strip glow ของ M17 Adjust record modal ที่ไม่แสดง เพราะ base header background override selector เดิม
- เพิ่ม selector ที่ specificity สูงกว่าและอยู่หลัง base header rule เพื่อให้ Header Strip เรืองแสงตาม active panel จริง

## 2026-06-03 | ui | M17 Panel 2 Header Strip target-only lead
- ตัด `OTL` และ `GTL` ออกจาก lead ของ Header Strip Panel 2 ให้เหลือ `<TGT NUMBER> | OT RG | OT DIR` หรือ `<TGT NUMBER> | CHT DF | CHT RG`
- อัปเดต root `m17adjustfiringmode.md` และ [[Agentic/m17adjustfiringmode|Agentic M17 Adjust Firing Mode Rule]]

## 2026-06-03 | ui | M17 Panel 2 Header Strip wording
- ตัดคำว่า `on` ออกจาก Header Strip Panel 2 ใน M17 Adjust record modal ให้เหลือ `OTL <TGT NUMBER>` และ `GTL <TGT NUMBER>`
- อัปเดต root `m17adjustfiringmode.md` และ [[Agentic/m17adjustfiringmode|Agentic M17 Adjust Firing Mode Rule]]

## 2026-06-03 | ui | M17 Panel 2 active-frame Header Strip
- ปรับ Header Strip ของ Panel 2 ใน M17 Adjust record modal ให้แสดงตาม active frame: `OTL on <TGT NUMBER> | OT RG | OT DIR` หรือ `GTL on <TGT NUMBER> | CHT DF | CHT RG`
- ตัด `OT FAC` ออกจาก Header Strip Panel 2 ตามรูปแบบใหม่ และยังคง single-line/fixed-row alignment
- อัปเดต root `m17adjustfiringmode.md` และ [[Agentic/m17adjustfiringmode|Agentic M17 Adjust Firing Mode Rule]]

## 2026-06-03 | ui | M17 record modal aligned Header Strips
- ปรับ Header Strip ของทั้ง 3 panel ใน M17 Adjust record modal ให้เป็น single-line และอยู่แนวเดียวกันบน fixed 42px header row
- ให้ Header Strip เรืองแสงตาม active panel ของตัวเอง: `OTL` เน้น Panel 1-2 และ `GTL` เน้น Panel 2-3
- อัปเดต root `m17adjustfiringmode.md` และ [[Agentic/m17adjustfiringmode|Agentic M17 Adjust Firing Mode Rule]]

## 2026-06-03 | ui | M17 record modal Panel 2 single-line header and stronger frame glow
- จำกัด scope การปรับค่า `OT DIR`, `OT RG`, และ `OT FAC` ไว้ที่ Header ของ Panel 2 ใน M17 Adjust record modal
- บังคับ Header Panel 2 ของ M17 record modal ให้เป็น single-line พร้อม overflow ที่ไม่ดัน layout
- เพิ่มน้ำหนัก active-frame glow: `OTL` เน้น Panel 1-2 สีเขียว และ `GTL` เน้น Panel 2-3 สีแดงให้เห็นชัดขึ้นโดยไม่สร้าง card ซ้อน
- อัปเดต root `m17adjustfiringmode.md` และ [[Agentic/m17adjustfiringmode|Agentic M17 Adjust Firing Mode Rule]]

## 2026-06-03 | ui | M17 OT header and frame glow
- ย้าย `OT DIR`, `OT RG`, และ `OT FAC` ไปไว้ที่ Header ของ M17 `FIRING CHART PREVIEW` และ Header ของ Panel 2 ใน M17 Adjust record modal แทน meta strip ใน board body
- สลับปุ่ม frame เป็น toggle ล่างแบบ 50/50 โดย `OTL` อยู่ซ้ายและ `GTL` อยู่ขวา
- เพิ่ม active-frame glow: `OTL` เรืองแสงเขียวอ่อนที่ Panel 1-2 และ `GTL` เรืองแสงแดงอ่อนที่ Panel 2-3
- อัปเดต root `m17adjustfiringmode.md` และ [[Agentic/m17adjustfiringmode|Agentic M17 Adjust Firing Mode Rule]]

## 2026-06-03 | ui | M17 Panel 3 header evidence floats on surface
- เอา evidence card/container ที่ซ้อนใน Header Panel 3 ออก ให้ข้อมูลหลักฐานยิงเริ่มแรกลอยบน header surface เดียวกันโดยตรง
- คง value fill สีตัดพื้นหลังไว้ แต่ไม่สร้างกล่อง evidence ซ้อนอีกชั้น
- อัปเดต root `m17adjustfiringmode.md` และ [[Agentic/m17adjustfiringmode|Agentic M17 Adjust Firing Mode Rule]]

## 2026-06-02 | ui | M17 record header opaque surface
- ปรับ M17 Adjust record modal header และ initial evidence surface ให้เป็นพื้นทึบ ไม่ให้ grid background ของ modal ทะลุขึ้นมาใน header
- อัปเดต root `m17adjustfiringmode.md` และ [[Agentic/m17adjustfiringmode|Agentic M17 Adjust Firing Mode Rule]]

## 2026-06-02 | ui | M17 Panel 2 label and Panel 3 single-line header
- ตัด text label `PANEL 2` ออกจาก M17 Adjust record modal header โดยคง label ใช้งานจริง `M17`
- ปรับ Header Panel 3 ให้ `DF / QE` และหลักฐานยิงเริ่มแรกอยู่ใน single-line surface เดียว คั่นด้วย `|`
- อัปเดต root `m17adjustfiringmode.md` และ [[Agentic/m17adjustfiringmode|Agentic M17 Adjust Firing Mode Rule]]

## 2026-06-02 | ui | M17 record modal header label cleanup
- ตัด text label `PANEL 1` และ `PANEL 3` ออกจาก M17 Adjust record modal header โดยคง label ใช้งานจริง `ผลการแก้` และ `DF / QE`
- ปรับหลักฐานยิงเริ่มแรกใน Header Panel 3 ให้เป็น single surface เดียว คั่นด้วย `|` และเติมพื้นหลัง value ด้วยสีตัด modal surface
- อัปเดต root `m17adjustfiringmode.md` และ [[Agentic/m17adjustfiringmode|Agentic M17 Adjust Firing Mode Rule]]

## 2026-06-02 | ui | Firing Sheet cell-number toggle
- เพิ่ม toggle `CELL NO` ที่ header ฝั่งขวาของ Firing Sheet modal ข้างปุ่มปิด เพื่อเปิด/ปิดตัวเลขประจำ cell
- Toggle เป็น display-only: ซ่อน/แสดง `.worksheet-badge` โดยไม่เปลี่ยน cell mapping, `cellValues`, snapshot, หรือ persistence
- อัปเดต root `firingsheet.md` และ [[Agentic/firing-sheet|Agentic Firing Sheet Rule]]

## 2026-06-02 | ui | M17 Panel 3 firing sheet footer button
- เพิ่มปุ่ม `แผ่นบันทึกการยิง` ที่ footer ของ Panel 3 ใน M17 Adjust record modal เพื่อเปิด Firing Sheet modal เดิม
- ปุ่มนี้เป็น navigation entry เท่านั้น ไม่ recompute M17 projection, ไม่ mutate adjustment rows, และไม่สร้าง sheet model ใหม่
- อัปเดต root `m17adjustfiringmode.md` และ [[Agentic/m17adjustfiringmode|Agentic M17 Adjust Firing Mode Rule]]

## 2026-06-02 | ui | M17 orthogonal hover transition line
- ปรับ M17 hover transition ให้ลากเส้น Previous → Current เป็นแนวมุมฉาก และให้ comment box หลบทั้ง plotted points กับเส้น transition
- Hover comment ของ OTL/GTL ใช้ single-line ตาม active mode และแสดงเฉพาะ `เพิ่ม`/`ลด` โดยไม่เติม `A`/`D`
- อัปเดต root `m17adjustfiringmode.md` และ [[Agentic/m17adjustfiringmode|Agentic M17 Adjust Firing Mode Rule]]

## 2026-06-02 | ui | M17 mode-specific hover transition comment
- ปรับ M17 hover comment ให้เป็น single-line ตาม active mode เท่านั้น และลากเส้น Previous → Current โดย tooltip หลบ plotted points
- Hover จุดปรับการยิงใน OTL/GTL จะแสดง transition เช่น `2 -> 3 | OTL: ...` หรือ `2 -> 3 | GTL: ...`; ไม่แสดง OTL/GTL พร้อมกันและไม่แสดง Cell003 ใน hover
- อัปเดต root `m17adjustfiringmode.md` และ [[Agentic/m17adjustfiringmode|Agentic M17 Adjust Firing Mode Rule]]

## 2026-06-02 | fix | M17 Cell003 side display and hover transition
- ปรับ M17 Panel 3 `ตัวแก้ทิศ` ให้ใช้ fixed `100/CHT RG` จาก initial evidence header, ปัดเป็น whole mil, และ display เป็น `ซ้าย/ขวา` พร้อมค่า แต่ยังเก็บ signed value สำหรับ DF accumulation
- เพิ่ม transition metadata สำหรับ plottable M17 points และขยาย hover comment ให้แสดง `2 -> 3`, GTL direction/range, Add/Drop, และ Cell003
- อัปเดต root `m17adjustfiringmode.md` และ [[Agentic/m17adjustfiringmode|Agentic M17 Adjust Firing Mode Rule]]

## 2026-06-02 | fix | M17 sequential OTL corrections and accumulated DF
- Updated `m17adjustfiringmode.md` and `TC/wiki/Agentic/m17adjustfiringmode.md` to lock M17 adjustment rows as sequential OTL deltas: first row from target center, later rows from previous plotted point, with lifecycle rows not advancing the plot.
- Backend M17 projection now reports Panel 3 GTL correction as previous-to-current delta, carries Drop/D metadata for `ลด`, signs Cell 003 as left positive/right negative, and accumulates DF from initial `CHT DF`.

## 2026-06-02 | ui | M17 evidence header separators
- ปรับ Header `PANEL 3 DF / QE` ของ M17 record modal ให้คั่นหลักฐานยิงเริ่มแรกด้วย `|` ระหว่าง `CHG`, `CHT DF`, `100/CHT RG`, `CHT RG`, และ `ELEV`

## 2026-06-02 | ui/computation | M17 primary direct CHT firing data
- ปรับ rule และ frontend path สำหรับ `PRIMARY COMPUTATION` เมื่อเลือก `M17 Adjust Fire` ให้ใช้ `CHT DF` และ `ELEV @ CHT RG` ยิงตรง
- เพิ่ม inactive shade สำหรับ Drift/DFT และ SI/SITE พร้อม snapshot flags เพื่อให้ Fire Order/Firing Sheet ไม่ recompute ค่าที่ไม่ใช้กลับมา
- อัปเดต root `FireMissionProcessing.md`, `m17adjustfiringmode.md`, [[Agentic/fire-mission-processing|Agentic Fire Mission Processing Rule]], และ [[Agentic/m17adjustfiringmode|Agentic M17 Adjust Firing Mode Rule]]

## 2026-06-02 | backend/ui | M17 initial firing evidence header
- เพิ่ม `firingSolutionContext.initialEvidence` ใน M17 projection สำหรับ `CHG`, `CHT DF`, `100/CHT RG`, `CHT RG`, และ `ELEV`
- เปลี่ยน Header `PANEL 3 DF / QE` ของ M17 record modal ให้ render metric chips จาก backend evidence แทน `CHT RG เริ่มแรก` / `BASE`
- อัปเดต root `m17adjustfiringmode.md` และ [[Agentic/m17adjustfiringmode|Agentic M17 Adjust Firing Mode Rule]]

## 2026-06-02 | ui | Primary Computation adjust-fire method DDL
- ปรับ `PRIMARY COMPUTATION` ให้ DDL วิธีปรับการยิงเป็น source แสดงสถานะหลัก โดยไม่แสดง badge แยกหลังเลือก
- เพิ่ม rule ว่า DDL หลัง Fire Order/EOM ต้อง disabled แต่ยังแสดงค่าที่เลือก และ `Precision Registration` ยังแสดงปุ่ม `Lazy Z`
- อัปเดต `FireMissionProcessing.md` ให้ตรงกับ behavior ใหม่

## 2026-06-02 | ui | M17 Panel 3 DF column order
- ย้ายคอลัมน์ `DF` ใน Panel 3 มาอยู่ถัดจาก Cell 003 `ตัวแก้ทิศ` เพื่อให้ cell order เป็น `GTL ทิศ` → `ตัวแก้ทิศ` → `DF`

## 2026-06-02 | backend/ui | M17 fixed initial CHT RG direction factor
- เปลี่ยนสูตร Panel 3 `ตัวแก้ทิศ` เป็น `(((100 / CHT_RG_initial_km) * 1.0186) * Cell 002) / 100` โดย backend ใช้ `CHT RG เริ่มแรก` แบบ fixed และ magnitude จาก `GTL ทิศ`
- เพิ่ม `firingSolutionContext.initialChartRange` ใน M17 projection และแสดง `CHT RG เริ่มแรก`/`BASE` ข้าง header `PANEL 3 DF / QE`
- อัปเดต root `m17adjustfiringmode.md` และ [[Agentic/m17adjustfiringmode|Agentic M17 Adjust Firing Mode Rule]]

## 2026-06-02 | backend/ui | M17 Panel 3 direction factor column
- เพิ่ม backend field `adjustmentTableRows[].correction.gtl.directionFactor` สำหรับคอลัมน์ `ตัวแก้ทิศ` โดยใช้สูตร `(100 / Chart RG km) * 1.0186` และ Round Half to Even ที่ 0.1 mil
- เพิ่มคอลัมน์ `ตัวแก้ทิศ` ด้านขวาของ `GTL ทิศ` ใน Panel 3 และปรับ colgroup ให้ยังเป็น single-surface numbered table
- อัปเดต root `m17adjustfiringmode.md` และ [[Agentic/m17adjustfiringmode|Agentic M17 Adjust Firing Mode Rule]]

## 2026-06-02 | fix | HUB Firing Table modal viewport
- แก้ HUB `FIRING TABLE` fullscreen modal ให้ Firing Table panel ใช้ full-height flex layout พร้อม internal table scroll
- เพิ่ม `min-h-0` / `min-w-0` constraints และ padding ฝั่ง content เพื่อไม่ให้ตารางถูก parent `overflow-hidden` ตัดแถวล่างหรือคอลัมน์ขวา

## 2026-06-02 | fix | M17 OTL direct correction plotting
- แก้ backend M17 OTL plot offsets ให้ตาม correction command โดยตรง: `ซ้าย` = ซ้าย OTL, `ขวา` = ขวา OTL, `เพิ่ม` = forward OTL, `ลด` = back OTL
- ปรับ observed-deflection fallback ให้ derive correction side ก่อน plot ไม่ใช้ observed side ตรง ๆ
- อัปเดต root `m17adjustfiringmode.md` และ [[Agentic/m17adjustfiringmode|Agentic M17 Adjust Firing Mode Rule]]

## 2026-06-02 | fix | M17 Panel 3 preserves Panel 1 direction labels
- ปรับ Panel 3 GTL correction display ให้คง direction labels จาก Panel 1 (`ซ้าย`/`ขวา`, `เพิ่ม`/`ลด`) และใช้เฉพาะ magnitude จาก GTL offset
- อัปเดต root `m17adjustfiringmode.md` และ [[Agentic/m17adjustfiringmode|Agentic M17 Adjust Firing Mode Rule]]

## 2026-06-02 | fix | M17 Panel 3 GTL direction semantics
- แก้ Panel 3 GTL direction display ให้ใช้ correction-command semantics เดียวกับ Panel 1: right-offset บวก = `ซ้าย`, right-offset ลบ = `ขวา`
- คง range semantics เดิม: along-offset ลบ = `เพิ่ม`, along-offset บวก = `ลด`
- อัปเดต root `m17adjustfiringmode.md` และ [[Agentic/m17adjustfiringmode|Agentic M17 Adjust Firing Mode Rule]]

## 2026-06-02 | ui/backend | M17 Panel 3 GTL correction display
- เพิ่ม GTL correction summary ใน backend `adjustmentTableRows[]` โดย reproject OTL plot offset เข้า GTL และคืน row warning เมื่อ GTL geometry ไม่ครบ
- ปรับ Panel 3 ให้แสดง `GTL ทิศ` / `GTL ระยะ` จาก backend แทน correction frame เดิม ขณะที่ DF/QE flow ยังใช้ adjusted target เดิม
- ปรับ Panel 1/3 numbered tables เป็น single surface ใช้ panel border เป็นขอบนอก ลด row/cell density ประมาณ 30% และลบ `LINK`/`LINKED`
- อัปเดต root `m17adjustfiringmode.md` และ [[Agentic/m17adjustfiringmode|Agentic M17 Adjust Firing Mode Rule]]

## 2026-06-01 | fix | M17 Adjust hook order
- แก้ React error `Rendered more hooks than during the previous render` ใน `M17AdjustFiringPanel`
- ย้าย wheel zoom `useCallback` ให้อยู่ก่อน early return branches เพื่อให้จำนวน hooks คงที่ทุก render

## 2026-06-01 | ui | Hip Shoot input layout revision
- ปรับ `HipShootFiringPointManager` ให้ reference points เป็น single-line rows บน desktop และ wrap เป็น grid responsive เมื่อพื้นที่แคบ
- ตั้ง `Source` default ของ Hip Shoot references เป็น `Manual Grid` และให้ `Position / KP` เริ่มที่ placeholder `เลือกจุดอ้างอิง`
- ย้าย `Altitude`, `Solved Easting`, และ `Solved Northing` มาอยู่ row เดียวกัน พร้อม missing-field red state และ solved glow เฉพาะ namespace `hip-shoot-*`
- ลบ missing-reference status text เดิมออกจาก UI โดยยังคง validation block save และ error geometry อื่นไว้

## 2026-06-01 | ui | M17 Adjust fixed 20m grid
- ถอด toggle `1 SQ` / `5m` / `10m` / `20m` ออกจาก M17 Adjust header
- Fix M17 Adjust board grid เป็น `1 SQ = 20m` เสมอ โดยยังคง wheel/scroll zoom แยกจาก grid scale
- อัปเดต root `m17adjustfiringmode.md` และ [[Agentic/m17adjustfiringmode|Agentic M17 Adjust Firing Mode Rule]] ให้ระบุว่าไม่มี scale toggle

## 2026-06-01 | ui | M17 Adjust default scale and wheel zoom
- ปรับ M17 Adjust scale default เป็น `1 SQ = 20m`
- ซ่อน label `1 SQ = ... M` ด้านล่างในตัว M17 board โดยให้ active scale อยู่ที่ header control เท่านั้น
- ถอด component ปุ่ม zoom `+/-/reset` และเปลี่ยนเป็น wheel/scroll zoom บน board โดยตรง
- อัปเดต root `m17adjustfiringmode.md` และ [[Agentic/m17adjustfiringmode|Agentic M17 Adjust Firing Mode Rule]] ให้ล็อก behavior ล่าสุด

## 2026-06-01 | ui | M17 Adjust numbered correction tables
- ปรับ Panel 1 ของ M17 Adjust record modal ให้เป็น numbered-cell table สำหรับ round/source, แก้ทิศ, แก้ระยะ, และ action
- ปรับ Panel 3 ให้เป็น numbered-cell DF/QE table โดยใช้ cell-numbering convention เดียวกับ Panel 1
- อัปเดต root `m17adjustfiringmode.md` และ [[Agentic/m17adjustfiringmode|Agentic M17 Adjust Firing Mode Rule]] ให้ล็อก table behavior ล่าสุด

## 2026-06-01 | ui | M17 Adjust record modal single surface
- ปรับ M17 Adjust record modal 3 panel ให้เป็น single continuous surface มี divider ภายในแทน panel cards แยกกัน
- ปรับ Panel 1 records ให้เป็น single-line rows รวม round/source, ผลการแก้หรือ input, และ action buttons ในแถวเดียว
- ปรับ Panel 3 DF/QE projection ให้ reuse single-line row structure แบบ Panel 1 แทน detached table block
- อัปเดต root `m17adjustfiringmode.md` และ [[Agentic/m17adjustfiringmode|Agentic M17 Adjust Firing Mode Rule]] ให้ล็อก layout behavior ใหม่

## 2026-06-01 | ui | M17 Adjust record modal three-panel separation
- แยก M17 Adjust `บันทึกผลการยิง` ออกจาก CFF Summary legacy modal; M17 preview header เปิด modal 3 panel: ผลการแก้ / M17 / DF-QE table
- ขยาย backend M17 projection response ด้วย `adjustmentTableRows[]` สำหรับ correction-only rows, adjusted target chart range, DF, QE, และ warnings เมื่อ setup/Table F/G ไม่ครบ
- Manual M17 rows preview ผ่าน endpoint เดิมและ save ผ่าน `MissionRound`; saved CFF Summary rounds แสดงเป็น linked canonical rows
- อัปเดต root `m17adjustfiringmode.md`, [[Agentic/m17adjustfiringmode|Agentic M17 Adjust Firing Mode Rule]], `FireMissionProcessing.md`, และ [[Agentic/fire-mission-processing|Fire Mission Processing Rule]]

## 2026-06-01 | ui | M17 Adjust scale zoom and OTL/GTL checks
- ปรับ backend M17 Adjust projection ให้ OT/GTL range ใช้ grid coordinate delta × 10m และเพิ่ม `board.frames.otl/gtl` พร้อม per-point center-distance checks
- เพิ่ม HUB M17 display controls: `1 SQ = 5m/10m/20m`, zoom controls, และปุ่ม frame `GTL`/`OTL` บน board โดยไม่ mutate `MissionRound`
- อัปเดต root `m17adjustfiringmode.md` และ [[Agentic/m17adjustfiringmode|Agentic M17 Adjust Firing Mode Rule]] ให้ล็อก behavior ใหม่

## 2026-06-01 | fix | HUB Record of Fire modal render path
- แก้ Modal `บันทึกผลการยิง` ใน HUB ที่กดแล้วไม่ขึ้น เพราะ `ScenarioPage` return HUB branch ก่อนถึง JSX modal เดิม
- ย้าย Modal `บันทึกผลการยิง` และ `บันทึกหลักฐานกะกำหนด` เป็น `adjustmentModals` shared JSX แล้ว render ทั้ง HUB และ Classic โดยไม่ switch กลับ Classic
- คง M17 Adjust draft preview และ `MissionRound` save flow เดิม

## 2026-06-01 | ui | M17 Adjust Firing Mode rule and backend projection
- สร้าง root `m17adjustfiringmode.md` และ [[Agentic/m17adjustfiringmode|Agentic M17 Adjust Firing Mode Rule]] พร้อม trigger/navigation ใน schema, `AGENTS.md`, `CLAUDE.md`, index, และ overview
- อัปเดต `FireMissionProcessing.md` และ [[Agentic/fire-mission-processing|Fire Mission Processing Rule]] ให้ M17 Adjust ใช้ backend projection, แยกจาก Special Correction, และไม่ plot `ยิงซ้ำ`/`จบภารกิจ`
- เพิ่ม backend service/API `GET /api/missions/:id/m17-adjust-firing` และ `POST /api/missions/:id/m17-adjust-firing/preview` โดยใช้ `MissionRound`/JSON fields เดิม
- เพิ่ม HUB switch Chart/M17 และปุ่ม Header เปิด Modal `บันทึกผลการยิง`; M17 panel render จาก backend projection/preview shape เดียวกัน

## 2026-06-01 | ui | Separate FP and Hip Shoot modals
- แยก `FiringPointManager` ให้กลับเป็น Manual FP manager เท่านั้น
- สร้าง `HipShootFiringPointManager` เป็น component/modal เฉพาะสำหรับ Hip Shoot พร้อม design namespace `hip-shoot-*`
- ปรับ Hub `Hip Shoot` button ให้เปิด `hub-hip-shoot` คนละ modal กับ `FP`; root `hipshoot.md` และ [[Agentic/hipshoot|Agentic Hip Shoot FP Mode Rule]] ระบุห้ามรวม design/component
- Entry นี้ supersede layout ก่อนหน้าที่เคยทำ Hip Shoot เป็น mode ใน FP modal; ตอนนี้ FP modal และ Hip Shoot modal แยกกันคนละ design

## 2026-06-01 | ui | Hip Shoot two-panel modal
- ปรับ Hub `FIRING POINT` modal เป็น `80vw`
- จัด Hip Shoot workflow เป็น 2 panel: ซ้าย input/reference/action และขวา Chart Preview เต็มความสูงของ modal
- คง Manual `FP` flow เป็นฟอร์มเดิมโดยไม่แสดง chart panel

## 2026-06-01 | ui | Hip Shoot separate FP header button
- ย้าย entry point ของ Hip Shoot ออกจาก `+FP` flow ใน Hub `FIRING POINT` modal
- เพิ่มปุ่ม `Hip Shoot` แยกข้างปุ่ม `FP` ที่ header ของ Hub `FIRING POINT` panel; `FP` เปิด Manual Grid เท่านั้น ส่วน `Hip Shoot` เปิด workflow Hip Shoot โดยตรง
- อัปเดต root `hipshoot.md` และ [[Agentic/hipshoot|Agentic Hip Shoot FP Mode Rule]] ให้ตรงกับ interaction ใหม่

## 2026-06-01 | ui | Hip Shoot FP mode
- สร้าง root `hipshoot.md` และ [[Agentic/hipshoot|Agentic Hip Shoot FP Mode Rule]] สำหรับ emergency occupation/self-location, back-direction solve, preview constraints, และ active-FP Safety side effects
- อัปเดต [[Agentic/schema|Agentic Schema]], `AGENTS.md`, `CLAUDE.md`, [[Agentic/00-overview|Agentic overview]], และ [[index|index.md]] ให้มี trigger/navigation ของ Hip Shoot
- เพิ่ม frontend helper/overlay และ Hub `FIRING POINT` modal mode `Manual Grid` / `Hip Shoot` พร้อม validation, preview, save-active behavior, `DF 4400`, Safety diagram persist, และ Safety Block auto-execute เมื่อ prerequisites ครบ

## 2026-05-29 | ui | Remove HUD display mode
- เอา `HUD` ออกจาก display mode selector และ fallback localStorage `fdc-display-mode` เดิมที่เป็น `hud` ให้กลับไป `hub`
- คง `HUB` และ `CLASSIC` เป็นสองโหมดใช้งาน โดยไม่ลบ `hud-*` CSS/modal chrome ที่โหมดอื่นยังใช้ร่วมกัน

## 2026-05-29 | ui | Tactical Chakra typography revision
- เปลี่ยนมาตรฐาน font จาก IBM Plex Pair เป็น Chakra Petch ทั้งระบบ เพื่อให้ภาพรวม tactical/HUD ชัดขึ้นและใช้ family เดียวกับไทย/อังกฤษ
- ขยาย global typography scale +4px และ chart/canvas/SVG labels +2px ผ่าน token กลางใน frontend
- อัปเดต root `fontset.md`, [[Agentic/fontset|Agentic Font Set]], [[Agentic/schema|Agentic Schema]], `AGENTS.md`, และ `CLAUDE.md` ให้ใช้ Chakra Petch เป็นมาตรฐานใหม่

## 2026-05-29 | ui | Global FDC typography fontset
- สร้าง root `fontset.md` และ [[Agentic/fontset|Agentic Font Set]] เป็นมาตรฐาน typography/contrast/label-value สำหรับ frontend ทั้งระบบ
- อัปเดต [[Agentic/schema|Agentic Schema]], `AGENTS.md`, และ `CLAUDE.md` ให้ frontend typography/chart label/readability work ต้องอ่าน fontset ก่อน
- กำหนด IBM Plex Pair เป็น font system หลัก แทน `Orbitron` และ `JetBrains Mono`

## 2026-05-29 | fix | Met Message form controls and red modal tone
- เปลี่ยนชื่อปุ่ม launcher เป็น `Met Message` และปรับ header ของ two-panel workspace `RECORD`/`INPUT` ให้ใช้ระยะเท่ากัน
- ปรับ DA Form 3677 modal path ให้มี red-tinted Met Message treatment ตามปุ่มแดง
- เปลี่ยน action row ของ Met Message form เป็น `ล้าง`, `สุ่มค่า`, `บันทึก` และเพิ่ม randomizer สำหรับค่า computer met message ภายใน format ที่ form รองรับ
- อัปเดต root `metsection.md` และ [[Agentic/metsection|Agentic Met Section Rule]] ให้ตรงกับ behavior ใหม่

## 2026-05-29 | fix | Met Massage inline record/input panels
- เอาหัวข้อ `MET TYPE` ออกจาก Met launcher panel และเปลี่ยนปุ่ม `Metmessage` เป็น `Met Massage`
- ปรับปุ่ม `Met Massage` ให้ไม่เปิด modal แต่แสดง inline workspace สอง panel: ซ้าย `Record` รายการ Met Message และขวา `Input` สำหรับ DA Form 3677
- แยกฟอร์ม Met Message ให้ใช้ซ้ำได้ทั้ง modal เดิมและ inline panel ใหม่ โดยไม่เปลี่ยน API/schema/persistence
- อัปเดต root `metsection.md` และ [[Agentic/metsection|Agentic Met Section Rule]] ให้ตรงกับ behavior ใหม่

## 2026-05-29 | fix | Metmessage moved into Met Type panel
- ย้ายปุ่มแดง `Metmessage` จาก absolute/footer placement เข้าไปอยู่ล่างสุดใน `MET TYPE` panel เดียวกับ `CONCURRENT MET`, `MET + VE`, และ `SUBSEQUENT MET`
- ลบ bottom padding ที่กันพื้นที่ footer-style เดิม และคง behavior เปิด modal DA Form 3677 / Met Message เดิม
- อัปเดต root `metsection.md` และ [[Agentic/metsection|Agentic Met Section Rule]] ให้ rule ตำแหน่งปุ่มตรงกับ UI ใหม่

## 2026-05-29 | fix | Metmessage quick-add button placement
- เพิ่มปุ่มแดง `Metmessage` ที่มุมซ้ายล่างของ Met Correction panel เพื่อเปิด modal DA Form 3677 / Met Message
- อัปเดต root `metsection.md` และ [[Agentic/metsection|Agentic Met Section Rule]] ให้บันทึก rule ตำแหน่ง/สีของปุ่ม quick-add นี้

## 2026-05-29 | content | Met Section standing rule and Agentic mirror
- สร้าง root `metsection.md` เป็น source-of-truth สำหรับ Met Section / Met Correction button, Met Message checking, Concurrent/Subsequent/Met+VE, DA Form 4200, และ `MetCorrectionRecord`
- สร้าง [[Agentic/metsection|Agentic Met Section Rule]] เป็น mirror พร้อม doctrine references ไป Ch.1, Ch.7, Ch.10, Ch.11, Ch.17, Ch.18, และ FM 6-40 Ch.3
- อัปเดต [[Agentic/schema|Agentic Schema]], `AGENTS.md`, `CLAUDE.md`, [[index|index.md]], และ [[Agentic/00-overview|Agentic overview]] ให้มี trigger/navigation ของ Met Section

## 2026-05-29 | ui | Unit Detail modal layout
- ปรับ `frontend/src/components/CFF/UnitDetailManager.jsx` ให้ Unit Detail modal มี section selector พร้อม icon/count และ active panel header
- ปรับ `FiringUnitManager`, `StationManager`, และ `ObserverManager` ให้ layout แยก record list กับ edit form แบบ responsive เพื่อใช้งานใน modal ได้ง่ายขึ้น
- เพิ่ม CSS ใน `frontend/src/index.css` สำหรับ modal workspace, manager panes, row actions, responsive breakpoints, และ day mode
- ถอด active panel header/count (`records`) และปรับ modal ให้เป็น single surface โดยลด nested card styling ใน tab, list/form panes, rows, และ MVV gun rows
- ปรับ Firing Unit records เป็น 3 บรรทัด (`Call Sign/Unit`, `AZ/DF`, `GUNS/MVV`) และทำ input `จำนวนกระบอกปืน (MVV)` เป็นสีเขียวเรืองแสง
- ปรับ Firing Unit record เป็น 2 บรรทัด โดยรวม `AZ/DF/GUNS/MVV` ในบรรทัดเดียวและแยกสีค่าตัวเลขให้เด่น
- ย้ายปุ่ม submit ของ Firing Unit form ไปชิดขวาล่าง เปลี่ยน label เป็น `บันทึก` และลดความสูงปุ่มให้พอดีเนื้อหา
- ย้ายปุ่ม `แก้ไข`/`ลบ` ของ record ไปอยู่มุมขวาล่าง เพื่อให้ข้อมูล record ใช้ความกว้างเต็มและบรรทัด `AZ/DF/GUNS/MVV` อยู่บรรทัดเดียว
- ปรับ Unit Detail modal ให้ height fit ตาม content โดยถอด fixed `h-[86vh]` และคง `max-height` พร้อม scroll เมื่อเนื้อหาสูงเกินจอ
- ตั้งค่าเริ่มต้น Firing Unit MVV เป็น 4 กระบอกและปรับแต่ละแถวปืนให้เป็น single-line grid
- ลบ helper text/summary ใต้ MVV rows และเปลี่ยนตัวเลือก `หน้า/หลัง` กับ `ซ้าย/ขวา` เป็น toggle สีตามทิศทาง
- ถอดหัวข้อ/count `รายการหน่วยยิง`, รวมช่อง Call Sign/ชื่อหน่วย/นามย่อเป็นแถวเดียว, และแยก toggle กับช่องตัวเลข offset พร้อมลดช่อง MVV ใน gun row

## 2026-05-28 | fix | Fire Order Distribution Thai sheaf labels
- เพิ่ม mapping กลางของ Element 4 `Distribution (Sheaf)`: `PARALLEL` -> `กรวยปกติ`, `CONVERGED` -> `กรวยปิด`, `OPEN` -> `กรวยเปิด`, `SPECIAL` -> `กรวยพิเศษ`
- ปรับ Issue Fire Order, Fire Order SOP, SOP detail, และ Firing Sheet summary ให้แสดง label ไทยตามลำดับที่กำหนด โดย payload ยังเก็บ canonical value เดิม
- อัปเดต root `FireOrder.md`, `FireMissionProcessing.md`, `firingsheet.md`, และ Agentic mirror/shared pages ที่เกี่ยวข้อง

## 2026-05-28 | fix | Fire Order Element 8 labels and Element 9 fuze DDL
- ปรับ label DDL ของ Element 8 จาก `Lot / งวดงาน` เป็น `งวดงาน` และจาก `CHG / ส่วนบรรจุ` เป็น `ส่วนบรรจุ`
- จำกัด Element 9 `Fuze in Effect` ในหน้า Issue Fire Order และ Fire Order SOP ให้เหลือ `ช.ไว`, `ช.เวลา`, `ช.วีที` โดย payload ยังเป็น `QUICK`, `TIME`, `VT`
- อัปเดต root `FireOrder.md`, `FireMissionProcessing.md`, `firingsheet.md`, และ Agentic mirror/shared pages ที่เกี่ยวข้อง

## 2026-05-28 | fix | Fire Order Element 8 split Lot/CHG DDL
- ปรับหน้า Issue Fire Order และ Fire Order SOP ให้ Element 8 แยก DDL เป็น `งวดงาน` (`งวดงาน ก/ข/ค`) และ `ส่วนบรรจุ` (`บจ. X`)
- คง payload เดิมเป็น `lotChgEffect` string โดยรวมเป็น format ใหม่ เช่น `งวดงาน ก บจ. 4`; legacy `LOT A/H CHG 4` ยัง parse ได้
- อัปเดต root `FireOrder.md`, `FireMissionProcessing.md`, `firingsheet.md`, และ Agentic mirror/shared pages ที่เกี่ยวข้อง

## 2026-05-28 | fix | Projectile Thai display mapping
- เพิ่ม mapping กลางของ `Projectile`: `HE` ระเบิด/รบ., `WP` ควันขาว/คข., `ICM` ระเบิดปรับปรุง/ICM, `ILLUM` กระสุนส่องแสง/สส., `SMOKE` ควัน/ค., `RAP` ต่อระยะ/ต่อระยะ
- ปรับ Fire Order/CFF/Hub/Computation/SOP/Firing Sheet display ให้ DDL แสดงไทยเต็มพร้อม canonical และ worksheet/command compact ใช้ไทยย่อ โดยยังเก็บ payload เป็น canonical value เดิม
- อัปเดต root `FireOrder.md`, `firingsheet.md`, และ Agentic mirror pages ที่เกี่ยวข้อง

## 2026-05-28 | fix | Global numeric input spinner rule
- เพิ่ม global CSS ใน `frontend/src/index.css` เพื่อซ่อน native spinner/stepper ของ `input[type='number']` ทั้ง WebKit และ Firefox
- เพิ่ม Frontend SOP rule ว่า numeric input ต้องเป็น typed-entry only เว้น user สั่งเฉพาะจุด และ sync compact root instructions `AGENTS.md` / `CLAUDE.md`

## 2026-05-28 | fix | Fire Order Element 6 numeric round input
- ปรับหน้า Issue Fire Order ให้ Element 6 `Method of Fire for Effect` รับเฉพาะตัวเลขจำนวนรอบยิง และแสดงหน่วย `ROUND(S)` เป็น suffix
- เก็บ `methodOfFireEffect` เป็น count ล้วน เช่น `2`; Fire Order summary และ worksheet display เติม `ROUND(S)` ด้วย formatter
- อัปเดต root `FireOrder.md`, `firingsheet.md`, และ Agentic mirror pages ที่เกี่ยวข้อง

## 2026-05-28 | fix | Fire Order Special Instructions mils layout
- ปรับหน้า Issue Fire Order ให้ input `mils` ของ Element 5 อยู่ฝั่งขวาใน checkbox cell เดียวกัน ไม่ขึ้น line ใหม่
- ปรับ `ยิงกวาดเป็นเขต` (`SWEEP_ZONE`) ให้กิน 2 columns ของ Special Instructions grid โดยคง validation, lock state, และ payload เดิม

## 2026-05-28 | fix | Fire Order Special Instructions auto-lock and mils
- เพิ่ม rule ให้ Hub `Special Correction` toggle ON auto-select/lock `ตัวแก้พิเศษ` และ `Angle = มุมยิงใหญ่` auto-select/lock `มุมยิงใหญ่` ตอนออก Fire Order
- เพิ่ม `specialInstructionDetails` สำหรับค่า `mils` ของ `มุมภาค`, `ยิงกวาด`, `ยิงเป็นเขต`, และ `ยิงกวาดเป็นเขต`
- บังคับ validation integer mils และ mutual exclusion ของ `ยิงกวาด/ยิงเป็นเขต/ยิงกวาดเป็นเขต`; อัปเดต Fire Order display กับ worksheet Cell 85 ให้แสดงค่า mils
- อัปเดต root `FireOrder.md`, `FireMissionProcessing.md`, `firingsheet.md` และ Agentic mirror pages ที่เกี่ยวข้อง

## 2026-05-28 | fix | Fire Order Special Instructions checkbox mapping
- เปลี่ยน Fire Order Element 5 จาก DDL เดี่ยวเป็น checkbox หลายรายการ โดย payload เก็บ `specialInstructions` เป็น canonical array และค่า default เป็น `[]`
- เพิ่ม mapping กลาง `SPECIAL_INSTRUCTION_OPTIONS` พร้อม English, Eng Abbr, ไทย, ไทยย่อ สำหรับ 9 รายการตามลำดับที่กำหนด
- ปรับ Fire Order issue UI, Fire Order SOP UI, SOP detail, Firing Sheet summary, worksheet Cell 85, และ High Angle marker บน Firing Chart ให้รองรับ array พร้อม legacy string normalization
- อัปเดต root `FireOrder.md`, `FireMissionProcessing.md`, และ `firingsheet.md`

## 2026-05-28 | content | Agentic standing-rule wiki — refactor + dedup root rule docs
- สร้าง `TC/wiki/Agentic/` เป็น Obsidian-linked layer ของ program standing rules: `00-overview`, `schema`, mirror pages (`fire-order`, `fire-mission-processing`, `firing-sheet`, `correction-choice`, `rounding-rule`, `dtg`), และ `safety/safety-rule`
- ดึงกฎที่ซ้ำหลาย root file เป็น canonical `shared/` pages: `five-requirements`, `unit-to-fire-mapping`, `ammo-count`, `issue-snapshot`, `target-number`, `element-discipline` (แต่ละ page มี `> Duplicated in:` list)
- ย้าย Safety change log (~500 บรรทัด) จาก root `SafetyRule.md` → `TC/wiki/Agentic/safety/changelog.md`; root เหลือ rules + stub pointer
- dedup schema ของ `CLAUDE.md` ≈ `AGENTS.md` → `TC/wiki/Agentic/schema.md`; root ทั้งคู่เหลือ compact core (scope, trigger table, FDO Standing Orders, Frontend SOP essentials) + pointer
- เพิ่ม section `## Agentic — Program Standing Rules` ใน `index.md` และ repoint broken `[[../DTG]]`/`[[../FireOrder]]` (ชี้นอก vault) ไป in-vault Agentic mirror pages
- root domain rule files (`FireOrder/FireMissionProcessing/Ammocount/firingsheet/CorrectionChoice/ROUNDING_RULE/DTG`) ยัง intact เป็น source-of-truth; Agentic เป็น mirror/dedup layer

## 2026-05-28 | fix | Worksheet circled round count up to 50
- ขยาย `formatCircledNumber()` ใน `ComputationPanel` ให้รองรับเลขวงกลม `①` ถึง `㊿` เพื่อให้ `30 ROUNDS` แสดงเป็น `㉚` ใน worksheet command line และ Cell 120
- อัปเดต root `Ammocount.md` และ `firingsheet.md` ให้ระบุว่าเลขวงกลมต้องรองรับอย่างน้อยถึง `㊿`

## 2026-05-28 | fix | Firing Sheet command line and Fire Order target number issue
- แก้ worksheet command line สำหรับ non-adjust mission ไม่ให้บันทึกหรือแสดง `N/A - Not Applicable`; ให้ใช้ Fire Order Elements 6-9 แทน Element 2
- คง `Cell 120` เป็นยอดจำหน่ายกระสุนจริงรวมทุกกระบอก โดยคำนวณ `roundsOrderedPerGun * unitToFireGunCount`
- ปรับ Fire Order issue API ให้ assign `targetNumber` ตอนออก Fire Order, preserve `cff.targetNumber` ถ้ามี, และ increment `scenario.missionCounter` เฉพาะเมื่อออกเลขใหม่
- อัปเดต root `Ammocount.md`, `firingsheet.md`, [[../FireOrder|FireOrder.md]], และ root `FireMissionProcessing.md`

## 2026-05-28 | fix | Unit to Fire Thai DDL and ammo count mapping
- เพิ่ม mapping กลางสำหรับ `Unit to Fire`: `BATTERY` -> `ร้อย.472`, `1ST_PLT` -> `มว.1`, `2ND_PLT` -> `มว.2`, `LEFT/CENTER/RIGHT` -> `คู่ซ้าย/คู่กลาง/คู่ขวา`, และรายกระบอก `#1` ถึง `#4`
- ปรับ Fire Order issue DDL, Fire Order SOP DDL, SOP detail, Firing Sheet summary, worksheet label, repeat-fire label, และ Fire For Effect ammo count ให้ใช้ mapping เดียวกัน
- ปรับการนับกระสุนให้ `ร้อย.472` ใช้ `firingUnit.gunCount` หรือ default `4`, `มว.1/มว.2/คู่ซ้าย/คู่กลาง/คู่ขวา` ใช้ `2`, และ `#1` ถึง `#4` ใช้ `1`
- อัปเดต root `Ammocount.md`, `firingsheet.md`, [[../FireOrder|FireOrder.md]], และ root `FireMissionProcessing.md`

## 2026-05-28 | fix | Fire Order adjusting element N/A for non-adjust missions
- แก้ `frontend/src/components/FireOrder/FireOrderPanel.jsx` ให้ Element 2 แสดง `N/A - Not Applicable` / `ไม่ใช้กับภารกิจนี้` เป็นเฉดเทาเมื่อ CFF warning order ไม่ใช่ `ADJUST FIRE`
- ปรับ payload ตอนออก Fire Order สำหรับ non-adjust missions ให้ล้าง adjusting fields และบันทึก `adjustingElementApplicable: false` เพื่อไม่ให้ค่า default ถูกใช้เป็น adjusting data
- ปรับ `frontend/src/components/FiringSheet/FiringSheet.jsx` ให้ Fire Order summary แสดง Element 2 เป็น `N/A - Not Applicable` สำหรับ non-adjust missions
- ปรับ `ComputationPanel` และ firing sheet option label ให้ไม่ fallback ไปใช้ adjustment projectile/fuze/charge เมื่อ warning order ไม่ใช่ `ADJUST FIRE`
- อัปเดต [[../FireOrder|FireOrder.md]] และ root `FireMissionProcessing.md` ให้ระบุ rule นี้

## 2026-05-28 | fix | Fire Order issue UI splits elements 6-9
- แก้ `frontend/src/components/FireOrder/FireOrderPanel.jsx` ให้ Fire Order Elements 6, 7, 8, และ 9 แสดงเป็นคนละ row/control แทนการรวมเป็น `6-9 Fire for Effect`
- อัปเดต root `FireMissionProcessing.md` ให้ rule ของ Fire Mission Processing อ้าง line discipline จาก [[../FireOrder|FireOrder.md]]

## 2026-05-28 | fix | Fire Order elements 6-9 line discipline
- อัปเดต [[../FireOrder|FireOrder.md]] เพิ่ม rule ว่า Fire Order Elements 6, 7, 8, และ 9 ต้องแยกเป็น line/control ของตัวเอง
- ระบุว่าห้ามรวม Elements 6-9 เป็นกลุ่มเดียวแบบ `6-9 Fire for Effect` และ Element 8 แยก Lot/Charge ได้เฉพาะใต้ line ของ Element 8

## 2026-05-28 | content | Fire Order root rule and gap assessment
- สร้าง [[../FireOrder|FireOrder.md]] ที่ root เป็น standing rule และ gap assessment สำหรับ Fire Order, MTO, Fire Commands, และ Fire Mission Processing
- สรุปข้อมูลที่โปรเจคมีอยู่จริง: doctrine/wiki, CFF JSON, Fire Order JSON, computation snapshot, firing sheets, firing tables, met records, registration corrections, safety state, และ root rule docs
- จัดรายการสิ่งที่ยังขาดสำหรับใช้งานจริงตาม Five Requirements for Accurate Predicted Fire
- อัปเดต [[index|index.md]] เพิ่มลิงก์ไป Fire Order root rule

## 2026-05-27 | fix | Observer Grid Plot CHT RG units
- แก้ [[exercises/observer-grid-plot-r472-t1-t2-answer-key|Answer Key — ร้อย.ป.472 Observer Grid Plot]] ให้ CHT RG เป็น meters ตาม rule `1 coordinate unit = 10m` และแสดง nearest 10m
- ปรับ [[exercises/observer-grid-plot-r472-t1-t2|Exercise — ร้อย.ป.472 Observer Grid Plot: ต.1 / ต.2]] ให้ทุกคู่ยังอยู่ในกรอบ E 9000–9500 / N 9300–9800 และ CHT RG อยู่ในช่วง 2000–3000m
- เพิ่มคำอธิบายหน่วยในเฉลยเพื่อป้องกันการอ่านค่า 223 เป็น 223m แทน 2230m
- แก้ [[exercises/polar-plot-r472-t1-t2-answer-key|Answer Key — ร้อย.ป.472 Polar Plot]] ให้ใช้ Distance meters / 10 เมื่อลงพิกัด chart และให้ Chart RG เป็น meters

## 2026-05-26 | fix | Observer Grid Plot bounded to 90009300-95009800
- ปรับ [[exercises/observer-grid-plot-r472-t1-t2|Exercise — ร้อย.ป.472 Observer Grid Plot: ต.1 / ต.2]] ให้ทุกพิกัดอยู่ในกรอบ E 9000–9500 / N 9300–9800
- ปรับ [[exercises/observer-grid-plot-r472-t1-t2-answer-key|Answer Key — ร้อย.ป.472 Observer Grid Plot]] ใหม่ทั้งหมดให้ Direction และ CHT RG ตรงกับพิกัดชุดใหม่
- ระบุในโจทย์ว่ากรอบพิกัดใหม่นี้แทนโจทย์ระยะไกลเดิม เพราะกรอบ 500×500m ไม่รองรับระยะ 2000–3000m

## 2026-05-26 | content | ร้อย.ป.472 observer grid plot exercise
- สร้าง [[exercises/observer-grid-plot-r472-t1-t2|Exercise — ร้อย.ป.472 Observer Grid Plot: ต.1 / ต.2]] สำหรับฝึกหา Direction และ CHT RG จากคู่พิกัด ต.-ปม. ต.1 จำนวน 20 คู่ และ ต.2 จำนวน 20 คู่
- สร้าง [[exercises/observer-grid-plot-r472-t1-t2-answer-key|Answer Key — ร้อย.ป.472 Observer Grid Plot]] แยกจากโจทย์ พร้อม Direction และ CHT RG จาก ต. ไป ปม.
- อัปเดต [[index|index.md]] เพิ่มรายการแบบฝึกและเฉลยชุด Observer Grid Plot

## 2026-05-26 | content | ร้อย.ป.472 polar plot exercise
- สร้าง [[exercises/polar-plot-r472-t1-t2|Exercise — ร้อย.ป.472 Polar Plot: ต.1 / ต.2]] สำหรับฝึกกรุยเป้าหมายแบบ polar จาก ต.1 และ ต.2 อย่างละ 10 เป้าหมาย ตามช่วงระยะ 1000–1800m และมุมภาค 6000–1000 mils
- สร้าง [[exercises/polar-plot-r472-t1-t2-answer-key|Answer Key — ร้อย.ป.472 Polar Plot]] แยกจากโจทย์ พร้อม target grid และ chart data จาก active FP รด.1
- อัปเดต [[index|index.md]] เพิ่มหมวดแบบฝึก / Exercises

## 2026-05-15 | fix | Special Sheaf mode for Special Correction
- เพิ่มบริบทใน [[TC-3-09.81/ch18-special-correction|Ch.18 Special Correction]] สำหรับ `Special Sheaf`: ใช้ `Target Attitude` + `Lethal Radius`, right-click drag burst บน M17, snap grid 5m, และใช้ burst รายปืนเป็น aimpoint
- ระบุ save/restore/stale behavior ของ Special Sheaf ทั้ง Classic และ Hub รวมถึง rule ว่า 1 CFF มี active Special Correction mode ได้เพียงรูปแบบเดียว

## 2026-05-13 | fix | Date display without DTG prefix
- ปรับ frontend ให้การแสดงวันที่/เวลาใช้ตัวเลขตาม root `DTG.md` โดยไม่แสดงคำว่า `DTG` ใน UI
- เพิ่มปุ่ม `DETAIL` ที่ Hub `SPECIAL CORRECTION` header เพื่อเปิด Mission Setup evidence modal ของ Special Correction batch

## 2026-05-13 | fix | DTG color palette locked
- ระบุสี DTG global ใน root `DTG.md`: `DD/MMYY` ใช้ขาวนวล `#FFD400`, `TTTT` ใช้ neon yellow `#FFD400`

## 2026-05-13 | fix | Global DTG color segmentation
- บังคับใช้ DTG color segmentation ผ่าน component กลางใน frontend: `DD` สีขาว, `TTTT` สีตัดพื้นหลัง, `MMYY` สีขาว โดยตัวเลขยังติดกันตาม root `DTG.md`
- อัปเดต [[TC-3-09.81/ch10-ucaret-label|Ch.10 UCARET Label Construction]] และ [[TC-3-09.81/ch18-special-correction|Ch.18 Special Correction]] ให้ระบุ color rule ล่าสุด

## 2026-05-13 | fix | DTG contiguous display rule
- ปรับ root `DTG.md` ให้ UI แสดง DTG เป็นตัวเลขติดกันตาม `DDTTTTMMYY` และแยกสี 3 ช่วง `DD` / `TTTT` / `MMYY`
- ปรับ frontend date/time announcements ให้ใช้ `formatDtgStamp()` เป็น rule เดียว และอัปเดต [[TC-3-09.81/ch10-ucaret-label|Ch.10 UCARET Label Construction]] / [[TC-3-09.81/ch18-special-correction|Ch.18 Special Correction]] ให้ตรงกับ rule ล่าสุด

## 2026-05-13 | fix | DTG root rule project-wide
- ย้าย DTG source of truth ไป root `DTG.md`
- ปรับ code/wiki references ให้ program DTG ใช้ `DDTTTTMMYY` จาก formatter กลาง และลบ competing NATO-format DTG rule จาก [[TC-3-09.81/ch09-fire-mission-processing|Ch.9 Fire Mission Processing]]

## 2026-05-13 | fix | Concurrent DTG uses record saved time
- แก้ root `DTG.md` และ [[TC-3-09.81/ch10-ucaret-label|Ch.10 UCARET Label Construction]] ให้ชื่อ `Concurrent Met Worksheet` ใช้ DTG จาก `savedAt` ของ record ไม่ใช่ DTG ของ raw MET message

## 2026-05-13 | content | DTG rule and color segmentation
- สร้าง root `DTG.md` เป็น source of truth สำหรับ program DTG format `DDTTTTMMYY` และการแยกสี `DD / TTTT / MM / YY`
- อัปเดต [[TC-3-09.81/ch10-ucaret-label|Ch.10 UCARET Label Construction]] และ [[TC-3-09.81/ch18-special-correction|Ch.18 Special Correction]] ให้ Concurrent worksheet/DDL อ้าง DTG rule ใหม่นี้

## 2026-05-13 | fix | Concurrent worksheet display name
- อัปเดต [[TC-3-09.81/ch10-ucaret-label|Ch.10 UCARET Label Construction]] ให้ `Concurrent Met Worksheet` ใช้ชื่อแบบ `CONC #x Fire Unit / CHG N DTG DDTTTTMMYY`
- อัปเดต [[TC-3-09.81/ch18-special-correction|Ch.18 Special Correction]] ให้ Classic/Hub Concurrent DDL ใช้ชื่อ saved concurrent record รูปแบบเดียวกัน พร้อมแยกสีใน UI ที่รองรับ

## 2026-05-13 | fix | Special Correction Concurrent DDL label
- ปรับ [[TC-3-09.81/ch18-special-correction|Ch.18 Special Correction]] ให้ Concurrent DDL แสดง saved record ด้วย root `DTG.md`
- ระบุว่า label สั้นนี้ใช้สำหรับการเลือกข่าว ส่วน `correctionIdentity` เต็มยังถูกเก็บไว้กับ record ตาม [[TC-3-09.81/ch10-ucaret-label|Ch.10 UCARET Label Construction]]

## 2026-05-13 | fix | Concurrent Met UCARET uses registration DHD
- แก้ logic การสร้างชื่อ Concurrent Met ให้ `RG/EL/TI` มาจาก DHD ของ source Registration ตาม [[TC-3-09.81/ch10-ucaret-label|Ch.10 UCARET Label Construction]]
- เพิ่ม fallback display สำหรับ Concurrent records เก่าที่เคยบันทึกชื่อผิดจาก corrected entry range/elevation

## 2026-05-13 | fix | Met records create new standard corrections
- แก้ backend `POST /met-records` ให้ upsert by `regLabel` เฉพาะ `special-*` records เท่านั้น
- ทำให้ `Concurrent`, `Met + VE`, และ `Subsequent` ที่กด `Compute` สร้าง `MetCorrectionRecord` ใหม่ทุกครั้ง แทนการทับ record เดิมที่มี `regLabel` เดียวกัน

## 2026-05-13 | fix | Met Correction Compute saves named records
- ปรับบริบท [[TC-3-09.81/ch10-ucaret-label|Ch.10 UCARET Label Construction]] ให้ `Compute` ของ Met Correction บันทึก record พร้อม `correctionIdentity.displayName`
- อัปเดต [[TC-3-09.81/ch18-special-correction|Ch.18 Special Correction]] ว่า Special Correction ใช้ saved Concurrent record ที่สร้างจาก Met Correction Compute เป็น POS source

## 2026-05-13 | fix | Special Correction selects saved Concurrent Met
- อัปเดต [[TC-3-09.81/ch18-special-correction|Ch.18 Special Correction]] ให้ Concurrent source ใน Special Correction เลือกจาก saved `MetCorrectionRecord.mode = "concurrent"` เท่านั้น
- ระบุว่าเลือก Concurrent record แล้ว `POS CORR` และ Concurrent worksheet พร้อมทันที และ Special Correction compute เฉพาะ Subsequent รายปืนต่อจาก common POS constants

## 2026-05-13 | fix | Correction identity UCARET source labels
- อัปเดต [[TC-3-09.81/ch10-ucaret-label|Ch.10 UCARET Label Construction]] ให้โปรแกรมเก็บ UCARET เป็น `correctionIdentity.displayName` พร้อม formation/source snapshot
- ระบุว่า Unit token ใช้ `firingUnit.unitName` เท่านั้น ไม่ใช้ call sign และอัปเดต [[TC-3-09.81/ch18-special-correction|Ch.18 Special Correction]] ให้ Special Correction persist source correction identity สำหรับ Classic/Hub restore

## 2026-05-13 | fix | Hub Special Correction compact sections and stale firing data
- อัปเดต [[TC-3-09.81/ch18-special-correction|Ch.18 Special Correction]] ให้ Hub right panel ใช้ headers แบบ `Section : Current Selection` และลบ `Gun Position` column ออกจากรายปืน
- ระบุว่าเมื่อแก้ Linear Target inputs หลังมี saved batch แล้ว `Adjust` update สด แต่ `To Fire` ถูกขีดทับพร้อม `NEED COMPUTE` จนกว่าจะ compute/save ใหม่

## 2026-05-13 | fix | Hub Linear Target inputs and attitude line
- อัปเดต [[TC-3-09.81/ch18-special-correction|Ch.18 Special Correction]] ระบุว่า Hub `Linear Target` มี inputs `Target Attitude`, `Target Length`, และ `Lethal Radius` เหมือน Classic
- ระบุว่า Hub M17 แสดงเส้น `Target Attitude` จาก projection/state เดียวกับ Classic และค่า inputs ใช้กับ Compute/Save/restore batch เดียวกัน

## 2026-05-13 | fix | Hub Special Correction M17 selector and single surface
- ปรับ [[TC-3-09.81/ch18-special-correction|Ch.18 Special Correction]] ระบุว่า Hub M17 มี selector `Converged / Linear Target`, `AOL` อยู่ล่างซ้าย และ `GTL` อยู่ล่างขวา
- ระบุว่า Hub Special Correction panel เป็น single surface และรายปืนใช้ aligned text พร้อม abbreviations `L/R/F/B/A/D`

## 2026-05-13 | fix | Hub Special Correction workflow layout refinement
- ปรับ [[TC-3-09.81/ch18-special-correction|Ch.18 Special Correction]] ให้ Hub M17 toggle อยู่ขวาบน และ right panel แสดง 3 sections: Registration Basis, Concurrent, Subsequent Met Per Gun
- ระบุว่า Hub DDL/temperature inputs ผูกกับ Classic Special Correction state จริง และปุ่ม `Met Worksheet` เปิด Concurrent DA4200 หลัง compute

## 2026-05-13 | fix | Hub Special Correction inline workflow
- ปรับ [[TC-3-09.81/ch18-special-correction|Ch.18 Special Correction]] ให้ Hub Toggle On ใช้ M17 แทน Firing Chart Preview และ right panel แสดง workflow + per-gun firing table
- ระบุว่า Hub `Compute` เรียก Classic Special Correction compute/save flow โดยตรง ไม่ใช่เปิด modal Detail

## 2026-05-13 | content | Hub Special Correction toggle
- เพิ่มบริบทใน [[TC-3-09.81/ch18-special-correction|Ch.18 Special Correction]] ว่า Hub `PRIMARY COMPUTATION` มี `Special Correction` toggle และ panel `CORRECTION` เปลี่ยนเป็น `SPECIAL CORRECTION` เมื่อเปิด
- ระบุว่า Hub compact preview ใช้ latest saved Special Correction batch และปุ่ม `DETAIL` เปิด Classic `SpecialCorrectionPanel` เดิมเพื่อใช้ compute/save workflow เดียวกัน

## 2026-05-12 | fix | Special Correction — one active mode per CFF
- แก้ `SpecialCorrectionPanel` ให้ `Compute`/save Converge ล้าง saved Linear Target ของ CFF เดียวกัน และ save Linear Target ล้าง saved Converge ของ CFF เดียวกัน
- อัปเดต [[TC-3-09.81/ch18-special-correction|Ch.18 Special Correction]] ระบุว่า CFF หนึ่งรายการมี active Special Correction ได้เพียงรูปแบบเดียว และต้องล้าง `MetCorrectionRecord`/`FiringSheet` ของ mode ตรงข้าม

## 2026-05-12 | fix | Special Correction — manual mode switching after saved batch
- แก้ `SpecialCorrectionPanel` ให้การกดสลับ `Converge / Linear Target` หลัง compute/save ไม่ถูก auto-restore batch ล่าสุดของอีก mode ทับกลับ
- อัปเดต [[TC-3-09.81/ch18-special-correction|Ch.18 Special Correction]] เพิ่ม rule ว่า auto-load latest batch ใช้ตอนเปิด CFF แต่ manual mode selection ต้องโหลดเฉพาะ mode ที่ผู้ใช้เลือกหรือเปิด live state ว่าง

## 2026-05-12 | content | Ch.18 Special Correction — Converge shared UI behavior
- อัปเดต [[TC-3-09.81/ch18-special-correction|Ch.18 Special Correction]] ให้ระบุว่า Converge และ Linear Target ใช้ behavior UI ร่วมกันใน M17, table, และ shared met workflow
- ชี้แจงว่า Converge ใช้ target center เป็น aimpoint และไม่มี Linear Axis, Target Attitude, Target Length, หรือ Lethal Radius inputs

## 2026-05-12 | content | Ch.18 Special Correction — Mission Setup context and met workflow UI
- อัปเดต [[TC-3-09.81/ch18-special-correction|Ch.18 Special Correction]] ให้ครอบคลุม workflow card 3 ส่วน: Registration Basis, Concurrent/POS CORR, และ Subsequent Met Per Gun
- เพิ่มบริบท Mission Setup modal แบบ all-gun evidence summary, non-destructive propellant temperature inputs, และ CAS/QE comment formulas

## 2026-05-12 | content | Ch.18 Special Correction — Concurrent worksheet and per-gun SUB TEMP
- อัปเดต [[TC-3-09.81/ch18-special-correction|Ch.18 Special Correction]] ให้ระบุว่า Concurrent worksheet แสดงเพียงชีทเดียวจากปืนหลัก และ output POS CORR ทั้ง 3 เป็น common correction
- ระบุว่า Subsequent Met ใช้ POS CORR common ร่วมกับ MVV และ propellant temperature รายปืนเพื่อออก Total CORR รายกระบอก

## 2026-05-12 | content | Ch.18 Special Correction — Data linkage chain
- อัปเดต [[TC-3-09.81/ch18-special-correction|Ch.18 Special Correction]] ให้ Met workflow เป็น chain ชัดเจน: Registration → Concurrent → Subsequent → Firing Data
- ระบุว่า Registration ให้ `ADJ ELEV + CHG RG`, Concurrent ใช้ร่วมกับ MVV ปืนหลักเพื่อ isolate POS CORR ครั้งเดียว, และ Subsequent ใช้ POS CORR common กับ MVV รายปืนเพื่อออก Total CORR

## 2026-05-12 | content | Ch.18 Special Correction — Linear Target default radius
- อัปเดต [[TC-3-09.81/ch18-special-correction|Ch.18 Special Correction]] ให้ Linear Target default เป็น `Target Length 150m` และ `Lethal Radius 30m`
- ระบุว่า `Lethal Radius 30m` ใน UI ใช้เป็นความกว้างรวม ซ้าย `15m` / ขวา `15m` และใช้เป็น nominal spacing ราย aimpoint

## 2026-05-12 | fix | Save Batch upsert — overwrite existing per-gun records
- แก้ `backend/src/routes/scenarios.js` POST `/scenarios/:id/met-records`: upsert by `(scenarioId, regLabel)` — ถ้ามี record เดิมอยู่ให้ update แทน create ใหม่
- แก้ `backend/src/routes/missions.js` POST `/missions/:id/firing-sheets`: upsert by `(missionId, name)` — เช่นเดียวกัน
- ไม่มีการเปลี่ยน schema / migration — ใช้ findFirst + conditional update/create

## 2026-05-12 | content | Ch.18 Special Correction — Saved Batch restore
- อัปเดต [[TC-3-09.81/ch18-special-correction|Ch.18 Special Correction]] เพิ่ม Program Implementation Notes ว่า `Save Batch` เป็น persistent snapshot ต่อ CFF/mission
- ระบุว่า Linear Target ต้องบันทึก `Target Attitude`, `Target Length`, และ `Lethal Radius` และเมื่อเปิด CFF เดิมให้ restore batch ล่าสุดพร้อมหลักฐานใช้ยิงรายปืน

## 2026-05-12 | content | Ch.18 Special Correction — Common POS constants
- อัปเดต [[TC-3-09.81/ch18-special-correction|Ch.18 Special Correction]] ระบุว่า Concurrent Met สำหรับ Special Correction คำนวณจากปืนหลักครั้งเดียว
- ชี้แจงว่า `POS DF CORR`, `POS VE`, และ `POS FUZE CORR` เป็น common position constants ที่ใช้ร่วมกันทุกปืน ส่วน Subsequent Met ยังใช้ CHT/DF และ MVV รายปืน

## 2026-05-12 | content | Ch.18 Special Correction — Met Flow MVV rule
- อัปเดต [[TC-3-09.81/ch18-special-correction|Ch.18 Special Correction]] เพิ่ม Program Implementation Notes สำหรับ Met workflow รายปืน
- ระบุว่า Concurrent Met ใช้ MVV ของปืนหลักเพื่อ isolate position constants และ Subsequent Met ใช้ MVV รายกระบอกสำหรับ Total CORR / DEFL / QE

## 2026-05-12 | content | Ch.18 Special Correction — Linear Target workflow
- อัปเดต [[TC-3-09.81/ch18-special-correction|Ch.18 Special Correction]] เพิ่ม Section V: Linear Target Workflow ครอบคลุม inputs, M17 board modes, hover/label behavior, fixed table output, และ computation notes
- ระบุ `GTL DIR xxxx` เป็น 4 หลัก, `LINEAR AXIS` frame, `Adjust To Linear` ใน GTL frame ปัด nearest 1 meter, และ `Gun Direction to Aimpoint` ด้วย `POL(gunPosition, aimpoint)`
- อัปเดต [[index|index.md]] เปลี่ยนชื่อ Ch.18 เป็น Converge & Linear Target

## 2026-05-11 | content | Ch.18 Special Correction — Converge Correction
- สร้าง [[TC-3-09.81/ch18-special-correction|Ch.18 Special Correction]] สรุป Converge Correction, direction rules, formulas, และ FDC implementation notes
- อัปเดต [[index|index.md]] เพิ่ม Ch.18 ใน TC 3-09.81 catalog
- เพิ่ม Obsidian links จาก [[TC-3-09.81/ch12-terrain-gun-position-corrections|Ch.12]], [[TC-3-09.81/ch15-techniques-of-fire|Ch.15]], และ [[M17 Plotting Board/ch-sheaf-aol|M17 Sheaf Corrections & AOL]]

## 2026-05-11 | ingest | TM 9-1220-223-14 Plotting Board M17 — full ingest + sheaf/AOL synthesis
- สร้าง [[M17 Plotting Board/00-overview|M17 Overview]] — Description, components (base/azimuth disk/vernier/pivot), scales (50m/100m per square), accuracy spec ±5 mils
- สร้าง [[M17 Plotting Board/ch02-operation|Ch.2 Operations]] — Setup/inspection, two-position rule, azimuth determination (para 2-7), mil relation (para 2-9c): Small T 10:1 exaggeration, Problem 1 (M17 at OP), Problem 2 (FDC meters→mils), survey traverse (para 2-9d)
- สร้าง [[M17 Plotting Board/ch-sheaf-aol|Sheaf Corrections & AOL]] — AOL geometry, r/R ratio, how Observer "LEFT/RIGHT 30m" translates to ΔDF on gun via M17; Parallel/Converged/Open/Special sheaf worked procedures; direction table (LEFT/RIGHT/ADD/DROP vs AOL)
- อัปเดต [[index|index.md]] — เพิ่ม M17 Plotting Board section (3 links)

## 2026-05-11 | ingest | FM 6-40 Field Artillery Firing (1939) — full ingest
- สร้าง [[FM 6-40/00-overview|FM 6-40 Overview]] — TOC + ตาราง cross-reference vs TC 3-09.81
- สร้าง [[FM 6-40/ch01-firing-battery|Ch.1 Firing Battery]] — Accuracy, Methods of fire, Posts/Duties (Recorder/Executive/Chief of Section), Organization, Fire Commands (ตารางย่อครบ), Examples; language: Thai
- สร้าง [[FM 6-40/ch02-ballistics-dispersion|Ch.2 Ballistics & Dispersion]] — Exterior/Interior ballistics, Dispersion, Probable Error, Fork, Methods of fire, HE/Shrapnel/Chemical effects; language: Thai
- สร้าง [[FM 6-40/ch03-preparation-of-fire|Ch.3 Preparation of Fire]] — Basic data, Data levels, Direction/Sheaf/Site formulas, Charge/Fuze selection, Firing Chart types, Survey, Data corrections (Drift/Weather/Registration/Displacement), K-transfer, VE-transfer, Concentrations, Standing/Rolling/Box Barrage (work sheet + section data sheet); language: Thai
- สร้าง [[FM 6-40/ch04-conduct-of-fire|Ch.4 Conduct of Fire]] — Types of fire, Sensing rules, Elements to adjust, Attack of targets (Material/Personnel/Matériel tables), Axial (Precision/Bracket/Time), Lateral (d/s/c formulas, Small T/Large T Precision/Bracket, T>1300 mils), Combined (Measured Error/Axial-Lateral/Bilateral/COI/High-Burst), Sound-and-Flash, Air Observation (Bracket/Ladder/Precision/Recording/Surveillance/Balloon), Ground Observer procedure, Smoke (use/build/maintain/ammo tables), Gas (HS/CNS/CG characteristics + full neutralization tables); language: Thai
- สร้าง [[FM 6-40/ch05-fire-direction-technique|Ch.5 Fire Direction Technique]] — Battalion FDC principles, Battalion commander functions, FDC staff structure, Plan for fire direction, Fire mission sources, Observed fire principles, Battalion observed fire chart (construction/use/plotting), Schedule fires, Ammunition allotments, Destruction/barbed-wire ammo tables; language: Thai
- สร้าง [[FM 6-40/ch06-dead-space-visibility-calibration|Ch.6 Dead Space/Visibility/Calibration]] — Dead space definitions, QE method, Trajectory-diagram method, Dead space chart, Visibility chart construction (angle-of-site rule), Calibration procedure (2-range, VE-effect, corrections in mils); language: Thai
- สร้าง [[FM 6-40/ch07-service-practice|Ch.7 Service Practice]] — Planning, Preparatory steps, Supervisor/Director/Range Officer/Safety Officer/Statistical Observers roles, Critiques (brief + detailed), Reports; language: Thai
- อัปเดต [[index|index.md]] — เพิ่ม FM 6-40 section (8 links)

## 2026-05-11 | content | UCARET label rules + DK formal definition
- สร้าง [[TC-3-09.81/ch10-ucaret-label|Ch.10 UCARET Label Construction]] — กฎการสร้าง label `BTRY CHG RG EL TI`
  - R = CHT RG (`dhd.range`, ซ้าย Lazy Z) ไม่ใช่ RG @ ELEV (บน Lazy Z)
  - CHG deduplication rule: strip prefix ก่อนประกอบ
  - Data source priority: registration vs met (subsequent/metVE), CHG fallback chain
  - Format rounding: RG→10m, EL→1mil, TI→1dp
- อัปเดต [[TC-3-09.81/ch10-registration-k-factors|Ch.10 Registration K Factors]] → เปลี่ยนชื่อเป็น RK/TK/DK
  - เพิ่ม Section V: DK — Deflection K (formula, convention L/R→±mils, ตัวอย่าง, parsing rule)
  - Section V เดิม (Rounding and Guardrails) → Section VI
  - เพิ่ม cross-reference ไป ch10-ucaret-label

## 2026-05-10 | content | Lazy Z diagram position map + UCARET RG clarification
- เพิ่ม position map ตาราง (top/left/center/right/bottom) พร้อม data field ใน [[TC-3-09.81/ch10-registration|Ch.10]]
- ยืนยัน: top = RG @ ELEV (`lazyZ.rangeAtAdjEl`), left = CHT RG (`dhd.range`)
- UCARET R = CHT RG (`dhd.range`), ไม่ใช่ RG @ ELEV — อัปเดตทั้ง UCARET table และ software section

## 2026-04-26 | fix | ADJ TI and DK display rule
- ปรับ [[TC-3-09.81/ch10-registration-k-factors|Ch.10 Registration K Factors (RK/TK)]] ให้ `Table F @ ADJ RG` แสดง `FS` ดิบก่อนคูณ `TK`
- เพิ่มนิยาม `ADJ_TI = TI_table × TK` และ `DF = CHT_DF + DRIFT + DK` โดย `ซ้าย = +`, `ขวา = -`

## 2026-04-26 | fix | registration correction application rule
- ปรับ [[TC-3-09.81/ch10-registration-k-factors|Ch.10 Registration K Factors (RK/TK)]] ให้การใช้ตัวแก้ใน Computation เป็น `ADJ_RG = (CHT_RG + MVV_RG_CORR + WT_RG_CORR) × RK`
- เพิ่มนิยาม `ADJ_TI = TI_table_at_ADJ_RG × TK` และยกเลิกข้อความ select-only เดิมใน doctrine/style

## 2026-04-26 | content | chart global registration correction
- เพิ่ม doctrine ใน [[TC-3-09.81/ch10-registration-k-factors|Ch.10 Registration K Factors (RK/TK)]] ว่าปุ่ม `บันทึกตัวแก้` เก็บ correction เป็น chart-level reusable record พร้อม source mission และ firing-condition snapshot
- ระบุ v1 behavior เป็น Manual Select / Select Only: เลือก correction set ได้แต่ยังไม่ auto-apply เข้า firing data

## 2026-04-26 | fix | RK worksheet denominator
- ปรับ [[TC-3-09.81/ch10-registration-k-factors|Ch.10 Registration K Factors (RK/TK)]] ให้ข้อยกเว้น worksheet ใช้ `RK = RG @ DHD ELEV / DHD RG`
- ระบุว่า Lazy Z ช่อง 4 คือ corrected chart range/DHD RG ไม่ใช่ `CHT RG` เดิมเมื่อมี correction ทางระยะ

## 2026-04-26 | fix | precision worksheet RK exception
- เพิ่มข้อยกเว้นใน [[TC-3-09.81/ch10-registration-k-factors|Ch.10 Registration K Factors (RK/TK)]] ว่า worksheet ของ Precision Registration ใช้ `RK = Lazy Z ช่อง 2 / Lazy Z ช่อง 4`
- ระบุ mapping ช่อง 2 = `RG @ DHD ELEV`, ช่อง 4 = `CHT RG`

## 2026-04-26 | fix | RK denominator doctrine
- ปรับ [[TC-3-09.81/ch10-registration-k-factors|Ch.10 Registration K Factors (RK/TK)]] ให้ `RK = RG_at_DHD_ELEV / CHT_RG`
- เปลี่ยนคำอธิบาย RK จากหารด้วย `SHD_RG` เป็นหารด้วย `CHT_RG` ให้ตรงกับหน้า Precision Registration

## 2026-04-26 | content | RK/TK registration K factors
- สร้าง [[TC-3-09.81/ch10-registration-k-factors|Ch.10 Registration K Factors (RK/TK)]]
- นิยาม `RK = RG_at_DHD_ELEV / SHD_RG` และ `TK = DHD_TI / TI_at_DHD_ELEV`
- เพิ่ม cross-reference จาก [[TC-3-09.81/ch10-registration|Ch.10 Registration]] และ index

## 2026-04-26 | fix | global site formula
- ปรับสูตร Site/∠SI ใน [[TC-3-09.81/ch03-ballistics|Ch.3 Ballistics]] และ [[TC-3-09.81/ch08-site|Ch.8 Site]] ให้ใช้ `vertical angle × 1000 × 1.0186`
- ระบุ `vertical angle = VI / RG` และคง flow `SI = ∠SI + CAS` สำหรับ computation

## 2026-04-22 | block-ids — Obsidian embed anchors
- เพิ่ม block IDs ครอบคลุมทุก 17 บท (ch01–ch17)
- สูตรหลัก: `^vi-formula`, `^angle-si-formula`, `^cas-formula`, `^si-qe-formula`, `^mvv-formula`, `^firing-data-formulas`, `^hob-correction-formula`, `^vt-fuze-setting`, `^usda-rule`, `^tot-formula`, `^lazy-z`, `^total-corrections-formula`, `^tgpc-formulas`
- ขั้นตอนสำคัญ: `^6-step-solution`, `^manual-site-steps`, `^he-q-adjust-steps`, `^pre-fire-check`
- ตาราง reference: `^five-requirements`, `^battery-fdc-roles`, `^fire-order-elements`, `^fire-commands-elements`, `^lars-rals`, `^angle-t-formula`, `^chart-data-tolerance`, `^table-f-cols-1-8`, `^table-f-cols-9-19`, `^table-g-columns`, `^danger-close-distances`, `^absolute-safety-rules`, `^massing-conditions`, `^rate-of-fire`, `^fuze-projectile-combinations`, `^charge-selection-155`, `^efc-per-charge`, `^ucaret-mnemonic`, `^digital-fallback-levels`, `^feature-priority`
- สร้าง CLAUDE.md และ AGENTS.md (wiki schema สำหรับ Claude Code และ Codex)



## 2026-04-22 | wikilinks — cross-references
- เพิ่ม [[wikilinks]] ทุก 17 บท: inline links ที่ key mentions + "ดูเพิ่มเติม / See Also" section ท้ายแต่ละบท
- แต่ละบทเชื่อมกับ 5-9 บทอื่น — graph จาก isolated nodes → connected network

## 2026-04-22 | content
- เขียน ch09-fire-mission-processing.md — computation step-by-step, DA Form 6
- เขียน ch10-registration.md — Precision, Mass, Calibration
- เขียน ch11-meteorological-techniques.md — Met message, Table C, concurrent/subsequent met
- เขียน ch12-terrain-gun-position-corrections.md — terrain masking, gun position corrections, TGPC
- เขียน ch13-special-missions.md — ILLUM, WP/Smoke, ICM/DPICM, FASCAM, Copperhead, Excalibur
- เขียน ch14-safety.md — Safety Fan, Danger Close, Firing Restrictions, NFA/RFA
- เขียน ch15-techniques-of-fire.md — Sheaf types, TOT, SEAD, FPF, Massing, H&I
- เขียน ch16-ammunition.md — Projectile types, Fuze types, Propellant, Lot/EFC
- เขียน ch17-digital-fire-control.md — AFATDS, BTRY BUCS, GFU, Digital CFF

## 2026-04-21
- สร้าง wiki structure จาก TC 3-09.81 (April 2016)
- สร้างไฟล์ ch01–ch08, 00-overview
- ระบุ critical gaps ใน computation engine
# 2026-11-15 — ENTITY node timestamps and canonical relationship history

- Added Scenario-scoped immutable `EntityHistoryEvent` storage, migration/backfill, summary API, and cursor-paged per-node API for ADMIN/FDO/COMMANDER.
- Recorded Unit active-FP movement, FP creation/entry/exit, Observer CFF provenance/reassignment, Target/CFF creation, manual target creation, and Fire Order issue/cancel in domain transactions.
- Added latest-activity timestamps at the lower-right of ENTITY nodes and a realtime, newest-first HISTORY section in the right Detail Panel with 20-row Load More paging.
- Kept Target identity tied to `FireMission.id`, so duplicate displayed target numbers retain separate histories; stored compact snapshots survive entity deletion until Scenario cascade.
- Verified Prisma format/generate/validate, backend tests, frontend utility tests, production build, and diff checks.
- Applied migration `20261115000100_entity_history` to local PostgreSQL `fdc_db`; backfill produced 86 events (`UNIT` 12, `FP` 15, `TGT` 31, `OBSERVER` 28), and `prisma migrate status` reports the schema is up to date.
- Compacted ENTITY Detail HISTORY to one line per record, removed per-row underline separators, fixed relative time at the right, and replaced backfilled context with an inline `BACKFILLED` marker.
- Reworked ENTITY History as relationship-only: creation events are removed/stopped, visible API history is limited to CFF sent, Unit/FP entered, and Fire Order issued, while exit/reassignment/cancellation remain stored but hidden. Operational row labels replace the `BACKFILLED` marker.
- Applied migration `20261115000200_entity_history_relationship_only` to local `fdc_db`; creation history is now `0`, with 30 retained relationship events (`OBSERVER_CFF_SENT` 18 and `TARGET_FIRE_ORDER_ISSUED` 12), and the database reports all 14 migrations applied.
- Corrected ENTITY `UNIT → FP` relationships to derive solely from each Unit's `activeFiringPointId`; shared FP now receives multiple active Unit edges, while creator ownership and Mission setup no longer fabricate graph relationships.
- Corrected ENTITY Target paths to use issued Fire Order ownership: selecting/hovering/focusing a TGT now includes only its commanded Unit+FP pair, ignores unrelated Units sharing that FP, and shows a target-only neon-red dashed `Unit → FP` overlay when the commanded Unit has since departed. Legacy Fire Orders resolve snapshot Unit before setup fallback; pending setup-only links no longer count as TGT firing relationships.
- Extended exact Fire Order traversal to Observer paths: Observer selection/hover/focus now fans through every owned CFF/TGT but includes only each TGT's commanded Unit+FP pair, stops pending targets before the firing branch, shows departed Unit overlays, and deduplicates repeated historical Unit–FP segments.
- Removed the repeated `GRID` prefix from ENTITY coordinate values and node subtitles; coordinates now render directly as `EEEE NNNN`, while the Detail Panel retains its separate `GRID` field label.

# 2026-11-15 — Dashboard Firing Chart visibility and Observer Post parity

- Added account-scoped Dashboard Firing Chart visibility for TGT/CFF, manual Target, Firing Point, and Observer nodes; preferences persist per signed-in user and synchronize only to that user's sessions.
- Added `HIDE` to selectable TGT/CFF and Observer chart actions, plus `EDIT` for Observer nodes, in both embedded Dashboard and its fullscreen chart.
- Added Observer Post list parity with Firing Point: persisted scenario-wide drag ordering and row-level Hide/Edit actions.
- Changed the panel switch to a direct title toggle: click `FIRING POINT` to show `OBSERVER POST`, then click the title again to return; the canonical order remains Firing Point first, Observer Post second.
- Added Prisma migration `20261115000300_chart_visibility_observer_order`, observer ordering services/tests, personal visibility APIs, realtime user-room updates, and frontend visibility utilities/tests.
- Verified Prisma schema validation, backend tests (42), frontend tests (60), production build, whitespace checks, and local PostgreSQL migration status (15 migrations, schema up to date).

# 2026-11-15 — Observer Record aligned rows and locked footer

- Aligned Observer saved Record values into shared columns without row divider lines, using label/data contrast and alternating row surfaces.
- Added a two-line mobile Record grid with no horizontal overflow while preserving whole-row selection and keyboard focus.
- Moved `บันทึกการปรับแก้ / END OF MISSION` outside the modal scroll owner so only Record/Input content scrolls and the actions remain visible.
- Changed Record Evidence source semantics so a missing or dash deflection is displayed and calculated as selectable zero without mutating the saved MissionRound.

# 2026-11-16 — Observer sequential round labels

- Fixed the post-save draft reset so a multi-shot record advances from its actual final shot instead of reusing the pre-refresh mission snapshot.
- Normalized overlapping legacy Observer labels by MissionRound sequence, so `4`, `5 - 6`, duplicate `5` renders and computes as `4`, `5 - 6`, `7`; editing and saving the corrected row repairs its persisted label.

# 2026-11-16 — Gunline FIRE confirmation and Observer gate

- Added ADMIN/FDO `FIRE` action to HUB `GUNLINE STATUS`; it validates the latest Fire Order Unit/FP, requires every eligible gun to be READY, marks the group FIRED, and reports clear blocked reasons.
- Added durable `MissionFireEvent` storage and migration/backfill, plus completion detection for the existing per-gun Gunline FIRE workflow.
- Added sanitized realtime `mission:fire-confirmed` delivery to Observer, observer snapshot `fireSignal`, waiting/received UI, and server-enforced one-FIRE-per-new-correction gating while keeping saved records editable.
- Added pair-level Fire Order cancel cleanup for fire events and preserved events across Gunline RESET.
- Added fire confirmation unit tests; Prisma format/validate/generate, backend tests, frontend tests, and production build pass.
- Applied migration `20261116000100_mission_fire_events` to local `fdc_db`; no legacy FIRED command required backfill and migration status is up to date.

# 2026-11-16 — Firing Sheet evidence dispatch to Gun

- Added explicit ADMIN/FDO dispatch for saved normal Adjust Fire correction rows from the active Firing Sheet, using a screen-only floating action after the `ชนิด` edge without changing worksheet A–U cells or print output.
- Added versioned `MissionRoundGunDispatch` snapshots scoped by MissionRound and FP, legacy compatibility through `gunDispatchRequired`, Unit-to-Fire recipient validation, NOT READY reset, resend-on-edit, and confirmed-FIRE protection.
- Gunline now exposes only dispatched new correction rows, selects and announces new/resubmitted evidence in realtime, and shows final DF/QE together with direction/range/burst corrections.
- Pair Fire Order cleanup removes only that FP's dispatches; round/CFF cleanup cascades, while direct sheet deletion preserves sent operational snapshots with SetNull.
- Applied migration `20261116000200_mission_round_gun_dispatch` to local PostgreSQL `fdc_db`; Prisma validate/generate, backend tests, frontend tests, production build, and alternate-port backend startup pass.

# 2026-11-16 — Remove Gunline pending READY label

- Removed the `SHOT … · รอ READY อีก … ปืน` status label from the HUB `GUNLINE STATUS` body.
- Kept Fire eligibility, per-gun READY/FIRED state, button enablement, tooltip, and backend confirmation logic unchanged.

# 2026-11-16 — Stabilize Firing Sheet dispatch rows

- Aligned desktop Gun dispatch actions to the worksheet content-box rows by sharing one grid-row definition and compensating for the worksheet border.
- Classified evidence dispatch mutations separately from Firing Sheet edits so realtime refresh no longer switches the open FP/Sheet after sending.
- Preserved HUB/DUAL sheet selection, worksheet records, and dispatch state across background refresh failures; applied sent state immediately before server reconciliation.
- Corrected the action-grid record offset by one track after visual verification, so each icon now sits beside its own rendered record instead of the following row.

# 2026-11-16 — Integrate Firing Sheet dispatch column

- Replaced the separate desktop dispatch overlay with a screen-only `42px` action column inside the Worksheet CSS Grid.
- Action cells now share each record's exact grid row, eliminating row-offset alignment logic while leaving A–U numbering, persistence, print output, and the mobile action dock unchanged.

# 2026-11-16 — Recheck replacement firing records

- Replaced shot-number-only FIRE locking with round/dispatch-aware status for new Gun evidence while preserving legacy round behavior.
- Deleting a normal Adjust Fire operational record now rewinds FireEvent, dispatch snapshots, Gun evidence rows, and shot status for that shot only across every FP; other shots are preserved and observation-only deletion remains display/data-only.
- Replacement records expose an enabled `ตรวจใหม่และส่งหลักฐาน` action. Dispatching repairs pre-existing stale events transactionally, resets affected Guns to NOT READY, and requires READY/FIRE again.

# 2026-11-16 — Scoped system-wide FIRE alert

- Added ephemeral `mission:fire-alert` delivery for every successful Gun FIRE press and once per ADMIN/FDO group FIRE, without changing durable `MissionFireEvent` confirmation or Observer correction gating.
- Added a staff-only scenario socket room plus exact Gun, XO, and Observer user-room recipients; alerts carry mission, Unit, FP, Observer, shot, eligible-gun, target, source, and trigger metadata.
- Added a shared full-viewport red overlay that flashes 10 times in 5 seconds, restarts on a newer FIRE, stays non-blocking above modals, announces text with color, and uses a static reduced-motion fallback.
- Scoped HUB/DUAL/Classic, Gun, and XO by exact visible mission + Unit + FP; Gun also requires an eligible gun number, Observer is exact-owner regardless of selected own target, and Commander receives every FIRE in the open scenario.
- Added backend routing/payload tests and frontend role/context matching tests; backend tests, frontend tests, and production build pass.

# 2026-11-16 — Persistent Gun time-fuze status

- Added a static neon yellow glow to the Gun `ชนวน` card whenever the current command uses `ช.เวลา`, including initial page load and realtime refresh.
- Added persistent `ช.เวลา` tags to matching targets in the Gun Target List without changing target selection; XO remains unchanged.
- Added canonical/localized fuze classification tests and documented the persistent, non-animated 375px-safe behavior.

# 2026-11-16 — Hide FDO observation panel by default

- Changed the staff-side Legacy `บันทึกผลการยิง` modal in HUB/DUAL/Classic to start with `ผลการตรวจ` hidden and `ผลการแก้` expanded across the full workspace.
- Added an accessible header action to explicitly show or hide `ผลการตรวจ`; reopening the modal always returns to the forced-hidden default.
- Kept observation records, drafts, reverse-derived values, APIs, permissions, and the Observer field modal unchanged.

# 2026-11-16 — Per-gun Gun User assignment

- Added optional Gun User selectors to every saved Firing Unit gun row, with ADMIN/FDO editing and COMPUTER/HCO read-only display.
- Added XO assignment controls inside the existing Gun selector modal, limited to the XO-mapped Firing Unit.
- Reused `GunlineDeviceMapping` with atomic move/replace/clear operations, same-scenario limits for FDO/XO, cross-scenario ADMIN moves, audit logging, conflict handling, and realtime refresh.
- Blocked reducing a Unit's gun count while active Gun User mappings would fall outside the new range; Gunline command and READY/FIRE behavior remain unchanged.

# 2026-11-16 — Enforce every ordered Gun round

- Added per-shot `requiredRounds`/`completedRounds` tracking from the active Gun evidence count, including circled values `①`–`㊿` and Fire Order fallback.
- Each successful FIRE now consumes exactly one ordered round; an incomplete command returns to NOT READY and requires a fresh READY before the next FIRE from Gun or HUB/FDO group control.
- Delayed `FIRED`, durable `MissionFireEvent`, and Observer correction unlock until every eligible gun completes the full per-gun count, while retaining the scoped red alert on every successful FIRE cycle.
- Added Gun `รอบ n/total`, HUB `FIRE n/total`, and per-gun `ยิงแล้ว x/y` progress; operational RESET preserves completed fire, while replacement evidence resets only the affected shot.
- Verified backend tests, frontend utility tests, and production build.

# 2026-11-16 — Gun follows FDO Active FP

- Made normal HUB/FDO `FiringUnit.activeFiringPointId` authoritative for role `GUN`; Gunline now switches FP, Target List, command, and active record automatically on realtime refresh while XO retains manual FP selection.
- Removed the Gun FP override, added an explicit `รอ FDO ACTIVE FP` locked state, and stopped fallback to a command/first FP when FDO clears Active FP.
- Expanded Gun mapping to the Scenario-wide ordered FP list so an FDO-selected shared FP remains resolvable even when legacy FP ownership belongs to another Unit.
- Added server-side Active FP validation to Gun `received/ready/hold/fire`, with conflict refresh handling that prevents stale READY/FIRE actions during an FP switch without resetting per-FP operational status.
- Added backend/frontend Active FP tests; backend tests, frontend tests, and production build pass.

# 2026-11-16 — Per-shot Observer result modal and FDO observation parity

- Replaced the Observer inline result editor with a dedicated nested modal for the actual shot selected from Record; the paired columns now mean observation for that shot and correction beginning on the following shot.
- Kept one persisted correction/evidence group for multi-shot fire while saving one observation record per actual shot. Mid-group saves observation only; saving the final shot creates the next correction, so shot 4 now advances to shot 5.
- Made FDO observation lookup prefer canonical `corrections.observedShotNumber` and preserved Observer numeric range values in saved drafts, preventing grouped correction labels from hiding shots 3–4.
- Verified 118 frontend tests, 81 backend tests, and the production build.

# 2026-11-16 — Unified FDO/Observer Record behavior and fired-record rewind

- Unified Normal Adjust Fire actual-shot behavior across FDO and Observer: grouped correction counts project one observation slot per shot, Observer rows show `บันทึกแล้ว / กรอกได้ / รอ FIRE`, and new corrections start after the final surviving shot.
- Restricted Record deletion to ADMIN/FDO. Observation-only deletion keeps FIRE/correction state, while deleting a correction—including a fired correction—rewinds correction/observation records, FIRE events, Gun dispatch/evidence/status, and Normal Firing Sheet state from that shot onward inside the exact Mission+Unit+FP context.
- Expanded the delete response with suffix cleanup ids and realtime Gun/Observer refresh data.
- Changed Gun and HUB progress labels to hide `เหลือ 1` for a one-shot command and use actual grouped-shot remaining counts for multi-shot commands.
- Verified 120 frontend tests, 82 backend tests, production build, and whitespace checks.

# 2026-11-16 — Observer Record master-detail modal

- Replaced the nested actual-shot modal with one two-panel Observer firing-result surface: compact Record list on the left and selected-shot details on the right.
- Kept list and detail scrolling independent, moved their actions into the corresponding panel footers, and retained the paired observation/correction editor without changing persistence behavior.
- Added a no-overflow mobile flow that switches between Record and detail with a touch-safe `กลับ Record` action while preserving the Record Evidence modal as the only nested workflow.
- Verified all 120 frontend tests and the production build.

# 2026-11-16 — Align Observer Record row with correction shot

- Changed Observer row semantics so Record `N` displays observation `N-1` beside correction `N`; selecting Record 2 now loads observation 1 and correction 2.
- Made `เพิ่มผลการแก้` open `nextRoundStart` after the final saved correction span instead of following the currently required observation signal.
- Added compatibility lookup for legacy combined rows while keeping new observations as standalone records, plus explicit grouped-row correction/observation shot metadata.
- Verified all 122 frontend tests and the production build.

# 2026-11-16 — Observer per-axis correction send toggles

- Added independent default-ON correction-send switches beside Observer direction, range, and burst observation inputs with accessible switch semantics.
- Compressed each switch to a fixed-width two-line `ส่งแก้ / ON-OFF` control beside the number input at every breakpoint, avoiding extra row height on mobile.
- OFF keeps the derived draft recoverable, renders `ไม่แก้/0` or direction-preserving zero correction, persists zero for that axis on a new correction, and preserves the existing value when editing a saved correction.
- Kept the footer action text unchanged and applied the same axis rules to saved Record Evidence updates without adding API or schema fields.
- Verified all 124 frontend tests and the production build.

## 2026-11-17 | frontend | Compact record-evidence rows and direction toggle

- ปรับ modal `คำนวณหลักฐานกะกำหนด` ที่ใช้ร่วมกันทั้ง FDO/Observer: ทิศผลการตรวจเปลี่ยนจาก native select เป็นปุ่มกดสลับคำ `ซ้าย → ขวา → 0` พร้อม accessible label และ focus state.
- ลดความสูงของแต่ละ record โดยตัด vertical cell padding ออกทั้ง ช.ไว/ช.เวลา แต่คง checkbox, toggle และ input ที่ขั้นต่ำ `44px` ตาม touch baseline; ไม่เปลี่ยน payload, สูตร หรือ persisted state.
- Validation: frontend tests 128/128, production build และ `git diff --check` ผ่าน.

## 2026-11-17 | frontend/backend | Observer edit unlocks the complete Record

- เมื่อ Observer เลือก Record เดิมยังเปิด read-only ก่อน แต่หลังแตะ `แก้ไข` จะปลดล็อกทุก control ที่เห็น: ประเภทการยิง, จำนวนนัด (พิมพ์หรือใช้ −/+), กส., ชนวน, calculator ตามประเภท, ผลการตรวจ และผลการแก้.
- Paired Observer Record API อัปเดต `fireType`, normalized shot span/count, shell, fuze และ correction fields ของ Record เดิมจริง; การแก้หลัง FIRE เก็บ previous correction+ammo snapshot, sync Record/Firing Sheet และคง Gun/FIRE evidence เดิม.
- Validation: backend 83/83, frontend 128/128, targeted Observer authorization/API test, syntax check และ production build ผ่าน.

## 2026-11-17 | frontend/backend/data | Record Evidence EOM, repeat ammo, and Observer FIRE attention

- แบ่ง action ของ Observer `คำนวณหลักฐานกะกำหนด` เป็นปุ่มคำนวณกับ switch `จบภารกิจ OFF/ON`; เมื่อ ON การบันทึกจะสร้าง correction และ canonical EOM count 0 พร้อมเปลี่ยน mission status ใน transaction เดียว และส่ง sync ให้ FDO/Firing Sheet ขีดเส้นใต้ตาม EOM boundary.
- ปรับกฎจำหน่ายกระสุน `ยิงซ้ำ` ให้สืบ firing scope จาก correction ก่อนหน้าที่มีผลจริง: หลังปรับการยิง/หลักฐานกะกำหนดใช้ 1 กระบอก, หลังยิงหาผลใช้ทั้งกองร้อย (`gunCount`, fallback 4), และยิงซ้ำต่อเนื่องสืบ scope เดิมโดยข้าม observation/EOM.
- เพิ่ม backfill แบบ dry-run/transaction/verify และปรับ Firing Sheet ปกติ 10 จาก 30 แผ่นสำเร็จโดยไม่มี Unit/FP ที่ resolve ไม่ได้; ตรวจยืนยันหลังเขียนครบ 10 แผ่น.
- คงชนวนของ correction ก่อนหน้าเป็นค่าเริ่มต้นของนัดถัดไปทั้ง FDO/Observer และอัปเดตกฎ canonical/mirror ให้ตรงกับ behavior.
- เมื่อมี FIRE-confirmed shot ที่รอ Observer บันทึก ปุ่ม `บันทึกผลการยิง` แสดง `นัดที่ N ยิงมาแล้ว` และ pulse ต่อเนื่องจนกดเปิด Record modal; shot ใหม่เริ่มเตือนใหม่ และ reduced-motion ใช้ static glow.
- Validation: backend 86/86, frontend 131/131, route/backfill syntax, production build และ database backfill verification ผ่าน.

## 2026-11-17 | frontend | Unlock Observer Record Evidence EOM switch

- แก้สาเหตุ `จบภารกิจ OFF` กดไม่ได้ใน Record Evidence: UI เดิมผูกการสร้าง correction กับ FIRE ล่าสุด ขณะที่ API ตรวจจาก correction sequence ถัดไปและ FIRE ของนัดก่อนหน้า.
- เปลี่ยน UI ให้เปิด correction/EOM switch สำหรับ Record ถัดไปที่ถูกต้อง แม้มี FIRE นัดใหม่กว่าแล้ว; ยังคงล็อก Record ผิดลำดับและนัดกลาง grouped command ที่ยังไม่จบ.
- เพิ่ม regression tests สำหรับแถวถัดไปที่ว่างและ sequence ที่ต้องล็อก; frontend tests 133/133 และ production build ผ่าน.

## 2026-11-17 | frontend/backend | Record Evidence EOM without counting the pending shot

- เปลี่ยน Observer Record Evidence `จบภารกิจ ON` ให้เก็บตัวแก้ครบใน nested `EOM.corrections.recordEvidenceResult` แต่ไม่สร้าง correction/shot span ของช่องนัดถัดไป; canonical EOM คง count 0 และไม่ส่ง Gun.
- UI แสดง `0 · ไม่นับเป็นนัดยิง`, ระบุเลขนัดที่จะไม่สร้าง, เปลี่ยน CTA/confirmation ให้ชัด และหลัง EOM ไม่สร้าง placeholder นัดถัดไปซ้ำ; Observer/FDO แสดงผลหลักฐานรวมใน EOM label.
- Firing Sheet ใช้ EOM เป็น boundary และ underline ยอดก่อนหน้าโดยไม่เพิ่มกระสุนหรือขยับตำบลยิง; backend ปฏิเสธการใช้ flow นี้ย้อนกลับไปไม่นับ correction ที่บันทึกแล้วและรองรับ retry แบบ idempotent.
- Validation: backend transaction/authorization tests, frontend utility tests, production build และ whitespace check ผ่าน.

## 2026-11-17 | frontend/backend | Always-active Observer EOM and source-shot rewind

- เอา `disabled` ออกจาก switch `จบภารกิจ OFF/ON` ของ Observer Record Evidence ทุก state; กดจากหน้า view จะเข้า edit state และพร้อมบันทึกโดยไม่ต้องผ่าน correction/FIRE sequence gate.
- เมื่อเปิด EOM จาก saved หรือ FIRE-confirmed Record ให้ย้ายผลตรวจ/ผลแก้และ source shot เข้า canonical EOM count 0, rewind FIRE/Gun dispatch/evidence และลบ Record suffix ตั้งแต่นัดนั้น ทำให้ยอดกระสุนจบที่นัดก่อนหน้า.
- รองรับ grouped correction: หากเลือกนัดกลางกลุ่ม ระบบคง prefix ก่อนนัด EOM พร้อมปรับ count/shot span แล้วตัดเฉพาะนัดที่เลือกและ suffix; Observer/FDO แสดง source shot และหลักฐานใน EOM โดย Firing Sheet underline ยอดก่อน source.

## 2026-11-17 | frontend/backend/docs | Separate no-fire calculation from end of mission

- เปลี่ยน switch ใน Observer Record Evidence จาก `จบภารกิจ` เป็น `ไม่ยิง OFF/ON` และคืนปุ่ม `จภ.` แยกไว้ที่ footer panel รายการ; ไม่ยิงไม่เปลี่ยน mission status.
- `ไม่ยิง` คงผลตรวจ ผลแก้ และการคำนวณทุกช่องใน Record/Firing Sheet ตามปกติ แต่บังคับ count 0, ไม่จำหน่ายกระสุน, ไม่ส่ง Gun และไม่ขยับเลข actual shot; นัดยิงจริงถัดไปใช้เลข source เดิม.
- FDO Record of Fire แสดงแถวไม่ยิงพร้อม computed data, worksheet ammo phase/underline ข้ามแถวนี้ และ Gun mapping ข้ามแถว count 0 โดยไม่เลื่อนข้อมูลของแถวยิงจริงถัดไป.
- Validation: backend 98/98, frontend 147/147, production build, targeted Observer/Gun tests และ whitespace check ผ่าน.

## 2026-11-17 | frontend/docs | Simplify Observer fire/no-fire control

- ตัด helper text `ไม่ยิง · คำนวณตามปกติ · ไม่จำหน่ายกระสุน...` ออกจากหัวรายละเอียด และเปลี่ยน switch จาก `ไม่ยิง ON/OFF` เป็นคำสลับ `ยิง / ไม่ยิง` โดยใช้สีเดียวกันทั้งสองสถานะ.
- เมื่อเลือก `ไม่ยิง` คง CountStepper ชุดเดิมไว้ แสดง 0 และ disabled แทนการสร้างกล่องสถานะใหม่; ปุ่มบันทึกคงข้อความเดิม ขณะที่ backend behavior count 0/ไม่ส่ง Gun/คำนวณปกติไม่เปลี่ยน.
- Validation: frontend 151/151, production build, UX disabled-state review และ whitespace check ผ่าน.

## 2026-11-17 | frontend/docs | Confirm Adjust Fire EOM path

- เปลี่ยนปุ่ม `จภ.` ของ Observer สำหรับ `ADJUST FIRE` ให้เปิด modal เลือก `จภ. อย่างเดียว` หรือ `บันทึกหลักฐานกะกำหนดและ จภ.` แทนการจบทันที.
- ทางหลักฐานมีปุ่มเปิด Record Evidence calculator เดิมและล็อกการไปต่อจนคำนวณสำเร็จ; ทั้งสองทางมีหน้าสรุป `ยืนยัน จภ.` อีกชั้นก่อน submit จริง.
- ทางหลักฐานส่ง correction ที่คำนวณพร้อม canonical EOM ผ่าน paired Observer Record transaction เดียว ส่วน mission type อื่นคง confirmation เดิม.
- Validation: frontend 151/151, production build, Observer EOM transaction tests 10/10, UX confirmation/z-index review และ whitespace check ผ่าน.

## 2026-11-17 | frontend/backend/docs | Full Record Evidence EOM firing row

- ปรับ EOM ทาง `บันทึกหลักฐานกะกำหนดและ จภ.` ให้ mirror ผลการแก้, Shell และ Fuze จาก nested result ลง canonical EOM row พร้อมชื่อแสดง `บันทึกหลักฐานกะกำหนด จภ.`.
- Firing Sheet/Record of Fire ใช้ correction ของ EOM หลักฐานปรับตำบลและคำนวณ CHT RG, ADJ RG, FS/TI, DRIFT, CHT DF/DF, 20-R, SI, ELEV และ QE ครบทั้ง row แทนการเว้นช่องหลัง `จภ.`.
- คงกฎความปลอดภัยเดิม: ammo count 0, ไม่เริ่ม ammo phase ใหม่, ไม่เพิ่มยอดจำหน่าย และไม่ส่ง Gun.
- Validation: backend 98/98, frontend 151/151, production build, UX table/accessibility review และ whitespace check ผ่าน.

## 2026-11-17 | frontend/docs | Precision Registration uses final pre-EOM Firing Sheet record

- เปลี่ยน Precision Registration ให้หยุดที่ `จภ.` และใช้ record สุดท้ายก่อนหน้าเฉพาะแถวที่มี DHD DF, RG, ELEV และ QE ครบ; ป้องกัน `null` ของ EOM ถูกแปลงเป็นศูนย์
- ใช้ Firing Sheet source cells โดยตรง: TI `base+5`, ท ใช้ยิง `base+8`, RG `base+9`, ELEV `base+12`, QE `base+13`; AA1025 resolve เป็น Cell 293/296/297/300/301 ตามลำดับ
- แสดง `CELL N` ใน Precision Registration และเก็บ provenance ใน saved correction snapshot เพื่อดูย้อนหลังได้โดยไม่เพิ่ม schema/API
- เพิ่ม utility tests สำหรับ pre-EOM resolver, incomplete/EOM boundary และ worksheet numeric parsing; frontend tests และ production build ผ่าน

## 2026-11-17 | frontend/backend | Full Member Management account editing

- เพิ่มปุ่ม Edit ทุก account ใน `MEMBER MANAGEMENT` พร้อม modal แก้ username, display name, optional password reset, assigned/requested role, status, review note และ role mapping; แสดง ID, timestamps, reviewer, session count และ last seen แบบ read-only
- เพิ่ม ADMIN-only `PUT /auth/admin/users/:id` แบบ transaction: validate ทุก field, upsert/cleanup GUN/XO/OBSERVER mapping, revoke sessions เมื่อ reset password หรือปิดบัญชี, audit การเปลี่ยน และกัน admin ปัจจุบันเปลี่ยน role/status ของตนเอง
- API ไม่ส่ง password hash, token, IP หรือ user agent; Observer ที่ย้าย Scenario สร้าง identity ของบัญชีใน Scenario ใหม่โดยไม่ match Observer อื่น
- Edit modal ใช้ body scroll, desktop สูงสุด 900px และ mobile fullscreen/safe-area ผ่าน shared modal stack
- Validation: backend tests 100/100, frontend tests 151/151, production build และ syntax checks ผ่าน

## 2026-11-17 | frontend/backend/docs | Sequential Observer firing-result workflow

- เปลี่ยน modal `บันทึกผลการยิง` ของ Observer เป็น workflow ทีละ actual shot: บันทึกผลการตรวจก่อน แล้วเปิดการยิงต่อเฉพาะเมื่อผลตรวจของ grouped command ครบทุกนัด; นัดกลางรอ FIRE นัดถัดไปโดยไม่สร้าง correction แทรก.
- Modal การยิงต่อมี `ปรับการยิง / ยิงซ้ำ / ยิงหาผล / จบภารกิจ` และ `บันทึกหลักฐานฯ`; ผลการแก้คำนวณจากผลตรวจเดิมแล้วแก้ไขได้ก่อนบันทึก. ยิงซ้ำล็อกหลักฐาน กส. และชนวนเดิม โดยแก้ได้เฉพาะจำนวนนัด.
- แยก Record เก่าไว้ใน `ประวัติ` แบบ read-only ก่อนกดแก้ไข; หน้า operational ใช้ single-column surface พร้อม step indicator, safe-area footer, loading state, คำเตือนเมื่อไม่มี ฟตม. และเตือนก่อนปิด draft ที่ยังไม่บันทึก.
- Backend บล็อก correction/EOM ถ้ายังบันทึกผลตรวจ FIRE-confirmed ไม่ครบกลุ่ม และรองรับ `บันทึกหลักฐานฯ + จภ.` โดยใช้ observation ที่บันทึกก่อนหน้าใน transaction เดิม.
- Firing Sheet ของ `บันทึกหลักฐานฯ/จภ.` แสดงคำย่อใน column `ภต/วิธียิง/กส./ชนวน` (เช่น Cell 292) และเว้น cumulative ammo/type ของ EOM row (เช่น Cell 302–303); computed firing data ช่องอื่นยังคงครบ.
- Validation: backend 101/101, frontend 156/156, production build และ `git diff --check` ผ่าน.

## 2026-11-17 | frontend/backend/docs | CFF DIR and Observer correction-only step 3

- นำ Firing Unit ออกจาก CFF ทุก surface และให้ backend ตัด legacy unit binding จาก CFF ใหม่; Fire Order/HUB ยังคงเป็นผู้กำหนด Unit ที่ใช้ยิง.
- Grid CFF คำนวณ DIR Observer → Target ด้วย Round Half to Even, snapshot เป็น `observerTargetDirection`, block เมื่อ Observer ไม่มีพิกัด และแสดง Firing Sheet Cell 18 เป็น `XXXX YYYY (ภต XXXX)` พร้อม issued snapshot/legacy fallback.
- ปรับ CFF controls ให้สูงสม่ำเสมอ, required field ใช้ `*` + ARIA + red glow และลด primary action ให้กระชับโดยคง touch target 44px.
- Observer ขั้น 3 แสดงเฉพาะผลการแก้และส่งแก้; โหลดผลการตรวจล่าสุดมาสร้างผลการแก้เบื้องต้นใหม่เมื่อ reopen โดยทางทิศคูณ ฟตม. และ correction-only save ไม่เปลี่ยน observation record เดิม.
- Validation: backend 103/103, frontend 160/160, production build และ `git diff --check` ผ่าน. Browser access host ไม่พร้อม จึงไม่ได้เก็บ visual screenshot ในรอบนี้.

## 2026-11-17 | frontend/backend/docs | Compact Observer correction controls

- จัด `กส. / ชนวน / นัด` ให้อยู่บรรทัดเดียวทั้ง modal เลือกการยิงต่อและขั้นผลการแก้ พร้อม compact stepper ที่คง touch target.
- `ปรับการยิง` ล็อก 1 นัดใน UI, payload และ Observer record backend แม้ client ส่ง count มากกว่า 1; รูปแบบการยิงอื่นยังเลือกจำนวนได้.
- ตัด step/title ซ้ำออกจาก body และย้าย `ประวัติ` ไปอยู่ shell header ข้างปุ่ม `ปิด`; สถานะยังประกาศผ่าน `aria-live` สำหรับ screen reader.
- Validation: backend 103/103, frontend 160/160, production build และ `git diff --check` ผ่าน.
- เปลี่ยนข้อความนำขั้นผลการตรวจเป็น `บันทึกผลตรวจการนัดที่ X` โดยใช้ actual shot ที่กำลังบันทึก.
- ยกเลิกการบังคับ 1 นัดสำหรับ `ปรับการยิง`; compact stepper กลับมาแก้จำนวนได้ และ backend รับจำนวนตาม payload ตามปกติ.

## 2026-11-17 | frontend/docs | Rehydrate saved observations in Record Evidence

- ให้ `คำนวนหลักฐานกะกำหนด` โหลดผลการตรวจ observation-only ตาม actual shot กลับเข้าทุกแถว โดยรองรับทั้ง canonical `burstHeightType/burstHeightValue` และ legacy `burstHeight`.
- Auto-select 4 นัดล่าสุดที่ข้อมูลครบ; สำหรับข้อมูลจริง AA1029 resolve นัด 8–10 เป็น `กระทบแตก` และนัด 11 เป็น `แตกอากาศ 20`. Mission refresh ระหว่างเปิด modal เติมเฉพาะช่องว่างและไม่ทับค่าที่ผู้ใช้กำลังแก้.
- เพิ่ม hydration utility tests; frontend tests 163/163 และ production build ผ่าน.

## 2026-11-17 | frontend/backend/docs | Repeat Fire reuses Fire Data, not corrections

- แก้ Observer `ยิงซ้ำ` ไม่ให้ copy ผลการแก้เดิม และปรับคำอธิบายให้ระบุว่าใช้หลักฐานยิง/กส./ชนวนจากคำสั่งก่อนหน้าโดยไม่คำนวณตัวแก้ซ้ำ.
- บังคับ backend normalization ให้ correction fields ของ `ยิงซ้ำ` เป็น `null` ทั้ง FDO และ Observer; command ยังคงมี shot span และจำนวนใหม่ตามผู้ใช้สั่ง.
- Firing Sheet reuse ค่า Fire Data ของแถวก่อนหน้าแบบ exact และ ignore ตัวแก้ที่ตกค้างใน legacy repeat records; Gun ยังคง reuse immutable dispatch snapshot และ recipient set เดิม.
- Validation: backend 104/104, frontend 165/165, production build และ targeted repeat-fire tests ผ่าน.

## 2026-11-17 | frontend/backend/docs | Time-fuze Observer axis policy and evidence hydration

- เรียงผลการตรวจ Observer sequential เป็น `สกต. / ทางระยะ / ทางทิศ` โดยคงผลการแก้เป็น `ทางทิศ / ทางระยะ / สกต.`.
- นัดที่ยิงด้วย `ช.เวลา` รับเฉพาะผลตรวจ สกต.; correction `ช.เวลา` รับทิศ/ระยะได้เฉพาะการเปลี่ยนจากชนวนอื่นเป็น `ช.เวลา` ครั้งแรก หลังจากนั้นรับเฉพาะ สกต. และ server normalize ค่าที่ไม่อนุญาตเป็น `null` ครบทั้ง Observer และ generic staff round writes.
- เติมผลตรวจ `observedBurst` เข้า Record Evidence อัตโนมัติ: `0` เป็น `กระทบแตก`, ตัวเลขอื่นเป็น `แตกอากาศ` พร้อมค่า และบันทึก canonical burst-height fields สำหรับข้อมูลใหม่.
- Validation: backend 109/109, frontend 169/169, production build, syntax check และ `git diff --check` ผ่าน.

## 2026-11-17 | frontend/docs | Remove Observer time-fuze helper strip

- นำแถบคำอธิบาย `ช.เวลา · บันทึกเฉพาะ สกต.` ออกจากขั้นผลการตรวจ Observer เพื่อลดพื้นที่ซ้ำ โดยคง automatic `กระทบแตก/แตกอากาศ`, disabled axes, payload normalization และ validation เดิมทั้งหมด.

## 2026-11-17 | frontend/docs | Observer end-of-mission full-screen alert

- เมื่อ CFF ที่ Observer เลือกจบภารกิจแล้ว เปลี่ยน summary action เป็น label `จบภารกิจ` เต็มความกว้าง และแสดง red glow ครอบทั้ง viewport โดยไม่ block controls.
- เพิ่ม reduced-motion fallback เป็น static red frame/glow และใช้ข้อความร่วมกับสีเพื่อคง accessibility.
- Validation: frontend 170/170, production build และ `git diff --check` ผ่าน.

## 2026-11-17 | frontend/docs | Observer two-row action footer

- จัด footer หน้า Observer เป็นสองแถว: `แก้ไข / แผ่นบันทึกการยิง` อยู่แถวบน และ `ส่งคำขอยิงใหม่` เป็น primary action เต็มความกว้างในแถวล่าง.
- คง permission/disabled state และ handler เดิมของแต่ละ action พร้อมเพิ่ม bottom content inset ตามความสูง footer และ safe-area เพื่อไม่ให้เนื้อหาถูกบัง.
- Validation: frontend 170/170, production build และ `git diff --check` ผ่าน.

## 2026-11-17 | frontend/docs | Clarify Observer CFF edit action

- เปลี่ยน label ปุ่ม footer จาก `แก้ไข` เป็น `แก้ไขคำขอยิง` เพื่อแยกความหมายจาก `แผ่นบันทึกการยิง` โดยคง handler, permission และ responsive layout เดิม.
- Validation: frontend 171/171, production build และ `git diff --check` ผ่าน.

## 2026-11-17 | frontend/docs | Suppress Observer EOM glow during new CFF

- ซ่อนกรอบแดง EOM ทันทีเมื่อ Observer เปิด `ส่งคำขอยิงใหม่` และคงการซ่อนตลอด Warning Order/CFF flow โดยไม่แก้ canonical mission status.
- หากปิดหรือยกเลิก flow แล้วกลับมาภารกิจ EOM เดิม หรือเลือกภารกิจ EOM จาก CFF LIST ให้กรอบแดงกลับตามสถานะจริง; การส่ง CFF ใหม่ยังเลือก mission ใหม่ตาม behavior เดิม.
- Validation: targeted EOM tests 4/4, frontend 178/178, production build และ `git diff --check` ผ่าน.

## 2026-11-17 | frontend/docs | Select newly submitted Observer CFF

- หลัง Observer ส่งคำขอยิงใหม่ ให้ refresh mission snapshot แบบ immediate ก่อนเลือก mission ID ที่เพิ่งสร้างและปิด CFF flow เพื่อไม่ให้รายการเก่าดึง selection กลับไป CFF ก่อนหน้า.
- หาก CFF ถูกสร้างสำเร็จแต่ refresh ไม่สำเร็จ ให้ปิด flow พร้อมแจ้งให้กด `SYNC` โดยไม่เลือกข้อมูล stale เป็นคำขอใหม่.
- Validation: frontend 178/178, production build และ `git diff --check` ผ่าน.

## 2026-11-17 | frontend/backend/docs | Member Management single surface and pending badge

- ปรับ `MEMBER MANAGEMENT` เป็น single surface เต็ม modal: ตัด `USER APPROVAL` summary card และ account panels ซ้อนออก ใช้ status toolbar กับเส้นแนวนอนแบ่ง record และคง internal scroll/fixed footer เดิม.
- เพิ่ม neon-green numeric badge ด้านบนปุ่ม `ADMIN` ใน HUB/DUAL เมื่อมี pending account; เลขศูนย์ไม่แสดง และ mobile ยังคงเห็น badge แม้ซ่อน action label.
- Account register/moderation ส่ง metadata-only `admin:users-changed` ไปยัง approved ADMIN user rooms; Scenario page ใช้ socket เดิม refresh count/list และ refetch pending count หลัง reconnect โดยไม่เปิด connection ใหม่.
- Validation: backend 112/112, frontend 186/186, production build และ `git diff --check` ผ่าน; browser automation host ไม่พร้อมจึงไม่ได้เก็บ visual screenshot ใน session นี้.

## 2026-11-18 | frontend/backend/docs | Observer Fire For Effect next actions

- เปิด `บันทึกผลการยิง` และ fire-signal ของ Observer ให้รองรับ `FIRE FOR EFFECT` ด้วย actual-shot gate เดียวกับ AF; ช่วงยิงเริ่มต้นอ้างจำนวนต่อปืนจาก Fire Order และเปิด action หลังผลตรวจครบชุดเท่านั้น.
- Modal การยิงต่อของ FFE แสดงเฉพาะ `ยิงซ้ำ / จบภารกิจ`; ซ่อน `ปรับการยิง`, `ยิงหาผล` และ `บันทึกหลักฐานฯ` พร้อม backend guard ป้องกัน request ที่ไม่อนุญาต.
- เลข `ยิงซ้ำ` เริ่มหลังปลายช่วง FFE จริง ใช้ effect fuze สำหรับผลตรวจ และ FDO ส่ง repeat record ไป Gun ได้โดย fallback ไปหลักฐาน Fire Order/Gunline เดิมพร้อม recipient ทุกปืน.
- Validation: backend 124/124, frontend 191/191, production build และ `git diff --check` ผ่าน.

## 2026-11-18 | frontend/docs | Blank Observer observation defaults to zero

- หน้า Observer `บันทึกผลการยิง` ยืนยันผลตรวจที่ว่างทั้งชุดได้ โดย normalize ทุกแกนที่ใช้งานเป็น `0` ก่อนสร้าง observation payload; ถ้ามีค่าจริงอย่างน้อยหนึ่งแกนจะไม่เติมศูนย์ให้ช่องอื่นเอง.
- สำหรับ `ช.เวลา` ค่าเริ่มต้นศูนย์ใช้เฉพาะ สกต. และตีความเป็นกระทบแตก ส่วนทางทิศ/ทางระยะที่ axis policy ปิดยังคงเป็น `null`.
- เพิ่ม regression tests สำหรับชนวนปกติ, ชนวนเวลา และ partial input; frontend 195/195, production build และ `git diff --check` ผ่าน.

## 2026-11-18 | frontend/backend/docs | Isolated UNIT DETAIL drafts and unmapped GUN approval

- แยก draft ของ Firing Unit, FDC Station และ Observer ต่อ browser tab: realtime Scenario refresh อัปเดตรายการแต่ไม่เขียนทับ form ระหว่าง edit/create; cancel โหลด canonical ล่าสุด, tab switch คง draft และ record ที่ถูกลบระหว่างแก้ไขถูก block ไม่ให้บันทึก.
- แก้อาการปุ่ม `แก้ไข` กระพริบด้วย edit-mode reconciliation guard และเพิ่ม regression tests สำหรับ view sync, draft preservation, remote delete และ dirty-state detection.
- อนุมัติบัญชี role `GUN` ได้โดยไม่กำหนด Scenario, Unit หรือ Gun Number; ไม่สร้าง mapping ตอน approve และให้กำหนด Gun User รายกระบอกภายหลังจาก UNIT DETAIL.
- Validation: backend 128/128, frontend 200/200, production build ผ่าน; คงคำเตือนเดิมเรื่อง Browserslist data และ bundle size.

## 2026-11-18 | frontend/docs | Block implicit UNIT DETAIL save

- ปิด implicit submit ใน Firing Unit, FDC Station และ Observer เพื่อไม่ให้ interaction ที่กด `แก้ไข` หรือกด Enter ไหลต่อไปเรียก save หลัง DOM สลับปุ่ม.
- Mutation ของ UNIT DETAIL เรียกได้เฉพาะปุ่ม `บันทึก` แบบ explicit; ปุ่ม `แก้ไข` prevent default/propagation และยังคง draft isolation จาก realtime refresh.
- Validation: frontend 200/200, production build และ `git diff --check` ผ่าน; browser automation host ไม่พร้อมจึงตรวจจาก event path, tests และ build.

## 2026-11-18 | frontend/backend/docs | Destination FDC owner CFF alerts

- เพิ่ม Owner ให้ FireStation โดย FDC ใหม่ใช้ผู้สร้างอัตโนมัติ และ ADMIN เปลี่ยน legacy/incorrect Owner เป็น approved FDO จาก Station Manager ได้; CFF เก็บ relational Destination เพิ่มจาก JSON snapshot เดิมโดยไม่อิง Unit หรือ FP.
- จำกัด `NEW CFF` glow ของ FDO ให้ตรง Destination FDC Owner ขณะที่ ADMIN/COMMANDER รับทุก CFF; HUB, DUAL และ Classic ใช้ eligibility helper เดียวกันและยังคงมองเห็น CFF อื่นตามสิทธิ์เดิม.
- เพิ่ม global full-screen CFF alert ทุกหน้าหลัง login พร้อม per-user acknowledgement, queue เก่าไปใหม่, targeted user-room events และ reconnect/visibility reconciliation; รับทราบ popup ไม่ดับ row cue ซึ่งยังรอ Fire Order ครั้งแรก.
- Validation: backend 136/136, frontend 204/204, Prisma format/generate และ production build ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle size.

## 2026-11-18 | database | Restore Scenario loading after schema rollout

- แก้ `โหลด Scenario ไม่ได้ / Internal server error` ซึ่งเกิดจาก backend ใช้ FireStation Owner, CFF Destination และ atomic CFF counter ก่อนฐานข้อมูล local ใช้ migrations ที่เกี่ยวข้อง.
- ตรวจว่าไม่มี CFF number ซ้ำก่อนสร้าง unique index แล้วใช้ pending migrations ทั้งสามรายการสำเร็จ โดยไม่ลบ Scenario, CFF, Mission หรือ Firing data.
- Validation: `prisma migrate status` ยืนยัน schema เป็นปัจจุบัน และ query Scenario พร้อม FireStation Owner / Mission Destination อ่านข้อมูลจริงได้ 4 Scenario, 7 FDC และ 42 missions.

## 2026-11-18 | frontend/docs | Neon-green CFF request alert

- เปลี่ยน global CFF request alert จากกรอบเหลืองนีออนเต็มจอเป็น centered command card บน scrim เขียว-ดำที่ยังเห็น surface เดิม พร้อม `RadioTower` และ pulse เฉพาะไอคอน/หัวแถบ; ข้อมูล CFF, Observer, Scenario และ Destination FDC ไม่กระพริบ.
- เปลี่ยน `NEW CFF` row glow/tag ของ HUB, DUAL และ Classic เป็นสีเขียวนีออนทั้ง night/day; Reduced Motion ใช้ static glow และคง acknowledgement/Fire Order lifecycle เดิม.
- Validation: frontend 204/204, production build และ `git diff --check` ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle size.

## 2026-11-18 | frontend/backend/schema/docs | Atomic CFF and TGT number assignment

- เพิ่ม `Scenario.cffCounter` พร้อม migration backfill จาก CFF สูงสุด และ unique identity `scenarioId + cffNumber`; CFF ใหม่ increment counter แบบ atomic ใน transaction เดียวกับ create แทน `_max + 1` และการลบไม่ลด counter.
- TGT ใหม่ increment `missionCounter` แบบ atomic ใน transaction เดียวกับ Fire Order/EOM; Fire Order retry serializable conflict สูงสุด 5 ครั้ง ขณะที่ suppression ที่อ้าง TGT เดิมยังไม่ increment.
- ตัดเลข TGT preview ก่อน issue และเพิ่ม shared success modal สำหรับเลข CFF/TGT ที่ commit แล้ว; กด panel/backdrop/ปุ่มปิด/Escape ได้ และ TGT รอปิด modal ก่อนทำ Firing Sheet flow ต่อ.
- Validation: backend 136/136, frontend 204/204, Prisma validate/generate, production build และ `git diff --check` ผ่าน; ตรวจล่าสุดฐานข้อมูลเป็น up to date และ migration `20261118000200_atomic_mission_numbers` ถูก apply แล้ว (session นี้ไม่ได้สั่ง deploy โดยตรง).

## 2026-11-18 | frontend/backend/database/docs | Persistent Observer mission alerts by FDC

- เพิ่ม persistent per-user alert queue สำหรับ successful mission-operation writes จาก Observer ได้แก่แก้ CFF, ผลการตรวจ/ผลการแก้, ยิงซ้ำ, ยิงหาผล, หลักฐาน, ไม่ยิง และ EOM; แต่ละ request เป็น event แยกและเรียงเก่าไปใหม่ โดยไม่ backfill action เก่า.
- ผูก event กับ Destination FireStation ณ เวลาที่ส่ง ไม่ใช้ Unit/FP; FDO owner ปัจจุบันของ FDC พร้อม ADMIN/COMMANDER เป็นผู้รับ และกรณีไม่มี FDC แจ้ง global roles ด้วย `UNASSIGNED FDC` โดยไม่ขวาง Observer. Owner change refresh pending queue ไปหา owner ใหม่ ขณะที่ event เก่าไม่ย้ายตาม Mission destination ที่แก้ภายหลัง.
- รวม CFF แรกและ Observer events ใน blocking Neon Green card เดิม, เพิ่ม dynamic title/detail, คง click/keyboard acknowledgement แต่ตัดข้อความ `คลิกที่ใดก็ได้เพื่อรับทราบ`; `NEW CFF` row glow ยังคงเฉพาะ CFF แรกจนออก Fire Order.
- เพิ่ม migration `20261118000300_observer_mission_alert_events` และ apply สำเร็จกับฐานข้อมูล local. Validation: backend 139/139, frontend 205/205, Prisma format/validate/generate, production build ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle size.

## 2026-11-18 | backend/docs | Suppress observation-only FDO alerts

- ตัด alert event สำหรับผลการตรวจแบบ observation-only ทั้ง sequential Observer Record และ manual/Record Evidence observation batch; canonical observation, socket refresh และ workflow บันทึกยังทำงานเดิม.
- ผลการแก้, ยิงซ้ำ, ยิงหาผล, หลักฐานกะกำหนด, ไม่ยิง, EOM และการแก้ CFF ยังคงสร้าง persistent alert และ route ด้วย Destination FDC เดิม.

## 2026-11-18 | frontend/backend/docs | Confirmed FIRE alert for owning Observer

- ส่ง `mission:fire-alert` ไป user room ของ Observer เจ้าของ CFF เมื่อ canonical `MissionFireEvent` ถูกยืนยันจาก FDO/ADMIN control หรือ Gunline; ฝั่ง Gun รอ eligible guns ครบก่อนแจ้ง Observer จึงไม่แจ้งซ้ำรายกระบอก.
- Alert ฝั่ง Observer คง red flash/reduced-motion behavior เดิม แต่ลดข้อความเหลือสองบรรทัด: หมายเลขเป้าหมาย และ `นัดที่ XX ยิงไปแล้ว`; role อื่นคงรายละเอียด FIRE/source เดิม.

## 2026-11-18 | frontend/backend/docs | Targeted FDO-to-Gun incoming alerts

- เมื่อ ADMIN/FDO ออก Initial Fire Order หรือส่งหลักฐานของ actual shot ระบบส่ง `gunline:incoming-alert` ตรงไปยัง active Gun User ที่ match `Scenario + Unit + Gun Number` ของแต่ละ command; Gun แสดง `คำสั่งยิงใหม่`, `หลักฐานนัดใหม่` หรือ `อัปเดตหลักฐาน` พร้อม Target/เลขนัดและ refresh canonical command ทันที.
- Idempotent dispatch retry ไม่แจ้งซ้ำ และ Gun client deduplicate direct event กับ command/dispatch snapshot refresh ชุดเดียวกัน โดยไม่ส่ง alert นี้ไป XO หรือ Gun User กระบอกอื่น.
- Validation: backend 143/143, frontend 208/208 และ production build ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle size.

## 2026-11-18 | frontend/backend/schema/docs | Persistent FIRE acknowledgement for Observer

- เปลี่ยน FIRE-confirmed alert ของ Observer จาก red flash 5 วินาทีเป็น persistent red command card: แสดง Target/CFF กับ `นัดที่ XX ยิงไปแล้ว`, กด panel/backdrop หรือ Enter/Space/Escape เพื่อรับทราบ, กัน click-through และเรียงคิวเก่าไปใหม่โดยไม่มี toast อังกฤษซ้ำ.
- เพิ่ม `ObserverFireAlert` และ acknowledgement ต่อบัญชี สร้างหนึ่งรายการใน transaction เดียวกับ canonical `MissionFireEvent` เมื่อ eligible guns ครบหรือ FDO/ADMIN group FIRE สำเร็จ; socket เป็น fast path และ pending API กู้คิวหลัง refresh/reconnect/visibility restore.
- เพิ่มกฎกลาง `alert.md`, wiki mirror และ Standing-Rule Trigger ใน schema/AGENTS/CLAUDE พร้อมปรับ Fire Mission Processing/Responsive Web; ไม่ backfill FIRE เก่า.
- Validation: backend 148/148, frontend 213/213, Prisma validate/generate, production build และ `git diff --check` ผ่าน; migration `20261118000400_persistent_observer_fire_alerts` apply สำเร็จ.

## 2026-11-18 | backend/database/docs | Atomic Gun FIRE delivery and AA1044 repair

- แก้ split-state ของ FIRE จาก Gun: การอัปเดต `GunlineCommand` เป็น `FIRED`, การยืนยัน canonical `MissionFireEvent` และการสร้าง persistent `ObserverFireAlert` อยู่ใน serializable transaction เดียวกัน; หากยืนยัน event/alert ไม่สำเร็จ command จะ rollback และยังลอง FIRE ใหม่ได้ แทนการค้างเป็น FIRED ที่ FDO มองไม่เห็น.
- ซ่อม AA1044 เฉพาะนัดที่ 2 จากหลักฐาน Gun #1 เดิม (`FIRED` เวลาเดิม) หลังยืนยันว่า Gun #2 ถูก block ด้วย adjusting-gun scope; เพิ่ม canonical fire event และ Observer alert แบบ idempotent โดยไม่แก้สถานะหรือสร้างการยิงให้ Gun #2.
- Regenerate Prisma Client และ restart backend หลัง migration; ตรวจฐานข้อมูล AA1044 มี fire events นัด 1–2, alert นัด 2 และ health endpoint ตอบปกติ. Validation: backend 148/148 และ syntax check ผ่าน.

## 2026-11-18 | backend/docs | Observer FIRE alert permission repair

- เพิ่มเฉพาะ `GET /api/observer-fire-alerts/pending` และ `POST /api/observer-fire-alerts/acknowledge` เข้า Observer route allowlist เพื่อให้โหลดและรับทราบ persistent FIRE alert ได้; method และ alert route อื่นยังคง fail-closed.
- แก้อาการ red FIRE card แสดง `Insufficient permissions` แม้บัญชีเป็น Observer เจ้าของภารกิจ โดยไม่ขยายสิทธิ์อ่านข้อมูล FDO/Gun หรือ Scenario อื่น.
- Validation: route-policy regression test และ backend suite ผ่าน 148/148.

## 2026-11-18 | frontend/backend/schema/docs | Unit-axis operational activity log

- เพิ่ม persistent operational Log แยกจาก generic AuditLog โดยใช้ Unit scope เป็นแกนเชื่อม active FP, Target/CFF, Observer และ Gun command; ADMIN/COMMANDER ดูทั้ง Scenario ส่วน FDO/COMPUTER/HCO ดู Unit ที่เลือก.
- เพิ่ม API cursor pagination 50 รายการ, backend live-search filter, database/server timestamp ถึงวินาที, metadata-only socket invalidation และ mission-scope propagation เมื่อออก Fire Order/link โดยไม่ backfill legacy logs.
- ตัด preview/polling/chart visibility/silent compute/worksheet autosync/acknowledgement และ idempotent retry; correction/observation log เก็บเฉพาะชื่อ action ไม่เก็บค่าตัวเลข.
- เพิ่ม read-only single-surface viewer ใน HUB/Classic ถัดจาก Firing Table และ Commander header; desktop `92vw × 88dvh`, mobile fullscreen, internal horizontal scroll. DUAL ถูกเลื่อนไปพัฒนาภายหลังโดยล็อก requirement ว่า LEFT/RIGHT ต้องแยก context.
- Migration `20261118000500_unit_activity_logs` apply สำเร็จกับฐานข้อมูล local. Validation: backend 153/153, frontend 216/216, Prisma validate/generate/status, production build และ `git diff --check` ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle size.

## 2026-11-18 | frontend/backend/database/docs | Correct Log action semantics and target grouping

- แก้ Observer paired-record classification ให้ observation-only เป็น `บันทึกผลการตรวจ`, correction-only เป็นชนิดผลการแก้ และ paired write ระบุทั้งสอง action; Gun/FDO route ที่ลงท้าย `/fire` แสดง `ยิงไปแล้ว` โดยไม่อิง aggregate command status.
- ซ่อม Log เดิมด้วย persistent Observer alert correlation: AA1044 เวลา 16:04:42 เป็นผลการตรวจ, 16:04:47 เป็นผลการแก้ และ 16:05:00 เป็นยิงไปแล้ว พร้อม normalize action code/search text.
- ปรับตารางให้ header/cell ทุกคอลัมน์อยู่กึ่งกลาง, Action เป็นข้อความล้วนไม่มีกรอบหรือพื้นหลัง และ Target contiguous group สลับ neon yellow/Cyan เมื่อหมายเลขเปลี่ยน โดยค่าไม่มี Target เป็น neutral.
- Migrations `20261118000600_repair_unit_activity_log_labels` และ `20261118000700_normalize_observer_activity_actions` apply สำเร็จ. Validation: backend 155/155, frontend 217/217, production build, Prisma migration status และ `git diff --check` ผ่าน; visual browser automation ใช้งานไม่ได้ใน session นี้เพราะ browser access host unavailable.

## 2026-11-18 | frontend/docs | DUAL side-scoped Log and Safety-T toggle

- เปลี่ยนการ์ดสุดท้ายของ DUAL LEFT/RIGHT เป็น toggle ที่ default `LOG` และสลับ `SAFETY-T` จากชื่อบน header โดยแต่ละฝั่งเก็บ mode และ Unit scope แยกกัน.
- Log แบบปกติแสดง Timestamp, Target, Observer, Action และเมื่อขยาย panel instance เดิมจะแสดงครบ 7 fields พร้อมรักษา search/scroll/realtime state.
- Safety-T auto-execute, snapshot/signature, verdict context และ persistence ยังคงทำงานขณะ Log แสดง; ไม่เปลี่ยน API, schema, permission หรือ canonical Safety data.
- Validation: frontend tests ผ่าน 217/217, production build และ `git diff --check` ผ่าน; browser host ของ visual automation ไม่พร้อมใช้งานใน session นี้.

## 2026-11-19 | frontend/backend/docs | DUAL Observer Post, Chart visibility and contained alerts

- เพิ่ม toggle `FIRING POINT | OBSERVER POST` แยก LEFT/RIGHT พร้อม Edit/order/per-user visibility ชุดเดียวกับ HUB และเปิด eye control ของ CFF/TGT ให้ซ่อนเฉพาะ marker บน Firing Chart กลาง.
- ย้าย persistent CFF/Observer alert ของ Scenario ปัจจุบันและ ephemeral FIRE flash เข้า side workspace: linked mission route ด้วย Unit+FP และ FIRE ใช้ exact operational context โดยไม่ล้ำ Chart.
- กรอง `MISSION_LINKED` ออกจาก Activity Log ก่อน search/pagination แต่คง event ภายในสำหรับ mission scope propagation; unlink/action อื่นไม่เปลี่ยน.
- Validation: frontend tests 221/221 และ backend tests 156/156 ผ่าน พร้อม production build; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle size.

## 2026-11-19 | frontend/docs | DUAL Destination FDC context

- เพิ่ม Destination FDC DDL ใต้ Unit selector ของ LEFT/RIGHT และจำค่าต่อ scenario/user แยกฝั่ง โดยไม่เปลี่ยน Unit, Active FP หรือ canonical Fire Station ownership.
- จัด Unit/FDC selector เป็น label ซ้าย 25% กึ่งกลาง (`เลือกหน่วยยิง`, `เลือกศอย.`) และ DDL ขวา 75% พร้อม day/night contrast และ touch-height เดิม.
- `NEW CFF` glow และ persistent CFF alert ก่อนมี setup แสดงเฉพาะฝั่งที่เลือก FDC ตรงกับ destination; exact Unit+FP setup มี priority และ CFF อื่นยังมองเห็นใน list ทั้งสองฝั่งตามเดิม.
- หากยังไม่มีฝั่งใดเลือกหรือ match Destination FDC ให้ persistent alert fallback ทั้งสองฝั่งเพื่อไม่ทำคำขอสูญหาย แต่ row จะไม่เรือง `NEW CFF` จนเลือก FDC ที่ตรงกัน.
- Validation: frontend tests 223/223, production build และ `git diff --check` ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle size.

## 2026-11-19 | frontend/docs | White Observer triangle on every Firing Chart

- เปลี่ยน Observer plot จาก crosshair สีฟ้าเป็นสามเหลี่ยมโปร่งสีขาวชี้ขึ้น `20×20px` พร้อมจุดกลางรัศมี `1px`; label และ altitude ใช้สีขาวโดยไม่เพิ่ม glow หรือ fill.
- ใช้ renderer กลางกับ HUB, DUAL, Classic, Safety preview, Hip Shoot และ fullscreen พร้อมคง hit radius, selection, Polar, hide/show และ mission line เดิม; M17/Record-of-Fire plot ไม่เปลี่ยน.
- ปรับ DUAL Chart ให้ FP ที่ไม่ active จาก LEFT/RIGHT เป็นสีเทาแบบ HUB และคงเขียว/ฟ้าเฉพาะ active FP; hover/selection ไม่เปลี่ยนกลับเป็นสีหน่วย.
- ขยาย Observer Post list/record ให้เต็ม panel width ทั้ง HUB/DUAL โดยให้ copy ยืดและ action อยู่ท้ายแถว พร้อมคง responsive wrapping เดิม.
- กำหนดรูปแบบนี้เป็นมาตรฐานถาวรทั้งระบบโดยไม่เพิ่ม API, schema, localStorage หรือ user preference.
- Validation: frontend tests 227/227, production build และ `git diff --check` ผ่าน; visual browser host ไม่พร้อมใช้งานใน session นี้ และ build คงคำเตือนเดิมเรื่อง Browserslist data กับ bundle size.

## 2026-11-19 | frontend/backend | Frontend port 4702

- เปลี่ยน Vite dev server จาก port `5173` เป็น `4702` และเปิด `strictPort` เพื่อไม่ให้ระบบเลื่อนไปใช้ port อื่นโดยไม่แจ้ง.
- ปรับ Backend CORS default, private-network port, `.env` และ `.env.example` ให้รับ Frontend จาก `4702`; Backend คง port `3001` และ DB/Redis/Gunline ไม่เปลี่ยน.
- Validation: Frontend tests 227/227, Backend tests 156/156, production build, proxy health `http://127.0.0.1:4702/api/health` และ `git diff --check` ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data กับ bundle size.

## 2026-11-19 | frontend/backend | Public DDNS host allowance

- เพิ่ม `artillery7.ddns.net` ใน Vite `server.allowedHosts` แบบ exact hostname เพื่อให้ Router/DDNS path เข้า Frontend port `4702` ได้ โดยคง ngrok host allowance เดิม.
- เพิ่ม `http://artillery7.ddns.net:4702` ใน Backend `CORS_ORIGINS` และ reload Backend เพื่อให้ HTTP/API/Socket.IO จาก public DDNS origin ผ่าน.
- Validation: local Host-header API health, public page และ public `/api/health` ตอบ `200`; CORS response คืน exact `Access-Control-Allow-Origin` พร้อม credentials และ `git diff --check` ผ่าน.

## 2026-11-19 | frontend/backend/schema/docs | DUAL and Gun operational alert stacks

- เปลี่ยน DUAL alert เป็น non-blocking stack ภายใน LEFT/RIGHT: CFF/Observer route ด้วย Destination FDC เท่านั้น ส่วน Fire Order/หลักฐาน/READY/FIRE route ด้วย Unit ของ side; ไม่ fallback ทั้งสองฝั่งและไม่ล้ำ Firing Chart.
- เพิ่ม persistent `OperationalAlert` กับ acknowledgement แบบ revision-aware. READY และ FIRE แยก card ต่อ Mission/Unit/FP/Shot/phase, แสดง eligible gun blocks และ revision ใหม่ reopen ได้หลังผู้ใช้เคยรับทราบ.
- Stack แสดงสูงสุด 4 card, ใหม่สุดเต็มที่ด้านล่าง, card เก่า compact, overflow เป็น `+N ALERTS`; แตะ card fade 0.5 วินาทีแล้ว acknowledge ขณะที่แตะนอก card ไม่ปิดและไม่ block UI.
- หน้า Gun รับ persistent stack เฉพาะ Initial Fire Order และหลักฐานที่ match active Scenario/Unit/Gun Number โดยไม่แสดง READY/FIRE ของตนเอง. HUB/Classic/Observer คง surface เดิม.
- เพิ่ม migration `20261119000100_operational_alert_stack`, pending/ack API, socket upsert/ack และ regression tests. Validation: frontend 230/230, backend 159/159, Prisma validate/generate และ production build ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist และ bundle size.

## 2026-11-19 | frontend/backend/docs | FDC owner mapping and DUAL destination routing

- ใช้ canonical `FireStation.ownerUserId` แบบ FDO 1 → หลาย FDC: ADMIN ต้องเลือก approved FDO ใน field `FDC OWNER` ตอนสร้าง/แก้ ส่วน FDO ที่สร้างเองเป็น owner อัตโนมัติ; ยกเลิกการผูก ADMIN ผู้สร้างเป็น owner.
- HUB CFF/Observer alert คง route ตาม FDO owner ของ FDC จึงรับครบทุก FDC ที่ผูกกับบัญชีเดียวกัน. DUAL โหลด persistent queue ตาม Scenario และ route/glow ด้วย FDC selector ของ LEFT/RIGHT โดยไม่อิง logged-in user หรือ owner.
- เพิ่ม DUAL-only socket events และ acknowledgement scope ที่ตรวจ exact Scenario + Destination FDC; ไม่มี fallback ข้าม FDC และ acknowledgement ยังคงแยกต่อบัญชี.
- Existing FDC ที่ owner ว่างยังคงไว้ให้ ADMIN เลือกอย่าง explicit ไม่เดา owner จาก creator/history.
- Validation: backend 164/164, frontend 230/230, production build, Prisma validate, route syntax checks และ `git diff --check` ผ่าน; port 3001 ยังคงปิดตามคำสั่งผู้ใช้.

## 2026-11-20 | frontend/docs | Mandatory Observer coordinate gate

- เพิ่ม blocking gate หน้า Observer เมื่อพิกัด ACTIVE ขาด Easting หรือ Northing: แสดง `กรุณาใส่พิกัดที่อยู่ของตนเอง` แล้วพาไป modal แยก `รายการพิกัดที่อยู่ของ ผตน.{ชื่อย่อ}` โดยปิดหนีไม่ได้จนกว่าจะบันทึกพิกัดที่ใช้ได้.
- แยก position manager ออกจาก profile sheet เพื่อใช้ร่วมกัน, ให้ตำแหน่งแรกเปิด form อัตโนมัติและอาศัย backend ตั้ง ACTIVE ตาม canonical transaction; หลังบันทึกยังคงหน้ารายการไว้ให้ตรวจสอบก่อนปิด.
- เพิ่ม shared modal focus trap/body lock ให้ Observer shell, รองรับ one-column mobile layout, zero coordinate ที่เป็นตัวเลขจริง และ legacy observer coordinate fallback.
- Validation: frontend tests 239/239 และ production build ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle size.

## 2026-11-20 | frontend/backend/schema/docs | DUAL FDO workspace mirror and single active login

- ย้าย Destination FDC ขึ้น top context row ของ DUAL และเพิ่ม `MIRROR | CONTROL` แยก LEFT/RIGHT; MIRROR resolve `FireStation.ownerUserId` แล้วแสดง persisted FDO workspace จาก HUB, Classic หรือ focused CONTROL side ของ DUAL แบบ read-only พร้อม LIVE/OFFLINE revision status.
- เพิ่ม `FdoWorkspaceState` ต่อ `Scenario + FDO`, API read/publish และ staff socket update; persist เฉพาะ canonical Unit/FP/CFF-or-TGT/list selection ไม่เก็บ draft/modal/scroll และ offline ใช้ snapshot ล่าสุด.
- บังคับ active auth session เดียวต่อ user ด้วย partial unique index. Login ซ้ำตอบ conflict ก่อน โดย session เดิมยังทำงาน; เมื่อผู้ใช้ยืนยันจึง revoke/disconnect เครื่องเดิมและสร้าง session ใหม่ พร้อม client redirect กลับ login เมื่อถูกแทนที่.
- เพิ่ม responsive DUAL toolbar, accessible takeover modal และ regression tests สำหรับ workspace normalization/revision/entity resolution กับ takeover policy; ไม่เปลี่ยน Fire Order, computation, Safety หรือ Activity Log payload.
- Migration `20261120000100_fdo_workspace_single_session` apply สำเร็จและ schema up to date. Validation: backend 169/169, frontend 243/243, production build, Prisma generate/validate, route syntax checks และ `git diff --check` ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle size.

## 2026-11-20 | frontend/docs | DUAL stacked FDC and Unit toolbar

- จัด DUAL context toolbar ใหม่ให้ `เลือกศอย.` อยู่บน `เลือกหน่วยยิง` ทางซ้าย และให้แผง `MIRROR/CONTROL + status` คร่อมสองแถวทางขวาด้วยความสูงเท่ากันทั้ง LEFT/RIGHT.
- คงโครงเดียวกันบน mobile โดยใช้ touch row ขั้นต่ำ `44px`, status ellipsis พร้อมค่าครบใน `title`, Chakra Petch และ behavior/persisted selection เดิมทั้งหมด.
- Validation: frontend tests 243/243, production build และ `git diff --check` ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-20 | frontend | Stabilize FDO HUB hook order

- ย้าย FDO Classic workspace publish effect ให้อยู่ก่อน Scenario loading/error return เพื่อให้ `ScenarioLayout` เรียก React hooks จำนวนและลำดับเดิมตั้งแต่ render แรกจนข้อมูล Scenario โหลดเสร็จ; แก้ `Rendered more hooks than during the previous render` ตอน FDO เข้า HUB โดยไม่เปลี่ยน workspace payload หรือ workflow.
- Validation: static hook-order scan ของ `ScenarioLayout` พบ returns-before-hook 0, frontend tests 246/246, production build และ `git diff --check` ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-20 | frontend/docs | Read-only DUAL MIRROR computation and Firing Sheet

- ปรับ DUAL MIRROR Primary Computation ให้ Unit และตัวเลือกคำนวณเป็น read-only value blocks ขณะที่ Destination FDC ยังเป็น DDL; Correction ใช้เต็มความกว้างและย้าย RK/TK/DK ลงแถวถัดไป.
- จัด output เป็น 4+4 โดยเพิ่ม `เวลาแล่น` ต่อจาก TI และให้แถวถัดไปเริ่มด้วย CHT DF ก่อน DFT/DR/DFT+DK; mobile ยัง reflow โดยไม่สร้าง page-level overflow.
- Footer MIRROR เหลือปุ่ม `ดู Firing Sheet` เต็มแถว. Sheet ที่เปิดจาก MIRROR เป็น read-only และไม่โหลด/แสดง/เรียก action ส่งหลักฐานไป Gun; CONTROL คงพฤติกรรมเดิม.
- Validation: frontend tests 250/250, production build และ `git diff --check` ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-20 | frontend/docs | Compact olive DUAL MIRROR computation

- ลด Adjust Fire method ใน header เหลือเฉพาะค่าแบบข้อความลอย ไม่มี label หรือกรอบ; จัด CHG/Angle/Shell/Fuze/Special Correction และ Correction เป็น single-line read-only text.
- รวม Primary Computation MIRROR blocks, RK/TK/DK และ output ให้ใช้ olive palette เดียวกันทั้ง night/day; คง output labels ตำแหน่งเดิมและจัดค่ากึ่งกลาง. Viewport แคบใช้ ellipsis พร้อม title/accessible label โดย CONTROL และ HUB ไม่เปลี่ยน.
- Validation: frontend tests 250/250, production build และ `git diff --check` ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-20 | frontend/docs | Black neon DUAL MIRROR palette

- คง layout และ single-line typography ของ DUAL MIRROR Primary Computation เดิม แต่เปลี่ยน controls, Correction, RK/TK/DK, output และ Header/Footer actions เป็นพื้นดำ ขอบ/เงาเขียวนีออน.
- ใช้ palette เดียวกันทั้ง Night/Day เฉพาะบล็อก MIRROR; HUB, DUAL CONTROL, calculation, Firing Sheet และ workflow ไม่เปลี่ยน.
- Validation: frontend tests 250/250, production build และ `git diff --check` ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-20 | frontend/docs | State-mapped DUAL MIRROR glow

- คง layout/read-only ของ DUAL MIRROR Primary Computation แต่ลด base blocks เป็นพื้นดำ ขอบ olive บาง ไม่มี outer glow ทั้ง Night/Day.
- จำกัด glow ไว้ที่ Correction, `ENTRY RG`, directional correction ที่ active, `DEFL ที่ใช้ยิง`, `QE` และ `TI` เมื่อใช้ time fuze; ตัด glow จาก CHG/Angle/Shell/Fuze/Special Correction, RK/TK/DK, `CHT RANGE`, `CHT DF`, `เวลาแล่น` และ directional correction ที่ inactive.
- สี glow สืบทอด state ของ Primary Computation: setup เขียว, linked/ready เหลืองนีออน และ EOM แดง; Header/Footer action กลับไปใช้สี action ปกติ.
- Validation: frontend tests 250/250, production build และ `git diff --check` ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-22 | frontend/docs | Observer CFF single-surface workflow

- ปรับ Call for Fire modal เฉพาะ Observer เป็น single surface คั่น Transmission 1–3 ด้วยเส้น พร้อม footer `ส่งคำขอยิง` ที่มองเห็นตลอด; หน้ายืนยันแสดงข้อมูลตาม transmission และตรึง `ย้อนกลับ / ยืนยันส่ง CFF` ใน footer โดย HUB/Classic และ API payload เดิมไม่เปลี่ยน.
- Transmission 1 เลือก ศอย. ด้วย Call Sign + นามหน่วย แสดงต้นทาง/Warning Order เป็น read-only และใช้ชื่อวิธี Adjust Fire ภาษาไทยที่ map เข้าค่า canonical เดิม; Transmission 2 ใช้ Grid/Polar/Shift toggle กับ field ตาม method; Transmission 3 จัด Target Description, Size/Projectile/Fuze และ Method/Remark/Danger Close เป็นสามบรรทัด. Suppression modes ใช้ surface เดียวกันและตัดปุ่มล้างออก.
- เพิ่ม responsive reflow, single internal scroll owner, control ขั้นต่ำ 44px, focus/ARIA/reduced-motion states และ regression tests สำหรับ observer adjust-fire labels; ค่า input/select/read-only/confirmation จัดกึ่งกลางโดยคง label ชิดซ้าย.
- เปลี่ยนหน้ายืนยัน Observer CFF จาก field grid เป็นประโยควิทยุ plain text แยก Transmission 1–3; suppression แสดงเฉพาะ Transmission ที่เกี่ยวข้องและไม่สร้าง section ว่าง โดยคง sticky footer และ payload เดิม. เพิ่ม formatter tests สำหรับ Grid/Polar/Shift, zero, optional fields, Danger Close และ suppression.
- Validation: frontend tests 269/269, production build และ `git diff --check` ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.
- ปรับวิธี Adjust Fire ของ Observer และ FDO ให้เริ่มที่ required placeholder `เลือกวิธีปรับการยิง`; Observer บล็อก confirm/submit และ FDO บล็อก Fire Order พร้อม required state สีแดงจนเลือก. เพิ่ม `ปรับการยิงปกติ` โดย reuse canonical `adjustFireMethod = "none"` เพื่อรักษา legacy computation และให้ confirmation/read-only แสดงชื่อใหม่แทน `-`.
- Validation ของการปรับวิธี Adjust Fire: frontend tests 270/270, production build และ `git diff --check` ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-22 | frontend/docs | FDO HUB tablet panel flow

- แก้ FDO normal HUB ต่ำกว่า `1200px` ให้ Unit selector และทุก Panel เรียงลงตาม workflow เดิม พร้อมกำหนด HUB surface เป็น vertical scroll owner เพื่อเลื่อนถึง `GUNLINE STATUS` ได้ครบ.
- แก้ nested column grid ที่ทำให้ `CFF/TGT LIST` และ `PRIMARY COMPUTATION` ยุบหาย โดย flatten wrapper เฉพาะ FDO tablet/mobile และกำหนดให้ Panel ทั้งสองเป็นแถวอิสระใน scroll flow.
- เพิ่ม minimum height ให้ Chart, Primary Computation, Correction, Safety-T และ Gunline Status บน Tablet; mobile ใช้ลำดับเดียวกันพร้อม safe-area ด้านล่างและ desktop `≥1440px` คง layout เดิม.
- Validation: frontend tests 275/275, production build และ `git diff --check` ผ่าน; headless Chrome ที่ `1024×768` ยืนยัน `CFF/TGT LIST` สูง `222px`, `PRIMARY COMPUTATION` สูง `502px`, surface มี vertical overflow และเลื่อน Panel สุดท้ายเข้ามาใน viewport ได้. Build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-22 | frontend/docs | Observer next-action simplification

- เปลี่ยน nested modal หลังผลตรวจเป็น `การปฏิบัติต่อไป`; AF เหลือ toggle 4 รายการกับปุ่มพื้นดำ `บันทึกหลักฐานฯ` ส่วน FFE คงเฉพาะ `ยิงซ้ำ / จบภารกิจ`. ย้าย `กส. / ชนวน / นัด` ออกจาก modal นี้และคงไว้เฉพาะขั้นผลการแก้.
- เปลี่ยน `ยิงซ้ำ` ให้เข้าขั้นผลการแก้ก่อนบันทึก โดยล็อก กส./ชนวนจากหลักฐานยิงก่อนหน้า เปิดแก้เฉพาะจำนวนนัด ซ่อน correction axes และคง payload ตัวแก้เป็น `null`; ปุ่มหลักฐานเปิดได้ตลอดและแสดง empty state เมื่อยังไม่มีนัดที่ใช้คำนวณ.
- เพิ่ม regression tests สำหรับ AF/FFE action set และ repeat-fire action classification. Validation: frontend tests 275/275 และ production build ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.
- ตรวจ incident `AA1050` ผลการแก้นัดที่ 3: canonical `MissionRound` ถูกบันทึกครบใน exact Unit + FP (`ซ้าย 30 / ลด 200`) และ `CORRECTION_SAVED` alert ถูกสร้างตาม transaction. Alert ไม่ค้างในคิว FDO ปลายทางเพราะ FDO ระดับพันรับทราบแทนสถานีปลายทางแล้วตาม station-level proxy acknowledgement; record หลักไม่ถูกลบและยังอยู่ใน mission snapshot.

## 2026-11-22 | frontend/docs | DUAL selected CFF neon and single-surface detail

- Firing Chart กลางของ DUAL รวม CFF selection จาก LEFT/RIGHT, ตัด mission id ซ้ำ และวาด marker ที่เลือกด้วยแดงนีออนคงที่พร้อม label/detail ครบ โดยไม่เปลี่ยน hidden preference หรือ persisted workspace.
- เปลี่ยน DUAL CFF DETAILS ให้ใช้ embedded summary โดยตรง และจัด HUB/DUAL modal กับ Classic CFF rail เป็น single surface ที่แบ่งทุก field/section ด้วยเส้น; คง edit/save/record action และ payload เดิม.
- Validation: frontend tests 284/284, production build และ `git diff --check` ผ่าน; headless Chrome ยืนยันที่ `1024×768` ว่า field อยู่ 2 คอลัมน์ และที่ `375×812` ยุบเป็นคอลัมน์เดียว โดยทั้งสองขนาดเส้นแบ่งต่อเนื่อง, action สูง `44px` และไม่มี horizontal overflow. Build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-22 | frontend/docs | Observer EOM, footer, and Warning Order styling

- ตัด viewport glow, pulse, box-shadow และ text-shadow ของสถานะ Observer EOM โดยคง label พื้นแดง `จบภารกิจ`, canonical status และ interaction อื่นเดิม.
- เอาปุ่ม `แก้ไขคำขอยิง` ออกจาก Observer footer; จัด `แผ่นบันทึกการยิง` และ `ส่งคำขอยิงใหม่` เป็นสองแถวเต็มความกว้าง พร้อมคง permission ของ Record เดิม.
- เปลี่ยนเฉพาะแถบ `WARNING ORDER` ใน Observer summary เป็นพื้น/ขอบแดงและตัวอักษรดำทุกประเภท โดยไม่กระทบ shared CFF modal หรือ FDO.
- Validation: frontend tests 288/288, production build และ targeted `git diff --check` ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-22 | frontend/docs | DUAL compact operations stack

- ปรับสัดส่วนแนวตั้งของ LEFT/RIGHT wide workspace เป็น `Context 10% / FP-Observer 15% / CFF-TGT 15% / Primary Computation 25% / Gunline Status 15% / Log-Safety-T 20%`; breakpoint ต่ำกว่า `1440px` ยังเรียงลงและเลื่อนภายใน surface ได้.
- ลดความสูง context/FP/CFF records, จัด context เป็น `label 30% / value 40% / MIRROR-CONTROL 30%`, ทำ FP metadata เป็นบรรทัดเดียว และคง touch target `44px` บน mobile.
- ทำ CONTROL Primary Computation ใช้ compact geometry เดียวกับ MIRROR, เพิ่ม `เวลาแล่น`, เปลี่ยน `ENTRY RG: CHT` เป็น `ENTRY RG`, เรียง output แปดช่องบรรทัดเดียว และใช้ปุ่ม `ดูแผ่นบันทึกการยิง` เขียวนีออน.
- เพิ่ม Gunline Status ที่ผูก exact Unit + FP + Mission ของแต่ละ side (CONTROL ใช้สิทธิ์เดิม, MIRROR read-only), ย้าย Search/Refresh ของ Log ไป header และซ่อน `ONLINE / USERS / MET / NO MET` เฉพาะหน้า DUAL.
- ไม่เปลี่ยน calculation, API, payload, Fire Order/Gunline/Safety canonical state หรือ permission เดิม.
- Validation: frontend tests `288/288`, production build และ `git diff --check` ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size. Browser automation host ไม่พร้อมใช้งาน จึงตรวจ visual runtime ผ่าน build/static responsive rules ในรอบนี้.

## 2026-11-22 | frontend/docs | DUAL equal computation rows and dynamic Gunline columns

- ขยาย Primary Computation ให้เต็ม panel ด้วย visual row สูงเท่ากัน 5 แถว; Correction span สอง parent tracks และใช้ gap เดียวกันเพื่อให้ Correction กับ RK/TK/DK สูงเท่ากับ Controls, Outputs และ Footer จริงทั้ง CONTROL/MIRROR.
- เปลี่ยน Gunline Status เฉพาะ DUAL จากค่าคงที่ 4 คอลัมน์เป็นหนึ่ง dynamic column ต่อ status record (`N ปืน = N columns`) ในแถวเดียวเต็มความกว้าง โดยคงข้อความ `GUN N / status` สองบรรทัดและ internal overflow เมื่อจำนวนปืนเกินพื้นที่.
- ไม่เปลี่ยน computation, Gunline polling, READY/FIRE permission, API, payload หรือ persisted state.
- Validation: frontend tests `288/288`, production build และ `git diff --check` ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-22 | backend/frontend/docs | Gunline EOM precedence

- ให้ canonical EOM ของ exact Mission + Unit + FP ชนะ evidence gate ใน `GET /gunline/status` และ Gun eligibility เพื่อไม่แสดง `รอส่งหลักฐานนัดที่ N` หลังจบภารกิจ.
- HUB/DUAL Gunline Status แสดงแถบแดงเต็มความกว้าง ตัวอักษรดำ `จบภารกิจ / END OF MISSION`, ซ่อน FIRE/RESET และคงสถานะรายปืนเป็น read-only; การยกเลิก EOM คืน controls จาก scenario state แบบ realtime.
- Validation: backend tests `184/184`, frontend tests `288/288`, production build และ targeted `git diff --check` ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-22 | frontend/docs | UNIT DETAIL 20/20/60 layout

- ปรับ UNIT DETAIL modal บนจอกว้างเป็น `Section 20% / Record 20% / Detail 60%` ด้วย nested grid `1:4` และ `1:3`; breakpoint `≤1100px` ยังคงเรียงลงเต็มความกว้างเหมือนเดิม.
- Validation: frontend tests `288/288`, production build และ targeted `git diff --check` ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-22 | frontend/docs | Firing Unit single-surface gun layout

- จัดข้อมูล Firing Unit ห้าช่องเป็นแถวเดียวบนจอกว้าง ย้ายจำนวนกระบอก/ปืนหลักเป็นแถวถัดไป และรวมแผนภาพกับตารางรายกระบอกไว้ใน single surface.
- ตารางใช้ `#N`, tag ปืนหลัก, `ตร.` จาก MVV, ระยะลดเหลื่อมสองแกนในช่องเดียว, toggle เฉพาะคำ `มว.1/มว.2` และ Gun User; ตัดข้อความ scale ซ้ำออกจากแผนภาพ.
- เพิ่ม `gunMvvs[].platoon` แบบ backward-compatible โดยข้อมูลเดิมแบ่งครึ่งอัตโนมัติ และตีความ MVV ว่างเป็นศูนย์ในการบันทึก/ค่าเฉลี่ยทุก computation surface โดยยังไม่เปลี่ยน Fire Order หรือ Gunline workflow.
- Validation: frontend tests `292/292`, production build, runtime visual/read-only/edit review และ targeted `git diff --check` ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-22 | database/backend/frontend/docs | FDC Firing Unit assignment and operational scope

- เพิ่ม direct `FireStation → FiringUnit` assignment แบบ one-FDC-per-Unit พร้อม migration ที่ไม่ backfill; การสร้าง/แก้ FDC ต้องเลือกอย่างน้อย 1 หน่วยและป้องกัน stale update, assignment ซ้ำ, cross-Scenario และการลบหน่วยสุดท้ายแบบ serializable.
- Operational scope ใช้ union ของ direct units ตลอด Lower Level subtree; HUB จำกัด FDO/COMPUTER ตาม Owner subtree, DUAL จำกัดตาม FDC ของแต่ละ side และ Classic จำกัดตาม Destination FDC. เปลี่ยน FDC/Unit แล้วล้าง downstream context ที่ไม่สอดคล้อง.
- Backend บังคับ scope ซ้ำสำหรับ Fire Mission Processing setup, Precision Registration reassign และ Fire Order issue รวม payload legacy ที่ไม่มี FP; CFF/alert routing และ issued snapshots เดิมไม่เปลี่ยน.
- UNIT DETAIL เพิ่ม multi-select แบบ explicit save; TREE node แสดง Unit แรกมุมขวาบนและ `MORE (+N)` เปิด modal โดยรองรับ day/mobile/ellipsis และ legacy `NO FIRING UNIT`.
- อัปเดต Fire Mission Processing, Fire Order และ responsive-web rules. Validation: Prisma format/validate/generate ผ่าน, backend tests `190/190`, frontend tests `297/297`, production build และ `git diff --check` ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size. ไม่ได้ตรวจ visual runtime เพราะ frontend server/session สำหรับ feature surface ไม่ได้เปิดอยู่.
- Incident follow-up: หน้า Scenario ตอบ 500 เพราะ local `fdc_db` ยังไม่ได้ apply migration ใหม่; รัน `prisma migrate deploy` สำเร็จแล้วและยืนยัน `Database schema is up to date`, relational Scenario query ที่ include FDC/Firing Unit ผ่านโดยไม่เกิด Prisma error.

## 2026-11-23 | frontend/backend/data/docs | DUAL Firing Sheet issued Unit label repair

- แก้ Firing Sheet command cells 67/77/118 ให้ `BATTERY` ใช้ชื่อ Firing Unit จาก issued Fire Order snapshot แทน fallback/hardcode `ร้อย.472`; summary view ใช้ resolver เดียวกันและคง canonical Unit-to-Fire อื่นเดิม.
- เพิ่ม backfill แบบ dry-run/`--apply` ที่แก้เฉพาะคำนำหน้าชื่อหน่วยในสาม cell โดยไม่แตะค่าคำนวณหรือ cell อื่น; ซ่อม 13 จาก 23 sheets รวม AA1051 ใน transaction และตรวจซ้ำเหลือ 0.
- AA1051 หลังซ่อม: Cell 67/77 เป็น `ร้อย.473 #1 ① รบ. ช.ไว`, Cell 118 เป็น `ร้อย.473 ①`; Fire Order/Setup/Snapshot เดิมยังผูก Unit 473 และ FP 473.
- Validation: frontend tests `306/306`, backend tests `195/195`, production build, backfill verification และ `git diff --check` ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-23 | frontend/backend/docs | DUAL Gunline simulation visibility and authority

- แสดง toggle `เปิดใช้งานจำลองปืน` ใน `GUNLINE STATUS` ของ DUAL ทั้ง CONTROL/MIRROR; MIRROR, context ไม่ครบ และ EOM แสดง disabled พร้อมเหตุผลแทนการซ่อน.
- ให้ ADMIN/FDO ใน DUAL CONTROL จำลองปืนตาม exact FDC ของ LEFT/RIGHT ได้โดยไม่บังคับ owner; backend ยังคงตรวจ FDC subtree, Unit, FP, Mission, Shot, Active FP, eligibility, evidence gate และ EOM. HUB คงกฎ owner เดิม.
- เพิ่ม regression tests สำหรับ DUAL ADMIN/FDO, MIRROR/incomplete context และปฏิเสธ COMPUTER ใน DUAL CONTROL.
- Validation: backend tests `202/202`, frontend tests `316/316`, production build และ targeted `git diff --check` ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-23 | frontend/backend/docs | Gunline control terminology

- เปลี่ยนชื่อ toggle ใน `GUNLINE STATUS` ของ HUB/DUAL เป็น `ควบคุมปืน`; เมื่อ ON ผู้มีสิทธิ์กดกล่องปืนเพื่อสลับ `READY ↔ HOLD` แทน Gun User โดย audit ยังคงผู้กดจริง.
- ปรับ tooltip, accessible label, disabled reason และ backend error copy ให้ใช้คำเดียวกัน โดยคง API code, permission, evidence gate และ local preference key เดิมเพื่อไม่รีเซ็ตค่า ON/OFF ของผู้ใช้.
- Validation: backend tests `202/202`, frontend tests `316/316`, production build, syntax check และ targeted `git diff --check` ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-23 | frontend/backend/docs | Gunline per-gun READY control context

- แก้กล่องปืนในโหมด `ควบคุมปืน` ที่ถูก disabled เมื่อ `FiringUnit.activeFiringPointId` ไม่ตรงกับ FP ของ Fire Order แม้ exact Unit/FP/Mission/Shot และหลักฐานถูกต้อง.
- Operator control ของ HUB/DUAL ใช้ exact selected panel context และ Fire Order เป็น authority; Gun User mobile ยังคงยึด Active FP และ backend revalidation เดิม.
- คง evidence gate, eligibility, EOM, FIRED และ FDC subtree permission ทั้งหมด พร้อมแสดงสาเหตุ READY gate ของปืนที่ต้องยิงใน panel แทนการซ่อนไว้เฉพาะ tooltip.
- Validation: verified current 6-gun record เปิด READY ได้ `6/6`, backend tests `204/204`, frontend tests `316/316`, production build และ syntax check ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-23 | backend/docs | DUAL right-side Gunline context

- แก้ AA1052 ฝั่งขวา Unit 473 / FP 473 ที่ Gunline control ถูกปิด เพราะ Fire action resolver อ่าน `mission.fireOrder` ของสมาชิก LEFT 472 แทน issued setup ของ exact pair.
- Fire action เลือก `MissionFiringPointSetup.controls.issuedFireOrder` ของ Unit+FP ปัจจุบันก่อน และ fallback สมาชิก exact pair ใน `massFire.members` สำหรับข้อมูลเก่า; ฝั่งซ้าย/ขวาจึงมี shot/READY/FIRE state แยกกัน.
- คง exact-context validation, FDC authority, evidence gate, EOM, eligibility และ Gun User Active FP behavior เดิม.
- Validation: verified AA1052 RIGHT Unit 473 / FP 473 เปิด READY ได้ `6/6`, backend tests `205/205`, frontend tests `316/316`, production build และ syntax check ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-23 | backend/frontend/docs | FDO Gunline READY/HOLD aggregation

- เปลี่ยน staff Gunline alert จากความคืบหน้ารายปืนเป็น state card ระดับ exact `Mission + Unit + FP + Shot`: มี eligible gun HOLD ให้แจ้ง HOLD ทันที, ทุก eligible gun READY/FIRED จึงแจ้ง READY และสถานะ PENDING ถอน card เดิม. READY/HOLD/RESET persist การเปลี่ยนสถานะและ alert ใน serializable transaction เดียวกัน แล้ว emit หลัง commit; Gun User alert และ interaction เดิมไม่เปลี่ยน.
- DUAL Mass Fire ส่ง unit card exact ไป Direct Lower FDC และแสดงใน panel ของฝั่งนั้น; Higher FDC/พื้นที่กลางได้รับ group summary ใบเดียวเมื่อ Lower ทุกหน่วย READY หรือทันทีเมื่อหน่วยใด HOLD. Group sender ใช้ `Higher FDC call sign - massFireUnitName`; group ส่งขึ้น ancestor เท่านั้นและไม่กระจายกลับลง Lower/sibling.
- เพิ่ม delivery policy `EXACT` และ `UPWARD`, รองรับ Higher FDO รับทราบ unit card จาก DUAL panel โดยไม่ทำให้ card ปรากฏใน Higher HUB, ซ่อน legacy `GUN_READY_PROGRESS` และทำ inactive realtime revision ถอน card ที่เปิดอยู่.
- เพิ่ม HOLD tone เหลืองนีออนพร้อม icon/text/border และคง card geometry เดียวกันใน HUB/DUAL, party contract 4 บรรทัด และการกดตรงไหนก็รับทราบ. อัปเดต `alert.md` และ Fire Mission Processing mirror ให้เป็นกติกากลาง.
- Validation: backend tests `210/210`, frontend tests `317/317`, targeted syntax/tests และ production build ผ่าน. Build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-23 | database/backend/frontend/docs | Mass Fire EOM group lifecycle

- เปลี่ยน canonical EOM ของ Mass Fire ให้ปิดทั้งกลุ่ม 2 Unit+FP แบบ atomic ไม่ว่ากดจาก FDO, Observer, M17/TPQ หรือแก้ Record เดิมเป็น EOM; trigger member คง Record Evidence/ผลการแก้ ส่วน companion member สร้าง lifecycle-only EOM (`ammo.count=0`, `gunDispatchRequired=false`) และส่ง persistent Gun EOM alert แยกตาม exact context ของทั้งสองหน่วย.
- เปลี่ยนการยกเลิก EOM ของ Mass Fire ให้ลบทั้ง 2 contexts ใน transaction เดียว, คืน mission status เพียงครั้งเดียว และส่ง alert ยกเลิกให้ Gun ทั้งสองหน่วย. สิทธิ์จำกัดเฉพาะ ADMIN หรือ FDO Owner ของ Higher FDC; UI ใช้ข้อความ/confirmation `ยกเลิก EOM ทั้งกลุ่ม` และซ่อน action จากผู้ไม่มีสิทธิ์. Fire Order ปกติยังคง lifecycle exact pair เดิม.
- เพิ่ม response metadata `eomScope`, `massFireGroupId`, `affectedEomContexts` และรายการ EOM rounds/ids; socket `round:updated` ส่งทุก context ที่ได้รับผลเพื่อให้ DUAL ซ้าย/ขวาและ Gunline refresh พร้อมกัน.
- เพิ่ม backfill แบบ dry-run/`--apply`; ซ่อม AA1052 โดยเพิ่ม EOM lifecycle-only ให้ Unit 473 / FP 473 พร้อม Gun alerts 6 กระบอก โดยคง EOM/Record เดิมของ Unit 472. ตรวจ apply รอบสองเป็น no-op และ audit หลังซ่อมพบ EOM 2 contexts กับ alert ครบ 12 กระบอก.
- อัปเดต Fire Mission Processing, alert และ responsive rules พร้อม regression tests สำหรับ group resolver, metadata validation, cancel permission และ action key. Validation: backend tests `213/213`, frontend tests `320/320`, production build, syntax check, backfill verification และ targeted `git diff --check` ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-23 | backend/frontend/docs | Higher FDC Mass Fire sheet dispatch and group FIRE

- ปุ่ม `เปิด Firing Sheet รวม` เปิด modal เดียวพร้อมแท็บ `LEFT / RIGHT / HIGHER`; socket refresh รักษาแท็บเดิม, Higher summary คง read-only และ ADMIN/Owner ของ Higher หรือ Direct Lower FDC ส่งหลักฐานจาก member sheet ได้หลัง backend ตรวจ ownership ซ้ำ.
- เพิ่ม status/FIRE API ระดับ Mass Fire group โดยตรวจ exact Unit+FP ของสมาชิกทั้งสอง, actual shot เดียวกัน, evidence/READY และ EOM ก่อนเปิดปุ่ม. การยืนยัน FIRE update commands, สร้าง `MissionFireEvent` สอง exact contexts และ persist alerts ใน serializable transaction เดียว; expected-shot retry ที่ครบแล้ว idempotent และไม่ยิงนัดถัดไป.
- DUAL Firing Chart issued footer คงแถวบน `เปิด Firing Sheet รวม / ยกเลิกทั้งกลุ่ม` และเพิ่มปุ่ม `FIRE` neon red เต็มความกว้างด้านล่าง พร้อม disabled reason, realtime refresh, offline reconciliation, focus-visible และ touch target 44px.
- อัปเดต Firing Sheet, Fire Mission Processing, Alert และ responsive-web rules. Validation: backend tests `220/220`, frontend tests `332/332`, production build, syntax checks และ `git diff --check` ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-23 | backend/data/docs | Mass Fire RIGHT evidence companion repair

- แก้ member Firing Sheet ฝั่งขวาที่ไม่มีปุ่มส่งหลักฐาน เพราะ legacy `ยิงซ้ำ` มี canonical `MissionRound` เฉพาะฝั่งซ้าย แม้ worksheet จะ project แถวฝั่งขวาเพื่อแสดงยอดได้.
- เพิ่ม analyzer/backfill แบบ dry-run/`--apply` สำหรับสร้าง repeat companion ใน exact `Unit + FP`, เติม `massFireGroupId + massFireActionId` ชุดเดียวกัน และตรวจซ้ำแบบ idempotent; virtual row ยังคง read-only และห้ามยืม `roundId` ข้ามหน่วย.
- ซ่อม AA1053: เพิ่ม round `Unit 473 / FP 473` สำหรับนัด 2–4, ตรวจ projection ไม่เป็น virtual และ Gun evidence eligibility เป็น `true`; dry-run หลังซ่อมเหลือ incomplete stage `0`.
- Validation: backend tests `222/222`, frontend tests `332/332`, production build, syntax checks, backfill idempotency และ `git diff --check` ผ่าน; build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-26 | database/backend/frontend/docs | Firing Unit platoon split

- เพิ่ม `แยกหมวดปืน` ใน Unit Detail พร้อม confirmation modal; สร้าง child Firing Unit `มว.1 / มว.2` จริงโดยคง source unit, เลขปืนจริง, MVV และ membership เดิม. Child มีปืนหลัก/ระยะลดเหลื่อมอิสระและเริ่มโดยไม่มี Active FP; source/child ในชุดแยกยังลบไม่ได้.
- Fire Order ของ source/child fix Element 1 เป็น `BATTERY`; Gunline ใช้ command identity รวม Firing Unit, รองรับเลขปืนแบบ sparse และส่ง command/direct alert/persistent alert ของ child ไป Gun User mapping เดิมที่ source ตามเลขปืนจริง.
- เพิ่ม self relation/migration `FiringUnit.parentFiringUnitId + platoonKey`, split API แบบ idempotent/serializable, UI grouping/cue/responsive/day mode และ regression tests. Apply migration กับ local `fdc_db` สำเร็จและยืนยัน schema up to date.
- Validation: Prisma validate/generate ผ่าน, backend tests `227/227`, frontend tests `334/334`, production build และ syntax checks ผ่าน. Build คงคำเตือนเดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-26 | operational test/data | Observer FFE routing to split 473 FDCs

- ทดสอบ Scenario `ทดสอบระบบ` ผ่าน UI ด้วย role จริง: FDO สร้าง FDC และ OBSERVER ส่ง Call For Fire แบบ `FIRE FOR EFFECT`.
- ถอด child unit ออกจาก `ร้อย.ป.473` เดิมโดยคง parent unit ไว้ แล้วสร้าง `TEST-473-1 / ศอย.ทดสอบ 473 มว.1` ผูก `ร้อย.ป.473 มว.1` กับ Owner `fdo`, และ `TEST-473-2 / ศอย.ทดสอบ 473 มว.2` ผูก `ร้อย.ป.473 มว.2` กับ Owner `computer`.
- สร้าง Observer test mapping `agent_observer_1126` ไปยัง Observer `obs2` และส่ง `CFF #58` พิกัด `7960 7570`, ALT `520` ไป `TEST-473-1`; ส่ง `CFF #59` พิกัด `8096 7599`, ALT `350` ไป `TEST-473-2`.
- Verification: success modal ยืนยัน CFF `#58/#59`; database ยืนยันทั้งสองเป็น `PENDING`, `warningOrder=FIRE FOR EFFECT`, สร้างโดย role `OBSERVER`, destination/พิกัด/direct Firing Unit ตรงตามที่กำหนด.

## 2026-11-26 | backend/frontend/docs | Mass Fire single Adjusting Element lifecycle

- เปลี่ยน Mass Fire `ADJUST FIRE` ให้ Element 2 เป็น DDL รวม Gun User assignments ของ LEFT/RIGHT และเลือกได้เพียง 1 กระบอก; backend revalidate exact Unit+FP+gun และ freeze `massFire.adjustingContext` โดย member อีกหน่วยเป็น standby.
- ช่วง Adjust ใช้ READY/HOLD/FIRE, canonical shot, Observer signal และ MissionFireEvent จากปืนที่เลือกเท่านั้น. เมื่อบันทึก `ยิงหาผล` ระบบสร้าง paired rounds และเปลี่ยนเป็นทุกกระบอกของสองหน่วย; repeat หลัง Effect สืบ scope นี้ ขณะที่ legacy group ไม่มี metadata ใหม่คง behavior เดิม.
- Firing Sheet และ ammo projection นับ initial/pre-effect repeat เฉพาะ Unit ที่เลือก แล้วนับ `ต่อปืน × gunCount` แยก LEFT/RIGHT ตั้งแต่ Effect. เพิ่ม regression tests สำหรับ phase transition, canonical shot, participant gating และยอดสะสมแยกหน่วย.

## 2026-11-26 | backend/frontend/data/docs | Initial Fire Order evidence lifecycle

- แก้ race condition ที่ Gunline command ถูกสร้างก่อน Firing Sheet ทำให้ initial `recordRows` ว่างและ HUB แสดง `รอส่งหลักฐานนัดที่ 1` ทั้งที่ Fire Order ออกแล้ว: คำสั่งใหม่ freeze `initialEvidence` จาก exact Mission+Unit+FP+Gun, server-issued timestamp, DF/QE และ rounds-per-gun โดยไม่พึ่ง Firing Sheet.
- ใช้ fail-closed `INITIAL_FIRE_ORDER_EVIDENCE_INCOMPLETE` เพื่อ rollback Fire Order เมื่อข้อมูลบังคับไม่ครบ; Firing Sheet sync เป็น presentation-only และห้าม overwrite immutable DF/QE/shot span. HUB/DUAL refresh Gunline เมื่อ `fireorder:issued`, `firing-sheet:updated` และกลับเข้าแท็บ เพื่อ reconcile state ที่พลาด socket event.
- เพิ่ม deterministic dry-run/`--apply` backfill และซ่อม Gunline commands เดิม 66 รายการรวม AA1055 ทั้ง 6 กระบอก; verification รอบสองเหลือ repairable `0`, unresolved `0`, และ AA1055 shot 1 ผ่าน evidence gate ครบ `6/6` ด้วย DF 263 / QE 319 / 1 นัดต่อกระบอก.
- Validation: backend tests `237/237`, frontend tests `339/339`, production build, syntax checks, backfill idempotency และ targeted `git diff --check` ผ่าน; build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-26 | frontend/docs | HUB right-panel proportions

- ปรับเฉพาะ normal HUB desktop right column จาก `CORRECTION / SAFETY-T / GUNLINE STATUS = 56/34/10` เป็น `50/30/20`; คอลัมน์ขวายังคงกว้าง `30%`, gap `8px`, Gunline minimum `78px` และไม่เปลี่ยน DUAL หรือ stacked tablet/mobile flow.
- Validation: frontend production build และ targeted `git diff --check` ผ่าน; build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

## 2026-11-26 | database/backend/frontend/docs | Fire mission flow integrity hardening

- ยก canonical execution identity เป็น `Mission + Firing Unit + Firing Point` ตลอด setup, Fire Order, Firing Sheet, round, Gun command, evidence dispatch, FIRE และ EOM; normal issue สร้าง relational sheet identity กับ Initial Fire Order evidence ใน transaction เดียว และ legacy context ไม่ครบเป็น read-only/fail-closed.
- รวม authority ที่ Owner FDC และ descendants เท่านั้น รองรับหนึ่ง user ถือหลาย FDC, ตัด WATCH/Destination ออกจากสิทธิ์ และบังคับ DUAL CONTROL ส่ง selected FDC/surface; READY/HOLD/FIRE ใช้ backend guard เดียวกัน.
- Staff Fire Order/evidence/FIRE alert เป็น UNIT-scoped exact Unit+FP และ route UPWARD จาก FDC ของ Unit; group summary คง GROUP ที่ Higher. DUAL route exact context ก่อน delivery station.
- Normal cancel/cleanup แยก exact Unit+FP รวม commands/dispatches/events/alerts; EOM ปกติคง pair lifecycle และ Mass Fire คง group-atomic lifecycle. เพิ่ม read-only integrity report `npm run db:audit-mission-flow -- --scenario=<scenarioId> --strict` เพื่อหา context/sheet/dispatch ค้างโดยไม่แก้ฐานข้อมูลอัตโนมัติ.
- Validation: targeted authority, alert, exact-context and integrity-audit tests, Prisma validation/generation, full backend/frontend tests, production build และ `git diff --check` (บันทึกผลสุดท้ายใน handoff ของ session นี้).

## 2026-11-26 | backend/docs | Active FP transaction and Unit-context repair

- แก้ `PUT /api/firing-units/:id/active-firing-point` ที่ rollback ทั้ง transaction หลังบันทึก Active FP เพราะ operational alert ยัง query `FireStationOwner.scenarioId_userId` ซึ่งถูกยกเลิกเมื่อหนึ่ง FDO ถือหลาย FDC ได้. Active FP alert เปลี่ยนมายึด direct `FiringUnit.fireStationId`; legacy Unit ที่ยังไม่ผูก FDC fallback ไป assignment ของ actor ได้เฉพาะเมื่อมีเพียงหนึ่งสถานีและห้ามเดาเมื่อมีหลาย FDC.
- แก้ Firing Sheet resolver ไม่ให้สร้าง normal context key จาก bare Gunline command แล้วปฏิเสธ Mass Fire member sheet ที่ exact Unit+FP ตรงกัน. คำสั่งใหม่ persist `firingSheetContextKey` จาก issued Fire Order; command เก่า fallback ด้วย relational Unit+FP แบบ exact เท่านั้น.
- ตรวจฐานข้อมูล Scenario จริง: Unit `ร้อย.ป.472` ผูก `ศอย.ร้อย.ป.472`, Active FP `472`, Gun 6 กระบอกครบ; dry transaction สร้าง Active FP alerts ได้ 6 รายการและ rollback โดยไม่เปลี่ยนข้อมูลจริง.
- Validation: targeted alert/Unit-context tests ผ่าน `17/17`, backend full suite ผ่าน `250/250`, syntax check และ targeted `git diff --check` ผ่าน.

## 2026-11-26 | database/runtime | Restore DUAL Firing Sheet reads

- แก้ modal DUAL Firing Sheet ที่ขึ้น `โหลด Firing Sheet ของ DUAL ไม่ได้`: runtime Prisma client ใช้ canonical sheet fields แล้ว แต่ฐานข้อมูลยังไม่ได้ deploy migration ทำให้ `firing_sheets.firing_unit_id` ไม่มีและ GET Firing Sheets ล้มทั้ง request.
- ตรวจ preflight แล้วไม่พบ duplicate exact setup, invalid Unit FK หรือ duplicate inferred Special Correction context จากนั้น deploy `20261126000200_canonical_mission_execution_context` สำเร็จ.
- ตรวจ AA1055 หลัง deploy ได้ NORMAL sheet exact `ร้อย.ป.472 + FP 472`, canonical `contextKey`, cell values 54 ช่อง; Prisma migration status เป็น up to date และ backend health ตอบ `200`.

# 2026-11-26 — Firing Sheet compact dispatch icon column

- คืน action column ท้าย Firing Sheet บน desktop เป็นความกว้างคงที่ `42px` ทั้ง worksheet ปกติและ Mass Fire แทน `minmax(92px, 7vw)` ที่ขยายตาม viewport.
- แสดงสถานะส่งหลักฐานเป็นไอคอน Lucide อย่างเดียวในคอลัมน์ desktop; คงข้อความเต็มไว้ใน tooltip/`aria-label` และคงข้อความเต็มใน mobile action dock.
- เป็นการปรับ presentation เท่านั้น ไม่เปลี่ยน A–U, cell number, dispatch permission, payload หรือ workflow.

# 2026-11-26 — Gunline evidence wait status in header

- HUB/DUAL GUNLINE STATUS ไม่เรียก status API จน exact `Scenario + Mission + Unit + FP` ครบ และไม่แสดง raw validation `scenarioId, missionId, firingUnitId, and firingPointId required` เมื่อ context เปลี่ยนระหว่าง refresh.
- ย้าย evidence READY gate จากข้อความ `รอส่งหลักฐานนัดที่ N ไปหมู่ปืน ก่อนเปิด READY` ใน body เป็นสถานะ single-line `รอรับหลักฐานยิง` ใน header; server-side evidence gate และ READY permission คงเดิม.

# 2026-11-26 — DUAL Mass Fire authority context

- แก้การออก Mass Fire ที่ Unit LEFT/RIGHT อยู่ใต้ Higher FDC ถูกต้องแต่ถูกปฏิเสธด้วย `Firing Unit ไม่อยู่ใน FDC หรือ Lower Level subtree ที่ FDC ผู้สั่งควบคุม`.
- ต้นเหตุคือ backend ตรวจ Unit ผ่าน Higher FDC subtree สำเร็จแล้ว แต่ตรวจซ้ำกับ Destination FDC ของ CFF ซึ่งเป็นคนละ authority context; นำ duplicate guard นี้ออกและคง guard canonical ที่ตรวจ Owner ของ Higher FDC พร้อม Direct FDC ของสมาชิกทั้งสองใน Lower Level subtree.
- เพิ่ม regression test ยืนยัน sibling Lower Units ภายใต้ Higher เดียวกันผ่าน Mass Fire และ Unit นอก subtree ยังถูกปฏิเสธ.

# 2026-11-27 — Higher Mass Fire READY alert routing

- แก้ DUAL center deck ที่ทิ้ง `GUN_GROUP_STATE` ของ Higher FDC เมื่อ LEFT/RIGHT เลือก Lower FDC: group/multi-unit alert ที่ pending API authorize ให้ผู้ใช้แล้ว match ด้วย Scenario และเข้า center deck เสมอ โดยไม่ใช้ side FDC selection เป็น visibility gate.
- Unit-level READY/HOLD card ยังคง route ไป exact `Unit + FP` ของแต่ละ side และ backend hierarchy authorization/acknowledgement ไม่เปลี่ยน.
- เพิ่ม regression test สำหรับ Higher owner ที่รับ Group READY ขณะ DUAL ทั้งสองฝั่งเลือก Lower FDC.
- ขยาย DUAL per-user persistence ให้เก็บ CFF/TGT ที่เลือก, list tab, charge, MIRROR/CONTROL และ focused side ร่วมกับ Unit/FDC/FP เพื่อให้ alert open/ACK หรือ component remount ไม่พากลับค่าเริ่มต้น.
- Validation: frontend tests ผ่าน `352/352`, production build และ `git diff --check` ผ่าน; build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

# 2026-11-27 — Exact Lower staff alerts and DUAL workspace routing

- เปลี่ยน staff `FIRE_ORDER_ISSUED` และ `EVIDENCE_DISPATCHED` ให้ใช้ Direct FDC ของ exact Unit เป็น action station และ `deliveryPolicy=EXACT`; ไม่สร้าง delivery ให้ Higher, sibling หรือ Lower กิ่งอื่น. Higher FDO ยังเปิด/ACK exact Lower ได้เฉพาะ DUAL panel ที่เลือก Lower นั้นผ่าน proxy เดิม.
- Pending alert เดิมที่ไม่มี routing ใหม่หรือเคยบันทึก `UPWARD` ถูก resolve จาก current direct `FiringUnit.fireStationId` เป็น EXACT โดยไม่ต้อง migration/backfill และ acknowledgement route ใช้ station เดียวกับ pending queue.
- ยืนยัน DUAL route `scope=UNIT` จาก Unit+FP ใน selected workspace state เหมือนกันทั้ง MIRROR และ CONTROL; alert open/ACK ไม่ reset selection และไม่เพิ่ม fallback ข้าม panel.
- Validation: backend full tests `253/253`, frontend full tests `353/353`, syntax checks และ `git diff --check` ผ่าน.

# 2026-11-27 — DUAL Higher WATCH alert recovery

- ตรวจเหตุการณ์จริง AA1050 พบ Observer EOM ถูก commit และสร้าง `ObserverMissionAlert.END_OF_MISSION` เวลา 10:09 น. พร้อม Destination FDC `ร้อย.ป.472`; alert ยัง pending และไม่มี acknowledgement แต่ Higher FDO บน DUAL ไม่เห็นเพราะ frontend route CFF/Observer ด้วย Destination FDC side อย่างเดียว.
- เปลี่ยน DUAL ให้ personal `WATCH` ของสถานีผู้ล็อกอินขึ้น center deck แม้ LEFT/RIGHT ไม่ได้เปิด Destination FDC. ACTION ของ Destination และ proxy ที่เลือกยังคงอยู่ side panel; ระหว่าง personal card pending ให้ suppress source เดียวกันใน side และหลัง ACK จึงเผย proxy card ที่ยัง pending.
- คง Destination FDC เป็น routing identity เดิมโดยไม่ infer จาก Unit/FP, ไม่สร้าง alert ซ้ำ และ pending/socket recovery ใช้ stable alert identity เดิม.
- Validation: targeted alert routing tests `30/30`, frontend full tests `357/357`, production build และ `git diff --check` ผ่าน; build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

# 2026-11-27 — Exact Unit + FP worksheet identity and DUAL hydration

- ยืนยัน canonical execution identity ว่า `Mission/Target + Firing Unit + Firing Point` คือหนึ่ง record: เป้าหมาย AA1050 เดียวกันของ `ร้อย.ป.473 มว.2` ที่ FP 473 กับ FP 472 เป็นคนละ setup, Fire Order, Firing Sheet, round, dispatch, ammo, FIRE และ EOM โดยห้าม merge/fallback ข้ามกัน.
- แก้ DUAL Firing Sheet ที่ canonical exact-context sheet ถูกสร้างเป็น placeholder `cellValues={}` แล้วเปิดเป็นแผ่นว่าง: CONTROL side background-hydrate sheet จาก issued Fire Order และ rounds ของ Unit+FP นั้น; MIRROR ยัง read-only และ UI ใช้ live exact projection ระหว่างรอ persistence โดยไม่ยืมแผ่น legacy ของ context อื่น.
- Scope MissionRound ของ DUAL computation/sheet ตาม exact Unit+FP ก่อนคำนวณ และไม่ส่ง Fire Order ที่ถูก mutate กลับไปทับ immutable canonical sheet ตอน sync.
- เพิ่ม regression test สำหรับ target เดียว/Unit เดียวแต่ FP ต่างกัน; frontend tests ผ่าน `354/354`, production build ผ่าน และคง warning เดิมเรื่อง Browserslist data กับ bundle chunk size.

# 2026-11-27 — Observer alert follows canonical execution FDC

- แก้กฎเดิมที่ route Observer mission-operation alert ด้วย Destination FDC ตอนรับ CFF เสมอ: CFF ที่ยังไม่มี execution context ยังคงใช้ Destination FDC แต่ correction/repeat/FFE/evidence/no-fire/EOM หลังมี canonical `Mission + Firing Unit + Firing Point` ต้อง snapshot context ที่ mutation ตรวจสอบจริงและ route ไป Direct FDC ของ Unit นั้น.
- DUAL แสดง CFF/Observer ACTION, proxy และ personal WATCH เฉพาะ LEFT/RIGHT panel ของ canonical action Fire Station ทั้ง MIRROR/CONTROL; ยกเลิกการย้าย WATCH ไป center และไม่ fallback/duplicate ข้าม panel. Center คงไว้เฉพาะ canonical group/global alert เช่น Mass Fire group summary.
- บันทึกกฎบังคับไว้ต้น `alert.md` และ wiki mirror ให้ต้องทบทวนทุกครั้งที่ทำ Alert: ภารกิจเดียวส่งให้หน่วย/พื้นที่ใดดำเนินการก็ได้, ห้ามยึด Destination FDC แรกเมื่อ execution context มีอยู่ และห้ามใช้ current selector ที่ไม่ได้ persist มาเดา routing.
- ตรวจ AA1050 พบ execution setup ล่าสุดเป็น `ร้อย.ป.473 มว.2 + FP 473` ซึ่ง Direct FDC คือ `TEST-473-2 / ศอย.ทดสอบ 473 มว.2`; ซ่อม Observer EOM ที่สร้างวันที่ 2026-11-27 จำนวน 3 รายการจาก 472 ไป TEST-473-2 โดยคง acknowledgement/audit เดิม. Pending API ยืนยันทั้ง 3 รายการกลับเป็น ACTION ของ TEST-473-2 พร้อม exact execution context.
- Validation: backend full tests `255/255`, frontend full tests `355/355`, frontend production build และ targeted pending-query verification ผ่าน; build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

# 2026-11-27 — DUAL full-page alert for direct FDC owner ACTION

- ตรวจ CFF 62 จากเหตุการณ์จริงเวลา 13:34:33 น.: mission `PENDING`, ยังไม่มี Target/Fire Order/Setup, Destination snapshot และ relational station ตรง `ศอย.พัน`, ไม่มี user/station acknowledgement. Pending backend ของ Owner ศอย.พัน คืน direct `ACTION` ที่ ศอย.พัน พร้อม WATCH/proxy ของ 472/473 ครบ จึงยืนยันว่า payload, persistence และ recipient routing ไม่ได้หาย.
- ต้นเหตุอยู่ที่ DUAL frontend จับ CFF/Observer ด้วย `destinationFireStationId` เทียบ LEFT/RIGHT เท่านั้น; หน้าขณะเกิดเหตุเปิด 472/473 จึงไม่มี bucket สำหรับ direct ACTION ของ ศอย.พันและทิ้ง card แม้ผู้ใช้ `นอย.พัน` เป็น Owner โดยตรง.
- เพิ่มกฎและ implementation ว่า CFF/Observer delivery แบบ `ACTION`, ไม่ใช่ proxy และ `deliveryFireStationId` ตรง canonical action station คือ direct owner ACTION: ต้อง portal เป็น global full-page blocking Command Alert เหนือ DUAL ทั้งหมด ไม่ใช้ LEFT/RIGHT selector เป็น visibility gate. WATCH/proxy ไม่ถูกยกทั้งหน้าและยังใช้ panel ของ canonical action context; full-page card suppress source เดียวกันใน side จน ACK.
- หลัง frontend โหลด logic ใหม่ CFF 62 ถูก `นอย.พัน` รับทราบใน delivery `ACTION` ของ `ศอย.พัน` เวลา 13:40:46 น.; station acknowledgement ชี้ทั้ง delivery/actor station ไป ศอย.พัน และรายการถูกถอนจาก pending queue ตามปกติ. WATCH ของ 472 ยังคง acknowledgement แยกตามสถานี.
- Surface ใช้ global focus trap, body scroll lock, alertdialog semantics, optimistic ACK 150 ms และ interaction blocking เดิม จึงไม่ reset Unit/FDC/FP/CFF/TGT หรือ MIRROR/CONTROL state. บันทึกกฎไว้ใน `alert.md`, wiki mirror, Fire Mission Processing และ Responsive Web Rule.
- Validation: targeted CFF/DUAL routing tests `20/20`, frontend full tests `366/366`, production build และ `git diff --check` ผ่าน; build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

# 2026-11-27 — Observer multi-execution Target history

- คง Observer CFF list หนึ่งแถวต่อ Target/CFF และเพิ่ม execution history ตาม canonical `Mission + Firing Unit + Firing Point`; Target ที่มีหลายชุดเปิด modal เลือกประวัติก่อน แล้วเปิด Record ของ exact pair ที่เลือกทันทีโดยไม่รวม rounds/FIRE gate ข้าม Unit หรือ FP.
- กำหนดเลขชุดแบบคงที่จากเวลาเริ่มยิงเป็น `#1`, `#2`, ... และใช้เลขเดียวกันใน CFF list (`#1–#N`), history modal, Target summary และหัว Record; modal แสดง ศอย. ควบคุม, หน่วยยิง, FP, FIRE แรก/ล่าสุด, ช่วงนัดและสถานะ. Legacy context ที่ Unit/FP ไม่ครบเปิดดูได้แบบ read-only.
- Observer scenario payload ส่ง execution summary เท่านั้น; `GET /api/missions/:id?includeExecutions=true` โหลดรายละเอียดทุกชุดเมื่อเปิด modal และยังตัด Fire Order/computation/setup ภายในออกจาก public projection.
- Validation: AA1054 read-only projection แยกได้ 3 ชุดพร้อม Direct FDC/Unit/FP และ stable `#1–#3`; backend Observer tests `6/6`, frontend tests `360/360`, frontend production build และ syntax checks ผ่าน. Backend full suite มี pre-existing failure 1 รายการใน `gunlineCommandOwnership.test.js` เรื่อง command key `:legacy:` ซึ่งอยู่นอก change นี้.

# 2026-11-27 — Observer exact # Record writes

- บังคับผลตรวจ ผลแก้ Record Evidence และ EOM จาก Observer ส่ง `firingUnitId + firingPointId` ของ `#N` ที่เลือกทุก request เพื่อไม่ให้ backend ต้องเดาเมื่อ Target เดียวมีหลาย execution รอผลพร้อมกัน; การบันทึกใน `#1` จึงไม่อ่านหรือเขียนสถานะของ `#3`.
- ปรับ presentation ของ execution number เป็นข้อความสีตัดไม่มีกรอบ, Sidebar แสดงเพียง `#N ครั้ง` และตัด `OWN` เพราะรายการถูกกรองตาม mapped Observer อยู่แล้ว.
- Validation: backend Observer tests ผ่าน `7/7`, frontend execution-history tests ผ่าน `4/4`, frontend production build และ targeted `git diff --check` ผ่าน; build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

# 2026-11-27 — Fire Order execution `#N` across Gunline and Firing Sheet

- เพิ่ม persisted `FireOrderExecution` ใต้ exact `Mission/Target + Firing Unit + Firing Point`; initial issue เป็น `#1` และ Normal Fire Order ออก `#N+1` ได้หลัง execution ก่อนหน้าจบภารกิจแล้ว โดย Mass Fire คง group lifecycle เดิม.
- ผูก Firing Sheet, MissionRound, GunlineCommand, evidence, READY/HOLD/FIRE, ammo, operational alert และ EOM ด้วย `executionId` เพื่อไม่ merge ประวัติเมื่อ Target/Unit/FP ซ้ำกัน.
- Gunline sidebar และหัว Gunline แสดง `Target #N` จาก command record จริง; Firing Sheet มี header selector ของ exact Unit+FP และเปลี่ยน sheet/round/evidence context จริง. `#N` ใช้ plain contrast text ไม่มี badge/กรอบ และ DUAL MIRROR ไม่แสดง reissue action.
- เพิ่ม migration/backfill สำหรับ execution `#1`, execution-aware alert reconciliation และ regression tests ของ Firing Sheet tabs. Validation: backend tests `262/262`, frontend tests `363/363`, frontend production build, Prisma validate และ `git diff --check` ผ่าน.
- แก้ runtime `โหลด Scenario ไม่ได้ / Internal server error`: local database ยังไม่ได้ apply migration `20261127000200_fire_order_executions` และ process port 3001 ยังค้าง Prisma Client ก่อน generate. `/api/scenarios/:id` จึงผ่านแต่ `/api/missions/scenario/:id` ของ staff ตอบ 500. ใช้ `prisma migrate deploy`, regenerate client และ restart backend process หลัก; ตรวจ Scenario+Mission payload ครบ 4 Scenario และยิงซ้ำ 346 requests จาก active users 48 บัญชีทุก role โดยไม่เหลือ HTTP 5xx. `prisma migrate status` ยืนยัน schema up to date.

# 2026-11-27 — HUB Gunline one-row roster

- แก้ HUB `GUNLINE STATUS` ที่ล็อก grid ไว้ 4 คอลัมน์จนหน่วย 6 ปืนถูกตัดเป็น `4 + 2`; เปลี่ยนเป็น dynamic horizontal columns ตามจำนวนปืนจริงเหมือน DUAL (`N guns = N columns`) โดยไม่ wrap.
- แต่ละช่องคงความกว้างขั้นต่ำ 44px และเมื่อพื้นที่ไม่พอให้ overflow ภายใน Gunline เท่านั้น ไม่สร้าง page-level horizontal scroll.

# 2026-11-27 — Unit + FP + CFF pre-issue Special Correction flow

- กำหนด canonical pre-issue ordering ใหม่เป็น `Unit + FP + CFF`: Unit/FP เป็นบริบทปฏิบัติการหลักและ CFF/mission เป็นเป้าหมายที่ผูกภายหลัง; ห้ามอ่านหรือเรียกกลับเป็น `CFF + Unit + FP` และห้ามเดา Unit จาก CFF.
- Special Correction Compute/save batch/Apply ได้ก่อนมี Fire Mission Processing setup หรือ Fire Order โดยตรวจ Unit+FP ว่าอยู่ Scenario เดียวกับ CFF และตรวจ FDC authority ตามเดิม; ผล persist exact `Unit + FP + CFF` โดยไม่สร้าง setup แฝง.
- ถ้ามี setup อยู่แล้ว Apply จะ mirror metadata เข้า setup; ถ้ายังไม่มีให้เก็บ application แยกไว้ และขั้นออก Fire Order ค่อยสร้าง/update setup พร้อม freeze applied per-gun Fire Data เป็น issued snapshot.
- แก้ GET Special Correction ที่เผลอ spread `executionId` ของ MissionRound เข้า Prisma query ของ batch จน API ตอบ 500 และ frontend แสดง `NEED COMPUTE` แม้ Save สำเร็จ; list query ใช้เฉพาะ canonical Unit+FP+CFF แล้ว.
- ยกเลิก auto-delete candidate, worksheet และ correction evidence ของ Special Correction โหมดอื่นระหว่าง Compute/Save; Converged, Linear Target และ Special Sheaf อยู่ร่วมกันได้จนผู้ใช้เลือก Apply หรือสั่ง cleanup แบบ explicit.
- Validation: live HUB `CFF#63 + ร้อย.ป.472 + FP 472` แสดง RG/DF/QE และเปิด Fire Data ครบ 6 ปืนทันทีหลัง Compute, Apply สำเร็จและ Primary แสดงค่ารายปืน; DB ยืนยัน application 6 ปืนและ `MissionFiringPointSetup=0`. Backend full suite ผ่าน `267/267`, frontend full suite ผ่าน `372/372` และ production build ผ่าน; build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

# 2026-11-28 — macOS Frontend/Backend launcher

- เพิ่ม root launcher `Start FDC.command` สำหรับดับเบิลคลิกบน macOS: Backend ใช้ `npm run dev`, Frontend ใช้ `npm run dev -- --host`, และ Terminal ค้างเพื่อดู log.
- เพิ่ม PATH สำหรับ local/Homebrew Node, ตรวจ port `3001/4702` ซ้ำก่อนรัน, และปิด process tree ทั้งสองฝั่งด้วย `Ctrl+C` โดยไม่ฆ่า process ที่ launcher ไม่ได้สร้าง.
- Validation: executable bit และ `zsh -n` ผ่าน; port-conflict guard ตรวจพบ Backend/Frontend ที่ผู้ใช้เปิดอยู่เดิมและหยุดอย่างปลอดภัยโดยไม่แตะ process เหล่านั้น.

# 2026-11-28 — DUAL paired Special Correction mass-fire flow

- เพิ่ม shared Special Correction state ใน DUAL: LEFT/RIGHT ต้องเลือก CFF เดียวกัน, CFF LIST highlight รายการที่อีกฝั่งต้อง match, และ toggle ของ Primary ทั้งสองฝั่ง On/Off พร้อมกัน.
- เปลี่ยน center Chart เป็น M17 paired workspace เมื่อเปิดโหมด: ใช้ gun roster จริงแบบ dynamic `N + M`, เรียง plot side จาก FP cross-track เมื่อหันหน้าเข้าหา target, overlay formation บน pivot เดียว, แสดง AOL/GTL rails ของทั้งสอง Unit และเลือก rail ที่เป็นแกนตั้งได้.
- Shared mode/geometry ใช้ร่วมกัน แต่ correction source, CHG, Registration, Met และ SUB TEMP แยกต่อ Unit; Linear Target แจก aimpoints ต่อเนื่องตลอด formation รวมก่อน split กลับราย Unit.
- เพิ่ม backend paired batch/application API และ migration `dual_pair_id + dual_workspace_side`; Compute สร้าง batches/Firing Sheets ทั้งสอง Unit ใน transaction เดียว, Apply upsert applications ทั้งคู่ atomically และไม่สร้าง MissionFiringPointSetup แฝง.
- Mass Fire Order freeze per-unit firing data พร้อม pair ID, lock Basis/Distribution จาก applied Special Correction และ backend ปฏิเสธ pair ที่ขาด, ไม่ตรงกัน หรือ application ปัจจุบันไม่ตรง snapshot.
- แก้ paired workspace grid ให้ Converged ใช้ 4 แถวและ Linear/Special Sheaf ใช้ 5 แถวตาม input จริง จึงไม่เหลือแถวว่างหรือยืดปุ่ม Compute; ตรวจบน Chrome ที่ 1920×1080 แล้วเห็น toggle ON พร้อมกัน, paired M17, AOL/GTL, PLOT LEFT/RIGHT และ Compute/Apply ตามลำดับงาน.
- Apply migration `20261128000100_dual_special_correction_pairs` กับ local PostgreSQL แล้ว; `prisma migrate status` ยืนยัน database schema up to date.
- Validation: Prisma schema validate/generate และ backend full suite ผ่าน `270/270`; frontend full suiteผ่าน `376/376`, production build และ `git diff --check` ผ่าน. Build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

# 2026-11-28 — DUAL M17 center expansion

- ถอดปุ่ม/ข้อความ `PLOT LEFT / PLOT RIGHT` และ paired source/result panels ของสอง Unit ออกจาก center surface; hidden per-Unit workflow ยัง compute คู่ผ่าน ref เดิม.
- เปลี่ยน center grid ให้ M17 ใช้ `minmax(0, 1fr)` เต็มพื้นที่ระหว่าง mode/rail controls กับ atomic footer, ยกเลิก SVG width cap `520px`; คง `Compute All Guns / Apply Both Units` ด้านล่าง.
- Rail ของสอง Unit ยังเลือกเป็นแกนอ้างอิงได้จากเส้น railภายใน M17 โดยตรง. ตรวจ Chrome desktop แล้ว M17 ขยายเต็มแผงกลางและไม่มี paired panels เหลือ.
- Validation: frontend tests `376/376`, production build และ `git diff --check` ผ่าน; build คง warningเดิมเรื่อง Browserslist data และ bundle chunk size.

# 2026-11-28 — DUAL GTL plotting interaction

- แก้ DUAL rail `GTL` ที่เดิมเปลี่ยนเฉพาะแกนของ M17 แต่ hidden projection ของ LEFT/RIGHT ยังใช้ AOL ทำให้ `Converged` ไม่มีเส้นเข้าศูนย์กลางและ `Special Sheaf` ไม่มี burst ให้ลาก.
- ส่ง shared GTL state เข้า Special Correction engine ของทั้งสอง Unit, ให้ Converged แสดง gun-to-center links ครบทั้ง formation และให้ Special Sheaf สร้าง draggable burst ครบทุกปืน.
- การลาก burst แปลงพิกัดจาก active shared GTL frame กลับเป็น GTL ของ Unit เจ้าของปืนก่อนเก็บค่า จึงรองรับ LEFT/RIGHT ที่มี GTL คนละมุมโดยไม่กระโดดผิดทิศ.
- ป้องกัน paired batch/hidden per-Unit batch ที่โหลดช้ากว่าเขียนทับ mode และ target inputs ที่ผู้ใช้เพิ่งเลือกบน DUAL.
- Validation: frontend full suite ผ่าน `378/378`, production build ผ่าน และตรวจ Chrome desktop แล้ว `Converged + GTL` รวมเส้นทั้ง 12 ปืนเข้าจุดกลางเดียว ส่วน `Special Sheaf + GTL` แสดง burst และลาก R3 ออกจากจุดกลางได้; build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

# 2026-11-29 — CFF#63 DUAL Linear Target GTL proof

- ตรวจพิกัด CFF#63 ปัจจุบัน: FP 472 `8308 7154`, target `7923 7477`, จึงได้ GTL `5511`; Chart Deflection ของฐานคือ `4400 + (5700 - 5511) = 4589` ตาม Ch.6.
- จำลอง DUAL Linear Target แบบ read-only ด้วย Target Attitude `0000`, Length `150m`, Lethal Radius `30m`, NO CORR, ร้อย.ป.472 CHG 6 และ ร้อย.ป.473 CHG 7 ครบ 12 ปืน. การสลับ plotting rail ระหว่าง L GTL `5511` กับ R GTL `5072` เปลี่ยนเฉพาะองค์ประกอบ range/lateral ที่วาดบน M17; พิกัด Gun/Aimpoint และผล POL รายปืนไม่เปลี่ยน จึงได้ CHT RG, DIR, DEFL, ELEV, SITE และ QE เท่ากันทั้งสอง rail ทุกปืน.
- เพิ่มหลักฐาน interactive `TC/wiki/qa/cff63-linear-gtl-proof.html` เพื่อสลับ rail/ปืนและเทียบ fire data. พบความขัดกันใน wiki: M17 summary เดิมระบุ Linear Target ใช้ azimuth เดียวกันทุกปืน แต่ Ch.12/Ch.18 implementation contract คำนวณ `POL(gunPosition, aimpoint)` รายปืน; ระบบปัจจุบันใช้แนวทางรายปืนของ Ch.12/Ch.18.
- พบ gap ที่ยังไม่ได้แก้: Ch.18 ระบุว่า Target Attitude ว่างต้อง fallback ไป GTL แต่ `Number('')` ใน implementation ทำให้ค่าว่างถูกตีเป็น `0000`; การทดลองครั้งนี้จึงล็อกสมมติฐาน Target Attitude `0000` โดยชัดแจ้ง และผู้ใช้ควรกรอกค่าจริงก่อน Compute.

# 2026-11-29 — Observer Mass Fire alert ownership

- ตรวจ AA1059/CFF#63: CFF เดิมส่งถึง ศอย.ร้อย.ป.472 แต่ issued Mass Fire persist `higherFireStationId` เป็น ศอย.พัน.ป.47; Observer REPEAT FIRE กลับถูกสร้างเป็น ACTION ที่ 472 เพราะ resolver ให้ Direct FDC ของ execution member ชนะ Higher FDC.
- ปรับ Observer operational alert ของ exact Mass Fire context ให้ persisted Higher FDC เป็น ACTION และใช้ hierarchy delivery ส่ง WATCH ไป Lower; Destination FDC เดิมและ adjusting/member Unit ไม่เปลี่ยนผู้ควบคุมภารกิจ.
- DUAL direct owner ACTION ยังคง full-page blocking; WATCH ใช้ panel ของ delivery station เมื่อเปิดอยู่และ fallback ไป action context เมื่อจำเป็น จึงให้ Lower รับทราบใน panel ของตนโดยไม่ย้าย ACTION ของกองพันลง side.
- ซ่อม alert REPEAT FIRE ของ AA1059 ใบเดิมแบบ scoped: เปลี่ยน action station จาก 472 เป็น ศอย.พัน, เปลี่ยน acknowledgement mode เดิมของ ศอย.พัน/472 เป็น ACTION/WATCH ตามลำดับ และคง 473 เป็น WATCH pending จนสถานีนั้นรับทราบ.
- Validation: backend full suite ผ่าน, frontend full suite `386/386`, production build, targeted Observer/DUAL tests และ syntax check ผ่าน; build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

# 2026-11-29 — FDC FIRE acknowledgement-only delivery

- แก้ FIRE เดียวกันที่ FDO เห็นทั้ง `เฝ้าฟัง/รับทราบ` และ `ปฏิบัติ/รับปฏิบัติ` เพราะบัญชีเดียวได้รับทั้ง Higher owner delivery และ DUAL requested-Lower proxy.
- กำหนด Staff `GUN_FIRE_PROGRESS` และ FDC-facing `mission:fire-alert` เป็น acknowledgement-only `WATCH`: route ด้วย Direct FDC ของ exact Firing Unit, deduplicate หนึ่ง delivery ต่อบัญชีต่อ exact event และไม่สร้าง Lower ACTION proxy.
- ตัด fallback ไป Destination FDC ตอนรับ CFF ออกจาก FIRE ที่มี execution context; Unit ที่ไม่มี Direct FDC แสดง `UNASSIGNED FDC` แทนการเดากิ่งเดิม.
- Persistent FIRE ใช้ personal acknowledgement เพื่อให้การกดรับทราบปิด card ของบัญชีนั้นเพียงครั้งเดียว; card ยังคงแยกตาม `Mission + Unit + FP + Shot + Phase`. Alert/interaction ของ Gun User และ mapped Gun/XO/Observer recipient เดิมไม่เปลี่ยน.
- Validation: targeted backend alert tests ผ่าน `32/32`, backend full suite ผ่าน `280/280` และ frontend alert-routing tests ผ่าน `23/23` โดยไม่มี failure.
# 2026-11-29 — Cell 110 compact observer message

- ปรับ `หน่วยที่จะยิง` ให้เป็น DDL จริงทั้ง Normal/Mass Fire; Normal ใช้นามหน่วยแบบย่อ ส่วน Mass Fire ใช้ `massFireUnitName` ของ Higher FDC โดยไม่เปลี่ยน exact member Unit+FP routing.
- หลังส่ง แทนที่ `ส่งแล้ว` ด้วย summary เช่น `พัน.ป.47 ① AA1059`; หน้า Observer แสดงเฉพาะหัวข้อและ summary สองบรรทัด ไม่มีกรอบ.
- รองรับ message เก่าด้วย fallback จาก issued Fire Order `unitToFireName`; frontend `389/389`, backend `280/280`, targeted projection `10/10`, production build และ `git diff --check` ผ่าน.

# 2026-11-30 — ADMIN clear all Scenario targets

- เพิ่มปุ่ม `เคลียเป้าหมาย` ข้าง `+CFF` สำหรับ ADMIN ใน HUB/DUAL CONTROL พร้อม confirmation แบบพิมพ์ชื่อ Scenario, responsive fullscreen/safe-area บน mobile และ destructive red semantics; MIRROR/role อื่นไม่เห็น action.
- เพิ่ม atomic endpoint `POST /scenarios/:id/targets/clear`: ลบ CFF/TGT/manual target และ mission-owned execution artifacts ทั้งหมด, reset CFF/Target counters, sanitize เฉพาะ target selection ใน FDO workspace และเขียน Audit Log พร้อม counts/warnings.
- คง Unit/FP/Observer/FDC/hierarchy, MET ต้นทาง, Safety, Audit/Entity history และ Precision Registration. ก่อนลบ source mission ระบบ freeze exact correction/computation/Firing Sheet/Unit+FP/execution/round/dispatch/FIRE provenance ลง `RegistrationCorrection.sourceSnapshot` แล้ว detach nullable source FK.
- Derived Met ลบเฉพาะ record ที่มี explicit mission owner; shared/raw/ownership ไม่ชัดคงไว้. หลัง commit emit `targets:cleared`, `chart:update`, `met:record:deleted` และ empty `gunline:commands:updated` เพื่อให้ทุก client ล้าง stale target state โดยไม่ reset Unit/FP/FDC/panel state.
- เพิ่ม pure cleanup tests สำหรับ workspace preservation, Met ownership และ Registration source snapshot; อัปเดต refresh policy test และ standing rules/mirrors ที่เกี่ยวข้อง.

# 2026-11-30 — FDC Owner alert start time

- ใช้ `FireStationOwner.createdAt` เป็น ownership epoch: Owner ที่เพิ่มใหม่ไม่รับ CFF, Observer event หรือ operational alert ที่เกิดก่อน assignment ทั้ง realtime, pending recovery, HUB, DUAL และ ACK authorization.
- การถอดแล้วเพิ่ม Owner กลับสร้าง assignment ใหม่และเริ่มรับเฉพาะ event หลัง epoch ใหม่; requested Lower/proxy และ owner-refresh ห้ามดึงกิจกรรมเก่ากลับมา.
- ป้องกัน compatibility `matchedUserId` ข้าม epoch โดยใช้ legacy matched station เฉพาะสถานีที่ไม่มี canonical `FireStationOwner` เท่านั้น. ADMIN/COMMANDER global delivery และ event หลัง assignment คงเดิม.
- Validation: targeted alert tests ผ่าน `47/47`; backend full suite ผ่าน `287/287`, syntax checks และ `git diff --check` ผ่าน.

# 2026-11-30 — Platoon Firing Unit + FDC split

- ขยาย `UNIT DETAIL > Firing Unit > แยกหมวดปืน` ให้ ADMIN/Higher FDO เลือก approved FDO/COMPUTER แยกต่อ `มว.1` และ `มว.2`; backend สร้าง/ซ่อม child Firing Unit, dedicated Lower FDC, Owner, hierarchy edge และ Higher `massFireUnitName` ใน serializable transaction เดียว.
- คง source Unit/FDC เป็น Higher สำหรับยิงภาพรวม และ lock การลบ/ถอด Unit/reparent FDC ของชุดแยกหมวด. Endpoint เรียกซ้ำได้, ซ่อม legacy null/source assignment ได้ และ fail-closed เมื่อ child อยู่ต่าง Scenario/Higher หรือแชร์ FDC กับหน่วยอื่น.
- Alert ใช้ exact child `fireStationId`: Owner ที่อยู่เฉพาะ มว.1 ไม่รับ socket/pending/reconnect/ACK ของ มว.2; Higher ยังรับ WATCH และบัญชีที่ตั้งไว้ทั้งสองสถานีรับสองชุดแบบ station-scoped. Owner ใหม่เริ่มรับเฉพาะ event หลัง assignment epoch.
- เพิ่ม backfill dry-run/`--apply` และ apply กับ local data: 472/473 ได้ child FDC ครบ 4 สถานี, clone Owner จาก source, เชื่อม Higher เดิม และ verification เหลือ `changed=0 / complete=2 / conflicts=0` โดยไม่แก้ประวัติ CFF, Fire Order, Firing Sheet หรือ Alert.
- Modal ใช้ single responsive surface สองคอลัมน์บน desktop/หนึ่งคอลัมน์บน mobile, owner multi-select แยกหมวด, touch target 44px, loading/error text และ Day/Night parity.
- Validation: backend full suite `290/290`, frontend full suite `393/393`, targeted alert/platoon/hierarchy tests, production build, Prisma validate, backfill verification และ `git diff --check` ผ่าน. Build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

# 2026-11-30 — FDO Owner management without sole-self restriction

- ถอดกฎที่บังคับ FDO ให้แก้ Owner ได้เฉพาะสถานีที่ตนเป็น direct Owner และบังคับผลลัพธ์ให้เหลือตนเองเพียงบัญชีเดียว; FDO ที่มี authority จากสถานีนั้นหรือ Higher ancestor เพิ่ม/ถอด approved FDO/COMPUTER ใน Lower subtree ได้ตามปกติ.
- คง hierarchy guard เดิม: sibling/out-of-subtree ยังถูกปฏิเสธ, optimistic owner conflict check ยังป้องกันการเขียนทับพร้อมกัน และ Owner set ว่างยังแสดง `UNASSIGNED` ตาม canonical behavior.
- หน้า UNIT DETAIL แสดง approved FDO/COMPUTER เป็น candidate แม้บัญชีนั้นเป็น Owner ของ FDC อื่นอยู่แล้ว เพื่อรองรับ many-to-many จริง; การถอด/เพิ่ม Owner ยัง refresh alert eligibility และ ownership epoch ตามเดิม.
- Validation: owner/authority targeted tests `12/12`, backend full suite `393/393`, frontend full suite `393/393`, production build และ `git diff --check` ผ่าน; source scan ไม่เหลือ sole-self/direct-owner error code หรือข้อความเดิม.

# 2026-11-30 — FDC TREE parent-scoped platoon branches

- เปลี่ยน graph layout จากการเรียง node แยกทีละ depth เป็น subtree layout: คำนวณพื้นที่ของ descendant ต่อกิ่งและวาง Higher FDC กึ่งกลางเหนือ Lower ของตน ทำให้ `472 มว.1/มว.2` อยู่ใต้ 472 และ `473 มว.1/มว.2` อยู่ใต้ 473 โดย connector ไม่รวม/cross กับ sibling branch.
- ตัด type label `FDC STATION` ออกจาก graph node และ detail summary; คง station identity, Firing Unit summary, Owner footer, accessible FDC name, GRAPH/OUTLINE, zoom/FIT และ Day/Night semantics เดิม.
- เพิ่ม regression test สำหรับ split-platoon tree เพื่อยืนยันการจัดกลุ่ม, parent centering และ exact parent-child edges.
- ใช้ `ui-ux-pro-max` ตรวจ hierarchy, overflow และ focus โดยคง Chakra Petch กับ semantic tokens ของระบบเดิม. Validation: frontend full suite `394/394`, production build, `git diff --check` และ Chrome visual verification ผ่าน; 472/473 แต่ละกิ่งแสดง Lower FDC ของตนเองโดยไม่มีเส้นไขว้และไม่เหลือข้อความ `FDC STATION`. Build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

# 2026-11-30 — DUAL FDC branch-scoped selector

- กรอง `SELECT FDC` ของ DUAL ตาม operational authority: ADMIN เห็นทุกสถานี ส่วน FDO เห็นเฉพาะ FDC ที่ตนเป็น Ownerและ Lower subtree ของแต่ละ owned root; Higher ancestor และ sibling branch ไม่อยู่ในรายการ.
- ใช้ authority scope เดียวกันกับ restore/realtime validation, MIRROR owner, station callbacks และ Entity activation. Persisted context ที่อ้างสถานีต่างกิ่งถูกล้างทั้ง Unit, FP, mission/target, charge และกลับ CONTROL ก่อนใช้งาน.
- คง Scenario payload, UNIT DETAIL/TREE และ backend authority guard เดิม; Unit selector ยังดึง direct + Lower subtree จาก FDC ที่เลือก.
- ใช้ `ui-ux-pro-max` ตรวจ selector state, accessibility และ responsive preservation โดยคง layout/Chakra Petch เดิม. Validation: frontend full suite `396/396`, targeted backend authority `15/15`, production build, live Chrome empty-authority state, actual-database projection ของ `btryfdc` (`472`, `472 มว.1`, `472 มว.2` เท่านั้น) และ `git diff --check` ผ่าน. Build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

# 2026-11-30 — Branch-scoped Alert, FIRE modal, and evidence attention

- เพิ่ม delivery policy `BRANCH_UPWARD`: CFF/Observer/READY/HOLD/FIRE ส่งเฉพาะ action FDC, Higher ancestors และ explicit Lower branch ของ exact event; Higher ห้าม broadcast ลงกิ่งอื่น. Observer Mass Fire คง Higher เป็น ACTION และ exact Lower ที่ทำให้เกิด event เป็น WATCH; sibling ไม่ได้รับ.
- DUAL placement ไม่ใช้ `focusedSide` อีกต่อไปและจับคู่ตาม exact Unit+FP → Unit → delivery FDC → action FDC. ถ้า LEFT/RIGHT เลือก exact context เดียวกันจะแสดง card ทั้งสอง panel และ acknowledgement เดียวปิดร่วมกัน; direct owner ACTION และ group centerยังคง semantics เดิม.
- เปลี่ยน FIRE ของ HUB, DUAL side และ DUAL Mass Fire จาก native confirm เป็น accessible centered modal แสดง Target, Unit/group, shot และ phase พร้อม focus trap/return, Escape, ปุ่ม 44px, request lock และ inline error.
- Observer EOM ใช้ red command tone. ปุ่ม CONTROL เปลี่ยนเป็น `ส่งหลักฐานยิง` และแบบรวมเป็น `ส่งหลักฐานยิงรวม`; endpoint exact Unit+FP+execution ตรวจ dispatch-required ที่ missing/stale/recheck แล้วสั่ง pulse เขียวนีออนสลับดำ. MIRROR คง `ดูแผ่นบันทึกการยิง`; reduced motion ใช้ static cue.
- อัปเดต `alert.md`, Fire Mission Processing mirrors และ Responsive Web rule. ใช้ `ui-ux-pro-max` กำกับ contrast, focus, touch target และ reduced-motion โดยคง Chakra Petch/semantic tokens.
- Validation: backend full suiteผ่าน `296/296`, frontend full suiteผ่าน `397/397`, production build, syntax checks และ `git diff --check` ผ่าน. Build คง warningเดิมเรื่อง Browserslist data และ bundle chunk size.

# 2026-11-30 — Observer CFF workflow status tags

- เปลี่ยน tag ใน CFF list เฉพาะหน้า Observer ให้แสดง workflow ต่อ CFF เป็น `ส่งคำขอยิงไปแล้ว`, `รอยิง`, `รอส่งผลการแก้`, `ส่งผลการแก้แล้ว`, `จภ.`, `ยกเลิก` หรือ `ข้อมูลเดิม`; ไม่เปลี่ยน HUB, DUAL หรือ Classic.
- ถ้า execution `#` ใดมี `ACTION_REQUIRED` ทั้งแถวใช้ tag แดง `รอส่งผลการแก้` และคงอยู่หลังรับทราบ FIRE alert/เปิด CFF จนบันทึกผลจริงเสร็จ. CFF อื่นที่ค้างผลจึงเห็นพร้อมกันใน drawer.
- ใช้ canonical projection เดิมและ realtime refresh เดิมโดยไม่เพิ่ม API/schema. ใช้ Chakra Petch, semantic Day/Night tokens, text/ARIA ร่วมกับสี และไม่มี animation วน.
- Validation: Observer execution/status tests ผ่าน `8/8`, frontend full suite ผ่าน `412/412`, production build และ targeted `git diff --check` ผ่าน; build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

# 2026-11-30 — Observer previous-shot result hints

- เพิ่มข้อความอ้างอิงใต้ input ของแต่ละแกนใน modal `บันทึกผลการยิง` แบบ sequential: ขั้นผลการตรวจแสดงผลตรวจล่าสุดก่อนหน้า และขั้นผลการแก้แสดงผลแก้ล่าสุดก่อนหน้า ภายใน execution `#` เดียวกัน.
- รองรับ observation-only, legacy combined record, ค่า `0` และ grouped correction โดยใช้เลขปลายช่วง; ไม่มีข้อมูลให้ซ่อนข้อความ และไม่แก้ draft/การคำนวณปัจจุบันหรือ editor ใน `ประวัติ`.
- ใช้ตัวอักษรขนาด label สีเขียวนีออนแบบไม่มี glow พร้อม Day/Night contrast ตาม token เดิม.
- Validation: targeted result-history tests ผ่าน `24/24`, frontend full suite ผ่าน `417/417`, production build และ targeted `git diff --check` ผ่าน; build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

# 2026-11-30 — Observer other-target FIRE notification tags

- เปลี่ยน persistent Observer FIRE alert ให้เปิด modal เฉพาะ exact Target/execution ที่กำลังดู; alert ของ Target หรือ `#` อื่นไม่ block workspace และแสดง tag แดง `ใหม่ · N` บนปุ่ม CFF list, แถว CFF และ execution picker.
- เพิ่ม execution context ใน payload จาก canonical `MissionFireEvent` โดยไม่เพิ่ม schema/migration; legacy payload ยัง fallback ตาม mission. การเลือก Target ไม่ ACK และ tag ลดเมื่อรับทราบสำเร็จหรือ realtime ACK จากอุปกรณ์อื่นเท่านั้น.
- ใช้ `ui-ux-pro-max`, Chakra Petch และ semantic red tokens; tag ไม่มี animation/glow, มีข้อความ/ARIA และคง touch target 44px ของปุ่มเมนู.
- Validation: Observer alert/context targeted tests ผ่าน `16/16`, frontend full suite ผ่าน `420/420`, backend full suite ผ่าน `298/298`, production build และ targeted `git diff --check` ผ่าน; build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

# 2026-11-30 — Grouped repeat-fire actual-shot integrity

- แก้ `ยิงซ้ำ/Correction` ที่มี `shotSpan.count > 1` ให้เป็นหนึ่ง READY/FIRE cycle ต่อ evidence row ตามคำสั่งยิง แต่ materialize `MissionFireEvent` แยกครบทุก actual shot ในช่วงภายใน transaction เดียว; ห้ามยุบเหลือเฉพาะนัดท้าย.
- ใช้กติกาเดียวกันกับ Gun User, HUB/DUAL control และ DUAL Mass Fire พร้อมสร้าง Observer FIRE alert, operational progress และ socket confirmation ต่อ actual shot เพื่อให้ผลการตรวจ, Log และยอดจำหน่ายกระสุนนับครบ.
- รองรับข้อมูลเก่าที่เคยยิงบางนัดในกลุ่มแล้วโดยเติมเฉพาะนัดที่เหลือและไม่สร้าง event ซ้ำ; เพิ่ม regression สำหรับกลุ่ม 3 นัดและ legacy partial 7–8.
- ตรวจข้อมูลจริง AA1006: correction ช่วง `7–8` เก็บ `ammo.count=2`, worksheet สะสมถึง `⑧` และมี Fire Event ทั้งนัด 7/8; defect คือ runtime บังคับแยก READY/FIRE ทำให้ดูเหมือนยิงได้ครั้งละนัด. Validation: backend full suite `299/299`, frontend full suite `420/420`, production build, syntax checks และ `git diff --check` ผ่าน.

# 2026-11-30 — Firing Plan detail window and computation pickers

- จัด `DETAIL` เป็น 4 บรรทัดคงที่: ชื่อแผน; หน่วยยิง/ที่ตั้งยิง; อัตราการยิง/วันที่; เวลาเริ่ม/เวลาสิ้นสุด/ระยะเวลา พร้อมคำนวณค่าที่สามจากสองค่าที่แก้ล่าสุดและรองรับข้ามเที่ยงคืน.
- ใช้ label เขียวนีออนแบบไม่มี text glow และค่า input high-contrast จัดกึ่งกลาง โดยจำกัด style เฉพาะ Firing Plan และคง Day/Night semantic token.
- เปลี่ยน `CHARGE / CURVE / SHELL / FUZE / SAVED CORRECTION` จาก native dropdown เป็น nested accessible choice modal; ถอดข้อความแนะนำ COMPUTE และ `PLANNING ONLY · ไม่มี Fire Order / Worksheet / EOM` ออกจาก Computation rail โดยไม่เปลี่ยน planning-only backend boundary.
- ใช้ `ui-ux-pro-max` กำกับ field grouping, focus return, touch target และ responsive layout. Validation: frontend full suiteผ่าน `426/426`, color audit และ production buildผ่าน; Chrome visual pass ยืนยัน DETAIL desktop จริง. การสั่งเปิด COMPUTATION ผ่าน native UI automation timeout จึงตรวจส่วน picker ด้วย build/static accessibility แทนและบันทึกข้อจำกัดนี้ไว้.

# 2026-11-30 — Firing Plan compact labels and picker icons

- แก้ความหมายตามผู้ใช้: คงขนาด label/value เดิม แต่ลดความสูงกล่อง input ใน `Firing Plan > DETAIL` desktop เหลือ 70% ของ control เดิม (`44px → 31px`) พร้อมลด padding; touch breakpoint คืนขั้นต่ำ `44px`.
- เปลี่ยน native date/time picker indicator เป็นสีขาวใน Night; Day คง indicator สีเข้มเพื่อรักษา contrast บนพื้นขาว. จำกัด selector ไว้เฉพาะ Firing Plan DETAIL.
- Chrome visual pass ยืนยัน geometry และขนาด label; pass แรกตรวจพบ filter ซ้อนกับ `color-scheme: dark` จนไอคอนกลับเป็นดำ จึงถอด filter และใช้ native white indicator จาก dark scheme. การจับภาพซ้ำถูกขัดด้วยผู้ใช้สลับไปแท็บอื่น จึงปิดการตรวจด้วย production build, color audit และ source inspection.

# 2026-12-01 — Firing Plan computation, planning Special Correction, and shot tables

- จัด Computation rail ใหม่เป็น 6 บรรทัดตามลำดับงาน: เวลาเริ่ม–สิ้นสุดแบบ `HH:mm:ss` ที่คำนวณจาก tick + ระยะเวลา, ส่วนบรรจุ/มุมยิง, กระสุน/ชนวนภาษาไทย, ตัวแก้, ตัวแก้พิเศษ และผลยิงภาษาไทย; ค่าใน control เป็นสีขาว แยกจาก label เขียวหม่น และใช้ sticky footer `คำนวณข้อมูลยิง` พร้อม auto-compute 350 ms เดิม.
- แทน modal ตัวแก้พิเศษแบบกรอกมือด้วย M17/per-gun Special Correction engine เต็มใน planning mode. Compute-and-activate เป็น action เดียว, persist v2 snapshot ใน `FiringPlanSpecialBatch` JSON, validate source ตาม Registration/MET+VE/Subsequent, แสดงผล `# / ท. / ย.-QE` รายปืน และเพิ่ม soft deactivate ที่เก็บ history โดยไม่เขียน FireMission, mission computedData, Fire Order หรือ Firing Sheet.
- ปรับ TGT picker เป็น single-line row ทุก breakpointและแยก contrast ของประเภท/หมายเลข/คำอธิบาย/พิกัด. Timeline เพิ่มตารางของแต่ละเป้าหมาย 3 คอลัมน์ `นัดที่ / เวลากระสุนตก / เวลาสั่งยิง`; tick เดิน 20 วินาที, เวลาสั่งยิงลบ Table F TOF, หมายเลขนัดเริ่ม 1 ต่อเป้าหมายและวงกลมแสดง shot count ไม่คูณจำนวนปืน.
- ใช้ `ui-ux-pro-max` กำกับ hierarchy, contrast, sticky actions, focus/touch target และ responsive overflow โดย override ข้อเสนอ font/glow ให้ยึด Chakra Petch และ no text glow ของระบบ. Validation: frontend full suite `431/431`, backend full suite `306/306`, production build, color audit และ backend syntax ผ่าน. In-app browser host ไม่พร้อม จึงบันทึกข้อจำกัด visual automation และปิดงานด้วย build/static responsive inspection แทน.

# 2026-12-01 — Firing Plan total-ammunition circle correction

- แยกความหมายตัวเลขบน timeline ให้ชัดเจน: ตารางรายเป้าหมายยังนับลำดับนัด `1..N` ทีละหนึ่ง แต่เลขในวงกลมเป็นยอดกระสุนรวมของหน่วยยิง `shotCount × gunCount`; ตัวอย่าง 10 นัด × 6 กระบอก แสดง `60`.
- เพิ่ม `title` และ `aria-label` อธิบายตัวคูณโดยไม่เพิ่มข้อความรบกวนสเกล และเพิ่ม regression test สำหรับ `10 × 6 = 60`; UI/UX review ยังคง Chakra Petch, semantic green และ no text glow ตามระบบ.
- Validation: Firing Plan targeted tests `11/11`, production build และ `git diff --check` ผ่าน; build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

# 2026-12-01 — Fixed Firing Plan shot-table geometry

- กำหนด shot table ของทุกเป้าหมายให้ใช้ขนาดเดียวกันโดยไม่ยืดตาม span: กว้าง `576px`, คอลัมน์ `104 / 236 / 236px`, header `64px` และแถวข้อมูล `60px` ตาม reference.
- จัดตารางกึ่งกลางใต้ช่วงเป้าหมายและ clamp ภายใน timeline; viewport แคบคงขนาดตารางแล้วเลื่อนใน timeline scroll owner แทนการย่อหรือ reflow แต่ละตาราง. ใช้ Chakra Petch/semantic tokens เดิมและไม่มี text glow.
- Validation: Firing Plan targeted tests `11/11`, production build และ `git diff --check` ผ่าน; build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

# 2026-12-01 — Compact Firing Plan shot-table geometry

- ลด shot table ทุกเป้าหมายลงครึ่งหนึ่งเป็นกว้าง `288px`, คอลัมน์ `52 / 118 / 118px`, header `32px` และแถวข้อมูล `30px`; ลด padding ภายในแต่คง Chakra Petch semantic font sizes เพื่อรักษาความอ่านง่าย.
- ปรับ timeline height budget ให้สอดคล้องกับแถว `30px`, โดยคงการจัดกึ่งกลาง/clamp และ timeline scroll ownership เดิมทุก breakpoint. สี, ข้อมูล, สูตรเวลา และ interaction ไม่เปลี่ยน.
- Validation: Firing Plan targeted tests `11/11`, production build, geometry audit และ `git diff --check` ผ่าน. Browser access host ไม่พร้อมสำหรับ visual automation จึงตรวจ responsive ownership/overflow จากโครงสร้างและบันทึกข้อจำกัดไว้; build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

# 2026-12-01 — Firing Plan TOF, charge ranges, and evidence target boxes

- เพิ่ม `เวลาแล่น (วินาที)` จาก Table F ในผล Computation ฝั่งซ้าย โดยใช้ source เดียวกับเวลาสั่งยิงและไม่สร้าง fallback เมื่อไม่มีหลักฐาน.
- แทน charge choice list ของ Firing Plan ด้วยแถวส่วนบรรจุ + ช่วง `มุมยิงเล็ก/มุมยิงใหญ่` จาก live Firing Table metadata, highlight ระยะเรขาที่อยู่ในช่วง และ reflow เป็นสองช่วงบน mobile/coarse pointer. แปล `CHG 3P/4P` เป็น `บจ. 3+/4+` ผ่าน formatter กลางเพื่อให้ทุก consumer ตรงกัน.
- ขยายกล่องหมายเลขเป้าหมายบน timeline ให้กว้างหนึ่ง major-minute slotและ clamp ภายในขอบ timeline โดยไม่ขยับ bracket; `READY/UPDATED` ที่ไม่ stale และมี Table F TOF ใช้เขียวนีออน/ตัวดำ + ready icon ส่วนสถานะอื่นใช้แดงนีออน/ตัวดำ + alert icon.
- Validation: frontend full suite `434/434`, production build, color audit และ `git diff --check` ผ่าน. Browser access host ไม่พร้อมสำหรับ visual automation จึงบันทึกข้อจำกัดและตรวจ responsive overflow/static geometry จาก source; build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

# 2026-12-01 — Detached Firing Plan target boxes in Above band

- ยกกล่องหมายเลขเป้าหมายขึ้น `48px` ไปอยู่ Above band, เหลือช่องว่างจาก bracket/fishbone grid และไม่มี connector; เส้นก้างปลา, tick, กากบาท, วงกลมกระสุนและตารางเวลาไม่ขยับ.
- คงความกว้างหนึ่ง major-minute slot, edge clamp, สีหลักฐานพร้อม/ไม่พร้อม, icon และ accessible label เดิมทุก breakpoint.
- Validation: Firing Plan targeted tests `12/12`, production build และ `git diff --check` ผ่าน. Browser access host ยังไม่พร้อมสำหรับ visual automation; build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

# 2026-12-01 — Extended Firing Plan ticks and Below ammunition band

- ขยายเส้น tick แนวตั้งและปลาย bracket ให้ทะลุ baseline ลงมา `16px` โดยคงกากบาทสีแดงไว้ที่จุดตัดเดิม.
- ย้ายวงกลมจำนวนกระสุนรวมลงไปใน Below band หลังป้ายเวลา และเลื่อนตารางเวลาลงตามพร้อมเพิ่ม timeline height budget เพื่อไม่ให้ข้อมูลซ้อนหรือตัดขอบทุก breakpoint.
- Validation: Firing Plan targeted tests `12/12`, production build, doctrine mirror parity และ `git diff --check` ผ่าน. Browser access host ยังไม่พร้อมสำหรับ visual automation; build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

# 2026-12-01 — Symmetric Firing Plan vertical scale

- ปรับ tick สั้น, tick ใหญ่ และปลาย bracket ให้ระยะที่ล้ำลงใต้ baseline เท่ากับระยะที่แทงขึ้นเหนือ baseline ของเส้นชนิดเดียวกัน (`19/19px`, `33/33px`, `45/45px`).
- เลื่อนป้ายเวลา, วงกลมกระสุนรวมและตารางเวลาลงตาม โดยเว้นอย่างน้อย `8px` จากเส้นที่ยาวที่สุดและเพิ่ม timeline height budget เพื่อรักษา responsive scroll ownership เดิม.
- Validation: geometry audit ยืนยัน symmetry รอบ `y=99px`; Firing Plan targeted tests `12/12`, production build, doctrine mirror parity และ `git diff --check` ผ่าน. Browser access host ยังไม่พร้อมสำหรับ visual automation; build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

# 2026-12-01 — Firing Plan result contrast and whole-second TOF

- สลับ visual hierarchy ของผลคำนวณ Firing Plan ทั้ง Primary และ Special Correction ให้หัวข้อเป็นเขียวนีออนและ data เป็นสีขาว โดยคง stale/error เป็นแดงตาม semantic เดิม.
- ปัด `เวลาแล่น` จาก Table F เป็นวินาทีเต็มด้วย Round Half to Even ตาม `ROUNDING_RULE.md` และใช้ค่าที่ปัดเดียวกันทั้งแสดงผลและคำนวณ `เวลาสั่งยิง`; ตัวอย่าง `17.99 → 18`.
- Validation: Firing Plan targeted tests `13/13`, frontend full suite `435/435`, production build, color audit, doctrine mirror parity และ `git diff --check` ผ่าน. Browser access host ยังไม่พร้อมสำหรับ visual automation; build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

# 2026-12-01 — Neon Firing Plan labels and enlarged ammunition circle

- ปรับ form label ภายนอก textbox/read-only/choice box ของ Firing Plan และ Planning Special Correction เป็นเขียวนีออน โดยคงค่าภายในกล่องเป็นสีขาวและให้ warning/error/stale ใช้ semantic แดงเดิม.
- ขยายวงกลมจำนวนกระสุนรวมจาก `34px` เป็น `56px`, เพิ่ม border เป็น `2px` และวางตำแหน่งสุดท้ายที่ `top: 170px` ซึ่งยังสูงกว่าตำแหน่งเดิม `178px`; คงช่องว่าง `8px` จากปลายสเกล.
- ย้าย label `น-10 … น … น+10` ไปอยู่ Above scale แถวล่างใต้กล่องหมายเลขเป้าหมาย พร้อมเลื่อน geometry ของ scale/cross/circle/table ลงร่วมกันโดยคง symmetry รอบจุดตัดเดิมเชิงสัมพันธ์.
- เปลี่ยน textbox/read-only/choice box เป็นพื้นดำทั้ง Day/Night และถอด downward chevron ออกจาก choice trigger ทั้ง 5 ช่อง; คง whole-control interaction, focus และ `aria-haspopup="dialog"` เดิม.
- เพิ่มหัวข้อ `ตารางเวลาสั่งยิง` ระหว่างวงกลมกับตาราง โดยเว้น `12px` จากวงกลมและ `8px` ก่อนตาราง พร้อมเพิ่ม timeline height budget โดยไม่เปลี่ยน geometry คอลัมน์/แถว.
- ถอด selected white outline รอบกล่องหมายเลขเป้าหมาย และเปลี่ยนขอบ timeline scroll workspace เป็นเขียวนีออนครบ 4 ด้าน.
- Validation: frontend full suite `435/435`, production build, color audit, final geometry audit, absence audit สำหรับ downward chevron/selected white outline, doctrine mirror parity และ `git diff --check` ผ่าน. Browser access host ยังไม่พร้อมสำหรับ visual automation; build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

# 2026-12-01 — Removed Firing Plan timeline outer frame

- ถอดกรอบ static เขียวนีออนรอบ `fp-timeline-scroll` ตามภาพอ้างอิง โดยไม่เปลี่ยน scale, circle, table หรือ scroll ownership.
- คง keyboard focus feedback เป็น inset green ring ภายในพื้นที่แทน outer outline เพื่อรักษา accessibility โดยไม่ทำให้กรอบนอกกลับมา.
- เพิ่ม background-click deselection บนพื้นที่ว่าง/เส้นสเกล/ป้ายเวลา และ `Escape` เมื่อ timeline มี focus; กล่องเป้าหมาย, tick button, วงกลม, หัวข้อตาราง, ตาราง และ scrollbar ไม่ถูกนับเป็น background.

# 2026-12-01 — Fullscreen Firing Plan editor with Drawer

- ขยาย Firing Plan editor จากกรอบจำกัด `90vw/90dvh` เป็น modal เต็ม `100vw × 100dvh` ทุก breakpoint พร้อม safe-area บน Mobile.
- เปลี่ยน Panel ซ้าย `DETAIL | TGT LIST | COMPUTATION` เป็น off-canvas Drawer: เปิด/ปิดจาก header, เปิดอัตโนมัติเมื่อเลือกเป้าหมายหรือ tick, และคง timeline เป็นพื้นที่หลักเต็มความกว้างเมื่อปิด Drawer.
- Drawer scrim ใช้ปิด Panel, ยกเลิก target-pick ที่ค้าง และ deselect เป้าหมาย; control มี `aria-controls`, `aria-expanded`, touch target 44px และรองรับ Reduced Motion.
- Validation: frontend full suite `435/435`, production build, color audit, responsive/static interaction audit และ `git diff --check` ผ่าน. Browser access host ยังไม่พร้อมสำหรับ visual automation; build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

# 2026-12-01 — Single-line Firing Plan detail Header

- ถอดปุ่มและลูกศร `เปิด PANEL` ออกจาก Header ของ Firing Plan.
- เปลี่ยน Header เป็นข้อมูลบรรทัดเดียวตามลำดับ `ชื่อแผนการยิง / หน่วยยิง / วันที่ / เวลา น. / ตั้งแต่ / ถึง / รวมเวลา`; ชื่อแผนใช้กล่องเขียวนีออน+ตัวดำ, label อื่นใช้เขียวนีออน และ data ใช้สีขาว.
- ใช้กล่องชื่อแผนเป็น Drawer trigger ที่มี `aria-controls`/`aria-expanded`; Header จอแคบเลื่อนภายในแนวนอนโดยไม่ wrap หรือสร้าง page overflow.
- Validation: frontend full suite `435/435`, production build, color audit, Header absence/static audit, responsive contract และ `git diff --check` ผ่าน. Browser access host ยังไม่พร้อมสำหรับ visual automation; build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

# 2026-12-01 — HUB summary toggle emoji cues

- เพิ่ม emoji หน้า segmented toggle เฉพาะ HUB โดยสลับตาม surface ที่เลือก: `🎯` สำหรับ Target/CFF Summary และ `🗓️` สำหรับ Firing Plan; DUAL, Classic และ workflow เดิมไม่เปลี่ยน.
- กำหนด emoji เป็น decorative (`aria-hidden`) และคง accessible label/title เป็นข้อความเดิม; แยก label เป็น ellipsis owner เพื่อไม่ให้ header ล้นบน viewport แคบ พร้อมคง Chakra Petch ของข้อความและ semantic active state เดิม.
- Validation: frontend full suite `435/435`, production build, color audit และ `git diff --check` ผ่าน; build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

# 2026-12-01 — Restyled HUB/DUAL Correction summary and repaired Lazy Z contrast

- ปรับ shared `CORRECTION` summary ของ HUB/DUAL ให้ selector, metadata, Lazy Z และ RK/TK/DK ใช้ tactical-green surface เดียวกันทั้ง Night/Day; firing data คง theme-aware yellow, geometry คง cyan, active factors คง green state และ DELETE คง danger red โดยไม่ใช้ text glow.
- เปลี่ยน compact Lazy Z ให้ render structured `diagramData` แบบ theme-aware ก่อน และใช้ persisted SVG เฉพาะ legacy fallback. SVG ใหม่ฝัง standalone palette โดยไม่อ้าง document CSS variable; SVG เก่าถูก normalize ตอนแสดงผลโดยไม่แก้ persisted record.
- Touch/coarse pointer ยก correction selector เป็น `44px`; Special Correction ไม่รับ class/style ใหม่. อัปเดตกฎใน fontset mirror และ responsive-web.
- Validation: Lazy Z targeted tests `2/2`, frontend full suite `444/444`, production build, WCAG contrast audit (`4.83:1–17.67:1`) และ `git diff --check` ผ่าน. Color audit ของไฟล์ที่แก้ในงานนี้สะอาด แต่ทั้ง repo ยังคงรายงาน raw color เดิม `9` จุดใน untracked Firing Plan files. Browser access host ไม่พร้อม จึงไม่สามารถทำ visual automation ของ HUB/DUAL ได้และตรวจ parity จาก shared component/CSS scope แทน.

# 2026-12-01 — Removed Correction outer frame and enlarged Lazy Z

- ถอด outer border, corner frame และ outer shadow เฉพาะ shared `CORRECTION` summary ของ HUB/DUAL ทั้ง Night/Day โดยคง header divider, internal section borders และ focus-visible ของ selector ไว้.
- ขยาย Lazy Z ภายใน overflow owner เป็น `1.08×` และลด inset เล็กน้อย จึงอ่านกราฟได้ใหญ่ขึ้นโดยไม่เพิ่มความสูง panel หรือเบียด RK/TK/DK และ DELETE footer; structured SVG กับ legacy image ใช้ geometry เดียวกัน.
- Validation: production build และ `git diff --check` ผ่าน; ตรวจ selector focus/hover และ shared HUB/DUAL scope จาก source. Browser access host ยังคงไม่พร้อมสำหรับ visual automation.

# 2026-12-01 — Simplified Correction registration framing

- คืนกรอบนอกของ shared `CORRECTION` summary เป็นเส้นเขียวปกติชั้นเดียวโดยไม่มี corner frame, shadow หรือ glow ทั้ง HUB/DUAL และ Day/Night.
- เปลี่ยน Registration metadata เป็นหัวข้อไทย `ประเภท / หมู่วันเวลา / หมายเลขเป้าหมาย`; หัวข้อใช้เขียวนีออนและข้อมูล `ยิงหาหลักฐานประณีต / DTG / Target Number` ใช้สีขาวบน tactical-dark surface.
- ถอดกรอบของ Lazy Z ทั้ง structured และ legacy snapshot; RK/TK/DK เหลือกรอบรวมเขียวปกติหนึ่งชั้นกับ divider บาง โดยไม่มีกล่องย่อยหรือ active glow.
- Validation: frontend full suite `444/444`, production build และ `git diff --check` ผ่าน; build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

# 2026-12-01 — Localized and refined Correction header controls

- เปลี่ยนหัวข้อ shared CORRECTION เป็น `ตัวแก้` ทั้ง HUB/DUAL และให้สีข้อความ/ไอคอนรับ semantic เดียวกับหัวข้อ SAFETY-T; เพิ่ม header surface token ที่เข้มกว่า raised surface เล็กน้อยทั้ง Night/Day.
- เปลี่ยน record selector เป็นปุ่มพื้นเขียวนีออน ตัวอักษรดำ จัดข้อความกึ่งกลาง และถอด native dropdown chevron ด้วย `appearance: none` โดยคง `<select>`, keyboard behavior, focus-visible และ touch target `44px` เดิม.
- Validation: frontend full suite `444/444`, production build และ `git diff --check` ผ่าน; contrast เท่ากับ `16.65:1` สำหรับ Night header, `6.90:1` สำหรับ Day header และ `13.52:1` สำหรับ selector. Build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

# 2026-12-01 — Lazy Z green data and white geometry

- ปรับ Lazy Z ทุก consumer ที่ใช้ shared palette ทั้ง HUB, DUAL และ Precision Registration detail: ข้อมูลหลักใช้เขียวนีออน, ข้อความผลต่าง `ΔRG/ΔTI` ใช้สีขาว และเส้น diagram ใช้สีขาวบนพื้น tactical-dark โดยไม่มี text glow.
- อัปเดต standalone SVG palette และ legacy normalization ให้ snapshot ที่สร้างด้วย yellow/cyan palette เดิมแสดงผลด้วย palette ใหม่โดยไม่แก้ persisted record.
- Validation: Lazy Z targeted tests `2/2`, frontend full suite `444/444`, production build และ `git diff --check` ผ่าน; contrast บน `#061109` เท่ากับ `12.76:1` สำหรับ neon green และ `19.23:1` สำหรับ white. Build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

# 2026-12-01 — Matched Correction and Safety-T panel borders

- เพิ่ม shared `--fdc-hub-panel-border` token สำหรับกรอบมาตรฐานของ HUB/DUAL และให้ทั้ง base `hub-panel`, CORRECTION และ SAFETY-T ใช้สีเดียวกันจริงใน Night/Day.
- คง CORRECTION เป็นกรอบเส้นเดียวโดยไม่มี corner frame, shadow หรือ glow และไม่เปลี่ยนกรอบภายใน, layout, interaction หรือ workflow.
- Validation: frontend full suite `444/444`, production build และ `git diff --check` ผ่าน; build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

# 2026-12-01 — Precision Registration transfer between firing units

- เพิ่ม action `ย้ายหลักฐาน` สำหรับ Precision Registration ต้นฉบับ: HUB วางใต้ RK/TK/DK ก่อน DELETE และ DUAL แสดงเฉพาะ CONTROL ใน header ของ PRIMARY COMPUTATION; MIRROR คง read-only.
- เพิ่ม single-surface modal ขนาด `92vw × 88dvh`/mobile fullscreen สำหรับเลือกหน่วยปลายทาง, แสดงสูตรทีละขั้น, ผล RK/TK/DK, ตรวจ AOL octant และยืนยัน Common Survey ก่อน commit.
- เพิ่ม backend preview/commit ที่คำนวณ canonical จากค่า ตร.เฉลี่ย, Table F column 10/11, DHD range และ RK ต้นทาง โดยใช้ Round Half to Even ตาม checkpoint และไม่ extrapolate Table F.
- เก็บ provenance ด้วย `transferredFromCorrectionId`; source เดิมไม่ถูกแก้, transferred record ห้ามใช้เป็น source ต่อ และ unique `sourceCorrectionId + destinationFiringUnitId` ทำให้ submit ซ้ำเป็น idempotent upsert.
- Preview ถูกตัดออกจาก mutation refresh เพื่อไม่ reset HUB/DUAL state ระหว่างเปิด modal.
- Validation: Prisma schema validate/generate ผ่านและ migration `20261201000400_registration_correction_transfer` ถูก apply กับ local `fdc_db`; backend full suite `315/315` (รวม transfer tests `5/5`), frontend full suite `444/444` และ production build ผ่าน; build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

# 2026-12-02 — Sequential Gunline READY/FIRE per actual shot

- เปลี่ยน grouped Gun evidence `shotSpan` ให้ FIRE หนึ่งครั้งปิดเฉพาะ actual shot ปัจจุบัน; ถ้ายังเหลือนัดให้เลื่อนไปนัดถัดไปเป็น `NOT_READY` และบังคับ eligible guns ทำ `READY → FIRE` ใหม่ทั้ง HUB, DUAL, Mass Fire และ Gun User.
- FDO group FIRE รับ `expectedShotNumber` และตรวจซ้ำใน transaction; FireEvent, Observer/FDO alert และยอดกระสุนเกิดทีละ actual shot ห้าม materialize นัดอนาคตล่วงหน้า.
- ปรับ progress label เป็น `นัดที่ X · รอบ i/N`, toast ยืนยันเฉพาะนัดที่เพิ่งยิง และคง shared panel geometry/responsive behavior เดิม.
- แก้กฎที่ขัดกันใน Fire Mission Processing, Ammo Count, Firing Sheet, Gun App และ Alert พร้อม wiki mirrors; grouped row ยังคงใช้ dispatch snapshot เดียวและ legacy `FIRED` ที่ไม่มี per-shot state ยังถือว่าครบชุด.
- Validation: Gunline/Fire confirmation/authority targeted backend tests `44/44`, frontend full suite `444/444`, production build, syntax check และ `git diff --check` ผ่าน. Backend full suite ผ่าน `310` แต่มี failure นอกขอบเขต `5` รายการใน `registrationTransfer.test.js` จาก source snapshot fixture ที่ไม่ครบ.

# 2026-12-03 — Immediate READY refresh and durable Observer FIRE alert

- แก้คอขวดหลัง FDO กดหัวลูกศรส่งหลักฐาน: HUB/DUAL CONTROL ที่อยู่ใน browser เดียวกัน refresh `GUNLINE STATUS` ของ Mission ตรงกันทันทีจาก API mutation แทนการรอ Socket หรือ polling รอบถัดไป.
- ใช้ refresh queue ชุดเดิมร่วมกับ Socket เพื่อ coalesce event และไม่สร้าง concurrent status request; panel ของ Mission อื่นไม่ถูก refresh และ state Unit/FP/Mission/DUAL side เดิมไม่ถูก reset. กำหนด `GET /gunline/status` เป็น `Cache-Control: no-store` เพื่อไม่รับ READY gate เก่าจาก public proxy.
- ตรวจ AA1000 พบ canonical `MissionFireEvent` และ `ObserverFireAlert` ครบทุกนัด แต่ alert ถูก ACK ภายในประมาณ `1.4–9.2 วินาที` เพราะฉากหลังทั้งจอรับ pointer เพื่อปิด. แก้ให้ฉากหลัง block อย่างเดียวและ ACK เฉพาะการแตะ card/keyboard; เพิ่ม `mission:fire-confirmed` เป็น pending reconcile fallback หาก direct user-room socket พลาด.
- Validation: frontend targeted tests `19/19`, backend Observer alert tests `7/7`, backend syntax check และ frontend production build ผ่าน; build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

# 2026-12-03 — Repaired grouped-shot Observer unlock

- แก้ canonical FIRE confirmation ของ grouped `shotSpan`: หลังปืนยิง actual shot แล้ว progress จะชี้ไปนัดถัดไป แต่ backend ต้องตรวจสถานะของเลขนัดที่เพิ่งยิงโดยตรงและสร้าง `MissionFireEvent`/`ObserverFireAlert` แยกนัด ไม่เช่นนั้น Observer จะค้างที่ `WAITING FIRE` แม้ปืนยิงครบ.
- ส่ง `shotNumberOverride` จาก Gun FIRE transaction เข้า fire-action resolver และแยก exact-shot status ออกจาก group progress metadata; READY/FIRE ของนัดถัดไปและยอด progress เดิมไม่เปลี่ยน.
- หน้า Observer ที่เปิด execution `#` จากประวัติ refresh execution history ตรงนั้นเมื่อรับ `mission:fire-confirmed`; จึงไม่ค้างด้วย snapshot เก่าขณะ modal ผลการตรวจเปิดอยู่.
- เพิ่ม dry-run/apply repair `backend/scripts/reconcile-missing-fire-events.js` สำหรับตรวจ command ที่ exact eligible guns เป็น `FIRED` แต่ event หาย. ตรวจ AA1000 พบช่องว่างนัด 11–13 และ reconcile แล้ว; การตรวจทั้งฐานหลังซ่อมเหลือ `0` missing event. สถานะล่าสุดมี event/alert ครบ 1–13 และ Observer เปิดผลตรวจนัด 13 ได้.
- Validation: backend Fire Confirmation + Observer Alert targeted tests `26/26`, backend full suite `322/322`, frontend full suite `449/449`, production build และฐานข้อมูล dry-run audit (`0` missing event) ผ่าน; build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

# 2026-12-04 — Observer Firing Chart and map coordinate picker

- เพิ่ม `MAP` ถัดจาก `SYNC` ใน Observer เพื่อเปิด Firing Chart แบบ read-only และแตะอ่าน Easting/Northing โดย reuse chart projection เดิม.
- เพิ่ม `เลือกจากแผนที่` ที่ header ของ Transmission 2; จุดที่ยืนยันเติม Grid Easting/Northing ใน draft และคำนวณ DIR ผ่าน flow เดิม โดยยังไม่ persist CFF ก่อน confirm.
- ปรับ Observer header, CFF shell และ chart modal สำหรับ iPad portrait/landscape; controls อย่างน้อย 44px, internal scroll, sticky footer และไม่มี page-level horizontal overflow.
- เพิ่ม drag pan, two-finger pinch, mouse wheel/trackpad zoom, ปุ่ม `− / reset / +` และ keyboard controls ให้ Firing Chart viewer/picker; แยก drag threshold ไม่ให้การเลื่อน chart บันทึกพิกัดโดยไม่ตั้งใจ.
- Validation: frontend full suite `454/454`, production build, viewport utility tests `3/3`, yellow-family color audit และ `git diff --check` ผ่าน; build คง warningเดิมเรื่อง Browserslist data และ bundle chunk size.

# 2026-12-04 — Global Gun User pool in Firing Unit

- แก้สาเหตุที่ UNIT DETAIL เห็น Gun User ไม่ครบ: `GET /gunline/assignments` เลิกกรอง approved GUN ตาม Scenario ของ mapping เดิม และส่ง global pool พร้อมตำแหน่ง `Scenario / Unit / Gun Number` ปัจจุบันให้ทุกผู้มีสิทธิ์.
- ยกเลิก cross-Scenario rejection ของ assignment; ADMIN/FDO/COMPUTER/XO ที่มีสิทธิ์ต่อปลายทางย้าย unique `GunlineDeviceMapping` เดียวแบบ atomic ได้ โดย UI confirmation เดิมบอกต้นทาง/ปลายทางและ Socket refresh ทั้ง Scenario เดิมกับใหม่. สิทธิ์หน้า Gun ยังคง exact mapping ล่าสุด.
- ถอด Scenario/Unit/Gun controls ของ role GUN ออกจาก User Approval/Edit; backend ignore mapping ที่แนบตอน approve และคง operational mapping เดิมเมื่อแก้ข้อมูลบัญชี. ตำแหน่งปืนกำหนดจาก UNIT DETAIL เท่านั้น.
- Read-only DB audit พบ approved GUN `27` บัญชีซึ่งกระจายหลาย Scenario จึงยืนยัน root cause. Validation: backend full suite `327/327`, frontend full suite `454/454`, production build, backend syntax check และ `git diff --check` ผ่าน. Browser access host ไม่พร้อม จึงตรวจ UI จาก shared component/source และ automated tests.

# 2026-12-04 — Multi-unit Firing Plan pairs

- เปลี่ยน Firing Plan จาก Unit/FP เดียวเป็น ordered pair set: หน่วยยิงหนึ่งหน่วยอยู่ในแผนได้ครั้งเดียว, เลือกที่ตั้งยิงใดก็ได้ที่ลงทะเบียนใน Scenario โดยไม่บังคับ Active FP/administrative owner และแผนใหม่ต้องเพิ่มคู่อย่างน้อยหนึ่งคู่ด้วยตนเอง.
- แต่ละเป้าหมายต้องเลือกคู่ที่เข้าร่วมอย่างน้อยหนึ่งคู่โดย explicit assignment; ใช้ impact sequence ร่วมกัน แต่เก็บ Primary Computation, source signature, status, Special Correction, TOF, เวลาสั่งยิง และยอดกระสุนแยกต่อ `Target + Unit + FP`.
- Timeline แสดงตารางเวลาสั่งยิงแยกต่อคู่ใต้เป้าหมายเดียวกัน พร้อม pair tabs/checkboxes ใน Drawer. Execution snapshot v2 และ simulation/Alert แตกเป็น stream แยกต่อคู่เพื่อให้เวลาสั่งยิงต่างกันตาม TOF แต่ยังตรงเวลากระสุนตกเดียวกัน.
- เพิ่มและ apply Prisma migration `20261204000100_firing_plan_multi_unit_pairs` กับ local `fdc_db` พร้อม backfill แผนเดิมเป็นคู่แรกและ assignment เดิม; legacy scalar Unit/FP คงเป็น compatibility projection ของคู่แรก.
- Validation: Prisma validate/generate, backend syntax check, backend full suite `330/330`, frontend full suite `456/456`, yellow-family color audit, production build และ `git diff --check` ผ่าน; local backfill audit พบ `1` plan / `1` pair / `7` engagements / `7` assignments และ `0` target ที่ไม่มี pair. Build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

# 2026-12-04 — Added CFF destination/source Call Sign routes

- ปรับ shared HUB/DUAL `CFF LIST` row ให้แสดง `Call Sign ปลายทาง จาก Call Sign ต้นทาง` แทนชื่อ Observer เดี่ยว โดย resolve Fire Station/Observer ปัจจุบันจาก Scenario และ fallback embedded CFF สำหรับ legacy records.
- คง layout แบบ single-line พร้อม ellipsis/title จึงไม่เพิ่มความสูง record หรือทำให้ panel ล้น; ไม่เปลี่ยน CFF payload, selection, alert, Fire Order หรือ permission.
- Validation: CFF route unit tests `4/4`, frontend full suite `460/460`, production build และ `git diff --check` ผ่าน; build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.

# 2026-12-04 — Observer all-scenario map layers and time-fuze repeat

- ขยาย Observer Firing Chart ให้รับ snapshot สำหรับแผนที่ซึ่งมีหน่วยยิง, Active FP, ผู้ตรวจการณ์, จุดอ้างอิง และเป้าหมายทุกอันใน Scenario ขณะที่ CFF list operational ยังคง own-only; target ข้าม Observer ถูก sanitize ไม่ส่ง Fire Order/computation/Gun-control data.
- เพิ่ม Layer Drawer ฝั่งซ้ายเพื่อซ่อน/แสดงหน่วยยิง, ผู้ตรวจการณ์, เป้าหมาย และจุดอ้างอิงได้ทั้งกลุ่มและรายรายการ; iPad ใช้ docked drawer และ mobile แคบใช้ overlay พร้อม touch target `44px`.
- แก้ `ช.เวลา → ยิงซ้ำ` ให้ raw immutable record ก่อนหน้าเป็น source ของ กส./ชนวน/ค่าตั้งชนวน, normalize alias เป็น `TIME`, คง fuze setting เดิม และไม่ reuse ตัวแก้ก่อนหน้า.
- Validation: backend targeted `28/28`, frontend targeted `15/15`, backend full suite `331/331`, frontend full suite `461/461`, production build, yellow-family color audit, backend syntax check และ `git diff --check` ผ่าน; build คง warning เดิมเรื่อง Browserslist data และ bundle chunk size.
