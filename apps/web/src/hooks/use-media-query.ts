import { useEffect, useState } from "react";

type MediaQuery = string | number;

/**
 * True exactly where Tailwind's `lg:` styles are off. It negates Tailwind's own
 * rule (64rem is 1024px by default), so there is no width where both or neither
 * apply, also when the browser's font size is changed.
 */
export const BELOW_LG_QUERY = "not all and (min-width: 64rem)";

export function useMediaQuery(query: MediaQuery): [boolean, boolean] {
  const [matches, setMatches] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    const mediaQueryList = window.matchMedia(String(query));

    const handleChange = (event: MediaQueryListEvent) => {
      setMatches(event.matches);
      setIsLoading(false);
    };

    // Initial check
    setMatches(mediaQueryList.matches);
    setIsLoading(false);

    // Add listener for changes
    mediaQueryList.addEventListener("change", handleChange);

    // Clean up listener on unmount
    return () => {
      mediaQueryList.removeEventListener("change", handleChange);
    };
  }, [query]);

  return [matches, isLoading];
}
