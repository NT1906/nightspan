import sys,glob,os
from PIL import Image,ImageDraw
out,w,cols=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]); fs=sys.argv[4:]
h=w*9//16; im=Image.new('RGB',(w*cols,h*((len(fs)+cols-1)//cols)))
for i,f in enumerate(fs):
    t=Image.open(f).convert('RGB').resize((w,h),Image.LANCZOS); ImageDraw.Draw(t).text((8,6),os.path.basename(f),fill=(255,60,60)); im.paste(t,((i%cols)*w,(i//cols)*h))
im.save(out,quality=88)
