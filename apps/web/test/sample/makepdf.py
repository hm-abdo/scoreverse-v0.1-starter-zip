import sys
from PIL import Image, ImageDraw, ImageFont
out=sys.argv[1]
def page(title,n,mode,size=(1240,1754)):
    im=Image.new('L',size,255); d=ImageDraw.Draw(im); w,h=size
    d.text((w*.1,h*.05),f"{title}, page {n}",fill=0,font=ImageFont.load_default(44))
    for s in range(8):
        for l in range(5):
            y=h*(.14+s*.1)+l*16; d.line([(w*.08,y),(w*.92,y)],fill=0,width=2)
        for k in range(10):
            x=w*(.13+k*.08); y=h*(.14+s*.1)+((k*3+s+n)%9)*8; d.ellipse([x-12,y-9,x+12,y+9],fill=0)
    return im.convert(mode)
def save(name,n,mode):
    p=[page(name,i+1,mode) for i in range(n)]; p[0].save(f'{out}/{name}.pdf',save_all=True,append_images=p[1:],resolution=150)
save('Prelude in C',3,'1'); save('Après un rêve',4,'1'); save('Old waltz',1,'RGBA')
# Stands in for the picture of Pencil notes that the app adds.
ink=Image.new('RGBA',(1200,1698),(0,0,0,0)); d=ImageDraw.Draw(ink)
d.ellipse([300,200,620,460],outline=(220,30,30,255),width=10)
d.line([(660,330),(800,250),(960,330)],fill=(30,70,220,255),width=10)
ink.save(f'{out}/ink.png')
