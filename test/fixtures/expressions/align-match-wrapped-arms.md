---
compiler: { stubs: [match-arm-call] }
title: "Do not align arrows when every match arm body wraps"
description: "With both arms wrapping, alignment padding must still fail the print-width check that includes arm indent (#154). Width 34 prints `case 100 =>` without padding."
group: "Alignment"
options: { printWidth: 34 }
---

## Input

```flix
mod A {
    mod B {
        pub def f(x: Int32): Int32 = match x {
            case 100 => someFunction(1111111111, 1222222222, 1333333333)
            case _otherIntegerValue => someFunction(1111111111, 1222222222, 1333333333)
        }
    }
}
```

## Output

```flix
mod A {
    mod B {
        pub def f(
            x: Int32
        ): Int32 = match x {
            case 100 =>
                someFunction(
                    1111111111,
                    1222222222,
                    1333333333
                )
            case _otherIntegerValue =>
                someFunction(
                    1111111111,
                    1222222222,
                    1333333333
                )
        }
    }
}
```
