import { Toaster as Sonner, type ToasterProps } from "sonner"

export const Toaster = (props: ToasterProps) => (
  <Sonner
    style={{
      "--normal-bg": "var(--foreground)", "--normal-text": "var(--background)",
      "--normal-border": "transparent", "--border-radius": "12px", "--width": "420px",
    } as React.CSSProperties}
    // Kütüphanenin kendi açıklama rengi koyu zeminde okunmuyor.
    toastOptions={{ classNames: { description: "text-background/80!" } }}
    {...props}
  />
)
