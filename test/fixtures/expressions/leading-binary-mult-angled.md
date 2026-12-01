---
title: Leading `*` `/` and `<+>` when chains wrap
description: "Multiplication, division, and Datalog union wrap before each operator, matching flix format's prettyBinary for MultExpr and AngledPlusExpr."
options: { printWidth: 40 }
---

## Input

```flix
def mul(alphaAlphaAlpha: Int32, betaBetaBeta: Int32, gammaGammaGamma: Int32, deltaDeltaDelta: Int32): Int32 = alphaAlphaAlpha * betaBetaBeta * gammaGammaGamma * deltaDeltaDelta

def div(alphaAlphaAlpha: Int32, betaBetaBeta: Int32, gammaGammaGamma: Int32, deltaDeltaDelta: Int32): Int32 = alphaAlphaAlpha / betaBetaBeta / gammaGammaGamma / deltaDeltaDelta

def angled(alphaAlphaAlpha: #{ P(Int32) }, betaBetaBeta: #{ P(Int32) }, gammaGammaGamma: #{ P(Int32) }, deltaDeltaDelta: #{ P(Int32) }): #{ P(Int32) } = alphaAlphaAlpha <+> betaBetaBeta <+> gammaGammaGamma <+> deltaDeltaDelta
```

## Output

```flix
def mul(
    alphaAlphaAlpha: Int32,
    betaBetaBeta: Int32,
    gammaGammaGamma: Int32,
    deltaDeltaDelta: Int32
): Int32 =
    alphaAlphaAlpha
        * betaBetaBeta
        * gammaGammaGamma
        * deltaDeltaDelta

def div(
    alphaAlphaAlpha: Int32,
    betaBetaBeta: Int32,
    gammaGammaGamma: Int32,
    deltaDeltaDelta: Int32
): Int32 =
    alphaAlphaAlpha
        / betaBetaBeta
        / gammaGammaGamma
        / deltaDeltaDelta

def angled(
    alphaAlphaAlpha: #{ P(Int32) },
    betaBetaBeta: #{ P(Int32) },
    gammaGammaGamma: #{ P(Int32) },
    deltaDeltaDelta: #{ P(Int32) }
): #{ P(Int32) } =
    alphaAlphaAlpha
        <+> betaBetaBeta
        <+> gammaGammaGamma
        <+> deltaDeltaDelta
```

```flix printWidth=80
def mul(
    alphaAlphaAlpha: Int32,
    betaBetaBeta: Int32,
    gammaGammaGamma: Int32,
    deltaDeltaDelta: Int32
): Int32 = alphaAlphaAlpha * betaBetaBeta * gammaGammaGamma * deltaDeltaDelta

def div(
    alphaAlphaAlpha: Int32,
    betaBetaBeta: Int32,
    gammaGammaGamma: Int32,
    deltaDeltaDelta: Int32
): Int32 = alphaAlphaAlpha / betaBetaBeta / gammaGammaGamma / deltaDeltaDelta

def angled(
    alphaAlphaAlpha: #{ P(Int32) },
    betaBetaBeta: #{ P(Int32) },
    gammaGammaGamma: #{ P(Int32) },
    deltaDeltaDelta: #{ P(Int32) }
): #{ P(Int32) } =
    alphaAlphaAlpha <+> betaBetaBeta <+> gammaGammaGamma <+> deltaDeltaDelta
```
