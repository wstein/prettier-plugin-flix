---
compiler: { stubs: [color, record-t] }
title: Align record call fields with trailing comments
description: A comment before a moved comma does not change the measured call width.
options: { printWidth: 40 }
---

## Input

```flix
def h(spec: Spec): T = {
    x = Namespace.abcdefghij() // note
,
    longerName = spec#r
}
```

## Output

```flix
def h(spec: Spec): T = {
    x          = Namespace.abcdefghij(),  // note
    longerName = spec#r
}
```
