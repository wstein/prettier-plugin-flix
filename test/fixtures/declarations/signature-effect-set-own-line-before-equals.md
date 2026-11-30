---
compiler: { stubs: [recv-n] }
title: "Do not reserve a hugged-body trailer when `=` follows an own-line comment"
description: "An own-line comment before `=` keeps the equals and body off the signature line; only the gap before that comment is reserved."
group: "Calls and function signatures"
options: { printWidth: 100 }
---

## Input

```flix
def wait(rx: Receiver[Int32], n: Int32, tx: Sender[List[Int32]]): Unit \ { Chan, NonDet }
// own
= Channel.send(recvN(n, rx), tx)
```

## Output

```flix
def wait(rx: Receiver[Int32], n: Int32, tx: Sender[List[Int32]]): Unit \ { Chan, NonDet }
// own
= Channel.send(recvN(n, rx), tx)
```

```flix printWidth=60
def wait(
    rx: Receiver[Int32],
    n: Int32,
    tx: Sender[List[Int32]]
): Unit \ { Chan, NonDet }
// own
= Channel.send(recvN(n, rx), tx)
```
