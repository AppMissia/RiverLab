"""BB facing an open, comparison sizes, range editing and training."""
import csv
import os
from playwright.sync_api import sync_playwright
from open_app import open_app

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'))
    p=browser.new_page(viewport={'width':1320,'height':900})
    p.set_default_timeout(10000)
    errors=[]
    p.on('pageerror',lambda err: errors.append(str(err)))
    open_app(p)
    def click(action):
        p.locator(f'[data-act="{action}"]').click()
    def field(name):
        return p.locator(f'[name="{name}"]')
    def solve():
        click('compute')
        p.locator('.pushMap').wait_for()
        assert p.locator('.pushMap button').count()==169
    def check(name):
        for width in [320,375,600,768,960,1320]:
            p.set_viewport_size({'width':width,'height':900})
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),(name,width)
        if os.getenv('SCREENSHOTS'):
            p.evaluate('document.fonts.ready')
            p.screenshot(path=f'{name}.png',full_page=True)
    p.locator('nav [href="#solver"]').click()
    p.locator('[href="#resteal"]').click()
    solve()
    assert '4,00 BB' in p.locator('#labDetail').inner_text()
    assert p.locator('.preRates strong').all_inner_texts()[:2]==['14,3%','60,1%']
    assert p.locator('.sizeReport tbody tr').count()==3
    assert p.locator('.sizeReport .chosen td').last.inner_text()=='+0,151 BB'
    check('docs/resteal')
    click('openSize:3')
    p.locator('.pushMap').wait_for()
    assert field('openTo').input_value()=='3'
    assert '4,50 BB' in p.locator('#labDetail').inner_text()
    click('preSeat:1')
    assert p.locator('.pushMap button:disabled').count()>100
    click('inspect:AKs')
    assert 'AKs у BTN' in p.locator('.sizeReport').inner_text()
    click('keepPush')
    assert p.evaluate("JSON.parse(localStorage.getItem('riverlab-ranges'))[0].pos")=='BTN'
    click('openSeat:1')
    assert field('s1').input_value()=='14.5'
    click('mode:1')
    field('pko').check()
    for i,val in enumerate(['70','150','50']):
        field('head'+str(i)).fill(val)
    field('openTo').fill('2.2')
    solve()
    click('preSeat:1')
    click('inspect:AJs')
    assert '3,20 BB' in p.locator('#labDetail').inner_text()
    assert p.locator('.sizeReport tbody tr').count()==4
    check('../resteal-pko')
    click('range:openKeys')
    click('preset:4')
    click('toggle:AA')
    click('applyRange')
    click('preMode:2')
    solve()
    assert p.locator('.pushMap button:disabled').count()==168
    with p.expect_download() as dl:
        click('preCsv')
    with open(dl.value.path(),encoding='utf8') as f:
        rows=list(csv.DictReader(f))
    assert len(rows)==170
    assert rows[0]['position']=='BB' and rows[0]['action']=='shove'
    assert rows[-1]['hand']=='AA' and rows[-1]['position']=='SB' and rows[-1]['unit']=='USD'
    click('preQuiz')
    assert '1 из 1' in p.locator('#labResult').inner_text()
    click('preAnswer:1')
    click('preNext')
    assert 'Верно · 1 из 1' in p.locator('#labResult').inner_text()
    click('preBack')
    field('openTo').fill('15')
    click('compute')
    p.get_by_text('Проверьте сценарий').wait_for()
    field('openTo').fill('2.2')
    field('s0').fill('1.4')
    solve()
    assert p.locator('.sizeReport tbody tr').count()==2
    p.locator('[href="#push"]').click()
    p.locator('[data-act="preDepth:10"]').wait_for()
    assert not field('openTo').count()
    assert not errors,errors
    print('Resteal positions, sizes, blockers, table, PKO, quiz and CSV passed')
    browser.close()
