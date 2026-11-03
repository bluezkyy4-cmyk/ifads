from pathlib import Path
import json
from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_CELL_VERTICAL_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn

ROOT = Path(__file__).resolve().parent
DATA = json.loads((ROOT / 'report-content.json').read_text())
OUT = ROOT / 'FDC_Software_Innovation_Report.docx'
FONT = 'TH Sarabun New'

def set_font(obj, size, bold=False):
    obj.font.name = FONT
    obj.font.size = Pt(size)
    obj.font.bold = bold
    obj.font.color.rgb = RGBColor(0, 0, 0)
    rpr = obj._element.get_or_add_rPr()
    rf = rpr.find(qn('w:rFonts'))
    if rf is None:
        rf = OxmlElement('w:rFonts')
        rpr.insert(0, rf)
    for tag in ('ascii', 'hAnsi', 'eastAsia', 'cs'):
        rf.set(qn('w:' + tag), FONT)
    for tag in ('asciiTheme', 'hAnsiTheme', 'eastAsiaTheme', 'cstheme'):
        rf.attrib.pop(qn('w:' + tag), None)
    for tag, val in [('szCs', str(round(size * 2))), ('lang', None)]:
        el = rpr.find(qn('w:' + tag))
        if el is None:
            el = OxmlElement('w:' + tag)
            rpr.append(el)
        if val is not None:
            el.set(qn('w:val'), val)
        else:
            el.set(qn('w:val'), 'th-TH')
            el.set(qn('w:eastAsia'), 'th-TH')
            el.set(qn('w:bidi'), 'th-TH')
    if bold:
        el = OxmlElement('w:bCs')
        rpr.append(el)

doc = Document()
sec = doc.sections[0]
sec.page_width = Inches(8.5)
sec.page_height = Inches(11)
sec.top_margin = Inches(0.8)
sec.bottom_margin = Inches(0.75)
sec.left_margin = Inches(0.9)
sec.right_margin = Inches(0.9)
sec.header_distance = Inches(0.32)
sec.footer_distance = Inches(0.3)

for name, size, bold in [('Normal',16,False), ('Title',28,True), ('Subtitle',19,False),
                         ('Heading 1',20,True), ('Heading 2',17,True), ('Caption',14,False)]:
    style = doc.styles[name]
    set_font(style, size, bold)
    pf = style.paragraph_format
    pf.space_before = Pt(0)
    pf.space_after = Pt(6)
    pf.line_spacing = 1.1
    pf.widow_control = True
    if name.startswith('Heading'):
        pf.keep_with_next = True
        pf.space_before = Pt(14 if name == 'Heading 1' else 8)
        pf.space_after = Pt(5)
    if name == 'Normal':
        pf.first_line_indent = Inches(0.26)

# Remove theme-level title residue and retain plain black headings.
for name in ['Title','Subtitle','Heading 1','Heading 2']:
    ppr = doc.styles[name]._element.find(qn('w:pPr'))
    if ppr is not None:
        for el in list(ppr):
            if el.tag in (qn('w:pBdr'), qn('w:shd')):
                ppr.remove(el)

sec.different_first_page_header_footer = True
hp = sec.header.paragraphs[0]
hp.paragraph_format.first_line_indent = Inches(0)
hp.paragraph_format.space_after = Pt(0)
r = hp.add_run('Fire Direction Center     รายงานนวัตกรรมด้านซอฟต์แวร์')
set_font(r, 12)

for footer in (sec.footer, sec.first_page_footer):
    fp = footer.paragraphs[0]
    fp.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    fp.paragraph_format.first_line_indent = Inches(0)
    fp.paragraph_format.space_after = Pt(0)
    r = fp.add_run('หน้า ')
    set_font(r, 12)
    fld = OxmlElement('w:fldSimple')
    fld.set(qn('w:instr'), 'PAGE')
    fr = OxmlElement('w:r')
    ft = OxmlElement('w:t')
    ft.text = '1'
    fr.append(ft)
    fld.append(fr)
    fp._p.append(fld)

def paragraph(text, style=None):
    p = doc.add_paragraph(text, style=style)
    if style:
        p.paragraph_format.first_line_indent = Inches(0)
    return p

def table(block):
    t = doc.add_table(rows=1, cols=len(block['headers']))
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    t.autofit = False
    widths = [w / sum(block['widths']) * 6.7 for w in block['widths']]
    for c,w in zip(t.columns, widths):
        c.width = Inches(w)
    pr = t._tbl.tblPr
    borders = OxmlElement('w:tblBorders')
    for side in ('top','left','bottom','right','insideH','insideV'):
        e = OxmlElement('w:'+side)
        e.set(qn('w:val'),'single')
        e.set(qn('w:sz'),'5')
        e.set(qn('w:color'),'D9D9D9')
        borders.append(e)
    pr.append(borders)
    margin = OxmlElement('w:tblCellMar')
    for side, val in [('top',90),('bottom',90),('left',115),('right',115)]:
        e = OxmlElement('w:'+side)
        e.set(qn('w:w'),str(val))
        e.set(qn('w:type'),'dxa')
        margin.append(e)
    pr.append(margin)
    rows = [block['headers']] + block['rows']
    for ri, texts in enumerate(rows):
        row = t.rows[0] if ri == 0 else t.add_row()
        trpr = row._tr.get_or_add_trPr()
        no_split = OxmlElement('w:cantSplit')
        trpr.append(no_split)
        if ri == 0:
            repeat = OxmlElement('w:tblHeader')
            trpr.append(repeat)
        for ci,(c,txt) in enumerate(zip(row.cells,texts)):
            c.width = Inches(widths[ci])
            c.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
            tcpr = c._tc.get_or_add_tcPr()
            shading = OxmlElement('w:shd')
            shading.set(qn('w:fill'), 'DFE8EE' if ri == 0 else 'FFFFFF')
            tcpr.append(shading)
            p = c.paragraphs[0]
            p.paragraph_format.first_line_indent = Inches(0)
            p.paragraph_format.space_before = Pt(0)
            p.paragraph_format.space_after = Pt(1)
            p.paragraph_format.line_spacing = 1.05
            if ri == 0:
                p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            p.paragraph_format.keep_with_next = (ri == 0)
            r = p.add_run(txt)
            set_font(r,15,ri==0)
    spacer = doc.add_paragraph()
    spacer.paragraph_format.space_after = Pt(3)
    spacer.paragraph_format.space_before = Pt(0)
    spacer.paragraph_format.line_spacing = 1
    r = spacer.add_run('')
    set_font(r,3)

for text,style in [(DATA['title'],'Title'),(DATA['subtitle'],'Subtitle'),(DATA['description'],None)]:
    p=paragraph(text,style)
    p.paragraph_format.first_line_indent = Inches(0)
    p.paragraph_format.keep_with_next = True
    if style == 'Title':
        p.paragraph_format.space_after = Pt(2)

p=paragraph('ข้อมูลประกอบรายงาน ณ วันที่ ' + DATA['date'])
p.paragraph_format.first_line_indent = Inches(0)
p.paragraph_format.space_after = Pt(14)
for r in p.runs:
    set_font(r,14)
paragraph('บทสรุปผู้บริหาร','Heading 1')
for text in DATA['executive_summary']:
    paragraph(text)

doc.add_page_break()
for si,section in enumerate(DATA['sections']):
    h = paragraph(section['heading'], 'Heading 1')
    for block in section['blocks']:
        typ = block['type']
        if typ == 'p':
            paragraph(block['text'])
        elif typ == 'sub':
            paragraph(block['text'],'Heading 2')
        elif typ == 'list':
            for i,item in enumerate(block['items'],1):
                p = paragraph(str(i)+'. '+item)
                p.paragraph_format.left_indent = Inches(0.24)
                p.paragraph_format.first_line_indent = Inches(-0.24)
        elif typ == 'table':
            table(block)

paragraph('แหล่งข้อมูลประกอบรายงาน','Heading 1')
for i,src in enumerate(DATA['sources'],1):
    p = paragraph(str(i)+'. '+src['title']+' '+src['detail'])
    p.paragraph_format.first_line_indent=Inches(0)
    p.paragraph_format.space_after=Pt(3)
    for r in p.runs:
        set_font(r,14)
    if src['path']:
        p=paragraph(src['path'])
        p.paragraph_format.first_line_indent=Inches(0)
        p.paragraph_format.space_after=Pt(8)
        for r in p.runs:
            set_font(r,12)

props=doc.core_properties
props.title='รายงานนวัตกรรมด้านซอฟต์แวร์ Fire Direction Center'
props.subject='การทำงานร่วมกันของผู้ใช้หลายบทบาทและคุณค่า 5 ด้าน'
props.author=''
props.keywords='Fire Direction Center, FDC, นวัตกรรมซอฟต์แวร์'
props.comments='เรียบเรียงจากร่างเนื้อหา 11 หัวข้อและคำชี้แจงของผู้พัฒนา'
doc.save(OUT)
print(OUT)
print('Thai characters:', sum(1 for x in json.dumps(DATA,ensure_ascii=False) if '\u0e00'<=x<='\u0e7f'))
