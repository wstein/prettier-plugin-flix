---
title: Do not align record fields with multiline call comments
description: Line comments and multiline block comments inside empty calls keep ordinary field spacing.
options: { printWidth: 80 }
---

## Input

```flix
def h(): T = {
 x = spec#r,
 longerName = Color.white(// note
)
}

def g(): T = {
 x = spec#r,
 longerName = Color.white(/* first
second */)
}
```

## Output

```flix
def h(): T = {
    x = spec#r,
    longerName = Color.white(  // note
    )
}

def g(): T = {
    x = spec#r,
    longerName = Color.white( /* first
second */)
}
```

```flix printWidth=100
def h(): T = {
    x = spec#r,
    longerName = Color.white(  // note
    )
}

def g(): T = {
    x = spec#r,
    longerName = Color.white( /* first
second */)
}
```
