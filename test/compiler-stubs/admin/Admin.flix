pub enum Admin {
    case Admin(Int32, Int32, Int32, Int32, Int32, Int32, Int32, Int32)
}

pub def groupWithHelper(value: a, _f: (a, a) -> Bool, acc: List[a]): List[a] =
    value :: acc
