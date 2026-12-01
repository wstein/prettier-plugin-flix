---
title: A comment after a closing bracket does not break the call
description: "A trailing comment on the call as a whole must not make the argument list expand."
group: "Calls, blocks, and control flow"
---

## Input

```flix
def f(): Int32 = Int32.abs(1) // trailing
def h(a: Int32, b: Int32): Int32 = Int32.max(a, b) /* inline */
```

## Output

```flix
def f(): Int32 = Int32.abs(1)  // trailing
def h(a: Int32, b: Int32): Int32 = Int32.max(a, b) /* inline */
```
