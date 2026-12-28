"""Synthetic screenshot with known glyphs, two cash sizes and a tournament conversion."""
import os
from base64 import b64decode
from pathlib import Path
from playwright.sync_api import sync_playwright
from open_app import open_app

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv("CHROMIUM","/usr/bin/chromium"))
    p=browser.new_page(viewport={"width":1380,"height":930})
    p.set_default_timeout(6000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    open_app(p)
    p.locator('.openShots').click()
    p.locator('#emptyUpload').wait_for()

    def sample(i):
        image=p.evaluate("""async i=>{
          const c=document.createElement('canvas'),ctx=c.getContext('2d');
          c.width=900;c.height=550;
          ctx.fillStyle='#0d2124';ctx.fillRect(0,0,900,550);
          const fill=ctx.createRadialGradient(450,270,15,450,270,450);
          fill.addColorStop(0,'#11594c');fill.addColorStop(1,'#09392f');
          ctx.fillStyle=fill;ctx.strokeStyle='#245d53';ctx.lineWidth=14;
          ctx.beginPath();ctx.ellipse(450,270,417,225,0,0,2*Math.PI);ctx.fill();ctx.stroke();
          const cards=i===1?[49,46,40,35,9]:[20,41,45,2,48];
          ctx.textAlign='center';
          cards.forEach((n,j)=>{
            const x=j<2?354+j*102:305+(j-2)*102,y=j<2?344:146;
            ctx.fillStyle='#f8fafc';ctx.beginPath();ctx.roundRect(x,y,90,132,7);ctx.fill();
            ctx.fillStyle=['#202739','#dd2343','#176dc3','#09825f'][n%4];
            ctx.font='bold 38px Arial';ctx.fillText('23456789TJQKA'[n>>2].replace('T','10'),x+45,y+50);
            ctx.font='34px Arial';ctx.fillText('♠♥♦♣'[n%4],x+45,y+102);
          });
          ctx.fillStyle='#abc5bf';ctx.font='bold 15px Arial';ctx.fillText('БАНК',450,85);ctx.fillText('СТАВКА',700,237);
          ctx.fillStyle='white';ctx.font='bold 24px Arial';ctx.fillText(i===1?'18.5':'350',450,116);ctx.fillText(i===1?'6,25':'100',700,268);
          const f=await new Promise(r=>c.toBlob(r));
          const data=new DataTransfer();data.items.add(new File([f],'demo.png',{type:'image/png'}));
          document.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data}));
          return c.toDataURL().split(',')[1];
        }""",i)
        if os.getenv('SCREENSHOTS') and i==1:
            (Path(__file__).resolve().parents[1]/'docs/table-example.png').write_bytes(b64decode(image))
        p.locator(f'[data-shot="{i}"]').wait_for()
        p.locator('#scanPhoto').click()
        p.locator('#scanSurface img').wait_for()
        p.wait_for_function('document.querySelector("#scanSurface img").naturalWidth===900')

    def draw(x,y,w,h):
        r=p.locator('#scanSurface').bounding_box()
        p.mouse.move(r['x']+x*r['width']/900,r['y']+y*r['height']/550)
        p.mouse.down()
        p.mouse.move(r['x']+(x+w)*r['width']/900,r['y']+(y+h)*r['height']/550,steps=4)
        p.mouse.up()

    def fields():
        return p.locator('.scanRow :is(select,input)').evaluate_all("a=>a.map(x=>x.value)")

    sample(1)
    assert fields()[:5]==['49','46','40','35','9'],fields()
    draw(392,92,116,34)
    draw(657,242,86,34)
    assert fields()[7:]==['18.5','6.25'],fields()
    p.locator('#storeBoxes').click()
    p.locator('#scanGross').check()
    p.locator('.scanRow select').first.select_option('46')
    assert p.locator('#useScan').is_disabled()
    p.locator('[data-zone="0"]').click()
    draw(358,349,82,119)
    assert not p.locator('#useScan').is_disabled(),fields()
    for w in [320,375,768,1090,1380]:
        p.set_viewport_size({"width":w,"height":930})
        assert p.locator("#photoViewer").evaluate("d=>d.scrollWidth<=d.clientWidth"),w
    if os.getenv('SCREENSHOTS'):
        p.locator('#toast.shown').wait_for(state='detached')
        p.locator('#photoViewer').screenshot(path=str(Path(__file__).resolve().parents[1]/'docs/reader.png'))
    p.locator('#useScan').click()
    p.locator('#photoViewer').wait_for(state='hidden')
    assert p.locator('#flowPot').input_value()=='12.25'
    p.reload()
    assert p.locator('#flowBet').input_value()=='6.25'
    p.locator('#scanPhoto').click()
    p.locator('.scanRow input').last.fill("12345")
    p.locator('#exitScan').click()
    assert p.locator('#flowBet').input_value()=='6.25'
    sample(2)
    p.locator('#recallBoxes').click()
    assert fields()==['20','41','45','2','48','','','350','100'],fields()
    p.locator('#scanBlind').fill('50')
    p.locator('#scanGross').check()
    assert "5,000 BB" in p.locator('#scanSummary').inner_text()
    p.locator('#useScan').click()
    p.locator('#photoViewer').wait_for(state='hidden')
    p.locator('[data-type="1"]').click()
    p.locator('#analyzeShot').click()
    assert p.locator('[name=pot]').input_value()=='5'
    assert p.locator('[name=bet]').input_value()=='2'
    assert not errors,errors
    print('Automatic card detection, selection, template, amount conversion, corrections, cancel and tournament handoff passed')
    # Exercise the matcher on all 52 cards separately from the end-to-end review dialog.
    glyphs=browser.new_page()
    root=Path(__file__).resolve().parents[1]
    glyphs.add_script_tag(content='\n'.join((root/'src'/(name+'.js')).read_text()
        for name in ['math','recognize','reader'])+'\nconst P=Poker;')
    for size in [24,38]:
        failed,amounts=glyphs.evaluate("""async size=>{
         const c=document.createElement('canvas'),ctx=c.getContext('2d');c.width=1300;c.height=870;
         ctx.fillStyle='green';ctx.fillRect(0,0,1300,870);
         for(let i=0;i<52;i++){
         let x=i%13*100,y=Math.floor(i/13)*140;
         ctx.fillStyle='white';ctx.fillRect(x,y,90,132);
         ctx.fillStyle=['black','red','blue','#063'][i%4];ctx.textAlign='center';
         ctx.font='bold '+size+'px Arial';ctx.fillText(P.ranks[i>>2].replace('T','10'),x+45,y+50);
         ctx.font=(size===38?34:23)+'px Arial';ctx.fillText('♠♥♦♣'[i%4],x+45,y+102);
         }
         ctx.fillStyle='white';ctx.textAlign='left';ctx.font='bold 24px Arial';
         const values=['12.5','6','10','88','6,25','132','5.45','20','100','12345','39','7'];
         values.forEach((s,i)=>ctx.fillText(s,i*100+5,620));
         const image=new Image();image.src=c.toDataURL();await image.decode();
         const r=makeReader(image),fail=[];
         for(let i=0;i<52;i++){
         const v=r.read([(i%13*100+3)/1300,(Math.floor(i/13)*140+3)/870,84/1300,126/870]);if(v!==i)fail.push([i,v]);
         }
         return [fail,values.map((s,i)=>[s,r.read([i*100/1300,590/870,100/1300,40/870],true)])]
        }""",size)
        assert not failed,failed
        assert all(source.replace(',', '.')==result for source,result in amounts),amounts
    glyphs.close()
    browser.close()
