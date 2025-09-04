// hooks/useRepoSelection.ts
import { useCallback, useState } from "react";

export function useRepoSelection() {
    const [selected, setSelected] = useState<string[]>([]);

    const toggle = useCallback((fullName: string) => {
        setSelected((prev) => (prev.includes(fullName) ? prev.filter((p) => p !== fullName) : [...prev, fullName]));
    }, []);

    const clear = useCallback(() => setSelected([]), []);
    const setMany = useCallback((items: string[]) => setSelected(items), []);

    return {
        selected,
        toggle,
        clear,
        setMany,
        setSelected,
    };
}
