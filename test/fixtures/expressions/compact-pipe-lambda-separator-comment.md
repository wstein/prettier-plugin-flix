---
compiler: { stubs: [compact-pipe] }
title: Keep a separator comment on a nested pipeline idempotent
options: { printWidth: 100 }
---

## Input

```flix
def example(): List[(String, String)] = {let missing = screens() |> List.flatMap(source -> screens() |> List.filterMap(target -> if (leadsTo(paths(), source, target)) None else Some((source, target)))) // note
; missing}
```

## Output

```flix
def example(): List[(String, String)] = {
    let missing =
        screens()
            |> List.flatMap(
                source ->
                    screens()
                        |> List.filterMap(
                            target ->
                                if (leadsTo(paths(), source, target))
                                    None
                                else
                                    Some((source, target))
                        )
            );  // note
    missing
}
```

```flix printWidth=60
def example(): List[(String, String)] = {
    let missing =
        screens()
            |> List.flatMap(
                source ->
                    screens()
                        |> List.filterMap(
                            target ->
                                if (
                                    leadsTo(
                                        paths(),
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
