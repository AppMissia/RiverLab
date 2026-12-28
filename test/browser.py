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
    assert page.locator("#rows tbody tr").count() == 6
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
    nav("stats")
    click("demo")
    for width in [320,390,575,768,960,1132,1440]:
        page.set_viewport_size({"width":width,"height":900})
        check_size()
    click("position:BB")
    assert "BB" in page.locator(".performance h2").inner_text()
    click("demo")
    page.get_by_role('button', name='Импорт .txt').click()
    demo_path = os.path.join(os.path.dirname(__file__), "example.txt")
    page.locator("#sourceFile").set_input_files(demo_path)
    click("acceptImport")
    assert "+7,20" in page.locator(".numbers").inner_text()
    click("movie:100001")
    assert page.locator("#player .card.empty").count()==5
    click("step:1")
    page.locator("input[name=frame]").fill("5")
    assert page.locator("#player .card.empty").count()==2
    page.locator("input[name=frame]").fill("16")
    assert "+7,20" in page.locator("#player").inner_text()
    click("close")
    nav("bank")
    assert "+3,60" in page.locator(".numbers").inner_text()
    click("bookType:1")
    click("bookEdit:t101")
    assert page.locator("[name=cost]").input_value()=="5.5"
    page.locator("[name=prize]").fill("10")
    page.locator("[name=bonus]").fill("1")
    page.locator("#bookForm button[type=submit]").click()
    assert "100,0%" in page.locator(".numbers").inner_text()
    assert "+5,50" in page.locator(".numbers").inner_text()
    click("bookType:0")
    click("bookAdd")
    page.locator("[name=room]").fill("Test room")
    page.locator("[name=net]").fill("-5.5")
    page.locator("#bookForm button[type=submit]").click()
    assert "-1,90" in page.locator(".numbers").inner_text()
    page.locator("[name=bookRoom]").select_option("Test room")
    assert "-5,50" in page.locator(".numbers").inner_text()
    page.locator("[name=currency]").select_option("EUR")
    assert page.locator(".numbers").count()==0
    page.locator("[name=currency]").select_option("USD")
    with page.expect_download() as report:
        click("bookCsv")
    assert "Test room" in report.value.path().read_text()
    page.locator("[data-act^='bookEdit:m']").click()
    click("bookDelete")
    click("bookConfirm")
    for width in [320,360,390,575,768,890,960,1132,1440]:
        page.set_viewport_size({"width":width,"height":900})
        check_size()
    nav("stats")
    click("gameType:1")
    assert "-2,10" in page.locator(".numbers").inner_text()
    click("startDrills")
    assert "В игре" not in page.locator("main").inner_text()
    page.locator("[name=drillRange]").select_option("1")
    click("respond:1")
    assert page.locator("tbody tr").first.locator("td").nth(1).inner_text()=="Фолд"
    click("advance")
    assert "Упущенное EV" in page.locator(".metrics").inner_text()
    click("endDrill")
    click("replay:100002")
    assert page.locator("[name=pot]").input_value()=="4.8"
    assert page.locator("[name=bet]").input_value()=="2"
    assert "фолд" in page.locator(".replay").inner_text()
    click("save")
    nav("stats")
    page.get_by_role('button', name='Импорт .txt').click()
    page.locator("#sourceFile").set_input_files(demo_path)
    page.get_by_text("Повторов 2", exact=False).wait_for()
    click("close")
    click("clearHands")
    click("removePlayed")
    nav("history")
    page.set_viewport_size({"width":365,"height":800})
    click("partition:1")
    assert page.locator(".record").count()==1
    click("holdout")
    assert "Контрольная выборка" in page.locator("#checkPolicy").inner_text()
    assert page.locator("[name=threshold]").is_disabled()
    check_size()
    click("partition:0")
    click("delete:1")
    click("confirm:1")
    click("import:csv")
    page.locator("#sourceFile").set_input_files(event.value.path())
    click("acceptImport")
    assert page.locator(".record").count()==2
    page.reload()
    assert page.locator(".record").count()==2
    assert not errors, errors
    print("Imports, statistics and holdout checks passed")
    nav("analysis")
    click("mode:0")
    page.locator("details.rake summary").click()
    page.locator("[name=rake]").fill("5")
    page.locator("[name=cap]").fill("1")
    assert "Порог с рейком" in page.locator("#decision").inner_text()
    click("mode:1")
    page.locator("[name=players]").select_option("10")
    assert page.locator(".triple input").count()==20
    assert "Премия за риск" in page.locator("#decision").inner_text()
    check_size()
    nav("solver")
    click("mode:0")
    click("presetBets:0")
    click("run")
    page.locator("#heat button").first.wait_for()
    assert page.locator("#heat button").count()==169
    page.locator('.branchBar [data-act="branch:2"]').click()
    click("rank:AA")
    assert page.locator("#rows tbody tr").count()==6
    check_size()
    with page.expect_download() as solver_download:
        click("solverCsv")
    assert "deltaEV" in solver_download.value.path().read_text()
    assert not errors,errors
    browser.close()
