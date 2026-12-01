---
compiler: { stubs: [compact-pipe] }
title: Count module indentation for a pipeline doc comment head
options: { printWidth: 51 }
---

## Input

```flix
mod M { def example(a: Int32): Int32 = { let x = a |> f(abcdefghijklmnopqrstuv -> /// note
 g(x)); x }}
```

## Output

```flix
mod M {
    def example(a: Int32): Int32 = {
        let x = a
            |> f(abcdefghijklmnopqrstuv -> /// note
                g(x)
            );
        x
    }
}
```

```flix printWidth=50
mod M {
    def example(a: Int32): Int32 = {
        let x = a |> f(
            abcdefghijklmnopqrstuv -> /// note
                g(x)
        );
        x
    }
}
```
