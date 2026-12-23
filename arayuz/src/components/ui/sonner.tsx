import { Toaster as Sonner, type ToasterProps } from "sonner"

export const Toaster = (props: ToasterProps) => (
  <Sonner
    style={{
      "--normal-bg": "var(--foreground)", "--normal-text": "var(--background)",
      "--normal-border": "transparent", "--border-radius": "12px", "--width": "420px",
    } as React.CSSProperties}
    {...props}
  />
)
