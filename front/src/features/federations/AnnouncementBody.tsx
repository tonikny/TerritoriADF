import { useLayoutEffect, useRef, useState } from "react";

/** Text del comunicat: tres línies amb un botó per desplegar-lo si és llarg. */
export function AnnouncementBody({
  text,
  onExpand,
}: {
  text: string;
  onExpand?: (() => void) | undefined;
}) {
  const ref = useRef<HTMLParagraphElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [clamped, setClamped] = useState(false);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || expanded) {
      return;
    }
    const check = () => setClamped(element.scrollHeight > element.clientHeight + 1);
    check();
    if (typeof ResizeObserver === "undefined") {
      return;
    }
    const observer = new ResizeObserver(check);
    observer.observe(element);
    return () => observer.disconnect();
  }, [text, expanded]);

  return (
    <>
      <p
        ref={ref}
        className={`m-0 mt-2 text-sm text-ink whitespace-pre-wrap ${expanded ? "" : "line-clamp-3"}`}
      >
        {text}
      </p>
      {clamped && (
        <button
          type="button"
          onClick={() => {
            if (!expanded) {
              onExpand?.();
            }
            setExpanded((value) => !value);
          }}
          className="m-0 mt-1 p-0 bg-transparent border-0 text-xs font-semibold text-primary cursor-pointer hover:underline"
        >
          {expanded ? "Menys" : "Més…"}
        </button>
      )}
    </>
  );
}
