---
title: "Record braces have no inner padding"
description: "Record types, literals, patterns and updates print as `{x = T}` with no space after `{` or before `}`. Effect sets and schema braces keep a space. An open record that starts with `|` keeps `{ | a}`. A bare `{ x }` keeps block padding. A single-field literal `{x = 1}` stays unpadded. A source-broken record body stays vertical."
group: "Expressions"
options: { printWidth: 80 }
---

## Input

```flix
def typed(r: { x = Int32, y = String | a }): Int32 = r#x
def lit(): { x = Int32, y = String } = { x = 1, y = "a" }
def single(): { start = Int32 } = { start = 0 }
def margin(): { margin = String } = { margin = "|" }
def upd(r: { x = Int32 | a }): { x = Int32 | a } = { x = 2 | r }
def pat(r: { x = Int32 | a }): Int32 = match r {
    case { x = n | _ } => n
}
def open(_r: { | a }): Int32 = 1
def effect(rx: Receiver[Unit]): Unit \ { Chan, NonDet } = Channel.recv(rx)
def schema(_x: #{ A(Int32) }): Unit = ()
def blockLike(x: Int32): Int32 = { x }
def nested(): Unit = {
    let _s = { alpha = 1, beta = { inner1 = 100000, inner2 = 2, inner3 = 3, inner4 = 4 } };
    ()
}
def vertical(): { x = Int32, y = Int32 } = {
    x = 1,
    y = 2
}
```

## Output

```flix
def typed(r: {x = Int32, y = String | a}): Int32 = r#x
def lit(): {x = Int32, y = String} = {x = 1, y = "a"}
def single(): {start = Int32} = {start = 0}
def margin(): {margin = String} = {margin = "|"}
def upd(r: {x = Int32 | a}): {x = Int32 | a} = {x = 2 | r}
def pat(r: {x = Int32 | a}): Int32 = match r {
    case {x = n | _} => n
}
def open(_r: { | a}): Int32 = 1
def effect(rx: Receiver[Unit]): Unit \ { Chan, NonDet } = Channel.recv(rx)
def schema(_x: #{ A(Int32) }): Unit = ()
def blockLike(x: Int32): Int32 = { x }
def nested(): Unit = {
    let _s = {
        alpha = 1,
        beta = {inner1 = 100000, inner2 = 2, inner3 = 3, inner4 = 4}
    };
    ()
}
def vertical(): {x = Int32, y = Int32} = {
    x = 1,
    y = 2
}
```

```flix printWidth=40
def typed(r: {
    x = Int32,
    y = String | a
}): Int32 = r#x
def lit(): {x = Int32, y = String} = {
    x = 1,
    y = "a"
}
def single(): {start = Int32} = {
    start = 0
}
def margin(): {margin = String} = {
    margin = "|"
}
def upd(r: {x = Int32 | a}): {
    x = Int32 | a
} = {x = 2 | r}
def pat(r: {
    x = Int32 | a
}): Int32 = match r {
    case {x = n | _} => n
}
def open(_r: { | a}): Int32 = 1
def effect(rx: Receiver[Unit]): Unit
    \ { Chan, NonDet } =
    Channel.recv(rx)
def schema(_x: #{ A(Int32) }): Unit = ()
def blockLike(x: Int32): Int32 = { x }
def nested(): Unit = {
    let _s = {
        alpha = 1,
        beta = {
            inner1 = 100000,
            inner2 = 2,
            inner3 = 3,
            inner4 = 4
        }
    };
    ()
}
def vertical(): {
    x = Int32,
    y = Int32
} = {
    x = 1,
    y = 2
}
```
