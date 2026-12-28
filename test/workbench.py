"""End-to-end tests for RiverLab 0.4 features. Optional SCREENSHOTS=1 saves demo views."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
from open_app import open_app

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"))
    p = browser.new_page(viewport={"width":1320,"height":880})
    p.set_default_timeout(12000)
    errors = []
    p.on("pageerror", lambda err: errors.append(str(err)))
    open_app(p)

    def click(act):
        p.locator(f'[data-act="{act}"]').click()

    def go(name):
        p.locator(f'a[href="#{name}"]').first.click()
        p.locator(f'nav a.current[href="#{name}"], .labTabs a.active[href="#{name}"]').first.wait_for()

    def check(name):
        if os.getenv("SCREENSHOTS"):
            p.locator("#toast.shown").wait_for(state="detached")
            p.evaluate("document.fonts.ready")
            p.wait_for_function('getComputedStyle(document.querySelector("#toast")).opacity==="0"')
        for width in [320,375,412,768,960,1320]:
            p.set_viewport_size({"width":width,"height":900})
            assert p.evaluate("document.documentElement.scrollWidth <= innerWidth"), (name,width)
            if os.getenv("SCREENSHOTS") and width in (375,1320):
                filename = f"docs/{name}.png" if width==1320 else f"../{name}-phone.png"
                if name=="review":
                    p.locator("#audit").screenshot(path=filename)
                else:
                    p.screenshot(path=filename,full_page=True)

    go("solver")
    go("turn")
    p.locator("[name=iterations]").select_option("50")
    click("compute")
    p.locator(".riverDeck").wait_for()
    assert p.locator(".riverDeck button").count()==52
    click("route:1")
    click("runout:0")
    click("turnSide:1")
    assert p.locator(".comboList b").count()>0
    check("turn")
    click("mode:1")
    p.locator('[name=s0]').fill("10")
    click("compute")
    p.get_by_text("Проверьте сценарий").wait_for()
    p.locator('[name=s0]').fill("20")
    click("compute")
    p.locator(".riverDeck").wait_for()
    go("push")
    click("mode:0")
    p.locator("[name=s1]").fill("4")
    p.locator("[name=samples]").select_option("2000")
    click("compute")
    p.locator(".pushMap").wait_for()
    assert "4,50 BB" in p.locator("#labResult").inner_text()
    p.locator("[name=s1]").fill("16")
    assert p.locator(".pushMap").count()==0
    click("mode:1")
    p.locator("[name=samples]").select_option("6000")
    click("compute")
    p.locator(".pushMap").wait_for()
    assert p.locator(".pushMap button").count()==169
    click("inspect:72o")
    check("push")
    click("keepPush")
    go("trainer")
    go("library")
    p.locator('[data-act^="trainRange:"]').first.click()
    click("rangeAnswer:1")
    assert p.locator(".answerMap button").count()==169
    click("nextRange")
    click("finishRange")
    click("editRange")
    p.locator("#rangeTitle").fill('Test <mark>')
    click("toggle:AA")
    click("toggle:KK")
    click("keepRange")
    assert "Test <mark>" in p.locator("main").inner_text()
    go("analysis")
    click("range:keys")
    p.locator(".rangeSave summary").click()
    click("loadRange")
    assert p.locator(".matrix .on").count()==2
    click("applyRange")
    assert "Свой диапазон" in p.locator(".rangeBtn").inner_text()
    go("stats")
    demo_file=Path(__file__).with_name("example.txt")
    p.get_by_role("button",name="Импорт .txt").click()
    p.locator("#useAliases").uncheck()
    p.locator("#sourceFile").set_input_files(demo_file)
    click("acceptImport")
    assert "Профили соперников · 0" in p.locator("#profiles").inner_text()
    p.get_by_role("button",name="Импорт .txt").click()
    p.locator("#sourceFile").set_input_files(demo_file)
    p.get_by_text("Обновлено 2",exact=False).wait_for()
    click("acceptImport")
    assert p.locator(".record").count()==1
    p.locator("#profiles summary").click()
    p.locator('[data-act^="opponent:"]').first.click()
    assert "Игрок" in p.locator(".depth").inner_text()
    click("resetFilters")
    p.locator('[name=depthFilter]').select_option("1")
    assert p.locator(".record").count()==0
    click("resetFilters")
    click("auditStart")
    p.locator(".auditLine").first.wait_for()
    p.locator('[data-act^="auditOpen:"]').first.click()
    p.locator(".replay").wait_for()
    click("backStats")
    click("startDrills")
    click("respond:0")
    click("advance")
    click("retryDrill")
    click("respond:1")
    click("advance")
    assert "1 из 1" in p.locator("main").inner_text()
    click("endDrill")
    click("demo")
    click("auditStart")
    p.locator(".auditLine").first.wait_for()
    assert p.locator("#auditReport .postStats b").all_text_contents()[::3]==["24","0"]
    check("review")
    if os.getenv("PLAN_SCREENSHOT"):
        p.locator("#trainingPlan").screenshot(path="docs/training-plan.png")
    assert p.locator("#trainingPlan .practiceCard").count()>=1
    click("auditPage:10")
    assert "11–20" in p.locator(".auditPager").inner_text()
    click("auditPage:20")
    assert p.locator(".auditLine").count()==4
    click("drillGroup:0")
    p.locator('[data-act="respond:1"]').wait_for()
    click("endDrill")
    click("auditStart")
    p.locator(".auditLine").first.wait_for()
    click("drillMissed")
    p.locator('[data-act="respond:1"]').wait_for()
    click("endDrill")
    click("demo")
    assert p.locator(".record").count()==1
    p.reload()
    assert "Профили соперников · 1" in p.locator("#profiles").inner_text()
    go("trainer")
    go("library")
    assert p.locator(".libraryItem").count()==2
    p.locator('[data-act^="trainRange:"]').first.click()
    for i in range(10):
        click("rangeAnswer:1")
        if i<9:
            click("nextRange")
    assert "из 10" in p.locator("#rangeQuiz h3").inner_text()
    p.locator('[data-act^="editRange:"]').first.click()
    p.locator("#rangeTitle").fill("SB test")
    click("keepRange")
    assert not p.locator("#rangeQuiz").is_visible()
    p.locator('[data-act^="deleteRange:"]').first.click()
    p.locator('[data-act^="confirmRange:"]').click()
    assert p.locator(".libraryItem").count()==1
    assert not errors,errors
    print("Two-street, shove, range, profile and review checks passed")
    browser.close()
