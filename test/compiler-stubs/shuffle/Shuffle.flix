pub def shuffleInto(dst: Region[r1], src: MutDeque[a, r2], tmp: Region[r3]): MutDeque[a, r1] \ { Read[r2], Read[r1], Write[r1], Read[r3], Write[r3], Math.Shuffle } = {
    let arr = MutDeque.toArray(tmp, src) !> Array.shuffle;
    let result = MutDeque.empty(dst);
    Array.forEach(x -> MutDeque.pushBack(x, result), arr);
    result
}
