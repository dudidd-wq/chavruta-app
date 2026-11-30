import sys
sys.path.insert(0, "/workspace/chavruta/work/cite-corr-pilot-20261126")
sys.path.insert(0, "/workspace/chavruta/work/pr539")
sys.path.insert(0, "/workspace/chavruta/work/cite-corr-pilot-20261126/v2")
import run_pilots as rp
APP='/workspace/news-20261130/chavruta-app'
def _show(path):
    return open(f'{APP}/{path}',encoding='utf-8').read()
rp.show=_show
import resolve_v2 as R
R.rp.show=_show
