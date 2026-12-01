pub def s(x: a): Validation[String, a] = Validation.Success(x)
pub def f(msg: String): Validation[String, a] = Validation.Failure(Nec.singleton(msg))
