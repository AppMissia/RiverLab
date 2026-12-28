"""Exercise exact equity, both blind strategies, CSV and practice offline."""
import csv
import os
from playwright.sync_api import sync_playwright
from open_app import open_app

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'))
    p=browser.new_page(viewport={'width':1320,'height':900})
    p.set_default_timeout(10000)
    errors=[]
    p.on("pageerror",lambda err: errors.append(str(err)))
    open_app(p)

    def click(act):
        p.locator(f'[data-act="{act}"]').click()

    def check(name):
        for width in (320,375,768,960,1320):
            p.set_viewport_size({'width':width,'height':900})
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),(width,name)
        if os.getenv('SCREENSHOTS') and name in ('preflop','preflop-bb'):
            p.evaluate('document.fonts.ready')
            p.screenshot(path=f'docs/{name}.png',full_page=True)

    def solve():
        click('compute')
        p.locator('.pushMap').wait_for()
        assert p.locator('.pushMap button').count()==169

    p.locator('[href="#field"]').first.click()
    p.locator('[name=fieldSeats]').select_option('2')
    click('fieldClear')
    assert p.locator('[name=fieldSamples]').is_hidden()
    click('fieldRun')
    p.locator('.seatShare').first.wait_for()
    assert 'Точный расчёт' in p.locator('#fieldReport').inner_text()
    assert not p.locator('.nextGrid').count()
    p.locator('nav [href="#solver"]').click()
    p.locator('[href="#push"]').first.click()
    click('mode:0')
    click('preDepth:10')
    solve()
    assert p.locator('.preRates strong').all_inner_texts()[:2]==['58,3%','36,6%']
    check('preflop')
    click('preSeat:1')
    click('inspect:AA')
    assert 'Колл 100,00%' in p.locator('#labResult').inner_text()
    with p.expect_download() as exported:
        click('preCsv')
    with open(exported.value.path(),encoding='utf8') as f:
        rows=list(csv.DictReader(f))
    assert len(rows)==338 and rows[169]['position']=='BB' and rows[169]['hand']=='AA'
    assert float(rows[169]['frequency'])>.9999 and float(rows[169]['ev_vs_fold'])>0
    click('preQuiz')
    for i in range(10):
        assert f'Рука {i+1} из 10' in p.locator('#labResult').inner_text()
        click('preAnswer:'+str(i%2))
        assert 'EV' in p.locator('#labResult .call').inner_text()
        click('preNext')
    assert 'Упущенное EV' in p.locator('#labResult').inner_text()
    click('preBack')
    click('mode:1')
    p.locator('[name=pko]').check()
    for i,val in enumerate(['80','120','50']):
        p.locator(f'[name=head{i}]').fill(val)
    click('preMode:2')
    solve()
    assert ' $' in p.locator('#labResult').inner_text()
    click('inspect:AJs')
    check('preflop-bb')
    click('preSeat:0')
    assert p.locator('[data-act=preQuiz]').count()==0
    click('preMode:0')
    p.locator('[name=iterations]').select_option('250')
    solve()
    assert '250 итераций' in p.locator('#labDetail').inner_text()
    click('preQuiz')
    click('preDepth:15')
    assert p.locator('[data-act=preBack]').count()==0
    assert p.locator('[name=s0]').input_value()=='14.5'
    assert not errors,errors
    print('Preflop equity, mixed strategies, practice, PKO and CSV passed')
    browser.close()
