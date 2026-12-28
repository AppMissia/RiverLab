"""Pack the two offline x64 applications, readme and notices deterministically."""
from hashlib import sha256
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

folder = Path(__file__).resolve().parent
archive = folder.parent / "RiverLab-Windows-x64.zip"
with ZipFile(archive,"w") as package:
    for name in ("RiverLab.exe","RiverLabFlow.exe","README.md","NOTICES.md"):
        contents = (folder/name).read_bytes()
        if name.endswith(".exe"):
            assert contents[:2] == b"MZ"
            pos = int.from_bytes(contents[60:64],"little")
            assert contents[pos:pos+6] == b"PE\0\0\x64\x86"
            standalone = name == "RiverLabFlow.exe"
            html = folder.parent / ("public/Flow.html" if standalone else "RiverLab.html")
            assert html.read_bytes().replace(b"<script>",b"<script>window.riverDesktop=true;",1) in contents
            assert (b"function solveTurn(" in contents) != standalone
        else:
            contents = b"\xef\xbb\xbf" + contents.decode("utf8").replace("\r\n","\n").replace("\n","\r\n").encode("utf8")
            name = name.replace(".md",".txt")
        item = ZipInfo(name, (2026,1,1,0,0,0))
        item.create_system = 0
        item.external_attr = 0x20
        package.writestr(item,contents,compress_type=ZIP_DEFLATED)
with ZipFile(archive) as check:
    assert check.testzip() is None
print(sha256(archive.read_bytes()).hexdigest(),archive.name)
