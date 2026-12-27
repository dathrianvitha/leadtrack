import {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

type Page = {
  tab: string;
  directory?: "do" | "agent";
  planner?: boolean;
  meeting?: number;
  lead?: number | "new";
  correction?: string;
  metric?: string;
  page?: number;
  selected?: number;
  month?: string;
  filters?: Record<string, string>;
  editing?: boolean;
  expanded?: boolean;
  insights?: boolean;
};
function canLeave() {
  return (
    !document.querySelector("main form[data-dirty]") ||
    window.confirm("Discard unsaved changes?")
  );
}
export function useWorkspaceNavigation(user: number | undefined, root: string) {
  const [page, setPage] = useState<Page>({ tab: root });
  const stack = useRef<{ page: Page; scroll: number }[]>([]);
  const position = useRef(0);
  const [restore, setRestore] = useState(0);
  const [depth, setDepth] = useState(0);
  useLayoutEffect(() => {
    if (!user) return;
    const session = crypto.randomUUID();
    const previous = history.scrollRestoration;
    history.scrollRestoration = "manual";
    const first = { tab: root };
    stack.current = [{ page: first, scroll: 0 }];
    position.current = 0;
    setPage(first);
    setDepth(0);
    history.replaceState({ session, index: -1 }, "");
    history.pushState({ session, index: 0 }, "");
    let undoing = false;
    function pop(event: PopStateEvent) {
      const index = event.state?.index;
      if (event.state?.session !== session || !Number.isInteger(index)) return;
      if (undoing) {
        undoing = false;
        return;
      }
      const current = position.current;
      if (
        !canLeave() ||
        (index === -1 && !window.confirm("Leave LeadTrack?"))
      ) {
        undoing = true;
        history.go(current - index);
        return;
      }
      if (index === -1) {
        history.back();
        return;
      }
      const entry = stack.current[index];
      if (!entry) return;
      stack.current[current].scroll = window.scrollY;
      position.current = index;
      setDepth(index);
      setPage(entry.page);
      setRestore((n) => n + 1);
    }
    function beforeUnload(event: BeforeUnloadEvent) {
      if (document.querySelector("main form[data-dirty]")) {
        event.preventDefault();
        event.returnValue = true;
      }
    }
    window.addEventListener("popstate", pop);
    window.addEventListener("beforeunload", beforeUnload);
    return () => {
      window.removeEventListener("popstate", pop);
      window.removeEventListener("beforeunload", beforeUnload);
      history.scrollRestoration = previous;
      stack.current = [];
    };
  }, [user, root]);
  useLayoutEffect(() => {
    if (!user) return;
    const y = stack.current[position.current]?.scroll ?? 0;
    const root = document.documentElement;
    const main = document.querySelector("header + main");
    if (!y || !main || !main.querySelector("[data-page-loading]")) {
      root.scrollTop = y;
      return;
    }
    // Keep the saved offset reachable while the destination is just a loader.
    // Never re-apply scroll positions as individual cards resize.
    root.classList.add("restoringPage");
    root.style.setProperty("--back-height", y + window.innerHeight + "px");
    root.scrollTop = y;
    const observer = new MutationObserver(() => {
      if (!main.querySelector("[data-page-loading]")) stop();
    });
    function stop() {
      observer.disconnect();
      root.classList.remove("restoringPage");
      root.style.removeProperty("--back-height");
      window.removeEventListener("touchstart", stop);
      window.removeEventListener("wheel", stop);
    }
    observer.observe(main, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["data-page-loading"],
    });
    window.addEventListener("touchstart", stop);
    window.addEventListener("wheel", stop);
    return stop;
  }, [restore, depth, user]);
  function update(patch: Partial<Page>) {
    const entry = stack.current[position.current];
    if (!entry || position.current !== depth || entry.page.tab !== page.tab)
      return;
    entry.page = { ...entry.page, ...patch };
    setPage(entry.page);
  }
  function push(patch: Partial<Page>) {
    if (!canLeave()) return false;
    const index = position.current;
    const entry = stack.current[index];
    if (!entry) return false;
    entry.scroll = window.scrollY;
    const next = patch.tab ? { ...patch, tab: patch.tab } : { ...entry.page, ...patch };
    stack.current.splice(index + 1, Infinity, { page: next, scroll: 0 });
    position.current = index + 1;
    history.pushState({ ...history.state, index: index + 1 }, "");
    setDepth(index + 1);
    setPage(next);
    return true;
  }
  return { page, push, update, depth, restore, back: () => history.back() };
}
export const Navigation = createContext<ReturnType<
  typeof useWorkspaceNavigation
> | null>(null);
export function useNavigation() {
  return useContext(Navigation)!;
}
