---
compiler: { stubs: [arrow-boundaries] }
title: "Arrow chain and a with list share the signature line up to the print width"
description: "A return type arrow chain without an effect set stays on the signature line when the chain and ` with` fit there."
group: "Types and constraints"
options: { printWidth: 50 }
---

## Input

```flix
pub def a3(_: alpha): alpha -> bravo -> alpha with OrderForGrouping[alpha], OrderForAggregation[bravo] = x -> _ -> x
```

## Output

```flix
pub def a3(_: alpha): alpha -> bravo -> alpha with
    OrderForGrouping[alpha],
    OrderForAggregation[bravo] = x -> _ -> x
```

```flix printWidth=60
pub def a3(_: alpha): alpha -> bravo -> alpha with
    OrderForGrouping[alpha],
    OrderForAggregation[bravo] = x -> _ -> x
```
