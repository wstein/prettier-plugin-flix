---
title: "Arrow chain and the effect set share the signature line up to the print width"
description: "A return type arrow chain whose line on the signature stays within the print width keeps its place when only the effect set wraps; one column more moves the chain to its own line."
group: "Types and constraints"
options: { printWidth: 50 }
---

## Input

```flix
pub def hhhhhhhhhhhhhhhhh(_: Int32): a -> b -> a \ (ef - Logger) + Fs.FileWrite + Fs.FileRead + Abort + Net.Http = x -> _ -> x

pub def hhhhhhhhhhhhhhhhhh(_: Int32): a -> b -> a \ (ef - Logger) + Fs.FileWrite + Fs.FileRead + Abort + Net.Http = x -> _ -> x
```

## Output

```flix
pub def hhhhhhhhhhhhhhhhh(_: Int32): a -> b -> a
    \ (ef - Logger)
        + Fs.FileWrite
        + Fs.FileRead
        + Abort
        + Net.Http =
    x -> _ -> x

pub def hhhhhhhhhhhhhhhhhh(_: Int32):
    a -> b -> a
    \ (ef - Logger)
        + Fs.FileWrite
        + Fs.FileRead
        + Abort
        + Net.Http =
    x -> _ -> x
```

```flix printWidth=40
pub def hhhhhhhhhhhhhhhhh(_: Int32):
    a -> b -> a
    \ (ef - Logger)
        + Fs.FileWrite
        + Fs.FileRead
        + Abort
        + Net.Http =
    x -> _ -> x

pub def hhhhhhhhhhhhhhhhhh(_: Int32):
    a -> b -> a
    \ (ef - Logger)
        + Fs.FileWrite
        + Fs.FileRead
        + Abort
        + Net.Http =
    x -> _ -> x
```
