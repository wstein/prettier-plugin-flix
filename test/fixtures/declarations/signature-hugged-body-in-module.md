---
compiler: { stubs: [channel-wait] }
title: "Measure the hugged body at the width left inside the module"
description: "The first line of a hugged body that shares the `=` line is printed at the print width minus the declaration indent, so a def inside a module reserves the same room as pass 2."
group: "Calls and function signatures"
options: { printWidth: 45 }
---

## Input

```flix
mod M {
    def wait(c: Port, d: Deadline): Unit \ { Chan, NonDet } = match isWithin(d / 1_000, (0, 86_400)) {
        case true => Channel.recv(c)
        case false => ()
    }

    pub def await(c: Port, deadline: Deadline): Unit \ { Chan, NonDet } = wait(c, deadline)
}
```

## Output

```flix
mod M {
    def wait(c: Port, d: Deadline): Unit \ {
        Chan,
        NonDet
    } = match isWithin(
        d / 1_000,
        (0, 86_400)
    ) {
        case true  => Channel.recv(c)
        case false => ()
    }

    pub def await(
        c: Port,
        deadline: Deadline
    ): Unit \ { Chan, NonDet } =
        wait(c, deadline)
}
```

```flix printWidth=44
mod M {
    def wait(c: Port, d: Deadline): Unit \ {
        Chan,
        NonDet
    } = match isWithin(
        d / 1_000,
        (0, 86_400)
    ) {
        case true  => Channel.recv(c)
        case false => ()
    }

    pub def await(
        c: Port,
        deadline: Deadline
    ): Unit \ { Chan, NonDet } =
        wait(c, deadline)
}
```
