"use client";

import { useEffect, useRef, useState } from "react";

type Result = { displayName: string; lat: string; lon: string };

export function LocationSearchInput({
  value,
  onChange,
  required,
  id = "location",
}: {
  value: string;
  onChange: (next: string) => void;
  required?: boolean;
  id?: string;
}) {
  const [query, setQuery] = useState(value);
  const [results, setResults] = useState<Result[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setQuery(value);
  }, [value]);

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  function scheduleSearch(text: string) {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      if (text.trim().length < 2) {
        setResults([]);
        return;
      }
      setLoading(true);
      try {
        const res = await fetch(
          `/api/onboarding/location?q=${encodeURIComponent(text.trim())}`
        );
        const data = await res.json();
        if (res.ok) {
          setResults(data.results || []);
          setOpen(true);
        }
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 350);
  }

  return (
    <div ref={wrapRef} className="relative">
      <label className="label" htmlFor={id}>
        Location
      </label>
      <input
        id={id}
        className="input"
        required={required}
        autoComplete="off"
        placeholder="Search city or area…"
        value={query}
        onChange={(e) => {
          const next = e.target.value;
          setQuery(next);
          onChange(next);
          scheduleSearch(next);
        }}
        onFocus={() => {
          if (results.length) setOpen(true);
        }}
      />
      <p className="mt-1 text-[11px] text-slate-500">
        Search powered by OpenStreetMap — you can also type freely.
        {loading ? " Searching…" : ""}
      </p>
      {open && results.length > 0 && (
        <ul className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded-lg border border-[var(--line)] bg-white shadow-lg">
          {results.map((r) => (
            <li key={`${r.displayName}-${r.lat}-${r.lon}`}>
              <button
                type="button"
                className="block w-full px-3 py-2 text-left text-sm text-slate-700 hover:bg-teal-50"
                onClick={() => {
                  setQuery(r.displayName);
                  onChange(r.displayName);
                  setOpen(false);
                  setResults([]);
                }}
              >
                {r.displayName}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
