---
tags: [agentic, overview, hub]
source: TC-3-09.81
---

# Agentic — Program Standing Rules (Overview)

Hub ของ **standing-rule layer** ของโปรแกรม FDC layer นี้คือกฎ operating/program ที่ต้องอ่านก่อนแตะ code (เทียบกับ doctrine layer `TC-3-09.81/`) ทุก page mirror/dedup จาก root standing-rule files และ wikilink เข้า doctrine wiki

> **โครงสร้าง 2 ชั้น:**
> - **Root files** (`FireOrder.md`, `SafetyRule.md`, ...) = operational triggers และ source-of-truth ที่ต้องอ่านก่อนแก้ code
> - **Agentic wiki** (page นี้และลูก) = navigable, de-duplicated, Obsidian-linked mirror; `shared/` pages คือ canonical statement ของกฎที่เคยซ้ำหลายไฟล์

## Schema

- [[schema|Agentic Schema]] — FDO role, repository scope, directory structure, wiki conventions, workflows (INGEST/QUERY/LINT), FDO Standing Orders, Frontend SOP (deduped จาก `CLAUDE.md` ≈ `AGENTS.md`)

## Planning / Development Direction

- [[system-development-approach|System Development Approach — Session Notes]] — บันทึกข้อสรุป Session สำหรับแนวทางพัฒนาระบบ, Big Picture, architecture direction และ Obsidian Wiki check protocol
- [[gunapp|Gun App — Phase 2A]] — บันทึกเฉพาะของเครื่องปืน/Gun App, FP modal, Target List, READY/HOLD/FIRE และ dev watcher

## Document Authoring Rules

- [[docx-formatting-rules|DOCX Formatting Rules]] — กฎบังคับก่อนร่าง/แก้ไข/ส่งออก `.docx` ในโปรเจกต์: รูปแบบ Proposal, ภาษาไทยและ Complex Script, บรรทัดว่าง, เลขหน้า และข้อยกเว้นรายงานประเมิน

## Standing Rules (mirror pages)

| Page | Root file | หัวข้อ |
|---|---|---|
| [[fire-order]] | `FireOrder.md` | Fire Order 10 elements, MTO, gap assessment ตาม Five Requirements |
| [[fire-mission-processing]] | `FireMissionProcessing.md` | mission workflow, Primary Computation correction state, cleanup rules |
| [[m17adjustfiringmode]] | `m17adjustfiringmode.md` | HUB M17 Adjust, backend projection, Record of Fire draft preview, MissionRound lifecycle |
| [[antpq36adjustfiringmode]] | `antpq36adjustfiringmode.md` | AN/TPQ-36 burst-grid Adjust Fire, GTL reverse correction, MissionRound lifecycle |
| [[hipshoot]] | `hipshoot.md` | Hip Shoot FP mode, emergency occupation self-location, back-direction solve, Safety activation side effects |
| [[firing-sheet]] | `firingsheet.md` | แผ่นบันทึกการยิง: cell mapping, underline, repeat fire, adjust count |
| [[cleardata]] | `cleardata.md` | Clear Data / DB bloat audit, stale worksheet, cleanup owner map |
| [[correction-choice]] | `CorrectionChoice.md` | UI ช่องเลือกค่าตัวแก้ (L/R circling) |
| [[metsection]] | `metsection.md` | Met Correction button, Met Message, Concurrent/Subsequent/Met+VE records |
| [[firetableimport]] | `firetableimport.md` | Firing Table CSV import, Table G Curve, Table J source-column correction |
| [[rounding-rule]] | `ROUNDING_RULE.md` | Round Half to Even (Banker's Rounding) |
| [[dtg]] | `DTG.md` | Date Time Group `DDTTTTMMYY` |
| [[safety/safety-rule]] | `SafetyRule.md` | Safety UI/corridor/diagram + [[safety/changelog\|change log]] |

## Shared Canonical Rules (dedup targets)

กฎที่เคยซ้ำหลาย root file รวมเป็น page เดียว แต่ละ page มี `> Duplicated in:` list:

| Shared page | เคยซ้ำใน |
|---|---|
| [[shared/five-requirements]] | `AGENTS.md`, `CLAUDE.md`, `FireOrder.md` |
| [[shared/unit-to-fire-mapping]] | `Ammocount.md`, `FireOrder.md`, `firingsheet.md` |
| [[shared/ammo-count]] | `Ammocount.md`, `firingsheet.md`, `FireMissionProcessing.md` |
| [[shared/issue-snapshot]] | `FireOrder.md`, `FireMissionProcessing.md`, `firingsheet.md` |
| [[shared/target-number]] | `FireMissionProcessing.md`, `firingsheet.md`, `FireOrder.md` |
| [[shared/element-discipline]] | `FireOrder.md`, `FireMissionProcessing.md`, `firingsheet.md` |

## Relationship Map

```text
                     [[shared/five-requirements]]
                              │ (governs all)
        ┌─────────────────────┼─────────────────────┐
   [[fire-order]] ◄────► [[fire-mission-processing]] ◄────► [[firing-sheet]]
        │  │  │                │                          │   │
        │  │  └─ [[shared/element-discipline]] ───────────┘   │
        │  └──── [[shared/issue-snapshot]] ──────────────────┤
        └─────── [[shared/target-number]] ───────────────────┤
                 [[shared/unit-to-fire-mapping]] ◄── [[shared/ammo-count]]
                                                            │
   [[correction-choice]]   [[metsection]]   [[rounding-rule]] ──► [[m17adjustfiringmode]]
          │                       │                         └────► [[safety/safety-rule]]   [[dtg]]
          [[hipshoot]] ─────────────► [[safety/safety-rule]]
   [[alert]] ──► [[fire-mission-processing]] + [[responsive-web]]
```

## เชื่อมกับ Doctrine Wiki

- [[../index|FDC Wiki Index]] — master catalog
- [[../TC-3-09.81/00-overview|TC 3-09.81 Overview]] — primary doctrine
- [[../TC-3-09.81/ch01-gunnery-problem|Ch.1 Five Requirements]]
- [[../TC-3-09.81/ch05-fire-mission-messages|Ch.5 Fire Mission Messages]]
- [[../TC-3-09.81/ch09-fire-mission-processing|Ch.9 Fire Mission Processing]]
- [[../TC-3-09.81/ch14-safety|Ch.14 Safety]]
- [[../log|Change Log]]
