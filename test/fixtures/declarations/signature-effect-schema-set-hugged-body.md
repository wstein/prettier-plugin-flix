---
title: "Keep a schema return type together with a region body"
description: "A Datalog schema in return position precedes the equals sign and a region block."
group: "Calls and function signatures"
options: { printWidth: 50 }
---

## Input

```flix
mod M {
    pub def relations(first: Int32, second: Int32, third: Int32): #{ R(Int32), S(Int32), T(Int32) } = region _rc3 {
        #{ R(first). S(second). T(third). }
    }
}
```

## Output

```flix
mod M {
    pub def relations(
        first: Int32,
        second: Int32,
        third: Int32
    ): #{
        R(Int32),
        S(Int32),
        T(Int32)
    } = region _rc3 {
        #{ R(first). S(second). T(third). }
    }
}
```

```flix printWidth=65
mod M {
    pub def relations(
        first: Int32,
        second: Int32,
        third: Int32
    ): #{ R(Int32), S(Int32), T(Int32) } = region _rc3 {
        #{ R(first). S(second). T(third). }
    }
}
```
