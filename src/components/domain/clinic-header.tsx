"use client";

import {
  ArrowDown01Icon,
  ArrowLeft01Icon,
  Moon02Icon,
  Sun03Icon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import * as SelectPrimitive from "@radix-ui/react-select";
import * as TooltipPrimitive from "@radix-ui/react-tooltip";
import { useCallback, useEffect } from "react";
import {
  useConnectionStatus,
  useOperator,
} from "@/components/providers/inbox-session-provider";
import { useTheme } from "@/components/providers/theme-provider";
import { useToast } from "@/components/ui/toaster";

export function ClinicHeader() {
  const { operator, setOperatorById, operators } = useOperator();
  const { isOnline, toggleSimulatedOffline } = useConnectionStatus();
  const { theme, toggleTheme } = useTheme();
  const { toast } = useToast();

  function handleOperatorChange(nextId: string) {
    const target = operators.find((op) => op.id === nextId);
    setOperatorById(nextId);
    if (target) {
      toast({
        title: "Atendente alterado",
        description: `Você agora atua como ${target.displayName}.`,
        variant: "default",
      });
    }
  }

  const handleBackToMainPanel = useCallback(() => {
    toast({
      title: "Painel principal da clínica",
      description: "Este protótipo foca no módulo de Inbox de Conversas.",
      variant: "default",
    });
  }, [toast]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.altKey && !event.ctrlKey && !event.metaKey && event.key.toLowerCase() === "p") {
        event.preventDefault();
        handleBackToMainPanel();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleBackToMainPanel]);

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-brand-line bg-brand-surface px-4 sm:px-5">
      <div className="flex min-w-0 items-center gap-2">
        <TooltipPrimitive.Root>
          <TooltipPrimitive.Trigger asChild>
            <button
              type="button"
              onClick={handleBackToMainPanel}
              aria-label="Voltar para o painel principal"
              className="inline-flex min-h-8 items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-brand-ink-2 transition-colors hover:bg-brand-bg-3 hover:text-brand-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange"
            >
              <HugeiconsIcon
                icon={ArrowLeft01Icon}
                size={15}
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">Painel</span>
            </button>
          </TooltipPrimitive.Trigger>
          <TooltipPrimitive.Portal>
            <TooltipPrimitive.Content
              sideOffset={6}
              className="z-50 rounded-lg border border-brand-line bg-brand-dark px-2.5 py-1.5 text-xs text-brand-surface shadow-md"
            >
              Voltar para o painel principal (Alt+P)
              <TooltipPrimitive.Arrow className="fill-brand-dark" />
            </TooltipPrimitive.Content>
          </TooltipPrimitive.Portal>
        </TooltipPrimitive.Root>
        <span
          aria-hidden="true"
          className="h-4 w-px shrink-0 bg-brand-line"
        />
        <span
          aria-hidden="true"
          className="size-2.5 shrink-0 rounded-full bg-brand-orange"
        />
        <h1 className="text-[17px] font-bold tracking-tight text-brand-dark">
          analu
        </h1>
      </div>

      <div className="flex shrink-0 items-center gap-2 sm:gap-3">
        <TooltipPrimitive.Root>
          <TooltipPrimitive.Trigger asChild>
            <button
              type="button"
              onClick={toggleSimulatedOffline}
              aria-pressed={!isOnline}
              aria-label={
                isOnline
                  ? "Conectado. Clique para simular queda de conexão"
                  : "Offline — reconectando. Clique para restaurar conexão"
              }
              className={`inline-flex min-h-8 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange ${
                isOnline
                  ? "border-brand-ok-line bg-brand-ok-tint text-brand-ok-ink hover:brightness-95"
                  : "border-brand-error-line bg-brand-error-tint text-brand-error-ink hover:brightness-95"
              }`}
            >
              <span
                aria-hidden="true"
                className={`size-1.5 shrink-0 rounded-full ${
                  isOnline ? "bg-brand-ok" : "animate-pulse bg-brand-error"
                }`}
              />
              <span>
                {isOnline ? (
                  "Conectado"
                ) : (
                  <>
                    <span className="sm:hidden">Offline</span>
                    <span className="hidden sm:inline">
                      Offline — reconectando...
                    </span>
                  </>
                )}
              </span>
            </button>
          </TooltipPrimitive.Trigger>
          <TooltipPrimitive.Portal>
            <TooltipPrimitive.Content
              sideOffset={6}
              className="z-50 rounded-lg border border-brand-line bg-brand-dark px-2.5 py-1.5 text-xs text-brand-surface shadow-md"
            >
              Clique para simular queda ou retorno da conexão
              <TooltipPrimitive.Arrow className="fill-brand-dark" />
            </TooltipPrimitive.Content>
          </TooltipPrimitive.Portal>
        </TooltipPrimitive.Root>

        <SelectPrimitive.Root
          value={operator.id}
          onValueChange={handleOperatorChange}
        >
          <SelectPrimitive.Trigger
            aria-label="Selecionar atendente"
            className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-brand-line bg-brand-bg px-2.5 py-1.5 text-xs font-medium text-brand-dark transition-colors hover:bg-brand-bg-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange"
          >
            <span className="hidden text-brand-ink-2 sm:inline">
              Atuando como:
            </span>
            <SelectPrimitive.Value>
              <span className="sm:hidden">{operator.name}</span>
              <span className="hidden sm:inline">{operator.displayName}</span>
            </SelectPrimitive.Value>
            <SelectPrimitive.Icon>
              <HugeiconsIcon
                icon={ArrowDown01Icon}
                size={14}
                strokeWidth={1.75}
                aria-hidden="true"
                className="text-brand-ink-3"
              />
            </SelectPrimitive.Icon>
          </SelectPrimitive.Trigger>

          <SelectPrimitive.Portal>
            <SelectPrimitive.Content
              position="popper"
              sideOffset={6}
              align="end"
              className="z-50 min-w-[220px] overflow-hidden rounded-lg border border-brand-line bg-brand-surface p-1 shadow-lg"
            >
              <SelectPrimitive.Viewport>
                {operators.map((op) => (
                  <SelectPrimitive.Item
                    key={op.id}
                    value={op.id}
                    className="relative flex cursor-pointer select-none items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-brand-dark outline-none data-[highlighted]:bg-brand-bg-3"
                  >
                    <SelectPrimitive.ItemText>
                      {op.displayName}
                    </SelectPrimitive.ItemText>
                    <SelectPrimitive.ItemIndicator>
                      <HugeiconsIcon
                        icon={Tick02Icon}
                        size={14}
                        strokeWidth={2}
                        aria-hidden="true"
                        className="text-brand-orange"
                      />
                    </SelectPrimitive.ItemIndicator>
                  </SelectPrimitive.Item>
                ))}
              </SelectPrimitive.Viewport>
            </SelectPrimitive.Content>
          </SelectPrimitive.Portal>
        </SelectPrimitive.Root>

        <TooltipPrimitive.Root>
          <TooltipPrimitive.Trigger asChild>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={
                theme === "dark"
                  ? "Alternar para modo claro"
                  : "Alternar para modo escuro"
              }
              className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-brand-line bg-brand-bg text-brand-dark transition-colors hover:bg-brand-bg-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange"
            >
              <HugeiconsIcon
                icon={theme === "dark" ? Sun03Icon : Moon02Icon}
                size={15}
                strokeWidth={1.75}
                aria-hidden="true"
              />
            </button>
          </TooltipPrimitive.Trigger>
          <TooltipPrimitive.Portal>
            <TooltipPrimitive.Content
              sideOffset={6}
              className="z-50 rounded-lg border border-brand-line bg-brand-dark px-2.5 py-1.5 text-xs text-brand-surface shadow-md"
            >
              {theme === "dark" ? "Modo claro" : "Modo escuro"}
              <TooltipPrimitive.Arrow className="fill-brand-dark" />
            </TooltipPrimitive.Content>
          </TooltipPrimitive.Portal>
        </TooltipPrimitive.Root>
      </div>
    </header>
  );
}
