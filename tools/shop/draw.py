"""Draw the shop stock at its shipping sizes. Run from the repository root with Pillow."""
import json
import math
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

OUT = Path("assets/shop")
CATALOG = json.loads((OUT / "catalog.json").read_text())
GOLD = "#e7b864"
PALE = "#fff0bc"
INK = "#101b21"
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
RESAMPLE = Image.Resampling.LANCZOS


def text(draw, xy, value, size, fill=PALE, anchor="mm"):
    draw.text(xy, value, font=ImageFont.truetype(FONT, size), fill=fill, anchor=anchor)


def polar(radius, degrees, c=256):
    angle = math.radians(degrees)
    return c + radius * math.sin(angle), c - radius * math.cos(angle)


def disk(draw, xy, radius, fill, outline=None, width=1):
    x, y = xy
    draw.ellipse((x-radius, y-radius, x+radius, y+radius), fill, outline, width)


def diamond(draw, x, y, rx, ry, fill):
    draw.polygon([(x-rx,y),(x,y-ry),(x+rx,y),(x,y+ry)], fill)


def frame(kind):
    im = Image.new("RGBA", (512, 512))
    d = ImageDraw.Draw(im)
    palette = {
        "paper":("#f6e8cb","#adc3c2"), "tape":("#287bcc","#76ddff"), "ledger":("#44806b","#b9edb1"),
        "server":("#273c52","#b9d1da"), "index":("#253d33","#aad5a0"), "neon":("#291e3b","#f970cc"),
        "roulette":("#38272b",GOLD), "cards":("#31504a",GOLD), "laurel":("#352718",GOLD),
        "gold":("#966125",PALE), "diamond":("#446e8d","#d8faff"), "ny":("#255245","#a8e6ab"),
    }
    base, rim = palette[kind]
    disk(d,(256,256),246,INK)
    disk(d,(256,256),240,base,rim,5)
    disk(d,(256,256),202,base,rim,4)
    if kind == "paper":
        for x in range(24,505,24):
            d.line((x,0,x,512),fill="#91acb3",width=2)
            d.line((0,x,512,x),fill="#91acb3",width=2)
        d.rounded_rectangle((350,13,390,82),radius=18,outline="#415762",width=7)
        d.arc((358,19,382,67),0,290,fill=PALE,width=5)
        circle = Image.new("L", im.size)
        disk(ImageDraw.Draw(circle),(256,256),248,255)
        im.putalpha(circle)
    elif kind == "tape":
        for a in [35,125,215,305]:
            x,y=polar(223,a)
            d.polygon([(x-26,y-25),(x+26,y-12),(x+26,y+25),(x-28,y+15)],"#519ae2")
            d.line((x-25,y-22,x+24,y-10),fill=rim,width=6)
    elif kind == "ledger":
        for r in [211,221,231]:
            d.ellipse((256-r,256-r,256+r,256+r),outline="#88bb90",width=3)
        d.rounded_rectangle((165,458,347,497),radius=7,fill="#732f35",outline="#f7a58d",width=3)
        text(d,(256,477),"ПРОВЕДЕНО",19)
    elif kind == "server":
        for a in range(0,360,30):
            x,y=polar(220,a)
            d.rounded_rectangle((x-13,y-12,x+13,y+12),radius=5,fill=INK,outline=rim,width=2)
            disk(d,(x,y),7,"#fbcb6c" if a%90==0 else "#75e9d2")
    elif kind == "index":
        for a in range(0,360,30):
            root=polar(204,a)
            join=polar(222,a)
            for leaf in [a-9,a+9]:
                node=polar(237,leaf)
                d.line([root,join,node],fill="#78ad83",width=7)
                disk(d,node,7,rim)
    elif kind == "neon":
        for r, color in [(230,"#ff6ebe"),(214,"#58f6e3")]:
            for w,c in [(14,"#574575"),(8,color),(2,"#fff4fa")]:
                d.ellipse((256-r,256-r,256+r,256+r),outline=c,width=w)
    elif kind == "roulette":
        for n in range(37):
            a=n*360/37-95
            color="#287d5b" if not n else "#a63748" if n%2 else "#16242a"
            d.pieslice((21,21,491,491),a,a+360/37,fill=color,outline=GOLD,width=2)
        text(d,(256,36),"0",23)
    elif kind == "cards":
        for a,suit,color in [(45,"♥","#bb4457"),(135,"♣",INK),(225,"♦","#bb4457"),(315,"♠",INK)]:
            x,y=polar(219,a)
            d.rounded_rectangle((x-25,y-31,x+25,y+31),radius=7,fill="#f7ead0",outline=GOLD,width=3)
            text(d,(x,y-13),"A",16,color)
            text(d,(x,y+10),suit,27,color)
    elif kind == "laurel":
        for a in list(range(22,171,13))+list(range(190,339,13)):
            x,y=polar(223,a)
            d.polygon([polar(205,a-6),(x,y+12),polar(246,a+4),(x,y-12)],GOLD)
            d.line([polar(205,a-6),polar(246,a+4)],fill=PALE,width=3)
        disk(d,(256,479),17,GOLD,PALE,3)
    elif kind == "gold":
        for r,color in [(233,PALE),(227,"#b57b35"),(219,"#eeb75c"),(211,"#6e4625")]:
            d.ellipse((256-r,256-r,256+r,256+r),outline=color,width=5)
        d.rounded_rectangle((174,455,338,497),radius=10,fill="#422c22",outline=GOLD,width=4)
        text(d,(256,476),"LUZBET",24)
    elif kind == "diamond":
        colors=["#bcf0ef","#6facd5","#436996","#f6f7ff"]
        for n,a in enumerate(range(0,360,15)):
            x,y=polar(226,a)
            d.polygon([polar(200,a-8),polar(245,a-7),polar(245,a+7),polar(200,a+8)],colors[n%4])
            diamond(d,x,y,10,16,colors[(n+2)%4])
    elif kind == "ny":
        for n,a in enumerate(range(0,360,18)):
            x,y=polar(223,a)
            colors=["#fba144","#ef7374","#ffed9c","#9ae4ce"]
            disk(d,(x,y),13 if n%5==0 else 8,colors[n%4],PALE,2)
            if n%5==0:
                d.ellipse((x-5,y-15,x+5,y-9),fill="#a3e297")
    mask=Image.new("L",im.size,255)
    disk(ImageDraw.Draw(mask),(256,256),192,0)
    im.putalpha(Image.composite(im.getchannel("A"),Image.new("L",im.size),mask))
    return im


def badge(kind):
    im=Image.new("RGBA",(192,192))
    d=ImageDraw.Draw(im)
    disk(d,(96,96),88,"#13252a",GOLD,6)
    C="#fcd678"; W="#fff0ca"; T="#82e2c5"; R="#f87873"; B="#91cbff"; P="#efa3d8"
    if kind=="coffee":
        d.ellipse((110,66,156,108),outline=C,width=10)
        d.rounded_rectangle((44,66,130,126),radius=17,fill=C)
        d.ellipse((47,65,127,83),fill="#74503e")
        d.line((37,137,142,137),fill=W,width=8)
        d.arc((67,34,98,63),120,270,fill=W,width=6)
    elif kind=="duck":
        d.ellipse((39,85,145,139),fill=C); disk(d,(110,70),29,C)
        d.polygon([(128,66),(158,75),(130,90)],R); disk(d,(116,64),6,INK)
        d.arc((58,91,112,123),5,170,fill="#bd7939",width=7)
    elif kind=="dba":
        disk(d,(68,73),28,C); disk(d,(68,73),12,INK)
        d.line((84,89,137,141),fill=C,width=18)
        d.line((111,112,131,91),fill=W,width=12)
        d.line((127,128,147,107),fill=W,width=12)
    elif kind=="fire":
        d.polygon([(52,115),(65,76),(80,90),(102,36),(132,77),(148,111),(130,147),(72,151)],R)
        d.polygon([(75,127),(100,87),(118,113),(120,142),(85,149)],C)
    elif kind=="receipt":
        d.polygon([(59,37),(136,37),(136,151),(120,140),(102,151),(84,140),(59,151)],W)
        for y in [67,87,107]: d.line((72,y,124,y),fill="#496079",width=7)
    elif kind=="target":
        for radius,color in [(54,R),(38,W),(24,R),(10,INK)]: disk(d,(94,99),radius,color)
        d.line((94,99,142,48),fill=C,width=10); d.polygon([(136,45),(153,40),(150,59)],C)
    elif kind=="shield":
        d.polygon([(96,39),(145,56),(139,115),(96,151),(53,115),(47,56)],B)
        d.line([(68,96),(88,114),(126,75)],fill=INK,width=12,joint="curve")
    elif kind=="turtle":
        for x,y in [(62,125),(114,128),(136,94),(55,91)]: disk(d,(x,y),14,T)
        d.ellipse((48,69,126,126),fill="#67b965",outline=W,width=5)
        d.line([(63,101),(86,81),(107,101),(87,120),(63,101)],fill=INK,width=5)
        disk(d,(144,91),4,INK)
    elif kind=="bolt":
        d.polygon([(99,30),(51,105),(89,105),(76,158),(145,77),(107,77),(126,30)],C)
    elif kind=="hat":
        d.polygon([(65,44),(129,44),(124,123),(71,123)],B)
        d.rectangle((70,101,125,121),fill=P); d.ellipse((38,113,154,143),fill=B)
    elif kind=="brain":
        for x,y in [(70,68),(98,60),(123,77),(66,100),(99,108),(125,106)]: disk(d,(x,y),24,P)
        d.line((96,55,96,129),fill="#682e59",width=6); d.arc((54,70,83,115),260,90,fill="#682e59",width=5)
        d.arc((107,71,134,115),70,260,fill="#682e59",width=5)
    elif kind=="clover":
        d.line((95,96,75,149),fill=T,width=10)
        for x,y in [(78,68),(114,68),(78,105),(114,105)]: disk(d,(x,y),23,T)
    elif kind=="rocket":
        d.polygon([(71,119),(54,131),(60,101),(77,85),(97,53),(135,39),(133,80),(109,108),(105,133),(85,147),(84,119)],W)
        disk(d,(108,73),12,B,INK,4); d.polygon([(72,122),(54,147),(79,138)],R)
    elif kind=="sleep":
        disk(d,(84,102),43,C); disk(d,(102,85),39,"#13252a")
        text(d,(129,59),"Z",39,B); diamond(d,130,106,9,13,W)
    elif kind=="tree":
        d.rectangle((88,118,104,149),fill=C)
        d.polygon([(96,38),(53,99),(72,99),(46,133),(146,133),(120,99),(139,99)],T)
        diamond(d,96,43,12,16,C)
        for x,y in [(73,113),(112,111),(95,81)]: disk(d,(x,y),6,R)
    elif kind=="crown":
        d.polygon([(45,61),(71,83),(96,47),(120,83),(147,61),(133,134),(59,134)],C)
        d.line((59,126,133,126),fill=W,width=7)
        diamond(d,96,105,14,15,R)
    return im.resize((96,96), RESAMPLE)


def backdrop(kind, width=1200, height=400):
    im=Image.new("RGB",(width,height))
    colors={"servers":(24,66,93),"felt":(22,74,59),"archive":(62,49,32),
            "night":(31,49,82),"space":(46,45,91),"vault":(70,54,30)}
    tone=colors[kind]
    pix=im.load()
    for y in range(height):
        for x in range(width):
            light=max(.3,1-math.hypot((x-width*.76)/(width*.9),(y-height*.45)/(height*.9)))
            pix[x,y]=tuple(int(c*light) for c in tone)
    d=ImageDraw.Draw(im)
    rng=random.Random(kind)
    if kind=="servers":
        for x in range(490,width,100):
            d.rounded_rectangle((x,27,x+86,height-25),radius=9,fill="#102436",outline="#335573",width=3)
            for y in range(53,height-40,25):
                d.rounded_rectangle((x+9,y,x+77,y+15),radius=4,fill="#223d52")
                for i in [51,60,68]: disk(d,(x+i,y+7),2,rng.choice(["#3b7195","#78c1d9","#58a58c"]))
    elif kind=="felt":
        for i,col in enumerate(["#235747","#496b51","#ba9e5e"]):
            d.arc((427+i*31,45+i*18,1335-i*31,596-i*18),180,352,fill=col,width=4)
        for n in range(5):
            x=735+n*62; d.rounded_rectangle((x,149,x+49,223),radius=8,outline="#50745c",width=2)
        text(d,(1008,286),"ЛК",36,"#688165")
    elif kind=="archive":
        for y in [66,156,246,336]:
            for x in range(485,width,44):
                h=rng.randint(35,65)
                d.rounded_rectangle((x,y+71-h,x+34,y+71),radius=3,fill=rng.choice(["#4a473b","#61553d","#324b47","#514540"]))
                d.rectangle((x+8,y+50,x+25,y+58),fill="#887654")
            d.rectangle((469,y+72,width,y+82),fill="#24221d")
    elif kind=="night":
        for x in range(435,width,49):
            top=rng.randint(145,325)
            d.rectangle((x,top,x+42,400), fill=rng.choice(["#15233c","#1e2d48","#263959"]))
            for y in range(top+12,391,18):
                for i in [8,21,32]:
                    if rng.random()<.42: d.rectangle((x+i,y,x+i+5,y+5), fill=rng.choice(["#56799e","#a58356"]))
        for x in [470,725,965,1194]: d.rectangle((x,0,x+6,400),fill="#111b2b")
        d.line((0,343,width,343),fill="#14202c",width=8)
    elif kind=="space":
        for r in [55,91,142,181]:
            d.ellipse((874-r,194-r,874+r,194+r),outline="#485075",width=2)
        points=[(530,295),(615,232),(660,267),(740,167),(801,198),(873,103),(952,133),(1080,63)]
        d.line(points,fill="#89a2c2",width=4)
        for i,(x,y) in enumerate(points): diamond(d,x,y,6+i%3,6+i%3,"#a4d6df")
        for _ in range(38): disk(d,(rng.randrange(500,width),rng.randrange(height)),1,"#7281a5")
    elif kind=="vault":
        for r,col in [(205,"#27231c"),(189,"#4d4129"),(173,"#78613e"),(155,"#372e21"),(91,"#7f633a"),(74,"#2b271f")]:
            disk(d,(882,188),r,col,"#9c7d4d",3)
        for a in range(0,360,45):
            ang=math.radians(a)
            x,y=882+122*math.sin(ang),188+122*math.cos(ang)
            d.line((882,188,x,y),fill="#977345",width=10)
            disk(d,(x,y),8,"#b58a54")
        disk(d,(882,188),35,"#836039",GOLD,3)
    return im


def cover():
    im=backdrop("archive",1600)
    d=ImageDraw.Draw(im)
    for r,col in [(156,"#213a33"),(145,"#284137"),(134,"#345244")]:
        disk(d,(1155,161),r,col,"#667152",2)
    d.polygon([(947,313),(973,239),(1045,207),(1126,213),(1200,204),(1287,233),(1354,318)],"#284349")
    d.polygon([(1070,220),(1118,266),(1172,213),(1153,320),(1091,320)],"#d2b88a")
    d.polygon([(1110,237),(1136,236),(1142,317),(1114,317),(1103,264)],"#903f43")
    d.rounded_rectangle((1049,63,1206,224),radius=58,fill="#b98f69",outline="#dcaf81",width=4)
    d.polygon([(1039,117),(1038,70),(1094,39),(1174,43),(1221,73),(1205,107),(1163,79),(1115,91),(1081,82),(1060,116)],"#24272a")
    for x in [1058,1138]:
        d.rounded_rectangle((x,116,x+60,151),radius=9,fill="#40352c",outline=GOLD,width=5)
        disk(d,(x+33,132),5,"#f7e3bc")
    d.line((1117,128,1138,128),fill=GOLD,width=5)
    d.arc((1090,158,1165,201),1,165,fill="#633b34",width=5)
    d.polygon([(924,284),(986,292),(1013,317),(962,329),(936,317)],"#b98f69")
    d.polygon([(1239,283),(1302,289),(1316,314),(1288,329),(1231,323)],"#b98f69")
    d.rectangle((730,321,1550,367),fill="#856644",outline="#b68e59",width=4)
    d.rectangle((751,347,1529,399),fill="#3b2e23")
    d.rectangle((778,365,1500,392),outline="#826746",width=3)
    for x,label,c in [(824,"ЛК","#466458"),(1375,"АРХИВ","#674c39")]:
        d.rounded_rectangle((x,246,x+124,320),radius=8,fill=c,outline=GOLD,width=3)
        text(d,(x+62,281),label,19)
    text(d,(1137,366),"СКЛАД КОНТОРЫ",22,GOLD)
    return im


for item in CATALOG["items"]:
    if not item["asset"]:
        continue
    path = Path(item["asset"].lstrip("/"))
    suffix = item["id"].split("-",1)[1]
    if item["kind"] == "frame":
        drawing=frame(suffix)
        drawing.save(path, lossless=True, method=6)
        drawing.resize((128,128),RESAMPLE).save(Path(item["small"].lstrip("/")), lossless=True, method=6)
    elif item["kind"] == "badge":
        badge(suffix).save(path, lossless=True, method=6)
    else:
        backdrop(suffix).save(path, quality=87, method=6)
cover().save(OUT / "cover.webp", quality=89, method=6)
