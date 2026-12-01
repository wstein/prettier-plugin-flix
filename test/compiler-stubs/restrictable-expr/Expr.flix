restrictable enum Expr[_] {
    case Cst, Var, Not, And, Or, Xor
}

pub def helper10(e: Expr[s rvand <Expr.Cst, Expr.Var>]): Expr[<Expr.Cst>] = choose* e {
    case Expr.Cst => Expr.Cst
    case Expr.Var => Expr.Cst
}
