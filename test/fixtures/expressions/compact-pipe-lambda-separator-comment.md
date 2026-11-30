---
title: Keep a separator comment on a nested pipeline idempotent
options: { printWidth: 100 }
---

## Input

```flix
def f() = {let missing = screens() |> List.flatMap(source -> screens() |> List.filterMap(target -> if (leadsTo(paths, source, target)) None else Some((source, target)))) // note
; missing}
```

## Output

```flix
def f() = {
    let missing =
        screens()
            |> List.flatMap(
                source ->
                    screens()
                        |> List.filterMap(
                            target ->
                                if (leadsTo(paths, source, target)) None else Some((source, target))
                        )
            );  // note
    missing
}
```

```flix printWidth=60
def f() = {
    let missing =
        screens()
            |> List.flatMap(
                source ->
                    screens()
                        |> List.filterMap(
                            target ->
                                if (
                                    leadsTo(
                                        paths,
                                        source,
                                        target
                                    )
                                )
                                    None
                                else
                                    Some((source, target))
                        )
            );  // note
    missing
}
```
