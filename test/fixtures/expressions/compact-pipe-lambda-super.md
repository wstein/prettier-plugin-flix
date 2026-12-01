---
compiler: { stubs: [compact-pipe] }
title: Format a pipeline starting with a superclass method call
options: { printWidth: 60 }
---

## Input

```flix
import java.lang.Object

def example(a: Int32): Object \ IO = new Object {
    def hashCode(_this: Object): Int32 \ IO = {
        let x = super.hashCode() |> f(y -> veryLongFunctionName(anotherLongFunctionName(y + a)));
        x
    }
}
```

## Output

```flix
import java.lang.Object

def example(a: Int32): Object \ IO = new Object {
    def hashCode(_this: Object): Int32 \ IO = {
        let x = super.hashCode() |> f(y ->
            veryLongFunctionName(
                anotherLongFunctionName(y + a)
            ));
        x
    }
}
```
