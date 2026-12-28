"""Check desktop and mobile layouts plus all new calculations in Chromium."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright
from open_app import open_app

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv("CHROMIUM","/usr/bin/chromium"))
    p=b.new_page(viewport={"width":1320,"height":890})
    p.set_default_timeout(8000)
    errors=[]
    p.on("pageerror",lambda e:errors.append(str(e)))
    open_app(p)
    def click(s):
        p.locator(f'[data-act="{s}"]').click()
    def goto(h):
        p.locator(f'a[href="#{h}"]').first.click()
    def check(name):
        for w in [320,360,390,480,610,768,960,1024,1320]:
            p.set_viewport_size({"width":w,"height":900})
            assert p.evaluate("document.documentElement.scrollWidth <= innerWidth"),(name,w,p.evaluate("document.documentElement.scrollWidth"))
        if os.getenv('SCREENSHOTS'):
            p.mouse.move(0,0)
            p.screenshot(path=str(Path(__file__).parents[1]/"docs"/(name+".png")),full_page=True)

    goto('field')
    click("fieldRun")
    p.locator(".fieldMap").wait_for()
    assert p.locator(".seatShare").count()==3
    p.locator("[name=fieldSeat]").select_option("1")
    p.locator(".fieldMap button:not([disabled])").first.click()
    assert 'вес' in p.locator("#fieldInspect").inner_text()
    check("equity")
    with p.expect_download() as data:
        click("fieldCsv")
    assert data.value.path().read_text().startswith('seat,group')
    p.locator("[name=fieldSeats]").select_option("6")
    click("range:group5")
    click("preset:0")
    click("applyRange")
    click("fieldRun")
    p.locator(".fieldMap").wait_for()
    assert p.locator(".seatShare").count()==6
    click("fieldCopy")
    click("fieldRun")
    p.locator(".nextGrid button").first.click()
    p.locator(".nextGrid button").first.wait_for()
    assert 'Тёрн' in p.locator('.studioLayout').inner_text()
    click("hand1:0")
    click("choose:50") if not p.locator('[data-act="choose:50"]').is_disabled() else p.locator('.deck button:enabled').first.click()
    p.locator('.deck button:enabled').first.click()
    click("applyCards")
    assert p.locator('.fieldSeat .card:not(.empty)').count()==4
    goto('pressure')
    click("duel:0-3")
    p.locator("[name=risk_bounties_3]").fill("30")
    assert "30,00 $" in p.locator("#riskResult").inner_text()
    check('icm')
    p.locator("[name=riskCount]").select_option("10")
    p.locator('[data-act="duel:9-1"]').click()
    assert p.locator(".riskTable button").count()==90
    check('final-table')
    goto("variance")
    p.locator(".fan").wait_for()
    check('variance')
    p.locator('[name=var_sd]').fill('0')
    p.locator('[name=var_rate]').fill('-10')
    click("riskRun")
    assert "100,0%" in p.locator("#varianceReport").inner_text()
    click("riskSource:1")
    assert "хотя бы две записи" in p.locator("#varianceReport").inner_text()
    goto("solver")
    p.locator("[name=allowRaise]").check()
    p.locator("[name=lock]").check()
    click('range:lockKeys')
    click("preset:0")
    click('applyRange')
    click("run")
    p.locator("#heat button").first.wait_for()
    click("side:2")
    assert "Чек-рейз" in p.locator("#rows").inner_text()
    click("side:3")
    assert "Ответный колл" in p.locator("#rows").inner_text()
    check("raise")
    with p.expect_download() as out:
        click("solverCsv")
    assert "callRaise" in out.value.path().read_text()
    goto('stats')
    click('demo')
    p.locator('#insights summary').click()
    click('groupFilter:AKs')
    assert p.locator('.record').count()==6
    assert p.locator('#insights details').get_attribute('open') is not None
    click('groupFilter:AKs')
    assert p.locator('.record').count()==20
    p.locator('[name=kindReport]').select_option('1')
    assert 0<p.locator('.record').count()<20
    click('resetFilters')
    p.locator('[name=sessionReport]').select_option('1')
    p.locator('#insights summary').click()
    check('tracker')
    assert not errors,errors
    print('Multiway, runouts, ICM matrix, simulation, locks, raises, exports and layouts passed')
    b.close()
