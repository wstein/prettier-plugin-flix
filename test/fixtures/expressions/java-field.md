---
compiler: { stubs: [assert] }
title: "Select a Java field"
group: "Additional language constructs"
source: "https://github.com/flix/flix/blob/v0.80.0/main/test/flix/Test.Exp.Jvm.GetField.flix#L10"
---

## Input

```flix
import java.awt.Point

@Test
def testGetField02(): Unit \ Assert + IO =
    assertEq(expected = 43, new Point(42, 43).y)
```

## Output

```flix
import java.awt.Point

@Test
def testGetField02(): Unit \ Assert + IO =
    assertEq(expected = 43, new Point(42, 43).y)
```
