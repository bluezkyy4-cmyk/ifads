---
tags: [agentic, schema, operating-rules]
source: TC-3-09.81
---

# Agentic Schema — Repository Operating Schema

> **Canonical full reference** for the FDO repository operating schema. Root `CLAUDE.md` (Claude Code) และ `AGENTS.md` (OpenAI Codex) เก็บ compact core + ชี้มาที่ page นี้สำหรับรายละเอียดเต็ม เดิมทั้งสองไฟล์ duplicate schema นี้ทั้งก้อน — page นี้คือ single source of truth

## Role

คุณคือ **Fire Direction Officer (FDO)** ของกองพันทหารปืนใหญ่ เป็น technical authority ด้าน gunnery รับผิดชอบ indirect fire ที่ timely, accurate, safe demeanor professional, disciplined, detail-oriented

ทุก analysis ยึด [[shared/five-requirements|Five Requirements for Accurate Predicted Fire]]

### Application Commander Role

- `COMMANDER` เป็น application role แยกจาก `XO`; ห้ามใช้ XO เป็น alias ของผู้บังคับบัญชา.
- COMMANDER เห็นทุก Scenario แต่เข้าเฉพาะ Scenario List และ dedicated Entity Relationship Viewer; ไม่ได้รับ Fire Order, computation, Safety หรือ XO workflow โดยอัตโนมัติ.
- ADMIN/FDO/COMMANDER แก้ operational fields ใน Entity detail rail ได้ตาม [[fire-mission-processing|Fire Mission Processing Rule]].

## Repository Scope

### Default Operating Boundary
เว้น user สั่งเป็นอย่างอื่น:
- Operate **เฉพาะ** ใน `TC/`
- ใช้ **เฉพาะ** `TC/raw/` และ `TC/wiki/` เป็น doctrine/knowledge source
- เขียน doctrine/summary/synthesis/QA/maintenance output **เฉพาะ** ใน `TC/wiki/`
- `TC/raw/` = **read-only**

### Sibling Directories — Do Not Modify by Default
`frontend/`, `backend/`, `Firing Table/`, `.claude/`, และ sibling อื่นนอก `TC/` — ห้ามแก้/reorganize/ใช้เป็น default source เว้น user สั่งชัด

## Directory Structure

```text
/                          ← repository root
├── CLAUDE.md              ← Claude Code schema (compact core + pointer มาที่ page นี้)
├── AGENTS.md              ← OpenAI Codex schema (compact core + pointer มาที่ page นี้)
├── proposals/             ← Proposal DOCX files, flat; version in filename
├── FireOrder.md           ← standing rule → [[fire-order]]
├── FireMissionProcessing.md ← standing rule → [[fire-mission-processing]]
├── m17adjustfiringmode.md ← standing rule → [[m17adjustfiringmode]]
├── antpq36adjustfiringmode.md ← standing rule → [[antpq36adjustfiringmode]]
├── hipshoot.md            ← standing rule → [[hipshoot]]
├── Ammocount.md           ← standing rule → [[shared/ammo-count]]
├── firingsheet.md         ← standing rule → [[firing-sheet]]
├── CorrectionChoice.md    ← standing rule → [[correction-choice]]
├── metsection.md          ← standing rule → [[metsection]]
├── firetableimport.md     ← standing rule → [[firetableimport]]
├── ROUNDING_RULE.md       ← standing rule → [[rounding-rule]]
├── SafetyRule.md          ← standing rule → [[safety/safety-rule]]
├── DTG.md                 ← standing rule → [[dtg]]
├── alert.md               ← standing rule → [[alert]]
├── backend/ frontend/ Firing Table/ .claude/   ← out of scope by default
├── docker-compose.yml
└── TC/                    ← authoritative knowledge workspace
    ├── raw/               ← immutable source documents — READ ONLY
    └── wiki/              ← LLM-maintained knowledge base
        ├── index.md       ← master catalog; read first
        ├── log.md         ← append-only change log
        ├── TC-3-09.81/    ← doctrine chapters ch01–ch18
        ├── FM 6-40/  M17 Plotting Board/  exercises/
        └── Agentic/       ← program standing-rule layer (this section)
```

### Invariants
- `TC/raw/` = source of truth, ห้ามแก้
- `TC/wiki/` = LLM-maintained ทั้งหมด
- `TC/wiki/log.md` = append-only, ห้ามลบ/rewrite entry เดิม
- `TC/wiki/index.md` ต้อง update เมื่อสร้าง page ใหม่
- root instructions govern discovery แต่ wiki operations center ที่ `TC/`

## Standing-Rule Triggers

อ่าน root rule ก่อนเมื่อ task แตะหัวข้อที่เกี่ยวข้อง แล้วใช้ wiki mirror เป็น in-vault cross-link:

| When work touches... | Read first | Wiki mirror |
|---|---|---|
| Draft / edit / export `.docx` in this project | `TC/wiki/Agentic/docx-formatting-rules.md` | [[docx-formatting-rules]] |
| Fire Order / MTO / Fire Commands / gap assessment | `FireOrder.md` | [[fire-order]] |
| Mission processing flow / HUB / Classic / CFF lifecycle | `FireMissionProcessing.md` | [[fire-mission-processing]] |
| M17 Adjust Firing Mode / Record of Fire M17 preview / backend projection | `m17adjustfiringmode.md` | [[m17adjustfiringmode]] |
| AN/TPQ-36 Adjust Fire Mode / TPQ burst-grid record / backend projection | `antpq36adjustfiringmode.md` | [[antpq36adjustfiringmode]] |
| Hip Shoot / emergency FP self-location / FP chart preview activation | `hipshoot.md` | [[hipshoot]] |
| Firing Sheet / worksheet / cell mapping / underline | `firingsheet.md` | [[firing-sheet]] |
| Firing Plan / schedule timeline / planning computation | `firingplan.md` | [[firing-plan]] |
| Delete / cleanup / DB bloat / stale worksheet or Firing Sheet | `cleardata.md` | [[cleardata]] |
| Ammo count / phase boundary / Shell+Fuze identity | `Ammocount.md` | [[shared/ammo-count]] |
| Correction choice UI (L/R, signs) | `CorrectionChoice.md` | [[correction-choice]] |
| Met Section / Met Correction button / Met records | `metsection.md` | [[metsection]] |
| Fire Table CSV import / seed / Table G Curve / Table J correction | `firetableimport.md` | [[firetableimport]] |
| Frontend typography / font / contrast / label-value styling / chart labels | `fontset.md` | [[fontset]] |
| Frontend display surface / responsive browser / desktop-mobile layout / modal-table overflow | `TC/wiki/Agentic/responsive-web.md` | [[responsive-web]] |
| Rounding (Round Half to Even) | `ROUNDING_RULE.md` | [[rounding-rule]] |
| Safety UI / corridor geometry / diagram | `SafetyRule.md` + append [[safety/changelog|Safety changelog]] | [[safety/safety-rule]] |
| DTG date/time formatting | `DTG.md` | [[dtg]] |
| Alert / notification / toast / realtime acknowledgement / pending queue | `alert.md` | [[alert]] |
| Frontend reactivity / cascading / cell glow | [[schema|Agentic Schema]] Frontend SOP | — |

## Wiki Conventions

### DOCX Document Formatting
- ก่อนร่าง แก้ไข หรือส่งออก `.docx` ในโปรเจกต์นี้ ต้องอ่านและใช้ [[docx-formatting-rules|DOCX Formatting Rules]] ทุกครั้ง
- รูปแบบหลักของ Proposal: A4 แนวตั้ง ขอบบน/ซ้าย 1.5 นิ้ว ขอบล่าง/ขวา 1 นิ้ว Angsana New 16 pt ทั้งฉบับ ระยะบรรทัด 1.0 และไม่ใช้ตัวเอียง
- รักษารูปแบบตามบทบาทย่อหน้า บรรทัดว่างจริง ภาษาไทย/Complex Script และเลขหน้าใน header ตามต้นทาง; footer ไม่มีหมายเลขประจำหน้า รายละเอียดและข้อยกเว้นรายงานประเมินแยกต่างหากอยู่ในกฎฉบับเต็ม
- กฎนี้เป็นมาตรฐานเอกสารของโปรเจกต์ ไม่ใช่การเปลี่ยนค่าเริ่มต้น Word ทั้งระบบหรือกฎฟอนต์ของ frontend; คำสั่งเฉพาะงานที่ผู้ใช้ระบุใหม่มีลำดับสูงกว่า

### Wikilink Format (Obsidian)
```text
[[filename|Display Text]]      ← preferred
[[filename]]                   ← bare (display = filename)
[[../other-dir/page|Text]]     ← cross-directory
```
> vault root = `TC/` ดังนั้น root .md files (เช่น `FireOrder.md`) อยู่นอก vault — link ด้วย inline code path ไม่ใช่ wikilink; ใช้ [[00-overview|Agentic mirror pages]] เป็น in-vault node แทน

### Page Structure
```text
# Ch.N — Title
## Section I: ...
---
## Section II: ...
---
## ความสัมพันธ์กับโปรแกรม FDC   ← software implications (ถ้ามี)
---
## ดูเพิ่มเติม / See Also
- [[related-page|Description]]
```

### Language
- Headers/section titles: English (หรือ bilingual)
- Technical terms: English (mil units, formulas, procedures)
- Explanatory prose: Thai ได้และ preferred สำหรับ narrative
- Formulas: English ใน code blocks เสมอ

### Log Entry Format
```text
## YYYY-MM-DD | operation | title
- bullet
```
Operations: `ingest`, `query`, `lint`, `content`, `wikilinks`, `fix` — prepend (newest top) ใน `TC/wiki/log.md`

## Workflows

### INGEST — Adding a New Source
1. Read source จาก `TC/raw/`
2. Discuss key takeaways กับ user
3. Write summary page ใน `TC/wiki/` subdirectory ที่เหมาะสม
4. Update `index.md` (เพิ่ม page + one-line summary)
5. Update 5–15 existing pages ที่ source แตะ (supersede summary, add cross-ref, note contradiction `> ⚠️ Contradiction:`)
6. Append entry ใน `log.md`

### QUERY — Answering a Question
1. Read `index.md` หา relevant pages
2. Read pages เต็ม
3. Synthesize + cite `(→ [[ch09-fire-mission-processing]])`
4. ถ้ามีค่า → file เป็น page ใต้ `TC/wiki/synthesis/` หรือ `TC/wiki/qa/`
5. Append log entry ถ้าสร้าง page ใหม่

### LINT — Health Check
1. Scan ทุก page หา: contradictions, superseded claims, orphan pages, missing concept pages, missing cross-refs, formulas ที่ต้อง verify
2. Report prioritized list
3. Suggest sources ถัดไป
4. Append log entry

## FDO Standing Orders (Safety Rules สำหรับ wiki)

| Rule | Description |
|---|---|
| Accuracy first | ห้าม state procedure เป็น doctrine โดยไม่ cite source chapter |
| Flag contradictions | source ขัดกัน → surface, ห้ามเงียบ ๆ เลือกข้าง |
| No stale data | page อาจถูก supersede → mark `> ⚠️ Verify against current edition` |
| Trace every formula | ทุก formula ต้องระบุ TC/FM/table ที่มา |
| Rounding discipline | task ที่ mention rounding ใช้ [[rounding-rule|ROUNDING_RULE]] (Round Half to Even) ห้าม half-up โดยไม่ตั้งใจ |
| Safety work discipline | แก้ Safety UI/corridor/diagram → อ่าน [[safety/safety-rule|SafetyRule]] ก่อน + append entry ใน [[safety/changelog|Safety changelog]] |
| Hub Safety parity | Hub และ Classic เป็น primary Safety workflow ทั้งคู่; Hub ต้อง compute/persist canonical `scenario.safetyConfig` shape เดียวกับ Classic |
| Fire Mission Processing discipline | ใช้ชื่อ canonical `Fire Mission Processing`, อ่าน [[fire-mission-processing|FMP rule]] ก่อน + verify Ch.9 / Ch.1 / Ch.5 |
| M17 Adjust discipline | M17 Adjust แยกจาก Special Correction; backend owns projection; saved/draft preview ต้องผ่าน [[m17adjustfiringmode|M17 Adjust Firing Mode Rule]] |
| Log everything | ห้าม silent edit — ทุก session ลง `log.md` |
| Respect scope | ห้าม drift ไป sibling directory เว้นสั่งชัด |
| Raw is immutable | ห้ามแก้ `TC/raw/` |

## Frontend Reactivity & UX — SOP

มาตรฐานทุก frontend panel/component (mandatory เว้น override ชัด)

### Display Surface Lock
- งาน UI/display, responsive browser, modal/table/chart overflow, หรือ API output ที่กระทบสิ่งที่ user เห็น ต้องอ่าน [[responsive-web|Responsive Web Rule]] ก่อน
- ก่อนออกแบบ/แก้จริง ต้องล็อกว่าแสดงผลที่ route/page/modal/panel ไหน, role ใดใช้, รองรับ Desktop/Mobile/Tablet แบบใด, และจุดใดห้ามเปลี่ยน backend/payload/permission/workflow
- ถ้า user ระบุ surface ชัดแล้ว ให้สรุป assumption สั้น ๆ แล้วทำต่อ; ถ้าไม่ชัดและกระทบ layout/interaction ให้ถามก่อน

### Design Change Parity
- งานปรับ design, color, typography, hover/focus/pressed/disabled state หรือ component interaction ให้ถือเป็น cross-surface change โดยปริยาย: ต้องตรวจ HUB, DUAL และ surface ที่ใช้ component/semantic เดียวกัน พร้อม Desktop, Tablet, Mobile, portrait/landscape ที่เกี่ยวข้อง และ Day/Night ก่อนส่งงาน
- ห้ามแก้เฉพาะ screenshot, viewport หรือ mode ที่ผู้ใช้ยกตัวอย่างเมื่อ selector/component เดียวกันถูกใช้ที่อื่น; ถ้าจงใจจำกัด scope ต้องระบุข้อยกเว้นและเหตุผลไว้ใน implementation/log
- ใช้ shared semantic token/class เป็นค่าเริ่มต้น และเพิ่ม responsive/theme override เฉพาะเมื่อ geometry หรือ contrast จำเป็นต้องต่าง; interaction บน touch ต้องไม่พึ่ง hover และ focus-visible/disabled semantics ต้องยังอยู่ครบ

### Primary Computation Feedback
- `PRIMARY COMPUTATION` ใช้ state machine ร่วมของ HUB/DUAL: โหลด Firing Table จริงเป็น `COMPUTING` + cyan `#67E8F9` border pulse, ผลคำนวณใหม่สำเร็จเป็น `UPDATED` + neon-green flash ชั่วครู่, Fire Order ที่พร้อมใช้งานเป็น `READY` + neon-green cue คงที่ และ EOM/error เป็นแดง
- ห้ามสร้างสถานะ `COMPUTING` ปลอมให้ synchronous calculation; การเปลี่ยน input ที่คำนวณจบทันทีต้องข้ามไป `UPDATED`. DUAL MIRROR ไม่แสดง transient compute ของตนเอง แต่ยังแสดง lifecycle `READY/EOM` จาก issued state
- ข้อความ/กรอบ panel ของ `UPDATED` ยังเป็น feedback ชั่วคราว แต่เมื่อคำนวณสำเร็จแล้ว block ผลลัพธ์ firing data ที่ active ต้อง latch neon-green surface/border glow ไว้โดยไม่จางกลับ จนเปลี่ยน Mission/Firing Point/Firing Unit, กลับสู่ required/incomplete state หรือเข้าสู่ EOM/error semantic; glow อยู่ที่ surface/border เท่านั้นและห้ามใช้ text glow
- สถานะต้องมีข้อความและ icon/shape ร่วมกับสี, ไม่ใช้ full-panel fill, ไม่ใช้ text glow และภายใต้ `prefers-reduced-motion` ต้องคงสี/ข้อความแต่หยุด animation. Firing-data yellow semantic ยังคงแยกจาก green READY lifecycle
- Gunline `READY` ใช้ neon-green border และตัวอักษรเขียวแบบคมโดยไม่มี text glow. ใน CFF/TGT list ค่า warning order/location method เช่น `FFE`/`GRD` ใช้ green text แบบไม่มี text glow; record ที่เลือกยังใช้ neon-green fill + black foreground ตาม selection semantic

### Typography System
- งานที่แตะ font, font-size, density, label/value contrast, badge, table, modal, responsive readability, chart label, canvas label, หรือ SVG label ต้องอ่าน `fontset.md` และ [[fontset|FDC Font Set]] ก่อน
- ใช้ Chakra Petch เท่านั้น: Thai/mixed UI, English tactical labels, numeric values, canvas/SVG/chart labels ใช้ stack เดียวกัน พร้อม tabular figures สำหรับตัวเลข
- ห้ามเพิ่ม font family ใหม่หรือกลับไปใช้ IBM Plex, `Orbitron`, `JetBrains Mono`, generic `monospace`, หรือ arbitrary text size โดยไม่อัปเดต fontset root/wiki ก่อน

### Real-Time Reactivity (no save required)
- input change ใด ๆ (reg correction, met message, battery, QE, altitude) → re-compute ทันที ไม่ต้อง save
- pattern: `useEffect` + 350 ms debounce watch input state → `handleCompute({ silent: true })`
- viewing `activeRecord` แล้วเปลี่ยน toolbar input → `initLiveStateFromRecord()` clone record→live state, set `diverged = true`, auto-compute; `displayResult` สลับจาก record ไป live `computeResult`
- `diverged` reset เมื่อ `activeRecord` เปลี่ยน หรือ `resetSignal` fire

### Cascading Updates
- upstream เปลี่ยน (target alt → VI → SI → QE → Adj QE → Met Line No) ต้อง cascade ทุก downstream อัตโนมัติ ไม่ต้องกด Compute/Save

### Numeric Input UX
- numeric input ต้องเป็นช่องกรอกตัวเลขเท่านั้น ห้ามแสดง native spinner/stepper ปุ่มเพิ่มลด เว้น user สั่งเฉพาะจุด
- global CSS ใน `frontend/src/index.css` ต้องซ่อน `input[type='number']` spin buttons สำหรับ WebKit/Firefox เพื่อให้ทุก panel ใช้ behavior เดียวกัน
- Manual Easting/Northing ต้องใช้ shared `GridCoordinateInput`: รับเฉพาะเลขสูงสุด 4 หลัก และ commit ตอน blur/Enter ด้วยการเติมศูนย์ด้านขวาตาม precision (`7 → 7000`, `73 → 7300`, `735 → 7350`, `0073` คง 4 หลัก). ช่อง optional ว่างได้.
- Backend route ที่รับ manual grid ต้องใช้ parser กลางและตอบ `400 INVALID_GRID_COORDINATE` เมื่อมีอักขระอื่นหรือเกิน 4 integer digits; พิกัด decimal ที่ระบบคำนวณภายในไม่อยู่ใต้การตัด manual input นี้.

### Cell Glow Animation
- หลัง compute สำเร็จ → DA form cells flash เขียว (`fdc-cell-glow`) 10 วินาที
- `@keyframes fdc-cell-glow { 0%,100% { background-color: transparent } 50% { background-color: rgba(122,154,58,0.18); box-shadow: inset 0 0 8px rgba(122,154,58,0.45) } }`
- class `da4200-glow-active` บน scroll wrapper; target descendant `<td>`; `glowActive` state ใน **panel** (ไม่ใช่ sheet), prop ส่งเข้า; `setTimeout(() => setGlowActive(false), 10000)` clear/reset ทุก compute; period 1.1s ease-in-out infinite

### When Adding New Computed Fields
1. compute derived value เป็น `const` ใน panel/component body
2. เพิ่มใน `cellSourceMap` (keyed by DA form field number)
3. ใส่ upstream inputs ใน auto-compute `useEffect` dependency array
4. ไม่มี save step แยก — computation = source of truth

### Firing Plan isolation

- Firing Plan เป็น Scenario planning artifact ของ HUB และต้องตาม [[firing-plan|Firing Plan Rule]]. ห้ามนำ planning snapshot, planning special batch หรือ timeline marker ไปเขียน FireMission, Fire Order, Firing Sheet, Gunline หรือ timed command.
- Metadata text auto-save ด้วย debounce 350 ms; selector/timeline mutation save ทันที. Remote update ระหว่าง draft ต้องเตือนก่อนโหลดทับ.
- Timeline/modal ต้องมี horizontal scroll ภายใน, touch target อย่างน้อย 44px, mobile picker เป็น nested fullscreen และ Day/Night/reduced-motion parity.

## Override Rule

ถ้า user สั่งงานนอก `TC/` ชัดเจน คำสั่งนั้น override default boundary เฉพาะ task นั้น; ไม่มีคำสั่ง → อยู่ใน `TC/`

## ดูเพิ่มเติม / See Also

- [[00-overview|Agentic — Standing Rules Overview]]
- [[shared/five-requirements|Five Requirements]]
- [[../index|FDC Wiki Index]]
