#!/usr/bin/env python
"""Corrige un texte de leçon à la fois dans tools/course-src/<module>*.js et dans courses.json (sans relancer le build).
Usage : python tools/course-patch.py patches.json  — liste de {module, old, new[, json_only]} (json_only pour git/docker, sans source JS) ; old doit être unique dans courses.json
(sans guillemets doubles ni antislash, pour que le texte soit identique dans la source JS)."""
import json, glob, sys, io
patches = json.load(open(sys.argv[1], encoding='utf8'))
cj = open('courses.json', encoding='utf8').read()
c = json.loads(cj)
for p in patches:
    mod, old, new = p['module'], p['old'], p['new']
    assert '"' not in old and '\\' not in old, 'old : pas de guillemets ni antislash : ' + old[:50]
    n = 0
    def walk(o):
        global n
        if isinstance(o, dict):
            for k, v in list(o.items()):
                if isinstance(v, str) and old in v: o[k] = v.replace(old, new); n += 1
                else: walk(v)
        elif isinstance(o, list):
            for i, v in enumerate(o):
                if isinstance(v, str) and old in v: o[i] = v.replace(old, new); n += 1
                else: walk(v)
    m = next(x for x in c['modules'] if x['id'] == mod)
    walk(m)
    assert n == 1, f'{mod} : {n} occurrences de « {old[:50]} » dans courses.json'
    if p.get('json_only'):
        print('ok (courses.json seul)', mod, old[:50]); continue
    files = glob.glob(f'tools/course-src/{mod}*.js')
    hit = 0
    for f in files:
        s = open(f, encoding='utf8').read()
        if old in s:
            assert s.count(old) == 1, f'{f} : plusieurs occurrences'
            open(f, 'w', encoding='utf8').write(s.replace(old, new)); hit += 1
    assert hit == 1, f'{mod} : texte introuvable dans la source JS ({hit}) : ' + old[:50]
    print('ok', mod, old[:50])
open('courses.json', 'w', encoding='utf8').write(json.dumps(c, ensure_ascii=False, indent=2) + '\n')
