content = open(r'c:\Users\Liatris\Documents\SMUnite\generate_manual.py', encoding='utf-8').read()
content = content.replace('\u2013', '-').replace('\u2019', "'").replace('\u2018', "'")
open(r'c:\Users\Liatris\Documents\SMUnite\generate_manual.py', 'w', encoding='utf-8').write(content)
print('fixed')
