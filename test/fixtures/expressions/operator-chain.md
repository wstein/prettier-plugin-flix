---
title: Operator chains wrap before the operator
description: "A long addition chain wraps before each operator so the continuation is leading."
---

## Input

```flix
def total(alphaAlphaAlpha: Int32, betaBetaBeta: Int32, gammaGammaGamma: Int32, deltaDeltaDelta: Int32, epsilonEpsilon: Int32): Int32 = alphaAlphaAlpha + betaBetaBeta + gammaGammaGamma + deltaDeltaDelta + epsilonEpsilon
```

## Output

```flix
def total(
    alphaAlphaAlpha: Int32,
    betaBetaBeta: Int32,
    gammaGammaGamma: Int32,
    deltaDeltaDelta: Int32,
    epsilonEpsilon: Int32
): Int32 =
    alphaAlphaAlpha
        + betaBetaBeta
        + gammaGammaGamma
        + deltaDeltaDelta
        + epsilonEpsilon
```
