"""Local Flow inbox, cross-window handoff and review, with Windows-like offline origins."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

base=Path(__file__).resolve().parents[1]
sample=base/"docs/analysis.png"
url="https://riverlab.invalid/"
csp="default-src 'none'; img-src blob: data:; font-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; worker-src blob:; base-uri 'none'; form-action 'none'"
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv("CHROMIUM","/usr/bin/chromium"))
    ctx=browser.new_context(offline=True)
    errors=[]
    def window(name,width):
        p=ctx.new_page()
        p.set_default_timeout(5000)
        p.set_viewport_size({"width":width,"height":900})
        p.on("pageerror",lambda err: errors.append(str(err)))
        p.route("**/*", lambda r:r.fulfill(path=base/name,content_type="text/html; charset=utf-8",headers={"Content-Security-Policy":csp,"Cache-Control":"no-store"}))
        p.goto(url)
        return p

    def width_check(p,widths):
        for w in widths:
            p.set_viewport_size({"width":w,"height":900})
            assert p.evaluate("document.documentElement.scrollWidth <= innerWidth"),(w,p.url)
    def screenshot(p,name):
        if os.getenv("SCREENSHOTS"):
            p.locator("#toast.shown").wait_for(state="detached")
            p.wait_for_timeout(200)
            p.screenshot(path=str(base/("docs/"+name+".png")),full_page=True)
    def send(p,action):
        p.evaluate("""async action=>{
          const canvas=document.createElement('canvas');
          canvas.width=600;canvas.height=400;
          const c=canvas.getContext('2d');c.fillStyle='#147856';c.fillRect(0,0,600,400);
          const png=await new Promise(r=>canvas.toBlob(r));
          const data=new DataTransfer();
          data.items.add(new File([png],'test.png',{type:'image/png'}));
          document.dispatchEvent(action==='paste'?new ClipboardEvent('paste',{clipboardData:data}):new DragEvent('drop',{dataTransfer:data}));
        }""",action)
    p=window("public/Flow.html",435)
    p.locator("#emptyUpload").wait_for()
    assert p.evaluate("typeof window.Poker")== "undefined"
    assert p.locator("nav, [data-act], #decision, .shotDeck, #shotCards").count()==0
    p.locator("#flowFiles").set_input_files({"name":"bad.png","mimeType":"image/png","buffer":b"bad"})
    p.get_by_text("Пропущено 1",exact=False).wait_for()
    p.locator('#flowFiles').set_input_files(sample)
    p.locator('#photoNote').fill("Кэш · 100 BB · разбор флопа")
    p.locator("#flowPot").fill("12")
    p.locator("#flowBet").fill("6")
    assert p.locator("#price").inner_text()=="25,0%"
    width_check(p,[320,375,435])
    screenshot(p,"flow")
    p.locator(".flowImage").click()
    p.locator("#actual").click()
    p.locator("#hidePhoto").click()
    p.reload()
    assert "100 BB" in p.locator("#photoNote").input_value()
    assert p.locator("#price").inner_text()=="25,0%"
    p.close()
    a=window("RiverLab.html",1320)
    a.locator(".openShots").click()
    assert "100 BB" in a.locator("#photoNote").input_value()
    a.locator("#suggestShot").click()
    assert a.locator(".shotSlots [data-slot]:not([disabled])").count()==5
    for card in [49,45,41,28,9]:
        assert a.locator(f'[data-pick="{card}"]').is_disabled()
    assert a.locator('[data-pick="49"]').is_disabled()
    width_check(a,[320,360,390,412,575,768,955,1024,1320])
    screenshot(a,"screenshot-review")
    a.locator("#analyzeShot").click()
    a.locator("#decision").wait_for()
    assert "25,0%" in a.locator("#decision").inner_text()
    assert "71,7%" in a.locator(".donut").inner_text()
    assert a.locator("[name=pot]").input_value()=="12"
    a.locator("[data-act=save]").click()
    a.locator('[data-act="backPhoto:1"]').click()
    a.locator("#undoShot").click()
    assert a.locator("#analyzeShot").is_disabled()
    a.locator('[data-pick="9"]').click()
    a.locator('[data-type="1"]').click()
    a.locator("#analyzeShot").click()
    a.locator("[name=s0]").fill("30")
    a.locator("[name=s1]").fill("10")
    a.locator("[name=p0]").fill("100")
    assert "ICM" in a.locator("#decision").inner_text()
    send(a,"paste")
    a.locator('[data-shot="2"]').wait_for()
    send(a,"drop")
    a.locator('[data-shot="3"]').wait_for()
    a.locator('#photoNote').fill('</textarea><b id="attack">note</b>')
    a.locator('#flowFiles').set_input_files([sample,sample])
    a.locator('[data-shot="5"]').wait_for()
    a.locator('[data-shot="3"]').click()
    assert a.locator("#attack").count()==0
    a.locator("#deletePhoto").click()
    a.locator("#confirmDelete").click()
    a.locator('[data-shot="3"]').wait_for(state="detached")
    # Wait through the empty intermediate render while IndexedDB is read.
    a.wait_for_function("""document.querySelectorAll('[data-shot]').length===4""")
    assert a.locator('[data-shot]').count()==4
    a.locator('nav a[href="#solver"]').click()
    a.locator('[data-act=run]').click()
    a.locator('#heat button').first.wait_for(timeout=14000)
    assert not errors,errors
    print("Offline Flow import, clipboard, drop, shared storage, notes, sizes, cash/ICM transfer and worker passed")
    browser.close()
