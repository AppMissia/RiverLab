"""Verify the PKO walkthrough, final-table export, trainer and saved scenarios."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright
from open_app import open_app

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv("CHROMIUM","/usr/bin/chromium"))
    p=b.new_page(viewport={"width":1320,"height":900})
    p.set_default_timeout(6500)
    errors=[]
    p.on("pageerror",lambda e:errors.append(str(e)))
    open_app(p)

    def click(action):
        p.locator(f'[data-act="{action}"]').click()
    def go(route):
        p.locator(f'a[href="#{route}"]').first.click()
    def fill(name,value):
        p.locator(f'[name="{name}"]').fill(str(value))
    def check(name):
        for width in [320,360,390,480,610,768,960,1024,1320]:
            p.set_viewport_size({"width":width,"height":900})
            assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"),(name,width)
        if os.getenv("SCREENSHOTS"):
            p.locator('#toast.shown').wait_for(state='detached')
            p.wait_for_function('getComputedStyle(document.querySelector("#toast")).opacity==="0"')
            p.mouse.move(0,0)
            p.screenshot(path=str(Path(__file__).parents[1]/"docs"/(name+".png")),full_page=True)

    click('examples')
    click('example:3')
    rows=p.locator('.pkoLine b')
    assert rows.all_inner_texts()==['-7,76 $','+32,02 $','+8,77 $'],rows.all_inner_texts()
    check('pko')
    fill('bet',11)
    assert 'Немедленной выплаты нет' in p.locator('.pkoBreakdown').inner_text()
    click('effectiveBet')
    fill('cashShare',101)
    assert 'от 0 до 100' in p.locator('#decision').inner_text()
    fill('cashShare',50)
    click('save')
    go('pressure')
    click('riskCopy')
    assert p.locator('[name=risk_bounties_1]').input_value()=='200'
    assert '100,00 $' in p.locator('.pkoBreakdown').inner_text()
    check('pko-matrix')
    click('duel:1-0')
    assert '100,00 $' not in p.locator('.pkoBreakdown').inner_text()
    click('riskFormat:0')
    assert p.locator('[name=risk_bounties_1]').input_value()=='0'
    click('riskFormat:1')
    assert p.locator('[name=risk_bounties_1]').input_value()=='200'
    fill('riskShare',75)
    with p.expect_download() as out:
        click('riskCsv')
    values=out.value.path().read_text().splitlines()
    assert len(values)==13 and values[1].split(',')[7:9]==['150','50'],values[:2]
    p.locator('[name=riskCount]').select_option('10')
    assert p.locator('.riskTable button').count()==90
    go('trainer')
    click('quizMode:2')
    assert 'Полные баунти' in p.locator('main').inner_text()
    click('answer:1')
    assert p.locator('.pkoLine').count()==3
    check('pko-trainer')
    click('openQuiz')
    assert p.locator('[name=pko]').is_checked()
    go('history')
    click('historyMode:1')
    click('load:0')
    assert '8,77 $' in p.locator('.pkoBreakdown').inner_text()
    p.locator('[name=players]').select_option('6')
    assert p.locator('[name=head5]').input_value()=='0'
    p.locator('[name=pko]').uncheck()
    assert p.locator('.pkoBreakdown').count()==0
    assert not errors,errors
    print("PKO walkthrough, saved scenario, risk matrix, CSV and quiz passed")
    b.close()
