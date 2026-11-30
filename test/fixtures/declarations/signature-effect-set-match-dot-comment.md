---
compiler: { stubs: [channel-wait] }
title: "Fit a match signature with an own-line comment after an access dot"
description: "A comment touches the method dot so Flix reads it as an access. The following own-line comment stays before the method name at both widths."
group: "Calls and function signatures"
options: { printWidth: 40 }
---

## Input

```flix
mod Demo {
    @CompileTest
    def wait(c: Port, some: String): Unit \ { Chan, NonDet } = match some./* text */
        // own
        substring(0, 1) {
        case _ => Channel.recv(c)
    }
}
```

## Output

```flix
mod Demo {
    @CompileTest
    def wait(
        c: Port,
        some: String
    ): Unit \ {
        Chan,
        NonDet
    } = match some./* text */

        // own
        substring(0, 1) {
        case _ => Channel.recv(c)
    }
}
```

```flix printWidth=41
mod Demo {
    @CompileTest
    def wait(
        c: Port,
        some: String
    ): Unit \ {
        Chan,
        NonDet
    } = match some./* text */

        // own
        substring(0, 1) {
        case _ => Channel.recv(c)
    }
}
```
