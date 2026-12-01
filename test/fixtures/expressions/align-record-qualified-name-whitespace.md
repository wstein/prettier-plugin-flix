---
compiler: { stubs: [record-t] }
title: Record alignment at a qualified-name width boundary
description: One extra character in a qualified function name determines whether the padded record field fits.
options: { printWidth: 40 }
---

## Input

```flix
def g(spec: Spec): T = {
    x = Namespace.abcdefghijk(),
    longerName = spec#r
}
def h(spec: Spec): T = {
    x = Namespace.abcdefghij(),
    longerName = spec#r
}
```

## Output

```flix
def g(spec: Spec): T = {
    x = Namespace.abcdefghijk(),
    longerName = spec#r
}
def h(spec: Spec): T = {
    x          = Namespace.abcdefghij(),
    longerName = spec#r
}
```

```flix printWidth=41
def g(spec: Spec): T = {
    x          = Namespace.abcdefghijk(),
    longerName = spec#r
}
def h(spec: Spec): T = {
    x          = Namespace.abcdefghij(),
    longerName = spec#r
}
```
