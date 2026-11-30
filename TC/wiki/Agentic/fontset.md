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

## Global Neon Yellow Semantic

- เหลืองนีออนมาตรฐานของระบบใช้ `#FFD400` ผ่าน token เดียว `--fdc-neon-yellow`; foreground บนพื้นเหลืองนีออนใช้ `--fdc-on-neon-yellow` (`#020603`).
- ใช้ค่าเดียวกันแบบ opaque ใน Day/Night และทุก surface ที่อ้างอิง semantic `neon-yellow`; ห้ามสร้าง alias, alpha variant หรือ theme override ของ family นี้.

## Prominent Block Semantic

- คำสั่ง `เน้นเด่น`, `เน้นบล็อก` หรือ `highlight block` หมายถึงการเน้นทั้ง surface ด้วยพื้นเขียวนีออนและ foreground สีดำ ไม่ใช่เปลี่ยนเฉพาะสีข้อความหรือเพิ่ม glow ที่ขอบ.
- ใช้ token `--fdc-prominent-bg`, `--fdc-prominent-fg`, `--fdc-prominent-border`, `--fdc-prominent-glow` และ class กลาง `.fdc-prominent-block`; label, value, icon และ control ภายในต้องใช้สีดำและไม่มี colored text-shadow.
- กฎนี้ใช้เหมือนกันใน Day/Night และต้องคง Chakra Petch. สถานะเชิงความหมาย `danger`, `error`, `required`, `disabled` หรือ EOM ยังใช้สีสถานะของตน เว้นแต่ผู้ใช้สั่งเปลี่ยนสถานะนั้นโดยตรง.
- Binary state `ตัวแก้พิเศษ` ใช้ prominent green surface + black foreground เมื่อ `ON` และ neon red surface + black foreground เมื่อ `OFF`; ต้องคงข้อความ `ON/OFF` และ `aria-pressed` เพื่อไม่สื่อสถานะด้วยสีเพียงอย่างเดียว. Disabled ลด opacity แต่ไม่เปลี่ยนสถานะที่แสดง.
- Block `CHG` ที่มี canonical table/charge selection แล้วต้องใช้ class กลาง `.fdc-charge-selected`: พื้นเขียวนีออนและ foreground สีดำทั้ง block เสมอใน Classic/HUB/DUAL, Day/Night และ editable/locked/issued-read-only. Placeholder หรือ required state ที่ยังไม่มีค่าเลือกจริงคง semantic เดิม.

## Implementation Tokens

Frontend CSS tokens live in `frontend/src/index.css`; Tailwind aliases live in `frontend/tailwind.config.js`; canvas/chart font helpers live in `frontend/src/styles/typography.js`.

Use semantic classes/tokens:

- `font-ui`, `font-th`, `font-en`, `font-condensed`, and `font-numeric` all map to the Chakra Petch stack.
- `font-numeric` additionally enables tabular figures.
- `text-display`, `text-h1`, `text-h2`, `text-h3`, `text-panel-title`, `text-label`, `text-value`, `text-body`, `text-detail`, `text-input`, `text-button`, `text-micro`.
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
