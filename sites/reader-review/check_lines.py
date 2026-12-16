"""Compare review Markdown with the text in a local, offline wording form."""
from hashlib import sha256
from html import unescape
import json
from pathlib import Path
import re
import sys

HERE = Path(__file__).resolve().parent


def require(ok, why):
    if not ok:
        raise ValueError(why)


def check(raw, wording):
    form = re.findall(r'^const pack=(\{.*\});$', raw, re.M)
    require(len(form)==1, 'expected one offline form')
    desk = json.loads(form[0])
    candidate = (HERE.parent/'reading/candidate.json').read_bytes()
    digest = sha256(candidate).hexdigest()
    require(desk['candidate']==digest, 'different candidate')
    priority = set(desk['pinned'])
    require(len(priority)==len(desk['pinned'])==66,'wrong priority list')
    result = {}
    for language in ('en','ja','es','fa'):
        page=(wording/(language+'.md')).read_text(encoding='utf-8')
        require(page.count(digest)==1, 'wrong review snapshot')
        links = re.findall(r'\]\(#(part-\d+)\)',page)
        anchors = re.findall(r'<a name="(part-\d+)"></a>', page)
        require(links==anchors and len(set(links))==len(links)==5, 'broken contents')
        entries=re.split(r'^\x60([\w.-]+)\x60$',page,flags=re.M)[1:]
        labels=entries[::2]
        require(len(labels)==66 and set(labels)==priority,'unknown or duplicate ID')
        for key, section in zip(labels,entries[1::2]):
            lines=re.findall(r'<p lang="(\w+)" dir="(\w+)">([^<>]*)</p>',section)
            pair=[language] if language=='en' else [language,'en']
            expected=[(code,'rtl' if code=='fa' else 'ltr',desk['base'][code][key]) for code in pair]
            got=[(code,direction,unescape(line)) for code,direction,line in lines]
            require(got==expected,(language,key,'mixed, missing or changed wording'))
        result[language]=len(labels)
    return {'candidate':digest,'local':True,'phrases':result,'nativeReview':'NOT_RUN'}


if __name__=='__main__':
    if len(sys.argv)!=3:
        sys.exit('Usage: check_lines.py FORM.html WORDING_DIRECTORY')
    raw=Path(sys.argv[1]).read_text(encoding='utf-8')
    print(json.dumps(check(raw,Path(sys.argv[2]))))
