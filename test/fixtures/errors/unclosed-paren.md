---
title: A syntax error is reported, nothing is printed
description: "The incomplete declaration must raise a syntax error before the formatter writes any output."
status: error
compiler: { errors: [{ code: E6629, line: 1 }] }
---

## Input

```flix
def f(: Int32 = 1
```
