import base64, hashlib, json
from pathlib import Path
root = Path(__file__).resolve().parent
src = root / 'src'
data = json.loads((src/'catalog.json').read_text(encoding='utf8'))
for key, page in data['pages'].items():
    page['body'] = (src/'pages'/(key+'.html')).read_text(encoding='utf8')
data['styles'] = {p.name:p.read_text(encoding='utf8') for p in sorted((src/'css').glob('*.css'))}
data['glass'] = (src/'glass.css').read_text(encoding='utf8')
code = '\n;\n'.join((src/'js'/name).read_text(encoding='utf8') for name in ('lucide.min.js','form-layout.js','design-viewer.js'))
assert '</script' not in code.lower()
digest = base64.b64encode(hashlib.sha256(code.encode()).digest()).decode()
content = json.dumps(data,ensure_ascii=False,separators=(',',':')).replace('<',r'\u003c')
template = (src/'template.html').read_text(encoding='utf8')
output = template.replace('@@DIGEST@@',digest).replace('@@VIEWER@@',code).replace('@@RULES@@','{}').replace('@@DATA@@',content)
(root/'index.html').write_bytes(output.encode())
