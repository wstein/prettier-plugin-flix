pub mod Runner {
    pub eff E[a] {
        def perform(x: a): Unit
    }

    pub def exec(x: a): Unit \ E[a] = E.perform(x)
}
