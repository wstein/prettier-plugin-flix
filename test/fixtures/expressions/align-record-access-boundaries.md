---
compiler: { stubs: [color, record-t] }
title: Record alignment with access and call boundaries
description: Comments and calls with arguments keep ordinary spacing; a short record remains compact.
options: { printWidth: 40 }
---

## Input

```flix
def a(spec: Spec): T = {x = spec /* note */ #r, longerName = Color.white()}
def b(spec: Spec): T = {x = foo(1), longerName = spec#r}
def c(spec: Spec): T = {x = spec#r, longerName = Color.white()}
```

## Output

```flix
def a(spec: Spec): T = {
    x = spec/* note */ #r,
    longerName = Color.white()
}
def b(spec: Spec): T = {
    x = foo(1),
    longerName = spec#r
}
def c(spec: Spec): T = {
    x          = spec#r,
    longerName = Color.white()
}
```

```flix printWidth=80
def a(spec: Spec): T = {x = spec/* note */ #r, longerName = Color.white()}
def b(spec: Spec): T = {x = foo(1), longerName = spec#r}
def c(spec: Spec): T = {x = spec#r, longerName = Color.white()}
```
