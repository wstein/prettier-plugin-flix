---
title: "Comment-only collection and record braces stay tight"
description: "A comment inside `List#{}`, `Array#{}`, `Set#{}`, `Map#{}`, `Vector#{}`, a record, `#{…}`, or `(…)` (parameter lists, calls, unit, tuple patterns) does not invent a blank line after the opener. Those forms also drop a source blank there. Declaration braces still keep one."
group: "Other constructs"
minVersion: "0.80.0"
options: { printWidth: 80 }
---

## Input

```flix
def lists(): Unit =
    let _ = List#{ /* c */ };
    let _ = List#{

        /* gap */
    };
    let _ = List#{ /* a */ /* b */ };
    let _ = List#{
        // a

        // b
    };
    ()

def arrays(rc: Region[r]): Unit \ r =
    let _ = Array#{ /* c */ } @ rc;
    let _ = Array#{

        /* gap */
    } @ rc;
    ()

def sets(): Unit =
    let _ = Set#{ /* c */ };
    ()

def maps(): Unit =
    let _ = Map#{ /* c */ };
    ()

def vectors(): Unit =
    let _ = Vector#{ /* c */ };
    ()

def records(): Unit =
    let _ = { /* c */ };
    let _ = {

        /* gap */
    };
    ()

def schemas(): Unit =
    let _ = #{ /* c */ };
    let _ = #{

        /* gap */
    };
    ()

type alias SchemaGap = #{

    /* gap */
}

def params(
    // c
): Unit = ()

def paramsGap(

    /* gap */
): Unit = ()

def callGap(): Unit =
    g(

        // gap
    )

def unitGap(): Unit =
    (

        // gap
    )

def matchGap(x: Unit): Unit = match x {
    case (

        // gap
    ) => ()
}

def g(): Unit = ()
```

## Output

```flix
def lists(): Unit =
    let _ = List#{
        /* c */
    };
    let _ = List#{
        /* gap */
    };
    let _ = List#{
        /* a */
        /* b */
    };
    let _ = List#{
        // a

        // b
    };
    ()

def arrays(rc: Region[r]): Unit \ r =
    let _ = Array#{
        /* c */
    } @ rc;
    let _ = Array#{
        /* gap */
    } @ rc;
    ()

def sets(): Unit =
    let _ = Set#{
        /* c */
    };
    ()

def maps(): Unit =
    let _ = Map#{
        /* c */
    };
    ()

def vectors(): Unit =
    let _ = Vector#{
        /* c */
    };
    ()

def records(): Unit =
    let _ = {
        /* c */
    };
    let _ = {
        /* gap */
    };
    ()

def schemas(): Unit =
    let _ = #{
        /* c */
    };
    let _ = #{
        /* gap */
    };
    ()

type alias SchemaGap = #{
    /* gap */
}

def params(
    // c
): Unit = ()

def paramsGap(
    /* gap */
): Unit = ()

def callGap(): Unit =
    g(
        // gap
    )

def unitGap(): Unit =
    (
        // gap
    )

def matchGap(x: Unit): Unit = match x {
    case (
        // gap
    ) => ()
}

def g(): Unit = ()
```

```flix printWidth=40
def lists(): Unit =
    let _ = List#{
        /* c */
    };
    let _ = List#{
        /* gap */
    };
    let _ = List#{
        /* a */
        /* b */
    };
    let _ = List#{
        // a

        // b
    };
    ()

def arrays(rc: Region[r]): Unit \ r =
    let _ = Array#{
        /* c */
    } @ rc;
    let _ = Array#{
        /* gap */
    } @ rc;
    ()

def sets(): Unit =
    let _ = Set#{
        /* c */
    };
    ()

def maps(): Unit =
    let _ = Map#{
        /* c */
    };
    ()

def vectors(): Unit =
    let _ = Vector#{
        /* c */
    };
    ()

def records(): Unit =
    let _ = {
        /* c */
    };
    let _ = {
        /* gap */
    };
    ()

def schemas(): Unit =
    let _ = #{
        /* c */
    };
    let _ = #{
        /* gap */
    };
    ()

type alias SchemaGap = #{
    /* gap */
}

def params(
    // c
): Unit = ()

def paramsGap(
    /* gap */
): Unit = ()

def callGap(): Unit =
    g(
        // gap
    )

def unitGap(): Unit =
    (
        // gap
    )

def matchGap(x: Unit): Unit = match x {
    case (
        // gap
    ) => ()
}

def g(): Unit = ()
```
