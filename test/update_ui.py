"""Native panel states in offline documents with a stubbed WebView2 bridge."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv("CHROMIUM","/usr/bin/chromium"))
    for name,width in [("RiverLab.html",1300),("public/Flow.html",425)]:
        p=browser.new_page(viewport={"width":width,"height":820})
        p.set_default_timeout(3500)
        p.context.set_offline(True)
        errors=[]
        p.on("pageerror",lambda e:errors.append(str(e)))
        p.route("**/*",lambda route:route.fulfill(path=root/name,content_type="text/html; charset=utf-8"))
        p.goto("https://riverlab.example/")
        assert p.locator('#updateButton').count()==0
        p.evaluate("""()=>{
            window.chrome.webview={postMessage:msg=>window.sent=msg};
            window.riverDesktop=true;
        }""")
        p.add_script_tag(content=(root/"desktop/update-ui.js").read_text())
        state=dict(Version="0.8.0",Installed=True,Enabled=True,Busy=False,Ready="",Message="Проверка при запуске раз в сутки.")
        def update(**values):
            state.update(values)
            p.evaluate("value=>window.riverUpdate(value)",state)
        update()
        p.locator("#updateButton").click()
        assert p.locator("#updateVersion").is_visible()
        assert p.locator("#updateAuto").is_checked()
        p.locator("#updateAuto").uncheck()
        assert p.evaluate("window.sent")=="updates:off"
        update(Enabled=False)
        assert not p.locator('#updateNow').is_visible()
        p.locator("#updateAuto").check()
        assert p.evaluate("window.sent")=="updates:on"
        update(Enabled=True)
        p.locator("#updateNow").click()
        assert p.evaluate("window.sent")=="updates:check"
        update(Busy=True)
        assert p.locator('#updateNow').is_disabled()
        update(Ready='0.9.0',Busy=False)
        assert '0.9.0' in p.locator("#updateResult").inner_text()
        p.keyboard.press('Escape')
        assert '0.9.0' in p.locator('#updateButton').inner_text()
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        update(Ready="",Installed=False,Enabled=False)
        p.locator('#updateButton').click()
        assert 'Переносная' in p.locator('#updateDescription').inner_text()
        assert not p.locator('#updateAuto').is_visible()
        assert not errors,errors
        p.close()
    browser.close()
    print("Installed, disabled, checking, staged and portable update panels passed")
