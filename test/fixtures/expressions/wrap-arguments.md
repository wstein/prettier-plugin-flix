---
compiler: { stubs: [wrap-args] }
title: Long argument lists wrap one per line
description: "When the call no longer fits, the formatter places one argument per line."
---

## Input

```flix
def f(): Int32 = g("aaaaaaaaaaaaaa", "bbbbbbbbbbbbbbbbbb", "cccccccccccccccccc", "dddddddddddddddddd")
```

## Output

```flix
def f(): Int32 =
    g(
        "aaaaaaaaaaaaaa",
        "bbbbbbbbbbbbbbbbbb",
        "cccccccccccccccccc",
        "dddddddddddddddddd"
    )
```

```flix printWidth=120
def f(): Int32 = g("aaaaaaaaaaaaaa", "bbbbbbbbbbbbbbbbbb", "cccccccccccccccccc", "dddddddddddddddddd")
```
