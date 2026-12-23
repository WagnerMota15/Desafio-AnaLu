"use client";

import { Cancel01Icon, Search01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useRef, type KeyboardEvent } from "react";
import { Spinner } from "@/components/ui/spinner";

interface SearchInputProps {
  id?: string;
  value: string;
  onChange: (nextValue: string) => void;
  onImmediateSubmit: () => void;
  onClear: () => void;
  isLoading?: boolean;
  placeholder?: string;
  ariaLabel?: string;
}

export function SearchInput({
  id = "inbox-search",
  value,
  onChange,
  onImmediateSubmit,
  onClear,
  isLoading = false,
  placeholder = "Buscar por nome ou telefone...",
  ariaLabel = "Buscar conversas por nome ou telefone",
}: SearchInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
      onImmediateSubmit();
    }
  }

  function handleClearClick() {
    onClear();
    inputRef.current?.focus();
  }

  return (
    <div className="relative flex items-center">
      <HugeiconsIcon
        icon={Search01Icon}
        size={15}
        strokeWidth={1.75}
        aria-hidden="true"
        className="pointer-events-none absolute left-3 text-brand-ink-3"
      />
      <input
        ref={inputRef}
        id={id}
        type="text"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className="w-full rounded-lg border border-brand-line-2 bg-brand-bg py-2 pl-9 pr-14 text-[13px] text-brand-dark placeholder:text-brand-ink-3 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-brand-orange"
      />
      <div className="absolute right-2 flex items-center gap-1">
        {isLoading ? (
          <Spinner size={14} className="text-brand-ink-3" />
        ) : null}
        {value.length > 0 ? (
          <button
            type="button"
            onClick={handleClearClick}
            aria-label="Limpar busca"
            className="inline-flex size-6 items-center justify-center rounded-lg text-brand-ink-3 transition-colors hover:bg-brand-bg-3 hover:text-brand-dark focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-orange"
          >
            <HugeiconsIcon
              icon={Cancel01Icon}
              size={14}
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </button>
        ) : null}
      </div>
    </div>
  );
}
