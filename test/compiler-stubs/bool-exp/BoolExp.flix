pub enum RowLoad with Eq {
    case RowLoad(Int32, Int32, Int32, Int32)
}

pub enum BoolExp {
    case Eq(RowLoad, RowLoad)
    case Other
}
