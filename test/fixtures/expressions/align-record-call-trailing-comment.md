---
title: Align record call fields with trailing comments
description: A comment before a moved comma does not change the measured call width.
options: { printWidth: 40 }
---

## Input

```flix
def h(): T = {
    x = Namespace.abcdefghij() // note
,
    longerName = spec#r
}
```

## Output

```flix
def h(): T = {
    x          = Namespace.abcdefghij(),  // note
    longerName = spec#r
}
```
