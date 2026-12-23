import sys
sys.path.insert(0, "/workspace/chavruta/work/cite-corr-pilot-20261126")
sys.path.insert(0, "/workspace/chavruta/work/pr539")
sys.path.insert(0, "/workspace/chavruta/work/cite-corr-pilot-20261126/v2")
from pathlib import Path
from common import APP
from vendor import resolve_v2 as R

def _show(path):
    return (Path(APP) / path).read_text(encoding='utf-8')

R.rp.show=_show
