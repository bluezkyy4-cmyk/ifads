#!/usr/bin/env python3
"""Task-local OOXML-preserving editorial patch; never publishes a final DOCX.

Run --check-only before the authoring marker. Authoring requires the Coordinator
to confirm independent reviews and the one-time artifact marker first.
"""
from __future__ import annotations

import argparse
import copy
import difflib
import hashlib
import json
from pathlib import Path
import re
import zipfile

from lxml import etree as ET

ROOT = Path(__file__).resolve().parents[3]
SOURCE = ROOT / 'proposals/I-FADs_Proposal_v3.docx'
EXPECTED_SHA = '60e721ea35f0fc0b2c97eba70eb48f7c93284d9d7299aa8050c64a2310ced551'
QA = Path(__file__).resolve().parent
NS = {'w': 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'}
W = '{' + NS['w'] + '}'
XML_SPACE = '{http://www.w3.org/XML/1998/namespace}space'
P_ORDER = ('pStyle keepNext keepLines pageBreakBefore framePr widowControl numPr '
           'suppressLineNumbers pBdr shd tabs suppressAutoHyphens kinsoku wordWrap '
           'overflowPunct topLinePunct autoSpaceDE autoSpaceDN bidi adjustRightInd '
           'snapToGrid spacing ind contextualSpacing mirrorIndents suppressOverlap '
           'jc textDirection textAlignment textboxTightWrap outlineLvl divId cnfStyle '
           'rPr sectPr pPrChange').split()
R_ORDER = ('rStyle rFonts b bCs i iCs caps smallCaps strike dstrike outline shadow '
           'emboss imprint noProof snapToGrid vanish webHidden color spacing w kern '
           'position sz szCs highlight u effect bdr shd fitText vertAlign rtl cs em '
           'lang eastAsianLayout specVanish oMath rPrChange').split()
SEMANTIC_BOLD = {
    2: 'Intregated Field Artillery Fire Direction System : I - FADs',
    5: 'Intregated Field Artillery Fire Direction System : I - FADs',
    6: 'การเชื่อมโยงการทำงานของบุคลากรหลายส่วน',
    9: 'การคำนวณ การบันทึก และการถ่ายทอดข้อมูลอาจเกิดข้อผิดพลาดจากผู้ปฏิบัติงาน',
    10: 'เชื่อมโยงข้อมูลและการทำงานของผู้เกี่ยวข้องไว้ภายในระบบเดียวกัน',
    58: 'การใช้ทรัพยากรซอฟต์แวร์และข้อมูลร่วมกัน การลดภาระงานซ้ำ และการใช้ข้อมูลประกอบการกำกับตรวจสอบ',
    73: 'การเข้าถึงส่วนงานตามบทบาท การจัดข้อมูลเป็นหมวดหมู่ และการดูรายละเอียดประกอบงานที่เกี่ยวข้อง',
}


def sha(data):
    return hashlib.sha256(data).hexdigest()


def text(p):
    return ''.join(p.xpath('.//w:t/text()', namespaces=NS))


def child(parent, name, order=()):
    found = parent.find('w:' + name, NS)
    if found is not None:
        return found
    found = ET.Element(W + name)
    rank = order.index(name) if name in order else len(order)
    for i, other in enumerate(parent):
        tag = ET.QName(other).localname
        if tag in order and order.index(tag) > rank:
            parent.insert(i, found)
            return found
    parent.append(found)
    return found


def properties(owner, name):
    found = owner.find('w:' + name, NS)
    if found is None:
        found = ET.Element(W + name)
        owner.insert(0, found)
    return found


def locate(body, entry):
    loc = entry.get('location', entry)
    kind = loc.get('type')
    if kind == 'body_paragraph' or 'body_paragraph_index' in loc:
        index = loc.get('body_paragraph_index', loc.get('paragraph_index'))
        return body.findall('w:p', NS)[index]
    if kind == 'table_paragraph' or 'table_index' in loc:
        table = body.findall('w:tbl', NS)[loc['table_index']]
        row = table.findall('w:tr', NS)[loc['row_index']]
        cell = row.findall('w:tc', NS)[loc['cell_index']]
        return cell.findall('w:p', NS)[loc.get('paragraph_index', 0)]
    if kind == 'all_paragraph' or 'paragraph_index' in loc:
        return body.xpath('.//w:p', namespaces=NS)[loc['paragraph_index']]
    raise ValueError(f'Unsupported locator: {loc}')


def bold_spans(p):
    result = []
    for run in p.xpath('.//w:r', namespaces=NS):
        flags = run.xpath('./w:rPr/w:b | ./w:rPr/w:bCs', namespaces=NS)
        if any(x.get(W + 'val', '1') not in ('0', 'false', 'off') for x in flags):
            value = text(run)
            if value:
                result.append(value)
    return result


def replace_text_nodes(p, before, after, semantic_bold=None):
    """Retain all runs/rPr and map an editorial diff to existing text nodes.

    Unchanged spans retain original ownership/formatting. New text inherits the
    source span at the change location. No runs, breaks or paragraph nodes added.
    The audit exposes before/after bold text for the independent visual reviewer.
    """
    if text(p) != before:
        raise ValueError('Exact old_text guard failed')
    if not after or any(c in after for c in ('\n', '\r', '\t', '\u2060')):
        raise ValueError('Replacement must be one nonempty paragraph without forced breaks/joiners')
    if p.xpath('.//w:hyperlink | .//w:fldChar | .//w:instrText | .//w:drawing | .//w:sdt', namespaces=NS):
        raise ValueError('Complex content needs a specific editor; refusing broad replacement')
    nodes = p.xpath('.//w:t', namespaces=NS)
    if not nodes:
        raise ValueError('Cannot fill a blank source paragraph')
    if semantic_bold is not None:
        if after.count(semantic_bold) != 1:
            raise ValueError('Semantic bold anchor must appear exactly once')
        bold_nodes = []
        for i, node in enumerate(nodes):
            run = node.getparent()
            flags = run.xpath('./w:rPr/w:b | ./w:rPr/w:bCs', namespaces=NS)
            if any(x.get(W+'val','1') not in ('0','false','off') for x in flags):
                bold_nodes.append(i)
        if not bold_nodes or bold_nodes != list(range(bold_nodes[0],bold_nodes[-1]+1)):
            raise ValueError('Semantic formatting requires one contiguous source bold span')
        a, b = bold_nodes[0], bold_nodes[-1]+1
        start = after.index(semantic_bold)
        chunks = [after[:start],semantic_bold,after[start+len(semantic_bold):]]
        for group, value in zip([nodes[:a],nodes[a:b],nodes[b:]],chunks):
            if not group and value:
                raise ValueError('No original run group available for semantic text placement')
            rest = value
            for i, node in enumerate(group):
                size = len(node.text or '') if i < len(group)-1 else len(rest)
                node.text, rest = rest[:size], rest[size:]
                if (node.text or '').startswith(' ') or (node.text or '').endswith(' '):
                    node.set(XML_SPACE,'preserve')
        if text(p) != after:
            raise AssertionError('Semantic text placement changed paragraph content')
        return
    ownership = [i for i, node in enumerate(nodes) for _ in (node.text or '')]
    output = [''] * len(nodes)
    for op, a, b, c, d in difflib.SequenceMatcher(None, before, after, autojunk=False).get_opcodes():
        if op == 'equal':
            for old_index, value in zip(range(a, b), after[c:d]):
                output[ownership[old_index]] += value
        elif op in ('replace', 'insert'):
            owner = ownership[a] if a < len(ownership) else ownership[-1]
            output[owner] += after[c:d]
    for node, value in zip(nodes, output):
        node.text = value
        if value.startswith(' ') or value.endswith(' '):
            node.set(XML_SPACE, 'preserve')
    if text(p) != after:
        raise AssertionError('Run mapping changed replacement order')


def signature(root):
    body = root.find('w:body', NS)
    paras = body.xpath('.//w:p', namespaces=NS)
    tables = body.findall('w:tbl', NS)
    headings = [text(p) for p in paras if p.xpath('./w:pPr/w:pStyle[@w:val="Heading1"]', namespaces=NS)]
    components = [text(cell) for table in tables[1:6] for row in table.findall('w:tr', NS)[1:]
                  for cell in row.findall('w:tc', NS)[:1]]
    return {
        'paragraph_count': len(paras), 'direct_body_paragraph_count': len(body.findall('w:p', NS)),
        'blank_paragraph_indices': [i for i, p in enumerate(paras) if not text(p)],
        'headings': headings, 'table_count': len(tables), 'component_names': components,
        'table_structure': [[len(row.findall('w:tc', NS)) for row in table.findall('w:tr', NS)] for table in tables],
        'run_count': len(root.xpath('//w:r', namespaces=NS)),
        'bold_attributes': [[(ET.QName(x).localname, dict(x.attrib)) for x in run.xpath('./w:rPr/w:b | ./w:rPr/w:bCs', namespaces=NS)] for run in root.xpath('//w:r', namespaces=NS)],
        'alignment': [ET.tostring(p.find('w:pPr/w:jc', NS)) if p.find('w:pPr/w:jc', NS) is not None else None for p in paras],
        'section_count': len(root.xpath('//w:sectPr', namespaces=NS)),
    }


def normalize_rpr(rpr):
    fonts = child(rpr, 'rFonts', R_ORDER)
    for key in ('ascii', 'hAnsi', 'eastAsia', 'cs'):
        fonts.set(W + key, 'Angsana New')
    for key in ('asciiTheme', 'hAnsiTheme', 'eastAsiaTheme', 'cstheme', 'csTheme'):
        fonts.attrib.pop(W + key, None)
    for key in ('sz', 'szCs'):
        child(rpr, key, R_ORDER).set(W + 'val', '32')
    for key in ('i', 'iCs'):
        child(rpr, key, R_ORDER).set(W + 'val', '0')


def normalize_paragraph_properties(ppr):
    spacing = child(ppr, 'spacing', P_ORDER)
    spacing.set(W + 'line', '240')
    spacing.set(W + 'lineRule', 'auto')
    child(ppr, 'wordWrap', P_ORDER).set(W + 'val', '1')
    child(ppr, 'suppressAutoHyphens', P_ORDER).set(W + 'val', '1')
    indent = ppr.find('w:ind', NS)
    if indent is not None and int(indent.get(W + 'firstLine', '0')) > 0:
        indent.set(W + 'firstLine', '851')


def normalize(document, styles, settings):
    for p in document.xpath('//w:p', namespaces=NS):
        normalize_paragraph_properties(properties(p, 'pPr'))
    for run in document.xpath('//w:r', namespaces=NS):
        rpr = properties(run, 'rPr')
        normalize_rpr(rpr)
        if re.search('[\u0e00-\u0e7f]', text(run)):
            # Keep existing w:lang attributes; add only absent Thai CS information.
            child(rpr, 'cs', R_ORDER).set(W + 'val', '1')
            lang = child(rpr, 'lang', R_ORDER)
            if W + 'bidi' not in lang.attrib:
                lang.set(W + 'bidi', 'th-TH')
    for style in styles.findall('w:style', NS):
        normalize_rpr(child(style, 'rPr'))
    for rpr in styles.xpath('//w:rPr', namespaces=NS):
        normalize_rpr(rpr)
    for ppr in styles.xpath('//w:pPr', namespaces=NS):
        normalize_paragraph_properties(ppr)
    defaults = styles.find('w:docDefaults', NS)
    if defaults is None:
        raise ValueError('Missing source docDefaults')
    default_rpr = defaults.find('w:rPrDefault/w:rPr', NS)
    normalize_rpr(default_rpr)
    lang = child(default_rpr, 'lang', R_ORDER)
    if lang.get(W + 'bidi') != 'th-TH':
        raise ValueError('Unexpected default Complex Script language')
    for section in document.xpath('//w:sectPr', namespaces=NS):
        size = child(section, 'pgSz')
        size.set(W + 'w', '11906'); size.set(W + 'h', '16838')
        size.attrib.pop(W + 'orient', None)
        margins = child(section, 'pgMar')
        for name, value in {'top':'2160', 'left':'2160', 'bottom':'1440', 'right':'1440'}.items():
            margins.set(W + name, value)
    child(settings, 'autoHyphenation').set(W + 'val', '0')


def prepare(source, mapping):
    payload = source.read_bytes()
    if sha(payload) != EXPECTED_SHA or mapping.get('source_sha256') != EXPECTED_SHA:
        raise ValueError('Source SHA-256 differs from reviewed baseline')
    with zipfile.ZipFile(source) as z:
        parts = {name: z.read(name) for name in z.namelist()}
        infos = z.infolist()
    doc = ET.fromstring(parts['word/document.xml'])
    initial = signature(doc)
    assert len(initial['headings']) == 10 and initial['table_count'] == 8
    assert len(initial['component_names']) == 28 and initial['paragraph_count'] == 181
    body = doc.find('w:body', NS)
    changes = []; seen = set()
    for entry in mapping['replacements']:
        p = locate(body, entry)
        xpath = doc.getroottree().getpath(p)
        if xpath in seen:
            raise ValueError(f'Duplicate paragraph locator: {xpath}')
        seen.add(xpath)
        before = entry.get('old_text', entry.get('old'))
        after = entry.get('new_text', entry.get('new'))
        if not isinstance(before, str) or not isinstance(after, str):
            raise ValueError('old_text/new_text must be strings')
        b_before = bold_spans(p)
        loc = entry.get('location',entry)
        body_index = loc.get('paragraph_index') if loc.get('type')=='body_paragraph' else loc.get('body_paragraph_index')
        semantic_bold = SEMANTIC_BOLD.get(body_index)
        replace_text_nodes(p, before, after, semantic_bold)
        changes.append({'location':entry.get('location', entry), 'xpath':xpath,
                        'old_text':before, 'new_text':after,
                        'bold_before':b_before, 'bold_after':bold_spans(p),
                        'semantic_bold_anchor':semantic_bold})
    styles = ET.fromstring(parts['word/styles.xml'])
    settings = ET.fromstring(parts['word/settings.xml'])
    normalize(doc, styles, settings)
    final = signature(doc)
    if initial != final:
        raise AssertionError('Structural fidelity changed: ' + ', '.join(k for k in initial if initial[k] != final[k]))
    replacements = {
        name: ET.tostring(root, xml_declaration=True, encoding='UTF-8', standalone=True)
        for name, root in [('word/document.xml', doc), ('word/styles.xml', styles), ('word/settings.xml', settings)]
    }
    for original, replacement in zip(ET.fromstring(parts['word/document.xml']).xpath('//w:r',namespaces=NS), doc.xpath('//w:r',namespaces=NS)):
        oldlang = original.find('w:rPr/w:lang',NS); newlang = replacement.find('w:rPr/w:lang',NS)
        if oldlang is not None:
            assert newlang is not None and all(newlang.get(k)==v for k,v in oldlang.attrib.items()), 'Language attribute lost'
        oldcs=original.find('w:rPr/w:cs',NS)
        if oldcs is not None:
            assert replacement.find('w:rPr/w:cs',NS) is not None, 'Complex Script flag lost'
    return parts, infos, replacements, changes, final


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--replacements', type=Path, default=QA/'AGT-20261103-004-replacements.json')
    parser.add_argument('--output', type=Path, default=QA/'I-FADs_Proposal_v4_candidate.docx')
    parser.add_argument('--audit', type=Path, default=QA/'AGT-20261103-004-xml-audit.json')
    parser.add_argument('--check-only', action='store_true')
    parser.add_argument('--audit-existing', action='store_true', help='Verify an already-created candidate and recover its audit without editing DOCX')
    parser.add_argument('--authoring-authorized', action='store_true', help='Coordinator confirms reviews, saved source and artifact marker completed')
    args = parser.parse_args()
    args.output = args.output.resolve()
    args.audit = args.audit.resolve()
    mapping = json.loads(args.replacements.read_text())
    parts, infos, changed, changes, structure = prepare(SOURCE, mapping)
    print(f'Exact guards and structure pass: {len(changes)} replacements, 10 headings, 8 tables, 28 components')
    if args.check_only:
        return
    if not args.authoring_authorized:
        parser.error('Authoring requires Coordinator confirmation after review and artifact marker')
    for lock in ('~$'+SOURCE.name, '~$'+SOURCE.name[2:]):
        if (SOURCE.parent/lock).exists():
            parser.error('Source Word lock exists; wait for a confirmed saved source')
    if args.output.resolve() == SOURCE.resolve() or (args.output.exists() and not args.audit_existing):
        parser.error('Never overwrite source or existing candidate')
    if args.output.parent.resolve() != QA.resolve():
        parser.error('Candidate must remain in task QA directory; publication is separate')
    if sha(SOURCE.read_bytes()) != EXPECTED_SHA:
        parser.error('Source changed during preparation')
    if not args.audit_existing:
        with zipfile.ZipFile(args.output, 'x') as z:
            for info in infos:
                z.writestr(info, changed.get(info.filename, parts[info.filename]))
    with zipfile.ZipFile(args.output) as z:
        assert set(z.namelist()) == set(parts)
        preserved = [n for n in parts if n not in changed]
        assert all(z.read(n)==changed.get(n, parts[n]) for n in parts)
        assert z.testzip() is None
    structure.pop('alignment')
    audit = {'task_id':'AGT-20261103-004', 'source':str(SOURCE.relative_to(ROOT)),
             'source_sha256':EXPECTED_SHA, 'output':str(args.output.relative_to(ROOT)),
             'output_sha256':sha(args.output.read_bytes()), 'replacement_map_sha256':sha(args.replacements.read_bytes()),
             'changed_parts':list(changed), 'preserved_parts_sha256':{n:sha(parts[n]) for n in preserved},
             'structure':structure, 'changes':changes,
             'format':'A4 portrait; top/left2160twips; bottom/right1440; Angsana New32half-points; single240auto; positive firstLine851twips; no italics',
             'visual_qa':'pending; not certified by XML audit', 'word_qa':'pending; not certified by renderer'}
    args.audit.write_text(json.dumps(audit, ensure_ascii=False, indent=2)+'\n')
    action = 'Existing candidate verified' if args.audit_existing else 'Candidate created'
    print(f'{action}: {args.output}; XML audit: {args.audit}')


if __name__ == '__main__':
    main()
