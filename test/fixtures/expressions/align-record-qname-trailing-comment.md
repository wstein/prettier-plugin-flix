---
compiler: { stubs: [color, record-t] }
title: Align record qualified names with trailing comments
description: A comment before a moved comma does not change the measured qualified-name width; an internal comment prevents alignment.
options: { printWidth: 40 }
---

## Input

```flix
def h(spec: Spec): T = {
    x = Namespace.abcdefghij() // note
,
    longerName = spec#r
}

def i(spec: Spec): T = {
    x = Namespace./* note */abcdefghij(),
    longerName = spec#r
}
```

## Output

```flix
def h(spec: Spec): T = {
    x          = Namespace.abcdefghij(),  // note
    longerName = spec#r
}

def i(spec: Spec): T = {
    x = Namespace./* note */abcdefghij(),
    longerName = spec#r
}
```
