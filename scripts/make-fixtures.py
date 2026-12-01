"""Synthetic examples. uv run --with reportlab --with pypdf python scripts/make-fixtures.py"""
from pathlib import Path
from io import BytesIO
from reportlab.pdfgen import canvas
from reportlab.lib.colors import HexColor, black, white
from pypdf import PdfReader, PdfWriter
from pypdf.annotations import Text
from pypdf.actions import JavaScript

root=Path(__file__).resolve().parents[1]/'fixtures'
root.mkdir(exist_ok=True)

def base(covered=True):
    stream=BytesIO(); c=canvas.Canvas(stream,pagesize=(612,792),invariant=1)
    c.setTitle('Synthetic board brief - public copy'); c.setAuthor('Example Internal Team')
    c.setFillColor(HexColor('#152f34')); c.rect(0,708,612,84,fill=1,stroke=0)
    c.setFillColor(white); c.setFont('Helvetica-Bold',23); c.drawString(48,744,'A black box is not removal.')
    c.setFillColor(HexColor('#31494c')); c.setFont('Helvetica',11)
    c.drawString(48,674,'PDF GLASS / SYNTHETIC DEMONSTRATION / NO REAL PERSONAL DATA')
    c.setFont('Helvetica-Bold',16); c.drawString(48,626,'Board briefing')
    c.setFont('Helvetica',12); c.drawString(48,592,'Project: Orchard migration')
    c.drawString(48,562,'Internal project codename:')
    if covered: c.drawString(48,532,'ORCHID-742: launch in October')
    c.setFillColor(black); c.rect(44,525,350,24,fill=1,stroke=0)
    c.setFillColor(HexColor('#31494c')); c.setFont('Helvetica',11)
    c.drawString(48,481,'That rectangle looks like redaction. Inspect the retained text.')
    c.drawString(48,459,'The comparison file omits the codename from its page content.')
    c.setFont('Helvetica-Bold',12); c.drawString(48,392,'A form can hold extra values too:')
    c.acroForm.textfield(name='review_note',tooltip='Internal review note',value='Example review value',x=48,y=352,width=340,height=25,fontSize=11)
    c.setFont('Helvetica',10); c.drawString(48,282,'Example link: https://example.com/internal-brief')
    c.linkURL('https://example.com/internal-brief',(48,278,360,294),relative=0)
    c.setFont('Helvetica',10); c.drawString(48,106,'Look at the metadata, comment, form, attachment and script inventories.')
    c.drawString(48,88,'This is an inspection example, not a redaction certification.')
    c.showPage(); c.save(); return stream.getvalue()

for covered,filename in [(True,'covered-text.pdf'),(False,'removed-text.pdf')]:
    writer=PdfWriter(clone_from=PdfReader(BytesIO(base(covered))))
    writer.add_metadata({'/Author':'Example Internal Team','/Subject':'Synthetic internal note: CEDAR-291','/Title':'Synthetic board brief'})
    writer.add_attachment('example-notes.txt',b'Synthetic attachment content. Intentionally not inspected by PDF Glass.')
    writer.add_open_action(JavaScript('app.alert("Synthetic example script - must never execute in PDF Glass");'))
    writer.add_annotation(page_number=0,annotation=Text(rect=(530,590,552,612),text='Synthetic comment: contact example-review@example.com',title_bar='Example reviewer'))
    with open(root/filename,'wb') as f: writer.write(f)
# A minimal textless image-like/vector page is deliberately NOT a clean bill of health.
stream=BytesIO();c=canvas.Canvas(stream,pagesize=(200,200),invariant=1);c.setFillColor(black);c.rect(20,20,160,160,fill=1);c.showPage();c.save()
(root/'no-text.pdf').write_bytes(stream.getvalue())
writer=PdfWriter(clone_from=PdfReader(root/'covered-text.pdf'));writer.encrypt('example-password')
with open(root/'password-protected.pdf','wb') as f:writer.write(f)
print('Wrote four synthetic fixtures.')
# More than one page, including rotated text, for page-limit and navigation tests.
stream=BytesIO();c=canvas.Canvas(stream,pagesize=(612,792),invariant=1)
c.drawString(50,700,'First page marker: PAGE-ONE');c.showPage()
c.saveState();c.translate(300,300);c.rotate(90);c.drawString(0,0,'Rotated marker: PAGE-TWO');c.restoreState();c.showPage();c.save()
(root/'two-pages.pdf').write_bytes(stream.getvalue())
writer=PdfWriter(clone_from=PdfReader(root/'no-text.pdf'))
writer.add_metadata({'/Title':'</pre><img src=x onerror="alert(1)">','/Author':'<script>window.__pdfGlassAttack=true</script>'})
with open(root/'hostile-metadata.pdf','wb') as f:writer.write(f)
