---
compiler: { stubs: [color, record-t] }
title: Align record fields with an inline call comment
description: A one-line block comment inside an empty call counts toward the aligned width.
options: { printWidth: 41 }
---

## Input

```flix
def h(spec: Spec): T = {
    x = spec#r,
    longerName = Color.white(/* note */)
}
```

## Output

```flix
def h(spec: Spec): T = {
    x          = spec#r,
    longerName = Color.white( /* note */)
}
```

```flix printWidth=80
def h(spec: Spec): T = {
    x          = spec#r,
    longerName = Color.white( /* note */)
}
```

```flix printWidth=100
def h(spec: Spec): T = {
    x          = spec#r,
    longerName = Color.white( /* note */)
}
```

```flix printWidth=40
def h(spec: Spec): T = {
    x = spec#r,
    longerName = Color.white( /* note */)
}
```
