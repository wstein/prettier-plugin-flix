// Names keep each constraint at the width exercised by its fixture.
pub trait Sorted[a] {
    pub def compare(x: a, y: a): Int32
}

pub trait Ordered[a] {
    pub def compare(x: a, y: a): Int32
}

pub trait Sortable[a] {
    pub def compare(x: a, y: a): Int32
}

pub trait OrderForGrouping[a] {
    pub def compare(x: a, y: a): Int32
}

pub trait OrderForAggregation[a] {
    pub def compare(x: a, y: a): Int32
}
