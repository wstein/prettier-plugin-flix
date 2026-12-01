---
title: "Checked Java upcast"
group: "Additional language constructs"
source: "https://github.com/flix/flix/blob/v0.80.0/main/test/flix/Test.Exp.CheckedCast.flix#L70"
---

## Input

```flix
import java.lang.Object

def upcast(x: String): Object = checked_cast(x)
```

## Output

```flix
import java.lang.Object

def upcast(x: String): Object = checked_cast(x)
```
