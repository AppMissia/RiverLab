"""Walk every decision, check input changes, CSV, exercises and transfers."""
import csv
import os
from playwright.sync_api import sync_playwright
from open_app import open_app

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'))
    p=browser.new_page(viewport={'width':1320,'height':900})
    p.set_default_timeout(12000)
    errors=[]
    p.on('pageerror',lambda err: errors.append(str(err)))
    open_app(p)
    def click(action):
        p.locator(f'[data-act="{action}"]').click()
    def field(name):
        return p.locator(f'[name="{name}"]')
    def check(name):
        for width in [320,375,600,768,960,1320]:
            p.set_viewport_size({'width':width,'height':900})
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),(name,width)
        if os.getenv('SCREENSHOTS'):
            p.evaluate('document.fonts.ready')
            p.screenshot(path=f'{name}.png',full_page=True)
    def solve():
        click('compute')
        p.locator('.treeMap').wait_for()
        assert p.locator('.treeMap button').count()==169
    p.locator('nav [href="#solver"]').click()
    p.locator('[href="#raises"]').click()
    solve()
    assert p.locator('.treePaths button').count()==6
    assert p.locator('.actionEv tbody tr').nth(1).locator('td').last.inner_text()=='+1,770 BB'
    assert p.locator('.treeRates b').all_inner_texts()==['16,7%','77,1%','1,3%','4,9%']
    check('docs/raises')
    with p.expect_download() as dl:
        click('treeCsv')
    with open(dl.value.path(),encoding='utf8') as f:
        rows=list(csv.DictReader(f))
    assert len(set(x['node'] for x in rows))==6
    assert set(x['action'] for x in rows)=={'fold','call','raise','jam'}
    assert rows[1]['call_bb']=='2' and rows[1]['unit']=='BB'
    click('treeHand:KK')
    for i,count in enumerate([4,4,3,2,2,2]):
        field('decisionNode').select_option(str(i))
        assert p.locator('.actionEv tbody tr').count()==count
        if i in [1,3,5]:
            assert p.locator('.treeMap button:disabled').count()>0
    click('treePath:2')
    assert p.locator('.rareLine').is_visible()
    assert field('decisionNode').input_value()=='2'
    click('treePath:0')
    click('treeQuiz')
    for i in range(10):
        click('treePick:'+str(i%4))
        assert 'Потеря EV' in p.locator('#labResult').inner_text()
        click('treeNext')
    assert 'Решено рук · 10' in p.locator('#labResult').inner_text()
    click('treeBack')
    click('treeDepth:15')
    assert not p.locator('.treeMap').count()
    click('openSeat:1')
    click('mode:1')
    field('pko').check()
    for i,val in enumerate(['60','150','30']):
        field('head'+str(i)).fill(val)
    field('iterations').select_option('250')
    solve()
    assert p.locator('.treePaths button').count()==4
    click('treePath:1')
    assert ' $' in p.locator('.actionEv').inner_text()
    check('../raises-pko')
    field('threeTo').fill('2.9')
    click('compute')
    p.get_by_text('Проверьте сценарий').wait_for()
    field('threeTo').fill('0')
    solve()
    assert p.locator('.treePaths button').count()==2
    p.locator('[href="#resteal"]').click()
    p.wait_for_url('**#resteal')
    field("threeTo").wait_for(state="detached")
    field('openTo').fill('2.25')
    click('compute')
    click('expandTree')
    p.wait_for_url('**#raises')
    field("threeTo").wait_for()
    assert field('openTo').input_value()=='2.25'
    assert field('threeTo').input_value()=='6.75'
    assert field('s0').input_value()=='14'
    solve()
    assert not errors,errors
    print('Raise tree, EV, transfers, sizing, PKO, training and CSV passed')
    browser.close()
