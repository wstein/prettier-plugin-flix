---
compiler: { stubs: [wrap-args] }
title: Long argument lists wrap one per line
description: "When the call no longer fits, the formatter places one argument per line."
---

## Input

```flix
def f(aaaaaaaaaaaaaaaa: Int32, bbbbbbbbbbbbbbbbbbbb: Int32, cccccccccccccccccccc: Int32, dddddddddddddddddddd: Int32): Int32 = g(aaaaaaaaaaaaaaaa, bbbbbbbbbbbbbbbbbbbb, cccccccccccccccccccc, dddddddddddddddddddd)
```

## Output

```flix
def f(
    aaaaaaaaaaaaaaaa: Int32,
    bbbbbbbbbbbbbbbbbbbb: Int32,
    cccccccccccccccccccc: Int32,
    dddddddddddddddddddd: Int32
): Int32 =
    g(
        aaaaaaaaaaaaaaaa,
        bbbbbbbbbbbbbbbbbbbb,
        cccccccccccccccccccc,
        dddddddddddddddddddd
    )
```

```flix printWidth=120
def f(
    aaaaaaaaaaaaaaaa: Int32,
    bbbbbbbbbbbbbbbbbbbb: Int32,
    cccccccccccccccccccc: Int32,
    dddddddddddddddddddd: Int32
): Int32 = g(aaaaaaaaaaaaaaaa, bbbbbbbbbbbbbbbbbbbb, cccccccccccccccccccc, dddddddddddddddddddd)
```
