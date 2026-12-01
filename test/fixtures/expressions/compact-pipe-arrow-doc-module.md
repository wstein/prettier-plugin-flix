---
compiler: { stubs: [compact-pipe] }
title: Count module indentation for a pipeline line comment head
options: { printWidth: 51 }
---

## Input

```flix
mod M { pub def example(a: Int32): Int32 = { let x = a |> f(abcdefghijklmnopqrstuv -> // note
 g(abcdefghijklmnopqrstuv)); x }}
```

## Output

```flix
mod M {
    pub def example(a: Int32): Int32 = {
        let x = a
            |> f(abcdefghijklmnopqrstuv ->  // note
                g(abcdefghijklmnopqrstuv));
        x
    }
}
```

```flix printWidth=50
mod M {
    pub def example(a: Int32): Int32 = {
        let x = a |> f(
            abcdefghijklmnopqrstuv ->  // note
                g(abcdefghijklmnopqrstuv));
        x
    }
}
```
