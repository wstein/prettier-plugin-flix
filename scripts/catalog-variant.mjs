/** Describe an output variant relative to the first output's effective settings. */
export function variantPresentation(base, effective, sameLayout) {
    const changed = Object.keys({ ...base, ...effective }).filter((key) => base[key] !== effective[key]);
    const widthOnly = changed.length === 1 && changed[0] === "printWidth";
    const notes = [];
    if (effective.printWidth !== base.printWidth) {
        if (!widthOnly) {
            notes.push(sameLayout
                ? `Same layout as at ${base.printWidth} columns.`
                : `Changes the preferred line width from ${base.printWidth} to ${effective.printWidth} columns.`);
        }
    }
    if (effective.tabWidth !== base.tabWidth) {
        notes.push(`Changes each indentation level from ${base.tabWidth} to ${effective.tabWidth} columns.`);
    }
    if (effective.useTabs !== base.useTabs) {
        notes.push(effective.useTabs ? "Uses tabs for indentation." : "Uses spaces for indentation.");
    }
    return { widthOnly, width: effective.printWidth, note: notes.join(" ") };
}
