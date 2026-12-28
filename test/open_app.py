"""Use the live dev server or supply just the release HTML with networking disabled."""
import os
from pathlib import Path


def open_app(page):
    if not os.getenv("RIVERLAB_OFFLINE"):
        page.goto(os.getenv("RIVERLAB_URL", "http://127.0.0.1:3000/"))
        return

    # A secure origin enables Web Crypto and persistent storage. No server is used.
    url = "http://localhost:3000/RiverLab.html"
    html = Path(__file__).resolve().parents[1] / "RiverLab.html"
    page.context.set_offline(True)

    def standalone(route):
        if route.request.url.split("#")[0] == url:
            route.fulfill(path=html, content_type="text/html; charset=utf-8")
        else:
            route.abort()

    page.route("**/*", standalone)
    page.goto(url)
