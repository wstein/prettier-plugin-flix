---
title: Record alignment with qualified name whitespace
description: Printed whitespace after a qualified-name dot counts toward the width limit.
options: { printWidth: 40 }
---

## Input

```flix
def g(): T = {
    x = Namespace. abcdefghij(),
    longerName = spec#r
}
def h(): T = {
    x = Namespace.abcdefghij(),
    longerName = spec#r
}
```

## Output

```flix
def g(): T = {
    x = Namespace. abcdefghij(),
    longerName = spec#r
}
def h(): T = {
    x          = Namespace.abcdefghij(),
    longerName = spec#r
}
```

```flix printWidth=41
def g(): T = {
    x          = Namespace. abcdefghij(),
    longerName = spec#r
}
def h(): T = {
    x          = Namespace.abcdefghij(),
    longerName = spec#r
}
```
