---
compiler: { stubs: [channel-wait] }
title: "Preserve spacing across access dots with or without comments"
description: "The first own-line comment drives the break even when an inline block comment follows. An uncommented method call keeps its access dot tight."
group: "Calls and function signatures"
options: { printWidth: 40 }
---

## Input

```flix
mod BlockComment {
    @CompileTest
    def wait(c: Port, some: String): Unit \ { Chan, NonDet } = match some./* text */
        /* keep */
        substring(0, 1) {
        case _ => Channel.recv(c)
    }
}

mod MixedComments {
    @CompileTest
    def wait(c: Port, some: String): Unit \ { Chan, NonDet } = match some./* text */
        /* first */ /* inline */ substring(0, 1) {
        case _ => Channel.recv(c)
    }
}

def access(s: String): String = s.substring(0, 1)
```

## Output

```flix
mod BlockComment {
    @CompileTest
    def wait(
        c: Port,
        some: String
    ): Unit \ {
        Chan,
        NonDet
    } = match some./* text */

        /* keep */
        substring(0, 1) {
        case _ => Channel.recv(c)
    }
}

mod MixedComments {
    @CompileTest
    def wait(
        c: Port,
        some: String
    ): Unit \ {
        Chan,
        NonDet
    } = match some./* text */

        /* first *//* inline */substring(
        0,
        1
    ) {
        case _ => Channel.recv(c)
    }
}

def access(s: String): String =
    s.substring(0, 1)
```
