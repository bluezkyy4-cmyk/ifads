# FDC Font Set

> Global typography standard for Fire Direction Center UI and repository work.
> Future frontend additions that touch font, layout density, labels, values, charts, or contrast must follow this file first.

## Font Family Policy

FDC uses Chakra Petch as the approved tactical UI font system. It is the default for Thai, English, numeric data, labels, forms, modals, tables, chart labels, canvas labels, and SVG labels.

| Use | Font stack | Notes |
|---|---|---|
| Thai / mixed UI | `"Chakra Petch", "Noto Sans Thai", Tahoma, Arial, sans-serif` | Default for body, forms, modals, tables, Thai labels, and mixed Thai-English text. |
| English tactical labels | `"Chakra Petch", "Noto Sans Thai", Tahoma, Arial, sans-serif` | Use for short uppercase English labels, headers, mode controls, badges, and compact HUD labels. |
| Numeric values | `"Chakra Petch", "Noto Sans Thai", Tahoma, Arial, sans-serif` + `font-variant-numeric: tabular-nums` | Use for grids, ranges, deflections, elevations, time, coordinates, and table values. |
| Canvas / SVG / chart labels | `"Chakra Petch", "Noto Sans Thai", Tahoma, Arial, sans-serif` | Use the shared frontend helpers/tokens; chart micro labels are larger than the old baseline by 2px. |

Firing Chart POL readout ใช้ `label` สำหรับ title, `micro` สำหรับ metric label และ Chakra Petch numeric `28px` บน desktop (`23px` เมื่อ viewport ไม่เกิน `420px`) สำหรับ Direction/Deflection/Chart Range. หน่วยใช้ `label` และอยู่ baseline เดียวกับค่า; ทุกส่วนต้องไม่มี text glow และห้าม wrap.

Do not add a new font family or reintroduce IBM Plex, `Orbitron`, `JetBrains Mono`, generic `monospace`, or ad hoc imported fonts without updating this file and the root mirror first.

## Type Scale

| Token | Size / line-height / weight | Use |
|---|---|---|
| `display` | `28px / 1.15 / 700` | Page identity and one-off major titles only. |
| `h1` | `24px / 1.2 / 700` | Main page or primary panel title. |
| `h2` | `20px / 1.25 / 700` | Section and modal titles. |
| `h3` | `18px / 1.3 / 600` | Subsection titles and dense group headings. |
| `panel-title` | `16px / 1.15 / 700` | HUB panel headers and sidebar group headers. |
| `label` | `14px / 1.25 / 600` | Field labels, table headings, compact all-caps English labels. |
| `value` | `17px / 1.25 / 600-700` | Firing data, status values, coordinates, computed outputs. |
| `body` | `16px / 1.45 / 400-500` | Normal UI text, modal body, table details, and supporting copy. |
| `detail` | `15px / 1.35 / 400-500` | Helper text, dense table details, secondary metadata. |
| `input` | `18px / 1.35 / 500` | Inputs, selects, textareas, dropdowns. |
| `button` | `16px / 1.2 / 600` | Header actions, modal actions, segmented controls, toggles. |
| `micro` | `11px / 1.15 / 600` | Canvas, SVG, chart, grid micro labels only. No normal UI body text below `label`. |

Thai text must not use aggressive letter spacing. English all-caps labels may use small tracking only when short and operational, such as `HUB`, `FDC`, `MET`, `FP`, `QE`, or `DEFLECTION`.

## Typography Principles

- Hierarchy comes from size, weight, spacing, and contrast; color alone is not hierarchy.
- Dense FDC surfaces favor scanability over decoration: labels are quiet, values are strong, actions are explicit.
- Numeric data uses tabular figures to keep columns stable during recompute and live updates.
- Thai and English share one family for tactical consistency; preserve Thai legibility with adequate line-height and restrained tracking.
- Larger UI text should improve field recognition without changing workflow geometry unless text overflow is visible.
- Prefer wrapping over truncation unless the component is a fixed-format HUD cell. If truncating, preserve a tooltip or full value elsewhere.

## Military UI Direction

The visual direction is disciplined, tactical, operational, and low-noise. Use compact headers, restrained capitalization, clear separation between command labels and firing values, and high confidence value states. Avoid ornamental display fonts, excessive glow, low-contrast olive-on-green text, and decorative typography that slows reading.

U.S. Army typography guidance is used as inspiration only. Official Army guidance references the U.S. Army font or Arial, but the U.S. Army font is distributed through the Army Brand Portal and is not embedded here. Chakra Petch is the open-source tactical substitute for this application.

## Contrast Rules

| Pair | Rule |
|---|---|
| Label on dark panel | Muted but readable; target contrast at least 4.5:1 when label is operationally required. |
| Value on dark panel | Higher contrast than label; values should be the fastest text to scan in a panel. |
| Fill value | Background tint must not reduce foreground readability; use border/icon/text cues in addition to color. |
| Status / warning | Do not rely on color alone. Include text, border, and where useful an icon or shape cue. |
| Disabled | Reduce prominence without making text unreadable; disabled controls still need visible structure. |

Minimum target: WCAG AA 4.5:1 for normal text, 3:1 for large text or non-critical chrome.

## Global Yellow Family Semantic

- ตระกูลสีเหลืองใช้ scale กลาง `50 #FFFBE6`, `100 #FFF3B0`, `200 #FFE56B`, `300 #FFDC33`, `400 #FFD400`, `500 #D9B400`, `600 #B08F00`, `700 #806800`, `800 #594800`, `900 #332900`, `950 #1F1900`; foreground บน accent ใช้ `#020603`.
- ห้ามใช้ shade ดิบใน component ตามใจชอบ ให้ใช้ semantic `yellow-text`, `yellow-value`, `yellow-border`, `yellow-surface`, `yellow-surface-raised`, `yellow-focus`, `yellow-accent`, `yellow-accent-hover`, `yellow-accent-pressed` และ `on-yellow`.
- Night ใช้ text/value ที่ shade `100/200` กับ border/surface `700/950`; Day ใช้ text/value `800/700` กับ border/surface `600/50`. Accent หลักคง `400` ทั้งสอง theme เพื่อรักษา identity.
- Alpha อนุญาตเฉพาะ glow, grid, wash, overlay และ state layer: glow Night ไม่เกิน `0.28`, Day ไม่เกิน `0.18`; wash/grid ปกติ `0.06–0.12`; state layer ที่ไม่ critical ไม่เกิน `0.20`. Text, CTA และ critical border ต้อง opaque.
- สีเขียวสำเร็จ เช่น `#ACF03E` ต้องคงเป็น semantic success/prominent green และห้ามแทนด้วยตระกูลเหลือง เพราะใช้คนละความหมายและต้องแยกกันทางสายตา.

## Prominent Block Semantic

- คำสั่ง `เน้นเด่น`, `เน้นบล็อก` หรือ `highlight block` หมายถึงการเน้นทั้ง surface ด้วยพื้นเขียวนีออนและ foreground สีดำ ไม่ใช่เปลี่ยนเฉพาะสีข้อความหรือเพิ่ม glow ที่ขอบ.
- ใช้ token `--fdc-prominent-bg`, `--fdc-prominent-fg`, `--fdc-prominent-border`, `--fdc-prominent-glow` และ class กลาง `.fdc-prominent-block`; label, value, icon และ control ภายในต้องใช้สีดำและไม่มี colored text-shadow.
- กฎนี้ใช้เหมือนกันใน Day/Night และต้องคง Chakra Petch. สถานะเชิงความหมาย `danger`, `error`, `required`, `disabled` หรือ EOM ยังใช้สีสถานะของตน เว้นแต่ผู้ใช้สั่งเปลี่ยนสถานะนั้นโดยตรง.
- Binary state `ตัวแก้พิเศษ` ใช้ prominent green surface + black foreground เมื่อ `ON` และ neon red surface + black foreground เมื่อ `OFF`; ต้องคงข้อความ `ON/OFF` และ `aria-pressed` เพื่อไม่สื่อสถานะด้วยสีเพียงอย่างเดียว. Disabled ลด opacity แต่ไม่เปลี่ยนสถานะที่แสดง.
- Block `CHG` ที่มี canonical table/charge selection แล้วต้องใช้ class กลาง `.fdc-charge-selected`: พื้นเขียวนีออนและ foreground สีดำทั้ง block เสมอใน Classic/HUB/DUAL, Day/Night และ editable/locked/issued-read-only. Placeholder หรือ required state ที่ยังไม่มีค่าเลือกจริงคง semantic เดิม.
- ปุ่มเลือกหน่วยยิงที่ใช้ร่วมกันใน HUB/DUAL แยก required state ชัดเจน: เมื่อยังไม่เลือกให้แสดง `เลือกหน่วยยิง` บนพื้นแดงนีออน/foreground สีดำ; เมื่อเลือกแล้วใช้พื้นเขียวนีออน/foreground สีดำและแสดงชื่อหน่วย. MIRROR read-only ต้องสะท้อนสีสถานะเดียวกันโดยไม่ทำให้ control ดูกดได้.

## Navigation Selection Semantic

- Navigation, tab, segmented control และ action ปกติที่กำลัง hover/selected/active ใช้ neon-green family แทน yellow family เพื่อแยก interaction state ออกจาก firing data, HOLD และ warning. Active ต้องคงข้อความ/ไอคอนหรือ `aria-pressed`/`aria-selected` ร่วมกับสี.
- ใช้ token `--fdc-nav-active-bg`, `--fdc-nav-active-bg-strong`, `--fdc-nav-active-fg`, `--fdc-nav-active-border`, `--fdc-nav-active-glow`, `--fdc-nav-hover-bg` และ `--fdc-nav-hover-text`; active แบบเต็มพื้นใช้ foreground สีดำ ส่วน hover แบบ tint ใช้ข้อความเขียวสว่าง.
- กฎนี้ครอบคลุม App Header ของ HUB/DUAL, Classic sidebar, display mode, Unit Detail tabs, CFF/TGT switch, HUB preview switch และ Admin status tabs ทั้ง Day/Night. `Hip Shoot` เป็น primary operational action ในกลุ่มนี้และใช้ full neon-green surface ทั้ง HUB/DUAL.
- Record ที่เลือกใน CFF/TGT LIST ใช้ full neon-green surface + black foreground โดยไม่มี yellow glow; record ที่ยังไม่เลือกใช้ green tint เฉพาะ hover/focus และต้องคง `aria-current` เพื่อประกาศสถานะ.
- Observer CFF drawer ใช้ selection semantic เดียวกัน: selected record เป็น neon-green/black, `FIRE ORDER ISSUED` เป็น green/black และ `EOM` เป็น neon-red/black. Modal `การปฏิบัติต่อไป` ใช้ข้อความสว่างบนตัวเลือกที่ยังไม่เลือก, green/black เมื่อเลือก action ปกติ และ red/black เมื่อเลือก `จบภารกิจ`.
- Special Correction source ที่เลือก, `FIRE DATA` และ Apply-ready ใช้ full neon-green surface + black foreground; source ที่ applied แต่ไม่ได้เลือกใช้ green tint และประกาศ `APPLIED` ผ่าน accessible name. แถบรายปืน `NEED APPLY` ใช้ tactical-green surface, green status text แบบไม่เรืองแสง และ theme-aware cyan/yellow เฉพาะ firing-data value; ห้ามใช้ yellow fill ครอบทั้งแถบ. Yellow ใน panel นี้คงไว้เฉพาะ firing-data value/warning ที่ไม่ใช่ปุ่ม interaction.
- Precision Registration detail modal ใช้ tactical-green surface, green frame/divider/title/label และ neon-green สำหรับ segmented selection กับปุ่มบันทึก; ค่า worksheet คง yellow semantic แต่ Lazy Z ใช้ข้อมูลหลักสีเขียวนีออน ข้อความผลต่างและเส้นสีขาวบนพื้น tactical-dark. กฎเดียวกันใช้กับ HUB/DUAL, Day/Night และทุก responsive consumer โดยไม่มี text glow.
- CORRECTION summary panel ของ HUB/DUAL ใช้หัวข้อไทย `ตัวแก้` และให้สีข้อความ/ไอคอนเหมือนหัวข้อ `SAFETY-T`; พื้น header ใช้ tactical-green shade ที่เข้มกว่า raised surface เล็กน้อยทั้ง Day/Night. Selector record ใช้พื้นเขียวนีออน ตัวอักษรดำ จัดข้อความกึ่งกลาง และไม่มี dropdown chevron โดยยังคง native select behavior กับ focus-visible. tactical-green surface ต่อเนื่องทั้ง metadata, Lazy Z และ correction factors พร้อม outer border สีเดียวกับกรอบมาตรฐานของ SAFETY-T ผ่าน shared panel-border token โดยไม่มี corner frame หรือ glow. Registration metadata ใช้หัวข้อไทย `ประเภท / หมู่วันเวลา / หมายเลขเป้าหมาย` สีเขียวนีออน และข้อมูล `ยิงหาหลักฐานประณีต / DTG / Target Number` สีขาวบนพื้น tactical-dark ทั้ง Day/Night. Lazy Z ใช้ข้อมูลหลักสีเขียวนีออน ข้อความผลต่างและเส้นสีขาวบนพื้น tactical-dark โดยไม่มีกรอบของตัวเอง และรับพื้นที่คืนจาก DELETE ที่ตัดออกโดยไม่เปลี่ยน panel geometry; RK/TK/DK ใช้กรอบรวมสีเขียวปกติเพียงชั้นเดียวกับ divider บาง ห้ามมีกล่องย่อยหรือ glow และสูง `26px` เท่ากันทั้งสามช่อง. CORRECTION summary ไม่แสดง DELETE. Snapshot SVG ที่แสดงผ่าน image ต้องมี standalone palette และห้ามพึ่ง CSS variable จาก document; legacy SVG ต้อง normalize ตอนแสดงโดยไม่แก้ persisted record.
- ปุ่ม action ที่มี semantic ประจำอยู่แล้วต้อง hover ภายใน family เดิม: edit/information = blue, save/positive = green, destructive/cancel/Fire Order = red และ neutral = olive/neutral; ห้าม selector กลางทับทุกปุ่มเป็น yellow หรือ green. กฎเดียวกันต้องใช้ทั้ง HUB/DUAL, Day/Night และทุก responsive device.
- Firing Point action ใช้คำไทยและ semantic คงที่: `แก้ไข` ใช้ blue family, `ใช้งาน` ใช้ green outline/tint และ `ใช้งานอยู่` ใช้ full neon-green surface + black foreground. Row hover ห้ามเปลี่ยน action เหล่านี้กลับเป็น yellow.
- Danger/error/EOM คง red semantic; warning/HOLD และ firing-data yellow emphasis คง yellow semantic. ห้ามเปลี่ยนสีเหล่านี้เป็นเขียวเพียงเพื่อให้หน้าจอเหมือนกัน.

## Primary Computation Thai Control Row

- Control row บนสุดใช้คำไทย `หน่วยยิง`, `ส่วนบรรจุ`, `มุมยิง`, `ชนิดกระสุน`, `ชนวน`, `ตัวแก้พิเศษ`; ค่า charge ใช้รูปแบบไทย `บจ. N`, โดย `CHG 3P`/`CHG 4P` แสดงเป็น `บจ. 3+`/`บจ. 4+`, และ binary value ใช้ `เปิด/ปิด`.
- เมื่อ `หน่วยยิง` อยู่ภายนอก panel และ control ภายในถูกซ่อน ต้องกระจาย control ที่เหลือ 5 ช่องเต็มความกว้าง panel เท่ากัน ห้ามเหลือ grid track ว่างด้านขวา. ค่าในแต่ละ control จัดกึ่งกลางกล่อง และ HUB/DUAL, editable/read-only, Day/Night ต้องใช้ wording กับ state เดียวกัน.
- หลังเลือกส่วนบรรจุแล้ว บล็อกตัวแก้ใน `PRIMARY COMPUTATION` ต้องใช้ prominent neon-green/black ชุดเดียวกันตั้งแต่ `ไม่ใช้ตัวแก้` จนถึง record ตัวแก้ที่เลือก และแถว `RK/TK/DK` ที่ active ต้องใช้ semantic เดียวกันทั้ง HUB/DUAL, CONTROL/MIRROR และ Day/Night; ห้ามลดเหลือเพียง green tint หรือใส่ text glow.

## Computation and Readiness Feedback

- `PRIMARY COMPUTATION` ใช้ cyan `#67E8F9` เฉพาะ actual loading (`COMPUTING`), neon green เฉพาะ success/ready (`UPDATED`/`READY`) และ red สำหรับ EOM/error. Firing-data value ยังคงใช้ yellow semantic เพื่อแยกข้อมูลยิงออกจาก lifecycle.
- หลัง compute สำเร็จ ข้อความ `UPDATED` หายได้ตาม transient feedback แต่ block firing-data output ที่ active ต้องคง neon-green surface/border glow ไว้จน context เปลี่ยนหรือข้อมูลไม่พร้อม โดยตัวอักษรต้องคมและไม่มี text glow; HUB/DUAL และ Day/Night ใช้กฎเดียวกัน.
- State text ต้องเป็น Chakra Petch แบบคมและมี icon/label ร่วมกับสี; ห้ามใส่ text-shadow. Animation อยู่ที่ border/surface glow เท่านั้นและต้องปิดภายใต้ `prefers-reduced-motion`.
- Gunline `READY` ใช้ neon-green border + green text ไม่มี text glow. CFF list ค่า warning order/location method เช่น `FFE` และ `GRD` ใช้ green text ไม่มี text glow; selected record ยังคง black foreground บน green fill.
- Day theme ใช้ green/cyan tone ที่เข้มพอให้ผ่าน contrast แทนการบังคับ neon light tone บนพื้นสว่าง แต่ semantic และข้อความสถานะต้องเหมือน Night.

## Waiting, Hierarchy, and Divider Semantics

- Empty/waiting state ภายใน panel เช่น `SELECT FIRING POINT`, Safety-T wait และ Fire Mission Processing wait ไม่ใช่ warning/firing data: ห้ามใช้ yellow surface. ใช้ shared `--fdc-waiting-*` tactical-green surface, green border, green title และ muted-green description; Day ใช้ tonal green ที่อ่านได้. ปุ่ม required `เลือกหน่วยยิง` ใช้ red semantic ตามกฎ Prominent Block ด้านบน ไม่ใช่ waiting surface.
- Empty-state block ต้อง stretch เต็ม body ของ panel ทั้ง HUB/DUAL และข้อความภายในใช้พื้นที่เต็มแผงโดยไม่ถูกบีบเป็น card แคบ. ขนาดหน้าจอเปลี่ยนได้เฉพาะการ wrap/padding ไม่เปลี่ยน semantic สี.
- FDC hierarchy station node ใช้ dark/tonal green surface แยกระดับด้วย green accent edge; hover/focus/selected เพิ่ม green tint + border โดยไม่เติมเหลืองทึบ. Title, Unit และ Owner ต้องคง contrast และสถานะ selected ใช้ `aria-pressed` ร่วมกับสี.
- Selected navigation card บน neon-green surface เช่น UNIT DETAIL ต้องใช้ black foreground กับ label/title/description/count/icon ทุกชั้น; ห้ามให้ descendant olive/white override จน contrast ไม่สม่ำเสมอ.
- Hover/focus ของ select และ dropdown ปกติใช้ green tint ใน family เดิม ไม่ใช้ yellow fill. Yellow hover สงวนเฉพาะ control ที่มี warning/HOLD/firing-data semantic จริง.
- เส้นแบ่ง cell ใน CFF/Target summary ใช้ border เหลืองนีออน opaque `1px` เพียงเส้นเดียว; ห้ามวาง glyph `|`, pseudo-element หรือ border ซ้อนทับเส้นเดิม. เมื่อ responsive stack ให้เปลี่ยนเป็นเส้นแนวนอน `1px` เดียว.

## Implementation Tokens

Frontend CSS tokens live in `frontend/src/index.css`; Tailwind aliases live in `frontend/tailwind.config.js`; canvas/chart font helpers live in `frontend/src/styles/typography.js`.

Use semantic classes/tokens:

- `font-ui`, `font-th`, `font-en`, `font-condensed`, and `font-numeric` all map to the Chakra Petch stack.
- `font-numeric` additionally enables tabular figures.
- `text-display`, `text-h1`, `text-h2`, `text-h3`, `text-panel-title`, `text-label`, `text-value`, `text-body`, `text-detail`, `text-input`, `text-button`, `text-micro`.
- Yellow family ใช้ CSS variables `--fdc-yellow-*`, Tailwind aliases `fdc-yellow-*`, และ canvas resolver ใน `frontend/src/styles/yellowPalette.js`; navigation selection ใช้ `--fdc-nav-*` ซึ่ง alias ไปยัง prominent neon-green family. ห้ามคืน token monolithic เดิมหรือเพิ่ม auto-fix ที่เดาบทบาทสีจาก hue เพียงอย่างเดียว.
- Do not use custom typography utilities inside `@apply`; define CSS variables or explicit utility classes in `@layer utilities`.

## Migration Checklist

- Remove IBM Plex, `Orbitron`, and `JetBrains Mono` from UI imports, Tailwind aliases, inline styles, CSS, and canvas font strings.
- Replace `font-mono` with `font-numeric`; replace `font-orbitron` with `font-condensed`.
- Replace arbitrary pixel text utilities with semantic text tokens.
- Keep canvas/SVG/chart labels on approved font helpers or CSS variables.
- Verify HUB, Classic, CFF, Met Correction, Safety, Firing Table, modals, tables, badges, toasts, and responsive states.

## References

- Chakra Petch is available through Google Fonts under open font licensing and supports the tactical Thai/English direction for this UI.
- U.S. Army/USACE public guidance allows Arial or the official U.S. Army font for Army communication products; this project does not embed official Army font assets.
