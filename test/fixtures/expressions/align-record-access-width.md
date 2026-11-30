---
title: Record selection and call width limits
description: Values at the width limit align; a comment inside a call prevents alignment.
options: { printWidth: 40 }
---

## Input

```flix
def f(): T = {x = spec#abcdefghijklmnopq, longerName = Color.white()}
def g(): T = {x = Namespace.abcdefghij(), longerName = spec#r}
def h(): T = {x = spec#r, longerName = Color.white(/* note */)}
```

## Output

```flix
def f(): T = {
    x          = spec#abcdefghijklmnopq,
    longerName = Color.white()
}
def g(): T = {
    x          = Namespace.abcdefghij(),
    longerName = spec#r
}
def h(): T = {
    x = spec#r,
    longerName = Color.white( /* note */)
}
```
