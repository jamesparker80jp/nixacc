import { useCallback } from "react";

type ToastProps = {
  title?: string;
  description?: string;
  variant?: "default" | "destructive";
};

function toast({ title, description }: ToastProps) {
  if (title) console.log(`[Toast] ${title}${description ? `: ${description}` : ""}`);
}

function useToast() {
  return {
    toast,
    dismiss: () => {},
  };
}

export { useToast, toast };
