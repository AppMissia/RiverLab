"""Run with Playwright and Chromium against the static site."""
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"))
    page = browser.new_page()
    page.set_default_timeout(6000)
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.goto(os.getenv("RIVERLAB_URL", "http://127.0.0.1:3000/"))

    def click(action):
        page.locator(f'[data-act="{action}"]').click()

    def nav(name):
        page.locator(f'nav [href="#{name}"]').click()
        page.wait_for_selector(f'nav .current[href="#{name}"]')

    def check_size():
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), page.viewport_size

    for width in [320, 390, 575, 768, 960, 1132, 1440]:
        page.set_viewport_size({"width": width, "height": 900})
        check_size()
        assert page.locator(".donut strong").inner_text() == "71,7%"
        click("range:keys")
        assert page.locator(".matrix button.on").count() == 169
        assert page.evaluate("document.querySelector('dialog').scrollWidth <= document.querySelector('dialog').clientWidth")
        click("close")
    click("size:100")
    assert page.locator("input[name=bet]").input_value() == "12"
    click("save")
    nav("history")
    assert page.locator(".record").count() == 1
    page.locator("[name=threshold]").fill("10")
    assert page.locator("#limit").inner_text() == "10"
    with page.expect_download() as event:
        click("csv")
    assert "AhKh,Qh9s4h" in event.value.path().read_text()
    click("load:0")
    click("range:keys")
    click("preset:0")
    click("applyRange")
    assert "Премиум" in page.locator(".rangeBtn").inner_text()
    click("exact:1")
    click("choose:48")
    click("choose:50")
    click("applyCards")
    assert "990 " in page.locator(".footnote").inner_text()
    click("next:0")
    click("next:1")
    assert page.locator(".board small").inner_text() == "Ривер"
    click("clear")
    assert page.locator(".badge").inner_text() == "Монте-Карло"
    click("board:0")
    for c in [0,1,2]:
        click(f"choose:{c}")
    click("applyCards")
    click("graph:1")
    assert page.locator(".dist>div").count() == 9
    click("examples")
    click("example:1")
    assert "-35,19" in page.locator("#decision").inner_text()
    click("mode:0")
    assert "+2,32" in page.locator("#decision").inner_text()
    click("mode:1")
    page.locator("[name=bet]").fill("13")
    assert "Проверьте стеки" in page.locator("#decision").inner_text()
    page.locator("[name=bet]").fill("12")
    click("save")
    page.set_viewport_size({"width":360,"height":810})
    nav("trainer")
    click("quizMode:1")
    click("answer:0")
    check_size()
    click("openQuiz")
    click("examples")
    click("example:2")
    click("run")
    page.wait_for_selector("table")
    assert "75,0%" in page.locator("#strategy").inner_text()
    click("side:1")
    assert page.locator("tbody tr").count() == 6
    check_size()
    click("mode:1")
    click("run")
    page.wait_for_selector("table")
    assert "ICM" in page.locator("#strategy").inner_text()
    check_size()
    nav("history")
    click("historyMode:1")
    check_size()
    click("delete:0")
    click("confirm:0")
    assert page.locator(".record").count() == 0
    assert not errors, errors
    print("Browser checks passed")
    browser.close()
