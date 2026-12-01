---
compiler: { stubs: [color, record-t] }
title: Do not align record fields with multiline call comments
description: Line comments and multiline block comments inside empty calls keep ordinary field spacing.
options: { printWidth: 80 }
---

## Input

```flix
def h(spec: Spec): T = {
 x = spec#r,
 longerName = Color.white(// note
)
}

def g(spec: Spec): T = {
 x = spec#r,
 longerName = Color.white(/* first
second */)
}
```

## Output

```flix
def h(spec: Spec): T = {
    x = spec#r,
    longerName = Color.white(  // note
    )
}

def g(spec: Spec): T = {
    x = spec#r,
    longerName = Color.white( /* first
second */)
}
```

```flix printWidth=100
def h(spec: Spec): T = {
    x = spec#r,
    longerName = Color.white(  // note
    )
}

def g(spec: Spec): T = {
    x = spec#r,
    longerName = Color.white( /* first
second */)
}
```
