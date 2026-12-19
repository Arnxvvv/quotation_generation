import sys
import json
import os
from datetime import date
from docx import Document
from docx.oxml.ns import qn, nsdecls
from docx.oxml import parse_xml
from lxml import etree

NS  = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
TNR = f'<w:rFonts xmlns:w="{NS}" w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>'

def xe(s):
    return str(s).replace("&","&amp;").replace("<","&lt;").replace(">","&gt;").replace('"',"&quot;")

def make_product_row(sno, name, desc, qty, price_excl, total):
    instr = xe(r' =PRODUCT(LEFT) \# "#,##0.00" ')
    return etree.fromstring(f'''<w:tr xmlns:w="{NS}">
  <w:trPr><w:trHeight w:val="199"/></w:trPr>
  <w:tc><w:tcPr><w:tcW w:w="918"  w:type="dxa"/></w:tcPr><w:p><w:pPr><w:rPr>{TNR}</w:rPr></w:pPr><w:r><w:rPr>{TNR}</w:rPr><w:t>{xe(sno)}</w:t></w:r></w:p></w:tc>
  <w:tc><w:tcPr><w:tcW w:w="2970" w:type="dxa"/></w:tcPr><w:p><w:pPr><w:rPr>{TNR}</w:rPr></w:pPr><w:r><w:rPr>{TNR}</w:rPr><w:t>{xe(name)}</w:t></w:r></w:p></w:tc>
  <w:tc><w:tcPr><w:tcW w:w="2689" w:type="dxa"/></w:tcPr><w:p><w:pPr><w:rPr>{TNR}</w:rPr></w:pPr><w:r><w:rPr>{TNR}</w:rPr><w:t>{xe(desc)}</w:t></w:r></w:p></w:tc>
  <w:tc><w:tcPr><w:tcW w:w="731"  w:type="dxa"/></w:tcPr><w:p><w:pPr><w:rPr>{TNR}</w:rPr></w:pPr><w:r><w:rPr>{TNR}</w:rPr><w:t>{xe(str(qty))}</w:t></w:r></w:p></w:tc>
  <w:tc><w:tcPr><w:tcW w:w="1530" w:type="dxa"/></w:tcPr><w:p><w:pPr><w:rPr>{TNR}</w:rPr></w:pPr><w:r><w:rPr>{TNR}</w:rPr><w:t>{price_excl:.2f}</w:t></w:r></w:p></w:tc>
  <w:tc><w:tcPr><w:tcW w:w="1735" w:type="dxa"/></w:tcPr>
    <w:p><w:pPr><w:rPr>{TNR}<w:b/><w:bCs/></w:rPr></w:pPr>
      <w:fldSimple w:instr="{instr}"><w:r><w:rPr>{TNR}<w:b/><w:bCs/></w:rPr><w:t>{total:,.2f}</w:t></w:r></w:fldSimple>
    </w:p></w:tc>
</w:tr>''')

def make_summary_row(label, instr, initial_val, bold=False, top_border=False):
    b   = f'<w:b xmlns:w="{NS}"/><w:bCs xmlns:w="{NS}"/>' if bold else ''
    bdr = (f'<w:tcBorders xmlns:w="{NS}"><w:top w:val="single" w:sz="6" w:space="0" w:color="000000"/>'
           f'</w:tcBorders>') if top_border else ''
    return etree.fromstring(f'''<w:tr xmlns:w="{NS}">
  <w:trPr><w:trHeight w:val="260"/></w:trPr>
  <w:tc>
    <w:tcPr><w:tcW w:w="8037" w:type="dxa"/><w:gridSpan w:val="5"/>{bdr}</w:tcPr>
    <w:p>
      <w:pPr><w:jc w:val="right"/><w:rPr>{TNR}{b}<w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr></w:pPr>
      <w:r><w:rPr>{TNR}{b}<w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr>
        <w:t xml:space="preserve">{xe(label)}</w:t></w:r>
    </w:p>
  </w:tc>
  <w:tc>
    <w:tcPr><w:tcW w:w="1735" w:type="dxa"/>{bdr}</w:tcPr>
    <w:p>
      <w:pPr><w:rPr>{TNR}{b}<w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr></w:pPr>
      <w:fldSimple w:instr="{xe(instr)}">
        <w:r><w:rPr>{TNR}{b}<w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr><w:t>{xe(initial_val)}</w:t></w:r>
      </w:fldSimple>
    </w:p>
  </w:tc>
</w:tr>''')

def main():
    try:
        # Read JSON from stdin
        data = json.loads(sys.stdin.read())
        template_path = data["template_path"]
        output_path = data["output_path"]
        items = data["items"]

        if not os.path.exists(template_path):
            print(f"Error: Template not found at {template_path}", file=sys.stderr)
            sys.exit(1)

        doc = Document(template_path)

        # Update date to today automatically
        today = date.today().strftime("%d/%m/%Y")
        date_cell = doc.tables[1].rows[0].cells[0]
        for para in date_cell.paragraphs:
            runs = para.runs
            if runs and "Date:" in runs[0].text:
                runs[0].text = f"Date: {today}"
                for run in runs[1:]:
                    run.text = ""
                break

        tbl = doc.tables[2]
        tbl_el = tbl._tbl

        # Remove all rows except header
        for tr in list(tbl_el.findall(qn('w:tr')))[1:]:
            tbl_el.remove(tr)

        # Add product rows using the same 2-decimal unit rate shown in Word
        subtotal = 0.0
        for idx, item in enumerate(items):
            sno = f"{idx + 1}."
            name = item["name"]
            desc = item.get("description", "")
            qty = int(item["qty"])
            price_incl = float(item["priceWithGst"])
            price_excl = round(price_incl / 1.18, 2)
            total = qty * price_excl
            subtotal += total
            tbl_el.append(make_product_row(sno, name, desc, qty, price_excl, total))

        # Add summary rows (dynamic range)
        n = len(items)
        f_range = f"F2:F{1 + n}"
        cgst = subtotal * 0.09
        sgst = subtotal * 0.09
        exact_grand_total = subtotal * 1.18
        grand_total = round(exact_grand_total)
        raw_round_off = grand_total - exact_grand_total
        round_off = 0.0 if abs(raw_round_off) < 0.005 else raw_round_off
        if round_off == 0.0:
            round_off_str = "0.00"
        else:
            round_off_str = f"{'+' if round_off > 0 else '-'}{abs(round_off):,.2f}"

        tbl_el.append(make_summary_row("Sub Total (Without GST)  \u20b9",
            f' =SUM({f_range}) \\# "#,##0.00" ', f"{subtotal:,.2f}", bold=True, top_border=True))
        tbl_el.append(make_summary_row("CGST @ 9%  \u20b9",
            f' =SUM({f_range})*0.09 \\# "#,##0.00" ', f"{cgst:,.2f}"))
        tbl_el.append(make_summary_row("SGST @ 9%  \u20b9",
            f' =SUM({f_range})*0.09 \\# "#,##0.00" ', f"{sgst:,.2f}"))
        tbl_el.append(make_summary_row("Round Off  \u20b9",
            f' =ROUND(SUM({f_range})*1.18,0)-SUM({f_range})*1.18 \\# "+#,##0.00;-#,##0.00;0.00" ', round_off_str))
        tbl_el.append(make_summary_row("Grand Total  (Incl. 18% GST)  \u20b9",
            f' =ROUND(SUM({f_range})*1.18,0) \\# "#,##0.00" ', f"{grand_total:,.2f}", bold=True))

        # Ensure updateFields setting is set so Word refreshes on open
        settings_el = doc.settings.element
        if settings_el.find(qn('w:updateFields')) is None:
            settings_el.append(parse_xml(r'<w:updateFields %s w:val="true"/>' % nsdecls('w')))

        # Remove old hardcoded CGST paragraph
        body = doc.element.body
        for para in body.findall(qn('w:p')):
            text = ''.join(t.text or '' for t in para.iter(qn('w:t')))
            if 'CGST' in text and ('1315' in text or '\u2013' in text):
                body.remove(para)
                break

        doc.save(output_path)
        print("Success")
        sys.exit(0)

    except Exception as e:
        import traceback
        traceback.print_exc(file=sys.stderr)
        sys.exit(1)

if __name__ == "__main__":
    main()
