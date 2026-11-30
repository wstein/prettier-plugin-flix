---
compiler: { stubs: [bool-index] }
title: "Boolean literal as a type argument"
group: "Types and constraints"
source: "https://github.com/flix/flix/blob/v0.80.0/main/test/flix/Test.Type.Bool.flix#L612"
---

## Input

```flix
def mkTrue(): B[true] = B.B
```

## Output

```flix
def mkTrue(): B[true] = B.B
```
