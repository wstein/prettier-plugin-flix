pub trait Coll[a] {
    type Elem: Type
    pub def contains(x: Coll.Elem[a], s: a): Bool
}
