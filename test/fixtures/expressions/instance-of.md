---
compiler: { stubs: [assert] }
title: "Java instanceof expression"
group: "Additional language constructs"
source: "https://github.com/flix/flix/blob/v0.80.0/main/test/flix/Test.Exp.Jvm.Instanceof.flix#L70"
---

## Input

```flix
import java.lang.Number
@Test
def testInstanceof14(): Unit \ Assert =
    assertFalse(123 instanceof Number)
```

## Output

```flix
import java.lang.Number
@Test
def testInstanceof14(): Unit \ Assert = assertFalse(123 instanceof Number)
```
