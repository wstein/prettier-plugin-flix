---
compiler: { stubs: [arrow-boundaries] }
title: "Wrap a return arrow chain, effect sum and constraints separately"
description: "The arrow chain stays together when it fits. An oversized effect sum breaks at its outer operators, and the final constraint list reserves room for the equals sign."
group: "Types and constraints"
options: { printWidth: 40 }
---

## Input

```flix
pub def f13(_: (a, b), _: (c, d, e)): Int32 -> Int32 -> Txxxxxxxxxxxxx \ (ef - Logger) + Fs.FileWrite + Abort + Net.Http + Fs.FileRead with Order[a], Order[b], Order[c], Order[d], Order[e] = x -> _ -> x
```

## Output

```flix
pub def f13(_: (a, b), _: (c, d, e)):
    Int32 -> Int32 -> Txxxxxxxxxxxxx
    \ (ef - Logger)
        + Fs.FileWrite
        + Abort
        + Net.Http
        + Fs.FileRead
    with
        Order[a],
        Order[b],
        Order[c],
        Order[d],
        Order[e] =
    x -> _ -> x
```
