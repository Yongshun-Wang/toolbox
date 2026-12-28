"""Check the built store bundle is exactly the shared extension except intentional channel differences."""
import json
import subprocess
import sys
import unittest
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "extension"
DIST = ROOT / "store" / "dist"

class BuildParity(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        subprocess.run([sys.executable, str(ROOT/"store/build_store.py")], check=True)

    def test_shared_files_are_byte_identical(self):
        exceptions = {"manifest.json", "seed.js", "bg.js", "updater.js", "README.md"}
        for f in SOURCE.rglob("*"):
            if f.is_file() and f.relative_to(SOURCE).as_posix() not in exceptions:
                with self.subTest(f=f.name):
                    self.assertEqual(f.read_bytes(), (DIST/f.relative_to(SOURCE)).read_bytes())
        self.assertEqual((SOURCE/"common.js").read_bytes(), (DIST/"common.js").read_bytes())
        self.assertIn("const storage =", (DIST/"common.js").read_text())
        self.assertIn("async function getState()", (DIST/"common.js").read_text())

    def test_channel_only_permissions_update_and_version(self):
        local, store = [json.loads((p/"manifest.json").read_text()) for p in (SOURCE,DIST)]
        self.assertEqual(local["version"],store["version"])
        self.assertEqual(local["chrome_url_overrides"],store["chrome_url_overrides"])
        self.assertEqual(local["action"],store["action"])
        self.assertEqual(store["permissions"],["storage","unlimitedStorage","contextMenus","activeTab"])
        self.assertNotIn("host_permissions",store)
        self.assertEqual(store["optional_host_permissions"],["<all_urls>"])
        self.assertIn("function checkUpdate", (SOURCE/"updater.js").read_text())
        self.assertNotIn("function checkUpdate", (DIST/"updater.js").read_text())
        self.assertNotIn("github.com", (DIST/"updater.js").read_text())
        for name in ("newtab.html", "popup.html", "about.html"):
            self.assertTrue((DIST/name).is_file())
        self.assertIn("updater.js", (DIST/"popup.html").read_text())
        self.assertIn("updater.js", (DIST/"about.html").read_text())

    def test_zip_has_manifest_and_resources_at_root(self):
        with zipfile.ZipFile(ROOT/"store/toolbox-edge-store.zip") as z:
            self.assertEqual(z.testzip(),None)
            m=json.loads(z.read("manifest.json"))
            for path in [*m["icons"].values(), "background.js", "newtab.html", "popup.html", "about.html", "common.js", "updater.js", "CHANGELOG.md"]:
                with self.subTest(path=path):
                    self.assertIn(path,z.namelist())
            self.assertTrue(all(not n.startswith("dist/") for n in z.namelist()))

if __name__ == "__main__":
    unittest.main()
