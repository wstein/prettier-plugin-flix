---
compiler: { stubs: [recv-n] }
title: Wrap at signature boundaries
description: "Keep a short return type, record or effect set together when a clause can move to a continuation line."
maxVersion: "0.80.0"
options: { flixVersion: "0.80.0" }
---

## Input

```flix
mod Prompt {
    pub def confirm(p: a, default: {default = Bool}): Bool \ Sys.Console with ToString[a] = Sys.Console.confirm(p, default)
}
def wait(rx: Receiver[Int32], n: Int32, tx: Sender[List[Int32]]): Unit \ { Chan, NonDet } =
    Channel.send(recvN(n, rx), tx)
pub def lookup(m: Map[a, b], k: a): Option[b] with Order[a], ToString[b], Eq[b], Hash[a] = Map.get(k, m)
```

## Output

```flix
mod Prompt {
    pub def confirm(p: a, default: {default = Bool}): Bool \ Sys.Console
        with ToString[a] = Sys.Console.confirm(p, default)
}
def wait(rx: Receiver[Int32], n: Int32, tx: Sender[List[Int32]]): Unit
    \ { Chan, NonDet } = Channel.send(recvN(n, rx), tx)
pub def lookup(m: Map[a, b], k: a): Option[b]
    with Order[a], ToString[b], Eq[b], Hash[a] = Map.get(k, m)
```

```flix printWidth=50
mod Prompt {
    pub def confirm(p: a, default: {
        default = Bool
    }): Bool \ Sys.Console with ToString[a] =
        Sys.Console.confirm(p, default)
}
def wait(
    rx: Receiver[Int32],
    n: Int32,
    tx: Sender[List[Int32]]
): Unit \ { Chan, NonDet } =
    Channel.send(recvN(n, rx), tx)
pub def lookup(m: Map[a, b], k: a): Option[b]
    with Order[a], ToString[b], Eq[b], Hash[a] =
    Map.get(k, m)
```

```flix printWidth=60
mod Prompt {
    pub def confirm(p: a, default: {default = Bool}): Bool
        \ Sys.Console with ToString[a] =
        Sys.Console.confirm(p, default)
}
def wait(
    rx: Receiver[Int32],
    n: Int32,
    tx: Sender[List[Int32]]
): Unit \ { Chan, NonDet } = Channel.send(recvN(n, rx), tx)
pub def lookup(m: Map[a, b], k: a): Option[b]
    with Order[a], ToString[b], Eq[b], Hash[a] =
    Map.get(k, m)
```

```flix printWidth=70
mod Prompt {
    pub def confirm(p: a, default: {default = Bool}): Bool
        \ Sys.Console with ToString[a] =
        Sys.Console.confirm(p, default)
}
def wait(rx: Receiver[Int32], n: Int32, tx: Sender[List[Int32]]): Unit
    \ { Chan, NonDet } = Channel.send(recvN(n, rx), tx)
pub def lookup(m: Map[a, b], k: a): Option[b]
    with Order[a], ToString[b], Eq[b], Hash[a] = Map.get(k, m)
```
